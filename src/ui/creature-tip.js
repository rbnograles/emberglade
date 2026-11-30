/**
 * Pure hover-card formatter for living creatures, animals, keepers, fish, and tamed mounts
 * targeted in the 3D world.
 *
 * How it works:
 * Converts a hovered world target `{ kind, entity }` plus current `game` state into a structured
 * tooltip descriptor (`{ name, kind, icon, badge, color, stats, wear, traits, note }`) consumed
 * by `tooltip.js`. It imports only pure game/world data tables and avoids DOM or Three.js
 * dependencies so formatting rules can be unit-tested directly under Vitest.
 *
 * Why this exists:
 * Keeping tooltip content construction separate from 3D raycasting and DOM rendering preserves
 * Emberglade's rules-vs-view boundary and prevents duplicated lore/stat formatting logic across
 * animals, hostile creatures, keepers, fish, and saddled mounts.
 *
 * Benefits:
 * - Uniform hover UI across every living creature and animal in the game.
 * - Live health, status effect, feeding, taming, and weakness hints at a glance.
 * - Zero side effects on gameplay state (does not unlock journal pages on distant hover).
 *
 * @module ui/creature-tip
 */
import { WILDLIFE } from '../game/wildlife.js';
import { ENEMY_KINDS } from '../game/game.js';
import { LORE, TIER_NAMES, TWELVE, VOLLEYS, isGreat, levelOf, tierName } from '../game/mythics.js';
import { ENHANCEMENTS, LOOT } from '../game/enhance.js';
import { ITEMS } from '../game/items.js';
import { VEHICLES } from '../game/vehicle-rules.js';
import { gearHint } from '../game/encounters.js';
import { carvingId } from '../game/keepers.js';
import { ROLES, VILLAGER_HP } from '../game/villagers.js';
import { RANKS } from '../game/garrison.js';

const TIER_COLORS = {
  common: '#c9c2b0',
  rare: '#7fb8e0',
  unique: '#b9e89a',
  legendary: '#f2c94c',
  mythical: '#e07ad0',
  abomination: '#9b3ad8',
  absolute: '#ff5a3a',
};

const THROWS = {
  spit: 'Spit',
  pollen: 'Pollen',
  venom: 'Venom',
  fire: 'Fire',
  foxfire: 'Fox-fire',
  ice: 'Ice shards',
  barb: 'Barbs',
  bolt: 'Lightning',
  wail: 'Wail',
};

const paceLabel = (speed, thresholdSlow, thresholdFast) => (speed < thresholdSlow ? 'Slow' : speed < thresholdFast ? 'Steady' : 'Fast');

/**
 * Formats a numeric health value cleanly for display, keeping halves and small positive remainders
 * visible without ever printing `0` for an entity that is still alive.
 *
 * @param {number} value - Current or maximum health points.
 * @returns {string} Human-readable health number string.
 */
export function formatHealth(value) {
  if (!Number.isFinite(value) || value <= 0) return '0';
  const rounded = Math.round(value * 10) / 10;
  return String(rounded > 0 ? rounded : 0.1);
}

/**
 * One blow of a hostile creature as it reaches the player, before armour: the row's damage times the
 * creature's might (a great creature's blow lands many times over, see mythics.js) and the game's
 * creature damage rule. A creature that fans its shots throws several at half strength each, shown
 * as `per shot × shots`.
 *
 * @param {string} kind - Key into `ENEMY_KINDS`.
 * @param {Object|null} [rules=null] - The game's rules, for `enemyDamage`.
 * @returns {string} The blow as the hover card and the journal show it.
 */
export function blowText(kind, rules = null) {
  const spec = ENEMY_KINDS[kind];
  const volley = spec.ranged ? VOLLEYS[kind] ?? 1 : 1;
  const raw = (spec.damage / (volley > 1 ? 2 : 1)) * (spec.might ?? 1) * (rules?.enemyDamage ?? 1);
  const blow = raw >= 10 ? Math.round(raw) : raw; // a great creature's blow, to the whole point
  return volley > 1 ? `${formatHealth(blow)} × ${volley}` : formatHealth(blow);
}

