import { Vox } from '../../engine/voxel.js';
import { EYE, WHITE, pair, part } from '../../characters/animals.js';
import { beast, giant, bird, serpent, limb, shade, tones, bellied, sbox } from '../shared.js';

// megalodon: a great grey shark, white underneath, with a mouth that is mostly teeth
function megalodon() {
  const grey = bellied(0x5f7f9a, 110, 0xe6eef2, 2), dark = 0x3f5a72;
  const body = new Vox().box(-6, 1, -3, 5, 6, 2, grey);
  body.box(-2, 7, -1, 1, 8, 0, dark).box(-2, 9, -1, 0, 10, 0, dark).box(-2, 11, -1, -1, 11, 0, dark); // the fin that shows above the water
  pair(body, 0, 2, 3, 2, 2, 5, dark); // side fins
  pair(body, 3, 4, 3, 3, 5, 3, 0x2f4458); // gills
  const head = new Vox().box(6, 3, -3, 10, 6, 2, tones(0x5f7f9a, 111)).box(11, 4, -2, 12, 5, 1, 0x6f8faa); // a blunt snout
  pair(head, 9, 5, 2, 9, 5, 2, EYE);
  for (let z = -3; z <= 2; z++) head.set(10, 3, z, z % 2 ? WHITE : 0xc9d4da);
  const jaw = new Vox().box(6, 1, -3, 10, 2, 2, 0xe6eef2).box(7, 2, -2, 9, 2, 1, 0xb0352a);
  for (let z = -3; z <= 2; z++) if (z % 2 === 0) jaw.set(10, 2, z, WHITE);
  const tail = new Vox().box(-8, 2, -2, -7, 5, 1, dark).box(-10, 1, -1, -9, 8, 0, dark).box(-11, 7, -1, -11, 10, 0, dark).box(-11, 0, -1, -11, 1, 0, dark);
  return { size: 0.2, gait: 'swim', glow: 0x0c1c28, body, parts: [part('head', [6, 4, 0], head), part('jaw', [6, 2.5, 0], jaw), part('tail', [-6.5, 3.5, 0], tail)] };
}

/**
 * How: Sculpt a ringed mantle and eight individually posed arms with contrasting sucker pads.
 * Why: The mantle and arms need recognizable details from above the water and during a strike.
 * Benefits: Eye spots and rows of pale pads give the Kraken detail in motion.
 * @returns {Object} Kraken voxel rig.
 */
function kraken() {
  const red = 0xb04a5a, skin = bellied(red, 112, 0xf0c8c0, 2), pale = 0xf0c8c0;
  const body = new Vox().blob(-1, 7, 0, 3.6, 5.2, 3.4, skin, 0.12, 112);
  for (const [x, y, z] of [[-2, 10, 2], [-3, 8, -3], [0, 11, -2], [-2, 6, 3]]) body.set(x, y, z, 0xd8707e); // mottling
  pair(body, 3, 5, 1, 3, 7, 2, 0xffe27a); // great lamp eyes
  pair(body, 3, 5, 1, 3, 6, 1, EYE);
  for (const [x, y, z] of [[-3, 8, 2], [-2, 10, 2], [-1, 11, 1], [0, 10, 2], [1, 8, 2]]) {
    pair(body, x, y, z, x, y, z, 0xff9d8f);
  }
  const parts = [];
  for (const side of [0, 1]) {
    const sign = side ? -1 : 1;
    // two arms reach forward to strike, two trail to the sides
    [[2, 'arm', 1], [4, 'arm', 3]].forEach(([z, kind, lift], i) => {
      const v = sbox(new Vox(), side, 2, 1, z, 6, 2, z, tones(red, 113 + i));
      sbox(v, side, 7, 1 + lift - 1, z, 9, 1 + lift, z, red);
      sbox(v, side, 10, lift + 1, z, 11, lift + 3, z, red);
      for (const [x, y] of [[3, 0], [5, 0], [7, lift - 1], [9, lift - 1], [10, lift]]) {
        sbox(v, side, x, y, z, x, y, z, pale);
      }
      parts.push(limb(kind, i ? -sign : sign, [2, 1.5, side ? -z - 0.5 : z + 0.5], v));
    });
    [[-3, 4], [0, 5]].forEach(([x, z], i) => {
      const v = sbox(new Vox(), side, x, 1, z, x + 1, 2, z + 3, tones(red, 115 + i));
      sbox(v, side, x, 2, z + 4, x + 1, 3, z + 6, red);
      for (const dz of [1, 3, 5]) {
        const y = dz < 4 ? 0 : 1;
        sbox(v, side, x, y, z + dz, x + 1, y, z + dz, pale);
      }
      parts.push(limb('leg', (i + side) % 2 ? 1 : -1, [x + 0.5, 1.5, side ? -z : z], v));
    });
  }
  return { size: 0.21, gait: 'swim', glow: 0x2a0c12, body, parts };
}

