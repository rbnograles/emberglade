/**
 * Multi-layer voxel structure blueprint (`Plan`) and `1 × 1 × 1` storey expander (`expandPlanStoreys`).
 *
 * How: Extracts `Plan` out of `world/structures.js` into a lightweight standalone module with zero
 * settlement dependencies, and provides `expandPlanStoreys()` to convert legacy 2-block-storey
 * blueprints (villages, castles, cities, fortresses, landmarks, dungeons) onto Emberglade's true
 * `1 × 1 × 1` layer grid (`STOREY = 1`).
 * Why: Every structure builder (`camp.js`, `hesper-house.js`, `quest-houses.js`, `hermitage.js`,
 * `structures.js`, `houses.js`, `beginning-city.js`, `exile-city.js`, `fortresses.js`, `landmarks.js`,
 * `colosseum.js`, `dungeons.js`) shares `Plan`; separating it removes heavy cross-imports and gives
 * all multi-storey builders one canonical expander into stacked `1 × 1 × 1` cubes.
 * Benefits:
 * - Zero `1 × 2 × 1` rectangular wall pillars while preserving full 2-block room heights in towns and castles.
 * - Converts 1-tile 2-block staircases into 2-tile chained `1 × 1 × 1` Minecraft L-stair flights.
 * - Keeps roofs, battlements, windows, doors, arches, and upper floors aligned to the exact same world Y.
 *
 * @module world/plan
 */
import { OBJECTS } from '../features/objects.js';
import { TOP_LEVEL } from '../generation/worldstate.js';
import { STAIR_DIRECTIONS as STAIR_DIRS } from './stair-layout.js';

/** Wall/solid pieces that stack across both `2*s` and `2*s + 1` to form a 2-block-tall wall. */
const DOUBLE_STACK = new Set([
  'wood_wall', 'spruce_wall', 'birch_wall', 'blossom_wall', 'acacia_wall', 'dark_oak_wall',
  'stone_wall', 'cobblestone_wall', 'stone_brick_wall', 'cracked_brick_wall', 'deepslate_wall', 'sandstone_wall',
  'brick_wall', 'timber_wall', 'timber_wall_brace', 'log_wall', 'stucco_wall', 'coral_wall',
  'dark_oak_log', 'glass_block', 'verdigris_block', 'sod_block',
  'leaf_block', 'amber_leaf_block', 'blossom_leaf_block', 'pine_leaf_block',
  'glass_pane', 'copper_bars', 'iron_bars', 'silver_bars', 'gold_bars',
  'stone_pier', 'arch_pilaster',
]);

/** Wall/ornament pieces that sit on the upper block (`2*s + 1`) above a matching lower wall block (`2*s`). */
const UPPER_OVER_WALL = new Map([
  ['timber_wall_jetty', 'timber_wall'],
  ['chimney_cap', 'stone_wall'],
  ['arch_pilaster_top', 'stone_wall'],
  ['slit_window', 'stone_wall'],
  ['corbel_wall', 'stone_wall'],
  ['banner_wall', 'stone_wall'],
  ['banner_wall_blue', 'stone_wall'],
  ['crest_wall', 'stone_wall'],
  ['rose_window', 'stone_wall'],
]);

/** Overhead archway and hanging fixture pieces placed on the upper half (`2*s + 1`) of a 2-block storey. */
const UPPER_ONLY = new Set([
  'stone_arch', 'great_arch_l', 'great_arch', 'great_arch_r',
  'portcullis_l', 'portcullis', 'portcullis_r',
  'wall_lantern', 'hoist_beam', 'windmill_sails',
]);

/**
 * Mutable multi-layer cell blueprint (`Map<"dx,dz", { obj, floor, roof, up }>`).
 *
 * How: Stores layer 0 on the cell record itself (`{ obj, floor, roof }`) and upper layers `1..TOP_LEVEL`
 * in sparse `cell.up[level]` records created on demand.
 * Why: Matches the exact cell shape consumed by `Worldgen.settledCell()`, `WorldState`, and `Chunks`.
 * Benefits: Compact memory representation for large cities, castles, and NPC homes.
 */
export class Plan {
  constructor() { this.cells = new Map(); }

  at(x, z) {
    const k = x + ',' + z;
    let c = this.cells.get(k);
    if (!c) this.cells.set(k, (c = { obj: null, floor: null, roof: null, up: null }));
    return c;
  }

  floor(x, z, id) { this.at(x, z).floor = id; }
  obj(x, z, o) { this.at(x, z).obj = o; }
  roof(x, z, id) { this.at(x, z).roof = id; }

