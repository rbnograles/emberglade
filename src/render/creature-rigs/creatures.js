import { buildRigs, addWholeModels } from '../characters/animals.js';
import { COMMON_RIGS } from './common/common-rigs.js';
import { MYTHIC_RIGS } from './country/mythic-rigs.js';
import { DRAGON_RIGS } from './country/dragon-rigs.js';
import { titanRig } from './special/titan-rig.js';
import { duskmawRig } from './special/duskmaw-rig.js';
import { DENIZEN_RIGS } from './denizens/denizen-rigs.js';
import { WANDERER_RIGS } from './wanderers/wanderer-rigs.js';
import { REGIONAL_RIGS } from './regional/regional-rigs.js';
import { DENIZENS, MYTHICS, REGIONALS, WANDERERS } from '../../game/creatures/mythics.js';

const RIGS = {
  ...COMMON_RIGS,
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
