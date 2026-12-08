// The mythical creatures of Emberglade, three to each kind of country, and what the journal says of
// every creature in the game. They are rare, one abroad at a time, and each keeps to its own biome
// by day and by night. A row is:
//   [id, name, biome, hp, speed, damage, size, weak, resist, tint, flags, loot, strength, lore]
// size: how big it is drawn, against the sculpture as made. They are sized against each other and against
// the player (1.7 tiles tall): a kitsune is a fox, a jotun is five people high, the leviathan is twenty tiles long.
// weak / resist: the weapon enhancement (see enhance.js) that hurts it half as much again, and the
// one it shrugs half of. flags: 'sea' lives in deep salt water and hunts swimmers, 'ranged' keeps
// its distance and spits. loot: [item, min, max, chance] as in enhance.js.
import { REGIONAL_ROWS } from './regional-rows.js';

const ROWS = [
  // ---- Green Meadow ----
  ['griffin', 'Griffin', 'meadow', 46, 3.1, 3, 1.6, 'venom', 'swift', 0xd9a441, '', [['feather', 4, 6], ['coin', 6, 10], ['hide', 1, 2]],
    'Fast, and it never tires of the chase', 'Half eagle, half lion. It nests on the open grass and takes whatever crosses its shadow.'],
  ['manticore', 'Manticore', 'meadow', 52, 2.4, 3.5, 1.55, 'frost', 'venom', 0xb5452c, 'ranged', [['venom_sac', 2, 3], ['hide', 2, 2], ['coin', 6, 10]],
    'Throws the barbs of its tail from a distance', 'A red lion with a scorpion\'s tail and a man\'s patience. Do not let it choose the range.'],
  ['cockatrice', 'Cockatrice', 'meadow', 34, 2.8, 2.5, 0.7, 'heavy', 'venom', 0x6fae4a, '', [['feather', 3, 5], ['egg', 1, 2], ['venom_sac', 1, 1, 0.6]],
    'Quick, and its beak carries venom', 'A cockerel hatched wrong, with a serpent for a tail. Small for a legend, and bad-tempered about it.'],
  // ---- Autumn Woods ----
  ['wendigo', 'Wendigo', 'autumn', 58, 2.9, 3.5, 1.05, 'ember', 'frost', 0xc9c2b0, '', [['bone', 3, 5], ['hide', 1, 2], ['coin', 8, 12]],
    'Long reach and a hunger that does not stop', 'A starved giant under a stag\'s skull. It walks the fallen leaves without a sound.'],
  ['leshy', 'Leshy', 'autumn', 70, 1.6, 4, 1.3, 'ember', 'venom', 0x6b8a3a, '', [['wood', 6, 10], ['seeds', 3, 5], ['coin', 8, 12]],
    'Very tough: it is mostly oak', 'The old keeper of the woods, grown from bark and moss. Slow to anger and slower to fall.'],
  ['barghest', 'Barghest', 'autumn', 44, 3.4, 3, 1.15, 'gloom', 'ember', 0x2a2630, '', [['hide', 2, 3], ['gloom_shard', 2, 3], ['coin', 6, 10]],
    'The fastest thing in the woods', 'A black hound as big as a pony, with coals for eyes. Those who hear it never hear it twice.'],
  // ---- Blossom Grove ----
  ['kitsune', 'Kitsune', 'blossom', 40, 3.3, 2.5, 0.9, 'heavy', 'gloom', 0xf2a44a, 'ranged', [['hide', 1, 2], ['crystal', 1, 2], ['coin', 8, 12]],
    'Keeps away and throws fox-fire', 'A fox of nine tails and many more years. It would rather trick you than bite you.'],
  ['peryton', 'Peryton', 'blossom', 48, 3, 3, 1.2, 'venom', 'swift', 0x7fb8a8, '', [['feather', 3, 5], ['hide', 2, 2], ['coin', 6, 10]],
    'Charges antlers-first, and hits hard', 'A stag with the wings of a great bird. It casts the shadow of a man, and nobody knows why.'],
  ['bloomwyrm', 'Bloom wyrm', 'blossom', 56, 2.2, 3.5, 1.15, 'ember', 'venom', 0xe274a2, 'ranged', [['silk_thread', 2, 4], ['venom_sac', 2, 3], ['coin', 8, 12]],
    'Spits pollen that stings like nettles', 'A small dragon that sleeps among the petals and has taken their colour.'],
  // ---- Pine Forest ----
  ['troll', 'Troll', 'pine', 80, 1.5, 4.5, 1.55, 'ember', 'heavy', 0x5f7a5a, '', [['stone', 4, 8], ['bone', 2, 4], ['coin', 10, 14]],
    'Enormous health and a crushing blow', 'It lives under the roots of the oldest pines and counts every traveller as rent.'],
  ['direbear', 'Dire bear', 'pine', 72, 2.3, 4, 1.55, 'venom', 'frost', 0x5a3d2a, '', [['hide', 3, 4], ['raw_meat', 3, 5], ['coin', 8, 12]],
    'Strong, and faster than it looks', 'A bear from before the keepers, twice the size of any other. The forest goes quiet when it wakes.'],
  ['werewolf', 'Werewolf', 'pine', 50, 3.3, 3.5, 1.25, 'ember', 'gloom', 0x6f6a72, '', [['hide', 2, 3], ['bone', 2, 3], ['coin', 8, 12]],
    'Fast, relentless, and it hits often', 'Once a woodcutter, they say. Now it only remembers the paths.'],
  // ---- Sandy Flats ----
  ['sandworm', 'Sand wyrm', 'sand', 85, 1.9, 4.5, 3.2, 'frost', 'heavy', 0xd9b46a, '', [['copper_ore', 4, 6], ['crystal', 1, 2], ['coin', 10, 14]],
    'The toughest thing on dry land', 'A worm as long as a village street. The sand shivers before it rises.'],
  ['sphinx', 'Sphinx', 'sand', 60, 2.5, 3.5, 1.65, 'gloom', 'ember', 0xe0c070, '', [['coin', 14, 20], ['crystal', 1, 2]],
    'Clever: it is hard to shake off', 'A lion with wings and a calm human face. It has stopped asking riddles.'],
  ['dunescorpion', 'Dune scorpion', 'sand', 54, 2.6, 3.5, 1.3, 'heavy', 'venom', 0x8a5a34, '', [['venom_sac', 2, 4], ['coin', 6, 10]],
    'Claws in front and a venomous sting behind', 'Armoured, patient and the colour of the dunes it waits in.'],
  // ---- Mountains ----
  ['cyclops', 'Cyclops', 'mountain', 85, 1.6, 5, 1.9, 'keen', 'heavy', 0xc9a184, '', [['stone', 5, 8], ['iron_ore', 2, 4], ['coin', 10, 14]],
    'One blow from it is a very bad day', 'A one-eyed giant who herds the rams of the high pastures and guards them jealously.'],
  ['roc', 'Roc', 'mountain', 62, 3.2, 3.5, 2.4, 'frost', 'swift', 0x8a6a4a, '', [['feather', 6, 9], ['egg', 1, 2], ['coin', 8, 12]],
    'Very fast for its size', 'A bird big enough to carry off a boar. The mountain wind is mostly its wings.'],
  ['wyvern', 'Wyvern', 'mountain', 66, 2.7, 4, 2.1, 'frost', 'ember', 0x5a7a6a, 'ranged', [['hide', 2, 3], ['crystal', 1, 2], ['coin', 10, 14]],
    'Spits from the ledges and bites up close', 'The lesser cousin of the dragons: two legs, two wings and no manners.'],
  // ---- Snowy Peaks ----
  ['yeti', 'Yeti', 'snow', 78, 2.2, 4.5, 1.55, 'ember', 'frost', 0xf2f6fa, '', [['hide', 3, 4], ['fleece', 2, 4], ['coin', 8, 12]],
    'Huge, and the cold only helps it', 'A white giant of the snowfields. Its footprints are found far more often than it is.'],
  ['jotun', 'Jotun', 'snow', 95, 1.4, 5, 2.25, 'ember', 'frost', 0x8fc7e0, '', [['rimeglass', 3, 5], ['iron_ore', 2, 4], ['coin', 12, 16]],
    'The most health of anything that walks', 'A frost giant left over from the first winter, still wearing the ice it was born in.'],
  ['icedrake', 'Ice drake', 'snow', 64, 2.6, 4, 2.1, 'ember', 'frost', 0xa9d8ec, 'ranged', [['rimeglass', 2, 4], ['crystal', 1, 2], ['coin', 10, 14]],
    'Breathes shards of ice from a distance', 'A dragon of the peaks, pale as the sky above them.'],
  // ---- Frozen Wastes ----
  ['mammoth', 'Elder mammoth', 'winter', 90, 1.7, 4.5, 2.25, 'venom', 'frost', 0x7a5a45, '', [['hide', 3, 5], ['raw_meat', 4, 6], ['brute_tusk', 2, 2]],
    'Tusks, weight and a very thick coat', 'The last of the great herds. It remembers when the wastes were green.'],
  ['amarok', 'Amarok', 'winter', 58, 3.4, 3.5, 1.3, 'ember', 'frost', 0xdfe9f0, '', [['hide', 2, 3], ['rimeglass', 1, 2], ['coin', 8, 12]],
    'Outruns anything on the ice', 'The great wolf that hunts alone, and hunts those who travel alone.'],
  ['icewraith', 'Ice wraith', 'winter', 42, 2.8, 3, 0.95, 'ember', 'venom', 0xbfe6f5, 'ranged', [['rimeglass', 2, 3], ['gloom_shard', 1, 2], ['coin', 8, 12]],
    'Throws cold from afar and is hard to pin down', 'What is left of someone the wastes took. It drifts above the snow and leaves no track.'],
  // ---- Volcano ----
  // the Dragon Lord keeps the id the Fire dragon had when it was the Volcano's guardian ('dragon'), so
  // a seal taken from it and the hunts counted against it carry over; the Fire dragon is a denizen now
  ['dragon', 'Dragon Lord', 'volcano', 110, 2.4, 5, 3.2, 'frost', 'ember', 0x2a1e22, 'ranged', [['emberglass', 6, 9], ['crystal', 3, 4], ['diamond', 1, 2], ['coin', 30, 45]],
    'The strongest creature in the world, and it breathes fire', 'Black as cooled basalt, veined with fire and crowned in gold horns, it sleeps on the mountain that burns. Every dragon in this book bows to it, and every other creature is afraid of it.'],
  ['phoenix', 'Phoenix', 'volcano', 55, 3.2, 3.5, 1.1, 'frost', 'ember', 0xff8a2a, 'ranged', [['feather', 4, 6], ['emberglass', 2, 3], ['coin', 10, 14]],
    'Fast, and it rains embers from a distance', 'A bird of living flame. It has died many times and holds no grudge about any of them.'],
  ['ifrit', 'Ifrit', 'volcano', 82, 2, 4.5, 1.55, 'frost', 'ember', 0xe0562a, '', [['emberglass', 3, 5], ['iron_ore', 2, 4], ['coin', 12, 16]],
    'Fists of molten rock', 'A spirit of the fire under the mountain, walking about in a body of slag.'],
  // ---- Ashlands ----
  ['cerberus', 'Cerberus', 'ash', 76, 3, 4, 1.9, 'frost', 'ember', 0x3a3036, '', [['hide', 3, 4], ['emberglass', 2, 3], ['coin', 12, 16]],
    'Three heads: it bites three times as often as you would like', 'The hound that guards the way down. It has wandered up to see what the noise was.'],
  ['basilisk', 'Basilisk', 'ash', 60, 2.3, 4, 2.05, 'keen', 'venom', 0x5a7a3a, 'ranged', [['venom_sac', 3, 4], ['crystal', 1, 2], ['coin', 10, 14]],
    'Its spit is the worst venom there is', 'The king of serpents, crowned with a crest. Even the ash will not settle near it.'],
  ['banshee', 'Banshee', 'ash', 44, 2.9, 3.5, 0.95, 'ember', 'gloom', 0xb8a8c8, 'ranged', [['gloom_shard', 3, 4], ['coin', 8, 12]],
    'Wails from a distance: the sound itself hurts', 'She mourns the land as it was before the ash, loudly, and at anyone who comes close.'],
  // ---- Canyon Lands ----
  ['thunderbird', 'Thunderbird', 'canyon', 60, 3.3, 3.5, 2.2, 'heavy', 'swift', 0x3f6fb0, 'ranged', [['feather', 5, 8], ['crystal', 1, 2], ['coin', 10, 14]],
    'Throws lightning down the canyon', 'A storm with feathers. The rim people leave it gifts and a great deal of room.'],
  ['minotaur', 'Minotaur', 'canyon', 80, 2.4, 4.5, 1.25, 'venom', 'heavy', 0x7a4a2e, '', [['hide', 2, 3], ['bone', 3, 4], ['coin', 12, 16]],
    'Charges, and what it hits stays hit', 'A bull that walks like a man. It knows every turn of the canyons and likes them empty.'],
  ['chimera', 'Chimera', 'canyon', 72, 2.6, 4, 1.5, 'frost', 'ember', 0xc98a3a, 'ranged', [['hide', 2, 3], ['venom_sac', 1, 2], ['emberglass', 1, 2], ['coin', 10, 14]],
    'A lion that bites, a goat that butts and a serpent that spits', 'Three animals that could not agree on anything except disliking visitors.'],
  // ---- Open Ocean ----
  ['megalodon', 'Megalodon', 'ocean', 100, 3.3, 5, 3.3, 'keen', 'heavy', 0x5f7f9a, 'sea', [['raw_fish', 5, 8], ['snapper_fang', 3, 4], ['pearl', 1, 2]],
    'Faster than any swimmer, with a bite to match', 'The great shark of the deep water. Stay in the boat.'],
  ['kraken', 'Kraken', 'ocean', 120, 2, 4.5, 3.2, 'ember', 'venom', 0xb04a5a, 'sea', [['pearl', 2, 4], ['raw_fish', 4, 6], ['coin', 14, 20]],
    'The most health of anything alive, and eight arms', 'Sailors say it is as old as the sea. It has pulled down bigger things than you.'],
  ['leviathan', 'Leviathan', 'ocean', 90, 2.8, 4.5, 3.8, 'frost', 'keen', 0x2f8f7a, 'sea', [['pearl', 2, 3], ['raw_fish', 4, 6], ['crystal', 1, 2]],
    'Long, fast and armoured in scales', 'The sea serpent of the old charts, where the mapmakers simply wrote: here.'],
];

