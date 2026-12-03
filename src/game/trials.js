const TIER_ORDER = Object.freeze(['common', 'uncommon', 'rare', 'unique', 'legendary', 'mythical', 'abomination', 'absolute']);

const clone = (value) => JSON.parse(JSON.stringify(value));

/**
 * Serializable rule engine for teacher trials.
 *
 * How: Owns only deterministic counters, attribution, rule failures, and win state while the Game
 * runtime owns rendered/spawned encounter entities.
 * Why: Trial rules must be unit-testable without DOM or Three.js and survive save/load boundaries.
 * Benefits:
 * - Combat integrations send small attributed events.
 * - Phase 2 adds trial data without another state machine.
 */
export class Trials {
  /**
   * Restores valid trial states for the owning game.
   *
   * How: Copies plain saved state and discards malformed path entries.
   * Why: Save data is untrusted and older saves contain no trial block.
   * Benefits:
   * - Fresh and legacy worlds share one constructor.
   *
   * @param {Object} game - Owning Game-like object.
   * @param {Object|null} [saved=null] - Serialized `{ states }` block.
   */
  constructor(game, saved = null) {
    this.game = game;
    const states = saved?.states && typeof saved.states === 'object' ? saved.states : {};
    this.states = {};
    for (const [pathId, state] of Object.entries(states)) {
      if (!state || typeof state !== 'object' || typeof state.stepId !== 'string') continue;
      this.states[pathId] = {
        pathId,
        stepId: state.stepId,
        startedAt: Number.isFinite(state.startedAt) ? state.startedAt : 0,
        progress: state.progress && typeof state.progress === 'object' ? clone(state.progress) : {},
        hits: Math.max(0, Math.floor(state.hits ?? 0)),
        won: !!state.won,
        base: state.base && typeof state.base === 'object' ? clone(state.base) : {},
      };
    }
  }

  definition(pathId) {
    return this.game?.questlines?.currentStep?.(pathId)?.trial ?? null;
  }

  teacherName(pathId) {
    const teacher = this.game?.questlines?.teacherForPath?.(pathId);
    return teacher?.name ?? 'Your teacher';
  }

  trialId(state) {
    return `${state.pathId}:${state.stepId}`;
  }

  fail(pathId) {
    if (!this.states[pathId]) return false;
    delete this.states[pathId];
    this.game?.toast?.(`${this.teacherName(pathId)}: Again. Come back when you are ready.`);
    this.game?.emit?.('trial', { state: 'failed', pathId });
    return true;
  }

  finish(state) {
    if (state.won) return false;
    state.won = true;
    this.game?.emit?.('trial', { state: 'won', pathId: state.pathId, stepId: state.stepId });
    return true;
  }

  /**
   * Starts the current teacher step when its level gate is met.
   *
   * How: Snapshots the current step ID and initializes kind-neutral progress.
   * Why: A saved trial must remain tied to the step that was accepted.
   * Benefits:
   * - Stale dialog actions cannot silently start a later step.
   *
   * @param {string} pathId - Teacher questline identifier.
   * @returns {boolean} Whether a new trial started.
   */
  accept(pathId) {
    if (this.states[pathId]) return false;
    const step = this.game?.questlines?.currentStep?.(pathId);
    const trial = step?.trial;
    if (!step || !trial || (this.game?.progress?.level ?? 1) < (step.minLevel ?? 1)) return false;
    const state = {
      pathId,
      stepId: step.id,
      startedAt: this.game?.time ?? 0,
      progress: { strikes: 0, waves: 0, foes: 0, crafted: 0, strikeIds: [], foeIds: [], damageWindow: null },
      hits: 0,
      won: false,
      base: {},
    };
    this.states[pathId] = state;
    this.game?.emit?.('trial', { state: 'accepted', pathId, stepId: step.id });
    return true;
  }

  /**
   * Abandons and clears one path's active or won trial.
   *
   * How: Removes only the requested path state and emits a lifecycle event.
   * Why: Different teacher paths may coexist without deleting each other's work.
   * Benefits:
   * - Encounter cleanup can subscribe to one explicit event.
   *
   * @param {string} pathId - Teacher questline identifier.
   * @returns {boolean} Whether state was removed.
   */
  abandon(pathId) {
    if (!this.states[pathId]) return false;
    delete this.states[pathId];
    this.game?.emit?.('trial', { state: 'abandoned', pathId });
    return true;
  }

