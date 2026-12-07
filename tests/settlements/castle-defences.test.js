import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { castleTowers } from '../../src/world/settlements/structures.js';
import { villagersOf } from '../../src/game/settlements/villagers.js';
import { garrisonPosts } from '../../src/game/settlements/garrison.js';
import { STOREY } from '../../src/world/generation/worldstate.js';

const castleOf = (g) => g.gen.settlementsNear(g.player.spawn.x, g.player.spawn.z, 3600).find((st) => st.kind === 'castle');
const courtOf = (c) => ({ cx: c.x + c.court.dx, cz: c.z + c.court.dz, gz: c.z + c.court.dz + (c.court.gateOffsetZ ?? 132) });

describe('the raised outer wall', () => {
  it('stands six storeys (12 unit layers) with teeth on layer 12 and a walk behind them', () => {
    const g = new Game({ seed: 1 }), c = castleOf(g), w = g.world, { cx, gz } = courtOf(c);
    const wallSamples = [];
    for (const [k, cell] of c.cells) {
      if (cell.up?.[12]?.obj?.t === 'battlement' && cell.obj?.t && /wall|slit/.test(cell.obj.t)) {
        const [dx, dz] = k.split(',').map(Number);
        const x = c.x + dx, z = c.z + dz;
        if (w.getAt(x, z, 12)?.t === 'battlement' && w.getAt(x, z, 0)?.t?.match(/wall|slit/)) {
          wallSamples.push([x, z]);
          if (wallSamples.length >= 3) break;
        }
      }
    }
    expect(wallSamples.length).toBe(3);
    for (const [x, z] of wallSamples) {
      for (let l = 0; l < 12; l++) expect(w.getAt(x, z, l).t).toMatch(/wall|slit/);
      expect(w.getAt(x, z, 12).t).toBe('battlement');
    }
    for (const z of [gz - 3, gz - 2, gz - 1]) expect(w.getFloor(cx, z, 12)).toBe('stone_floor'); // through the gatehouse
    expect(w.getAt(cx, gz - 1, 0)).toBeNull(); // the way in beneath it stays open
  });

  it('opens each tower onto the walk, and arms its open top', () => {
    const g = new Game({ seed: 1 }), c = castleOf(g), w = g.world;
    const towers = castleTowers(c);
    expect(towers.filter((t) => t.kind === 'ballista').length).toBeGreaterThanOrEqual(4);
    expect(towers.filter((t) => t.kind === 'cannon').length).toBe(2);
    for (const t of towers) {
      expect(w.getAt(t.x, t.z, t.top).t).toBe(t.kind + '_mount');
      expect(w.getRoof(t.x, t.z, t.top)).toBeNull();
      expect(w.getAt(t.x + 3, t.z, t.top).t).toBe('battlement');
    }
  });

  it('can be climbed: up a tower and out along the walk', () => {
    const g = new Game({ seed: 1 }), c = castleOf(g), p = g.player;
    const walk = (x1, z1) => {
      for (let i = 0; i < 600 && Math.hypot(x1 - p.x, z1 - p.z) > 0.08; i++) {
        const d = Math.hypot(x1 - p.x, z1 - p.z), s = Math.min(0.05, d);
        g.move(((x1 - p.x) / d) * s, ((z1 - p.z) / d) * s);
        g.physics(0.016, false);
      }
    };
    // Pick a gate cannon tower (always flat ground at outer court height, open inward north door)
    const tower = castleTowers(c).find((t) => t.kind === 'cannon');
    const tx = tower.x, tz = tower.z, at = (dx, dz) => walk(tx + dx + 0.5, tz + dz + 0.5);
    g.world.setAt(tx, tz - 3, 0, { ...g.world.getAt(tx, tz - 3, 0), open: true });
    Object.assign(p, { x: tx + 0.5, z: tz + 0.5, y: g.ground(tx + 0.5, tz + 0.5), vy: 0 });
    at(0, 1);
    at(1, 1);
    at(1, -2); // climbs the 2-tile 1x1x1 flight (1,0)->(1,-1) onto landing (1,-2) at layer 2
    expect(g.playerLevel).toBe(2);
    for (let l = 1; l < 6; l++) {
      const s = l % 2 ? -1 : 1;
      at(0, -2);
      at(0, 1);
      at(s, 1);
      at(s, -2);
    }
    expect(g.playerLevel).toBe(12);
    expect(p.y).toBeCloseTo(g.ground(p.x, p.z) + 12 * STOREY);
  });
});

