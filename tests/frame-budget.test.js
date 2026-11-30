import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Resolution, FLOOR } from '../src/render/resolution.js';
import { Game } from '../src/game/game.js';
import { buildModels } from '../src/render/models.js';
import { Chunks, CHUNK } from '../src/render/chunks.js';

// Feed the governor `seconds` of frames `ms` apart; -> how many times the scale changed.
const run = (r, ms, seconds) => {
  let changes = 0;
  for (let t = 0; t < seconds * 1000; t += ms) if (r.frame(ms)) changes++;
  return changes;
};

describe('drawing resolution follows the frame rate', () => {
  it('leaves a device that keeps up alone, and one capped at 30 frames a second', () => {
    const r = new Resolution();
    expect(run(r, 16.7, 20)).toBe(0);
    expect(run(r, 33.3, 20)).toBe(0);
    expect(r.scale).toBe(1);
  });

  it('draws smaller, a step at a time, while frames are slow, never below the floor', () => {
    const r = new Resolution();
    run(r, 60, 2.1);
    expect(r.scale).toBeLessThan(1);
    run(r, 60, 60);
    expect(r.scale).toBe(FLOOR);
  });

  it('sharpens again once there is time to spare, and ignores a hidden tab or a stall', () => {
    const r = new Resolution();
    run(r, 60, 5);
    const low = r.scale;
    expect(low).toBeLessThan(1);
    expect(r.frame(1000)).toBe(false); // the tab was hidden
    run(r, 16.7, 30);
    expect(r.scale).toBe(1);
    r.scale = 0.7;
    r.restart();
    expect(r.scale).toBe(1);
  });
});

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
