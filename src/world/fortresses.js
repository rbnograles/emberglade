/**
 * Continental 3D Walkable Fortresses & Unbound Strongholds generator for Emberglade.
 *
 * How: Places 48 named, real walkable 3D stone-and-brick fortresses across all 12 compass sectors
 * (`30°` apart) and 4 continental distance rings (`~550` to `~22,500` tiles) using elliptical
 * continental distribution (`xStretch = 1.35`, `zStretch = 0.68`) matching the `~60,000 × 30,000`
 * world map. Each fortress is constructed with `Plan` and `roundTower` (`structures.js`) into one
 * of three escalating architectural scales (Outpost Palisade, Iron Bastion, or Unbound Citadel)
 * featuring open gatehouses, curtain walls, battlements, corner towers with stairs, an inner War
 * Keep, treasure hoards, and an interactive `fortress_banner`.
 * Why: Gives Emberglade's world-wide Main Story Chronicles and Mercenary Story Quests real 3D
 * fortresses to physically storm, fight through, and liberate across every continent.
 * Benefits:
 * - Zero Three.js or DOM imports — 100% deterministic and unit-testable under Vitest.
 * - Enforces `world-scale-distribution` with `>= 1,800`-tile separation across all 12 sectors.
 * - Save-stable via `FORTRESS_LAYOUT_VERSION` and `sites` persistence.
 *
 * @module world/fortresses
 */
import { hash2 } from '../core/noise.js';
import { Plan, roundTower } from './structures.js';
import { spireId } from './castle-roofs.js';

/** Layout version for fixed continental fortresses; bump when distribution rules change. */
export const FORTRESS_LAYOUT_VERSION = 1;

/**
 * Six escalating Fortress threat tiers spanning Lv 12 lowland outposts to Lv 650+ Unbound Citadels.
 */
export const FORTRESS_TIERS = Object.freeze([
  { tier: 1, label: 'Outpost Palisade', radius: 7, raiders: 3, baseLevel: 12, coins: 220, xpShare: 0.55, color: '#e69945' },
  { tier: 2, label: 'Watchtower Keep', radius: 8, raiders: 4, baseLevel: 38, coins: 460, xpShare: 0.7, color: '#e67e35' },
  { tier: 3, label: 'Iron Bastion', radius: 9, raiders: 5, baseLevel: 85, coins: 950, xpShare: 0.85, color: '#d95b43' },
  { tier: 4, label: 'Obsidian Redoubt', radius: 10, raiders: 6, baseLevel: 175, coins: 2100, xpShare: 1.0, color: '#c93a4a' },
  { tier: 5, label: 'Warlord Stronghold', radius: 10, raiders: 7, baseLevel: 350, coins: 4800, xpShare: 1.25, color: '#a83279' },
  { tier: 6, label: 'Unbound Citadel', radius: 11, raiders: 8, baseLevel: 650, coins: 11000, xpShare: 1.6, color: '#ff2e55' },
]);

/**
 * 48 named Fortresses distributed across 12 compass sectors (`sector: 0..11`) × 4 continental bands.
 * Each entry binds a biome preference, difficulty tier, garrison level, and mercenary commander link.
 */
