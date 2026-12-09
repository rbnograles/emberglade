import { Vox } from '../engine/voxel.js';
import { hash2 } from '../../core/noise.js';
import { beast, shade, wing } from '../creature-rigs/shared.js';
import { ANIMAL_RIGS, WHITE, part, buildRigs, addWholeModels } from './animals.js';

/**
 * Mounts module — ridable animals that appear both wild and saddled in the world.
 *
 * ## Overview
 * Wild mounts are rigged creatures that walk, nod and toss their heads like any animal.
 * Saddled mounts use the same joints, with a blanket, saddle, stirrups and optional barding.
 *
 * ## Horse design (a blocky Clydesdale)
 * Every horse-shaped mount (horse, unicorn, pegasus, both war horses) is sculpted by `horse()`,
 * modelled on a blocky Clydesdale draft horse:
 * - a **box body** twelve voxels long, six tall and six wide, on legs six tall
 * - a **thick neck** rising forward at forty-five degrees, the **head hung low** in front of the chest
 * - a **cream mane** as a slab along the crest, with ragged edges running down the neck sides
 * - a **white blaze** from the forelock down the face to a **dark muzzle**, and green eyes
 * - **feathered feet**: white boots, wider than the leg, over broad dark hooves
 * - a **short cream tail** carried up and back off the rump
 * - a **chestnut coat** with darker patches in a staggered weave, rather than a fine speckle
 * - voxels of 0.095 rather than the camel's 0.1, with the saddle's cushion at the rider's seat height
 * The camel keeps the four-legged `beast()` builder, hump and all.
 *
 * @module mounts
 * @see {@link module:mythic-rigs} for the `beast()` builder
 * @see {@link module:animals} for shared rig utilities
 */
const SIZE = 0.1, GOLD = 0xf2c94c, STEEL = 0x8a929b, CREAM = 0xeee3d0;
// a horse's voxels are a little smaller than the camel's. The top of the saddle's cushion (fourteen voxels
// up) is the rider's seat, 1.33 above the ground, where the rider sits astride (see VEHICLES in vehicle-rules.js)
const HORSE = 0.095;
const WAR = 1.5; // how many times bigger a war horse is than a horse

// The horse's frame, in voxels: legs y 0..5 (each reaching one row into the body), the body y 6..11,
// x -6..5 and z -3..2. The neck, head and tail hang off it; all face +x, symmetric about z = 0.
const LEG = 6, TOP = LEG + 5, BACK = TOP + 1, CHEST = 6;

// a box on one side of the horse: side 0 is +z, side 1 its mirror image
const sbox = (v, side, x0, y0, z0, x1, y1, z1, c) => (side ? v.box(x0, y0, -1 - z1, x1, y1, -1 - z0, c) : v.box(x0, y0, z0, x1, y1, z1, c));

/**
 * Builds a horse rig: body, a head part (neck, head and mane, nodding from the withers),
 * four feathered legs and a tail.
 *
 * @param {Object} o - Colours and extras
 * @param {number} o.c - Coat colour
 * @param {number} [o.dark] - Colour of the coat's darker patches
 * @param {number} [o.mane=CREAM] - Mane and forelock
 * @param {number} [o.tailC] - Tail (defaults to the mane)
 * @param {number} [o.tip] - The end of the tail
 * @param {number} [o.sock=CREAM] - The feathered lower legs
 * @param {number} [o.hoof] - Hooves
 * @param {number} [o.muzzle] - The dark muzzle
 * @param {number|null} [o.blaze=CREAM] - The stripe down the face; null for none
 * @param {number} [o.eye] - Eyes
 * @param {number} [o.horn] - A unicorn's horn
 * @param {number} [o.wings] - A pegasus's wings, with `wingEdge` and `span`
 * @param {number} [o.seed=170] - Seed for the coat's patches
 * @param {number} [o.size=HORSE] - World units per voxel
 * @returns {Object} A rig { size, gait, glow, body, parts, back, chest }
 */
