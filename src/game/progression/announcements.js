/**
 * Assassin's Creed Odyssey-style UI Console Announcement & World Zone Transition Engine.
 *
 * How: Provides pure announcement payload builders for major combat victories (Legendary, Mythical /
 * The Twelve, Abomination, and Absolute creatures; Mercenaries and Adventurers' Guild Enforcers;
 * Ancient Keeper Hearths), bounty escalations, and a stateful `ZoneTracker` that monitors player
 * coordinates to detect transitions across regions (biomes & rugged landforms), Restricted
 * Fortresses (castle curtain walls), Great Creature Territories & Twelve Seal Sites, the Great
 * Exile Pardon City of Velaris Sanctuary Ward, villages, ports, landmarks, and Hesper's camp.
 * Why: Previously high-impact moments like slaying a Legendary boss, defeating a Tier 1 Mercenary,
 * stepping into a fortified castle, or entering a brand-new biome only produced tiny bottom-left
 * toasts that blended in with routine wood-chopping alerts. Centralizing announcement construction
 * and spatial zone detection in a pure game-layer module gives Emberglade iconic, console-grade
 * RPG presentation while keeping all rules 100% unit-testable without a DOM or Three.js renderer.
 * Benefits:
 * - Zero DOM or Three.js dependencies; pure deterministic logic testable in Vitest.
 * - Priority-aware deduplication and per-zone cooldowns prevent banner spam when crossing borders.
 * - Maintains both live persistent zone state (`zoneState`, for the AC Odyssey "RESTRICTED FORTRESS"
 *   strip) and a rolling recent announcement history log (`history`).
 *
 * @module game/announcements
 */
import { isGreat, isTwelve, levelOf, tierName, LORE, TWELVE } from '../creatures/mythics.js';
import { placeName, BIOMES } from '../../world/terrain/biomes.js';
import { regionOf, regionBandText } from '../../world/geography/regions.js';
import { withinWalls } from '../../world/settlements/structures.js';
import { castleMight, rankLevel } from '../settlements/garrison.js';
import { inExileSanctuary } from '../../world/settlements/exile-city.js';
import { TERRITORY_RADIUS, ARENA_MAX, arenaRadius } from '../creatures/territories.js';
import { MAX_HEAT } from '../settlements/law.js';

/** Priority levels determining whether an incoming announcement jumps ahead of queued entries. */
export const ANNOUNCE_PRIORITY = Object.freeze({
  landmark: 45,
  region: 55,
  settlement: 60,
  discover: 68,
  sanctuary: 75,
  fortress: 78,
  territory: 82,
  restricted: 88,
  bounty: 90,
  victory: 96,
  mythic: 105,
  absolute: 115,
});

/** Seconds before re-announcing the exact same region or zone on rapid border ping-ponging. */
export const REGION_COOLDOWN = 20;
export const ZONE_COOLDOWN = 24;
export const ZONE_SCAN_INTERVAL = 0.35;
export const MAX_HISTORY = 30;

const WHOLE = new Intl.NumberFormat('en');

/**
 * Formats an integer count or reward value with thousands separators (e.g., `12,400`).
 *
 * How: Uses a shared `Intl.NumberFormat('en')` formatter on rounded finite numbers.
 * Why: Keeps XP and coin payouts crisp and legible on large cinematic victory banners.
 * Benefits:
 * - Consistent number formatting across boss defeats and mercenary bounty payouts.
 *
 * @param {number} value - Numeric reward value.
 * @returns {string} Formatted integer string.
 */
export const formatCount = (value) => WHOLE.format(Math.max(0, Math.round(Number.isFinite(value) ? value : 0)));

const LANDMARK_SUBTITLES = Object.freeze({
  lighthouse: 'Coastal Lighthouse · Safe Beacon',
  ruin: 'Ancient Ruined House · Restorable Hearth',
  cottage: 'Secluded Countryside Cottage',
  wreck: 'Beached Shipwreck · Salvage & Treasure',
  pier: 'Coastal Timber Pier',
  port: 'Harbour Settlement · Boats & Cargo Contracts',
});

/**
 * Builds a console announcement payload when the player defeats a Great Creature
 * (Legendary, Mythical / The Twelve, Abomination, or Absolute tier).
 *
 * How: Checks `isGreat(tier)` (returning `null` for Common, Rare, or Unique foes), resolves
 * creature display name, grade/tier label, canonical level, Twelve seal metadata if applicable,
 * XP reward, and optional special tier armor drop names, then selects the matching AC Odyssey
 * theme, emblem, priority, duration, and ceremonial audio sting.
 * Why: Defeating a Legendary creature or higher is a major progression milestone that deserves a
 * heroic, unmistakable console celebration instead of a fleeting corner toast.
 * Benefits:
 * - Automatically covers every Legendary, Mythical (The Twelve), Abomination, and Absolute boss.
 * - Highlights first-time kills, unlocked Twelve Seals, XP awards, and special set armor drops.
 *
 * @param {Object} params - Defeat event details.
 * @param {string} params.kind - Enemy kind identifier in `ENEMY_KINDS` / `LORE`.
 * @param {string} params.tier - Creature tier (`'legendary' | 'mythical' | 'abomination' | 'absolute'`).
 * @param {number} [params.xp=0] - Total XP awarded for the defeat.
 * @param {number} [params.slainCount=1] - Cumulative times this creature kind has been slain.
 * @param {string[]} [params.dropNames=[]] - Display names of any special creature-tier armor pieces dropped.
 * @returns {Object|null} Normalized announcement payload, or `null` if below Legendary tier.
 */
