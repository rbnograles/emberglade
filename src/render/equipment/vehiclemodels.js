// Vehicles, their parts and treasure chests. Every vehicle is one sculpture per step of its build:
// 'boat@0' is the bare hull, 'boat@1' has the first part fitted, and 'boat' is the finished thing.
// All of them face +x and are modelled about the origin, so a part going on never shifts the rest.
//
// Scale: a tile is a metre, and a person here is about half a tile wide and a tile and a half tall.
// Each vehicle is sculpted in voxels of its own size (modelSize in vehicle-rules.js), chosen so the
// finished thing is its real length: a 2.2 m motorbike, a 4.5 m car, a 9 m aircraft.
import { Vox } from '../engine/voxel.js';
import { VEHICLES } from '../../game/simulation/game.js';
import { CHEST_TIERS } from '../../world/features/chests.js';


// One palette for all of it: each material in a shadow, a mid and a light tone, and one red for paint.
const P = {
  oakD: 0x6f4a26, oak: 0x8a5a2c, oakL: 0xa8743c, honey: 0xd9a066,
  ironD: 0x3d4248, iron: 0x5c636b, ironL: 0x8a929b,
  brassD: 0xa86a2c, brass: 0xd9903a, brassL: 0xf2c94c,
  tyre: 0x2b2b30, canvasD: 0xd8ccb0, canvas: 0xf2ead6,
  redD: 0x963630, red: 0xb8433a, redL: 0xd9534f,
  leatherD: 0x6b3f24, leather: 0x8a5a34,
  glass: 0x9fdcf5, glassL: 0xd6f3ff, lamp: 0xfff27a,
  subD: 0xc98f24, sub: 0xe8b83a, subL: 0xf6d86a,
  primerD: 0x6f7780, primer: 0x8c949c, primerL: 0xa8b0b8,
  stone: 0x8d9496,
  // paint, one colour to a vehicle so they are told apart at a glance: car, tractor, tank
  blueD: 0x2f5573, blue: 0x3f6f96, blueL: 0x5a8fb8,
  greenD: 0x3d6e3a, green: 0x4f8a4a,
  oliveD: 0x55633a, olive: 0x6b7a45, oliveL: 0x8a9a5a,
  // and for the jet ski and the helicopter
  sunD: 0xc2601f, sun: 0xe07b2c, sunL: 0xf29a4a,
  tealD: 0x2a6b6b, teal: 0x3a8f8a, tealL: 0x5ab5ad,
};

// ---- moving parts ----
// Given a rig to collect them in, a shape draws each moving part into a sculpture of its own, which
// the renderer turns about `pivot` (in voxels) on `axis` ('x', 'y' or 'z'). Without one (the small
// copies carried in the hand) the part is drawn into the body with the rest.
// kind: 'spin' turns while the engine runs, `rate` radians a second at full power (propellers,
// rotors); 'roll' turns with the ground covered, `radius` voxels from its hub (wheels); 'row' sweeps
// to and fro as it goes, `side` 1 or -1 (oars); 'tread' runs round with the ground covered, drawn
// in frames (a tank's tracks, see runningTracks); 'aim' turns to face where the vehicle's `aim`
// points (a tank's turret).
function part(v, rig, kind, axis, pivot, extra = {}) {
  if (!rig) return v;
  const own = new Vox();
  rig.push({ vox: own, kind, axis, pivot, ...extra });
  return own;
}

// Moves a drawn part into its own sculpture, taking with it whatever of the body it covers (a fork
// or a frame rail hidden inside a wheel would otherwise show through it as it turns).
function lift(v, own, drawn) {
  for (const [key, cell] of drawn.m) {
    v.m.delete(key);
    own.m.set(key, cell);
  }
  return v;
}

// A wheel that rolls, its hub at (cx, 2): one spoke is darker, so its turning shows.
function rollingWheel(v, rig, cx, z, wide = 2) {
  const drawn = wheel(new Vox(), cx, z, wide).box(cx - 1, 1, z, cx - 1, 1, z + wide - 1, P.ironD);
  return lift(v, part(v, rig, 'roll', 'z', [cx, 2, 0], { radius: 2 }), drawn);
}

// A wheel standing in the x-y plane, `wide` voxels thick from depth z, its hub at (cx, 2).
// Thick enough to show from above, which is where the camera mostly is.
function wheel(v, cx, z, wide = 2) {
  const z1 = z + wide - 1;
  return v.box(cx - 1, 0, z, cx, 3, z1, P.tyre).box(cx - 2, 1, z, cx + 1, 2, z1, P.tyre).box(cx - 1, 1, z, cx, 2, z1, P.ironL);
}

// ---- trail buggy: chassis, two wheeled axles, steam engine, steering wheel, seat ----
function buggy(done, rig) {
  const v = new Vox();
  // the chassis: two iron rails with cross members, planked from the back to the engine bed
  v.box(-8, 2, -3, 7, 2, -3, P.ironD).box(-8, 2, 2, 7, 2, 2, P.ironD);
  for (const x of [-8, -3, 2, 7]) v.box(x, 2, -3, x, 2, 2, P.iron);
  v.box(-7, 3, -3, 2, 3, 2, (x) => (x & 1 ? P.oak : P.oakL)).box(3, 3, -3, 7, 3, 2, P.oakD);
  // until the axles are on it stands on blocks
  if (done < 1) for (const [x, z] of [[-7, -3], [-7, 2], [6, -3], [6, 2]]) v.box(x, 0, z, x, 1, z, P.stone);
  if (done >= 1) {
    for (const x of [-5, 5]) {
      v.box(x - 1, 1, -3, x - 1, 1, 2, P.iron);
      rollingWheel(rollingWheel(v, rig, x, -5), rig, x, 3);
    }
  }
  if (done >= 2) {
    // boiler block, cylinder heads, copper pipes down each side, a slatted radiator and a stack
    v.box(3, 4, -2, 6, 6, 1, P.iron).box(3, 7, -1, 5, 7, 0, P.ironL);
    v.box(3, 5, -3, 6, 5, -3, P.brass).box(3, 5, 2, 6, 5, 2, P.brass);
    v.box(7, 3, -2, 7, 6, 1, (x, y) => (y & 1 ? P.ironD : P.ironL));
    v.box(4, 8, 1, 4, 10, 1, P.ironD).set(4, 11, 1, P.brass);
  }
  if (done >= 3) {
    // dashboard and a wheel on its column
    v.box(2, 4, -2, 2, 5, 1, P.oakD).box(1, 5, -1, 1, 7, 1, P.oakD).set(1, 6, 0, P.brassL);
  }
  if (done >= 4) {
    // bench and backrest, then the finishing: mudguards, tailboard and lamps
    v.box(-4, 4, -2, -3, 4, 1, P.leather).box(-5, 4, -2, -5, 7, 1, P.leatherD);
    for (const x of [-5, 5]) v.box(x - 2, 4, -5, x + 1, 4, -4, P.red).box(x - 2, 4, 3, x + 1, 4, 4, P.red);
    // a painted tub round the driver, a windscreen over the dash, and lamps
    v.box(-8, 4, -3, -8, 5, 2, P.redD).box(-7, 4, -3, 1, 5, -3, P.red).box(-7, 4, 2, 1, 5, 2, P.red);
    v.box(2, 6, -3, 2, 7, 2, P.glass).box(2, 8, -3, 2, 8, 2, P.ironD).box(2, 4, -3, 2, 5, -3, P.red).box(2, 4, 2, 2, 5, 2, P.red);
    v.set(7, 7, -2, P.lamp).set(7, 7, 1, P.lamp);
  }
  return v;
}

