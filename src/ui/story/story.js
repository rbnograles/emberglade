/**
 * @fileoverview Hesper the Seal-watcher's RPG story quest conversation window.
 *
 * How it works:
 * Renders an illustrated RPG story dialogue modal inside `windowed('hesper', ...)`,
 * combining a twilight campfire scene backdrop, Hesper's ornate portrait frame,
 * a beat-by-beat typewriter dialogue box (with click/Space/Enter advance and
 * reduced-motion support), a Twelve Seals progress strip in Act II, and an
 * illustrated quest objective plaque synced with `game.story.hudLine()`.
 *
 * Why it exists:
 * Hesper carries Emberglade's main narrative arc (the Twelve Trials and the Twelve Seals). Presenting her dialogue with classic RPG framing and
 * paced beats makes story reveals — especially the Unmade Titan lore — feel
 * memorable and readable instead of a plain wall of text.
 *
 * Benefits:
 * - Preserves full compatibility with `game/story.js`, `game/twelve.js`, and
 *   `main.js` conversation lifecycle checks (`dialog.trade`).
 * - Respects `prefers-reduced-motion` and supports instant reveal/navigation.
 * - Clearly separates story dialogue from the player's active quest objective.
 */

import { windowed } from '../settlements/guild.js';
import { TWELVE_ORDER } from '../../game/creatures/mythics.js';
import { ACT_I, LEGENDARY_TRIALS, DEWHAVEN_STAGES, TRIALS_START } from '../../game/story/story.js';
import { isFeatureUnlocked } from '../../game/progression/unlocks.js';
import { createNpcBanner, createQuestPlaque, el } from '../settlements/npc-dialogue.js';

const TYPE_DELAY_MS = 15;

/**
 * Determines the current RPG story chapter badge label for Hesper's banner.
 *
 * How: Inspects `game.story.done`, `game.story.day`, and `game.twelve?.done` to
 * format a concise chapter/day indicator.
 * Why: Gives the player immediate narrative orientation during every conversation.
 * Benefits: Mirrors the chapter structure in `game/story.js` and `game/twelve.js`
 * without duplicating story state.
 *
 * @param {object} game - The active game instance.
 * @returns {string} Chapter badge label (e.g., `'Act I · Stage 1/12'`, `'Act II · The Twelve Seals'`).
 */
export function storyChapterLabel(game) {
  if (game.story?.done) {
    return game.twelve?.done ? 'Act III · The Unmade Titan' : 'Act II · The Twelve Seals';
  }
  const stage = (game.story?.day ?? 0) + 1;
  return `Act I · Stage ${stage}/${ACT_I.length}`;
}

/**
 * Checks whether the user prefers reduced motion for dialogue typewriter animations.
 *
 * How: Queries `window.matchMedia('(prefers-reduced-motion: reduce)')` safely.
 * Why: Ensures players sensitive to motion receive instant text without flicker,
 * and avoids errors in non-browser unit test environments.
 * Benefits: Accessible by default and test-safe.
 *
 * @returns {boolean} True when reduced motion is preferred.
 */