/**
 * Resolves unique, human-readable item names from a drop table (`[[itemId, ...], ...]`).
 *
 * @param {Array<Array>} drops - Drop specification tuples whose first entry is an item ID.
 * @returns {string[]} Deduplicated display names in drop-table order.
 */
function dropNames(drops = []) {
  const seen = new Set();
  const names = [];
  for (const [id] of drops) {
    const name = ITEMS[id]?.name;
    if (!name || seen.has(name)) continue;
    seen.add(name);
    names.push(name);
  }
  return names;
}

/**
 * Builds the hover card payload for a wild or tame animal in `game.wildlife.list`.
 *
 * How it works:
 * Reads species metadata from `WILDLIFE`, combines it with live instance flags (`hp`, `tame`,
 * `grownDay`, `fed`, `harvested`), and produces stats plus an actionable feeding/saddle/breed hint.
 *
 * @param {Object} animal - Live animal record from `game.wildlife.list`.
 * @param {Object} game - Game state used for `day` comparisons.
 * @param {Function|null} [portrait=null] - Optional callback `(modelId) => string|null` for thumbnails.
 * @returns {Object|null} Tooltip descriptor for `tooltip.js`, or `null` if unknown species.
 */
export function animalTip(animal, game, portrait = null) {
  const spec = WILDLIFE[animal?.kind];
  if (!spec) return null;
  const day = game?.day ?? 1;
  const maxHp = spec.hp;
  const hp = Math.max(0, Math.min(maxHp, animal.hp ?? maxHp));
  const young = (animal.grownDay ?? 0) > day;
  const daysLeft = young ? Math.max(1, (animal.grownDay ?? day) - day) : 0;
  const temper = spec.shy >= 4 ? 'Skittish' : spec.shy >= 2 ? 'Wary' : 'Bold';
  const feedName = spec.feed ? ITEMS[spec.feed]?.name : null;
  const produceName = spec.produce ? ITEMS[spec.produce]?.name : null;
  const drops = dropNames(spec.drops);

  const stats = [
    ['Health', `${formatHealth(hp)} / ${formatHealth(maxHp)}`],
    ['Pace', paceLabel(spec.speed, 1, 1.5)],
    ['Temper', animal.tame ? 'Tame' : temper],
  ];
  if (feedName) stats.push(['Likes', feedName]);
  if (produceName) {
    const state = young ? 'When grown' : animal.tame ? (animal.harvested === day ? 'Collected today' : 'Ready (F)') : 'When tame';
    stats.push(['Gives', `${produceName} · ${state}`]);
  }
  if (spec.mount) {
    stats.push(['Mount', VEHICLES[spec.mount]?.name ?? spec.mount]);
  }

  const traits = [];
  if (drops.length) traits.push({ label: 'Drops', text: drops.join(', '), tone: 'gold' });

  let note = 'Wild animal.';
  if (young) {
    note = `Youngster · ${daysLeft} day${daysLeft > 1 ? 's' : ''} until grown.`;
  } else if (animal.tame) {
    if (produceName && animal.harvested !== day) note = `Tame · Press F to collect ${produceName.toLowerCase()}.`;
    else if (spec.mount) note = 'Tame · Use a saddle (F) to ride.';
    else if (animal.fed === day) note = 'Tame · Fed today.';
    else if (feedName) note = `Tame · Feed ${feedName.toLowerCase()} in a closed pen to breed.`;
    else note = 'Tame · Resting peacefully.';
  } else if (feedName) {
    note = `Hold ${feedName.toLowerCase()} and press F to tame.`;
  } else if (drops.length) {
    note = 'Wild · Cannot be tamed or penned.';
  }

  const badge = animal.tame
    ? { text: young ? 'Tame · Young' : 'Tame', color: '#8be06a' }
    : young
      ? { text: 'Young', color: '#f2c94c' }
      : { text: 'Wild', color: '#cfc7b8' };

  return {
    name: spec.name,
    kind: spec.mount ? 'Wild mount' : 'Animal',
    color: animal.tame ? '#b9e89a' : '#ffe29a',
    icon: portrait?.(animal.kind) ?? null,
    badge,
    stats,
    wear: maxHp > 0 ? hp / maxHp : undefined,
    traits,
    note,
  };
}

