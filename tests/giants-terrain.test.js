import { describe, it, expect } from 'vitest';
import { Game, ENEMY_KINDS, bodyOf, heightOfKind, reachOf } from '../src/game/game.js';
import { BLOCK } from '../src/world/columns.js';
import { giantClear, giantStep, wadeOf, rampage, KNEE } from '../src/game/giants.js';

const newGame = () => {
  const g = new Game({ seed: 1 });
  g.spawnTimer = g.golemTimer = g.wanderTimer = g.denizenTimer = Infinity;
  g.time = 0.9; // night: the land's creatures are out
  return g;
};
const goTo = (g, x, z) => Object.assign(g.player, { x, z, y: g.ground(x, z), vy: 0 });
const dry = (g, x, z) => {
  const t = g.gen.tile(x, z);
  return !t.water && !t.lava && !t.ice && !g.gen.settlementAt(x, z) && !g.gen.campAt(x, z);
};
// A narrow river running north-south, with dry level banks on both sides: { x0, x1, z }, its water from x0 to x1.
const river = (g) => {
  for (let z = -400; z <= 400; z += 3) {
    for (let x = -400; x <= 400; x++) {
      const t = g.gen.tile(x, z);
      if (!t.water || t.salt || !dry(g, x - 1, z)) continue;
      let w = 0;
      while (w < 8 && g.gen.tile(x + w, z).water) w++;
      if (w < 2 || w > 5) continue;
      let ok = true;
      for (let k = -7; k <= w + 7 && ok; k++) {
        for (let dz = -2; dz <= 2 && ok; dz++) {
          const tt = g.gen.tile(x + k, z + dz);
          ok = k >= 0 && k < w ? tt.water && !tt.salt : dry(g, x + k, z + dz) && Math.abs(tt.h - t.h) <= 1.5;
        }
      }
      if (ok) return { x0: x, x1: x + w - 1, z };
    }
  }
  throw new Error('no river with dry banks near the middle of the world');
};
// Open dry ground, level for a stretch to the east.
const openLand = (g) => {
  for (let z = 30; z <= 300; z += 3) {
    for (let x = 30; x <= 300; x += 3) {
      let ok = true;
      const h = g.gen.tile(x, z).h;
      for (let dx = -3; dx <= 14 && ok; dx++) {
        for (let dz = -4; dz <= 4 && ok; dz++) ok = dry(g, x + dx, z + dz) && g.gen.tile(x + dx, z + dz).h === h;
      }
      if (ok) return { x, z, h };
    }
  }
  throw new Error('no open level land');
};
const clear = (g, x0, z0, x1, z1) => {
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (g.world.get(x, z)) g.world.remove(x, z, g.day, 0);
};

describe('giants in water', () => {
  it('wade across a river, only partly under, to reach someone on the far bank', () => {
    const g = newGame(), r = river(g), z = r.z;
    clear(g, r.x0 - 9, z - 3, r.x1 + 9, z + 3);
    const e = g.spawnEnemy(r.x0 - 5 + 0.5, z + 0.5, 'troll');
    goTo(g, r.x1 + 6 + 0.5, z + 0.5);
    let hits = 0, wet = null;
    g.hurt = () => { hits++; };
    for (let i = 0; i < 12 * 30; i++) {
      g.updateEnemies(1 / 30);
      const t = g.gen.tile(Math.floor(e.x), Math.floor(e.z));
      if (t.water && !wet) wet = { y: e.y, bed: t.bed, surface: t.h };
    }
    expect(wet).not.toBe(null); // it went into the water, not round it
    expect(wet.y).toBeCloseTo(wet.bed, 5); // feet on the bed, its legs under the water
    expect(wet.y + heightOfKind('troll')).toBeGreaterThan(wet.surface); // and the rest of it above
    expect(Math.hypot(e.x - g.player.x, e.z - g.player.z)).toBeLessThan(reachOf('troll') + 0.6);
    expect(hits).toBeGreaterThan(0);
  });

  it('wade as deep as most of their height, and go round the open sea', () => {
    const g = newGame(), body = bodyOf('troll');
    let deep = null, shallow = null;
    for (let z = -1500; z < 1500 && !(deep && shallow); z += 5) {
      for (let x = -1500; x < 1500 && !(deep && shallow); x += 5) {
        const t = g.gen.tile(x, z);
        if (!t.water) continue;
        const d = t.h - t.bed;
        if (!deep && t.salt && d > 12) deep = { x, z };
        if (!shallow && d > 1.5 && d < wadeOf('troll') - 0.5 && !t.lava) {
          let all = true; // the whole of its body over water as shallow
          for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
            const n = g.gen.tile(x + dx, z + dz);
            if (!n.water || n.h - n.bed > wadeOf('troll') || g.world.get(x + dx, z + dz)) all = false;
          }
          if (all) shallow = { x, z };
        }
      }
    }
    expect(wadeOf('troll')).toBeGreaterThan(heightOfKind('troll') / 2);
    expect(wadeOf('troll')).toBeLessThan(heightOfKind('troll'));
    expect(giantClear(g, deep.x + 0.5, deep.z + 0.5, body, 'troll')).toBe(false);
    expect(giantClear(g, shallow.x + 0.5, shallow.z + 0.5, body, 'troll')).toBe(true);
    // with no kind given, no water at all is taken as clear (as before)
    expect(giantClear(g, shallow.x + 0.5, shallow.z + 0.5, body)).toBe(false);
  });
});

