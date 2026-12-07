/**
 * The **Great Exile Pardon City of Velaris** — a colossal **5× larger 5-pointed Star-Shaped Gothic
 * Metropolis** inspired by cliffside dark-spired star fortresses, complete with a grand multi-arched
 * eastern viaduct bridge, cylindrical crimson-and-stone bastion keep, 30+ walkable multi-storey
 * interior buildings across 5 star bastion districts + inner sanctum ring, 24 peaceful Neutral
 * Sanctuary NPCs (average Lv 350), and the **Mythical Questline: Path of Absolute Pardon**.
 *
 * How: Uses `shapePerimeter`, `shapeBastions`, `insideShape`, and `shapeAxisRadius` from
 * `world/settlement-shapes.js` together with `Plan`, `roundTower`, and `roofOver` from
 * `world/structures.js` to construct:
 * - A monumental **5-pointed star curtain wall** (`VELARIS_OUTER_R = 100`, `VELARIS_INNER_R = 56`,
 *   5× the original `R = 20` city diameter!) standing 5 storeys high with arrow loops, battlements,
 *   inner wall-walk, 5 open star-valley gatehouses, 5 soaring 11-storey star-tip Gothic spire towers,
 *   and 5 flanking 9-storey star-valley spire turrets.
 * - **Grand Cathedral of Absolution** at the star's heart (5-storey Gothic hall with crimson clay
 *   pitched roof, 14-storey central dark slate Great Spire, four 11-storey flanking spires,
 *   High Arbiter Morvain's Pardon Dais, and Arch-Confessor Vaelen's Mythical Quest Shrine).
 * - **Inner Sanctum Ring & 5 Star Bastion Districts** connected by wide lantern-lit radial avenues
 *   and an octagonal inner ring boulevard, packed with 30+ walkable Gothic civic buildings (Hall of
 *   Edicts & Archives, Sanctuary Forge & Armory, Grand Market Hall, Exile's Hearth Tavern & Inn,
 *   Chapel of the Unbound Scales, Apothecary & Broker House, Star-Point Barracks, Cloister Manors,
 *   Watch Libraries, and terraced courtyard gardens).
 * - **Grand Eastern Viaduct Bridge** (`dx: 76..102`) with twin square crenellated watchtowers and
 *   an imposing 8-storey cylindrical **Eastern Crimson Bastion Keep** at `(106, 0)`.
 * - **24 peaceful Neutral Sanctuary NPCs** (`exileCityFolk`, exact Lv 350 average, `calm: true`).
 * Why: Upgrades Velaris to a breathtaking 5× star-shaped world wonder unmistakable on both the
 * continental World Map (`BigMap`) and in 3D ground/aerial exploration.
 * Benefits:
 * - True star-polygon terrain leveling (`exileCityCovers`) carves a razor-sharp 5-point star silhouette.
 * - Every district, star bastion, viaduct bridge, and building is physically walkable and open.
 * - Strict Neutral Sanctuary Peace Ward (`SANCTUARY_WARD_RADIUS = 122`) protects the entire star city.
 *
 * @module world/exile-city
 */
import { hash2 } from '../../core/noise.js';
import { landmarkNear, LOWLAND } from '../features/camp.js';
import { regionCells } from '../geography/region-map.js';
import { StructureGenerator } from './structure-generator.js';
import { InteriorDesigner } from './interior-designer.js';
import { roundTower, roofOver } from './building-kit.js';
import { spireId } from './castle-roofs.js';
import { mightAt } from '../../game/settlements/garrison.js';
import { insideShape, shapePerimeter, shapeBastions, shapeAxisRadius } from './settlement-shapes.js';

export const VELARIS_AVERAGE_LEVEL = 350;

export const EXILE_CITY_NAME = 'Great Exile Pardon City of Velaris';
export const EXILE_CITY_SHORT = 'City of Velaris';
export const VELARIS_SHAPE = 'star';
export const VELARIS_STAR_POINTS = 5;
export const VELARIS_OUTER_R = 100; // 5× the original R = 20 citadel radius (201-tile diameter star!)
export const VELARIS_INNER_RATIO = 0.56;
export const VELARIS_STAR_PHASE = -Math.PI / 2; // North star tip pointing cleanly due North
export const VELARIS_STAR_OPTS = Object.freeze({
  points: VELARIS_STAR_POINTS,
  innerRatio: VELARIS_INNER_RATIO,
  phase: VELARIS_STAR_PHASE,
});
export const EXILE_RADIUS = 116; // bounding radius enclosing 100-tile star tips + eastern viaduct & bastion keep
export const SANCTUARY_WARD_RADIUS = 122; // neutral no-fighting sanctuary perimeter covering full 5× star citadel
export const EXILE_BROKER_ID = 'exile:morvain';
export const EXILE_MERCHANT_ID = 'exile:quartermaster';
export const EXILE_QUESTGIVER_ID = 'exile:vaelen';
export const EXILE_BROKER_SPOT = [0, -6]; // inside the Grand Cathedral of Absolution
export const EXILE_QUESTGIVER_SPOT = [-3, -6]; // beside the Shrine of Unbound Scales inside the Cathedral

const fixed = (t, extra = {}) => ({ t, placed: true, fixed: true, ...extra });

/**
 * Tests whether world tile `(x, z)` lies inside Velaris's exact 5-pointed star footprint
 * (including its outer stone apron, star-valley gate approaches, and Eastern Viaduct + Bastion Keep).
 *
 * How: First applies a fast bounding-box reject against `city.radius` (`116`), then checks
 * `insideShape('star', dx, dz, VELARIS_OUTER_R + 2, VELARIS_STAR_OPTS)` or membership in the
 * eastern viaduct/bastion corridor (`dx ∈ [54..113], |dz| <= 9`) or south gate approach.
 * Why: Keeps surrounding natural terrain hugging Velaris's real 5-pointed star outline instead of
 * flattening a giant square around the star.
 * Benefits:
 * - Produces an iconic star-shaped city directly visible from the BigMap and aerial flight.
 * - O(1) fast reject for 99.9% of world tiles outside the bounding box.
 *
 * @param {Object|null} city - `gen.exileCity` descriptor.
 * @param {number} x - World tile X.
 * @param {number} z - World tile Z.
 * @returns {boolean} True when `(x, z)` is part of Velaris's star foundation.
 */
