import { describe, it, expect } from 'vitest';
import { Game } from '../src/game/game.js';
import { castleTowers } from '../src/world/structures.js';
import { villagersOf } from '../src/game/villagers.js';
import { garrisonPosts } from '../src/game/garrison.js';
import { STOREY } from '../src/world/worldstate.js';

const castleOf = (g) => g.gen.settlementsNear(g.player.spawn.x, g.player.spawn.z, 2400).find((st) => st.kind === 'castle');
const courtOf = (c) => ({ cx: c.x + c.court.dx, cz: c.z + c.court.dz });

describe('the raised outer wall', () => {
  it('stands two storeys with teeth on top and a walk behind them', () => {
    const g = new Game({ seed: 1 }), c = castleOf(g), w = g.world, { cx, cz } = courtOf(c);
    for (const [x, z] of [[cx + 20, cz - 45], [cx - 45, cz + 20], [cx + 30, cz + 45]]) {
      expect(w.getAt(x, z, 0).t).toMatch(/wall/);
      expect(w.getAt(x, z, 1).t).toMatch(/wall/);
      expect(w.getAt(x, z, 2).t).toBe('battlement');
    }
    expect(w.getFloor(cx + 20, cz - 44, 2)).toBe('stone_floor');
    expect(w.getFloor(cx + 20, cz - 43, 2)).toBe('stone_floor');
    expect(w.getAt(cx + 20, cz - 44, 0)).toBeNull(); // open beneath
    for (const z of [cz + 43, cz + 44]) expect(w.getFloor(cx, z, 2)).toBe('stone_floor'); // across the gate
    expect(w.getAt(cx, cz + 44, 0)).toBeNull(); // the way in beneath it stays open
  });

  it('opens each tower onto the walk, and arms its open top', () => {
    const g = new Game({ seed: 1 }), c = castleOf(g), w = g.world, { cx, cz } = courtOf(c);
    const towers = castleTowers(c);
    expect(towers.filter((t) => t.kind === 'ballista').length).toBe(6);
    expect(towers.filter((t) => t.kind === 'cannon').length).toBe(2);
    for (const t of towers) {
      expect(w.getAt(t.x, t.z, 3).t).toBe(t.kind + '_mount');
      expect(w.getRoof(t.x, t.z, 3)).toBeNull();
      expect(w.getAt(t.x + 2, t.z + 2, 3).t).toBe('battlement');
    }
    expect(w.getAt(cx + 44, cz + 42, 2)).toMatchObject({ t: 'door', open: true });
    expect(w.getAt(cx + 42, cz + 43, 2)).toMatchObject({ t: 'door', open: true, rotation: 1 });
    expect(w.getAt(cx + 3, cz + 43, 2)).toMatchObject({ t: 'door', open: true, rotation: 1 });
  });

  it('can be climbed: up a tower and out along the walk', () => {
    const g = new Game({ seed: 1 }), c = castleOf(g), p = g.player, { cx, cz } = courtOf(c);
    const walk = (x1, z1) => {
      for (let i = 0; i < 600 && Math.hypot(x1 - p.x, z1 - p.z) > 0.08; i++) {
        const d = Math.hypot(x1 - p.x, z1 - p.z), s = Math.min(0.05, d);
        g.move(((x1 - p.x) / d) * s, ((z1 - p.z) / d) * s);
        g.physics(0.016, false);
      }
    };
    // the east side tower: in at its south door, up two flights, out of its north door onto the walk
    const tx = cx + 44, tz = cz;
    g.world.setAt(tx, tz + 2, 0, { ...g.world.getAt(tx, tz + 2, 0), open: true });
    Object.assign(p, { x: tx + 0.5, z: tz + 3.5, y: g.ground(tx + 0.5, tz + 3.5), vy: 0 });
    walk(tx + 0.5, tz + 1.5);
    walk(tx + 1.5, tz + 1.5);
    walk(tx + 1.5, tz - 0.6); // the first flight rises toward -z
    expect(g.playerLevel).toBe(1);
    walk(tx + 0.5, tz - 0.5);
    walk(tx + 0.5, tz + 1.5);
    walk(tx - 0.5, tz + 1.5);
    walk(tx - 0.5, tz - 0.6); // the second flight
    expect(g.playerLevel).toBe(2);
    walk(tx + 0.5, tz - 0.5);
    walk(tx + 0.5, tz - 8.5); // out through the door and along the walk
    expect(p.z).toBeCloseTo(tz - 8.5, 1);
    expect(g.playerLevel).toBe(2);
    expect(p.y).toBeCloseTo(g.ground(p.x, p.z) + 2 * STOREY);
  });
});

