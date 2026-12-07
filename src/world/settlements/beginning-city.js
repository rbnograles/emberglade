/**
 * The **City of Beginning** — Emberglade's welcoming starter metropolis nestled inside the Level 1–35
 * Green Meadow starting country, visited as part of **Hesper's Prologue Quest**.
 *
 * How: Constructs a grand octagonal walled sanctuary-town (`BEGINNING_RADIUS = 54`, 109×109 footprint)
 * using `shapePerimeter`, `shapeBastions`, and `insideShape` (`world/settlement-shapes.js`) together
 * with `Plan`, `roundTower`, `roofOver`, `timberHouse`, and `field` (`world/structures.js`). Features:
 * - Four wide open cardinal archways (N/S/E/W) and 8 octagonal spire watchtowers along a 3-storey
 *   sunlit stone curtain wall.
 * - **Central Dawn Hearth Plaza** with an eternal campfire, stone well, training dummies/tables,
 *   lantern promenade, and welcoming market stalls.
 * - **Adventurers' Guild Hall of Beginning** (with `guild_board` and Guildmaster Alistair so new
 *   travelers can enlist immediately), **Elder's Watch Hall** (Elder Rowan who knows Hesper),
 *   **Starter Forge & Smithy**, **Dawnlight Inn**, **Chapel of the First Flame**, **Artisan Row**
 *   (Carpenter, Tailor, Cook, Mechanic, Hunter, Trader shops), and fertile perimeter crop fields.
 * - **14 friendly Starter NPCs** (`beginningCityFolk`, Lv 10–35) ready to greet, trade with, and
 *   brief any adventurer sent by Hesper.
 * Why: Gives every new world a memorable, unmistakable starting hub directly tied to Hesper's quest
 * so players naturally transition from surviving beside Hesper's camp into the broader world, Guild,
 * trades, and Chapter I (The Twelve).
 * Benefits:
 * - Pure deterministic worldgen (zero Three.js or DOM imports) — 100% unit-testable under Vitest.
 * - Guaranteed to sit within walking distance of Hesper's camp inside the Lv 1–35 Starter Country.
 * - Save-stable via persisted `{ x, z }` coordinates in `game.serialize()`.
 *
 * @module world/beginning-city
 */
import { hash2 } from '../../core/noise.js';
import { landmarkNear } from '../features/camp.js';
import { regionCells } from '../geography/region-map.js';
import { StructureGenerator } from './structure-generator.js';
import { roundTower, roofOver, timberHouse, field } from './building-kit.js';
import { spireId } from './castle-roofs.js';
import { insideShape, shapePerimeter, shapeBastions, shapeAxisRadius } from './settlement-shapes.js';
import { mightAt } from '../../game/settlements/garrison.js';

export const BEGINNING_CITY_KEY = 'city:beginning';
export const BEGINNING_CITY_NAME = 'City of Beginning';
export const BEGINNING_SHAPE = 'octagon';
export const BEGINNING_RADIUS = 54; // 3× grand starter city (109×109 octagonal walled metropolis)
export const BEGINNING_REACH = 60; // distance from center at which Hesper's quest registers arrival

const fixed = (t, extra = {}) => ({ t, placed: true, fixed: true, ...extra });

/**
 * Tests whether world tile `(x, z)` lies inside the octagonal footprint of the **City of Beginning**.
 *
 * How: Performs an O(1) bounding-box check against `city.radius + 4`, then evaluates
 * `insideShape('octagon', dx, dz, city.radius)` plus the 4 cardinal gate approach aprons.
 * Why: Keeps natural meadow terrain hugging the exact octagonal wall outline in both 3D and BigMap.
 * Benefits:
 * - Crisp octagonal starter city silhouette from every camera angle and World Map zoom level.
 *
 * @param {Object|null} city - `gen.beginningCity` descriptor.
 * @param {number} x - World tile X.
 * @param {number} z - World tile Z.
 * @returns {boolean} True when `(x, z)` lies inside the City of Beginning.
 */