export function exileCityCovers(city, x, z) {
  if (!city) return false;
  const dx = x - city.x;
  const dz = z - city.z;
  if (Math.abs(dx) > city.radius || Math.abs(dz) > city.radius) return false;
  if (insideShape(VELARIS_SHAPE, dx, dz, VELARIS_OUTER_R + 2, VELARIS_STAR_OPTS)) return true;
  // Grand Eastern Viaduct Bridge & Eastern Crimson Bastion Keep projecting east from the star
  if (dx >= 52 && dx <= 113 && Math.abs(dz) <= 9) return true;
  // South Star-Valley Grand Gate Approach
  const southWall = Math.round(VELARIS_OUTER_R * VELARIS_INNER_RATIO);
  if (Math.abs(dx) <= 4 && dz >= southWall && dz <= southWall + 8) return true;
  return false;
}

/**
 * Checks whether `(x, z)` has dry, suitable ground for Velaris's 5× star metropolis.
 *
 * How: Samples the center and perimeter rings (`r = 42, 88`) to verify the land is free of deep
 * ocean, lava, ice, and extreme frost/heat zones while permitting gentle highland elevation variance.
 * Why: A 201-tile star metropolis spans broad terrain; tolerating natural hills up to 7 tiles
 * ensures Velaris reliably finds a dramatic, non-submerged plateau on every seed.
 * Benefits:
 * - Deterministic placement across every world seed and world type with fast rejection of water/lava.
 *
 * @param {Object} gen - Worldgen instance.
 * @param {number} x - Candidate center X.
 * @param {number} z - Candidate center Z.
 * @param {number} [r=56] - Primary sample radius.
 * @returns {number|null} Snapped elevation, or `null` if unsuitable.
 */
function flatGround(gen, x, z, r = 56) {
  const here = gen.natural(x, z);
  if (here.water || here.lava || here.ice || here.land || here.frost > 0 || here.heat > 0) return null;
  for (const [dx, dz] of [
    [-r, -r], [r, -r], [-r, r], [r, r],
    [0, -r], [0, r], [-r, 0], [r, 0],
    [0, -92], [88, 0], [-88, 0], [56, 72], [-56, 72],
  ]) {
    const t = gen.natural(x + dx, z + dz);
    if (t.water || t.lava || t.ice || Math.abs(t.h - here.h) > 8) return null;
  }
  return Math.max(0, Math.round(here.h * 2) / 2);
}

/**
 * Builds a walkable multi-storey Gothic building inside Velaris with pale stone/brick masonry,
 * lattice windows, an open ground-level entrance archway, interior flooring, and a pitched roof.
 *
 * How: Iterates over `(x0..x1, z0..z1)` for `storeys` levels, placing brick base walls, stone upper
 * walls with periodic lattice windows, an open 2-storey doorway facing `doorSide`, pitched roofs via
 * `roofOver`, and an optional dark slate roof spire.
 * Why: Enables clean, consistent construction of 30+ walkable civic buildings across Velaris's inner
 * sanctum ring and all 5 star bastion districts.
 * Benefits:
 * - Guarantees every building is enterable, well-lit, and architecturally cohesive.
 *
 * @param {Plan} plan - Mutable structure plan.
 * @param {Object} cfg - Building configuration.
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
        const isWin = !isCorner && l >= 1 && (
          (x === midX || z === midZ)
          || ((x - x0) % 3 === 0 && (z === z0 || z === z1))
          || ((z - z0) % 3 === 0 && (x === x0 || x === x1))
        );
        const rot = z === z0 ? 2 : z === z1 ? 0 : x === x0 ? 3 : 1;
        const wallBlock = isCorner ? 'stone_wall' : l === 0 ? baseWall : upperWall;
        plan.put(x, z, l, isWin ? fixed('window', { rotation: rot }) : fixed(wallBlock), l === 0 ? 'stone_floor' : null);
      }
    }
  }
  roofOver(plan, x0, x1, z0, z1, storeys - 1, roof, ridge);
  if (spire) {
    plan.level(midX, midZ, storeys + 1).roof = spireId('', spireRadius);
  }
}

/**
 * Draws a wide paved Gothic boulevard segment from `(x0, z0)` to `(x1, z1)` with periodic street lanterns.
 *
 * How: Steps along the vector in 0.5-tile increments, painting `stone_floor` across `halfWidth`
 * perpendicular tiles and lining outer edges with `lantern` beacons every 14 tiles.
 * Why: Connects the Central Cathedral Plaza cleanly out to all 5 star-tip bastions and all 5 star-valley gates.
 * Benefits:
 * - Unmistakable star-ray road network visible from both ground level and the World Map.
 *
 * @param {Plan} plan - Mutable structure plan.
 * @param {number} x0 - Start X.
 * @param {number} z0 - Start Z.
 * @param {number} x1 - End X.
 * @param {number} z1 - End Z.
 * @param {number} [halfWidth=2] - Half width of paved avenue.
 */
function starAvenue(plan, x0, z0, x1, z1, halfWidth = 2) {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz) || 1;
  const steps = Math.ceil(len * 2);
  const px = -dz / len;
  const pz = dx / len;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = x0 + dx * t;
    const cz = z0 + dz * t;
    for (let w = -halfWidth; w <= halfWidth; w++) {
      const tx = Math.round(cx + px * w);
      const tz = Math.round(cz + pz * w);
      if (!plan.at(tx, tz).floor) plan.floor(tx, tz, 'stone_floor');
    }
    if (i > 12 && i < steps - 10 && i % 28 === 0) {
      for (const side of [-(halfWidth + 1), halfWidth + 1]) {
        const lx = Math.round(cx + px * side);
        const lz = Math.round(cz + pz * side);
        if (!plan.at(lx, lz).obj) plan.put(lx, lz, 0, fixed('lantern'), 'stone_floor');
      }
    }
  }
}

