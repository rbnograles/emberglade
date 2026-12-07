/**
 * @fileoverview Generator script for the 500+ Title Effect System catalogue.
 *
 * ## How
 * Programmatically generates `src/game/progression/titles-data.js` containing over 500 unique titles
 * with deterministic stats, power ratings, rarities, lore, and unlock criteria.
 *
 * ## Why
 * Fulfills the user request for 500 distinct titles with how to obtain them from quests,
 * defeating creatures, and killing hordes of enemies.
 *
 * ## Benefits
 * - Produces consistent, high-quality titles that can be imported and searched quickly.
 * - Categorizes each title by source for character sheet filtering.
 *
 * @module scripts/assets/generate-titles
 */

import fs from 'fs';
import { fileURLToPath } from 'node:url';

const COMMON_CREATURES = [
  { id: 'frostprowler', name: 'Frostprowler', tier: 'rare', stat: 'agility', sec: 'vitality' },
  { id: 'kilncrab', name: 'Kilncrab', tier: 'rare', stat: 'fortitude', sec: 'strength' },
  { id: 'gloomling', name: 'Gloomling', tier: 'common', stat: 'strength', sec: 'agility' },
  { id: 'brute', name: 'Brute', tier: 'common', stat: 'vitality', sec: 'strength' },
  { id: 'snapper', name: 'Snapper', tier: 'common', stat: 'endurance', sec: 'agility' },
  { id: 'golem', name: 'Golem', tier: 'rare', stat: 'fortitude', sec: 'vitality' },
  { id: 'spitter', name: 'Spitter', tier: 'common', stat: 'precision', sec: 'agility' },
];

const MYTHIC_CREATURES = [
  { id: 'griffin', name: 'Griffin', stat: 'agility', sec: 'precision' },
  { id: 'manticore', name: 'Manticore', stat: 'strength', sec: 'precision' },
  { id: 'cockatrice', name: 'Cockatrice', stat: 'precision', sec: 'spirit' },
  { id: 'wendigo', name: 'Wendigo', stat: 'vitality', sec: 'agility' },
  { id: 'leshy', name: 'Leshy', stat: 'spirit', sec: 'vitality' },
  { id: 'barghest', name: 'Barghest', stat: 'strength', sec: 'agility' },
  { id: 'kitsune', name: 'Kitsune', stat: 'spirit', sec: 'precision' },
  { id: 'peryton', name: 'Peryton', stat: 'agility', sec: 'spirit' },
  { id: 'bloomwyrm', name: 'Bloomwyrm', stat: 'vitality', sec: 'spirit' },
  { id: 'troll', name: 'Troll', stat: 'fortitude', sec: 'strength' },
  { id: 'direbear', name: 'Direbear', stat: 'strength', sec: 'vitality' },
  { id: 'werewolf', name: 'Werewolf', stat: 'agility', sec: 'strength' },
  { id: 'sandworm', name: 'Sandworm', stat: 'fortitude', sec: 'endurance' },
  { id: 'sphinx', name: 'Sphinx', stat: 'spirit', sec: 'precision' },
  { id: 'dunescorpion', name: 'Dune Scorpion', stat: 'precision', sec: 'fortitude' },
  { id: 'cyclops', name: 'Cyclops', stat: 'strength', sec: 'vitality' },
  { id: 'roc', name: 'Roc', stat: 'agility', sec: 'endurance' },
  { id: 'wyvern', name: 'Wyvern', stat: 'precision', sec: 'strength' },
  { id: 'yeti', name: 'Yeti', stat: 'fortitude', sec: 'vitality' },
  { id: 'jotun', name: 'Jotun', stat: 'strength', sec: 'fortitude' },
  { id: 'icedrake', name: 'Icedrake', stat: 'spirit', sec: 'precision' },
  { id: 'mammoth', name: 'Mammoth', stat: 'vitality', sec: 'fortitude' },
  { id: 'amarok', name: 'Amarok', stat: 'agility', sec: 'strength' },
  { id: 'icewraith', name: 'Icewraith', stat: 'spirit', sec: 'agility' },
  { id: 'dragon', name: 'Dragon', stat: 'strength', sec: 'vitality' },
  { id: 'phoenix', name: 'Phoenix', stat: 'spirit', sec: 'vitality' },
  { id: 'ifrit', name: 'Ifrit', stat: 'strength', sec: 'spirit' },
  { id: 'cerberus', name: 'Cerberus', stat: 'fortitude', sec: 'strength' },
  { id: 'basilisk', name: 'Basilisk', stat: 'precision', sec: 'fortitude' },
  { id: 'banshee', name: 'Banshee', stat: 'spirit', sec: 'precision' },
  { id: 'thunderbird', name: 'Thunderbird', stat: 'agility', sec: 'spirit' },
  { id: 'minotaur', name: 'Minotaur', stat: 'strength', sec: 'fortitude' },
  { id: 'chimera', name: 'Chimera', stat: 'vitality', sec: 'strength' },
  { id: 'megalodon', name: 'Megalodon', stat: 'vitality', sec: 'strength' },
  { id: 'kraken', name: 'Kraken', stat: 'strength', sec: 'vitality' },
  { id: 'leviathan', name: 'Leviathan', stat: 'fortitude', sec: 'spirit' },
];

