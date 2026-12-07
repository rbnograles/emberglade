import { hash2 } from '../../core/noise.js';
import { LORE } from '../creatures/mythics.js';
import { roomNear } from '../creatures/territories.js';
import { kindLevel, scaleEnemyToLevel, wildSpawnLevel } from '../combat/fear.js';
import { regionOf } from '../../world/geography/regions.js';

/**
 * Maximum number of unprevented raid breaks allowed before the world crumbles.
 * @type {number}
 */
export const MAX_RAID_BREAKS = 20;

/**
 * Number of in-game days the player has after the world crumbles before Game Over.
 * @type {number}
 */
export const CRUMBLE_DAYS = 3;

/**
 * Default interval in in-game days between scheduled creature raids.
 * @type {number}
 */
export const RAID_EVERY = 3;

/**
 * First in-game day on which a creature raid can be scheduled.
 * @type {number}
 */
export const FIRST_RAID = 3;

/**
 * Days ahead of a scheduled raid when the world receives a warning.
 * @type {number}
 */
export const RAID_WARN_DAYS = 1;

/**
 * Duration in seconds of an active creature raid wave before raiders break through.
 * @type {number}
 */
export const RAID_DURATION = 120;

/**
 * Time of day (0..1, where 0.56 is dusk) when a scheduled raid begins.
 * @type {number}
 */
export const RAID_DUSK = 0.56;

/**
 * Distance in tiles around the target where raid creatures spawn.
 * @type {number}
 */
export const RAID_SPAWN_RADIUS = 20;

/**
 * Radius in tiles within which great creature territories break loose during world crumble.
 * @type {number}
 */
export const UNLEASHED_RADIUS = 160;

/**
 * Maximum number of unleashed great creatures spawned near the player at once when crumbled.
 * @type {number}
 */
export const UNLEASHED_MAX = 4;

/**
 * Interval in seconds between unleashed creature spawns during the crumble phase.
 * @type {number}
 */
export const UNLEASH_INTERVAL = 12;

/**
 * Interval in seconds between ground tremors during the crumble phase.
 * @type {number}
 */
export const TREMOR_INTERVAL = 10;

const finite = (...vals) => vals.every(Number.isFinite);

/**
 * Manages periodic creature raids, tracks unprevented raid breaks up to `MAX_RAID_BREAKS` (20),
 * and orchestrates the world-crumble apocalypse and 3-day Game Over countdown.
 *
 * How it works:
 * - Periodically schedules creature raids near settlements or the player's camp.
 * - Spawns waves of hostile creatures (`e.raid = true`). Defeating all raiders before the timer
 *   expires repels the raid and grants coin/XP rewards.
 * - Failing to repel a wave only costs the settlement; it is not a raid break. Only a great creature's
 *   breakout (disasters.js) that runs out its days unstopped records one.
 * - Reaching 20 raid breaks triggers `triggerCrumble()`: all creatures break loose (territory
 *   bounds are lifted and unleashed spawns intensify day and night) and a 3-day countdown starts.
 * - Surviving 3 days past `crumbleDay` triggers `triggerGameOver()`, ending the game.
 *
 * Why & Benefits:
 * - Creates escalating long-term stakes that tie together base defense, combat, and exploration.
 * - Decouples raid state from rendering via `game.emit(...)` and `hudLine()`, keeping logic
 *   deterministic, serializable, and easy to unit test.
 */