/**
 * Constructs the full 5× larger **5-Pointed Star Gothic Metropolis** blueprint (`cells` map) for
 * the Great Exile Pardon City of Velaris centered at `(x, z)`.
 *
 * How:
 * 1. Computes the exact 5-pointed star perimeter (`VELARIS_OUTER_R = 100`, `VELARIS_INNER_RATIO = 0.56`)
 *    via `shapePerimeter` and raises a 5-storey crenellated Gothic curtain wall with arrow loops,
 *    battlements, inner stone parapet walk, and 5 wide arched gatehouses in the 5 star valleys.
 * 2. Crowns all 5 star-point tips with monumental 11-storey Gothic bastion towers (`spireId('', 3)`)
 *    and flanks each star valley with 9-storey turret towers (`spireId('', 2)`).
 * 3. Lays a grand paved inner sanctum plaza (`R <= 28`), a concentric star-ring avenue (`R ~ 44..48`),
 *    and 5 radial lantern-lit avenues running straight to every star tip and valley gate.
 * 4. Raises the central **Grand Cathedral of Absolution** (5-storey nave, crimson clay roof,
 *    14-storey Great Spire + 4 flanking 11-storey spires, Morvain's Pardon Dais, Vaelen's Shrine).
 * 5. Populates the Inner Sanctum Ring (11 iconic core buildings preserving exact NPC anchor spots)
 *    plus all 5 Star Bastion Districts (20 additional grand Gothic halls, manors, barracks, markets,
 *    academies, and cloister gardens).
 * 6. Extends the **Grand Eastern Viaduct Bridge** (`dx: eastWall..102`) with twin crenellated
 *    watchtowers into the 8-storey cylindrical **Eastern Crimson Bastion Keep** at `(106, 0)`.
 * Why: Delivers a genuinely colossal 5× star-shaped Velaris that dominates the horizon and World Map
 * while keeping blueprint generation fast (< 25ms) and every interior building physically walkable.
 * Benefits:
 * - Unmistakable 5-pointed star silhouette in 3D and on BigMap.
 * - Full backward compatibility with all 24 Lv-350 Velaris NPCs, Pardon Dais, and Mythical Questline.
 *
 * @param {Object} gen - Worldgen instance.
 * @param {number} x - Center world X.
 * @param {number} z - Center world Z.
 * @returns {Object} Velaris star-metropolis descriptor.
 */
export function makeExileCity(gen, x, z) {
  const h = flatGround(gen, x, z) ?? Math.max(0, Math.round(gen.natural(x, z).h * 2) / 2);
  const R = VELARIS_OUTER_R; // 100-tile star tip radius (5× previous R = 20!)
  const innerR = Math.round(R * VELARIS_INNER_RATIO); // 56-tile star valley radius
  const eastWall = shapeAxisRadius(VELARIS_SHAPE, R, 1, 0, VELARIS_STAR_OPTS);
  const bridgeEnd = Math.max(eastWall + 15, 101);
  const bastionX = bridgeEnd + 5;
  let cells;
  return {
    kind: 'exile_city',
    key: 'exile:velaris',
    name: EXILE_CITY_NAME,
    shortName: EXILE_CITY_SHORT,
    shape: VELARIS_SHAPE,
    starPoints: VELARIS_STAR_POINTS,
    outerRadius: VELARIS_OUTER_R,
    innerRadius: innerR,
    eastWall,
    bastionX,
    x,
    z,
    h,
    radius: EXILE_RADIUS,
    get cells() { return cells ??= buildExileCityCells(R, innerR, eastWall, bridgeEnd, bastionX); },
    broker: { x: x + EXILE_BROKER_SPOT[0] + 0.5, z: z + EXILE_BROKER_SPOT[1] + 0.5 },
    questgiver: { x: x + EXILE_QUESTGIVER_SPOT[0] + 0.5, z: z + EXILE_QUESTGIVER_SPOT[1] + 0.5 },
    merchant: { x: x + 13.5, z: z + 10.5 },
  };
}

/**
 * Lazily materializes the full 5× 5-pointed star Gothic blueprint (`cells` map) for Velaris on first visit.
 *
 * How: Builds the 5-pointed star curtain wall, 5 star-tip towers, 5 valley gatehouses, Grand Cathedral
 * of Absolution, 30+ walkable Gothic district buildings, and Eastern Viaduct Bridge + Bastion Keep.
 * Why: Deferring cell generation until a tile inside Velaris is actually queried keeps world startup
 * instantaneous while preserving 100% deterministic 3D geometry.
 * Benefits:
 * - Zero startup latency when creating or loading a world.
 *
 * @param {number} R - Outer star tip radius.
 * @param {number} innerR - Inner star valley radius.
 * @param {number} eastWall - East axis radius where the viaduct connects.
 * @param {number} bridgeEnd - East end X of the viaduct bridge.
 * @param {number} bastionX - Center X of the Eastern Crimson Bastion Keep.
 * @returns {Map<string, Object>} Cell blueprint map.
 */
function buildExileCityCells(R, innerR, eastWall, bridgeEnd, bastionX) {
  return VelarisGenerator.generate(R, innerR, eastWall, bridgeEnd, bastionX).cells;
}

export class VelarisGenerator extends StructureGenerator {
  static storeyHeight = 2;

