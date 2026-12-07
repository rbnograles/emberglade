/**
 * Pure UI view-model helpers for the Crafting -> Weapons catalogue and Armor Set hunt sources.
 *
 * How: Combines `ITEMS`, `RECIPES`, `weaponSources()`, `tierSetHuntTargets()`,
 * `HUNTER_WEAPON_OWNERS`, and `GUILD_ENFORCERS_BY_RANK` into deterministic, DOM-free view objects
 * consumed by `src/ui/menus/panels.js` and `src/ui/hud/hud.js`.
 * Why: Keeps all weapon registration, quest-unlock visibility filtering, and source badge formatting
 * cleanly decoupled from DOM rendering so everything can be thoroughly verified in Vitest.
 * Benefits:
 * - Guarantees 100% of weapons in `ITEMS` are registered in the Crafting -> Weapons menu.
 * - Hides story/quest weapons until the player obtains their quest (`game.knowsWeapon()`).
 * - Surfaces exact creature hunt targets, mercenary carriers, NPC carriers, and quest origins.
 *
 * @module ui/weapon-view
 */
import { ITEMS } from '../../game/equipment/items.js';
import { RECIPES } from '../../game/equipment/crafting.js';
import { WEAPON_CLASSES, weaponClassOf, isWeaponItem, weaponSources, tierSetHuntTargets } from '../../game/equipment/weapons.js';
import { SPECIES_TIER_ARMOR_PART } from '../../game/equipment/armour.js';
import { LORE, COMMON_TIERS, MYTHICS, WANDERERS, DENIZENS } from '../../game/creatures/mythics.js';
import { HUNTER_WEAPON_OWNERS, GUILD_ENFORCERS_BY_RANK } from '../../game/settlements/mercenaries-data.js';
import { QUESTLINES } from '../../game/story/questlines.js';

// The set a Chronicle path gives, piece by piece: set id -> its path (the EX suits and Ember Vigil).
const PATH_OF_SET = Object.freeze(Object.fromEntries(QUESTLINES.filter((q) => q.suit).map((q) => [q.suit, q])));

export { WEAPON_CLASSES, weaponClassOf };

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

const compactList = (list, limit) => (
  list.length > limit ? `${list.slice(0, limit).join(', ')} +${list.length - limit}` : list.join(', ')
);

/**
 * Formats scannable source badges (Quest, Creature Hunt, Mercenary, NPC, Dungeon, Guild) for a weapon.
 *
 * How: Queries `weaponSources(id, { def: ITEMS[id], hunterOwners: HUNTER_WEAPON_OWNERS })` and
 * returns an ordered array of `{ tone, label, text, fullText }` badge descriptors.
 * Why: Gives both `panels.js` (Crafting -> Weapons rows) and `hud.js` (hover tooltips) one
 * consistent presentation of where to obtain or hunt every weapon.
 * Benefits:
 * - Automatically reflects every creature drop table, NPC rank, and 100-mercenary loadout.
 *
 * @param {string} id - Weapon item id in `ITEMS`.
 * @returns {Array<{ tone: string, label: string, text: string, fullText: string }>}
 */
export function weaponSourceBadges(id) {
  const def = ITEMS[id];
  if (!def) return [];
  const src = weaponSources(id, { def, hunterOwners: HUNTER_WEAPON_OWNERS });
  const badges = [];
  if (src.quest) {
    badges.push({ tone: 'quest', label: src.quest.category === 'story' ? 'Story' : 'Quest', text: src.quest.label, fullText: src.quest.label });
  }
  if (src.creatures.length) {
    badges.push({ tone: 'hunt', label: 'Hunt', text: compactList(src.creatures, 3), fullText: src.creatures.join(', ') });
  }
  if (src.mercenaries.length) {
    badges.push({ tone: 'merc', label: 'Mercenary', text: compactList(src.mercenaries, 2), fullText: src.mercenaries.join(', ') });
  }
  if (src.npcs.length) {
    badges.push({ tone: 'npc', label: 'NPC', text: compactList(src.npcs, 2), fullText: src.npcs.join(', ') });
  }
  if (src.dungeonTier) {
    const t = `Tier ${ROMAN[src.dungeonTier - 1] ?? src.dungeonTier} Dungeon`;
    badges.push({ tone: 'dungeon', label: 'Dungeon', text: t, fullText: `${t} clear reward` });
  }
  if (src.guildRank) {
    const g = `Rank ${src.guildRank} Guild`;
    badges.push({ tone: 'guild', label: 'Guild', text: g, fullText: `Adventurers' Guild ${g} reward` });
  }
  return badges;
}

/**
 * Formats a concise one-line combat stat summary for a weapon item definition.
 *
 * @param {Object} def - Item definition from `ITEMS`.
 * @returns {string} Stat summary string (e.g. `"Melee 18 dmg · Cleave · Stun"`).
 */
