import { hash2 } from '../../core/noise.js';

const mix = (color, accent, fraction, light) => {
  const channel = (shift) => {
    const base = (color >> shift) & 255, trim = (accent >> shift) & 255;
    return Math.min(255, Math.round((base + (trim - base) * fraction) * light));
  };
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
};

const FINISHES = {
  legendary: { light: 0xffd99f, strength: 0.36 },
  mythical: { light: 0xcfedff, strength: 0.54 },
  abomination: { light: 0xff7654, strength: 0.66 },
  absolute: { light: 0xffc26b, strength: 0.72 },
  divine: { light: 0xffedb0, strength: 0.35 },
  secret: { light: 0xbd94ff, strength: 0.43 },
};
const FACE_LIGHT = [1.035, 0.99, 1.09, 0.85, 1.015, 1.015];

/**
 * How: Shade exposed voxel faces and lay tier-specific markings over the sculpted palette.
 * Why: The same coat needs to read close up and across a battlefield.
 * Benefits: Animated rigs, static sculptures and batches can share the detail with no added faces.
 * @param {{tier?: string, tint?: number}} [spec] Creature's tier and main color.
 * @returns {(color: number, x: number, y: number, z: number, face: number) => number} Face color in sRGB.
 */
export function creatureSurface({ tier, tint } = {}) {
  const finish = FINISHES[tier];
  const accent = finish ? mix(tint ?? finish.light, finish.light, 0.7, 1) : 0;
  return (color, x, y, z, face) => {
    const red = (color >> 16) & 255, green = (color >> 8) & 255, blue = color & 255;
    const bright = Math.max(red, green, blue), dark = Math.min(red, green, blue);
    // Keep eyes, fire, teeth and other high-contrast painted features crisp.
    if (bright >= 208 && (bright - dark > 140 || dark >= 224)) return color;

    const flank = z < 0 ? -1 - z : z;
    const grain = hash2(Math.floor(x / 2) + Math.floor(y / 2) * 11, Math.floor(flank / 2), 1927);
    const light = FACE_LIGHT[face] + (grain - 0.5) * 0.13;
    if (!finish || face === 3) return mix(color, 0, 0, light);

    // Project onto each face and mirror the flanks. Stagger successive rows across the coat.
    const u = face < 2 ? flank : x, v = face === 2 ? flank : y;
    const row = Math.floor(v / 6), a = (u + ((row & 1) * 4)) & 7, b = ((v % 6) + 6) % 6;
    const inset = Math.abs(a - 3);
    let mark = 0, shade = 1;
    if (tier === 'legendary') {
      // Overlapping scales with a lit lower rim and a shadow below it.
      if (b === 3 + (inset >> 1)) mark = 0.68;
      if (b === 4 + (inset >> 1)) shade = 0.82;
    } else if (tier === 'mythical' || tier === 'divine') {
      const diamond = inset + Math.abs(b - 2);
      if (diamond === 2) mark = 0.58;
      if (diamond === 0) mark = 1;
      if (diamond === 3) shade = 0.86;
    } else if (tier === 'abomination' || tier === 'secret') {
      // Breaks in the hide fork across the seam.
      if (a === b || (b >= 3 && a === 7 - b)) mark = b === 3 ? 1 : 0.7;
      if (a === b + 1) shade = 0.67;
    } else {
      // Riveted plates and broken inlays.
      if (b === 0 || (a === 0 && b < 4)) shade = 0.72;
      if (b === 1 && a > 0 && a < 6) mark = 0.58;
      if (b === 3 && (a === 1 || a === 5)) mark = 1;
    }
    return mix(color, accent, mark * finish.strength, light * shade);
  };
}
