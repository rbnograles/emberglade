import { xpToNext } from './progress.js';
import { bearing } from './quests.js';
import { checkTitleUnlocks } from './titles.js';

// Story and Exploration: how a world begins, and Hesper's story. In Story the player wakes beside her
// camp; in Exploration somewhere a long walk from it, and the story starts when they find her.
// Her prologue is three story days. Each day is a list of steps done one at a time; a step is done by
// events (as the guided goals are) noted after it became the step in hand. When a day is done the
// next opens at the next dawn, or at once if that day ended with a dawn or a night's sleep.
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
export const REACH_VILLAGE = 30; // tiles: the village of day 3 is found on coming this close
export const RUMOUR_ROUND = 50; // a rumour's distance, to the nearest this many tiles
export const END_COINS = 30; // what the end of the prologue pays
export const END_SHARE = 0.45; // and this much of a level

// The first thing she says, by how the world began.
export const MEET = {
  story: "There you are. You slept by my fire half a day, and the gloomlings would have had you otherwise. I'm Hesper. I watch for things most people would rather not see coming. Don't ask me what yet. Get warm first.",
  exploration: "You found my smoke, then. Good. Not many walk this far without a reason. I'm Hesper, and I watch for things most people would rather not see coming. Sit. Whatever brought you can wait until you've eaten.",
};

/**
 * Hesper's 3-Day Prologue steps, each paired with a balanced XP reward so following Hesper's story
 * moves the player steadily across early levels (Lv 1 → Lv 7+) alongside the guided goals.
 * `{village}`, `{far}` and `{way}` are filled in from the village chosen when day 3 opens.
 */
export const PROLOGUE = [
  {
    steps: [
      { text: 'Speak to Hesper at her camp', need: { 'talk:hesper': 1 }, xp: 5, say: 'Sit, if you like. The fire is warm.' },
      { text: 'Make a campfire and place it before dark', need: { 'place:campfire': 1 }, xp: 10, say: 'The dusk comes earlier every year. Before it comes tonight, make a fire of your own: wood, stone and a little patience. Mine is for me.' },
      { text: 'Live through the night', need: { dawn: 1 }, night: true, xp: 15, say: 'Stay near your fire tonight. Light keeps the gloomlings back. Come dawn, we will see what you are made of.' },
    ],
    close: "You're still here. That's more than most manage on their first night. The gloomlings came to the edge of your light and no further. Remember that: the dark only takes what it can reach. Rest. I'll have more for you at dawn.",
  },
  {
    steps: [
      { text: 'Craft a stone axe and a stone pickaxe', need: { 'craft:stone_axe': 1, 'craft:stone_pickaxe': 1 }, xp: 10, say: 'Hands are good. Tools are better. An axe and a pickaxe; stone will do for now.' },
      { text: 'Build a shelter with 4 walls, a door and a building block', need: { 'place:wall': 4, 'place:door': 1, 'place:floor': 1 }, xp: 15, say: 'A fire keeps the dark off your face. Lay a foundation block, put up four walls and fit a door. Then you have a place to rest.' },
      { text: 'Sleep in a bed', need: { sleep: 1 }, xp: 15, say: 'Now a bed, inside those walls. Sleep. The night is long enough without standing through it.' },
    ],
    close: "A fire, a roof and a bed. That is all a hearth ever was, at the start. Tomorrow I want you to walk to the City of Beginning and meet the people of this country. Listen to how they talk about the evenings.",
  },
  {
    steps: [
      { text: 'Travel to {village}, {far} tiles to the {way}', need: { reach: 1 }, xp: 20, say: "{village} lies {far} tiles to the {way}. Go there — every traveller in this country begins their journey within its walls. They'll know my name, though they may not say it kindly." },
      { text: 'Speak to anyone in {village}', need: { 'talk:village': 1 }, xp: 15, say: 'Speak to someone in {village} — Elder Rowan, the Guildmaster, or any citizen. Ask how long the evenings have been drawing in.' },
      { text: 'Go back to Hesper', need: { 'talk:hesper': 1 }, xp: 0, say: 'Well? Come back and tell me what they said.' },
    ],
  },
];

