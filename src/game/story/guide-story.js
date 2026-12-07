/**
 * Progressing Story & Action Button Guide for Emberglade.
 *
 * How: Evaluates live `Game` state (`story`, `goals`, `progress`, `player`, and feature unlocks)
 * to return the player's current step-by-step guided onboarding card: narrative context (`storyLine`),
 * clear objective (`title`), exact Desktop keybinds (`actionDesktop`), exact Touch buttons
 * (`actionTouch`), and an optional HUD/button selector (`highlight`) to visually guide the eye.
 * Pure rules module (zero DOM or Three.js dependencies).
 * Why: New players need clear, progressive guidance connecting Hesper's story with exact controls
 * (which button gathers, crafts, places, eats/drinks, levels stats, opens Chronicle, and casts skills)
 * without dumping every system on them on Day 1.
 * Benefits:
 * - Automatically advances in lockstep with real gameplay milestones — never stale or out of order.
 * - Adapts seamlessly between Keyboard/Mouse and Mobile Touch button names.
 * - Hands off to the trials after the City of Beginning report.
 *
 * @module game/guide-story
 */
import { isFeatureUnlocked, FEATURE_UNLOCK_LEVELS } from '../progression/unlocks.js';

/**
 * Ordered chapter catalog for the Progressing Story & Action Guide.
 * Each entry explains both *why* (narrative hook) and *how* (exact key/button to press).
 */
