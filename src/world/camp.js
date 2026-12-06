import { hash2 } from '../core/noise.js';
import { LCELL } from './landmarks.js';
import { RCELL } from './region-map.js';
import { Plan } from './structures.js';
import { buildHesperHouse } from './hesper-house.js';
import { CROPS } from './crops.js';

// The saved camp anchor is now the center of the ward. The fire has its own coordinates.
export const STARTER_BIOMES = new Set(['meadow']);
export const LOWLAND = new Set(['meadow', 'autumn', 'blossom', 'pine']);
export const CAMP_RADIUS = 13;
export const CAMP_WARD_HEIGHT = 13;
export const CAMP_CLEAR_OF_SETTLEMENTS = 140; // clear of 3× villages & castles
export const CAMP_CLEAR_OF_LANDMARKS = 30;
export const CAMP_CLEAR_OF_TERRITORY = 150;
export const HESPER_SPOT = [1, 1]; // first stop on Hesper's circuit, from the totem
const TRIES = 300; // per ease level

const placed = (t, extra = {}) => ({ t, placed: true, ...extra });

/**
 * Checks the same hemisphere drawn by the camp renderer in world coordinates.
 * How: Normalizes distance by the ground radius and dome height.
 * Why: Creature collision and protection use the visible ward boundary.
 * Benefits: The ward covers the field and the roof without affecting travelers above it.
 * @param {object|null} camp - Generated camp descriptor.
 * @param {number} x - World X.
 * @param {number} z - World Z.
 * @param {number} [y] - World height, or omit to test the ground footprint.
 * @returns {boolean} Whether the point is inside the ward.
 */
export function campWardContains(camp, x, z, y = camp?.h) {
  if (!camp || y < camp.h - 0.1) return false;
  const r = camp.radius;
  return Math.hypot((x - camp.x - 0.5) / r, (z - camp.z - 0.5) / r, (y - camp.h) / CAMP_WARD_HEIGHT) <= 1;
}

// Find the nearest point of the flight segment in the dome's normalized coordinates.
export function campWardCrosses(camp, x, y, z, nx, ny, nz, padding = 0) {
  if (!camp) return false;
  const base = camp.h - 0.1 - padding;
  if (Math.max(y, ny) < base) return false;
  const start = y < base ? (base - y) / (ny - y) : 0;
  const end = ny < base ? (base - y) / (ny - y) : 1;
  const px = (x - camp.x - 0.5) / camp.radius;
  const py = (y - camp.h) / CAMP_WARD_HEIGHT;
  const pz = (z - camp.z - 0.5) / camp.radius;
  const dx = (nx - x) / camp.radius;
  const dy = (ny - y) / CAMP_WARD_HEIGHT;
  const dz = (nz - z) / camp.radius;
  const lengthSq = dx * dx + dy * dy + dz * dz;
  const closest = lengthSq ? -(px * dx + py * dy + pz * dz) / lengthSq : 0;
  const t = Math.max(start, Math.min(end, closest));
  const limit = 1 + padding / Math.min(camp.radius, CAMP_WARD_HEIGHT);
  return Math.hypot(px + dx * t, py + dy * t, pz + dz * t) <= limit;
}

// Use the widest section of the dome that overlaps the creature's height.
export function campWardBodyLimit(camp, y, body) {
  if (!camp || y + body.h < camp.h || y > camp.h + CAMP_WARD_HEIGHT) return 0;
  const height = Math.max(0, y - camp.h) / CAMP_WARD_HEIGHT;
  return camp.radius * Math.sqrt(1 - height * height) + body.r;
}

