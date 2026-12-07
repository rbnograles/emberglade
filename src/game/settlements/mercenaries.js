/**
 * AC Odyssey-inspired 100-NPC Mercenaries & Adventurers' Guild Enforcers bounty hunting system.
 *
 * How: Uses `buildHundredHunters(seed, ARCHETYPES)` from `mercenaries-data.js` to instantiate a
 * deterministic world roster of 100 unique named hunters (70 Free-Company Mercenaries across
 * Tiers 9..1 and 30 Adventurers' Guild Enforcers across Ranks E..EX), each with a unique displayed
 * Title, lore bio, custom 7-piece armor theme, voxel weapon, 1–2 executable signature combat
 * skills (`HUNTER_SKILLS`), and non-conflicting strengths/weaknesses. Whenever crimes occur across
 * castles, villages, or ports (`game.law`), hunters dynamically scale, spawn on nearby dry ground,
 * track the player across the open world, cast their signature skills in combat, and unlock
 * player-earnable Mercenary Titles (`checkTitleUnlocks`) upon defeat.
 * Why: Upgrades Emberglade's outlaw hunt from a small squad into a deep, AC Odyssey-scale 100-NPC
 * hierarchy where every rival looks, dresses, fights, and reads like a distinct character.
 * Benefits:
 * - Pure rules module (zero Three.js or DOM imports) — 100% unit-testable under Vitest.
 * - Real executable hunter skills (Bull Rush, Fire Volley, Shadow Step, Battle Elixir, Guild Judgment, etc.).
 * - Full serialization of active pursuers, defeated roster, discovered hunters, and Guild kill count.
 *
 * @module game/mercenaries
 */
import { mightAt } from './garrison.js';
import { floorFor, floorBelow } from '../../world/terrain/floors.js';
import { OBJECTS } from '../../world/features/objects.js';
import { ITEMS } from '../equipment/items.js';
import { SEEN, MAX_BOUNTY } from './law.js';
import { checkTitleUnlocks } from '../progression/titles.js';
import { buildMercenaryDefeatAnnouncement } from '../progression/announcements.js';
import { inExileSanctuary } from '../../world/settlements/exile-city.js';
import { hash2 } from '../../core/noise.js';
import { regionByShare, regionCells } from '../../world/geography/region-map.js';
import { MAX_LEVEL, flatXpToNext as xpToNext, killXp } from '../progression/progress.js'; // hunters level on the old flat climb: they earn by the tier, not by level
import { MYTHICS, WANDERERS, DENIZENS, isGreat } from '../creatures/mythics.js';
import { regionOf } from '../../world/geography/regions.js';
import {
  HUNTER_SKILLS,
  ARMOR_THEMES,
  STRENGTHS,
  WEAKNESSES,
  STORY_LINKS,
  hunterRarity,
  buildHundredHunters,
} from './mercenaries-data.js';

export { HUNTER_SKILLS, ARMOR_THEMES, STRENGTHS, WEAKNESSES, STORY_LINKS, hunterRarity };

const STEP = { up: 0.55, down: 1.05, height: 1.5 };
const GREAT_SPECS = { ...MYTHICS, ...WANDERERS, ...DENIZENS };

/**
 * Exact number of Mercenaries & Guild Enforcers dispatched to hunt the player at each Red Helmet
 * Bounty Level (`0..8`):
 * - `0`: 0 · `1`: 1 · `2`: 2 · `3`: 3 · `4`: 6 · `5`: 12 · `6`: 24 · `7`: 50 · `8`: ALL living hunters.
 */
export const BOUNTY_HUNTER_COUNTS = Object.freeze({
  0: 0,
  1: 1,
  2: 2,
  3: 3,
  4: 6,
  5: 12,
  6: 24,
  7: 50,
  8: Infinity,
});

/**
 * Resolves how many hunters actively pursue the player at a given Red Helmet level.
 *
 * @param {number} bountyLevel - Red Helmet level (`0..8`).
 * @param {number} [totalAvailable=100] - Living/undefeated hunters available in the roster.
 * @returns {number} Target simultaneous pursuing hunter count.
 */
export function wantedHunterCount(bountyLevel, totalAvailable = 100) {
  const lv = Math.max(0, Math.min(MAX_BOUNTY, Math.floor(bountyLevel ?? 0)));
  const raw = BOUNTY_HUNTER_COUNTS[lv] ?? 0;
  return raw === Infinity ? totalAvailable : Math.min(totalAvailable, raw);
}

export const DISPATCH_DELAY = 3.5; // seconds after a crime before hunters mobilize
export const REINFORCE_COOLDOWN = 22; // seconds breathing window after defeating a hunter
export const RETRACK_DIST = 115; // legacy constant retained for compatibility
export const RETRACK_DELAY = 8;
export const OVERLAND_APPROACH_DIST = 95; // tiles: hunters outside this radius travel overland without pop-spawning
export const MELEE_REACH = 1.65;
export const HUNTER_SWING = 0.95;

/**
 * Archetype combat profiles defining movement speed, HP/damage multipliers, engagement range,
 * weapon defaults, and attack style (`melee`, `bow`, or `magic`).
 */
export const ARCHETYPES = {
  vanguard: {
    label: 'Vanguard',
    style: 'melee',
    hpMul: 1.55,
    hitMul: 1.15,
    speed: 2.95,
    range: MELEE_REACH,
    weapon: 'silver_sword',
    lookExtra: ['broad_shoulders', 'half_cape'],
    build: 'broad',
    height: 'tall',
  },
  stalker: {
    label: 'Shadow Stalker',
    style: 'melee',
    hpMul: 1.1,
    hitMul: 1.1,
    speed: 3.65,
    range: MELEE_REACH,
    dashCool: 6,
    weapon: 'iron_sword',
    lookExtra: ['hood'],
    build: 'slim',
  },
  marksman: {
    label: 'Deadeye Marksman',
    style: 'bow',
    hpMul: 1.15,
    hitMul: 0.95,
    speed: 3.1,
    range: 14,
    keep: 9.5,
    reload: 1.75,
    weapon: 'longbow',
    lookExtra: ['hood', 'half_cape'],
  },
  pyromancer: {
    label: 'Battle Pyromancer',
    style: 'magic',
    hpMul: 1.2,
    hitMul: 1.15,
    speed: 2.85,
    range: 15,
    keep: 10.5,
    reload: 2.0,
    weapon: 'ember_staff',
    lookExtra: ['mantle', 'hood'],
  },
  brute: {
    label: 'Iron Juggernaut',
    style: 'melee',
    hpMul: 2.05,
    hitMul: 1.38,
    speed: 2.55,
    range: 1.85,
    weapon: 'ember_axe',
    lookExtra: ['broad_shoulders', 'fur_mantle'],
    build: 'broad',
    height: 'tall',
  },
  guild_scout: {
    label: 'Guild Tracker',
    style: 'bow',
    hpMul: 1.25,
    hitMul: 1.05,
    speed: 3.35,
    range: 15,
    keep: 10,
    reload: 1.65,
    weapon: 'crossbow',
    lookExtra: ['hood', 'half_cape'],
  },
  guild_warden: {
    label: 'Guild Warden',
    style: 'melee',
    hpMul: 1.85,
    hitMul: 1.28,
    speed: 3.15,
    range: 1.8,
    weapon: 'a_runeblade',
    lookExtra: ['broad_shoulders', 'half_cape', 'brooch'],
    build: 'broad',
    height: 'tall',
  },
  guild_inquisitor: {
    label: 'Guild Inquisitor',
    style: 'magic',
    hpMul: 1.65,
    hitMul: 1.32,
    speed: 3.05,
    range: 16,
    keep: 11,
    reload: 1.85,
    weapon: 's_solar_staff',
    lookExtra: ['mantle', 'brooch'],
    height: 'tall',
  },
  guild_arbiter: {
    label: 'Guild Arbiter',
    style: 'melee',
    hpMul: 2.45,
    hitMul: 1.5,
    speed: 3.35,
    range: 1.95,
    dashCool: 7,
    weapon: 'sss_greatsword',
    lookExtra: ['crown_trim', 'fur_mantle', 'broad_shoulders', 'brooch'],
    build: 'broad',
    height: 'tall',
  },
};

/**
 * Authentic Emberglade level bands for Mercenary Tiers (`9..1`) and Guild Enforcer Ranks (`E..EX`),
 * anchored directly to `guild.js` `RANK` milestones (`E=10`, `D=25`, `C=50`, `B=100`, `A=175`,
 * `S=300`, `SS=500`, `SSS=800`, `EX=1000`).
 */
export const TIER_LEVEL_BANDS = Object.freeze({
  9: [10, 24],
  8: [25, 49],
  7: [50, 95],
  6: [100, 168],
  5: [175, 285],
  4: [300, 480],
  3: [500, 760],
  2: [800, 945],
  1: [950, 1000],
});

export const GUILD_RANK_LEVEL_BANDS = Object.freeze({
  E: [10, 24],
  D: [25, 49],
  C: [50, 95],
  B: [100, 168],
  A: [175, 285],
  S: [300, 480],
  SS: [500, 760],
  SSS: [800, 955],
  EX: [980, 1000],
});

// Guaranteed primary crafting / relic loot drops scaled across Tiers 9 (entry) down to 1 (apex).
const TIER_LOOT = {
  9: [['iron_bar', 2], ['copper_bar', 3], ['leather', 2]],
  8: [['iron_bar', 3], ['silver_bar', 1], ['crystal', 1]],
  7: [['silver_bar', 2], ['crystal', 2], ['gloom_shard', 2]],
  6: [['silver_bar', 3], ['gold_bar', 2], ['gloom_shard', 3]],
  5: [['gold_bar', 3], ['emberglass', 2], ['golem_core', 1]],
  4: [['gold_bar', 4], ['rimeglass', 3], ['emberglass', 3]],
  3: [['diamond', 2], ['rimeglass', 4], ['golem_core', 2]],
  2: [['starmetal_bar', 2], ['diamond', 4], ['mythic_relic', 1]],
  1: [['starmetal_bar', 4], ['diamond', 6], ['mythic_relic', 2]],
};

// Guaranteed secondary provisions / ammo / treasure drops accompanying every hunter defeat.
const TIER_SUPPLIES = {
  9: [['cooked_meat', 2], ['arrow', 12], ['bread', 2]],
  8: [['cooked_meat', 3], ['arrow', 16], ['torch', 4]],
  7: [['vegetable_stew', 2], ['arrow', 20], ['pearl', 1]],
  6: [['vegetable_stew', 3], ['arrow', 24], ['pearl', 2]],
  5: [['cooked_meat', 4], ['crystal', 2], ['pearl', 2]],
  4: [['vegetable_stew', 3], ['crystal', 3], ['emberglass', 2]],
  3: [['crystal', 4], ['pearl', 3], ['diamond', 1]],
  2: [['diamond', 2], ['golem_core', 2], ['pearl', 4]],
  1: [['starmetal_bar', 2], ['mythic_relic', 1], ['diamond', 3]],
};

