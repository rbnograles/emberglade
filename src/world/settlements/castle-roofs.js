// Roof courses in three materials. Slate keeps its old 'castle_' ids, so saved worlds still load.
// Each tier rises one tile above the last, so a roof six tiers deep spans eleven tiles.
export const ROOF_MATERIALS = [
  { key: 'castle', name: 'slate', block: 'dressed_stone' },
  { key: 'clay', name: 'clay tile', block: 'brick_block' },
  { key: 'shingle', name: 'shingle', block: 'plank_block' },
  { key: 'copper', name: 'copper', block: 'dressed_stone', extra: ['copper_bar'] },
  { key: 'terracotta', name: 'terracotta', block: 'brick_block', extra: ['flower'] },
  { key: 'pagoda', name: 'dark slate', block: 'deepslate' },
];
export const ROOF_TOP = 5; // the highest tier: only ridges and peaks are made that high
const TIERS = ['Eave', 'Lower', 'Middle', 'Upper', 'High', 'Crown'];

// A gable end is a slope with a trim (bargeboard) on its left or right edge, a ridge end the ridge
// tile at the gable, and a dormer a slope with a little gabled window standing out of it.
const SHAPE_NAMES = { gable_l: 'gable end (left)', gable_r: 'gable end (right)', ridge_end: 'ridge end' };
const shapesAt = (tier) => tier === ROOF_TOP ? ['ridge', 'peak', 'ridge_end']
  : ['slope', 'corner', 'ridge', 'peak', 'gable_l', 'gable_r', 'ridge_end', ...(tier >= 1 && tier <= 3 ? ['dormer'] : [])];
export const ROOF_COURSES = ROOF_MATERIALS.flatMap(({ key, name: material }) => TIERS.flatMap((course, tier) =>
  shapesAt(tier).map(shape => ({
    id: key + '_' + shape + '_' + tier, shape, tier, material: key,
    name: course + ' ' + material + ' ' + (SHAPE_NAMES[shape] ?? shape),
  }))
));

// Old and generated roofs use plain item IDs. Only turned pieces need a suffix.
export const turnedRoof = (id, turn) => turn ? id + '@' + turn : id;
export const roofItem = roof => roof.split('@')[0];
export const roofTurn = roof => Number(roof.split('@')[1] ?? 0);

// Round towers are capped by cones made for their width: radius 1 is three tiles across, 3 is seven.
export const SPIRE_COLOURS = ['', '_red', '_teal'];
export const spireId = (colour, radius) => 'spire' + colour + (radius > 1 ? '_' + radius : '');
export const SPIRES = SPIRE_COLOURS.flatMap((colour) => [1, 2, 3].map((radius) => ({ id: spireId(colour, radius), colour, radius })));