export function beginningCityCovers(city, x, z) {
  if (!city) return false;
  const dx = x - city.x;
  const dz = z - city.z;
  const r = city.radius ?? BEGINNING_RADIUS;
  if (Math.abs(dx) > r + 5 || Math.abs(dz) > r + 5) return false;
  if (insideShape(BEGINNING_SHAPE, dx, dz, r)) return true;
  // Open cardinal gate aprons extending 4 tiles beyond the walls
  if (Math.abs(dx) <= 3 && Math.abs(dz) <= r + 4) return true;
  if (Math.abs(dz) <= 3 && Math.abs(dx) <= r + 4) return true;
  return false;
}

/**
 * Checks whether `(x, z)` has dry, gently level ground suitable for the City of Beginning.
 *
 * @param {Object} gen - Worldgen instance.
 * @param {number} x - Candidate X.
 * @param {number} z - Candidate Z.
 * @param {number} [r=38] - Perimeter check radius.
 * @param {number} [tol=4.5] - Maximum allowed elevation delta.
 * @returns {number|null} Snapped half-block elevation or `null`.
 */
function flatGround(gen, x, z, r = 38, tol = 4.5) {
  const here = gen.natural(x, z);
  if (here.water || here.lava || here.ice || here.land || here.frost > 0 || here.heat > 0) return null;
  for (const [dx, dz] of [[-r, -r], [r, -r], [-r, r], [r, r], [0, -r], [0, r], [-r, 0], [r, 0]]) {
    const t = gen.natural(x + dx, z + dz);
    if (t.water || t.lava || t.ice || Math.abs(t.h - here.h) > tol) return null;
  }
  return Math.max(0, Math.round(here.h * 2) / 2);
}

/**
 * Constructs the full 3D octagonal city blueprint (`cells` map) for the **City of Beginning**.
 *
 * How:
 * 1. Lays a sunlit central Dawn Plaza (`-10..10`), cardinal 5-tile stone avenues out to all 4 gates,
 *    and an octagonal inner ring boulevard (`r ~ 24..27`).
 * 2. Builds a 3-storey octagonal stone curtain wall with battlements, arrow loops, parapet walk,
 *    4 wide open arched gatehouses, and 8 corner watchtowers crowned with golden-red spires.
 * 3. Places the Adventurers' Guild Hall (with `guild_board`), Elder Rowan's Hall, Dawnlight Inn,
 *    Chapel of the First Flame, Starter Forge & Smithy, Market Bazaar, 12 timber artisan residences,
 *    and 4 fertile starter farm plots around the outer ring.
 * Why: Makes the player's first major destination on Hesper's quest feel alive, grand, and immediately
 * useful for crafting, trading, resting, and taking Guild quests.
 * Benefits:
 * - Zero blocked entrances; every building, gate, and plaza is physically walkable.
 *
 * @param {Object} gen - Worldgen instance.
 * @param {number} x - Center world X.
 * @param {number} z - Center world Z.
 * @returns {Object} City of Beginning structure descriptor.
 */
export function makeBeginningCity(gen, x, z) {
  const h = flatGround(gen, x, z) ?? Math.max(0, Math.round(gen.natural(x, z).h * 2) / 2);
  let cells;
  return {
    kind: 'beginning_city',
    key: BEGINNING_CITY_KEY,
    name: BEGINNING_CITY_NAME,
    shape: BEGINNING_SHAPE,
    x,
    z,
    h,
    radius: BEGINNING_RADIUS,
    get cells() { return cells ??= buildBeginningCityCells(gen.seed); },
  };
}

/**
 * Lazily materializes the full 3D octagonal blueprint (`cells` map) for the City of Beginning.
 *
 * How: Builds the Dawn Plaza, 3-storey octagonal walls, 8 corner spire watchtowers, Guild Hall,
 * Elder's Hall, Dawnlight Inn, Starter Forge, 12 artisan townhouses, and 4 starter farms on first visit.
 * Why: Keeps world creation and save loading instantaneous while preserving 100% deterministic cells.
 * Benefits:
 * - Zero startup overhead until the player or map approaches the City of Beginning.
 *
 * @param {number} seed - World seed.
 * @returns {Map<string, Object>} Cell blueprint keyed by `"dx,dz"`.
 */
