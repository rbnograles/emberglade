/**
 * Commander Rael Ironward's Winter Vanguard House (`world/npc-houses/rael.js`).
 *
 * How: Defines Rael's NPC house metadata (`vanguard` path, `'winter'` style) and builds
 * his `1 × 1 × 1` fortified winter house yard via `buildHermitageYard('winter')`.
 * Why: Isolates each Path Teacher's home into its own standalone module.
 * Benefits: Clean modularity for customizing Commander Rael's vanguard quarters.
 *
 * @module world/npc-houses/rael
 */
import { buildHermitageYard } from './hermitage-yard.js';

export const RAEL_HOUSE = Object.freeze({
  npcId: 'teacher_vanguard',
  npcName: 'Commander Rael Ironward',
  pathId: 'vanguard',
  style: 'winter',
});

/** Builds Commander Rael Ironward's winter vanguard hermitage blueprint. */
export const buildRaelHermitage = () => buildHermitageYard(RAEL_HOUSE.style);
