// Plans the coastal lighthouse and lamp room.
import { StructureGenerator } from '../settlements/structure-generator.js';
import { placed, roundTower } from '../settlements/building-kit.js';

const ROUND = (dx, dz) => Math.hypot(dx, dz);

// A lighthouse: a round tower nine storeys high in bands of white stone and red brick, a stair winding
// up inside, and at the top a lamp room glazed all round with its lamps lit, under a red cone.
export class LighthouseGenerator extends StructureGenerator {
  static storeyHeight = 2;

  static layout(plan) {
    const TOP = 8;
    roundTower(plan, 0, 0, 2, TOP, { wall: 'stone_wall', spire: 'spire_red_2', doors: [[0, 2, 0]] });
    for (const [key, c] of plan.cells) {
      const [dx, dz] = key.split(',').map(Number);
      if (ROUND(dx, dz) <= 1.5) continue; // inside
      for (let l = 1; l <= TOP; l++) {
        const u = c.up?.[l];
        if (!u?.obj) continue;
        if (l === TOP) u.obj = placed('window', { rotation: Math.abs(dx) >= Math.abs(dz) ? (dx > 0 ? 0 : 2) : dz > 0 ? 1 : 3 });
        else if (u.obj.t === 'stone_wall' && l % 3 === 1) u.obj = placed('brick_wall');
      }
    }
    plan.at(0, 0).obj = placed('table');
    plan.up(0, 0, TOP).obj = placed('lantern');
    for (const [x, z] of [[-1, -1], [0, -1]]) plan.up(x, z, TOP).obj = placed('lamp');
    plan.up(0, 0, TOP - 1).obj = placed('treasure_chest', { tier: 2 });
    plan.up(-1, 1, TOP - 1).obj = placed('bed');
  }
}
