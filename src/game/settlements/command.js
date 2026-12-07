/**
 * @fileoverview Royal & Heroic Command System — lets a King command NPCs and a Hero command
 * Mercenaries & Adventurers across Emberglade.
 *
 * ## How
 * - Attaches to `Game` as `game.command` (`new CommandSystem(this, save?.command)`).
 * - **King Authority (`game.titles.canCommandNpcs()`)**: Recruits non-hostile settlement NPCs
 *   (villagers, militia, castle guards, knights) into the player's Royal Retinue, keeps them
 *   alive across settlement boundaries, and executes `follow`, `guard`, `attack`, `rally`, and
 *   `dismiss` orders inside `Villagers.tick(dt)` via `tickNpc(v, dt)`.
 * - **Hero Authority (`game.titles.canCommandMercenaries()`)**: Recruits or summons named
 *   Mercenaries (Free Companies) and Adventurers (Guild Enforcers) from the 100-NPC roster
 *   (`game.mercenaries.roster`), can parley active pursuers (below Extreme Bounty), and drives
 *   their formation movement, guarding, and archetype combat (`melee`, `bow`, `magic`) in `tick(dt)`.
 * - Persists allied warband members, active orders, and command statistics via `toJSON()`.
 *
 * ## Why
 * - Transforms the `King` and `Hero` titles from cosmetic/stat badges into active, tactile RPG
 *   leadership mechanics integrated with both open-world combat and the *Path of the Sovereign & Hero*
 *   story questline.
 *
 * ## Benefits
 * - Pure rules module (zero Three.js or DOM imports) — 100% unit-testable under Vitest.
 * - Clean event bus (`'command'`) so the HUD Command Bar, 3D `MercenaryFigures`, and Story UI
 *   react immediately without tight coupling.
 * - Backwards-compatible save serialization for pre-existing worlds.
 *
 * @module game/command
 */

import { floorFor, floorBelow } from '../../world/terrain/floors.js';
import { MYTHICS, WANDERERS, isGreat } from '../creatures/mythics.js';
import { ARCHETYPES, scaleHunterStats } from './mercenaries.js';
import { checkTitleUnlocks } from '../progression/titles.js';
import { EXTREME_AT } from './law.js';

const STEP = { up: 0.55, down: 1.05, height: 1.5 };
const ENEMY_SIZE = (kind) => MYTHICS[kind]?.size ?? 1;

/** Valid tactical orders for commanded NPCs and Mercenary/Adventurer allies. */
export const COMMAND_ORDERS = Object.freeze(['follow', 'guard', 'attack']);

export const NPC_RALLY_RANGE = 28;
export const NPC_ENGAGE_RANGE = 14;
export const NPC_ATTACK_RANGE = 32;
export const ALLY_ENGAGE_RANGE = 18;
export const ALLY_ATTACK_RANGE = 36;
export const CATCHUP_DIST = 42;

const NPC_HELP_TOOLS = {
  hunter: 'hunting_bow',
  smith: 'iron_pickaxe',
  carpenter: 'iron_axe',
  farmer: 'hoe',
  mechanic: 'shovel',
};

const ROYAL_DAMAGE_BOOST = 1.25;
const ALLY_REGEN_RATE = 0.04;
const NPC_REGEN_RATE = 0.05;

/**
 * Manages Royal NPC Retinue commands (King authority) and Hero Warband commands (Hero authority).
 *
 * How: Evaluates title authority via `game.titles`, manages commanded villager flags on
 * `game.villagers.list`, maintains the `this.allies` array of recruited Mercenaries & Guild
 * Adventurers, and ticks their movement/combat each frame.
 * Why: Centralizes all follower and warband rules in one cohesive, serializable controller.
 * Benefits:
 * - Zero interference with hostile bounty pursuit (`game.mercenaries.active`) or normal villager routines.
 * - Automatic story questline and achievement title progression via `game.record()` & `checkTitleUnlocks()`.
 */
