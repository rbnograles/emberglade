/**
 * Opening Scene Screenplay & Arrival Narrative for Emberglade.
 *
 * How: Generates a deterministic 4-act opening sequence (`buildOpeningActs`) tailored to the
 * player's chosen name, starting class, and world start mode (`'story'` vs `'exploration'`),
 * connecting how the traveller arrived in Emberglade to Hesper's watchfire and the encroaching
 * dusk. Pure rules module with zero DOM or Three.js dependencies.
 * Why: Previously a brand-new world dropped the player straight into grass beside Hesper with
 * no emotional hook or explanation of how they got there, what Emberglade is, or why Hesper's
 * campfire matters.
 * Benefits:
 * - Anchors the player's identity (`name` & `class`) inside Emberglade's canon ("fire against
 *   the dusk", Hesper's Watch, Green Meadow) right from frame one.
 * - Bridges seamlessly into Hesper's Day 1 greeting (`MEET.story` / `MEET.exploration`) without
 *   contradicting or spoiling the Twelve Seals / Unmade Titan reveal at the end of Day 3.
 * - Headless and unit-testable in Vitest.
 *
 * @module game/opening
 */
import { CLASSES } from '../progression/classes.js';

/**
 * Class-specific arrival flavour lines explaining what brought the character onto the road
 * before dusk caught them in the Green Meadow.
 *
 * @type {Record<string, string>}
 */
export const CLASS_ORIGINS = Object.freeze({
  forager: 'You came with a gatherer\'s eye for roots and dry timber, chasing rumours of meadows where the seasons still held.',
  warrior: 'You left the border roads behind with battered knuckles and no lord left to pay your steel.',
  hunter: 'You followed a trail of migrating herds away from the darkening coasts until the road ran out beneath the trees.',
  guardian: 'You walked south after your old watch-post fell dark, sworn to keep whatever hearth still burned.',
  explorer: 'You crossed the outer waters on a creaking skiff, charting lands that old maps only named in charcoal.',
  arcanist: 'You felt the ley-lines thinning across the sea and travelled inward to learn why the evenings grew cold so soon.',
  artisan: 'You packed what tools you could carry and set out for quieter ground where a workshop might outlast the dusk.',
});

/**
 * Resolves the clean display name and class origin sentence for the waking player.
 *
 * How: Reads `game.character?.name` and `game.character?.cls` with safe fallbacks for headless
 * or legacy saves that omit custom character metadata.
 * Why: Ensures the opening screenplay always reads naturally even if a player starts with
 * default settings or in automated tests.
 * Benefits:
 * - Zero null/undefined interpolation bugs in dialogue copy.
 *
 * @param {object|null|undefined} game - Active `Game` instance (or plain descriptor).
 * @returns {{ name: string, className: string, originLine: string }} Resolved character identity.
 */
export function resolveOpeningIdentity(game) {
  const rawName = typeof game?.character?.name === 'string' ? game.character.name.trim() : '';
  const name = rawName || 'Traveller';
  const clsId = game?.character?.cls ?? 'forager';
  const clsDef = CLASSES[clsId];
  const className = clsDef?.name ?? 'Wanderer';
  const originLine = CLASS_ORIGINS[clsId]
    ?? 'You crossed the outer roads with little more than your boots and the will to see another morning.';
  return { name, className, originLine };
}

/**
 * Builds the 4-act interactive opening scene screenplay for a new Emberglade world.
 *
 * How: Inspects `game.story?.mode` (`'story'` vs `'exploration'`) and the player's identity from
 * `resolveOpeningIdentity(game)` to produce four ordered acts (`id`, `act`, `title`, `lines`,
 * `mood`, `hint`). Each act keeps Emberglade's plain, understated house voice and hands off
 * directly into the first in-world objective.
 * Why: Connects the player personally to the start of the world — explaining how they arrived in
 * the Green Meadow and why Hesper's campfire is burning nearby — before gameplay begins.
 * Benefits:
 * - Story mode directly bridges into Hesper's first line ("You slept by my fire half a day...").
 * - Exploration mode gives wanderers an evocative solo awakening with a clue about smoke on the horizon.
 * - Pure data return value makes both UI playback and Vitest verification trivial.
 *
 * @param {object|null|undefined} game - Active `Game` instance.
 * @returns {Array<{ id: string, act: string, title: string, lines: string[], mood: 'dusk'|'night'|'ember'|'dawn', hint: string }>}
 */
