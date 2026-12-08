import { hash2 } from '../../core/noise.js';
import { LCELL } from '../geography/landmarks.js';
import { RCELL } from '../geography/region-map.js';
import { buildHesperCampPlan, HESPER_CAMP_RADIUS, HESPER_SPOT } from '../npc-houses/hesper.js';

// The saved camp anchor is now the center of the ward. The fire has its own coordinates.
export const STARTER_BIOMES = new Set(['meadow']);
export const LOWLAND = new Set(['meadow', 'autumn', 'blossom', 'pine']);
export const CAMP_RADIUS = HESPER_CAMP_RADIUS;
export const CAMP_WARD_HEIGHT = 18;
export const CAMP_CLEAR_OF_SETTLEMENTS = 140; // clear of 3× villages & castles
export const CAMP_CLEAR_OF_LANDMARKS = 30;
export const CAMP_CLEAR_OF_TERRITORY = 150;
export { HESPER_SPOT };
const TRIES = 300; // per ease level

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
export function campWardContains(camp, x, z, y = camp?.wardBase ?? camp?.h) {
  if (!camp || y < (camp.wardBase ?? camp.h) - 0.1) return false;
  const r = camp.wardRadius ?? camp.radius;
  return Math.hypot((x - camp.x - 0.5) / r, (z - camp.z - 0.5) / r, (y - (camp.wardBase ?? camp.h)) / (camp.wardHeight ?? CAMP_WARD_HEIGHT)) <= 1;
}

// Find the nearest point of the flight segment in the dome's normalized coordinates.
export function campWardCrosses(camp, x, y, z, nx, ny, nz, padding = 0) {
  if (!camp) return false;
  const radius = camp.wardRadius ?? camp.radius;
  const floor = camp.wardBase ?? camp.h;
  const height = camp.wardHeight ?? CAMP_WARD_HEIGHT;
  const base = floor - 0.1 - padding;
  if (Math.max(y, ny) < base) return false;
  const start = y < base ? (base - y) / (ny - y) : 0;
  const end = ny < base ? (base - y) / (ny - y) : 1;
  const px = (x - camp.x - 0.5) / radius;
  const py = (y - floor) / height;
  const pz = (z - camp.z - 0.5) / radius;
  const dx = (nx - x) / radius;
  const dy = (ny - y) / height;
  const dz = (nz - z) / radius;
  const lengthSq = dx * dx + dy * dy + dz * dz;
  const closest = lengthSq ? -(px * dx + py * dy + pz * dz) / lengthSq : 0;
  const t = Math.max(start, Math.min(end, closest));
  const limit = 1 + padding / Math.min(radius, height);
  return Math.hypot(px + dx * t, py + dy * t, pz + dz * t) <= limit;
}

