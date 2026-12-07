import { describe, expect, it, vi } from 'vitest';
import { Trials } from '../../src/game/progression/trials.js';

function gameFor(trial, { level = 100, pathId = 'invocations', stepId = 'invocations_1' } = {}) {
  const toast = vi.fn();
  const step = { id: stepId, minLevel: level, trial };
  return {
    progress: { level },
    player: { health: 100 },
    maxHealth: 100,
    toast,
    questlines: { currentStep: (id) => (id === pathId ? step : null) },
  };
}

describe('Trials', () => {
  it('wins a 30-strike spar with at most five attributed hits', () => {
    const game = gameFor({ kind: 'spar', strikes: 30, rules: { maxHits: 5 }, foe: { id: 'student' } });
    const trials = new Trials(game);
    expect(trials.accept('invocations')).toBe(true);

    for (let i = 0; i < 30; i++) trials.strikeResolved('invocations', { sourceId: 'student', strikeId: `s${i}`, hit: i < 5 });

    expect(trials.won('invocations')).toBe(true);
    expect(trials.hudLine('invocations')).toContain('Strikes 30/30');
    expect(trials.hudLine('invocations')).toContain('Hits 5/5');
  });

  it('ignores duplicate and unrelated spar strikes and resets on the sixth hit', () => {
    const game = gameFor({ kind: 'spar', strikes: 30, rules: { maxHits: 5 }, foe: { id: 'student' } });
    const trials = new Trials(game);
    trials.accept('invocations');
    trials.strikeResolved('invocations', { sourceId: 'bystander', strikeId: 'x', hit: true });
    trials.strikeResolved('invocations', { sourceId: 'student', strikeId: 's0', hit: true });
    trials.strikeResolved('invocations', { sourceId: 'student', strikeId: 's0', hit: true });
    for (let i = 1; i < 6; i++) trials.strikeResolved('invocations', { sourceId: 'student', strikeId: `s${i}`, hit: true });

    expect(trials.active('invocations')).toBeNull();
    expect(game.toast).toHaveBeenCalledWith(expect.stringContaining('Again'));
  });

  it('fails no-heal waves on effective healing and wins after four owned waves', () => {
    const game = gameFor({ kind: 'waves', waves: 4, rules: { noHeal: true } });
    const trials = new Trials(game);
    trials.accept('invocations');
    expect(trials.onPlayerHeal('regen', 0)).toBe(false);
    expect(trials.active('invocations')).not.toBeNull();
    expect(trials.onPlayerHeal('regen', 1)).toBe(true);
    expect(trials.active('invocations')).toBeNull();

    trials.accept('invocations');
    for (let wave = 1; wave <= 4; wave++) trials.waveCleared('invocations', wave);
    expect(trials.won('invocations')).toBe(true);
  });

  it('enforces the hunt health floor and qualifying tier and region', () => {
    const game = gameFor({ kind: 'hunt', tier: 'legendary', regionMin: 250, rules: { minHp: 0.3 } });
    const trials = new Trials(game);
    trials.accept('invocations');
    trials.onSlain({ tier: 'legendary', regionMin: 249 });
    expect(trials.won('invocations')).toBe(false);
    trials.onPlayerHealth(0.3);
    trials.onSlain({ tier: 'legendary', regionMin: 250 });
    expect(trials.won('invocations')).toBe(true);

    trials.clear('invocations');
    trials.accept('invocations');
    trials.onPlayerHealth(0.299);
    expect(trials.active('invocations')).toBeNull();
  });

  it('opens duel damage only after an evade from the owned foe and expires exactly after the window', () => {
    const game = gameFor({ kind: 'duel', foe: { id: 'echo', onlyAfterDodge: 1.5 }, rules: {} });
    const trials = new Trials(game);
    trials.accept('invocations');
    expect(trials.canDamageFoe('echo')).toBe(false);
    trials.onEvade({ sourceId: 'bystander' });
    expect(trials.canDamageFoe('echo')).toBe(false);
    trials.onEvade({ sourceId: 'echo' });
    expect(trials.canDamageFoe('echo')).toBe(true);
    trials.tick(1.5);
    expect(trials.canDamageFoe('echo')).toBe(true);
    trials.tick(0.001);
    expect(trials.canDamageFoe('echo')).toBe(false);
  });

  it('completes repeatable Guardian echoes without consulting finite Seals', () => {
    const game = gameFor({ kind: 'duel', foe: { id: 'guardian_echo', count: 2 }, rules: {} });
    const trials = new Trials(game);
    trials.accept('invocations');
    trials.onSlain({ trialFoe: true, trialId: 'invocations:invocations_1', id: 'guardian_echo:1' });
    expect(trials.won('invocations')).toBe(false);
    trials.onSlain({ trialFoe: true, trialId: 'invocations:invocations_1', id: 'guardian_echo:2' });
    expect(trials.won('invocations')).toBe(true);
  });

  it('wins a yielding duel without killing the teacher', () => {
    const game = gameFor({ kind: 'duel', foe: { id: 'kaien', yieldsAt: 0.01 }, rules: { noHeal: true } });
    const trials = new Trials(game);
    trials.accept('invocations');
    expect(trials.onFoeDamage({ id: 'kaien', hpRatio: 0.01 })).toBe(true);
    expect(trials.won('invocations')).toBe(true);
  });

  it('death resets an active trial while a won trial round-trips', () => {
    const game = gameFor({ kind: 'waves', waves: 1, rules: {} });
    const trials = new Trials(game);
    trials.accept('invocations');
    trials.onPlayerDeath();
    expect(trials.active('invocations')).toBeNull();

    trials.accept('invocations');
    trials.waveCleared('invocations', 1);
    const restored = new Trials(game, JSON.parse(JSON.stringify(trials.toJSON())));
    expect(restored.won('invocations')).toBe(true);
    expect(restored.toJSON()).toEqual(trials.toJSON());
  });

  it('wins a craft trial by crafting the named item since accepting, and ignores unrelated items', () => {
    const game = gameFor({ kind: 'craft', item: 'vein_breaker', count: 1, rules: {} }, { pathId: 'forge' });
    const trials = new Trials(game);
    expect(trials.accept('forge')).toBe(true);
    expect(trials.won('forge')).toBe(false);
    expect(trials.hudLine('forge')).toContain('Craft vein_breaker 0/1');
    trials.onCraft('sunweave_cloth');
    expect(trials.won('forge')).toBe(false);
    trials.onCraft('vein_breaker');
    expect(trials.won('forge')).toBe(true);
    expect(trials.hudLine('forge')).toContain('Return to your teacher');
  });

  it('requires the configured count of crafted items and de-duplicates nothing', () => {
    const game = gameFor({ kind: 'craft', item: 'rune_vellum', count: 2, rules: {} }, { pathId: 'arcanist' });
    const trials = new Trials(game);
    trials.accept('arcanist');
    trials.onCraft('rune_vellum');
    expect(trials.won('arcanist')).toBe(false);
    trials.onCraft('rune_vellum');
    expect(trials.won('arcanist')).toBe(true);
  });
});
