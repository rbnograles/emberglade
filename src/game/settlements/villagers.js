import { hash2 } from '../../core/noise.js';
import { MYTHICS, WANDERERS, isGreat } from '../creatures/mythics.js';
import { ENEMY_KINDS } from '../simulation/game.js';
import { castleWallPosts, VILLAGE_GUILD_MASTER } from '../../world/settlements/structures.js';
import { STOREY } from '../../world/generation/worldstate.js';
import { floorFor, floorBelow } from '../../world/terrain/floors.js';
import { OBJECTS } from '../../world/features/objects.js';
import { RANKS, castleMight, garrisonPosts, rankLevel, soldierHealth, soldierHit } from './garrison.js';
import { STEPS, dayPart, errandsFor, findPath, patrolRoute, routineFor, tradeTool, villageSites } from './routines.js';
import { exileCityFolk } from '../../world/settlements/exile-city.js';
import { beginningCityFolk, BEGINNING_CITY_KEY } from '../../world/settlements/beginning-city.js';
import { colosseumFolk, COLOSSEUM_PLACE_KEY } from '../../world/features/colosseum.js';
import { TEACHERS } from '../story/teachers.js';

// A villager steps up a little, down a little more, and needs a person's height of room.
const STEP = { up: 0.55, down: 1.05, height: 1.5 };
const NO_WAY_FOR = 120; // seconds a villager leaves be a place they found no way to

const ENEMY_SIZE = (kind) => MYTHICS[kind]?.size ?? 1;

// Villagers: who lives in each village, and what they trade. Everything comes from the world seed,
// so a village always has the same people; only where they are standing this minute is not saved.
// buys: [item, how many they take, coins they pay]. sells: [item, how many you get, coins it costs].
export const ROLES = {
  farmer: {
    title: 'Farmer',
    buys: [['wheat', 4, 2], ['turnip', 3, 2], ['pumpkin', 2, 3], ['egg', 3, 2], ['corn', 3, 3], ['carrot', 3, 2], ['potato', 3, 2], ['tomato', 3, 3]],
    sells: [['bread', 1, 2], ['seeds', 4, 1], ['turnip_seeds', 3, 2], ['pumpkin_seeds', 2, 3], ['carrot_seeds', 3, 2], ['potato_seeds', 3, 2], ['corn_seeds', 3, 3], ['tomato_seeds', 3, 3]],
  },
  hunter: {
    title: 'Hunter',
    buys: [['hide', 2, 3], ['raw_meat', 3, 2], ['feather', 4, 2], ['fleece', 2, 3], ['raw_fish', 3, 2]],
    sells: [['leather', 1, 3], ['cooked_meat', 1, 2], ['fur_coat', 1, 14], ['trail_pack', 1, 18], ['arrow', 8, 3], ['hunting_bow', 1, 10]],
  },
  smith: {
    title: 'Smith',
    buys: [['coal', 6, 2], ['copper_ore', 4, 3], ['iron_ore', 3, 4], ['stone', 10, 2], ['wood', 10, 2]],
    sells: [['copper_bar', 1, 4], ['iron_bar', 1, 8], ['lantern', 1, 12], ['iron_pickaxe', 1, 30]],
  },
  trader: {
    title: 'Trader',
    buys: [['pearl', 1, 6], ['crystal', 1, 5], ['flower', 6, 1], ['berries', 8, 2]],
    sells: [['flask', 1, 6], ['stairs', 8, 3], ['diving_mask', 1, 20], ['glider', 1, 25]],
  },
  cook: {
    title: 'Cook',
    buys: [['egg', 3, 2], ['raw_fish', 3, 2], ['tomato', 3, 3], ['potato', 3, 2], ['corn', 3, 3]],
    sells: [['vegetable_stew', 1, 5], ['roasted_corn', 1, 3], ['baked_potato', 1, 3], ['omelet', 1, 3], ['cooked_fish', 1, 3]],
  },
  carpenter: {
    title: 'Carpenter',
    buys: [['wood', 10, 2], ['stick', 12, 1], ['fiber', 8, 2]],
    sells: [['table', 1, 6], ['chair', 1, 4], ['shelf', 1, 8], ['door', 1, 5], ['window', 2, 5], ['chest', 1, 8]],
  },
  mechanic: {
    title: 'Mechanic',
    buys: [['iron_bar', 1, 6], ['copper_bar', 1, 3], ['coal', 6, 2]],
    sells: [['wheel', 1, 10], ['steering_wheel', 1, 10], ['seat', 1, 10], ['propeller', 1, 18], ['engine', 1, 45]],
  },
  tailor: {
    title: 'Tailor',
    buys: [['fiber', 8, 2], ['fleece', 2, 3], ['leather', 1, 3], ['feather', 4, 2], ['silk_thread', 2, 6]],
    sells: [['woven_bag', 1, 8], ['leather_boots', 1, 10], ['fur_hat', 1, 10], ['leather_tunic', 1, 14], ['large_bag', 1, 40], ['silk_thread', 1, 12], ['rune_vellum', 1, 24], ['sunweave_cloth', 1, 45]],
  },
};
// Castle guards are not one of the village trades: they hold the walls, and their quartermaster's
// stores are open to anyone who brings what the garrison needs.
export const GUARD = {
  title: 'Guard',
  buys: [['bone', 3, 2], ['brute_tusk', 1, 5], ['snapper_fang', 1, 5], ['gloom_shard', 2, 4], ['venom_sac', 1, 4]],
  sells: [['iron_sword', 1, 28], ['copper_helmet', 1, 12], ['copper_chestplate', 1, 16], ['torch', 4, 2], ['arrow', 12, 4], ['longbow', 1, 32]],
};
const ROLE_IDS = Object.keys(ROLES);
ROLES.guard = GUARD;
// Two who trade nothing: a guild master, who keeps the Adventurers' Guild in a castle or a village's hall
// and sets its trials, and a village's Elder, who has long stories that need doing (chain quests).
ROLES.guildmaster = { title: 'Guild master', buys: [], sells: [] };
ROLES.elder = { title: 'Elder', buys: [], sells: [] };
// Hesper tends the ward, hearth, and cabin at her camp.
ROLES.wanderer = { title: 'Seal-watcher', buys: [], sells: [] };
ROLES.exile_broker = { title: 'Exile Pardon Broker', buys: [], sells: [] };
ROLES.exile_questgiver = { title: 'Arch-Confessor of Absolution', buys: [], sells: [] };
ROLES.exile_merchant = {
  title: 'Neutral Quartermaster',
  buys: [['iron_ore', 3, 4], ['copper_ore', 4, 3], ['bone', 3, 2], ['pearl', 1, 6], ['crystal', 1, 5]],
  sells: [['bread', 1, 2], ['cooked_meat', 1, 2], ['arrow', 12, 4], ['flask', 1, 6], ['lantern', 1, 12], ['torch', 4, 2], ['iron_sword', 1, 28], ['longbow', 1, 32]],
};
ROLES.exile_smith = {
  title: 'Sanctuary Master Armorer',
  buys: [['iron_bar', 2, 10], ['silver_bar', 1, 12], ['gold_bar', 1, 18], ['golem_core', 1, 45]],
  sells: [['repair_kit', 1, 16], ['iron_pickaxe', 1, 24], ['silver_sword', 1, 55], ['gold_sword', 1, 80], ['longbow', 1, 40], ['arrow', 20, 6]],
};
ROLES.exile_alchemist = {
  title: 'Sanctuary Apothecary',
  buys: [['flower', 4, 3], ['crystal', 1, 6], ['gloom_shard', 1, 14]],
  sells: [['flask', 1, 5], ['bread', 2, 3], ['cooked_meat', 2, 4], ['lantern', 1, 10], ['torch', 6, 3]],
};
ROLES.exile_innkeeper = {
  title: 'Exile\'s Hearth Innkeeper',
  buys: [['berries', 5, 3], ['raw_meat', 2, 3], ['raw_fish', 2, 4]],
  sells: [['bread', 1, 2], ['cooked_meat', 1, 2], ['vegetable_stew', 1, 5], ['flask', 1, 6]],
};
ROLES.exile_warden = { title: 'Sanctuary Warden', buys: [], sells: [] };
ROLES.exile_citizen = { title: 'Velaris Citizen', buys: [], sells: [] };
ROLES.colosseum_master = { title: 'Arena Master', buys: [], sells: [] };
ROLES.colosseum_challenger = { title: 'Pit Challenger', buys: [], sells: [] };
ROLES.teacher = { title: 'Retired Master', buys: [], sells: [] };
const EXILE_MERCHANT_ROLES = new Set(['exile_merchant', 'exile_smith', 'exile_alchemist', 'exile_innkeeper']);
export const HESPER_ID = 'camp:hesper';
/**
 * How: Places Hesper on a circuit between the cabin, ward plaza and hearth.
 * Why: Her route follows the camp's fixtures when the layout changes.
 * Benefits: Players can meet Hesper beside the places she describes.
 * @param {Object} camp - Generated camp.
 * @returns {Object} Hesper's villager state.
 */
