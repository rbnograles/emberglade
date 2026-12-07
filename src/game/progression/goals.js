/**
 * The guided goals: a first-hours tutorial chain that walks a new player through every core system
 * (gathering, crafting, fire, smelting, farming, survival needs, combat, building, the sea, travel
 * and the twelve keepers).
 *
 * How: Each goal lists `need` (event key -> count; keys are collect:<item>, craft:<item>,
 * place:<object>, plant, water, drink, kill, wear:<slot>, sleep, dive, ride:<vehicle> and the
 * milestone keys), a short `tip` that teaches *how* to do it, and a `reward` of
 * `{ items: [[id, n]], coins, xp }`. Rewards are chosen so that they are materials or tools for the
 * NEXT goal (or the one after), so finishing a goal always hands the player a head start on the
 * next lesson, and the later rewards (gear, coins, potions of experience) help the character grow.
 * Why: The goals exist to make a new player familiar with the game. A bare checklist with only a
 * "Goal complete!" toast gave no reason to follow it and no hint of how each step was done.
 * Benefits:
 * - Every goal teaches one mechanic and says how (the `tip`), shown in the HUD and job menu.
 * - Rewards chain forward, so the tutorial never stalls on a missing stick or bar.
 * - Rewards are granted straight into the bag without being *recorded* as collected, so a reward
 *   can never silently complete the next goal and skip its lesson.
 *
 * @typedef {{ items?: Array<[string, number]>, coins?: number, xp?: number }} GoalReward
 * @typedef {{ text: string, need: Object<string, number>, tip?: string, reward?: GoalReward, milestone?: string }} Goal
 */

const milestone = (text, key, n = 1, extra = {}) => ({ text, need: { [key]: n }, milestone: key, ...extra });

