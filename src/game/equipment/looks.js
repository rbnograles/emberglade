import { classOf } from '../progression/classes.js';
import { OUTFITS, STARTER_CUTS } from './outfits.js';

// Everything the character creator offers, and the look a character has until told otherwise.
// Colours are 0xRRGGBB numbers; the rest are ids from the lists below.
export const DEFAULT_LOOK = {
  skin: 0xf2c7a0, hair: 0x2b2b33, shirt: 0x4d6a2d, pants: 0x5a4634, style: 'windswept',
  eyes: 0x3f8f5a, brows: 'soft', beard: 'none', mark: 'none', build: 'average', height: 'average',
  boots: 0x4a3828, accessory: 'cape', accent: 0x637c34, cut: 'trail', outfit: null,
  eyeShape: 'bright', nose: 'button', mouth: 'neutral', sleeves: 'wraps', kit: 'traveller',
};

export const LOOK_COLOURS = {
  skin: [0xffe8d6, 0xf9dcc4, 0xf2c7a0, 0xe6b088, 0xd9a47a, 0xb9794f, 0x8a5a3c, 0x5c3a26, 0x3e2619, 0x2b190f],
  hair: [0x2b2b33, 0x17223b, 0x4a2f1e, 0x6b3f24, 0xa8743c, 0xc77d66, 0xe9c545, 0xd9432f, 0xf2efe6, 0x9aa0a8, 0x4f7ad0, 0x278b8b, 0xe274a2, 0x4fa58c, 0xa78bdb, 0x8a5fd0],
  eyes: [0x2b2b33, 0x5a3a22, 0x8b6f3d, 0x3d7fbd, 0xb9e8f5, 0x3f8f5a, 0x7a8894, 0xc98a2b, 0xe1b83b, 0xcf6688, 0x7357b8, 0x8a5fd0],
  shirt: [0x4d6a2d, 0x4fa56a, 0x88a96b, 0x3d7fbd, 0x78aee8, 0xd9534f, 0xc96f88, 0xf2c94c, 0x9a6fd6, 0x6d4778, 0xf2efe6, 0xc9a96e, 0x2b2b33, 0x353941, 0xe8833a, 0x3f8f8a, 0x8a5a3c],
  pants: [0x5a4634, 0x2f4a6b, 0x263a59, 0x3f3f46, 0x353941, 0x6b7078, 0x7a5233, 0x59633b, 0x2f6a4a, 0x6b2f3a, 0x8f4935, 0x57364f, 0xd9cdb0],
  boots: [0x4a3828, 0x2b2b33, 0x7a5233, 0xb58b5d, 0x405942, 0x263a59, 0x57364f, 0x8f8f96, 0x9a3b2f, 0xe6d7b8],
  accent: [0x637c34, 0xd9534f, 0xf2c94c, 0xe1b83b, 0x3d7fbd, 0x78aee8, 0x4fa56a, 0x72c7a6, 0x9a6fd6, 0xa78bdb, 0xd8789b, 0xf2efe6, 0x2b2b33, 0x353941, 0xe8833a],
};