export function buildCreatureDefeatAnnouncement({ kind, tier, xp = 0, slainCount = 1, dropNames = [] }) {
  if (!isGreat(tier)) return null;
  const name = LORE[kind]?.name ?? kind;
  const lv = levelOf(kind, tier);
  const grade = tierName(kind, tier);
  const twelve = isTwelve(kind) ? TWELVE[kind] : null;

  let theme = 'legendary';
  let eyebrow = 'LEGENDARY CREATURE DEFEATED';
  let emblem = 'laurel_beast';
  let priority = ANNOUNCE_PRIORITY.victory;
  let duration = 5600;
  let sfx = 'announce_victory';

  if (tier === 'absolute') {
    theme = 'absolute';
    eyebrow = 'ABSOLUTE ENTITY VANQUISHED';
    emblem = 'titan_crest';
    priority = ANNOUNCE_PRIORITY.absolute;
    duration = 7000;
    sfx = 'announce_mythic';
  } else if (tier === 'abomination') {
    theme = 'abomination';
    eyebrow = 'ABOMINATION VANQUISHED';
    emblem = 'skull_laurel';
    priority = ANNOUNCE_PRIORITY.mythic;
    duration = 6400;
    sfx = 'announce_mythic';
  } else if (tier === 'mythical') {
    theme = 'mythical';
    eyebrow = twelve ? 'GUARDIAN OF THE TWELVE FALLEN' : 'MYTHICAL CREATURE DEFEATED';
    emblem = 'seal_crown';
    priority = ANNOUNCE_PRIORITY.mythic;
    duration = 6400;
    sfx = 'announce_mythic';
  }

  const subParts = [grade, `Lv ${lv}`];
  if (twelve) subParts.push(`${twelve.seal} Unlocked`);
  else if (slainCount === 1) subParts.push('First Victory');

  const chips = [];
  if (xp > 0) chips.push(`+${formatCount(xp)} XP`);
  if (dropNames.length) chips.push(`Set Drop: ${dropNames.join(', ')}`);
  if (slainCount > 1) chips.push(`Slain ×${slainCount}`);

  return {
    id: `creature_defeat:${kind}`,
    kind: 'creature_defeat',
    theme,
    emblem,
    eyebrow,
    title: name,
    subtitle: subParts.join(' · '),
    chips,
    priority,
    duration,
    sfx,
    shimmer: true,
  };
}

/**
 * Builds a console announcement payload when the player defeats a Mercenary or Adventurers' Guild
 * Enforcer in bounty combat.
 *
 * How: Extracts the hunter's display name, epithet (`title`), faction (`'mercenary'` vs `'guild'`),
 * Mercenary Tier or Guild Rank, combat level, coin bounty, XP earned, loot item text, and cumulative
 * hunter kill count, styling Guild Enforcers in imperial cobalt-gold and Free-Company Mercenaries in
 * Spartan crimson-gold.
 * Why: Mirrors AC Odyssey's signature "MERCENARY DEFEATED" console banner with crest, title, and
 * reward strip so every rival duel ends with unmistakable triumph.
 * Benefits:
 * - Clearly differentiates Mercenaries (Tiers 9–1) from Guild Enforcers (Ranks E–EX).
 * - Displays all combat rewards cleanly in structured chips beneath the sculpted title.
 *
 * @param {Object} params - Defeated hunter details.
 * @param {Object} params.hunter - Defeated hunter instance (`id`, `name`, `shortName`, `title`, `faction`, `tier`, `guildRank`, `lv`).
 * @param {number} [params.coins=0] - Coin bounty awarded.
 * @param {number} [params.xp=0] - XP awarded.
 * @param {string} [params.lootName=''] - Formatted loot string (e.g., `'2 Diamond'`).
 * @param {number} [params.kills=1] - Total hunters defeated in this world.
 * @returns {Object} Normalized announcement payload.
 */
export function buildMercenaryDefeatAnnouncement({ hunter, coins = 0, xp = 0, lootName = '', kills = 1 }) {
  const isGuild = hunter?.faction === 'guild';
  const rankLabel = isGuild
    ? `Rank ${hunter.guildRank ?? 'E'} Guild Enforcer`
    : `Tier ${hunter?.tier ?? 9} Mercenary`;
  const title = hunter?.shortName || hunter?.name || 'Bounty Hunter';
  const epithet = hunter?.title ? `${hunter.title} · ` : '';
  const chips = [];
  if (coins > 0) chips.push(`+${formatCount(coins)} Coins`);
  if (xp > 0) chips.push(`+${formatCount(xp)} XP`);
  if (lootName) chips.push(lootName);
  if (kills > 0) chips.push(`Rivals Defeated: ${kills}`);

  return {
    id: `mercenary_defeat:${hunter?.id ?? title}`,
    kind: 'mercenary_defeat',
    theme: isGuild ? 'guild' : 'mercenary',
    emblem: isGuild ? 'guild_crest' : 'spartan_helm',
    eyebrow: isGuild ? 'GUILD ENFORCER VANQUISHED' : 'MERCENARY DEFEATED',
    title,
    subtitle: `${epithet}${rankLabel} · Lv ${hunter?.lv ?? 1}`,
    chips,
    priority: ANNOUNCE_PRIORITY.victory,
    duration: 5600,
    sfx: 'hunter_down',
    shimmer: true,
  };
}

/**
 * Builds an announcement payload when a Mercenary or Guild Enforcer enters pursuit on the player's
 * trail.
 *
 * How: Formats the hunter's rank/tier, name, epithet, level, and sponsoring settlement into a
 * high-priority arrival banner styled after AC Odyssey's "MERCENARY NEARBY" / bounty warning.
 * Why: Replaces generic boxed herald text with a rich themed console announcement complete with
 * Spartan helmet or Guild crest and hunter metadata.
 * Benefits:
 * - Immediate situational awareness of who is hunting you, their level, and who hired them.
 *
 * @param {Object} hunter - Dispatched hunter object.
 * @returns {Object} Normalized announcement payload.
 */
