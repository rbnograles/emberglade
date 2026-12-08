import { xpToNext } from '../progression/progress.js';
import { bearing } from './quests.js';
import { checkTitleUnlocks } from '../progression/titles.js';
import { LORE, TWELVE_ORDER, LEGENDARY_MIN_LEVEL, DEWHAVEN_BOSS_KIND } from '../creatures/mythics.js';
import { rankIndex } from '../settlements/guild.js';
import { isFeatureUnlocked } from '../progression/unlocks.js';
import { roomNear } from '../creatures/territories.js';
import { ITEMS } from '../equipment/items.js';
import { ownedRequirementCount, carriesKey } from '../progression/goals.js';
import { dewhavenRaidSpot } from '../../world/features/camp.js';

// Story and Exploration: how a world begins, and Hesper's story. In Story the player wakes beside her
// camp; in Exploration somewhere a long walk from it, and the story starts when they find her.
// Survival steps count events in order. The trials read milestones from the player's saved progress.
export const MODES = ['story', 'exploration'];
export const MODE_NAMES = { story: 'Story', exploration: 'Exploration' };
export const MODE_TEXT = {
  story: "Wake beside Hesper's camp, with a task for your first day.",
  exploration: "Wake somewhere in the wild. Hesper's camp is out there; find it to begin the story.",
};
export const STORY_START = 10; // tiles south of the fire a Story player wakes, give or take two
export const EXPLORE_NEAR = 300; // and an Exploration player, between these two distances from it
export const EXPLORE_FAR = 700;
export const SEEN_RANGE = 200; // tiles: the camp's smoke is seen from this far
export const REACH_VILLAGE = 30; // tiles: the city of Stage 3 is found on coming this close
export const RUMOUR_ROUND = 50; // a rumour's distance, to the nearest this many tiles
export const END_COINS = 30; // reward for reporting the City of Beginning
export const END_SHARE = 0.45; // and this much of a level
export const DEWHAVEN_TOTAL_TOTEMS = 5; // 1 at Hesper's house + 4 outlying totems in Dewhaven
export const DEWHAVEN_BOSS_WAKE = 28; // tiles: Duskmaw wakes when the player approaches Duskhollow Totem
export const DEWHAVEN_STAGES = Object.freeze([2, 3, 4]);
export const CITY_STAGE = 5; // index of "The City of Beginning" in ACT_I
export const TRIALS_START = 6; // first Legendary trial stage in ACT_I

/**
 * Scripted Dewhaven ward-totem raid waves triggered during Hesper's Dewhaven missions.
 * Defeating each raid awards physical `dewhaven_totem` items that Hesper instructs the player
 * to place and light at Dewhaven's outer ward pedestals.
 * @type {Readonly<Record<string, { id: string, targetName: string, count: number, kinds: string[], minLv: number, maxLv: number, rewardTotems: number }>>}
 */
export const DEWHAVEN_RAID_PLANS = Object.freeze({
  dewhaven_1: { id: 'dewhaven_1', targetName: 'Dewhaven Outskirts (Raid I)', count: 5, kinds: ['gloomling', 'spitter', 'brute'], minLv: 3, maxLv: 5, rewardTotems: 2 },
  dewhaven_2: { id: 'dewhaven_2', targetName: 'Dewhaven Ridge (Raid II)', count: 6, kinds: ['gloomling', 'spitter', 'brute'], minLv: 5, maxLv: 8, rewardTotems: 1 },
});

// The first thing she says, by how the world began.
export const MEET = {
  story: "There you are. You slept by my fire half a day, and the gloomlings would have had you otherwise. I'm Hesper. I watch for things most people would rather not see coming. Don't ask me what yet. Get warm first.",
  exploration: "You found my smoke, then. Good. Not many walk this far without a reason. I'm Hesper, and I watch for things most people would rather not see coming. Sit. Whatever brought you can wait until you've eaten.",
};

const rank = (id) => ({
  text: `Reach Guild Rank ${id}`,
  met: (g) => g.rules?.enemies === 0 || rankIndex(g.guild?.rank) >= rankIndex(id),
});
const hearth = (id, name) => ({
  text: `Restore ${name}'s Hearth`,
  met: (g) => g.encounters?.restored?.has(id) || g.gen?.restored?.has(id),
});
const delve = (id, name) => ({
  text: `Reach Floor 3 in ${name}`,
  met: (g) => (g.dungeons?.bestFloor?.[id] ?? 0) >= 3 || (g.dungeons?.clears?.[id] ?? 0) > 0,
});
const fortress = (tier, name) => ({
  text: `Claim the banner of ${name}`,
  met: (g) => [...(g.worldStory?.liberated ?? [])].some((key) => g.gen?.fortresses?.get(key)?.tier === tier),
});
const vehicle = (id, name) => ({
  text: `Build a ${name}`,
  met: (g) => g.journal?.items?.has(id) || (g.questlines?.counts?.[`build:${id}`] ?? 0) > 0,
});

/**
 * How: Each trial lists boss slots and milestones that read existing progress.
 * Why: Bosses and milestones can be completed before Hesper assigns the stage.
 * Benefits: A save can resume without repeating a victory or clearing a dungeon again.
 */