export class CommandSystem {
  /**
   * Initializes the CommandSystem from optional saved data.
   *
   * @param {Object} game - Live `Game` instance.
   * @param {Object|null} [saved=null] - Serialized `command` payload from save data.
   */
  constructor(game, saved = null) {
    this.game = game;
    const s = saved && typeof saved === 'object' ? saved : {};
    this.npcOrder = COMMAND_ORDERS.includes(s.npcOrder) ? s.npcOrder : 'follow';
    this.allyOrder = COMMAND_ORDERS.includes(s.allyOrder) ? s.allyOrder : 'follow';
    this.stats = {
      npcCommands: Math.max(0, Math.floor(s.stats?.npcCommands ?? 0)),
      allyCommands: Math.max(0, Math.floor(s.stats?.allyCommands ?? 0)),
      npcsRecruited: Math.max(0, Math.floor(s.stats?.npcsRecruited ?? 0)),
      alliesRecruited: Math.max(0, Math.floor(s.stats?.alliesRecruited ?? 0)),
      allyKills: Math.max(0, Math.floor(s.stats?.allyKills ?? 0)),
    };
    this.allies = [];
    for (const a of Array.isArray(s.allies) ? s.allies : []) {
      const tpl = game.mercenaries?.byId?.get(a?.id);
      if (!tpl || !Number.isFinite(a.x) || !Number.isFinite(a.z)) continue;
      const stats = scaleHunterStats(tpl, game.progress?.level ?? 1, 1);
      const maxHp = Number.isFinite(a.maxHp) && a.maxHp > 0 ? a.maxHp : stats.maxHp;
      this.allies.push({
        ...tpl,
        ally: true,
        lv: Number.isFinite(a.lv) ? a.lv : stats.lv,
        maxHp,
        hp: Math.max(1, Math.min(maxHp, Number.isFinite(a.hp) ? a.hp : maxHp)),
        hit: Number.isFinite(a.hit) ? a.hit : stats.hit,
        speed: Number.isFinite(a.speed) ? a.speed : stats.speed,
        x: a.x,
        z: a.z,
        y: Number.isFinite(a.y) ? a.y : game.ground(a.x, a.z),
        dir: Number.isFinite(a.dir) ? a.dir : 0,
        order: COMMAND_ORDERS.includes(a.order) ? a.order : this.allyOrder,
        guardPos: a.guardPos && Number.isFinite(a.guardPos.x) && Number.isFinite(a.guardPos.z)
          ? { x: a.guardPos.x, z: a.guardPos.z }
          : { x: a.x, z: a.z },
        target: null,
        moving: false,
        cool: 0.4,
        swing: 0,
        draw: 0,
        stun: 0,
        struck: 0,
      });
    }
  }

  /** @returns {boolean} True when the player has an equipped King-authority title. */
  get canCommandNpcs() {
    return !!this.game.titles?.canCommandNpcs?.();
  }

  /** @returns {boolean} True when the player has an equipped Hero-authority title. */
  get canCommandAllies() {
    return !!this.game.titles?.canCommandMercenaries?.();
  }

  /** @returns {number} Max NPCs the player can currently command. */
  get npcCap() {
    return this.game.titles?.npcCommandCap?.() ?? 0;
  }

  /** @returns {number} Max Mercenaries/Adventurers the player can currently command. */
  get allyCap() {
    return this.game.titles?.allyCommandCap?.() ?? 0;
  }

  /** @returns {Array<Object>} All currently commanded settlement NPCs. */
  get commandedNpcs() {
    return (this.game.villagers?.list ?? []).filter((v) => v.commanded);
  }

  // ─── King Authority: NPC Commands ──────────────────────────────────────────

  /**
   * Evaluates whether a specific villager/guard NPC can be recruited under Royal Command.
   *
   * How: Checks King title authority, ensures the NPC is not a sacred/calm story figure (Hesper,
   * Velaris wardens), not a wall-walk archer, not hostile/angry, not already commanded, and that
   * the retinue cap has space.
   * Why: Prevents breaking core story NPCs or exceeding the Royal Retinue cap.
   * Benefits:
   * - Shared validation for both UI button state and direct API calls.
   *
   * @param {Object} v - Villager entity from `game.villagers.list`.
   * @returns {{ ok: boolean, reason?: string }} Validation result.
   */
  canRecruitNpc(v) {
    if (!v) return { ok: false, reason: 'No NPC selected.' };
    if (!this.canCommandNpcs) {
      const hint = this.game.titles?.hasUnlockedAuthority?.('king')
        ? 'Equip your King title in Character Sheet (K → Titles) to command NPCs.'
        : 'Requires the King title (unlock via Path of the Sovereign & Hero) to command NPCs.';
      return { ok: false, reason: hint };
    }
    if (v.calm || v.role === 'wanderer' || v.role === 'exile_broker' || v.role === 'exile_warden') {
      return { ok: false, reason: `${v.name} cannot leave their sacred post.` };
    }
    if (v.archer) return { ok: false, reason: `${v.name} must hold the castle battlements.` };
    if (v.angry > 0 || this.game.law?.hostile?.(v)) {
      return { ok: false, reason: `${v.name} refuses to obey while hostile.` };
    }
    if (v.commanded) return { ok: false, reason: `${v.name} is already under your command.` };
    if (this.commandedNpcs.length >= this.npcCap) {
      return { ok: false, reason: `Royal Retinue full (${this.npcCap}/${this.npcCap}). Dismiss an NPC first.` };
    }
    return { ok: true };
  }

