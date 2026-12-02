/**
 * Parallel Progression Questlines ("Paths") for Emberglade: five distinct multi-step quest flows
 * running alongside Hesper's main story and The Twelve.
 *
 * How: Defines `QUESTLINES` (five themed 6-step paths: Forge, Beast Hunter, Hearths, Arcanist, Vanguard)
 * and the `Questlines` manager class attached to `Game` as `game.questlines`. Tracks incremental event
 * counters (`counts`) alongside live game state (levels, regions walked, restored keepers, seals, guild rank,
 * learned skills, and crafted/held items) so milestones complete smoothly both during live play and when
 * retro-syncing existing saves.
 * Why: Previously there was only one short 3-day prologue before throwing players at the 12 Mythical
 * guardians with no structured way to power up. Multiple parallel paths let every playstyle (crafting,
 * hunting, exploring, spellcasting, guild work) earn meaningful XP bursts, permanent stat/skill points,
 * and overpowered Relic Arts along the climb from Lv 1 to Lv 940+.
 * Benefits:
 * - Breaks the single-quest bottleneck with 30 curated milestones across 5 parallel tracks.
 * - Grants permanent stat points, skill points, coins, XP bursts, and quest-unlocked OP Relic Arts.
 * - Fully persisted in save JSON with clean backwards-compatible upgrades for pre-existing saves.
 */
import { xpToNext } from './progress.js';
import { rankIndex } from './guild.js';
import { TIERS } from './mythics.js';
import { NODE } from './skilltree.js';
import { ITEMS } from './items.js';
import { OUTFIT_LIST } from './outfits.js';
import { TITLES, checkTitleUnlocks } from './titles.js';

const COPPER_GEAR = ['copper_axe', 'copper_pickaxe', 'copper_sword', 'copper_helmet', 'copper_chestplate', 'copper_boots'];
const IRON_GEAR = ['iron_axe', 'iron_pickaxe', 'iron_sword', 'iron_helmet', 'iron_chestplate', 'iron_boots', 'iron_bar'];
const MID_GEAR = ['silver_sword', 'silver_pickaxe', 'gold_sword', 'gold_pickaxe', 'ember_pike', 'arcane_staff', 'frost_scepter', 'storm_staff', 'ember_staff', 'crossbow', 'arbalest'];
const RELIC_TOOLS = ['vein_breaker', 'world_feller', 'harvest_scythe'];
const HIGH_GEAR = ['diamond_sword', 'diamond_pickaxe', 'diamond_chestplate', 'starmetal_sword', 'starmetal_pickaxe', 'starmetal_chestplate', 'giantbane_staff', 'meteor_rod'];
const MYTHIC_WEAPONS = ['dawnbreaker_blade', 'astral_weaver_staff', 'starfall_bow', 'titan_crusher'];
const ARCANE_ITEMS = ['arcane_staff', 'frost_scepter', 'storm_staff', 'ember_staff', 'void_staff', 'giantbane_staff', 'meteor_rod', 'astral_weaver_staff'];

export const PARDON_MIN_LEVEL = 350;
const ALL_OUTFITS = OUTFIT_LIST.map((o) => o.id);
const RARE_PLUS_OUTFITS = OUTFIT_LIST.filter((o) => ['rare', 'epic', 'legendary', 'mythic'].includes(o.rarity)).map((o) => o.id);
const LEGENDARY_PLUS_OUTFITS = OUTFIT_LIST.filter((o) => ['legendary', 'mythic'].includes(o.rarity)).map((o) => o.id);
const ESSENCE_ITEMS = ['tide_pearl', 'ember_heart', 'frost_heart', 'gale_feather'];

/**
 * Checks whether the player has ever held, currently carries, or recorded crafting any item in `ids`.
 *
 * @param {Object} game - Live `Game` instance.
 * @param {string[]} ids - Item identifiers to check.
 * @param {Record<string, number>} counts - Recorded questline counters.
 * @param {string} counterKey - Optional counter key incremented on craft.
 * @returns {number} 1 if satisfied, otherwise 0.
 */
const hasAnyItem = (game, ids, counts, counterKey = null) => {
  if (counterKey && (counts[counterKey] ?? 0) > 0) return 1;
  if (ids.some((id) => game.journal?.items?.has(id) || game.inv?.count(id) > 0 || game.armor?.slots?.some((s) => s?.id === id))) return 1;
  return 0;
};

/**
 * Counts how many distinct items in `ids` the player has ever held or currently owns.
 *
 * @param {Object} game - Live `Game` instance.
 * @param {string[]} ids - Candidate item ids.
 * @returns {number} Count of matched distinct items.
 */
const countOwnedItems = (game, ids) => ids.filter((id) => game.journal?.items?.has(id) || game.inv?.count(id) > 0 || game.armor?.slots?.some((s) => s?.id === id)).length;

/**
 * The five parallel progression questlines, each with 6 escalating milestones.
 */