export class Raids {
  /**
   * Creates a new `Raids` controller, optionally restoring state from a save object.
   *
   * @param {import('./game.js').Game} game - Parent game instance.
   * @param {object} [saved] - Serialized raid state from a saved game.
   */
  constructor(game, saved = null) {
    this.game = game;
    this.breaks = Number.isInteger(saved?.breaks) && saved.breaks >= 0 ? saved.breaks : 0;
    this.next = Number.isFinite(saved?.next) ? saved.next : Math.max(FIRST_RAID, game.day + RAID_EVERY);

    const c = saved?.coming;
    this.coming = c && typeof c.targetName === 'string' && finite(c.day, c.x, c.z, c.count)
      ? {
          day: c.day,
          targetName: c.targetName,
          x: c.x,
          z: c.z,
          count: c.count,
          kinds: Array.isArray(c.kinds) ? [...c.kinds] : ['gloomling'],
        }
      : null;

    const cur = saved?.current;
    this.current = cur && typeof cur.targetName === 'string' && finite(cur.x, cur.z, cur.total, cur.timer, cur.duration)
      ? {
          ...(typeof cur.storyRaidId === 'string' ? { storyRaidId: cur.storyRaidId } : {}),
          ...(Number.isFinite(cur.minLv) ? { minLv: cur.minLv } : {}),
          ...(Number.isFinite(cur.maxLv) ? { maxLv: cur.maxLv } : {}),
          ...(Number.isFinite(cur.rewardTotems) ? { rewardTotems: cur.rewardTotems } : {}),
          targetName: cur.targetName,
          x: cur.x,
          z: cur.z,
          total: cur.total,
          spawned: cur.spawned ?? cur.total,
          timer: cur.timer,
          duration: cur.duration,
          kinds: Array.isArray(cur.kinds) && cur.kinds.length ? [...cur.kinds] : ['gloomling'],
        }
      : null;
    // raiders are not saved with the world: those still standing when it was saved come back on the
    // first tick, so a reloaded wave is neither lost nor won for free
    this.respawn = this.current ? (Number.isInteger(cur.alive) && cur.alive >= 0 ? cur.alive : this.current.total) : 0;

    this.crumbled = !!saved?.crumbled || this.breaks >= MAX_RAID_BREAKS;
    this.crumbleDay = Number.isFinite(saved?.crumbleDay) ? saved.crumbleDay : (this.crumbled ? game.day : null);
    this.gameOverDay = Number.isFinite(saved?.gameOverDay)
      ? saved.gameOverDay
      : (this.crumbled && this.crumbleDay !== null ? this.crumbleDay + CRUMBLE_DAYS : null);
    this.gameOver = !!saved?.gameOver || (this.crumbled && this.gameOverDay !== null && game.day >= this.gameOverDay);

    this.unleashTimer = 2;
    this.tremorTimer = TREMOR_INTERVAL;
  }

  /**
   * Serializes the raid system state for saving to localStorage/JSON.
   *
   * @returns {object} Plain JSON-serializable state object.
   */
  toJSON() {
    return {
      breaks: this.breaks,
      next: this.next,
      coming: this.coming ? { ...this.coming, kinds: [...this.coming.kinds] } : null,
      current: this.current
        ? { ...this.current, kinds: [...(this.current.kinds ?? [])], alive: this.respawn || this.game.enemies.filter((e) => e.raid && e.hp > 0).length }
        : null,
      crumbled: this.crumbled,
      crumbleDay: this.crumbleDay,
      gameOverDay: this.gameOverDay,
      gameOver: this.gameOver,
    };
  }

  /**
   * Returns how many raid breaks remain before the world crumbles.
   *
   * @returns {number} Remaining breaks (0 if already crumbled).
   */
  breaksLeft() {
    return Math.max(0, MAX_RAID_BREAKS - this.breaks);
  }

  /**
   * Returns how many in-game days remain before Game Over once the world has crumbled.
   *
   * @returns {number} Days left (0 if Game Over day is reached, `CRUMBLE_DAYS` if not crumbled).
   */
  daysLeft() {
    if (!this.crumbled || this.gameOverDay === null) return CRUMBLE_DAYS;
    return Math.max(0, this.gameOverDay - this.game.day);
  }

  /**
   * Returns a normalized intensity value `[0..1]` representing how far the world crumble
   * has progressed toward Game Over. Useful for sky/camera/UI apocalypse effects.
   *
   * @returns {number} Crumble intensity from 0 (not crumbled) to 1 (Game Over).
   */
  crumbleIntensity() {
    if (!this.crumbled || this.crumbleDay === null) return 0;
    if (this.gameOver) return 1;
    const elapsed = (this.game.day - this.crumbleDay) + (this.game.time ?? 0);
    return Math.max(0, Math.min(1, elapsed / CRUMBLE_DAYS));
  }