export const ACT_I = [
  {
    title: 'First Light',
    steps: [
      { text: 'Speak to Hesper at her camp', need: { 'talk:hesper': 1 }, xp: 5, say: 'Sit, if you like. The fire is warm.' },
      { text: 'Make a campfire and place it before dark', need: { 'place:campfire': 1 }, xp: 10, say: 'The dusk comes earlier every year. Before it comes tonight, make a fire of your own: wood, stone and a little patience. Mine is for me.' },
      { text: 'Live through the night', need: { dawn: 1 }, night: true, xp: 15, say: 'Stay near your fire tonight. Light keeps the gloomlings back. Come dawn, we will see what you are made of.' },
    ],
    close: "You're still here. That's more than most manage on their first night. The gloomlings came to the edge of your light and no further. Remember that: the dark only takes what it can reach.",
  },
  {
    title: 'Fire, Roof, and Bed',
    steps: [
      { text: 'Craft a stone axe and a stone pickaxe', need: { 'craft:stone_axe': 1, 'craft:stone_pickaxe': 1 }, xp: 10, say: 'Hands are good. Tools are better. An axe and a pickaxe; stone will do for now.' },
      { text: 'Build a shelter with 4 walls, a door and a bed', need: { 'place:wall': 4, 'place:door': 1, 'place:bed': 1 }, xp: 15, say: 'A fire keeps the dark off your face. Put up four walls, fit a door and set a bed inside. Then you have a place to rest.' },
      { text: 'Sleep in a bed', need: { sleep: 1 }, xp: 15, say: 'Now lie down in that bed. Sleep. The night is long enough without standing through it.' },
    ],
    close: "A fire, a roof and a bed. That is all a hearth ever was, at the start. Before I send you to the City of Beginning, Dewhaven needs its ward back. My house holds only one of five ward totems — raiders carried the other four out into the hills. Speak to me when you are ready to break their first raid and take two totems back.",
  },
  {
    title: 'The First Ward Raid',
    steps: [
      { text: 'Speak to Hesper to start Dewhaven Raid I', need: { 'talk:hesper': 1 }, xp: 10, startsRaid: 'dewhaven_1', say: "My house holds one ward totem, and it only shields this clearing. Raiders are marching on Dewhaven carrying two stolen ward totems. Speak to me when you are ready — we face the first raid now." },
      { text: 'Repel Dewhaven Raid I to claim 2 Ward Totems', need: { 'raid:dewhaven_1': 1 }, xp: 25, raidId: 'dewhaven_1', say: "Raiders have gathered just outside the clearing! Drive back every last one of them and seize the two Ward Totems they stole." },
      { text: 'Return to Hesper for the totem locations', need: { 'talk:hesper': 1 }, xp: 10, say: "You broke the first raid and recovered two Ward Totems! Come back to my fire and I will show you where to move them." },
      { text: 'Place and light a Ward Totem at Northwatch Pedestal (2/5)', need: { 'totem:totem_1': 1 }, xp: 18, totemId: 'totem_1', say: "Good — you have both Ward Totems in hand. Carry the first out to the Northwatch Pedestal and set it into the stone with F or right-click. Follow the cyan mark on your compass." },
      { text: 'Place and light a Ward Totem at Eastbrook Pedestal (3/5)', need: { 'totem:totem_2': 1 }, xp: 20, totemId: 'totem_2', say: "Northwatch is burning — that is two of five. Now move the second Ward Totem to the Eastbrook Pedestal and light it." },
    ],
    close: "Three of the five totems are burning now — my house, Northwatch, and Eastbrook. You broke their first raid, but another warband still holds the fourth totem.",
  },
  {
    title: 'The Second Ward Raid',
    steps: [
      { text: 'Speak to Hesper to start Dewhaven Raid II', need: { 'talk:hesper': 1 }, xp: 10, startsRaid: 'dewhaven_2', say: "A heavier raid is gathering along the ridge with the fourth Ward Totem. Speak to me when your weapon is ready and we will break them." },
      { text: 'Repel Dewhaven Raid II to claim a Ward Totem', need: { 'raid:dewhaven_2': 1 }, xp: 35, raidId: 'dewhaven_2', say: "The second raid wave is right outside camp! Defeat all six raiders to claim the fourth Ward Totem." },
      { text: 'Return to Hesper for the next totem location', need: { 'talk:hesper': 1 }, xp: 12, say: "Well held! Bring that Ward Totem back to my fire so I can mark where it belongs." },
      { text: 'Place and light the Ward Totem at Westvale Pedestal (4/5)', need: { 'totem:totem_3': 1 }, xp: 22, totemId: 'totem_3', say: "Carry the fourth Ward Totem out to the Westvale Pedestal and light it to push the dusk back." },
    ],
    close: "Four of five totems are awake. Only the Duskhollow Pedestal stays empty — and now we know what took the last totem.",
  },
  {
    title: 'The Fifth Totem',
    steps: [
      { text: 'Speak to Hesper about the fifth totem', need: { 'talk:hesper': 1 }, xp: 10, say: "Come back to my fire. I know whose banner the raiders carried." },
      { text: 'Raid Blackthorn Palisade and claim Dunstan’s banner', need: { 'banner:blackthorn': 1 }, xp: 60, fortressKey: 'fortress:0', say: "Dunstan took the last totem to Blackthorn Palisade. Break his garrison and claim the banner. You’ll find the totem under his colors." },
      { text: 'Place and light the Ward Totem at Duskhollow Pedestal (5/5)', need: { 'totem:totem_4': 1 }, xp: 25, totemId: 'totem_4', say: "The fifth Ward Totem is yours. Set it into the Duskhollow Pedestal to complete the five-totem ward." },
      { text: 'Return to Hesper at her camp', need: { 'talk:hesper': 1 }, xp: 15, say: "All five wards are burning. Come back to my house so we can seal Dewhaven's ward together." },
    ],
    close: "All five totems are burning — the one at my house and the four you won and placed across Dewhaven. The ward holds, and Dewhaven is safe in my keeping again. When you reach level 65, ask me what prowls Duskhollow. For now, walk to the City of Beginning and listen to how its people speak of the evenings.",
  },
  {
    title: 'The City of Beginning',
    steps: [
      { text: 'Travel to {village}, {far} tiles to the {way}', need: { reach: 1 }, xp: 20, say: "{village} lies {far} tiles to the {way}. Go there — every traveller in this country begins their journey within its walls. They'll know my name, though they may not say it kindly." },
      { text: 'Speak to anyone in {village}', need: { 'talk:village': 1 }, xp: 15, say: 'Speak to someone in {village} — Elder Rowan, the Guildmaster, or any citizen. Ask how long the evenings have been drawing in.' },
      { text: 'Go back to Hesper', need: { 'talk:hesper': 1 }, xp: 0, say: 'Well? Come back and tell me what they said.' },
    ],
    close: "So the city feels it too. Take these coins and look for my Watchers' chronicles. Before I can send you farther, I need to know what you'll do when a great beast stands between you and home.",
  },
  {
    title: 'Hearth and Steel', bosses: [['cockatrice']],
    say: "Start with the Cockatrice. The Guild and Briarhart's hearth will stand you in good stead. Seek the Forge teacher and watch for the Iron Company's first dispatches.",
    milestones: [rank('E'), hearth('briarhart', 'Briarhart')],
  },
  {
    title: 'Beasts of the Meadow', bosses: [['manticore'], ['stormmare']],
    say: 'The Manticore and Stormmare hold the meadow. Follow the first Watcher dispatches and see what you can bring back from Ironhollow.',
    milestones: [rank('D'), delve('known:0', 'Ironhollow Bastion')],
  },
  {
    title: 'Into the Blossom', bosses: [['peryton']],
    say: 'The Peryton runs the Blossom Grove. Look for the Loom and Rune teacher when you arrive, and seek out the Beast Hunter when the Guild knows your name.',
    milestones: [rank('C'), fortress(1, 'an Outpost Palisade')],
  },
  {
    title: 'Petals and Spirit-Fire', bosses: [['bloomwyrm'], ['qilin']],
    say: 'Petalveil has been left to tend that hearth alone. Help her. The Bloom Wyrm and Qilin are near, and you will want a boat and a way to glide before this road is done.',
    milestones: [
      hearth('petalveil', 'Petalveil'),
      {
        text: 'Complete a Teacher Trial',
        met: (g) => g.rules?.enemies === 0 || ['forge', 'hunter', 'hearths', 'arcanist', 'vanguard', 'sovereign', 'artisan', 'invocations']
          .some((id) => (g.questlines?.stage?.[id] ?? 0) > 0 || g.trials?.won(id)),
      },
      vehicle('boat', 'Boat'), vehicle('glider', 'Glider'),
    ],
  },
  {
    title: 'Shadows of Autumn', bosses: [['barghest']],
    say: 'Seek Acornback and the Barghest in the autumn woods. The Arcanist and Hearths teachers, Master Kaien, and the Calamity Dungeons lie along this road.',
    milestones: [rank('B'), hearth('acornback', 'Acornback')],
  },
  {
    title: 'Hunger Under the Leaves', bosses: [['wendigo'], ['harvestwraith', 'hydra']],
    say: 'Find the Wendigo and the Harvest Wraith, or hunt the Hydra in its place. Delve into Silvervein and take an Iron Bastion. See the Iron Company through if you can.',
    milestones: [delve('known:1', 'Silvervein Catacombs'), fortress(3, 'an Iron Bastion')],
  },
  {
    title: 'Deep Timber and Vanguard', bosses: [['werewolf']],
    say: 'The Werewolf stalks the pines. Conecrest needs a hand, and the Vanguard and Warlord dispatches will take you farther into the forest.',
    milestones: [rank('A'), hearth('conecrest', 'Conecrest')],
  },
  {
    title: 'Terrors of the Pines', bosses: [['direbear'], ['webmother', 'greendragon']],
    say: 'Face the Dire Bear and the Webmother, or take the Green Dragon in its place. Visit the Sanctum of Ambrel. Master Kaien can teach you to see a blow coming and give you the Will to meet it.',
    milestones: [
      delve('known:2', 'Gilded Sanctum of Ambrel'),
      { text: 'Learn Observation and Armament Will', met: (g) => g.rules?.enemies === 0 || (g.progress?.hakiMastery ?? 0) >= 2 },
    ],
  },
  {
    title: 'Ready for the Twelve',
    steps: [{ text: 'Speak to Hesper at Level 200 or higher', need: { 'talk:hesper': 1 }, say: 'You have walked the trials. Come back when you are ready for what lies beyond them.' }],
  },
];