describe('giants are never pinned', () => {
  it('step over what they cannot break, and walk on past what only brushes their side', () => {
    const g = newGame(), s = openLand(g), z = s.z;
    clear(g, s.x - 3, z - 4, s.x + 14, z + 4);
    const tent = { t: 'camp_tent', placed: true };
    const fence = { t: 'fence', placed: true };
    g.world.set(s.x + 1, z + 1, tent); // beside its path, touching it
    g.world.set(s.x, z - 1, fence); // and right against its other side
    const e = g.spawnEnemy(s.x + 0.5, z + 0.5, 'troll');
    e.y = s.h;
    for (let i = 0; i < 4 * 30; i++) giantStep(g, e, 1, 0, 1.5 / 30, 1 / 30);
    expect(e.x).toBeGreaterThan(s.x + 4.5);
    expect(g.world.get(s.x + 1, z + 1)).toBe(tent); // stepped past, not broken
    expect(g.world.get(s.x, z - 1)).toBe(fence); // it was never in the way
  });
});

describe('giant blows', () => {
  it('leave a crater under someone, but blow after blow does not sink a shaft, nor the giant', () => {
    const g = newGame(), s = openLand(g), z = s.z;
    clear(g, s.x - 3, z - 4, s.x + 14, z + 4);
    goTo(g, s.x + 3.5, z + 0.5);
    g.hurt = () => {}; // someone who stands and takes it
    const e = g.spawnEnemy(s.x + 0.5, z + 0.5, 'troll');
    e.y = s.h;
    for (let i = 0; i < 20 * 30; i++) {
      g.updateEnemies(1 / 30);
      g.player.y = g.standY(g.player.x, g.player.z); // down into whatever is dug under them
    }
    const under = g.gen.tile(s.x + 3, z).h;
    expect(under).toBeLessThan(s.h); // the ground was broken
    expect(under).toBeGreaterThanOrEqual(s.h - 2.5); // but only a crater deep
    expect(e.y).toBeGreaterThanOrEqual(s.h - 0.5);
  });
});