// dune scorpion: a low armoured body, two claws in front and a sting curled over its back
function scorpion() {
  const shell = 0x8a5a34, plate = tones(shell, 116), dark = 0x4a2e1a, sting = 0xffd05a;
  const body = new Vox().blob(0, 2.6, 0, 4.2, 1.7, 2.8, plate, 0.12, 116);
  for (const x of [-2, 0, 2]) body.box(x, 4, -2, x, 4, 1, dark); // the joints of its armour
  pair(body, 3, 4, 0, 3, 4, 0, 0xff5a3a); // small red eyes
  const tail = new Vox().box(-6, 2, -1, -4, 3, 0, plate).box(-7, 3, -1, -6, 7, 0, plate).box(-6, 8, -1, -3, 9, 0, plate).box(-2, 7, -1, -1, 8, 0, sting).box(0, 6, -1, 0, 6, 0, sting);
  const parts = [part('tail', [-3.5, 2.5, 0], tail)];
  for (const side of [0, 1]) {
    const sign = side ? -1 : 1;
    [-2, 0, 2].forEach((x, i) => {
      const v = sbox(sbox(new Vox(), side, x, 2, 3, x, 2, 4, dark), side, x, 0, 5, x, 1, 5, dark);
      parts.push(limb('leg', (i + side) % 2 ? 1 : -1, [x + 0.5, 2.5, sign * 3], v));
    });
    const claw = sbox(new Vox(), side, 4, 2, 2, 5, 3, 3, plate);
    sbox(claw, side, 6, 1, 1, 8, 4, 4, shade(shell, 1.15));
    sbox(claw, side, 9, 3, 1, 10, 4, 2, sting);
    sbox(claw, side, 9, 1, 3, 10, 2, 4, sting);
    parts.push(limb('arm', sign, [4, 2.5, sign * 2.5], claw));
  }
  return { size: 0.17, gait: 'scuttle', glow: 0x1c1008, body, parts };
}

const CYAN = 0x7ff0ff, HOT = 0xffd05a, FIRE = 0xff7a2a;
/**
 * How: Attach chipped glacier plates to the torso and crystal edges to the moving arms.
 * Why: Jotun's ice armor should be recognizable across an arena.
 * Benefits: The plate silhouette and lighter edges read under flat snow lighting.
 * @returns {Object} Jotun voxel rig.
 */
function jotun() {
  const ice = 0xa7dcf0, edge = 0xe4f8ff, blue = 0x5f8fb0;
  const rig = giant({ c: 0x8fc7e0, seed: 138, beard: WHITE, horns: 'crown', hornC: 0xd8f3fb, accent: 0xd8f3fb, club: 0xbfe6f5, eye: WHITE, torso: [7, 8], head: [4, 6], leg: 5, fist: blue, size: 0.21 });
  pair(rig.body, -1, 11, 3, 1, 13, 4, ice);
  pair(rig.body, 0, 14, 3, 1, 15, 3, edge);
  pair(rig.body, 2, 7, 2, 2, 11, 2, blue);
  pair(rig.body, 2, 10, 1, 2, 12, 1, ice);
  pair(rig.body, 2, 11, 0, 2, 11, 0, edge);
  for (const arm of rig.parts.filter((p) => p.kind === 'arm')) {
    const side = arm.pivot[2] < 0;
    sbox(arm.v, side, -1, 7, 7, 1, 8, 7, ice);
    sbox(arm.v, side, 0, 8, 8, 0, 9, 8, edge);
  }
  return rig;
}