// Bonus weapon pools dropped on repeat defeats of lower-tier hunters (Tiers 7..9) so every hunt yields gear.
const TIER_BONUS_WEAPONS = {
  9: ['flint_dagger', 'copper_spear', 'recurve_bow', 'iron_warhammer'],
  8: ['iron_battleaxe', 'bone_bow', 'silver_rapier', 'venom_fang_dagger'],
  7: ['frostbite_halberd', 'glacier_wand', 'cinder_grimoire', 'tidal_trident'],
};

const BASE_HP = 24;
const BASE_HIT = 2.8;

/**
 * Rolls the guaranteed multi-item loot bundle dropped when defeating a Mercenary or Guild Enforcer.
 *
 * How: Awards (1) a guaranteed tier-scaled primary material/relic from `TIER_LOOT`, (2) a guaranteed
 * supply/treasure drop from `TIER_SUPPLIES`, and (3) a guaranteed weapon drop — either the hunter's
 * actual signature weapon (`ITEMS[h.weapon]`) on first unique defeat or any Tier 1–6 kill, or a
 * tier-appropriate bonus weapon from `TIER_BONUS_WEAPONS` on repeat Tier 7–9 defeats.
 * Why: Ensures defeating Mercenaries & Guild Enforcers always feels richly rewarding and reliably
 * expands the player's weapon arsenal across all tiers.
 * Benefits:
 * - Every item ID is verified against `ITEMS` before awarding.
 * - Deterministic pure helper easily previewed in the UI and verified by unit tests.
 *
 * @param {Object} hunter - Defeated hunter record.
 * @param {number} [killIndex=1] - Running defeat counter used for deterministic variety.
 * @param {boolean} [firstKill=true] - True on the first defeat of this unique hunter.
 * @returns {Array<{ id: string, name: string, count: number }>} Guaranteed loot items dropped.
 */
export function rollHunterLoot(hunter, killIndex = 1, firstKill = true) {
  const tier = Math.max(1, Math.min(9, hunter?.tier ?? 9));
  const primaryPool = TIER_LOOT[tier] ?? TIER_LOOT[9];
  const supplyPool = TIER_SUPPLIES[tier] ?? TIER_SUPPLIES[9];
  const drops = [];
  const add = (id, count) => {
    if (!id || !ITEMS[id] || !(count > 0)) return;
    const existing = drops.find((d) => d.id === id);
    if (existing) existing.count += count;
    else drops.push({ id, name: ITEMS[id].name, count });
  };

  const [pId, pCount] = primaryPool[Math.abs(killIndex + (hunter?.ladderIndex ?? 0)) % primaryPool.length];
  add(pId, pCount);
  const [sId, sCount] = supplyPool[Math.abs(killIndex * 3 + (hunter?.ladderIndex ?? 0)) % supplyPool.length];
  add(sId, sCount);

  // Drop the hunter's actual signature weapon on first unique defeat (or Tier 1–6 kills),
  // and a tier-appropriate bonus weapon on repeat Tier 7–9 kills.
  if ((firstKill || tier <= 6) && hunter?.weapon && ITEMS[hunter.weapon]) {
    add(hunter.weapon, 1);
  } else {
    const bonusPool = TIER_BONUS_WEAPONS[tier] ?? [];
    const bonusId = bonusPool.length ? bonusPool[Math.abs(killIndex + (hunter?.ladderIndex ?? 0)) % bonusPool.length] : hunter?.weapon;
    if (bonusId && ITEMS[bonusId]) add(bonusId, 1);
  }
  return drops;
}

/**
 * Builds the deterministic roster of 100 unique Mercenaries (70) and Adventurers' Guild Enforcers (30)
 * for a given world seed.
 *
 * How: Delegates to `buildHundredHunters(seed, ARCHETYPES)` in `mercenaries-data.js`.
 * Why: Preserves the public `buildHunterRoster(seed)` API while scaling up from 20 to 100 distinct NPCs.
 * Benefits:
 * - Guaranteed 100 unique names, 100 unique Titles, 20 distinct armor sets, and 12 executable skills.
 *
 * @param {number} seed - World seed.
 * @returns {Array<Object>} Deterministic array of 100 unique hunter templates.
 */
export function buildHunterRoster(seed) {
  return buildHundredHunters(seed, ARCHETYPES);
}

/**
 * Computes the combat damage multiplier when the player strikes a Mercenary or Guild Enforcer
 * using a given attack method (`melee`, `ranged`, or `skill`).
 *
 * How: Checks the hunter's `strength` and `weakness` descriptors against the incoming attack channel
 * (`how.ranged`, `how.skill`, or `how.melee`), including `allMul` (`glass_guard` on melee/ranged).
 * Why: Turns AC Odyssey-style hunter traits into real tactical combat mechanics rather than flavor text.
 * Benefits:
 * - Rewards inspecting a hunter's hover card or Roster entry and adapting weapon/skill choices.
 * - Pure deterministic function trivially covered by unit tests.
 *
 * @param {Object} hunter - Active hunter instance or template (`strength`, `weakness`).
 * @param {{ melee?: boolean, ranged?: boolean, skill?: boolean }} [how={}] - Attack delivery channel.
 * @returns {{ mul: number, resisted: boolean, weak: boolean }} Effective damage multiplier and feedback flags.
 */
export function damageMultiplier(hunter, how = {}) {
  const kind = how.ranged ? 'ranged' : how.skill ? 'skill' : 'melee';
  const str = STRENGTHS[hunter?.strength];
  const wk = WEAKNESSES[hunter?.weakness];
  let mul = 1;
  let resisted = false;
  let weak = false;
  if (str?.kind === kind && Number.isFinite(str.mul)) {
    mul *= str.mul;
    resisted = true;
  }
  if (wk?.kind === kind && Number.isFinite(wk.mul)) {
    mul *= wk.mul;
    weak = true;
  } else if (wk?.allMul && (kind === 'melee' || kind === 'ranged')) {
    mul *= wk.allMul;
    weak = true;
  }
  return { mul, resisted, weak };
}

/**
 * Computes tier- and Guild-Rank-anchored level, health, strike damage, movement speed, coin bounty
 * reward, and XP reward for a Mercenary or Guild Enforcer.
 *
 * How: Anchors each hunter's level strictly inside their authentic Emberglade Tier/Guild-Rank band
 * (`GUILD_RANK_LEVEL_BANDS` for Guild Enforcers `E..EX`, `TIER_LEVEL_BANDS` for Mercenaries `9..1`),
 * placing them smoothly within `[minLv, maxLv]` using their ladder rank plus gentle player/bounty
 * scaling so an `EX` Enforcer is ALWAYS Lv `980–1000`, `SSS` is `800–955`, `SS` is `500–760`,
 * `S` is `300–480`, `A` is `175–285`, `B` is `100–168`, `C` is `50–95`, `D` is `25–49`, and
 * `E` is `10–24`. Feeds `lv` into `mightAt(lv)` with archetype and trait modifiers.
 * Why: Prevents immersion-breaking mismatches like an EX-rank Enforcer appearing at Level 73 when
 * Emberglade's EX rank requires Level 1000.
 * Benefits:
 * - Every Tier 9..1 Mercenary and Rank E..EX Enforcer reflects true progression prestige.
 * - Proportional high-tier coins and XP scale naturally all the way to Lv 1000.
 *
 * @param {Object} template - Hunter template from `buildHunterRoster`.
 * @param {number} playerLevel - Current player level.
 * @param {number} [bountyLevel=1] - Current global bounty level (`1..8`).
 * @returns {{ lv: number, maxHp: number, hit: number, speed: number, coins: number, xp: number }}
 */
const TIER_SCATTER_RINGS = Object.freeze({
  9: [240, 1250],
  8: [750, 2200],
  7: [1400, 3400],
  6: [2400, 5000],
  5: [3800, 7200],
  4: [5600, 9800],
  3: [7800, 12800],
  2: [10200, 15600],
  1: [12200, 18500],
});

/**
 * Computes deterministic continental home coordinates `(x, y, z, biome)` for a mercenary or
 * Guild Enforcer so all 100 hunters live scattered across the globe rather than spawning next to
 * the player.
 *
 * @param {Object|null} gen - `Worldgen` instance (optional for unit mocks).
 * @param {Object} template - Hunter template.
 * @param {number} [seed=1] - World seed.
 * @returns {{ x: number, y: number, z: number, biome: string }} Scattered dry-land coordinates.
 */
export function scatterHunterLocation(gen, template, seed = 1) {
  const tier = Math.max(1, Math.min(9, template?.tier ?? 5));
  const [minR, maxR] = TIER_SCATTER_RINGS[tier] ?? [400, 2000];
  const idx = template?.ladderIndex ?? 1;
  const baseAngle = hash2(idx * 19 + 3, tier * 31 + 7, seed + 711) * Math.PI * 2;
  const rFrac = hash2(tier * 23 + 5, idx * 41 + 11, seed + 719);
  const r = minR + rFrac * (maxR - minR);

  // In the region world a hunter roams the region as far out from the start as their ring once lay
  // (the old rings reached some 18,500 tiles: the farthest region stands for that).
  if (gen?.regionMap) {
    const region = regionByShare(gen.regionMap, Math.min(1, r / 18500));
    const cells = regionCells(gen.regionMap, region.rid);
    for (let probe = 0; probe < 12 && cells.length; probe++) {
      const [cx, cz] = cells[Math.floor(hash2(idx * 19 + probe, tier * 31, seed + 723) * cells.length)];
      const x = cx + 0.5, z = cz + 0.5, tile = gen.tile(Math.floor(x), Math.floor(z));
      if (!tile.water && !tile.lava && !tile.settled) return { x, y: tile.h ?? 1, z, biome: tile.biome ?? 'meadow' };
    }
  }

  for (let probe = 0; probe < 12; probe++) {
    const a = baseAngle + probe * 0.42;
    const rad = r * (1 + (probe % 3) * 0.08);
    const x = Math.round(Math.cos(a) * rad * 1.35) + 0.5;
    const z = Math.round(Math.sin(a) * rad * 0.68) + 0.5;
    if (!gen?.tile) return { x, y: 1, z, biome: 'meadow' };
    const tile = gen.tile(Math.floor(x), Math.floor(z));
    if (!tile.water && !tile.lava && !tile.settled) {
      return { x, y: tile.h ?? 1, z, biome: tile.biome ?? 'meadow' };
    }
  }
  const fx = Math.round(Math.cos(baseAngle) * r * 1.35) + 0.5;
  const fz = Math.round(Math.sin(baseAngle) * r * 0.68) + 0.5;
  const ft = gen?.tile?.(Math.floor(fx), Math.floor(fz));
  return { x: fx, y: ft?.h ?? 1, z: fz, biome: ft?.biome ?? 'meadow' };
}

/**
 * Computes full combat & reward stats for a hunter at an explicit level `lv` (used both at
 * initial roster creation and whenever a roaming hunter levels up from hunting creatures).
 *
 * @param {Object} template - Hunter template.
 * @param {number} lv - Hunter's current combat level (`1..1000`).
 * @returns {{ lv: number, maxHp: number, hit: number, speed: number, coins: number, xp: number }}
 */
