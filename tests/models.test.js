import { describe, it, expect } from 'vitest';
import { buildModels, buildItemModels } from '../src/render/models.js';
import { OUTFIT_LIST } from '../src/game/outfits.js';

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
