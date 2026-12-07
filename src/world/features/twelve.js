import { hash2 } from '../../core/noise.js';
import { TWELVE, TWELVE_ORDER, MYTHICS } from '../../game/creatures/mythics.js';
import { landmarkNear } from './camp.js';
import { regionCells } from '../geography/region-map.js';

// The Twelve's sites: one to each, where it guards its seal. Planned from the seed when the world is
// made (or first loaded, for a world from before this), graded outward from Hesper's camp so that the
// gentlest lies nearest, then kept in the save so they never move. A site is laid out like the camp
// (cells of { obj, floor, roof, up } keyed "dx,dz" from the stone).
export const SITE_RADIUS = 4; // on land: nine by nine tiles round the stone, levelled
export const SEA_RADIUS = 3; // at sea: a ring of old stone seven by seven, just above the waves
export const TWELVE_CLEAR = { settlements: 80, landmarks: 30, camp: 200, territories: 100, sites: 200 };
/**
 * Minimum radial distance from camp for the first Twelve seal (`FIRST_FAR`) and the radial step
 * added per subsequent guardian (`STEP_FAR`).
 *
 * How: Starts at 450 tiles for the gentlest guardian and steps outward by 360 tiles per rank
 * (up to ~4,410+ tiles), with `RING = 80` and `RINGS = 70` searching up to 5,600 tiles beyond `start`.
 * Why: Previously `FIRST_FAR = 300, STEP_FAR = 150, RINGS = 60` packed all 12 seals into a 2,400-tile
 * cluster near spawn, leaving outer continents and open seas unused.
 * Benefits:
 * - Spreads the Twelve seals across continents and deep oceans so players travel by mount, boat,
 *   and ship to reach higher-tier guardians.
 */
export const FIRST_FAR = 450, STEP_FAR = 360;
const RING = 80, RINGS = 70, REGION_TRIES = 1500;

const fixed = (t, extra = {}) => ({ t, placed: true, fixed: true, ...extra });

// Dry ground roughly level for `r` tiles round (x, z): its height to half a block, or null. The frozen
// sea counts as ground when the middle stands on it too.
function flat(gen, x, z, r = SITE_RADIUS) {
  const here = gen.natural(x, z);
  for (const [dx, dz] of [[-r, -r], [r, -r], [-r, r], [r, r], [0, -r], [0, r], [-r, 0], [r, 0]]) {
    const t = gen.natural(x + dx, z + dz);
    if (t.water || t.lava || (t.ice && !here.ice) || Math.abs(t.h - here.h) > 1) return null;
  }
  return Math.max(0, Math.round(here.h * 2) / 2);
}

// Ground a guardian can keep (t: the natural tile there): its own country (or, `anywhere`, any plain
// dry land), open to the sky. Canyon country is all landform ground, so only there may a site stand
// on it; and the Frozen Wastes take in the frozen sea.
function landFits(t, biome, anywhere) {
  const frozen = t.ice && biome === 'winter' && !anywhere;
  if (t.water || t.lava || (t.ice && !frozen) || t.shore || t.slabs || t.path || t.cave) return false;
  if (anywhere) return !t.land;
  return t.biome === biome && (!t.land || biome === 'canyon');
}

// Deep salt water (t: the natural tile at x, z), not boiling, with no land within twelve tiles.
function seaFits(gen, t, x, z) {
  if (!t.water || !t.salt || t.boiling || t.bed > -6) return false;
  for (let dz = -12; dz <= 12; dz += 3) for (let dx = -12; dx <= 12; dx += 3) if (!gen.natural(x + dx, z + dz).water) return false;
  return true;
}

// The site of one guardian with its stone at (x, z).
function makeSite(gen, id, x, z) {
  const sea = !!MYTHICS[id].sea, r = sea ? SEA_RADIUS : SITE_RADIUS, cells = new Map();
  const put = (dx, dz, obj, floor = null) => cells.set(dx + ',' + dz, { obj, floor, roof: null, up: null });
  if (sea) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) put(dx, dz, null, 'stone_floor');
  put(0, 0, fixed('seal_stone', { guardian: id }), sea ? 'stone_floor' : null);
  if (!sea) for (const [dx, dz] of [[-r, -r], [r, -r], [-r, r], [r, r]]) put(dx, dz, fixed('standing_stone'));
  const h = sea ? 0 : flat(gen, x, z) ?? Math.max(0, Math.round(gen.natural(x, z).h * 2) / 2);
  return { id, kind: 'twelve', name: TWELVE[id].seal, x, z, h, sea, radius: r, cells };
}

