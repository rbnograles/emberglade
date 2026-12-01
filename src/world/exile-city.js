/**
 * The **Great Exile Pardon City of Velaris** — a grand multi-storey fantasy castle-city and
 * strict **Neutral Sanctuary Zone (no fighting permitted)** generated once per world.
 *
 * How: Uses `Plan` and `roundTower` from `world/structures.js` plus `spireId` from
 * `world/castle-roofs.js` to construct a majestic 33×33 fantasy citadel featuring:
 * - 3-storey stone curtain walls with arrow loops, battlements, and 4 open lantern-lit gatehouses.
 * - 4 towering 6-storey corner round towers crowned with fantasy teal spires (`spireId(3, '_teal')`).
 * - A central 4-storey **Grand Pardon Keep** flanked by twin 7-storey fantasy turret spires,
 *   eternal braziers, glowing lamps, and the Exile Ransom Ledger dais.
 * - Courtyard gardens, cobblestone grand avenues, and peaceful Neutral Zone NPCs (`exileCityFolk`):
 *   **High Arbiter Morvain** (Exile Pardon Broker), a **Neutral Exile Quartermaster** (who trades
 *   even under Level 6–8 Trade Embargoes), and **4 Sanctuary Gate Wardens**.
 * Why: The player must physically travel across the world (on foot, mount, boat, or air vehicle)
 * to enter Velaris's Neutral Sanctuary and pay the Exile Ransom to auto-clear Bounty Levels 1–8.
 * Benefits:
 * - Unmistakable fantasy castle silhouette visible from afar and from the sky.
 * - Strict Neutral Sanctuary Peace Ward (`SANCTUARY_WARD_RADIUS = 19`) prevents all combat inside.
 * - Zero disruption to existing spawn `(0, 0)` terrain or settlement tests.
 *
 * @module world/exile-city
 */
import { hash2 } from '../core/noise.js';
import { landmarkNear, LOWLAND } from './camp.js';
import { Plan, roundTower } from './structures.js';
import { spireId } from './castle-roofs.js';

export const EXILE_CITY_NAME = 'Great Exile Pardon City of Velaris';
export const EXILE_CITY_SHORT = 'City of Velaris';
export const EXILE_RADIUS = 18; // 37×37 grand fantasy castle-city footprint (encloses ±15 walls + r=3 corner towers!)
export const SANCTUARY_WARD_RADIUS = 21; // neutral no-fighting sanctuary perimeter
export const EXILE_BROKER_ID = 'exile:morvain';
export const EXILE_MERCHANT_ID = 'exile:quartermaster';
export const EXILE_BROKER_SPOT = [0, -3]; // inside the Grand Pardon Keep hall

const fixed = (t, extra = {}) => ({ t, placed: true, fixed: true, ...extra });

/**
 * Checks whether `(x, z)` has dry, flat ground across `r` tiles suitable for Velaris's castle-city.
 *
 * @param {Object} gen - Worldgen instance.
 * @param {number} x - Candidate center X.
 * @param {number} z - Candidate center Z.
 * @param {number} [r=EXILE_RADIUS + 2] - Sample radius.
 * @returns {number|null} Snapped elevation, or `null` if unsuitable.
 */
function flatGround(gen, x, z, r = EXILE_RADIUS + 2) {
  const here = gen.natural(x, z);
  if (here.water || here.lava || here.ice || here.land || here.frost > 0 || here.heat > 0) return null;
  for (const [dx, dz] of [[-r, -r], [r, -r], [-r, r], [r, r], [0, -r], [0, r], [-r, 0], [r, 0]]) {
    const t = gen.natural(x + dx, z + dz);
    if (t.water || t.lava || t.ice || t.land || Math.abs(t.h - here.h) > 2) return null;
  }
  return Math.max(0, Math.round(here.h * 2) / 2);
}

