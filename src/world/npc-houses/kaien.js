/**
 * Master Kaien Arashi's Autumn Hermitage (`world/npc-houses/kaien.js`).
 *
 * How: Defines Kaien's NPC house metadata (`invocations` path, `'autumn'` house style) and builds
 * his complete `1 × 1 × 1` hermitage yard and dojo cabin via `buildHermitageYard('autumn')`.
 * Why: Isolates each Path Teacher's house into its own dedicated module loaded by `npc-houses/index.js`.
 * Benefits: Easy per-NPC customization without touching `worldgen.js` or `hermitage.js`.
 *
 * @module world/npc-houses/kaien
 */
import { buildHermitageYard } from './hermitage-yard.js';

export const KAIEN_HOUSE = Object.freeze({
  npcId: 'teacher_unbound',
  npcName: 'Master Kaien Arashi',
  pathId: 'invocations',
  style: 'autumn',
});

/** Builds Master Kaien Arashi's autumn hermitage blueprint on `1 × 1 × 1` layers. */
export const buildKaienHermitage = () => buildHermitageYard(KAIEN_HOUSE.style);