export function scaleStatsForLevel(template, lv) {
  const arch = ARCHETYPES[template.archetype] ?? ARCHETYPES.vanguard;
  const str = STRENGTHS[template.strength];
  const wk = WEAKNESSES[template.weakness];
  const tier = Math.max(1, Math.min(9, template.tier ?? 5));
  const tierRank = 9 - tier;
  const cleanLv = Math.max(1, Math.min(MAX_LEVEL, Math.round(lv)));
  const might = mightAt(cleanLv);
  const tierHp = 1 + tierRank * 0.1;
  const tierHit = 1 + tierRank * 0.06;
  const maxHp = Math.max(25, Math.round(BASE_HP * might.hp * arch.hpMul * tierHp * (str?.hpMul ?? 1)));
  const hit = Math.round(BASE_HIT * might.hit * arch.hitMul * tierHit * (str?.hitMul ?? 1) * 10) / 10;
  const speed = Math.round(arch.speed * (str?.speedMul ?? 1) * (wk?.speedMul ?? 1) * 100) / 100;
  const coins = Math.round((45 + tierRank * 28 + cleanLv * 2.2) * (template.faction === 'guild' ? 1.3 : 1));
  const xp = Math.round((25 + cleanLv * cleanLv * 0.18) * (template.faction === 'guild' ? 1.35 : 1));
  return { lv: cleanLv, maxHp, hit, speed, coins, xp };
}

export function scaleHunterStats(template, playerLevel, bountyLevel = 1) {
  const tier = Math.max(1, Math.min(9, template.tier ?? 5));
  const [minLv, maxLv] = (template.faction === 'guild' && template.guildRank && GUILD_RANK_LEVEL_BANDS[template.guildRank])
    || TIER_LEVEL_BANDS[tier]
    || [10, 24];
  const span = Math.max(1, maxLv - minLv);
  const ladderSeed = ((template.ladderIndex ?? 1) * 7) % 11;
  const baseFrac = (ladderSeed / 10) * 0.55;
  const playerFrac = Math.max(0, Math.min(1, (Math.max(1, playerLevel) - minLv) / Math.max(40, span * 2))) * 0.25;
  const bountyFrac = (Math.max(0, Math.min(MAX_BOUNTY - 1, bountyLevel - 1)) / (MAX_BOUNTY - 1)) * 0.2;
  const lv = Math.max(minLv, Math.min(maxLv, Math.round(minLv + span * Math.min(1, baseFrac + playerFrac + bountyFrac))));
  return scaleStatsForLevel(template, lv);
}

/**
 * Manages the 100-NPC roster of Mercenaries and Adventurers' Guild Enforcers living across the
 * globe and hunting the player when wanted.
 *
 * How: Scatters all 100 hunters deterministically across continental coordinates at world creation,
 * simulates roaming & creature hunting (both live in-scene when near the player and globally over
 * time) so mercenaries gain XP and level up, dispatches hunters from their real global positions
 * (`1, 2, 3, 6, 12, 24, 50, ALL` across Red Helmets `1..8`, ignoring level gaps at Helmet 8),
 * marches far-away pursuers overland without nearby pop-spawns, and persists full state.
 * Why: Creates a living world of rival mercenaries scattered across Emberglade who genuinely travel
 * from afar to collect your bounty.
 * Benefits:
 * - Zero pop-in spawning beside the player.
 * - Real creature hunting and level progression for all 100 mercenaries.
 * - Pure rules module (zero Three.js or DOM imports) — 100% unit-testable under Vitest.
 */
export class Mercenaries {
  /**
   * Creates the Mercenaries manager for a game instance, scattering all 100 hunters across the
   * globe and restoring any saved state.
   *
   * @param {Object} game - Live `Game` instance.
   * @param {Object} [saved] - Serialized `mercenaries` payload from save data.
   */
  constructor(game, saved) {
    this.game = game;
    this.roster = buildHunterRoster(game.seed ?? 1);
    const savedStates = saved?.rosterState && typeof saved.rosterState === 'object' ? saved.rosterState : {};
    for (const h of this.roster) {
      const spot = scatterHunterLocation(game.gen, h, game.seed ?? 1);
      const baseStats = scaleHunterStats(h, 1, 1);
      const st = savedStates[h.id];
      const lv = Number.isFinite(st?.lv) ? Math.max(1, Math.min(MAX_LEVEL, Math.round(st.lv))) : baseStats.lv;
      const stats = scaleStatsForLevel(h, lv);
      const x = Number.isFinite(st?.x) ? st.x : spot.x;
      const z = Number.isFinite(st?.z) ? st.z : spot.z;
      const y = Number.isFinite(st?.y) ? st.y : (game.gen?.tile ? game.ground(x, z) : spot.y);
      Object.assign(h, stats, {
        homeX: spot.x,
        homeZ: spot.z,
        regionBiome: spot.biome,
        x,
        y,
        z,
        dir: ((h.ladderIndex ?? 1) * 1.1) % (Math.PI * 2),
        hp: stats.maxHp,
        hunterXp: Number.isFinite(st?.hunterXp) ? Math.max(0, st.hunterXp) : 0,
        nextXp: xpToNext(lv),
        creatureKills: Number.isFinite(st?.creatureKills) ? Math.max(0, st.creatureKills) : 0,
        patrolAngle: ((h.ladderIndex ?? 1) * 0.73) % (Math.PI * 2),
        cool: 0.6,
        swing: 0,
        moving: false,
        activity: 'Hunting creatures',
      });
    }
    this.byId = new Map(this.roster.map((h) => [h.id, h]));
    this.defeated = new Set(Array.isArray(saved?.defeated) ? saved.defeated.filter((id) => this.byId.has(id)) : []);
    this.discovered = new Set(Array.isArray(saved?.discovered) ? saved.discovered.filter((id) => this.byId.has(id)) : []);
    this.kills = Math.max(0, Math.floor(saved?.kills ?? this.defeated.size));
    const derivedGuildKills = [...this.defeated].filter((id) => this.byId.get(id)?.faction === 'guild').length;
    this.guildKills = Math.max(derivedGuildKills, Math.floor(saved?.guildKills ?? 0));
    this.dispatchTimer = 0;
    this.globalSimTimer = 0;
    this.lastCrime = saved?.lastCrime ?? null;
    this.active = [];
    for (const a of Array.isArray(saved?.active) ? saved.active : []) {
      const tpl = this.byId.get(a?.id);
      if (!tpl || !Number.isFinite(a.x) || !Number.isFinite(a.z)) continue;
      const lv = Number.isFinite(a.lv) ? a.lv : tpl.lv;
      const stats = scaleStatsForLevel(tpl, lv);
      const maxHp = Number.isFinite(a.maxHp) && a.maxHp > 0 ? a.maxHp : stats.maxHp;
      this.active.push({
        ...tpl,
        lv: stats.lv,
        maxHp,
        hp: Math.max(1, Math.min(maxHp, Number.isFinite(a.hp) ? a.hp : maxHp)),
        hit: Number.isFinite(a.hit) ? a.hit : stats.hit,
        speed: Number.isFinite(a.speed) ? a.speed : stats.speed,
        coins: Number.isFinite(a.coins) ? a.coins : stats.coins,
        xp: Number.isFinite(a.xp) ? a.xp : stats.xp,
        x: a.x,
        z: a.z,
        y: Number.isFinite(a.y) ? a.y : game.ground(a.x, a.z),
        dir: Number.isFinite(a.dir) ? a.dir : 0,
        sponsor: typeof a.sponsor === 'string' ? a.sponsor : 'the realm',
        moving: false,
        cool: 0.6,
        swing: 0,
        draw: 0,
        stun: 0,
        enraged: 0,
        skillCool: Object.fromEntries((tpl.skills ?? []).map((sid) => [sid, 2.5])),
        dashCool: ARCHETYPES[tpl.archetype]?.dashCool ?? 0,
        retrack: 0,
        struck: 0,
        taunted: true,
        activity: 'Hunting your bounty',
      });
    }
  }

  /**
   * Serializes mercenary roster progress, global world positions/levels, and active pursuers.
   *
   * @returns {Object} Save-safe plain object.
   */
  toJSON() {
    const rosterState = {};
    for (const h of this.roster) {
      rosterState[h.id] = {
        x: Math.round(h.x * 10) / 10,
        z: Math.round(h.z * 10) / 10,
        lv: h.lv,
        hunterXp: Math.round(h.hunterXp ?? 0),
        creatureKills: h.creatureKills ?? 0,
      };
    }
    return {
      defeated: [...this.defeated],
      discovered: [...this.discovered],
      kills: this.kills,
      guildKills: this.guildKills,
      lastCrime: this.lastCrime,
      rosterState,
      active: this.active.filter((h) => !h.pinnedSite).map((h) => ({
        id: h.id, x: h.x, y: h.y, z: h.z, dir: h.dir,
        lv: h.lv, hp: h.hp, maxHp: h.maxHp, hit: h.hit, speed: h.speed, coins: h.coins, xp: h.xp, sponsor: h.sponsor,
      })),
    };
  }

  /** @returns {Array<Object>} Active bounty pursuers (excluding site-pinned fortress/story fighters). */
  get bountyActive() {
    return this.active.filter((h) => !h.pinnedSite);
  }

  /** @returns {number} Target simultaneous hunter count (`0, 1, 2, 3, 6, 12, 24, 50, ALL`). */
  get desiredCount() {
    if (this.game.rules?.hostile === false) return 0;
    const living = this.roster.filter((h) => !this.defeated.has(h.id)).length;
    return wantedHunterCount(this.game.law?.bountyLevel ?? 0, living);
  }

  /**
   * Computes the player's own Mercenary Ladder Tier (`9` starting rank down to `1` Apex Legend),
   * climbing whenever the player defeats higher-ranked Mercenaries or Guild Enforcers (a sellsword
   * climbing from Tier 9 -> Tier 1).
   *
   * How: Finds the strongest (lowest-numbered) tier among defeated hunters and steps the player up
   * into that tier (or accelerates with total unique defeats `Math.max(1, 9 - Math.floor(unique / 8))`).
   * Why: Places the player's own avatar directly onto the AC Odyssey Mercenaries Menu stage!
   * Benefits:
   * - Gives players a tangible Mercenary Rank climbing alongside the 100 unique rivals.
   *
   * @returns {number} Player's current Mercenary Tier (`9..1`).
   */
  get playerTier() {
    let best = 9;
    for (const id of this.defeated) {
      const h = this.byId.get(id);
      if (h && h.tier < best) best = h.tier;
    }
    const byCount = Math.max(1, 9 - Math.floor(this.defeated.size / 8));
    return Math.min(best, byCount);
  }

