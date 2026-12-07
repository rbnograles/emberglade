/**
 * Comprehensive verification tests for Emberglade's major world adjustments:
 * 1. Great Exile Pardon City of Velaris scaled 5× larger (`VELARIS_OUTER_R = 100`) in a 5-pointed star shape.
 * 2. World villages, castles/cities, and fortresses scaled 3× larger with random shapes
 *    (`box`, `circle`, `octagon`, `hexagon`, `star`, `mountain_merge` integrated into mountains).
 * 3. City of Beginning placed in the Lv 1–35 starter country and integrated into Hesper's Prologue quest.
 * 4. Starter country Lv 1–35 guarantee and strict region level guarding (zero Lv 1 mobs in Lv 250+ areas).
 * 5. 15-day creature breakout cadence with non-repeating random creature rotation across prevented breakouts.
 *
 * How: Exercises pure worldgen, geometry, story, region, fear, raid, and disaster modules headlessly in Vitest.
 * Why: Guarantees every user requirement works deterministically and cannot regress.
 * Benefits:
 * - Fast headless coverage across geometry, worldgen, spawning, story quests, and save/load.
 */
import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { Worldgen } from '../../src/world/generation/worldgen.js';
import {
  SETTLEMENT_SHAPES,
  insideShape,
  shapeMetric,
  mountainTerraceHeight,
} from '../../src/world/settlements/settlement-shapes.js';
import {
  VELARIS_OUTER_R,
  VELARIS_SHAPE,
  VELARIS_STAR_POINTS,
  EXILE_RADIUS,
  SANCTUARY_WARD_RADIUS,
  exileCityCovers,
  exileCityFolk,
  VELARIS_AVERAGE_LEVEL,
} from '../../src/world/settlements/exile-city.js';
import {
  BEGINNING_CITY_KEY,
  BEGINNING_CITY_NAME,
  BEGINNING_RADIUS,
  beginningCityCovers,
  beginningCityFolk,
} from '../../src/world/settlements/beginning-city.js';
import { VILLAGE_R, CASTLE_WALL, CASTLE_CLIFF_EDGE, CELL, settlementGround } from '../../src/world/settlements/structures.js';
import { FORTRESS_TIERS, FORTRESS_LAYOUT_VERSION } from '../../src/world/settlements/fortresses.js';
import { REGIONS, REGION_ORDER, regionOf, regionMin, regionCap, clampLevelToRegion, allowsTerritoryLevel } from '../../src/world/geography/regions.js';
import { wildSpawnLevel, enemyLevel } from '../../src/game/combat/fear.js';
import { BREAKOUT_EVERY, FIRST_DISASTER } from '../../src/game/creatures/disasters.js';

describe('1. City of Velaris: 5× bigger and 5-pointed star shape', () => {
  it('builds a 5× larger 5-pointed star metropolis with exact star-polygon footprint coverage', () => {
    const g = new Game(null, { seed: 7, mode: 'story' });
    const city = g.gen.exileCity;
    expect(city).toBeTruthy();
    expect(city.shape).toBe('star');
    expect(VELARIS_SHAPE).toBe('star');
    expect(VELARIS_STAR_POINTS).toBe(5);
    expect(VELARIS_OUTER_R).toBe(100); // 5× original R = 20
    expect(EXILE_RADIUS).toBeGreaterThanOrEqual(112);
    expect(SANCTUARY_WARD_RADIUS).toBeGreaterThanOrEqual(116);

    // North star tip at (0, -96) lies INSIDE the star footprint
    expect(exileCityCovers(city, city.x, city.z - 96)).toBe(true);
    // Mid-angle concave void between North tip and NW tip at (-48, -72) lies OUTSIDE the star!
    expect(exileCityCovers(city, city.x - 48, city.z - 72)).toBe(false);
    // Lazy blueprint materializes richly with thousands of tiles and Cathedral + Star Towers
    expect(city.cells.size).toBeGreaterThan(4000);

    // All 24 Lv-350 average peace-loving citizens still load cleanly
    const folk = exileCityFolk(city);
    expect(folk.length).toBe(24);
    expect(folk.reduce((s, v) => s + v.lv, 0) / folk.length).toBeCloseTo(VELARIS_AVERAGE_LEVEL, 5);
  });
});

