import { describe, it, expect } from 'vitest';
import { Game, ENEMY_KINDS } from '../../src/game/simulation/game.js';
import { isGreat } from '../../src/game/creatures/mythics.js';
import { KATANA_STANCES, STANCE_ORDER, tossHeight } from '../../src/game/combat/katana-stances.js';

const EAST = Math.PI / 2; // facing +x: the way is (sin f, cos f)
const DT = 1 / 60;

const quiet = () => {
  const g = new Game({ seed: 1 });
  g.spawnTimer = g.golemTimer = g.wanderTimer = g.seaTimer = g.denizenTimer = g.regionalTimer = g.caveTimer = Infinity;
  for (const e of [...g.enemies]) g.removeEnemy(e);
  g.time = 0.3;
  g.inv.slots[0] = { id: 'stormline_katana', n: 1 };
  g.selected = 0;
  Object.defineProperty(g, 'dodgeChance', { value: 0 }); // no lucky dodge hides a blow that lands
  return g;
};
const foe = (g, dx, dz = 0, kind = 'golem') => {
  const p = g.player, e = g.spawnEnemy(p.x + dx, p.z + dz, kind);
  e.hp = e.maxHp = 1e6;
  e.y = p.y;
  return e;
};
const run = (g, seconds) => {
  for (let t = 0; t < seconds - 1e-9; t += DT) {
    g.actives.tick(DT);
    g.katana.tick(DT);
  }
};
const events = (g) => {
  const out = [];
  g.on((type, d) => out.push({ type, ...d }));
  return out;
};
const greatKind = () => Object.keys(ENEMY_KINDS).find((k) => isGreat(ENEMY_KINDS[k].tier) && !ENEMY_KINDS[k].sea && !ENEMY_KINDS[k].fly);