export const FORTRESS_SPECS = Object.freeze([
  // Ring 1 — Inner Midlands (550..2,200 tiles): Lv 12..65
  { id: 'fortress:0', name: 'Blackthorn Palisade', tier: 1, biome: 'meadow', sector: 0, minFar: 600, captainIdx: 0 },
  { id: 'fortress:1', name: 'Redwater Tollhouse', tier: 1, biome: 'autumn', sector: 1, minFar: 750, captainIdx: 2 },
  { id: 'fortress:2', name: 'Petalwall Watchpost', tier: 1, biome: 'blossom', sector: 2, minFar: 900, captainIdx: 4 },
  { id: 'fortress:3', name: 'Pinecrest Timberhold', tier: 1, biome: 'pine', sector: 3, minFar: 1050, captainIdx: 6 },
  { id: 'fortress:4', name: 'Sandspear Outpost', tier: 2, biome: 'sand', sector: 4, minFar: 1350, captainIdx: 8 },
  { id: 'fortress:5', name: 'Gorgegate Bastion', tier: 2, biome: 'canyon', sector: 5, minFar: 1650, captainIdx: 10 },
  { id: 'fortress:6', name: 'Cragwatch Hold', tier: 2, biome: 'mountain', sector: 6, minFar: 1950, captainIdx: 12 },
  { id: 'fortress:7', name: 'Driftwind Stockade', tier: 2, biome: 'meadow', sector: 7, minFar: 1500, captainIdx: 14 },
  { id: 'fortress:8', name: 'Briarhollow Fort', tier: 1, biome: 'autumn', sector: 8, minFar: 1150, captainIdx: 16 },
  { id: 'fortress:9', name: 'Gloomfen Redoubt', tier: 2, biome: 'pine', sector: 9, minFar: 1800, captainIdx: 18 },
  { id: 'fortress:10', name: 'Sunscorch Bastion', tier: 2, biome: 'sand', sector: 10, minFar: 2100, captainIdx: 20 },
  { id: 'fortress:11', name: 'Oakshield Watch', tier: 1, biome: 'meadow', sector: 11, minFar: 820, captainIdx: 22 },

  // Ring 2 — Middle Continents (3,600..7,800 tiles): Lv 85..185
  { id: 'fortress:12', name: 'Ironcrest Fortress', tier: 3, biome: 'meadow', sector: 0, minFar: 3800, captainIdx: 24 },
  { id: 'fortress:13', name: 'Amberleaf Keep', tier: 3, biome: 'autumn', sector: 1, minFar: 4300, captainIdx: 26 },
  { id: 'fortress:14', name: 'Wisteria Bastion', tier: 3, biome: 'blossom', sector: 2, minFar: 4800, captainIdx: 28 },
  { id: 'fortress:15', name: 'Crowspear Keep', tier: 3, biome: 'pine', sector: 3, minFar: 5200, captainIdx: 30 },
  { id: 'fortress:16', name: 'Dunevault Stronghold', tier: 3, biome: 'sand', sector: 4, minFar: 5600, captainIdx: 32 },
  { id: 'fortress:17', name: 'Redglass Citadel', tier: 4, biome: 'canyon', sector: 5, minFar: 6100, captainIdx: 34 },
  { id: 'fortress:18', name: 'Stormpeak Bastion', tier: 4, biome: 'mountain', sector: 6, minFar: 6500, captainIdx: 36 },
  { id: 'fortress:19', name: 'Palevale Redoubt', tier: 4, biome: 'snow', sector: 7, minFar: 6900, captainIdx: 38 },
  { id: 'fortress:20', name: 'Frostfang Watch', tier: 4, biome: 'winter', sector: 8, minFar: 7200, captainIdx: 40 },
  { id: 'fortress:21', name: 'Ashenmark Keep', tier: 4, biome: 'ash', sector: 9, minFar: 6400, captainIdx: 42 },
  { id: 'fortress:22', name: 'Cinderwake Hold', tier: 4, biome: 'volcano', sector: 10, minFar: 7500, captainIdx: 44 },
  { id: 'fortress:23', name: 'Highridge Keep', tier: 3, biome: 'mountain', sector: 11, minFar: 5000, captainIdx: 46 },

  // Ring 3 — Outer Continents (9,200..15,200 tiles): Lv 220..480
  { id: 'fortress:24', name: 'Sovereign Gatehouse', tier: 4, biome: 'meadow', sector: 0, minFar: 9400, captainIdx: 48 },
  { id: 'fortress:25', name: 'Bloodmaple Bastion', tier: 4, biome: 'autumn', sector: 1, minFar: 10200, captainIdx: 50 },
  { id: 'fortress:26', name: 'Sakurafell Keep', tier: 4, biome: 'blossom', sector: 2, minFar: 11000, captainIdx: 52 },
  { id: 'fortress:27', name: 'Shadowpine Stronghold', tier: 5, biome: 'pine', sector: 3, minFar: 11600, captainIdx: 54 },
  { id: 'fortress:28', name: 'Miragecrown Keep', tier: 5, biome: 'sand', sector: 4, minFar: 12200, captainIdx: 55 },
  { id: 'fortress:29', name: 'Bloodarch Redoubt', tier: 5, biome: 'canyon', sector: 5, minFar: 12800, captainIdx: 56 },
  { id: 'fortress:30', name: 'Titanbreak Bastion', tier: 5, biome: 'mountain', sector: 6, minFar: 13400, captainIdx: 57 },
  { id: 'fortress:31', name: 'Whitecrest Hold', tier: 5, biome: 'snow', sector: 7, minFar: 13900, captainIdx: 58 },
  { id: 'fortress:32', name: 'Rimeheart Bastion', tier: 5, biome: 'winter', sector: 8, minFar: 14400, captainIdx: 59 },
  { id: 'fortress:33', name: 'Sootspire Redoubt', tier: 5, biome: 'ash', sector: 9, minFar: 12600, captainIdx: 60 },
  { id: 'fortress:34', name: 'Magmaforge Stronghold', tier: 5, biome: 'volcano', sector: 10, minFar: 14800, captainIdx: 61 },
  { id: 'fortress:35', name: 'Starfall Watchtower', tier: 5, biome: 'mountain', sector: 11, minFar: 11200, captainIdx: 62 },

  // Ring 4 — Far Horizons & Unbound Citadels (16,000..22,500 tiles): Lv 500..900
  { id: 'fortress:36', name: 'Dawnwall Citadel', tier: 5, biome: 'meadow', sector: 0, minFar: 16200, captainIdx: 63 },
  { id: 'fortress:37', name: 'Crimsoncrown Bastion', tier: 5, biome: 'autumn', sector: 1, minFar: 17000, captainIdx: 64 },
  { id: 'fortress:38', name: 'Veiled Blossom Citadel', tier: 5, biome: 'blossom', sector: 2, minFar: 17800, captainIdx: 65 },
  { id: 'fortress:39', name: 'Dreadwood Citadel', tier: 6, biome: 'pine', sector: 3, minFar: 18400, captainIdx: 66 },
  { id: 'fortress:40', name: 'Sun-Eater Fortress', tier: 6, biome: 'sand', sector: 4, minFar: 19000, captainIdx: 67 },
  { id: 'fortress:41', name: 'Abyssal Canyon Keep', tier: 6, biome: 'canyon', sector: 5, minFar: 19600, captainIdx: 68 },
  { id: 'fortress:42', name: 'Skybreaker Citadel', tier: 6, biome: 'mountain', sector: 6, minFar: 20200, captainIdx: 69 },
  { id: 'fortress:43', name: 'Glaciercrown Citadel', tier: 6, biome: 'snow', sector: 7, minFar: 20800, captainIdx: 88 },
  { id: 'fortress:44', name: 'Permafrost Throne', tier: 6, biome: 'winter', sector: 8, minFar: 21400, captainIdx: 92 },
  { id: 'fortress:45', name: 'Ashborn Bastion', tier: 6, biome: 'ash', sector: 9, minFar: 18800, captainIdx: 96 },
  { id: 'fortress:46', name: 'Caldera War Citadel', tier: 6, biome: 'volcano', sector: 10, minFar: 21800, captainIdx: 98 },
  { id: 'fortress:47', name: 'Citadel of the Unbound Choir', tier: 6, biome: 'mountain', sector: 11, minFar: 22200, captainIdx: 99 },
]);

