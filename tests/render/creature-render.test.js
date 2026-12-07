import { describe, expect, it } from 'vitest';
import { creatureSurface } from '../../src/render/creature-rigs/creature-surface.js';
import { Vox } from '../../src/render/engine/voxel.js';

describe('creature surface detail', () => {
  const sculpture = new Vox().box(-5, 0, -3, 5, 6, 2, 0x655958);

  it('adds tier-specific detail without changing geometry', () => {
    const source = sculpture.build(0.1);
    const finishes = ['common', 'legendary', 'mythical', 'abomination', 'absolute'].map((tier) => {
      const model = sculpture.build(0.1, { surface: creatureSurface({ tier, tint: 0x977675 }) });
      expect(model.pos).toEqual(source.pos);
      expect(model.idx).toEqual(source.idx);
      return model.col.join(',');
    });
    expect(new Set(finishes).size).toBe(finishes.length);
    expect(finishes).not.toContain(source.col.join(','));
  });

  it('paints matching flank marks on mirrored faces and keeps saturated accents', () => {
    const finish = creatureSurface({ tier: 'abomination', tint: 0xa83b21 });
    expect(finish(0x655958, 6, 4, 3, 4)).toBe(finish(0x655958, 6, 4, -4, 5));
    expect(finish(0xff7121, 6, 4, 3, 4)).toBe(0xff7121);
  });
});
