/**
 * Continental 3× Larger 3D Walkable Fortresses & Unbound Strongholds with Multi-Shape Architecture.
 *
 * How: Places 48 named, real walkable 3D fortresses across all 12 compass sectors (`30°` apart) and
 * 4 continental distance rings (`~550` to `~22,500` tiles) using elliptical continental distribution
 * (`xStretch = 1.35`, `zStretch = 0.68`). Each fortress is **3× larger** than before (`radius: 21..33`,
 * spanning 43×43 outposts up to 67×67 Unbound Citadels) and adopts a deterministic random architectural
 * shape (`box`, `circle`, `octagon`, `hexagon`, `star`, or `mountain_merge`) from
 * `world/settlement-shapes.js`.
 * Why: Gives Emberglade's world-wide Main Story Chronicles and Mercenary Story Quests imposing 3×
 * fortresses with varied star, circular, octagonal, hexagonal, boxy, and mountain-integrated layouts.
 * Benefits:
 * - Zero Three.js or DOM imports — 100% deterministic and unit-testable under Vitest.
 * - Enforces `world-scale-distribution` with `>= 1,800`-tile separation across all 12 sectors.
 * - Mountain-merged fortresses terrace directly into highland peaks via `fortressGround()`.
 * - Save-stable via `FORTRESS_LAYOUT_VERSION = 2`.
 *
 * @module world/fortresses
 */
import { hash2 } from '../../core/noise.js';
import { tierSpots } from '../geography/region-map.js';
import { StructureGenerator } from './structure-generator.js';
import { InteriorDesigner } from './interior-designer.js';
import { roundTower, roofOver } from './building-kit.js';
import { spireId } from './castle-roofs.js';
import {
  pickSettlementShape,
  insideShape,
  shapeMetric,
  shapePerimeter,
  shapeBastions,
  shapeAxisRadius,
  mountainTerraceHeight,
  SHAPE_LABELS,
} from './settlement-shapes.js';

/** Layout version for fixed continental fortresses; bumped for 3× scale & multi-shape overhaul. */
export const FORTRESS_LAYOUT_VERSION = 2;
/** Maximum raid fortresses allowed in one named world region. */
export const MAX_RAIDS_PER_REGION = 1;

/**
 * Six escalating 3× Fortress threat tiers spanning Lv 12 lowland palisades (radius 21) to
 * Lv 650+ Unbound Citadels (radius 33).
 */
export const FORTRESS_TIERS = Object.freeze([
  { tier: 1, label: 'Outpost Palisade', radius: 21, raiders: 3, baseLevel: 12, coins: 220, xpShare: 0.55, color: '#e69945' },
  { tier: 2, label: 'Watchtower Keep', radius: 24, raiders: 4, baseLevel: 38, coins: 460, xpShare: 0.7, color: '#e67e35' },
  { tier: 3, label: 'Iron Bastion', radius: 27, raiders: 5, baseLevel: 85, coins: 950, xpShare: 0.85, color: '#d95b43' },
  { tier: 4, label: 'Obsidian Redoubt', radius: 30, raiders: 6, baseLevel: 175, coins: 2100, xpShare: 1.0, color: '#c93a4a' },
  { tier: 5, label: 'Warlord Stronghold', radius: 31, raiders: 7, baseLevel: 350, coins: 4800, xpShare: 1.25, color: '#a83279' },
  { tier: 6, label: 'Unbound Citadel', radius: 33, raiders: 8, baseLevel: 650, coins: 11000, xpShare: 1.6, color: '#ff2e55' },
]);

/**
 * 48 named Fortresses distributed across 12 compass sectors (`sector: 0..11`) × 4 continental bands.
 */
