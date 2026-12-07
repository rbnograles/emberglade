import { hash2 } from '../../core/noise.js';
import { BIOMES, SHORE, WATER_COLORS, SEABED_COLORS, LAVA_COLORS, ICE_COLORS, bandOf, WATER_BAND_COLORS, BED_BAND_COLORS } from '../../world/terrain/biomes.js';
import { floorOf, solids, BLOCK } from '../../world/terrain/columns.js';
import { MATERIALS, materialAt, terrainPiece } from '../../world/terrain/blocks.js';
import { rgb } from '../engine/voxel.js';
import { FALL_MIN } from '../../world/terrain/landforms.js';

export const CHUNK = 16;

const linearPair = (pair) => pair.map(rgb);
const GROUND = Object.fromEntries(Object.entries(BIOMES).map(([k, b]) => [k, linearPair(b.ground)]));
const SHORE_GROUND = linearPair(SHORE.ground);
const WATER = linearPair(WATER_COLORS);
const BLOSSOM_WATER = linearPair([0x75c9c7, 0x183b75]);
const SIDE_TINT = rgb(0x9a7a5a);
const SEABED = [rgb(SEABED_COLORS.shallow), rgb(SEABED_COLORS.deep)];
// the bands of the sea (see biomes.js) in linear colour
const WATER_BANDS = WATER_BAND_COLORS.map(rgb);
const BED_BANDS = BED_BAND_COLORS.map(rgb);
const FALL = rgb(0xe4f4fb); // the sheet of a waterfall
const LAVA = linearPair(LAVA_COLORS), ICE = linearPair(ICE_COLORS), BOIL = linearPair([0xd9703a, 0xc25a2e]);
const STONE = linearPair([0xb8b4a8, 0xa39f94]); // bare patches on the tops of the stacks
const UNDERSIDE = rgb(0x3b3632); // the underside of rock
const ROCK = { stacks: 1, table: 2, canyon: 3 }; // which layered rock a cliff is drawn in (see the terrain shader)
const DEEP = 0.62; // a bank is darker at its foot than at its lip
const WHITE = [1, 1, 1];
const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const EARTH = rgb(0x8f633f), ROCKFACE = rgb(0x8d8f93); // the colours of bare earth and bare stone
// Visual styling for cleared boss arenas: worn interior blend and tier-tinted boundary ring
const ARENA_FLOOR = rgb(0x9a896e);
const ARENA_RING = {
  legendary: rgb(0xc48b3b),
  mythical: rgb(0x9b6be0),
  abomination: rgb(0xc84338),
  absolute: rgb(0xd93060),
};

// The colour of a block of the ground, by what it is made of. Turf is the caller's business: it
// takes the colour of the tile's own ground.
function blockColour(material) {
  if (material === 'earth' || material === 'turf') return EARTH;
  if (MATERIALS[material].paint !== undefined) return rgb(MATERIALS[material].paint);
  const ore = MATERIALS[material].color;
  if (ore === undefined) return ROCKFACE;
  // ore: the stone it sits in, flecked half and half with its own colour
  const c = rgb(ore);
  return [0, 1, 2].map((i) => (ROCKFACE[i] + c[i]) / 2);
}
// Has the player changed this tile's ground, so that its faces are drawn block by block?
const changed = (t) => t.h0 !== undefined || !!t.hollows || !!t.put;

// The parts of the range a..b that none of `covers` (ranges, lowest first) fill.
export function gaps(a, b, covers) {
  const out = [];
  for (const [lo, hi] of covers) {
    if (hi <= a) continue;
    if (lo >= b) break;
    if (lo > a) out.push([a, lo]);
    a = Math.max(a, hi);
    if (a >= b) break;
  }
  if (a < b) out.push([a, b]);
  return out;
}

// How deep under rock a tile is: 0 in the open, up to 4 far inside a cave.
function cover(gen, x, z) {
  if (!gen.tile(x, z).slabs) return 0;
  let best = 4;
  for (const [dx, dz] of AROUND) {
    for (let n = 1; n < best; n++) {
      if (!gen.tile(x + dx * n, z + dz * n).slabs) {
        best = n;
        break;
      }
    }
  }
  return best;
}
const dimmed = (depth) => 1 - 0.13 * depth;

