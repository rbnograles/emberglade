import { hash2 } from '../core/noise.js';
import { placeNameFor } from './placenames.js';
import { Plan } from './structures.js';

/**
 * Spatial grid cell size (in tiles) for deterministic Dungeon Entrance placement.
 *
 * How: Each `DCELL × DCELL` (240×240) square of the world deterministically rolls whether it hosts
 * a dungeon entrance plaza, its tier (I–VI), its floor depth (10–100 floors), and whether the
 * Adventurers' Guild already manages it or if it is an uncharted dungeon awaiting discovery.
 * Why: Keeping dungeons on a dedicated grid mirrors `CELL` (settlements) and `LCELL` (landmarks)
 * so existing settlements, landmarks, roads, and save worlds remain deterministic and undisturbed.
 * Benefits:
 * - O(1) cached spatial lookups (`dungeonAt`, `dungeonsNear`, `dungeonsIn`).
 * - Zero interference with settlement or landmark coordinates in existing seeds.
 */
export const DCELL = 240;
const DMARGIN = 28;
const DCHANCE = 0.58; // probability per 240x240 cell to attempt a dungeon entrance
const NEAR_ORIGIN = 90; // keep immediate starting spawn clear
export const DUNGEON_RADIUS = 3; // 7x7 stone plaza around the central dungeon_gate
export const GUILD_MANAGED_RATE = 0.7; // ~70% of dungeons start managed by the Guild; ~30% are uncharted

/**
 * Six Dungeon Tiers spanning depths from 10 floors up to 100 floors.
 *
 * How: Each tier specifies a display title, Adventurers' Guild rank equivalent, allowed floor range
 * (`minFloors..maxFloors`, snapped to 5-floor intervals, with Tier VI capable of reaching the full
 * 100 floors), recommended player level band, ore richness, accent color, and its exclusive clear
 * weapon reward pool (defined in `src/game/items.js`).
 * Why: Players encounter diverse dungeons across the world — from brisk 10-floor Iron Delves up
 * to legendary 100-floor Sovereign Spires — each with distinct difficulty, ore yield, and exclusive
 * weapon rewards.
 * Benefits:
 * - Guarantees meaningful variety across 10–100 floor depths and 6 escalating tiers.
 * - Clean single source of truth shared by worldgen, combat scaling, Guild Registry, and UI.
 */
export const DUNGEON_TIERS = [
  {
    tier: 1,
    rank: 'D',
    name: 'Iron Delve',
    minFloors: 10,
    maxFloors: 25,
    recLevel: 15,
    color: '#5ab0d9',
    ores: ['silver_ore'],
    weapons: ['delver_fang', 'crypt_wand'],
    reportCoins: 180,
    reportXpShare: 0.45,
    reportMerit: 2,
  },
  {
    tier: 2,
    rank: 'C',
    name: 'Silver Crypt',
    minFloors: 20,
    maxFloors: 40,
    recLevel: 45,
    color: '#9eb8d6',
    ores: ['silver_ore', 'gold_ore'],
    weapons: ['silver_reaver', 'moonvault_bow'],
    reportCoins: 420,
    reportXpShare: 0.55,
    reportMerit: 3,
  },
  {
    tier: 3,
    rank: 'B',
    name: 'Gilded Sanctum',
    minFloors: 30,
    maxFloors: 60,
    recLevel: 95,
    color: '#f2c94c',
    ores: ['silver_ore', 'gold_ore'],
    weapons: ['gilded_executioner', 'aurelia_scepter'],
    reportCoins: 950,
    reportXpShare: 0.65,
    reportMerit: 4,
  },
  {
    tier: 4,
    rank: 'A',
    name: 'Obsidian Vault',
    minFloors: 45,
    maxFloors: 75,
    recLevel: 190,
    color: '#e07a40',
    ores: ['silver_ore', 'gold_ore', 'crystal'],
    weapons: ['obsidian_cleaver', 'dreadvault_crossbow'],
    reportCoins: 2200,
    reportXpShare: 0.75,
    reportMerit: 5,
  },
  {
    tier: 5,
    rank: 'S',
    name: 'Abyssal Labyrinth',
    minFloors: 60,
    maxFloors: 90,
    recLevel: 380,
    color: '#a86fe0',
    ores: ['silver_ore', 'gold_ore', 'diamond'],
    weapons: ['abyss_reaper', 'voidheart_grimoire'],
    reportCoins: 5000,
    reportXpShare: 0.9,
    reportMerit: 6,
  },
  {
    tier: 6,
    rank: 'SSS',
    name: 'Sovereign Spire',
    minFloors: 80,
    maxFloors: 100,
    recLevel: 700,
    color: '#ff3a6a',
    ores: ['silver_ore', 'gold_ore', 'diamond', 'starmetal_ore'],
    weapons: ['cataclysm_greatsword', 'chronicle_staff'],
    reportCoins: 12000,
    reportXpShare: 1.1,
    reportMerit: 8,
  },
];

