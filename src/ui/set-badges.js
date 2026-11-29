import { SETS, SET_LIST } from '../game/sets.js';

// Pixel badges for the armor sets, drawn in code like the rest of the game's art: a 16 by 16 plaque
// holding a 10 by 10 emblem. In an emblem '#' is the set's colour, '+' its light tone and '-' its shadow.
export const EMBLEMS = Object.freeze({
  feather: [
    '.......###', '......####', '.....##+##', '....##+###', '...##+###-', '..##+###-.', '.##+##-...', '.#+##-....', '##+#......', '#+........'],
  arrow: [
    '..####....', '..####....', '..#+##....', '..####....', '..#####...', '..#######.', '..########', '..########', '..--------', '..........'],
  snowflake: [
    '....##....', '.#..##..#.', '..#.##.#..', '...#++#...', '##########', '##########', '...#--#...', '..#.##.#..', '.#..##..#.', '....##....'],
  sun: [
    '....##....', '.#.#..#.#.', '..######..', '#.#++###.#', '##+#####-#', '#.#######-', '..######..', '.#.#--#.#.', '....##....', '..........'],
  hammer: [
    '.########.', '.#++#####-', '.########-', '....##....', '....##....', '....##....', '....##....', '....#-....', '....#-....', '....--....'],
  shield: [
    '##########', '#++######-', '#+#######-', '#########-', '.#######-.', '.#######-.', '..#####-..', '...###-...', '....#-....', '.....-....'],
  moon: [
    '...####...', '..###+....', '.###+.....', '.###......', '.###......', '.###......', '.####-....', '..#####...', '...######.', '.....----.'],
  crown: [
    '..........', '#...##...#', '##..##..##', '###.##.###', '##########', '#+########', '##########', '.#######-.', '..........', '..........'],
  gem: [
    '..######..', '.#++####-.', '##++######', '##########', '.########-', '..######-.', '...####-..', '....##-...', '.....-....', '..........'],
  star: [
    '....##....', '....##....', '...#++#...', '.###++###.', '##########', '.#######-.', '...#--#...', '....##....', '....#-....', '..........'],
});

const mix = (a, b, k) => {
  const ch = (shift) => Math.round(((a >> shift) & 255) * (1 - k) + ((b >> shift) & 255) * k) << shift;
  return ch(16) | ch(8) | ch(0);
};

// The badge's 256 pixels, row by row, as 0xRRGGBB numbers or null where it is clear.
export function badgePixels(setId) {
  const set = SETS[setId], rows = set && EMBLEMS[set.emblem];
  if (!rows) return null;
  const main = set.colour, light = mix(main, 0xffffff, 0.45), dark = mix(main, 0x000000, 0.4);
  const plaque = mix(main, 0x1a1411, 0.82), edge = mix(main, 0x1a1411, 0.35);
  const px = new Array(256).fill(null);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const corner = (x === 0 || x === 15) && (y === 0 || y === 15);
      if (corner) continue;
      px[y * 16 + x] = x === 0 || x === 15 || y === 0 || y === 15 ? edge : plaque;
    }
  }
  rows.forEach((row, y) => {
    [...row].forEach((c, x) => {
      const colour = c === '#' ? main : c === '+' ? light : c === '-' ? dark : null;
      if (colour !== null) px[(y + 3) * 16 + x + 3] = colour;
    });
  });
  return px;
}

const cache = new Map();

// The badge as a picture an <img> can show (a data URL), made once per set.
export function badgeURL(setId) {
  if (cache.has(setId)) return cache.get(setId);
  const px = badgePixels(setId);
  if (!px || typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 16;
  const ctx = canvas.getContext('2d');
  px.forEach((c, i) => {
    if (c === null) return;
    ctx.fillStyle = '#' + c.toString(16).padStart(6, '0');
    ctx.fillRect(i % 16, Math.floor(i / 16), 1, 1);
  });
  const url = canvas.toDataURL('image/png');
  cache.set(setId, url);
  return url;
}

export const allBadgeIds = () => SET_LIST.map((set) => set.id);