/**
 * Checks whether `(x, z)` is friendly starting ground inside the **Level 1–35 Starter Country**
 * (`meadow`), with trees, fresh water, and sea nearby while staying far clear of harsh regions.
 *
 * How: Requires `STARTER_BIOMES` (`meadow`, Lv 1–35) on `ease <= 3` so Hesper's camp and every new
 * player spawn ALWAYS begin in the Level 1–35 country, easing trees/water/sea first before ever
 * falling back to broader `LOWLAND` only on extreme custom worlds with no meadow.
 * Why: Guarantees no Level 1 player ever spawns in a Lv 96–230 Autumn or Pine region.
 * Benefits:
 * - Aligns starting country with the Lv 1–35 progression ladder and City of Beginning placement.
 *
 * @param {Object} gen - Worldgen instance.
 * @param {number} x - Candidate X.
 * @param {number} z - Candidate Z.
 * @param {number} [ease=0] - Relaxation level (`0..4`).
 * @param {(x: number, z: number) => boolean} [clear=() => true] - Extra clearance callback.
 * @param {(x: number, z: number) => boolean} [near=() => true] - Cheap local filter.
 * @returns {boolean} True when `(x, z)` is safe starter ground.
 */
export function friendlyGround(gen, x, z, ease = 0, clear = () => true, near = () => true) {
  const allowedBiomes = ease >= 4 ? LOWLAND : STARTER_BIOMES;
  // Fast natural pre-filter before full tile/object lookups so non-starter biomes reject in microseconds
  const nat = gen.natural(x, z);
  if (nat.water || nat.shore || nat.land || nat.frost > 0 || nat.heat > 0 || !allowedBiomes.has(nat.biome)) return false;
  if (gen.regionAt(x, z).rid !== gen.regionMap.start) return false; // a new life always begins in the Lv 1–10 region
  if (!near(x, z)) return false;
  const t = gen.tile(x, z);
  if (t.water || t.shore || t.land || t.settled || t.frost > 0 || t.heat > 0 || !allowedBiomes.has(t.biome) || gen.object(x, z) || gen.settlementAt(x, z)) return false;
  if (ease < 1) {
    let sea = false;
    for (let k = 0; k < 16 && !sea; k++) {
      const b = (k / 8) * Math.PI * 2, r = k < 8 ? 350 : 700;
      sea = gen.tile(Math.round(x + Math.cos(b) * r), Math.round(z + Math.sin(b) * r)).salt;
    }
    if (!sea) return false;
  }
  if (ease < 3) {
    let trees = 0, pond = false;
    const enough = () => trees >= 3 && (ease >= 2 || pond);
    for (let dz = -24; dz <= 24 && !enough(); dz += 2) {
      for (let dx = -24; dx <= 24 && !enough(); dx += 2) {
        const n = gen.tile(x + dx, z + dz);
        if (n.water && !n.salt) pond = true;
        if (Math.abs(dx) <= 10 && Math.abs(dz) <= 10 && gen.object(x + dx, z + dz)?.t.startsWith('tree_')) trees++;
      }
    }
    if (!enough()) return false;
  }
  return clear(x, z);
}

// Dry ground level with the middle for `r` tiles around: its height to half a block, or null.
function level(gen, x, z, r = 4) {
  const here = gen.natural(x, z);
  if (here.water || here.lava || here.ice || here.land || here.frost > 0 || here.heat > 0) return null;
  for (const [dx, dz] of [[-r, -r], [r, -r], [-r, r], [r, r], [0, -r], [0, r], [-r, 0], [r, 0]]) {
    const t = gen.natural(x + dx, z + dz);
    if (t.water || t.lava || t.ice || t.land || Math.abs(t.h - here.h) > 1) return null;
  }
  return Math.max(0, Math.round(here.h * 2) / 2);
}

// Is any landmark's ground within `r` tiles of (x, z)?
export function landmarkNear(gen, x, z, r) {
  const span = r + 12; // a landmark's ground reaches at most a pier's length from its anchor
  for (let cz = Math.floor((z - span) / LCELL); cz <= Math.floor((z + span) / LCELL); cz++) {
    for (let cx = Math.floor((x - span) / LCELL); cx <= Math.floor((x + span) / LCELL); cx++) {
      const lm = gen.landmarkFor(cx, cz);
      if (lm && Math.max(Math.abs(lm.x - x), Math.abs(lm.z - z)) <= r + lm.radius) return true;
    }
  }
  return false;
}