const DENIZEN_CREATURES = [
  { id: 'thornback', name: 'Thornback', stat: 'fortitude', sec: 'strength' },
  { id: 'moonmoth', name: 'Moonmoth', stat: 'spirit', sec: 'agility' },
  { id: 'strawwight', name: 'Strawwight', stat: 'agility', sec: 'precision' },
  { id: 'hookbeak', name: 'Hookbeak', stat: 'precision', sec: 'agility' },
  { id: 'dunevulture', name: 'Dune Vulture', stat: 'agility', sec: 'endurance' },
  { id: 'sabrecat', name: 'Sabrecat', stat: 'strength', sec: 'agility' },
  { id: 'gargoyle', name: 'Gargoyle', stat: 'fortitude', sec: 'vitality' },
  { id: 'stormmare', name: 'Stormmare', stat: 'agility', sec: 'spirit' },
  { id: 'qilin', name: 'Qilin', stat: 'spirit', sec: 'vitality' },
  { id: 'harvestwraith', name: 'Harvestwraith', stat: 'vitality', sec: 'spirit' },
  { id: 'hailstag', name: 'Hailstag', stat: 'endurance', sec: 'agility' },
  { id: 'anglerking', name: 'Angler King', stat: 'spirit', sec: 'precision' },
  { id: 'webmother', name: 'Webmother', stat: 'precision', sec: 'vitality' },
  { id: 'sunscarab', name: 'Sunscarab', stat: 'fortitude', sec: 'endurance' },
  { id: 'rimewyrm', name: 'Rimewyrm', stat: 'vitality', sec: 'fortitude' },
  { id: 'gravedrake', name: 'Gravedrake', stat: 'strength', sec: 'precision' },
  { id: 'mesacolossus', name: 'Mesa Colossus', stat: 'fortitude', sec: 'vitality' },
  { id: 'cinderwyrm', name: 'Cinderwyrm', stat: 'strength', sec: 'fortitude' },
  { id: 'stormgiant', name: 'Storm Giant', stat: 'vitality', sec: 'strength' },
  { id: 'archon', name: 'Archon', stat: 'spirit', sec: 'vitality' },
];

const WANDERER_CREATURES = [
  { id: 'mosshound', name: 'Mosshound', stat: 'agility', sec: 'vitality' },
  { id: 'stormcrow', name: 'Stormcrow', stat: 'precision', sec: 'spirit' },
  { id: 'glasswalker', name: 'Glasswalker', stat: 'fortitude', sec: 'precision' },
  { id: 'hydra', name: 'Hydra', stat: 'vitality', sec: 'strength' },
  { id: 'behemoth', name: 'Behemoth', stat: 'strength', sec: 'fortitude' },
  { id: 'titan', name: 'Unmade Titan', stat: 'spirit', sec: 'strength' },
];

const WILDLIFE_CREATURES = [
  { id: 'deer', name: 'Deer', stat: 'agility', sec: 'endurance' },
  { id: 'hen', name: 'Hen', stat: 'endurance', sec: 'hardiness' },
  { id: 'ram', name: 'Ram', stat: 'fortitude', sec: 'vitality' },
  { id: 'hare', name: 'Hare', stat: 'agility', sec: 'precision' },
  { id: 'ptarmigan', name: 'Ptarmigan', stat: 'precision', sec: 'agility' },
  { id: 'fox', name: 'Fox', stat: 'agility', sec: 'precision' },
  { id: 'boar', name: 'Boar', stat: 'vitality', sec: 'strength' },
  { id: 'wild_horse', name: 'Wild Horse', stat: 'agility', sec: 'endurance' },
  { id: 'black_war_horse', name: 'Black War Horse', stat: 'strength', sec: 'endurance' },
  { id: 'white_war_horse', name: 'White War Horse', stat: 'endurance', sec: 'vitality' },
  { id: 'wild_camel', name: 'Camel', stat: 'hardiness', sec: 'endurance' },
  { id: 'wild_unicorn', name: 'Unicorn', stat: 'spirit', sec: 'agility' },
  { id: 'wild_pegasus', name: 'Pegasus', stat: 'agility', sec: 'spirit' },
  { id: 'salamander', name: 'Salamander', stat: 'fortitude', sec: 'hardiness' },
];

const ALL_CREATURES = [
  ...COMMON_CREATURES,
  ...MYTHIC_CREATURES,
  ...DENIZEN_CREATURES,
  ...WANDERER_CREATURES,
  ...WILDLIFE_CREATURES,
];

const titles = {};
const unlockRules = [];

function register(id, def, rule) {
  titles[id] = def;
  unlockRules.push({ id, ...rule });
}

// ── 1. Specific Creature Slayer Titles (83 creatures * 4 tiers = 332 titles) ─
const CREATURE_TIERS = [
  { count: 1, suffix: 'Hunter', rarity: 'common', powerBase: 15, statMain: 1, statSec: 0 },
  { count: 10, suffix: 'Slayer', rarity: 'uncommon', powerBase: 35, statMain: 1, statSec: 1 },
  { count: 25, suffix: 'Scourge', rarity: 'rare', powerBase: 70, statMain: 2, statSec: 1 },
  { count: 50, suffix: 'Nemesis', rarity: 'epic', powerBase: 120, statMain: 3, statSec: 2 },
];

