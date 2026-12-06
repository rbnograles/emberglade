import { Vox } from './voxel.js';
import { EYE, BONE, WHITE, coat, pair, legs, part, buildRigs, addWholeModels } from './animals.js';
import { MYTHIC_RIGS, WANDERER_RIGS } from './mythic-rigs.js';
import { DRAGON_RIGS } from './dragon-rigs.js';
import { titanRig } from './titan-rig.js';
import { duskmawRig } from './duskmaw-rig.js';
import { DENIZEN_RIGS } from './denizen-rigs.js';
import { REGIONAL_RIGS } from './regional-rigs.js';
import { DENIZENS, MYTHICS, REGIONALS, WANDERERS } from '../game/mythics.js';

// Hostile creatures, built as rigs like the animals: a body plus legs, arms, head, jaw and tail that
// the view moves on their own pivots. All face +x and are symmetric about z = 0.
// Part kinds: 'leg' steps, 'arm' swings and is thrown forward to strike, 'head' nods and lunges,
// 'jaw' drops open to bite, 'tail' wags.
//
// They are seen small, from a camera a long way up, so each is drawn to be told apart by its outline
// and its colour alone, before any detail:
//   gloomling     soot black, mint lamp eyes, tall horns     brute         rust red, huge head and tusks
//   golem         grey stone and moss, cyan visor, big fists  spitter       green bulb under a magenta flower
//   snapper       deep blue, orange fins, a head all jaw      frostprowler  white wolf, ice spikes, blue mask
//   kilncrab      black rock, molten seams, outsized claws
// Each keeps to one main colour in three tones, one accent and one light of its own. The features
// that say what it is (head, hands, teeth, the thing it hits with) are drawn half as big again as
// they would really be. glow: the faint light it gives off, so its colours hold in the dark.
const AMBER = 0xffe27a, CYAN = 0x7ff0ff;

// One limb as a part. v: its voxels. pivot: where it joins the body. phase: which half of the stride it leads.
const limb = (kind, phase, pivot, v) => ({ kind, phase, pivot, v });

// A coat that turns to `under` at and below height `y`: a pale belly on a mottled back.
const bellied = (palette, seed, under, y) => {
  const top = coat(palette, seed);
  return (x, vy, z) => (vy <= y ? under : top(x, vy, z));
};

// gloomling: a round soot-black night imp, nearly all head, with lamp eyes, a wide mouth and tall horns
function gloomling() {
  const soot = bellied([0x232d38, 0x2a3642, 0x1c252e], 21, 0x2f6f66, 1), dark = 0x12181e, mint = 0x5ff0c8;
  const body = new Vox().blob(0, 3.4, 0, 2.6, 2.3, 2.6, soot, 0.25, 21);
  body.box(3, 1, -3, 3, 5, 2, coat([0x2a3642, 0x232d38], 28)); // a flat face to carry the features
  pair(body, 3, 3, 1, 3, 4, 2, mint); // big lamp eyes
  pair(body, 3, 4, 1, 3, 4, 1, 0xeafff7); // their glint
  body.box(3, 1, -2, 3, 2, 1, 0x07090b); // a wide mouth
  pair(body, 3, 2, 1, 3, 2, 1, BONE); // fangs at its corners
  pair(body, 3, 1, 0, 3, 1, 0, BONE);
  body.box(-2, 5, -1, 0, 5, 0, dark).box(-3, 3, -1, -3, 4, 0, dark); // a dark stripe down the back
  pair(body, 0, 6, 1, 0, 7, 1, dark); // tall horns that lean out
  pair(body, 0, 8, 2, 0, 9, 2, dark);
  pair(body, 0, 10, 2, 0, 10, 2, mint); // their lit tips
  for (const [x, z] of [[-2, 2], [-1, -3], [-3, 0]]) body.set(x, 4, z, 0x3fbf9f); // glowing flecks
  const tail = new Vox().box(-4, 2, -1, -4, 3, 0, dark).box(-5, 3, -1, -5, 5, 0, dark).box(-6, 6, -1, -5, 6, 0, mint);
  const parts = [part('tail', [-3, 2.5, 0], tail)];
  for (const side of [0, 1]) {
    const z = side ? -2 : 1, sign = side ? -1 : 1, a0 = side ? -5 : 3, a1 = side ? -4 : 4;
    parts.push(limb('leg', sign, [0, 1.5, z + 0.5], new Vox().box(-1, 0, z, 1, 0, z, dark).box(-1, 1, z, 0, 1, z, dark)));
    // big clawed hands on short arms
    const hand = new Vox().box(0, 2, a0, 1, 3, a1, dark).box(2, 2, a0, 2, 2, a1, mint).set(2, 3, side ? a0 : a1, mint);
    parts.push(limb('arm', -sign, [0.5, 4, side ? -3 : 3], hand));
  }
  return { size: 0.16, gait: 'hop', glow: 0x0b2a24, body, parts };
}