const SUFFIXES = [
  ['Delve', 'Hollow', 'Burrow', 'Shaft'],
  ['Crypt', 'Catacomb', 'Sepulchre', 'Vault'],
  ['Sanctum', 'Treasury', 'Hall', 'Reliquary'],
  ['Citadel', 'Keep', 'Forge', 'Bastion'],
  ['Labyrinth', 'Chasm', 'Maw', 'Depths'],
  ['Spire', 'Abyss', 'Throne', 'Cataclysm'],
];

/**
 * Looks up a dungeon tier specification by its 1-based tier number (`1..6`).
 *
 * How: Clamps `tier` to `[1, DUNGEON_TIERS.length]` and indexes `DUNGEON_TIERS`.
 * Why: Prevents out-of-range crashes when loading saves or computing tier rewards.
 * Benefits:
 * - Guaranteed valid tier metadata for every call site.
 *
 * @param {number} tier - 1-based dungeon tier (`1..6`).
 * @returns {typeof DUNGEON_TIERS[number]} Tier definition object.
 */
export function dungeonTierDef(tier) {
  const idx = Math.max(0, Math.min(DUNGEON_TIERS.length - 1, (Math.round(tier) || 1) - 1));
  return DUNGEON_TIERS[idx];
}

/**
 * Picks a deterministic dungeon tier (1–6) biased by distance from world origin while retaining
 * tier variety across every region.
 *
 * How: Combines radial distance (`dist = hypot(x, z)`) with a seeded roll so near-origin lands
 * host mostly Tiers I–III, mid-world hosts Tiers II–V, and outer continents/harsh lands host
 * Tiers IV–VI (including 100-floor Sovereign Spires), while still allowing occasional high- or
 * low-tier surprises.
 * Why: Gives early adventurers accessible 10–30 floor delves nearby while rewarding outward
 * exploration with deeper 60–100 floor high-tier dungeons.
 * Benefits:
 * - Natural RPG difficulty gradient without locking any tier to a single narrow ring.
 *
 * @param {number} x - Dungeon anchor X tile.
 * @param {number} z - Dungeon anchor Z tile.
 * @param {number} roll - Seeded uniform random number in `[0, 1)`.
 * @returns {number} Tier number from `1` to `6`.
 */
export function pickDungeonTier(x, z, roll) {
  const dist = Math.hypot(x, z);
  let weights;
  if (dist < 450) weights = [0.42, 0.32, 0.16, 0.06, 0.03, 0.01];
  else if (dist < 1100) weights = [0.18, 0.28, 0.26, 0.16, 0.08, 0.04];
  else if (dist < 2200) weights = [0.08, 0.14, 0.24, 0.26, 0.18, 0.10];
  else weights = [0.04, 0.08, 0.14, 0.22, 0.26, 0.26];
  let acc = 0;
  for (let i = 0; i < weights.length; i++) {
    acc += weights[i];
    if (roll < acc) return i + 1;
  }
  return 6;
}

