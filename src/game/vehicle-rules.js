// Vehicles: what each kind is, and the pure rules for its fuel and condition. The Game owns the
// vehicles themselves ({id, kind, x, z, y, dir, fuel, hp, stage?, dev?}) and asks these what they mean.
//
// float: hull height relative to the water surface. seat: where the rider sits relative to the hull.
// frame: the item set down to begin the build. parts: [item, how many], fitted in this order; a
// vehicle in the world carries `stage`, the number of steps done, until the last part is on.
// climb: the step of ground it can drive up (0.55, one ledge, unless given). enclosed: the rider is
// inside, out of sight.
// maxHp: its condition when sound. protect: the share of every blow it takes for its rider.
// fuelCapacity / fuelPerMetre: the tank and what a metre of travel burns; a kind without them (the
// sailboat) needs no fuel. A full tank is nine or ten minutes at full speed.
export const VEHICLES = {
  trail_cart: { speed: 8, land: true, seat: 0.64, maxHp: 45, protect: 0.25, fuelCapacity: 100, fuelPerMetre: 0.022, frame: 'chassis', parts: [['axle', 2], ['engine', 1], ['steering_wheel', 1], ['seat', 1]] },
  boat: { speed: 6.2, dive: false, float: -0.2, seat: 0.32, maxHp: 40, protect: 0.25, frame: 'hull', parts: [['sail', 1], ['rudder', 1], ['oar', 2], ['seat', 1]] },
  submarine: { speed: 5, dive: true, float: -0.75, seat: 0, enclosed: true, maxHp: 100, protect: 0.5, fuelCapacity: 100, fuelPerMetre: 0.035, frame: 'pressure_hull', parts: [['ballast_tank', 2], ['engine', 1], ['propeller', 1], ['rudder', 1], ['viewport', 1]] },
  motorbike: { speed: 10, land: true, seat: 0.8, maxHp: 30, protect: 0.25, fuelCapacity: 100, fuelPerMetre: 0.017, frame: 'bike_frame', parts: [['wheel', 2], ['engine', 1], ['handlebars', 1], ['seat', 1]] },
  car: { speed: 9, land: true, seat: 0.64, maxHp: 60, protect: 0.4, fuelCapacity: 100, fuelPerMetre: 0.02, frame: 'car_frame', parts: [['axle', 2], ['engine', 1], ['steering_wheel', 1], ['seat', 2], ['car_body', 1], ['lantern', 2]] },
  tractor: { speed: 5.5, land: true, climb: 1.05, seat: 0.96, maxHp: 70, protect: 0.25, fuelCapacity: 100, fuelPerMetre: 0.03, frame: 'tractor_frame', parts: [['axle', 1], ['big_wheel', 2], ['engine', 1], ['steering_wheel', 1], ['seat', 1]] },
  tank: { speed: 4.5, land: true, climb: 1.05, seat: 0.64, enclosed: true, maxHp: 160, protect: 0.75, fuelCapacity: 100, fuelPerMetre: 0.04, frame: 'tank_hull', parts: [['tracks', 2], ['engine', 2], ['armor_plate', 4], ['turret', 1], ['cannon', 1]] },
  // flies over everything, fast, at whatever height it is left
  plane: { speed: 40, fly: true, seat: 0.3, maxHp: 80, protect: 0.4, fuelCapacity: 100, fuelPerMetre: 0.0045 },
};

export const FUEL_PER_CANISTER = 25;
export const REPAIR_SHARE = 0.25; // of full condition, for one repair kit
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
