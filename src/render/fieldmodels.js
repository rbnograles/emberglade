import { Vox } from './voxel.js';
import { addAnimalModels } from './animals.js';
import { addCreatureModels } from './creatures.js';
import { minecraftOreCube } from './models.js';
import { hash2 } from '../core/noise.js';

const shale = 0x4b4954, bone = 0xf5e7cd, eye = 0x282338, bark = 0x73472f;

// The pictures on the journal and bag buttons, sculpted like everything else and photographed the way
// item icons are. Few shapes, strong contrast: they are seen about forty pixels across.
function buttonModels(m) {
  // a leather-bound book standing closed: dark spine, cream pages, a gold ember on the cover and a ribbon
  const leather = 0xa8432f, spine = 0x6e2a1e, page = 0xf6ecd2, gold = 0xf2c94c;
  const book = new Vox().box(-4, 0, -2, 4, 11, 1, leather).box(-3, 1, -1, 4, 11, 0, page).box(-4, 0, -2, -3, 11, 1, spine);
  book.box(-4, 3, -2, -3, 3, 1, gold).box(-4, 8, -2, -3, 8, 1, gold); // bands on the spine
  book.box(0, 4, 1, 2, 7, 1, gold).box(1, 8, 1, 1, 8, 1, gold).box(1, 3, 1, 1, 3, 1, gold).box(1, 5, 1, 1, 6, 1, 0xff8a3a); // the ember
  for (const [x, y] of [[4, 11], [4, 0], [-2, 11], [-2, 0]]) book.set(x, y, 1, gold); // corner pieces
  book.box(2, -3, -1, 2, 0, 0, 0xd8443c).set(2, -4, 0, 0xd8443c); // the ribbon that keeps your place
  m.set('icon_chronicle', book.refine().build(0.05));
  // a traveller's pack: a round leather body under a darker flap, a brass buckle, side pockets and a bedroll
  const hide = 0xb8763a, flap = 0x7a4a24, strap = 0x4a2c16, brass = 0xf2c94c;
  const pack = new Vox().blob(0, 5, 0, 5.2, 5.2, 3.6, hide, 0.05, 71);
  pack.box(-5, 7, -3, 4, 10, 3, flap).box(-4, 5, 3, 3, 7, 3, flap).box(-3, 4, 3, 2, 4, 3, flap); // the flap folds down over the front
  pack.box(-1, 1, 3, 0, 4, 3, strap).box(-2, 3, 4, 1, 5, 4, brass).box(-1, 4, 4, 0, 4, 4, strap); // strap and buckle
  pack.box(5, 1, -2, 6, 4, 1, flap).box(-7, 1, -2, -6, 4, 1, flap); // side pockets
  pack.box(-5, 11, -2, 4, 12, 1, 0x5f8f6a).box(-6, 11, -2, -6, 12, 1, 0xf6ecd2).box(5, 11, -2, 5, 12, 1, 0xf6ecd2); // a bedroll tied on top
  pack.box(-3, 11, -2, -3, 13, 1, strap).box(2, 11, -2, 2, 13, 1, strap);
  m.set('icon_bag', pack.refine().build(0.05));
}