// The spots tried, in order: seeded points inside a harsh region, or points on widening rings round
// `from`, beginning `start` tiles out. Every guardian is offered the same points (only where each
// begins differs), so the ground at each need be looked up only once for all twelve.
function* regionSpots(gen, tier) {
  // the farthest region of the guardian's own tier, its cells shuffled by seed
  const map = gen.regionMap, r = map.regions.find((q) => q.tier === tier && q.sub === 2);
  if (!r) return;
  const cells = regionCells(map, r.rid), seed = gen.seed + 961;
  const order = cells.map((c, i) => [c, hash2(i, 1, seed)]).sort((a, b) => a[1] - b[1]);
  for (let i = 0; i < Math.min(REGION_TRIES, order.length * 3); i++) {
    const [[x, z]] = order[i % order.length];
    yield [Math.round(x + (hash2(i, 2, seed) - 0.5) * 28), Math.round(z + (hash2(i, 3, seed) - 0.5) * 28)];
  }
}
function* ringSpots(gen, from, start) {
  const turn = hash2(1, 2, gen.seed + 960) * Math.PI * 2, k0 = Math.ceil(start / RING);
  for (let k = k0; k < k0 + RINGS; k++) {
    const r = k * RING, n = Math.max(8, Math.round((2 * Math.PI * r) / RING));
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * Math.PI * 2, x = Math.round(from.x + Math.cos(a) * r), z = Math.round(from.z + Math.sin(a) * r);
      if (Math.hypot(x - from.x, z - from.z) >= start) yield [x, z]; // never nearer than its grade allows
    }
  }
}

// Where the sites are, searched from the seed, in the order of the guardians' levels. Each is kept
// clear of the camp, the others, settlements, landmarks and (through `clear`) the territories. The
// asks are eased in turn if nothing passes (level ground, then the territories, then the distance
// from the camp), and a country missing from the world gives way to any dry land (or deep sea).
export function planSites(gen, camp, clear = () => true) {
  const from = camp ?? { x: 0, z: 0 }, sites = new Map(), placed = [];
  const seen = new Map(); // "x,z" -> the natural tile at a point tried: the twelve searches share them
  const look = (x, z) => {
    const k = x + ',' + z;
    let t = seen.get(k);
    if (!t) seen.set(k, (t = gen.natural(x, z)));
    return t;
  };
  TWELVE_ORDER.forEach((id, place) => {
    const sea = !!MYTHICS[id].sea, biome = MYTHICS[id].biome;
    const apart = (x, z) => (!camp || Math.hypot(x - camp.x, z - camp.z) >= TWELVE_CLEAR.camp)
      && placed.every((s) => Math.hypot(x - s.x, z - s.z) >= TWELVE_CLEAR.sites);
    let spot = null;
    for (let ease = 0; ease <= 4 && !spot; ease++) {
      let found = false; // was any ground of its country met at all?
      const tries = ease < 3 ? regionSpots(gen, biome) : ringSpots(gen, from, ease >= 3 ? 0 : FIRST_FAR + STEP_FAR * place);
      for (const [x, z] of tries) {
        const t = look(x, z);
        if (sea ? !seaFits(gen, t, x, z) : !landFits(t, biome, ease >= 4)) continue;
        found = true;
        if (!apart(x, z) || (!sea && ease < 1 && flat(gen, x, z) === null)) continue;
        if (gen.settlementAt(x, z) || gen.settlementsNear(x, z, TWELVE_CLEAR.settlements).length) continue;
        if (landmarkNear(gen, x, z, TWELVE_CLEAR.landmarks) || (ease < 2 && !clear(x, z))) continue;
        spot = [x, z];
        break;
      }
      if (!found && ease < 2) ease = 2; // none of its country here at all: easing the rest will not find any
    }
    spot ??= [from.x + 400 + 220 * place, from.z]; // never expected: every other way has failed
    const s = makeSite(gen, id, spot[0], spot[1]);
    sites.set(id, s);
    placed.push(s);
  });
  return sites;
}

// The sites for a world: where the save kept them (no search), else planned once per seed and camp.
const PLANNED = new Map(); // "seed:kind:camp" -> sites
export function sitesFor(gen, camp, clear, saved) {
  const kept = saved && typeof saved === 'object' ? TWELVE_ORDER.map((id) => saved[id]) : [];
  if (kept.length && kept.every((s) => Number.isInteger(s?.x) && Number.isInteger(s?.z))) {
    return new Map(TWELVE_ORDER.map((id, i) => [id, makeSite(gen, id, kept[i].x, kept[i].z)]));
  }
  const key = `${gen.seed}:${gen.kind}:${camp?.x},${camp?.z}`;
  if (!PLANNED.has(key)) PLANNED.set(key, planSites(gen, camp, clear));
  return PLANNED.get(key);
}
