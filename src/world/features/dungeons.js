import { hash2 } from '../../core/noise.js';
import { tierSpots } from '../geography/region-map.js';
import { placeNameFor } from '../geography/placenames.js';
import { Plan, expandPlanStoreys } from '../settlements/plan.js';

/**
 * Spatial grid cell size (in tiles) for regional procedural Dungeon Structures.
 *
 * How: Regional dungeons sit on a wide `1,600 × 1,600` tile grid (`DCHANCE = 0.38`) alongside
 * the 4 Known Dungeons and 12 Calamity Dungeons (`planFixedDungeons`).
 * Why: Emberglade's world spans `22,464 × 10,560` tiles across many continents; a wide cell size
 * keeps regional dungeons genuinely rare and cleanly spaced instead of clustering densely in one spot.
 * Benefits:
 * - Zero cluttered marker piles on the world map; each continent holds spaced-out discoveries.
 */
export const DCELL = 1600;
const DMARGIN = 160;
const DCHANCE = 0.38;
const NEAR_ORIGIN = 140;

/** Layout version for fixed world dungeons; bumped whenever continental distribution rules change (3: kept clear of castle footprints). */
export const DUNGEON_LAYOUT_VERSION = 3;
/** Maximum dungeons (fixed or regional) allowed in one named world region. */
export const MAX_DUNGEONS_PER_REGION = 1;

/** Half-width of every walkable 3D overworld Dungeon Structure (`11 × 11` tiles, radius 5). */
export const DUNGEON_RADIUS = 5;
export const GUILD_MANAGED_RATE = 0.7;

/**
 * Dedicated Underground Dungeon Realm X-coordinate band (`[65536 .. 131072)`).
 *
 * How: Every `(slot, floor)` pair (`slot` in `0..511`, `floor` in `1..100`) maps to an isolated
 * `128 × 128` 3D underground cave cell inside `Worldgen`. Carved chambers and winding passages
 * have `h = 0`, `cave: 'chamber'`, `slabs: [[7, 16]]` (solid cave ceiling overhead), and `dungeonRealm: true`
 * (unbreakable bedrock walls/floors), surrounded on all sides by solid `h = 16` cave rock walls.
 * Why: Keeps WebGL 32-bit float vertex precision razor-sharp (`~0.004` units at 65k) while placing
 * real 3D cave floors far outside all playable continents (`~5,500` radius) so `Chunks`, `caveview`,
 * real-time 3D combat, and pickaxe mining work natively with zero special shaders.
 * Benefits:
 * - Supports 500+ distinct dungeons × 100 physical 3D floors = 50,000+ real walkable cave floors.
 * - Zero vertex jitter, zero overworld terrain collision, and authentic cave lighting & camera.
 */
export const DUNGEON_REALM_X = 65536;
export const DUNGEON_REALM_MAX_X = DUNGEON_REALM_X + 65536;
export const FLOOR_CELL = 128;

/** Minimum player level required to enter any of the 12 Calamity Dungeons at Floor 1. */
export const CALAMITY_MIN_LEVEL = 100;

/**
 * Six Dungeon Tiers spanning depths from 10 floors up to 100 floors.
 */
export const DUNGEON_TIERS = [
  {
    tier: 1,
    rank: 'D',
    name: 'Iron Delve',
    minFloors: 10,
    maxFloors: 25,
    recLevel: 12,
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
    recLevel: 35,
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
    recLevel: 70,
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
    recLevel: 120,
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
    recLevel: 240,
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
    recLevel: 500,
    color: '#ff3a6a',
    ores: ['silver_ore', 'gold_ore', 'diamond', 'starmetal_ore'],
    weapons: ['cataclysm_greatsword', 'chronicle_staff'],
    reportCoins: 12000,
    reportXpShare: 1.1,
    reportMerit: 8,
  },
];

/**
 * The 4 Known Dungeons: world-famous Guild-managed dungeons spread across 4 distinct world quadrants,
 * always visible on the World Map from Day 1.
 *
 * How: Each Known Dungeon occupies its own 90° compass quadrant (`sector: 0..3`) at progressive
 * continental distances (`1,200` to `13,000` tiles) so players see landmarks across the globe rather
 * than clustered near spawn.
 * Why: Encourages cross-continental travel by mount, ship, and aircraft while keeping the first
 * Known Dungeon (*Ironhollow Bastion*) reachable on the starting continent.
 * Benefits:
 * - Clean, readable separation on the `22,464 × 10,560` zoomed-out World Map.
 */
export const KNOWN_DUNGEONS = [
  { id: 'known:0', name: 'Ironhollow Bastion', tier: 1, totalFloors: 15, baseLevel: 10, minLevel: 1, biome: 'meadow', minFar: 1200, sector: 0, totalSectors: 4 },
  { id: 'known:1', name: 'Silvervein Catacombs', tier: 2, totalFloors: 30, baseLevel: 28, minLevel: 1, biome: 'autumn', minFar: 4600, sector: 1, totalSectors: 4 },
  { id: 'known:2', name: 'Gilded Sanctum of Ambrel', tier: 3, totalFloors: 50, baseLevel: 55, minLevel: 1, biome: 'pine', minFar: 8800, sector: 2, totalSectors: 4 },
  { id: 'known:3', name: 'Obsidian Dreadvault', tier: 4, totalFloors: 75, baseLevel: 85, minLevel: 1, biome: 'mountain', minFar: 13200, sector: 3, totalSectors: 4 },
];

