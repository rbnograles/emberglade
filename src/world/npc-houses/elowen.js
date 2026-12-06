/**
 * Keeper Elowen Mossmantle's Sod Hearth-Keeper House (`world/npc-houses/elowen.js`).
 *
 * How: Defines Elowen's NPC house metadata (`hearths` path, `'sod'` turf-roofed style) and builds
 * her `1 × 1 × 1` hearth-keeper hermitage yard via `buildHermitageYard('sod')`.
 * Why: Isolates each Path Teacher's home into its own standalone module.
 * Benefits: Clean modularity for Keeper Elowen's sod house blueprint.
 *
 * @module world/npc-houses/elowen
 */
import { buildHermitageYard } from './hermitage-yard.js';

export const ELOWEN_HOUSE = Object.freeze({
  npcId: 'teacher_hearths',
  npcName: 'Keeper Elowen Mossmantle',
  pathId: 'hearths',
  style: 'sod',
});

/** Builds Keeper Elowen Mossmantle's sod hermitage blueprint. */
export const buildElowenHermitage = () => buildHermitageYard(ELOWEN_HOUSE.style);