export const LEGENDARY_TRIALS = ACT_I.flatMap((stage) => stage.bosses ?? []);
export const SEALS_MIN_LEVEL = 200;

// What she tells at the end of Act I. {country}: where the gentlest seal not yet taken lies.
export const ENDING = [
  "They told you the evenings are longer. They don't know why. I do. Sit down; this takes a while.",
  'Before the hearths, before the keepers, something was made and never finished: the Unmade Titan. Those who made it could not end it, so they bound it with twelve seals.',
  "Don't ask me who made it. People will tell you gods did. People swear by gods all day, and not one has ever answered.",
  'Whatever it was meant to be, it was never meant to be what it is. It has not forgiven anyone for that.',
  'Each seal was given to a great creature to guard, the greatest of their kind: the Twelve. As long as the seals hold, the Titan sleeps.',
  "Each seal holds back one piece of it. Its eyes. Its voice. Its hunger. Its walking. The guardians have carried those pieces for an age, and the pieces changed them. Take a seal and you'll see what I mean.",
  'After it was bound, the keepers lit the hearths, to hold the dark back while the seals held the Titan. Every campfire you build is a small copy of theirs.',
  "The seals are failing. That is the dusk you feel. Every year the evenings come a little sooner, and every fifteen days the hearths burn low for a night. The Low Ember, the Watch calls it. That's the night the great creatures get loose.",
  'On that night the wards round their pits go thin. The winged ones fly out and the rest leap the walls. Each one goes for the nearest fire it can smell, a village hearth, then the next, fire to fire, until it reaches a castle.',
  "I've watched those seals longer than you've been alive. I started the Watch for it. There are cairns of mine on roads you haven't walked yet.",
  'And there are people, a choir of fools who call themselves the Unbound, who would break the last of them to see what wakes. They sing about it. They think it will be grateful.',
  'A broken seal binds nothing. If they get to the seals first, there will be nothing left to hold it with.',
  'No lone wanderer can hold back what is coming. You will need people behind you. Walk the Path of the Sovereign: earn the Hero title and the sellswords and adventurers will follow you, and earn the King title and the people of Emberglade will.',
  "Someone has to reach the seals first. I'm too old to walk that far. You are not.",
  "I've marked on your map where the Twelve keep their seals, as near as I can tell. Start with the gentlest: somewhere in {country}.",
];

export class Story {
  constructor(game, mode, saved, seals) {
    this.game = game;
    this.mode = MODES.includes(mode) ? mode : 'exploration';
    const s = saved && typeof saved === 'object' ? saved : {};
    // Legacy save migration: worlds saved before the 3 Dewhaven totem stages were inserted
    // had City of Beginning at day 2 and Twelve Trials starting at day 3.
    const legacyPreTotem = saved && typeof saved === 'object' && s.totemsLit === undefined && Number.isInteger(s.day) && s.day >= 2;
    const rawDay = legacyPreTotem ? Math.min(ACT_I.length - 1, s.day + 3) : s.day;
    this.met = !!s.met;
    this.day = Number.isInteger(rawDay) && rawDay >= 0 && rawDay < ACT_I.length ? rawDay : 0;
    this.step = Number.isInteger(s.step) && s.step >= 0 && s.step < (ACT_I[this.day].steps?.length ?? 0) ? s.step : 0;
    this.progress = Object.fromEntries(Object.entries(s.progress && typeof s.progress === 'object' ? s.progress : {}).filter(([, n]) => Number.isFinite(n)));
    this.fainted = !!s.fainted; // fainted since the night step began
    this.totemsLit = Array.isArray(s.totemsLit)
      ? [...new Set(s.totemsLit.filter((id) => typeof id === 'string'))]
      : (legacyPreTotem || s.done ? ['totem_1', 'totem_2', 'totem_3', 'totem_4'] : []);
    this.dewhavenRaidsWon = Array.isArray(s.dewhavenRaidsWon)
      ? [...new Set(s.dewhavenRaidsWon.filter((id) => typeof id === 'string'))]
      : (legacyPreTotem || s.done ? ['dewhaven_1', 'dewhaven_2'] : []);
    this.blackthornTotem = !!(legacyPreTotem || (s.blackthornTotem ?? (s.dewhavenBossSlain || s.done)));
    this.dewhavenBossSlain = !!(s.dewhavenBossSlain || game.journal?.slain?.[DEWHAVEN_BOSS_KIND]);
    this.duskmawHunt = !!s.duskmawHunt;
    const v = s.village;
    this.village = v && typeof v.key === 'string' && Number.isFinite(v.x) && Number.isFinite(v.z)
      ? { key: v.key, name: String(v.name ?? 'the village'), x: v.x, z: v.z } : null;
    if (this.day === CITY_STAGE) {
      const city = this.beginningCityTarget();
      if (!this.village || city?.key === this.village.key) this.village = city ?? this.village ?? this.nearestVillage();
      if (!this.village) this.step = ACT_I[CITY_STAGE].steps.length - 1;
    }
    this.rumoured = !!s.rumoured;
    this.seen = this.mode === 'story' || !!s.seen;
    this.fresh = !!s.fresh || Number.isFinite(s.opens); // Includes stages waiting for dawn in older saves.
    // Earlier worlds allowed the player to win seals before finishing Hesper's opening quests.
    const hadSeal = Array.isArray(seals?.taken) && seals.taken.some((id) => TWELVE_ORDER.includes(id));
    this.done = !!s.done || hadSeal;
    // Opening arrival scene played once on brand-new worlds; legacy saves that already started skip it
    this.introSeen = s.introSeen !== undefined ? !!s.introSeen : !!(s.met || this.done || (Number.isInteger(s.day) && s.day > 0) || (Number.isInteger(s.step) && s.step > 0));
    this.wait = 0;
  }

