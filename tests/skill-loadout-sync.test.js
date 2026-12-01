/**
 * @fileoverview Unit and integration tests for enhanced Skill Bar Loadout helpers and
 * cross-device Cloud Sync reconciliation (`src/game/cloud-sync.js`).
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
import { Game } from '../src/game/game.js';
import { SKILL_SLOTS } from '../src/game/skilltree.js';
import { TITLES, MAX_EQUIPPED_TITLES } from '../src/game/titles.js';
import {
  SYNC_SKEW_MS,
  localTimestamp,
  cloudTimestamp,
  planSlotSync,
  extractPreferences,
  applyPreferences,
  applySyncedArrangements,
} from '../src/game/cloud-sync.js';

describe('enhanced skill bar loadout management', () => {
  const highLevelGame = (seed = 11) => {
    const g = new Game({ seed });
    g.progress.level = 100;
    return g;
  };

  it('lists all learned active skills across regular branches, invocations, rank arts, and EX arts', () => {
    const g = highLevelGame();
    g.learnSkill('dash');
    g.learnSkill('armament_haki');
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
    g.learnSkill('armament_haki'); // auto-placed on slot 1
    expect(g.progress.bar[0]).toBe('dash');
    expect(g.progress.bar[1]).toBe('armament_haki');

    // Move slot 0 into empty slot 4
    expect(g.swapSkillSlots(0, 4)).toBe(true);
    expect(g.progress.bar[0]).toBe(null);
    expect(g.progress.bar[4]).toBe('dash');

    // Swap two filled slots (1 and 4)
    expect(g.swapSkillSlots(1, 4)).toBe(true);
    expect(g.progress.bar[1]).toBe('dash');
    expect(g.progress.bar[4]).toBe('armament_haki');

    // No-op swaps (same slot or two empty slots) return false and emit nothing
    const before = events.length;
    expect(g.swapSkillSlots(2, 2)).toBe(false);
    expect(g.swapSkillSlots(2, 3)).toBe(false);
    expect(events.length).toBe(before);

    // Persists through serialize/reload
    const reloaded = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(reloaded.progress.bar[1]).toBe('dash');
    expect(reloaded.progress.bar[4]).toBe('armament_haki');
  });

  it('supports one-click Auto-fill (non-destructive) and Clear Bar with skillbar events', () => {
    const g = highLevelGame();
    const events = [];
    g.on((type, data) => { if (type === 'skillbar') events.push(data); });

    g.learnSkill('dash');
    g.learnSkill('armament_haki');
    g.learnSkill('conquerors_haki');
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
    deviceA.learnSkill('armament_haki');
    deviceA.assignSkill(5, 'dash');
    deviceA.assignSkill(2, 'armament_haki');
    for (const id of ['guild_f', 'guild_b', 'guild_ex']) deviceA.titles.unlock(id);
    deviceA.titles.equipAll(MAX_EQUIPPED_TITLES);
    deviceA.titles.selectDisplayTitle('guild_b');

    const cloudSnapshot = JSON.parse(JSON.stringify(deviceA.serialize()));

    // Device B started earlier on the same world with older skill bar & unordered titles
    const deviceB = new Game({ seed: 55 });
    deviceB.progress.level = 100;
    deviceB.learnSkill('dash');
    deviceB.learnSkill('armament_haki');
    deviceB.assignSkill(0, 'dash');
    deviceB.assignSkill(1, 'armament_haki');
    deviceB.titles.unlock('guild_f');
    deviceB.titles.equip('guild_f');

    const res = applySyncedArrangements(deviceB, cloudSnapshot);
    expect(res).toEqual({ changed: true, barChanged: true, titlesChanged: true });
    expect(deviceB.progress.bar[5]).toBe('dash');
    expect(deviceB.progress.bar[2]).toBe('armament_haki');
    expect(deviceB.progress.bar[0]).toBe(null);
    expect([...deviceB.titles.equipped]).toEqual([...deviceA.titles.equipped]);
    expect([...deviceB.titles.equipped].slice(0, 3)).toEqual(['guild_ex', 'guild_b', 'guild_f']);
    expect(deviceB.titles.selectedTitleId).toBe('guild_b');

    // Never mutates a different world (different seed)
    const otherWorld = new Game({ seed: 999 });
    expect(applySyncedArrangements(otherWorld, cloudSnapshot)).toEqual({ changed: false, barChanged: false, titlesChanged: false });
  });
});
