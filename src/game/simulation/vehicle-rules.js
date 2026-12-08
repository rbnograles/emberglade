// Vehicles: what each kind is, and the pure rules for its fuel and condition. The Game owns the
// vehicles themselves ({id, kind, x, z, y, dir, fuel, hp, stage?, dev?}) and asks these what they mean.
//
// float: hull height relative to the water surface. seat: where the rider sits relative to the hull.
// frame: the item set down to begin the build. parts: [item, how many], fitted in this order; a
// vehicle in the world carries `stage`, the number of steps done, until the last part is on.
// climb: the step of ground it can drive up (0.55, one ledge, unless given). enclosed: the rider is
// inside, out of sight.
// maxHp: its condition when sound. protect: the share of every blow it takes for its rider.
// modelSize: the side of one voxel of its sculpture, chosen so the finished vehicle is its real
// length with a tile for a metre. halfLength / halfWidth: the ground it covers, along and across
// the way it points; it is set down and driven only where all of that is clear.
// fuelCapacity / fuelPerMetre: the tank and what a metre of travel burns; a kind without them (the
// sailboat) needs no fuel. A full tank is nine or ten minutes at full speed.
export const VEHICLES = {
  trail_cart: { speed: 8, land: true, seat: 0.8, modelSize: 0.2, halfLength: 1.6, halfWidth: 0.9, maxHp: 45, protect: 0.25, fuelCapacity: 100, fuelPerMetre: 0.022, frame: 'chassis', parts: [['axle', 2], ['engine', 1], ['steering_wheel', 1], ['seat', 1]] },
  boat: { hold: 6, speed: 6.2, sprint: 1.6, dive: false, float: -0.27, seat: 0.43, modelSize: 0.217, halfLength: 2.5, halfWidth: 1.1, maxHp: 40, protect: 0.25, frame: 'hull', parts: [['sail', 1], ['rudder', 1], ['oar', 2], ['seat', 1]] },
  // the ships of the sea trade: sail only, no fuel. A cutter is quick and holds twelve crates; a galleon is
  // slow and tough, holds twenty-four, and carries two cannons (ship: its gun is the lighter SHIP_CANNON, and
  // a shell that falls in the sea bursts under it, where the creatures are)
  cutter: { hold: 12, speed: 9, dive: false, float: -0.3, seat: 0.5, modelSize: 0.2, halfLength: 3.6, halfWidth: 0.9, maxHp: 80, protect: 0.3, frame: 'cutter_hull', parts: [['sail', 2], ['rudder', 1], ['oar', 2], ['seat', 1]] },
  galleon: { hold: 24, speed: 5, dive: false, float: -0.5, seat: 1.1, cannon: true, ship: true, modelSize: 0.25, halfLength: 5.3, halfWidth: 1.75, maxHp: 240, protect: 0.55, frame: 'galleon_hull', parts: [['sail', 3], ['rudder', 1], ['cannon', 2], ['seat', 1]] },
  submarine: { speed: 5, dive: true, float: -1.39, seat: 0, enclosed: true, modelSize: 0.296, halfLength: 4, halfWidth: 1.3, maxHp: 100, protect: 0.5, fuelCapacity: 100, fuelPerMetre: 0.035, frame: 'pressure_hull', parts: [['ballast_tank', 2], ['engine', 1], ['propeller', 1], ['rudder', 1], ['viewport', 1]] },
  motorbike: { speed: 10, land: true, seat: 0.85, modelSize: 0.169, halfLength: 1.1, halfWidth: 0.4, maxHp: 30, protect: 0.25, fuelCapacity: 100, fuelPerMetre: 0.017, frame: 'bike_frame', parts: [['wheel', 2], ['engine', 1], ['handlebars', 1], ['seat', 1]] },
  car: { speed: 9, land: true, seat: 0.82, modelSize: 0.205, halfLength: 2.25, halfWidth: 1, maxHp: 60, protect: 0.4, fuelCapacity: 100, fuelPerMetre: 0.02, frame: 'car_frame', parts: [['axle', 2], ['engine', 1], ['steering_wheel', 1], ['seat', 2], ['car_body', 1], ['lantern', 2]] },
  tractor: { speed: 5.5, land: true, climb: 1.05, seat: 1.6, modelSize: 0.267, halfLength: 2, halfWidth: 1.1, maxHp: 70, protect: 0.25, fuelCapacity: 100, fuelPerMetre: 0.03, frame: 'tractor_frame', parts: [['axle', 1], ['big_wheel', 2], ['engine', 1], ['steering_wheel', 1], ['seat', 1]] },
  // bulldoze: crushes wild growth and grinds ground too steep for it into a ramp (see tank.js).
  // cannon: a click fires a shell that blasts a crater
  tank: { speed: 4.5, land: true, climb: 1.05, bulldoze: true, cannon: true, seat: 1.08, enclosed: true, modelSize: 0.271, halfLength: 3.25, halfWidth: 1.6, maxHp: 160, protect: 0.75, fuelCapacity: 100, fuelPerMetre: 0.04, frame: 'tank_hull', parts: [['tracks', 2], ['engine', 2], ['armor_plate', 4], ['turret', 1], ['cannon', 1]] },
  // a light aircraft: it stands on the ground like anything else, and once it rolls or climbs it
  // flies over everything, fast, at whatever height it is left
  plane: { speed: 40, land: true, fly: true, seat: 1, enclosed: true, modelSize: 0.25, halfLength: 4.5, halfWidth: 5.5, maxHp: 80, protect: 0.4, fuelCapacity: 100, fuelPerMetre: 0.0045, frame: 'airframe', parts: [['landing_gear', 1], ['wing', 2], ['engine', 1], ['propeller', 1], ['flight_controls', 1], ['fuel_tank', 1], ['seat', 1]] },
  // a jet ski: small, quick and thirsty, ridden standing in its footwells
  jetski: { speed: 12, dive: false, float: -0.2, seat: 0.64, modelSize: 0.161, halfLength: 1.75, halfWidth: 0.5, maxHp: 30, protect: 0.15, fuelCapacity: 100, fuelPerMetre: 0.016, frame: 'jetski_hull', parts: [['engine', 1], ['propeller', 1], ['handlebars', 1], ['seat', 1]] },
  // a helicopter flies as the aircraft does, slower, but it stands on two skids instead of under
  // a pair of wings, so it is set down and parked where an aircraft has no room
  helicopter: { speed: 24, land: true, fly: true, seat: 1, enclosed: true, modelSize: 0.25, halfLength: 4.5, halfWidth: 1.25, maxHp: 70, protect: 0.4, fuelCapacity: 100, fuelPerMetre: 0.0075, frame: 'heli_frame', parts: [['landing_skids', 1], ['engine', 1], ['rotor', 1], ['propeller', 1], ['flight_controls', 1], ['fuel_tank', 1], ['seat', 1]] },
  // the first vehicles: all wood, no metal and no fuel, made long before an iron bar. A rowboat is
  // rowed, a bicycle pedalled and a wooden car pushed along by its own pedals; each is slow and frail
  rowboat: { speed: 4.5, sprint: 1.6, dive: false, float: -0.25, seat: 0.4, modelSize: 0.2, halfLength: 1.5, halfWidth: 0.6, maxHp: 25, protect: 0.1, frame: 'rowboat_hull', parts: [['oar', 2]] },
  bicycle: { speed: 7, land: true, seat: 1, modelSize: 0.17, halfLength: 0.85, halfWidth: 0.4, maxHp: 20, protect: 0.1, frame: 'bicycle_frame', parts: [['wooden_wheel', 2]] },
  wood_car: { speed: 6, land: true, seat: 0.8, modelSize: 0.2, halfLength: 1.5, halfWidth: 0.8, maxHp: 35, protect: 0.2, frame: 'wood_car_frame', parts: [['wooden_wheel', 4]] },
};

