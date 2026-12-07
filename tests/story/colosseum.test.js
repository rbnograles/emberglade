import { describe, expect, it } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { ARENA_RANKS, boutPlan, purseFor, SITE_KEY } from '../../src/game/simulation/colosseum.js';
import {
  colosseumTile,
  colosseumCovers,
  COLOSSEUM_LAYOUT_VERSION,
  COLOSSEUM_PLACE_KEY,
  FIXED_MOSSMARCH_COLOSSEUM,
  DEPTH,
  FLOOR_R,
  GONG,
  TOP_R,
} from '../../src/world/features/colosseum.js';
import { WORLD_SEED } from '../../src/world/geography/worldtypes.js';

const game = new Game({ seed: 1 });
const site = game.gen.colosseum;

// steps the game until the called challengers are out on the floor
function callBout(g) {
  const s = g.gen.colosseum, p = g.player;
  Object.assign(p, { x: s.x + 2.5, z: s.z - 10.5, y: s.floor, health: g.maxHealth });
  g.colosseum.strike();
  for (let i = 0; i < 150 && !g.colosseum.fighters().length; i++) g.tick(0.02);
  return g.colosseum.fighters();
}

describe('the Sunken Colosseum site', () => {
  it('is planned on dry ground away from spawn, and kept where a save put it', () => {
    expect(site).toBeTruthy();
    expect(Math.hypot(site.x - game.player.spawn.x, site.z - game.player.spawn.z)).toBeGreaterThan(200);
    const again = new Game({ seed: 1, save: undefined }).gen.colosseum;
    expect([again.x, again.z]).toEqual([site.x, site.z]);
    const saved = game.serialize().colosseum.site;
    expect(saved).toEqual({ x: site.x, z: site.z, h: site.h, layoutVersion: COLOSSEUM_LAYOUT_VERSION });
  }, 60000);

  it('places the canonical world colosseum at the fixed southeast Mossmarch coordinates and migrates legacy saves', () => {
    const canon = new Game({ seed: WORLD_SEED });
    const s = canon.gen.colosseum;
    expect(s).toBeTruthy();
    expect([s.x, s.z]).toEqual([FIXED_MOSSMARCH_COLOSSEUM.x, FIXED_MOSSMARCH_COLOSSEUM.z]);
    expect(canon.gen.regionAt(s.x, s.z)?.name).toBe('Mossmarch');
    // Legacy save without layoutVersion relocates to southeast Mossmarch instead of staying on starter island
    const legacy = new Game({ seed: WORLD_SEED, save: { colosseum: { site: { x: 400, z: 400, h: 2 } } } });
    expect([legacy.gen.colosseum.x, legacy.gen.colosseum.z]).toEqual([FIXED_MOSSMARCH_COLOSSEUM.x, FIXED_MOSSMARCH_COLOSSEUM.z]);
  }, 60000);

  it('sinks a floor sixty tiles below the rim, with ten terraces and a colonnade as tall again', () => {
    const tile = (dx, dz) => colosseumTile(site, dx, dz);
    const h = (dx, dz) => tile(dx, dz).h;
    expect(DEPTH).toBe(60);
    expect(h(8, 8)).toBe(site.floor);
    expect(h(85, 10)).toBe(site.h); // the rim
    expect(h(54, 54)).toBe(site.floor + 30); // the colonnade walk
    const terraces = new Set();
    for (let r = FLOOR_R; r < TOP_R; r++) if (tile(r, 3).part === 'terrace') terraces.add(h(r, 3) - site.floor);
    expect([...terraces].sort((a, b) => a - b)).toEqual([3, 6, 9, 12, 15, 18, 21, 24, 27, 30]);
    // the colonnade: full-height pillars with recesses between them, crossed by the ledge
    const ring = [];
    for (let a = 0; a < 360; a += 2) ring.push(tile(Math.round(Math.cos(a * Math.PI / 180) * 79), Math.round(Math.sin(a * Math.PI / 180) * 79)));
    expect(ring.some((t) => t.part === 'pillar' && t.h === site.h)).toBe(true);
    expect(ring.some((t) => t.part === 'recess' && t.slabs.length === 2)).toBe(true);
    // a stair lane never rises more than a step at a time from the floor to the walk
    for (let a = FLOOR_R - 1; a < TOP_R + 1; a++) expect(h(0, a + 1) - h(0, a)).toBeLessThanOrEqual(0.5);
    // nor does the south cutting from the walk up to the rim
    for (let a = TOP_R; a < 143; a++) expect(Math.abs(h(0, a + 1) - h(0, a))).toBeLessThanOrEqual(0.5);
    expect(h(0, 142)).toBe(site.h);
    expect(colosseumCovers(site, site.x, site.z + 140)).toBe(true);
    expect(colosseumCovers(site, site.x, site.z - 100)).toBe(false);
    expect(colosseumCovers(site, site.x + 100, site.z)).toBe(false);
  });

  it('has a pool, a gong and the world tiles to match', () => {
    const t = game.gen.tile(site.x, site.z);
    expect(t.water).toBe(true);
    expect(game.gen.object(site.x + GONG[0], site.z + GONG[1])?.t).toBe('arena_gong');
    expect(game.gen.tile(site.x + 8, site.z + 8).h).toBe(site.floor);
    expect(game.gen.tile(site.x + 8, site.z + 8).settled).toBe(true);
  });

  it('keeps wild animals and roaming creatures out of the pit', () => {
    const g = new Game({ seed: 1 });
    const s = g.gen.colosseum;
    Object.assign(g.player, { x: s.x + 8.5, z: s.z + 8.5, y: s.floor });
    for (let i = 0; i < 400; i++) g.tick(0.05);
    const inside = (a) => Math.hypot(a.x - s.x, a.z - s.z) <= 88;
    expect(g.wildlife.list.filter(inside)).toHaveLength(0);
    expect(g.enemies.filter(inside)).toHaveLength(0);
    expect(g.enemyCanStand(s.x + 8.5, s.z + 8.5)).toBe(false);
  }, 120000);
});

