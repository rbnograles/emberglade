import { hash2 } from '../core/noise.js';
import { TWELVE, TWELVE_ORDER, MYTHICS } from '../game/mythics.js';
import { landmarkNear } from './camp.js';

// The Twelve's sites: one to each, where it guards its seal. Planned from the seed when the world is
// made (or first loaded, for a world from before this), graded outward from Hesper's camp so that the
// gentlest lies nearest, then kept in the save so they never move. A site is laid out like the camp
// (cells of { obj, floor, roof, up } keyed "dx,dz" from the stone).
export const SITE_RADIUS = 4; // on land: nine by nine tiles round the stone, levelled
export const SEA_RADIUS = 3; // at sea: a ring of old stone seven by seven, just above the waves
export const TWELVE_CLEAR = { settlements: 80, landmarks: 30, camp: 200, territories: 100, sites: 200 };
export const FIRST_FAR = 300, STEP_FAR = 150; // the gentlest is searched for from this far from the camp, each next this much further
const HARSH = { snow: 'frost', winter: 'frost', volcano: 'heat', ash: 'heat' }; // countries searched inside their region
const RING = 40, RINGS = 60, REGION_TRIES = 1500;

const fixed = (t, extra = {}) => ({ t, placed: true, fixed: true, ...extra });

// Dry ground roughly level for `r` tiles round (x, z): its height to half a block, or null.
function flat(gen, x, z, r = SITE_RADIUS) {
  const here = gen.natural(x, z);
  for (const [dx, dz] of [[-r, -r], [r, -r], [-r, r], [r, r], [0, -r], [0, r], [-r, 0], [r, 0]]) {
    const t = gen.natural(x + dx, z + dz);
    if (t.water || t.lava || t.ice || Math.abs(t.h - here.h) > 1) return null;
  }
  return Math.max(0, Math.round(here.h * 2) / 2);
}

// Land a guardian can keep: its own country (or, `anywhere`, any plain dry land), open to the sky.
// Canyon country is all landform ground, so only there may a site stand on it.
function landFits(gen, biome, x, z, anywhere) {
  const t = gen.natural(x, z);
  if (t.water || t.lava || t.ice || t.shore || t.slabs || t.path || t.cave) return false;
  if (anywhere) return !t.land;
  return t.biome === biome && (!t.land || biome === 'canyon');
}

// Deep salt water, not boiling, with no land within twelve tiles.
function seaFits(gen, x, z) {
  const t = gen.natural(x, z);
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

// The spots tried for one guardian, in order: inside its harsh region, or in widening rings round
// `from` starting at its graded distance (from the camp itself once that distance is eased).
function* spots(gen, id, place, ease, from) {
  const harsh = HARSH[MYTHICS[id].biome], seed = gen.seed + 960 + place * 7 + ease * 131;
  if (harsh && ease < 3) {
    const c = harsh === 'frost' ? gen.frostCentre : gen.heatCentre, reach = gen.type[harsh] * 0.9;
    for (let i = 0; i < REGION_TRIES; i++) {
      const a = hash2(i, 1, seed) * Math.PI * 2, r = reach * Math.sqrt(hash2(i, 2, seed));
      yield [Math.round(c.x + Math.cos(a) * r), Math.round(c.z + Math.sin(a) * r)];
    }
    return;
  }
  const start = ease >= 3 ? 0 : FIRST_FAR + STEP_FAR * place, turn = hash2(place, ease, seed) * Math.PI * 2;
  for (let k = 0; k < RINGS; k++) {
    const r = start + k * RING, n = Math.max(8, Math.round((2 * Math.PI * r) / RING));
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
  TWELVE_ORDER.forEach((id, place) => {
    const sea = !!MYTHICS[id].sea, biome = MYTHICS[id].biome;
    const apart = (x, z) => (!camp || Math.hypot(x - camp.x, z - camp.z) >= TWELVE_CLEAR.camp)
      && placed.every((s) => Math.hypot(x - s.x, z - s.z) >= TWELVE_CLEAR.sites);
    let spot = null;
    for (let ease = 0; ease <= 4 && !spot; ease++) {
      let found = false; // was any ground of its country met at all?
      for (const [x, z] of spots(gen, id, place, ease, from)) {
        if (sea ? !seaFits(gen, x, z) : !landFits(gen, biome, x, z, ease >= 4)) continue;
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