export function addFieldModels(m) {
  addAnimalModels(m);
  addCreatureModels(m);
  buttonModels(m);
  /**
   * Minecraft-sized `1 × 1 × 1` cubic ore blocks for overworld, cave, and harsh-biome deposits.
   *
   * How: Builds `rock_coal`, `rock_copper`, `rock_iron`, `rock_silver`, and `rock_gold` via
   * `minecraftOreCube()` (`8×8×8` at `0.125` = exact `1.0 × 1.0 × 1.0` cube) using stone or
   * deep-slate matrices with distinct mineral vein patterns, plus `rock_rime` (packed blue ice
   * block + 2-voxel frost spire) and `rock_ember` (blackstone magma cube + glowing fissures).
   * Why: Replaces non-grid rounded ore blobs (`0.19..0.21`) with true Minecraft ore block sizes
   * and unmistakable mineral readability across surface biomes, caves, and dungeons.
   * Benefits:
   * - Exact `1.0 × 1.0` cubic footprints matching `MC_DIMENSIONS` and terrain block grids.
   * - Consistent mineral color coding across overworld outcrops and underground vein blocks.
   */
  const deepSlate = [0x4c4f57, 0x585c65, 0x40434a];
  m.set('rock_coal', minecraftOreCube(0x25262e, { seed: 11 }));
  m.set('rock_copper', minecraftOreCube(0xe07e3c, { accent2: 0x5ca38f, seed: 12 }));
  m.set('rock_iron', minecraftOreCube(0xc99c7c, { accent2: 0x8a523e, seed: 13 }));
  m.set('rock_silver', minecraftOreCube(0xe2ebf5, { base: deepSlate, accent2: 0xffffff, seed: 14 }));
  m.set('rock_gold', minecraftOreCube(0xf2c94c, { base: deepSlate, accent2: 0xfff099, seed: 15 }));
  // Sunken stone stairwell descending into Floor 1 (walkable rim + descending dark steps + rune glow)
  const stairwellVox = (glow, rim = 0x585d6b) => new Vox()
    .box(-4,0,-4,4,2,-3,rim).box(-4,0,3,4,2,4,rim).box(-4,0,-3,-3,2,3,rim)
    .box(2,0,-2,4,1,2,0x434754).box(0,0,-2,1,1,2,0x323540).box(-2,0,-2,-1,0,2,0x1d1b29)
    .box(-3,0,-2,-2,0,2,glow).set(-4,3,-4,0xf2c94c).set(-4,3,4,0xf2c94c).set(4,3,-4,glow).set(4,3,4,glow)
    .build(0.11);
  m.set('dungeon_gate', stairwellVox(0x9a6fe0, 0x565b69));
  m.set('dungeon_stairs_down', stairwellVox(0xff4a6a, 0x4b4e5c));
  m.set('dungeon_stairs_up', new Vox()
    .box(-3,0,-3,3,2,3,0x585d6b).box(-2,3,-3,3,5,2,0x686e7e).box(-1,6,-2,3,8,1,0x798092)
    .box(0,9,-1,3,11,0,0x8d95a8).set(2,12,0,0xffe27a).set(-3,3,3,0x7fe9f5)
    .build(0.11));
  m.set('dungeon_exit', new Vox()
    .box(-2,0,-2,2,1,2,0x4a4e5c).box(-1,2,-1,1,5,1,0x686e7e).box(-3,6,-3,3,7,3,0xf2c94c)
    .box(-2,8,-2,2,10,2,0x5ce1e6).box(-1,11,-1,1,13,1,0xc8f8ff).set(0,14,0,0xffffff)
    .build(0.11));
  m.set('dungeon_waystone', new Vox()
    .box(-3,0,-3,3,1,3,0x434754).box(-2,2,-2,2,10,2,0x5a6070).box(-1,11,-1,1,13,1,0x6d7487)
    .box(0,4,-2,0,9,2,0x7fe9f5).box(-2,6,0,2,7,0,0xf2c94c).set(0,14,0,0x7fe9f5)
    .build(0.11));
  // Watcher and fortress flags share a stone stand but fly their own colors.
  const banner = (cloth) => new Vox()
    .box(-3,0,-3,3,1,3,0x4a4e5c).box(-2,2,-2,2,3,2,0x5e6372)
    .box(0,4,0,0,15,0,0x6e4f34).box(-1,14,0,4,14,0,0xf2c94c)
    .box(1,7,0,4,13,0,cloth).box(2,9,0,3,11,0,0xf2c94c).set(0,16,0,0xffd24a)
    .build(0.11);
  m.set('fortress_banner', banner(0xc92a3b));
  m.set('camp_flag', banner(0x1c8f89));
  // the Sunken Colosseum's gong: a bronze disc hung in a dark timber frame on a stone step
  m.set('arena_gong', new Vox()
    .box(-5,0,-2,5,1,2,0x6b7182).box(-5,2,-1,-4,15,0,0x4a3424).box(4,2,-1,5,15,0,0x4a3424)
    .box(-6,16,-1,6,17,0,0x3a2a1e).box(-1,13,0,1,15,0,0x2b2b2b)
    .blob(0,8,0,3.6,3.6,0.6,0xc8913a,0).box(-1,7,0,1,9,0,0xf2c94c).set(0,8,-1,0x8a5a22)
    .build(0.11));
  m.set('watcher_cairn', new Vox()
    .box(-3,0,-3,3,1,3,0x585d6b).box(-2,2,-2,2,6,2,0x6b7182).box(-1,7,-1,1,11,1,0x7b8294)
    .box(0,8,-2,0,10,2,0xf2c94c).box(-2,8,0,2,10,0,0x5ce1e6).set(0,12,0,0xffd24a)
    .build(0.11));
  // Minecraft Packed Blue Ice & Blackstone Magma ore cubes (1x1x1 base + crisp frost/ember crest)
  m.set('rock_rime', new Vox()
    .box(-4, 0, -4, 3, 7, 3, (x, y, z) => (hash2(x * 7 + y, z * 5, 81) < 0.28 ? 0xcdf6ff : (x + y + z) & 1 ? 0x8fd2e8 : 0x72b6d6))
    .box(-2, 8, -2, 0, 9, 0, 0xbfefff).box(1, 8, 1, 2, 8, 2, 0xd8fbff)
    .build(0.125, { center: false, bottom: true }));
  m.set('rock_ember', new Vox()
    .box(-4, 0, -4, 3, 7, 3, (x, y, z) => {
      const fissure = ((x + y * 2) & 3) === 0 && hash2(x * 5 + y, z * 7, 83) < 0.55;
      return fissure ? (hash2(x, y + z, 84) < 0.45 ? 0xffb03a : 0xf06424) : (x + z) & 1 ? 0x3b353c : 0x4c444e;
    })
    .box(-2, 8, -2, 1, 8, 1, (x, y, z) => ((x + z) & 1 ? 0xff8c32 : 0x4c444e))
    .build(0.125, { center: false, bottom: true }));
  m.set('weather_cairn',new Vox().box(-4,0,-3,4,1,3,0x75878c).box(-3,2,-2,3,4,2,0x9eafb0)
    .box(-2,5,-2,2,7,2,0x82979f).box(-2,8,-1,1,9,1,bone).box(-1,10,0,0,14,0,bark)
    .box(0,12,0,4,14,0,0x63a9c1).box(4,12,0,5,12,0,bone).build(0.19));
  m.set('kiln_ruin',new Vox().box(-4,0,-3,4,1,3,shale).box(-4,2,-3,-3,6,3,0x785b55)
    .box(3,2,-3,4,6,3,0x785b55).box(-3,2,-3,3,6,-2,0x5c4d52).box(-4,7,-3,4,8,3,0x9a715e)
    .box(-3,9,-2,0,12,0,shale).box(-2,2,-1,2,2,1,0xfc9852).build(0.21));
}