// brute: a hunched rust-red beast on four thick legs: a head as big as its chest, long tusks, a black mane
function brute() {
  const rust = [0x9a4b2c, 0x8a4126, 0xa85836], hide = bellied(rust, 22, 0xc98a5c, 3), dark = 0x3a1f16, mane = 0x1f1512, stripe = 0x6e3320;
  const body = new Vox().blob(0, 5, 0, 4.4, 3, 3, hide, 0.25, 22);
  body.blob(-1, 7.6, 0, 2.6, 1.6, 2.2, coat(rust, 23), 0.3, 23); // the hump
  body.box(-3, 9, -1, 1, 9, 0, mane).box(-2, 10, -1, 0, 10, 0, mane); // the mane along it
  for (const x of [-3, -1, 1]) body.box(x, 11, -1, x, 11 + (x === -1 ? 1 : 0), 0, BONE); // bone spines through the mane
  pair(body, -3, 6, 3, -2, 6, 3, stripe); // dark flank stripes
  pair(body, 0, 5, 3, 1, 5, 3, stripe);
  const head = new Vox().box(3, 2, -3, 7, 8, 2, coat([0xa85836, 0x9a4b2c], 24));
  head.box(8, 2, -2, 8, 4, 1, 0x4a2418).box(8, 4, -1, 8, 4, 0, dark); // a heavy snout
  pair(head, 7, 3, 3, 9, 3, 3, BONE); // tusks sweep forward, then up past the eyes
  pair(head, 9, 4, 3, 9, 6, 3, BONE);
  pair(head, 7, 6, 1, 7, 6, 2, 0xffd24a); // yellow eyes
  pair(head, 7, 7, 0, 7, 7, 2, mane); // under a heavy brow
  pair(head, 4, 9, 2, 4, 10, 2, dark); // ears
  const tail = new Vox().box(-6, 5, -1, -5, 6, 0, dark).box(-7, 4, -1, -7, 5, 0, mane);
  const four = [];
  [-3, 2].forEach((x, i) => {
    for (const side of [0, 1]) {
      const z = side ? -3 : 2;
      four.push(limb('leg', (i + side) % 2 ? 1 : -1, [x + 0.5, 3.5, z + 0.5], new Vox().box(x, 1, z, x + 1, 3, z, stripe).box(x, 0, z, x + 1, 0, z, mane)));
    }
  });
  return { size: 0.16, gait: 'walk', glow: 0x2a1208, body, parts: [...four, part('head', [3.5, 5, 0], head), part('tail', [-4.5, 5.5, 0], tail)] };
}

