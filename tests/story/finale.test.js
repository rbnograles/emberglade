import { describe, it, expect } from 'vitest';
import { TWELVE_ORDER } from '../../src/game/creatures/mythics.js';
import { DEPTH, FLOOR_R, STEPS, TITAN_DZ, calderaGround } from '../../src/world/features/caldera.js';
import { THRONE, RISE_TIME } from '../../src/game/story/throne.js';
import { TITAN_HOME, WARDEN_SITE } from '../../src/game/story/finale.js';

const game = async (save = null) => {
  const { Game } = await import('../../src/game/simulation/game.js');
  return new Game(save, save ? undefined : { seed: 1, mode: 'story' });
};
const stand = (g, x, z) => Object.assign(g.player, { x, z, y: g.ground(x, z), vy: 0 });
const tick = (g) => { g.finale.wait = 0; g.finale.tick(1); };

describe('the Caldera of the Unmade', () => {
  it('is planned in the Volcano, kept in the save, and sunk with a stair and a throne', { timeout: 120000 }, async () => {
    const g = await game();
    const s = g.gen.caldera;
    expect(s).toBeTruthy();
    expect(g.gen.natural(s.x, s.z).biome).toBe('volcano');
    expect(s.floor).toBe(s.h - DEPTH);
    // the floor, the rim, and the stair rising a step a tile to the rim
    expect(g.gen.tile(s.x, s.z + 5).h).toBe(s.floor);
    expect(g.gen.tile(s.x + FLOOR_R + 2, s.z).h).toBe(s.h);
    for (let k = 0; k < STEPS; k++) expect(g.gen.tile(s.x, s.z + FLOOR_R - STEPS + 1 + k).h).toBe(s.floor + k * DEPTH / STEPS);
    expect(g.gen.settledCell(s.x, s.z + FLOOR_R - 2)?.obj?.t).toBe('stone_steps');
    // the seat behind the Titan's feet, at the throne's seat height
    expect(calderaGround(s, s.x, s.z + TITAN_DZ - 3, 0)).toBe(s.floor + THRONE.seatHeight);
    expect(g.gen.tile(s.x, s.z + TITAN_DZ).h).toBe(s.floor);
    // the Titan's arena takes in the whole floor, throne end and all: stepping out of it would heal it to full
    const arena = g.finale.arena(TITAN_HOME);
    for (const [dx, dz] of [[0, -FLOOR_R], [0, FLOOR_R], [-FLOOR_R, 0], [FLOOR_R, 0]]) expect(Math.hypot(s.x + dx + 0.5 - arena.x, s.z + dz + 0.5 - arena.z)).toBeLessThanOrEqual(arena.radius);
    const again = await game(JSON.parse(JSON.stringify(g.serialize())));
    expect([again.gen.caldera.x, again.gen.caldera.z]).toEqual([s.x, s.z]);
  });
});

describe('the Last Warden and the Titan on its throne', () => {
  it('Oswin keeps the stair, yields instead of dying, and that is the EX trial', { timeout: 120000 }, async () => {
    const g = await game();
    const s = g.gen.caldera;
    stand(g, s.warden.x, s.warden.z + 3);
    tick(g);
    const oswin = g.mercenaries.active.find((h) => h.pinnedSite === WARDEN_SITE);
    expect(oswin?.shortName).toBe('Oswin Lastlight');
    expect(oswin.lv).toBe(990);
    expect(oswin.suit).toBe('vigil');
    g.guild.rank = 'SSS';
    const q = { ...g.finale.wardenStep(), id: 'guild:trial', trial: true, rank: 'EX' };
    g.quests.active.set(q.id, q);
    g.mercenaries.struck(oswin, oswin.hp + 100);
    expect(g.finale.wardenBeaten).toBe(true);
    expect(oswin.hp).toBe(1);
    expect(g.mercenaries.active.includes(oswin)).toBe(false);
    expect(g.quests.ready(q)).toBe(true);
    tick(g);
    expect(g.mercenaries.active.some((h) => h.pinnedSite === WARDEN_SITE)).toBe(false); // he does not come back to fight
  });

  it('sits unharmed until the seals are held and the Warden beaten, then rises and can be bound', { timeout: 120000 }, async () => {
    const g = await game();
    const s = g.gen.caldera;
    stand(g, s.hall.x, s.hall.z);
    tick(g);
    const t = g.enemies.find((e) => e.home === TITAN_HOME);
    expect(t?.kind).toBe('unmade');
    expect(t.seated).toBe(true);
    expect(g.woundEnemy(t, 1e6, null, 0, 0, 0, 0)).toBe(0);
    tick(g);
    expect(t.seated).toBe(true); // no seals, no Warden beaten
    g.twelve.taken = [...TWELVE_ORDER];
    g.finale.wardenBeaten = true;
    tick(g);
    expect(t.seated).toBe(false);
    for (let i = 0; i < RISE_TIME * 10 + 2; i++) g.finale.hold(t, 0.1);
    expect(t.rise).toBe(1);
    t.hp = 0;
    g.killEnemy(t);
    expect(g.finale.bound).toBe(true);
    expect(g.titles.has('title_world_saver')).toBe(true); // Savior of Emberglade
    // bound: it sits on its throne for good
    tick(g);
    const back = g.enemies.find((e) => e.home === TITAN_HOME);
    expect(back.seated).toBe(true);
    g.twelve.done = true;
    g.finale.revealed = true;
    expect(g.finale.talk().join(' ')).toMatch(/twelve seals hold it/);
  });
});
