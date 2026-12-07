/**
 * Realm-wide law, wanted heat, 8-tier Bounty escalation (Levels 1–5 + 3 Extreme Decree Tiers 6–8),
 * Trade Embargo, Guild Lockdown, and Exile Pardon Ransom resolution.
 *
 * How: Preserves per-settlement wanted stars (`1..5` via `MAX_HEAT`) in `this.wanted` while tracking
 * Mercenary Wanted Bar tiles (`TILES_PER_HELMET = 4`, up to `MAX_BOUNTY_TILES = 32` for 8 Red Helmets):
 * - Filling 4 wanted tiles lights up 1 full Red Helmet (`bountyLevel = floor(bountyTiles / 4)`).
 * - Helmet 1: 1 hunter · Helmet 2: 2 hunters · Helmet 3: 3 hunters pursuing from across the globe.
 * - Helmet 4: 6 hunters · Helmet 5: 12 hunters · Helmet 6 (Blood Oath): 24 hunters, +25% DMG,
 *   +12% SPD, 2.0× ransom, Trade Embargo, Velaris-only payoff.
 * - Helmet 7 (Crimson Purge): 50 elite hunters, +45% DMG, +20% SPD, -25% skill CD, 3.0× ransom,
 *   Trade Embargo, Guild Lockdown, zero passive decay.
 * - Helmet 8 (Apex Anathema): ALL living/undefeated Mercenaries & Guild Enforcers across the globe
 *   hunt you regardless of level gap (+70% DMG, +28% SPD, -35% CD, 5.0× ransom).
 * Why: Escalating via 4-tile wanted progress per helmet creates natural tension before full
 * mercenary manhunts trigger, culminating in a realm-wide Apex Anathema pursuit at 8 helmets.
 * Benefits:
 * - Preserves 100% of existing castle garrison escalation, `MAX_HEAT = 5`, and `garrison.test.js`.
 * - Single source of truth (`TILES_PER_HELMET`, `BOUNTY_TIERS`) shared across `Mercenaries`,
 *   `Villagers`, `Guild`, HUD, and the Velaris Pardon dialog.
 *
 * @module game/law
 */
import { RANKS } from './garrison.js';
import { inExileSanctuary } from '../../world/settlements/exile-city.js';

export const MAX_HEAT = 5; // per-settlement wanted star cap
export const MAX_BOUNTY = 8; // 5 standard crimson helmets + 3 extreme decree tiers (6, 7, 8)
export const TILES_PER_HELMET = 4; // 4 wanted tiles must fill before making 1 full red helmet
export const MAX_BOUNTY_TILES = MAX_BOUNTY * TILES_PER_HELMET; // 32 tiles max (8 red helmets)
export const EXTREME_AT = 6; // bounty level where Extreme Penalties & severe ransom surcharges begin
export const CALM_PER_STAR = 45; // seconds out of sight of soldiers & hunters to lose one star/tile
export const FINE_PER_STAR = 40; // base coins per wanted star / infamy point
export const SEEN = 24; // tiles: a soldier or hunting mercenary this close keeps you wanted
export const TOWERS_AT = 3; // stars at which a castle's tower weapons turn on you too
const WARN_EVERY = 20; // seconds between warnings for blows that have not brought anything down yet

/**
 * Escalation table for Bounty Levels `0..8`, defining hunter multipliers, ransom surcharges,
 * and extreme penalties (Trade Embargo, Guild Board Lockdown, Zero Decay, and Velaris-only pardon).
 */
