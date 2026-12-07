/**
 * Visual horizontal and vertical bounds for hostile creatures and wildlife (`game/creatures/creature-bounds.js`).
 *
 * How: Stores precomputed `[maxRadius, maxHeight]` envelopes in world tiles for every creature rig
 * in `ENEMY_RIGS` and every animal rig in `ANIMAL_RIGS`, then adds `WARD_VISUAL_MARGIN` to cover
 * ring thickness, idle head sway, and strike lunges.
 * Why: Combat hitboxes (`hitBodyOf`) are narrower than long heads, snouts, tusks, horns, and tails
 * (for example, `thornback` has `hitBodyOf.r = 0.85` while its tusks reach `3.06` tiles). Using
 * `hitBodyOf` for ward collision let creature heads clip inside Hesper's nighttime barrier.
 * Benefits:
 * - Zero `src/game -> src/render` dependency and zero voxel build cost at startup or in unit tests.
 * - Stops every creature's head, tusks, snout, limbs, and tail cleanly outside the cyan barrier ring.
 * - Backed by a unit test against `ENEMY_RIGS` so newly added or resized rigs stay synchronized.
 *
 * @module game/creatures/creature-bounds
 */

/**
 * Extra tile clearance outside a creature's static visual mesh radius.
 * Covers the cyan barrier ground ring half-width (~0.15 tiles) plus head nod/sway and strike lunge.
 */
export const WARD_VISUAL_MARGIN = 0.35;

/**
 * Exact `[maxHorizontalRadius, maxHeight]` in world tiles for every hostile creature kind.
 * Computed from `ENEMY_RIGS[kind]` scaled by `ENEMY_KINDS[kind].size`.
 *
 * @type {Readonly<Record<string, readonly [number, number]>>}
 */
export const CREATURE_VISUAL_BOUNDS = Object.freeze({
  amarok: [7.75, 9.13],
  ambersentinel: [4.34, 10.08],
  anglerking: [7.24, 8.64],
  archon: [20.63, 30.87],
  auroraowl: [4.33, 6.48],
  banshee: [2.29, 7.18],
  barghest: [6.48, 7.04],
  basilisk: [16.4, 9.35],
  behemoth: [15.56, 17.6],
  bloomwyrm: [6.48, 8.8],
  bluedragon: [20.8, 18.41],
  boneweaver: [1.78, 7.98],
  boulderback: [1.94, 3.67],
  bristlehog: [1.73, 2.43],
  browndragon: [20.03, 17.73],
  brute: [2.15, 2.6],
  buriedking: [3.96, 10.4],
  burrowmite: [0.75, 1.11],
  cerberus: [13.49, 11.29],
  chimera: [9.31, 10.71],
  cinderhound: [2.15, 2.34],
  cinderwyrm: [16.84, 11.2],
  cloverstag: [1.63, 3.24],
  cockatrice: [3.98, 5.74],
  cragbat: [1.43, 1.68],
  cyclops: [9.81, 19.38],
  dawnhart: [3.19, 6.73],
  direbear: [7.58, 10.88],
  dragon: [36.98, 36.96],
  dunescorpion: [8.01, 6.63],
  dunevulture: [5.32, 6.94],
  duskmaw: [5.24, 4.68],
  dustjackal: [1.41, 1.68],
  echoserpent: [8.98, 5.04],
  firedragon: [23.11, 20.46],
  frostgoat: [1.63, 2.43],
  frostprowler: [1.47, 2.02],
  frostwarden: [4.15, 9.66],
  gargoyle: [5.52, 7.9],
  glassadder: [2.54, 1.36],
  glasswalker: [2.69, 9.5],
  gloamwisp: [1.61, 5.4],
  gloomling: [0.78, 1.41],
  gloomstalker: [1.37, 5.51],
  golem: [1.52, 3.2],
  gravedrake: [12.2, 14.04],
  greendragon: [18.49, 16.37],
  griffin: [9.01, 9.79],
  hailstag: [4.66, 11.56],
  harvestwraith: [6.06, 11.19],
  hedgeknight: [2.25, 4.61],
  hollowelk: [3.19, 6.73],
  hollowowl: [2.18, 3.51],
  hookbeak: [4.16, 5.8],
  hydra: [10.2, 10.64],
  icedrake: [13.03, 16.06],
  icetusk: [2.95, 2.75],
  icewraith: [2.29, 7.7],
  ifrit: [7.95, 16.74],
  jotun: [12.84, 26.93],
  kilncrab: [2.01, 1.38],
  kitsune: [3.99, 4.86],
  kraken: [26.21, 24.19],
  leshy: [5.94, 15.6],
  leviathan: [38.38, 23.94],
  magmanewt: [3.48, 2.31],
  mammoth: [12.63, 17.96],
  manticore: [8.61, 9.49],
  megalodon: [26.04, 23.76],
  mesacolossus: [10.77, 26.46],
  mesahawk: [2.6, 3.89],
  minotaur: [6.45, 12.75],
  mirrorhare: [1.29, 2],
  moonmoth: [4.05, 5.38],
  mossgiant: [4.13, 9.18],
  mosshound: [1.96, 2.34],
  mulchgrub: [1.46, 0.92],
  nameless: [3.17, 11.76],
  needlequill: [1.19, 1.32],
  peryton: [5.05, 9.79],
  petalhopper: [0.78, 0.91],
  petalseraph: [5.45, 7.52],
  phoenix: [6.76, 10.1],
  pyreseraph: [6.19, 8.55],
  qilin: [5.13, 6.63],
  ridgeogre: [2.94, 5.81],
  rimewyrm: [14.04, 11],
  rimlizard: [1.66, 1.15],
  roc: [16.47, 25.99],
  rootwraith: [2.44, 13.1],
  sabrecat: [5.12, 4.68],
  sandshade: [1.22, 3.81],
  sandworm: [25.03, 15.36],
  silkfox: [2.07, 2.52],
  skywarden: [6.78, 9.88],
  slagbrute: [4.13, 9.18],
  snapper: [1.52, 1.44],
  snowmarten: [1.36, 1.11],
  solarwyrm: [7.86, 9.52],
  sphinx: [9.29, 10.94],
  spitter: [0.87, 1.5],
  starfallen: [5.68, 13.86],
  starstag: [3.68, 7.75],
  stormcrow: [3.48, 5.2],
  stormgiant: [12.39, 26.88],
  stormmare: [6.01, 8.7],
  strawwight: [3.37, 7.52],
  sunlion: [5.1, 5.47],
  sunscarab: [7.96, 7.13],
  thornback: [3.06, 3.55],
  thorndryad: [1.7, 7.6],
  thunderbird: [15.1, 23.83],
  thunderram: [2.88, 4.28],
  titan: [15.85, 35.28],
  troll: [8, 14.88],
  tundralynx: [1.57, 2.34],
  unmade: [12.21, 39.75],
  webmother: [5.94, 5.35],
  wendigo: [2.82, 13.86],
  werewolf: [6.41, 8.29],
  whitedragon: [21.57, 19.1],
  winterghost: [5.91, 8.4],
  wyvern: [11.97, 16.06],
  yeti: [7.95, 13.95],
});