// the height of the lip above a cliff face, for the moss that grows down from it; NO_LIP where there is none
export const NO_LIP = -10000;
function maker(withRock = false) {
  const pos = [], norm = [], col = [], idx = [], rock = [], lip = [];
  // light: how bright each of the four corners is (1 = full), for shading that fades across the square
  // kind: 0 for an ordinary face, or which layered rock the shader should draw it in
  const quad = (corners, n, c, light = null, kind = 0, lipY = NO_LIP) => {
    const base = pos.length / 3;
    corners.forEach((p, i) => {
      const k = light ? light[i] : 1;
      pos.push(p[0], p[1], p[2]);
      norm.push(n[0], n[1], n[2]);
      col.push(c[0] * k, c[1] * k, c[2] * k);
      if (withRock) {
        rock.push(kind);
        lip.push(lipY);
      }
    });
    if (!light || light[0] + light[2] >= light[1] + light[3]) idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    else idx.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
  };
  const done = () => {
    const out = { pos: new Float32Array(pos), norm: new Float32Array(norm), col: new Float32Array(col), idx: new Uint32Array(idx) };
    if (withRock) {
      out.rock = new Float32Array(rock);
      out.lip = new Float32Array(lip);
    }
    return out;
  };
  return { quad, done };
}

// One upright face of a tile toward a neighbour (dir: 0 +x, 1 -x, 2 +z, 3 -z), from y0 up to y1,
// wound to face outward. lo, hi: how bright its foot and its lip are.
function wall(land, dir, x, z, y0, y1, c, lo, hi, kind) {
  if (dir === 0) land.quad([[x + 1, y0, z], [x + 1, y1, z], [x + 1, y1, z + 1], [x + 1, y0, z + 1]], [1, 0, 0], c, [lo, hi, hi, lo], kind, kind ? y1 : NO_LIP);
  else if (dir === 1) land.quad([[x, y0, z], [x, y0, z + 1], [x, y1, z + 1], [x, y1, z]], [-1, 0, 0], c, [lo, lo, hi, hi], kind, kind ? y1 : NO_LIP);
  else if (dir === 2) land.quad([[x, y0, z + 1], [x + 1, y0, z + 1], [x + 1, y1, z + 1], [x, y1, z + 1]], [0, 0, 1], c, [lo, lo, hi, hi], kind, kind ? y1 : NO_LIP);
  else land.quad([[x, y0, z], [x, y1, z], [x + 1, y1, z], [x + 1, y0, z]], [0, 0, -1], c, [lo, hi, hi, lo], kind, kind ? y1 : NO_LIP);
}

