/**
 * @fileoverview Unit and integration tests for enhanced Skill Bar Loadout helpers and
 * cross-device Cloud Sync reconciliation (`src/game/persistence/cloud-sync.js`).
 *
 * ## How
 * - Tests `Progress.swapSlots`, `Progress.learnedActives`, `Progress.autoFillBar`,
 *   `Progress.clearBar`, and the corresponding `Game` event-emitting wrappers (`assignSkill`,
 *   `swapSkillSlots`, `autoFillSkillBar`, `clearSkillBar`).
 * - Tests `planSlotSync`, `cloudTimestamp`, `extractPreferences`, `applyPreferences`, and
 *   `applySyncedArrangements` across fresh-device logins, newer DB pulls, offline local pushes,
 *   clock skew tolerance, and different-seed conflicts.
 *
 * ## Why
 * - Verifies that skill slot management is intuitive, duplicate-free, and persists cleanly across
 *   reloads and multiple devices signed into the same account.
 *
 * ## Benefits
 * - Guarantees zero regressions in cross-device auto-sync and prevents stale devices from
 *   overwriting newer cloud arrangements.
 *
 * @module tests/skill-loadout-sync.test
 */

import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { SKILL_SLOTS } from '../../src/game/progression/skilltree.js';
import { TITLES, MAX_EQUIPPED_TITLES } from '../../src/game/progression/titles.js';
import {
  SYNC_SKEW_MS,
  PROGRESS_SYNC_EVENTS,
  cloudSyncDelayFor,
  localTimestamp,
  cloudTimestamp,
  saveProgress,
  hasHigherRemoteProgress,
  initialFrontDoorScreen,
  planSlotSync,
  extractPreferences,
  applyPreferences,
  applySyncedArrangements,
} from '../../src/game/persistence/cloud-sync.js';

describe('enhanced skill bar loadout management', () => {
  const highLevelGame = (seed = 11) => {
    const g = new Game({ seed });
    g.progress.level = 100;
    return g;
  };

  it('lists all learned active skills across regular branches, invocations, rank arts, and EX arts', () => {
    const g = highLevelGame();
    g.learnSkill('dash');
    g.progress.setUnlockedInvocations(['armament_haki']);
    g.progress.grant('EX');

    const ids = g.progress.learnedActives().map((n) => n.id);
    expect(ids).toContain('dash');
    expect(ids).toContain('armament_haki');
    expect(ids).toContain('s_heaven_slash');
    expect(ids).toContain('ex_decree');
    expect(ids).not.toContain('ex_sovereign'); // passive EX art excluded
  });

  it('swaps slots cleanly (including moving a skill into an empty slot) and emits skillbar events', () => {
    const g = highLevelGame();
    const events = [];
    g.on((type, data) => { if (type === 'skillbar') events.push(data); });

    g.learnSkill('dash'); // auto-placed on slot 0
    g.learnSkill('thunder_call'); // auto-placed on slot 1
    expect(g.progress.bar[0]).toBe('dash');
    expect(g.progress.bar[1]).toBe('thunder_call');

    // Move slot 0 into empty slot 4
    expect(g.swapSkillSlots(0, 4)).toBe(true);
    expect(g.progress.bar[0]).toBe(null);
    expect(g.progress.bar[4]).toBe('dash');

    // Swap two filled slots (1 and 4)
    expect(g.swapSkillSlots(1, 4)).toBe(true);
    expect(g.progress.bar[1]).toBe('dash');
    expect(g.progress.bar[4]).toBe('thunder_call');

    // No-op swaps (same slot or two empty slots) return false and emit nothing
    const before = events.length;
    expect(g.swapSkillSlots(2, 2)).toBe(false);
    expect(g.swapSkillSlots(2, 3)).toBe(false);
    expect(events.length).toBe(before);

    // Persists through serialize/reload
    const reloaded = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(reloaded.progress.bar[1]).toBe('dash');
    expect(reloaded.progress.bar[4]).toBe('thunder_call');
  });

  it('supports one-click Auto-fill (non-destructive) and Clear Bar with skillbar events', () => {
    const g = highLevelGame();
    const events = [];
    g.on((type, data) => { if (type === 'skillbar') events.push(data); });

    g.learnSkill('dash');
    g.learnSkill('thunder_call');
    g.learnSkill('meteor_call');
    g.progress.grant('EX'); // unlocks S/SS/SSS/EX actives too

    // Clear the bar and pin dash to slot 8
    expect(g.clearSkillBar()).toBe(3);
    expect(g.progress.bar.every((s) => s === null)).toBe(true);
    expect(g.assignSkill(8, 'dash')).toBe(true);

    // Auto-fill populates the 8 empty slots without displacing slot 8
    const filled = g.autoFillSkillBar();
    expect(filled).toBe(SKILL_SLOTS - 1);
    expect(g.progress.bar[8]).toBe('dash');
    expect(new Set(g.progress.bar.filter(Boolean)).size).toBe(SKILL_SLOTS);
    expect(events.map((e) => e.action)).toEqual(['clear', 'assign', 'autofill']);
  });
});

