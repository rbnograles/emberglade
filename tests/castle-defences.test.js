import { describe, it, expect } from 'vitest';
import { Game } from '../src/game/game.js';
import { castleTowers } from '../src/world/structures.js';
import { villagersOf } from '../src/game/villagers.js';
import { garrisonPosts } from '../src/game/garrison.js';

const castleOf = (g) => g.gen.settlementsNear(g.player.spawn.x, g.player.spawn.z, 2400).find((st) => st.kind === 'castle');
const courtOf = (c) => ({ cx: c.x + c.court.dx, cz: c.z + c.court.dz });
// the south-east corner tower of the outer wall, and a spot due south of it outside the wall
const CORNER = 43;

describe('the raised outer wall', () => {
  it('stands six storeys with teeth on top and a walk behind them', () => {
    const g = new Game({ seed: 1 }), c = castleOf(g), w = g.world, { cx, cz } = courtOf(c);
    for (const [x, z] of [[cx + 20, cz - 45], [cx - 45, cz + 20], [cx + 30, cz + 45]]) {
      for (let l = 0; l < 6; l++) expect(w.getAt(x, z, l).t).toMatch(/wall/);
      expect(w.getAt(x, z, 6).t).toBe('battlement');
    }
    // the walk is the storey of the teeth, one tile wide, inside the wall
    expect(w.getFloor(cx + 20, cz - 44, 6)).toBe('stone_floor');
    expect(w.getAt(cx + 20, cz - 44, 0)).toBeNull(); // open beneath
    expect(w.getFloor(cx + 20, cz - 43, 6)).toBeNull();
    // and it runs across the gatehouse
    expect(w.getFloor(cx, cz + 43, 6)).toBe('stone_floor');
    expect(w.getAt(cx, cz + 43, 0)).toBeNull(); // the way in beneath it stays open
  });

  it('opens each tower onto the walk and under a spire, with a weapon for it', () => {
    const g = new Game({ seed: 1 }), c = castleOf(g), w = g.world;
    const towers = castleTowers(c);
    expect(towers.filter((t) => t.kind === 'ballista').length).toBe(7);
    expect(towers.filter((t) => t.kind === 'cannon').length).toBe(2);
    for (const t of towers) {
      expect(w.getRoof(t.x, t.z, t.top)).toMatch(/^spire/);
      expect(w.getAt(t.x + 1, t.z, 0).t).toBe('stone_stairs'); // the stair in the middle, from the ground
      expect(w.getAt(t.x - 1, t.z, 1).t).toBe('stone_stairs'); // the next flight, the other way
    }
    // a door from every tower onto the walk, on the storey of the teeth
    for (const t of towers) {
      let doors = 0;
      for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) if (w.getAt(t.x + dx, t.z + dz, 6)?.t === 'door') doors++;
      expect(doors, t.x + ',' + t.z).toBeGreaterThan(0);
    }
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
    expect(g.defences.size).toBe(9);
    for (const w of g.defences.values()) expect(w.yaw).toBe(w.rest);
    expect([...g.defences.values()].filter((w) => w.kind === 'cannon').length).toBe(2);
  });

  it('mounts each weapon at the top of its tower', () => {
    const { g, c } = setup();
    for (const t of castleTowers(c)) {
      const w = g.defences.get(t.x + ',' + t.z);
      expect(w.y).toBeGreaterThan(g.gen.tile(t.x, t.z).h + t.top * 1.5);
    }
  });

  it('turns a ballista onto a creature before it looses', () => {
    const { g, cx, cz } = setup();
    const foe = g.spawnEnemy(cx + CORNER + 0.5, cz + 58.5, 'brute'); // due south of the south-east corner tower
    const w = g.defences.get((cx + CORNER) + ',' + (cz + CORNER));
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
    g.disasters.ruins.push({ x: cx + CORNER, z: cz + CORNER, day: g.day });
    const foe = g.spawnEnemy(cx + 50.5, cz + 50.5, 'brute');
    for (let i = 0; i < 100; i++) g.updateDefences(0.05);
    expect(g.defences.get((cx + CORNER) + ',' + (cz + CORNER)).ruined).toBe(true);
    expect(foe.hp).toBe(14);
  });
});

describe('the garrison', () => {
  // the round towers carry spires, not walks, so no archers are posted on the walls
  it('has no archers on the walls: a king, knights, soldiers and the guild master in the hall', () => {
    const g = new Game({ seed: 1 }), c = castleOf(g);
    const people = villagersOf(c, g.seed);
    expect(people.filter((v) => v.archer)).toHaveLength(0);
    const garrison = people.filter((v) => v.guard);
    expect(garrison.length).toBe(garrisonPosts(c).length);
    // a post with something built on it is left out, so count the ranks the posts give
    for (const rank of ['king', 'knight', 'elite', 'soldier']) {
      expect(garrison.filter((v) => v.rank === rank).length, rank).toBe(garrisonPosts(c).filter((p) => p[2] === rank).length);
    }
    expect(garrison.filter((v) => v.rank === 'king').length).toBeLessThanOrEqual(1);
    expect(garrison.filter((v) => v.rank === 'soldier').length).toBeGreaterThan(3);
    expect(people.filter((v) => v.role === 'guildmaster')).toHaveLength(1);
    expect(new Set(people.map((v) => v.name)).size).toBe(people.length); // no two share a name
  });
});