  /**
   * Advances the raid system by `dt` seconds.
   * Handles warning/starting scheduled raids, evaluating active raid waves,
   * and running the unleashed-creature & tremor loop during the world-crumble phase.
   *
   * @param {number} [dt=0] - Elapsed simulation seconds.
   */
  tick(dt = 0) {
    const g = this.game;
    if (this.gameOver) return;

    if (this.crumbled) {
      this.tickCrumble(dt);
      return;
    }

    if (g.rules.enemies <= 0) return;

    if (!this.current) {
      if (!this.coming && g.day >= this.next - RAID_WARN_DAYS) {
        this.warn();
      }
      if (this.coming && g.day >= this.coming.day && g.time >= RAID_DUSK) {
        this.start();
      }
    }

    if (this.current) {
      this.tickActiveRaid(dt);
    }
  }

  /**
   * Picks a target location (nearest settlement or player's camp/position) and creature
   * composition for an upcoming raid.
   *
   * @returns {object} Raid target descriptor `{ targetName, x, z, count, kinds }`.
   */
  pickTarget() {
    const g = this.game, p = g.player;
    const settlements = g.gen.settlementsNear(p.x, p.z, 600);
    let targetName = 'your camp', tx = p.x, tz = p.z;
    if (settlements.length) {
      settlements.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
      const nearest = settlements[0];
      targetName = nearest.name;
      tx = nearest.x + 0.5;
      tz = nearest.z + 0.5;
    } else if (g.gen.camp) {
      targetName = "Hesper's camp";
      tx = g.gen.camp.x + 0.5;
      tz = g.gen.camp.z + 0.5;
    }

    const tile = g.gen.tile(Math.floor(tx), Math.floor(tz));
    const pool = ['gloomling', 'spitter'];
    if (g.day >= 4) pool.push('brute');
    if (tile.frost > 0) pool.push('frostprowler');
    if (tile.heat > 0) pool.push('kilncrab');
    if (g.day >= 8 && ['mountain', 'snow'].includes(tile.biome)) pool.push('golem');

    const count = Math.max(2, Math.round((3 + Math.min(5, Math.floor(g.day / 5))) * g.rules.enemies));
    return { targetName, x: tx, z: tz, count, kinds: pool };
  }

  /**
   * Schedules and announces an upcoming creature raid.
   *
   * @returns {object|null} The scheduled `coming` raid descriptor, or `null` if enemies are disabled.
   */
  warn() {
    const g = this.game;
    if (g.rules.enemies <= 0 || this.crumbled) return null;
    const plan = this.pickTarget();
    const day = Math.max(this.next, g.day + RAID_WARN_DAYS);
    this.coming = { day, ...plan };
    const when = day <= g.day ? 'tonight' : day - g.day === 1 ? 'tomorrow night' : `in ${day - g.day} days`;
    g.herald(`Creatures will raid ${plan.targetName} ${when}.`);
    g.emit('raid', { state: 'warn', raid: this.coming, breaks: this.breaks, max: MAX_RAID_BREAKS });
    return this.coming;
  }

  /**
   * Starts a creature raid wave, spawning raiders around the target area.
   *
   * @returns {object|null} The active raid state, or `null` if enemies are disabled or crumbled.
   */
  start() {
    const g = this.game;
    if (g.rules.enemies <= 0 || this.crumbled) return null;
    const plan = this.coming ?? this.pickTarget();
    this.coming = null;
    this.next = g.day + RAID_EVERY;

    const spawned = this.spawnWave(plan.x, plan.z, plan.count, plan.kinds);
    this.current = {
      targetName: plan.targetName,
      x: plan.x,
      z: plan.z,
      total: spawned,
      spawned,
      timer: RAID_DURATION,
      duration: RAID_DURATION,
      kinds: [...plan.kinds],
    };
    this.respawn = 0;

    g.herald(`A creature raid has begun at ${plan.targetName}! Repel ${spawned} raiders before they break through!`);
    g.emit('raid', { state: 'start', raid: this.current, breaks: this.breaks, max: MAX_RAID_BREAKS });
    return this.current;
  }

