/**
 * Parallel Progression Questlines ("Paths") for Emberglade: thirteen multi-step quest flows (the last four give the EX suits)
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
import { xpToNext, MAX_LEVEL } from '../progression/progress.js';
import { rankIndex } from '../settlements/guild.js';
import { TIERS } from '../creatures/mythics.js';
import { NODE } from '../progression/skilltree.js';
import { ITEMS } from '../equipment/items.js';
import { OUTFIT_LIST } from '../equipment/outfits.js';
import { TITLES, checkTitleUnlocks } from '../progression/titles.js';
import { teacherById, teacherForPath as teacherDefinitionForPath } from './teachers.js';
import { REGIONS } from '../../world/geography/regions.js';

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
// How many of a creature kind the player has slain, and how many of the twelve countries they have walked.
const slainOf = (game, kind) => game.journal?.slain?.[kind] ?? 0;
const countriesWalked = (game) => Object.keys(REGIONS).filter((id) => game.journal?.places?.has(id)).length;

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
    teacher: 'teacher_forge',
    minLevel: 20,
    scene: 'Mistress Orelda Emberforge, the Forge-Mother, a retired armory master with a smith apron standing before a glowing forge and anvil on a cliff-top autumn pine island, sparks flying, copper and iron weapons on racks, warm ember lighting, cinematic RPG concept art, atmospheric island dojo',
    steps: [
      {
        id: 'forge_1',
        title: 'Copper Foundations',
        text: 'Resolve ten marked strikes from the Forge-Mother\'s apprentice, taking no more than three hits',
        minLevel: 20,
        target: 1,
        measure: (g) => (g.trials?.won('forge') ? 1 : 0),
        trial: { kind: 'spar', strikes: 10, foe: { id: 'forge_apprentice', name: 'Forge Apprentice', level: 'player' }, rules: { maxHits: 3 } },
        reward: { xpLevels: 1.5, coins: 40, statPoints: 1 },
      },
      {
        id: 'forge_2',
        title: 'Iron Resolve',
        text: 'Hold the forge yard through three escalating waves without restoring health',
        minLevel: 35,
        target: 1,
        measure: (g) => (g.trials?.won('forge') ? 1 : 0),
        trial: { kind: 'waves', waves: 3, rules: { noHeal: true } },
        reward: { xpLevels: 2, coins: 100, skillPoints: 2 },
      },
      {
        id: 'forge_3',
        title: 'Tempered Edge',
        text: 'Craft a Vein-Breaker Pickaxe at the workbench since accepting the lesson',
        minLevel: 60,
        target: 1,
        measure: (g) => (g.trials?.won('forge') ? 1 : 0),
        trial: { kind: 'craft', item: 'vein_breaker', count: 1, rules: {} },
        reward: { xpLevels: 2.5, coins: 250, statPoints: 2, art: 'quest_forge_overclock' },
      },
      {
        id: 'forge_4',
        title: 'Relic Craftsman',
        text: 'Defeat the Forge-Mother\'s echo, harmable only after evading its marked strike',
        minLevel: 120,
        target: 1,
        measure: (g) => (g.trials?.won('forge') ? 1 : 0),
        trial: { kind: 'duel', foe: { id: 'forge_echo', name: 'Smith Echo', level: 300, bossTier: 'legendary', onlyAfterDodge: 1.2 }, rules: {} },
        reward: { xpLevels: 3, coins: 650, statPoints: 2, skillPoints: 3 },
      },
      {
        id: 'forge_5',
        title: 'Deep Core Alloys',
        text: 'Slay a Rare creature in Lv 120+ lands without falling below 40% health',
        minLevel: 250,
        target: 1,
        measure: (g) => (g.trials?.won('forge') ? 1 : 0),
        trial: { kind: 'hunt', tier: 'rare', regionMin: 120, rules: { minHp: 0.4 } },
        reward: { xpLevels: 3.5, coins: 1600, statPoints: 3, skillPoints: 4 },
      },
      {
        id: 'forge_6',
        title: 'Mythic Forgemaster',
        text: 'Craft the Dawnbreaker greatsword at the workbench since accepting the lesson',
        minLevel: 600,
        target: 1,
        measure: (g) => (g.trials?.won('forge') ? 1 : 0),
        trial: { kind: 'craft', item: 'dawnbreaker_blade', count: 1, rules: {} },
        reward: { xpLevels: 5, coins: 5000, statPoints: 5, skillPoints: 6, art: 'quest_masterwork_resonance' },
      },
    ],
  },
  {
    id: 'hunter',
    name: 'Path of the Beast Hunter',
    colour: '#e05a4f',
    summary: 'Hunt stronger creatures across each region to grow strong enough for the Twelve.',
    teacher: 'teacher_hunter',
    minLevel: 60,
    scene: 'Warden Thorne Greystalk, the Beast Warden, a veteran monster hunter with a ranger cloak and bow on a misty pine mountain island, tracking great beasts, rugged terrain, hunting trophies, cinematic RPG concept art, atmospheric woodland',
    steps: [
      {
        id: 'hunter_1',
        title: 'First Blood',
        text: 'Resolve five marked strikes from the Beast Warden\'s hound, taking no more than two hits',
        minLevel: 60,
        target: 1,
        measure: (g) => (g.trials?.won('hunter') ? 1 : 0),
        trial: { kind: 'spar', strikes: 5, foe: { id: 'hunter_hound', name: 'Warden\'s Hound', level: 'player' }, rules: { maxHits: 2 } },
        reward: { xpLevels: 1.5, coins: 35, statPoints: 1 },
      },
      {
        id: 'hunter_2',
        title: 'Big Game',
        text: 'Survive two waves of prowling beasts in the hunting grounds without healing',
        minLevel: 75,
        target: 1,
        measure: (g) => (g.trials?.won('hunter') ? 1 : 0),
        trial: { kind: 'waves', waves: 2, rules: { noHeal: true } },
        reward: { xpLevels: 2, coins: 110, skillPoints: 2 },
      },
      {
        id: 'hunter_3',
        title: 'Region Challenger',
        text: 'Slay a Unique creature in Lv 90+ lands without falling below 35% health',
        minLevel: 90,
        target: 1,
        measure: (g) => (g.trials?.won('hunter') ? 1 : 0),
        trial: { kind: 'hunt', tier: 'unique', regionMin: 90, rules: { minHp: 0.35 } },
        reward: { xpLevels: 2.5, coins: 300, statPoints: 2, art: 'quest_hunters_momentum' },
      },
      {
        id: 'hunter_4',
        title: 'Legend Slayer',
        text: 'Defeat the Beast Warden\'s echo, harmable only for 1.2 seconds after evading its marked strike',
        minLevel: 160,
        target: 1,
        measure: (g) => (g.trials?.won('hunter') ? 1 : 0),
        trial: { kind: 'duel', foe: { id: 'hunter_echo', name: 'Beast Echo', level: 400, bossTier: 'legendary', onlyAfterDodge: 1.2 }, rules: {} },
        reward: { xpLevels: 3.5, coins: 1000, statPoints: 3, skillPoints: 4 },
      },
      {
        id: 'hunter_5',
        title: 'Breaker of Seals',
        text: 'Slay a Legendary creature in Lv 250+ lands without falling below 30% health',
        minLevel: 350,
        target: 1,
        measure: (g) => (g.trials?.won('hunter') ? 1 : 0),
        trial: { kind: 'hunt', tier: 'legendary', regionMin: 250, rules: { minHp: 0.3 } },
        reward: { xpLevels: 4, coins: 3000, statPoints: 4, art: 'quest_world_cleaver' },
      },
      {
        id: 'hunter_6',
        title: 'Apex Predator',
        text: 'Slay an Abomination in Lv 400+ lands without falling below 25% health',
        minLevel: 600,
        target: 1,
        measure: (g) => (g.trials?.won('hunter') ? 1 : 0),
        trial: { kind: 'hunt', tier: 'abomination', regionMin: 400, rules: { minHp: 0.25 } },
        reward: { xpLevels: 6, coins: 8000, statPoints: 7, skillPoints: 8 },
      },
    ],
  },
  {
    id: 'hearths',
    name: 'Path of the Hearths',
    colour: '#66c978',
    summary: 'Explore the 12 regions, restore ancient Keeper hearths, and harness elemental storms.',
    teacher: 'teacher_hearths',
    minLevel: 100,
    scene: 'Keeper Elowen Mossmantle, the Hearth-Keeper, an ancient keeper with keeper robes standing beside a restored Keeper hearth with elemental flame on a meadow blossom island, nature spirits, soft glowing light, twelve regions backdrop, cinematic RPG concept art, atmospheric nature',
    steps: [
      {
        id: 'hearths_1',
        title: 'Chart the Wilds',
        text: 'Resolve six marked strikes from the Hearth-Keeper\'s initiate, taking no more than two hits',
        minLevel: 100,
        target: 1,
        measure: (g) => (g.trials?.won('hearths') ? 1 : 0),
        trial: { kind: 'spar', strikes: 6, foe: { id: 'hearth_initiate', name: 'Hearth Initiate', level: 'player' }, rules: { maxHits: 2 } },
        reward: { xpLevels: 1.5, coins: 60, statPoints: 1 },
      },
      {
        id: 'hearths_2',
        title: 'First Rekindling',
        text: 'Survive two waves of ash-walkers at a Keeper hearth without healing',
        minLevel: 150,
        target: 1,
        measure: (g) => (g.trials?.won('hearths') ? 1 : 0),
        trial: { kind: 'waves', waves: 2, rules: { noHeal: true } },
        reward: { xpLevels: 2, coins: 150, skillPoints: 2 },
      },
      {
        id: 'hearths_3',
        title: 'Flame Bearer',
        text: 'Slay a Rare creature in Lv 150+ lands without falling below 40% health',
        minLevel: 220,
        target: 1,
        measure: (g) => (g.trials?.won('hearths') ? 1 : 0),
        trial: { kind: 'hunt', tier: 'rare', regionMin: 150, rules: { minHp: 0.4 } },
        reward: { xpLevels: 3, coins: 400, statPoints: 2, art: 'quest_hearthfire_aura' },
      },
      {
        id: 'hearths_4',
        title: 'World Walker',
        text: 'Defeat the Hearth-Keeper\'s echo, harmable only for 1.2 seconds after evading its marked strike',
        minLevel: 300,
        target: 1,
        measure: (g) => (g.trials?.won('hearths') ? 1 : 0),
        trial: { kind: 'duel', foe: { id: 'hearth_echo', name: 'Keeper Echo', level: 450, bossTier: 'legendary', onlyAfterDodge: 1.2 }, rules: {} },
        reward: { xpLevels: 3.5, coins: 1200, statPoints: 3, skillPoints: 4 },
      },
      {
        id: 'hearths_5',
        title: 'Keeper of the Glade',
        text: 'Slay a Legendary creature in Lv 300+ lands without falling below 30% health',
        minLevel: 450,
        target: 1,
        measure: (g) => (g.trials?.won('hearths') ? 1 : 0),
        trial: { kind: 'hunt', tier: 'legendary', regionMin: 300, rules: { minHp: 0.3 } },
        reward: { xpLevels: 4, coins: 3000, statPoints: 3, art: 'quest_tempest_barrage' },
      },
      {
        id: 'hearths_6',
        title: 'Twelve Hearths Lit',
        text: 'Duel the Keeper Avatar without healing until it yields at 1 HP',
        minLevel: 800,
        target: 1,
        measure: (g) => (g.trials?.won('hearths') ? 1 : 0),
        trial: { kind: 'duel', foe: { id: 'hearth_avatar', name: 'Keeper Avatar', level: 800, bossTier: 'mythical', yieldsAt: 0.01 }, rules: { noHeal: true } },
        reward: { xpLevels: 6, coins: 10000, statPoints: 7, skillPoints: 8 },
      },
    ],
  },
  {
    id: 'arcanist',
    name: 'Path of the Arcanist',
    colour: '#a87dff',
    summary: 'Develop your skills, master spellcraft, and unlock devastating Arcane Relic Arts.',
    teacher: 'teacher_arcanist',
    minLevel: 96,
    scene: 'Archmage Ottilie Starweave, the Arcane Master, a former court evoker with archmage robes channeling starlight and floating runes on a blossom autumn island, magic staff, spellcraft effects, mystical arcane lighting, cinematic RPG concept art, atmospheric',
    steps: [
      {
        id: 'arcanist_1',
        title: 'First Spark',
        text: 'Resolve six marked strikes from the Arcane Master\'s apprentice, taking no more than three hits',
        minLevel: 96,
        target: 1,
        measure: (g) => (g.trials?.won('arcanist') ? 1 : 0),
        trial: { kind: 'spar', strikes: 6, foe: { id: 'arcane_apprentice', name: 'Arcane Apprentice', level: 'player' }, rules: { maxHits: 3 } },
        reward: { xpLevels: 1.5, coins: 60, skillPoints: 2 },
      },
      {
        id: 'arcanist_2',
        title: 'Channeler',
        text: 'Survive three waves of spell-touched constructs at the arcane yard without healing',
        minLevel: 120,
        target: 1,
        measure: (g) => (g.trials?.won('arcanist') ? 1 : 0),
        trial: { kind: 'waves', waves: 3, rules: { noHeal: true } },
        reward: { xpLevels: 2, coins: 160, statPoints: 1, skillPoints: 2 },
      },
      {
        id: 'arcanist_3',
        title: 'Awakened Power',
        text: 'Inscribe a Runed Vellum at the workbench since accepting the lesson',
        minLevel: 180,
        target: 1,
        measure: (g) => (g.trials?.won('arcanist') ? 1 : 0),
        trial: { kind: 'craft', item: 'rune_vellum', count: 1, rules: {} },
        reward: { xpLevels: 3, coins: 500, statPoints: 2, art: 'quest_arcane_overdrive' },
      },
      {
        id: 'arcanist_4',
        title: 'High Magus',
        text: 'Defeat the Arcane Master\'s echo, harmable only for 1.2 seconds after evading its marked strike',
        minLevel: 250,
        target: 1,
        measure: (g) => (g.trials?.won('arcanist') ? 1 : 0),
        trial: { kind: 'duel', foe: { id: 'arcane_echo', name: 'Arcane Echo', level: 500, bossTier: 'legendary', onlyAfterDodge: 1.2 }, rules: {} },
        reward: { xpLevels: 3.5, coins: 1500, statPoints: 3, skillPoints: 5 },
      },
      {
        id: 'arcanist_5',
        title: 'Starcaller',
        text: 'Slay a Legendary creature in Lv 250+ lands without falling below 30% health',
        minLevel: 400,
        target: 1,
        measure: (g) => (g.trials?.won('arcanist') ? 1 : 0),
        trial: { kind: 'hunt', tier: 'legendary', regionMin: 250, rules: { minHp: 0.3 } },
        reward: { xpLevels: 4.5, coins: 4000, statPoints: 4, art: 'quest_astral_nova' },
      },
      {
        id: 'arcanist_6',
        title: 'Transcendent Mind',
        text: 'Duel the Archmage Avatar without healing until it yields at 1 HP',
        minLevel: 700,
        target: 1,
        measure: (g) => (g.trials?.won('arcanist') ? 1 : 0),
        trial: { kind: 'duel', foe: { id: 'arcane_avatar', name: 'Archmage Avatar', level: 750, bossTier: 'mythical', yieldsAt: 0.01 }, rules: { noHeal: true } },
        reward: { xpLevels: 6, coins: 10000, statPoints: 6, skillPoints: 10 },
      },
    ],
  },
  {
    id: 'vanguard',
    name: 'Path of the Vanguard',
    colour: '#56b4e9',
    summary: 'Aid settlements, complete Elder chains, and climb the Adventurers\' Guild ranks.',
    teacher: 'teacher_vanguard',
    minLevel: 161,
    scene: 'Commander Rael Ironward, the Vanguard Captain, a retired Adventurers\' Guild officer with an officer coat and warband command banner on a rugged mountain canyon island, settlements and Elder chains in the distance, authoritative presence, cinematic RPG concept art, atmospheric highland',
    steps: [
      {
        id: 'vanguard_1',
        title: 'Helping Hand',
        text: 'Resolve six marked strikes from the Vanguard Captain\'s recruit, taking no more than three hits',
        minLevel: 161,
        target: 1,
        measure: (g) => (g.trials?.won('vanguard') ? 1 : 0),
        trial: { kind: 'spar', strikes: 6, foe: { id: 'vanguard_recruit', name: 'Vanguard Recruit', level: 'player' }, rules: { maxHits: 3 } },
        reward: { xpLevels: 1.5, coins: 50, statPoints: 1 },
      },
      {
        id: 'vanguard_2',
        title: 'Guild Initiate',
        text: 'Survive two waves of border raiders at the garrison yard without healing',
        minLevel: 180,
        target: 1,
        measure: (g) => (g.trials?.won('vanguard') ? 1 : 0),
        trial: { kind: 'waves', waves: 2, rules: { noHeal: true } },
        reward: { xpLevels: 2, coins: 150, skillPoints: 2 },
      },
      {
        id: 'vanguard_3',
        title: 'Seasoned Adventurer',
        text: 'Defeat the Vanguard Captain\'s duelist, harmable only for 1.2 seconds after evading its marked strike',
        minLevel: 220,
        target: 1,
        measure: (g) => (g.trials?.won('vanguard') ? 1 : 0),
        trial: { kind: 'duel', foe: { id: 'vanguard_duelist', name: 'Vanguard Duelist', level: 350, bossTier: 'legendary', onlyAfterDodge: 1.2 }, rules: {} },
        reward: { xpLevels: 3, coins: 450, statPoints: 2, skillPoints: 2 },
      },
      {
        id: 'vanguard_4',
        title: 'Vanguard Captain',
        text: 'Slay a Rare creature in Lv 160+ lands without falling below 40% health',
        minLevel: 300,
        target: 1,
        measure: (g) => (g.trials?.won('vanguard') ? 1 : 0),
        trial: { kind: 'hunt', tier: 'rare', regionMin: 160, rules: { minHp: 0.4 } },
        reward: { xpLevels: 3.5, coins: 1500, statPoints: 3, art: 'quest_vanguard_warcry' },
      },
      {
        id: 'vanguard_5',
        title: 'Paragon of the Realm',
        text: 'Defeat the Vanguard Captain, harmable only for 1.2 seconds after evading its marked strike',
        minLevel: 400,
        target: 1,
        measure: (g) => (g.trials?.won('vanguard') ? 1 : 0),
        trial: { kind: 'duel', foe: { id: 'vanguard_captain', name: 'Vanguard Captain', level: 500, bossTier: 'legendary', onlyAfterDodge: 1.2 }, rules: {} },
        reward: { xpLevels: 4.5, coins: 5000, statPoints: 5, skillPoints: 5 },
      },
      {
        id: 'vanguard_6',
        title: 'Exalted Champion',
        text: 'Duel the Commander Avatar without healing until it yields at 1 HP',
        minLevel: 600,
        target: 1,
        measure: (g) => (g.trials?.won('vanguard') ? 1 : 0),
        trial: { kind: 'duel', foe: { id: 'commander_avatar', name: 'Commander Avatar', level: 650, bossTier: 'mythical', yieldsAt: 0.01 }, rules: { noHeal: true } },
        reward: { xpLevels: 6, coins: 15000, statPoints: 7, skillPoints: 8 },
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
    teacher: 'teacher_sovereign',
    minLevel: 250,
    scene: 'Ex-Marshal Caelen Highwall, the Retired Marshal, a former realm marshal with a marshal uniform and Hero and King titles on a desert canyon fortress island, commanding a retinue, royal authority banners, cinematic RPG concept art, atmospheric fortress',
    steps: [
      {
        id: 'sovereign_1',
        title: 'Heeding the Call',
        text: 'Resolve six marked strikes from the Retired Marshal\'s recruit, taking no more than three hits',
        minLevel: 250,
        target: 1,
        measure: (g) => (g.trials?.won('sovereign') ? 1 : 0),
        trial: { kind: 'spar', strikes: 6, foe: { id: 'marshal_recruit', name: 'Marshal Recruit', level: 'player' }, rules: { maxHits: 3 } },
        reward: { xpLevels: 1.5, coins: 80, statPoints: 1, title: 'title_adventurer' },
      },
      {
        id: 'sovereign_2',
        title: 'Trial of the Hero',
        text: 'Survive two waves of border raiders at the marshal yard without healing',
        minLevel: 300,
        target: 1,
        measure: (g) => (g.trials?.won('sovereign') ? 1 : 0),
        trial: { kind: 'waves', waves: 2, rules: { noHeal: true } },
        reward: { xpLevels: 2.5, coins: 250, statPoints: 1, skillPoints: 2, title: 'title_hero' },
      },
      {
        id: 'sovereign_3',
        title: 'Banner of the Warband',
        text: 'Defeat the Retired Marshal\'s duelist, harmable only for 1.2 seconds after evading its marked strike',
        minLevel: 350,
        target: 1,
        measure: (g) => (g.trials?.won('sovereign') ? 1 : 0),
        trial: { kind: 'duel', foe: { id: 'marshal_duelist', name: 'Marshal Duelist', level: 450, bossTier: 'legendary', onlyAfterDodge: 1.2 }, rules: {} },
        reward: { xpLevels: 3, coins: 500, statPoints: 2, title: 'title_commander' },
      },
      {
        id: 'sovereign_4',
        title: 'Claim to the Crown',
        text: 'Slay a Rare creature in Lv 200+ lands without falling below 40% health',
        minLevel: 400,
        target: 1,
        measure: (g) => (g.trials?.won('sovereign') ? 1 : 0),
        trial: { kind: 'hunt', tier: 'rare', regionMin: 200, rules: { minHp: 0.4 } },
        reward: { xpLevels: 3.5, coins: 1000, statPoints: 3, skillPoints: 3, title: 'title_king' },
      },
      {
        id: 'sovereign_5',
        title: 'Decree of the King',
        text: 'Defeat the Retired Marshal, harmable only for 1.2 seconds after evading its marked strike',
        minLevel: 500,
        target: 1,
        measure: (g) => (g.trials?.won('sovereign') ? 1 : 0),
        trial: { kind: 'duel', foe: { id: 'marshal_captain', name: 'Marshal Captain', level: 550, bossTier: 'legendary', onlyAfterDodge: 1.2 }, rules: {} },
        reward: { xpLevels: 4, coins: 2500, statPoints: 3, title: 'title_protector' },
      },
      {
        id: 'sovereign_6',
        title: 'Unite the Realm',
        text: 'Duel the Realm Avatar without healing until it yields at 1 HP',
        minLevel: 700,
        target: 1,
        measure: (g) => (g.trials?.won('sovereign') ? 1 : 0),
        trial: { kind: 'duel', foe: { id: 'realm_avatar', name: 'Realm Avatar', level: 720, bossTier: 'mythical', yieldsAt: 0.01 }, rules: { noHeal: true } },
        reward: { xpLevels: 6, coins: 10000, statPoints: 7, skillPoints: 8, title: 'title_world_saver' },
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
    teacher: 'teacher_artisan',
    minLevel: 36,
    scene: 'Matriarch Sable Threadweaver, the Loom-Mistress, a master weaver and runescribe with silk robes weaving sunweave cloth and runic embroidery on a blossom meadow island, elemental essences floating, delicate magical threads, cinematic RPG concept art, atmospheric atelier',
    steps: [
      {
        id: 'artisan_1',
        title: 'First Stitch',
        text: 'Resolve six marked strikes from the Loom-Mistress\'s apprentice, taking no more than three hits',
        minLevel: 36,
        target: 1,
        measure: (g) => (g.trials?.won('artisan') ? 1 : 0),
        trial: { kind: 'spar', strikes: 6, foe: { id: 'loom_apprentice', name: 'Loom Apprentice', level: 'player' }, rules: { maxHits: 3 } },
        reward: { xpLevels: 1.5, coins: 60, statPoints: 1, items: [['silk_thread', 3], ['rune_vellum', 1]] },
      },
      {
        id: 'artisan_2',
        title: 'Elemental Threads',
        text: 'Survive two waves of thread-spirits at the loom yard without healing',
        minLevel: 55,
        target: 1,
        measure: (g) => (g.trials?.won('artisan') ? 1 : 0),
        trial: { kind: 'waves', waves: 2, rules: { noHeal: true } },
        reward: { xpLevels: 2, coins: 160, skillPoints: 2, items: [['sunweave_cloth', 2]] },
      },
      {
        id: 'artisan_3',
        title: 'Rune & Needle',
        text: 'Weave a Sunweave Bolt at the workbench since accepting the lesson',
        minLevel: 80,
        target: 1,
        measure: (g) => (g.trials?.won('artisan') ? 1 : 0),
        trial: { kind: 'craft', item: 'sunweave_cloth', count: 1, rules: {} },
        reward: { xpLevels: 2.5, coins: 350, statPoints: 1, items: [['rune_vellum', 2], ['tide_pearl', 1], ['ember_heart', 1]] },
      },
      {
        id: 'artisan_4',
        title: 'Master Weaver',
        text: 'Defeat the Loom-Mistress\'s echo, harmable only for 1.2 seconds after evading its marked strike',
        minLevel: 150,
        target: 1,
        measure: (g) => (g.trials?.won('artisan') ? 1 : 0),
        trial: { kind: 'duel', foe: { id: 'loom_echo', name: 'Weave Echo', level: 400, bossTier: 'legendary', onlyAfterDodge: 1.2 }, rules: {} },
        reward: { xpLevels: 3.5, coins: 1000, statPoints: 2, skillPoints: 3, items: [['astral_thread', 2], ['gale_feather', 2]] },
      },
      {
        id: 'artisan_5',
        title: 'Relic Enchanter',
        text: 'Inscribe two Runed Vellum scrolls at the workbench since accepting the lesson',
        minLevel: 300,
        target: 1,
        measure: (g) => (g.trials?.won('artisan') ? 1 : 0),
        trial: { kind: 'craft', item: 'rune_vellum', count: 2, rules: {} },
        reward: { xpLevels: 4.5, coins: 3000, statPoints: 3, skillPoints: 4, items: [['astral_thread', 3], ['rune_vellum', 3]] },
      },
      {
        id: 'artisan_6',
        title: 'Sovereign Regalia',
        text: 'Weave the Sunkeeper Vestments at the workbench since accepting the lesson',
        minLevel: 650,
        target: 1,
        measure: (g) => (g.trials?.won('artisan') ? 1 : 0),
        trial: { kind: 'craft', item: 'sunkeeper_vestments', count: 1, rules: {} },
        reward: { xpLevels: 6, coins: 10000, statPoints: 6, skillPoints: 8, items: [['mythic_relic', 1], ['astral_thread', 4]] },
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
   * - Claimable both at Arch-Confessor Vaelen's Gothic Sanctuary Shrine and in Chronicle → Paths.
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
        reward: { xpLevels: 2, coins: 300, statPoints: 1, items: [['absolution_sabatons', 1]] },
      },
      {
        id: 'pardon_2',
        title: 'Voices of the Sanctuary',
        text: 'Speak with 4 citizens, merchants, or wardens inside the City of Velaris to learn the Charter of Absolution',
        target: 4,
        measure: (g, c) => c['velaris:voices'] ?? 0,
        reward: { xpLevels: 2.5, coins: 600, statPoints: 1, skillPoints: 2, items: [['absolution_vambraces', 1]] },
      },
      {
        id: 'pardon_3',
        title: 'Trial of the Hunted',
        text: 'Defeat 3 Bounty Hunters or Mercenaries, or seal an Exile Ransom at Velaris',
        target: 1,
        measure: (g, c) => ((g.mercenaries?.kills ?? 0) >= 3 || (c['velaris:ransom'] ?? 0) > 0 ? 1 : 0),
        reward: { xpLevels: 3, coins: 1500, statPoints: 2, skillPoints: 2, items: [['absolution_greaves', 1]] },
      },
      {
        id: 'pardon_4',
        title: 'Bane of the Realm\'s Terrors',
        text: 'Defeat 2 Legendary-tier or stronger creatures across Emberglade',
        target: 2,
        measure: (g, c) => c['slay:legendary'] ?? 0,
        reward: { xpLevels: 4, coins: 3500, statPoints: 3, skillPoints: 3, items: [['absolution_pauldrons', 1]] },
      },
      {
        id: 'pardon_5',
        title: 'Seal of the Twelve',
        text: 'Claim 2 Seals from the Twelve Mythical Guardians or slay an Abomination',
        target: 2,
        measure: (g, c) => Math.max(g.twelve?.taken?.length ?? 0, (c['slay:abomination'] ?? 0) * 2),
        reward: { xpLevels: 5, coins: 7500, statPoints: 3, skillPoints: 4, items: [['absolution_cuirass', 1]] },
      },
      {
        id: 'pardon_6',
        title: 'The Kindled Decree',
        text: 'Stand inside the Great Exile Pardon City of Velaris to claim the Sovereign\'s Absolution Crown-Helm',
        target: 1,
        measure: (g, c) => (g.law?.inVelarisSanctuary || (c['talk:exile_questgiver'] ?? 0) > 0 || (c['talk:exile_broker'] ?? 0) > 0 ? 1 : 0),
        reward: { xpLevels: 6, coins: 15000, statPoints: 5, skillPoints: 6, items: [['absolution_helm', 1]] },
      },
    ],
  },
  /**
   * Invocation Questline: Path of the Kindled Will.
   *
   * How: Six escalating trials of battle, Will mastery, and sovereign feats that unlock each of the
   * six Will & anime Invocation arts (`observation_haki`, `armament_haki`, `conquerors_haki`,
   * `flash_step`, `dimensional_cleave`, `divine_departure`).
   * Why: Makes Will and sovereign anime Invocations earned through an authentic warrior's questline
   * instead of un-gated point spending, while separating elemental & space area arts into Elemental & Space.
   * Benefits:
   * - Claiming each step immediately unlocks that Invocation at Rank 1 and slots it onto the skill bar.
   */
  {
    id: 'invocations',
    name: 'Path of the Kindled Will',
    colour: '#ff4d6d',
    summary: 'Learn the Wills and sovereign Invocation arts through Master Kaien’s escalating trials.',
    teacher: 'teacher_unbound',
    minLevel: 100,
    scene: 'Master Kaien Arashi, the Kindled Blade, a retired sword hero with wanderer robes standing in a cliff-top dojo sparring ring on an autumn pine island, wooden training posts and dummies, mystical Will aura, cinematic RPG concept art, atmospheric dojo',
    steps: [
      {
        id: 'invocations_1',
        title: 'Blindfold Spar',
        text: 'Resolve 30 marked strikes from Kaien’s student while taking no more than 5 hits',
        minLevel: 100,
        target: 1,
        measure: (g) => (g.trials?.won('invocations') ? 1 : 0),
        trial: { kind: 'spar', strikes: 30, foe: { id: 'kaien_student', name: 'Kaien’s Student', level: 'player' }, rules: { maxHits: 5 } },
        reward: { xpLevels: 3, coins: 240, statPoints: 2, invocation: 'observation_haki', hakiRank: 1 },
      },
      {
        id: 'invocations_2',
        title: 'Iron Body',
        text: 'Hold the training yard through four escalating waves without restoring health',
        minLevel: 160,
        target: 1,
        measure: (g) => (g.trials?.won('invocations') ? 1 : 0),
        trial: { kind: 'waves', waves: 4, levelBonus: 10, rules: { noHeal: true } },
        reward: { xpLevels: 4, coins: 600, statPoints: 3, skillPoints: 4, invocation: 'armament_haki', hakiRank: 2 },
      },
      {
        id: 'invocations_3',
        title: 'King\'s Disposition',
        text: 'Slay a Legendary creature in Lv 250+ lands without falling below 30% health',
        minLevel: 250,
        target: 1,
        measure: (g) => (g.trials?.won('invocations') ? 1 : 0),
        trial: { kind: 'hunt', tier: 'legendary', regionMin: 250, rules: { minHp: 0.3 } },
        reward: { xpLevels: 5, coins: 1400, statPoints: 4, skillPoints: 6, invocation: 'conquerors_haki', hakiRank: 3 },
      },
      {
        id: 'invocations_4',
        title: 'Ember Step: Beyond Sight',
        text: 'Defeat Kaien’s echo; it can be harmed only for 1.5 seconds after evading its marked strike',
        minLevel: 400,
        target: 1,
        measure: (g) => (g.trials?.won('invocations') ? 1 : 0),
        trial: { kind: 'duel', foe: { id: 'kaien_echo', name: 'Echo of Kaien', level: 450, bossTier: 'legendary', onlyAfterDodge: 1.5 }, rules: {} },
        reward: { xpLevels: 6, coins: 3000, statPoints: 5, skillPoints: 6, invocation: 'flash_step', hakiRank: 4 },
      },
      {
        id: 'invocations_5',
        title: 'Blade That Parts Space',
        text: 'Defeat two Lv 650 Guardian echoes summoned by Kaien',
        minLevel: 600,
        target: 1,
        measure: (g) => (g.trials?.won('invocations') ? 1 : 0),
        trial: { kind: 'duel', foe: { id: 'guardian_echo', name: 'Guardian Echo', level: 650, bossTier: 'legendary', count: 2 }, rules: {} },
        reward: { xpLevels: 8, coins: 7000, statPoints: 7, skillPoints: 8, invocation: 'dimensional_cleave', hakiRank: 5 },
      },
      {
        id: 'invocations_6',
        title: 'Sovereign\'s Departure',
        text: 'Duel Master Kaien without healing until he yields at 1 HP',
        minLevel: 800,
        target: 1,
        measure: (g) => (g.trials?.won('invocations') ? 1 : 0),
        trial: { kind: 'duel', foe: { id: 'kaien', name: 'Master Kaien', level: 900, bossTier: 'mythical', yieldsAt: 0.01, hakiGates: [0.6666666667, 0.3333333333] }, rules: { noHeal: true } },
        reward: { xpLevels: 11, coins: 16000, statPoints: 11, skillPoints: 12, invocation: 'divine_departure', hakiRank: 6 },
      },
      {
        id: 'invocations_7',
        title: 'Overlord’s Tempest',
        text: 'Break five relentless waves in the yard without restoring health',
        minLevel: 850,
        target: 1,
        measure: (g) => (g.trials?.won('invocations') ? 1 : 0),
        trial: { kind: 'waves', waves: 5, levelBonus: 40, rules: { noHeal: true } },
        reward: { xpLevels: 10, coins: 22000, statPoints: 12, skillPoints: 12, hakiRank: 7 },
      },
      {
        id: 'invocations_8',
        title: 'Eclipse of Fear',
        text: 'Defeat an Absolute creature in Lv 800+ lands without falling below 40% health',
        minLevel: 900,
        target: 1,
        measure: (g) => (g.trials?.won('invocations') ? 1 : 0),
        trial: { kind: 'hunt', tier: 'absolute', regionMin: 800, rules: { minHp: 0.4 } },
        reward: { xpLevels: 12, coins: 30000, statPoints: 14, skillPoints: 14, hakiRank: 8 },
      },
      {
        id: 'invocations_9',
        title: 'Abyss Without Shore',
        text: 'Defeat three Lv 975 abyssal echoes; each opens only after its marked strike is evaded',
        minLevel: 950,
        target: 1,
        measure: (g) => (g.trials?.won('invocations') ? 1 : 0),
        trial: { kind: 'duel', foe: { id: 'abyssal_echo', name: 'Abyssal Echo', level: 975, bossTier: 'mythical', count: 3, onlyAfterDodge: 1.25 }, rules: {} },
        reward: { xpLevels: 14, coins: 42000, statPoints: 17, skillPoints: 16, hakiRank: 9 },
      },
      {
        id: 'invocations_10',
        title: 'Crown of the Kindled',
        text: 'Survive Master Kaien’s final form without healing and force his yield after a perfect evade',
        minLevel: 1000,
        target: 1,
        measure: (g) => (g.trials?.won('invocations') ? 1 : 0),
        trial: { kind: 'duel', foe: { id: 'kaien_apex', name: 'Master Kaien, Kindled', level: 1000, bossTier: 'absolute', onlyAfterDodge: 1, yieldsAt: 0.005, hakiGates: [0.75, 0.5, 0.25] }, rules: { noHeal: true } },
        reward: { xpLevels: 16, coins: 60000, statPoints: 20, skillPoints: 20, hakiRank: 10 },
      },
    ],
  },
  // The three EX suits beside Transcendent, each earned by doing what it was built for. The guild master
  // offers them to a candidate for EX (rank SSS and up); a suit can still be crafted once rank EX is reached.
  {
    id: 'aegis',
    name: 'Path of the Aegis',
    colour: '#2f6fd8',
    suit: 'aegis',
    unlock: (g) => (g.guild?.index ?? 0) >= rankIndex('SSS'),
    lockedText: 'Reach Guild rank SSS: the guild master keeps this suit for a candidate for EX.',
    summary: 'Aegis Prime was built to stand in front of everyone else. The Guild gives it, a piece at a time, to the one who keeps standing there.',
    steps: [
      {
        id: 'aegis_1',
        title: 'The Line Asked For',
        text: 'Turn back a great creature that has broken loose to march on a castle or village',
        target: 1,
        measure: (g) => g.disasters?.stopped ?? 0,
        reward: { xpLevels: 2, coins: 2000, statPoints: 2, skillPoints: 2, items: [['aegis_sabatons', 1]] },
      },
      {
        id: 'aegis_2',
        title: 'Hearths Kept',
        text: 'Restore six keeper hearths, so the dusk has less ground to take',
        target: 6,
        measure: (g) => g.encounters?.restored?.size ?? 0,
        reward: { xpLevels: 2.5, coins: 4000, statPoints: 2, skillPoints: 2, items: [['aegis_vambraces', 1]] },
      },
      {
        id: 'aegis_3',
        title: 'Walls Taken Back',
        text: 'Liberate six fortresses from the Free Companies and the Unbound',
        target: 6,
        measure: (g) => g.worldStory?.liberated?.size ?? 0,
        reward: { xpLevels: 3, coins: 6000, statPoints: 3, skillPoints: 3, items: [['aegis_greaves', 1]] },
      },
      {
        id: 'aegis_4',
        title: 'The Garrison\'s Debt',
        text: 'Bring down the Behemoth, which crushed a castle garrison',
        target: 1,
        measure: (g) => slainOf(g, 'behemoth'),
        reward: { xpLevels: 4, coins: 9000, statPoints: 3, skillPoints: 3, items: [['aegis_pauldrons', 1]] },
      },
      {
        id: 'aegis_5',
        title: 'Every Gate Held',
        text: 'Turn back three great creatures on the march',
        target: 3,
        measure: (g) => g.disasters?.stopped ?? 0,
        reward: { xpLevels: 5, coins: 12000, statPoints: 4, skillPoints: 4, items: [['aegis_cuirass', 1]] },
      },
      {
        id: 'aegis_6',
        title: 'First in the Line',
        text: 'Reach rank EX at the Adventurers\' Guild',
        target: 1,
        measure: (g) => ((g.guild?.index ?? 0) >= rankIndex('EX') ? 1 : 0),
        reward: { xpLevels: 6, coins: 18000, statPoints: 5, skillPoints: 6, items: [['aegis_helm', 1]] },
      },
    ],
  },
  {
    id: 'eclipse',
    name: 'Path of the Eclipse',
    colour: '#c8203c',
    suit: 'eclipse',
    unlock: (g) => (g.guild?.index ?? 0) >= rankIndex('SSS'),
    lockedText: 'Reach Guild rank SSS: the guild master keeps this suit for a candidate for EX.',
    summary: 'Eclipse Reaver was made for nothing but the kill. The Guild gives it to whoever hunts down what the rest of us run from.',
    steps: [
      {
        id: 'eclipse_1',
        title: 'Blood on the Blade',
        text: 'Slay three Legendary creatures, or stronger',
        target: 3,
        measure: (g, c) => c['slay:legendary'] ?? 0,
        reward: { xpLevels: 2, coins: 2000, statPoints: 2, skillPoints: 2, items: [['eclipse_sabatons', 1]] },
      },
      {
        id: 'eclipse_2',
        title: 'The Choir\'s Sellswords',
        text: 'Defeat ten mercenaries; the Unbound pay many of them',
        target: 10,
        measure: (g) => g.mercenaries?.kills ?? 0,
        reward: { xpLevels: 2.5, coins: 4000, statPoints: 2, skillPoints: 2, items: [['eclipse_vambraces', 1]] },
      },
      {
        id: 'eclipse_3',
        title: 'Storm the Strongholds',
        text: 'Liberate twelve fortresses',
        target: 12,
        measure: (g) => g.worldStory?.liberated?.size ?? 0,
        reward: { xpLevels: 3, coins: 6000, statPoints: 3, skillPoints: 3, items: [['eclipse_greaves', 1]] },
      },
      {
        id: 'eclipse_4',
        title: 'The Lord of the Ash',
        text: 'Slay the Ashen archon, which burned the Ashlands grey',
        target: 1,
        measure: (g) => slainOf(g, 'archon'),
        reward: { xpLevels: 4, coins: 9000, statPoints: 3, skillPoints: 3, items: [['eclipse_pauldrons', 1]] },
      },
      {
        id: 'eclipse_5',
        title: 'The Wyrm in the Vents',
        text: 'Slay the Cinder wyrm in the vents of the burning mountain',
        target: 1,
        measure: (g) => slainOf(g, 'cinderwyrm'),
        reward: { xpLevels: 5, coins: 12000, statPoints: 4, skillPoints: 4, items: [['eclipse_cuirass', 1]] },
      },
      {
        id: 'eclipse_6',
        title: 'Nothing Left Standing',
        text: 'Slay five Abominations',
        target: 5,
        measure: (g, c) => c['slay:abomination'] ?? 0,
        reward: { xpLevels: 6, coins: 18000, statPoints: 5, skillPoints: 6, items: [['eclipse_helm', 1]] },
      },
    ],
  },
  {
    id: 'tempest',
    name: 'Path of the Tempest',
    colour: '#22c08a',
    suit: 'tempest',
    unlock: (g) => (g.guild?.index ?? 0) >= rankIndex('SSS'),
    lockedText: 'Reach Guild rank SSS: the guild master keeps this suit for a candidate for EX.',
    summary: 'Nothing in the sky keeps up with Tempest Zero. The Guild gives it to whoever has been everywhere and got there first.',
    steps: [
      {
        id: 'tempest_1',
        title: 'Wind at Your Back',
        text: 'Walk six of the twelve countries',
        target: 6,
        measure: countriesWalked,
        reward: { xpLevels: 2, coins: 2000, statPoints: 2, skillPoints: 2, items: [['tempest_sabatons', 1]] },
      },
      {
        id: 'tempest_2',
        title: 'Catch the Stormcrow',
        text: 'Bring down a Stormcrow, the wanderer that belongs to no country',
        target: 1,
        measure: (g) => slainOf(g, 'stormcrow'),
        reward: { xpLevels: 2.5, coins: 4000, statPoints: 2, skillPoints: 2, items: [['tempest_vambraces', 1]] },
      },
      {
        id: 'tempest_3',
        title: 'Every Country',
        text: 'Walk all twelve countries, the Open Ocean among them',
        target: 12,
        measure: countriesWalked,
        reward: { xpLevels: 3, coins: 6000, statPoints: 3, skillPoints: 3, items: [['tempest_greaves', 1]] },
      },
      {
        id: 'tempest_4',
        title: 'The Tallest Thing on the Peaks',
        text: 'Slay the Storm giant',
        target: 1,
        measure: (g) => slainOf(g, 'stormgiant'),
        reward: { xpLevels: 4, coins: 9000, statPoints: 3, skillPoints: 3, items: [['tempest_pauldrons', 1]] },
      },
      {
        id: 'tempest_5',
        title: 'Seals Far Apart',
        text: 'Take eight seals from the Twelve',
        target: 8,
        measure: (g) => g.twelve?.taken?.length ?? 0,
        reward: { xpLevels: 5, coins: 12000, statPoints: 4, skillPoints: 4, items: [['tempest_cuirass', 1]] },
      },
      {
        id: 'tempest_6',
        title: 'Faster than the Dusk',
        text: 'Take all twelve seals',
        target: 12,
        measure: (g) => g.twelve?.taken?.length ?? 0,
        reward: { xpLevels: 6, coins: 18000, statPoints: 5, skillPoints: 6, items: [['tempest_helm', 1]] },
      },
    ],
  },
  // Oswin Lastlight's path (docs/world-lore.md): once he has yielded, he rekindles a suit of Ember Vigil
  // from the cold plate of the fallen wardens, a piece for every step, and the helm when the Titan is bound.
  {
    id: 'vigil',
    name: 'Path of the Last Vigil',
    colour: '#ff7a1f',
    suit: 'vigil',
    unlock: (g) => !!g.finale?.wardenBeaten,
    lockedText: 'Beat Oswin Lastlight, the Last Warden, at the head of the caldera stair.',
    summary: 'Oswin Lastlight has kept the caldera stair alone since the other wardens fell. Beat him, and he will rekindle their old plate for you: Ember Vigil, a piece for every step of the vigil.',
    steps: [
      {
        id: 'vigil_1',
        title: 'The Warden Yields',
        text: 'Beat Oswin Lastlight at the head of the caldera stair',
        target: 1,
        measure: (g) => (g.finale?.wardenBeaten ? 1 : 0),
        reward: { xpLevels: 3, coins: 5000, statPoints: 3, skillPoints: 3, items: [['vigil_sabatons', 1]] },
      },
      {
        id: 'vigil_2',
        title: 'Seals in Keeping',
        text: 'Hold all twelve seals, as the wardens once kept them',
        target: 12,
        measure: (g) => g.twelve?.taken?.length ?? 0,
        reward: { xpLevels: 3, coins: 8000, statPoints: 3, skillPoints: 3, items: [['vigil_vambraces', 1]] },
      },
      {
        id: 'vigil_3',
        title: 'Hearths Relit',
        text: 'Restore every keeper hearth',
        target: 12,
        measure: (g) => g.encounters?.restored?.size ?? 0,
        reward: { xpLevels: 4, coins: 12000, statPoints: 4, skillPoints: 4, items: [['vigil_greaves', 1]] },
      },
      {
        id: 'vigil_4',
        title: 'The Wardens\' Old Foes',
        text: 'Slay three Abominations',
        target: 3,
        measure: (g, c) => c['slay:abomination'] ?? 0,
        reward: { xpLevels: 4, coins: 16000, statPoints: 4, skillPoints: 4, items: [['vigil_pauldrons', 1]] },
      },
      {
        id: 'vigil_5',
        title: 'As Strong as What Sleeps',
        text: 'Reach level 1000, the Titan\'s own',
        target: 1,
        measure: (g) => ((g.progress?.level ?? 1) >= MAX_LEVEL ? 1 : 0),
        reward: { coins: 20000, statPoints: 5, skillPoints: 5, items: [['vigil_cuirass', 1]] },
      },
      {
        id: 'vigil_6',
        title: 'The Vigil Ends',
        text: 'Bind the Titan to its throne again with the twelve seals',
        target: 1,
        measure: (g) => (g.finale?.bound ? 1 : 0),
        reward: { coins: 30000, statPoints: 6, skillPoints: 6, items: [['vigil_helm', 1]] },
      },
    ],
  },
]);

