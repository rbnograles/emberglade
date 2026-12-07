import { describe, expect, it, vi } from 'vitest';
import { teacherDialogState } from '../../src/ui/story/teacher.js';

const makeGame = ({ level = 100, stage = 0, trial = null } = {}) => {
  const step = { id: `invocations_${stage + 1}`, title: 'Blindfold Spar', text: 'Resolve thirty strikes.', minLevel: stage ? 160 : 100, invocation: 'observation_haki' };
  return {
    progress: { level },
    questlines: {
      currentStep: vi.fn(() => stage >= 6 ? null : step),
      isUnlocked: vi.fn(() => level >= 100),
    },
    trials: { active: vi.fn(() => trial), hudLine: vi.fn(() => 'Strikes 12/30 · Hits 2/5') },
  };
};

describe('teacher dialog state', () => {
  it('offers a locked, accept, abandon, won-learning, and finished state', () => {
    expect(teacherDialogState(makeGame({ level: 90 }), 'invocations').action).toBe('locked');
    expect(teacherDialogState(makeGame(), 'invocations').action).toBe('accept');
    expect(teacherDialogState(makeGame({ trial: { won: false } }), 'invocations').action).toBe('abandon');
    expect(teacherDialogState(makeGame({ trial: { won: true } }), 'invocations').action).toBe('learn');
    expect(teacherDialogState(makeGame({ stage: 6 }), 'invocations').action).toBe('finished');
  });

  it('surfaces the live HUD counter for an active trial', () => {
    const state = teacherDialogState(makeGame({ trial: { won: false } }), 'invocations');
    expect(state.status).toBe('Strikes 12/30 · Hits 2/5');
  });
});