// Mounts: living things, tamed from the wild and saddled (see WILDLIFE in wildlife.js), then ridden
// like anything else here. They are not built and cannot be carried; they need no fuel; and the
// winged one flies as an aircraft does. name: what it is called (it has no item of its own).
Object.assign(VEHICLES, {
  horse: { name: 'Horse', mount: true, speed: 8.5, land: true, seat: 1.33, halfLength: 1.1, halfWidth: 0.4, maxHp: 60, protect: 0.2 },
  // half as big again as a horse and half as fast again, far tougher, and it strides up a ledge
  war_horse: { name: 'War horse', mount: true, speed: 13, land: true, climb: 1.05, seat: 1.995, halfLength: 1.65, halfWidth: 0.6, maxHp: 180, protect: 0.5 },
  unicorn: { name: 'Unicorn', mount: true, speed: 11.5, land: true, seat: 1.33, halfLength: 1.1, halfWidth: 0.4, maxHp: 70, protect: 0.2 },
  camel: { name: 'Camel', mount: true, speed: 6.5, land: true, climb: 1.05, seat: 1.5, halfLength: 1.2, halfWidth: 0.5, maxHp: 80, protect: 0.2 },
  pegasus: { name: 'Pegasus', mount: true, speed: 16, land: true, fly: true, seat: 1.33, halfLength: 1.1, halfWidth: 0.4, maxHp: 60, protect: 0.2 },
});