export const BOUNTY_TIERS = Object.freeze({
  0: { level: 0, label: 'Clean Slate', extreme: false, dmgMul: 1, speedMul: 1, cdMul: 1, ransomMul: 1, embargo: false, guildLock: false, noDecay: false, remotePay: false, retrackDelay: 8 },
  1: { level: 1, label: 'Petty Outlaw', extreme: false, dmgMul: 1, speedMul: 1, cdMul: 1, ransomMul: 1, embargo: false, guildLock: false, noDecay: false, remotePay: false, retrackDelay: 8 },
  2: { level: 2, label: 'Marked Fugitive', extreme: false, dmgMul: 1, speedMul: 1, cdMul: 1, ransomMul: 1, embargo: false, guildLock: false, noDecay: false, remotePay: false, retrackDelay: 8 },
  3: { level: 3, label: 'Notorious Raider', extreme: false, dmgMul: 1, speedMul: 1, cdMul: 1, ransomMul: 1, embargo: false, guildLock: false, noDecay: false, remotePay: false, retrackDelay: 8 },
  4: { level: 4, label: 'High Bounty', extreme: false, dmgMul: 1, speedMul: 1, cdMul: 1, ransomMul: 1, embargo: false, guildLock: false, noDecay: false, remotePay: false, retrackDelay: 8 },
  5: { level: 5, label: 'Realm Most Wanted', extreme: false, dmgMul: 1, speedMul: 1, cdMul: 1, ransomMul: 1, embargo: false, guildLock: false, noDecay: false, remotePay: false, retrackDelay: 8 },
  6: {
    level: 6, label: 'BLOOD OATH', extreme: true,
    dmgMul: 1.25, speedMul: 1.12, cdMul: 0.9, ransomMul: 2.0,
    embargo: true, guildLock: false, noDecay: false, remotePay: false, retrackDelay: 6,
    penaltyText: '24 hunters (+25% DMG, +12% SPD) · Trade Embargo · 2× Ransom · Must travel to City of Velaris',
  },
  7: {
    level: 7, label: 'CRIMSON PURGE', extreme: true,
    dmgMul: 1.45, speedMul: 1.2, cdMul: 0.75, ransomMul: 3.0,
    embargo: true, guildLock: true, noDecay: true, remotePay: false, retrackDelay: 5,
    penaltyText: '50 elite hunters (+45% DMG, +20% SPD, -25% CD) · Trade & Guild Lockdown · No Heat Decay · 3× Ransom at Velaris',
  },
  8: {
    level: 8, label: 'APEX ANATHEMA', extreme: true,
    dmgMul: 1.7, speedMul: 1.28, cdMul: 0.65, ransomMul: 5.0,
    embargo: true, guildLock: true, noDecay: true, remotePay: false, retrackDelay: 4,
    penaltyText: 'ALL Mercenaries across the globe hunt regardless of level (+70% DMG, +28% SPD, -35% CD) · Total Realm Lockout · 5× Ransom at Velaris',
  },
});

export class Law {
  /**
   * Initializes the Law manager, restoring any saved wanted entries and realm infamy.
   *
   * How: Supports both legacy array saves (`Array.isArray(saved)`) and extended `{ wanted, infamy }`
   * payloads so older saves upgrade seamlessly with zero migration breakage.
   * Why: Keeps `save.law` backward compatible while persisting Extreme Bounty `infamy` across reloads.
   * Benefits:
   * - Smooth upgrade path for existing saves and unit tests.
   *
   * @param {Object} game - Live `Game` instance.
   * @param {Array<Object>|{ wanted?: Array<Object>, infamy?: number }} [saved] - Serialized law data.
   */
  constructor(game, saved) {
    this.game = game;
    this.wanted = new Map();
    const list = Array.isArray(saved) ? saved : Array.isArray(saved?.wanted) ? saved.wanted : [];
    for (const w of list) {
      if (typeof w?.key !== 'string' || typeof w.name !== 'string' || !Number.isInteger(w.heat) || w.heat <= 0) continue;
      this.wanted.set(w.key, {
        key: w.key,
        name: w.name,
        kind: typeof w.kind === 'string' ? w.kind : 'castle',
        x: Number.isFinite(w.x) ? w.x : 0,
        z: Number.isFinite(w.z) ? w.z : 0,
        heat: Math.min(MAX_HEAT, w.heat),
        calm: Number.isFinite(w.calm) ? w.calm : 0,
        crime: typeof w.crime === 'string' ? w.crime : 'damage',
      });
    }
    this.infamy = Math.max(0, Math.min(MAX_BOUNTY_TILES, Math.floor(saved?.infamy ?? 0)));
    let legacyHeat = this.infamy;
    for (const w of this.wanted.values()) legacyHeat += w.heat;
    this.bountyTiles = Number.isFinite(saved?.bountyTiles)
      ? Math.max(0, Math.min(MAX_BOUNTY_TILES, Math.floor(saved.bountyTiles)))
      : Math.min(MAX_BOUNTY_TILES, legacyHeat * TILES_PER_HELMET);
    this.warned = 0;
  }

