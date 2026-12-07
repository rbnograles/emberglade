import { describe, it, expect } from 'vitest';
import { Worldgen } from '../../src/world/generation/worldgen.js';
import { naturalChunk } from '../../src/world/terrain/natural-chunk.js';
import { NaturalPool } from '../../src/render/environment/natural-pool.js';

// stands in for a Worker: answers each 'chunk' message when flushed
function fakeWorker() {
  const w = { posted: [], onmessage: null, gen: null, terminate() {} };
  w.postMessage = (m) => {
    if (m.type === 'init') w.gen = new Worldgen(m.seed, m.kind);
    else w.posted.push(m);
  };
  w.flush = () => {
    for (const m of w.posted.splice(0)) w.onmessage({ data: { cx: m.cx, cz: m.cz, entries: naturalChunk(w.gen, m.cx, m.cz) } });
  };
  return w;
}
const pooled = (gen, workers) => {
  const made = [];
  const pool = new NaturalPool(gen, { workers, makeWorker: () => { const w = fakeWorker(); made.push(w); return w; } });
  return { pool, made };
};

describe('the natural-land worker pool', () => {
  it('does nothing without workers', () => {
    const gen = new Worldgen(7);
    const pool = new NaturalPool(gen, { workers: 0 });
    pool.request([[0, 0]]);
    expect(pool.drain()).toBe(0);
    expect(gen.prefilled.size).toBe(0);
  });

  it('asks once per chunk, and pours what comes back into the generator', () => {
    const gen = new Worldgen(7), { pool, made } = pooled(gen, 2);
    pool.request([[1, 1], [1, 1], [2, 1], [3, 1]]);
    expect(made.flatMap((w) => w.posted).length).toBe(3); // the repeat is not asked twice
    made.forEach((w) => w.flush());
    expect(pool.drain()).toBe(3);
    expect(gen.prefilled.size).toBe(3 * 256);
  });

  it('keeps each worker to a couple of chunks at a time, and sends more as answers come', () => {
    const gen = new Worldgen(7), { pool, made } = pooled(gen, 1);
    pool.request(Array.from({ length: 10 }, (_, i) => [i, 0]));
    expect(made[0].posted.length).toBe(2);
    expect(pool.busy).toBe(2);
    pool.request(Array.from({ length: 10 }, (_, i) => [i, 0])); // the next frame wants the same
    made[0].flush();
    expect(made[0].posted.length).toBe(2); // two more went out as the first two came back
    expect(pool.drain()).toBe(2);
  });

  it('a chunk asked for and answered is not asked for again', () => {
    const gen = new Worldgen(7), { pool, made } = pooled(gen, 1);
    pool.request([[5, 5]]);
    made[0].flush();
    pool.drain();
    pool.request([[5, 5]]);
    expect(made[0].posted.length).toBe(0);
  });

  it('stays out of a world saved before rivers, whose dry tiles only the game knows', () => {
    const gen = new Worldgen(7);
    gen.keepDry = () => false;
    const { pool, made } = pooled(gen, 2);
    pool.request([[0, 0]]);
    expect(made.length).toBe(0);
    expect(pool.workers.length).toBe(0);
  });
});
