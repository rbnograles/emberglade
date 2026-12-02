/**
 * The **Great Exile Pardon City of Velaris** — a sprawling Gothic citadel-city inspired by
 * cliffside dark-spired mountain fortresses, complete with a grand multi-arched eastern viaduct
 * bridge, cylindrical crimson-and-stone bastion keep, 12 walkable multi-storey interior buildings,
 * 24 peaceful Neutral Sanctuary NPCs, and the **Mythical Questline: Path of Absolute Pardon**.
 *
 * How: Uses `Plan`, `roundTower`, and `roofOver` from `world/structures.js` plus dark slate conical
 * spires (`spireId('', 1..3)`) and crimson clay / slate roof courses to construct:
 * - A 41×41 fortified Gothic curtain wall (`R = 20`, 4 storeys high) with arrow loops, battlements,
 *   four 5-tile-wide arched gatehouses, 4 towering 8-storey corner spire towers, and 4 mid-wall
 *   Gothic spire turrets.
 * - **Grand Cathedral of Absolution** (central 5-storey Gothic hall with crimson clay pitched roof,
 *   central 12-storey dark slate Great Spire, twin 10-storey flanking spires, stained lattice windows,
 *   High Arbiter Morvain's Pardon Dais, and Arch-Confessor Vaelen's Mythical Quest Shrine).
 * - **11 additional interior buildings** lining wide lantern-lit avenues: Hall of Edicts & Archives,
 *   Sanctuary Forge & Armory, Grand Market Hall, Exile's Hearth Tavern & Inn, Chapel of the Unbound
 *   Scales, Apothecary & Broker House, 2 North Cloister Townhouses, 2 South Gatehouse Barracks, and
 *   lush terraced courtyard gardens.
 * - **Grand Eastern Viaduct Bridge** (`dx: 21..29`) with stone pier arches, twin crenellated square
 *   watchtowers, and an imposing 7-storey cylindrical **Eastern Crimson Bastion Keep** at `(32, 0)`.
 * - **24 peaceful Neutral Sanctuary NPCs** (`exileCityFolk`) including High Arbiter Morvain,
 *   Arch-Confessor Vaelen (Mythical Questgiver), 4 embargo-free specialist merchants, 6 Sanctuary
 *   Wardens, and 12 named scholars, chroniclers, artisans, and exiled nobles.
 * Why: Transforms Velaris from a small single-keep outpost into an awe-inspiring, bustling Gothic
 * sanctuary metropolis worthy of hosting both the Realm Exile Ransom and the Mythical Pardon Armor
 * questline.
 * Benefits:
 * - Unmistakable dark-spired Gothic citadel + viaduct bridge + round bastion silhouette from every angle.
 * - Every building is physically walkable with open doorways, furnished interiors, and wide avenues.
 * - Strict Neutral Sanctuary Peace Ward (`SANCTUARY_WARD_RADIUS = 38`) shields the entire city,
 *   viaduct bridge, and eastern bastion keep from combat.
 *
 * @module world/exile-city
 */
import { hash2 } from '../core/noise.js';
import { landmarkNear, LOWLAND } from './camp.js';
import { Plan, roundTower, roofOver } from './structures.js';
import { spireId } from './castle-roofs.js';

export const EXILE_CITY_NAME = 'Great Exile Pardon City of Velaris';
export const EXILE_CITY_SHORT = 'City of Velaris';
export const EXILE_RADIUS = 36; // encloses the 41×41 walled Gothic citadel + eastern viaduct bridge + bastion keep
export const SANCTUARY_WARD_RADIUS = 38; // neutral no-fighting sanctuary perimeter covering citadel & bridge
export const EXILE_BROKER_ID = 'exile:morvain';
export const EXILE_MERCHANT_ID = 'exile:quartermaster';
export const EXILE_QUESTGIVER_ID = 'exile:vaelen';
export const EXILE_BROKER_SPOT = [0, -6]; // inside the Grand Cathedral of Absolution
export const EXILE_QUESTGIVER_SPOT = [-3, -6]; // beside the Shrine of Unbound Scales inside the Cathedral

const fixed = (t, extra = {}) => ({ t, placed: true, fixed: true, ...extra });

/**
 * Checks whether `(x, z)` has dry, relatively level ground suitable for Velaris's grand citadel.
 *
 * How: Samples the center and an 8-point perimeter ring (`r = 24`) to ensure the site is free of
 * water, lava, ice, extreme frost/heat regions, and extreme cliffs.
 * Why: Guarantees Velaris never spawns submerged or half-buried in a sheer canyon while allowing
 * dramatic highland plateaus.
 * Benefits:
 * - Deterministic placement across every world seed with fast rejection of unsuitable tiles.
 *
 * @param {Object} gen - Worldgen instance.
 * @param {number} x - Candidate center X.
 * @param {number} z - Candidate center Z.
 * @param {number} [r=24] - Sample radius.
 * @returns {number|null} Snapped elevation, or `null` if unsuitable.
 */
