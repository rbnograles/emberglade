import { cropFor } from '../features/crops.js';
import { ceilingAbove, surfaces } from '../terrain/columns.js';
import { isOpaqueMaterial } from '../terrain/materials.js';

/**
 * Vertical layer constants for Emberglade's true `1 × 1 × 1` block grid.
 *
 * How: Sets `STOREY = 1` (one layer equals one whole `1 × 1 × 1` Minecraft block) and `TOP_LEVEL = 36`
 * so grand castle towers still reach 36 blocks high while players stack walls, logs, stairs, and
 * blocks one single cube at a time.
 * Why: Eliminates tall `1 × 2 × 1` rectangular wall pillars so every crafted building material matches
 * its `1 × 1 × 1` cube size in world placement, previews, and icons.
 * Benefits:
 * - Zero floating gaps when stacking `1 × 1 × 1` blocks (hay bales, logs, walls, stairs, bookshelves).
 * - Preserves full 36-block vertical build height across villages, castles, and cities.
 */
export const TOP_LEVEL = 36; // ground plus thirty-six 1x1x1 layers: matches a castle's tallest tower
const TORCH_CHUNK = 16; // the size of the chunks the land is drawn in
export const STOREY = 1; // height of one layer: one whole 1x1x1 block

// A level is a storey (a whole number from 0, counted up from the tile's surface) or a seat: any
// other floor that can be stood on, such as the floor of a dug hollow or the top of rock over open
// space. A seat is named by its height, '@12.5', and keeps what is built on it in the same table as
// the upper storeys.
const SEAT = /^@-?\d+(\.\d+)?$/;
export const isSeat = (level) => typeof level === 'string';
export const seatLevel = (y) => '@' + Math.round(y * 100) / 100;
export const seatY = (level) => Number(level.slice(1));
// What a level read from a save or a record means; anything unreadable is the ground.
export function cleanLevel(level) {
  if (typeof level === 'string') return SEAT.test(level) ? level : 0;
  const n = Math.floor(Number(level));
  return Number.isFinite(n) ? Math.max(0, Math.min(TOP_LEVEL, n)) : 0;
}
// The height a level stands at on a tile.
export const levelBase = (tile, level) => (isSeat(level) ? seatY(level) : tile.h + level * STOREY);
// Things that light a crop, and how far.
const LIGHTS = ['campfire', 'lamp', 'lantern', 'paper_lantern', 'gold_lantern', 'silver_lantern'];
const LIGHT_REACH = 3;
const COVER_REACH = 4; // rock this close over a crop shades it

// Player changes layered over the generated world.
// An override is an object {t, ...}; t === 'empty' means the natural object was removed.
// {since, regrow} on an override makes it disappear again (the natural object returns) after `regrow` days.
export class WorldState {
  constructor(gen, saved, savedFloors, savedRoofs, savedUpper, savedTorches) {
    // Torches set down by the player: "x,z,y" -> { wall }. y is the height of the floor the torch is
    // over; wall is null for one standing on that floor, or the side of the tile it hangs on
    // (0 toward +x, 1 +z, 2 -x, 3 -z). They are their own layer, so they can stand in a tunnel.
    this.torches = new Map();
    this.torchChunks = new Map(); // chunk "cx,cz" -> the keys of the torches in it, for drawing
    for (const [key, t] of Object.entries(savedTorches ?? {})) {
      const [x, z, y] = key.split(',').map(Number);
      if ([x, z].every(Number.isInteger) && Number.isFinite(y)) this.indexTorch(key, x, z, { wall: Number.isInteger(t?.wall) ? t.wall : null });
    }
    this.roofs = new Map(Object.entries(savedRoofs ?? {}));
    this.seats = new Map(); // "x,z" -> the seats built on in that tile, for finding them quickly
    this.upperByTile = new Map(); // "x,z" -> Set<number> of numeric upper layers present in `this.upper`
    // Storeys above the ground: "x,z,level" -> { obj, floor, roof }, for level 1 up to TOP_LEVEL. The ground
    // storey stays in the maps it always used, so worlds saved before upper storeys load unchanged.
    this.upper = new Map();
    for (const [key, cell] of Object.entries(savedUpper ?? {})) {
      const [xs, zs, ls] = key.split(','), x = Number(xs), z = Number(zs), l = SEAT.test(ls) ? ls : Number(ls);
      const level = isSeat(l) || (Number.isInteger(l) && l >= 1 && l <= TOP_LEVEL);
      if (!Number.isInteger(x) || !Number.isInteger(z) || !level || !cell || typeof cell !== 'object') continue; // malformed: skipped, never a crash
      this.upper.set(key, { obj: cell.obj ?? null, floor: cell.floor ?? null, roof: cell.roof ?? null });
      if (isSeat(l)) this.indexSeat(x, z, l, true);
      else this.indexUpper(x, z, l, true);
    }
    this.gen = gen;
    this.over = new Map(saved ? Object.entries(saved) : []);
    // Built floors are a separate layer under the objects: "x,z" -> floor item id.
    this.floors = new Map(savedFloors ? Object.entries(savedFloors) : []);
    this.listeners = [];
  }