  /**
   * Starts a scripted story raid (such as the two Dewhaven ward totem raids) using the core raid system.
   *
   * How: Spawns `count` raiders around `(x, z)` clamped to `[minLv, maxLv]`, tags `this.current.storyRaidId`,
   * and emits the standard `'raid'` event. On peaceful worlds (`rules.enemies <= 0`), marks the raid
   * defended immediately so story progression never stalls.
   * Why: Reuses raid HUD, banners, wave combat, and save/reload respawning without duplicating raid logic.
   * Benefits:
   * - Consistent player feedback for both periodic and story raids.
   * - Safe retry on breach: failing a story raid never adds a world-crumble break and can be retriggered.
   *
   * @param {{ id: string, targetName: string, x: number, z: number, count: number, kinds: string[], minLv?: number, maxLv?: number }} plan
   * @returns {object|null} Active raid state, or `null` if waived in peaceful mode.
   */
  startStoryRaid(plan) {
    const g = this.game;
    if (!plan || this.crumbled) return null;
    if (g.rules.enemies <= 0) {
      g.story?.onStoryRaidDefended?.(plan.id);
      return null;
    }
    if (this.current?.storyRaidId === plan.id) return this.current;
    if (this.current) {
      for (const e of g.enemies.filter((x) => x.raid)) g.removeEnemy(e);
      this.current = null;
    }
    const kinds = Array.isArray(plan.kinds) && plan.kinds.length ? plan.kinds : ['gloomling', 'spitter'];
    const spawned = this.spawnWave(plan.x, plan.z, plan.count, kinds, plan.minLv, plan.maxLv, plan.id);
    this.current = {
      storyRaidId: plan.id,
      ...(Number.isFinite(plan.minLv) ? { minLv: plan.minLv } : {}),
      ...(Number.isFinite(plan.maxLv) ? { maxLv: plan.maxLv } : {}),
      ...(Number.isFinite(plan.rewardTotems) ? { rewardTotems: plan.rewardTotems } : {}),
      targetName: plan.targetName,
      x: plan.x,
      z: plan.z,
      total: spawned,
      spawned,
      timer: RAID_DURATION,
      duration: RAID_DURATION,
      kinds: [...kinds],
    };
    this.respawn = 0;
    const prize = plan.rewardTotems ? ` to claim ${plan.rewardTotems} Ward Totem${plan.rewardTotems === 1 ? '' : 's'}` : '';
    g.herald(`Raid at ${plan.targetName}! Defeat ${spawned} raiders${prize}!`);
    g.emit('raid', { state: 'start', raid: this.current, breaks: this.breaks, max: MAX_RAID_BREAKS });
    return this.current;
  }