// Every creature has a tier. Above Unique a creature's tier follows from its level (see tierOfLevel),
// and Legendary and Mythical are split into grades by level too (see GRADES).
// Uncommon, Divine and Secret are tiers of the regional creatures (see regional-rows.js): roamers of
// one country each, rarer from one tier to the next. They rank below Legendary however high their level,
// so none of them counts as a great creature, and a slain Divine counts as Unique toward any floor.
export const TIERS = ['common', 'uncommon', 'rare', 'unique', 'divine', 'secret', 'legendary', 'mythical', 'abomination', 'absolute'];
export const TIER_NAMES = { common: 'Common', uncommon: 'Uncommon', rare: 'Rare', unique: 'Unique', divine: 'Divine', secret: 'Secret', legendary: 'Legendary', mythical: 'Mythical', abomination: 'Abomination', absolute: 'Absolute' };
// The wanderers' base health doubles from one to the next. There is no Mythical wanderer: that tier
// belongs to the Twelve, and none of the regional tiers has one either.
const WANDER_TIERS = ['common', 'rare', 'unique', 'legendary', 'abomination', 'absolute'];
export const tierHealth = (tier) => 2 ** WANDER_TIERS.indexOf(tier);
// The great tiers: creatures that keep territories of their own and come out only for hunts and disasters.
export const GREAT_TIERS = ['legendary', 'mythical', 'abomination', 'absolute'];
export const isGreat = (tier) => GREAT_TIERS.includes(tier);
// Meadow bosses keep their arena combat rules below the Legendary level floor.
export const isBoss = (spec) => !!spec && (isGreat(spec.tier) || !!spec.mythic || !!spec.territorial);
// The levels each grade starts at: Legendary I to III (starting at level 65), Mythical I to V (The Twelve, Lv 35–940).
export const LEGENDARY_MIN_LEVEL = 65;
export const GRADES = { legendary: [LEGENDARY_MIN_LEVEL, 250, 550], mythical: [200, 320, 440, 640, 870] };
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
// A creature's grade within its tier (1 up), or 0 for a tier without grades.
export function gradeOf(tier, level) {
  const starts = GRADES[tier];
  if (!starts) return 0;
  let g = 1;
  while (g < starts.length && level >= starts[g]) g++;
  return g;
}
export const floorName = (tier, grade = 0) => (grade ? `${TIER_NAMES[tier]} ${ROMAN[grade - 1]}` : TIER_NAMES[tier]);
// The creatures of every night and of the high places, for the record: their health is their own.
export const COMMON_TIERS = { gloomling: 'common', spitter: 'common', snapper: 'common', brute: 'rare', golem: 'rare', frostprowler: 'rare', kilncrab: 'rare' };

