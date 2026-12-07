import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { meleeFoe } from '../../src/game/combat/melee.js';
import { villagersOf, AIM_HOLD } from '../../src/game/settlements/villagers.js';
import { NODES, NODE } from '../../src/game/progression/skilltree.js';
import { chestOf } from '../../src/game/combat/archery.js';

// Any of a place's people, soldier or king, can be fought on purpose: picked out under the cursor or
// the crosshair (main.js aimedPerson) and struck with a weapon, bare hands, an arrow or a skill.

const newGame = (level = 1) => {
  const g = new Game({ seed: 1 });
  g.spawnTimer = g.golemTimer = g.wanderTimer = g.seaTimer = Infinity;
  g.time = 0.2; // midday
  g.progress.level = level;
  return g;
};
const castleOf = (g) => g.gen.settlementsNear(0, 0, 4000).filter((s) => s.kind === 'castle')
  .find((s) => g.territories.near(s.x, s.z, 600).some((t) => !t.sea));
// stand in the citadel yard so the garrison is loaded; nobody there wants the player
const inYard = () => {
  const g = newGame(), st = castleOf(g);
  Object.assign(g.player, { x: st.x + 0.5, z: st.z + 6.5, y: g.ground(st.x + 0.5, st.z + 6.5), vy: 0 });
  g.villagers.scan = 0;
  g.villagers.tick(0.1);
  return { g, st };
};
const standBy = (g, v) => Object.assign(g.player, { x: v.x + 1.2, z: v.z, y: g.ground(v.x + 1.2, v.z), vy: 0 });
// one of a castle's garrison brought out to stand `dx` tiles east of the player, at peace
const bringOut = (g, rank, dx) => {
  const st = castleOf(g), v = villagersOf(st, g.seed).find((u) => u.rank === rank && !u.archer);
  const x = g.player.x + dx, z = g.player.z;
  Object.assign(v, { x, z, y: g.ground(x, z), home: { x, z } });
  g.villagers.list.push(v);
  return v;
};
// learn a node and the first node of every tier below it
const teach = (g, id) => {
  const node = NODE[id];
  for (let t = 0; t < node.tier; t++) {
    const first = NODES.find((n) => n.branch === node.branch && n.tier === t);
    if (!NODES.some((n) => n.branch === node.branch && n.tier === t && g.progress.has(n.id))) expect(g.learnSkill(first.id), first.id).toBe(true);
  }
  expect(g.learnSkill(id), id).toBe(true);
};
const caster = (id) => {
  const g = newGame(1000);
  for (let i = 0; i < 200; i++) g.raiseStat('spirit');
  g.player.mana = g.maxMana;
  g.player.health = 1e6;
  g.wildlife.list.length = 0;
  teach(g, id);
  return g;
};
const aimAt = (g, v, person = null) => ({ x: v.x, z: v.z, dx: Math.sign(v.x - g.player.x) || 1, dz: 0, person });