/**
 * Builds the hover card payload for a hostile creature in `game.enemies`.
 *
 * How it works:
 * Merges static tier, attack, weakness, resistance, and loot info from `ENEMY_KINDS`, `LORE`,
 * `ENHANCEMENTS`, and `LOOT` with live health, status effects (`poison`, `slow`), and origin tags.
 *
 * Damage is one blow as it reaches the player before armour (see blowText).
 *
 * @param {Object} enemy - Live enemy entity from `game.enemies`.
 * @param {Function|null} [portrait=null] - Optional callback `(modelId) => string|null` for thumbnails.
 * @param {Object|null} [game=null] - Game state, for its `rules.enemyDamage`.
 * @returns {Object|null} Tooltip descriptor for `tooltip.js`, or `null` if unknown kind.
 */
export function enemyTip(enemy, portrait = null, game = null) {
  const spec = ENEMY_KINDS[enemy?.kind];
  if (!spec) return null;
  const lore = LORE[enemy.kind] ?? { name: enemy.kind };
  const maxHp = spec.hp;
  const hp = Math.max(0, Math.min(maxHp, enemy.hp ?? maxHp));
  const tier = spec.tier ?? 'common';
  const tierColor = TIER_COLORS[tier] ?? '#f2c94c';
  const flags = [];
  if (spec.sea) flags.push('Sea');
  if (spec.ranged) flags.push('Ranged');
  if (enemy.disaster) flags.push('Raid');
  else if (enemy.home) flags.push(enemy.home.startsWith('twelve:') ? 'Guards a seal' : 'Territory');
  else if (spec.wanderer) flags.push('Wanderer');

  const stats = [
    ['Health', `${formatHealth(hp)} / ${formatHealth(maxHp)}`],
    ['Damage', blowText(enemy.kind, game?.rules)],
    ['Pace', spec.speed >= 3.2 ? 'Very fast' : paceLabel(spec.speed, 2, 2.8)],
    ['Attack', spec.ranged ? THROWS[spec.shot] ?? 'Ranged' : 'Melee'],
  ];

  const effects = [];
  if ((enemy.poison ?? 0) > 0) effects.push('Burning / Poisoned');
  if ((enemy.slow ?? 0) > 0) effects.push('Chilled');
  if (effects.length) stats.push(['Status', effects.join(', ')]);

  const traits = [];
  if (spec.weak && ENHANCEMENTS[spec.weak]) {
    traits.push({ label: 'Weak to', text: `${ENHANCEMENTS[spec.weak].name} (+50%)`, tone: 'good' });
  }
  if (spec.resist && ENHANCEMENTS[spec.resist]) {
    traits.push({ label: 'Resists', text: `${ENHANCEMENTS[spec.resist].name} (-50%)`, tone: 'warn' });
  }
  const drops = dropNames(LOOT[enemy.kind]);
  if (drops.length) traits.push({ label: 'Drops', text: drops.join(', '), tone: 'gold' });

  return {
    name: lore.name,
    kind: `${TIER_NAMES[tier] ? tierName(enemy.kind, tier) : 'Hostile'} creature · Lv ${levelOf(enemy.kind, tier)}${flags.length ? ' · ' + flags.join(' · ') : ''}`,
    color: tierColor,
    icon: portrait?.(enemy.kind) ?? null,
    badge: { text: TIER_NAMES[tier] ?? 'Hostile', color: tierColor },
    stats,
    wear: maxHp > 0 ? hp / maxHp : undefined,
    traits,
    note: TWELVE[enemy.kind] ? `One of the Twelve: it guards the ${TWELVE[enemy.kind].seal}` : lore.strong ?? (isGreat(tier) ? 'Great creature.' : ''),
  };
}

/**
 * Builds the hover card payload for an active Site Keeper boss encounter (`game.encounters.active`).
 *
 * @param {Object} keeper - Active keeper encounter `{ spec, hp, engaged, warnings }`.
 * @param {Function|null} [portrait=null] - Optional callback `(modelId) => string|null` for thumbnails.
 * @returns {Object|null} Tooltip descriptor for `tooltip.js`, or `null` if invalid.
 */