export function buildHunterArrivalAnnouncement(hunter) {
  const isGuild = hunter?.faction === 'guild';
  const eyebrow = isGuild
    ? `RANK ${hunter.guildRank ?? 'E'} GUILD ENFORCER IN PURSUIT`
    : `TIER ${hunter?.tier ?? 9} MERCENARY ON YOUR TRAIL`;
  const title = hunter?.shortName || hunter?.name || 'Bounty Hunter';
  const subParts = [];
  if (hunter?.title) subParts.push(hunter.title);
  subParts.push(`Lv ${hunter?.lv ?? 1}`);
  if (hunter?.sponsor) subParts.push(`Hired by ${hunter.sponsor}`);

  return {
    id: `hunter_arrival:${hunter?.id ?? title}`,
    kind: 'hunter_arrival',
    theme: isGuild ? 'guild' : 'mercenary',
    emblem: isGuild ? 'guild_crest' : 'spartan_helm',
    eyebrow,
    title,
    subtitle: subParts.join(' · '),
    chips: hunter?.archetypeLabel ? [hunter.archetypeLabel] : [],
    priority: ANNOUNCE_PRIORITY.bounty - 2,
    duration: 4600,
    sfx: isGuild ? 'guild_horn' : 'bounty',
    shimmer: false,
  };
}

/**
 * Builds an announcement payload when the player's global Bounty Tier rises (Levels 1–8).
 *
 * How: Elevates Extreme Bounty Levels (`6..8`: Blood Oath, Crimson Purge, Apex Anathema) into a
 * crimson-magenta decree banner while formatting standard levels (`1..5`) with helmet pips.
 * Why: Escalating outlaw status is central to AC Odyssey's tension loop and should feel dramatic.
 * Benefits:
 * - Communicates exact bounty tier, penalties, and whether Velaris pardon is required.
 *
 * @param {Object} params - Bounty escalation payload.
 * @param {number} params.level - New bounty level (`1..8`).
 * @param {Object} [params.tierMeta] - Metadata entry from `BOUNTY_TIERS`.
 * @param {string} [params.place] - Settlement where the offense occurred.
 * @param {string} [params.why] - Offense reason (`'guild_crime'`, `'damage'`, etc.).
 * @returns {Object} Normalized announcement payload.
 */
export function buildBountyAnnouncement({ level = 1, tierMeta = null, place = '', why = '' }) {
  const extreme = !!tierMeta?.extreme || level >= 6;
  const label = tierMeta?.label || `Bounty Level ${level}`;
  const eyebrow = extreme ? `EXTREME BOUNTY DECREE · LEVEL ${level}` : `BOUNTY LEVEL ${level}`;
  const subtitle = extreme
    ? (tierMeta?.penaltyText || 'Apex Hunters Dispatched · Seek Pardon at City of Velaris')
    : `${why === 'guild_crime' ? "Adventurers' Guild" : (place || 'The Realm')} Has Placed a Price on Your Head`;

  return {
    id: `bounty:${level}`,
    kind: 'bounty',
    theme: extreme ? 'abomination' : 'restricted',
    emblem: 'spartan_helm',
    eyebrow,
    title: label,
    subtitle,
    chips: [`${level} Active Hunter${level === 1 ? '' : 's'} Max`],
    priority: ANNOUNCE_PRIORITY.bounty + (extreme ? 4 : 0),
    duration: extreme ? 5800 : 4500,
    sfx: why === 'guild_crime' ? 'guild_horn' : 'bounty',
    shimmer: extreme,
  };
}

/**
 * Builds an announcement payload when an Ancient Keeper Sanctum is discovered or restored.
 *
 * How: Differentiates `'discovered'` (sanctum entry) from `'restored'` (boss defeated & hearth lit),
 * formatting the Keeper's name, site title, and unlocked carving recipe.
 * Why: Gives the 12 Ancient Keepers the same console prestige as Twelve Seal Guardians.
 * Benefits:
 * - Reinforces exploration and hearth-restoration milestones clearly.
 *
 * @param {'discovered'|'restored'} state - Keeper milestone state.
 * @param {Object} spec - Keeper specification `{ id, name, site, tier }`.
 * @param {string} [carving=''] - Unlocked carving display name when restored.
 * @returns {Object} Normalized announcement payload.
 */
export function buildKeeperAnnouncement(state, spec, carving = '') {
  const restored = state === 'restored';
  return {
    id: `keeper:${state}:${spec.id}`,
    kind: restored ? 'keeper_restored' : 'keeper_discovered',
    theme: restored ? 'mythical' : 'landmark',
    emblem: 'seal_crown',
    eyebrow: restored ? 'ANCIENT HEARTH RESTORED' : 'SANCTUM DISCOVERED',
    title: spec.site,
    subtitle: restored
      ? `${spec.name} Quieted${carving ? ` · Recipe Learned: ${carving}` : ''}`
      : `Guarded by ${spec.name} · Marked on World Map`,
    chips: [],
    priority: restored ? ANNOUNCE_PRIORITY.victory - 2 : ANNOUNCE_PRIORITY.discover,
    duration: restored ? 5400 : 4200,
    sfx: restored ? 'announce_victory' : 'announce_discover',
    shimmer: restored,
  };
}

/**
 * Builds a console announcement payload when entering or discovering a named world Region
 * (e.g., `Dewhaven` Lv 1–10, `Greenhollow` Lv 10–20, or fallback biome/landform zones).
 *
 * How: Resolves region progression metadata (`regionOf`), prefers an explicit per-region level
 * `band` when provided (falling back to `regionBandText(biomeId)`), distinguishes first-time
 * discovery from return visits, and appends harsh climate warnings (Freezing, Scorching, Boiling Sea).
 * Why: Aligns region-crossing banners with the exact region names and sub-bands drawn on the World
 * Map so players never see conflicting labels like `Green Meadow · Lv 1–35` inside `Dewhaven · Lv 1–10`.
 * Benefits:
 * - Region discovery banners match the World Map name and exact level range 1:1.
 * - Preserves full backwards compatibility when called with only `biomeId` and `regionName`.
 *
 * @param {Object} params - Region transition parameters.
 * @param {string} params.biomeId - Canonical biome/tier key (`'meadow'`, `'volcano'`, `'ocean'`, etc.).
 * @param {string} params.regionName - Human-readable display name (e.g., `'Dewhaven'`, `'Volcano'`).
 * @param {string} [params.band] - Optional explicit level band label (e.g., `'Lv 1–10'`).
 * @param {boolean} [params.discovered=false] - True if entering this biome tier for the very first time.
 * @param {{ frost?: boolean, heat?: boolean, boiling?: boolean }} [params.hazards={}] - Environmental warnings.
 * @returns {Object} Normalized announcement payload.
 */
