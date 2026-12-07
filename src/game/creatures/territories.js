import { hash2 } from '../../core/noise.js';
import { MYTHICS, MYTHICS_OF, WANDERERS, WANDERER_OF, LORE, DENIZENS, DENIZENS_OF, isGreat, isTwelve, levelOf, canAttackAir } from './mythics.js';
import { allowsTerritoryLevel, regionOf } from '../../world/geography/regions.js';
import { bodyOf, hitBodyOf, seaSubmergeY } from '../simulation/game.js';
import { WATER_Y } from '../../world/generation/worldgen.js';
import { PIT_HEADROOM, PIT_RIM, pitReach } from '../../world/features/boss-pit.js';
import { RCELL, RGRID_X, RGRID_Z, WORLD_HALF_X, WORLD_HALF_Z } from '../../world/geography/region-map.js';

/** Maximum Legendary+ boss field arenas allowed per land region. */
export const MAX_BOSSES_PER_REGION = 2;
/** Maximum sea boss territories allowed per open-sea region. */
export const MAX_SEA_BOSSES_PER_REGION = 2;
/** Minimum tile separation between two boss arenas inside the same region. */
export const MIN_BOSS_SPREAD = 420;

const regionBoundsCache = new WeakMap();

/**
 * Computes and caches world-coordinate bounding boxes `{ x0, z0, x1, z1 }` for every region
 * (`0..regions.length - 1`) in `regionMap`, using land cells for land regions and sea cells for
 * open-sea regions.
 *
 * How: Scans `regionMap.grid` once (`468 × 220` cells) and records min/max world bounds per `rid`,
 * caching the result in a `WeakMap` keyed by `regionMap`.
 * Why: Lets `Territories` enforce per-region boss quotas and spread-apart placement purely in
 * `src/game/` with zero UI imports and O(1) lookups after the first pass.
 * Benefits:
 * - Prevents bosses from clustering or missing land regions due to ocean grid cells.
 *
 * @param {object} regionMap - Region map from `Worldgen.regionMap`.
 * @returns {Array<{ x0: number, z0: number, x1: number, z1: number } | null>} Bounds indexed by `rid`.
 */
function regionBoundsFor(regionMap) {
  let cached = regionBoundsCache.get(regionMap);
  if (cached) return cached;
  const { grid, land, regions } = regionMap;
  const boxes = regions.map(() => ({ x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity }));
  for (let cz = 0; cz < RGRID_Z; cz++) {
    const z0 = cz * RCELL - WORLD_HALF_Z;
    for (let cx = 0; cx < RGRID_X; cx++) {
      const i = cz * RGRID_X + cx;
      const rid = grid[i];
      const reg = regions[rid];
      if (!reg) continue;
      if (!!reg.sea === !!land[i]) continue;
      const x0 = cx * RCELL - WORLD_HALF_X;
      const b = boxes[rid];
      if (x0 < b.x0) b.x0 = x0;
      if (z0 < b.z0) b.z0 = z0;
      if (x0 + RCELL > b.x1) b.x1 = x0 + RCELL;
      if (z0 + RCELL > b.z1) b.z1 = z0 + RCELL;
    }
  }
  cached = boxes.map((b) => (b.x0 === Infinity ? null : b));
  regionBoundsCache.set(regionMap, cached);
  return cached;
}