function horse(o) {
  const { c, seed = 170, size = HORSE } = o;
  const dark = o.dark ?? shade(c, 0.82), light = shade(c, 1.1), mane = o.mane ?? CREAM, sock = o.sock ?? CREAM;
  const tailC = o.tailC ?? mane, hoof = o.hoof ?? 0x55463f, muzzle = o.muzzle ?? 0x4b3834, eye = o.eye ?? 0x2d8a4e;
  const blaze = o.blaze === undefined ? CREAM : o.blaze;
  // chestnut, with darker patches in a staggered weave and a few paler and darker flecks
  const hide = (x, y, z) => {
    const patch = hash2(Math.floor((x + 9) / 3) * 7 + Math.floor((y + (x & 1)) / 2) * 3, Math.floor((z + 4) / 3) * 5, seed);
    const fleck = hash2(x * 7 + y * 3, z * 5 + y, seed + 1);
    return patch < 0.2 ? dark : fleck < 0.12 ? light : fleck > 0.9 ? shade(c, 0.93) : c;
  };
  const body = new Vox().box(-6, LEG, -3, 5, TOP, 2, hide);

  // neck and head, one part, four voxels wide, as rows of [y, x0, x1] in the side view. The deep neck
  // rises at forty-five degrees from the chest; the head is carried low in front of it, nose down.
  const head = new Vox();
  for (const [y, x0, x1] of [[8, 5, 6], [9, 5, 7], [10, 4, 7], [11, 4, 8], [12, 3, 8], [13, 4, 9], [14, 5, 9], [15, 6, 7]]) head.box(x0, y, -2, x1, y, 1, hide);
  for (const [y, x0, x1] of [[11, 10, 11], [12, 9, 11], [13, 9, 11], [14, 8, 10], [15, 7, 9]]) head.box(x0, y, -2, x1, y, 1, hide);
  // the mane lies two voxels thick along the crest (where x - y = -9), and frays down both sides
  for (const [key, [x, y, z]] of head.m) {
    const d = x - y + 9, side = z === -2 || z === 1, r = hash2(x * 11 + y, z * 3, seed + 3);
    if (d <= 1 || (side && y < 15 && ((d === 2 && r < 0.6) || (d === 3 && r < 0.25)))) head.m.set(key, [x, y, z, mane]);
  }
  // the face: a forelock and blaze down the middle to a dark muzzle, eyes on the sides, ears on the poll
  head.box(8, 15, -1, 8, 15, 0, mane);
  if (blaze !== null) head.box(9, 15, -1, 9, 15, 0, blaze).box(10, 14, -1, 10, 14, 0, blaze).box(11, 13, -1, 11, 13, 0, blaze);
  head.box(10, 11, -2, 11, 11, 1, muzzle).box(11, 12, -2, 11, 12, 1, muzzle);
  head.set(9, 14, 1, eye).set(9, 14, -2, eye);
  head.set(8, 16, 1, dark).set(8, 16, -2, dark);
  if (o.horn) head.box(9, 16, -1, 9, 17, 0, o.horn).box(10, 18, -1, 10, 19, 0, o.horn);
  const parts = [part('head', [4.5, 11, 0], head)];

  // legs: brown above, white below, flaring into feathered boots over broad hooves. A diagonal pair
  // steps together.
  [3, -5].forEach((x0, i) => {
    for (const s of [0, 1]) {
      const v = new Vox();
      sbox(v, s, x0 - 1, 0, 1, x0 + 1, 0, 3, hoof);
      sbox(v, s, x0 - 1, 1, 1, x0 + 1, 1, 3, sock).set(x0 - 1, 2, s ? -2 : 1, sock); // the feathers, longest at the back
      sbox(v, s, x0, 2, 1, x0 + 1, 4, 2, sock);
      sbox(v, s, x0, 5, 1, x0 + 1, LEG, 2, hide);
      // the top of the white is ragged, as it runs up into the brown
      for (const [key, [x, y, z]] of v.m) if (y === 4 && hash2(x * 5 + i, z * 7 + s, seed + 4) < 0.7) v.m.set(key, [x, y, z, hide(x, y, z)]);
      parts.push({ kind: 'leg', phase: (i + s) % 2 ? 1 : -1, pivot: [x0 + 1, LEG + 0.5, s ? -2 : 2], v });
    }
  });
  if (o.wings) for (const s of [0, 1]) parts.push(wing(s, TOP, 3, o.span ?? 6, o.wings, o.wingEdge ?? shade(o.wings, 0.7)));

  // tail: a short thick switch carried up and back off the rump
  const tail = new Vox().box(-6, 12, -1, -6, 12, 0, tailC).box(-7, 10, -1, -7, 13, 0, tailC).box(-8, 11, -1, -8, 14, 0, tailC).box(-9, 12, -1, -9, 14, 0, o.tip ?? tailC);
  parts.push(part('tail', [-6, 11.5, 0], tail));
  return { size, gait: 'walk', glow: o.glow ?? shade(c, 0.22), body, parts, back: BACK, chest: CHEST };
}