export function buildOpeningActs(game) {
  const mode = game?.story?.mode === 'exploration' ? 'exploration' : 'story';
  const { name, className, originLine } = resolveOpeningIdentity(game);

  if (mode === 'exploration') {
    return [
      {
        id: 'dusk',
        act: 'PROLOGUE · I',
        title: 'The Long Dusk',
        mood: 'dusk',
        lines: [
          'Across the twelve countries of Emberglade, the evenings have begun drawing in before their hour.',
          'Old hearths burn lower each season. Out beyond the village walls, creatures wait where the light thins.',
        ],
        hint: 'Emberglade · A world held together by firelight',
      },
      {
        id: 'arrival',
        act: 'PROLOGUE · II',
        title: 'Washed Into the Glade',
        mood: 'night',
        lines: [
          `${name} the ${className} — ${originLine}`,
          'Last night the dusk fell early and swallowed the trail. Exhausted and empty-handed, you stumbled into the tall grass of the Green Meadow and slept until cold dew woke you.',
        ],
        hint: 'You wake with nothing in your pack — only your hands and your wits',
      },
      {
        id: 'smoke',
        act: 'PROLOGUE · III',
        title: 'Smoke on the Horizon',
        mood: 'ember',
        lines: [
          'Morning breaks quiet and clear over the meadow. Somewhere far across these hills, a lone watcher named Hesper still keeps a fire.',
          'Villagers speak of her smoke, and of why the nights are growing longer — if you live long enough to find her.',
        ],
        hint: 'Exploration Mode · Follow rumours and watchfire smoke to find Hesper',
      },
      {
        id: 'first_light',
        act: 'PROLOGUE · IV',
        title: 'First Light',
        mood: 'dawn',
        lines: [
          'Sticks and loose stones lie at your feet. By dusk, you will need a tool in your hand and a fire of your own.',
          'Step into the Green Meadow. Your story in Emberglade begins now.',
        ],
        hint: 'Follow the Field Guide on your screen for your first steps',
      },
    ];
  }

  return [
    {
      id: 'dusk',
      act: 'PROLOGUE · I',
      title: 'The Long Dusk',
      mood: 'dusk',
      lines: [
        'Across the twelve countries of Emberglade, the evenings have begun drawing in before their hour.',
        'Every campfire and village hearth holds back a darkness that grows a little bolder with every passing season.',
      ],
      hint: 'Emberglade · Fire against the dusk',
    },
    {
      id: 'arrival',
      act: 'PROLOGUE · II',
      title: 'Out of the Dark',
      mood: 'night',
      lines: [
        `${name} the ${className} — ${originLine}`,
        'Yesterday, the dusk closed in far too soon. Your lantern guttered out on the meadow edge, and gloomlings circled in the shadows as your strength gave way.',
      ],
      hint: 'Lost on the edge of the Green Meadow',
    },
    {
      id: 'watchfire',
      act: 'PROLOGUE · III',
      title: 'Saved by the Watchfire',
      mood: 'ember',
      lines: [
        'Before the dark could take you, an old Seal-watcher dragged you inside the ring of her campfire. You slept through half a day beside the warmth of her tent.',
        'Her name is Hesper. She is waiting a few paces north by her fire, watching the treeline as dawn breaks.',
      ],
      hint: "Hesper's Camp · A few paces to the north",
    },
    {
      id: 'first_light',
      act: 'PROLOGUE · IV',
      title: 'First Light',
      mood: 'dawn',
      lines: [
        'Your pack is empty, the meadow is calm for now, and night will come again sooner than you think.',
        'Stand up, speak to Hesper at her campfire, and learn how to survive your first day in Emberglade.',
      ],
      hint: 'Speak to Hesper & follow the Field Guide to begin',
    },
  ];
}

/**
 * Determines whether the opening cinematic scene should automatically play when entering a world.
 *
 * How: Returns `true` only when the world is not in dev/arena bypass mode, `game.story` exists,
 * and `game.story.introSeen` is strictly `false` (meaning a fresh world that has not yet watched
 * or skipped the opening sequence).
 * Why: Guarantees new players experience the opening story once while never re-interrupting
 * returning players or legacy saves.
 * Benefits:
 * - Deterministic, save-backed check shared by `main.js` and unit tests.
 *
 * @param {object|null|undefined} game - Active `Game` instance.
 * @param {{ arenaMode?: boolean }} [opts] - Runtime launch flags.
 * @returns {boolean} True when the opening scene should play.
 */
export function shouldPlayOpening(game, { arenaMode = false } = {}) {
  if (arenaMode || !game?.story) return false;
  return game.story.introSeen === false;
}