for (const c of ALL_CREATURES) {
  for (const t of CREATURE_TIERS) {
    const id = `slay_${c.id}_${t.count}`;
    const name = `${c.name} ${t.suffix}`;
    const text = `Slay ${t.count} ${c.name}${t.count > 1 ? 's' : ''}.`;
    const stats = { [c.stat]: t.statMain };
    if (t.statSec) stats[c.sec] = t.statSec;

    register(id, {
      name,
      text,
      rarity: t.rarity,
      power: t.powerBase + (c.id === 'titan' || c.id === 'behemoth' || c.id === 'dragon' || c.id === 'kraken' ? 50 : 0),
      stats,
      source: 'hunt',
    }, {
      type: 'creature',
      kind: c.id,
      count: t.count,
    });
  }
}

// ── 2. Total Kill Milestones (Killing lots of creatures: 32 titles) ────────────
const TOTAL_KILL_MILESTONES = [
  { n: 10, name: 'First Kill', rarity: 'common', power: 10, stats: { strength: 1 } },
  { n: 25, name: 'Blooded', rarity: 'common', power: 18, stats: { strength: 1 } },
  { n: 50, name: 'Bounty Seeker', rarity: 'common', power: 25, stats: { strength: 1, vitality: 1 } },
  { n: 75, name: 'Pathfinder Hunter', rarity: 'uncommon', power: 32, stats: { strength: 1, agility: 1 } },
  { n: 100, name: 'Centurion Hunter', rarity: 'uncommon', power: 40, stats: { strength: 2 } },
  { n: 150, name: 'Beast Cleanser', rarity: 'uncommon', power: 48, stats: { strength: 2, fortitude: 1 } },
  { n: 200, name: 'Wildstalker', rarity: 'uncommon', power: 55, stats: { strength: 2, endurance: 1 } },
  { n: 250, name: 'Tracker of the Glade', rarity: 'rare', power: 65, stats: { strength: 2, precision: 1 } },
  { n: 300, name: 'Reaper of Beasts', rarity: 'rare', power: 75, stats: { strength: 2, vitality: 2 } },
  { n: 400, name: 'Predator\'s Eye', rarity: 'rare', power: 85, stats: { strength: 3, precision: 1 } },
  { n: 500, name: 'Cullmaster', rarity: 'rare', power: 95, stats: { strength: 3, endurance: 2 } },
  { n: 600, name: 'Wilds Conqueror', rarity: 'rare', power: 105, stats: { strength: 3, agility: 2 } },
  { n: 750, name: 'Lord of Prey', rarity: 'epic', power: 120, stats: { strength: 3, vitality: 2, precision: 1 } },
  { n: 900, name: 'Unrelenting Blade', rarity: 'epic', power: 135, stats: { strength: 4, endurance: 2 } },
  { n: 1000, name: 'The Thousandfold', rarity: 'epic', power: 150, stats: { strength: 4, vitality: 3 } },
  { n: 1250, name: 'Glade Slayer', rarity: 'epic', power: 165, stats: { strength: 4, agility: 2, precision: 2 } },
  { n: 1500, name: 'Death\'s Herald', rarity: 'epic', power: 180, stats: { strength: 4, fortitude: 3 } },
  { n: 1750, name: 'Doom of Monsters', rarity: 'epic', power: 195, stats: { strength: 5, vitality: 2 } },
  { n: 2000, name: 'Apex Harvester', rarity: 'legendary', power: 215, stats: { strength: 5, precision: 3 } },
  { n: 2500, name: 'Bane of All Beasts', rarity: 'legendary', power: 235, stats: { strength: 5, vitality: 3, spirit: 2 } },
  { n: 3000, name: 'Titan of Slaughter', rarity: 'legendary', power: 250, stats: { strength: 6, fortitude: 3 } },
  { n: 4000, name: 'Calamity Incarnate', rarity: 'legendary', power: 265, stats: { strength: 6, vitality: 4, precision: 2 } },
  { n: 5000, name: 'Legendary Cleanser', rarity: 'legendary', power: 280, stats: { strength: 7, agility: 3 } },
  { n: 6000, name: 'World Sunderer', rarity: 'legendary', power: 295, stats: { strength: 7, vitality: 4 } },
  { n: 7500, name: 'Soul Harvester', rarity: 'mythical', power: 310, stats: { strength: 7, spirit: 4, precision: 3 } },
  { n: 10000, name: 'God of the Hunt', rarity: 'mythical', power: 330, stats: { strength: 8, vitality: 5, agility: 3 } },
  { n: 12500, name: 'Extinction Bringer', rarity: 'mythical', power: 350, stats: { strength: 8, fortitude: 5, spirit: 3 } },
  { n: 15000, name: 'Vanquisher of Worlds', rarity: 'mythical', power: 370, stats: { strength: 9, vitality: 6 } },
  { n: 20000, name: 'The Eternal Cull', rarity: 'mythical', power: 390, stats: { strength: 9, precision: 5, spirit: 4 } },
  { n: 25000, name: 'The Untamed Calamity', rarity: 'mythical', power: 410, stats: { strength: 10, vitality: 6, fortitude: 4 } },
  { n: 30000, name: 'Bane of Creation', rarity: 'mythical', power: 430, stats: { strength: 10, spirit: 6, precision: 5 } },
  { n: 50000, name: 'The Absolute End', rarity: 'mythical', power: 500, stats: { strength: 12, vitality: 8, spirit: 6 } },
];