describe('tower weapons', () => {
  const setup = () => {
    const g = new Game({ seed: 1 }), c = castleOf(g), { cx, cz } = courtOf(c);
    g.player.x = cx + 58.5;
    g.player.z = cz + 58.5;
    g.updateDefences(0.3); // the scan finds the castle's towers
    return { g, c, cx, cz };
  };

  it('keeps a weapon on every tower, facing out over the wall', () => {
    const { g } = setup();
    expect(g.defences.size).toBe(8);
    for (const w of g.defences.values()) expect(w.yaw).toBe(w.rest);
    expect([...g.defences.values()].filter((w) => w.kind === 'cannon').length).toBe(2);
  });

  it('turns a ballista onto a creature before it looses', () => {
    const { g, cx, cz } = setup();
    const foe = g.spawnEnemy(cx + 44.5, cz + 58.5, 'brute'); // due south of the south-east corner tower
    const w = g.defences.get((cx + 44) + ',' + (cz + 44));
    w.yaw = w.rest + Math.PI / 2;
    let loosed = 0;
    g.on((type) => { if (type === 'bolt') loosed++; });
    g.updateDefences(0.3);
    expect(loosed).toBe(0); // still turning
    for (let i = 0; i < 40; i++) g.updateDefences(0.05);
    expect(Math.abs(Math.atan2(Math.sin(w.yaw), Math.cos(w.yaw)))).toBeLessThan(0.25); // aimed due south
    expect(loosed).toBeGreaterThan(0);
    expect(foe.hp).toBeLessThan(14);
  });

  it('lobs a cannon ball that hurts every creature near where it lands', () => {
    const { g, cx, cz } = setup();
    g.player.x = cx + 0.5;
    g.player.z = cz + 66.5;
    // beyond every ballista's reach, in reach of the gate towers' cannons
    const a = g.spawnEnemy(cx + 5.5, cz + 62.5, 'brute'), b = g.spawnEnemy(cx + 6.5, cz + 62.5, 'brute');
    let blasts = 0, bolts = 0;
    g.on((type) => { if (type === 'blast') blasts++; if (type === 'bolt') bolts++; });
    for (let i = 0; i < 200 && !blasts; i++) g.updateDefences(0.05);
    expect(blasts).toBeGreaterThan(0);
    expect(bolts).toBe(0);
    expect(a.hp).toBeLessThan(14);
    expect(b.hp).toBeLessThan(14);
  });

  it('stays silent on a tower a disaster has broken', () => {
    const { g, cx, cz } = setup();
    g.disasters.ruins.push({ x: cx + 44, z: cz + 44, day: g.day });
    const foe = g.spawnEnemy(cx + 50.5, cz + 50.5, 'brute');
    for (let i = 0; i < 100; i++) g.updateDefences(0.05);
    expect(g.defences.get((cx + 44) + ',' + (cz + 44)).ruined).toBe(true);
    expect(foe.hp).toBe(14);
  });
});

describe('archers on the walls', () => {
  it('posts archers along both wall-walks, on storey 2', () => {
    const g = new Game({ seed: 1 }), c = castleOf(g);
    const people = villagersOf(c, g.seed), archers = people.filter((v) => v.archer);
    expect(archers.length).toBe(32);
    const garrison = people.filter((v) => !v.archer && v.guard);
    expect(garrison.length).toBe(garrisonPosts(c).length);
    expect(garrison.filter((v) => v.rank === 'king').length).toBe(1);
    expect(garrison.filter((v) => v.rank === 'knight').length).toBe(2);
    expect(people.filter((v) => v.role === 'guildmaster')).toHaveLength(1); // and the guild master in the hall
    expect(new Set(people.map((v) => v.name)).size).toBe(people.length); // no two share a name
    for (const v of archers) {
      expect(v).toMatchObject({ guard: true, role: 'guard', level: 2 });
      expect(g.world.getFloor(Math.floor(v.x), Math.floor(v.z), 2)).toBe('stone_floor');
    }
  });

  it('shoots down a creature outside the wall, and the kill is not the player\'s', () => {
    const g = new Game({ seed: 1 }), c = castleOf(g), { cx, cz } = courtOf(c);
    Object.assign(g.player, { x: cx + 0.5, z: cz - 30.5 });
    g.villagers.tick(0.1);
    const foe = g.spawnEnemy(cx + 0.5, cz - 56.5, 'brute'), xp = g.progress.xp;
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
    expect(archers.some((v) => Math.hypot(v.x - v.post.x, v.z - v.post.z) > 0.5)).toBe(true); // they do walk about
    for (const v of archers) {
      expect(Math.hypot(v.x - v.post.x, v.z - v.post.z)).toBeLessThanOrEqual(v.post.reach + 1e-6);
      expect(g.world.getFloor(Math.floor(v.x), Math.floor(v.z), 2)).toBe('stone_floor');
    }
  });

  it('can be talked to up on the walk, not from the yard below', () => {
    const g = new Game({ seed: 1 }), c = castleOf(g), { cx, cz } = courtOf(c);
    Object.assign(g.player, { x: cx + 0.5, z: cz + 0.5 });
    g.villagers.tick(0.1);
    const v = g.villagers.list.find((x) => x.archer && x.post.oz === -1 && Math.abs(x.post.z - (cz - 43.5)) < 0.01);
    Object.assign(g.player, { x: v.x, z: v.z + 1.2, y: g.ground(v.x, v.z + 1.2) });
    expect(g.villagers.near()).toBe(null);
    g.player.y += 2 * STOREY;
    expect(g.villagers.near()).toBe(v);
  });
});