/**
 * Computes smoothly interpolated creature power multipliers (`hp`, `hit`, `xp`) for any combat level 1–1000.
 *
 * How: Uses piecewise exponential interpolation across anchor `MARKS` from level 1 through 1000.
 * Anchors at 60, 150, 300, 500, and 1000 remain identical to preserve late-game scaling, while new
 * early-game anchors at 1 and 30 give low-region bosses (like Lv 32–50 Green Meadow bosses and Lv 50 Griffin)
 * fair, winnable health and damage curves.
 * Why: With all 12 regions now graded from Lv 1–50 (Green Meadow) up to Lv 860–940 (Volcano), extrapolating
 * downward from Lv 60 produced overly punishing early bosses; explicit low-level anchors keep every region balanced.
 * Benefits:
 * - Smooth, monotonic power curve from Lv 1 to Lv 1000 with zero discontinuities.
 * - Keeps Lv 60–1000 scaling intact for existing mid/endgame balance and the Unmade Titan.
 *
 * @param {number} level - Combat level (1–1000).
 * @returns {{ hp: number, hit: number, xp: number }} Multipliers for health, blow might, and kill XP.
 */
const MARKS = [
  [1, 0.08, 0.7, 30],
  [30, 0.55, 2.5, 160],
  [60, 1.5, 5, 400],
  [150, 9, 14, 4000],
  [300, 35, 30, 12000],
  [500, 130, 80, 25000],
  [1000, 2600, 250, 60000],
];
export function mightAt(level) {
  let i = 0;
  while (i < MARKS.length - 2 && level > MARKS[i + 1][0]) i++;
  const [l0, ...a] = MARKS[i], [l1, ...b] = MARKS[i + 1], t = (level - l0) / (l1 - l0);
  const [hp, hit, xp] = a.map((v, k) => v * (b[k] / v) ** t);
  return { hp, hit, xp };
}

// The country creatures are true monsters: drawn three times the size their row gives, with ten
// times the row's health, times the might of their level.
export const MYTHIC_HEALTH = 10, MYTHIC_SIZE = 3;

// The great creatures fight as bosses (see bossfight.js), and below level 550 their health is raised
// to keep them one. A character's blow climbs fast early on (Strength, a better blade, Armament Will
// from level 1) while mightAt climbs slowly, so a Legendary at the character's own level went down in
// three to ten blows; with this it takes about thirty. [level, times], eased between, and none at all
// from level 550, where the late-game fights were already balanced.
const TOUGHNESS = [[1, 6], [100, 3.5], [200, 1.8], [400, 1.3], [550, 1]];
export function greatToughness(level) {
  if (level >= TOUGHNESS[TOUGHNESS.length - 1][0]) return 1;
  let i = 0;
  while (i < TOUGHNESS.length - 2 && level > TOUGHNESS[i + 1][0]) i++;
  const [l0, a] = TOUGHNESS[i], [l1, b] = TOUGHNESS[i + 1], t = Math.max(0, (level - l0) / (l1 - l0));
  return a * (b / a) ** t;
}

// The ordinary creatures (everything short of Legendary) hit this many times harder than their might
// says, by their level. A character's health, armour and Fortitude outgrow mightAt's blow, so a creature
// of the character's own level took 45 to 115 blows to bring them down; with this it takes about eight
// (a balanced build in the metal of its level, no buffs). It starts at 1, where a new character with
// ten health and no armour already falls to about seven blows. [level, times], eased between.
const BITE = [[1, 1], [20, 2], [60, 4.5], [100, 5.5], [200, 7.5], [300, 9], [1000, 10]];
export function regularBite(level) {
  if (!(level > BITE[0][0])) return BITE[0][1];
  if (level >= BITE[BITE.length - 1][0]) return BITE[BITE.length - 1][1];
  let i = 0;
  while (i < BITE.length - 2 && level > BITE[i + 1][0]) i++;
  const [l0, a] = BITE[i], [l1, b] = BITE[i + 1], t = (level - l0) / (l1 - l0);
  return a * (b / a) ** t;
}

// What each tier asks of whoever fights it: the level at which it is a fair fight, and how much
// tougher (hp) and harder-hitting (hit) it is than the rows say. A great creature's might is how many
// times its blow lands on the player (never on villagers or walls). A creature with a level of its
// own has the might of that level instead (KIND_MIGHT).
export const TIER_LEVEL = { common: 1, uncommon: 5, rare: 10, unique: 60, divine: 90, secret: 120, legendary: 150, mythical: 500, abomination: 950, absolute: 1000 };
const at = (level) => {
  const m = mightAt(level);
  return { hp: m.hp, hit: Math.round(m.hit * 10) / 10 };
};
export const TIER_MIGHT = { common: { hp: 1, hit: 1 }, uncommon: { hp: 1, hit: 1 }, rare: { hp: 1, hit: 1 }, unique: { hp: 5, hit: 5 }, divine: at(90), secret: at(120), legendary: { hp: 16, hit: 14 }, mythical: at(500), abomination: at(950), absolute: { hp: 2600, hit: 250 } };
// kind -> { level, hp, hit }: the country creatures, the denizens and the Behemoth, and the Titan,
// which is tougher than its tier: it closes right in now that nothing pins a giant in place, so a
// level-1000 character's actives all land, and its fight is meant to be a long one (about 70 s).
// The true Titan (unmade) is the last fight in the game, and the hardest: measured 2026-12-04 with an EX
// level-1000 character (dev/fight-bot.js build, the Transcendent set and the EX arts, as the player is
// after beating Oswin) that dodges its telegraphs, about four to five minutes, ending near a quarter of
// their health; one who dodges poorly can die, and none wins without actives.
const KIND_MIGHT = { titan: { level: 1000, hp: 5000, hit: 250 }, unmade: { level: 1000, hp: 168000, hit: 3720 } };
const setLevel = (kind, level) => { KIND_MIGHT[kind] = { level, ...at(level) }; };
setLevel('behemoth', 980);
setLevel('duskmaw', LEGENDARY_MIN_LEVEL);
export const mightOf = (kind, tier) => KIND_MIGHT[kind] ?? TIER_MIGHT[tier] ?? TIER_MIGHT.common;
// The level a creature is a fair fight at, as the hover tip and the journal show it.
export const levelOf = (kind, tier) => KIND_MIGHT[kind]?.level ?? TIER_LEVEL[tier] ?? 1;
// A creature's tier with its grade, as the hover tip and the journal show it: "Mythical III".
export const tierName = (kind, tier) => floorName(tier, gradeOf(tier, levelOf(kind, tier)));
// Is this creature at or above a floor: a tier, and within it a grade?
export function atOrAbove(kind, tier, least, grade = 0) {
  const a = TIERS.indexOf(tier), b = TIERS.indexOf(least);
  if (a !== b) return a > b;
  return !grade || gradeOf(tier, levelOf(kind, tier)) >= grade;
}
// A creature's tier, from its level.
export const tierOfLevel = (level) => (level < LEGENDARY_MIN_LEVEL ? 'unique' : level < 500 ? 'legendary' : level < 950 ? 'mythical' : level < 1000 ? 'abomination' : 'absolute');
export const REACH_ABOVE = 50; // hunts and disasters bring nothing more than this many levels above you, if they can help it

// Of these territories ({ kind, tier }), the ones a character of this level can hope to face: those at
// most REACH_ABOVE levels above them, or, when there are none, those of the lowest level there is.
export function withinReach(list, level) {
  const near = list.filter((t) => levelOf(t.kind, t.tier) <= level + REACH_ABOVE);
  if (near.length || !list.length) return near;
  const least = Math.min(...list.map((t) => levelOf(t.kind, t.tier)));
  return list.filter((t) => levelOf(t.kind, t.tier) === least);
}
// The Glasswalker, and anything else that roams by chance, keeps away from those far below it.
export const ROAM_FROM = { unique: 30 };