  /**
   * Spawns a wave of `count` raid creatures around `(tx, tz)` and marks each with `e.raid = true`.
   *
   * How: Samples concentric rings around `(tx, tz)` preferring dry ground outside Hesper's camp
   * ward, applies regional or scripted level scaling, and tags each creature with `e.raid = true`
   * (plus `e.storyRaidId` for story waves).
   * Why: Guarantees multi-raider waves always spawn completely even near Hesper's camp at night.
   * Benefits:
   * - Eliminates empty or single-foe raid spawns caused by camp ward rejection.
   * - Keeps story raid creatures identifiable for HUD counts and retry cleanup.
   *
   * @param {number} tx - Target X coordinate.
   * @param {number} tz - Target Z coordinate.
   * @param {number} count - Number of creatures to spawn.
   * @param {string[]} [kinds] - Candidate creature kind IDs.
   * @param {number|null} [minLvOverride] - Optional lower level clamp for scripted raids.
   * @param {number|null} [maxLvOverride] - Optional upper level clamp for scripted raids.
   * @param {string|null} [storyRaidId] - Optional story raid identifier.
   * @returns {number} Actual number of creatures spawned.
   */
  spawnWave(tx, tz, count, kinds = ['gloomling', 'brute', 'spitter'], minLvOverride = null, maxLvOverride = null, storyRaidId = null) {
    const g = this.game;
    const targetTile = g.gen.tile(Math.floor(tx), Math.floor(tz));
    const targetReg = regionOf(targetTile.water && targetTile.salt ? 'ocean' : targetTile.biome);
    const pickLv = (kind, reg, i) => {
      if (Number.isFinite(minLvOverride) && Number.isFinite(maxLvOverride)) {
        return Math.max(1, Math.min(maxLvOverride, minLvOverride + (i % Math.max(1, maxLvOverride - minLvOverride + 1))));
      }
      const minLv = Math.max(reg.min, targetReg.min);
      return Math.max(minLv, kindLevel(kind), Math.min(940, Math.round((g.progress?.level ?? 1) - 2 + (i % 4))));
    };
    const camp = g.gen?.camp;
    const clearOfCamp = (x, z) => !camp || Math.hypot(x - (camp.x + 0.5), z - (camp.z + 0.5)) >= 14;
    let spawned = 0;
    for (let i = 0; i < count; i++) {
      const kind = kinds[Math.floor(hash2(g.day + i, 17, g.seed) * kinds.length) % kinds.length];
      let placed = false;
      for (let attempt = 0; attempt < 24; attempt++) {
        const a = ((i + attempt * 0.37) / Math.max(1, count)) * Math.PI * 2;
        const r = 6 + (attempt % 5) * 3.5;
        const x = tx + Math.cos(a) * r;
        const z = tz + Math.sin(a) * r;
        if (!clearOfCamp(x, z) || !g.enemyCanStand(x, z)) continue;
        const e = g.spawnEnemy(x, z, kind);
        if (!e) continue;
        e.raid = true;
        if (storyRaidId) e.storyRaidId = storyRaidId;
        const tile = g.gen.tile(Math.floor(x), Math.floor(z));
        const reg = regionOf(tile.water && tile.salt ? 'ocean' : tile.biome);
        scaleEnemyToLevel(e, pickLv(kind, reg, i));
        placed = true;
        spawned++;
        break;
      }
      if (!placed) {
        // Fallback: spawn at the raid rally ring outside camp so the full wave always appears
        const a = (i / Math.max(1, count)) * Math.PI * 2;
        const x = tx + Math.cos(a) * 6;
        const z = tz + Math.sin(a) * 6;
        const e = g.spawnEnemy(x, z, kind);
        if (!e) continue;
        e.raid = true;
        if (storyRaidId) e.storyRaidId = storyRaidId;
        const tile = g.gen.tile(Math.floor(x), Math.floor(z));
        const reg = regionOf(tile.water && tile.salt ? 'ocean' : tile.biome);
        scaleEnemyToLevel(e, pickLv(kind, reg, i));
        spawned++;
      }
    }
    return spawned;
  }

  /**
   * Updates an active raid wave, checking for victory (all raiders defeated) or
   * defeat (timer expired with raiders still alive, causing a raid break).
   *
   * @param {number} dt - Elapsed seconds.
   */
  tickActiveRaid(dt) {
    const g = this.game, cur = this.current;
    if (!cur) return;
    if (this.respawn > 0) {
      this.spawnWave(cur.x, cur.z, this.respawn, cur.kinds ?? ['gloomling'], cur.minLv, cur.maxLv, cur.storyRaidId ?? null);
      this.respawn = 0;
    }

    const living = g.enemies.filter((e) => e.raid && e.hp > 0);
    if (living.length === 0) {
      const coins = 10 + cur.total * 3;
      const xp = 25 + cur.total * 10;
      const storyRaidId = cur.storyRaidId ?? null;
      g.give('coin', coins);
      g.gainXp(xp);
      g.toast(`Raid at ${cur.targetName} repelled! Earned ${coins} coins and ${xp} XP.`);
      g.emit('raid', { state: 'defended', raid: cur, coins, xp, breaks: this.breaks, max: MAX_RAID_BREAKS });
      this.current = null;
      if (storyRaidId) g.story?.onStoryRaidDefended?.(storyRaidId);
      return;
    }

    cur.timer -= dt;
    if (cur.timer <= 0) this.breach('raid_breach');
  }

  /**
   * The raiders of the current wave got through: they leave, and the wave is over. A wave is not one
   * of the great creature raids, so it does not count toward the world's end.
   *
   * @param {string} reason - `'raid_breach'` (timer ran out) or `'raid_unattended'` (slept through).
   */
  breach(reason) {
    const g = this.game, cur = this.current;
    if (!cur) return;
    for (const e of g.enemies.filter((x) => x.raid)) g.removeEnemy(e);
    this.current = null;
    if (cur.storyRaidId) {
      g.toast(`The raiders broke through at ${cur.targetName}. Speak to Hesper or use her house ward totem to rally the raid again.`);
    } else {
      g.toast(`The raiders broke through at ${cur.targetName}.`);
    }
    g.emit('raid', { state: 'breached', raid: cur, reason, breaks: this.breaks, max: MAX_RAID_BREAKS });
  }