// The great creatures (Legendary and above) do not roam: each keeps a territory, a
// circle of ground fifty tiles across that it wanders and never leaves, and fights whoever comes into
// it. Once a month the field that holds them there weakens and one breaks loose (disasters.js), and
// otherwise only a hunt brings one out. Where they lie is worked out from
// the world seed on a grid, the way villages and castles are, so it is never saved; only what has
// happened to them is (seen, slain, wounded). The great denizens of a country share its territories
// with its two Legendary country creatures; the Twelve keep sites of their own (twelve.js), and a
// country's Abominations take a territory only now and then.
export const TERRITORY_CELL = 256; // one possible territory to each square of this many tiles
export const TERRITORY_RADIUS = 25; // tiles: the ground the smallest of them keeps to
export const ARENA_PER_SIZE = 9, ARENA_MAX = 90; // tiles of arena for each unit of a creature's size, and the most any has
export const TERRITORY_WAKE = 32; // tiles: it is there once the player is this close
const PHONE_DISCOVERY_MARGIN = 32; // tiles beyond the arena edge to warn a player on approach
export const RETURN_DAYS = { legendary: 5, mythical: 10, abomination: 15, absolute: 20 }; // a slain one comes back after this long
const CHANCE = 0.6, EDGE = 24, TRIES = 12, CLEAR_OF_SETTLEMENTS = 60, CLEAR_OF_ORIGIN = 150;
const GREAT = { ...MYTHICS, ...WANDERERS, ...DENIZENS };
const ABOMINATION_CHANCE = 0.05; // a country's Abomination takes one of its territories this rarely
// the creatures of a country that keep territories in it: its great creatures but the Twelve, who
// keep sites of their own; and of those, its Abominations and the rest
const keepers = (biome) => [...(MYTHICS_OF[biome] ?? []), ...(DENIZENS_OF[biome] ?? [])].filter((k) => isGreat(GREAT[k].tier) && !isTwelve(k));
const ordinary = (biome) => keepers(biome).filter((k) => GREAT[k].tier !== 'abomination');
const abominations = (biome) => keepers(biome).filter((k) => GREAT[k].tier === 'abomination');

const ALL_ABOMINATIONS = Object.keys(DENIZENS).filter((k) => DENIZENS[k].tier === 'abomination');

// How deep a great creature's pit is (world/boss-pit.js): deeper than it stands tall, by PIT_HEADROOM.
export const pitDepth = (kind) => Math.ceil(hitBodyOf(kind).h) + PIT_HEADROOM;
// The deepest pit of all, so a lookup knows how far round a territory to search. Worked out on first
// use: game.js, which hitBodyOf comes from, imports this module.
let pitReachMax = 0;
const deepestReach = () => pitReachMax || (pitReachMax = pitReach(Math.max(...Object.keys(GREAT).filter((k) => isGreat(GREAT[k].tier)).map(pitDepth))));

// A land territory's pit, worked out once: its floor sits pitDepth under the land at its middle, and
// its stair leaves the first of PIT_WAYS ways (the first tried rolled from the seed) that comes up on
// open, dry land at the rim's height, else the way whose land is highest, so it never comes up into a
// lake, the sea or a castle's grounds.
const PIT_WAYS = 16, PIT_PROBE = 2;
function pitOf(gen, t) {
  const depth = pitDepth(t.kind), reach = pitReach(depth), cx = Math.floor(t.x), cz = Math.floor(t.z);
  const floor = Math.round(gen.natural(cx, cz).h) - depth;
  const first = hash2(cx, cz, gen.seed + 507) * Math.PI * 2;
  let best = first, bestLow = -Infinity;
  // the land as it is without pits: tiles read now are not kept, and ask for no pit (worldgen.js)
  const was = gen._inLookup;
  gen._inLookup = true;
  try {
    for (let i = 0; i < PIT_WAYS; i++) {
      const a = first + (i / PIT_WAYS) * Math.PI * 2;
      let low = Infinity;
      for (let s = t.radius - 1; s <= t.radius + reach + 2 && low > -Infinity; s += PIT_PROBE) {
        const n = gen.tile(Math.floor(t.x + Math.cos(a) * s), Math.floor(t.z + Math.sin(a) * s));
        low = n.water || n.lava || n.settled ? -Infinity : s > t.radius + PIT_RIM ? Math.min(low, n.h) : low;
      }
      if (low > bestLow) [best, bestLow] = [a, low];
      if (low >= floor + depth - 1) break;
    }
  } finally { gen._inLookup = was; }
  return { floor, depth, reach, ux: Math.cos(best), uz: Math.sin(best) };
}

/**
 * The radius of a great creature's arena, in tiles: the ground it keeps to and fights on.
 *
 * How: ARENA_PER_SIZE tiles for every unit of its drawn size, never less than TERRITORY_RADIUS nor more
 * than ARENA_MAX. The Dragon Lord (size 9.6, about 60 tiles from wingtip to wingtip) gets 86; the
 * country dragons 43 to 50; a griffin 43; anything of size 2.8 or less keeps the old 25.
 * Why: a fixed 25-tile circle was barely wider than a dragon's wings, so the biggest fights were
 * fought nose to nose; the room to fight now grows with what is being fought.
 *
 * @param {string} kind - Creature id.
 * @returns {number} Arena radius in tiles.
 */