for (const m of TOTAL_KILL_MILESTONES) {
  register(`totalkills_${m.n}`, {
    name: m.name,
    text: `Defeat ${m.n.toLocaleString()} creatures in total.`,
    rarity: m.rarity,
    power: m.power,
    stats: m.stats,
    source: 'hunt',
  }, {
    type: 'totalkills',
    count: m.n,
  });
}

// ── 3. Quest Completion Milestones (Completing quests: 30 titles) ──────────────
const QUEST_MILESTONES = [
  { n: 1, name: 'Errand Runner', rarity: 'common', power: 10, stats: { endurance: 1 } },
  { n: 2, name: 'Village Helper', rarity: 'common', power: 14, stats: { endurance: 1 } },
  { n: 3, name: 'Good Neighbour', rarity: 'common', power: 18, stats: { endurance: 1, vitality: 1 } },
  { n: 5, name: 'Reliable Hand', rarity: 'common', power: 24, stats: { endurance: 1, hardiness: 1 } },
  { n: 8, name: 'Town Favorite', rarity: 'uncommon', power: 30, stats: { endurance: 2 } },
  { n: 10, name: 'Helping Hand', rarity: 'uncommon', power: 36, stats: { endurance: 2, spirit: 1 } },
  { n: 15, name: 'Trusty Courier', rarity: 'uncommon', power: 44, stats: { endurance: 2, agility: 1 } },
  { n: 20, name: 'Guild Regular', rarity: 'uncommon', power: 52, stats: { endurance: 2, strength: 1 } },
  { n: 25, name: 'Contractor', rarity: 'uncommon', power: 60, stats: { endurance: 3 } },
  { n: 30, name: 'Questrunner', rarity: 'rare', power: 70, stats: { endurance: 3, spirit: 1 } },
  { n: 40, name: 'Problem Solver', rarity: 'rare', power: 80, stats: { endurance: 3, vitality: 2 } },
  { n: 50, name: 'Troubleshooter', rarity: 'rare', power: 90, stats: { endurance: 3, fortitude: 2 } },
  { n: 60, name: 'Oathkeeper', rarity: 'rare', power: 100, stats: { endurance: 4, spirit: 2 } },
  { n: 75, name: 'Shield of the Realm', rarity: 'epic', power: 115, stats: { endurance: 4, vitality: 2, fortitude: 1 } },
  { n: 90, name: 'Guild Exemplar', rarity: 'epic', power: 130, stats: { endurance: 4, spirit: 2, strength: 2 } },
  { n: 100, name: 'Fatesworn', rarity: 'epic', power: 145, stats: { endurance: 5, spirit: 2 } },
  { n: 125, name: 'Champion of Deeds', rarity: 'epic', power: 160, stats: { endurance: 5, vitality: 3 } },
  { n: 150, name: 'Hero of the People', rarity: 'epic', power: 175, stats: { endurance: 5, spirit: 3, precision: 2 } },
  { n: 175, name: 'Paragon of Trust', rarity: 'epic', power: 190, stats: { endurance: 5, fortitude: 3 } },
  { n: 200, name: 'Beacon of Hope', rarity: 'legendary', power: 210, stats: { endurance: 6, spirit: 3, vitality: 2 } },
  { n: 250, name: 'Legend of the Boards', rarity: 'legendary', power: 230, stats: { endurance: 6, strength: 3, precision: 2 } },
  { n: 300, name: 'Grand Arbiter', rarity: 'legendary', power: 250, stats: { endurance: 6, vitality: 4, fortitude: 2 } },
  { n: 350, name: 'Guild Paragon', rarity: 'legendary', power: 270, stats: { endurance: 7, spirit: 4 } },
  { n: 400, name: 'Saviour of Glades', rarity: 'legendary', power: 290, stats: { endurance: 7, vitality: 4, strength: 3 } },
  { n: 450, name: 'Eternal Oathbound', rarity: 'mythical', power: 320, stats: { endurance: 8, spirit: 5, vitality: 3 } },
  { n: 500, name: 'The Sovereign Hand', rarity: 'mythical', power: 350, stats: { endurance: 8, strength: 5, fortitude: 4 } },
  { n: 600, name: 'Mythic Benefactor', rarity: 'mythical', power: 380, stats: { endurance: 9, spirit: 6 } },
  { n: 750, name: 'Avatar of Duty', rarity: 'mythical', power: 410, stats: { endurance: 9, vitality: 6, precision: 4 } },
  { n: 1000, name: 'The Boundless Hero', rarity: 'mythical', power: 460, stats: { endurance: 10, spirit: 7, vitality: 5 } },
  { n: 1500, name: 'The God of Deeds', rarity: 'mythical', power: 520, stats: { endurance: 12, strength: 8, spirit: 8 } },
];

for (const m of QUEST_MILESTONES) {
  register(`quests_${m.n}`, {
    name: m.name,
    text: `Complete ${m.n} guild quests or village errands.`,
    rarity: m.rarity,
    power: m.power,
    stats: m.stats,
    source: 'quest',
  }, {
    type: 'quests',
    count: m.n,
  });
}