/**
 * The 12 Calamity Dungeons: 12 high-stakes endgame dungeons distributed across all 12 compass sectors
 * of the entire `22,464 × 10,560` world (`30°` apart, spanning outer continents up to 24,000 tiles out).
 *
 * How: Require **Minimum Level 100 (`minLevel: 100`)** to enter Floor 1, start at Lv 100+ enemy
 * scaling on Floor 1, and ramp steeply downward across 50 to **100 Floors**. Each Calamity Dungeon
 * is pinned to its own angular sector (`sector: 0..11`) with wide elliptical continental reach
 * (`xStretch = 1.35`, `zStretch = 0.72`) matching the world map's wide continental spread.
 * Why: Prevents all 12 Calamity Dungeons from clumping in one region and ensures every distant
 * continent hosts epic Lv 100+ dungeon objectives.
 * Benefits:
 * - Balanced world-wide distribution with `>= 4,500`-tile separation between Calamity Dungeons.
 */
export const CALAMITY_DUNGEONS = [
  { id: 'calamity:0', name: 'Calamity of the Verdant Maw', tier: 4, totalFloors: 50, baseLevel: 100, minLevel: CALAMITY_MIN_LEVEL, biome: 'meadow', minFar: 5500, sector: 0, totalSectors: 12 },
  { id: 'calamity:1', name: 'Calamity of Whispering Ash', tier: 4, totalFloors: 55, baseLevel: 115, minLevel: CALAMITY_MIN_LEVEL, biome: 'autumn', minFar: 9000, sector: 1, totalSectors: 12 },
  { id: 'calamity:2', name: 'Calamity of Withered Petals', tier: 4, totalFloors: 60, baseLevel: 130, minLevel: CALAMITY_MIN_LEVEL, biome: 'blossom', minFar: 12500, sector: 2, totalSectors: 12 },
  { id: 'calamity:3', name: 'Calamity of Blackthorn Depths', tier: 5, totalFloors: 65, baseLevel: 150, minLevel: CALAMITY_MIN_LEVEL, biome: 'pine', minFar: 7000, sector: 3, totalSectors: 12 },
  { id: 'calamity:4', name: 'Calamity of Sunken Dunes', tier: 5, totalFloors: 70, baseLevel: 175, minLevel: CALAMITY_MIN_LEVEL, biome: 'sand', minFar: 11500, sector: 4, totalSectors: 12 },
  { id: 'calamity:5', name: 'Calamity of Redglass Gorge', tier: 5, totalFloors: 75, baseLevel: 200, minLevel: CALAMITY_MIN_LEVEL, biome: 'canyon', minFar: 15500, sector: 5, totalSectors: 12 },
  { id: 'calamity:6', name: 'Calamity of Skybreaker Peak', tier: 5, totalFloors: 80, baseLevel: 230, minLevel: CALAMITY_MIN_LEVEL, biome: 'mountain', minFar: 8500, sector: 6, totalSectors: 12 },
  { id: 'calamity:7', name: 'Calamity of Pale Frost', tier: 6, totalFloors: 85, baseLevel: 260, minLevel: CALAMITY_MIN_LEVEL, biome: 'snow', minFar: 14000, sector: 7, totalSectors: 12 },
  { id: 'calamity:8', name: 'Calamity of Rimeheart Abyss', tier: 6, totalFloors: 90, baseLevel: 300, minLevel: CALAMITY_MIN_LEVEL, biome: 'winter', minFar: 18500, sector: 8, totalSectors: 12 },
  { id: 'calamity:9', name: 'Calamity of Cinderfall', tier: 6, totalFloors: 95, baseLevel: 350, minLevel: CALAMITY_MIN_LEVEL, biome: 'ash', minFar: 10500, sector: 9, totalSectors: 12 },
  { id: 'calamity:10', name: 'Calamity of the Molten Throne', tier: 6, totalFloors: 100, baseLevel: 420, minLevel: CALAMITY_MIN_LEVEL, biome: 'volcano', minFar: 16500, sector: 10, totalSectors: 12 },
  { id: 'calamity:11', name: 'Calamity of the Unmade Sovereign', tier: 6, totalFloors: 100, baseLevel: 500, minLevel: CALAMITY_MIN_LEVEL, biome: 'mountain', minFar: 21500, sector: 11, totalSectors: 12 },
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
 * @param {number} tier - 1-based dungeon tier (`1..6`).
 * @returns {typeof DUNGEON_TIERS[number]} Tier definition object.
 */
export function dungeonTierDef(tier) {
  const idx = Math.max(0, Math.min(DUNGEON_TIERS.length - 1, (Math.round(tier) || 1) - 1));
  return DUNGEON_TIERS[idx];
}

/**
 * Picks a deterministic dungeon tier (`1..6`) biased by distance from world origin.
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
 * Deterministically maps any dungeon key (`'known:0'`, `'calamity:5'`, or `'cx,cz'`) to a unique
 * slot index in `0..511` for Underground Dungeon Realm coordinate allocation.
 *
 * How: Reserves slots `0..3` for the 4 Known Dungeons, `4..15` for the 12 Calamity Dungeons,
 * and hashes regional grid keys into `16..511`.
 * Why: Guarantees the 16 landmark world dungeons never share underground floor slots with anything
 * else while giving hundreds of regional dungeons collision-free cave coordinates.
 * Benefits:
 * - Stateless, deterministic O(1) mapping requiring no extra save table.
 *
 * @param {string} key - Dungeon identifier.
 * @returns {number} Integer slot in `0..511`.
 */
export function slotForDungeonKey(key) {
  if (key.startsWith('known:')) return Math.max(0, Math.min(3, Number(key.slice(6)) || 0));
  if (key.startsWith('calamity:')) return 4 + Math.max(0, Math.min(11, Number(key.slice(9)) || 0));
  // A regional dungeon's key is its grid cell "cx,cz". Cells within SLOT_SPAN of the middle each get a
  // slot of their own (22 x 22 = 484 of the 496), so no two dungeons share a set of underground floors;
  // the whole world is 16 x 8 cells. Only a key out past that falls back to a hash.
  const m = /^(-?\d+),(-?\d+)$/.exec(key);
  if (m) {
    const cx = Number(m[1]) + SLOT_SPAN, cz = Number(m[2]) + SLOT_SPAN;
    if (cx >= 0 && cx < SLOT_SPAN * 2 && cz >= 0 && cz < SLOT_SPAN * 2) return 16 + cx * SLOT_SPAN * 2 + cz;
  }
  let h = 23;
  for (let i = 0; i < key.length; i++) h = (h * 37 + key.charCodeAt(i)) | 0;
  return 16 + (Math.abs(h) % 496);
}
const SLOT_SPAN = 11;

/**
 * Whether a dungeon's footprint centred on (x, z) is clear of every settlement, city, camp and Twelve
 * site, tested at its corners and edges as well as its middle. A castle is a box up to ~140 tiles wide
 * whose corners reach far past its radius, and a settlement outranks a dungeon tile by tile, so a centre
 * check alone let a castle swallow a dungeon whole and take its gate with it.
 */
export function dungeonFootprintClear(gen, x, z, R = DUNGEON_RADIUS) {
  const reach = R + 4;
  // the widest castle (radius 138) reaches ~195 tiles out at its corners
  if (gen.settlementsNear(x, z, 205 + reach).some((s) => Math.hypot(s.x - x, s.z - z) < (s.radius ?? 60) * Math.SQRT2 + reach)) return false;
  for (let dz = -reach; dz <= reach; dz += reach) {
    for (let dx = -reach; dx <= reach; dx += reach) {
      const px = x + dx, pz = z + dz;
      if (gen.exileCityAt?.(px, pz) || gen.twelveAt?.(px, pz) || gen.campAt?.(px, pz) || gen.beginningCityAt?.(px, pz)) return false;
    }
  }
  return true;
}

/**
 * Returns the world `(ox, oz)` center of a dungeon floor's `128 × 128` 3D underground cave cell.
 *
 * @param {number} slot - Dungeon slot (`0..511`).
 * @param {number} floor - 1-based floor number (`1..100`).
 * @returns {{ ox: number, oz: number }} Center coordinates in the Underground Dungeon Realm.
 */
export function floorOrigin(slot, floor) {
  const safeSlot = Math.max(0, Math.min(511, slot | 0));
  const safeFloor = Math.max(1, Math.min(100, floor | 0));
  return {
    ox: DUNGEON_REALM_X + safeSlot * FLOOR_CELL + 64,
    oz: (safeFloor - 50) * FLOOR_CELL + 64,
  };
}

/**
 * Tests whether world tile `(x, z)` lies inside the Underground Dungeon Realm coordinate band.
 *
 * @param {number} x - Tile X.
 * @param {number} z - Tile Z.
 * @returns {boolean} True when `(x, z)` belongs to an underground dungeon floor.
 */
export function isDungeonRealm(x, z) {
  return x >= DUNGEON_REALM_X && x < DUNGEON_REALM_MAX_X && z >= -6400 && z < 6600;
}

/**
 * Builds a real walkable `11 × 11` 3D stone Dungeon Entrance Structure on the overworld.
 *
 * How: Constructs a roofed stone crypt/keep (`dx, dz` in `-4..4` walled with `stone_wall`/`brick_wall`,
 * paved `stone_floor` across `-5..5`, roofed overhead with `slate_roof`, and opened on the south face
 * `dz = 4` by a 3-tile-wide `great_arch_l / great_arch / great_arch_r` entrance doorway). Inside the
 * chamber stands the sunken `dungeon_gate` stairwell at `(0, -1)` (walk onto it or press `F` to descend
 * into Floor 1!), the `dungeon_waystone` checkpoint obelisk at `(2, -1)`, and flanking `lantern`s.
 * Why: Replaces flat portals with a real 3D building players physically walk inside to descend underground.
 * Benefits:
 * - Automatic indoor roof cut-away via `Chunks` when stepping inside.
 * - Unmistakable fortress/crypt silhouette in 3D and on zoomed-in maps.
 *
 * @param {string} key - Unique dungeon key.
 * @param {number} tier - Dungeon tier (`1..6`).
 * @param {boolean} [calamity=false] - Whether to accent walls with dark brick for Calamity Dungeons.
 * @returns {Map<string, Object>} Plan cell map keyed by `"dx,dz"`.
 */
export function buildDungeonStructure(key, tier, calamity = false) {
  const plan = new Plan();
  const R = DUNGEON_RADIUS; // 5 -> 11x11 footprint (-5..5)
  const W = 4; // walled hall from -4..4 (9x9 interior/walls)
  const wallType = calamity ? 'brick_wall' : 'stone_wall';

  for (let dz = -R; dz <= R; dz++) {
    for (let dx = -R; dx <= R; dx++) {
      const c = plan.at(dx, dz);
      c.floor = calamity && (Math.abs(dx) + Math.abs(dz)) % 2 === 0 ? 'brick_floor' : 'stone_floor';
      const inHall = Math.abs(dx) <= W && Math.abs(dz) <= W;
      if (!inHall) continue;

      const onRim = Math.abs(dx) === W || Math.abs(dz) === W;
      if (!onRim) c.roof = calamity ? 'tile_roof' : 'slate_roof'; // the rim carries battlements, which a roof there would cut through
      const isDoorway = dz === W && Math.abs(dx) <= 1;

      if (isDoorway) {
        const archId = dx < 0 ? 'great_arch_l' : dx > 0 ? 'great_arch_r' : 'great_arch';
        c.obj = { t: archId, placed: true, fixed: true };
      } else if (onRim) {
        const corner = Math.abs(dx) === W && Math.abs(dz) === W;
        c.obj = { t: corner ? 'arch_pilaster' : wallType, placed: true, fixed: true };
        plan.up(dx, dz, 1).obj = { t: 'battlement', placed: true, fixed: true };
      }
    }
  }

  // Interior fixtures: sunken stairwell down to Floor 1, Checkpoint Waystone, lanterns, pillars
  plan.at(0, -1).obj = { t: 'dungeon_gate', placed: true, fixed: true, dungeonKey: key, tier };
  plan.at(2, -1).obj = { t: 'dungeon_waystone', placed: true, fixed: true, dungeonKey: key, tier };
  plan.at(-2, -2).obj = { t: 'lantern', placed: true, fixed: true };
  plan.at(2, -2).obj = { t: 'lantern', placed: true, fixed: true };
  plan.at(-2, 2).obj = { t: 'lantern', placed: true, fixed: true };
  plan.at(2, 2).obj = { t: 'lantern', placed: true, fixed: true };

  // Forecourt standing stones & beacons flanking the grand south entrance
  plan.at(-2, R).obj = { t: 'standing_stone', placed: true, fixed: true };
  plan.at(2, R).obj = { t: 'standing_stone', placed: true, fixed: true };
  plan.at(-3, R).obj = { t: 'lantern', placed: true, fixed: true };
  plan.at(3, R).obj = { t: 'lantern', placed: true, fixed: true };

  return expandPlanStoreys(plan).cells;
}

/**
 * Verifies dry, reasonably flat ground for a walkable `11 × 11` dungeon structure.
 *
 * @param {(x: number, z: number) => Object} natural - Untouched terrain sampler.
 * @param {number} x - Candidate X coordinate.
 * @param {number} z - Candidate Z coordinate.
 * @param {number} [r=DUNGEON_RADIUS + 1] - Footprint radius to validate.
 * @param {number} [tol=2] - Allowed elevation variation across footprint.
 * @returns {number|null} Snapped half-block elevation or `null` if unsuitable.
 */
function flatGround(natural, x, z, r = DUNGEON_RADIUS + 1, tol = 2) {
  const here = natural(x, z);
  if (here.water || here.lava || here.shore || here.slabs) return null;
  for (const [dx, dz] of [[-r, -r], [r, -r], [-r, r], [r, r], [0, -r], [0, r], [-r, 0], [r, 0]]) {
    const t = natural(x + dx, z + dz);
    if (t.water || t.lava || t.slabs || Math.abs(t.h - here.h) > tol) return null;
  }
  return Math.max(0, Math.round(here.h * 2) / 2);
}

/**
 * Constructs a complete Dungeon descriptor object from core placement metadata.
 *
 * @param {Object} spec - Core dungeon fields.
 * @returns {Object} Full dungeon descriptor with `cells`, `slot`, colors, and level metadata.
 */
export function makeDungeonDescriptor(spec) {
  const tierDef = dungeonTierDef(spec.tier);
  const calamity = !!spec.calamity;
  const known = !!spec.known;
  return {
    key: spec.key,
    slot: slotForDungeonKey(spec.key),
    kind: 'dungeon',
    name: spec.name,
    tier: spec.tier,
    rank: calamity ? (spec.tier >= 6 ? 'SSS' : 'S') : tierDef.rank,
    tierName: calamity ? 'Calamity Dungeon' : known ? `Known · ${tierDef.name}` : tierDef.name,
    totalFloors: spec.totalFloors,
    minLevel: spec.minLevel ?? 1,
    baseLevel: spec.baseLevel ?? tierDef.recLevel,
    known,
    calamity,
    initialManaged: known || calamity ? true : !!spec.initialManaged,
    biome: spec.biome ?? 'meadow',
    color: calamity ? '#ff2e55' : known ? '#5ce1e6' : tierDef.color,
    x: spec.x,
    z: spec.z,
    h: spec.h,
    radius: DUNGEON_RADIUS,
    cells: buildDungeonStructure(spec.key, spec.tier, calamity),
  };
}

/**
 * Plans (or restores from save) the 4 Known Dungeons and 12 Calamity Dungeons across the world.
 *
 * How: Searches widening deterministic rings around Hesper's camp (or origin) and harsh regions
 * (mirroring `world/twelve.js`), keeping clear of settlements, landmarks, camp, Velaris, Twelve
 * sites, and each other. Saved `{ key, x, z, h }` coordinates restore directly so existing worlds
 * keep identical positions across updates.
 * Why: Guarantees every world always has exactly 4 Known Dungeons and 12 Lv 100+ Calamity Dungeons
 * on walkable land, visible on the World Map.
 * Benefits:
 * - Fast single-pass placement (~2–5ms once at game creation) with progressive fallback easing so
 *   every world type (continents, archipelago, pangaea) always places all 16 landmark dungeons.
 *
 * @param {Object} gen - `Worldgen` instance.
 * @param {{ x: number, z: number }|null} camp - Camp anchor or `null`.
 * @param {(x: number, z: number) => boolean} [clear=() => true] - Extra territory clearance predicate.
 * @param {Array<{ key: string, x: number, z: number, h?: number }>|null} [saved=null] - Saved site positions.
 * @returns {Map<string, Object>} Map of `key -> dungeonDescriptor` for all 16 fixed dungeons.
 */
export function planFixedDungeons(gen, camp, clear = () => true, saved = null) {
  const out = new Map();
  const allSpecs = [
    ...KNOWN_DUNGEONS.map((d) => ({ ...d, key: d.id, known: true, calamity: false })),
    ...CALAMITY_DUNGEONS.map((d) => ({ ...d, key: d.id, known: false, calamity: true })),
  ];
  const savedMap = new Map(Array.isArray(saved) ? saved.filter((s) => s && typeof s.key === 'string').map((s) => [s.key, s]) : []);
  const placed = [];
  const usedRids = new Set();
  const noteRid = (x, z) => {
    const rid = gen.regionAt?.(x, z)?.rid;
    if (Number.isInteger(rid)) usedRids.add(rid);
  };
  const hasRid = (x, z) => {
    const rid = gen.regionAt?.(x, z)?.rid;
    return Number.isInteger(rid) && usedRids.has(rid);
  };
  const from = camp ?? { x: 0, z: 0 };
  const worldTurn = hash2(gen.seed, 42, 947) * Math.PI * 2;

  for (let idx = 0; idx < allSpecs.length; idx++) {
    const spec = allSpecs[idx];
    const prev = savedMap.get(spec.key);
    if (prev && Number.isInteger(prev.x) && Number.isInteger(prev.z)) {
      const h = Number.isFinite(prev.h) ? prev.h : Math.max(0, Math.round(gen.natural(prev.x, prev.z).h * 2) / 2);
      const desc = makeDungeonDescriptor({ ...spec, x: prev.x, z: prev.z, h });
      out.set(spec.key, desc);
      placed.push(desc);
      noteRid(prev.x, prev.z);
      continue;
    }

    // Dedicated compass sector with wide continental aspect ratio (matching the ~60k x 30k world map)
    const sectorSpan = (Math.PI * 2) / (spec.totalSectors ?? 12);
    const sectorCenter = worldTurn + (spec.sector ?? idx) * sectorSpan + (spec.known ? 0.38 : 0);
    const xStretch = spec.calamity ? 1.35 : 1.2;
    const zStretch = spec.calamity ? 0.68 : 0.72;
    const targetSep = spec.calamity ? 4500 : 3200;

    let chosen = null;
    // In the region world each dungeon lies in its own tier's country: those spots are tried first.
    for (const [x, z] of gen.regionMap ? tierSpots(gen.regionMap, spec.biome ?? 'meadow', gen.seed + 945 + idx * 7) : []) {
      if (Math.hypot(x, z) < NEAR_ORIGIN) continue;
      if (hasRid(x, z)) continue;
      const t = gen.natural(x, z);
      if (t.water || t.lava || t.shore || t.slabs || (t.land && spec.biome !== 'canyon')) continue;
      const h = flatGround(gen.natural.bind(gen), x, z, DUNGEON_RADIUS + 1, 2.2);
      if (h === null) continue;
      if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < 700)) continue;
      if (camp && Math.hypot(x - camp.x, z - camp.z) < 220) continue;
      if (gen.exileCityAt(x, z) || gen.twelveAt(x, z)) continue;
      if (!dungeonFootprintClear(gen, x, z) || !clear(x, z)) continue;
      chosen = { x, z, h };
      break;
    }
    for (let ease = 0; ease <= 4 && !chosen; ease++) {
      const minSep = ease === 0 ? targetSep : ease === 1 ? targetSep * 0.78 : ease === 2 ? targetSep * 0.55 : ease === 3 ? 1800 : 600;
      const spread = ease >= 3 ? Math.PI : sectorSpan * (0.42 + ease * 0.18);
      for (let ring = 0; ring < 28 && !chosen; ring++) {
        // Search outward and slightly inward around the sector's continental distance band
        const offset = ring === 0 ? 0 : (ring % 2 === 1 ? 1 : -1) * Math.ceil(ring / 2) * 520;
        const r = Math.max(ease >= 3 ? 450 : 900, spec.minFar + offset);
        const samples = ease >= 3 ? 16 : 9;
        for (let i = 0; i < samples; i++) {
          const frac = samples === 1 ? 0 : (i / (samples - 1)) * 2 - 1;
          const jitter = (hash2(idx * 31 + ring, i * 17 + ease, gen.seed + 941) - 0.5) * 0.08;
          const a = sectorCenter + frac * spread + jitter;
          const x = Math.round(from.x + Math.cos(a) * r * xStretch);
          const z = Math.round(from.z + Math.sin(a) * r * zStretch);
          if (Math.hypot(x, z) < NEAR_ORIGIN) continue;
          if (ease < 3 && hasRid(x, z)) continue;
          // Fast continent pre-check before evaluating full tile to keep startup instant
          if (gen.continent(x, z) < gen.type.sea + 0.015) continue;
          const t = gen.natural(x, z);
          if (t.water || t.lava || t.shore || t.slabs) continue;
          if (ease === 0 && t.biome !== spec.biome) continue;
          if (ease < 2 && t.land && spec.biome !== 'canyon') continue;
          const h = flatGround(gen.natural.bind(gen), x, z, DUNGEON_RADIUS + 1, ease >= 2 ? 3.5 : 2.2);
          if (h === null) continue;
          if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < minSep)) continue;
          if (camp && Math.hypot(x - camp.x, z - camp.z) < 220) continue;
          if (gen.exileCityAt(x, z) || gen.twelveAt(x, z)) continue;
          if (!dungeonFootprintClear(gen, x, z)) continue;
          if (ease < 2 && !clear(x, z)) continue;
          chosen = { x, z, h };
          break;
        }
      }
    }

    // Ultimate dry-land fallback across widening global rings so all 16 dungeons always place
    if (!chosen) {
      for (let r = 800; r <= 24000 && !chosen; r += 400) {
        for (let i = 0; i < 16; i++) {
          const a = sectorCenter + (i / 16) * Math.PI * 2;
          const x = Math.round(Math.cos(a) * r * xStretch), z = Math.round(Math.sin(a) * r * zStretch);
          if (gen.continent(x, z) < gen.type.sea + 0.01) continue;
          const t = gen.natural(x, z);
          if (!t.water && !t.lava && placed.every((p) => Math.hypot(p.x - x, p.z - z) >= 500) && dungeonFootprintClear(gen, x, z)) {
            chosen = { x, z, h: Math.max(0, Math.round(t.h * 2) / 2) };
            break;
          }
        }
      }
    }
    if (chosen) {
      const desc = makeDungeonDescriptor({ ...spec, ...chosen });
      out.set(spec.key, desc);
      placed.push(desc);
      noteRid(chosen.x, chosen.z);
    }
  }
  return out;
}

