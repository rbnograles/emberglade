import { Vox } from '../engine/voxel.js';

// Bows, the crossbow and arrows. A bow stands in the x-y plane with its back toward +x, the way it
// shoots, and the string down the -x side, so the hand can turn it to face where it is aimed. The
// crossbow points along +x with its bow across z. The palette is small and shared: two woods, horn
// at the tips, a pale string, and iron and silver for the crossbow.
const WOOD = 0xa8743c, WOOD_DARK = 0x8a5a2c, WOOD_LIGHT = 0xd9a066;
const YEW = 0x6b3f22, SAPWOOD = 0xe0b072; // a longbow is heartwood on the back, pale sapwood on the belly
const HORN = 0xf3e6cc, STRING = 0xf2efe6, SERVING = 0xc9b48a;
const LEATHER = 0x8a5a34, WRAP = 0x5c3a20;
const IRON = 0xb8c0c8, SILVER = 0xdfe6ee, DARK_METAL = 0x3a3f46;

// The stave, by how far it stands toward +x at each distance from the grip; the last is the tip.
// The string runs straight between the tips, with a darker serving where the arrow is nocked.
function stave(v, bend, colour) {
  const half = bend.length - 1, tip = bend[half];
  for (let y = 0; y <= half * 2; y++) {
    const dy = Math.abs(y - half);
    v.set(bend[dy], y, 0, dy === half ? HORN : colour(dy));
  }
  for (let y = 1; y < half * 2; y++) v.set(tip, y, 0, Math.abs(y - half) <= 1 ? SERVING : STRING);
  return half;
}

// A short bow of plain wood, its grip bound in dark leather. Seventeen voxels tip to tip.
function huntingBow() {
  const v = new Vox();
  const half = stave(v, [3, 3, 3, 2, 2, 1, 0, -1, -2], (dy) => (dy >= 6 ? WOOD_DARK : dy >= 3 ? WOOD : WOOD_LIGHT));
  v.box(3, half - 1, 0, 4, half + 1, 0, WRAP).set(4, half + 2, 0, LEATHER); // the grip, and a rest for the arrow
  return v.build(0.1);
}

// A tall, slim bow of yew, dark heartwood on the back and pale sapwood on the belly, with a leather
// grip. Twenty-three voxels tip to tip: it stands taller than its archer's shoulder.
function longbow() {
  const v = new Vox();
  const bend = [2, 2, 2, 1, 1, 1, 1, 0, 0, -1, -2, -3];
  const half = stave(v, bend, () => YEW);
  for (let y = 0; y <= half * 2; y++) {
    const dy = Math.abs(y - half);
    if (dy <= 9) v.set(bend[dy] - 1, y, 0, SAPWOOD);
  }
  v.box(2, half - 1, 0, 3, half + 1, 0, LEATHER).set(3, half - 1, 0, WRAP).set(3, half + 1, 0, WRAP);
  return v.build(0.1);
}

// A wooden stock with a shoulder at the back and a grip and trigger underneath; at the front an iron
// bow across it, held in a silver stirrup, its string drawn back to the latch. A bolt lies ready on
// the rail.
function crossbow() {
  const v = new Vox();
  v.box(-6, 3, 0, 5, 3, 0, WOOD_DARK).box(-6, 4, 0, 5, 4, 0, WOOD); // the stock, lit along its top
  v.box(-8, 2, 0, -6, 4, 0, WOOD_DARK).set(-8, 1, 0, WOOD_DARK); // the shoulder
  v.box(-3, 0, 0, -3, 2, 0, WOOD_DARK).set(-1, 2, 0, DARK_METAL); // grip and trigger
  const prod = [5, 5, 5, 4, 4, 3, 2]; // by distance across, out to the tips
  for (let z = -6; z <= 6; z++) v.set(prod[Math.abs(z)], 5, z, Math.abs(z) <= 1 ? SILVER : Math.abs(z) === 6 ? HORN : IRON);
  const drawn = [null, -1, 0, 0, 1, 1]; // the string, from beside the latch out toward each tip
  for (let z = 1; z <= 5; z++) for (const s of [-1, 1]) v.set(drawn[z], 5, z * s, STRING);
  v.box(0, 5, 0, 4, 5, 0, WOOD_LIGHT).set(-1, 5, 0, DARK_METAL); // the rail and the latch
  v.box(6, 3, 0, 7, 5, 0, SILVER); // the stirrup at the front
  v.box(-1, 6, 0, 5, 6, 0, WOOD_LIGHT).box(6, 6, 0, 7, 6, 0, SILVER).set(8, 6, 0, 0xffffff); // a bolt, ready
  return v.build(0.1);
}

