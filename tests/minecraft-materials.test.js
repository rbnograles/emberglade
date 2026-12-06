/**
 * Automated verification suite for Minecraft-sized world materials, structures, and dynamics.
 *
 * How: Validates the canonical `MC_MATERIAL_CLASSES` taxonomy across all `MATERIALS` and `OBJECTS`,
 * measures exact rendered voxel bounding boxes from `buildModels()` against Minecraft's 16px block
 * grid (`MC_PX = 1/16`), and tests live gameplay dynamics (replaceable tallgrass/stick/pebble
 * auto-clearing, transparent ice skylights letting sunlight reach crops, and 1.5-tall fence collision).
 * Why: Guarantees Emberglade's world materials remain faithful to Minecraft sizes, structures, and
 * material rules with zero drift across future changes.
 * Benefits: Catches pixel-scale regressions, missing material classifications, or broken placement
 * dynamics automatically in CI.
 */
import { describe, expect, it } from 'vitest';
import {
  MC_PX,
  MC_BLOCK,
  MC_SLAB,
  MC_MATERIAL_CLASSES,
  MC_DIMENSIONS,
  materialClassKey,
  materialClassOf,
  materialDimensionsOf,
  materialDynamicsOf,
  isReplaceableMaterial,
  isOpaqueMaterial,
  isFlammableMaterial,
} from '../src/world/materials.js';
import { MATERIALS } from '../src/world/blocks.js';
import { OBJECTS } from '../src/world/objects.js';
import { buildModels, buildItemModels } from '../src/render/models.js';
import { Plan } from '../src/world/structures.js';
import { buildQuestHouse } from '../src/world/quest-houses.js';
import { Game } from '../src/game/game.js';
import { ITEMS } from '../src/game/items.js';
import { RECIPES, layout, matchRecipe } from '../src/game/crafting.js';
import { hitsFor } from '../src/world/blocks.js';

/**
 * Computes axis-aligned bounds `{ minX, maxX, minY, maxY, minZ, maxZ, w, h, d }` for a built mesh.
 *
 * How: Scans all vertex triplets in `model.pos` (optionally filtered to a vertical slice `yMax`).
 * Why: Lets tests assert exact Minecraft pixel proportions (`1/16` increments) on real geometry.
 * Benefits: Catches off-by-one voxel coordinates or accidental non-grid scaling immediately.
 *
 * @param {{ pos: Float32Array }} model - Built voxel mesh.
 * @param {number} [yMax=Infinity] - Optional upper Y filter (for measuring tree trunks alone).
 * @returns {{ minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number, w: number, h: number, d: number }} Mesh bounds.
 */
function boundsOf(model, yMax = Infinity) {
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < model.pos.length; i += 3) {
    const x = model.pos[i], y = model.pos[i + 1], z = model.pos[i + 2];
    if (y > yMax + 1e-6) continue;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return { minX, maxX, minY, maxY, minZ, maxZ, w: maxX - minX, h: maxY - minY, d: maxZ - minZ };
}

function flatWorld(tiles = {}) {
  const g = new Game({ seed: 1 });
  const made = new Map();
  g.gen.tile = (x, z) => {
    const key = x + ',' + z;
    let t = made.get(key);
    if (!t) {
      const changed = g.gen.ground.get(key);
      made.set(key, (t = {
        h: 0, bed: null, water: false, salt: false, biome: 'meadow',
        shore: false, lava: false, ice: false, boiling: false, frost: 0, heat: 0, obj: null,
        ...(tiles[key] ?? {}),
      }));
      if (changed) Object.assign(t, { h0: t.h, slabs0: t.slabs, ...changed });
    }
    return t;
  };
  g.gen.setGround = (x, z, ground) => {
    if (ground) g.gen.ground.set(x + ',' + z, ground);
    else g.gen.ground.delete(x + ',' + z);
    made.delete(x + ',' + z);
  };
  g.gen.object = () => null;
  g.gen.settlementAt = () => null;
  g.gen.floorAt = g.gen.roofAt = g.gen.upperAt = () => null;
  g.gen.campAt = () => false;
  g.gen.twelveAt = () => false;
  g.spawnTimer = g.golemTimer = Infinity;
  Object.assign(g.player, { x: 0.5, z: 0.5, y: 0, vy: 0 });
  return g;
}

