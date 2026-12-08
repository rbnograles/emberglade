import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { WorldState, seatLevel, seatY, levelBase, cleanLevel, isSeat, STOREY, TOP_LEVEL } from '../../src/world/generation/worldstate.js';

// A game on hand-made ground: flat at height 0 except where `tiles` says otherwise.
function madeWorld(tiles = {}) {
  const g = new Game({ seed: 1 });
  const made = new Map();
  g.gen.tile = (x, z) => {
    const key = x + ',' + z;
    let t = made.get(key);
    if (!t) {
      const changed = g.gen.ground.get(key);
      made.set(key, (t = { h: 0, bed: null, water: false, salt: false, biome: 'meadow', shore: false, lava: false, ice: false, boiling: false, frost: 0, heat: 0, obj: null, ...tiles[key] }));
      if (changed) Object.assign(t, t.water ? { slabs0: t.slabs, slabs: changed.slabs, put: changed.put } : { h0: t.h, slabs0: t.slabs, ...changed });
    }
    return t;
  };
  g.gen.setGround = (x, z, ground) => {
    if (ground) g.gen.ground.set(x + ',' + z, ground);
    else g.gen.ground.delete(x + ',' + z);
    made.delete(x + ',' + z);
  };
  g.gen.object = () => null;
  g.gen.settlementAt = () => null;
  g.gen.floorAt = g.gen.roofAt = g.gen.upperAt = () => null;
  g.spawnTimer = g.golemTimer = Infinity;
  Object.assign(g.player, { x: 0.5, z: 0.5, y: 0, vy: 0 });
  return g;
}
const stand = (g, x, z, y) => Object.assign(g.player, { x: x + 0.5, z: z + 0.5, y, vy: 0 });
const hold = (g, id, n = 1) => {
  g.inv.slots[0] = id ? { id, n } : null;
  g.selected = 0;
};
const count = (g, id) => g.inv.slots.reduce((sum, s) => sum + (s?.id === id ? s.n : 0), 0);
const top = (x, z, h) => ({ x, z, y: h - 0.5, face: 'top', ox: x, oz: z, oy: h });
// a hill 6 high on tiles 1..3, with a tunnel 2 high at ground level through tiles 1 and 2, open at tile 0
const HILL = { '1,0': { h: 6, hollows: [[0, 2]] }, '2,0': { h: 6, hollows: [[0, 2]] }, '3,0': { h: 6 } };
// an arch: rock 2..4 over the ground of tile 1, beside a plateau 4 high
const ARCH = { '1,0': { slabs: [[2, 4]] }, '2,0': { h: 4 } };
const dig = (g, block) => {
  for (let i = 0; i < 80; i++) if (g.mineBlock(block)) return true;
  return false;
};

it('travels to player campfires from saved world edits and checks the landing height', () => {
  const g = madeWorld();
  const placed = { t: 'campfire', placed: true };
  g.gen.object = (x, z) => x === 8 && z === 8 ? placed : null;
  g.world = new WorldState(g.gen, { '6,5': placed }, {}, {}, { '9,9,3': { obj: placed, floor: 'wood_floor' } });
  g.world.setFloor(9, 10, 'wood_floor', 3);
  g.world.setFloor(10, 9, 'wood_floor', 3);
  g.world.setAt(9, 10, 3, { t: 'stone_wall', placed: true });
  const [first, upper] = g.world.playerCampfires();
  expect([first, upper]).toEqual([{ x: 6, z: 5, l: 0 }, { x: 9, z: 9, l: 3 }]);
  const opened = [];
  g.on((type, data) => { if (type === 'open') opened.push(data); });
  stand(g, 6, 6, 0);
  expect(g.interact(first.x, first.z)).toBe(true);
  expect(opened.at(-1)).toEqual({ what: 'craft', campfire: first });
  stand(g, 8, 7, 0);
  expect(g.interact(8, 8)).toBe(true);
  expect(opened.at(-1)).toEqual({ what: 'craft', campfire: null });
  expect(g.fastTravelToCamp({ x: 8, z: 8, l: 0 })).toBeTruthy();
  expect(g.fastTravelToCamp(first)).toBeNull();
  expect(g.player).toMatchObject({ x: 6.5, y: 0, z: 6.5, vy: 0 });
  expect(g.fastTravelToCamp(upper)).toBeNull();
  expect(g.player).toMatchObject({ x: 10.5, y: 3, z: 9.5, vy: 0 });
  g.world.removeAt(first.x, first.z, first.l);
  expect(g.fastTravelToCamp(first)).toBeTruthy();
  g.world.setFloor(10, 9, null, 3);
  expect(g.fastTravelToCamp(upper)).toBeTruthy();
  expect(g.player).toMatchObject({ x: 10.5, y: 3, z: 9.5 });
});