/**
 * How: Add stepped fins, alternating scale plates and pale gill blades.
 * Why: The Leviathan needs details visible where it breaks the surface.
 * Benefits: The gill blades follow the head as the creature turns to bite.
 * @returns {Object} Leviathan voxel rig.
 */
function leviathan() {
  const jade = 0x429f89, pale = 0xb6f5df;
  const rig = serpent({ c: 0x2f8f7a, seed: 152, sea: true, fins: 0x8fe6c8, crest: 0x8fe6c8, belly: 0xe0f0d8, len: 12, t: 4, size: 0.21 });
  for (const [x, y] of [[-7, 5], [-5, 7], [-3, 7], [-1, 7], [1, 5]]) {
    pair(rig.body, x, y - 1, 0, x + 1, y, 0, jade);
    pair(rig.body, x, y + 1, 0, x, y + 1, 0, pale);
  }
  const head = rig.parts[0].v;
  for (const x of [4, 6]) {
    pair(head, x, 2, 3, x, 4, 3, jade);
    pair(head, x - 1, 3, 4, x, 3, 4, pale);
  }
  return rig;
}

export const MYTHIC_RIGS = {
  // Green Meadow
  griffin: beast({ c: 0xd9a441, seed: 120, face: 0xf4efe2, mane: 0xf4efe2, beak: 0xf2a43a, snout: 0, wings: 0xf4efe2, wingEdge: 0x8a6a3a, feathered: true, tail: 'long', tip: 0x8a6a3a, claws: true, eye: 0xff8a2a }),
  manticore: beast({ c: 0xb5452c, seed: 121, mane: 0x5a1f14, fangs: true, wings: 0x5a1f14, span: 5, tail: 'sting', tailC: 0x3a2a2a, tip: HOT, head: [4, 5, 6], claws: true }),
  cockatrice: bird({ c: 0x6fae4a, seed: 122, face: 0xe8d9a0, crest: 0xd8443c, wing: 0x3f7a3a, snakeTail: 0x4f8a3a, eye: 0xd8443c, size: 0.15 }),
  // Autumn Woods
  wendigo: giant({ c: 0x8a8478, seed: 123, face: 0xf3e6cc, horns: 'antler', arms: 'claw', torso: [6, 4], leg: 6, eye: 0xff5a3a, mouth: 0x2a1a1a, dark: 0x4a463e }),
  leshy: giant({ c: 0x6b4a2c, seed: 124, accent: 0x6b8a3a, hair: 0x6b8a3a, beard: 0x8fb04a, horns: 'antler', hornC: 0x4a3420, eye: 0xb8f25a, fist: 0x4a3420, torso: [6, 6] }),
  barghest: beast({ c: 0x2a2630, seed: 125, eye: 0xff5a2a, fangs: true, ears: 1, tail: 'long', tip: 0xff5a2a, spikes: 0x16141a, head: [5, 5, 6], belly: 0x3a3642, snoutC: 0x3a3642 }),
  // Blossom Grove
  kitsune: beast({ c: 0xf2a44a, seed: 126, belly: WHITE, snoutC: WHITE, snout: 3, ears: 2, tail: 'fan', tip: WHITE, eye: 0x7ff0ff, dark: 0x3a2a2a, rx: 3.8, ry: 2.2, rz: 2.2, size: 0.15 }),
  peryton: beast({ c: 0x7fb8a8, seed: 127, horns: 'antler', wings: 0xe8f4f0, wingEdge: 0x4f8f80, belly: 0xe8f4f0, leg: 5, ry: 2.3, rz: 2.2, tail: 'short' }),
  bloomwyrm: beast({ c: 0xe274a2, seed: 128, neck: 3, wings: 0xf7c6d8, wingEdge: 0xb04a7a, horns: 'back', hornC: 0xfff0a0, crest: 0xfff0a0, tail: 'long', tip: 0xfff0a0, belly: 0xf7c6d8, eye: 0x5a8a3a, spikes: 0xb04a7a }),
  // Pine Forest
  troll: giant({ c: 0x5f7a5a, seed: 129, belly: 0x8fa87a, snout: 2, snoutC: 0x7a9a6a, hair: 0x3a4a2a, club: 0x6b4a2c, torso: [6, 8], head: [4, 6], fist: 0x4a5f46 }),
  direbear: beast({ c: 0x5a3d2a, seed: 130, thick: true, hump: true, rx: 5, ry: 3.2, rz: 3.2, head: [4, 5, 6], snoutC: 0xc9a184, ears: 1, claws: true, foot: 0x2a1c14, size: 0.18 }),
  werewolf: beast({ c: 0x6f6a72, seed: 131, eye: 0xffe27a, fangs: true, ears: 2, mane: 0x4a4650, tail: 'bush', tip: 0x4a4650, leg: 5, head: [5, 4, 4], snout: 3, claws: true }),
  // Sandy Flats
  sandworm: serpent({ c: 0xd9b46a, seed: 132, ring: true, len: 11, t: 6, dark: 0xa8823f, size: 0.2 }),
  sphinx: beast({ c: 0xe0c070, seed: 133, face: 0xd9a47a, mane: 0x2f5f9a, snout: 0, wings: 0xf2e4b8, wingEdge: 0x2f5f9a, tail: 'long', tip: 0x8a6a3a, crest: 0xf2c94c, eye: EYE, brow: 0x2f5f9a, head: [3, 5, 4] }),
  dunescorpion: scorpion(),
  // Mountains
  cyclops: giant({ c: 0xc9a184, seed: 134, oneEye: true, eye: 0x3f8fd0, belly: 0x8a6a4a, club: 0x6b4a2c, torso: [6, 8], head: [4, 6], horns: 'bull', hornC: 0xe8dcc4, mouth: 0x5a2a1a }),
  roc: bird({ c: 0x8a6a4a, seed: 135, face: 0xf4efe2, wing: 0x5a4028, span: 9, crest: 0xf4efe2, rx: 4.4, ry: 3.4, rz: 3.2, leg: 4, size: 0.19, eye: 0xffb02e }),
  wyvern: beast({ c: 0x5a7a6a, seed: 136, neck: 4, wings: 0x3f5a4e, span: 8, horns: 'back', tail: 'sting', tip: 0xb8f25a, spikes: 0x3f5a4e, belly: 0xc9d6a8, eye: 0xb8f25a, fangs: true }),
  // Snowy Peaks
  yeti: giant({ c: 0xf2f6fa, seed: 137, face: 0x7f9fb8, eye: CYAN, brow: 0xdfe9f0, mouth: 0x3a4a5a, torso: [6, 8], head: [4, 6], fist: 0xdfe9f0, dark: 0xc6d3dc }),
  jotun: jotun(),
  icedrake: beast({ c: 0xa9d8ec, seed: 139, neck: 4, wings: 0xe8fbff, wingEdge: 0x5f9fc0, span: 8, horns: 'back', hornC: 0xe8fbff, spikes: 0xe8fbff, tail: 'club', tip: 0xe8fbff, belly: WHITE, eye: 0x3f8fd0 }),
  // Frozen Wastes
  mammoth: beast({ c: 0x7a5a45, seed: 140, thick: true, hump: true, rx: 5.2, ry: 3.6, rz: 3.4, leg: 5, head: [4, 6, 6], snout: 0, trunk: true, tusks: 2, ears: 0, foot: 0x3a2a20, size: 0.19 }),
  amarok: beast({ c: 0xdfe9f0, seed: 141, eye: CYAN, fangs: true, ears: 2, mane: 0x9fb8c8, tail: 'bush', tip: 0x9fb8c8, stripes: 0x7f9fb8, head: [5, 5, 6], rx: 4.8, size: 0.18 }),
  icewraith: giant({ c: 0xbfe6f5, seed: 142, robe: true, face: 0x2a3a4a, eye: CYAN, arms: 'claw', clawC: 0xe8fbff, horns: 'crown', hornC: 0xe8fbff, torso: [5, 4], size: 0.18, glow: 0x1c3a4a }),
  // Volcano
  dragon: beast({ c: 0xc2351f, seed: 143, neck: 5, wings: 0x7a1f14, wingEdge: 0xff7a2a, span: 9, horns: 'back', hornC: HOT, spikes: 0x5a1a10, tail: 'club', tip: 0x5a1a10, belly: 0xf2c06a, eye: HOT, fangs: true, thick: true, rx: 5, ry: 3, rz: 3, head: [5, 4, 4], snout: 3, size: 0.19 }),
  phoenix: bird({ c: 0xff8a2a, seed: 144, face: 0xffd05a, wing: 0xd8431f, wingEdge: HOT, feathered: true, crest: HOT, plume: 0xffb02e, belly: HOT, span: 8, eye: WHITE, glow: 0x5a2408 }),
  ifrit: giant({ c: 0x3a2e30, seed: 145, accent: FIRE, belly: FIRE, horns: 'flame', hornC: FIRE, eye: HOT, mouth: FIRE, fist: 0xe0562a, torso: [6, 8], head: [3, 4], glow: 0x4a1a08 }),
  // Ashlands
  cerberus: beast({ c: 0x3a3036, seed: 146, heads: 3, eye: 0xff5a2a, fangs: true, ears: 1, tail: 'snake', tailC: 0x3a3036, tip: 0x5a2a2a, thick: true, rx: 5, rz: 3, belly: 0x5a4a50, snoutC: 0x5a4a50, stripes: FIRE, size: 0.18 }),
  basilisk: serpent({ c: 0x5a7a3a, seed: 147, crest: 0xd8443c, legs: true, rattle: 0xf2c94c, belly: 0xd6e08a, eye: 0xff5a3a, len: 10 }),
  banshee: giant({ c: 0xb8a8c8, seed: 148, robe: true, face: 0xf2efe6, hair: 0x3a3440, eye: EYE, mouth: EYE, arms: 'claw', clawC: 0xf2efe6, torso: [5, 4], size: 0.18, glow: 0x2a2434 }),
  // Canyon Lands
  thunderbird: bird({ c: 0x3f6fb0, seed: 149, face: WHITE, wing: 0x2a4a80, wingEdge: 0xffe27a, crest: 0xffe27a, plume: 0xffe27a, span: 9, rx: 4.2, ry: 3.2, rz: 3, leg: 4, size: 0.19, eye: 0xffe27a }),
  minotaur: giant({ c: 0x7a4a2e, seed: 150, horns: 'bull', snout: 2, snoutC: 0xc9a184, belly: 0x9a6a48, club: 0x9aa1a3, eye: 0xff5a2a, torso: [6, 8], head: [4, 6], dark: 0x3a241a, hair: 0x3a241a }),
  chimera: beast({ c: 0xc98a3a, seed: 151, mane: 0x8a4a1c, fangs: true, second: 0xe8e0d0, tail: 'snake', tailC: 0x5a8a3a, tip: 0x5a8a3a, head: [4, 5, 6], claws: true, thick: true }),
  // Open Ocean
  megalodon: megalodon(),
  kraken: kraken(),
  leviathan: leviathan(),
};