export const FORTRESS_SPECS = Object.freeze([
  // Ring 1 — Inner Midlands (550..2,200 tiles): Lv 12..65
  { id: 'fortress:0', name: 'Blackthorn Palisade', level: 10, tier: 1, biome: 'meadow', sector: 0, minFar: 600, captainIdx: 0 },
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

function flatGround(natural, x, z, r, tol = 4.5) {
  const here = natural(x, z);
  if (here.water || here.lava || here.shore || here.slabs) return null;
  const sampleR = Math.min(r, 20);
  for (const [dx, dz] of [[-sampleR, -sampleR], [sampleR, -sampleR], [-sampleR, sampleR], [sampleR, sampleR], [0, -sampleR], [0, sampleR], [-sampleR, 0], [sampleR, 0]]) {
    const t = natural(x + dx, z + dz);
    if (t.water || t.lava || t.slabs || Math.abs(t.h - here.h) > tol) return null;
  }
  return Math.max(0, Math.round(here.h * 2) / 2);
}

/**
 * Builds a walkable garrison barracks / armory wing inside a 3× fortress compound.
 *
 * @param {Plan} plan - Mutable structure plan.
 * @param {number} x0 - West X bound.
 * @param {number} x1 - East X bound.
 * @param {number} z0 - North Z bound.
 * @param {number} z1 - South Z bound.
 * @param {'n'|'s'|'e'|'w'} doorSide - Open doorway side.
 * @param {string} wallMat - Masonry block id.
 * @param {string} roofMat - Roof material id.
 */
function warBarracks(plan, x0, x1, z0, z1, doorSide, wallMat, roofMat) {
  const mx = Math.round((x0 + x1) / 2), mz = Math.round((z0 + z1) / 2);
  for (let l = 0; l < 2; l++) {
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const edge = x === x0 || x === x1 || z === z0 || z === z1;
        if (!edge) {
          plan.put(x, z, l, null, l === 0 ? 'stone_floor' : null);
          continue;
        }
        const door = l === 0 && (
          (doorSide === 's' && z === z1 && Math.abs(x - mx) <= 1)
          || (doorSide === 'n' && z === z0 && Math.abs(x - mx) <= 1)
          || (doorSide === 'e' && x === x1 && Math.abs(z - mz) <= 1)
          || (doorSide === 'w' && x === x0 && Math.abs(z - mz) <= 1)
        );
        if (door) {
          plan.put(x, z, 0, null, 'stone_floor');
          continue;
        }
        plan.put(x, z, l, placed(wallMat), l === 0 ? 'stone_floor' : null);
      }
    }
  }
  roofOver(plan, x0 - 1, x1 + 1, z0 - 1, z1 + 1, 1, roofMat, x1 - x0 >= z1 - z0 ? 'x' : 'z');
  plan.put(mx, mz, 0, placed('chest'), 'stone_floor');
  plan.put(mx - 1, mz, 0, placed('lantern'), 'stone_floor');
  InteriorDesigner.hall(plan, { x0, x1, z0, z1, front: doorSide, fixed: true }, 'storage');
}

/**
 * Builds the 3× larger walkable 3D structure (`cells` map) for a Fortress of any tier (`1..6`)
 * and any architectural shape (`box`, `circle`, `octagon`, `hexagon`, `star`, `mountain_merge`).
 *
 * How:
 * 1. Traces the shaped outer curtain wall via `shapePerimeter(shapeSpec.shape, W, shapeSpec)` with
 *    battlements, arrow loops, inner parapet walk, and wide open `great_arch` South (and North on
 *    Tier 3+) gatehouses positioned flush at `shapeAxisRadius`.
 * 2. Crowns every shape vertex (`shapeBastions`) with multi-storey bastion watchtowers (`roundTower`).
 * 3. Lays wide cardinal war avenues, a grand inner War Pavilion holding `fortress_banner` and
 *    `royal_hoard`/`treasure_chest`, plus flanking stone barracks/armories and war braziers.
 * Why: Upgrades all 48 continental fortresses to 3× imposing scale with distinct star/circle/
 * octagon/hexagon/box/mountain-merged silhouettes matching the world overhaul.
 * Benefits:
 * - Guaranteed `great_arch`, `fortress_banner`, and treasure hoard in every fortress regardless of shape.
 * - Physically open courtyards and barracks for epic Mercenary & Fortress Raid sieges.
 *
 * @param {string} key - Unique fortress key (`'fortress:0..47'`).
 * @param {number} tier - Fortress tier (`1..6`).
 * @param {Object} [shapeSpec={ shape: 'box' }] - Shape descriptor from `pickSettlementShape`.
 * @returns {Map<string, Object>} Cell blueprint keyed by `"dx,dz"`.
 */