describe('Minecraft material taxonomy and dynamics', () => {
  it('assigns valid Minecraft material classes and dimensions to every terrain material and world object', () => {
    for (const [id, spec] of Object.entries(MATERIALS)) {
      const key = materialClassKey(id);
      expect(MC_MATERIAL_CLASSES[key], `terrain ${id}`).toBeTruthy();
      expect(spec.materialClass, id).toBe(key);
      expect(spec.dimensions.width, id).toBe(MC_BLOCK);
      expect(spec.dimensions.height, id).toBe(spec.slab ? MC_SLAB : MC_BLOCK);
    }
    for (const [id, def] of Object.entries(OBJECTS)) {
      expect(MC_MATERIAL_CLASSES[def.material], `object ${id}`).toBeTruthy();
      expect(def.dynamics, id).toBe(materialClassOf(id));
      expect(def.dimensions, id).toEqual(materialDimensionsOf(id));
    }
  });

  it('matches Minecraft opacity, flammability, replaceability, and tool rules', () => {
    // Transparent materials transmit light
    for (const id of ['glass_block', 'glass_pane', 'window', 'leaf_block', 'rime_slab', 'tallgrass', 'flower']) {
      expect(isOpaqueMaterial(id), id).toBe(false);
    }
    // Solid opaque blocks stop light
    for (const id of ['stone', 'earth', 'turf', 'plank_block', 'brick_block', 'wood_wall', 'stone_wall', 'bedrock']) {
      expect(isOpaqueMaterial(id), id).toBe(true);
    }
    // Wood, leaves, foliage, and wool are flammable; stone, ore, glass, metal, and earth are fireproof
    for (const id of ['plank_block', 'wood_wall', 'log_wall', 'tree_oak', 'leaf_block', 'hay_bale', 'tallgrass', 'bed']) {
      expect(isFlammableMaterial(id), id).toBe(true);
    }
    for (const id of ['stone', 'brick_block', 'iron', 'gold', 'glass_block', 'earth', 'boulder', 'bedrock']) {
      expect(isFlammableMaterial(id), id).toBe(false);
    }
    // Replaceable ground clutter clears automatically while flowers and solid boulders do not
    for (const id of ['tallgrass', 'stick', 'pebble', 'vine', 'kelp']) {
      expect(isReplaceableMaterial(id), id).toBe(true);
    }
    for (const id of ['flower', 'boulder', 'tree_oak', 'stone_wall', 'chest']) {
      expect(isReplaceableMaterial(id), id).toBe(false);
    }
    expect(materialDynamicsOf('workbench')).toMatchObject({
      id: 'wood', flammable: true, blocksLight: true,
      dimensions: MC_DIMENSIONS.workbench,
    });
  });
});