export function buildRegionAnnouncement({ biomeId, regionName, band, discovered = false, hazards = {} }) {
  const meta = regionOf(biomeId);
  const resolvedBand = band ?? regionBandText(biomeId);
  const chips = [resolvedBand, `${meta.tier} Region`];
  if (hazards.boiling) chips.push('Boiling Sea · Submarine Only');
  else if (hazards.frost) chips.push('Freezing Climate · Fur Gear Needed');
  else if (hazards.heat) chips.push('Scorching Climate · Crystal Gear Needed');

  return {
    id: `region:${biomeId}:${regionName}`,
    kind: 'region',
    theme: discovered ? 'discover' : 'region',
    emblem: 'compass',
    eyebrow: discovered ? 'NEW REGION DISCOVERED' : 'ENTERING REGION',
    title: regionName,
    subtitle: `${resolvedBand} · ${meta.tier} Territory`,
    chips,
    priority: discovered ? ANNOUNCE_PRIORITY.discover : ANNOUNCE_PRIORITY.region,
    duration: discovered ? 4600 : 3800,
    sfx: discovered ? 'announce_discover' : 'announce_region',
    shimmer: discovered,
    replaceGroup: 'region',
  };
}

/**
 * Builds a console announcement payload and persistent zone-strip descriptor for entering a
 * Restricted Fortress (inside a castle's curtain walls), Great Creature Territory / Twelve Seal Site,
 * Sanctuary Ward (City of Velaris), Village, Port, Landmark, or Hesper's Camp.
 *
 * How: Inspects the resolved spatial zone record and live law/bounty state (`heat`, `bountyLevel`),
 * returning `{ announcement, strip }` where `strip` drives the slim AC Odyssey persistent area pill
 * below the compass while inside restricted fortresses, boss lairs, or sanctuary wards (`null` for
 * ordinary open settlements/landmarks).
 * Why: In AC Odyssey, stepping inside a military fortress or restricted area triggers both an
 * atmospheric warning banner AND a persistent crimson "RESTRICTED AREA" strip until you exit.
 * Benefits:
 * - Unified source of truth for both transient banners and persistent area status strips.
 * - Escalates castle fortresses seamlessly between guarded caution and active hostile alert.
 *
 * @param {Object} zone - Resolved spatial zone descriptor from `ZoneTracker.inspectAt()`.
 * @param {Object} [context={}] - Live contextual flags (`heat`, `bountyLevel`, `firstVisit`).
 * @returns {{ announcement: Object|null, strip: Object|null }} Banner payload and persistent area strip state.
 */