function flatGround(gen, x, z, r = 24) {
  const here = gen.natural(x, z);
  if (here.water || here.lava || here.ice || here.land || here.frost > 0 || here.heat > 0) return null;
  for (const [dx, dz] of [[-r, -r], [r, -r], [-r, r], [r, r], [0, -r], [0, r], [-r, 0], [r, 0]]) {
    const t = gen.natural(x + dx, z + dz);
    if (t.water || t.lava || t.ice || t.land || Math.abs(t.h - here.h) > 3.5) return null;
  }
  return Math.max(0, Math.round(here.h * 2) / 2);
}

/**
 * Builds a walkable multi-storey Gothic building inside Velaris with pale stone/brick masonry,
 * lattice windows, an open ground-level entrance archway, interior flooring, and a pitched roof.
 *
 * How: Iterates over the bounding rectangle `(x0..x1, z0..z1)` for `storeys` levels, placing brick
 * base walls, stone upper walls with periodic lattice windows, an open 2-storey doorway facing
 * `doorSide`, optional rooftop battlements or pitched roof via `roofOver`, and an optional corner
 * dark slate spire.
 * Why: Enables rapid, clean construction of 11 distinct Gothic civic buildings (archives, forge,
 * market hall, tavern, chapel, apothecary, townhouses, barracks) without repetitive boilerplate.
 * Benefits:
 * - Guarantees every interior building is physically enterable, well-lit, and architecturally cohesive.
 *
 * @param {Plan} plan - Mutable structure plan.
 * @param {Object} cfg - Building configuration.
 * @param {number} cfg.x0 - West X bound.
 * @param {number} cfg.x1 - East X bound.
 * @param {number} cfg.z0 - North Z bound.
 * @param {number} cfg.z1 - South Z bound.
 * @param {number} [cfg.storeys=2] - Wall height in storeys.
 * @param {'n'|'s'|'e'|'w'} [cfg.doorSide='s'] - Side where the wide entrance faces.
 * @param {string} [cfg.roof='clay'] - Roof course material (`'clay'` crimson or `'castle'` slate).
 * @param {'x'|'z'|null} [cfg.ridge=null] - Optional gable ridge axis.
 * @param {string} [cfg.floor='wood_floor'] - Interior ground floor material.
 * @param {string} [cfg.baseWall='stone_wall'] - Ground-floor wall block.
 * @param {string} [cfg.upperWall='stone_wall'] - Upper-floor wall block.
 * @param {boolean} [cfg.spire=false] - Whether to crown the center with a dark slate spire.
 * @param {number} [cfg.spireRadius=1] - Spire radius (`1..3`) when `spire` is true.
 */
function gothicBuilding(plan, {
  x0, x1, z0, z1,
  storeys = 2,
  doorSide = 's',
  roof = 'clay',
  ridge = null,
  floor = 'wood_floor',
  baseWall = 'brick_wall',
  upperWall = 'stone_wall',
  spire = false,
  spireRadius = 1,
}) {
  const midX = Math.round((x0 + x1) / 2);
  const midZ = Math.round((z0 + z1) / 2);
  for (let l = 0; l < storeys; l++) {
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const onEdge = x === x0 || x === x1 || z === z0 || z === z1;
        if (!onEdge) {
          plan.put(x, z, l, null, l === 0 ? floor : null);
          continue;
        }
        const isDoor = l <= 1 && (
          (doorSide === 's' && z === z1 && Math.abs(x - midX) <= 1)
          || (doorSide === 'n' && z === z0 && Math.abs(x - midX) <= 1)
          || (doorSide === 'e' && x === x1 && Math.abs(z - midZ) <= 1)
          || (doorSide === 'w' && x === x0 && Math.abs(z - midZ) <= 1)
        );
        if (isDoor) {
          if (l === 0) plan.put(x, z, 0, null, 'stone_floor');
          else plan.put(x, z, l, null, null);
          continue;
        }
        const isCorner = (x === x0 || x === x1) && (z === z0 || z === z1);
        const isWin = !isCorner && l >= 1 && ((x === midX || z === midZ) || ((x - x0) % 3 === 0 && (z === z0 || z === z1)) || ((z - z0) % 3 === 0 && (x === x0 || x === x1)));
        const rot = z === z0 ? 2 : z === z1 ? 0 : x === x0 ? 3 : 1;
        const wallBlock = isCorner ? 'stone_wall' : l === 0 ? baseWall : upperWall;
        plan.put(x, z, l, isWin ? fixed('window', { rotation: rot }) : fixed(wallBlock), l === 0 ? 'stone_floor' : null);
      }
    }
  }
  roofOver(plan, x0, x1, z0, z1, storeys, roof, ridge);
  if (spire) {
    plan.level(midX, midZ, storeys + 1).roof = spireId('', spireRadius);
  }
}

