import { describe, expect, it, vi } from 'vitest';
import { TeacherEncounters } from '../../src/game/story/teacher-encounters.js';

function harness(kind, foe = {}) {
  const state = { pathId: 'invocations', stepId: 'invocations_x', won: false, progress: { waves: 0 } };
  const enemies = [];
  const game = {
    player: { x: 0, z: 0 }, heart: 1, enemies,
    gen: { hermitages: [{ x: 0, z: 0, pathId: 'invocations' }] },
    questlines: { currentStep: () => ({ trial: { kind, waves: 4, strikes: 30, foe, rules: {} } }) },
    trials: {
      states: { invocations: state }, definition: () => game.questlines.currentStep().trial,
      trialId: () => 'invocations:invocations_x', tick: vi.fn(), strikeResolved: vi.fn(),
      waveCleared: vi.fn((path, wave) => { state.progress.waves = wave; }), onEvade: vi.fn(),
    },
    spawnEnemy: vi.fn((x, z, type) => { const e = { id: enemies.length + 1, x, z, kind: type, hp: 10 }; enemies.push(e); return e; }),
    removeEnemy: vi.fn((e) => enemies.splice(enemies.indexOf(e), 1)),
    emit: vi.fn(), hurt: vi.fn(),
  };
  return { game, state, runtime: new TeacherEncounters(game) };
}

describe('teacher encounter adapter', () => {
  it('spawns owned duel foes even when ambient enemies are disabled and cleans them after the trial', () => {
    const { game, runtime } = harness('duel', { id: 'guardian_echo', level: 650, count: 2 });
    game.rules = { enemies: 0 };
    runtime.tick(0.1);
    expect(game.enemies).toHaveLength(2);
    expect(game.enemies.every((e) => e.trialFoe && e.trialId === 'invocations:invocations_x')).toBe(true);
    game.trials.states = {};
    runtime.tick(0.1);
    expect(game.enemies).toHaveLength(0);
  });

  it('advances waves only after every owned foe is gone', () => {
    const { game, runtime } = harness('waves');
    runtime.tick(0.1);
    expect(game.enemies.length).toBeGreaterThan(0);
    game.enemies.splice(0);
    runtime.tick(0.1);
    expect(game.trials.waveCleared).toHaveBeenCalledWith('invocations', 1);
  });

  it('uses great-creature combat shells and authored Will gates for boss duels', () => {
    const { game, runtime } = harness('duel', { id: 'kaien_apex', name: 'Master Kaien, Kindled', level: 1000, bossTier: 'absolute', hakiGates: [0.75, 0.5, 0.25] });
    runtime.tick(0.1);
    expect(game.spawnEnemy).toHaveBeenCalledWith(expect.any(Number), expect.any(Number), 'titan');
    expect(game.enemies[0]).toMatchObject({ trialName: 'Master Kaien, Kindled', trialTier: 'absolute', trialGates: [0.75, 0.5, 0.25] });
  });
});