export function keeperTip(keeper, portrait = null) {
  const k = keeper?.spec;
  if (!k) return null;
  const maxHp = k.hp;
  const hp = Math.max(0, Math.min(maxHp, keeper.hp ?? maxHp));
  const tierLabel = k.tier ? k.tier[0].toUpperCase() + k.tier.slice(1) : 'Site';
  const stats = [
    ['Health', `${formatHealth(hp)} / ${formatHealth(maxHp)}`],
    ['Site', k.site],
    ['Habitat', k.habitat],
    ['State', keeper.engaged ? (keeper.warnings?.length ? `Winding up: ${k.attack}` : 'Awake') : 'Sleeping'],
  ];

  return {
    name: k.name,
    kind: `Site keeper · ${tierLabel} tier`,
    color: '#ffd24a',
    icon: portrait?.(carvingId(k)) ?? null,
    badge: { text: 'Keeper', color: '#ffd24a' },
    stats,
    wear: maxHp > 0 ? hp / maxHp : undefined,
    traits: [{ label: 'Attack', text: k.attack, tone: 'warn' }],
    note: keeper.engaged ? `Defeat to unlock ${k.name} carving.` : `Wake with ${gearHint(k)}.`,
  };
}

/**
 * Builds the hover card payload for a sea fish in `fish.list`.
 *
 * @param {Function|null} [portrait=null] - Optional callback `(modelId) => string|null` for thumbnails.
 * @returns {Object} Tooltip descriptor for `tooltip.js`.
 */
export function fishTip(portrait = null) {
  return {
    name: 'Sea fish',
    kind: 'Sea animal',
    color: '#f2a03d',
    icon: portrait?.('fish') ?? null,
    badge: { text: 'Wild', color: '#8fd0ff' },
    stats: [
      ['Temper', 'Skittish'],
      ['Habitat', 'Open sea'],
    ],
    traits: [{ label: 'Drops', text: ITEMS.raw_fish?.name ?? 'Raw fish', tone: 'gold' }],
    note: 'Darts away when you swim near. LMB when close to catch.',
  };
}

/**
 * Builds the hover card payload for a saddled mount in `game.vehicles`.
 *
 * @param {Object} mount - Vehicle record from `game.vehicles` where `VEHICLES[v.kind]?.mount` is true.
 * @param {Function|null} [portrait=null] - Optional callback `(modelId) => string|null` for thumbnails.
 * @returns {Object|null} Tooltip descriptor for `tooltip.js`, or `null` if not a mount.
 */
export function mountTip(mount, portrait = null) {
  const spec = VEHICLES[mount?.kind];
  if (!spec?.mount) return null;
  const maxHp = spec.maxHp;
  const hp = Math.max(0, Math.min(maxHp, mount.hp ?? maxHp));
  const shield = Math.round(((spec.protect ?? 0) + (mount.plate === 'horse_armor' ? 0.25 : 0)) * 100);
  const lookKey = mount.kind + (mount.coat === 'white' ? '#white' : '') + (mount.plate === 'horse_armor' ? '#barded' : '');
  const flags = [];
  if (spec.fly) flags.push('Flies');
  if (spec.climb) flags.push('Climbs ledges');
  if (mount.plate === 'horse_armor') flags.push('Armored');

  const stats = [
    ['Health', `${formatHealth(hp)} / ${formatHealth(maxHp)}`],
    ['Speed', String(spec.speed)],
    ['Shields', `${shield}%`],
  ];

  return {
    name: spec.name,
    kind: `Tamed mount${flags.length ? ' · ' + flags.join(' · ') : ''}`,
    color: '#b9e89a',
    icon: portrait?.(lookKey) ?? null,
    badge: { text: 'Mount', color: '#8be06a' },
    stats,
    wear: maxHp > 0 ? hp / maxHp : undefined,
    traits: [],
    note: hp <= 0 ? 'Injured · Use a repair kit (F) to mend.' : 'Press F beside it to ride.',
  };
}