describe('colosseum bouts', () => {
  it('grow from one challenger to three as the ranks climb, with a stronger rank holder in the title bout', () => {
    expect(boutPlan(0, 0, 10, 0).foes).toHaveLength(1);
    expect(boutPlan(2, 0, 10, 0).foes).toHaveLength(2);
    expect(boutPlan(ARENA_RANKS.length - 1, 99, 10, 0).foes).toHaveLength(3);
    const title = boutPlan(1, ARENA_RANKS[1].wins - 1, 10, 0);
    expect(title.title).toBe(true);
    expect(title.foes[0].level).toBeGreaterThan(boutPlan(1, 0, 10, 0).foes[0].level);
    expect(purseFor(100, 3, 2)).toBeGreaterThan(purseFor(100, 0, 0));
  });

  it('pays coin and experience for a win without counting the fighter as beaten for good', () => {
    const g = new Game({ seed: 3 });
    const fighters = callBout(g);
    expect(fighters).toHaveLength(1);
    const [h] = fighters;
    expect(h.pinnedSite).toBe(SITE_KEY);
    expect(Number.isFinite(h.maxHp) && Number.isFinite(h.hit) && Number.isFinite(h.xp)).toBe(true);
    const coins = g.inv.coins, xp = g.progress.xp, level = g.progress.level;
    g.mercenaries.struck(h, h.hp + 1);
    expect(g.inv.coins).toBeGreaterThan(coins);
    expect(g.progress.level > level || g.progress.xp > xp).toBe(true);
    expect(g.mercenaries.defeated.size).toBe(0);
    expect(g.colosseum.toJSON()).toMatchObject({ wins: 1, streak: 1, totalWins: 1 });
  }, 60000);

  it('takes a fall in the pit as a yield, and leaving the pit as a forfeit', () => {
    const g = new Game({ seed: 3 });
    const [h] = callBout(g);
    const p = g.player;
    g.hurt(9999, { x: h.x, z: h.z, mercenary: h });
    expect(p.health).toBeGreaterThan(0);
    expect(g.colosseum.bout).toBe(null);
    expect(g.colosseum.fighters()).toHaveLength(0);
    callBout(g);
    p.z = g.gen.colosseum.z - 95;
    g.tick(0.02);
    expect(g.colosseum.bout).toBe(null);
    expect(g.colosseum.losses).toBe(2);
  }, 60000);

  it('populates the pit with resident NPCs and lets the player challenge them directly', () => {
    const g = new Game({ seed: 3 });
    const s = g.gen.colosseum, p = g.player;
    Object.assign(p, { x: s.x + 2.5, z: s.z - 8.5, y: s.floor, health: g.maxHealth });
    for (let i = 0; i < 40; i++) g.tick(0.05);
    const pitNpcs = g.villagers.list.filter((v) => v.place === COLOSSEUM_PLACE_KEY);
    expect(pitNpcs.some((v) => v.role === 'colosseum_master')).toBe(true);
    const challengers = pitNpcs.filter((v) => v.role === 'colosseum_challenger');
    expect(challengers.length).toBeGreaterThanOrEqual(4);

    const target = challengers[0];
    expect(g.colosseum.challengeNpc(target)).toBe(true);
    expect(g.villagers.list.some((v) => v.id === target.id)).toBe(false);
    const fighters = g.colosseum.fighters();
    expect(fighters).toHaveLength(1);
    expect(fighters[0].shortName).toBe(target.name);

    const coins = g.inv.coins;
    g.mercenaries.struck(fighters[0], fighters[0].hp + 1);
    expect(g.inv.coins).toBeGreaterThan(coins);
    expect(g.colosseum.toJSON()).toMatchObject({ wins: 1, streak: 1, totalWins: 1 });
    for (let i = 0; i < 40; i++) g.tick(0.05);
    expect(g.villagers.list.some((v) => v.id === target.id)).toBe(true);
  }, 60000);
});
