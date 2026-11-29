// The mythical creatures of Emberglade, three to each kind of country, and what the journal says of
// every creature in the game. They are rare, one abroad at a time, and each keeps to its own biome
// by day and by night. A row is:
//   [id, name, biome, hp, speed, damage, size, weak, resist, tint, flags, loot, strength, lore]
// size: how big it is drawn, against the sculpture as made. They are sized against each other and against
// the player (1.7 tiles tall): a kitsune is a fox, a jotun is five people high, the leviathan is twenty tiles long.
// weak / resist: the weapon enhancement (see enhance.js) that hurts it half as much again, and the
// one it shrugs half of. flags: 'sea' lives in deep salt water and hunts swimmers, 'ranged' keeps
// its distance and spits. loot: [item, min, max, chance] as in enhance.js.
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
  ['bloomwyrm', 'Bloom wyrm', 'blossom', 56, 2.2, 3.5, 1.15, 'ember', 'venom', 0xe274a2, 'ranged', [['flower', 4, 8], ['venom_sac', 1, 2], ['coin', 8, 12]],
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
  ['dragon', 'Fire dragon', 'volcano', 110, 2.4, 5, 2.9, 'frost', 'ember', 0xc2351f, 'ranged', [['emberglass', 4, 6], ['crystal', 2, 3], ['coin', 16, 24]],
    'The strongest creature in the world, and it breathes fire', 'It sleeps on the mountain that burns. Every other creature in this book is afraid of it.'],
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

// Every creature has a tier. Each tier up is twice as hard to bring down as the one below it.
export const TIERS = ['common', 'rare', 'unique', 'legendary', 'mythical', 'absolute'];
export const TIER_NAMES = { common: 'Common', rare: 'Rare', unique: 'Unique', legendary: 'Legendary', mythical: 'Mythical', absolute: 'Absolute' };
export const tierHealth = (tier) => 2 ** TIERS.indexOf(tier);
// The great tiers: creatures that keep territories of their own and come out only for hunts and disasters.
export const GREAT_TIERS = ['legendary', 'mythical', 'absolute'];
export const isGreat = (tier) => GREAT_TIERS.includes(tier);
// The creatures of every night and of the high places, for the record: their health is their own.
export const COMMON_TIERS = { gloomling: 'common', spitter: 'common', snapper: 'common', brute: 'rare', golem: 'rare', frostprowler: 'rare', kilncrab: 'rare' };

// The mythical creatures are true monsters: ten times the health in the table above, and three
// times the size it gives. All of them are of the Mythical tier.
export const MYTHIC_HEALTH = 10, MYTHIC_SIZE = 3;

// What each tier asks of whoever fights it: the level at which it is a fair fight, and how much
// tougher (hp) and harder-hitting (hit) it is than the rows say. A great creature's might is how many
// times its blow lands on the player (never on villagers or walls). The Behemoth is a Mythical of its own.
export const TIER_LEVEL = { common: 1, rare: 10, unique: 60, legendary: 150, mythical: 300, absolute: 1000 };
export const TIER_MIGHT = { common: { hp: 1, hit: 1 }, rare: { hp: 1, hit: 1 }, unique: { hp: 5, hit: 5 }, legendary: { hp: 16, hit: 14 }, mythical: { hp: 35, hit: 30 }, absolute: { hp: 2600, hit: 250 } };
const KIND_MIGHT = { behemoth: { level: 500, hp: 220, hit: 80 } };
export const mightOf = (kind, tier) => KIND_MIGHT[kind] ?? TIER_MIGHT[tier] ?? TIER_MIGHT.common;
// The level a creature is a fair fight at, as the hover tip and the journal show it.
export const levelOf = (kind, tier) => KIND_MIGHT[kind]?.level ?? TIER_LEVEL[tier] ?? 1;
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

// id -> the entry it adds to ENEMY_KINDS (see game.js)
export const MYTHICS = Object.fromEntries(ROWS.map(([id, name, biome, hp, speed, damage, size, weak, resist, tint, flags]) => [id, {
  hp: hp * MYTHIC_HEALTH * mightOf(id, 'mythical').hp, might: mightOf(id, 'mythical').hit, speed, damage, size: size * MYTHIC_SIZE, tint, weak, resist, mythic: true, tier: 'mythical', biome, ...(flags.includes('sea') ? { sea: true } : {}), ...(flags.includes('ranged') ? { ranged: true } : {}),
}]));
export const MYTHIC_LOOT = Object.fromEntries(ROWS.map((r) => [r[0], r[11]]));
// biome -> the three that live there
export const MYTHICS_OF = {};
for (const [id, , biome] of ROWS) (MYTHICS_OF[biome] ??= []).push(id);

// ---- wanderers: one creature to each tier, at home in no one country ----
// They cross the whole map, by day and by night, the lesser ones often and the greatest almost never.
// Health is WANDERER_HEALTH doubled for every tier above Common. A row is:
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
  ['behemoth', 'Behemoth', 'mythical', 1.9, 5.5, 5.5, 'venom', 'heavy', 0x5a4a6a, '', [['hide', 5, 8], ['brute_tusk', 3, 4], ['iron_bar', 3, 5], ['coin', 50, 70]],
    'A hill that walks, with tusks', 'The ground gives warning before it does: a slow tremor, then the trees begin to lean.'],
  ['titan', 'The Unmade Titan', 'absolute', 1.6, 7, 8, 'keen', 'ember', 0x2a2630, '', [['golem_core', 2, 3], ['crystal', 6, 9], ['emberglass', 4, 6], ['rimeglass', 4, 6], ['coin', 120, 160]],
    'Nothing else in the world is its equal', 'Older than the hearths and the keepers both. It was never finished, and it has not forgiven that.'],
];
export const WANDERERS = Object.fromEntries(WANDER_ROWS.map(([id, , tier, speed, damage, size, weak, resist, tint, flags]) => [id, {
  hp: WANDERER_HEALTH * tierHealth(tier) * mightOf(id, tier).hp, might: mightOf(id, tier).hit, speed, damage, size, tint, weak, resist, wanderer: true, tier, ...(flags.includes('ranged') ? { ranged: true } : {}),
}]));
export const WANDERER_LOOT = Object.fromEntries(WANDER_ROWS.map((r) => [r[0], r[10]]));
// tier -> the wanderer of that tier
export const WANDERER_OF = Object.fromEntries(WANDER_ROWS.map((r) => [r[2], r[0]]));
// how often each of the lesser wanderers is the one that turns up, against the others. The greater
// three keep territories and never come by chance.
export const WANDER_ODDS = { common: 42, rare: 26, unique: 15 };