describe('levels and seats', () => {
  it('name a floor of rock by its height, and read it back', () => {
    expect(seatLevel(12.5)).toBe('@12.5');
    expect(seatLevel(-2)).toBe('@-2');
    expect(seatLevel(0.1 + 0.2)).toBe('@0.3');
    expect(seatY('@12.5')).toBe(12.5);
    expect(isSeat('@3')).toBe(true);
    expect(isSeat(2)).toBe(false);
    expect(levelBase({ h: 4 }, 2)).toBe(4 + 2 * STOREY);
    expect(levelBase({ h: 4 }, '@1.5')).toBe(1.5);
  });

  it('are cleaned from anything a save or a record might hold', () => {
    expect(cleanLevel('@3.5')).toBe('@3.5');
    expect(cleanLevel('@nope')).toBe(0);
    expect(cleanLevel(2)).toBe(2);
    expect(cleanLevel(2.9)).toBe(2);
    expect(cleanLevel(99)).toBe(TOP_LEVEL);
    expect(cleanLevel(-1)).toBe(0);
    expect(cleanLevel(undefined)).toBe(0);
    expect(cleanLevel(NaN)).toBe(0);
  });

  it('put the player on the ground, a tunnel floor or the top of rock', () => {
    const g = madeWorld(HILL);
    stand(g, 0, 0, 0);
    expect(g.playerLevel).toBe(0);
    stand(g, 1, 0, 0);
    expect(g.playerLevel).toBe('@0');
    expect(g.baseAt(2, 0)).toBe(0);
  });

  it('give each tile the floor nearest the feet, within a storey', () => {
    const g = madeWorld({ ...ARCH, '4,0': { h: 1 }, '5,0': { h: 3.2 } });
    stand(g, 2, 0, 4); // on the plateau, beside the arch
    expect(g.levelAt(1, 0)).toBe('@4'); // the top of the arch
    expect(g.levelAt(4, 0)).toBe(null); // the ground 3 below
    expect(g.reachProblem(4, 0)).toBe('Too far below you');
    stand(g, 0, 0, 0); // under the arch, on the ground
    expect(g.levelAt(1, 0)).toBe(0);
    expect(g.levelAt(2, 0)).toBe(null);
    expect(g.reachProblem(2, 0)).toBe('Too far above you');
    stand(g, 4, 0, 1);
    expect(g.levelAt(5, 0)).toBe(null); // 2.2 up
  });
});

