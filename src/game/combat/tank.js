// The tank's heavy work: what it crushes as it drives, how it grinds its way up ground too steep for
// it, and its cannon. These are the numbers and the pure rules; the Game does the work (see
// Game.bulldoze, Game.fireCannon and Game.blast).
import { OBJECTS } from '../../world/features/objects.js';
import { CUBE } from '../../world/terrain/columns.js';

export const CANNON = {
  speed: 30, // tiles a second a shell leaves the muzzle at
  reload: 2.5, // seconds between shots
  radius: 2.6, // tiles the blast reaches: the crater, and what it knocks down
  damage: 18, // to a creature at the heart of a blast, less further out
  life: 6, // seconds a shell can fly before it is gone
  range: 160, // tiles from the tank beyond which a shell is lost
  muzzle: 3.6, // tiles from the middle of the tank to the end of its gun
  height: 2, // and how far up the gun is
  fuel: 0.5, // of a hundred in the tank, burnt by each shot
};

// A galleon's guns: lighter than the tank's, slower to reload, and shorter in reach. `power` is the share of
// the tank's blast a shell does.
export const SHIP_CANNON = { ...CANNON, speed: 26, reload: 3, range: 75, muzzle: 3.2, height: 2.4, power: 0.8, fuel: 0 };

// The blade: rock is cut away this far above the new ground, so the hull fits under an overhang.
export const CLEARANCE = 3.2;
// How tall a vehicle stands, for a shell bursting above or below the one being ridden.
export const HULL_HEIGHT = 3;
// Ground within this many tiles of the tank's middle is cut to the step it can climb, so it can
// always move onto it (the middle of the tile it is moving onto is never further off); further out
// it is left as high as the tank can drive over, so the ramp it leaves is as steep as it can be.
export const NEAR = 0.75;
// While it grinds a way through, the tank keeps this share of its speed.
export const GRIND_PACE = 0.5;

// Things that grow wild (trees, bushes, boulders, flowers) are crushed under the tracks and blown
// apart by a shell, and grow back as they would after a felling. Anything made or set down by
// someone is left alone.
export const crushable = (obj) => !!obj && !obj.placed && !!OBJECTS[obj.t]?.regrow;

// The height the blade leaves ground at, for a tank whose tracks are at `y`, on a tile `d` tiles
// from its middle. climb: the step it drives up; slope: how much more the ground may rise for
// every tile further out. On the block grid, never above what the tank can drive over.
export function bladeHeight(y, d, climb, slope) {
  return Math.floor((y + climb + (d > NEAR ? slope * d : 0)) / CUBE + 1e-9) * CUBE;
}

// How far up and down from where a shell burst its crater reaches, d tiles out: the crater is
// round, a ball of `radius`. 0 beyond its edge.
export const craterReach = (d, radius = CANNON.radius) => (d < radius ? Math.sqrt(radius * radius - d * d) : 0);

// How hard a blast strikes something d tiles from where it burst: in full at the heart, nothing
// past a tile beyond the crater's edge.
export const blastPower = (d, radius = CANNON.radius, damage = CANNON.damage) => Math.max(0, damage * (1 - d / (radius + 1)));

// The way a gun at (x, z) points to fire at (tx, tz), as a vehicle's dir: 0 along +x, turning
// toward -z.
export const aimAt = (x, z, tx, tz) => Math.atan2(-(tz - z), tx - x);