  /**
   * Serializes wanted entries, realm infamy, and mercenary wanted tiles for game saves.
   *
   * How: Returns a plain array when `this.infamy === 0 && this.bountyTiles === 0` (preserving legacy
   * format) or `{ wanted, infamy, bountyTiles }` whenever bounty progress is active.
   * Why: Preserves compatibility with any code inspecting `save.law` as an array while persisting
   * 4-tile helmet progress and Extreme Bounty Levels 6–8 accurately.
   * Benefits:
   * - Compact save payloads with full 4-tile Wanted Bar & Extreme Bounty persistence.
   *
   * @returns {Array<Object>|{ wanted: Array<Object>, infamy: number, bountyTiles: number }}
   */
  toJSON() {
    const wanted = [...this.wanted.values()].map(({ key, name, kind, x, z, heat, calm, crime }) => ({ key, name, kind, x, z, heat, calm, crime }));
    return (this.infamy > 0 || this.bountyTiles > 0)
      ? { wanted, infamy: this.infamy, bountyTiles: this.bountyTiles }
      : wanted;
  }

  /** @returns {Array<Object>} Active wanted settlement entries. */
  get list() { return [...this.wanted.values()]; }

  /**
   * Computes the player's global Red Helmet Bounty Level (`0..8`), requiring `TILES_PER_HELMET`
   * (`4`) wanted bar tiles to fill before creating 1 full Red Helmet.
   *
   * How: Divides `this.bountyTiles` (`0..32`) by `TILES_PER_HELMET` (`4`) using `Math.floor`,
   * clamping cleanly to `[0, MAX_BOUNTY]`.
   * Why: Enforces the 4-tiles-per-helmet rule so crimes progressively fill the Wanted Bar before
   * igniting full Red Helmets and escalating mercenary manhunts (`3 -> 6 -> 12 -> ALL`).
   * Benefits:
   * - Single authoritative Red Helmet level driving hunter counts, HUD helmets, and extreme decrees.
   *
   * @returns {number} Integer Red Helmet level between `0` and `MAX_BOUNTY`.
   */
  get bountyLevel() {
    return Math.min(MAX_BOUNTY, Math.floor(this.bountyTiles / TILES_PER_HELMET));
  }

  /**
   * Returns current 4-tile progress toward the next Red Helmet.
   *
   * @returns {{ filled: number, total: number, tiles: number, maxTiles: number }} Tile progress descriptor.
   */
  get bountyTileProgress() {
    const level = this.bountyLevel;
    const filled = level >= MAX_BOUNTY ? TILES_PER_HELMET : (this.bountyTiles % TILES_PER_HELMET);
    return {
      filled,
      total: TILES_PER_HELMET,
      tiles: this.bountyTiles,
      maxTiles: MAX_BOUNTY_TILES,
    };
  }

  /** @returns {Object} Active penalty & multiplier descriptor from `BOUNTY_TIERS`. */
  get tierMeta() { return BOUNTY_TIERS[this.bountyLevel] ?? BOUNTY_TIERS[0]; }

  /** @returns {boolean} True when under an Extreme Bounty Decree (Level 6, 7, or 8). */
  get isExtreme() { return this.bountyLevel >= EXTREME_AT; }

  /** @returns {boolean} True when merchants refuse trade due to Blood Oath (Level 6+). */
  get embargoed() { return !!this.tierMeta.embargo; }

  /** @returns {boolean} True when Adventurers' Guild boards freeze contracts (Level 7+). */
  get guildLocked() { return !!this.tierMeta.guildLock; }

  /** @returns {boolean} True when passive heat decay is disabled (Level 7+). */
  get decayLocked() { return !!this.tierMeta.noDecay; }

  /** @returns {boolean} True when remote payoff is permitted (always false: player must travel to Velaris). */
  get canPayRemotely() { return false; }

  /**
   * Checks whether the player currently wears a full armor set granting eternal Bounty Immunity
   * (the 6-piece **Sovereign's Absolution** regalia from Velaris's Mythical Questline).
   *
   * How: Reads `this.game.setPassive?.bountyImmune` computed dynamically from `game.armor.slots`.
   * Why: Ensures bounty immunity is strictly tied to wearing the complete mythical armor set and
   * updates immediately whenever pieces are equipped or removed.
   * Benefits:
   * - Single authoritative check across `offend()`, `warn()`, `hostile()`, `tick()`, and Bounty UI.
   *
   * @returns {boolean} True when the player cannot receive any bounty.
   */
  get isImmune() { return !!this.game?.setPassive?.bountyImmune; }