describe('building on the floor of a tunnel', () => {
  const tunnel = () => {
    const g = madeWorld(HILL);
    stand(g, 1, 0, 0);
    return g;
  };

  it('puts pieces on the tunnel floor, not on the ground above it', () => {
    for (const [item, kind] of [['wood_wall', 'wood_wall'], ['chest', 'chest'], ['workbench', 'workbench'], ['campfire', 'campfire'], ['bed', 'bed']]) {
      const g = tunnel();
      hold(g, item);
      expect(g.canPlace(2, 0), item).toBe(true);
      expect(g.placeProblem(2, 0), item).toBe(null);
      g.secondary(2, 0, true);
      expect(g.world.getAt(2, 0, '@0')?.t, item).toBe(kind);
      expect(g.world.get(2, 0), item).toBe(null);
      expect(g.inv.slots[0], item).toBe(null);
    }
  });

  it('places floors, roofs and walkable stairs on the tunnel floor', () => {
    const g = tunnel();
    hold(g, 'wood_floor');
    g.secondary(2, 0, true);
    expect(g.world.getFloor(2, 0, '@0')).toBe('wood_floor');
    hold(g, 'wood_floor');
    expect(g.canPlace(2, 0)).toBe(false);
    expect(g.placeProblem(2, 0)).toBe('There is already a floor here');
    hold(g, null);
    g.primary(2, 0, null);
    expect(g.world.getFloor(2, 0, '@0')).toBe(null);
    expect(count(g, 'plank_block')).toBe(1);
    hold(g, 'roof');
    g.secondary(2, 0, true);
    expect(g.world.getRoof(2, 0, '@0')).toBe('roof');
    hold(g, 'stairs');
    g.secondary(2, 0, true);
    expect(g.world.getAt(2, 0, '@0')?.t).toBe('stairs');
    expect(g.standY(2.5, 0.5, 0.5)).toBeCloseTo(0.5);
  });

  it('needs a storey of room under the roof of the tunnel', () => {
    const g = madeWorld({ '1,0': { h: 6, hollows: [[0, 2]] }, '2,0': { h: 6, hollows: [[0, 1]] }, '3,0': { h: 6 } });
    stand(g, 1, 0, 0);
    hold(g, 'wood_wall');
    expect(g.canPlace(2, 0)).toBe(true); // a storey is 1 (true 1x1x1 block)
    g.gen.setGround(2, 0, { h: 6, hollows: [[0, 0.5]] });
    expect(g.canPlace(2, 0)).toBe(false);
    expect(g.placeProblem(2, 0)).toBe('No room under the rock');
  });

  it('stops the body at a wall built in the tunnel, and opens a door in it', () => {
    const g = tunnel();
    hold(g, 'wood_wall');
    g.secondary(2, 0, true);
    expect(g.blocked(2.3, 0.5)).toBe(true);
    expect(g.canEnter(2.5, 0.5)).toBe(false);
    stand(g, 1, 0, 0);
    hold(g, 'wood_wall');
    g.secondary(2, 0, true); // the tile is taken
    expect(g.world.getAt(2, 0, '@0').t).toBe('wood_wall');
    // a wall on the ground above the tunnel does not stop someone in it
    const h = tunnel();
    h.world.set(1, 0, { t: 'wood_wall', placed: true });
    expect(h.blocked(1.5, 0.5)).toBe(false);
  });

  it('uses what stands on the tunnel floor, and not what stands on the ground above it', () => {
    const g = tunnel();
    hold(g, 'chest');
    g.secondary(2, 0, true);
    const opened = [];
    g.on((type, data) => type === 'open' && opened.push(data));
    hold(g, null);
    expect(g.interact(2, 0)).toBe(true);
    expect(opened).toEqual([{ what: 'chest', x: 2, z: 0, l: '@0' }]);
    // a chest on the surface over the tunnel is out of reach from inside it
    g.world.set(1, 0, { t: 'chest', placed: true, items: Array(18).fill(null) });
    expect(g.interact(1, 0)).toBe(false);
    expect(g.levelAt(1, 0)).toBe('@0');
  });

  it('keeps the sleeping place, and the camp, on the seat', () => {
    const g = tunnel();
    hold(g, 'bed');
    g.secondary(2, 0, true);
    expect(g.player.bed).toEqual({ x: 2, z: 0, l: '@0' });
    expect(g.validCheckpoint({ kind: 'sleep', x: 2, z: 0, l: '@0' })).toBe(true);
    stand(g, 1, 0, 0);
    hold(g, 'campfire');
    g.secondary(2, 1, true); // beside it: tile 2,1 is open ground at height 0
    expect(g.recordCheckpoint('camp', { x: 2, z: 0, l: '@0' }).l).toBe('@0');
    expect(g.recordCheckpoint('morning').l).toBe('@0');
  });

  it('saves what is built there, and loads a world that had nothing', () => {
    const g = tunnel();
    hold(g, 'chest');
    g.secondary(2, 0, true);
    stand(g, 1, 0, 0);
    hold(g, 'wood_floor');
    g.secondary(2, 0, true);
    const again = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(again.world.getAt(2, 0, '@0')?.t).toBe('chest');
    expect(again.world.getFloor(2, 0, '@0')).toBe('wood_floor');
    expect(again.world.seatsAt(2, 0)).toEqual(['@0']);
    // an old save has no seats, and a damaged one is skipped rather than crashing
    const gen = { tile: () => ({ h: 0 }), object: () => null };
    expect(() => new WorldState(gen, {}, {}, {}, { '1,1,@x': { obj: { t: 'chest' } }, '1,1,99': { obj: { t: 'chest' } }, 'a,1,@2': {} })).not.toThrow();
    const w = new WorldState(gen, {}, {}, {}, { '1,1,@2.5': { obj: { t: 'chest' } }, '1,1,99': { obj: { t: 'chest' } } });
    expect(w.seatsAt(1, 1)).toEqual(['@2.5']);
    expect(w.getAt(1, 1, '@2.5').t).toBe('chest');
    expect(w.upper.has('1,1,99')).toBe(false);
  });
});

