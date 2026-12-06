/**
 * Warden Thorne Greystalk's Raised Hunter Treehouse (`world/npc-houses/thorne.js`).
 *
 * How: Defines Thorne's NPC house metadata (`hunter` path, `'treehouse'` raised style) and builds
 * his `1 × 1 × 1` stilted treehouse yard via `buildHermitageYard('treehouse')`.
 * Why: Isolates each Path Teacher's house into its own dedicated file.
 * Benefits: Clear ownership for Thorne's raised treehouse and entry stairs.
 *
 * @module world/npc-houses/thorne
 */
import { buildHermitageYard } from './hermitage-yard.js';

export const THORNE_HOUSE = Object.freeze({
  npcId: 'teacher_hunter',
  npcName: 'Warden Thorne Greystalk',
  pathId: 'hunter',
  style: 'treehouse',
});

/** Builds Warden Thorne Greystalk's raised treehouse hermitage blueprint. */
export const buildThorneHermitage = () => buildHermitageYard(THORNE_HOUSE.style);