/**
 * Computes a deterministic floor count between `10` and `100` for a dungeon of a given tier.
 *
 * How: Maps `roll` onto 5-floor steps inside `[def.minFloors, def.maxFloors]` and guarantees
 * that top rolls in Tier VI produce full 100-floor dungeons.
 * Why: Satisfies the design requirement that dungeons range from 10 to 100 floors with varying
 * depths per dungeon rather than every dungeon sharing the same depth.
 * Benefits:
 * - Clean, readable floor totals (10, 15, 20, ..., 100) that pair nicely with 10-floor boss milestones.
 *
 * @param {number} tier - Dungeon tier (`1..6`).
 * @param {number} roll - Seeded uniform random number in `[0, 1)`.
 * @returns {number} Total floor count in `[10, 100]`.
 */
export function pickDungeonFloors(tier, roll) {
  const def = dungeonTierDef(tier);
  const steps = Math.floor((def.maxFloors - def.minFloors) / 5) + 1;
  const idx = Math.min(steps - 1, Math.floor(roll * steps));
  return Math.max(10, Math.min(100, def.minFloors + idx * 5));
}

/**
 * Builds the 7×7 overworld stone plaza and entrance monolith (`dungeon_gate`) for a dungeon.
 *
 * How: Lays a dressed stone floor plaza with corner carved pillars, flanking lanterns, and the
 * indestructible `dungeon_gate` at `(0, 0)` carrying `dungeonKey` and `tier`.
 * Why: Gives every dungeon a distinct, atmospheric physical presence in the 3D world that players
 * can spot from afar and walk right up to.
 * Benefits:
 * - Consistent with `structures.js` / `landmarks.js` `Plan` format so `Worldgen.settledCell`
 *   renders it with zero custom chunk geometry code.
 *
 * @param {string} key - Unique dungeon key (`"cellX,cellZ"`).
 * @param {number} tier - Dungeon tier (`1..6`).
 * @returns {Map<string, Object>} Plan cell map keyed by `"dx,dz"`.
 */
function buildDungeonCells(key, tier) {
  const plan = new Plan();
  const r = DUNGEON_RADIUS;
  for (let dz = -r; dz <= r; dz++) {
    for (let dx = -r; dx <= r; dx++) {
      if (Math.hypot(dx, dz) <= r + 0.4) plan.at(dx, dz).floor = 'stone_floor';
    }
  }
  plan.at(0, 0).obj = { t: 'dungeon_gate', placed: true, fixed: true, dungeonKey: key, tier };
  for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
    plan.at(dx, dz).obj = { t: 'standing_stone', placed: true, fixed: true };
  }
  plan.at(-2, 0).obj = { t: 'lantern', placed: true, fixed: true };
  plan.at(2, 0).obj = { t: 'lantern', placed: true, fixed: true };
  return plan.cells;
}

/**
 * Verifies dry, reasonably flat ground for a dungeon entrance plaza.
 *
 * How: Samples center and 8 perimeter points within radius `r`, rejecting water, lava, ice,
 * rugged landforms, or steep height deltas (`> 1.5`).
 * Why: Ensures dungeon gates never spawn floating over cliffs, submerged underwater, or embedded
 * in lava pools.
 * Benefits:
 * - Reliable walkability to every generated dungeon entrance.
 *
 * @param {(x: number, z: number) => Object} natural - Untouched terrain sampler.
 * @param {number} x - Candidate X coordinate.
 * @param {number} z - Candidate Z coordinate.
 * @param {number} [r=DUNGEON_RADIUS + 1] - Footprint radius to validate.
 * @returns {number|null} Snapped half-block elevation or `null` if unsuitable.
 */
function flatGround(natural, x, z, r = DUNGEON_RADIUS + 1) {
  const here = natural(x, z);
  if (here.water || here.lava || here.ice || here.land || here.slabs || here.shore) return null;
  for (const [dx, dz] of [[-r, -r], [r, -r], [-r, r], [r, r], [0, -r], [0, r], [-r, 0], [r, 0]]) {
    const t = natural(x + dx, z + dz);
    if (t.water || t.lava || t.ice || t.land || t.slabs || Math.abs(t.h - here.h) > 1.5) return null;
  }
  return Math.max(0, Math.round(here.h * 2) / 2);
}

