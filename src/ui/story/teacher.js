import { teacherForPath } from '../../game/story/teachers.js';
import { windowed } from '../settlements/guild.js';

const el = (tag, cls = '', text = '') => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
};

const lessonName = (step) => step?.title?.replace(/^.*?—\s*/, '') ?? 'the lesson';

/**
 * Builds the generic, DOM-free teacher dialog state.
 *
 * How: Combines the current questline step, level gate, and saved trial state into one action.
 * Why: NPC labels and clickable dialog buttons must agree on every transition.
 * Benefits:
 * - Future teachers inherit the exact accept/abandon/learn flow.
 *
 * @param {Object} game - Game-like state owner.
 * @param {string} pathId - Teacher questline ID.
 * @returns {Object} Render-ready teacher interaction state.
 */
export function teacherDialogState(game, pathId) {
  const step = game.questlines?.currentStep(pathId) ?? null;
  const trial = game.trials?.active(pathId) ?? null;
  const level = game.progress?.level ?? 1;
  const hakiStage = pathId === 'invocations' ? Math.max(0, Math.min(10, game.questlines?.stage?.invocations ?? 0)) : null;
  if (!step) return { action: 'finished', step: null, trial, level, hakiStage, status: 'There is nothing left I can teach you.' };
  const required = step.minLevel ?? 1;
  if (level < required) return { action: 'locked', step, trial, level, required, hakiStage, status: `Return at Level ${required}. You are Level ${level}.` };
  if (trial?.won) return { action: 'learn', step, trial, level, required, hakiStage, status: `Trial won. Learn ${lessonName(step)}.` };
  if (trial) return { action: 'abandon', step, trial, level, required, hakiStage, status: game.trials.hudLine(pathId) };
  return { action: 'accept', step, trial: null, level, required, hakiStage, status: step.text };
}

/**
 * Opens a clickable Path Teacher conversation.
 *
 * How: Renders live state through the shared modal shell and delegates mutations to Trials and
 * Questlines before redrawing in place.
 * Why: Teacher-earned skills must never be claimable from a stale or detached UI action.
 * Benefits:
 * - Accept, Abandon, and Learn are visible, keyboard-focusable buttons.
 * - The current trial counter remains readable without leaving the conversation.
 *
 * @param {Object} game - Live Game instance.
 * @param {Object} npc - Interacted teacher NPC.
 * @param {Function|null} [onChanged=null] - Optional HUD refresh callback.
 * @returns {HTMLDialogElement} Opened teacher modal.
 */
export function openTeacher(game, npc, onChanged = null) {
  const pathId = npc?.teacherOf;
  const teacher = teacherForPath(pathId);
  return windowed('bounty teacher-window', (redraw) => {
    const state = teacherDialogState(game, pathId);
    const out = [];
    const head = el('header', 'bounty-head teacher-head');
    const copy = el('div');
    copy.append(
      el('h1', '', `☯ ${teacher?.name ?? npc?.name ?? 'Path Teacher'}`),
      el('small', 'bounty-sub', `${teacher?.title ?? 'Retired Master'} · Level ${teacher?.level ?? npc?.lv ?? '?'}`)
    );
    head.append(copy);
    out.push(head);

    const lore = el('section', 'bounty-meter-card teacher-card');
    const info = el('div', 'bounty-meter-info');
    info.append(el('b', '', state.step ? state.step.title : 'The Path is Complete'), el('small', '', teacher?.lore ?? 'A master waits in silence.'));
    lore.append(info);
    out.push(lore);

    const lesson = el('section', 'bounty-section');
    const mastery = state.hakiStage === null ? '' : ` · Will ${state.hakiStage}/10 → ${Math.min(10, state.hakiStage + 1)}/10`;
    lesson.append(el('h2', '', state.action === 'finished' ? 'Will Mastery · 10/10' : `Current Trial · Level ${state.required}${mastery}`));
    const row = el('div', 'bounty-place-row');
    const detail = el('div', 'bounty-place-info');
    detail.append(el('b', '', state.status), el('small', '', state.step?.text ?? 'You have mastered every lesson of the Kindled Will.'));
    row.append(detail);

    const act = (label, run, cls = 'main bounty-pay-btn') => {
      const button = el('button', cls, label);
      button.addEventListener('click', () => {
        if (run()) {
          onChanged?.();
          redraw();
        }
      });
      row.append(button);
    };
    if (state.action === 'accept') act('Accept Trial', () => game.trials.accept(pathId));
    else if (state.action === 'abandon') act('Abandon Trial', () => game.trials.abandon(pathId), 'bounty-link');
    else if (state.action === 'learn') act(`Learn ${lessonName(state.step)}`, () => game.questlines.learnFromTeacher(pathId, teacher.id));
    else row.append(el('span', 'bh-status', state.action === 'locked' ? `🔒 Lv ${state.required}` : '✓ Mastered'));
    lesson.append(row);
    out.push(lesson);
    return out;
  });
}