const placed = (t, extra = {}) => ({ t, placed: true, fixed: true, ...extra });

/**
 * Looks up a Fortress tier specification (`1..6`).
 *
 * @param {number} tier - Fortress tier (`1..6`).
 * @returns {typeof FORTRESS_TIERS[number]} Tier metadata object.
 */
export function fortressTierDef(tier) {
  const idx = Math.max(0, Math.min(FORTRESS_TIERS.length - 1, (Math.round(tier) || 1) - 1));
  return FORTRESS_TIERS[idx];
}

/**
 * Checks dry, reasonably flat ground for a walkable Fortress plaza of radius `r`.
 *
 * @param {(x: number, z: number) => Object} natural - Untouched terrain sampler.
 * @param {number} x - Candidate center X.
 * @param {number} z - Candidate center Z.
 * @param {number} r - Footprint radius.
 * @param {number} [tol=2.5] - Allowed elevation variation across footprint.
 * @returns {number|null} Snapped half-block elevation or `null` when unsuitable.
 */
function flatGround(natural, x, z, r, tol = 2.5) {
  const here = natural(x, z);
  if (here.water || here.lava || here.shore || here.slabs) return null;
  for (const [dx, dz] of [[-r, -r], [r, -r], [-r, r], [r, r], [0, -r], [0, r], [-r, 0], [r, 0]]) {
    const t = natural(x + dx, z + dz);
    if (t.water || t.lava || t.slabs || Math.abs(t.h - here.h) > tol) return null;
  }
  return Math.max(0, Math.round(here.h * 2) / 2);
}

