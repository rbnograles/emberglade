// A short sprite at the start of each active. The skill's existing effects still
// show its direction, range and timed phases.
const heal = ['holy-heal', 'feet'];
const cast = ['arcane-cast', 'body'];
const rune = ['magic-circle', 'feet'];
const slash = ['pixel-swing', 'forward'];
const cleave = ['pixel-cleave', 'forward'];
const dash = ['dash-dust', 'origin'];
const blink = ['blink-out', 'origin'];
const wind = ['wind-gust', 'body'];
const bow = ['attack-glint', 'forward'];
const ward = ['shield-bubble', 'body'];
const fire = ['fire-cast', 'forward'];
const frost = ['ice-cast', 'body'];
const lightning = ['lightning-cast', 'body'];
const force = ['shockwave-ring', 'ground'];
const voidRune = ['rune-trap', 'ground'];

const BY_KIND = {
  heal, phoenix: ['phoenix-burst', 'body'], buff: cast, ward,
  dash, blink, warp: blink, flash_step: slash, burst: force,
  slam: force, strike: slash, heaven_cleave: cast, blade_art: cast,
  volley: bow, arrow_shot: bow,
  bolt: fire, cone: fire, nova: frost, chain: lightning,
  meteor: rune, starfall: rune, zone: rune, rift: voidRune, judgment: rune,
  decree: force, stillworld: voidRune, line: force, hero_descent: force,
};

const BY_SKILL = {
  whirlwind: ['spin-slash', 'body'],
  wind_walk: wind,
  iron_skin: ward,
  unbreakable: ward,
  armament_haki: ward,
  expose_weakness: ['target-mark', 'body'],
  observation_haki: ['target-mark', 'body'],
  arrow_rain: bow,
  quest_tempest_barrage: lightning,
  thunder_call: lightning,
  blizzard: frost,
  gravity_crush: voidRune,
  black_hole: voidRune,
  conquerors_haki: force,
  stillness: voidRune,
  quest_arcane_overdrive: rune,
  quest_hearthfire_aura: ['fire-cast', 'feet'],
  quest_hunters_momentum: wind,
  quest_astral_nova: rune,
  quest_world_cleaver: cleave,
  ss_cataclysm: force,
};

/**
 * How: Look up the skill's sprite and placement, with a shared profile for each cast kind.
 * Why: Skills with the same mechanics can still have different visuals.
 * Benefits: Every active uses a fitting sprite through the same render path.
 * @param {{id: string, kind: string}} castEvent
 * @returns {[string, string] | undefined} Sprite name and anchor.
 */
export function skillPixelEffect({ id, kind }) {
  return BY_SKILL[id] ?? BY_KIND[kind];
}