  /**
   * Checks whether a hunter's Fog of War has been lifted (discovered, defeated, or actively hunting).
   *
   * @param {string} id - Hunter ID.
   * @returns {boolean} True when the hunter is revealed in the Mercenaries Menu.
   */
  isDiscovered(id) {
    return this.discovered.has(id) || this.defeated.has(id) || this.active.some((h) => h.id === id);
  }

  /**
   * Lifts the Fog of War on any High-Tier Mercenaries or Guild Enforcers whose `storyLink` matches
   * a boss kill, Keeper restoration, or NPC story conversation (`hesper`, `elder`, `guildmaster`,
   * `exile_broker`).
   *
   * How: Scans `this.roster` for undiscovered hunters whose `storyLink.kind === kind` and
   * `storyLink.targetId === targetId`, adds them to `this.discovered`, toasts an intel discovery
   * notice, and emits `'hunter'` (`state: 'discovered'`).
   * Why: Connects Emberglade's bosses, Keepers, and NPC stories directly to the 100-Mercenary
   * Ladder so players lift the fog through adventure as well as bounties!
   * Benefits:
   * - Rewards exploring Boss & NPC stories with lore-rich reveals on the Mercenaries Menu.
   *
   * @param {'boss'|'keeper'|'twelve'|'npc'} kind - Story link trigger category.
   * @param {string} targetId - Boss kind, Keeper ID, or NPC role (`'hesper'`, `'elder'`, `'guildmaster'`, `'exile_broker'`).
   * @returns {Array<Object>} Newly revealed hunter templates.
   */
  revealByStory(kind, targetId) {
    if (!kind || !targetId) return [];
    const revealed = [];
    for (const h of this.roster) {
      if (this.discovered.has(h.id)) continue;
      if (h.storyLink?.kind === kind && h.storyLink?.targetId === targetId) {
        this.discovered.add(h.id);
        revealed.push(h);
        this.game.toast(`Mercenary Intel Uncovered: ${h.shortName}, « ${h.title} » (${h.storyLink.chapter}) revealed in Mercenaries Menu!`);
        this.game.emit('hunter', { state: 'discovered', hunter: h, via: kind });
      }
    }
    return revealed;
  }

  /**
   * Notifies the bounty system that a new crime occurred at a castle, village, or port.
   *
   * How: Records `lastCrime`, primes `dispatchTimer` to `DISPATCH_DELAY`, and emits `'bounty'` when
   * the global bounty helmet tier increased.
   * Why: Promptly dispatches Mercenaries and Guild Enforcers without blocking synchronous swings.
   * Benefits:
   * - Triggers war-horn audio and herald banners when new bounty helmets light up.
   *
   * @param {Object} entry - Wanted settlement record `{ key, name, kind, x, z, heat }`.
   * @param {number} stars - Stars added.
   * @param {string} why - Crime type (`'damage'`, `'beaten'`, `'guild_crime'`, `'theft'`).
   * @param {boolean} bountyRose - True when global `bountyLevel` increased.
   */
  onCrime(entry, stars, why, bountyRose) {
    this.lastCrime = { key: entry.key, name: entry.name, kind: entry.kind, x: entry.x, z: entry.z, why };
    if (this.active.length < this.desiredCount) {
      this.dispatchTimer = this.dispatchTimer > 0 ? Math.min(this.dispatchTimer, DISPATCH_DELAY) : DISPATCH_DELAY;
    }
    if (bountyRose) {
      const level = this.game.law.bountyLevel;
      const who = why === 'guild_crime' ? 'The Adventurers\' Guild has marked you!'
        : level >= 2 ? 'Mercenaries and Guild Enforcers are taking your bounty!'
          : 'A bounty has been placed on your head!';
      this.game.toast(`${who} (Bounty Tier ${level}/${MAX_BOUNTY})`);
      this.game.emit('bounty', { level, place: entry.name, kind: entry.kind, why });
    }
  }

  /**
   * Synchronizes an active hunter's live world coordinates and progression back onto their
   * persistent `this.roster` record.
   *
   * @param {Object} h - Active hunter instance.
   */
  syncToRoster(h) {
    if (!h || h.pinnedSite) return;
    const rec = this.byId.get(h.rosterId ?? h.id);
    if (!rec) return;
    Object.assign(rec, {
      x: h.x,
      y: h.y,
      z: h.z,
      dir: h.dir,
      lv: h.lv,
      maxHp: h.maxHp,
      hit: h.hit,
      speed: h.speed,
      coins: h.coins,
      xp: h.xp,
      hunterXp: h.hunterXp ?? rec.hunterXp ?? 0,
      nextXp: h.nextXp ?? rec.nextXp ?? xpToNext(h.lv),
      creatureKills: h.creatureKills ?? rec.creatureKills ?? 0,
    });
  }

  /**
   * Awards creature-hunting XP to a mercenary and levels them up dynamically when `hunterXp >= nextXp`.
   *
   * @param {Object} h - Roster or active hunter record.
   * @param {number} xpGain - XP earned from slaying a wild creature.
   * @returns {boolean} True when the hunter gained at least one level.
   */
  awardHunterXp(h, xpGain) {
    if (!h || !(xpGain > 0) || (h.lv ?? 1) >= MAX_LEVEL) return false;
    h.hunterXp = (h.hunterXp ?? 0) + xpGain;
    h.nextXp = h.nextXp ?? xpToNext(h.lv ?? 1);
    let leveled = false;
    while (h.hunterXp >= h.nextXp && h.lv < MAX_LEVEL) {
      h.hunterXp -= h.nextXp;
      h.lv += 1;
      h.nextXp = xpToNext(h.lv);
      const scaled = scaleStatsForLevel(h, h.lv);
      Object.assign(h, scaled);
      h.hp = scaled.maxHp;
      leveled = true;
    }
    this.syncToRoster(h);
    return leveled;
  }

  /**
   * Returns undefeated, non-hunting mercenaries currently roaming near the player (`reach` tiles)
   * so the 3D renderer can draw them fighting creatures in the open world.
   *
   * @param {number} [reach=110] - Distance threshold in tiles.
   * @returns {Array<Object>} Nearby roaming roster entries.
   */
  nearbyRoamers(reach = 110) {
    const p = this.game.player;
    if (!p) return [];
    const activeIds = new Set(this.active.map((h) => h.rosterId ?? h.id));
    const allyIds = new Set((this.game.command?.allies ?? []).map((a) => a.id));
    const out = [];
    for (const h of this.roster) {
      if (this.defeated.has(h.id) || activeIds.has(h.id) || allyIds.has(h.id)) continue;
      if (Math.hypot(h.x - p.x, h.z - p.z) <= reach) out.push(h);
    }
    return out;
  }

  /**
   * Aligns active hunter count with `desiredCount` when bounty heat drops or rises.
   *
   * How: Dismisses the furthest excess hunters if `this.bountyActive.length > this.desiredCount`,
   * syncing their live world positions/levels back to `this.roster`, and queues dispatch when more
   * hunters are needed.
   * Why: Keeps pursuit proportional when a settlement fine is paid or a tile decays without wiping
   * where hunters are on the globe.
   * Benefits:
   * - Seamless global continuity between hunting and roaming states.
   */
  syncHunt() {
    const need = this.desiredCount;
    const p = this.game.player;
    while (this.bountyActive.length > need) {
      let farIdx = -1, farDist = -1;
      for (let i = 0; i < this.active.length; i++) {
        if (this.active[i].pinnedSite) continue;
        const d = Math.hypot(this.active[i].x - p.x, this.active[i].z - p.z);
        if (d > farDist) {
          farDist = d;
          farIdx = i;
        }
      }
      if (farIdx < 0) break;
      const [left] = this.active.splice(farIdx, 1);
      left.activity = 'Patrolling territory';
      this.syncToRoster(left);
      this.game.emit('hunter', { state: 'departed', hunter: left });
    }
    if (this.bountyActive.length < need && this.dispatchTimer <= 0) {
      this.dispatchTimer = DISPATCH_DELAY;
    }
  }

  /**
   * Calls off all active bounty-pursuing Mercenaries and Guild Enforcers (while keeping
   * fortress/story site garrisons separate), preserving their current global coordinates.
   *
   * @param {string} [why='cleared'] - Reason hunters stood down.
   */
  callOff(why = 'cleared') {
    const prev = this.bountyActive;
    if (!prev.length && this.dispatchTimer <= 0) return;
    this.active = this.active.filter((h) => !!h.pinnedSite);
    this.dispatchTimer = 0;
    for (const h of prev) {
      h.activity = 'Patrolling territory';
      this.syncToRoster(h);
      this.game.emit('hunter', { state: 'called_off', why, hunter: h });
    }
  }

  /**
   * Returns the closest active hunter currently within `SEEN` tiles of the player, or `null`.
   *
   * How: Scans `this.active` for horizontal distance `< SEEN` and height delta `< 8`.
   * Why: Prevents wanted heat decay while a mercenary has eyes on you and resolves faint arrests.
   * Benefits:
   * - Accurate AC Odyssey line-of-sight cooldown rule.
   *
   * @returns {Object|null} Nearest active hunter seeing the player, or `null`.
   */
  seeingPlayer() {
    const p = this.game.player;
    let best = null, bestD = SEEN;
    for (const h of this.active) {
      if (h.pinnedSite) continue;
      const d = Math.hypot(h.x - p.x, h.z - p.z);
      if (d < bestD && Math.abs((h.y ?? p.y) - p.y) < 8) {
        best = h;
        bestD = d;
      }
    }
    return best;
  }