  /**
   * Recruits an eligible settlement NPC or guard into the King's Royal Retinue.
   *
   * How: Validates via `canRecruitNpc`, sets `v.commanded = true` and `v.commandOrder`, clears
   * conflicting routine state, records the event for story quests/titles, and emits `'command'`.
   * Why: Lets a crowned King bring villagers, militia, and knights on adventures or into battle.
   * Benefits:
   * - Instant feedback toast and HUD refresh via `'command'`.
   *
   * @param {Object} v - Villager entity to recruit.
   * @param {boolean} [silent=false] - Suppresses per-NPC toast when bulk-rallying.
   * @returns {boolean} True if recruited.
   */
  recruitNpc(v, silent = false) {
    const check = this.canRecruitNpc(v);
    if (!check.ok) {
      if (!silent && check.reason) this.game.toast?.(check.reason);
      return false;
    }
    v.commanded = true;
    v.commandOrder = this.npcOrder;
    v.guardPos = { x: this.game.player.x, z: this.game.player.z };
    v.commandTarget = null;
    v.path = null;
    v.task = null;
    v.asleep = false;
    v.doing = 'Serving the Crown';
    if (!v.maxHp) v.maxHp = v.hp ?? 6;
    this.stats.npcsRecruited += 1;
    this.game.record?.('command:recruit_npc');
    checkTitleUnlocks(this.game);
    if (!silent) {
      this.game.toast?.(`👑 ${v.name} kneels and joins your Royal Retinue (${this.commandedNpcs.length}/${this.npcCap})`);
    }
    this.game.emit?.('command', { kind: 'npc_recruit', npc: v });
    return true;
  }

  /**
   * Releases a commanded NPC back to their home settlement and daily routine.
   *
   * @param {Object|string} vOrId - Villager entity or villager id.
   * @returns {boolean} True if dismissed.
   */
  dismissNpc(vOrId) {
    const v = typeof vOrId === 'string'
      ? (this.game.villagers?.list ?? []).find((u) => u.id === vOrId)
      : vOrId;
    if (!v || !v.commanded) return false;
    v.commanded = false;
    v.commandOrder = null;
    v.commandTarget = null;
    v.guardPos = null;
    v.doing = null;
    v.tool = null;
    this.game.toast?.(`${v.name} bows and returns to ${v.village ?? 'their home'}.`);
    this.game.emit?.('command', { kind: 'npc_dismiss', npc: v });
    return true;
  }

  /**
   * Releases all currently commanded NPCs.
   *
   * @returns {number} Number of NPCs dismissed.
   */
  dismissAllNpcs() {
    const list = this.commandedNpcs;
    if (!list.length) return 0;
    for (const v of list) {
      v.commanded = false;
      v.commandOrder = null;
      v.commandTarget = null;
      v.guardPos = null;
      v.doing = null;
      v.tool = null;
    }
    this.game.toast?.(`👑 Dismissed ${list.length} Royal Retinue NPC${list.length === 1 ? '' : 's'}.`);
    this.game.emit?.('command', { kind: 'npc_dismiss_all', count: list.length });
    return list.length;
  }

  /**
   * Issues a Royal Decree (`'follow'`, `'guard'`, or `'attack'`) to all commanded NPCs.
   * If no NPCs are currently commanded, automatically rallies eligible nearby NPCs first.
   *
   * How: Verifies King authority, recruits nearby NPCs when the retinue is empty, updates every
   * commanded NPC's `commandOrder`, `guardPos`, and optional `commandTarget`, increments command
   * stats, and triggers story/title unlock checks.
   * Why: Makes issuing orders from the HUD Command Bar instant and effortless even on first click.
   * Benefits:
   * - Single unified order method for HUD buttons, dialogue actions, and unit tests.
   *
   * @param {'follow'|'guard'|'attack'} order - Tactical order to issue.
   * @param {Object|null} [target=null] - Optional specific enemy target for `'attack'`.
   * @returns {boolean} True if the order was executed.
   */
  orderNpcs(order, target = null) {
    if (!this.canCommandNpcs) {
      const hint = this.game.titles?.hasUnlockedAuthority?.('king')
        ? 'Equip your King title in Character Sheet (K → Titles) to command NPCs.'
        : 'Earn and equip the King title to command NPCs.';
      this.game.toast?.(hint);
      return false;
    }
    if (!COMMAND_ORDERS.includes(order)) return false;

    if (this.commandedNpcs.length === 0) {
      this.rallyNearbyNpcs(true);
    }
    const list = this.commandedNpcs;
    if (!list.length) {
      this.game.toast?.('👑 No eligible NPCs nearby to command. Visit a village or castle!');
      return false;
    }

    this.npcOrder = order;
    const p = this.game.player;
    const foe = order === 'attack' ? (target ?? this.nearestEnemy(p.x, p.z, NPC_ATTACK_RANGE)) : null;
    for (const v of list) {
      v.commandOrder = order;
      if (order === 'guard') v.guardPos = { x: p.x, z: p.z };
      v.commandTarget = foe;
      v.doing = order === 'follow' ? 'Following the King' : order === 'guard' ? 'Guarding position' : 'Charging for the Crown';
    }
    this.stats.npcCommands += 1;
    this.game.record?.('command:npc_order');
    checkTitleUnlocks(this.game);
    const label = order === 'follow' ? 'Follow me!' : order === 'guard' ? 'Hold and guard this ground!' : 'Attack the enemy!';
    this.game.toast?.(`👑 Royal Decree (${list.length} NPC${list.length === 1 ? '' : 's'}): "${label}"`);
    this.game.emit?.('command', { kind: 'npc_order', order, count: list.length });
    return true;
  }