export const QUESTLINES = Object.freeze([
  {
    id: 'forge',
    name: 'Path of the Forge',
    colour: '#f29f4b',
    summary: 'Master smithing, craft overpowered Relic Tools, and forge Mythic Apex weapons.',
    steps: [
      {
        id: 'forge_1',
        title: 'Copper Foundations',
        text: 'Craft any 2 copper tools, weapons, or armor pieces',
        target: 2,
        measure: (g) => Math.min(2, countOwnedItems(g, COPPER_GEAR)),
        reward: { xpLevels: 1.5, coins: 40, statPoints: 3 },
      },
      {
        id: 'forge_2',
        title: 'Iron Resolve',
        text: 'Smelt iron or craft an iron tool, weapon, or armor piece',
        target: 1,
        measure: (g, c) => hasAnyItem(g, IRON_GEAR, c, 'craft:iron'),
        reward: { xpLevels: 2, coins: 100, skillPoints: 2 },
      },
      {
        id: 'forge_3',
        title: 'Tempered Edge',
        text: 'Enhance a weapon/tool at the workbench or forge silver, gold, or arcane gear',
        target: 1,
        measure: (g, c) => ((c.enhance ?? 0) > 0 || hasAnyItem(g, MID_GEAR, c) ? 1 : 0),
        reward: { xpLevels: 2.5, coins: 250, statPoints: 5, art: 'quest_forge_overclock' },
      },
      {
        id: 'forge_4',
        title: 'Relic Craftsman',
        text: 'Craft any Relic Tool (Vein-Breaker Pickaxe, World-Feller Axe, or Harvester Scythe)',
        target: 1,
        measure: (g, c) => hasAnyItem(g, RELIC_TOOLS, c, 'craft:relic_tool'),
        reward: { xpLevels: 3, coins: 650, statPoints: 6, skillPoints: 3 },
      },
      {
        id: 'forge_5',
        title: 'Deep Core Alloys',
        text: 'Craft diamond, starmetal, or giant-slaying gear',
        target: 1,
        measure: (g, c) => hasAnyItem(g, HIGH_GEAR, c, 'craft:high_gear'),
        reward: { xpLevels: 3.5, coins: 1600, statPoints: 8, skillPoints: 4 },
      },
      {
        id: 'forge_6',
        title: 'Mythic Forgemaster',
        text: 'Forge any Mythic Apex weapon (Dawnbreaker, Astral Weaver, Starfall Bow, or Titan-Crusher)',
        target: 1,
        measure: (g, c) => hasAnyItem(g, MYTHIC_WEAPONS, c, 'craft:mythic_weapon'),
        reward: { xpLevels: 5, coins: 5000, statPoints: 15, skillPoints: 6, art: 'quest_masterwork_resonance' },
      },
    ],
  },
  {
    id: 'hunter',
    name: 'Path of the Beast Hunter',
    colour: '#e05a4f',
    summary: 'Hunt stronger creatures across each region to grow strong enough for the Twelve.',
    steps: [
      {
        id: 'hunter_1',
        title: 'First Blood',
        text: 'Defeat 5 hostile creatures',
        target: 5,
        measure: (g, c) => Math.max(c['slay:any'] ?? 0, Object.values(g.journal?.slain ?? {}).reduce((a, b) => a + b, 0)),
        reward: { xpLevels: 1.5, coins: 35, statPoints: 3 },
      },
      {
        id: 'hunter_2',
        title: 'Big Game',
        text: 'Defeat 2 Rare-tier or stronger creatures',
        target: 2,
        measure: (g, c) => c['slay:rare'] ?? 0,
        reward: { xpLevels: 2, coins: 110, skillPoints: 2 },
      },
      {
        id: 'hunter_3',
        title: 'Region Challenger',
        text: 'Defeat a Unique-tier or stronger creature (such as a Thornback Boar or Glasswalker)',
        target: 1,
        measure: (g, c) => c['slay:unique'] ?? 0,
        reward: { xpLevels: 2.5, coins: 300, statPoints: 5, art: 'quest_hunters_momentum' },
      },
      {
        id: 'hunter_4',
        title: 'Legend Slayer',
        text: 'Defeat 3 Legendary-tier or stronger creatures across the regions',
        target: 3,
        measure: (g, c) => c['slay:legendary'] ?? 0,
        reward: { xpLevels: 3.5, coins: 1000, statPoints: 10, skillPoints: 4 },
      },
      {
        id: 'hunter_5',
        title: 'Breaker of Seals',
        text: 'Claim 4 Seals from the Twelve Mythical Guardians',
        target: 4,
        measure: (g) => g.twelve?.taken?.length ?? 0,
        reward: { xpLevels: 4, coins: 3000, statPoints: 12, art: 'quest_world_cleaver' },
      },
      {
        id: 'hunter_6',
        title: 'Apex Predator',
        text: 'Claim 8 Seals of the Twelve or slay an Abomination',
        target: 1,
        measure: (g, c) => ((g.twelve?.taken?.length ?? 0) >= 8 || (c['slay:abomination'] ?? 0) >= 1 ? 1 : 0),
        reward: { xpLevels: 6, coins: 8000, statPoints: 20, skillPoints: 8 },
      },
    ],
  },
  {
    id: 'hearths',
    name: 'Path of the Hearths',
    colour: '#66c978',
    summary: 'Explore the 12 regions, restore ancient Keeper hearths, and harness elemental storms.',
    steps: [
      {
        id: 'hearths_1',
        title: 'Chart the Wilds',
        text: 'Explore 3 distinct regions',
        target: 3,
        measure: (g) => g.journal?.places?.size ?? 0,
        reward: { xpLevels: 1.5, coins: 60, statPoints: 3 },
      },
      {
        id: 'hearths_2',
        title: 'First Rekindling',
        text: 'Restore 1 Keeper hearth',
        target: 1,
        measure: (g) => Math.max(g.encounters?.restored?.size ?? 0, g.gen?.restored?.size ?? 0),
        reward: { xpLevels: 2, coins: 150, skillPoints: 2 },
      },
      {
        id: 'hearths_3',
        title: 'Flame Bearer',
        text: 'Restore 3 Keeper hearths',
        target: 3,
        measure: (g) => Math.max(g.encounters?.restored?.size ?? 0, g.gen?.restored?.size ?? 0),
        reward: { xpLevels: 3, coins: 400, statPoints: 6, art: 'quest_hearthfire_aura' },
      },
      {
        id: 'hearths_4',
        title: 'World Walker',
        text: 'Explore 7 distinct regions',
        target: 7,
        measure: (g) => g.journal?.places?.size ?? 0,
        reward: { xpLevels: 3.5, coins: 1200, statPoints: 8, skillPoints: 4 },
      },
      {
        id: 'hearths_5',
        title: 'Keeper of the Glade',
        text: 'Restore 6 Keeper hearths',
        target: 6,
        measure: (g) => Math.max(g.encounters?.restored?.size ?? 0, g.gen?.restored?.size ?? 0),
        reward: { xpLevels: 4, coins: 3000, statPoints: 10, art: 'quest_tempest_barrage' },
      },
      {
        id: 'hearths_6',
        title: 'Twelve Hearths Lit',
        text: 'Restore all 12 Keeper hearths',
        target: 12,
        measure: (g) => Math.max(g.encounters?.restored?.size ?? 0, g.gen?.restored?.size ?? 0),
        reward: { xpLevels: 6, coins: 10000, statPoints: 20, skillPoints: 8 },
      },
    ],
  },
  {
    id: 'arcanist',
    name: 'Path of the Arcanist',
    colour: '#a87dff',
    summary: 'Develop your skills, master spellcraft, and unlock devastating Arcane Relic Arts.',
    steps: [
      {
        id: 'arcanist_1',
        title: 'First Spark',
        text: 'Learn 3 skills in the Character Sheet (K)',
        target: 3,
        measure: (g) => g.progress?.ranks?.size ?? 0,
        reward: { xpLevels: 1.5, coins: 60, skillPoints: 2 },
      },
      {
        id: 'arcanist_2',
        title: 'Channeler',
        text: 'Craft any magic staff or reach Level 25',
        target: 1,
        measure: (g, c) => ((g.progress?.level ?? 1) >= 25 || hasAnyItem(g, ARCANE_ITEMS, c) ? 1 : 0),
        reward: { xpLevels: 2, coins: 160, statPoints: 4, skillPoints: 2 },
      },
      {
        id: 'arcanist_3',
        title: 'Awakened Power',
        text: 'Reach Level 60 and learn at least 1 active skill',
        target: 1,
        measure: (g) => {
          const hasActive = [...(g.progress?.ranks?.keys() ?? [])].some((id) => NODE[id]?.active);
          return (g.progress?.level ?? 1) >= 60 && hasActive ? 1 : 0;
        },
        reward: { xpLevels: 3, coins: 500, statPoints: 6, art: 'quest_arcane_overdrive' },
      },
      {
        id: 'arcanist_4',
        title: 'High Magus',
        text: 'Reach Level 180',
        target: 180,
        measure: (g) => g.progress?.level ?? 1,
        reward: { xpLevels: 3.5, coins: 1500, statPoints: 8, skillPoints: 5 },
      },
      {
        id: 'arcanist_5',
        title: 'Starcaller',
        text: 'Reach Level 400',
        target: 400,
        measure: (g) => g.progress?.level ?? 1,
        reward: { xpLevels: 4.5, coins: 4000, statPoints: 12, art: 'quest_astral_nova' },
      },
      {
        id: 'arcanist_6',
        title: 'Transcendent Mind',
        text: 'Reach Level 700',
        target: 700,
        measure: (g) => g.progress?.level ?? 1,
        reward: { xpLevels: 6, coins: 10000, statPoints: 18, skillPoints: 10 },
      },
    ],
  },
  {
    id: 'vanguard',
    name: 'Path of the Vanguard',
    colour: '#56b4e9',
    summary: 'Aid settlements, complete Elder chains, and climb the Adventurers\' Guild ranks.',
    steps: [
      {
        id: 'vanguard_1',
        title: 'Helping Hand',
        text: 'Complete 2 Villager jobs or Guild quests',
        target: 2,
        measure: (g, c) => Math.max(c['jobs:done'] ?? 0, (g.quests?.total ?? 0) + (g.guild?.done ?? 0)),
        reward: { xpLevels: 1.5, coins: 50, statPoints: 3 },
      },
      {
        id: 'vanguard_2',
        title: 'Guild Initiate',
        text: 'Earn promotion to Guild Rank E',
        target: 1,
        measure: (g) => (rankIndex(g.guild?.rank ?? 'F') >= rankIndex('E') ? 1 : 0),
        reward: { xpLevels: 2, coins: 150, skillPoints: 2 },
      },
      {
        id: 'vanguard_3',
        title: 'Seasoned Adventurer',
        text: 'Complete an Elder story chain or reach Guild Rank D',
        target: 1,
        measure: (g) => {
          const chains = Object.values(g.quests?.chains ?? {}).reduce((a, b) => a + b, 0);
          return chains >= 1 || rankIndex(g.guild?.rank ?? 'F') >= rankIndex('D') ? 1 : 0;
        },
        reward: { xpLevels: 3, coins: 450, statPoints: 6, skillPoints: 2 },
      },
      {
        id: 'vanguard_4',
        title: 'Vanguard Captain',
        text: 'Reach Guild Rank B',
        target: 1,
        measure: (g) => (rankIndex(g.guild?.rank ?? 'F') >= rankIndex('B') ? 1 : 0),
        reward: { xpLevels: 3.5, coins: 1500, statPoints: 10, art: 'quest_vanguard_warcry' },
      },
      {
        id: 'vanguard_5',
        title: 'Paragon of the Realm',
        text: 'Reach Guild Rank S',
        target: 1,
        measure: (g) => (rankIndex(g.guild?.rank ?? 'F') >= rankIndex('S') ? 1 : 0),
        reward: { xpLevels: 4.5, coins: 5000, statPoints: 14, skillPoints: 5 },
      },
      {
        id: 'vanguard_6',
        title: 'Exalted Champion',
        text: 'Reach Guild Rank SS',
        target: 1,
        measure: (g) => (rankIndex(g.guild?.rank ?? 'F') >= rankIndex('SS') ? 1 : 0),
        reward: { xpLevels: 6, coins: 15000, statPoints: 20, skillPoints: 8 },
      },
    ],
  },
  /**
   * Story Questline: Path of the Sovereign & Hero.
   *
   * How: Guides the player from Hesper's Prologue through earning the **Hero** title (unlocking
   * Command of Mercenaries & Adventurers) and the **King** title (unlocking Royal Command of NPCs),
   * practicing both leadership roles in the world, and finally uniting the realm as **Savior of Emberglade**.
   * Why: Makes the Hero and King titles and their NPC/Mercenary command powers a core playable
   * narrative arc rather than hidden endgame stats.
   * Benefits:
   * - Smoothly introduces players to commanding Mercenaries, Adventurers, and settlement NPCs.
   * - Auto-equips authority titles upon claim so leadership controls activate immediately.
   */
  {
    id: 'sovereign',
    name: 'Path of the Sovereign & Hero',
    colour: '#f2c94c',
    summary: 'Rise from wanderer to Hero and King — command Mercenaries, Adventurers, and NPCs to save Emberglade.',
    steps: [
      {
        id: 'sovereign_1',
        title: 'Heeding the Call',
        text: 'Complete Hesper\'s Prologue or speak with a Village Elder or Guild Master',
        target: 1,
        measure: (g, c) => (g.story?.done || (c['talk:elder'] ?? 0) > 0 || (c['talk:guildmaster'] ?? 0) > 0 ? 1 : 0),
        reward: { xpLevels: 1.5, coins: 80, statPoints: 3, title: 'title_adventurer' },
      },
      {
        id: 'sovereign_2',
        title: 'Trial of the Hero',
        text: 'Reach Guild Rank E, defeat 10 hostile creatures, or defeat 1 Mercenary to earn the Hero title',
        target: 1,
        measure: (g, c) => {
          const kills = Math.max(c['slay:any'] ?? 0, Object.values(g.journal?.slain ?? {}).reduce((a, b) => a + b, 0));
          return rankIndex(g.guild?.rank ?? 'F') >= rankIndex('E') || kills >= 10 || (g.mercenaries?.kills ?? 0) >= 1 ? 1 : 0;
        },
        reward: { xpLevels: 2.5, coins: 250, statPoints: 4, skillPoints: 2, title: 'title_hero' },
      },
      {
        id: 'sovereign_3',
        title: 'Banner of the Warband',
        text: 'As Hero, recruit a Mercenary or Adventurer and issue a Warband command (Follow, Guard, or Attack)',
        target: 2,
        measure: (g, c) => {
          const recruited = (g.command?.stats?.alliesRecruited ?? 0) > 0 || (c['command:recruit_ally'] ?? 0) > 0 ? 1 : 0;
          const ordered = (g.command?.stats?.allyCommands ?? 0) > 0 || (c['command:ally_order'] ?? 0) > 0 ? 1 : 0;
          return recruited + ordered;
        },
        reward: { xpLevels: 3, coins: 500, statPoints: 6, title: 'title_commander' },
      },
      {
        id: 'sovereign_4',
        title: 'Claim to the Crown',
        text: 'Restore 2 Keeper hearths or complete 5 Villager/Guild quests to earn the King title',
        target: 1,
        measure: (g, c) => {
          const restored = Math.max(g.encounters?.restored?.size ?? 0, g.gen?.restored?.size ?? 0);
          const jobs = Math.max(c['jobs:done'] ?? 0, (g.quests?.total ?? 0) + (g.guild?.done ?? 0));
          return restored >= 2 || jobs >= 5 ? 1 : 0;
        },
        reward: { xpLevels: 3.5, coins: 1000, statPoints: 8, skillPoints: 3, title: 'title_king' },
      },
      {
        id: 'sovereign_5',
        title: 'Decree of the King',
        text: 'As King, recruit or rally an NPC into your Royal Retinue and issue a Royal Decree',
        target: 2,
        measure: (g, c) => {
          const recruited = (g.command?.stats?.npcsRecruited ?? 0) > 0 || (c['command:recruit_npc'] ?? 0) > 0 ? 1 : 0;
          const ordered = (g.command?.stats?.npcCommands ?? 0) > 0 || (c['command:npc_order'] ?? 0) > 0 ? 1 : 0;
          return recruited + ordered;
        },
        reward: { xpLevels: 4, coins: 2500, statPoints: 10, title: 'title_protector' },
      },
      {
        id: 'sovereign_6',
        title: 'Unite the Realm',
        text: 'Claim 4 Seals of the Twelve or reach Guild Rank A while holding both Hero and King titles',
        target: 1,
        measure: (g) => {
          const hasBoth = !!(g.titles?.has?.('title_hero') && g.titles?.has?.('title_king'));
          const power = (g.twelve?.taken?.length ?? 0) >= 4 || rankIndex(g.guild?.rank ?? 'F') >= rankIndex('A');
          return hasBoth && power ? 1 : 0;
        },
        reward: { xpLevels: 6, coins: 10000, statPoints: 20, skillPoints: 8, title: 'title_world_saver' },
      },
    ],
  },
  /**
   * Tailoring & Enchanting Questline: Path of the Loom & Rune.
   *
   * How: Guides the player through gathering Moonwoven Silk, weaving Sunweave Bolts, collecting
   * elemental essences (`tide_pearl`, `ember_heart`, `frost_heart`, `gale_feather`), inscribing
   * gear/clothing enchantments, and crafting Legendary/Mythic clothing — rewarding specialty
   * tailoring & rune materials at every milestone.
   * Why: Directly connects clothing progression and enchantments to structured quests and clears.
   * Benefits:
   * - Gives players reliable quest milestones that unlock clothing tiers and pay out rare crafting materials.
   */
  {
    id: 'artisan',
    name: 'Path of the Loom & Rune',
    colour: '#d98be0',
    summary: 'Spin rare silks, claim elemental essences, inscribe runes, and weave Mythic clothing.',
    steps: [
      {
        id: 'artisan_1',
        title: 'First Stitch',
        text: 'Gather Moonwoven Silk or craft any clothing outfit',
        target: 1,
        measure: (g, c) => hasAnyItem(g, ['silk_thread', ...ALL_OUTFITS], c, 'craft:outfit'),
        reward: { xpLevels: 1.5, coins: 60, statPoints: 2, items: [['silk_thread', 3], ['rune_vellum', 1]] },
      },
      {
        id: 'artisan_2',
        title: 'Elemental Threads',
        text: 'Obtain any elemental essence (Tideheart, Cinder Core, Permafrost Core, or Tempest Plume)',
        target: 1,
        measure: (g, c) => hasAnyItem(g, ESSENCE_ITEMS, c),
        reward: { xpLevels: 2, coins: 160, skillPoints: 2, items: [['sunweave_cloth', 2]] },
      },
      {
        id: 'artisan_3',
        title: 'Rune & Needle',
        text: 'Apply an enchantment to any gear/clothing or craft a Sunweave Bolt',
        target: 1,
        measure: (g, c) => ((c.enhance ?? 0) > 0 || hasAnyItem(g, ['sunweave_cloth'], c) ? 1 : 0),
        reward: { xpLevels: 2.5, coins: 350, statPoints: 4, items: [['rune_vellum', 2], ['tide_pearl', 1], ['ember_heart', 1]] },
      },
      {
        id: 'artisan_4',
        title: 'Master Weaver',
        text: 'Craft any Rare or higher outfit (Frostwarden, Duneveil, Wildwood, Ironroot, or greater)',
        target: 1,
        measure: (g, c) => hasAnyItem(g, RARE_PLUS_OUTFITS, c),
        reward: { xpLevels: 3.5, coins: 1000, statPoints: 6, skillPoints: 3, items: [['astral_thread', 2], ['gale_feather', 2]] },
      },
      {
        id: 'artisan_5',
        title: 'Relic Enchanter',
        text: 'Apply 2 enchantments or clear a Dungeon for Starlight Thread',
        target: 1,
        measure: (g, c) => ((c.enhance ?? 0) >= 2 || Object.values(g.dungeons?.clears ?? {}).some((n) => n > 0) ? 1 : 0),
        reward: { xpLevels: 4.5, coins: 3000, statPoints: 10, skillPoints: 4, items: [['astral_thread', 3], ['rune_vellum', 3]] },
      },
      {
        id: 'artisan_6',
        title: 'Sovereign Regalia',
        text: 'Craft any Legendary or Mythic outfit (Sunkeeper, Nightbloom, Worldheart, or Skyfire)',
        target: 1,
        measure: (g, c) => hasAnyItem(g, LEGENDARY_PLUS_OUTFITS, c),
        reward: { xpLevels: 6, coins: 10000, statPoints: 18, skillPoints: 8, items: [['mythic_relic', 1], ['astral_thread', 4]] },
      },
    ],
  },
  /**
   * Mythical Velaris Questline: Path of Absolute Pardon.
   *
   * How: Six escalating mythical trials hosted by Arch-Confessor Vaelen and High Arbiter Morvain
   * inside the Great Exile Pardon City of Velaris. Each completed step awards one piece of the
   * 6-piece **Sovereign's Absolution** mythical armor set (`absolution_sabatons` through
   * `absolution_helm`).
   * Why: Gives players a memorable, rewarding mythical quest arc rooted in Velaris that culminates
   * in permanent Bounty Immunity (`bountyImmune: 1`) while wearing the complete 6-piece set.
   * Benefits:
   * - Integrates seamlessly with Velaris's NPCs, Exile Ransom, 100-hunter ladder, and The Twelve.
   * - Claimable both at Arch-Confessor Vaelen's Gothic Sanctuary Shrine and in Journal → Paths.
   */
  {
    id: 'pardon',
    name: 'Path of Absolute Pardon',
    colour: '#e63950',
    minLevel: PARDON_MIN_LEVEL,
    clueGated: true,
    summary: `Requires Lv ${PARDON_MIN_LEVEL}+. Complete the Mythical Trials of Velaris to forge the 6-piece Sovereign's Absolution armor and gain eternal immunity to bounties.`,
    steps: [
      {
        id: 'pardon_1',
        title: 'Pilgrimage to Velaris',
        text: 'Stand in the Great Exile Pardon City of Velaris and heed Arch-Confessor Vaelen\'s first decree',
        target: 1,
        measure: (g, c) => ((g.progress?.level ?? 1) >= PARDON_MIN_LEVEL && ((c['talk:exile_questgiver'] ?? 0) > 0 || (c['talk:exile_broker'] ?? 0) > 0 || g.law?.inVelarisSanctuary) ? 1 : 0),
        reward: { xpLevels: 2, coins: 300, statPoints: 4, items: [['absolution_sabatons', 1]] },
      },
      {
        id: 'pardon_2',
        title: 'Voices of the Sanctuary',
        text: 'Speak with 4 citizens, merchants, or wardens inside the City of Velaris to learn the Charter of Absolution',
        target: 4,
        measure: (g, c) => c['velaris:voices'] ?? 0,
        reward: { xpLevels: 2.5, coins: 600, statPoints: 4, skillPoints: 2, items: [['absolution_vambraces', 1]] },
      },
      {
        id: 'pardon_3',
        title: 'Trial of the Hunted',
        text: 'Defeat 3 Bounty Hunters or Mercenaries, or seal an Exile Ransom at Velaris',
        target: 1,
        measure: (g, c) => ((g.mercenaries?.kills ?? 0) >= 3 || (c['velaris:ransom'] ?? 0) > 0 ? 1 : 0),
        reward: { xpLevels: 3, coins: 1500, statPoints: 6, skillPoints: 2, items: [['absolution_greaves', 1]] },
      },
      {
        id: 'pardon_4',
        title: 'Bane of the Realm\'s Terrors',
        text: 'Defeat 2 Legendary-tier or stronger creatures across Emberglade',
        target: 2,
        measure: (g, c) => c['slay:legendary'] ?? 0,
        reward: { xpLevels: 4, coins: 3500, statPoints: 8, skillPoints: 3, items: [['absolution_pauldrons', 1]] },
      },
      {
        id: 'pardon_5',
        title: 'Seal of the Twelve',
        text: 'Claim 2 Seals from the Twelve Mythical Guardians or slay an Abomination',
        target: 2,
        measure: (g, c) => Math.max(g.twelve?.taken?.length ?? 0, (c['slay:abomination'] ?? 0) * 2),
        reward: { xpLevels: 5, coins: 7500, statPoints: 10, skillPoints: 4, items: [['absolution_cuirass', 1]] },
      },
      {
        id: 'pardon_6',
        title: 'The Unbound Decree',
        text: 'Stand inside the Great Exile Pardon City of Velaris to claim the Sovereign\'s Absolution Crown-Helm',
        target: 1,
        measure: (g, c) => (g.law?.inVelarisSanctuary || (c['talk:exile_questgiver'] ?? 0) > 0 || (c['talk:exile_broker'] ?? 0) > 0 ? 1 : 0),
        reward: { xpLevels: 6, coins: 15000, statPoints: 15, skillPoints: 6, items: [['absolution_helm', 1]] },
      },
    ],
  },
  /**
   * Invocation Questline: Path of the Unbound Will.
   *
   * How: Six escalating trials of battle, Haki mastery, and sovereign feats that unlock each of the
   * six Haki & anime Invocation arts (`observation_haki`, `armament_haki`, `conquerors_haki`,
   * `flash_step`, `dimensional_cleave`, `divine_departure`).
   * Why: Makes Haki and sovereign anime Invocations earned through an authentic warrior's questline
   * instead of un-gated point spending, while separating elemental & space area arts into Elemental & Space.
   * Benefits:
   * - Claiming each step immediately unlocks that Invocation at Rank 1 and slots it onto the skill bar.
   */
  {
    id: 'invocations',
    name: 'Path of the Unbound Will',
    colour: '#ff4d6d',
    summary: 'Awaken Haki and sovereign anime Invocation arts through combat trials and willpower.',
    steps: [
      {
        id: 'invocations_1',
        title: 'Sense the Unseen',
        text: 'Defeat 8 hostile creatures or reach Level 10 to awaken Observation Haki',
        target: 1,
        measure: (g, c) => ((c['slay:any'] ?? 0) >= 8 || Object.values(g.journal?.slain ?? {}).reduce((a, b) => a + b, 0) >= 8 || (g.progress?.level ?? 1) >= 10 ? 1 : 0),
        reward: { xpLevels: 1.5, coins: 120, statPoints: 3, invocation: 'observation_haki' },
      },
      {
        id: 'invocations_2',
        title: 'Iron Will, Iron Body',
        text: 'Defeat 3 Rare-tier or stronger creatures or reach Level 25 to awaken Armament Haki',
        target: 1,
        measure: (g, c) => ((c['slay:rare'] ?? 0) >= 3 || (g.progress?.level ?? 1) >= 25 ? 1 : 0),
        reward: { xpLevels: 2, coins: 300, statPoints: 4, skillPoints: 2, invocation: 'armament_haki' },
      },
      {
        id: 'invocations_3',
        title: 'King\'s Disposition',
        text: 'Defeat a Unique-tier or stronger creature or reach Level 50 to awaken Conqueror\'s Haki',
        target: 1,
        measure: (g, c) => ((c['slay:unique'] ?? 0) >= 1 || (g.progress?.level ?? 1) >= 50 ? 1 : 0),
        reward: { xpLevels: 2.5, coins: 700, statPoints: 6, skillPoints: 3, invocation: 'conquerors_haki' },
      },
      {
        id: 'invocations_4',
        title: 'Shunpo: Step Beyond Sight',
        text: 'Reach Level 75 and defeat 20 creatures, or defeat a Legendary creature to master Flash Step',
        target: 1,
        measure: (g, c) => {
          const kills = Math.max(c['slay:any'] ?? 0, Object.values(g.journal?.slain ?? {}).reduce((a, b) => a + b, 0));
          return ((g.progress?.level ?? 1) >= 75 && kills >= 20) || (c['slay:legendary'] ?? 0) >= 1 ? 1 : 0;
        },
        reward: { xpLevels: 3, coins: 1500, statPoints: 8, skillPoints: 3, invocation: 'flash_step' },
      },
      {
        id: 'invocations_5',
        title: 'Blade That Parts Space',
        text: 'Claim 2 Seals of the Twelve or defeat 3 Legendary-tier or stronger creatures for Dimensional Cleave',
        target: 1,
        measure: (g, c) => ((g.twelve?.taken?.length ?? 0) >= 2 || (c['slay:legendary'] ?? 0) >= 3 ? 1 : 0),
        reward: { xpLevels: 4, coins: 3500, statPoints: 10, skillPoints: 4, invocation: 'dimensional_cleave' },
      },
      {
        id: 'invocations_6',
        title: 'Sovereign\'s Departure',
        text: 'Claim 5 Seals of the Twelve or defeat a Mythical-tier or stronger creature for Divine Departure',
        target: 1,
        measure: (g, c) => ((g.twelve?.taken?.length ?? 0) >= 5 || (c['slay:mythical'] ?? 0) >= 1 ? 1 : 0),
        reward: { xpLevels: 5.5, coins: 8000, statPoints: 16, skillPoints: 6, invocation: 'divine_departure' },
      },
    ],
  },
]);

