import { ROOF_COURSES, SPIRES } from '../../world/settlements/castle-roofs.js';
import { Vox } from '../engine/voxel.js';
import { TWELVE_ORDER, MYTHICS } from '../../game/creatures/mythics.js';
import { HOUSE_BLOCKS } from '../../world/settlements/house-pieces.js';
import { OBJECTS } from '../../world/features/objects.js';
import { STOREY } from '../../world/generation/worldstate.js';
import { MC_PX } from '../../world/terrain/materials.js';
import { hash2 } from '../../core/noise.js';

const TOTEM_VOXEL_SIZE = 0.125;
const TOTEM_VOXEL_HEIGHT = 24;
export const TOTEM_TOP = TOTEM_VOXEL_HEIGHT * TOTEM_VOXEL_SIZE;
export const dewhavenTotemModel = (obj) => obj.lit ? 'dewhaven_totem' : 'dewhaven_totem_empty';

const oak = 0xa16a42, edge = 0x624332, honey = 0xd8a467, iron = 0x6b7481, brass = 0xd08a50;
const brick = (x, y, z) => [0xa75a44, 0xb86e50, 0xc17a5a][Math.abs(x + (y >> 1) + z) % 3];

// The model of a seal stone, by its guardian and its look (see game/twelve.js).
export const sealModel = (obj) => (obj.guardian ? `seal_stone:${obj.guardian}:${obj.look ?? 'lit'}` : 'seal_stone');

// A colour mixed toward white by k (0 to 1).
const lighter = (c, k) => {
  const ch = (s) => Math.min(255, Math.round(((c >> s) & 255) + (255 - ((c >> s) & 255)) * k));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};

function legs(v, width, depth, height) {
  for (const x of [0, width]) for (const z of [0, depth]) v.box(x, 0, z, x, height, z, edge);
  return v;
}

/**
 * Builds an authentic Minecraft 2-step L-shaped stair mesh (`16 × 16` pixel grid) rising toward `+x`.
 *
 * How: Constructs two equal half-rise steps on `MC_PX = 1/16` (`x, z ∈ [-8..7]`, `y ∈ [0..15]`,
 * `ysize = rise / 16`):
 * - Step 1 (`y = 0..7`): full `16 × 16 px` base slab (`x ∈ [-8..7]`, top at `rise / 2`).
 * - Step 2 (`y = 8..15`): uphill `8 × 16 px` upper step (`x ∈ [0..7]`, top at `rise`).
 * Applies material-specific 16px Minecraft pixel textures:
 * - `cut_copper_stairs` / `verdigris_stairs`: 2×2 riveted sub-block bevel seams with tarnished
 *   copper + oxidized verdigris patina flecks matching Minecraft's Cut Copper Stairs.
 * - `acacia_stairs` / `stairs` / `blossom_stairs`: 4px horizontal wood plank boards with dark seams.
 * - `deepslate_stairs` / `stone_stairs` / `stone_steps*`: staggered 8×4px slate/stone brick courses.
 * - `brick_stairs`: red clay brick courses with cream mortar lines.
 * - `frost_stairs`: snow-rimmed ice-stone masonry.
 * Why: Replaces the old 12-step fine ramp with Minecraft's iconic 2-step L-block stair silhouette
 * while `Game.stairHeight()` preserves smooth no-jump walking up every storey and landing.
 * Benefits: Reusable for both world placement (`rise = STOREY` or `0.75/0.5/0.25`) and `1 × 1 × 1`
 * cubic inventory icons (`customRise = 1`).
 *
 * @param {string} id - Stair object id.
 * @param {number[]} colors - Material palette `[mid, light, dark]`.
 * @param {number|null} [customRise=null] - Optional override height (`1` for cubic inventory icons).
 * @returns {ReturnType<Vox['build']>} Built Minecraft L-stair mesh.
 */
export function stairModel(id, colors, customRise = null) {
  const rise = customRise ?? OBJECTS[id]?.rise ?? STOREY;
  const v = new Vox();
  const isCopper = id === 'cut_copper_stairs' || id === 'verdigris_stairs' || !!HOUSE_BLOCKS[id]?.cutMetal;
  const isBrick = id === 'brick_stairs';
  const isWood = id === 'stairs' || id === 'acacia_stairs' || id === 'blossom_stairs' || id === 'spruce_stairs' || id === 'birch_stairs' || id === 'dark_oak_stairs';
  const isFrost = id === 'frost_stairs';
  const isDeepslate = id === 'deepslate_stairs';
  const isCobble = id === 'cobblestone_stairs';
  const isSandstone = id === 'sandstone_stairs';

  const paint = (x, y, z) => {
    const ux = x + 8, uz = z + 8; // 0..15
    if (isCopper) {
      // Exact 2x2 sub-block riveted Cut Metal bevel grid (8x8 sub-squares per 16x16 face)
      const seamX = ux === 0 || ux === 7 || ux === 8 || ux === 15;
      const seamZ = uz === 0 || uz === 7 || uz === 8 || uz === 15;
      const seamY = y === 0 || y === 7 || y === 8 || y === 15;
      if ((seamX && seamZ) || (seamY && (seamX || seamZ))) return colors[2];
      const highlight = ux === 1 || ux === 9 || uz === 1 || uz === 9 || y === 7 || y === 15;
      const patina = hash2(ux * 7 + y * 3, uz * 5 - y, id === 'cut_copper_stairs' ? 41 : 47);
      if (id === 'cut_copper_stairs') {
        if (patina < 0.34) return patina < 0.14 ? 0x52876e : colors[1]; // exposed green oxidation patches
        return highlight ? 0xb37b61 : patina > 0.78 ? colors[2] : colors[0];
      }
      if (id === 'verdigris_stairs') {
        if (patina < 0.18) return 0x678073;
        return highlight ? colors[1] : patina > 0.75 ? colors[2] : colors[0];
      }
      return highlight ? colors[1] : patina > 0.78 ? colors[2] : colors[0];
    }
    if (isBrick) {
      const mortar = y % 4 === 0 || ((ux + (y >> 2) * 4 + uz) % 8 === 0);
      return mortar ? 0xd2cabd : colors[(ux + y + uz) % colors.length];
    }
    if (isWood) {
      // 4px horizontal wooden plank courses with staggered vertical joints
      if (y % 4 === 0) return colors[2] ?? colors[0];
      const joint = ((ux + (y >> 2) * 6) % 12 === 0) && ((uz + (y >> 2) * 5) % 11 === 0);
      if (joint) return colors[2] ?? colors[0];
      return colors[(Math.floor(y / 4) + ((ux + uz) >> 3)) % colors.length];
    }
    if (isCobble) {
      const n = hash2((ux >> 1) * 7 + (y >> 1) * 5, (uz >> 1) * 11 + y, 31);
      if ((y % 4 === 0 || (ux + uz) % 4 === 0) && n < 0.45) return colors[2];
      return n > 0.65 ? colors[1] : colors[0];
    }
    if (isSandstone) {
      if (y === 0 || y === 7 || y === 8 || y === 15) return colors[2];
      return (ux + y * 3 + uz) % 5 === 0 ? colors[1] : colors[0];
    }
    if (isFrost && (y === 7 || y === 15)) {
      return (ux + uz) & 1 ? 0xf2f9fc : colors[1];
    }
    // Stone / Deepslate 8x4px staggered tile/brick masonry courses
    if (y % 4 === 0) return isDeepslate ? 0x22252c : (colors[2] ?? 0x6f747c);
    const joint = ((ux + uz + (y >> 2) * 4) % 8 === 0);
    if (joint) return colors[2] ?? colors[1];
    return colors[(ux + (y >> 2) + (uz >> 2)) % colors.length];
  };

  // Step 1: full 16x16 base slab (y = 0..7)
  v.box(-8, 0, -8, 7, 7, 7, paint);
  // Step 2: uphill 8x16 back half (x = 0..7, y = 8..15)
  v.box(0, 8, -8, 7, 15, 7, paint);
  return v.build(MC_PX, { ysize: rise / 16, center: false, bottom: true });
}