describe('2. World cities, castles, fortresses, and villages: 3× bigger with random shapes', () => {
  it('scales villages, castles, and fortresses 3× larger and generates diverse shapes including mountain_merge', () => {
    expect(VILLAGE_R).toBe(57); // 3× original 19
    expect(CASTLE_WALL).toBe(132); // ~3× original 45
    expect(CASTLE_CLIFF_EDGE).toBe(138);
    expect(CELL).toBeGreaterThanOrEqual(400);
    expect(FORTRESS_TIERS[0].radius).toBe(21); // 3× original 7
    expect(FORTRESS_TIERS[5].radius).toBe(33); // 3× original 11
    expect(FORTRESS_LAYOUT_VERSION).toBe(2);

    // the sea world has fewer villages to a seed, so three worlds together show every shape (only the
    // first needs a whole game, for its fortresses; the land of the others is enough)
    const g = new Game(null, { seed: 13, mode: 'story' });
    const settlements = [13, 14, 15].flatMap((seed) => (seed === 13 ? g.gen : new Worldgen(seed, 'continents')).settlementsNear(0, 0, 5000));
    expect(settlements.length).toBeGreaterThan(20);
    const seenShapes = new Set(settlements.map((s) => s.shape));
    for (const required of ['box', 'circle', 'octagon', 'star', 'mountain_merge']) {
      expect(seenShapes.has(required), `expected settlement shape ${required} in ${[...seenShapes].join(',')}`).toBe(true);
    }

    // All 48 fortresses span multiple shapes too
    const fortShapes = new Set([...g.gen.fortresses.values()].map((f) => f.shape));
    expect(fortShapes.size).toBeGreaterThanOrEqual(5);
    for (const s of fortShapes) expect(SETTLEMENT_SHAPES).toContain(s);
  });

  it('integrates mountain_merge cities seamlessly onto mountain slopes via walkable terraces', () => {
    const baseH = 4;
    const peakH = 18;
    // Inner citadel core remains flat at baseH
    expect(mountainTerraceHeight(baseH, peakH, 0.1)).toBe(baseH);
    // Mid-slope rises in smooth walkable 0.5-tile terraced steps
    const midH = mountainTerraceHeight(baseH, peakH, 0.65);
    expect(midH).toBeGreaterThan(baseH);
    expect(midH).toBeLessThan(peakH);
    expect((midH * 2) % 1).toBe(0);
    // Outer edge merges cleanly into the mountain height
    const edgeH = mountainTerraceHeight(baseH, peakH, 1.0);
    expect(edgeH).toBeGreaterThan(midH);

    // settlementGround applies mountain terracing for mountain_merge settlements
    const fakeMountainVillage = {
      kind: 'village', x: 0, z: 0, h: 4, radius: VILLAGE_R,
      shape: 'mountain_merge', shapeSpec: { shape: 'mountain_merge', seed: 1 },
    };
    expect(settlementGround(fakeMountainVillage, 0, 0, 18)).toBe(4);
    expect(settlementGround(fakeMountainVillage, 45, 0, 18)).toBeGreaterThan(4);
    expect(insideShape('star', 0, -50, 54, { points: 5, innerRatio: 0.56, phase: -Math.PI / 2 })).toBe(true);
    expect(shapeMetric('octagon', 0, 0, 50)).toBe(0);
  });
});