export function arenaRadius(kind) {
  const size = GREAT[kind]?.size ?? 1;
  return Math.max(TERRITORY_RADIUS, Math.min(ARENA_MAX, Math.round(size * ARENA_PER_SIZE)));
}

/**
 * Selects a territory resident strictly respecting the biome's Region Level Cap (`world/regions.js`).
 *
 * How: Filters ordinary country keepers to those allowed within `biome`'s level cap. Wandering great
 * creatures (`hydra` Lv 150, `behemoth` Lv 980, `titan` Lv 1000) and rare Abomination denizens are
 * only rolled when `allowsTerritoryLevel(biome, level)` permits them (e.g., Hydra in regions with
 * cap >= 150; Abominations, Behemoth, and the Unmade Titan exclusively in endgame Ashlands/Volcano regions).
 * Why: Prevents starter and mid-game regions from spawning Lv 980–1000 world-ending bosses right outside
 * early villages, preserving each region's level cap while keeping endgame zones dangerous and exciting.
 * Benefits:
 * - Guarantees every territory in a region stays within that region's level cap.
 * - Keeps Abomination and Absolute hunts discoverable in endgame biomes without polluting starter zones.
 *
 * @param {boolean} sea - Whether the territory site is in deep salt water.
 * @param {string} biome - Biome identifier of the site.
 * @param {number} roll - Seeded [0, 1) roll for wanderer tier selection.
 * @param {number} which - Seeded [0, 1) roll for picking within a candidate list.
 * @param {number} rare - Seeded [0, 1) roll for rare Abomination placement.
 * @returns {string|null} Creature id or null when no valid resident exists.
 */
function resident(sea, biome, roll, which, rare) {
  const from = (list) => (list.length ? list[(which * list.length) | 0] : null);
  const land = (list) => list.filter((k) => !GREAT[k].sea);
  const capped = (list) => list.filter((k) => allowsTerritoryLevel(biome, levelOf(k, GREAT[k].tier)));
  if (sea) return from(capped(ordinary('ocean')));
  const region = regionOf(biome);
  if (region.abomination && roll < 0.08) return WANDERER_OF.absolute;
  if (region.abomination && roll < 0.22) return WANDERER_OF.abomination;
  if (allowsTerritoryLevel(biome, levelOf(WANDERER_OF.legendary, 'legendary')) && roll < 0.15) return WANDERER_OF.legendary;
  if (region.abomination && rare < ABOMINATION_CHANCE) {
    const localAbom = land(abominations(biome));
    return from(localAbom.length ? localAbom : land(ALL_ABOMINATIONS));
  }
  return from(capped(land(ordinary(biome))));
}

// The territory of one square of the grid ({ key, x, z, kind, tier, sea }), or null.
export function territoryIn(gen, cx, cz) {
  const seed = gen.seed;
  if (hash2(cx, cz, seed + 501) >= CHANCE) return null;
  for (let i = 0; i < TRIES; i++) {
    const x = cx * TERRITORY_CELL + EDGE + Math.floor(hash2(cx * 3 + i, cz, seed + 502) * (TERRITORY_CELL - EDGE * 2));
    const z = cz * TERRITORY_CELL + EDGE + Math.floor(hash2(cx, cz * 3 + i, seed + 503) * (TERRITORY_CELL - EDGE * 2));
    const t = gen.tile(x, z);
    if (t.settled || t.lava || t.ice || t.land || t.boiling) continue;
    const sea = !!(t.water && t.salt && t.bed <= -4);
    if (t.water && !sea) continue;
    if (Math.hypot(x, z) < CLEAR_OF_ORIGIN) continue;
    if (gen.beginningCityAt?.(x, z) || gen.exileCityAt?.(x, z)) continue;
    const kind = resident(sea, t.biome, hash2(x, z, seed + 504), hash2(z, x, seed + 505), hash2(x + z, x - z, seed + 506));
    if (!kind) continue;
    // a big creature's arena must stay inside its own square, so it never runs into the next one's,
    // and clear of every settlement
    const radius = arenaRadius(kind), wide = radius - TERRITORY_RADIUS;
    if (Math.min(x - cx * TERRITORY_CELL, (cx + 1) * TERRITORY_CELL - x, z - cz * TERRITORY_CELL, (cz + 1) * TERRITORY_CELL - z) < Math.max(EDGE, radius)) continue;
    if (gen.settlementsNear(x, z, 180 + wide).some((st) => Math.hypot(st.x - x, st.z - z) < (st.radius ?? CLEAR_OF_SETTLEMENTS) + 32 + wide)) continue;
    return { key: cx + ',' + cz, x: x + 0.5, z: z + 0.5, kind, tier: GREAT[kind].tier, sea, radius };
  }
  return null;
}

