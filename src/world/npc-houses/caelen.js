/**
 * Ex-Marshal Caelen Highwall's Autumn Marshal Hall (`world/npc-houses/caelen.js`).
 *
 * How: Defines Caelen's NPC house metadata (`sovereign` path, `'autumn'` style) and builds
 * his `1 × 1 × 1` autumn marshal hermitage yard via `buildHermitageYard('autumn')`.
 * Why: Isolates each Path Teacher's home into its own standalone file.
 * Benefits: Clean modularity for Ex-Marshal Caelen's house blueprint.
 *
 * @module world/npc-houses/caelen
 */
import { buildHermitageYard } from './hermitage-yard.js';

export const CAELEN_HOUSE = Object.freeze({
  npcId: 'teacher_sovereign',
  npcName: 'Ex-Marshal Caelen Highwall',
  pathId: 'sovereign',
  style: 'autumn',
});

/** Builds Ex-Marshal Caelen Highwall's autumn hermitage blueprint. */
export const buildCaelenHermitage = () => buildHermitageYard(CAELEN_HOUSE.style);