// The Twelve follow the Act II level curve. Regional Legendaries follow their country's level band.
const LEVELS = {
  // The Twelve (Act II, Lv 200–940)
  griffin: 200, kitsune: 260, leshy: 320, troll: 380, sphinx: 440, minotaur: 500,
  cyclops: 570, kraken: 640, jotun: 710, mammoth: 790, cerberus: 870, dragon: 940,
  // Region Legendary bosses (2 per biome, strictly guarded inside each region's [min, cap] band)
  cockatrice: 24, manticore: 28,       // Green Meadow (Lv 1–35)
  peryton: 65, bloomwyrm: 80,          // Blossom Grove (Lv 36–95)
  barghest: 120, wendigo: 140,         // Autumn Woods (Lv 96–160)
  werewolf: 185, direbear: 210,        // Pine Forest (Lv 161–230)
  dunescorpion: 255, sandworm: 285,    // Sandy Flats (Lv 231–310)
  thunderbird: 345, chimera: 375,      // Canyon Lands (Lv 311–400)
  roc: 440, wyvern: 475,               // Mountains (Lv 401–500)
  leviathan: 540, megalodon: 575,      // Open Ocean (Lv 501–600)
  icedrake: 635, yeti: 675,            // Snowy Peaks (Lv 601–700)
  icewraith: 720, amarok: 760,         // Frozen Wastes (Lv 701–800)
  banshee: 810, basilisk: 850,         // Ashlands (Lv 801–880)
  phoenix: 885, ifrit: 915,            // Volcano (Lv 881–940)
};
for (const [id] of ROWS) setLevel(id, LEVELS[id]);

// The Twelve, by level: each guards one of the seals that bind the Unmade Titan, and each seal holds
// back one part of what the Titan was meant to be. A row is [id, seal, what it holds back, what
// Hesper says when told it is taken, what the journal says of it].
const TWELVE_ROWS = [
  ['griffin', 'Seal of Sight', 'its eyes', 'The Seal of Sight. The Titan was made to see everything at once. While that seal holds, it sleeps blind.',
    'Holds back the Titan\'s eyes. The Griffin nested over it so that nothing could look down on the Titan, and the Titan could look at nothing.'],
  ['kitsune', 'Seal of Guile', 'its cunning', 'Guile. The Titan was meant to be cleverer than its makers. The fox kept that cleverness, and it shows.',
    'Holds back the Titan\'s cunning. The Kitsune kept the cleverness meant for it, which explains a good deal about the Kitsune.'],
  ['leshy', 'Seal of Roots', 'its walking', 'Roots. While that seal held, the Titan could not take a single step. Keep it close.',
    'Holds the Titan where it lies. The Leshy grew around this seal, and the roots go down a long way.'],
  ['troll', 'Seal of Hunger', 'its appetite', 'Hunger. The Titan was made hungry, and the Troll has been paying that hunger off one traveller at a time. Now you know why it charged rent.',
    'Holds back the Titan\'s appetite. The Troll took the hunger as its own and fed it on travellers, as rent.'],
  ['sphinx', 'Seal of Silence', 'its voice', 'Silence. The Titan was given a voice to command with. The Sphinx stopped asking riddles the day it took that seal: the only answer it ever heard was the Titan\'s.',
    'Holds back the Titan\'s voice. This is why the Sphinx stopped asking riddles: every question it asked, the Titan answered.'],
  ['minotaur', 'Seal of Ways', 'its way out', 'Ways. The Titan sleeps in a maze it cannot find the end of. The Minotaur knew every turn of it.',
    'Holds the Titan lost. While it holds there is no way out of where the Titan lies, and the Minotaur saw to it.'],
  ['cyclops', 'Seal of Strength', 'its might', 'Strength. Most of the Titan\'s might is in that seal. The Cyclops carried it for an age and never once used it.',
    'Holds back the Titan\'s might. The Cyclops was strong before it took this seal, and stronger after.'],
  ['kraken', 'Seal of the Depths', 'where it was sunk', 'The Depths. The Titan was sunk before it was bound, and that seal remembers how far down. Hold on to it.',
    'Holds the Titan under. It was sunk before it was sealed, and the Kraken kept the weight.'],
  ['jotun', 'Seal of Stillness', 'its stillness', 'Stillness. The first winter froze the Titan where it lay. The Jotun is what is left of that winter.',
    'Holds the Titan still. The ice of the first winter is in this seal, and the Jotun was born of the same ice.'],
  ['mammoth', 'Seal of Memory', 'its memory', 'Memory. The Titan does not remember what it was meant to be. The old mammoth remembered for it, and grieved.',
    'Holds back the Titan\'s memory. The Elder mammoth remembers what the Titan was meant to be, so that the Titan cannot.'],
  ['cerberus', 'Seal of the Gate', 'the way back up', 'The Gate. The way up from where the Titan lies. The hound guarded it from below; now it is shut from above, by you.',
    'Holds the way back up. Cerberus guarded the gate the Titan would have to climb through.'],
  ['dragon', 'Seal of the Heart', 'its burning heart', 'The Heart. The fire the Titan was lit with. Every dragon bows to the Dragon Lord because the Lord kept this.',
    'Holds the Titan\'s burning heart. The Dragon Lord has slept on it since the beginning, which is why it is never cold.'],
];
export const TWELVE = Object.fromEntries(TWELVE_ROWS.map(([id, seal, holds, heard, text]) => [id, { id, level: LEVELS[id], seal, holds, heard, text }]));
export const TWELVE_ORDER = TWELVE_ROWS.map((r) => r[0]);
export const isTwelve = (kind) => !!TWELVE[kind];
// The Twelve are bosses, not merely creatures of their level: twice the health and half again the
// blow, so that at its own level each is a fight for a character's actives, and not one won with the
// sword alone (bar the Kitsune, which keeps its distance and can be worn down with patience).
export const GUARDIAN_MIGHT = { hp: 2, hit: 1.5 };
for (const id of TWELVE_ORDER) {
  const m = KIND_MIGHT[id];
  KIND_MIGHT[id] = { ...m, hp: m.hp * GUARDIAN_MIGHT.hp, hit: Math.round(m.hit * GUARDIAN_MIGHT.hit * 10) / 10 };
}

// id -> the entry it adds to ENEMY_KINDS (see game.js).
// The Twelve keep the 'mythical' tier across their Act II levels (200–940). The country
// bosses start at Unique in the meadow and reach Legendary at level 65.
export const MYTHICS = Object.fromEntries(ROWS.map(([id, name, biome, hp, speed, damage, size, weak, resist, tint, flags]) => [id, {
  // the Twelve have a guardian's might already (GUARDIAN_MIGHT), so only the square root of the toughness
  hp: Math.round(hp * MYTHIC_HEALTH * KIND_MIGHT[id].hp * greatToughness(LEVELS[id]) ** (TWELVE[id] ? 0.5 : 1)), might: KIND_MIGHT[id].hit, speed, damage, size: size * MYTHIC_SIZE, tint, weak, resist, mythic: true,
  tier: TWELVE[id] ? 'mythical' : LEVELS[id] < LEGENDARY_MIN_LEVEL ? 'unique' : 'legendary', biome,
  ...(TWELVE[id] ? { twelve: true } : {}), ...(flags.includes('sea') ? { sea: true } : {}), ...(flags.includes('ranged') ? { ranged: true } : {}),
}]));
export const MYTHIC_LOOT = Object.fromEntries(ROWS.map((r) => [r[0], r[11]]));
// biome -> the three that live there
export const MYTHICS_OF = {};
for (const [id, , biome] of ROWS) (MYTHICS_OF[biome] ??= []).push(id);

/**
 * Enriches regional, mythic, wanderer, and denizen creature drop tables with specialty
 * tailoring & enchantment materials matching each creature's biome, physiology, and tier.
 *
 * How: Appends thematic essence drops (`tide_pearl` for sea/ocean, `ember_heart` for volcano/ash/fire,
 * `frost_heart` for snow/winter, `gale_feather` for winged/wind beasts, `silk_thread` for silk/moth/
 * spectral foes, `rune_vellum` for arcane/unique+ beasts, and `astral_thread` for Twelve/Abomination/Absolute)
 * without altering primary trophy drop ordering (index 0 stays untouched for `gather` bonus).
 * Why: Ensures players can hunt specific creatures across every biome to craft high-tier clothing and enchantments.
 * Benefits:
 * - Zero boilerplate duplication across 40+ creature rows.
 * - Preserves index-0 primary loot item invariants in existing tests.
 *
 * @param {Record<string, Array>} table - Mutable loot table keyed by creature id.
 * @param {Record<string, Object>} specs - Creature specs keyed by creature id.
 */
