// A village's day: where in it each of its people works, eats, talks and sleeps, the hour that sends
// them to each, and the way there round walls, fences and shut doors. Everything is read from the
// village's own plan (its cells), so it holds for any layout a village is drawn with.

// The parts of a village day, by the game clock (0 = 6:00, 0.25 = noon, 0.5 = 18:00).
export function dayPart(time) {
  if (time < 0.04) return 'morning'; // 6:00 to 7:00: up and out of doors
  if (time < 0.21) return 'work'; // to 11:00
  if (time < 0.27) return 'noon'; // to 12:30: a meal
  if (time < 0.45) return 'work'; // to 16:50
  if (time < 0.53) return 'evening'; // to 18:45: about the square
  return 'night'; // home before dark, and in until morning
}

// What each object in a plan is to the people who live there. The first that fits a cell wins.
const KINDS = [
  ['hearth', (t) => t === 'campfire'],
  ['well', (t) => t === 'irrigator' || /well/.test(t)],
  // a market stall: a table under a roof of its own, out in the open with no storey over it
  ['stall', (t, c) => /stall|market/.test(t) || (t === 'table' && !!c.roof && !c.up)],
  ['bench', (t) => t === 'workbench' || /anvil|forge|furnace/.test(t)],
  ['seat', (t) => t === 'chair' || /bench|stool/.test(t)],
  ['furniture', (t) => t === 'table' || t === 'shelf' || t === 'cabinet' || t === 'chest'],
  ['bed', (t) => t === 'bed'],
  ['door', (t) => t === 'door'],
  ['soil', (t) => t === 'soil'],
  ['tree', (t) => t.startsWith('tree_')],
  ['planter', (t) => t === 'planter' || /flower/.test(t)],
  ['lamp', (t) => t === 'lamp' || t === 'lantern'],
  ['board', (t) => t === 'guild_board'],
];

// Where each trade does its work, best first: the first kind the village has is where they work most,
// the next is where they go now and then.
const TRADE_SITES = {
  farmer: ['soil', 'tree', 'planter'],
  cook: ['hearth', 'well'],
  smith: ['bench', 'hearth'],
  carpenter: ['bench', 'furniture', 'door'],
  mechanic: ['bench', 'lamp'],
  tailor: ['stall', 'seat', 'furniture'],
  trader: ['stall', 'board', 'planter'],
  hunter: ['edge', 'tree'],
};
// what each says they are doing there, for their hover card
const TRADE_DOING = {
  soil: 'Tending the crops', tree: 'Seeing to the trees', planter: 'Watering the flowers', hearth: 'Cooking at the hearth',
  well: 'Drawing water', bench: 'At the workbench', furniture: 'Mending furniture', door: 'Fixing a door', lamp: 'Trimming the lamps',
  stall: 'Minding the stall', seat: 'Sewing', board: 'Calling out wares', edge: 'Out hunting',
};
// and what they carry while they work there
const TRADE_TOOL = { farmer: { soil: 'hoe', planter: 'watering_can', tree: 'watering_can' }, carpenter: 'iron_axe', smith: 'iron_pickaxe', hunter: 'hunting_bow' };
const ERRANDS = [['well', 'Fetching water'], ['hearth', 'Warming at the hearth'], ['board', 'Reading the notices'], ['stall', 'At the market'], ['planter', 'Admiring the flowers'], ['door', 'Visiting a neighbour']];

// Everything in a settlement's plan its people can go to, by kind, in world tiles. Also 'edge': where
// its streets run out, for those whose work takes them out of the village.
export function villageSites(st) {
  const sites = Object.fromEntries([...KINDS.map(([k]) => [k, []]), ['edge', []]]);
  const ends = { n: null, s: null, e: null, w: null };
  for (const [key, cell] of st.cells) {
    const [dx, dz] = key.split(',').map(Number), x = st.x + dx, z = st.z + dz;
    // a bed upstairs: its sleeper beds down on the floor below it (nobody here climbs stairs)
    if (Object.values(cell.up ?? {}).some((u) => u?.obj?.t === 'bed')) sites.bed.push({ x, z, upstairs: true });
    const t = cell.obj?.t;
    if (t) {
      const kind = KINDS.find(([, fits]) => fits(t, cell))?.[0];
      if (kind) sites[kind].push({ x, z });
    } else if (cell.floor && (dx === 0 || dz === 0) && (dx || dz)) {
      // the far end of each street
      const side = dx === 0 ? (dz < 0 ? 'n' : 's') : dx < 0 ? 'w' : 'e', far = Math.abs(dx + dz);
      if (!ends[side] || far > ends[side].far) ends[side] = { x, z, far };
    }
  }
  for (const end of Object.values(ends)) if (end) sites.edge.push({ x: end.x, z: end.z });
  return sites;
}

// One villager's day in their village: where they work (`work`, each { x, z, kind }), where they
// sleep (`bed`, or null), and the street round which a patrol walks. i: their place among the
// village's people, so neighbours spread out over the beds and work spots.
export function routineFor(v, sites, i) {
  const out = { work: [], side: [], bed: null, doing: TRADE_DOING, tool: null };
  const kinds = (TRADE_SITES[v.role] ?? []).filter((k) => sites[k]?.length);
  if (kinds[0]) out.work = sites[kinds[0]].map((s) => ({ ...s, kind: kinds[0] }));
  if (kinds[1]) out.side = sites[kinds[1]].map((s) => ({ ...s, kind: kinds[1] }));
  if (sites.bed.length) {
    out.bed = sites.bed[i % sites.bed.length];
    // more people than beds: the one who shares a house beds down by its chair or table instead
    if (i >= sites.bed.length) {
      const by = [...sites.seat, ...sites.furniture].find((s) => Math.hypot(s.x - out.bed.x, s.z - out.bed.z) < 2.5);
      if (by) out.bed = by;
    }
  }
  return out;
}