/**
 * Wild mount definitions — each creates a rig with species-specific colours and features.
 *
 * - `wild_horse`: the Clydesdale itself — chestnut with darker patches, cream mane, tail and feathers
 * - `wild_unicorn`: white, with a pink mane, a purple-tipped tail, a gold horn and gold hooves
 * - `wild_pegasus`: pale blue-white, with wings
 * - `black_war_horse` / `white_war_horse`: the same horse at half as big again
 * - `wild_camel`: the `beast()` builder with a hump and a long neck
 *
 * @type {Object.<string, Object>}
 */
const WILD = {
  wild_horse: horse({ c: 0x9c5a34, dark: 0x83472a, seed: 170 }),
  wild_camel: beast({ c: 0xd9b46a, seed: 171, leg: 7, rx: 5.0, ry: 2.6, rz: 2.5, neck: 5, head: [5, 4, 5], snout: 2, ears: 0, tail: 'short', thick: true, hump: true, size: SIZE, eye: 0x2d8a4e, dark: 0xa8823f, foot: 0x6b4a2c, belly: 0xe8cf94, snoutC: 0xe8cf94 }),
  wild_unicorn: horse({ c: 0xf4f1ea, dark: 0xece7de, seed: 172, mane: 0xf08cb4, tip: 0xad85e2, sock: 0xfbf8f2, hoof: GOLD, muzzle: 0xf7c6d8, blaze: null, horn: GOLD, eye: 0x9a6fd6 }),
  wild_pegasus: horse({ c: 0xe8f0f6, dark: 0xdee8f0, seed: 173, mane: 0x9fc8e8, tip: WHITE, sock: WHITE, hoof: 0x7f9fb8, muzzle: 0xb8cad8, blaze: null, wings: WHITE, wingEdge: 0x9fc8e8, span: 8, eye: 0x3f8fd0 }),
  black_war_horse: horse({ c: 0x2a2830, dark: 0x1f1d24, seed: 174, mane: 0x121016, sock: 0xd8d2c6, hoof: 0x3a3436, muzzle: 0x16141a, blaze: 0xd8d2c6, eye: 0xff5a2a, size: HORSE * WAR }),
  white_war_horse: horse({ c: 0xf2efe8, dark: 0xe8e4dc, seed: 175, mane: 0xd8d2c6, sock: 0xfaf8f2, hoof: 0x6b6460, muzzle: 0x8a7f7a, blaze: null, eye: 0x3f6f96, size: HORSE * WAR }),
};

// Wild ones walk about with the other animals.
Object.assign(ANIMAL_RIGS, buildRigs(WILD));

/**
 * Builds a jointed mount with riding tack and a whole mesh for previews.
 *
 * The blanket, saddle and stirrups move with the body. The `extra` callback adds packs or barding.
 *
 * @param {Object} rig - The wild rig definition from WILD (body + parts with Vox instances)
 * @param {number} back - Height of the horse's back in voxels (where the saddle sits)
 * @param {number} blanket - Hex colour for the saddle blanket
 * @param {Function|null} [extra=null] - Optional callback `(vox) => void` to add extra voxels
 * @returns {Object} A built mesh { pos, norm, col, idx, nv }
 */