  // One cell of an upper storey, made on demand when written to and dropped again once it is empty.
  // A settlement's own upper storeys (a castle's towers and wall-walks) show through until the
  // player changes that cell; from then on the player's copy is what counts, even once emptied.
  cell(x, z, level, make = false) {
    const key = x + ',' + z + ',' + level;
    let c = this.upper.get(key);
    if (c) return make || c.obj || c.floor || c.roof ? c : null;
    const made = isSeat(level) ? this.seatMade(x, z, level) : this.gen.upperAt?.(x, z, level) ?? null;
    if (!make) return made;
    this.upper.set(key, (c = made ? { obj: made.obj ? { ...made.obj } : null, floor: made.floor, roof: made.roof } : { obj: null, floor: null, roof: null }));
    if (isSeat(level)) this.indexSeat(x, z, level, true);
    else this.indexUpper(x, z, level, true);
    return c;
  }

  /**
   * Maintains the sparse per-tile index of numeric upper layers (`1..TOP_LEVEL`) stored in `this.upper`.
   *
   * How: Adds or removes numeric `level` from `this.upperByTile.get("x,z")`, deleting empty sets.
   * Why: With `TOP_LEVEL = 36` on the `1 × 1 × 1` grid, scanning all 36 layers on empty tiles would
   * waste thousands of Map lookups per chunk build.
   * Benefits: Keeps chunk meshing O(populated layers) with zero memory overhead on untouched terrain.
   *
   * @param {number} x - Tile X coordinate.
   * @param {number} z - Tile Z coordinate.
   * @param {number} level - Numeric layer (`1..TOP_LEVEL`).
   * @param {boolean} on - True to add, false to remove.
   * @returns {void}
   */
  indexUpper(x, z, level, on) {
    const key = x + ',' + z;
    if (on) {
      let set = this.upperByTile.get(key);
      if (!set) this.upperByTile.set(key, (set = new Set()));
      set.add(level);
    } else {
      const set = this.upperByTile.get(key);
      set?.delete(level);
      if (set && !set.size) this.upperByTile.delete(key);
    }
  }

  /**
   * Returns all numeric upper layer indices (`1..TOP_LEVEL`) populated at tile `(x, z)` from either
   * player edits (`this.upperByTile`) or generated site blueprints (`gen.settledAt(x, z)?.up`).
   *
   * How: Checks the sparse `upperByTile` set and `settledAt(x, z)?.up` keys, returning an empty array
   * immediately when neither exists so empty terrain tiles skip all 36 layer probes.
   * Why: Eliminates wasted `1..TOP_LEVEL` inner-loop probes during chunk object generation.
   * Benefits: Faster chunk builds even after doubling `TOP_LEVEL` from `18` to `36`.
   *
   * @param {number} x - Tile X coordinate.
   * @param {number} z - Tile Z coordinate.
   * @returns {number[]} Populated numeric layer indices at `(x, z)`.
   */
  upperLevelsAt(x, z) {
    const stored = this.upperByTile.get(x + ',' + z);
    const planned = this.gen.settledAt?.(x, z)?.up;
    if (!stored && !planned) return [];
    if (!planned) return [...stored];
    const out = stored ? new Set(stored) : new Set();
    for (const k of Object.keys(planned)) {
      const n = Number(k);
      if (n >= 1 && n <= TOP_LEVEL) out.add(n);
    }
    return [...out];
  }