export const COLOUR_NAMES = {
  [0x4d6a2d]: 'Moss', [0x637c34]: 'Leaf',
  [0xffe8d6]: 'Porcelain', [0xf9dcc4]: 'Light peach', [0xf2c7a0]: 'Warm peach', [0xe6b088]: 'Golden tan', [0xd9a47a]: 'Warm tan', [0xb9794f]: 'Sienna', [0x8a5a3c]: 'Umber', [0x5c3a26]: 'Deep brown', [0x3e2619]: 'Espresso', [0x2b190f]: 'Deep umber',
  [0x2b2b33]: 'Ink', [0x17223b]: 'Midnight', [0x4a2f1e]: 'Dark brown', [0x6b3f24]: 'Chestnut', [0xa8743c]: 'Caramel', [0xc77d66]: 'Rose gold', [0xe9c545]: 'Golden blond', [0xd9432f]: 'Red', [0xf2efe6]: 'Ivory', [0x9aa0a8]: 'Silver', [0x4f7ad0]: 'Blue', [0x278b8b]: 'Teal', [0xe274a2]: 'Pink', [0x4fa58c]: 'Sea green', [0xa78bdb]: 'Lavender', [0x8a5fd0]: 'Purple',
  [0x5a3a22]: 'Brown', [0x8b6f3d]: 'Hazel', [0x3d7fbd]: 'Ocean blue', [0xb9e8f5]: 'Ice', [0x3f8f5a]: 'Green', [0x7a8894]: 'Grey', [0xc98a2b]: 'Amber', [0xe1b83b]: 'Gold', [0xcf6688]: 'Rose', [0x7357b8]: 'Violet',
  [0x4fa56a]: 'Fern', [0x88a96b]: 'Sage', [0x78aee8]: 'Sky', [0xd9534f]: 'Crimson', [0xc96f88]: 'Dusty rose', [0xf2c94c]: 'Sun yellow', [0x9a6fd6]: 'Amethyst', [0x6d4778]: 'Plum', [0xc9a96e]: 'Sand', [0x353941]: 'Charcoal', [0xe8833a]: 'Orange', [0x3f8f8a]: 'Deep teal',
  [0x5a4634]: 'Earth brown', [0x2f4a6b]: 'Slate blue', [0x263a59]: 'Navy', [0x3f3f46]: 'Graphite', [0x6b7078]: 'Stone grey', [0x7a5233]: 'Leather brown', [0x59633b]: 'Olive', [0x2f6a4a]: 'Forest green', [0x6b2f3a]: 'Burgundy', [0x8f4935]: 'Rust', [0x57364f]: 'Dark plum', [0xd9cdb0]: 'Cream',
  [0x4a3828]: 'Dark leather', [0xb58b5d]: 'Tan', [0x405942]: 'Forest', [0x8f8f96]: 'Steel grey', [0x9a3b2f]: 'Brick red', [0xe6d7b8]: 'Parchment',
  [0x72c7a6]: 'Mint', [0xd8789b]: 'Soft rose',
};

// [id, label] in the order they are offered
export const LOOK_CHOICES = {
  style: [['windswept', 'Windswept'], ['short', 'Short'], ['pixie', 'Pixie'], ['sideswept', 'Side-swept'], ['curls', 'Curls'], ['afro', 'Afro'], ['hime', 'Straight cut'], ['topknot', 'Topknot'], ['long', 'Long'], ['bob', 'Bob'], ['waves', 'Waves'], ['ponytail', 'Ponytail'], ['bun', 'Bun'], ['braids', 'Braids'], ['twinbraids', 'Twin braids'], ['locs', 'Locs'], ['undercut', 'Undercut'], ['tuft', 'Tuft'], ['spiky', 'Spiky'], ['mohawk', 'Mohawk'], ['bald', 'Bald']],
  brows: [['none', 'None'], ['soft', 'Soft'], ['bold', 'Bold'], ['arched', 'Arched'], ['stern', 'Stern']],
  eyeShape: [['bright', 'Bright'], ['soft', 'Soft'], ['wide', 'Wide'], ['narrow', 'Narrow'], ['sharp', 'Sharp'], ['sleepy', 'Sleepy'], ['closed', 'Smiling shut']],
  nose: [['button', 'Button'], ['broad', 'Broad'], ['pointed', 'Pointed'], ['none', 'Flat']],
  mouth: [['neutral', 'Neutral'], ['smile', 'Smile'], ['grin', 'Grin'], ['pout', 'Pout'], ['frown', 'Frown']],
  sleeves: [['wraps', 'Wraps and gloves'], ['bare', 'Bare arms'], ['long', 'Long sleeves'], ['gloves', 'Sleeves and gloves'], ['bracers', 'Bracers']],
  kit: [['traveller', 'Bedroll and lantern'], ['bedroll', 'Bedroll'], ['lantern', 'Lantern'], ['none', 'None']],
  beard: [['none', 'None'], ['stubble', 'Stubble'], ['moustache', 'Moustache'], ['goatee', 'Goatee'], ['full', 'Full beard']],
  mark: [['none', 'None'], ['freckles', 'Freckles'], ['blush', 'Rosy cheeks'], ['scar', 'Scar'], ['vitiligo', 'Vitiligo'], ['beauty', 'Beauty mark'], ['undereye', 'Under-eye detail'], ['paint', 'Face paint']],
  build: [['slim', 'Slim'], ['average', 'Average'], ['stocky', 'Stocky'], ['broad', 'Broad'], ['soft', 'Soft']],
  height: [['short', 'Short'], ['average', 'Average'], ['tall', 'Tall']],
  accessory: [['none', 'None'], ['scarf', 'Scarf'], ['cape', 'Cape'], ['headband', 'Headband'], ['glasses', 'Glasses'], ['hat', 'Hat']],
  cut: STARTER_CUTS,
};