function saddled(rig, back, blanket, extra = null) {
  const v = new Vox();
  for (const [key, voxel] of rig.body.m) v.m.set(key, voxel);
  v.box(-3, back, -3, 2, back, 2, blanket).box(-3, back - 2, -3, 2, back - 1, -3, blanket).box(-3, back - 2, 2, 2, back - 1, 2, blanket);
  v.box(-2, back + 1, -2, 1, back + 1, 1, 0x8a5a34).box(-2, back + 2, -2, -2, back + 2, 1, 0x6b3f24).box(1, back + 2, -1, 1, back + 2, 0, 0x6b3f24); // seat, cantle, pommel
  v.box(0, back - 5, -4, 0, back - 1, -4, 0x5c3a20).box(0, back - 5, 3, 0, back - 1, 3, 0x5c3a20); // stirrup leathers
  v.set(0, back - 6, -4, STEEL).set(0, back - 6, 3, STEEL);
  extra?.(v);
  const whole = new Vox();
  for (const [key, voxel] of v.m) whole.m.set(key, voxel);
  const parts = rig.parts.map((part) => {
    const voxels = new Vox();
    for (const [key, voxel] of part.v.m) {
      if (v.m.has(key) && v.m.get(key) !== rig.body.m.get(key)) continue; // keep tack on the body
      v.m.delete(key);
      voxels.m.set(key, voxel);
      whole.m.set(key, voxel);
    }
    return { ...part, v: voxels };
  });
  const model = whole.refine().build(rig.size / 2, { center: false, jitter: 0.03 });
  const posed = buildRigs({ mount: { ...rig, body: v, parts, keepSurface: true } }).mount;
  model.rigBody = posed.body;
  model.rig = posed.parts;
  return model;
}

/**
 * Creates a barding callback — adds a caparison (cloth drape) down both flanks,
 * edged in gold, with a steel peytral across the chest and a crinet on the neck.
 *
 * @param {Object} rig - The horse rig, for its `back` height and `chest` (the x just in front of the body)
 * @param {number} colour - Hex colour for the cloth caparison
 * @returns {Function} A callback `(vox) => void` to pass as `extra` to saddled()
 */
const barding = ({ back, chest }, colour) => (v) => {
  v.box(-5, back - 4, -3, 4, back - 1, -3, colour).box(-5, back - 4, 2, 4, back - 1, 2, colour);
  v.box(-5, back - 5, -3, 4, back - 5, -3, GOLD).box(-5, back - 5, 2, 4, back - 5, 2, GOLD);
  v.box(chest, back - 5, -2, chest, back - 1, 1, STEEL).box(chest - 1, back, -2, chest + 1, back + 1, 1, STEEL);
};

/**
 * Determines the visual look key of a mount for model lookup.
 *
 * Encodes the mount kind, coat variant (white war horse), and barding into a
 * single string key used by the renderer to pick the correct model.
 *
 * @param {Object} v - Mount state with `kind`, `coat`, and `plate` properties
 * @returns {string} A model lookup key like `'war_horse#white#barded'`
 */
export const mountLook = (v) => v.kind + (v.coat === 'white' ? '#white' : '') + (v.plate === 'horse_armor' ? '#barded' : '');

/**
 * Registers all mount models (wild + saddled + barded variants) into the model map.
 *
 * Horses carry the saddle on the top of their box body (`rig.back`); war horses are the same
 * sculpture built at twice the scale.
 *
 * @param {Map<string, Object>} m - The game's model registry to populate
 */
export function addMountModels(m) {
  addWholeModels(m, WILD); // as they are found
  const steed = WILD.wild_horse, back = steed.back;
  m.later('horse', () => saddled(steed, back, 0x5f7a4a));
  m.later('horse#barded', () => saddled(steed, back, 0x5f7a4a, barding(steed, 0x3f6f96)));
  m.later('unicorn', () => saddled(WILD.wild_unicorn, back, 0xad85e2));
  m.later('pegasus', () => saddled(WILD.wild_pegasus, back, 0x3f6f96));
  m.later('camel', () => saddled(WILD.wild_camel, 13, 0xb8433a, (v) => v.box(-4, 11, -3, -3, 13, 2, 0xc9a56a).box(3, 11, -3, 4, 12, 2, 0xc9a56a))); // packs fore and aft of the hump
  // war horses: half as big again, black under a red blanket or white under a blue one
  const black = WILD.black_war_horse, white = WILD.white_war_horse;
  m.later('war_horse', () => saddled(black, back, 0xb8433a));
  m.later('war_horse#barded', () => saddled(black, back, 0xb8433a, barding(black, 0xb8433a)));
  m.later('war_horse#white', () => saddled(white, back, 0x3f6f96));
  m.later('war_horse#white#barded', () => saddled(white, back, 0x3f6f96, barding(white, 0x3f6f96)));
}
