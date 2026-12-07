import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Game } from '../../src/game/simulation/game.js';
import { buildModels } from '../../src/render/engine/models.js';
import { Chunks, CHUNK } from '../../src/render/environment/chunks.js';

describe('chunks drawn again after a change', () => {
  const game = new Game({ seed: 7 });
  const chunks = new Chunks(new THREE.Scene(), game, buildModels());
  const { x, z } = game.player;
  chunks.update(x, z, 99, 3);
  const ccx = Math.floor(x / CHUNK), ccz = Math.floor(z / CHUNK);
  const drawn = [];
  const build = chunks.buildObjects.bind(chunks);
  chunks.buildObjects = (c) => {
    drawn.push(c.cx - ccx + ',' + (c.cz - ccz));
    build(c);
  };

  it('draws the chunks round the player at once and the far ones when the frame has time, nearest first', () => {
    for (const [dx, dz] of [[3, 0], [0, 0], [-2, 1], [1, -1]]) chunks.dirty.add(ccx + dx + ',' + (ccz + dz));
    chunks.update(x, z, 0, 3, 0); // no time to spare this frame
    expect(drawn).toEqual(['0,0', '1,-1']);
    expect(chunks.dirty.size).toBe(2);
    drawn.length = 0;
    chunks.update(x, z, 0, 3, Infinity);
    expect(drawn).toEqual(['-2,1', '3,0']);
    expect(chunks.dirty.size).toBe(0);
  });

  it('forgets a change in a chunk that is no longer built', () => {
    drawn.length = 0;
    chunks.dirty.add(ccx + 40 + ',' + ccz);
    chunks.update(x, z, 0, 3, 0);
    expect(drawn).toEqual([]);
    expect(chunks.dirty.size).toBe(0);
  });
});
