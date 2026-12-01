import { hash2 } from '../core/noise.js';
import { ITEMS, armourBlock } from './items.js';
import { xpToNext } from './progress.js';
import { DUNGEON_TIERS, dungeonTierDef } from '../world/dungeons.js';

/** Distance (in tiles) at which walking near a dungeon entrance discovers it. */
export const DUNGEON_DISCOVER_RADIUS = 28;
/** Checkpoint interval: every 10 cleared floors unlocks a permanent descent checkpoint. */
export const CHECKPOINT_STEP = 10;

const FLOOR_FOES = [
  ['Crypt Stalker', 'Stone Imp', 'Cave Crawler', 'Bone Sentinel'],
  ['Silver Wraith', 'Crypt Knight', 'Gloom Hound', 'Deep Golem'],
  ['Gilded Warden', 'Sanctum Construct', 'Runic Lancer', 'Vault Stalker'],
  ['Obsidian Juggernaut', 'Ashen Executioner', 'Dread Revenant', 'Magma Hound'],
  ['Abyssal Marauder', 'Void Seraph', 'Rift Behemoth', 'Starless Knight'],
  ['Sovereign Warden', 'Cataclysm Colossus', 'Astral Tyrant', 'Apex Harbinger'],
];

const BOSS_TITLES = [
  ['Ironbound Overseer', 'The Hollow Warden', 'Delve Matriarch'],
  ['Silvermane Lord', 'Arch-Wraith of the Crypt', 'The Pale Sovereign'],
  ['Aurelian Regent', 'Gilded Colossus', 'Grand Vaultkeeper'],
  ['Obsidian Tyrant', 'Lord of the Black Forge', 'Dread Sovereign'],
  ['Abyssal Overlord', 'The Void Herald', 'Labyrinth Devourer'],
  ['Cataclysm Monarch', 'Emperor of the 100th Floor', 'Sovereign of the Abyss'],
];

const numHash = (text) => {
  let h = 17;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return h;
};

/**
 * Manages Dungeon discovery, Adventurers' Guild reporting bonuses, multi-floor delving (10–100 floors),
 * cave/dungeon-exclusive Silver & Gold ore extraction inside floors, and Dungeon-Exclusive Weapon drops.
 *
 * How: Attached to `Game` as `game.dungeons`, persisted via `toJSON()` in `game.serialize()`.
 * Tracks discovered dungeons, newly discovered uncharted dungeons reported to the Guild (converting
 * them to Guild-Managed and paying a scaled discovery bonus), highest cleared floor per dungeon
 * (unlocking 10-floor checkpoints), full clear counts, and any active floor delve session.
 * Why: Centralizes all dungeon gameplay rules in one pure, testable domain class decoupled from
 * DOM rendering, matching `Guild`, `Twelve`, and `Territories`.
 * Benefits:
 * - Clean separation between worldgen (`world/dungeons.js`), game rules (`game/dungeons.js`), and UI (`ui/dungeon.js`, `ui/guild.js`).
 * - Real integration with player stats (`attackPower`, `defense`, `health`, `mana`, `inv`, `guild`, `progress`).
 * - Fully deterministic floor encounters and ore veins per `(seed, dungeonKey, floor)`.
 */
export class Dungeons {
  constructor(game, saved) {
    this.game = game;
    const s = saved && typeof saved === 'object' ? saved : {};
    this.discovered = new Set(Array.isArray(s.discovered) ? s.discovered.filter((k) => typeof k === 'string') : []);
    this.reported = new Set(Array.isArray(s.reported) ? s.reported.filter((k) => typeof k === 'string') : []);
    this.bestFloor = Object.fromEntries(
      Object.entries(s.bestFloor && typeof s.bestFloor === 'object' ? s.bestFloor : {})
        .filter(([, v]) => Number.isFinite(v) && v >= 0)
        .map(([k, v]) => [k, Math.floor(v)]),
    );
    this.clears = Object.fromEntries(
      Object.entries(s.clears && typeof s.clears === 'object' ? s.clears : {})
        .filter(([, v]) => Number.isFinite(v) && v >= 0)
        .map(([k, v]) => [k, Math.floor(v)]),
    );
    /** Active delve session `{ key, floor, enemy, oreVein, oreMined, log, clearedFloor, finished }` or `null`. */
    this.activeRun = null;
    this.wait = 0;
  }

  /**
   * Serializes persistent dungeon discovery, Guild reports, checkpoints, and clear counts.
   *
   * @returns {{ discovered: string[], reported: string[], bestFloor: Object, clears: Object }}
   */
  toJSON() {
    return {
      discovered: [...this.discovered],
      reported: [...this.reported],
      bestFloor: { ...this.bestFloor },
      clears: { ...this.clears },
    };
  }