/**
 * Deterministically plans the dungeon entrance (if any) for one `DCELL × DCELL` world grid cell.
 *
 * How: Uses seeded `hash2` rolls to decide presence, try up to 8 candidate coordinates inside the
 * cell (respecting `NEAR_ORIGIN` and caller `clear(x, z)` checks for settlements/landmarks/sites),
 * then assigns Tier (`1..6`), Floor Count (`10..100`), Guild Management status (`~70%` Guild-Managed,
 * `~30%` uncharted newly discoverable), name, and entrance plaza cells.
 * Why: Pure function of `(seed, cellX, cellZ)` so dungeons never drift between sessions and can
 * be queried lazily by chunks, maps, and proximity discovery.
 * Benefits:
 * - Zero world-startup overhead; cells compute on demand and cache in `Worldgen.dungeons`.
 * - Guarantees a balanced mix of Guild-Managed and Newly Discoverable uncharted dungeons.
 *
 * @param {number} seed - World seed.
 * @param {number} cellX - Dungeon grid X coordinate.
 * @param {number} cellZ - Dungeon grid Z coordinate.
 * @param {(x: number, z: number) => Object} natural - Untouched terrain sampler.
 * @param {(x: number, z: number) => boolean} [clear=() => true] - Clearance check against settlements/landmarks.
 * @returns {Object|null} Dungeon descriptor or `null` when the cell has no dungeon.
 */
export function planDungeon(seed, cellX, cellZ, natural, clear = () => true) {
  if (hash2(cellX, cellZ, seed + 881) >= DCHANCE) return null;
  const x0 = cellX * DCELL + DMARGIN;
  const z0 = cellZ * DCELL + DMARGIN;
  const span = DCELL - DMARGIN * 2;
  const key = `${cellX},${cellZ}`;

  for (let k = 0; k < 8; k++) {
    const x = x0 + Math.floor(hash2(cellX, cellZ, seed + 882 + k * 2) * span);
    const z = z0 + Math.floor(hash2(cellX, cellZ, seed + 883 + k * 2) * span);
    if (Math.hypot(x, z) < NEAR_ORIGIN) continue;
    if (!clear(x, z)) continue;
    const h = flatGround(natural, x, z);
    if (h === null) continue;

    const tier = pickDungeonTier(x, z, hash2(cellX, cellZ, seed + 901));
    const totalFloors = pickDungeonFloors(tier, hash2(cellX, cellZ, seed + 902));
    const initialManaged = hash2(cellX, cellZ, seed + 903) < GUILD_MANAGED_RATE;
    const tierDef = dungeonTierDef(tier);
    const place = placeNameFor('dungeon', seed + 19, cellX, cellZ);
    const suffixPool = SUFFIXES[tier - 1];
    const suffix = suffixPool[Math.floor(hash2(cellX, cellZ, seed + 904) * suffixPool.length)];
    const biome = natural(x, z).biome;

    return {
      key,
      kind: 'dungeon',
      name: `${place} ${suffix}`,
      tier,
      rank: tierDef.rank,
      tierName: tierDef.name,
      totalFloors,
      initialManaged,
      biome,
      color: tierDef.color,
      x,
      z,
      h,
      radius: DUNGEON_RADIUS,
      cells: buildDungeonCells(key, tier),
    };
  }
  return null;
}

/**
 * Checks whether tile `(x, z)` lies within a dungeon entrance's leveled stone plaza.
 *
 * @param {Object|null} d - Dungeon descriptor.
 * @param {number} x - World tile X.
 * @param {number} z - World tile Z.
 * @returns {boolean} True when `(x, z)` is part of the dungeon entrance footprint.
 */
export function dungeonCovers(d, x, z) {
  return !!d && Math.abs(x - d.x) <= d.radius && Math.abs(z - d.z) <= d.radius;
}