describe('fighting a place\'s people on purpose', () => {
  it('strikes the king at peace with the crosshair on him, though the ground it meets is far behind', () => {
    const { g } = inYard();
    const king = g.villagers.list.find((v) => v.rank === 'king');
    expect(g.law.hostile(king)).toBe(false);
    standBy(g, king);
    const behind = { px: king.x - 7, pz: king.z }; // first person: the ray runs on past him to the ground
    expect(meleeFoe(g, behind)).toBe(null); // the ground alone picks nobody out
    expect(meleeFoe(g, behind, null, king)?.soldier).toBe(king); // bare hands or a tool
    expect(meleeFoe(g, behind, Math.PI, king)?.soldier).toBe(king); // a weapon's assisted swing
    expect(meleeFoe(g, null, null, king)?.soldier).toBe(king); // the crosshair on him and the sky beyond
    const hp = king.hp;
    g.strikeSoldier(king);
    expect(king.hp).toBeLessThan(hp);
    expect(g.law.hostile(king)).toBe(true); // he fights back now
  });

  it('only strikes one aimed at within arm\'s reach', () => {
    const { g } = inYard();
    const king = g.villagers.list.find((v) => v.rank === 'king');
    Object.assign(g.player, { x: king.x + 6, z: king.z, y: g.ground(king.x + 6, king.z) });
    expect(meleeFoe(g, null, null, king)).toBe(null);
  });

  it('strikes the village militia when aimed at, and they and the watch turn on the player', () => {
    const g = newGame();
    const village = g.gen.settlementsNear(0, 0, 3000).find((s) => s.kind === 'village');
    Object.assign(g.player, { x: village.x + 0.5, z: village.z + 0.5, y: g.ground(village.x + 0.5, village.z + 0.5), vy: 0 });
    g.villagers.scan = 0;
    g.villagers.tick(0.1);
    const guard = g.villagers.list.find((v) => v.place === village.key && v.rank === 'militia');
    standBy(g, guard);
    expect(meleeFoe(g, null, 0)).toBe(null); // never by chance
    expect(meleeFoe(g, null, 0, guard)?.soldier).toBe(guard);
    g.strikeSoldier(guard);
    expect(guard.angry).toBeGreaterThan(0);
    expect(g.law.hostile(guard)).toBe(true);
  });

  it('lets an arrow aimed at a soldier at peace strike him, and none that was not', () => {
    const g = newGame();
    g.wildlife.list.length = 0;
    g.inv.slots.fill(null);
    g.inv.slots[0] = { id: 'longbow', n: 1 };
    g.inv.slots[3] = { id: 'arrow', n: 10 };
    g.selected = 0;
    const soldier = bringOut(g, 'soldier', 5);
    expect(g.arrowTargets().some((b) => b.soldier)).toBe(false); // at peace: no stray arrow finds him
    const body = g.arrowTargets(soldier).find((b) => b.soldier === soldier); // aimed at: he counts
    expect(body).toBeTruthy();
    const hp = soldier.hp;
    g.shoot(chestOf(body), 1); // loosed his way, but not at him
    for (let i = 0; i < 60; i++) g.updateArrows(1 / 60);
    expect(soldier.hp).toBe(hp);
    g.shoot({ ...chestOf(body), person: soldier }, 1);
    expect(soldier.aimed).toBe(AIM_HOLD);
    for (let i = 0; i < 60; i++) g.updateArrows(1 / 60);
    expect(soldier.hp).toBeLessThan(hp);
    expect(soldier.angry).toBeGreaterThan(0);
    // the aim wears off: once he has calmed down, arrows pass him by again
    soldier.angry = 0;
    g.villagers.scan = Infinity; // brought out from afar: the next look about would send him home
    g.villagers.tick(AIM_HOLD + 0.1);
    expect(g.fairGame(soldier)).toBe(false);
  });

  it('lets a skill aimed at the king strike him, and one aimed elsewhere leave him be', () => {
    const g = caster('fireball');
    const king = bringOut(g, 'king', 6);
    const hp = king.hp;
    expect(g.actives.cast('fireball', aimAt(g, king))).toBe(true); // nobody named: it flies on past
    for (let i = 0; i < 40 && g.actives.shots.length; i++) g.actives.tick(0.05);
    expect(king.hp).toBe(hp);
    g.actives.cool = {};
    g.player.mana = g.maxMana;
    expect(g.actives.cast('fireball', aimAt(g, king, king))).toBe(true);
    for (let i = 0; i < 40 && g.actives.shots.length; i++) g.actives.tick(0.05);
    expect(king.hp).toBeLessThan(hp);
    expect(king.angry).toBeGreaterThan(0);
  });

  it('wounds soldiers out for the player with a skill, as it does creatures', () => {
    const g = caster('whirlwind');
    const soldier = bringOut(g, 'soldier', 2);
    soldier.angry = 30; // already turned on the player
    const hp = soldier.hp;
    expect(g.actives.cast('whirlwind', aimAt(g, soldier))).toBe(true);
    expect(soldier.hp).toBeLessThan(hp);
  });

  it('takes the aim back when the skill does not go off', () => {
    const g = caster('titan_breaker');
    const soldier = bringOut(g, 'soldier', -2); // behind the player
    expect(g.actives.cast('titan_breaker', { dx: 1, dz: 0, person: soldier })).toBe(false); // facing away
    expect(soldier.aimed ?? 0).toBe(0);
    expect(g.fairGame(soldier)).toBe(false);
  });
});