  /**
   * Rallies eligible nearby NPCs (within `NPC_RALLY_RANGE`) into the King's Royal Retinue up to
   * `npcCap`, prioritizing guards and skilled villagers closest to the player.
   *
   * @param {boolean} [silent=false] - Suppresses summary toast when called internally.
   * @returns {number} Number of newly recruited NPCs.
   */
  rallyNearbyNpcs(silent = false) {
    if (!this.canCommandNpcs) {
      if (!silent) {
        this.game.toast?.(this.game.titles?.hasUnlockedAuthority?.('king')
          ? 'Equip your King title to rally NPCs.'
          : 'Earn and equip the King title to rally NPCs.');
      }
      return 0;
    }
    const p = this.game.player;
    const candidates = (this.game.villagers?.list ?? [])
      .filter((v) => !v.commanded && this.canRecruitNpc(v).ok && Math.hypot(v.x - p.x, v.z - p.z) <= NPC_RALLY_RANGE)
      .sort((a, b) => {
        const scoreA = (a.guard ? -10 : 0) + Math.hypot(a.x - p.x, a.z - p.z);
        const scoreB = (b.guard ? -10 : 0) + Math.hypot(b.x - p.x, b.z - p.z);
        return scoreA - scoreB;
      });
    let added = 0;
    for (const v of candidates) {
      if (this.commandedNpcs.length >= this.npcCap) break;
      if (this.recruitNpc(v, true)) added++;
    }
    if (!silent) {
      if (added > 0) {
        this.game.toast?.(`👑 Royal Rally! ${added} NPC${added === 1 ? '' : 's'} answered your call (${this.commandedNpcs.length}/${this.npcCap}).`);
      } else if (this.commandedNpcs.length >= this.npcCap) {
        this.game.toast?.(`👑 Royal Retinue is already at full strength (${this.npcCap}/${this.npcCap}).`);
      } else {
        this.game.toast?.('👑 No nearby NPCs available to rally.');
      }
    }
    return added;
  }

  /**
   * Advances one commanded NPC's movement, formation, and combat AI for a single simulation frame.
   *
   * How: Called from `Villagers.tick(dt)` whenever `v.commanded` is true. Evaluates enemy targets
   * within order-appropriate range, executes melee or hunter-bow strikes with the Royal Command
   * damage boost, and moves in formation around the player (`follow`) or their `guardPos` (`guard`).
   * Why: Keeps commanded NPC behavior clean and decoupled from regular villager daily routines.
   * Benefits:
   * - Commanded NPCs never flee from threats and actively protect the King.
   * - Smooth catch-up teleport if the King rides a fast mount or vehicle.
   *
   * @param {Object} v - Commanded villager entity.
   * @param {number} dt - Frame delta time in seconds.
   */
  tickNpc(v, dt) {
    const g = this.game, p = g.player;
    const villagers = g.villagers;
    v.cool = Math.max(0, (v.cool ?? 0) - dt);
    if (v.stun > 0) {
      v.stun -= dt;
      return;
    }

    const order = v.commandOrder ?? this.npcOrder ?? 'follow';
    const anchor = order === 'guard' && v.guardPos ? v.guardPos : p;
    const watchRange = order === 'attack' ? NPC_ATTACK_RANGE : NPC_ENGAGE_RANGE;

    let foe = v.commandTarget && v.commandTarget.hp > 0 && g.enemies.includes(v.commandTarget) ? v.commandTarget : null;
    if (!foe) {
      foe = this.nearestEnemy(anchor.x, anchor.z, watchRange);
      v.commandTarget = foe;
    }

    if (foe) {
      const tool = v.guard ? null : (NPC_HELP_TOOLS[v.role] ?? 'iron_sword');
      const bow = tool === 'hunting_bow';
      v.tool = tool;
      v.doing = `Fighting ${foe.kind}`;
      const dx = foe.x - v.x, dz = foe.z - v.z, d = Math.hypot(dx, dz) || 0.001;
      v.dir = Math.atan2(dx, dz);
      const keep = bow ? 6.5 : 1.3 + Math.max(0, ENEMY_SIZE(foe.kind) - 1) * 0.9;
      if (d > keep) {
        villagers.stepToward(v, foe.x, foe.z, Math.min(d - keep + 0.2, dt * 3.0), true);
      }
      const vy = v.y ?? g.ground(v.x, v.z);
      if (v.cool <= 0 && g.canSee(v.x, vy + 1, v.z, foe.x, foe.y + 1, foe.z)) {
        const baseHit = v.hit ?? (v.guard ? 4 : 2.5);
        const dmg = baseHit * ROYAL_DAMAGE_BOOST;
        if (bow && d < 14) {
          v.cool = 1.6;
          g.looseArrow({ x: v.x + Math.sin(v.dir) * 0.4, y: vy + 1.35, z: v.z + Math.cos(v.dir) * 0.4 }, foe, dmg);
        } else if (!bow && d <= keep + 0.45) {
          v.cool = 0.85;
          v.swing = 0.32;
          this.damageEnemy(foe, dmg, 'guard');
        }
      }
      return;
    }

    // Out of combat: slowly regenerate HP
    const maxHp = v.maxHp ?? 6;
    if (v.hp < maxHp) v.hp = Math.min(maxHp, v.hp + maxHp * NPC_REGEN_RATE * dt);

    const list = this.commandedNpcs;
    const slotIdx = Math.max(0, list.indexOf(v));
    const slotAngle = (slotIdx / Math.max(1, list.length)) * Math.PI * 2 + 0.6;
    const radius = order === 'guard' ? 2.2 : 2.8;
    const gx = anchor.x + Math.cos(slotAngle) * radius;
    const gz = anchor.z + Math.sin(slotAngle) * radius;
    const dist = Math.hypot(gx - v.x, gz - v.z);

    if (order !== 'guard' && dist > CATCHUP_DIST) {
      const spot = this.findSpotNear(p.x, p.z, 2.5, 6);
      if (spot) {
        v.x = spot.x;
        v.y = spot.y;
        v.z = spot.z;
      }
      return;
    }
    if (dist > 0.9) {
      villagers.stepToward(v, gx, gz, Math.min(dist, dt * 2.9), true);
    } else {
      v.dir = Math.atan2(p.x - v.x, p.z - v.z);
    }
  }