// The ground of one chunk as plain arrays, ready for toGeometry.
// -> { land, water, lava }: the solid ground (with sea and pond beds and all rock), the see-through
// water surface, and the glowing lava.
export function buildTerrain(gen, cx, cz) {
  const land = maker(true), water = maker(), lava = maker();
  const seed = gen.seed ?? 0;
  for (let z = cz * CHUNK; z < (cz + 1) * CHUNK; z++) {
    for (let x = cx * CHUNK; x < (cx + 1) * CHUNK; x++) {
      const t = gen.tile(x, z);
      const k = hash2(x, z, 31), shade = 0.95 + hash2(x, z, 32) * 0.1;
      // the colour of open ground here: also the colour of the top of any rock above it. Dry ground
      // or rock whose biome is still ocean (a village laid over the sea, rock reaching out over it)
      // is drawn as meadow, the grass that grows on all rock risen from the sea.
      const sky = t.land === 'stacks' && t.h >= 6 && hash2(x >> 1, z >> 1, 77) > 0.72 ? STONE : GROUND[t.biome === 'ocean' ? 'meadow' : t.biome];
      const top = [0, 1, 2].map((i) => (sky[0][i] + (sky[1][i] - sky[0][i]) * k) * shade);
      let c;
      if (t.water) {
        // The sea is read in bands of depth. Fresh water (a pond, a stream, a pool) is smooth: sandy bed
        // in the shallows, darker where it is deeper.
        const dep = t.h - t.bed, banded = t.salt && !t.boiling, band = bandOf(dep);
        const depth = Math.min(1, dep / (t.salt ? 9 : 3));
        c = banded
          ? BED_BANDS[band].map((v) => v * shade)
          : [0, 1, 2].map((i) => (SEABED[0][i] + (SEABED[1][i] - SEABED[0][i]) * depth) * shade);
        // the boiling sea of the volcanic region is a murky orange-red
        const w = t.settlementLayout === 'blossom_lake'
          ? BLOSSOM_WATER[0].map((v, i) => v + (BLOSSOM_WATER[1][i] - v) * Math.min(1, dep / 4))
          : t.boiling
          ? [0, 1, 2].map((i) => BOIL[0][i] + (BOIL[1][i] - BOIL[0][i]) * k)
          : banded
            ? WATER_BANDS[band].map((v) => v * (0.97 + 0.06 * k))
            : [0, 1, 2].map((i) => (WATER[0][i] + (WATER[1][i] - WATER[0][i]) * k) * (1 - depth * 0.35));
        // paler where it laps against land: a line of foam along every shore; and a fainter line where one
        // band of depth gives way to the next, brightest at the edge of the shallows where wading ends
        const foam = (gx, gz) => {
          let edge = 1;
          for (const [ox, oz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
            const n = gen.tile(gx + ox, gz + oz);
            if (!n.water) return 1.55;
            if (banded && n.salt && !n.boiling) {
              const nb = bandOf(n.h - n.bed);
              if (nb !== band) edge = Math.max(edge, Math.min(nb, band) === 0 ? 1.35 : 1.15);
            }
          }
          return edge;
        };
        water.quad([[x, t.h, z], [x, t.h, z + 1], [x + 1, t.h, z + 1], [x + 1, t.h, z]], [0, 1, 0], w, [foam(x, z), foam(x, z + 1), foam(x + 1, z + 1), foam(x + 1, z)]);
        // a waterfall: a sheet of water down the edge toward a water tile lower by a tile or more, foamy at its foot
        [[1, 0, 0], [-1, 0, 1], [0, 1, 2], [0, -1, 3]].forEach(([dx, dz, dir]) => {
          const n = gen.tile(x + dx, z + dz);
          if (n.water && t.h - n.h >= FALL_MIN) wall(water, dir, x, z, n.h, t.h, FALL, 1.5, 1);
        });
      } else {
        // ground under rock keeps its biome's own colour: the bare stone patches belong to the top
        const pair = t.ice ? ICE : t.shore ? SHORE_GROUND : t.slabs ? GROUND[t.biome] : sky;
        c = [0, 1, 2].map((i) => (pair[0][i] + (pair[1][i] - pair[0][i]) * k) * shade);
        // ground that has been dug down or built up shows what its top block is made of
        if (changed(t)) {
          const m = materialAt(seed, t, x, t.h - BLOCK, z);
          if (m !== 'turf') c = blockColour(m).map((v) => v * shade);
        }
        // paved ground is bare stone, each flag a shade apart
        if (t.paved && !changed(t)) c = blockColour('stone').map((v) => v * shade * (0.92 + hash2(x, z, 77) * 0.16));
        // a cave floor is bare, darker stone, bluer in a chamber
        if (t.cave && !changed(t)) c = c.map((v, i) => v * (t.cave === 'chamber' ? [0.42, 0.46, 0.55][i] : 0.55));
        // a boss arena: subtly cleared packed-earth floor with a visible perimeter ring at the aggro border
        if (!t.settled && !t.cave && !t.lava && !changed(t)) {
          const arena = gen.arenaAt?.(x, z);
          if (arena) {
            const edge = arena.radius - arena.dist;
            if (edge <= 1.35) {
              const rim = ARENA_RING[arena.tier] ?? ARENA_RING.legendary;
              c = c.map((v, i) => (v * 0.35 + rim[i] * 0.65) * shade);
            } else {
              c = c.map((v, i) => (v * 0.72 + ARENA_FLOOR[i] * 0.28) * shade);
            }
          }
        }
        // lava glows: it gets its own unlit layer just above the rock
        if (t.lava) {
          const g = [0, 1, 2].map((i) => LAVA[0][i] + (LAVA[1][i] - LAVA[0][i]) * k);
          lava.quad([[x, t.h + 0.03, z], [x, t.h + 0.03, z + 1], [x + 1, t.h + 0.03, z + 1], [x + 1, t.h + 0.03, z]], [0, 1, 0], g);
        }
      }
      const h = floorOf(t);
      // under rock the ground is dim, and dimmer the farther it is from open sky
      const dim = t.slabs ? dimmed(cover(gen, x, z)) : 1;
      // the ground darkens a little at the foot of anything taller beside it: a bank, a cliff, a shore
      const nook = (gx, gz) => {
        let n = 0;
        for (const [ox, oz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) if (floorOf(gen.tile(gx + ox, gz + oz)) > h + 0.2) n++;
        return (1 - n * 0.13) * dim;
      };
      land.quad([[x, h, z], [x, h, z + 1], [x + 1, h, z + 1], [x + 1, h, z]], [0, 1, 0], c, [nook(x, z), nook(x, z + 1), nook(x + 1, z + 1), nook(x + 1, z)]);

      // rock above the ground: a top in the colour of open ground (or of what its top block is made
      // of, once it has been dug into or laid), and a dark underside
      if (t.slabs) {
        for (const [lo, hi] of t.slabs) {
          const m = materialAt(seed, t, x, hi - BLOCK, z), lid = m === 'turf' ? top : blockColour(m).map((v) => v * shade);
          land.quad([[x, hi, z], [x, hi, z + 1], [x + 1, hi, z + 1], [x + 1, hi, z]], [0, 1, 0], lid);
          land.quad([[x, lo, z], [x + 1, lo, z], [x + 1, lo, z + 1], [x, lo, z + 1]], [0, -1, 0], UNDERSIDE);
        }
      }

      // Upright faces toward each neighbour: every part of this tile's rock that the neighbour's
      // rock does not cover. In rugged country they are layered rock under a lip in the colour of
      // the top; elsewhere a bank in the darkened colour of the ground.
      const kind = ROCK[t.land] ?? 0;
      // hollows dug under the surface: a dim floor in the colour of what it is cut into, and a dark roof
      if (t.hollows) {
        for (const [lo, hi] of t.hollows) {
          const floor = blockColour(materialAt(seed, t, x, lo - BLOCK, z)).map((v) => v * shade * 0.6);
          land.quad([[x, lo, z], [x, lo, z + 1], [x + 1, lo, z + 1], [x + 1, lo, z]], [0, 1, 0], floor);
          land.quad([[x, hi, z], [x + 1, hi, z], [x + 1, hi, z + 1], [x, hi, z + 1]], [0, -1, 0], UNDERSIDE);
        }
      }
      const mine = t.slabs || t.hollows ? solids(t) : null;
      AROUND.forEach(([dx, dz], dir) => {
        const nt = gen.tile(x + dx, z + dz), nh = floorOf(nt);
        if (!mine && !nt.slabs && !nt.hollows && nh >= h) return; // the usual case: nothing to draw
        const theirs = solids(nt);
        // a face seen from under the neighbour's rock is as dim as the ground there
        const roofed = nt.slabs ? dimmed(cover(gen, x + dx, z + dz)) : 1;
        (mine ?? [[-Infinity, h]]).forEach(([a, b], i) => {
          const lipColour = i === 0 ? c : top; // the ground's own colour, or the grass on top of a slab
          // the dark stone of a castle's cliff, or the darkened colour of the ground
          // (the Sunken Colosseum's weathered terrace stone, its colonnade's pale pillars and the dark gallery behind)
          const bank = t.cliff ? (t.cliff === 'ruin' ? [0.4, 0.41, 0.38] : t.cliff === 'colonnade' ? [0.29, 0.3, 0.29] : t.cliff === 'pillar' ? [0.52, 0.51, 0.46] : t.cliff === 'shadow' ? [0.12, 0.12, 0.13] : [0.16, 0.17, 0.18]).map((v) => v * shade) :lipColour.map((v, j) => v * 0.45 + SIDE_TINT[j] * 0.3);
          for (const [y0, y1] of gaps(a, b, theirs)) {
            // changed ground, or the wall of a hollow in the tile beside it: each block in its own colour
            if (changed(t) || nt.hollows) {
              let y = y0;
              while (y < y1 - 1e-6) {
                const [base, top] = terrainPiece(t, y + 1e-6);
                const m = materialAt(seed, t, x, base, z), up = Math.min(y1, top);
                // the walls of a hollow are dim: a face that looks into a hollow of the tile beside it
                const dim = nt.hollows?.some((hh) => hh[0] <= y && y < hh[1]) ? 0.6 : 1;
                // stone nature left keeps the tile's own look: layered rock in the rugged country,
                // the dark stone under a castle
                const natural = m === 'stone' && !t.put?.some(([lo, hi]) => lo <= y && y < hi);
                if (natural && kind) wall(land, dir, x, z, y, up, WHITE, dim, dim, kind);
                else if (natural && t.cliff) wall(land, dir, x, z, y, up, bank, dim, dim, 0);
                else wall(land, dir, x, z, y, up, m === 'turf' ? bank : blockColour(m).map((v) => v * shade * 0.8), dim, dim, 0);
                y = up;
              }
              continue;
            }
            const under = nt.slabs && y1 <= nt.slabs[0][0] ? roofed : 1;
            if (!kind) {
              wall(land, dir, x, z, y0, y1, bank, DEEP * under, under, 0);
              continue;
            }
            // the top half tile of a cliff keeps the colour of what grows above it
            const lip = y1 === b ? Math.max(y0, y1 - 0.5) : y1;
            if (lip < y1) wall(land, dir, x, z, lip, y1, bank, under, under, 0);
            if (y0 < lip) wall(land, dir, x, z, y0, lip, WHITE, 0.8 * under, under, kind);
          }
        });
      });
    }
  }
  return { land: land.done(), water: water.done(), lava: lava.done() };
}