/** @type {Goal[]} */
export const GOALS = [
  // ---- first steps: gather and craft ----
  { text: 'Gather 3 sticks from the ground', need: { 'collect:stick': 3 },
    tip: 'Walk up to a stick and press the Tool button (or left click) to pick it up.',
    reward: { items: [['apple', 2]], coins: 5, xp: 2 } },
  { text: 'Pick up 3 loose stones', need: { 'collect:stone': 3 },
    tip: 'Grey stones lie in the grass. Eat an apple (C) whenever the orange bar runs low.',
    reward: { items: [['stick', 1]], coins: 5, xp: 2 } },
  { text: 'Craft a stone axe (Tab)', need: { 'craft:stone_axe': 1 },
    tip: 'Open the pack (Tab) and lay stones over a stick in the crafting grid: ## over #|.',
    reward: { items: [['stone', 2]], coins: 5, xp: 3 } },
  { text: 'Chop trees for 8 wood', need: { 'collect:wood': 8 },
    tip: 'Hold the axe and strike a tree. Wood builds almost everything.',
    reward: { items: [['stone', 2]], coins: 10, xp: 4 } },
  { text: 'Craft and place a campfire', need: { 'place:campfire': 1 },
    tip: 'Campfire: 2 wood over 2 stones. Hold it and press Place. Fire keeps you warm and cooks.',
    reward: { items: [['stick', 2], ['stone', 2]], coins: 10, xp: 4 } },
  { text: 'Craft a pickaxe, mine coal and copper ore', need: { 'collect:coal': 2, 'collect:copper_ore': 2 },
    tip: 'Pickaxe: ## over ||. Dark rock holds coal, orange-flecked rock holds copper.',
    reward: { items: [['coal', 2]], coins: 10, xp: 5 } },
  { text: 'Smelt 2 copper bars at the campfire', need: { 'craft:copper_bar': 2 },
    tip: 'Stand by your campfire and craft copper ore + coal into a bar.',
    reward: { items: [['wood', 4]], coins: 15, xp: 6 } },
  { text: 'Craft and place a workbench', need: { 'place:workbench': 1 },
    tip: 'Workbench: 4 wood in a square. Standing near it unlocks many more recipes.',
    reward: { items: [['copper_bar', 1]], coins: 15, xp: 6 } },
  { text: 'Craft a watering can at the workbench', need: { 'craft:watering_can': 1 },
    tip: 'Watering can: C.C over .W. at the workbench.',
    reward: { items: [['seeds', 4], ['stick', 1]], coins: 15, xp: 6 } },
  // ---- farming and food ----
  { text: 'Craft a hoe, till soil and plant 4 seeds', need: { plant: 4 },
    tip: 'Hoe: a stone over a stick. Till grass with it, then hold seeds and press Place.',
    reward: { items: [['seeds', 4]], coins: 15, xp: 6 } },
  { text: 'Water crops 10 times', need: { water: 10 },
    tip: 'Hold the watering can and use it on soil. Refill it at any pond.',
    reward: { items: [['wheat', 1]], coins: 20, xp: 6 } },
  { text: 'Harvest wheat and bake bread', need: { 'craft:bread': 1 },
    tip: 'Ripe wheat turns gold. Bake 3 wheat into bread at the campfire.',
    reward: { items: [['fiber', 1]], coins: 20, xp: 8 } },
  { text: 'Drink at a pond (stand next to water, press X)', need: { drink: 1 },
    tip: 'The blue bar is water. Stand at fresh water and press X (or tap Drink).',
    reward: { items: [['fiber', 1]], coins: 20, xp: 6 } },
  { text: 'Craft a water flask to carry water', need: { 'craft:flask': 1 },
    tip: 'Flask: fiber over wood. Fill it at a pond and drink anywhere.',
    reward: { items: [['coal', 2]], coins: 20, xp: 8 } },
  // ---- night and danger ----
  { text: 'Craft a torch for the night (coal above a stick)', need: { 'craft:torch': 1 },
    tip: 'Torches light the dark and keep gloomlings wary.',
    reward: { items: [['stone', 2], ['stick', 1]], coins: 20, xp: 8 } },
  { text: 'Craft a stone sword at the workbench', need: { 'craft:stone_sword': 1 },
    tip: 'Stone sword: stone, stone, stick in a column at the workbench.',
    reward: { items: [['bread', 2], ['torch', 2]], coins: 25, xp: 10 } },
  { text: 'Defeat a gloomling at night', need: { kill: 1 },
    tip: 'Gloomlings come out after dusk. Hold the sword and strike. Eat to heal.',
    reward: { items: [['cooked_meat', 1]], coins: 30, xp: 14 } },
  { text: 'Hunt a deer and cook its meat', need: { 'craft:cooked_meat': 1 },
    tip: 'Deer roam the meadows. Cook raw meat at a campfire for a hearty meal.',
    reward: { items: [['fiber', 3]], coins: 30, xp: 12 } },
  // ---- gear and home ----
  { text: 'Wear a bag for more inventory space', need: { 'wear:back': 1 },
    tip: 'Small bag: F.F over FFF (fiber) at the workbench. Hold it and press Place to wear it.',
    reward: { items: [['leather', 3], ['fiber', 1]], coins: 30, xp: 12 } },
  { text: 'Wear any piece of armor', need: { 'wear:armor': 1 },
    tip: 'Leather tunic: 3 leather + fiber at the workbench. Armor softens every blow.',
    reward: { items: [['wood', 12]], coins: 35, xp: 12 } },
  { text: 'Build a shelter with 4 walls, a door and a bed', need: { 'place:wall': 4, 'place:door': 1, 'place:bed': 1 },
    tip: 'Craft walls, a door and a bed (FFF over WWW) at the workbench. Hold each piece and press Place.',
    reward: { items: [['fiber', 3], ['wood', 3]], coins: 40, xp: 15 } },
  { text: 'Sleep in a bed inside your shelter', need: { sleep: 1 },
    tip: 'Use the bed at night. Sleeping skips the night and sets your home.',
    reward: { items: [['bread', 2], ['flask', 1]], coins: 40, xp: 15 } },
  // ---- the sea ----
  { text: 'Find the sea and dive to the seabed (hold Shift in deep water)', need: { dive: 1 },
    tip: 'Watch the white air bar while under water. Surface before it runs out.',
    reward: { items: [['cooked_meat', 2]], coins: 40, xp: 90 } },
  { text: 'Find a pearl: open clams on the seabed', need: { 'collect:pearl': 1 },
    tip: 'Clams sit on the sea floor. Strike one to open it.',
    reward: { items: [['coal', 3]], coins: 50, xp: 105 } },
  { text: 'Mine iron ore in the deep sea and smelt an iron bar', need: { 'craft:iron_bar': 1 },
    tip: 'Iron ore glints in deep-sea rock. Smelt it with coal at a campfire.',
    reward: { items: [['wood', 6], ['fiber', 4]], coins: 60, xp: 125 } },
  { text: 'Build a boat, launch it on water and sail (F to get on)', need: { 'ride:boat': 1 },
    tip: 'Craft a boat at the workbench, hold it by the water and press Place to launch.',
    reward: { items: [['iron_bar', 2], ['copper_bar', 2]], coins: 75, xp: 150 } },
  { text: 'Build a submarine and take it under the sea', need: { 'ride:submarine': 1 },
    tip: 'Submarines dive with Run (Shift) and rise with Jump (Space).',
    reward: { items: [['fiber', 3], ['leather', 1]], coins: 100, xp: 190 } },
  // ---- the wide world ----
  milestone('Open the world map and choose a keeper to seek', 'travel:map', 1, {
    tip: 'Tap the minimap (or press M). Keepers guard the twelve hearths.',
    reward: { items: [['stick', 2]], coins: 50, xp: 140 } }),
  milestone('Craft a glider and glide from a ledge', 'travel:glide', 1, {
    tip: 'Glider: FFF over |H| at the workbench. Jump from a height and hold Jump.',
    reward: { items: [['fiber', 6], ['leather', 2]], coins: 75, xp: 180 } }),
  milestone('Travel into the Frozen Wastes with fur gear', 'visit:frost', 1, {
    tip: 'Fur hat, coat and boots keep the cold out. Without them you freeze.',
    reward: { items: [['crystal', 1], ['fiber', 4]], coins: 100, xp: 240 } }),
  milestone('Explore the Ashlands or the Volcano with crystal gear', 'visit:heat', 1, {
    tip: 'Crystal gear (like the Crystal hood) protects you from the heat.',
    reward: { items: [['iron_bar', 3]], coins: 150, xp: 320 } }),
  milestone('Discover a keeper site using the world map bearings', 'keeper:found', 1, {
    tip: 'Follow the compass bearing from the map to a keeper site.',
    reward: { items: [['cooked_meat', 3], ['bread', 3]], coins: 200, xp: 400 } }),
  milestone('Restore all twelve hearths by defeating their keepers', 'keeper:restore', 12, {
    tip: 'Each keeper restored brings the glade back to life.',
    reward: { coins: 1000, xp: 1200 } }),
];