export const LOOK_LABELS = {
  skin: 'Skin', hair: 'Hair colour', eyes: 'Eye colour', eyeShape: 'Eye shape', nose: 'Nose', mouth: 'Mouth', sleeves: 'Sleeves', kit: 'Travel kit', shirt: 'Shirt', pants: 'Trousers', boots: 'Boots', accent: 'Accessory colour',
  style: 'Hair style', brows: 'Brows', beard: 'Facial hair', mark: 'Face detail', build: 'Build', height: 'Height', accessory: 'Accessory', cut: 'Starter clothes', outfit: 'Crafted wardrobe',
};

// How the creator groups them.
export const LOOK_TABS = [
  ['Body', ['skin', 'build', 'height']],
  ['Hair', ['style', 'hair', 'beard']],
  ['Face', ['eyeShape', 'eyes', 'brows', 'nose', 'mouth', 'mark']],
  ['Outfit', ['cut', 'sleeves', 'kit', 'shirt', 'pants', 'boots', 'accessory', 'accent', 'outfit']],
];

// A whole, valid look from whatever was stored: unknown ids and missing parts fall back to the default.
export function normalizeLook(raw = {}) {
  const look = {};
  for (const [key, fallback] of Object.entries(DEFAULT_LOOK)) {
    const v = raw?.[key];
    if (key === 'outfit') look[key] = typeof v === 'string' && OUTFITS[v] ? v : null;
    else if (key in LOOK_CHOICES) look[key] = LOOK_CHOICES[key].some(([id]) => id === v) ? v : fallback;
    else look[key] = Number.isInteger(v) && v >= 0 && v <= 0xffffff ? v : fallback;
  }
  return look;
}

// A look picked at random from everything on offer. rand: () => [0, 1)
export function randomLook(rand = Math.random) {
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const look = {};
  for (const key of Object.keys(DEFAULT_LOOK)) {
    if (key === 'outfit') look[key] = null;
    else look[key] = key in LOOK_CHOICES ? pick(LOOK_CHOICES[key])[0] : pick(LOOK_COLOURS[key]);
  }
  // most people have no beard, mark or accessory; keep those the exception
  if (rand() < 0.6) look.beard = 'none';
  if (rand() < 0.6) look.mark = 'none';
  if (rand() < 0.4) look.accessory = 'none';
  return look;
}

const NAMES = ['Ash', 'Briar', 'Cinder', 'Dara', 'Elm', 'Fen', 'Garnet', 'Hollis', 'Ivo', 'Juno', 'Kestrel', 'Linden', 'Maren', 'Nettle', 'Orin', 'Piper', 'Quill', 'Rowan', 'Sorrel', 'Tamsin', 'Umber', 'Vesper', 'Wren', 'Yarrow'];
export const randomName = (rand = Math.random) => NAMES[Math.floor(rand() * NAMES.length)];

// A name fit to show and store: trimmed, single spaces, at most 16 characters.
export function cleanName(raw, fallback = 'Wanderer') {
  const name = String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 16).trim();
  return name || fallback;
}

// A whole, valid character ({ name, cls, look }) from whatever was stored, or null when there is none.
export function normalizeCharacter(raw) {
  if (!raw || typeof raw !== 'object') return null;
  return { name: cleanName(raw.name), cls: classOf(raw.cls) ? raw.cls : null, look: normalizeLook(raw.look) };
}
