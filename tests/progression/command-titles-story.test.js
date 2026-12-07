/**
 * @fileoverview Unit and integration tests for Royal & Heroic Titles (Hero, King, etc.),
 * the King NPC Command & Hero Mercenary/Adventurer Command System, and the
 * Path of the Sovereign & Hero story questline.
 *
 * ## How
 * - Tests authority checks, capacity scaling, and unlock rules for all new Royal/Heroic/Achievement titles.
 * - Tests King commanding NPCs (`recruitNpc`, `rallyNearbyNpcs`, `orderNpcs`, `tickNpc`, `dismissAllNpcs`).
 * - Tests Hero commanding Mercenaries & Guild Adventurers (`recruitAlly`, `summonAlly`, parleying an
 *   active pursuer, `orderAllies`, combat `tick`, and save/load roundtrip).
 * - Tests the full 6-step `sovereign` ("Path of the Sovereign & Hero") story questline and Hesper integration.
 *
 * ## Why
 * - Verifies every user requirement end-to-end with zero flaky randomness.
 *
 * ## Benefits
 * - Guarantees Hero/King command gating, combat behavior, save persistence, and story quest unlocks
 *   stay regression-free.
 *
 * @module tests/command-titles-story.test
 */

import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { TITLES, TITLE_TIER_MULTIPLIER, authorityLabel, checkTitleUnlocks } from '../../src/game/progression/titles.js';
import { ENDING } from '../../src/game/story/story.js';
import { QUESTLINE_BY_ID } from '../../src/game/story/questlines.js';
import { SKILL_ELEMENTS, ALL_SKILL_NODES, skillElement } from '../../src/game/progression/skilltree.js';

describe('Royal, Heroic & Achievement Titles', () => {
  it('defines Hero, King, and related royal/heroic achievement titles with valid authority badges', () => {
    const ids = [
      'title_adventurer', 'title_baron', 'title_protector', 'title_artisan_master',
      'title_peacemaker', 'title_champion', 'title_lord', 'title_commander',
      'title_hero', 'title_king', 'title_seal_bearer', 'title_grand_hero',
      'title_high_king', 'title_legend', 'title_world_saver', 'title_emperor',
    ];
    for (const id of ids) {
      expect(TITLES[id], `missing title ${id}`).toBeDefined();
      expect(TITLES[id].name).toBeTruthy();
      expect(TITLES[id].power).toBeGreaterThan(0);
    }

    expect(TITLES.title_hero.name).toBe('Hero');
    expect(TITLES.title_hero.authority).toBe('hero');
    expect(authorityLabel('title_hero')).toContain('Mercenaries');

    expect(TITLES.title_king.name).toBe('King');
    expect(TITLES.title_king.authority).toBe('king');
    expect(authorityLabel('title_king')).toContain('NPCs');

    expect(TITLES.title_emperor.authority).toBe('both');
    expect(authorityLabel('title_emperor')).toContain('NPCs & Warband');
  });

  it('scales NPC and Warband command capacities based on equipped King and Hero titles', () => {
    const g = new Game(null, { seed: 21, mode: 'story' });

    expect(g.titles.canCommandNpcs()).toBe(false);
    expect(g.titles.canCommandMercenaries()).toBe(false);
    expect(g.titles.npcCommandCap()).toBe(0);
    expect(g.titles.allyCommandCap()).toBe(0);

    // Unlocking without equipping does not grant active command authority
    g.titles.unlock('title_king');
    expect(g.titles.hasUnlockedAuthority('king')).toBe(true);
    expect(g.titles.canCommandNpcs()).toBe(false);

    // Equipping King grants cap 4 NPCs
    g.titles.equip('title_king');
    expect(g.titles.canCommandNpcs()).toBe(true);
    expect(g.titles.npcCommandCap()).toBe(4);

    // Upgrading to High King raises cap to 6
    g.titles.unlock('title_high_king');
    g.titles.equip('title_high_king');
    expect(g.titles.npcCommandCap()).toBe(6);

    // Equipping Hero grants cap 3 Mercenaries/Adventurers; Grand Hero raises cap to 5
    g.titles.unlock('title_hero');
    g.titles.equip('title_hero');
    expect(g.titles.canCommandMercenaries()).toBe(true);
    expect(g.titles.allyCommandCap()).toBe(3);

    g.titles.unlock('title_grand_hero');
    g.titles.equip('title_grand_hero');
    expect(g.titles.allyCommandCap()).toBe(5);
  });
});

