// The Sunken Colosseum: a great round pit sunk into the starter lands, where mercenaries and Guild
// adventurers fight the player for coin and experience (game/colosseum.js runs the bouts).
//
// Built after an "ancient fantasy" Minecraft reel, at its proportions: a colonnade as tall as the
// terraces are deep (two tiers of tall square pillars with a projecting ledge between them), ten
// terrace rings stepping down with niched retaining walls, trees and bushes on every terrace, four
// straight stairs, and a small grassy floor round a stone-kerbed pool. Nearly all of it is terrain:
// the pillars are full-height columns of ground, the recesses between them run back to the wall, and
// the ledge, the recess lintels and the niche lintels are slabs of rock over open space.
//
// Heights from the floor F: terraces F+3 .. F+30, colonnade walk F+30, colonnade 30 more to the rim,
// which is the ground the pit was cut into. From the south a stone cutting climbs back to the rim.
import { Plan } from './structures.js';
import { startLandMask } from './hermitage.js';
import { cellX, cellZ, RGRID_X } from './region-map.js';
import { hash2 } from '../core/noise.js';

export const COLOSSEUM_NAME = 'The Sunken Colosseum';
const POOL_R = 5;
export const FLOOR_R = 15; // the floor: the pool, its kerb and the grass round it
export const TERRACES = 10;
const TERRACE_W = 6;
export const STEP = 3; // each terrace stands two storeys over the one below
export const TOP_R = FLOOR_R + TERRACES * TERRACE_W; // 75: the colonnade walk starts here
const LEDGE_R = 77, PILLAR_R = 78, GALLERY_R = 80, WALL_R = 82;
export const COLONNADE = 30; // the pillars, walk to rim
const LEDGE = 14; // the ledge between the two tiers, its underside over the walk
export const DEPTH = TERRACES * STEP + COLONNADE; // 60 from the rim to the floor
export const SITE_R = 90;
const LANE = 1; // the stairs are 3 tiles wide
const GATE = 2; // the cutting and its gate are 5 tiles wide
const CUT_END = WALL_R + COLONNADE / 0.5; // 142: where the cutting comes up to the rim
export const GONG = [2, -12]; // the arena gong, beside the foot of the north stair

const placed = (t, extra = {}) => ({ t, placed: true, ...extra });
const fixed = (t, extra = {}) => placed(t, { fixed: true, ...extra });
const q = (h) => Math.floor(h * 2) / 2;
const arcIndex = (dx, dz, r) => Math.floor((Math.atan2(dz, dx) + Math.PI) * r);
const nearLane = (dx, dz, w) => Math.abs(dx) <= w || Math.abs(dz) <= w;
const inCut = (dx, dz) => Math.abs(dx) <= GATE && dz >= LEDGE_R;

/**
 * The ground of one tile of the colosseum, from its rim height `site.h`.
 *
 * @param {{h:number}} site - Colosseum descriptor.
 * @param {number} dx - Tile offset from the centre along x.
 * @param {number} dz - Tile offset from the centre along z.
 * @returns {{ h: number, slabs?: number[][], water?: boolean, bed?: number, cliff: string, part: string }}
 */