  // ─── Hero Authority: Mercenary & Adventurer Commands ───────────────────────

  /**
   * Evaluates whether a Mercenary or Guild Adventurer can be recruited into the Hero's Warband.
   *
   * @param {Object|string} hunterOrId - Hunter template/instance or hunter ID from `game.mercenaries.roster`.
   * @returns {{ ok: boolean, reason?: string, template?: Object }} Validation result.
   */
  canRecruitAlly(hunterOrId) {
    if (!this.canCommandAllies) {
      const hint = this.game.titles?.hasUnlockedAuthority?.('hero')
        ? 'Equip your Hero title in Character Sheet (K → Titles) to command Mercenaries & Adventurers.'
        : 'Requires the Hero title (unlock via Path of the Sovereign & Hero) to command Mercenaries & Adventurers.';
      return { ok: false, reason: hint };
    }
    const id = typeof hunterOrId === 'string' ? hunterOrId : hunterOrId?.id;
    const tpl = id ? this.game.mercenaries?.byId?.get(id) : null;
    if (!tpl) return { ok: false, reason: 'Unknown Mercenary or Adventurer.' };
    if (this.allies.some((a) => a.id === tpl.id)) {
      return { ok: false, reason: `${tpl.shortName} is already in your Hero Warband.` };
    }
    if (this.allies.length >= this.allyCap) {
      return { ok: false, reason: `Hero Warband full (${this.allyCap}/${this.allyCap}). Dismiss an ally first.` };
    }
    return { ok: true, template: tpl };
  }

  /**
   * Recruits a Mercenary or Adventurers' Guild Enforcer from the 100-NPC roster into the Hero's Warband.
   *
   * How: Validates Hero authority and cap, removes the hunter from `game.mercenaries.active` if
   * they were pursuing (below Extreme Bounty), scales stats via `scaleHunterStats`, places them on
   * walkable ground near the player, records the story/title event, and emits `'command'`.
   * Why: Gives the Hero title real command over both Free-Company Mercenaries and Guild Adventurers.
   * Benefits:
   * - Reuses the full 100-NPC roster (armor themes, weapons, titles, archetypes) as live allies!
   *
   * @param {Object|string} hunterOrId - Hunter template, active hunter, or hunter ID.
   * @returns {Object|null} The recruited ally instance, or `null` if rejected.
   */
  recruitAlly(hunterOrId) {
    const check = this.canRecruitAlly(hunterOrId);
    if (!check.ok) {
      if (check.reason) this.game.toast?.(check.reason);
      return null;
    }
    const g = this.game, p = g.player, tpl = check.template;

    // If this hunter is currently pursuing the player, parley them onto our side (unless Extreme Bounty)
    const activeIdx = (g.mercenaries?.active ?? []).findIndex((h) => h.id === tpl.id);
    let startPos = null;
    if (activeIdx >= 0) {
      if ((g.law?.bountyLevel ?? 0) >= EXTREME_AT) {
        g.toast?.(`⚔ ${tpl.shortName} refuses to parley under an Extreme Bounty Decree!`);
        return null;
      }
      const [swayed] = g.mercenaries.active.splice(activeIdx, 1);
      startPos = { x: swayed.x, y: swayed.y, z: swayed.z };
      g.emit?.('hunter', { state: 'parleyed', hunter: swayed });
    }

    const spot = startPos ?? this.findSpotNear(p.x, p.z, 3, 8) ?? { x: p.x + 2, y: p.y, z: p.z + 2 };
    const stats = scaleHunterStats(tpl, g.progress?.level ?? 1, 1);
    const ally = {
      ...tpl,
      ...stats,
      ally: true,
      hp: stats.maxHp,
      x: spot.x,
      y: spot.y,
      z: spot.z,
      dir: Math.atan2(p.x - spot.x, p.z - spot.z),
      order: this.allyOrder,
      guardPos: { x: p.x, z: p.z },
      target: null,
      moving: false,
      cool: 0.4,
      swing: 0,
      draw: 0,
      stun: 0,
      struck: 0,
    };
    this.allies.push(ally);
    g.mercenaries?.discovered?.add(ally.id);
    this.stats.alliesRecruited += 1;
    g.record?.('command:recruit_ally');
    checkTitleUnlocks(g);
    const kindTag = ally.faction === 'guild' ? `Adventurer (Guild ${ally.guildRank})` : `Mercenary (Tier ${ally.tier})`;
    g.toast?.(`⚔ ${ally.shortName}, ${ally.title} [${kindTag}] joined your Warband (${this.allies.length}/${this.allyCap})!`);
    g.emit?.('command', { kind: 'ally_recruit', ally });
    return ally;
  }