  up(x, z, level) {
    const c = this.at(x, z);
    c.up ??= {};
    return (c.up[level] ??= { obj: null, floor: null, roof: null });
  }

  level(x, z, l) { return l ? this.up(x, z, l) : this.at(x, z); }

  put(x, z, l, obj = null, floor = null, roof = null) {
    const c = this.level(x, z, l);
    c.obj = obj;
    c.floor = floor;
    c.roof = roof;
  }
}

/**
 * Picks a matching lower wall material beneath a `window` or `window_red` piece by inspecting
 * cardinal neighbors on the same room storey `s`.
 *
 * @param {Plan} plan - Source 2-block-storey plan.
 * @param {number} x - Local X coordinate.
 * @param {number} z - Local Z coordinate.
 * @param {number} s - Source room storey index.
 * @param {string} windowType - `'window'` or `'window_red'`.
 * @returns {string} Wall object id for the lower wainscoting block.
 */
function wallUnderWindow(plan, x, z, s, windowType) {
  for (const [dx, dz] of STAIR_DIRS) {
    const raw = plan.cells.get((x + dx) + ',' + (z + dz));
    const cell = s ? raw?.up?.[s] : raw;
    const t = cell?.obj?.t;
    if (t && (DOUBLE_STACK.has(t) || t === 'timber_wall_jetty')) {
      return t === 'timber_wall_jetty' ? 'timber_wall' : t;
    }
  }
  return windowType === 'window_red' ? 'wood_wall' : 'stone_wall';
}

/**
 * Expands a blueprint authored on 2-block room storeys (`s = 0, 1, 2, ...`) into stacked true
 * `1 × 1 × 1` layers (`2*s` and `2*s + 1`).
 *
 * How:
 * - Maps every floor on storey `s` to layer `2*s` (`y = 2*s`).
 * - Maps every roof on storey `s` to layer `2*s + 1` (renders at `y = 2*s + 2`).
 * - Stacks solid wall/block pieces across both `2*s` and `2*s + 1`; splits jettied walls, windows,
 *   arrow loops, chimney caps, and heraldic walls into lower base block (`2*s`) + upper feature (`2*s + 1`).
 * - Keeps 2-block-tall doors at `2*s` with `2*s + 1` open for player headroom.
 * - Converts each 1-tile storey staircase into a 2-tile chained `1 × 1 × 1` L-stair flight climbing
 *   from `2*s` to `2*s + 2` onto the exact original landing tile.
 * Why: Allows villages, castles, cities, fortresses, landmarks, and dungeons to use true `1 × 1 × 1`
 * building blocks without shrinking room heights or breaking upper-floor navigation.
 * Benefits:
 * - Single deterministic conversion point for all legacy multi-storey builders.
 * - Players can mine or replace individual `1 × 1 × 1` wall blocks anywhere in generated structures.
 *
 * @param {Plan} plan - Blueprint authored on 2-block room storeys.
 * @returns {Plan} Expanded blueprint on `1 × 1 × 1` layers (`STOREY = 1`).
 */
