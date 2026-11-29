// Vehicles, their parts and treasure chests. Every vehicle is one sculpture per step of its build:
// 'boat@0' is the bare hull, 'boat@1' has the first part fitted, and 'boat' is the finished thing.
// All of them face +x and are modelled about the origin, so a part going on never shifts the rest.
//
// Scale: a tile is a metre, and a person here is about half a tile wide and a tile and a half tall.
// Each vehicle is sculpted in voxels of its own size (modelSize in vehicle-rules.js), chosen so the
// finished thing is its real length: a 2.2 m motorbike, a 4.5 m car, a 9 m aircraft.
import { Vox } from './voxel.js';
import { VEHICLES } from '../game/game.js';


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
};

// A wheel standing in the x-y plane, `wide` voxels thick from depth z, its hub at (cx, 2).
// Thick enough to show from above, which is where the camera mostly is.
function wheel(v, cx, z, wide = 2) {
  const z1 = z + wide - 1;
  return v.box(cx - 1, 0, z, cx, 3, z1, P.tyre).box(cx - 2, 1, z, cx + 1, 2, z1, P.tyre).box(cx - 1, 1, z, cx, 2, z1, P.ironL);
}

// ---- trail buggy: chassis, two wheeled axles, steam engine, steering wheel, seat ----
function buggy(done) {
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
      wheel(wheel(v, x, -5), x, 3);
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
function boat(done) {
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
    for (const z of [-4, 3]) v.box(-6, 5, z, 1, 5, z, P.honey).box(-8, 5, z, -7, 6, z, P.oakL).set(-2, 5, z, P.brass);
  }
  if (done >= 4) {
    // the thwart, a painted strake along each side and a lantern on the stem
    v.box(-6, 2, -3, -5, 2, 2, P.leather);
    for (let x = -9; x <= 5; x++) v.set(x, 3, -4, P.red).set(x, 3, 3, P.red);
    v.set(10, 6, 0, P.brass).set(10, 7, 0, P.lamp);
  }
  return v;
}

// ---- submarine: pressure hull, two ballast tanks, engine, propeller, rudder and fins, viewport ----
function submarine(done) {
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
    v.box(-15, 1, -1, -15, 8, 0, P.brass).box(-15, 4, -4, -15, 5, 3, P.brass).box(-15, 4, -1, -15, 5, 0, P.brassL);
  }
  if (done >= 4) v.box(-12, 0, -1, -10, 9, 0, P.red).box(-12, 4, -5, -10, 5, 4, P.redD);
  if (whole) {
    for (const x of [-2, 2, 6]) v.set(x, 5, -5, P.glassL).set(x, 5, 4, P.glassL); // portholes
    v.box(2, 14, 0, 2, 16, 0, P.ironD).set(3, 16, 0, P.glassL); // periscope
  }
  return v;
}

// ---- motorbike: a frame on two wheels, engine slung beneath, handlebars, saddle ----
function motorbike(done) {
  const v = new Vox();
  // the frame: a spine from the rear hub over the engine bay to the steering head, and a front fork
  v.box(-4, 3, -1, 2, 3, 0, P.red).box(-4, 2, -1, -4, 2, 0, P.ironD).box(-1, 1, -1, -1, 2, 0, P.ironD);
  v.box(3, 2, -1, 3, 5, 0, P.ironD).box(4, 1, -1, 4, 2, 0, P.ironD);
  if (done < 1) v.box(-1, 0, -2, -1, 0, 1, P.stone); // propped up until it has wheels
  if (done >= 1) wheel(wheel(v, -4, -1), 4, -1);
  if (done >= 2) {
    v.box(-2, 1, -1, 1, 2, 0, P.iron).box(-1, 1, -2, 0, 2, -2, P.ironL).box(-1, 1, 1, 0, 2, 1, P.ironL); // finned cylinders
    v.box(-6, 1, 1, -2, 1, 1, P.brass); // exhaust
  }
  if (done >= 3) v.box(3, 6, -3, 3, 6, 2, P.ironD).set(3, 6, -3, P.leather).set(3, 6, 2, P.leather).box(4, 4, -1, 4, 5, 0, P.lamp);
  if (done >= 4) v.box(-3, 4, -1, 0, 4, 0, P.leather).box(1, 4, -1, 2, 4, 0, P.redL).box(-6, 4, -1, -4, 4, 0, P.red).set(-7, 4, -1, P.redL).set(-7, 4, 0, P.redL);
  return v;
}