// ---- boat: planked hull, mast and sail, rudder, a pair of oars, a thwart to sit on ----
function boat(done, rig) {
  const v = new Vox();
  const half = (x) => (x >= 10 ? 1 : x >= 8 ? 2 : x >= 6 ? 3 : 4); // the bow draws in toward the stem
  const plank = (x) => (x & 1 ? P.oak : P.oakL);
  for (let x = -10; x <= 10; x++) {
    const h = half(x);
    if (h > 1) v.box(x, 0, -h + 1, x, 0, h - 2, P.oakD); // the bottom, under the water
    v.box(x, 1, -h, x, 1, h - 1, x % 3 ? P.honey : P.oakL); // the deck, just above it
    const sides = half(x + 1) < h ? [-h, -h + 1, h - 2, h - 1] : [-h, h - 1]; // close the step where it narrows
    for (const z of sides) v.box(x, 2, z, x, 3, z, plank(x)).set(x, 4, z, P.honey);
  }
  v.box(-10, 2, -4, -10, 4, 3, P.oak).box(10, 2, -1, 10, 5, 0, P.oakD); // transom and stem post
  if (done >= 1) {
    // the mast stands just ahead of whoever sails her, with the sail drawn forward to the bow
    v.box(2, 2, 0, 2, 19, 0, P.oakD);
    for (let y = 5; y <= 18; y++) {
      const len = Math.round((19 - y) * 0.5);
      if (len > 0) v.box(3, y, 0, 2 + len, y, 0, y % 6 === 0 ? P.red : y & 1 ? P.canvas : P.canvasD);
    }
    v.box(0, 19, 0, 1, 19, 0, P.red).set(2, 20, 0, P.brassL);
  }
  if (done >= 2) v.box(-12, 0, 0, -11, 3, 0, P.oakD).set(-11, 4, 0, P.brass).box(-11, 5, 0, -8, 5, 0, P.oakL);
  if (done >= 3) {
    // each oar swings from its rowlock as the boat goes
    for (const z of [-4, 3]) {
      v.set(-2, 4, z, P.brass);
      part(v, rig, 'row', 'y', [-1.5, 5.5, z + 0.5], { side: z < 0 ? 1 : -1 }).box(-6, 5, z, 1, 5, z, P.honey).box(-8, 5, z, -7, 6, z, P.oakL).set(-2, 5, z, P.brass);
    }
  }
  if (done >= 4) {
    // the thwart, a painted strake along each side and a lantern on the stem
    v.box(-6, 2, -3, -5, 2, 2, P.leather);
    for (let x = -9; x <= 5; x++) v.set(x, 3, -4, P.red).set(x, 3, 3, P.red);
    v.set(10, 6, 0, P.brass).set(10, 7, 0, P.lamp);
  }
  return v;
}

// ---- cutter: a long, narrow planked hull, two masts with their sails, a rudder, a seat and a blue strake ----
function cutter(done, rig) {
  const v = new Vox();
  const half = (x) => (x >= 15 ? 1 : x >= 12 ? 2 : x >= 8 ? 3 : 4); // the bow draws in a long way
  for (let x = -17; x <= 17; x++) {
    const h = half(x);
    if (h > 1) v.box(x, 0, -h + 1, x, 0, h - 2, P.oakD);
    v.box(x, 1, -h, x, 1, h - 1, x % 3 ? P.honey : P.oakL);
    const sides = half(x + 1) < h ? [-h, -h + 1, h - 2, h - 1] : [-h, h - 1];
    for (const z of sides) v.box(x, 2, z, x, 3, z, x & 1 ? P.oak : P.oakL).set(x, 4, z, P.honey);
  }
  v.box(-17, 2, -3, -17, 4, 2, P.oak).box(17, 2, -1, 17, 5, 0, P.oakD);
  if (done >= 1) {
    // two masts, each with its sail drawn forward, the foremost the smaller
    for (const [mx, top] of [[-5, 19], [6, 16]]) {
      v.box(mx, 2, 0, mx, top, 0, P.oakD);
      for (let y = 5; y < top; y++) {
        const len = Math.round((top - y) * 0.55);
        if (len > 0) v.box(mx + 1, y, 0, mx + len, y, 0, y % 6 === 0 ? P.blue : y & 1 ? P.canvas : P.canvasD);
      }
      v.set(mx, top + 1, 0, P.brassL);
    }
  }
  if (done >= 2) v.box(-19, 0, 0, -18, 3, 0, P.oakD).set(-18, 4, 0, P.brass).box(-18, 5, 0, -15, 5, 0, P.oakL);
  if (done >= 3) {
    // a pair of sweeps for a calm, swinging from their rowlocks as she goes
    for (const z of [-4, 3]) {
      v.set(-6, 4, z, P.brass);
      part(v, rig, 'row', 'y', [-5.5, 5.5, z + 0.5], { side: z < 0 ? 1 : -1 }).box(-10, 5, z, -3, 5, z, P.honey).box(-12, 5, z, -11, 6, z, P.oakL).set(-6, 5, z, P.brass);
    }
  }
  if (done >= 4) {
    v.box(-12, 2, -3, -11, 2, 2, P.leather);
    for (let x = -15; x <= 9; x++) v.set(x, 3, -4, P.blue).set(x, 3, 3, P.blue);
    v.set(17, 6, 0, P.brass).set(17, 7, 0, P.lamp);
  }
  return v;
}

// ---- galleon: a broad, high-sterned hull, three masts of square sails, a rudder, two cannons, the helm ----
function galleon(done, rig) {
  const v = new Vox();
  const half = (x) => (x >= 18 ? 3 : x >= 14 ? 5 : x >= 10 ? 6 : 7);
  for (let x = -21; x <= 21; x++) {
    const h = half(x);
    v.box(x, 0, -h + 1, x, 0, h - 2, P.oakD);
    v.box(x, 1, -h, x, 1, h - 1, x % 3 ? P.honey : P.oakL);
    const sides = half(x + 1) < h ? [-h, -h + 1, h - 2, h - 1] : [-h, h - 1];
    const top = x <= -12 ? 7 : x >= 15 ? 5 : 4; // the high stern and the forecastle
    for (const z of sides) v.box(x, 2, z, x, top - 1, z, x & 1 ? P.oak : P.oakL).set(x, top, z, P.honey);
    if (x <= -12) v.box(x, 5, -h + 1, x, 5, h - 2, x % 3 ? P.honey : P.oakL); // the sterncastle's deck
  }
  v.box(-21, 2, -6, -21, 8, 5, P.oak).box(21, 2, -2, 21, 6, 1, P.oakD).box(22, 4, -1, 24, 5, 0, P.oakD); // transom, stem and bowsprit
  for (let z = -7; z <= 6; z++) v.set(-22, 3 + (z & 1), z, P.brass); // the stern windows' gilt
  if (done >= 1) {
    // three masts: a square sail low and one above it on each, the mainmast tallest
    for (const [mx, top] of [[-9, 24], [1, 30], [12, 22]]) {
      v.box(mx, 2, 0, mx, top, 0, P.oakD);
      for (const [y0, y1, w] of [[8, 15, 6], [17, top - 2, 4]]) {
        for (let y = y0; y <= y1; y++) v.box(mx + 1, y, -w, mx + 1, y, w - 1, y === y0 || y === y1 ? P.red : y & 1 ? P.canvas : P.canvasD);
        v.box(mx, y0 - 1, -w - 1, mx, y0 - 1, w, P.oakD);
      }
      v.set(mx, top + 1, 0, P.redL);
    }
  }
  if (done >= 2) v.box(-24, 0, -1, -22, 4, 0, P.oakD).box(-24, 5, -1, -20, 5, 0, P.oakL).set(-22, 5, 0, P.brass);
  if (done >= 3) {
    // a row of black guns along each side of the main deck, muzzles through the ports
    for (const x of [-4, 3, 10]) for (const z of [-1, 1]) {
      const s = z < 0 ? -1 : 1, wall = s * 6;
      v.box(x, 2, wall, x, 3, wall, P.ironD);
      v.box(x, 3, s * 7, x, 3, s * 9, P.iron).set(x, 3, s * 10, P.ironL);
    }
  }
  if (done >= 4) {
    // the helm on the sterncastle, a lantern at the stern and a flag at the mainmast head
    v.box(-17, 6, -1, -16, 6, 0, P.leather).box(-17, 7, -1, -17, 8, 0, P.oakD).set(-17, 9, 0, P.brass);
    v.set(-22, 8, -4, P.brass).set(-22, 9, -4, P.lamp).set(-22, 8, 3, P.brass).set(-22, 9, 3, P.lamp);
    v.box(2, 31, 0, 6, 32, 0, P.redD);
  }
  return v;
}

