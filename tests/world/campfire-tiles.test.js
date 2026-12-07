import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';

// nearCampfire as it was: every storey of every tile in reach, looked up each time
function before(g, x, z, radius, wards, y) {
  const cx = Math.floor(x), cz = Math.floor(z), r = Math.ceil(radius);
  for (let tz = cz - r; tz <= cz + r; tz++) {
    for (let tx = cx - r; tx <= cx + r; tx++) {
      if (Math.hypot(tx + 0.5 - x, tz + 0.5 - z) > radius || !g.anyStorey(tx, tz, (o) => o?.t === 'campfire', y)) continue;
      if (!wards || g.gen.settledCell(tx, tz)?.obj?.t !== 'campfire' || g.gen.settlementAt(tx, tz)?.kind !== 'village') return true;
    }
  }
  return false;
}

describe('campfires remembered by tile', () => {
  it('finds the same fires as looking at every storey each time, at and away from their height', () => {
    const g = new Game({ seed: 7, rivers: 1 }), { x, z } = g.player, ix = Math.floor(x), iz = Math.floor(z);
    g.world.set(ix + 3, iz, { t: 'campfire', placed: true });
    const h = g.ground(ix + 3.5, iz + 0.5);
    for (let dx = -6; dx <= 10; dx++) {
      for (const y of [null, h, h + 5]) {
        const px = ix + dx + 0.5, pz = iz + 0.5;
        expect(g.nearCampfire(px, pz, 4, false, y)).toBe(before(g, px, pz, 4, false, y));
        expect(g.nearCampfire(px, pz, 4, true, y)).toBe(before(g, px, pz, 4, true, y));
      }
    }
    expect(g.nearCampfire(ix + 3.5, iz + 0.5, 4, false, h)).toBe(true);
  });

  it('counts a campfire lit or put out at once, not half a second later', () => {
    const g = new Game({ seed: 7, rivers: 1 }), { x, z } = g.player, ix = Math.floor(x), iz = Math.floor(z);
    expect(g.nearCampfire(ix + 0.5, iz + 0.5, 4)).toBe(false); // remembered: no fire
    g.world.set(ix + 2, iz, { t: 'campfire', placed: true });
    expect(g.nearCampfire(ix + 0.5, iz + 0.5, 4)).toBe(true);
    g.world.remove(ix + 2, iz);
    expect(g.nearCampfire(ix + 0.5, iz + 0.5, 4)).toBe(false);
  });
});
