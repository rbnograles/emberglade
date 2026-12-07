import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { FarLand } from '../../src/render/environment/farland.js';

// a generator whose tiles cost `ms` each to work out, as land not yet visited does
const genOf = (ms = 0) => ({
  tile() {
    const end = performance.now() + ms;
    while (performance.now() < end);
    return { h: 1, bed: 0, biome: 'meadow' };
  },
});
const land = (gen, opts) => new FarLand(new THREE.Scene(), gen, () => false, { step: 8, radius: 64, ...opts }); // 17 x 17
const built = (f, x, z) => { for (let i = 0; i < 100 && (f.work || f.cx === null); i++) f.update(x, z, 0); };

describe('the far land, built a little a frame', () => {
  it('takes its rows a frame where the land is quick to work out', () => {
    const f = land(genOf(), { rows: 2, ms: 1000 });
    f.update(0, 0, 0);
    expect(f.work.row).toBe(2);
    expect(f.work.i).toBe(0);
  });

  it('stops once its time is spent where the land is slow, part way through a row', () => {
    const f = land(genOf(0.3), { rows: 6, ms: 2 });
    const t0 = performance.now();
    f.update(0, 0, 0);
    const took = performance.now() - t0, samples = f.work.row * f.n + f.work.i;
    expect(samples).toBeGreaterThanOrEqual(1);
    expect(samples).toBeLessThan(6 * f.n);
    expect(took).toBeLessThan(2 + 0.3 + 3);
    built(f, 0, 0); // and carries on from there to a whole mesh
    expect(f.cx).toBe(0);
  });

  it('after a jump, shows nothing of the old place and builds the new from the start', () => {
    const f = land(genOf(), { rows: 2, ms: 1000 });
    built(f, 0, 0);
    f.update(32, 0, 0); // a step: the old land stays on show while the next is built
    expect(f.cx).toBe(0);
    expect(f.work.sx).toBe(32);
    f.update(4992, 0, 0); // a fast travel
    expect(f.cx).toBe(null);
    expect(f.work.sx).toBe(4992);
    expect(f.work.row).toBe(2);
    built(f, 4992, 0);
    expect(f.cx).toBe(4992);
  });
});