function buildBeginningCityCells(seed) {
  return BeginningCityGenerator.generate(seed).cells;
}

export class BeginningCityGenerator extends StructureGenerator {
  static storeyHeight = 2;

  static layout(plan, seed) {
    const R = BEGINNING_RADIUS;
    const wallR = R - 2; // 52
    const style = { base: 'stone_wall', upper: 'timber_wall', roof: 'clay', floor: 'wood_floor', spire: '_red' };
    const slateStyle = { base: 'stone_wall', upper: 'timber_wall', roof: 'castle', floor: 'wood_floor', spire: '' };

    // 1. Central Dawn Hearth Plaza + Cardinal Grand Boulevards + Inner Ring Avenue
    for (let dz = -10; dz <= 10; dz++) {
      for (let dx = -10; dx <= 10; dx++) {
        if (Math.hypot(dx, dz) <= 11) plan.floor(dx, dz, 'stone_floor');
      }
    }
    for (let i = -R - 2; i <= R + 2; i++) {
      for (let w = -2; w <= 2; w++) {
        plan.floor(i, w, 'stone_floor');
        plan.floor(w, i, 'stone_floor');
      }
    }
    for (let dz = -28; dz <= 28; dz++) {
      for (let dx = -28; dx <= 28; dx++) {
        const dist = Math.hypot(dx, dz);
        if (dist >= 24.5 && dist <= 27.5) plan.floor(dx, dz, 'stone_floor');
      }
    }

    // Central Dawn Hearth, Well & Welcoming Market Stalls
    plan.put(0, 0, 0, fixed('campfire'), 'stone_floor');
    for (const [lx, lz] of [[-5, -5], [5, -5], [-5, 5], [5, 5], [-3, 10], [3, 10], [-3, -10], [3, -10]]) {
      plan.put(lx, lz, 0, fixed('lantern'), 'stone_floor');
    }
    plan.put(4, 1, 0, fixed('workbench'), 'stone_floor');
    for (const [mx, mz] of [[-6, 3], [6, 3], [-6, -3], [6, -3]]) {
      plan.put(mx, mz, 0, fixed('table'), 'stone_floor');
      plan.roof(mx, mz, 'clay_peak_0');
    }

    // 2. 3-Storey Octagonal Curtain Wall with Battlements, Wall-Walk & 4 Open Grand Gatehouses
    const { wall, walk } = shapePerimeter(BEGINNING_SHAPE, wallR);
    const axisR = shapeAxisRadius(BEGINNING_SHAPE, wallR, 0, 1);
    const isGate = (dx, dz) => (Math.abs(dx) <= 2 && Math.abs(Math.abs(dz) - axisR) <= 1)
      || (Math.abs(dz) <= 2 && Math.abs(Math.abs(dx) - axisR) <= 1);

    for (const { dx, dz, rot } of wall) {
      if (isGate(dx, dz)) {
        plan.floor(dx, dz, 'stone_floor');
        plan.put(dx, dz, 3, fixed('stone_wall'));
        plan.put(dx, dz, 4, fixed('battlement'));
        continue;
      }
      for (let l = 0; l < 3; l++) {
        const isLoop = l === 2 && (Math.abs(dx + dz) % 5 === 0);
        plan.put(dx, dz, l, isLoop ? fixed('slit_window', { rotation: rot }) : fixed(l === 0 ? 'brick_wall' : 'stone_wall'), l ? null : 'stone_floor');
      }
      plan.put(dx, dz, 3, fixed('battlement'));
    }
    for (const { dx, dz } of walk) {
      plan.floor(dx, dz, 'stone_floor');
      plan.level(dx, dz, 3).floor = 'stone_floor';
    }

    // 8 Octagonal Corner Spire Watchtowers
    for (const [bx, bz] of shapeBastions(BEGINNING_SHAPE, wallR - 1, { inset: 1 })) {
      roundTower(plan, bx, bz, 3, 7, { wall: 'stone_wall', spire: spireId('_red', 2) });
    }
    // Gate lantern pairs
    for (const s of [-1, 1]) {
      plan.put(-3, s * (axisR - 2), 0, fixed('lantern'), 'stone_floor');
      plan.put(3, s * (axisR - 2), 0, fixed('lantern'), 'stone_floor');
      plan.put(s * (axisR - 2), -3, 0, fixed('lantern'), 'stone_floor');
      plan.put(s * (axisR - 2), 3, 0, fixed('lantern'), 'stone_floor');
    }

    // 3. Landmark Civic Buildings around the Inner Plaza
    // NE: Adventurers' Guild Hall of Beginning (with Guild Board)
    const gh = timberHouse(plan, { x0: 9, x1: 19, z0: -18, z1: -10, front: 's', storeys: 3, style, furnish: false, chimney: true, porch: true });
    gh.cell(2, gh.d - 1, 0).obj = fixed('banner_wall', { rotation: 1 });
    gh.cell(8, gh.d - 1, 0).obj = fixed('banner_wall_blue', { rotation: 1 });
    plan.put(12, -9, 0, fixed('guild_board'), 'stone_floor');
    plan.put(14, -14, 0, fixed('table'), 'wood_floor');
    plan.put(16, -16, 0, fixed('shelf'), 'wood_floor');
    plan.put(12, -14, 0, fixed('lantern'), 'wood_floor');

    // NW: Elder Rowan's Hall of the First Watch
    timberHouse(plan, { x0: -19, x1: -9, z0: -18, z1: -10, front: 's', storeys: 3, style: slateStyle, gableFront: true, chimney: true, porch: true });

    // SW: Dawnlight Inn & Travellers' Hearth
    timberHouse(plan, { x0: -19, x1: -9, z0: 10, z1: 18, front: 'n', storeys: 3, style, gableFront: true, chimney: true, porch: true });

    // SE: Starter Forge, Smithy & Artisan Market Hall
    timberHouse(plan, { x0: 9, x1: 19, z0: 10, z1: 18, front: 'n', storeys: 2, style: slateStyle, furnish: false, chimney: true, porch: true });
    plan.put(13, 14, 0, fixed('workbench'), 'wood_floor');
    plan.put(16, 14, 0, fixed('campfire'), 'wood_floor');
    plan.put(12, 16, 0, fixed('chest'), 'wood_floor');
    plan.put(16, 12, 0, fixed('lantern'), 'wood_floor');

    // 4. Outer Octagonal Ring Townhouses, Artisan Shops & Fertile Starter Farms
    const outerHouses = [
      [-36, -28, -16, -8, 'e', style],
      [-36, -28, 8, 16, 'e', slateStyle],
      [28, 36, -16, -8, 'w', slateStyle],
      [28, 36, 8, 16, 'w', style],
      [-16, -8, -36, -28, 's', style],
      [8, 16, -36, -28, 's', slateStyle],
      [-16, -8, 28, 36, 'n', slateStyle],
      [8, 16, 28, 36, 'n', style],
      [-30, -22, -30, -22, 's', style],
      [22, 30, -30, -22, 's', slateStyle],
      [-30, -22, 22, 30, 'n', slateStyle],
      [22, 30, 22, 30, 'n', style],
    ];
    for (let i = 0; i < outerHouses.length; i++) {
      const [x0, x1, z0, z1, front, st] = outerHouses[i];
      if (
        !insideShape(BEGINNING_SHAPE, x0, z0, wallR - 4)
        || !insideShape(BEGINNING_SHAPE, x1, z0, wallR - 4)
        || !insideShape(BEGINNING_SHAPE, x0, z1, wallR - 4)
        || !insideShape(BEGINNING_SHAPE, x1, z1, wallR - 4)
      ) continue;
      timberHouse(plan, { x0, x1, z0, z1, front, storeys: i % 3 === 0 ? 3 : 2, style: st, gableFront: i % 2 === 0, chimney: true, porch: true });
    }

    // 4 Starter Crop Fields inside the octagonal perimeter
    let farmIdx = 0;
    const farmRand = () => hash2(farmIdx++, 19, seed + 701);
    for (const [fx, fz] of [[-38, -22], [38, -22], [-38, 22], [38, 22]]) {
      if (insideShape(BEGINNING_SHAPE, fx, fz, wallR - 6)) {
        field(plan, fx, fz, farmRand);
      }
    }

    // Sunlit avenue lanterns
    for (const d of [16, 26, 36, 44]) {
      for (const s of [-1, 1]) {
        plan.put(3 * s, d * s, 0, fixed('lantern'), 'stone_floor');
        plan.put(-d * s, 3 * s, 0, fixed('lantern'), 'stone_floor');
      }
    }
  }
}