// The nearest spot to (x, z) with room for this creature to stand, at least `from` tiles from the
// player, or null. Searched ring by ring outward.
export function roomNear(game, x, z, kind, from = 6) {
  const r = bodyOf(kind), p = game.player;
  for (let ring = 0; ring <= 8; ring++) {
    const n = Math.max(1, ring * 6);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, sx = x + Math.cos(a) * ring, sz = z + Math.sin(a) * ring;
      if (game.enemyCanStand(sx, sz, r) && Math.hypot(sx - p.x, sz - p.z) > from) return [sx, sz];
    }
  }
  return null;
}

export class Territories {
  constructor(game, saved) {
    this.game = game;
    const days = (o) => Object.entries(o && typeof o === 'object' ? o : {}).filter(([, v]) => Number.isFinite(v));
    this.seen = new Set(Array.isArray(saved?.seen) ? saved.seen.filter((k) => typeof k === 'string') : []);
    this.slain = Object.fromEntries(days(saved?.slain)); // key -> the day it comes back
    this.wounds = Object.fromEntries(days(saved?.wounds)); // key -> its health, until dawn heals it
    this.cells = new Map();
    this.rawCells = new Map();
    this.regionPlans = new Map(); // rid -> { list: Array<object>, keys: Set<string> }
    this.pits = new Map(); // territory key -> its pit (pitOf), worked out once
    this.wait = 0;
  }

  toJSON() { return { seen: [...this.seen], slain: { ...this.slain }, wounds: { ...this.wounds } }; }

  /**
   * Evaluates and caches the raw candidate territory for cell `(cx, cz)` without triggering recursive
   * pit lookups.
   *
   * @param {number} cx - Territory cell X.
   * @param {number} cz - Territory cell Z.
   * @returns {object | null} Raw candidate territory or null.
   */
  rawAt(cx, cz) {
    const key = cx + ',' + cz;
    if (this.rawCells.has(key)) return this.rawCells.get(key);
    const gen = this.game.gen;
    const prev = gen._inLookup;
    gen._inLookup = true;
    let t = null;
    try {
      t = territoryIn(gen, cx, cz);
    } finally {
      gen._inLookup = prev;
    }
    this.rawCells.set(key, t);
    return t;
  }