  /**
   * Immediately wipes all active wanted entries, realm infamy, and pursuing bounty hunters when
   * **Sovereign's Absolution** bounty immunity is active.
   *
   * How: Clears `this.wanted`, resets `this.infamy = 0`, calls off `game.mercenaries`, emits
   * `'wanted'` updates for every cleared settlement, and announces the absolution seal.
   * Why: Equipping the full 6-piece Sovereign's Absolution set should instantly dissolve even a
   * Level 8 Apex Anathema bounty without requiring another Velaris ransom payment.
   * Benefits:
   * - Seamless, atomic bounty clearance triggered from both `clickArmor` and `Law.tick`.
   *
   * @param {string} [why='absolution_armor'] - Reason code emitted on `'wanted'` events.
   * @returns {boolean} True when an active bounty was dissolved.
   */
  absolveAll(why = 'absolution_armor') {
    if (!this.isImmune) return false;
    if (this.wanted.size === 0 && this.infamy === 0 && this.bountyTiles === 0) return false;
    const g = this.game;
    const cleared = [...this.wanted.values()];
    this.wanted.clear();
    this.infamy = 0;
    this.bountyTiles = 0;
    g.mercenaries?.callOff(why);
    for (const w of cleared) {
      g.emit('wanted', { key: w.key, name: w.name, kind: w.kind, heat: 0, bounty: 0, tiles: 0, why });
    }
    g.toast('Sovereign\'s Absolution Seal shines — all bounties and hunter writs upon your head are permanently dissolved!');
    return true;
  }

  /**
   * Checks whether the player is currently physically inside the Great Exile Pardon City of Velaris.
   *
   * How: Evaluates `inExileSanctuary(this.game.gen?.exileCity, player.x, player.z)`.
   * Why: Full realm-wide bounty payoff & Exile Ransom payment are only valid once the player travels
   * to the actual neutral fantasy castle-city of Velaris.
   * Benefits:
   * - Single source of truth shared between `payBounty()`, `payExileRansom()`, and the UI.
   *
   * @returns {boolean} True when the player is inside Velaris's Neutral Sanctuary perimeter.
   */
  get inVelarisSanctuary() {
    const p = this.game.player;
    return inExileSanctuary(this.game.gen?.exileCity, p.x, p.z);
  }

  /**
   * Computes base coin fine across all wanted settlements plus infamy.
   *
   * @returns {number} Base fine before extreme ransom multipliers.
   */
  get totalFine() {
    let sum = this.infamy * FINE_PER_STAR;
    for (const w of this.wanted.values()) sum += this.fine(w.key);
    return sum;
  }

  /**
   * Computes the Exile Ransom required at the Great Exile Pardon City of Velaris to auto-clear
   * EVERY bounty level (`1..8`), all wanted settlements, and all extreme decrees.
   *
   * How: For standard bounties (`1..5`), grants a 15% Sanctuary discount (`0.85×`) as a reward for
   * visiting Velaris in person; for Extreme Bounty Levels `6`, `7`, and `8`, applies the severe
   * `2.0×`, `3.0×`, and `5.0×` ransom surcharge defined in `BOUNTY_TIERS`.
   * Why: Makes Extreme Bounty Levels financially punishing while keeping Velaris valuable even at
   * lower bounty tiers.
   * Benefits:
   * - Single authoritative ransom price displayed at High Arbiter Morvain and in the Bounty Roster.
   *
   * @returns {number} Ransom cost in coins (`0` when no bounty is active).
   */
  get exileRansom() {
    const base = this.totalFine;
    if (base <= 0) return 0;
    const mul = this.isExtreme ? this.tierMeta.ransomMul : 0.85;
    return Math.max(10, Math.round(base * mul));
  }

  /** @param {string|null|undefined} key @returns {number} Wanted heat (`0..5`) for `key`. */
  heat(key) { return (key && this.wanted.get(key)?.heat) || 0; }

  /** @param {string} key @returns {number} Local settlement fine in coins. */
  fine(key) { return FINE_PER_STAR * this.heat(key); }

