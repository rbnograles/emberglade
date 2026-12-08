import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { OBJECTS } from '../../src/world/features/objects.js';
import { buildModels } from '../../src/render/engine/models.js';
import { FORTRESS_SPECS, FORTRESS_LAYOUT_VERSION, planFortresses } from '../../src/world/settlements/fortresses.js';
import { WORLD_STORY_GUIDE_ID, HESPER_MILESTONES, countryGuardian, countryKeepers } from '../../src/game/story/world-story.js';
import { MYTHICS } from '../../src/game/creatures/mythics.js';
import { BIOMES } from '../../src/world/terrain/biomes.js';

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
  it('completes the regional Chapter 12 by kills while the seal is dormant', () => {
    const g = new Game(null, { seed: 17, mode: 'story' });
    g.progress.level = 15;
    const chapter = g.worldStory.catalog.quests.find((q) => q.kind === 'seal' && q.biome === 'meadow');
    for (let i = 0; i < 11; i++) g.worldStory.onCreatureSlain({ kind: 'gloomling' }, 'meadow');
    g.worldStory.onCreatureSlain({ kind: 'gloomling' }, 'pine');
    expect(g.worldStory.completed.has(chapter.id)).toBe(false);
    g.worldStory.onCreatureSlain({ kind: 'gloomling' }, 'meadow');
    expect(g.worldStory.completed.has(chapter.id)).toBe(true);
    expect(g.twelve.taken).toEqual([]);
  });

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
    expect(g.inv.count('fortress_banner')).toBe(0);

    // Defeat all defenders via real woundMercenary combat pipeline
    for (const d of [...defenders]) {
      g.woundMercenary(d, d.maxHp + 500, 0, 0, { melee: true });
    }
    expect(g.mercenaries.active.filter((h) => h.fortressKey === fort.key).length).toBe(0);

    // Claim War Banner -> liberates fortress, awards payout, and completes linked raid quests
    const limit = g.inv.limit;
    g.inv.limit = 0;
    expect(ws.useBanner(fort.key)).toBe(true);
    expect(ws.liberated.has(fort.key)).toBe(false);
    expect(g.world.get(fort.x, fort.z - 2)?.t).toBe('fortress_banner');
    g.inv.limit = limit;
    expect(ws.useBanner(fort.key)).toBe(true);
    expect(ws.liberated.has(fort.key)).toBe(true);
    expect(g.world.get(fort.x, fort.z - 2)).toBeNull();
    expect(g.inv.count('fortress_banner')).toBe(1);
    ws.useBanner(fort.key);
    expect(g.inv.count('fortress_banner')).toBe(1);
    expect(g.inv.count('coin')).toBeGreaterThan(coinsBefore);
    const linked = ws.quests.filter((q) => q.kind === 'fortress' && q.fortressKey === fort.key);
    expect(linked.length).toBeGreaterThanOrEqual(1);
    for (const q of linked) expect(ws.completed.has(q.id)).toBe(true);

    // Verify Fortress Raid HUD banner & guide tracking
    const fHud = ws.fortressHud();
    expect(fHud).toMatchObject({ key: fort.key, liberated: true, remaining: 0 });
  });

  it('supports Mercenary Story duels, Hesper Milestones, Guide beam tracking, and save/load persistence', { timeout: 60000 }, () => {
    const g = new Game(null, { seed: 33, mode: 'story' });
    const ws = g.worldStory;
    const mercQuest = ws.quests.find((q) => q.title === 'Mercenary Contract: Dunstan');
    const hasMarker = (story, scale) => story.mapMarks(scale, mercQuest.x, mercQuest.z, 30, 30)
      .some((mark) => mark.key === mercQuest.id);
    expect(hasMarker(ws, 4)).toBe(true);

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
    g.guide.tick(1);
    expect(g.guide.spot?.x).toBeUndefined();
    expect(hasMarker(ws, 4)).toBe(false);
    expect(hasMarker(ws, 0.08)).toBe(false);
    expect(ws.hudLine()).toMatchObject({ id: `worldstory:${mercQuest.id}`, ready: true });

    const beforeClaim = new Game(g.serialize()).worldStory;
    expect(beforeClaim.claimed.has(mercQuest.id)).toBe(false);
    expect(hasMarker(beforeClaim, 4)).toBe(false);
    beforeClaim.track(beforeClaim.quests[0].id);
    expect(hasMarker(beforeClaim, 4)).toBe(false);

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

describe('each World Chronicles arc keeps to its own country (docs/world-lore.md Q3, Q8)', () => {
  it('takes its own seal and keepers, and wears its country\'s one name', { timeout: 30000 }, () => {
    const g = new Game(null, { seed: 11, mode: 'story' });
    const regional = g.worldStory.arcs.filter((a) => !a.isMerc);
    expect(regional.length).toBe(12);
    for (const arc of regional) {
      const qs = arc.questIds.map((id) => g.worldStory.byId(id));
      expect(arc.badge, arc.id).toBe(BIOMES[arc.biome].name);
      const seal = qs.find((q) => q.kind === 'seal');
      expect(MYTHICS[seal.twelveId].biome, arc.id).toBe(arc.biome);
      expect(seal.twelveId).toBe(countryGuardian(arc.biome));
      const own = countryKeepers(arc.biome).map((k) => k.id);
      const keepers = qs.filter((q) => q.kind === 'keeper').map((q) => q.keeperId);
      for (const id of keepers) expect(own, `${arc.id} ${id}`).toContain(id);
      if (!own.length) expect(qs[6].kind, arc.id).toBe('beacon');
      for (const q of qs.filter((x) => x.kind === 'dungeon')) expect(g.gen.fixedDungeons.get(q.dungeonKey).biome, arc.id).toBe(arc.biome);
    }
    // the sea has no dungeon: its eighth chapter is its second keeper's hearth
    const ocean = g.worldStory.byId('arc_ocean:8');
    expect(ocean.kind).toBe('keeper');
    expect(ocean.keeperId).toBe('lampfin');
    expect(g.worldStory.byId('arc_autumn:12').twelveId).toBe('leshy');
    expect(g.worldStory.byId('arc_ocean:12').twelveId).toBe('kraken');
  });

  it("storms its own country's fortresses and walks its own ground; a missing fortress is a hearth or a war camp", { timeout: 30000 }, () => {
    const g = new Game(null, { seed: 11, mode: 'story' });
    const tierAt = (q) => g.gen.regionAt(Math.floor(q.x), Math.floor(q.z)).tier;
    for (const arc of g.worldStory.arcs.filter((a) => !a.isMerc && a.biome !== 'ocean')) {
      const qs = arc.questIds.map((id) => g.worldStory.byId(id));
      for (const q of qs.filter((x) => x.kind === 'fortress')) expect(tierAt(g.gen.fortresses.get(q.fortressKey)), `${arc.id} ${q.id}`).toBe(arc.biome);
      for (const q of qs.filter((x) => x.kind === 'beacon' || x.kind === 'skirmish' || x.kind === 'merc')) expect(tierAt(q), `${arc.id} ${q.id}`).toBe(arc.biome);
    }
    const kinds = (id) => g.worldStory.arcs.find((a) => a.id === id).questIds.map((q) => g.worldStory.byId(q));
    expect(kinds('arc_winter').some((q) => q.keeperId === 'driftmuzzle')).toBe(true);
    expect(kinds('arc_volcano').some((q) => q.keeperId === 'kilncrown')).toBe(true);
    for (const id of ['arc_snow', 'arc_ash']) expect(kinds(id).filter((q) => q.camp).length, id).toBeGreaterThan(0);
    expect(kinds('arc_ocean').filter((q) => q.kind === 'fortress' && q.fortressKey).length).toBe(4); // the four nearest its waters
  });

  it('keeps saved chapter ids: done stays done, open chapters follow the fixed target', { timeout: 30000 }, () => {
    const g = new Game(null, { seed: 11, mode: 'story' });
    const saved = JSON.parse(JSON.stringify(g.serialize()));
    // a save from before the fix: the autumn seal chapter done (it named the Kitsune then) and claimed
    saved.worldStory = { ...saved.worldStory, completed: ['arc_autumn:12', 'arc_ocean:8'], claimed: ['arc_autumn:12'], trackedId: 'arc_ocean:12' };
    const loaded = new Game(saved);
    const ws = loaded.worldStory;
    expect(ws.completed.has('arc_autumn:12')).toBe(true);
    expect(ws.claimed.has('arc_autumn:12')).toBe(true);
    expect(ws.completed.has('arc_ocean:8')).toBe(true);
    expect(ws.trackedId).toBe('arc_ocean:12');
    expect(ws.byId(ws.trackedId).twelveId).toBe('kraken');
  });
});
