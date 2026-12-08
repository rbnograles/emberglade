import { describe, expect, it } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { Inventory } from '../../src/game/equipment/inventory.js';
import { matchRecipe, RECIPES } from '../../src/game/equipment/crafting.js';
import { ITEMS } from '../../src/game/equipment/items.js';
import { OBJECTS } from '../../src/world/features/objects.js';
import { blockHeight, materialAt, FLOOR_PANELS } from '../../src/world/terrain/blocks.js';

describe('block building', () => {
  it('replaces floor stock and crafts ordinary blocks, glass blocks and panes', () => {
    const pack = new Inventory(3, [{ id: 'wood_floor', n: 3 }, { id: 'stone_floor', n: 2 }, null]);
    expect(pack.count('plank_block')).toBe(3);
    expect(pack.count('stone')).toBe(2);
    pack.add('brick_floor', 4);
    expect(pack.count('brick_block')).toBe(4);
    expect(RECIPES.some(({ out }) => /^(wood|stone|brick|snow)_floor$/.test(out))).toBe(false);
    const grid = (...ids) => [...ids, ...Array(9 - ids.length).fill(null)];
    const workbench = new Set(['workbench']);
    expect(matchRecipe(grid('wood', 'wood', 'wood'), workbench)?.out).toBe('plank_block');
    expect(matchRecipe(grid('crystal', 'stone', 'coal'), workbench)?.out).toBe('glass_block');
    expect(matchRecipe(grid('glass_block', 'glass_block'), workbench)?.out).toBe('glass_pane');
    for (const [panel, [material]] of Object.entries(FLOOR_PANELS)) {
      expect(matchRecipe(grid(material, 'fiber'), workbench)?.out).toBe(panel);
      expect(ITEMS[panel].floor).toBe(true);
    }
    for (const id of ['glass_block', 'glass_pane']) {
      expect(ITEMS[id].place).toBe(id);
      expect(OBJECTS[id]).toMatchObject({ block: true, item: id });
    }
  });

  it('lays planks through the normal block path and keeps them solid across saves', () => {
    const g = new Game(null, { seed: 1, mode: 'exploration' });
    const p = g.player, x = Math.floor(p.x) + 1, z = Math.floor(p.z);
    const base = g.gen.tile(x, z).h;
    g.world.set(x, z, { t: 'empty' });
    g.selected = 0;
    g.inv.slots[0] = { id: 'plank_block', n: 2 };
    g.secondary(x, z, true, 0, { ox: x, oz: z, oy: base });
    const top = base + blockHeight('plank_block');
    expect(g.inv.count('plank_block')).toBe(1);
    expect(g.world.getFloor(x, z)).toBeNull();
    expect(g.gen.tile(x, z).h).toBe(top);
    const copy = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(copy.gen.tile(x, z).h).toBe(top);
    expect(materialAt(copy.seed, copy.gen.tile(x, z), x, base, z)).toBe('plank_block');
    Object.assign(copy.player, { x: x + 0.5, z: z + 0.5, y: top });
    expect(copy.onBuildingSurface(x, z)).toBe(true);
    copy.world.set(x - 1, z, { t: 'empty' });
    expect(copy.placeBlock({ ox: x - 1, oz: z, oy: base })).toBe(true);
    copy.player.x -= 1;
    copy.inv.slots[0] = { id: 'glass_pane', n: 1 };
    copy.selected = 0;
    copy.secondary(x, z, true, Math.PI / 2);
    expect(copy.world.get(x, z)?.t).toBe('glass_pane');
    expect(copy.inv.count('glass_pane')).toBe(0);
  });
});
