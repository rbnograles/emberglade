import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { ARENA_RADIUS, findArenaSpot, clearArena, spawnFoe, spawnMercenary, spawnSoldier, arenaFighters, removeFighter } from '../../src/dev/arena/arena-spawn.js';
import { DamageMeter } from '../../src/dev/arena/arena-meter.js';
import { scaleStatsForLevel } from '../../src/game/settlements/mercenaries.js';

const quiet = () => {
  const g = new Game({ seed: 1 });
  g.spawnTimer = g.golemTimer = g.wanderTimer = g.seaTimer = g.denizenTimer = g.regionalTimer = g.caveTimer = Infinity;
  for (const e of [...g.enemies]) g.removeEnemy(e);
  g.time = 0.3; // midday
  g.rules.enemyDamage = 0.01; // struck, but never felled
  return g;
};
const run = (g, seconds, each = () => {}, dt = 0.05) => {
  for (let t = 0; t < seconds; t += dt) {
    g.player.hunger = g.player.thirst = 10;
    each();
    g.tick(dt);
  }
};

describe('the dev combat arena', () => {
  it('finds open, level ground near the player and clears it', () => {
    const g = quiet(), spot = findArenaSpot(g, g.player.x, g.player.z);
    expect(spot.found).toBe(true);
    const cx = Math.floor(spot.x), cz = Math.floor(spot.z), h0 = g.gen.tile(cx, cz).h;
    clearArena(g, spot);
    for (let dx = -ARENA_RADIUS; dx <= ARENA_RADIUS; dx++) {
      for (let dz = -ARENA_RADIUS; dz <= ARENA_RADIUS; dz++) {
        if (dx * dx + dz * dz > ARENA_RADIUS * ARENA_RADIUS) continue;
        const t = g.gen.tile(cx + dx, cz + dz);
        expect(t.water || t.lava).toBeFalsy();
        expect(Math.abs(t.h - h0)).toBeLessThanOrEqual(1);
        expect(g.world.get(cx + dx, cz + dz)).toBeFalsy();
      }
    }
  });

  it('keeps its creatures hunting by day and however far off, where a wild night creature burns away', () => {
    const g = quiet(), p = g.player;
    const kept = spawnFoe(g, 'gloomling', { at: { x: p.x + 8, z: p.z } });
    const wild = g.spawnEnemy(p.x - 8, p.z, 'gloomling');
    run(g, 3);
    expect(g.enemies).not.toContain(wild);
    expect(g.enemies).toContain(kept);
    expect(Math.hypot(kept.x - p.x, kept.z - p.z)).toBeLessThan(6); // it came for the player in daylight
    kept.x = p.x + 120;
    run(g, 1);
    expect(g.enemies).toContain(kept);
  });

  it('scales a creature to the level asked for, and keeps a dummy standing and harmless however hard it is struck', () => {
    const g = quiet(), p = g.player;
    const strong = spawnFoe(g, 'golem', { level: 200, at: { x: p.x + 9, z: p.z } });
    expect(strong.level).toBe(200);
    expect(strong.maxHp).toBeGreaterThan(22);
    removeFighter(g, { type: 'foe', ref: strong });
    g.inv.slots[0] = { id: 'diamond_sword', n: 1 };
    g.selected = 0;
    const dummy = spawnFoe(g, 'golem', { at: { x: p.x + 1.2, z: p.z }, dummy: true }), x = dummy.x, health = p.health;
    let hits = 0;
    g.on((type, d) => type === 'hit' && d.foe === dummy && hits++);
    run(g, 6, () => g.attack(dummy));
    expect(hits).toBeGreaterThan(50);
    expect(g.enemies).toContain(dummy);
    expect(dummy.hp).toBeGreaterThan(0);
    expect(dummy.x).toBe(x);
    expect(p.health).toBe(health);
  });

  it('tells how much a blow on the player took, and what dealt each blow the player lands', () => {
    const g = quiet(), p = g.player, events = [];
    g.on((type, data) => events.push({ type, data }));
    const golem = spawnFoe(g, 'golem', { at: { x: p.x + 1.2, z: p.z } });
    p.health = g.maxHealth;
    g.hurt(1, golem, false);
    const hurt = events.find((e) => e.type === 'hurt' && e.data.from === golem);
    if (hurt) expect(hurt.data.amount).toBeCloseTo(g.maxHealth - p.health); // a dodge sends no hurt at all
    const meter = new DamageMeter(g);
    g.attack(golem);
    expect(events.find((e) => e.type === 'hit' && e.data.foe === golem)?.data.source).toBe('melee');
    expect(meter.dealt).toBeGreaterThan(0);
    expect(meter.bySource.melee).toBe(meter.dealt);
  });

  it('brings in a bounty hunter with a real one\'s stats and a soldier, who both fight the player without a bounty', () => {
    const g = quiet(), p = g.player, centre = { x: p.x, z: p.z }, struck = new Set();
    g.on((type, data) => type === 'hurt' && data.from && struck.add(data.from.mercenary ?? data.from.soldier ?? data.from));
    const hunter = spawnMercenary(g, { archetype: 'vanguard', level: 40, at: { x: p.x + 4, z: p.z }, centre });
    const template = g.mercenaries.roster.find((h) => h.archetype === 'vanguard');
    expect(hunter.maxHp).toBe(scaleStatsForLevel(template, 40).maxHp);
    const soldier = spawnSoldier(g, { rank: 'knight', level: 150, at: { x: p.x - 3, z: p.z }, centre });
    expect(g.fairGame(soldier)).toBe(true);
    expect(arenaFighters(g).map((f) => f.type).sort()).toEqual(['mercenary', 'soldier']);
    run(g, 10, () => {
      soldier.angry = 30; // as the arena keeps it
      p.health = g.maxHealth;
    });
    expect(struck.has(hunter)).toBe(true);
    expect(struck.has(soldier)).toBe(true);
  });
});