export const GUIDE_CHAPTERS = Object.freeze([
  {
    id: 'meet_hesper',
    step: 1,
    total: 12,
    badge: 'GUIDE · FIRST WORDS',
    title: 'Speak to Hesper by her campfire',
    storyLine: 'The old watcher who pulled you from the dusk is waiting a few paces north by her fire.',
    actionDesktop: 'Walk with W A S D · Approach Hesper and press F to Talk',
    actionTouch: 'Move with the Left Stick · Walk near Hesper and tap Talk',
    highlight: '.touch-pad .use',
  },
  {
    id: 'eat_drink_need',
    step: 2,
    total: 12,
    badge: 'GUIDE · SURVIVAL',
    title: 'Keep your Food & Water bars up',
    storyLine: 'Your orange Food bar and blue Water bar drain as you work. Eat or drink before they run dry.',
    actionDesktop: 'Press C to auto-Eat / X to auto-Drink — or hold food/flask and Right Click',
    actionTouch: 'Tap the quick Eat/Drink button — or hold food/flask so the big button becomes Eat/Drink',
    highlight: '.touch-pad .need',
  },
  {
    id: 'gather_basics',
    step: 2,
    total: 12,
    badge: 'GUIDE · GATHER',
    title: 'Pick up sticks and loose stones',
    storyLine: 'Gather fallen sticks and grey stones from the Green Meadow grass to make your first tool.',
    actionDesktop: 'Walk up to a stick or stone · Press Left Click to Pick up',
    actionTouch: 'Walk near a stick or stone · Tap the big Pick up button',
    highlight: '.touch-pad .tool',
  },
  {
    id: 'craft_axe',
    step: 3,
    total: 12,
    badge: 'GUIDE · CRAFTING',
    title: 'Craft a Stone Axe in your Pack',
    storyLine: 'Hesper says hands are good, but tools are better. Lay 2 stones over 1 stick in the crafting grid.',
    actionDesktop: 'Press Tab (or click Pack) · Craft a Stone Axe from 2 Stones + 1 Stick',
    actionTouch: 'Tap the Pack icon beside your hotbar · Craft a Stone Axe',
    highlight: '#btn-pack',
  },
  {
    id: 'chop_wood',
    step: 4,
    total: 12,
    badge: 'GUIDE · TIMBER',
    title: 'Equip your Axe and chop wood',
    storyLine: 'Select your new Stone Axe on the hotbar and fell trees for timber before evening arrives.',
    actionDesktop: 'Pick your Axe (1–9) · Face a tree and Left Click to Chop',
    actionTouch: 'Tap your Axe on the hotbar · Stand by a tree and tap Chop',
    highlight: '.touch-pad .tool',
  },
  {
    id: 'place_campfire',
    step: 5,
    total: 12,
    badge: 'GUIDE · FIRST FIRE',
    title: 'Craft and Place your own Campfire',
    storyLine: 'Dusk comes early in Emberglade. Craft a Campfire (2 wood over 2 stones), hold it, and set it down.',
    actionDesktop: 'Craft Campfire (Tab) · Select it · Press Right Click to Place',
    actionTouch: 'Craft Campfire in Pack · Select it on hotbar · Tap the Place button',
    highlight: '.touch-pad .place',
  },
  {
    id: 'spend_stats',
    step: 6,
    total: 12,
    badge: 'GUIDE · LEVEL UP',
    title: 'Spend your first Stat Point',
    storyLine: 'Every level gives you a permanent stat point. Vitality raises health; Strength boosts every swing.',
    actionDesktop: 'Press K (or click your Portrait) · Spend points in the Stats tab',
    actionTouch: 'Tap your Portrait at top-left · Spend your Stat point',
    highlight: '#portrait',
  },
  {
    id: 'survive_night',
    step: 7,
    total: 12,
    badge: 'GUIDE · NIGHTFALL',
    title: 'Survive your first night by the fire',
    storyLine: 'Stay within your campfire light until dawn. If a gloomling closes in, strike it back!',
    actionDesktop: 'Stay by firelight · Left Click to Attack foes · Hold until Dawn',
    actionTouch: 'Stay near firelight · Tap Attack on foes · Hold until Dawn',
    highlight: '.touch-pad .tool',
  },
  {
    id: 'chronicle_open',
    step: 8,
    total: 12,
    badge: `GUIDE · LV ${FEATURE_UNLOCK_LEVELS.journal} UNLOCK`,
    title: 'Open Your Chronicle (Journal)',
    storyLine: 'At Level 3 Your Chronicle opens — recording creatures, items, lore, and your growing journey.',
    actionDesktop: 'Press J (or click the Book icon beside Pack) to inspect Your Chronicle',
    actionTouch: 'Tap the Book icon beside your Pack to open Your Chronicle',
    highlight: '#btn-chronicle',
  },
  {
    id: 'day2_shelter',
    step: 9,
    total: 12,
    badge: 'GUIDE · DAY 2',
    title: 'Build your first shelter',
    storyLine: 'A fire keeps dark off your face; walls keep it off your back.',
    requirements: 'Place 4 walls, 1 door, 1 floor block, and 1 bed.',
    actionDesktop: [
      ['Craft a Stone Pickaxe in the Pack', 'inventory'],
      ['Open the Workbench', 'use'],
      ['Turn the selected piece', 'rotate'],
      ['Place the selected piece', 'Right click'],
      ['Sleep at the bed', 'use'],
    ],
    actionTouch: [
      ['Craft a Stone Pickaxe in the Pack', 'Pack'],
      ['Use the Workbench', 'Craft'],
      ['Turn the piece', 'Turn'],
      ['Place the piece', 'Place'],
      ['Sleep at the bed', 'Sleep'],
    ],
    highlight: '.touch-pad .place',
  },
  {
    id: 'skills_open',
    step: 10,
    total: 12,
    badge: `GUIDE · LV ${FEATURE_UNLOCK_LEVELS.skills} UNLOCK`,
    title: 'Awaken your Skill Tree & cast a Skill',
    storyLine: 'At Level 5 your Skill Tree opens! Learn an active skill (like Dash or Fireball) to slot it on your bar.',
    actionDesktop: 'Press K → Skill tree · Learn an active skill · Cast with Z, G, H…',
    actionTouch: 'Tap Portrait → Skill tree · Learn an active · Tap blue Skills button',
    highlight: '#portrait',
  },
  {
    id: 'day3_city',
    step: 11,
    total: 12,
    badge: 'GUIDE · CITY OF BEGINNING',
    title: 'Journey to the City of Beginning',
    storyLine: 'Hesper wants you to visit the City of Beginning, speak to its citizens about the dusk, and return to her.',
    actionDesktop: 'Press M to open World Map · Follow your Compass · Press F to Talk',
    actionTouch: 'Tap the Minimap to open World Map · Follow Compass · Tap Talk',
    highlight: '#minimap',
  },
  {
    id: 'wider_world',
    step: 12,
    total: 12,
    badge: 'GUIDE · THE TWELVE TRIALS',
    title: 'Follow the Twelve Trials',
    storyLine: 'Hesper sends you after the great beasts of the first four countries. Her Watchers have left chronicles along the road.',
    actionDesktop: 'Select the main story objective for trial details. Press J for World Chronicles.',
    actionTouch: 'Tap the main story objective for trial details. Open World Chronicles from the Chronicle.',
  },
]);

