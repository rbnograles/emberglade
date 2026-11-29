import { ROOF_COURSES, SPIRES } from '../world/castle-roofs.js';
import { Vox } from './voxel.js';

const oak = 0xa16a42, edge = 0x624332, honey = 0xd8a467, iron = 0x6b7481, brass = 0xd08a50;
const brick = (x, y, z) => [0xa75a44, 0xb86e50, 0xc17a5a][Math.abs(x + (y >> 1) + z) % 3];

function legs(v, width, depth, height) {
  for (const x of [0, width]) for (const z of [0, depth]) v.box(x, 0, z, x, height, z, edge);
  return v;
}

export function homesteadModels(m) {
  const add = (id, vox, size = 0.125) => m.set(id, vox.build(size));
  // A ridged roof and a flight of stairs in each of the three building materials. The stairs rise
  // toward +x and are a whole storey tall (twelve voxels), in eight treads.
  const families = [
    ['roof', 'stairs', [0x984d3e, 0xb5634f, 0xa85644], [oak, honey]],
    ['slate_roof', 'stone_stairs', [0x5f6b7a, 0x6f7c8c, 0x566170], [0x9a9fa6, 0x8b9098]],
    ['tile_roof', 'brick_stairs', [0xc9603f, 0xd9744e, 0xb85436], [0xa75a44, 0xc17a5a]],
  ];
  for (const [roofId, stairsId, tiles, treads] of families) {
    const roof = new Vox(), stairs = new Vox();
    for (let x = 0; x < 8; x++) {
      const rise = Math.min(x, 7 - x);
      roof.box(x, rise, 0, x, rise + 1, 7, (a, b, z) => tiles[(x + (z >> 1)) % 3]);
      stairs.box(x, 0, 0, x, Math.round((x + 1) * 1.5) - 1, 7, treads[x % 2]);
    }
    add(roofId, roof);
    add(stairsId, stairs);
  }
  // castle steps: half a storey in four deep treads, cut twice as fine as the rest so each tread is even
  const steps = new Vox();
  for (let t = 0; t < 4; t++) steps.box(t * 4, 0, 0, t * 4 + 3, t * 3 + 2, 15, t % 2 ? 0x8b9098 : 0x9a9fa6);
  add('stone_steps', steps, 0.0625);
// ---- castle pieces ----
  const stone = (x, y, z) => [0x9a9fa6, 0xa8adb4, 0x8b9098][Math.abs(x * 3 + y * 5 + z * 7) % 3];
  // battlement: a low parapet with one tooth, so a row of them reads as crenellations from any side
  // Cut on the same grid as a wall, so the faces it presses against its neighbours can be left out.
  m.set('battlement', new Vox().box(0, 0, 0, 3, 1, 3, stone).box(1, 2, 1, 2, 3, 2, stone).box(0, 1, 0, 3, 1, 3, 0xb8bdc4).build(0.25, { ysize: 0.28 }));
  // spire: a tall cone that caps a round tower (radius 1 is three tiles across, 3 is seven), with a
  // pennant at its tip. The wider ones have an oak band round the eave.
  const SPIRE_LOOK = {
    '': [[0x4f5f78, 0x5f7090, 0x44526a], 0xd9432f],
    _red: [[0xb85436, 0xc9603f, 0xa54a30], 0x3d7fbd],
    _teal: [[0x3f9a8a, 0x52b09e, 0x347f72], 0xe0b040],
  };
  for (const { id, colour, radius } of SPIRES) {
    const [tiles, flag] = SPIRE_LOOK[colour], v = new Vox(), R = 4 * radius + 3, H = [22, 30, 40][radius - 1];
    for (let y = 0; y < H; y++) {
      const r = R * (1 - y / H) + 0.7;
      for (let z = -R - 1; z <= R; z++) for (let x = -R - 1; x <= R; x++) {
        const d = Math.hypot(x + 0.5, z + 0.5);
        if (d <= r) v.set(x, y, z, y === 0 ? 0x3a4456 : radius > 1 && y < 3 ? oak : tiles[(y + ((x + z) >> 1) + 60) % 3]);
      }
    }
    v.box(-1, H, -1, 0, H + 1, 0, 0x6b7481).box(0, H + 2, 0, 0, H + 6, 0, 0x6b7481).box(1, H + 4, 0, 3, H + 6, 0, flag).set(4, H + 5, 0, flag);
    add(id, v, 0.25);
  }
  // a tall pitched roof, one tile deep per course: n rises toward +z, s falls away, the ridge joins them
  const slate = (x, y, z) => [0x4f5f78, 0x5f7090, 0x44526a][Math.abs(x + (y >> 1) * 2 + (z >> 1)) % 3];
  // Each tile spans eight voxels. Successive courses meet eight voxels higher.
  // The fill shows only where a roof ends in a gable: dark under slate, brick under clay, and boards
  // under shingles, so a cottage's gable reads as timber.
  const ROOF_LOOK = {
    castle: [slate, () => 0x403c39],
    clay: [(x, y, z) => [0xc9603f, 0xd9744e, 0xb85436][Math.abs(x + (y >> 1) * 2 + (z >> 1)) % 3], () => 0x8a4a33],
    shingle: [(x, y, z) => [0x8f5f38, 0xa06c40, 0x7f5330][Math.abs(x + (y >> 1) * 2 + (z >> 1)) % 3], (x, y) => (y % 2 ? 0xc8a06a : 0xb88f5c)],
  };
  // Four steps to the tile, like a stair of blocks: a whole castle of roofs stays light to draw.
  for (const { id, shape, tier, material } of ROOF_COURSES) {
    const v = new Vox(), [tile, fill] = ROOF_LOOK[material];
    for (let z = 0; z < 4; z++) for (let x = 0; x < 4; x++) {
      const ridge = Math.min(z, 3 - z);
      const rise = shape === 'slope' ? z : shape === 'corner' ? Math.min(x, z)
        : shape === 'ridge' ? ridge : Math.min(x, 3 - x, ridge);
      const top = tier * 4 + rise;
      v.box(x, 0, z, x, top, z, fill).set(x, top, z, tile);
    }
    add(id, v, 0.25);
  }
  add('stone_arch', new Vox().box(0, 0, 2, 0, 9, 5, stone).box(7, 0, 2, 7, 9, 5, stone)
    .box(0, 9, 2, 1, 10, 5, stone).box(6, 9, 2, 7, 10, 5, stone)
    .box(1, 10, 2, 6, 11, 5, stone).box(3, 10, 1, 4, 11, 6, 0xc2bdac));
  add('stone_pier', new Vox().box(0, 0, 0, 5, 1, 5, stone).box(1, 2, 1, 4, 9, 4, stone)
    .box(0, 10, 0, 5, 11, 5, stone));
  // a block of stone with a narrow opening through it, on a wall's grid so it sits flush in one
  const loop = new Vox().box(0, 0, 0, 3, 5, 3, stone);
  for (let y = 2; y <= 4; y++) for (let z = 0; z <= 3; z++) for (const x of [1, 2]) loop.m.delete(`${x},${y},${z}`);
  m.set('slit_window', loop.build(0.25, { jitter: 0.07 }));
  add('chart_table', legs(new Vox(), 6, 5, 3).box(0, 4, 0, 6, 4, 5, oak)
    .box(1, 5, 1, 5, 5, 4, 0xe9d19b).box(2, 5, 2, 4, 5, 2, 0x739aa0).set(4, 6, 3, brass));
  const RISE = 6;
  for (let k = 0; k < 3; k++) {
    for (const dir of ['n', 's']) {
      const v = new Vox();
      for (let z = 0; z < 8; z++) {
        const top = k * RISE + Math.floor(((dir === 'n' ? z : 7 - z) * RISE) / 8);
        v.box(0, 0, z, 7, top, z, 0x39424f).box(0, top, z, 7, top + 1, z, slate);
      }
      add('pitch_' + dir + k, v);
    }
  }
  {
    const v = new Vox();
    for (let z = 0; z < 8; z++) {
      const top = 3 * RISE + Math.min(z, 7 - z, 1);
      v.box(0, 0, z, 7, top, z, 0x39424f).box(0, top, z, 7, top + 1, z, slate);
    }
    add('pitch_ridge', v.box(0, 3 * RISE + 2, 3, 7, 3 * RISE + 3, 4, 0x2f3846));
  }
  add('brick_wall', new Vox().box(0, 0, 0, 3, 5, 3, brick), 0.25);
  // timber framing: oak posts at the corners and beams at the foot, the middle and the top, with
  // plaster between, so a row of them reads as one half-timbered front
  add('timber_wall', new Vox().box(0, 0, 0, 3, 5, 3, (x, y, z) => ((x === 0 || x === 3) && (z === 0 || z === 3)) || y === 0 || y === 3 || y === 5
    ? [0x5b3a24, 0x66432a][(x + y + z) % 2] : [0xeadfc6, 0xe0d3b6][(x * 3 + y + z) % 2]), 0.25);
  add('brick_floor', new Vox().box(0, 0, 0, 7, 0, 7, brick));
  add('window', new Vox().box(0, 0, 0, 7, 3, 2, oak).box(0, 4, 1, 0, 11, 1, edge)
    .box(7, 4, 1, 7, 11, 1, edge).box(0, 11, 0, 7, 11, 2, honey)
    .box(3, 4, 1, 3, 10, 1, honey).box(1, 7, 1, 6, 7, 1, honey));
  add('table', legs(new Vox(), 6, 4, 3).box(0, 4, 0, 6, 4, 4, honey));
  add('chair', legs(new Vox(), 3, 3, 2).box(0, 3, 0, 3, 3, 3, oak).box(0, 4, 0, 3, 6, 0, honey));
  const shelf = new Vox().box(0, 0, 0, 0, 8, 2, oak).box(7, 0, 0, 7, 8, 2, oak);
  for (const y of [0, 4, 8]) shelf.box(0, y, 0, 7, y, 2, honey);
  for (const y of [1, 5]) for (let x = 1; x < 6; x++) shelf.box(x, y, 1, x, y + x % 3, 2, [0x659b7d, 0xb3614c, 0x63799c][x % 3]);
  add('shelf', shelf);
  add('cabinet', new Vox().box(0, 0, 0, 6, 8, 3, edge).box(0, 1, 4, 2, 7, 4, oak)
    .box(4, 1, 4, 6, 7, 4, oak).set(2, 4, 5, brass).set(4, 4, 5, brass));
  add('lamp', new Vox().box(0, 0, 0, 2, 0, 2, edge).box(1, 1, 1, 1, 5, 1, brass)
    .box(0, 6, 0, 2, 8, 2, 0xffcd77).box(0, 9, 0, 2, 9, 2, edge));
  const planter = new Vox().box(0, 0, 0, 7, 2, 2, oak);
  for (const x of [1, 3, 6]) planter.box(x, 3, 1, x, 4, 1, 0x4f8254).set(x, 5, 1, x === 3 ? 0xffcc66 : 0xdc7d99);
  add('planter', planter);
  const gate = () => new Vox().box(0, 0, 0, 0, 6, 0, edge).box(7, 0, 0, 7, 6, 0, edge);
  add('gate', gate().box(1, 2, 0, 6, 2, 0, honey).box(1, 5, 0, 6, 5, 0, honey).box(3, 3, 0, 3, 4, 0, oak));
  add('gate_open', gate().box(0, 2, 1, 0, 2, 5, honey).box(0, 5, 1, 0, 5, 5, honey));
  add('irrigator', new Vox().box(0, 0, 0, 4, 5, 4, brass).box(1, 6, 1, 3, 6, 3, 0x74bfc5)
    .box(-1, 1, 2, 5, 1, 2, iron).box(2, 1, -1, 2, 1, 5, iron));
  for (const [id, days, color] of [['turnip', 2, 0xdfc5ae], ['pumpkin', 5, 0xdb813f]]) {
    for (let stage = 0; stage <= days; stage++) {
      const plant = new Vox().box(-1, 0, 0, 1, 0, 0, 0x628749).set(-1, 1, 0, 0x80a35b);
      if (stage > 0) {
        const radius = 1 + stage / days * 1.8;
        plant.blob(0, radius / 2, 0, radius, radius * 0.8, radius, stage === days ? color : 0x7eab60);
        plant.set(0, Math.ceil(radius), 0, 0x526b3a);
      }
      add(id + stage, plant);
    }
    m.set(id, m.get(id + days));
    add(id + '_seeds', new Vox().set(0, 0, 0, color).set(2, 0, 1, color).set(1, 0, 3, color));
  }
  // ---- more of the kitchen garden. Each crop has its own outline at every stage, so a field can be
  // read from above: corn stands tall, tomatoes climb stakes, carrots are tufts, potatoes low bushes. ----
  const LEAF = 0x628749, LEAF_L = 0x80a35b, LEAF_D = 0x4f6f3a, FOUR = [[-2, -2], [2, -2], [-2, 2], [2, 2]];
  // corn: a stalk that climbs a storey high, leaves to either side, and cobs once it is ripe
  for (let stage = 0; stage <= 4; stage++) {
    const v = new Vox(), tall = [1, 4, 7, 10, 12][stage];
    for (const [x, z] of FOUR) {
      v.box(x, 0, z, x, tall - 1, z, LEAF);
      for (let y = 2; y < tall; y += 3) v.set(x + (y % 2 ? 1 : -1), y, z, LEAF_L).set(x, y + 1, z + (y % 2 ? -1 : 1), LEAF_L);
      if (stage >= 3) v.set(x, tall, z, 0xe9dcae); // the tassel
      if (stage === 4) v.box(x + 1, 6, z, x + 1, 8, z, 0xf2c94c).set(x + 1, 5, z, LEAF_D).box(x - 1, 8, z, x - 1, 9, z, 0xf2c94c);
    }
    add('corn' + stage, v);
  }
  // carrot: feathery tops, and at the last an orange shoulder pushing out of the soil
  for (let stage = 0; stage <= 3; stage++) {
    const v = new Vox();
    for (const [x, z] of [...FOUR, [0, 0]]) {
      const ripe = stage === 3;
      if (ripe) v.box(x, 0, z, x, 0, z, 0xe8872e);
      const base = ripe ? 1 : 0, tall = [1, 2, 3, 3][stage];
      v.box(x, base, z, x, base + tall - 1, z, LEAF_L);
      if (stage >= 1) v.set(x + 1, base + tall - 1, z, LEAF).set(x - 1, base + tall - 1, z, LEAF);
      if (stage >= 2) v.set(x, base + tall - 1, z + 1, LEAF).set(x, base + tall - 1, z - 1, LEAF).set(x, base + tall, z, LEAF_L);
    }
    add('carrot' + stage, v);
  }
  // potato: a low, spreading bush; ripe, it flowers white and the tubers show at its foot
  for (let stage = 0; stage <= 3; stage++) {
    const v = new Vox().box(-1, 0, 0, 1, 0, 0, LEAF).set(0, 1, 0, LEAF_L);
    if (stage > 0) {
      const r = 1.4 + stage * 0.8;
      v.blob(-1, r * 0.45, -1, r, r * 0.6, r, LEAF, 0.35, 61).blob(1.5, r * 0.4, 1.5, r * 0.8, r * 0.55, r * 0.8, LEAF_D, 0.35, 62);
    }
    if (stage === 3) v.set(-3, 0, 2, 0xc9a66b).set(3, 0, -1, 0xc9a66b).set(0, 0, 3, 0xb8935a).set(-2, 3, -1, 0xffffff).set(1, 3, 1, 0xffffff).set(2, 2, -2, 0xf2e6ff);
    add('potato' + stage, v);
  }
  // tomato: a vine tied up a stake, hung with fruit that turns from green to red
  for (let stage = 0; stage <= 4; stage++) {
    const v = new Vox();
    for (const [x, z] of [[-2, -1], [2, 1]]) {
      const tall = [1, 3, 5, 7, 8][stage];
      if (stage >= 1) v.box(x, 0, z, x, Math.max(tall, 4) + 1, z, 0x9a7a4c); // the stake
      v.box(x + 1, 0, z, x + 1, tall - 1, z, LEAF);
      for (let y = 1; y < tall; y += 2) v.set(x + 2, y, z, LEAF_L).set(x + 1, y, z + (y % 4 === 1 ? 1 : -1), LEAF_L).set(x, y + 1, z - 1, LEAF_D);
      if (stage >= 3) {
        const fruit = stage === 4 ? 0xd9432f : 0x9fc45a;
        v.set(x + 2, 2, z + 1, fruit).set(x, 4, z + 1, fruit).set(x + 2, 5, z - 1, fruit).set(x + 1, 3, z - 1, stage === 4 ? 0xe85a3a : fruit);
      }
    }
    add('tomato' + stage, v);
  }
  // what comes off them, their seed, and what the fire makes of them
  add('carrot', new Vox().box(0, 0, 0, 0, 1, 0, 0xd9772a).box(0, 2, 0, 1, 4, 1, 0xe8872e).box(0, 5, 0, 1, 6, 1, 0xf09a3e)
    .box(0, 7, 0, 0, 9, 0, LEAF_L).set(1, 8, 1, LEAF).set(-1, 8, 0, LEAF).set(1, 7, 0, LEAF), 0.1);
  add('potato', new Vox().blob(0, 1.6, 0, 2.6, 1.8, 2.0, 0xc9a66b, 0.25, 63).set(1, 2, 2, 0x8a6a3c).set(-2, 1, 1, 0x8a6a3c).set(0, 3, -1, 0xdcc08a), 0.1);
  add('corn', new Vox().box(0, 0, 0, 1, 7, 1, (x, y, z) => ((x + y + z) % 3 ? 0xf2c94c : 0xe0b53a)).box(0, 8, 0, 1, 8, 1, 0xf7dd7a)
    .box(-1, 0, 0, -1, 4, 1, LEAF_L).box(2, 0, 0, 2, 3, 1, LEAF).box(0, 0, -1, 1, 2, -1, LEAF).set(0, 9, 0, 0xe9dcae), 0.1);
  add('tomato', new Vox().blob(0, 2, 0, 2.5, 2.2, 2.5, 0xd9432f, 0.12, 64).set(-1, 3, 1, 0xf08a70).box(0, 4, 0, 0, 5, 0, LEAF_D).set(1, 4, 0, LEAF).set(-1, 4, 0, LEAF).set(0, 4, 1, LEAF).set(0, 4, -1, LEAF), 0.1);
  for (const [id, color] of [['carrot', 0xe8872e], ['potato', 0xc9a66b], ['corn', 0xf2c94c], ['tomato', 0xd9432f]]) {
    add(id + '_seeds', new Vox().set(0, 0, 0, color).set(2, 0, 1, color).set(1, 0, 3, color).set(3, 0, 3, color));
  }
  add('roasted_corn', new Vox().box(0, 0, 0, 0, 2, 0, oak).box(-1, 3, -1, 0, 9, 0, (x, y, z) => ((x + y + z) % 3 ? 0xe0a53a : 0x7a4f24)).box(-1, 10, -1, 0, 10, 0, 0xf2c94c), 0.1);
  add('baked_potato', new Vox().blob(0, 1.6, 0, 2.7, 1.8, 2.1, 0x9a6a3c, 0.2, 65).box(-1, 3, 0, 1, 3, 0, 0xf3e6cc).set(0, 4, 0, 0xf2c94c), 0.1);
  add('vegetable_stew', new Vox().box(-2, 0, -2, 2, 0, 2, oak).box(-3, 1, -3, 3, 2, 3, honey).box(-2, 2, -2, 2, 2, 2, 0xb8552a)
    .set(-1, 2, -1, 0xe8872e).set(1, 2, 0, 0xc9a66b).set(0, 2, 1, 0xd9432f).set(-2, 2, 1, 0xe8872e).set(1, 2, -2, 0x80a35b), 0.1);
  add('saddle', new Vox().box(0, 0, 0, 5, 0, 4, 0x5f7a4a).box(1, 1, 1, 4, 1, 3, 0x8a5a34).box(1, 2, 1, 1, 3, 3, 0x6b3f24).box(4, 2, 2, 4, 2, 2, 0x6b3f24)
    .box(2, -0, -1, 2, 0, -1, 0x5c3a20).box(2, 0, 5, 2, 0, 5, 0x5c3a20).set(3, 2, 2, 0xf2c94c), 0.1);
  add('horse_armor', new Vox().box(0, 0, 0, 6, 3, 0, 0xb8433a).box(0, 0, 0, 6, 0, 0, 0xf2c94c).box(0, 4, 0, 6, 4, 0, 0x8a929b).box(6, 1, 0, 7, 5, 0, 0x8a929b)
    .box(7, 6, 0, 8, 7, 0, 0xa8b0b8).set(1, 2, 0, 0xf2c94c).set(4, 2, 0, 0xf2c94c), 0.1);
  add('parcel', new Vox().box(0, 0, 0, 5, 3, 4, (x, y, z) => ((x + z) % 3 ? 0xc9a56a : 0xb9955a))
    .box(0, 0, 2, 5, 3, 2, 0x8a5a34).box(2, 0, 0, 3, 3, 4, 0x8a5a34).box(2, 4, 2, 3, 4, 2, 0xb8433a), 0.1);
  const hull = () => new Vox().box(-5, 1, -2, 5, 1, 2, oak).box(-5, 2, -2, 5, 3, -2, honey)
    .box(-5, 2, 2, 5, 3, 2, honey).box(-5, 2, -1, -5, 3, 1, oak);
  add('hull', hull());
  add('oar', new Vox().box(0, 0, 0, 0, 7, 0, oak).box(-1, 6, 0, 1, 9, 0, honey));
  add('pressure_hull', new Vox().blob(0, 3, 0, 5, 3, 3, iron).box(-2, 5, -1, 2, 6, 1, brass));
  add('propeller', new Vox().box(0, 0, 0, 1, 6, 0, brass).box(-2, 2, 0, 3, 3, 0, brass).set(0, 3, 1, iron));
  const axle = (v, x) => v.box(x, 1, -3, x, 1, 3, iron)
    .box(x - 1, 0, -3, x + 1, 2, -3, edge).box(x - 1, 0, 3, x + 1, 2, 3, edge);
  add('axle', axle(new Vox(), 0));
  add('trail_cart', axle(axle(hull(), -3), 3).box(0, 3, -1, 1, 3, 1, 0x9b5140), 0.18);
}