  /**
   * Resolves a dungeon descriptor by its grid key `"cellX,cellZ"`.
   *
   * How: Splits the key into integer grid indices and delegates to `game.gen.dungeonFor(cx, cz)`.
   * Why: Avoids duplicating static dungeon descriptors inside save payloads; only keys and progress
   * are stored, while names, tiers, floor counts, and coordinates regenerate deterministically.
   * Benefits:
   * - Tiny save footprint and guaranteed consistency with worldgen.
   *
   * @param {string} key - Grid key `"cx,cz"`.
   * @returns {Object|null} Dungeon descriptor or `null`.
   */
  byKey(key) {
    if (typeof key !== 'string' || !this.game.gen?.dungeonFor) return null;
    const [cx, cz] = key.split(',').map(Number);
    if (!Number.isInteger(cx) || !Number.isInteger(cz)) return null;
    return this.game.gen.dungeonFor(cx, cz);
  }

  /**
   * Determines whether a dungeon is currently managed by the Adventurers' Guild.
   *
   * How: Returns `true` if the dungeon started Guild-Managed (`initialManaged`) OR was uncharted
   * and has since been reported to the Guild by the player (`reported.has(d.key)`).
   * Why: Reflects the core world lore that most dungeons are managed by the Guild once charted,
   * while newly discovered uncharted dungeons join Guild management upon being reported.
   * Benefits:
   * - Single source of truth used by Guild UI, Dungeon UI, and map markers.
   *
   * @param {Object|string} dungeonOrKey - Dungeon descriptor or key.
   * @returns {boolean} True when managed by the Adventurers' Guild.
   */
  isGuildManaged(dungeonOrKey) {
    const d = typeof dungeonOrKey === 'string' ? this.byKey(dungeonOrKey) : dungeonOrKey;
    if (!d) return false;
    return !!(d.initialManaged || this.reported.has(d.key));
  }

  /**
   * Checks whether a dungeon is newly discovered by the player and still eligible for a Guild
   * discovery report bonus.
   *
   * @param {Object|string} dungeonOrKey - Dungeon descriptor or key.
   * @returns {boolean} True when discovered, originally uncharted, and not yet reported.
   */
  canReport(dungeonOrKey) {
    const d = typeof dungeonOrKey === 'string' ? this.byKey(dungeonOrKey) : dungeonOrKey;
    if (!d) return false;
    return this.discovered.has(d.key) && !d.initialManaged && !this.reported.has(d.key);
  }

  /**
   * Computes the Guild discovery bonus awarded for reporting a newly discovered uncharted dungeon.
   *
   * How: Scales base tier coins, XP share, Guild merit, and bonus silver/gold ore by the dungeon's
   * floor depth (`10..100`) so reporting a 90–100 floor uncharted dungeon pays dramatically more
   * than reporting a 15-floor delve.
   * Why: Makes scouting uncharted dungeons across the world a thrilling, lucrative loop tied
   * directly into the Adventurers' Guild.
   * Benefits:
   * - Transparent reward preview in both the Dungeon Gate UI and Guild Registry UI.
   *
   * @param {Object} d - Dungeon descriptor.
   * @returns {{ coins: number, xp: number, merit: number, bonusOre: [string, number] }}
   */
  reportBonus(d) {
    const def = dungeonTierDef(d.tier);
    const depthMult = 1 + (d.totalFloors - 10) / 90; // 1.0x at 10F up to 2.0x at 100F
    const coins = Math.round(def.reportCoins * depthMult);
    const xp = Math.round(xpToNext(Math.max(1, this.game.progress?.level ?? 1)) * def.reportXpShare * (0.8 + depthMult * 0.2));
    const merit = Math.max(1, Math.round(def.reportMerit * (0.85 + depthMult * 0.25)));
    const bonusOre = d.tier >= 3 ? ['gold_ore', Math.max(2, d.tier)] : ['silver_ore', Math.max(3, d.tier * 2)];
    return { coins, xp, merit, bonusOre };
  }