export function weaponStatLine(def) {
  if (!def) return '';
  const parts = [];
  if (def.weapon) {
    parts.push(`Melee ${def.weapon} dmg`);
    if (def.cleave) parts.push('Cleave');
    if (def.stun) parts.push(`Stun ${def.stun}s`);
    if (def.great) parts.push(`${def.great}× Great`);
  }
  if (def.ranged) {
    parts.push(`Ranged ${def.ranged.damage} dmg`);
    if (def.ranged.great) parts.push(`${def.ranged.great}× Great`);
  }
  if (def.magic) {
    parts.push(`Magic ${def.magic.damage} dmg`);
    parts.push(`${def.magic.mana} mana`);
    if (def.magic.great) parts.push(`${def.magic.great}× Great`);
  }
  return parts.join(' · ');
}

/**
 * Builds the complete Crafting -> Weapons catalogue grouped both by acquisition bucket (`quest`,
 * `craftable`, `exclusive`) and by weapon class (`byClass`: Swords, Rods, Staves, Hammers, Axes,
 * Spears, Daggers, Bows, Arrows).
 *
 * How: Indexes every weapon recipe from `RECIPES` and every weapon item in `ITEMS`, filters
 * story/quest weapons through `game.knowsWeapon(id)` / `game.knowsRecipe(r)`, classifies each
 * weapon with `weaponClassOf(id, def)`, evaluates craft readiness and ownership, attaches
 * `weaponSourceBadges(id)`, and populates both the legacy buckets and the class-separated `byClass`
 * array ordered by `WEAPON_CLASSES`.
 * Why: Separates swords, rods, staves (including Singularity Blackhole staff), hammers, axes,
 * spears, daggers, bows, and arrows into clean browsable classes while preserving 100% backward
 * compatibility for existing callers and tests.
 * Benefits:
 * - Players can jump straight to Staves, Rods, Swords, Hammers, etc. without scrolling a flat list.
 * - Keeps all quest-gating, Dungeon-Exclusive, and Guild-Exclusive invariants intact.
 *
 * @param {Object} game - Live `Game` instance.
 * @param {Set<string>} stations - Nearby crafting stations (`'workbench'`, `'campfire'`).
 * @param {Object} [options] - Display filter options.
 * @param {boolean} [options.onlyReady=false] - When true, show only recipes craftable right now.
 * @param {string} [options.weaponClass='all'] - Optional weapon class filter (`'all'` or a `WEAPON_CLASSES` id).
 * @returns {{ quest: Array<Object>, craftable: Array<Object>, exclusive: Array<Object>, byClass: Array<{ id: string, label: string, short: string, entries: Array<Object> }>, counts: Object<string, number> }}
 */
export function weaponCatalogueGroups(game, stations, { onlyReady = false, weaponClass = 'all' } = {}) {
  const recipeByOut = new Map();
  for (const r of RECIPES) {
    const def = ITEMS[r.out];
    if (def && (isWeaponItem(def) || def.arrow)) recipeByOut.set(r.out, r);
  }

  const quest = [];
  const craftable = [];
  const exclusive = [];
  const classMap = new Map(WEAPON_CLASSES.map((c) => [c.id, []]));

  const isOwned = (id) => !!(game?.inv?.count?.(id) > 0 || game?.journal?.items?.has?.(id));
  const inPack = (id) => !!(game?.inv?.count?.(id) > 0);
  const baseDamage = (def) => def?.weapon ?? def?.magic?.damage ?? def?.ranged?.damage ?? 0;

  // 1. All craftable weapons & arrows in RECIPES (gated by knowsRecipe / questUnlock)
  for (const r of RECIPES) {
    const def = ITEMS[r.out];
    if (!def || !(isWeaponItem(def) || def.arrow)) continue;
    if (game?.knowsRecipe && !game.knowsRecipe(r)) continue;
    const can = game?.canMake ? game.canMake(r, stations) : false;
    if (onlyReady && !can) continue;
    const cls = weaponClassOf(r.out, def);
    const entry = {
      id: r.out,
      recipe: r,
      can,
      craftable: true,
      isQuest: !!(r.questUnlock || def.questUnlock),
      weaponClass: cls,
      damage: baseDamage(def),
      owned: isOwned(r.out),
      inPack: inPack(r.out),
      statsText: weaponStatLine(def),
      badges: weaponSourceBadges(r.out),
    };
    if (entry.isQuest) quest.push(entry);
    else craftable.push(entry);
    classMap.get(cls)?.push(entry);
  }

  // 2. All non-craftable weapons in ITEMS (Guild Rank rewards, Dungeon-Exclusive weapons, etc.)
  if (!onlyReady) {
    for (const [id, def] of Object.entries(ITEMS)) {
      if (!isWeaponItem(def) || recipeByOut.has(id)) continue;
      if (game?.knowsWeapon && !game.knowsWeapon(id)) continue;
      const cls = weaponClassOf(id, def);
      const entry = {
        id,
        recipe: null,
        can: false,
        craftable: false,
        isQuest: false,
        weaponClass: cls,
        damage: baseDamage(def),
        owned: isOwned(id),
        inPack: inPack(id),
        statsText: weaponStatLine(def),
        badges: weaponSourceBadges(id),
      };
      exclusive.push(entry);
      classMap.get(cls)?.push(entry);
    }
  }

  quest.sort((a, b) => Number(b.can) - Number(a.can));
  craftable.sort((a, b) => Number(b.can) - Number(a.can));

  const counts = { all: 0 };
  const byClass = [];
  for (const meta of WEAPON_CLASSES) {
    const entries = classMap.get(meta.id) ?? [];
    entries.sort((a, b) => Number(b.can) - Number(a.can) || Number(b.craftable) - Number(a.craftable) || a.damage - b.damage);
    counts[meta.id] = entries.length;
    counts.all += entries.length;
    if (!entries.length) continue;
    if (weaponClass === 'all' || weaponClass === meta.id) {
      byClass.push({ id: meta.id, label: meta.label, short: meta.short, entries });
    }
  }

  return { quest, craftable, exclusive, byClass, counts };
}