// ---- submarine: pressure hull, two ballast tanks, engine, propeller, rudder and fins, viewport ----
function submarine(done, rig) {
  const v = new Vox();
  const whole = done >= 5; // bare iron in primer until the last part is on, then painted
  const radius = (x) => (x > 8 ? 5 - (x - 8) * 1.1 : x < -7 ? 5 - (-7 - x) * 0.7 : 5);
  for (let x = -13; x <= 12; x++) {
    const r = radius(x);
    for (let y = 0; y <= 9; y++) for (let z = -5; z <= 4; z++) {
      if ((y + 0.5 - 5) ** 2 + (z + 0.5) ** 2 >= r * r) continue;
      const band = ((x % 6) + 6) % 6 === 0; // riveted seams
      let c = whole ? (y >= 7 ? P.subL : y <= 2 ? P.subD : band ? P.subD : P.sub) : y >= 7 ? P.primerL : y <= 2 || band ? P.primerD : P.primer;
      if (whole && x >= 10) c = y >= 5 ? P.glassL : P.glass; // the nose is one great window
      else if (whole && x === 9) c = P.brass;
      v.set(x, y, z, c);
    }
  }
  // the conning tower is part of the hull
  v.box(-1, 10, -2, 3, 12, 1, whole ? P.sub : P.primer).box(0, 13, -1, 2, 13, 0, whole ? P.brass : P.primerD);
  if (done >= 1) {
    for (const z of [-6, 5]) v.box(-6, 1, z, 5, 3, z, P.ironD).box(-5, 4, z, 4, 4, z, P.iron).box(-4, 1, z, -4, 3, z, P.brass).box(3, 1, z, 3, 3, z, P.brass);
  }
  if (done >= 2) v.box(-8, 10, -2, -4, 10, 1, P.iron).box(-7, 11, -1, -5, 11, 0, P.ironL).box(-9, 10, 0, -9, 12, 0, P.brass);
  if (done >= 3) {
    v.box(-14, 4, -1, -14, 5, 0, P.iron);
    part(v, rig, 'spin', 'x', [-14.5, 5, 0], { rate: 14 })
      .box(-15, 1, -1, -15, 8, 0, P.brass).box(-15, 4, -4, -15, 5, 3, P.brass).box(-15, 4, -1, -15, 5, 0, P.brassL);
  }
  if (done >= 4) v.box(-12, 0, -1, -10, 9, 0, P.red).box(-12, 4, -5, -10, 5, 4, P.redD);
  if (whole) {
    for (const x of [-2, 2, 6]) v.set(x, 5, -5, P.glassL).set(x, 5, 4, P.glassL); // portholes
    v.box(2, 14, 0, 2, 16, 0, P.ironD).set(3, 16, 0, P.glassL); // periscope
  }
  return v;
}

// ---- motorbike: a frame on two wheels, engine slung beneath, handlebars, saddle ----
function motorbike(done, rig) {
  const v = new Vox();
  // the frame: a spine from the rear hub over the engine bay to the steering head, and a front fork
  v.box(-4, 3, -1, 2, 3, 0, P.red).box(-4, 2, -1, -4, 2, 0, P.ironD).box(-1, 1, -1, -1, 2, 0, P.ironD);
  v.box(3, 2, -1, 3, 5, 0, P.ironD).box(4, 1, -1, 4, 2, 0, P.ironD);
  if (done < 1) v.box(-1, 0, -2, -1, 0, 1, P.stone); // propped up until it has wheels
  if (done >= 1) rollingWheel(rollingWheel(v, rig, -4, -1), rig, 4, -1);
  if (done >= 2) {
    v.box(-2, 1, -1, 1, 2, 0, P.iron).box(-1, 1, -2, 0, 2, -2, P.ironL).box(-1, 1, 1, 0, 2, 1, P.ironL); // finned cylinders
    v.box(-6, 1, 1, -2, 1, 1, P.brass); // exhaust
  }
  if (done >= 3) v.box(3, 6, -3, 3, 6, 2, P.ironD).set(3, 6, -3, P.leather).set(3, 6, 2, P.leather).box(4, 4, -1, 4, 5, 0, P.lamp);
  if (done >= 4) v.box(-3, 4, -1, 0, 4, 0, P.leather).box(1, 4, -1, 2, 4, 0, P.redL).box(-6, 4, -1, -4, 4, 0, P.red).set(-7, 4, -1, P.redL).set(-7, 4, 0, P.redL);
  return v;
}

// ---- motor car: a long chassis, two axles, engine under a bonnet, two rows of seats, coachwork, lamps ----
function car(done, rig) {
  const v = new Vox();
  v.box(-10, 2, -3, 9, 2, -3, P.ironD).box(-10, 2, 2, 9, 2, 2, P.ironD);
  for (const x of [-10, -5, 0, 5, 9]) v.box(x, 2, -3, x, 2, 2, P.iron);
  v.box(-9, 3, -3, 3, 3, 2, (x) => (x & 1 ? P.oak : P.oakL)).box(4, 3, -3, 9, 3, 2, P.oakD);
  if (done < 1) for (const [x, z] of [[-9, -3], [-9, 2], [8, -3], [8, 2]]) v.box(x, 0, z, x, 1, z, P.stone);
  if (done >= 1) {
    for (const x of [-6, 6]) {
      v.box(x - 1, 1, -3, x - 1, 1, 2, P.iron);
      rollingWheel(rollingWheel(v, rig, x, -5), rig, x, 3);
    }
  }
  if (done >= 2) {
    v.box(4, 4, -2, 8, 6, 1, P.iron).box(5, 7, -1, 7, 7, 0, P.ironL);
    v.box(4, 5, -3, 8, 5, -3, P.brass).box(4, 5, 2, 8, 5, 2, P.brass);
    v.box(9, 3, -2, 9, 6, 1, (x, y) => (y & 1 ? P.ironD : P.ironL));
  }
  if (done >= 3) v.box(3, 4, -2, 3, 5, 1, P.oakD).box(2, 5, -1, 2, 7, 1, P.oakD).set(2, 6, 0, P.brassL);
  if (done >= 4) {
    for (const x of [-3, -7]) v.box(x, 4, -2, x + 1, 4, 1, P.leather).box(x - 1, 4, -2, x - 1, 7, 1, P.leatherD);
  }
  if (done >= 5) {
    // the coachwork: doors and tail, a bonnet over the engine, wings over the wheels, running boards, a windscreen
    v.box(-9, 4, -3, 3, 5, -3, P.blue).box(-9, 4, 2, 3, 5, 2, P.blue).box(-10, 3, -3, -10, 5, 2, P.blueD);
    v.box(4, 4, -3, 8, 6, -3, P.blue).box(4, 4, 2, 8, 6, 2, P.blue).box(4, 7, -3, 8, 7, 2, P.blueL);
    for (const x of [-6, 6]) v.box(x - 2, 4, -5, x + 1, 4, -4, P.blueD).box(x - 2, 4, 3, x + 1, 4, 4, P.blueD);
    v.box(-3, 2, -5, 3, 2, -4, P.ironD).box(-3, 2, 3, 3, 2, 4, P.ironD);
    v.box(3, 6, -3, 3, 8, 2, P.glass).box(3, 9, -3, 3, 9, 2, P.ironD);
  }
  if (done >= 6) {
    v.box(10, 5, -3, 10, 6, -3, P.lamp).box(10, 5, 2, 10, 6, 2, P.lamp).set(9, 6, -3, P.brass).set(9, 6, 2, P.brass);
    v.set(-11, 4, -3, P.redL).set(-11, 4, 2, P.redL);
  }
  return v;
}

// A tall tractor wheel, eight voxels across, two thick from depth z, its hub at (cx, 4).
function bigWheel(v, cx, z) {
  for (let y = 0; y <= 7; y++) for (let x = cx - 4; x <= cx + 3; x++) {
    const d = (x + 0.5 - cx) ** 2 + (y + 0.5 - 4) ** 2;
    if (d < 16.6) v.box(x, y, z, x, y, z + 1, d < 1.5 ? P.ironL : d < 7 ? P.redL : P.tyre);
  }
  return v;
}