// golem: a mossy stone figure that walks upright, with a glowing visor and fists like boulders
function golem() {
  const rock = [0x8e949b, 0x9ba1a8, 0x80868d], stone = coat(rock, 61), dark = 0x5d6369, pit = 0x3a4046, moss = 0x5f8f4a, mossy = 0x79a85a;
  const body = new Vox().box(-1, 4, -2, 1, 4, 1, dark).box(-1, 5, -3, 1, 9, 2, stone);
  body.box(1, 6, -1, 1, 8, 0, pit).box(1, 7, -1, 1, 7, 0, CYAN).set(1, 6, 0, CYAN).set(1, 8, -1, CYAN); // a glowing rune cut into the chest
  body.box(-1, 10, -3, 0, 10, -2, moss).box(-1, 10, 1, 1, 10, 2, moss).set(0, 10, -1, mossy); // moss across the shoulders
  body.box(-2, 6, -1, -2, 8, 0, dark).set(-2, 9, 1, moss).set(-2, 7, -2, moss); // a cracked back
  const head = new Vox().box(-1, 10, -2, 1, 13, 1, coat(rock, 62));
  head.box(1, 12, -2, 1, 12, 1, pit).box(1, 11, -2, 1, 11, 1, CYAN); // one bright visor under a dark brow
  head.box(-1, 14, -1, 0, 14, 0, moss).set(-1, 14, 1, mossy).set(0, 15, -1, mossy); // a mossy crown
  const parts = [part('head', [0, 10, 0], head)];
  for (const side of [0, 1]) {
    const sign = side ? -1 : 1, zs = (z) => (side ? -1 - z : z);
    const box = (v, x0, y0, z0, x1, y1, z1, c) => v.box(x0, y0, Math.min(zs(z0), zs(z1)), x1, y1, Math.max(zs(z0), zs(z1)), c);
    const leg = box(new Vox(), -1, 1, 0, 0, 3, 1, dark);
    box(leg, -1, 0, 0, 1, 0, 1, 0x4a5056); // a broad foot
    const arm = box(new Vox(), -1, 5, 3, 0, 9, 4, coat(rock, 64 + side));
    box(arm, -1, 10, 3, 0, 10, 4, side ? moss : 0x80868d);
    box(arm, -1, 1, 3, 2, 4, 6, 0x6f757c); // a fist like a boulder
    box(arm, 2, 2, 4, 2, 3, 5, CYAN); // lit from within by the same light
    parts.push(limb('leg', sign, [0, 4, side ? -1 : 1], leg));
    parts.push(limb('arm', -sign, [0, 9, side ? -4 : 4], arm));
  }
  return { size: 0.2, gait: 'walk', glow: 0x10181c, body, parts };
}

// spitter: a green bulb on two roots, under a wide magenta flower with a face in it, which rears back and spits
function spitter() {
  const leaf = bellied([0x4f8a3a, 0x5c9a44, 0x437a30], 63, 0x9fd06a, 1), dark = 0x2f5526, bloom = 0xe0478f, petal = 0xf58fbd;
  const body = new Vox().blob(0, 3.4, 0, 2.2, 2.2, 2.2, leaf, 0.25, 63);
  for (const [x, y, z] of [[-1, 5, 1], [0, 5, -2], [-2, 4, -1], [1, 4, 1], [-2, 3, 2], [1, 3, -3]]) body.set(x, y, z, 0xf2e26a); // yellow spots
  pair(body, -1, 2, 2, 0, 2, 2, dark); // darker ribs along the bulb
  const head = new Vox().box(1, 4, -1, 2, 6, 0, 0x6aaa4e); // the stalk
  head.box(3, 3, -4, 3, 8, 3, bloom).box(3, 2, -3, 3, 9, 2, bloom); // the flower, wider than the bulb that carries it
  head.box(3, 9, -1, 3, 10, 0, petal).box(3, 1, -1, 3, 2, 0, petal); // paler petal tips, top and bottom
  pair(head, 3, 5, 3, 3, 6, 4, petal); // and to either side
  head.box(4, 4, -2, 4, 7, 1, 0xffe27a); // a yellow face
  pair(head, 4, 6, 1, 4, 6, 1, EYE); // two dark eyes
  head.box(4, 4, -1, 5, 5, 0, 0x3a1a2a); // and the mouth it spits from
  const frond = new Vox().box(-3, 5, -1, -2, 7, 0, dark).box(-4, 7, -1, -4, 9, 0, 0x4f8a3a).box(-5, 9, -1, -5, 10, 0, bloom);
  const parts = [part('head', [1, 5, 0], head), part('tail', [-2, 5, 0], frond)];
  for (const side of [0, 1]) {
    const z = side ? -2 : 1;
    parts.push(limb('leg', side ? -1 : 1, [0, 1.5, z + 0.5], new Vox().box(-1, 0, z, 1, 0, z, 0x6b4a2c).box(-1, 1, z, 0, 1, z, 0x6b4a2c))); // root feet
  }
  return { size: 0.16, gait: 'hop', glow: 0x122408, body, parts };
}