  /**
   * Determines whether a villager, village militia, or castle garrison member is hostile.
   *
   * @param {Object|null} v - Villager or guard entity.
   * @returns {boolean} True when `v` should attack the player.
   */
  hostile(v) {
    if (v?.calm) return false;
    if (this.isImmune) return false;
    if (v?.angry > 0) return true;
    if (v?.castle) {
      const h = this.heat(v.castle);
      return h > 0 && (!!v.archer || h >= (RANKS[v.rank]?.joins ?? Infinity));
    }
    if (v?.guard && v?.place) return this.heat(v.place) > 0;
    return false;
  }

  /**
   * Registers a crime committed against a castle, village, or port, escalating wanted stars and
   * realm-wide Extreme Bounty Levels (`6`, `7`, `8`).
   *
   * How: Increments settlement heat up to `MAX_HEAT` (`5`). If the settlement was ALREADY at
   * `MAX_HEAT` (`5`), additional crimes spill into `this.infamy` so persistent outlaws escalate
   * into Level 6 (Blood Oath), Level 7 (Crimson Purge), and Level 8 (Apex Anathema). Also triggers
   * `game.mercenaries.onCrime(...)` and emits `'wanted'`.
   * Why: Allows reaching Extreme Levels 6–8 either by terrorizing multiple towns OR by continuing
   * a rampage at an already 5-star city/village, while keeping single-call `offend(st, MAX_HEAT+2)`
   * strictly backwards compatible with `garrison.test.js`.
   * Benefits:
   * - Clean progression all the way to Level 8 without breaking existing castle tests.
   *
   * @param {Object} st - Settlement descriptor `{ key, name, kind, x, z }`.
   * @param {number} [stars=1] - Wanted stars to add.
   * @param {string} [why='damage'] - Crime reason.
   * @returns {number} Updated settlement wanted heat (`1..5`).
   */
  offend(st, stars = 1, why = 'damage') {
    if (!st?.key) return 0;
    if (this.isImmune) {
      this.absolveAll('absolution_armor');
      if (this.warned <= 0) {
        this.warned = WARN_EVERY;
        this.game.toast('Sovereign\'s Absolution shields you — no bounty can be placed upon your name!');
      }
      return 0;
    }
    const g = this.game;
    const was = this.wanted.get(st.key);
    const prevBounty = this.bountyLevel;
    const prevHeat = was?.heat ?? 0;
    const heat = Math.min(MAX_HEAT, prevHeat + stars);
    // Repeat crimes against an already 5-star settlement spill over into realm-wide Infamy
    if (prevHeat >= MAX_HEAT && stars > 0) {
      this.infamy = Math.min(MAX_BOUNTY_TILES - MAX_HEAT, this.infamy + stars);
    }
    const tileGain = Math.max(0, Math.round(stars));
    this.bountyTiles = Math.min(MAX_BOUNTY_TILES, this.bountyTiles + tileGain);
    const kind = st.kind ?? was?.kind ?? 'castle';
    const x = Number.isFinite(st.x) ? st.x : (was?.x ?? g.player.x);
    const z = Number.isFinite(st.z) ? st.z : (was?.z ?? g.player.z);
    const entry = { key: st.key, name: st.name ?? was?.name ?? 'Settlement', kind, x, z, heat, calm: 0, crime: why };
    this.wanted.set(st.key, entry);
    const defenders = kind === 'castle' ? 'Its soldiers' : kind === 'village' ? 'The village watch' : 'The harbour watch';
    if (!was) g.toast(`You are wanted by ${entry.name}! ${defenders} will pursue (${this.bountyTileProgress.filled}/${TILES_PER_HELMET} tiles toward Helmet ${Math.min(MAX_BOUNTY, this.bountyLevel + 1)})`);
    else if (heat > prevHeat) g.toast(`${entry.name} wants you more: ${'★'.repeat(heat)}`);
    const bounty = this.bountyLevel;
    if (bounty >= EXTREME_AT && bounty > prevBounty) {
      const meta = this.tierMeta;
      g.toast(`EXTREME BOUNTY LV ${bounty} — ${meta.label}! ${meta.penaltyText}`);
    }
    g.mercenaries?.onCrime(entry, stars, why, bounty > prevBounty);
    g.emit('wanted', { key: st.key, name: entry.name, kind, heat, bounty, tiles: this.bountyTiles, why });
    return heat;
  }

