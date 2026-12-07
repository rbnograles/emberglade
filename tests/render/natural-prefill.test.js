import { describe, it, expect } from 'vitest';
import { Worldgen, tileKey } from '../../src/world/generation/worldgen.js';

// Natural land worked out elsewhere (a chunk worker) and handed to the generator, which uses each
// tile once instead of working it out again.
describe('natural land handed in ahead of time', () => {
  const gen = new Worldgen(7);
  const other = new Worldgen(7);

  it('natural() returns a prefilled tile once, then works it out again', () => {
    const marked = { ...other.natural(10, 20), marked: true };
    gen.prefillNatural([[tileKey(10, 20), marked]]);
    expect(gen.natural(10, 20)).toBe(marked);
    expect(gen.natural(10, 20).marked).toBeUndefined();
  });

  it('a prefilled tile is the same land the generator would have made', () => {
    const fresh = new Worldgen(7);
    fresh.prefillNatural([[tileKey(-300, 512), other.natural(-300, 512)]]);
    expect(JSON.stringify(fresh.tile(-300, 512))).toBe(JSON.stringify(new Worldgen(7).tile(-300, 512)));
  });

  it('never holds more than its cap, keeping the newest', () => {
    const g = new Worldgen(7);
    g.prefillNatural(Array.from({ length: 70000 }, (_, i) => [tileKey(i, 0), { h: 0 }]));
    expect(g.prefilled.size).toBeLessThanOrEqual(65536);
    expect(g.prefilled.has(tileKey(69999, 0))).toBe(true);
    expect(g.prefilled.has(tileKey(0, 0))).toBe(false);
  });
});
