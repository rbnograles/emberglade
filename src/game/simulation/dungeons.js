import { hash2 } from '../../core/noise.js';
import { ITEMS } from '../equipment/items.js';
import { xpToNext } from '../progression/progress.js';
import { mightAt, LORE } from '../creatures/mythics.js';
import {
  DUNGEON_TIERS,
  KNOWN_DUNGEONS,
  CALAMITY_DUNGEONS,
  CALAMITY_MIN_LEVEL,
  DUNGEON_LAYOUT_VERSION,
  dungeonTierDef,
  FLOOR_CELL,
} from '../../world/features/dungeons.js';

/** Distance (in tiles) at which walking near an overworld dungeon structure discovers it. */
export const DUNGEON_DISCOVER_RADIUS = 30;
/** Checkpoint interval: every 10 cleared floors unlocks a permanent Waystone descent checkpoint. */
export const CHECKPOINT_STEP = 10;

const TIER_MOBS = [
  ['gloomling', 'spitter', 'brute'],
  ['brute', 'spitter', 'mosshound', 'frostprowler'],
  ['mosshound', 'stormcrow', 'kilncrab', 'golem'],
  ['stormcrow', 'golem', 'glasswalker', 'kilncrab'],
  ['glasswalker', 'golem', 'stormcrow', 'frostprowler'],
  ['glasswalker', 'golem', 'stormcrow', 'kilncrab'],
];

const TIER_BOSS_KINDS = ['golem', 'stormcrow', 'glasswalker', 'hydra', 'hydra', 'behemoth'];

const BOSS_TITLES = [
  ['Ironbound Overseer', 'The Hollow Warden', 'Delve Matriarch'],
  ['Silvermane Lord', 'Arch-Wraith of the Crypt', 'The Pale Sovereign'],
  ['Aurelian Regent', 'Gilded Colossus', 'Grand Vaultkeeper'],
  ['Obsidian Tyrant', 'Lord of the Black Forge', 'Dread Sovereign'],
  ['Abyssal Overlord', 'The Void Herald', 'Labyrinth Devourer'],
  ['Cataclysm Monarch', 'Emperor of the Deep', 'Sovereign of the Calamity'],
];

const numHash = (text) => {
  let h = 17;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return h;
};

/**
 * Manages real 3D walkable Dungeon Structures, cave-style physical floor-by-floor descent (Floors 1–100),
 * the 4 Known Dungeons, the 12 Calamity Dungeons (Lv 100+ minimum), Adventurers' Guild reporting bonuses,
 * real-time 3D monster scaling, and Dungeon-Exclusive Weapon clear rewards.
 *
 * How:
 * - Overworld dungeons are physical `11×11` 3D stone halls (`world/dungeons.js`). Walking onto the
 *   sunken `dungeon_gate` stairwell inside (or pressing `F`) teleports the player into the real 3D
 *   underground cave of Floor 1 inside `Worldgen`'s Underground Dungeon Realm (`x >= 65536`).
 * - Each floor (`1..totalFloors`, up to 100) is a carved multi-chamber 3D cave with rock walls,
 *   overhead cave roof (`slabs`), cave/dungeon-exclusive `rock_silver` & `rock_gold` veins mined with
 *   a real pickaxe, real 3D enemies (`game.enemies`) whose level, HP, and `might` increase on every
 *   floor going down, `dungeon_stairs_up`, `dungeon_exit`, and `dungeon_stairs_down`.
 * - Defeating a floor's guardians unseals `dungeon_stairs_down` to `Floor + 1` and unlocks permanent
 *   10-floor checkpoints (`Floor 11, 21, ..., 91`) accessible from the entrance `dungeon_waystone`.
 * Why: Delivers authentic 3D cave-crawling dungeon gameplay instead of menu-based combat while
 * integrating natively with melee, archery, magic, armor, pickaxe mining, BossBar, and maps.
 * Benefits:
 * - Zero custom physics or combat forks; uses Emberglade's real 3D chunks, caves, and creatures.
 * - Full save/load persistence for fixed dungeon sites, current floor position, checkpoints, and clears.
 */