const RANK_COLORS = { militia: '#b9c4a8', soldier: '#9fb3c8', elite: '#7fb8e0', knight: '#c58bff', king: '#f2c94c' };
const TALKER_COLOR = '#ffd24a'; // the Elder and the guild master: the gold of the mark over their heads
const listed = (offers) => offers.slice(0, 3).map(([id]) => ITEMS[id]?.name ?? id).join(', ') + (offers.length > 3 ? ` +${offers.length - 3}` : '');

// The work a trading villager or guard has for the player: a parcel carried for their village, the
// job already taken from them, or whether they have one today.
function jobLine(v, qs, day) {
  if (qs.list.some((q) => q.type === 'deliver' && q.to === v.place)) return 'Parcel for here (F)';
  const q = qs.active.get(v.id);
  if (q) {
    if (q.type === 'deliver') return `Yours · to ${q.toName}`;
    if (qs.ready(q)) return 'Done · hand in (F)';
    const [done, of] = qs.progress(q);
    return of > 1 ? `Yours · ${done} / ${of}` : 'Yours · under way';
  }
  return qs.rested?.[v.id] === day ? 'None till tomorrow' : 'Has work for you';
}

// Where the player stands with an Elder's chain of stories.
function storyLine(v, qs) {
  const q = qs.active.get('chain:' + v.id);
  if (!q) return 'Has a story for you';
  if (q.type === 'fetch' && qs.ready(q)) return 'Step done · hand in (F)';
  return `Step ${q.chain.at + 1} of ${q.chain.steps.length}`;
}

// Where the player stands with the Adventurers' Guild, as its master sees it.
function guildLine(guild, qs) {
  const trial = guild.trial;
  if (trial) return qs.ready(trial) ? 'Trial done · report (F)' : `Trial for rank ${trial.rank}`;
  if (qs.list.some((q) => q.guild && !q.trial && qs.ready(q))) return 'Job done · hand in (F)';
  if (!guild.next) return 'Highest rank';
  return guild.trialBlocker() ? `Working toward ${guild.next}` : `Trial for ${guild.next} open`;
}

/**
 * Builds the hover card payload for a villager, militia or castle garrison member in
 * `game.villagers.list`: their trade or rank and level, health, the blow they strike, what they
 * are doing now, the work they have for the player, and how the player stands with their castle.
 *
 * @param {Object} v - Live villager record.
 * @param {Object} game - Game state (`law`, `quests`, `guild`, `day`).
 * @param {Function|null} [face=null] - Optional `(villager) => string|null` portrait of their face.
 * @returns {Object|null} Tooltip descriptor for `tooltip.js`.
 */