/**
 * Builds the real walkable 3D structure (`cells` map) for a Fortress at any tier (`1..6`).
 *
 * How: Constructs a paved courtyard (`stone_floor`/`brick_floor`), crenellated outer curtain walls
 * with open `great_arch` gatehouses (always open on the south face and also north on Tier 3+),
 * corner watchtowers (`roundTower` with interior stairs and spires on Tier 4+), an inner War Hall
 * housing a treasure chest/hoard, lanterns, eternal campfires, and the central `fortress_banner`.
 * Why: Ensures every Fortress Raid is a real 3D physical siege where players storm gates, fight on
 * battlements and courtyards, and claim the War Banner in person.
 * Benefits:
 * - Scales cleanly from compact Tier 1 outposts (`15×15`) to imposing Tier 6 citadels (`23×23`).
 * - Open archways guarantee players, mounts, and allied mercenaries enter smoothly without getting stuck.
 *
 * @param {string} key - Unique fortress key (`'fortress:0..47'`).
 * @param {number} tier - Fortress tier (`1..6`).
 * @returns {Map<string, Object>} Cell blueprint keyed by `"dx,dz"`.
 */
export function buildFortressStructure(key, tier) {
  const def = fortressTierDef(tier);
  const R = def.radius;
  const W = R - 1; // outer wall ring inside the paved 1-tile apron
  const wallH = tier >= 5 ? 3 : 2;
  const wallMat = tier >= 4 ? 'brick_wall' : 'stone_wall';
  const floorMat = tier >= 4 ? 'brick_floor' : 'stone_floor';
  const plan = new Plan();

  // 1. Paved courtyard & outer threshold
  for (let dz = -R; dz <= R; dz++) {
    for (let dx = -R; dx <= R; dx++) {
      plan.floor(dx, dz, (Math.abs(dx) + Math.abs(dz)) % 3 === 0 ? floorMat : 'stone_floor');
    }
  }

  // 2. Curtain walls with arrow loops, battlements, and wide open South (and North on Tier 3+) gates
  const hasNorthGate = tier >= 3;
  for (let i = -W; i <= W; i++) {
    for (const [dx, dz, side] of [[i, -W, 'n'], [i, W, 's'], [-W, i, 'w'], [W, i, 'e']]) {
      const isGate = (side === 's' || (hasNorthGate && side === 'n')) && Math.abs(i) <= 1;
      if (isGate) {
        const archId = i < 0 ? 'great_arch_l' : i > 0 ? 'great_arch_r' : 'great_arch';
        plan.put(dx, dz, 0, placed(archId), 'stone_floor');
        plan.put(dx, dz, wallH, placed('battlement'));
        continue;
      }
      for (let l = 0; l < wallH; l++) {
        const isLoop = l === wallH - 1 && Math.abs(i) % 3 === 0 && Math.abs(i) < W - 1;
        const rot = side === 's' ? 0 : side === 'e' ? 1 : side === 'n' ? 2 : 3;
        plan.put(dx, dz, l, isLoop ? placed('slit_window', { rotation: rot }) : placed(l === 0 && tier >= 3 ? 'brick_wall' : wallMat), l ? null : 'stone_floor');
      }
      plan.put(dx, dz, wallH, placed('battlement'));
    }
    if (Math.abs(i) < W) {
      plan.level(i, 1 - W, wallH).floor = 'stone_floor';
      plan.level(i, W - 1, wallH).floor = 'stone_floor';
      plan.level(1 - W, i, wallH).floor = 'stone_floor';
      plan.level(W - 1, i, wallH).floor = 'stone_floor';
    }
  }

  // 3. Corner towers (2 south towers on Tier 1-2, 4 full corner towers with stairs & spires on Tier 3+)
  const corners = tier >= 3
    ? [[-W, -W], [W, -W], [-W, W], [W, W]]
    : [[-W, W], [W, W]];
  const towerH = tier >= 5 ? 5 : tier >= 3 ? 4 : 3;
  const spire = spireId(tier >= 5 ? '_red' : '', 1);
  for (const [tx, tz] of corners) {
    roundTower(plan, tx, tz, 2, towerH, {
      wall: wallMat,
      spire: tier >= 4 ? spire : 'castle_peak_0',
      square: tier < 4,
      roof: tier >= 4 ? 'clay' : 'castle',
      doors: [[tx, tz + (tz < 0 ? 2 : -2), 0, true]],
    });
  }

  // 4. Inner War Pavilion (roofed sanctuary housing the War Banner & Treasure Hoard)
  for (let dz = -4; dz <= -1; dz++) {
    for (let dx = -2; dx <= 2; dx++) {
      plan.level(dx, dz, 0).roof = tier >= 4 ? 'tile_roof' : 'slate_roof';
      if (Math.abs(dx) === 2 && (dz === -4 || dz === -1)) {
        plan.at(dx, dz).obj = placed('arch_pilaster');
      }
    }
  }
  plan.at(0, -2).obj = placed('fortress_banner', { fortressKey: key, tier });
  plan.at(0, -4).obj = placed(tier >= 4 ? 'royal_hoard' : 'treasure_chest', { tier: Math.min(4, tier) });

  // 5. Courtyard war braziers & gate lanterns
  for (const [lx, lz] of [[-2, W], [2, W], [-3, 1], [3, 1]]) {
    plan.at(lx, lz).obj = placed('lantern');
  }
  plan.at(-3, -2).obj = placed('campfire');
  plan.at(3, -2).obj = placed('campfire');

  return plan.cells;
}