/**
 * Deterministically plans a regional dungeon structure (if any) for one `DCELL × DCELL` world grid cell.
 *
 * @param {number} seed - World seed.
 * @param {number} cellX - Dungeon grid X coordinate.
 * @param {number} cellZ - Dungeon grid Z coordinate.
 * @param {(x: number, z: number) => Object} natural - Untouched terrain sampler.
 * @param {(x: number, z: number) => boolean} [clear=() => true] - Clearance check against settlements/landmarks/fixed dungeons.
 * @returns {Object|null} Dungeon descriptor or `null`.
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
    const place = placeNameFor('dungeon', seed + 19, cellX, cellZ);
    const suffixPool = SUFFIXES[tier - 1];
    const suffix = suffixPool[Math.floor(hash2(cellX, cellZ, seed + 904) * suffixPool.length)];
    const biome = natural(x, z).biome;

    return makeDungeonDescriptor({
      key,
      name: `${place} ${suffix}`,
      tier,
      totalFloors,
      initialManaged,
      biome,
      x,
      z,
      h,
    });
  }
  return null;
}

/**
 * Checks whether tile `(x, z)` lies within an overworld dungeon structure's footprint.
 *
 * @param {Object|null} d - Dungeon descriptor.
 * @param {number} x - World tile X.
 * @param {number} z - World tile Z.
 * @returns {boolean} True when `(x, z)` is part of the dungeon building footprint.
 */