// What the journal says of each creature: { name, where, strong, text }.
export const LORE = {
  gloomling: { name: 'Gloomling', where: 'Anywhere, at night', strong: 'Comes in numbers', text: 'A soot-black imp that hops out of the dark. Daylight burns it away, and it will not come into campfire light.' },
  brute: { name: 'Brute', where: 'Anywhere, at night from day 4', strong: 'Tough, with a heavy blow', text: 'A hunched red beast with tusks. Slow enough to outwalk, if you see it in time.' },
  spitter: { name: 'Spitter', where: 'Anywhere, at night from day 3', strong: 'Spits from six tiles away', text: 'A walking flower that keeps its distance. Close in quickly, or put a wall between you.' },
  golem: { name: 'Golem', where: 'Mountains and Snowy Peaks, day and night', strong: 'Very tough and it hits very hard', text: 'Mossy stone that got up and walked. It guards the high ground and does not sleep.' },
  frostprowler: { name: 'Frostprowler', where: 'The frozen region, day and night', strong: 'The fastest of the common creatures', text: 'A white wolf with a mane of ice. Its glass is worth the trouble.' },
  kilncrab: { name: 'Kilncrab', where: 'The volcanic region, day and night', strong: 'Armoured, and it spits embers', text: 'A crab of cooled rock with molten seams. The claws are not for show.' },
  snapper: { name: 'Snapper', where: 'Deep salt water, at any hour', strong: 'Fast in the water', text: 'A long blue hunter that goes for swimmers. It cannot follow you into a boat.' },
  ...Object.fromEntries(ROWS.map(([id, name, , , , , , , , , , , strong, text]) => [id, { name, strong, text }])),
  ...Object.fromEntries(WANDER_ROWS.map((r) => [r[0], { name: r[1], where: isGreat(r[2]) ? 'Keeps a territory in any country' : 'Any country, by day and by night', strong: r[11], text: r[12] }])),
};
// What each creature that attacks from a distance throws. The view draws every kind of shot its own
// way (see SHOT_LOOKS in render/characters.js), and some fly faster than others (SHOT_SPEED).
export const SHOTS = {
  spitter: 'spit', kilncrab: 'fire', manticore: 'barb', kitsune: 'foxfire', bloomwyrm: 'pollen', wyvern: 'venom',
  icedrake: 'ice', icewraith: 'ice', dragon: 'fire', phoenix: 'fire', chimera: 'fire', basilisk: 'venom',
  banshee: 'wail', thunderbird: 'bolt', stormcrow: 'bolt', hydra: 'venom',
};
export const SHOT_SPEED = { spit: 6.5, pollen: 6, venom: 7, fire: 8, foxfire: 7.5, wail: 7, ice: 10, barb: 11, bolt: 16 };
// the dragon does not spit once: it breathes a fan of fire
export const VOLLEYS = { dragon: 3, hydra: 3 }; // and the hydra spits once from each head

// what hurts the common creatures most, and least
export const COMMON_EDGES = {
  gloomling: { weak: 'ember', resist: 'gloom' }, brute: { weak: 'venom', resist: 'heavy' }, spitter: { weak: 'ember', resist: 'venom' },
  golem: { weak: 'heavy', resist: 'venom' }, frostprowler: { weak: 'ember', resist: 'frost' }, kilncrab: { weak: 'frost', resist: 'ember' },
  snapper: { weak: 'keen', resist: 'frost' },
};