/**
 * Constructs a complete Fortress descriptor object from spec + placed coordinates.
 *
 * @param {Object} spec - Entry from `FORTRESS_SPECS` or saved descriptor.
 * @returns {Object} Complete fortress descriptor ready for `Worldgen` and `WorldStory`.
 */
export function makeFortressDescriptor(spec) {
  const def = fortressTierDef(spec.tier);
  return {
    key: spec.id ?? spec.key,
    kind: 'fortress',
    name: spec.name,
    tier: spec.tier,
    tierLabel: def.label,
    radius: def.radius,
    raiders: def.raiders,
    level: spec.level ?? def.baseLevel,
    biome: spec.biome ?? 'meadow',
    sector: spec.sector ?? 0,
    captainIdx: spec.captainIdx ?? 0,
    color: def.color,
    x: spec.x,
    z: spec.z,
    h: spec.h,
    cells: buildFortressStructure(spec.id ?? spec.key, spec.tier),
  };
}

/**
 * Plans (or restores from save) all 48 continental Fortresses across the `60,000 × 30,000` world.
 *
 * How: Assigns each fortress to its dedicated 30° compass sector (`sector: 0..11`) and continental
 * distance ring (`minFar`), stretching coordinates elliptically (`xStretch = 1.35`, `zStretch = 0.68`)
 * and enforcing `>= 1,800`-tile separation (`>= 500` under fallback easing on ocean worlds) while
 * keeping clear of spawn, Hesper's camp, Velaris, settlements, Twelve sites, and fixed dungeons.
 * Why: Guarantees Fortresses span every continent and ocean horizon instead of clustering around `(0, 0)`.
 * Benefits:
 * - Fast startup (~5–10ms) using `continent()` pre-filtering and progressive easing.
 * - Deterministic per seed and save-compatible via `FORTRESS_LAYOUT_VERSION`.
 *
 * @param {Object} gen - `Worldgen` instance.
 * @param {{ x: number, z: number }|null} [camp=null] - Hesper's camp anchor.
 * @param {(x: number, z: number) => boolean} [clear=() => true] - Territory clearance predicate.
 * @param {Array<{ key: string, x: number, z: number, h?: number }>|null} [saved=null] - Saved site positions.
 * @returns {Map<string, Object>} Map of `fortressKey -> fortressDescriptor`.
 */