const CHAPTER_BY_ID = Object.fromEntries(GUIDE_CHAPTERS.map((c) => [c.id, c]));

/**
 * Resolves the single active Progressing Guide step for `game`, or `null` once onboarding is
 * complete (Stage 3 complete and Level 12+).
 *
 * How: Evaluates priority-ordered gameplay states — urgent survival needs (hungry/thirsty early),
 * Hesper's Day 1–3 prologue milestones, early Goals 1–5, unspent Level 2 stat point, Level 3
 * Chronicle unlock, Level 5 Skills unlock, and the Legendary trials handoff — returning the first matching
 * chapter descriptor.
 * Why: Ensures the guide always tells the player the most helpful *next* action and button right now
 * instead of showing a static list.
 * Benefits:
 * - Zero separate persistence required — derived deterministically from live `Game` state.
 * - Cleanly exits once the player finishes onboarding.
 *
 * @param {object|null|undefined} game - Live `Game` instance.
 * @param {{ seenChronicle?: boolean }} [hints] - Optional transient UI hints (e.g., whether player opened Chronicle).
 * @returns {object|null} Active guide step descriptor or `null` when onboarding is complete.
 */
export function getGuideStep(game, hints = {}) {
  if (!game?.story || !game?.progress || !game?.goals) return null;
  const lv = game.progress.level ?? 1;
  const story = game.story;
  const goalIdx = game.goals.index ?? 0;
  const p = game.player ?? {};

  if (story.done || (story.day >= 6 && lv >= 12)) return null;

  // Urgent early survival callout if food or water drops below 6 during the early levels
  const canAutoEat = (p.hunger ?? 10) < 6 && (game.foodSlot?.() ?? -1) >= 0;
  const canAutoDrink = (p.thirst ?? 10) < 6 && (game.drinkSource?.() ?? null) !== null;
  if (lv <= 6 && (canAutoEat || canAutoDrink)) {
    return CHAPTER_BY_ID.eat_drink_need;
  }

  // 1. Story mode: meet Hesper first
  if (story.mode === 'story' && !story.met) {
    return CHAPTER_BY_ID.meet_hesper;
  }

  // 2. First survival basics: gather sticks & stones -> craft stone axe -> chop wood
  if (goalIdx < 2) return CHAPTER_BY_ID.gather_basics;
  if (goalIdx === 2) return CHAPTER_BY_ID.craft_axe;
  if (goalIdx === 3) return CHAPTER_BY_ID.chop_wood;

  // 3. First campfire (Hesper Day 1 step 2 or Goal 5)
  if ((!story.done && story.met && story.day === 0 && story.step === 1) || goalIdx === 4) {
    return CHAPTER_BY_ID.place_campfire;
  }

  // 4. First Level-Up stat point lesson (Lv 2+ with unspent stat points)
  if (lv >= 2 && lv <= 4 && (game.progress.statPoints ?? 0) > 0) {
    return CHAPTER_BY_ID.spend_stats;
  }

  // 5. Survive Night 1
  if (!story.done && story.met && story.day === 0 && story.step === 2) {
    return CHAPTER_BY_ID.survive_night;
  }

  // 6. Level 3 Chronicle unlock lesson (until player opens Chronicle once or reaches Lv 5)
  if (isFeatureUnlocked(game, 'journal') && !hints.seenChronicle && lv < FEATURE_UNLOCK_LEVELS.skills) {
    return CHAPTER_BY_ID.chronicle_open;
  }

  // 7. Level 5 Skills unlock lesson (until player slots their first active skill)
  if (isFeatureUnlocked(game, 'skills') && !(game.progress.bar?.some(Boolean))) {
    return CHAPTER_BY_ID.skills_open;
  }

  // 8. Hesper Day 2 (Tools, Shelter & Bed)
  if (!story.done && story.met && story.day === 1) {
    return CHAPTER_BY_ID.day2_shelter;
  }

  // 9. Hesper City of Beginning & Return (after Dewhaven 5-totem ward stages 2..4)
  if (!story.done && story.met && story.day === 5) {
    return CHAPTER_BY_ID.day3_city;
  }

  // 10. Exploration mode before finding Hesper (after basic campfire/tools)
  if (story.mode === 'exploration' && !story.met) {
    return CHAPTER_BY_ID.meet_hesper;
  }

  // Hand off to the Twelve Trials after the city report.
  return story.day >= 6 ? CHAPTER_BY_ID.wider_world : null;
}