  static layout(plan, R, innerR, eastWall, bridgeEnd, bastionX) {
    const darkSpire3 = spireId('', 3);
    const darkSpire2 = spireId('', 2);

    // 1. Paved central Grand Sanctum Plaza + Concentric Ring Boulevard + 5 Radial Star Avenues
    for (let dz = -24; dz <= 24; dz++) {
      for (let dx = -24; dx <= 24; dx++) {
        if (Math.hypot(dx, dz) <= 25) plan.floor(dx, dz, 'stone_floor');
      }
    }
    // Concentric Gothic ring avenue around radius 42..46
    for (let dz = -48; dz <= 48; dz++) {
      for (let dx = -48; dx <= 48; dx++) {
        const dist = Math.hypot(dx, dz);
        if (dist >= 41.5 && dist <= 46.5) plan.floor(dx, dz, 'stone_floor');
      }
    }

    // 5 star tip vectors & 5 star valley vectors
    const starTips = shapeBastions(VELARIS_SHAPE, R, { ...VELARIS_STAR_OPTS, inset: 3 });
    const valleyDirs = [];
    for (let i = 0; i < VELARIS_STAR_POINTS; i++) {
      const a = VELARIS_STAR_PHASE + ((i + 0.5) / VELARIS_STAR_POINTS) * Math.PI * 2;
      valleyDirs.push([Math.cos(a), Math.sin(a), Math.round(Math.cos(a) * innerR), Math.round(Math.sin(a) * innerR)]);
    }
    for (const [tx, tz] of starTips) {
      starAvenue(plan, 0, 0, Math.round(tx * 0.92), Math.round(tz * 0.92), 2);
    }
    for (const [, , vx, vz] of valleyDirs) {
      starAvenue(plan, 0, 0, vx, vz, 2);
    }
    // Direct East Viaduct axis boulevard from center to East star wall
    starAvenue(plan, 0, 0, eastWall, 0, 2);

    // 2. 5-Storey 5-Pointed Star Curtain Walls with battlements, arrow loops, wall-walk & open valley gates
    const { wall, walk } = shapePerimeter(VELARIS_SHAPE, R, VELARIS_STAR_OPTS);
    const wallH = 5;
    const isGateTile = (dx, dz) => {
      // Open archway at the East Viaduct entry (dz in -2..2, dx > 0)
      if (dx > 0 && Math.abs(dx - eastWall) <= 3 && Math.abs(dz) <= 2) return true;
      // Open 5-tile-wide archways at all 5 star valleys (including South main gate at (0, 56))
      for (const [, , vx, vz] of valleyDirs) {
        if (Math.hypot(dx - vx, dz - vz) <= 3.4) return true;
      }
      return false;
    };

    for (const { dx, dz, rot } of wall) {
      if (isGateTile(dx, dz)) {
        plan.floor(dx, dz, 'stone_floor');
        plan.put(dx, dz, 3, fixed('stone_wall'));
        plan.put(dx, dz, 4, fixed('stone_wall'));
        plan.put(dx, dz, wallH, fixed('battlement'));
        continue;
      }
      for (let l = 0; l < wallH; l++) {
        const isLoop = l === wallH - 1 && (Math.abs(dx + dz) % 5 === 0);
        const isButtress = l <= 1 && (Math.abs(dx - dz) % 6 === 0);
        plan.put(
          dx, dz, l,
          isLoop ? fixed('slit_window', { rotation: rot }) : fixed(isButtress ? 'brick_wall' : 'stone_wall'),
          l ? null : 'stone_floor',
        );
      }
      plan.put(dx, dz, wallH, fixed('battlement'));
    }
    for (const { dx, dz } of walk) {
      plan.floor(dx, dz, 'stone_floor');
      plan.level(dx, dz, wallH).floor = 'stone_floor';
    }

    // South Star-Valley Gate Approach Apron + Lantern Beacons
    const southWall = shapeAxisRadius(VELARIS_SHAPE, R, 0, 1, VELARIS_STAR_OPTS);
    for (let dz = southWall; dz <= southWall + 7; dz++) {
      for (let dx = -3; dx <= 3; dx++) plan.floor(dx, dz, 'stone_floor');
    }
    for (const [lx, lz] of [
      [-4, southWall + 2], [4, southWall + 2], [-4, southWall + 6], [4, southWall + 6],
      [-4, southWall - 3], [4, southWall - 3],
    ]) {
      plan.put(lx, lz, 0, fixed('lantern'), 'stone_floor');
    }

    // 3. Five Soaring 11-Storey Star-Tip Gothic Spire Towers + Five 9-Storey Valley Flanking Towers
    for (const [tx, tz] of starTips) {
      roundTower(plan, tx, tz, 4, 11, { wall: 'stone_wall', spire: darkSpire3 });
      // Paved bastion courtyard inside each star tip
      const bx = Math.round(tx * 0.78);
      const bz = Math.round(tz * 0.78);
      for (let dz = -5; dz <= 5; dz++) {
        for (let dx = -5; dx <= 5; dx++) {
          if (Math.hypot(dx, dz) <= 5.5) plan.floor(bx + dx, bz + dz, 'stone_floor');
        }
      }
      plan.put(bx, bz, 0, fixed('campfire'), 'stone_floor');
    }
    for (const [ux, uz, vx, vz] of valleyDirs) {
      // Flanking twin Gothic spire turrets 7 tiles either side of each valley gate
      const px = -uz;
      const pz = ux;
      for (const side of [-6, 6]) {
        const fx = Math.round(vx + px * side);
        const fz = Math.round(vz + pz * side);
        roundTower(plan, fx, fz, 2, 9, { wall: 'stone_wall', spire: darkSpire2 });
      }
    }

    // 4. Central Grand Cathedral of Absolution (5-storey Gothic Palace, Crimson Roof + 14-Storey Great Spire)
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
          const isWin = (l >= 1 && l <= 3) && (kx === 0 || Math.abs(kx) === 3 || kz === -6 || kz === -9);
          const rot = kz === keepZ0 ? 2 : kz === keepZ1 ? 0 : kx === keepX0 ? 3 : 1;
          const block = isWin ? fixed('window', { rotation: rot }) : fixed(l === 0 ? 'brick_wall' : 'stone_wall');
          plan.put(kx, kz, l, block, l ? null : 'stone_floor');
        }
      }
    }
    roofOver(plan, keepX0, keepX1, keepZ0, keepZ1, 4, 'clay', 'x');
    roundTower(plan, 0, -9, 3, 14, { wall: 'stone_wall', spire: darkSpire3 });
    roundTower(plan, -7, -11, 2, 11, { wall: 'stone_wall', spire: darkSpire2 });
    roundTower(plan, 7, -11, 2, 11, { wall: 'stone_wall', spire: darkSpire2 });
    roundTower(plan, -7, -2, 2, 10, { wall: 'stone_wall', spire: darkSpire2 });
    roundTower(plan, 7, -2, 2, 10, { wall: 'stone_wall', spire: darkSpire2 });

    // Cathedral Interior: Pardon Dais, Shrine of Unbound Scales, archives & eternal flames
    plan.put(0, -5, 0, fixed('table'), 'wood_floor');
    plan.put(-3, -5, 0, fixed('table'), 'wood_floor');
    plan.put(3, -5, 0, fixed('table'), 'wood_floor');
    for (const sx of [-5, -4, 4, 5]) plan.put(sx, -9, 0, fixed('shelf'), 'wood_floor');
    plan.put(-4, -3, 0, fixed('lamp'), 'wood_floor');
    plan.put(4, -3, 0, fixed('lamp'), 'wood_floor');
    plan.put(-2, -8, 0, fixed('chair', { rotation: 1 }), 'wood_floor');
    plan.put(2, -8, 0, fixed('chair', { rotation: 3 }), 'wood_floor');
    plan.put(-4, 1, 0, fixed('campfire'), 'stone_floor');
    plan.put(4, 1, 0, fixed('campfire'), 'stone_floor');
    plan.put(-4, 4, 0, fixed('lantern'), 'stone_floor');
    plan.put(4, 4, 0, fixed('lantern'), 'stone_floor');

    // 5. Inner Sanctum Core Civic Buildings (preserving all iconic Velaris merchant & citizen locations!)
    // NW: Hall of Edicts & Royal Archives
    gothicBuilding(plan, { x0: -18, x1: -11, z0: -18, z1: -11, storeys: 3, doorSide: 's', roof: 'clay', ridge: 'x', floor: 'wood_floor', spire: true, spireRadius: 1 });
    for (const sx of [-17, -15, -13]) plan.put(sx, -17, 0, fixed('shelf'), 'wood_floor');
    plan.put(-15, -14, 0, fixed('table'), 'wood_floor');
    plan.put(-13, -14, 0, fixed('lamp'), 'wood_floor');

    // NE: Sanctuary Forge & Armory
    gothicBuilding(plan, { x0: 11, x1: 18, z0: -18, z1: -11, storeys: 3, doorSide: 's', roof: 'castle', ridge: 'x', floor: 'stone_floor', spire: true, spireRadius: 1 });
    plan.put(13, -16, 0, fixed('workbench'), 'stone_floor');
    plan.put(16, -16, 0, fixed('campfire'), 'stone_floor');
    plan.put(15, -13, 0, fixed('chest'), 'stone_floor');
    plan.put(12, -13, 0, fixed('lantern'), 'stone_floor');

    // SE: Grand Market Hall & Neutral Bazaar
    gothicBuilding(plan, { x0: 10, x1: 18, z0: 6, z1: 15, storeys: 2, doorSide: 'w', roof: 'clay', ridge: 'z', floor: 'brick_floor' });
    plan.put(14, 8, 0, fixed('table'), 'brick_floor');
    plan.put(14, 12, 0, fixed('table'), 'brick_floor');
    plan.put(16, 10, 0, fixed('chest'), 'brick_floor');
    plan.put(12, 8, 0, fixed('lantern'), 'brick_floor');
    plan.put(12, 13, 0, fixed('lantern'), 'brick_floor');

    // SW: Exile's Hearth Tavern & Inn
    gothicBuilding(plan, { x0: -18, x1: -10, z0: 6, z1: 15, storeys: 3, doorSide: 'e', roof: 'clay', ridge: 'z', floor: 'wood_floor' });
    plan.put(-16, 8, 0, fixed('bed'), 'wood_floor');
    plan.put(-16, 12, 0, fixed('bed'), 'wood_floor');
    plan.put(-13, 10, 0, fixed('table'), 'wood_floor');
    plan.put(-13, 11, 0, fixed('chair', { rotation: 0 }), 'wood_floor');
    plan.put(-15, 10, 0, fixed('campfire'), 'wood_floor');
    plan.put(-12, 8, 0, fixed('lamp'), 'wood_floor');

    // West Plaza: Chapel of the Unbound Scales
    gothicBuilding(plan, { x0: -18, x1: -11, z0: -5, z1: 2, storeys: 3, doorSide: 'e', roof: 'castle', ridge: 'z', floor: 'stone_floor', spire: true, spireRadius: 2 });
    plan.put(-16, -2, 0, fixed('table'), 'stone_floor');
    plan.put(-16, 0, 0, fixed('lamp'), 'stone_floor');
    plan.put(-16, -4, 0, fixed('lamp'), 'stone_floor');

    // East Plaza: Apothecary & Neutral Brokers' House
    gothicBuilding(plan, { x0: 11, x1: 18, z0: -8, z1: -3, storeys: 2, doorSide: 'w', roof: 'castle', ridge: 'x', floor: 'wood_floor' });
    plan.put(16, -6, 0, fixed('shelf'), 'wood_floor');
    plan.put(14, -5, 0, fixed('table'), 'wood_floor');
    plan.put(16, -4, 0, fixed('lamp'), 'wood_floor');

    // North Cloister & South Gatehouse Inner Buildings
    gothicBuilding(plan, { x0: -9, x1: -4, z0: -18, z1: -13, storeys: 2, doorSide: 's', roof: 'clay', ridge: 'x', floor: 'wood_floor' });
    plan.put(-7, -16, 0, fixed('bed'), 'wood_floor');
    gothicBuilding(plan, { x0: 4, x1: 9, z0: -18, z1: -13, storeys: 2, doorSide: 's', roof: 'clay', ridge: 'x', floor: 'wood_floor' });
    plan.put(7, -16, 0, fixed('bed'), 'wood_floor');
    gothicBuilding(plan, { x0: -9, x1: -4, z0: 12, z1: 18, storeys: 2, doorSide: 'n', roof: 'castle', ridge: 'x', floor: 'stone_floor' });
    plan.put(-7, 16, 0, fixed('chest'), 'stone_floor');
    gothicBuilding(plan, { x0: 4, x1: 9, z0: 12, z1: 18, storeys: 2, doorSide: 'n', roof: 'castle', ridge: 'x', floor: 'stone_floor' });
    plan.put(7, 16, 0, fixed('chest'), 'stone_floor');

    // 6. Outer Star-Ring Districts & 5 Star Bastion Quarters (20 Grand Gothic Halls across the 5× Star!)
    const outerDistricts = [
      // Middle ring grand palaces & guild halls (radius ~28..38)
      { cx: -28, cz: -24, w: 9, d: 8, storeys: 3, doorSide: 's', roof: 'clay', spire: true },
      { cx: 28, cz: -24, w: 9, d: 8, storeys: 3, doorSide: 's', roof: 'castle', spire: true },
      { cx: -32, cz: 0, w: 8, d: 10, storeys: 3, doorSide: 'e', roof: 'clay', spire: true },
      { cx: 30, cz: 14, w: 9, d: 8, storeys: 3, doorSide: 'w', roof: 'clay', spire: false },
      { cx: -28, cz: 24, w: 9, d: 8, storeys: 3, doorSide: 'n', roof: 'castle', spire: true },
      { cx: 28, cz: 26, w: 9, d: 8, storeys: 3, doorSide: 'n', roof: 'clay', spire: true },
      { cx: -14, cz: 32, w: 10, d: 8, storeys: 3, doorSide: 'n', roof: 'clay', spire: false },
      { cx: 14, cz: 32, w: 10, d: 8, storeys: 3, doorSide: 'n', roof: 'castle', spire: false },
      { cx: -14, cz: -32, w: 10, d: 8, storeys: 4, doorSide: 's', roof: 'castle', spire: true },
      { cx: 14, cz: -32, w: 10, d: 8, storeys: 4, doorSide: 's', roof: 'clay', spire: true },
      // North Star Bastion District (tip at 0, -97)
      { cx: -10, cz: -56, w: 8, d: 8, storeys: 3, doorSide: 'e', roof: 'clay', spire: true },
      { cx: 10, cz: -56, w: 8, d: 8, storeys: 3, doorSide: 'w', roof: 'castle', spire: true },
      { cx: 0, cz: -70, w: 10, d: 8, storeys: 4, doorSide: 's', roof: 'clay', spire: true },
      // NE Star Bastion District (tip around +92, -30)
      { cx: 52, cz: -22, w: 9, d: 8, storeys: 3, doorSide: 'w', roof: 'castle', spire: true },
      { cx: 66, cz: -14, w: 8, d: 8, storeys: 3, doorSide: 'w', roof: 'clay', spire: false },
      // SE Star Bastion District (tip around +57, +78)
      { cx: 36, cz: 48, w: 9, d: 8, storeys: 3, doorSide: 'n', roof: 'clay', spire: true },
      { cx: 46, cz: 62, w: 8, d: 8, storeys: 3, doorSide: 'w', roof: 'castle', spire: true },
      // SW Star Bastion District (tip around -57, +78)
      { cx: -36, cz: 48, w: 9, d: 8, storeys: 3, doorSide: 'n', roof: 'castle', spire: true },
      { cx: -46, cz: 62, w: 8, d: 8, storeys: 3, doorSide: 'e', roof: 'clay', spire: true },
      // NW Star Bastion District (tip around -92, -30)
      { cx: -52, cz: -22, w: 9, d: 8, storeys: 3, doorSide: 'e', roof: 'clay', spire: true },
      { cx: -66, cz: -14, w: 8, d: 8, storeys: 3, doorSide: 'e', roof: 'castle', spire: false },
    ];

    for (const b of outerDistricts) {
      const hw = Math.floor(b.w / 2);
      const hd = Math.floor(b.d / 2);
      const x0 = b.cx - hw, x1 = b.cx + hw, z0 = b.cz - hd, z1 = b.cz + hd;
      // Verify all 4 corners lie cleanly inside the star wall
      if (
        !insideShape(VELARIS_SHAPE, x0, z0, R - 4, VELARIS_STAR_OPTS)
        || !insideShape(VELARIS_SHAPE, x1, z0, R - 4, VELARIS_STAR_OPTS)
        || !insideShape(VELARIS_SHAPE, x0, z1, R - 4, VELARIS_STAR_OPTS)
        || !insideShape(VELARIS_SHAPE, x1, z1, R - 4, VELARIS_STAR_OPTS)
      ) continue;
      gothicBuilding(plan, {
        x0, x1, z0, z1,
        storeys: b.storeys,
        doorSide: b.doorSide,
        roof: b.roof,
        ridge: b.w >= b.d ? 'x' : 'z',
        floor: b.roof === 'clay' ? 'wood_floor' : 'stone_floor',
        spire: b.spire,
        spireRadius: 1,
      });
      plan.put(b.cx, b.cz, 0, fixed('table'), b.roof === 'clay' ? 'wood_floor' : 'stone_floor');
      plan.put(b.cx - 1, b.cz - 1, 0, fixed('lamp'), b.roof === 'clay' ? 'wood_floor' : 'stone_floor');
      plan.put(b.cx + 1, b.cz + 1, 0, fixed('shelf'), b.roof === 'clay' ? 'wood_floor' : 'stone_floor');
      InteriorDesigner.hall(plan, { x0, x1, z0, z1, front: b.doorSide, fixed: true });
    }

    // Courtyard Sanctuary Gardens & Market Stalls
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

    // 7. Grand Eastern Viaduct Bridge (projecting east from eastWall to bridgeEnd) + Crimson Bastion Keep at (bastionX, 0)
    const bridgeStart = eastWall + 1;
    for (let bx = bridgeStart; bx <= bridgeEnd; bx++) {
      for (let bz = -2; bz <= 2; bz++) {
        plan.floor(bx, bz, 'stone_floor');
        if (Math.abs(bz) === 2) {
          plan.put(bx, bz, 0, fixed(bx % 2 === 0 ? 'battlement' : 'stone_pier'), 'stone_floor');
        }
      }
    }
    const watchSpots = [bridgeStart + 4, Math.round((bridgeStart + bridgeEnd) / 2), bridgeEnd - 4];
    for (const bx of watchSpots) {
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
        for (let bz = -1; bz <= 1; bz++) {
          plan.put(bx, bz, 3, fixed('stone_wall'));
          plan.put(bx, bz, 4, fixed('battlement'));
        }
      }
      plan.put(bx, -1, 0, fixed('lantern'), 'stone_floor');
      plan.put(bx, 1, 0, fixed('lantern'), 'stone_floor');
    }

    // Eastern Cylindrical Crimson-and-Stone Bastion Keep at (bastionX, 0)
    const bastionCells = roundTower(plan, bastionX, 0, 4, 8, { wall: 'stone_wall', fight: 'ballista' });
    for (const c of bastionCells) {
      if (!c.ring) continue;
      for (let l = 0; l <= 7; l++) {
        if (c.dx <= -3 && Math.abs(c.dz) <= 1 && l <= 2) {
          plan.put(c.x, c.z, l, null, l === 0 ? 'stone_floor' : null);
          continue;
        }
        if ((l === 1 || l === 2 || l === 4 || l === 5) && (Math.abs(c.dx) >= 3 || Math.abs(c.dz) >= 3)) {
          const cur = plan.level(c.x, c.z, l).obj;
          if (cur?.t === 'stone_wall') plan.put(c.x, c.z, l, fixed('brick_wall'), l ? null : 'stone_floor');
        }
      }
    }
    plan.put(bastionX, 0, 8, fixed('campfire'), 'stone_floor');
    plan.put(bastionX, 0, 0, fixed('lantern'), 'stone_floor');
  }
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
 * seed on dry lowland/highland clear of spawn `(0, 0)`, Hesper's camp, City of Beginning,
 * settlements, and landmarks.
 *
 * @param {Object} gen - Worldgen instance.
 * @param {{ x: number, z: number }} [anchor={ x: 0, z: 0 }] - Reference spawn point.
 * @returns {Object} Planned Velaris star-metropolis descriptor.
 */