// The same, rolling about its hub at (cx, 4), with a darker spoke across it so its turning shows.
function rollingBigWheel(v, rig, cx, z) {
  const drawn = bigWheel(new Vox(), cx, z);
  for (const y of [1, 2, 5, 6]) drawn.box(cx - 1, y, z, cx - 1, y, z + 1, P.redD);
  return lift(v, part(v, rig, 'roll', 'z', [cx, 4, 0], { radius: 4 }), drawn);
}

// ---- tractor: a spine, small wheels in front and tall ones behind, engine and stack, wheel, seat ----
function tractor(done, rig) {
  const v = new Vox();
  v.box(-6, 4, -1, 7, 5, 0, P.ironD).box(-6, 5, -2, 1, 5, 1, P.iron); // the spine, and a footplate behind the engine
  if (done < 1) v.box(5, 0, -1, 5, 3, 0, P.stone);
  if (done < 2) v.box(-4, 0, -1, -4, 3, 0, P.stone);
  if (done >= 1) {
    v.box(4, 2, -3, 4, 2, 2, P.iron).box(4, 3, -1, 4, 3, 0, P.iron);
    rollingWheel(rollingWheel(v, rig, 5, -5), rig, 5, 3);
  }
  if (done >= 2) {
    v.box(-3, 4, -3, -3, 4, 2, P.iron);
    rollingBigWheel(rollingBigWheel(v, rig, -3, -5), rig, -3, 3);
  }
  if (done >= 3) {
    v.box(2, 6, -2, 6, 8, 1, P.iron).box(2, 7, -3, 6, 7, -3, P.brass).box(2, 7, 2, 6, 7, 2, P.brass);
    v.box(7, 5, -2, 7, 8, 1, (x, y) => (y & 1 ? P.ironD : P.ironL));
    v.box(3, 9, 1, 3, 13, 1, P.ironD).set(3, 14, 1, P.brass);
  }
  if (done >= 4) v.box(1, 6, 0, 1, 8, 0, P.ironD).box(1, 9, -1, 1, 9, 1, P.oakD).set(0, 9, 0, P.oakD).set(2, 9, 0, P.oakD);
  if (done >= 5) {
    // the seat, then the paint: bonnet and mudguards in green
    v.box(-4, 6, -2, -3, 6, 1, P.leather).box(-5, 6, -2, -5, 9, 1, P.leatherD);
    v.box(2, 9, -2, 6, 9, 1, P.green).box(2, 6, -2, 6, 6, 1, P.greenD);
    for (const z of [-5, 3]) v.box(-6, 8, z, -1, 8, z + 1, P.green).box(-7, 6, z, -7, 7, z + 1, P.greenD);
    v.set(7, 9, -2, P.lamp).set(7, 9, 1, P.lamp);
  }
  return v;
}

// ---- tank tracks ----
// How far round its loop each cell of a track's outline lies, starting at the front of the run along
// the ground and going the way the track turns when the tank drives forward: back along the ground,
// up over the rear, forward along the top and down at the front. null for the cells inside the loop,
// where the road wheels show through. The loop is 42 cells round, so a link every 3 meets itself.
function trackPlace(x, y) {
  if (y === 0) return 7 - x;
  if (y === 3) return 28 + x;
  if (x === -10) return 16 + y;
  if (x === 9) return 40 - y;
  return null;
}
const LINK = 3; // a steel link every third cell of the track, the rubber between

// Both tracks, their links `shift` cells further round than at rest.
function tracks(v, shift) {
  for (const z of [-6, 4]) {
    v.box(-8, 0, z, 7, 0, z + 1, P.tyre).box(-10, 1, z, 9, 2, z + 1, P.tyre).box(-9, 3, z, 8, 3, z + 1, P.tyre);
    for (let x = -8; x <= 8; x += 3) v.box(x, 1, z, x, 2, z + 1, P.ironL); // road wheels showing through
    for (let y = 0; y <= 3; y++) for (let x = -10; x <= 9; x++) {
      const s = trackPlace(x, y);
      if (s !== null && v.m.has(`${x},${y},${z}`) && (((s - shift) % LINK) + LINK) % LINK === 0) v.box(x, y, z, x, y, z + 1, P.iron);
    }
  }
  return v;
}

// The tracks run: given a rig they are drawn once for each place their links can stand, and the
// renderer shows the one the ground covered has brought round ('tread', `step` voxels a frame).
function runningTracks(v, rig) {
  if (!rig) return tracks(v, 0);
  const frames = Array.from({ length: LINK }, (_, shift) => tracks(new Vox(), shift));
  for (const key of frames[0].m.keys()) v.m.delete(key);
  rig.push({ kind: 'tread', frames, pivot: [0, 0, 0], step: 1 });
  return v;
}

// ---- tank: a hull, two tracks, two engines, armor all round, a turret and its gun ----
function tank(done, rig) {
  const v = new Vox();
  const whole = done >= 5; // bare iron in primer until the gun is on, then painted
  const [dark, mid, light] = whole ? [P.oliveD, P.olive, P.oliveL] : [P.primerD, P.primer, P.primerL];
  v.box(-9, 2, -4, 8, 4, 3, mid).box(-9, 5, -4, 8, 5, 3, light).box(9, 2, -4, 9, 3, 3, dark);
  if (done < 1) for (const [x, z] of [[-8, -4], [-8, 3], [7, -4], [7, 3]]) v.box(x, 0, z, x, 1, z, P.stone);
  if (done >= 1) runningTracks(v, rig);
  if (done >= 2) {
    v.box(-8, 6, -3, -4, 6, 2, (x) => (x & 1 ? P.ironD : P.iron));
    v.box(-10, 4, -3, -10, 5, -3, P.brass).box(-10, 4, 2, -10, 5, 2, P.brass);
  }
  if (done >= 3) {
    // skirts over both tracks, a plate across the nose and one across the tail
    for (const z of [-6, 4]) v.box(-10, 4, z, 9, 4, z + 1, dark);
    v.box(9, 4, -4, 10, 5, 3, dark).box(-10, 2, -2, -10, 3, 1, dark);
  }
  // the turret and its gun turn together, about the middle of the turret, to face what is aimed at
  const turret = done >= 4 ? part(v, rig, 'aim', 'y', [0.5, 7, 0]) : null;
  if (done >= 4) {
    turret.box(-3, 6, -3, 3, 8, 2, mid).box(-2, 6, -4, 2, 8, 3, mid).box(-2, 9, -2, 2, 9, 1, light);
    turret.box(-1, 10, -1, 0, 10, 0, P.ironD).set(2, 9, -3, P.glass);
  }
  if (done >= 5) turret.box(4, 7, -1, 12, 7, 0, P.ironD).box(13, 6, -1, 13, 8, 0, P.ironD).box(13, 7, -2, 13, 7, 1, P.ironD).box(4, 6, -1, 4, 8, 0, dark);
  return v;
}