export function hesperOf(camp) {
  const home = { x: camp.hesper.x, z: camp.hesper.z };
  return {
    id: HESPER_ID, name: 'Hesper', role: 'wanderer', guard: false, calm: true, sight: 0, cool: 0, swing: 0, hp: VILLAGER_HP,
    village: "Hesper's camp", place: 'camp', home, x: home.x, z: home.z, dir: 0, moving: false, wait: 0,
    circuit: [[camp.fire.x + 3, camp.fire.z, 'Tending the hearth'], [camp.x + 3, camp.z - 7, 'Working by the cabin'],
      [camp.totem.x - 2, camp.totem.z, 'Checking the ward'], [Math.floor(home.x), Math.floor(home.z), 'Watching the clearing']],
    look: { skin: 0xd9a47a, hair: 0xf2efe6, shirt: 0x2f3d6a, pants: 0x3a3040, style: 'long', accent: 0xe0b04a, extra: ['hood', 'mantle'] },
  };
}
// The harbourmaster of a port: the one soul who lives there. He sets cargo runs to other ports (quests.js)
// and trades in what the sea gives and the boats need.
ROLES.harbourmaster = {
  title: 'Harbourmaster',
  buys: [['raw_fish', 3, 2], ['kelp', 4, 1], ['pearl', 1, 6], ['coral', 2, 3]],
  sells: [['cooked_fish', 1, 3], ['flask', 1, 6], ['torch', 4, 2], ['oar', 1, 6], ['sail', 1, 14], ['tide_pearl', 1, 28], ['cutter_hull', 1, 90], ['galleon_hull', 1, 320], ['cannon', 1, 120]],
};
export const GUILD_HALL = [7, 6]; // where the guild master stands in a castle: in the barracks, by the board
const ELDER_SPOT = [0, 3]; // and the Elder, on the village street south of the square
const GUARD_SIGHT = 9; // tiles: a guard goes for any creature this close to their post
const MILITIA_SIGHT = 15; // a village's militia answer for the whole village
const MILITIA_POSTS = [[-4, 3], [4, -3]]; // where they stand watch, either side of the square
const PATROLS = 2; // and more of the watch walk the streets, day and night
// When a creature strikes the player inside a settlement, its people come to help: every guard within
// RALLY_REACH tiles, and the villagers whose trade puts a weapon in their hands (with that tool),
// for up to RALLY_TIME seconds. A villager's blow, or a hunter's arrow, does this much.
const RALLY_REACH = 40, RALLY_TIME = 20, HELPER_HIT = 1.5, HELPER_ARROW = 2;
// Struck by the player, a villager turns on them, and so does every guard of the place who sees it,
// for ANGER seconds after the last blow (or until the player is ANGER_GONE tiles away). One without a
// tool to hand fights with their fists. Out of a fight they mend at REGEN of their health a second.
const ANGER = 30, ANGER_GONE = 48, FIST_HIT = 1, REGEN = 1 / 20;
// seconds an arrow or a skill aimed at someone at peace can still strike them (Villagers.aimedAt):
// as long as an arrow stays in the air (ARROW_LIFE), and a little over
export const AIM_HOLD = 5;
const HELPERS = { hunter: 'hunting_bow', smith: 'iron_pickaxe', carpenter: 'iron_axe', farmer: 'hoe', mechanic: 'shovel' };
const SITES = new WeakMap(); // settlement -> villageSites(st), read once from its plan
const GUARD_HIT = 4; // damage of one blow
const NAMES = ['Ada', 'Bram', 'Cora', 'Dov', 'Esme', 'Finn', 'Greta', 'Hale', 'Ines', 'Joss', 'Kit', 'Lune', 'Mira', 'Nell', 'Odo', 'Pia', 'Quill', 'Rosa', 'Sten', 'Tess'];
// more names for a castle's archers and townsfolk: a castle is bigger than a village
const MORE_NAMES = ['Aldo', 'Bryn', 'Cael', 'Dara', 'Edda', 'Fen', 'Gil', 'Hana', 'Ivo', 'Jory', 'Kara', 'Lio', 'Maud', 'Noor', 'Orin', 'Penn', 'Rhea', 'Sol', 'Tam', 'Una',
  'Vale', 'Wren', 'Yara', 'Zed', 'Alba', 'Bors', 'Cleo', 'Drew', 'Elric', 'Faye', 'Gwen', 'Hugo',
  // and for the townsfolk of a castle's ward: a castle has more people than names otherwise
  'Ivy', 'Jude', 'Kai', 'Lena', 'Milo', 'Nia', 'Otto', 'Petra', 'Quin', 'Rafe', 'Sage', 'Teo',
  'Ula', 'Vera', 'Wynn', 'Xan', 'Yves', 'Zora', 'Arlo', 'Bea', 'Cass', 'Dax', 'Elin', 'Fitz'];
// Archers keep watch on a castle's wall-walks and shoot whatever comes within sight of them. An
// arrow loosed at the player strikes for this share of the archer's blow, and flies straight: keep moving.
const ARCHER_SIGHT = 18, ARCHER_RELOAD = 1.8, ARCHER_HIT = 2, ARCHER_PACE = 0.8, ARCHER_AT_PLAYER = 0.4;
// The garrison after the player: they run them down from this close, follow them no further than
// the leash from their post, and strike from arm's length.
const HUNT_SIGHT = 30, CHASE_LEASH = 90, SOLDIER_REACH = 1.4, SOLDIER_SWING = 1;
// How each rank looks: [helmet, body, feet] armour, and what is added to the guard's own colours.
export const RANK_LOOK = {
  elite: { shirt: 0x7a2f3a, accent: 0xe0b04a, extra: ['broad_shoulders'] },
  knight: { shirt: 0x2f3d5c, pants: 0x23262e, accent: 0xc0c8d0, extra: ['half_cape', 'broad_shoulders'], height: 'tall' },
  king: { shirt: 0x7a1f3a, pants: 0x2b2440, accent: 0xf2c94c, extra: ['crown_trim', 'fur_mantle', 'brooch'], build: 'broad', height: 'tall' },
};
export const RANK_ARMOR = {
  militia: [0xb8c0c8, 0x8f98a3, 0x5a626c, null],
  soldier: [0xb8c0c8, 0x8f98a3, 0x5a626c, null],
  elite: [0xe2e8ee, 0xc9d1d9, 0x6a737d, null],
  knight: [0x5d6672, 0x4a525c, 0x30363d, null],
  king: [null, 0xe0b04a, 0x6b4a1e, null], // a crown, not a helmet
};
const SKIN = [0xf9dcc4, 0xf2c7a0, 0xd9a47a, 0xb9794f, 0x8a5a3c, 0x5c3a26];
const HAIR = [0x2b2b33, 0x6b3f24, 0xa8743c, 0xe9c545, 0xd9432f, 0xf2efe6];
const SHIRT = { farmer: 0x6a9a4e, hunter: 0x8a5a34, smith: 0x5a6b7a, trader: 0xb0558a, guard: 0x7a2f3a,
  cook: 0xf2efe6, carpenter: 0xc98f3a, mechanic: 0x3f6f96, tailor: 0x8a5ad9, guildmaster: 0x2f4f8f, elder: 0x7a6a9a, harbourmaster: 0x2f6f8a };
const STYLES = ['short', 'long', 'tuft', 'bald'];
const RANGE = 70; // villagers are only kept in mind this close to the player
export const VILLAGER_HP = 6; // what a villager can take before going indoors until morning

/** Builds a peaceful teacher who walks between their grounds and home. */
export function teacherOfHermitage(site, teacher) {
  const home = { x: site.x + 0.5, z: site.z + 3.5 };
  return {
    id: teacher.id,
    name: teacher.name,
    role: 'teacher',
    teacherOf: teacher.pathId,
    guard: false,
    calm: true,
    sight: 0,
    cool: 0,
    swing: 0,
    hp: VILLAGER_HP,
    maxHp: VILLAGER_HP,
    lv: teacher.level,
    village: 'Hermitage of the Kindled Will',
    place: `hermitage:${teacher.pathId}`,
    home,
    x: home.x,
    z: home.z,
    dir: Math.PI,
    moving: false,
    wait: 0,
    circuit: [[4, 2, 'Walking the training grounds'], [0, teacher.pathId === 'hunter' ? 0 : -7, 'Checking the house'], [-4, 0, 'Keeping watch'], [0, 3, 'Resting in the yard']]
      .map(([dx, dz, doing]) => [site.x + dx, site.z + dz, doing]),
    lore: teacher.lore,
    look: { skin: 0xb97852, hair: 0xe8e0cf, shirt: 0x4b294f, pants: 0x29243a, style: 'long', accent: 0xd9b45f, extra: ['mantle'] },
  };
}
const PREY_SIGHT = 12; // tiles: a hunting creature goes for a villager this close, if you are no nearer
const FRIGHT = 6; // tiles: a villager runs from any creature this close

// A member of a garrison, or of a village's militia: their rank, level (lv; `level` is the storey an
// archer stands on), health and the blow they strike the player with. jitter: 0 to 1, from the seed.
function armed(rank, might, jitter, region) {
  const lv = rankLevel(rank, might, jitter, region), hp = soldierHealth(rank, lv);
  return { rank, lv, hp, maxHp: hp, hit: soldierHit(rank, lv) };
}