export class Dungeons {
  constructor(game, saved) {
    this.game = game;
    const s = saved && typeof saved === 'object' ? saved : {};
    this.discovered = new Set(Array.isArray(s.discovered) ? s.discovered.filter((k) => typeof k === 'string') : []);
    // All 4 Known Dungeons are always known from the start
    for (const kd of KNOWN_DUNGEONS) this.discovered.add(kd.id);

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
    /**
     * Current physical underground floor state when the player is inside a dungeon:
     * `{ key: string, floor: number, returnX: number, returnZ: number, cleared?: boolean } | null`
     */
    this.inside = s.inside && typeof s.inside.key === 'string' && Number.isInteger(s.inside.floor)
      ? {
          key: s.inside.key,
          floor: Math.max(1, Math.min(100, s.inside.floor)),
          returnX: Number.isFinite(s.inside.returnX) ? s.inside.returnX : 0,
          returnZ: Number.isFinite(s.inside.returnZ) ? s.inside.returnZ : 0,
          cleared: !!s.inside.cleared,
        }
      : null;

    this.wait = 0;
    this.stepCooldown = 1.2;
    this.needsFloorPopulate = !!this.inside;
  }

  /**
   * Serializes persistent dungeon sites (4 Known + 12 Calamity), discovery, Guild reports,
   * unlocked checkpoints, clears, and active floor state.
   *
   * @returns {Object} JSON-safe save state.
   */
  toJSON() {
    const sites = this.game.gen?.fixedDungeons
      ? [...this.game.gen.fixedDungeons.values()].map((d) => ({ key: d.key, x: d.x, z: d.z, h: d.h }))
      : undefined;
    return {
      layoutVersion: DUNGEON_LAYOUT_VERSION,
      sites,
      discovered: [...this.discovered],
      reported: [...this.reported],
      bestFloor: { ...this.bestFloor },
      clears: { ...this.clears },
      inside: this.inside ? { ...this.inside } : null,
    };
  }

  /**
   * Resolves any dungeon descriptor (`'known:0..3'`, `'calamity:0..11'`, or regional `'cx,cz'`).
   *
   * @param {string} key - Dungeon key.
   * @returns {Object|null} Dungeon descriptor or `null`.
   */
  byKey(key) {
    if (typeof key !== 'string' || !this.game.gen) return null;
    if (this.game.gen.fixedDungeons?.has(key)) return this.game.gen.fixedDungeons.get(key);
    const [cx, cz] = key.split(',').map(Number);
    if (!Number.isInteger(cx) || !Number.isInteger(cz) || !this.game.gen.dungeonFor) return null;
    return this.game.gen.dungeonFor(cx, cz);
  }

  /** Returns the 4 Known Dungeons placed in this world. */
  knownDungeons() {
    if (!this.game.gen?.fixedDungeons) return [];
    return KNOWN_DUNGEONS.map((k) => this.game.gen.fixedDungeons.get(k.id)).filter(Boolean);
  }

  /** Returns the 12 Calamity Dungeons (Lv 100+ minimum) placed in this world. */
  calamityDungeons() {
    if (!this.game.gen?.fixedDungeons) return [];
    return CALAMITY_DUNGEONS.map((c) => this.game.gen.fixedDungeons.get(c.id)).filter(Boolean);
  }

  /**
   * Computes the combat level of enemies on `floor` (`1..totalFloors`) of dungeon `d`.
   *
   * How: Starts at `d.baseLevel` on Floor 1 (`>= 100` for all 12 Calamity Dungeons!) and increases
   * monotonically on every deeper floor down to `totalFloors` (capped at `1000`).
   * Why: Guarantees Floor 1 of Calamity Dungeons begins at Lv 100+ and every step deeper ramps up
   * monster toughness, attack power, and XP rewards.
   * Benefits:
   * - Smooth, predictable difficulty curve tied directly into `mightAt(level)`.
   *
   * @param {Object} d - Dungeon descriptor.
   * @param {number} floor - 1-based floor number.
   * @returns {number} Effective monster combat level for that floor.
   */
  floorLevel(d, floor) {
    const start = Math.max(d.minLevel ?? 1, d.baseLevel ?? dungeonTierDef(d.tier).recLevel);
    const perFloor = d.calamity ? 4.5 : 1.2 + d.tier * 0.65;
    return Math.min(1000, Math.round(start + (Math.max(1, floor) - 1) * perFloor));
  }