// ---- light aircraft: an airframe, landing gear, two wings, engine, propeller, controls, fuel tank, seat ----
// A high-wing single-engine tourer, nine metres from spinner to rudder and eleven across the wings.
function aircraft(done, rig) {
  const v = new Vox();
  const whole = done >= 7; // doped canvas in primer until the seat is in, then painted
  const [dark, mid, light] = whole ? [0xc9ced4, 0xf2f2f2, 0xffffff] : [P.primerD, P.primer, P.primerL];
  const trim = whole ? P.red : P.primerD;
  // the cabin: floor, sides and roof, closed at the nose by a firewall the engine hangs on
  v.box(-6, 3, -2, 11, 3, 1, dark).box(-6, 4, -2, 11, 7, -2, mid).box(-6, 4, 1, 11, 7, 1, mid).box(-6, 8, -2, 11, 8, 1, light);
  v.box(-6, 5, -2, 11, 5, -2, trim).box(-6, 5, 1, 11, 5, 1, trim); // a stripe down each side
  v.box(11, 4, -1, 11, 7, 0, dark);
  // the tail boom draws in and lifts toward the fin, which with the tailplane is part of the frame
  for (let x = -17; x <= -7; x++) {
    const low = 4 + Math.round((-7 - x) * 0.18), wide = x <= -13 ? 0 : 1;
    v.box(x, low, -1 - wide, x, 7, wide, x & 1 ? mid : dark);
    v.box(x, 8, -1, x, 8, 0, light);
  }
  v.box(-18, 6, -1, -15, 11, 0, mid).box(-18, 12, -1, -16, 12, 0, mid).box(-14, 9, -1, -13, 10, 0, mid);
  v.box(-18, 7, -6, -15, 7, 5, mid);
  // the cabin windows are bare frames until the end
  for (const z of [-2, 1]) {
    if (whole) v.box(1, 6, z, 9, 7, z, P.glass).box(5, 6, z, 5, 7, z, dark);
    else v.box(1, 6, z, 9, 7, z, P.ironD).box(2, 6, z, 4, 7, z, P.primerL).box(6, 6, z, 8, 7, z, P.primerL);
  }
  // on trestles until it has wheels of its own
  if (done < 1) for (const x of [-12, 6]) v.box(x, 0, -1, x, 2, 0, P.oakD).box(x, 0, -2, x, 0, 1, P.oak);
  if (done >= 1) {
    // tricycle gear: a sprung leg and a wheel out under each wing root, one under the nose, a skid at the tail
    for (const z of [-6, 4]) v.box(2, 0, z, 4, 1, z + 1, P.tyre).box(3, 0, z, 3, 2, z + 1, P.tyre).box(3, 1, z, 3, 1, z + 1, P.ironL);
    v.box(3, 2, -4, 3, 2, -3, P.iron).box(3, 2, 2, 3, 2, 3, P.iron);
    v.box(10, 1, -1, 10, 2, 0, P.ironD).box(9, 0, -1, 11, 1, 0, P.tyre).box(-15, 2, -1, -15, 5, 0, P.ironD).box(-16, 1, -1, -15, 1, 0, P.tyre);
  }
  if (done >= 2) {
    // one long wing over the cabin, with a strut down to the sill on each side
    for (let z = -22; z <= 21; z++) {
      const tip = z <= -21 || z >= 20;
      v.box(tip ? 2 : 0, 9, z, 6, 9, z, z & 1 ? mid : light).set(6, 9, z, dark);
      if (z % 4 === 0 && !tip) v.box(1, 9, z, 5, 9, z, dark); // ribs showing through the canvas
    }
    for (const [z, step] of [[-3, -1], [2, 1]]) for (let i = 0; i < 5; i++) v.set(3, 4 + i, z + step * i, P.ironD);
    v.box(2, 9, -22, 6, 9, -22, trim).box(2, 9, 21, 6, 9, 21, trim);
  }
  if (done >= 3) {
    // the engine in its cowl, with cooling slots and an exhaust stub
    v.box(12, 3, -2, 15, 6, 1, whole ? mid : P.iron).box(12, 7, -1, 14, 7, 0, whole ? light : P.ironL);
    v.box(13, 4, -2, 14, 4, -2, P.ironD).box(13, 4, 1, 14, 4, 1, P.ironD).box(12, 2, 1, 13, 2, 1, P.brass);
  }
  if (done >= 4) {
    // spinner and a two-bladed propeller, turning about the middle of the spinner
    part(v, rig, 'spin', 'x', [16.5, 5, 0], { rate: 30 })
      .box(16, 4, -1, 16, 5, 0, P.brass).box(17, 4, -1, 17, 5, 0, P.brassL)
      .box(16, 6, -1, 16, 8, -1, P.oakD).box(16, 1, 0, 16, 3, 0, P.oakD).set(16, 9, -1, P.brassL).set(16, 0, 0, P.brassL);
  }
  if (done >= 5) {
    // yoke and panel inside, and the surfaces they move: rudder, elevators and ailerons
    v.box(9, 5, -1, 9, 6, 0, P.oakD).set(8, 6, -1, P.brassL).set(8, 6, 0, P.brassL);
    v.box(-18, 8, -6, -18, 8, 5, trim).box(-18, 13, -1, -17, 13, 0, trim);
    v.box(7, 9, -20, 7, 9, -12, trim).box(7, 9, 11, 7, 9, 19, trim);
  }
  if (done >= 6) {
    // a tank on each wing root, with a brass filler cap
    for (const z of [-7, 3]) v.box(1, 10, z, 5, 10, z + 3, whole ? light : P.ironL).set(3, 11, z + 1, P.brass);
  }
  if (whole) {
    // the seat, the windscreen, and lamps: red to port, green to starboard, white on the fin
    v.box(4, 4, -1, 5, 4, 0, P.leather).box(3, 4, -1, 3, 6, 0, P.leatherD);
    v.box(10, 6, -2, 11, 7, 1, P.glassL);
    v.set(3, 10, -22, P.redL).set(3, 10, 21, 0x6ad08a).set(-17, 14, 0, P.lamp).set(15, 2, -1, P.lamp);
  }
  return v;
}

// ---- jet ski: a moulded hull, engine under the hood, a water jet, handlebars and a saddle ----
// Three and a third metres long. Whoever rides it stands in the footwells, astride the saddle.
function jetski(done, rig) {
  const v = new Vox();
  const whole = done >= 4; // grey gelcoat until the saddle is on, then painted
  const [dark, mid, light] = whole ? [P.sunD, P.sun, P.sunL] : [P.primerD, P.primer, P.primerL];
  const half = (x) => (x >= 9 ? 1 : x >= 7 ? 2 : 3); // the bow draws to a point
  for (let x = -9; x <= 10; x++) {
    const h = half(x);
    if (x >= -8 && x <= 8) v.box(x, 0, -1, x, 0, 0, P.ironD); // the keel
    if (x <= 9) v.box(x, 1, -h + 1, x, 1, h - 2, dark); // the chine
    v.box(x, 2, -h, x, 2, h - 1, mid); // the sides
    v.box(x, 3, -h, x, 3, h - 1, x >= 4 ? light : P.ironD); // the deck: dark footwells, a pale bow
    v.set(x, 3, -h, light).set(x, 3, h - 1, light); // the gunwales
  }
  v.box(-9, 2, -3, -9, 3, 2, dark); // the transom
  if (done >= 1) {
    // the hood over the engine, and the steering column ahead of the rider
    v.box(4, 4, -2, 8, 4, 1, whole ? mid : P.iron).box(4, 5, -1, 7, 5, 0, whole ? light : P.ironL);
    v.box(1, 4, -1, 3, 4, 0, P.iron).set(2, 5, -1, P.brass);
  }
  if (done >= 2) v.box(-10, 1, -1, -10, 2, 0, P.ironD).set(-11, 1, -1, P.iron).set(-11, 1, 0, P.iron); // the jet nozzle
  if (done >= 3) {
    // handlebars on a short column
    v.box(3, 5, -1, 3, 6, 0, P.ironD).box(3, 7, -3, 3, 7, 2, P.ironD).set(3, 7, -3, P.leather).set(3, 7, 2, P.leather).set(4, 6, -1, P.glassL);
  }
  if (whole) {
    // the saddle down the middle, a stripe down each side and a grab rail at the stern
    v.box(-6, 4, -1, 0, 4, 0, P.leatherD).box(-5, 5, -1, -1, 5, 0, P.leather);
    for (let x = -8; x <= 6; x++) v.set(x, 2, -half(x), P.ironD).set(x, 2, half(x) - 1, P.ironD);
    v.box(-8, 4, -2, -8, 4, 1, P.ironL).set(10, 4, -1, P.lamp).set(10, 4, 0, P.lamp);
  }
  return v;
}