  /**
   * Marks the world's opening arrival cutscene as viewed so it does not replay on reload.
   *
   * How: Sets `this.introSeen = true` and emits a `'story'` event with `{ state: 'intro' }`.
   * Why: Keeps opening playback strictly one-time per world save while staying observable by UI/autosave.
   * Benefits:
   * - Clean persistence through `Story.toJSON()` with zero extra top-level save schema keys.
   *
   * @returns {void}
   */
  markIntroSeen() {
    if (this.introSeen) return;
    this.introSeen = true;
    this.game.emit('story', { state: 'intro' });
  }

  get camp() { return this.game.gen.camp; }

  // Keep the zero-based day field in saves. The UI shows it as a stage number.
  get stage() { return ACT_I[this.day]; }

  get current() { return this.done ? null : this.stage.steps?.[this.step] ?? null; }

  /**
   * How: Reads the saved kill journal for any boss in the slot.
   * Why: Alternatives satisfy the same trial and repeated kills never add a second slot.
   * Benefits: The story and tracker use the same check after a reload.
   * @param {string[]} ids
   * @returns {boolean}
   */
  trialDone(ids) {
    return this.game.rules?.enemies === 0 || ids.some((id) => (this.game.journal?.slain?.[id] ?? 0) > 0);
  }

  /**
   * How: Checks the current stage's bosses and parallel milestones.
   * Why: The player can complete the objectives in any order.
   * Benefits: The HUD and quest details both show live progress without a second record of victories.
   * @returns {{text: string, done: boolean}[]}
   */
  trialObjectives() {
    if (this.done || !this.stage.bosses) return [];
    return [
      ...this.stage.bosses.map((ids) => ({
        text: `Defeat ${ids.map((id) => LORE[id].name).join(' or ')}`,
        done: this.trialDone(ids),
      })),
      ...this.stage.milestones.map(({ text, met }) => ({ text, done: !!met(this.game) })),
    ];
  }

  // {village}, {far} and {way}, from the camp to the village of day 3.
  fill(text) {
    const v = this.village, c = this.camp;
    if (!text || !v || !c) return text;
    return text.replaceAll('{village}', v.name).replaceAll('{far}', String(Math.round(Math.hypot(v.x - c.x, v.z - c.z)))).replaceAll('{way}', bearing(c.x, c.z, v.x, v.z));
  }

  // Her tale at the end of the prologue, with the country of the gentlest seal not yet taken.
  ending() {
    const country = this.game.twelve?.nextCountry() ?? 'the places I marked';
    return ENDING.map((line) => line.replaceAll('{country}', country));
  }

  rounded(d) { return Math.max(RUMOUR_ROUND, Math.round(d / RUMOUR_ROUND) * RUMOUR_ROUND); }

  // Something happened that a step may ask for.
  note(key, n = 1) {
    const step = this.current;
    if (!step) return;
    let mapped = key;
    if (!(mapped in step.need) && key.startsWith('craft:')) {
      const def = ITEMS[key.slice(6)];
      if (def?.tool === 'axe' && 'craft:stone_axe' in step.need) mapped = 'craft:stone_axe';
      else if (def?.tool === 'pickaxe' && 'craft:stone_pickaxe' in step.need) mapped = 'craft:stone_pickaxe';
    }
    if (!(mapped in step.need)) return;
    if (this.day === ACT_I.length - 1 && this.game.progress.level < SEALS_MIN_LEVEL) return;
    this.progress[mapped] = Math.min(step.need[mapped], (this.progress[mapped] ?? 0) + n);
    if (Object.entries(step.need).every(([k, want]) => (this.progress[k] ?? 0) >= want)) this.complete();
    else this.game.emit('story', { state: 'progress' });
  }

  /**
   * Auto-completes intro crafting requirements in Hesper's active story step (such as Day 2's
   * stone axe and stone pickaxe) when the player already owns or equips those tools or higher tiers.
   *
   * How: Checks each `craft:*` requirement on `this.current` via `ownedRequirementCount()`,
   * advancing `this.note()` for any already-satisfied entry.
   * Why: Players who already made a stone, copper, iron, or higher-tier axe/pickaxe during
   * Day 1 should not be forced to craft starter duplicates on Day 2.
   * Benefits:
   * - Seamless progression across fresh runs, class starter kits, and loaded saves.
   *
   * @returns {void}
   */
  syncIntroSteps() {
    for (let guard = 0; guard < 20 && !this.done && this.current; guard++) {
      const step = this.current;
      let advanced = false;
      for (const [k, want] of Object.entries(step.need)) {
        if (!k.startsWith('craft:') && !k.startsWith('place:')) continue;
        const cur = this.progress[k] ?? 0;
        if (cur >= want) continue;
        // tools held now, or pieces placed before this step opened (walls built on day 1)
        const done = this.game.goals?.carried(k) ?? 0;
        const owned = k.startsWith('craft:') ? Math.max(done, ownedRequirementCount(this.game, k, ITEMS)) : done;
        if (owned > cur) {
          this.note(k, owned - cur);
          advanced = true;
          break;
        }
      }
      if (!advanced) break;
    }
  }

  /**
   * Fills the goal history of a save made before the history existed, from the story steps
   * already finished.
   *
   * How: Walks every finished step of Act I (all steps of earlier stages, the steps before the
   * current one, or all of them once the story is done) and raises each carried key in
   * `goals.history` to at least the count that step asked for.
   * Why: The guided goals ask for a campfire, a shelter and a bed after Hesper already did. Old
   * saves have no record of that work, so the goals asked for it twice.
   * Benefits:
   * - Old saves skip the same duplicate goals that new saves skip.
   * - Runs once: the history is saved, so the next load does not seed again.
   *
   * @param {import('../progression/goals.js').Goals} goals - The goal tracker to seed.
   * @returns {void}
   */
  seedGoalHistory(goals) {
    const last = this.done ? ACT_I.length : this.day;
    for (let d = 0; d <= Math.min(last, ACT_I.length - 1); d++) {
      const steps = ACT_I[d].steps ?? [];
      const upto = this.done || d < this.day ? steps.length : this.step;
      for (const step of steps.slice(0, upto)) {
        for (const [k, want] of Object.entries(step.need)) {
          if (carriesKey(k)) goals.history[k] = Math.max(goals.history[k] ?? 0, want);
        }
      }
    }
  }

  /**
   * How: Pays the current step's XP and opens the next step or stage.
   * Why: Quest completion controls the story pace.
   * Benefits: The next objective is available as soon as the player finishes the previous one.
   * @returns {void}
   */
  complete() {
    const g = this.game, doneStep = this.current;
    if (!doneStep) return;
    if (doneStep.xp > 0) {
      g.gainXp(doneStep.xp);
      g.toast(`Story objective complete · +${doneStep.xp} XP`);
    }
    this.progress = {};
    if (this.step + 1 < this.stage.steps.length) {
      this.step++;
      if (this.current.night) this.fainted = false;
      g.emit('story', { state: 'step' });
      return;
    }
    if (this.day === ACT_I.length - 1) return void this.finish();
    if (this.day === CITY_STAGE) this.finishFirstFires();
    else this.openNextStage();
  }

