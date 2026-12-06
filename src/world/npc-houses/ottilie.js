/**
 * Archmage Ottilie Starweave's Arcane Spire Tower (`world/npc-houses/ottilie.js`).
 *
 * How: Defines Ottilie's NPC house metadata (`arcanist` path, `'tower'` spire style) and builds
 * her `1 × 1 × 1` verdigris arcane tower yard via `buildHermitageYard('tower')`.
 * Why: Isolates each Path Teacher's home into its own standalone file.
 * Benefits: Clean separation for Archmage Ottilie's spire blueprint.
 *
 * @module world/npc-houses/ottilie
 */
import { buildHermitageYard } from './hermitage-yard.js';

export const OTTILIE_HOUSE = Object.freeze({
  npcId: 'teacher_arcanist',
  npcName: 'Archmage Ottilie Starweave',
  pathId: 'arcanist',
  style: 'tower',
});

/** Builds Archmage Ottilie Starweave's arcane tower hermitage blueprint. */
export const buildOttilieHermitage = () => buildHermitageYard(OTTILIE_HOUSE.style);