// ---- helicopter: a cabin and tail boom, skids, engine, main rotor, tail rotor, controls, tank, seat ----
// Nine metres from nose to tail, under a rotor ten metres across.
function helicopter(done, rig) {
  const v = new Vox();
  const whole = done >= 7; // in primer until the seat is in, then painted
  const [dark, mid, light] = whole ? [P.tealD, P.teal, P.tealL] : [P.primerD, P.primer, P.primerL];
  const trim = whole ? 0xf2f2f2 : P.primerD;
  // the cabin: floor, sides, roof and a blunt nose
  v.box(3, 3, -3, 15, 3, 2, dark).box(3, 4, -3, 15, 9, -3, mid).box(3, 4, 2, 15, 9, 2, mid);
  v.box(3, 4, -2, 3, 9, 1, mid).box(3, 10, -3, 15, 10, 2, light);
  v.box(16, 4, -2, 16, 9, 1, mid).box(17, 5, -1, 17, 8, 0, mid);
  v.box(3, 5, -3, 15, 5, -3, trim).box(3, 5, 2, 15, 5, 2, trim); // a stripe down each side
  // the fairing behind the cabin and the tail boom drawing in toward the fin
  v.box(-1, 5, -2, 2, 9, 1, mid);
  for (let x = -16; x <= -2; x++) v.box(x, 6 + Math.floor((-2 - x) / 6), -1, x, 8, 0, x & 1 ? mid : dark);
  v.box(-17, 7, -1, -15, 12, 0, mid).box(-17, 13, -1, -16, 13, 0, trim); // the fin
  v.box(-13, 7, -4, -11, 7, 3, mid); // the tailplane
  // windows: bare frames until the end, then glass all round the front
  if (whole) {
    for (const z of [-3, 2]) v.box(6, 6, z, 15, 9, z, P.glass).box(10, 6, z, 10, 9, z, dark);
    v.box(16, 6, -2, 16, 9, 1, P.glassL).box(17, 6, -1, 17, 8, 0, P.glassL).box(12, 10, -2, 15, 10, 1, P.glass);
  } else for (const z of [-3, 2]) v.box(6, 6, z, 15, 9, z, P.ironD).box(7, 6, z, 9, 8, z, P.primerL).box(11, 6, z, 14, 8, z, P.primerL);
  // on trestles until it has skids
  if (done < 1) for (const x of [5, 13]) v.box(x, 0, -1, x, 2, 0, P.oakD).box(x, 0, -2, x, 0, 1, P.oak);
  if (done >= 1) {
    // two long skids with turned-up toes, each on a pair of struts
    for (const [z, inner] of [[-5, -4], [4, 3]]) {
      v.box(3, 0, z, 15, 0, z, P.ironD).set(16, 1, z, P.ironD);
      for (const x of [5, 12]) v.set(x, 1, z, P.iron).set(x, 2, inner, P.iron);
    }
  }
  if (done >= 2) {
    // the engine and gearbox on the roof behind the mast, with its exhaust
    v.box(-1, 10, -2, 5, 11, 1, whole ? mid : P.iron).box(0, 12, -1, 4, 12, 0, whole ? light : P.ironL);
    v.box(-1, 11, -3, 3, 11, -3, P.ironD).box(-2, 11, 1, -2, 12, 1, P.brass);
  }
  if (done >= 3) {
    // the mast and a four-bladed rotor on it, turning about the mast
    v.box(6, 11, -1, 7, 13, 0, P.ironD);
    const rotor = part(v, rig, 'spin', 'y', [7, 14.5, 0], { rate: 17 });
    rotor.box(6, 14, -1, 7, 14, 0, P.iron).box(6, 15, -1, 7, 15, 0, P.brassL);
    rotor.box(8, 14, -1, 26, 14, 0, P.ironD).box(-13, 14, -1, 5, 14, 0, P.ironD); // along
    rotor.box(6, 14, 1, 7, 14, 19, P.ironD).box(6, 14, -20, 7, 14, -2, P.ironD); // across
    for (const [x, z] of [[26, -1], [26, 0], [-13, -1], [-13, 0], [6, 19], [7, 19], [6, -20], [7, -20]]) rotor.set(x, 14, z, P.redL); // painted tips
  }
  if (done >= 4) {
    // the tail rotor, on the left of the fin
    v.set(-15, 11, -2, P.iron);
    part(v, rig, 'spin', 'z', [-15, 11, -2.5], { rate: 30 })
      .box(-16, 8, -3, -15, 13, -3, P.ironD).box(-18, 10, -3, -13, 11, -3, P.ironD).box(-16, 10, -3, -15, 11, -3, P.brass);
  }
  if (done >= 5) {
    // the stick and the panel inside, and the pedals at the nose
    v.box(12, 4, -1, 12, 6, -1, P.ironD).set(12, 7, -1, P.leather).box(15, 6, -2, 15, 7, 1, P.ironD).set(15, 7, -1, P.brassL).set(15, 7, 0, P.lamp);
  }
  if (done >= 6) for (const z of [-4, 3]) v.box(-1, 4, z, 3, 6, z, whole ? light : P.ironL).set(1, 7, z, P.brass); // a tank on each side
  if (whole) {
    // the seat, and lamps: red to port, green to starboard, white on the fin and under the nose
    v.box(8, 4, -2, 9, 4, 1, P.leather).box(7, 4, -2, 7, 7, 1, P.leatherD);
    v.set(15, 9, -3, P.redL).set(15, 9, 2, 0x6ad08a).set(-17, 14, 0, P.lamp).set(17, 4, -1, P.lamp).set(17, 4, 0, P.lamp);
  }
  return v;
}

// ---- the wooden vehicles: no metal anywhere, and wheels of oak ----
function woodenWheel(v, cx, z, wide = 2) {
  const z1 = z + wide - 1;
  return v.box(cx - 1, 0, z, cx, 3, z1, P.oakD).box(cx - 2, 1, z, cx + 1, 2, z1, P.oakD).box(cx - 1, 1, z, cx, 2, z1, P.honey);
}

// A wooden wheel that rolls, its hub at (cx, 2): one spoke is darker, so its turning shows.
function rollingWoodWheel(v, rig, cx, z, wide = 2) {
  const drawn = woodenWheel(new Vox(), cx, z, wide).box(cx - 1, 1, z, cx - 1, 1, z + wide - 1, P.oak);
  return lift(v, part(v, rig, 'roll', 'z', [cx, 2, 0], { radius: 2 }), drawn);
}

// ---- rowboat: a little planked hull with a thwart, and a pair of oars. Three metres long ----
function rowboat(done, rig) {
  const v = new Vox();
  const half = (x) => (x >= 6 ? 1 : x >= 4 ? 2 : 3); // the bow draws in toward the stem
  const plank = (x) => (x & 1 ? P.oak : P.oakL);
  for (let x = -7; x <= 7; x++) {
    const h = half(x);
    if (h > 1) v.box(x, 0, -h + 1, x, 0, h - 2, P.oakD); // the bottom, under the water
    v.box(x, 1, -h, x, 1, h - 1, x % 3 ? P.honey : P.oakL); // the floorboards
    const sides = half(x + 1) < h ? [-h, -h + 1, h - 2, h - 1] : [-h, h - 1]; // close the step where it narrows
    for (const z of sides) v.set(x, 2, z, plank(x)).set(x, 3, z, P.honey);
  }
  v.box(-7, 2, -3, -7, 3, 2, P.oak).box(7, 2, -1, 7, 4, 0, P.oakD); // transom and stem post
  v.box(-1, 2, -2, 0, 2, 1, P.oakD); // the thwart, where the rower sits
  if (done >= 1) {
    // each oar swings from its thole pin as the boat goes
    for (const z of [-3, 2]) {
      v.set(0, 4, z, P.oakD);
      part(v, rig, 'row', 'y', [0.5, 4.5, z + 0.5], { side: z < 0 ? 1 : -1 }).box(-4, 4, z, 3, 4, z, P.honey).box(-6, 4, z, -5, 5, z, P.oakL);
    }
  }
  return v;
}