// What she tells at the end of the prologue. {country}: where the gentlest seal not yet taken lies.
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
  constructor(game, mode, saved) {
    this.game = game;
    this.mode = MODES.includes(mode) ? mode : 'exploration';
    const s = saved && typeof saved === 'object' ? saved : {};
    this.met = !!s.met;
    this.day = Number.isInteger(s.day) && s.day >= 0 && s.day < PROLOGUE.length ? s.day : 0;
    this.step = Number.isInteger(s.step) && s.step >= 0 && s.step < PROLOGUE[this.day].steps.length ? s.step : 0;
    this.progress = Object.fromEntries(Object.entries(s.progress && typeof s.progress === 'object' ? s.progress : {}).filter(([, n]) => Number.isFinite(n)));
    this.opens = Number.isFinite(s.opens) ? s.opens : null; // the game day the day in `day` opens on; null once open
    this.fainted = !!s.fainted; // fainted since the night step began
    const v = s.village;
    this.village = v && typeof v.key === 'string' && Number.isFinite(v.x) && Number.isFinite(v.z) ? { key: v.key, name: String(v.name ?? 'the village'), x: v.x, z: v.z } : null;
    this.rumoured = !!s.rumoured;
    this.seen = this.mode === 'story' || !!s.seen;
    this.fresh = !!s.fresh; // a day has opened that she has not been spoken to about
    this.done = !!s.done;
    // Opening arrival scene played once on brand-new worlds; legacy saves that already started skip it
    this.introSeen = s.introSeen !== undefined ? !!s.introSeen : !!(s.met || s.done || (Number.isInteger(s.day) && s.day > 0) || (Number.isInteger(s.step) && s.step > 0));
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

  // The step in hand, or null while waiting for a dawn or once the prologue is done.
  get current() {
    if (this.done || this.opens !== null) return null;
    return PROLOGUE[this.day]?.steps[this.step] ?? null;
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
    this.progress[key] = Math.min(step.need[key], (this.progress[key] ?? 0) + n);
    if (Object.entries(step.need).every(([k, want]) => (this.progress[k] ?? 0) >= want)) this.complete(key === 'dawn' || key === 'sleep');
    else this.game.emit('story', { state: 'progress' });
  }

  /**
   * Completes the current Prologue step, paying its balanced step XP reward and advancing to the
   * next step, next day, or Prologue completion.
   *
   * How: Grants `doneStep.xp` (when positive) via `game.gainXp()`, announces the step + XP toast,
   * clears per-step progress, and advances `this.step` / `this.day` (opening immediately when
   * finished by `dawn` or `sleep`).
   * Why: Previously Hesper's 8 intermediate Prologue steps gave zero XP, making the story feel
   * unrewarding compared to gathering goals.
   * Benefits:
   * - Every completed Hesper objective visibly advances the player's level toward Journal, Skills,
   *   and Mercenaries unlocks.
   *
   * @param {boolean} [byDawn=false] - True when completed by surviving dawn or sleeping.
   * @returns {void}
   */
  complete(byDawn = false) {
    const g = this.game, steps = PROLOGUE[this.day].steps, doneStep = steps[this.step];
    const stepXp = doneStep?.xp ?? 0;
    if (stepXp > 0) g.gainXp(stepXp);
    g.toast(`Story: ${this.fill(doneStep.text)}, done${stepXp > 0 ? ` (+${stepXp} XP)` : ''}`);
    this.progress = {};
    this.step++;
    if (this.step < steps.length) {
      if (steps[this.step].night) this.fainted = false;
      g.emit('story', { state: 'step' });
      return;
    }
    if (this.day === PROLOGUE.length - 1) return void this.finish();
    this.day++;
    this.step = 0;
    this.opens = byDawn ? g.day : g.day + 1;
    if (byDawn) this.openDay();
    else g.emit('story', { state: 'rest' });
  }

  // A new day of the story opens. Day 3 sends the player to the City of Beginning (falling back to nearest village).
  openDay() {
    this.opens = null;
    this.fresh = true;
    this.progress = {};
    if (this.day === 2) {
      this.village = this.beginningCityTarget() ?? this.nearestVillage();
      if (!this.village) this.step = PROLOGUE[2].steps.length - 1; // none anywhere near: straight back to her
    }
    this.game.toast(`Story, day ${this.day + 1}: ${this.fill(this.current.text)}`);
    this.game.emit('story', { state: 'day' });
  }

  /**
   * Resolves the **City of Beginning** as Hesper's Day 3 quest destination.
   *
   * How: Reads `this.game.gen.beginningCity` and returns its `{ key, name, x, z, radius }` record
   * so Hesper's Day 3 steps guide the player directly to its octagonal gates and citizens.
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
    // Give the player breathing room before the first Creature Breakout warning after Hesper's reveal
    if (g.disasters && !g.disasters.coming && !g.disasters.current) {
      g.disasters.next = Math.max(g.disasters.next, g.day + 5);
    }
    g.give('coin', END_COINS);
    g.gainXp(Math.round(xpToNext(g.progress.level) * END_SHARE));
    checkTitleUnlocks(g);
    g.questlines?.check();
    g.toast(`Hesper's prologue is done: ${END_COINS} coins · Creature Breakouts & World Chronicles unlocked!`);
    g.emit('inv');
    g.emit('story', { state: 'done' });
  }

  // Dawn has come (naturally, by sleeping or by fainting). A night lived through without fainting
  // counts; and a day waiting on this dawn opens.
  dawn() {
    if (this.current?.night) {
      if (this.fainted) {
        this.fainted = false;
        this.game.toast('Story: you fainted in the night. Live through the next one');
      } else this.note('dawn');
    }
    if (this.opens !== null && this.game.day >= this.opens) this.openDay();
  }

  faint() { this.fainted = true; }

  // Once a second: the camp is seen from afar, and the village of day 3 is found.
  tick(dt) {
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

  // Someone has been spoken to. Hesper answers with her words, and after her prologue with those of
  // chapter 1, the Twelve (see twelve.js); anyone else, null.
  talkedTo(v) {
    if (v?.role !== 'wanderer') {
      if (v?.role === 'elder' || v?.role === 'guildmaster') this.game.record?.(`talk:${v.role}`);
      if (v?.role) this.game.worldStory?.note?.(`talk:${v.role}`);
      if (this.village && v?.place === this.village.key) this.note('talk:village');
      return null;
    }
    this.game.worldStory?.note?.('talk:hesper');
    if (this.done) return this.game.twelve?.talk() ?? this.ending();
    const first = !this.met;
    const fresh = this.fresh;
    this.met = true;
    this.seen = true;
    this.fresh = false;
    this.note('talk:hesper');
    return this.done ? this.ending() : this.words(first, fresh);
  }

  // What she says now: the end once it is told; otherwise her first words if this is the first
  // meeting, then the words for the step in hand, or for the day just done. The first word with her
  // after a day has opened (fresh) closes the day before, then gives the step.
  words(first = false, fresh = false) {
    if (this.done) return this.game.twelve?.words() ?? this.ending();
    const out = first ? [MEET[this.mode]] : [];
    if (fresh && !first && this.day > 0 && this.opens === null) out.push(PROLOGUE[this.day - 1].close);
    if (this.opens !== null) out.push(PROLOGUE[this.day - 1].close);
    else if (this.current) out.push(this.fill(this.current.say));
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
      if (this.seen) return { who: 'Story', what: PROLOGUE[0].steps[0].text, state: `${Math.round(d)} m` };
      if (this.rumoured) return { who: 'Rumour', what: `Hesper keeps a camp about ${this.rounded(d)} tiles to the ${bearing(p.x, p.z, c.x + 0.5, c.z + 0.5)}`, state: '' };
      return null;
    }
    if (this.opens !== null) return { who: `Story · day ${this.day} done`, what: 'Rest now. Hesper has more for you at dawn', state: 'rest' };
    const step = this.current, steps = PROLOGUE[this.day].steps;
    const want = Object.values(step.need).reduce((a, b) => a + b, 0);
    const have = Object.entries(step.need).reduce((a, [k, n]) => a + Math.min(n, this.progress[k] ?? 0), 0);
    const state = step.need['talk:hesper'] ? 'see Hesper' : step.night ? 'until dawn' : want > 1 ? `${have}/${want}` : '';
    return { who: `Story · day ${this.day + 1} · ${this.step + 1}/${steps.length}`, what: this.fill(step.text), state };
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
    const { met, day, step, progress, opens, fainted, village, rumoured, seen, fresh, done, introSeen } = this;
    return { met, day, step, progress: { ...progress }, opens, fainted, village, rumoured, seen, fresh, done, introSeen };
  }
}