  /**
   * Summons a matching-tier Mercenary (`'mercenary'`) or Guild Adventurer (`'guild'`) from the
   * 100-NPC roster to fight alongside the Hero.
   *
   * How: Filters out already-recruited allies and active Extreme Bounty hunters, prefers matching
   * `faction`, favors discovered or level-appropriate candidates, and calls `recruitAlly()`.
   * Why: Lets the player call a Mercenary or Adventurer with one click from the HUD Command Bar.
   * Benefits:
   * - Instant gratification without hunting through a 100-entry roster menu.
   *
   * @param {'mercenary'|'guild'|null} [faction=null] - Desired faction, or `null` for either.
   * @returns {Object|null} The summoned ally, or `null`.
   */
  summonAlly(faction = null) {
    if (!this.canCommandAllies) {
      this.game.toast?.(this.game.titles?.hasUnlockedAuthority?.('hero')
        ? 'Equip your Hero title in Character Sheet (K → Titles) to summon Mercenaries & Adventurers.'
        : 'Earn and equip the Hero title to command Mercenaries & Adventurers.');
      return null;
    }
    if (this.allies.length >= this.allyCap) {
      this.game.toast?.(`⚔ Hero Warband full (${this.allyCap}/${this.allyCap}). Dismiss an ally first.`);
      return null;
    }
    const roster = this.game.mercenaries?.roster ?? [];
    const taken = new Set(this.allies.map((a) => a.id));
    const pLv = this.game.progress?.level ?? 1;
    const pool = roster.filter((h) => !taken.has(h.id) && (!faction || h.faction === faction));
    if (!pool.length) return null;

    pool.sort((a, b) => {
      const aDisc = this.game.mercenaries?.isDiscovered?.(a.id) ? 1 : 0;
      const bDisc = this.game.mercenaries?.isDiscovered?.(b.id) ? 1 : 0;
      if (aDisc !== bDisc) return bDisc - aDisc;
      const aStats = scaleHunterStats(a, pLv, 1);
      const bStats = scaleHunterStats(b, pLv, 1);
      return Math.abs(aStats.lv - pLv) - Math.abs(bStats.lv - pLv);
    });
    return this.recruitAlly(pool[0]);
  }

  /**
   * Dismisses one allied Mercenary or Adventurer from the Hero's Warband.
   *
   * @param {string} id - Ally hunter ID.
   * @returns {boolean} True if dismissed.
   */
  dismissAlly(id) {
    const idx = this.allies.findIndex((a) => a.id === id);
    if (idx < 0) return false;
    const [removed] = this.allies.splice(idx, 1);
    this.game.toast?.(`⚔ ${removed.shortName} departs your Warband.`);
    this.game.emit?.('command', { kind: 'ally_dismiss', ally: removed });
    return true;
  }

  /**
   * Dismisses all allied Mercenaries & Adventurers.
   *
   * @returns {number} Number of allies dismissed.
   */
  dismissAllAllies() {
    const count = this.allies.length;
    if (!count) return 0;
    this.allies = [];
    this.game.toast?.(`⚔ Disbanded Hero Warband (${count} companion${count === 1 ? '' : 's'}).`);
    this.game.emit?.('command', { kind: 'ally_dismiss_all', count });
    return count;
  }

  /**
   * Issues a Warband Order (`'follow'`, `'guard'`, or `'attack'`) to all commanded Mercenaries &
   * Adventurers. Automatically summons 1 companion if the warband is empty.
   *
   * @param {'follow'|'guard'|'attack'} order - Tactical order.
   * @param {Object|null} [target=null] - Optional target enemy for `'attack'`.
   * @returns {boolean} True if executed.
   */
  orderAllies(order, target = null) {
    if (!this.canCommandAllies) {
      this.game.toast?.(this.game.titles?.hasUnlockedAuthority?.('hero')
        ? 'Equip your Hero title in Character Sheet (K → Titles) to command Mercenaries & Adventurers.'
        : 'Earn and equip the Hero title to command Mercenaries & Adventurers.');
      return false;
    }
    if (!COMMAND_ORDERS.includes(order)) return false;

    if (this.allies.length === 0) {
      this.summonAlly(null);
    }
    if (this.allies.length === 0) return false;

    this.allyOrder = order;
    const p = this.game.player;
    const foe = order === 'attack' ? (target ?? this.nearestEnemy(p.x, p.z, ALLY_ATTACK_RANGE)) : null;
    for (const a of this.allies) {
      a.order = order;
      if (order === 'guard') a.guardPos = { x: p.x, z: p.z };
      a.target = foe;
    }
    this.stats.allyCommands += 1;
    this.game.record?.('command:ally_order');
    checkTitleUnlocks(this.game);
    const label = order === 'follow' ? 'Form up on me!' : order === 'guard' ? 'Hold this position!' : 'Charge!';
    this.game.toast?.(`⚔ Warband Order (${this.allies.length}): "${label}"`);
    this.game.emit?.('command', { kind: 'ally_order', order, count: this.allies.length });
    return true;
  }