  /**
   * How: Advances the stage and resolves the city target on entry to the City of Beginning stage.
   * Why: Stage transitions need no calendar check and carry over any already-completed Dewhaven steps.
   * Benefits: Dewhaven totems, city travel, and trial objectives appear as soon as they are available.
   * @returns {void}
   */
  openNextStage() {
    this.day++;
    this.step = 0;
    this.fresh = true;
    if (this.day === CITY_STAGE) {
      this.village = this.beginningCityTarget() ?? this.nearestVillage();
      if (!this.village) this.step = ACT_I[CITY_STAGE].steps.length - 1;
    }
    this.game.toast(`Act I · Stage ${this.day + 1}/${ACT_I.length} · ${this.stage.title}`);
    this.game.emit('story', { state: 'stage' });
    this.syncIntroSteps();
    this.syncDewhavenSteps();
  }

  /**
   * Returns how many of Dewhaven's 5 ward totems are currently lit (1 at Hesper's house + 0..4 outlying).
   *
   * How: Adds 1 for Hesper's house totem to `this.totemsLit.length`, capped at `DEWHAVEN_TOTAL_TOTEMS`.
   * Why: Keeps the 5-totem narrative consistent across dialogue, HUD, and map trackers.
   * Benefits: Single source of truth for Dewhaven ward restoration state.
   *
   * @returns {number} Count from 1 to 5.
   */
  totemsLitCount() {
    return Math.min(DEWHAVEN_TOTAL_TOTEMS, 1 + this.totemsLit.length);
  }

  /**
   * Looks up one of the 4 outlying Dewhaven ward totems by its ID (`totem_1`..`totem_4`).
   *
   * @param {string} id - Totem identifier.
   * @returns {object|null} Totem descriptor from `game.gen.dewhavenTotems`, or `null`.
   */
  totemById(id) {
    return this.game.gen?.dewhavenTotems?.find((t) => t.id === id) ?? null;
  }

  /**
   * Returns the active Dewhaven totem target for the current story step, if any.
   *
   * @returns {object|null} Active totem descriptor or `null`.
   */
  activeTotemTarget() {
    const id = this.current?.totemId;
    return id ? this.totemById(id) : null;
  }

  /**
   * Automatically satisfies Dewhaven steps already completed earlier by an exploring player.
   *
   * How: Loops while the current step asks for an already-lit totem, already-won raid, or captured banner.
   * Why: Prevents softlocks if a player lights an outlying totem or captures the banner before Hesper assigns that step.
   * Benefits: Exploration and story stay harmonious.
   *
   * @returns {void}
   */
  syncDewhavenSteps() {
    for (let guard = 0; guard < 12 && !this.done && this.current; guard++) {
      const need = this.current.need;
      if (need['banner:blackthorn'] && (this.blackthornTotem || this.game.worldStory?.liberated.has('fortress:0'))) {
        if (!this.blackthornTotem) {
          this.blackthornTotem = true;
          this.grantWardTotems(1);
        }
        this.note('banner:blackthorn');
        continue;
      }
      const litKey = Object.keys(need).find((k) => k.startsWith('totem:') && this.totemsLit.includes(k.slice(6)));
      if (litKey) { this.note(litKey); continue; }
      const raidKey = Object.keys(need).find((k) => k.startsWith('raid:') && this.dewhavenRaidsWon.includes(k.slice(5)));
      if (raidKey) { this.note(raidKey); continue; }
      break;
    }
  }

  /**
   * Returns total outlying ward totems earned so far from Dewhaven Raid I (2), Raid II (1),
   * and Blackthorn Palisade (1), capped at 4.
   *
   * How: Sums fixed totem awards for each won Dewhaven raid and the captured banner.
   * Why: Keeps inventory recovery and save/reload state deterministic with zero drift.
   * Benefits: Players can never lose a required quest totem permanently.
   *
   * @returns {number} Earned outlying totems from 0 to 4.
   */
  earnedTotemTotal() {
    let n = 0;
    if (this.dewhavenRaidsWon.includes('dewhaven_1')) n += DEWHAVEN_RAID_PLANS.dewhaven_1.rewardTotems;
    if (this.dewhavenRaidsWon.includes('dewhaven_2')) n += DEWHAVEN_RAID_PLANS.dewhaven_2.rewardTotems;
    if (this.blackthornTotem) n += 1;
    return Math.min(DEWHAVEN_TOTAL_TOTEMS - 1, n);
  }

  /**
   * Grants `count` physical `dewhaven_totem` items to the player's inventory (or drops overflow
   * at the player's feet if the pack is full).
   *
   * How: Calls `inv.add('dewhaven_totem', count)` directly so it does not double-trigger unrelated
   * collection goals, drops any remainder with `game.dropLoot`, and emits `'inv'`.
   * Why: Gives players tangible Ward Totem items after winning raids and claiming the banner so
   * they can carry and place them where Hesper directs.
   * Benefits:
   * - Never loses totems on a full pack.
   * - Visible in hotbar/inventory with a dedicated voxel totem icon.
   *
   * @param {number} count - Number of `dewhaven_totem` items to grant.
   * @returns {number} Number added directly to inventory.
   */
  grantWardTotems(count) {
    const g = this.game;
    if (!g?.inv || count <= 0) return 0;
    const left = g.inv.add('dewhaven_totem', count);
    const got = count - left;
    if (left > 0 && g.dropLoot) {
      g.dropLoot('dewhaven_totem', left, { x: g.player.x, y: g.player.y, z: g.player.z });
      g.toast(`Pack full: ${left} Dewhaven Ward Totem${left === 1 ? '' : 's'} dropped at your feet.`);
    }
    g.emit('inv');
    return got;
  }

  /**
   * Ensures the player carries every earned, not-yet-placed `dewhaven_totem` item.
   *
   * How: Compares `earnedTotemTotal() - totemsLit.length` against carried `dewhaven_totem`
   * (including cursor) and tops up any missing totems.
   * Why: Protects against lost ground drops, reloads, or older saves migrating into the new flow.
   * Benefits: Guarantees zero softlocks during the Dewhaven 5-totem quest.
   *
   * @returns {number} Current number of unplaced totems the player now holds.
   */
  ensureEarnedTotemItem() {
    const g = this.game;
    if (!g?.inv) return 0;
    const expected = Math.max(0, this.earnedTotemTotal() - this.totemsLit.length);
    const carried = g.inv.count('dewhaven_totem') + (g.cursor?.id === 'dewhaven_totem' ? (g.cursor.n ?? 1) : 0);
    if (carried < expected) this.grantWardTotems(expected - carried);
    return g.inv.count('dewhaven_totem') + (g.cursor?.id === 'dewhaven_totem' ? (g.cursor.n ?? 1) : 0);
  }

  syncWardRadius() {
    const camp = this.camp;
    if (!camp || this.totemsLitCount() !== DEWHAVEN_TOTAL_TOTEMS) return;
    const sites = this.game.gen.dewhavenTotems;
    camp.wardBase = Math.min(camp.h, ...sites.map(site => site.h));
    // Include the full pedestal and space to stand beside it, even on raised ground.
    camp.wardRadius = Math.ceil(Math.max(camp.radius, ...sites.map(site =>
      Math.hypot(site.x - camp.x, site.z - camp.z, site.h + 3 - camp.wardBase) + 4)));
    camp.wardHeight = camp.wardRadius;
  }