  /**
   * Determines whether a dungeon is managed by the Adventurers' Guild.
   *
   * @param {Object|string} dungeonOrKey - Dungeon descriptor or key.
   * @returns {boolean} True when Guild-managed.
   */
  isGuildManaged(dungeonOrKey) {
    const d = typeof dungeonOrKey === 'string' ? this.byKey(dungeonOrKey) : dungeonOrKey;
    if (!d) return false;
    return !!(d.initialManaged || this.reported.has(d.key));
  }

  /**
   * Checks whether an uncharted regional dungeon has been discovered and can be reported to the Guild.
   *
   * @param {Object|string} dungeonOrKey - Dungeon descriptor or key.
   * @returns {boolean} True when eligible for a Guild discovery bonus.
   */
  canReport(dungeonOrKey) {
    const d = typeof dungeonOrKey === 'string' ? this.byKey(dungeonOrKey) : dungeonOrKey;
    if (!d) return false;
    return this.discovered.has(d.key) && !d.initialManaged && !this.reported.has(d.key);
  }

  /**
   * Computes the Guild discovery bonus for reporting a newly discovered uncharted dungeon.
   *
   * @param {Object} d - Dungeon descriptor.
   * @returns {{ coins: number, xp: number, merit: number, bonusOre: [string, number] }}
   */
  reportBonus(d) {
    const def = dungeonTierDef(d.tier);
    const depthMult = 1 + (d.totalFloors - 10) / 90;
    const coins = Math.round(def.reportCoins * depthMult);
    const xp = Math.round(xpToNext(Math.max(1, this.game.progress?.level ?? 1)) * def.reportXpShare * (0.8 + depthMult * 0.2));
    const merit = Math.max(1, Math.round(def.reportMerit * (0.85 + depthMult * 0.25)));
    const bonusOre = d.tier >= 3 ? ['gold_ore', Math.max(2, d.tier)] : ['silver_ore', Math.max(3, d.tier * 2)];
    return { coins, xp, merit, bonusOre };
  }

  /**
   * Discovers a dungeon on proximity or entry and notifies the player.
   *
   * @param {Object|string} dungeonOrKey - Dungeon descriptor or key.
   * @returns {boolean} True when newly discovered.
   */
  discover(dungeonOrKey) {
    const d = typeof dungeonOrKey === 'string' ? this.byKey(dungeonOrKey) : dungeonOrKey;
    if (!d || this.discovered.has(d.key)) return false;
    this.discovered.add(d.key);
    const g = this.game;
    if (d.calamity) {
      g.toast(`Calamity Dungeon approached: ${d.name} (Entry Lv ${d.minLevel}+ · ${d.totalFloors} Floors)!`);
    } else if (!d.initialManaged) {
      g.toast(`New uncharted dungeon discovered: ${d.name} (Tier ${d.tier} · ${d.totalFloors}F)! Report it to the Adventurers' Guild for a bonus!`);
    } else {
      g.toast(`Guild-managed dungeon found: ${d.name} (Tier ${d.tier} · ${d.totalFloors} floors)`);
    }
    g.emit('dungeon_discover', { dungeon: d, uncharted: !d.initialManaged });
    return true;
  }

  /**
   * Reports a newly discovered uncharted dungeon to the Adventurers' Guild for a discovery bonus.
   *
   * @param {string} key - Dungeon key.
   * @returns {{ ok: boolean, bonus?: Object, reason?: string }}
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

  /** Lists all discovered uncharted dungeons waiting to be reported to the Guild. */
  unreportedDungeons() {
    const out = [];
    for (const key of this.discovered) {
      const d = this.byKey(key);
      if (d && this.canReport(d)) out.push(d);
    }
    return out.sort((a, b) => b.tier - a.tier || b.totalFloors - a.totalFloors);
  }