// ---- wooden bicycle: an oak frame and two wooden wheels. A metre and seven long ----
function bicycle(done, rig) {
  const v = new Vox();
  v.box(-2, 2, -1, -2, 2, 0, P.oakD); // the stays from the back hub to the crank
  v.box(-1, 2, -1, -1, 4, 0, P.oak).box(0, 4, -1, 2, 4, 0, P.oakL).box(0, 3, -1, 1, 3, 0, P.oak); // seat tube, top tube, down tube
  v.box(3, 2, -1, 3, 5, 0, P.oakD); // the head and fork
  v.box(-2, 5, -1, 0, 5, 0, P.honey); // the saddle
  v.box(3, 6, -3, 3, 6, 2, P.oakD).set(3, 6, -3, P.honey).set(3, 6, 2, P.honey); // the handlebars
  v.box(-1, 1, -2, -1, 1, 1, P.oakD).set(-2, 1, -2, P.oakL).set(0, 1, 1, P.oakL); // the crank and its pedals
  if (done < 1) v.box(-1, 0, -1, -1, 0, 0, P.stone); // propped up until it has wheels
  if (done >= 1) rollingWoodWheel(rollingWoodWheel(v, rig, -3, -1), rig, 3, -1);
  return v;
}

// ---- wooden car: a plank bed on two beams, a bench, a tiller and four wooden wheels. Three metres long ----
function woodCar(done, rig) {
  const v = new Vox();
  v.box(-7, 2, -2, 6, 2, -2, P.oakD).box(-7, 2, 1, 6, 2, 1, P.oakD); // the beams
  v.box(-6, 3, -3, 6, 3, 2, (x) => (x & 1 ? P.oak : P.oakL)); // the bed
  v.box(-6, 4, -3, -6, 5, 2, P.oakD).box(-5, 4, -3, 1, 4, -3, P.oak).box(-5, 4, 2, 1, 4, 2, P.oak); // tailboard and sides
  v.box(-4, 4, -2, -3, 4, 1, P.honey).box(-5, 5, -2, -5, 6, 1, P.oakD); // the bench and its back
  v.box(5, 4, -2, 7, 5, 1, P.oakD).box(5, 6, -1, 6, 6, 0, P.oakL); // a boxed nose
  v.box(2, 4, 0, 2, 6, 0, P.oakD).box(2, 7, -1, 2, 7, 1, P.honey); // the tiller it is steered by
  if (done < 1) for (const [x, z] of [[-5, -2], [-5, 1], [5, -2], [5, 1]]) v.box(x, 0, z, x, 1, z, P.stone); // on blocks until it has wheels
  if (done >= 1) {
    for (const x of [-5, 5]) {
      v.box(x - 1, 1, -3, x - 1, 1, 2, P.oakD);
      rollingWoodWheel(rollingWoodWheel(v, rig, x, -4, 1), rig, x, 3, 1);
    }
  }
  return v;
}

const SHAPES = { trail_cart: buggy, boat, cutter, galleon, submarine, motorbike, car, tractor, tank, plane: aircraft, jetski, helicopter, rowboat, bicycle, wood_car: woodCar };

// ---- the parts as you carry them ----
function parts(m) {
  const add = (id, v, size = 0.11) => m.later(id, () => v.build(size));
  add('wheel', new Vox().box(1, 0, 0, 4, 5, 0, P.tyre).box(0, 1, 0, 5, 4, 0, P.tyre)
    .box(1, 1, 0, 4, 4, 0, P.oakL).box(2, 1, 0, 3, 4, 0, P.oak).box(1, 2, 0, 4, 3, 0, P.oak).box(2, 2, 0, 3, 3, 0, P.ironL));
  add('axle', wheel(wheel(new Vox().box(-1, 1, -3, -1, 1, 3, P.iron), 0, -5), 0, 4), 0.13);
  add('engine', new Vox().box(0, 0, 0, 4, 3, 3, P.iron).box(0, 4, 1, 3, 4, 2, P.ironL).box(0, 2, -1, 4, 2, -1, P.brass)
    .box(0, 2, 4, 4, 2, 4, P.brass).box(5, 0, 0, 5, 3, 3, (x, y) => (y & 1 ? P.ironD : P.ironL)).box(1, 5, 2, 1, 7, 2, P.ironD).set(1, 8, 2, P.brass));
  add('steering_wheel', new Vox().box(1, 0, 0, 3, 0, 0, P.oakD).box(1, 4, 0, 3, 4, 0, P.oakD).box(0, 1, 0, 0, 3, 0, P.oakD)
    .box(4, 1, 0, 4, 3, 0, P.oakD).box(1, 2, 0, 3, 2, 0, P.oak).box(2, 1, 0, 2, 3, 0, P.oak).set(2, 2, 0, P.brassL));
  add('seat', new Vox().box(0, 0, 0, 3, 0, 4, P.oakD).box(0, 1, 0, 3, 1, 4, P.leather).box(0, 2, 0, 0, 5, 4, P.leatherD));
  {
    const v = new Vox().box(0, 0, 0, 0, 12, 0, P.oakD).box(-1, 0, 0, 1, 0, 0, P.oak);
    for (let y = 2; y <= 11; y++) v.box(1, y, 0, Math.round((12 - y) * 0.5), y, 0, y % 4 === 0 ? P.red : P.canvas);
    add('sail', v);
  }
  add('rudder', new Vox().box(0, 0, 0, 2, 3, 0, P.oakD).set(1, 4, 0, P.brass).box(1, 5, 0, 5, 5, 0, P.oakL));
  add('wooden_wheel', woodenWheel(new Vox(), 2, 0, 1).set(1, 1, 0, P.oak));
  add('oar', new Vox().box(0, 0, 0, 0, 7, 0, P.oak).box(-1, 6, 0, 1, 9, 0, P.honey));
  add('ballast_tank', new Vox().box(0, 0, 0, 6, 2, 2, P.ironD).box(1, 3, 0, 5, 3, 2, P.iron).box(1, 0, 0, 1, 3, 2, P.brass).box(5, 0, 0, 5, 3, 2, P.brass));
  add('viewport', new Vox().box(1, 0, 0, 3, 4, 0, P.brass).box(0, 1, 0, 4, 3, 0, P.brass).box(1, 1, 0, 3, 3, 0, P.glass).set(2, 3, 0, P.glassL).set(1, 2, 0, P.glassL));
  add('handlebars', new Vox().box(0, 3, 0, 6, 3, 0, P.ironD).set(0, 3, 0, P.leather).set(6, 3, 0, P.leather).box(3, 0, 0, 3, 2, 0, P.ironD).box(2, 4, 0, 4, 4, 0, P.brass));
  add('car_body', new Vox().box(0, 0, 0, 6, 2, 0, P.blue).box(0, 3, 0, 6, 3, 0, P.blueL).box(1, 4, 0, 4, 6, 0, P.glass).box(0, 4, 0, 0, 7, 0, P.ironD)
    .box(0, 7, 0, 5, 7, 0, P.ironD).box(5, 4, 0, 5, 6, 0, P.ironD).set(4, 2, 0, P.brassL).box(0, 0, 1, 6, 0, 1, P.blueD));
  add('big_wheel', bigWheel(new Vox(), 0, 0), 0.1);
  {
    const v = new Vox().box(1, 0, 0, 8, 0, 1, P.tyre).box(0, 1, 0, 9, 2, 1, P.tyre).box(1, 3, 0, 8, 3, 1, P.tyre);
    for (const x of [1, 4, 7]) v.box(x, 1, 0, x + 1, 2, 1, P.ironL);
    add('tracks', v, 0.1);
  }
  add('armor_plate', new Vox().box(0, 0, 0, 5, 4, 0, P.primer).box(0, 4, 0, 5, 4, 0, P.primerL).box(0, 0, 0, 5, 0, 0, P.primerD)
    .set(0, 4, 0, P.ironD).set(5, 4, 0, P.ironD).set(0, 0, 0, P.ironD).set(5, 0, 0, P.ironD));
  add('turret', new Vox().box(0, 0, 0, 6, 2, 5, P.primer).box(1, 3, 1, 5, 3, 4, P.primerL).box(2, 4, 2, 3, 4, 3, P.ironD).box(7, 1, 2, 7, 1, 3, P.ironD));
  add('cannon', new Vox().box(0, 1, 0, 8, 1, 1, P.ironD).box(9, 0, 0, 9, 2, 1, P.ironD).box(0, 0, 0, 1, 2, 1, P.iron).box(4, 1, 0, 4, 1, 1, P.brass));
  add('landing_gear', new Vox().box(0, 0, 0, 2, 2, 0, P.tyre).set(1, 1, 0, P.ironL).box(1, 3, 0, 1, 5, 0, P.ironD).box(1, 6, 0, 5, 6, 0, P.iron)
    .box(6, 0, 0, 8, 2, 0, P.tyre).set(7, 1, 0, P.ironL).box(7, 3, 0, 7, 5, 0, P.ironD).box(3, 6, 0, 9, 6, 0, P.iron));
  {
    const v = new Vox();
    for (let x = 0; x <= 11; x++) v.box(x, 0, 0, x, 0, 3, x % 3 === 0 ? P.primerD : x & 1 ? P.canvas : P.canvasD);
    add('wing', v.box(0, 0, 0, 11, 0, 0, P.oak).box(11, 0, 1, 11, 0, 3, P.red), 0.1);
  }
  add('flight_controls', new Vox().box(2, 0, 0, 2, 3, 0, P.ironD).box(0, 4, 0, 4, 4, 0, P.oakD).box(0, 5, 0, 0, 6, 0, P.oakD).box(4, 5, 0, 4, 6, 0, P.oakD)
    .set(2, 4, 0, P.brassL).box(0, 0, 1, 1, 0, 1, P.iron).box(3, 0, 1, 4, 0, 1, P.iron));
  add('fuel_tank', new Vox().box(0, 0, 0, 6, 2, 3, P.ironL).box(0, 0, 0, 6, 0, 3, P.ironD).box(1, 0, 0, 1, 2, 3, P.iron).box(5, 0, 0, 5, 2, 3, P.iron)
    .set(3, 3, 1, P.brass).set(3, 3, 2, P.brass));
  add('propeller', new Vox().box(1, 0, 0, 2, 7, 0, P.brass).box(-2, 3, 0, 5, 4, 0, P.brass).box(1, 3, 0, 2, 4, 1, P.brassL).box(1, 3, -1, 2, 4, -1, P.iron));
  {
    // four long blades crossed on a hub, with red tips
    const v = new Vox().box(-9, 0, -1, 8, 0, 0, P.ironD).box(-1, 0, -9, 0, 0, 8, P.ironD).box(-1, 1, -1, 0, 1, 0, P.brassL);
    for (const [x, z] of [[-9, -1], [-9, 0], [8, -1], [8, 0], [-1, -9], [0, -9], [-1, 8], [0, 8]]) v.set(x, 0, z, P.redL);
    add('rotor', v, 0.08);
  }
  add('landing_skids', new Vox().box(0, 0, 0, 10, 0, 0, P.ironD).set(11, 1, 0, P.ironD).box(0, 0, 4, 10, 0, 4, P.ironD).set(11, 1, 4, P.ironD)
    .set(2, 1, 0, P.iron).set(2, 1, 4, P.iron).set(8, 1, 0, P.iron).set(8, 1, 4, P.iron).box(2, 2, 1, 2, 2, 3, P.iron).box(8, 2, 1, 8, 2, 3, P.iron), 0.1);
}