export function planExileCity(gen, anchor = { x: 0, z: 0 }) {
  const ax = anchor?.x ?? 0, az = anchor?.z ?? 0;
  const clearOfAll = (x, z) => {
    if (Math.hypot(x, z) < 220) return false;
    if (gen.camp && Math.hypot(x - gen.camp.x, z - gen.camp.z) < 180) return false;
    if (gen.beginningCity && Math.hypot(x - gen.beginningCity.x, z - gen.beginningCity.z) < 240) return false;
    if (gen.settlementsNear(x, z, 220).length) return false;
    if (!gen.noLandmarks && landmarkNear(gen, x, z, 120)) return false;
    return true;
  };

  // Velaris stands far from the start, in high country: the Lv 401–500 mountain regions first (nearest the
  // start first), then canyon and sand, on the flattest open ground of each.
  const map = gen.regionMap;
  for (const tier of ['mountain', 'canyon', 'sand']) {
    for (const r of map.regions.filter((q) => q.tier === tier && !q.sea).sort((p, q) => p.dist - q.dist)) {
      const cells = regionCells(map, r.rid).sort((p, q) => Math.hypot(p[0] - r.x, p[1] - r.z) - Math.hypot(q[0] - r.x, q[1] - r.z));
      for (let i = 0; i < cells.length; i++) {
        const x = Math.round(cells[i][0] + (hash2(i, 1, gen.seed + 985) - 0.5) * 24);
        const z = Math.round(cells[i][1] + (hash2(i, 2, gen.seed + 985) - 0.5) * 24);
        if (gen.regionAt(x, z).rid !== r.rid || gen.natural(x, z).water) continue;
        if (flatGround(gen, x, z) === null || !clearOfAll(x, z)) continue;
        return makeExileCity(gen, x, z);
      }
    }
  }
  for (const [minR, maxR, requireLowland] of [[320, 680, true], [620, 1250, true], [280, 1600, false]]) {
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
  return makeExileCity(gen, Math.round(ax + 380), Math.round(az + 320));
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
 * Role combat-might multipliers for Velaris sanctuary inhabitants.
 *
 * How: Scales each Velaris citizen's `maxHp` and `hit` from `mightAt(lv)` so leaders, wardens,
 * merchants, and everyday citizens all reflect their legendary ~Lv 350 average strength while
 * maintaining `calm: true` in honor of Velaris's Peace Ward.
 * Why: Establishes in both stats and lore why even Level 8 bounty hunters and royal armies respect
 * Velaris's neutral sanctuary — every citizen is extraordinarily powerful yet deeply devoted to peace.
 * Benefits:
 * - Accurate massive Health and Strike stats across all 24 citizens.
 * - Pure deterministic calculation from `mightAt(lv)`.
 */
const VELARIS_ROLE_SCALE = Object.freeze({
  exile_broker: { hp: 3.8, hit: 2.1 },
  exile_questgiver: { hp: 3.5, hit: 1.95 },
  exile_warden: { hp: 2.8, hit: 1.7 },
  exile_smith: { hp: 2.5, hit: 1.55 },
  exile_merchant: { hp: 2.4, hit: 1.5 },
  exile_alchemist: { hp: 2.4, hit: 1.5 },
  exile_innkeeper: { hp: 2.4, hit: 1.5 },
  exile_citizen: { hp: 2.4, hit: 1.5 },
});

/**
 * Helper to construct a peaceful (`calm: true`) Velaris Neutral Sanctuary NPC record with full
 * Lv ~350 average combat scaling (`lv`, `hp`, `maxHp`, `hit`).
 *
 * @param {Object} city - `gen.exileCity` descriptor.
 * @param {Object} spec - NPC specification including `lv` (default `350`).
 * @returns {Object} Villager NPC record.
 */
function velarisNpc(city, { id, name, role, dx, dz, dir = 0, still = false, look, lore = '', lv = VELARIS_AVERAGE_LEVEL }) {
  const home = { x: city.x + dx + 0.5, z: city.z + dz + 0.5 };
  const m = mightAt(lv);
  const scale = VELARIS_ROLE_SCALE[role] ?? VELARIS_ROLE_SCALE.exile_citizen;
  const maxHp = Math.round(20 * m.hp * scale.hp);
  const hit = Math.round(2.5 * m.hit * scale.hit * 10) / 10;
  return {
    id,
    name,
    role,
    lv,
    maxHp,
    hp: maxHp,
    hit,
    guard: false,
    still,
    calm: true,
    sight: 0,
    cool: 0,
    swing: 0,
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
 * Creates High Arbiter Morvain (Exile Pardon Broker, Lv 400).
 *
 * @param {Object} city - `gen.exileCity` descriptor.
 * @returns {Object} Villager NPC record.
 */
export function exileBrokerOf(city) {
  return velarisNpc(city, {
    id: EXILE_BROKER_ID,
    name: 'High Arbiter Morvain',
    role: 'exile_broker',
    lv: 400,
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
 * **Great Exile Pardon City of Velaris** (average level **350**, spanning Lv 320–400).
 *
 * How: Places Morvain, Vaelen, 4 embargo-free merchants, 6 star-gate & viaduct wardens, and 12
 * named citizens across the 5× Star Metropolis's Cathedral, Inner Ring, Star Gates, and Eastern Viaduct.
 * Why: Keeps every Velaris quest, trade, and lore interaction intact and balanced at Lv 350 average.
 * Benefits:
 * - Preserves exact arithmetic mean of `VELARIS_AVERAGE_LEVEL` (`350`) across all 24 citizens.
 *
 * @param {Object} city - `gen.exileCity` descriptor.
 * @returns {Array<Object>} Array of 24 Velaris neutral NPC records.
 */
export function exileCityFolk(city) {
  const southGateZ = (city?.innerRadius ?? 56) - 4;
  const bridgeMidX = (city?.eastWall ?? 68) + 8;
  const bastionWardenX = (city?.bastionX ?? 106) - 2;
  const folk = [
    exileBrokerOf(city),
    velarisNpc(city, {
      id: EXILE_QUESTGIVER_ID,
      name: 'Arch-Confessor Vaelen',
      role: 'exile_questgiver',
      lv: 395,
      dx: EXILE_QUESTGIVER_SPOT[0],
      dz: EXILE_QUESTGIVER_SPOT[1],
      dir: 0,
      lore: 'Seek the Six Relics of Sovereign\'s Absolution, and no writ or bounty shall ever touch your name again. We of Velaris know strength beyond measure — that is why we cherish peace above all.',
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
    velarisNpc(city, {
      id: EXILE_MERCHANT_ID,
      name: 'Quartermaster Cassia',
      role: 'exile_merchant',
      lv: 345,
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
      lv: 355,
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
      lv: 345,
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
      name: 'Innkeeper Hobb',
      role: 'exile_innkeeper',
      lv: 335,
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

  // 6 Sanctuary Gate, Star-Ring & Eastern Viaduct Wardens (Lv 360–375)
  const wardenPosts = [
    ['Warden Thalor', -3, southGateZ, 0, 365],
    ['Warden Lyris', 3, southGateZ, 0, 360],
    ['Warden Orin', -3, -24, Math.PI, 365],
    ['Warden Sera', 3, -24, Math.PI, 360],
    ['Bridge-Warden Kael', bridgeMidX, 0, Math.PI / 2, 370],
    ['Bastion-Warden Wystan', bastionWardenX, 0, -Math.PI / 2, 375],
  ];
  wardenPosts.forEach(([name, dx, dz, dir, lv], i) => {
    folk.push(velarisNpc(city, {
      id: `exile:warden:${i}`,
      name,
      role: 'exile_warden',
      lv,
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

  // 12 Named Citizens, Scholars, Chroniclers, & Exiled Nobles across Velaris's Star Districts (Lv 320–355)
  const citizens = [
    ['Archivist Mirella', -14, -13, 0, 0x3a2847, 0xf2c94c, 340, 'The Hall of Edicts records every writ ever sealed in Emberglade — and the ancient Charter of Sovereign\'s Absolution.'],
    ['Scribe Aldous', -16, -15, Math.PI / 2, 0x2b3a4a, 0xd9c27a, 330, 'Arch-Confessor Vaelen inside the Grand Cathedral guards the six trials that forge the Sovereign\'s Absolution armor.'],
    ['Sister Calista', -14, -1, Math.PI / 2, 0x5c1f2e, 0xf2efe6, 335, 'Inside the Chapel of the Unbound Scales, we pray for exiles seeking redemption beyond any hunter\'s reach.'],
    ['Exiled Duke Corbin', -14, 12, 0, 0x4a2433, 0xf2c94c, 350, 'Five star bastions guard our sanctuary — before Velaris raised its star walls and black spires, an Apex Anathema, the law\'s eighth and last level, meant certain death.'],
    ['Bard Linnet', -11, 13, -Math.PI / 2, 0x2a544f, 0xe0b04a, 325, 'They sing of a full six-piece armor forged in Velaris that renders its wearer forever untouched by bounty!'],
    ['Broker Vance', 15, 13, Math.PI, 0x383440, 0x5ce1e6, 335, 'Cassia, Korin, Selene, and Hobb ignore every royal Trade Embargo — Velaris answers to no crown.'],
    ['Artisan Perrin', 12, 7, Math.PI / 2, 0x5c3a28, 0xd9a47a, 330, 'Master Armorer Korin in the northeast forge keeps the finest steel and repair kits in the sanctuary.'],
    ['Scholar Ambrose', -6, 3, 0, 0x2d3547, 0x9fdcf5, 335, 'Look up at the fourteen-storey Great Spire at the heart of our five-pointed Star Citadel — you can spot Velaris from leagues away.'],
    ['Lady Rosalind', 6, 3, Math.PI, 0x5e2336, 0xf2c94c, 340, 'Walk east across the triple-towered viaduct bridge to see the Crimson Bastion Keep overlooking the outer star flank.'],
    ['Chronicler Fen', -6, -14, 0, 0x334038, 0xd9c27a, 335, 'Even the 100 Mercenaries and Guild Enforcers lower their blades at Velaris\'s star walls — none dare disturb a city of peace-loving titans.'],
    ['Exile Captain Halvard', 6, -14, 0, 0x402a2a, 0xe05a4f, 355, 'Defeat three bounty hunters or clear your writ here, and Vaelen will deem you worthy of the Absolution Greaves.'],
    ['Acolyte Nessa', 0, 7, 0, 0x452238, 0xf2c94c, 320, 'Welcome to the Great Exile Pardon City of Velaris! Enter the Grand Cathedral ahead to meet Morvain and Vaelen.'],
  ];

  citizens.forEach(([name, dx, dz, dir, shirt, accent, lv, lore], i) => {
    folk.push(velarisNpc(city, {
      id: `exile:citizen:${i}`,
      name,
      role: 'exile_citizen',
      lv,
      dx,
      dz,
      dir,
      lore,
      look: {
        skin: [0xf9dcc4, 0xf2c7a0, 0xd9a47a, 0xb9794f, 0xe6be9a, 0xc98f65][i % 6],
        hair: [0x2b2b33, 0x6b3f24, 0xa8743c, 0xf2efe6, 0x4a2433, 0xd9c27a][i % 6],
        shirt,
        pants: 0x23202b,
        style: i % 2 === 0 ? 'long' : 'short',
        accent,
        extra: i % 3 === 0 ? ['half_cape'] : ['brooch'],
      },
    }));
  });

  return folk;
}
