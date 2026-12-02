import { hash2 } from '../core/noise.js';
import { LCELL } from './landmarks.js';
import { RCELL } from './region-map.js';

// Hesper's camp: one to a world, a lone tent and fire out in the wild where the story begins. Planned
// from the seed when the world is made (or first loaded, for a world from before this) like a landmark
// (cells of { obj, floor, roof, up } keyed "dx,dz" from the campfire), then kept in the save so it never
// moves. The game plans it once, so that it can also keep clear of the great creatures.
export const STARTER_BIOMES = new Set(['meadow']);
export const LOWLAND = new Set(['meadow', 'autumn', 'blossom', 'pine']);
export const CAMP_RADIUS = 3; // its ground: seven by seven tiles around the fire
export const CAMP_CLEAR_OF_SETTLEMENTS = 140; // clear of 3× villages & castles
export const CAMP_CLEAR_OF_LANDMARKS = 30;
export const CAMP_CLEAR_OF_TERRITORY = 150;
export const HESPER_SPOT = [1, 1]; // where Hesper stands, from the fire
const TRIES = 300; // per ease level

const fixed = (t, extra = {}) => ({ t, placed: true, fixed: true, ...extra });

/**
 * Checks whether `(x, z)` is friendly starting ground inside the **Level 1–35 Starter Country**
 * (`meadow`), with trees, fresh water, and sea nearby while staying far clear of harsh regions.
 *
 * How: Requires `STARTER_BIOMES` (`meadow`, Lv 1–35) on `ease <= 3` so Hesper's camp and every new
 * player spawn ALWAYS begin in the Level 1–35 country, easing trees/water/sea first before ever
 * falling back to broader `LOWLAND` only on extreme custom worlds with no meadow.
 * Why: Guarantees no Level 1 player ever spawns in a Lv 96–230 Autumn or Pine region.
 * Benefits:
 * - Aligns starting country with the Lv 1–35 progression ladder and City of Beginning placement.
 *
 * @param {Object} gen - Worldgen instance.
 * @param {number} x - Candidate X.
 * @param {number} z - Candidate Z.
 * @param {number} [ease=0] - Relaxation level (`0..4`).
 * @param {(x: number, z: number) => boolean} [clear=() => true] - Extra clearance callback.
 * @param {(x: number, z: number) => boolean} [near=() => true] - Cheap local filter.
 * @returns {boolean} True when `(x, z)` is safe starter ground.
 */
export function friendlyGround(gen, x, z, ease = 0, clear = () => true, near = () => true) {
  const allowedBiomes = ease >= 4 ? LOWLAND : STARTER_BIOMES;
  // Fast natural pre-filter before full tile/object lookups so non-starter biomes reject in microseconds
  const nat = gen.natural(x, z);
  if (nat.water || nat.shore || nat.land || nat.frost > 0 || nat.heat > 0 || !allowedBiomes.has(nat.biome)) return false;
  if (gen.regionAt(x, z).rid !== gen.regionMap.start) return false; // a new life always begins in the Lv 1–10 region
  if (!near(x, z)) return false;
  const t = gen.tile(x, z);
  if (t.water || t.shore || t.land || t.settled || t.frost > 0 || t.heat > 0 || !allowedBiomes.has(t.biome) || gen.object(x, z) || gen.settlementAt(x, z)) return false;
  if (ease < 1) {
    let sea = false;
    for (let k = 0; k < 16 && !sea; k++) {
      const b = (k / 8) * Math.PI * 2, r = k < 8 ? 350 : 700;
      sea = gen.tile(Math.round(x + Math.cos(b) * r), Math.round(z + Math.sin(b) * r)).salt;
    }
    if (!sea) return false;
  }
  if (ease < 3) {
    let trees = 0, pond = false;
    const enough = () => trees >= 3 && (ease >= 2 || pond);
    for (let dz = -24; dz <= 24 && !enough(); dz += 2) {
      for (let dx = -24; dx <= 24 && !enough(); dx += 2) {
        const n = gen.tile(x + dx, z + dz);
        if (n.water && !n.salt) pond = true;
        if (Math.abs(dx) <= 10 && Math.abs(dz) <= 10 && gen.object(x + dx, z + dz)?.t.startsWith('tree_')) trees++;
      }
    }
    if (!enough()) return false;
  }
  return clear(x, z);
}

// Dry ground level with the middle for `r` tiles around: its height to half a block, or null.
function level(gen, x, z, r = CAMP_RADIUS + 1) {
  const here = gen.natural(x, z);
  if (here.water || here.lava || here.ice || here.land || here.frost > 0 || here.heat > 0) return null;
  for (const [dx, dz] of [[-r, -r], [r, -r], [-r, r], [r, r], [0, -r], [0, r], [-r, 0], [r, 0]]) {
    const t = gen.natural(x + dx, z + dz);
    if (t.water || t.lava || t.ice || t.land || Math.abs(t.h - here.h) > 1) return null;
  }
  return Math.max(0, Math.round(here.h * 2) / 2);
}