export function buildZoneFeedback(zone, context = {}) {
  if (!zone) return { announcement: null, strip: null };

  if (zone.kind === 'fortress') {
    const heat = Math.max(0, Math.min(MAX_HEAT, context.heat ?? 0));
    const hostile = heat > 0 || (context.bountyLevel ?? 0) >= 3;
    const stars = heat > 0 ? '★'.repeat(heat) : '';
    const lvRange = zone.minLv && zone.maxLv ? `Lv ${zone.minLv}–${zone.maxLv} Garrison` : 'Fortified Garrison';
    const eyebrow = hostile ? 'RESTRICTED FORTRESS · HOSTILE' : 'RESTRICTED FORTRESS';
    const subtitle = hostile
      ? `${stars ? `Wanted ${stars} · ` : ''}Garrison & Wall Towers Will Attack On Sight`
      : `Fortified Citadel · ${lvRange} · Hostile If Provoked`;
    const strip = {
      key: zone.key,
      tone: hostile ? 'hostile' : 'fortress',
      emblem: hostile ? 'fortress_alert' : 'fortress',
      label: hostile ? 'HOSTILE RESTRICTED FORTRESS' : 'RESTRICTED FORTRESS',
      detail: hostile && stars ? `${zone.name} · Wanted ${stars}` : zone.name,
    };
    const announcement = {
      id: `zone:${zone.key}:${hostile ? 'hostile' : 'guarded'}`,
      kind: 'fortress',
      theme: hostile ? 'restricted' : 'fortress',
      emblem: hostile ? 'fortress_alert' : 'fortress',
      eyebrow,
      title: zone.name,
      subtitle,
      chips: [lvRange, hostile ? 'Defences Active' : 'Restricted Walls'],
      priority: hostile ? ANNOUNCE_PRIORITY.restricted : ANNOUNCE_PRIORITY.fortress,
      duration: hostile ? 4800 : 4200,
      sfx: 'announce_restricted',
      shimmer: false,
      replaceGroup: 'zone',
    };
    return { announcement, strip };
  }

  if (zone.kind === 'territory') {
    const twelve = !!zone.twelve;
    const theme = zone.tier === 'absolute'
      ? 'absolute'
      : zone.tier === 'abomination'
        ? 'abomination'
        : twelve || zone.tier === 'mythical'
          ? 'mythical'
          : 'territory';
    const eyebrow = twelve ? 'RESTRICTED SEAL SITE · THE TWELVE' : 'RESTRICTED TERRITORY · GREAT BEAST';
    const subtitle = `${zone.grade} · Lv ${zone.level} · ${zone.alive ? 'Guardian Active' : 'Slain — Dormant'}`;
    const strip = {
      key: zone.key,
      tone: twelve ? 'mythical' : zone.tier === 'abomination' || zone.tier === 'absolute' ? 'hostile' : 'territory',
      emblem: twelve ? 'seal_crown' : 'beast_lair',
      label: twelve ? 'SACRED SEAL SITE' : 'GREAT CREATURE TERRITORY',
      detail: `${zone.creatureName} · Lv ${zone.level}`,
    };
    const announcement = {
      id: `zone:${zone.key}`,
      kind: 'territory',
      theme,
      emblem: twelve ? 'seal_crown' : 'beast_lair',
      eyebrow,
      title: zone.name,
      subtitle,
      chips: [zone.grade, `Lv ${zone.level}`, zone.seal ? zone.seal : (zone.alive ? 'Hostile Lair' : 'Lair Cleared')],
      priority: ANNOUNCE_PRIORITY.territory,
      duration: 4600,
      sfx: 'announce_restricted',
      shimmer: twelve,
      replaceGroup: 'zone',
    };
    return { announcement, strip };
  }

  if (zone.kind === 'sanctuary') {
    const bounty = context.bountyLevel ?? 0;
    const strip = {
      key: zone.key,
      tone: 'sanctuary',
      emblem: 'sanctuary',
      label: 'SANCTUARY WARD',
      detail: bounty > 0 ? `${zone.name} · Hunters Halted · Pardon Available` : `${zone.name} · Neutral Refuge`,
    };
    const announcement = {
      id: `zone:${zone.key}`,
      kind: 'sanctuary',
      theme: 'sanctuary',
      emblem: 'sanctuary',
      eyebrow: 'SANCTUARY WARD',
      title: zone.name,
      subtitle: bounty > 0
        ? 'Pursuing Hunters Halted at the Gates · Speak to High Arbiter Morvain'
        : 'Great Exile Pardon City · Neutral Sanctuary Ground',
      chips: ['Peace Ward Active', bounty > 0 ? 'Bounty Pardon Available' : 'Safe Refuge'],
      priority: ANNOUNCE_PRIORITY.sanctuary,
      duration: 4600,
      sfx: 'announce_discover',
      shimmer: true,
      replaceGroup: 'zone',
    };
    return { announcement, strip };
  }

  if (zone.kind === 'village' || zone.kind === 'port') {
    const heat = Math.max(0, Math.min(MAX_HEAT, context.heat ?? 0));
    const hostile = heat > 0;
    const isPort = zone.kind === 'port';
    const eyebrow = hostile
      ? `HOSTILE ${isPort ? 'PORT' : 'VILLAGE'}`
      : `ENTERING ${isPort ? 'PORT' : 'VILLAGE'}`;
    const subtitle = hostile
      ? `Wanted ${'★'.repeat(heat)} · Local Watch & Bounty Hunters Hostile`
      : isPort
        ? LANDMARK_SUBTITLES.port
        : 'Timber Settlement · Traders, Villagers & Guild Board';
    const strip = hostile
      ? {
          key: zone.key,
          tone: 'hostile',
          emblem: 'fortress_alert',
          label: 'HOSTILE SETTLEMENT',
          detail: `${zone.name} · Wanted ${'★'.repeat(heat)}`,
        }
      : null;
    const announcement = {
      id: `zone:${zone.key}:${hostile ? 'hostile' : 'safe'}`,
      kind: zone.kind,
      theme: hostile ? 'restricted' : 'settlement',
      emblem: hostile ? 'fortress_alert' : 'settlement',
      eyebrow,
      title: zone.name,
      subtitle,
      chips: hostile ? [`Wanted ${'★'.repeat(heat)}`] : [isPort ? 'Harbourmaster' : 'Safe Haven'],
      priority: hostile ? ANNOUNCE_PRIORITY.restricted - 4 : ANNOUNCE_PRIORITY.settlement,
      duration: 4000,
      sfx: hostile ? 'announce_restricted' : 'announce_region',
      shimmer: false,
      replaceGroup: 'zone',
    };
    return { announcement, strip };
  }

  if (zone.kind === 'dungeon') {
    const label = zone.rank ? `RANK ${zone.rank} DUNGEON` : 'DUNGEON GATE';
    const subtitle = `${zone.tierName || 'Dungeon'} · ${zone.totalFloors || 1} Floor${zone.totalFloors === 1 ? '' : 's'}${zone.managed ? ' · Guild-Managed Gate' : ' · Wild Rift'}`;
    const strip = {
      key: zone.key,
      tone: zone.tier >= 4 ? 'mythical' : 'territory',
      emblem: 'beast_lair',
      label,
      detail: zone.name,
    };
    const announcement = {
      id: `zone:${zone.key}`,
      kind: 'dungeon',
      theme: zone.tier >= 4 ? 'mythical' : 'territory',
      emblem: 'beast_lair',
      eyebrow: `ENTERING ${label}`,
      title: zone.name,
      subtitle,
      chips: [zone.rank ? `Rank ${zone.rank}` : 'Dungeon', `${zone.totalFloors || 1} Floors`],
      priority: ANNOUNCE_PRIORITY.territory - 2,
      duration: 4400,
      sfx: 'announce_restricted',
      shimmer: zone.tier >= 4,
      replaceGroup: 'zone',
    };
    return { announcement, strip };
  }

  if (zone.kind === 'camp') {
    return {
      announcement: {
        id: `zone:${zone.key}`,
        kind: 'camp',
        theme: 'sanctuary',
        emblem: 'sanctuary',
        eyebrow: 'ENTERING CAMP',
        title: zone.name,
        subtitle: 'Safe Hearth · Story Campfire',
        chips: ['Safe Haven'],
        priority: ANNOUNCE_PRIORITY.settlement - 4,
        duration: 3600,
        sfx: 'announce_region',
        shimmer: false,
        replaceGroup: 'zone',
      },
      strip: null,
    };
  }

  if (zone.kind === 'landmark') {
    const first = !!context.firstVisit;
    return {
      announcement: {
        id: `zone:${zone.key}`,
        kind: 'landmark',
        theme: first ? 'discover' : 'landmark',
        emblem: 'landmark',
        eyebrow: first ? 'LANDMARK DISCOVERED' : 'ENTERING LANDMARK',
        title: zone.name,
        subtitle: LANDMARK_SUBTITLES[zone.landmarkKind] ?? 'Notable Landmark',
        chips: first ? ['New Discovery'] : [],
        priority: first ? ANNOUNCE_PRIORITY.discover - 2 : ANNOUNCE_PRIORITY.landmark,
        duration: 4000,
        sfx: first ? 'announce_discover' : 'announce_region',
        shimmer: first,
        replaceGroup: 'zone',
      },
      strip: null,
    };
  }

  return { announcement: null, strip: null };
}