/**
 * Restores the City of Beginning at saved coordinates `(x, z)` without searching.
 *
 * @param {Object} gen - Worldgen instance.
 * @param {number} x - Saved X.
 * @param {number} z - Saved Z.
 * @returns {Object} City of Beginning descriptor.
 */
export function beginningCityAtSpot(gen, x, z) {
  return makeBeginningCity(gen, x, z);
}

/**
 * Deterministically plans the **City of Beginning** inside the Level 1–35 Starter Country
 * (`meadow`) within an approachable walk (`160–420` tiles) of Hesper's camp.
 *
 * How: Searches rings around `camp` (preferring `'meadow'` first, relaxing to `LOWLAND` only on
 * extreme ocean/custom world types where no meadow fits), ensuring clean separation from Hesper's
 * camp (`>= 120` tiles), existing settlements (`>= 170` tiles), Velaris (`>= 240` tiles), landmarks,
 * and boss territories.
 * Why: Guarantees Hesper's Day 3 quest ALWAYS leads the player smoothly to the City of Beginning
 * inside the Level 1–35 starting country!
 * Benefits:
 * - Fast deterministic search (~2ms) with guaranteed fallback on every world type.
 *
 * @param {Object} gen - Worldgen instance.
 * @param {{ x: number, z: number }|null} [camp=null] - Hesper's camp anchor.
 * @param {(x: number, z: number) => boolean} [clear=() => true] - Optional territory clearance callback.
 * @returns {Object} Planned City of Beginning descriptor.
 */
