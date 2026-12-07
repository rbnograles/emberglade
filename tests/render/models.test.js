import { describe, it, expect } from 'vitest';
import { buildModels, buildItemModels } from '../../src/render/engine/models.js';
import { OUTFIT_LIST } from '../../src/game/equipment/outfits.js';

describe('outfit item models', () => {
  it('builds a multicolour folded garment icon for every catalogue design', () => {
    const items = buildItemModels(buildModels());
    for (const outfit of OUTFIT_LIST) {
      const model = items.get(outfit.id);
      expect(model?.nv, outfit.id).toBeGreaterThan(0);
      const colours = new Set();
      for (let i = 0; i < model.col.length; i += 3) colours.add(`${model.col[i].toFixed(2)},${model.col[i + 1].toFixed(2)},${model.col[i + 2].toFixed(2)}`);
      expect(colours.size, outfit.id).toBeGreaterThanOrEqual(2);
    }
  }, 30000);
});

describe('dropped packs', () => {
  it('give every bag a pack in the world that is its own inventory model, at the size worn', async () => {
    const { addDroppedPacks, PACK_SCALE } = await import('../../src/render/engine/models.js');
    const { ITEMS } = await import('../../src/game/equipment/items.js');
    const world = buildModels(), items = buildItemModels(world);
    addDroppedPacks(world, items);
    const bags = Object.keys(ITEMS).filter((id) => ITEMS[id].bag);
    expect(bags).toEqual(expect.arrayContaining(['woven_bag', 'trail_pack', 'large_bag', 'huge_bag', 'infinite_bag', 'rime_pack']));
    for (const id of bags) {
      const pack = world.get('lostbag@' + id), item = items.get(id);
      expect(pack?.nv, id).toBe(item.nv);
      expect(pack.col, id).toBe(item.col); // the same colours, voxel for voxel
      expect(pack.pos[3], id).toBeCloseTo(item.pos[3] * PACK_SCALE);
    }
    expect(world.get('lostbag').nv).toBeGreaterThan(0); // a pack dropped with no bag on
  }, 30000);
});

describe('water flask tiers', () => {
  it('builds a voxel item model for all 5 water flask tiers', async () => {
    const { ITEMS } = await import('../../src/game/equipment/items.js');
    const items = buildItemModels(buildModels());
    const flasks = Object.keys(ITEMS).filter((id) => ITEMS[id].flask);
    expect(flasks).toEqual(['flask', 'leather_flask', 'copper_flask', 'iron_flask', 'infinite_cask']);
    for (const id of flasks) {
      expect(items.get(id)?.nv, id).toBeGreaterThan(0);
    }
    expect(items.get('mythic_relic')?.nv, 'mythic_relic').toBeGreaterThan(0);
  }, 30000);
});