export const QUESTLINE_BY_ID = Object.freeze(Object.fromEntries(QUESTLINES.map((q) => [q.id, q])));

/**
 * Formats a concise human-readable reward summary for a questline step.
 *
 * How: Collects XP, coin, stat point, skill point, and Relic Art unlock strings into a dot-separated line.
 * Why: Shared by the Chronicle Paths tab, toast notifications, and unit tests.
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
  if (reward.hakiRank) parts.push(`Will Stage ${reward.hakiRank}/10`);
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
    let hakiMastery = 0;
    // Ensure any already-completed steps' arts & invocations are present
    for (const q of QUESTLINES) {
      for (let i = 0; i < this.stage[q.id]; i++) {
        const art = q.steps[i]?.reward?.art;
        if (art && NODE[art]) this.arts.add(art);
        const inv = q.steps[i]?.reward?.invocation;
        if (inv && NODE[inv]) this.invocations.add(inv);
        const hakiRank = q.steps[i]?.reward?.hakiRank;
        if (Number.isFinite(hakiRank)) hakiMastery = Math.max(hakiMastery, hakiRank);
      }
    }
    this.pinned = QUESTLINE_BY_ID[s.pinned] ? s.pinned : QUESTLINES[0].id;
    this.game.progress?.setQuestArts(this.arts);
    this.game.progress?.setUnlockedInvocations(this.invocations);
    if (hakiMastery > 0) {
      this.invocations.add('conquerors_haki');
      this.game.progress?.setUnlockedInvocations(this.invocations);
      this.game.progress?.setHakiMastery(hakiMastery);
    }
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
   * @returns {boolean} True when unlocked and visible on HUD/Chronicle.
   */
  isUnlocked(id) {
    const q = QUESTLINE_BY_ID[id];
    if (!q) return false;
    if (q.teacher) {
      if ((this.stage[id] ?? 0) > 0) return true;
      return this.hasMinLevel(id) && (this.counts[`teacher:${id}:met`] ?? 0) > 0;
    }
    if (q.unlock) return (this.stage[id] ?? 0) > 0 || !!q.unlock(this.game);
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
    if (key.startsWith('teacher:') && key.endsWith(':met')) {
      const pathId = key.slice('teacher:'.length, -':met'.length);
      const wasUnlocked = this.isUnlocked(pathId);
      if (QUESTLINE_BY_ID[pathId]?.teacher) {
        this.counts[key] = (this.counts[key] ?? 0) + n;
        if (!wasUnlocked && this.isUnlocked(pathId)) {
          this.game.toast(`${QUESTLINE_BY_ID[pathId].name} acquired — your teacher’s trials are now tracked.`);
          this.game.emit('questlines', { state: 'unlocked', id: pathId });
        }
      }
    }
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
    return QUESTLINES.filter((q) => !q.teacher && this.ready(q.id)).length;
  }

  /**
   * Evaluates all five questlines and notifies the player once whenever a milestone becomes ready to claim.
   *
   * How: Checks each path's active step against its progress target. Newly ready milestones are recorded
   * in `this.notified` and announced with a toast pointing to Chronicle → Paths (`J`) so rewards never
   * interrupt combat or unexpectedly alter inventory/coins until claimed by the player.
   * Why: Explicit claiming gives players full control over when to receive XP bursts, stat/skill points,
   * coins, and Relic Arts, and avoids unintended side-effects during automated or in-combat actions.
   * Benefits:
   * - Clean RPG claim loop in Chronicle → Paths (`claim(id)` / `claimAll()`).
   * - Zero surprise coin/level mutations mid-action.
   *
   * @returns {number} Number of newly ready milestones announced during this check.
   */
  check() {
    let newlyReady = 0;
    for (const q of QUESTLINES) {
      if (q.unlock && !this.notified.has('open:' + q.id) && this.isUnlocked(q.id)) {
        this.notified.add('open:' + q.id);
        this.game.toast(`${q.name} begun: track it in Chronicle (J → Paths)`);
        this.game.emit('questlines', { state: 'unlocked', id: q.id });
      }
      const step = this.currentStep(q.id);
      if (!step) continue;
      if (this.ready(q.id) && !this.notified.has(step.id)) {
        this.notified.add(step.id);
        newlyReady++;
        const teacher = q.teacher ? teacherById(q.teacher) : null;
        this.game.toast(q.teacher
          ? `${q.name}: ${step.title} complete! Return to ${teacher?.name ?? 'your teacher'} to learn.`
          : `${q.name}: ${step.title} ready! Claim in Chronicle (J → Paths)`);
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
    if (!path || path.teacher || !step || !this.ready(id)) return false;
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
   * Pays one won teacher trial through its matching teacher NPC.
   *
   * How: Validates path ownership, teacher identity, current-step readiness, and saved trial win
   * before calling the common atomic reward payout and clearing only that trial state.
   * Why: `completeStep` is an internal payout primitive and must never trust a stale dialog action.
   * Benefits:
   * - Chronicle and repeated clicks cannot duplicate teacher rewards.
   * - Every future teacher path uses the same guarded transition.
   *
   * @param {string} pathId - Teacher questline identifier.
   * @param {string} teacherId - Interacted teacher identifier.
   * @returns {boolean} Whether a lesson was learned and paid.
   */
  learnFromTeacher(pathId, teacherId) {
    const path = QUESTLINE_BY_ID[pathId], teacher = teacherById(teacherId), step = this.currentStep(pathId);
    if (!path?.teacher || path.teacher !== teacher?.id || teacher.pathId !== pathId || !step) return false;
    if (!this.game?.trials?.won(pathId) || !this.ready(pathId)) return false;
    this.completeStep(path, step);
    this.game.trials.clear(pathId);
    this.notified.delete(step.id);
    this.game.emit('questlines', { state: 'learned', id: pathId, step: step.id, teacherId });
    return true;
  }

  /**
   * Resolves the teacher definition for one path.
   *
   * How: Delegates to the immutable teacher table.
   * Why: Trial rules and UI should not import questline internals or duplicate IDs.
   * Benefits:
   * - Generic teacher copy remains centralized.
   *
   * @param {string} pathId - Teacher questline identifier.
   * @returns {Object|null} Teacher definition or `null`.
   */
  teacherForPath(pathId) {
    return teacherDefinitionForPath(pathId);
  }

  /**
   * Returns the Gemini image-prompt scene visual for one questline path, or `null`.
   *
   * How: Looks up the path's `scene` field from `QUESTLINES` so the HUD and Chronicle can
   * render a per-path illustration without duplicating prompts.
   * Why: Each teacher path has a distinct illustrated scene generated from its prompt.
   * Benefits: Centralizes scene prompts so the UI stays a pure reader.
   *
   * @param {string} pathId - Questline id.
   * @returns {string|null} Gemini image prompt or `null`.
   */
  sceneFor(pathId) {
    const q = QUESTLINE_BY_ID[pathId];
    return q ? (q.scene ?? null) : null;
  }

  /**
   * Returns the path's accent colour for HUD visual cards, or `null`.
   *
   * @param {string} pathId - Questline id.
   * @returns {string|null} Hex colour or `null`.
   */
  colourFor(pathId) {
    const q = QUESTLINE_BY_ID[pathId];
    return q ? (q.colour ?? null) : null;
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
    if (r.hakiRank) {
      this.invocations.add('conquerors_haki');
      g.progress.setUnlockedInvocations(this.invocations);
      g.progress.setHakiMastery(r.hakiRank);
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
   * How: Restricts candidates strictly to unlocked non-clue-gated paths (`pool`), verifying
   * `this.isUnlocked(pinned.id)` before ever returning `pinned`. Returns `null` when no path is
   * unlocked yet so early-game players never see locked teacher paths like Path of the Forge.
   * Why: Previously a fallback returned `pinned` (`'forge'`) without checking `isUnlocked`, causing
   * `PATH OF THE FORGE · 1/6` to appear on the HUD at Level 1 before meeting Mistress Orelda at Lv 20.
   * Benefits:
   * - Early HUD stays clean and focused on Hesper's Prologue and guided survival goals.
   * - Teacher paths appear only once both their level requirement and teacher encounter are earned.
   *
   * @returns {{ who: string, what: string, state: string, id: string }|null} HUD row data.
   */
  hudLine() {
    const pool = QUESTLINES.filter((q) => !q.clueGated && this.isUnlocked(q.id));
    if (!pool.length) return null;
    const pinned = QUESTLINE_BY_ID[this.pinned];
    const pinnedUnlocked = pinned && !pinned.clueGated && this.isUnlocked(pinned.id) ? pinned : null;
    const activeTeacher = pool.find((path) => path.teacher && this.game.trials?.active(path.id));
    const q = activeTeacher
      ?? (pinnedUnlocked && this.ready(pinnedUnlocked.id) ? pinnedUnlocked : pool.find((p) => this.ready(p.id)))
      ?? (pinnedUnlocked && this.currentStep(pinnedUnlocked.id) ? pinnedUnlocked : null)
      ?? pool.find((p) => this.currentStep(p.id));
    if (!q) return null;
    const step = this.currentStep(q.id);
    if (!step) return null;
    const [done, target] = this.progressOf(q.id);
    const idx = this.stage[q.id] + 1;
    const isReady = done >= target;
    const teacher = q.teacher ? teacherById(q.teacher) : null;
    const trialLine = q.teacher ? this.game.trials?.hudLine(q.id) : '';
    return {
      id: `path:${q.id}`,
      who: `${q.name} · ${idx}/${q.steps.length}`,
      what: trialLine || step.text,
      state: isReady && q.teacher ? `Return to ${teacher?.name ?? 'your teacher'}` : isReady ? '★ Click to claim' : target > 1 ? `${done}/${target}` : 'in progress',
      ready: isReady,
      scene: q.scene ?? null,
      teacher: q.teacher ?? null,
    };
  }

  /**
   * Returns rich view data for all questlines for the Chronicle "Paths" tab and Velaris Quest dialog,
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
        scene: q.scene ?? null,
        minLevel: q.minLevel ?? null,
        lockedText: q.lockedText ?? null,
        suit: q.suit ?? null,
        clueGated: !!q.clueGated,
        unlocked,
        hidden: !unlocked,
        pinned: this.pinned === q.id,
        canClaim: q.teacher ? false : canClaim,
        teacher: q.teacher ?? null,
        returnToTeacher: !!q.teacher && canClaim,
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