// ── 4. Guild Rank Titles (10 titles) ──────────────────────────────────────────
const GUILD_RANKS = [
  { rank: 'F', name: 'Greenhorn', rarity: 'common', power: 10, stats: { vitality: 1 } },
  { rank: 'E', name: 'Proven Scout', rarity: 'common', power: 20, stats: { agility: 1 } },
  { rank: 'D', name: 'Seasoned Blade', rarity: 'uncommon', power: 35, stats: { strength: 1, vitality: 1 } },
  { rank: 'C', name: 'Ironwill', rarity: 'uncommon', power: 50, stats: { fortitude: 2 } },
  { rank: 'B', name: 'Dawnbreaker', rarity: 'rare', power: 70, stats: { strength: 2, endurance: 1 } },
  { rank: 'A', name: 'Goldsword', rarity: 'rare', power: 90, stats: { strength: 2, agility: 2 } },
  { rank: 'S', name: 'Stormwarden', rarity: 'epic', power: 120, stats: { strength: 3, spirit: 2 } },
  { rank: 'SS', name: 'Flamecrown', rarity: 'epic', power: 160, stats: { strength: 3, vitality: 3 } },
  { rank: 'SSS', name: 'Worldbreaker', rarity: 'legendary', power: 220, stats: { strength: 4, vitality: 3, spirit: 2 } },
  { rank: 'EX', name: 'Sovereign', rarity: 'mythical', power: 300, stats: { strength: 5, vitality: 5, spirit: 3 } },
];

for (const r of GUILD_RANKS) {
  register(`guild_${r.rank.toLowerCase()}`, {
    name: r.name,
    text: `Earn guild rank ${r.rank}.`,
    rarity: r.rarity,
    power: r.power,
    stats: r.stats,
    source: 'guild',
  }, {
    type: 'guildrank',
    rank: r.rank,
  });
}

// ── 5. Exploration & Place Milestones (20 titles) ─────────────────────────────
const EXPLORATION_MILESTONES = [
  { n: 1, name: 'Step Outdoors', rarity: 'common', power: 5, stats: { agility: 1 } },
  { n: 3, name: 'Trailseeker', rarity: 'common', power: 10, stats: { agility: 1 } },
  { n: 5, name: 'Glade Roamer', rarity: 'common', power: 15, stats: { agility: 1 } },
  { n: 10, name: 'Wanderer', rarity: 'common', power: 22, stats: { agility: 1, endurance: 1 } },
  { n: 15, name: 'Horizon Gazer', rarity: 'uncommon', power: 30, stats: { agility: 2 } },
  { n: 20, name: 'Path Finder', rarity: 'uncommon', power: 38, stats: { agility: 2, endurance: 1 } },
  { n: 25, name: 'Scout of the Wilds', rarity: 'uncommon', power: 46, stats: { agility: 2, precision: 1 } },
  { n: 30, name: 'Wayfinder', rarity: 'uncommon', power: 55, stats: { agility: 2, vitality: 1 } },
  { n: 40, name: 'Expeditionist', rarity: 'rare', power: 65, stats: { agility: 3 } },
  { n: 50, name: 'Surveyor of the Known', rarity: 'rare', power: 75, stats: { agility: 3, endurance: 1 } },
  { n: 60, name: 'Cartographer', rarity: 'rare', power: 85, stats: { agility: 3, spirit: 1 } },
  { n: 75, name: 'Trail Blazer', rarity: 'rare', power: 98, stats: { agility: 3, vitality: 2 } },
  { n: 90, name: 'Vanguard Traveler', rarity: 'epic', power: 110, stats: { agility: 4, endurance: 2 } },
  { n: 100, name: 'World Walker', rarity: 'epic', power: 125, stats: { agility: 4, spirit: 2 } },
  { n: 125, name: 'Master of Horizons', rarity: 'epic', power: 145, stats: { agility: 4, vitality: 2, precision: 1 } },
  { n: 150, name: 'Uncharted Explorer', rarity: 'epic', power: 165, stats: { agility: 5, endurance: 2 } },
  { n: 175, name: 'Glade Navigator', rarity: 'legendary', power: 190, stats: { agility: 5, spirit: 3 } },
  { n: 200, name: 'The Boundless Nomad', rarity: 'legendary', power: 220, stats: { agility: 5, vitality: 3, endurance: 2 } },
  { n: 250, name: 'Cosmic Wayfarer', rarity: 'legendary', power: 250, stats: { agility: 6, spirit: 4 } },
  { n: 300, name: 'The Horizon God', rarity: 'mythical', power: 300, stats: { agility: 7, vitality: 4, spirit: 4 } },
];

for (const m of EXPLORATION_MILESTONES) {
  register(`explorer_${m.n}`, {
    name: m.name,
    text: `Discover ${m.n} distinct places or landmarks across the world.`,
    rarity: m.rarity,
    power: m.power,
    stats: m.stats,
    source: 'explore',
  }, {
    type: 'places',
    count: m.n,
  });
}