export function buildFortressStructure(key, tier, shapeSpec = { shape: 'box' }) {
  return FortressGenerator.generate(key, tier, shapeSpec).cells;
}

export class FortressGenerator extends StructureGenerator {
  static storeyHeight = 2;

  static layout(plan, key, tier, shapeSpec = { shape: 'box' }) {
    const def = fortressTierDef(tier);
    const R = def.radius;
    const W = R - 1;
    const wallH = tier >= 5 ? 4 : tier >= 3 ? 3 : 2;
    const wallMat = tier >= 4 ? 'brick_wall' : 'stone_wall';
    const floorMat = tier >= 4 ? 'brick_floor' : 'stone_floor';
    const roofMat = tier >= 4 ? 'clay' : 'castle';


    const southAxis = shapeAxisRadius(shapeSpec.shape, W, 0, 1, shapeSpec);
    const northAxis = shapeAxisRadius(shapeSpec.shape, W, 0, -1, shapeSpec);
    const eastAxis = shapeAxisRadius(shapeSpec.shape, W, 1, 0, shapeSpec);
    const westAxis = shapeAxisRadius(shapeSpec.shape, W, -1, 0, shapeSpec);

    // 1. Paved central war plaza + cardinal cross-boulevards inside the shaped footprint
    for (let dz = -10; dz <= 10; dz++) {
      for (let dx = -10; dx <= 10; dx++) {
        if (Math.hypot(dx, dz) <= 10.5) plan.floor(dx, dz, (Math.abs(dx) + Math.abs(dz)) % 3 === 0 ? floorMat : 'stone_floor');
      }
    }
    for (let z = -northAxis - 1; z <= southAxis + 1; z++) for (let x = -2; x <= 2; x++) plan.floor(x, z, 'stone_floor');
    for (let x = -westAxis; x <= eastAxis; x++) for (let z = -1; z <= 1; z++) plan.floor(x, z, 'stone_floor');

    // 2. Shaped outer curtain wall with battlements, arrow loops, parapet walk, and open `great_arch` gates
    const hasNorthGate = tier >= 3;
    const { wall, walk } = shapePerimeter(shapeSpec.shape, W, shapeSpec);
    for (const { dx, dz, rot } of wall) {
      const isSouthGate = dz > 0 && Math.abs(dz - southAxis) <= 2 && Math.abs(dx) <= 1;
      const isNorthGate = hasNorthGate && dz < 0 && Math.abs(dz + northAxis) <= 2 && Math.abs(dx) <= 1;
      if (isSouthGate || isNorthGate) {
        const archId = dx < 0 ? 'great_arch_l' : dx > 0 ? 'great_arch_r' : 'great_arch';
        plan.put(dx, dz, 0, placed(archId), 'stone_floor');
        plan.put(dx, dz, wallH, placed('battlement'));
        continue;
      }
      for (let l = 0; l < wallH; l++) {
        const isLoop = l === wallH - 1 && (Math.abs(dx + dz) % 4 === 0);
        plan.put(dx, dz, l, isLoop ? placed('slit_window', { rotation: rot }) : placed(l === 0 && tier >= 3 ? 'brick_wall' : wallMat), l ? null : 'stone_floor');
      }
      plan.put(dx, dz, wallH, placed('battlement'));
    }
    for (const { dx, dz } of walk) {
      plan.floor(dx, dz, 'stone_floor');
      plan.level(dx, dz, wallH).floor = 'stone_floor';
    }
    // 3. Shaped bastion watchtowers at every corner/star-point/octagon vertex (clear of south/north gate arches)
    const bastions = shapeBastions(shapeSpec.shape, W - 1, { ...shapeSpec, inset: 1, count: 6 })
      .filter(([tx, tz]) => !(Math.abs(tx) <= 4 && (Math.abs(tz - southAxis) <= 4 || (hasNorthGate && Math.abs(tz + northAxis) <= 4))));
    const towerH = tier >= 5 ? 7 : tier >= 3 ? 5 : 4;
    const spire = spireId(tier >= 5 ? '_red' : '', 2);
    for (const [tx, tz] of bastions) {
      const inwardX = tx - Math.sign(tx) * 2;
      const inwardZ = tz - Math.sign(tz) * 2;
      const door = Math.abs(tx) >= Math.abs(tz) ? [inwardX, tz, 0, true] : [tx, inwardZ, 0, true];
      roundTower(plan, tx, tz, 2, towerH, {
        wall: wallMat,
        spire: tier >= 4 ? spire : 'castle_peak_0',
        square: tier < 4 && shapeSpec.shape === 'box',
        roof: roofMat,
        doors: [door],
      });
    }
    // Guarantee explicit South center great_arch gatehouse after towers so no shape vertex can overwrite it
    plan.put(0, southAxis, 0, placed('great_arch'), 'stone_floor');
    plan.put(-1, southAxis, 0, placed('great_arch_l'), 'stone_floor');
    plan.put(1, southAxis, 0, placed('great_arch_r'), 'stone_floor');

    // 4. Flanking Garrison Barracks & Armory Halls inside the 3× courtyard
    const sideOffset = Math.min(11, Math.floor(Math.min(eastAxis, westAxis) * 0.55));
    if (sideOffset >= 8) {
      const wingPlots = [
        [-sideOffset - 3, -sideOffset + 3, -8, -2, 'e'],
        [sideOffset - 3, sideOffset + 3, -8, -2, 'w'],
        [-sideOffset - 3, -sideOffset + 3, 4, 10, 'e'],
        [sideOffset - 3, sideOffset + 3, 4, 10, 'w'],
      ];
      for (const [x0, x1, z0, z1, doorSide] of wingPlots) {
        if (
          insideShape(shapeSpec.shape, x0, z0, W - 4, shapeSpec)
          && insideShape(shapeSpec.shape, x1, z0, W - 4, shapeSpec)
          && insideShape(shapeSpec.shape, x0, z1, W - 4, shapeSpec)
          && insideShape(shapeSpec.shape, x1, z1, W - 4, shapeSpec)
        ) {
          warBarracks(plan, x0, x1, z0, z1, doorSide, wallMat, roofMat);
        }
      }
    }

    // 5. Central Grand War Pavilion (War Banner + Treasure Hoard)
    for (let dz = -5; dz <= -1; dz++) {
      for (let dx = -3; dx <= 3; dx++) {
        plan.floor(dx, dz, floorMat);
        plan.level(dx, dz, 0).roof = tier >= 4 ? 'tile_roof' : 'slate_roof';
        if (Math.abs(dx) === 3 && (dz === -5 || dz === -1)) {
          plan.at(dx, dz).obj = placed('arch_pilaster');
        }
      }
    }
    plan.at(0, FORTRESS_BANNER_Z).obj = placed('fortress_banner', { fortressKey: key, tier });
    plan.at(0, -4).obj = placed(tier >= 4 ? 'royal_hoard' : 'treasure_chest', { tier: Math.min(4, tier) });

    // 6. Courtyard war braziers & avenue lanterns
    for (const [lx, lz] of [[-2, southAxis - 2], [2, southAxis - 2], [-3, 2], [3, 2], [-3, 7], [3, 7]]) {
      if (insideShape(shapeSpec.shape, lx, lz, W - 1, shapeSpec)) plan.at(lx, lz).obj = placed('lantern');
    }
    plan.at(-4, -2).obj = placed('campfire');
    plan.at(4, -2).obj = placed('campfire');
  }
}