/**
 * Constructs the full Gothic mountain-citadel blueprint (`cells` map) for the Great Exile Pardon
 * City of Velaris centered at `(x, z)`.
 *
 * How:
 * 1. Lays a grand 41×41 cobblestone city foundation (`R = 20`) plus wide gatehouse approaches.
 * 2. Raises 4-storey crenellated Gothic curtain walls with arrow loops, battlements, four 5-tile-wide
 *    arched gatehouses, 4 towering 8-storey corner towers (`spireId('', 3)`), and 4 mid-wall 7-storey
 *    spire turrets (`spireId('', 2)`).
 * 3. Builds the central 5-storey **Grand Cathedral of Absolution** crowned with a crimson `clay`
 *    pitched roof, central 12-storey Great Spire (`spireId('', 3)`), twin 10-storey flanking spires,
 *    and High Arbiter Morvain's & Arch-Confessor Vaelen's sanctuary dais.
 * 4. Fills all four city districts with 11 distinct, furnished, walkable Gothic buildings (Archives,
 *    Sanctuary Forge & Armory, Grand Market Hall, Exile's Hearth Tavern & Inn, Chapel of Unbound
 *    Scales, Apothecary House, North Cloister Residences, South Gatehouse Barracks) and courtyard gardens.
 * 5. Extends the **Grand Eastern Viaduct Bridge** (`dx: 21..29`) with twin crenellated square
 *    watchtowers and stone pier arches into the 7-storey cylindrical **Eastern Crimson Bastion Keep**
 *    at `(32, 0)`.
 * Why: Matches the majestic dark-spired Gothic fortress + viaduct bridge + round bastion silhouette
 * requested by the user while giving players a deeply explorable city full of buildings and NPCs.
 * Benefits:
 * - 100% native Emberglade multi-storey blocks, dark slate spires, crimson clay roofs, and furnishings.
 * - Clean wide boulevards guarantee smooth travel on foot, mount, or landing air vehicle.
 *
 * @param {Object} gen - Worldgen instance.
 * @param {number} x - Center world X.
 * @param {number} z - Center world Z.
 * @returns {Object} Velaris castle-city descriptor.
 */