  /**
   * Selects up to `MAX_BOSSES_PER_REGION` (or `MAX_SEA_BOSSES_PER_REGION`) spread-apart boss arenas
   * for region `rid`, preferring distinct creature species and keeping at least `MIN_BOSS_SPREAD`
   * tiles between arenas.
   *
   * How: Scans `TERRITORY_CELL` squares overlapping `rid`'s region bounds, filters to valid land/sea
   * candidates belonging to `rid`, picks a deterministic first boss clear of fortresses/dungeons,
   * and uses furthest-point selection for remaining quota slots.
   * Why: Prevents dense 256-tile grid clustering (e.g. 20+ duplicate bosses on one island) while
   * ensuring every land and sea region gets clean, well-spaced boss encounters.
   * Benefits:
   * - Guarantees `<= 2` Legendary+ boss field arenas per region, spread nicely across each region.
   * - Cached once per `rid` for O(1) lookups on subsequent frames and chunk queries.
   *
   * @param {number} rid - Region index in `gen.regionMap.regions`.
   * @returns {Array<object>} Selected boss territory descriptors for `rid`.
   */
  regionBosses(rid) {
    const gen = this.game.gen;
    if (!gen?.regionMap || !Number.isInteger(rid)) return [];
    if (this.regionPlans.has(rid)) return this.regionPlans.get(rid).list;
    const reg = gen.regionMap.regions[rid];
    const box = reg ? regionBoundsFor(gen.regionMap)[rid] : null;
    if (!reg || !box) {
      const empty = { list: [], keys: new Set() };
      this.regionPlans.set(rid, empty);
      return empty.list;
    }
    const quota = reg.sea ? MAX_SEA_BOSSES_PER_REGION : (reg.cells < 320 ? 1 : MAX_BOSSES_PER_REGION);
    const C = TERRITORY_CELL;
    const x0 = reg.sea ? Math.max(box.x0, reg.x - 1600) : box.x0;
    const x1 = reg.sea ? Math.min(box.x1, reg.x + 1600) : box.x1;
    const z0 = reg.sea ? Math.max(box.z0, reg.z - 1600) : box.z0;
    const z1 = reg.sea ? Math.min(box.z1, reg.z + 1600) : box.z1;
    const candidates = [];
    for (let cz = Math.floor(z0 / C); cz <= Math.floor(z1 / C); cz++) {
      for (let cx = Math.floor(x0 / C); cx <= Math.floor(x1 / C); cx++) {
        // Quick region pre-check before running full tile/settlement lookup in territoryIn
        const mx = (cx + 0.5) * C, mz = (cz + 0.5) * C;
        if (gen.regionAt(mx, mz)?.rid !== rid
          && gen.regionAt(cx * C + 24, cz * C + 24)?.rid !== rid
          && gen.regionAt((cx + 1) * C - 24, (cz + 1) * C - 24)?.rid !== rid) continue;
        const t = this.rawAt(cx, cz);
        if (!t || !!t.sea !== !!reg.sea) continue;
        if (gen.regionAt(t.x, t.z)?.rid !== rid) continue;
        candidates.push(t);
      }
    }
    // Sort deterministically by seeded score, preferring spots clear of fixed fortresses & dungeons
    const clearOfMajor = (t) => {
      if (gen.fortresses) {
        for (const f of gen.fortresses.values()) if (Math.hypot(f.x - t.x, f.z - t.z) < 180) return false;
      }
      if (gen.fixedDungeons) {
        for (const d of gen.fixedDungeons.values()) if (Math.hypot(d.x - t.x, d.z - t.z) < 180) return false;
      }
      return true;
    };
    candidates.sort((a, b) => {
      const ca = clearOfMajor(a) ? 0 : 1, cb = clearOfMajor(b) ? 0 : 1;
      if (ca !== cb) return ca - cb;
      return hash2(Math.floor(a.x), Math.floor(a.z), gen.seed + 519) - hash2(Math.floor(b.x), Math.floor(b.z), gen.seed + 519);
    });

    const chosen = [];
    if (candidates.length > 0) {
      chosen.push(candidates[0]);
      while (chosen.length < quota) {
        let best = null;
        let bestScore = -1;
        for (const c of candidates) {
          if (chosen.includes(c)) continue;
          const minDist = Math.min(...chosen.map((p) => Math.hypot(p.x - c.x, p.z - c.z)));
          if (minDist < MIN_BOSS_SPREAD) continue;
          const distinctBonus = chosen.some((p) => p.kind === c.kind) ? 0 : 10000;
          const score = distinctBonus + minDist;
          if (score > bestScore) {
            bestScore = score;
            best = c;
          }
        }
        if (!best) break;
        chosen.push(best);
      }
    }

    const keys = new Set(chosen.map((t) => t.key));
    const plan = { list: chosen, keys };
    this.regionPlans.set(rid, plan);
    for (const c of candidates) {
      this.cells.set(c.key, keys.has(c.key) ? c : null);
    }
    return chosen;
  }