  /** Lists Guild-managed dungeons (Known + Calamity + discovered/nearby regional) for the Guild Registry UI. */
  guildRegistry(x, z, radius = 900) {
    const seen = new Map();
    for (const d of this.knownDungeons()) seen.set(d.key, d);
    for (const key of this.discovered) {
      const d = this.byKey(key);
      if (d && !d.calamity && this.isGuildManaged(d)) seen.set(d.key, d);
    }
    if (this.game.gen?.dungeonsNear) {
      for (const d of this.game.gen.dungeonsNear(x, z, radius)) {
        if (d.initialManaged && !d.calamity) seen.set(d.key, d);
      }
    }
    return [...seen.values()].sort((a, b) => a.tier - b.tier || Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
  }

  /**
   * Computes unlocked starting checkpoint floors (`1`, `11`, `21`, ...) for a dungeon's Waystone.
   *
   * @param {Object|string} dungeonOrKey - Dungeon descriptor or key.
   * @returns {number[]} Unlocked checkpoint floor numbers.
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
   * Physically moves the player into the real 3D underground cave of `targetFloor` (`1..totalFloors`),
   * enforcing Minimum Entry Level (`Lv 100` for the 12 Calamity Dungeons) and spawning real 3D monsters!
   *
   * How: Validates player level against `d.minLevel`, dismounts any vehicle, records overworld
   * return coordinates (`d.x + 0.5, d.z + 2.5` inside the 3D entrance hall), registers slot metadata
   * on `Worldgen`, teleports `game.player` to the floor's Entrance Chamber `(layout.entry.x, layout.entry.z, y=0)`,
   * clears previous enemies, and populates the cave chambers with floor-scaled real 3D enemies & bosses.
   * Why: Makes entering a dungeon and descending floor-by-floor a seamless real-time 3D cave experience.
   * Benefits:
   * - Enforces Lv 100 minimum entry on all 12 Calamity Dungeons cleanly before teleporting.
   * - Supports both Floor 1 stairwell entry and 10-floor Waystone checkpoint jumps.
   *
   * @param {string} key - Dungeon key.
   * @param {number} [targetFloor=1] - Floor to enter (`1..d.totalFloors`).
   * @returns {{ ok: boolean, floor?: number, reason?: string }}
   */
  enterFloor(key, targetFloor = 1) {
    const g = this.game;
    const d = this.byKey(key);
    if (!d) return { ok: false, reason: 'Unknown dungeon' };
    if (!this.inside && d.sunken && g.player.y > d.h + 1.5) {
      return { ok: false, reason: 'Dive to the entrance.' };
    }
    this.discover(d);

    const reqLevel = d.minLevel ?? (d.calamity ? CALAMITY_MIN_LEVEL : 1);
    const playerLv = g.progress?.level ?? 1;
    if (playerLv < reqLevel) {
      const msg = `${d.calamity ? 'Calamity Seal' : 'Dungeon Ward'}: Minimum Level ${reqLevel} required to enter ${d.name} (you are Lv ${playerLv})!`;
      g.toast(msg);
      return { ok: false, reason: msg };
    }

    const floor = Math.max(1, Math.min(d.totalFloors, Math.floor(targetFloor) || 1));
    if (g.vehicle) g.dismount?.();

    const returnX = this.inside?.key === d.key ? this.inside.returnX : d.x + 0.5;
    const returnZ = this.inside?.key === d.key ? this.inside.returnZ : d.z + 2.5;

    g.gen.registerDungeonSlot(d.slot, { tier: d.tier, totalFloors: d.totalFloors, calamity: !!d.calamity });
    const layout = g.gen.caveFloorLayout(d.slot, floor);

    this.inside = { key: d.key, floor, returnX, returnZ, cleared: false };
    this.needsFloorPopulate = false;
    this.stepCooldown = 1.4;

    // Clear old enemies & projectiles from previous floor / overworld
    for (const e of [...g.enemies]) g.removeEnemy(e);
    if (g.projectiles) g.projectiles.length = 0;

    // Teleport player physically into the 3D cave floor's Entrance Chamber
    g.player.x = layout.entry.x;
    g.player.z = layout.entry.z;
    g.player.y = 0;
    g.player.vy = 0;

    const lv = this.floorLevel(d, floor);
    this.populateFloorEnemies(d, floor, layout, lv);

    g.toast(`${d.name} — Floor ${floor} / ${d.totalFloors} (Monster Lv ${lv})`);
    g.emit('dungeon_floor', { dungeon: d, floor, level: lv });
    return { ok: true, floor, level: lv };
  }

  /**
   * Spawns real 3D creatures & bosses inside the carved chambers of `layout` with stats scaled to `lv`.
   *
   * @param {Object} d - Dungeon descriptor.
   * @param {number} floor - Current floor (`1..d.totalFloors`).
   * @param {Object} layout - Compiled cave floor layout.
   * @param {number} lv - Floor combat level.
   */
  populateFloorEnemies(d, floor, layout, lv) {
    const g = this.game;
    if (!g.rules?.enemies) {
      if (this.inside) this.inside.cleared = true;
      return;
    }
    const seed = (g.seed ?? 1) + numHash(d.key) + floor * 97;
    const pool = TIER_MOBS[Math.min(TIER_MOBS.length - 1, d.tier - 1)];
    const might = mightAt(lv);
    const isFinal = floor === d.totalFloors;
    const isBossFloor = isFinal || floor % 5 === 0;

    // Spawn chamber guardians along the cave rooms
    layout.mobSpots.forEach((spot, idx) => {
      const kind = pool[Math.floor(hash2(idx + 1, floor, seed) * pool.length)];
      const e = g.spawnEnemy(spot.x, spot.z, kind, 0);
      const baseHp = Math.max(18, Math.round(28 * might.hp * (1 + idx * 0.08)));
      e.hp = baseHp;
      e.maxHp = baseHp;
      e.might = Math.max(0.8, Number((might.hit * 0.85).toFixed(2)));
      e.cave = true;
      e.dungeon = {
        key: d.key,
        floor,
        level: lv,
        isBoss: false,
        isFinal: false,
        name: `Floor ${floor} ${LORE[kind]?.name ?? kind}`,
        bonusXp: Math.max(15, Math.round(might.xp * 0.45)),
        bonusCoins: Math.max(3, Math.round((4 + d.tier * 4) * (1 + floor * 0.06))),
      };
    });

    // Spawn Floor Boss / Final Sovereign Boss in the north Boss Chamber
    if (isBossFloor) {
      const bossKind = TIER_BOSS_KINDS[Math.min(TIER_BOSS_KINDS.length - 1, d.tier - 1)];
      const titles = BOSS_TITLES[Math.min(BOSS_TITLES.length - 1, d.tier - 1)];
      const title = titles[Math.floor(hash2(77, floor, seed) * titles.length)];
      const boss = g.spawnEnemy(layout.bossSpot.x, layout.bossSpot.z, bossKind, 0);
      const bossMult = isFinal ? 3.2 : 1.9;
      const bossHp = Math.max(60, Math.round(75 * might.hp * bossMult));
      boss.hp = bossHp;
      boss.maxHp = bossHp;
      boss.might = Math.max(1, Number((might.hit * (isFinal ? 1.35 : 1.15)).toFixed(2)));
      boss.cave = true;
      boss.engaged = 10;
      boss.dungeon = {
        key: d.key,
        floor,
        level: lv + (isFinal ? 10 : 5),
        isBoss: true,
        isFinal,
        name: isFinal ? `${title} · Sovereign of ${d.name}` : `${title} (Floor ${floor} Boss)`,
        bonusXp: Math.max(50, Math.round(might.xp * (isFinal ? 2.5 : 1.2))),
        bonusCoins: Math.max(15, Math.round((18 + d.tier * 14) * (1 + floor * 0.08) * (isFinal ? 2.5 : 1))),
      };
    }
  }

  /** Counts remaining alive dungeon guardians on the current floor. */
  remainingFoes() {
    if (!this.inside) return 0;
    const { key, floor } = this.inside;
    return this.game.enemies.filter((e) => e.hp > 0 && e.dungeon?.key === key && e.dungeon?.floor === floor).length;
  }

  /**
   * Called from `Game.killEnemy(e)` whenever a creature dies. Tracks floor clear progress, awards
   * scaled floor coins/XP, unseals `dungeon_stairs_down`, unlocks 10-floor checkpoints, and awards
   * Dungeon-Exclusive Weapons + physical hoard chest on the Final Floor!
   *
   * @param {Object} e - Slain enemy entity.
   */
  onEnemySlain(e) {
    const info = e?.dungeon;
    if (!info) return;
    const g = this.game;
    if (info.bonusCoins > 0) g.give('coin', info.bonusCoins, true);
    if (info.bonusXp > 0) g.gainXp(info.bonusXp);

    if (!this.inside || this.inside.key !== info.key || this.inside.floor !== info.floor) return;
    const left = this.remainingFoes();
    if (left > 0) return;

    this.inside.cleared = true;
    const d = this.byKey(info.key);
    if (!d) return;

    const prevBest = this.bestFloor[d.key] ?? 0;
    if (info.floor > prevBest) this.bestFloor[d.key] = info.floor;
    g.worldStory?.note?.('dungeon_clear');

    if (info.floor % CHECKPOINT_STEP === 0 && info.floor < d.totalFloors) {
      g.toast(`Checkpoint unlocked! Floor ${info.floor + 1} is now saved on ${d.name}'s Waystone!`);
    }

    if (info.floor >= d.totalFloors) {
      this.claimClearRewards(d);
    } else {
      g.toast(`Floor ${info.floor} cleared! Step onto the Stairs Down in the north chamber to descend to Floor ${info.floor + 1}!`);
    }
  }

  /**
   * Descends from the current floor (`F`) to `Floor F + 1` via `dungeon_stairs_down` once guardians fall.
   *
   * @returns {{ ok: boolean, floor?: number, reason?: string }}
   */
  descendNextFloor() {
    if (!this.inside) return { ok: false, reason: 'Not inside a dungeon' };
    const left = this.remainingFoes();
    if (left > 0) {
      const msg = `Stairs sealed! Defeat the remaining ${left} floor guardian${left === 1 ? '' : 's'} to descend deeper!`;
      this.game.toast(msg);
      return { ok: false, reason: msg };
    }
    const d = this.byKey(this.inside.key);
    if (!d || this.inside.floor >= d.totalFloors) {
      this.game.toast('You have reached the deepest floor! Use the Return Brazier to return to the surface.');
      return { ok: false, reason: 'Deepest floor' };
    }
    return this.enterFloor(d.key, this.inside.floor + 1);
  }

  /**
   * Ascends one floor (`Floor F - 1`) via `dungeon_stairs_up`, or exits to the overworld hall from Floor 1.
   *
   * @returns {boolean} True when moved.
   */
  ascendFloor() {
    if (!this.inside) return false;
    if (this.inside.floor <= 1) return this.exitDungeon();
    return this.enterFloor(this.inside.key, this.inside.floor - 1).ok;
  }

  /**
   * Exits the underground dungeon back into the overworld 3D dungeon structure hall.
   *
   * @returns {boolean} True when exited.
   */
  exitDungeon() {
    if (!this.inside) return false;
    const g = this.game;
    const { key, returnX, returnZ } = this.inside;
    const d = this.byKey(key);
    this.leaveFloor();
    this.stepCooldown = 1.4;

    const rx = d ? d.x + 0.5 : returnX;
    const rz = d ? d.z + 2.5 : returnZ;
    g.player.x = rx;
    g.player.z = rz;
    g.player.y = d?.sunken ? d.h : g.ground(rx, rz);
    g.player.vy = 0;
    g.toast(`Returned to the entrance of ${d?.name ?? 'the dungeon'}.`);
    return true;
  }

  // Out of the floor by any way (the exit, or fainting): its guardians and shots stay behind with it.
  leaveFloor() {
    const g = this.game;
    this.inside = null;
    this.needsFloorPopulate = false;
    for (const e of [...g.enemies]) g.removeEnemy(e);
    if (g.projectiles) g.projectiles.length = 0;
    g.emit('dungeon_floor', { dungeon: null, floor: 0 });
  }

  /**
   * Awards the Dungeon Clear Trophy Bundle — including a guaranteed **Dungeon-Exclusive Weapon**
   * AND spawning a physical high-tier `treasure_chest` in the Final Boss chamber!
   *
   * @param {Object} d - Cleared dungeon descriptor.
   * @returns {{ weaponId: string, weaponName: string, coins: number, xp: number, bars: [string, number], firstClear: boolean }}
   */
  claimClearRewards(d) {
    const g = this.game;
    const tierDef = dungeonTierDef(d.tier);
    const prevClears = this.clears[d.key] ?? 0;
    const firstClear = prevClears === 0;
    this.clears[d.key] = prevClears + 1;
    this.bestFloor[d.key] = d.totalFloors;

    const pool = tierDef.weapons;
    const unowned = pool.find((id) => !g.inv.has(id, 1));
    const weaponId = unowned ?? pool[prevClears % pool.length];
    const weaponName = ITEMS[weaponId]?.name ?? weaponId;

    const depthFactor = (1 + (d.totalFloors - 10) / 50) * (d.calamity ? 2.2 : 1);
    const coins = Math.round(tierDef.reportCoins * (firstClear ? 2.0 : 1.0) * depthFactor);
    const xp = Math.round(xpToNext(Math.max(1, g.progress?.level ?? 1)) * (firstClear ? 1.0 : 0.5) * (1 + d.tier * 0.18));
    const bars = d.tier >= 3 ? ['gold_bar', Math.max(3, d.tier * 2)] : ['silver_bar', Math.max(3, d.tier * 2)];
    const astral = Math.max(1, d.tier + (d.calamity ? 2 : 0));
    const vellum = Math.max(1, Math.ceil(d.tier / 2));

    g.give(weaponId, 1, true);
    g.give('coin', coins, true);
    g.gainXp(xp);
    g.give(bars[0], bars[1], true);
    g.give('astral_thread', astral, true);
    g.give('rune_vellum', vellum, true);
    if (firstClear && g.guild?.next) g.guild.merit += Math.max(1, Math.ceil(tierDef.reportMerit / 2));

    // Place a physical treasure chest in the Boss Chamber for the player to open in 3D!
    const layout = g.gen.caveFloorLayout(d.slot, d.totalFloors);
    g.world.set(layout.hoardSpot.x, layout.hoardSpot.z, { t: 'treasure_chest', tier: Math.min(4, d.tier) });

    g.herald?.(`${d.name} Cleared! Exclusive Weapon: ${weaponName}`);
    g.toast(`🏆 ${d.name} (${d.totalFloors}F) CLEARED! Obtained ${weaponName}, +${astral} ${ITEMS.astral_thread.name}, +${vellum} ${ITEMS.rune_vellum.name}, +${coins} coins!`);
    g.emit('inv');
    g.emit('progress');
    g.emit('dungeon_cleared', { dungeon: d, weaponId, firstClear, coins, xp, bars, astral, vellum });
    return { weaponId, weaponName, coins, xp, bars, astral, vellum, firstClear };
  }

  /**
   * Frame tick: handles overworld proximity discovery, saved-floor enemy restoration, and physical
   * walk-onto-stairs triggers (`dungeon_gate` and `dungeon_stairs_down`).
   *
   * @param {number} dt - Delta seconds.
   */
  tick(dt) {
    const g = this.game;
    if (this.stepCooldown > 0) this.stepCooldown = Math.max(0, this.stepCooldown - dt);

    // Populate floor enemies if loaded from save inside a dungeon floor
    if (this.needsFloorPopulate && this.inside) {
      this.needsFloorPopulate = false;
      const d = this.byKey(this.inside.key);
      if (d) {
        g.gen.registerDungeonSlot(d.slot, { tier: d.tier, totalFloors: d.totalFloors, calamity: !!d.calamity });
        const layout = g.gen.caveFloorLayout(d.slot, this.inside.floor);
        // a save from before regional dungeons had slots of their own can put the player on another
        // dungeon's floors: back to this floor's entrance
        if (Math.abs(g.player.x - layout.ox) > FLOOR_CELL / 2 || Math.abs(g.player.z - layout.oz) > FLOOR_CELL / 2) {
          g.player.x = layout.entry.x;
          g.player.z = layout.entry.z;
          g.player.y = 0;
          g.player.vy = 0;
        }
        if (!this.inside.cleared) this.populateFloorEnemies(d, this.inside.floor, layout, this.floorLevel(d, this.inside.floor));
      }
    }

    // Physical walk-onto-stairs detection (smooth cave descent when stepping onto stairwell tile)
    if (this.stepCooldown <= 0) {
      const tx = Math.floor(g.player.x), tz = Math.floor(g.player.z);
      const underfoot = g.world.get(tx, tz);
      if (underfoot?.t === 'dungeon_gate' && !this.inside) {
        this.stepCooldown = 1.8;
        const d = (underfoot.dungeonKey ? this.byKey(underfoot.dungeonKey) : null) ?? g.gen.dungeonAt(tx, tz);
        if (d) this.enterFloor(d.key, 1);
        return;
      }
      if (underfoot?.t === 'dungeon_stairs_down' && this.inside) {
        this.stepCooldown = 1.8;
        this.descendNextFloor();
        return;
      }
    }

    if (this.inside) return; // skip overworld proximity checks while underground
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.8;
    if (!g.gen?.dungeonsNear) return;
    const p = g.player;
    for (const d of g.gen.dungeonsNear(p.x, p.z, DUNGEON_DISCOVER_RADIUS + 4)) {
      if (Math.hypot(d.x + 0.5 - p.x, d.z + 0.5 - p.z) <= DUNGEON_DISCOVER_RADIUS) {
        this.discover(d);
      }
    }
  }

  /**
   * Returns HUD status text when the player is physically inside an underground dungeon floor, or `null`.
   *
   * @returns {{ title: string, floorText: string, levelText: string, foesLeft: number, calamity: boolean }|null}
   */
  hudStatus() {
    if (!this.inside) return null;
    const d = this.byKey(this.inside.key);
    if (!d) return null;
    const lv = this.floorLevel(d, this.inside.floor);
    const foesLeft = this.remainingFoes();
    return {
      title: d.name,
      floorText: `Floor ${this.inside.floor} / ${d.totalFloors}`,
      levelText: `Lv ${lv}`,
      foesLeft,
      calamity: !!d.calamity,
    };
  }

  /**
   * Produces World Map (`BigMap`) and `Minimap` marker descriptors:
   * - All **4 Known Dungeons** are ALWAYS visible across the entire map!
   * - All **12 Calamity Dungeons (Lv 100+)** are ALWAYS visible across the entire map!
   * - Discovered regional dungeons (including Newly Discovered Uncharted dungeons with `!` badges)
   *   and nearby Guild-managed dungeons within `radius` are also included.
   *
   * @param {number} [cx] - Map center X for regional lookup.
   * @param {number} [cz] - Map center Z for regional lookup.
   * @param {number} [radius=0] - Regional search radius.
   * @returns {Array<{ key: string, x: number, z: number, color: string, label: string, diamond: boolean, priority: boolean, kind: string }>}
   */
  marks(cx, cz, radius = 0) {
    const seen = new Map();
    for (const d of this.knownDungeons()) seen.set(d.key, d);
    for (const d of this.calamityDungeons()) seen.set(d.key, d);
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
      const best = this.bestFloor[d.key] ?? 0;
      const prog = cleared ? ' ✓' : best > 0 ? ` [${best}/${d.totalFloors}F]` : '';

      if (d.calamity) {
        out.push({
          key: d.key,
          x: d.x + 0.5,
          z: d.z + 0.5,
          color: cleared ? '#7fe08a' : '#ff2e55',
          label: `☠ ${d.name} (Lv ${d.minLevel}+ · ${d.totalFloors}F)${prog}`,
          diamond: true,
          priority: false,
          kind: 'calamity',
        });
      } else if (d.known) {
        out.push({
          key: d.key,
          x: d.x + 0.5,
          z: d.z + 0.5,
          color: cleared ? '#7fe08a' : '#5ce1e6',
          label: `⛩ Known: ${d.name} (T${d.tier} · ${d.totalFloors}F)${prog}`,
          diamond: true,
          priority: false,
          kind: 'known',
        });
      } else {
        const color = unreported ? '#ffd24a' : cleared ? '#7fe08a' : d.color;
        const prefix = unreported ? '! Uncharted: ' : cleared ? '✓ ' : '⛩ ';
        const suffix = unreported
          ? ` (T${d.tier} · ${d.totalFloors}F — Report to Guild!)`
          : ` (T${d.tier} · ${d.totalFloors}F)${prog}`;
        out.push({
          key: d.key,
          x: d.x + 0.5,
          z: d.z + 0.5,
          color,
          label: `${prefix}${d.name}${suffix}`,
          diamond: unreported,
          priority: unreported,
          kind: unreported ? 'uncharted' : 'regional',
        });
      }
    }
    return out;
  }
}

export { DUNGEON_TIERS, KNOWN_DUNGEONS, CALAMITY_DUNGEONS, CALAMITY_MIN_LEVEL };