export function colosseumTile(site, dx, dz) {
  const rim = site.h, floor = rim - DEPTH, top = floor + TERRACES * STEP;
  const r = Math.hypot(dx, dz);
  const ground = (h, part, cliff = 'ruin') => ({ h, cliff, part });
  if (inCut(dx, dz)) {
    // the gate: a passage through the pillars and the wall under a lintel of rock, then the open cutting
    if (dz < WALL_R + 1) return { h: top, slabs: [[top + 6, rim]], cliff: 'colonnade', part: 'gate' };
    return ground(Math.min(rim, top + (dz - WALL_R) * 0.5), 'cut', 'colonnade');
  }
  if (r >= WALL_R) return ground(rim, 'rim', r < WALL_R + 1 ? 'shadow' : 'colonnade');
  // square pillars two tiles across with a gap as wide between them, and a dark gallery behind,
  // crossed by the ledge and roofed at the rim, so the colonnade reads as columns from across the pit
  if (r >= PILLAR_R && r < GALLERY_R && arcIndex(dx, dz, PILLAR_R + 1) % 4 < 2) return ground(rim, 'pillar', 'pillar');
  if (r >= PILLAR_R) return { h: top, slabs: [[top + LEDGE, top + LEDGE + 1.5], [rim - 1.5, rim]], cliff: 'shadow', part: 'recess' };
  if (r >= LEDGE_R) return { h: top, slabs: [[top + LEDGE, top + LEDGE + 1.5]], cliff: 'colonnade', part: 'walk' };
  if (r >= TOP_R) return ground(top, 'walk');
  if (r < FLOOR_R) {
    if (r < POOL_R) return { h: floor - 0.2, bed: floor - 1.5, water: true, cliff: 'ruin', part: 'pool' };
    if (r < POOL_R + 1.2) return ground(floor + 0.5, 'kerb');
    // a pilaster now and then along the foot of the first terrace's wall
    if (FLOOR_R - r < 1 && !nearLane(dx, dz, LANE + 1) && arcIndex(dx, dz, FLOOR_R) % 6 === 3) return ground(floor + STEP, 'pilaster');
    return ground(floor, 'floor');
  }
  // the four stairs: one even flight, half a tile a step, from the floor's edge to the colonnade walk
  if (nearLane(dx, dz, LANE)) {
    const along = Math.max(Math.abs(dx), Math.abs(dz));
    return ground(Math.min(top, floor + q(Math.max(0, along - FLOOR_R + 1) * 0.5)), 'stair');
  }
  const k = 1 + Math.floor((r - FLOOR_R) / TERRACE_W), h = floor + STEP * k;
  const inner = r - (FLOOR_R + TERRACE_W * (k - 1)), outer = FLOOR_R + TERRACE_W * k - r;
  if (!nearLane(dx, dz, LANE + 1)) {
    // a niche cut into the retaining wall below this terrace: two tiles tall, one deep, under a lintel
    if (inner < 1 && arcIndex(dx, dz, FLOOR_R + TERRACE_W * (k - 1)) % 6 === 0) {
      return { h: h - STEP, slabs: [[h - STEP + 2, h]], cliff: 'ruin', part: 'niche' };
    }
    // a pilaster against the wall of the terrace above
    if (outer < 1 && k < TERRACES && arcIndex(dx, dz, FLOOR_R + TERRACE_W * k) % 6 === 3) return ground(h + STEP, 'pilaster');
  }
  return { h, cliff: 'ruin', part: inner < 1 ? 'edge' : 'terrace' };
}

/** The ground height of one tile of the colosseum (see colosseumTile). */
export const colosseumHeight = (site, dx, dz) => colosseumTile(site, dx, dz).h;

/** Whether `(x, z)` lies in the colosseum's footprint: the round pit and rim, and the south cutting. */
export function colosseumCovers(site, x, z) {
  if (!site) return false;
  const dx = x - site.x, dz = z - site.z;
  return Math.hypot(dx, dz) <= SITE_R || (Math.abs(dx) <= GATE + 2 && dz >= 0 && dz <= CUT_END + 1);
}

// Bare stone throughout (the ground is paved: see worldgen): no trees, bushes or grass, only the
// paving, the lanterns, the parapet and the gong.
function makePlan(site) {
  const plan = new Plan();
  for (let dz = -SITE_R; dz <= CUT_END + 1; dz++) for (let dx = -SITE_R; dx <= SITE_R; dx++) {
    if (!colosseumCovers(site, site.x + dx, site.z + dz)) continue;
    const r = Math.hypot(dx, dz), { part } = colosseumTile(site, dx, dz);
    if (part === 'kerb') plan.floor(dx, dz, 'stone_floor');
    else if (part === 'floor') {
      // a stone ring round the pool, paths out to the stairs, lanterns for a night bout
      if ((r >= 9 && r < 10.2) || ((dx === 0 || dz === 0) && r >= 10)) plan.floor(dx, dz, 'stone_floor');
      else if (Math.abs(dx) === 9 && Math.abs(dz) === 9) plan.obj(dx, dz, placed('lantern'));
    } else if (part === 'stair' || part === 'gate' || part === 'cut') {
      plan.floor(dx, dz, 'stone_floor');
      if (part === 'cut' && dz % 6 === 0 && Math.abs(dx) === GATE) plan.obj(dx, dz, placed('wall_lantern'));
    } else if (part === 'rim') {
      const cutSide = dz > 0 && Math.abs(dx) <= GATE + 2;
      // a low parapet over the drop and along the cutting
      if ((r < WALL_R + 1 && !cutSide) || (cutSide && Math.abs(dx) === GATE + 1 && dz >= WALL_R)) plan.obj(dx, dz, fixed('battlement'));
    }
  }
  plan.put(GONG[0], GONG[1], 0, fixed('arena_gong'), 'stone_floor');
  for (const side of [-1, 1]) plan.obj(side * (GATE + 2), CUT_END, placed('lantern'));
  return plan;
}