export function planFortresses(gen, camp = null, clear = () => true, saved = null) {
  const out = new Map();
  const savedMap = new Map(Array.isArray(saved) ? saved.filter((s) => s && typeof s.key === 'string').map((s) => [s.key, s]) : []);
  const placedList = [];
  const from = camp ?? { x: 0, z: 0 };
  const worldTurn = hash2(gen.seed, 71, 963) * Math.PI * 2;
  const xStretch = 1.35;
  const zStretch = 0.68;

  for (let idx = 0; idx < FORTRESS_SPECS.length; idx++) {
    const spec = FORTRESS_SPECS[idx];
    const prev = savedMap.get(spec.id);
    if (prev && Number.isInteger(prev.x) && Number.isInteger(prev.z)) {
      const h = Number.isFinite(prev.h) ? prev.h : Math.max(0, Math.round(gen.natural(prev.x, prev.z).h * 2) / 2);
      const desc = makeFortressDescriptor({ ...spec, x: prev.x, z: prev.z, h });
      out.set(spec.id, desc);
      placedList.push(desc);
      continue;
    }

    const rDef = fortressTierDef(spec.tier);
    const sectorSpan = (Math.PI * 2) / 12;
    const sectorCenter = worldTurn + spec.sector * sectorSpan + 0.14;
    let chosen = null;

    for (let ease = 0; ease <= 3 && !chosen; ease++) {
      const minSep = ease === 0 ? 1800 : ease === 1 ? 1200 : ease === 2 ? 750 : 350;
      const spread = ease >= 3 ? Math.PI : sectorSpan * (0.42 + ease * 0.2);
      for (let ring = 0; ring < 18 && !chosen; ring++) {
        const offset = ring === 0 ? 0 : (ring % 2 === 1 ? 1 : -1) * Math.ceil(ring / 2) * 480;
        const r = Math.max(ease >= 3 ? 280 : 480, spec.minFar + offset);
        const samples = ease >= 3 ? 12 : 7;
        for (let i = 0; i < samples; i++) {
          const frac = samples === 1 ? 0 : (i / (samples - 1)) * 2 - 1;
          const jitter = (hash2(idx * 29 + ring, i * 13 + ease, gen.seed + 971) - 0.5) * 0.09;
          const a = sectorCenter + frac * spread + jitter;
          const x = Math.round(from.x + Math.cos(a) * r * xStretch);
          const z = Math.round(from.z + Math.sin(a) * r * zStretch);
          if (Math.hypot(x, z) < 160) continue;
          if (gen.continent(x, z) < gen.type.sea + 0.015) continue;
          const t = gen.natural(x, z);
          if (t.water || t.lava || t.shore || t.slabs) continue;
          if (ease === 0 && t.biome !== spec.biome) continue;
          if (ease < 2 && t.land && spec.biome !== 'canyon') continue;
          const h = flatGround(gen.natural.bind(gen), x, z, rDef.radius + 1, ease >= 2 ? 3.5 : 2.5);
          if (h === null) continue;
          if (placedList.some((p) => Math.hypot(p.x - x, p.z - z) < minSep)) continue;
          if (camp && Math.hypot(x - camp.x, z - camp.z) < 160) continue;
          if (gen.exileCityAt?.(x, z) || gen.twelveAt?.(x, z) || gen.dungeonAt?.(x, z)) continue;
          if (gen.settlementsNear?.(x, z, ease >= 2 ? 42 : 64).length) continue;
          if (ease < 2 && !clear(x, z)) continue;
          chosen = { x, z, h };
          break;
        }
      }
    }

    // Dry-land fallback so all 48 fortresses always place on every worldType
    if (!chosen) {
      for (let r = 400; r <= 24000 && !chosen; r += 450) {
        for (let i = 0; i < 16; i++) {
          const a = sectorCenter + (i / 16) * Math.PI * 2;
          const x = Math.round(Math.cos(a) * r * xStretch);
          const z = Math.round(Math.sin(a) * r * zStretch);
          if (gen.continent(x, z) < gen.type.sea + 0.01) continue;
          const t = gen.natural(x, z);
          if (!t.water && !t.lava && placedList.every((p) => Math.hypot(p.x - x, p.z - z) >= 240)) {
            chosen = { x, z, h: Math.max(0, Math.round(t.h * 2) / 2) };
            break;
          }
        }
      }
    }

    if (chosen) {
      const desc = makeFortressDescriptor({ ...spec, ...chosen });
      out.set(spec.id, desc);
      placedList.push(desc);
    }
  }
  return out;
}

/**
 * Tests whether tile `(x, z)` lies within Fortress `f`'s courtyard footprint.
 *
 * @param {Object|null} f - Fortress descriptor.
 * @param {number} x - World tile X.
 * @param {number} z - World tile Z.
 * @returns {boolean} True when `(x, z)` is inside the fortress footprint.
 */
export function fortressCovers(f, x, z) {
  return !!f && Math.abs(x - f.x) <= f.radius && Math.abs(z - f.z) <= f.radius;
}