export const QUESTLINE_BY_ID = Object.freeze(Object.fromEntries(QUESTLINES.map((q) => [q.id, q])));

/**
 * Formats a concise human-readable reward summary for a questline step.
 *
 * How: Collects XP, coin, stat point, skill point, and Relic Art unlock strings into a dot-separated line.
 * Why: Shared by the Journal Paths tab, toast notifications, and unit tests.
 * Benefits:
 * - Transparently shows players exactly how much power each milestone grants.
 *
 * @param {Object} reward - Step reward descriptor `{ xpLevels?, coins?, statPoints?, skillPoints?, art? }`.
 * @returns {string} Formatted reward summary.
 */
export function rewardSummary(reward) {
  if (!reward) return '';
  const parts = [];
  if (reward.xpLevels) parts.push(`+${reward.xpLevels} lv XP`);
  if (reward.coins) parts.push(`${reward.coins.toLocaleString()} coins`);
  if (reward.statPoints) parts.push(`+${reward.statPoints} stat pts`);
  if (reward.skillPoints) parts.push(`+${reward.skillPoints} skill pts`);
  if (reward.art && NODE[reward.art]) parts.push(`Skill: ${NODE[reward.art].name}`);
  if (reward.invocation && NODE[reward.invocation]) parts.push(`Invocation: ${NODE[reward.invocation].name}`);
  if (reward.title && TITLES[reward.title]) parts.push(`Title: ${TITLES[reward.title].name}`);
  if (reward.items?.length) {
    for (const [id, n] of reward.items) if (ITEMS[id]) parts.push(`+${n} ${ITEMS[id].name}`);
  }
  return parts.join(' · ');
}

