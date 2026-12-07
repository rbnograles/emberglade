import { describe, it, expect } from 'vitest';
import { Worldgen } from '../../src/world/generation/worldgen.js';
import { OBJECTS } from '../../src/world/features/objects.js';
import { ITEMS } from '../../src/game/equipment/items.js';
import { ROOF_COURSES, roofItem } from '../../src/world/settlements/castle-roofs.js';

const villages = (seed = 7, n = 4) => new Worldgen(seed).settlementsNear(0, 0, 3000).filter((s) => s.kind === 'village').slice(0, n);
const everyCell = function* (st) {
  for (const [key, c] of st.cells) {
    yield [key, 0, c];
    for (const [l, u] of Object.entries(c.up ?? {})) if (u) yield [key, Number(l), u];
  }
};
const count = (st, test) => { let n = 0; for (const [, l, c] of everyCell(st)) if (test(c, l)) n++; return n; };

describe('house kit: trimmed gables', () => {
  it('offers a left and right gable end and a ridge end in every roof material', () => {
    for (const mat of ['castle', 'clay', 'shingle']) {
      expect(ROOF_COURSES.some((r) => r.id === mat + '_gable_l_1')).toBe(true);
      expect(ROOF_COURSES.some((r) => r.id === mat + '_gable_r_1')).toBe(true);
      expect(ROOF_COURSES.some((r) => r.id === mat + '_ridge_end_5')).toBe(true);
      expect(ITEMS[mat + '_gable_l_1']?.roof).toBeTruthy();
    }
  });

  it('trims both gable ends of house roofs, and every piece is real', () => {
    for (const st of villages()) {
      for (const [, , c] of everyCell(st)) {
        if (c.obj) expect(OBJECTS[c.obj.t], c.obj.t).toBeTruthy();
        if (c.roof) expect(ITEMS[roofItem(c.roof)]?.roof, c.roof).toBeTruthy();
      }
      const left = count(st, (c) => c.roof?.includes('_gable_l_'));
      const right = count(st, (c) => c.roof?.includes('_gable_r_'));
      expect(left).toBeGreaterThan(20);
      // a chimney or a neighbour can take a gable cell, so the two sides are close, not equal
      expect(Math.abs(left - right)).toBeLessThan(left * 0.2);
    }
  });
});

describe('house kit: dormers', () => {
  it('breaks the street side of the roof with dormers on wide houses', () => {
    for (const st of villages()) expect(count(st, (c) => c.roof?.includes('_dormer_'))).toBeGreaterThan(6);
  });
});

describe('house kit: chimneys, jetties and wall lanterns', () => {
  it('caps every chimney stack', () => {
    for (const st of villages()) expect(count(st, (c) => c.obj?.t === 'chimney_cap')).toBeGreaterThan(4);
  });

  it('carries jettied timber storeys on brackets', () => {
    // only timber-framed jetties get brackets, so a village of plank houses may have none
    const all = villages().reduce((n, st) => n + count(st, (c, l) => l === 2 && c.obj?.t === 'timber_wall_jetty'), 0);
    expect(all).toBeGreaterThan(20);
  });

  it('hangs lanterns between the upper street windows', () => {
    for (const st of villages()) expect(count(st, (c, l) => l === 3 && c.obj?.t === 'wall_lantern')).toBeGreaterThan(6);
  });
});