  /**
   * Adds raw tiles directly to the Mercenary Wanted Bar (`0..32`, 4 tiles per full Red Helmet),
   * optionally tying the offense to a settlement.
   *
   * How: Increments `this.bountyTiles`, invokes `mercenaries.onCrime(...)`, and emits `'wanted'`.
   * Why: Supports crimes or showcase presets that grant multiple wanted bar tiles toward Red Helmets.
   * Benefits:
   * - Clean atomic escalation across Red Helmet thresholds (`3 -> 6 -> 12 -> ALL`).
   *
   * @param {number} [tiles=1] - Wanted bar tiles to add.
   * @param {Object|null} [st=null] - Optional settlement descriptor.
   * @param {string} [why='damage'] - Crime reason.
   * @returns {number} Updated `bountyLevel` (`0..8`).
   */
  addBountyTiles(tiles = 1, st = null, why = 'damage') {
    if (this.isImmune) {
      this.absolveAll('absolution_armor');
      return 0;
    }
    const g = this.game;
    const prevBounty = this.bountyLevel;
    const add = Math.max(0, Math.round(tiles));
    this.bountyTiles = Math.min(MAX_BOUNTY_TILES, this.bountyTiles + add);
    let entry = st?.key ? this.wanted.get(st.key) : null;
    if (st?.key) {
      const prevHeat = entry?.heat ?? 0;
      const heat = Math.min(MAX_HEAT, prevHeat + Math.max(1, Math.round(add / TILES_PER_HELMET)));
      if (prevHeat >= MAX_HEAT) this.infamy = Math.min(MAX_BOUNTY_TILES - MAX_HEAT, this.infamy + add);
      entry = {
        key: st.key,
        name: st.name ?? entry?.name ?? 'Settlement',
        kind: st.kind ?? entry?.kind ?? 'castle',
        x: Number.isFinite(st.x) ? st.x : (entry?.x ?? g.player.x),
        z: Number.isFinite(st.z) ? st.z : (entry?.z ?? g.player.z),
        heat,
        calm: 0,
        crime: why,
      };
      this.wanted.set(st.key, entry);
    }
    const bounty = this.bountyLevel;
    const crimeEntry = entry ?? { key: 'realm', name: 'the Realm', kind: 'castle', x: g.player.x, z: g.player.z, heat: 1 };
    g.mercenaries?.onCrime(crimeEntry, add, why, bounty > prevBounty);
    g.emit('wanted', { key: crimeEntry.key, name: crimeEntry.name, kind: crimeEntry.kind, heat: entry?.heat ?? 0, bounty, tiles: this.bountyTiles, why });
    return bounty;
  }

  /**
   * Issues a throttled warning when damaging a settlement structure without breaking it yet.
   *
   * @param {Object} st - Settlement descriptor `{ key, name, kind }`.
   */
  warn(st) {
    if (this.isImmune) return;
    if (!st?.key || this.heat(st.key) || this.warned > 0) return;
    this.warned = WARN_EVERY;
    if (st.kind === 'castle') {
      this.game.toast(`The soldiers of ${st.name} are watching. Break any of the castle and you will be wanted`);
    } else if (st.kind === 'port') {
      this.game.toast(`The harbourmaster of ${st.name} is watching. Wreck the port and a bounty will be placed on you`);
    } else {
      this.game.toast(`The watch of ${st.name} is watching. Break any of the village and a bounty will be placed on you`);
    }
  }

  /**
   * Clears a single settlement's wanted status and updates active bounty hunters.
   *
   * @param {string} key - Settlement key to pardon.
   * @param {string} [why='pardon'] - Pardon reason.
   * @returns {boolean} True when the settlement was previously wanted.
   */
  pardon(key, why = 'pardon') {
    const w = this.wanted.get(key);
    if (!w) return false;
    this.wanted.delete(key);
    this.bountyTiles = Math.max(0, this.bountyTiles - w.heat);
    if (this.wanted.size === 0) {
      this.infamy = 0;
      this.bountyTiles = 0;
    }
    if (this.bountyLevel === 0) this.game.mercenaries?.callOff(why);
    else this.game.mercenaries?.syncHunt();
    this.game.emit('wanted', { key, name: w.name, kind: w.kind, heat: 0, bounty: this.bountyLevel, tiles: this.bountyTiles, why });
    return true;
  }