// The patrol of a village's watch: round its street ends and the square, starting at a different
// corner for each so two never walk side by side.
export function patrolRoute(st, sites, i) {
  const r = Math.max(3, Math.min(6, Math.round((st.radius ?? 12) * 0.3)));
  // a corner that falls on a fence, a wall or under a roof moves to the nearest open ground
  const open = (dx, dz) => {
    const c = st.cells.get(dx + ',' + dz);
    return !c?.obj && !c?.roof;
  };
  const clear = (dx, dz) => {
    for (let ring = 0; ring <= 3; ring++) {
      for (let oz = -ring; oz <= ring; oz++) {
        for (let ox = -ring; ox <= ring; ox++) {
          if (Math.max(Math.abs(ox), Math.abs(oz)) === ring && open(dx + ox, dz + oz)) return { x: st.x + dx + ox, z: st.z + dz + oz };
        }
      }
    }
    return { x: st.x + dx, z: st.z + dz };
  };
  const loop = [...sites.edge, clear(r, r), clear(-r, r), clear(-r, -r), clear(r, -r)]
    .sort((a, b) => Math.atan2(a.z - st.z, a.x - st.x) - Math.atan2(b.z - st.z, b.x - st.x));
  const k = (i * Math.ceil(loop.length / 2)) % loop.length;
  return [...loop.slice(k), ...loop.slice(0, k)];
}

export const tradeTool = (role, kind) => {
  const t = TRADE_TOOL[role];
  return typeof t === 'string' ? t : t?.[kind] ?? null;
};
export const errandsFor = (sites) => ERRANDS.filter(([k]) => sites[k]?.length);

// ---- finding the way ----

// A little binary heap of [cost, node] pairs, cheapest first.
class Heap {
  constructor() { this.items = []; }
  get size() { return this.items.length; }
  push(cost, node) {
    const a = this.items;
    a.push([cost, node]);
    for (let i = a.length - 1; i > 0;) {
      const up = (i - 1) >> 1;
      if (a[up][0] <= a[i][0]) break;
      [a[up], a[i]] = [a[i], a[up]];
      i = up;
    }
  }
  pop() {
    const a = this.items, top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last;
      for (let i = 0; ;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < a.length && a[l][0] < a[m][0]) m = l;
        if (r < a.length && a[r][0] < a[m][0]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top[1];
  }
}

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

// The way, tile by tile, from tile (fx, fz) standing at height fy to the nearest of `goals` (tiles), or
// null when there is none within `limit` tiles searched. floorAt(x, z, fromY) gives the height a
// walker stands at on that tile coming from height fromY, or null where they cannot go. A diagonal
// step is only taken when both tiles beside it are open, so nobody squeezes between two posts.
// Returns the tiles to walk through, the start left out, each { x, z, y }.
export function findPath(fx, fz, fy, goals, floorAt, limit = 2500) {
  const want = new Set(goals.map((g) => g.x + ',' + g.z));
  if (!want.size) return null;
  if (want.has(fx + ',' + fz)) return [];
  const h = (x, z) => {
    let best = Infinity;
    for (const g of goals) {
      const dx = Math.abs(g.x - x), dz = Math.abs(g.z - z);
      best = Math.min(best, Math.max(dx, dz) + 0.41 * Math.min(dx, dz));
    }
    return best;
  };
  // each tile is judged once (a village is flat enough that the height stepped from rarely matters)
  const judged = new Map(), floor = (x, z, y) => {
    const k = x + ',' + z + ',' + Math.round(y * 10);
    if (!judged.has(k)) judged.set(k, floorAt(x, z, y));
    return judged.get(k);
  };
  const start = fx + ',' + fz, cost = new Map([[start, 0]]), from = new Map(), at = new Map([[start, { x: fx, z: fz, y: fy }]]);
  const open = new Heap();
  open.push(h(fx, fz), start);
  let searched = 0;
  while (open.size && searched++ < limit) {
    const key = open.pop(), node = at.get(key);
    if (want.has(key)) {
      const path = [];
      for (let k = key; k !== start; k = from.get(k)) path.push(at.get(k));
      return path.reverse();
    }
    const here = cost.get(key);
    const open4 = {};
    for (const [dx, dz] of STEPS) {
      const x = node.x + dx, z = node.z + dz, nk = x + ',' + z;
      if (dx && dz && (!open4[dx + ',0'] || !open4['0,' + dz])) continue;
      const y = floor(x, z, node.y);
      if (y === null) continue;
      if (!dx || !dz) open4[dx + ',' + dz] = true;
      const c = here + (dx && dz ? 1.41 : 1);
      if (c >= (cost.get(nk) ?? Infinity)) continue;
      cost.set(nk, c);
      from.set(nk, key);
      at.set(nk, { x, z, y });
      open.push(c + h(x, z), nk);
    }
  }
  return null;
}