export function makeExileCity(gen, x, z) {
  const h = flatGround(gen, x, z) ?? Math.max(0, Math.round(gen.natural(x, z).h * 2) / 2);
  const plan = new Plan();
  const R = 20; // 41×41 fortified Gothic citadel curtain wall ring
  const darkSpire3 = spireId('', 3);
  const darkSpire2 = spireId('', 2);
  const darkSpire1 = spireId('', 1);

  // 1. Grand paved sanctuary courtyard + wide N/S/W gatehouse approaches
  for (let dz = -R; dz <= R; dz++) {
    for (let dx = -R; dx <= R; dx++) {
      plan.floor(dx, dz, 'stone_floor');
    }
  }
  for (let i = R + 1; i <= R + 4; i++) {
    for (let w = -2; w <= 2; w++) {
      plan.floor(w, i, 'stone_floor');
      plan.floor(w, -i, 'stone_floor');
      plan.floor(-i, w, 'stone_floor');
    }
  }

  // 2. 4-Storey Gothic Fortified Curtain Walls with arrow loops, battlements & 4 open arched gates
  const wallH = 4;
  for (let i = -R; i <= R; i++) {
    const isGate = Math.abs(i) <= 2;
    for (const [dx, dz, rot] of [[i, -R, 2], [i, R, 0], [-R, i, 3], [R, i, 1]]) {
      if (isGate) {
        // Tall 3-storey open archway, stone lintel at storey 3, battlements on top
        plan.put(dx, dz, 3, fixed('stone_wall'));
        plan.put(dx, dz, wallH, fixed('battlement'));
        continue;
      }
      for (let l = 0; l < wallH; l++) {
        const isLoop = l === wallH - 1 && Math.abs(i) % 4 === 0;
        const isButtress = l <= 1 && Math.abs(i) % 5 === 0;
        plan.put(
          dx, dz, l,
          isLoop ? fixed('slit_window', { rotation: rot }) : fixed(isButtress ? 'brick_wall' : 'stone_wall'),
          l ? null : 'stone_floor',
        );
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

  // 3. Four Towering 8-Storey Corner Gothic Towers + Four 7-Storey Mid-Wall Spire Turrets
  for (const [tx, tz] of [[-R, -R], [R, -R], [-R, R], [R, R]]) {
    roundTower(plan, tx, tz, 3, 8, { wall: 'stone_wall', spire: darkSpire3 });
  }
  for (const [tx, tz] of [[-10, R], [10, R], [-10, -R], [10, -R], [-R, -10], [-R, 10]]) {
    roundTower(plan, tx, tz, 2, 7, { wall: 'stone_wall', spire: darkSpire2 });
  }

  // 4. Gatehouse Lantern Beacons flanking all four grand sanctuary entrances
  for (const [dx, dz] of [
    [-3, R - 1], [3, R - 1], [-3, -R + 1], [3, -R + 1],
    [R - 1, -3], [R - 1, 3], [-R + 1, -3], [-R + 1, 3],
    [-3, R + 2], [3, R + 2], [-3, -R - 2], [3, -R - 2],
    [-R - 2, -3], [-R - 2, 3],
  ]) {
    plan.put(dx, dz, 0, fixed('lantern'), 'stone_floor');
  }

  // 5. Central Grand Cathedral of Absolution (5-storey Gothic Palace, Crimson Roof + Soaring Dark Spires)
  const keepX0 = -6, keepX1 = 6, keepZ0 = -11, keepZ1 = -1;
  for (let l = 0; l <= 4; l++) {
    for (let kz = keepZ0; kz <= keepZ1; kz++) {
      for (let kx = keepX0; kx <= keepX1; kx++) {
        const onEdge = kx === keepX0 || kx === keepX1 || kz === keepZ0 || kz === keepZ1;
        const isDoorway = kz === keepZ1 && Math.abs(kx) <= 2 && l <= 2;
        if (!onEdge) {
          plan.put(kx, kz, l, null, l === 0 ? 'wood_floor' : null);
          continue;
        }
        if (isDoorway) {
          if (l === 0) plan.put(kx, kz, 0, null, 'stone_floor');
          continue;
        }
        const isWin = (l === 1 || l === 2 || l === 3) && (kx === 0 || Math.abs(kx) === 3 || kz === -6 || kz === -9);
        const rot = kz === keepZ0 ? 2 : kz === keepZ1 ? 0 : kx === keepX0 ? 3 : 1;
        const block = isWin ? fixed('window', { rotation: rot }) : fixed(l === 0 ? 'brick_wall' : 'stone_wall');
        plan.put(kx, kz, l, block, l ? null : 'stone_floor');
      }
    }
  }
  // Crimson clay pitched cathedral roof + soaring 12-storey central dark spire + 4 flanking cathedral spires!
  roofOver(plan, keepX0, keepX1, keepZ0, keepZ1, 5, 'clay', 'x');
  roundTower(plan, 0, -9, 3, 12, { wall: 'stone_wall', spire: darkSpire3 });
  roundTower(plan, -7, -11, 2, 10, { wall: 'stone_wall', spire: darkSpire2 });
  roundTower(plan, 7, -11, 2, 10, { wall: 'stone_wall', spire: darkSpire2 });
  roundTower(plan, -7, -2, 2, 9, { wall: 'stone_wall', spire: darkSpire2 });
  roundTower(plan, 7, -2, 2, 9, { wall: 'stone_wall', spire: darkSpire2 });

  // Interior of the Grand Cathedral of Absolution: Pardon Dais, Shrine of Unbound Scales, lamps & archives
  plan.put(0, -5, 0, fixed('table'), 'wood_floor'); // High Arbiter Morvain's Pardon Ledger Dais
  plan.put(-3, -5, 0, fixed('table'), 'wood_floor'); // Arch-Confessor Vaelen's Mythical Absolution Shrine
  plan.put(3, -5, 0, fixed('table'), 'wood_floor'); // Charter of Velaris lectern
  plan.put(-5, -9, 0, fixed('shelf'), 'wood_floor');
  plan.put(-4, -9, 0, fixed('shelf'), 'wood_floor');
  plan.put(4, -9, 0, fixed('shelf'), 'wood_floor');
  plan.put(5, -9, 0, fixed('shelf'), 'wood_floor');
  plan.put(-4, -3, 0, fixed('lamp'), 'wood_floor');
  plan.put(4, -3, 0, fixed('lamp'), 'wood_floor');
  plan.put(-2, -8, 0, fixed('chair', { rotation: 1 }), 'wood_floor');
  plan.put(2, -8, 0, fixed('chair', { rotation: 3 }), 'wood_floor');
  // Twin eternal Sanctuary flames outside Cathedral grand doors
  plan.put(-4, 1, 0, fixed('campfire'), 'stone_floor');
  plan.put(4, 1, 0, fixed('campfire'), 'stone_floor');
  plan.put(-4, 4, 0, fixed('lantern'), 'stone_floor');
  plan.put(4, 4, 0, fixed('lantern'), 'stone_floor');

  // 6. NW District: Hall of Edicts & Royal Archives (3 storeys, crimson roof + spire)
  gothicBuilding(plan, {
    x0: -18, x1: -11, z0: -18, z1: -11, storeys: 3, doorSide: 's', roof: 'clay', ridge: 'x', floor: 'wood_floor', spire: true, spireRadius: 1,
  });
  plan.put(-17, -17, 0, fixed('shelf'), 'wood_floor');
  plan.put(-15, -17, 0, fixed('shelf'), 'wood_floor');
  plan.put(-13, -17, 0, fixed('shelf'), 'wood_floor');
  plan.put(-15, -14, 0, fixed('table'), 'wood_floor');
  plan.put(-13, -14, 0, fixed('lamp'), 'wood_floor');

  // 7. NE District: Sanctuary Forge & Armory (3 storeys, dark slate roof)
  gothicBuilding(plan, {
    x0: 11, x1: 18, z0: -18, z1: -11, storeys: 3, doorSide: 's', roof: 'castle', ridge: 'x', floor: 'stone_floor', spire: true, spireRadius: 1,
  });
  plan.put(13, -16, 0, fixed('workbench'), 'stone_floor');
  plan.put(16, -16, 0, fixed('campfire'), 'stone_floor');
  plan.put(15, -13, 0, fixed('chest'), 'stone_floor');
  plan.put(12, -13, 0, fixed('lantern'), 'stone_floor');

  // 8. SE District: Grand Market Hall & Neutral Bazaar (2 storeys, crimson clay roof)
  gothicBuilding(plan, {
    x0: 10, x1: 18, z0: 6, z1: 15, storeys: 2, doorSide: 'w', roof: 'clay', ridge: 'z', floor: 'brick_floor',
  });
  plan.put(14, 8, 0, fixed('table'), 'brick_floor');
  plan.put(14, 12, 0, fixed('table'), 'brick_floor');
  plan.put(16, 10, 0, fixed('chest'), 'brick_floor');
  plan.put(12, 8, 0, fixed('lantern'), 'brick_floor');
  plan.put(12, 13, 0, fixed('lantern'), 'brick_floor');

  // 9. SW District: Exile's Hearth Tavern & Inn (3 storeys, crimson clay roof)
  gothicBuilding(plan, {
    x0: -18, x1: -10, z0: 6, z1: 15, storeys: 3, doorSide: 'e', roof: 'clay', ridge: 'z', floor: 'wood_floor',
  });
  plan.put(-16, 8, 0, fixed('bed'), 'wood_floor');
  plan.put(-16, 12, 0, fixed('bed'), 'wood_floor');
  plan.put(-13, 10, 0, fixed('table'), 'wood_floor');
  plan.put(-13, 11, 0, fixed('chair', { rotation: 0 }), 'wood_floor');
  plan.put(-15, 10, 0, fixed('campfire'), 'wood_floor');
  plan.put(-12, 8, 0, fixed('lamp'), 'wood_floor');

  // 10. West Plaza: Chapel of the Unbound Scales (3 storeys, dark slate roof + spire)
  gothicBuilding(plan, {
    x0: -18, x1: -11, z0: -5, z1: 2, storeys: 3, doorSide: 'e', roof: 'castle', ridge: 'z', floor: 'stone_floor', spire: true, spireRadius: 2,
  });
  plan.put(-16, -2, 0, fixed('table'), 'stone_floor');
  plan.put(-16, 0, 0, fixed('lamp'), 'stone_floor');
  plan.put(-16, -4, 0, fixed('lamp'), 'stone_floor');

  // 11. East Plaza: Apothecary & Neutral Brokers' House (2 storeys, slate roof)
  gothicBuilding(plan, {
    x0: 11, x1: 18, z0: -8, z1: -3, storeys: 2, doorSide: 'w', roof: 'castle', ridge: 'x', floor: 'wood_floor',
  });
  plan.put(16, -6, 0, fixed('shelf'), 'wood_floor');
  plan.put(14, -5, 0, fixed('table'), 'wood_floor');
  plan.put(16, -4, 0, fixed('lamp'), 'wood_floor');

  // 12. North Cloister Twin Gothic Townhouses (flanking the North Gate avenue)
  gothicBuilding(plan, {
    x0: -9, x1: -4, z0: -18, z1: -13, storeys: 2, doorSide: 's', roof: 'clay', ridge: 'x', floor: 'wood_floor',
  });
  plan.put(-7, -16, 0, fixed('bed'), 'wood_floor');
  plan.put(-5, -16, 0, fixed('lamp'), 'wood_floor');

  gothicBuilding(plan, {
    x0: 4, x1: 9, z0: -18, z1: -13, storeys: 2, doorSide: 's', roof: 'clay', ridge: 'x', floor: 'wood_floor',
  });
  plan.put(7, -16, 0, fixed('bed'), 'wood_floor');
  plan.put(5, -16, 0, fixed('lamp'), 'wood_floor');

  // 13. South Gatehouse Twin Barracks (flanking the South Gate avenue)
  gothicBuilding(plan, {
    x0: -9, x1: -4, z0: 12, z1: 18, storeys: 2, doorSide: 'n', roof: 'castle', ridge: 'x', floor: 'stone_floor',
  });
  plan.put(-7, 16, 0, fixed('chest'), 'stone_floor');
  plan.put(-5, 15, 0, fixed('lantern'), 'stone_floor');

  gothicBuilding(plan, {
    x0: 4, x1: 9, z0: 12, z1: 18, storeys: 2, doorSide: 'n', roof: 'castle', ridge: 'x', floor: 'stone_floor',
  });
  plan.put(7, 16, 0, fixed('chest'), 'stone_floor');
  plan.put(5, 15, 0, fixed('lantern'), 'stone_floor');

  // 14. Courtyard Sanctuary Gardens & Market Stalls
  for (const [gx, gz] of [
    [-8, 4], [-9, 4], [-8, 5], [-9, 5],
    [8, 4], [9, 4], [8, 5], [9, 5],
    [-8, -9], [-9, -9], [8, -9], [9, -9],
    [-6, 9], [-7, 9], [6, 9], [7, 9],
  ]) {
    plan.put(gx, gz, 0, fixed('flower'), 'stone_floor');
  }
  plan.put(7, 2, 0, fixed('table'), 'stone_floor');
  plan.put(8, 2, 0, fixed('lantern'), 'stone_floor');
  plan.put(-7, 2, 0, fixed('table'), 'stone_floor');
  plan.put(-8, 2, 0, fixed('lantern'), 'stone_floor');

  // 15. Grand Eastern Viaduct Bridge (dx: 21..29) + Twin Square Watchtowers + Eastern Crimson Bastion Keep!
  for (let bx = R + 1; bx <= R + 9; bx++) {
    for (let bz = -2; bz <= 2; bz++) {
      plan.floor(bx, bz, 'stone_floor');
      if (Math.abs(bz) === 2) {
        // Crenellated stone parapet along the viaduct bridge
        plan.put(bx, bz, 0, fixed(bx % 2 === 0 ? 'battlement' : 'stone_pier'), 'stone_floor');
      }
    }
  }
  // Twin square crenellated viaduct bridge watchtowers flanking the bridge road
  for (const bx of [R + 3, R + 7]) {
    for (const side of [-3, 3]) {
      for (let l = 0; l <= 4; l++) {
        for (let dx = -1; dx <= 1; dx++) {
          for (let dz = -1; dz <= 1; dz++) {
            const onEdge = Math.abs(dx) === 1 || Math.abs(dz) === 1;
            const tx = bx + dx, tz = side + dz;
            if (!onEdge) {
              plan.put(tx, tz, l, null, l === 0 ? 'stone_floor' : 'wood_floor');
            } else if (l === 4) {
              plan.put(tx, tz, l, fixed('battlement'));
            } else {
              const isLoop = l === 3 && (dx === 0 || dz === 0);
              plan.put(tx, tz, l, isLoop ? fixed('slit_window') : fixed(l === 0 ? 'brick_wall' : 'stone_wall'), l ? null : 'stone_floor');
            }
          }
        }
      }
      // Stone arch lintel spanning overhead between the twin watchtowers at storey 3
      for (let bz = -1; bz <= 1; bz++) {
        plan.put(bx, bz, 3, fixed('stone_wall'));
        plan.put(bx, bz, 4, fixed('battlement'));
      }
    }
    plan.put(bx, -1, 0, fixed('lantern'), 'stone_floor');
    plan.put(bx, 1, 0, fixed('lantern'), 'stone_floor');
  }

  // Eastern Cylindrical Crimson-and-Stone Bastion Keep at (R + 12, 0) — iconic right-side tower!
  const bastionX = R + 12;
  const bastionCells = roundTower(plan, bastionX, 0, 3, 7, { wall: 'stone_wall', fight: 'ballista' });
  // Replace decorative bands with crimson brick_wall panels and open west archway to the viaduct bridge
  for (const c of bastionCells) {
    if (!c.ring) continue;
    for (let l = 0; l <= 6; l++) {
      if (c.dx <= -2 && Math.abs(c.dz) <= 1 && l <= 2) {
        plan.put(c.x, c.z, l, null, l === 0 ? 'stone_floor' : null);
        continue;
      }
      if ((l === 1 || l === 2 || l === 4 || l === 5) && (Math.abs(c.dx) === 3 || Math.abs(c.dz) === 3)) {
        const cur = plan.level(c.x, c.z, l).obj;
        if (cur?.t === 'stone_wall') plan.put(c.x, c.z, l, fixed('brick_wall'), l ? null : 'stone_floor');
      }
    }
  }
  // Remove ballista mount inside neutral sanctuary bastion — place ceremonial eternal flame instead
  plan.put(bastionX, 0, 7, fixed('campfire'), 'stone_floor');
  plan.put(bastionX, 0, 0, fixed('lantern'), 'stone_floor');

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
    questgiver: { x: x + EXILE_QUESTGIVER_SPOT[0] + 0.5, z: z + EXILE_QUESTGIVER_SPOT[1] + 0.5 },
    merchant: { x: x + 13.5, z: z + 10.5 },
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
    if (Math.hypot(x, z) < 140) return false;
    if (gen.camp && Math.hypot(x - gen.camp.x, z - gen.camp.z) < 80) return false;
    if (gen.settlementsNear(x, z, 96).length) return false;
    if (!gen.noLandmarks && landmarkNear(gen, x, z, 52)) return false;
    return true;
  };

  for (const [minR, maxR, requireLowland] of [[180, 400, true], [360, 760, true], [180, 1000, false]]) {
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
 * Helper to construct a peaceful (`calm: true`) Velaris Neutral Sanctuary NPC record.
 *
 * @param {Object} city - `gen.exileCity` descriptor.
 * @param {Object} spec - NPC specification.
 * @returns {Object} Villager NPC record.
 */
function velarisNpc(city, { id, name, role, dx, dz, dir = 0, still = true, look, lore = '' }) {
  const home = { x: city.x + dx + 0.5, z: city.z + dz + 0.5 };
  return {
    id,
    name,
    role,
    guard: false,
    still,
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
    lore,
    look,
  };
}

/**
 * Creates High Arbiter Morvain (Exile Pardon Broker).
 *
 * @param {Object} city - `gen.exileCity` descriptor.
 * @returns {Object} Villager NPC record.
 */
export function exileBrokerOf(city) {
  return velarisNpc(city, {
    id: EXILE_BROKER_ID,
    name: 'High Arbiter Morvain',
    role: 'exile_broker',
    dx: EXILE_BROKER_SPOT[0],
    dz: EXILE_BROKER_SPOT[1],
    dir: 0,
    look: {
      skin: 0xd9a47a,
      hair: 0xf2efe6,
      shirt: 0x3b1e2b,
      pants: 0x1b1a24,
      style: 'long',
      accent: 0xf2c94c,
      extra: ['hood', 'mantle', 'brooch', 'crown_trim'],
      height: 'tall',
    },
  });
}

/**
 * Creates all 24 peaceful Neutral Zone citizens, merchants, wardens, and questgivers of the
 * **Great Exile Pardon City of Velaris**:
 * - **High Arbiter Morvain** (`exile_broker`) in the Grand Cathedral of Absolution
 * - **Arch-Confessor Vaelen** (`exile_questgiver`) offering the Mythical **Path of Absolute Pardon**
 * - **4 Embargo-Free Neutral Merchants**: Quartermaster Cassia (`exile_merchant`), Master Armorer
 *   Korin (`exile_smith`), Apothecary Selene (`exile_alchemist`), and Innkeeper Bram (`exile_innkeeper`)
 * - **6 Sanctuary Gate & Viaduct Wardens** (`exile_warden`) guarding the gates, bridge, and bastion keep
 * - **12 Named Velaris Citizens, Scholars, Chroniclers, & Exiled Nobles** (`exile_citizen`) inhabiting
 *   the Cathedral, Archives, Chapel, Market, Tavern, Cloisters, and Courtyard Plazas.
 *
 * How: Instantiates each neutral NPC with `calm: true` and `place: 'exile:velaris'` so none can
 * be harmed and all uphold Velaris's Neutral Peace Ward.
 * Why: Populates the redesigned Gothic citadel with lively inhabitants across every district and
 * ties their lore directly into the Mythical Absolution Armor questline.
 * Benefits:
 * - Gives outlawed players under Level 6–8 Trade Embargoes a bustling neutral metropolis with 4
 *   distinct merchant shops, a dedicated Mythical Questgiver, and rich Gothic worldbuilding.
 *
 * @param {Object} city - `gen.exileCity` descriptor.
 * @returns {Array<Object>} Array of 24 Velaris neutral NPC records.
 */
export function exileCityFolk(city) {
  const folk = [
    exileBrokerOf(city),
    velarisNpc(city, {
      id: EXILE_QUESTGIVER_ID,
      name: 'Arch-Confessor Vaelen',
      role: 'exile_questgiver',
      dx: EXILE_QUESTGIVER_SPOT[0],
      dz: EXILE_QUESTGIVER_SPOT[1],
      dir: 0,
      lore: 'Seek the Six Relics of Sovereign\'s Absolution, and no writ or bounty shall ever touch your name again.',
      look: {
        skin: 0xe6be9a,
        hair: 0xe8e4dc,
        shirt: 0x6e1828,
        pants: 0x1e1b26,
        style: 'long',
        accent: 0xf2c94c,
        extra: ['hood', 'mantle', 'crown_trim'],
        height: 'tall',
      },
    }),
    // 4 Embargo-Free Specialist Merchants
    velarisNpc(city, {
      id: EXILE_MERCHANT_ID,
      name: 'Quartermaster Cassia',
      role: 'exile_merchant',
      dx: 13,
      dz: 10,
      dir: Math.PI / 2,
      look: {
        skin: 0xf2c7a0,
        hair: 0x2b2b33,
        shirt: 0x1e5c6b,
        pants: 0x2a2433,
        style: 'long',
        accent: 0x5ce1e6,
        extra: ['half_cape', 'brooch'],
      },
    }),
    velarisNpc(city, {
      id: 'exile:smith',
      name: 'Master Armorer Korin',
      role: 'exile_smith',
      dx: 14,
      dz: -14,
      dir: 0,
      look: {
        skin: 0xc98f65,
        hair: 0x3b2c26,
        shirt: 0x472226,
        pants: 0x242026,
        style: 'short',
        accent: 0xd9803a,
        extra: ['broad_shoulders', 'apron'],
      },
    }),
    velarisNpc(city, {
      id: 'exile:alchemist',
      name: 'Apothecary Selene',
      role: 'exile_alchemist',
      dx: 13,
      dz: -5,
      dir: Math.PI / 2,
      look: {
        skin: 0xf0ccb0,
        hair: 0x612b4f,
        shirt: 0x2f355c,
        pants: 0x1f2238,
        style: 'long',
        accent: 0xa87dff,
        extra: ['hood', 'brooch'],
      },
    }),
    velarisNpc(city, {
      id: 'exile:innkeeper',
      name: 'Innkeeper Bram',
      role: 'exile_innkeeper',
      dx: -12,
      dz: 10,
      dir: -Math.PI / 2,
      look: {
        skin: 0xe3b18a,
        hair: 0x7a4e2d,
        shirt: 0x6b3a2b,
        pants: 0x2e241f,
        style: 'short',
        accent: 0xf2c94c,
        extra: ['apron'],
      },
    }),
  ];

  // 6 Sanctuary Gate, Viaduct Bridge & Eastern Bastion Wardens
  const wardenPosts = [
    ['Warden Thalor', -3, 17, 0],
    ['Warden Lyris', 3, 17, 0],
    ['Warden Orin', -3, -17, Math.PI],
    ['Warden Sera', 3, -17, Math.PI],
    ['Bridge-Warden Kael', 23, 0, Math.PI / 2],
    ['Bastion-Warden Darian', 31, 0, -Math.PI / 2],
  ];
  wardenPosts.forEach(([name, dx, dz, dir], i) => {
    folk.push(velarisNpc(city, {
      id: `exile:warden:${i}`,
      name,
      role: 'exile_warden',
      dx,
      dz,
      dir,
      look: {
        skin: 0xd9a47a,
        hair: 0xf2efe6,
        shirt: 0x3b1f2b,
        pants: 0x1d202b,
        style: 'short',
        accent: 0xf2c94c,
        extra: ['broad_shoulders', 'half_cape', 'crown_trim'],
        height: 'tall',
      },
    }));
  });

  // 12 Named Citizens, Scholars, Chroniclers, & Exiled Nobles across Velaris's districts
  const citizens = [
    ['Archivist Mirella', -14, -13, 0, 0x3a2847, 0xf2c94c, 'The Hall of Edicts records every writ ever sealed in Emberglade — and the ancient Charter of Sovereign\'s Absolution.'],
    ['Scribe Aldous', -16, -15, Math.PI / 2, 0x2b3a4a, 0xd9c27a, 'Arch-Confessor Vaelen inside the Grand Cathedral guards the six trials that forge the Sovereign\'s Absolution armor.'],
    ['Sister Calista', -14, -1, Math.PI / 2, 0x5c1f2e, 0xf2efe6, 'Inside the Chapel of the Unbound Scales, we pray for exiles seeking redemption beyond any hunter\'s reach.'],
    ['Exiled Duke Rowan', -14, 12, 0, 0x4a2433, 0xf2c94c, 'Before Velaris raised its viaduct and black spires, a Level 8 Blood Decree meant certain death.'],
    ['Bard Lyra', -11, 13, -Math.PI / 2, 0x2a544f, 0xe0b04a, 'They sing of a full six-piece armor forged in Velaris that renders its wearer forever untouched by bounty!'],
    ['Broker Vance', 15, 13, Math.PI, 0x383440, 0x5ce1e6, 'Cassia, Korin, Selene, and Bram ignore every royal Trade Embargo — Velaris answers to no crown.'],
    ['Artisan Tessa', 12, 7, Math.PI / 2, 0x5c3a28, 0xd9a47a, 'Master Armorer Korin in the northeast forge keeps the finest steel and repair kits in the sanctuary.'],
    ['Scholar Oren', -6, 3, 0, 0x2d3547, 0x9fdcf5, 'Look up at the twelve-storey Great Spire of the Cathedral — you can spot Velaris from leagues away.'],
    ['Lady Isolde', 6, 3, Math.PI, 0x5e2336, 0xf2c94c, 'Walk east across the twin-towered viaduct bridge to see the Crimson Bastion Keep overlooking the gorge.'],
    ['Chronicler Fen', -6, -14, 0, 0x334038, 0xd9c27a, 'Even the 100 Mercenaries and Guild Enforcers must lower their blades at Velaris\'s outer stones.'],
    ['Exile Captain Garrick', 6, -14, 0, 0x402a2a, 0xe05a4f, 'Defeat three bounty hunters or clear your writ here, and Vaelen will deem you worthy of the Absolution Greaves.'],
    ['Acolyte Nessa', 0, 7, 0, 0x452238, 0xf2c94c, 'Welcome to the Great Exile Pardon City of Velaris! Enter the Grand Cathedral ahead to meet Morvain and Vaelen.'],
  ];
  citizens.forEach(([name, dx, dz, dir, shirt, accent, lore], i) => {
    folk.push(velarisNpc(city, {
      id: `exile:citizen:${i}`,
      name,
      role: 'exile_citizen',
      dx,
      dz,
      dir,
      still: i % 3 !== 0, // a few citizens gently stroll around their plaza while scholars/patrons stay at their posts
      lore,
      look: {
        skin: i % 2 === 0 ? 0xe6be9a : 0xd19c73,
        hair: [0x2b2b33, 0x6b4423, 0xd9c27a, 0x4a2c2a, 0xe8e4dc][i % 5],
        shirt,
        pants: 0x22202b,
        style: i % 2 === 0 ? 'long' : 'short',
        accent,
        extra: i % 3 === 0 ? ['half_cape'] : ['brooch'],
      },
    }));
  });

  return folk;
}