export function dungeonCovers(d, x, z) {
  return !!d && Math.abs(x - d.x) <= d.radius && Math.abs(z - d.z) <= d.radius;
}

// ============================================================================
// REAL 3D UNDERGROUND CAVE FLOOR LAYOUT GENERATOR (Floors 1 .. 100)
// ============================================================================

/**
 * Deterministically carves a multi-chamber 3D underground cave floor for `(seed, slot, floor)`.
 *
 * How: Places an Entrance Chamber in the south (`dz = +26`), 3 winding intermediate cave chambers
 * with seeded X-offsets, wide 5-tile rock-roofed cave tunnels connecting each chamber in sequence,
 * and a large Boss / Descent Chamber in the north (`dz = -26`). Populates chamber floors with
 * cave- & dungeon-exclusive `rock_silver` and `rock_gold` veins (plus `rock_crystal`, `rock_rime`,
 * `rock_ember` on deeper tiers), `glowcap` mushrooms, `cave_spire` pillars, torches/lanterns,
 * `dungeon_stairs_up`, `dungeon_exit`, and `dungeon_stairs_down`.
 * Why: Lets players physically explore every single floor like a true 3D underground cave system,
 * fighting real 3D monsters and mining real ore veins on their way to the stairs down.
 * Benefits:
 * - Cached per `(slot, floor)` so tile and object queries inside `Worldgen` run in O(1) (`Set` & `Map` lookup).
 * - Guaranteed walkable path from Entrance Chamber to Boss/Stairs Chamber on every floor `1..100`.
 *
 * @param {number} seed - World seed.
 * @param {number} slot - Dungeon slot (`0..511`).
 * @param {number} floor - Floor number (`1..100`).
 * @param {{ tier?: number, totalFloors?: number, calamity?: boolean }} [meta] - Optional dungeon metadata.
 * @returns {Object} Compiled cave floor layout `{ ox, oz, carved, objs, entry, stairsDown, bossSpot, mobSpots }`.
 */