  /**
   * Advances all commanded Mercenaries & Adventurers in `this.allies` each simulation frame.
   *
   * How: Updates footing height, cooldowns, and regeneration; locates hostile targets according to
   * each ally's active order; executes archetype combat (`melee`, `bow`, `magic`); and maintains
   * formation around the Hero or their `guardPos`.
   * Why: Brings the Hero's Warband to life in combat against monsters, bosses, and the Twelve.
   * Benefits:
   * - O(allies <= 5) per frame with authentic archetype positioning and ranged/melee attacks.
   *
   * @param {number} dt - Frame delta time in seconds.
   */
  tick(dt) {
    if (!this.allies.length) return;
    const g = this.game, p = g.player;

    for (let i = 0; i < this.allies.length; i++) {
      const a = this.allies[i];
      const arch = ARCHETYPES[a.archetype] ?? ARCHETYPES.vanguard;
      const here = g.gen.tile(Math.floor(a.x), Math.floor(a.z));
      a.y = floorFor(here, a.y ?? here.h, { up: STEP.up, down: 3.05, height: STEP.height }) ?? floorBelow(here, a.y ?? here.h);
      a.moving = false;
      a.swing = Math.max(0, (a.swing ?? 0) - dt);
      a.cool = Math.max(0, (a.cool ?? 0) - dt);
      if (a.stun > 0) {
        a.stun -= dt;
        a.draw = Math.max(0, (a.draw ?? 0) - dt * 3);
        continue;
      }

      const order = a.order ?? this.allyOrder ?? 'follow';
      const anchor = order === 'guard' && a.guardPos ? a.guardPos : p;
      const watchRange = order === 'attack' ? ALLY_ATTACK_RANGE : ALLY_ENGAGE_RANGE;

      let foe = a.target && a.target.hp > 0 && g.enemies.includes(a.target) ? a.target : null;
      if (!foe) {
        foe = this.nearestEnemy(anchor.x, anchor.z, watchRange);
        a.target = foe;
      }

      if (foe) {
        const dx = foe.x - a.x, dz = foe.z - a.z, d = Math.hypot(dx, dz) || 0.001;
        a.dir = Math.atan2(dx, dz);
        const ranged = arch.style === 'bow' || arch.style === 'magic';
        const keep = ranged ? (arch.keep ?? 9) : 1.5 + Math.max(0, ENEMY_SIZE(foe.kind) - 1) * 0.9;
        if (d > keep) {
          this.stepEntity(a, foe.x, foe.z, Math.min(d - keep + 0.25, dt * (a.speed ?? 3.1)));
        }
        const ay = a.y ?? g.ground(a.x, a.z);
        if (ranged) {
          const reload = arch.reload ?? 1.7;
          a.draw = arch.style === 'bow' ? Math.max(0, Math.min(1, 1 - a.cool / reload)) : 0;
          if (d <= (arch.range ?? 15) && a.cool <= 0 && g.canSee(a.x, ay + 1.3, a.z, foe.x, foe.y + 0.8, foe.z)) {
            a.cool = reload;
            a.draw = 0;
            a.swing = arch.style === 'magic' ? 0.35 : 0;
            g.looseArrow({ x: a.x + Math.sin(a.dir) * 0.45, y: ay + 1.35, z: a.z + Math.cos(a.dir) * 0.45 }, foe, a.hit);
          }
        } else if (d <= keep + 0.5 && a.cool <= 0 && g.canSee(a.x, ay + 1, a.z, foe.x, foe.y + 1, foe.z)) {
          a.cool = 0.9;
          a.swing = 0.32;
          const killed = this.damageEnemy(foe, a.hit, 'ally');
          if (killed) this.stats.allyKills += 1;
        }
        continue;
      }

      a.draw = Math.max(0, (a.draw ?? 0) - dt * 3);
      if (a.hp < a.maxHp) a.hp = Math.min(a.maxHp, a.hp + a.maxHp * ALLY_REGEN_RATE * dt);

      const slotAngle = (i / Math.max(1, this.allies.length)) * Math.PI * 2 - 0.5;
      const radius = order === 'guard' ? 2.6 : 3.4;
      const gx = anchor.x + Math.cos(slotAngle) * radius;
      const gz = anchor.z + Math.sin(slotAngle) * radius;
      const dist = Math.hypot(gx - a.x, gz - a.z);

      if (order !== 'guard' && dist > CATCHUP_DIST) {
        const spot = this.findSpotNear(p.x, p.z, 2.5, 6);
        if (spot) {
          a.x = spot.x;
          a.y = spot.y;
          a.z = spot.z;
        }
        continue;
      }
      if (dist > 0.95) {
        this.stepEntity(a, gx, gz, Math.min(dist, dt * (a.speed ?? 3.1)));
      } else {
        a.dir = Math.atan2(p.x - a.x, p.z - a.z);
      }
    }
  }