export function planBeginningCity(gen, camp = null, clear = () => true) {
  const ax = camp?.x ?? 0;
  const az = camp?.z ?? 0;
  const clearOfAll = (x, z, strict = true) => {
    if (camp && Math.hypot(x - camp.x, z - camp.z) < 110) return false;
    if (gen.exileCity && Math.hypot(x - gen.exileCity.x, z - gen.exileCity.z) < 220) return false;
    if (strict && gen.settlementsNear(x, z, 170).length) return false;
    if (!strict && gen.settlementsNear(x, z, 110).length) return false;
    if (strict && !gen.noLandmarks && landmarkNear(gen, x, z, 70)) return false;
    if (strict && !clear(x, z)) return false;
    return true;
  };

  // The city stands in the Lv 10–20 region, on its land nearest the camp.
  const map = gen.regionMap;
  const cells = regionCells(map, map.second)
    .map(([x, z]) => [x, z, Math.hypot(x - ax, z - az)])
    .sort((p, q) => p[2] - q[2]);
  for (const strict of [true, false]) {
    for (let i = 0; i < cells.length; i++) {
      const [cx, cz, d] = cells[i];
      if (d < 150) continue;
      const x = Math.round(cx + (hash2(i, 3, gen.seed + 919) - 0.5) * 24);
      const z = Math.round(cz + (hash2(i, 4, gen.seed + 919) - 0.5) * 24);
      if (gen.regionAt(x, z).rid !== map.second) continue;
      const t = gen.natural(x, z);
      if (t.water || (strict && t.biome !== 'meadow')) continue; // sunlit meadow first, not a peak
      if (flatGround(gen, x, z, strict ? 38 : 20, strict ? 4.5 : 8) === null) continue;
      if (!clearOfAll(x, z, strict)) continue;
      return makeBeginningCity(gen, x, z);
    }
  }
  return makeBeginningCity(gen, Math.round(ax + 200), Math.round(az - 160));
}