/**
 * Constructs the full multi-storey fantasy castle-city blueprint (`cells` map) for the Great Exile
 * Pardon City of Velaris centered at `(x, z)`.
 *
 * How: Uses `Plan` + `roundTower` to raise outer crenellated curtain walls (`ring = 15`, 3 storeys),
 * 4 corner fantasy spire towers (`spireId(3, '_teal')`), 4 grand open gatehouses on N/S/E/W, a
 * central 4-storey Grand Pardon Keep with twin 7-storey teal turret spires (`spireId(2, '_teal')`),
 * eternal braziers, lanterns, blossom garden accents, and the Pardon Ledger dais.
 * Why: Gives Velaris the awe-inspiring presence of an iconic fantasy sanctuary castle-city.
 * Benefits:
 * - Uses 100% native Emberglade multi-storey castle blocks, spires, windows, and battlements.
 * - Four wide open gate avenues guarantee smooth entry on foot, mount, or landing air vehicle.
 *
 * @param {Object} gen - Worldgen instance.
 * @param {number} x - Center world X.
 * @param {number} z - Center world Z.
 * @returns {Object} Velaris castle-city descriptor.
 */
export function makeExileCity(gen, x, z) {
  const h = flatGround(gen, x, z) ?? Math.max(0, Math.round(gen.natural(x, z).h * 2) / 2);
  const plan = new Plan();
  const R = 15; // outer curtain wall ring (31×31 walls inside 33×33 plaza)

  // 1. Grand paved sanctuary courtyard floor + 4 stone gatehouse approaches
  for (let dz = -R; dz <= R; dz++) {
    for (let dx = -R; dx <= R; dx++) {
      plan.floor(dx, dz, 'stone_floor');
    }
  }
  for (let i = R + 1; i <= EXILE_RADIUS; i++) {
    for (let w = -2; w <= 2; w++) {
      plan.floor(w, i, 'stone_floor');
      plan.floor(w, -i, 'stone_floor');
      plan.floor(i, w, 'stone_floor');
      plan.floor(-i, w, 'stone_floor');
    }
  }

  // 2. 3-Storey Fantasy Castle Curtain Walls with arrow loops, wall-walk & battlements (4 wide open gates!)
  const wallH = 3;
  for (let i = -R; i <= R; i++) {
    const isGate = Math.abs(i) <= 2;
    for (const [dx, dz, rot] of [[i, -R, 2], [i, R, 0], [-R, i, 3], [R, i, 1]]) {
      if (isGate) {
        // Grand archway lintel at storey 2 & battlements on top, completely open below for entry!
        plan.put(dx, dz, 2, fixed('stone_wall'));
        plan.put(dx, dz, wallH, fixed('battlement'));
        continue;
      }
      for (let l = 0; l < wallH; l++) {
        const isLoop = l === wallH - 1 && Math.abs(i) % 4 === 0;
        plan.put(dx, dz, l, isLoop ? fixed('slit_window', { rotation: rot }) : fixed(l === 0 ? 'brick_wall' : 'stone_wall'), l ? null : 'stone_floor');
      }
      plan.put(dx, dz, wallH, fixed('battlement'));
    }
    if (Math.abs(i) < R) {
      plan.level(i, 1 - R, wallH).floor = 'stone_floor';
      plan.level(i, R - 1, wallH).floor = 'stone_floor';
      plan.level(1 - R, i, wallH).floor = 'stone_floor';
      plan.level(R - 1, i, wallH).floor = 'stone_floor';
    }
  }

  // 3. Four 6-Storey Corner Fantasy Towers crowned with gleaming Teal Castle Spires!
  const cornerSpire = spireId('_teal', 3);
  for (const [tx, tz] of [[-R, -R], [R, -R], [-R, R], [R, R]]) {
    roundTower(plan, tx, tz, 3, 6, { wall: 'stone_wall', spire: cornerSpire });
  }

  // 4. Gatehouse Lantern Beacons flanking all four grand sanctuary entrances
  for (const [dx, dz] of [
    [-3, R - 1], [3, R - 1], [-3, -R + 1], [3, -R + 1],
    [R - 1, -3], [R - 1, 3], [-R + 1, -3], [-R + 1, 3],
    [-3, R + 1], [3, R + 1], [-3, -R - 1], [3, -R - 1],
  ]) {
    plan.put(dx, dz, 0, fixed('lantern'), 'stone_floor');
  }

  // 5. Central Grand Pardon Keep (Fantasy Cathedral / Hall of Mercy, 4 storeys + twin 7-storey spires!)
  const keepX0 = -4, keepX1 = 4, keepZ0 = -7, keepZ1 = 0;
  for (let l = 0; l <= 3; l++) {
    for (let kz = keepZ0; kz <= keepZ1; kz++) {
      for (let kx = keepX0; kx <= keepX1; kx++) {
        const onEdge = kx === keepX0 || kx === keepX1 || kz === keepZ0 || kz === keepZ1;
        const isDoorway = kz === keepZ1 && Math.abs(kx) <= 1 && l <= 1;
        if (!onEdge) {
          plan.put(kx, kz, l, null, l === 0 ? 'wood_floor' : l === 3 ? 'stone_floor' : null);
          continue;
        }
        if (isDoorway) continue; // Grand open cathedral entrance facing South Gate!
        const isWin = (l === 1 || l === 2) && (kx === 0 || kz === -4 || Math.abs(kx) === 2);
        const rot = kz === keepZ0 ? 2 : kz === keepZ1 ? 0 : kx === keepX0 ? 3 : 1;
        plan.put(kx, kz, l, isWin ? fixed('window', { rotation: rot }) : fixed(l === 0 ? 'brick_wall' : 'stone_wall'), l ? null : 'stone_floor');
      }
    }
  }
  // Crown the Grand Pardon Keep with battlements and a central soaring fantasy teal spire
  for (let kz = keepZ0; kz <= keepZ1; kz++) {
    for (let kx = keepX0; kx <= keepX1; kx++) {
      const onEdge = kx === keepX0 || kx === keepX1 || kz === keepZ0 || kz === keepZ1;
      plan.level(kx, kz, 4).floor = 'stone_floor';
      if (onEdge) plan.put(kx, kz, 4, fixed('battlement'), 'stone_floor');
    }
  }
  plan.level(0, -4, 4).roof = spireId('_teal', 3);
  // Twin soaring 7-storey Fantasy Spire Turrets flanking the Grand Pardon Keep!
  const keepSpire = spireId('_teal', 2);
  roundTower(plan, -5, -7, 2, 7, { wall: 'stone_wall', spire: keepSpire });
  roundTower(plan, 5, -7, 2, 7, { wall: 'stone_wall', spire: keepSpire });

  // Inside the Hall of Mercy: Exile Ransom Ledger Desk, lamps, braziers & Arbiter seats
  plan.put(0, -2, 0, fixed('table'), 'wood_floor');
  plan.put(-2, -2, 0, fixed('lamp'), 'wood_floor');
  plan.put(2, -2, 0, fixed('lamp'), 'wood_floor');
  plan.put(-2, -5, 0, fixed('chair', { rotation: 1 }), 'wood_floor');
  plan.put(2, -5, 0, fixed('chair', { rotation: 3 }), 'wood_floor');
  plan.put(-3, 2, 0, fixed('campfire'), 'stone_floor'); // Twin eternal Sanctuary flames outside Keep door
  plan.put(3, 2, 0, fixed('campfire'), 'stone_floor');

  // 6. Courtyard Fantasy Gardens & Neutral Exile Quartermaster Pavilion
  for (const [gx, gz] of [
    [-8, 5], [-9, 5], [-8, 6], [-9, 6],
    [8, 5], [9, 5], [8, 6], [9, 6],
    [-8, -5], [-9, -5], [8, -5], [9, -5],
  ]) {
    plan.put(gx, gz, 0, fixed('flower'), 'stone_floor');
  }
  // Neutral Quartermaster stall on the east plaza
  plan.put(7, 2, 0, fixed('table'), 'stone_floor');
  plan.put(8, 2, 0, fixed('lantern'), 'stone_floor');
  plan.put(-7, 2, 0, fixed('table'), 'stone_floor');
  plan.put(-8, 2, 0, fixed('lantern'), 'stone_floor');

  return {
    kind: 'exile_city',
    key: 'exile:velaris',
    name: EXILE_CITY_NAME,
    shortName: EXILE_CITY_SHORT,
    x,
    z,
    h,
    radius: EXILE_RADIUS,
    cells: plan.cells,
    broker: { x: x + EXILE_BROKER_SPOT[0] + 0.5, z: z + EXILE_BROKER_SPOT[1] + 0.5 },
    merchant: { x: x + 7.5, z: z + 3.5 },
  };
}

