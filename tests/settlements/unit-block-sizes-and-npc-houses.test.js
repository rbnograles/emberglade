/**
 * Regression suite verifying:
 * 1. Every craftable building block, wall, log, foliage cube, and stair is an exact `1 × 1 × 1` cube
 *    (zero `1 × 2 × 1` rectangular blocks remain in world models, previews, or inventory icons).
 * 2. Every named NPC house (Hesper plus all 8 Path Teachers) is cleanly separated under
 *    `src/world/npc-houses/` and compiles valid `1 × 1 × 1` blueprints.
 * 3. `expandPlanStoreys()` expands 2-block-storey structures into stacked `1 × 1 × 1` layers with
 *    walkable 2-tile chained `1 × 1 × 1` staircases.
 */
import { describe, expect, it } from 'vitest';
import { buildModels, buildItemModels } from '../../src/render/engine/models.js';
import { ITEMS } from '../../src/game/equipment/items.js';
import { OBJECTS } from '../../src/world/features/objects.js';
import { RECIPES } from '../../src/game/equipment/crafting.js';
import { STOREY } from '../../src/world/generation/worldstate.js';
import { Plan, expandPlanStoreys } from '../../src/world/settlements/plan.js';
import {
  NPC_HOUSES,
  TEACHER_HERMITAGE_BUILDERS,
  buildTeacherHermitagePlan,
  buildHesperCampPlan,
} from '../../src/world/npc-houses/index.js';
import { TEACHERS } from '../../src/game/story/teachers.js';

function boundsOf(model) {
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < model.pos.length; i += 3) {
    const x = model.pos[i], y = model.pos[i + 1], z = model.pos[i + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  return { w: maxX - minX, h: maxY - minY, d: maxZ - minZ };
}

describe('true 1x1x1 crafting materials (zero 1x2x1 blocks)', () => {
  const models = buildModels();
  const items = buildItemModels(models);
  const craftable = new Set(RECIPES.map((r) => r.out));

  it('uses STOREY = 1 and produces zero 1x2x1 craftable placeable blocks', () => {
    expect(STOREY).toBe(1);
    for (const [id, def] of Object.entries(ITEMS)) {
      if (!def.place || !craftable.has(id)) continue;
      const od = OBJECTS[def.place];
      if (od?.door) continue; // hinged doors remain 2-block-tall (1x2x0.25) doorways for player headroom
      const key = id === 'fence' ? 'fence_post' : def.place;
      const m = models.get(key);
      if (!m?.nv) continue;
      const b = boundsOf(m);
      const isTallRect = Math.abs(b.w - 1) < 1e-3 && Math.abs(b.d - 1) < 1e-3 && b.h > 1.05;
      expect(isTallRect, `${id} should not be a tall 1x${b.h}x1 rectangle`).toBe(false);
    }
  });

  it('renders every solid crafted wall, log, glass, leaf block, and stair as exact 1x1x1 in world and icons', () => {
    const exactCubes = [
      'dark_oak_log', 'glass_block', 'verdigris_block', 'sod_block',
      'leaf_block', 'amber_leaf_block', 'blossom_leaf_block', 'pine_leaf_block',
      'wood_wall', 'spruce_wall', 'birch_wall', 'blossom_wall', 'acacia_wall', 'dark_oak_wall',
      'stone_wall', 'brick_wall', 'cobblestone_wall', 'stone_brick_wall', 'deepslate_wall', 'sandstone_wall',
      'timber_wall', 'log_wall', 'stucco_wall', 'coral_wall', 'fieldstone_wall', 'slit_window', 'battlement',
      'stairs', 'spruce_stairs', 'birch_stairs', 'blossom_stairs', 'acacia_stairs', 'dark_oak_stairs',
      'stone_stairs', 'cobblestone_stairs', 'stone_brick_stairs', 'deepslate_stairs', 'brick_stairs', 'sandstone_stairs',
      'frost_stairs', 'cut_copper_stairs', 'verdigris_stairs', 'cut_iron_stairs', 'cut_silver_stairs', 'cut_gold_stairs',
    ];
    for (const id of exactCubes) {
      const wb = boundsOf(models.get(id));
      const ib = boundsOf(items.get(id));
      expect(wb.w, `${id} world w`).toBeCloseTo(1, 5);
      expect(wb.h, `${id} world h`).toBeCloseTo(1, 5);
      expect(wb.d, `${id} world d`).toBeCloseTo(1, 5);
      expect(ib.w, `${id} icon w`).toBeCloseTo(1, 5);
      expect(ib.h, `${id} icon h`).toBeCloseTo(1, 5);
      expect(ib.d, `${id} icon d`).toBeCloseTo(1, 5);
    }
  });
});

describe('modular NPC house registry and Plan storey expansion', () => {
  it('registers Hesper plus every Path Teacher in its own standalone NPC house module', () => {
    expect(NPC_HOUSES.some((h) => h.npcId === 'hesper')).toBe(true);
    for (const teacher of TEACHERS) {
      expect(NPC_HOUSES.some((h) => h.npcId === teacher.id), teacher.id).toBe(true);
      expect(typeof TEACHER_HERMITAGE_BUILDERS[teacher.pathId], teacher.pathId).toBe('function');
      const plan = buildTeacherHermitagePlan(teacher.pathId);
      expect(plan.cells.size, `${teacher.pathId} cells`).toBeGreaterThan(100);
    }
    const camp = buildHesperCampPlan({ natural: () => ({ h: 0 }) }, 0, 0, 0);
    expect(camp.cells.size).toBeGreaterThan(100);
    expect(camp.totem).toEqual({ x: 0, z: 0 });
  });

  it('expands 2-block-storey walls, roofs, doors, and stairs cleanly onto 1x1x1 layers', () => {
    const plan = new Plan();
    plan.put(0, 0, 0, { t: 'stone_wall', placed: true }, 'stone_floor', 'slate_roof');
    plan.put(1, 0, 0, { t: 'door', placed: true, open: false }, 'stone_floor');
    plan.put(2, 0, 0, { t: 'stone_stairs', placed: true, rotation: 3 }, 'stone_floor');
    plan.level(2, -1, 1).floor = 'wood_floor';
    plan.level(2, -2, 1).floor = 'wood_floor';

    const expanded = expandPlanStoreys(plan);
    expect(expanded.level(0, 0, 0).obj?.t).toBe('stone_wall');
    expect(expanded.level(0, 0, 1).obj?.t).toBe('stone_wall');
    expect(expanded.level(0, 0, 1).roof).toBe('slate_roof');
    expect(expanded.level(1, 0, 0).obj?.t).toBe('door');
    expect(expanded.level(1, 0, 1).obj).toBeNull();
    expect(expanded.level(2, 0, 0).obj?.t).toBe('stone_stairs');
    expect(expanded.level(2, -1, 1).obj?.t).toBe('stone_stairs');
    expect(expanded.level(2, -2, 2).floor).toBe('wood_floor');
  });
});
