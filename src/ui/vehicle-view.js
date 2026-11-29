// What the HUD shows for the vehicle being ridden, and what the Use key does around vehicles.
// Pure: fed the game's own answers (vehicleStatus, vehicleAction), so keyboard and phone agree.

const LOW = 0.25; // a quarter left: the meter turns to warn
const percent = (share, running) => Math.max(running ? 1 : 0, Math.round(share * 100)) + '%';

// state: Game.vehicleStatus(). Returns { fuel, condition }, each { text, share, low }; fuel is null
// for a vehicle that needs none, and endless on the developers' server.
export function vehicleMeters(state) {
  if (!state) return null;
  const fuel = !state.powered ? null
    : state.infinite ? { text: '∞', share: 1, low: false }
      : { text: percent(state.fuelShare, !state.empty && state.fuelShare > 0), share: state.fuelShare, low: state.fuelShare <= LOW };
  return { fuel, condition: { text: percent(state.hpShare, !state.disabled && state.hpShare > 0), share: state.hpShare, low: state.hpShare <= LOW } };
}

// The word for what Use would do with a vehicle right now, or null when no vehicle is involved.
export function vehicleUseLabel(game) {
  const riding = game.vehicle;
  if (riding) return game.vehicleAction(riding)?.action === 'refuel' ? 'Refuel' : riding.air ? 'Land' : 'Get off';
  return game.vehicleNear() ? game.vehicleAction()?.label ?? null : null;
}

// Use, pressed: out of the vehicle being ridden, or mend, fuel, fit or board the one at hand.
// Returns false when there is no vehicle to do anything with, so the caller can try other things.
export function useVehicle(game) {
  if (game.vehicle) {
    // a canister in hand goes into the tank of what you are riding; otherwise out you get
    if (game.vehicleAction(game.vehicle)?.action === 'refuel') game.refuel(game.vehicle);
    else game.dismount();
    return true;
  }
  const near = game.vehicleNear(), action = near && game.vehicleAction()?.action;
  if (!action) return false;
  if (action === 'repair') game.repairVehicle(near);
  else if (action === 'refuel') game.refuel(near);
  else if (action === 'fit') game.fitPart(near);
  else game.board(near); // a wreck says what it needs when you try the door
  return true;
}