/**
 * Tracks the player's current Region and special World Zone (Restricted Fortress, Great Creature
 * Territory, City of Velaris Sanctuary Ward, Village, Port, Landmark, or Camp) to emit AC Odyssey
 * console announcements and persistent area-strip updates cleanly without border spam.
 *
 * How: On construction, silently records the player's starting region and zone so loading a world
 * never flashes redundant arrival banners. On every `tick(dt)` (throttled to `ZONE_SCAN_INTERVAL`),
 * inspects the player's tile against `gen.exileCity`, `gen.settlementAt`, `territories`, `gen.twelve`,
 * `gen.landmarkAt`, `gen.campAt`, and `placeName(tile)`. When a region or zone changes (and respects
 * its cooldown), emits `'announce'` and `'zone'` events on `game` and logs to `this.history`.
 * Why: Centralizes all spatial discovery & restricted-zone triggers in a lightweight, pure rules
 * class decoupled from DOM rendering and frame-rate fluctuations.
 * Benefits:
 * - Zero spam on world load or when pacing back and forth across a single border tile.
 * - Live updates the persistent `#zone-strip` if law heat rises while already inside a castle!
 * - Fully testable via deterministic coordinate moves in Vitest.
 */
export class ZoneTracker {
  /**
   * Initializes the tracker for a `Game` instance and seeds the player's starting location silently.
   *
   * @param {Object} game - Live `Game` instance.
   */
  constructor(game) {
    this.game = game;
    this.wait = 0;
    this.clock = 0;
    this.regionKey = null;
    this.zoneKey = null;
    this.zoneHostile = false;
    this.zoneState = null;
    this.phoneHud = false;
    this.visitedZones = new Set();
    this.cooldowns = new Map();
    this.history = [];
    this.seedInitial();
  }

  /**
   * How: Turns a first boss map discovery into a console banner for the phone HUD.
   * Why: The phone HUD omits the territory entry banner and persistent strip.
   * Benefits: Shows the creature's name and level before a fight starts.
   * @param {string} key - Territory or Seal site key.
   * @param {string} kind - Creature kind.
   * @param {string} tier - Creature tier.
   * @returns {void}
   */
  discoverBoss(key, kind, tier) {
    if (!this.phoneHud) return;
    const twelve = isTwelve(kind);
    this.game.announce({
      id: `boss-discovery:${key}`,
      kind: 'boss_discovery',
      theme: 'discover',
      emblem: twelve ? 'seal_crown' : 'beast_lair',
      eyebrow: twelve ? 'SACRED SEAL SITE DISCOVERED' : 'GREAT CREATURE DISCOVERED',
      title: LORE[kind]?.name ?? kind,
      subtitle: `${tierName(kind, tier)} · Lv ${levelOf(kind, tier)}`,
      priority: ANNOUNCE_PRIORITY.territory,
      duration: 3800,
      sfx: 'announce_discover',
    });
  }

  /**
   * Silently records the player's initial region and zone at spawn/load without firing announcements.
   *
   * How: Samples `inspectAt(player.x, player.z)` and stores initial `regionKey`, `zoneKey`, and
   * `zoneState` (if starting inside a fortress or sanctuary, the persistent strip still reflects it).
   * Why: Prevents jarring "ENTERING GREEN MEADOW" popups the instant the player clicks Play or loads
   * a saved world.
   * Benefits:
   * - Clean first-frame UX while keeping persistent zone indicators accurate if loading inside a fort.
   */
  seedInitial() {
    const p = this.game?.player;
    if (!p || !this.game?.gen) return;
    const snap = this.inspectAt(p.x, p.z);
    this.regionKey = snap.regionKey;
    if (snap.zone) {
      this.zoneKey = snap.zone.key;
      this.visitedZones.add(snap.zone.key);
      const { strip } = buildZoneFeedback(snap.zone, this.zoneContext(snap.zone));
      this.zoneState = strip;
      this.zoneHostile = strip?.tone === 'hostile';
    }
  }

  /**
   * Appends a dispatched announcement into the bounded in-memory chronicle (`this.history`).
   *
   * How: Prepends a lightweight snapshot `{ id, kind, theme, eyebrow, title, subtitle, day, time }`
   * and trims beyond `MAX_HISTORY`.
   * Why: Enables optional announcement history review and clean automated verification.
   * Benefits:
   * - Bounded O(1) memory footprint across arbitrarily long play sessions.
   *
   * @param {Object} payload - Announcement payload.
   */
  record(payload) {
    if (!payload) return;
    this.history.unshift({
      id: payload.id,
      kind: payload.kind,
      theme: payload.theme,
      eyebrow: payload.eyebrow,
      title: payload.title,
      subtitle: payload.subtitle,
      day: this.game?.day ?? 1,
    });
    if (this.history.length > MAX_HISTORY) this.history.length = MAX_HISTORY;
  }