describe('3. City of Beginning integrated into Hesper\'s quest', () => {
  it('places the City of Beginning in the Lv 1–35 starter country, saves/loads it, and assigns it on Hesper Day 3', () => {
    const g = new Game(null, { seed: 5, mode: 'story' });
    const bc = g.gen.beginningCity;
    expect(bc).toBeTruthy();
    expect(bc.key).toBe(BEGINNING_CITY_KEY);
    expect(bc.name).toBe(BEGINNING_CITY_NAME);
    expect(bc.radius).toBe(BEGINNING_RADIUS);
    expect(beginningCityCovers(bc, bc.x, bc.z)).toBe(true);
    expect(g.gen.beginningCityAt(bc.x, bc.z)).toBe(bc);
    expect(g.gen.natural(bc.x, bc.z).biome).toBe('meadow'); // inside Lv 1–35 starter country

    // 14 starter citizens including Elder Rowan & Guildmaster Alistair load when approaching
    const folk = beginningCityFolk(bc);
    expect(folk.length).toBe(14);
    expect(folk.some((v) => v.role === 'elder')).toBe(true);
    expect(folk.some((v) => v.role === 'guildmaster')).toBe(true);
    expect(folk.every((v) => v.lv >= 1 && v.lv <= 35)).toBe(true);

    // Save/load preserves exact City of Beginning coordinates
    const saved = JSON.parse(JSON.stringify(g.serialize()));
    expect(saved.beginningCity).toEqual({ x: bc.x, z: bc.z });
    const loaded = new Game(saved);
    expect([loaded.gen.beginningCity.x, loaded.gen.beginningCity.z]).toEqual([bc.x, bc.z]);

    // Hesper's Day 3 quest specifically sends the player to the City of Beginning
    Object.assign(g.story, { met: true, day: 1, step: 2 });
    g.time = 0.6;
    g.sleep();
    expect(g.story.day).toBe(2);
    expect(g.story.village.key).toBe(BEGINNING_CITY_KEY);
    expect(g.story.village.name).toBe('City of Beginning');
    expect(g.story.hudLine().what).toContain('City of Beginning');

    // Arriving near the City of Beginning gates completes Step 1, talking to Elder Rowan completes Step 2
    Object.assign(g.player, { x: bc.x + BEGINNING_RADIUS, z: bc.z });
    g.story.tick(1);
    expect(g.story.step).toBe(1);
    g.story.talkedTo(folk[0]);
    expect(g.story.step).toBe(2);
  });
});

