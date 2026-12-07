import { BONE, WHITE } from '../../characters/animals.js';
import { beast, giant, bird, serpent } from '../shared.js';
import { DIVINE_RIGS } from './divine-rigs.js';

// The regional creatures (see game/regional-rows.js), eight to each tier from Common to Secret,
// sculpted with the same bodies as the mythical creatures. The tier shows in the dressing: the
// Commons are plain and small, the Divines white and gold and lit from within, and the Secrets dark,
// strange, or wrong in some way that is hard to name. All face +x and are symmetric about z = 0.
const GOLD = 0xf2c94c, HOT = 0xffd05a, FIRE = 0xff7a2a, ICE = 0x8fe6ff, BOLT = 0xfff27a, HOLY = 0xfff6d8, VOID = 0x16141a;

export const REGIONAL_RIGS = {
  // ---- Common ----
  burrowmite: beast({ c: 0xb08a5a, seed: 200, belly: 0xd8c090, snoutC: 0xd8c090, ears: 2, claws: true, tail: 'short', rx: 3.2, ry: 2, rz: 2, leg: 2, head: [3, 3, 4], size: 0.13 }),
  petalhopper: beast({ c: 0xe89ac0, seed: 201, belly: 0xfff0f6, snoutC: 0xfff0f6, snout: 0, ears: 0, eye: 0x3a2a2a, leg: 2, rx: 3.4, ry: 2.4, rz: 2.6, head: [3, 3, 5], tail: 'short', stripes: 0xc06a96, size: 0.13 }),
  mulchgrub: serpent({ c: 0x8a6a3a, seed: 202, ring: true, len: 7, t: 4, belly: 0xc8a878, eye: 0x2a1a10, size: 0.14 }),
  needlequill: beast({ c: 0x5a4a3a, seed: 203, spikes: 0xd8c8a0, hump: true, belly: 0x8a7a6a, snoutC: 0x8a7a6a, ears: 1, tail: 'short', rx: 3.6, ry: 2.4, rz: 2.4, leg: 2, size: 0.14 }),
  dustjackal: beast({ c: 0xc8a060, seed: 204, belly: 0xf0dcb0, snoutC: 0xf0dcb0, ears: 2, fangs: true, tail: 'bush', tip: 0x5a4028, snout: 3, rx: 3.6, ry: 2, rz: 1.9, size: 0.14 }),
  rimlizard: serpent({ c: 0xb8643a, seed: 205, legs: true, belly: 0xe0b080, crest: 0x7a3a20, eye: 0xffe27a, len: 8, t: 3, size: 0.15 }),
  cragbat: bird({ c: 0x3a3440, seed: 206, face: 0x5a4a5a, wing: 0x2a2430, wingEdge: 0x6a5a70, beak: 0x6a5a70, eye: 0xff5a3a, span: 8, rx: 2.8, ry: 2.4, rz: 2.2, leg: 2, size: 0.14 }),
  snowmarten: beast({ c: 0xf2f6fa, seed: 207, belly: 0xdfe9f0, snoutC: 0xdfe9f0, ears: 2, eye: 0x1a1a1a, tail: 'long', tip: 0x2a2a2a, rx: 4, ry: 1.8, rz: 1.8, leg: 2, size: 0.13 }),

  // ---- Uncommon ----
  cloverstag: beast({ c: 0x6f9a4a, seed: 210, horns: 'antler', hornC: 0x9ad06a, belly: 0xd8e8b8, snoutC: 0xd8e8b8, leg: 5, ry: 2.2, rz: 2, tail: 'short', size: 0.15 }),
  hollowowl: bird({ c: 0x9a6a3a, seed: 211, face: 0xe0c090, wing: 0x6a4020, wingEdge: 0xd8a050, crest: 0x6a4020, eye: 0xffb02e, beak: 0x3a2a1a, span: 8, size: 0.15 }),
  bristlehog: beast({ c: 0x4a3a30, seed: 212, spikes: 0x1a1410, tusks: 2, ears: 1, snout: 2, snoutC: 0x7a5a4a, thick: true, rx: 4.2, ry: 2.6, rz: 2.6, tail: 'short', eye: 0xff5a3a, size: 0.15 }),
  glassadder: serpent({ c: 0xd9c9a0, seed: 213, belly: 0xf4ecd0, crest: 0x8fe6c8, rattle: 0x8fe6c8, eye: 0x3a8a6a, len: 9, t: 3, size: 0.15 }),
  mesahawk: bird({ c: 0xa86a3a, seed: 214, face: 0xf0e0c8, wing: 0x7a4a28, wingEdge: 0xc8402a, crest: 0x7a4a28, plume: 0xc8402a, beak: 0xf2c94c, eye: 0xffb02e, span: 9, size: 0.16 }),
  frostgoat: beast({ c: 0xdfe9f0, seed: 215, horns: 'up', hornC: ICE, mane: 0xc8d6e0, belly: WHITE, snoutC: 0xc8d6e0, leg: 4, ears: 1, tail: 'short', size: 0.15 }),
  tundralynx: beast({ c: 0xc8ccd0, seed: 216, ears: 2, belly: WHITE, snoutC: WHITE, stripes: 0x8a8e94, eye: 0x7fd8ff, fangs: true, tail: 'short', tip: 0x2a2a2a, claws: true, size: 0.15 }),
  cinderhound: beast({ c: 0x2a2228, seed: 217, eye: FIRE, fangs: true, ears: 2, stripes: FIRE, spikes: 0xe0562a, tail: 'long', tip: FIRE, belly: 0x3a3036, snoutC: 0x3a3036, glow: 0x3a1206, size: 0.15 }),

  // ---- Rare ----
  hedgeknight: giant({ c: 0x4a7a3a, seed: 220, accent: 0xd8443c, belly: 0x3a6a2a, horns: 'crown', hornC: 0x6f9a4a, club: 0x6b4a2c, eye: 0xffe27a, fist: 0x3a5a2a, torso: [6, 6], size: 0.18 }),
  silkfox: beast({ c: 0xf0e0f0, seed: 221, belly: WHITE, snoutC: WHITE, snout: 3, ears: 2, tail: 'fan', tip: 0xc8a8e0, eye: 0xb48cff, rx: 3.6, ry: 2.1, rz: 2.1, size: 0.15, glow: 0x2a1a3a }),
  sandshade: giant({ c: 0xc8a878, seed: 222, robe: true, face: 0x3a2a1a, eye: 0xffe27a, arms: 'claw', clawC: 0xe0c898, hair: 0xa88858, torso: [5, 4], size: 0.17 }),
  boulderback: beast({ c: 0x9a6a4a, seed: 223, hump: true, thick: true, spikes: 0x7d838a, head: [3, 3, 4], snout: 0, ears: 0, leg: 3, rx: 4.8, ry: 3, rz: 3.2, foot: 0x5a4030, tail: 'short', eye: 0xffe27a, size: 0.17 }),
  ridgeogre: giant({ c: 0x8a7a5a, seed: 224, belly: 0xa89a7a, snout: 2, snoutC: 0xa89a7a, hair: 0x4a3a2a, club: 0x7d838a, horns: 'bull', hornC: BONE, torso: [6, 8], head: [4, 6], size: 0.19 }),
  icetusk: beast({ c: 0x7a6a62, seed: 225, thick: true, tusks: 2, snout: 2, snoutC: 0xa89890, ears: 0, leg: 2, rx: 5, ry: 3, rz: 3, head: [4, 4, 5], foot: 0x4a3a32, tail: 'short', size: 0.17 }),
  gloomstalker: giant({ c: 0x2e2a36, seed: 226, face: 0x16141a, eye: 0xb48cff, arms: 'claw', clawC: 0x8a7aa0, torso: [7, 4], leg: 7, dark: 0x16141a, glow: 0x1a1426, size: 0.18 }),
  magmanewt: serpent({ c: 0xe0562a, seed: 227, legs: true, belly: HOT, crest: 0x3a2422, eye: HOT, len: 10, t: 4, dark: 0x3a2422, size: 0.17 }),

  // ---- Unique ----
  thorndryad: giant({ c: 0x4a8a4a, seed: 230, robe: true, face: 0x8a6a4a, hair: 0xe274a2, horns: 'antler', hornC: 0x6b4a2c, eye: 0xb8f25a, arms: 'claw', clawC: 0x6b4a2c, torso: [6, 4], size: 0.19 }),
  hollowelk: beast({ c: 0x3a2a24, seed: 231, horns: 'antler', hornC: BONE, belly: FIRE, eye: HOT, leg: 6, ry: 2.6, rz: 2.4, tail: 'short', stripes: 0xff9a3a, glow: 0x3a1a06, size: 0.18 }),
  mossgiant: giant({ c: 0x4f6a3a, seed: 232, belly: 0x7a6a4a, hair: 0x6f8a5a, beard: 0x8fb04a, fist: 0x5a5a5a, eye: 0xb8f25a, torso: [7, 8], head: [4, 6], leg: 6, size: 0.21 }),
  thunderram: beast({ c: 0x5a6a8a, seed: 233, horns: 'bull', hornC: BOLT, mane: 0xc8d0e0, belly: 0xc8d0e0, snoutC: 0x8a9ab8, eye: BOLT, stripes: BOLT, thick: true, leg: 5, tail: 'short', size: 0.17 }),
  auroraowl: bird({ c: 0x8fd8c8, seed: 234, face: WHITE, wing: 0xb48cff, wingEdge: 0x7fffb0, crest: 0x7fffb0, plume: 0xb48cff, eye: 0xffe27a, beak: 0x3a4a5a, span: 9, rx: 4, ry: 3.2, rz: 3, size: 0.18, glow: 0x1a3a3a }),
  frostwarden: giant({ c: 0x9fc8e0, seed: 235, accent: WHITE, belly: 0x6f9fc0, horns: 'crown', hornC: ICE, club: ICE, eye: WHITE, fist: 0x5f8fb0, torso: [7, 8], head: [4, 6], leg: 6, size: 0.21 }),
  boneweaver: giant({ c: 0xe0d8c8, seed: 236, robe: true, face: 0x2a2420, eye: 0x7fff5a, mouth: 0x7fff5a, arms: 'claw', clawC: BONE, horns: 'antler', hornC: BONE, torso: [6, 4], size: 0.19, glow: 0x1a2a10 }),
  slagbrute: giant({ c: 0x4a3a36, seed: 237, accent: FIRE, belly: FIRE, eye: HOT, mouth: FIRE, fist: 0xe0562a, horns: 'flame', hornC: FIRE, torso: [7, 8], head: [3, 5], size: 0.21, glow: 0x4a1a08 }),

  // ---- Divine ----
  dawnhart: beast({ c: 0xf4efe2, seed: 240, horns: 'antler', hornC: GOLD, belly: WHITE, snoutC: HOLY, eye: GOLD, mane: HOLY, leg: 6, ry: 2.4, rz: 2.2, tail: 'short', tip: GOLD, glow: 0x4a4020, size: 0.18 }),
  petalseraph: bird({ c: 0xfff0f6, seed: 241, face: WHITE, wing: 0xffc8dc, wingEdge: GOLD, crest: GOLD, plume: 0xffc8dc, belly: WHITE, eye: GOLD, beak: GOLD, span: 10, rx: 4, ry: 3.2, rz: 3, size: 0.19, glow: 0x4a3a40 }),
  ambersentinel: giant({ c: 0xe0a040, seed: 242, accent: HOLY, belly: 0xf2c060, horns: 'crown', hornC: HOLY, eye: WHITE, fist: 0xc88020, club: GOLD, torso: [7, 8], head: [4, 6], leg: 6, size: 0.21, glow: 0x4a3008 }),
  sunlion: beast({ c: 0xf2c94c, seed: 243, mane: FIRE, belly: HOLY, snoutC: HOLY, eye: WHITE, fangs: true, claws: true, wings: HOLY, wingEdge: GOLD, span: 8, tail: 'long', tip: FIRE, thick: true, head: [4, 5, 6], size: 0.19, glow: 0x4a3008 }),
  skywarden: bird({ c: 0xe8f0ff, seed: 244, face: WHITE, wing: 0xd0dcf0, wingEdge: GOLD, crest: GOLD, plume: GOLD, beak: GOLD, eye: BOLT, span: 10, rx: 4.4, ry: 3.4, rz: 3.2, leg: 4, size: 0.2, glow: 0x3a3a4a }),
  starstag: beast({ c: 0xc8e8ff, seed: 245, horns: 'antler', hornC: ICE, belly: WHITE, snoutC: WHITE, eye: WHITE, stripes: 0x8fb8e0, mane: WHITE, leg: 6, ry: 2.5, rz: 2.3, tail: 'short', glow: 0x1c3a4a, size: 0.19 }),
  pyreseraph: bird({ c: 0xffe0a0, seed: 246, face: WHITE, wing: 0xfff6d8, wingEdge: FIRE, crest: HOT, plume: FIRE, belly: WHITE, eye: WHITE, beak: GOLD, span: 10, rx: 4, ry: 3.2, rz: 3, size: 0.19, glow: 0x5a3008 }),
  solarwyrm: beast({ c: 0xffc040, seed: 247, neck: 5, wings: HOLY, wingEdge: FIRE, span: 9, horns: 'back', hornC: WHITE, spikes: GOLD, tail: 'club', tip: WHITE, belly: HOLY, eye: WHITE, fangs: true, thick: true, rx: 5, ry: 3, rz: 3, head: [5, 4, 4], snout: 3, size: 0.2, glow: 0x5a3a08 }),

  // ---- Secret ----
  mirrorhare: beast({ c: 0xd8e0e8, seed: 250, belly: WHITE, snoutC: WHITE, ears: 2, eye: 0xb48cff, leg: 3, rx: 3.4, ry: 2.2, rz: 2, tail: 'short', tip: WHITE, stripes: 0xa8b0c0, glow: 0x2a2a3a, size: 0.14 }),
  gloamwisp: giant({ c: 0x8a6ab8, seed: 251, robe: true, face: VOID, eye: 0xe8dcff, mouth: VOID, arms: 'claw', clawC: 0xc8a8ff, hair: 0x4a2e7a, torso: [6, 4], size: 0.18, glow: 0x2a1a4a }),
  rootwraith: giant({ c: 0x2a3a2a, seed: 252, robe: true, face: VOID, eye: 0xb8f25a, horns: 'antler', hornC: 0x4a3420, arms: 'claw', clawC: 0x4a3420, hair: 0x1a2a1a, torso: [8, 4], leg: 6, size: 0.21, glow: 0x0a1a0a }),
  buriedking: giant({ c: 0xc8b088, seed: 253, accent: GOLD, belly: 0xa89068, horns: 'crown', hornC: GOLD, face: 0x2a2018, eye: 0x7fffd0, mouth: VOID, fist: 0xa89068, torso: [7, 6], head: [4, 5], leg: 6, size: 0.2, glow: 0x1a2a20 }),
  echoserpent: serpent({ c: 0x6a5a8a, seed: 254, crest: 0xe8dcff, belly: 0xb8a8d8, eye: 0xe8dcff, rattle: 0xb48cff, len: 12, t: 5, size: 0.2 }),
  winterghost: beast({ c: 0xd8e8f0, seed: 255, thick: true, hump: true, rx: 5.4, ry: 3.8, rz: 3.6, leg: 5, head: [4, 6, 6], snout: 0, trunk: true, tusks: 2, ears: 0, eye: ICE, foot: 0xa8c0d0, belly: 0xb8d0e0, glow: 0x1c3a4a, size: 0.2 }),
  nameless: giant({ c: VOID, seed: 256, oneEye: true, eye: WHITE, face: 0x0a0a0c, mouth: VOID, arms: 'claw', clawC: 0x3a3440, torso: [8, 6], head: [4, 5], leg: 7, dark: 0x0a0a0c, size: 0.21 }),
  starfallen: giant({ c: 0x2a2a5a, seed: 257, accent: GOLD, belly: GOLD, horns: 'crown', hornC: BOLT, eye: BOLT, mouth: GOLD, brow: GOLD, fist: 0x1a1a3a, club: BOLT, torso: [8, 8], head: [4, 6], leg: 6, dark: 0x1a1a3a, size: 0.22, glow: 0x2a2a08 }),
  // re-sculpted to the standard of the dragons: these replace the entries above
  ...DIVINE_RIGS,
};