// ---- motor car: a long chassis, two axles, engine under a bonnet, two rows of seats, coachwork, lamps ----
function car(done) {
  const v = new Vox();
  v.box(-10, 2, -3, 9, 2, -3, P.ironD).box(-10, 2, 2, 9, 2, 2, P.ironD);
  for (const x of [-10, -5, 0, 5, 9]) v.box(x, 2, -3, x, 2, 2, P.iron);
  v.box(-9, 3, -3, 3, 3, 2, (x) => (x & 1 ? P.oak : P.oakL)).box(4, 3, -3, 9, 3, 2, P.oakD);
  if (done < 1) for (const [x, z] of [[-9, -3], [-9, 2], [8, -3], [8, 2]]) v.box(x, 0, z, x, 1, z, P.stone);
  if (done >= 1) {
    for (const x of [-6, 6]) {
      v.box(x - 1, 1, -3, x - 1, 1, 2, P.iron);
      wheel(wheel(v, x, -5), x, 3);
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

// ---- tractor: a spine, small wheels in front and tall ones behind, engine and stack, wheel, seat ----
function tractor(done) {
  const v = new Vox();
  v.box(-6, 4, -1, 7, 5, 0, P.ironD).box(-6, 5, -2, 1, 5, 1, P.iron); // the spine, and a footplate behind the engine
  if (done < 1) v.box(5, 0, -1, 5, 3, 0, P.stone);
  if (done < 2) v.box(-4, 0, -1, -4, 3, 0, P.stone);
  if (done >= 1) {
    v.box(4, 2, -3, 4, 2, 2, P.iron).box(4, 3, -1, 4, 3, 0, P.iron);
    wheel(wheel(v, 5, -5), 5, 3);
  }
  if (done >= 2) {
    v.box(-3, 4, -3, -3, 4, 2, P.iron);
    bigWheel(bigWheel(v, -3, -5), -3, 3);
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

// ---- tank: a hull, two tracks, two engines, armor all round, a turret and its gun ----
function tank(done) {
  const v = new Vox();
  const whole = done >= 5; // bare iron in primer until the gun is on, then painted
  const [dark, mid, light] = whole ? [P.oliveD, P.olive, P.oliveL] : [P.primerD, P.primer, P.primerL];
  v.box(-9, 2, -4, 8, 4, 3, mid).box(-9, 5, -4, 8, 5, 3, light).box(9, 2, -4, 9, 3, 3, dark);
  if (done < 1) for (const [x, z] of [[-8, -4], [-8, 3], [7, -4], [7, 3]]) v.box(x, 0, z, x, 1, z, P.stone);
  if (done >= 1) {
    for (const z of [-6, 4]) {
      v.box(-8, 0, z, 7, 0, z + 1, P.tyre).box(-10, 1, z, 9, 2, z + 1, P.tyre).box(-9, 3, z, 8, 3, z + 1, P.tyre);
      for (let x = -8; x <= 8; x += 3) v.box(x, 1, z, x, 2, z + 1, P.ironL); // road wheels showing through
    }
  }
  if (done >= 2) {
    v.box(-8, 6, -3, -4, 6, 2, (x) => (x & 1 ? P.ironD : P.iron));
    v.box(-10, 4, -3, -10, 5, -3, P.brass).box(-10, 4, 2, -10, 5, 2, P.brass);
  }
  if (done >= 3) {
    // skirts over both tracks, a plate across the nose and one across the tail
    for (const z of [-6, 4]) v.box(-10, 4, z, 9, 4, z + 1, dark);
    v.box(9, 4, -4, 10, 5, 3, dark).box(-10, 2, -2, -10, 3, 1, dark);
  }
  if (done >= 4) {
    v.box(-3, 6, -3, 3, 8, 2, mid).box(-2, 6, -4, 2, 8, 3, mid).box(-2, 9, -2, 2, 9, 1, light);
    v.box(-1, 10, -1, 0, 10, 0, P.ironD).set(2, 9, -3, P.glass);
  }
  if (done >= 5) v.box(4, 7, -1, 12, 7, 0, P.ironD).box(13, 6, -1, 13, 8, 0, P.ironD).box(13, 7, -2, 13, 7, 1, P.ironD).box(4, 6, -1, 4, 8, 0, dark);
  return v;
}

// ---- light aircraft: an airframe, landing gear, two wings, engine, propeller, controls, fuel tank, seat ----
// A high-wing single-engine tourer, nine metres from spinner to rudder and eleven across the wings.
function aircraft(done) {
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
    // spinner and a two-bladed propeller
    v.box(16, 4, -1, 16, 5, 0, P.brass).box(17, 4, -1, 17, 5, 0, P.brassL);
    v.box(16, 6, -1, 16, 9, -1, P.oakD).box(16, 0, 0, 16, 3, 0, P.oakD).set(16, 10, -1, P.brassL).set(16, 0, 0, P.brassL);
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

const SHAPES = { trail_cart: buggy, boat, submarine, motorbike, car, tractor, tank, plane: aircraft };

// ---- the parts as you carry them ----
function parts(m) {
  const add = (id, v, size = 0.11) => m.set(id, v.build(size));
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

export function addVehicleModels(m) {
  const build = (v, size) => v.build(size, { center: false, jitter: 0.04 });
  for (const [kind, shape] of Object.entries(SHAPES)) {
    // each kind has its own voxel size, so that the finished thing is as long as the real one
    const steps = VEHICLES[kind].parts.length, size = VEHICLES[kind].modelSize;
    for (let done = 0; done < steps; done++) m.set(kind + '@' + done, build(shape(done), size));
    m.set(kind, build(shape(steps), size));
    // the same things small enough to carry: the finished vehicle, and the bare frame it starts as
    m.set(kind + '#item', shape(steps).build(0.05));
    m.set(VEHICLES[kind].frame, shape(0).build(0.05));
  }
  parts(m);
  const wood = (x, y, z) => [P.oak, P.oakL, P.oak, P.oakD][(x * 3 + y * 5 + z * 7 + 40) % 4];
  const soaked = (x, y, z) => [0x4d4a3a, 0x5a5644, 0x454334][(x * 3 + y * 5 + z * 7 + 40) % 3];
  m.set('treasure_chest', treasure(wood, P.ironD));
  m.set('sunken_chest', treasure(soaked, 0x3f5a52, { weed: true }));
  m.set('treasure_open', treasure(wood, P.ironD, { open: true }));
}