function enrichEssenceDrops(table, specs) {
  const SEA = new Set(['snapper', 'megalodon', 'kraken', 'leviathan', 'anglerking']);
  const FIRE = new Set(['dragon', 'firedragon', 'phoenix', 'ifrit', 'cerberus', 'cinderwyrm', 'chimera', 'archon', 'unmade']); // the true Titan: its burning heart
  const FROST = new Set(['yeti', 'jotun', 'icedrake', 'mammoth', 'amarok', 'icewraith', 'hailstag', 'rimewyrm', 'whitedragon']);
  const WIND = new Set(['stormcrow', 'griffin', 'roc', 'peryton', 'thunderbird', 'wyvern', 'dunevulture', 'stormmare', 'stormgiant', 'bluedragon', 'browndragon', 'greendragon']);
  const SILK = new Set(['moonmoth', 'webmother', 'banshee', 'kitsune', 'bloomwyrm', 'strawwight', 'hookbeak']);
  for (const [id, drops] of Object.entries(table)) {
    const spec = specs[id];
    const add = (item, min, max, chance = 1) => {
      if (!drops.some(([d]) => d === item)) drops.push([item, min, max, chance]);
    };
    if (SEA.has(id) || spec?.sea) add('tide_pearl', 1, spec?.twelve ? 3 : 2, spec?.twelve ? 1 : 0.75);
    const greatEssence = spec?.twelve || spec?.tier === 'abomination';
    if (FIRE.has(id)) add('ember_heart', 1, greatEssence ? 3 : 2, greatEssence ? 1 : 0.75);
    if (FROST.has(id)) add('frost_heart', 1, spec?.twelve ? 3 : 2, spec?.twelve ? 1 : 0.75);
    if (WIND.has(id)) add('gale_feather', 1, greatEssence ? 3 : 2, greatEssence ? 1 : 0.75);
    if (SILK.has(id)) add('silk_thread', 1, spec?.tier === 'legendary' ? 3 : 2, 0.8);
    if (spec?.tier === 'unique' || spec?.tier === 'legendary') add('rune_vellum', 1, spec.tier === 'legendary' ? 2 : 1, spec.tier === 'legendary' ? 0.75 : 0.45);
    if (spec?.tier === 'divine' || spec?.tier === 'secret') add('rune_vellum', 1, 2, spec.tier === 'secret' ? 1 : 0.6);
    if (spec?.tier === 'secret') add('astral_thread', 1, 1, 0.5);
    if (spec?.twelve || spec?.tier === 'abomination' || spec?.tier === 'absolute') {
      add('astral_thread', spec.tier === 'absolute' ? 4 : 2, spec.tier === 'absolute' ? 6 : 3, 1);
      add('rune_vellum', 2, spec.tier === 'absolute' ? 3 : 2, 1);
      add('mythic_relic', spec.tier === 'absolute' ? 2 : 1, spec.tier === 'absolute' ? 2 : 1, 1);
      if (spec.tier === 'absolute') add('starmetal_bar', 2, 3, 1);
      else if (spec.tier === 'abomination') add('starmetal_ore', 1, 3, 0.85);
      else if (['kraken', 'jotun', 'mammoth', 'cerberus', 'dragon'].includes(id)) add('starmetal_ore', 1, 2, 0.6);
    }
  }
}
enrichEssenceDrops(MYTHIC_LOOT, MYTHICS);

// ---- wanderers: one creature to each tier, at home in no one country ----
// They cross the whole map, by day and by night, the lesser ones often and the greatest almost never.
// There is none of the Mythical tier: that belongs to the Twelve. Health is WANDERER_HEALTH doubled
// for every step along the wanderers' ladder (see tierHealth), times the might of its level. A row is:
//   [id, name, tier, speed, damage, size, weak, resist, tint, flags, loot, strength, lore]
export const WANDERER_HEALTH = 40;
const WANDER_ROWS = [
  ['mosshound', 'Mosshound', 'common', 3.1, 2, 1.3, 'ember', 'venom', 0x6f8a5a, '', [['hide', 1, 2], ['fiber', 2, 4], ['coin', 3, 6]],
    'Quick, and it does not tire', 'A lean green hound with lichen for a coat. Where one has been, the grass grows thicker.'],
  ['stormcrow', 'Stormcrow', 'rare', 3.3, 2.5, 1.7, 'heavy', 'swift', 0x2f3f5a, 'ranged', [['feather', 4, 6], ['crystal', 1, 1], ['coin', 6, 10]],
    'Keeps its distance and throws lightning', 'A black bird the size of a cart, crested in gold. Farmers bring the washing in when it circles.'],
  ['glasswalker', 'Glasswalker', 'unique', 2.5, 3.5, 2.5, 'heavy', 'frost', 0x9fdcf5, '', [['crystal', 3, 5], ['rimeglass', 1, 2], ['coin', 12, 18]],
    'Long claws, and blows glance off it', 'A tall thing of living crystal that walks without a sound. There is only ever said to be the one.'],
  ['hydra', 'Hydra', 'legendary', 2.2, 4.5, 4, 'ember', 'venom', 0x3f7a5a, 'ranged', [['venom_sac', 4, 6], ['hide', 3, 5], ['pearl', 1, 2], ['coin', 25, 35]],
    'Three heads, and every one of them spits', 'Cut at one head and the other two are already looking at you. Fire is the old answer.'],
  ['behemoth', 'Behemoth', 'abomination', 1.9, 5.5, 5.5, 'venom', 'heavy', 0x5a4a6a, '', [['hide', 5, 8], ['brute_tusk', 3, 4], ['iron_bar', 3, 5], ['coin', 50, 70]],
    'A hill that walks, with tusks', 'The ground gives warning before it does: a slow tremor, then the trees begin to lean.'],
  // The Sundered (lore Q1): not the Titan, which sleeps on its throne (unmade, below), but a piece of it
  // that slipped out as the seals failed. Kept as id 'titan' for saves, titles and hunts.
  ['titan', 'The Sundered', 'absolute', 1.6, 7, 8, 'keen', 'ember', 0x2a2630, '', [['golem_core', 2, 3], ['crystal', 6, 9], ['emberglass', 4, 6], ['rimeglass', 4, 6], ['coin', 120, 160]],
    'A piece of the Titan, walking', 'It slipped out of the sleeping Titan as the seals began to fail. It was never finished, and it has not forgiven that.'],
  // The true Titan (docs/world-lore.md, the Caldera of the Unmade): it never roams. It sits on its throne in
  // the caldera and rises only for the finale (game/finale.js), so it is left out of WANDERER_OF below.
  ['unmade', 'The Unmade Titan', 'absolute', 1.4, 8, 8, 'keen', 'ember', 0x221d28, '', [['golem_core', 3, 4], ['crystal', 8, 12], ['emberglass', 6, 8], ['rimeglass', 6, 8], ['coin', 200, 260]],
    'Twelve parts of it, and every one awake', 'It has sat on its throne since before the hearths were lit, and the seals no longer hold it there.'],
  // Duskmaw appears once in Hesper's Duskhollow Hunt.
  // Excluded from WANDERER_OF via STORY_ONLY so once defeated it never appears anywhere in the game again.
  ['duskmaw', 'Duskmaw', 'legendary', 2.6, 2.5, 2.2, 'ember', 'gloom', 0x2d243b, '', [['gloom_shard', 3, 5], ['hide', 3, 5], ['bone', 2, 4], ['coin', 24, 34]],
    'Hunts in the dusk and swallows ward-light', 'At Duskhollow, the long grass parts around a horned, black-furred beast. There is only one; once brought down, it never returns.'],
];
// kinds of WANDER_ROWS that never wander, nor stand for their tier: they come only where the story puts them
const STORY_ONLY = new Set(['unmade', 'duskmaw']);
/**
 * Creature IDs that are strictly one-time unique encounters: once slain in a world,
 * they never spawn again in Dewhaven or any other part of the game.
 * @type {ReadonlySet<string>}
 */
export const ONE_TIME_MONSTERS = Object.freeze(new Set(['duskmaw']));
export const DEWHAVEN_BOSS_KIND = 'duskmaw';
export const WANDERERS = Object.fromEntries(WANDER_ROWS.map(([id, , tier, speed, damage, size, weak, resist, tint, flags]) => [id, {
  hp: Math.round(WANDERER_HEALTH * tierHealth(tier) * mightOf(id, tier).hp * (isGreat(tier) ? greatToughness(levelOf(id, tier)) : 1)), might: mightOf(id, tier).hit, speed, damage, size, tint, weak, resist, wanderer: true, tier, ...(flags.includes('ranged') ? { ranged: true } : {}), ...(STORY_ONLY.has(id) ? { story: true } : {}),
}]));
export const WANDERER_LOOT = Object.fromEntries(WANDER_ROWS.map((r) => [r[0], r[10]]));
enrichEssenceDrops(WANDERER_LOOT, WANDERERS);
// tier -> the wanderer of that tier
export const WANDERER_OF = Object.fromEntries(WANDER_ROWS.filter((r) => !STORY_ONLY.has(r[0])).map((r) => [r[2], r[0]]));
// how often each of the lesser wanderers is the one that turns up, against the others. The greater
// three keep territories and never come by chance.
export const WANDER_ODDS = { common: 42, rare: 26, unique: 15 };