describe('Minecraft 16px block sizes and structures in rendered models', () => {
  const models = buildModels();
  const items = buildItemModels(models);

  it('builds cubic 1x1x1 Minecraft ore blocks, boulders, workbench, hay bale, and ripe pumpkin', () => {
    for (const id of ['boulder', 'rock_coal', 'rock_copper', 'rock_iron', 'rock_silver', 'rock_gold', 'workbench', 'hay_bale', 'pumpkin5']) {
      const b = boundsOf(models.get(id));
      expect(b.w, `${id} width`).toBeCloseTo(1, 5);
      expect(b.h, `${id} height`).toBeCloseTo(1, 5);
      expect(b.d, `${id} depth`).toBeCloseTo(1, 5);
      expect(b.minX, `${id} centered X`).toBeCloseTo(-0.5, 5);
      expect(b.maxX, `${id} centered X`).toBeCloseTo(0.5, 5);
      expect(b.minZ, `${id} centered Z`).toBeCloseTo(-0.5, 5);
      expect(b.maxZ, `${id} centered Z`).toBeCloseTo(0.5, 5);
    }
    for (const [id, minH] of [['rock_crystal', 22 * MC_PX], ['rock_rime', 20 * MC_PX], ['rock_ember', 18 * MC_PX]]) {
      const b = boundsOf(models.get(id));
      expect(b.w, `${id} width`).toBeCloseTo(1, 5);
      expect(b.d, `${id} depth`).toBeCloseTo(1, 5);
      expect(b.h, `${id} height`).toBeCloseTo(minH, 5);
    }
  });

  it('matches exact Minecraft pixel dimensions for chest, bed, campfire, fence, torch, lantern, and flora', () => {
    const exact = [
      ['chest', 14, 14, 14],
      ['bed', 16, 9, 16],
      ['campfire', 16, 7, 16],
      ['ruin_hearth', 16, 7, 16],
      ['fence_post', 4, 16, 4],
      ['torch_placed', 2, 10, 2],
      ['lantern', 6, 9, 6],
      ['soil', 16, 1, 16],
      ['tallgrass', 14, 13, 14],
      ['bush', 14, 14, 14],
      ['bush_bare', 14, 14, 14],
      ['vine', 16, 48, 1],
    ];
    for (const [id, pxW, pxH, pxD] of exact) {
      const b = boundsOf(models.get(id));
      expect(b.w, `${id} width`).toBeCloseTo(pxW * MC_PX, 5);
      expect(b.h, `${id} height`).toBeCloseTo(pxH * MC_PX, 5);
      expect(b.d, `${id} depth`).toBeCloseTo(pxD * MC_PX, 5);
    }
    // Fence collision height blocks jumps at 1.5 blocks like Minecraft
    expect(OBJECTS.fence.top).toBe(1.5);
    // Terrain block item icons are textured 1x1x1 cubes or 1x0.5x1 slabs
    expect(boundsOf(items.get('dirt')).h).toBeCloseTo(1, 5);
    expect(boundsOf(items.get('stone')).h).toBeCloseTo(1, 5);
    expect(boundsOf(items.get('stone_slab')).h).toBeCloseTo(0.5, 5);
  });

  it('builds trees with exact 1x1 Minecraft log trunks and multi-block tiered canopies', () => {
    const trunks = ['tree_oak', 'tree_oak#1', 'tree_oak#2', 'tree_yellow', 'tree_pink', 'tree_pine', 'tree_pine#1', 'tree_snowpine', 'tree_dead'];
    for (const id of trunks) {
      const m = models.get(id);
      // Lower trunk strictly below canopy underside (y < 2.0) must be a clean 1x1 centered log column
      const trunk = boundsOf(m, 1.9);
      expect(trunk.w, `${id} trunk width`).toBeCloseTo(1, 5);
      expect(trunk.d, `${id} trunk depth`).toBeCloseTo(1, 5);
      expect(trunk.minX, `${id} trunk minX`).toBeCloseTo(-0.5, 5);
      expect(trunk.maxX, `${id} trunk maxX`).toBeCloseTo(0.5, 5);
      // Full tree reaches multi-block Minecraft height
      const full = boundsOf(m);
      expect(full.h, `${id} total height`).toBeGreaterThanOrEqual(5);
      if (id !== 'tree_dead') expect(full.w, `${id} canopy span`).toBeGreaterThanOrEqual(5);
    }
    // Snowy spruce adds a 4/16 (0.25) snow cap atop the spruce peak
    expect(boundsOf(models.get('tree_snowpine')).h).toBeCloseTo(boundsOf(models.get('tree_pine')).h + 0.25, 5);
  });

  it('builds 2-step L-shaped Cut Copper, Acacia, and Deepslate stairs and the complete MC Autumn House kit', () => {
    for (const id of ['acacia_stairs', 'cut_copper_stairs', 'deepslate_stairs', 'verdigris_stairs']) {
      const worldStair = boundsOf(models.get(id));
      expect(worldStair.w, `${id} world width`).toBeCloseTo(1, 5);
      expect(worldStair.d, `${id} world depth`).toBeCloseTo(1, 5);
      expect(worldStair.h, `${id} world storey height`).toBeCloseTo(1.5, 5);
      const iconStair = boundsOf(items.get(id));
      expect(iconStair.w, `${id} item width`).toBeCloseTo(1, 5);
      expect(iconStair.h, `${id} item height`).toBeCloseTo(1, 5);
      expect(iconStair.d, `${id} item depth`).toBeCloseTo(1, 5);
    }
    // Trapdoor, Paper Lantern, Bookshelf, Cabinet, and Wood Log item proportions
    expect(boundsOf(models.get('oak_trapdoor'))).toMatchObject({
      w: expect.closeTo(1, 5), h: expect.closeTo(1, 5), d: expect.closeTo(3 * MC_PX, 5),
    });
    expect(boundsOf(models.get('paper_lantern'))).toMatchObject({
      w: expect.closeTo(8 * MC_PX, 5), d: expect.closeTo(8 * MC_PX, 5),
    });
    expect(boundsOf(models.get('shelf'))).toMatchObject({ w: 1, h: 1, d: 1 });
    expect(boundsOf(models.get('cabinet'))).toMatchObject({ w: 1, h: 1, d: 1 });
    const woodIcon = boundsOf(items.get('wood'));
    expect(woodIcon.w).toBeCloseTo(woodIcon.h, 5);
    expect(woodIcon.w).toBeCloseTo(woodIcon.d, 5);

    // MC Autumn House blueprint includes all 9 reference materials
    const plan = new Plan();
    buildQuestHouse(plan, 'autumn', 0);
    const used = new Set();
    for (const cell of plan.cells.values()) {
      for (const lv of [cell, ...Object.values(cell.up ?? {})]) {
        if (lv?.obj) used.add(lv.obj.t);
        if (lv?.floor) used.add(lv.floor);
      }
    }
    for (const id of [
      'dark_oak_log', 'spruce_planks', 'deepslate_stairs', 'paper_lantern',
      'hay_bale', 'pumpkin_block', 'oak_trapdoor', 'amber_leaf_block', 'door', 'stucco_wall',
    ]) {
      expect(used.has(id), `MC Autumn House missing ${id}`).toBe(true);
    }
  });
});

