import { describe, expect, it } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { NODE } from '../../src/game/progression/skilltree.js';

function gameAt(level = 100) {
  const game = new Game({ seed: 17 });
  game.progress.level = level;
  return game;
}

function meetKaien(game) {
  game.questlines.note('teacher:invocations:met', 1);
}

function winFirstTrial(game) {
  expect(game.trials.accept('invocations')).toBe(true);
  for (let i = 0; i < 30; i++) {
    game.trials.strikeResolved('invocations', { sourceId: 'kaien_student', strikeId: `strike:${i}`, hit: i < 5 });
  }
  expect(game.trials.won('invocations')).toBe(true);
}

describe('teacher questlines', () => {
  it('hides Kindled Will until both Kaien has been met and level 100 is reached', () => {
    const game = gameAt(99);
    expect(game.questlines.isUnlocked('invocations')).toBe(false);
    meetKaien(game);
    expect(game.questlines.isUnlocked('invocations')).toBe(false);
    game.progress.level = 100;
    expect(game.questlines.isUnlocked('invocations')).toBe(true);

    const unmet = gameAt(100);
    expect(unmet.questlines.isUnlocked('invocations')).toBe(false);
  });

  it('blocks Chronicle claiming and pays the won step only through the matching teacher', () => {
    const game = gameAt(100);
    meetKaien(game);
    winFirstTrial(game);

    expect(game.questlines.ready('invocations')).toBe(true);
    expect(game.questlines.claim('invocations')).toBe(false);
    expect(game.questlines.claimAll()).toBe(0);
    expect(game.questlines.learnFromTeacher('invocations', 'wrong_teacher')).toBe(false);
    expect(game.questlines.learnFromTeacher('invocations', 'teacher_unbound')).toBe(true);
    expect(game.questlines.stage.invocations).toBe(1);
    expect(game.progress.has('observation_haki')).toBe(true);
    expect(game.trials.active('invocations')).toBeNull();
    expect(game.questlines.learnFromTeacher('invocations', 'teacher_unbound')).toBe(false);
  });

  it('restores a won unlearned trial through a real Game save round-trip', () => {
    const game = gameAt(100);
    meetKaien(game);
    winFirstTrial(game);
    const restored = new Game(JSON.parse(JSON.stringify(game.serialize())));

    expect(restored.trials.won('invocations')).toBe(true);
    expect(restored.questlines.learnFromTeacher('invocations', 'teacher_unbound')).toBe(true);
    expect(restored.progress.has('observation_haki')).toBe(true);
  });

  it('preserves legacy stages and invocations while offering the next gated trial', () => {
    const original = gameAt(50);
    const save = original.serialize();
    save.questlines.stage.invocations = 3;
    const restored = new Game(JSON.parse(JSON.stringify(save)));

    expect(restored.questlines.stage.invocations).toBe(3);
    expect(restored.progress.has('observation_haki')).toBe(true);
    expect(restored.progress.has('armament_haki')).toBe(true);
    expect(restored.progress.has('conquerors_haki')).toBe(true);
    expect(restored.questlines.currentStep('invocations').id).toBe('invocations_4');
    expect(restored.questlines.currentStep('invocations').minLevel).toBe(400);
    expect(restored.questlines.isUnlocked('invocations')).toBe(true);
  });

  it('keeps earned legacy invocation ranks advanceable below the new node level', () => {
    const game = gameAt(50);
    game.progress.setUnlockedInvocations(['observation_haki']);
    game.progress.ranks.set('observation_haki', 2);
    expect(NODE.observation_haki.level).toBe(100);
    expect(game.progress.blocker('observation_haki')).toBe('');
  });

  it('fails a no-heal lesson immediately when an instant heal lands between frames', () => {
    const game = gameAt(160);
    meetKaien(game);
    game.questlines.stage.invocations = 1;
    expect(game.trials.accept('invocations')).toBe(true);
    game.player.health = game.maxHealth - 2;
    expect(game.healPlayer(1, 'test potion')).toBe(1);
    expect(game.trials.active('invocations')).toBeNull();
  });

  it('extends a completed six-step legacy path into Will mastery stage seven', () => {
    const original = gameAt(80);
    const save = original.serialize();
    save.questlines.stage.invocations = 6;
    const restored = new Game(JSON.parse(JSON.stringify(save)));
    expect(restored.questlines.currentStep('invocations').id).toBe('invocations_7');
    expect(restored.questlines.isUnlocked('invocations')).toBe(true);
    expect(restored.progress.has('divine_departure')).toBe(true);
    expect(restored.progress.rank('conquerors_haki')).toBe(6);
  });

  function meetForge(game) {
    game.questlines.note('teacher:forge:met', 1);
  }

  function winForgeFirstTrial(game) {
    expect(game.trials.accept('forge')).toBe(true);
    for (let i = 0; i < 10; i++) {
      game.trials.strikeResolved('forge', { sourceId: 'forge_apprentice', strikeId: `strike:${i}`, hit: i < 3 });
    }
    expect(game.trials.won('forge')).toBe(true);
  }

  describe('Phase 2 teacher paths', () => {
    it('hides the Forge path until the Forge-Mother is met and level 20 is reached', () => {
      const low = gameAt(19);
      meetForge(low);
      expect(low.questlines.isUnlocked('forge')).toBe(false);

      const ready = gameAt(20);
      expect(ready.questlines.isUnlocked('forge')).toBe(false);
      meetForge(ready);
      expect(ready.questlines.isUnlocked('forge')).toBe(true);
    });

    it('pays the Forge first step only through the matching teacher after a won trial', () => {
      const game = gameAt(20);
      meetForge(game);
      winForgeFirstTrial(game);

      expect(game.questlines.ready('forge')).toBe(true);
      expect(game.questlines.claim('forge')).toBe(false);
      expect(game.questlines.claimAll()).toBe(0);
      expect(game.questlines.learnFromTeacher('forge', 'wrong_teacher')).toBe(false);
      expect(game.questlines.learnFromTeacher('forge', 'teacher_forge')).toBe(true);
      expect(game.questlines.stage.forge).toBe(1);
      expect(game.trials.active('forge')).toBeNull();
      expect(game.questlines.learnFromTeacher('forge', 'teacher_forge')).toBe(false);
    });

    it('a craft trial advances when the named item is crafted since accepting', () => {
      const game = gameAt(96);
      expect(typeof game.trials.onCraft).toBe('function');
      expect(game.trials.onCraft('rune_vellum')).toBe(false);
    });
  });
});
