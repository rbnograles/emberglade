// How long, in ms, a frame may spend building chunks while flying. The world should be built at
// least `target` tiles ahead of the plane. While it is, one chunk a frame is enough (one is always
// built). Behind, the frame may spend a little more for every chunk-width short, up to a cap. A touch
// device's frames are twice as long (30 a second), so it may spend more of each and still build
// about as many chunks a second as a desktop at 60.
const CAP = 6, TOUCH_CAP = 14, PER_TILES = 3; // a ms more for every 3 tiles short: a gentler ramp settled 20 short

export function flightBudget(aheadReach, target, touch) {
  if (aheadReach >= target) return 1;
  const short = Number.isFinite(aheadReach) ? target - aheadReach : Infinity;
  return Math.min(touch ? TOUCH_CAP : CAP, 1 + short / PER_TILES);
}