  /**
   * Returns one path's current trial state.
   *
   * How: Reads the path-keyed state table.
   * Why: UI and encounter runtime need a shared source of truth.
   * Benefits:
   * - Missing trials consistently return `null`.
   *
   * @param {string} pathId - Teacher questline identifier.
   * @returns {Object|null} Trial state or `null`.
   */
  active(pathId) {
    return this.states[pathId] ?? null;
  }

  /**
   * Advances time-sensitive rule windows.
   *
   * How: Decrements open evade windows while preserving zero for the inclusive boundary frame.
   * Why: Duel damage eligibility must be deterministic and independent of wall-clock time.
   * Benefits:
   * - Unit tests and live play use the same simulation clock.
   *
   * @param {number} dt - Simulation seconds elapsed.
   * @returns {void}
   */
  tick(dt) {
    for (const state of Object.values(this.states)) {
      if (state.won || state.progress.damageWindow === null) continue;
      state.progress.damageWindow -= Math.max(0, dt);
      if (state.progress.damageWindow < 0) state.progress.damageWindow = null;
    }
  }

  /**
   * Records one uniquely attributed spar strike resolution.
   *
   * How: Filters by the configured foe ID and de-duplicates stable strike IDs before counting hits.
   * Why: Unrelated attackers and duplicate animation callbacks must not advance or fail a trial.
   * Benefits:
   * - Both spatial misses and landed hits count toward the same authored total.
   *
   * @param {string} pathId - Teacher questline identifier.
   * @param {{sourceId:string,strikeId:string,hit:boolean}} event - Resolved strike event.
   * @returns {boolean} Whether the event was accepted.
   */
  strikeResolved(pathId, event) {
    const state = this.states[pathId], trial = this.definition(pathId);
    if (!state || state.won || trial?.kind !== 'spar' || event?.sourceId !== trial.foe?.id || !event?.strikeId) return false;
    if (state.progress.strikeIds.includes(event.strikeId)) return false;
    state.progress.strikeIds.push(event.strikeId);
    state.progress.strikes++;
    if (event.hit) state.hits++;
    if (state.hits > (trial.rules?.maxHits ?? Infinity)) return this.fail(pathId);
    if (state.progress.strikes >= (trial.strikes ?? 1)) this.finish(state);
    return true;
  }

  /**
   * Records completion of one sequential owned wave.
   *
   * How: Accepts only the next one-based wave number and wins at the configured total.
   * Why: Replayed callbacks or unrelated enemy deaths cannot skip waves.
   * Benefits:
   * - Encounter code may retry a notification safely.
   *
   * @param {string} pathId - Teacher questline identifier.
   * @param {number} wave - One-based wave number.
   * @returns {boolean} Whether the wave advanced.
   */
  waveCleared(pathId, wave) {
    const state = this.states[pathId], trial = this.definition(pathId);
    if (!state || state.won || trial?.kind !== 'waves' || wave !== state.progress.waves + 1) return false;
    state.progress.waves = wave;
    if (wave >= (trial.waves ?? 1)) this.finish(state);
    return true;
  }

  /**
   * Applies an effective player-healing event to no-heal trials.
   *
   * How: Ignores zero-effect attempts and fails every active non-won state whose rule sets `noHeal`.
   * Why: Opening a consumable at full health should not fail a run, but actual healing should.
   * Benefits:
   * - All healing sources share one consistent rule boundary.
   *
   * @param {string} source - Healing source identifier for diagnostics.
   * @param {number} amount - Effective health restored.
   * @returns {boolean} Whether any trial failed.
   */
  onPlayerHeal(source, amount) {
    if (!(amount > 0)) return false;
    let failed = false;
    for (const state of Object.values({ ...this.states })) {
      const trial = this.definition(state.pathId);
      if (!state.won && trial?.rules?.noHeal) failed = this.fail(state.pathId) || failed;
    }
    return failed;
  }

  /**
   * Checks current HP ratio against every active minimum-health rule.
   *
   * How: Uses a strict-below comparison so the exact threshold remains valid.
   * Why: Direct environmental damage and combat damage must share the same boundary.
   * Benefits:
   * - Frame polling can cover health changes outside `Game.hurt()`.
   *
   * @param {number} ratio - Current health divided by maximum health.
   * @returns {boolean} Whether any trial failed.
   */
  onPlayerHealth(ratio) {
    let failed = false;
    for (const state of Object.values({ ...this.states })) {
      const minHp = this.definition(state.pathId)?.rules?.minHp;
      if (!state.won && Number.isFinite(minHp) && ratio < minHp) failed = this.fail(state.pathId) || failed;
    }
    return failed;
  }