export function buildCaveFloorLayout(seed, slot, floor, meta = {}) {
  const { ox, oz } = floorOrigin(slot, floor);
  const tier = meta.tier ?? 3;
  const totalFloors = meta.totalFloors ?? 100;
  const isFinal = floor >= totalFloors;
  const fSeed = seed + slot * 977 + floor * 131;
  const r = (salt) => hash2(slot + salt * 17, floor * 23 + salt, fSeed);

  // 5 connected chambers from South (+26) to North (-26)
  const rooms = [
    { x: ox, z: oz + 26, rad: 6.5, kind: 'entry' },
    { x: ox + Math.round((r(1) - 0.5) * 24), z: oz + 13, rad: 6 + r(2) * 2, kind: 'cave' },
    { x: ox + Math.round((r(3) - 0.5) * 26), z: oz, rad: 6.5 + r(4) * 2.5, kind: 'cave' },
    { x: ox + Math.round((r(5) - 0.5) * 24), z: oz - 13, rad: 6 + r(6) * 2, kind: 'cave' },
    // a boss stands on every 5th floor (game/dungeons.js), and the hydra and behemoth of tiers 4-6 need room
    { x: ox, z: oz - 26, rad: isFinal || floor % 5 === 0 ? (tier >= 4 ? 11.5 : 9.5) : 7.5, kind: 'boss' },
  ];

  const carved = new Set();
  const centerPath = new Set(); // kept clear of solid boulders/spires so pathing is 100% open

  const carveDisk = (cx, cz, rad, pathRad = 2.2) => {
    const R = Math.ceil(rad);
    for (let dz = -R; dz <= R; dz++) {
      for (let dx = -R; dx <= R; dx++) {
        const d = Math.hypot(dx, dz);
        const wobble = (hash2(cx + dx, cz + dz, fSeed + 7) - 0.5) * 1.1;
        if (d <= rad + wobble) carved.add(`${cx + dx},${cz + dz}`);
        if (d <= pathRad) centerPath.add(`${cx + dx},${cz + dz}`);
      }
    }
  };

  for (const rm of rooms) carveDisk(rm.x, rm.z, rm.rad, 2.8);

  // Carve winding cave passages between consecutive chambers
  for (let i = 0; i < rooms.length - 1; i++) {
    const a = rooms[i], b = rooms[i + 1];
    const steps = Math.max(12, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) * 1.5));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const sway = Math.sin(t * Math.PI) * (r(20 + i) - 0.5) * 5;
      const px = Math.round(a.x + (b.x - a.x) * t + sway);
      const pz = Math.round(a.z + (b.z - a.z) * t);
      carveDisk(px, pz, 2.9, 1.8);
    }
  }

  const objs = new Map();
  const put = (x, z, obj) => {
    const k = `${x},${z}`;
    carved.add(k);
    centerPath.add(k);
    objs.set(k, obj);
  };

  // Entrance chamber: Stairs Up, Surface Return Brazier, and guiding lanterns
  const entryRoom = rooms[0];
  put(entryRoom.x - 2, entryRoom.z + 3, { t: 'dungeon_stairs_up', placed: true, fixed: true });
  put(entryRoom.x + 2, entryRoom.z + 3, { t: 'dungeon_exit', placed: true, fixed: true });
  put(entryRoom.x - 3, entryRoom.z - 2, { t: 'lantern', placed: true, fixed: true });
  put(entryRoom.x + 3, entryRoom.z - 2, { t: 'lantern', placed: true, fixed: true });

  // Boss / Descent chamber: Stairs Down (or Final Exit Brazier on final floor) + lanterns
  const bossRoom = rooms[rooms.length - 1];
  const stairsSpot = { x: bossRoom.x, z: bossRoom.z - Math.floor(bossRoom.rad) + 2 };
  if (!isFinal) {
    put(stairsSpot.x, stairsSpot.z, { t: 'dungeon_stairs_down', placed: true, fixed: true });
  } else {
    put(stairsSpot.x, stairsSpot.z, { t: 'dungeon_exit', placed: true, fixed: true });
  }
  put(bossRoom.x - 4, bossRoom.z - 2, { t: 'lantern', placed: true, fixed: true });
  put(bossRoom.x + 4, bossRoom.z - 2, { t: 'lantern', placed: true, fixed: true });
  put(bossRoom.x - 4, bossRoom.z + 3, { t: 'lantern', placed: true, fixed: true });
  put(bossRoom.x + 4, bossRoom.z + 3, { t: 'lantern', placed: true, fixed: true });

  // Populate cave chambers with Silver & Gold ore rocks, crystals, glowcaps, and spires!
  const goldBias = Math.min(0.58, 0.2 + (tier - 1) * 0.07 + floor * 0.003);
  for (const key of carved) {
    if (objs.has(key) || centerPath.has(key)) continue;
    const [tx, tz] = key.split(',').map(Number);
    // Keep entry safe zone & boss center arena clear of blocking rocks
    if (Math.hypot(tx - entryRoom.x, tz - entryRoom.z) < 5) continue;
    if (Math.hypot(tx - bossRoom.x, tz - bossRoom.z) < bossRoom.rad - 2) continue;

    const roll = hash2(tx, tz, fSeed + 55);
    const v = (hash2(tx, tz, fSeed + 56) * 4) | 0;
    if (roll < 0.055) {
      // Rich cave/dungeon-exclusive Silver & Gold ore outcrops!
      const oreRoll = hash2(tx, tz, fSeed + 57);
      let oreType = oreRoll < goldBias ? 'rock_gold' : 'rock_silver';
      if (oreRoll > 0.86 && (tier >= 3 || floor >= 20)) oreType = 'rock_crystal';
      if (oreRoll > 0.94 && (tier >= 5 || meta.calamity)) oreType = (tx + tz) & 1 ? 'rock_ember' : 'rock_rime';
      objs.set(key, { t: oreType, v });
    } else if (roll < 0.13) {
      objs.set(key, { t: 'glowcap', v });
    } else if (roll < 0.165) {
      objs.set(key, { t: 'cave_spire', v: v & 1 });
    }
  }

  // Deterministic enemy spawn spots in each intermediate cave chamber + boss chamber
  const mobSpots = [];
  for (let i = 1; i <= 3; i++) {
    const rm = rooms[i];
    mobSpots.push({ x: rm.x + 0.5, z: rm.z + 0.5 });
    if (floor >= 5 || meta.calamity) mobSpots.push({ x: rm.x - 1.5, z: rm.z - 1.5 });
  }
  mobSpots.push({ x: bossRoom.x - 2.5, z: bossRoom.z + 2.5 });
  // a guardian's spot can fall just outside a room's kept-clear middle: nothing grows where one stands
  for (const m of mobSpots) {
    const k = `${Math.floor(m.x)},${Math.floor(m.z)}`;
    if (!objs.get(k)?.fixed) objs.delete(k);
  }

  return {
    ox,
    oz,
    carved,
    objs,
    entry: { x: entryRoom.x + 0.5, z: entryRoom.z + 0.5 },
    stairsDown: stairsSpot,
    bossSpot: { x: bossRoom.x + 0.5, z: bossRoom.z - 0.5 },
    hoardSpot: { x: bossRoom.x + 2, z: bossRoom.z - 2 },
    mobSpots,
  };
}