  indexSeat(x, z, level, on) {
    const key = x + ',' + z;
    if (on) {
      if (!this.seats.has(key)) this.seats.set(key, new Set());
      this.seats.get(key).add(level);
    } else {
      this.seats.get(key)?.delete(level);
      if (!this.seats.get(key)?.size) this.seats.delete(key);
    }
  }

  // What the world grows on a seat: the top of rock over open space. Shaped like a cell, or null.
  seatMade(x, z, level) {
    const o = this.gen.seatNatural?.(x, z)?.[level];
    return o ? { obj: { ...o }, floor: null, roof: null } : null;
  }

  // Has the player changed anything on this tile: built, floored, roofed, dug or laid on it?
  // Lets go of every change the player made on the tiles `where` picks: the ground storey, its floor
  // and roof, and every storey above. Used when the generator now builds something else there.
  forget(where) {
    let n = 0;
    for (const map of [this.over, this.floors, this.roofs, this.upper]) {
      for (const key of [...map.keys()]) {
        const [x, z, l] = key.split(',');
        if (l !== undefined && isSeat(SEAT.test(l) ? l : Number(l))) continue; // what is built in rock stays
        if (where(Number(x), Number(z))) {
          map.delete(key);
          if (map === this.upper && l !== undefined) this.indexUpper(Number(x), Number(z), Number(l), false);
          n++;
        }
      }
    }
    return n;
  }

  touched(x, z) {
    const k = x + ',' + z;
    if (this.over.has(k) || this.floors.has(k) || this.roofs.has(k) || this.seats.has(k) || this.gen.ground?.has(k)) return true;
    for (let l = 1; l <= TOP_LEVEL; l++) if (this.upper.has(k + ',' + l)) return true;
    return false;
  }

  // The seats of this tile that have something on them: built, kept in the save, or grown by the world.
  seatsAt(x, z) {
    const stored = this.seats.get(x + ',' + z), grown = this.gen.seatNatural?.(x, z);
    if (!grown) return stored ? [...stored] : [];
    return [...new Set([...(stored ?? []), ...Object.keys(grown)])];
  }

  put(x, z, level, field, value) {
    const made = isSeat(level) ? this.seatMade(x, z, level) : this.gen.upperAt?.(x, z, level) ?? null;
    const c = this.cell(x, z, level, !!value || !!made);
    if (!c) return;
    c[field] = value ?? null;
    // an emptied cell is dropped, unless a settlement would grow back there
    if (!c.obj && !c.floor && !c.roof && !made) {
      this.upper.delete(x + ',' + z + ',' + level);
      if (isSeat(level)) this.indexSeat(x, z, level, false);
      else this.indexUpper(x, z, level, false);
    }
    this.changed(x, z);
  }

  // level 0 is the ground storey; 1 and 2 are the storeys above it
  // On the ground a settlement's own floors and roofs show through unless the player has changed
  // them; 'none' marks one that was taken up, so it does not grow back.
  getRoof(x, z, level = 0) {
    if (level) return this.cell(x, z, level)?.roof ?? null;
    const mine = this.roofs.get(x + ',' + z);
    return mine === 'none' ? null : mine ?? this.gen.roofAt?.(x, z) ?? null;
  }

  setRoof(x, z, id, level = 0) {
    if (level) return void this.put(x, z, level, 'roof', id);
    if (id) this.roofs.set(x + ',' + z, id);
    else if (this.gen.roofAt?.(x, z)) this.roofs.set(x + ',' + z, 'none');
    else this.roofs.delete(x + ',' + z);
    this.changed(x, z);
  }

  getFloor(x, z, level = 0) {
    if (level) return this.cell(x, z, level)?.floor ?? null;
    const mine = this.floors.get(x + ',' + z);
    return mine === 'none' ? null : mine ?? this.gen.floorAt?.(x, z) ?? null;
  }

  setFloor(x, z, id, level = 0) {
    if (level) return void this.put(x, z, level, 'floor', id);
    if (id) this.floors.set(x + ',' + z, id);
    else if (this.gen.floorAt?.(x, z)) this.floors.set(x + ',' + z, 'none');
    else this.floors.delete(x + ',' + z);
    this.changed(x, z);
  }

  // The object standing on a storey. Nature only ever grows on the ground.
  getAt(x, z, level = 0) {
    if (!level) return this.get(x, z);
    const o = this.cell(x, z, level)?.obj ?? null;
    return o?.t === 'empty' ? null : o; // 'empty': a natural thing that was taken, and is not yet back
  }