import { floorFor } from '../../world/terrain/floors.js';

export const FUEL_PER_CANISTER = 25;
export const REPAIR_SHARE = 0.25; // of full condition, for one repair kit

// ---- falls ----
// A machine on wheels or tracks driven off an edge higher than it could climb falls, and a drop
// deeper than SAFE_DROP tiles wears it FALL_WEAR of its condition for every tile beyond, and jolts
// whoever is inside FALL_JOLT of their health a tile, less what the vehicle shields them from. A
// mount picks its own way down, and what flies or floats never falls.
export const SAFE_DROP = 3;
export const FALL_WEAR = 2.5;
export const FALL_JOLT = 0.15;
export const falls = (kind) => {
  const spec = VEHICLES[kind];
  return !!spec?.land && !spec.fly && !spec.mount;
};
export function fallHarm(drop) {
  const over = Number.isFinite(drop) ? Math.max(0, drop - SAFE_DROP) : 0;
  return { wear: over * FALL_WEAR, jolt: over * FALL_JOLT };
}
const CLIMB_FUEL = 0.01; // what an aircraft burns for each metre it climbs, on top of the distance

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

// Makes a vehicle's fuel and condition whole numbers in range, in place. Anything missing or
// unreadable (a vehicle from an older save) becomes a full tank and full condition; a real zero
// stays zero. Where the vehicle is and what stage it is at are never touched.
export function normalizeVehicle(v) {
  const spec = VEHICLES[v.kind];
  if (!spec) return v;
  v.hp = Number.isFinite(v.hp) && typeof v.hp === 'number' ? clamp(v.hp, 0, spec.maxHp) : spec.maxHp;
  if (spec.fuelCapacity) v.fuel = Number.isFinite(v.fuel) && typeof v.fuel === 'number' ? clamp(v.fuel, 0, spec.fuelCapacity) : spec.fuelCapacity;
  else delete v.fuel;
  return v;
}

// Fuel for `metres` of ground actually covered and, for an aircraft, `climb` metres gained.
export function fuelCost(kind, metres, climb = 0) {
  const spec = VEHICLES[kind];
  if (!spec?.fuelCapacity) return 0;
  const along = Number.isFinite(metres) && metres > 0 ? metres * spec.fuelPerMetre : 0;
  const up = spec.fly && Number.isFinite(climb) && climb > 0 ? climb * CLIMB_FUEL : 0;
  return along + up;
}

