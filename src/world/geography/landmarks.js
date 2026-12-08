import { hash2 } from '../../core/noise.js';
import { placeNameFor } from './placenames.js';
import { LighthouseGenerator } from './lighthouse.js';
import { CottageGenerator } from './cottage.js';
import { RuinGenerator, RUIN_SPAN } from './ruin.js';
import { PierGenerator, PIER_LENGTH } from './pier.js';
import { PortGenerator, PORT_LENGTH } from './port.js';
import { WreckGenerator } from './wreck.js';

export { ruinWhole } from './ruin.js';

// Landmarks: a lighthouse on the coast, a ruined tower or a lone cottage inland, and a pier running out
// into the sea.
// Planned like a settlement (cells of { obj, floor, roof, up } keyed "dx,dz" from an anchor, all from the
// seed, nothing saved) but on a grid of their own, so that nothing that asks about settlements (quests,
// villagers, disasters, the chart table, maps) ever sees them.
export const LCELL = 96; // one possible landmark per square of this many tiles
const LMARGIN = 12; // anchors keep this far inside their square: two landmarks are always 24 tiles apart
const CHANCE = 0.4;
const NEAR_ORIGIN = 200; // the start stays wild
const LOWLAND = new Set(['meadow', 'autumn', 'blossom', 'pine', 'sand']);
export { PIER_LENGTH, PORT_LENGTH };
const PORT_CHANCE = 0.16;

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Is the ground within `r` of (x, z) land that is dry and close to level with the middle? -> its height or null
function level(natural, x, z, r, tolerance = 1) {
  const here = natural(x, z);
  if (here.water || here.lava || here.ice || here.land || here.frost > 0 || here.heat > 0) return null;
  for (const [dx, dz] of [[-r, -r], [r, -r], [-r, r], [r, r], [0, -r], [0, r], [-r, 0], [r, 0]]) {
    const t = natural(x + dx, z + dz);
    if (t.water || t.lava || t.ice || t.land || Math.abs(t.h - here.h) > tolerance) return null;
  }
  return Math.max(0, Math.round(here.h * 2) / 2);
}

// The landmark planned for one square of the landmark grid, or null.
// `natural(x, z)`: the untouched terrain. `clear(x, z)`: no settlement near enough to crowd it.
// Finding a spot can mean testing hundreds of tiles (a square far from the sea, walked for a beach).
// `hint` skips that: the number of the spot a search found before (a build's pack), or NO_SPOT. A
// hinted spot is tested as usual; if it fails, the whole square is searched again.
// `found`: an object that gets the number of the spot used, as `found.at` (NO_SPOT for none).
export const NO_SPOT = -1;
export function planLandmark(seed, cellX, cellZ, natural, clear = () => true, hint = undefined, found = null) {
  if (found) found.at = NO_SPOT;
  if (hint === NO_SPOT) return null;
  const lm = planAt(seed, cellX, cellZ, natural, clear, hint, found);
  return lm || hint === undefined ? lm : planAt(seed, cellX, cellZ, natural, clear, undefined, found);
}

// The kind of landmark a square may hold, from the seed alone, or null.
function planKind(seed, cellX, cellZ) {
  if (hash2(cellX, cellZ, seed + 601) < CHANCE) {
    const roll = hash2(cellX, cellZ, seed + 602);
    return roll < 0.22 ? 'ruin' : roll < 0.4 ? 'cottage' : roll < 0.65 ? 'lighthouse' : roll < 0.83 ? 'pier' : 'wreck';
  }
  return hash2(cellX, cellZ, seed + 607) < PORT_CHANCE ? 'port' : null;
}