export function villagerTip(v, game, face = null) {
  if (!v) return null;
  const rank = v.rank ? RANKS[v.rank] : null, role = ROLES[v.role];
  const talker = v.role === 'elder' || v.role === 'guildmaster';
  const title = v.archer ? 'Archer' : rank?.title ?? role?.title ?? 'Villager';
  const hostile = !!game?.law?.hostile(v), heat = game?.law?.heat(v.castle) ?? 0;
  const maxHp = v.maxHp ?? VILLAGER_HP, hp = Math.max(0, Math.min(maxHp, v.hp ?? maxHp));
  const qs = game?.quests;
  const stats = [['Health', `${formatHealth(hp)} / ${formatHealth(maxHp)}`]];
  if (rank) {
    stats.push(['Level', String(v.lv ?? 1)], ['Strikes', formatHealth(v.archer ? v.hit * 0.4 : v.hit)]);
    stats.push(['Post', v.archer ? 'Wall-walk' : v.rank === 'king' ? 'The keep' : v.patrol ? 'Street patrol' : v.gate ? 'Village gate' : v.rank === 'militia' ? 'Village watch' : 'Garrison']);
  }
  const still = v.role === 'guildmaster' ? 'At the guild board' : v.role === 'elder' ? 'Waiting by the square' : 'Idle';
  const doing = hostile ? (v.chase || v.archer ? 'Hunting you' : 'After you') : v.stun > 0 ? 'Reeling' : v.doing ?? (v.moving ? (v.guard ? 'On patrol' : 'Walking') : v.guard ? 'On watch' : still);
  stats.push(['Doing', doing]);
  if (qs && !hostile) {
    if (v.role === 'elder') {
      stats.push(['Story', storyLine(v, qs)]);
      if (qs.chains?.[v.id]) stats.push(['Told', String(qs.chains[v.id])]);
    } else if (v.role === 'guildmaster' && game.guild) {
      stats.push(['Your rank', game.guild.rank], ['Guild', guildLine(game.guild, qs)]);
    } else {
      stats.push(['Job', jobLine(v, qs, game.day)]);
      if (qs.done?.[v.id]) stats.push(['Jobs done', String(qs.done[v.id])]);
    }
  }

  const traits = [];
  if (role && !v.guard && role.sells.length) {
    traits.push({ label: 'Sells', text: listed(role.sells), tone: 'gold' });
    traits.push({ label: 'Buys', text: listed(role.buys), tone: 'good' });
  } else if (v.guard && ROLES.guard) traits.push({ label: 'Quartermaster', text: listed(ROLES.guard.sells), tone: 'gold' });
  const story = v.role === 'elder' ? qs?.active.get('chain:' + v.id) : null;
  if (story) traits.push({ label: 'Telling', text: story.title, tone: 'gold' });
  if (heat) traits.push({ label: 'Wanted', text: `${'★'.repeat(heat)} by ${v.village}`, tone: 'warn' });

  const color = hostile ? '#ff6a4a' : talker ? TALKER_COLOR : RANK_COLORS[v.rank] ?? '#b9e89a';
  let note = 'Press F to trade.';
  if (v.angry > 0) note = 'Angry with you for the blow. Leave them be and they will calm down.';
  else if (heat) note = `Press F beside one of ${v.village}'s soldiers to pay the ${game.law.fine(v.castle)}-coin fine.`;
  else if (v.role === 'guildmaster') note = 'Press F to talk: guild jobs and rank trials.';
  else if (v.role === 'elder') note = 'Press F to talk: an Elder has long stories that need doing.';
  else if (v.castle) note = 'Breaking any of this castle will make you wanted. Press F to trade.';
  else if (v.rank === 'militia') note = 'Guards the village against raids. Press F to trade.';
  const badge = hostile ? { text: 'Hostile', color: '#ff5a3a' }
    : talker ? { text: role.title, color: TALKER_COLOR }
      : { text: rank ? rank.title : 'Villager', color: RANK_COLORS[v.rank] ?? '#8be06a' };
  return {
    name: v.name,
    kind: `${title} of ${v.village}${rank ? ` · Lv ${v.lv}` : ''}`,
    color,
    icon: face?.(v) ?? null,
    pixel: true,
    badge,
    stats,
    wear: maxHp > 0 ? hp / maxHp : undefined,
    traits,
    note,
  };
}

/**
 * Dispatches any hovered 3D world target (`{ kind, entity }`) to the matching tooltip formatter.
 *
 * Why this exists:
 * Gives `main.js` and tests a single uniform entry point for all living entities that can be
 * hovered in the 3D scene.
 *
 * @param {{ kind: string, entity: Object }|null} target - Raycast hit descriptor from `hover-target.js`.
 * @param {Object} game - Live `Game` instance.
 * @param {{ portrait?: Function|null }} [options] - Optional portrait renderer `(modelId) => string|null`.
 * @returns {Object|null} Tooltip card descriptor ready for `tooltip.js`, or `null`.
 */
export function creatureTip(target, game, options = {}) {
  if (!target) return null;
  const portrait = options.portrait ?? null;
  switch (target.kind) {
    case 'animal': return animalTip(target.entity, game, portrait);
    case 'enemy': return enemyTip(target.entity, portrait, game);
    case 'keeper': return keeperTip(target.entity, portrait);
    case 'fish': return fishTip(portrait);
    case 'mount': return mountTip(target.entity, portrait);
    case 'villager': return villagerTip(target.entity, game, options.face ?? null);
    default: return null;
  }
}
