import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { VillagerFigures, npcArmourWarmups } from '../../src/render/characters/characters.js';

const look = { skin: 0xd9a47a, hair: 0x3a2a1a, shirt: 0x2f3d6a, pants: 0x3a3040, style: 'short' };
// a town of `n` folk in rows of 20 east of the player, nearer first, and one far off
function town(n) {
  const list = Array.from({ length: n }, (_, i) => ({ id: 'v' + i, x: 2 + (i % 20), z: Math.floor(i / 20), y: 0, dir: 0, look }));
  list.push({ id: 'far', x: 5000, z: 0, y: 0, dir: 0, look });
  return { player: { x: 0, z: 0 }, villagers: { list }, ground: () => 0 };
}

describe('villager figures made a few a frame', () => {
  it('makes the nearest first, not all of a city in one frame, and none for folk out of reach', () => {
    const game = town(400), folk = new VillagerFigures(new THREE.Scene(), game);
    folk.update(0.016);
    const made = folk.shown.size;
    expect(made).toBeGreaterThan(0);
    expect(made).toBeLessThan(400);
    const d = (v) => Math.hypot(v.x, v.z), list = game.villagers.list.slice(0, 400);
    const farthestMade = Math.max(...list.filter((v) => folk.shown.has(v.id)).map(d));
    const nearestLeft = Math.min(...list.filter((v) => !folk.shown.has(v.id)).map(d));
    expect(farthestMade).toBeLessThanOrEqual(nearestLeft); // the nearest ones
    for (let f = 0; f < 2000 && folk.shown.size < 400; f++) folk.update(0.016);
    expect(folk.shown.size).toBe(400);
    expect(folk.shown.has('far')).toBe(false);
  });

  it('makes the figure of one who walks into reach, and lets go of one who is gone', () => {
    const game = town(1), folk = new VillagerFigures(new THREE.Scene(), game);
    folk.update(0.016);
    const far = game.villagers.list[1];
    far.x = 10;
    folk.update(0.016);
    expect(folk.shown.has('far')).toBe(true);
    game.villagers.list.shift();
    folk.update(0.016);
    expect([...folk.shown.keys()]).toEqual(['far']);
  });

  it("the guards' and wardens' armour can be made ahead, a piece at a time", () => {
    const steps = npcArmourWarmups();
    expect(steps.length).toBeGreaterThan(5);
    for (const step of steps) step();
    const game = town(0);
    game.villagers.list[0] = { id: 'g', x: 2, z: 0, y: 0, dir: 0, look, guard: true, rank: 'knight' };
    const folk = new VillagerFigures(new THREE.Scene(), game);
    folk.update(0.016);
    expect(folk.shown.get('g').wornMeshes.length).toBeGreaterThan(0);
  });
});