  at(cx, cz) {
    const key = cx + ',' + cz;
    if (this.cells.has(key)) return this.cells.get(key);
    const t = this.rawAt(cx, cz);
    if (!t) {
      this.cells.set(key, null);
      return null;
    }
    const gen = this.game.gen;
    if (!gen?.regionMap) {
      this.cells.set(key, t);
      return t;
    }
    const reg = gen.regionAt(t.x, t.z);
    if (!reg || !!t.sea !== !!reg.sea) {
      this.cells.set(key, null);
      return null;
    }
    this.regionBosses(reg.rid);
    const selected = this.regionPlans.get(reg.rid)?.keys.has(key) ? t : null;
    this.cells.set(key, selected);
    return selected;
  }

  byKey(key) {
    if (key?.startsWith('twelve:')) return this.game.twelve?.site(key) ?? null; // a guardian's site
    if (key?.startsWith('caldera:')) return this.game.finale?.arena(key) ?? null; // the Titan's hall
    const [cx, cz] = key.split(',').map(Number);
    return Number.isInteger(cx) && Number.isInteger(cz) ? this.at(cx, cz) : null;
  }

  // Every territory whose middle is within `radius` tiles of (x, z).
  near(x, z, radius) {
    const out = [], C = TERRITORY_CELL;
    for (let cz = Math.floor((z - radius) / C); cz <= Math.floor((z + radius) / C); cz++) {
      for (let cx = Math.floor((x - radius) / C); cx <= Math.floor((x + radius) / C); cx++) {
        const t = this.at(cx, cz);
        if (t && Math.hypot(t.x - x, t.z - z) <= radius) out.push(t);
      }
    }
    return out;
  }

  /**
   * Resolves whether tile `(x, z)` lies inside any land boss arena (grid territory or Twelve seal site).
   *
   * How: Checks the 256-tile grid cell(s) overlapping `(x + 0.5, z + 0.5)` within `TERRITORY_RADIUS`,
   * plus all land Twelve guardian sites registered on `gen.twelve`. Returns the matching arena record
   * augmented with exact `dist` and `radius`, or `null` outside every land boss arena.
   * Why: Gives `Worldgen.object()`, `Worldgen.seatNatural()`, and `render/terrain.js` a fast, cached
   * lookup to keep every boss field completely free of trees, stones, boulders, and foliage and draw
   * a clear circular arena boundary aligned with boss aggro.
   * Benefits:
   * - O(1) cell lookup after initial territory grid caching.
   * - Covers both grid territory bosses and all Twelve guardian sites with one unified rule.
   *
   * @param {number} x - Integer tile X coordinate.
   * @param {number} z - Integer tile Z coordinate.
   * @returns {{ key: string, x: number, z: number, kind: string, tier: string, sea: boolean, radius: number, dist: number }|null}
   */
  arenaAt(x, z) {
    const px = x + 0.5, pz = z + 0.5, R = ARENA_MAX, C = TERRITORY_CELL;
    for (let cz = Math.floor((pz - R) / C); cz <= Math.floor((pz + R) / C); cz++) {
      for (let cx = Math.floor((px - R) / C); cx <= Math.floor((px + R) / C); cx++) {
        const t = this.at(cx, cz);
        if (!t || t.sea) continue;
        const dist = Math.hypot(t.x - px, t.z - pz);
        if (dist <= t.radius) return { ...t, dist };
      }
    }
    const sites = this.game.gen?.twelve;
    if (sites) {
      for (const [id, s] of sites) {
        if (s.sea) continue;
        const sx = s.x + 0.5, sz = s.z + 0.5, radius = arenaRadius(id);
        const dist = Math.hypot(sx - px, sz - pz);
        if (dist <= radius) return { key: 'twelve:' + id, x: sx, z: sz, kind: id, tier: GREAT[id]?.tier ?? 'mythical', sea: false, radius, dist };
      }
    }
    return null;
  }