// What the HUD and the interaction prompts need to know about one vehicle.
// dev: the game is running for a developer, so fuel never runs down.
export function vehicleCondition(v, dev = false) {
  const spec = VEHICLES[v.kind], powered = !!spec.fuelCapacity;
  const fuel = powered ? v.fuel ?? spec.fuelCapacity : 0, hp = v.hp ?? spec.maxHp;
  const infinite = powered && (dev || !!v.dev);
  return {
    powered, fuel, fuelCapacity: spec.fuelCapacity ?? 0, fuelShare: powered ? fuel / spec.fuelCapacity : 0,
    hp, maxHp: spec.maxHp, hpShare: hp / spec.maxHp,
    disabled: hp <= 0, empty: powered && !infinite && fuel <= 0, infinite,
  };
}

// ---- footprints ----
// A vehicle covers a rectangle of ground, halfLength along the way it points and halfWidth across.
// dir is the angle it faces: 0 along +x, turning toward -z as it grows (as the models are drawn).
function local(dir, dx, dz) {
  const c = Math.cos(dir), s = Math.sin(dir);
  return [dx * c - dz * s, dx * s + dz * c]; // along, across
}

// How far a point is from the edge of a vehicle's footprint; 0 when it is over it.
export function footprintDistance(v, x, z) {
  const spec = VEHICLES[v.kind], [along, across] = local(v.dir ?? 0, x - v.x, z - v.z);
  return Math.hypot(Math.max(0, Math.abs(along) - spec.halfLength), Math.max(0, Math.abs(across) - spec.halfWidth));
}

export const SLOPE = 0.6; // ground may rise this much for every tile out from the middle and still be driven over

// Is there room for this kind of vehicle with its middle at (x, z), pointing along dir?
// game: asked for the ground (gen.tile), what stands on it (obstacleAt) and deep water (deepAt).
// y: the height the vehicle is at; left out, the ground at its middle (for setting one down).
// Land vehicles need dry ground no rock face rises from, with nothing standing in the way: a wall
// fills its tile, a tree or a boulder only its own girth. Boats need water under all of them, and
// submarines deep water.
export function vehicleFits(game, kind, x, z, dir = 0, y = null) {
  const spec = VEHICLES[kind], hl = spec.halfLength, hw = spec.halfWidth;
  const reach = Math.hypot(hl, hw) + 1;
  const base = y ?? game.gen.tile(Math.floor(x), Math.floor(z)).h;
  for (let tz = Math.floor(z - reach); tz <= Math.floor(z + reach); tz++) {
    for (let tx = Math.floor(x - reach); tx <= Math.floor(x + reach); tx++) {
      const [along, across] = local(dir, tx + 0.5 - x, tz + 0.5 - z), a = Math.abs(along), b = Math.abs(across);
      if (spec.land) {
        const girth = game.obstacleAt(tx, tz);
        if (girth > 0 && a < hl + girth && b < hw + girth) return false;
      }
      if (a > hl || b > hw) continue; // only tiles whose middle is under the vehicle count as ground
      const tile = game.gen.tile(tx, tz);
      if (spec.land) {
        if (tile.water || tile.lava) return false;
        // some floor of the tile it can climb to, with room for it and its rider (a tunnel is two high)
        const rise = (spec.climb ?? 0.55) + SLOPE * Math.hypot(along, across);
        if (floorFor(tile, base, { up: rise, down: Infinity, height: Math.min((spec.seat ?? 0) + 1.5, 2) }) === null) return false;
      } else if (spec.dive ? !game.deepAt(tx + 0.5, tz + 0.5) : !tile.water || Math.abs(tile.h - game.waterAt(x, z)) > 0.5) return false; // one level of water under it
    }
  }
  return true;
}
