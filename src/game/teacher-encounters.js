const LOCAL_KINDS = new Set(['spar', 'waves', 'duel']);
const duelCreature = (trial) => trial.foe?.bossTier === 'absolute' ? 'titan'
  : trial.foe?.bossTier === 'mythical' ? 'cyclops'
    : trial.foe?.bossTier === 'legendary' ? 'cockatrice'
      : 'golem';

/**
 * Owns transient entities and telegraphs for saved teacher trials.
 *
 * How: Reconstructs local encounters from `Trials.states`, tags every spawned foe with a trial ID,
 * and reports authored strike/wave/evade events back to the pure rule engine.
 * Why: Entity lists are intentionally not saved, while trial progress and won state are.
 * Benefits:
 * - Reloading restarts an unfinished encounter without duplicates.
 * - Scripted foes work in peaceful worlds and can be excluded from ordinary rewards.
 */
export class TeacherEncounters {
  /** @param {Object} game - Owning Game-like runtime. */
  constructor(game) {
    this.game = game;
    this.runtime = new Map();
  }

  owned(trialId) {
    return this.game.enemies.filter((enemy) => enemy.trialFoe && enemy.trialId === trialId);
  }

  cleanup(pathId) {
    const trialId = this.runtime.get(pathId)?.trialId;
    if (trialId) for (const enemy of [...this.owned(trialId)]) this.game.removeEnemy(enemy);
    this.runtime.delete(pathId);
  }

  start(state, trial) {
    const trialId = this.game.trials.trialId(state);
    const runtime = { trialId, stepId: state.stepId, wave: state.progress.waves ?? 0, spawned: false, wait: 0, strike: 0, mark: null, cooldown: 0.5 };
    this.runtime.set(state.pathId, runtime);
    return runtime;
  }

  spawn(state, trial, count, kind = 'golem') {
    const site = this.game.gen.hermitages?.find((entry) => entry.pathId === state.pathId);
    if (!site) return [];
    const runtime = this.runtime.get(state.pathId);
    const out = [];
    for (let i = 0; i < count; i++) {
      const angle = (i / Math.max(1, count)) * Math.PI * 2;
      const enemy = this.game.spawnEnemy(site.x + 0.5 + Math.cos(angle) * 6, site.z + 3.5 + Math.sin(angle) * 6, kind);
      if (!enemy) continue;
      const level = trial.foe?.level === 'player' ? (this.game.progress?.level ?? 1) : (trial.foe?.level ?? this.game.progress?.level ?? 1);
      const hp = Math.max(enemy.hp ?? 1, 12 + level * 0.12);
      Object.assign(enemy, {
        hp,
        maxHp: hp,
        level,
        trialFoe: true,
        trialId: runtime.trialId,
        trialFoeId: trial.foe?.id ?? `wave_${runtime.wave + 1}`,
        trialName: trial.foe?.name ?? 'Trial Foe',
        trialTier: trial.foe?.bossTier ?? null,
        trialGates: Array.isArray(trial.foe?.hakiGates) ? [...trial.foe.hakiGates] : undefined,
        noRewards: true,
      });
      out.push(enemy);
    }
    return out;
  }

  markedStrike(state, trial, runtime, dt) {
    const player = this.game.player;
    if (runtime.mark) {
      runtime.mark.t -= dt;
      if (runtime.mark.t > 0) return;
      const evaded = Math.hypot(player.x - runtime.mark.x, player.z - runtime.mark.z) > 1.35;
      if (trial.kind === 'spar') {
        const hit = !evaded;
        this.game.trials.strikeResolved(state.pathId, { sourceId: trial.foe.id, strikeId: `${runtime.trialId}:${++runtime.strike}`, hit });
        if (hit) this.game.hurt?.(0.5 * (this.game.heart ?? 1), { x: runtime.mark.x - 1, z: runtime.mark.z, trialFoeId: trial.foe.id });
      } else if (evaded) this.game.trials.onEvade({ sourceId: trial.foe.id });
      else this.game.hurt?.(1.5 * (this.game.heart ?? 1), { x: runtime.mark.x - 1, z: runtime.mark.z, trialFoeId: trial.foe.id });
      runtime.mark = null;
      runtime.cooldown = trial.kind === 'spar' ? 0.55 : 1.4;
      return;
    }
    runtime.cooldown -= dt;
    if (runtime.cooldown > 0) return;
    runtime.mark = { x: player.x, z: player.z, t: trial.kind === 'spar' ? 0.75 : 0.9 };
    this.game.emit?.('trialtelegraph', { pathId: state.pathId, sourceId: trial.foe.id, x: player.x, z: player.z, seconds: runtime.mark.t });
  }

  tickWaves(state, trial, runtime, dt) {
    const foes = this.owned(runtime.trialId);
    if (runtime.spawned && foes.length === 0) {
      runtime.spawned = false;
      this.game.trials.waveCleared(state.pathId, runtime.wave);
      runtime.wait = 1.5;
    }
    if (state.won || runtime.spawned) return;
    runtime.wait -= dt;
    if (runtime.wait > 0 || state.progress.waves >= trial.waves) return;
    runtime.wave = state.progress.waves + 1;
    const spawned = this.spawn(state, trial, Math.min(6, runtime.wave + 1), runtime.wave > 2 ? 'brute' : 'gloomling');
    runtime.spawned = spawned.length > 0;
    this.game.emit?.('trialwave', { pathId: state.pathId, wave: runtime.wave, total: trial.waves });
  }

  /** Advances all active local teacher encounters for one simulation frame. */
  tick(dt) {
    this.game.trials.tick(dt);
    const states = this.game.trials.states ?? {};
    for (const pathId of [...this.runtime.keys()]) if (!states[pathId] || states[pathId].won) this.cleanup(pathId);
    for (const state of Object.values(states)) {
      const trial = this.game.trials.definition(state.pathId);
      if (!trial || state.won || !LOCAL_KINDS.has(trial.kind)) continue;
      const site = this.game.gen.hermitages?.find((entry) => entry.pathId === state.pathId);
      if (!site || Math.hypot(this.game.player.x - site.x, this.game.player.z - site.z) > 55) {
        this.cleanup(state.pathId);
        continue;
      }
      let runtime = this.runtime.get(state.pathId);
      if (!runtime || runtime.stepId !== state.stepId) {
        this.cleanup(state.pathId);
        runtime = this.start(state, trial);
      }
      if (trial.kind === 'spar') this.markedStrike(state, trial, runtime, dt);
      else if (trial.kind === 'waves') this.tickWaves(state, trial, runtime, dt);
      else {
        if (!runtime.spawned && this.owned(runtime.trialId).length === 0) {
          runtime.spawned = this.spawn(state, trial, trial.foe?.count ?? 1, duelCreature(trial)).length > 0;
        }
        if (Number.isFinite(trial.foe?.onlyAfterDodge)) this.markedStrike(state, trial, runtime, dt);
      }
    }
  }
}