/**
 * Restores the Great Exile Pardon City of Velaris at saved coordinates `(x, z)` without searching.
 *
 * @param {Object} gen - Worldgen instance.
 * @param {number} x - Saved X.
 * @param {number} z - Saved Z.
 * @returns {Object} Velaris structure descriptor.
 */
export function exileCityAtSpot(gen, x, z) {
  return makeExileCity(gen, x, z);
}

/**
 * Deterministically plans the location of the Great Exile Pardon City of Velaris from the world
 * seed on dry, flat lowland clear of spawn `(0, 0)`, settlements, landmarks, and Hesper's camp.
 *
 * @param {Object} gen - Worldgen instance.
 * @param {{ x: number, z: number }} [anchor={ x: 0, z: 0 }] - Reference spawn point.
 * @returns {Object} Planned Velaris castle-city descriptor.
 */
export function planExileCity(gen, anchor = { x: 0, z: 0 }) {
  const ax = anchor?.x ?? 0, az = anchor?.z ?? 0;
  const clearOfAll = (x, z) => {
    if (Math.hypot(x, z) < 130) return false;
    if (gen.camp && Math.hypot(x - gen.camp.x, z - gen.camp.z) < 70) return false;
    if (gen.settlementsNear(x, z, 84).length) return false;
    if (!gen.noLandmarks && landmarkNear(gen, x, z, 42)) return false;
    return true;
  };

  for (const [minR, maxR, requireLowland] of [[170, 380, true], [360, 720, true], [170, 950, false]]) {
    for (let i = 0; i < 64; i++) {
      const ang = hash2(i, 1, gen.seed + 985) * Math.PI * 2;
      const dist = minR + hash2(i, 2, gen.seed + 985) * (maxR - minR);
      const x = Math.round(ax + Math.cos(ang) * dist);
      const z = Math.round(az + Math.sin(ang) * dist);
      const t = gen.natural(x, z);
      if (requireLowland && !LOWLAND.has(t.biome)) continue;
      if (flatGround(gen, x, z) === null) continue;
      if (!clearOfAll(x, z)) continue;
      return makeExileCity(gen, x, z);
    }
  }
  return makeExileCity(gen, Math.round(ax + 240), Math.round(az + 200));
}