describe('King Command Authority — Commanding NPCs', () => {
  it('gates NPC commands behind the King title and lets a King recruit, order, fight, and dismiss NPCs', () => {
    const g = new Game(null, { seed: 33, mode: 'story' });
    const p = g.player;
    const npc = {
      id: 'v:test:1',
      name: 'Bram',
      role: 'guard',
      guard: true,
      village: 'Oakhaven',
      place: 'v:test',
      home: { x: p.x + 2, z: p.z },
      x: p.x + 2,
      y: p.y,
      z: p.z,
      dir: 0,
      hp: 20,
      maxHp: 20,
      hit: 6,
      cool: 0,
      swing: 0,
    };
    const hesper = {
      id: 'camp:hesper',
      name: 'Hesper',
      role: 'wanderer',
      calm: true,
      x: p.x + 1,
      y: p.y,
      z: p.z,
      hp: 6,
    };
    g.villagers.list.push(npc, hesper);

    // Without King title: rejected
    expect(g.command.recruitNpc(npc)).toBe(false);
    expect(g.command.orderNpcs('follow')).toBe(false);

    // Equip King title
    g.titles.unlock('title_king');
    g.titles.equip('title_king');

    // Sacred story NPC (Hesper) cannot be recruited
    expect(g.command.recruitNpc(hesper)).toBe(false);

    // Eligible guard NPC is recruited
    expect(g.command.recruitNpc(npc)).toBe(true);
    expect(npc.commanded).toBe(true);
    expect(g.command.commandedNpcs.length).toBe(1);

    // Issue Attack order against a nearby enemy and tick combat
    const foe = g.spawnEnemy(p.x + 3, p.z, 'gloomling');
    const startHp = foe.hp;
    expect(g.command.orderNpcs('attack', foe)).toBe(true);
    expect(g.command.stats.npcCommands).toBe(1);

    for (let i = 0; i < 15; i++) {
      g.command.tickNpc(npc, 0.25);
    }
    expect(foe.hp).toBeLessThan(startHp);

    // Issue Guard order and then Dismiss
    expect(g.command.orderNpcs('guard')).toBe(true);
    expect(npc.commandOrder).toBe('guard');
    expect(g.command.dismissAllNpcs()).toBe(1);
    expect(npc.commanded).toBe(false);
    expect(g.command.commandedNpcs.length).toBe(0);
  });
});

describe('Hero Command Authority — Commanding Mercenaries & Adventurers', () => {
  it('lets a Hero summon Mercenaries & Guild Adventurers, parley pursuers, fight enemies, and persist in saves', () => {
    const g = new Game(null, { seed: 44, mode: 'story' });
    const p = g.player;

    // Without Hero title: rejected
    expect(g.command.summonAlly('mercenary')).toBeNull();
    expect(g.command.orderAllies('attack')).toBe(false);

    // Equip Hero title
    g.titles.unlock('title_hero');
    g.titles.equip('title_hero');

    // Summon 1 Free-Company Mercenary and 1 Adventurers' Guild companion
    const merc = g.command.summonAlly('mercenary');
    const adv = g.command.summonAlly('guild');
    expect(merc).toBeTruthy();
    expect(merc.faction).toBe('mercenary');
    expect(adv).toBeTruthy();
    expect(adv.faction).toBe('guild');
    expect(g.command.allies.length).toBe(2);

    // Parley an active pursuing hunter (below Extreme Bounty) into our warband
    const pursuing = g.mercenaries.roster.find((h) => h.id !== merc.id && h.id !== adv.id);
    g.mercenaries.active.push({ ...pursuing, x: p.x + 5, y: p.y, z: p.z, hp: 50, maxHp: 50, lv: 20, hit: 5, speed: 3 });
    const swayed = g.command.recruitAlly(pursuing.id);
    expect(swayed).toBeTruthy();
    expect(g.mercenaries.active.some((h) => h.id === pursuing.id)).toBe(false);
    expect(g.command.allies.length).toBe(3);

    // Cap enforcement at 3 for base Hero title
    expect(g.command.summonAlly('mercenary')).toBeNull();

    // Order Warband to Attack a nearby enemy
    const foe = g.spawnEnemy(p.x + 4, p.z, 'brute');
    const startHp = foe.hp;
    expect(g.command.orderAllies('attack', foe)).toBe(true);
    for (let i = 0; i < 20; i++) {
      g.command.tick(0.25);
    }
    expect(foe.hp).toBeLessThan(startHp);

    // Save & load preserves allied warband and stats
    const save = g.serialize();
    const loaded = new Game(save);
    expect(loaded.command.allies.length).toBe(3);
    expect(loaded.command.stats.alliesRecruited).toBe(3);
    expect(loaded.command.allyOrder).toBe('attack');
  });
});