// ── 6. Survival & Days Milestones (22 titles) ─────────────────────────────────
const SURVIVAL_DAYS = [
  { n: 1, name: 'First Dawn', rarity: 'common', power: 6, stats: { hardiness: 1 } },
  { n: 2, name: 'Second Breath', rarity: 'common', power: 10, stats: { hardiness: 1 } },
  { n: 3, name: 'Camp Dweller', rarity: 'common', power: 15, stats: { hardiness: 1, endurance: 1 } },
  { n: 5, name: 'Survivor of the Night', rarity: 'common', power: 20, stats: { hardiness: 1, vitality: 1 } },
  { n: 7, name: 'One Week Through', rarity: 'uncommon', power: 28, stats: { hardiness: 2 } },
  { n: 10, name: 'Tenacious', rarity: 'uncommon', power: 36, stats: { hardiness: 2, fortitude: 1 } },
  { n: 14, name: 'Fortnight Bastion', rarity: 'uncommon', power: 45, stats: { hardiness: 2, endurance: 1 } },
  { n: 21, name: 'Seasoned Camper', rarity: 'uncommon', power: 55, stats: { hardiness: 2, vitality: 1 } },
  { n: 30, name: 'Ironheart', rarity: 'rare', power: 68, stats: { hardiness: 3, fortitude: 1 } },
  { n: 45, name: 'Enduring Soul', rarity: 'rare', power: 80, stats: { hardiness: 3, endurance: 2 } },
  { n: 60, name: 'Undying', rarity: 'rare', power: 95, stats: { hardiness: 3, fortitude: 2 } },
  { n: 75, name: 'Wilderness Born', rarity: 'epic', power: 110, stats: { hardiness: 4, vitality: 2 } },
  { n: 90, name: 'Unbreakable', rarity: 'epic', power: 125, stats: { hardiness: 4, fortitude: 2 } },
  { n: 100, name: 'Eternal', rarity: 'epic', power: 140, stats: { hardiness: 4, fortitude: 3 } },
  { n: 125, name: 'Glade Veteran', rarity: 'epic', power: 160, stats: { hardiness: 5, vitality: 2 } },
  { n: 150, name: 'Immovable Root', rarity: 'legendary', power: 185, stats: { hardiness: 5, fortitude: 3 } },
  { n: 180, name: 'Half-Year Sentinel', rarity: 'legendary', power: 210, stats: { hardiness: 5, endurance: 3, vitality: 2 } },
  { n: 200, name: 'Defier of Death', rarity: 'legendary', power: 235, stats: { hardiness: 6, fortitude: 3 } },
  { n: 250, name: 'The Unsleeping', rarity: 'legendary', power: 260, stats: { hardiness: 6, vitality: 4 } },
  { n: 300, name: 'The Ageless', rarity: 'mythical', power: 290, stats: { hardiness: 7, fortitude: 4, vitality: 3 } },
  { n: 365, name: 'Year of the Wild', rarity: 'mythical', power: 330, stats: { hardiness: 8, endurance: 4, spirit: 3 } },
  { n: 500, name: 'The Immortal Glade-Walker', rarity: 'mythical', power: 400, stats: { hardiness: 10, fortitude: 5, vitality: 5 } },
];

for (const s of SURVIVAL_DAYS) {
  register(`survivor_${s.n}`, {
    name: s.name,
    text: `Survive for ${s.n} in-game days.`,
    rarity: s.rarity,
    power: s.power,
    stats: s.stats,
    source: 'survive',
  }, {
    type: 'days',
    count: s.n,
  });
}

// ── 7. Character Level Milestones (20 titles) ─────────────────────────────────
const LEVEL_MILESTONES = [
  { lvl: 5, name: 'Initiate', rarity: 'common', power: 10, stats: { vitality: 1 } },
  { lvl: 10, name: 'Apprentice', rarity: 'common', power: 18, stats: { vitality: 1, strength: 1 } },
  { lvl: 20, name: 'Journeyman', rarity: 'uncommon', power: 30, stats: { vitality: 1, strength: 1, spirit: 1 } },
  { lvl: 30, name: 'Adventurer', rarity: 'uncommon', power: 42, stats: { vitality: 2, strength: 1 } },
  { lvl: 40, name: 'Adept', rarity: 'uncommon', power: 54, stats: { vitality: 2, strength: 2 } },
  { lvl: 50, name: 'Veteran', rarity: 'rare', power: 68, stats: { vitality: 2, strength: 2, endurance: 1 } },
  { lvl: 75, name: 'Master', rarity: 'rare', power: 85, stats: { vitality: 3, strength: 2, spirit: 1 } },
  { lvl: 100, name: 'Centurion', rarity: 'rare', power: 100, stats: { vitality: 3, strength: 3, spirit: 1 } },
  { lvl: 150, name: 'High Champion', rarity: 'epic', power: 125, stats: { vitality: 4, strength: 3, precision: 1 } },
  { lvl: 200, name: 'Grandmaster', rarity: 'epic', power: 150, stats: { vitality: 4, strength: 4, spirit: 2 } },
  { lvl: 250, name: 'Paragon', rarity: 'epic', power: 175, stats: { vitality: 5, strength: 4, endurance: 2 } },
  { lvl: 300, name: 'Ascendant', rarity: 'epic', power: 200, stats: { vitality: 5, strength: 5, spirit: 2 } },
  { lvl: 350, name: 'Demigod', rarity: 'legendary', power: 230, stats: { vitality: 6, strength: 5, fortitude: 2 } },
  { lvl: 400, name: 'The Supreme', rarity: 'legendary', power: 260, stats: { vitality: 6, strength: 6, spirit: 3 } },
  { lvl: 500, name: 'Transcendent', rarity: 'legendary', power: 290, stats: { vitality: 7, strength: 6, agility: 3 } },
  { lvl: 600, name: 'Immortal Mind', rarity: 'legendary', power: 320, stats: { vitality: 7, strength: 7, spirit: 4 } },
  { lvl: 700, name: 'Apex Sovereign', rarity: 'mythical', power: 360, stats: { vitality: 8, strength: 7, precision: 4 } },
  { lvl: 800, name: 'The Omnipotent', rarity: 'mythical', power: 400, stats: { vitality: 8, strength: 8, spirit: 5 } },
  { lvl: 900, name: 'Cosmic Avatar', rarity: 'mythical', power: 450, stats: { vitality: 9, strength: 9, fortitude: 5 } },
  { lvl: 1000, name: 'The Exalted', rarity: 'mythical', power: 500, stats: { vitality: 10, strength: 10, spirit: 6 } },
];

