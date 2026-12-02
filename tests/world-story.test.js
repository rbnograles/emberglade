import { describe, it, expect } from 'vitest';
import { Game } from '../src/game/game.js';
import { OBJECTS } from '../src/world/objects.js';
import { buildModels } from '../src/render/models.js';
import { FORTRESS_SPECS, FORTRESS_LAYOUT_VERSION, planFortresses } from '../src/world/fortresses.js';
import { WORLD_STORY_GUIDE_ID, HESPER_MILESTONES } from '../src/game/world-story.js';

describe('World-Scale 3D Fortresses (world/fortresses.js)', () => {
  it('places all 48 continental fortresses across all 12 sectors without clustering near origin', { timeout: 30000 }, () => {
    const g = new Game(null, { seed: 42, mode: 'story' });
    const forts = [...g.gen.fortresses.values()];
    expect(forts.length).toBe(48);

    const sectors = new Set(forts.map((f) => f.sector));
    expect(sectors.size).toBe(12);

    // each stands in the country of its own tier: a region whose tier is the fortress's biome
    for (const f of forts) expect(g.gen.regionAt(f.x, f.z).tier, f.key).toBe(f.biome);

    // Every fortress has real walkable 3D structure tiles including open gate, banner, and treasure
    for (const f of forts) {
      expect(f.cells.size).toBeGreaterThan(100);
      const objs = [...f.cells.values()].map((c) => c.obj?.t).filter(Boolean);
      expect(objs).toContain('great_arch');
      expect(objs).toContain('fortress_banner');
      expect(objs.some((t) => t === 'treasure_chest' || t === 'royal_hoard')).toBe(true);
      for (const t of objs) expect(OBJECTS[t], t).toBeTruthy();
    }
  });

  it('provides 3D voxel sculptures for fortress_banner and watcher_cairn', () => {
    const models = buildModels();
    expect(models.get('fortress_banner')?.nv).toBeGreaterThan(0);
    expect(models.get('watcher_cairn')?.nv).toBeGreaterThan(0);
  });

  it('deterministically matches the same coordinates for the same seed and restores from saves', () => {
    const g1 = new Game(null, { seed: 7, mode: 'story' });
    const g2 = new Game(null, { seed: 7, mode: 'story' });
    const a = [...g1.gen.fortresses.values()].map((f) => [f.key, f.x, f.z]);
    const b = [...g2.gen.fortresses.values()].map((f) => [f.key, f.x, f.z]);
    expect(a).toEqual(b);

    const saved = JSON.parse(JSON.stringify(g1.serialize()));
    expect(saved.fortressLayoutVersion).toBe(FORTRESS_LAYOUT_VERSION);
    expect(saved.fortresses.length).toBe(48);
    const loaded = new Game(saved);
    expect([...loaded.gen.fortresses.values()].map((f) => [f.key, f.x, f.z])).toEqual(a);
  });
});