  /**
   * Clears the player's realm-wide bounty ONLY when the player has physically travelled to the
   * **Great Exile Pardon City of Velaris** (no remote HUD payoff!).
   *
   * How: Verifies `this.inVelarisSanctuary`. Outside Velaris, displays a directive toast with the
   * required Exile Ransom and rejects the payment; inside Velaris, delegates to `payExileRansom()`
   * so all Bounty Levels (`1..8`), wanted entries, and extreme decrees are auto-cleared cleanly.
   * Why: Makes travelling to the actual fantasy castle-city of Velaris a core survival-escape
   * journey instead of an instant menu button click from anywhere on the map.
   * Benefits:
   * - Unified physical-sanctuary payoff flow across all Bounty Levels 1–8.
   * - Preserves backward-compatible `law.payBounty()` entry point for callers and tests.
   *
   * @returns {boolean} True when paid inside Velaris and all bounties cleared.
   */
  payBounty() {
    const g = this.game;
    if (this.totalFine <= 0) return false;
    if (!this.inVelarisSanctuary) {
      g.toast(`You cannot pay off your bounty remotely! Travel to the Great Exile Pardon City of Velaris (cyan pin on Map & Compass) to pay the ${this.exileRansom}-coin ransom`);
      return false;
    }
    return this.payExileRansom();
  }

  /**
   * Pays the Exile Ransom physically inside the **Great Exile Pardon City of Velaris** to
   * **auto-clear EVERY bounty level (1 through 8)**, wipe all wanted settlements and infamy, lift
   * Trade Embargo & Guild Lockdown, and dismiss all active Mercenaries & Guild Enforcers.
   *
   * How: Requires `this.inVelarisSanctuary`, verifies coins >= `this.exileRansom`, deducts them,
   * clears `this.wanted` and `this.infamy`, calls off all hunters with `'exile_ransom'`, emits
   * `'inv'`, `'wanted'`, and `'pardon_city'`, and announces the sealed pardon decree.
   * Why: Enforces physical arrival at Velaris's Neutral Sanctuary while rewarding the escape with
   * an atomic, realm-wide pardon even at Level 8 Apex Anathema.
   * Benefits:
   * - Auto-clears standard (15% Sanctuary discount) AND extreme (Levels 6–8) bounties in one step.
   *
   * @returns {boolean} True when the Exile Ransom was paid inside Velaris and all bounties cleared.
   */
  payExileRansom() {
    const g = this.game;
    const ransom = this.exileRansom;
    if (ransom <= 0) {
      g.toast('Your name is clean — no Exile Ransom is owed at the City of Velaris');
      return false;
    }
    if (!this.inVelarisSanctuary) {
      g.toast(`You must physically enter the Great Exile Pardon City of Velaris to pay the ${ransom}-coin Exile Ransom`);
      return false;
    }
    if (!g.inv.has('coin', ransom)) {
      g.toast(`The Exile Ransom at Velaris is ${ransom} coins, and you only carry ${g.inv.count('coin')}`);
      return false;
    }
    const prevLevel = this.bountyLevel;
    g.inv.remove('coin', ransom);
    const cleared = [...this.wanted.values()];
    this.wanted.clear();
    this.infamy = 0;
    this.bountyTiles = 0;
    g.mercenaries?.callOff('exile_ransom');
    g.emit('inv');
    for (const w of cleared) {
      g.emit('wanted', { key: w.key, name: w.name, kind: w.kind, heat: 0, bounty: 0, tiles: 0, why: 'exile_ransom' });
    }
    g.emit('pardon_city', { ransom, prevLevel, place: 'Great Exile Pardon City of Velaris' });
    g.questlines?.note('velaris:ransom', 1);
    g.toast(`Exile Ransom paid (${ransom} coins)! High Arbiter Morvain seals your pardon — all Bounty Level ${prevLevel} decrees are wiped clean`);
    return true;
  }

  /**
   * Pays the local fine to a guard or garrison soldier (`F` interaction) for their settlement.
   *
   * @param {Object} v - Guard or garrison villager entity.
   * @returns {boolean} True when the fine was paid.
   */
  surrender(v) {
    const g = this.game;
    const key = v?.castle ?? v?.place;
    const w = this.wanted.get(key);
    if (!w) return false;
    const fine = this.fine(w.key);
    if (!g.inv.has('coin', fine)) {
      g.toast(`The fine is ${fine} coins, and you do not have that much`);
      return false;
    }
    g.inv.remove('coin', fine);
    g.emit('inv');
    this.pardon(w.key, 'fine');
    g.toast(`You pay ${fine} coins. ${w.name} lets the matter rest`);
    return true;
  }