export function addFieldItemModels(m) {
  m.set('egg',new Vox().blob(0,2.3,0,2.3,2.6,2.1,bone).set(-1,2,1,0xd2b38d).build(0.1));
  m.set('omelet',new Vox().blob(0,1,0,3.5,1.2,2.6,0xf0b357).box(-1,2,-1,1,2,0,0xf9d789).set(2,2,0,0x77a35b).build(0.1));
  m.set('fleece',new Vox().blob(0,2,0,3.3,2.5,2.5,0xe6dbc7).blob(2,1.5,0,1.8,1.5,2,0xd8c9b5).build(0.11));
  m.set('rimeglass',new Vox().box(-1,0,-1,1,3,1,0x90d7e8).box(0,4,-1,1,5,0,0xc5f0f6).build(0.11));
  m.set('emberglass',new Vox().box(-2,0,-1,1,2,1,0x593c46).box(-1,3,-1,1,4,0,0xac5842).set(0,4,1,0xfab15e).build(0.11));
  m.set('rime_pack',new Vox().blob(0,3,0,3,3.6,2.3,0x6c9ba7).box(-2,4,2,2,5,2,bone).set(0,4,3,0x98d9e9).build(0.1));
  m.set('ember_pike',new Vox().box(0,0,0,0,9,0,bark).box(-1,9,0,1,11,0,0xad5144)
    .box(0,12,0,1,13,0,0xf39245).set(1,14,0,0xf1c177).build(0.09));
}
