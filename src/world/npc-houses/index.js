/**
 * Registry and Loader for All Standalone NPC House Modules (`world/npc-houses/index.js`).
 *
 * How: Imports every named NPC's dedicated house module (Hesper plus all 8 Path Teachers: Kaien,
 * Orelda, Sable, Thorne, Ottilie, Rael, Caelen, and Elowen) and exposes `NPC_HOUSES`,
 * `TEACHER_HERMITAGE_BUILDERS`, and `buildTeacherHermitagePlan(pathId)`.
 * Why: Keeps every NPC home in its own file under `src/world/npc-houses/` while giving `camp.js`
 * and `hermitage.js` a single clean loader entry point.
 * Benefits:
 * - Adding or editing an NPC house touches only that NPC's own file.
 * - Zero worldgen bloat and 100% deterministic unit-testable blueprints.
 *
 * @module world/npc-houses
 */
import { HESPER_HOUSE_META, HESPER_HOUSE_DESIGN, HESPER_CAMP_RADIUS, HESPER_SPOT, buildHesperCampPlan } from './hesper.js';
import { KAIEN_HOUSE, buildKaienHermitage } from './kaien.js';
import { ORELDA_HOUSE, buildOreldaHermitage } from './orelda.js';
import { SABLE_HOUSE, buildSableHermitage } from './sable.js';
import { THORNE_HOUSE, buildThorneHermitage } from './thorne.js';
import { OTTILIE_HOUSE, buildOttilieHermitage } from './ottilie.js';
import { RAEL_HOUSE, buildRaelHermitage } from './rael.js';
import { CAELEN_HOUSE, buildCaelenHermitage } from './caelen.js';
import { ELOWEN_HOUSE, buildElowenHermitage } from './elowen.js';

export { HESPER_HOUSE_META, HESPER_HOUSE_DESIGN, HESPER_CAMP_RADIUS, HESPER_SPOT, buildHesperCampPlan };

/** Complete catalog of all standalone named NPC houses. */
export const NPC_HOUSES = Object.freeze([
  HESPER_HOUSE_META,
  KAIEN_HOUSE,
  ORELDA_HOUSE,
  SABLE_HOUSE,
  THORNE_HOUSE,
  OTTILIE_HOUSE,
  RAEL_HOUSE,
  CAELEN_HOUSE,
  ELOWEN_HOUSE,
]);

/** Lookup map from teacher `pathId` to its dedicated NPC house builder function. */
export const TEACHER_HERMITAGE_BUILDERS = Object.freeze({
  invocations: buildKaienHermitage,
  forge: buildOreldaHermitage,
  artisan: buildSableHermitage,
  hunter: buildThorneHermitage,
  arcanist: buildOttilieHermitage,
  vanguard: buildRaelHermitage,
  sovereign: buildCaelenHermitage,
  hearths: buildElowenHermitage,
});

/**
 * Loads and compiles the dedicated NPC house & yard `Plan` for a Path Teacher's `pathId`.
 *
 * @param {string} pathId - Progression path id (`'invocations'`, `'forge'`, `'artisan'`, `'hunter'`, `'arcanist'`, `'vanguard'`, `'sovereign'`, `'hearths'`).
 * @returns {import('../settlements/plan.js').Plan} Compiled `1 × 1 × 1` hermitage blueprint.
 */
export function buildTeacherHermitagePlan(pathId) {
  const build = TEACHER_HERMITAGE_BUILDERS[pathId] ?? buildKaienHermitage;
  return build();
}