/**
 * Returns the creature hunt or Guild Enforcer source line displayed on an Armor Set header.
 *
 * How: Uses `tierSetHuntTargets(group.creatureTier)` for Creature Drop Armor sets and
 * `GUILD_ENFORCERS_BY_RANK.get(group.rank)` for Guild Rank Armor sets.
 * Why: Tells players directly on the Armor Set menu which creatures to hunt or which Guild
 * Enforcers represent each set.
 * Benefits:
 * - Pure helper directly testable in Vitest alongside `armorSetGroups()`.
 *
 * @param {Object} group - Armor set group object from `armorSetGroups()`.
 * @returns {{ label: string, text: string, fullText: string }|null}
 */
export function armorSetSourceLine(group) {
  if (!group) return null;
  const path = PATH_OF_SET[group.id];
  if (path) {
    return {
      label: 'Story path',
      text: `Chronicle: ${path.name}`,
      fullText: `Given a piece at a time on the ${path.name} (Chronicle → Paths)${group.rank ? ', or crafted once you reach Guild rank EX' : ''}`,
    };
  }
  if (group.questSet === 'poseidon') {
    return { label: 'Mythical Quest', text: 'The Kraken, Open Ocean', fullText: 'The Kraken, guardian of the Seal of the Depths, gives every piece you are missing each time it falls' };
  }
  if (group.questSet) {
    return {
      label: 'Mythical Quest',
      text: 'City of Velaris (Path of Absolute Pardon)',
      fullText: 'Complete Arch-Confessor Vaelen\'s Path of Absolute Pardon in the Great Exile Pardon City of Velaris',
    };
  }
  if (group.creatureTier) {
    const info = tierSetHuntTargets(group.creatureTier);
    if (!info) return null;
    return { label: 'Hunt', text: info.summary.replace(/^Hunt [^:]+:\s*/, ''), fullText: info.summary };
  }
  if (group.rank) {
    const enforcers = GUILD_ENFORCERS_BY_RANK.get(group.rank) ?? [];
    if (!enforcers.length) return null;
    return {
      label: 'Guild Enforcers',
      text: compactList(enforcers, 2),
      fullText: `Rank ${group.rank} Guild Enforcers: ${enforcers.join(', ')}`,
    };
  }
  return null;
}

const SPECIES_TIER_OF = (kind) => (
  COMMON_TIERS[kind] ?? MYTHICS[kind]?.tier ?? WANDERERS[kind]?.tier ?? DENIZENS[kind]?.tier ?? null
);

/**
 * Returns the exact creature species that drop a specific Creature Drop Armor piece (`tier_<tier>_<part>`).
 *
 * How: Scans `SPECIES_TIER_ARMOR_PART` for species whose tier matches `ITEMS[pieceId].tierSet` and
 * whose assigned part suffix matches `pieceId`, resolving display names via `LORE`. For the singular
 * `absolute` tier (`Unmade` set), returns `['The Sundered']`.
 * Why: Each creature species only drops 1 specific part of its exclusive armor set, so showing the
 * exact hunt species on every piece row and tooltip tells players precisely what to hunt.
 * Benefits:
 * - Zero manual duplication; automatically stays in sync with `SPECIES_TIER_ARMOR_PART`.
 *
 * @param {string} pieceId - Creature Drop Armor piece item ID (e.g. `'tier_mythical_helm'`).
 * @returns {{ creatures: string[], text: string, fullText: string }|null}
 */
export function tierPieceHuntInfo(pieceId) {
  const def = ITEMS[pieceId];
  const tier = def?.tierSet;
  if (!tier) return null;
  if (tier === 'absolute') {
    return { creatures: ['The Sundered'], text: 'The Sundered', fullText: 'The Sundered' };
  }
  const part = pieceId.slice(`tier_${tier}_`.length);
  const creatures = [];
  for (const [kind, assignedPart] of Object.entries(SPECIES_TIER_ARMOR_PART)) {
    if (assignedPart !== part) continue;
    if (SPECIES_TIER_OF(kind) !== tier) continue;
    const name = LORE[kind]?.name ?? kind;
    if (!creatures.includes(name)) creatures.push(name);
  }
  if (!creatures.length) return null;
  return {
    creatures,
    text: compactList(creatures, 3),
    fullText: creatures.join(', '),
  };
}