  playerCampfireAt(x, z, level) {
    const key = `${x},${z}`;
    const obj = level ? this.upper.get(`${key},${level}`)?.obj : this.over.get(key);
    return obj?.t === 'campfire' && obj.placed === true && !obj.fixed;
  }

  playerCampfires() {
    const camps = [];
    const add = (key, obj) => {
      if (obj?.t !== 'campfire') return;
      const [xs, zs, ls = '0'] = key.split(',');
      const x = Number(xs), z = Number(zs), l = SEAT.test(ls) ? ls : Number(ls);
      if (Number.isInteger(x) && Number.isInteger(z) && this.playerCampfireAt(x, z, l)) camps.push({ x, z, l });
    };
    for (const [key, obj] of this.over) add(key, obj);
    for (const [key, cell] of this.upper) add(key, cell.obj);
    return camps;
  }

  setAt(x, z, level, obj) {
    if (level) this.put(x, z, level, 'obj', obj);
    else this.set(x, z, obj);
  }

  removeAt(x, z, level, day = 0, regrow = 0) {
    if (!level) return void this.remove(x, z, day, regrow);
    // a thing the world grew comes back after its days; one that was put there does not
    if (isSeat(level) && this.seatMade(x, z, level)?.obj) this.put(x, z, level, 'obj', regrow ? { t: 'empty', since: day, regrow } : { t: 'empty' });
    else this.put(x, z, level, 'obj', null);
  }

  upperJSON() { return Object.fromEntries(this.upper); }

  indexTorch(key, x, z, torch) {
    const chunk = Math.floor(x / TORCH_CHUNK) + ',' + Math.floor(z / TORCH_CHUNK);
    if (torch) {
      this.torches.set(key, torch);
      if (!this.torchChunks.has(chunk)) this.torchChunks.set(chunk, new Set());
      this.torchChunks.get(chunk).add(key);
    } else {
      this.torches.delete(key);
      this.torchChunks.get(chunk)?.delete(key);
    }
  }

  torchAt(x, z, y) { return this.torches.get(x + ',' + z + ',' + y) ?? null; }

  // Set a torch down (or, with null, take it away).
  setTorch(x, z, y, torch) {
    this.indexTorch(x + ',' + z + ',' + y, x, z, torch);
    this.changed(x, z);
  }

  // The torches of one chunk: [{ x, z, y, wall }].
  torchesIn(cx, cz) {
    const out = [];
    for (const key of this.torchChunks.get(cx + ',' + cz) ?? []) {
      const [x, z, y] = key.split(',').map(Number);
      out.push({ x, z, y, wall: this.torches.get(key).wall });
    }
    return out;
  }

  torchesJSON() { return Object.fromEntries(this.torches); }

  onChange(fn) { this.listeners.push(fn); }
  // ground: the height of the land itself changed there, not just what stands on it
  changed(x, z, ground = false) { for (const fn of this.listeners) fn(x, z, ground); }

  get(x, z) {
    const o = this.over.get(x + ',' + z);
    if (o) return o.t === 'empty' ? null : o;
    return this.gen.object(x, z);
  }

  set(x, z, obj) {
    this.over.set(x + ',' + z, obj);
    this.changed(x, z);
  }

  // Clear a tile. Natural objects come back after `regrow` days; placed ones leave it empty.
  remove(x, z, day = 0, regrow = 0) {
    const key = x + ',' + z;
    const cur = this.over.get(key);
    if (!this.gen.object(x, z)) this.over.delete(key);
    else if ((cur && cur.placed) || !regrow) this.over.set(key, { t: 'empty' });
    else this.over.set(key, { t: 'empty', since: day, regrow });
    this.changed(x, z);
  }