  /**
   * Spawns a site-pinned Fortress garrison raider, Fortress Commander, or Mercenary Story Duelist
   * into `this.active` so full 3D `PlayerModel` rendering, skills, anti-air, and Command ally
   * support work natively without requiring a crime bounty.
   *
   * How: Scales stats to `level` (or `tpl` level band), tags the fighter with `pinnedSite`,
   * `fortressKey`, `storyQuestId`, and `(siteX, siteZ)` leash origin, and pushes onto `this.active`.
   * Why: Reuses Emberglade's complete AC Odyssey mercenary combat & rendering pipeline for Fortress
   * Raids and World Story duels with zero duplicate fighter systems.
   * Benefits:
   * - Fortress Warlords and Raiders fight using real armor themes, weapons, and all 12 `HUNTER_SKILLS`.
   *
   * @param {Object} opts - Fighter spawn descriptor.
   * @returns {Object} Spawned fighter instance.
   */
  spawnSiteFighter({
    id = null,
    template = null,
    x,
    y = null,
    z,
    siteKey,
    siteX = x,
    siteZ = z,
    fortressKey = null,
    storyQuestId = null,
    level = 20,
    hpScale = 1,
    hitScale = 1,
    shortName = null,
    title = null,
    cry = null,
    isRaider = false,
  }) {
    const g = this.game, p = g.player;
    const tpl = template ?? this.roster[0];
    const arch = ARCHETYPES[tpl.archetype] ?? ARCHETYPES.vanguard;
    // a roster fighter's stats at this level (mightAt gives { hp, hit }, not a number), scaled for the site
    const base = scaleStatsForLevel(tpl, Math.max(1, level));
    const maxHp = Math.max(18, Math.round(base.maxHp * hpScale));
    const hit = Math.max(1.5, +(base.hit * hitScale).toFixed(2));
    const coins = Math.max(15, Math.round((20 + level * 1.4) * (isRaider ? 0.55 : 1.4)));
    const xp = Math.max(30, Math.round(base.xp * (isRaider ? 0.5 : 1.25)));
    const fighterId = id ?? `${siteKey}:${tpl.id}`;
    const fighter = {
      ...tpl,
      id: fighterId,
      rosterId: tpl.id,
      shortName: shortName ?? tpl.shortName,
      title: title ?? tpl.title,
      name: `${shortName ?? tpl.shortName}, ${title ?? tpl.title}`,
      lv: Math.max(1, Math.round(level)),
      hp: maxHp,
      maxHp,
      hit,
      speed: arch.speed,
      coins,
      xp,
      x,
      y: y ?? g.ground(x, z),
      z,
      dir: Math.atan2(p.x - x, p.z - z),
      sponsor: fortressKey ? 'Unbound Warband' : 'Story Encounter',
      pinnedSite: siteKey,
      siteX,
      siteZ,
      fortressKey,
      storyQuestId,
      isRaider,
      moving: false,
      cool: 0.7,
      swing: 0,
      draw: 0,
      stun: 0,
      enraged: 0,
      skillCool: Object.fromEntries((tpl.skills ?? []).map((sid, i) => [sid, 2.0 + i * 2.2])),
      dashCool: arch.dashCool ?? 0,
      retrack: 0,
      struck: 0,
      taunted: isRaider,
      ...(cry ? { cry } : {}),
    };
    this.active.push(fighter);
    if (!isRaider && tpl.id) this.discovered.add(tpl.id);
    g.emit('hunter', { state: 'dispatched', hunter: fighter });
    return fighter;
  }

  /**
   * Removes all active site-pinned fighters belonging to `siteKey` when the player leaves range.
   *
   * @param {string} siteKey - Site identifier (`fortressKey` or `storyQuestId`).
   */
  clearSiteFighters(siteKey) {
    const kept = [];
    for (const h of this.active) {
      if (h.pinnedSite === siteKey) {
        this.game.emit('hunter', { state: 'departed', hunter: h });
      } else {
        kept.push(h);
      }
    }
    this.active = kept;
  }

  /**
   * Selects the next eligible Mercenary or Adventurers' Guild Enforcer from the 100-NPC roster.
   *
   * How: Excludes currently active hunters and defeated rivals, balances Mercenary vs Guild
   * Enforcer mix (prioritizing Guild Enforcers on `'guild_crime'`), enforces level-band gating
   * for Bounty Levels `1..7`, and **removes all level restrictions at Bounty Level 8 (`Apex Anathema`)**
   * so ALL living hunters across the globe (even Lv 600+ vs a Lv 50 player) hunt you down.
   * Why: Ensures low-to-mid bounties send level-appropriate hunters from afar while 8 Red Helmets
   * unleashes the entire global Mercenary & Guild roster.
   * Benefits:
   * - Respects regional/tier progression at Bounty 1–7 while fulfilling total manhunt chaos at Level 8.
   *
   * @param {string|null} [preferredFaction=null] - Optional forced faction (`'mercenary'` or `'guild'`).
   * @returns {Object|null} Selected hunter template from `this.roster`, or `null`.
   */
  pickNextTemplate(preferredFaction = null) {
    const bounty = Math.max(1, this.game.law?.bountyLevel ?? 1);
    const activeIds = new Set(this.active.map((h) => h.rosterId ?? h.id));
    const hasMerc = this.active.some((h) => h.faction === 'mercenary');
    const hasGuild = this.active.some((h) => h.faction === 'guild');

    let wantFaction = preferredFaction;
    if (!wantFaction) {
      if (this.lastCrime?.why === 'guild_crime' && !hasGuild) wantFaction = 'guild';
      else if (bounty >= 2 && hasMerc && !hasGuild) wantFaction = 'guild';
      else if (bounty >= 2 && hasGuild && !hasMerc) wantFaction = 'mercenary';
      else if (bounty >= 4 && this.active.filter((h) => h.faction === 'guild').length < 2) wantFaction = 'guild';
      else wantFaction = this.active.length % 2 === 0 ? 'mercenary' : 'guild';
    }

    const undefeated = this.roster.filter((h) => !activeIds.has(h.id) && !this.defeated.has(h.id));
    const available = undefeated.length ? undefeated : (bounty < MAX_BOUNTY ? this.roster.filter((h) => !activeIds.has(h.id)) : []);
    if (!available.length) return null;

    const p = this.game.player;
    const pLv = this.game.progress?.level ?? 1;
    const allOut = bounty >= MAX_BOUNTY;

    let pool = available;
    if (!allOut) {
      const maxHuntLv = Math.max(30, Math.round(pLv * (1.25 + bounty * 0.15) + bounty * 18));
      const inBand = available.filter((h) => (h.lv ?? 1) <= maxHuntLv);
      if (inBand.length) pool = inBand;
      else {
        // Fallback to lowest-level remaining hunters if all within band are already active
        pool = [...available].sort((a, b) => (a.lv ?? 1) - (b.lv ?? 1)).slice(0, 6);
      }
    }

    const score = (h) => {
      let s = 0;
      if (!this.defeated.has(h.id)) s += 100;
      if (h.faction === wantFaction) s += 45;
      if (h.minBounty <= bounty) s += 20;
      if (!allOut) {
        const dist = p ? Math.hypot(h.x - p.x, h.z - p.z) : 0;
        s -= Math.abs((h.lv ?? 1) - pLv) * 0.15;
        s -= Math.min(40, dist / 250);
      }
      return s;
    };

    pool.sort((a, b) => score(b) - score(a));
    return pool[0];
  }

  /**
   * Finds a walkable, dry, non-lava spawn position on an annular ring around the player.
   * Retained for explicit showcase/fallback helpers; normal bounty dispatch never auto-spawns
   * mercenaries near the player.
   *
   * @param {number} [minR=34] - Minimum spawn distance in tiles.
   * @param {number} [maxR=52] - Maximum spawn distance in tiles.
   * @returns {{ x: number, y: number, z: number }|null} Walkable spawn coordinates, or `null`.
   */
  findSpawnSpot(minR = 34, maxR = 52) {
    const g = this.game, p = g.player;
    const baseAngle = this.lastCrime
      ? Math.atan2(this.lastCrime.z - p.z, this.lastCrime.x - p.x)
      : (this.active.length * 1.9 + 0.4);
    for (const radius of [minR + 6, maxR, minR, 24]) {
      for (let k = 0; k < 16; k++) {
        const offset = (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 8);
        const angle = baseAngle + offset;
        const x = Math.floor(p.x + Math.cos(angle) * radius) + 0.5;
        const z = Math.floor(p.z + Math.sin(angle) * radius) + 0.5;
        const tile = g.gen.tile(Math.floor(x), Math.floor(z));
        if (tile.water || tile.lava) continue;
        const y = tile.h;
        if (g.blocked(x, z, 0.3, true, y)) continue;
        return { x, y, z };
      }
    }
    return null;
  }

  /**
   * Dispatches a Mercenary or Adventurers' Guild Enforcer from their **current scattered global
   * coordinates** onto the player's trail (no pop-in spawning beside the player!).
   *
   * How: Picks the next eligible hunter via `pickNextTemplate()`, uses their persistent world
   * coordinates `(tpl.x, tpl.z, tpl.y)` and evolved level/stats, registers them in `this.active`
   * & `discovered`, and emits `'hunter'` (`dispatched`).
   * Why: Hunters live across the globe and physically travel from afar to hunt the player.
   * Benefits:
   * - True long-range AC Odyssey pursuit visible on the BigMap and Compass as hunters close in.
   *
   * @param {string|null} [preferredFaction=null] - Optional forced faction (`'mercenary'` or `'guild'`).
   * @param {{ silent?: boolean }} [opts={}] - Optional dispatch flags (`silent` suppresses individual toast).
   * @returns {Object|null} Dispatched hunter instance, or `null`.
   */
  dispatchHunter(preferredFaction = null, { silent = false } = {}) {
    const g = this.game, p = g.player;
    const tpl = this.pickNextTemplate(preferredFaction);
    if (!tpl) return null;
    const stats = scaleStatsForLevel(tpl, tpl.lv ?? 10);
    const sponsor = this.lastCrime?.name ?? g.law?.list?.[0]?.name ?? 'the realm';
    const x = Number.isFinite(tpl.x) ? tpl.x : 300;
    const z = Number.isFinite(tpl.z) ? tpl.z : 300;
    const y = Number.isFinite(tpl.y) ? tpl.y : g.ground(x, z);
    const hunter = {
      ...tpl,
      ...stats,
      hp: stats.maxHp,
      x,
      y,
      z,
      dir: Math.atan2(p.x - x, p.z - z),
      sponsor,
      moving: false,
      cool: 0.7,
      swing: 0,
      draw: 0,
      stun: 0,
      enraged: 0,
      skillCool: Object.fromEntries((tpl.skills ?? []).map((sid, i) => [sid, 2.2 + i * 2.5])),
      dashCool: ARCHETYPES[tpl.archetype]?.dashCool ?? 0,
      retrack: 0,
      struck: 0,
      taunted: false,
      activity: 'Hunting your bounty',
    };
    this.active.push(hunter);
    this.discovered.add(hunter.id);
    if (!silent) {
      const dist = Math.round(Math.hypot(x - p.x, z - p.z));
      const tag = hunter.faction === 'guild' ? `Rank ${hunter.guildRank} Guild Enforcer` : `Tier ${hunter.tier} Mercenary`;
      g.toast(`${tag} on your trail (${dist}m away): ${hunter.name} (Lv ${hunter.lv})`);
    }
    g.emit('hunter', { state: 'dispatched', hunter });
    return hunter;
  }

