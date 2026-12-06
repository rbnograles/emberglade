/**
 * Mistress Orelda Emberforge's Winter Forge Hermitage (`world/npc-houses/orelda.js`).
 *
 * How: Defines Orelda's NPC house metadata (`forge` path, `'winter'` house style) and builds
 * her `1 × 1 × 1` timber-and-stone hermitage yard via `buildHermitageYard('winter')`.
 * Why: Separates each Path Teacher's home into its own standalone module.
 * Benefits: Clean modularity for customizing Orelda's forge house independently.
 *
 * @module world/npc-houses/orelda
 */
import { buildHermitageYard } from './hermitage-yard.js';

export const ORELDA_HOUSE = Object.freeze({
  npcId: 'teacher_forge',
  npcName: 'Mistress Orelda Emberforge',
  pathId: 'forge',
  style: 'winter',
});

/** Builds Mistress Orelda Emberforge's winter forge hermitage blueprint. */
export const buildOreldaHermitage = () => buildHermitageYard(ORELDA_HOUSE.style);