  /**
   * Restores lit Dewhaven ward totems at their current pedestals after a save loads.
   *
   * How: Clear saved ward totems at old sites. Restore each lit totem by its story ID.
   * Why: A placement change can move a pedestal after the player lights it.
   * Benefits: Players keep their quest progress and see each lit totem at its current site.
   *
   * @returns {void}
   */
  syncTotemWorldState() {
    const g = this.game;
    if (!g?.world || !g.gen?.dewhavenTotems) return;
    this.syncWardRadius();
    for (const [key, obj] of g.world.over) {
      if (obj?.t !== 'dewhaven_totem' || !obj.fixed) continue;
      if (g.gen.dewhavenTotemMap.get(key)?.id === obj.totemId) continue;
      g.world.over.delete(key);
    }
    for (const t of g.gen.dewhavenTotems) {
      if (!this.totemsLit.includes(t.id)) continue;
      const cur = g.world.get(t.x, t.z);
      if (!cur || cur.t !== 'dewhaven_totem' || !cur.lit) {
        g.world.set(t.x, t.z, { t: 'dewhaven_totem', totemId: t.id, fixed: true, lit: true });
      }
    }
  }

  /**
   * Returns the active Dewhaven objective spot `{ x, z, name, color }` for Compass, 3D Waypoints,
   * and Quest Details, or `null` outside Dewhaven objectives.
   *
   * How: Prioritizes an active story raid location (red), then a pending raid rally at Hesper's
   * camp (orange), then the current target pedestal/Duskmaw site (cyan/purple), then returning
   * to Hesper during Dewhaven stages (gold).
   * Why: Gives players an unmistakable beacon to the active raid wave, Hesper, or pedestal.
   * Benefits: Single source of truth shared by Compass, Waypoints, HUD, and Quest Details.
   *
   * @returns {{ x: number, z: number, name: string, color: string }|null}
   */
  activeObjectiveSpot() {
    if (this.done || !this.met) return null;
    const g = this.game, curRaid = g.raids?.current;
    if (curRaid?.storyRaidId && DEWHAVEN_RAID_PLANS[curRaid.storyRaidId]) {
      return { x: curRaid.x, z: curRaid.z, name: curRaid.targetName, color: '#ff5a4a' };
    }
    const step = this.current;
    if (!step) return null;
    if (step.raidId && this.camp) {
      const rally = dewhavenRaidSpot(g.gen, this.camp, step.raidId);
      return { x: rally.x, z: rally.z, name: DEWHAVEN_RAID_PLANS[step.raidId]?.targetName ?? 'Dewhaven Raid', color: '#ff7a4a' };
    }
    if (step.fortressKey) {
      const fort = g.gen.fortresses.get(step.fortressKey);
      if (fort) return { x: fort.banner.x, z: fort.banner.z, name: fort.name, color: '#ff7a4a' };
    }
    const totem = this.activeTotemTarget();
    if (totem) {
      return {
        x: totem.x + 0.5,
        z: totem.z + 0.5,
        name: totem.name,
        color: '#78e8d8',
      };
    }
    if (DEWHAVEN_STAGES.includes(this.day) && step.need?.['talk:hesper'] && this.camp) {
      return { x: this.camp.x + 0.5, z: this.camp.z + 0.5, name: "Hesper's camp", color: '#ffd24a' };
    }
    return null;
  }

  /**
   * Starts one of the two scripted Dewhaven raids at an open rally point just outside Hesper's camp.
   *
   * How: Resolves a guaranteed non-warded rally point via `dewhavenRaidSpot()`, then launches
   * `game.raids.startStoryRaid()` with the full multi-raider wave and totem reward count.
   * Why: Ensures the player always gets a real multi-enemy raid to win their Ward Totems rather
   * than an empty spawn blocked by Hesper's night camp ward.
   * Benefits:
   * - Cleanly retryable from Hesper or her house ward totem if a raid ever breaches.
   * - Immediately updates Compass and Waypoints to point to the active raid.
   *
   * @param {string} raidId - `'dewhaven_1'` or `'dewhaven_2'`.
   * @param {{ x: number, z: number }|null} [spotOverride=null] - Optional coordinate override.
   * @returns {object|null} Active raid state, or `null` if waived/already won.
   */
  startDewhavenRaid(raidId, spotOverride = null) {
    const plan = DEWHAVEN_RAID_PLANS[raidId];
    if (!plan || this.dewhavenRaidsWon.includes(raidId)) return null;
    const spot = spotOverride
      ? { x: spotOverride.x + 0.5, z: spotOverride.z + 0.5 }
      : dewhavenRaidSpot(this.game.gen, this.camp, raidId);
    return this.game.raids?.startStoryRaid?.({ ...plan, x: spot.x, z: spot.z }) ?? null;
  }

  /**
   * Called by `Raids` when a scripted Dewhaven story raid is repelled.
   * Awards the raid's Ward Totem items and advances Hesper's story step.
   *
   * @param {string} raidId - `'dewhaven_1'` or `'dewhaven_2'`.
   * @returns {void}
   */
  onStoryRaidDefended(raidId) {
    const plan = DEWHAVEN_RAID_PLANS[raidId];
    if (!raidId || !plan) return;
    const firstWin = !this.dewhavenRaidsWon.includes(raidId);
    if (firstWin) {
      this.dewhavenRaidsWon.push(raidId);
      const count = plan.rewardTotems ?? 1;
      this.grantWardTotems(count);
      const label = count === 1 ? '1 Dewhaven Ward Totem' : `${count} Dewhaven Ward Totems`;
      this.game.herald(`Raid defeated! Collected ${label}! Return to Hesper for the ward locations.`);
    }
    this.note(`raid:${raidId}`);
    this.game.emit('story', { state: 'raid_won', raidId });
  }

  /**
   * Wakes and spawns Duskmaw at the Duskhollow Totem site if it has not been permanently defeated yet.
   *
   * How: Checks `this.dewhavenBossSlain`, `journal.slain.duskmaw`, peaceful rules, and existing live
   * `duskmaw` entities before spawning exactly one instance near `totem_4`.
   * Why: Guarantees Duskmaw is strictly a one-of-a-kind boss that never spawns again once defeated.
   * Benefits: Safe to call on approach or totem interaction with zero duplicate spawns.
   *
   * @returns {object|null} The live Duskmaw enemy entity, or `null` if permanently slain or peaceful.
   */
  wakeDewhavenBoss() {
    const g = this.game;
    if (!this.duskmawHunt || g.progress.level < LEGENDARY_MIN_LEVEL || this.dewhavenBossSlain || (g.journal?.slain?.[DEWHAVEN_BOSS_KIND] ?? 0) > 0) return null;
    if (g.rules?.enemies <= 0) return null;
    const existing = g.enemies.find((e) => e.kind === DEWHAVEN_BOSS_KIND && e.hp > 0);
    if (existing) return existing;
    const totem = this.totemById('totem_4');
    if (!totem) return null;
    const spot = roomNear(g, totem.x + 0.5, totem.z + 0.5, DEWHAVEN_BOSS_KIND, 4) ?? [totem.x + 4.5, totem.z + 0.5];
    const e = g.spawnEnemy(spot[0], spot[1], DEWHAVEN_BOSS_KIND);
    if (!e) return null;
    e.home = 'dewhaven:duskmaw';
    e.dewhavenBoss = true;
    g.herald('Duskmaw emerges from the shadows of Duskhollow!');
    g.emit('story', { state: 'duskmaw_wake' });
    return e;
  }