  /**
   * Executes one ready signature combat skill for hunter `h` if range/HP conditions are met.
   *
   * How: Iterates `h.skills`, checks cooldown (`h.skillCool[sid] <= 0`), range (`minRange..maxRange`),
   * optional low-HP trigger (`battle_mend` below 48% HP), and line-of-sight, then performs the
   * skill's tactical effect (dash/charge, AoE cleave/nova/judgment, spread arrow volley, twin fire
   * bolts, frost lance, shadow blink, war cry buff, or elixir heal) and emits `'hunter_skill'` for
   * 3D particles & SFX.
   * Why: Makes each of the 100 unique NPCs fight differently in live combat, just like AC Odyssey
   * mercenaries who drink potions, charge with shields, or unleash fire arrows and shockwaves.
   * Benefits:
   * - Real gameplay depth backed by deterministic cooldowns and clean visual/audio cues.
   *
   * @param {Object} h - Active hunter.
   * @param {number} d - Current distance to player.
   * @param {number} dx - Delta X (`player.x - h.x`).
   * @param {number} dz - Delta Z (`player.z - h.z`).
   * @returns {boolean} True if a signature skill was executed this tick.
   */
  /**
   * Executes one ready signature combat skill for hunter `h` against either grounded OR airborne
   * players (including players riding air vehicles like gliders, helicopters, or planes!).
   *
   * How: Checks cooldown (scaled by `quick_draw` AND Extreme Bounty `tierMeta.cdMul`), verifies
   * range (expanding sky reach up to 44 tiles when `airborne` is true), and adapts melee/AoE skills
   * into anti-air Throwing Spear / Sky Judgment / Arcane Sky-Lance salvos when the player is flying,
   * while ranged/magic skills launch high-velocity lead-aimed sky volleys (`lead: true, antiAir: true`).
   * Why: Prevents flying vehicles or Rank S+ flight from trivializing Mercenary & Guild hunts —
   * hunters unleash spears, arrows, wands, and signature skills straight into the sky!
   * Benefits:
   * - Every one of the 12 hunter skills stays dangerous whether the player fights on land or aloft.
   *
   * @param {Object} h - Active hunter.
   * @param {number} d - Horizontal distance to player.
   * @param {number} dx - Delta X (`player.x - h.x`).
   * @param {number} dz - Delta Z (`player.z - h.z`).
   * @param {boolean} [airborne=false] - True when player is in an air vehicle or elevated aloft.
   * @returns {boolean} True if a signature skill was executed this tick.
   */
  useSkill(h, d, dx, dz, airborne = false) {
    const g = this.game, p = g.player;
    const tierMeta = g.law?.tierMeta;
    const cdMul = (STRENGTHS[h.strength]?.cdMul ?? 1) * (tierMeta?.cdMul ?? 1);
    const dmgScale = (h.enraged > 0 ? 1.35 : 1) * (tierMeta?.dmgMul ?? 1) * (g.rules?.enemyDamage ?? 1);
    const from = { x: h.x + Math.sin(h.dir) * 0.45, y: h.y + 1.35, z: h.z + Math.cos(h.dir) * 0.45 };
    const d3 = Math.hypot(dx, (p.y + 1) - from.y, dz);

    for (const sid of h.skills ?? []) {
      const sk = HUNTER_SKILLS[sid];
      if (!sk || (h.skillCool?.[sid] ?? 0) > 0) continue;
      if (sk.hpBelow && h.hp / Math.max(1, h.maxHp) > sk.hpBelow) continue;
      const effMin = airborne ? 0 : sk.minRange;
      const effMax = airborne ? Math.max(sk.maxRange, 44) : sk.maxRange;
      if (d < effMin || d > effMax || (airborne && d3 > 62)) continue;
      if (sid !== 'battle_mend' && sid !== 'war_cry' && !g.canSee(from.x, from.y, from.z, p.x, p.y + 1, p.z)) continue;

      h.skillCool[sid] = sk.cd * cdMul;
      h.cool = Math.max(h.cool, 0.75);
      h.swing = 0.38;

      if (sid === 'battle_mend') {
        const heal = Math.round(h.maxHp * 0.22);
        h.hp = Math.min(h.maxHp, h.hp + heal);
        g.toast(`${h.shortName} drinks a Battle Elixir (+${heal} HP)!`);
      } else if (sid === 'war_cry') {
        h.enraged = 6;
        g.toast(`${h.shortName} lets out a Spartan War Cry!`);
      } else if (airborne) {
        // Anti-air skill adaptation: spears, sky volleys, wand blasts, frost lances & guild judgment bolts
        if (sid === 'fire_volley') {
          for (const spread of [-0.22, 0, 0.22]) {
            const sx = from.x + Math.cos(h.dir) * spread * 2.5;
            const sz = from.z - Math.sin(h.dir) * spread * 2.5;
            g.looseAtPlayer({ x: sx, y: from.y, z: sz }, 'arrow', h.hit * 0.65 * dmgScale, { speed: 38, lead: true, antiAir: true });
          }
        } else if (sid === 'poison_dart') {
          g.looseAtPlayer(from, 'arrow', h.hit * 1.15 * dmgScale, { speed: 40, lead: true, antiAir: true });
        } else if (sid === 'flame_barrage' || sid === 'arcane_nova') {
          g.looseAtPlayer(from, 'bolt', h.hit * 0.9 * dmgScale, { speed: 36, lead: true, antiAir: true });
          g.looseAtPlayer({ x: from.x + 0.4, y: from.y + 0.2, z: from.z - 0.4 }, 'bolt', h.hit * 0.85 * dmgScale, { speed: 38, lead: true, antiAir: true });
        } else if (sid === 'frost_lance' || sid === 'judgment_slam') {
          g.looseAtPlayer(from, 'bolt', h.hit * 1.35 * dmgScale, { speed: 42, lead: true, antiAir: true });
        } else {
          // Melee skills (bull_rush, whirlwind_cleave, shield_bash, shadow_step) -> Anti-Air Spear Barrage!
          g.looseAtPlayer(from, 'arrow', h.hit * 1.15 * dmgScale, { speed: 36, lead: true, antiAir: true });
          g.looseAtPlayer({ x: from.x - 0.35, y: from.y + 0.2, z: from.z + 0.35 }, 'arrow', h.hit * 0.85 * dmgScale, { speed: 38, lead: true, antiAir: true });
        }
      } else if (sid === 'bull_rush') {
        this.stepToward(h, p.x, p.z, Math.min(Math.max(0, d - 1.2), 5.5));
        if (Math.hypot(p.x - h.x, p.z - h.z) <= 2.4 && Math.abs(p.y - h.y) < 2.2) {
          g.hurt(h.hit * 1.28 * dmgScale, { x: h.x, z: h.z, mercenary: h });
        }
      } else if (sid === 'whirlwind_cleave' || sid === 'shield_bash' || sid === 'arcane_nova' || sid === 'judgment_slam') {
        const mul = sid === 'judgment_slam' ? 1.45 : sid === 'whirlwind_cleave' ? 1.22 : 1.18;
        if (d <= sk.maxRange && Math.abs(p.y - h.y) < 2.6) {
          g.hurt(h.hit * mul * dmgScale, { x: h.x, z: h.z, mercenary: h });
        }
      } else if (sid === 'shadow_step') {
        const angle = Math.atan2(dz, dx) + Math.PI * 0.65;
        const sx = p.x + Math.cos(angle) * 2.1, sz = p.z + Math.sin(angle) * 2.1;
        const tile = g.gen.tile(Math.floor(sx), Math.floor(sz));
        const fl = !tile.water && !tile.lava ? this.floorAt(h, sx, sz) : null;
        if (fl !== null && !g.blocked(sx, sz, 0.25, true, fl)) {
          h.x = sx;
          h.z = sz;
          h.y = fl;
          h.dir = Math.atan2(p.x - h.x, p.z - h.z);
        }
        if (Math.hypot(p.x - h.x, p.z - h.z) <= 2.6) {
          g.hurt(h.hit * 1.15 * dmgScale, { x: h.x, z: h.z, mercenary: h });
        }
      } else if (sid === 'fire_volley') {
        for (const spread of [-0.18, 0, 0.18]) {
          const sx = from.x + Math.cos(h.dir) * spread * 2.5;
          const sz = from.z - Math.sin(h.dir) * spread * 2.5;
          g.looseAtPlayer({ x: sx, y: from.y, z: sz }, 'arrow', h.hit * 0.58 * dmgScale);
        }
      } else if (sid === 'poison_dart') {
        g.looseAtPlayer(from, 'arrow', h.hit * 1.1 * dmgScale, { speed: 28 });
      } else if (sid === 'flame_barrage') {
        g.looseAtPlayer(from, 'bolt', h.hit * 0.78 * dmgScale, { speed: 24 });
        g.looseAtPlayer({ x: from.x + 0.35, y: from.y + 0.15, z: from.z - 0.35 }, 'bolt', h.hit * 0.78 * dmgScale, { speed: 26 });
      } else if (sid === 'frost_lance') {
        g.looseAtPlayer(from, 'bolt', h.hit * 1.2 * dmgScale, { speed: 32 });
      }

      g.emit('hunter_skill', { hunter: h, skill: sk, x: h.x, y: h.y, z: h.z, r: Math.min(5, sk.maxRange || 3), antiAir: airborne });
      return true;
    }
    return false;
  }

  /**
   * Computes valid walkable floor height for a hunter moving to `(x, z)`.
   *
   * @param {Object} h - Active hunter.
   * @param {number} x - Target world X.
   * @param {number} z - Target world Z.
   * @returns {number|null} Walkable Y height, or `null` if impassable.
   */
  floorAt(h, x, z) {
    return floorFor(this.game.gen.tile(Math.floor(x), Math.floor(z)), h.y ?? this.game.ground(h.x, h.z), STEP);
  }

  /**
   * Steps a hunter toward `(gx, gz)`, opening doors/gates along the way and steering around obstacles.
   *
   * @param {Object} h - Active hunter.
   * @param {number} gx - Goal X.
   * @param {number} gz - Goal Z.
   * @param {number} step - Distance to move this frame.
   * @returns {boolean} True if the hunter moved.
   */
  stepToward(h, gx, gz, step) {
    const g = this.game;
    const a = Math.atan2(gz - h.z, gx - h.x);
    for (const turn of [0, 0.65, -0.65, 1.3, -1.3, 1.9, -1.9]) {
      const ux = Math.cos(a + turn), uz = Math.sin(a + turn);
      const nx = h.x + ux * step, nz = h.z + uz * step;
      if (!turn) this.openWay(h.x + ux * 0.65, h.z + uz * 0.65);
      const tile = g.gen.tile(Math.floor(nx), Math.floor(nz));
      if (tile.water || tile.lava) continue;
      const floor = this.floorAt(h, nx, nz);
      if (floor === null || g.blocked(nx, nz, 0.25, true, h.y)) continue;
      h.dir = Math.atan2(ux, uz);
      h.x = nx;
      h.z = nz;
      h.y = floor;
      h.moving = true;
      return true;
    }
    return false;
  }

  /**
   * Swings open a closed door or gate blocking a pursuing hunter.
   *
   * @param {number} x - World X ahead of hunter.
   * @param {number} z - World Z ahead of hunter.
   * @returns {boolean} True when a door or gate was opened.
   */
  openWay(x, z) {
    const w = this.game.world, tx = Math.floor(x), tz = Math.floor(z), o = w.get(tx, tz);
    if (!o || o.open === true || !(OBJECTS[o.t]?.door || o.t === 'gate')) return false;
    w.setAt(tx, tz, 0, { ...o, open: true });
    return true;
  }