for (const l of LEVEL_MILESTONES) {
  register(`level_${l.lvl}`, {
    name: l.name,
    text: `Reach character level ${l.lvl}.`,
    rarity: l.rarity,
    power: l.power,
    stats: l.stats,
    source: 'milestone',
  }, {
    type: 'level',
    count: l.lvl,
  });
}

// ── 8. Items & Knowledge Collection (18 titles) ──────────────────────────────
const ITEM_MILESTONES = [
  { n: 10, name: 'Collector', rarity: 'common', power: 12, stats: { spirit: 1 } },
  { n: 25, name: 'Curator', rarity: 'uncommon', power: 28, stats: { spirit: 1, endurance: 1 } },
  { n: 50, name: 'Connoisseur', rarity: 'rare', power: 55, stats: { spirit: 2, endurance: 1 } },
  { n: 75, name: 'Master Collector', rarity: 'rare', power: 85, stats: { spirit: 3 } },
  { n: 100, name: 'Grand Archivist', rarity: 'epic', power: 120, stats: { spirit: 3, vitality: 2 } },
  { n: 150, name: 'Keeper of Wonders', rarity: 'legendary', power: 180, stats: { spirit: 4, vitality: 3 } },
  { n: 200, name: 'Omniscient Hoarder', rarity: 'mythical', power: 250, stats: { spirit: 6, vitality: 4 } },
];

for (const i of ITEM_MILESTONES) {
  register(`items_${i.n}`, {
    name: i.name,
    text: `Discover and hold ${i.n} distinct item types in your Chronicle.`,
    rarity: i.rarity,
    power: i.power,
    stats: i.stats,
    source: 'collection',
  }, {
    type: 'items',
    count: i.n,
  });
}

// ── 9. Creatures Discovered / Seen in Chronicle (15 titles) ─────────────────────
const CREATURE_DISCOVERIES = [
  { n: 5, name: 'Beast Spotter', rarity: 'common', power: 10, stats: { precision: 1 } },
  { n: 10, name: 'Fauna Observer', rarity: 'common', power: 20, stats: { precision: 1, agility: 1 } },
  { n: 15, name: 'Naturalist', rarity: 'uncommon', power: 32, stats: { precision: 2 } },
  { n: 20, name: 'Monster Scholar', rarity: 'uncommon', power: 45, stats: { precision: 2, spirit: 1 } },
  { n: 25, name: 'Bestiary Scribe', rarity: 'rare', power: 65, stats: { precision: 2, spirit: 2 } },
  { n: 30, name: 'Logbook Master', rarity: 'rare', power: 85, stats: { precision: 3, spirit: 2 } },
  { n: 40, name: 'Glade Zoologist', rarity: 'epic', power: 120, stats: { precision: 3, agility: 2, spirit: 1 } },
  { n: 50, name: 'The Sightful', rarity: 'epic', power: 160, stats: { precision: 4, spirit: 2 } },
  { n: 60, name: 'Eye of the Wilds', rarity: 'legendary', power: 210, stats: { precision: 5, spirit: 3 } },
  { n: 70, name: 'The Living Encyclopedia', rarity: 'mythical', power: 280, stats: { precision: 6, spirit: 4, agility: 3 } },
];

for (const cd of CREATURE_DISCOVERIES) {
  register(`seen_${cd.n}`, {
    name: cd.name,
    text: `Log ${cd.n} different creature species in your Chronicle.`,
    rarity: cd.rarity,
    power: cd.power,
    stats: cd.stats,
    source: 'collection',
  }, {
    type: 'seen',
    count: cd.n,
  });
}