describe('giants on the rampage', () => {
  it('flatten the trees across the whole width of their path, and only when wild', () => {
    const g = newGame(), s = openLand(g), z = s.z;
    clear(g, s.x - 3, z - 4, s.x + 14, z + 4);
    // trees two tiles to either side of its path: clear of its body, but in its swath
    for (const dx of [3, 6, 9]) for (const dz of [-2, 2]) g.world.set(s.x + dx, z + dz, { t: 'tree_oak' });
    const calm = g.spawnEnemy(s.x + 0.5, z + 0.5, 'troll');
    calm.y = s.h;
    for (let i = 0; i < 6 * 30; i++) giantStep(g, calm, 1, 0, 1.5 / 30, 1 / 30);
    expect(calm.x).toBeGreaterThan(s.x + 9);
    expect(g.world.get(s.x + 6, z + 2)?.t).toBe('tree_oak'); // one going about its own business walks between them
    const wild = g.spawnEnemy(s.x + 0.5, z + 0.5, 'troll');
    wild.y = s.h;
    for (let i = 0; i < 6 * 30; i++) giantStep(g, wild, 1, 0, 1.5 / 30, 1 / 30, undefined, true);
    for (const dx of [3, 6, 9]) for (const dz of [-2, 2]) expect(g.world.get(s.x + dx, z + dz), `${dx},${dz}`).toBe(null);
  });

  it('smash a bank or a cliff in their way down to their knees, and the rock that falls hurts whoever is by it', () => {
    const g = newGame(), tall = heightOfKind('troll');
    let spot = null;
    for (let z = -300; z <= 300 && !spot; z += 2) {
      for (let x = -300; x <= 300 && !spot; x += 2) {
        const here = g.gen.tile(x, z), ahead = g.gen.tile(x + 2, z);
        if (!dry(g, x, z) || !dry(g, x + 2, z) || g.sparedGround(x + 2, z) || here.hollows || ahead.hollows || ahead.slabs) continue;
        const rise = ahead.h - here.h;
        if (rise >= KNEE + 1 && rise <= tall - 1) spot = { x, z, h: here.h, ahead: ahead.h };
      }
    }
    expect(spot).not.toBe(null);
    const hits = [];
    g.hurt = (amount) => hits.push(amount);
    goTo(g, spot.x + 2.5, spot.z + 1.5); // on the bank, beside where it breaks
    const e = { kind: 'troll', x: spot.x + 0.5, z: spot.z + 0.5, y: spot.h };
    expect(rampage(g, e, 1, 0)).toBe(true);
    const after = g.gen.tile(spot.x + 2, spot.z).h;
    expect(after).toBeLessThan(spot.ahead);
    expect(after).toBeLessThanOrEqual(spot.h + KNEE + BLOCK);
    expect(e.strike).toBeGreaterThan(0); // its hands come down on it
    expect(hits.length).toBe(1);
    // and from the foot of a cliff far taller than itself, it smashes its way through that as well
    const foot = { kind: 'troll', x: spot.x + 0.5, z: spot.z + 0.5, y: after - tall - 3 };
    expect(rampage(g, foot, 1, 0)).toBe(true);
    expect(g.gen.tile(spot.x + 2, spot.z).h).toBeLessThanOrEqual(foot.y + KNEE + BLOCK);
  });

  it('break the shore down as they wade out of the sea, and the sea comes in', () => {
    const g = newGame();
    let spot = null;
    for (let z = -1500; z < 1500 && !spot; z += 3) {
      for (let x = -1500; x < 1500 && !spot; x += 3) {
        const w = g.gen.tile(x, z), land = g.gen.tile(x + 1, z);
        if (!w.water || !w.salt || w.h - w.bed < 1.6 || w.h - w.bed > wadeOf('troll') || land.water || land.hollows || land.slabs) continue;
        if (land.h <= w.bed + KNEE + BLOCK || land.ice || g.gen.settlementAt(x + 1, z) || g.sparedGround(x + 1, z)) continue;
        spot = { x, z, bed: w.bed, surface: w.h };
      }
    }
    expect(spot).not.toBe(null);
    const e = { kind: 'troll', x: spot.x + 0.5, z: spot.z + 0.5, y: spot.bed };
    rampage(g, e, 1, 0);
    const shore = g.gen.tile(spot.x + 1, spot.z);
    expect(shore.water).toBe(true);
    expect(shore.salt).toBe(true);
    expect(shore.h).toBeCloseTo(spot.surface, 5);
  });

  it('tread on whoever is under their feet as they stride, and nobody further off', () => {
    const g = newGame(), s = openLand(g), z = s.z;
    clear(g, s.x - 3, z - 4, s.x + 14, z + 4);
    const hits = [];
    g.hurt = (amount) => hits.push(amount);
    goTo(g, s.x + 3.5, z + 0.5); // in its path
    const e = g.spawnEnemy(s.x + 0.5, z + 0.5, 'troll');
    e.y = s.h;
    for (let i = 0; i < 4 * 30; i++) giantStep(g, e, 1, 0, 1.5 / 30, 1 / 30);
    expect(hits.length).toBeGreaterThan(0);
    for (const h of hits) expect(h).toBeLessThan(ENEMY_KINDS.troll.damage); // less than a blow
    hits.length = 0;
    goTo(g, e.x, z + 0.5 + 6); // well to one side
    for (let i = 0; i < 4 * 30; i++) giantStep(g, e, 1, 0, 1.5 / 30, 1 / 30);
    expect(hits.length).toBe(0);
  });
});