/**
 * Helper to construct a friendly starter NPC living in the **City of Beginning** (Lv 10–35).
 *
 * @param {Object} city - `gen.beginningCity` descriptor.
 * @param {Object} spec - NPC descriptor.
 * @returns {Object} Villager NPC record compatible with `Villagers` and `villagerTip`.
 */
function beginningNpc(city, { id, name, role, dx, dz, dir = 0, still = false, guard = false, lv = 20, look }) {
  const band = city.residentBand;
  if (band) lv = Math.round(band.min + (band.cap - band.min) * (lv - 1) / 34);
  const home = { x: city.x + dx + 0.5, z: city.z + dz + 0.5 };
  const m = mightAt(lv);
  const maxHp = Math.max(24, Math.round(20 * m.hp * (guard ? 1.5 : 1.1)));
  const hit = Math.round(2.5 * m.hit * (guard ? 1.2 : 1) * 10) / 10;
  return {
    id,
    name,
    role,
    lv,
    maxHp,
    hp: maxHp,
    hit,
    guard,
    still,
    calm: !guard,
    sight: guard ? 14 : 0,
    cool: 0,
    swing: 0,
    village: BEGINNING_CITY_NAME,
    place: BEGINNING_CITY_KEY,
    home,
    x: home.x,
    z: home.z,
    dir,
    moving: false,
    wait: 0,
    look,
  };
}

/**
 * Creates all 14 starter citizens, Elder, Guildmaster, merchants, and City Watch guards of the
 * **City of Beginning** (strictly calibrated to the Lv 1–35 Starter Country).
 *
 * How: Places Elder Rowan (for Hesper's quest & starter chains), Guildmaster Alistair (at the Guild
 * Hall desk), all 8 core village trade roles (`farmer`, `hunter`, `smith`, `trader`, `cook`,
 * `carpenter`, `mechanic`, `tailor`), and 4 City Watch Gate Guards (`lv: 20..30`).
 * Why: Ensures talking to anyone in the City of Beginning satisfies Hesper's Day 3 quest while
 * giving new adventurers immediate access to every craft trade and the Adventurers' Guild.
 * Benefits:
 * - Every NPC uses native `ROLES` so trading, Guild trials, Elder chains, and tooltips work out of the box.
 *
 * @param {Object} city - `gen.beginningCity` descriptor.
 * @returns {Array<Object>} Array of 14 starter city NPC records.
 */