/**
 * Checks whether world coordinates `(x, z)` lie inside the **Neutral Sanctuary Zone** of the
 * Great Exile Pardon City of Velaris (where all combat is strictly forbidden).
 *
 * @param {Object|null} city - `gen.exileCity` descriptor.
 * @param {number} x - World X.
 * @param {number} z - World Z.
 * @returns {boolean} True when `(x, z)` is inside Velaris's Neutral Zone.
 */
export function inExileSanctuary(city, x, z) {
  return !!city && Math.hypot(x - city.x, z - city.z) <= SANCTUARY_WARD_RADIUS;
}

/**
 * Creates High Arbiter Morvain (Exile Pardon Broker).
 *
 * @param {Object} city - `gen.exileCity` descriptor.
 * @returns {Object} Villager NPC record.
 */
export function exileBrokerOf(city) {
  const home = { x: city.broker.x, z: city.broker.z };
  return {
    id: EXILE_BROKER_ID,
    name: 'High Arbiter Morvain',
    role: 'exile_broker',
    guard: false,
    still: true,
    calm: true,
    sight: 0,
    cool: 0,
    swing: 0,
    hp: 999,
    village: EXILE_CITY_NAME,
    place: 'exile:velaris',
    home,
    x: home.x,
    z: home.z,
    dir: 0,
    moving: false,
    wait: 0,
    look: {
      skin: 0xd9a47a,
      hair: 0xf2efe6,
      shirt: 0x26485e,
      pants: 0x1b2633,
      style: 'long',
      accent: 0xf2c94c,
      extra: ['hood', 'mantle', 'brooch', 'crown_trim'],
      height: 'tall',
    },
  };
}