export class Questlines {
  /**
   * Initializes the parallel questlines tracker from saved state (or fresh defaults for new/upgraded saves).
   *
   * How: Restores per-path completed step counts (`stage`), event counters (`counts`), unlocked Relic Art
   * IDs (`arts`), and the currently HUD-pinned path (`pinned`). Immediately syncs unlocked Relic Arts into
   * `game.progress` without double-paying already-completed milestones.
   * Why: Keeps save files backwards-compatible and guarantees unlocked Relic Arts are immediately active on load.
   * Benefits:
   * - Seamless upgrade path for existing worlds.
   * - Deterministic serialization via `toJSON()`.
   *
   * @param {Object} game - Owning `Game` instance.
   * @param {Object|null} [saved=null] - Serialized questline state from a save file.
   */
  constructor(game, saved = null) {
    this.game = game;
    const s = saved && typeof saved === 'object' ? saved : {};
    this.stage = Object.fromEntries(QUESTLINES.map((q) => [q.id, Math.max(0, Math.min(q.steps.length, Math.floor(s.stage?.[q.id] ?? 0)))]));
    this.counts = Object.fromEntries(Object.entries(s.counts && typeof s.counts === 'object' ? s.counts : {}).filter(([, n]) => Number.isFinite(n) && n >= 0));
    this.notified = new Set(Array.isArray(s.notified) ? s.notified.filter((id) => typeof id === 'string') : []);
    this.arts = new Set(Array.isArray(s.arts) ? s.arts.filter((id) => NODE[id]?.questArt) : []);
    this.invocations = new Set(Array.isArray(s.invocations) ? s.invocations.filter((id) => NODE[id]?.invocationQuest) : []);
    // Ensure any already-completed steps' arts & invocations are present
    for (const q of QUESTLINES) {
      for (let i = 0; i < this.stage[q.id]; i++) {
        const art = q.steps[i]?.reward?.art;
        if (art && NODE[art]) this.arts.add(art);
        const inv = q.steps[i]?.reward?.invocation;
        if (inv && NODE[inv]) this.invocations.add(inv);
      }
    }
    this.pinned = QUESTLINE_BY_ID[s.pinned] ? s.pinned : QUESTLINES[0].id;
    this.game.progress?.setQuestArts(this.arts);
    this.game.progress?.setUnlockedInvocations(this.invocations);
  }