describe('Story Quest Integration — Path of the Sovereign & Hero', () => {
  it('embeds Hero & King titles and commands into Hesper story dialogue and the 6-step Sovereign questline', () => {
    expect(QUESTLINE_BY_ID.sovereign).toBeDefined();
    expect(QUESTLINE_BY_ID.sovereign.steps.length).toBe(6);
    expect(ENDING.some((line) => line.includes('Hero') && line.includes('King'))).toBe(true);
    expect(ENDING.at(-1)).toContain('{country}');

    const g = new Game(null, { seed: 55, mode: 'story' });

    // Completing Hesper's Prologue unlocks Voice of the Crown and satisfies Sovereign Step 1
    g.story.finish();
    expect(g.titles.has('title_peacemaker')).toBe(true);
    expect(g.questlines.ready('sovereign')).toBe(true);
    expect(g.questlines.claim('sovereign')).toBe(true);
    expect(g.titles.has('title_adventurer')).toBe(true);

    // Step 2: Trial of the Hero (10 kills) -> unlocks & auto-equips Hero title
    g.journal.slain.gloomling = 10;
    expect(g.questlines.ready('sovereign')).toBe(true);
    expect(g.questlines.claim('sovereign')).toBe(true);
    expect(g.titles.has('title_hero')).toBe(true);
    expect(g.titles.isEquipped('title_hero')).toBe(true);
    expect(g.command.canCommandAllies).toBe(true);

    // Step 3: Banner of the Warband (recruit ally + issue warband order)
    expect(g.command.summonAlly('mercenary')).toBeTruthy();
    expect(g.command.orderAllies('follow')).toBe(true);
    expect(g.questlines.ready('sovereign')).toBe(true);
    expect(g.questlines.claim('sovereign')).toBe(true);
    expect(g.titles.has('title_commander')).toBe(true);

    // Step 4: Claim to the Crown (5 quests done) -> unlocks & auto-equips King title
    g.guild.done = 5;
    expect(g.questlines.ready('sovereign')).toBe(true);
    expect(g.questlines.claim('sovereign')).toBe(true);
    expect(g.titles.has('title_king')).toBe(true);
    expect(g.titles.isEquipped('title_king')).toBe(true);
    expect(g.command.canCommandNpcs).toBe(true);

    // Step 5: Decree of the King (recruit NPC + issue royal decree)
    const villager = {
      id: 'v:story:1',
      name: 'Ada',
      role: 'smith',
      guard: false,
      village: 'Glenbrook',
      place: 'v:story',
      home: { x: g.player.x + 2, z: g.player.z },
      x: g.player.x + 2,
      y: g.player.y,
      z: g.player.z,
      hp: 6,
      maxHp: 6,
      dir: 0,
      cool: 0,
      swing: 0,
    };
    g.villagers.list.push(villager);
    expect(g.command.recruitNpc(villager)).toBe(true);
    expect(g.command.orderNpcs('guard')).toBe(true);
    expect(g.questlines.ready('sovereign')).toBe(true);
    expect(g.questlines.claim('sovereign')).toBe(true);
    expect(g.titles.has('title_protector')).toBe(true);

    // Step 6: Unite the Realm (4 Seals while holding Hero & King) -> unlocks Savior of Emberglade
    g.twelve.taken.push('dragon', 'phoenix', 'kraken', 'hydra');
    expect(g.questlines.ready('sovereign')).toBe(true);
    expect(g.questlines.claim('sovereign')).toBe(true);
    expect(g.titles.has('title_world_saver')).toBe(true);
    expect(g.titles.isEquipped('title_world_saver')).toBe(true);
    expect(g.titles.npcCommandCap()).toBe(6);
    expect(g.titles.allyCommandCap()).toBe(5);

    // Gathering all 12 Seals unlocks Seal-Bearer and Emperor of the Glade via checkTitleUnlocks
    g.twelve.done = true;
    checkTitleUnlocks(g);
    expect(g.titles.has('title_seal_bearer')).toBe(true);
    expect(g.titles.has('title_emperor')).toBe(true);
  });
});

describe('Title Stat Rebalance & Skill Tree Elements', () => {
  it('scales Legendary and Mythical title bonuses dramatically higher than Common/Uncommon/Rare', () => {
    const sumStats = (id) => Object.values(TITLES[id].stats).reduce((a, b) => a + b, 0);
    expect(TITLE_TIER_MULTIPLIER.legendary).toBeGreaterThanOrEqual(5);
    expect(TITLE_TIER_MULTIPLIER.mythical).toBeGreaterThan(TITLE_TIER_MULTIPLIER.legendary);
    // Legendary titles vastly outweigh Common/Uncommon/Rare titles
    expect(sumStats('title_hero')).toBeGreaterThanOrEqual(60);
    expect(sumStats('title_king')).toBeGreaterThanOrEqual(60);
    expect(sumStats('legendary_roc')).toBeGreaterThanOrEqual(20);
    expect(sumStats('legendary_roc')).toBeGreaterThan(sumStats('slay_gloomling_1') * 10);
    expect(sumStats('title_emperor')).toBeGreaterThan(sumStats('title_hero') * 3);
  });

  it('assigns valid elemental affinities to every skill across all branches and arts', () => {
    for (const node of ALL_SKILL_NODES) {
      const el = skillElement(node);
      expect(SKILL_ELEMENTS[el], `invalid element ${el} for ${node.id}`).toBeDefined();
    }
    expect(skillElement('fireball')).toBe('fire');
    expect(skillElement('meteor_call')).toBe('fire');
    expect(skillElement('frost_nova')).toBe('frost');
    expect(skillElement('blizzard')).toBe('frost');
    expect(skillElement('chain_lightning')).toBe('lightning');
    expect(skillElement('thunder_call')).toBe('lightning');
    expect(skillElement('earthsplitter')).toBe('earth');
    expect(skillElement('starfall')).toBe('arcane');
    expect(skillElement('conquerors_haki')).toBe('will');
    expect(skillElement('whirlwind')).toBe('physical');
    expect(skillElement('mend')).toBe('nature');
  });
});