/**
 * Builds the colosseum descriptor at an exact (saved) centre.
 *
 * @param {Object} gen - World generator.
 * @param {{x:number,z:number,h?:number}} spot - Centre tile, and the rim height when known.
 * @returns {Object} Colosseum descriptor `{ x, z, h, floor, radius, cells, name }`.
 */
export function colosseumAtSpot(gen, spot) {
  const x = Math.round(spot.x), z = Math.round(spot.z);
  const h = Number.isFinite(spot.h) ? spot.h : Math.max(1, Math.round(gen.natural(x, z).h * 2) / 2);
  const site = { x, z, h, floor: h - DEPTH, radius: SITE_R, name: COLOSSEUM_NAME };
  site.cells = makePlan(site).cells;
  return site;
}

// dry, level, open ground for the whole footprint, the cutting included
function fits(gen, x, z) {
  const here = gen.natural(x, z);
  if (here.water || here.lava || here.ice || here.land || here.slabs) return false;
  const probes = [];
  for (const r of [30, 60, SITE_R]) for (let k = 0; k < 16; k++) probes.push([Math.round(Math.cos(k * Math.PI / 8) * r), Math.round(Math.sin(k * Math.PI / 8) * r)]);
  for (let dz = SITE_R; dz <= CUT_END; dz += 13) for (const dx of [-GATE - 2, 0, GATE + 2]) probes.push([dx, dz]);
  for (const [dx, dz] of probes) {
    const t = gen.natural(x + dx, z + dz);
    if (t.water || t.lava || t.ice || t.land || Math.abs(t.h - here.h) > 4) return false;
  }
  return true;
}

function clearOfSites(gen, x, z, clear) {
  const near = (s, d) => s && Math.hypot(x - s.x, z - s.z) < d;
  if (gen.settlementsNear?.(x, z, 230)?.length) return false;
  if (near(gen.camp, 160) || near(gen.beginningCity, 230) || near(gen.exileCity, 320)) return false;
  if (gen.landmarksNear?.(x, z, 110)?.length) return false;
  for (const list of [gen.twelve?.values?.(), gen.fixedDungeons?.values?.()]) for (const s of list ?? []) if (near(s, 160)) return false;
  for (const s of gen.fortresses?.values?.() ?? []) if (near(s, 270)) return false;
  for (const s of gen.hermitages ?? []) if (near(s, 130)) return false;
  if (near(gen.caldera, 200)) return false;
  return clear(x, z);
}

/**
 * Plans the colosseum once per world: on the starter landmass, a few hundred tiles out from `from`
 * (the spawn), on level dry ground clear of every other site. A saved centre is kept as it was.
 *
 * @param {Object} gen - World generator.
 * @param {{x:number,z:number}} from - Where the search starts (the player's spawn).
 * @param {(x:number,z:number)=>boolean} [clear] - Extra clearance test (boss territories).
 * @param {{x:number,z:number,h?:number}|null} [saved] - Saved centre.
 * @returns {Object|null} Descriptor, or null when no spot fits.
 */
export function planColosseum(gen, from, clear = () => true, saved = null) {
  if (Number.isInteger(saved?.x) && Number.isInteger(saved?.z)) return colosseumAtSpot(gen, saved);
  const startMask = gen.regionMap ? startLandMask(gen.regionMap) : null;
  const turn = hash2(gen.seed ?? 1, 41, 7307) * Math.PI * 2;
  for (const starter of [true, false]) {
    for (let ring = 0; ring < 34; ring++) {
      const dist = 300 + ring * 50;
      for (let k = 0; k < 28; k++) {
        const a = turn + k * (Math.PI / 14) + ring * 0.37;
        const x = Math.round(from.x + Math.cos(a) * dist), z = Math.round(from.z + Math.sin(a) * dist);
        if (starter && startMask && !startMask[cellZ(z) * RGRID_X + cellX(x)]) continue;
        if (!fits(gen, x, z) || !clearOfSites(gen, x, z, clear)) continue;
        return colosseumAtSpot(gen, { x, z, h: Math.max(1, Math.round(gen.natural(x, z).h * 2) / 2) });
      }
    }
  }
  return null;
}