// ---- denizens: twenty creatures of the countries, from level 50 to level 970 ----
// They fill the long climb between the Glasswalker and the Titan, one or two to every country.
// Each has a level of its own, and its tier follows from it (see tierOfLevel). The Unique ones roam
// their country by day and by night; the greater ones keep territories in it, as the mythical
// creatures do. A row is:
//   [id, name, biome, level, hp, speed, damage, size, weak, resist, tint, flags, loot, strength, lore]
// hp: before DENIZEN_HEALTH and the might of its level (see mightAt). size: as it is drawn, not
// multiplied up as the mythical ones are. The rest as in the mythical rows.
const DENIZEN_ROWS = [
  // ---- Unique: roaming region denizens (scaled to their region's entry/mid band) ----
  ['thornback', 'Thornback boar', 'meadow', 20, 55, 2.9, 3, 1.9, 'ember', 'venom', 0x7a5a3a, '', [['hide', 2, 3], ['raw_meat', 3, 4], ['brute_tusk', 1, 1, 0.5], ['coin', 10, 16]],
    'Charges, and its back is a hedge of thorns', 'A boar grown as big as a haycart, with brambles rooted in its bristles. The meadow paths bend round its wallows.'],
  ['moonmoth', 'Moonmoth', 'blossom', 50, 44, 3.2, 3, 2.1, 'ember', 'swift', 0xb89ad8, 'ranged', [['feather', 3, 5], ['silk_thread', 2, 4], ['crystal', 1, 2], ['rune_vellum', 1, 1, 0.5], ['coin', 12, 18]],
    'Flutters out of reach and showers stinging dust', 'A moth with wings like two lanterns, that comes out to the blossom whatever the hour. The dust off its wings burns.'],
  ['strawwight', 'Strawwight', 'autumn', 105, 60, 2.4, 3.5, 2.2, 'ember', 'venom', 0xd9b46a, '', [['wheat', 4, 8], ['pumpkin', 1, 2], ['fiber', 4, 6], ['coin', 14, 20]],
    'Never tires, never bleeds, and swings a pitchfork', 'A scarecrow that grew tired of standing. It walks the edge of the woods looking for a field to guard.'],
  ['hookbeak', 'Hookbeak bear', 'pine', 165, 70, 2.5, 4, 2.3, 'venom', 'heavy', 0x6a5040, '', [['hide', 3, 4], ['feather', 3, 5], ['raw_meat', 3, 5], ['silver_ore', 1, 2], ['coin', 14, 20]],
    'A bear\'s hug and an owl\'s beak', 'Feathered at the head and furred below. It hunts the pines at night and dozes in them by day, which is no safer.'],
  ['dunevulture', 'Dune vulture', 'sand', 235, 52, 3.3, 3.5, 2.4, 'keen', 'venom', 0x3a2e2e, '', [['feather', 5, 8], ['bone', 3, 5], ['silver_ore', 1, 3], ['coin', 16, 22]],
    'Quick on the wing, and it never gives up a chase', 'A bald-headed bird with wings like sails. It follows anyone who crosses the flats, and waits.'],
  ['sabrecat', 'Sabrecat', 'canyon', 315, 62, 3.4, 4, 2.5, 'frost', 'swift', 0xd98a4a, '', [['hide', 3, 4], ['snapper_fang', 2, 3], ['silver_ore', 2, 3], ['coin', 18, 24]],
    'The fastest thing in the canyons, with fangs like daggers', 'A striped cat as long as a wagon, from before the rivers cut the canyons. It hunts from the ledges.'],
  ['gargoyle', 'Gargoyle', 'mountain', 410, 75, 2.6, 4.5, 2.6, 'heavy', 'venom', 0x7d838a, '', [['stone', 8, 12], ['golem_core', 1, 1, 0.4], ['silver_bar', 1, 2], ['coin', 18, 26]],
    'Stone skin, and claws to match', 'It sat on a ruined tower for so long that it turned to the same stone. Now it has remembered its wings.'],
  // ---- Legendary: territory denizens (capped below their region's Twelve guardian) ----
  ['stormmare', 'Stormmare', 'meadow', 32, 62, 3.4, 3.5, 3.2, 'venom', 'swift', 0x4a5a8a, 'ranged', [['feather', 6, 9], ['hide', 3, 4], ['gold_ore', 1, 2], ['crystal', 2, 3], ['coin', 30, 40]],
    'Outruns a horse and throws lightning', 'A winged mare the colour of a thunderhead, with a single horn that crackles. The grass lies flat where she has run.'],
  ['qilin', 'Qilin', 'blossom', 88, 58, 3, 3.5, 3, 'gloom', 'ember', 0x5fb89a, 'ranged', [['crystal', 3, 4], ['gold_ore', 2, 3], ['astral_thread', 1, 1, 0.4], ['coin', 30, 40]],
    'Scaled, swift, and it throws spirit-fire', 'A scaled stag with a golden mane that walks without bending the grass. It is said to come only in a good age. It does not seem pleased about it.'],
  ['harvestwraith', 'Harvest wraith', 'autumn', 150, 55, 2.6, 4, 3.1, 'ember', 'gloom', 0x6a4a2a, 'ranged', [['pumpkin', 2, 4], ['gloom_shard', 3, 5], ['gold_ore', 2, 3], ['coin', 32, 44]],
    'Throws burning seeds from a distance', 'A robed thing with a lantern for a head, that comes when the leaves lie thickest. Whatever it gathers is not wheat.'],
  ['hailstag', 'Hailstag', 'snow', 660, 66, 3.2, 4, 3.4, 'ember', 'frost', 0xe2eef6, 'ranged', [['rimeglass', 4, 6], ['hide', 3, 4], ['gold_ore', 2, 3], ['coin', 34, 46]],
    'Its antlers fire splinters of ice', 'A white stag twice the height of a man, crowned with antlers of clear ice. Where it shakes its head, the air fills with hail.'],
  ['anglerking', 'Angler king', 'ocean', 560, 95, 2.8, 4.5, 3.6, 'keen', 'frost', 0x2a3a4a, 'sea', [['pearl', 3, 5], ['raw_fish', 5, 8], ['diamond', 1, 1, 0.5], ['coin', 36, 50]],
    'All mouth, and the light is the bait', 'A fish as big as a boat that hangs in the deep with a lamp on a rod over its head. Sailors steer clear of lights on the water at night.'],
  ['webmother', 'Webmother', 'pine', 220, 72, 2.7, 4.5, 3.3, 'ember', 'venom', 0x2e2a36, 'ranged', [['fiber', 10, 16], ['venom_sac', 4, 6], ['diamond', 1, 1, 0.6], ['coin', 38, 52]],
    'Eight legs, and it spits venom from the branches', 'A spider the size of a cottage that has strung the oldest pines together. What it keeps in the silk is better not asked.'],
  ['sunscarab', 'Sun scarab', 'sand', 298, 100, 2.2, 5, 4.4, 'frost', 'ember', 0xd9a53a, '', [['crystal', 4, 6], ['gold_bar', 2, 3], ['diamond', 1, 2], ['coin', 50, 70]],
    'A shell of gold that turns most blades', 'A beetle as big as a house. The old songs say it rolls the sun across the flats each morning. It does not like the songs.'],
  ['rimewyrm', 'Rime wyrm', 'winter', 780, 96, 2.5, 5, 5, 'ember', 'frost', 0x9fc8e0, 'ranged', [['rimeglass', 6, 9], ['diamond', 1, 2], ['crystal', 3, 4], ['coin', 55, 75]],
    'Long, winged, and it breathes shards of ice', 'A winged serpent that sleeps under the snowfields. When it wakes, the snow rises with it.'],
  ['gravedrake', 'Grave drake', 'ash', 865, 92, 2.7, 5, 5.2, 'heavy', 'gloom', 0xd8d0c0, 'ranged', [['bone', 10, 14], ['gloom_shard', 5, 8], ['diamond', 1, 2], ['coin', 60, 80]],
    'Bare bones, and it spits a green rot', 'A dragon that died in the ash long ago and has not let that stop it. Its breath smells of the grave.'],
  ['mesacolossus', 'Mesa colossus', 'canyon', 388, 120, 1.6, 6, 6, 'heavy', 'keen', 0xb8643a, '', [['stone', 12, 20], ['iron_bar', 4, 6], ['starmetal_ore', 1, 2], ['coin', 65, 90]],
    'A walking cliff: its blows are rockfalls', 'A giant of red sandstone that stands so still among the mesas that travellers camp in its shadow. Few of them break camp.'],
  // the five dragons of the countries, subjects of the Dragon Lord of the volcano (see render/creature-rigs/country/dragon-rigs.js)
  ['firedragon', 'Fire dragon', 'volcano', 925, 110, 2.4, 5, 6, 'frost', 'ember', 0xc2351f, 'ranged', [['emberglass', 5, 8], ['crystal', 2, 3], ['diamond', 1, 2], ['coin', 60, 80]],
    'Breathes a fan of fire', 'The red dragon of the burning mountain, the greatest of the Dragon Lord\'s kin and the one that guards the slopes below its throne. It has sat on the crater\'s edge so long that the rock there has run like wax.'],
  ['greendragon', 'Green dragon', 'pine', 226, 82, 2.7, 4.5, 4.8, 'ember', 'venom', 0x3a8a3c, 'ranged', [['venom_sac', 4, 6], ['hide', 3, 5], ['diamond', 1, 1, 0.6], ['coin', 40, 55]],
    'Breathes a fan of venom from the treetops', 'It coils in the crowns of the oldest pines and breathes a green fog over whatever passes under. The needles below its roost are dead for a mile around.'],
  ['browndragon', 'Brown dragon', 'sand', 305, 105, 2.6, 5, 5.2, 'frost', 'heavy', 0x7a5232, 'ranged', [['hide', 4, 6], ['gold_ore', 2, 4], ['diamond', 1, 2], ['coin', 45, 60]],
    'Its wings raise a sandstorm, and it breathes one', 'A dragon the colour of the dunes that lies buried to the horns through the heat of the day. Caravans have camped against it, taking it for a ridge.'],
  ['bluedragon', 'Blue dragon', 'canyon', 396, 108, 2.9, 5, 5.4, 'venom', 'swift', 0x2a5cb4, 'ranged', [['crystal', 4, 6], ['gold_bar', 2, 3], ['diamond', 1, 2], ['coin', 50, 65]],
    'Breathes lightning down the canyons', 'It nests where the storms break over the mesas, and most of the thunder there is its wings. The rim people paint their doors blue to please it. It has not noticed.'],
  ['whitedragon', 'White dragon', 'snow', 690, 112, 2.8, 5, 5.6, 'ember', 'frost', 0xe4eaee, 'ranged', [['rimeglass', 6, 9], ['diamond', 1, 2], ['crystal', 3, 4], ['coin', 55, 75]],
    'Breathes a storm of ice shards', 'The oldest thing on the peaks, white as the snow it sleeps under, with eyes like cold blue lamps. Not every avalanche up there is the weather.'],
  // ---- Abomination: endgame apex denizens (Ashlands / Volcano territories) ----
  ['cinderwyrm', 'Cinder wyrm', 'volcano', 950, 104, 2.6, 5.5, 5.6, 'frost', 'ember', 0x3a2422, 'ranged', [['emberglass', 6, 9], ['starmetal_ore', 1, 3], ['diamond', 1, 2], ['coin', 70, 95]],
    'Swims through the lava, and spits it', 'A serpent of cooled crust, cracked through with fire, that coils in the vents of the burning mountain.'],
  ['stormgiant', 'Storm giant', 'mountain', 960, 115, 2, 6, 6.4, 'venom', 'swift', 0x3a3f6a, 'ranged', [['crystal', 6, 9], ['starmetal_ore', 2, 3], ['gold_bar', 2, 4], ['coin', 80, 110]],
    'Throws lightning, and the mountain shakes when it walks', 'The tallest thing on the peaks. It keeps the thunder in a bag at its belt, and it is not a big bag.'],
  ['archon', 'Ashen archon', 'ash', 970, 125, 2.1, 6.5, 7, 'frost', 'ember', 0x2e2a33, 'ranged', [['emberglass', 8, 12], ['starmetal_bar', 1, 2], ['diamond', 2, 3], ['golem_core', 1, 2], ['coin', 100, 140]],
    'Wings of soot and a fan of fire', 'The lord of the Ashlands, horned and crowned in embers, for whom the banshees mourn. It burned the country grey and has stayed to watch.'],
];