  // ─── Shared Helpers ────────────────────────────────────────────────────────

  /**
   * Finds the nearest live hostile enemy within `maxDist` of `(x, z)`.
   *
   * @param {number} x - Origin X.
   * @param {number} z - Origin Z.
   * @param {number} maxDist - Search radius in tiles.
   * @returns {Object|null} Nearest enemy or `null`.
   */
  nearestEnemy(x, z, maxDist) {
    let best = null, bestD = maxDist;
    for (const e of this.game.enemies ?? []) {
      if (e.hp <= 0) continue;
      const d = Math.hypot(e.x - x, e.z - z);
      if (d < bestD) {
        best = e;
        bestD = d;
      }
    }
    return best;
  }

  /**
   * Deals damage to an enemy on behalf of a commanded NPC or allied Mercenary/Adventurer.
   *
   * @param {Object} foe - Target enemy in `game.enemies`.
   * @param {number} rawDamage - Unscaled damage amount.
   * @param {string} source - Hit event tag (`'guard'` or `'ally'`).
   * @returns {boolean} True if the enemy was slain.
   */
  damageEnemy(foe, rawDamage, source = 'ally') {
    const g = this.game;
    const great = isGreat((MYTHICS[foe.kind] ?? WANDERERS[foe.kind])?.tier);
    const dmg = Math.max(0.5, rawDamage * (great ? 0.45 : 1));
    foe.hp -= dmg;
    foe.struck = (foe.struck ?? 0) + 1;
    foe.stun = Math.max(foe.stun ?? 0, 0.22);
    g.emit?.('hit', { x: Math.floor(foe.x), z: Math.floor(foe.z), object: source, destroyed: foe.hp <= 0 });
    if (foe.hp <= 0) {
      g.removeEnemy(foe);
      return true;
    }
    return false;
  }

  /**
   * Moves an allied entity one step toward `(gx, gz)` avoiding water, lava, and obstacles.
   *
   * @param {Object} ent - Ally entity with `x, y, z, dir`.
   * @param {number} gx - Goal X.
   * @param {number} gz - Goal Z.
   * @param {number} step - Distance to travel this tick.
   * @returns {boolean} True when moved.
   */
  stepEntity(ent, gx, gz, step) {
    const g = this.game;
    const a = Math.atan2(gz - ent.z, gx - ent.x);
    for (const turn of [0, 0.65, -0.65, 1.3, -1.3]) {
      const ux = Math.cos(a + turn), uz = Math.sin(a + turn);
      const nx = ent.x + ux * step, nz = ent.z + uz * step;
      const tile = g.gen.tile(Math.floor(nx), Math.floor(nz));
      if (tile.water || tile.lava) continue;
      const floor = floorFor(tile, ent.y ?? g.ground(ent.x, ent.z), STEP);
      if (floor === null || g.blocked(nx, nz, 0.28, true, ent.y)) continue;
      ent.dir = Math.atan2(ux, uz);
      ent.x = nx;
      ent.z = nz;
      ent.y = floor;
      ent.moving = true;
      return true;
    }
    return false;
  }

  /**
   * Finds a walkable, dry, non-lava tile near `(cx, cz)` between `minR` and `maxR`.
   *
   * @param {number} cx - Center X.
   * @param {number} cz - Center Z.
   * @param {number} [minR=2.5] - Minimum radius.
   * @param {number} [maxR=7] - Maximum radius.
   * @returns {{ x: number, y: number, z: number }|null} Walkable coordinates, or `null`.
   */
  findSpotNear(cx, cz, minR = 2.5, maxR = 7) {
    const g = this.game;
    for (const r of [minR, (minR + maxR) * 0.5, maxR]) {
      for (let k = 0; k < 12; k++) {
        const ang = (k / 12) * Math.PI * 2;
        const x = Math.floor(cx + Math.cos(ang) * r) + 0.5;
        const z = Math.floor(cz + Math.sin(ang) * r) + 0.5;
        const tile = g.gen.tile(Math.floor(x), Math.floor(z));
        if (tile.water || tile.lava) continue;
        if (g.blocked(x, z, 0.3, true, tile.h)) continue;
        return { x, y: tile.h, z };
      }
    }
    return null;
  }

  /**
   * Serializes the CommandSystem state for world saves.
   *
   * @returns {Object} Save-safe plain object.
   */
  toJSON() {
    return {
      npcOrder: this.npcOrder,
      allyOrder: this.allyOrder,
      stats: { ...this.stats },
      allies: this.allies.map((a) => ({
        id: a.id,
        x: a.x,
        y: a.y,
        z: a.z,
        dir: a.dir,
        lv: a.lv,
        hp: a.hp,
        maxHp: a.maxHp,
        hit: a.hit,
        speed: a.speed,
        order: a.order,
        guardPos: a.guardPos,
      })),
    };
  }
}