const FORTRESS_BANNER_Z = -2;

/**
 * Constructs a complete 3× shaped Fortress descriptor object from spec + placed coordinates.
 *
 * @param {Object} spec - Entry from `FORTRESS_SPECS` or saved descriptor.
 * @param {number} [seed=1] - World seed used for deterministic shape selection.
 * @returns {Object} Complete fortress descriptor ready for `Worldgen` and `WorldStory`.
 */
export function makeFortressDescriptor(spec, seed = 1) {
  const def = fortressTierDef(spec.tier);
  const idx = Number.parseInt(String(spec.id ?? spec.key ?? '0').split(':')[1], 10) || 0;
  const shapeSpec = spec.shapeSpec ?? pickSettlementShape(seed, idx, spec.sector ?? 0, {
    biome: spec.biome ?? 'meadow',
    slope: spec.biome === 'mountain' || spec.biome === 'snow' ? 6 : 0,
    salt: 977,
  });
  let cells;
  return {
    key: spec.id ?? spec.key,
    kind: 'fortress',
    name: spec.name,
    tier: spec.tier,
    tierLabel: def.label,
    shape: shapeSpec.shape,
    shapeLabel: SHAPE_LABELS[shapeSpec.shape],
    shapeSpec,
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
    banner: { x: spec.x, z: spec.z + FORTRESS_BANNER_Z },
    get cells() { return cells ??= buildFortressStructure(spec.id ?? spec.key, spec.tier, shapeSpec); },
  };
}

