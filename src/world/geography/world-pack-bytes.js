// What a build works out ahead of time for one world (scripts/world/pregen-world.mjs), packed into bytes:
// the region map (see region-map.js, ~1.4 s to work out) and the spot of the landmark in every square
// of the landmark grid (see landmarks.js; a square far from the sea is walked tile by tile for a beach).
//
// The bytes: "EGWP", a 4-byte header length, the header as JSON, then the typed grids one after the
// other, each on a 4-byte boundary. The header holds everything else and the world it was made for,
// so a pack is never used for another world or another version of the land.

const MAGIC = 'EGWP';
const TYPES = { Uint8Array, Uint16Array, Int32Array };
const align = (n) => (n + 3) & ~3;

// The grids of a pack: [field, name of its typed array]. The region map's three, then the spots.
const GRIDS = [['grid', 'Uint8Array'], ['land', 'Uint8Array'], ['border', 'Uint16Array'], ['spots', 'Int32Array']];

// regionMap: a region map. spots: Int32Array of landmark spots (see Worldgen.landmarkFor).
// world: { version, seed, kind }. -> Uint8Array
export function packWorld({ regionMap, spots }, world) {
  const source = { ...regionMap, spots };
  const header = new TextEncoder().encode(JSON.stringify({
    ...world, regions: regionMap.regions, start: regionMap.start, second: regionMap.second,
    grids: GRIDS.map(([name, type]) => [name, type, source[name].length]),
  }));
  let size = align(8 + header.length);
  for (const [name] of GRIDS) size = align(size + source[name].byteLength);
  const out = new Uint8Array(size);
  for (let i = 0; i < 4; i++) out[i] = MAGIC.charCodeAt(i);
  new DataView(out.buffer).setUint32(4, header.length, true);
  out.set(header, 8);
  let at = align(8 + header.length);
  for (const [name] of GRIDS) {
    const g = source[name];
    out.set(new Uint8Array(g.buffer, g.byteOffset, g.byteLength), at);
    at = align(at + g.byteLength);
  }
  return out;
}

// bytes: what packWorld made. world: { version, seed, kind } it must have been made for.
// -> { regionMap, spots }, or null when the bytes are not a pack of that world.
export function unpackWorld(bytes, world) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (data.length < 8 || String.fromCharCode(...data.subarray(0, 4)) !== MAGIC) return null;
  const length = new DataView(data.buffer, data.byteOffset).getUint32(4, true);
  let header;
  try {
    header = JSON.parse(new TextDecoder().decode(data.subarray(8, 8 + length)));
  } catch {
    return null;
  }
  if (header.version !== world.version || header.seed !== world.seed || header.kind !== world.kind) return null;
  const grids = {};
  let at = align(8 + length);
  for (const [name, type, n] of header.grids ?? []) {
    const Type = TYPES[type];
    if (!Type) return null;
    const long = n * Type.BYTES_PER_ELEMENT;
    if (at + long > data.length) return null;
    // a copy, so the grid has aligned memory of its own (Uint8Array's slice: a Node Buffer's is a view)
    grids[name] = new Type(Uint8Array.prototype.slice.call(data, at, at + long).buffer);
    at = align(at + long);
  }
  if (!grids.grid || !grids.land || !grids.border || !grids.spots) return null;
  return {
    regionMap: { grid: grids.grid, land: grids.land, border: grids.border, regions: header.regions, start: header.start, second: header.second },
    spots: grids.spots,
  };
}
