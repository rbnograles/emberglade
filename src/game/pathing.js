// Finding a way round things, for creatures that hunt on foot.
// A* over the tiles around the walker, moving to any of the eight neighbours (never cutting a corner).
//   open(x, z)            can the walker stand on this tile?
//   step(ax, az, bx, bz)  can it go from one open tile to the next (a climb it can make)?
// Returns the tiles to walk through, [[x, z], ...], not counting the one it starts on. When the goal
// cannot be reached (it is walled in, or too far), the way leads to the nearest tile that can be:
// a hunter kept out by a wall goes and waits at the wall. An empty list means: nowhere better to go.
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export function findPath(sx, sz, gx, gz, open, step = () => true, { reach = 20, limit = 600 } = {}) {
  if (sx === gx && sz === gz) return [];
  const span = reach * 2 + 1, at = (x, z) => (z - sz + reach) * span + (x - sx + reach);
  const far = (x, z) => Math.abs(x - sx) > reach || Math.abs(z - sz) > reach;
  // straight steps cost 1 and diagonal ones 1.41; the guess is the same measure with nothing in the way
  const guess = (x, z) => {
    const dx = Math.abs(x - gx), dz = Math.abs(z - gz);
    return Math.max(dx, dz) + 0.41 * Math.min(dx, dz);
  };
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
      // a diagonal step needs both of the tiles it passes between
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