  /**
   * Opens a source-filtered damage window after a deliberate evade.
   *
   * How: Matches the event source to each duel foe and copies its configured seconds.
   * Why: Passive or unrelated dodges must never expose the Echo.
   * Benefits:
   * - The encounter adapter can define deliberate telegraph evasion separately from RNG stats.
   *
   * @param {{sourceId:string}} event - Attributed evade event.
   * @returns {boolean} Whether a window opened.
   */
  onEvade(event) {
    let opened = false;
    for (const state of Object.values(this.states)) {
      const trial = this.definition(state.pathId), seconds = trial?.foe?.onlyAfterDodge;
      if (!state.won && trial?.kind === 'duel' && event?.sourceId === trial.foe?.id && Number.isFinite(seconds)) {
        state.progress.damageWindow = seconds;
        opened = true;
      }
    }
    return opened;
  }

  /**
   * Determines whether a trial foe may receive damage now.
   *
   * How: Non-windowed foes are always damageable; windowed foes require a non-null timer.
   * Why: Damage gating belongs to rules rather than renderer or weapon code.
   * Benefits:
   * - Melee, arrows, and skills ask the same question.
   *
   * @param {string} foeId - Stable trial foe ID.
   * @returns {boolean} Whether damage is currently allowed.
   */
  canDamageFoe(foeId) {
    for (const state of Object.values(this.states)) {
      const trial = this.definition(state.pathId);
      if (state.won || trial?.kind !== 'duel' || trial.foe?.id !== foeId) continue;
      return !Number.isFinite(trial.foe?.onlyAfterDodge) || state.progress.damageWindow !== null;
    }
    return true;
  }

  /**
   * Records trial-foe damage and resolves nonlethal yield thresholds.
   *
   * How: Matches the foe ID and wins when its remaining HP ratio reaches `yieldsAt`.
   * Why: Master Kaien must end the duel without entering ordinary death/reward handling.
   * Benefits:
   * - Every damage source shares one yield rule.
   *
   * @param {{id:string,hpRatio:number}} event - Damaged foe state.
   * @returns {boolean} Whether the foe yielded.
   */
  onFoeDamage(event) {
    for (const state of Object.values(this.states)) {
      const trial = this.definition(state.pathId), threshold = trial?.foe?.yieldsAt;
      if (!state.won && trial?.kind === 'duel' && event?.id === trial.foe?.id && Number.isFinite(threshold) && event.hpRatio <= threshold) {
        this.finish(state);
        return true;
      }
    }
    return false;
  }

  /**
   * Records a creature or owned duel-foe defeat.
   *
   * How: Hunt trials compare tier and region minimum; counted duel foes require the exact trial ID
   * and unique entity ID.
   * Why: Incidental kills must not complete local authored encounters.
   * Benefits:
   * - Repeatable Guardian echoes replace finite Seal consumption safely.
   *
   * @param {Object} enemy - Defeated enemy event data.
   * @param {string} [tier=enemy.tier] - Optional explicit creature tier.
   * @returns {boolean} Whether any trial advanced or won.
   */
  onSlain(enemy, tier = enemy?.tier) {
    let changed = false;
    for (const state of Object.values(this.states)) {
      if (state.won) continue;
      const trial = this.definition(state.pathId);
      if (trial?.kind === 'hunt' && trial.tier) {
        const got = TIER_ORDER.indexOf(tier), need = TIER_ORDER.indexOf(trial.tier);
        if (got >= need && (enemy?.regionMin ?? -Infinity) >= (trial.regionMin ?? -Infinity)) {
          this.finish(state);
          changed = true;
        }
      } else if (trial?.kind === 'duel' && (trial.foe?.count ?? 1) > 1 && enemy?.trialFoe && enemy.trialId === this.trialId(state) && enemy.id) {
        if (!state.progress.foeIds.includes(enemy.id)) {
          state.progress.foeIds.push(enemy.id);
          state.progress.foes++;
          changed = true;
          if (state.progress.foes >= trial.foe.count) this.finish(state);
        }
      } else if (trial?.kind === 'duel' && enemy?.trialFoe && enemy.trialId === this.trialId(state) && enemy?.trialFoeId === trial.foe?.id) {
        this.finish(state);
        changed = true;
      }
    }
    return changed;
  }

