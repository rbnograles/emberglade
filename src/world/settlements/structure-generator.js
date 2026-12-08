// Compiles site blueprints and checks the pieces the world can place.
import { OBJECTS } from '../features/objects.js';
import { TOP_LEVEL } from '../generation/worldstate.js';
import { MATERIALS, LEGACY_FLOOR_BLOCKS } from '../terrain/blocks.js';
import { ROOF_COURSES, SPIRES, roofItem, roofTurn, turnedRoof } from './castle-roofs.js';
import { Plan, expandPlanStoreys } from './plan.js';

const ROOFS = new Set([
  'roof', 'slate_roof', 'tile_roof', 'pitch_ridge',
  'pitch_n0', 'pitch_n1', 'pitch_n2', 'pitch_s0', 'pitch_s1', 'pitch_s2',
  ...ROOF_COURSES.map(({ id }) => id), ...SPIRES.map(({ id }) => id),
]);

// Place each course at its physical height so a builder can replace one block at a time.
const courses = new Map(ROOF_COURSES.map(course => [course.id, course]));
const masonry = {
  castle: ['deepslate_wall', 'deepslate_stairs'],
  pagoda: ['deepslate_wall', 'deepslate_stairs'],
  clay: ['brick_wall', 'brick_stairs'],
  terracotta: ['brick_wall', 'brick_stairs'],
  shingle: ['spruce_wall', 'spruce_stairs'],
  copper: ['verdigris_block', 'cut_copper_stairs'],
};

function buildRoofLayers(plan, key, level, cell) {
  const course = cell.roof && courses.get(roofItem(cell.roof));
  if (!course || ![0, 1, 2, 3].includes(roofTurn(cell.roof))) return;
  const { material, shape, tier } = course;
  const [wall, stair] = masonry[material];
  const [x, z] = key.split(',').map(Number);
  const turn = roofTurn(cell.roof);
  const slope = shape === 'slope' || shape === 'corner';
  // The craftable dormer includes one block below its window. Gable trim and ridge caps use tier zero.
  const capTier = shape === 'dormer' ? 1 : 0;
  const layers = Math.min(tier - capTier, TOP_LEVEL - level);
  cell.roof = null;
  for (let i = 1; i <= layers; i++) {
    plan.level(x, z, level + i).obj ??= { t: wall, placed: true };
  }
  if (slope && level + layers < TOP_LEVEL) {
    plan.level(x, z, level + layers + 1).obj ??= { t: stair, placed: true, rotation: (5 - turn) % 4 };
  } else {
    const cap = plan.level(x, z, level + layers);
    cap.roof ??= turnedRoof(material + '_' + shape + '_' + capTier, turn);
  }
}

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
      // Snapshot the source layers before a roof adds any new ones to this column.
      if (cell.up) for (const level of Object.keys(cell.up).reverse()) {
        if (cell.up[level].roof) buildRoofLayers(compiled, key, Number(level), cell.up[level]);
      }
      buildRoofLayers(compiled, key, 0, cell);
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
