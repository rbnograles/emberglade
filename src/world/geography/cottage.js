// Plans a furnished cottage and fenced garden.
import { StructureGenerator } from '../settlements/structure-generator.js';
import { placed, timberHouse } from '../settlements/building-kit.js';

// A cottage: a two-storey timber house with a stone chimney and a porch, in a fenced plot with a
// vegetable patch, a cistern and an apple tree, its gate on the path to the door.
export class CottageGenerator extends StructureGenerator {
  static storeyHeight = 2;

  static layout(plan, rand) {
    const R = 6;
    const style = { base: 'stone_wall', upper: rand() < 0.5 ? 'timber_wall' : 'wood_wall', roof: rand() < 0.5 ? 'shingle' : 'clay', floor: 'wood_floor' };
    timberHouse(plan, { x0: -3, x1: 3, z0: -3, z1: 3, front: 's', storeys: 2, style, chimney: true, porch: true });
    for (let i = -R; i <= R; i++) for (const [x, z] of [[i, -R], [i, R], [-R, i], [R, i]]) plan.at(x, z).obj = placed(x === 0 && z === R ? 'gate' : 'fence');
    for (let z = 4; z < R; z++) plan.at(0, z).floor = 'stone_floor';
    const crop = rand() < 0.5 ? ['carrot', 3] : ['potato', 3];
    for (let z = -3; z <= 3; z++) for (const x of [4, 5]) plan.at(x, z).obj = { t: 'soil', placed: true, wet: false, crop: crop[1], species: crop[0] };
    plan.at(-5, 4).obj = placed('irrigator');
    plan.at(-5, -5).obj = { t: 'tree_oak' };
    plan.at(2, 5).obj = placed('lantern');
  }
}
