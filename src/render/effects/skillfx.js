// What active skills look like: bolts in flight, rings that spread from a burst, the ground glowing
// where a zone will strike, meteors and stars falling, the ground splitting, fire breathed, a
// blizzard's cloud, pillars of light and the world held still, lightning, and an aura while a buff or
// ward lasts. Everything here only reads the game (game.actives) and its events.
import * as THREE from 'three';
import { NODE, branchOf, atRank } from '../../game/progression/skilltree.js';
import { METEOR_FALL, METEOR_RELEASE, STAR_FALL, BLADE_BAT, batFlight, bladeDomeRadius, DECREE_RISE, CLEAVE_RAISE, CLEAVE_STRIKE, CLEAVE_WAVE, NOVA_CIRCLE, JUDGMENT_FALL } from '../../game/combat/actives.js';
import { hitBodyOf } from '../../game/simulation/game.js';
import { Sparks } from './effects.js';
import { fxTexture, SHEETS, SPRITE_NAMES } from './fx-sprites.js';
import { skillPixelEffect } from './skill-pixel-effects.js';
import { hakiPalette } from '../../game/combat/haki.js';

import { weaponClassOf } from '../../game/equipment/weapons.js';

const LOOKS = {
  fire: 0xff6a1a, meteor: 0xff5a1a, meteor_call: 0xff5a1a, frost: 0x9fe0ff, still: 0xd8d0ff, arrows: 0xf0dca8, arrow: 0xfff0c0,
  stars: 0xffd23a, phoenix: 0xffa040, lightning: 0xbfe4ff, thunder: 0x6ecbff, decree: 0x9b4dff,
  arcane: 0xb37aff, void: 0x9b4dff, wail: 0x6ee7ff, solar: 0xffb833,
  haki: 0xd92b4b, haki_obs: 0x52e3ff, crush: 0x7c4dff, quake: 0xc9a06a, blizzard: 0xcfefff, giantbane: 0xffc24a,
  space: 0x8a5cff, blackhole: 0xffae42, nature: 0x66c978,
  s_slash: 0xf2c94c, hero_descent: 0xffb347, flash_step: 0xff4d6d, dim_cleave: 0xb83aff, divine: 0xff2d3a,
  ss_nova: 0xff5a10, sss_judgment: 0xffa424, astral: 0x8ab8ff, hunt: 0xe0a040,
};
const AURAS = {
  iron_skin: 0xb8c4d0, wind_walk: 0x8fe8ff, unbreakable: 0xffffff, expose_weakness: 0xc890ff, slayers_oath: 0xff5a3a,
  avatar: 0xffd24a, rally: 0x8be06a, bulwark: 0x7fb8ff, phoenix_heart: 0xff9a3a, ex_form: 0xa45cff,
  armament_haki: 0xe0182d, observation_haki: 0x52e3ff,
  quest_hearthfire_aura: 0xff9a3a, quest_arcane_overdrive: 0xb37aff, quest_vanguard_warcry: 0xff5a3a,
};
// Signature color palettes for high-tier melee and ranged weapons so every tier feels unmistakable.
// style: what the blow adds, from the weapon's description (see SkillFx.weaponTouch); arc: the wide sweep
// over the ground of a blade that cleaves; wave: a crescent thrown on past the blow; dark: a shadow behind the cut.
const MELEE_FX_THEMES = {
  cataclysm_greatsword: { primary: 0xff4a1a, accent: 0xffd24a, double: true, quake: true, scale: 1.45, style: 'ember', arc: true, wave: true },
  titan_crusher: { primary: 0xffa033, accent: 0xfff0a8, double: true, quake: true, scale: 1.5, style: 'gold', arc: true },
  titan_eclipse_edge: { primary: 0xff2e63, accent: 0xb83aff, double: true, quake: true, scale: 1.45, style: 'eclipse', arc: true, wave: true, dark: 0x0a0410 },
  ex_blade: { primary: 0xf6c8ff, accent: 0xffd24a, double: true, scale: 1.4, style: 'sovereign', arc: true, wave: true },
  abyss_reaper: { primary: 0x9b4dff, accent: 0x26083b, double: true, scale: 1.35, style: 'abyss', arc: true, dark: 0x0a0410 },
  dawnbreaker_blade: { primary: 0xffc83a, accent: 0xff6a1a, double: true, scale: 1.35, style: 'gold', arc: true, wave: true, core: 0xfff6d0 },
  sss_greatsword: { primary: 0xd92b4b, accent: 0x8a3aff, double: true, scale: 1.3, style: 'abyss', arc: true, dark: 0x12030a },
  forgemaster_maul: { primary: 0xff8a2a, accent: 0xffe08a, quake: true, scale: 1.28, style: 'ember' },
  obsidian_cleaver: { primary: 0xa855f7, accent: 0xff5a3a, scale: 1.22, style: 'abyss', arc: true, dark: 0x0a0410 },
  sealbreaker_lance: { primary: 0xffe08a, accent: 0x7fe9f5, scale: 1.25, style: 'rune' },
  ss_glaive: { primary: 0x62d8ff, accent: 0xffffff, scale: 1.2, style: 'storm' },
  sparkreed_katana: { primary: 0x8fd8ff, accent: 0xffffff, scale: 0.95, style: 'storm' },
  stormline_katana: { primary: 0x6ecbff, accent: 0xffffff, scale: 1.1, style: 'storm' },
  nightbolt_katana: { primary: 0x9b8cff, accent: 0xe0182d, scale: 1.25, style: 'storm', double: true },
  vanguard_banner_spear: { primary: 0xf2c94c, accent: 0xff6a4a, scale: 1.18, style: 'gold' },
  beastbane_cleaver: { primary: 0xff6a3a, accent: 0xffe08a, scale: 1.15, style: 'beast', arc: true },
  sunforged_claymore: { primary: 0xffd24a, accent: 0xfff6c8, scale: 1.15, style: 'gold', arc: true, core: 0xfff6d0 },
  volcanic_greataxe: { primary: 0xff5a1a, accent: 0xffb347, scale: 1.18, style: 'ember', arc: true },
  gilded_executioner: { primary: 0xf2c94c, accent: 0xff9a3a, scale: 1.15, style: 'gold', arc: true },
  s_halberd: { primary: 0x7fe9f5, accent: 0xf2c94c, scale: 1.15, style: 'silver' },
  tidal_trident: { primary: 0x38bdf8, accent: 0xc8f6ff, scale: 1.12, style: 'tide' },
  frostbite_halberd: { primary: 0x9fe0ff, accent: 0xffffff, scale: 1.12, style: 'frost' },
  harvest_scythe: { primary: 0x8be06a, accent: 0xffe08a, scale: 1.12, style: 'nature', arc: true },
  starmetal_sword: { primary: 0xa87dff, accent: 0xe6d8ff, scale: 1.08, style: 'rune', arc: true },
  a_runeblade: { primary: 0x7dd3fc, accent: 0xc084fc, scale: 1.08, style: 'rune', arc: true },
  diamond_sword: { primary: 0x7fe9f5, accent: 0xffffff, scale: 1.02, style: 'silver' },
  silver_reaver: { primary: 0xe2e8f0, accent: 0x93c5fd, scale: 1.02, style: 'silver', arc: true },
  hesper_emberblade: { primary: 0xff8a2a, accent: 0xffd24a, scale: 1.0, style: 'ember', arc: true },
  ember_pike: { primary: 0xff6a1a, accent: 0xffc040, scale: 1.0, style: 'ember' },
  b_greatsword: { primary: 0xdfe6ee, accent: 0x93c5fd, scale: 1.0, style: 'silver', arc: true },
  silver_rapier: { primary: 0xe8eef6, accent: 0xbcd4ff, scale: 0.9, style: 'silver' },
  silver_sword: { primary: 0xe8eef6, accent: 0xbcd4ff, scale: 0.9, style: 'silver' },
  gold_sword: { primary: 0xffd24a, accent: 0xfff6c8, scale: 0.9, style: 'gold' },
  venomfang_kris: { primary: 0x7bd94a, accent: 0xc8f08a, scale: 0.9, style: 'venom' },
  delver_fang: { primary: 0xc9b89a, accent: 0xffe08a, scale: 0.9, style: 'beast' },
  iron_battleaxe: { primary: 0xcfd6de, accent: 0xffe08a, scale: 0.95, arc: true },
  iron_sword: { primary: 0xcfd6de, accent: 0xffffff, scale: 0.85 },
  copper_sword: { primary: 0xe0a070, accent: 0xffd0a0, scale: 0.8 },
  stone_sword: { primary: 0xb8b4ac, accent: 0xe6e2da, scale: 0.75 },
  flint_dagger: { primary: 0xb8b4ac, accent: 0xe6e2da, scale: 0.75 },
};
// the tilt and sweep of each swing in a run of them: down from the right, back across, up from the left, flat
const SLASH_COMBO = [[0.5, 1.5], [Math.PI - 0.5, -1.5], [-0.35, 1.3], [Math.PI * 0.5 - 0.2, 1.7]];
// the sky dive's colours: cold light with a violet edge, or fire for one who walks in it
const DIVE_LOOKS = {
  sky: { edge: 0x9fdcff, core: 0xffffff, accent: 0xb48cff, bolt: 0x8fd8ff, boltCore: 0xffffff, dust: 0xb8a890 },
  fire: { edge: 0xff9234, core: 0xfff1c8, accent: 0xffd24a, bolt: 0xff7a1a, boltCore: 0xffe8b0, dust: 0x6a4a3a },
};
const BOW_FX_THEMES = {
  starfall_bow: { color: 0xfff0a0, accent: 0xff9ae8, radius: 2.2 },
  dreadvault_crossbow: { color: 0xff4d6d, accent: 0xb83aff, radius: 1.9 },
  arbalest: { color: 0xffb347, accent: 0xfff0c0, radius: 1.6 },
  thunder_javelin_bow: { color: 0x6ecbff, accent: 0xffffff, radius: 1.7 },
  moonvault_bow: { color: 0xc8e6ff, accent: 0xe2e8f0, radius: 1.3 },
  watcher_longbow: { color: 0xffa040, accent: 0xffe08a, radius: 1.2 },
};
// a great creature's blows to come (see bossfight.js): a slam round itself, a barrage where the player
// stands, a roar's shockwave
const QUAKE_LOOKS = {
  slam: 0xff4a2a,
  barrage: 0xff9a2a,
  roar: 0xd92b4b,
  charge: 0xff7733,
  line: 0x62d8ff,
  nova: 0xc266ff,
  cataclysm: 0xff2e63,
};
const colourOf = (look, id) => LOOKS[look] ?? LOOKS[id] ?? (NODE[id] ? Number('0x' + branchOf(NODE[id]).colour.slice(1)) : 0xffffff);

const ringGeometry = new THREE.RingGeometry(0.86, 1, 48);
ringGeometry.rotateX(-Math.PI / 2);
const thinRingGeometry = new THREE.RingGeometry(0.95, 1, 64); // a fine line of a ring: the sky dive's tunnel
thinRingGeometry.rotateX(-Math.PI / 2);
const wideRingGeometry = new THREE.RingGeometry(0.42, 1, 48);
wideRingGeometry.rotateX(-Math.PI / 2);
const outerRingGeometry = new THREE.RingGeometry(0.72, 1.0, 48);
outerRingGeometry.rotateX(-Math.PI / 2);
const verticalRingGeometry = new THREE.RingGeometry(0.74, 1.0, 48);
const slashArcGeometry = new THREE.RingGeometry(0.55, 1.0, 24, 1, -Math.PI * 0.42, Math.PI * 0.84);
slashArcGeometry.rotateX(-Math.PI / 2);
const ballGeometry = new THREE.SphereGeometry(0.28, 12, 8);
const dartGeometry = new THREE.BoxGeometry(0.08, 0.08, 1.1);
const lanceGeometry = new THREE.ConeGeometry(0.18, 1.45, 6).rotateX(Math.PI / 2);
const crystalGeometry = new THREE.OctahedronGeometry(0.32, 0);
crystalGeometry.scale(0.65, 0.65, 2.2);
const starBladeGeometry = new THREE.BoxGeometry(0.95, 0.12, 0.22);
const sonicArcGeometry = new THREE.RingGeometry(0.55, 0.92, 24, 1, -Math.PI * 0.35, Math.PI * 0.7);
const FWD = new THREE.Vector3(0, 0, 1);
const BOLT_DIR = new THREE.Vector3();
// an arrow as it is seen, pointing along +z: a wooden shaft, a steel head, two crossed vanes of fletching
const arrowShaftGeometry = new THREE.BoxGeometry(0.05, 0.05, 1.0);
const arrowHeadGeometry = new THREE.ConeGeometry(0.075, 0.24, 4).rotateX(Math.PI / 2).translate(0, 0, 0.6);
const arrowFletchGeometry = new THREE.BoxGeometry(0.012, 0.15, 0.24).translate(0, 0, -0.38);
// the colour an arrow's edge (its tip) carries into its light
const EDGE_HEX = { ember: 0xff6a1a, frost: 0x9fe0ff, venom: 0x7be04a };
// Frost nova's shards: a tall, sharp crystal standing on its foot
const iceShardGeometry = new THREE.OctahedronGeometry(1, 0).scale(0.32, 1.25, 0.32).translate(0, 1.0, 0);
const glow = (hex, opacity = 0.85) => new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, fog: false });
// shapes for the bigger effects, each made once
const flatGeometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); // a unit square on the ground, centred
const discGeometry = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
const shardGeometry = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0); // a block standing on its foot
const cubeGeometry = new THREE.BoxGeometry(1, 1, 1);
const rockGeometry = new THREE.IcosahedronGeometry(1, 0);
const pillarGeometry = new THREE.CylinderGeometry(1, 1, 1, 18, 1, true).translate(0, 0.5, 0);
const domeGeometry = new THREE.SphereGeometry(1, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2);
const puffGeometry = new THREE.SphereGeometry(1, 10, 8);
// stone: lit, flat-faced like the voxel world; ember: how hot it glows from inside
const stoneOf = (hex, ember = 0) => new THREE.MeshLambertMaterial({ color: hex, emissive: ember, emissiveIntensity: ember ? 1 : 0, flatShading: true, transparent: true });
// a dark mark laid on the ground (a crack, a scorch), drawn over it without fighting it for depth
const markOf = (hex, opacity) => new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: false });
const FX_MAX = 48; // passing effects alive at once at full quality
// the sword arts (see Actives.cast_blade_art): Dimensional Cleave's black cloak of torn space with a
// violet edge, and Divine Departure's crimson will-coated cut with a white-hot core and a gold blast
const BLADE_LOOKS = {
  // flare: the glow round the X and the star; dome: the energy dome of the finale; bolt, boltCore: its lightning
  dim_cleave: { dark: 0x07030c, edge: 0xb83aff, core: 0xf0dcff, accent: 0x5b1a8f, ink: true, flare: 0x7a2cff, dome: 0xb48cff, bolt: 0xb040ff, boltCore: 0xf3e0ff },
  divine: { dark: 0x4a0010, edge: 0xff2d3a, core: 0xfff1c8, accent: 0xffb347, rings: [0xff2d3a, 0x9b3aff, 0xffb347], flare: 0xff2a3a, dome: 0xff5a5a, bolt: 0xff1f2e, boltCore: 0xffe0c0 },
};
// One palette per skill, used in every beat of it (the sword arts keep theirs in BLADE_LOOKS): edge, the
// glow that carries the skill's colour; core, the white-hot line or flash inside it; accent, a second
// colour; dark, the shadow of a well or the scar of a cut, where it has one. Keyed by look, else by id.
const ARTS = {
  mend: { edge: 0x6fe08a, core: 0xf0ffe6, accent: 0xd8f080 },
  rally: { edge: 0x8be06a, core: 0xfff8d6, accent: 0xffd24a },
  phoenix_heart: { edge: 0xff7a1a, core: 0xfff1b0, accent: 0xffc040 },
  phoenix: { edge: 0xff7a1a, core: 0xfff1b0, accent: 0xffc040 },
  dash: { edge: 0x8fe8ff, core: 0xffffff, accent: 0x5ab0d9 },
  wind_walk: { edge: 0x8fe8ff, core: 0xf2ffff, accent: 0x5ab0d9 },
  blink: { edge: 0x6ec8ff, core: 0xffffff, accent: 0xb8a8ff },
  whirlwind: { edge: 0xd9624a, core: 0xfff4ea, accent: 0xc8ccd6 },
  ground_slam: { edge: 0xff8a3a, core: 0xffe6c0, accent: 0x9a7a58 },
  titan_breaker: { edge: 0xff5a2a, core: 0xfff0c8, accent: 0xffb347 },
  // Heaven cleave: orange and yellow round a white-gold core
  s_slash: { edge: 0xffa424, core: 0xfff6d8, accent: 0xffe066, dark: 0x4a2400, flame: 0xff7a1a },
  volley: { edge: 0xf0dca8, core: 0xffffff, accent: 0xc9a24a },
  arrows: { edge: 0xf0dca8, core: 0xffffff, accent: 0xc9a24a },
  arrow: { edge: 0xfff0c0, core: 0xffffff, accent: 0xc9a24a },
  iron_skin: { edge: 0xb8c4d0, core: 0xffffff, accent: 0x7a8694 },
  bulwark: { edge: 0x7fb8ff, core: 0xeef6ff, accent: 0x4a7ad0 },
  unbreakable: { edge: 0xffe08a, core: 0xffffff, accent: 0xfff2c0 },
  // Sovereign form and the Decree: a transcendental violet, pale lilac light and a near-black Will
  ex_form: { edge: 0xa45cff, core: 0xf6ecff, accent: 0xd8b4ff, dark: 0x1a0630 },
  decree: { edge: 0x9b4dff, core: 0xf3e6ff, accent: 0xd6a8ff, dark: 0x14041e, bolt: 0x8a2cff, boltCore: 0xf0dcff },
  frost: { edge: 0x9fe0ff, core: 0xffffff, accent: 0x5cd6ff, dark: 0x0e3a52, ice: 0xd8f6ff },
  // Blossom sword spin: cherry-blossom pinks round a steel-white edge
  blossom: { edge: 0xff8fb8, core: 0xfff4f8, accent: 0xffc2d8, steel: 0xe8eef6, dark: 0x8a2a50 },
  // Ground slam: hot cracks in the broken ground under a gold-white blow, and the earth thrown up
  slam: { edge: 0xff8a3a, core: 0xfff0d0, accent: 0xffc860, dark: 0x3a2414, earth: 0x8a6a4a },
  wind: { edge: 0x8fe8ff, core: 0xf2ffff, accent: 0x5ab0d9 },
  iron: { edge: 0xb8c4d0, core: 0xffffff, accent: 0x7a8694 },
  fire: { edge: 0xff6a1a, core: 0xfff0c0, accent: 0xffb030, dark: 0x2a0c04 },
  hunters_mark: { edge: 0xff3a2a, core: 0xffe0d0, accent: 0xc9a24a },
  expose_weakness: { edge: 0xc890ff, core: 0xffffff, accent: 0x7a3ad0 },
  slayers_oath: { edge: 0xff3a2a, core: 0xffd8c0, accent: 0x8a0a14 },
  avatar: { edge: 0xffd24a, core: 0xfff8e0, accent: 0xff9a3a },
  // Starfall, as its skill art: bright gold stars, white-hot inside
  stars: { edge: 0xffd23a, core: 0xfff8d8, accent: 0xffa620, gold: 0xfff1a0 },
  // the meteor series in the colours of their skill art: Meteor in arcane violet round a dark amethyst rock,
  // Meteor Call and Meteor Fall in ice-bright cyan round a deep blue-black one
  meteor_cast: { edge: 0xa64dff, core: 0xf3e6ff, accent: 0xc98bff, gold: 0xe6c2ff, dark: 0x1c0a33, rock: 0x3a1f5c, ember: 0x5a1aa0, smoke: 0x3a2e4a },
  meteor_fall: { edge: 0x38c8ff, core: 0xe6fbff, accent: 0x7fe6ff, gold: 0xbff4ff, dark: 0x0a2233, rock: 0x1f3c52, ember: 0x0a5a8a, smoke: 0x2a3a46 },
  meteor_call: { edge: 0x38c8ff, core: 0xe6fbff, accent: 0x9fe8ff, gold: 0xbff4ff, dark: 0x0a2233, rock: 0x1f3c52, ember: 0x0a5a8a, smoke: 0x2a3a46 },
  // Cataclysmic nova: molten lava, white-yellow at its heart, under a crust of black rock
  ss_nova: { edge: 0xff5a10, core: 0xfff2b0, accent: 0xffb020, dark: 0x1a0805, crust: 0x2a1410, ember: 0x9a1c00 },
  astral: { edge: 0x8ab8ff, core: 0xffffff, accent: 0xc8a0ff },
  // Celestial judgment: a heroic orange, gold and white
  sss_judgment: { edge: 0xffa424, core: 0xffffff, accent: 0xffe27a, dark: 0x6a3a00, steel: 0xfff8ea },
  haki_obs: { edge: 0x52e3ff, core: 0xeaffff, accent: 0x2a8ab0 },
  armament_haki: { edge: 0xe0182d, core: 0xffd0d8, accent: 0x7a0010, dark: 0x0a0204 },
  flash_step: { edge: 0xff4d6d, core: 0xffffff, accent: 0xffc0cc },
  space: { edge: 0x8a5cff, core: 0xf5d0fe, accent: 0xff77c8, dark: 0x0a0418 },
  crush: { edge: 0x7c4dff, core: 0xe0d4ff, accent: 0x3a1a8f, dark: 0x0c0620 },
  hunt: { edge: 0xe0a040, core: 0xfff0c8, accent: 0x8a5a20 },
  quest_hearthfire_aura: { edge: 0xff9a3a, core: 0xfff0c0, accent: 0xff5a1a },
  quest_arcane_overdrive: { edge: 0xb37aff, core: 0xf4e8ff, accent: 0x52e3ff },
  quest_vanguard_warcry: { edge: 0xff5a3a, core: 0xfff0d0, accent: 0xf2c94c },
};
// a meteor's colours by the skill that called it (the zone's or burst's `art`)
const METEOR_ARTS = { meteor: 'meteor_cast', meteor_fall: 'meteor_fall', meteor_call: 'meteor_call' };
const meteorArt = (art) => ARTS[METEOR_ARTS[art] ?? 'meteor_cast'];
const artOf = (d) => ARTS[d.look] ?? ARTS[d.id] ?? { edge: colourOf(d.look, d.id), core: 0xffffff, accent: colourOf(d.look, d.id) };
// a lightning bolt's colours by its look: the bolt, and the pale line inside it
const BOLTS = {
  lightning: { bolt: 0x6ecbff, core: 0xffffff }, thunder: { bolt: 0x8fd8ff, core: 0xffffff },
  stars: { bolt: 0xfff2a8, core: 0xffffff }, space: { bolt: 0xd946ef, core: 0xf5d0fe }, decree: { bolt: 0xf6c8ff, core: 0xffffff },
};
const diamondGeometry = new THREE.OctahedronGeometry(0.3, 0).scale(1, 1.7, 1); // a gem: a mark's sight, a weak point
const latticeGeometry = new THREE.IcosahedronGeometry(1, 1); // a shield's facets, drawn as a wire cage
const UP = new THREE.Vector3(0, 1, 0);
// the black lightning of Will (Armament Will's blows, Flash Step, Conqueror's Will at its reach): black bolts
// round a crimson heart, the colour of the hardening
const WILL_BOLT = { bolt: 0x0a0204, core: 0xe0182d, glow: 0xff3a4a };
// a katana's lightning in Armament Will: from the blade (will) and from the sky (willsky)
BOLTS.will = WILL_BOLT;
BOLTS.willsky = WILL_BOLT;
// Cosmic rift's crack: the void inside, its violet rim, the white of the stars torn through
const RIFT = { void: 0x05010d, rim: 0x8a5cff, hot: 0xf0c8ff, accent: 0xff77c8 };
const spriteGeometry = new THREE.PlaneGeometry(1, 1); // a soft sprite's square (see sprite)
const screenRight = new THREE.Vector3();
const SPRITE_MAX = 120; // soft sprites alive at once, at full effects
// Hail of arrows: each arrow falls along this from high over the circle, taking ARROW_FALL seconds
const ARROW_DROP = new THREE.Vector3(-2.5, 14, -1.2);
const ARROW_DIR = ARROW_DROP.clone().negate().normalize();
const ARROW_FALL = 0.32;
// Meteor Call's tail: back up the line each meteor falls along (as Starfall's star, from 6, 22, 2.5 over)
const METEOR_CALL_BACK = new THREE.Vector3(6, 22, 2.5).normalize().multiplyScalar(4.5);
// where a cast meteor comes out of the sky: as far off to one side as it is high, on a long diagonal like its
// skill art, so the camera near the caster sees it sweep across the sky with its tail out behind it rather
// than coming at them head-on with the tail hidden behind it
const meteorSource = (x, y, z, ux, uz, sky) => [x + (ux * 0.15 - uz * 0.95) * sky, y + sky, z + (uz * 0.15 + ux * 0.95) * sky];
const METEOR_HEAD = new THREE.Vector3(), METEOR_BACK = new THREE.Vector3(), METEOR_TAIL = new THREE.Vector3(); // a cast meteor's flight
const METEOR_CALL_DIR = METEOR_CALL_BACK.clone().normalize();
// a great meteor's slow fall comes in along this, from high and off to one side (see the zone loop)
const METEOR_SLOW_DIR = new THREE.Vector3(0.45, 1, 0.2).normalize();
// a comet's tail: a cone with its wide end at +z and its point at -z, so stretch() lays it from the
// tail's end to the head, widest at the head. Its rim is ragged like a flame's, more so further back,
// and layComet turns each layer about its length so the tongues of it churn as it falls.
const cometTailGeometry = (() => {
  const g = new THREE.ConeGeometry(0.5, 1, 18, 12, true).rotateX(-Math.PI / 2), pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), a = Math.atan2(y, x), back = 0.5 - z;
    const f = 1 + back * (0.45 * Math.sin(a * 3 + z * 11) + 0.3 * Math.sin(a * 7 - z * 23));
    pos.setXYZ(i, x * f, y * f, z);
  }
  return g;
})();
// each tail layer, from a faint smoky sheath to a white-hot line: [share of the length, width, flicker]
const COMET_LAYERS = [[1, 2.6, 23], [0.8, 2.1, 31], [0.6, 1.4, 37], [0.45, 0.6, 43]];
const COMET_END = new THREE.Vector3();
// a fiery palette, for the great meteors no skill called
const FIRE_COMET = { edge: 0xff7a2a, gold: 0xffd24a, core: 0xfff4d0, ember: 0x8a2a08 };
const dimGeometry = new THREE.PlaneGeometry(2, 2);
const ZAP_MATS = new Map(); // lightning beam materials, one per colour, shared by every bolt
// one ray of a starburst: a long thin spike from the centre out along +Y, in the XY plane
const spikeGeometry = new THREE.BufferGeometry();
spikeGeometry.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0, 1, 0], 3));
const flareDiscGeometry = new THREE.CircleGeometry(1, 28);
const additive = (hex, opacity) => new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
const crescentGeometry = new THREE.RingGeometry(0.62, 1, 32, 1, -Math.PI * 0.42, Math.PI * 0.84);
const sheetGeometry = new THREE.BoxGeometry(1, 1, 1);
// Starfall's bubble outline, and the spiral ribbon that winds round the hero (2.5 turns, wide at the feet)
const STAR_BUBBLE_RING = new THREE.RingGeometry(2.56, 2.64, 96), STAR_BUBBLE_GLOW = new THREE.RingGeometry(2.4, 2.85, 96);
const STAR_HELIX = new THREE.CatmullRomCurve3(Array.from({ length: 61 }, (_, i) => {
  const h = i / 60, a = h * Math.PI * 5, r = 1.35 - h * 0.65;
  return new THREE.Vector3(Math.cos(a) * r, h * 3, Math.sin(a) * r);
}));
const STAR_SPIRAL = new THREE.TubeGeometry(STAR_HELIX, 160, 0.045, 6), STAR_SPIRAL_GLOW = new THREE.TubeGeometry(STAR_HELIX, 160, 0.15, 6);
// the chunk of ground Starfall tears up: a voxel island, a pale crust on top and gold-brown earth tapering
// beneath, ragged at the rim. Built once from a fixed seed, so every cast lifts the same rock.
const STAR_ISLAND = (() => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const sz = 0.25, pos = [], nor = [], col = [], c = new THREE.Color();
  const tops = [0xfff8ea, 0xf1e8d6, 0xfffdf6], earth = [0x8a6a2a, 0xa9843a, 0x6b5020, 0xc49a45, 0x5a4019];
  for (let layer = 0; layer < 6; layer++) {
    const rad = 9 - layer * 1.5;
    for (let x = -11; x <= 11; x++) for (let z = -11; z <= 11; z++) {
      if (Math.hypot(x, z) > rad - rnd() * 1.6) continue;
      const b = new THREE.BoxGeometry(sz, sz, sz).toNonIndexed();
      b.translate(x * sz, -layer * sz - sz / 2, z * sz);
      pos.push(...b.attributes.position.array);
      nor.push(...b.attributes.normal.array);
      c.setHex(layer === 0 ? tops[Math.floor(rnd() * 3)] : earth[Math.floor(rnd() * 5)]);
      for (let v = 0; v < b.attributes.position.count; v++) col.push(c.r, c.g, c.b);
      b.dispose();
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
})();
// Starfall's star, as voxel art: a fat five-point star fifteen voxels across, up to seven deep at the heart and
// one at the tips, white-hot inside and shading out through pale gold and gold to an amber rim. Only the
// faces that show are built, and the colours and shading ride on vertex colours, so a star is one mesh
// and one draw, and it glows the same by day and by night.
const STAR_SHADES = [[0.2, 0xfffdf2], [0.42, 0xfff1a0], [0.7, 0xffd23a], [Infinity, 0xffa620]];
// the light baked onto each face of the star (it glows by itself, so the sun and night do not shade it)
const STAR_FACE_LIGHT = [0.82, 0.82, 0.92, 0.7, 1, 1];
const starVoxelGeometry = (() => {
  const N = 7, R = 8, CY = -0.6, s = 0.08, cells = new Map(), key = (x, y, z) => `${x},${y},${z}`;
  const poly = Array.from({ length: 10 }, (_, i) => {
    const a = Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? R * 0.47 : R;
    return [Math.cos(a) * rr, CY + Math.sin(a) * rr];
  });
  const inside = (px, py) => {
    let c = false;
    for (let i = 0, j = 9; i < 10; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  };
  for (let x = -N; x <= N; x++) for (let y = -N; y <= N; y++) {
    if (!inside(x, y)) continue;
    const d = Math.hypot(x, y - CY) / R, depth = Math.max(0, Math.round((1 - d) * 3.4));
    for (let z = -depth; z <= depth; z++) cells.set(key(x, y, z), { x, y, z, d });
  }
  // each face: its normal, then two axes across it with u x v = n, so the quad winds outward
  const FACES = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]],
    [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]];
  const pos = [], nor = [], col = [], c = new THREE.Color(), rim = new THREE.Color(0xe07210);
  for (const { x, y, z, d } of cells.values()) {
    const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([ox, oy]) => !cells.has(key(x + ox, y + oy, 0)));
    c.setHex(STAR_SHADES.find(([lim]) => d < lim)[1]);
    if (edge && d > 0.3) c.lerp(rim, 0.6);
    FACES.forEach(([n, u, v], face) => {
      if (cells.has(key(x + n[0], y + n[1], z + n[2]))) return;
      const lit = STAR_FACE_LIGHT[face];
      const corner = (a, b) => [0, 1, 2].map((i) => ([x, y, z][i] + 0.5 * n[i] + a * 0.5 * u[i] + b * 0.5 * v[i]) * s);
      const q = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
      for (const i of [0, 1, 2, 0, 2, 3]) {
        pos.push(...q[i]);
        nor.push(...n);
        col.push(c.r * lit, c.g * lit, c.b * lit);
      }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
})();
// where a star comes out of the sky, over the point it lands on
const STAR_DROP = new THREE.Vector3(5, 26, 2), STAR_BACK = STAR_DROP.clone().normalize();
const easeOutBack = (t) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;

export class SkillFx {
  constructor(scene, game) {
    this.scene = scene;
    this.game = game;
    this.sparks = new Sparks(scene, 520);
    this.fx = []; // passing effects: { age, life, update(age, dt), dispose() }
    this.maxFx = FX_MAX; // passing effects alive at once: past this the oldest ends early (see setEffects)
    this.rings = []; // spreading rings: { mesh, life, span, size }
    this.bolts = new Map(); // skill shot -> its mesh
    this.marks = new Map(); // zone -> its ring on the ground (and a falling meteor)
    this.quakeMarks = new Map(); // a great creature's slam or roar to come -> { ring, fill } on the ground
    this.kept = {}; // what a skill keeps showing while it lasts (see keepOne)
    this.sights = new Map(); // creature -> the sight over it while Hunter's mark holds
    this.weak = new Map(); // creature -> its weak point while Expose weakness holds
    this.wardPulse = 0; // how brightly the ward flares after soaking a blow (1: just struck)
    this.reduceFlash = false; // the player's reduce-flashing setting: a sword art's finale stays dimmer and calmer
    this.zaps = []; // jagged lightning bolts (see zap): { parts, life }
    this.puffs = []; // soft sprites: smoke, glows, rings of dust (see sprite)
    this.maxPuffs = SPRITE_MAX;
    for (const name of SPRITE_NAMES) fxTexture(name); // loaded now, ready by the first cast
    this.aura = new THREE.Mesh(ringGeometry, glow(0xffffff, 0.6));
    this.aura.visible = false;
    this.aura.renderOrder = 5;
    scene.add(this.aura);
    this.auraWard = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), glow(0x7fb8ff, 0.16));
    this.auraWard.visible = false;
    scene.add(this.auraWard);
    game.on((type, data) => this.event(type, data));
  }

  y(x, z) { return this.game.topAt ? this.game.topAt(x, z) : this.game.ground(x, z); }

  ring(x, z, r, hex, life = 0.45, y = null) {
    const mesh = new THREE.Mesh(ringGeometry, glow(hex));
    mesh.position.set(x, (y ?? this.y(x, z)) + 0.12, z);
    mesh.renderOrder = 5;
    this.scene.add(mesh);
    this.rings.push({ mesh, life, span: life, size: Math.max(0.6, r) });
  }

  // ---- passing effects ----
  mesh(geometry, material) {
    const m = new THREE.Mesh(geometry, material);
    m.renderOrder = 5;
    this.scene.add(m);
    return m;
  }

  drop(meshes, materials) {
    for (const m of meshes) this.scene.remove(m);
    for (const mat of materials) mat.dispose();
  }

  // share: how much of the full show is drawn, from the quality level (1 all of it). A crowded fight
  // on a weak device keeps fewer passing effects and fewer sparks (each spark is a draw of its own).
  setEffects(share) {
    this.maxFx = Math.max(8, Math.round(FX_MAX * share));
    this.sparks.limit = Math.max(60, Math.round(this.sparks.items.length * share));
    this.maxPuffs = Math.max(24, Math.round(SPRITE_MAX * share));
  }

  // An effect that lasts `life` seconds: update(age, dt) each frame, then dispose().
  play(life, update, dispose = () => {}) {
    while (this.fx.length >= this.maxFx) this.fx.shift().dispose(); // the oldest ends early
    const entry = { age: 0, life, update, dispose };
    this.fx.push(entry);
    return entry;
  }

  // Earthsplitter: a jagged crack runs out from the caster's feet along the line, glowing in its depths,
  // rock heaves up in shards along both lips, dust is thrown up and the ground shakes. It closes again.
  fissure(d) {
    const s = this.sparks, sx = -d.dz, sz = d.dx, segs = Math.max(5, Math.round(d.length / 0.6)), pts = [];
    let off = 0;
    for (let i = 0; i <= segs; i++) {
      off = Math.max(-0.45, Math.min(0.45, off + (Math.random() - 0.5) * 0.6));
      const along = (i / segs) * d.length, sway = i ? off * d.width * 0.45 : 0;
      const x = d.x + d.dx * along + sx * sway, z = d.z + d.dz * along + sz * sway;
      pts.push({ along, x, z, y: this.y(x, z) });
    }
    const dark = markOf(0x140c07, 0.95), seam = glow(0xff8a2a, 0.95), stone = stoneOf(0x8a8073);
    const lips = [], shards = [];
    for (let i = 0; i < segs; i++) {
      const a = pts[i], b = pts[i + 1], len = Math.hypot(b.x - a.x, b.z - a.z) + 0.14;
      const crack = this.mesh(flatGeometry, dark), core = this.mesh(flatGeometry, seam);
      for (const m of [crack, core]) {
        m.position.set((a.x + b.x) / 2, Math.max(a.y, b.y) + 0.05, (a.z + b.z) / 2);
        m.rotation.y = Math.atan2(-(b.z - a.z), b.x - a.x);
        m.scale.set(len, 1, 0.001);
      }
      core.position.y += 0.012;
      lips.push({ at: a.along, crack, core, w: (0.75 + Math.random() * 0.55) * Math.min(1.6, d.width / 2) * (i ? 1 : 0.4), t0: -1 });
    }
    for (let k = 1; k < d.length; k += 0.9 + Math.random() * 0.6) {
      const sway = (Math.random() < 0.5 ? -1 : 1) * (0.45 + Math.random() * 0.45) * d.width * 0.5;
      const x = d.x + d.dx * k + sx * sway, z = d.z + d.dz * k + sz * sway, h = 0.6 + Math.random() * 1.2, base = this.y(x, z);
      const m = this.mesh(shardGeometry, stone);
      m.rotation.set((Math.random() - 0.5) * 0.8, Math.random() * Math.PI, (Math.random() - 0.5) * 0.8);
      m.scale.set(0.45 + Math.random() * 0.45, h, 0.45 + Math.random() * 0.45);
      m.position.set(x, base - h, z);
      shards.push({ m, at: k, h, base, t0: -1 });
    }
    const RUN = 0.42; // seconds for the crack to run its full length
    this.play(2.8, (age) => {
      const front = (age / RUN) * d.length;
      for (const l of lips) {
        if (front < l.at) continue;
        if (l.t0 < 0) {
          l.t0 = age;
          s.one('square', l.crack.position.x, l.crack.position.y + 0.2, l.crack.position.z, 0x8a6a4a, { vx: (Math.random() - 0.5) * 3, vy: 3 + Math.random() * 3, vz: (Math.random() - 0.5) * 3, life: 0.7, size: 0.3, gravity: 12, spin: 6 });
          s.one('swirl', l.crack.position.x, l.crack.position.y + 0.3, l.crack.position.z, 0xb8a890, { vy: 1.2, life: 1.2, size: 0.8, spin: 1 });
        }
        const open = Math.min(1, (age - l.t0) / 0.18), shut = age > 2.1 ? Math.max(0, 1 - (age - 2.1) / 0.6) : 1;
        l.crack.scale.z = Math.max(0.001, l.w * open * shut);
        l.core.scale.z = Math.max(0.001, l.w * 0.4 * open * shut);
      }
      for (const sh of shards) {
        if (front < sh.at) continue;
        if (sh.t0 < 0) {
          sh.t0 = age;
          s.burst(sh.m.position.x, sh.base + 0.3, sh.m.position.z, 0x7a6048, 5, 3.4);
        }
        const rise = easeOutBack(Math.min(1, (age - sh.t0) / 0.22)), sink = age > 2.1 ? Math.min(1, (age - 2.1) / 0.6) : 0;
        sh.m.position.y = sh.base - sh.h + sh.h * 0.85 * rise - sh.h * sink;
      }
      seam.opacity = 0.65 + Math.random() * 0.3;
    }, () => this.drop([...lips.flatMap((l) => [l.crack, l.core]), ...shards.map((sh) => sh.m)], [dark, seam, stone]));
    this.game.emit('tremor', { intensity: 0.45, x: d.x, z: d.z, source: 'skill' });
  }

  // Dragon's Breath: a jet of fire roaring out across the cone for a moment, and the ground left scorched.
  breath(d) {
    const s = this.sparks, half = (d.arc * Math.PI) / 360, base = Math.atan2(d.dz, d.dx), fire = d.look !== 'frost';
    const hues = fire ? [0xfff2a0, 0xffc040, 0xff8a1a, 0xff4a10] : [0xffffff, 0xdff6ff, 0x9fe0ff, 0x6ec0ff];
    const scorch = markOf(fire ? 0x1c120c : 0xe6f8ff, 0), marks = [];
    for (let i = 0; i < 7 + Math.round(d.range / 2); i++) {
      const a = base + (Math.random() * 2 - 1) * half * 0.85, r = d.range * (0.3 + Math.random() * 0.65);
      const x = d.x + Math.cos(a) * r, z = d.z + Math.sin(a) * r;
      if (this.game.gen?.tile?.(Math.floor(x), Math.floor(z))?.water) continue; // no burn marks on water
      const m = this.mesh(discGeometry, scorch);
      m.position.set(x, this.y(x, z) + 0.05, z);
      m.scale.setScalar(0.5 + Math.random() * 0.9);
      marks.push(m);
    }
    const BLOW = 0.6, fall = (d.drop ?? 0) > 1 ? d.drop / Math.max(1, d.range) : 0;
    this.play(3.4, (age, dt) => {
      const p = this.game.player, mouth = (p.y ?? this.y(p.x, p.z)) + 1.3;
      if (age < BLOW) {
        for (let i = Math.ceil(dt * 280); i > 0; i--) {
          const a = base + (Math.random() * 2 - 1) * half, v = d.range * (2.1 + Math.random() * 1.3);
          s.one(Math.random() < 0.75 ? 'swirl' : 'square', p.x + Math.cos(base) * 0.6, mouth, p.z + Math.sin(base) * 0.6, hues[(Math.random() * hues.length) | 0],
            { vx: Math.cos(a) * v, vy: (Math.random() - 0.35) * 1.6 - fall * v, vz: Math.sin(a) * v, life: 0.3 + Math.random() * 0.16, size: 0.4 + Math.random() * 0.5, spin: 9 });
        }
        // the body of the fire: soft billows of flame rolling out along the breath (and down, from the air)
        if (fire && Math.random() < dt * 40) {
          const k = Math.random(), a = base + (Math.random() * 2 - 1) * half * 0.7, rr = d.range * k;
          const fx = p.x + Math.cos(a) * rr, fz = p.z + Math.sin(a) * rr, fy = fall ? mouth - (mouth - this.y(fx, fz)) * k : mouth - 0.3 * k;
          this.sprite(k > 0.6 ? 'explosion' : 'flame', fx, fy, fz, { hex: k > 0.6 ? undefined : hues[(Math.random() * 3) | 0], size: 1.2 + d.range * 0.18 * k, grow: 1.5, life: 0.35, opacity: 0.85, fade: 0.5, order: 8 });
        }
      }
      scorch.opacity = Math.min(0.6, age * 2) * (age > 2.4 ? Math.max(0, 1 - (age - 2.4)) : 1);
      if (fire && age > 0.3 && age < 2.4 && Math.random() < dt * 14) {
        const m = marks[(Math.random() * marks.length) | 0];
        s.one('swirl', m.position.x, m.position.y + 0.2, m.position.z, 0x5a4a44, { vy: 1.1, life: 1.1, size: 0.6, spin: 1 });
      }
    }, () => this.drop(marks, [scorch]));
  }

  // A meteor lands: a flash, shockwaves, rock flung out, fire, a smoking crater, and for a big one the
  // ground shakes. r: how far the blast reaches.
  // L: a skill's colours (meteorArt), or none for the plain fire of a rod's meteor
  impact(x, z, r, L = null) {
    const s = this.sparks, y = this.y(x, z), big = r >= 5;
    if (!this.blocksView(x, z)) {
      const h = y + Math.min(4, r * 0.45), size = Math.min(10, 2 + r * 0.9);
      if (L) {
        // the fire sheet keeps its own orange, so a skill's own colours burst as a tinted puff round a hot core
        this.sprite('puff', x, h, z, { hex: L.edge, size: size * 1.1, grow: 1.5, life: big ? 0.9 : 0.6, opacity: 1, fade: 0.6, order: 8 });
        this.sprite('glow', x, h, z, { hex: L.core, size: size * 0.8, grow: 1.6, life: 0.45, opacity: 0.9, add: true, order: 9 });
      } else this.sprite('explosion', x, h, z, { size, grow: 1.4, life: big ? 0.8 : 0.6, opacity: 1, fade: 0.5, order: 8 });
      for (let i = 0; i < (big ? 3 : 1); i++) this.sprite('darksmoke', x + (Math.random() - 0.5) * r * 0.5, y + 1 + i, z + (Math.random() - 0.5) * r * 0.5, { hex: L ? L.smoke : 0x8a7a70, size: 2 + r * 0.4, grow: 1.8, life: 1.8, opacity: 0.8, rise: 1.2, delay: 0.25 + i * 0.1, order: 7 });
    }
    this.ring(x, z, r, L ? L.edge : 0xff7a2a, 0.45);
    this.ring(x, z, r * 1.35, L ? L.dark : 0x5a4636, 0.7);
    if (big) this.ring(x, z, r * 1.8, L ? L.gold : 0xffd24a, 0.9);
    s.burst(x, y + 0.6, z, L ? L.accent : 0xffa040, Math.min(30, 10 + r * 3), 3 + r);
    for (let i = 0; i < (big ? 12 : 5); i++) s.one('swirl', x + (Math.random() - 0.5) * r, y + 0.4, z + (Math.random() - 0.5) * r, L ? L.smoke : 0x5a4a44, { vy: 1.5 + Math.random() * 2.5, life: 1.6, size: 0.9 + Math.random() * 0.8, spin: 1 });
    const flash = glow(L ? L.gold : 0xffd28a, 0.9), crater = markOf(0x1a110b, 0.75), stone = stoneOf(L ? L.rock : 0x4a3a2e, L ? L.dark : 0x3a1004);
    const light = this.mesh(discGeometry, flash), pit = this.mesh(discGeometry, crater);
    light.position.set(x, y + 0.15, z);
    pit.position.set(x, y + 0.05, z);
    pit.scale.setScalar(r * 0.55);
    const chunks = Array.from({ length: big ? 14 : 6 }, () => {
      const m = this.mesh(cubeGeometry, stone), a = Math.random() * Math.PI * 2, f = (2 + Math.random() * 4) * (big ? 1.4 : 1);
      m.scale.setScalar(0.18 + Math.random() * (big ? 0.4 : 0.22));
      m.position.set(x, y + 0.4, z);
      return { m, vx: Math.cos(a) * f, vy: 4 + Math.random() * (big ? 7 : 4), vz: Math.sin(a) * f, spin: (Math.random() - 0.5) * 12 };
    });
    this.play(big ? 4 : 2.4, (age, dt) => {
      light.scale.setScalar(r * (0.6 + age * 3));
      flash.opacity = Math.max(0, 0.9 - age * 3);
      crater.opacity = 0.75 * Math.min(1, Math.max(0, (big ? 4 : 2.4) - age));
      for (const c of chunks) {
        if (c.m.position.y < y - 0.6) continue;
        c.vy -= 16 * dt;
        c.m.position.x += c.vx * dt;
        c.m.position.y += c.vy * dt;
        c.m.position.z += c.vz * dt;
        c.m.rotation.x += c.spin * dt;
        c.m.rotation.z += c.spin * dt;
        if (c.m.position.y < y + 0.1 && c.vy < 0) c.vy = c.vx = c.vz = c.spin = 0; // it comes to rest
      }
      if (age > 1.6) stone.opacity = Math.max(0, 1 - (age - 1.6) / 0.8);
      if (age < 2 && Math.random() < dt * (big ? 10 : 4)) s.one('swirl', x + (Math.random() - 0.5) * r * 0.6, y + 0.3, z + (Math.random() - 0.5) * r * 0.6, 0x4a403a, { vy: 1.4, life: 1.4, size: 0.7, spin: 1 });
    }, () => this.drop([light, pit, ...chunks.map((c) => c.m)], [flash, crater, stone]));
    if (big) this.game.emit('tremor', { intensity: Math.min(1, r / 8), x, z, source: 'skill' });
  }

  // A gust of the blizzard: snow and ice thrown up here and there, no ring.
  frostPuff(x, z, r) {
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2, d = Math.random() * r, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      this.sparks.one(i % 2 ? 'swirl' : 'square', px, this.y(px, pz) + 0.4, pz, i % 3 ? 0xffffff : 0xbfe8ff, { vx: 2.5, vy: 1.2, life: 0.7, size: 0.35, spin: 4 });
    }
  }

  // The Decree of ending: a golden circle of runes spreads from the caster to its full reach, and a pillar
  // of light comes down on every creature it strikes.
  decree(d) {
    const gold = glow(0xffe08a, 0.9), beam = glow(0xfff2c8, 0.55), py = this.y(d.x, d.z);
    const rim = this.mesh(ringGeometry, gold), inner = this.mesh(ringGeometry, gold);
    const spokes = Array.from({ length: 12 }, (_, i) => {
      const m = this.mesh(flatGeometry, gold);
      m.userData.a = (i / 12) * Math.PI * 2;
      return m;
    });
    for (const m of [rim, inner]) m.position.set(d.x, py + 0.15, d.z);
    const pillars = d.at.slice(0, 30).map((b) => {
      const m = this.mesh(pillarGeometry, beam);
      m.position.set(b.x, (b.y ?? this.y(b.x, b.z)) - 0.2, b.z);
      m.scale.set(0.9, 40, 0.9);
      this.sparks.burst(b.x, (b.y ?? 0) + 1, b.z, 0xffe08a, 10, 4);
      return m;
    });
    this.play(1.8, (age) => {
      const k = Math.min(1, age / 0.55), r = d.r * (0.2 + 0.8 * (1 - (1 - k) ** 3)), fade = age > 1.1 ? Math.max(0, 1 - (age - 1.1) / 0.7) : 1;
      rim.scale.setScalar(r);
      inner.scale.setScalar(r * 0.62);
      inner.rotation.y = -age * 0.8;
      spokes.forEach((m) => {
        const a = m.userData.a + age * 0.5;
        m.position.set(d.x + Math.cos(a) * r * 0.81, py + 0.15, d.z + Math.sin(a) * r * 0.81);
        m.rotation.y = -a;
        m.scale.set(r * 0.36, 1, 0.12);
      });
      gold.opacity = 0.9 * fade;
      beam.opacity = 0.6 * Math.max(0, 1 - age / 1.2);
      for (const m of pillars) m.scale.x = m.scale.z = 0.9 + age * 0.6;
    }, () => this.drop([rim, inner, ...spokes, ...pillars], [gold, beam]));
  }

  // The world stands still (and Stillness): a pale dome spreads over everything in reach, a clock face
  // turns on the ground, and over every creature held, a slow mote hangs.
  stillness(d) {
    const tint = glow(0xd8d0ff, 0.16), edge = glow(0xd8d0ff, 0.8), py = this.y(d.x, d.z);
    tint.side = THREE.DoubleSide;
    const dome = this.mesh(domeGeometry, tint), face = this.mesh(ringGeometry, edge);
    dome.position.set(d.x, py, d.z);
    face.position.set(d.x, py + 0.12, d.z);
    const ticks = Array.from({ length: 12 }, (_, i) => {
      const m = this.mesh(flatGeometry, edge);
      m.userData.a = (i / 12) * Math.PI * 2;
      return m;
    });
    const held = d.at.slice(0, 40);
    this.play(2.6, (age, dt) => {
      const k = Math.min(1, age / 0.7), r = d.r * (1 - (1 - k) ** 3), fade = age > 1.8 ? Math.max(0, 1 - (age - 1.8) / 0.8) : 1;
      dome.scale.set(r, r * 0.45, r);
      face.scale.setScalar(Math.max(0.5, r * 0.25));
      tint.opacity = 0.16 * fade;
      edge.opacity = 0.8 * fade;
      ticks.forEach((m) => {
        const a = m.userData.a;
        m.position.set(d.x + Math.cos(a) * r * 0.22, py + 0.12, d.z + Math.sin(a) * r * 0.22);
        m.rotation.y = -a;
        m.scale.set(Math.max(0.3, r * 0.05), 1, 0.12);
      });
      for (const b of held) if (Math.random() < dt * 3) this.sparks.one('swirl', b.x, (b.y ?? 0) + (b.h ?? 1) + 0.6, b.z, 0xd8d0ff, { vy: 0.15, life: 1.4, size: 0.45, spin: 0.5 });
    }, () => this.drop([dome, face, ...ticks], [tint, edge]));
  }

  // Sovereign form (and Avatar, in gold): a column of light comes down on the caster and lifts away again.
  ascend(L = ARTS.ex_form) {
    const p = this.game.player, y = p.y ?? this.y(p.x, p.z), beam = glow(L.edge, 0.7);
    const column = this.mesh(pillarGeometry, beam);
    column.position.set(p.x, y - 0.2, p.z);
    column.scale.set(1.4, 30, 1.4);
    this.ring(p.x, p.z, 5, L.edge, 0.6, y);
    this.ring(p.x, p.z, 8, L.accent, 0.8, y);
    this.sparks.rise(p.x, y + 0.2, p.z, L.accent, 26, 1.4, 4);
    this.play(1.2, (age) => {
      column.position.set(this.game.player.x, y - 0.2, this.game.player.z);
      column.scale.x = column.scale.z = 1.4 * (1 - age / 1.2) + 0.1;
      beam.opacity = 0.7 * (1 - age / 1.2);
    }, () => this.drop([column], [beam]));
  }

  // What a zone shows while it lasts: always a ring on the ground; for a great meteor, the burning rock,
  // its glow, a ring closing on where it lands and its shadow; for Meteor Call, a vortex overhead and
  // the meteors falling out of it; for a blizzard, its cloud and the frost beneath.
  markZone(zone, hex) {
    const m = { ring: this.mesh(ringGeometry, glow(hex, 0.5)), meshes: [], materials: [] };
    m.meshes.push(m.ring);
    m.materials.push(m.ring.material);
    const keep = (mesh) => (m.meshes.push(mesh), m.materials.push(mesh.material), mesh);
    if (zone.look === 'meteor') {
      // the rock is as big as the blast it makes: a rod's is small, Meteor Fall's is colossal
      const L = zone.art ? meteorArt(zone.art) : null; // a skill's meteor wears the skill's colours
      m.rock = keep(this.mesh(rockGeometry, L ? stoneOf(L.rock, L.ember) : stoneOf(0x4a3428, 0x8a2a08)));
      m.rock.scale.setScalar(zone.cast ? Math.max(1.9, zone.r / 1.7) : Math.max(0.6, zone.r / 3.2));
      // a comet's tail behind it the whole way down: in the skill's colours when a cast called it, in fire if not
      m.cometL = zone.cast ? (L ?? ARTS.meteor_cast) : (L ?? FIRE_COMET);
      m.cometMats = this.cometMats(m.cometL);
      m.comet = this.cometParts(m.cometMats, false);
      m.meshes.push(...m.comet);
      m.materials.push(...m.cometMats.list);
      m.halo = keep(this.mesh(puffGeometry, glow(L ? L.edge : 0xff7a2a, L ? 0.2 : 0.35)));
      m.countdown = keep(this.mesh(ringGeometry, glow(L ? L.gold : 0xffd24a, 0.85)));
      m.shadow = keep(this.mesh(discGeometry, markOf(0x140c07, 0)));
      m.wait = zone.wait;
    } else if (zone.look === 'meteor_call') {
      // like Starfall, smaller and in fire: each meteor streaks down with a burning tail
      m.falling = new Map();
      m.stone = stoneOf(ARTS.meteor_call.rock, ARTS.meteor_call.ember);
      m.cometMats = this.cometMats(ARTS.meteor_call);
      m.materials.push(m.stone, ...m.cometMats.list);
    } else if (zone.shower) {
      // Starfall's shower: gold voxel stars streak down out of a turning sigil in the sky over the circle,
      // the ones that strike and as many again that only light the ground
      const L = ARTS.stars;
      m.falling = new Map();
      m.extra = [];
      m.starGold = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true });
      m.starHalo = glow(L.edge, 0.28);
      m.cometMats = this.cometMats({ edge: L.edge, gold: L.gold, ember: 0xff7a1a });
      m.materials.push(m.starGold, m.starHalo, ...m.cometMats.list);
      // the runic circles: one turning in the sky the stars pour out of, and a great one on the ground
      // under the whole shower, its inner ring of runes turning the other way
      m.sigil = this.runeCircle({ edge: L.edge, accent: L.gold });
      m.seal = this.runeCircle({ edge: L.edge, accent: L.gold });
      m.sealIn = this.runeCircle({ edge: L.gold, accent: L.accent });
      for (const c of [m.sigil, m.seal, m.sealIn]) {
        this.scene.add(c.group);
        m.meshes.push(c.group);
        m.materials.push(...c.mats);
      }
    } else if (zone.look === 'blackhole') {
      // Pic 2 Gargantua-style Black Hole: pitch-black event horizon, luminous cream-white photon ring,
      // wide tilted golden-amber & cream equatorial accretion disk, crimson-magenta outer nebula flare,
      // vertical Einstein gravitational-lensing arches (upper & lower halo), and orbiting voxel debris!
      const fullR = zone.maxR ?? zone.r;
      const coreR = Math.max(0.95, fullR * 0.28);
      m.bhGroup = new THREE.Group();
      this.scene.add(m.bhGroup);
      m.meshes.push(m.bhGroup);
      const addPart = (geo, mat) => {
        const mesh = new THREE.Mesh(geo, mat);
        mesh.renderOrder = 7;
        m.bhGroup.add(mesh);
        m.materials.push(mat);
        return mesh;
      };
      m.bhCore = addPart(puffGeometry, new THREE.MeshBasicMaterial({ color: 0x090414, fog: false }));
      m.bhCore.scale.setScalar(coreR);
      // Horizontal blazing accretion disk (cream-white core -> bright gold -> magenta-crimson outer flare)
      m.bhDiskCream = addPart(wideRingGeometry, glow(0xfff7dc, 0.95));
      m.bhDiskCream.scale.set(coreR * 2.55, 1, coreR * 1.45);
      m.bhDiskGold = addPart(wideRingGeometry, glow(0xffc94a, 0.88));
      m.bhDiskGold.scale.set(coreR * 3.1, 1, coreR * 1.75);
      m.bhDiskCrimson = addPart(outerRingGeometry, glow(0xd93870, 0.78));
      m.bhDiskCrimson.scale.set(coreR * 3.5, 1, coreR * 2.05);
      // Twin crossed vertical gravitational-lensing Einstein arches wrapping above & below the black sphere
      m.bhLensA = addPart(verticalRingGeometry, glow(0xfff3c8, 0.92));
      m.bhLensA.scale.setScalar(coreR * 1.38);
      m.bhLensB = addPart(verticalRingGeometry, glow(0xd93870, 0.72));
      m.bhLensB.scale.setScalar(coreR * 1.62);
      m.bhLensC = addPart(verticalRingGeometry, glow(0xffc94a, 0.8));
      m.bhLensC.rotation.y = Math.PI / 2;
      m.bhLensC.scale.setScalar(coreR * 1.45);
      // Orbiting voxel dust chunks circling the outer accretion halo
      m.bhDebris = new THREE.Group();
      m.bhGroup.add(m.bhDebris);
      const debrisMatA = glow(0xfff4cc, 0.9), debrisMatB = glow(0xd93870, 0.85), debrisMatC = glow(0xffb84d, 0.88);
      m.materials.push(debrisMatA, debrisMatB, debrisMatC);
      const mats = [debrisMatA, debrisMatB, debrisMatC];
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const rad = coreR * (1.7 + (i % 3) * 0.48);
        const bit = new THREE.Mesh(cubeGeometry, mats[i % 3]);
        bit.position.set(Math.cos(a) * rad, ((i % 5) - 2) * 0.16, Math.sin(a) * rad);
        bit.scale.setScalar(0.12 + (i % 3) * 0.06);
        bit.renderOrder = 7;
        m.bhDebris.add(bit);
      }
      m.bhShadow = keep(this.mesh(discGeometry, markOf(0x090414, 0.72)));
      m.bhShadow.scale.setScalar(zone.r * 0.85);
    } else if (zone.look === 'blizzard') {
      const cloudStuff = stoneOf(0xdfe6ee);
      cloudStuff.opacity = 0.88;
      m.cloud = new THREE.Group();
      for (let i = 0; i < 9; i++) {
        const puff = new THREE.Mesh(puffGeometry, cloudStuff), a = (i / 9) * Math.PI * 2, r = i ? 2.6 + Math.random() * 1.6 : 0;
        puff.position.set(Math.cos(a) * r, (Math.random() - 0.5) * 0.8, Math.sin(a) * r);
        puff.scale.set(2 + Math.random(), 1 + Math.random() * 0.5, 2 + Math.random());
        m.cloud.add(puff);
      }
      this.scene.add(m.cloud);
      m.meshes.push(m.cloud);
      m.materials.push(cloudStuff);
      m.frost = keep(this.mesh(discGeometry, glow(0xe6f8ff, 0.22)));
    } else if (zone.look === 'thunder') {
      this.attachThunderCloud(m, zone);
    } else if (zone.look === 'arrows') {
      // Hail of arrows: real arrows seen falling slantwise into the circle and sticking in the ground,
      // more of them the wider the circle
      const mats = this.arrowMats(null);
      m.materials.push(...Object.values(mats));
      m.arrows = Array.from({ length: Math.round(10 + zone.r * 4) }, () => {
        const mesh = this.arrowModel(mats);
        mesh.scale.setScalar(1.6);
        mesh.quaternion.setFromUnitVectors(FWD, ARROW_DIR);
        mesh.visible = false;
        this.scene.add(mesh);
        m.meshes.push(mesh);
        return { mesh, t: 0, end: -1, landed: false, from: new THREE.Vector3(), to: new THREE.Vector3() };
      });
    } else if (zone.look === 'rift') {
      this.buildRift(m);
    } else if (zone.look === 'crush') {
      // Gravity Crush, before it lands: a dark well under the circle and rings drawn in toward its middle
      m.well = keep(this.mesh(discGeometry, markOf(ARTS.crush.dark, 0)));
      m.pulls = [0, 1, 2].map(() => keep(this.mesh(ringGeometry, glow(ARTS.crush.edge, 0.7))));
    } else if (zone.look === 'sss_judgment') {
      // Celestial judgment: a crimson circle of runes on the ground, and a gold ring in the sky over it
      m.rune = this.runeCircle(ARTS.sss_judgment);
      this.scene.add(m.rune.group);
      m.meshes.push(m.rune.group);
      m.materials.push(...m.rune.mats);
      m.halo = keep(this.mesh(ringGeometry, glow(ARTS.sss_judgment.accent, 0.5)));
    }
    this.marks.set(zone, m);
    return m;
  }

  /**
   * Attaches a dark crackling thunderhead cloud, internal lightning core, ground shadow, and
   * static charge ring to a `'thunder'` zone marker (`storm_staff`, `thunder_call`, `quest_tempest_barrage`).
   *
   * How: Builds a `THREE.Group` of dark storm-slate puffs paired with glowing electric-cyan core
   * nodes, registers meshes/materials onto `m` for automatic disposal, and adds a ground static ring.
   * Why: Gives Stormcaller staff strikes and storm skills an unmistakable swirling storm cloud
   * overhead rather than just flat ground sparkles.
   * Benefits: Clean WebGL resource tracking through `m.meshes`/`m.materials` and zero leak on cleanup.
   *
   * @param {Object} m - Zone marker bucket from `markZone`.
   * @param {Object} zone - Live zone state from `game.actives.zones`.
   * @returns {void}
   */
  attachThunderCloud(m, zone) {
    const darkCloud = stoneOf(0x273144);
    darkCloud.opacity = 0.92;
    const coreMat = glow(0x7be4ff, 0.7);
    m.stormCloud = new THREE.Group();
    for (let i = 0; i < 10; i++) {
      const puff = new THREE.Mesh(puffGeometry, darkCloud);
      const a = (i / 10) * Math.PI * 2;
      const rad = i ? 2.2 + (i % 3) * 0.95 : 0;
      puff.position.set(Math.cos(a) * rad, ((i % 3) - 1) * 0.45, Math.sin(a) * rad);
      puff.scale.set(2.1 + (i % 2) * 0.8, 1.05 + (i % 3) * 0.25, 2.1 + (i % 2) * 0.8);
      m.stormCloud.add(puff);
    }
    for (let i = 0; i < 3; i++) {
      const spark = new THREE.Mesh(puffGeometry, coreMat);
      const a = (i / 3) * Math.PI * 2;
      spark.position.set(Math.cos(a) * 1.1, -0.35, Math.sin(a) * 1.1);
      spark.scale.set(0.9, 0.55, 0.9);
      m.stormCloud.add(spark);
    }
    this.scene.add(m.stormCloud);
    m.meshes.push(m.stormCloud);
    m.materials.push(darkCloud, coreMat);
    m.stormCoreMat = coreMat;
    const keepPart = (geo, mat) => {
      const mesh = this.mesh(geo, mat);
      m.meshes.push(mesh);
      m.materials.push(mesh.material);
      return mesh;
    };
    m.stormShadow = keepPart(discGeometry, markOf(0x0c1324, 0.36));
    m.stormGlow = keepPart(ringGeometry, glow(0xbfe4ff, 0.65));
  }

  /**
   * Builds a weapon-archetype 3D projectile group for a magic shot so every rod and staff matches
   * its weapon description instead of rendering as a generic small sphere.
   *
   * How: Constructs a `THREE.Group` + tracked material list (`{ group, materials, spinParts }`)
   * tailored to `shot.look`: spinning seismic boulders (`quake`), crystalline ice spears (`frost`),
   * crackling electric lances (`lightning`), obsidian-violet rift spears (`void`), spectral sonic
   * shriek crescents (`wail`), emerald gale-thorn lances (`nature`), 4-point celestial star-lances
   * (`stars`), blazing sun orbs (`solar`), miniature Pic-2 Singularity orbs (`blackhole`), radiant
   * golden titan-javelins (`giantbane`), imperial rune spears (`decree`), and cosmic nebula lances.
   * Why: Previously every magic weapon reused a single 0.28-radius `ballGeometry`, making all rods
   * and staves look like identical small fireballs regardless of their lore or mechanics.
   * Benefits:
   * - Every staff and rod looks true to its weapon description in flight.
   * - Clean material tracking guarantees zero WebGL resource leaks on projectile removal.
   *
   * @param {Object} shot - Live shot record from `game.actives.shots`.
   * @param {number} hex - Primary color hex for the shot.
   * @returns {{ group: THREE.Group, materials: THREE.Material[], spinParts: THREE.Object3D[] }}
   */
  buildShotFx(shot, hex) {
    const group = new THREE.Group();
    const materials = [];
    const spinParts = [];
    const add = (geo, mat, { pos, rot, scale, spin } = {}) => {
      const m = new THREE.Mesh(geo, mat);
      m.renderOrder = 6;
      if (pos) m.position.set(...pos);
      if (rot) m.rotation.set(...rot);
      if (scale) Array.isArray(scale) ? m.scale.set(...scale) : m.scale.setScalar(scale);
      group.add(m);
      materials.push(mat);
      if (spin) spinParts.push(m);
      return m;
    };
    const look = shot.look;
    if (look === 'arrow') {
      add(dartGeometry, glow(hex, 0.95));
      if (shot.id === 'piercing_shot') {
        // a shot that goes through everything: a longer shaft of light round a white-hot core (and a wake of rings: see update)
        add(dartGeometry, additive(0xffffff, 0.9), { scale: [0.6, 0.6, 1.5] });
        add(lanceGeometry, glow(hex, 0.45), { pos: [0, 0, 0.2], scale: [1.4, 1.4, 1.6] });
      }
    } else if (look === 'blackhole') {
      // Miniature Pic-2 Singularity orb streaking toward the target before blooming into a full Black Hole
      add(puffGeometry, new THREE.MeshBasicMaterial({ color: 0x090414, fog: false }), { scale: 0.42 });
      add(wideRingGeometry, glow(0xfff6d6, 0.95), { rot: [0.22, 0, 0.15], scale: [1.15, 1, 0.7], spin: true });
      add(outerRingGeometry, glow(0xd93870, 0.85), { rot: [0.22, 0, 0.15], scale: [1.45, 1, 0.9], spin: true });
      add(verticalRingGeometry, glow(0xffc94a, 0.88), { scale: 0.62 });
    } else if (look === 'quake') {
      // Spinning seismic volcanic boulder with glowing molten cracks
      add(rockGeometry, stoneOf(0x5c4a3c, 0x7a2a0a), { scale: 0.52, spin: true });
      add(ringGeometry, glow(0xff9a3a, 0.7), { rot: [Math.PI / 2, 0, 0], scale: 0.72, spin: true });
    } else if (look === 'frost') {
      // Sharp crystalline glacial ice spear + orbiting frost diamond halo
      add(crystalGeometry, glow(0xd8f6ff, 0.95), { scale: [0.95, 0.95, 1.05] });
      add(crystalGeometry, glow(0x5cd6ff, 0.55), { scale: [1.35, 1.35, 0.85], spin: true });
      add(ringGeometry, glow(0xffffff, 0.8), { rot: [Math.PI / 2, 0, 0], scale: 0.48, spin: true });
    } else if (look === 'lightning') {
      // Crackling high-voltage thunder spear + crossed plasma arcs
      add(lanceGeometry, glow(0xffffff, 0.98), { scale: [0.85, 0.85, 1.35] });
      add(lanceGeometry, glow(0x6ecbff, 0.65), { scale: [1.5, 1.5, 1.1] });
      add(ringGeometry, glow(0xbfe4ff, 0.9), { rot: [Math.PI / 2, 0.4, 0], scale: 0.56, spin: true });
      add(ringGeometry, glow(0x52e3ff, 0.8), { rot: [Math.PI / 2, -0.4, 0], scale: 0.72, spin: true });
    } else if (look === 'wail') {
      // Concentric ghostly spectral shriek crescents surging forward
      add(sonicArcGeometry, glow(0x6ee7ff, 0.92), { pos: [0, 0, 0.45], scale: 0.9 });
      add(sonicArcGeometry, glow(0xb37aff, 0.75), { pos: [0, 0, 0.0], scale: 1.25 });
      add(sonicArcGeometry, glow(0xd8f6ff, 0.52), { pos: [0, 0, -0.45], scale: 1.55 });
    } else if (look === 'void') {
      // Obsidian-core dimensional void lance wrapped in neon-violet rift blades
      add(crystalGeometry, new THREE.MeshBasicMaterial({ color: 0x10051f, fog: false }), { scale: [0.8, 0.8, 1.3] });
      add(lanceGeometry, glow(0xa855f7, 0.78), { scale: [1.3, 1.3, 1.25] });
      add(ringGeometry, glow(0xd946ef, 0.88), { rot: [Math.PI / 2, 0, 0], scale: 0.62, spin: true });
    } else if (look === 'nature') {
      // Whirling emerald gale-thorn spear + spiraling wind-ribbon rings
      add(lanceGeometry, glow(0x4ade80, 0.95), { scale: [1.05, 1.05, 1.25] });
      add(ringGeometry, glow(0xa3e635, 0.85), { pos: [0, 0, -0.15], rot: [Math.PI / 2, 0.35, 0], scale: 0.65, spin: true });
      add(ringGeometry, glow(0x22c55e, 0.7), { pos: [0, 0, -0.45], rot: [Math.PI / 2, -0.35, 0], scale: 0.85, spin: true });
    } else if (look === 'giantbane') {
      // Massive radiant golden-white titan-slayer javelin with sacred halo rings
      add(lanceGeometry, glow(0xfff8d6, 0.98), { scale: [1.2, 1.2, 1.8] });
      add(lanceGeometry, glow(0xffc24a, 0.58), { scale: [1.9, 1.9, 1.45] });
      add(ringGeometry, glow(0xffd24a, 0.92), { pos: [0, 0, -0.2], rot: [Math.PI / 2, 0, 0], scale: 0.75, spin: true });
      add(ringGeometry, glow(0xffffff, 0.75), { pos: [0, 0, -0.7], rot: [Math.PI / 2, 0, 0], scale: 0.55, spin: true });
    } else if (look === 'stars') {
      // Brilliant 4-pointed golden celestial star-lance
      add(puffGeometry, glow(0xffffff, 0.98), { scale: 0.32 });
      add(starBladeGeometry, glow(0xfff2a8, 0.92), { scale: [1.25, 1.25, 1.3], spin: true });
      add(starBladeGeometry, glow(0xffc94a, 0.92), { rot: [0, 0, Math.PI / 2], scale: [1.25, 1.25, 1.3], spin: true });
      add(ringGeometry, glow(0xffe08a, 0.78), { rot: [Math.PI / 2, 0, 0], scale: 0.82, spin: true });
    } else if (look === 'space') {
      // Cosmic nebula star-rift orb with tilted magenta-indigo orbital rings
      add(puffGeometry, glow(0xf5d0fe, 0.96), { scale: 0.38 });
      add(wideRingGeometry, glow(0x8a5cff, 0.85), { rot: [0.45, 0, 0.25], scale: 0.95, spin: true });
      add(ringGeometry, glow(0xff77c8, 0.88), { rot: [-0.45, 0, -0.25], scale: 1.15, spin: true });
    } else if (look === 'solar') {
      // Miniature blazing sun with glowing golden prominence rings
      add(puffGeometry, glow(0xfff8cc, 0.98), { scale: 0.44 });
      add(puffGeometry, glow(0xff8c1a, 0.52), { scale: 0.68 });
      add(ringGeometry, glow(0xffd24a, 0.9), { rot: [0.4, 0, 0], scale: 0.95, spin: true });
      add(ringGeometry, glow(0xff5a1a, 0.8), { rot: [-0.4, Math.PI / 2, 0], scale: 1.05, spin: true });
    } else if (look === 'decree') {
      // Sovereign Decree imperial spear crowned by twin violet-gold rune rings
      add(lanceGeometry, glow(0xfff4d6, 0.98), { scale: [1.3, 1.3, 1.85] });
      add(lanceGeometry, glow(0xf6c8ff, 0.62), { scale: [2.0, 2.0, 1.5] });
      add(ringGeometry, glow(0xffd24a, 0.95), { pos: [0, 0, -0.15], rot: [Math.PI / 2, 0, 0], scale: 0.92, spin: true });
      add(ringGeometry, glow(0xd946ef, 0.82), { pos: [0, 0, -0.65], rot: [Math.PI / 2, 0, 0], scale: 0.7, spin: true });
    } else if (look === 'fire') {
      // Blazing volcanic magma orb / runic fireburst core with rotating flame ring
      add(rockGeometry, stoneOf(0xff6a1a, 0xffaa2a), { scale: 0.36, spin: true });
      add(puffGeometry, glow(0xffe08a, 0.55), { scale: 0.52 });
      add(ringGeometry, glow(0xff4a10, 0.85), { rot: [Math.PI / 2, 0.3, 0], scale: 0.72, spin: true });
    } else {
      // Default arcane lance (Arcane staff, Aether staff, etc.): glowing crystal spear + rune halo
      add(lanceGeometry, glow(hex, 0.95), { scale: [0.95, 0.95, 1.25] });
      add(ringGeometry, glow(0xffffff, 0.75), { rot: [Math.PI / 2, 0, 0], scale: 0.5, spin: true });
    }
    this.scene.add(group);
    return { group, materials, spinParts };
  }

  /**
   * Renders rich elemental / cosmic explosion VFX when a magic shot or zone detonates (`skillburst`).
   *
   * How: Dispatches by `d.look` to play bespoke 3D effects (icy crystal spikes for `frost`, flying
   * rock chunks + tremor for `quake`, Pic-2 cream-gold-magenta gravity flash for `blackhole`, sun
   * corona + scorch for `solar`/`fire`, vertical golden-violet pillar for `decree`/`giantbane`,
   * multi-ring starburst for `stars`/`space`, obsidian tear for `void`, triple sonic rings for `wail`).
   * Why: Replaces the generic single ring + spark puff so every staff impact feels dramatic and true
   * to its weapon description.
   * Benefits:
   * - Visually distinct high-tier combat feedback with zero extra rules coupling.
   *
   * @param {Object} d - `skillburst` event payload `{ x, z, r, look }`.
   * @returns {void}
   */
  burstFx(d) {
    const s = this.sparks, y = this.y(d.x, d.z), r = Math.max(1.2, d.r ?? 2.5);
    // the skills' own: a star or a judgment from the sky onto one body, a pull collapsing inward, Flash Step's cuts
    if (d.strike && d.look === 'stars') return void this.fallingStar(d, ARTS.stars);
    if (d.strike && d.look === 'sss_judgment') return void this.judgmentStrike(d, ARTS.sss_judgment);
    if (d.look === 'sss_judgment') return void this.judgmentPulse(d, ARTS.sss_judgment);
    if (d.pull && (d.look === 'space' || d.look === 'crush')) return void this.implode({ ...d, r }, ARTS[d.look]);
    if (d.look === 'flash_step') return void this.flashStepCuts(d, ARTS.flash_step);
    if (d.look === 'thunder') {
      // a bolt from the storm lands: a flash on the ground, a ring, and a scorch that fades
      this.groundFlash(d.x, y, d.z, r * 1.2, 0xbfe4ff, 0.25);
      this.ring(d.x, d.z, r, BOLTS.thunder.bolt, 0.35, y);
      s.burst(d.x, y + 0.5, d.z, 0xbfe4ff, 10, 3);
      const scorch = markOf(0x10141c, 0.55), mark = this.mesh(discGeometry, scorch);
      mark.position.set(d.x, y + 0.05, d.z);
      mark.scale.setScalar(r * 0.7);
      this.play(1.4, (age) => (scorch.opacity = 0.55 * Math.min(1, (1.4 - age) / 0.6)), () => this.drop([mark], [scorch]));
      return;
    }
    if (d.look === 'haki') {
      const palette = hakiPalette(d.rank, d.ex);
      this.ring(d.x, d.z, r, palette.primary, 0.58, y);
      this.ring(d.x, d.z, r * 0.72, palette.core, 0.48, y);
      this.ring(d.x, d.z, r * 1.03, palette.accent, 0.72, y);
      s.burst(d.x, y + 0.6, d.z, palette.primary, 24, Math.min(24, 2 + r * 0.25));
      this.willStorm(d.x, d.z, r, d.rank ?? 1, palette);
      // each pulse also throws lightning out from the body and a gust of wind with it
      const rank = d.rank ?? 1;
      this.willBurst(3 + Math.ceil(rank / 2), Math.min(12, 4 + rank), palette, { life: 0.26 });
      this.willGust(Math.min(r, 8 + rank * 1.5), palette, { streaks: 12 + rank, dust: false, life: 0.5 });
      return;
    }
    if (d.look === 'rift') {
      // a pulse of the crack: what it drags at, streaking in
      for (let i = 0; i < 16; i++) {
        const a = Math.random() * Math.PI * 2, rr = r * (0.6 + Math.random() * 0.6), h = 0.5 + Math.random() * 3;
        s.one(i % 3 ? 'square' : 'swirl', d.x + Math.cos(a) * rr, y + h, d.z + Math.sin(a) * rr, i % 2 ? RIFT.rim : RIFT.hot, { vx: -Math.cos(a) * rr * 2.6, vy: (2.8 - h) * 1.5, vz: -Math.sin(a) * rr * 2.6, life: 0.36, size: 0.22, spin: 9 });
      }
      return;
    }
    if (d.look === 'embers') {
      for (let i = 0; i < 5; i++) {
        const a = Math.random() * Math.PI * 2, rr = Math.random() * r, x = d.x + Math.cos(a) * rr, z = d.z + Math.sin(a) * rr;
        this.sprite('flame', x, this.y(x, z) + 0.4, z, { hex: Math.random() < 0.5 ? 0xff7a1a : 0xffb030, size: 1 + Math.random(), grow: 1.4, life: 0.5, opacity: 0.85, rise: 1.4, order: 8 });
      }
      return;
    }
    if (d.look === 'meteor') return void this.impact(d.x, d.z, r, d.art ? meteorArt(d.art) : null);
    if (d.look === 'blizzard') {
      this.frostPuff(d.x, d.z, r);
      return void this.iceSpikes(d.x, d.z, r, 4);
    }
    if (d.look === 'blackhole') {
      this.ring(d.x, d.z, r * 0.7, 0xfff6d6, 0.38);
      this.ring(d.x, d.z, r * 1.15, 0xffc94a, 0.52);
      this.ring(d.x, d.z, r * 1.45, 0xd93870, 0.68);
      s.burst(d.x, y + 0.9, d.z, 0xffd25a, 18, r * 1.1);
      s.burst(d.x, y + 0.9, d.z, 0xd93870, 14, r * 0.85);
      return;
    }
    if (d.look === 'frost') {
      this.ring(d.x, d.z, r, 0x9fe0ff, 0.45);
      this.ring(d.x, d.z, r * 0.6, 0xffffff, 0.32);
      s.burst(d.x, y + 0.6, d.z, 0xbfefff, 18, 2.5 + r);
      const iceMat = glow(0xc8f4ff, 0.88);
      const spikes = Array.from({ length: 7 }, (_, i) => {
        const a = (i / 7) * Math.PI * 2 + Math.random() * 0.3, dist = r * (0.25 + Math.random() * 0.55);
        const m = this.mesh(shardGeometry, iceMat), h = 0.7 + Math.random() * 1.1;
        m.position.set(d.x + Math.cos(a) * dist, y - 0.1, d.z + Math.sin(a) * dist);
        m.rotation.set((Math.random() - 0.5) * 0.45, a, (Math.random() - 0.5) * 0.45);
        m.scale.set(0.24, h, 0.24);
        return { m, h };
      });
      this.play(0.75, (age) => {
        const k = Math.min(1, age / 0.18), fade = age > 0.35 ? Math.max(0, 1 - (age - 0.35) / 0.4) : 1;
        iceMat.opacity = 0.88 * fade;
        for (const sp of spikes) sp.m.scale.y = Math.max(0.05, sp.h * k * (0.4 + 0.6 * fade));
      }, () => this.drop(spikes.map((sp) => sp.m), [iceMat]));
      return;
    }
    if (d.look === 'quake') {
      this.ring(d.x, d.z, r, 0xc9a06a, 0.48);
      this.ring(d.x, d.z, r * 1.3, 0xff8a2a, 0.35);
      s.burst(d.x, y + 0.5, d.z, 0xc9a06a, 20, 3 + r);
      const stone = stoneOf(0x6e5a48, 0x4a1a06);
      const chunks = Array.from({ length: 8 }, () => {
        const m = this.mesh(cubeGeometry, stone), a = Math.random() * Math.PI * 2, f = 2.5 + Math.random() * 4;
        m.scale.setScalar(0.18 + Math.random() * 0.26);
        m.position.set(d.x, y + 0.45, d.z);
        return { m, vx: Math.cos(a) * f, vy: 4 + Math.random() * 4.5, vz: Math.sin(a) * f, spin: (Math.random() - 0.5) * 12 };
      });
      this.play(1.2, (age, dt) => {
        for (const c of chunks) {
          c.vy -= 16 * dt;
          c.m.position.x += c.vx * dt;
          c.m.position.y = Math.max(y + 0.1, c.m.position.y + c.vy * dt);
          c.m.position.z += c.vz * dt;
          c.m.rotation.x += c.spin * dt;
          c.m.rotation.z += c.spin * dt;
        }
        if (age > 0.65) stone.opacity = Math.max(0, 1 - (age - 0.65) / 0.55);
      }, () => this.drop(chunks.map((c) => c.m), [stone]));
      this.game.emit('tremor', { intensity: 0.32, x: d.x, z: d.z, source: 'skill' });
      return;
    }
    if (d.look === 'fire' || d.look === 'solar') {
      const solar = d.look === 'solar';
      if (!this.blocksView(d.x, d.z)) this.sprite('explosion', d.x, y + Math.min(2.5, r * 0.5), d.z, { hex: solar ? 0xfff0b0 : 0xffffff, size: Math.min(6, 1.6 + r), grow: 1.3, life: 0.6, opacity: 1, fade: 0.5, order: 8 });
      this.ring(d.x, d.z, r, solar ? 0xffd24a : 0xff6a1a, 0.45);
      this.ring(d.x, d.z, r * 1.35, solar ? 0xff6a1a : 0xffe08a, 0.62);
      s.burst(d.x, y + 0.6, d.z, solar ? 0xfff0a0 : 0xff8a2a, 24, 3 + r);
      s.rise(d.x, y + 0.2, d.z, solar ? 0xffb833 : 0xff5a1a, 14, r * 0.45, 3.2);
      return;
    }
    if (d.look === 'decree' || d.look === 'giantbane') {
      const col = d.look === 'decree' ? 0xf6c8ff : 0xffd24a;
      this.ring(d.x, d.z, r, col, 0.45);
      this.ring(d.x, d.z, r * 1.35, 0xffe08a, 0.62);
      s.burst(d.x, y + 0.8, d.z, 0xffe08a, 24, 3.5 + r);
      const beamMat = glow(col, 0.72);
      const beam = this.mesh(pillarGeometry, beamMat);
      beam.position.set(d.x, y - 0.1, d.z);
      beam.scale.set(r * 0.35, 22, r * 0.35);
      this.play(0.6, (age) => {
        const k = Math.min(1, age / 0.6);
        beamMat.opacity = 0.72 * (1 - k);
        beam.scale.x = beam.scale.z = r * (0.35 + k * 0.45);
      }, () => this.drop([beam], [beamMat]));
      return;
    }
    if (d.look === 'stars' || d.look === 'space') {
      const isStars = d.look === 'stars';
      this.ring(d.x, d.z, r, isStars ? 0xfff2a8 : 0x8a5cff, 0.42);
      this.ring(d.x, d.z, r * 1.35, isStars ? ARTS.stars.accent : 0xff77c8, 0.58);
      if (isStars) {
        this.starFlare(d.x, y + 0.8, d.z, ARTS.stars.edge, 0.4, 0.35);
        for (let i = 0; i < 8; i++) s.one('square', d.x, y + 0.4, d.z, i % 2 ? ARTS.stars.edge : ARTS.stars.core, { vx: (Math.random() - 0.5) * 7, vy: 3 + Math.random() * 4, vz: (Math.random() - 0.5) * 7, life: 0.6, size: 0.16, gravity: 12, spin: 8 });
      }
      s.burst(d.x, y + 0.7, d.z, isStars ? 0xfff2a8 : 0xc084fc, 24, 3 + r);
      s.rise(d.x, y + 0.3, d.z, isStars ? 0xffd24a : 0x62d8ff, 12, r * 0.5, 3.0);
      return;
    }
    if (d.look === 'void') {
      this.ring(d.x, d.z, r, 0x9b4dff, 0.42);
      this.ring(d.x, d.z, r * 0.65, 0x160726, 0.34);
      s.burst(d.x, y + 0.7, d.z, 0xc084fc, 20, 2.8 + r);
      return;
    }
    const hex = colourOf(d.look);
    this.ring(d.x, d.z, r, hex, 0.42);
    s.burst(d.x, y + 0.5, d.z, hex, Math.min(28, 8 + r * 4), 2 + r);
  }

  /**
   * Renders a crisp elemental impact burst when a direct-hit or piercing magic lance strikes a target.
   *
   * How: Emits archetype-specific rings, sparks, or radiant mini-pillars (`giantbane`, `wail`,
   * `void`, `frost`, `nature`, `lightning`, `arcane`) at the struck creature's chest coordinates.
   * Why: Piercing staves previously produced zero spell impact VFX on contact, making them look flat.
   * Benefits: Gives every piercing lance unmistakable elemental punch on impact.
   *
   * @param {Object} d - `magicimpact` event payload `{ x, y, z, look, id }`.
   * @returns {void}
   */
  magicImpactFx(d) {
    const s = this.sparks, hex = colourOf(d.look, d.id);
    const y = Number.isFinite(d.y) ? d.y : this.y(d.x, d.z) + 0.8;
    if (d.look === 'wail') {
      this.ring(d.x, d.z, 2.2, 0x6ee7ff, 0.35, y);
      this.ring(d.x, d.z, 3.1, 0xb37aff, 0.45, y);
      s.burst(d.x, y, d.z, 0x6ee7ff, 14, 4.2);
      return;
    }
    if (d.look === 'giantbane') {
      this.burstFx({ x: d.x, z: d.z, r: 2.2, look: 'giantbane' });
      return;
    }
    if (d.look === 'void') {
      this.ring(d.x, d.z, 1.9, 0xa855f7, 0.34, y);
      this.ring(d.x, d.z, 1.2, 0x10051f, 0.28, y);
      s.burst(d.x, y, d.z, 0xd946ef, 14, 3.6);
      return;
    }
    if (d.look === 'nature') {
      this.ring(d.x, d.z, 1.9, 0x4ade80, 0.36, y);
      s.rise(d.x, y - 0.3, d.z, 0x86efac, 10, 0.8, 2.4);
      return;
    }
    this.ring(d.x, d.z, 1.6, hex, 0.3, y);
    s.burst(d.x, y, d.z, hex, 12, 3.4);
  }

  /**
   * Renders sweeping 3D blade-slash arcs, seismic hammer shockwaves, and elemental polearm thrusts
   * for melee weapons (with dramatic double-waves and tremors on high-tier / apex weapons).
   *
   * How: Resolves weapon class via `weaponClassOf(d.weaponId)` and signature color theme from
   * `MELEE_FX_THEMES`, then spawns a fast sweeping `slashArcGeometry` crescent for swords/axes/daggers,
   * a ground shockwave + flying stone chunks for hammers/mauls, or a piercing elemental thrust beam
   * for spears/lances/halberds/tridents.
   * Why: High-tier melee weapons (`Dawnbreaker`, `Titan-Crusher`, `Eclipse Titanblade`, `Cataclysm
   * Worldbreaker`, `Sovereign's Blade`, etc.) previously only emitted plain brown hit cubes.
   * Benefits:
   * - Makes every high-tier melee weapon feel viscerally powerful and visually distinct.
   * - Automatically respects weapon class and enchantment edge colors.
   *
   * @param {Object} d - `weaponfx` event payload from `Game.attack()`.
   * @returns {void}
   */
  meleeWeaponFx(d) {
    const s = this.sparks;
    const cls = weaponClassOf(d.weaponId ?? '');
    const theme = MELEE_FX_THEMES[d.weaponId] ?? (
      d.power >= 12 ? { primary: 0xe2e8f0, accent: 0xffe08a, scale: 0.98 }
        : d.cleave || d.stun ? { primary: 0xf0e6d2, accent: 0xffc94a, scale: 0.88 }
          : { primary: 0xd8dde4, accent: 0xffffff, scale: 0.8 }
    );
    const p = this.game.player;
    const yaw = Math.atan2(d.dx, d.dz);
    const y = d.y ?? (this.y(d.x, d.z) + 1.0);
    const scale = theme.scale ?? 1;

    if (cls === 'sword') {
      this.pixelCast({ ...d, kind: 'strike', x: p.x, y: p.y, z: p.z });
      this.sprite('hit-spark', d.x, y, d.z, { size: 1.3, life: 0.28, opacity: this.reduceFlash ? 0.45 : 0.8, order: 9 });
    } else if (cls === 'axe') {
      this.sprite('axe_slash', d.x, y + 0.35, d.z, {
        hex: theme.primary, size: 2.4 * scale, life: 0.24, turn: -0.35, spin: 4,
        opacity: this.reduceFlash ? 0.4 : 0.75, order: 9,
      });
    }

    if (cls === 'hammer') {
      // Heavy seismic impact slam: twin expanding shockwaves + flying stone chips + golden stun sparks
      const gy = this.y(d.x, d.z);
      this.ring(d.x, d.z, 2.4 * scale, theme.primary, 0.38, gy);
      this.ring(d.x, d.z, 3.3 * scale, theme.accent, 0.5, gy);
      s.burst(d.x, gy + 0.5, d.z, theme.primary, 18, 4.4 * scale);
      s.burst(d.x, gy + 0.7, d.z, theme.accent, 10, 3.2 * scale);
      if (theme.quake) this.game.emit('tremor', { intensity: 0.3, x: d.x, z: d.z, source: 'skill' });
      this.weaponTouch(theme.style, d, theme, y, scale);
      return;
    }

    if (cls === 'spear') {
      // Piercing elemental lance thrust streak + impact ring
      const mat = glow(theme.primary, 0.92);
      const beam = this.mesh(flatGeometry, mat);
      const len = 3.2 * scale;
      beam.position.set(p.x + d.dx * (len * 0.5), y, p.z + d.dz * (len * 0.5));
      beam.rotation.y = Math.atan2(-d.dz, d.dx);
      beam.scale.set(len, 1, 0.32 * scale);
      this.ring(d.x, d.z, 1.5 * scale, theme.accent, 0.3, y - 0.5);
      s.burst(d.x, y, d.z, theme.primary, 14, 3.8 * scale);
      this.weaponTouch(theme.style, d, theme, y, scale);
      this.play(0.24, (age) => {
        const k = Math.min(1, age / 0.24);
        mat.opacity = 0.92 * (1 - k);
        beam.scale.z = (0.32 + 0.35 * k) * scale;
      }, () => this.drop([beam], [mat]));
      return;
    }

    // Swords, greatswords, axes and daggers: the blade's own cut in the air between hero and foe, tilted a
    // new way each swing, then what the weapon's description says it does (see weaponTouch)
    this.swingCount = (this.swingCount ?? 0) + 1;
    const [tilt, sweep] = SLASH_COMBO[this.swingCount % SLASH_COMBO.length];
    const hx = d.x - d.dx * 0.55, hz = d.z - d.dz * 0.55, slash = (cls === 'dagger' ? 0.95 : 1.3) * scale;
    if (theme.style === 'beast') {
      for (let i = -1; i <= 1; i++) this.cut(hx - d.dz * i * 0.32, y + i * 0.12, hz + d.dx * i * 0.32, { yaw, tilt, sweep, size: slash * 0.8, edge: theme.primary, core: 0xffffff, life: 0.2, delay: (i + 1) * 0.03, through: true });
    } else {
      if (theme.dark != null) this.cut(hx, y, hz, { yaw, tilt, sweep, size: slash * 1.12, edge: theme.dark, core: theme.dark, life: 0.3, through: true });
      this.cut(hx, y, hz, { yaw, tilt, sweep, size: slash, edge: theme.primary, core: theme.core ?? 0xffffff, life: 0.22, through: true });
      if (theme.double) this.cut(hx, y + 0.1, hz, { yaw, tilt: tilt + Math.PI * 0.55, sweep: -sweep, size: slash * 0.85, edge: theme.accent, core: 0xffffff, life: 0.22, delay: 0.07, through: true });
    }
    this.weaponTouch(theme.style, d, theme, y, scale);
    if (theme.wave) this.bladeWave(d, theme, y, scale);
    if (!theme.arc) {
      s.burst(d.x, y, d.z, theme.primary, 6, 2.6 * scale);
      return;
    }
    // a blade that cleaves also sweeps a wide arc over the ground
    const matA = glow(theme.primary, 0.92);
    const arcA = this.mesh(slashArcGeometry, matA);
    const startYaw = yaw - 0.65;
    arcA.position.set(p.x + d.dx * 0.55, y, p.z + d.dz * 0.55);
    arcA.rotation.set((Math.random() - 0.5) * 0.28, startYaw, (Math.random() - 0.5) * 0.25);
    arcA.scale.setScalar(2.1 * scale);
    const meshes = [arcA], mats = [matA];
    let arcB = null, matB = null;
    if (theme.double) {
      matB = glow(theme.accent, 0.82);
      arcB = this.mesh(slashArcGeometry, matB);
      arcB.position.set(p.x + d.dx * 0.65, y + 0.14, p.z + d.dz * 0.65);
      arcB.rotation.set(-0.22, startYaw + 0.3, 0.24);
      arcB.scale.setScalar(2.55 * scale);
      meshes.push(arcB);
      mats.push(matB);
    }
    s.burst(d.x, y, d.z, theme.primary, theme.double ? 18 : 11, 3.8 * scale);
    if (theme.double) {
      this.ring(d.x, d.z, 2.2 * scale, theme.accent, 0.34, this.y(d.x, d.z));
      s.burst(d.x, y + 0.2, d.z, theme.accent, 10, 4.4 * scale);
    }
    if (theme.quake) this.game.emit('tremor', { intensity: 0.24, x: d.x, z: d.z, source: 'skill' });
    this.play(0.28, (age) => {
      const k = Math.min(1, age / 0.28);
      arcA.rotation.y = startYaw + k * 1.45;
      arcA.scale.setScalar((2.0 + k * 0.75) * scale);
      matA.opacity = 0.92 * (1 - k);
      if (arcB) {
        arcB.rotation.y = startYaw + 0.3 + k * 1.65;
        arcB.scale.setScalar((2.4 + k * 0.95) * scale);
        matB.opacity = 0.82 * (1 - k);
      }
    }, () => this.drop(meshes, mats));
  }

  /**
   * What a weapon adds to its blow, from its description: embers off a watchfire blade, rime off an
   * icy one, a glint off gold or silver, venom, a splash, a crackle of storm, a rune, a wisp of the
   * abyss, an eclipse. Small, at the point struck, so a fast run of swings stays readable.
   *
   * @param {string|undefined} style - The theme's style (see MELEE_FX_THEMES).
   * @param {Object} d - The `weaponfx` event.
   * @param {Object} theme - The weapon's colours.
   * @param {number} y - Height of the blow.
   * @param {number} k - The theme's scale.
   */
  weaponTouch(style, d, theme, y, k) {
    const s = this.sparks, x = d.x, z = d.z, gy = this.y(x, z), big = k >= 1.25;
    switch (style) {
      case 'ember':
        this.sprite('flame', x, y + 0.1, z, { hex: theme.primary, size: 1.1 * k, grow: 1.5, life: 0.34, rise: 1.6, turn: (Math.random() - 0.5) * 0.6, order: 9 });
        s.rise(x, y - 0.4, z, theme.accent, big ? 9 : 5, 0.5 * k, 1.8);
        if (big) {
          this.sprite('explosion', x, y, z, { size: 1.6 * k, grow: 1.3, life: 0.32, opacity: 0.9, order: 8 });
          this.groundFlash(x, gy, z, 1.5 * k, theme.primary, 0.3);
        }
        break;
      case 'frost':
        this.frostPuff(x, z, 0.9 * k);
        for (let i = 0; i < 3; i++) this.sprite('sparkle', x + (Math.random() - 0.5) * 1.2, y + (Math.random() - 0.3) * 1.1, z + (Math.random() - 0.5) * 1.2, { hex: i ? theme.primary : 0xffffff, size: 0.55 + Math.random() * 0.4, life: 0.4, spin: 2, add: !i, order: 10, delay: i * 0.05 });
        this.sprite('halo_ring', x, gy + 0.14, z, { face: 'ground', hex: theme.primary, size: 1, grow: 2.6 * k, life: 0.4, opacity: 0.7, order: 5 });
        break;
      case 'gold':
        this.sprite('sparkle', x, y + 0.25, z, { hex: theme.accent, size: 1.1 * k, life: 0.3, spin: 3, order: 10 });
        if (big && !this.reduceFlash) this.starFlare(x, y + 0.3, z, theme.primary, 0.42 * k, 0.4);
        for (let i = 0; i < (big ? 3 : 1); i++) this.sprite('streak', x + (Math.random() - 0.5) * 0.9, y + 0.2, z + (Math.random() - 0.5) * 0.9, { hex: theme.primary, size: 1.3 * k, life: 0.3, opacity: 0.7, rise: 4, order: 8 });
        break;
      case 'silver':
        this.sprite('sparkle', x, y + 0.2, z, { hex: 0xffffff, size: 0.9 * k, life: 0.26, spin: 4, add: true, order: 10 });
        break;
      case 'venom':
        this.sprite('puff', x, y, z, { hex: theme.primary, size: 0.8, grow: 1.7, life: 0.5, opacity: 0.6, rise: 0.5, order: 7 });
        for (let i = 0; i < 6; i++) s.one('square', x + (Math.random() - 0.5) * 0.5, y + Math.random() * 0.4, z + (Math.random() - 0.5) * 0.5, i % 2 ? theme.primary : theme.accent, { vx: (Math.random() - 0.5) * 2, vy: 1 + Math.random() * 1.5, vz: (Math.random() - 0.5) * 2, life: 0.6, size: 0.1, gravity: 10 });
        break;
      case 'tide':
        this.sprite('ring', x, gy + 0.14, z, { face: 'ground', hex: theme.primary, size: 0.6, grow: 3.4 * k, life: 0.4, opacity: 0.85, order: 5 });
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          s.one('square', x + Math.cos(a) * 0.3, y - 0.3, z + Math.sin(a) * 0.3, i % 2 ? theme.primary : theme.accent, { vx: Math.cos(a) * 1.8, vy: 3 + Math.random() * 1.5, vz: Math.sin(a) * 1.8, life: 0.6, size: 0.13, gravity: 11 });
        }
        break;
      case 'storm': {
        const p = this.game.player, from = new THREE.Vector3(p.x + d.dx * 0.7, y + 0.2, p.z + d.dz * 0.7), to = new THREE.Vector3(x, y, z);
        this.zap(from, to, theme.primary, 0xffffff, { thick: 0.12, life: 0.14, segs: 5 });
        const a = Math.random() * Math.PI * 2;
        this.zap(to, new THREE.Vector3(x + Math.cos(a) * 1.6, gy + 0.2, z + Math.sin(a) * 1.6), theme.primary, 0xffffff, { thick: 0.08, life: 0.12, segs: 4 });
        this.sprite('spark', x, y, z, { hex: theme.primary, size: 1.5 * k, life: 0.18, opacity: 1, turn: Math.random() * 6, order: 9 });
        break;
      }
      case 'rune':
        this.sprite('rune_burst', x, y + 0.1, z, { hex: theme.primary, size: 1.5 * k, grow: 1.25, life: 0.36, opacity: this.reduceFlash ? 0.45 : 0.8, spin: 2.5, order: 9 });
        this.sprite('glyphs', x, y + 0.1, z, { hex: theme.accent, size: 1.5 * k, grow: 1.25, life: 0.36, opacity: 0.7, spin: -4, order: 10 });
        break;
      case 'abyss':
        this.sprite('darksmoke', x, y, z, { size: 1.5 * k, grow: 1.3, life: 0.5, opacity: 0.7, rise: 0.6, order: 7 });
        this.closingRing(x, gy, z, 1.7 * k, theme.primary, 0.3);
        break;
      case 'eclipse':
        // a black sun with a burning rim, hung on the point struck for a blink
        this.sprite('glow', x, y + 0.2, z, { hex: 0x05020a, size: 1.1 * k, grow: 1.15, life: 0.34, opacity: 0.95, fade: 2, order: 10 });
        this.sprite('ring', x, y + 0.2, z, { hex: theme.primary, size: 1.25 * k, grow: 1.5, life: 0.34, opacity: 0.95, order: 11 });
        this.sprite('halo_ring', x, y + 0.2, z, { hex: theme.accent, size: 1.6 * k, grow: 1.9, life: 0.4, opacity: 0.6, order: 9 });
        break;
      case 'sovereign':
        for (let i = -1; i <= 1; i++) this.sprite('sparkle', x - d.dz * i * 0.6, y + 1.0 - Math.abs(i) * 0.22, z + d.dx * i * 0.6, { hex: i ? theme.accent : theme.primary, size: (i ? 0.6 : 0.9) * k, life: 0.42, rise: 0.8, spin: 2, order: 10, delay: Math.abs(i) * 0.05 });
        break;
      case 'nature':
        s.rise(x, y - 0.5, z, theme.primary, 7, 0.6, 1.6);
        break;
      default:
    }
  }

  // A blade wave: a crescent of the weapon's light thrown on from the blow, low over the ground, widening
  // as it goes and thinning out. For the weapons whose descriptions promise waves or arcs.
  bladeWave(d, theme, y, k) {
    const edgeMat = glow(theme.primary, 0.85), coreMat = additive(theme.core ?? 0xffffff, 0.8), group = new THREE.Group();
    const outer = new THREE.Mesh(slashArcGeometry, edgeMat), inner = new THREE.Mesh(slashArcGeometry, coreMat);
    inner.scale.setScalar(0.9);
    inner.position.y = 0.02;
    outer.renderOrder = 10;
    inner.renderOrder = 11;
    group.add(outer, inner);
    // the arc's middle points along +X of its geometry; turn that to the way of the blow
    group.rotation.y = Math.atan2(-d.dz, d.dx);
    this.scene.add(group);
    const reach = 3.2 + 1.6 * k, life = 0.34;
    this.play(life, (age) => {
      const t = age / life, e = 1 - (1 - t) ** 2, at = e * reach;
      group.position.set(d.x + d.dx * at - d.dx * 1.2, y - 0.25, d.z + d.dz * at - d.dz * 1.2);
      group.scale.setScalar((1.6 + 1.5 * e) * k);
      edgeMat.opacity = 0.85 * (1 - t) ** 1.2;
      coreMat.opacity = 0.8 * (1 - t) ** 2;
    }, () => {
      this.scene.remove(group);
      edgeMat.dispose();
      coreMat.dispose();
    });
  }

  /**
   * Renders glowing elemental impact bursts for high-tier bows and crossbows (`arrowhit`).
   *
   * @param {Object} d - `arrowhit` event payload `{ x, y, z, bowId, edge, great }`.
   * @returns {void}
   */
  arrowHitFx(d) {
    const theme = BOW_FX_THEMES[d.bowId];
    if (!theme && !d.edge) return;
    const color = theme?.color ?? (d.edge === 'ember' ? 0xff6a1a : d.edge === 'frost' ? 0x9fe0ff : 0x66c978);
    const accent = theme?.accent ?? 0xffffff;
    const r = theme?.radius ?? 1.2;
    this.ring(d.x, d.z, r, color, 0.32, d.y);
    this.sparks.burst(d.x, d.y, d.z, color, 14, 3.6);
    if (theme) this.sparks.burst(d.x, d.y + 0.15, d.z, accent, 8, 4.2);
  }

  /**
   * Renders a glowing anime slash / Ember Step / Will shockwave beam along a `skillline` trajectory.
   *
   * How: Creates a glowing beam strip oriented along `(d.dx, d.dz)` for `d.length` and emits
   * high-velocity sparks along the cut, fading smoothly over `0.55s`.
   * Why: Previously all `skillline` events fell through to `fissure()` (earthen cracks), which looked
   * odd for energy slashes like World-Cleaver, Flash Step, Dimensional Cleave, and Divine Departure.
   * Benefits: Distinct visual identity for Will/sovereign/blade waves vs Earthsplitter.
   *
   * @param {Object} d - Event payload `{ x, z, dx, dz, length, width, look }`.
   * @returns {void}
   */
  slashWave(d) {
    const hex = colourOf(d.look), y = this.y(d.x, d.z) + 0.9;
    const mat = glow(hex, 0.9), beam = this.mesh(flatGeometry, mat);
    beam.position.set(d.x + d.dx * d.length * 0.5, y, d.z + d.dz * d.length * 0.5);
    beam.rotation.y = Math.atan2(-d.dz, d.dx);
    beam.scale.set(d.length, 1, d.width ?? 2);
    for (let k = 0; k <= d.length; k += 1.4) {
      const sx = d.x + d.dx * k, sz = d.z + d.dz * k;
      this.sparks.burst(sx, this.y(sx, sz) + 0.8, sz, hex, 4, 3.2);
    }
    this.play(0.55, (age) => {
      const k = Math.min(1, age / 0.55);
      mat.opacity = 0.9 * (1 - k);
      beam.scale.z = (d.width ?? 2) * (0.6 + 0.8 * k);
    }, () => this.drop([beam], [mat]));
  }

  /**
   * A sword art's beats (see Actives.cast_blade_art): the stance gathers, the dash streaks, the cut lands.
   *
   * @param {{ phase: string, look: string, air: boolean, x: number, y: number, z: number, ux: number, uz: number, length?: number, tx?: number, ty?: number, tz?: number, width?: number, burst?: number }} d
   */
  bladeArtFx(d) {
    const L = BLADE_LOOKS[d.look] ?? BLADE_LOOKS.divine, s = this.sparks, y = Number.isFinite(d.y) ? d.y : this.y(d.x, d.z);
    if (d.phase === 'pose' || d.phase === 'charge') {
      this.ring(d.x, d.z, 2.2, L.edge, 0.5, d.air ? y + 0.2 : y);
      s.burst(d.x, y + 1, d.z, L.edge, 14, 2.2);
      if (L.ink) for (let i = 0; i < 10; i++) s.one('square', d.x + (Math.random() - 0.5) * 1.4, y + 0.3, d.z + (Math.random() - 0.5) * 1.4, L.dark, { vy: 2 + Math.random() * 2, life: 0.8, size: 0.2, spin: 4 });
      for (let i = 0; i < 4; i++) {
        const ang = Math.random() * Math.PI * 2, from = new THREE.Vector3(d.x, y + 0.6 + Math.random() * 1.2, d.z);
        this.zap(from, from.clone().add(new THREE.Vector3(Math.cos(ang) * 1.8, Math.random() * 1.5 - 0.6, Math.sin(ang) * 1.8)), L.bolt, L.boltCore, { thick: 0.12, life: 0.12 + Math.random() * 0.12 });
      }
      return;
    }
    if (d.phase === 'dash') {
      // an afterimage streak along the dash
      const len = d.length ?? 6, mat = glow(L.edge, 0.7), core = glow(L.core, 0.9);
      const a = new THREE.Vector3(d.x, y + 1, d.z), b = new THREE.Vector3(d.x + d.ux * len, y + 1, d.z + d.uz * len);
      const streak = this.sheet(a, b, 0.5, 0.12, mat), line = this.sheet(a, b, 0.14, 0.06, core);
      // lightning rides the dash: one bolt the length of it, then crackles all along it
      this.zap(a, b, L.bolt, L.boltCore, { thick: 0.28, spread: 0.9, life: 0.28, segs: 9 });
      this.play(0.4, (age, dt) => {
        const k = age / 0.4;
        mat.opacity = 0.7 * (1 - k);
        core.opacity = 0.9 * (1 - k);
        if (age < 0.3 && Math.random() < dt * 50) {
          const q = a.clone().lerp(b, Math.min(1, age / 0.2) * Math.random());
          this.zap(q, q.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 1.6 - 0.8, (Math.random() - 0.5) * 3)), L.bolt, L.boltCore, { thick: 0.16, life: 0.1 + Math.random() * 0.12 });
        }
      }, () => this.drop([streak, line], [mat, core]));
      return;
    }
    if (d.phase === 'cut') {
      const name = d.look === 'dim_cleave' ? 'pixel-claw' : 'pixel-cleave';
      this.pixelCast({ ...d, dx: d.ux, dz: d.uz }, [name, 'forward']);
      this.bladeCut(d, L);
    } else if (d.phase === 'bat') this.bladeBat(d, L);
    else if (d.phase === 'land') this.bladeLand(d, L);
  }

  /**
   * The bat (the 'bat' event, as the cut strikes something): the hero's sword sweeps up and the creatures
   * it struck fly in arcs into where the art bursts, each with a flash where the blade met it and a trail
   * in the art's colours behind it, coming down as the burst goes off (the 'land' beat that follows).
   *
   * @param {{ x: number, y: number, z: number, ux: number, uz: number, time?: number, flung?: object[] }} d
   * @param {object} L - The art's BLADE_LOOKS colours.
   */
  bladeBat(d, L) {
    const s = this.sparks, time = d.time ?? BLADE_BAT, hy = d.air ? d.y + 1 : this.y(d.x, d.z) + 1.1;
    // the upswing: a crescent standing on its edge just ahead of the hero, sweeping up from low to high
    const hx = d.x + d.ux * 1.6, hz = d.z + d.uz * 1.6;
    const swing = new THREE.Group(), swingDark = glow(L.ink ? L.dark : L.edge, 0.9), swingEdge = glow(L.core, 0.9);
    const outer = new THREE.Mesh(crescentGeometry, swingDark), inner = new THREE.Mesh(crescentGeometry, swingEdge);
    inner.scale.setScalar(0.8);
    inner.position.z = 0.05;
    outer.renderOrder = 6;
    inner.renderOrder = 7;
    swing.add(outer, inner);
    swing.position.set(hx, hy, hz);
    swing.lookAt(hx + d.ux, hy, hz + d.uz);
    swing.rotateZ(Math.PI / 2);
    this.scene.add(swing);
    s.burst(hx, hy, hz, L.edge, 18, 5);
    s.burst(hx, hy + 0.6, hz, L.core, 10, 3.5);
    this.play(0.32, (age) => {
      const k = Math.min(1, age / 0.32);
      swing.position.y = hy - 0.6 + 2.2 * k;
      swing.scale.setScalar(1.6 + 2.4 * k);
      swingDark.opacity = 0.9 * (1 - k);
      swingEdge.opacity = 0.9 * (1 - k * k);
    }, () => { this.scene.remove(swing); swingDark.dispose(); swingEdge.dispose(); });
    // each one batted: a flash where the blade met it, then a trail behind it all the way into the burst
    for (const f of (d.flung ?? []).slice(0, 12)) {
      const mid = (f.size ?? 1) * 0.5;
      this.sprite('glow', f.x, f.y + mid, f.z, { hex: L.edge, size: 2.6, grow: 1.5, life: 0.3, opacity: 0.85, order: 11 });
      this.sprite('glow', f.x, f.y + mid, f.z, { hex: L.core, size: 1.1, grow: 1.3, life: 0.2, opacity: 1, add: true, order: 12 });
      s.burst(f.x, f.y + mid, f.z, L.accent, 10, 4);
      // the streak behind it: short ribbon pieces laid along its flight, each fading a moment after it is laid
      const rimMat = glow(L.ink ? L.dark : L.edge, 0.85), coreMat = glow(L.core, 0.95), pieces = [];
      let last = new THREE.Vector3(f.x, f.y + mid, f.z), gap = 0;
      this.play(time + 0.3, (age, dt) => {
        for (const c of pieces) c.k = Math.max(0, c.k - dt / 0.3);
        for (const c of pieces) c.m.scale.x = c.w * c.k;
        rimMat.opacity = 0.85 * Math.min(1, (time + 0.3 - age) / 0.3);
        coreMat.opacity = 0.95 * Math.min(1, (time + 0.3 - age) / 0.3);
        if (age > time || (gap -= dt) > 0) return;
        gap = 0.02;
        const at = batFlight(f, age / time), here = new THREE.Vector3(at.x, at.y + mid, at.z);
        if (here.distanceTo(last) < 0.05) return;
        const rim = this.sheet(last, here, 0.12, 0.9 + mid * 0.5, rimMat), core = this.sheet(last, here, 0.1, 0.25, coreMat);
        rim.renderOrder = 8;
        core.renderOrder = 9;
        pieces.push({ m: rim, w: rim.scale.x, k: 1 }, { m: core, w: core.scale.x, k: 1 });
        if (Math.random() < 0.5) s.one('square', at.x, at.y + mid, at.z, L.ink ? L.dark : L.accent, { vx: (Math.random() - 0.5) * 2, vy: Math.random(), vz: (Math.random() - 0.5) * 2, life: 0.5, size: 0.14 + Math.random() * 0.12, spin: 6 });
        last = here;
      }, () => this.drop(pieces.map((c) => c.m), [rimMat, coreMat]));
    }
  }

  /**
   * A bolt of lightning from a to b (THREE.Vector3s) that flickers for `life` seconds: a jagged chain of
   * thin beams in `hex` with a pale `coreHex` line inside, kinked by up to `spread` tiles (by default a
   * share of its length). The beams' materials are made once per colour and shared.
   */
  zap(a, b, hex, coreHex, { thick = 0.3, spread = null, life = 0.2, segs = 7 } = {}) {
    while (this.zaps.length > 240) this.dropZap(this.zaps[0]);
    const j = spread ?? a.distanceTo(b) * 0.18, pts = [a];
    for (let i = 1; i < segs; i++) {
      const q = a.clone().lerp(b, i / segs);
      q.x += (Math.random() - 0.5) * j;
      q.y += (Math.random() - 0.5) * j * 0.8;
      q.z += (Math.random() - 0.5) * j;
      pts.push(q);
    }
    pts.push(b);
    const outer = this.zapMat(hex), inner = this.zapMat(coreHex), parts = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const o = this.sheet(pts[i], pts[i + 1], thick, thick, outer), c = this.sheet(pts[i], pts[i + 1], thick * 0.35, thick * 0.35, inner);
      o.renderOrder = 12;
      c.renderOrder = 13;
      parts.push(o, c);
    }
    this.zaps.push({ parts, life });
  }

  zapMat(hex) {
    let m = ZAP_MATS.get(hex);
    if (!m) ZAP_MATS.set(hex, (m = glow(hex, 1)));
    return m;
  }

  dropZap(z) {
    for (const p of z.parts) this.scene.remove(p);
    this.zaps.splice(this.zaps.indexOf(z), 1);
  }

  // A thin box from a to b (THREE.Vector3s), `tall` high and `thick` across: a sheet of light standing along a path.
  sheet(a, b, tall, thick, material) {
    const m = this.mesh(sheetGeometry, material), len = a.distanceTo(b);
    m.position.copy(a).lerp(b, 0.5);
    m.lookAt(b);
    m.scale.set(thick, tall, Math.max(0.01, len));
    return m;
  }

  /**
   * The cut of a sword art. A great crescent flies from the blade to the end of the cut while a sheet of
   * torn space (Dimensional Cleave: black with a violet rim, closing slowly) or of crimson light with a
   * white-hot core (Divine Departure) opens along its whole path; a scar is left on the ground. Divine
   * Departure ends in a blast of concentric red, violet and gold rings; Dimensional Cleave throws black
   * shards of space (see bladeLand). From the air the cut slants down from the sky to the cursor, or goes
   * across to the creature it keeps to. The crescent takes `d.travel` seconds (the game's BLADE_FLIGHT or
   * BLADE_FALL) and its landing comes as its own beat, the 'land' event, on the frame the damage lands.
   */
  bladeCut(d, L) {
    const s = this.sparks, b = new THREE.Vector3(d.tx, d.ty, d.tz), a = new THREE.Vector3(d.x, d.y, d.z);
    // start a step ahead of the blade, so the close camera behind the caster is not inside the sheet
    a.lerp(b, Math.min(0.3, 1 / Math.max(1, a.distanceTo(b))));
    const width = d.width ?? 4, len = a.distanceTo(b), slow = L.ink ? 1.1 : 0.7;
    // the sheet along the path: a dark body, a glowing rim and a hot core line
    const darkMat = glow(L.dark, 0.92), rimMat = glow(L.edge, 0.45), coreMat = glow(L.core, 0.95);
    const rim = this.sheet(a, b, 2.1, 0.2, rimMat), body = this.sheet(a, b, 1.5, 0.08, darkMat), core = this.sheet(a, b, 0.1, 0.12, coreMat);
    body.renderOrder = 6;
    core.renderOrder = 7;
    // the flying crescent: a dark (or crimson) blade with a bright edge, slanted like the draw
    const fly = new THREE.Group(), crescentDark = glow(L.ink ? L.dark : L.edge, 0.95), crescentEdge = glow(L.core, 0.9);
    const outer = new THREE.Mesh(crescentGeometry, crescentDark), inner = new THREE.Mesh(crescentGeometry, crescentEdge);
    inner.scale.setScalar(0.82);
    inner.position.z = 0.05;
    outer.renderOrder = 6;
    inner.renderOrder = 7;
    fly.add(outer, inner);
    fly.position.copy(a);
    fly.lookAt(b);
    fly.rotateZ(L.ink ? 0.75 : -0.35);
    fly.scale.setScalar(width * 0.9);
    this.scene.add(fly);
    // the scar left on the ground
    let scar = null, scarMat = null;
    if (!d.air) {
      scarMat = markOf(L.ink ? 0x0a0410 : 0x2a0606, 0.8);
      const ga = new THREE.Vector3(d.x, this.y(d.x, d.z) + 0.06, d.z), gb = new THREE.Vector3(d.tx, this.y(d.tx, d.tz) + 0.06, d.tz);
      scar = this.sheet(ga, gb, 0.02, Math.max(0.6, width * 0.22), scarMat);
    }
    // sparks down the length of it
    for (let k = 0; k <= len; k += 1.2) {
      const q = a.clone().lerp(b, k / Math.max(1, len));
      s.burst(q.x, q.y, q.z, L.edge, 3, 3.4);
      if (L.ink) s.one('square', q.x, q.y + (Math.random() - 0.5) * 2, q.z, L.dark, { vx: (Math.random() - 0.5) * 3, vy: 1 + Math.random() * 2, vz: (Math.random() - 0.5) * 3, life: 1, size: 0.16 + Math.random() * 0.2, spin: 6 });
      else if (Math.random() < 0.5) s.one('swirl', q.x, q.y, q.z, L.accent, { vy: 1.5, life: 0.6, size: 0.4, spin: 3 });
    }
    // The crescent's flight: short along the ground, longer from the air. It is the game's own timing, so
    // the crescent reaches the end on the frame the cut lands (the 'land' beat: its burst, finale and
    // hit-stop, render/feel.js).
    const travel = Number.isFinite(d.travel) ? d.travel : d.air ? 0.26 : 0.08, life = travel + slow;
    this.zap(a, b, L.bolt, L.boltCore, { thick: 0.35, spread: width * 0.35, life: 0.35, segs: 10 });
    this.play(life, (age, dt) => {
      const k = travel > 0 ? Math.min(1, age / travel) : 1;
      // lightning crackles off the cut behind the crescent, and out of the end of it once it lands
      if (age < travel + 0.45 && Math.random() < dt * (this.reduceFlash ? 25 : 70)) {
        const q = a.clone().lerp(b, Math.random() * Math.max(0.05, 1 - (1 - k) ** 2));
        const off = new THREE.Vector3((Math.random() - 0.5) * width * 1.2, Math.random() * 2.4 - 0.9, (Math.random() - 0.5) * width * 1.2);
        this.zap(q, q.clone().add(off), L.bolt, L.boltCore, { thick: 0.2, life: 0.1 + Math.random() * 0.14 });
      }
      fly.position.copy(a).lerp(b, 1 - (1 - k) ** 2);
      fly.scale.setScalar(width * (0.9 + 0.5 * k));
      const fade = age < travel ? 1 : Math.max(0, 1 - (age - travel) / slow);
      const blink = age < travel ? 1 : Math.max(0, 1 - (age - travel) / 0.15);
      crescentDark.opacity = 0.95 * blink;
      crescentEdge.opacity = 0.9 * blink;
      // the sheet opens out behind the crescent, then (torn space) closes slowly or (light) fades
      const reveal = Math.max(0.02, 1 - (1 - k) ** 2);
      for (const m of [body, rim, core]) {
        m.position.copy(a).lerp(b, reveal / 2);
        m.scale.z = Math.max(0.01, len * reveal);
      }
      body.scale.y = 1.5 * (L.ink ? fade : 1);
      rim.scale.y = 2.1 * (L.ink ? fade : 1 + (1 - fade) * 0.6);
      darkMat.opacity = 0.92 * fade;
      rimMat.opacity = 0.45 * fade;
      coreMat.opacity = 0.95 * fade;
      if (scarMat) scarMat.opacity = 0.8 * Math.min(1, fade * 1.6);
    }, () => {
      this.scene.remove(fly);
      this.drop([body, rim, core, ...(scar ? [scar] : [])], [darkMat, rimMat, coreMat, crescentDark, crescentEdge, ...(scarMat ? [scarMat] : [])]);
    });
  }

  /**
   * A sword art's cut lands (the 'land' event, as the crescent arrives, on the frame its strike and its
   * burst do): rings and sparks where it bursts, Dimensional Cleave's black shards of space, the crash
   * into the ground from the air, and the finale. d.aloft: the burst is up in the air, on a creature in
   * flight, so all of it stays up there with it: no crash, no ground ring, no tremor.
   *
   * @param {{ x: number, y: number, z: number, burst: number, air: boolean, aloft: boolean }} d - Where it bursts.
   * @param {object} L - The art's BLADE_LOOKS colours.
   */
  bladeLand(d, L) {
    const s = this.sparks, r = d.burst || 3, ground = this.y(d.x, d.z);
    // rings on the ground where it bursts, or round the creature it bursts on, up in the air
    const ey = d.aloft ? d.y : ground, mid = d.aloft ? d.y : ground + 1;
    if (L.rings) {
      L.rings.forEach((hex, i) => this.ring(d.x, d.z, r * (1 + i * 0.45), hex, 0.45 + i * 0.15, ey));
      s.burst(d.x, mid, d.z, L.accent, 30, 6);
      s.burst(d.x, mid, d.z, L.core, 16, 4);
    } else {
      this.ring(d.x, d.z, r, L.edge, 0.6, ey);
      this.ring(d.x, d.z, r * 1.4, L.accent, 0.8, ey);
    }
    if (d.air && !d.aloft) this.impact(d.x, d.z, d.burst || 5);
    if (L.ink) {
      const shardMat = glow(L.dark, 0.92);
      const shards = Array.from({ length: 12 }, () => {
        const m = this.mesh(cubeGeometry, shardMat), ang = Math.random() * Math.PI * 2, f = 3 + Math.random() * 5;
        m.scale.set(0.15 + Math.random() * 0.3, 0.5 + Math.random() * 0.9, 0.08);
        m.position.set(d.x, mid, d.z);
        return { m, vx: Math.cos(ang) * f, vy: (d.aloft ? -2 : 2) + Math.random() * 5, vz: Math.sin(ang) * f, spin: (Math.random() - 0.5) * 10 };
      });
      this.play(1.1, (age, dt) => {
        shardMat.opacity = 0.92 * Math.max(0, 1 - age / 1.1);
        for (const c of shards) {
          c.vy -= 12 * dt;
          c.m.position.x += c.vx * dt;
          c.m.position.y += c.vy * dt;
          c.m.position.z += c.vz * dt;
          c.m.rotation.x += c.spin * dt;
          c.m.rotation.y += c.spin * dt;
        }
      }, () => this.drop(shards.map((c) => c.m), [shardMat]));
    }
    // the finale, its star full at once on this frame, under the hit-stop: over the ground where it lands,
    // or about the creature it lands on, up in the air
    const burst = Math.max(4, d.burst || d.width || 4), size = burst * 1.35;
    this.bladeFinale({ tx: d.x, ty: d.aloft ? d.y : ground, tz: d.z, burst, aloft: !!d.aloft }, L, d.aloft ? d.y : ground + size, size, { instant: true });
  }

  /**
   * The finale of a sword art's cut, where it lands, in four beats, in the art's colours (Dimensional
   * Cleave violet, Divine Departure crimson). The world darkens round the screen; a four-point star flashes
   * over the impact point, two long thin crossing flares of white in the art's glow round a blinding core; a great
   * energy dome swells over the impact point with white streaks racing across it and a white ring where
   * it meets the ground; then the art's lightning crackles out over and about it, bolt after bolt, while
   * the dark lifts.
   *
   * @param {{ tx: number, ty: number, tz: number, burst: number, aloft?: boolean }} d - Where the cut landed
   *   (ty: the ground there). aloft: on a creature up in the air, ty its height: the dome is a whole sphere
   *   round it, with no ring on the ground, its lightning goes out every way, and nothing shakes the ground.
   * @param {object} L - The art's BLADE_LOOKS colours.
   * @param {number} cy - Height of the star.
   * @param {number} size - Size of the star.
   * @param {{ instant?: boolean }} [opts] - instant: the star is full at once, on the damage frame (the
   *   landing, under its hit-stop: see bladeLand), and the finale's tremor peaks the shake there; otherwise
   *   the rays shoot out over a few frames and no tremor is sent.
   */
  bladeFinale(d, L, cy, size, { instant = false } = {}) {
    const s = this.sparks, R = bladeDomeRadius(d.burst), ground = d.ty; // the reach the game burns over
    const calm = this.reduceFlash; // reduce flashing: a lighter dark, a softer star, fewer bolts
    const mats = [], meshes = [];
    const own = (mesh) => (meshes.push(mesh), mesh);
    const mat = (m) => (mats.push(m), m);
    // beat 1: the dark, a black sheet just in front of the camera (drawn before the effects, after the world)
    const dimMat = mat(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false }));
    const dim = own(new THREE.Mesh(dimGeometry, dimMat));
    dim.renderOrder = 2;
    dim.frustumCulled = false;
    this.scene.add(dim);
    // beat 2: the star, flat to the screen
    const star = new THREE.Group();
    star.position.set(d.tx, cy, d.tz);
    const glowMat = mat(additive(L.flare, 0.9)), lineMat = mat(additive(0xffffff, 1));
    const arms = [];
    for (const [angle, len] of [[0.5, 3.2], [0.5 + Math.PI, 2.6], [-0.95, 2.2], [-0.95 + Math.PI, 2.9]]) {
      for (const [m, w, order] of [[glowMat, 0.55, 11], [lineMat, 0.13, 12]]) {
        const ray = new THREE.Mesh(spikeGeometry, m);
        ray.rotation.z = angle;
        ray.renderOrder = order;
        ray.userData = { len: len * size, w: w * size * 0.12 };
        star.add(ray);
        arms.push(ray);
      }
    }
    // a soft glow faked with three faint stacked discs, then the blinding core
    const haloMat = mat(additive(L.flare, 0.3)), coreMat = mat(additive(0xffffff, 1));
    const halos = [1, 0.62, 0.36].map((k) => {
      const h = new THREE.Mesh(flareDiscGeometry, haloMat);
      h.userData.k = k;
      h.renderOrder = 11;
      star.add(h);
      return h;
    });
    const core = new THREE.Mesh(flareDiscGeometry, coreMat);
    core.renderOrder = 13;
    star.add(core);
    star.visible = false;
    this.scene.add(star);
    meshes.push(star);
    // beat 3: the dome over the impact, with streaks racing over it and a ring where it meets the ground
    const dome = new THREE.Group();
    dome.position.set(d.tx, ground, d.tz);
    const domeMat = mat(glow(L.dome, 0.4)), shellMat = mat(additive(L.dome, 0.3)), baseMat = mat(additive(0xffffff, 0.9));
    const domeMesh = new THREE.Mesh(domeGeometry, domeMat), shell = new THREE.Mesh(domeGeometry, shellMat);
    shell.scale.setScalar(1.06);
    const base = new THREE.Mesh(wideRingGeometry, baseMat);
    base.position.y = 0.15;
    domeMesh.renderOrder = shell.renderOrder = 9;
    base.renderOrder = 10;
    const streakMat = mat(additive(0xffffff, 0.8));
    const streaks = Array.from({ length: 16 }, () => {
      const st = new THREE.Mesh(sheetGeometry, streakMat);
      const ang = Math.random() * Math.PI * 2, up = 0.15 + Math.random() * 0.75;
      st.userData = { ang, up, spin: (Math.random() < 0.5 ? -1 : 1) * (0.8 + Math.random() * 1.6), len: 0.5 + Math.random() * 0.6 };
      st.renderOrder = 10;
      dome.add(st);
      return st;
    });
    dome.add(domeMesh, shell, base);
    if (d.aloft) {
      // up in the air: the lower half too (turned over, not mirrored, so its faces still face out), no ground ring
      base.visible = false;
      for (const half of [domeMesh, shell]) {
        const under = half.clone();
        under.rotation.x = Math.PI;
        dome.add(under);
      }
    }
    dome.visible = false;
    this.scene.add(dome);
    meshes.push(dome);
    // beat 4: the art's lightning, bolt after bolt (see zap)
    const T = { dimIn: 0.15, star: instant ? 0 : 0.02, starEnd: 0.75, dome: 0.3, domeGrow: 0.45, domeEnd: 1.9, bolts: 0.55, boltsEnd: 2.3, dimOut: 2.0, end: 2.6 };
    let flared = false, domed = false, boltClock = 0;
    this.play(T.end, (age, dt) => {
      const cam = this.camera;
      // the dark
      const dark = age < T.dimIn ? age / T.dimIn : age < T.dimOut ? 1 : Math.max(0, 1 - (age - T.dimOut) / (T.end - T.dimOut));
      dimMat.opacity = (calm ? 0.5 : 0.85) * dark;
      if (cam) {
        dim.position.copy(cam.position).add(cam.getWorldDirection(dim.userData.dir ??= new THREE.Vector3()).multiplyScalar(0.7));
        dim.quaternion.copy(cam.quaternion);
        star.quaternion.copy(cam.quaternion);
      }
      // the star
      if (age >= T.star && age < T.starEnd) {
        star.visible = true;
        if (!flared) {
          flared = true;
          s.burst(d.tx, cy, d.tz, 0xffffff, 30, 10);
          s.burst(d.tx, cy, d.tz, L.flare, 30, 8);
        }
        const k = instant ? 1 : Math.min(1, (age - T.star) / 0.07), out = Math.max(0, (age - 0.35) / (T.starEnd - 0.35));
        const shoot = 1 - (1 - k) ** 3;
        for (const r of arms) {
          r.scale.set(r.userData.w * (1 - out * 0.9), r.userData.len * shoot * (1 + out * 0.3), 1);
        }
        star.rotateZ(dt * 0.25);
        for (const h of halos) h.scale.setScalar(size * h.userData.k * (0.3 + 0.25 * shoot) * (1 - out * 0.6));
        core.scale.setScalar(size * (0.08 + 0.06 * shoot) * (1 - out * 0.8));
        glowMat.opacity = 0.9 * (1 - out);
        lineMat.opacity = (calm ? 0.5 : 1) * (1 - out);
        haloMat.opacity = 0.3 * (1 - out);
        coreMat.opacity = (calm ? 0.45 : 1) * (1 - out * out);
      } else star.visible = false;
      // the dome
      if (age >= T.dome && age < T.domeEnd) {
        dome.visible = true;
        if (!domed) {
          domed = true;
          this.ring(d.tx, d.tz, R * 1.3, L.dome, 0.7, ground);
          s.burst(d.tx, ground + 1, d.tz, L.dome, 40, R * 1.2);
        }
        const k = Math.min(1, (age - T.dome) / T.domeGrow), out = Math.max(0, (age - (T.domeEnd - 0.55)) / 0.55);
        const r = R * (1 - (1 - k) ** 3) * (1 + out * 0.15);
        dome.scale.setScalar(Math.max(0.01, r));
        domeMat.opacity = 0.4 * (1 - out) * (0.85 + 0.15 * Math.sin(age * 40));
        shellMat.opacity = 0.3 * (1 - out);
        baseMat.opacity = 0.9 * (1 - out);
        streakMat.opacity = 0.8 * (1 - out);
        for (const st of streaks) {
          // a streak runs round the dome at its own height, laid along the surface
          st.userData.ang += st.userData.spin * dt;
          const { ang, up, len } = st.userData, h = up, rr = Math.sqrt(Math.max(0, 1 - h * h));
          st.position.set(Math.cos(ang) * rr, h, Math.sin(ang) * rr);
          st.rotation.set(0, -ang, 0.6 * Math.sign(st.userData.spin));
          st.scale.set(0.02, 0.02, len);
        }
      } else dome.visible = false;
      // the lightning
      if (age >= T.bolts && age < T.boltsEnd) {
        boltClock -= dt;
        while (boltClock <= 0) {
          boltClock += (0.015 + Math.random() * 0.03) * (calm ? 3 : 1);
          const a1 = Math.random() * Math.PI * 2, a2 = a1 + (Math.random() - 0.5) * 2.4;
          // from the dome's surface out to the ground about it; up in the air, from all over the sphere out every way
          const h1 = d.aloft ? (Math.random() - 0.5) * 1.6 : Math.random() * 0.8;
          const rr = R * Math.sqrt(1 - h1 * h1);
          const from = new THREE.Vector3(d.tx + Math.cos(a1) * rr, ground + R * h1, d.tz + Math.sin(a1) * rr);
          const far = R * (1.1 + Math.random() * 1.2);
          const to = new THREE.Vector3(d.tx + Math.cos(a2) * far, ground + (d.aloft ? (Math.random() - 0.5) * R * 0.9 : Math.random() * R * 0.4), d.tz + Math.sin(a2) * far);
          this.zap(from, to, L.bolt, L.boltCore, { thick: 0.5, spread: R * 0.22, life: 0.22 + Math.random() * 0.18 });
          s.burst(to.x, to.y, to.z, L.bolt, 4, 3);
        }
      }
    }, () => {
      for (const m of meshes) this.scene.remove(m);
      for (const m of mats) m.dispose();
    });
    // the peak of the shake, on the damage frame; a burst up in the air shakes no ground (the landing's own
    // feedback, main.js, still gives the blow its weight)
    if (instant && !d.aloft) this.game.emit('tremor', { intensity: 1, x: d.tx, z: d.tz, source: 'skill' });
  }

  /**
   * While a sword art gathers (the stance on the ground, the charge in the air): Dimensional Cleave
   * wraps the caster in tearing black wisps under a black sun with a violet halo; Divine Departure in
   * crimson and gold sparks, with rings of red Will turning round them. Grows with the charge.
   */
  updateBladeCharge(dt, clock) {
    const b = this.game.actives?.blade, p = this.game.player;
    const gathering = b && (b.phase === 'pose' || b.phase === 'charge');
    if (this.bladeOrb && (!gathering || this.bladeOrb.look !== b.look)) {
      this.scene.remove(this.bladeOrb.group);
      for (const m of this.bladeOrb.mats) m.dispose();
      this.bladeOrb = null;
    }
    if (!gathering) return;
    const L = BLADE_LOOKS[b.look] ?? BLADE_LOOKS.divine, y = p.y ?? this.y(p.x, p.z);
    const k = b.phase === 'charge' ? Math.min(1, b.t / (b.time ?? 3)) : Math.min(1, b.t / 0.42);
    if (!this.bladeOrb) {
      const group = new THREE.Group(), mats = [];
      if (L.ink) {
        const sunMat = glow(L.dark, 0.95), haloMat = glow(L.edge, 0.6);
        const sun = new THREE.Mesh(puffGeometry, sunMat), halo = new THREE.Mesh(verticalRingGeometry, haloMat);
        sun.renderOrder = 7;
        halo.scale.setScalar(1.25);
        group.add(sun, halo);
        mats.push(sunMat, haloMat);
      } else {
        L.rings.forEach((hex, i) => {
          const mat = glow(hex, 0.6), ringMesh = new THREE.Mesh(verticalRingGeometry, mat);
          ringMesh.userData.spin = (i % 2 ? -1 : 1) * (2 + i);
          ringMesh.scale.setScalar(1 + i * 0.35);
          ringMesh.renderOrder = 6;
          group.add(ringMesh);
          mats.push(mat);
        });
      }
      this.scene.add(group);
      this.bladeOrb = { group, mats, look: b.look };
    }
    const { group } = this.bladeOrb;
    if (L.ink) {
      // the black sun hangs over the caster's head and swells; its halo turns slowly
      group.position.set(p.x, y + 3.2 + k * 0.5, p.z);
      group.scale.setScalar(0.2 + k * (b.air ? 0.6 : 0.35));
      group.children[1].rotation.y = clock * 0.6;
    } else {
      // red Will rings turn round the caster's body
      group.position.set(p.x, y + 1.1, p.z);
      group.scale.setScalar(0.9 + k * (b.air ? 1.2 : 0.6));
      group.children.forEach((r, i) => {
        r.rotation.y += r.userData.spin * dt;
        r.rotation.x = Math.sin(clock * 1.7 + i) * 0.5;
      });
    }
    // what is thrown off as it gathers
    const s = this.sparks, rate = (b.air ? 40 : 30) * (0.4 + k);
    if (Math.random() < dt * rate) {
      const ang = Math.random() * Math.PI * 2, r = 0.6 + Math.random() * 0.8;
      if (L.ink) s.one(Math.random() < 0.6 ? 'square' : 'swirl', p.x + Math.cos(ang) * r, y + 0.2 + Math.random() * 1.8, p.z + Math.sin(ang) * r, Math.random() < 0.75 ? L.dark : L.edge, { vx: Math.cos(ang) * 0.6, vy: 2.5 + Math.random() * 2.5, vz: Math.sin(ang) * 0.6, life: 0.9, size: 0.14 + Math.random() * 0.2, spin: 5 });
      else s.one(Math.random() < 0.5 ? 'swirl' : 'square', p.x + Math.cos(ang) * r, y + 0.2 + Math.random() * 1.8, p.z + Math.sin(ang) * r, Math.random() < 0.6 ? L.edge : L.accent, { vx: -Math.sin(ang) * 2, vy: 1.5 + Math.random() * 2, vz: Math.cos(ang) * 2, life: 0.6, size: 0.25 + Math.random() * 0.3, spin: 8 });
    }
  }

  // ---- building blocks for the skills' own effects (below) ----

  // Lay a sheet (see sheet) from a to b again, as what it shows moves.
  stretch(m, a, b) {
    if (a.distanceTo(b) < 0.01) return;
    m.position.copy(a).lerp(b, 0.5);
    m.lookAt(b);
    m.scale.z = a.distanceTo(b);
  }

  // Whether (x, z) lies between the caster and the camera behind them, where something tall would stand
  // in front of the caster on screen. Effects leave those spots empty (keep the camera's view clear).
  blocksView(x, z) {
    const cam = this.camera, p = this.game.player;
    if (!cam) return false;
    const cx = cam.position.x - p.x, cz = cam.position.z - p.z, cl = Math.hypot(cx, cz) || 1;
    const ox = x - p.x, oz = z - p.z, ol = Math.hypot(ox, oz);
    return ol > 0.8 && ol < 5 && (ox * cx + oz * cz) / (ol * cl) > 0.8;
  }

  // Whether (x, z) stands between the camera and the hero, or close by the camera, where anything tall
  // would fill the screen, however far the camera has pulled back.
  screensView(x, z, pad = 2) {
    const cam = this.camera, p = this.game.player;
    if (!cam) return false;
    if (Math.hypot(x - cam.position.x, z - cam.position.z) < 7) return true;
    const vx = cam.position.x - p.x, vz = cam.position.z - p.z, len2 = vx * vx + vz * vz || 1;
    const k = Math.max(0, Math.min(1.3, ((x - p.x) * vx + (z - p.z) * vz) / len2));
    return k > 0.1 && Math.hypot(x - p.x - vx * k, z - p.z - vz * k) < pad + Math.sqrt(len2) * 0.15 * k;
  }

  // A blink of light, flat to the screen: a soft glow in `hex` round a small white core.
  flash(x, y, z, hex, size = 1.5, life = 0.3) {
    const group = new THREE.Group(), haloMat = glow(hex, 0.55), coreMat = additive(0xffffff, 0.95);
    const halo = new THREE.Mesh(flareDiscGeometry, haloMat), core = new THREE.Mesh(flareDiscGeometry, coreMat);
    halo.renderOrder = 11;
    core.renderOrder = 13;
    core.scale.setScalar(0.38);
    group.add(halo, core);
    group.position.set(x, y, z);
    group.scale.setScalar(0.01);
    this.scene.add(group);
    this.sprite('glow', x, y, z, { hex, size: size * 2.4, grow: 1.4, life: life * 1.5, opacity: 0.45, order: 10 });
    return this.play(life, (age) => {
      const k = age / life;
      if (this.camera) group.quaternion.copy(this.camera.quaternion);
      group.scale.setScalar(size * (0.35 + 0.65 * Math.min(1, k * 5)));
      haloMat.opacity = 0.55 * (1 - k);
      coreMat.opacity = 0.95 * (1 - k) ** 2;
    }, () => {
      this.scene.remove(group);
      haloMat.dispose();
      coreMat.dispose();
    });
  }

  // A four-point star flat to the screen, as in the sword arts' finale but on its own: two long, thin,
  // uneven crossing flares in `hex` round a white line, a soft halo of three faint discs and a blinding
  // core. size: the longest flare is 3.2 times it.
  starFlare(x, y, z, hex, size = 1, life = 0.6) {
    const star = new THREE.Group(), mats = [];
    const mat = (m) => (mats.push(m), m);
    const armMat = mat(glow(hex, 0.9)), lineMat = mat(additive(0xffffff, 1)), haloMat = mat(additive(hex, 0.3)), coreMat = mat(additive(0xffffff, 1));
    const arms = [];
    for (const [angle, len] of [[0.5, 3.2], [0.5 + Math.PI, 2.6], [-0.95, 2.2], [-0.95 + Math.PI, 2.9]]) {
      for (const [m, w, order] of [[armMat, 0.55, 11], [lineMat, 0.13, 12]]) {
        const ray = new THREE.Mesh(spikeGeometry, m);
        ray.rotation.z = angle;
        ray.renderOrder = order;
        ray.userData = { len: len * size, w: w * size * 0.12 };
        star.add(ray);
        arms.push(ray);
      }
    }
    const halos = [1, 0.62, 0.36].map((k) => {
      const h = new THREE.Mesh(flareDiscGeometry, haloMat);
      h.userData.k = k;
      h.renderOrder = 11;
      star.add(h);
      return h;
    });
    const core = new THREE.Mesh(flareDiscGeometry, coreMat);
    core.renderOrder = 13;
    star.add(core);
    star.position.set(x, y, z);
    star.scale.setScalar(0.01);
    this.scene.add(star);
    const turn = Math.random() * Math.PI;
    this.play(life, (age) => {
      if (this.camera) star.quaternion.copy(this.camera.quaternion);
      star.rotateZ(turn + age * 0.4);
      star.scale.setScalar(1);
      const shoot = 1 - (1 - Math.min(1, age / 0.07)) ** 3, out = Math.max(0, (age - life * 0.45) / (life * 0.55));
      for (const r of arms) r.scale.set(r.userData.w * (1 - out * 0.9), r.userData.len * shoot * (1 + out * 0.3), 1);
      for (const h of halos) h.scale.setScalar(size * h.userData.k * (0.3 + 0.25 * shoot) * (1 - out * 0.6));
      core.scale.setScalar(size * (0.08 + 0.06 * shoot) * (1 - out * 0.8));
      armMat.opacity = 0.9 * (1 - out);
      lineMat.opacity = 1 - out;
      haloMat.opacity = 0.3 * (1 - out);
      coreMat.opacity = 1 - out * out;
    }, () => {
      this.scene.remove(star);
      for (const m of mats) m.dispose();
    });
  }

  // A ring on the ground that closes on its centre instead of spreading: something drawn inward.
  closingRing(x, y, z, r, hex, life = 0.35) {
    const mat = glow(hex, 0.85), m = this.mesh(ringGeometry, mat);
    m.position.set(x, y + 0.14, z);
    m.scale.setScalar(r);
    this.play(life, (age) => {
      const k = age / life;
      m.scale.setScalar(Math.max(0.05, r * (1 - k * k)));
      mat.opacity = 0.85 * Math.min(1, (1 - k) * 3);
    }, () => this.drop([m], [mat]));
  }

  // A flat disc of light on the ground at (x, y, z), spreading to r as it fades.
  groundFlash(x, y, z, r, hex, life = 0.35) {
    const mat = glow(hex, 0.7), m = this.mesh(discGeometry, mat);
    m.position.set(x, y + 0.08, z);
    m.scale.setScalar(r * 0.4);
    this.play(life, (age) => {
      const k = age / life;
      m.scale.setScalar(r * (0.4 + 0.8 * k));
      mat.opacity = 0.7 * (1 - k);
    }, () => this.drop([m], [mat]));
  }

  // A column of light standing on (x, y, z), r across and h tall, with a white-hot shaft inside it,
  // narrowing as it fades.
  beam(x, y, z, r, h, hex, life = 0.5, coreHex = 0xffffff, opacity = 0.6) {
    const mat = glow(hex, opacity), coreMat = additive(coreHex, 0.85);
    const outer = this.mesh(pillarGeometry, mat), inner = this.mesh(pillarGeometry, coreMat);
    for (const m of [outer, inner]) {
      m.position.set(x, y - 0.1, z);
      m.scale.set(r, h, r);
    }
    inner.renderOrder = 7;
    this.play(life, (age) => {
      const k = age / life;
      outer.scale.set(r * (1 - 0.6 * k), h, r * (1 - 0.6 * k));
      inner.scale.set(r * 0.3 * (1 - k), h, r * 0.3 * (1 - k));
      mat.opacity = opacity * (1 - k);
      coreMat.opacity = 0.85 * (1 - k);
    }, () => this.drop([outer, inner], [mat, coreMat]));
  }

  // A wall of force spreading over the ground from (x, y, z) out to r: tall at first, lower and fainter
  // as it goes, so it is thin by the time it passes the camera.
  shockwall(x, y, z, r, hex, life = 0.5, tall = 1.6) {
    const mat = glow(hex, 0.45), m = this.mesh(pillarGeometry, mat);
    m.position.set(x, y, z);
    m.scale.set(0.1, tall, 0.1);
    this.play(life, (age) => {
      const k = age / life, e = 1 - (1 - k) ** 3;
      m.scale.set(Math.max(0.1, r * e), tall * (1 - 0.7 * k), Math.max(0.1, r * e));
      mat.opacity = 0.45 * (1 - k) ** 1.5;
    }, () => this.drop([m], [mat]));
  }

  // Stone flung up from (x, y, z): n chunks thrown about f fast, falling back to rest, then fading.
  rubble(x, y, z, n, f, hex = 0x6e5a48, ember = 0x4a1a06, life = 1.4) {
    const stone = stoneOf(hex, ember);
    const chunks = Array.from({ length: n }, () => {
      const m = this.mesh(cubeGeometry, stone), a = Math.random() * Math.PI * 2, v = f * (0.5 + Math.random() * 0.7);
      m.scale.setScalar(0.16 + Math.random() * 0.26);
      m.position.set(x, y + 0.4, z);
      return { m, vx: Math.cos(a) * v, vy: 3.5 + Math.random() * f * 0.8, vz: Math.sin(a) * v, spin: (Math.random() - 0.5) * 12, rest: false };
    });
    this.play(life, (age, dt) => {
      for (const c of chunks) {
        if (c.rest) continue;
        c.vy -= 16 * dt;
        c.m.position.x += c.vx * dt;
        c.m.position.y += c.vy * dt;
        c.m.position.z += c.vz * dt;
        c.m.rotation.x += c.spin * dt;
        c.m.rotation.z += c.spin * dt;
        if (c.m.position.y < y + 0.1 && c.vy < 0) {
          c.m.position.y = y + 0.1;
          c.rest = true;
        }
      }
      stone.opacity = Math.min(1, Math.max(0, (life - age) / 0.5));
    }, () => this.drop(chunks.map((c) => c.m), [stone]));
  }

  // Cracks run out over the ground from (x, z): n of them, about `len` long, jagged, dark with a seam
  // glowing in `seamHex`. They open from the centre outward and close again.
  cracks(x, z, n, len, seamHex, life = 2.2) {
    const dark = markOf(0x140c07, 0.9), seam = glow(seamHex, 0.9), parts = [];
    for (let i = 0; i < n; i++) {
      let a = (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.6, px = x, pz = z;
      const steps = 4 + ((Math.random() * 3) | 0), seg = (len * (0.6 + Math.random() * 0.4)) / steps;
      for (let k = 0; k < steps; k++) {
        a += (Math.random() - 0.5) * 0.7;
        const qx = px + Math.cos(a) * seg, qz = pz + Math.sin(a) * seg, y = Math.max(this.y(px, pz), this.y(qx, qz)) + 0.05;
        const w = 0.34 * (1 - k / steps) + 0.08;
        for (const [mat, share, lift] of [[dark, 1, 0], [seam, 0.35, 0.012]]) {
          const m = this.mesh(flatGeometry, mat);
          m.position.set((px + qx) / 2, y + lift, (pz + qz) / 2);
          m.rotation.y = Math.atan2(-(qz - pz), qx - px);
          m.scale.set(seg + 0.12, 1, 0.001);
          parts.push({ m, w: w * share, at: k / steps });
        }
        px = qx;
        pz = qz;
      }
    }
    const RUN = 0.18; // seconds for the cracks to run out to their ends
    this.play(life, (age) => {
      const shut = Math.min(1, Math.max(0, (life - age) / 0.6));
      for (const c of parts) c.m.scale.z = Math.max(0.001, c.w * Math.min(1, Math.max(0, (age / RUN - c.at) * 3)) * shut);
      seam.opacity = (0.6 + Math.random() * 0.3) * shut;
    }, () => this.drop(parts.map((c) => c.m), [dark, seam]));
  }

  /**
   * A crescent cut of light at (x, y, z) that sweeps `sweep` radians round its centre over `life` s as it
   * fades: the skill's edge colour with a white-hot core inside it. yaw turns the plane it lies in (by
   * default it faces along +z); pitch tips that plane (-PI/2 lays it flat, sweeping round the centre);
   * tilt is where in the plane the sweep starts. through: shift it so the arc itself, halfway through its
   * sweep, passes through (x, y, z) rather than circling it. delay holds it back a moment.
   */
  cut(x, y, z, { yaw = 0, pitch = 0, tilt = 0, size = 2, edge, core = 0xffffff, life = 0.3, sweep = 1.4, delay = 0, through = false } = {}) {
    const group = new THREE.Group(), spin = new THREE.Group(), edgeMat = glow(edge, 0.9), coreMat = additive(core, 0.9);
    const outer = new THREE.Mesh(crescentGeometry, edgeMat), inner = new THREE.Mesh(crescentGeometry, coreMat);
    inner.scale.setScalar(0.88);
    inner.position.z = 0.02;
    outer.renderOrder = 11;
    inner.renderOrder = 12;
    spin.add(outer, inner);
    group.add(spin);
    group.position.set(x, y, z);
    group.rotation.set(pitch, yaw, 0, 'YXZ');
    if (through) {
      const mid = tilt + sweep * 0.6;
      group.position.sub(new THREE.Vector3(Math.cos(mid), Math.sin(mid), 0).multiplyScalar(0.81 * size).applyEuler(group.rotation));
    }
    group.visible = false;
    this.scene.add(group);
    this.play(life + delay, (age) => {
      const k = Math.max(0, age - delay) / life;
      group.visible = age >= delay;
      spin.rotation.z = tilt + sweep * (1 - (1 - k) ** 3);
      group.scale.setScalar(size * (0.9 + 0.15 * k));
      edgeMat.opacity = 0.9 * (1 - k * k);
      coreMat.opacity = 0.9 * (1 - k) ** 2;
    }, () => {
      this.scene.remove(group);
      edgeMat.dispose();
      coreMat.dispose();
    });
  }

  // Slabs of the ground heave up in a ring r round (x, z), and sink again.
  slabs(x, z, r, n, hex) {
    const stone = stoneOf(hex), list = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4, d = r * (0.8 + Math.random() * 0.4), sx = x + Math.cos(a) * d, sz = z + Math.sin(a) * d;
      if (this.blocksView(sx, sz)) continue;
      const base = this.y(sx, sz), h = 0.5 + Math.random() * 0.8, m = this.mesh(shardGeometry, stone);
      m.scale.set(0.6 + Math.random() * 0.4, h, 0.35 + Math.random() * 0.3);
      m.quaternion.setFromAxisAngle(new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), -(0.2 + Math.random() * 0.35)); // tipped away from the centre
      m.position.set(sx, base - h, sz);
      list.push({ m, base, h });
    }
    this.play(1.8, (age) => {
      const rise = easeOutBack(Math.min(1, age / 0.2)), sink = age > 1.2 ? Math.min(1, (age - 1.2) / 0.6) : 0;
      for (const sl of list) sl.m.position.y = sl.base - sl.h + sl.h * 0.9 * rise - sl.h * sink;
    }, () => this.drop(list.map((sl) => sl.m), [stone]));
  }

  // A soft sprite (fx-sprites.js) in hex: flat on the ground (face 'ground'), flat to the screen
  // ('camera'), or upright and turned to a yaw (a number). It swells from size to size x grow, comes in
  // at once and fades as (1 - k) ** fade; it may rise, drift ({ x, z } a second), turn (spin, radians a
  // second) or stay on a point (follow, a function). A sheet plays its
  // frames once over its life. Sprites are kept in their own list, like the bolts (see zap), so a cloud
  // of dust never ends a longer effect early; past maxPuffs the oldest goes.
  /**
   * How: Spawn a pooled-budget sprite using a shared base texture and per-instance sheet UVs.
   * Why: Concurrent sheets must each advance independently.
   * Benefits: Both particle packs use the same lifetime, blending and cleanup as existing sprites.
   * @param {string} name
   * @param {number} x
   * @param {number} y
   * @param {number} z
   * @param {Object} [options]
   * @returns {Object} The live sprite and its animation state.
   */
  sprite(name, x, y, z, { hex = 0xffffff, size = 1, grow = 1, life = SHEETS[name]?.life ?? 0.6, opacity = 0.85, face = 'camera', turn = 0, spin = 0, rise = 0, drift = null, follow = null, fade = 1.2, add = false, order = 6, delay = 0, mirror = false } = {}) {
    while (this.puffs.length >= this.maxPuffs) this.dropPuff(this.puffs[0]);
    const sheet = SHEETS[name], base = fxTexture(name), map = sheet ? base.clone() : base;
    if (sheet) map.repeat.set(1 / sheet.cols, 1 / sheet.rows);
    const mat = new THREE.MeshBasicMaterial({ map, color: hex, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
    const m = new THREE.Mesh(spriteGeometry, mat);
    if (sheet?.pixel) m.name = name;
    m.renderOrder = order;
    if (face === 'ground') m.rotation.set(-Math.PI / 2, 0, turn);
    else if (typeof face === 'number') m.rotation.set(0, face, turn, 'YXZ');
    this.scene.add(m);
    const pf = { m, mat, map: sheet ? map : null, sheet, age: -delay, life, size, grow, opacity, face, turn, spin, rise, drift, follow, fade, x, y, z, mirror };
    this.puffs.push(pf);
    this.stepPuff(pf, 0);
    return pf;
  }

  /**
   * How: Advance transform, fade and sheet UVs, applying the artist's aspect ratio and pivot.
   * Why: Stretching rectangular sheets or centering a hand-anchored cut misplaces the effect.
   * Benefits: Animated arcs and glyphs stay anchored as their frames change.
   * @param {Object} pf
   * @param {number} dt
   * @returns {void}
   */
  stepPuff(pf, dt) {
    const m = pf.m;
    pf.age += dt;
    m.visible = pf.age >= 0;
    if (!m.visible) return;
    const k = Math.min(1, pf.age / pf.life), at = pf.follow?.();
    if (at) m.position.set(at.x, at.y, at.z);
    else m.position.set(pf.x + (pf.drift?.x ?? 0) * pf.age, pf.y + pf.rise * pf.age, pf.z + (pf.drift?.z ?? 0) * pf.age);
    const width = pf.size * (1 + (pf.grow - 1) * (1 - (1 - k) ** 2));
    const height = width * (pf.sheet?.aspect ?? 1), sign = pf.mirror ? -1 : 1;
    m.scale.set(width * sign, height, width);
    if (pf.face === 'camera') {
      if (this.camera) m.quaternion.copy(this.camera.quaternion);
      m.rotateZ(pf.turn + pf.spin * pf.age);
    } else m.rotation.z = pf.turn + pf.spin * pf.age;
    pf.mat.opacity = pf.opacity * Math.min(1, pf.age / 0.06) * (1 - k) ** pf.fade;
    if (pf.sheet) {
      const { cols, rows, frames, pivot, firstFrame = 0 } = pf.sheet;
      // Projectile impact sheets start after the incoming flight, which the 3D shot already shows.
      const f = Math.min(frames - 1, firstFrame + Math.floor(k * (frames - firstFrame)));
      pf.map.offset.set((f % cols) / cols, 1 - (Math.floor(f / cols) + 1) / rows);
      if (pivot) {
        m.translateX((0.5 - pivot[0]) * width * sign);
        m.translateY((pivot[1] - 0.5) * height);
      }
    }
  }

  dropPuff(pf) {
    this.scene.remove(pf.m);
    pf.mat.dispose();
    pf.map?.dispose();
    const i = this.puffs.indexOf(pf);
    if (i >= 0) this.puffs.splice(i, 1);
  }

  // Dust thrown up in a ring r round (x, y, z), turning outward: puffs of it swelling as they roll out,
  // grit among them. hex: the colour of the dust.
  dust(x, y, z, r, n = 12, hex = 0xb8a890) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.3, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (i % 2) this.sparks.one('swirl', px, y + 0.2, pz, hex, { vx: Math.cos(a) * 2.2, vy: 0.8 + Math.random(), vz: Math.sin(a) * 2.2, life: 0.9, size: 0.7 + Math.random() * 0.4, spin: 3 });
      else if (!this.blocksView(px, pz)) this.sprite('puff', px, y + 0.45, pz, { hex, size: 0.9 + Math.random() * 0.5, grow: 2, life: 0.8 + Math.random() * 0.3, opacity: 0.7, rise: 0.5, drift: { x: Math.cos(a) * 1.8, z: Math.sin(a) * 1.8 } });
    }
  }

  // A shockwave over the ground: a soft bright ring racing out from r0 to r, and dust thrown out behind it.
  shockRing(x, y, z, r, hex, { life = 0.4, dust = 0xb8a890, r0 = 0.3 } = {}) {
    this.sprite('ring', x, y + 0.14, z, { face: 'ground', hex, size: r0 * 2, grow: r / Math.max(0.1, r0), life, opacity: 0.9, fade: 1.5, order: 5 });
    if (dust != null) this.sprite('smoke_ring', x, y + 0.2, z, { face: 'ground', hex: dust, size: r * 0.6, grow: 2.4, life: life * 2.2, opacity: 0.7, turn: Math.random() * 6, spin: 0.4, order: 4 });
  }

  // Rings that rise from the caster's feet over their head, narrowing and fading, one after another.
  risingRings(colours, size, height, life) {
    const p = this.game.player, mats = colours.map((hex) => glow(hex, 0.85)), rings = mats.map((m) => this.mesh(ringGeometry, m));
    for (const m of rings) m.visible = false;
    this.play(life + 0.15 * (colours.length - 1), (age) => {
      const y = p.y ?? this.y(p.x, p.z);
      rings.forEach((m, i) => {
        const k = Math.min(1, Math.max(0, (age - i * 0.15) / life));
        m.visible = age >= i * 0.15;
        m.position.set(p.x, y + 0.1 + height * (1 - (1 - k) ** 2), p.z);
        m.scale.setScalar(size * (1.2 - 0.6 * k));
        mats[i].opacity = 0.85 * (1 - k);
      });
    }, () => this.drop(rings, mats));
  }

  /**
   * Layer two transparent seals so callers can turn the lettering independently
   * of the dial. Shared textures keep even a large ground seal to two draws.
   * @param {{edge:number, accent:number}} L Spell colours
   * @returns {{group:THREE.Group, inner:THREE.Group, mats:THREE.MeshBasicMaterial[]}}
   */
  runeCircle(L) {
    const group = new THREE.Group(), inner = new THREE.Group();
    const dial = this.sealLayer('dial', L.edge, 0.7);
    const glyphs = this.sealLayer('glyphs', L.accent, 0.6);
    inner.add(glyphs);
    group.add(dial, inner);
    return { group, inner, mats: [dial.material, glyphs.material] };
  }

  /**
   * Tint white linework with normal blending so it stays coloured in daylight.
   * @param {string} name Shared texture
   * @param {number} color Spell tint
   * @param {number} opacity Initial alpha
   * @returns {THREE.Mesh} Ground plane with unit radius
   */
  sealLayer(name, color, opacity) {
    const material = glow(color, opacity);
    material.map = fxTexture(name);
    const layer = new THREE.Mesh(flatGeometry, material);
    layer.name = 'cast-' + name;
    layer.scale.setScalar(2);
    layer.renderOrder = 5;
    return layer;
  }

  // ---- the sky dive (a double tap of Space in flight: Game.soarDropping) ----

  // The dive begins: a flash and a star where the flyer turns over, a ring thrown out across the sky,
  // lightning down through them to the ground, and a seal of runes lit on the ground they will strike.
  diveStart(d) {
    if (this.dive) this.diveEnd();
    const L = d.fire ? DIVE_LOOKS.fire : DIVE_LOOKS.sky, calm = this.reduceFlash;
    const seal = this.runeCircle(L);
    seal.group.position.set(d.x, (d.floor ?? this.y(d.x, d.z)) + 0.16, d.z);
    this.scene.add(seal.group);
    this.dive = { L, t: 0, ringT: 0, n: 0, seal };
    this.flash(d.x, d.y + 1, d.z, L.edge, calm ? 1.4 : 2.4, 0.3);
    if (!calm) this.starFlare(d.x, d.y + 1, d.z, L.accent, 1.3, 0.5);
    this.ring(d.x, d.z, 5, L.core, 0.4, d.y + 0.6);
    this.ring(d.x, d.z, 7.5, L.edge, 0.55, d.y + 0.6);
    const at = new THREE.Vector3(d.x, d.y + 1, d.z);
    for (let i = 0, n = calm ? 1 : 2; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      this.zap(new THREE.Vector3(d.x + Math.cos(a) * 9, d.y + 24, d.z + Math.sin(a) * 9), at, L.bolt, L.boltCore, { thick: 0.3, spread: 3, life: 0.28, segs: 9 });
    }
    if (Number.isFinite(d.floor)) this.zap(at, new THREE.Vector3(d.x, d.floor, d.z), L.bolt, L.boltCore, { thick: 0.16, spread: 2.2, life: 0.22, segs: 9 });
  }

  // While the dive lasts: rings left in the air under the flyer, who falls through them like a tunnel,
  // streaks of light rushing up past, a crackle of lightning off the body, and the seal on the ground
  // below growing and brightening as they near it.
  updateDive(dt) {
    const g = this.game, p = g.player;
    if (!g.soarDropping) {
      if (this.dive) this.diveEnd();
      return;
    }
    if (!this.dive) this.diveStart({ x: p.x, y: p.y, z: p.z, fire: g.hasEffect?.('fireWalk') });
    const D = this.dive, L = D.L, floor = this.y(p.x, p.z), near = 1 - Math.min(1, Math.max(0, p.y - floor) / 36);
    D.t += dt;
    D.seal.group.position.set(p.x, floor + 0.16, p.z);
    D.seal.group.scale.setScalar(2.4 + 2.6 * near);
    D.seal.group.rotation.y += dt * 0.9;
    D.seal.inner.rotation.y -= dt * 2.6;
    D.seal.mats[0].opacity = 0.3 + 0.55 * near;
    D.seal.mats[1].opacity = 0.25 + 0.5 * near;
    D.ringT -= dt;
    while (D.ringT <= 0) {
      D.ringT += 0.075;
      // two fine rings at a time, one inside the other, white within the skill's colour
      const below = p.y - 5 - Math.random() * 2, wide = D.n++ % 2 ? 1.25 : 1;
      for (const [r, hex, life] of [[2.2 * wide, L.core, 0.34], [3.5 * wide, L.edge, 0.4], [5 * wide, L.accent, 0.46]]) {
        this.ring(p.x, p.z, r, hex, life, below);
        const m = this.rings[this.rings.length - 1].mesh;
        m.geometry = thinRingGeometry;
        m.renderOrder = 9;
      }
    }
    for (let i = Math.random() < dt * 60 ? 2 : 0; i > 0; i--) {
      const a = Math.random() * Math.PI * 2, r = 1.3 + Math.random() * 3.2;
      this.sprite('streak', p.x + Math.cos(a) * r, p.y - 3 + Math.random() * 5, p.z + Math.sin(a) * r, { hex: i % 2 ? L.core : L.edge, size: 2.2 + Math.random() * 2.4, life: 0.2, opacity: 0.75, rise: 22, fade: 1, add: i % 2 === 1, order: 8 });
    }
    if (!this.reduceFlash && Math.random() < dt * 9) {
      const a = Math.random() * Math.PI * 2, r = 1.5 + Math.random() * 2.5;
      this.zap(new THREE.Vector3(p.x, p.y + 1, p.z), new THREE.Vector3(p.x + Math.cos(a) * r, p.y + 2.5 + Math.random() * 3, p.z + Math.sin(a) * r), L.bolt, L.boltCore, { thick: 0.09, life: 0.12, segs: 5 });
    }
  }

  // The dive is over (landed, or flight ended some other way): the seal goes with it.
  diveEnd() {
    const seal = this.dive?.seal;
    this.dive = null;
    if (!seal) return;
    this.scene.remove(seal.group);
    for (const m of seal.mats) m.dispose();
  }

  // The dive lands: a white flash and a four-point star, a column of light back up the way they came,
  // the seal flaring wide on the ground and turning as it fades, a dome of force swelling out, a
  // shockwave and dust, lightning crawling out over the ground, and blocks of light thrown up.
  diveImpact(d) {
    const L = d.fire ? DIVE_LOOKS.fire : DIVE_LOOKS.sky, calm = this.reduceFlash, s = this.sparks;
    const x = d.x, z = d.z, y = d.y ?? this.y(x, z), R = d.radius ?? 3.4;
    this.flash(x, y + 0.9, z, L.core, calm ? R * 0.5 : R * 0.95, 0.32);
    if (!calm) this.starFlare(x, y + 1.3, z, L.accent, R * 0.42, 0.65);
    this.groundFlash(x, y, z, R * 1.3, L.core, 0.3);
    this.beam(x, y, z, 0.85, 30, L.edge, 0.6, L.core, 0.5);
    this.shockRing(x, y, z, R * 1.9, L.edge, { dust: d.wet ? 0xb8f4ff : L.dust });
    this.shockwall(x, y, z, R * 1.5, L.accent, 0.45, 1.2);
    this.ring(x, z, R * 1.2, L.core, 0.4, y);
    this.ring(x, z, R * 2.1, L.edge, 0.6, y);
    // the seal, struck: wide at once, turning, gone in a second
    const seal = this.runeCircle(L);
    seal.group.position.set(x, y + 0.18, z);
    this.scene.add(seal.group);
    // the dome of force
    const domeMat = glow(L.accent, 0.3), rimMat = glow(L.core, 0.5);
    const dome = this.mesh(domeGeometry, domeMat), rim = this.mesh(ringGeometry, rimMat);
    dome.position.set(x, y, z);
    rim.position.set(x, y + 0.2, z);
    dome.renderOrder = 6;
    this.play(0.95, (age, dt) => {
      const k = age / 0.95, e = 1 - (1 - Math.min(1, age / 0.5)) ** 3;
      seal.group.scale.setScalar(R * (1.1 + 0.5 * e));
      seal.group.rotation.y += dt * 1.4;
      seal.inner.rotation.y -= dt * 4;
      seal.mats[0].opacity = 0.9 * (1 - k) ** 1.5;
      seal.mats[1].opacity = 0.8 * (1 - k) ** 1.5;
      dome.scale.set(R * 1.45 * e, R * 1.1 * e, R * 1.45 * e);
      rim.scale.setScalar(R * 1.45 * e);
      domeMat.opacity = 0.3 * (1 - Math.min(1, age / 0.6)) ** 1.3;
      rimMat.opacity = 0.5 * (1 - Math.min(1, age / 0.6));
    }, () => {
      this.scene.remove(seal.group);
      this.drop([dome, rim], [domeMat, rimMat, ...seal.mats]);
    });
    const from = new THREE.Vector3(x, y + 0.35, z);
    for (let i = 0, n = calm ? 3 : 7; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5, r = R * (1.2 + Math.random() * 0.8), ex = x + Math.cos(a) * r, ez = z + Math.sin(a) * r;
      this.zap(from, new THREE.Vector3(ex, this.y(ex, ez) + 0.25, ez), i % 2 ? L.bolt : L.accent, L.boltCore, { thick: 0.13, spread: 0.9, life: 0.2 + Math.random() * 0.15, segs: 6 });
    }
    s.burst(x, y + 0.4, z, L.core, 30, R * 1.7);
    s.burst(x, y + 0.6, z, L.accent, 16, R * 1.3);
    s.rise(x, y + 0.2, z, L.edge, 12, R * 0.8, 3.2);
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2, r = R * (0.4 + Math.random() * 0.9);
      this.sprite('sparkle', x + Math.cos(a) * r, y + 0.8 + Math.random() * 2.2, z + Math.sin(a) * r, { hex: i % 2 ? L.core : L.accent, size: 0.7 + Math.random() * 0.7, life: 0.5 + Math.random() * 0.3, rise: 1.2, spin: 2, add: i % 2 === 1, order: 12, delay: Math.random() * 0.2 });
    }
    if (!d.wet) this.rubble(x, y, z, 4, 5);
  }

  // ---- each skill's own look, from what its description says it does ----

  /**
   * How: Add a short pixel effect at the caster or dash origin on a successful cast.
   * Why: Fast moves and staged spells need a readable cue even before an impact or zone appears.
   * Benefits: Skill-specific sprites respect the existing effect budget and reduce-flashing setting.
   * @param {Object} d The skill event from Actives.cast.
   * @param {[string, string]} [effect] Override for a separate skill phase.
   * @returns {void}
   */
  pixelCast(d, effect = skillPixelEffect(d)) {
    if (!effect) return;
    const [name, anchor] = effect;
    const p = this.game.player, dx = d.dx ?? 0, dz = d.dz ?? 0;
    let x = d.x ?? p.x, y = d.y ?? p.y, z = d.z ?? p.z;
    let lift = 1.05, size = 2.1, face = 'camera', mirror = false;
    if (anchor === 'origin') {
      x = d.fx ?? x; y = d.fy ?? y; z = d.fz ?? z;
      lift = 0.15;
    } else if (anchor === 'forward') {
      x += dx * 0.9; z += dz * 0.9;
      size = 2.5;
      if (this.camera && name.startsWith('pixel-')) {
        screenRight.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
        mirror = screenRight.x * dx + screenRight.z * dz < 0;
      }
    } else if (anchor === 'feet' || anchor === 'ground') {
      lift = 0.14;
      if (anchor === 'ground') {
        face = 'ground';
        size = 3.3;
      }
    }
    const life = Math.min(SHEETS[name].life, 0.95);
    this.sprite(name, x, (y ?? this.y(x, z)) + lift, z, {
      face, mirror, size, life, fade: 0.4, opacity: this.reduceFlash ? 0.48 : 0.85, order: 9,
    });
  }

  // What a cast shows at once, by kind and skill. Returns false for a skill with no look of its own
  // here: the general rings and sparks in event() are drawn for it instead.
  castFx(d) {
    const L = artOf(d), p = this.game.player;
    // Gravity Crush: a circle of gravity drawn under the caster as the crush is called down
    if (d.look === 'crush') this.castCircle(ARTS.crush, 1.1);
    switch (d.kind) {
      case 'heal': this.healFx(d, L); return true;
      case 'phoenix': if (d.id === 'phoenix_heart') this.phoenixFx(L); else this.phoenixRise(ARTS.phoenix); return true;
      case 'dash': this.dashFx(L); return true;
      case 'blink': this.blinkFx(d, L); return true;
      case 'warp': this.warpFx(d, L); return true;
      case 'volley': this.volleyFx(d, L); return true;
      case 'mark': this.markFx(d, L); return true;
      case 'strike': return true; // drawn where the blow lands (the 'skillstrike' event)
      case 'flash_step': this.flash(d.fx ?? p.x, (d.fy ?? p.y ?? 0) + 1.1, d.fz ?? p.z, L.edge, 1.6, 0.3); return true; // where it left; the path and the cuts follow
      case 'burst': return this.novaFx(d, L);
      case 'decree': case 'heaven_cleave': case 'nova': case 'judgment': case 'slam': case 'rift': return true; // drawn by beat (the 'rite' events)
      case 'arrow_shot': return true; // drawn as it is loosed (the 'pierceshot' event)
      case 'stillworld': return true; // drawn where it struck (the 'skillstruck' event)
      case 'buff': case 'ward': return this.buffFx(d, L);
      default: return false;
    }
  }

  // Mend: two rings of green light rise from the feet over the head, narrowing, inside a faint column, and
  // motes rise. Rally (health over time, and all the energy back at once) adds a gold ring thrown out
  // over the ground and gold sparks winding up round the caster.
  healFx(d, L) {
    const p = this.game.player, s = this.sparks, y = p.y ?? this.y(p.x, p.z);
    this.risingRings([L.edge, L.accent], 0.9, 2.5, 0.9);
    this.sprite('halo_ring', p.x, y + 0.12, p.z, { face: 'ground', hex: L.edge, size: 1.2, grow: 2.6, life: 0.7, opacity: 0.8, order: 5 });
    const colMat = glow(L.edge, 0.22), col = this.mesh(pillarGeometry, colMat);
    col.scale.set(0.75, 0.01, 0.75);
    this.play(0.9, (age) => {
      const k = age / 0.9;
      col.position.set(p.x, (p.y ?? y) - 0.05, p.z);
      col.scale.set(0.75 + k * 0.2, 2.8 * Math.min(1, age * 6), 0.75 + k * 0.2);
      colMat.opacity = 0.22 * (1 - k);
    }, () => this.drop([col], [colMat]));
    s.rise(p.x, y + 0.1, p.z, L.edge, 16, 0.8, 2.8);
    s.rise(p.x, y + 0.3, p.z, L.core, 8, 0.45, 2.2);
    if (d.id !== 'rally') return;
    this.ring(p.x, p.z, 3.2, L.accent, 0.6, y);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      s.one('square', p.x + Math.cos(a) * 0.9, y + 0.2, p.z + Math.sin(a) * 0.9, L.accent, { vx: -Math.sin(a) * 2.4, vy: 3 + Math.random() * 2, vz: Math.cos(a) * 2.4, life: 0.8, size: 0.2, spin: 8 });
    }
  }

  // Phoenix heart: rings of fire climb the caster and break into embers over their head, flames curl up
  // round them and a ring of fire spreads. While it holds, the aura's embers show it is there.
  phoenixFx(L) {
    const p = this.game.player, s = this.sparks, y = p.y ?? this.y(p.x, p.z);
    this.risingRings([L.edge, L.accent, L.edge], 1.0, 2.6, 0.7);
    this.ring(p.x, p.z, 2.6, L.edge, 0.6, y);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.random() * 0.4, fx = p.x + Math.cos(a) * 1.1, fz = p.z + Math.sin(a) * 1.1;
      if (!this.blocksView(fx, fz)) this.sprite('flame_jet', fx, y + 0.9, fz, { hex: i % 2 ? L.accent : L.edge, size: 1.6, grow: 1.3, life: 0.55, opacity: 0.9, rise: 1.5, delay: i * 0.05, order: 7 });
    }
    for (let i = 0; i < 22; i++) {
      const a = Math.random() * Math.PI * 2, r = 0.5 + Math.random() * 0.5;
      s.one('swirl', p.x + Math.cos(a) * r, y + Math.random() * 1.2, p.z + Math.sin(a) * r, [L.edge, L.accent, L.core][i % 3], { vx: -Math.sin(a) * 1.4, vy: 2.5 + Math.random() * 2, vz: Math.cos(a) * 1.4, life: 0.8 + Math.random() * 0.4, size: 0.3 + Math.random() * 0.25, spin: 6 });
    }
    this.play(0.85, () => {}, () => s.burst(p.x, (p.y ?? y) + 2.8, p.z, L.accent, 18, 3.4));
  }

  // Phoenix heart (or Unbroken) saves the caster from fainting: a pillar of fire, a wall of flame thrown
  // out round them, and wings of fire that open from their back and fade.
  phoenixRise(L) {
    const p = this.game.player, s = this.sparks, y = p.y ?? this.y(p.x, p.z);
    this.beam(p.x, y, p.z, 1.3, 16, L.edge, 0.9, L.core, 0.4);
    this.shockwall(p.x, y, p.z, 5.5, L.edge, 0.55, 1.4);
    this.shockRing(p.x, y, p.z, 6, L.edge, { life: 0.55, dust: 0x5a4636 });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2, fx = p.x + Math.cos(a) * 2.4, fz = p.z + Math.sin(a) * 2.4;
      if (!this.blocksView(fx, fz)) this.sprite('flame_jet', fx, y + 1.2, fz, { hex: i % 2 ? L.accent : L.edge, size: 2.4, grow: 1.4, life: 0.7, opacity: 0.95, rise: 2.5, delay: 0.04 * (i % 3), order: 7 });
    }
    this.ring(p.x, p.z, 4, L.accent, 0.6, y);
    this.ring(p.x, p.z, 6, L.edge, 0.85, y);
    s.burst(p.x, y + 1, p.z, L.accent, 30, 6);
    s.rise(p.x, y + 0.2, p.z, L.core, 18, 1.2, 4);
    this.wings(L, 1.3);
    this.game.emit('tremor', { intensity: 0.35, x: p.x, z: p.z, source: 'skill' });
  }

  // Wings of fire, flat to the screen, opening from the caster's back. Each is a row of feathers hung
  // from the arm of the wing, the inner ones pointing down and the outer ones swept out: tongues of the
  // edge and accent colours, each round a white-hot line.
  wings(L, life = 1.2) {
    const p = this.game.player, group = new THREE.Group(), featherMat = glow(L.edge, 0.85), tipMat = glow(L.accent, 0.9), lineMat = additive(L.core, 0.8);
    const halves = [-1, 1].map((side) => {
      const half = new THREE.Group();
      // the arm arches up and out to the wrist; the feathers hang close together under it, nearly straight
      // down, the outer (longest) ones swept out a little: a wing's outline, not a fan of rays
      for (let i = 0; i < 7; i++) {
        const t = i / 6, ax = 0.2 + t * 2.0, ay = 0.15 + 1.15 * Math.sin(t * Math.PI * 0.55), theta = 0.06 + t * 0.42, len = 0.75 + t * 1.05;
        for (const [m, w, order, share] of [[i % 2 ? tipMat : featherMat, 0.62, 11, 1], [lineMat, 0.07, 12, 0.8]]) {
          const f = new THREE.Mesh(spikeGeometry, m);
          f.position.set(ax, ay, 0);
          f.rotation.z = Math.PI + theta; // points down and out, more so toward the tip
          f.scale.set(w, len * share, 1);
          f.renderOrder = order;
          half.add(f);
        }
      }
      half.userData.side = side;
      group.add(half);
      return half;
    });
    group.scale.setScalar(0.01);
    this.scene.add(group);
    this.play(life, (age) => {
      const open = easeOutBack(Math.min(1, age / 0.28)), fade = Math.max(0, (age - life * 0.5) / (life * 0.5));
      group.position.set(p.x, (p.y ?? this.y(p.x, p.z)) + 1.5, p.z);
      if (this.camera) group.quaternion.copy(this.camera.quaternion);
      group.scale.set(1, 0.6 + 0.4 * open, 1);
      for (const half of halves) half.scale.set(half.userData.side * Math.max(0.05, open), 1, 1);
      featherMat.opacity = 0.85 * (1 - fade);
      tipMat.opacity = 0.9 * (1 - fade);
      lineMat.opacity = 0.8 * (1 - fade) * (0.8 + Math.random() * 0.2);
    }, () => {
      this.scene.remove(group);
      for (const m of [featherMat, tipMat, lineMat]) m.dispose();
    });
  }

  // Dash: a gust disc where it starts, facing the way it goes, then a streak of wind left along the
  // way while it lasts, each piece of it thinning away.
  dashFx(L) {
    const act = this.game.actives, p = this.game.player, s = this.sparks, mat = glow(L.edge, 0.5), core = additive(L.core, 0.6), segs = [];
    const at = () => new THREE.Vector3(p.x, (p.y ?? this.y(p.x, p.z)) + 0.95, p.z);
    let last = at();
    if (act.dash) {
      this.ring(p.x, p.z, 1.3, L.edge, 0.3, last.y - 0.12);
      this.rings[this.rings.length - 1].mesh.rotation.set(Math.PI / 2, Math.atan2(act.dash.dx, act.dash.dz), 0, 'YXZ');
    }
    s.burst(p.x, last.y, p.z, L.edge, 12, 2.6);
    if (act.dash) this.sprite('puff', p.x - act.dash.dx * 0.6, last.y - 0.5, p.z - act.dash.dz * 0.6, { hex: 0xc8bca8, size: 1.1, grow: 2.2, life: 0.6, opacity: 0.6, rise: 0.4, drift: { x: -act.dash.dx * 2, z: -act.dash.dz * 2 } });
    this.play(0.6, (age) => {
      if (act.dash) {
        const now = at();
        if (now.distanceTo(last) > 0.3) {
          segs.push({ m: this.sheet(last, now, 1.2, 0.05, mat), c: this.sheet(last, now, 0.25, 0.03, core), born: age });
          last = now;
        }
      }
      for (const sg of segs) {
        const k = Math.min(1, (age - sg.born) / 0.32);
        sg.m.scale.y = Math.max(0.01, 1.2 * (1 - k));
        sg.c.scale.y = Math.max(0.01, 0.25 * (1 - k));
      }
    }, () => this.drop(segs.flatMap((sg) => [sg.m, sg.c]), [mat, core]));
  }

  // Blink: the light folds in on itself where the caster stood, a thread of light is left along the way
  // for a blink of an eye, and they come out of a flash with a ring.
  blinkFx(d, L) {
    const s = this.sparks, fy = Number.isFinite(d.fy) ? d.fy : this.y(d.fx, d.fz), ty = Number.isFinite(d.y) ? d.y : this.y(d.x, d.z);
    this.closingRing(d.fx, fy, d.fz, 1.8, L.edge, 0.3);
    this.flash(d.fx, fy + 1, d.fz, L.edge, 1.4, 0.25);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      s.one('square', d.fx + Math.cos(a) * 1.4, fy + 0.5 + Math.random(), d.fz + Math.sin(a) * 1.4, i % 2 ? L.edge : L.accent, { vx: -Math.cos(a) * 4, vz: -Math.sin(a) * 4, life: 0.3, size: 0.18, spin: 8 });
    }
    const a = new THREE.Vector3(d.fx, fy + 1, d.fz), b = new THREE.Vector3(d.x, ty + 1, d.z), len = a.distanceTo(b);
    if (len > 2.5) {
      b.lerp(a, 1.5 / len); // it stops short of the caster, out of the camera's way
      const mat = glow(L.edge, 0.6), core = additive(L.core, 0.85);
      const thread = this.sheet(a, b, 0.1, 0.1, mat), line = this.sheet(a, b, 0.04, 0.04, core);
      this.play(0.25, (age) => {
        const k = age / 0.25;
        mat.opacity = 0.6 * (1 - k);
        core.opacity = 0.85 * (1 - k);
      }, () => this.drop([thread, line], [mat, core]));
    }
    this.ring(d.x, d.z, 2, L.edge, 0.4, ty);
    s.burst(d.x, ty + 1, d.z, L.accent, 14, 2.6);
  }

  // Spatial Warp: a dark portal closes where the caster stood and a ring of space opens where they come
  // out, both facing the way they went (the pull where they land is the implosion: see implode).
  warpFx(d, L) {
    const fy = Number.isFinite(d.fy) ? d.fy : this.y(d.fx, d.fz), ty = Number.isFinite(d.y) ? d.y : this.y(d.x, d.z);
    const yaw = Math.atan2(d.x - d.fx, d.z - d.fz);
    this.portal(d.fx, fy + 1.1, d.fz, yaw, L, false);
    this.portal(d.x, ty + 1.1, d.z, yaw, L, true);
  }

  // A portal standing upright at (x, y, z), facing along yaw: a ring of the edge colour round a turning
  // ring of the accent; one that closes (left behind) also has the dark of space inside it. An opening
  // one swells and fades round the caster, with nothing inside it to hide them.
  portal(x, y, z, yaw, L, opening) {
    const group = new THREE.Group(), rimMat = glow(L.edge, 0.9), spinMat = glow(L.accent, 0.7), mats = [rimMat, spinMat];
    const rim = new THREE.Mesh(verticalRingGeometry, rimMat), turn = new THREE.Mesh(verticalRingGeometry, spinMat);
    turn.scale.setScalar(1.25);
    group.add(rim, turn);
    let hole = null;
    if (!opening) {
      const holeMat = glow(L.dark ?? 0x0a0418, 0.85);
      hole = new THREE.Mesh(flareDiscGeometry, holeMat);
      hole.scale.setScalar(0.78);
      hole.renderOrder = 6;
      group.add(hole);
      mats.push(holeMat);
    }
    rim.renderOrder = turn.renderOrder = 7;
    group.position.set(x, y, z);
    group.rotation.y = yaw;
    group.scale.setScalar(0.01);
    this.scene.add(group);
    const life = 0.6;
    this.play(life, (age) => {
      const k = age / life, size = opening ? 1.7 * easeOutBack(Math.min(1, k * 3)) * (1 + k * 0.2) : 1.4 * (1 - k * k);
      group.scale.setScalar(Math.max(0.01, size));
      turn.rotation.z = age * 9;
      rimMat.opacity = 0.9 * (opening ? 1 - k : 1);
      spinMat.opacity = 0.7 * (opening ? 1 - k : 1);
      if (hole) hole.material.opacity = 0.85 * (1 - k * 0.5);
    }, () => {
      this.scene.remove(group);
      for (const m of mats) m.dispose();
    });
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2, r = 1.2;
      const ox = Math.cos(a) * r * Math.cos(yaw), oz = -Math.cos(a) * r * Math.sin(yaw), oy = Math.sin(a) * r;
      this.sparks.one('square', x + ox, y + oy, z + oz, i % 2 ? L.edge : L.accent, { vx: (opening ? 1 : -1) * ox * 3, vy: (opening ? 1 : -1) * oy * 3, vz: (opening ? 1 : -1) * oz * 3, life: 0.35, size: 0.2, spin: 8 });
    }
  }

  // Volley: a fan of golden streaks leaps from the bow along the arrows' ways as they are loosed.
  volleyFx(d, L) {
    const n = atRank(NODE[d.id]?.active?.arrows ?? 5, d.rank ?? 1), y = (Number.isFinite(d.y) ? d.y : this.y(d.x, d.z)) + 1.3;
    let ux = (d.tx ?? d.x) - d.x, uz = (d.tz ?? d.z) - d.z;
    if (Math.hypot(ux, uz) < 0.5) [ux, uz] = [d.dx ?? 0, d.dz ?? 1];
    const base = Math.atan2(uz, ux), mat = glow(L.edge, 0.8), core = additive(L.core, 0.9), parts = [];
    for (let i = 0; i < n; i++) {
      const t = base + (i - (n - 1) / 2) * 0.09, dir = new THREE.Vector3(Math.cos(t), 0.05, Math.sin(t));
      const a = new THREE.Vector3(d.x + dir.x * 0.9, y, d.z + dir.z * 0.9), b = a.clone().addScaledVector(dir, 3.2);
      parts.push({ o: this.sheet(a, b, 0.08, 0.08, mat), c: this.sheet(a, b, 0.03, 0.03, core), dir });
    }
    this.ring(d.x, d.z, 1.3, L.edge, 0.3, y - 1.3);
    this.sparks.burst(d.x + Math.cos(base), y, d.z + Math.sin(base), L.accent, 10, 3);
    this.play(0.22, (age, dt) => {
      const k = age / 0.22;
      for (const pt of parts) for (const m of [pt.o, pt.c]) m.position.addScaledVector(pt.dir, dt * 16);
      mat.opacity = 0.8 * (1 - k);
      core.opacity = 0.9 * (1 - k);
    }, () => this.drop(parts.flatMap((pt) => [pt.o, pt.c]), [mat, core]));
  }

  // Hunter's mark: a red sight closes on the creature marked, with a flash; the sight then hangs over it
  // while the mark lasts (see sight).
  markFx(d, L) {
    const e = (this.game.enemies ?? []).filter((m) => m.mark).sort((m, n) => Math.hypot(m.x - d.tx, m.z - d.tz) - Math.hypot(n.x - d.tx, n.z - d.tz))[0];
    if (!e) return;
    const y = e.y ?? this.y(e.x, e.z), h = hitBodyOf(e.kind).h;
    this.sprite('target-mark', e.x, y + h * 0.65, e.z, {
      size: Math.max(1.8, h), life: 0.65, opacity: this.reduceFlash ? 0.48 : 0.85, order: 9,
    });
    this.closingRing(e.x, y, e.z, Math.max(2.5, h), L.edge, 0.35);
    this.flash(e.x, y + h * 0.6, e.z, L.edge, 1.4, 0.3);
    this.sparks.burst(e.x, y + h + 0.5, e.z, L.edge, 12, 2);
  }

  // A burst round the caster, by skill. Returns false for one drawn elsewhere (Stillness, the Decree).
  novaFx(d, L) {
    const p = this.game.player, y = p.y ?? this.y(p.x, p.z), r = d.r || 4;
    switch (d.look) {
      case 'blossom': this.blossomSpin(p.x, y, p.z, r, L); return true;
      case 'whirlwind': this.whirlwind(p.x, y, p.z, r, L); return true;
      case 'ground_slam': this.groundSlam(p.x, y, p.z, r, L); return true;
      case 'frost': this.frostNova(p.x, y, p.z, r, L); return true;
      case 'ss_nova': this.cataclysm(p.x, y, p.z, r, L); return true;
      case 'astral': this.astralNova(p.x, y, p.z, r, L); return true;
      case 'hunt': this.huntersWave(p.x, y, p.z, r, L); return true;
      default: return false;
    }
  }

  // Whirlwind: two blade arcs whirl twice round the caster at the waist, steel-white inside the warrior's
  // red, flinging sparks off along their path; dust is kicked up in a ring.
  whirlwind(x, y, z, r, L) {
    const s = this.sparks, start = Math.random() * Math.PI * 2;
    for (let i = 0; i < 2; i++) this.cut(x, y + 0.9 + i * 0.25, z, { pitch: -Math.PI / 2, tilt: start + i * Math.PI, size: r * 0.9, edge: L.edge, core: L.core, life: 0.45, sweep: Math.PI * 4, delay: i * 0.04 });
    this.sprite('twirl', x, y + 0.12, z, { face: 'ground', hex: L.accent, size: r * 1.6, grow: 1.3, life: 0.6, opacity: 0.75, spin: -14, order: 5 });
    this.shockRing(x, y, z, r, L.edge, { life: 0.4, dust: null });
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2, rr = r * 0.85;
      // flung off along the turn (the arcs turn clockwise seen from above)
      s.one('square', x + Math.cos(a) * rr, y + 1, z + Math.sin(a) * rr, i % 3 ? L.accent : L.edge, { vx: Math.sin(a) * 7 + Math.cos(a) * 2, vy: 1 + Math.random() * 2, vz: -Math.cos(a) * 7 + Math.sin(a) * 2, life: 0.4, size: 0.18, gravity: 8, spin: 9 });
    }
    this.dust(x, y, z, r * 0.7, 10);
  }

  // Ground slam: the ground cracks out from the caster's feet, glowing in its depths; slabs heave up, a
  // wall of dust and force spreads to the edge of its reach, rock is flung and the ground shakes.
  groundSlam(x, y, z, r, L) {
    this.cracks(x, z, 7, r * 1.05, L.edge, 2.2);
    this.shockwall(x, y, z, r * 1.1, L.accent, 0.45, 1.1);
    this.groundFlash(x, y, z, r * 0.6, L.edge, 0.35);
    this.shockRing(x, y, z, r * 1.2, L.edge, { life: 0.45, dust: 0x9a8a70 });
    this.ring(x, z, r * 1.3, 0x5a4636, 0.7, y);
    this.slabs(x, z, r * 0.6, 8, 0x8a8073);
    this.rubble(x, y, z, 10, 5);
    this.dust(x, y, z, r * 0.8, 14);
    this.game.emit('tremor', { intensity: 0.6, x, z, source: 'skill' });
  }

  // Frost nova: ice spears burst out of the ground in a front racing from the caster to the edge of its
  // reach, frost spreading over the ground behind it; snow is flung out, then the spears shatter.
  frostNova(x, y, z, r, L) {
    const s = this.sparks, ice = glow(0xd8f6ff, 0.9), deep = glow(L.accent, 0.6), frostMat = glow(0xe6f8ff, 0.3);
    const floor = this.mesh(discGeometry, frostMat), spikes = [];
    floor.position.set(x, y + 0.06, z);
    floor.scale.setScalar(0.1);
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2, d = r * (0.25 + 0.75 * Math.sqrt(Math.random())), sx = x + Math.cos(a) * d, sz = z + Math.sin(a) * d;
      if (this.blocksView(sx, sz)) continue;
      const base = this.y(sx, sz), m = this.mesh(shardGeometry, i % 3 ? ice : deep);
      m.position.set(sx, base - 0.1, sz);
      m.quaternion.setFromAxisAngle(new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), -(0.25 + Math.random() * 0.35)); // leaning outward
      m.scale.set(0.22 + Math.random() * 0.2, 0.01, 0.22 + Math.random() * 0.2);
      spikes.push({ m, d, h: (0.6 + Math.random() * 1.2) * (1.2 - (0.5 * d) / r), t0: -1, x: sx, z: sz, base });
    }
    this.ring(x, z, r, L.edge, 0.5, y);
    this.ring(x, z, r * 0.6, L.core, 0.35, y);
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2;
      s.one(i % 2 ? 'square' : 'swirl', x + Math.cos(a) * 0.6, y + 0.4, z + Math.sin(a) * 0.6, i % 3 ? 0xffffff : L.edge, { vx: Math.cos(a) * r * 2.2, vy: 0.8 + Math.random(), vz: Math.sin(a) * r * 2.2, life: 0.45, size: 0.25, spin: 6 });
    }
    const RUN = 0.28, SHATTER = 1.0;
    let shattered = false;
    this.play(1.7, (age) => {
      const front = (age / RUN) * r, melt = age > SHATTER ? Math.min(1, (age - SHATTER) / 0.4) : 0;
      floor.scale.setScalar(Math.max(0.1, Math.min(r, front)));
      frostMat.opacity = 0.3 * Math.min(1, Math.max(0, (1.7 - age) / 0.6));
      for (const sp of spikes) {
        if (front < sp.d) continue;
        if (sp.t0 < 0) sp.t0 = age;
        sp.m.scale.y = Math.max(0.01, sp.h * easeOutBack(Math.min(1, (age - sp.t0) / 0.14)) * (1 - melt));
      }
      if (age > SHATTER && !shattered) {
        shattered = true;
        for (const sp of spikes) if (Math.random() < 0.5) s.burst(sp.x, sp.base + sp.h * 0.6, sp.z, 0xe6f8ff, 3, 2.4);
      }
      ice.opacity = 0.9 * (1 - melt);
      deep.opacity = 0.6 * (1 - melt);
    }, () => this.drop([floor, ...spikes.map((sp) => sp.m)], [ice, deep, frostMat]));
  }

  // Cataclysmic nova: the ground flashes white-hot under the caster and a wall of fire races out to the
  // edge of its reach, a darker one behind it; fire spits up along the front, the ground cracks, rock is
  // thrown and the ground shakes hard.
  cataclysm(x, y, z, r, L) {
    const s = this.sparks;
    this.groundFlash(x, y, z, r * 0.5, L.core, 0.4);
    this.shockwall(x, y, z, r, L.edge, 0.55, 3);
    this.play(0.12, () => {}, () => this.shockwall(x, y, z, r * 0.92, L.accent, 0.6, 1.8));
    this.ring(x, z, r, L.edge, 0.55, y);
    this.ring(x, z, r * 1.15, L.accent, 0.8, y);
    this.ring(x, z, r * 0.45, L.core, 0.4, y);
    this.cracks(x, z, 9, r * 0.55, L.edge, 2.6);
    this.shockRing(x, y, z, r * 1.1, L.edge, { life: 0.55, dust: 0x4a3a32 });
    for (let i = 0; i < 7; i++) {
      const a = Math.random() * Math.PI * 2, d = r * (0.45 + Math.random() * 0.45), bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d;
      if (this.blocksView(bx, bz)) continue;
      const size = 2.2 + Math.random() * 1.6;
      this.sprite('explosion', bx, this.y(bx, bz) + size * 0.4, bz, { size, grow: 1.4, life: 0.65, opacity: 1, fade: 0.5, delay: 0.55 * (d / r) * 0.8, order: 8 });
    }
    this.rubble(x, y, z, 14, 8, 0x4a3a2e, 0x6a1a04, 1.8);
    this.play(0.55, (age, dt) => {
      const reach = r * (1 - (1 - age / 0.55) ** 3);
      for (let n = Math.ceil(dt * 120); n > 0; n--) {
        const a = Math.random() * Math.PI * 2;
        s.one(Math.random() < 0.6 ? 'swirl' : 'square', x + Math.cos(a) * reach, y + 0.3, z + Math.sin(a) * reach, Math.random() < 0.5 ? L.edge : L.accent, { vx: Math.cos(a) * 4, vy: 3 + Math.random() * 4, vz: Math.sin(a) * 4, life: 0.5, size: 0.35 + Math.random() * 0.3, gravity: 4, spin: 6 });
      }
    });
    s.rise(x, y + 0.2, z, L.accent, 16, 1.4, 4);
    this.game.emit('tremor', { intensity: 0.9, x, z, source: 'skill' });
  }

  // Astral nova: a star flares over the caster and starlight spreads to the edge of its reach, a pale
  // wall of it over the ground with blue and violet rings, stars flung along its front and sparkles
  // rising across the whole of it.
  astralNova(x, y, z, r, L) {
    const s = this.sparks;
    this.starFlare(x, y + 4.5, z, L.edge, 0.9, 0.8);
    this.shockwall(x, y, z, r, L.edge, 0.6, 2.2);
    this.groundFlash(x, y, z, r * 0.4, L.edge, 0.4);
    this.ring(x, z, r, L.edge, 0.6, y);
    this.ring(x, z, r * 0.75, L.accent, 0.5, y);
    this.ring(x, z, r * 0.4, L.core, 0.4, y);
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2, d = r * (0.2 + 0.8 * Math.sqrt(Math.random())), sx = x + Math.cos(a) * d, sz = z + Math.sin(a) * d;
      if (this.blocksView(sx, sz)) continue;
      this.sprite('sparkle', sx, y + 0.6 + Math.random() * 2.5, sz, { hex: i % 3 ? L.edge : L.accent, size: 1 + Math.random() * 0.8, grow: 0.4, life: 0.7, opacity: 1, delay: 0.5 * (d / r), rise: 0.8, order: 11 });
    }
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      s.one('square', x + Math.cos(a), y + 0.8, z + Math.sin(a), i % 3 ? 0xffffff : i % 2 ? L.edge : L.accent, { vx: Math.cos(a) * r * 2, vy: 0.6 + Math.random(), vz: Math.sin(a) * r * 2, life: 0.55, size: 0.22, spin: 8 });
    }
    this.play(1.2, (age, dt) => {
      if (age > 0.9) return;
      for (let n = Math.ceil(dt * 40); n > 0; n--) {
        const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * r * Math.min(1, age / 0.5);
        s.one('swirl', x + Math.cos(a) * d, y + 0.3, z + Math.sin(a) * d, Math.random() < 0.5 ? 0xffffff : L.edge, { vy: 2.2 + Math.random() * 1.5, life: 0.7, size: 0.28, spin: 5 });
      }
    });
    this.game.emit('tremor', { intensity: 0.45, x, z, source: 'skill' });
  }

  // Hunter's momentum: one amber sweep round the caster at the waist, and a wall of force thrown out to the
  // edge of its reach, kicking up dust.
  huntersWave(x, y, z, r, L) {
    this.cut(x, y + 1, z, { pitch: -Math.PI / 2, tilt: Math.random() * Math.PI * 2, size: r * 0.8, edge: L.edge, core: L.core, life: 0.32, sweep: Math.PI * 2 });
    this.shockwall(x, y, z, r * 1.1, L.edge, 0.4, 1.2);
    this.shockRing(x, y, z, r * 1.1, L.edge, { life: 0.4 });
    this.ring(x, z, r * 1.25, L.accent, 0.6, y);
    this.sparks.burst(x, y + 1, z, L.edge, 16, r);
    this.dust(x, y, z, r * 0.8, 12);
    this.game.emit('tremor', { intensity: 0.25, x, z, source: 'skill' });
  }

  // A blow on the creature in front (Titan breaker, Heaven cleave), where it lands.
  strikeFx(d) {
    const L = artOf(d), s = this.sparks, gy = Number.isFinite(d.ty) ? d.ty : this.y(d.tx, d.tz), h = d.h ?? 1.6;
    const chest = gy + Math.min(3.5, h * 0.55), size = Math.max(1.8, Math.min(5, h * 0.85)), yaw = Math.atan2(d.dx ?? 0, d.dz ?? 1);
    this.sprite('hit-spark', d.tx, chest, d.tz, { size, life: 0.3, opacity: this.reduceFlash ? 0.45 : 0.8, order: 9 });
    if (d.look === 's_slash') {
      // Heaven cleave: a shaft of gold light falls on it, one great crescent cleaves down through it, and
      // a star flares where it was cut
      this.beam(d.tx, gy, d.tz, 0.9 + size * 0.15, 30, L.edge, 0.55, L.core);
      this.cut(d.tx, chest, d.tz, { yaw, tilt: 2.1, size: size * 1.5, edge: L.edge, core: L.core, life: 0.32, sweep: -2.2, delay: 0.06, through: true });
      this.play(0.1, () => {}, () => this.starFlare(d.tx, chest, d.tz, L.edge, 0.55 + size * 0.1, 0.5));
      this.shockRing(d.tx, gy, d.tz, size * 1.4, L.edge, { life: 0.5, dust: null });
      this.ring(d.tx, d.tz, size * 2, L.accent, 0.7, gy);
      s.burst(d.tx, chest, d.tz, L.edge, 26, 5);
      s.burst(d.tx, chest, d.tz, L.core, 12, 4);
    } else {
      // Titan breaker: a heavy crescent hammers down through it, the ground breaks under it and is thrown up
      this.cut(d.tx, chest, d.tz, { yaw, tilt: 2.3, size: size * 1.2, edge: L.edge, core: L.core, life: 0.22, sweep: -1.8, through: true });
      this.groundFlash(d.tx, gy, d.tz, size, L.edge, 0.3);
      this.cracks(d.tx, d.tz, 6, size * 1.6, L.accent, 2);
      this.rubble(d.tx, gy, d.tz, 9, 5);
      this.shockRing(d.tx, gy, d.tz, size * 1.5, L.edge, { life: 0.4, dust: 0x9a8a70 });
      this.ring(d.tx, d.tz, size * 1.7, 0x5a4636, 0.6, gy);
      s.burst(d.tx, chest, d.tz, L.accent, 24, 5);
      this.dust(d.tx, gy, d.tz, size * 0.8, 10);
    }
    if (d.great) this.ring(d.tx, d.tz, size * 2.4, 0xffd24a, 0.8, gy);
    this.game.emit('tremor', { intensity: d.look === 's_slash' ? 0.55 : 0.7, x: d.tx, z: d.tz, source: 'skill' });
  }

  // Flash Step: the path it took, a white-hot thread in crimson gone almost at once. It stops short of
  // where the caster now stands, so it does not run across the view behind them.
  flashStepLine(d, L) {
    if (d.length < 3) return;
    const ex = d.x + d.dx * d.length, ez = d.z + d.dz * d.length;
    const a = new THREE.Vector3(d.x, this.y(d.x, d.z) + 1.1, d.z), b = new THREE.Vector3(ex - d.dx * 2.2, this.y(ex, ez) + 1.1, ez - d.dz * 2.2);
    const mat = glow(L.edge, 0.75), core = additive(L.core, 0.95), outer = this.sheet(a, b, 0.5, 0.1, mat), line = this.sheet(a, b, 0.1, 0.06, core);
    line.renderOrder = 7;
    this.zap(a, b, WILL_BOLT.bolt, WILL_BOLT.core, { thick: 0.22, spread: 1.2, life: 0.35, segs: Math.max(6, Math.round(a.distanceTo(b) / 1.5)) });
    this.zap(a, b, WILL_BOLT.core, 0xffffff, { thick: 0.08, spread: 0.9, life: 0.25, segs: 8 });
    for (let k = 0, n = Math.ceil(a.distanceTo(b) / 1.6); k <= n; k++) {
      const q = a.clone().lerp(b, k / Math.max(1, n));
      this.sparks.one('square', q.x, q.y, q.z, k % 2 ? L.edge : L.core, { vx: (Math.random() - 0.5) * 2, vy: 1 + Math.random(), vz: (Math.random() - 0.5) * 2, life: 0.4, size: 0.18, spin: 6 });
    }
    this.play(0.32, (age) => {
      const k = age / 0.32;
      mat.opacity = 0.75 * (1 - k);
      core.opacity = 0.95 * (1 - k) ** 2;
      outer.scale.y = Math.max(0.01, 0.5 * (1 - k));
    }, () => this.drop([outer, line], [mat, core]));
  }

  // Flash Step lands: three quick crescent cuts whirl round where the caster now stands, one after another,
  // with crimson rings and sparks.
  flashStepCuts(d, L) {
    const y = this.y(d.x, d.z), r = d.r ?? 4, base = Math.random() * Math.PI * 2;
    for (let i = 0; i < 3; i++) this.cut(d.x, y + 0.9 + i * 0.3, d.z, { pitch: -Math.PI / 2 + (Math.random() - 0.5) * 0.7, yaw: Math.random() * Math.PI * 2, tilt: base + i * 2.1, size: r * 0.62, edge: L.edge, core: L.core, life: 0.22, sweep: 2.6, delay: i * 0.06 });
    this.ring(d.x, d.z, r, L.edge, 0.4, y);
    this.ring(d.x, d.z, r * 0.6, L.accent, 0.3, y);
    this.sparks.burst(d.x, y + 1, d.z, L.edge, 18, r);
    this.sparks.burst(d.x, y + 1, d.z, L.core, 8, r * 0.8);
    this.willCrackle(d.x, y + 1, d.z, r * 0.8, 6);
  }

  // World-Cleaver: a great golden crescent flies the length of the line, standing over the ground like an
  // arch, and a sheet of gold light opens behind it and fades, leaving a scar on the ground; sparks spray
  // along it and the end of it bursts.
  cleaveWave(d, L) {
    const s = this.sparks, len = d.length, width = d.width ?? 3.6, from = Math.min(1.4, len * 0.2);
    const ax = d.x + d.dx * from, az = d.z + d.dz * from, bx = d.x + d.dx * len, bz = d.z + d.dz * len;
    const ga = new THREE.Vector3(ax, this.y(ax, az), az), gb = new THREE.Vector3(bx, this.y(bx, bz), bz);
    const a = ga.clone().setY(ga.y + 1), b = gb.clone().setY(gb.y + 1), path = a.distanceTo(b);
    const rimMat = glow(L.edge, 0.5), coreMat = additive(L.core, 0.9), scarMat = markOf(L.dark ?? 0x2a1a04, 0.75);
    const rim = this.sheet(a, b, 1.8, 0.12, rimMat), core = this.sheet(a, b, 0.14, 0.08, coreMat);
    core.renderOrder = 7;
    const scar = this.sheet(ga.clone().setY(ga.y + 0.06), gb.clone().setY(gb.y + 0.06), 0.02, Math.max(0.6, width * 0.25), scarMat);
    const fly = new THREE.Group(), flyEdge = glow(L.edge, 0.95), flyCore = additive(L.core, 0.9);
    const outer = new THREE.Mesh(crescentGeometry, flyEdge), inner = new THREE.Mesh(crescentGeometry, flyCore);
    inner.scale.setScalar(0.86);
    inner.position.z = 0.05;
    outer.renderOrder = 11;
    inner.renderOrder = 12;
    fly.add(outer, inner);
    fly.position.copy(ga);
    fly.lookAt(gb);
    fly.rotateZ(Math.PI / 2 + 0.25); // an arch over the line, leaning a little
    fly.scale.setScalar(width * 0.75);
    this.scene.add(fly);
    const travel = 0.34, life = travel + 1.0;
    let landed = false;
    this.play(life, (age, dt) => {
      const k = Math.min(1, age / travel), at = 1 - (1 - k) ** 2;
      fly.position.copy(ga).lerp(gb, at);
      const blink = age < travel ? 1 : Math.max(0, 1 - (age - travel) / 0.15), fade = age < travel ? 1 : Math.max(0, 1 - (age - travel) / 0.6);
      flyEdge.opacity = 0.95 * blink;
      flyCore.opacity = 0.9 * blink;
      const reveal = Math.max(0.02, at);
      for (const m of [rim, core]) {
        m.position.copy(a).lerp(b, reveal / 2);
        m.scale.z = Math.max(0.01, path * reveal);
      }
      rim.scale.y = 1.8 * (1 + (1 - fade) * 0.5);
      rimMat.opacity = 0.5 * fade;
      coreMat.opacity = 0.9 * fade;
      scarMat.opacity = 0.75 * Math.min(1, (life - age) / 0.5);
      if (k < 1 && Math.random() < dt * 60) s.one('square', fly.position.x, fly.position.y + Math.random() * 2, fly.position.z, Math.random() < 0.6 ? L.edge : L.core, { vx: (Math.random() - 0.5) * 4, vy: 2 + Math.random() * 2, vz: (Math.random() - 0.5) * 4, life: 0.5, size: 0.2, gravity: 6, spin: 8 });
      if (k >= 1 && !landed) {
        landed = true;
        this.ring(gb.x, gb.z, width, L.edge, 0.45, gb.y);
        this.ring(gb.x, gb.z, width * 1.5, L.accent, 0.7, gb.y);
        s.burst(gb.x, gb.y + 1, gb.z, L.edge, 22, 5);
        this.game.emit('tremor', { intensity: 0.45, x: gb.x, z: gb.z, source: 'skill' });
      }
    }, () => {
      this.scene.remove(fly);
      this.drop([rim, core, scar], [rimMat, coreMat, scarMat, flyEdge, flyCore]);
    });
  }

  // The meteor cast, by beat. channel: a magic circle opens under the caster and grows for the whole cast,
  // turning, while arcane light gathers round them, more and more of it. release: the hand comes down, the
  // circle flares and is gone in a ring thrown over the ground. fall: a glow in the sky where the meteor
  // comes out of it (its flight is drawn with its zone, meteorFlight). land: the impact's own extras.
  meteorCastFx(d) {
    if (d.star) return void this.starfallFx(d);
    const L = meteorArt(d.look), s = this.sparks, p = this.game.player;
    if (d.phase === 'channel') {
      const outer = this.runeCircle(L), inner = this.runeCircle({ edge: L.gold, accent: L.accent });
      const floorMat = glow(L.accent, 0), floor = new THREE.Mesh(discGeometry, floorMat);
      floor.renderOrder = 4;
      inner.group.scale.setScalar(0.62);
      inner.group.rotation.y = Math.PI / 6;
      outer.group.add(inner.group, floor);
      this.scene.add(outer.group);
      // above the raised casting hand (the key art's overhead cast): a rune ring turned to the camera,
      // a smaller ring inside it, and a core cube spinning in the middle, all swelling with the cast
      const crown = new THREE.Group(), crownRing = this.runeCircle({ edge: L.gold, accent: L.accent }), coreMat = glow(L.core, 0.95), coreHalo = glow(L.edge, 0.5);
      crownRing.group.rotation.x = Math.PI / 2; // stood up from the ground plane, to face along +z
      const core = new THREE.Mesh(cubeGeometry, coreMat), halo = new THREE.Mesh(puffGeometry, coreHalo);
      core.renderOrder = 13;
      halo.renderOrder = 12;
      const rays = this.sealLayer('rays', L.edge, 0);
      rays.rotation.x = Math.PI / 2;
      crown.add(crownRing.group, rays, core, halo);
      this.scene.add(crown);
      const rx = d.uz ?? 0, rz = -(d.ux ?? 1); // the figure's right, where the casting arm is
      const mats = [...outer.mats, ...inner.mats, floorMat, ...crownRing.mats, rays.material, coreMat, coreHalo], full = 2.2 + (d.radius ?? 5) * 0.35, time = d.time || 2;
      const circle = { flare: -1 };
      this.meteorCircle = circle;
      circle.entry = this.play(time + METEOR_RELEASE + 1.2, (age, dt) => {
        const cast = this.game.actives?.meteor, k = Math.min(1, age / time), y = (p.y ?? this.y(p.x, p.z)) + 0.1;
        if (!cast && circle.flare < 0) circle.flare = age; // the cast ended some other way
        const flare = circle.flare < 0 ? 0 : age - circle.flare, gone = Math.min(1, flare / 0.5);
        outer.group.position.set(p.x, y, p.z);
        outer.group.scale.setScalar((1 + (full - 1) * (1 - (1 - k) ** 2)) * (1 + flare * 1.6));
        outer.inner.rotation.y += dt * (0.8 + k * 2.2);
        inner.inner.rotation.y -= dt * (1.2 + k * 3);
        inner.group.rotation.y += dt * 0.6;
        outer.mats[0].opacity = (0.45 + 0.4 * k + Math.sin(age * 9) * 0.06) * (1 - gone);
        outer.mats[1].opacity = (0.35 + 0.45 * k) * (1 - gone);
        inner.mats[0].opacity = (0.3 + 0.55 * k) * (1 - gone);
        inner.mats[1].opacity = (0.3 + 0.5 * k) * (1 - gone);
        floorMat.opacity = 0.16 * k * (1 - gone);
        const lift = Math.min(1, age / 0.35), size = (0.35 + 0.65 * k) * (1 - gone * 0.6);
        crown.position.set(p.x + rx * 0.3, (p.y ?? y) + 1.5 + 0.45 * lift + 0.38 * k, p.z + rz * 0.3); // just over the raised hand
        if (this.camera) crown.quaternion.copy(this.camera.quaternion);
        // Keep the horizontal flash level while the dial and letters counter-rotate.
        const radius = 0.85 * size, flash = this.reduceFlash || circle.flare < 0 ? 0 : Math.max(0, 1 - flare / 0.18);
        crownRing.group.scale.setScalar(radius);
        crownRing.group.rotation.y -= dt * (0.45 + k);
        crownRing.inner.rotation.y += dt * (0.85 + 1.7 * k);
        rays.scale.setScalar(2 * radius * (0.45 + 0.55 * k + 0.55 * flash));
        rays.material.opacity = (0.58 * k ** 3 + 0.42 * flash) * (1 - gone);
        core.scale.setScalar(0.22 * size);
        core.rotation.set(age * 3.1, age * 4.3, age * 1.7);
        halo.scale.setScalar(0.26 * size * (1 + Math.sin(age * 14) * 0.08));
        for (const mt of crownRing.mats) mt.opacity = (0.5 + 0.45 * k) * (1 - gone);
        coreMat.opacity = 0.95 * (1 - gone);
        coreHalo.opacity = (0.18 + 0.2 * k) * (1 - gone);
        if (circle.flare < 0) {
          // the aura: arcane motes rise round the caster, more as the circle grows
          // only on the far side of the hero from the camera, which comes in close: between them a mote
          // or a glow fills the screen and tints the hero
          const cam = this.camera?.position, cl = cam ? Math.hypot(cam.x - p.x, cam.z - p.z) || 1 : 1;
          const cx = cam ? (cam.x - p.x) / cl : 0, cz = cam ? (cam.z - p.z) / cl : 0;
          for (let n = Math.ceil(dt * (14 + 70 * k)); n > 0; n--) {
            const a = Math.random() * Math.PI * 2, r = full * (0.3 + Math.random() * 0.7);
            if (Math.cos(a) * cx + Math.sin(a) * cz > -0.15) continue;
            s.one(Math.random() < 0.6 ? 'swirl' : 'square', p.x + Math.cos(a) * r, y + 0.1, p.z + Math.sin(a) * r, Math.random() < 0.55 ? L.accent : Math.random() < 0.5 ? L.gold : L.edge,
              { vx: -Math.cos(a) * 0.6, vy: 1.6 + Math.random() * 2.4 * (0.5 + k), vz: -Math.sin(a) * 0.6, life: 0.7 + Math.random() * 0.5, size: 0.12 + Math.random() * 0.14, spin: 4 });
          }
          if (Math.random() < dt * (2 + 8 * k)) this.sprite('glow', p.x - cx * 0.9 + (Math.random() - 0.5) * 1.2, y + 0.6 + Math.random() * 1.4, p.z - cz * 0.9 + (Math.random() - 0.5) * 1.2, { hex: L.accent, size: 1 + k * 1.2, grow: 1.3, life: 0.6, opacity: 0.3 + 0.25 * k, rise: 1, order: 9 });
          if (Math.random() < dt * 4 * k) this.sprite('sparkle', p.x - cx * 1.4 + (Math.random() - 0.5) * 2.4, y + 0.4 + Math.random() * 2.4, p.z - cz * 1.4 + (Math.random() - 0.5) * 2.4, { hex: Math.random() < 0.5 ? L.gold : L.accent, size: 0.6, grow: 0.4, life: 0.5, opacity: 1, rise: 1.4, order: 11 });
        }
        if (gone >= 1) circle.entry.life = age; // spent
      }, () => {
        this.scene.remove(outer.group);
        this.scene.remove(crown);
        for (const m of mats) m.dispose();
        if (this.meteorCircle === circle) this.meteorCircle = null;
      });
      this.sprite('ring', p.x, (p.y ?? this.y(p.x, p.z)) + 0.15, p.z, { face: 'ground', hex: L.accent, size: 1, grow: full * 2, life: 0.5, opacity: 0.8, order: 5 });
      return;
    }
    if (d.phase === 'release') {
      const y = p.y ?? this.y(p.x, p.z), hx = p.x + (d.ux ?? 0) * 0.8, hz = p.z + (d.uz ?? 0) * 0.8;
      if (this.meteorCircle && this.meteorCircle.flare < 0) this.meteorCircle.flare = this.meteorCircle.entry.age;
      this.flash(hx, y + 0.7, hz, L.gold, 1.4, 0.3);
      this.groundFlash(p.x, y, p.z, 5, L.accent, 0.4);
      this.shockRing(p.x, y, p.z, 7, L.accent, { life: 0.45 });
      this.shockRing(p.x, y, p.z, 4.5, L.gold, { life: 0.35, dust: null });
      s.burst(hx, y + 0.4, hz, L.gold, 16, 4);
      s.burst(p.x, y + 0.3, p.z, L.accent, 14, 3);
      return;
    }
    if (d.phase === 'fall') {
      const [sx, sy, sz] = meteorSource(d.tx, d.ty, d.tz, d.ux ?? 0, d.uz ?? 1, d.sky);
      this.sprite('glow', sx, sy, sz, { hex: L.edge, size: 14, grow: 1.6, life: 1.1, opacity: 0.6, order: 9 });
      this.sprite('glow', sx, sy, sz, { hex: L.core, size: 5, grow: 1.4, life: 0.6, opacity: 0.9, add: true, order: 10 });
      return;
    }
    if (d.phase === 'land') {
      const y = Number.isFinite(d.ty) ? d.ty : this.y(d.tx, d.tz), r = d.radius ?? 5;
      this.starFlare(d.tx, y + 1.5, d.tz, L.edge, Math.min(3, 1 + r * 0.25), 0.55);
      this.shockRing(d.tx, y, d.tz, r * 2.2, L.gold, { life: 0.6, dust: 0x6a5a4c });
      this.shockRing(d.tx, y, d.tz, r * 1.4, L.edge, { life: 0.45, dust: null });
      this.cracks(d.tx, d.tz, 9, r * 1.1, L.edge, 3);
      this.rubble(d.tx, y, d.tz, 14, 6, L.rock, L.ember, 1.6);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.random(), rr = r * (0.3 + Math.random() * 0.5), fx = d.tx + Math.cos(a) * rr, fz = d.tz + Math.sin(a) * rr;
        if (!this.blocksView(fx, fz)) this.sprite('flame', fx, y + 0.9, fz, { hex: i % 2 ? L.edge : L.gold, size: 1.6 + Math.random(), grow: 1.2, life: 1.6, opacity: 0.9, rise: 0.8, delay: 0.1 + i * 0.08, order: 8 });
      }
      this.game.emit('tremor', { intensity: Math.min(1, 0.5 + r / 10), x: d.tx, z: d.tz, source: 'skill' });
    }
  }

  // ---- comets: every meteor and falling star. A white-hot head in a soft glow, a tail that widens from
  // it and cools from white through gold to the palette's flame and out to a smoky ember sheath, and voxel
  // shards and embers shed along it (taught from the user's comet references). ----

  // The materials one palette's comets share; `list` holds them all, for disposal.
  cometMats(L) {
    const mats = {
      smoke: glow(L.ember ?? L.accent ?? L.edge, 0.2), flame: glow(L.edge, 0.5), inner: glow(L.gold ?? L.accent ?? L.edge, 0.7),
      core: additive(0xffffff, 0.9), halo: glow(L.edge, 0.3), head: additive(0xffffff, 1),
    };
    mats.list = [mats.smoke, mats.flame, mats.inner, mats.core, mats.halo, mats.head];
    return mats;
  }

  // One comet's meshes, added to the scene: four tail cones (see COMET_LAYERS) and, with `head`, a glow
  // and a white core round the head. Their order is the one layComet expects.
  cometParts(mats, head = true) {
    const parts = [mats.smoke, mats.flame, mats.inner, mats.core].map((mt, i) => {
      const part = this.mesh(cometTailGeometry, mt);
      part.renderOrder = 6 + i;
      return part;
    });
    if (head) for (const [mt, order] of [[mats.halo, 10], [mats.head, 11]]) {
      const part = this.mesh(puffGeometry, mt);
      part.renderOrder = order;
      parts.push(part);
    }
    return parts;
  }

  // Lay a comet with its head at `at` and its tail `len` long, back along the unit vector `back`. size:
  // the head's radius. t runs the flicker: each layer breathes a little, out of step with the others.
  layComet(parts, at, back, len, size, t) {
    COMET_LAYERS.forEach(([share, width, f], i) => {
      COMET_END.copy(at).addScaledVector(back, len * share);
      this.stretch(parts[i], COMET_END, at);
      parts[i].scale.x = parts[i].scale.y = size * width * (1 + 0.1 * Math.sin(t * f * 0.1 + i));
      parts[i].rotateZ(t * f * 0.02 + i * 1.7);
    });
    if (parts[4]) {
      parts[4].position.copy(at);
      parts[4].scale.setScalar(size * 1.4 * (1 + 0.08 * Math.sin(t * 1.7)));
      parts[5].position.copy(at);
      parts[5].scale.setScalar(size * 0.75);
    }
  }

  // What a comet sheds each frame: voxel shards in its colours, hot near the head and cooling toward the
  // tail's end, flung wider the further back they come off, and spinning away behind it.
  shedComet(L, at, back, len, size, dt) {
    const s = this.sparks, shades = [L.core ?? 0xffffff, L.gold ?? L.accent ?? L.edge, L.edge, L.ember ?? L.accent ?? L.edge];
    for (let n = Math.floor(dt * 90 * Math.min(2.5, 0.6 + size) + Math.random()); n > 0; n--) {
      const t = Math.random() ** 1.4 * len * 0.85, share = t / Math.max(0.01, len), spread = size * (0.5 + 2.2 * share);
      const shade = shades[Math.min(3, Math.floor(share * 3.2 + Math.random() * 0.8))];
      s.one('square', at.x + back.x * t + (Math.random() - 0.5) * spread, at.y + back.y * t + (Math.random() - 0.5) * spread, at.z + back.z * t + (Math.random() - 0.5) * spread, shade, {
        vx: back.x * 4 + (Math.random() - 0.5) * 2.5, vy: back.y * 4 + (Math.random() - 0.5) * 2.5, vz: back.z * 4 + (Math.random() - 0.5) * 2.5,
        life: 0.3 + Math.random() * 0.45, size: size * (0.12 + Math.random() * 0.3), spin: (Math.random() - 0.5) * 9,
      });
    }
  }

  // A cast meteor's flight: out of the sky beyond where it lands, faster and faster, a long flaming tail
  // behind it (wide flame, gold inside, a white-hot line), fire and smoke shed along it, and a ring and
  // its shadow on the ground closing on the spot.
  meteorFlight(zone, m, y, dt) {
    const L = meteorArt(zone.art), c = zone.cast, size = m.rock.scale.x, s = this.sparks;
    // a slow, heavy start out of the sky that gathers speed, but never so fast the eye loses it
    const k = Math.min(1, Math.max(0, 1 - zone.wait / (c.fall || 1))), fall = 0.35 * k + 0.65 * k * k;
    const [sx, sy, sz] = meteorSource(zone.x, y, zone.z, c.ux, c.uz, c.sky);
    const head = METEOR_HEAD.set(sx + (zone.x - sx) * fall, sy + (y + size * 0.5 - sy) * fall, sz + (zone.z - sz) * fall);
    m.rock.position.copy(head);
    this.meteorHead = head; // the camera's gaze follows it down (main.js, a move's track)
    m.rock.rotation.x += 0.08;
    m.rock.rotation.y += 0.05;
    m.halo.position.copy(head);
    m.halo.scale.setScalar(size * (1.6 + Math.sin(k * 60) * 0.1));
    METEOR_BACK.set(sx - zone.x, sy - y, sz - zone.z).normalize();
    const len = Math.min(c.sky * 0.8, 18 + 40 * k) * Math.min(1, size / 2 + 0.5), tailEnd = METEOR_TAIL.copy(head).addScaledVector(METEOR_BACK, len);
    this.layComet(m.comet, head, METEOR_BACK, tailEnd.distanceTo(head), size, k * 30);
    this.shedComet(L, head, METEOR_BACK, len, size, dt);
    for (let i = 0; i < 2; i++) {
      const t = Math.random() * len * 0.5;
      s.one('swirl', head.x + METEOR_BACK.x * t + (Math.random() - 0.5) * size, head.y + METEOR_BACK.y * t, head.z + METEOR_BACK.z * t + (Math.random() - 0.5) * size, i % 2 ? L.edge : L.gold, { vy: 0.5, life: 0.45, size: size * 0.8, spin: 3 });
    }
    if (Math.random() < 0.5) this.sprite('flame', head.x + METEOR_BACK.x * size, head.y + METEOR_BACK.y * size, head.z + METEOR_BACK.z * size, { hex: L.edge, size: size * 2.6, grow: 1.4, life: 0.35, opacity: 0.85, order: 8 });
    if (Math.random() < 0.35) this.sprite('darksmoke', head.x + METEOR_BACK.x * len * 0.5, head.y + METEOR_BACK.y * len * 0.5, head.z + METEOR_BACK.z * len * 0.5, { hex: L.smoke, size: size * 3, grow: 1.6, life: 1.4, opacity: 0.6, order: 6 });
    m.countdown.position.set(zone.x, y + 0.14, zone.z);
    m.countdown.scale.setScalar(Math.max(0.3, zone.r * (1 - k)));
    m.shadow.position.set(zone.x, y + 0.06, zone.z);
    m.shadow.scale.setScalar(zone.r * (0.3 + 0.7 * k));
    m.shadow.material.opacity = 0.55 * k;
  }

  // Starfall's cast, by beat. channel: the hero rises on a floating chunk of torn-up ground, inside a
  // bubble of light outlined by a thin gold ring, a gold spiral ribbon winding round them, a beam of light
  // pouring down onto them from the sky and a star flaring over their head. It all holds through the
  // shower. descend: the chunk crumbles and the light thins as they come down.
  starfallFx(d) {
    const L = ARTS.stars, s = this.sparks, p = this.game.player;
    if (d.phase === 'channel') {
      const mats = [], mat = (m) => (mats.push(m), m), meshes = [];
      const add = (m, order) => (m.renderOrder = order, meshes.push(m), this.scene.add(m), m);
      // the bubble: a thin bright ring facing the camera, a soft glow round it and a faint mauve fill behind
      const bubble = new THREE.Group(), ringMat = mat(glow(0xfff3cf, 0.95)), ringGlowMat = mat(additive(L.gold, 0.3)), fillMat = mat(glow(0xd9b3e6, 0.12));
      const ring = new THREE.Mesh(STAR_BUBBLE_RING, ringMat), ringGlow = new THREE.Mesh(STAR_BUBBLE_GLOW, ringGlowMat), fill = new THREE.Mesh(flareDiscGeometry, fillMat);
      fill.position.z = -1.6; // behind the hero, so it tints the space round them, not the hero
      fill.scale.setScalar(2.6);
      ring.renderOrder = 10;
      ringGlow.renderOrder = 9;
      fill.renderOrder = 3;
      bubble.add(fill, ringGlow, ring);
      add(bubble, 0);
      // the spiral ribbon: a bright core tube in a wider soft one, winding up round the hero and turning
      const spiral = new THREE.Group(), ribbonMat = mat(glow(L.core, 1)), ribbonGlowMat = mat(additive(L.edge, 0.45));
      spiral.add(new THREE.Mesh(STAR_SPIRAL, ribbonMat), new THREE.Mesh(STAR_SPIRAL_GLOW, ribbonGlowMat));
      spiral.children[0].renderOrder = 9;
      spiral.children[1].renderOrder = 8;
      add(spiral, 0);
      // the beam from the sky: a wide soft column and a white core, ending on the hero
      const beamMat = mat(additive(L.edge, 0)), beamCoreMat = mat(additive(0xffffff, 0));
      const beam = add(new THREE.Mesh(sheetGeometry, beamMat), 4), beamCore = add(new THREE.Mesh(sheetGeometry, beamCoreMat), 5);
      // the chunk of ground torn up under their feet, lit like the land
      const rockMat = mat(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x3a2e14, transparent: true, opacity: 1 }));
      const rock = add(new THREE.Mesh(STAR_ISLAND, rockMat), 2);
      const gx = p.x, gz = p.z, gy = d.y ?? this.y(p.x, p.z);
      rock.position.set(gx, gy, gz);
      // the caster's runic circles: one on the ground they rose from, and one hanging under the rock
      const ground = this.runeCircle({ edge: L.edge, accent: L.gold }), under = this.runeCircle({ edge: L.gold, accent: L.accent });
      for (const c of [ground, under]) {
        mats.push(...c.mats);
        add(c.group, 0);
      }
      ground.group.position.set(gx, gy + 0.14, gz);
      this.sprite('ring', gx, gy + 0.15, gz, { face: 'ground', hex: L.edge, size: 1, grow: 9, life: 0.7, opacity: 0.9, order: 5 });
      this.shockRing(gx, gy, gz, 4, L.accent, { life: 0.5, dust: true });
      for (let i = 0; i < 18; i++) {
        const a = Math.random() * Math.PI * 2, r = 0.6 + Math.random() * 2.2;
        s.one('square', gx + Math.cos(a) * r, gy + 0.2, gz + Math.sin(a) * r, i % 3 ? 0x8a6a2a : 0xe6dccb, { vy: 3 + Math.random() * 4, life: 0.8, size: 0.2, spin: 5 });
      }
      let flareAt = 0.2;
      const foot = new THREE.Vector3(), top = new THREE.Vector3();
      const entry = this.play(60, (age, dt) => {
        const cast = this.game.actives?.meteor, on = cast?.star ? (cast.phase === 'descend' ? 1 - cast.t / 0.9 : 1) : 0;
        if (!cast?.star && entry.gone === undefined) entry.gone = age;
        const fade = entry.gone === undefined ? Math.min(1, age / 0.35) * on : Math.max(0, 1 - (age - entry.gone) / 0.4);
        const py = p.y ?? gy, spin = age * (1.6 + Math.min(1, age / 1.6) * 1.6);
        bubble.position.set(p.x, py + 1.1, p.z);
        if (this.camera) bubble.quaternion.copy(this.camera.quaternion);
        bubble.scale.setScalar((0.5 + 0.5 * Math.min(1, age / 0.5)) * (1 + Math.sin(age * 3) * 0.015));
        ringMat.opacity = 0.95 * fade;
        ringGlowMat.opacity = (0.28 + Math.sin(age * 5) * 0.06) * fade;
        fillMat.opacity = 0.12 * fade;
        spiral.position.set(p.x, py - 0.1, p.z);
        spiral.rotation.y = -spin;
        spiral.scale.setScalar(0.6 + 0.4 * fade);
        ribbonMat.opacity = fade;
        ribbonGlowMat.opacity = 0.45 * fade;
        foot.set(p.x, py + 0.4, p.z);
        top.set(p.x, py + 34, p.z);
        this.stretch(beam, foot, top);
        beam.scale.x = beam.scale.y = 1.25 + Math.sin(age * 7) * 0.06;
        this.stretch(beamCore, foot, top);
        beamCore.scale.x = beamCore.scale.y = 0.32;
        beamMat.opacity = 0.32 * fade;
        beamCoreMat.opacity = 0.55 * fade;
        // the chunk rides just under their feet, turning slowly; on the way down it sinks and crumbles away
        const down = cast?.phase === 'descend' || entry.gone !== undefined;
        rock.position.set(gx, py - 0.12 - (down ? (1 - fade) * 1.5 : 0), gz);
        rock.rotation.y = age * 0.25;
        rockMat.opacity = down ? fade : 1;
        ground.group.scale.setScalar(4.2 * (0.3 + 0.7 * Math.min(1, age / 0.6)));
        ground.group.rotation.y = age * 0.6;
        ground.inner.rotation.y = -age * 1.5;
        ground.mats[0].opacity = 0.75 * fade;
        ground.mats[1].opacity = 0.65 * fade;
        under.group.position.set(gx, py - 1.75 - (down ? (1 - fade) * 1.5 : 0), gz);
        under.group.scale.setScalar(2.4 * (0.4 + 0.6 * fade));
        under.group.rotation.y = -age * 0.9;
        under.inner.rotation.y = age * 2;
        for (const mt of under.mats) mt.opacity = 0.7 * fade;
        if (age >= flareAt && fade > 0.5) {
          flareAt = age + 0.5;
          this.starFlare(p.x, py + 3.3, p.z, L.edge, 0.75, 0.65);
        }
        if (fade > 0.2 && Math.random() < dt * 24) {
          const a = Math.random() * Math.PI * 2, r = 0.4 + Math.random() * 1.6;
          s.one(Math.random() < 0.6 ? 'square' : 'swirl', p.x + Math.cos(a) * r, py + Math.random() * 2.6, p.z + Math.sin(a) * r, Math.random() < 0.6 ? L.edge : L.core, { vy: -1 - Math.random() * 1.5, life: 0.6, size: 0.1, spin: 6 });
        }
        if (down && Math.random() < dt * 30 * fade) {
          const a = Math.random() * Math.PI * 2, r = Math.random() * 2.2;
          s.one('square', gx + Math.cos(a) * r, py - 0.6, gz + Math.sin(a) * r, Math.random() < 0.6 ? 0x8a6a2a : 0xe6dccb, { vy: -2, life: 0.7, size: 0.22, spin: 4 });
        }
        if (entry.gone !== undefined && age - entry.gone > 0.4) entry.life = age;
      }, () => this.drop(meshes, mats));
      return;
    }
    if (d.phase === 'shower') {
      const y = p.y ?? d.y;
      this.flash(p.x, y + 2.1, p.z, L.core, 1.6, 0.35);
      this.starFlare(p.x, y + 2.3, p.z, L.edge, 1.2, 0.6);
      s.burst(p.x, y + 2, p.z, L.edge, 22, 5);
      const sy = (Number.isFinite(d.ty) ? d.ty : this.y(d.tx, d.tz)) + 20;
      this.starFlare(d.tx, sy, d.tz, L.edge, 2.4, 0.8);
    }
  }

  // Starfall's shower, each frame: the sigil turning in the sky over the circle, the stars that strike
  // (the zone's falling) streaking down out of it, and more again that only light the ground.
  starShower(zone, m, y, dt, clock) {
    const L = ARTS.stars, s = this.sparks, fallT = zone.fallTime ?? STAR_FALL, fade = Math.min(1, (zone.maxT - zone.t + 0.2) / 0.5) * Math.min(1, Math.max(0, zone.t + 0.3) / 0.5);
    const sky = y + 20;
    m.sigil.group.position.set(zone.x + STAR_DROP.x * 0.75, sky, zone.z + STAR_DROP.z * 0.75);
    m.sigil.group.scale.setScalar(zone.r * 0.8);
    m.sigil.group.rotation.y = clock * 0.5;
    m.sigil.inner.rotation.y = -clock * 1.3;
    for (const mt of m.sigil.mats) mt.opacity = 0.75 * fade;
    m.seal.group.position.set(zone.x, y + 0.13, zone.z);
    m.seal.group.scale.setScalar(zone.r * (0.6 + 0.4 * Math.min(1, fade * 1.4)));
    m.seal.group.rotation.y = clock * 0.35;
    m.seal.inner.rotation.y = -clock * 0.9;
    m.sealIn.group.position.set(zone.x, y + 0.15, zone.z);
    m.sealIn.group.scale.setScalar(zone.r * 0.5);
    m.sealIn.group.rotation.y = -clock * 0.8;
    m.sealIn.inner.rotation.y = clock * 1.6;
    const pulse = 0.85 + 0.15 * Math.sin(clock * 5);
    m.seal.mats[0].opacity = 0.7 * fade * pulse;
    m.seal.mats[1].opacity = 0.6 * fade;
    for (const mt of m.sealIn.mats) mt.opacity = 0.55 * fade * pulse;
    const make = (x, z) => {
      const g = new THREE.Group(), body = new THREE.Mesh(starVoxelGeometry, m.starGold), halo = new THREE.Mesh(puffGeometry, m.starHalo);
      halo.scale.setScalar(0.62);
      body.renderOrder = 9;
      halo.renderOrder = 8;
      g.add(halo, body);
      g.scale.setScalar(0.85 + Math.random() * 0.5);
      this.scene.add(g);
      g.userData.tails = this.cometParts(m.cometMats, false);
      this.starSeal(x, z, fallT, zone.subRadius || 2);
      return g;
    };
    const place = (star, x, z, k) => {
      const gy = this.y(x, z);
      star.position.set(x + STAR_DROP.x * k, gy + 0.6 + STAR_DROP.y * k, z + STAR_DROP.z * k);
      if (this.camera) star.quaternion.copy(this.camera.quaternion);
      star.rotateZ(clock * 4 + x);
      star.rotateY(Math.sin(clock * 2.5 + z) * 0.7); // a slow tumble, so its depth shows
      const size = 0.42 * star.scale.x, len = 4.5 + 2.5 * (1 - k);
      this.layComet(star.userData.tails, star.position, STAR_BACK, len, size, clock * 3 + x);
      this.shedComet(m.cometL ??= { edge: L.edge, gold: L.gold, core: L.core, ember: 0xff7a1a }, star.position, STAR_BACK, len, size, dt * 0.6);
    };
    // the stars that strike
    const live = new Set(zone.falling ?? []);
    for (const [strike, star] of m.falling) if (!live.has(strike)) {
      for (const part of [star, ...star.userData.tails]) this.scene.remove(part);
      m.falling.delete(strike);
      this.starSealFlash(strike.x, this.y(strike.x, strike.z), strike.z, zone.subRadius || 2);
    }
    for (const strike of live) {
      let star = m.falling.get(strike);
      if (!star) m.falling.set(strike, (star = make(strike.x, strike.z)));
      place(star, strike.x, strike.z, Math.max(0, strike.t / fallT));
    }
    // and as many again that only light the ground where they land
    if (zone.t > 0 && Math.random() < dt * 8) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * zone.r, x = zone.x + Math.cos(a) * r, z = zone.z + Math.sin(a) * r;
      m.extra.push({ star: make(x, z), x, z, t: fallT });
    }
    for (const e of [...m.extra]) {
      e.t -= dt;
      if (e.t > 0) {
        place(e.star, e.x, e.z, e.t / fallT);
        continue;
      }
      for (const part of [e.star, ...e.star.userData.tails]) this.scene.remove(part);
      m.extra.splice(m.extra.indexOf(e), 1);
      const gy = this.y(e.x, e.z);
      this.sprite('sparkle', e.x, gy + 0.6, e.z, { hex: L.edge, size: 1.2, grow: 0.5, life: 0.4, opacity: 1, order: 11 });
      this.shockRing(e.x, gy, e.z, 1.4, L.edge, { life: 0.3, dust: null });
      this.starSealFlash(e.x, gy, e.z, (zone.subRadius || 2) * 0.7);
    }
  }

  // A small runic circle lit on the ground where a star will land, turning as it falls (r: the burst's
  // radius). Sprites, so a shower of them never crowds out the passing effects.
  starSeal(x, z, fallT, r) {
    const L = ARTS.stars, gy = this.y(x, z) + 0.15, life = fallT + 0.12, turn = Math.random() * 6;
    this.sprite('dial', x, gy, z, { face: 'ground', hex: L.accent, size: r * 1.3, grow: 1.5, life, opacity: 1, fade: 0.25, turn, spin: 2.2, order: 5 });
    this.sprite('glyphs', x, gy + 0.01, z, { face: 'ground', hex: L.edge, size: r * 1.05, grow: 1.35, life, opacity: 1, fade: 0.25, turn: -turn, spin: -3.4, order: 5 });
  }

  // The star has landed: its circle flares wide and bright, then fades.
  starSealFlash(x, gy, z, r) {
    const L = ARTS.stars;
    this.sprite('dial', x, gy + 0.16, z, { face: 'ground', hex: L.core, size: r * 1.9, grow: 1.5, life: 0.4, opacity: 0.9, fade: 1.6, turn: Math.random() * 6, spin: 3, order: 6 });
    this.sprite('glyphs', x, gy + 0.17, z, { face: 'ground', hex: L.edge, size: r * 1.6, grow: 1.7, life: 0.45, opacity: 0.8, fade: 1.4, turn: Math.random() * 6, spin: -4, order: 6 });
  }

  // Starfall: a star streaks down out of the sky onto the creature it strikes and bursts there.
  fallingStar(d, L) {
    const s = this.sparks, gy = Number.isFinite(d.y) ? d.y : this.y(d.x, d.z), to = new THREE.Vector3(d.x, gy + Math.min(2.5, (d.h ?? 1.6) * 0.6), d.z);
    const from = to.clone().add(new THREE.Vector3(6, 22, 2.5)), dir = to.clone().sub(from).normalize();
    const mats = this.cometMats({ edge: L.edge, gold: L.gold, core: L.core, ember: L.accent }), parts = this.cometParts(mats);
    const FALL = 0.18, q = new THREE.Vector3(), back = dir.clone().negate();
    let landed = false;
    this.play(FALL + 0.25, (age, dt) => {
      const k = Math.min(1, age / FALL);
      q.copy(from).lerp(to, k);
      if (!landed) {
        const len = Math.min(6, 22 * k + 0.5);
        this.layComet(parts, q, back, len, 0.3, age * 30);
        this.shedComet(L, q, back, len, 0.3, dt);
      }
      if (k >= 1 && !landed) {
        landed = true;
        for (const part of parts) part.visible = false;
        this.starFlare(to.x, to.y, to.z, L.edge, 0.45, 0.4);
        this.shockRing(d.x, gy, d.z, 2.2, L.edge, { life: 0.35, dust: null });
        for (let i = 0; i < 4; i++) this.sprite('sparkle', to.x + (Math.random() - 0.5) * 2, to.y + Math.random() * 1.5, to.z + (Math.random() - 0.5) * 2, { hex: i % 2 ? L.edge : L.accent, size: 0.9, grow: 0.3, life: 0.5, opacity: 1, rise: 1.2, delay: i * 0.05, order: 11 });
        s.burst(to.x, to.y, to.z, L.edge, 12, 3.4);
        s.burst(to.x, to.y, to.z, L.accent, 6, 2.6);
      }
    }, () => this.drop(parts, mats.list));
  }

  // Celestial judgment: a shaft of crimson light comes down on the one it strikes, white-hot inside, and
  // gold and crimson rings burst at its feet.
  judgmentStrike(d, L) {
    const gy = Number.isFinite(d.y) ? d.y : this.y(d.x, d.z), chest = gy + Math.min(2.5, (d.h ?? 1.6) * 0.6);
    this.beam(d.x, gy, d.z, 0.9, 28, L.edge, 0.45, L.core);
    this.groundFlash(d.x, gy, d.z, 1.6, L.accent, 0.3);
    this.shockRing(d.x, gy, d.z, 2.6, L.accent, { life: 0.4, dust: 0x8a6a6a });
    this.ring(d.x, d.z, 1.3, L.edge, 0.3, gy);
    this.sparks.burst(d.x, chest, d.z, L.accent, 10, 3);
    this.sparks.burst(d.x, chest, d.z, L.edge, 8, 2.4);
  }

  // A pull lands (Spatial Warp's arrival, Cosmic Rift, Gravity Crush): rings close on the centre, matter
  // streams inward, and it collapses in a flash with a small ring thrown back out; a dark well is left on
  // the ground a moment. Gravity Crush also presses down from above, cracking the ground.
  implode(d, L) {
    const s = this.sparks, y = this.y(d.x, d.z), r = d.r ?? 4;
    [1.25, 1, 0.75].forEach((k, i) => this.closingRing(d.x, y, d.z, r * k, i === 1 ? L.accent : L.edge, 0.28 + i * 0.05));
    this.sprite('twirl', d.x, y + 0.15, d.z, { face: 'ground', hex: L.edge, size: r * 2.6, grow: 0.15, life: 0.4, opacity: 0.8, fade: 0.6, spin: 10, order: 5 });
    for (let i = 0; i < 28; i++) {
      const a = Math.random() * Math.PI * 2, rr = r * (0.8 + Math.random() * 0.5), h = 0.3 + Math.random() * 1.6;
      s.one(i % 3 ? 'square' : 'swirl', d.x + Math.cos(a) * rr, y + h, d.z + Math.sin(a) * rr, i % 2 ? L.edge : L.accent, { vx: -Math.cos(a) * rr * 3.4, vy: (1 - h) * 2, vz: -Math.sin(a) * rr * 3.4, life: 0.28, size: 0.22, spin: 9 });
    }
    const wellMat = markOf(L.dark ?? 0x0a0418, 0), well = this.mesh(discGeometry, wellMat);
    well.position.set(d.x, y + 0.05, d.z);
    well.scale.setScalar(r * 0.75);
    this.play(1.3, (age) => {
      wellMat.opacity = 0.65 * Math.min(1, age / 0.25) * Math.min(1, (1.3 - age) / 0.5);
    }, () => this.drop([well], [wellMat]));
    this.play(0.28, () => {}, () => {
      this.flash(d.x, y + 1, d.z, L.edge, Math.max(1.6, r * 0.5), 0.3);
      this.ring(d.x, d.z, r * 0.55, L.core, 0.35, y);
      s.burst(d.x, y + 1, d.z, L.core, 12, 3);
    });
    if (d.look !== 'crush') return;
    const pressMat = glow(L.edge, 0.4), press = this.mesh(pillarGeometry, pressMat);
    press.position.set(d.x, y, d.z);
    press.scale.set(r * 0.8, 7, r * 0.8);
    this.play(0.5, (age) => {
      const k = Math.min(1, age / 0.2);
      press.scale.set(r * 0.8, 7 * (1 - k) + 0.3, r * 0.8);
      pressMat.opacity = 0.4 * (1 - Math.max(0, (age - 0.2) / 0.3));
    }, () => this.drop([press], [pressMat]));
    this.cracks(d.x, d.z, 6, r * 0.8, L.edge, 1.8);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.random(), sx = d.x + Math.cos(a) * r * 0.4, sz = d.z + Math.sin(a) * r * 0.4;
      if (!this.blocksView(sx, sz)) this.sprite('darksmoke', sx, y + 0.8, sz, { hex: L.accent, size: 2 + Math.random(), grow: 1.6, life: 1.1, opacity: 0.85, rise: 0.6, delay: 0.25 + i * 0.04, order: 7 });
    }
    this.rubble(d.x, y, d.z, 8, 3, 0x4a3a5a, 0x1a0a3a, 1.2);
    this.game.emit('tremor', { intensity: 0.5, x: d.x, z: d.z, source: 'skill' });
  }

  // A buff or ward goes up, by skill. Returns true (a buff with no look of its own gets the general rise
  // of motes and a ring in its aura's colour).
  buffFx(d, L) {
    const p = this.game.player, s = this.sparks, y = p.y ?? this.y(p.x, p.z), x = p.x, z = p.z;
    switch (d.id) {
      case 'wind_walk':
        // a gust winds up round the caster and rings of wind lift off their feet
        this.risingRings([L.edge, L.core], 1.1, 1.6, 0.5);
        for (let i = 0; i < 26; i++) {
          const a = (i / 26) * Math.PI * 2;
          s.one('swirl', x + Math.cos(a) * 0.9, y + 0.1 + (i % 4) * 0.25, z + Math.sin(a) * 0.9, i % 3 ? L.edge : L.core, { vx: -Math.sin(a) * 4, vy: 1.6 + Math.random(), vz: Math.cos(a) * 4, life: 0.6, size: 0.3, spin: 10 });
        }
        this.ring(x, z, 2.4, L.accent, 0.45, y);
        break;
      case 'iron_skin': this.ironPlates(L); break;
      case 'unbreakable': this.shellCloses(L); break;
      case 'expose_weakness':
        // violet sights close on the caster's eyes, and a glint there (the weak points show while it lasts)
        this.closingRing(x, y + 1.5, z, 2.4, L.edge, 0.32);
        this.closingRing(x, y + 1.5, z, 1.6, L.accent, 0.26);
        this.play(0.3, () => {}, () => this.flash(p.x, (p.y ?? y) + 1.7, p.z, L.edge, 1.0, 0.25));
        s.rise(x, y + 0.2, z, L.edge, 12, 0.8, 2.4);
        break;
      case 'slayers_oath':
        // crimson flame climbs the caster in a tight column, and rings of it spread
        this.beam(x, y, z, 0.85, 3.6, L.edge, 0.7, L.core, 0.35);
        for (let i = 0; i < 30; i++) {
          const a = Math.random() * Math.PI * 2, r = 0.4 + Math.random() * 0.4;
          s.one(i % 3 ? 'swirl' : 'square', x + Math.cos(a) * r, y + Math.random() * 0.6, z + Math.sin(a) * r, i % 4 ? L.edge : L.accent, { vx: -Math.sin(a) * 1.2, vy: 3 + Math.random() * 2.5, vz: Math.cos(a) * 1.2, life: 0.7, size: 0.32, spin: 7 });
        }
        this.ring(x, z, 2.8, L.edge, 0.55, y);
        this.ring(x, z, 1.6, L.accent, 0.4, y);
        break;
      case 'ex_form':
        this.sovereignRise(L);
        break;
      case 'avatar':
        this.ascend(L);
        s.rise(x, y + 0.1, z, L.edge, 18, 1.1, 2.6);
        break;
      case 'observation_haki':
        // ripples of foresight spread at chest height (and again while it lasts: see updateArts)
        for (let i = 0; i < 3; i++) this.play(i * 0.16, () => {}, () => this.ring(p.x, p.z, 7 + i, i === 1 ? L.core : L.edge, 0.7, (p.y ?? y) + 1.1));
        this.flash(x, y + 1.7, z, L.edge, 0.9, 0.3);
        s.rise(x, y + 0.2, z, L.edge, 10, 0.7, 2);
        break;
      case 'armament_haki': this.armament(L); break;
      case 'quest_hearthfire_aura':
        // a ring of warm fire spreads slowly over the ground, the ground glows and embers rise
        this.groundFlash(x, y, z, 2.6, L.edge, 0.8);
        this.ring(x, z, 3.4, L.edge, 0.9, y);
        this.ring(x, z, 2.2, L.accent, 0.7, y);
        s.rise(x, y + 0.1, z, L.edge, 18, 1.0, 2.6);
        s.rise(x, y + 0.1, z, L.core, 8, 0.6, 2.0);
        break;
      case 'quest_arcane_overdrive':
        // a circle of runes spins open under the caster (a small one keeps turning while it lasts) and
        // arcane light shoots up round them
        this.runeBurst(x, y, z, L);
        for (let i = 0; i < 20; i++) {
          const a = Math.random() * Math.PI * 2, r = 0.5 + Math.random() * 1.6;
          s.one('swirl', x + Math.cos(a) * r, y + 0.2, z + Math.sin(a) * r, i % 3 ? L.edge : L.accent, { vy: 4 + Math.random() * 3, life: 0.6, size: 0.3, spin: 6 });
        }
        break;
      case 'quest_vanguard_warcry':
        // the shout goes out as rings of force thrown forward from the caster's head, the ground rings
        // red and gold, and dust is kicked up
        this.shout(x, y + 1.6, z, d.dx ?? 0, d.dz ?? 1, L);
        this.ring(x, z, 4, L.edge, 0.5, y);
        this.ring(x, z, 6, L.accent, 0.7, y);
        this.dust(x, y, z, 1.2, 10);
        this.game.emit('tremor', { intensity: 0.3, x, z, source: 'skill' });
        break;
      case 'bulwark': this.wardRises(L); break;
      default: {
        const hex = AURAS[d.id] ?? L.edge;
        s.rise(x, y + 0.1, z, hex, 18, 1.1, 2.6);
        this.ring(x, z, 1.6, hex, 0.5, y);
      }
    }
    return true;
  }

  // Iron skin: steel plates fly in from round the caster and lock onto their body, with a white glint
  // and a spray of metal sparks as they close.
  ironPlates(L) {
    const p = this.game.player, s = this.sparks, steel = stoneOf(L.edge), plates = [];
    for (let i = 0; i < 12; i++) {
      const m = this.mesh(cubeGeometry, steel);
      m.scale.set(0.34, 0.28, 0.08);
      m.userData = { a: (i / 12) * Math.PI * 2 + Math.random() * 0.3, h: 0.3 + Math.random() * 1.4, r0: 2.2 + Math.random() * 0.6 };
      plates.push(m);
    }
    let shut = false;
    this.play(0.55, (age) => {
      const k = Math.min(1, age / 0.22), y = p.y ?? this.y(p.x, p.z);
      for (const m of plates) {
        const { a, h, r0 } = m.userData, r = r0 + (0.42 - r0) * k * k;
        m.position.set(p.x + Math.cos(a) * r, y + h, p.z + Math.sin(a) * r);
        m.lookAt(p.x, y + h, p.z);
      }
      if (k >= 1 && !shut) {
        shut = true;
        this.flash(p.x, y + 1.1, p.z, L.core, 1.6, 0.22);
        s.burst(p.x, y + 1, p.z, L.core, 14, 3);
        s.burst(p.x, y + 1, p.z, L.accent, 8, 2.4);
      }
      steel.opacity = age > 0.3 ? Math.max(0, 1 - (age - 0.3) / 0.25) : 1;
    }, () => this.drop(plates, [steel]));
    this.ring(p.x, p.z, 1.8, L.edge, 0.4, p.y ?? this.y(p.x, p.z));
  }

  // Unbreakable: a shell of gold light comes down round the caster and closes on them, its facets
  // flashing; a white ring and sparks as it shuts. It stays while the skill lasts (see shellOf).
  shellCloses(L) {
    const p = this.game.player, mat = additive(L.edge, 0.3), lat = glow(L.accent, 0.5), shell = this.mesh(puffGeometry, mat), cage = this.mesh(latticeGeometry, lat);
    lat.wireframe = true;
    this.play(0.45, (age) => {
      const k = Math.min(1, age / 0.22), sc = 2.6 - 1.1 * (1 - (1 - k) ** 2), y = (p.y ?? this.y(p.x, p.z)) + 1;
      shell.position.set(p.x, y, p.z);
      cage.position.set(p.x, y, p.z);
      shell.scale.setScalar(sc);
      cage.scale.setScalar(sc * 1.02);
      cage.rotation.y = age * 2;
      const fade = age < 0.22 ? 1 : Math.max(0, 1 - (age - 0.22) / 0.23);
      mat.opacity = 0.3 * fade;
      lat.opacity = 0.5 * fade;
    }, () => this.drop([shell, cage], [mat, lat]));
    this.play(0.22, () => {}, () => {
      const y = p.y ?? this.y(p.x, p.z);
      this.flash(p.x, y + 1, p.z, L.edge, 2.2, 0.25);
      this.ring(p.x, p.z, 3, L.edge, 0.5, y);
      this.sparks.burst(p.x, y + 1, p.z, L.edge, 16, 3);
    });
  }

  // Bulwark: the ward swells out round the caster, its facets flashing, and settles into the sphere that
  // holds while it lasts (struck, it brightens; spent, it shatters: see wardSoak).
  wardRises(L) {
    const p = this.game.player, mat = glow(L.edge, 0.35), cageMat = glow(L.core, 0.6), ball = this.mesh(puffGeometry, mat), cage = this.mesh(latticeGeometry, cageMat);
    cageMat.wireframe = true;
    this.play(0.6, (age) => {
      const k = Math.min(1, age / 0.3), sc = 1.3 * Math.max(0.05, easeOutBack(k)), y = (p.y ?? this.y(p.x, p.z)) + 1;
      ball.position.set(p.x, y, p.z);
      cage.position.set(p.x, y, p.z);
      ball.scale.setScalar(sc);
      cage.scale.setScalar(sc * 1.02);
      cage.rotation.y = age;
      mat.opacity = 0.35 * (1 - age / 0.6);
      cageMat.opacity = 0.6 * (1 - age / 0.6);
    }, () => this.drop([ball, cage], [mat, cageMat]));
    const y = p.y ?? this.y(p.x, p.z);
    this.ring(p.x, p.z, 2.2, L.edge, 0.5, y);
    this.sparks.rise(p.x, y + 0.1, p.z, L.edge, 14, 1.0, 2.4);
  }

  // The ward is struck: it brightens a moment; spent, it shatters into shards of light.
  wardSoak(d) {
    const p = this.game.player, y = (p.y ?? this.y(p.x, p.z)) + 1, L = ARTS.bulwark;
    this.wardPulse = 1;
    this.sprite('halo_ring', p.x, y, p.z, { hex: L.edge, size: 1.6, grow: 1.8, life: 0.35, opacity: 0.8, order: 10 });
    if (!d.broke) return void this.sparks.burst(p.x, y, p.z, L.edge, 6, 2.2);
    const mat = glow(L.edge, 0.85), shards = Array.from({ length: 14 }, () => {
      const m = this.mesh(cubeGeometry, mat), a = Math.random() * Math.PI * 2, up = Math.random() * 2 - 0.6;
      m.scale.set(0.12, 0.3, 0.05);
      m.position.set(p.x + Math.cos(a) * 1.3, y + up * 0.6, p.z + Math.sin(a) * 1.3);
      return { m, vx: Math.cos(a) * 5, vy: up * 3 + 1, vz: Math.sin(a) * 5, spin: (Math.random() - 0.5) * 14 };
    });
    this.ring(p.x, p.z, 2.4, L.edge, 0.45, y - 1);
    this.sprite('ward_flash', p.x, y, p.z, { hex: L.edge, size: 2, grow: 1.6, life: 0.25, opacity: this.reduceFlash ? 0.36 : 0.75, order: 10 });
    this.play(0.7, (age, dt) => {
      for (const c of shards) {
        c.vy -= 9 * dt;
        c.m.position.x += c.vx * dt;
        c.m.position.y += c.vy * dt;
        c.m.position.z += c.vz * dt;
        c.m.rotation.x += c.spin * dt;
        c.m.rotation.y += c.spin * dt;
      }
      mat.opacity = 0.85 * (1 - age / 0.7);
    }, () => this.drop(shards.map((c) => c.m), [mat]));
  }

  // Armament Will: black hardening climbs the body in a tight spiral, a dark sheen closes onto it, and
  // crimson-violet sparks of Will crackle round the arms.
  armament(L) {
    const p = this.game.player, s = this.sparks, y = p.y ?? this.y(p.x, p.z), sheenMat = glow(L.dark, 0.5), sheen = this.mesh(puffGeometry, sheenMat);
    this.play(0.3, (age) => {
      const k = age / 0.3;
      sheen.position.set(p.x, (p.y ?? y) + 1, p.z);
      sheen.scale.set(1.6 - k, 1.9 - k, 1.6 - k);
      sheenMat.opacity = 0.5 * (1 - k);
    }, () => this.drop([sheen], [sheenMat]));
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 6;
      s.one('square', p.x + Math.cos(a) * 0.45, y + (i / 34) * 1.9, p.z + Math.sin(a) * 0.45, i % 5 ? L.dark : L.edge, { vx: -Math.sin(a) * 0.8, vy: 0.6, vz: Math.cos(a) * 0.8, life: 0.5 + (i / 34) * 0.3, size: 0.2, spin: 6 });
    }
    for (let i = 0; i < 7; i++) {
      const a = Math.random() * Math.PI * 2, from = new THREE.Vector3(p.x + Math.cos(a) * 0.45, y + 0.8 + Math.random() * 0.9, p.z + Math.sin(a) * 0.45);
      this.zap(from, from.clone().add(new THREE.Vector3(Math.cos(a) * 1.1, Math.random() - 0.3, Math.sin(a) * 1.1)), L.edge, L.core, { thick: 0.09, life: 0.12 + Math.random() * 0.15, segs: 5 });
    }
    this.ring(p.x, p.z, 2.2, L.edge, 0.5, y);
  }

  // Arcane overdrive's circle of runes, spinning open under the caster and fading.
  runeBurst(x, y, z, L) {
    const c = this.runeCircle(L);
    c.group.position.set(x, y + 0.1, z);
    this.scene.add(c.group);
    this.play(1.0, (age) => {
      const k = age / 1.0;
      c.group.scale.setScalar(0.4 + 2.4 * (1 - (1 - Math.min(1, age / 0.3)) ** 3));
      c.group.rotation.y = age * 3;
      c.inner.rotation.y = -age * 6;
      c.mats[0].opacity = 0.7 * (1 - k);
      c.mats[1].opacity = 0.6 * (1 - k);
    }, () => {
      this.scene.remove(c.group);
      for (const m of c.mats) m.dispose();
    });
  }

  // A warcry: rings of force thrown forward from (x, y, z) along (dx, dz), growing as they go.
  shout(x, y, z, dx, dz, L) {
    const yaw = Math.atan2(dx, dz), mats = [], rings = [];
    for (let i = 0; i < 3; i++) {
      const mat = glow(i === 1 ? L.accent : L.edge, 0.8), m = this.mesh(verticalRingGeometry, mat);
      m.rotation.y = yaw;
      m.visible = false;
      mats.push(mat);
      rings.push(m);
    }
    this.play(0.6, (age) => {
      rings.forEach((m, i) => {
        const k = Math.min(1, Math.max(0, (age - i * 0.1) / 0.4)), ahead = 0.8 + k * 5;
        m.visible = age >= i * 0.1 && k < 1;
        m.position.set(x + dx * ahead, y, z + dz * ahead);
        m.scale.setScalar(0.5 + k * 2.4);
        mats[i].opacity = 0.8 * (1 - k);
      });
    }, () => this.drop(rings, mats));
  }

  // ---- what some skills keep showing while they last, read from the game every frame ----

  updateArts(dt, clock) {
    const g = this.game, act = g.actives, p = g.player, s = this.sparks, py = p.y ?? this.y(p.x, p.z);
    const on = (id) => act.buffs.some((b) => b.id === id);
    // Hunter's mark: a red sight over each creature marked
    this.keepEach(this.sights, (g.enemies ?? []).filter((e) => e.mark && e.hp > 0), (e) => this.sight(e), dt, clock);
    // Expose weakness: the weak points of the nearest creatures glint violet
    if ((this.weakClock = (this.weakClock ?? 0) - dt) <= 0) {
      this.weakClock = 0.3;
      this.weakList = on('expose_weakness') ? (g.enemies ?? []).filter((e) => e.hp > 0 && Math.hypot(e.x - p.x, e.z - p.z) < 24)
        .sort((m, n) => Math.hypot(m.x - p.x, m.z - p.z) - Math.hypot(n.x - p.x, n.z - p.z)).slice(0, 6) : [];
    }
    this.keepEach(this.weak, this.weakList ?? [], (e) => this.weakPoint(e), dt, clock);
    // Unbreakable: a shell of light round the caster (Sovereign form wears its own aura instead)
    const shell = on('unbreakable') ? 'unbreakable' : null;
    this.keepOne('shell', shell, () => this.shellOf(ARTS[shell]), dt, clock);
    // a skill charging while its key is held (main.js sets this.charge): Fireball's circle of fire, the bow's drawn light
    this.keepOne('charge', this.charge ? this.charge.look : null, () => this.chargeOf(this.charge.look), dt, clock);
    // Wind walk: gusts round the feet, and a step of wind under them while they walk on the air
    this.keepOne('windwalk', on('wind_walk') ? 'wind' : null, () => this.windWalkOf(ARTS.wind), dt, clock);
    // Sovereign form: a wide violet circle under the feet, and the aura that wraps the body
    this.keepOne('sovereign', on('ex_form') ? 'sovereign' : null, () => this.sovereignAura(ARTS.ex_form), dt, clock);
    // The world held still: a faint dome over it, and slow motes over every creature it holds
    this.keepOne('still', act?.still ? 'still' : null, () => this.stillField(), dt, clock);
    // Arcane overdrive: a small circle of runes turning under the feet
    this.keepOne('runes', on('quest_arcane_overdrive') ? 'runes' : null, () => this.runesUnderfoot(), dt, clock);
    // Hearthfire aura: the ground glows warm under the caster and embers rise
    this.keepOne('hearth', on('quest_hearthfire_aura') ? 'hearth' : null, () => this.hearthGlow(), dt, clock);
    // Observation Will: a ripple of foresight now and then
    if (on('observation_haki') && (this.rippleClock = (this.rippleClock ?? 0) - dt) <= 0) {
      this.rippleClock = 1.6;
      this.ring(p.x, p.z, 6, ARTS.haki_obs.edge, 0.9, py + 1.1);
    }
    // Armament Will: sparks of Will crackle round the body
    if (on('armament_haki') && Math.random() < dt * 8) {
      const a = Math.random() * Math.PI * 2, from = new THREE.Vector3(p.x + Math.cos(a) * 0.45, py + 0.5 + Math.random() * 1.2, p.z + Math.sin(a) * 0.45);
      this.zap(from, from.clone().add(new THREE.Vector3(Math.cos(a) * 0.8, Math.random() * 0.8 - 0.4, Math.sin(a) * 0.8)), WILL_BOLT.bolt, WILL_BOLT.core, { thick: 0.08, life: 0.1 + Math.random() * 0.12, segs: 4 });
      if (Math.random() < 0.4) this.sparks.one('square', from.x, from.y, from.z, Math.random() < 0.5 ? WILL_BOLT.core : WILL_BOLT.bolt, { vy: 0.8, life: 0.3, size: 0.14, spin: 8 });
    }
    // Iron skin: glints off the steel
    if (on('iron_skin') && Math.random() < dt * 5) s.one('square', p.x + (Math.random() - 0.5) * 0.8, py + 0.3 + Math.random() * 1.5, p.z + (Math.random() - 0.5) * 0.8, 0xffffff, { vy: 0.3, life: 0.25, size: 0.16, spin: 10 });
    // Wind walk: wind streams off the feet while the caster moves
    if (on('wind_walk') && Number.isFinite(this.lastX)) {
      const mx = p.x - this.lastX, mz = p.z - this.lastZ, moved = Math.hypot(mx, mz);
      if (moved > dt * 2 && Math.random() < dt * 30) {
        s.one('swirl', p.x + (Math.random() - 0.5) * 0.6, py + 0.15 + Math.random() * 0.4, p.z + (Math.random() - 0.5) * 0.6, Math.random() < 0.7 ? ARTS.wind_walk.edge : 0xffffff, { vx: (-mx / moved) * 4, vy: 0.4, vz: (-mz / moved) * 4, life: 0.4, size: 0.3, spin: 8 });
      }
    }
    this.lastX = p.x;
    this.lastZ = p.z;
  }

  // Keep one thing in the world while `which` is set: built by make() as { group, mats, tick(dt, clock) },
  // built again when `which` changes, and thrown away when it is null.
  keepOne(key, which, make, dt, clock) {
    let o = this.kept[key];
    if (o && o.which !== which) {
      this.unkeep(o);
      o = this.kept[key] = null;
    }
    if (!which) return;
    if (!o) {
      o = this.kept[key] = make();
      o.which = which;
      this.scene.add(o.group);
    }
    o.tick(dt, clock);
  }

  // Keep one thing for each of `list` in `map` (a creature's sight, its weak point), dropping the rest.
  keepEach(map, list, make, dt, clock) {
    if (!list.length && !map.size) return;
    const live = new Set(list);
    for (const [k, o] of map) if (!live.has(k)) {
      this.unkeep(o);
      map.delete(k);
    }
    for (const k of list) {
      let o = map.get(k);
      if (!o) {
        map.set(k, (o = make(k)));
        this.scene.add(o.group);
      }
      o.tick(dt, clock);
    }
  }

  unkeep(o) {
    this.scene.remove(o.group);
    for (const m of o.mats) m.dispose();
  }

  // The red sight over a marked creature: a tilted ring and a gem pointing down at it, fading as the mark runs out.
  sight(e) {
    const L = ARTS.hunters_mark, group = new THREE.Group(), ringMat = glow(L.edge, 0.85), gemMat = glow(L.edge, 0.95), coreMat = additive(L.core, 0.9);
    const ring = new THREE.Mesh(ringGeometry, ringMat), gem = new THREE.Mesh(diamondGeometry, gemMat), core = new THREE.Mesh(diamondGeometry, coreMat);
    gem.position.y = core.position.y = 0.65;
    core.scale.setScalar(0.5);
    ring.renderOrder = 7;
    gem.renderOrder = 8;
    core.renderOrder = 9;
    group.add(ring, gem, core);
    const body = hitBodyOf(e.kind);
    group.scale.setScalar(Math.max(1, body.h * 0.22));
    return { group, mats: [ringMat, gemMat, coreMat], tick: (dt, clock) => {
      group.position.set(e.x, (e.y ?? this.y(e.x, e.z)) + body.h + 0.4 + Math.sin(clock * 3) * 0.12, e.z);
      ring.scale.setScalar(0.62 + Math.sin(clock * 5) * 0.06);
      ring.rotation.set(0.35 * Math.sin(clock * 1.3), 0, 0.35 * Math.cos(clock * 1.3));
      gem.rotation.y = core.rotation.y = -clock * 3;
      const fade = Math.min(1, (e.mark?.t ?? 0) / 0.6);
      ringMat.opacity = 0.85 * fade;
      gemMat.opacity = 0.95 * fade;
      coreMat.opacity = 0.9 * fade;
    } };
  }

  // A creature's weak point, laid bare by Expose weakness: a violet gem glinting on the side of it that
  // faces the caster.
  weakPoint(e) {
    const L = ARTS.expose_weakness, group = new THREE.Group(), gemMat = glow(L.edge, 0.9), coreMat = additive(L.core, 0.9);
    const gem = new THREE.Mesh(diamondGeometry, gemMat), core = new THREE.Mesh(diamondGeometry, coreMat);
    core.scale.setScalar(0.5);
    gem.renderOrder = 8;
    core.renderOrder = 9;
    group.add(gem, core);
    const body = hitBodyOf(e.kind), p = this.game.player, size = Math.max(0.8, body.h * 0.18);
    return { group, mats: [gemMat, coreMat], tick: (dt, clock) => {
      const ox = p.x - e.x, oz = p.z - e.z, d = Math.hypot(ox, oz) || 1, out = body.r * 0.85;
      group.position.set(e.x + (ox / d) * out, (e.y ?? this.y(e.x, e.z)) + body.h * 0.55, e.z + (oz / d) * out);
      group.rotation.y = clock * 2;
      group.scale.setScalar(size * (0.75 + 0.25 * Math.sin(clock * 7 + e.x)));
      if (Math.random() < dt * 3) this.sparks.one('square', group.position.x, group.position.y, group.position.z, L.edge, { vy: 0.6, life: 0.4, size: 0.14, spin: 6 });
    } };
  }

  // The shell round an untouchable caster: a faint sphere of the skill's light inside a slowly turning
  // cage of facets.
  shellOf(L) {
    const p = this.game.player, group = new THREE.Group(), skinMat = glow(L.edge, 0.1), cageMat = glow(L.edge, 0.28);
    cageMat.wireframe = true;
    const skin = new THREE.Mesh(puffGeometry, skinMat), cage = new THREE.Mesh(latticeGeometry, cageMat);
    skin.renderOrder = cage.renderOrder = 6;
    group.add(skin, cage);
    return { group, mats: [skinMat, cageMat], tick: (dt, clock) => {
      const grow = 1 + (this.game.actives.buffMod?.('grow') ?? 0) * 0.35;
      group.position.set(p.x, (p.y ?? this.y(p.x, p.z)) + grow, p.z);
      group.scale.setScalar(1.5 * grow * (1 + Math.sin(clock * 4) * 0.03));
      cage.rotation.set(clock * 0.2, clock * 0.5, 0);
      cageMat.opacity = 0.22 + 0.08 * Math.sin(clock * 6);
    } };
  }

  // Arcane overdrive while it lasts: a small circle of runes turning under the caster's feet, motes rising off it.
  runesUnderfoot() {
    const L = ARTS.quest_arcane_overdrive, p = this.game.player, c = this.runeCircle(L);
    return { group: c.group, mats: c.mats, tick: (dt, clock) => {
      const y = p.y ?? this.y(p.x, p.z);
      c.group.position.set(p.x, y + 0.1, p.z);
      c.group.scale.setScalar(1.5);
      c.group.rotation.y = clock * 0.9;
      c.inner.rotation.y = -clock * 2.2;
      c.mats[0].opacity = 0.55 + 0.15 * Math.sin(clock * 4);
      if (Math.random() < dt * 6) {
        const a = Math.random() * Math.PI * 2;
        this.sparks.one('swirl', p.x + Math.cos(a) * 1.2, y + 0.15, p.z + Math.sin(a) * 1.2, Math.random() < 0.6 ? L.edge : L.accent, { vy: 2.4, life: 0.7, size: 0.22, spin: 4 });
      }
    } };
  }

  // Hearthfire aura while it lasts: the ground glows warm under the caster, flickering, and embers rise.
  hearthGlow() {
    const L = ARTS.quest_hearthfire_aura, p = this.game.player, group = new THREE.Group(), mat = glow(L.edge, 0.16), disc = new THREE.Mesh(discGeometry, mat);
    group.add(disc);
    return { group, mats: [mat], tick: (dt, clock) => {
      const y = p.y ?? this.y(p.x, p.z);
      group.position.set(p.x, y + 0.07, p.z);
      disc.scale.setScalar(2.2 + Math.sin(clock * 3) * 0.15);
      mat.opacity = 0.15 + 0.05 * Math.sin(clock * 9) * Math.sin(clock * 5.3);
      if (Math.random() < dt * 12) {
        const a = Math.random() * Math.PI * 2, r = 0.3 + Math.random() * 1.2;
        this.sparks.one('swirl', p.x + Math.cos(a) * r, y + 0.1, p.z + Math.sin(a) * r, Math.random() < 0.6 ? L.edge : L.accent, { vy: 1.4 + Math.random(), life: 0.9, size: 0.18, spin: 3 });
      }
    } };
  }

  event(type, d) {
    const g = this.game, p = g.player, s = this.sparks;
    if (type === 'quake') {
      // a great creature's slam, charge, nova, cataclysm, barrage or roar lands: the ground bursts across the ring
      const hex = d.color ?? QUAKE_LOOKS[d.look] ?? QUAKE_LOOKS.slam;
      this.ring(d.x, d.z, d.r, hex, 0.5, d.y);
      if (d.innerR > 0) this.ring(d.x, d.z, d.innerR, 0x9ef0ff, 0.45, d.y);
      this.ring(d.x, d.z, d.r * 1.25, 0x5a4636, 0.75, d.y);
      s.burst(d.x, d.y + 0.5, d.z, hex, Math.min(40, 12 + d.r * 2), 3 + d.r * 0.6);
      for (let i = 0; i < 10; i++) {
        const a = Math.random() * Math.PI * 2, r = (d.innerR ?? 0) + Math.random() * Math.max(0.5, d.r - (d.innerR ?? 0));
        s.one('swirl', d.x + Math.cos(a) * r, d.y + 0.3, d.z + Math.sin(a) * r, 0x6a5a4c, { vy: 1.5 + Math.random() * 2, life: 1.2, size: 0.8 + Math.random() * 0.6, spin: 1 });
      }
      return;
    }
    if (type === 'bossrally') {
      // it reaches a gate: a red flare round it, and embers thrown up as it gathers itself
      const y = d.y ?? this.y(d.x, d.z);
      this.ring(d.x, d.z, 3, QUAKE_LOOKS.roar, 0.6, y);
      s.burst(d.x, y + 1.5, d.z, d.last ? 0xffd24a : QUAKE_LOOKS.roar, 30, 4.5);
      return;
    }
    if (type === 'skill') {
      this.pixelCast(d);
      if (d.look === 'haki' && d.kind === 'zone') return void this.willRelease(d);
      if (this.castFx(d)) return; // a skill with a look of its own
      // anything else that bursts round the caster (Stillness, the Decree, ...): a ring, and sparks thrown out
      if (d.kind !== 'burst') return;
      const palette = d.look === 'haki' ? hakiPalette(d.rank, d.ex) : null;
      const hex = palette?.primary ?? colourOf(d.look, d.id), y = (p.y ?? this.y(p.x, p.z));
      this.ring(p.x, p.z, d.r, hex, 0.5, y);
      if (d.look === 'haki') {
        this.ring(p.x, p.z, d.r * 0.65, palette.core, 0.4, y);
        this.ring(p.x, p.z, d.r * 1.1, palette.accent, 0.35, y);
      }
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2;
        s.one(i % 2 ? 'swirl' : 'square', p.x + Math.cos(a) * 0.6, y + 0.5, p.z + Math.sin(a) * 0.6, hex, { vx: Math.cos(a) * d.r * 2.4, vy: 1.2, vz: Math.sin(a) * d.r * 2.4, life: 0.45, size: 0.3, spin: 6 });
      }
    } else if (type === 'skillstrike') {
      return void this.strikeFx(d);
    } else if (type === 'wardsoak') {
      return void this.wardSoak(d);
    } else if (type === 'herodescentleap') {
      // Hero Descent Part 1 (Leap): shatters launch earth with golden-crimson shockwave rings & stone chunks
      const y = d.y ?? this.y(d.x, d.z), r = d.radius ?? 3.4;
      this.ring(d.x, d.z, r, 0xffd24a, 0.45, y);
      this.ring(d.x, d.z, r * 1.35, 0x8f6e52, 0.65, y);
      s.burst(d.x, y + 0.35, d.z, 0xffd24a, 24, r * 1.5);
      this.impact(d.x, d.z, r * 0.6);
      return;
    } else if (type === 'herodescent') {
      // Hero Descent S-Rank impact: colossal golden-crimson shockwave dome, triple aura rings, and flying stone chunks
      const y = d.y ?? this.y(d.x, d.z), r = d.radius ?? 12;
      this.ring(d.x, d.z, r, 0xffd24a, 0.55, y);
      this.ring(d.x, d.z, r * 1.3, 0xff5a3a, 0.75, y);
      this.ring(d.x, d.z, r * 1.65, 0xffffff, 0.9, y);
      s.burst(d.x, y + 0.5, d.z, 0xffd24a, 42, r * 1.8);
      this.impact(d.x, d.z, r * 0.85);
      return;
    } else if (type === 'sonicboom') {
      // Mid-air supersonic sonic boom ring + Mach wind sparks around the flyer
      const y = (d.y ?? this.y(d.x, d.z)) + 0.8;
      const hex = d.fire ? 0xffb347 : 0xc8f6ff;
      this.ring(d.x, d.z, d.radius ?? 4.2, hex, 0.35, y);
      this.ring(d.x, d.z, (d.radius ?? 4.2) * 1.4, 0xffffff, 0.48, y);
      s.burst(d.x, y, d.z, hex, 26, 5.5);
      // A Double Burst also throws Mach discs across the line of flight: one as it lights, then two
      // (the second further back and wider) as its second shockwave kicks the flyer forward, with a
      // wake of gusts torn back behind them.
      if (d.burst && Number.isFinite(d.heading)) {
        const R = d.radius ?? 4.5, fx = Math.sin(d.heading), fz = Math.cos(d.heading);
        const discs = d.burst === 2 ? [[0, R * 0.35, 0xffffff, 0.4], [-1.8, R * 0.6, hex, 0.62]] : [[0.4, R * 0.32, hex, 0.34]];
        for (const [ahead, r, c, life] of discs) {
          this.ring(d.x + fx * ahead, d.z + fz * ahead, r, c, life, y - 0.12);
          this.rings[this.rings.length - 1].mesh.rotation.set(Math.PI / 2, d.heading, 0, 'YXZ');
        }
        for (let i = 0, n = d.burst === 2 ? 18 : 8; i < n; i++) {
          const a = Math.random() * Math.PI * 2, r = 0.4 + Math.random() * R * 0.3, push = 7 + Math.random() * 7;
          s.one('swirl', d.x + Math.cos(a) * r * fz, y + Math.sin(a) * r, d.z - Math.cos(a) * r * fx, i % 3 ? hex : 0xffffff, {
            vx: -fx * push, vy: Math.sin(a) * 1.2, vz: -fz * push, life: 0.35 + Math.random() * 0.25, size: 0.3 + Math.random() * 0.3, spin: 8,
          });
        }
      }
      return;
    } else if (type === 'soardive') {
      return void this.diveStart(d);
    } else if (type === 'soarimpact') {
      if (d.dive) return void this.diveImpact(d);
      // Soaring takeoff boost or a plain hard landing: twin expanding shockwave rings, earth/fire sparks, and swirling dust.
      const y = d.y ?? this.y(d.x, d.z);
      const hex = d.wet ? 0x52e3ff : d.fire ? 0xff9234 : 0xffe08a;
      const outerHex = d.wet ? 0xb8f4ff : d.fire ? 0xffd24a : 0x8f6e52;
      this.ring(d.x, d.z, d.radius ?? 3, hex, 0.45, y);
      this.ring(d.x, d.z, (d.radius ?? 3) * 1.35, outerHex, 0.65, y);
      s.burst(d.x, y + 0.35, d.z, hex, d.phase === 'land' ? 32 : 22, (d.radius ?? 3) * 1.45);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const r = (d.radius ?? 3) * 0.65;
        s.one('swirl', d.x + Math.cos(a) * r, y + 0.2, d.z + Math.sin(a) * r, outerHex, {
          vx: Math.cos(a) * 2.4, vy: 1.4 + Math.random() * 1.6, vz: Math.sin(a) * 2.4,
          life: 0.75, size: 0.55 + Math.random() * 0.35, spin: 4,
        });
      }
      return;
    } else if (type === 'skillburst') {
      return void this.burstFx(d);
    } else if (type === 'magicimpact') {
      if (d.id === 'fireball') this.sprite('fireball-impact', d.x, d.y ?? (this.y(d.x, d.z) + 0.8), d.z, {
        size: 2.3, life: 0.65, opacity: this.reduceFlash ? 0.45 : 0.8, order: 9,
      });
      if (d.id === 'piercing_shot') {
        this.sprite('arrow-impact', d.x, d.y ?? (this.y(d.x, d.z) + 0.8), d.z, {
          size: 1.45, life: 0.45, opacity: this.reduceFlash ? 0.45 : 0.8, order: 9,
        });
        this.pierceImpact(d);
      }
      return void this.magicImpactFx(d);
    } else if (type === 'weaponfx') {
      return void this.meleeWeaponFx(d);
    } else if (type === 'arrowhit') {
      return void this.arrowHitFx(d);
    } else if (type === 'skillstruck') {
      if (d.look === 'decree') this.decree(d);
      else if (d.look === 'still') this.stillness(d);
    } else if (type === 'bladeart') {
      return void this.bladeArtFx(d);
    } else if (type === 'rite') {
      return void this.riteFx(d);
    } else if (type === 'novaring') {
      return void (d.look === 'frost' ? this.frostRing(d, ARTS.frost) : this.novaRing(d, ARTS.ss_nova));
    } else if (type === 'hakistrike') {
      return void this.hakiStrikeFx(d);
    } else if (type === 'groundcross') {
      return void this.crossSeams(d.x, d.y ?? this.y(d.x, d.z), d.z, d.arm, d.ux, d.uz, ARTS[d.look] ?? ARTS.crush, d.radius);
    } else if (type === 'pierceshot') {
      return void this.pierceShotFx(d);
    } else if (type === 'scorch') {
      return void this.scorchFx(d);
    } else if (type === 'stillend') {
      const y = this.y(d.x, d.z);
      this.shockRing(d.x, y, d.z, Math.min(d.r, 30), 0xd8d0ff, { life: 0.7, dust: null });
      return;
    } else if (type === 'meteorcast') {
      return void this.meteorCastFx(d);
    } else if (type === 'skillline') {
      if (!d.look || d.look === 'quake') this.fissure(d);
      else if (d.look === 'flash_step') this.flashStepLine(d, ARTS.flash_step);
      else if (d.look === 's_slash') this.cleaveWave(d, ARTS.s_slash);
      else this.slashWave(d);
    }
    else if (type === 'skillcone') this.breath(d);
    else if (type === 'lightning') {
      // a jagged bolt between each pair of points, a thinner fork flickering beside it, and sparks where it
      // strikes; a bolt from the sky (a storm's) is thicker and flashes where it lands
      const C = BOLTS[d.look] ?? BOLTS.lightning, sky = d.look === 'thunder' || d.look === 'willsky';
      const pts = d.path.map((q, i) => new THREE.Vector3(q.x, Number.isFinite(q.y) ? q.y : this.y(q.x, q.z) + (i ? 1 : 1.4), q.z));
      for (let i = 0; i < pts.length - 1; i++) {
        this.zap(pts[i], pts[i + 1], C.bolt, C.core, { thick: sky ? 0.42 : 0.28, spread: sky ? 2.2 : null, life: 0.3, segs: sky ? 10 : 7 });
        this.zap(pts[i], pts[i + 1], C.bolt, C.core, { thick: 0.12, life: 0.18, segs: 6 });
      }
      for (const q of pts.slice(1)) {
        s.burst(q.x, q.y, q.z, C.bolt, 8, 2.6);
        this.sprite('spark', q.x, q.y, q.z, { hex: C.bolt, size: sky ? 3.2 : 2.2, grow: 1.2, life: 0.22, opacity: 1, turn: Math.random() * 6, order: 9 });
      }
      const end = pts[pts.length - 1];
      if (sky && end) {
        this.flash(end.x, end.y + 0.4, end.z, C.bolt, 2.6, 0.22);
        const top = pts[0];
        // the bolt forks on its way down, and a second, thinner strike follows a breath behind the first
        for (let f = 0; f < 3; f++) {
          const from = top.clone().lerp(end, 0.25 + Math.random() * 0.45), a = Math.random() * Math.PI * 2, len = 2 + Math.random() * 3;
          this.zap(from, from.clone().add(new THREE.Vector3(Math.cos(a) * len, -len * (0.6 + Math.random() * 0.6), Math.sin(a) * len)), C.bolt, C.core, { thick: 0.14, life: 0.2, segs: 5 });
        }
        this.zap(top.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, 0, (Math.random() - 0.5) * 3)), end, C.bolt, C.core, { thick: 0.2, spread: 1.6, life: 0.16, segs: 9 });
        // where it lands: white light on the ground, a ring of it thrown out, and crackle running over the ground
        this.sprite('glow', end.x, end.y + 0.6, end.z, { hex: C.glow ?? 0xdff4ff, size: 4.5, grow: 1.4, life: 0.25, opacity: 0.9, add: true, order: 12 });
        this.sprite('halo_ring', end.x, end.y - 0.35, end.z, { face: 'ground', hex: C.bolt, size: 1.2, grow: 3.4, life: 0.4, opacity: 0.85, order: 5 });
        this.shockRing(end.x, end.y - 0.5, end.z, 2.4, C.bolt, { life: 0.4, dust: null });
        for (let k = 0; k < 4; k++) {
          const a = Math.random() * Math.PI * 2, len = 1.5 + Math.random() * 2.5, foot = end.clone().setY(end.y - 0.35);
          this.zap(foot, foot.clone().add(new THREE.Vector3(Math.cos(a) * len, 0.1, Math.sin(a) * len)), C.bolt, C.core, { thick: 0.08, spread: 0.6, life: 0.25, segs: 5 });
        }
        for (let k = 0; k < 10; k++) s.one('square', end.x, end.y, end.z, Math.random() < 0.5 ? 0xffffff : 0xfff2a8, { vx: (Math.random() - 0.5) * 8, vy: 3 + Math.random() * 4, vz: (Math.random() - 0.5) * 8, life: 0.45, size: 0.14, gravity: 12 });
      }
    } else if (type === 'dodge') s.burst(p.x, (p.y ?? 0) + 1, p.z, 0xffffff, 6, 1.6);
    else if (type === 'hit' && data_crit(d)) s.burst(d.at.x, d.at.y, d.at.z, 0xffd24a, 10, 3.2);
  }

  // ---- the rites (Actives.tickRite): the Decree, Heaven cleave, Cataclysmic nova, Celestial judgment ----

  riteFx(d) {
    if (d.kind === 'decree') return this.decreeFx(d, ARTS.decree);
    if (d.kind === 'cleave') return this.heavenCleaveFx(d, ARTS.s_slash);
    if (d.kind === 'slam') return this.slamFx(d, ARTS.slam);
    if (d.kind === 'nova') return this.novaFxRite(d, d.look === 'frost' ? ARTS.frost : ARTS.ss_nova);
    if (d.kind === 'judgment') return this.judgmentFx(d, ARTS.sss_judgment);
    if (d.kind === 'rift') return this.riftRiteFx(d, ARTS.space);
  }

  // The rite under way, if it is still the one of this kind (an effect that shows it ends with it).
  riteOf(kind) {
    const r = this.game.actives?.rite;
    return r && r.kind === kind ? r : null;
  }

  // Black lightning of Will with a violet heart, crackling from the body out to the ground round it.
  willCrackle(x, y, z, reach, L, { thick = 0.12, life = 0.12 } = {}) {
    const a = Math.random() * Math.PI * 2, r = reach * (0.35 + Math.random() * 0.65);
    const from = new THREE.Vector3(x + Math.cos(a) * 0.3, y + 0.6 + Math.random() * 1.4, z + Math.sin(a) * 0.3);
    const tx = x + Math.cos(a) * r, tz = z + Math.sin(a) * r, to = new THREE.Vector3(tx, Math.min(from.y, this.y(tx, tz) + 0.1 + Math.random() * 1.2), tz);
    this.zap(from, to, L.dark, L.bolt, { thick, life, segs: 6, spread: r * 0.3 });
  }

  // Decree of ending. rise: the camera finds the hero's face as they lift off the ground in a violet glow,
  // a magic circle opening under them and a ring of Will round the body, black lightning crackling out of
  // them like a Conqueror's Will. release: a flash, a ring thrown to the edge of the decree, and chained
  // lightning from the hero to every creature struck and from each to the next, a pillar on each.
  decreeFx(d, L) {
    const p = this.game.player, s = this.sparks;
    if (d.phase === 'rise') {
      const gy = this.y(d.x, d.z), circle = this.runeCircle(L), band = this.runeCircle({ edge: L.accent, accent: L.edge });
      this.scene.add(circle.group, band.group);
      const mats = [...circle.mats, ...band.mats];
      this.flash(d.x, gy + 1.2, d.z, L.edge, 1.4, 0.35);
      this.shockRing(d.x, gy, d.z, 4, L.edge, { life: 0.5, dust: 0x3a2a44 });
      const e = this.play(DECREE_RISE + 3, (age, dt) => {
        const r = this.riteOf('decree');
        if (!r) return void (e.life = Math.min(e.life, age + 0.01));
        const k = Math.min(1, age / DECREE_RISE), y = p.y ?? gy, out = r.phase !== 'rise';
        circle.group.position.set(r.sx, gy + 0.1, r.sz);
        circle.group.scale.setScalar(1 + 6 * (1 - (1 - k) ** 3));
        circle.group.rotation.y = age * 0.6;
        circle.inner.rotation.y = -age * 1.4;
        band.group.position.set(p.x, y + 0.15, p.z); // the ring of Will at the hero's feet, risen with them
        band.group.scale.setScalar(1.7 + Math.sin(age * 7) * 0.08);
        band.group.rotation.y = -age * 2.2;
        band.inner.rotation.y = age * 3;
        mats[0].opacity = 0.75 * (out ? Math.max(0, 1 - r.t / 0.9) : 1);
        // crackling grows as it gathers
        for (let n = Math.round(dt * (10 + 30 * k)); n > 0; n--) this.willCrackle(p.x, y, p.z, 2 + 4 * k, L, { thick: 0.08 + 0.1 * k });
        if (Math.random() < dt * 12) this.sprite('glow', p.x, y + 1.1, p.z, { hex: L.edge, size: 2.6 + 1.6 * k, grow: 1.2, life: 0.4, opacity: 0.35, order: 9 });
        if (Math.random() < dt * 26) {
          const a = Math.random() * Math.PI * 2, rr = 0.5 + Math.random() * 1.5;
          s.one(Math.random() < 0.5 ? 'swirl' : 'square', p.x + Math.cos(a) * rr, y + Math.random() * 0.4, p.z + Math.sin(a) * rr, Math.random() < 0.6 ? L.edge : L.accent, { vy: 2 + Math.random() * 2, life: 0.8, size: 0.25, spin: 5 });
        }
      }, () => {
        this.scene.remove(circle.group, band.group);
        for (const m of mats) m.dispose();
      });
      return;
    }
    if (d.phase !== 'release') return;
    const y = d.y ?? this.y(d.x, d.z), chest = y + 1.1, gy = this.y(d.x, d.z), r = d.radius ?? 24;
    this.starFlare(d.x, chest, d.z, L.edge, 1.4, 0.7);
    this.flash(d.x, chest, d.z, L.accent, 3, 0.4);
    this.shockRing(d.x, gy, d.z, r, L.edge, { life: 0.8, dust: 0x2a1a34 });
    this.ring(d.x, d.z, r, L.edge, 0.6, gy);
    this.ring(d.x, d.z, r * 0.6, L.accent, 0.5, gy);
    this.shockwall(d.x, gy, d.z, r, L.edge, 0.7, 2.4);
    // the chain: hero to the nearest, then each to the next round the circle, flickering for half a second
    const at = (d.at ?? []).map((b) => ({ ...b, a: Math.atan2(b.z - d.z, b.x - d.x) })).sort((m, n) => m.a - n.a);
    const pts = at.map((b) => new THREE.Vector3(b.x, (b.y ?? this.y(b.x, b.z)) + Math.min(2.4, (b.h ?? 1.6) * 0.6), b.z));
    const from = new THREE.Vector3(d.x, chest, d.z);
    for (const q of pts) {
      this.beam(q.x, q.y - 1.5, q.z, 0.5, 30, L.edge, 0.6, L.core, 0.55);
      s.burst(q.x, q.y, q.z, L.accent, 8, 3);
    }
    let gap = 0;
    this.play(0.55, (age, dt) => {
      if ((gap -= dt) > 0) return;
      gap = 0.07;
      for (let i = 0; i < pts.length; i++) {
        if (i < 6 || Math.random() < 0.5) this.zap(from, pts[i], L.dark, L.bolt, { thick: 0.22, life: 0.09, segs: 8 });
        if (i) this.zap(pts[i - 1], pts[i], L.bolt, L.boltCore, { thick: 0.16, life: 0.09, segs: 6 });
      }
      for (let n = 0; n < 4; n++) this.willCrackle(d.x, y, d.z, 7, L, { thick: 0.2, life: 0.1 });
    });
  }

  // A blow struck in Armament Will: black lightning cracks off the struck body, a crimson flash at the
  // point of the blow, black and crimson shards thrown, and a bolt into each body standing near that it shook.
  hakiStrikeFx(d) {
    const s = this.sparks, at = new THREE.Vector3(d.x, d.y + 1, d.z), from = new THREE.Vector3(d.fx, (d.fy ?? d.y) + 1.1, d.fz);
    const hand = from.clone().lerp(at, 0.55);
    this.zap(hand, at, WILL_BOLT.bolt, WILL_BOLT.core, { thick: 0.16, spread: 0.6, life: 0.2, segs: 5 });
    this.sprite('spark', at.x, at.y, at.z, { hex: WILL_BOLT.glow, size: 1.3, grow: 1.3, life: 0.16, opacity: 1, turn: Math.random() * 6, order: 12 });
    this.willCrackle(at.x, at.y, at.z, 1.8, 5);
    for (let i = 0; i < 12; i++) s.one('square', at.x, at.y, at.z, i % 2 ? WILL_BOLT.bolt : WILL_BOLT.core, { vx: (Math.random() - 0.5) * 7, vy: 1.5 + Math.random() * 3, vz: (Math.random() - 0.5) * 7, life: 0.35, size: 0.16, gravity: 10, spin: 8 });
    for (const o of d.shaken ?? []) this.zap(at, new THREE.Vector3(o.x, (o.y ?? d.y) + 1, o.z), WILL_BOLT.bolt, WILL_BOLT.core, { thick: 0.12, life: 0.22, segs: 6 });
    this.ring(d.x, d.z, 1.6, WILL_BOLT.core, 0.3, d.y);
  }

  // Short bolts of black lightning thrown out round a point, n of them, up to `reach` long.
  willCrackle(x, y, z, reach, n) {
    const o = new THREE.Vector3(x, y, z);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, len = reach * (0.5 + Math.random() * 0.5);
      this.zap(o, o.clone().add(new THREE.Vector3(Math.cos(a) * len, (Math.random() - 0.4) * len * 0.6, Math.sin(a) * len)), WILL_BOLT.bolt, WILL_BOLT.core, { thick: 0.09, life: 0.14 + Math.random() * 0.12, segs: 5 });
    }
  }

  // Conqueror's Will, one pulse: black lightning comes down from high in the sky at the edge of its reach,
  // all round, more of it the stronger the will; when the reach is beyond sight some fall nearer, where they show.
  willStorm(x, z, r, rank, palette) {
    const n = Math.min(24, 5 + rank * 2), near = r > 40;
    const bolts = [];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, rr = near && i % 2 ? 12 + Math.random() * 24 : r * (0.8 + Math.random() * 0.2);
      const bx = x + Math.cos(a) * rr, bz = z + Math.sin(a) * rr, gy = this.y(bx, bz), top = gy + 16 + Math.random() * 10;
      bolts.push({ at: i * 0.06, bx, bz, gy, top });
    }
    // one after another, not all at once
    this.play(n * 0.06 + 0.05, (age) => {
      while (bolts.length && bolts[0].at <= age) {
        const { bx, bz, gy, top } = bolts.shift(), foot = new THREE.Vector3(bx, gy + 0.3, bz);
        this.zap(new THREE.Vector3(bx + (Math.random() - 0.5) * 4, top, bz + (Math.random() - 0.5) * 4), foot, WILL_BOLT.bolt, palette.primary, { thick: 0.32, spread: 2, life: 0.28, segs: 10 });
        this.zap(new THREE.Vector3(bx, top, bz), foot, palette.primary, palette.accent, { thick: 0.1, life: 0.2, segs: 8 });
        // a fork off the bolt, halfway down
        const mid = new THREE.Vector3(bx, gy + (top - gy) * (0.35 + Math.random() * 0.3), bz), fa = Math.random() * Math.PI * 2, fl = 3 + Math.random() * 4;
        this.zap(mid, new THREE.Vector3(bx + Math.cos(fa) * fl, mid.y - fl * 0.8, bz + Math.sin(fa) * fl), WILL_BOLT.bolt, palette.accent, { thick: 0.14, life: 0.22, segs: 6 });
        this.sprite('halo_ring', bx, gy + 0.1, bz, { face: 'ground', hex: palette.primary, size: 1, grow: 3, life: 0.4, opacity: 0.8, order: 5 });
        this.sparks.burst(bx, gy + 0.5, bz, palette.primary, 6, 2.4);
      }
    }, () => {});
  }

  // A bolt from o to b (THREE.Vector3s) with `forks` shorter bolts torn off it to the side.
  willFork(o, b, palette, { thick = 0.16, life = 0.22, forks = 1 } = {}) {
    this.zap(o, b, WILL_BOLT.bolt, palette.primary, { thick, life, segs: 8 });
    const len = o.distanceTo(b), heading = Math.atan2(b.z - o.z, b.x - o.x);
    for (let f = 0; f < forks; f++) {
      const from = o.clone().lerp(b, 0.3 + Math.random() * 0.45), fl = len * (0.3 + Math.random() * 0.3);
      const a = heading + (Math.random() < 0.5 ? -1 : 1) * (0.4 + Math.random() * 0.6);
      const to = from.clone().add(new THREE.Vector3(Math.cos(a) * fl, (Math.random() - 0.6) * fl * 0.5, Math.sin(a) * fl));
      this.zap(from, to, WILL_BOLT.bolt, palette.accent, { thick: thick * 0.6, life: life * 0.8, segs: 5 });
    }
  }

  // Conqueror's Will leaving the body: n bolts of black lightning thrown out all round from the chest, up
  // to `reach` long, most of them coming down onto the ground at their end. None goes straight back at
  // the close camera.
  willBurst(n, reach, palette, { thick = 0.12, life = 0.24, forks = 1 } = {}) {
    const p = this.game.player, y = (p.y ?? this.y(p.x, p.z)) + 1.1, cam = this.camera;
    const back = cam ? Math.atan2(cam.position.z - p.z, cam.position.x - p.x) : null;
    for (let i = 0; i < n; i++) {
      let a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
      if (back != null && Math.abs(Math.atan2(Math.sin(a - back), Math.cos(a - back))) < 0.45) a += (Math.random() < 0.5 ? -1 : 1) * 1.1;
      const len = reach * (0.55 + Math.random() * 0.45), c = Math.cos(a), s = Math.sin(a);
      const o = new THREE.Vector3(p.x + c * 0.8, y + (Math.random() - 0.5) * 0.8, p.z + s * 0.8);
      const ex = p.x + c * len, ez = p.z + s * len, gy = this.y(ex, ez), grounded = Math.random() < 0.6 && gy > y - 6;
      const end = new THREE.Vector3(ex, grounded ? gy + 0.2 : y + (Math.random() - 0.3) * len * 0.4, ez);
      this.willFork(o, end, palette, { thick, life, forks });
      if (grounded) this.sparks.burst(ex, gy + 0.3, ez, palette.primary, 3, 1.6);
    }
  }

  // A gust of the will: fine rings of pressure racing out at knee and chest height, streaks of wind driven
  // out in a spiral, spirals of wind rolling away, and dust thrown up off the ground.
  willGust(reach, palette, { streaks = 18, dust = true, life = 0.6 } = {}) {
    const p = this.game.player, gy = this.y(p.x, p.z), y = p.y ?? gy, x = p.x, z = p.z, wind = 0xe8eef5;
    const ringMat = glow(wind, 0.7), edgeMat = glow(palette.accent, 0.55), lineMat = glow(wind, 0.75), tintMat = glow(palette.accent, 0.6);
    const rings = [[ringMat, 0.45, 0], [edgeMat, 1.35, 0.06], [ringMat, 0.9, 0.14]].map(([mat, h, delay]) => {
      const m = this.mesh(thinRingGeometry, mat);
      m.rotation.set(-Math.PI / 2 + (Math.random() - 0.5) * 0.12, 0, (Math.random() - 0.5) * 0.12);
      m.visible = false;
      return { m, h, delay };
    });
    const lines = Array.from({ length: streaks }, (_, i) => {
      const m = this.mesh(sheetGeometry, i % 3 ? lineMat : tintMat);
      m.visible = false;
      return { m, a: (i / streaks) * Math.PI * 2 + Math.random() * 0.3, h: 0.25 + Math.random() * 1.8, r0: 0.8 + Math.random() * 0.8, sp: 0.75 + Math.random() * 0.4, delay: Math.random() * 0.12, curl: 0.25 + Math.random() * 0.3 };
    });
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    this.play(life + 0.15, (age) => {
      for (const rg of rings) {
        const k = Math.min(1, Math.max(0, (age - rg.delay) / life));
        rg.m.visible = age >= rg.delay && k < 1;
        rg.m.position.set(x, y + rg.h, z);
        rg.m.scale.setScalar(0.8 + reach * (1 - (1 - k) ** 2));
        rg.m.material.opacity = (rg.m.material === edgeMat ? 0.7 : 0.85) * (1 - k);
      }
      for (const ln of lines) {
        const k = Math.min(1, Math.max(0, (age - ln.delay) / life)), r = ln.r0 + reach * ln.sp * (1 - (1 - k) ** 2), len = 0.6 + 2.4 * Math.sin(Math.PI * k);
        ln.m.visible = age >= ln.delay && k < 1;
        if (!ln.m.visible) continue;
        // each streak curls a little as it runs out, so the whole reads as a spiral of wind
        const t0 = ln.a + ln.curl * k, t1 = ln.a + ln.curl * Math.min(1, k + len / Math.max(1, reach)), r1 = r + len;
        a.set(x + Math.cos(t0) * r, y + ln.h, z + Math.sin(t0) * r);
        b.set(x + Math.cos(t1) * r1, y + ln.h, z + Math.sin(t1) * r1);
        ln.m.position.copy(a).lerp(b, 0.5);
        ln.m.lookAt(b);
        ln.m.scale.set(0.1, 0.1 * (1 - k) + 0.02, a.distanceTo(b));
      }
      lineMat.opacity = 0.75 * Math.max(0, 1 - age / (life + 0.1));
      tintMat.opacity = 0.6 * Math.max(0, 1 - age / (life + 0.1));
    }, () => this.drop([...rings.map((rg) => rg.m), ...lines.map((ln) => ln.m)], [ringMat, edgeMat, lineMat, tintMat]));
    for (let i = 0; i < 7; i++) {
      const t = (i / 7) * Math.PI * 2 + Math.random() * 0.4, tx = x + Math.cos(t) * 1.5, tz = z + Math.sin(t) * 1.5;
      if (this.blocksView(tx, tz)) continue;
      this.sprite('twirl', tx, y + 0.6 + Math.random(), tz, { hex: wind, size: 1, grow: 2.4, life: 0.7, opacity: 0.55, spin: 6, drift: { x: Math.cos(t) * reach * 0.8, z: Math.sin(t) * reach * 0.8 }, order: 7 });
    }
    if (dust && Math.abs(y - gy) < 2) this.sprite('smoke_ring', x, gy + 0.2, z, { face: 'ground', hex: 0xd8d2c4, size: 2, grow: reach * 0.9, life: life * 1.4, opacity: 0.6, spin: 1.2, order: 4 });
  }

  // The will cast: a flash at the body, two waves of black lightning thrown out all round it, a gust of
  // wind racing out, and a ring of pressure over the ground.
  willRelease(d) {
    const p = this.game.player, palette = hakiPalette(d.rank, d.ex), rank = d.rank ?? 1, y = p.y ?? this.y(p.x, p.z);
    const reach = Math.min(15, 5 + rank);
    this.flash(p.x, y + 1.1, p.z, palette.primary, 1.8, 0.28);
    this.willCrackle(p.x, y + 1.1, p.z, 1.6, 6);
    this.willBurst(6 + rank, reach, palette, { thick: 0.15, life: 0.3 });
    this.play(0.2, () => {}, () => this.willBurst(3 + Math.ceil(rank / 2), reach * 0.8, palette, { thick: 0.11, life: 0.24, forks: 0 }));
    this.willGust(reach * 1.6, palette, { streaks: 24 + rank * 2, life: 0.7 });
    this.shockRing(p.x, this.y(p.x, p.z), p.z, reach, palette.primary, { life: 0.5 });
  }

  // While the will holds: black lightning crackles off the body and out over the ground, more of it the
  // higher the stage, and wind curls out round the caster.
  willAura(zone, palette, dt) {
    const p = this.game.player, rank = zone.hakiStage ?? 1, y = p.y ?? this.y(p.x, p.z);
    if (Math.random() < dt * (2.5 + rank * 0.7)) this.willBurst(1, 2.5 + rank * 0.45, palette, { thick: 0.08, life: 0.12 + Math.random() * 0.1, forks: Math.random() < rank / 12 ? 1 : 0 });
    if (Math.random() < dt * 5) this.willCrackle(p.x, y + 0.6 + Math.random() * 1.2, p.z, 1.1, 1);
    if (Math.random() < dt * 14) {
      const a = Math.random() * Math.PI * 2, h = 0.15 + Math.random() * 1.6;
      this.sparks.one('swirl', p.x + Math.cos(a) * 0.8, y + h, p.z + Math.sin(a) * 0.8, Math.random() < 0.7 ? 0xe8eef5 : palette.accent, { vx: (Math.cos(a) - Math.sin(a) * 0.8) * 5, vy: 0.4, vz: (Math.sin(a) + Math.cos(a) * 0.8) * 5, life: 0.45, size: 0.26, spin: 10 });
    }
  }

  // The blizzard's ice: spikes of clear ice burst up here and there in the circle, stand, and shatter.
  iceSpikes(x, z, r, n) {
    const L = ARTS.frost, skin = glow(L.edge, 0.85), heart = additive(L.ice, 0.85), meshes = [], spikes = [];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * r, sx = x + Math.cos(a) * rr, sz = z + Math.sin(a) * rr, gy = this.y(sx, sz);
      // short spikes: only one right under the camera is left out
      if (this.camera && Math.hypot(sx - this.camera.position.x, sz - this.camera.position.z) < 2.5) continue;
      const cluster = 1 + ((Math.random() * 3) | 0);
      for (let c = 0; c < cluster; c++) {
        const o = this.mesh(iceShardGeometry, skin), h = 0.8 + Math.random() * 1.1, tilt = (Math.random() - 0.5) * 0.7;
        const ox = sx + (Math.random() - 0.5) * 0.8, oz = sz + (Math.random() - 0.5) * 0.8;
        o.position.set(ox, gy - 0.1, oz);
        o.rotation.set(tilt, Math.random() * 6, (Math.random() - 0.5) * 0.7);
        const core = this.mesh(iceShardGeometry, heart);
        core.position.copy(o.position);
        core.rotation.copy(o.rotation);
        core.renderOrder = 7;
        meshes.push(o, core);
        spikes.push({ o, core, h, x: ox, y: gy, z: oz });
      }
    }
    this.play(1.4, (age) => {
      const up = Math.min(1, age / 0.08), k = age > 1 ? 0 : up;
      for (const sp of spikes) {
        sp.o.scale.set(k, Math.max(0.01, sp.h * k), k);
        sp.core.scale.set(k * 0.5, Math.max(0.01, sp.h * k), k * 0.5);
        sp.o.visible = sp.core.visible = k > 0.02;
        if (age > 1 && !sp.gone) {
          sp.gone = true;
          for (let j = 0; j < 3; j++) this.sparks.one('square', sp.x, sp.y + 0.5, sp.z, j % 2 ? 0xffffff : L.edge, { vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 2, vz: (Math.random() - 0.5) * 3, life: 0.45, size: 0.14, gravity: 9, spin: 6 });
        }
      }
    }, () => this.drop(meshes, [skin, heart]));
  }

  // A casting circle laid under the caster for a moment (Gravity Crush): it opens, turns, and fades.
  castCircle(L, life) {
    const p = this.game.player, circle = this.runeCircle({ edge: L.edge, accent: L.accent ?? L.edge }), y = p.y ?? this.y(p.x, p.z);
    circle.group.position.set(p.x, Math.min(y, this.y(p.x, p.z)) + 0.12, p.z);
    this.scene.add(circle.group);
    this.sprite('halo_ring', p.x, y + 0.1, p.z, { face: 'ground', hex: L.edge, size: 1, grow: 3, life: 0.5, opacity: 0.8, order: 5 });
    this.play(life, (age) => {
      const k = age / life;
      circle.group.scale.setScalar(0.6 + 2.2 * Math.min(1, k * 3));
      circle.group.rotation.y = age * 2;
      circle.inner.rotation.y = -age * 4;
      for (const m of circle.mats) m.opacity = 0.85 * (k < 0.7 ? 1 : (1 - k) / 0.3);
      if (Math.random() < 0.4) this.sparks.one('square', p.x + (Math.random() - 0.5) * 3, y + 0.2, p.z + (Math.random() - 0.5) * 3, L.edge, { vy: 2.5, life: 0.4, size: 0.16 });
    }, () => {
      this.scene.remove(circle.group);
      for (const m of circle.mats) m.dispose();
    });
  }

  // Cosmic rift, by beat. channel: a circle of arcane runes opens under the caster and keeps growing, a
  // second ring turning against it, motes of violet light rising round the body thicker and thicker, and an
  // aura that swells. cast: the hand comes down; a flash at it, and a streak of light to the point aimed at.
  riftRiteFx(d, L) {
    const p = this.game.player;
    if (d.phase === 'channel') {
      const circle = this.runeCircle({ edge: L.edge, accent: L.accent }), outer = this.runeCircle({ edge: L.accent, accent: L.core }), T = d.time ?? 2;
      this.scene.add(circle.group, outer.group);
      const auraMat = glow(L.edge, 0), aura = this.mesh(puffGeometry, auraMat);
      const e = this.play(T + 0.6, (age, dt) => {
        const k = Math.min(1, age / T), gy = this.y(p.x, p.z), y = p.y ?? gy, f = age > T ? Math.max(0, 1 - (age - T) / 0.6) : 1;
        circle.group.position.set(p.x, Math.min(y, gy) + 0.12, p.z);
        outer.group.position.set(p.x, Math.min(y, gy) + 0.14, p.z);
        circle.group.scale.setScalar(1 + 3.5 * k);
        outer.group.scale.setScalar((1.4 + 4.6 * k) * 1.05);
        circle.group.rotation.y = age * (1 + 3 * k);
        outer.group.rotation.y = -age * 0.8;
        circle.inner.rotation.y = -age * 3;
        for (const m of circle.mats) m.opacity = 0.85 * f;
        for (const m of outer.mats) m.opacity = 0.5 * k * f;
        aura.position.set(p.x, y + 1, p.z);
        aura.scale.set(0.8 + 0.5 * k, 1.3 + 0.6 * k, 0.8 + 0.5 * k);
        auraMat.opacity = 0.18 * k * f * (0.8 + 0.2 * Math.sin(age * 20));
        for (let n = Math.round(dt * (20 + 90 * k)); n > 0; n--) {
          const a = Math.random() * Math.PI * 2, rr = 0.6 + Math.random() * (1 + 3.5 * k);
          this.sparks.one(Math.random() < 0.5 ? 'swirl' : 'square', p.x + Math.cos(a) * rr, Math.min(y, gy) + 0.2, p.z + Math.sin(a) * rr, Math.random() < 0.5 ? L.edge : Math.random() < 0.5 ? L.accent : L.core, { vx: -Math.sin(a) * 1.5, vy: 1.5 + Math.random() * 2.5 * (1 + k), vz: Math.cos(a) * 1.5, life: 0.7, size: 0.16 + 0.1 * k, spin: 6 });
        }
        if (k > 0.3 && Math.random() < dt * 6 * k) this.zap(new THREE.Vector3(p.x, y + 1.2, p.z), new THREE.Vector3(p.x + (Math.random() - 0.5) * 3, y + 0.3 + Math.random() * 2, p.z + (Math.random() - 0.5) * 3), BOLTS.space.bolt, BOLTS.space.core, { thick: 0.07, life: 0.12, segs: 4 });
        // the circle stays until the hand comes down
        if (age < T && this.riteOf('rift')?.phase !== 'channel' && age > 0.1) e.life = Math.min(e.life, age + 0.6);
      }, () => {
        this.scene.remove(circle.group, outer.group);
        for (const m of [...circle.mats, ...outer.mats]) m.dispose();
        this.drop([aura], [auraMat]);
      });
      return;
    }
    if (d.phase === 'cast') {
      const y = (p.y ?? this.y(p.x, p.z)) + 1.2;
      this.flash(p.x, y, p.z, L.accent, 1.6, 0.25);
      this.ring(p.x, p.z, 4, L.edge, 0.4, Math.min(p.y ?? 0, this.y(p.x, p.z)));
      this.sprite('halo_ring', p.x, Math.min(p.y ?? 0, this.y(p.x, p.z)) + 0.15, p.z, { face: 'ground', hex: L.accent, size: 2, grow: 3, life: 0.5, opacity: 0.85, order: 5 });
      const to = new THREE.Vector3(d.tx, (d.ty ?? this.y(d.tx, d.tz)) + 3, d.tz);
      this.zap(new THREE.Vector3(p.x, y, p.z), to, BOLTS.space.bolt, BOLTS.space.core, { thick: 0.12, life: 0.3, segs: 12 });
    }
  }

  // The crack in space (Cosmic rift, as a zone): a tall black tear standing in the air over the point,
  // always turned to face the view, its edges jagged violet light. It opens, bulges as it breathes, and
  // drags light and dust into itself; stars glint in the dark inside; at the end it seals with a flash.
  buildRift(m) {
    const voidMat = glow(RIFT.void, 0.95);
    const rimMat = glow(RIFT.rim, 0.85), hotMat = additive(RIFT.hot, 0.9);
    const g = new THREE.Group(), tear = new THREE.Mesh(discGeometry, voidMat), rim = new THREE.Mesh(discGeometry, rimMat), hot = new THREE.Mesh(discGeometry, hotMat);
    for (const [mesh, k, order] of [[rim, 1.18, 8], [hot, 1.07, 9], [tear, 1, 10]]) {
      mesh.rotation.x = Math.PI / 2;
      mesh.scale.setScalar(k);
      mesh.position.z = order * 0.002;
      mesh.renderOrder = order;
      g.add(mesh);
    }
    this.scene.add(g);
    m.meshes.push(g);
    m.materials.push(voidMat, rimMat, hotMat);
    m.rift = { g, voidMat, rimMat, hotMat, age: 0, zapT: 0 };
    m.ring.visible = false;
  }

  riftZone(zone, m, y, dt, clock) {
    const R = m.rift;
    if (!R) return;
    R.age += dt;
    const open = Math.min(1, R.age / 0.4), closing = zone.t < 0.35 ? Math.max(0, zone.t / 0.35) : 1, breathe = 1 + 0.08 * Math.sin(clock * 7);
    const h = Math.max(4, zone.r * 1.1), w = h * 0.32 * open * closing * breathe, cy = y + h * 0.55 + 1;
    R.g.position.set(zone.x, cy, zone.z);
    if (this.camera) R.g.quaternion.copy(this.camera.quaternion);
    R.g.scale.set(Math.max(0.01, w), h * 0.5 * (0.4 + 0.6 * open), 1);
    R.rimMat.opacity = 0.85 * closing;
    R.hotMat.opacity = (0.6 + 0.3 * Math.sin(clock * 13)) * closing;
    // jagged lightning along its edges
    if ((R.zapT -= dt) <= 0 && closing > 0.2) {
      R.zapT = 0.06;
      const side = Math.random() < 0.5 ? -1 : 1, right = new THREE.Vector3(1, 0, 0).applyQuaternion(R.g.quaternion);
      const top = new THREE.Vector3(zone.x, cy + h * 0.5, zone.z), bot = new THREE.Vector3(zone.x, cy - h * 0.5, zone.z), mid = new THREE.Vector3(zone.x, cy, zone.z).addScaledVector(right, side * w);
      this.zap(Math.random() < 0.5 ? top : bot, mid, BOLTS.space.bolt, BOLTS.space.core, { thick: 0.1, spread: 0.8, life: 0.12, segs: 6 });
    }
    // stars inside, and what it drags at, streaking into it
    if (Math.random() < 0.6) this.sparks.one('square', zone.x + (Math.random() - 0.5) * w * 0.6, cy + (Math.random() - 0.5) * h * 0.6, zone.z, 0xffffff, { life: 0.25, size: 0.1 });
    for (let n = Math.round(dt * 70 * closing); n > 0; n--) {
      const a = Math.random() * Math.PI * 2, rr = zone.r * (1 + Math.random() * 0.8), hh = Math.random() * h;
      const sx = zone.x + Math.cos(a) * rr, sz = zone.z + Math.sin(a) * rr, sy = y + 0.3 + hh;
      this.sparks.one(Math.random() < 0.6 ? 'square' : 'swirl', sx, sy, sz, Math.random() < 0.4 ? RIFT.accent : Math.random() < 0.5 ? RIFT.rim : 0xb8a8d0, { vx: (zone.x - sx) * 2.2, vy: (cy - sy) * 2.2, vz: (zone.z - sz) * 2.2, life: 0.45, size: 0.16, spin: 8 });
    }
    if (zone.t < 0.05 && !R.sealed) {
      R.sealed = true;
      this.flash(zone.x, cy, zone.z, RIFT.hot, 3, 0.3);
      this.starFlare(zone.x, cy, zone.z, RIFT.rim, 1.4, 0.45);
    }
  }

  // An arrow model, sharing the materials given (arrowMats): pointing along +z.
  arrowModel(mats) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(arrowShaftGeometry, mats.shaft), new THREE.Mesh(arrowHeadGeometry, mats.head));
    for (const r of [0, Math.PI / 2]) {
      const f = new THREE.Mesh(arrowFletchGeometry, mats.fletch);
      f.rotation.z = r;
      g.add(f);
    }
    g.traverse((o) => (o.renderOrder = 6));
    return g;
  }

  arrowMats(edge) {
    return { shaft: glow(0x8a6238, 1), head: glow(EDGE_HEX[edge] ?? 0xdfe6ee, 1), fletch: glow(0xf4eee2, 0.95) };
  }

  // Blossom sword spin: the blade swept twice round in a steel-white arc edged in pink, a storm of petals
  // flung out along the turn and drifting down, a pale twirl on the ground, and the ring out to its reach.
  blossomSpin(x, y, z, r, L) {
    const s = this.sparks, start = Math.random() * Math.PI * 2;
    for (let i = 0; i < 3; i++) this.cut(x, y + 0.8 + i * 0.22, z, { pitch: -Math.PI / 2, tilt: start + i * 2.1, size: r * (0.75 + i * 0.12), edge: i === 1 ? L.steel : L.edge, core: L.core, life: 0.6, sweep: Math.PI * 4, delay: i * 0.05 });
    this.sprite('twirl', x, y + 0.12, z, { face: 'ground', hex: L.edge, size: r * 1.9, grow: 1.25, life: 0.75, opacity: 0.7, spin: -12, order: 5 });
    this.sprite('halo_ring', x, y + 0.1, z, { face: 'ground', hex: L.accent, size: r * 0.6, grow: 3.4, life: 0.55, opacity: 0.7, order: 5 });
    this.shockRing(x, y, z, r, L.edge, { life: 0.5, dust: null });
    // the petals: thrown off along the turn, then drifting down slowly
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2 + Math.random() * 0.2, rr = r * (0.3 + Math.random() * 0.7);
      s.one(i % 4 ? 'swirl' : 'square', x + Math.cos(a) * rr, y + 0.4 + Math.random() * 1.4, z + Math.sin(a) * rr, i % 3 ? L.edge : i % 2 ? L.accent : L.core, {
        vx: Math.sin(a) * 6 + Math.cos(a) * 1.5, vy: 1.5 + Math.random() * 2, vz: -Math.cos(a) * 6 + Math.sin(a) * 1.5, life: 1.1 + Math.random() * 0.6, size: 0.2 + Math.random() * 0.12, gravity: 1.2, spin: 4,
      });
    }
    // a few more petals keep falling round the caster as the spin winds down
    this.play(0.7, (age, dt) => {
      const p = this.game.player, py = p.y ?? y;
      if (Math.random() < dt * 30) {
        const a = Math.random() * Math.PI * 2, rr = Math.random() * r;
        s.one('swirl', p.x + Math.cos(a) * rr, py + 2 + Math.random(), p.z + Math.sin(a) * rr, Math.random() < 0.6 ? L.edge : L.accent, { vx: (Math.random() - 0.5), vy: -0.6, vz: (Math.random() - 0.5), life: 1.2, size: 0.2, spin: 3 });
      }
    }, () => {});
    this.dust(x, y, z, r * 0.6, 8);
  }

  // Ground slam, by beat. leap: the ground bursts where the hero springs from, a column of dust and a ring,
  // and a streak of light up under them. hang: the sword glints high overhead. fall: wind streaks round the
  // body coming down, a target glowing on the ground. impact: a flash, the shock ring, rock and dust thrown
  // up, and the cross cut glowing hot along both arms, cooling to a dark scar.
  slamFx(d, L) {
    const s = this.sparks, gy = Number.isFinite(d.ty) ? d.ty : this.y(d.x, d.z), r = d.radius ?? 5;
    if (d.phase === 'leap') {
      this.shockRing(d.x, gy, d.z, r * 0.6, L.accent, { life: 0.45, dust: 0x8a7a64 });
      this.dust(d.x, gy, d.z, 2, 10, 0x9a8a70);
      this.rubble(d.x, gy, d.z, 2, 8, 0x6e5a48, L.dark, 1.4);
      this.beam(d.x, gy, d.z, 0.5, (d.height ?? 18) * 0.7, L.accent, 0.5, L.core, 0.35);
      return;
    }
    if (d.phase === 'hang') {
      const p = this.game.player, y = p.y ?? gy + 18;
      this.starFlare(p.x, y + 2.6, p.z, L.core, 1.2, 0.5);
      this.groundFlash(d.x, gy + 0.05, d.z, r, L.edge, 0.6);
      this.ring(d.x, d.z, r, L.edge, 0.6, gy);
      return;
    }
    if (d.phase === 'fall') {
      const e = this.play(0.4, (age, dt) => {
        const p = this.game.player, y = p.y ?? gy;
        for (let n = Math.round(dt * 60); n > 0; n--) {
          const a = Math.random() * Math.PI * 2;
          s.one('square', p.x + Math.cos(a) * 0.7, y + 1 + Math.random() * 2, p.z + Math.sin(a) * 0.7, Math.random() < 0.5 ? L.core : L.accent, { vy: 9, life: 0.18, size: 0.12 });
        }
        if (!this.riteOf('slam')) e.life = Math.min(e.life, age + 0.01);
      }, () => {});
      return;
    }
    if (d.phase !== 'impact') return;
    this.flash(d.x, gy + 1.2, d.z, L.core, 2.6, 0.3);
    this.shockRing(d.x, gy, d.z, r * 1.2, L.edge, { life: 0.6, dust: 0x7a6a54 });
    this.ring(d.x, d.z, r, L.accent, 0.5, gy);
    this.rubble(d.x, gy, d.z, r * 0.7, 18, 0x6e5a48, L.dark, 2.2);
    this.dust(d.x, gy, d.z, r * 0.9, 16, 0x8a7a64);
    s.burst(d.x, gy + 0.5, d.z, L.edge, 30, r * 1.4);
    this.crossSeams(d.x, gy, d.z, d.arm ?? r * 1.1, d.ux || 1, d.uz || 0, L, null);
  }

  // The cross broken into the ground (Actives.breakCross): two glowing seams along the arms, hot, then
  // cooling dark. With a radius (Gravity Crush, which has no blow of its own drawn here), rock thrown up
  // and dust along the arms too.
  crossSeams(x, gy, z, arm, ux, uz, L, radius) {
    const hot = glow(L.edge, 0.9), core = additive(L.core, 0.9), seams = [];
    for (const [cx, cz] of [[ux, uz], [-uz, ux]]) {
      const a = new THREE.Vector3(x - cx * arm, gy + 0.06, z - cz * arm), b = new THREE.Vector3(x + cx * arm, gy + 0.06, z + cz * arm);
      seams.push(this.sheet(a, b, 0.05, 0.7, hot), this.sheet(a, b, 0.06, 0.22, core));
      if (radius) for (let k = -2; k <= 2; k++) this.dust(x + cx * arm * k * 0.4, gy, z + cz * arm * k * 0.4, 1, 3, 0x6a5a7a);
    }
    if (radius) {
      this.rubble(x, gy, z, radius * 0.6, 14, 0x4a3e5a, L.dark ?? 0x0c0620, 1.8);
      this.shockRing(x, gy, z, radius, L.edge, { life: 0.5, dust: 0x6a5a7a });
      this.game.emit('tremor', { intensity: 0.6, x, z, source: 'skill' });
    }
    this.play(2.4, (age) => {
      const k = Math.min(1, age / 2.4);
      hot.color.setHex(k < 0.4 ? L.edge : k < 0.75 ? (L.accent ?? 0xa83a10) : (L.dark ?? 0x1a0a04));
      hot.opacity = 0.9 * (1 - k * 0.6);
      core.opacity = 0.9 * Math.max(0, 1 - age / 0.6);
    }, () => this.drop(seams, [hot, core]));
  }

  // Piercing shot loosed: a blinding flare at the bow, a ring of air blown off along the shot (two, drawn
  // to full), sparks thrown ahead, and a long thin line of light the way it flies, in the arrow's colour.
  pierceShotFx(d) {
    const hex = EDGE_HEX[d.edge] ?? ARTS.arrow.edge, k = d.charge ?? 0, y = (d.y ?? this.y(d.x, d.z)) + 1.3;
    const dir = new THREE.Vector3(d.ux, d.uy ?? 0, d.uz).normalize(), at = new THREE.Vector3(d.x, y, d.z).addScaledVector(dir, 0.8);
    this.starFlare(at.x, at.y, at.z, hex, 0.8 + k, 0.35);
    for (let i = 0; i < 1 + Math.round(k * 2); i++) {
      this.ring(at.x + dir.x * i * 1.2, at.z + dir.z * i * 1.2, 0.8 + i * 0.5 + k, i ? ARTS.arrow.core : hex, 0.3 + i * 0.08, at.y - 0.12 + dir.y * i * 1.2);
      this.rings[this.rings.length - 1].mesh.quaternion.setFromUnitVectors(UP, dir);
    }
    for (let i = 0; i < 14 + 16 * k; i++) {
      const sp = 6 + Math.random() * 10;
      this.sparks.one('square', at.x, at.y, at.z, Math.random() < 0.5 ? hex : 0xffffff, { vx: dir.x * sp + (Math.random() - 0.5) * 3, vy: dir.y * sp + (Math.random() - 0.5) * 3, vz: dir.z * sp + (Math.random() - 0.5) * 3, life: 0.3, size: 0.16, spin: 8 });
    }
    const len = 30 * (1 + 0.5 * k), b = at.clone().addScaledVector(dir, len), mat = glow(hex, 0.6), core = additive(0xffffff, 0.8);
    const line = this.sheet(at, b, 0.08 + 0.08 * k, 0.08 + 0.08 * k, mat), heart = this.sheet(at, b, 0.03, 0.03, core);
    this.play(0.45, (age) => {
      const f = 1 - age / 0.45;
      mat.opacity = 0.6 * f;
      core.opacity = 0.8 * f;
    }, () => this.drop([line, heart], [mat, core]));
  }

  // Where Piercing shot passes through a body: a burst in the arrow's colour, fire, frost or venom as it carries.
  pierceImpact(d) {
    const hex = EDGE_HEX[d.edge] ?? ARTS.arrow.edge, s = this.sparks, k = d.charge ?? 0;
    this.flash(d.x, d.y, d.z, hex, 1 + k, 0.2);
    s.burst(d.x, d.y, d.z, hex, 12 + 10 * k, 3 + 2 * k);
    if (d.edge === 'ember') this.sprite('explosion', d.x, d.y, d.z, { size: 1.6 + k, grow: 1.3, life: 0.45, opacity: 1, fade: 0.5, order: 8 });
    else if (d.edge === 'frost') for (let i = 0; i < 6; i++) s.one('square', d.x, d.y, d.z, i % 2 ? 0xffffff : hex, { vx: (Math.random() - 0.5) * 5, vy: 2 + Math.random() * 3, vz: (Math.random() - 0.5) * 5, life: 0.6, size: 0.3, gravity: 9, spin: 4 });
    else if (d.edge === 'venom') this.sprite('puff', d.x, d.y, d.z, { hex, size: 1.2, grow: 2, life: 0.9, opacity: 0.6, rise: 0.5 });
  }

  // What fire burned: flames on every tile where something grew, tall on a tree, then smoke.
  scorchFx(d) {
    const spots = d.burned.slice(0, 30);
    for (const q of spots) this.sprite('flame', q.x, q.y + 0.4, q.z, { hex: 0xff7a1a, size: q.tree ? 2.4 : 1.2, grow: 1.4, life: 0.8, opacity: 0.85, rise: q.tree ? 2 : 1, order: 8 });
    this.play(2.6, (age, dt) => {
      for (const q of spots) {
        if (Math.random() < dt * (age < 1.8 ? 5 : 1.5)) this.sprite(age < 1.8 ? 'flame_jet' : 'darksmoke', q.x + (Math.random() - 0.5) * 0.6, q.y + (q.tree ? 1.2 + Math.random() * 3 : 0.3), q.z + (Math.random() - 0.5) * 0.6, {
          hex: age < 1.8 ? (Math.random() < 0.5 ? 0xff7a1a : 0xffb030) : 0x3a3430, size: q.tree ? 1.6 : 0.9, grow: 1.5, life: 0.6, opacity: 0.7, rise: 1.5, order: 8,
        });
      }
    }, () => {});
  }

  // Frost nova, one ring out: polished ice shards burst up on every point of it, clear blue round a white
  // heart, tilted outward, frost mist breathing off them; they stand a moment, then shatter into glints,
  // leaving a frost mark that thaws.
  frostRing(d, L) {
    const s = this.sparks, all = d.points ?? [], cap = 18, pick = all.length > cap ? all.filter((_, i) => i % Math.ceil(all.length / cap) === 0) : all;
    const skin = glow(L.edge, 0.85), heart = additive(L.ice, 0.9), mark = markOf(L.ice, 0.6), meshes = [];
    const shards = pick.map((q) => {
      const o = this.mesh(iceShardGeometry, skin), c = this.mesh(iceShardGeometry, heart), m = this.mesh(discGeometry, mark);
      c.renderOrder = 7;
      const low = this.screensView(q.x, q.z) ? 0.2 : 1, h = low * (d.ring ? 0.9 + Math.random() * 0.9 : 1.6), out = Math.atan2(q.z - d.z, q.x - d.x);
      for (const mm of [o, c]) {
        mm.position.set(q.x, q.y - 0.1, q.z);
        mm.rotation.set(0, -out, 0);
        mm.rotateZ(-(0.15 + Math.random() * 0.35) * (d.ring ? 1 : 0));
      }
      m.position.set(q.x, q.y + 0.05, q.z);
      m.scale.setScalar(0.9 + Math.random() * 0.5);
      meshes.push(o, c, m);
      if (!this.blocksView(q.x, q.z)) this.sprite('puff', q.x, q.y + 0.5, q.z, { hex: 0xe8f8ff, size: 1.2, grow: 1.8, life: 0.8, opacity: 0.55, rise: 0.5 });
      return { o, c, h, q };
    });
    if (d.ring === 0) {
      const y = d.y ?? this.y(d.x, d.z);
      this.flash(d.x, y + 1, d.z, L.ice, 2, 0.3);
      this.shockRing(d.x, this.y(d.x, d.z), d.z, d.radius, L.edge, { life: 0.6 + d.rings * 0.11, dust: null });
    }
    if (d.ring === d.rings - 1) this.ring(d.x, d.z, d.radius, L.accent, 0.6, this.y(d.x, d.z));
    const life = 2.2;
    this.play(life, (age) => {
      const up = Math.min(1, age / 0.1), gone = age > 1.1;
      for (const sh of shards) {
        const k = gone ? 0 : up;
        sh.o.scale.set(k, Math.max(0.01, sh.h * k), k);
        sh.c.scale.set(k * 0.55, Math.max(0.01, sh.h * k * 1.02), k * 0.55);
        sh.o.visible = sh.c.visible = k > 0.02;
        if (gone && !sh.shattered) {
          sh.shattered = true;
          for (let i = 0; i < 4; i++) s.one('square', sh.q.x, sh.q.y + 0.6, sh.q.z, i % 2 ? 0xffffff : L.edge, { vx: (Math.random() - 0.5) * 3, vy: 1.5 + Math.random() * 2, vz: (Math.random() - 0.5) * 3, life: 0.5, size: 0.16, gravity: 9, spin: 6 });
        }
      }
      mark.opacity = 0.6 * Math.min(1, (life - age) / 0.8);
    }, () => this.drop(meshes, [skin, heart, mark]));
  }

  // A skill charging while its key is held. Fireball: a circle of fire opens under the caster and widens,
  // flames licking up round it, and the fireball itself swells in the hand. Piercing shot: light gathers on
  // the drawn arrow, motes drawn in to it, brighter the longer it is held.
  chargeOf(look) {
    const p = this.game.player, group = new THREE.Group(), fire = look === 'fire', L = fire ? ARTS.fire : ARTS.arrow, mats = [];
    let circle = null;
    if (fire) {
      circle = this.runeCircle({ edge: L.edge, accent: L.accent });
      group.add(circle.group);
      mats.push(...circle.mats);
    }
    const orbMat = glow(L.edge, 0.85), coreMat = additive(L.core, 0.9), orb = new THREE.Mesh(ballGeometry, orbMat), core = new THREE.Mesh(ballGeometry, coreMat);
    orb.renderOrder = 9;
    core.renderOrder = 10;
    group.add(orb, core);
    mats.push(orbMat, coreMat);
    return { group, mats, tick: (dt, clock) => {
      const k = this.charge?.k ?? 0, gy = this.y(p.x, p.z), y = p.y ?? gy, cq = this.camera?.quaternion, fx = cq ? -2 * (cq.x * cq.z + cq.w * cq.y) : 0, fz = cq ? -(1 - 2 * (cq.x * cq.x + cq.y * cq.y)) : 1, fl = Math.hypot(fx, fz) || 1, hx = p.x + (fx / fl) * 0.6, hz = p.z + (fz / fl) * 0.6;
      if (circle) {
        circle.group.position.set(p.x, Math.min(y, gy) + 0.1, p.z);
        circle.group.scale.setScalar(1.2 + 2.4 * k);
        circle.group.rotation.y = clock * (1 + 2 * k);
        circle.inner.rotation.y = -clock * 2.4;
        for (const m of circle.mats) m.opacity = 0.5 + 0.4 * k;
        if (Math.random() < dt * (6 + 20 * k)) {
          const a = Math.random() * Math.PI * 2, rr = (1.2 + 2.4 * k) * (0.6 + Math.random() * 0.4);
          this.sprite('flame', p.x + Math.cos(a) * rr, gy + 0.4, p.z + Math.sin(a) * rr, { hex: Math.random() < 0.5 ? L.edge : L.accent, size: 0.8 + k, grow: 1.4, life: 0.45, opacity: 0.7, rise: 1.6, order: 8 });
        }
      }
      // fire swells over the head, clear of the body; the bow's light gathers at the drawn arrow
      const size = fire ? 0.7 + 1.3 * k : 0.6 + 1.2 * k;
      if (fire) orb.position.set(p.x, y + 3.1 + size * 0.3, p.z);
      else orb.position.set(hx, y + 1.3, hz);
      core.position.copy(orb.position);
      orb.scale.setScalar(size * (1 + 0.06 * Math.sin(clock * 20)));
      core.scale.setScalar(size * 0.5);
      orbMat.opacity = fire ? 0.75 : 0.3 + 0.5 * k;
      if (fire && Math.random() < dt * (12 + 20 * k)) this.sprite('flame', orb.position.x + (Math.random() - 0.5) * size * 0.4, orb.position.y, orb.position.z + (Math.random() - 0.5) * size * 0.4, { hex: Math.random() < 0.5 ? L.edge : L.accent, size: size * 0.9, grow: 1.3, life: 0.35, opacity: 0.8, rise: 1.2, order: 11 });
      if (Math.random() < dt * (10 + 30 * k)) {
        const a = Math.random() * Math.PI * 2, rr = 1.2 + Math.random(), o = orb.position;
        this.sparks.one('square', o.x + Math.cos(a) * rr, o.y + (Math.random() - 0.5), o.z + Math.sin(a) * rr, Math.random() < 0.5 ? L.edge : L.core, { vx: -Math.cos(a) * rr * 3, vz: -Math.sin(a) * rr * 3, life: 0.3, size: 0.14 });
      }
    } };
  }

  // Wind walk while it lasts: gusts curling round the feet, and, while the walker is up on the air, a
  // ring of wind under each step that fades as they move on.
  windWalkOf(L) {
    const p = this.game.player, group = new THREE.Group();
    return { group, mats: [], tick: (dt) => {
      const floor = this.game.standY?.(p.x, p.z) ?? this.y(p.x, p.z), y = p.y ?? floor, aloft = y > floor + 0.6;
      if (Math.random() < dt * 8) {
        const a = Math.random() * Math.PI * 2;
        this.sparks.one('swirl', p.x + Math.cos(a) * 0.6, y + 0.2, p.z + Math.sin(a) * 0.6, Math.random() < 0.6 ? L.edge : L.core, { vx: -Math.sin(a) * 2, vy: 0.6, vz: Math.cos(a) * 2, life: 0.5, size: 0.22, spin: 8 });
      }
      this.windStep = (this.windStep ?? 0) - dt;
      if (aloft && this.windStep <= 0) {
        this.windStep = 0.22;
        this.sprite('halo_ring', p.x, y + 0.04, p.z, { face: 'ground', hex: L.edge, size: 0.8, grow: 1.8, life: 0.5, opacity: 0.7, order: 5 });
      }
    } };
  }

  // Sovereign form taken: a violet column falls on the hero, wings of light flare open and a ring is thrown out.
  sovereignRise(L) {
    const p = this.game.player, y = p.y ?? this.y(p.x, p.z);
    this.ascend(L);
    this.wings(L, 1.4);
    this.starFlare(p.x, y + 1.6, p.z, L.edge, 1.1, 0.7);
    this.shockRing(p.x, this.y(p.x, p.z), p.z, 9, L.edge, { life: 0.6, dust: 0x3a2a44 });
  }

  // Sovereign form while it lasts: a wide circle of runes turning on the ground under the floating hero,
  // a fainter ring beyond it, violet flame licking up round the body and motes rising.
  sovereignAura(L) {
    const p = this.game.player, group = new THREE.Group(), c = this.runeCircle(L), outerMat = glow(L.accent, 0.4), outer = new THREE.Mesh(ringGeometry, outerMat);
    outer.rotation.x = -Math.PI / 2;
    outer.renderOrder = 5;
    // the transcendental aura: a soft violet glow wrapping the body, breathing
    const skinMat = glow(L.edge, 0.14), skin = new THREE.Mesh(puffGeometry, skinMat);
    skin.renderOrder = 6;
    group.add(c.group, outer, skin);
    return { group, mats: [...c.mats, outerMat, skinMat], tick: (dt, clock) => {
      const gy = this.y(p.x, p.z), y = p.y ?? gy;
      skin.position.set(p.x, y + 1, p.z);
      skin.scale.set(1.15, 1.6, 1.15).multiplyScalar(1 + Math.sin(clock * 3) * 0.04);
      skinMat.opacity = 0.12 + 0.05 * Math.sin(clock * 3);
      c.group.position.set(p.x, gy + 0.1, p.z);
      c.group.scale.setScalar(4.6);
      c.group.rotation.y = clock * 0.5;
      c.inner.rotation.y = -clock * 1.1;
      outer.position.set(p.x, gy + 0.11, p.z);
      outer.scale.setScalar(6.2 + Math.sin(clock * 2) * 0.2);
      outerMat.opacity = 0.3 + 0.12 * Math.sin(clock * 3);
      if (Math.random() < dt * 14) {
        const a = Math.random() * Math.PI * 2;
        this.sprite('flame_jet', p.x + Math.cos(a) * 0.35, y + 0.6 + Math.random() * 0.6, p.z + Math.sin(a) * 0.35, { hex: Math.random() < 0.6 ? L.edge : L.accent, size: 0.9 + Math.random() * 0.6, grow: 1.3, life: 0.5, opacity: 0.55, rise: 1.4, order: 9 });
      }
      if (Math.random() < dt * 4) this.sprite('glow', p.x, y + 1, p.z, { hex: L.edge, size: 3.2, grow: 1.2, life: 0.6, opacity: 0.22, order: 8 });
      if (Math.random() < dt * 18) {
        const a = Math.random() * Math.PI * 2, r = 1 + Math.random() * 3.6;
        this.sparks.one('swirl', p.x + Math.cos(a) * r, gy + 0.2, p.z + Math.sin(a) * r, Math.random() < 0.6 ? L.edge : L.core, { vy: 1.6 + Math.random() * 1.4, life: 1, size: 0.2, spin: 3 });
      }
    } };
  }

  // The world held still: a faint pale dome over all of it and a clock face turning at its heart, and over
  // each creature it holds a slow mote now and then, until the last of them is slain.
  stillField() {
    const st = this.game.actives.still, group = new THREE.Group(), tint = glow(0xd8d0ff, 0.06), edge = glow(0xd8d0ff, 0.5);
    tint.side = THREE.DoubleSide;
    const dome = new THREE.Mesh(domeGeometry, tint), face = new THREE.Mesh(ringGeometry, edge);
    face.rotation.x = -Math.PI / 2;
    group.add(dome, face);
    const gy = this.y(st.x, st.z);
    dome.position.set(st.x, gy, st.z);
    dome.scale.set(st.r, st.r * 0.45, st.r);
    face.position.set(st.x, gy + 0.12, st.z);
    face.scale.setScalar(Math.max(2, st.r * 0.2));
    return { group, mats: [tint, edge], tick: (dt, clock) => {
      const now = this.game.actives.still;
      if (!now) return;
      face.rotation.z = clock * 0.15;
      edge.opacity = 0.35 + 0.15 * Math.sin(clock * 1.5);
      for (const e of now.held) {
        if (Math.random() > dt * 1.5) continue;
        this.sparks.one('swirl', e.x, (e.y ?? this.y(e.x, e.z)) + (e.h ?? 1.6) + 0.5, e.z, 0xd8d0ff, { vy: 0.12, life: 1.6, size: 0.4, spin: 0.4 });
      }
    } };
  }

  // Heaven cleave, by beat. poise: light gathers on the sword held out ahead. raise: as the sword goes up a
  // blade of gold light grows out of it, many times its length, and an orange-yellow aura burns up round
  // the hero. strike: the blade of light comes down ahead. wave: a great crescent runs out along the cut,
  // a sheet of light standing along all of it, the ground splitting and thrown up behind it.
  heavenCleaveFx(d, L) {
    const p = this.game.player, s = this.sparks;
    if (d.phase === 'poise') {
      const y = d.y ?? this.y(d.x, d.z);
      this.ring(d.x, d.z, 2.2, L.edge, 0.5, this.y(d.x, d.z));
      this.sprite('glow', d.x + d.ux * 0.8, y + 1.1, d.z + d.uz * 0.8, { hex: L.accent, size: 1.4, grow: 1.6, life: 0.5, opacity: 0.7, order: 9 });
      return;
    }
    if (d.phase === 'raise') {
      const blade = glow(L.edge, 0.7), core = additive(L.core, 0.9), bm = this.mesh(sheetGeometry, blade), cm = this.mesh(sheetGeometry, core);
      cm.renderOrder = 12;
      bm.renderOrder = 11;
      const gy = this.y(d.x, d.z), hand = new THREE.Vector3(), tip = new THREE.Vector3(), side = new THREE.Vector3();
      this.groundFlash(d.x, gy, d.z, 3, L.edge, 0.5);
      const e = this.play(CLEAVE_RAISE + CLEAVE_STRIKE + 1, (age, dt) => {
        const r = this.riteOf('cleave');
        if (!r || r.phase === 'wave') return void (e.life = Math.min(e.life, age + 0.01));
        const y = p.y ?? gy;
        // the blade's angle: upright over the head while it rises, then swung down to lie ahead
        const up = Math.min(1, age / CLEAVE_RAISE), down = r.phase === 'strike' ? Math.min(1, r.t / CLEAVE_STRIKE) : 0;
        const len = 2 + 16 * (1 - (1 - up) ** 2), ang = (Math.PI / 2) * (1 - down ** 2) - 0.12 * down; // from straight up to a little below level
        hand.set(p.x + d.ux * 0.3, y + 2.4 - down * 0.9, p.z + d.uz * 0.3);
        tip.set(hand.x + d.ux * Math.cos(ang) * len, hand.y + Math.sin(ang) * len, hand.z + d.uz * Math.cos(ang) * len);
        this.stretch(bm, hand, tip);
        this.stretch(cm, hand, tip);
        side.set(-d.uz, 0, d.ux);
        bm.lookAt(tip);
        cm.lookAt(tip);
        bm.position.copy(hand).lerp(tip, 0.5);
        cm.position.copy(bm.position);
        bm.scale.set(0.55 + up * 0.5, 0.18, hand.distanceTo(tip));
        cm.scale.set(0.16 + up * 0.12, 0.08, hand.distanceTo(tip));
        blade.opacity = 0.55 + 0.25 * Math.sin(age * 30);
        // the aura round the hero, rising flame of orange and gold
        for (let n = Math.round(dt * (12 + 30 * up)); n > 0; n--) {
          const a = Math.random() * Math.PI * 2, rr = 0.3 + Math.random() * 0.5;
          this.sprite('flame_jet', p.x + Math.cos(a) * rr, y + 0.4 + Math.random() * 1.2, p.z + Math.sin(a) * rr, { hex: Math.random() < 0.5 ? L.flame : L.accent, size: 1 + up * 1.2, grow: 1.4, life: 0.45, opacity: 0.6, rise: 2.2, order: 9 });
        }
        if (Math.random() < dt * 10) this.sprite('glow', p.x, y + 1.2, p.z, { hex: L.edge, size: 3 + up * 2, grow: 1.2, life: 0.4, opacity: 0.3, order: 8 });
        if (Math.random() < dt * 40) s.one('square', tip.x + (Math.random() - 0.5), tip.y + (Math.random() - 0.5), tip.z + (Math.random() - 0.5), Math.random() < 0.5 ? L.core : L.accent, { vy: -1, life: 0.4, size: 0.25, spin: 6 });
      }, () => this.drop([bm, cm], [blade, core]));
      return;
    }
    if (d.phase === 'strike') {
      const y = d.y ?? this.y(d.x, d.z);
      this.pixelCast({ ...d, dx: d.ux, dz: d.uz }, ['pixel-cleave', 'forward']);
      this.flash(d.x + d.ux * 2, y + 1.6, d.z + d.uz * 2, L.edge, 2.4, 0.3);
      return;
    }
    if (d.phase !== 'wave') return;
    const len = d.length ?? 70, width = d.width ?? 7, gy = this.y(d.x, d.z);
    this.cleaveWave({ x: d.x, z: d.z, dx: d.ux, dz: d.uz, length: len, width: width * 1.4 }, L);
    this.starFlare(d.x + d.ux * 3, gy + 1.6, d.z + d.uz * 3, L.edge, 1.6, 0.6);
    // a standing sheet of gold light along the cut, rising as it passes, then fading slowly; it starts well
    // down the cut so it never floods the camera behind the hero
    const a = new THREE.Vector3(d.x + d.ux * 9, gy, d.z + d.uz * 9), b = new THREE.Vector3(d.x + d.ux * len, gy, d.z + d.uz * len);
    const wall = glow(L.edge, 0.45), heart = additive(L.core, 0.8), wm = this.sheet(a, b, 1, 0.4, wall), hm = this.sheet(a, b, 1, 0.12, heart);
    hm.renderOrder = 7;
    const dusted = new Set();
    this.play(CLEAVE_WAVE + 1.6, (age) => {
      const k = Math.min(1, age / CLEAVE_WAVE), fade = age < CLEAVE_WAVE ? 1 : Math.max(0, 1 - (age - CLEAVE_WAVE) / 1.6);
      const reach = a.clone().lerp(b, k);
      for (const m of [wm, hm]) {
        m.position.copy(a).lerp(reach, 0.5);
        m.scale.z = Math.max(0.01, a.distanceTo(reach));
      }
      wm.scale.y = 12 * fade;
      hm.scale.y = 14 * fade;
      wm.position.y = gy + 6 * fade;
      hm.position.y = gy + 7 * fade;
      wall.opacity = 0.45 * fade;
      heart.opacity = 0.8 * fade;
      // dust and rock thrown up out of the gorge as the cut passes each stretch of it
      const step = Math.floor(k * len / 6);
      for (let i = 0; i <= step; i++) {
        if (dusted.has(i)) continue;
        dusted.add(i);
        const at = Math.min(len, 3 + i * 6), x = d.x + d.ux * at, z = d.z + d.uz * at, y = this.y(x, z);
        if (this.blocksView(x, z)) continue;
        this.dust(x, y, z, width * 0.5, 6, 0x8a7a64);
        if (i % 2 === 0) this.rubble(x, y, z, 6, 6, 0x6e5a48, 0x6a2a04, 1.4);
        s.burst(x, y + 1, z, L.edge, 10, 4);
      }
    }, () => this.drop([wm, hm], [wall, heart]));
    this.game.emit('tremor', { intensity: 1, x: d.x, z: d.z, source: 'skill' });
  }

  // Cataclysmic nova's casting circle: a circle of runes in molten orange opens under the caster, the ground
  // glows in it and embers rise, and a faint ring shows how far the eruption will reach.
  novaFxRite(d, L) {
    if (d.phase !== 'circle') return;
    const p = this.game.player, gy = this.y(d.x, d.z), c = this.runeCircle({ edge: L.edge, accent: L.accent });
    const heatMat = glow(L.edge, 0.0), heat = this.mesh(discGeometry, heatMat), reachMat = glow(L.accent, 0), reach = this.mesh(ringGeometry, reachMat);
    reach.rotation.x = -Math.PI / 2;
    this.scene.add(c.group);
    c.group.position.set(d.x, gy + 0.1, d.z);
    heat.position.set(d.x, gy + 0.08, d.z);
    reach.position.set(d.x, gy + 0.12, d.z);
    const r = d.radius ?? 14, T = d.time ?? NOVA_CIRCLE, life = T + 2.2, frost = d.look === 'frost';
    this.play(life, (age, dt) => {
      const k = Math.min(1, age / T), fade = age < T ? 1 : Math.max(0, 1 - (age - T) / 1.4);
      c.group.scale.setScalar(0.5 + 3.5 * (1 - (1 - k) ** 3));
      c.group.rotation.y = age * 1.2;
      c.inner.rotation.y = -age * 2.6;
      for (const m of c.mats) m.opacity = 0.8 * fade;
      heat.scale.setScalar(3.6 * k);
      heatMat.opacity = 0.3 * k * fade * (0.85 + Math.random() * 0.15);
      reach.scale.setScalar(r * k);
      reachMat.opacity = 0.45 * k * (age < T ? 1 : 0);
      if (age < T && Math.random() < dt * 40) {
        const a = Math.random() * Math.PI * 2, rr = Math.random() * 3.6;
        this.sparks.one(Math.random() < 0.4 ? 'square' : 'swirl', d.x + Math.cos(a) * rr, gy + 0.2, d.z + Math.sin(a) * rr, Math.random() < 0.5 ? L.edge : L.accent, { vy: 2 + Math.random() * 3, life: 0.7, size: 0.22, spin: 5 });
      }
      if (age < T && Math.random() < dt * 8) this.sprite(frost ? 'puff' : 'flame', p.x + (Math.random() - 0.5) * 2, gy + 0.6, p.z + (Math.random() - 0.5) * 2, { hex: L.edge, size: 1.4, grow: 1.4, life: 0.5, opacity: 0.5, rise: 1.6, order: 8 });
    }, () => {
      this.scene.remove(c.group);
      this.drop([heat, reach], [...c.mats, heatMat, reachMat]);
    });
  }

  // One ring of the nova's eruption: the ground cracks open glowing on each point of it and a pillar of lava
  // bursts up, white-yellow at its heart under an orange skin, flinging molten blobs and black crust, then
  // falls back, leaving a scorch that cools from orange to black.
  novaRing(d, L) {
    const s = this.sparks, all = d.points ?? [], cap = 16, pick = all.length > cap ? all.filter((_, i) => i % Math.ceil(all.length / cap) === 0) : all;
    const skin = glow(L.edge, 0.95), heart = additive(L.core, 0.95), scorch = markOf(L.edge, 0.8), meshes = [];
    const pillars = pick.map((q, i) => {
      const o = this.mesh(pillarGeometry, skin), c = this.mesh(pillarGeometry, heart), mark = this.mesh(discGeometry, scorch);
      c.renderOrder = 7;
      // a pillar between the camera and the hero only spits low, so the eruption never fills the screen
      const low = this.screensView(q.x, q.z) ? 0.15 : 1;
      const w = d.ring ? 0.5 + Math.random() * 0.35 : 1.1, h = low * (d.ring ? 3 + Math.random() * 3.5 : 7) * (1 - 0.4 * (d.d / Math.max(1, d.radius)));
      for (const m of [o, c]) m.position.set(q.x, q.y - 0.2, q.z);
      mark.position.set(q.x, q.y + 0.06, q.z);
      mark.scale.setScalar(w * 2.2);
      meshes.push(o, c, mark);
      if (i % 2 === 0 && low === 1 && !this.blocksView(q.x, q.z)) this.sprite('explosion', q.x, q.y + h * 0.35, q.z, { size: 1.6 + w * 2, grow: 1.3, life: 0.55, opacity: 1, fade: 0.5, order: 8 });
      for (let n = 0; n < 4; n++) s.one('square', q.x, q.y + 0.5, q.z, n % 2 ? L.accent : L.core, { vx: (Math.random() - 0.5) * 5, vy: 6 + Math.random() * 6, vz: (Math.random() - 0.5) * 5, life: 1, size: 0.28, gravity: 14, spin: 6 });
      if (i % 3 === 0) s.one('square', q.x, q.y + 0.4, q.z, L.crust, { vx: (Math.random() - 0.5) * 4, vy: 5 + Math.random() * 3, vz: (Math.random() - 0.5) * 4, life: 1.1, size: 0.35, gravity: 14, spin: 4 });
      return { o, c, w, h };
    });
    // the sparks for the points not given a pillar
    for (const q of all) if (!pick.includes(q) && Math.random() < 0.5) s.one('square', q.x, q.y + 0.3, q.z, L.edge, { vy: 5 + Math.random() * 3, life: 0.7, size: 0.3, gravity: 12, spin: 5 });
    if (d.ring === 0) {
      const y = d.y ?? this.y(d.x, d.z);
      this.flash(d.x, y + 1.2, d.z, L.edge, 2.6, 0.35);
      this.shockRing(d.x, this.y(d.x, d.z), d.z, d.radius, L.edge, { life: 0.9 + d.rings * 0.11, dust: 0x3a2a22 });
    }
    if (d.ring === d.rings - 1) this.ring(d.x, d.z, d.radius, L.accent, 0.7, this.y(d.x, d.z));
    const life = 3.2;
    this.play(life, (age) => {
      const up = Math.min(1, age / 0.12), fall = age < 0.45 ? 0 : Math.min(1, (age - 0.45) / 0.4);
      for (const pl of pillars) {
        const h = pl.h * up * (1 - fall), w = pl.w * (1 + 0.3 * Math.sin(age * 40)) * (1 - 0.5 * fall);
        pl.o.scale.set(w, Math.max(0.01, h), w);
        pl.c.scale.set(w * 0.45, Math.max(0.01, h * 1.02), w * 0.45);
        pl.o.visible = pl.c.visible = h > 0.02;
      }
      // the scorch cools from glowing orange to a dark burn, then fades
      const cool = Math.min(1, age / 2.2);
      scorch.color.setHex(cool < 0.5 ? L.edge : cool < 0.8 ? L.ember : L.dark);
      scorch.opacity = 0.8 * Math.min(1, (life - age) / 0.6);
    }, () => this.drop(meshes, [skin, heart, scorch]));
  }

  // Celestial judgment, by beat. open: high over the point the clouds part in a ring and a sunburst turns in
  // the gap, a shaft of gold light widening down to a circle of runes on the ground. fall: a colossal sword
  // drops out of the light, point first, and is driven deep into the ground; it stands there, its aura
  // burning in pulses (judgmentPulse), for the aura's time, then breaks up into light. land: the blow.
  judgmentFx(d, L) {
    const s = this.sparks, gy = Number.isFinite(d.ty) ? d.ty : this.y(d.tx, d.tz), sky = gy + 42, r = d.radius ?? 10;
    if (d.phase === 'open') {
      const T = d.time ?? 1.4, c = this.runeCircle({ edge: L.edge, accent: L.accent }), shaft = glow(L.accent, 0), core = additive(L.core, 0);
      const sm = this.mesh(pillarGeometry, shaft), cm = this.mesh(pillarGeometry, core);
      cm.renderOrder = 7;
      this.scene.add(c.group);
      c.group.position.set(d.tx, gy + 0.1, d.tz);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2, x = d.tx + Math.cos(a) * 5, z = d.tz + Math.sin(a) * 5;
        this.sprite('smoke', x, sky, z, { hex: 0xfff1dc, size: 9, grow: 1.5, life: T + 2.6, opacity: 0.75, drift: { x: Math.cos(a) * 6, z: Math.sin(a) * 6 }, fade: 2, order: 4 });
      }
      this.sprite('rays', d.tx, sky - 1, d.tz, { face: 'ground', hex: L.accent, size: 6, grow: 4, life: T + 1.2, opacity: 0.9, spin: 0.6, fade: 1.5, order: 6 });
      this.sprite('glow', d.tx, sky - 2, d.tz, { hex: L.core, size: 10, grow: 2, life: T + 1, opacity: 0.8, order: 6 });
      this.play(T + JUDGMENT_FALL + 0.4, (age) => {
        const k = Math.min(1, age / T), fade = age < T + JUDGMENT_FALL ? 1 : Math.max(0, 1 - (age - T - JUDGMENT_FALL) / 0.4);
        sm.position.set(d.tx, gy, d.tz);
        cm.position.set(d.tx, gy, d.tz);
        sm.scale.set(0.4 + r * 0.35 * k, sky - gy, 0.4 + r * 0.35 * k);
        cm.scale.set(0.2 + r * 0.1 * k, sky - gy, 0.2 + r * 0.1 * k);
        shaft.opacity = 0.22 * k * fade;
        core.opacity = 0.5 * k * fade;
        c.group.scale.setScalar(Math.max(0.5, r * (1 - (1 - k) ** 3)));
        c.group.rotation.y = age * 0.7;
        c.inner.rotation.y = -age * 1.6;
        for (const m of c.mats) m.opacity = 0.75 * fade;
      }, () => {
        this.scene.remove(c.group);
        this.drop([sm, cm], [shaft, core, ...c.mats]);
      });
      return;
    }
    if (d.phase === 'fall') {
      const fall = d.time ?? 0.45, stay = 5 + 0.2, sword = this.giantSword(L), trail = glow(L.accent, 0.6), tm = this.mesh(sheetGeometry, trail);
      tm.renderOrder = 6;
      const top = gy + 64, sink = gy - 7, length = 30; // the sword's length; it stands with its point `sink` deep
      this.play(fall + stay + 0.8, (age, dt) => {
        const k = Math.min(1, age / fall), tipY = top + (sink - top) * k * k;
        sword.group.position.set(d.tx, tipY, d.tz);
        if (age < fall) {
          tm.visible = true;
          const a = new THREE.Vector3(d.tx, tipY + length, d.tz), b = new THREE.Vector3(d.tx, Math.min(sky + 20, tipY + length + 26), d.tz);
          this.stretch(tm, a, b);
          tm.scale.x = 1.6;
          tm.scale.y = 0.4;
        } else tm.visible = false;
        const end = age - fall - stay;
        if (end > 0) {
          // it breaks up into light
          const f = Math.min(1, end / 0.8);
          for (const m of sword.mats) m.opacity = m.userData.base * (1 - f);
          if (Math.random() < 0.6) s.one('swirl', d.tx + (Math.random() - 0.5) * 2, gy + Math.random() * 22, d.tz + (Math.random() - 0.5) * 2, L.accent, { vy: 3, life: 0.8, size: 0.4, spin: 4 });
        } else if (age > fall && Math.random() < dt * 10) {
          this.sprite('flame_jet', d.tx + (Math.random() - 0.5) * 1.6, gy + 1 + Math.random() * 3, d.tz + (Math.random() - 0.5) * 1.6, { hex: Math.random() < 0.5 ? L.edge : L.accent, size: 2, grow: 1.4, life: 0.6, opacity: 0.55, rise: 2.5, order: 8 });
        }
      }, () => {
        this.scene.remove(sword.group);
        this.drop([tm], [trail, ...sword.mats]);
      });
      return;
    }
    if (d.phase !== 'land') return;
    this.starFlare(d.tx, gy + 4, d.tz, L.accent, 2.4, 0.8);
    this.flash(d.tx, gy + 3, d.tz, L.core, 4, 0.45);
    this.shockRing(d.tx, gy, d.tz, r * 1.6, L.edge, { life: 0.8, dust: 0x8a7a64 });
    this.shockwall(d.tx, gy, d.tz, r * 1.3, L.accent, 0.7, 3.4);
    this.ring(d.tx, d.tz, r, L.edge, 0.6, gy);
    this.ring(d.tx, d.tz, r * 1.4, L.accent, 0.9, gy);
    this.cracks(d.tx, d.tz, 10, r * 0.9, L.edge, 3);
    this.rubble(d.tx, gy, d.tz, 16, 9, 0x6e5a48, 0x6a3a04, 1.8);
    this.dust(d.tx, gy, d.tz, r * 0.6, 14, 0x9a8a70);
    // the dome of its aura swelling out, gold over white
    const dm = glow(L.accent, 0.35), dome = this.mesh(domeGeometry, dm);
    dome.position.set(d.tx, gy, d.tz);
    this.play(0.9, (age) => {
      const k = age / 0.9;
      dome.scale.set(r * (0.3 + 0.9 * (1 - (1 - k) ** 3)), r * 0.7 * (0.3 + 0.9 * k), r * (0.3 + 0.9 * (1 - (1 - k) ** 3)));
      dm.opacity = 0.35 * (1 - k);
    }, () => this.drop([dome], [dm]));
    s.burst(d.tx, gy + 2, d.tz, L.accent, 40, 8);
    s.burst(d.tx, gy + 2, d.tz, L.core, 20, 6);
  }

  // A pulse of the sword's aura while it stands in the ground: a gold ring of light and sparks rising.
  judgmentPulse(d, L) {
    const y = this.y(d.x, d.z), r = d.r ?? 8;
    this.shockRing(d.x, y, d.z, r, L.accent, { life: 0.5, dust: null });
    this.ring(d.x, d.z, r * 0.6, L.edge, 0.4, y);
    this.sprite('glow', d.x, y + 6, d.z, { hex: L.edge, size: 8, grow: 1.4, life: 0.5, opacity: 0.35, order: 8 });
    this.sparks.rise(d.x, y + 0.2, d.z, L.accent, 14, r * 0.5, 4);
  }

  // The colossal sword of Celestial judgment, standing on its point at the group's origin: a broad blade
  // of white steel with a gold edge glowing round it and a white-hot line down the middle, a wide gold
  // crossguard, a wrapped grip and a pommel stone. About 30 tiles long.
  giantSword(L) {
    const group = new THREE.Group(), mats = [];
    const mat = (m, base) => (m.userData.base = base, mats.push(m), m);
    const steel = mat(stoneOf(L.steel, 0x6a5a40), 1), gold = mat(stoneOf(L.accent, 0x8a5a00), 1), grip = mat(stoneOf(0x4a2a14, 0), 1);
    const edgeGlow = mat(glow(L.edge, 0.45), 0.45), line = mat(additive(L.core, 0.9), 0.9);
    const part = (m, sx, sy, sz, y, order = 5) => {
      const mesh = new THREE.Mesh(cubeGeometry, m);
      mesh.scale.set(sx, sy, sz);
      mesh.position.y = y;
      mesh.renderOrder = order;
      group.add(mesh);
      return mesh;
    };
    // the point: three narrowing blocks under the blade
    part(steel, 0.8, 1.4, 0.3, 0.7);
    part(steel, 1.6, 1.4, 0.34, 2);
    part(steel, 2.3, 20, 0.4, 12.6); // the blade
    part(edgeGlow, 3.1, 22.4, 0.7, 11.4, 6);
    part(line, 0.22, 21, 0.46, 12, 12);
    part(gold, 7.2, 1, 1.1, 23.1); // the crossguard, with its tips turned up
    part(gold, 0.9, 1.6, 1.1, 23.9).position.x = -3.6;
    part(gold, 0.9, 1.6, 1.1, 23.9).position.x = 3.6;
    part(grip, 0.8, 4.6, 0.8, 25.9);
    part(gold, 1.6, 1.4, 1.6, 28.9); // the pommel
    for (const m of mats) m.transparent = true;
    this.scene.add(group);
    return { group, mats };
  }

  update(dt, clock) {
    const g = this.game, act = g.actives, p = g.player;
    this.sparks.update(dt);
    this.updateBladeCharge(dt, clock);
    this.updateArts(dt, clock);
    this.updateDive(dt);
    for (const f of [...this.fx]) {
      if (!this.fx.includes(f)) continue; // ended early this frame, to make room for one an ending effect began
      f.age += dt;
      if (f.age < f.life) f.update(f.age, dt);
      else {
        f.dispose();
        this.fx.splice(this.fx.indexOf(f), 1);
      }
    }
    for (const r of [...this.rings]) {
      r.life -= dt;
      const k = 1 - r.life / r.span;
      r.mesh.scale.setScalar(r.size * (0.25 + 0.75 * k));
      r.mesh.material.opacity = 0.85 * (1 - k);
      if (r.life <= 0) {
        this.scene.remove(r.mesh);
        r.mesh.material.dispose();
        this.rings.splice(this.rings.indexOf(r), 1);
      }
    }
    for (const z of [...this.zaps]) {
      z.life -= dt;
      if (z.life <= 0) this.dropZap(z);
      else for (const p of z.parts) p.visible = Math.random() > 0.12;
    }
    for (const pf of [...this.puffs]) {
      if (pf.age + dt >= pf.life) this.dropPuff(pf);
      else this.stepPuff(pf, dt);
    }
    // bolts in flight (archetype-specific 3D projectiles oriented along full 3D velocity)
    for (const [shot, entry] of this.bolts) if (!act.shots.includes(shot)) {
      this.scene.remove(entry.group);
      for (const mat of entry.materials) mat.dispose();
      this.bolts.delete(shot);
    }
    for (const shot of act.shots) {
      let entry = this.bolts.get(shot);
      const hex = colourOf(shot.look, shot.id);
      if (!entry) {
        entry = this.buildShotFx(shot, hex);
        this.bolts.set(shot, entry);
        const big = (shot.size ?? 1) * (1 + 0.5 * (shot.look === 'arrow' ? shot.charge ?? 0 : 0));
        if (big !== 1) entry.group.scale.setScalar(big);
      }
      if (shot.edge && Math.random() < 0.8) this.sparks.one('square', shot.x, shot.y, shot.z, EDGE_HEX[shot.edge] ?? 0xffffff, { vy: shot.edge === 'ember' ? 0.8 : -0.2, life: 0.35, size: 0.2, spin: 7 });
      if (shot.look === 'fire' && (shot.size ?? 1) > 1.3 && Math.random() < 0.6) this.sprite('flame', shot.x, shot.y, shot.z, { hex: 0xff7a1a, size: shot.size * 0.9, grow: 1.4, life: 0.3, opacity: 0.7, order: 8 });
      entry.group.position.set(shot.x, shot.y, shot.z);
      BOLT_DIR.set(shot.vx, shot.vy ?? 0, shot.vz);
      if (BOLT_DIR.lengthSq() > 1e-6) {
        BOLT_DIR.normalize();
        entry.group.quaternion.setFromUnitVectors(FWD, BOLT_DIR);
      }
      for (let i = 0; i < entry.spinParts.length; i++) {
        const sp = entry.spinParts[i];
        if (shot.look === 'quake') {
          sp.rotation.x += dt * 7;
          sp.rotation.y += dt * 5;
        } else {
          sp.rotation.z += dt * (i % 2 ? -9 : 9);
          sp.rotation.y += dt * (i % 2 ? 6 : -6);
        }
      }
      if (shot.id === 'piercing_shot' && (entry.wake = (entry.wake ?? 0) - dt) <= 0) {
        // a wake of rings round the line it flies, one after another
        entry.wake = 0.05;
        this.ring(shot.x, shot.z, 0.8, ARTS.arrow.edge, 0.25, shot.y - 0.12);
        this.rings[this.rings.length - 1].mesh.quaternion.setFromUnitVectors(UP, BOLT_DIR);
      }
      if (shot.look === 'blackhole') {
        const col = Math.random() < 0.45 ? 0xfff6d6 : Math.random() < 0.7 ? 0xffc94a : 0xd93870;
        this.sparks.one('square', shot.x + (Math.random() - 0.5) * 0.6, shot.y + (Math.random() - 0.5) * 0.4, shot.z + (Math.random() - 0.5) * 0.6, col, { vy: 0.2, life: 0.32, size: 0.2, spin: 8 });
      } else if (shot.look === 'frost') {
        this.sparks.one('square', shot.x, shot.y, shot.z, Math.random() < 0.4 ? 0xffffff : 0x9fe0ff, { vy: -0.3, life: 0.34, size: 0.18, spin: 6 });
      } else if (shot.look === 'lightning') {
        this.sparks.one('square', shot.x + (Math.random() - 0.5) * 0.4, shot.y + (Math.random() - 0.5) * 0.4, shot.z + (Math.random() - 0.5) * 0.4, Math.random() < 0.5 ? 0xffffff : 0x6ecbff, { vy: 0.5, life: 0.22, size: 0.18, spin: 12 });
      } else if (shot.look === 'quake') {
        this.sparks.one('square', shot.x, shot.y, shot.z, Math.random() < 0.5 ? 0x8a725c : 0xff8a2a, { vy: 0.8, life: 0.4, size: 0.22, gravity: 8, spin: 6 });
      } else if (shot.look === 'wail') {
        this.sparks.one('swirl', shot.x, shot.y, shot.z, Math.random() < 0.5 ? 0x6ee7ff : 0xb37aff, { vy: 0.3, life: 0.35, size: 0.34, spin: 10 });
      } else if (shot.look === 'void') {
        this.sparks.one('swirl', shot.x, shot.y, shot.z, Math.random() < 0.35 ? 0x1a082b : 0xc084fc, { vy: 0.2, life: 0.36, size: 0.28, spin: 8 });
      } else if (shot.look === 'stars' || shot.look === 'space' || shot.look === 'decree' || shot.look === 'giantbane') {
        const starCol = shot.look === 'space' ? (Math.random() < 0.5 ? 0xff77c8 : 0x8a5cff) : Math.random() < 0.5 ? 0xfff6d6 : hex;
        this.sparks.one('square', shot.x + (Math.random() - 0.5) * 0.4, shot.y + (Math.random() - 0.5) * 0.4, shot.z + (Math.random() - 0.5) * 0.4, starCol, { vy: 0.35, life: 0.38, size: 0.22, spin: 8 });
      } else {
        this.sparks.one('swirl', shot.x, shot.y, shot.z, hex, { vy: 0.4, life: 0.35, size: 0.26, spin: 4 });
      }
    }
    // Glowing trails on high-tier bows and enchanted arrows in flight
    for (const a of g.arrows) {
      const theme = BOW_FX_THEMES[a.bowId];
      if (!theme && !a.edge) continue;
      const col = theme?.color ?? (a.edge === 'ember' ? 0xff6a1a : a.edge === 'frost' ? 0x9fe0ff : 0x66c978);
      if (Math.random() < 0.85) {
        this.sparks.one(theme ? 'square' : 'swirl', a.x, a.y, a.z, col, { vy: 0.15, life: 0.28, size: theme ? 0.18 : 0.14, spin: 8 });
      }
    }
    // zones: a ring where they strike, and what falls into them (Starfall's passing stars too)
    this.meteorHead = null; // where a cast meteor is this frame, while one falls (see meteorFlight)
    for (const [zone, m] of this.marks) if (!act.zones.includes(zone)) {
      const passing = [...(m.falling?.values() ?? []), ...(m.extra ?? []).map((e) => e.star)];
      this.drop([...m.meshes, ...passing.flatMap((r) => [r, ...(r.userData.tails ?? [])])], m.materials);
      this.marks.delete(zone);
    }
    for (const zone of act.zones) {
      const haki = zone.look === 'haki' ? hakiPalette(zone.hakiStage, zone.hakiEx) : null;
      const hex = haki?.primary ?? (zone.art ? meteorArt(zone.art).edge : colourOf(zone.look, zone.id));
      let m = this.marks.get(zone);
      if (!m) m = this.markZone(zone, hex);
      const y = zone.self
        ? (p.y ?? this.y(p.x, p.z))
        : (Number.isFinite(zone.startY) ? Math.min(zone.startY, zone.y ?? zone.startY) : Number.isFinite(zone.y) ? zone.y : this.y(zone.x, zone.z));
      m.ring.position.set(zone.x, y + 0.12, zone.z);
      const visR = zone.r;
      m.ring.scale.setScalar(visR * (0.94 + Math.sin(clock * 6) * 0.06));
      m.ring.material.opacity = 0.35 + Math.sin(clock * 8) * 0.15;
      if (m.rock && zone.cast) this.meteorFlight(zone, m, y, dt);
      else if (m.rock) {
        // one great burning rock, coming down slowly, while a ring closes on where it will land
        const h = Math.max(0, zone.wait) * 22, size = m.rock.scale.x;
        m.rock.position.set(zone.x + h * 0.45, y + size + h, zone.z + h * 0.2);
        this.layComet(m.comet, m.rock.position, METEOR_SLOW_DIR, size * 7, size, clock * 3);
        this.shedComet(m.cometL, m.rock.position, METEOR_SLOW_DIR, size * 7, size, dt);
        m.rock.rotation.x += dt * 2.2;
        m.rock.rotation.y += dt * 1.4;
        m.halo.position.copy(m.rock.position);
        m.halo.scale.setScalar(size * (1.35 + Math.sin(clock * 20) * 0.08));
        const left = Math.min(1, Math.max(0, zone.wait) / (m.wait || 1));
        m.countdown.position.set(zone.x, y + 0.14, zone.z);
        m.countdown.scale.setScalar(Math.max(0.3, zone.r * left));
        m.shadow.position.set(zone.x, y + 0.06, zone.z);
        m.shadow.scale.setScalar(zone.r * (1 - left * 0.7));
        m.shadow.material.opacity = 0.45 * (1 - left * 0.6);
        for (let i = 0; i < 3; i++) {
          const k = Math.random();
          this.sparks.one('swirl', m.rock.position.x + size * 0.6 * k, m.rock.position.y + size * 0.9 * k, m.rock.position.z + size * 0.2 * k, i ? 0xff9a3a : 0xffe08a, { vx: 2, vy: 3, life: 0.5, size: size * 0.9, spin: 3 });
        }
        if (Math.random() < 0.5) this.sparks.one('swirl', m.rock.position.x + size, m.rock.position.y + size * 1.4, m.rock.position.z, 0x4a403a, { vx: 1.5, vy: 2, life: 1.2, size: size * 1.2, spin: 1 });
      }
      if (m.falling && zone.shower) this.starShower(zone, m, y, dt, clock);
      else if (m.falling) {
        // Meteor Call: as Starfall, each meteor streaks down out of the sky onto its mark, a burning tail behind
        const live = new Set(zone.falling ?? []);
        for (const [strike, rock] of m.falling) if (!live.has(strike)) {
          for (const part of [rock, ...rock.userData.tails]) this.scene.remove(part);
          m.falling.delete(strike);
        }
        for (const strike of live) {
          let rock = m.falling.get(strike);
          if (!rock) {
            rock = this.mesh(rockGeometry, m.stone);
            rock.scale.setScalar(0.3 + Math.random() * 0.15);
            rock.userData.tails = this.cometParts(m.cometMats, false); // the rock is the head
            m.falling.set(strike, rock);
          }
          const k = Math.max(0, strike.t / METEOR_FALL), gy = this.y(strike.x, strike.z);
          rock.position.set(strike.x + 6 * k, gy + 0.4 + 22 * k, strike.z + 2.5 * k);
          rock.rotation.x += dt * 6;
          const size = rock.scale.x, len = 4.5 + 3 * (1 - k);
          this.layComet(rock.userData.tails, rock.position, METEOR_CALL_DIR, len, size, clock * 3 + strike.x);
          this.shedComet(ARTS.meteor_call, rock.position, METEOR_CALL_DIR, len, size, dt);
        }
      }
      if (m.cloud) {
        // the blizzard's cloud hangs overhead and the frost spreads on the ground beneath it
        m.cloud.position.set(zone.x, y + 7, zone.z);
        m.cloud.rotation.y = clock * 0.4;
        m.cloud.scale.setScalar(zone.r / 6);
        m.frost.position.set(zone.x, y + 0.07, zone.z);
        m.frost.scale.setScalar(zone.r * Math.min(1, (m.age = (m.age ?? 0) + dt) * 2));
      }
      if (m.arrows) {
        // each arrow falls from high over the circle, sticks where it lands a moment, and comes again
        for (const ar of m.arrows) {
          ar.t += dt;
          if (ar.t > ar.end) {
            const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * zone.r, ax = zone.x + Math.cos(a) * r, az = zone.z + Math.sin(a) * r;
            ar.to.set(ax, this.y(ax, az) + 0.3, az);
            ar.from.copy(ar.to).add(ARROW_DROP);
            ar.t = -Math.random() * 0.4;
            ar.end = ARROW_FALL + 0.9;
            ar.landed = false;
          }
          ar.mesh.visible = ar.t >= 0;
          if (ar.t < 0) continue;
          ar.mesh.position.copy(ar.from).lerp(ar.to, Math.min(1, ar.t / ARROW_FALL));
          // a pale streak of air behind each one as it comes down
          if (!ar.landed && Math.random() < 0.5) this.sparks.one('square', ar.mesh.position.x, ar.mesh.position.y + 0.6, ar.mesh.position.z, 0xfff6dc, { vy: 0.4, life: 0.18, size: 0.1 });
          if (ar.t >= ARROW_FALL && !ar.landed) {
            ar.landed = true;
            for (let k = 0; k < 3; k++) this.sparks.one('square', ar.to.x, ar.to.y, ar.to.z, k ? 0x9a8468 : 0xfff0c0, { vx: (Math.random() - 0.5) * 3, vy: 1.6 + Math.random() * 1.5, vz: (Math.random() - 0.5) * 3, life: 0.35, size: 0.14, gravity: 9 });
            if (Math.random() < 0.3) this.sprite('puff', ar.to.x, ar.to.y + 0.1, ar.to.z, { hex: 0xc8b89a, size: 0.6, grow: 1.8, life: 0.45, opacity: 0.5, rise: 0.4 });
          }
        }
      }
      if (m.pulls) {
        // Gravity Crush gathering: the well darkens and spreads, rings close on its middle, matter is drawn in
        m.age = (m.age ?? 0) + dt;
        m.well.position.set(zone.x, y + 0.05, zone.z);
        m.well.scale.setScalar(Math.max(0.1, zone.r * Math.min(1, m.age / 0.35)));
        m.well.material.opacity = 0.55 * Math.min(1, m.age / 0.2);
        m.pulls.forEach((ring, i) => {
          const k = (m.age * 2.8 + i / 3) % 1;
          ring.position.set(zone.x, y + 0.14, zone.z);
          ring.scale.setScalar(Math.max(0.1, zone.r * (1.2 - k)));
          ring.material.opacity = 0.75 * Math.sin(k * Math.PI);
        });
        for (let n = Math.ceil(dt * 50); n > 0; n--) {
          const a = Math.random() * Math.PI * 2, r = zone.r * (0.9 + Math.random() * 0.4);
          this.sparks.one('square', zone.x + Math.cos(a) * r, y + 0.3 + Math.random(), zone.z + Math.sin(a) * r, Math.random() < 0.5 ? ARTS.crush.edge : ARTS.crush.accent, { vx: -Math.cos(a) * r * 2.6, vy: -0.6, vz: -Math.sin(a) * r * 2.6, life: 0.35, size: 0.18, spin: 8 });
        }
      }
      if (m.rune) {
        // Celestial judgment's circle turns on the ground, its ring in the sky over it
        m.rune.group.position.set(zone.x, y + 0.13, zone.z);
        m.rune.group.scale.setScalar(zone.r);
        m.rune.group.rotation.y = clock * 0.6;
        m.rune.inner.rotation.y = -clock * 1.4;
        m.rune.mats[0].opacity = 0.55 + 0.2 * Math.sin(clock * 5);
        m.halo.position.set(zone.x, y + 14, zone.z);
        m.halo.scale.setScalar(zone.r * 0.7);
        m.halo.material.opacity = 0.35 + 0.15 * Math.sin(clock * 3);
      }
      if (zone.look === 'stars' && !zone.shower && Math.random() < 0.3) {
        const a = Math.random() * Math.PI * 2, r = Math.random() * zone.r;
        this.sparks.one('swirl', zone.x + Math.cos(a) * r, y + 9, zone.z + Math.sin(a) * r, hex, { vy: -22, life: 0.4, size: 0.45, spin: 8 });
      }
      if (zone.look === 'blizzard') {
        // gusts: wind curling across the circle, and streaks of driven snow low over the ground
        if (Math.random() < dt * 14) {
          const a = Math.random() * Math.PI * 2, r = Math.random() * zone.r;
          this.sprite('twirl', zone.x + Math.cos(a) * r, y + 0.6 + Math.random() * 2, zone.z + Math.sin(a) * r, { hex: 0xe8f8ff, size: 2.5 + Math.random() * 2.5, grow: 1.6, life: 0.7, opacity: 0.6, spin: 9, drift: { x: 7, y: 0, z: 1.5 }, order: 6 });
        }
        if (Math.random() < dt * 8) {
          const a = Math.random() * Math.PI * 2, r = Math.random() * zone.r;
          this.sprite('puff', zone.x + Math.cos(a) * r, y + 0.5 + Math.random(), zone.z + Math.sin(a) * r, { hex: 0xf2fbff, size: 2 + Math.random() * 2, grow: 2, life: 0.9, opacity: 0.45, drift: { x: 8, y: 0, z: 1 }, order: 6 });
        }
        for (let i = 0; i < 8; i++) {
          const a = Math.random() * Math.PI * 2, r = Math.random() * zone.r;
          this.sparks.one('square', zone.x + Math.cos(a) * r - 2, y + 0.3 + Math.random() * 1.5, zone.z + Math.sin(a) * r, 0xffffff, { vx: 12 + Math.random() * 4, vy: 0.2, vz: 1, life: 0.45, size: 0.1 });
        }
        // snow driven slantwise by the wind, under the cloud
        for (let i = 0; i < 4; i++) {
          const a = Math.random() * Math.PI * 2, r = Math.random() * zone.r;
          this.sparks.one('square', zone.x + Math.cos(a) * r - 3, y + 6.5, zone.z + Math.sin(a) * r, Math.random() < 0.3 ? 0x9fe0ff : 0xffffff, { vx: 5 + Math.random() * 2, vy: -6.5, life: 0.95, size: 0.14 + Math.random() * 0.08, spin: 6 });
        }
      }
      if (zone.look === 'thunder') {
        if (m.stormCloud) {
          m.stormCloud.position.set(zone.x, y + 8.5, zone.z);
          m.stormCloud.rotation.y = clock * 0.55;
          m.stormCloud.scale.setScalar(Math.max(0.72, zone.r / 5.2));
          if (m.stormCoreMat) {
            m.stormCoreMat.opacity = 0.38 + (Math.random() < 0.22 ? 0.58 : Math.abs(Math.sin(clock * 14)) * 0.35);
          }
          m.stormShadow.position.set(zone.x, y + 0.05, zone.z);
          m.stormShadow.scale.setScalar(zone.r * 0.92);
          m.stormGlow.position.set(zone.x, y + 0.16, zone.z);
          m.stormGlow.scale.setScalar(zone.r * (0.45 + Math.abs(Math.sin(clock * 9)) * 0.52));
        }
        // Slanted driving storm rain streaks beneath the thunderhead + rising static charge
        for (let i = 0; i < 3; i++) {
          const a = Math.random() * Math.PI * 2, r = Math.random() * zone.r;
          this.sparks.one('square', zone.x + Math.cos(a) * r - 1.2, y + 8.0, zone.z + Math.sin(a) * r, Math.random() < 0.35 ? 0x8be2ff : 0x627ea3, { vx: 2.2, vy: -14, life: 0.55, size: 0.12 });
        }
        if (Math.random() < 0.65) {
          const a = Math.random() * Math.PI * 2, r = Math.random() * zone.r;
          this.sparks.one('square', zone.x + Math.cos(a) * r, y + 0.45, zone.z + Math.sin(a) * r, Math.random() < 0.3 ? 0xfff2a8 : 0x6ecbff, { vy: 2.8, life: 0.25, size: 0.2 });
        }
      }
      if (zone.look === 'embers') {
        // the ground the breath swept, burning on: no ring, only flames and smoke
        m.ring.visible = false;
        if (Math.random() < dt * 10) {
          const a = Math.random() * Math.PI * 2, rr = Math.random() * zone.r, x = zone.x + Math.cos(a) * rr, z = zone.z + Math.sin(a) * rr, gy = this.y(x, z);
          this.sprite(Math.random() < 0.8 ? 'flame' : 'darksmoke', x, gy + 0.3, z, { hex: Math.random() < 0.5 ? 0xff7a1a : 0xffb030, size: 0.8 + Math.random() * 0.8, grow: 1.4, life: 0.6, opacity: 0.8, rise: 1.2, order: 8 });
        }
      }
      if (zone.look === 'rift') this.riftZone(zone, m, y, dt, clock);
      if (zone.look === 'haki' && zone.self) this.willAura(zone, haki, dt);
      if (zone.look === 'haki' && Math.random() < 0.75) {
        const a = Math.random() * Math.PI * 2, r = 1 + Math.random() * 4;
        const color = Math.random() < 0.2 ? haki.core : Math.random() < 0.55 ? haki.primary : haki.accent;
        this.sparks.one('swirl', zone.x + Math.cos(a) * r, y + 0.6, zone.z + Math.sin(a) * r, color, { vx: Math.cos(a) * 6, vy: 1.5, vz: Math.sin(a) * 6, life: 0.4, size: 0.35, spin: 8 });
      }
      if (zone.look === 'blackhole' && m.bhGroup) {
        // Two-stage Black Hole visuals:
        // 1) Floats above impact (`zone.y = floatY`) while expanding small -> big.
        // 2) Once large, descends downward into the ground (`zone.y = floatY - sink`) and collapses to vanish at expire.
        m.age = (m.age ?? 0) + dt;
        const fullR = zone.maxR ?? zone.r;
        const gScale = zone.growth ?? Math.min(1, 0.24 + 0.76 * (m.age / (zone.maxLife || 3.5)));
        const fadeOut = zone.t < 0.35 ? Math.max(0.05, zone.t / 0.35) : 1;
        const pulse = 1 + Math.sin(clock * 8) * 0.05;
        const surfaceY = Number.isFinite(zone.startY) ? zone.startY : y;
        const centerY = Number.isFinite(zone.y) ? zone.y : surfaceY + Math.max(1.2, fullR * 0.24);
        m.bhGroup.position.set(zone.x, centerY, zone.z);
        m.bhGroup.rotation.set(0.18, 0, -0.14);
        m.bhGroup.scale.setScalar((0.28 + 0.92 * gScale) * fadeOut * pulse);
        m.bhCore.scale.setScalar(Math.max(0.95, fullR * 0.28) * pulse);
        m.bhDiskCream.rotation.y = clock * 4.5;
        m.bhDiskGold.rotation.y = clock * 3.2;
        m.bhDiskCrimson.rotation.y = -clock * 2.1;
        m.bhLensA.rotation.y = clock * 0.7;
        m.bhLensB.rotation.y = -clock * 0.9;
        m.bhLensC.rotation.y = clock * 0.7 + Math.PI / 2;
        m.bhDebris.rotation.y = clock * 2.8;
        m.bhDebris.rotation.z = Math.sin(clock * 2) * 0.18;
        m.bhShadow.position.set(zone.x, Math.min(surfaceY, centerY) + 0.05, zone.z);
        m.bhShadow.scale.setScalar(Math.max(0.8, zone.r * 0.9) * fadeOut);
        // Spiraling Pic-2 palette cosmic debris and sunken earth chunks plunged down into the center
        const sparkCount = gScale > 0.6 ? 3 : 2;
        for (let k = 0; k < sparkCount; k++) {
          const a = Math.random() * Math.PI * 2;
          const r = Math.max(1.0, zone.r) * (0.45 + Math.random() * 0.7);
          const sx = zone.x + Math.cos(a) * r, sz = zone.z + Math.sin(a) * r;
          const sy = centerY + 0.4 + Math.random() * (1.2 + gScale * 1.2);
          const col = k === 2 ? 0x6b5340 : Math.random() < 0.35 ? 0xfff6d6 : Math.random() < 0.7 ? 0xffc94a : 0xd93870;
          const tangX = -Math.sin(a) * 3.6 - Math.cos(a) * 7.5;
          const tangZ = Math.cos(a) * 3.6 - Math.sin(a) * 7.5;
          this.sparks.one(k === 0 ? 'square' : 'swirl', sx, sy, sz, col, {
            vx: tangX, vy: (centerY - sy) * 2.8 - 1.4, vz: tangZ, life: 0.42, size: (k === 0 ? 0.2 : 0.32) * (0.65 + 0.55 * gScale) * fadeOut, spin: 11,
          });
        }
      }
      if (zone.look === 'sss_judgment' && Math.random() < 0.5) {
        const L = ARTS.sss_judgment, a = Math.random() * Math.PI * 2, r = Math.random() * zone.r;
        this.sparks.one('swirl', zone.x + Math.cos(a) * r, y + 0.3, zone.z + Math.sin(a) * r, Math.random() < 0.6 ? L.accent : L.core, { vy: 3 + Math.random() * 3, life: 0.9, size: 0.35, spin: 4 });
      }
    }
    // A great creature's telegraphed boss skills (slam, charge/line, donut nova, cataclysm, roar):
    // draws an outer danger ring (plus an inner safe-zone ring when `q.innerR > 0`) and a filling disc.
    const quakes = g.quakes ?? [];
    for (const [q, m] of this.quakeMarks) if (!quakes.includes(q)) {
      const meshes = m.inner ? [m.ring, m.fill, m.inner] : [m.ring, m.fill];
      const mats = meshes.map((o) => o.material);
      this.drop(meshes, mats);
      this.quakeMarks.delete(q);
    }
    for (const q of quakes) {
      let m = this.quakeMarks.get(q);
      if (!m) {
        const hex = q.color ?? QUAKE_LOOKS[q.look] ?? QUAKE_LOOKS.slam;
        m = { ring: this.mesh(ringGeometry, glow(hex, 0.9)), fill: this.mesh(discGeometry, glow(hex, 0.2)), inner: null };
        m.ring.material.depthTest = false;
        m.ring.renderOrder = 7;
        if (q.innerR > 0) {
          m.inner = this.mesh(ringGeometry, glow(0x9ef0ff, 0.85));
          m.inner.material.depthTest = false;
          m.inner.renderOrder = 8;
        }
        this.quakeMarks.set(q, m);
      }
      const k = 1 - Math.max(0, q.wait) / (q.span || 1);
      m.ring.position.set(q.x, q.y + 0.16, q.z);
      m.ring.scale.setScalar(q.r);
      m.ring.material.opacity = 0.55 + 0.4 * Math.abs(Math.sin(clock * (7 + k * 16)));
      m.fill.position.set(q.x, q.y + 0.12, q.z);
      const innerR = q.innerR ?? 0;
      m.fill.scale.setScalar(Math.max(0.05, innerR + (q.r - innerR) * k));
      m.fill.material.opacity = 0.16 + 0.3 * k;
      if (m.inner) {
        m.inner.position.set(q.x, q.y + 0.18, q.z);
        m.inner.scale.setScalar(innerR);
        m.inner.material.opacity = 0.65 + 0.25 * Math.abs(Math.sin(clock * 6));
      }
    }
    // Rising anime-style energy flames and wisps around the character while a buff or Presence / Fear Aura is active.
    const buff = act.buffs[act.buffs.length - 1], py = p.y ?? this.y(p.x, p.z);
    const auraHex = buff ? AURAS[buff.id] : act.phoenix ? AURAS.phoenix_heart : null;
    this.aura.visible = !!auraHex;
    if (auraHex) {
      this.aura.material.color.setHex(auraHex);
      this.aura.position.set(p.x, py + 0.1, p.z);
      this.aura.scale.setScalar(1.1 + Math.sin(clock * 5) * 0.08);
      this.aura.rotation.y = clock;
      if (Math.random() < dt * 16) this.sparks.aura(p.x, py + 0.12, p.z, auraHex, { radius: 0.56, intensity: 1.0 });
    } else {
      const presence = this.game.fear?.auraVisual?.();
      const intensity = presence?.intensity ?? 1.0;
      if (presence?.active && Math.random() < dt * 16 * intensity) {
        this.sparks.aura(p.x, py + 0.12, p.z, presence.color, {
          accent: presence.accent,
          radius: 0.56,
          intensity,
          fire: true,
        });
      }
    }
    this.auraWard.visible = !!act.ward;
    if (act.ward) this.auraWard.position.set(p.x, py + 1, p.z), this.auraWard.scale.setScalar(1.3 * (1 + this.wardPulse * 0.08));
    this.auraWard.material.opacity = 0.16 + 0.4 * this.wardPulse;
    this.wardPulse = Math.max(0, this.wardPulse - dt * 3);
    if (act.dash) this.sparks.one('square', p.x, py + 0.75, p.z, 0xdff6ff, { vy: 0.25, life: 0.18, size: 0.12 });
  }
}

const data_crit = (d) => !!d?.crit && !!d.at;
