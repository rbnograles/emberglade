import { describe, it, expect } from 'vitest';
import { Game, EXPLORE_CELL } from '../../src/game/simulation/game.js';
import { MAX_BOSSES_PER_REGION, MAX_SEA_BOSSES_PER_REGION, MIN_BOSS_SPREAD } from '../../src/game/creatures/territories.js';
import { MAX_HIDDEN_BEASTS_PER_REGION, HIDDEN_BEAST_SPREAD } from '../../src/game/creatures/hidden-beasts.js';
import { MAX_RAIDS_PER_REGION } from '../../src/world/settlements/fortresses.js';
import { MAX_DUNGEONS_PER_REGION } from '../../src/world/features/dungeons.js';
import {
  bossGroundMarks,
  canShowDungeonMark,
  canShowWorldStoryMark,
  formatMarkerInspection,
  isRegionShown,
  isRegionShownAt,
  isSpotExplored,
  pickRenderedMark,
} from '../../src/game/persistence/map-discovery.js';

describe('gradual map marker discovery', () => {
  it('tracks discovered regions on start, travel, save/load, and older save migration', () => {
    const g = new Game(null, { seed: 7, mode: 'story' });
    const startRid = g.gen.regionAt(g.player.x, g.player.z).rid;
    expect(g.isRegionDiscovered(startRid)).toBe(true);
    expect(isRegionShown(g, startRid, true)).toBe(true);

    // Find a distant undiscovered land region
    const farRegion = g.gen.regionMap.regions.find((r) => !r.sea && !g.isRegionDiscovered(r.rid));
    expect(farRegion).toBeDefined();
    expect(g.isRegionDiscovered(farRegion.rid)).toBe(false);
    expect(isRegionShownAt(g, farRegion.x, farRegion.z, true)).toBe(false);

    // Entering the far region discovers it
    expect(g.discoverRegionAt(farRegion.x, farRegion.z)).toBe(true);
    expect(g.isRegionDiscovered(farRegion.rid)).toBe(true);
    expect(g.discoverRegionAt(farRegion.x, farRegion.z)).toBe(false);

    // Save/load preserves discoveredRegions
    const saved = JSON.parse(JSON.stringify(g.serialize()));
    expect(saved.discoveredRegions).toContain(startRid);
    expect(saved.discoveredRegions).toContain(farRegion.rid);
    const loaded = new Game(saved);
    expect(loaded.isRegionDiscovered(farRegion.rid)).toBe(true);

    // Older save without discoveredRegions backfills from explored cells
    delete saved.discoveredRegions;
    saved.explored.push(`${Math.floor(farRegion.x / EXPLORE_CELL)},${Math.floor(farRegion.z / EXPLORE_CELL)}`);
    const migrated = new Game(saved);
    expect(migrated.isRegionDiscovered(startRid)).toBe(true);
    expect(migrated.isRegionDiscovered(farRegion.rid)).toBe(true);
  });

  it('hides undiscovered dungeons and distant fortresses at game start, then reveals them once explored or discovered', () => {
    const g = new Game(null, { seed: 7, mode: 'story' });

    // Distant Known and Calamity dungeons stay hidden until explored or delved
    const dMarks = g.dungeons.marks();
    const farDungeon = dMarks.find((m) => !g.isExploredAt(m.x, m.z));
    expect(farDungeon).toBeDefined();
    expect(canShowDungeonMark(g, farDungeon, true)).toBe(false);
    expect(canShowDungeonMark(g, farDungeon, false)).toBe(true);

    // Exploring the tile around that dungeon reveals it
    g.revealAround(farDungeon.x, farDungeon.z, 1);
    expect(canShowDungeonMark(g, farDungeon, true)).toBe(true);

    // Distant unliberated fortresses stay hidden until discovered or explored, while tracked quest stays visible
    const wsMarks = g.worldStory.mapMarks(0.08, 0, 0, 20000, 10000);
    const farFort = wsMarks.find((m) => m.kind === 'fortress' && !g.isExploredAt(m.x, m.z));
    expect(farFort).toBeDefined();
    expect(canShowWorldStoryMark(g, farFort, true)).toBe(false);

    g.worldStory.discovered.add(farFort.key);
    expect(canShowWorldStoryMark(g, farFort, true)).toBe(true);

    const tracked = wsMarks.find((m) => m.tracked);
    if (tracked) expect(canShowWorldStoryMark(g, tracked, true)).toBe(true);
  });

  it('marks all boss grounds as question marks (?) and reveals them only once their region is discovered', () => {
    const g = new Game(null, { seed: 7, mode: 'story' });
    // Ensure all Keeper sites are located
    g.encounters.locate(g.gen, 12);

    const initial = bossGroundMarks(g, { showFog: true });
    expect(initial.list.length).toBeGreaterThan(0);

    // Every boss ground is ALWAYS marked as a question mark (`unknown: true`) and has revealLabel enabled
    for (const m of initial.list) {
      expect(m.unknown).toBe(true);
      expect(m.revealLabel).toBe(true);
      expect(m.category).toBe('Boss Ground');
      // Must belong to a discovered region
      expect(isRegionShownAt(g, m.wx, m.wz, true)).toBe(true);
    }

    // Pick a Keeper site in an undiscovered region: it must NOT appear yet
    const hiddenKeeper = [...g.encounters.sites.entries()].find(
      ([, s]) => !g.isRegionDiscoveredAt(s.x, s.z),
    );
    expect(hiddenKeeper).toBeDefined();
    const [, kSite] = hiddenKeeper;
    expect(initial.list.some((m) => Math.hypot(m.wx - kSite.x, m.wz - kSite.z) < 2)).toBe(false);

    // Once that region is discovered, the Keeper boss ground appears as a `?` with generic label
    g.discoverRegionAt(kSite.x, kSite.z);
    const afterRegion = bossGroundMarks(g, { showFog: true });
    const foundKeeper = afterRegion.list.find((m) => Math.hypot(m.wx - kSite.x, m.wz - kSite.z) < 2);
    expect(foundKeeper).toBeDefined();
    expect(foundKeeper.unknown).toBe(true);
    expect(foundKeeper.label).toBe('Unknown Boss Ground');
  });

  it('hit-tests markers and formats inspection details cleanly for both PC and mobile', () => {
    const g = new Game(null, { seed: 7, mode: 'story' });
    const rendered = [
      {
        x: 200,
        y: 150,
        priority: false,
        list: [
          { unknown: true, wx: g.player.x + 120, wz: g.player.z, color: '#a83b4a', label: 'Unknown Boss Ground', category: 'Boss Ground', detail: 'Unexplored boss ground.' },
          { unknown: true, wx: g.player.x + 130, wz: g.player.z + 5, color: '#a83b4a', label: 'Unknown Boss Ground', category: 'Boss Ground', detail: 'Unexplored boss ground.' },
        ],
      },
      {
        x: 206,
        y: 152,
        priority: true,
        list: [
          { unknown: false, diamond: true, wx: g.player.x + 50, wz: g.player.z, color: '#78e87c', label: '✦ City of Beginning', category: 'City', detail: 'Starter sanctuary city.' },
        ],
      },
    ];

    // Priority mark wins over overlapping non-priority mark
    const hitPriority = pickRenderedMark(rendered, 204, 151, 16);
    expect(hitPriority).toBe(rendered[1]);

    // Mobile tap radius (26px) catches slightly off-center tap on the non-priority cluster
    const hitCluster = pickRenderedMark([rendered[0]], 220, 150, 26);
    expect(hitCluster).toBe(rendered[0]);
    expect(pickRenderedMark([rendered[0]], 220, 150, 12)).toBeNull();

    // Inspection formatter produces title, category, region, distance, and cluster item list
    const info = formatMarkerInspection(hitCluster, g.player, g.gen);
    expect(info.symbol).toBe('?');
    expect(info.category).toBe('Boss Ground');
    expect(info.title).toContain('(+1 more)');
    expect(info.items).toHaveLength(2);
    expect(info.distanceText).toContain('tiles');
    expect(info.regionText).toContain('Lv');
    expect(isSpotExplored(g, g.player.x, g.player.z, true)).toBe(true);
  });

  it('enforces per-region caps for bosses, raid fortresses, and dungeons with spread-apart placement and Day-1 single-region start', () => {
    const g = new Game(null, { seed: 7, mode: 'story' });

    // Day 1 discovers only the player's starting region (not adjacent regions via beginningCity)
    expect(g.discoveredRegions.size).toBe(1);
    const startRid = g.gen.regionAt(g.player.x, g.player.z).rid;
    expect(g.discoveredRegions.has(startRid)).toBe(true);

    // Every sampled region obeys MAX_BOSSES_PER_REGION / MAX_SEA_BOSSES_PER_REGION and MIN_BOSS_SPREAD
    const sampleRegions = g.gen.regionMap.regions.slice(0, 14);
    for (const r of sampleRegions) {
      const bosses = g.territories.regionBosses(r.rid);
      const cap = r.sea ? MAX_SEA_BOSSES_PER_REGION : MAX_BOSSES_PER_REGION;
      expect(bosses.length, r.name).toBeLessThanOrEqual(cap);
      for (let i = 0; i < bosses.length; i++) {
        for (let j = i + 1; j < bosses.length; j++) {
          expect(Math.hypot(bosses[i].x - bosses[j].x, bosses[i].z - bosses[j].z), r.name).toBeGreaterThanOrEqual(MIN_BOSS_SPREAD);
        }
      }
    }

    // Fixed + regional dungeons obey <= MAX_DUNGEONS_PER_REGION (1 dungeon per region)
    const dungeonByRid = new Map();
    for (const d of g.gen.dungeonsNear(0, 0, 5000)) {
      const rid = g.gen.regionAt(d.x, d.z).rid;
      dungeonByRid.set(rid, (dungeonByRid.get(rid) ?? 0) + 1);
    }
    for (const [rid, count] of dungeonByRid) {
      expect(count, `region ${rid} dungeons`).toBeLessThanOrEqual(MAX_DUNGEONS_PER_REGION);
    }

    // Raid fortresses obey <= MAX_RAIDS_PER_REGION (1 raid fortress per region) across the world
    const fortByRid = new Map();
    for (const f of g.gen.fortresses.values()) {
      const rid = g.gen.regionAt(f.x, f.z).rid;
      fortByRid.set(rid, (fortByRid.get(rid) ?? 0) + 1);
    }
    for (const [rid, count] of fortByRid) {
      expect(count, `region ${rid} fortresses`).toBeLessThanOrEqual(MAX_RAIDS_PER_REGION);
    }
  });

  it('scatters 2-3 unmarked Divine and Secret beasts per land region (allowing high-level beasts in low-tier regions)', () => {
    const g = new Game(null, { seed: 7, mode: 'story' });
    const startRid = g.gen.regionAt(g.player.x, g.player.z).rid;
    const spots = g.hiddenBeasts.regionSpots(startRid);
    expect(spots.length).toBeGreaterThanOrEqual(1);
    expect(spots.length).toBeLessThanOrEqual(MAX_HIDDEN_BEASTS_PER_REGION);

    for (let i = 0; i < spots.length; i++) {
      expect(['divine', 'secret']).toContain(spots[i].tier);
      for (let j = i + 1; j < spots.length; j++) {
        expect(Math.hypot(spots[i].x - spots[j].x, spots[i].z - spots[j].z)).toBeGreaterThanOrEqual(HIDDEN_BEAST_SPREAD);
      }
    }

    // Hidden Divine/Secret beasts are NEVER marked on BigMap boss grounds
    const bossMarks = bossGroundMarks(g, { showFog: true }).list;
    for (const s of spots) {
      expect(bossMarks.some((m) => Math.hypot(m.wx - s.x, m.wz - s.z) < 2)).toBe(false);
    }

    // Approaching a hidden beast wakes it at its natural level
    const target = spots[0];
    g.player.x = target.x + 10;
    g.player.z = target.z;
    g.player.y = g.ground(g.player.x, g.player.z);
    g.hiddenBeasts.wait = 0;
    g.hiddenBeasts.tick(1);
    const spawned = g.enemies.find((e) => e.home === `hidden:${target.key}`);
    expect(spawned).toBeDefined();
    expect(spawned.kind).toBe(target.kind);
    expect(spawned.level).toBe(target.level);
  });
});