  /**
   * Pins a questline so its current milestone shows on the HUD beneath Hesper's story line.
   *
   * @param {string} id - Questline id (`'forge'`, `'hunter'`, `'hearths'`, `'arcanist'`, `'vanguard'`).
   * @returns {boolean} True when pinned successfully.
   */
  pin(id) {
    if (!QUESTLINE_BY_ID[id]) return false;
    this.pinned = id;
    this.game.emit('questlines', { state: 'pin', id });
    return true;
  }

  /**
   * Checks whether the player meets the minimum level requirement for questline `id`.
   *
   * @param {string} id - Questline id.
   * @returns {boolean} True when player level >= `minLevel` (or no `minLevel` exists).
   */
  hasMinLevel(id) {
    const q = QUESTLINE_BY_ID[id];
    if (!q?.minLevel) return true;
    return (this.game?.progress?.level ?? 1) >= q.minLevel;
  }

  /**
   * Checks whether questline `id` has been unlocked/acquired by the player.
   *
   * How: Regular paths are always unlocked; clue-gated mythical paths (`pardon`) remain hidden
   * until the player reaches `PARDON_MIN_LEVEL` (350) AND receives the first clue from Velaris
   * (`pardon:unlocked`, `talk:exile_questgiver`, `talk:exile_broker`, or already progressed `stage > 0`).
   * Why: Prevents endgame mythical questlines from cluttering the HUD or spoiling steps early.
   * Benefits:
   * - Single source of truth used by `pardonHudLine()`, `journalRows()`, `progressOf()`, and `openVelarisQuest()`.
   *
   * @param {string} id - Questline id.
   * @returns {boolean} True when unlocked and visible on HUD/Journal.
   */
  isUnlocked(id) {
    const q = QUESTLINE_BY_ID[id];
    if (!q) return false;
    if (!q.clueGated && !q.minLevel) return true;
    if ((this.stage[id] ?? 0) > 0) return true;
    const hasClue = (this.counts['pardon:unlocked'] ?? 0) > 0
      || (this.counts['talk:exile_questgiver'] ?? 0) > 0
      || (this.counts['talk:exile_broker'] ?? 0) > 0;
    return this.hasMinLevel(id) && hasClue;
  }