// ── 10. Goals & Special Feats (15 titles) ─────────────────────────────────────
const SPECIAL_FEATS = [
  { id: 'all_goals', name: 'Glade Master', text: 'Complete all story goals.', rarity: 'legendary', power: 260, stats: { vitality: 4, spirit: 4, hardiness: 2 }, source: 'quest', rule: { type: 'goals' } },
  { id: 'titan_breaker', name: 'Titan Breaker', text: 'Slay the Unmade Titan.', rarity: 'mythical', power: 340, stats: { strength: 6, precision: 4, vitality: 3 }, source: 'hunt', rule: { type: 'creature', kind: 'titan', count: 1 } },
  { id: 'behemoth_feller', name: 'Behemoth Feller', text: 'Slay the Behemoth.', rarity: 'mythical', power: 320, stats: { strength: 6, fortitude: 4, endurance: 2 }, source: 'hunt', rule: { type: 'creature', kind: 'behemoth', count: 1 } },
  { id: 'dragon_lord', name: 'Dragon Lord', text: 'Defeat 10 Dragons.', rarity: 'mythical', power: 310, stats: { strength: 6, vitality: 4, spirit: 3 }, source: 'hunt', rule: { type: 'creature', kind: 'dragon', count: 10 } },
  { id: 'kraken_scourge', name: 'Scourge of the Depths', text: 'Defeat 5 Krakens.', rarity: 'legendary', power: 280, stats: { strength: 5, vitality: 4, endurance: 3 }, source: 'hunt', rule: { type: 'creature', kind: 'kraken', count: 5 } },
  { id: 'leviathan_bane', name: 'Abyssal Vanquisher', text: 'Defeat 5 Leviathans.', rarity: 'legendary', power: 280, stats: { fortitude: 5, vitality: 4, spirit: 2 }, source: 'hunt', rule: { type: 'creature', kind: 'leviathan', count: 5 } },
  { id: 'hydra_severer', name: 'Hydra Decapitator', text: 'Defeat 5 Hydras.', rarity: 'legendary', power: 270, stats: { vitality: 6, strength: 4 }, source: 'hunt', rule: { type: 'creature', kind: 'hydra', count: 5 } },
  { id: 'archon_smiter', name: 'Archon Smiter', text: 'Defeat 5 Archons.', rarity: 'legendary', power: 290, stats: { spirit: 6, vitality: 3, precision: 2 }, source: 'hunt', rule: { type: 'creature', kind: 'archon', count: 5 } },
  { id: 'stormgiant_toppler', name: 'Giant Toppler', text: 'Defeat 5 Storm Giants.', rarity: 'legendary', power: 275, stats: { strength: 5, fortitude: 4 }, source: 'hunt', rule: { type: 'creature', kind: 'stormgiant', count: 5 } },
];

for (const sf of SPECIAL_FEATS) {
  register(sf.id, {
    name: sf.name,
    text: sf.text,
    rarity: sf.rarity,
    power: sf.power,
    stats: sf.stats,
    source: sf.source,
  }, sf.rule);
}

// ── 11. Extra Creature-Mastery Combos to exceed 500+ ───────────────────────────
// Adding 100-kill Apex Mastery for Mythics, Denizens, and Wanderers (62 more titles)
for (const c of [...MYTHIC_CREATURES, ...DENIZEN_CREATURES, ...WANDERER_CREATURES]) {
  register(`apex_${c.id}_100`, {
    name: `Apex ${c.name} Bane`,
    text: `Slay 100 ${c.name}s.`,
    rarity: 'legendary',
    power: 240,
    stats: { [c.stat]: 4, [c.sec]: 3 },
    source: 'hunt',
  }, {
    type: 'creature',
    kind: c.id,
    count: 100,
  });
}

const totalTitles = Object.keys(titles).length;
console.log(`Successfully generated ${totalTitles} titles!`);

const outputContent = `/**
 * @fileoverview Complete Catalogue of 500+ Character Titles and Evaluation Rules.
 *
 * ## Overview
 * Contains ${totalTitles} distinct equippable character titles spanning:
 * - Specific creature slayers (hostile enemies, mythics, denizens, wanderers, wildlife)
 * - Mass kill milestones up to 50,000 kills
 * - Quest completion milestones up to 1,500 quests
 * - Guild rank trial promotions (F through EX)
 * - Exploration, landmarks, survival days, level thresholds, and logbook collection
 *
 * ## Why
 * Gives players immense progression goals and visible badges of honor for every
 * achievement across combat, questing, hunting, and survival.
 *
 * ## Benefits
 * - All equipped titles add their stat bonuses together additively.
 * - Only the highest power title is selected as the HUD badge display.
 * - Fast evaluation via structured unlock rule objects.
 *
 * @module game/titles-data
 */

/**
 * @typedef {Object} TitleDef
 * @property {string} name - Display name shown on the HUD badge.
 * @property {string} text - Lore / requirement description.
 * @property {string} rarity - 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythical'.
 * @property {number} power - Numeric display priority.
 * @property {Record<string, number>} stats - Stat bonuses granted while equipped.
 * @property {string} source - 'hunt' | 'quest' | 'guild' | 'explore' | 'survive' | 'milestone' | 'collection'.
 */

export const TITLES_DATA = ${JSON.stringify(titles, null, 2)};

export const TITLE_RULES = ${JSON.stringify(unlockRules, null, 2)};
`;

const destPath = fileURLToPath(new URL('../../src/game/progression/titles-data.js', import.meta.url));
fs.writeFileSync(destPath, outputContent, 'utf8');
console.log('Wrote file to:', destPath);
