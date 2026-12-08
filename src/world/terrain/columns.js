// One tile read as a column of rock and open space. A tile has:
//   h        its surface: the top of the ground, where things stand
//   hollows  gaps dug in the ground below the surface, [[lo, hi], ...], lowest first
//   slabs    rock above the surface with open space under it, [[lo, hi], ...], lowest first
// Under water the floor is the bed, and `h` is the water's surface.
export const HEADROOM = 2; // clear height the world generator keeps under every slab, in tiles
export const PLAYER_HEIGHT = 1.5; // how tall the player's body is
export const PLAYER_EYE = 1.42; // how high the eyes are above the feet: the hand's reach is measured from here
export const BLOCK = 0.5; // smallest editable height, for slabs and older terrain edits
export const CUBE = 1; // natural terrain and ordinary placed blocks are one tile on each axis
export const cubeLevel = (y) => Math.ceil(y / CUBE - 0.5) * CUBE || 0; // ties keep low shoreline steps reachable
export const BEDROCK = -30; // nothing at or below this height can be mined

// The solid floor of a tile: the bed under water, the ground elsewhere.
export const floorOf = (t) => (t.water ? t.bed : t.h);

// Every solid range of the tile, lowest first. The ground reaches down for ever.
export function solids(t) {
  const out = [];
  let lo = -Infinity;
  if (t.hollows) {
    for (const [a, b] of t.hollows) {
      out.push([lo, a]);
      lo = b;
    }
  }
  out.push([lo, floorOf(t)]);
  if (t.slabs) for (const s of t.slabs) out.push(s);
  return out;
}

// Heights that can be stood on, lowest first.
export function surfaces(t) {
  if (!t.hollows && !t.slabs) return [floorOf(t)];
  return solids(t).map((r) => r[1]);
}

// The highest surface at or below `y`, or -Infinity when there is none.
export function surfaceBelow(t, y) {
  let top = -Infinity;
  if (t.hollows) for (const h of t.hollows) if (h[0] <= y) top = h[0];
  const floor = floorOf(t);
  if (floor <= y) top = floor;
  if (t.slabs) for (const s of t.slabs) if (s[1] <= y) top = s[1];
  return top;
}

// The top of the highest slab at or below `y`, or -Infinity when there is none.
export function slabTopBelow(t, y) {
  let top = -Infinity;
  if (t.slabs) for (const s of t.slabs) if (s[1] <= y) top = s[1];
  return top;
}

// The underside of the rock overhead for something whose feet are at `y`: the roof of the hollow
// it is in, or the first slab that reaches above it. Infinity under open sky.
export function ceilingAbove(t, y) {
  if (t.hollows) for (const h of t.hollows) if (h[0] <= y && y < h[1]) return h[1];
  if (t.slabs) for (const s of t.slabs) if (s[1] > y) return s[0];
  return Infinity;
}

// Does rock stand in the space between two heights, for something trying to move into it?
// Slabs always count. The ground counts only on a tile with hollows and only below its surface:
// there the space is open inside a hollow, up to that hollow's roof, and solid everywhere else.
// An ordinary bank or ledge is judged by how high it is to step onto, as it always was.
export function solidAt(t, y0, y1) {
  if (t.slabs) for (const s of t.slabs) if (s[0] < y1 && s[1] > y0) return true;
  if (!t.hollows || y0 >= floorOf(t)) return false;
  for (const h of t.hollows) if (h[0] <= y0 && y0 < h[1]) return h[1] < y1;
  return true;
}

// ---- changing a column ----
// A column is the part of a tile that mining and placing change: { h, hollows, slabs }.
export const columnOf = (t) => ({ h: floorOf(t), hollows: t.hollows, slabs: t.slabs });

const ranges = (col) => solids({ h: col.h, hollows: col.hollows, slabs: col.slabs });

// Put solid ranges back into a column. The surface stays the top of the ground it was, unless that
// block is gone (then it is the next ground down) or more was laid on it (then it is the new top).
function rebuild(list, was) {
  const tidy = [];
  for (const [lo, hi] of list) {
    if (hi - lo < BLOCK - 1e-9) continue;
    const last = tidy[tidy.length - 1];
    if (last && lo <= last[1] + 1e-9) last[1] = Math.max(last[1], hi);
    else tidy.push([lo, hi]);
  }
  // the range the old surface block belongs to, else the highest ground below it
  let at = tidy.findIndex((r) => r[0] < was - 1e-9 && r[1] >= was - 1e-9);
  if (at < 0) for (let i = 0; i < tidy.length; i++) if (tidy[i][1] <= was) at = i;
  if (at < 0) at = 0;
  const hollows = [], slabs = [];
  for (let i = 1; i <= at; i++) hollows.push([tidy[i - 1][1], tidy[i][0]]);
  for (let i = at + 1; i < tidy.length; i++) slabs.push(tidy[i]);
  return { h: tidy[at][1], hollows: hollows.length ? hollows : undefined, slabs: slabs.length ? slabs : undefined };
}

// The column with everything between two heights dug out. Bedrock stays.
export function mine(col, y0, y1) {
  y0 = Math.max(y0, BEDROCK);
  if (y1 <= y0) return col;
  const out = [];
  for (const [lo, hi] of ranges(col)) {
    if (hi <= y0 || lo >= y1) out.push([lo, hi]);
    else {
      if (lo < y0) out.push([lo, y0]);
      if (hi > y1) out.push([y1, hi]);
    }
  }
  return rebuild(out, col.h);
}

// The column with everything between two heights filled in.
export function place(col, y0, y1) {
  const out = [...ranges(col), [y0, y1]].sort((a, b) => a[0] - b[0]);
  return rebuild(out, col.h);
}

// How much of the range between two heights is rock, in tiles.
export function rockBetween(col, y0, y1) {
  let sum = 0;
  for (const [lo, hi] of ranges(col)) sum += Math.max(0, Math.min(hi, y1) - Math.max(lo, y0));
  return sum;
}