  /**
   * Computes law/hostility context for a resolved zone descriptor.
   *
   * @param {Object} zone - Zone record from `inspectAt`.
   * @returns {{ heat: number, bountyLevel: number, firstVisit: boolean }}
   */
  zoneContext(zone) {
    const law = this.game?.law;
    const heat = zone.lawKey && law ? law.heat(zone.lawKey) : 0;
    const bountyLevel = law?.bountyLevel ?? 0;
    const firstVisit = !this.visitedZones.has(zone.key);
    return { heat, bountyLevel, firstVisit };
  }

  /**
   * Inspects world coordinates `(x, z)` and resolves both the enclosing named World Region and
   * the most specific named World Zone (Restricted Fortress, Sanctuary Ward, Great Creature
   * Territory / Twelve Seal Site, Village, Port, Landmark, or Camp).
   *
   * How: Resolves the enclosing region from `g.gen.regionAt(tx, tz)` (falling back to tile biome
   * and `placeName(tile)` when unavailable) so region names and sub-bands match the World Map, then
   * evaluates priority-ordered spatial checks (`exileCity`, castle `withinWalls`, `territories` /
   * `twelve` sites, `village`, `port` / `landmark`, `camp`).
   * Why: Single deterministic spatial resolver reusable by `tick()`, `seedInitial()`, and tests,
   * ensuring region-crossing banners show the exact region name and level band from the World Map.
   * Benefits:
   * - Players crossing from Dewhaven (Lv 1–10) to Greenhollow (Lv 10–20) see matching map names and bands.
   * - Castles only count as Restricted Fortresses when truly inside curtain walls (`withinWalls`).
   * - Works for both land and deep-sea Great Creature Territories (e.g., Kraken / Leviathan).
   *
   * @param {number} x - World X coordinate.
   * @param {number} z - World Z coordinate.
   * @returns {{ regionKey: string, biomeId: string, regionName: string, regionBand: string, hazards: Object, zone: Object|null }}
   */
  inspectAt(x, z) {
    const g = this.game;
    const tx = Math.floor(x), tz = Math.floor(z);
    const tile = g.gen.tile(tx, tz);
    const reg = g.gen.regionAt?.(tx, tz) ?? null;
    const biomeId = reg ? (reg.sea ? 'ocean' : reg.tier) : (tile.water && tile.salt ? 'ocean' : tile.biome);
    const regionName = reg?.name ?? (tile.water && tile.salt ? (BIOMES.ocean?.name ?? 'Open Ocean') : placeName(tile));
    const regionBand = reg ? regionBandText(reg) : regionBandText(biomeId);
    const regionKey = reg ? `region:${reg.rid}` : `${biomeId}:${regionName}`;
    const hazards = {
      frost: tile.frost > 0.3,
      heat: tile.heat > 0.3,
      boiling: !!tile.boiling,
    };

    let zone = null;

    // 1. Great Exile Pardon City of Velaris Sanctuary Ward
    const exile = g.gen.exileCity;
    if (exile && inExileSanctuary(exile, x, z)) {
      zone = {
        kind: 'sanctuary',
        key: exile.key ?? 'exile:velaris',
        name: exile.shortName ?? 'City of Velaris',
      };
    }

    // 2. Settlements: Restricted Fortress (inside castle curtain walls) or Village
    if (!zone) {
      const st = g.gen.settlementAt(tx, tz);
      if (st?.kind === 'castle' && withinWalls(st, tx, tz)) {
        const band = g.gen.regionAt?.(st.x, st.z);
        const might = castleMight(st, g.seed ?? 1, band ? null : g.player?.spawn ?? null);
        zone = {
          kind: 'fortress',
          key: `fortress:${st.key}`,
          lawKey: st.key,
          name: st.name,
          minLv: rankLevel('soldier', might, 0, band),
          maxLv: rankLevel('king', might, 1, band),
        };
      } else if (st?.kind === 'village') {
        zone = {
          kind: 'village',
          key: `village:${st.key}`,
          lawKey: st.key,
          name: st.name,
        };
      }
    }

    // 3. Great Creature Territory or Twelve Seal Site (land or sea)
    if (!zone && g.territories) {
      let arena = g.territories.arenaAt?.(tx, tz) ?? null;
      if (!arena) {
        // Check sea territories and sea Twelve sites within TERRITORY_RADIUS
        for (const t of g.territories.near(x, z, ARENA_MAX)) {
          if (Math.hypot(t.x - x, t.z - z) <= (t.radius ?? TERRITORY_RADIUS)) {
            arena = t;
            break;
          }
        }
      }
      if (!arena && g.gen.twelve) {
        for (const [id, s] of g.gen.twelve) {
          if (Math.hypot(s.x + 0.5 - x, s.z + 0.5 - z) <= arenaRadius(id)) {
            arena = { key: 'twelve:' + id, kind: id, tier: 'mythical' };
            break;
          }
        }
      }
      if (arena) {
        const creatureName = LORE[arena.kind]?.name ?? arena.kind;
        const twelve = isTwelve(arena.kind) ? TWELVE[arena.kind] : null;
        const alive = arena.key?.startsWith('twelve:')
          ? !(g.twelve?.slain?.has(arena.kind))
          : g.territories.alive(arena);
        zone = {
          kind: 'territory',
          key: `territory:${arena.key}`,
          name: twelve ? `${creatureName}'s Sanctum` : `${creatureName}'s Territory`,
          creatureName,
          creatureKind: arena.kind,
          tier: arena.tier,
          grade: tierName(arena.kind, arena.tier),
          level: levelOf(arena.kind, arena.tier),
          twelve: !!twelve,
          seal: twelve?.seal ?? null,
          alive,
        };
      }
    }

    // 3b. Dungeon Gate (if worldgen has dungeons enabled)
    if (!zone && typeof g.gen.dungeonAt === 'function') {
      const dg = g.gen.dungeonAt(tx, tz);
      if (dg) {
        zone = {
          kind: 'dungeon',
          key: `dungeon:${dg.key}`,
          name: dg.name,
          tier: dg.tier,
          rank: dg.rank,
          tierName: dg.tierName,
          totalFloors: dg.totalFloors,
          managed: !!dg.initialManaged,
        };
      }
    }

    // 4. Landmarks & Ports
    if (!zone && !g.gen.noLandmarks) {
      const lm = g.gen.landmarkAt(tx, tz);
      if (lm) {
        if (lm.kind === 'port') {
          zone = {
            kind: 'port',
            key: `port:${lm.key}`,
            lawKey: `port:${lm.key}`,
            name: lm.name,
          };
        } else {
          zone = {
            kind: 'landmark',
            key: `landmark:${lm.key}`,
            landmarkKind: lm.kind,
            name: lm.name,
          };
        }
      }
    }

    // 5. Hesper's Camp
    if (!zone) {
      const camp = g.gen.campAt?.(tx, tz);
      if (camp) {
        zone = {
          kind: 'camp',
          key: 'camp:hesper',
          name: "Hesper's Camp",
        };
      }
    }

    return { regionKey, biomeId, regionName, regionBand, hazards, zone };
  }