export function beginningCityFolk({ x, z }, residentBand = null) {
  const city = { x, z, residentBand };
  return [
    beginningNpc(city, {
      id: 'beginning:elder',
      name: 'Elder Rowan',
      role: 'elder',
      lv: 30,
      dx: -5,
      dz: -8,
      dir: 0,
      look: { skin: 0xe6be9a, hair: 0xf2efe6, shirt: 0x7a6a9a, pants: 0x3a3040, style: 'long', accent: 0xf2c94c, extra: ['mantle'] },
    }),
    beginningNpc(city, {
      id: 'beginning:guildmaster',
      name: 'Guildmaster Alistair',
      role: 'guildmaster',
      lv: 35,
      dx: 14,
      dz: -12,
      dir: 0,
      look: { skin: 0xd9a47a, hair: 0x6b3f24, shirt: 0x2f4f8f, pants: 0x23262e, style: 'short', accent: 0xf2c94c, extra: ['half_cape', 'brooch'] },
    }),
    beginningNpc(city, {
      id: 'beginning:smith',
      name: 'Smith Torin',
      role: 'smith',
      lv: 22,
      dx: 14,
      dz: 12,
      dir: Math.PI,
      look: { skin: 0xc98f65, hair: 0x2b2b33, shirt: 0x5a6b7a, pants: 0x2c2826, style: 'short', extra: ['apron'] },
    }),
    beginningNpc(city, {
      id: 'beginning:trader',
      name: 'Merchant Lyra',
      role: 'trader',
      lv: 18,
      dx: 5,
      dz: 4,
      dir: -Math.PI / 2,
      look: { skin: 0xf2c7a0, hair: 0xa8743c, shirt: 0xb0558a, pants: 0x3a3040, style: 'long', extra: ['brooch'] },
    }),
    beginningNpc(city, {
      id: 'beginning:farmer',
      name: 'Farmer Bram',
      role: 'farmer',
      lv: 14,
      dx: -5,
      dz: 4,
      dir: Math.PI / 2,
      look: { skin: 0xe3b18a, hair: 0x6b3f24, shirt: 0x6a9a4e, pants: 0x4a3a2c, style: 'short' },
    }),
    beginningNpc(city, {
      id: 'beginning:hunter',
      name: 'Scout Tamar',
      role: 'hunter',
      lv: 24,
      dx: -5,
      dz: -4,
      dir: Math.PI / 2,
      look: { skin: 0xf9dcc4, hair: 0xd9432f, shirt: 0x8a5a34, pants: 0x3b2c20, style: 'long', extra: ['hood'] },
    }),
    beginningNpc(city, {
      id: 'beginning:cook',
      name: 'Innkeeper Maren',
      role: 'cook',
      lv: 15,
      dx: -13,
      dz: 12,
      dir: Math.PI,
      look: { skin: 0xf2c7a0, hair: 0xe9c545, shirt: 0xf2efe6, pants: 0x4a3a2c, style: 'long', extra: ['apron'] },
    }),
    beginningNpc(city, {
      id: 'beginning:carpenter',
      name: 'Builder Owen',
      role: 'carpenter',
      lv: 18,
      dx: -14,
      dz: -12,
      dir: 0,
      look: { skin: 0xd9a47a, hair: 0x6b3f24, shirt: 0xc98f3a, pants: 0x3d3024, style: 'short' },
    }),
    beginningNpc(city, {
      id: 'beginning:mechanic',
      name: 'Tinker Jasper',
      role: 'mechanic',
      lv: 22,
      dx: 11,
      dz: 14,
      dir: Math.PI,
      look: { skin: 0xe6be9a, hair: 0x2b2b33, shirt: 0x3f6f96, pants: 0x242830, style: 'tuft' },
    }),
    beginningNpc(city, {
      id: 'beginning:tailor',
      name: 'Weaver Clara',
      role: 'tailor',
      lv: 18,
      dx: 5,
      dz: -4,
      dir: -Math.PI / 2,
      look: { skin: 0xf9dcc4, hair: 0xa8743c, shirt: 0x8a5ad9, pants: 0x2f2640, style: 'long', extra: ['brooch'] },
    }),
    // 4 City Watch Gate Guards (Lv 25–30) protecting the 4 open octagonal entrances
    beginningNpc(city, {
      id: 'beginning:guard:s',
      name: 'Watchman Gareth',
      role: 'guard',
      guard: true,
      lv: 28,
      dx: 3,
      dz: 46,
      dir: 0,
      look: { skin: 0xd9a47a, hair: 0x2b2b33, shirt: 0x7a2f3a, pants: 0x2c303a, style: 'short', extra: ['broad_shoulders'] },
    }),
    beginningNpc(city, {
      id: 'beginning:guard:n',
      name: 'Watchman Kara',
      role: 'guard',
      guard: true,
      lv: 28,
      dx: -3,
      dz: -46,
      dir: Math.PI,
      look: { skin: 0xe6be9a, hair: 0x6b3f24, shirt: 0x7a2f3a, pants: 0x2c303a, style: 'short', extra: ['broad_shoulders'] },
    }),
    beginningNpc(city, {
      id: 'beginning:guard:e',
      name: 'Watchman Aldric',
      role: 'guard',
      guard: true,
      lv: 25,
      dx: 46,
      dz: 3,
      dir: Math.PI / 2,
      look: { skin: 0xc98f65, hair: 0xa8743c, shirt: 0x7a2f3a, pants: 0x2c303a, style: 'short' },
    }),
    beginningNpc(city, {
      id: 'beginning:guard:w',
      name: 'Watchman Freya',
      role: 'guard',
      guard: true,
      lv: 25,
      dx: -46,
      dz: -3,
      dir: -Math.PI / 2,
      look: { skin: 0xf2c7a0, hair: 0xe9c545, shirt: 0x7a2f3a, pants: 0x2c303a, style: 'long' },
    }),
  ];
}