  /**
   * Resolves whether saltwater tile `(x, z)` lies within any sea-boss deep ocean basin
   * (sea grid territories such as Megalodon, Leviathan, Angler King, or sea Twelve sites such as Kraken).
   *
   * How: Checks the 256-tile territory grid cells and `gen.twelve` sea sites within `TERRITORY_RADIUS + 14`
   * (flat basin of `TERRITORY_RADIUS + 6` plus an 8-tile sloped rim). Computes `floorBed` from the
   * boss's scaled vertical size (`-12.5` for `anglerking`, `-27.5` for giant mythic sea bosses) and
   * returns the deepest matching basin when multiple overlap.
   * Why: Giant sea bosses are 8.6–24.2 tiles tall; carving a deep ocean basin beneath their arenas
   * guarantees they remain 100% submerged beneath `WATER_Y` while keeping 100% of their 3D mesh
   * above the seabed and visible instead of clipped underground.
   * Benefits:
   * - O(1) cell lookup after territory caching, matching `arenaAt`.
   * - Keeps natural shallow coasts and seal-stone islands untouched while deepening only saltwater tiles.
   *
   * @param {number} x - Integer tile X coordinate.
   * @param {number} z - Integer tile Z coordinate.
   * @returns {{ key: string, x: number, z: number, kind: string, tier: string, sea: boolean, radius: number, dist: number, floorBed: number }|null}
   */
  seaBasinAt(x, z) {
    const px = x + 0.5, pz = z + 0.5, R = TERRITORY_RADIUS, outer = R + 14, C = TERRITORY_CELL;
    const floorFor = (kind) => (GREAT[kind]?.size ?? 4) >= 6 ? -27.5 : -12.5;
    let best = null;
    for (let cz = Math.floor((pz - outer) / C); cz <= Math.floor((pz + outer) / C); cz++) {
      for (let cx = Math.floor((px - outer) / C); cx <= Math.floor((px + outer) / C); cx++) {
        const t = this.at(cx, cz);
        if (!t || !t.sea) continue;
        const dist = Math.hypot(t.x - px, t.z - pz);
        if (dist <= outer) {
          const floorBed = floorFor(t.kind);
          if (!best || floorBed < best.floorBed || (floorBed === best.floorBed && dist < best.dist)) {
            best = { ...t, radius: R, dist, floorBed }; // the basin keeps its old size: the sea floor is not reshaped
          }
        }
      }
    }
    const sites = this.game.gen?.twelve;
    if (sites) {
      for (const [id, s] of sites) {
        if (!s.sea) continue;
        const sx = s.x + 0.5, sz = s.z + 0.5;
        const dist = Math.hypot(sx - px, sz - pz);
        if (dist <= outer) {
          const floorBed = floorFor(id);
          if (!best || floorBed < best.floorBed || (floorBed === best.floorBed && dist < best.dist)) {
            best = { key: 'twelve:' + id, x: sx, z: sz, kind: id, tier: GREAT[id]?.tier ?? 'mythical', sea: true, radius: R, dist, floorBed };
          }
        }
      }
    }
    return best;
  }

  /**
   * The boss pit shaping tile (x, z), or null: a land territory's sunken arena, its rim and its stair.
   *
   * @param {number} x - Tile X.
   * @param {number} z - Tile Z.
   * @returns {{ radius: number, floor: number, depth: number, dist: number, along: number, across: number }|null}
   */
  pitAt(x, z) {
    // a territory's arena keeps inside its own square, so its pit reaches at most `most` past the square
    const most = deepestReach(), px = x + 0.5, pz = z + 0.5, R = most, C = TERRITORY_CELL;
    for (let cz = Math.floor((pz - R) / C); cz <= Math.floor((pz + R) / C); cz++) {
      for (let cx = Math.floor((px - R) / C); cx <= Math.floor((px + R) / C); cx++) {
        const t = this.at(cx, cz);
        if (!t || t.sea) continue;
        const dx = px - t.x, dz = pz - t.z, dist = Math.hypot(dx, dz);
        if (dist > t.radius + most) continue;
        const pit = this.pitFor(t);
        if (dist > t.radius + pit.reach) continue;
        return { radius: t.radius, floor: pit.floor, depth: pit.depth, dist, along: dx * pit.ux + dz * pit.uz, across: dz * pit.ux - dx * pit.uz };
      }
    }
    return null;
  }

  // A land territory's pit: { floor, depth, reach, ux, uz } (see pitOf).
  pitFor(t) {
    let pit = this.pits.get(t.key);
    if (!pit) this.pits.set(t.key, (pit = pitOf(this.game.gen, t)));
    return pit;
  }