  /**
   * Applies damage, knockback, stun, and defeat rewards when the player strikes an active hunter.
   *
   * How: Reduces `h.hp`, applies poise-scaled stun (`unyielding` halves stagger), shoves back if
   * walkable, and on defeat removes from `active`, marks defeated, increments `kills` & `guildKills`,
   * awards coins/XP/loot, triggers `checkTitleUnlocks(g)` for Mercenary Titles, and emits `'hunter'`.
   * Why: Centralizes combat resolution and progression rewards across all 100 unique rivals.
   * Benefits:
   * - Seamless integration with Emberglade's Title system, loot economy, and Bounty Roster.
   *
   * @param {Object} h - Struck active hunter.
   * @param {number} amount - Final damage after strengths/weaknesses & crits.
   * @param {number} [kx=0] - Normalized knockback X.
   * @param {number} [kz=0] - Normalized knockback Z.
   * @returns {boolean} True if the hunter was defeated.
   */
  struck(h, amount, kx = 0, kz = 0) {
    const g = this.game;
    const idx = this.active.indexOf(h);
    if (idx < 0) return false;
    const stunMul = STRENGTHS[h.strength]?.stunMul ?? 1;
    h.hp -= amount;
    if (h.yields && h.hp <= 0) {
      // Oswin Lastlight (finale.js) never falls: at his last blow he yields and leaves the stair
      h.hp = 1;
      this.active.splice(idx, 1);
      g.finale?.wardenYields(h);
      g.emit('hunter', { state: 'departed', hunter: h });
      return true;
    }
    h.struck = (h.struck ?? 0) + 1;
    h.stun = Math.max(h.stun ?? 0, 0.22 * stunMul);
    const nx = h.x + kx * 0.35, nz = h.z + kz * 0.35;
    const tile = g.gen.tile(Math.floor(nx), Math.floor(nz));
    const floor = tile.water || tile.lava ? null : this.floorAt(h, nx, nz);
    if (floor !== null && !g.blocked(nx, nz, 0.25, true, h.y)) {
      h.x = nx;
      h.z = nz;
      h.y = floor;
    }
    if (h.hp > 0) return false;

    // a colosseum challenger yields: no roster defeat, no loot; the bout pays the purse
    if (h.colosseum) {
      this.active.splice(idx, 1);
      g.emit('hunter', { state: 'defeated', hunter: h, coins: 0, xp: h.xp, loot: null, drops: [] });
      g.colosseum?.onFighterDown(h);
      return true;
    }
    const rosterKey = h.rosterId ?? h.id;
    const firstKill = !h.isRaider && !this.defeated.has(rosterKey);
    this.active.splice(idx, 1);
    if (!h.isRaider) {
      this.defeated.add(rosterKey);
      this.discovered.add(rosterKey);
      this.kills += 1;
      if (h.faction === 'guild') this.guildKills += 1;
    }
    if (!h.pinnedSite) this.dispatchTimer = Math.max(this.dispatchTimer, REINFORCE_COOLDOWN);

    // Rewards: coins, XP, guaranteed multi-item tier & signature weapon drops, and Mercenary Titles
    g.give('coin', h.coins);
    g.gainXp(h.xp);
    const drops = h.isRaider ? [] : rollHunterLoot(h, this.kills, firstKill);
    for (const d of drops) g.give(d.id, d.count);
    const lootName = drops.map((d) => `${d.count} ${d.name}`).join(', ');
    const lootText = lootName ? ` · Drops: ${lootName}` : '';
    const title = h.isRaider ? 'Fortress Raider' : h.faction === 'guild' ? `Rank ${h.guildRank} Guild Enforcer` : `Tier ${h.tier} Mercenary`;
    g.toast(`Defeated ${h.name} (${title} · Lv ${h.lv})! +${h.coins} coins, +${h.xp} XP${lootText}`);
    if (!h.isRaider) {
      g.announce?.(buildMercenaryDefeatAnnouncement({
        hunter: h,
        coins: h.coins,
        xp: h.xp,
        lootName,
        kills: this.kills,
      }));
    }
    g.worldStory?.onFighterDefeated?.(h);
    checkTitleUnlocks(g);
    g.emit('inv');
    const primary = drops[0] ? [drops[0].id, drops[0].count] : null;
    g.emit('hunter', { state: 'defeated', hunter: h, coins: h.coins, xp: h.xp, loot: primary, drops });
    return true;
  }