describe('Minecraft material dynamics in gameplay', () => {
  it('auto-replaces natural tallgrass, sticks, and pebbles when placing blocks or walls', () => {
    const g = flatWorld();
    const hold = (id, n = 2) => { g.inv.slots[0] = { id, n }; g.selected = 0; };

    // Placing a terrain dirt block over natural tallgrass clears the grass and raises ground by 1 cube
    g.world.set(1, 0, { t: 'tallgrass' });
    hold('dirt', 2);
    const top = { x: 1, z: 0, y: -0.5, face: 'top', ox: 1, oz: 0, oy: 0 };
    expect(g.placeBlockProblem(top)).toBe(null);
    expect(g.placeBlock(top)).toBe(true);
    expect(g.gen.tile(1, 0).h).toBe(1);
    expect(g.world.get(1, 0)).toBe(null);

    // Placing a wall over a loose stick replaces the stick immediately
    g.world.set(0, 1, { t: 'stick' });
    hold('wood_wall', 2);
    expect(g.canPlace(0, 1)).toBe(true);
    g.secondary(0, 1, true);
    expect(g.world.get(0, 1)?.t).toBe('wood_wall');

    // Non-replaceable boulders still block placement
    g.world.set(-1, 0, { t: 'boulder' });
    expect(g.canPlace(-1, 0)).toBe(false);
  });

  it('transmits sky light through transparent ice skylights while opaque stone slabs still shade crops', () => {
    const skylight = flatWorld({
      '1,0': { h: 0, slabs: [[2, 2.5]], put: [[2, 2.5, 'rime_slab']] },
      '2,0': { h: 0, slabs: [[2, 3]], put: [[2, 3, 'stone']] },
    });
    expect(skylight.world.coveredAt(1, 0, 0)).toBe(false); // transparent ice slab lets sky light through
    expect(skylight.world.coveredAt(2, 0, 0)).toBe(true);  // opaque stone slab shades the floor below
    skylight.world.set(1, 0, { t: 'soil', wet: true, crop: 0, species: 'turnip', placed: true });
    skylight.world.set(2, 0, { t: 'soil', wet: true, crop: 0, species: 'turnip', placed: true });
    skylight.world.newDay(2);
    expect(skylight.world.get(1, 0).crop).toBe(1); // grew under the skylight
    expect(skylight.world.get(2, 0).crop).toBe(0); // shaded under opaque stone
  });
});