  /**
   * Returns the current active step of questline `id`, or `null` if all 6 steps are complete.
   *
   * @param {string} id - Questline id.
   * @returns {Object|null} Active step descriptor or null.
   */
  currentStep(id) {
    const q = QUESTLINE_BY_ID[id];
    if (!q) return null;
    return q.steps[this.stage[id]] ?? null;
  }

  /**
   * Computes `[done, target]` progress for a questline's current step.
   *
   * @param {string} id - Questline id.
   * @returns {[number, number]} Clamped progress tuple.
   */
  progressOf(id) {
    const step = this.currentStep(id);
    if (!step) return [1, 1];
    if (!this.isUnlocked(id)) return [0, step.target];
    const done = Math.max(0, Math.min(step.target, Math.floor(step.measure(this.game, this.counts))));
    return [done, step.target];
  }

  /**
   * Total completed milestones across all five parallel questlines.
   *
   * @returns {{ done: number, total: number }} Aggregate completion counts.
   */
  get summary() {
    const total = QUESTLINES.reduce((s, q) => s + q.steps.length, 0);
    const done = QUESTLINES.reduce((s, q) => s + (this.stage[q.id] ?? 0), 0);
    return { done, total };
  }

  /**
   * Records a generic game event (`record(key, n)`) and checks all five paths for newly completed steps.
   *
   * How: Increments relevant counters (`enhance`, craft family flags, job completions) and triggers `check()`.
   * Why: Keeps questline tracking decoupled from individual gameplay handlers via the existing `game.record()` bus.
   * Benefits:
   * - Single integration point for crafting, exploring, keeper restoration, seals, and enhancements.
   *
   * @param {string} key - Event key (e.g., `'craft:vein_breaker'`, `'enhance'`, `'seal'`).
   * @param {number} [n=1] - Event increment.
   */
  note(key, n = 1) {
    if (key === 'enhance') this.counts.enhance = (this.counts.enhance ?? 0) + n;
    if (
      key === 'talk:elder'
      || key === 'talk:guildmaster'
      || key === 'talk:exile_broker'
      || key === 'talk:exile_questgiver'
      || key === 'pardon:unlocked'
      || key === 'velaris:voices'
      || key === 'velaris:ransom'
      || key === 'command:recruit_npc'
      || key === 'command:npc_order'
      || key === 'command:recruit_ally'
      || key === 'command:ally_order'
    ) {
      const wasUnlocked = (key === 'talk:exile_broker' || key === 'talk:exile_questgiver' || key === 'pardon:unlocked')
        ? this.isUnlocked('pardon')
        : true;
      this.counts[key] = (this.counts[key] ?? 0) + n;
      if ((key === 'talk:exile_broker' || key === 'talk:exile_questgiver') && this.hasMinLevel('pardon')) {
        this.counts['pardon:unlocked'] = Math.max(1, this.counts['pardon:unlocked'] ?? 0);
      }
      if (!wasUnlocked && this.isUnlocked('pardon')) {
        this.game.toast('Mythical Quest Acquired: Path of Absolute Pardon — Tracked on your HUD!');
        this.game.emit('questlines', { state: 'unlocked', id: 'pardon' });
      }
    }
    if (key.startsWith('craft:')) {
      const id = key.slice(6);
      if (IRON_GEAR.includes(id)) this.counts['craft:iron'] = (this.counts['craft:iron'] ?? 0) + n;
      if (RELIC_TOOLS.includes(id)) this.counts['craft:relic_tool'] = (this.counts['craft:relic_tool'] ?? 0) + n;
      if (HIGH_GEAR.includes(id)) this.counts['craft:high_gear'] = (this.counts['craft:high_gear'] ?? 0) + n;
      if (MYTHIC_WEAPONS.includes(id)) this.counts['craft:mythic_weapon'] = (this.counts['craft:mythic_weapon'] ?? 0) + n;
      if (ALL_OUTFITS.includes(id)) this.counts['craft:outfit'] = (this.counts['craft:outfit'] ?? 0) + n;
    }
    this.check();
  }