  /**
   * Marks a dungeon as discovered (on proximity or gate interaction) and notifies the player.
   *
   * How: Adds `d.key` to `this.discovered`, fires an informative toast distinguishing uncharted
   * dungeons ("Report it to the Adventurers' Guild for a bonus!") from Guild-managed ones, and
   * emits `'dungeon_discover'`.
   * Why: Ensures the player immediately realizes when they've stumbled upon an uncharted dungeon
   * worth reporting to the Guild.
   * Benefits:
   * - Idempotent: safe to call repeatedly during proximity ticks and gate interactions.
   *
   * @param {Object|string} dungeonOrKey - Dungeon descriptor or key.
   * @returns {boolean} True if this call newly discovered the dungeon.
   */
  discover(dungeonOrKey) {
    const d = typeof dungeonOrKey === 'string' ? this.byKey(dungeonOrKey) : dungeonOrKey;
    if (!d || this.discovered.has(d.key)) return false;
    this.discovered.add(d.key);
    const g = this.game;
    if (!d.initialManaged) {
      g.toast(`New uncharted dungeon discovered: ${d.name} (Tier ${d.tier} · ${d.totalFloors}F)! Report it to the Adventurers' Guild for a discovery bonus!`);
    } else {
      g.toast(`Guild-managed dungeon found: ${d.name} (Tier ${d.tier} · ${d.totalFloors} floors)`);
    }
    g.emit('dungeon_discover', { dungeon: d, uncharted: !d.initialManaged });
    return true;
  }

  /**
   * Reports a newly discovered uncharted dungeon to the Adventurers' Guild, transitioning it to
   * Guild-Managed status and paying out the discovery bonus.
   *
   * How: Validates `canReport(d)`, adds `d.key` to `this.reported`, grants coins, XP, Guild merit
   * (when the player has a next rank), and bonus cave/dungeon ore (`silver_ore` or `gold_ore`),
   * then emits `'inv'`, `'progress'`, and `'dungeon_reported'`.
   * Why: Directly implements the Guild discovery bounty loop requested by the user.
   * Benefits:
   * - Strictly one-time payout per uncharted dungeon (idempotent guard against double-claiming).
   * - Seamless integration with `game.guild.merit`, `game.inv`, and `game.gainXp`.
   *
   * @param {string} key - Grid key of the uncharted dungeon to report.
   * @returns {{ ok: boolean, bonus?: Object, reason?: string }} Result summary.
   */
  reportDungeon(key) {
    const d = this.byKey(key);
    if (!d) return { ok: false, reason: 'Unknown dungeon' };
    if (!this.discovered.has(d.key)) return { ok: false, reason: 'Discover this dungeon first' };
    if (d.initialManaged || this.reported.has(d.key)) return { ok: false, reason: 'Already managed by the Adventurers\' Guild' };

    const g = this.game;
    const bonus = this.reportBonus(d);
    this.reported.add(d.key);
    g.give('coin', bonus.coins, true);
    g.gainXp(bonus.xp);
    if (g.guild?.next) g.guild.merit += bonus.merit;
    g.give(bonus.bonusOre[0], bonus.bonusOre[1], true);

    const oreName = ITEMS[bonus.bonusOre[0]]?.name?.toLowerCase() ?? bonus.bonusOre[0];
    g.toast(`Dungeon reported to Guild: ${d.name}! Bonus: +${bonus.coins} coins, +${bonus.xp} xp, +${bonus.merit} merit, +${bonus.bonusOre[1]} ${oreName}`);
    g.emit('inv');
    g.emit('progress');
    g.emit('dungeon_reported', { dungeon: d, bonus });
    return { ok: true, bonus };
  }

  /**
   * Lists all discovered uncharted dungeons waiting to be reported to the Guild.
   *
   * @returns {Object[]} Array of unreported dungeon descriptors.
   */
  unreportedDungeons() {
    const out = [];
    for (const key of this.discovered) {
      const d = this.byKey(key);
      if (d && this.canReport(d)) out.push(d);
    }
    return out.sort((a, b) => b.tier - a.tier || b.totalFloors - a.totalFloors);
  }