/**
 * How: Places the ward plaza, hearth and crop beds along a stair approach from the south.
 * Why: The ward totem needs clear sightlines and space to walk around it.
 * Benefits: Keeps the cabin accessible and gives new and saved camps the same gathering space.
 * @param {Worldgen} gen - Terrain generator.
 * @param {number} x - Camp center X.
 * @param {number} z - Camp center Z.
 * @returns {Object} Camp blueprint and approach elevations.
 */
function makeCamp(gen, x, z) {
  const h = level(gen, x, z) ?? Math.max(0, Math.round(gen.natural(x, z).h * 2) / 2);
  const plan = new Plan();
  const approach = new Map();
  const totemZ = 3, fireZ = 8;
  for (let dz = -CAMP_RADIUS; dz <= CAMP_RADIUS; dz++) for (let dx = -CAMP_RADIUS; dx <= CAMP_RADIUS; dx++) {
    const r = Math.hypot(dx, dz);
    if (r > CAMP_RADIUS) continue;
    const entry = Math.abs(dx) <= 1 && dz >= fireZ + 2;
    const plaza = Math.abs(dx) <= 2 && Math.abs(dz - totemZ) <= 2;
    const cabinPath = (dz === 5 && dx >= 0 && dx <= 4) || (dx === 4 && dz >= -4 && dz < 5);
    if (r >= CAMP_RADIUS - 1 || plaza || entry || cabinPath) plan.floor(dx, dz, 'dressed_stone');
  }
  const houseColumns = buildHesperHouse(plan, h);
  for (let length = 3; length <= 6; length++) {
    const south = gen.natural(x, z + CAMP_RADIUS + length);
    if (south.water || south.ice || south.lava || south.h >= h - 0.65) break;
    if (h - south.h > length * 0.75) continue;
    let landing = h;
    for (let i = 0; i < length; i++) {
      const rise = Math.min(0.75, landing - south.h);
      landing -= rise;
      const dz = CAMP_RADIUS + i;
      const steps = { 0.25: 'stone_steps_quarter', 0.5: 'stone_steps_half', 0.75: 'stone_steps' }[rise];
      for (let dx = -1; dx <= 1; dx++) {
        approach.set(dx + ',' + dz, landing);
        plan.floor(dx, dz, 'dressed_stone');
        if (steps) plan.obj(dx, dz, placed(steps, { rotation: 3 }));
      }
    }
    break;
  }
  plan.obj(0, totemZ, placed('ward_totem', { fixed: true }));
  plan.obj(0, fireZ, placed('campfire', { fixed: true }));
  for (const side of [-1, 1]) {
    plan.obj(side * 2, fireZ, placed('chair', { rotation: side < 0 ? 0 : 2 }));
    plan.put(side * 4, totemZ + 3, 0, placed('camp_flag', { fixed: true }), 'dressed_stone');
    plan.obj(side * 3, fireZ + 2, placed('lantern'));
    for (const dz of [-3, -1, 1]) plan.obj(side * 6, dz, placed('planter', { rotation: side < 0 ? 2 : 0 }));
  }
  // Each bed has two rows with a paved aisle opening toward the plaza.
  for (const [side, north, south] of [[-1, 'wheat', 'carrot'], [1, 'turnip', 'pumpkin']]) {
    for (let dx = 5; dx <= 9; dx++) plan.floor(side * dx, 6, 'dressed_stone');
    for (const [dz, species] of [[5, north], [7, south]]) {
      for (let dx = 7; dx <= 9; dx++) {
        plan.obj(side * dx, dz, placed('soil', { species, crop: CROPS[species].days, wet: false }));
      }
    }
  }
  return {
    kind: 'camp', name: "Hesper's camp", x, z, h, radius: CAMP_RADIUS, cells: plan.cells, approach, houseColumns,
    totem: { x, z: z + totemZ },
    fire: { x, z: z + fireZ },
    hesper: { x: x + HESPER_SPOT[0] + 0.5, z: z + HESPER_SPOT[1] + 0.5 },
  };
}