function prefersReducedMotion() {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Builds the interactive RPG beat-by-beat speech box with typewriter reveal.
 *
 * How: Stores the current beat index and typing timer in closure state. Clicking
 * the box either finishes revealing the current line or advances to the next beat.
 * The footer keeps Back, Reveal, Continue, and Close in reach while quests scroll.
 * Why: Long RPG lore speeches (like Hesper's 5-line Unmade Titan revelation) read
 * far better as paced dialogue beats than a single dense block of text.
 * Benefits: Gives players tactile RPG pacing while allowing rapid skipping.
 *
 * @param {string[]} lines - Spoken lines for this conversation.
 * @param {Function} close - Closes the conversation through the game window.
 * @returns {{ box: HTMLElement, controls: HTMLElement, handleKey: Function, cleanup: Function }}
 *   The speech, footer controls, keyboard handler, and timer cleanup.
 */
function createSpeechBox(lines, close) {
  const beats = lines.length ? lines : ['The fire keeps the dusk at bay.'];
  const box = el('section', 'rpg-speech-box');
  box.setAttribute('role', 'region');
  box.setAttribute('aria-label', 'Dialogue');

  const textEl = el('p', 'rpg-speech-text');
  textEl.setAttribute('aria-hidden', 'true');
  const spoken = el('p', 'rpg-spoken-line');
  spoken.setAttribute('aria-live', 'polite');
  box.append(textEl, spoken);

  const controls = el('div', 'rpg-speech-controls');
  const count = el('span', 'rpg-beat-count');
  count.hidden = beats.length < 2;
  const back = el('button', '', 'Back');
  back.type = 'button';
  back.hidden = beats.length < 2;
  const next = el('button', 'main');
  next.type = 'button';
  controls.append(count, back, next);

  let index = 0;
  let timer = null;
  let typing = false;

  const stopTimer = () => {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
    typing = false;
  };

  const renderControls = () => {
    count.textContent = `${index + 1} / ${beats.length}`;
    back.disabled = index === 0;
    next.textContent = typing ? 'Reveal' : index < beats.length - 1 ? 'Continue' : 'Done';
  };

  const finishLine = () => {
    stopTimer();
    textEl.textContent = beats[index];
    spoken.textContent = beats[index];
    renderControls();
  };

  const showBeat = (nextIndex, instant = false) => {
    stopTimer();
    index = Math.max(0, Math.min(beats.length - 1, nextIndex));
    if (box.parentElement) box.parentElement.scrollTop = 0;
    const full = beats[index];
    if (instant || prefersReducedMotion()) {
      finishLine();
      return;
    }
    typing = true;
    let cursor = 0;
    textEl.textContent = '';
    spoken.textContent = '';
    renderControls();
    timer = setInterval(() => {
      if (!textEl.isConnected) {
        stopTimer();
        return;
      }
      cursor = Math.min(full.length, cursor + 2);
      textEl.textContent = full.slice(0, cursor);
      if (cursor >= full.length) finishLine();
    }, TYPE_DELAY_MS);
  };

  const advance = () => {
    if (typing) finishLine();
    else if (index < beats.length - 1) showBeat(index + 1);
  };

  box.addEventListener('click', advance);
  back.addEventListener('click', () => {
    showBeat(index - 1, true);
    if (back.disabled) next.focus({ preventScroll: true });
  });
  next.addEventListener('click', () => {
    if (!typing && index === beats.length - 1) close();
    else advance();
  });

  const handleKey = (e) => {
    if (e.key === ' ' || e.key === 'Enter') {
      if (e.target.closest('button')) return;
      if (typing || index < beats.length - 1) {
        e.preventDefault();
        advance();
      }
    } else if (e.key === 'ArrowRight' && index < beats.length - 1) {
      e.preventDefault();
      showBeat(index + 1);
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      showBeat(index - 1, true);
      if (back.disabled && document.activeElement === back) next.focus({ preventScroll: true });
    }
  };

  showBeat(0);
  return { box, controls, handleKey, cleanup: stopTimer };
}

/**
 * Builds the Chapter I seals tracker strip showing how many of the Twelve seals
 * are in the player's keeping.
 *
 * How: Renders 12 orb indicators (lit gold for taken seals, muted violet for remaining)
 * alongside a numeric tally.
 * Why: Visually anchors the long-term Chapter I story quest inside Hesper's dialogue.
 * Benefits: Gives players an immediate sense of mythic RPG progression.
 *
 * @param {string} label - Name of the objective set.
 * @param {boolean[]} completed - Whether each objective is complete.
 * @returns {HTMLElement} The tracker strip.
 */
function createTrackerStrip(label, completed) {
  const strip = el('div', 'rpg-seals-strip');
  strip.append(el('span', '', `${label} · ${completed.filter(Boolean).length}/${completed.length}`));
  const dots = el('div', 'rpg-seals-dots');
  dots.setAttribute('aria-hidden', 'true');
  for (const done of completed) dots.append(el('span', `rpg-seal-dot${done ? ' taken' : ''}`));
  strip.append(dots);
  return strip;
}

/**
 * Opens Hesper the Seal-watcher's RPG story quest conversation modal.
 *
 * How: Uses `windowed('hesper', ...)` to render the twilight camp scene banner,
 * Hesper's portrait frame, beat-by-beat speech box, optional Twelve Seals tracker,
 * and active story quest objective plaque. Attaches keyboard listeners for
 * Space/Enter/Arrow progression and cleans up timers on close.
 * Why: Elevates the central story NPC into an atmospheric RPG encounter while
 * keeping all story progression rules in `src/game/story/story.js`.
 * Benefits: Drop-in replacement for the previous plain text modal with identical
 * function signature `(game, hesper, said)`.
 *
 * @param {object} game - Active game instance.
 * @param {object} hesper - Hesper villager entity (`name`, `village`, `role`).
 * @param {string[]|null} [said] - Lines returned by `game.story.talkedTo(hesper)`.
 * @returns {HTMLDialogElement} The opened `<dialog>` element.
 */
export function openHesper(game, hesper, said) {
  let speech = null;
  const dialog = windowed('hesper', (redraw, close, footer) => {
    const banner = createNpcBanner({
      name: hesper.name,
      role: hesper.role || 'wanderer',
      title: 'Seal-watcher',
      where: hesper.village,
      chapter: storyChapterLabel(game),
      scene: 'camp',
    });

    const body = el('div', 'rpg-dialogue-body');
    body.tabIndex = 0;
    body.setAttribute('role', 'region');
    body.setAttribute('aria-label', 'Dialogue and quests');
    const ws = game.worldStory;
    if (!speech) {
      const baseLines = said ?? game.story.words();
      const lines = game.story?.done && ws ? [...baseLines, ...ws.hesperChronicleLines()] : baseLines;
      speech = createSpeechBox(lines, close);
    }
    body.append(speech.box);
    footer.append(speech.controls);

    if (game.story?.done && game.twelve) {
      body.append(createTrackerStrip('Twelve Seals', TWELVE_ORDER.map((id) => game.twelve.taken.includes(id))));
    } else if (DEWHAVEN_STAGES.includes(game.story?.day)) {
      const lit = game.story.totemsLit ?? [];
      body.append(createTrackerStrip('Dewhaven Totems', [
        true, // Hesper's house totem (1/5)
        lit.includes('totem_1'),
        lit.includes('totem_2'),
        lit.includes('totem_3'),
        lit.includes('totem_4'),
      ]));
    } else if ((game.story?.day ?? 0) >= TRIALS_START) {
      body.append(createTrackerStrip('The Twelve Trials', LEGENDARY_TRIALS.map((ids) => game.story.trialDone(ids))));
    }

    const now = game.story.hudLine();
    if (now) {
      const sigil = game.story?.done ? '◈' : '✦';
      body.append(createQuestPlaque(now, sigil));
    }

    if (game.story?.duskmawHunt && !game.story.dewhavenBossSlain) {
      body.append(createQuestPlaque({ who: 'The Duskhollow Hunt', what: 'Hunt Duskmaw near Duskhollow on Dewhaven.', state: 'Lv 65' }, '✦'));
    }

    // Surface the Sovereign & Hero story questline inside Hesper's dialogue once unlocked
    const sovStep = game.questlines?.isUnlocked?.('sovereign') ? game.questlines.currentStep?.('sovereign') : null;
    if (sovStep) {
      const [done, target] = game.questlines.progressOf('sovereign');
      const ready = game.questlines.ready('sovereign');
      const stage = (game.questlines.stage?.sovereign ?? 0) + 1;
      const plaque = createQuestPlaque({
        who: `Story · Sovereign & Hero (${stage}/6) — ${sovStep.title}`,
        what: sovStep.text,
        state: ready ? '★ Ready to claim' : target > 1 ? `${done}/${target}` : 'in progress',
      }, '👑');
      if (ready) {
        const claimBtn = el('button', 'main', 'Claim Story Reward');
        claimBtn.type = 'button';
        claimBtn.addEventListener('click', () => {
          if (game.questlines.claim('sovereign')) redraw();
        });
        plaque.append(claimBtn);
      }
      body.append(plaque);
    }

    // Surface Hesper's World Chronicles & Mercenary Fortress Campaigns once unlocked (after Prologue or Lv 15)
    if (ws && isFeatureUnlocked(game, 'world_story')) {
      const ms = ws.hesperMilestoneState();
      const nextQ = ws.trackedQuest();
      const totalForts = game.gen?.fortresses?.size ?? 48;
      const wsPlaque = createQuestPlaque({
        who: `Hesper's World Chronicles · ${ws.completedCount}/${ws.totalCount} Quests · ${ws.liberated.size}/${totalForts} Fortresses`,
        what: nextQ ? `Next Dispatch: ${nextQ.title} (${nextQ.regionName}, Lv ${nextQ.level}) — ${nextQ.text}` : 'All 180 World Chronicles fulfilled!',
        state: ms.ready ? `★ Milestone ${ms.ready.count} ready` : ms.next ? `Milestone ${ms.done}/${ms.next.count}` : 'All complete',
      }, '🏰');
      if (ms.ready) {
        const claimMs = el('button', 'main', `Claim Watchfire Milestone (${ms.ready.title})`);
        claimMs.type = 'button';
        claimMs.addEventListener('click', () => {
          if (ws.claimHesperMilestone()) redraw();
        });
        wsPlaque.append(claimMs);
      }
      if (nextQ) {
        const trackNext = el('button', '', 'Track on Map');
        trackNext.type = 'button';
        trackNext.addEventListener('click', () => {
          ws.track(nextQ.id);
          dialog.close();
          game.emit('showguide', { quest: { id: 'worldstory:tracked' }, follow: true });
        });
        wsPlaque.append(trackNext);
      }
      body.append(wsPlaque);
    }

    return [banner, body];
  });

  dialog.setAttribute('aria-label', `Talk with ${hesper.name}`);
  dialog.addEventListener('keydown', (e) => speech?.handleKey(e));
  dialog.addEventListener('close', () => speech?.cleanup());
  return dialog;
}