  /**
   * Simulates live in-scene roaming and creature-hunting combat for undefeated, non-hunting
   * mercenaries within `OVERLAND_APPROACH_DIST` of the player.
   *
   * @param {number} dt - Frame delta time in seconds.
   */
  tickWorldRoamers(dt) {
    const g = this.game, p = g.player;
    if (!p) return;
    const activeIds = new Set(this.active.map((h) => h.rosterId ?? h.id));
    const allyIds = new Set((g.command?.allies ?? []).map((a) => a.id));
    const enemies = Array.isArray(g.enemies) ? g.enemies : [];

    for (const h of this.roster) {
      if (this.defeated.has(h.id) || activeIds.has(h.id) || allyIds.has(h.id)) continue;
      if (Math.hypot(h.x - p.x, h.z - p.z) > OVERLAND_APPROACH_DIST + 15) continue;

      const arch = ARCHETYPES[h.archetype] ?? ARCHETYPES.vanguard;
      h.moving = false;
      h.swing = Math.max(0, (h.swing ?? 0) - dt);
      h.cool = Math.max(0, (h.cool ?? 0) - dt);
      if (h.hp < h.maxHp) h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.03 * dt);

      // Find nearest non-boss wild land creature within 22 tiles
      let quarry = null, bestD = 22;
      for (const e of enemies) {
        if (!e || e.hp <= 0 || e.home || e.disaster || e.keeper || e.dungeon?.isBoss) continue;
        const spec = GREAT_SPECS[e.kind];
        if (spec?.sea || isGreat(spec?.tier)) continue;
        const ed = Math.hypot(e.x - h.x, e.z - h.z);
        if (ed < bestD) {
          bestD = ed;
          quarry = e;
        }
      }

      if (quarry) {
        h.activity = 'Fighting creatures';
        h.dir = Math.atan2(quarry.x - h.x, quarry.z - h.z);
        const reach = arch.style === 'bow' || arch.style === 'magic' ? (arch.range ?? 14) : (arch.range ?? MELEE_REACH);
        if (bestD > reach * 0.85) {
          this.stepToward(h, quarry.x, quarry.z, dt * h.speed);
        }
        if (bestD <= reach && h.cool <= 0) {
          h.cool = arch.reload ?? HUNTER_SWING;
          h.swing = 0.34;
          const dmg = (h.hit ?? 3) * (arch.style === 'bow' ? 0.9 : 1);
          quarry.hp -= dmg;
          quarry.struck = (quarry.struck ?? 0) + 1;
          if (quarry.hp <= 0) {
            g.removeEnemy?.(quarry);
            h.creatureKills = (h.creatureKills ?? 0) + 1;
            const tier = GREAT_SPECS[quarry.kind]?.tier ?? 'common';
            const xpGain = Math.max(12, killXp(quarry.kind, tier) + (quarry.lv ?? 1) * 4);
            this.awardHunterXp(h, xpGain);
          }
        }
        continue;
      }

      // Patrol smoothly around home coordinates
      h.patrolAngle = ((h.patrolAngle ?? 0) + dt * 0.22) % (Math.PI * 2);
      const radius = 14 + (h.ladderIndex % 5) * 4;
      const gx = (h.homeX ?? h.x) + Math.cos(h.patrolAngle) * radius;
      const gz = (h.homeZ ?? h.z) + Math.sin(h.patrolAngle) * radius;
      if (Math.hypot(gx - h.x, gz - h.z) > 1.2) {
        this.stepToward(h, gx, gz, dt * h.speed * 0.55);
      }
      h.activity = `Patrolling ${regionOf(h.regionBiome).tier} lands`;
    }
  }

  /**
   * Periodically simulates patrolling and creature hunting for distant mercenaries across the
   * globe so they roam and level up naturally over time.
   *
   * @param {number} dt - Frame delta time in seconds.
   */
  simulateGlobalHunters(dt) {
    this.globalSimTimer = (this.globalSimTimer ?? 0) + dt;
    if (this.globalSimTimer < 2.0) return;
    const step = Math.min(12, this.globalSimTimer);
    this.globalSimTimer = 0;

    const p = this.game.player;
    const activeIds = new Set(this.active.map((h) => h.rosterId ?? h.id));
    const allyIds = new Set((this.game.command?.allies ?? []).map((a) => a.id));

    for (const h of this.roster) {
      if (this.defeated.has(h.id) || activeIds.has(h.id) || allyIds.has(h.id)) continue;
      if (p && Math.hypot(h.x - p.x, h.z - p.z) <= OVERLAND_APPROACH_DIST + 15) continue;

      h.patrolAngle = ((h.patrolAngle ?? 0) + step * 0.12) % (Math.PI * 2);
      const radius = 16 + (h.ladderIndex % 5) * 6;
      const nx = (h.homeX ?? h.x) + Math.cos(h.patrolAngle) * radius;
      const nz = (h.homeZ ?? h.z) + Math.sin(h.patrolAngle) * radius;
      const tile = this.game.gen?.tile?.(Math.floor(nx), Math.floor(nz));
      if (!tile || (!tile.water && !tile.lava)) {
        h.dir = Math.atan2(nx - h.x, nz - h.z);
        h.x = nx;
        h.z = nz;
        if (tile) {
          h.y = tile.h ?? h.y;
          h.regionBiome = tile.biome ?? h.regionBiome;
        }
      }

      // Simulated creature hunt in their regional biome
      const huntChance = Math.min(0.65, step * 0.08);
      const roll = hash2(Math.floor(h.x), Math.floor(h.z) + (h.creatureKills ?? 0), (this.game.seed ?? 1) + 409);
      if (roll < huntChance) {
        const reg = regionOf(h.regionBiome);
        const xpGain = Math.max(10, Math.round(12 + (reg.min + h.lv) * 0.65));
        h.creatureKills = (h.creatureKills ?? 0) + 1;
        h.activity = `Hunting creatures (${reg.tier})`;
        this.awardHunterXp(h, xpGain);
      } else {
        h.activity = `Roaming ${regionOf(h.regionBiome).tier} wilds`;
      }
    }
  }

  /**
   * Advances bounty dispatch timers, far-away overland pursuit, live roaming creature hunts,
   * signature combat skills, and archetype AI every frame.
   *
   * How: Runs world-roamer creature hunting + global background leveling, dispatches hunters up
   * to `desiredCount` (`1, 2, 3, 6, 12, 24, 50, ALL`) from their scattered continental positions,
   * marches distant hunters overland without pop-in teleportation, and executes close-range
   * archetype combat & anti-air skills inside `OVERLAND_APPROACH_DIST`.
   * Why: Makes all 100 mercenaries feel like living inhabitants of Emberglade who hunt creatures
   * to level up and genuinely travel across the world when pursuing your bounty.
   * Benefits:
   * - Zero nearby pop-spawn; distant hunters march across the map and appear moving on BigMap.
   * - Living world leveling keeps high-stakes hunts dynamic at every stage of the campaign.
   *
   * @param {number} dt - Frame delta time in seconds.
   */
  tick(dt) {
    const g = this.game, p = g.player;
    this.tickWorldRoamers(dt);
    this.simulateGlobalHunters(dt);

    const need = this.desiredCount;

    if (need <= 0) {
      if (this.bountyActive.length) this.callOff('calm');
      this.dispatchTimer = 0;
      if (!this.active.length) return;
    }

    if (this.bountyActive.length < need) {
      this.dispatchTimer -= dt;
      if (this.dispatchTimer <= 0) {
        const missing = need - this.bountyActive.length;
        const batch = missing >= 24 ? Math.min(missing, 16) : missing >= 6 ? Math.min(missing, 4) : Math.min(missing, 2);
        const silentBatch = batch >= 3;
        let dispatched = 0;
        for (let i = 0; i < batch; i++) {
          if (this.dispatchHunter(null, { silent: silentBatch })) dispatched++;
          else break;
        }
        if (silentBatch && dispatched > 0) {
          const bounty = g.law?.bountyLevel ?? 1;
          if (bounty >= MAX_BOUNTY) {
            g.toast(`APEX ANATHEMA: ${this.bountyActive.length} Mercenaries & Guild Enforcers across the globe are hunting you!`);
          } else {
            g.toast(`${dispatched} distant hunters (${this.bountyActive.length}/${need}) have taken your bounty trail!`);
          }
        }
        this.dispatchTimer = this.bountyActive.length < need ? (dispatched > 0 ? 0.45 : 3) : 6;
      }
    }

    for (const h of [...this.active]) {
      const arch = ARCHETYPES[h.archetype] ?? ARCHETYPES.vanguard;
      const here = g.gen.tile(Math.floor(h.x), Math.floor(h.z));
      h.y = floorFor(here, h.y ?? here.h, { up: STEP.up, down: 3.05, height: STEP.height }) ?? floorBelow(here, h.y ?? here.h);
      h.moving = false;
      h.swing = Math.max(0, (h.swing ?? 0) - dt);
      h.cool = Math.max(0, (h.cool ?? 0) - dt);
      if (h.enraged > 0) h.enraged = Math.max(0, h.enraged - dt);
      if (h.dashCool > 0) h.dashCool = Math.max(0, h.dashCool - dt);
      if (h.skillCool) {
        for (const sid of Object.keys(h.skillCool)) {
          if (h.skillCool[sid] > 0) h.skillCool[sid] = Math.max(0, h.skillCool[sid] - dt);
        }
      }

      if (h.stun > 0) {
        h.stun -= dt;
        h.draw = Math.max(0, (h.draw ?? 0) - dt * 3);
        continue;
      }

      const dx = p.x - h.x, dz = p.z - h.z, d = Math.hypot(dx, dz) || 0.001;
      h.dir = Math.atan2(dx, dz);

      const tierMeta = g.law?.tierMeta;
      const speedMul = tierMeta?.speedMul ?? 1;
      const exileCity = g.gen?.exileCity;

      // Sanctuary Peace Ward: inside the Great Exile Pardon City of Velaris, hunters halt outside the gates
      if (inExileSanctuary(exileCity, p.x, p.z)) {
        if (inExileSanctuary(exileCity, h.x, h.z)) {
          // Step back outside the Sanctuary Ward perimeter
          const outAng = Math.atan2(h.z - exileCity.z, h.x - exileCity.x);
          this.stepToward(h, exileCity.x + Math.cos(outAng) * 16, exileCity.z + Math.sin(outAng) * 16, dt * h.speed);
        }
        continue;
      }

      if (!h.taunted && d < 22) {
        h.taunted = true;
        g.toast(`${h.shortName}, ${h.title}: "${h.cry}"`);
        g.emit('hunter', { state: 'spotted', hunter: h });
      }

      if (h.pinnedSite) {
        const siteDist = Math.hypot(p.x - h.siteX, p.z - h.siteZ);
        if (siteDist > 92) {
          this.clearSiteFighters(h.pinnedSite);
          continue;
        }
        // Keep Fortress/Story defenders leashed near their post when player hasn't stepped in yet
        if (siteDist > 48 && Math.hypot(h.x - h.siteX, h.z - h.siteZ) > 18) {
          this.stepToward(h, h.siteX, h.siteZ, dt * h.speed * 0.85);
          continue;
        }
      } else if (d > OVERLAND_APPROACH_DIST) {
        // Genuine overland pursuit from across the globe (never teleports/auto-spawns beside player)
        const effSpeed = h.speed * speedMul;
        const travelSpeed = Math.max(effSpeed * 3.5, Math.min(180, d * 0.12));
        const maxStep = Math.max(0, d - (OVERLAND_APPROACH_DIST - 4));
        const move = Math.min(maxStep, travelSpeed * dt);
        h.x += (dx / d) * move;
        h.z += (dz / d) * move;
        h.y = g.ground(h.x, h.z);
        h.moving = move > 0;
        h.activity = `Pursuing (${Math.round(Math.max(0, d - move))}m away)`;
        this.syncToRoster(h);
        continue;
      }
      h.retrack = 0;
      if (!h.pinnedSite) this.syncToRoster(h);

      const airborne = !!(g.vehicle?.air || g.flying) || (p.y - h.y) > 2.5;

      // Attempt signature combat skill (works on both grounded AND airborne/air-vehicle players!)
      if (this.useSkill(h, d, dx, dz, airborne)) continue;

      const dmgScale = (h.enraged > 0 ? 1.35 : 1) * (tierMeta?.dmgMul ?? 1) * (g.rules?.enemyDamage ?? 1);
      const effSpeed = h.speed * speedMul;

      // Anti-air engagement: ALL hunters (melee throwing spears, archers, wand/staff casters) attack airborne players!
      if (airborne) {
        const skyRange = arch.style === 'bow' || arch.style === 'magic' ? 44 : 38;
        if (d > skyRange * 0.72) {
          this.stepToward(h, p.x, p.z, dt * effSpeed);
        }
        if (d <= skyRange) {
          const reload = arch.reload ?? 1.65;
          h.draw = arch.style === 'bow' ? Math.max(0, Math.min(1, 1 - h.cool / reload)) : 0;
          const from = { x: h.x + Math.sin(h.dir) * 0.45, y: h.y + 1.45, z: h.z + Math.cos(h.dir) * 0.45 };
          if (h.cool <= 0 && g.canSee(from.x, from.y, from.z, p.x, p.y + 1, p.z)) {
            h.cool = reload;
            h.draw = 0;
            h.swing = arch.style === 'bow' ? 0 : 0.36;
            const projKind = arch.style === 'magic' ? 'bolt' : 'arrow';
            const shotSpeed = arch.style === 'magic' ? 35 : 36;
            const shotDmg = h.hit * (arch.style === 'magic' ? 0.92 : arch.style === 'bow' ? 0.82 : 0.88) * dmgScale;
            g.looseAtPlayer(from, projKind, shotDmg, { speed: shotSpeed, lead: true, antiAir: true });
          }
        }
        continue;
      }

      if (arch.style === 'bow' || arch.style === 'magic') {
        const keep = arch.keep ?? 10;
        const reload = arch.reload ?? 1.8;
        if (d > arch.range - 1) {
          this.stepToward(h, p.x, p.z, Math.min(d - keep, dt * effSpeed));
          h.draw = Math.max(0, (h.draw ?? 0) - dt * 3);
        } else if (d < keep * 0.55) {
          const bx = h.x - (dx / d) * 6, bz = h.z - (dz / d) * 6;
          this.stepToward(h, bx, bz, dt * effSpeed * 0.85);
          h.dir = Math.atan2(dx, dz);
        }
        if (d <= arch.range) {
          h.draw = arch.style === 'bow' ? Math.max(0, Math.min(1, 1 - h.cool / reload)) : 0;
          const from = { x: h.x + Math.sin(h.dir) * 0.45, y: h.y + 1.35, z: h.z + Math.cos(h.dir) * 0.45 };
          if (h.cool <= 0 && g.canSee(from.x, from.y, from.z, p.x, p.y + 1, p.z)) {
            h.cool = reload;
            h.draw = 0;
            h.swing = arch.style === 'magic' ? 0.35 : 0;
            const projKind = arch.style === 'magic' ? 'bolt' : 'arrow';
            const shotDmg = h.hit * (arch.style === 'magic' ? 0.85 : 0.72) * dmgScale;
            g.looseAtPlayer(from, projKind, shotDmg, arch.style === 'magic' ? { speed: 24 } : null);
          }
        }
        continue;
      }

      let moveSpeed = effSpeed;
      if (arch.dashCool && h.dashCool <= 0 && d > 4 && d < 14) {
        moveSpeed *= 2.1;
        h.dashCool = arch.dashCool;
      }
      const reach = arch.range ?? MELEE_REACH;
      if (d > reach - 0.15) {
        this.stepToward(h, p.x, p.z, Math.min(d - reach + 0.25, dt * moveSpeed));
      }
      if (d <= reach && h.cool <= 0 && Math.abs(p.y - h.y) < 2.2 && g.canSee(h.x, h.y + 1, h.z, p.x, p.y + 1, p.z)) {
        h.cool = HUNTER_SWING;
        h.swing = 0.32;
        g.hurt(h.hit * dmgScale, { x: h.x, z: h.z, mercenary: h });
      }
    }
  }
}

/**
 * Resolves the active dynamic music mood (`'explore'`, `'hunted'`, `'chased'`, or `'combat'`) from
 * live game state so the Web Audio soundtrack adapts seamlessly to fights and bounty pursuits.
 *
 * How: Prioritizes close-quarters combat (`'combat'`), then active pursuit (`'chased'`), then
 * lingering outlaw tension (`'hunted'`), falling back to peaceful `'explore'`.
 * Why: Pure rules function testable without an `AudioContext`.
 * Benefits:
 * - Instant, reliable soundtrack transitions across all gameplay states.
 *
 * @param {Object} game - Live `Game` instance.
 * @returns {'explore'|'hunted'|'chased'|'combat'} Current soundtrack mood.
 */
export function resolveMusicMood(game) {
  if (!game?.player) return 'explore';
  const p = game.player;
  const hunters = game.mercenaries?.active ?? [];
  const nearDist = (e) => Math.hypot(e.x - p.x, e.z - p.z);

  const hunterClose = hunters.some((h) => nearDist(h) <= 13);
  const guardClose = (game.villagers?.list ?? []).some((v) => game.law?.hostile(v) && nearDist(v) <= 12);
  const enemyClose = (game.enemies ?? []).some((e) => nearDist(e) <= 12);
  const keeperActive = !!game.encounters?.active && nearDist(game.encounters.active) <= 32;
  if (hunterClose || guardClose || keeperActive || (game.inCombat && (enemyClose || hunters.some((h) => nearDist(h) <= 28)))) {
    return 'combat';
  }

  const hunterChasing = hunters.some((h) => nearDist(h) <= 46);
  const guardChasing = (game.villagers?.list ?? []).some((v) => v.chase && nearDist(v) <= 42);
  if (hunterChasing || guardChasing) return 'chased';

  if ((game.law?.bountyLevel ?? 0) > 0 || hunters.length > 0) return 'hunted';

  return 'explore';
}