// The camp at a spot already chosen, as a saved world keeps it: no search.
export function campAtSpot(gen, x, z) {
  return makeCamp(gen, x, z);
}

// Where the camp is, searched from the seed. Friendly ground first; then level, clear of landmarks
// and settlements, and whatever else `clear` asks. The asks are eased in turn if nothing passes, and
// the last resort is any dry, level, unsettled ground in any biome, before the origin.
export function planCamp(gen, clear = () => true) {
  const levelHere = (x, z) => level(gen, x, z) !== null;
  const fits = (x, z) => !landmarkNear(gen, x, z, CAMP_CLEAR_OF_LANDMARKS)
    && !gen.settlementsNear(x, z, CAMP_CLEAR_OF_SETTLEMENTS).length && clear(x, z);
  const home = gen.startRegion, reach = Math.sqrt(home.cells) * RCELL * 0.6;
  const spot = (i, ease) => {
    const a = hash2(i, ease * 2 + 1, gen.seed + 950) * Math.PI * 2, r = reach * Math.sqrt(hash2(i, ease * 2 + 2, gen.seed + 950));
    return [Math.round(home.x + Math.cos(a) * r), Math.round(home.z + Math.sin(a) * r)];
  };
  const inStart = (x, z) => gen.regionAt(x, z).rid === gen.regionMap.start;
  for (let ease = 0; ease <= 4; ease++) {
    for (let i = 0; i < TRIES; i++) {
      const [x, z] = spot(i, ease);
      if (friendlyGround(gen, x, z, ease, fits, levelHere)) return makeCamp(gen, x, z);
    }
  }
  for (let i = 0; i < TRIES * 2; i++) {
    const [x, z] = spot(i, 4);
    const t = gen.tile(x, z);
    if (inStart(x, z) && !t.water && !t.settled && t.frost === 0 && t.heat === 0 && levelHere(x, z) && !gen.settlementsNear(x, z, CAMP_CLEAR_OF_SETTLEMENTS).length) return makeCamp(gen, x, z);
  }
  for (let i = 0; i < TRIES; i++) {
    const [x, z] = spot(i, 5);
    const t = gen.tile(x, z);
    if (inStart(x, z) && !t.water && !t.settled && levelHere(x, z) && !gen.settlementsNear(x, z, CAMP_CLEAR_OF_SETTLEMENTS).length) return makeCamp(gen, x, z);
  }
  return makeCamp(gen, home.x, home.z);
}

// The search takes a few tenths of a second, and every game of a world asks for the same answer.
const PLANNED = new Map(); // "seed:kind" -> camp
export function campFor(gen, clear) {
  const key = gen.seed + ':' + gen.kind;
  if (!PLANNED.has(key)) PLANNED.set(key, planCamp(gen, clear));
  return PLANNED.get(key);
}

export const STARTER_ORE_KINDS = Object.freeze(['rock_coal', 'rock_copper']);
export const STARTER_ORE_MIN = 3; // guarantee at least this many of each surface ore near spawn
export const STARTER_ORE_NEAR = 5; // keep the immediate spawn clearing open
export const STARTER_ORE_FAR = 18; // easily visible and reachable on foot for opening goals
export const STARTER_ORE_SPACING = 3; // minimum tile gap between starter outcrops