// ---- treasure: iron-bound, with gold showing; weed and barnacles on the one from the seabed ----
function treasure(wood, band, { open = false, weed = false } = {}) {
  const v = new Vox().box(-3, 0, -2, 3, 3, 1, wood);
  for (const x of [-3, 0, 3]) v.box(x, 0, -2, x, 3, 1, band);
  if (open) {
    // the lid thrown back against its hinges, nothing left inside
    v.box(-2, 3, -1, 2, 3, 0, 0x2a2018).box(-3, 4, -3, 3, 6, -3, wood);
    for (const x of [-3, 0, 3]) v.box(x, 4, -3, x, 6, -3, band);
  } else {
    v.box(-3, 4, -2, 3, 4, 1, wood).box(-2, 5, -2, 2, 5, 1, wood);
    for (const x of [-3, 0, 3]) v.box(x, 4, -2, x, 4, 1, band);
    v.box(-1, 5, -2, 1, 5, 1, band).box(-1, 3, 2, 0, 4, 2, P.brassL); // strap and lock
    v.set(-4, 0, 1, P.brassL).set(4, 0, -1, P.brassL).set(3, 0, 2, P.brassL); // a few coins spilt beside it
  }
  if (weed) v.box(-3, 4, 1, -3, 6, 1, 0x4f8a4a).box(2, 5, -2, 2, 7, -2, 0x4f8a4a).set(1, 4, 2, 0xe8e0d0).set(-2, 2, 2, 0xe8e0d0).set(3, 2, -1, 0xe8e0d0);
  return v.build(0.14);
}

// A moving part, built where it sits on the vehicle (the renderer moves it to turn about its pivot).
// It is built raised clear of the ground and set back down, so it keeps the underside a body
// standing on the ground leaves out: a wheel's tread shows that face as it turns.
const RAISE = 64;
function buildPart(vox, size) {
  const raised = new Vox();
  for (const [x, y, z, hex] of vox.m.values()) raised.set(x, y + RAISE, z, hex);
  const built = raised.build(size, { center: false, jitter: 0.04 });
  for (let i = 1; i < built.pos.length; i += 3) built.pos[i] -= RAISE * size;
  return built;
}

// One step of a vehicle's build: the body, and its moving parts as `rig` ({model, kind, axis,
// pivot in metres, rate, radius in metres, side}) when it has any. A tread is its `frames` instead,
// `step` metres of ground apart; its model is the first of them, the tracks at rest.
function buildVehicle(shape, done, size) {
  const rig = [], body = shape(done, rig);
  const model = body.build(size, { center: false, jitter: 0.04 });
  if (rig.length) {
    model.rig = rig.map(({ vox, frames, pivot, radius, step, ...rest }) => {
      const built = frames ? { frames: frames.map((f) => f.build(size, { center: false, jitter: 0.04 })), step: step * size } : { model: buildPart(vox, size) };
      return { ...rest, model: built.frames?.[0], ...built, pivot: pivot.map((c) => c * size), ...(radius ? { radius: radius * size } : {}) };
    });
  }
  if (model.src) model.src.vox = shape(done); // the export script keeps the whole sculpture, moving parts and all
  return model;
}

// The small copy carried in the hand: no longer than ITEM_LENGTH from end to end, however long the
// real thing (a helicopter's rotor reaches well past its nose).
const ITEM_SIZE = 0.05, ITEM_LENGTH = 1.9;
function buildItem(vox) {
  let lo = Infinity, hi = -Infinity;
  for (const [x] of vox.m.values()) {
    lo = Math.min(lo, x);
    hi = Math.max(hi, x + 1);
  }
  return vox.build(Math.min(ITEM_SIZE, ITEM_LENGTH / (hi - lo)));
}

export function addVehicleModels(m) {
  for (const [kind, shape] of Object.entries(SHAPES)) {
    // each kind has its own voxel size, so that the finished thing is as long as the real one
    const steps = VEHICLES[kind].parts.length, size = VEHICLES[kind].modelSize;
    for (let done = 0; done < steps; done++) m.later(kind + '@' + done, () => buildVehicle(shape, done, size));
    m.later(kind, () => buildVehicle(shape, steps, size));
    // the same things small enough to carry: the finished vehicle, and the bare frame it starts as
    m.later(kind + '#item', () => buildItem(shape(steps)));
    m.later(VEHICLES[kind].frame, () => buildItem(shape(0)));
  }
  parts(m);
  const wood = (x, y, z) => [P.oak, P.oakL, P.oak, P.oakD][(x * 3 + y * 5 + z * 7 + 40) % 4];
  const soaked = (x, y, z) => [0x4d4a3a, 0x5a5644, 0x454334][(x * 3 + y * 5 + z * 7 + 40) % 3];
  m.later('treasure_chest', () => treasure(wood, P.ironD));
  m.later('sunken_chest', () => treasure(soaked, 0x3f5a52, { weed: true }));
  m.later('treasure_open', () => treasure(wood, P.ironD, { open: true }));
  // the better the tier, the brighter its bands: green, blue, violet, gold, rose, starlight
  CHEST_TIERS.forEach((tier, i) => {
    if (!i) return;
    m.later('treasure_chest@' + i, () => treasure(wood, tier.colour));
    m.later('sunken_chest@' + i, () => treasure(soaked, tier.colour, { weed: true }));
  });
}