export function homesteadModels(m) {
  const add = (id, vox, size = 0.125, bottom = false) => m.later(id, () => vox.build(size, { bottom }));
  const glassEdge = 0x89b4be, glassFace = 0xc0ebf3;
  const cubeFrame = new Vox();
  for (const x of [0, 7]) for (const z of [0, 7]) cubeFrame.box(x, 0, z, x, 11, z, glassEdge);
  for (const y of [0, 11]) for (const side of [0, 7]) {
    cubeFrame.box(0, y, side, 7, y, side, glassEdge).box(side, y, 0, side, y, 7, glassEdge);
  }
  add('glass_block', cubeFrame);
  add('glass_block_clear', new Vox().box(0, 0, 0, 7, 11, 7, glassFace));
  const paneFrame = new Vox().box(0, 0, 0, 7, 0, 0, glassEdge).box(0, 11, 0, 7, 11, 0, glassEdge)
    .box(0, 1, 0, 0, 10, 0, glassEdge).box(7, 1, 0, 7, 10, 0, glassEdge);
  add('glass_pane', paneFrame);
  add('glass_pane_clear', new Vox().box(0, 0, 0, 7, 11, 0, glassFace));
  for (const [id, spec] of Object.entries(HOUSE_BLOCKS)) {
    const { colors, stairs, trapdoor, metalTrapdoor, door, metalDoor, fence, gate, bars, lantern, woodStyle, stoneStyle } = spec;
    if (id === 'arch_bracket') {
      // Keep the supporting 1x1x1 block on the cell center with the corbel projecting toward its front.
      m.later(id, () => new Vox().box(-4, 0, -4, 3, 7, 3, colors[0])
        .box(-4, 4, 4, 3, 7, 4, colors[1]).box(-4, 6, 5, 3, 7, 6, colors[2])
        .build(0.125, { center: false, bottom: true }));
      continue;
    }
    if (stairs) {
      m.later(id, () => stairModel(id, colors));
      continue;
    }
    if (trapdoor || id === 'oak_trapdoor') {
      // 16x16x3 px Minecraft trapdoor (wood waffle-grille or riveted metal grate)
      const td = new Vox();
      td.box(-8, 0, 5, 7, 15, 7, (x, y) => {
        const ux = x + 8;
        if (metalTrapdoor) {
          const rim = ux <= 2 || ux >= 13 || y <= 2 || y >= 13 || ((ux === 7 || ux === 8) && (y >= 6 && y <= 9));
          const barsHole = (ux >= 4 && ux <= 6 || ux >= 9 && ux <= 11) && ((y >= 4 && y <= 6) || (y >= 9 && y <= 11));
          if (barsHole) return null;
          return rim ? colors[2] : (ux + y) % 2 === 0 ? colors[1] : colors[0];
        }
        const border = ux <= 2 || ux >= 13 || y <= 2 || y >= 13 || (ux >= 7 && ux <= 8) || (y >= 7 && y <= 8);
        if (!border) return null;
        if ((ux === 0 || ux === 15) && (y === 3 || y === 12)) return iron;
        return (ux + y) % 3 === 0 ? colors[2] : (y & 2 ? colors[1] : colors[0]);
      });
      for (const [k, cell] of [...td.m.entries()]) if (cell[3] === null) td.m.delete(k);
      m.later(id, () => td.build(MC_PX, { center: false, bottom: true }));
      continue;
    }
    if (door) {
      // 16x24x3 px Minecraft door leaf inside frame (closed/open/item variants)
      const leafCol = (x, y, z) => {
        if (metalDoor && y >= 15 && y <= 20 && (x === -4 || x === -3 || x === 2 || x === 3)) return colors[2];
        if (metalDoor && y >= 15 && y <= 20 && x >= -4 && x <= 3 && (y === 15 || y === 20)) return colors[1];
        if (y === 0 || y === 10 || y === 11 || y === 22) return colors[2];
        if (!metalDoor && (x + 8) % 3 === 0) return colors[2];
        return ((x + z) & 1) ? colors[1] : colors[0];
      };
      const frame = () => new Vox()
        .box(-8, 0, -2, -8, 23, 1, colors[2]).box(7, 0, -2, 7, 23, 1, colors[2])
        .box(-7, 23, -2, 6, 23, 1, colors[2]);
      const closed = () => frame().box(-7, 0, -1, 6, 22, 0, leafCol)
        .box(3, 10, -2, 4, 12, -2, metalDoor ? 0x2a2e36 : iron).box(3, 10, 1, 4, 12, 1, metalDoor ? 0x2a2e36 : iron)
        .set(4, 11, -2, 0xd4a448).set(4, 11, 1, 0xd4a448)
        .build(MC_PX, { center: false });
      const open = () => frame().box(-7, 0, -1, -6, 22, 7, (x, y, z) => {
        if (y === 0 || y === 10 || y === 11 || y === 22) return colors[2];
        if (!metalDoor && z % 3 === 0) return colors[2];
        return ((x + z) & 1) ? colors[1] : colors[0];
      })
        .box(-5, 10, 5, -5, 12, 6, metalDoor ? 0x2a2e36 : iron).set(-5, 11, 6, 0xd4a448)
        .build(MC_PX, { center: false });
      m.later(id + '_closed', closed);
      m.later(id + '_open', open);
      m.same(id, id + '_closed');
      continue;
    }
    if (fence) {
      // 4/16 x 16/16 x 4/16 Minecraft fence post + connecting rails
      const post = () => new Vox().box(-2, 0, -2, 1, 15, 1, (x, y, z) => ((x + z) & 1 ? colors[1] : colors[0])).build(MC_PX, { center: false });
      const arm = () => new Vox().box(2, 6, -1, 7, 8, 0, colors[0]).box(2, 12, -1, 7, 14, 0, colors[2]).build(MC_PX, { center: false });
      m.later(id + '_post', post);
      m.later(id + '_arm', arm);
      m.same(id, id + '_post');
      continue;
    }
    if (gate) {
      const base = () => new Vox().box(0, 0, 0, 0, 6, 0, colors[2]).box(7, 0, 0, 7, 6, 0, colors[2]);
      add(id, base().box(1, 2, 0, 6, 2, 0, colors[1]).box(1, 5, 0, 6, 5, 0, colors[1]).box(3, 3, 0, 3, 4, 0, colors[0]));
      add(id + '_open', base().box(0, 2, 1, 0, 2, 5, colors[1]).box(0, 5, 1, 0, 5, 5, colors[1]));
      continue;
    }
    if (bars) {
      // 16x24x2 px Minecraft metal bars grille
      const bv = new Vox();
      bv.box(-8, 0, -1, 7, 1, 0, colors[2]).box(-8, 22, -1, 7, 23, 0, colors[2]).box(-8, 11, -1, 7, 12, 0, colors[2]);
      for (const x of [-7, -3, 1, 5]) bv.box(x, 2, -1, x + 1, 21, 0, (xx, yy) => (yy % 4 === 0 ? colors[1] : colors[0]));
      m.later(id, () => bv.build(MC_PX, { center: false, bottom: true }));
      continue;
    }
    if (lantern) {
      // 6x9x6 px Minecraft metal lantern (Gold / Silver)
      const lv = new Vox()
        .box(-3, 0, -3, 2, 0, 2, colors[2]).box(-3, 6, -3, 2, 6, 2, colors[2])
        .box(-3, 1, -3, -3, 5, -3, colors[2]).box(2, 1, -3, 2, 5, -3, colors[2])
        .box(-3, 1, 2, -3, 5, 2, colors[2]).box(2, 1, 2, 2, 5, 2, colors[2])
        .box(-2, 1, -2, 1, 5, 1, 0xffd27a).box(-1, 2, -1, 0, 4, 0, 0xfff2b0)
        .box(-2, 7, -2, 1, 7, 1, colors[0]).box(-1, 8, -1, 0, 8, 0, colors[1]);
      m.later(id, () => lv.build(MC_PX, { center: false }));
      continue;
    }
    if (woodStyle) {
      add(id, new Vox().box(0, 0, 0, 7, 11, 7, (x, y, z) => {
        if (y % 3 === 0) return colors[2];
        const joint = ((x + z + Math.floor(y / 3) * 3) % 6 === 0);
        return joint ? colors[2] : (y >> 1) & 1 ? colors[1] : colors[0];
      }), 0.125, true);
      continue;
    }
    if (stoneStyle) {
      add(id, new Vox().box(0, 0, 0, 7, 11, 7, (x, y, z) => {
        if (id === 'sandstone_wall') return y % 4 === 0 ? colors[2] : colors[(x + y + z) % 2];
        if (id === 'cobblestone_wall') {
          const n = hash2(x * 7 + y, z * 5, 33);
          return n < 0.25 ? colors[2] : n > 0.72 ? colors[1] : colors[0];
        }
        if (y % 3 === 0 || ((x + z + Math.floor(y / 3) * 4) % 4 === 0)) return colors[2];
        return colors[Math.abs(x + y * 2 + z) % 3];
      }), 0.125, true);
      continue;
    }
    if (id === 'paper_lantern') {
      // MC Autumn House Paper Lantern: 8x12x8 px glowing shoji lantern with dark oak caps & iron chain
      const pl = new Vox()
        .box(-4, 1, -4, 3, 2, 3, colors[2])
        .box(-4, 9, -4, 3, 10, 3, colors[2])
        .box(-3, 2, -3, 2, 9, 2, (x, y, z) => ((x === -3 || x === 2) && (z === -3 || z === 2) ? 0x5c3c22 : ((y === 5 || y === 6) ? colors[1] : colors[0])))
        .box(-1, 10, -1, 0, 12, 0, iron)
        .box(-1, 0, -1, 0, 0, 0, 0xc99a3e);
      m.later(id, () => pl.build(MC_PX, { center: false, bottom: true }));
      continue;
    }
    if (id === 'pumpkin_block') {
      // Placeable 1x1x1 Carved / Ribbed Autumn Pumpkin cube (8x8x8 at 0.125, full STOREY on wall or 1x1x1 prop)
      const pb = new Vox().box(-4, 0, -4, 3, 7, 3, (x, y, z) => {
        if (z === 3 && ((y === 4 && (x === -2 || x === 1)) || (y === 2 && x >= -2 && x <= 1))) return 0x3b1f0e;
        if (y === 7 && x >= -1 && x <= 0 && z >= -1 && z <= 0) return colors[2];
        const rib = ((x + 4) & 1) === 0 || ((z + 4) & 1) === 0;
        return rib ? colors[1] : colors[0];
      });
      m.later(id, () => pb.build(0.125, { center: false, bottom: true }));
      continue;
    }
    const v = new Vox();
    for (let x = 0; x < 8; x++) {
      v.box(x, 0, 0, x, 11, 7, (a, y, z) => {
        if (id === 'sod_block') return y >= 9 ? colors[(x + z) % 2] : colors[2];
        if (id === 'dark_oak_log') {
          if ((y === 0 || y === 11) && x >= 1 && x <= 6 && z >= 1 && z <= 6) {
            return (x === 1 || x === 6 || z === 1 || z === 6) ? 0x6e4a2c : 0x9c7248;
          }
          return (x + z) % 2 === 0 ? colors[0] : (hash2(x * 5 + z, y * 3, 21) < 0.4 ? colors[1] : colors[2]);
        }
        if (id.startsWith('verdigris_')) {
          const seam = x === 0 || x === 3 || x === 4 || x === 7 || z === 0 || z === 3 || z === 4 || z === 7 || y % 6 === 0;
          return seam ? colors[2] : colors[(Math.floor(y / 3) + Math.floor((x + z) / 4)) % 2];
        }
        return colors[Math.abs(x * 13 + y * 7 + z * 17 + (x ^ z ^ y)) % 3];
      });
    }
    add(id, v, 0.125, true);
  }
  add('snow_floor', new Vox().box(0, 0, 0, 7, 1, 7, (x, y, z) => (x + z) % 3 ? 0xf1f6f9 : 0xc9dce6), 0.125, true);
  add('ward_totem', new Vox()
    .box(0, 0, 0, 7, 1, 7, 0x667b78).box(1, 2, 1, 6, 3, 6, 0x809c94)
    .box(2, 4, 2, 5, 15, 5, 0x506363).box(1, 8, 2, 6, 9, 5, 0x997446)
    .box(1, 15, 1, 6, 16, 6, 0xb69654)
    .box(2, 17, 2, 5, 21, 5, 0x7bded1).box(3, 22, 3, 4, TOTEM_VOXEL_HEIGHT - 1, 4, 0xb3fff0), TOTEM_VOXEL_SIZE);
  add('dewhaven_totem_empty', new Vox()
    .box(0, 0, 0, 7, 1, 7, 0x4f5a5c).box(1, 2, 1, 6, 3, 6, 0x627070)
    .box(1, 4, 1, 6, 5, 6, 0x86693d).box(2, 4, 2, 5, 5, 5, 0x262e32));
  add('dewhaven_totem', new Vox()
    .box(0, 0, 0, 7, 1, 7, 0x5c6d6b).box(1, 2, 1, 6, 3, 6, 0x748a84)
    .box(2, 4, 2, 5, 15, 5, 0x48585a).box(1, 8, 2, 6, 9, 5, 0x9c7b48)
    .box(1, 15, 1, 6, 16, 6, 0xc29e56)
    .box(2, 17, 2, 5, 21, 5, 0x58c4ba).box(3, 22, 3, 4, TOTEM_VOXEL_HEIGHT - 1, 4, 0xffe49e), TOTEM_VOXEL_SIZE);
  // A ridged roof and a full-storey stair in each of the three building materials.
  const families = [
    ['roof', 'stairs', [0x984d3e, 0xb5634f, 0xa85644], [oak, honey, edge]],
    ['slate_roof', 'stone_stairs', [0x5f6b7a, 0x6f7c8c, 0x566170], [0x9a9fa6, 0xa8adb4, 0x767b82]],
    ['tile_roof', 'brick_stairs', [0xc9603f, 0xd9744e, 0xb85436], [0xb55942, 0xc4674e, 0x8e4230]],
  ];
  for (const [roofId, stairsId, tiles, treads] of families) {
    const roof = new Vox();
    for (let x = 0; x < 8; x++) {
      const rise = Math.min(x, 7 - x);
      roof.box(x, rise, 0, x, rise + 1, 7, (a, b, z) => tiles[(x + (z >> 1)) % 3]);
    }
    add(roofId, roof, 0.125, true);
    m.later(stairsId, () => stairModel(stairsId, treads));
  }
  for (const id of ['stone_steps', 'stone_steps_half', 'stone_steps_quarter']) {
    m.later(id, () => stairModel(id, [0x9a9fa6, 0xa8adb4, 0x767b82]));
  }
// ---- castle pieces ----
  const stone = (x, y, z) => [0x9a9fa6, 0xa8adb4, 0x8b9098][Math.abs(x * 3 + y * 5 + z * 7) % 3];
  // battlement: a 1x1x1 parapet with one tooth, so a row of them reads as crenellations from any side
  // Cut on the same grid as a wall, so the faces it presses against its neighbours can be left out.
  m.later('battlement', () => new Vox().box(0, 0, 0, 3, 1, 3, stone).box(1, 2, 1, 2, 3, 2, stone).box(0, 1, 0, 3, 1, 3, 0xb8bdc4).build(0.25, { ysize: 0.25 }));
  // the mount a tower's weapon turns on: a squat stone drum with an iron ring (WEAPON_RISE in game.js)
  const mount = new Vox().box(0, 0, 0, 7, 1, 7, stone).box(1, 2, 1, 6, 2, 6, 0x5a626c);
  add('ballista_mount', mount);
  add('cannon_mount', mount);
  // spire: a tall cone that caps a round tower (radius 1 is three tiles across, 3 is seven), with a
  // pennant at its tip. The wider ones have an oak band round the eave.
  const SPIRE_LOOK = {
    '': [[0x4f5f78, 0x5f7090, 0x44526a], 0xd9432f],
    _red: [[0xb85436, 0xc9603f, 0xa54a30], 0x3d7fbd],
    _teal: [[0x3f9a8a, 0x52b09e, 0x347f72], 0xe0b040],
  };
  for (const { id, colour, radius } of SPIRES) {
    const [tiles, flag] = SPIRE_LOOK[colour], v = new Vox(), R = 4 * radius + 3, H = [22, 30, 40][radius - 1];
    for (let y = 0; y < H; y++) {
      const r = R * (1 - y / H) + 0.7;
      for (let z = -R - 1; z <= R; z++) for (let x = -R - 1; x <= R; x++) {
        const d = Math.hypot(x + 0.5, z + 0.5);
        if (d <= r) v.set(x, y, z, y === 0 ? 0x3a4456 : radius > 1 && y < 3 ? oak : tiles[(y + ((x + z) >> 1) + 60) % 3]);
      }
    }
    v.box(-1, H, -1, 0, H + 1, 0, 0x6b7481).box(0, H + 2, 0, 0, H + 6, 0, 0x6b7481).box(1, H + 4, 0, 3, H + 6, 0, flag).set(4, H + 5, 0, flag);
    add(id, v, 0.25);
  }
  // a tall pitched roof, one tile deep per course: n rises toward +z, s falls away, the ridge joins them
  const slate = (x, y, z) => [0x4f5f78, 0x5f7090, 0x44526a][Math.abs(x + (y >> 1) * 2 + (z >> 1)) % 3];
  // The fill shows only where a roof ends in a gable: dark under slate, brick under clay, and boards
  // under shingles, so a cottage's gable reads as timber.
  // The third colour is the trim: the bargeboard along a gable end and the frame of a dormer.
  const ROOF_LOOK = {
    castle: [slate, () => 0x403c39, 0x6e4a2e],
    clay: [(x, y, z) => [0xc9603f, 0xd9744e, 0xb85436][Math.abs(x + (y >> 1) * 2 + (z >> 1)) % 3], () => 0x8a4a33, 0xe9dcc4],
    shingle: [(x, y, z) => [0x8f5f38, 0xa06c40, 0x7f5330][Math.abs(x + (y >> 1) * 2 + (z >> 1)) % 3], (x, y) => (y % 2 ? 0xc8a06a : 0xb88f5c), 0x3b2a1e],
    // weathered copper: teal with a fresher streak, and a gilt ridge
    copper: [(x, y, z) => [0x4f9a8c, 0x5fae9c, 0x438577][Math.abs(x + (y >> 1) * 2 + (z >> 1)) % 3], () => 0x3d5a52, 0xc9a24a],
    terracotta: [(x, y, z) => [0xe07a32, 0xf08c42, 0xcc6a2a][Math.abs(x + (y >> 1) * 2 + (z >> 1)) % 3], () => 0x9a4e26, 0xf2e2c4],
    pagoda: [(x, y, z) => [0x262c3a, 0x313a4a, 0x3e485b][Math.abs(x + (y >> 1) * 2 + (z >> 1)) % 3], () => 0x292630, 0x4c4b58],
  };
  // Four steps to the tile, like a stair of blocks: a whole castle of roofs stays light to draw.
  // A gable end is a slope with a raised trim on one edge that flicks down at the eave; a ridge end
  // carries the trim over the top; a dormer is a slope with a gabled window standing out of it.
  for (const { id, shape, tier, material } of ROOF_COURSES) {
    const v = new Vox(), [tile, fill, trim] = ROOF_LOOK[material];
    const gable = shape === 'gable_l' || shape === 'gable_r', ridgeEnd = shape === 'ridge_end';
    const edgeX = shape === 'gable_r' ? 3 : 0;
    for (let z = 0; z < 4; z++) for (let x = 0; x < 4; x++) {
      const ridge = Math.min(z, 3 - z);
      const rise = shape === 'slope' || gable || shape === 'dormer' ? z : shape === 'corner' ? Math.min(x, z)
        : shape === 'ridge' || ridgeEnd ? ridge : Math.min(x, 3 - x, ridge);
      // On a pagoda, the corner lifts above the eave and falls back toward the next course.
      const flare = shape === 'corner' && tier === 0 ? Math.max(0, 3 - x - z) : 0;
      const top = material === 'pagoda' ? Math.floor((tier * 4 + rise) * 0.72) + flare : tier * 4 + rise;
      v.box(x, 0, z, x, top, z, fill).set(x, top, z, tile);
      if ((gable && x === edgeX) || (ridgeEnd && x === 0)) v.set(x, top + 1, z, trim);
    }
    if (gable) v.set(edgeX, Math.max(0, tier * 4 - 1), 0, trim);
    if (shape === 'dormer') {
      const b = tier * 4;
      v.box(0, b, 0, 3, b + 3, 3, fill).box(0, b, 0, 0, b + 3, 0, trim).box(3, b, 0, 3, b + 3, 0, trim)
        .box(1, b, 0, 2, b, 0, trim).box(1, b + 3, 0, 2, b + 3, 0, trim)
        .box(0, b + 4, 0, 3, b + 4, 3, tile).box(1, b + 5, 0, 2, b + 5, 3, tile);
      for (const x of [1, 2]) for (const y of [b + 1, b + 2]) v.m.delete(`${x},${y},0`); // the window, glazed apart
      v.box(1, b + 1, 1, 2, b + 2, 1, 0x2a2622);
      // its pane, at the same place in an uncentred model (the course itself is centred on x and z)
      const pane = new Vox().box(-1, b + 1, -2, 0, b + 2, -2, 0xffffff);
      m.later(id.replace(/_dormer_/, '_dormer_glass_'), () => pane.build(0.25, { center: false, jitter: 0 }));
    }
    // Eaves overhang the walls, so their underside is visible from the street.
    add(id, v, 0.25, true);
  }
  add('stone_arch', new Vox().box(0, 0, 2, 0, 9, 5, stone).box(7, 0, 2, 7, 9, 5, stone)
    .box(0, 9, 2, 1, 10, 5, stone).box(6, 9, 2, 7, 10, 5, stone)
    .box(1, 10, 2, 6, 11, 5, stone).box(3, 10, 1, 4, 11, 6, 0xc2bdac));
  add('stone_pier', new Vox().box(0, 0, 0, 5, 1, 5, stone).box(1, 2, 1, 4, 9, 4, stone)
    .box(0, 10, 0, 5, 11, 5, stone));
  // a block of stone with a narrow opening through it, on a wall's grid so it sits flush in one
  const loop = new Vox().box(0, 0, 0, 3, 5, 3, stone);
  for (let y = 2; y <= 4; y++) for (let z = 0; z <= 3; z++) for (const x of [1, 2]) loop.m.delete(`${x},${y},${z}`);
  m.later('slit_window', () => loop.build(0.25, { jitter: 0.07 }));
  greatGateModels(m, stone);
  add('chart_table', legs(new Vox(), 6, 5, 3).box(0, 4, 0, 6, 4, 5, oak)
    .box(1, 5, 1, 5, 5, 4, 0xe9d19b).box(2, 5, 2, 4, 5, 2, 0x739aa0).set(4, 6, 3, brass));
  const RISE = 6;
  for (let k = 0; k < 3; k++) {
    for (const dir of ['n', 's']) {
      const v = new Vox();
      for (let z = 0; z < 8; z++) {
        const top = k * RISE + Math.floor(((dir === 'n' ? z : 7 - z) * RISE) / 8);
        v.box(0, 0, z, 7, top, z, 0x39424f).box(0, top, z, 7, top + 1, z, slate);
      }
      add('pitch_' + dir + k, v, 0.125, true);
    }
  }
  {
    const v = new Vox();
    for (let z = 0; z < 8; z++) {
      const top = 3 * RISE + Math.min(z, 7 - z, 1);
      v.box(0, 0, z, 7, top, z, 0x39424f).box(0, top, z, 7, top + 1, z, slate);
    }
    add('pitch_ridge', v.box(0, 3 * RISE + 2, 3, 7, 3 * RISE + 3, 4, 0x2f3846), 0.125, true);
  }
  add('brick_wall', new Vox().box(0, 0, 0, 3, 5, 3, brick), 0.25, true);
  // timber framing: oak posts at the corners and beams at the foot, the middle and the top stand
  // proud, and the plaster between them sits an eighth of a tile back, so a row of them reads as a
  // half-timbered front with depth, not a painted one. Fine across, coarse in height, to stay light.
  {
    const beam = (x, y, z) => [0x5b3a24, 0x66432a][(x + y + z) % 2], plaster = (x, y, z) => [0xeadfc6, 0xe0d3b6, 0xe6d9bd][(x * 3 + y + z * 5) % 3];
    const frame = () => {
      const v = new Vox();
      for (const y of [0, 3, 5]) v.box(0, y, 0, 7, y, 7, beam);
      for (const x of [0, 7]) for (const z of [0, 7]) v.box(x, 1, z, x, 4, z, beam);
      for (const y of [1, 2, 4]) v.box(1, y, 1, 6, y, 6, plaster);
      return v;
    };
    m.later('timber_wall', () => frame().build(0.125, { ysize: 0.25 }));
    // the same wall standing out over the street on a jetty, carried on two curved brackets that
    // reach down and back to the wall below (the street is +z, the house -z)
    m.later('timber_wall_jetty', () => {
      const v = frame();
      for (const x of [0, 7]) v.set(x, -1, 1, 0x5b3a24).set(x, -1, 0, 0x5b3a24).set(x, -2, 0, 0x5b3a24).set(x, -3, 0, 0x5b3a24);
      return v.build(0.125, { ysize: 0.25 });
    });
    // the grain silo's top storey: the same frame with a diagonal brace standing proud on every face
    const brace = new Vox();
    for (const y of [0, 3, 5]) brace.box(0, y, 0, 7, y, 7, beam);
    for (const x of [0, 7]) for (const z of [0, 7]) brace.box(x, 1, z, x, 4, z, beam);
    for (const y of [1, 2, 4]) brace.box(1, y, 1, 6, y, 6, plaster);
    for (const [a, y] of [[2, 1], [3, 1], [4, 2], [5, 4]]) brace.set(a, y, 0, beam).set(7 - a, y, 7, beam).set(0, y, 7 - a, beam).set(7, y, a, beam);
    m.later('timber_wall_brace', () => brace.build(0.125, { ysize: 0.25 }));
  }
  // round logs laid crosswise, the cut ends showing pale at the corners of every other course
  {
    const v = new Vox();
    for (let y = 0; y < 6; y++) {
      v.box(0, y, 0, 7, y, 7, (x, yy, z) => (yy % 2 ? [0x7a4e2c, 0x6f4628][(x + z) % 2] : [0x6a4226, 0x5e3a21][(x + z) % 2]));
      if (y % 2 === 0) for (const x of [0, 7]) for (const z of [0, 7]) v.set(x, y, z, 0xc89a62);
    }
    m.later('log_wall', () => v.build(0.125, { ysize: 0.25 }));
  }
  // Textured whitewashed cream plaster over a chiseled stone brick footing (matches MC Autumn House infill)
  m.later('stucco_wall', () => new Vox().box(0, 2, 0, 7, 11, 7, (x, y, z) => [0xf2e6d0, 0xeadbc2, 0xf7efe0][Math.abs(x * 3 + y * 5 + z) % 3])
    .box(0, 0, 0, 7, 1, 7, (x, y, z) => (y === 1 && (x + z) % 4 === 0 ? 0x767a82 : [0x9a9fa6, 0x8b9098][Math.abs(x + z) % 2]))
    .build(0.125, { bottom: true }));
  add('brick_floor', new Vox().box(0, 0, 0, 7, 0, 7, brick), 0.125, true);
  // pale dressed slabs, two to a tile, for quays, bridges and wall walks
  add('paving', new Vox().box(0, 0, 0, 7, 0, 7, (x, y, z) => (x === 3 || z === 3 ? 0x9a978f : [0xd6d1c4, 0xcbc6b8, 0xdedad0][((x >> 2) + (z >> 2) * 2) % 3])));
  // fieldstone: rounded cobbles, some mossy, in a wall a little lower than a full storey
  add('fieldstone_wall', new Vox().box(0, 0, 0, 7, 5, 7, (x, y, z) => {
    const k = Math.abs(((x >> 1) * 7 + (y >> 1) * 13 + (z >> 1) * 5) % 9);
    return y % 2 === 0 && x % 2 === 0 ? 0x6e6a62 : k < 2 ? 0x6f8a4a : k < 4 ? 0x8d8a82 : k < 7 ? 0xa29e94 : 0x7d7a72;
  }).box(0, 6, 0, 7, 6, 7, (x, y, z) => ((x + z) % 3 ? 0x6f8a4a : 0x5f7a3e)), 0.125);
  // a bridge parapet: a coped rail on short balusters
  add('stone_rail', new Vox().box(0, 0, 1, 7, 0, 6, 0x9a978f).box(0, 4, 1, 7, 5, 6, 0xc8c3b6).box(0, 6, 1, 7, 6, 6, 0xdedad0)
    .box(0, 1, 2, 1, 3, 5, 0xb6b1a4).box(6, 1, 2, 7, 3, 5, 0xb6b1a4).box(3, 1, 2, 4, 3, 5, 0xb6b1a4), 0.125);
  // A window set deep in its wall, front toward +z: a dark frame and a lintel standing proud, a sill
  // that juts past the wall face, a cross of glazing bars, and shutters folded back against the wall
  // either side. The panes are a model of their own ('window_glass'), lit from inside after dusk.
  const shutter = (x, y) => (y % 2 ? 0x3f6e57 : 0x355d49);
  m.later('window', () => new Vox().box(-4, 0, -1, 3, 2, 1, oak).box(-5, 3, -1, 4, 3, 4, honey)
    .box(-4, 4, -1, -4, 10, 2, edge).box(3, 4, -1, 3, 10, 2, edge).box(-5, 11, -1, 4, 11, 4, edge)
    .box(-1, 4, 0, 0, 10, 0, honey).box(-3, 7, 0, 2, 7, 0, honey)
    .box(-7, 4, 4, -6, 10, 4, shutter).box(5, 4, 4, 6, 10, 4, shutter)
    .build(0.125, { center: false }));
  // the cottage's window: the same deep window in a red frame with red shutters, and the same panes
  const redShutter = (x, y) => (y % 2 ? 0xa8322a : 0x922a23);
  m.later('window_red', () => new Vox().box(-4, 0, -1, 3, 2, 1, 0x8e2b22).box(-5, 3, -1, 4, 3, 4, 0xf0e6d2)
    .box(-4, 4, -1, -4, 10, 2, 0x7a241d).box(3, 4, -1, 3, 10, 2, 0x7a241d).box(-5, 11, -1, 4, 11, 4, 0x7a241d)
    .box(-1, 4, 0, 0, 10, 0, 0xf0e6d2).box(-3, 7, 0, 2, 7, 0, 0xf0e6d2)
    .box(-7, 4, 4, -6, 10, 4, redShutter).box(5, 4, 4, 6, 10, 4, redShutter)
    .build(0.125, { center: false }));
  // A chimney stack's top: mixed stone, a corbelled ring standing out a little below the top, a
  // dark flue, and a brick-red lip.
  {
    const grey = (x, y, z) => [0x9a9fa6, 0xa8adb4, 0x8b9098][Math.abs(x * 3 + y + z * 5) % 3];
    const v = new Vox().box(0, 0, 0, 3, 5, 3, grey).box(-1, 4, -1, 4, 4, 4, grey);
    for (const x of [1, 2]) for (const z of [1, 2]) v.set(x, 5, z, 0x1f1b19);
    v.set(0, 5, 0, 0xa75a44).set(3, 5, 3, 0xa75a44);
    m.later('chimney_cap', () => v.build(0.25, { jitter: 0.05 }));
  }
  // A lantern on an iron bracket out of the wall behind it (the back of its tile, -z), hung high
  // between the upper windows; its light is a fire light, gathered with the lanterns.
  m.later('wall_lantern', () => new Vox().box(-1, 10, -4, 0, 10, -1, iron).box(-1, 9, -4, 0, 9, -4, iron)
    .box(-1, 8, -2, 0, 8, -2, iron).box(-2, 7, -3, 1, 7, 0, iron).box(-2, 3, -3, 1, 3, 0, iron)
    .box(-2, 4, -3, -2, 6, -3, iron).box(1, 4, -3, 1, 6, -3, iron).box(-2, 4, 0, -2, 6, 0, iron).box(1, 4, 0, 1, 6, 0, iron)
    .box(-1, 4, -2, 0, 6, -1, 0xffcf7a)
    .build(0.125, { center: false }));
  // a hoist beam out of a silo's gable: the beam, a chain off its end and a lantern on the chain.
  // Its tile is in front of the wall (the wall is -z); the lantern's light is a fire light.
  m.later('hoist_beam', () => new Vox().box(-1, 20, -4, 0, 21, 7, 0x5b3a24).box(-2, 19, -4, 1, 22, -3, 0x4a2f1d)
    .box(0, 13, 6, 0, 19, 6, iron).box(-1, 12, 5, 1, 12, 7, iron).box(-1, 8, 5, 1, 11, 7, 0xffcf7a).box(-1, 7, 5, 1, 7, 7, iron)
    .build(0.125, { center: false }));
  // windmill sails: four lattice blades round a hub, in the x-y plane with the hub at the origin.
  // Drawn apart from the chunk (render/windmills.js) so the nearest of them turn.
  {
    const v = new Vox().box(-2, -2, -1, 1, 1, 2, 0x4a2f1d);
    const cloth = (a, b) => ((a + b) % 3 ? 0xe9e0c8 : 0xd9ceb2);
    for (let r = 2; r <= 30; r++) {
      v.set(0, r, 0, 0x5b3a24).set(r, -1, 0, 0x5b3a24).set(-1, -r - 1, 0, 0x5b3a24).set(-r - 1, 0, 0, 0x5b3a24);
      if (r < 8) continue;
      for (let s = 1; s <= 6; s++) {
        const c = r % 6 === 0 || s === 6 ? 0x6b4a2e : cloth(r, s);
        v.set(-s, r, 1, c).set(r, s - 1, 1, c).set(s - 1, -r - 1, 1, c).set(-r - 1, -s, 1, c);
      }
    }
    m.later('windmill_sails', () => v.build(0.125, { center: false }));
  }
  // a market stall against a shop front: a counter of produce under a striped awning on two posts
  for (const [id, stripe] of [['awning_red', 0xc0392b], ['awning_green', 0x2f7d4f]]) {
    const v = new Vox().box(-4, 0, -3, 3, 5, 0, oak).box(-4, 6, -3, 3, 6, 1, honey)
      .box(-3, 7, -2, -2, 8, -1, 0xd8492e).box(-1, 7, -2, 0, 7, -1, 0xe0b040).box(1, 7, -2, 2, 8, -1, 0x6fa84a)
      .box(-4, 0, 3, -4, 13, 3, edge).box(3, 0, 3, 3, 13, 3, edge);
    for (let z = -4; z <= 4; z++) {
      const y = 16 - Math.floor(((z + 4) * 3) / 8);
      v.box(-5, y, z, 4, y, z, (x) => ((x + 5) % 2 ? stripe : 0xf2ecdc));
    }
    for (let x = -5; x <= 4; x++) v.set(x, 12, 4, (x + 5) % 2 ? stripe : 0xf2ecdc);
    m.later(id, () => v.build(0.125, { center: false }));
  }
  // Minecraft Hay Bale: exact 1x1x1 cube (8x8x8 at 0.125) in golden straw bound by two red twine bands
  m.later('hay_bale', () => new Vox().box(-4, 0, -4, 3, 7, 3, (x, y, z) => {
    const side = x === -4 || x === 3 || z === -4 || z === 3;
    if (side && (y === 2 || y === 5)) return 0xa62c24;
    if (y === 7) return [0xe0be5c, 0xcfa944, 0xd9b552][Math.abs(x * 3 + z * 5) % 3];
    return [0xd9b552, 0xcfa944, 0xe3c266][Math.abs(x * 5 + y * 3 + z) % 3];
  }).build(0.125, { center: false, bottom: true }));
  m.later('trough', () => new Vox().box(-4, 0, -2, 3, 3, 1, oak).box(-3, 1, -1, 2, 3, 0, 0x5a9fc0).box(-4, 0, -3, -4, 1, 2, edge).box(3, 0, -3, 3, 1, 2, edge)
    .build(0.125, { center: false }));
  const glass = new Vox();
  for (const x of [-3, -2, 1, 2]) for (let y = 4; y <= 10; y++) if (y !== 7) glass.set(x, y, 0, 0xffffff);
  m.later('window_glass', () => glass.build(0.125, { center: false, jitter: 0 }));
  const amberGlass = new Vox();
  for (const x of [-3, -2, 1, 2]) for (let y = 4; y <= 10; y++) if (y !== 7) amberGlass.set(x, y, 0, 0xffcb56);
  m.later('window_glass_amber', () => amberGlass.build(0.125, { center: false, jitter: 0 }));
  m.later('lantern_post_amber', () => new Vox().box(-1, 0, -1, 1, 12, 1, edge)
    .box(-3, 0, -3, 3, 0, 3, 0x686771).box(-3, 12, -3, 3, 12, 3, iron)
    .box(-3, 19, -3, 3, 19, 3, iron).box(-2, 20, -2, 2, 20, 2, iron)
    .box(-3, 13, -3, -3, 18, -3, iron).box(-3, 13, 3, -3, 18, 3, iron)
    .box(3, 13, -3, 3, 18, -3, iron).box(3, 13, 3, 3, 18, 3, iron)
    .build(0.125, { center: false, jitter: 0 }));
  m.later('lantern_post_glass_amber', () => new Vox().box(-2, 13, -2, 2, 18, 2, 0xffcb56)
    .build(0.125, { center: false, jitter: 0 }));
  // Minecraft-proportioned Kitchen Table, Oak Chair, Bookshelf (16x16x16), and Barrel/Pantry Cabinet (16x16x16)
  m.later('table', () => new Vox()
    .box(-7, 0, -7, -5, 10, -5, edge).box(5, 0, -7, 7, 10, -5, edge)
    .box(-7, 0, 5, -5, 10, 7, edge).box(5, 0, 5, 7, 10, 7, edge)
    .box(-8, 11, -8, 7, 13, 7, (x, y, z) => (y === 11 ? oak : ((x + z) & 3) === 0 ? oak : honey))
    .build(MC_PX, { center: false }));
  m.later('chair', () => new Vox()
    .box(-5, 0, -5, -4, 6, -4, edge).box(3, 0, -5, 4, 6, -4, edge)
    .box(-5, 0, 3, -4, 6, 4, edge).box(3, 0, 3, 4, 6, 4, edge)
    .box(-5, 7, -5, 4, 8, 4, (x, y, z) => ((x + z) & 1 ? oak : honey))
    .box(-5, 9, -5, -4, 15, -4, edge).box(3, 9, -5, 4, 15, -4, edge)
    .box(-4, 10, -5, 3, 11, -5, honey).box(-4, 13, -5, 3, 14, -5, honey)
    .build(MC_PX, { center: false }));
  // Minecraft Bookshelf: 16x16x16 oak cube with two recessed rows of colorful pixel book spines
  {
    const bs = new Vox();
    const spines = [0xb34338, 0x3b7a57, 0x3c649f, 0xc9963b, 0x7c4b8f, 0x9e5b34];
    bs.box(-8, 0, -8, 7, 15, 7, (x, y, z) => {
      const face = z === 7 || z === -8;
      const shelfRow = y <= 1 || (y >= 7 && y <= 8) || y >= 14;
      const post = x === -8 || x === 7;
      if (!face || shelfRow || post) return y % 4 === 0 ? edge : ((x + z) & 2 ? oak : honey);
      if (y === 6 || y === 13) return 0x332215; // deep shelf shadow above books
      return spines[Math.abs(Math.floor((x + 8) / 2) + (y > 7 ? 3 : 0)) % spines.length];
    });
    m.later('shelf', () => bs.build(MC_PX, { center: false, bottom: true }));
  }
  // Minecraft Barrel / Spruce Pantry Cabinet: 16x16x16 stave block with iron hoops & brass latch
  m.later('cabinet', () => new Vox().box(-8, 0, -8, 7, 15, 7, (x, y, z) => {
    const outer = x === -8 || x === 7 || z === -8 || z === 7;
    if (outer && (y === 2 || y === 3 || y === 12 || y === 13)) return 0x454a54; // dark iron barrel bands
    if (z === 7 && y >= 7 && y <= 9 && x >= -1 && x <= 0) return brass;         // front latch
    if (z === 7 && (x === 0 || y === 0 || y === 15)) return edge;               // double door seam
    return ((x + z) & 1) ? 0x785130 : 0x694527;
  }).build(MC_PX, { center: false, bottom: true }));
  // the guild's notice board: two posts and a plank face under a little roof, pinned all over with
  // quests, and the guild's red seal at the top
  const board = new Vox().box(0, 0, 2, 0, 12, 2, edge).box(7, 0, 2, 7, 12, 2, edge)
    .box(0, 4, 2, 7, 11, 2, honey).box(-1, 12, 1, 8, 12, 3, oak).box(0, 13, 2, 7, 13, 2, oak);
  for (const [x, y, w, h, c] of [[1, 5, 2, 2, 0xf2efe6], [4, 5, 2, 1, 0xf2e2b8], [1, 8, 1, 2, 0xe8d8a8], [3, 8, 2, 2, 0xf2efe6], [6, 7, 1, 3, 0xf2e2b8]]) {
    board.box(x, y, 3, x + w - 1, y + h - 1, 3, c);
  }
  add('guild_board', board.set(3, 10, 3, 0xc0392b).set(4, 10, 3, 0xc0392b));
  // Hesper's tent: a canvas A-frame, its ridge running front to back, open to the south (+z), with a
  // bedroll inside and the ridge pole showing at both ends
  const canvas = (x, y, z) => ((x + y + z) % 2 ? 0xd9c8a0 : 0xc9b68a);
  const tent = new Vox();
  for (let y = 0; y <= 6; y++) {
    tent.box(y, y, 0, y, y, 9, canvas).box(13 - y, y, 0, 13 - y, y, 9, canvas);
    if (y + 1 <= 12 - y) tent.box(y + 1, y, 0, 12 - y, y, 0, canvas); // the closed back
    for (let x = y + 1; x <= 12 - y; x++) if (y > 3 || x < 5 || x > 8) tent.set(x, y, 9, canvas); // the front, round its door
  }
  tent.box(6, 7, -1, 7, 7, 10, 0x6b4a2e).box(6, 0, 10, 6, 6, 10, 0x6b4a2e);
  add('camp_tent', tent.box(4, 0, 2, 9, 0, 7, 0x8a3a3a).box(4, 1, 2, 9, 1, 2, 0xe8e0d0));
  // A seal of the Twelve: a carved monolith on a round dais, with a sigil in its guardian's colour on
  // both broad faces. Lit while the guardian lives, flared bright once it has fallen, dark once taken.
  const granite = (x, y, z) => ((x * 3 + y + z * 5) % 4 ? 0x7c7a80 : 0x6c6a71);
  const sigil = [[5, 9], [4, 10], [6, 10], [5, 11], [5, 12], [3, 13], [4, 13], [6, 13], [7, 13], [5, 14], [5, 15]];
  const sealStone = (tint, look) => {
    const v = new Vox();
    for (let x = 0; x <= 10; x++) {
      for (let z = 0; z <= 10; z++) {
        const r = Math.hypot(x - 5, z - 5);
        if (r <= 5.4) v.set(x, 0, z, 0x5d5b62);
        if (r <= 4.4) v.set(x, 1, z, granite);
      }
    }
    v.box(3, 2, 4, 7, 16, 6, granite).box(4, 17, 4, 6, 17, 6, granite);
    const glow = look === 'dark' ? 0x4a484e : look === 'open' ? lighter(tint, 0.55) : tint;
    for (const [x, y] of sigil) v.set(x, y, 7, glow).set(x, y, 3, glow);
    if (look === 'open') v.box(4, 18, 4, 6, 18, 6, lighter(tint, 0.8)); // the seal shows at its crown
    return v;
  };
  for (const id of TWELVE_ORDER) for (const look of ['lit', 'open', 'dark']) add(`seal_stone:${id}:${look}`, sealStone(MYTHICS[id].tint, look));
  add('seal_stone', sealStone(0xd8d0c0, 'lit')); // a stone that names no guardian
  add('standing_stone', new Vox().box(0, 0, 0, 2, 5, 2, granite).box(1, 6, 1, 1, 6, 1, granite));
  add('lamp', new Vox().box(0, 0, 0, 2, 0, 2, edge).box(1, 1, 1, 1, 5, 1, brass)
    .box(0, 6, 0, 2, 8, 2, 0xffcd77).box(0, 9, 0, 2, 9, 2, edge));
  // a flower box against the back of its tile, so one set in front of a wall hugs it
  const planter = new Vox().box(-4, 0, -4, 3, 2, -2, oak).box(-4, 2, -4, 3, 2, -2, 0x5a3d2a);
  for (const x of [-3, -1, 1, 2]) planter.box(x, 3, -3, x, 4, -3, 0x4f8254).set(x, 5, -3, x === -1 ? 0xffcc66 : x === 2 ? 0xf2f0e8 : 0xdc7d99);
  planter.box(-4, 3, -4, -4, 3, -4, 0x4f8254).box(3, 3, -2, 3, 4, -2, 0x5f9a5c);
  m.later('planter', () => planter.build(0.125, { center: false }));
  const gate = () => new Vox().box(0, 0, 0, 0, 6, 0, edge).box(7, 0, 0, 7, 6, 0, edge);
  add('gate', gate().box(1, 2, 0, 6, 2, 0, honey).box(1, 5, 0, 6, 5, 0, honey).box(3, 3, 0, 3, 4, 0, oak));
  add('gate_open', gate().box(0, 2, 1, 0, 2, 5, honey).box(0, 5, 1, 0, 5, 5, honey));
  add('irrigator', new Vox().box(0, 0, 0, 4, 5, 4, brass).box(1, 6, 1, 3, 6, 3, 0x74bfc5)
    .box(-1, 1, 2, 5, 1, 2, iron).box(2, 1, -1, 2, 1, 5, iron));
  for (const [id, days, color] of [['turnip', 2, 0xdfc5ae], ['pumpkin', 5, 0xdb813f]]) {
    for (let stage = 0; stage <= days; stage++) {
      const plant = new Vox().box(-1, 0, 0, 1, 0, 0, 0x628749).set(-1, 1, 0, 0x80a35b);
      if (stage > 0) {
        const radius = 1 + stage / days * 1.8;
        plant.blob(0, radius / 2, 0, radius, radius * 0.8, radius, stage === days ? color : 0x7eab60);
        plant.set(0, Math.ceil(radius), 0, 0x526b3a);
      }
      add(id + stage, plant);
    }
    m.same(id, id + days);
    add(id + '_seeds', new Vox().set(0, 0, 0, color).set(2, 0, 1, color).set(1, 0, 3, color));
  }
  // ---- more of the kitchen garden. Each crop has its own outline at every stage, so a field can be
  // read from above: corn stands tall, tomatoes climb stakes, carrots are tufts, potatoes low bushes. ----
  const LEAF = 0x628749, LEAF_L = 0x80a35b, LEAF_D = 0x4f6f3a, FOUR = [[-2, -2], [2, -2], [-2, 2], [2, 2]];
  // corn: a stalk that climbs a storey high, leaves to either side, and cobs once it is ripe
  for (let stage = 0; stage <= 4; stage++) {
    const v = new Vox(), tall = [1, 4, 7, 10, 12][stage];
    for (const [x, z] of FOUR) {
      v.box(x, 0, z, x, tall - 1, z, LEAF);
      for (let y = 2; y < tall; y += 3) v.set(x + (y % 2 ? 1 : -1), y, z, LEAF_L).set(x, y + 1, z + (y % 2 ? -1 : 1), LEAF_L);
      if (stage >= 3) v.set(x, tall, z, 0xe9dcae); // the tassel
      if (stage === 4) v.box(x + 1, 6, z, x + 1, 8, z, 0xf2c94c).set(x + 1, 5, z, LEAF_D).box(x - 1, 8, z, x - 1, 9, z, 0xf2c94c);
    }
    add('corn' + stage, v);
  }
  // carrot: feathery tops, and at the last an orange shoulder pushing out of the soil
  for (let stage = 0; stage <= 3; stage++) {
    const v = new Vox();
    for (const [x, z] of [...FOUR, [0, 0]]) {
      const ripe = stage === 3;
      if (ripe) v.box(x, 0, z, x, 0, z, 0xe8872e);
      const base = ripe ? 1 : 0, tall = [1, 2, 3, 3][stage];
      v.box(x, base, z, x, base + tall - 1, z, LEAF_L);
      if (stage >= 1) v.set(x + 1, base + tall - 1, z, LEAF).set(x - 1, base + tall - 1, z, LEAF);
      if (stage >= 2) v.set(x, base + tall - 1, z + 1, LEAF).set(x, base + tall - 1, z - 1, LEAF).set(x, base + tall, z, LEAF_L);
    }
    add('carrot' + stage, v);
  }
  // potato: a low, spreading bush; ripe, it flowers white and the tubers show at its foot
  for (let stage = 0; stage <= 3; stage++) {
    const v = new Vox().box(-1, 0, 0, 1, 0, 0, LEAF).set(0, 1, 0, LEAF_L);
    if (stage > 0) {
      const r = 1.4 + stage * 0.8;
      v.blob(-1, r * 0.45, -1, r, r * 0.6, r, LEAF, 0.35, 61).blob(1.5, r * 0.4, 1.5, r * 0.8, r * 0.55, r * 0.8, LEAF_D, 0.35, 62);
    }
    if (stage === 3) v.set(-3, 0, 2, 0xc9a66b).set(3, 0, -1, 0xc9a66b).set(0, 0, 3, 0xb8935a).set(-2, 3, -1, 0xffffff).set(1, 3, 1, 0xffffff).set(2, 2, -2, 0xf2e6ff);
    add('potato' + stage, v);
  }
  // tomato: a vine tied up a stake, hung with fruit that turns from green to red
  for (let stage = 0; stage <= 4; stage++) {
    const v = new Vox();
    for (const [x, z] of [[-2, -1], [2, 1]]) {
      const tall = [1, 3, 5, 7, 8][stage];
      if (stage >= 1) v.box(x, 0, z, x, Math.max(tall, 4) + 1, z, 0x9a7a4c); // the stake
      v.box(x + 1, 0, z, x + 1, tall - 1, z, LEAF);
      for (let y = 1; y < tall; y += 2) v.set(x + 2, y, z, LEAF_L).set(x + 1, y, z + (y % 4 === 1 ? 1 : -1), LEAF_L).set(x, y + 1, z - 1, LEAF_D);
      if (stage >= 3) {
        const fruit = stage === 4 ? 0xd9432f : 0x9fc45a;
        v.set(x + 2, 2, z + 1, fruit).set(x, 4, z + 1, fruit).set(x + 2, 5, z - 1, fruit).set(x + 1, 3, z - 1, stage === 4 ? 0xe85a3a : fruit);
      }
    }
    add('tomato' + stage, v);
  }
  // what comes off them, their seed, and what the fire makes of them
  add('carrot', new Vox().box(0, 0, 0, 0, 1, 0, 0xd9772a).box(0, 2, 0, 1, 4, 1, 0xe8872e).box(0, 5, 0, 1, 6, 1, 0xf09a3e)
    .box(0, 7, 0, 0, 9, 0, LEAF_L).set(1, 8, 1, LEAF).set(-1, 8, 0, LEAF).set(1, 7, 0, LEAF), 0.1);
  add('potato', new Vox().blob(0, 1.6, 0, 2.6, 1.8, 2.0, 0xc9a66b, 0.25, 63).set(1, 2, 2, 0x8a6a3c).set(-2, 1, 1, 0x8a6a3c).set(0, 3, -1, 0xdcc08a), 0.1);
  add('corn', new Vox().box(0, 0, 0, 1, 7, 1, (x, y, z) => ((x + y + z) % 3 ? 0xf2c94c : 0xe0b53a)).box(0, 8, 0, 1, 8, 1, 0xf7dd7a)
    .box(-1, 0, 0, -1, 4, 1, LEAF_L).box(2, 0, 0, 2, 3, 1, LEAF).box(0, 0, -1, 1, 2, -1, LEAF).set(0, 9, 0, 0xe9dcae), 0.1);
  add('tomato', new Vox().blob(0, 2, 0, 2.5, 2.2, 2.5, 0xd9432f, 0.12, 64).set(-1, 3, 1, 0xf08a70).box(0, 4, 0, 0, 5, 0, LEAF_D).set(1, 4, 0, LEAF).set(-1, 4, 0, LEAF).set(0, 4, 1, LEAF).set(0, 4, -1, LEAF), 0.1);
  for (const [id, color] of [['carrot', 0xe8872e], ['potato', 0xc9a66b], ['corn', 0xf2c94c], ['tomato', 0xd9432f]]) {
    add(id + '_seeds', new Vox().set(0, 0, 0, color).set(2, 0, 1, color).set(1, 0, 3, color).set(3, 0, 3, color));
  }
  add('roasted_corn', new Vox().box(0, 0, 0, 0, 2, 0, oak).box(-1, 3, -1, 0, 9, 0, (x, y, z) => ((x + y + z) % 3 ? 0xe0a53a : 0x7a4f24)).box(-1, 10, -1, 0, 10, 0, 0xf2c94c), 0.1);
  add('baked_potato', new Vox().blob(0, 1.6, 0, 2.7, 1.8, 2.1, 0x9a6a3c, 0.2, 65).box(-1, 3, 0, 1, 3, 0, 0xf3e6cc).set(0, 4, 0, 0xf2c94c), 0.1);
  add('vegetable_stew', new Vox().box(-2, 0, -2, 2, 0, 2, oak).box(-3, 1, -3, 3, 2, 3, honey).box(-2, 2, -2, 2, 2, 2, 0xb8552a)
    .set(-1, 2, -1, 0xe8872e).set(1, 2, 0, 0xc9a66b).set(0, 2, 1, 0xd9432f).set(-2, 2, 1, 0xe8872e).set(1, 2, -2, 0x80a35b), 0.1);
  add('saddle', new Vox().box(0, 0, 0, 5, 0, 4, 0x5f7a4a).box(1, 1, 1, 4, 1, 3, 0x8a5a34).box(1, 2, 1, 1, 3, 3, 0x6b3f24).box(4, 2, 2, 4, 2, 2, 0x6b3f24)
    .box(2, -0, -1, 2, 0, -1, 0x5c3a20).box(2, 0, 5, 2, 0, 5, 0x5c3a20).set(3, 2, 2, 0xf2c94c), 0.1);
  add('horse_armor', new Vox().box(0, 0, 0, 6, 3, 0, 0xb8433a).box(0, 0, 0, 6, 0, 0, 0xf2c94c).box(0, 4, 0, 6, 4, 0, 0x8a929b).box(6, 1, 0, 7, 5, 0, 0x8a929b)
    .box(7, 6, 0, 8, 7, 0, 0xa8b0b8).set(1, 2, 0, 0xf2c94c).set(4, 2, 0, 0xf2c94c), 0.1);
  add('parcel', new Vox().box(0, 0, 0, 5, 3, 4, (x, y, z) => ((x + z) % 3 ? 0xc9a56a : 0xb9955a))
    .box(0, 0, 2, 5, 3, 2, 0x8a5a34).box(2, 0, 0, 3, 3, 4, 0x8a5a34).box(2, 4, 2, 3, 4, 2, 0xb8433a), 0.1);
  // a rolled map: a scroll of old paper tied with red cord, and a cross inked on it
  add('treasure_map', new Vox().box(0, 0, 0, 7, 2, 2, (x, y, z) => ((x + y) % 3 ? 0xdcc690 : 0xcdb67d))
    .box(0, 0, 0, 0, 2, 2, 0x8a5a34).box(7, 0, 0, 7, 2, 2, 0x8a5a34).box(3, 0, 0, 3, 2, 2, 0xb8433a).set(5, 3, 1, 0xb8433a), 0.1);
  const hull = () => new Vox().box(-5, 1, -2, 5, 1, 2, oak).box(-5, 2, -2, 5, 3, -2, honey)
    .box(-5, 2, 2, 5, 3, 2, honey).box(-5, 2, -1, -5, 3, 1, oak);
  add('hull', hull());
  add('oar', new Vox().box(0, 0, 0, 0, 7, 0, oak).box(-1, 6, 0, 1, 9, 0, honey));
  add('pressure_hull', new Vox().blob(0, 3, 0, 5, 3, 3, iron).box(-2, 5, -1, 2, 6, 1, brass));
  add('propeller', new Vox().box(0, 0, 0, 1, 6, 0, brass).box(-2, 2, 0, 3, 3, 0, brass).set(0, 3, 1, iron));
  const axle = (v, x) => v.box(x, 1, -3, x, 1, 3, iron)
    .box(x - 1, 0, -3, x + 1, 2, -3, edge).box(x - 1, 0, 3, x + 1, 2, 3, edge);
  add('axle', axle(new Vox(), 0));
  add('trail_cart', axle(axle(hull(), -3), 3).box(0, 3, -1, 1, 3, 1, 0x9b5140), 0.18);
}

