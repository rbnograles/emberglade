import { describe, it, expect } from 'vitest';
import { findPath } from '../../src/game/simulation/pathing.js';

// findPath as it was, with the open list scanned whole each step
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
function before(sx, sz, gx, gz, open, step = () => true, { reach = 20, limit = 600 } = {}) {
  if (sx === gx && sz === gz) return [];
  const span = reach * 2 + 1, at = (x, z) => (z - sz + reach) * span + (x - sx + reach);
  const far = (x, z) => Math.abs(x - sx) > reach || Math.abs(z - sz) > reach;
  const guess = (x, z) => { const dx = Math.abs(x - gx), dz = Math.abs(z - gz); return Math.max(dx, dz) + 0.41 * Math.min(dx, dz); };
  const cost = new Map([[at(sx, sz), 0]]), from = new Map(), done = new Set();
  const queue = [{ x: sx, z: sz, f: guess(sx, sz) }];
  let best = { x: sx, z: sz, h: guess(sx, sz) };
  for (let n = 0; queue.length && n < limit; n++) {
    let pick = 0;
    for (let i = 1; i < queue.length; i++) if (queue[i].f < queue[pick].f) pick = i;
    const cur = queue.splice(pick, 1)[0], key = at(cur.x, cur.z);
    if (done.has(key)) continue;
    done.add(key);
    const h = guess(cur.x, cur.z);
    if (h < best.h) best = { x: cur.x, z: cur.z, h };
    if (h === 0) break;
    for (const [dx, dz] of SIDES) {
      const x = cur.x + dx, z = cur.z + dz, k = at(x, z);
      if (far(x, z) || done.has(k) || !open(x, z) || !step(cur.x, cur.z, x, z)) continue;
      if (dx && dz && !(open(cur.x + dx, cur.z) && open(cur.x, cur.z + dz) && step(cur.x, cur.z, cur.x + dx, cur.z) && step(cur.x, cur.z, cur.x, cur.z + dz))) continue;
      const g = cost.get(key) + (dx && dz ? 1.41 : 1);
      if (g >= (cost.get(k) ?? Infinity)) continue;
      cost.set(k, g);
      from.set(k, cur);
      queue.push({ x, z, f: g + guess(x, z) });
    }
  }
  const path = [];
  for (let cur = best; cur.x !== sx || cur.z !== sz; cur = from.get(at(cur.x, cur.z))) path.unshift([cur.x, cur.z]);
  return path;
}

describe('the way round things, with a heap for the open tiles', () => {
  it('finds the very same way as scanning the open list, on many random walled fields', () => {
    let seed = 3;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 200; i++) {
      const walls = new Set();
      const density = 0.1 + rand() * 0.35;
      for (let z = -20; z <= 20; z++) for (let x = -20; x <= 20; x++) if ((x || z) && rand() < density) walls.add(x + ',' + z);
      const open = (x, z) => !walls.has(x + ',' + z);
      const heights = (x, z) => ((x * 7 + z * 13) & 3);
      const step = i % 2 ? (ax, az, bx, bz) => Math.abs(heights(ax, az) - heights(bx, bz)) < 3 : undefined;
      const gx = Math.floor(rand() * 41) - 20, gz = Math.floor(rand() * 41) - 20;
      const opts = { reach: 20, limit: i % 3 ? 600 : 3000 };
      expect(findPath(0, 0, gx, gz, open, step, opts)).toEqual(before(0, 0, gx, gz, open, step, opts));
    }
  });
});