// snapper: a deep-blue sea hunter with orange fins, its head wider than its body and all of it jaw
function snapper() {
  const blue = [0x1f4f73, 0x275d85, 0x1a4464], scale = bellied(blue, 44, 0xd6e6e4, 1), dark = 0x12314a, fin = 0xf08a3c, pale = 0xd6e6e4;
  const body = new Vox().box(-3, 1, -2, 3, 4, 1, scale);
  body.box(-2, 5, -1, 1, 5, 0, fin).box(-1, 6, -1, 1, 7, 0, fin).box(0, 8, -1, 0, 8, 0, fin); // a tall back fin
  pair(body, 0, 2, 2, 1, 2, 3, fin); // side fins
  for (const x of [-2, 0, 2]) pair(body, x, 4, 1, x, 4, 1, dark); // dark bars across the back
  const head = new Vox().box(4, 2, -3, 8, 5, 2, coat(blue, 45));
  for (const z of [-3, -1, 1]) head.set(8, 2, z, WHITE).set(8, 2, z + 1, 0x8fa8b0); // a row of upper teeth
  pair(head, 6, 2, 2, 7, 2, 2, WHITE);
  pair(head, 7, 5, 2, 7, 5, 2, AMBER); // eyes high on the corners
  pair(head, 6, 5, 2, 6, 5, 2, dark);
  const jaw = new Vox().box(4, 0, -3, 8, 1, 2, pale);
  jaw.box(5, 1, -2, 7, 1, 1, 0xc2452f); // the red of its mouth
  for (const z of [-2, 0, 2]) jaw.set(8, 1, z, WHITE); // lower teeth, between the upper ones
  const tail = new Vox().box(-5, 2, -1, -4, 3, 0, dark).box(-7, 1, -1, -6, 4, 0, fin).box(-8, 0, -1, -8, 5, 0, fin);
  return { size: 0.16, gait: 'swim', glow: 0x08202c, body, parts: [part('head', [4, 3, 0], head), part('jaw', [4, 1.5, 0], jaw), part('tail', [-3.5, 2.5, 0], tail)] };
}

// frostprowler: a lean white ice wolf with a big masked head, tall frost spikes and a brush of a tail
function frostprowler() {
  const pelt = bellied([0xcfe6f0, 0xbfdcea, 0xe2f2f8], 25, 0xf6fcff, 3), dark = 0x3f7fa0, ice = 0x8fe6ff, snow = 0xe2f2f8;
  const body = new Vox().blob(0, 5.2, 0, 4.4, 2.2, 2.1, pelt, 0.12, 25);
  [-2, 0, 2].forEach((x, i) => body.box(x, 7, -1, x, 9 + (i === 1 ? 1 : 0), 0, ice).box(x, 10 + (i === 1 ? 1 : 0), -1, x, 10 + (i === 1 ? 1 : 0), 0, 0xe8fbff)); // frost spikes along the back
  for (const x of [-3, -1, 1]) pair(body, x, 5, 2, x, 6, 2, dark); // blue stripes down the flanks
  const head = new Vox().box(3, 5, -3, 7, 9, 2, snow);
  head.box(8, 5, -2, 9, 6, 1, 0x9fc6d8).box(9, 6, -1, 9, 6, 0, EYE); // muzzle and nose
  pair(head, 8, 4, 1, 8, 4, 1, WHITE); // fangs
  head.box(7, 8, -3, 7, 8, 2, dark); // a dark mask across the eyes
  pair(head, 7, 8, 1, 7, 8, 1, CYAN); // which burn cold
  pair(head, 4, 10, 2, 4, 12, 2, dark); // tall ears
  pair(head, 4, 13, 2, 4, 13, 2, ice);
  pair(head, 3, 6, 3, 4, 7, 3, 0xf6fcff); // a ruff at the cheeks
  const tail = new Vox().box(-7, 5, -1, -5, 7, 0, 0xbfdcea).box(-9, 6, -1, -8, 8, 0, snow).box(-10, 8, -1, -10, 9, 0, ice);
  return { size: 0.16, gait: 'walk', glow: 0x14283a, body, parts: [...legs([-3, 2], 4, 0x9fc6d8, dark), part('head', [3.5, 6, 0], head), part('tail', [-4.5, 5.5, 0], tail)] };
}