  /**
   * Checks whether the space at `(x, z, y)` is shaded from open sky by an opaque roof or rock slab.
   *
   * How: Finds the lowest rock or placed-block ceiling above `y` via `ceilingAbove()`; if that
   * ceiling lies within `COVER_REACH`, checks whether the placed material at that ceiling is
   * transparent under Minecraft material rules (`!isOpaqueMaterial(m)`, such as `rime_slab` ice
   * skylights). Opaque rock, dirt, stone, planks, and bricks block skylight while transparent
   * placed skylights let sunlight reach crops beneath.
   * Why: Adopts Minecraft's material light-transmission rule (`blocksLight`) so glass and ice
   * skylights allow crops to grow indoors without altering natural cave shade behavior.
   * Benefits: Enables sunlit greenhouses while preserving cave darkness and glowcap spread rules.
   *
   * @param {number} x - Tile X.
   * @param {number} z - Tile Z.
   * @param {number} y - Elevation to test.
   * @returns {boolean} True when an opaque ceiling covers `(x, z, y)` within `COVER_REACH`.
   */
  coveredAt(x, z, y) {
    const tile = this.gen.tile(x, z);
    const ceil = ceilingAbove(tile, y + 0.01);
    if (ceil - y > COVER_REACH) return false;
    // Check if the covering slab is exclusively transparent placed blocks (e.g. ice/rime skylights)
    if (tile.put && tile.slabs) {
      const slab = tile.slabs.find(([lo, hi]) => Math.abs(lo - ceil) < 1e-6 && hi > lo);
      if (slab) {
        const covering = tile.put.filter(([lo, hi]) => lo < slab[1] - 1e-6 && hi > slab[0] + 1e-6);
        const coveredSpan = covering.reduce((sum, [lo, hi]) => sum + Math.max(0, Math.min(hi, slab[1]) - Math.max(lo, slab[0])), 0);
        if (coveredSpan >= slab[1] - slab[0] - 1e-6 && covering.every(([, , m]) => !isOpaqueMaterial(m))) return false;
      }
    }
    return true;
  }

  // Everything that gives light to a crop: torches, fires and lamps the player has set down, and
  // the height each stands at.
  lights() {
    const out = [];
    for (const key of this.torches.keys()) {
      const [x, z, y] = key.split(',').map(Number);
      out.push({ x, z, y });
    }
    const lit = (o) => !!o && LIGHTS.includes(o.t);
    for (const [key, o] of this.over) {
      if (!lit(o)) continue;
      const [x, z] = key.split(',').map(Number);
      out.push({ x, z, y: this.gen.tile(x, z).h });
    }
    for (const [key, c] of this.upper) {
      if (!lit(c.obj)) continue;
      const [xs, zs, ls] = key.split(',');
      const level = SEAT.test(ls) ? ls : Number(ls), x = Number(xs), z = Number(zs);
      out.push({ x, z, y: levelBase(this.gen.tile(x, z), level) });
    }
    return out;
  }

  // Is a glowcap within `reach` tiles of this spot, on a floor within three of this height? They give light
  // as a torch does, and they are natural, so they are looked for where they stand, not in a list.
  glowNear(x, z, y, reach) {
    const is = (o) => o?.t === 'glowcap';
    for (let tz = z - reach; tz <= z + reach; tz++) {
      for (let tx = x - reach; tx <= x + reach; tx++) {
        if (Math.hypot(tx - x, tz - z) > reach + 0.01) continue;
        if (is(this.get(tx, tz)) && Math.abs(this.gen.tile(tx, tz).h - y) <= 3) return true;
        for (const s of this.seatsAt(tx, tz)) if (Math.abs(seatY(s) - y) <= 3 && is(this.getAt(tx, tz, s))) return true;
      }
    }
    return false;
  }

  // Does a crop here get what it needs to grow? Open to the sky, always; under rock, only with a
  // light within three tiles.
  lightsCrop(x, z, y, lights) {
    if (!this.coveredAt(x, z, y)) return true;
    return lights.some((l) => Math.hypot(l.x - x, l.z - z) <= LIGHT_REACH + 0.01 && Math.abs(l.y - y) <= 3) || this.glowNear(x, z, y, LIGHT_REACH);
  }