describe('katana stances', () => {
  it('change in order middle, high, sheathed, only with a katana in hand', () => {
    const g = quiet(), seen = events(g);
    expect(g.katana.stance).toBe('middle');
    for (const name of [...STANCE_ORDER.slice(1), STANCE_ORDER[0]]) {
      g.katana.cycle();
      expect(g.katana.stance).toBe(name);
    }
    expect(seen.filter((e) => e.type === 'katanastance')).toHaveLength(3);
    g.inv.slots[0] = { id: 'iron_sword', n: 1 };
    expect(g.katana.armed).toBe(false);
    expect(g.katana.press(EAST)).toBe(false);
  });

  it('middle stance: diagonal, horizontal, then a thrust that steps in and pins the foe', () => {
    const g = quiet(), e = foe(g, 1.5), seen = events(g);
    g.katana.press(EAST);
    expect(g.katana.move.def.id).toBe('diagonal');
    run(g, 0.2);
    expect(e.hp).toBeLessThan(1e6);
    g.katana.press(EAST); // queued during the cut, starts at its cancel point
    run(g, 0.1);
    expect(g.katana.move.def.id).toBe('horizontal');
    run(g, 0.15);
    expect(e.kx).toBeGreaterThan(0); // a light foe is pushed back, away from the player
    expect(e.stun).toBeGreaterThan(0);
    run(g, 0.3);
    e.x = g.player.x + 3.5; // out of reach: the thrust's step brings it back in
    const x0 = g.player.x;
    g.katana.press(EAST);
    expect(g.katana.move.def.id).toBe('thrust');
    const before = e.hp;
    run(g, 0.25);
    expect(g.player.x).toBeGreaterThan(x0 + 1);
    expect(e.hp).toBeLessThan(before);
    expect(e.kx).toBe(0); // pinned, not pushed
    expect(seen.filter((d) => d.type === 'katanamove').map((d) => d.move)).toEqual(['diagonal', 'horizontal', 'thrust']);
  });

  it('middle stance guard: deflects a blow within 0.2 s, then blocks for stamina, and breaks when it runs out', () => {
    const g = quiet(), e = foe(g, 1.2), p = g.player;
    g.katana.aim(EAST);
    p.health = g.maxHealth;
    p.stamina = 10;
    g.katana.setGuard(true);
    run(g, 0.1);
    g.hurt(5, e);
    expect(p.health).toBe(g.maxHealth); // deflected
    expect(p.stamina).toBe(10); // and it costs nothing
    expect(e.stun).toBeGreaterThan(0.4); // the attacker reels
    run(g, 0.2);
    g.hurt(5, e);
    expect(p.health).toBe(g.maxHealth); // blocked
    expect(p.stamina).toBeLessThan(10);
    const behind = foe(g, -1.2);
    g.hurt(5, behind);
    expect(p.health).toBeLessThan(g.maxHealth); // the guard covers only the front
    p.health = g.maxHealth;
    p.stamina = 0.5;
    g.hurt(5, e);
    expect(p.health).toBeLessThan(g.maxHealth); // out of stamina: the blow lands and the guard breaks
    expect(g.katana.guarding).toBe(false);
  });

  it('high stance: 30% slower walk, no guard, and a cleave that waits 0.4 s, breaks guards and shakes the ground', () => {
    const g = quiet();
    g.katana.setStance('high');
    expect(g.katana.walk).toBeCloseTo(0.7);
    expect(g.katana.setGuard(true)).toBe(false);
    g.katana.setGuard(false);
    const e = foe(g, 2.2), side = foe(g, 2.6, 1.6);
    e.rally = 3; // a rallying boss guards itself
    g.katana.press(EAST);
    run(g, 0.4);
    expect(e.hp).toBe(1e6); // still the wind-up that warns it
    run(g, 0.15);
    expect(e.hp).toBeLessThan(1e6);
    expect(e.rally).toBe(0); // its guard is broken
    expect(side.hp).toBeLessThan(1e6); // caught by the shockwave
    g.katana.press(EAST);
    expect(g.katana.move.def.id).toBe('cleave'); // still recovering: the press waits
    run(g, 0.5);
    expect(g.katana.move.def.id).toBe('rising');
  });

  it('high stance: the rising cut throws a small foe 2 tiles up, never a great one', () => {
    const g = quiet();
    g.katana.setStance('high');
    const small = foe(g, 1.5);
    g.katana.next = 1; // the rising cut
    g.katana.rest = 0;
    g.katana.press(EAST);
    run(g, 0.36);
    expect(small.toss).toBeTruthy();
    run(g, small.toss.time / 2 - 0.01);
    expect(tossHeight(small)).toBeGreaterThan(1.8);
    const big = greatKind();
    if (big) {
      run(g, 1);
      for (const e of [...g.enemies]) g.removeEnemy(e);
      const boss = foe(g, 2, 0, big);
      g.katana.next = 1;
      g.katana.rest = 0;
      g.katana.press(EAST);
      run(g, 0.4);
      expect(boss.toss).toBeUndefined();
    }
  });

  it('sheathed stance: a short hold does nothing; a full charge dashes 5 tiles through every foe on the line', () => {
    const g = quiet(), p = g.player, seen = events(g);
    g.katana.setStance('sheathed');
    const a = foe(g, 1.5), b = foe(g, 3.5);
    g.katana.press(EAST);
    expect(g.katana.noJump).toBe(true);
    run(g, 0.3);
    expect(g.katana.release()).toBe(false);
    expect(a.hp).toBe(1e6);
    g.katana.press(EAST);
    run(g, KATANA_STANCES.sheathed.charge + 0.02);
    expect(seen.some((d) => d.type === 'katanacharged')).toBe(true);
    const x0 = p.x;
    expect(g.katana.release()).toBe(true);
    run(g, 0.2);
    expect(p.x - x0).toBeGreaterThan(3); // through them, not stopped at the first
    expect(a.hp).toBeLessThan(1e6);
    expect(b.hp).toBeLessThan(1e6);
    const [ha, hb] = [a.hp, b.hp];
    expect(g.katana.press(EAST)).toBe(true); // within 0.3 s: the scabbard snap
    expect(a.hp).toBeLessThan(ha);
    expect(b.hp).toBeLessThan(hb);
    expect(seen.some((d) => d.type === 'katanasnap')).toBe(true);
  });

  it('sheathed stance: a press made during the dash snaps as soon as the dash ends', () => {
    const g = quiet(), seen = events(g);
    g.katana.setStance('sheathed');
    foe(g, 2);
    g.katana.press(EAST);
    run(g, KATANA_STANCES.sheathed.charge + 0.02);
    g.katana.release();
    run(g, 0.05);
    expect(g.katana.press(EAST)).toBe(true);
    expect(seen.some((d) => d.type === 'katanasnap')).toBe(false);
    run(g, 0.2);
    const snap = seen.find((d) => d.type === 'katanasnap');
    expect(snap?.at.length).toBe(1);
    expect(g.katana.charge).toBeNull();
  });

  it('sheathed stance: a press after the snap window starts a new charge instead', () => {
    const g = quiet();
    g.katana.setStance('sheathed');
    const e = foe(g, 2);
    g.katana.press(EAST);
    run(g, 0.62);
    g.katana.release();
    run(g, 0.2 + KATANA_STANCES.sheathed.snapWindow + 0.3);
    const hp = e.hp;
    g.katana.press(EAST);
    expect(g.katana.charge).toBeTruthy();
    expect(e.hp).toBe(hp);
  });
});