  onDewhavenBossSlain() {
    if (this.dewhavenBossSlain) return;
    this.dewhavenBossSlain = true;
    this.game.toast('Hesper’s Duskhollow Hunt complete. Duskmaw has fallen.');
    this.game.emit('story', { state: 'duskmaw_slain' });
  }

  /**
   * Handles player interaction (`F` or right-click with a Ward Totem) with one of the 4 outlying
   * Dewhaven ward pedestals.
   *
   * How: Verifies the player holds an earned
   * `dewhaven_totem` item (recovering missing earned items via `ensureEarnedTotemItem()`),
   * consumes 1 Ward Totem, swaps the world pedestal to its lit glowing state, fires a ward beam,
   * and advances Hesper's story step.
   * Why: Makes collecting totems from raids and physically placing/lighting them at
   * Hesper's marked Dewhaven locations tactile, visible, and impossible to softlock.
   * Benefits:
   * - Empty pedestals tell players clearly to defeat a Dewhaven raid first if they have no totem.
   * - Placing a totem immediately lights the 3D totem model and advances the 5-totem count.
   *
   * @param {number} tx - Tile X.
   * @param {number} tz - Tile Z.
   * @param {object} obj - World object descriptor (`{ t: 'dewhaven_totem', totemId }`).
   * @returns {boolean} True when the interaction was handled.
   */
  interactTotem(tx, tz, obj) {
    const g = this.game;
    const totem = this.totemById(obj?.totemId) ?? g.gen?.dewhavenTotemMap?.get(`${tx},${tz}`);
    if (!totem) return false;
    const x = tx + 0.5, z = tz + 0.5;

    if (this.totemsLit.includes(totem.id)) {
      g.emit('wardbeam', { x, y: g.ground(x, z), z });
      g.toast(`${totem.name} is burning (${this.totemsLitCount()}/${DEWHAVEN_TOTAL_TOTEMS} Dewhaven totems lit).`);
      return true;
    }

    const available = this.ensureEarnedTotemItem();
    const canPlace = available > 0 || this.earnedTotemTotal() > this.totemsLit.length;
    if (!canPlace) {
      g.toast(`This ward pedestal is empty. Speak to Hesper and defeat a Dewhaven raid to recover a Ward Totem first.`);
      return true;
    }

    if (g.inv.count('dewhaven_totem') > 0) {
      g.inv.remove('dewhaven_totem', 1);
    } else if (g.cursor?.id === 'dewhaven_totem') {
      if ((g.cursor.n ?? 1) <= 1) g.cursor = null;
      else g.cursor.n--;
    }

    this.totemsLit.push(totem.id);
    if (this.totemsLitCount() === DEWHAVEN_TOTAL_TOTEMS) {
      this.syncWardRadius();
      g.toast("All five totems burn. Hesper’s night ward now covers every totem.");
    }
    g.world.set(tx, tz, { t: 'dewhaven_totem', totemId: totem.id, fixed: true, lit: true });
    g.emit('wardbeam', { x, y: g.ground(x, z), z });
    g.emit('inv');
    g.toast(`${totem.name} placed and lit! (${this.totemsLitCount()}/${DEWHAVEN_TOTAL_TOTEMS} Dewhaven totems lit)`);
    this.note(`totem:${totem.id}`);
    this.syncDewhavenSteps();
    g.emit('story', { state: 'totem', totemId: totem.id, lit: this.totemsLitCount() });
    return true;
  }

  /**
   * How: Opens Stage 4 and pays the city report reward.
   * Why: The city report opens World Chronicles before the Legendary hunts.
   * Benefits: Players can claim the city reward once and pursue the parallel stories immediately.
   * @returns {void}
   */
  finishFirstFires() {
    const g = this.game, chroniclesOpen = isFeatureUnlocked(g, 'world_story');
    this.openNextStage();
    g.give('coin', END_COINS);
    g.gainXp(Math.round(xpToNext(g.progress.level) * END_SHARE));
    if (!chroniclesOpen) g.toast('World Chronicles are open. Press J to see them.');
    g.emit('inv');
  }

  /**
   * Resolves the **City of Beginning** as Hesper's Stage 3 destination.
   *
   * How: Reads `this.game.gen.beginningCity` and returns its `{ key, name, x, z, radius }` record
   * so Hesper's Stage 3 steps guide the player directly to its octagonal gates and citizens.
   * Why: Makes visiting the City of Beginning an official milestone of Hesper's Prologue quest.
   * Benefits:
   * - Clean fallback to `nearestVillage()` if an older synthetic test omits `beginningCity`.
   *
   * @returns {{ key: string, name: string, x: number, z: number, radius: number } | null}
   */
  beginningCityTarget() {
    const bc = this.game.gen?.beginningCity;
    return bc ? { key: bc.key, name: bc.name, x: bc.x, z: bc.z, radius: bc.radius } : null;
  }