// The siege arbalest: a crossbow built for giants. A longer stock, a broad bow of dark steel in an iron
// stirrup, a winch at the shoulder to crank it back, and a heavy bolt on the rail.
function arbalest() {
  const v = new Vox();
  v.box(-9, 3, 0, 6, 3, 0, WOOD_DARK).box(-9, 4, 0, 6, 4, 0, WOOD);
  v.box(-11, 1, 0, -9, 4, 0, WOOD_DARK).box(-12, 3, -1, -12, 3, 1, DARK_METAL).set(-12, 4, 0, IRON); // shoulder and winch
  v.box(-4, 0, 0, -4, 2, 0, WOOD_DARK).set(-2, 2, 0, DARK_METAL);
  const prod = [6, 6, 6, 6, 5, 5, 4, 3, 2];
  for (let z = -8; z <= 8; z++) v.set(prod[Math.abs(z)], 5, z, Math.abs(z) <= 1 ? IRON : Math.abs(z) === 8 ? HORN : DARK_METAL);
  const drawn = [null, -2, -1, -1, 0, 0, 1, 1];
  for (let z = 1; z <= 7; z++) for (const s of [-1, 1]) v.set(drawn[z], 5, z * s, STRING);
  v.box(-1, 5, 0, 5, 5, 0, WOOD_LIGHT).set(-2, 5, 0, DARK_METAL);
  v.box(7, 2, 0, 8, 5, 0, IRON);
  v.box(-2, 6, 0, 6, 6, 0, WOOD_LIGHT).box(7, 6, 0, 8, 6, 0, IRON).set(9, 6, 0, 0xffffff);
  return v.build(0.1);
}

// The crossbows: held and shot their own way, with no string to draw.
const CROSSBOWS = new Set(['crossbow', 'arbalest', 'dreadvault_crossbow']);
export const isCrossbow = (id) => CROSSBOWS.has(id);

// What each kind of arrow looks like: its head and the bright tip of it, its fletching, and the band
// painted round the shaft between the feathers.
export const ARROW_LOOKS = {
  arrow: { head: 0x9aa0a8, tip: 0xd8dde3, fletch: 0xfff6e3, band: 0xd8443c },
  fire_arrow: { head: 0xff8a3a, tip: 0xffd05a, fletch: 0xff6a2a, band: 0x5a1f14, glow: 0xffd05a },
  frost_arrow: { head: 0x90d7e8, tip: 0xeafcff, fletch: 0xbfe6f5, band: 0x3f8fd0 },
  venom_arrow: { head: 0x8be06a, tip: 0xd8ffb0, fletch: 0x6aa84f, band: 0x8a4fc0 },
};
const SHAFT = 0xc89a5e, NOCK = 0x3a2a20;

// One arrow, standing on its nock with the head up, at horizontal offset `x` and height `y0`.
function addArrow(v, look, x = 0, y0 = 0) {
  v.box(x, y0, 0, x, y0 + 12, 0, SHAFT).set(x, y0, 0, NOCK);
  for (const s of [-1, 1]) {
    v.box(x + s, y0 + 1, 0, x + s, y0 + 4, 0, look.fletch).set(x + s, y0 + 3, 0, look.band);
    v.box(x + 2 * s, y0 + 2, 0, x + 2 * s, y0 + 3, 0, look.fletch); // the vane flares out
  }
  if (look.glow) v.set(x, y0 + 12, 0, look.glow); // a fire arrow smoulders behind its head
  v.box(x - 1, y0 + 13, 0, x + 1, y0 + 13, 0, look.head).set(x, y0 + 14, 0, look.head).set(x, y0 + 15, 0, look.tip);
  return v;
}

// A single arrow, for one in flight or stuck where it fell. size: voxel size in tiles.
export const singleArrow = (id, size = 0.05) => addArrow(new Vox(), ARROW_LOOKS[id] ?? ARROW_LOOKS.arrow).build(size, { jitter: 0.02 });

export function addBowModels(m) {
  m.later('hunting_bow', () => huntingBow());
  m.later('longbow', () => longbow());
  m.later('crossbow', () => crossbow());
  m.later('arbalest', () => arbalest());
  // arrows in the pack are a small bundle of three, so the icon reads at a glance
  for (const [id, look] of Object.entries(ARROW_LOOKS)) {
    m.later(id, () => addArrow(addArrow(addArrow(new Vox(), look, -4, 0), look, 4, 0), look, 0, 2).build(0.1));
  }
}