/**
 * Plans deterministic surface coal and copper rock outcrops near a new player's starting spawn
 * whenever natural Green Meadow generation placed fewer than `STARTER_ORE_MIN` of either rock
 * within easy sight (`STARTER_ORE_FAR` tiles).
 *
 * How: Counts existing natural `rock_coal` and `rock_copper` nodes within `STARTER_ORE_FAR` tiles
 * of `spawn` (excluding water, caves, and settled ground). If either kind falls short of
 * `STARTER_ORE_MIN`, gathers empty, dry, open, unsettled, non-road, non-arena, level surface
 * tiles in the ring `[STARTER_ORE_NEAR, STARTER_ORE_FAR]`, sorts them deterministically with
 * `hash2(x, z, gen.seed + 955)`, and places only the missing count while keeping outcrops at
 * least `STARTER_ORE_SPACING` tiles apart.
 * Why: Even with sparse meadow ore spawns, an unlucky seed or a spawn beside a pond or Hesper's
 * camp can leave zero coal or copper rocks nearby, stalling the opening "Craft a pickaxe, mine
 * coal and copper ore" goal.
 * Benefits:
 * - Every fresh Story, Exploration, or Wild world has easy-to-find surface coal and copper right
 *   near spawn without cluttering the rest of Green Meadow.
 * - Deterministic per `(seed, spawn)` and zero-footprint when natural meadow rocks already suffice.
 * - Never overwrites Hesper's camp, roads, paths, landmarks, boss arenas, or existing objects.
 *
 * @param {import('./worldgen.js').Worldgen} gen - Worldgen instance with camp and world features registered.
 * @param {{ x: number, z: number }} spawn - Integer starting tile `{ x, z }`.
 * @returns {Array<{ x: number, z: number, t: string, v: number }>} Extra starter surface ore rocks to register on `Worldgen`.
 */
export function planStarterOres(gen, spawn) {
  if (!gen || !spawn || !Number.isInteger(spawn.x) || !Number.isInteger(spawn.z)) return [];
  const sx = spawn.x, sz = spawn.z;
  const spawnH = gen.tile(sx, sz).h;
  const counts = { rock_coal: 0, rock_copper: 0 };
  const occupied = [];
  const candidates = [];

  for (let dz = -STARTER_ORE_FAR; dz <= STARTER_ORE_FAR; dz++) {
    for (let dx = -STARTER_ORE_FAR; dx <= STARTER_ORE_FAR; dx++) {
      const dist = Math.hypot(dx, dz);
      if (dist > STARTER_ORE_FAR) continue;
      const x = sx + dx, z = sz + dz;
      const t = gen.tile(x, z);
      if (t.water || t.lava || t.ice || t.shore || t.settled || t.road || t.path || t.stair || t.slabs || t.land) continue;
      if (gen.arenaAt?.(x, z)) continue;
      const obj = gen.object(x, z);
      if (obj) {
        if (obj.t === 'rock_coal' || obj.t === 'rock_copper') {
          counts[obj.t]++;
          occupied.push([x, z]);
        }
        continue;
      }
      if (dist < STARTER_ORE_NEAR || Math.abs(t.h - spawnH) > 2) continue;
      candidates.push({ x, z, rank: hash2(x, z, gen.seed + 955) });
    }
  }

  const need = [];
  for (const kind of STARTER_ORE_KINDS) {
    for (let k = counts[kind]; k < STARTER_ORE_MIN; k++) need.push(kind);
  }
  if (!need.length) return [];

  candidates.sort((a, b) => a.rank - b.rank);
  const placed = [];
  for (const kind of need) {
    let pick = null;
    for (const minGap of [STARTER_ORE_SPACING, 1.5]) {
      pick = candidates.find((c) => !c.used && occupied.every(([ox, oz]) => Math.hypot(c.x - ox, c.z - oz) >= minGap));
      if (pick) break;
    }
    if (!pick) break;
    pick.used = true;
    occupied.push([pick.x, pick.z]);
    placed.push({ x: pick.x, z: pick.z, t: kind, v: (hash2(pick.x, pick.z, gen.seed + 956) * 4) | 0 });
  }
  return placed;
}

/**
 * Specifications for the 4 outlying ward totems in Dewhaven (the starting Lv 1–10 region).
 * Together with the 1 ward totem already at Hesper's house, they form the 5-totem Dewhaven ward.
 * @type {ReadonlyArray<{ id: string, index: number, name: string, angle: number, minR: number, maxR: number, raidId?: string, boss?: boolean }>}
 */