  /**
   * Records a defeated hostile creature's tier for Path of the Beast Hunter milestones.
   *
   * How: Increments `'slay:any'` and every tier threshold at or below the slain creature's tier
   * (`rare`, `unique`, `legendary`, `abomination`), then evaluates step completions.
   * Why: Allows higher-tier kills (like a Legendary boss) to count toward earlier hunter tiers too.
   * Benefits:
   * - Players are never forced to backtrack to kill weaker mobs if they already defeated stronger ones.
   *
   * @param {Object} enemy - Defeated enemy entity with `.kind`.
   * @param {string} tier - Canonical tier string from `TIERS`.
   */
  slain(enemy, tier = 'common') {
    const idx = TIERS.indexOf(tier);
    this.counts['slay:any'] = (this.counts['slay:any'] ?? 0) + 1;
    if (idx >= TIERS.indexOf('rare')) this.counts['slay:rare'] = (this.counts['slay:rare'] ?? 0) + 1;
    if (idx >= TIERS.indexOf('unique')) this.counts['slay:unique'] = (this.counts['slay:unique'] ?? 0) + 1;
    if (idx >= TIERS.indexOf('legendary')) this.counts['slay:legendary'] = (this.counts['slay:legendary'] ?? 0) + 1;
    if (idx >= TIERS.indexOf('mythical')) this.counts['slay:mythical'] = (this.counts['slay:mythical'] ?? 0) + 1;
    if (idx >= TIERS.indexOf('abomination')) this.counts['slay:abomination'] = (this.counts['slay:abomination'] ?? 0) + 1;
    this.check();
  }

  /**
   * Records completion of a villager job or guild quest for Path of the Vanguard.
   */
  jobDone() {
    this.counts['jobs:done'] = (this.counts['jobs:done'] ?? 0) + 1;
    this.check();
  }

  /**
   * Returns true when questline `id`'s current active step has reached its target and is ready to claim.
   *
   * @param {string} id - Questline id.
   * @returns {boolean} True when claimable.
   */
  ready(id) {
    if (!this.isUnlocked(id)) return false;
    const step = this.currentStep(id);
    if (!step) return false;
    const [done, target] = this.progressOf(id);
    return done >= target;
  }

  /**
   * Total count of questline paths that currently have a milestone ready to claim.
   *
   * @returns {number} Claimable count.
   */
  get readyCount() {
    return QUESTLINES.filter((q) => this.ready(q.id)).length;
  }

  /**
   * Evaluates all five questlines and notifies the player once whenever a milestone becomes ready to claim.
   *
   * How: Checks each path's active step against its progress target. Newly ready milestones are recorded
   * in `this.notified` and announced with a toast pointing to Journal → Paths (`J`) so rewards never
   * interrupt combat or unexpectedly alter inventory/coins until claimed by the player.
   * Why: Explicit claiming gives players full control over when to receive XP bursts, stat/skill points,
   * coins, and Relic Arts, and avoids unintended side-effects during automated or in-combat actions.
   * Benefits:
   * - Clean RPG claim loop in Journal → Paths (`claim(id)` / `claimAll()`).
   * - Zero surprise coin/level mutations mid-action.
   *
   * @returns {number} Number of newly ready milestones announced during this check.
   */
  check() {
    let newlyReady = 0;
    for (const q of QUESTLINES) {
      const step = this.currentStep(q.id);
      if (!step) continue;
      if (this.ready(q.id) && !this.notified.has(step.id)) {
        this.notified.add(step.id);
        newlyReady++;
        this.game.toast(`${q.name}: ${step.title} ready! Claim in Journal (J → Paths)`);
      }
    }
    if (newlyReady > 0) this.game.emit('questlines', { state: 'ready', count: newlyReady });
    return newlyReady;
  }

  /**
   * Claims the reward for questline `id`'s currently completed milestone and advances the path.
   *
   * How: Verifies `ready(id)`, advances `this.stage[id]`, awards coins, permanent bonus stat/skill points,
   * Relic Art unlocks (auto-slotted onto free skill bar keys), and scaled XP bursts, then rotates `pinned`
   * if the claimed path reached 6/6.
   * Why: Centralizes all milestone reward payouts into one atomic, player-triggered action.
   * Benefits:
   * - Safe, idempotent reward payout with instant HUD/Character Sheet refresh.
   *
   * @param {string} id - Questline id to claim.
   * @returns {boolean} True when a reward was claimed.
   */
  claim(id) {
    const path = QUESTLINE_BY_ID[id];
    const step = this.currentStep(id);
    if (!path || !step || !this.ready(id)) return false;
    this.completeStep(path, step);
    if (!this.currentStep(this.pinned)) {
      const nextOpen = QUESTLINES.find((q) => this.currentStep(q.id));
      if (nextOpen) this.pinned = nextOpen.id;
    }
    this.check();
    this.game.emit('questlines', { state: 'claimed', id, step: step.id });
    return true;
  }

