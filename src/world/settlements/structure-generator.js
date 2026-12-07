// Compiles site blueprints and checks the pieces the world can place.
import { OBJECTS } from '../features/objects.js';
import { TOP_LEVEL } from '../generation/worldstate.js';
import { MATERIALS, LEGACY_FLOOR_BLOCKS } from '../terrain/blocks.js';
import { ROOF_COURSES, SPIRES, roofItem, roofTurn } from './castle-roofs.js';
import { Plan, expandPlanStoreys } from './plan.js';

const ROOFS = new Set([
  'roof', 'slate_roof', 'tile_roof', 'pitch_ridge',
  'pitch_n0', 'pitch_n1', 'pitch_n2', 'pitch_s0', 'pitch_s1', 'pitch_s2',
  ...ROOF_COURSES.map(({ id }) => id), ...SPIRES.map(({ id }) => id),
]);

export class StructureGenerator {
  static storeyHeight = 1;

  // Subclasses draw on the plan and can return site-specific metadata.
  static generate(...args) {
    const plan = new Plan();
    const details = this.layout(plan, ...args);
    return { ...details, cells: this.compile(plan).cells };
  }

  static compile(plan) {
    const compiled = this.storeyHeight === 2 ? expandPlanStoreys(plan) : plan;
    for (const [key, cell] of compiled.cells) {
      this.checkTile(key, 0, cell);
      if (cell.up) for (const level in cell.up) this.checkTile(key, Number(level), cell.up[level]);
    }
    return compiled;
  }

  static checkTile(key, level, { obj, floor, roof }) {
    if (!obj && !floor && !roof) return;
    const fail = (reason) => { throw new Error(`${this.name} tile ${key} at layer ${level}: ${reason}`); };
    if (level < 0 || level > TOP_LEVEL || !Number.isInteger(level)) fail('layer outside the build limit');
    if (obj && obj.t !== 'empty' && !Object.hasOwn(OBJECTS, obj.t)) fail(`unknown object ${obj.t}`);
    if (floor && !Object.hasOwn(MATERIALS, LEGACY_FLOOR_BLOCKS[floor] ?? floor)) fail(`unknown floor ${floor}`);
    if (roof && (!ROOFS.has(roofItem(roof)) || ![0, 1, 2, 3].includes(roofTurn(roof)))) fail(`invalid roof ${roof}`);
  }
}