describe('cross-device cloud sync planner & live arrangement sync', () => {
  it('pulls automatically on a fresh device (empty local slot)', () => {
    const plan = planSlotSync({
      localSave: null,
      cloudRow: { data: { seed: 42, savedAt: 5000 }, updated_at: '2026-12-01T00:00:05.000Z' },
    });
    expect(plan.action).toBe('pull');
    expect(plan.reason).toBe('remote-only');
  });

  it('pushes automatically when only the local device has a world', () => {
    const plan = planSlotSync({
      localSave: { seed: 42, savedAt: 5000 },
      cloudRow: null,
    });
    expect(plan.action).toBe('push');
    expect(plan.reason).toBe('local-only');
  });

  it('pulls automatically when the same world has newer arrangements in the cloud DB', () => {
    const older = Date.parse('2026-12-01T01:00:00.000Z');
    const newer = older + 15000;
    const plan = planSlotSync({
      localSave: { seed: 99, savedAt: older },
      cloudRow: { data: { seed: 99, savedAt: newer }, updated_at: new Date(newer).toISOString() },
    });
    expect(plan.action).toBe('pull');
    expect(plan.reason).toBe('remote-newer');
  });

  it('pulls automatically when a legacy local save has no savedAt timestamp and cloud has one', () => {
    const remoteTs = Date.parse('2026-12-01T02:00:00.000Z');
    const plan = planSlotSync({
      localSave: { seed: 99 }, // legacy save without savedAt
      cloudRow: { data: { seed: 99 }, updated_at: new Date(remoteTs).toISOString() },
    });
    expect(localTimestamp({ seed: 99 })).toBe(0);
    expect(cloudTimestamp({ data: { seed: 99 }, updated_at: new Date(remoteTs).toISOString() })).toBe(remoteTs);
    expect(plan.action).toBe('pull');
    expect(plan.reason).toBe('remote-newer');
  });

  it('pushes when the local device has newer offline progress on the same world', () => {
    const base = Date.parse('2026-12-01T03:00:00.000Z');
    const plan = planSlotSync({
      localSave: { seed: 99, savedAt: base + 12000 },
      cloudRow: { data: { seed: 99, savedAt: base }, updated_at: new Date(base).toISOString() },
    });
    expect(plan.action).toBe('push');
    expect(plan.reason).toBe('local-newer');
  });

  it('treats timestamps within SYNC_SKEW_MS as already in sync (prevents reload loops)', () => {
    const base = Date.parse('2026-12-01T04:00:00.000Z');
    const plan = planSlotSync({
      localSave: { seed: 99, savedAt: base },
      cloudRow: { data: { seed: 99, savedAt: base + SYNC_SKEW_MS - 100 }, updated_at: new Date(base).toISOString() },
    });
    expect(plan.action).toBe('noop');
    expect(plan.reason).toBe('in-sync');
  });

  it('flags a conflict only when both devices hold genuinely different worlds (different seeds)', () => {
    const base = Date.parse('2026-12-01T05:00:00.000Z');
    const plan = planSlotSync({
      localSave: { seed: 101, savedAt: base },
      cloudRow: { data: { seed: 202, savedAt: base + 5000 }, updated_at: new Date(base + 5000).toISOString() },
    });
    expect(plan.action).toBe('conflict');
    expect(plan.reason).toBe('different-seed');
  });

  it('guards against progress regression when a stale lower-level local save has a newer timestamp than the server save', () => {
    const base = Date.parse('2026-12-01T05:30:00.000Z');
    // Device B has Level 31, Day 37 stamped MORE recently than Device A's Level 261, Day 120 on the same seed
    const plan = planSlotSync({
      localSave: { seed: 77, day: 37, progress: { level: 31 }, savedAt: base + 60000 },
      cloudRow: {
        day: 120,
        level: 261,
        data: { seed: 77, day: 120, progress: { level: 261 }, savedAt: base },
        updated_at: new Date(base).toISOString(),
      },
    });
    expect(plan.action).toBe('conflict');
    expect(plan.reason).toBe('remote-higher-progress');
    expect(saveProgress({ day: 37, progress: { level: 31 } })).toMatchObject({ level: 31, day: 37 });
    expect(saveProgress({ day: 120, progress: { level: 261 } }, { day: 120, level: 261 })).toMatchObject({ level: 261, day: 120 });

    // Legitimate newer local progress with equal or higher level & day still auto-pushes
    const legitPush = planSlotSync({
      localSave: { seed: 77, day: 120, progress: { level: 261 }, savedAt: base + 60000 },
      cloudRow: {
        day: 120,
        level: 261,
        data: { seed: 77, day: 120, progress: { level: 261 }, savedAt: base },
        updated_at: new Date(base).toISOString(),
      },
    });
    expect(legitPush.action).toBe('push');
    expect(legitPush.reason).toBe('local-newer');
  });

  it('tracks and persists building, crafting, mining, enhancing, and monster-slaying progress across saves and protects them during sync', () => {
    const g = new Game({ seed: 88 });
    g.record('place:wood_wall', 3);
    g.record('build:cart', 1);
    g.record('craft:stone_sword', 2);
    g.record('dig', 4);
    g.record('enhance', 1);
    g.journal.slain.slime = 5;
    g.stats.slain += 5;

    const saved = JSON.parse(JSON.stringify(g.serialize()));
    expect(saved.stats).toEqual({ built: 4, crafted: 2, mined: 4, slain: 5, enhanced: 1 });

    const reloaded = new Game(saved);
    expect(reloaded.stats).toEqual({ built: 4, crafted: 2, mined: 4, slain: 5, enhanced: 1 });
    expect(reloaded.serialize()).toEqual(g.serialize());

    // Even at the exact same Level & Day, higher server building/crafting/slaying progress is never overwritten
    const base = Date.parse('2026-12-01T06:00:00.000Z');
    const localOlderWork = { seed: 88, day: 10, progress: { level: 20, xp: 50 }, stats: { built: 4, crafted: 2, mined: 4, slain: 5, enhanced: 1 }, savedAt: base + 60000 };
    const cloudMoreWork = {
      day: 10,
      level: 20,
      data: { seed: 88, day: 10, progress: { level: 20, xp: 50 }, stats: { built: 12, crafted: 6, mined: 4, slain: 18, enhanced: 1 }, savedAt: base },
      updated_at: new Date(base).toISOString(),
    };
    expect(hasHigherRemoteProgress(saveProgress(localOlderWork), saveProgress(cloudMoreWork.data, cloudMoreWork))).toBe(true);
    expect(planSlotSync({ localSave: localOlderWork, cloudRow: cloudMoreWork }).action).toBe('conflict');

    // Progress sync event set covers building, crafting, slaying, leveling, quests, guild, dungeons, and titles
    for (const ev of ['built', 'break', 'inv', 'record', 'enemygone', 'journal', 'levelup', 'progress', 'quest', 'guild', 'dungeon_cleared', 'skillbar', 'title']) {
      expect(PROGRESS_SYNC_EVENTS.has(ev)).toBe(true);
    }
    expect(cloudSyncDelayFor('levelup')).toBe(800);
    expect(cloudSyncDelayFor('built')).toBe(2000);
    expect(cloudSyncDelayFor('enemygone')).toBe(2000);
  });

  it('chooses the right startup FrontDoor screen so unauthenticated players are always asked to log in', () => {
    expect(initialFrontDoorScreen({ cloudEnabled: false, cloudAccount: null, cloudSettled: false })).toBe('title');
    expect(initialFrontDoorScreen({ cloudEnabled: true, cloudAccount: null, cloudSettled: false })).toBe('syncing');
    expect(initialFrontDoorScreen({ cloudEnabled: true, cloudAccount: null, cloudSettled: true })).toBe('account');
    expect(initialFrontDoorScreen({ cloudEnabled: true, cloudAccount: 'Sorrel', cloudSettled: true })).toBe('title');
  });

  it('round-trips UI arrangement preferences (skillDigits and titleView)', () => {
    const deviceA = { skillDigits: true, titleView: { filter: 'equipped', search: 'dragon' } };
    const packed = { preferences: extractPreferences(deviceA) };

    const deviceB = { skillDigits: false, titleView: { filter: 'all', search: '' } };
    let persisted = 0;
    expect(applyPreferences(packed, deviceB, () => { persisted++; })).toBe(true);
    expect(deviceB.skillDigits).toBe(true);
    expect(deviceB.titleView).toEqual({ filter: 'equipped', search: 'dragon' });
    expect(persisted).toBe(1);

    // Re-applying identical preferences is a no-op
    expect(applyPreferences(packed, deviceB, () => { persisted++; })).toBe(false);
    expect(persisted).toBe(1);
  });

  it('applies synced skill bar and title arrangements live onto a running Game on the same world', () => {
    const deviceA = new Game({ seed: 55 });
    deviceA.progress.level = 100;
    deviceA.learnSkill('dash');
    deviceA.learnSkill('thunder_call');
    deviceA.assignSkill(5, 'dash');
    deviceA.assignSkill(2, 'thunder_call');
    for (const id of ['guild_f', 'guild_b', 'guild_ex']) deviceA.titles.unlock(id);
    deviceA.titles.equipAll(MAX_EQUIPPED_TITLES);
    deviceA.titles.selectDisplayTitle('guild_b');

    const cloudSnapshot = JSON.parse(JSON.stringify(deviceA.serialize()));

    // Device B started earlier on the same world with older skill bar & unordered titles
    const deviceB = new Game({ seed: 55 });
    deviceB.progress.level = 100;
    deviceB.learnSkill('dash');
    deviceB.learnSkill('thunder_call');
    deviceB.assignSkill(0, 'dash');
    deviceB.assignSkill(1, 'thunder_call');
    deviceB.titles.unlock('guild_f');
    deviceB.titles.equip('guild_f');

    const res = applySyncedArrangements(deviceB, cloudSnapshot);
    expect(res).toEqual({ changed: true, barChanged: true, titlesChanged: true });
    expect(deviceB.progress.bar[5]).toBe('dash');
    expect(deviceB.progress.bar[2]).toBe('thunder_call');
    expect(deviceB.progress.bar[0]).toBe(null);
    expect([...deviceB.titles.equipped]).toEqual([...deviceA.titles.equipped]);
    expect([...deviceB.titles.equipped].slice(0, 3)).toEqual(['guild_ex', 'guild_b', 'guild_f']);
    expect(deviceB.titles.selectedTitleId).toBe('guild_b');

    // Never mutates a different world (different seed)
    const otherWorld = new Game({ seed: 999 });
    expect(applySyncedArrangements(otherWorld, cloudSnapshot)).toEqual({ changed: false, barChanged: false, titlesChanged: false });
  });
});