/**
 * Words for a goal's reward, for the HUD, the job menu and the toast: "2 Apple · 5 coins".
 *
 * How: Joins each item as `<n> <name>` (looked up through `nameOf`), then coins and experience.
 * Why: The reward is the hook that pulls a new player to the next goal, so it is shown before the
 * goal is finished as well as when it is paid.
 * Benefits:
 * - One wording everywhere; the item table is passed in so this module stays free of imports.
 *
 * @param {GoalReward|undefined} reward - The goal's reward.
 * @param {(id: string) => string} [nameOf] - Item id to display name.
 * @returns {string} Short text, or '' when there is no reward.
 */
export function rewardText(reward, nameOf = (id) => id) {
  if (!reward) return '';
  const parts = (reward.items ?? []).map(([id, n]) => `${n} ${nameOf(id)}`);
  if (reward.coins) parts.push(`${reward.coins} coins`);
  if (reward.xp) parts.push(`${reward.xp} xp`);
  return parts.join(' · ');
}

// Event keys the player can do before the guide asks for them. Gathering stays a fresh lesson and
// milestones read their own counters, so neither is kept.
const CARRIED = new Set(GOALS.filter((g) => !g.milestone).flatMap((g) => Object.keys(g.need)).filter((k) => !k.startsWith('collect:')));

/**
 * Whether a lifetime count of `key` is kept, so a later goal or story step counts work done earlier.
 * @param {string} key - Event key.
 * @returns {boolean} True for goal keys (not gathering, not milestones) and every `place:` key.
 */
export function carriesKey(key) {
  return CARRIED.has(key) || key.startsWith('place:');
}

export class Goals {
  constructor(saved) {
    this.index = saved?.index ?? 0;
    this.progress = saved?.progress ?? {};
    // reward items that did not fit in a full bag, handed over as soon as there is room
    this.owed = saved?.owed ?? [];
    // lifetime counts of carried keys: a campfire Hesper asked for still counts when the guide asks
    const h = saved?.history;
    this.history = h && typeof h === 'object' && !Array.isArray(h) ? { ...h } : {};
    // saves from before the history existed are seeded once from the story steps already done
    this.hadHistory = !!(h && typeof h === 'object');
  }

  /**
   * Adds an event to the lifetime history when its key is carried.
   * @param {string} key - Event key.
   * @param {number} [n=1] - Count.
   * @returns {void}
   */
  remember(key, n = 1) {
    if (!carriesKey(key) || !(n > 0)) return;
    this.history[key] = (this.history[key] ?? 0) + n;
  }

  /**
   * Lifetime count of `key` (0 for keys that are not carried).
   * @param {string} key - Event key.
   * @returns {number} Count.
   */
  carried(key) { return carriesKey(key) ? this.history[key] ?? 0 : 0; }

