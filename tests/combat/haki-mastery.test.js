import { describe, expect, it } from 'vitest';
import { HAKI_STAGES, hakiPalette } from '../../src/game/combat/haki.js';
import { NODE } from '../../src/game/progression/skilltree.js';
import { Game } from '../../src/game/simulation/game.js';
import { bossSkillsOf } from '../../src/game/combat/bossfight.js';
import { ENEMY_KINDS } from '../../src/game/simulation/game.js';
import { hakiRadiusState } from '../../src/ui/controls/haki-radius.js';

describe('ten-stage Will mastery', () => {
  it('grows from a five-tile white pressure wave to a 400-tile abyssal apex', () => {
    expect(HAKI_STAGES).toHaveLength(10);
    expect(HAKI_STAGES.map((stage) => stage.radius)).toEqual([5, 10, 20, 40, 70, 100, 150, 200, 300, 400]);
    expect(HAKI_STAGES.map((stage) => stage.power)).toEqual([...HAKI_STAGES.map((stage) => stage.power)].sort((a, b) => a - b));
    expect(hakiPalette(1, false).primary).toBe(0xffffff);
    expect(hakiPalette(10, false)).toMatchObject({ core: 0x050208, primary: 0x8b2cff });
    expect(hakiPalette(10, true)).toMatchObject({ core: 0x030105, primary: 0xe0182d, accent: 0xffffff });
    expect(NODE.conquerors_haki.ranks).toBe(10);
  });

  it('restores legacy six-step saves as Will stage six and offers mastery trial seven', () => {
    const original = new Game({ seed: 31 });
    const save = original.serialize();
    save.questlines.stage.invocations = 6;
    const restored = new Game(JSON.parse(JSON.stringify(save)));
    expect(restored.progress.rank('conquerors_haki')).toBe(6);
    expect(restored.questlines.currentStep('invocations').id).toBe('invocations_7');
    const points = restored.progress.skillPoints;
    restored.progress.reset();
    expect(restored.progress.rank('conquerors_haki')).toBe(6);
    expect(restored.progress.skillPoints).toBe(points);
  });

  it('describes the active Will circle with its real stage radius and remaining sweep', () => {
    const zone = { look: 'haki', hakiStage: 8, hakiEx: false, r: 200, t: 4, maxT: 8 };
    const state = hakiRadiusState({ actives: { zones: [zone] } });
    expect(state).toMatchObject({
      visible: true,
      rank: 8,
      name: 'Eclipse',
      radius: 200,
      remaining: 4,
      sweep: 0.5,
      primary: '#6521a8',
      accent: '#c476ff',
    });
    expect(state.ariaLabel).toBe('Will Stage 8 Eclipse, 200 tile radius, 4 seconds remaining');
  });

  it('hides the radius UI when no Will field is active', () => {
    expect(hakiRadiusState({ actives: { zones: [] } })).toEqual({ visible: false });
  });
});

describe('Titan attack readjustment', () => {
  it('uses larger but more readable endgame telegraphs than the base boss kit', () => {
    const titan = bossSkillsOf('titan', ENEMY_KINDS.titan);
    const cyclops = bossSkillsOf('cyclops', ENEMY_KINDS.cyclops);
    expect(titan[0].windup).toBeGreaterThan(cyclops[0].windup);
    expect(titan[1].steps).toBeGreaterThan(cyclops[1].steps);
    expect(titan[2].outer).toBeGreaterThan(cyclops[2].outer);
    expect(titan[3].count).toBeGreaterThan(cyclops[3].count);
  });
});