const ROAMING_DENIZENS = new Set(['thornback', 'moonmoth', 'strawwight', 'hookbeak', 'dunevulture', 'sabrecat', 'gargoyle']);
const ABOMINATION_DENIZENS = new Set(['cinderwyrm', 'stormgiant', 'archon']);
export const DENIZEN_HEALTH = 10;
// A denizen that roams keeps away from anyone more than this many levels below it, as the Glasswalker does.
export const ROAM_BELOW = 15;
for (const [id, , , level] of DENIZEN_ROWS) setLevel(id, level);
export const DENIZENS = Object.fromEntries(DENIZEN_ROWS.map(([id, , biome, level, hp, speed, damage, size, weak, resist, tint, flags]) => [id, {
  hp: Math.round(hp * DENIZEN_HEALTH * KIND_MIGHT[id].hp * (ROAMING_DENIZENS.has(id) ? 1 : greatToughness(level))), might: KIND_MIGHT[id].hit, speed, damage, size, tint, weak, resist, denizen: true, territorial: !ROAMING_DENIZENS.has(id),
  tier: level < LEGENDARY_MIN_LEVEL || ROAMING_DENIZENS.has(id) ? 'unique' : ABOMINATION_DENIZENS.has(id) ? 'abomination' : 'legendary', biome,
  ...(flags.includes('sea') ? { sea: true } : {}), ...(flags.includes('ranged') ? { ranged: true } : {}),
}]));
export const DENIZEN_LOOT = Object.fromEntries(DENIZEN_ROWS.map((r) => [r[0], r[12]]));
enrichEssenceDrops(DENIZEN_LOOT, DENIZENS);

// ---- the regional creatures: eight to each tier from Common to Secret (see regional-rows.js) ----
// They roam their own country only, one abroad at a time, and the dice choose among a country's own by
// REGIONAL_ODDS. Each has a level of its own inside its country's band, so they are drawn and scaled as
// the roaming denizens are (denizen: true), but they are kept apart from the twenty (regional: true).
export const REGIONAL_TIERS = ['common', 'uncommon', 'rare', 'unique', 'divine', 'secret'];
export const REGIONAL_ODDS = { common: 50, uncommon: 26, rare: 13, unique: 7, divine: 3, secret: 1 };
// Divines walk only by day, and Secrets only by night.
export const REGIONAL_HOURS = { divine: 'day', secret: 'night' };
// and they are worth more than their level alone, the rarer the tier
const REGIONAL_WORTH = { common: 0.5, uncommon: 0.75, rare: 1, unique: 1.25, divine: 2, secret: 3 };
for (const [id, , , , level] of REGIONAL_ROWS) setLevel(id, level);
export const REGIONALS = Object.fromEntries(REGIONAL_ROWS.map(([id, , tier, biome, , hp, speed, damage, size, weak, resist, tint, flags]) => [id, {
  hp: Math.round(hp * DENIZEN_HEALTH * KIND_MIGHT[id].hp), might: KIND_MIGHT[id].hit, speed, damage, size, tint, weak, resist,
  denizen: true, regional: true, tier, biome,
  ...(REGIONAL_HOURS[tier] ? { hours: REGIONAL_HOURS[tier] } : {}), ...(flags.includes('ranged') ? { ranged: true } : {}),
}]));
export const REGIONAL_LOOT = Object.fromEntries(REGIONAL_ROWS.map((r) => [r[0], r[13]]));
enrichEssenceDrops(REGIONAL_LOOT, REGIONALS);
// biome -> its regional creatures, lowest level first
export const REGIONALS_OF = {};
for (const [id, , , biome] of [...REGIONAL_ROWS].sort((a, b) => a[4] - b[4])) (REGIONALS_OF[biome] ??= []).push(id);
// what bringing each one down is worth (see killXp in progress.js)
export const DENIZEN_XP = Object.fromEntries(DENIZEN_ROWS.map((r) => [r[0], Math.round(mightAt(r[3]).xp / 10) * 10]));
// and any creature with a level of its own: the country creatures, the denizens and the Behemoth
export const LEVEL_XP = Object.fromEntries(Object.entries(KIND_MIGHT).map(([k, m]) => [k, Math.round(mightAt(m.level).xp * (REGIONALS[k] ? REGIONAL_WORTH[REGIONALS[k].tier] : 1) / 10) * 10]));
// biome -> its denizens, lowest level first
export const DENIZENS_OF = {};
for (const [id, , biome] of DENIZEN_ROWS) (DENIZENS_OF[biome] ??= []).push(id);

