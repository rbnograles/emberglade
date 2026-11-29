import { Vox } from './voxel.js';
import { beast } from './mythic-rigs.js';
import { ANIMAL_RIGS, WHITE, buildRigs, addWholeModels } from './animals.js';

// Mounts: the wild animals that can be tamed and ridden, and the same animals under saddle.
// Wild, each is a rig like every other animal, so it walks and tosses its head. Saddled, it is a
// still sculpture with its tack on, drawn where it was left like any other thing to ride.
//
// All four come from the four-legged builder the great beasts use, at a horse's own scale: one
// voxel is 0.15 of a tile, so a horse stands a tile and a half at the back and is two tiles long,
// against a rider a tile and a half tall. Each is told from the others by outline first (the
// camel's hump and long neck, the pegasus's wings, the unicorn's horn) and one colour of its own.
const SIZE = 0.15, GOLD = 0xf2c94c;
const horse = (o) => beast({ leg: 6, rx: 4.6, ry: 2.4, rz: 2, neck: 3, head: [4, 3, 4], snout: 2, ears: 1, tail: 'long', size: SIZE, eye: 0x241d2b, ...o });

const WILD = {
  wild_horse: horse({ c: 0x8a5a34, seed: 170, mane: 0x3a2a1c, tailC: 0x3a2a1c, tip: 0x3a2a1c, dark: 0x4a3220, foot: 0x2a1c14, belly: 0xa8743c, snoutC: 0xc9a184 }),
  wild_camel: horse({ c: 0xd9b46a, seed: 171, hump: true, neck: 5, leg: 7, ry: 2.6, tail: 'short', dark: 0xa8823f, foot: 0x6b4a2c, belly: 0xe8cf94, snoutC: 0xe8cf94, ears: 0 }),
  wild_unicorn: horse({ c: 0xf4f1ea, seed: 172, mane: 0xf08cb4, tailC: 0xf08cb4, tip: 0xad85e2, crest: GOLD, dark: 0xd8d2c6, foot: GOLD, belly: WHITE, snoutC: 0xf7c6d8, eye: 0x9a6fd6 }),
  wild_pegasus: horse({ c: 0xe8f0f6, seed: 173, mane: 0x9fc8e8, tailC: 0x9fc8e8, tip: WHITE, wings: WHITE, wingEdge: 0x9fc8e8, span: 8, dark: 0xb8c8d6, foot: 0x7f9fb8, belly: WHITE, snoutC: 0xd6e6f2, eye: 0x3f8fd0 }),
};
// the charger a horse becomes once it is armoured: black, in a red caparison
const CHARGER = horse({ c: 0x3a3840, seed: 174, mane: 0x16141a, tailC: 0x16141a, tip: 0xb8433a, dark: 0x1e1c24, foot: 0x8a929b, belly: 0x4a4852, snoutC: 0x5a5862, eye: 0xff5a2a });

// Wild ones walk about with the other animals.
Object.assign(ANIMAL_RIGS, buildRigs(WILD));

// The whole animal in one piece, with its tack: a blanket, a saddle and its girth, and whatever
// else `extra` puts on. back: the height of its back in voxels.
function saddled(rig, back, blanket, extra = null) {
  const v = new Vox();
  for (const piece of [rig.body, ...rig.parts.map((p) => p.v)]) for (const [key, voxel] of piece.m) v.m.set(key, voxel);
  v.box(-3, back, -3, 2, back, 2, blanket).box(-3, back - 2, -3, 2, back - 1, -3, blanket).box(-3, back - 2, 2, 2, back - 1, 2, blanket);
  v.box(-2, back + 1, -2, 1, back + 1, 1, 0x8a5a34).box(-2, back + 2, -2, -2, back + 2, 1, 0x6b3f24).box(1, back + 2, -1, 1, back + 2, 0, 0x6b3f24); // seat, cantle, pommel
  v.box(0, back - 5, -3, 0, back - 3, -3, 0x5c3a20).box(0, back - 5, 2, 0, back - 3, 2, 0x5c3a20); // stirrup leathers
  v.set(0, back - 6, -3, 0x8a929b).set(0, back - 6, 2, 0x8a929b);
  extra?.(v);
  return v.refine().build(SIZE / 2, { center: false, jitter: 0.03 });
}

export function addMountModels(m) {
  addWholeModels(m, WILD); // as they are found
  const back = 10; // a horse's back, in voxels: legs of six under a body five deep
  m.set('horse', saddled(WILD.wild_horse, back, 0x5f7a4a));
  m.set('unicorn', saddled(WILD.wild_unicorn, back, 0xad85e2));
  m.set('pegasus', saddled(WILD.wild_pegasus, back, 0x3f6f96));
  m.set('camel', saddled(WILD.wild_camel, 13, 0xb8433a, (v) => v.box(-4, 11, -3, -3, 13, 2, 0xc9a56a).box(3, 11, -3, 4, 12, 2, 0xc9a56a))); // packs fore and aft of the hump
  m.set('war_horse', saddled(CHARGER, back, 0xb8433a, (v) => {
    // barding: a caparison down both flanks, a steel peytral across the chest and a crinet up the neck
    v.box(-4, back - 4, -3, 3, back - 1, -3, 0xb8433a).box(-4, back - 4, 2, 3, back - 1, 2, 0xb8433a);
    v.box(-4, back - 5, -3, 3, back - 5, -3, GOLD).box(-4, back - 5, 2, 3, back - 5, 2, GOLD);
    v.box(4, back - 4, -2, 4, back - 1, 1, 0x8a929b).box(3, back, -2, 4, back + 1, 1, 0x8a929b);
  }));
}