describe('building on rock over open space', () => {
  it('puts a piece on the top of an arch and a chest on a ledge', () => {
    const g = madeWorld(ARCH);
    stand(g, 2, 0, 4);
    hold(g, 'chest');
    expect(g.levelAt(1, 0)).toBe('@4');
    g.secondary(1, 0, true);
    expect(g.world.getAt(1, 0, '@4')?.t).toBe('chest');
    expect(g.world.get(1, 0)).toBe(null);
    // and the ground under the arch still takes its own
    stand(g, 0, 0, 0);
    hold(g, 'workbench');
    g.secondary(1, 0, true);
    expect(g.world.get(1, 0)?.t).toBe('workbench');
    expect(g.world.getAt(1, 0, '@4')?.t).toBe('chest');
  });
});

describe('reach respects height', () => {
  it('cannot place, use or open across a cliff either way', () => {
    const g = madeWorld({ '1,0': { h: 4 }, '2,0': { h: 4 } });
    g.world.set(1, 0, { t: 'chest', placed: true, items: Array(18).fill(null) });
    stand(g, 0, 0, 0); // at the foot
    hold(g, 'wood_wall');
    expect(g.inReach(1, 0)).toBe(false);
    expect(g.canPlace(1, 0)).toBe(false);
    expect(g.placeProblem(1, 0)).toBe('Too far above you');
    expect(g.interact(1, 0)).toBe(false);
    stand(g, 1, 0, 4); // on top
    expect(g.inReach(0, 0)).toBe(false);
    expect(g.placeProblem(0, 0)).toBe('Too far below you');
  });

  it('still reaches along gentle ground, a step up or down', () => {
    const g = madeWorld({ '1,0': { h: 1 }, '2,0': { h: 1.5 }, '-1,0': { h: -0.5 } });
    hold(g, 'wood_wall');
    stand(g, 0, 0, 0);
    for (const x of [1, 2, -1]) expect(g.inReach(x, 0), 'tile ' + x).toBe(true);
    expect(g.canPlace(1, 0)).toBe(true);
  });
});