  /**
   * Records one or more unprevented raid breaks. When `breaks` reaches `MAX_RAID_BREAKS` (20),
   * triggers the world-crumble apocalypse.
   *
   * @param {number} [count=1] - Number of raid breaks to record.
   * @param {string} [reason='raid'] - Source of the break (e.g. `'raid_breach'`, `'disaster'`).
   * @returns {boolean} `true` if this call triggered the world crumble.
   */
  recordBreak(count = 1, reason = 'raid') {
    if (count <= 0 || this.gameOver) return false;
    const g = this.game;
    this.breaks += count;
    g.emit('raid', { state: 'break', breaks: this.breaks, max: MAX_RAID_BREAKS, reason });

    if (this.breaks >= MAX_RAID_BREAKS && !this.crumbled) {
      this.triggerCrumble();
      return true;
    }

    if (!this.crumbled) {
      const left = this.breaksLeft();
      g.herald(`Raid break! (${this.breaks}/${MAX_RAID_BREAKS}) ${left} more before the world crumbles!`);
    }
    return false;
  }

  /**
   * Triggers the world-crumble apocalypse after 20 unprevented raid breaks:
   * marks the world as crumbled, sets the 3-day Game Over deadline, unleashes all
   * existing and nearby great creatures, and notifies the player and UI.
   */
  triggerCrumble() {
    if (this.crumbled && this.crumbleDay !== null) return;
    const g = this.game;
    this.crumbled = true;
    this.crumbleDay = g.day;
    this.gameOverDay = g.day + CRUMBLE_DAYS;
    this.coming = null;
    this.current = null;

    // Unleash any currently spawned territory creatures
    for (const e of g.enemies) {
      if (e.home || e.raid) e.unleashed = true;
    }
    this.unleashNearby();

    g.herald(`THE WORLD IS CRUMBLING! You failed to prevent ${MAX_RAID_BREAKS} raid breaks! All creatures have broken loose — ${CRUMBLE_DAYS} days remain before the end!`);
    g.emit('worldcrumble', { day: g.day, gameOverDay: this.gameOverDay, daysLeft: CRUMBLE_DAYS, breaks: this.breaks });
  }

  /**
   * Wakes and unleashes nearby great creatures from their territories without
   * territory-radius restrictions while the world is crumbling.
   */
  unleashNearby() {
    const g = this.game, p = g.player;
    if (g.rules.enemies <= 0) return;

    const activeGreat = g.enemies.filter((e) => e.unleashed && e.home).length;
    if (activeGreat >= UNLEASHED_MAX) return;

    const near = g.territories.near(p.x, p.z, UNLEASHED_RADIUS)
      .filter((t) => !t.sea && g.territories.alive(t) && !g.territories.out(t));

    let spawned = activeGreat;
    for (const t of near) {
      if (spawned >= UNLEASHED_MAX) break;
      const spot = roomNear(g, p.x + 14, p.z + 14, t.kind, 6) ?? roomNear(g, t.x, t.z, t.kind, 4);
      if (!spot) continue;
      const e = g.spawnEnemy(spot[0], spot[1], t.kind);
      e.home = t.key;
      e.unleashed = true;
      if (g.territories.wounds[t.key]) e.hp = Math.min(e.hp, g.territories.wounds[t.key]);
      spawned++;
    }
  }