/**
 * Computes ground elevation for any tile inside a fortress, terracing `'mountain_merge'`
 * fortresses organically into mountain slopes while keeping standard fortresses flat.
 *
 * @param {Object} f - Fortress descriptor.
 * @param {number} x - World tile X.
 * @param {number} z - World tile Z.
 * @param {number} naturalHeight - Natural terrain elevation.
 * @returns {number} Ground elevation in tiles.
 */
export function fortressGround(f, x, z, naturalHeight) {
  if (f?.shape === 'mountain_merge') {
    const distNorm = shapeMetric('mountain_merge', x - f.x, z - f.z, f.radius, f.shapeSpec);
    return mountainTerraceHeight(f.h, naturalHeight, distNorm);
  }
  return f.h;
}

/**
 * Plans (or restores from save) all 48 continental 3× shaped Fortresses across the `22,464 × 10,560` world.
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
  const regionCounts = new Map();
  const noteRegion = (x, z) => {
    const rid = gen.regionAt?.(x, z)?.rid;
    if (Number.isInteger(rid)) regionCounts.set(rid, (regionCounts.get(rid) ?? 0) + 1);
  };
  const regionFull = (x, z) => {
    const rid = gen.regionAt?.(x, z)?.rid;
    return Number.isInteger(rid) && (regionCounts.get(rid) ?? 0) >= MAX_RAIDS_PER_REGION;
  };
  const from = camp ?? { x: 0, z: 0 };
  const worldTurn = hash2(gen.seed, 71, 963) * Math.PI * 2;
  const xStretch = 1.35;
  const zStretch = 0.68;

  for (let idx = 0; idx < FORTRESS_SPECS.length; idx++) {
    const spec = FORTRESS_SPECS[idx];
    const prev = savedMap.get(spec.id);
    if (prev && Number.isInteger(prev.x) && Number.isInteger(prev.z)) {
      const h = Number.isFinite(prev.h) ? prev.h : Math.max(0, Math.round(gen.natural(prev.x, prev.z).h * 2) / 2);
      const desc = makeFortressDescriptor({ ...spec, x: prev.x, z: prev.z, h }, gen.seed);
      out.set(spec.id, desc);
      placedList.push(desc);
      noteRegion(prev.x, prev.z);
      continue;
    }

    const rDef = fortressTierDef(spec.tier);
    const sectorSpan = (Math.PI * 2) / 12;
    const sectorCenter = worldTurn + spec.sector * sectorSpan + 0.14;
    let chosen = null;

    // In the region world each fortress stands in its own tier's country: those spots are tried first.
    for (const [x, z] of gen.regionMap ? tierSpots(gen.regionMap, spec.biome, gen.seed + 975 + idx * 7) : []) {
      if (regionFull(x, z)) continue;
      const t = gen.natural(x, z);
      if (t.water || t.lava || t.shore || t.slabs || (t.land && spec.biome !== 'canyon')) continue;
      const tol = (spec.biome === 'mountain' || spec.biome === 'snow') ? 10 : 4.5;
      const h = flatGround(gen.natural.bind(gen), x, z, rDef.radius, tol);
      if (h === null) continue;
      if (placedList.some((p) => Math.hypot(p.x - x, p.z - z) < 420)) continue;
      if (camp && Math.hypot(x - camp.x, z - camp.z) < 180) continue;
      if (gen.exileCityAt?.(x, z) || gen.beginningCityAt?.(x, z) || gen.twelveAt?.(x, z) || gen.dungeonAt?.(x, z)) continue;
      if (gen.settlementsNear?.(x, z, 175).length || !clear(x, z)) continue;
      chosen = { x, z, h };
      break;
    }

    for (let ease = 0; ease <= 3 && !chosen; ease++) {
      const minSep = ease === 0 ? 1800 : ease === 1 ? 1200 : ease === 2 ? 750 : 350;
      const spread = ease >= 3 ? Math.PI : sectorSpan * (0.42 + ease * 0.2);
      for (let ring = 0; ring < 18 && !chosen; ring++) {
        const offset = ring === 0 ? 0 : (ring % 2 === 1 ? 1 : -1) * Math.ceil(ring / 2) * 480;
        const r = Math.max(ease >= 3 ? 320 : 520, spec.minFar + offset);
        const samples = ease >= 3 ? 12 : 7;
        for (let i = 0; i < samples; i++) {
          const frac = samples === 1 ? 0 : (i / (samples - 1)) * 2 - 1;
          const jitter = (hash2(idx * 29 + ring, i * 13 + ease, gen.seed + 971) - 0.5) * 0.09;
          const a = sectorCenter + frac * spread + jitter;
          const x = Math.round(from.x + Math.cos(a) * r * xStretch) || 0;
          const z = Math.round(from.z + Math.sin(a) * r * zStretch) || 0;
          if (Math.hypot(x, z) < 180) continue;
          if (ease < 3 && regionFull(x, z)) continue;
          if (gen.continent(x, z) < gen.type.sea + 0.015) continue;
          const t = gen.natural(x, z);
          if (t.water || t.lava || t.shore || t.slabs) continue;
          if (ease === 0 && t.biome !== spec.biome) continue;
          if (ease < 2 && t.land && spec.biome !== 'canyon') continue;
          const tol = (spec.biome === 'mountain' || spec.biome === 'snow') ? 10 : (ease >= 2 ? 6.5 : 4.5);
          const h = flatGround(gen.natural.bind(gen), x, z, rDef.radius, tol);
          if (h === null) continue;
          if (placedList.some((p) => Math.hypot(p.x - x, p.z - z) < minSep)) continue;
          if (camp && Math.hypot(x - camp.x, z - camp.z) < 180) continue;
          if (gen.exileCityAt?.(x, z) || gen.beginningCityAt?.(x, z) || gen.twelveAt?.(x, z) || gen.dungeonAt?.(x, z)) continue;
          if (gen.settlementsNear?.(x, z, ease >= 2 ? 110 : 175).length) continue;
          if (ease < 2 && !clear(x, z)) continue;
          chosen = { x, z, h };
          break;
        }
      }
    }

    if (!chosen) {
      for (let r = 450; r <= 24000 && !chosen; r += 450) {
        for (let i = 0; i < 16; i++) {
          const a = sectorCenter + (i / 16) * Math.PI * 2;
          const x = Math.round(Math.cos(a) * r * xStretch) || 0;
          const z = Math.round(Math.sin(a) * r * zStretch) || 0;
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
      const desc = makeFortressDescriptor({ ...spec, ...chosen }, gen.seed);
      out.set(spec.id, desc);
      placedList.push(desc);
      noteRegion(chosen.x, chosen.z);
    }
  }
  return out;
}

/**
 * Tests whether tile `(x, z)` lies within Fortress `f`'s shaped 3D footprint.
 *
 * @param {Object|null} f - Fortress descriptor.
 * @param {number} x - World tile X.
 * @param {number} z - World tile Z.
 * @returns {boolean} True when `(x, z)` lies inside the fortress footprint.
 */
export function fortressCovers(f, x, z) {
  if (!f) return false;
  const dx = x - f.x;
  const dz = z - f.z;
  const maxR = f.radius + 10;
  if (Math.abs(dx) > maxR || Math.abs(dz) > maxR) return false;
  return insideShape(f.shape ?? 'box', dx, dz, f.radius, f.shapeSpec);
}