// The people of one village, at their starting spots. A village also keeps two militia, armed like
// castle guards: they do not trade a craft of their own, and they fight whatever raids the village.
// A castle has its garrison posted about the citadel and the wards (garrisonPosts): soldiers, the
// elite, two knights, the king and the archers. The home region sets their level band.
// Without a known region, use the original rank bands and the supplied start position.
export function villagersOf(st, seed, from = null, region = null) {
  const assignCivilianLevels = (people) => {
    if (region) people.forEach((person, i) => {
      if (person.lv !== undefined) return;
      const roll = hash2(st.x + i, st.z - i, seed + 642);
      person.lv = Math.round(region.min + (region.cap - region.min) * roll * 0.25);
    });
    return people;
  };
  if (st.kind === 'port') {
    // The harbourmaster stays near the gangway.
    const h = hash2(st.x, st.z, seed + 650), home = { x: st.x + st.spots[0][0] + 0.5, z: st.z + st.spots[0][1] + 0.5 };
    return assignCivilianLevels([{
      id: st.key + ':0', name: NAMES[(h * NAMES.length) | 0], role: 'harbourmaster', guard: false, sight: 0, cool: 0, swing: 0, hp: VILLAGER_HP,
      village: st.name, place: st.key, home, x: home.x, z: home.z, dir: Math.PI, moving: false, wait: 0,
      look: { skin: SKIN[(h * 7 * SKIN.length) % SKIN.length | 0], hair: HAIR[(h * 11 * HAIR.length) % HAIR.length | 0], shirt: SHIRT.harbourmaster, pants: 0x3a3040, style: STYLES[(h * 13 * STYLES.length) % STYLES.length | 0] },
    }]);
  }
  const castle = st.kind === 'castle', might = castleMight(st, seed, region ? null : from);
  const spots = castle ? garrisonPosts(st) : [...st.spots, ...MILITIA_POSTS];
  const watch = castle ? castleWallPosts(st) : [];
  const taken = new Set(); // names already given out here: no two neighbours share one
  const names = [...NAMES, ...MORE_NAMES];
  const pick = (i, list, salt) => list[(hash2(st.x + i * 17, st.z - i * 31, seed + salt) * list.length) | 0];
  // the first twenty folk take their names from the short list, as they always have
  const nameFor = (i, list) => {
    let n = names.indexOf(pick(i, list, 321));
    while (taken.has(n)) n = (n + 1) % list.length;
    taken.add(n);
    return names[n];
  };
  const jitter = (i) => hash2(st.x - i * 13, st.z + i * 29, seed + 641);
  const people = spots.map(([dx, dz, rankId], i) => {
    const name = nameFor(i, NAMES);
    const guard = castle || i >= st.spots.length;
    const role = guard ? 'guard' : ROLE_IDS[(i + ((hash2(st.x, st.z, seed + 320) * ROLE_IDS.length) | 0)) % ROLE_IDS.length]; // no two alike
    const home = { x: st.x + dx + 0.5, z: st.z + dz + 0.5 }, rank = castle ? rankId : guard ? 'militia' : null;
    return {
      id: st.key + ':' + i, name, role, guard, sight: castle ? GUARD_SIGHT : MILITIA_SIGHT, cool: 0, swing: 0, hp: VILLAGER_HP, village: st.name, place: st.key,
      home, x: home.x, z: home.z, dir: 0, moving: false, wait: i,
      look: { skin: pick(i, SKIN, 322), hair: pick(i, HAIR, 323), shirt: SHIRT[role], pants: 0x4a3a2c, style: pick(i, STYLES, 324), ...RANK_LOOK[rank] },
      ...(castle ? { castle: st.key } : {}), ...(rank ? armed(rank, might, jitter(i), region) : {}),
    };
  });
  // the archers, each on storey 2 at its post, looking out; their reloads start out of step
  watch.forEach((post, k) => {
    const i = people.length;
    people.push({
      id: st.key + ':' + i, name: nameFor(i, names), role: 'guard', guard: true, archer: true, post, level: post.level, sight: ARCHER_SIGHT,
      cool: ARCHER_RELOAD * ((k * 0.37) % 1), draw: 0, swing: 0, village: st.name, place: st.key, castle: st.key, home: { x: post.x, z: post.z },
      x: post.x, z: post.z, dir: Math.atan2(post.ox, post.oz), moving: false, wait: k % 5,
      look: { skin: pick(i, SKIN, 322), hair: pick(i, HAIR, 323), shirt: SHIRT.guard, pants: 0x4a3a2c, style: pick(i, STYLES, 324) },
      ...armed('soldier', might, jitter(i), region),
    });
  });
  // last of all (so nobody else's id moves): the castle's guild master, or the village's Elder. They
  // keep to their place, to be found again. (A village's guild master comes after its watch, below.)
  const keeper = (role, [dx, dz]) => {
    const i = people.length, home = { x: st.x + dx + 0.5, z: st.z + dz + 0.5 };
    people.push({
      id: st.key + ':' + i, name: nameFor(i, names), role, guard: false, sight: 0, cool: 0, swing: 0, hp: VILLAGER_HP, village: st.name, place: st.key, home, x: home.x, z: home.z, dir: Math.PI, moving: false, wait: 0,
      look: { skin: pick(i, SKIN, 322), hair: role === 'elder' ? 0xf2efe6 : pick(i, HAIR, 323), shirt: SHIRT[role], pants: 0x3a3040, style: role === 'elder' ? 'long' : pick(i, STYLES, 324) },
    });
  };
  if (castle) keeper('guildmaster', GUILD_HALL);
  else keeper('elder', ELDER_SPOT);
  // a castle's townsfolk, who live and trade in its outer ward, no two of a trade (after everyone
  // else, so nobody's id moves). They are not of the garrison: the castle's quarrels are not theirs.
  if (castle) (st.town ?? []).forEach(([dx, dz], k) => {
    const i = people.length, role = ROLE_IDS[(k + ((hash2(st.x, st.z, seed + 330) * ROLE_IDS.length) | 0)) % ROLE_IDS.length];
    const home = { x: st.x + dx + 0.5, z: st.z + dz + 0.5 };
    people.push({
      id: st.key + ':' + i, name: nameFor(i, names), role, guard: false, sight: MILITIA_SIGHT, cool: 0, swing: 0, hp: VILLAGER_HP, village: st.name, place: st.key,
      home, x: home.x, z: home.z, dir: 0, moving: false, wait: k,
      look: { skin: pick(i, SKIN, 322), hair: pick(i, HAIR, 323), shirt: SHIRT[role], pants: 0x4a3a2c, style: pick(i, STYLES, 324) },
    });
  });
  if (castle) return assignCivilianLevels(people);
  // A village's people go about its work through the day (routines.js); and after everyone else (so
  // nobody's id moves) come the watch who walk its streets.
  if (!SITES.has(st)) SITES.set(st, villageSites(st));
  const sites = SITES.get(st), town = { x: st.x, z: st.z, r: st.radius ?? 12 };
  people.forEach((v, k) => {
    if (!v.guard && v.role !== 'elder') Object.assign(v, { day: routineFor(v, sites, k), sites, town });
  });
  for (let k = 0; k < PATROLS; k++) {
    const i = people.length, route = patrolRoute(st, sites, k), start = route[0] ?? { x: st.x, z: st.z };
    const home = { x: start.x + 0.5, z: start.z + 0.5 };
    people.push({
      id: st.key + ':' + i, name: nameFor(i, names), role: 'guard', guard: true, patrol: route, leg: 0, town, sight: MILITIA_SIGHT, cool: 0, swing: 0, village: st.name, place: st.key,
      home, x: home.x, z: home.z, dir: 0, moving: false, wait: k * 2,
      look: { skin: pick(i, SKIN, 322), hair: pick(i, HAIR, 323), shirt: SHIRT.guard, pants: 0x4a3a2c, style: pick(i, STYLES, 324) },
      ...armed('militia', might, jitter(i), region),
    });
  }
  keeper('guildmaster', VILLAGE_GUILD_MASTER); // at the desk of the village's guild hall
  // and, after the guild master (so nobody's id moves), a guard at each way into the village: the
  // watch holds the square within and the roads without
  sites.edge.forEach((end, k) => {
    const i = people.length, home = { x: end.x + 0.5, z: end.z + 0.5 };
    people.push({
      id: st.key + ':' + i, name: nameFor(i, names), role: 'guard', guard: true, gate: true, town, sight: MILITIA_SIGHT, cool: 0, swing: 0, village: st.name, place: st.key,
      home, x: home.x, z: home.z, dir: Math.atan2(end.x - st.x, end.z - st.z), moving: false, wait: k,
      look: { skin: pick(i, SKIN, 322), hair: pick(i, HAIR, 323), shirt: SHIRT.guard, pants: 0x4a3a2c, style: pick(i, STYLES, 324) },
      ...armed('militia', might, jitter(i), region),
    });
  });
  return assignCivilianLevels(people);
}

