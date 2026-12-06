import { xpToNext } from './progress.js';
import { bearing } from './quests.js';
import { checkTitleUnlocks } from './titles.js';
import { LORE, TWELVE_ORDER } from './mythics.js';
import { rankIndex } from './guild.js';
import { isFeatureUnlocked } from './unlocks.js';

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
      { text: 'Build a shelter with 4 walls, a door and a building block', need: { 'place:wall': 4, 'place:door': 1, 'place:floor': 1 }, xp: 15, say: 'A fire keeps the dark off your face. Lay a foundation block, put up four walls and fit a door. Then you have a place to rest.' },
      { text: 'Sleep in a bed', need: { sleep: 1 }, xp: 15, say: 'Now a bed, inside those walls. Sleep. The night is long enough without standing through it.' },
    ],
    close: "A fire, a roof and a bed. That is all a hearth ever was, at the start. Now I want you to walk to the City of Beginning and meet the people of this country. Listen to how they talk about the evenings.",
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
    this.met = !!s.met;
    this.day = Number.isInteger(s.day) && s.day >= 0 && s.day < ACT_I.length ? s.day : 0;
    this.step = Number.isInteger(s.step) && s.step >= 0 && s.step < (ACT_I[this.day].steps?.length ?? 0) ? s.step : 0;
    this.progress = Object.fromEntries(Object.entries(s.progress && typeof s.progress === 'object' ? s.progress : {}).filter(([, n]) => Number.isFinite(n)));
    this.fainted = !!s.fainted; // fainted since the night step began
    const v = s.village;
    this.village = v && typeof v.key === 'string' && Number.isFinite(v.x) && Number.isFinite(v.z)
      ? { key: v.key, name: String(v.name ?? 'the village'), x: v.x, z: v.z } : null;
    if (this.day === 2) {
      const city = this.beginningCityTarget();
      if (!this.village || city?.key === this.village.key) this.village = city ?? this.village ?? this.nearestVillage();
      if (!this.village) this.step = ACT_I[2].steps.length - 1;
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
    if (!step || !(key in step.need)) return;
    if (this.day === ACT_I.length - 1 && this.game.progress.level < SEALS_MIN_LEVEL) return;
    this.progress[key] = Math.min(step.need[key], (this.progress[key] ?? 0) + n);
    if (Object.entries(step.need).every(([k, want]) => (this.progress[k] ?? 0) >= want)) this.complete();
    else this.game.emit('story', { state: 'progress' });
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
    if (this.day === 2) this.finishFirstFires();
    else this.openNextStage();
  }

  /**
   * How: Advances the stage and resolves the city target on entry to Stage 3.
   * Why: Stage transitions need no calendar check.
   * Benefits: City travel and trial objectives appear as soon as they are available.
   * @returns {void}
   */
  openNextStage() {
    this.day++;
    this.step = 0;
    this.fresh = true;
    if (this.day === 2) {
      this.village = this.beginningCityTarget() ?? this.nearestVillage();
      if (!this.village) this.step = ACT_I[2].steps.length - 1;
    }
    this.game.toast(`Act I · Stage ${this.day + 1}/${ACT_I.length} · ${this.stage.title}`);
    this.game.emit('story', { state: 'stage' });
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
    this.advanceTrials();
    if (this.done) {
      this.game.worldStory?.note?.('talk:hesper');
      return this.game.twelve?.talk() ?? this.ending();
    }
    const first = !this.met;
    const fresh = this.fresh;
    this.met = true;
    this.seen = true;
    this.fresh = false;
    const prevStage = this.day;
    this.note('talk:hesper');
    this.game.worldStory?.note?.('talk:hesper');
    const lines = this.done ? this.ending() : this.words(first, fresh || this.day > prevStage);
    if (this.day > prevStage) this.fresh = false;
    return lines;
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
    const state = step.need['talk:hesper'] ? 'see Hesper' : step.night ? 'until dawn' : want > 1 ? `${have}/${want}` : '';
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
    const { met, day, step, progress, fainted, village, rumoured, seen, fresh, done, introSeen } = this;
    return { met, day, step, progress: { ...progress }, fainted, village, rumoured, seen, fresh, done, introSeen };
  }
}
