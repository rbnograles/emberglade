import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { Game } from '../../src/game/simulation/game.js';
import { summarise, summariseAccomplishments } from '../../src/game/simulation/summary.js';
import {
  ACCOMPLISHMENT_CATEGORIES,
  ACCOMPLISHMENT_MILESTONES,
  computeAccomplishmentScore,
  evaluateMilestones,
  extractAccomplishments,
  extractSaveAccomplishments,
  normalizeCloudRow,
  buildWorldLegends,
  mergeGlobalWithLocal,
  rankLeaderboardEntries,
} from '../../src/game/persistence/leaderboard.js';

describe('world leaderboard of accomplishments', () => {
  it('extracts baseline accomplishments cleanly from a fresh Game', () => {
    const game = new Game(null, { seed: 4242, character: { name: 'Wren', cls: 'warrior' } });
    const acc = extractAccomplishments(game, { slot: 1, userId: 'u-1', username: 'WrenAcct' });

    expect(acc.characterName).toBe('Wren');
    expect(acc.characterClass).toBe('warrior');
    expect(acc.username).toBe('WrenAcct');
    expect(acc.level).toBe(1);
    expect(acc.day).toBe(1);
    expect(acc.guildRank).toBe('F');
    expect(acc.sealsTaken).toBe(0);
    expect(acc.titanBound).toBe(false);
    expect(acc.badges).toEqual([]);
    expect(acc.score).toBeGreaterThan(0);
    expect(acc.isSelf).toBe(true);
    expect(acc.isLive).toBe(true);

    // Also verify summarise() legacy compatibility and summariseAccomplishments() on the same world
    game.progress.level = 35;
    game.day = 9;
    game.guild.rank = 'D';
    game.stats.built = 40;
    game.stats.crafted = 25;

    const legacy = summarise(game);
    expect(Object.keys(legacy).sort()).toEqual([
      'day', 'difficulty', 'finished', 'goals_done', 'keepers_found', 'keepers_restored', 'level', 'seed',
    ]);
    const full = summariseAccomplishments(game);
    expect(full).toMatchObject(legacy);
    expect(full.character_name).toBe('Wren');
    expect(full.guild_rank).toBe('D');
    expect(full.items_built).toBe(40);
    expect(full.items_crafted).toBe(25);
    expect(full.score).toBeGreaterThan(0);
    expect(Array.isArray(full.badges)).toBe(true);

    // Also verify deterministic World Legends on the same world
    game.finale.wardenBeaten = true;
    const legends1 = buildWorldLegends(game, 12);
    const legends2 = buildWorldLegends(game, 12);
    expect(legends1.length).toBeGreaterThan(5);
    expect(legends1[0].characterName).toBe('Oswin Lastlight');
    expect(legends1[0].defeated).toBe(true);
    expect(legends1.map((l) => [l.id, l.score])).toEqual(legends2.map((l) => [l.id, l.score]));
  });

  it('tracks endgame accomplishments and round-trips through game.serialize()', () => {
    const game = new Game(null, { seed: 7777, character: { name: 'Alden', cls: 'mage' } });
    game.progress.level = 550;
    game.day = 42;
    game.story.done = true;
    game.guild.rank = 'EX';
    game.guild.done = 64;
    game.quests.done = 20;
    game.goals.index = 18;
    for (const id of ['hearth', 'grove', 'shore', 'peak', 'frost', 'heat', 'deep', 'stone', 'marsh', 'steppe', 'ruin', 'spire']) {
      game.encounters.discovered.add(id);
      game.encounters.restored.add(id);
    }
    game.twelve.taken = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l'];
    game.twelve.slain = new Set(game.twelve.taken);
    game.finale.bound = true;
    game.dungeons.clears = Object.fromEntries(Array.from({ length: 22 }, (_, i) => [`d:${i}`, 1]));
    for (let i = 0; i < 12; i++) game.worldStory.liberated.add(`fortress:${i}`);
    game.colosseum.rank = 6;
    game.colosseum.totalWins = 25;
    game.mercenaries.kills = 28;
    game.stats.built = 300;
    game.stats.crafted = 260;
    game.stats.slain = 600;
    for (let i = 0; i < 10; i++) game.discoveredRegions.add(i);

    const live = extractAccomplishments(game, { slot: 2, userId: 'u-2', username: 'AldenAcct' });
    expect(live.badges).toContain('prologue_done');
    expect(live.badges).toContain('all_keepers');
    expect(live.badges).toContain('all_seals');
    expect(live.badges).toContain('titan_bound');
    expect(live.badges).toContain('guild_ex');
    expect(live.badges).toContain('dungeon_master');
    expect(live.badges).toContain('fortress_breaker');
    expect(live.badges).toContain('arena_champion');
    expect(live.badges).toContain('hunter_bane');
    expect(live.badges).toContain('ascendant');
    expect(live.badges).toContain('master_builder');

    const serialized = game.serialize();
    const fromSave = extractSaveAccomplishments(serialized, { slot: 2, userId: 'u-2', username: 'AldenAcct' });
    expect(fromSave).not.toBeNull();
    expect(fromSave.level).toBe(live.level);
    expect(fromSave.guildRank).toBe('EX');
    expect(fromSave.titanBound).toBe(true);
    expect(fromSave.dungeonsCleared).toBe(22);
    expect(fromSave.fortressesLiberated).toBe(12);
    expect(fromSave.colosseumRank).toBe(6);
    expect(fromSave.mercenariesBeaten).toBe(28);
    expect(fromSave.itemsBuilt).toBe(300);
    expect(fromSave.itemsCrafted).toBe(260);
    expect(fromSave.score).toBe(live.score);
  });

  it('computes strictly monotonic scores as accomplishments grow', () => {
    const base = {
      level: 10, day: 5, guildRank: 'F', guildRankIndex: 0,
      goalsDone: 3, keepersFound: 1, keepersRestored: 0, finished: false,
      sealsTaken: 0, titanBound: false, prologueDone: false,
      dungeonsCleared: 0, fortressesLiberated: 0, questsDone: 2,
      monstersSlain: 10, bossesSlain: 0, mercenariesBeaten: 0,
      colosseumWins: 0, colosseumRank: 0, titlesUnlocked: 1,
      regionsDiscovered: 1, itemsBuilt: 10, itemsCrafted: 10,
    };
    const s0 = computeAccomplishmentScore(base);
    const s1 = computeAccomplishmentScore({ ...base, level: 50, keepersRestored: 2 });
    const s2 = computeAccomplishmentScore({ ...base, level: 50, keepersRestored: 2, sealsTaken: 3, dungeonsCleared: 5 });
    const s3 = computeAccomplishmentScore({ ...base, level: 50, keepersRestored: 2, sealsTaken: 3, dungeonsCleared: 5, titanBound: true });

    expect(s1).toBeGreaterThan(s0);
    expect(s2).toBeGreaterThan(s1);
    expect(s3).toBeGreaterThan(s2);
  });

  it('normalizes both full RPC rows and legacy 8-column players rows safely', () => {
    const rpcRow = normalizeCloudRow({
      user_id: 'u-abc',
      slot: 1,
      username: 'Mira',
      character_name: 'Mira Starborn',
      character_class: 'ranger',
      guild_rank: 'S',
      level: 310,
      day: 29,
      seals_taken: 7,
      keepers_restored: 9,
      dungeons_cleared: 11,
      fortresses_liberated: 6,
      quests_done: 55,
      monsters_slain: 420,
      bosses_slain: 20,
      titan_bound: false,
      score: 9120,
      badges: ['prologue_done', 'guild_s', 'six_seals'],
    }, 'u-abc');

    expect(rpcRow.isSelf).toBe(true);
    expect(rpcRow.characterName).toBe('Mira Starborn');
    expect(rpcRow.username).toBe('Mira');
    expect(rpcRow.guildRank).toBe('S');
    expect(rpcRow.score).toBe(9120);
    expect(rpcRow.badges).toEqual(['prologue_done', 'guild_s', 'six_seals']);

    const legacyRow = normalizeCloudRow({
      user_id: 'u-xyz-9999',
      slot: 1,
      seed: 99,
      day: 14,
      level: 48,
      difficulty: 'normal',
      goals_done: 10,
      keepers_found: 4,
      keepers_restored: 2,
      finished: false,
    }, 'u-abc');

    expect(legacyRow.isSelf).toBe(false);
    expect(legacyRow.characterName).toMatch(/^Adventurer /);
    expect(legacyRow.guildRank).toBe('F');
    expect(legacyRow.score).toBeGreaterThan(0);
    expect(legacyRow.badges).toContain('first_keeper');
  });

  it('deduplicates cloud accounts and overrides with live local progress cleanly', () => {
    const cloudRows = [
      normalizeCloudRow({ user_id: 'u-1', slot: 1, username: 'HeroA', character_name: 'HeroA', level: 20, day: 5, score: 600 }, 'u-1'),
      normalizeCloudRow({ user_id: 'u-2', slot: 1, username: 'HeroB', character_name: 'HeroB', level: 80, day: 15, score: 2400 }, 'u-1'),
      normalizeCloudRow({ user_id: 'u-2', slot: 2, username: 'HeroB', character_name: 'HeroB Alt', level: 10, day: 2, score: 300 }, 'u-1'),
    ];
    const liveEntry = {
      ...cloudRows[0],
      level: 25,
      score: 950,
      isSelf: true,
      isLive: true,
    };

    const merged = mergeGlobalWithLocal({ cloudRows, liveEntry, hasCloud: true });
    expect(merged).toHaveLength(2);
    const self = merged.find((e) => e.userId === 'u-1');
    const rival = merged.find((e) => e.userId === 'u-2');
    expect(self.score).toBe(950);
    expect(self.isLive).toBe(true);
    expect(rival.characterName).toBe('HeroB');

    const ranked = rankLeaderboardEntries(merged, 'overall');
    expect(ranked.rows[0].userId).toBe('u-2');
    expect(ranked.rows[1].userId).toBe('u-1');
    expect(ranked.selfRank).toBe(2);
  });

  it('ranks entries cleanly across every accomplishment category', () => {
    const a = normalizeCloudRow({ user_id: 'a', slot: 1, character_name: 'BossHunter', level: 120, day: 20, seals_taken: 12, titan_bound: true, keepers_restored: 12, bosses_slain: 30 }, null);
    const b = normalizeCloudRow({ user_id: 'b', slot: 1, character_name: 'MasterBuilder', level: 40, day: 90, items_built: 1500, items_crafted: 1400, regions_discovered: 12, keepers_found: 10 }, null);
    const c = normalizeCloudRow({ user_id: 'c', slot: 1, character_name: 'DungeonRunner', level: 200, day: 12, dungeons_cleared: 30, fortresses_liberated: 15, monsters_slain: 4000, colosseum_wins: 40, guild_rank: 'EX', quests_done: 120 }, null);

    for (const cat of ACCOMPLISHMENT_CATEGORIES) {
      const res = rankLeaderboardEntries([a, b, c], cat.id);
      expect(res.rows).toHaveLength(3);
      expect(res.rows[0].rank).toBe(1);
      expect(res.rows[0].metricValue).toBeGreaterThanOrEqual(res.rows[1].metricValue);
      expect(res.rows[1].metricValue).toBeGreaterThanOrEqual(res.rows[2].metricValue);
    }

    expect(rankLeaderboardEntries([a, b, c], 'bosses').rows[0].characterName).toBe('BossHunter');
    expect(rankLeaderboardEntries([a, b, c], 'builder').rows[0].characterName).toBe('MasterBuilder');
    expect(rankLeaderboardEntries([a, b, c], 'dungeons').rows[0].characterName).toBe('DungeonRunner');
    expect(rankLeaderboardEntries([a, b, c], 'level').rows[0].characterName).toBe('DungeonRunner');
  });

  it('evaluates all 18 milestones with valid progress percentages', () => {
    const zero = evaluateMilestones({
      level: 1, day: 1, guildRank: 'F', guildRankIndex: 0,
      goalsDone: 0, keepersFound: 0, keepersRestored: 0, finished: false,
      sealsTaken: 0, titanBound: false, prologueDone: false,
      dungeonsCleared: 0, fortressesLiberated: 0, questsDone: 0,
      monstersSlain: 0, bossesSlain: 0, mercenariesBeaten: 0,
      colosseumWins: 0, colosseumRank: 0, titlesUnlocked: 0,
      regionsDiscovered: 0, itemsBuilt: 0, itemsCrafted: 0,
    });
    expect(zero).toHaveLength(ACCOMPLISHMENT_MILESTONES.length);
    expect(zero.every((m) => m.earned === false && m.pct >= 0 && m.pct <= 1)).toBe(true);
  });

  it('wires the top-right daybar trophy button, modal root, CSS, and Supabase SQL', () => {
    const html = readFileSync('index.html', 'utf8');
    expect(html).toContain('id="btn-leaderboard"');
    expect(html).toContain('id="leaderboard"');
    expect(html).toContain('/src/ui/rankings/leaderboard.css');
    expect(html).toMatch(/class="daybar"[\s\S]*id="day"[\s\S]*id="btn-leaderboard"[\s\S]*id="btn-view"/);

    const sql = readFileSync('supabase/leaderboard.sql', 'utf8');
    expect(sql).toContain('get_world_leaderboard');
    expect(sql).toContain('alter table public.players add column if not exists score');
    expect(sql).toContain('grant execute on function public.get_world_leaderboard');
  });

  it('lists every player: an account with no world yet, and a guest, are rows too', () => {
    const noWorld = normalizeCloudRow({ user_id: 'u-9', slot: 1, username: 'NewHero', has_world: false, is_guest: false }, 'u-1');
    expect(noWorld.hasWorld).toBe(false);
    expect(noWorld.isGuest).toBe(false);
    expect(noWorld.characterName).toBe('NewHero');
    expect(noWorld.level).toBe(1);

    const guest = normalizeCloudRow({ user_id: 'u-8', slot: 2, character_name: 'Drifter', level: 12, is_guest: true, has_world: true }, 'u-1');
    expect(guest.isGuest).toBe(true);
    expect(guest.hasWorld).toBe(true);

    // a row from the plain players table carries neither flag: it is a world, and not marked a guest
    const legacy = normalizeCloudRow({ user_id: 'u-7', slot: 1, level: 5, day: 3 }, 'u-1');
    expect(legacy.hasWorld).toBe(true);
    expect(legacy.isGuest).toBe(false);

    const ranked = rankLeaderboardEntries(mergeGlobalWithLocal({ cloudRows: [noWorld, guest, legacy], hasCloud: true }), 'overall');
    expect(ranked.total).toBe(3);

    const sql = readFileSync('supabase/leaderboard.sql', 'utf8');
    expect(sql).toContain('drop function if exists public.get_world_leaderboard(integer, text);');
    expect(sql).toContain('select a.owner_id as person from public.accounts a');
    expect(sql).toContain('is_guest boolean');
    expect(sql).toContain('has_world boolean');
    // the function must never hand out an email or a password hash
    expect(sql).not.toMatch(/u\.email|pass_hash/);

    const cloudSrc = readFileSync('src/core/cloud.js', 'utf8');
    expect(cloudSrc).toContain("limit = 1000");
    expect(cloudSrc).not.toContain('Math.min(limit * 2, 150)');
    const css = readFileSync('src/ui/rankings/leaderboard.css', 'utf8');
    expect(css).toContain('@media (max-height: 560px) and (min-width: 560px)');
  });
});
