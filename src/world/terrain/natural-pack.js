// One chunk's natural land (naturalChunk: [tileKey, tile] pairs) packed small, for the chunk workers to
// keep in IndexedDB and hand to the main thread: about 8 KB a chunk instead of about 37 KB.
//
// It is exact: every tile comes back with the same fields, in the same order, with the same values
// (an own field holding undefined included), whatever fields the generator adds later. Each tile has
// a shape (its field names, and the kind of value in each); booleans, null and undefined live in the
// shape, numbers in a 32-bit stream when that holds them exactly and a 64-bit one when not, strings
// in a table, and anything else (a cave's slabs, an array) in a list cloned as it is.

const UNDEF = 0, NULL = 1, FALSE = 2, TRUE = 3, F32 = 4, F64 = 5, STRING = 6, OTHER = 7;

function codeOf(v) {
  if (v === undefined) return UNDEF;
  if (v === null) return NULL;
  if (v === false) return FALSE;
  if (v === true) return TRUE;
  if (typeof v === 'number') return Math.fround(v) === v || Number.isNaN(v) ? F32 : F64;
  if (typeof v === 'string') return STRING;
  return OTHER;
}

// entries: [[key, tile], ...] -> a packed chunk (plain object of typed arrays and small arrays)
export function packNatural(entries) {
  const n = entries.length;
  const keys = new Float64Array(n), shapeOf = new Uint16Array(n);
  const shapes = [], shapeIds = new Map(), strings = [], stringIds = new Map(), other = [];
  const f32 = [], f64 = [], str = [];
  for (let i = 0; i < n; i++) {
    const [key, tile] = entries[i];
    keys[i] = key;
    const fields = Object.keys(tile);
    const codes = fields.map((f) => codeOf(tile[f]));
    const sig = fields.join(',') + '|' + codes.join('');
    let id = shapeIds.get(sig);
    if (id === undefined) {
      id = shapes.length;
      shapes.push([fields, codes]);
      shapeIds.set(sig, id);
    }
    shapeOf[i] = id;
    for (let k = 0; k < fields.length; k++) {
      const v = tile[fields[k]];
      switch (codes[k]) {
        case F32: f32.push(v); break;
        case F64: f64.push(v); break;
        case STRING: {
          let s = stringIds.get(v);
          if (s === undefined) stringIds.set(v, (s = strings.push(v) - 1));
          str.push(s);
          break;
        }
        case OTHER: other.push(v); break;
      }
    }
  }
  return { keys, shapeOf, shapes, strings, other, f32: Float32Array.from(f32), f64: Float64Array.from(f64), str: Uint16Array.from(str) };
}

// a packed chunk -> [[key, tile], ...], each tile a fresh object
export function unpackNatural(p) {
  const out = new Array(p.keys.length);
  let a = 0, b = 0, c = 0, d = 0;
  for (let i = 0; i < p.keys.length; i++) {
    const [fields, codes] = p.shapes[p.shapeOf[i]];
    const tile = {};
    for (let k = 0; k < fields.length; k++) {
      switch (codes[k]) {
        case UNDEF: tile[fields[k]] = undefined; break;
        case NULL: tile[fields[k]] = null; break;
        case FALSE: tile[fields[k]] = false; break;
        case TRUE: tile[fields[k]] = true; break;
        case F32: tile[fields[k]] = p.f32[a++]; break;
        case F64: tile[fields[k]] = p.f64[b++]; break;
        case STRING: tile[fields[k]] = p.strings[p.str[c++]]; break;
        default: tile[fields[k]] = structuredClone(p.other[d++]); // never shared between two tiles
      }
    }
    out[i] = [p.keys[i], tile];
  }
  return out;
}

// The buffers of a packed chunk, to hand to postMessage as transferables.
export const packedBuffers = (p) => [p.keys.buffer, p.shapeOf.buffer, p.f32.buffer, p.f64.buffer, p.str.buffer];
