// Plans a beached wreck and its cargo.
import { StructureGenerator } from '../settlements/structure-generator.js';
import { placed } from '../settlements/building-kit.js';

// A wreck: the hull of a ship run aground on the beach, seven long and three wide, its
// planks gapped where the sea has had them, a chest in the hold and the stump of a mast.
export class WreckGenerator extends StructureGenerator {
  static layout(plan, rand) {
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -3; dx <= 3; dx++) {
        if (dx === 3 && dz !== 0) continue; // the bow narrows
        const edge = Math.abs(dz) === 1 || dx === -3 || dx === 3, c = plan.at(dx, dz);
        c.floor = 'wood_floor';
        if (edge && rand() > 0.3) c.obj = placed('wood_wall');
      }
    }
    plan.at(-1, 0).obj = placed('treasure_chest', { tier: 2 });
    plan.at(1, 0).obj = placed('fence');
  }
}
