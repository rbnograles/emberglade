// Plans a harbour deck and storage shed.
import { StructureGenerator } from '../settlements/structure-generator.js';
import { placed } from '../settlements/building-kit.js';

export const PORT_LENGTH = 12;

// A port: a broad deck five wide out over the water, lanterns along its edge, a lantern at its end, a
// boarded shed with crates in it, and a harbourmaster standing by the way down to the boats. `d` points
// to sea. Returns the cells and where the harbourmaster stands ([dx, dz] from the anchor).
export class PortGenerator extends StructureGenerator {
  static storeyHeight = 2;

  static layout(plan, d) {
    const [dx, dz] = d, px = -dz, pz = dx;
    const at = (i, w) => plan.at(dx * i + px * w, dz * i + pz * w);
    for (let i = 0; i <= PORT_LENGTH; i++) for (let w = -2; w <= 2; w++) {
      at(i, w).floor = 'wood_floor';
      if (Math.abs(w) === 2 && i > 0 && i < PORT_LENGTH && i % 2 === 0) at(i, w).obj = placed('fence');
    }
    for (const [i, w] of [[2, 2], [2, -2], [PORT_LENGTH - 1, 2], [PORT_LENGTH - 1, -2]]) at(i, w).obj = placed('lantern');
    at(PORT_LENGTH, 0).obj = placed('lantern');
    // the shed, on the left of the deck: walls round three tiles, a gate onto the deck, crates inside
    for (let i = 5; i <= 9; i++) for (let w = -2; w <= 0; w++) {
      if (i > 5 && i < 9 && w === -1) continue; // inside
      at(i, w).obj = placed(i === 7 && w === 0 ? 'gate' : 'wood_wall');
    }
    at(6, -1).obj = placed('chest');
    at(8, -1).obj = placed('chest');
    return { spot: [dx * 3 + px, dz * 3 + pz] };
  }
}
