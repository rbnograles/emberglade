import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { LIGHT_RADIUS, RUIN_RADIUS } from '../../src/world/generation/worldgen.js';
import { ITEMS } from '../../src/game/equipment/items.js';
import { OBJECTS } from '../../src/world/features/objects.js';
import { CHEST_TIERS } from '../../src/world/features/chests.js';

// every test here plans many squares of the landmark grid, and builds whole games
describe('treasure, the lit coast and the ruin', { timeout: 60000 }, () => {
  const games = new Map();
  const worldFor = (seed) => {
    if (!games.has(seed)) games.set(seed, new Game({ seed, landmarks: 1 }));
    return games.get(seed);
  };
  // the first landmark of a kind over a few seeds: { g, lm }. (The middle of a world may be open sea, so
  // each world is searched 1,500 tiles out, which costs less than building more worlds.)
  const find = (kind) => {
    for (let seed = 1; seed < 14; seed++) {
      const g = worldFor(seed);
      for (let cz = -16; cz < 16; cz++) for (let cx = -16; cx < 16; cx++) {
        const lm = g.gen.landmarkFor(cx, cz);
        if (lm?.kind === kind) return { g: new Game({ seed, landmarks: 1 }), lm };
      }
    }
    throw new Error('no ' + kind);
  };
  const standBy = (g, x, z) => Object.assign(g.player, { x: x + 0.5, z: z + 0.5, y: g.ground(x + 0.5, z + 0.5), vy: 0 });
  const hold = (g, id, n = 1) => {
    g.inv.add(id, n);
    g.selected = g.inv.slots.findIndex((s) => s?.id === id);
  };

  it('puts a treasure chest, not an empty one, in the lighthouse, the ruin and the wreck', () => {
    for (const kind of ['lighthouse', 'ruin', 'wreck']) {
      const { g, lm } = find(kind);
      let seen = null;
      for (const [key, cell] of lm.cells) {
        const [dx, dz] = key.split(',').map(Number);
        if (cell.obj?.t === 'treasure_chest') seen = cell.obj;
        for (const u of Object.values(cell.up ?? {})) if (u.obj?.t === 'treasure_chest') seen = u.obj;
      }
      expect(seen, kind).toBeTruthy();
      expect(seen.tier).toBeGreaterThan(0);
      expect(g.gen.settledCell(lm.x, lm.z)).toBeTruthy();
    }
    expect(OBJECTS.treasure_chest.hoard.some(([id]) => id === 'treasure_map')).toBe(true);
    expect(OBJECTS.sunken_chest.hoard.some(([id]) => id === 'treasure_map')).toBe(true);
    expect(ITEMS.treasure_map.map).toBe(true);
  });

  it('opens a chest on an upper storey, and leaves it open there', () => {
    const { g, lm } = find('ruin');
    const x = lm.x, z = lm.z; // the chest stands on the beam at the middle, a room storey (2 blocks) up
    expect(g.world.getAt(x, z, 2).t).toBe('treasure_chest');
    standBy(g, x, z + 1);
    g.player.y = g.gen.tile(x, z).h + 2; // up on the beam (layer 2)
    g.give('coin', 0);
    expect(g.interact(x, z)).toBe(true);
    expect(g.world.getAt(x, z, 2).t).toBe('treasure_open');
    expect(g.world.get(x, z)?.t).not.toBe('treasure_open'); // not the ground floor of that tile
  });

  describe('buried treasure', () => {
    it('lies 10 to 24 tiles from every landmark, on open dry ground, the same every time', () => {
      const { g, lm } = find('cottage');
      const c = g.gen.cacheFor(lm);
      expect(c).toBeTruthy();
      const d = Math.hypot(c.x - lm.x, c.z - lm.z);
      expect(d).toBeGreaterThanOrEqual(9.5);
      expect(d).toBeLessThanOrEqual(24.5);
      const t = g.gen.tile(c.x, c.z);
      expect(t.water || t.lava || t.settled || t.shore).toBeFalsy();
      const again = new Game({ seed: g.seed, landmarks: 1 });
      expect(again.gen.cacheFor(again.gen.landmarkAt(lm.x, lm.z))).toEqual(c);
      const chest = g.gen.object(c.x, c.z);
      expect(chest.t).toBe('treasure_chest');
      expect(chest.tier).toBeGreaterThan(0);
      expect(chest.tier).toBeLessThan(CHEST_TIERS.length);
    });

    it('is marked by reading a map, which is used up, and not marked twice', () => {
      const { g, lm } = find('cottage');
      const c = g.gen.cacheFor(lm);
      standBy(g, lm.x, lm.z + 8);
      hold(g, 'treasure_map', 3);
      const toasts = [];
      g.on((type, data) => type === 'toast' && toasts.push(data.text));
      g.secondary(lm.x, lm.z + 9, false);
      expect(g.markers.some((m) => m.treasure)).toBe(true);
      const mark = g.markers.find((m) => m.treasure);
      expect(g.gen.cacheFor(g.gen.landmarkAt(lm.x, lm.z))).toEqual(c);
      expect(g.inv.count('treasure_map')).toBe(2);
      expect(toasts.some((t) => /Buried treasure \d+ tiles to the/.test(t))).toBe(true);
      // the nearest of the unopened ones: not this one again
      const before = g.markers.length;
      g.secondary(lm.x, lm.z + 9, false);
      expect(g.markers.filter((m) => m.treasure && m.x === mark.x && m.z === mark.z)).toHaveLength(1);
      expect(g.markers.length).toBeGreaterThanOrEqual(before);
    });

    it('opens the world map on the treasure it marks, to glide there from the player', () => {
      const { g, lm } = find('cottage');
      standBy(g, lm.x, lm.z + 8);
      hold(g, 'treasure_map');
      const opened = [];
      g.on((type, data) => type === 'survey' && opened.push(data));
      g.secondary(lm.x, lm.z + 9, false);
      const mark = g.markers.find((m) => m.treasure);
      expect(opened).toHaveLength(1);
      const [s] = opened;
      expect(s).toMatchObject({ x: mark.x, z: mark.z, name: 'Buried treasure', color: mark.color, fly: true });
      expect(s.distance).toBe(Math.round(Math.hypot(mark.x - g.player.x, mark.z - g.player.z)));
      expect(s.way).toMatch(/^(north|south|east|west)/);
      expect(s.note).toMatch(/chest/i); // what to do there, on the map's card
    });

    it('is not marked when every cache nearby is opened, and then the map is kept', () => {
      const { g, lm } = find('cottage');
      // every cache the map could show from where the player stands, 8 tiles off (it looks 400 tiles out)
      for (const near of g.gen.landmarksNear(lm.x, lm.z, 420)) {
        const c = g.gen.cacheFor(near);
        if (c) g.world.set(c.x, c.z, { t: 'treasure_open' });
      }
      standBy(g, lm.x, lm.z + 8);
      hold(g, 'treasure_map');
      const opened = [];
      g.on((type, data) => type === 'survey' && opened.push(data));
      g.secondary(lm.x, lm.z + 9, false);
      expect(g.markers.some((m) => m.treasure)).toBe(false);
      expect(g.inv.count('treasure_map')).toBe(1);
      expect(opened).toHaveLength(0); // nothing to show: the map stays shut
    });

    it('is left out of a world saved before landmarks', () => {
      const { g, lm } = find('cottage');
      const c = g.gen.cacheFor(lm);
      g.gen.noLandmarks = true;
      g.gen.cache.clear();
      expect(g.gen.object(c.x, c.z)?.t).not.toBe('treasure_chest');
    });

    it('stays left out of that world when it is saved again, and a new world is marked as having them', () => {
      const old = new Game({ seed: 3 }); // a save with no `landmarks`: a world from before them
      expect(old.gen.noLandmarks).toBe(true);
      expect(new Game(JSON.parse(JSON.stringify(old.serialize()))).gen.noLandmarks).toBe(true);
      expect(new Game(null).serialize().landmarks).toBe(1);
    });
  });

  describe('the lit lighthouse', () => {
    it('keeps night creatures out of its light and burns away those inside, but not beyond', () => {
      const { g, lm } = find('lighthouse');
      expect(g.gen.litNear(lm.x, lm.z)).toBe(true);
      expect(g.gen.litNear(lm.x + LIGHT_RADIUS - 1, lm.z)).toBe(true);
      expect(g.gen.litNear(lm.x + LIGHT_RADIUS + 3, lm.z)).toBe(false);
      // inside its circle nothing can stand
      let tried = 0;
      for (let dx = -20; dx <= 20; dx += 4) for (let dz = -20; dz <= 20; dz += 4) {
        const x = lm.x + dx, z = lm.z + dz;
        if (!g.gen.tile(x, z).water && Math.hypot(dx, dz) < LIGHT_RADIUS - 2) {
          expect(g.enemyCanStand(x + 0.5, z + 0.5), `${dx},${dz}`).toBe(false);
          tried++;
        }
      }
      expect(tried).toBeGreaterThan(5);
      // and one that was already in is burnt away
      g.time = 0.7;
      g.spawnTimer = g.golemTimer = Infinity;
      const foe = g.spawnEnemy(lm.x + 8.5, lm.z + 8.5, 'gloomling', g.gen.tile(lm.x + 8, lm.z + 8).h);
      for (let i = 0; i < 90; i++) g.updateEnemies(1 / 30);
      expect(g.enemies.includes(foe)).toBe(false);
    });

    it('has a bed in the lamp room, safe to sleep in', () => {
      const { g, lm } = find('lighthouse');
      let bed = null;
      for (const [key, cell] of lm.cells) {
        const [dx, dz] = key.split(',').map(Number);
        for (const [l, u] of Object.entries(cell.up ?? {})) if (u.obj?.t === 'bed') bed = { x: lm.x + dx, z: lm.z + dz, l: +l };
      }
      expect(bed).toBeTruthy();
      expect(g.world.getAt(bed.x, bed.z, bed.l).t).toBe('bed');
      expect(g.world.getFloor(bed.x, bed.z, bed.l)).toBeTruthy();
    });
  });

  describe('restoring the ruined house', () => {
    const hearthOf = (g, lm) => ({ x: lm.x, z: lm.z + 1 });

    it('asks for stone, wood and a light, and takes nothing until it has them all', () => {
      const { g, lm } = find('ruin');
      const h = hearthOf(g, lm);
      expect(g.world.getAt(h.x, h.z, 0).t).toBe('ruin_hearth');
      standBy(g, h.x, h.z + 1);
      const toasts = [];
      g.on((type, data) => type === 'toast' && toasts.push(data.text));
      g.inv.add('stone', 30);
      g.inv.add('wood', 14); // one short
      hold(g, 'torch');
      expect(g.interact(h.x, h.z)).toBe(true);
      expect(toasts.some((t) => /To restore the house/.test(t))).toBe(true);
      expect(g.inv.count('stone')).toBe(30);
      expect(g.world.getAt(h.x, h.z, 0).t).toBe('ruin_hearth');
      expect(g.gen.restored.has(lm.key)).toBe(false);
    });

    it('builds the house again from placed pieces, lights its hearth and spends what it asked', () => {
      const { g, lm } = find('ruin');
      const h = hearthOf(g, lm);
      standBy(g, h.x, h.z + 1);
      g.inv.add('stone', 35);
      g.inv.add('wood', 15);
      hold(g, 'torch');
      const xp = g.progress.xp;
      expect(g.interact(h.x, h.z)).toBe(true);
      expect(g.inv.count('stone')).toBe(5);
      expect(g.inv.count('wood')).toBe(0);
      expect(g.progress.xp).toBeGreaterThan(xp);
      expect(g.gen.restored.has(lm.key)).toBe(true);
      expect(g.world.get(h.x, h.z)).toBe(null); // the cold hearth is gone from the doorway
      expect(g.world.get(lm.x - 1, lm.z + 1).t).toBe('campfire'); // and the fire is lit beside it
      // every wall of the house stands on the ground storey, but for the door; the chest on the beam is kept
      const ring = [[-3, 0], [3, 0], [0, -3], [-1, -3], [1, 3], [-1, 3], [-3, 1], [3, 1]];
      for (const [dx, dz] of ring) expect(g.world.getAt(lm.x + dx, lm.z + dz, 0)?.t, `${dx},${dz}`).toMatch(/wall|window/);
      expect(g.world.getAt(lm.x, lm.z + 3, 0).t).toBe('door');
      expect(g.world.getAt(lm.x, lm.z, 2).t).toBe('treasure_chest');
      // whole walls up to a flat roof behind a parapet (layer 6), and the fallen bricks inside cleared away
      for (const [dx, dz] of [[3, 1], [0, 3], [-1, 3]]) expect(g.world.getAt(lm.x + dx, lm.z + dz, 4)?.t, `${dx},${dz}`).toBe('stone_brick_wall');
      for (const [dx, dz] of [[0, 0], [2, 2], [3, 3]]) expect(g.world.getFloor(lm.x + dx, lm.z + dz, 6), `${dx},${dz}`).toBeTruthy();
      expect(g.world.getAt(lm.x + 3, lm.z + 3, 6).t).toBe('battlement');
      expect(g.world.get(lm.x + 2, lm.z + 2)).toBe(null);
      // a bed to sleep in, a chest and lanterns upstairs (layer 2)
      expect(g.world.getAt(lm.x, lm.z + 1, 2).t).toBe('bed');
      expect(g.world.getAt(lm.x + 1, lm.z + 1, 2).t).toBe('chest');
      expect(g.world.getAt(lm.x - 1, lm.z + 1, 2).t).toBe('lantern');
      // the hearth is a lit fire now: using it again restores nothing and costs nothing
      g.inv.add('stone', 30);
      g.inv.add('wood', 15);
      g.interact(h.x, h.z);
      expect(g.inv.count('stone')).toBe(35);
      expect(g.inv.count('wood')).toBe(15);
    });

    it('can be walked into by its door, and its stairs come out where there is room to walk on', () => {
      const { g, lm } = find('ruin');
      const h = hearthOf(g, lm);
      standBy(g, h.x, h.z + 1);
      g.inv.add('stone', 30);
      g.inv.add('wood', 15);
      hold(g, 'torch');
      g.interact(h.x, h.z);
      g.world.setAt(lm.x, lm.z + 3, 0, { ...g.world.getAt(lm.x, lm.z + 3, 0), open: true }); // the door, opened
      // flood the free ground from outside the door: the hall is reached
      const y = g.gen.tile(lm.x, lm.z).h, step = 0.25, seen = new Set(), queue = [[lm.x + 0.5, lm.z + 4.5]];
      const key = (x, z) => Math.round(x / step) + ',' + Math.round(z / step);
      let reachedHall = false;
      while (queue.length && !reachedHall) {
        const [x, z] = queue.pop();
        if (Math.abs(x - lm.x) > 6 || Math.abs(z - lm.z) > 6 || seen.has(key(x, z)) || g.blocked(x, z, 0.28, false, y)) continue;
        seen.add(key(x, z));
        if (Math.abs(x - (lm.x + 0.5)) < 0.3 && Math.abs(z - (lm.z + 0.5)) < 0.3) reachedHall = true;
        for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]]) queue.push([x + dx, z + dz]);
      }
      expect(reachedHall, 'the hall can be reached through the door').toBe(true);
      // upstairs (layer 2), the tile where the stair comes out and the two beside it on the loft are clear
      for (const [dx, dz] of [[1, -2], [0, -2], [-1, -2]]) expect(g.world.getAt(lm.x + dx, lm.z + dz, 2), `${dx},${dz}`).toBe(null);
    });

    it('lays no piece over what the player built there, and clears a floor from the headroom of a stair', () => {
      const { g, lm } = find('ruin');
      const h = hearthOf(g, lm);
      // the player built a wall of their own, and a floor where a stair needs room
      g.world.setAt(lm.x - 1, lm.z + 1, 2, { t: 'chest', placed: true });
      g.world.setFloor(lm.x + 1, lm.z, 2, 'wood_floor'); // over the first stair's foot
      standBy(g, h.x, h.z + 1);
      g.inv.add('stone', 30);
      g.inv.add('wood', 15);
      hold(g, 'torch');
      g.interact(h.x, h.z);
      expect(g.world.getAt(lm.x - 1, lm.z + 1, 2).t).toBe('chest'); // theirs, not the lantern
      expect(g.world.getFloor(lm.x + 1, lm.z, 2)).toBe(null); // the headroom of the stair at (1,0)
    });

    it('keeps a warded circle, remembered in the save, and the map names it', () => {
      const { g, lm } = find('ruin');
      expect(g.gen.litNear(lm.x, lm.z)).toBe(false);
      const h = hearthOf(g, lm);
      standBy(g, h.x, h.z + 1);
      g.inv.add('stone', 30);
      g.inv.add('wood', 15);
      hold(g, 'lantern');
      g.interact(h.x, h.z);
      expect(g.gen.litNear(lm.x + RUIN_RADIUS - 2, lm.z)).toBe(true);
      expect(g.gen.litNear(lm.x + RUIN_RADIUS + 3, lm.z)).toBe(false);
      const saved = JSON.parse(JSON.stringify(g.serialize()));
      expect(saved.restored).toContain(lm.key);
      const again = new Game(saved);
      expect(again.gen.restored.has(lm.key)).toBe(true);
      expect(again.gen.litNear(lm.x, lm.z)).toBe(true);
      expect(again.world.getAt(lm.x - 1, lm.z + 1, 0).t).toBe('campfire'); // the built pieces came back with it
    });
  });
});