  /**
   * Lists Guild-managed dungeons relevant to a Guild Hall/Board: all discovered Guild-managed
   * dungeons plus nearby charted Guild-managed dungeons within `radius` tiles.
   *
   * How: Combines `this.discovered` (filtered to `isGuildManaged`) with `gen.dungeonsNear(x, z, radius)`
   * that started `initialManaged`, deduplicated by key and sorted by tier then distance.
   * Why: Guild Halls know about regional Guild-managed dungeons even before the player visits them,
   * while uncharted dungeons never appear on the Guild Registry until the player discovers & reports them!
   * Benefits:
   * - Makes the Guild genuinely feel like the organization managing charted dungeons across the world.
   *
   * @param {number} x - Reference X coordinate (e.g. castle or player X).
   * @param {number} z - Reference Z coordinate.
   * @param {number} [radius=900] - Search radius for regional Guild-managed dungeons.
   * @returns {Object[]} Deduplicated list of Guild-managed dungeon descriptors.
   */
  guildRegistry(x, z, radius = 900) {
    const seen = new Map();
    for (const key of this.discovered) {
      const d = this.byKey(key);
      if (d && this.isGuildManaged(d)) seen.set(d.key, d);
    }
    if (this.game.gen?.dungeonsNear) {
      for (const d of this.game.gen.dungeonsNear(x, z, radius)) {
        if (d.initialManaged) seen.set(d.key, d);
      }
    }
    return [...seen.values()].sort((a, b) => a.tier - b.tier || Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
  }

  /**
   * Periodic proximity check run from `Game.update(dt)` to auto-discover nearby dungeon entrances.
   *
   * @param {number} dt - Frame delta seconds.
   */
  tick(dt) {
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.8;
    const g = this.game;
    if (!g.gen?.dungeonsNear) return;
    const p = g.player;
    for (const d of g.gen.dungeonsNear(p.x, p.z, DUNGEON_DISCOVER_RADIUS + 4)) {
      if (Math.hypot(d.x + 0.5 - p.x, d.z + 0.5 - p.z) <= DUNGEON_DISCOVER_RADIUS) {
        this.discover(d);
      }
    }
  }

  /**
   * Computes unlocked starting checkpoint floors for a dungeon (`1`, `11`, `21`, ..., up to `totalFloors`).
   *
   * How: Floor 1 is always available. Every 10 floors cleared (`bestFloor >= 10, 20, 30, ...`)
   * unlocks the next 10-floor checkpoint (`11, 21, 31, ...`) so players tackling a 60–100 floor
   * dungeon can safely bank loot and resume deeper later.
   * Why: Makes 50–100 floor dungeons genuinely enjoyable instead of punishing single-sitting marathons.
   * Benefits:
   * - Preserves full floor-by-floor progression while respecting player time.
   *
   * @param {Object|string} dungeonOrKey - Dungeon descriptor or key.
   * @returns {number[]} Sorted array of unlocked starting floor numbers.
   */
  checkpointsFor(dungeonOrKey) {
    const d = typeof dungeonOrKey === 'string' ? this.byKey(dungeonOrKey) : dungeonOrKey;
    if (!d) return [1];
    const best = this.bestFloor[d.key] ?? 0;
    const out = [1];
    for (let f = CHECKPOINT_STEP + 1; f <= d.totalFloors; f += CHECKPOINT_STEP) {
      if (best >= f - 1) out.push(f);
    }
    return out;
  }

  /**
   * Deterministically builds the encounter and mineable Silver/Gold ore vein for a specific floor.
   *
   * How: Scales enemy HP, attack, coins, and XP smoothly by both `dungeon.tier` (`1..6`) and
   * `floor` (`1..totalFloors`). Every 10th floor spawns a Mini-Boss; the final floor (`totalFloors`)
   * spawns the Dungeon Sovereign Boss. Most floors also feature a dungeon-exclusive Silver Ore
   * or Gold Ore vein (plus higher-tier crystal/diamond/starmetal on deep floors).
   * Why: Ensures deep dungeons (up to 100 floors) feel progressively more intense and rewarding
   * on every floor while providing a reliable source of cave/dungeon-exclusive Silver & Gold ore.
   * Benefits:
   * - Deterministic per `(seed, dungeonKey, floor)`.
   * - Clear boss pacing every 10 floors and climactic final-floor encounter.
   *
   * @param {Object} d - Dungeon descriptor.
   * @param {number} floor - 1-based floor number (`1..d.totalFloors`).
   * @returns {{ floor: number, isBoss: boolean, isFinal: boolean, enemy: Object, oreVein: Object|null }}
   */
  buildFloor(d, floor) {
    const seed = (this.game.seed ?? 1) + numHash(d.key);
    const r1 = hash2(floor, d.tier * 13, seed + 101);
    const r2 = hash2(floor, d.tier * 29, seed + 102);
    const r3 = hash2(floor, d.tier * 47, seed + 103);
    const isFinal = floor === d.totalFloors;
    const isMiniBoss = !isFinal && floor % CHECKPOINT_STEP === 0;
    const isBoss = isFinal || isMiniBoss;

    const tierScale = Math.pow(2.15, d.tier - 1);
    const floorScale = 1 + (floor - 1) * 0.085;
    const bossMult = isFinal ? 2.6 : isMiniBoss ? 1.65 : 1;

    const maxHp = Math.max(18, Math.round(24 * tierScale * floorScale * bossMult));
    const atk = Number(Math.max(1, (1.0 + d.tier * 0.9) * (1 + (floor - 1) * 0.015) * (isFinal ? 1.4 : isMiniBoss ? 1.15 : 1)).toFixed(1));
    const coins = Math.max(4, Math.round((6 + d.tier * 8) * (1 + floor * 0.05) * (isFinal ? 5 : isMiniBoss ? 2.2 : 1)));
    const xp = Math.max(12, Math.round((20 + d.tier * 35) * (1 + floor * 0.08) * (isFinal ? 4 : isMiniBoss ? 2 : 1)));

    const namePool = isBoss ? BOSS_TITLES[d.tier - 1] : FLOOR_FOES[d.tier - 1];
    const baseName = namePool[Math.floor(r1 * namePool.length)];
    const name = isFinal ? `👑 ${baseName}` : isMiniBoss ? `★ ${baseName}` : baseName;

    // Silver & Gold ore veins spawn generously inside dungeon floors!
    let oreVein = null;
    const veinChance = isBoss ? 1.0 : 0.72;
    if (r2 < veinChance) {
      const goldThreshold = d.tier === 1 ? (floor >= 8 ? 0.35 : 0.12) : Math.min(0.65, 0.35 + (d.tier - 2) * 0.08);
      let oreId = r3 < goldThreshold ? 'gold_ore' : 'silver_ore';
      if (d.tier >= 5 && isBoss && r3 > 0.82) oreId = d.tier === 6 ? 'starmetal_ore' : 'diamond';
      const amount = Math.max(1, Math.round((1 + Math.floor(r3 * 2) + (isBoss ? 2 : 0)) * (1 + (d.tier - 1) * 0.25)));
      oreVein = {
        id: oreId,
        name: ITEMS[oreId]?.name ?? oreId,
        amount,
        minPower: oreId === 'gold_ore' ? 2 : 1,
      };
    }

    return {
      floor,
      isBoss,
      isFinal,
      enemy: { name, hp: maxHp, maxHp, atk, coins, xp, isBoss, isFinal },
      oreVein,
    };
  }

  /**
   * Starts or resumes a multi-floor delve inside the specified dungeon.
   *
   * How: Auto-discovers the dungeon if not yet discovered, validates the requested `startFloor`
   * against unlocked checkpoints (defaulting to the highest unlocked checkpoint or Floor 1),
   * and populates `this.activeRun`.
   * Why: Allows players to jump straight into delving from the Dungeon Gate UI.
   * Benefits:
   * - Resumes seamlessly at unlocked 10-floor checkpoints.
   *
   * @param {string} key - Dungeon grid key.
   * @param {number} [startFloor] - Starting floor (must be an unlocked checkpoint, default highest checkpoint).
   * @returns {Object|null} The active run state, or `null` if invalid.
   */
  enter(key, startFloor) {
    const d = this.byKey(key);
    if (!d) return null;
    this.discover(d);
    const cps = this.checkpointsFor(d);
    const chosen = startFloor && cps.includes(startFloor) ? startFloor : cps[cps.length - 1];
    const built = this.buildFloor(d, chosen);
    this.activeRun = {
      key: d.key,
      floor: chosen,
      totalFloors: d.totalFloors,
      tier: d.tier,
      enemy: built.enemy,
      oreVein: built.oreVein,
      oreMined: false,
      clearedFloor: false,
      finished: false,
      clearReward: null,
      loot: { coins: 0, xp: 0, silver: 0, gold: 0, weapons: [] },
      log: [`Entered ${d.name} (Tier ${d.tier} · ${d.totalFloors}F) at Floor ${chosen}.`],
    };
    return this.activeRun;
  }

  /**
   * Computes the player's effective combat attack power inside a dungeon floor using their real
   * equipped/held weapon (melee, magic, or ranged) and character stats.
   *
   * How: Reads `game.held` (or best weapon in hotbar/inventory) and combines weapon damage,
   * `game.attackPower`, and boss-slaying `great` multiplier when facing a Boss floor.
   * Why: Rewards players for bringing forged Silver/Gold/Diamond/Starmetal, Guild, or Dungeon-Exclusive
   * weapons into deeper floors.
   * Benefits:
   * - Real synergy between overworld crafting/progression and 100-floor dungeon conquering.
   *
   * @param {{ spell?: boolean, isBoss?: boolean }} [opts] - Action options.
   * @returns {number} Effective damage per strike.
   */
  playerDamage({ spell = false, isBoss = false } = {}) {
    const g = this.game;
    const held = g.held ? ITEMS[g.held.id] : null;
    let base = Math.max(4, g.attackPower ?? 4);
    let great = 1;
    if (held?.weapon) {
      base = Math.max(base, held.weapon + Math.floor((g.progress?.level ?? 1) * 0.45));
      great = held.great ?? 1;
    } else if (held?.magic) {
      base = Math.max(base, held.magic.damage + Math.floor((g.progress?.level ?? 1) * 0.5));
      great = held.magic.great ?? 1;
    } else if (held?.ranged) {
      base = Math.max(base, held.ranged.damage + Math.floor((g.progress?.level ?? 1) * 0.45));
      great = held.ranged.great ?? 1;
    } else {
      base += Math.floor((g.progress?.level ?? 1) * 0.35);
    }
    const mult = (spell ? 1.75 : 1) * (isBoss ? great : 1);
    return Math.max(1, Math.round(base * mult));
  }

  /**
   * Executes one combat turn (basic attack or mana-powered Arcane Surge) on the current dungeon floor.
   *
   * How: Deals `playerDamage()` to `activeRun.enemy`, awards floor loot and updates checkpoints on
   * kill (or triggers `claimClearRewards()` on the final floor), otherwise applies enemy counterattack
   * mitigated by the player's real `armourBlock(game.defense)`. If player HP drops to 0, safely
   * evacuates the player to the dungeon entrance with 1 HP instead of hard-locking.
   * Why: Delivers snappy, tactical floor combat that directly honors equipped weapons, armor, mana,
   * and survival stats.
   * Benefits:
   * - Safe evacuation on defeat so players keep already-collected floor loot and unlocked checkpoints.
   *
   * @param {{ spell?: boolean }} [opts] - Pass `{ spell: true }` to cast an Arcane Surge (costs 8 mana).
   * @returns {{ ok: boolean, defeated?: boolean, floorCleared?: boolean, dungeonCleared?: boolean, reason?: string }}
   */
  attack({ spell = false } = {}) {
    const run = this.activeRun;
    const g = this.game;
    if (!run || run.clearedFloor || run.finished) return { ok: false, reason: 'No active enemy on this floor' };
    if (spell) {
      const manaCost = 8;
      if ((g.player.mana ?? 0) < manaCost) {
        run.log.unshift(`Not enough mana (${Math.floor(g.player.mana ?? 0)}/${manaCost}).`);
        return { ok: false, reason: 'Not enough mana' };
      }
      g.player.mana = Math.max(0, g.player.mana - manaCost);
    }

    const foe = run.enemy;
    const dmg = this.playerDamage({ spell, isBoss: foe.isBoss });
    foe.hp = Math.max(0, foe.hp - dmg);
    run.log.unshift(`${spell ? 'Arcane Surge' : 'Strike'} hits ${foe.name} for ${dmg} damage!`);

    if (foe.hp <= 0) {
      run.clearedFloor = true;
      g.give('coin', foe.coins, true);
      g.gainXp(foe.xp);
      run.loot.coins += foe.coins;
      run.loot.xp += foe.xp;
      const prevBest = this.bestFloor[run.key] ?? 0;
      if (run.floor > prevBest) this.bestFloor[run.key] = run.floor;
      run.log.unshift(`Defeated ${foe.name}! +${foe.coins} coins, +${foe.xp} xp.`);
      if (run.floor % CHECKPOINT_STEP === 0 && run.floor < run.totalFloors) {
        run.log.unshift(`Checkpoint unlocked: Floor ${run.floor + 1} is now permanently reachable!`);
      }
      if (foe.isFinal) {
        const reward = this.claimClearRewards(run);
        run.finished = true;
        run.clearReward = reward;
        g.emit('inv');
        g.emit('progress');
        return { ok: true, floorCleared: true, dungeonCleared: true, reward };
      }
      g.emit('inv');
      g.emit('progress');
      return { ok: true, floorCleared: true, dungeonCleared: false };
    }

    // Enemy counterattack mitigated by player's real worn armor defense
    const block = armourBlock(g.defense ?? 0);
    const taken = Math.max(0.5, Number((foe.atk * (1 - block)).toFixed(1)));
    g.player.health = Math.max(0, (g.player.health ?? 10) - taken);
    run.log.unshift(`${foe.name} retaliates for ${taken} damage (${Math.round(block * 100)}% blocked).`);

    if (g.player.health <= 0) {
      g.player.health = Math.max(1, Math.round((g.maxHealth ?? 10) * 0.25));
      run.log.unshift('You were overwhelmed and evacuated back to the dungeon gate with your loot!');
      this.activeRun = null;
      g.toast('Overwhelmed in the dungeon — evacuated safely to the gate with your loot!');
      return { ok: true, defeated: true };
    }
    return { ok: true, defeated: false, floorCleared: false };
  }

  /**
   * Mines the Silver Ore or Gold Ore vein present on the current dungeon floor.
   *
   * How: Checks the player's best pickaxe power (held or in inventory), extracts the vein's
   * `silver_ore` / `gold_ore` (or deep-tier gems), grants them directly into `game.inv`, and marks
   * `run.oreMined = true`.
   * Why: Delivers the core "Gold & Silver ore only in caves or dungeons" loop right inside every
   * dungeon delve!
   * Benefits:
   * - Players can mine veins even on floors where they're farming silver/gold before retreating.
   *
   * @returns {{ ok: boolean, ore?: string, amount?: number, reason?: string }}
   */
  mineFloorOre() {
    const run = this.activeRun;
    const g = this.game;
    if (!run || !run.oreVein || run.oreMined) return { ok: false, reason: 'No unmined ore vein on this floor' };
    const bestPickPower = g.inv.slots.reduce((best, s) => {
      const def = s ? ITEMS[s.id] : null;
      return def?.tool === 'pickaxe' ? Math.max(best, def.power ?? 1) : best;
    }, 0);
    if (bestPickPower < run.oreVein.minPower) {
      const need = run.oreVein.minPower >= 2 ? 'copper pickaxe or better' : 'pickaxe';
      const msg = `You need a ${need} in your pack to mine ${run.oreVein.name.toLowerCase()}.`;
      run.log.unshift(msg);
      return { ok: false, reason: msg };
    }
    const { id, amount, name } = run.oreVein;
    run.oreMined = true;
    g.give(id, amount, true);
    if (id === 'silver_ore') run.loot.silver += amount;
    if (id === 'gold_ore') run.loot.gold += amount;
    run.log.unshift(`Mined ${amount}x ${name} from the dungeon vein!`);
    g.emit('inv');
    return { ok: true, ore: id, amount };
  }

  /**
   * Consumes the best available food item from the player's inventory to recover health inside a delve.
   *
   * @returns {{ ok: boolean, healed?: number, item?: string, reason?: string }}
   */
  useHeal() {
    const run = this.activeRun;
    const g = this.game;
    if (!run) return { ok: false, reason: 'Not in a dungeon' };
    const maxHp = g.maxHealth ?? 10;
    if (g.player.health >= maxHp) return { ok: false, reason: 'Health is already full' };
    let bestIdx = -1;
    let bestFood = 0;
    g.inv.slots.forEach((s, i) => {
      const def = s ? ITEMS[s.id] : null;
      if (def?.food && def.food > bestFood) {
        bestFood = def.food;
        bestIdx = i;
      }
    });
    if (bestIdx < 0) {
      run.log.unshift('No food left in your inventory to heal!');
      return { ok: false, reason: 'No food in inventory' };
    }
    const slot = g.inv.slots[bestIdx];
    const itemName = ITEMS[slot.id].name;
    const healed = Math.min(maxHp - g.player.health, Math.max(2, bestFood * 1.5));
    g.player.health = Math.min(maxHp, g.player.health + healed);
    slot.n -= 1;
    if (slot.n <= 0) g.inv.slots[bestIdx] = null;
    run.log.unshift(`Ate ${itemName} and restored ${healed.toFixed(1)} HP.`);
    g.emit('inv');
    return { ok: true, healed, item: slot.id };
  }

  /**
   * Descends to the next floor (`floor + 1`) after clearing the current floor's encounter.
   *
   * @returns {{ ok: boolean, floor?: number, reason?: string }}
   */
  advanceFloor() {
    const run = this.activeRun;
    if (!run || !run.clearedFloor || run.finished) return { ok: false, reason: 'Clear the current floor first' };
    if (run.floor >= run.totalFloors) return { ok: false, reason: 'Already on the final floor' };
    const d = this.byKey(run.key);
    if (!d) return { ok: false, reason: 'Dungeon missing' };
    const nextFloor = run.floor + 1;
    const built = this.buildFloor(d, nextFloor);
    run.floor = nextFloor;
    run.enemy = built.enemy;
    run.oreVein = built.oreVein;
    run.oreMined = false;
    run.clearedFloor = false;
    run.log.unshift(`Descended to Floor ${nextFloor}/${run.totalFloors} — ${built.enemy.name} blocks the way!`);
    return { ok: true, floor: nextFloor };
  }

  /**
   * Safely leaves the active dungeon delve, keeping all loot collected and checkpoints unlocked.
   *
   * @returns {boolean} True when a run was exited.
   */
  retreat() {
    if (!this.activeRun) return false;
    this.activeRun = null;
    return true;
  }

  /**
   * Awards the Dungeon Clear Trophy Bundle — including a guaranteed **Dungeon-Exclusive Weapon**
   * from the dungeon's Tier pool — when the player conquers the final floor (`totalFloors`).
   *
   * How: Increments `this.clears[key]`, picks a Dungeon-Exclusive Weapon from `tierDef.weapons`
   * (preferring one not yet in the player's inventory so repeat clears complete the collection),
   * adds clear bonus coins, XP, refined silver/gold bars, Guild merit, and emits `'dungeon_cleared'`.
   * Why: Makes clearing any 10–100 floor dungeon culminate in an unforgettable, exclusive weapon
   * drop that cannot be obtained anywhere else.
   * Benefits:
   * - Smart duplicate-avoidance ensures players can collect both exclusive weapons per tier.
   * - Scales clear purse and bar bonuses with both Tier and Total Floors (10..100).
   *
   * @param {Object} run - Active run on its final floor.
   * @returns {{ weaponId: string, weaponName: string, coins: number, xp: number, bars: [string, number], firstClear: boolean }}
   */
  claimClearRewards(run) {
    const g = this.game;
    const d = this.byKey(run.key);
    const tierDef = dungeonTierDef(run.tier);
    const prevClears = this.clears[run.key] ?? 0;
    const firstClear = prevClears === 0;
    this.clears[run.key] = prevClears + 1;
    this.bestFloor[run.key] = run.totalFloors;

    // Pick a dungeon-exclusive weapon from this tier's pool, preferring an unowned one
    const pool = tierDef.weapons;
    const unowned = pool.find((id) => !g.inv.has(id, 1));
    const weaponId = unowned ?? pool[prevClears % pool.length];
    const weaponName = ITEMS[weaponId]?.name ?? weaponId;

    const depthFactor = 1 + (run.totalFloors - 10) / 60;
    const coins = Math.round(tierDef.reportCoins * (firstClear ? 1.8 : 0.9) * depthFactor);
    const xp = Math.round(xpToNext(Math.max(1, g.progress?.level ?? 1)) * (firstClear ? 0.9 : 0.45) * (1 + run.tier * 0.15));
    const bars = run.tier >= 3 ? ['gold_bar', Math.max(2, run.tier)] : ['silver_bar', Math.max(2, run.tier + 1)];

    g.give(weaponId, 1, true);
    g.give('coin', coins, true);
    g.gainXp(xp);
    g.give(bars[0], bars[1], true);
    if (firstClear && g.guild?.next) g.guild.merit += Math.max(1, Math.ceil(tierDef.reportMerit / 2));

    run.loot.coins += coins;
    run.loot.xp += xp;
    run.loot.weapons.push(weaponId);
    run.log.unshift(`🏆 DUNGEON CLEARED! Exclusive weapon claimed: ${weaponName} (+${coins} coins, +${bars[1]} ${ITEMS[bars[0]].name})!`);

    g.toast(`Dungeon cleared: ${d?.name ?? run.key}! Exclusive weapon obtained: ${weaponName}`);
    g.emit('dungeon_cleared', { dungeon: d, weaponId, firstClear, coins, xp, bars });
    return { weaponId, weaponName, coins, xp, bars, firstClear };
  }

  /**
   * Produces map marker descriptors for `BigMap` and `Minimap`.
   *
   * How: Emits markers for every discovered dungeon (and optionally nearby Guild-managed dungeons),
   * color-coded by status: bright amber `!` for Newly Discovered Unreported dungeons, emerald `✓`
   * for Cleared dungeons, and tier-colored portal badges for Guild-Managed dungeons.
   * Why: Gives players instant spatial awareness of unreported dungeons, active delves, and clears.
   * Benefits:
   * - Unified marker metadata shared across `bigmap.js` and `minimap.js`.
   *
   * @param {number} [cx] - Optional center X to also include nearby Guild-managed dungeons.
   * @param {number} [cz] - Optional center Z.
   * @param {number} [radius=0] - Optional query radius for nearby Guild-managed dungeons.
   * @returns {Array<{ key: string, x: number, z: number, color: string, label: string, unreported: boolean, cleared: boolean }>}
   */
  marks(cx, cz, radius = 0) {
    const seen = new Map();
    for (const key of this.discovered) {
      const d = this.byKey(key);
      if (d) seen.set(d.key, d);
    }
    if (radius > 0 && Number.isFinite(cx) && Number.isFinite(cz) && this.game.gen?.dungeonsNear) {
      for (const d of this.game.gen.dungeonsNear(cx, cz, radius)) {
        if (d.initialManaged) seen.set(d.key, d);
      }
    }
    const out = [];
    for (const d of seen.values()) {
      const unreported = this.canReport(d);
      const cleared = (this.clears[d.key] ?? 0) > 0;
      const color = unreported ? '#ffd24a' : cleared ? '#7fe08a' : d.color;
      const prefix = unreported ? '! Uncharted: ' : cleared ? '✓ ' : '⛩ ';
      const suffix = unreported ? ` (T${d.tier} · ${d.totalFloors}F — Report to Guild!)` : ` (T${d.tier} · ${d.totalFloors}F)`;
      out.push({ key: d.key, x: d.x + 0.5, z: d.z + 0.5, color, label: `${prefix}${d.name}${suffix}`, unreported, cleared });
    }
    return out;
  }
}

export { DUNGEON_TIERS };