describe('tower weapons', () => {
  const setup = () => {
    const g = new Game({ seed: 1 }), c = castleOf(g), { cx, cz, gz } = courtOf(c);
    const ballista = castleTowers(c).find((t) => t.kind === 'ballista');
    const cannon = castleTowers(c).find((t) => t.kind === 'cannon');
    g.player.x = ballista.x + 12;
    g.player.z = ballista.z + 12;
    g.updateDefences(0.3);
    return { g, c, cx, cz, gz, ballista, cannon };
  };

  it('keeps a weapon on every tower, facing out over the wall', () => {
    const { g, c } = setup();
    expect(g.defences.size).toBe(castleTowers(c).length);
    for (const w of g.defences.values()) expect(w.yaw).toBe(w.rest);
    expect([...g.defences.values()].filter((w) => w.kind === 'cannon').length).toBe(2);
  });

  it('turns a ballista onto a creature before it looses', () => {
    const { g, ballista } = setup();
    const ox = Math.sin(ballista.rest) * 14, oz = Math.cos(ballista.rest) * 14;
    const foe = g.spawnEnemy(ballista.x + ox, ballista.z + oz, 'brute');
    const w = g.defences.get(ballista.x + ',' + ballista.z);
    w.yaw = w.rest + Math.PI / 2;
    let loosed = 0;
    g.on((type) => { if (type === 'bolt') loosed++; });
    g.updateDefences(0.3);
    expect(loosed).toBe(0); // still turning
    for (let i = 0; i < 40; i++) g.updateDefences(0.05);
    expect(loosed).toBeGreaterThan(0);
    expect(foe.hp).toBeLessThan(14);
  });

  it('lobs a cannon ball that hurts every creature near where it lands', () => {
    const { g, cx, gz, cannon } = setup();
    g.player.x = cx + 0.5;
    g.player.z = gz + 20.5;
    g.updateDefences(0.3);
    const a = g.spawnEnemy(cannon.x + 0.5, gz + 16.5, 'brute'), b = g.spawnEnemy(cannon.x + 1.5, gz + 16.5, 'brute');
    let blasts = 0, bolts = 0;
    g.on((type) => { if (type === 'blast') blasts++; if (type === 'bolt') bolts++; });
    for (let i = 0; i < 200 && !blasts; i++) g.updateDefences(0.05);
    expect(blasts).toBeGreaterThan(0);
    expect(bolts).toBe(0);
    expect(a.hp).toBeLessThan(14);
    expect(b.hp).toBeLessThan(14);
  });

  it('stays silent on a tower a disaster has broken', () => {
    const { g, ballista } = setup();
    g.disasters.ruins.push({ x: ballista.x, z: ballista.z, day: g.day });
    const ox = Math.sin(ballista.rest) * 10, oz = Math.cos(ballista.rest) * 10;
    const foe = g.spawnEnemy(ballista.x + ox, ballista.z + oz, 'brute');
    for (let i = 0; i < 100; i++) g.updateDefences(0.05);
    expect(g.defences.get(ballista.x + ',' + ballista.z).ruined).toBe(true);
    expect(foe.hp).toBe(14);
  });
});

describe('archers on the walls', () => {
  it('posts archers along both wall-walks, high on each', () => {
    const g = new Game({ seed: 1 }), c = castleOf(g);
    const people = villagersOf(c, g.seed), archers = people.filter((v) => v.archer);
    expect(archers.length).toBe(32);
    const garrison = people.filter((v) => !v.archer && v.guard);
    expect(garrison.length).toBe(garrisonPosts(c).length);
    expect(garrison.filter((v) => v.rank === 'king').length).toBe(1);
    expect(garrison.filter((v) => v.rank === 'knight').length).toBe(2);
    expect(people.filter((v) => v.role === 'guildmaster')).toHaveLength(1);
    expect(new Set(people.map((v) => v.name)).size).toBe(people.length);
    for (const v of archers) {
      expect(v).toMatchObject({ guard: true, role: 'guard' });
      expect([12, 18]).toContain(v.level);
      expect(g.world.getFloor(Math.floor(v.x), Math.floor(v.z), v.level)).toMatch(/^(stone_floor|paving)$/);
    }
  });

  it('shoots down a creature outside the wall, and the kill is not the player\'s', () => {
    const g = new Game({ seed: 1 }), c = castleOf(g), { cx, cz } = courtOf(c);
    Object.assign(g.player, { x: cx + 0.5, z: cz + 0.5 });
    g.villagers.tick(0.1);
    const archer = g.villagers.list.find((v) => v.archer && v.level === 12);
    const foe = g.spawnEnemy(archer.x + archer.post.ox * 10, archer.z + archer.post.oz * 10, 'brute'), xp = g.progress.xp;
    let arrows = 0;
    g.on((type) => { if (type === 'arrow') arrows++; });
    for (let i = 0; i < 600 && g.enemies.includes(foe); i++) {
      g.villagers.tick(0.05);
      g.updateDefences(0.05);
    }
    expect(arrows).toBeGreaterThan(0);
    expect(g.enemies.includes(foe)).toBe(false);
    expect(g.progress.xp).toBe(xp);
  });

  it('paces its stretch of the walk and never leaves it', () => {
    const g = new Game({ seed: 1 }), c = castleOf(g), { cx, cz } = courtOf(c);
    Object.assign(g.player, { x: cx + 0.5, z: cz + 0.5 });
    g.villagers.tick(0.1);
    const archers = g.villagers.list.filter((v) => v.archer);
    expect(archers.length).toBe(32);
    for (let i = 0; i < 2000; i++) g.villagers.tick(0.05);
    expect(archers.some((v) => Math.hypot(v.x - v.post.x, v.z - v.post.z) > 0.5)).toBe(true);
    for (const v of archers) {
      expect(Math.hypot(v.x - v.post.x, v.z - v.post.z)).toBeLessThanOrEqual(v.post.reach + 1e-6);
      expect(g.world.getFloor(Math.floor(v.x), Math.floor(v.z), v.level)).toMatch(/^(stone_floor|paving)$/);
    }
  });

  it('can be talked to up on the walk, not from the yard below', () => {
    const g = new Game({ seed: 1 }), c = castleOf(g), { cx, cz } = courtOf(c);
    Object.assign(g.player, { x: cx + 0.5, z: cz + 0.5 });
    g.villagers.tick(0.1);
    const v = g.villagers.list.find((x) => x.archer && x.level === 12);
    Object.assign(g.player, { x: v.x, z: v.z + 1.2, y: g.ground(v.x, v.z + 1.2) });
    expect(g.villagers.near()).toBe(null);
    g.player.y += 12 * STOREY;
    expect(g.villagers.near()).toBe(v);
  });
});