/**
 * Exact `[maxHorizontalRadius, maxHeight]` in world tiles for wildlife kinds.
 *
 * @type {Readonly<Record<string, readonly [number, number]>>}
 */
export const ANIMAL_VISUAL_BOUNDS = Object.freeze({
  deer: [0.91, 2.1],
  hen: [0.52, 1.11],
  ptarmigan: [0.52, 0.94],
  ram: [0.89, 1.21],
  hare: [0.53, 0.98],
  salamander: [0.77, 0.43],
  fox: [0.94, 1.11],
  boar: [1.0, 1.1],
  wild_horse: [1.25, 2.1],
  black_war_horse: [1.85, 2.9],
  white_war_horse: [1.85, 2.9],
  wild_camel: [1.35, 2.4],
  wild_unicorn: [1.35, 2.2],
  wild_pegasus: [1.65, 2.3],
});

/**
 * Resolves the outer collision envelope `{ r, h }` used to keep a hostile creature's full rendered
 * mesh (head, snout, tusks, horns, limbs, and tail) outside Hesper's nighttime ward dome.
 *
 * How: Looks up the kind's precomputed visual mesh bounds in `CREATURE_VISUAL_BOUNDS`, adds
 * `WARD_VISUAL_MARGIN`, and takes the maximum against `fallbackBody` (from `hitBodyOf`).
 * Why: Prevents creatures with long heads or forward tusks from clipping through the cyan dome
 * shell without inflating their combat hitbox radius.
 * Benefits:
 * - Rotation-invariant collision with zero jitter when a creature turns toward the player.
 * - Preserves existing combat reach, melee, and pit-depth calculations that rely on `hitBodyOf`.
 *
 * @param {string} kind - Creature identifier in `ENEMY_KINDS`.
 * @param {{ r: number, h: number }} fallbackBody - Combat hitbox bounds from `hitBodyOf(kind)`.
 * @returns {{ r: number, h: number }} Ward collision envelope `{ r, h }` in world tiles.
 */
export function resolveWardBody(kind, fallbackBody) {
  const bounds = CREATURE_VISUAL_BOUNDS[kind];
  if (bounds) {
    return {
      r: Math.max(fallbackBody.r, bounds[0] + WARD_VISUAL_MARGIN),
      h: Math.max(fallbackBody.h, bounds[1]),
    };
  }
  return {
    r: Math.max(fallbackBody.r, fallbackBody.r * 2.2 + WARD_VISUAL_MARGIN),
    h: Math.max(fallbackBody.h, fallbackBody.h * 1.5),
  };
}

/**
 * Resolves the outer collision envelope `{ r, h }` for an untamed wild animal against Hesper's
 * nighttime ward dome.
 *
 * How: Reads `ANIMAL_VISUAL_BOUNDS[kind]` (or defaults to `[1.1, 2.1]`) and adds
 * `WARD_VISUAL_MARGIN`.
 * Why: Keeps wild deer, boars, and foxes from walking through or straddling the glowing barrier.
 * Benefits: Tame livestock stay untouched inside camp while wild fauna remain cleanly outside.
 *
 * @param {string} kind - Animal identifier in `WILDLIFE`.
 * @returns {{ r: number, h: number }} Ward collision envelope `{ r, h }` in world tiles.
 */
export function animalWardBodyOf(kind) {
  const bounds = ANIMAL_VISUAL_BOUNDS[kind] ?? [1.1, 2.1];
  return { r: bounds[0] + WARD_VISUAL_MARGIN, h: bounds[1] };
}