  nearestVillage() {
    const c = this.camp;
    if (!c) return null;
    for (const r of [600, 1500, 3000]) {
      const near = this.game.gen.settlementsNear(c.x, c.z, r).filter((st) => st.kind === 'village');
      if (!near.length) continue;
      near.sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z));
      return { key: near[0].key, name: near[0].name, x: near[0].x, z: near[0].z, radius: near[0].radius };
    }
    return null;
  }

  finish() {
    const g = this.game;
    this.done = true;
    this.progress = {};
    if (g.disasters && !g.disasters.current) {
      g.disasters.coming = null;
      g.disasters.next = g.day + 5;
    }
    g.twelve?.syncStones();
    checkTitleUnlocks(g);
    g.questlines?.check();
    g.toast('Act II is open. The Twelve Seals are on your map.');
    g.emit('story', { state: 'done' });
  }

  // Dawn counts for First Light if the player survived the night without fainting.
  dawn() {
    if (this.current?.night) {
      if (this.fainted) {
        this.fainted = false;
        this.game.toast('You fainted during the night. Survive the next night.');
      } else this.note('dawn');
    }
  }

  faint() { this.fainted = true; }

  /**
   * How: Checks stored boss victories and milestones as the game updates.
   * Why: Each trial opens the next stage as soon as the player meets its last objective.
   * Benefits: Previously completed objectives count as soon as their stage opens.
   * @returns {void}
   */
  advanceTrials() {
    while (!this.done && this.stage.bosses?.every((ids) => this.trialDone(ids))
      && this.stage.milestones.every(({ met }) => met(this.game))) {
      this.openNextStage();
    }
  }

  // Check trial progress every update. Check for camp smoke and city arrival once a second.
  tick(dt) {
    this.advanceTrials();
    if ((this.wait -= dt) > 0) return;
    this.wait = 1;
    const p = this.game.player, c = this.camp;
    if (!this.seen && c && Math.hypot(c.x + 0.5 - p.x, c.z + 0.5 - p.z) <= SEEN_RANGE) {
      this.seen = true;
      this.game.toast(`A thin line of smoke rises to the ${bearing(p.x, p.z, c.x + 0.5, c.z + 0.5)}`);
      this.game.emit('story', { state: 'seen' });
    }
    const v = this.village;
    const reach = Math.max(REACH_VILLAGE, (v?.radius ?? 0) + 8);
    if (v && this.current?.need.reach && Math.hypot(v.x - p.x, v.z - p.z) <= reach) this.note('reach');
    if (!this.dewhavenBossSlain && this.duskmawHunt && this.game.rules?.enemies > 0) {
      const totem = this.totemById('totem_4');
      if (totem && Math.hypot(totem.x + 0.5 - p.x, totem.z + 0.5 - p.z) <= DEWHAVEN_BOSS_WAKE) {
        this.wakeDewhavenBoss();
      }
    }
    this.syncIntroSteps();
    this.syncDewhavenSteps();
  }

  // Someone has been spoken to. Hesper answers with her words, and after her trials with those of
  // Act II, the Twelve (see twelve.js); anyone else, null.
  talkedTo(v) {
    if (v?.role !== 'wanderer') {
      if (v?.role === 'elder' || v?.role === 'guildmaster') this.game.record?.(`talk:${v.role}`);
      if (v?.role) this.game.worldStory?.note?.(`talk:${v.role}`);
      if (this.village && v?.place === this.village.key) this.note('talk:village');
      return null;
    }
    const hunt = !this.dewhavenBossSlain && this.totemsLitCount() === DEWHAVEN_TOTAL_TOTEMS
      && this.game.progress.level >= LEGENDARY_MIN_LEVEL && this.game.rules?.enemies > 0;
    if (hunt) this.duskmawHunt = true;
    const huntLines = hunt ? ['The Duskhollow Hunt · Tracks like clawed hands circle the old stones. Hunt Duskmaw near Duskhollow on Dewhaven.'] : [];
    this.advanceTrials();
    if (this.done) {
      this.game.worldStory?.note?.('talk:hesper');
      return [...huntLines, ...(this.game.twelve?.talk() ?? this.ending())];
    }
    const first = !this.met;
    const fresh = this.fresh;
    this.met = true;
    this.seen = true;
    this.fresh = false;
    const prevStage = this.day;
    const prevStep = this.current;
    this.note('talk:hesper');
    this.game.worldStory?.note?.('talk:hesper');
    // Launch or retry a scripted Dewhaven raid when Hesper assigns it (or if a raid breached)
    const raidToStart = this.current?.raidId ?? prevStep?.startsRaid;
    if (raidToStart && this.current?.raidId === raidToStart
      && !this.dewhavenRaidsWon.includes(raidToStart)
      && this.game.raids?.current?.storyRaidId !== raidToStart) {
      this.startDewhavenRaid(raidToStart);
    }
    if (DEWHAVEN_STAGES.includes(this.day)) this.ensureEarnedTotemItem();
    const lines = this.done ? this.ending() : this.words(first, fresh || this.day > prevStage);
    if (this.day > prevStage) this.fresh = false;
    return [...huntLines, ...lines];
  }

  // Hesper gives the previous stage's closing line once, then describes the current objective.
  words(first = false, fresh = false) {
    if (this.done) return this.game.twelve?.words() ?? this.ending();
    const out = first ? [MEET[this.mode]] : [];
    const close = ACT_I[this.day - 1]?.close;
    if (fresh && !first && close) out.push(close);
    const say = this.current?.say ?? this.stage.say;
    if (say) out.push(this.fill(say));
    return out;
  }

  // What a villager says of her in Exploration, before she is met; null otherwise.
  rumour(v) {
    const c = this.camp;
    if (this.mode !== 'exploration' || this.met || !c || !v?.home) return null;
    this.rumoured = true;
    const far = this.rounded(Math.hypot(c.x + 0.5 - v.home.x, c.z + 0.5 - v.home.z));
    return `There's an old watcher, Hesper, who keeps a fire about ${far} tiles to the ${bearing(v.home.x, v.home.z, c.x + 0.5, c.z + 0.5)} of here.`;
  }

  // The row the HUD shows over the jobs: { who, what, state }, or null for none.
  hudLine() {
    if (this.done) return this.game.twelve?.hudLine() ?? null;
    const p = this.game.player, c = this.camp;
    if (!this.met) {
      if (!c) return null;
      const d = Math.hypot(c.x + 0.5 - p.x, c.z + 0.5 - p.z);
      if (this.seen) return { who: 'Story', what: ACT_I[0].steps[0].text, state: `${Math.round(d)} m` };
      if (this.rumoured) return { who: 'Rumour', what: `Hesper keeps a camp about ${this.rounded(d)} tiles to the ${bearing(p.x, p.z, c.x + 0.5, c.z + 0.5)}`, state: '' };
      return null;
    }
    const who = `Act I · Stage ${this.day + 1}/${ACT_I.length}`;
    const objectives = this.trialObjectives();
    if (objectives.length) {
      const remaining = objectives.filter(({ done }) => !done);
      return { who, what: remaining[0]?.text ?? this.stage.title, state: `${objectives.length - remaining.length}/${objectives.length}` };
    }
    const step = this.current;
    const want = Object.values(step.need).reduce((a, b) => a + b, 0);
    const have = Object.entries(step.need).reduce((a, [k, n]) => a + Math.min(n, this.progress[k] ?? 0), 0);
    let state = step.need['talk:hesper'] ? 'see Hesper' : step.night ? 'until dawn' : want > 1 ? `${have}/${want}` : '';
    if (!state && step.raidId) {
      const cur = this.game.raids?.current;
      if (cur?.storyRaidId === step.raidId) {
        const alive = this.game.raids.respawn || this.game.enemies.filter((e) => e.raid && e.hp > 0).length;
        state = `${alive} raiders`;
      } else {
        state = 'see Hesper';
      }
    }
    if (!state && step.totemId) {
      const t = this.totemById(step.totemId);
      if (t) state = `${Math.round(Math.hypot(t.x + 0.5 - p.x, t.z + 0.5 - p.z))} m`;
    }
    return { who, what: this.fill(step.text), state };
  }

  // The mark over Hesper: '!' when she has something new to say, '?' when the step is to go back to her.
  mark() {
    if (this.done) return this.game.twelve?.mark() ?? '';
    if (!this.met) return '!';
    if (this.current?.need['talk:hesper']) return '?';
    return this.fresh ? '!' : '';
  }

  // Where the maps and the compass show her camp, once it has been seen.
  campMark() {
    const c = this.camp;
    return this.seen && c ? { x: c.x + 0.5, z: c.z + 0.5 } : null;
  }

  // Where the big map shows her camp at all: as a question mark until it has been seen.
  campPlace() {
    const c = this.camp;
    return c ? { x: c.x + 0.5, z: c.z + 0.5, seen: this.seen } : null;
  }

  toJSON() {
    const { met, day, step, progress, fainted, village, rumoured, seen, fresh, done, introSeen, totemsLit, dewhavenRaidsWon, dewhavenBossSlain } = this;
    return {
      met, day, step, progress: { ...progress }, fainted, village, rumoured, seen, fresh, done, introSeen,
      totemsLit: [...totemsLit], dewhavenRaidsWon: [...dewhavenRaidsWon], dewhavenBossSlain, blackthornTotem: this.blackthornTotem, duskmawHunt: this.duskmawHunt,
    };
  }
}
