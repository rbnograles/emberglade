/**
 * Shared Path Teacher Hermitage Courtyard Builder (`world/npc-houses/hermitage-yard.js`).
 *
 * How: Creates a fenced `25 × 25` stone courtyard (`-12..12`) with standing-stone gate markers,
 * a central sparring ring clear of the house entry path, and invokes the NPC's house style via
 * `buildQuestHouse(plan, style, -7)` natively on Emberglade's `1 × 1 × 1` layer grid.
 * Why: Lets each of the 8 Path Teacher NPC house modules stay concise and own its NPC metadata
 * and architectural style without duplicating courtyard fence boilerplate.
 * Benefits:
 * - Zero circular imports (`npc-houses/*` -> `plan.js` + `quest-houses.js`).
 * - Uniform clear entry path and sparring yard across all 8 teacher islands.
 *
 * @module world/npc-houses/hermitage-yard
 */
import { StructureGenerator } from '../settlements/structure-generator.js';
import { buildQuestHouse } from '../settlements/quest-houses.js';

const placed = (t, extra = {}) => ({ t, placed: true, ...extra });

/**
 * Builds a complete teacher hermitage `Plan` for the given architectural style.
 *
 * @param {string} style - Quest house design key (`'autumn'`, `'winter'`, `'blossom'`, `'treehouse'`, `'tower'`, `'sod'`).
 * @returns {Plan} Compiled `1 × 1 × 1` hermitage blueprint.
 */
export function buildHermitageYard(style) {
  return HermitageGenerator.generate(style);
}

export class HermitageGenerator extends StructureGenerator {
  static layout(plan, style) {
    for (let z = -12; z <= 12; z++) for (let x = -12; x <= 12; x++) plan.floor(x, z, 'stone');
    for (let i = -12; i <= 12; i++) {
      plan.obj(i, -12, placed('fence'));
      if (Math.abs(i) > 2) plan.obj(i, 12, placed('fence'));
      plan.obj(-12, i, placed('fence'));
      plan.obj(12, i, placed('fence'));
    }
    plan.obj(-3, 12, placed('standing_stone'));
    plan.obj(3, 12, placed('standing_stone'));

    buildQuestHouse(plan, style, -7);

    for (let k = 0; k < 12; k++) {
      const angle = (k / 12) * Math.PI * 2;
      const x = Math.round(Math.cos(angle) * 6), z = Math.round(Math.sin(angle) * 6 + 3);
      if (x === 0 && z < 0) continue; // keep the approach to the house and its stairs open
      if (!plan.level(x, z, 0).obj) plan.obj(x, z, placed('standing_stone'));
    }
    for (const [x, z] of [[-9, 7], [-6, 8], [6, 8], [9, 7]]) plan.obj(x, z, placed('standing_stone'));
  }
}