function planAt(seed, cellX, cellZ, natural, clear, hint, found) {
  // The squares that have always held a landmark keep their kind and place. A port is only ever put in
  // a square that had none, so that a world saved before ports is not moved about.
  const kind = planKind(seed, cellX, cellZ);
  if (!kind) return null;
  const x0 = cellX * LCELL + LMARGIN, span = LCELL - LMARGIN * 2;
  const pick = (n) => [x0 + Math.floor(hash2(cellX, cellZ, seed + 610 + n * 2) * span), cellZ * LCELL + LMARGIN + Math.floor(hash2(cellX, cellZ, seed + 611 + n * 2) * span)];
  const names = { ruin: 'Ruin', cottage: 'Cottage', lighthouse: 'Lighthouse', pier: 'Pier', port: 'Port', wreck: 'Wreck' };
  const place = placeNameFor('landmark', seed, cellX, cellZ);
  let n = 0;
  const rand = () => hash2(cellX * 5 + n, cellZ * 11 - n++, seed + 620);
  let spot = NO_SPOT; // the number of the spot being tested
  const make = (x, z, h, extra) => {
    if (found) found.at = spot;
    return { kind, name: `${place} ${names[kind]}`, x, z, h, key: cellX + ',' + cellZ, ...extra };
  };
  // the spots to test: all of them, or only the hinted one
  const first = (count) => (hint === undefined ? 0 : Math.min(hint, count));
  const last = (count) => (hint === undefined ? count : Math.min(hint + 1, count));

  if (kind === 'ruin' || kind === 'cottage') {
    const r = kind === 'ruin' ? 3 : 6;
    for (let k = first(8); k < last(8); k++) {
      spot = k;
      const [x, z] = pick(k);
      if (Math.hypot(x, z) < NEAR_ORIGIN || !clear(x, z)) continue;
      const t = natural(x, z);
      if (!LOWLAND.has(t.biome) || t.shore) continue;
      const h = level(natural, x, z, r + 1);
      if (h === null) continue;
      if (kind === 'cottage') return make(x, z, h, { radius: r, cells: CottageGenerator.generate(rand).cells });
      // A ruin's footings and fallen bricks reach past the ground it is placed by, so that where ruins
      // stand, and the land kept clear of them, stay as in worlds saved before. That outer ring is its
      // ground only where it is dry and near the ruin's height: elsewhere its bricks are left out.
      const tiles = new Set();
      for (let dz = -RUIN_SPAN; dz <= RUIN_SPAN; dz++) for (let dx = -RUIN_SPAN; dx <= RUIN_SPAN; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) > r + 1) {
          const t = natural(x + dx, z + dz);
          if (t.water || t.lava || t.ice || t.land || Math.abs(t.h - h) > 1) continue;
        }
        tiles.add(dx + ',' + dz);
      }
      return make(x, z, h, { radius: r, tiles, cells: RuinGenerator.generate(rand).cells });
    }
    return null;
  }
  // the coast: walk the square for a beach with the sea in front of it, starting from a hashed point
  const step = 3, side = Math.floor(span / step), start = Math.floor(hash2(cellX, cellZ, seed + 603) * side * side);
  for (let k = first(side * side); k < last(side * side); k++) {
    spot = k;
    const m = (start + k) % (side * side), x = x0 + (m % side) * step, z = cellZ * LCELL + LMARGIN + Math.floor(m / side) * step;
    if (Math.hypot(x, z) < NEAR_ORIGIN) continue;
    const beach = natural(x, z);
    if (beach.water || beach.lava || beach.ice || beach.land || !beach.shore || beach.h > 1.5) continue;
    for (let q = 0; q < 4; q++) {
      const d = DIRS[(q + ((hash2(x, z, seed + 604) * 4) | 0)) % 4], [dx, dz] = d;
      let sea = true;
      for (let i = 1; i <= (kind === 'pier' ? PIER_LENGTH + 1 : kind === 'port' ? PORT_LENGTH + 1 : 3) && sea; i++) {
        const t = natural(x + dx * i, z + dz * i);
        sea = t.water && t.salt;
      }
      if (!sea || !clear(x, z)) continue;
      if (kind === 'pier') {
        // the deck runs out from the beach, three wide: the beach beside it must not be a wall of rock
        const cells = PierGenerator.generate(d).cells, tiles = new Set(cells.keys());
        return make(x, z, 0, { radius: PIER_LENGTH + 1, tiles, cells, dir: d, deck: true });
      }
      if (kind === 'port') {
        const { cells, spot } = PortGenerator.generate(d), tiles = new Set(cells.keys());
        return make(x, z, 0, { radius: PORT_LENGTH + 1, tiles, cells, dir: d, deck: true, spot });
      }
      if (kind === 'wreck') {
        // lying on the beach, three tiles in from the water's edge
        const cx = x - dx * 3, cz = z - dz * 3, h = level(natural, cx, cz, 3, 1.5);
        if (h !== null) return make(cx, cz, h, { radius: 3, cells: WreckGenerator.generate(rand).cells });
        continue;
      }
      const cx = x - dx * 4, cz = z - dz * 4, h = level(natural, cx, cz, 3, 1.5);
      if (h !== null && LOWLAND.has(natural(cx, cz).biome)) return make(cx, cz, h, { radius: 3, cells: LighthouseGenerator.generate().cells, lit: true });
    }
  }
  return null;
}

// Does the landmark's ground include the tile (x, z)? A pier is a strip, a ruin a square with the
// wet or steep tiles of its outer ring left out, and the others a square.
export function landmarkCovers(lm, x, z) {
  const dx = x - lm.x, dz = z - lm.z;
  if (lm.tiles) return lm.tiles.has(dx + ',' + dz);
  return Math.abs(dx) <= lm.radius && Math.abs(dz) <= lm.radius;
}