// Use the widest section of the dome that overlaps the creature's height.
export function campWardBodyLimit(camp, y, body) {
  if (!camp) return 0;
  const floor = camp.wardBase ?? camp.h;
  const domeHeight = camp.wardHeight ?? CAMP_WARD_HEIGHT;
  if (y + body.h < floor || y > floor + domeHeight) return 0;
  const height = Math.max(0, y - floor) / domeHeight;
  return (camp.wardRadius ?? camp.radius) * Math.sqrt(1 - height * height) + body.r;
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
 * Builds Hesper's camp descriptor at `(x, z)` by delegating architectural layout to `world/hesper-house.js`.
 *
 * How: Snaps ground elevation via `level()` and loads `{ cells, approach, totem, fire, hesper }`
 * from `buildHesperCampPlan(gen, x, z, h, CAMP_RADIUS)`.
 * Why: Keeps Hesper's cabin and plaza blueprint separated from world camp placement search.
 * Benefits: Clean module boundary with identical camp metadata for saves, wards, and quest scripts.
 *
 * @param {import('../generation/worldgen.js').Worldgen} gen - Terrain generator.
 * @param {number} x - Camp center X.
 * @param {number} z - Camp center Z.
 * @returns {Object} Camp descriptor.
 */
function makeCamp(gen, x, z) {
  const h = level(gen, x, z) ?? Math.max(0, Math.round(gen.natural(x, z).h * 2) / 2);
  const layout = buildHesperCampPlan(gen, x, z, h, CAMP_RADIUS);
  return {
    kind: 'camp',
    name: "Hesper's camp",
    x,
    z,
    h,
    radius: CAMP_RADIUS,
    ...layout,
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
 * @param {import('../generation/worldgen.js').Worldgen} gen - Worldgen instance with camp and world features registered.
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
  { id: 'totem_4', index: 3, name: 'Duskhollow Totem', angle: Math.PI * 1.75, minR: 85, maxR: 142 },
]);

/**
 * Plans the 4 outlying ward totems on the same island as Hesper's camp.
 *
 * How: Search the compass quadrants for dry ground in Dewhaven. Extend a land search from the camp
 * to check each candidate. If the quadrant searches fail, look for a site on the connected land.
 * Why: Dewhaven's region can cover land on both sides of a sea channel.
 * Benefits: Sites stay on the camp island and repeat for the same seed without changing terrain.
 *
 * @param {import('../generation/worldgen.js').Worldgen} gen - Worldgen instance with camp registered.
 * @param {{ x: number, z: number }} camp - Hesper's camp descriptor.
 * @returns {Array<{ id: string, index: number, name: string, x: number, z: number, h: number, raidId?: string, boss?: boolean }>}
 */
export function planDewhavenTotems(gen, camp) {
  if (!gen || !camp) return [];
  const placed = [];
  const startRid = gen.regionMap.start;
  const reach = Math.max(...DEWHAVEN_TOTEM_SPECS.map((spec) => spec.maxR)) + 75;
  const width = reach * 2 + 1;
  const minX = camp.x - reach;
  const minZ = camp.z - reach;
  const indexAt = (x, z) => (z - minZ) * width + x - minX;
  const campIndex = indexAt(camp.x, camp.z);
  const seen = new Uint8Array(width * width);
  const land = [campIndex];
  const steps = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  seen[campIndex] = 1;
  let head = 0;

  // Freshwater ponds can be waded. Use the coastline to stop the search at sea channels.
  const reaches = (target) => {
    while (!seen[target] && head < land.length) {
      const cell = land[head++];
      const x = cell % width;
      const z = Math.floor(cell / width);
      for (const [dx, dz] of steps) {
        const nx = x + dx;
        const nz = z + dz;
        if (nx < 0 || nz < 0 || nx >= width || nz >= width) continue;
        const next = nz * width + nx;
        if (seen[next]) continue;
        const aboveSea = gen.continent(minX + nx, minZ + nz) >= gen.type.sea;
        seen[next] = aboveSea ? 1 : 2;
        if (aboveSea) land.push(next);
      }
    }
    return seen[target] === 1;
  };

  const ok = (x, z, ease) => {
    if (gen.regionAt(x, z).rid !== startRid) return false;
    if (Math.hypot(x - camp.x, z - camp.z) < CAMP_RADIUS + 20) return false;
    const t = gen.tile(x, z);
    if (t.water || t.lava || t.ice || t.shore || t.settled || t.road || t.path || t.stair || t.slabs || t.land) return false;
    if (ease < 2 && gen.arenaAt?.(x, z)) return false;
    if (ease < 2 && landmarkNear(gen, x, z, 18)) return false;
    if (ease < 2 && gen.settlementsNear(x, z, 55).length) return false;
    const spacing = ease < 3 ? 36 : 1;
    if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < spacing)) return false;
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
        if (ok(x, z, ease) && reaches(indexAt(x, z))) {
          pick = { ...spec, x, z, h: gen.tile(x, z).h };
          break;
        }
      }
    }
    if (!pick) {
      reaches(seen.length); // Finish the land search before checking fallback sites.
      for (const ease of [2, 3]) {
        const site = land.find((cell) => ok(minX + cell % width, minZ + Math.floor(cell / width), ease));
        if (site === undefined) continue;
        const x = minX + site % width;
        const z = minZ + Math.floor(site / width);
        pick = { ...spec, x, z, h: gen.tile(x, z).h };
        break;
      }
    }
    if (pick) placed.push(pick);
  }
  return placed;
}

/**
 * Picks a deterministic dry, open rally coordinate just outside Hesper's camp ward for a
 * scripted Dewhaven story raid (`dewhaven_1` or `dewhaven_2`).
 *
 * How: Searches an arc `CAMP_RADIUS + 14` to `CAMP_RADIUS + 26` tiles from Hesper's camp on
 * dry, non-lava, non-settled ground so raiders spawn cleanly day or night without being
 * blocked by Hesper's night camp ward.
 * Why: Spawning raid waves directly inside Hesper's camp fails at night because `campWardAt`
 * rejects enemy spawns inside `CAMP_RADIUS`. Placing the raid rally point just outside the
 * clearing lets the wave form immediately and march straight into battle.
 * Benefits:
 * - Guaranteed valid spawn ring for every raider in both scripted Dewhaven raids.
 * - Close enough to Hesper's camp that the player sees and hears the raid right away.
 *
 * @param {import('../generation/worldgen.js').Worldgen} gen - Worldgen instance.
 * @param {{ x: number, z: number }} camp - Hesper's camp descriptor.
 * @param {string} raidId - Scripted raid id (`'dewhaven_1'` or `'dewhaven_2'`).
 * @returns {{ x: number, z: number }} Rally world coordinates.
 */
export function dewhavenRaidSpot(gen, camp, raidId) {
  if (!gen || !camp) return { x: (camp?.x ?? 0) + 22.5, z: (camp?.z ?? 0) + 12.5 };
  const baseAngle = raidId === 'dewhaven_2' ? Math.PI * 1.15 : Math.PI * 0.32;
  const salt = raidId === 'dewhaven_2' ? 989 : 983;
  for (let i = 0; i < 48; i++) {
    const a = baseAngle + (hash2(i, 1, gen.seed + salt) - 0.5) * 1.4;
    const r = CAMP_RADIUS + 14 + hash2(i, 2, gen.seed + salt) * 12;
    const x = Math.round(camp.x + Math.cos(a) * r);
    const z = Math.round(camp.z + Math.sin(a) * r);
    const t = gen.tile(x, z);
    if (!t.water && !t.lava && !t.ice && !t.settled && !t.slabs && !t.land) {
      return { x: x + 0.5, z: z + 0.5 };
    }
  }
  return {
    x: Math.round(camp.x + Math.cos(baseAngle) * (CAMP_RADIUS + 18)) + 0.5,
    z: Math.round(camp.z + Math.sin(baseAngle) * (CAMP_RADIUS + 18)) + 0.5,
  };
}
