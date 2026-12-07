import { BONE, WHITE, pair } from '../../characters/animals.js';
import { beast, giant, bird } from '../shared.js';

// ---- the wanderers: one to each tier (see WANDER_ROWS in game/mythics.js) ----
// The same builders, dressed so each reads at a glance against the thirty-six: a green hound, a
// black-and-gold bird, a figure of pale crystal, a three-headed swamp beast, a tusked purple hill,
// and a giant in black and gold that nothing else is coloured like.
const GOLD = 0xf2c94c, HOT = 0xffd05a, FIRE = 0xff7a2a;
/**
 * How: Add cracked bronze plates, a face guard and a bound stone weapon to the giant rig.
 * Why: The Sundered is a fragment of the Titan and shares its bronze and ember palette.
 * Benefits: Its armor and weapon read as distinct shapes even in profile.
 * @returns {Object} Sundered voxel rig.
 */
function sundered() {
  const bronze = 0xb17b32, scorched = 0x493329;
  const rig = giant({ c: 0x2a2630, seed: 165, accent: GOLD, belly: GOLD, horns: 'crown', hornC: GOLD, eye: HOT, mouth: FIRE, brow: GOLD, fist: 0x16141a, club: bronze, torso: [8, 8], head: [4, 6], leg: 6, dark: 0x16141a, glow: 0x3a2a08, size: 0.21 });
  rig.body.box(2, 10, -2, 2, 12, 1, scorched).box(2, 11, -1, 2, 12, 0, FIRE)
    .box(2, 13, -2, 2, 13, 1, bronze).set(2, 12, -2, GOLD).set(2, 11, 1, GOLD)
    .box(-1, 11, 4, 0, 12, 4, bronze).set(0, 12, 4, GOLD);
  rig.parts[0].v.box(2, 15, -2, 2, 16, -2, bronze).box(2, 15, 1, 2, 16, 1, bronze);
  const weapon = rig.parts[1].v;
  weapon.box(3, 10, 4, 4, 13, 7, scorched).box(3, 12, 4, 4, 12, 7, bronze)
    .box(3, 10, 5, 4, 10, 6, GOLD).set(4, 13, 5, FIRE).set(3, 13, 6, HOT);
  return rig;
}

/**
 * How: Layer obsidian plates over the back and frame the tusks with fractured cheek guards.
 * Why: The Behemoth's armor should read in silhouette as well as through its fissures.
 * Benefits: The guards move with the head and each plate has its own chipped edge.
 * @returns {Object} Behemoth voxel rig.
 */
function behemoth() {
  const stone = 0x3a2a4a, edge = 0x786581, ember = 0xe56847;
  const rig = beast({ c: 0x5a4a6a, seed: 164, thick: true, hump: true, rx: 5.6, ry: 3.9, rz: 3.7, leg: 5, head: [5, 6, 6], tusks: 2, horns: 'bull', hornC: BONE, spikes: stone, belly: 0x8a7a9a, snoutC: 0x8a7a9a, foot: 0x2a2030, eye: 0xff5a2a, tail: 'club', tip: BONE, size: 0.2 });
  for (const [x, y, z] of [[-4, 9, 1], [-2, 12, 2], [0, 13, 2], [2, 11, 2]]) {
    pair(rig.body, x, y - 1, z - 1, x + 1, y, z, stone);
    pair(rig.body, x, y + 1, z, x, y + 1, z, edge);
    pair(rig.body, x + 1, y, z, x + 1, y, z, ember);
  }
  const head = rig.parts.find((p) => p.kind === 'head').v;
  pair(head, 4, 9, 3, 6, 10, 3, stone);
  pair(head, 4, 10, 4, 5, 10, 4, edge);
  pair(head, 6, 10, 3, 6, 10, 3, ember);
  return rig;
}

export const WANDERER_RIGS = {
  mosshound: beast({ c: 0x6f8a5a, seed: 160, belly: 0xa8b88a, snoutC: 0xa8b88a, ears: 2, fangs: true, tail: 'bush', tip: 0x4f6a3a, eye: 0xffe27a, stripes: 0x4f6a3a, rx: 4, ry: 2.3, rz: 2.2, size: 0.15 }),
  stormcrow: bird({ c: 0x2f3f5a, seed: 161, face: 0x1f2a40, wing: 0x1a2236, wingEdge: GOLD, crest: GOLD, plume: GOLD, belly: 0x4a5f80, span: 9, eye: 0xffe27a, beak: GOLD, size: 0.17 }),
  glasswalker: giant({ c: 0x9fdcf5, seed: 162, face: 0x2a3a4a, eye: WHITE, arms: 'claw', clawC: 0xe8fbff, horns: 'crown', hornC: 0xe8fbff, accent: WHITE, belly: 0xd6f3ff, torso: [7, 6], leg: 6, dark: 0x5f9fc0, glow: 0x1c3a4a }),
  hydra: beast({ c: 0x3f7a5a, seed: 163, heads: 3, neck: 3, fangs: true, tail: 'long', tip: 0xb8f25a, spikes: 0x2a5a40, belly: 0xc9d6a8, snoutC: 0x5a9a70, eye: 0xff5a2a, thick: true, rx: 5.2, ry: 3, rz: 3.2, head: [5, 4, 4], snout: 3, claws: true, size: 0.19 }),
  behemoth: behemoth(),
  titan: sundered(),
};