  /**
   * Checks whether `cooldownKey` is clear to fire an announcement and stamps its next expiry.
   *
   * @param {string} cooldownKey - Unique region or zone announcement key.
   * @param {number} durationSec - Cooldown duration in seconds.
   * @returns {boolean} True when allowed to announce now.
   */
  allowCooldown(cooldownKey, durationSec) {
    const until = this.cooldowns.get(cooldownKey) ?? -Infinity;
    if (this.clock < until) return false;
    this.cooldowns.set(cooldownKey, this.clock + durationSec);
    return true;
  }

  /**
   * Advances spatial tracking by `dt` seconds, emitting `'announce'` on region/zone entry and
   * `'zone'` whenever the persistent AC Odyssey area strip changes (enter, escalate to hostile, or exit).
   *
   * How: Throttles scans to `ZONE_SCAN_INTERVAL`, compares current region/zone keys against previous
   * state, detects first-time biome discoveries via `game.journal.places`, and reacts immediately if
   * the player becomes wanted while already standing inside a castle fortress.
   * Why: Keeps per-frame overhead negligible (~3 O(1) checks per second) while feeling instantaneous.
   * Benefits:
   * - Seamlessly transitions persistent area strips on entry, hostility escalation, and exit.
   * - Respects cooldowns so hugging a biome border never floods the screen.
   *
   * @param {number} dt - Frame delta time in seconds.
   * @param {boolean} [force=false] - Bypass scan throttle (useful for instant teleport/testing).
   */
  tick(dt, force = false) {
    this.clock += Math.max(0, dt);
    if (!force && (this.wait -= dt) > 0) return;
    this.wait = ZONE_SCAN_INTERVAL;

    const g = this.game, p = g?.player;
    if (!p || !g?.gen) return;
    const snap = this.inspectAt(p.x, p.z);

    // --- Region transition (biome or rugged landform) ---
    if (snap.regionKey !== this.regionKey) {
      this.regionKey = snap.regionKey;
      const firstDiscovery = !!g.journal?.places && !g.journal.places.has(snap.biomeId);
      if (firstDiscovery) {
        g.journal.places.add(snap.biomeId);
        g.questlines?.check?.();
      }
      if (firstDiscovery || this.allowCooldown(`region:${snap.regionKey}`, REGION_COOLDOWN)) {
        if (firstDiscovery) this.cooldowns.set(`region:${snap.regionKey}`, this.clock + REGION_COOLDOWN);
        const payload = buildRegionAnnouncement({
          biomeId: snap.biomeId,
          regionName: snap.regionName,
          band: snap.regionBand,
          discovered: firstDiscovery,
          hazards: snap.hazards,
        });
        g.announce(payload);
      }
    }

    // --- Special Zone transition (Restricted Fortress, Territory, Sanctuary, Settlement, Landmark) ---
    const nextZone = snap.zone;
    const nextKey = nextZone?.key ?? null;
    if (nextKey !== this.zoneKey) {
      this.zoneKey = nextKey;
      if (nextZone) {
        const ctx = this.zoneContext(nextZone);
        const { announcement, strip } = buildZoneFeedback(nextZone, ctx);
        this.visitedZones.add(nextZone.key);
        this.setZoneState(strip);
        this.zoneHostile = strip?.tone === 'hostile';
        if (announcement && (ctx.firstVisit || this.allowCooldown(`zone:${nextZone.key}`, ZONE_COOLDOWN))) {
          if (ctx.firstVisit) this.cooldowns.set(`zone:${nextZone.key}`, this.clock + ZONE_COOLDOWN);
          g.announce(announcement);
        }
      } else {
        this.zoneHostile = false;
        this.setZoneState(null);
      }
    } else if (nextZone) {
      // Live update persistent strip if player becomes wanted or clears bounty while inside a fortress/settlement/sanctuary
      const ctx = this.zoneContext(nextZone);
      const { announcement, strip } = buildZoneFeedback(nextZone, ctx);
      const becameHostile = strip?.tone === 'hostile' && !this.zoneHostile;
      this.zoneHostile = strip?.tone === 'hostile';
      this.setZoneState(strip);
      if (becameHostile && announcement && nextZone.kind === 'fortress') {
        g.announce(announcement);
      }
    }
  }

  /**
   * Updates `this.zoneState` and emits `'zone'` on `game` only when the strip content actually changed.
   *
   * @param {Object|null} next - Next persistent zone strip descriptor or `null`.
   */
  setZoneState(next) {
    const sig = (s) => (s ? `${s.key}|${s.tone}|${s.label}|${s.detail}` : '');
    if (sig(this.zoneState) === sig(next)) return;
    this.zoneState = next;
    this.game?.emit?.('zone', { zone: next });
  }
}