describe('180 World & Mercenary Story Quests connected to Hesper (game/world-story.js)', () => {
  it('generates 180 connected main & mercenary quests across 15 arcs with valid coordinates and Hesper links', () => {
    const g = new Game(null, { seed: 11, mode: 'story' });
    const ws = g.worldStory;
    expect(ws.arcs.length).toBe(15);
    expect(ws.totalCount).toBe(180);

    const mercQuests = ws.quests.filter((q) => q.isMerc);
    const fortQuests = ws.quests.filter((q) => q.kind === 'fortress');
    expect(mercQuests.length).toBe(36);
    expect(fortQuests.length).toBeGreaterThanOrEqual(48);

    for (const q of ws.quests) {
      expect(typeof q.title).toBe('string');
      expect(q.hesperLink.length).toBeGreaterThan(15);
      expect(Number.isFinite(q.x)).toBe(true);
      expect(Number.isFinite(q.z)).toBe(true);
      expect(q.reward.coins).toBeGreaterThan(0);
    }

    // Zoomed-out BigMap markers stay sparse and never dump all 180 quests on screen at once
    const zoomedOut = ws.mapMarks(0.08, 0, 0, 20000, 10000);
    expect(zoomedOut.length).toBeLessThanOrEqual(20);
  });

  it('wakes real 3D Fortress raiders + Warlord Captain, blocks early banner claim, and liberates Fortress on victory', () => {
    const g = new Game(null, { seed: 21, mode: 'story' });
    const ws = g.worldStory;
    const fort = g.gen.fortresses.get('fortress:0');
    expect(fort).toBeTruthy();
    expect(g.law.bountyLevel).toBe(0);

    // Move player to the fortress courtyard
    g.player.x = fort.x + 0.5;
    g.player.z = fort.z + 2.5;
    g.player.y = fort.h;
    ws.wait = 0;
    ws.tick(1);

    const defenders = g.mercenaries.active.filter((h) => h.fortressKey === fort.key);
    expect(defenders.length).toBe(fort.raiders + 1); // raiders + captain
    expect(g.mercenaries.desiredCount).toBe(0); // zero bounty required!

    // Banner is guarded until all defenders fall
    const coinsBefore = g.inv.count('coin');
    ws.useBanner(fort.key);
    expect(ws.liberated.has(fort.key)).toBe(false);
    expect(g.inv.count('coin')).toBe(coinsBefore);

    // Defeat all defenders via real woundMercenary combat pipeline
    for (const d of [...defenders]) {
      g.woundMercenary(d, d.maxHp + 500, 0, 0, { melee: true });
    }
    expect(g.mercenaries.active.filter((h) => h.fortressKey === fort.key).length).toBe(0);

    // Claim War Banner -> liberates fortress, awards payout, and completes linked raid quests
    expect(ws.useBanner(fort.key)).toBe(true);
    expect(ws.liberated.has(fort.key)).toBe(true);
    expect(g.inv.count('coin')).toBeGreaterThan(coinsBefore);
    const linked = ws.quests.filter((q) => q.kind === 'fortress' && q.fortressKey === fort.key);
    expect(linked.length).toBeGreaterThanOrEqual(1);
    for (const q of linked) expect(ws.completed.has(q.id)).toBe(true);

    // Verify Fortress Raid HUD banner & guide tracking
    const fHud = ws.fortressHud();
    expect(fHud).toMatchObject({ key: fort.key, liberated: true, remaining: 0 });
  });

  it('supports Mercenary Story duels, Hesper Milestones, Guide beam tracking, and save/load persistence', () => {
    const g = new Game(null, { seed: 33, mode: 'story' });
    const ws = g.worldStory;
    const mercQuest = ws.quests.find((q) => q.isMerc && q.kind === 'merc');
    expect(mercQuest).toBeTruthy();

    expect(ws.track(mercQuest.id)).toBe(true);
    expect(g.guide.id).toBe(WORLD_STORY_GUIDE_ID);
    expect(g.guide.mark?.x).toBe(mercQuest.x);

    // Move to the mercenary duel site and defeat them
    g.player.x = mercQuest.x;
    g.player.z = mercQuest.z;
    g.player.y = g.ground(mercQuest.x, mercQuest.z);
    ws.wait = 0;
    ws.tick(1);

    const duelist = g.mercenaries.active.find((h) => h.storyQuestId === mercQuest.id);
    expect(duelist).toBeTruthy();
    g.woundMercenary(duelist, duelist.maxHp + 500, 0, 0, { melee: true });
    expect(ws.completed.has(mercQuest.id)).toBe(true);

    // Complete 4 more quests to trigger the first Hesper Watchfire Milestone (5)
    for (const q of ws.quests.filter((x) => !ws.completed.has(x.id)).slice(0, 4)) {
      ws.markComplete(q, false);
    }
    expect(ws.completedCount).toBeGreaterThanOrEqual(5);
    const msBefore = ws.hesperMilestoneState();
    expect(msBefore.ready?.count).toBe(HESPER_MILESTONES[0].count);
    const statBefore = g.progress.statPoints;
    expect(ws.claimHesperMilestone()?.count).toBe(5);
    expect(g.progress.statPoints).toBeGreaterThan(statBefore);

    // Claim all ready quests and verify save round-trip
    expect(ws.claimAllReady()).toBeGreaterThanOrEqual(5);
    const saved = JSON.parse(JSON.stringify(g.serialize()));
    const reloaded = new Game(saved);
    expect(reloaded.worldStory.completedCount).toBe(ws.completedCount);
    expect(reloaded.worldStory.claimed.size).toBe(ws.claimed.size);
    expect(reloaded.worldStory.milestonesClaimed.has(5)).toBe(true);
  });
});