// What the journal says of each creature: { name, where, strong, text }.
export const LORE = {
  gloomling: { name: 'Gloomling', where: 'Anywhere, at night', strong: 'Comes in numbers', text: 'A soot-black imp that hops out of the dark. Daylight burns it away, and it will not come into campfire light.' },
  brute: { name: 'Brute', where: 'Anywhere, at night from day 4', strong: 'Tough, with a heavy blow', text: 'A hunched red beast with tusks. Slow enough to outwalk, if you see it in time.' },
  spitter: { name: 'Spitter', where: 'Anywhere, at night from day 3', strong: 'Spits from six tiles away', text: 'A walking flower that keeps its distance. Close in quickly, or put a wall between you.' },
  golem: { name: 'Golem', where: 'Mountains and Snowy Peaks, day and night', strong: 'Very tough and it hits very hard', text: 'Mossy stone that got up and walked. It guards the high ground and does not sleep.' },
  frostprowler: { name: 'Frostprowler', where: 'The Frozen Wastes, day and night', strong: 'The fastest of the common creatures', text: 'A white wolf with a mane of ice. Its glass is worth the trouble.' },
  kilncrab: { name: 'Kilncrab', where: 'The volcanic region, day and night', strong: 'Armoured, and it spits embers', text: 'A crab of cooled rock with molten seams. The claws are not for show.' },
  snapper: { name: 'Snapper', where: 'Deep salt water, at any hour', strong: 'Fast in the water', text: 'A long blue hunter that goes for swimmers. It cannot follow you into a boat.' },
  ...Object.fromEntries(ROWS.map(([id, name, , , , , , , , , , , strong, text]) => [id, { name, strong, text }])),
  ...Object.fromEntries(WANDER_ROWS.map((r) => [r[0], { name: r[1], where: STORY_ONLY.has(r[0]) ? 'On its throne in the Caldera of the Unmade' : isGreat(r[2]) ? 'Keeps a territory in any country' : 'Any country, by day and by night', strong: r[11], text: r[12] }])),
  ...Object.fromEntries(DENIZEN_ROWS.map((r) => [r[0], { name: r[1], strong: r[13], text: r[14] }])),
  ...Object.fromEntries(REGIONAL_ROWS.map((r) => [r[0], { name: r[1], strong: r[14], text: r[15], ...(REGIONAL_HOURS[r[2]] ? { when: r[2] === 'divine' ? 'by day only, and seldom' : 'only at night, and almost never' } : {}) }])),
};
// What each creature that attacks from a distance throws. The view draws every kind of shot its own
// way (see SHOT_LOOKS in render/characters.js), and some fly faster than others (SHOT_SPEED).
export const SHOTS = {
  spitter: 'spit', kilncrab: 'fire', manticore: 'barb', kitsune: 'foxfire', bloomwyrm: 'pollen', wyvern: 'venom',
  icedrake: 'ice', icewraith: 'ice', dragon: 'fire', phoenix: 'fire', chimera: 'fire', basilisk: 'venom',
  banshee: 'wail', thunderbird: 'bolt', stormcrow: 'bolt', hydra: 'venom',
  moonmoth: 'pollen', stormmare: 'bolt', qilin: 'foxfire', harvestwraith: 'fire', hailstag: 'ice', webmother: 'venom',
  rimewyrm: 'ice', gravedrake: 'venom', cinderwyrm: 'fire', stormgiant: 'bolt', archon: 'fire',
  whitedragon: 'ice', bluedragon: 'bolt', browndragon: 'gale', greendragon: 'venom', firedragon: 'fire',
  // the regional creatures
  hollowowl: 'barb', glassadder: 'venom', cinderhound: 'fire', silkfox: 'foxfire', sandshade: 'wail', magmanewt: 'fire',
  thorndryad: 'barb', thunderram: 'bolt', auroraowl: 'ice', boneweaver: 'venom', dawnhart: 'foxfire', petalseraph: 'pollen',
  sunlion: 'fire', skywarden: 'bolt', starstag: 'ice', pyreseraph: 'fire', solarwyrm: 'fire', gloamwisp: 'wail',
  rootwraith: 'barb', echoserpent: 'wail', starfallen: 'bolt',
};
export const SHOT_SPEED = {
  spit: 6.5, pollen: 6, venom: 7, fire: 8, foxfire: 7.5, wail: 7, ice: 10, barb: 11, bolt: 16,
  boulder: 11, gale: 14, brine: 13,
};

/**
 * Secondary thrown or projected attacks for primarily melee creatures whose physiology or elemental
 * nature permits hitting targets out of melee reach (airborne players, cliff tops, or across water).
 *
 * @type {Record<string, string>}
 */
export const THROW_SHOTS = {
  golem: 'boulder',
  gargoyle: 'boulder',
  troll: 'boulder',
  cyclops: 'boulder',
  mesacolossus: 'boulder',
  behemoth: 'boulder',
  yeti: 'ice',
  jotun: 'ice',
  ifrit: 'fire',
  titan: 'fire',
  leshy: 'barb',
  griffin: 'gale',
  roc: 'gale',
  peryton: 'gale',
  sphinx: 'gale',
  dunevulture: 'gale',
  kraken: 'brine',
  leviathan: 'brine',
  anglerking: 'brine',
  needlequill: 'barb',
  boulderback: 'boulder',
  ridgeogre: 'boulder',
  mossgiant: 'boulder',
  frostwarden: 'ice',
  slagbrute: 'fire',
  buriedking: 'gale',
  winterghost: 'ice',
  nameless: 'boulder',
};

/**
 * Creatures with wings or aerial levitation that can ascend and pursue targets in 3D flight.
 *
 * @type {Set<string>}
 */
export const FLYING_KINDS = new Set([
  'griffin', 'roc', 'peryton', 'sphinx', 'dunevulture', 'gargoyle',
  'manticore', 'wyvern', 'icedrake', 'dragon', 'phoenix', 'thunderbird', 'stormcrow',
  'moonmoth', 'stormmare', 'rimewyrm', 'gravedrake', 'archon', 'bloomwyrm',
  'icewraith', 'banshee', 'harvestwraith', 'whitedragon', 'bluedragon', 'browndragon', 'greendragon', 'firedragon',
  ...REGIONAL_ROWS.filter((r) => r[12].split(' ').includes('fly')).map((r) => r[0]),
]);

/**
 * Returns whether creature `kind` can take flight to pursue elevated or airborne targets.
 *
 * @param {string} kind - Creature identifier in `ENEMY_KINDS`.
 * @returns {boolean} True when the creature has wings or aerial flight capability.
 */
// Every winged boss can fly, but one that guards its pit stays on the floor (guardingBoss in game.js).
// It takes to the air only once it is loose: on a breakout, or when the world crumbles.
export const canFlyKind = (kind) => FLYING_KINDS.has(kind);

/**
 * Returns the secondary thrown projectile type for a melee creature, or `null` if none.
 *
 * @param {string} kind - Creature identifier in `ENEMY_KINDS`.
 * @returns {string|null} Projectile look/speed key from `SHOT_SPEED`.
 */
export const throwShotOf = (kind) => THROW_SHOTS[kind] ?? null;

/**
 * Determines whether creature `kind` has abilities permitting it to engage airborne targets
 * (via primary ranged shots, thrown boulders/elements/gales/brine, or winged 3D flight).
 *
 * @param {string} kind - Creature identifier in `ENEMY_KINDS`.
 * @param {object|null} [spec=null] - Optional creature spec from `ENEMY_KINDS`.
 * @returns {boolean} True when the creature can attack players entering its domain in the air.
 */
export const canAttackAir = (kind, spec = null) => !!(spec?.ranged || SHOTS[kind] || THROW_SHOTS[kind] || canFlyKind(kind));
// the dragon does not spit once: it breathes a fan of fire
export const VOLLEYS = { dragon: 3, hydra: 3, archon: 3, solarwyrm: 3, whitedragon: 3, bluedragon: 3, browndragon: 3, greendragon: 3, firedragon: 3 }; // and the hydra spits once from each head; the archon fans fire as the dragon does

// what hurts the common creatures most, and least
export const COMMON_EDGES = {
  gloomling: { weak: 'ember', resist: 'gloom' }, brute: { weak: 'venom', resist: 'heavy' }, spitter: { weak: 'ember', resist: 'venom' },
  golem: { weak: 'heavy', resist: 'venom' }, frostprowler: { weak: 'ember', resist: 'frost' }, kilncrab: { weak: 'frost', resist: 'ember' },
  snapper: { weak: 'keen', resist: 'frost' },
};