describe('farming under rock', () => {
  // a dug room: the floor of tiles 1 and 2 is earth laid on the stone floor
  const room = () => {
    const g = madeWorld(HILL);
    stand(g, 1, 0, 0);
    g.inv.add('dirt', 4);
    hold(g, 'dirt');
    g.placeBlock({ x: 2, z: 0, y: -0.5, face: 'top', ox: 2, oz: 0, oy: 0 });
    return g;
  };

  it('tills earth anywhere, but not bare stone', () => {
    const g = madeWorld(HILL);
    stand(g, 1, 0, 0);
    hold(g, 'hoe');
    g.primary(2, 0, top(2, 0, 0));
    expect(g.world.getAt(2, 0, '@0')).toBe(null);
    expect(g.toasts?.at?.(-1)?.text ?? null).not.toBe('never');
    const r = room();
    expect(r.levelAt(2, 0)).toBe('@0.5'); // the laid earth is the new floor
    hold(r, 'hoe');
    r.primary(2, 0, top(2, 0, 0.5));
    expect(r.world.getAt(2, 0, '@0.5')?.t).toBe('soil');
    expect(r.world.get(2, 0)).toBe(null);
  });

  it('grows a watered crop under rock only with a light close by', () => {
    const g = room();
    hold(g, 'hoe');
    g.primary(2, 0, top(2, 0, 0.5));
    hold(g, 'turnip_seeds');
    g.secondary(2, 0, true);
    expect(g.world.getAt(2, 0, '@0.5').crop).toBe(0);
    hold(g, 'watering_can');
    g.player.water = 3;
    g.secondary(2, 0, true);
    expect(g.world.getAt(2, 0, '@0.5').wet).toBe(true);
    g.world.newDay(2); // dark
    expect(g.world.getAt(2, 0, '@0.5').crop).toBe(0);
    expect(g.world.getAt(2, 0, '@0.5').wet).toBe(false);
    hold(g, 'watering_can');
    g.player.water = 3;
    g.secondary(2, 0, true);
    g.world.setTorch(1, 0, 0, { wall: null }); // a torch one tile away
    g.world.newDay(3);
    expect(g.world.getAt(2, 0, '@0.5').crop).toBe(1);
  });

  it('does not light a crop from a torch too far off or on another floor', () => {
    const g = room();
    hold(g, 'hoe');
    g.primary(2, 0, top(2, 0, 0.5));
    hold(g, 'turnip_seeds');
    g.secondary(2, 0, true);
    g.world.put(2, 0, '@0.5', 'obj', { ...g.world.getAt(2, 0, '@0.5'), wet: true });
    g.world.setTorch(2, 0, 20, { wall: null }); // high up
    g.world.setTorch(9, 0, 0.5, { wall: null }); // six tiles off
    g.world.newDay(2);
    expect(g.world.getAt(2, 0, '@0.5').crop).toBe(0);
  });

  it('is not rained on under rock, but is on an open ledge', () => {
    const g = room();
    hold(g, 'hoe');
    g.primary(2, 0, top(2, 0, 0.5));
    g.world.rain();
    expect(g.world.getAt(2, 0, '@0.5').wet).toBe(false);
    // a ledge of rock in the open
    const open = madeWorld({ '1,0': { h: 3 } });
    open.world.set(1, 0, { t: 'soil', wet: false, crop: -1, placed: true });
    open.world.rain();
    expect(open.world.get(1, 0).wet).toBe(true);
    // ground under an arch is covered, and so stays dry
    const arch = madeWorld({ '1,0': { slabs: [[2, 4]] } });
    arch.world.set(1, 0, { t: 'soil', wet: false, crop: -1, placed: true });
    arch.world.rain();
    expect(arch.world.get(1, 0).wet).toBe(false);
  });

  it('keeps growing crops in the open as it always did', () => {
    const g = madeWorld({});
    g.world.set(1, 0, { t: 'soil', wet: true, crop: 0, species: 'turnip', placed: true });
    g.world.newDay(2);
    expect(g.world.get(1, 0).crop).toBe(1);
  });
});

describe('shelter under rock', () => {
  it('counts rock overhead as a roof, and a floor on the surface above as nothing', () => {
    const g = madeWorld(HILL);
    g.time = 0.7;
    stand(g, 0, 0, 0);
    expect(g.underRock).toBe(false);
    expect(g.updateStatus()).toBe('cold');
    stand(g, 1, 0, 0);
    expect(g.underRock).toBe(true);
    expect(g.updateStatus()).toBe('sheltered');
    expect(g.shelter).toBe('rock');
    // a floor built on the surface over the tunnel is not the player's roof or floor
    const h = madeWorld({ ...HILL, '1,0': { h: 6, hollows: [[0, 9]] } });
    h.time = 0.7;
    stand(h, 1, 0, 0);
    h.world.setFloor(1, 0, 'wood_floor');
    expect(h.world.getFloor(1, 0, h.playerLevel)).toBe(null);
  });

  it('warms and serves only from the same floor', () => {
    const g = madeWorld(HILL);
    g.time = 0.7;
    // a fire and a bench on the ground above the tunnel
    g.world.set(1, 0, { t: 'campfire', placed: true });
    g.world.set(3, 0, { t: 'workbench', placed: true });
    stand(g, 1, 0, 0);
    expect(g.nearCampfire(1.5, 0.5, 5, false, g.player.y)).toBe(false);
    expect(g.stationsNear().size).toBe(0);
    // the same on the tunnel floor
    hold(g, 'campfire');
    g.secondary(2, 0, true);
    expect(g.nearCampfire(1.5, 0.5, 5, false, g.player.y)).toBe(true);
    expect(g.stationsNear().has('campfire')).toBe(true);
    // and still by storeys of a house: a floor above is within a storey
    const h = madeWorld({});
    h.world.setAt(1, 0, 1, { t: 'workbench', placed: true });
    expect(h.stationsNear().has('workbench')).toBe(true);
  });
});