/**
 * Creates all peaceful Neutral Zone citizens & guardians of the Great Exile Pardon City of Velaris:
 * - **High Arbiter Morvain** (Exile Pardon Broker inside the Grand Pardon Keep)
 * - **Quartermaster Cassia** (Neutral Exile Merchant who trades even during Level 6–8 Trade Embargoes!)
 * - **4 Sanctuary Gate Wardens** (peaceful `calm: true` gilded sentinels watching the four castle gates)
 *
 * How: Instantiates each neutral NPC with `calm: true` and `place: 'exile:velaris'` so none can
 * be harmed and all respect Velaris's Neutral Peace.
 * Why: Populates Velaris so it feels like a living, majestic fantasy neutral castle-city.
 * Benefits:
 * - Gives outlawed players under a Level 6–8 Trade Embargo a neutral haven to restock supplies.
 *
 * @param {Object} city - `gen.exileCity` descriptor.
 * @returns {Array<Object>} Array of Velaris neutral NPC records.
 */
export function exileCityFolk(city) {
  const folk = [exileBrokerOf(city)];
  const mh = { x: city.merchant.x, z: city.merchant.z };
  folk.push({
    id: EXILE_MERCHANT_ID,
    name: 'Quartermaster Cassia',
    role: 'exile_merchant',
    guard: false,
    still: true,
    calm: true,
    sight: 0,
    cool: 0,
    swing: 0,
    hp: 999,
    village: EXILE_CITY_NAME,
    place: 'exile:velaris',
    home: mh,
    x: mh.x,
    z: mh.z,
    dir: Math.PI,
    moving: false,
    wait: 0,
    look: {
      skin: 0xf2c7a0,
      hair: 0x2b2b33,
      shirt: 0x1e5c6b,
      pants: 0x2a2433,
      style: 'long',
      accent: 0x5ce1e6,
      extra: ['half_cape', 'brooch'],
    },
  });

  const gatePosts = [
    ['Warden Thalor', -3, 13, 0],
    ['Warden Lyris', 3, 13, 0],
    ['Warden Orin', -3, -13, Math.PI],
    ['Warden Sera', 3, -13, Math.PI],
  ];
  gatePosts.forEach(([name, dx, dz, dir], i) => {
    const home = { x: city.x + dx + 0.5, z: city.z + dz + 0.5 };
    folk.push({
      id: `exile:warden:${i}`,
      name,
      role: 'exile_warden',
      guard: false,
      still: true,
      calm: true,
      sight: 0,
      cool: 0,
      swing: 0,
      hp: 999,
      village: EXILE_CITY_NAME,
      place: 'exile:velaris',
      home,
      x: home.x,
      z: home.z,
      dir,
      moving: false,
      wait: 0,
      look: {
        skin: 0xd9a47a,
        hair: 0xf2efe6,
        shirt: 0x2a566e,
        pants: 0x232d3b,
        style: 'short',
        accent: 0xf2c94c,
        extra: ['broad_shoulders', 'half_cape', 'crown_trim'],
        height: 'tall',
      },
    });
  });

  return folk;
}
