import { describe, it, expect } from 'vitest';
import { Villagers } from '../../src/game/settlements/villagers.js';

// flat open ground, with walls where `wall(x, z)` says; counts the tiles looked at
function world(wall = () => false) {
  const game = {
    looked: 0,
    gen: { tile: () => ({ h: 0 }) },
    world: { get: () => null, getAt: () => null, getFloor: () => null },
    ground: () => 0,
    standY: (x, z, y) => y,
    blocked(x, z) { game.looked++; return wall(Math.floor(x), Math.floor(z)); },
  };
  return game;
}
const walker = () => ({ id: 'a', x: 0.5, z: 0.5, y: 0 });

describe('a villager looking for a way', () => {
  it('finds a way across open ground, far off', () => {
    const v = walker(), folk = new Villagers(world());
    expect(folk.setOff(v, 40, 12, { doing: 'On patrol' })).toBe(true);
    expect(v.path.length).toBeGreaterThan(30);
  });

  it('a place walled in is searched for once, then left be for a while', () => {
    // a ring of wall round (20, 0), two tiles out
    const game = world((x, z) => Math.max(Math.abs(x - 20), Math.abs(z)) === 2), folk = new Villagers(game), v = walker();
    expect(folk.setOff(v, 20, 0, { doing: 'On patrol' })).toBe(false);
    expect(game.looked).toBeGreaterThan(0);
    game.looked = 0;
    expect(folk.setOff(v, 20, 0, { doing: 'On patrol' })).toBe(false);
    expect(game.looked).toBe(0); // not searched again
    expect(folk.setOff(v, 6, 6, { doing: 'Chatting' })).toBe(true); // elsewhere is as before
    folk.clock += 121;
    game.looked = 0;
    folk.setOff(v, 20, 0, { doing: 'On patrol' });
    expect(game.looked).toBeGreaterThan(0); // and after a while, looked for again
  });

  it('gives up on a nearby place with no way to it well short of the old 3000 tiles', () => {
    const game = world((x, z) => Math.max(Math.abs(x - 10), Math.abs(z)) === 2), folk = new Villagers(game);
    const searched = [];
    const steps = folk.stepsFrom.bind(folk);
    folk.stepsFrom = (...a) => { searched.push(1); return steps(...a); };
    expect(folk.setOff(walker(), 10, 0, { doing: 'On patrol' })).toBe(false);
    expect(searched.length).toBeLessThanOrEqual(400 + 25 * 10);
  });
});
