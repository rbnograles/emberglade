// Vehicles, their parts and treasure chests. Every vehicle is one sculpture per step of its build:
// 'boat@0' is the bare hull, 'boat@1' has the first part fitted, and 'boat' is the finished thing.
// All of them face +x and are modelled about the origin, so a part going on never shifts the rest.
//
// Scale: a person here is about half a tile wide and a tile and a half tall. One voxel is 0.16 of a
// tile, which keeps a wheel, an oar or a porthole a few voxels across at the game's camera distance.
import { Vox } from './voxel.js';
import { VEHICLES } from '../game/game.js';

const SIZE = 0.16;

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

const SHAPES = { trail_cart: buggy, boat, submarine };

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
  const build = (v, size = SIZE) => v.build(size, { center: false, jitter: 0.04 });
  for (const [kind, shape] of Object.entries(SHAPES)) {
    const steps = VEHICLES[kind].parts.length;
    for (let done = 0; done < steps; done++) m.set(kind + '@' + done, build(shape(done)));
    m.set(kind, build(shape(steps)));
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