  /**
   * Claims every currently ready milestone across all five progression paths (looping if a reward
   * satisfies a subsequent step).
   *
   * @returns {number} Total milestones claimed.
   */
  claimAll() {
    let total = 0;
    let again = true;
    while (again) {
      again = false;
      for (const q of QUESTLINES) {
        if (this.claim(q.id)) {
          total++;
          again = true;
        }
      }
    }
    return total;
  }

  /**
   * Grants all rewards for a completed questline milestone and announces it to the player.
   *
   * @param {Object} path - Questline definition from `QUESTLINES`.
   * @param {Object} step - Completed step definition.
   */
  completeStep(path, step) {
    const g = this.game, r = step.reward ?? {};
    this.stage[path.id] = (this.stage[path.id] ?? 0) + 1;
    if (r.coins) g.give('coin', r.coins);
    if (r.items?.length) for (const [id, n] of r.items) if (ITEMS[id]) g.give(id, n);
    if (r.statPoints) g.progress.addBonusStats(r.statPoints);
    if (r.skillPoints) g.progress.addBonusSkills(r.skillPoints);
    if (r.art && NODE[r.art]) {
      this.arts.add(r.art);
      g.progress.setQuestArts(this.arts);
      g.progress.toBar(r.art);
    }
    if (r.invocation && NODE[r.invocation]) {
      this.invocations.add(r.invocation);
      g.progress.setUnlockedInvocations(this.invocations);
      g.progress.toBar(r.invocation);
    }
    if (r.title && TITLES[r.title] && g.titles) {
      g.titles.unlock(r.title);
      // Auto-equip story authority titles (Hero, King, Savior) if space is available so commands activate immediately
      if (TITLES[r.title].authority) g.titles.equip(r.title);
    }
    if (r.item && ITEMS[r.item]) g.give(r.item, 1);
    if (r.xpLevels) {
      const xp = Math.round(xpToNext(g.progress.level) * r.xpLevels);
      g.gainXp(xp);
    }
    checkTitleUnlocks(g);
    const text = `${path.name}: ${step.title} claimed! (${rewardSummary(r)})`;
    g.toast(text);
    if (path.clueGated) {
      const nextStep = path.steps[this.stage[path.id]];
      if (nextStep) {
        g.toast(`Next clue uncovered (${this.stage[path.id] + 1}/${path.steps.length}): ${nextStep.title} — ${nextStep.text}`);
      }
    }
    g.emit('progress');
    g.emit('inv');
  }

  /**
   * Returns the dedicated HUD tracker row for the Velaris Mythical Questline (**Path of Absolute
   * Pardon**) as soon as it has been acquired at Lv 350+, so it always appears on the HUD
   * immediately upon unlocking without waiting for manual pinning.
   *
   * @returns {{ who: string, what: string, state: string, id: string, ready: boolean }|null}
   */
  pardonHudLine() {
    if (!this.isUnlocked('pardon')) return null;
    const q = QUESTLINE_BY_ID.pardon;
    const step = this.currentStep('pardon');
    if (!q || !step) return null;
    const [done, target] = this.progressOf('pardon');
    const idx = this.stage.pardon + 1;
    const isReady = done >= target;
    return {
      id: 'path:pardon',
      who: `✦ ${q.name} · ${idx}/${q.steps.length}`,
      what: step.text,
      state: isReady ? '★ Click to claim' : target > 1 ? `${done}/${target}` : 'in progress',
      ready: isReady,
    };
  }

  /**
   * Returns the concise HUD tracker row for the currently pinned regular progression path (or any
   * unlocked path with a ready-to-claim reward), excluding `'pardon'` when `pardonHudLine()` is active.
   *
   * @returns {{ who: string, what: string, state: string, id: string }|null} HUD row data.
   */
  hudLine() {
    const pool = QUESTLINES.filter((q) => !q.clueGated && this.isUnlocked(q.id));
    const pinned = QUESTLINE_BY_ID[this.pinned];
    const q = (pinned && !pinned.clueGated && this.ready(pinned.id) ? pinned : pool.find((p) => this.ready(p.id)))
      ?? (pinned && !pinned.clueGated ? pinned : null)
      ?? pool.find((p) => this.currentStep(p.id));
    if (!q) return null;
    const step = this.currentStep(q.id);
    if (!step) return null;
    const [done, target] = this.progressOf(q.id);
    const idx = this.stage[q.id] + 1;
    const isReady = done >= target;
    return {
      id: `path:${q.id}`,
      who: `${q.name} · ${idx}/${q.steps.length}`,
      what: step.text,
      state: isReady ? '★ Click to claim' : target > 1 ? `${done}/${target}` : 'in progress',
      ready: isReady,
    };
  }

  /**
   * Returns rich view data for all questlines for the Journal "Paths" tab and Velaris Quest dialog,
   * hiding clue-gated questlines until unlocked and hiding future trials until the previous clue
   * has been completed.
   *
   * @returns {Array<Object>} Structured questline summaries with step states, clue visibility, and rewards.
   */
  journalRows() {
    return QUESTLINES.map((q) => {
      const stage = this.stage[q.id] ?? 0;
      const unlocked = this.isUnlocked(q.id);
      const done = stage >= q.steps.length;
      const [curDone, curTarget] = this.progressOf(q.id);
      const canClaim = this.ready(q.id);
      return {
        id: q.id,
        name: q.name,
        colour: q.colour,
        summary: q.summary,
        minLevel: q.minLevel ?? null,
        clueGated: !!q.clueGated,
        unlocked,
        hidden: !unlocked,
        pinned: this.pinned === q.id,
        canClaim,
        stage,
        total: q.steps.length,
        done,
        steps: q.steps.map((s, i) => {
          const stepHidden = !!q.clueGated && (!unlocked || i > stage);
          return {
            id: s.id,
            title: stepHidden ? '??? — Undiscovered Clue' : s.title,
            text: stepHidden ? 'Complete the previous trial to uncover the next clue from Velaris.' : s.text,
            hidden: stepHidden,
            state: i < stage ? 'done' : i === stage ? (canClaim ? 'ready' : unlocked ? 'active' : 'locked') : 'locked',
            progress: i < stage ? [s.target, s.target] : i === stage && unlocked ? [curDone, curTarget] : [0, s.target],
            rewardText: stepHidden ? '???' : rewardSummary(s.reward),
          };
        }),
      };
    });
  }

  /**
   * Serializes questline progress for world saves.
   *
   * @returns {{ stage: Record<string, number>, counts: Record<string, number>, notified: string[], arts: string[], pinned: string }}
   */
  toJSON() {
    return {
      stage: { ...this.stage },
      counts: { ...this.counts },
      notified: [...this.notified],
      arts: [...this.arts],
      invocations: [...this.invocations],
      pinned: this.pinned,
    };
  }
}

// Re-export helper lists for tests and UI tooltips
export const RELIC_TOOL_IDS = Object.freeze([...RELIC_TOOLS]);
export const MYTHIC_WEAPON_IDS = Object.freeze([...MYTHIC_WEAPONS]);
export { ITEMS };
