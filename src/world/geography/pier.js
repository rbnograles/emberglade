// Plans a narrow coastal pier.
import { StructureGenerator } from '../settlements/structure-generator.js';
import { placed } from '../settlements/building-kit.js';

export const PIER_LENGTH = 9;

// A pier: a wooden deck three wide, fenced along both sides, with a lantern at its end. `d` points to sea.
export class PierGenerator extends StructureGenerator {
  static layout(plan, d) {
    const [dx, dz] = d, px = -dz, pz = dx;
    for (let i = 0; i <= PIER_LENGTH; i++) {
      for (let w = -1; w <= 1; w++) {
        const c = plan.at(dx * i + px * w, dz * i + pz * w);
        c.floor = 'wood_floor';
        if (w && i > 0 && i < PIER_LENGTH && i % 2 === 0) c.obj = placed('fence');
      }
    }
    const end = PIER_LENGTH;
    plan.at(dx * end, dz * end).obj = placed('lantern');
    plan.at(dx * 4 - px, dz * 4 - pz).obj = placed('lantern');
  }
}