  /**
   * Records a crafted item and advances matching craft trials.
   *
   * How: Counts one crafted unit of `itemId` toward each active non-won craft trial whose configured
   * item matches, then finishes the trial when its `count` is reached.
   * Why: Forge and Loom & Rune teacher paths can require a named piece crafted at the bench since
   * accepting the lesson, without consulting lifetime inventory or unrelated crafting.
   * Benefits:
   * - Craft trials share the same finish/lifecycle as combat trials.
   *
   * @param {string} itemId - Stable identifier of the crafted item.
   * @returns {boolean} Whether any craft trial advanced or won.
   */
  onCraft(itemId) {
    let changed = false;
    for (const state of Object.values(this.states)) {
      if (state.won) continue;
      const trial = this.definition(state.pathId);
      if (trial?.kind !== 'craft' || trial.item !== itemId) continue;
      state.progress.crafted = (state.progress.crafted ?? 0) + 1;
      changed = true;
      if (state.progress.crafted >= (trial.count ?? 1)) this.finish(state);
    }
    return changed;
  }

  /**
   * Resets every unfinished trial after player death.
   *
   * How: Copies path IDs before deletion and preserves already-won state for teacher learning.
   * Why: Death is a universal failure condition, while a completed lesson should not be revoked.
   * Benefits:
   * - Multi-path state remains deterministic.
   *
   * @returns {number} Number of trials reset.
   */
  onPlayerDeath() {
    let count = 0;
    for (const state of Object.values({ ...this.states })) if (!state.won && this.fail(state.pathId)) count++;
    return count;
  }

  /**
   * Checks whether one path has a completed unlearned trial.
   *
   * How: Reads the saved state win flag.
   * Why: Questline measures and teacher dialog share the same completion predicate.
   * Benefits:
   * - Win persistence is independent of local encounter entities.
   *
   * @param {string} pathId - Teacher questline identifier.
   * @returns {boolean} Whether its trial is won.
   */
  won(pathId) {
    return !!this.states[pathId]?.won;
  }

  /**
   * Clears one path after its teacher pays the reward.
   *
   * How: Deletes path state without failure copy or toast.
   * Why: Learning is the successful terminal transition.
   * Benefits:
   * - The next step can be accepted immediately.
   *
   * @param {string} pathId - Teacher questline identifier.
   * @returns {boolean} Whether state existed.
   */
  clear(pathId) {
    if (!this.states[pathId]) return false;
    delete this.states[pathId];
    return true;
  }

  /**
   * Formats a concise live HUD counter for one trial.
   *
   * How: Selects counters by trial kind and returns a won message after completion.
   * Why: Players need actionable feedback without opening the teacher dialog.
   * Benefits:
   * - UI remains a pure state reader.
   *
   * @param {string} pathId - Teacher questline identifier.
   * @returns {string} Tracker text or an empty string.
   */
  hudLine(pathId) {
    const state = this.states[pathId], trial = this.definition(pathId);
    if (!state || !trial) return '';
    const won = state.won ? ' · Return to your teacher' : '';
    if (trial.kind === 'spar') return `Strikes ${state.progress.strikes}/${trial.strikes} · Hits ${state.hits}/${trial.rules?.maxHits ?? 0}${won}`;
    if (state.won) return 'Trial won · Return to your teacher';
    if (trial.kind === 'waves') return `Waves ${state.progress.waves}/${trial.waves}`;
    if (trial.kind === 'duel' && (trial.foe?.count ?? 1) > 1) return `Echoes ${state.progress.foes}/${trial.foe.count}`;
    if (trial.kind === 'duel' && Number.isFinite(trial.foe?.onlyAfterDodge)) return state.progress.damageWindow === null ? 'Evade the marked strike' : `Opening ${Math.max(0, state.progress.damageWindow).toFixed(1)}s`;
    if (trial.kind === 'hunt') return `Hunt ${trial.tier ?? 'target'} · Region Lv ${trial.regionMin ?? 1}+`;
    if (trial.kind === 'craft') return `Craft ${trial.item} ${state.progress.crafted}/${trial.count ?? 1}`;
    return 'Trial in progress';
  }

  /**
   * Serializes plain deterministic trial state.
   *
   * How: Deep-copies the path table to prevent mutation of live state through save objects.
   * Why: Save writers and tests require JSON-safe ownership.
   * Benefits:
   * - Round trips are deterministic.
   *
   * @returns {{states:Object}} JSON-safe trial state.
   */
  toJSON() {
    return { states: clone(this.states) };
  }
}