// kilncrab: a wide shell of black rock on six legs, split by molten seams, with two outsized claws
function kilncrab() {
  const shale = 0x2e2b33, rock = coat([0x34313a, 0x3d3a44, 0x2a272f], 26), molten = 0xff7a2a, hot = 0xffd05a, shell = 0xb8452a;
  const body = new Vox().blob(0, 3, 0, 3.4, 2, 4.1, rock, 0.15, 26);
  body.box(-1, 5, -3, 0, 5, 2, molten).box(-2, 5, -1, 1, 5, 0, molten).box(-1, 5, -1, 0, 5, 0, hot); // the molten cross on its back
  pair(body, -3, 3, 2, -2, 3, 3, molten); // seams glowing along the rim
  pair(body, 2, 5, 1, 2, 6, 1, shale); // eye stalks
  pair(body, 2, 7, 1, 3, 7, 1, hot);
  const parts = [];
  for (const side of [0, 1]) {
    const sign = side ? -1 : 1;
    const zs = (z) => (side ? -1 - z : z); // mirror a z onto this side
    const box = (v, x0, y0, z0, x1, y1, z1, c) => v.box(x0, y0, Math.min(zs(z0), zs(z1)), x1, y1, Math.max(zs(z0), zs(z1)), c);
    [-3, -1, 1].forEach((x, i) => {
      const leg = new Vox().set(x, 2, zs(4), shale).set(x, 1, zs(5), molten).set(x, 0, zs(5), shale);
      parts.push(limb('leg', (i + side) % 2 ? 1 : -1, [x + 0.5, 2.5, sign * 4], leg));
    });
    // a claw as big as a third of the shell: a red fist that opens into two glowing pincers
    const claw = box(new Vox(), 3, 2, 3, 4, 3, 4, shell);
    box(claw, 5, 1, 2, 7, 4, 5, shell);
    box(claw, 5, 5, 3, 6, 5, 4, 0x8a2f1c);
    box(claw, 8, 3, 2, 9, 4, 3, hot);
    box(claw, 8, 1, 4, 9, 2, 5, hot);
    box(claw, 8, 3, 4, 8, 3, 5, 0x1a1418); // the dark of the open pincer
    parts.push(limb('arm', sign, [3, 2.5, sign * 3.5], claw));
  }
  return { size: 0.15, gait: 'scuttle', glow: 0x3a1606, body, parts };
}

const RIGS = {
  gloomling: gloomling(), brute: brute(), golem: golem(), spitter: spitter(),
  snapper: snapper(), frostprowler: frostprowler(), kilncrab: kilncrab(),
  ...MYTHIC_RIGS, // the rare ones, three to each biome
  ...DENIZEN_RIGS, // the denizens of the countries, levels 50 to 500
  ...WANDERER_RIGS, // and one to each tier, at home nowhere
  ...REGIONAL_RIGS, // and the regional creatures, eight to each tier from Common to Secret
  // The already-polished dragon family and finale Titan are the reference for the other creatures.
  ...Object.fromEntries(Object.entries(DRAGON_RIGS).map(([id, rig]) => [id, { ...rig, keepSurface: true }])),
  unmade: { ...titanRig(), keepSurface: true },
  duskmaw: { ...duskmawRig(), keepSurface: true },
};

const SPECS = { ...MYTHICS, ...DENIZENS, ...WANDERERS, ...REGIONALS };
export const ENEMY_RIGS = buildRigs(RIGS, SPECS);

/**
 * How: Bake the hostile sculptures with the same finishes used by their animated rigs.
 * Why: Still models should retain their in-game markings.
 * Benefits: A creature's appearance stays consistent across display paths.
 * @param {Map} m Model registry.
 * @returns {void}
 */
export const addCreatureModels = (m) => addWholeModels(m, RIGS, SPECS);
