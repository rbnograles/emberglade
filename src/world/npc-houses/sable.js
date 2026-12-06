/**
 * Matriarch Sable Threadweaver's Blossom Loom Hermitage (`world/npc-houses/sable.js`).
 *
 * How: Defines Sable's NPC house metadata (`artisan` path, `'blossom'` house style) and builds
 * her `1 × 1 × 1` blossom hermitage yard via `buildHermitageYard('blossom')`.
 * Why: Isolates each Path Teacher's home into its own standalone module.
 * Benefits: Allows direct per-NPC house tweaks without bloating `worldgen.js` or `hermitage.js`.
 *
 * @module world/npc-houses/sable
 */
import { buildHermitageYard } from './hermitage-yard.js';

export const SABLE_HOUSE = Object.freeze({
  npcId: 'teacher_artisan',
  npcName: 'Matriarch Sable Threadweaver',
  pathId: 'artisan',
  style: 'blossom',
});

/** Builds Matriarch Sable Threadweaver's blossom hermitage blueprint. */
export const buildSableHermitage = () => buildHermitageYard(SABLE_HOUSE.style);