// ---- the great gate of a castle's outer ward ----
// Built on the tile's centre (not centred on their own extent), so carving can stand proud of the
// wall face toward +z, the side the front of anything faces, and the piece still sits on its tile.
const DRESSED = [0xd3cdbd, 0xc6c0af, 0xbab4a3];
const GOLD = 0xd9a441, GOLD_D = 0xb07f2a, GRILLE = 0x3f4652, GLOW = 0xffd27a;

function greatGateModels(m, stone) {
  const fixed = (id, v) => m.later(id, () => v.build(0.125, { center: false }));
  const dressed = (x, y, z) => DRESSED[Math.abs(x + y * 2 + z) % 3];
  const body = () => new Vox().box(-4, 0, -4, 3, 11, 3, stone);

  // The great arch spans the passage's three tiles, springing from the top of the ground storey: an
  // ellipse twelve voxels to either side and ten high, so the passage stands two storeys tall at its
  // middle. Each tile is one slice: col 0 the left haunch, 1 the crown, 2 the right haunch. Voussoirs
  // and a keystone stand proud on the front, and a rib under each slice's front edge makes a row of
  // slices a ribbed vault. With a grille, a raised portcullis hangs its teeth in the top of the arch.
  const arch = (col, grille) => {
    const v = new Vox();
    for (let vx = 0; vx < 8; vx++) {
      const sx = col * 8 + vx + 0.5 - 12, x = vx - 4, bar = (col * 8 + vx) % 3 === 1;
      for (let y = 0; y < 12; y++) {
        const r = Math.hypot(sx / 12, (y + 0.5) / 10); // under 1 is the opening
        if (r >= 1) {
          v.box(x, y, -4, x, y, 3, r < 1.12 ? dressed : stone);
          const k = Math.floor(Math.atan2((y + 0.5) / 10, sx / 12) / (Math.PI / 9));
          if (r < 1.32) v.set(x, y, 4, DRESSED[k % 2 ? 0 : 2]);
        } else if (r >= 0.92) v.box(x, y, 2, x, y, 3, dressed);
        else if (grille && y >= 2 && (bar || y % 3 === 0)) v.box(x, y, -1, x, y, 0, GRILLE);
      }
      v.set(x, 11, 4, DRESSED[1]); // the string course over the arch
    }
    if (col === 1) v.box(-1, 8, 2, 0, 11, 5, 0xe8dfc6).box(-1, 9, 5, 0, 9, 5, GOLD); // the keystone
    return v;
  };
  ['great_arch_l', 'great_arch', 'great_arch_r'].forEach((id, col) => fixed(id, arch(col, false)));
  ['portcullis_l', 'portcullis', 'portcullis_r'].forEach((id, col) => fixed(id, arch(col, true)));

  // the jambs: a fluted pillar on the ground storey, a lantern on its bracket above it
  fixed('arch_pilaster', body().box(-3, 0, 4, 2, 1, 5, dressed)
    .box(-2, 2, 4, 1, 8, 4, (x) => [DRESSED[2], DRESSED[0], DRESSED[1], DRESSED[2]][x + 2])
    .box(-3, 9, 4, 2, 10, 5, dressed).box(-2, 10, 5, 1, 10, 5, GOLD)
    .box(-4, 11, 4, 3, 11, 4, DRESSED[1]));
  fixed('arch_pilaster_top', body().box(-1, 7, 4, 0, 9, 4, iron).box(-1, 8, 5, 0, 8, 6, iron)
    .box(-1, 7, 5, 0, 7, 6, GRILLE).box(-1, 4, 5, 0, 6, 6, GLOW).box(-1, 3, 5, 0, 3, 6, GRILLE)
    .box(-4, 11, 4, 3, 11, 4, DRESSED[1]));

  // the front of the hall over the gate: corbels carry a band the battlements stand above
  const corbelled = () => {
    const v = body();
    for (const x of [-3, 1]) v.box(x, 8, 4, x + 1, 8, 4, dressed).box(x, 9, 4, x + 1, 9, 5, dressed);
    return v.box(-4, 10, 4, 3, 11, 5, dressed);
  };
  fixed('corbel_wall', corbelled().box(-1, 3, 3, 0, 7, 3, 0x23262c));
  for (const [id, field] of [['banner_wall', 0x9c2a2a], ['banner_wall_blue', 0x2a4f9c]]) {
    const v = corbelled().box(-4, 11, 6, 3, 11, 6, brass);
    for (let y = 1; y <= 10; y++) for (let x = -3; x <= 2; x++) {
      if (y === 1 && (x === -1 || x === 0)) continue; // a swallowtail
      v.set(x, y, 6, x === -3 || x === 2 || y === 10 ? GOLD : field);
    }
    fixed(id, v.box(-1, 4, 6, 0, 7, 6, GOLD).box(-2, 5, 6, 1, 6, 6, GOLD));
  }
  // the castle's arms over the arch: a quartered shield under a crown
  const crest = corbelled();
  for (let y = 1; y <= 7; y++) {
    const half = y >= 3 ? 3 : y;
    for (let x = -half; x < half; x++) {
      const rim = x === -half || x === half - 1 || y === 7 || y === 1;
      crest.set(x, y, 4, rim ? GOLD_D : x < 0 === y > 4 ? 0x2f4f8f : 0x9c2a2a);
      if (rim) crest.set(x, y, 5, GOLD);
    }
  }
  fixed('crest_wall', crest.box(-1, 2, 5, 0, 6, 5, GOLD).box(-2, 5, 5, 1, 5, 5, GOLD)
    .box(-2, 8, 5, 1, 8, 5, GOLD).box(-1, 9, 5, 0, 9, 5, GOLD_D));
  // a round window of coloured glass in the turret over the gate
  const rose = body();
  for (let y = 1; y <= 11; y++) for (let x = -4; x <= 3; x++) {
    const dx = x + 0.5, dy = y - 6, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    if (r < 0.9) rose.set(x, y, 3, GOLD);
    else if (r < 3.3) rose.set(x, y, 3, Math.abs(Math.sin(a * 4)) < 0.3 ? DRESSED[0] : [0x3b6fb6, 0xb83a3a, 0xe0b040][Math.floor((a + Math.PI) / (Math.PI / 4)) % 3]);
    else if (r < 4.3) rose.set(x, y, 4, DRESSED[(x + y) & 1 ? 0 : 2]);
  }
  fixed('rose_window', rose);
}
