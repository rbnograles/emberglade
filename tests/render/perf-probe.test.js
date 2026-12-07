import { describe, it, expect } from 'vitest';
import { PerfProbe } from '../../src/render/engine/perf-probe.js';

describe('perf probe', () => {
  it('reports average, percentiles and the worst frame', () => {
    const p = new PerfProbe(100);
    for (let i = 1; i <= 100; i++) p.frame(i); // 1..100 ms
    const s = p.summary();
    expect(s.frames).toBe(100);
    expect(s.avg).toBeCloseTo(50.5);
    expect(s.p95).toBe(95);
    expect(s.p99).toBe(99);
    expect(s.worst).toBe(100);
  });

  it('keeps only the last `size` frames and ignores stalls', () => {
    const p = new PerfProbe(10);
    for (let i = 0; i < 50; i++) p.frame(16);
    p.frame(5000); // a hidden tab: says nothing about the game
    p.frame(0);
    expect(p.summary().frames).toBe(10);
    expect(p.summary().worst).toBe(16);
  });

  it('keeps the peak of each counter until reset', () => {
    const p = new PerfProbe();
    p.count('calls', 300);
    p.count('calls', 120);
    expect(p.summary().peak.calls).toBe(300);
    p.reset();
    expect(p.summary().peak.calls).toBeUndefined();
    expect(p.summary().frames).toBe(0);
  });
});