  alive(t) { return !(t.key in this.slain) || this.game.day >= this.slain[t.key]; }

  // Its creature, if it is out (at home, or at a disaster).
  out(t) { return this.game.enemies.find((e) => e.home === t.key) ?? null; }

  // The territories the player has seen, for the maps: back is the day a slain one returns, or null.
  marked() {
    return [...this.seen].map((key) => this.byKey(key)).filter(Boolean)
      .map((t) => ({ ...t, name: LORE[t.kind].name, back: this.alive(t) ? null : this.slain[t.key] }));
  }

  /**
   * How: Scans nearby territories once a second and records each first discovery before checking for spawns.
   * Why: Phone players need advance warning before crossing into an arena.
   * Benefits: The existing saved map markers deduplicate discoveries, and spawning uses its own range.
   * @param {number} dt - Elapsed simulation time in seconds.
   * @returns {void}
   */
  tick(dt) {
    if ((this.wait -= dt) > 0) return;
    this.wait = 1;
    const g = this.game, p = g.player;
    if (!g.rules.enemies) return; // a world with no hostile creatures
    const here = g.gen.tile(Math.floor(p.x), Math.floor(p.z)), afloat = here.water && here.salt && (g.swimming || !!g.vehicle);
    const airOverWater = !!g.inAir && p.y <= WATER_Y + 32;
    const phoneHud = g.zones?.phoneHud;
    const discoveryMargin = phoneHud ? PHONE_DISCOVERY_MARGIN : 0;
    const wakeMargin = TERRITORY_WAKE - TERRITORY_RADIUS;
    for (const t of this.near(p.x, p.z, ARENA_MAX + Math.max(discoveryMargin, wakeMargin))) {
      const d = Math.hypot(t.x - p.x, t.z - p.z);
      if (d <= t.radius + discoveryMargin && !this.seen.has(t.key)) {
        this.seen.add(t.key);
        if (phoneHud) g.zones.discoverBoss(t.key, t.kind, t.tier);
        else g.toast(`${LORE[t.kind].name}'s territory. Marked on your map`);
      }
      if (d > t.radius + wakeMargin) continue; // it wakes as the player nears its arena's edge
      if (!this.alive(t) || this.out(t) || g.disasters?.current?.territory === t.key) continue;
      if (t.sea && !afloat && !(airOverWater && canAttackAir(t.kind))) continue; // sea bosses also rise for capable airborne intruders in their domain
      const spot = t.sea ? [t.x, t.z] : roomNear(g, t.x, t.z, t.kind);
      if (!spot) continue;
      const e = g.spawnEnemy(spot[0], spot[1], t.kind);
      e.home = t.key;
      if (g.raids?.crumbled) e.unleashed = true;
      if (t.sea) e.y = seaSubmergeY(t.kind, g.gen.tile(Math.floor(t.x), Math.floor(t.z)).bed ?? -6);
      if (this.wounds[t.key]) e.hp = Math.min(e.hp, this.wounds[t.key]);
      // the one a hunt was taken for
      const hunt = g.quests.list.find((q) => q.type === 'hunt' && q.territory === t.key && q.count < q.n);
      if (hunt) e.quest = hunt.id;
    }
  }

  // Its creature has gone: slain (back after its days), or left alive (its wounds kept until dawn).
  gone(e) {
    if (e.home?.startsWith('twelve:')) return void this.game.twelve?.gone(e);
    if (e.home?.startsWith('caldera:')) return void this.game.finale?.gone(e);
    const t = this.byKey(e.home);
    if (!t) return;
    if (e.hp <= 0) {
      this.slain[t.key] = this.game.day + RETURN_DAYS[t.tier];
      delete this.wounds[t.key];
    } else if (e.hp < GREAT[t.kind].hp) this.wounds[t.key] = e.hp;
  }

  // Dawn: wounds heal, and those whose days are up come back.
  newDay() {
    this.wounds = {};
    for (const [key, day] of Object.entries(this.slain)) if (this.game.day >= day) delete this.slain[key];
  }
}