export class Villagers {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.known = new Set(); // villages whose people are in the list
    this.down = new Map(); // villager id -> the day they come back out, for those a creature has hurt
    this.scan = 0;
    this.clock = 0; // seconds of villagers' life so far, for remembering the ways that were not there
    this.talking = null; // the villager the player is in a conversation with (main.js sets and clears it)
  }

  // A creature has struck the player inside a village or castle: its people come to their aid. The
  // watch and the garrison go for it wherever it is in the place; those whose trade puts a weapon in
  // their hands (HELPERS) join in; the rest keep out of its way. Nobody comes from a castle that
  // wants the player, nor anyone abed.
  rally(foe) {
    const g = this.game, p = g.player, st = g.gen.settlementAt(p.x, p.z);
    if (!st || !g.enemies.includes(foe)) return;
    for (const v of this.list) {
      if (v.place !== st.key || v.archer || v.asleep || v.still || g.law.hostile(v)) continue;
      if (!v.guard && !HELPERS[v.role]) continue;
      if (Math.hypot(v.x - p.x, v.z - p.z) > RALLY_REACH) continue;
      v.rally = foe;
      v.rallyFor = RALLY_TIME;
    }
  }

  // The player has struck one of a place's people: they turn on the player, and so does every guard of
  // the place close enough to see it. Whatever they were about is dropped.
  provoked(v) {
    const anger = (u) => Object.assign(u, { angry: ANGER, path: null, task: null, asleep: false, rally: null });
    anger(v);
    for (const u of this.list) {
      if (u !== v && u.guard && u.place === v.place && Math.hypot(u.x - v.x, u.z - v.z) < (u.sight || MILITIA_SIGHT)) anger(u);
    }
  }

  // The player has loosed an arrow or cast a skill at this one, picked out under the cursor or the
  // crosshair: for a little while what flies their way strikes them as it would a foe (Game.fairGame),
  // and the first blow that lands sets them on the player (provoked). Nothing draws Hesper in.
  aimedAt(v) {
    if (v && !v.calm && this.list.includes(v)) v.aimed = AIM_HOLD;
  }

  // A villager (not a guard: they have defend) who has turned on the player goes for them: with the tool
  // of their trade, a hunter with arrows from a few steps off, anyone else with their fists. Returns
  // false once they have calmed down.
  fightBack(v, dt) {
    const g = this.game, p = g.player;
    if (!(v.angry > 0)) return false;
    if (v.stun > 0) {
      v.stun -= dt; // reeling from the blow
      return true;
    }
    const tool = HELPERS[v.role] ?? null, bow = tool === 'hunting_bow';
    Object.assign(v, { tool, task: null, asleep: false });
    v.cool = Math.max(0, (v.cool ?? 0) - dt);
    const dx = p.x - v.x, dz = p.z - v.z, d = Math.hypot(dx, dz) || 0.001, vy = v.y ?? g.ground(v.x, v.z);
    v.dir = Math.atan2(dx, dz);
    const keep = bow ? 6 : SOLDIER_REACH - 0.2;
    if (d > keep) this.stepToward(v, p.x, p.z, Math.min(d - keep + 0.2, dt * 2.4), true);
    if (v.cool > 0 || Math.abs(p.y - vy) > 2 || !g.canSee(v.x, vy + 1, v.z, p.x, p.y + 1, p.z)) return true;
    if (bow && d < 14) {
      v.cool = 2;
      g.looseAtPlayer({ x: v.x + Math.sin(v.dir) * 0.4, y: vy + 1.35, z: v.z + Math.cos(v.dir) * 0.4 }, 'arrow', HELPER_ARROW);
    } else if (!bow && d <= SOLDIER_REACH) {
      v.cool = SOLDIER_SWING;
      v.swing = 0.3;
      g.hurt((tool ? HELPER_HIT : FIST_HIT) * g.rules.enemyDamage, { x: v.x, z: v.z, soldier: v });
    }
    return true;
  }

  // The creature a villager was called out against, while it lives and the call holds, or null.
  called(v, dt) {
    if (!v.rally) return null;
    v.rallyFor -= dt;
    if (v.rallyFor <= 0 || v.rally.hp <= 0 || !this.game.enemies.includes(v.rally)) return (v.rally = null);
    return v.rally;
  }

  // A villager come to the player's aid: up to the creature and at it with what they work with, or for
  // a hunter, arrows from a few steps off. Returns false once it is over. What they kill is theirs.
  help(v, dt) {
    const g = this.game, foe = this.called(v, dt);
    if (!foe) {
      v.tool = null;
      v.doing = null;
      return false;
    }
    const tool = HELPERS[v.role], bow = tool === 'hunting_bow';
    Object.assign(v, { tool, doing: 'Helping you fight', task: null, asleep: false });
    v.cool = Math.max(0, (v.cool ?? 0) - dt);
    const dx = foe.x - v.x, dz = foe.z - v.z, d = Math.hypot(dx, dz) || 0.001;
    v.dir = Math.atan2(dx, dz);
    const keep = bow ? 6 : 1.2 + Math.max(0, ENEMY_SIZE(foe.kind) - 1) * 0.9;
    if (d > keep) this.stepToward(v, foe.x, foe.z, Math.min(d - keep + 0.2, dt * 2.2));
    const vy = v.y ?? g.ground(v.x, v.z);
    if (v.cool > 0 || !g.canSee(v.x, vy + 1, v.z, foe.x, foe.y + 1, foe.z)) return true;
    if (bow && d < 12) {
      v.cool = 1.8;
      g.looseArrow({ x: v.x + Math.sin(v.dir) * 0.4, y: vy + 1.35, z: v.z + Math.cos(v.dir) * 0.4 }, foe, HELPER_ARROW);
    } else if (!bow && d <= keep + 0.3) {
      v.cool = 1.1;
      v.swing = 0.3;
      const great = isGreat((MYTHICS[foe.kind] ?? WANDERERS[foe.kind])?.tier);
      foe.hp -= HELPER_HIT * (great ? 0.2 : 1);
      foe.struck = (foe.struck ?? 0) + 1;
      foe.stun = Math.max(foe.stun ?? 0, 0.2);
      g.emit('hit', { x: Math.floor(foe.x), z: Math.floor(foe.z), object: 'guard', destroyed: foe.hp <= 0 });
      if (foe.hp <= 0) g.removeEnemy(foe);
    }
    return true;
  }

  // The villager a hunting creature goes for instead of the player: the nearest one in its sight who is
  // closer to it than the player is (`away` tiles off), the armed included, who fight back. Those abed
  // indoors are out of its reach. Once it has someone it keeps after them while they are still in
  // sight and nearer than the player, so it does not turn back and forth between two villagers.
  preyNear(e, away) {
    const can = (v) => !v.calm && !v.asleep && !(Math.abs((v.y ?? e.y) - e.y) >= 3); // nothing troubles Hesper
    const kept = e.prey && this.list.find((v) => v.id === e.prey);
    if (kept && can(kept)) {
      const d = Math.hypot(kept.x - e.x, kept.z - e.z);
      if (d < PREY_SIGHT + 2 && d < away) return kept;
    }
    let best = null, reach = Math.min(away, PREY_SIGHT);
    for (const v of this.list) {
      const d = can(v) ? Math.hypot(v.x - e.x, v.z - e.z) : Infinity;
      if (d < reach) {
        best = v;
        reach = d;
      }
    }
    e.prey = best?.id ?? null;
    return best;
  }

  // A creature's blow lands on a villager. One who has taken too much goes indoors until morning.
  hurt(v, amount) {
    if (v.calm) return;
    const g = this.game;
    v.hp -= amount;
    if (v.guard && !v.archer) v.stun = Math.max(v.stun ?? 0, 0.2); // a blow makes even a soldier reel (defend counts it down)
    g.emit('hit', { x: Math.floor(v.x), z: Math.floor(v.z), object: 'villager', destroyed: false });
    if (v.hp > 0) return;
    this.list.splice(this.list.indexOf(v), 1);
    this.down.set(v.id, g.day + 1);
    g.toast(v.guard ? `${v.name} of ${v.village} is wounded and has fallen back until morning` : `${v.name} of ${v.village} is hurt and has gone indoors until morning`);
  }

  // The player's blow or arrow lands on one of the garrison who is after them: they reel and are
  // shoved back; one beaten goes indoors until morning. Returns true when they were beaten.
  struck(v, amount, kx = 0, kz = 0) {
    const g = this.game;
    v.hp -= amount;
    v.stun = Math.max(v.stun ?? 0, 0.25);
    const nx = v.x + kx * 0.35, nz = v.z + kz * 0.35, floor = v.archer ? null : this.floorAt(v, nx, nz);
    if (floor !== null && !g.blocked(nx, nz, 0.25, true, v.y)) {
      v.x = nx;
      v.z = nz;
      v.y = floor;
    }
    if (v.hp > 0) return false;
    this.list.splice(this.list.indexOf(v), 1);
    this.down.set(v.id, g.day + 1);
    return true;
  }

  // Back to the post after a chase, at a walk.
  returning(v, dt) {
    if (v.archer || Math.hypot(v.home.x - v.x, v.home.z - v.z) < 3) return false;
    v.goal = null;
    if (!this.stepToward(v, v.home.x, v.home.z, dt * 1.6, true)) v.dir += dt; // stuck: look about
    return true;
  }

  // The floor a villager steps to at this spot, or null: a cliff or a low roof stops them.
  floorAt(v, x, z) { return floorFor(this.game.gen.tile(Math.floor(x), Math.floor(z)), v.y ?? this.game.ground(v.x, v.z), STEP); }

  // Run from the nearest creature that has come too close. Returns true while there is one.
  flee(v, dt) {
    const g = this.game;
    let foe = null, best = FRIGHT;
    for (const e of g.enemies) {
      const d = Math.abs(e.y - (v.y ?? e.y)) >= 3 ? Infinity : Math.hypot(e.x - v.x, e.z - v.z);
      if (d < best) {
        foe = e;
        best = d;
      }
    }
    if (!foe) return false;
    this.runFrom(v, foe.x, foe.z, dt);
    return true;
  }

  // A step at a run away from (x, z): straight away, or failing that off to one side.
  runFrom(v, x, z, dt) {
    const g = this.game;
    v.goal = null;
    const away = Math.atan2(v.z - z, v.x - x);
    for (const turn of [0, 0.9, -0.9, 1.6, -1.6]) {
      const nx = v.x + Math.cos(away + turn) * dt * 2.3, nz = v.z + Math.sin(away + turn) * dt * 2.3;
      const floor = this.floorAt(v, nx, nz);
      if (floor === null || g.blocked(nx, nz, 0.25, true, v.y)) continue;
      v.dir = Math.atan2(nx - v.x, nz - v.z);
      v.x = nx;
      v.z = nz;
      v.y = floor;
      v.moving = true;
      break;
    }
    return true;
  }

  // The height a villager stands at: the ground, or the storey of a wall-walk.
  heightOf(v) { return this.game.ground(v.x, v.z) + (v.level ?? 0) * STOREY; }

  // Every villager close enough to talk to.
  around(range = 2.2) {
    const p = this.game.player;
    return this.list.filter((v) => Math.hypot(v.x - p.x, v.z - p.z) <= range && Math.abs((v.y ?? this.game.ground(v.x, v.z)) - p.y) < 1.2);
  }

  // The villager close enough to talk to, or null.
  near(range = 2.2) {
    const p = this.game.player;
    let best = null;
    for (const v of this.list) {
      const d = Math.hypot(v.x - p.x, v.z - p.z);
      if (d <= range && Math.abs((v.y ?? this.game.ground(v.x, v.z)) - p.y) < 1.2) {
        best = v;
        range = d;
      }
    }
    return best;
  }

  /**
   * Executes a single buy/sell trade with a villager or neutral Velaris Quartermaster.
   *
   * How: Blocks regular settlement merchants during an Extreme Bounty Trade Embargo (Levels 6–8),
   * while exempting Velaris's `exile_merchant` (Quartermaster Cassia) so outlaws still have a
   * neutral sanctuary market to restock supplies or raise coins for their Exile Ransom.
   * Why: Makes the Great Exile Pardon City of Velaris a living, genuinely useful neutral haven.
   * Benefits:
   * - Preserves Trade Embargo bite across normal castles/villages while rewarding travel to Velaris.
   *
   * @param {Object} v - Villager entity.
   * @param {'sell'|'buy'} kind - `'sell'` when buying from the NPC; `'buy'` when selling to them.
   * @param {number} index - Offer index in `ROLES[v.role]`.
   * @returns {boolean} True when the trade succeeded.
   */
  trade(v, kind, index) {
    const g = this.game;
    if (g.law?.embargoed && !EXILE_MERCHANT_ROLES.has(v.role)) {
      g.toast(`Trade Embargo (Bounty Lv ${g.law.bountyLevel}): merchants refuse to deal with you! Visit the Great Exile Pardon City of Velaris`);
      return false;
    }
    const offer = ROLES[v.role][kind === 'sell' ? 'sells' : 'buys'][index];
    if (!offer) return false;
    const [item, n, coins] = offer;
    const pay = kind === 'sell' ? ['coin', coins] : [item, n], gain = kind === 'sell' ? [item, n] : ['coin', coins];
    if (!g.inv.has(...pay)) {
      g.toast(kind === 'sell' ? 'Not enough coins' : 'You do not have enough of that');
      return false;
    }
    g.inv.remove(...pay);
    g.give(...gain);
    g.record('trade');
    g.emit('inv');
    return true;
  }

  // One step of `step` tiles toward (gx, gz): straight on if the way is clear, else a little to
  // either side. One of the garrison on the hunt has the keys: a shut door or gate ahead is thrown
  // open. Returns true when they moved.
  stepToward(v, gx, gz, step, keys = false) {
    const g = this.game, a = Math.atan2(gz - v.z, gx - v.x);
    for (const turn of [0, 0.7, -0.7, 1.4, -1.4]) {
      const ux = Math.cos(a + turn), uz = Math.sin(a + turn), nx = v.x + ux * step, nz = v.z + uz * step;
      if (keys && !turn) this.openWay(v.x + ux * 0.6, v.z + uz * 0.6);
      const floor = this.floorAt(v, nx, nz);
      if (floor === null || g.blocked(nx, nz, 0.25, true, v.y)) continue;
      v.dir = Math.atan2(ux, uz);
      v.x = nx;
      v.z = nz;
      v.y = floor;
      v.moving = true;
      return true;
    }
    return false;
  }

  // A shut door or gate on the ground here swings open.
  openWay(x, z) {
    const w = this.game.world, tx = Math.floor(x), tz = Math.floor(z), o = w.get(tx, tz);
    if (!o || o.open === true || !(OBJECTS[o.t]?.door || o.t === 'gate')) return false;
    w.setAt(tx, tz, 0, { ...o, open: true });
    return true;
  }

  // One of the garrison out to get the player, and still in reach of their post: the player, or null.
  quarry(v) {
    const g = this.game, p = g.player;
    if (v.archer || !g.law.hostile(v)) return null;
    if (Math.hypot(p.x - v.home.x, p.z - v.home.z) > CHASE_LEASH || Math.abs(p.y - (v.y ?? p.y)) > 6) return null;
    return v.chase || Math.hypot(p.x - v.x, p.z - v.z) < HUNT_SIGHT ? p : null;
  }

  // A guard's duty: run down the nearest creature that has come near the post, and strike it; and
  // for the garrison of a castle that wants the player, the player too, wherever they run within
  // CHASE_LEASH of the post. Returns true while there is someone to deal with. What a guard kills
  // leaves nothing for the player.
  defend(v, dt) {
    const g = this.game, p = g.player;
    v.cool = Math.max(0, v.cool - dt);
    if (v.stun > 0) {
      v.stun -= dt;
      return true;
    }
    let foe = null, best = v.sight;
    const watch = v.patrol ? v : v.home; // one on patrol keeps an eye about them, not on a post
    for (const e of g.enemies) {
      const d = Math.abs(e.y - (v.y ?? e.y)) >= 3 ? Infinity : Math.hypot(e.x - watch.x, e.z - watch.z);
      if (d < best) {
        foe = e;
        best = d;
      }
    }
    // called out against a creature that struck the player: that one, wherever it is in the place
    foe = this.called(v, dt) ?? foe;
    const quarry = this.quarry(v);
    if (quarry && (!foe || Math.hypot(p.x - v.x, p.z - v.z) < Math.hypot(foe.x - v.x, foe.z - v.z))) foe = quarry;
    v.chase = !!quarry;
    if (!foe) return false;
    const dx = foe.x - v.x, dz = foe.z - v.z, d = Math.hypot(dx, dz) || 0.001;
    v.dir = Math.atan2(dx, dz);
    v.goal = null;
    if (foe === p) {
      const speed = RANKS[v.rank]?.speed ?? 2.6;
      if (d > SOLDIER_REACH - 0.2) this.stepToward(v, p.x, p.z, Math.min(d - SOLDIER_REACH + 0.4, dt * speed), true);
      if (d <= SOLDIER_REACH && v.cool <= 0 && Math.abs(p.y - (v.y ?? p.y)) < 2 && g.canSee(v.x, (v.y ?? p.y) + 1, v.z, p.x, p.y + 1, p.z)) {
        v.cool = SOLDIER_SWING;
        v.swing = 0.3;
        g.hurt(v.hit * g.rules.enemyDamage, { x: v.x, z: v.z, soldier: v });
      }
      return true;
    }
    const near = 1.3 + Math.max(0, (ENEMY_SIZE(foe.kind)) - 1) * 0.9; // a big one is fought from further off
    if (d > near) {
      const step = Math.min(d - near + 0.2, dt * 2.6), nx = v.x + (dx / d) * step, nz = v.z + (dz / d) * step;
      const floor = this.floorAt(v, nx, nz);
      if (floor !== null && !g.blocked(nx, nz, 0.25, true, v.y)) {
        v.x = nx;
        v.z = nz;
        v.y = floor;
        v.moving = true;
      }
    } else if (v.cool <= 0 && g.canSee(v.x, (v.y ?? foe.y) + 1, v.z, foe.x, foe.y + 1, foe.z)) {
      v.cool = 0.8;
      v.swing = 0.3;
      const great = isGreat((MYTHICS[foe.kind] ?? WANDERERS[foe.kind])?.tier);
      foe.hp -= GUARD_HIT * (great ? 0.2 : 1); // a great creature shrugs off most of it (DEFENDER_SHARE in disasters.js)
      foe.struck = (foe.struck ?? 0) + 1;
      foe.stun = Math.max(foe.stun ?? 0, 0.25);
      g.emit('hit', { x: Math.floor(foe.x), z: Math.floor(foe.z), object: 'guard', destroyed: foe.hp <= 0 });
      if (foe.hp <= 0) g.removeEnemy(foe);
    }
    return true;
  }

  // An archer's duty: shoot the nearest creature in sight, drawing the bow while it reloads. With none
  // about, pace a few steps of its stretch of the walk, and stand looking out over the battlements.
  // It never leaves the walk, so it never needs to look where it is going.
  keepWatch(v, dt) {
    const g = this.game, p = g.player, post = v.post;
    v.cool = Math.max(0, v.cool - dt);
    let foe = null, best = v.sight;
    for (const e of g.enemies) {
      const d = Math.hypot(e.x - v.x, e.z - v.z);
      if (d < best && !ENEMY_KINDS[e.kind]?.sea) {
        foe = e;
        best = d;
      }
    }
    // a castle that wants the player: its archers shoot at them as at any creature
    if (g.law.hostile(v) && Math.hypot(p.x - v.x, p.z - v.z) < best && !g.vehicle?.air) foe = p;
    if (foe) {
      v.goal = null;
      v.dir = Math.atan2(foe.x - v.x, foe.z - v.z);
      v.draw = 1 - v.cool / ARCHER_RELOAD;
      if (v.cool > 0) return;
      const from = { x: v.x + Math.sin(v.dir) * 0.4, y: v.y + 1.35, z: v.z + Math.cos(v.dir) * 0.4 };
      // a cliff or a hill in the way: hold the shot and look again in a moment (sight is only
      // checked when about to loose, so thirty archers cost little)
      if (!g.canSee(from.x, from.y, from.z, foe.x, foe.y + 0.5, foe.z) || (foe === p && !g.clearShot(from))) {
        v.cool = 0.4;
        return;
      }
      v.cool = ARCHER_RELOAD;
      v.draw = 0;
      if (foe === p) g.looseAtPlayer(from, 'arrow', v.hit * ARCHER_AT_PLAYER);
      else g.looseArrow(from, foe, ARCHER_HIT);
      return;
    }
    v.draw = Math.max(0, (v.draw ?? 0) - dt * 3);
    // in a conversation with the player: stop and face them
    if (v === this.talking) {
      v.dir = Math.atan2(p.x - v.x, p.z - v.z);
      return;
    }
    if ((v.wait -= dt) > 0) return;
    if (!v.goal) {
      const t = (Math.random() * 2 - 1) * post.reach;
      v.goal = { x: post.x + post.ax * t, z: post.z + post.az * t };
    }
    const dx = v.goal.x - v.x, dz = v.goal.z - v.z, d = Math.hypot(dx, dz);
    if (d < 0.05) {
      v.goal = null;
      v.wait = 2 + Math.random() * 5;
      v.dir = Math.atan2(post.ox, post.oz); // look out while standing
      return;
    }
    const step = Math.min(d, dt * ARCHER_PACE);
    v.x += (dx / d) * step;
    v.z += (dz / d) * step;
    v.dir = Math.atan2(dx, dz);
    v.moving = true;
  }

  // ---- a village's day (routines.js) ----

  // The storey a villager is on (0 the ground), from their height over the ground of their tile. One
  // part way up a staircase counts as below it until they are near its head.
  storeyOf(v) {
    const h = this.game.gen.tile(Math.floor(v.x), Math.floor(v.z)).h;
    return Math.max(0, Math.floor(((v.y ?? h) - h + 0.3) / STOREY));
  }

  // Which way the staircase on this tile and storey rises ([dx, dz]), or null when there is none.
  // Only a full flight counts: half-height castle steps are not climbed from one storey to the next.
  rise(x, z, l) {
    const o = this.game.world.getAt(x, z, l), od = o && OBJECTS[o.t];
    if (!od?.stairs || (od.rise ?? STOREY) < STOREY - 0.01) return null;
    return [[1, 0], [0, 1], [-1, 0], [0, -1]][o.rotation ?? 0];
  }

  // The height a villager going about the village stands at: on a staircase (which may start a storey
  // below the one they count as on, near its head), its slope where they are; upstairs, that storey's
  // floor; else the ground under them. Worked out from where they are, not stepped up to, so a long
  // frame cannot leave them at the foot of the stairs.
  footing(v) {
    const g = this.game, tx = Math.floor(v.x), tz = Math.floor(v.z), s = this.storeyOf(v);
    for (const l of [s, s - 1]) if (l >= 0 && this.rise(tx, tz, l)) return g.stairHeight(v.x, v.z, l);
    if (s > 0 && g.world.getFloor(tx, tz, s)) return g.gen.tile(tx, tz).h + s * STOREY;
    return g.standY(v.x, v.z, v.y ?? g.ground(v.x, v.z));
  }

  // The height a villager stands at on tile (x, z) of storey l, stepping from height fromY, or null
  // where they cannot go: water, a cliff, a storey with no floor, or anything in the way. A shut door
  // or gate is no bar: they open it.
  walkable(v, x, z, l, fromY) {
    const g = this.game, t = v.town;
    if (t && Math.max(Math.abs(x - t.x), Math.abs(z - t.z)) > t.r + 4) return null; // they keep to their village
    const here = g.gen.tile(x, z);
    if (here.water) return null;
    if (l > 0) {
      if (!g.world.getFloor(x, z, l) && !this.rise(x, z, l)) return null;
      const o = g.world.getAt(x, z, l), od = o && OBJECTS[o.t];
      if (od && !od.door && !od.stairs && (od.block || od.solid)) return null;
      return here.h + l * STOREY;
    }
    const y = floorFor(here, fromY, STEP);
    if (y === null) return null;
    const o = g.world.get(x, z);
    if (o && (OBJECTS[o.t]?.door || o.t === 'gate')) return y;
    return g.blocked(x + 0.5, z + 0.5, 0.3, true, y) ? null : y;
  }

  // Where a villager can go from one tile of the way: about the storey it is on, onto a staircase from
  // below or beside it, off its head onto the storey above, or back down it. Its low steps can be
  // crossed sideways, as a landing with the next flight starting from it needs (the timber houses'
  // third storey). A diagonal step is only taken when both tiles beside it are open, so nobody
  // squeezes between two posts.
  stepsFrom(v, n, judge) {
    const out = [], up = this.rise(n.x, n.z, n.l);
    if (up) {
      const [dx, dz] = up;
      const prevStair = n.l > 0 ? this.rise(n.x - dx, n.z - dz, n.l - 1) : null;
      if (prevStair && prevStair[0] === dx && prevStair[1] === dz) {
        out.push({ x: n.x - dx, z: n.z - dz, l: n.l - 1, y: n.y - STOREY, cost: 1.2 });
      } else {
        const low = judge(n.x - dx, n.z - dz, n.l, n.y);
        if (low !== null) out.push({ x: n.x - dx, z: n.z - dz, l: n.l, y: low, cost: 1 });
      }
      const nextStair = this.rise(n.x + dx, n.z + dz, n.l + 1);
      if (nextStair && nextStair[0] === dx && nextStair[1] === dz) {
        out.push({ x: n.x + dx, z: n.z + dz, l: n.l + 1, y: n.y + STOREY, cost: 1.2 });
      } else {
        const high = judge(n.x + dx, n.z + dz, n.l + 1, n.y + STOREY);
        if (high !== null) out.push({ x: n.x + dx, z: n.z + dz, l: n.l + 1, y: high, cost: 1.5 });
      }
      for (const s of [-1, 1]) {
        const x = n.x + dz * s, z = n.z + dx * s, side = this.rise(x, z, n.l) ? null : judge(x, z, n.l, n.y);
        if (side !== null) out.push({ x, z, l: n.l, y: side, cost: 1.3 });
      }
      return out;
    }
    const open4 = {};
    for (const [dx, dz] of STEPS) {
      const x = n.x + dx, z = n.z + dz, foot = this.rise(x, z, n.l), head = n.l > 0 ? this.rise(x, z, n.l - 1) : null;
      if (dx && dz) {
        if (!open4[dx + ',0'] || !open4['0,' + dz] || foot || head) continue;
      } else if (foot) {
        // onto it from below or from either side, never over its high end
        if (foot[0] !== -dx || foot[1] !== -dz) out.push({ x, z, l: n.l, y: n.y, cost: foot[0] === dx && foot[1] === dz ? 1 : 1.3 });
        continue;
      } else if (head) {
        if (head[0] === -dx && head[1] === -dz) out.push({ x, z, l: n.l - 1, y: n.y - STOREY, cost: 1.5 });
        continue;
      }
      const y = judge(x, z, n.l, n.y);
      if (y === null) continue;
      if (!dx || !dz) open4[dx + ',' + dz] = true;
      out.push({ x, z, l: n.l, y, cost: dx && dz ? 1.41 : 1 });
    }
    return out;
  }

  // Set off for the nearest open tile on or beside (tx, tz) on storey task.level. Returns false when
  // there is no way there.
  setOff(v, tx, tz, task) {
    const g = this.game, l = task.level ?? 0;
    // a place they found no way to a little while ago is not looked for again yet: a search that
    // fails looks at every tile it may (a guard's post walled in cost ~50 ms a frame, each round)
    const goal = tx + ',' + tz + ',' + l;
    if ((v.noWay?.get(goal) ?? -Infinity) > this.clock) return false;
    // nobody makes for a tile someone else stands on or is bound for, while there is another
    const taken = new Set();
    for (const u of this.list) {
      if (u === v) continue;
      taken.add(Math.floor(u.x) + ',' + Math.floor(u.z) + ',' + this.storeyOf(u));
      const end = u.path?.[u.path.length - 1];
      if (end) taken.add(end.x + ',' + end.z + ',' + (end.l ?? 0));
    }
    const near = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => ({ x: tx + dx, z: tz + dz, l }));
    const free = near.filter((s) => !taken.has(s.x + ',' + s.z + ',' + l)), goals = free.length ? free : near;
    // each tile is judged once a search (a village is flat enough that the height stepped from rarely matters)
    const judged = new Map(), judge = (x, z, lv, y) => {
      const k = x + ',' + z + ',' + lv + ',' + Math.round(y * 10);
      if (!judged.has(k)) judged.set(k, this.walkable(v, x, z, lv, y));
      return judged.get(k);
    };
    const start = { x: Math.floor(v.x), z: Math.floor(v.z), l: this.storeyOf(v), y: v.y ?? g.ground(v.x, v.z) };
    // a way there looks at a few tiles for each tile of distance (~7 at most, in the City of Beginning):
    // allow plenty more than that, rather than the 3000 a way that is not there would look at
    const limit = Math.min(3000, 400 + 25 * Math.hypot(tx - start.x, tz - start.z));
    const path = findPath(start, goals, (n) => this.stepsFrom(v, n, judge), limit);
    if (!path) {
      (v.noWay ??= new Map()).set(goal, this.clock + NO_WAY_FOR);
      return false;
    }
    v.path = path;
    v.task = { ...task, x: tx, z: tz };
    v.doing = task.going ?? task.doing;
    v.tool = task.carry ?? null;
    v.asleep = false;
    if (!path.length) this.arrive(v); // already there
    return true;
  }

  // What a villager sets about next, for this part of the day: [tile x, tile z, task], or null.
  nextTask(v, part) {
    const day = v.day, sites = v.sites, rnd = Math.random();
    if (v.circuit) {
      const leg = v.leg ?? 0;
      const [x, z, doing] = v.circuit[leg % v.circuit.length];
      v.leg = leg + 1;
      return [x, z, { doing, stay: 3 + rnd * 4 }];
    }
    const any = (list) => list[(Math.random() * list.length) | 0];
    const hearth = sites?.hearth?.[0] ?? v.town;
    // a spot on the square a few steps out from the hearth, turned toward it, each to their own side
    const round = (doing) => {
      const a = Math.random() * Math.PI * 2, r = 2.5 + Math.random() * 1.5;
      return [Math.floor(hearth.x + 0.5 + Math.cos(a) * r), Math.floor(hearth.z + 0.5 + Math.sin(a) * r), { doing, face: hearth, stay: 8 + rnd * 8 }];
    };
    const errand = () => {
      const [kind, doing] = any(errandsFor(sites));
      const s = any(sites[kind]);
      return [s.x, s.z, { doing, going: 'Running an errand', face: s, stay: 4 + rnd * 5 }];
    };
    if (v.patrol) {
      const s = v.patrol[v.leg % v.patrol.length];
      v.leg += 1;
      return s ? [s.x, s.z, { doing: 'On patrol', stay: 1.5 + rnd * 3 }] : null;
    }
    if (part === 'night') {
      if (!day.bed) return null;
      return [day.bed.x, day.bed.z, { doing: 'Asleep', going: 'Heading home', sleep: true, level: day.bed.level ?? 0, face: day.bed, stay: 60 }];
    }
    if (part === 'morning') return errandsFor(sites).length ? errand() : round('Warming at the hearth');
    if (part === 'evening') {
      if (rnd < 0.3 && sites.seat.length) {
        const s = any(sites.seat);
        return [s.x, s.z, { doing: 'Resting', stay: 10 + rnd * 8 }];
      }
      return round('Chatting');
    }
    if (part === 'noon' && rnd < 0.6) return round('Having a meal');
    // at work: mostly at their own trade, now and then the other place it takes them, or an errand
    const where = rnd < 0.72 || !day.side.length ? day.work : rnd < 0.88 ? day.side : null;
    if (!where?.length) return errandsFor(sites).length ? errand() : round('Idling');
    const s = any(where);
    return [s.x, s.z, { doing: day.doing[s.kind], going: 'Off to work', face: s, carry: tradeTool(v.role, s.kind), busy: true, stay: 8 + rnd * 10 }];
  }

  // One step along the way. A shut door or gate ahead is opened, and shut again once they are through.
  // Their height follows the floor under them (standY in tick): the ground, a staircase, a storey.
  walk(v, dt) {
    const g = this.game, wp = v.path[0], tx = wp.x + 0.5, tz = wp.z + 0.5, ground = !(wp.l > 0);
    const o = ground ? g.world.get(wp.x, wp.z) : null, near = Math.hypot(tx - v.x, tz - v.z);
    // the last one through a door shuts it, whoever opened it
    if (o && (OBJECTS[o.t]?.door || o.t === 'gate') && (near < 0.8 || (near < 1.6 && this.openWay(tx, tz)))) v.shut = { x: wp.x, z: wp.z };
    const last = v.path.length === 1, dx = tx - v.x, dz = tz - v.z, d = Math.hypot(dx, dz);
    const step = Math.min(d, dt * (v.patrol ? 1.5 : 1.15));
    if (d > 0.001) {
      const nx = v.x + (dx / d) * step, nz = v.z + (dz / d) * step;
      // something new in the way on the ground (what the player built): look again in a moment. One
      // already caught in something (built round them, or shoved there) may always walk out of it.
      // Upstairs and on the stairs the way was judged tile by tile, and holds.
      const onGround = ground && !this.storeyOf(v) && !this.rise(wp.x, wp.z, 0) && !this.rise(Math.floor(v.x), Math.floor(v.z), 0);
      if (onGround && g.blocked(nx, nz, 0.25, true, v.y) && !g.blocked(v.x, v.z, 0.25, true, v.y)) {
        v.path = null;
        v.wait = 0.5 + Math.random();
        return;
      }
      v.x = nx;
      v.z = nz;
      v.dir = Math.atan2(dx, dz);
      v.moving = true;
    }
    if (d - step > 0.06) return;
    v.path.shift();
    if (last) this.arrive(v);
  }

  // A door they came through is shut once they are clear of it; while someone stands in it, a little later.
  shutBehind(v) {
    const s = v.shut, g = this.game, p = g.player;
    const away = s ? Math.hypot(s.x + 0.5 - v.x, s.z + 0.5 - v.z) : 0;
    if (!s || away < 1.2) return;
    if (away < 6 && (Math.hypot(s.x + 0.5 - p.x, s.z + 0.5 - p.z) < 1.3 || this.list.some((u) => u !== v && Math.hypot(s.x + 0.5 - u.x, s.z + 0.5 - u.z) < 0.9))) return;
    v.shut = null;
    const o = g.world.get(s.x, s.z);
    if (away < 6 && o?.open === true) g.world.setAt(s.x, s.z, 0, { ...o, open: false });
  }

  // There: turn to the work, and stay a while.
  arrive(v) {
    const t = v.task;
    v.path = null;
    if (!t) return;
    v.doing = t.doing;
    v.asleep = !!t.sleep;
    v.wait = t.stay;
    v.beat = 1 + Math.random();
    if (t.face) v.dir = Math.atan2(t.face.x + 0.5 - v.x, t.face.z + 0.5 - v.z);
  }

  // A villager's day: off to their work, a meal at noon, the square in the evening and home to bed at
  // night, with an errand now and then; or for the watch, round their patrol. Each leg is walked by a
  // way found round walls and fences (findPath), at most a couple of ways found each frame.
  live(v, dt) {
    const part = v.circuit ? 'circuit' : v.patrol ? 'patrol' : dayPart(this.game.time);
    this.shutBehind(v);
    if (v.part !== part) {
      // a new part of the day: whatever they were at, or on their way to, is dropped
      v.part = part;
      v.task = null;
      v.path = null;
      v.wait = Math.min(v.wait, Math.random() * 3);
    }
    if (v.path) return this.walk(v, dt);
    if ((v.wait -= dt) > 0) {
      if (v.task?.busy && (v.beat -= dt) <= 0) {
        v.beat = 1.4 + Math.random() * 1.8;
        v.swing = 0.3; // a stroke of the hoe, the hammer or the axe
      }
      if (v.task?.doing === 'Chatting' && (v.beat -= dt) <= 0) {
        v.beat = 3 + Math.random() * 3;
        const other = this.list.find((u) => u !== v && Math.hypot(u.x - v.x, u.z - v.z) < 4 && !u.moving);
        if (other) v.dir = Math.atan2(other.x - v.x, other.z - v.z);
      }
      return;
    }
    if (v.task?.sleep && part === 'night') return void (v.wait = 30); // still abed
    if (this.ways <= 0) return; // the way is found next frame
    this.ways -= 1;
    const next = this.nextTask(v, part);
    if (!next || !this.setOff(v, ...next)) {
      v.task = null;
      v.doing = part === 'night' ? 'Turned in for the night' : null;
      v.wait = 1.5 + Math.random() * 2;
    }
  }

  tick(dt) {
    const g = this.game, p = g.player;
    this.ways = 2; // ways found this frame, shared by everyone
    this.clock += dt;
    this.scan -= dt;
    if (this.scan <= 0) {
      // every second or so: welcome the people of villages coming into range, forget those left behind
      this.scan = 1;
      const here = [...g.gen.settlementsNear(p.x, p.z, RANGE + 150), ...g.gen.portsNear(p.x, p.z, RANGE)]; // 3× villages, castles and ports alike
      const peopleOf = (st) => villagersOf(st, g.seed, p.spawn, g.gen.regionAt(st.x, st.z));
      const keys = new Set(here.map((st) => st.key));
      for (const st of here) {
        if (this.known.has(st.key)) continue;
        this.known.add(st.key);
        const ids = new Set(this.list.map((v) => v.id)); // someone still out on a chase is already here
        this.list.push(...peopleOf(st).filter((v) => !this.down.has(v.id) && !ids.has(v.id)));
      }
      // Hesper, while the player is within reach of her camp
      const camp = g.gen.camp, nearCamp = !!camp && Math.hypot(camp.x + 0.5 - p.x, camp.z + 0.5 - p.z) <= RANGE;
      if (nearCamp) {
        keys.add('camp');
        if (!this.known.has('camp')) {
          this.known.add('camp');
          if (!this.list.some((v) => v.id === HESPER_ID)) {
            const npc = hesperOf(camp);
            npc.lv = g.gen.regionAt(npc.home.x, npc.home.z).min;
            this.list.push(npc);
          }
        }
      }
      // Starter citizens, Elder, Guildmaster & Watch of the City of Beginning (Hesper's Prologue destination)
      const begin = g.gen.beginningCity;
      const nearBegin = !!begin && Math.hypot(begin.x + 0.5 - p.x, begin.z + 0.5 - p.z) <= RANGE + (begin.radius ?? 54) + 20;
      if (nearBegin) {
        keys.add(BEGINNING_CITY_KEY);
        if (!this.known.has(BEGINNING_CITY_KEY)) {
          this.known.add(BEGINNING_CITY_KEY);
          const ids = new Set(this.list.map((v) => v.id));
          for (const npc of beginningCityFolk(begin, g.gen.regionAt(begin.x, begin.z))) {
            if (!ids.has(npc.id)) this.list.push(npc);
          }
        }
      }
      // Neutral Sanctuary citizens of the 5× Star Metropolis Great Exile Pardon City of Velaris (24 NPCs)
      const exile = g.gen.exileCity, nearExile = !!exile && Math.hypot(exile.x + 0.5 - p.x, exile.z + 0.5 - p.z) <= RANGE + (exile.radius ?? 116) + 24;
      if (nearExile) {
        keys.add('exile:velaris');
        if (!this.known.has('exile:velaris')) {
          this.known.add('exile:velaris');
          const ids = new Set(this.list.map((v) => v.id));
          for (const npc of exileCityFolk(exile)) {
            if (!ids.has(npc.id)) this.list.push(npc);
          }
        }
      }
      // Sunken Colosseum resident Arena Master and challengers standing on the pit floor.
      const col = g.gen.colosseum;
      const nearColosseum = !!col && Math.hypot(col.x + 0.5 - p.x, col.z + 0.5 - p.z) <= RANGE + (col.radius ?? 90) + 24;
      if (nearColosseum) {
        keys.add(COLOSSEUM_PLACE_KEY);
        this.known.add(COLOSSEUM_PLACE_KEY);
        const fightingNpcId = g.colosseum?.bout?.npcId ?? null;
        if (fightingNpcId) {
          this.list = this.list.filter((v) => v.id !== fightingNpcId);
        }
        const ids = new Set(this.list.map((v) => v.id));
        for (const npc of colosseumFolk(col)) {
          if (npc.id !== fightingNpcId && !ids.has(npc.id)) this.list.push(npc);
        }
      }
      // Remote Path Teachers appear with their hermitage and remain peaceful outside authored duels.
      for (const site of g.gen.hermitages ?? []) {
        const key = `hermitage:${site.pathId}`;
        const near = Math.hypot(site.x + 0.5 - p.x, site.z + 0.5 - p.z) <= RANGE + (site.radius ?? 14) + 20;
        if (!near) continue;
        keys.add(key);
        if (!this.known.has(key)) {
          this.known.add(key);
          const teacher = TEACHERS.find((entry) => entry.id === site.teacherId || entry.pathId === site.pathId);
          if (teacher && !this.list.some((v) => v.id === teacher.id)) this.list.push(teacherOfHermitage(site, teacher));
        }
      }
      // the hurt come back out once their morning has come
      for (const [id, day] of this.down) {
        if (g.day < day || g.isNight) continue;
        this.down.delete(id);
        const st = here.find((s) => id.startsWith(s.key + ':'));
        const back = st && !this.list.some((v) => v.id === id) && peopleOf(st).find((v) => v.id === id);
        if (back) this.list.push(back);
      }
      for (const key of [...this.known]) {
        if (keys.has(key)) continue;
        this.known.delete(key);
      }
      // the people of places left behind are forgotten, but not those still running the player down or under Royal Command
      this.list = this.list.filter((v) => !v.place || this.known.has(v.place) || v.chase || v.commanded);
    }
    for (const v of this.list) {
      // the floor they stand on, kept every frame: the ground under them may have been dug away or built
      // up. An archer stands on the wall-walk, a built storey the rock beneath knows nothing of.
      const here = g.gen.tile(Math.floor(v.x), Math.floor(v.z));
      // A villager going about the village also climbs its stairs: their feet rest on whatever floor is
      // under them (the ground, a staircase, a storey), as the player's do.
      v.y = v.archer ? this.heightOf(v) : (v.day || v.circuit) ? this.footing(v)
        : floorFor(here, v.y ?? here.h, { up: STEP.up, down: 3.05, height: STEP.height }) ?? floorBelow(here, v.y ?? here.h);
      v.moving = false;
      v.swing = Math.max(0, v.swing - dt);
      if (v.aimed > 0) v.aimed = Math.max(0, v.aimed - dt);
      // anger cools with time since the last blow, or once the player has gone well away
      if (v.angry > 0 && ((v.angry -= dt) <= 0 || Math.hypot(p.x - v.x, p.z - v.z) > ANGER_GONE)) Object.assign(v, { angry: 0, chase: false, tool: null, doing: null });
      // cowed by Conqueror's Will: frozen where they stand, or running from the player, until it passes
      if (v.awed > 0) {
        v.awed -= dt;
        if (v.awedRun) this.runFrom(v, p.x, p.z, dt);
        v.path = null;
        continue;
      }
      if (v.archer) {
        if (!g.isNight && !g.law.hostile(v)) v.hp = v.maxHp ?? VILLAGER_HP;
        this.keepWatch(v, dt);
        continue;
      }
      // NPCs under the King's Royal Command follow, guard, and fight for the player across biomes
      if (v.commanded && g.command) {
        g.command.tickNpc(v, dt);
        continue;
      }
      if (v.guard && this.defend(v, dt)) {
        v.path = null; // a fight or a fright leaves them somewhere else: the way is found afresh
        continue;
      }
      // by day, and out of a fight, they mend a little at a time (not all at once, or nobody could ever
      // be beaten in daylight)
      if (!g.isNight && !(v.angry > 0)) v.hp = Math.min(v.maxHp ?? VILLAGER_HP, v.hp + (v.maxHp ?? VILLAGER_HP) * REGEN * dt);
      if (!v.guard && this.fightBack(v, dt)) {
        v.path = null;
        continue;
      }
      if (v.guard && !v.patrol && this.returning(v, dt)) continue;
      if (!v.guard && v.rally && this.help(v, dt)) {
        v.path = null;
        continue;
      }
      // one upstairs is out of a creature's way, and has no need to run
      if (!v.guard && !v.calm && !this.storeyOf(v) && this.flee(v, dt)) {
        v.path = null;
        continue;
      }
      if (v === this.talking) {
        // in a conversation with the player (a trade, the guild, a story): they stand and face them
        // until it is over. Otherwise they go on with what they were doing, the player or no.
        v.dir = Math.atan2(p.x - v.x, p.z - v.z);
        continue;
      }
      if (v.day || v.patrol || v.circuit) {
        this.live(v, dt);
        continue;
      }
      if ((v.wait -= dt) > 0) continue;
      // one who keeps to their place walks back to it, if a fright moved them, and stays
      if (v.still && Math.hypot(v.x - v.home.x, v.z - v.home.z) < 0.3) continue;
      if (!v.goal) {
        const a = Math.random() * Math.PI * 2, r = v.still ? 0 : Math.random() * 2.5;
        v.goal = { x: v.home.x + Math.cos(a) * r, z: v.home.z + Math.sin(a) * r };
      }
      const dx = v.goal.x - v.x, dz = v.goal.z - v.z, d = Math.hypot(dx, dz);
      if (d < 0.15) {
        v.goal = null;
        v.wait = 1.5 + Math.random() * 4;
        continue;
      }
      const step = Math.min(d, dt * 0.9), nx = v.x + (dx / d) * step, nz = v.z + (dz / d) * step;
      const floor = this.floorAt(v, nx, nz);
      if (floor === null || g.blocked(nx, nz, 0.25, true, v.y)) {
        v.goal = null;
        v.wait = 1;
        continue;
      }
      v.x = nx;
      v.z = nz;
      v.y = floor;
      v.dir = Math.atan2(dx, dz);
      v.moving = true;
    }
  }
}
