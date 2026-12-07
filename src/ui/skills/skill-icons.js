// Artwork coordinates in the approved 1254 × 1254 design sheet. The generated grid is
// uneven, so use measured tile bounds rather than including captions in a uniform grid.
const COLUMNS = [[24, 135], [178, 136], [333, 135], [486, 135], [639, 136], [792, 136], [945, 136], [1099, 136]];
const ROWS = [[24, 132], [201, 134], [382, 131], [565, 123], [742, 117], [904, 113], [1070, 115]];
const SKILL_ROWS = [
  ['mend', 'rally', 'phoenix_heart', 'dash', 'wind_walk', 'blink', 'whirlwind', 'ground_slam'],
  ['titan_breaker', 'volley', 'arrow_rain', 'piercing_shot', 'iron_skin', 'bulwark', 'unbreakable', 'fireball'],
  ['frost_nova', 'chain_lightning', 'meteor', 'hunters_mark', 'expose_weakness', 'slayers_oath', 'avatar', 'stillness'],
  ['starfall', 'observation_haki', 'armament_haki', 'conquerors_haki', 'flash_step', 'dimensional_cleave', 'divine_departure', 'thunder_call'],
  ['earthsplitter', 'meteor_call', 'dragon_breath', 'spatial_warp', 'gravity_crush', 'blizzard', 'black_hole', 'meteor_fall'],
  ['cosmic_rift', 'quest_hunters_momentum', 'quest_hearthfire_aura', 'quest_arcane_overdrive', 'quest_vanguard_warcry', 'quest_world_cleaver', 'quest_tempest_barrage', 'quest_astral_nova'],
  ['s_heaven_slash', 's_hero_descent', 'ss_cataclysm', 'sss_star_judgment', 'ex_decree', 'ex_stillworld', 'ex_form'],
];

export const SKILL_ART = Object.fromEntries(SKILL_ROWS.flatMap((ids, row) => ids.map((id, col) => {
  const [x, width] = COLUMNS[col], [y, height] = ROWS[row];
  return [id, [x, y, width, height]];
})));

/**
 * How: Clips a shared raster sheet to the named skill's tile with an SVG viewport.
 * Why: Keeps the approved artwork and excludes captions without extra image requests.
 * Benefits: All skill interfaces share the same mapping and cached source image.
 * @param {string} id - Canonical skill ID.
 * @returns {string} Decorative artwork markup, or empty when no artwork is available.
 */
export function skillArtwork(id) {
  const bounds = SKILL_ART[id];
  if (!Array.isArray(bounds)) return '';
  return `<svg class="skill-art" viewBox="${bounds.join(' ')}" preserveAspectRatio="none" aria-hidden="true"><image href="${import.meta.env?.BASE_URL ?? '/'}chronicle/skill-icons-design.png" width="1254" height="1254"/></svg>`;
}