// Is any landmark's ground within `r` tiles of (x, z)?
export function landmarkNear(gen, x, z, r) {
  const span = r + 12; // a landmark's ground reaches at most a pier's length from its anchor
  for (let cz = Math.floor((z - span) / LCELL); cz <= Math.floor((z + span) / LCELL); cz++) {
    for (let cx = Math.floor((x - span) / LCELL); cx <= Math.floor((x + span) / LCELL); cx++) {
      const lm = gen.landmarkFor(cx, cz);
      if (lm && Math.max(Math.abs(lm.x - x), Math.abs(lm.z - z)) <= r + lm.radius) return true;
    }
  }
  return false;
}

// The camp around a campfire at (x, z): a tent three tiles north of the fire, open to the south with
// Hesper's bedroll inside, and a log seat either side of the fire.
function makeCamp(gen, x, z) {
  const h = level(gen, x, z) ?? Math.max(0, Math.round(gen.natural(x, z).h * 2) / 2);
  const cells = new Map();
  const put = (dx, dz, obj) => cells.set(dx + ',' + dz, { obj, floor: null, roof: null, up: null });
  put(0, 0, fixed('campfire'));
  put(0, -3, fixed('camp_tent'));
  put(-2, 0, fixed('chair', { rotation: 0 }));
  put(2, 0, fixed('chair', { rotation: 2 }));
  return {
    kind: 'camp', name: "Hesper's camp", x, z, h, radius: CAMP_RADIUS, cells,
    hesper: { x: x + HESPER_SPOT[0] + 0.5, z: z + HESPER_SPOT[1] + 0.5 },
  };
}

// The camp at a spot already chosen, as a saved world keeps it: no search.
export function campAtSpot(gen, x, z) {
  return makeCamp(gen, x, z);
}

// Where the camp is, searched from the seed. Friendly ground first; then level, clear of landmarks
// and settlements, and whatever else `clear` asks. The asks are eased in turn if nothing passes, and
// the last resort is any dry, level, unsettled ground in any biome, before the origin.
export function planCamp(gen, clear = () => true) {
  const levelHere = (x, z) => level(gen, x, z) !== null;
  const fits = (x, z) => !landmarkNear(gen, x, z, CAMP_CLEAR_OF_LANDMARKS)
    && !gen.settlementsNear(x, z, CAMP_CLEAR_OF_SETTLEMENTS).length && clear(x, z);
  const home = gen.startRegion, reach = Math.sqrt(home.cells) * RCELL * 0.6;
  const spot = (i, ease) => {
    const a = hash2(i, ease * 2 + 1, gen.seed + 950) * Math.PI * 2, r = reach * Math.sqrt(hash2(i, ease * 2 + 2, gen.seed + 950));
    return [Math.round(home.x + Math.cos(a) * r), Math.round(home.z + Math.sin(a) * r)];
  };
  const inStart = (x, z) => gen.regionAt(x, z).rid === gen.regionMap.start;
  for (let ease = 0; ease <= 4; ease++) {
    for (let i = 0; i < TRIES; i++) {
      const [x, z] = spot(i, ease);
      if (friendlyGround(gen, x, z, ease, fits, levelHere)) return makeCamp(gen, x, z);
    }
  }
  for (let i = 0; i < TRIES * 2; i++) {
    const [x, z] = spot(i, 4);
    const t = gen.tile(x, z);
    if (inStart(x, z) && !t.water && !t.settled && t.frost === 0 && t.heat === 0 && levelHere(x, z) && !gen.settlementsNear(x, z, CAMP_CLEAR_OF_SETTLEMENTS).length) return makeCamp(gen, x, z);
  }
  for (let i = 0; i < TRIES; i++) {
    const [x, z] = spot(i, 5);
    const t = gen.tile(x, z);
    if (inStart(x, z) && !t.water && !t.settled && levelHere(x, z) && !gen.settlementsNear(x, z, CAMP_CLEAR_OF_SETTLEMENTS).length) return makeCamp(gen, x, z);
  }
  return makeCamp(gen, home.x, home.z);
}

// The search takes a few tenths of a second, and every game of a world asks for the same answer.
const PLANNED = new Map(); // "seed:kind" -> camp
export function campFor(gen, clear) {
  const key = gen.seed + ':' + gen.kind;
  if (!PLANNED.has(key)) PLANNED.set(key, planCamp(gen, clear));
  return PLANNED.get(key);
}