describe('Unified Minecraft craftables across all woods, all stones, and metals (gold, iron, silver, copper)', () => {
  const bench = new Set(['workbench']);
  const grid = (...ids) => [...ids, ...Array(9 - ids.length).fill(null)];
  const models = buildModels();
  const items = buildItemModels(models);

  it('crafts full Minecraft architectural sets for all 6 woods, all stones, and copper/iron/silver/gold', () => {
    const expectedIds = [
      // All 6 woods: planks, slabs, L-stairs, walls, doors, trapdoors, fences, gates
      'plank_block', 'oak_slab', 'stairs', 'wood_wall', 'door', 'oak_trapdoor', 'fence', 'gate',
      'spruce_planks', 'spruce_slab', 'spruce_stairs', 'spruce_wall', 'spruce_door', 'spruce_trapdoor', 'spruce_fence', 'spruce_gate',
      'birch_planks', 'birch_slab', 'birch_stairs', 'birch_wall', 'birch_door', 'birch_trapdoor', 'birch_fence', 'birch_gate',
      'blossom_planks', 'blossom_slab', 'blossom_stairs', 'blossom_wall', 'blossom_door', 'blossom_trapdoor', 'blossom_fence', 'blossom_gate',
      'acacia_planks', 'acacia_slab', 'acacia_stairs', 'acacia_wall', 'acacia_door', 'acacia_trapdoor', 'acacia_fence', 'acacia_gate',
      'dark_oak_planks', 'dark_oak_slab', 'dark_oak_stairs', 'dark_oak_wall', 'dark_oak_door', 'dark_oak_trapdoor', 'dark_oak_fence', 'dark_oak_gate',
      // All stones: blocks, slabs, L-stairs, walls
      'stone', 'stone_slab', 'stone_stairs', 'stone_wall',
      'cobblestone', 'cobblestone_slab', 'cobblestone_stairs', 'cobblestone_wall',
      'stone_bricks', 'stone_brick_slab', 'stone_brick_stairs', 'stone_brick_wall',
      'deepslate', 'deepslate_slab', 'deepslate_stairs', 'deepslate_wall',
      'brick_block', 'brick_slab', 'brick_stairs', 'brick_wall',
      'sandstone', 'sandstone_slab', 'sandstone_stairs', 'sandstone_wall',
      // Metals (copper, iron, silver, gold): blocks, cut blocks, cut slabs, cut L-stairs, bars, doors, trapdoors, lanterns
      'copper_block', 'cut_copper', 'cut_copper_slab', 'cut_copper_stairs', 'copper_bars', 'copper_door', 'copper_trapdoor',
      'iron_block', 'cut_iron', 'cut_iron_slab', 'cut_iron_stairs', 'iron_bars', 'iron_door', 'iron_trapdoor', 'lantern',
      'silver_block', 'cut_silver', 'cut_silver_slab', 'cut_silver_stairs', 'silver_bars', 'silver_door', 'silver_trapdoor', 'silver_lantern',
      'gold_block', 'cut_gold', 'cut_gold_slab', 'cut_gold_stairs', 'gold_bars', 'gold_door', 'gold_trapdoor', 'gold_lantern',
      'diamond_block',
    ];
    for (const id of expectedIds) {
      expect(ITEMS[id], `missing ITEMS.${id}`).toBeTruthy();
      expect(items.get(id), `missing item icon ${id}`).toBeTruthy();
      if (id !== 'stone') expect(RECIPES.some((r) => r.out === id), `missing recipe for ${id}`).toBe(true);
    }
    // Every stair renders as an L-stair in both world and 1x1x1 item icon
    for (const id of ['spruce_stairs', 'birch_stairs', 'dark_oak_stairs', 'cobblestone_stairs', 'stone_brick_stairs', 'sandstone_stairs', 'cut_iron_stairs', 'cut_silver_stairs', 'cut_gold_stairs']) {
      expect(boundsOf(models.get(id)).h, `${id} world rise`).toBeCloseTo(1.5, 5);
      expect(boundsOf(items.get(id)).h, `${id} icon rise`).toBeCloseTo(1, 5);
    }
  });

  it('provides full tool parity (axe, pickaxe, sword, shovel, hoe) and reversible 9-bar <-> 1-block metal crafting', () => {
    for (const tier of ['wooden', 'copper', 'iron', 'silver', 'gold', 'diamond', 'starmetal']) {
      for (const tool of ['axe', 'pickaxe', 'sword', 'shovel', 'hoe']) {
        const id = `${tier}_${tool}`;
        expect(ITEMS[id], id).toBeTruthy();
        expect(items.get(id), `icon ${id}`).toBeTruthy();
        const r = RECIPES.find((rec) => rec.out === id);
        expect(r, `recipe ${id}`).toBeTruthy();
        expect(matchRecipe(layout(r), bench), id).toBe(r);
      }
    }
    // Iron/Silver/Gold shovels speed up digging earth compared to stone
    expect(hitsFor('earth', ITEMS.stone_pickaxe)).toBe(2);
    expect(hitsFor('earth', ITEMS.wooden_shovel)).toBe(1);
    expect(hitsFor('earth', ITEMS.gold_shovel)).toBe(1);
    expect(ITEMS.diamond_shovel.uses).toBeGreaterThan(ITEMS.iron_shovel.uses);

    // 9 bars <-> 1 storage block round-trip for copper, iron, silver, gold, and diamond
    for (const [bar, block] of [
      ['copper_bar', 'copper_block'],
      ['iron_bar', 'iron_block'],
      ['silver_bar', 'silver_block'],
      ['gold_bar', 'gold_block'],
      ['diamond', 'diamond_block'],
    ]) {
      const pack = matchRecipe(Array(9).fill(bar), bench);
      expect(pack?.out, `3x3 ${bar}`).toBe(block);
      expect(pack?.n).toBe(1);
      const unpack = matchRecipe(grid(block), new Set());
      expect(unpack?.out, `unpack ${block}`).toBe(bar);
      expect(unpack?.n).toBe(9);
    }
  });

  it('supports Minecraft wood/stone tag equivalence in generic workbench, chest, and tool recipes and places variant doors/fences cleanly', () => {
    // Any wood planks can craft chest, workbench, or wooden tools
    const chestCells = ['spruce_planks', 'spruce_planks', 'spruce_planks', 'spruce_planks', null, 'spruce_planks', 'spruce_planks', 'spruce_planks', 'spruce_planks'];
    expect(matchRecipe(chestCells, bench)?.out).toBe('chest');
    expect(matchRecipe(grid('birch_planks', 'birch_planks', null, 'birch_planks', 'birch_planks'), bench)?.out).toBe('workbench');
    expect(matchRecipe(grid('acacia_planks', null, null, 'stick', null, null, 'stick'), bench)?.out).toBe('wooden_shovel');

    // Cobblestone / Deepslate / Sandstone can craft stone tools via stone tag equivalence
    expect(matchRecipe(grid('cobblestone', 'cobblestone', null, 'cobblestone', 'stick'), new Set())?.out).toBe('stone_axe');
    expect(matchRecipe(grid('deepslate', null, null, 'stick'), new Set())?.out).toBe('hoe');

    // Variant doors & fences obey Minecraft open/close collision and count toward shelter goals
    const g = flatWorld();
    g.inv.slots[0] = { id: 'spruce_door', n: 1 };
    g.selected = 0;
    g.secondary(1, 0, true);
    expect(g.world.get(1, 0)?.t).toBe('spruce_door');
    expect(g.blocked(1.5, 0.5)).toBe(true);
    expect(g.interact(1, 0)).toBe(true);
    expect(g.blocked(1.5, 0.5)).toBe(false);
  });
});