export function expandPlanStoreys(plan) {
  const out = new Plan();
  const stairs = [];

  for (const [key, cell] of plan.cells) {
    const comma = key.indexOf(',');
    const x = Number(key.slice(0, comma));
    const z = Number(key.slice(comma + 1));

    const entries = [[0, cell]];
    if (cell.up) {
      for (const [lk, lv] of Object.entries(cell.up)) {
        if (lv) entries.push([Number(lk), lv]);
      }
    }

    for (const [s, lv] of entries) {
      const lo = s * 2;
      // A room at the build limit caps the tower on its last supported layer.
      const hi = lo === TOP_LEVEL ? lo : lo + 1;

      if (lv.floor) out.level(x, z, lo).floor = lv.floor;
      if (lv.roof) out.level(x, z, hi).roof = lv.roof;

      const obj = lv.obj;
      if (!obj) continue;
      const t = obj.t;
      const od = OBJECTS[t];

      // Full-storey stairs expand in pass 2 after walls and furniture are laid.
      if (od?.stairs && (od.rise ?? 1) >= 1) {
        stairs.push({ x, z, s, lo, hi, obj });
        continue;
      }

      if (t === 'timber_wall_jetty') {
        if (lo > 0) out.level(x, z, lo - 1).obj ??= { ...obj, t: 'arch_bracket' };
        out.level(x, z, lo).obj = { ...obj };
        out.level(x, z, hi).obj = { ...obj, t: 'timber_wall' };
      } else if (t === 'window' || t === 'window_red') {
        const baseWall = wallUnderWindow(plan, x, z, s, t);
        out.level(x, z, lo).obj = { t: baseWall, placed: true, ...(obj.fixed ? { fixed: true } : {}) };
        out.level(x, z, hi).obj = { ...obj };
      } else if (UPPER_OVER_WALL.has(t)) {
        const baseWall = UPPER_OVER_WALL.get(t);
        out.level(x, z, lo).obj = { t: baseWall, placed: true, ...(obj.fixed ? { fixed: true } : {}) };
        out.level(x, z, hi).obj = { ...obj };
      } else if (DOUBLE_STACK.has(t)) {
        out.level(x, z, lo).obj = { ...obj };
        out.level(x, z, hi).obj = { ...obj };
      } else if (UPPER_ONLY.has(t)) {
        out.level(x, z, hi).obj = { ...obj };
      } else {
        // Doors (2 blocks tall at `lo`), furniture, props, battlements, fences, gates, low steps
        out.level(x, z, lo).obj = { ...obj };
      }
    }
  }

  // Pass 2: expand each 2-block-storey staircase into a 2-tile walkable 1x1x1 stair flight.
  const cellAt = (tx, tz, layer) => {
    const raw = out.cells.get(tx + ',' + tz);
    return layer ? raw?.up?.[layer] ?? null : raw ?? null;
  };
  const isClear = (tx, tz, layer) => !cellAt(tx, tz, layer)?.obj;
  const isWalkableLanding = (tx, tz, layer) => {
    const lv = cellAt(tx, tz, layer);
    return !!lv?.floor && !lv?.obj;
  };
  const dirToRot = (dx, dz) => STAIR_DIRS.findIndex(([x, z]) => x === dx && z === dz);
  const stairFloorMat = (t) => (t === 'stairs' ? 'wood_floor' : 'stone_floor');

  for (const { x, z, lo, hi, obj } of stairs) {
    const rot = obj.rotation ?? 0;
    const [dx, dz] = STAIR_DIRS[rot];
    const f1x = x + dx, f1z = z + dz;
    const f2x = x + dx * 2, f2z = z + dz * 2;

    if (obj.flightExit !== undefined) {
      const { flightExit, ...stair } = obj;
      const [ex, ez] = STAIR_DIRS[flightExit];
      const sx = f1x + ex, sz = f1z + ez;
      for (const [tx, tz] of [[x, z], [f1x, f1z], [sx, sz]]) {
        const top = out.level(tx, tz, lo + 2);
        if (!top.obj) top.floor = null;
      }
      out.level(x, z, lo).obj = stair;
      out.level(f1x, f1z, hi).floor = stairFloorMat(stair.t);
      out.level(sx, sz, hi).obj = { ...stair, rotation: flightExit };
      continue;
    }

    // Case 1: straight 2-tile flight (lo at (x,z) -> hi at (x+dx,z+dz) -> flat floor landing at (x+2dx,z+2dz,lo+2)).
    if (isClear(x, z, lo) && isClear(f1x, f1z, hi) && isWalkableLanding(f2x, f2z, lo + 2)) {
      out.level(x, z, lo).obj = { ...obj };
      out.level(f1x, f1z, hi).obj = { ...obj };
      const topWell = cellAt(f1x, f1z, lo + 2);
      if (topWell && !topWell.obj) topWell.floor = null;
      continue;
    }

    // Case 2: 90-degree L-turn spiral with intermediate landing at (x+dx, z+dz, hi) — fits 3x3 towers and tight rooms.
    let turned = false;
    for (const [px, pz] of [[-dz, dx], [dz, -dx]]) {
      const ux = f1x + px, uz = f1z + pz;
      const lx = f1x + px * 2, lz = f1z + pz * 2;
      if (isClear(x, z, lo) && isClear(f1x, f1z, hi) && isClear(ux, uz, hi) && isWalkableLanding(lx, lz, lo + 2)) {
        out.level(x, z, lo).obj = { ...obj };
        out.level(f1x, f1z, hi).floor = stairFloorMat(obj.t);
        out.level(ux, uz, hi).obj = { ...obj, rotation: dirToRot(px, pz) };
        const topWell = cellAt(ux, uz, lo + 2);
        if (topWell && !topWell.obj) topWell.floor = null;
        turned = true;
        break;
      }
    }
    if (turned) continue;

    // Case 3: backward-extended straight run when the approach tile is open and landing sits at (x+dx,z+dz,lo+2).
    const bx = x - dx, bz = z - dz;
    if (isClear(bx, bz, lo) && isClear(x, z, hi)) {
      out.level(bx, bz, lo).obj = { ...obj };
      out.level(x, z, hi).obj = { ...obj };
    } else {
      out.level(x, z, lo).obj = { ...obj };
      out.level(x, z, hi).obj = { ...obj };
    }
  }

  return out;
}
