import { hash2 } from '../../core/noise.js';

// One name per place. A name is a root and an ending, given out by the place's square on its grid so
// that no two squares within SIDE squares of each other (either way) ever share one. Villages, castles
// and landmarks end differently, so none of them can share a name with another kind either.
const ROOTS = [
  'Alder', 'Ash', 'Birch', 'Bracken', 'Bramble', 'Briar', 'Cinder', 'Clover', 'Cold', 'Copper', 'Crow', 'Dapple',
  'Dun', 'Elm', 'Ember', 'Fallow', 'Fern', 'Gorse', 'Grey', 'Hazel', 'Heron', 'Hollow', 'Holly', 'Ivy',
  'Juniper', 'Kestrel', 'Lark', 'Linden', 'Marsh', 'Moss', 'Nettle', 'Oak', 'Owl', 'Pine', 'Quill', 'Raven',
  'Reed', 'Rook', 'Rowan', 'Sedge', 'Sloe', 'Stone', 'Thorn', 'Umber', 'Willow', 'Wren', 'Yarrow', 'Yew',
];
const ENDINGS = {
  village: ['wick', 'cote', 'ford', 'mere', 'field', 'bank', 'stead', 'by', 'ton', 'ham', 'ley', 'thorpe',
    'well', 'dale', 'combe', 'hurst', 'wood', 'brook', 'worth', 'bury', 'stow', 'den', 'holme', 'gate'],
  castle: ['keep', 'hold', 'watch', 'gard', 'fast', 'crag', 'spire', 'mont', 'helm', 'ward', 'guard', 'tor'],
  landmark: ['point', 'ness', 'strand', 'hope', 'rock', 'fell', 'shaw', 'cliff', 'reach', 'sound', 'holt', 'moor',
    'shore', 'bay', 'wold', 'scar', 'tarn', 'burn', 'gill', 'neck', 'lea', 'firth', 'skerry', 'cove'],
  dungeon: ['crypt', 'vault', 'abyss', 'delve', 'barrow', 'hollow', 'rift', 'sanctum', 'depths', 'maw', 'gate', 'tomb'],
};
const SALT = { village: 351, castle: 361, landmark: 371, dungeon: 381 };

const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const mod = (a, n) => ((a % n) + n) % n;

// The name of square (cellX, cellZ) of a `kind` grid ('village', 'castle', 'landmark' or 'dungeon').
export function placeNameFor(kind, seed, cellX, cellZ) {
  const ends = ENDINGS[kind] ?? ENDINGS.landmark, salt = SALT[kind] ?? 381;
  const side = Math.floor(Math.sqrt(ROOTS.length * ends.length)), n = side * side;
  const ox = Math.floor(hash2(1, 2, seed + salt) * side), oz = Math.floor(hash2(3, 4, seed + salt) * side);
  // a stride with no factor in common with n shuffles the names over the squares and never repeats one
  let step = 1 + Math.floor(hash2(5, 6, seed + salt) * (n - 1));
  while (gcd(step, n) !== 1) step++;
  const shift = Math.floor(hash2(7, 8, seed + salt) * n);
  const i = mod(mod(cellX + ox, side) * side + mod(cellZ + oz, side), n);
  const k = (i * step + shift) % n;
  const root = ROOTS[k % ROOTS.length], end = ends[Math.floor(k / ROOTS.length)];
  return root + (root.at(-1) === end[0] ? '-' : '') + end;
}