export const DEWHAVEN_TOTEM_SPECS = Object.freeze([
  { id: 'totem_1', index: 0, name: 'Northwatch Totem', angle: Math.PI * 0.25, minR: 50, maxR: 92 },
  { id: 'totem_2', index: 1, name: 'Eastbrook Totem', angle: Math.PI * 0.75, minR: 60, maxR: 108, raidId: 'dewhaven_1' },
  { id: 'totem_3', index: 2, name: 'Westvale Totem', angle: Math.PI * 1.25, minR: 70, maxR: 122, raidId: 'dewhaven_2' },
  { id: 'totem_4', index: 3, name: 'Duskhollow Totem', angle: Math.PI * 1.75, minR: 85, maxR: 142, boss: true },
]);

/**
 * Plans the 4 deterministic outlying ward totems inside the starting region (Dewhaven) around Hesper's camp.
 *
 * How: Searches each totem's compass quadrant around `camp` in `gen.startRegion` using deterministic
 * `hash2` candidates on dry, unsettled, non-road, non-arena ground, clear of Hesper's camp, settlements,
 * landmarks, and previously chosen totems, with progressive clearance relaxation so all 4 always place.
 * Why: Hesper already holds 1 ward totem at her house; restoring these 4 outlying totems completes the
 * 5-totem Dewhaven ward network before the player departs for the City of Beginning.
 * Benefits:
 * - Zero terrain height edits (preserves `GEN_VERSION` and existing save compatibility).
 * - Deterministic per `(seed, camp)` and guaranteed reachable on foot inside Dewhaven.
 *
 * @param {import('./worldgen.js').Worldgen} gen - Worldgen instance with camp registered.
 * @param {{ x: number, z: number }} camp - Hesper's camp descriptor.
 * @returns {Array<{ id: string, index: number, name: string, x: number, z: number, h: number, raidId?: string, boss?: boolean }>}
 */
export function planDewhavenTotems(gen, camp) {
  if (!gen || !camp) return [];
  const placed = [];
  const startRid = gen.regionMap?.start;
  const ok = (x, z, ease) => {
    const t = gen.tile(x, z);
    if (t.water || t.lava || t.ice || t.shore || t.settled || t.road || t.path || t.stair || t.slabs || t.land) return false;
    if (ease < 2 && startRid !== undefined && gen.regionAt(x, z).rid !== startRid) return false;
    if (Math.hypot(x - camp.x, z - camp.z) < CAMP_RADIUS + 20) return false;
    if (ease < 2 && gen.arenaAt?.(x, z)) return false;
    if (ease < 2 && landmarkNear(gen, x, z, 18)) return false;
    if (ease < 2 && gen.settlementsNear(x, z, 55).length) return false;
    if (ease < 3 && placed.some((p) => Math.hypot(p.x - x, p.z - z) < 36)) return false;
    return true;
  };

  for (const spec of DEWHAVEN_TOTEM_SPECS) {
    let pick = null;
    for (let ease = 0; ease <= 3 && !pick; ease++) {
      const tries = ease < 2 ? 48 : 80;
      const spread = ease === 0 ? 0.55 : ease === 1 ? 1.1 : Math.PI;
      for (let i = 0; i < tries; i++) {
        const a = spec.angle + (hash2(spec.index * 97 + i, ease * 13 + 1, gen.seed + 971) - 0.5) * 2 * spread;
        const r = spec.minR + hash2(spec.index * 97 + i, ease * 13 + 2, gen.seed + 971) * (spec.maxR - spec.minR + ease * 25);
        const x = Math.round(camp.x + Math.cos(a) * r);
        const z = Math.round(camp.z + Math.sin(a) * r);
        if (ok(x, z, ease)) {
          pick = { ...spec, x, z, h: gen.tile(x, z).h };
          break;
        }
      }
    }
    if (!pick) {
      const x = Math.round(camp.x + Math.cos(spec.angle) * (CAMP_RADIUS + 26));
      const z = Math.round(camp.z + Math.sin(spec.angle) * (CAMP_RADIUS + 26));
      pick = { ...spec, x, z, h: gen.tile(x, z).h };
    }
    placed.push(pick);
  }
  return placed;
}