  // Morning: regrow nature, grow watered crops, dry the soil.
  newDay(day) {
    const lights = this.lights();
    for (const [key, o] of [...this.over]) {
      const [x, z] = key.split(',').map(Number);
      if (o.regrow && day - o.since >= o.regrow) {
        this.over.delete(key);
        this.changed(x, z);
      } else if (o.t === 'soil' && (o.wet || o.crop >= 0)) {
        const irrigated = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) =>
          this.over.get((x + dx) + ',' + (z + dz))?.t === 'irrigator');
        if ((o.wet || irrigated) && o.crop >= 0 && o.crop < cropFor(o).days && this.lightsCrop(x, z, this.gen.tile(x, z).h, lights)) o.crop++;
        o.wet = false;
        this.changed(x, z);
      }
    }
    // things the world grows on seats come back once their days are up
    for (const [key, c] of [...this.upper]) {
      const o = c.obj;
      if (!o?.regrow || day - o.since < o.regrow) continue; // taken ('empty') or picked bare, and its days are up
      const [xs, zs, ls] = key.split(',');
      if (!SEAT.test(ls)) continue;
      c.obj = null;
      if (!c.floor && !c.roof) {
        this.upper.delete(key);
        this.indexSeat(Number(xs), Number(zs), ls, false);
      }
      this.changed(Number(xs), Number(zs));
    }
    // soil on a seat: the floor of a cave, or a ledge of rock
    for (const [key, c] of [...this.upper]) {
      const o = c.obj;
      if (o?.t !== 'soil' || !(o.wet || o.crop >= 0)) continue;
      const [xs, zs, ls] = key.split(',');
      if (!SEAT.test(ls)) continue;
      const x = Number(xs), z = Number(zs), y = seatY(ls);
      const irrigated = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) =>
        this.upper.get((x + dx) + ',' + (z + dz) + ',' + ls)?.obj?.t === 'irrigator');
      if ((o.wet || irrigated) && o.crop >= 0 && o.crop < cropFor(o).days && this.lightsCrop(x, z, y, lights)) o.crop++;
      o.wet = false;
      this.changed(x, z);
    }
  }

  // Morning in the dark: glowcaps spread to bare floors under rock that lie close to one, where no torch,
  // lamp, lantern or fire is within four tiles (they like the dark). Within 24 tiles of (px, pz), a
  // one-in-five chance for each such floor, and at most four new in a morning. -> how many.
  spreadGlow(px, pz, rng = Math.random) {
    const R = 24, lights = this.lights(), found = [];
    const cx = Math.floor(px), cz = Math.floor(pz);
    const levelOn = (t, y) => (Math.abs(y - t.h) < 0.05 ? 0 : seatLevel(y));
    for (let z = cz - R; z <= cz + R; z++) {
      for (let x = cx - R; x <= cx + R; x++) {
        const t = this.gen.tile(x, z);
        if (t.water || t.lava || t.settled || t.path || (x === cx && z === cz) || this.gen.settlementAt?.(x, z)) continue;
        for (const y of surfaces(t)) {
          if (!this.coveredAt(x, z, y)) continue;
          const level = levelOn(t, y);
          if (this.getAt(x, z, level) || this.getFloor(x, z, level)) continue;
          if (lights.some((l) => Math.hypot(l.x - x, l.z - z) <= 4 && Math.abs(l.y - y) <= 3)) continue;
          // a glowcap on this same floor within two tiles
          let near = false;
          for (let dz = -2; dz <= 2 && !near; dz++) {
            for (let dx = -2; dx <= 2 && !near; dx++) {
              if (!dx && !dz) continue;
              const nt = this.gen.tile(x + dx, z + dz);
              if (!surfaces(nt).some((f) => Math.abs(f - y) < 0.05)) continue;
              near = this.getAt(x + dx, z + dz, levelOn(nt, y))?.t === 'glowcap';
            }
          }
          if (near && rng() < 0.2) found.push([x, z, level]);
        }
      }
    }
    // at most four, picked at random
    for (let i = found.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [found[i], found[j]] = [found[j], found[i]];
    }
    const made = found.slice(0, 4);
    for (const [x, z, level] of made) this.setAt(x, z, level, { t: 'glowcap', v: 0 });
    return made.length;
  }

  // Rain soaks every plot open to the sky. Soil under rock stays dry until it is watered.
  rain() {
    for (const [key, o] of [...this.over]) {
      if (o.t !== 'soil' || o.wet) continue;
      const [x, z] = key.split(',').map(Number);
      if (this.coveredAt(x, z, this.gen.tile(x, z).h)) continue;
      this.set(x, z, { ...o, wet: true });
    }
    for (const [key, c] of [...this.upper]) {
      const o = c.obj;
      if (o?.t !== 'soil' || o.wet) continue;
      const [xs, zs, ls] = key.split(',');
      if (!SEAT.test(ls) || this.coveredAt(Number(xs), Number(zs), seatY(ls))) continue;
      this.put(Number(xs), Number(zs), ls, 'obj', { ...o, wet: true });
    }
  }

  toJSON() { return Object.fromEntries(this.over); }
}