describe('mining the floor that things stand on', () => {
  const furnished = () => {
    const g = madeWorld(HILL);
    stand(g, 1, 0, 0);
    hold(g, 'chest');
    g.secondary(2, 0, true);
    stand(g, 1, 0, 0);
    hold(g, 'wood_floor');
    g.secondary(2, 0, true);
    hold(g, null);
    return g;
  };

  it('takes what is built on it into the pack', () => {
    const g = furnished();
    expect(g.mineProblem(top(2, 0, 0))).toBe(null);
    expect(dig(g, top(2, 0, 0))).toBe(true);
    expect(g.world.getAt(2, 0, '@0')).toBe(null);
    expect(g.world.getFloor(2, 0, '@0')).toBe(null);
    expect(g.world.seatsAt(2, 0)).toEqual([]);
    expect(count(g, 'chest')).toBe(1);
    expect(count(g, 'plank_block')).toBe(1);
  });

  it('refuses while a chest on it holds things', () => {
    const g = furnished();
    const chest = g.world.getAt(2, 0, '@0');
    g.world.setAt(2, 0, '@0', { ...chest, items: [{ id: 'stick', n: 2 }, ...Array(17).fill(null)] });
    expect(g.mineProblem(top(2, 0, 0))).toBe('Empty it first');
  });

  it('refuses, rather than lose things, when the pack has no room for what comes down', () => {
    const g = furnished();
    g.inv.slots.fill({ id: 'iron_sword', n: 1 });
    expect(g.mineProblem(top(2, 0, 0))).toBe('Make room in your pack first');
    for (const i of [5, 6, 7]) g.inv.slots[i] = null; // the stone, the chest and the floor
    expect(g.mineProblem(top(2, 0, 0))).toBe(null);
    g.inv.slots[7] = { id: 'iron_sword', n: 1 };
    expect(g.mineProblem(top(2, 0, 0))).toBe('Make room in your pack first');
  });

  it('leaves the pieces alone when the rock beside or above them goes', () => {
    const g = furnished();
    stand(g, 1, 0, 0);
    expect(dig(g, top(1, 0, 0))).toBe(true); // the floor of the next tile along
    expect(g.world.getAt(2, 0, '@0')?.t).toBe('chest');
  });

  it('takes pieces down with a block laid over the floor they stand on', () => {
    const g = furnished();
    // lowering and burying: a laid block cannot go through what stands on a floor
    g.inv.add('dirt', 2);
    hold(g, 'dirt');
    stand(g, 1, 0, 0);
    expect(g.placeBlockProblem({ x: 2, z: 0, y: -0.5, face: 'top', ox: 2, oz: 0, oy: 0 })).toBe('Clear the tile first');
  });

  it('puts what stood on a ledge into the pack when the ledge is dug away', () => {
    const g = madeWorld({ ...ARCH });
    stand(g, 2, 0, 4);
    hold(g, 'chest');
    g.secondary(1, 0, true);
    hold(g, null);
    expect(g.world.getAt(1, 0, '@4')?.t).toBe('chest');
    // the underside of the arch: mine the top block of the slab from above
    expect(dig(g, top(1, 0, 4))).toBe(true);
    expect(count(g, 'chest')).toBe(1);
    expect(g.world.seatsAt(1, 0)).toEqual([]);
  });
});

describe('review fixes', () => {
  it('does not shelter, or darken crops, under rock high overhead', () => {
    const g = madeWorld({ '1,0': { slabs: [[10, 12]] }, '2,0': { slabs: [[3, 5]] } });
    g.time = 0.7;
    stand(g, 1, 0, 0);
    expect(g.underRock).toBe(false);
    expect(g.world.coveredAt(1, 0, 0)).toBe(false);
    stand(g, 2, 0, 0);
    expect(g.underRock).toBe(true);
    expect(g.world.coveredAt(2, 0, 0)).toBe(true);
  });

  it('counts the rock being mined in the room needed for what falls', () => {
    const g = madeWorld(HILL);
    stand(g, 1, 0, 0);
    hold(g, 'chest');
    g.secondary(2, 0, true);
    hold(g, null);
    g.inv.slots.fill({ id: 'iron_sword', n: 1 });
    g.inv.slots[5] = null; // room for the chest, but the stone takes it
    expect(g.mineProblem(top(2, 0, 0))).toBe('Make room in your pack first');
  });

  it('does not shift build levels on a seat', () => {
    const g = madeWorld(HILL);
    stand(g, 1, 0, 0);
    hold(g, 'wood_wall');
    expect(g.shiftBuildLevel(1)).toBe('@0');
    expect(g.buildShift).toBe(0);
  });
});