  /**
   * Runs per-frame crumble logic: spawns unleashed creatures even during daylight
   * and emits periodic earth tremors.
   *
   * @param {number} dt - Elapsed seconds.
   */
  tickCrumble(dt) {
    const g = this.game;
    if (g.day >= this.gameOverDay) {
      this.triggerGameOver();
      return;
    }

    this.unleashTimer -= dt;
    if (this.unleashTimer <= 0) {
      this.unleashTimer = UNLEASH_INTERVAL;
      this.unleashNearby();
      if (g.rules.enemies > 0 && g.enemies.length < Math.round(12 * g.rules.enemies)) {
        const a = Math.random() * Math.PI * 2, r = 12 + Math.random() * 8;
        const x = g.player.x + Math.cos(a) * r, z = g.player.z + Math.sin(a) * r;
        if (g.enemyCanStand(x, z)) {
          const kinds = ['gloomling', 'brute', 'spitter'];
          const kind = kinds[Math.floor(Math.random() * kinds.length)];
          const e = g.spawnEnemy(x, z, kind);
          const tile = g.gen.tile(Math.floor(x), Math.floor(z));
          scaleEnemyToLevel(e, wildSpawnLevel(g.gen.regionAt(x, z), kind, g.progress?.level ?? 1));
          e.unleashed = true;
        }
      }
    }

    this.tremorTimer -= dt;
    if (this.tremorTimer <= 0) {
      this.tremorTimer = TREMOR_INTERVAL;
      g.emit('tremor', { intensity: this.crumbleIntensity(), daysLeft: this.daysLeft() });
    }
  }

  /**
   * Transitions the game into the permanent Game Over state once the 3-day
   * crumble countdown expires.
   */
  triggerGameOver() {
    if (this.gameOver) return;
    const g = this.game;
    this.gameOver = true;
    g.gameOver = true;
    g.herald('The world has crumbled to ash. Game Over.');
    g.emit('gameover', {
      reason: 'world_crumbled',
      breaks: this.breaks,
      day: g.day,
      crumbleDay: this.crumbleDay,
    });
  }

  /**
   * Handles day transitions: resolves any active raid if the player slept/fainted,
   * advances the 3-day crumble countdown, and triggers Game Over when 3 days elapse.
   *
   * @param {string} [reason='natural'] - Day transition reason (`'natural'`, `'sleep'`, `'faint'`).
   */
  newDay(reason = 'natural') {
    const g = this.game;
    if (this.gameOver) return;

    // If a raid was active when the player slept or fainted, the raiders break through unopposed.
    if (this.current && reason !== 'natural') this.breach('raid_unattended');

    if (this.crumbled) {
      const left = this.daysLeft();
      if (left <= 0) {
        this.triggerGameOver();
        return;
      }
      g.herald(`The world is crumbling! ${left} day${left === 1 ? '' : 's'} remain before the end!`);
      g.emit('worldcrumble', { day: g.day, gameOverDay: this.gameOverDay, daysLeft: left, breaks: this.breaks });
      return;
    }

    if (this.coming && !this.current && this.coming.day === g.day) {
      g.herald(`Creatures will raid ${this.coming.targetName} tonight!`);
    }
  }

  /**
   * Returns a HUD status line `{ who, what, state }` for the quest/threat tracker,
   * or `null` when there is nothing to show.
   *
   * @returns {{ who: string, what: string, state: string } | null} HUD row descriptor.
   */
  hudLine() {
    const g = this.game;
    if (this.gameOver) {
      return { who: 'WORLD ENDED', what: `The world crumbled after ${MAX_RAID_BREAKS} raid breaks.`, state: 'GAME OVER' };
    }
    if (this.crumbled) {
      const left = this.daysLeft();
      return {
        who: 'WORLD CRUMBLING',
        what: 'All creatures have broken loose! The end is near.',
        state: `${left}d left`,
      };
    }
    if (this.current) {
      const alive = this.respawn || g.enemies.filter((e) => e.raid && e.hp > 0).length;
      return {
        who: 'Creature Raid',
        what: `Repel raiders at ${this.current.targetName} (${alive} left)`,
        state: `${Math.max(1, Math.ceil(this.current.timer))}s`,
      };
    }
    if (this.coming) {
      const days = this.coming.day - g.day;
      return {
        who: 'Raid Warning',
        what: `Creatures gathering near ${this.coming.targetName}`,
        state: days <= 0 ? 'tonight' : `in ${days}d`,
      };
    }
    if (this.breaks > 0) {
      return {
        who: 'Raid Threat',
        what: `Stop the great creatures' raids: ${MAX_RAID_BREAKS} unprevented end the world`,
        state: `${this.breaks}/${MAX_RAID_BREAKS}`,
      };
    }
    return null;
  }
}