  /**
   * Resolves bounty collection when the player faints in sight of guards or hunters.
   * At Extreme Levels 7–8, hunters confiscate ALL carried coins up to the full Exile Ransom!
   *
   * @returns {void}
   */
  arrest() {
    const g = this.game;
    const caughtByHunter = g.mercenaries?.seeingPlayer();
    for (const w of this.list) {
      if (!this.seenBySettlement(w.key)) continue;
      const paid = Math.min(this.fine(w.key), g.inv.count('coin'));
      if (paid) g.inv.remove('coin', paid);
      this.pardon(w.key, 'arrest');
      const who = w.kind === 'castle' ? `The soldiers of ${w.name}` : `The watch of ${w.name}`;
      g.toast(`${who} took ${paid} coins from you while you were out. The matter rests`);
    }
    if (caughtByHunter && (this.wanted.size > 0 || this.infamy > 0 || this.bountyTiles > 0)) {
      const owed = this.isExtreme ? this.exileRansom : this.totalFine;
      const paid = Math.min(owed, g.inv.count('coin'));
      if (paid) g.inv.remove('coin', paid);
      const cleared = [...this.wanted.values()];
      this.wanted.clear();
      this.infamy = 0;
      this.bountyTiles = 0;
      g.mercenaries?.callOff('arrest');
      for (const w of cleared) {
        g.emit('wanted', { key: w.key, name: w.name, kind: w.kind, heat: 0, bounty: 0, tiles: 0, why: 'arrest' });
      }
      g.toast(`${caughtByHunter.name} claimed ${paid} coins from your bounty while you were out. The hunt ends`);
    }
  }

  /** @param {string} key @returns {boolean} True when a hostile defender of `key` sees the player. */
  seenBySettlement(key) {
    const p = this.game.player;
    return this.game.villagers.list.some((v) =>
      (v.castle === key || v.place === key) &&
      this.hostile(v) &&
      Math.hypot(v.x - p.x, v.z - p.z) < (v.archer ? v.sight : SEEN)
    );
  }

  /** @param {string} key @returns {boolean} True when spotted by guards of `key` or an active hunter. */
  seen(key) {
    return this.seenBySettlement(key) || !!this.game.mercenaries?.seeingPlayer();
  }

  /**
   * Advances warning timers and decays wanted stars when unseen (disabled at Extreme Levels 7–8
   * where only the Exile Ransom at the Great Exile Pardon City of Velaris lifts the Blood Decree).
   *
   * @param {number} dt - Frame delta time in seconds.
   */
  tick(dt) {
    const g = this.game;
    this.warned = Math.max(0, this.warned - dt);
    if (this.isImmune) {
      this.absolveAll('absolution_armor');
      return;
    }
    if (this.decayLocked) return; // Levels 7 & 8: Crimson Purge & Apex Anathema never decay passively
    for (const w of [...this.wanted.values()]) {
      if (this.seen(w.key)) {
        w.calm = 0;
        continue;
      }
      if ((w.calm += dt) < CALM_PER_STAR) continue;
      w.calm = 0;
      this.bountyTiles = Math.max(0, this.bountyTiles - 1);
      if (this.infamy > 0) {
        this.infamy -= 1;
        g.mercenaries?.syncHunt();
        g.emit('wanted', { key: w.key, name: w.name, kind: w.kind, heat: w.heat, bounty: this.bountyLevel, tiles: this.bountyTiles, why: 'calm' });
        continue;
      }
      if (--w.heat > 0) {
        g.mercenaries?.syncHunt();
        g.emit('wanted', { key: w.key, name: w.name, kind: w.kind, heat: w.heat, bounty: this.bountyLevel, tiles: this.bountyTiles, why: 'calm' });
        continue;
      }
      this.wanted.delete(w.key);
      if (this.bountyLevel === 0) g.mercenaries?.callOff('calm');
      else g.mercenaries?.syncHunt();
      g.toast(`${w.name} has stopped looking for you`);
      g.emit('wanted', { key: w.key, name: w.name, kind: w.kind, heat: 0, bounty: this.bountyLevel, tiles: this.bountyTiles, why: 'calm' });
    }
  }
}