  get current() { return GOALS[this.index] ?? null; }

  // {done, total} summed over the current goal's requirements
  get status() {
    const g = this.current;
    if (!g) return { done: 0, total: 0 };
    let done = 0, total = 0;
    for (const [k, n] of Object.entries(g.need)) {
      done += Math.min(n, this.progress[k] ?? 0);
      total += n;
    }
    return { done, total };
  }

  // Returns true when this event completes the current goal.
  record(key, n = 1) {
    const g = this.current;
    if (!g || !(key in g.need)) return false;
    this.progress[key] = Math.min(g.need[key], (this.progress[key] ?? 0) + n);
    const { done, total } = this.status;
    if (done < total) return false;
    this.index++;
    this.progress = {};
    return true;
  }

  toJSON() { return { index: this.index, progress: this.progress, owed: this.owed, history: this.history }; }
}

const COPPER_OR_HIGHER_BARS = new Set(['copper_bar', 'iron_bar', 'silver_bar', 'gold_bar', 'crystal_bar', 'starmetal_bar']);
const IRON_OR_HIGHER_BARS = new Set(['iron_bar', 'silver_bar', 'gold_bar', 'crystal_bar', 'starmetal_bar']);

/**
 * Counts how many owned or equipped items satisfy an intro crafting or gear requirement,
 * including higher-tier upgrades of the requested tool, weapon, bag, flask, or armor.
 *
 * How: Inspects `game.inv.slots`, `game.armor.slots`, and `game.cursor` against `items` metadata
 * for supported intro keys (`craft:stone_axe`, `craft:stone_pickaxe`, `craft:stone_sword`,
 * `craft:watering_can`, `craft:flask`, `craft:torch`, `craft:copper_bar`, `craft:iron_bar`,
 * `craft:bread`, `wear:back`, `wear:armor`). Returns `0` for unrelated keys so gather/reward
 * lessons stay intact.
 * Why: Players who already crafted or equipped a requested item—or a stronger tier like a copper
 * axe, iron pickaxe, woven bag, or rank armor—should not have to craft weak starter duplicates.
 * Benefits:
 * - Auto-completes outdated intro goals and Hesper's Day 2 tool step immediately.
 * - Keeps `goals.js` import-free by receiving `items` as a parameter.
 *
 * @param {object|null|undefined} game - Active game instance with `inv`, `armor`, and optional `cursor`.
 * @param {string} key - Requirement key (e.g. `'craft:stone_axe'`, `'wear:back'`).
 * @param {Record<string, object>} items - Master `ITEMS` catalog.
 * @returns {number} Matching item count (`0` when not satisfied).
 */
export function ownedRequirementCount(game, key, items) {
  if (!game || !key || !items) return 0;
  const armorSlots = game.armor?.slots ?? [];
  const allSlots = [
    ...(game.inv?.slots ?? []),
    ...armorSlots,
    ...(game.cursor ? [game.cursor] : []),
  ].filter((s) => s && s.id && (s.n ?? 1) > 0);
  const sum = (slots, test) => slots.reduce((acc, s) => (test(s.id, items[s.id]) ? acc + (s.n ?? 1) : acc), 0);

  if (key === 'wear:back') return sum(armorSlots.filter(Boolean), (_id, def) => !!def?.bag);
  if (key === 'wear:armor') return sum(armorSlots.filter(Boolean), (_id, def) => !!def?.armor && !def?.bag);
  if (key === 'craft:stone_axe') return sum(allSlots, (_id, def) => def?.tool === 'axe');
  if (key === 'craft:stone_pickaxe') return sum(allSlots, (_id, def) => def?.tool === 'pickaxe');
  if (key === 'craft:stone_sword') return sum(allSlots, (_id, def) => !!(def?.weapon || def?.ranged || def?.magic));
  if (key === 'craft:watering_can') return sum(allSlots, (_id, def) => def?.tool === 'can');
  if (key === 'craft:flask') return sum(allSlots, (_id, def) => !!def?.flask);
  if (key === 'craft:torch') return sum(allSlots, (id, def) => id === 'torch' || !!def?.light);
  if (key === 'craft:copper_bar') return sum(allSlots, (id) => COPPER_OR_HIGHER_BARS.has(id));
  if (key === 'craft:iron_bar') return sum(allSlots, (id) => IRON_OR_HIGHER_BARS.has(id));
  if (key === 'craft:bread') return sum(allSlots, (id) => id === 'bread' || id === 'vegetable_stew');
  return 0;
}
