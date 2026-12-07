import { describe, it, expect } from 'vitest';
import { Quality, LEVELS, CEILING } from '../../src/render/engine/quality.js';

// Feed `seconds` of frames `ms` apart; -> how many times the level changed.
const run = (q, ms, seconds, opts) => {
  let changes = 0;
  for (let t = 0; t < seconds * 1000; t += ms) if (q.frame(ms, opts)) changes++;
  return changes;
};

describe('quality governor', () => {
  it('starts at the preset ceiling and never climbs above it', () => {
    for (const preset of ['low', 'balanced', 'high']) {
      const q = new Quality({ preset, touch: false });
      expect(q.index).toBe(CEILING[preset]);
      run(q, 5, 60);
      expect(q.index).toBe(CEILING[preset]);
    }
  });

  it('leaves a desktop at 60 fps alone, and a phone at 30 fps alone', () => {
    const desk = new Quality({ preset: 'high', touch: false });
    expect(run(desk, 16.7, 30)).toBe(0);
    const phone = new Quality({ preset: 'high', touch: true });
    expect(run(phone, 33.3, 30)).toBe(0);
  });

  it('steps down one level at a time while frames are slow, with a cooldown between steps', () => {
    const q = new Quality({ preset: 'high', touch: false });
    const top = q.index;
    run(q, 30, 2.1);
    expect(q.index).toBe(top - 1);
    run(q, 30, 3); // still inside the 4 s cooldown
    expect(q.index).toBe(top - 1);
    run(q, 30, 60);
    expect(q.index).toBe(0);
  });

  it('steps down on a run of hitches even when the average is fine', () => {
    const q = new Quality({ preset: 'high', touch: false });
    const top = q.index;
    // mostly 14 ms frames, with one 40 ms hitch in every ten
    for (let t = 0; t < 2100; ) for (let i = 0; i < 10; i++) { const ms = i === 9 ? 40 : 14; q.frame(ms); t += ms; }
    expect(q.index).toBe(top - 1);
  });

  it('cuts effects first and the view radius last', () => {
    const top = LEVELS[CEILING.high];
    const next = LEVELS[CEILING.high - 1];
    expect(next.effects).toBeLessThan(top.effects);
    expect(next.radius).toBe(top.radius);
    expect(next.scale).toBe(top.scale);
    expect(LEVELS[0].radius).toBeLessThan(top.radius);
    expect(LEVELS[0].shadows).toBe(false);
  });

  it('steps back up after time to spare, but not during a fight', () => {
    const q = new Quality({ preset: 'high', touch: false });
    run(q, 30, 20);
    const low = q.index;
    expect(low).toBeLessThan(CEILING.high);
    run(q, 8, 30, { fighting: true });
    expect(q.index).toBe(low);
    run(q, 8, 60); // each step up takes about 6 s: cooldown, then two quick judgements
    run(q, 8, 60);
    expect(q.index).toBe(CEILING.high);
  });

  it('ignores a hidden tab or a stall, and a new preset starts afresh at its ceiling', () => {
    const q = new Quality({ preset: 'high', touch: false });
    expect(q.frame(1000)).toBe(false);
    run(q, 40, 20);
    q.setPreset('balanced');
    expect(q.index).toBe(CEILING.balanced);
  });

  it('keeps the old limits: on foot 3 chunks at most, in the air 8, never below half resolution', () => {
    for (const l of LEVELS) {
      expect(l.radius).toBeLessThanOrEqual(3);
      expect(l.flyRadius).toBeLessThanOrEqual(8);
      expect(l.scale).toBeGreaterThanOrEqual(0.5);
    }
    expect(LEVELS[CEILING.low].shadows).toBe(false); // Low has never drawn shadows
    expect(LEVELS[CEILING.balanced]).toMatchObject({ shadows: true, shadowSize: 2048, scale: 1 }); // as before
    expect(LEVELS[CEILING.high]).toMatchObject({ shadows: true, shadowSize: 2048, scale: 1, effects: 1 });
    // shadows from two chunks out at the top (about all the sun's shadow reached before), one below
    expect(LEVELS[CEILING.balanced].shadowRing).toBe(2);
    expect(LEVELS[CEILING.balanced - 1].shadowRing).toBe(1);
    // how far ahead of a plane the world should be built: a chunk short of what is kept built
    for (const l of LEVELS) expect(l.aheadTiles).toBe(l.flyRadius * 16 - 16);
    expect(LEVELS[CEILING.high].aheadTiles).toBe(112);
    // the distant ring: as far as 7 chunks at the top, none at the bottom, and shrunk before the resolution is cut
    expect(LEVELS[CEILING.high].distantRadius).toBe(7);
    expect(LEVELS[CEILING.balanced].distantRadius).toBe(7);
    expect(LEVELS[0].distantRadius).toBe(0);
    const firstScaleCut = LEVELS.findIndex((l) => l.scale === 1); // levels below this draw at less than full resolution
    expect(LEVELS[firstScaleCut].distantRadius).toBeLessThan(7);
    for (let i = 1; i < LEVELS.length; i++) expect(LEVELS[i].distantRadius).toBeGreaterThanOrEqual(LEVELS[i - 1].distantRadius);
    for (const l of LEVELS) if (l.distantRadius) expect(l.distantRadius).toBeGreaterThan(l.radius);
  });
});