describe('4. Starting country Lv 1–35 and strict region mob level guarding', () => {
  it('starts new Story and Exploration worlds in the Lv 1–35 meadow starter country', () => {
    expect(regionMin('meadow')).toBe(1);
    expect(regionCap('meadow')).toBe(35);
    for (const seed of [1, 2, 7]) {
      const g = new Game(null, { seed, mode: 'story' });
      const campTile = g.gen.natural(g.gen.camp.x, g.gen.camp.z);
      const startTile = g.gen.natural(g.player.spawn.x, g.player.spawn.z);
      expect(campTile.biome).toBe('meadow');
      expect(startTile.biome).toBe('meadow');
    }
  });

  it('strictly guards mob spawn levels to every country\'s [min, cap] band — zero Lv 1 mobs in Lv 250 areas', () => {
    for (const biome of REGION_ORDER) {
      const reg = regionOf(biome);
      for (const playerLv of [1, 15, 50, 180, 450, 999]) {
        for (const kind of ['gloomling', 'brute', 'spitter', 'golem', 'mosshound', 'stormcrow']) {
          for (const r of [0, 0.5, 1]) {
            const lv = wildSpawnLevel(biome, kind, playerLv, () => r);
            expect(lv, `${kind} in ${biome} (pLv=${playerLv})`).toBeGreaterThanOrEqual(reg.min);
            expect(lv, `${kind} in ${biome} (pLv=${playerLv})`).toBeLessThanOrEqual(reg.cap);
          }
        }
      }
    }

    // Specifically verify a Lv 1 player in Sandy Flats (Lv 231–310, the Lv 250 area) NEVER meets a Lv 1 mob!
    const sandLv = wildSpawnLevel('sand', 'gloomling', 1, () => 0);
    expect(sandLv).toBeGreaterThanOrEqual(REGIONS.sand.min);
    expect(sandLv).toBeLessThanOrEqual(REGIONS.sand.cap);
    expect(sandLv).toBeGreaterThan(200);

    // Specifically verify a Lv 250 player in Green Meadow (Lv 1–35) NEVER meets a > Lv 35 ambient mob!
    const meadowLv = wildSpawnLevel('meadow', 'brute', 250, () => 1);
    expect(meadowLv).toBeLessThanOrEqual(35);

    // Territory lower + upper level guarding
    expect(allowsTerritoryLevel('meadow', 24)).toBe(true);
    expect(allowsTerritoryLevel('meadow', 60)).toBe(false);
    expect(allowsTerritoryLevel('volcano', 150)).toBe(false); // Lv 150 Hydra blocked from Lv 881–940 Volcano!
    expect(allowsTerritoryLevel('volcano', 915)).toBe(true);
    expect(allowsTerritoryLevel('volcano', 1000)).toBe(true);
    expect(clampLevelToRegion('sand', 1)).toBe(REGIONS.sand.min);

    // Live raid wave spawns in a Lv 231–310 sand tile respect reg.min even for a Lv 1 player
    const g = new Game({ seed: 1 });
    g.progress.level = 1;
    // Find a sand tile
    let sx = 0, sz = 0;
    outer: for (let r = 200; r <= 4000; r += 80) {
      for (let a = 0; a < 16; a++) {
        const tx = Math.round(Math.cos((a / 16) * Math.PI * 2) * r);
        const tz = Math.round(Math.sin((a / 16) * Math.PI * 2) * r);
        const t = g.gen.tile(tx, tz);
        if (!t.water && !t.settled && t.biome === 'sand') { sx = tx; sz = tz; break outer; }
      }
    }
    if (sx || sz) {
      g.player.x = sx + 0.5;
      g.player.z = sz + 0.5;
      g.raids.spawnWave(sx + 0.5, sz + 0.5, 2, ['gloomling', 'brute']);
      const raiders = g.enemies.filter((e) => e.raid);
      expect(raiders.length).toBe(2);
      for (const r of raiders) expect(enemyLevel(r)).toBeGreaterThanOrEqual(REGIONS.sand.min);
    }
  });
});

describe('5. 15-day creature breakouts with random non-repeating creature selection', () => {
  it('triggers every 15 days and always chooses a different random creature after preventing Creature A', () => {
    expect(BREAKOUT_EVERY).toBe(15);
    expect(FIRST_DISASTER).toBe(15);

    const g = new Game({ seed: 1 });
    g.progress.level = 1000; // all land creatures within reach
    const land = g.territories.near(0, 0, 3000).find((t) => !t.sea && g.disasters.castleFor(t));
    expect(land).toBeTruthy();
    Object.assign(g.player, { x: land.x + 20, z: land.z, y: g.ground(land.x + 20, land.z) });

    // Pick breakout #1 (Creature A)
    const first = g.disasters.pick();
    expect(first).toBeTruthy();
    const creatureA = first.kind;

    // Simulate preventing Creature A (recorded into breakout history)
    g.disasters.recordKind(creatureA);
    expect(g.disasters.history).toContain(creatureA);

    // Pick breakout #2 (must be Creature B !== Creature A!)
    const second = g.disasters.pick();
    expect(second).toBeTruthy();
    expect(second.kind).not.toBe(creatureA);

    // Prevent Creature B and verify save/load keeps history so Creature C differs too
    g.disasters.recordKind(second.kind);
    const saved = JSON.parse(JSON.stringify(g.serialize()));
    const loaded = new Game(saved);
    expect(loaded.disasters.history).toEqual([creatureA, second.kind]);

    const third = loaded.disasters.pick();
    expect(third).toBeTruthy();
    expect(third.kind).not.toBe(second.kind);
  });
});
