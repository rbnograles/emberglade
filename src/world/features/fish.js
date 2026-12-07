import { WATER_Y } from '../generation/worldgen.js';

// Where small fish can swim: the open sea, and the deeper water of rivers and lakes (not the shallows
// where a person wades, and never the boiling sea or lava). Returns the heights a fish can swim at
// over this tile, [low, high], or null where there is no room for one.
export function fishRange(t) {
  if (!t.water || t.boiling || t.lava) return null;
  const surface = t.salt ? WATER_Y : t.h, depth = surface - t.bed;
  if (depth < (t.salt ? 1.2 : 0.9)) return null;
  return [t.bed + 0.4, surface - 0.5];
}
