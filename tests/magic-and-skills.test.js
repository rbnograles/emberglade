import { describe, it, expect } from 'vitest';
import { Game } from '../src/game/game.js';
import { ITEMS } from '../src/game/items.js';
import { magicOf } from '../src/game/archery.js';
import { RECIPES, matchRecipe, layout } from '../src/game/crafting.js';
import { fits } from '../src/game/enhance.js';
import { categoryOf } from '../src/ui/panels.js';
import { INVOCATIONS, RANK_ARTS, NODE, describe as describeNode } from '../src/game/skilltree.js';
import { RANK_WEAPONS, rankWeapons } from '../src/game/guild.js';

const newGame = (level = 100) => {
  const g = new Game({ seed: 1 });
  g.spawnTimer = g.golemTimer = g.wanderTimer = g.seaTimer = Infinity;
  g.progress.level = level;
  for (let i = 0; i < 60; i++) g.raiseStat('spirit');
  g.player.mana = g.maxMana;
  return g;
};

const run = (g, seconds, dt = 0.05) => {
  for (let t = 0; t < seconds; t += dt) {
    g.player.hunger = g.player.thirst = 10;
    g.tick(dt);
  }
};

describe('long-range magic weapons', () => {
  it('defines arcane_staff, frost_scepter, storm_staff, ember_staff, and void_staff with recipes, categories, and enhancements', () => {
    for (const id of ['arcane_staff', 'frost_scepter', 'storm_staff', 'ember_staff', 'void_staff']) {
      expect(ITEMS[id]?.magic, id).toBeTruthy();
      expect(ITEMS[id].magic.range).toBeGreaterThanOrEqual(36);
      expect(magicOf({ id })).toEqual(ITEMS[id].magic);
      const recipe = RECIPES.find((r) => r.out === id);
      expect(recipe, id).toBeTruthy();
      expect(matchRecipe(layout(recipe), new Set(['workbench']))).toBe(recipe);
      expect(categoryOf(recipe)).toBe('weapons');
      expect(fits('lasting', ITEMS[id])).toBe(true);
      expect(fits('swift', ITEMS[id])).toBe(true);
      expect(fits('ember', ITEMS[id])).toBe(false);
    }
  });

  it('casts a piercing arcane bolt from arcane_staff and consumes mana', () => {
    const g = newGame(50);
    g.inv.slots[0] = { id: 'arcane_staff', n: 1, d: ITEMS.arcane_staff.uses };
    g.selected = 0;
    const manaBefore = g.player.mana;
    const e1 = g.spawnEnemy(g.player.x + 6, g.player.z, 'gloomling');
    const e2 = g.spawnEnemy(g.player.x + 10, g.player.z, 'gloomling');
    const hp1 = e1.hp, hp2 = e2.hp;

    const shot = g.castWeapon({ x: g.player.x + 12, y: e1.y + 0.8, z: g.player.z });
    expect(shot).toBeTruthy();
    expect(g.player.mana).toBeLessThan(manaBefore);
    expect(g.held.d).toBe(ITEMS.arcane_staff.uses - 1);

    run(g, 0.8);
    expect(e1.hp).toBeLessThan(hp1);
    expect(e2.hp).toBeLessThan(hp2);
  });

  it('chills targets in an area with frost_scepter and chains lightning with storm_staff', () => {
    const g = newGame(50);
    g.inv.slots[0] = { id: 'frost_scepter', n: 1, d: ITEMS.frost_scepter.uses };
    g.selected = 0;
    const f1 = g.spawnEnemy(g.player.x + 8, g.player.z, 'brute');
    const f2 = g.spawnEnemy(g.player.x + 9, g.player.z + 1, 'brute');
    const f1Hp = f1.hp, f2Hp = f2.hp;

    expect(g.castWeapon({ x: f1.x, y: f1.y + 0.8, z: f1.z })).toBeTruthy();
    run(g, 0.6);
    expect(f1.hp).toBeLessThan(f1Hp);
    expect(f2.hp).toBeLessThan(f2Hp);
    expect(f1.slow).toBeGreaterThan(0);

    g.inv.slots[0] = { id: 'storm_staff', n: 1, d: ITEMS.storm_staff.uses };
    const bolts = [];
    g.on((type, data) => { if (type === 'lightning') bolts.push(data); });
    const s1 = g.spawnEnemy(g.player.x + 12, g.player.z + 10, 'brute');
    const s2 = g.spawnEnemy(g.player.x + 14, g.player.z + 10, 'brute');
    const s2Hp = s2.hp;
    expect(g.castWeapon({ x: s1.x, y: s1.y + 0.8, z: s1.z })).toBeTruthy();
    run(g, 0.6);
    expect(bolts.length).toBeGreaterThanOrEqual(1);
    expect(s2.hp).toBeLessThan(s2Hp);
  });

  it('refuses to cast when mana is too low', () => {
    const g = newGame(10);
    g.inv.slots[0] = { id: 'arcane_staff', n: 1, d: ITEMS.arcane_staff.uses };
    g.selected = 0;
    g.player.mana = 0;
    expect(g.castWeapon({ x: g.player.x + 5, z: g.player.z })).toBeNull();
  });
});

describe('invocation skills: Haki, Thunder Call, Meteor Call, Gravity Crush', () => {
  it('defines valid invocation nodes that can be learned and described cleanly', () => {
    expect(INVOCATIONS.map((n) => n.id)).toEqual([
      'armament_haki',
      'conquerors_haki',
      'thunder_call',
      'meteor_call',
      'gravity_crush',
    ]);
    for (const node of INVOCATIONS) {
      expect(NODE[node.id]).toBe(node);
      for (let r = 1; r <= node.ranks; r++) {
        expect(describeNode(node, r), node.id).not.toMatch(/undefined|NaN|\{|\}/);
      }
    }
  });

  it('activates Armament Haki buff and Conqueror\'s Haki 20-200 tile fear + damage aura', () => {
    const g = newGame(30);
    expect(g.learnSkill('armament_haki')).toBe(true);
    for (let r = 0; r < 6; r++) expect(g.learnSkill('conquerors_haki')).toBe(true);
    expect(NODE.conquerors_haki.active.radius).toEqual([20, 30, 50, 70, 100, 200]);

    const baseDamage = g.damageScale;
    expect(g.actives.cast('armament_haki')).toBe(true);
    expect(g.damageScale).toBeGreaterThan(baseDamage);
    expect(g.mod('guard')).toBeGreaterThan(0);

    const foe = g.spawnEnemy(g.player.x + 2, g.player.z, 'brute');
    foe.hp = 10000;
    const hpBefore = foe.hp;
    const distBefore = Math.hypot(foe.x - g.player.x, foe.z - g.player.z);
    expect(g.actives.cast('conquerors_haki')).toBe(true);
    run(g, 1.0);
    expect(foe.hp).toBeLessThan(hpBefore);
    expect(foe.fear).toBeGreaterThan(0);
    const distAfter = Math.hypot(foe.x - g.player.x, foe.z - g.player.z);
    expect(distAfter).toBeGreaterThan(distBefore);
  });

  it('casts Thunder Call, Meteor Call, and Gravity Crush zones', () => {
    const g = newGame(80);
    expect(g.learnSkill('thunder_call')).toBe(true);
    expect(g.learnSkill('meteor_call')).toBe(true);
    expect(g.learnSkill('gravity_crush')).toBe(true);

    const foe = g.spawnEnemy(g.player.x + 10, g.player.z, 'brute');
    const lightning = [];
    g.on((type, data) => { if (type === 'lightning') lightning.push(data); });

    const hp1 = foe.hp;
    expect(g.actives.cast('thunder_call', { x: foe.x, z: foe.z })).toBe(true);
    run(g, 1.0);
    expect(lightning.length).toBeGreaterThanOrEqual(1);
    expect(foe.hp).toBeLessThan(hp1);

    g.player.mana = g.maxMana;
    const meteorFoe = g.spawnEnemy(g.player.x + 12, g.player.z + 6, 'golem');
    const hp2 = meteorFoe.hp;
    expect(g.actives.cast('meteor_call', { x: meteorFoe.x, z: meteorFoe.z })).toBe(true);
    run(g, 2.5);
    expect(meteorFoe.hp).toBeLessThan(hp2);

    g.player.mana = g.maxMana;
    const farFoe = g.spawnEnemy(g.player.x + 15, g.player.z, 'brute');
    const hp3 = farFoe.hp;
    expect(g.actives.cast('gravity_crush', { x: farFoe.x - 3, z: farFoe.z })).toBe(true);
    run(g, 0.5);
    expect(farFoe.hp).toBeLessThan(hp3);
    expect(farFoe.slow).toBeGreaterThan(0);
  });
});

describe('S, SS, and SSS guild rank skills', () => {
  it('unlocks S, SS, and SSS rank arts progressively as Adventurers\' Guild rank rises', () => {
    const g = newGame(800);
    for (const art of RANK_ARTS) {
      expect(describeNode(art), art.id).not.toMatch(/undefined|NaN|\{|\}/);
      expect(g.progress.has(art.id)).toBe(false);
      expect(g.progress.blocker(art.id)).toBe(`Granted at guild rank ${art.grantedRank}`);
    }

    g.guild.rank = 'S';
    expect(g.progress.has('s_vanguard')).toBe(true);
    expect(g.progress.has('s_heaven_slash')).toBe(true);
    expect(g.progress.has('ss_cataclysm')).toBe(false);
    expect(g.progress.has('sss_star_judgment')).toBe(false);

    const foe = g.spawnEnemy(g.player.x + 3, g.player.z, 'brute');
    const hpBefore = foe.hp;
    expect(g.actives.cast('s_heaven_slash', { x: foe.x, z: foe.z, dx: 1, dz: 0 })).toBe(true);
    expect(foe.hp).toBeLessThan(hpBefore);

    g.guild.rank = 'SS';
    expect(g.progress.has('ss_immortal_spirit')).toBe(true);
    expect(g.progress.has('ss_cataclysm')).toBe(true);
    expect(g.progress.has('sss_apex')).toBe(false);
    const ssFoe = g.spawnEnemy(g.player.x + 8, g.player.z, 'brute');
    const ssHp = ssFoe.hp;
    expect(g.actives.cast('ss_cataclysm')).toBe(true);
    expect(ssFoe.hp).toBeLessThan(ssHp);

    g.guild.rank = 'SSS';
    g.player.mana = g.maxMana;
    expect(g.progress.has('sss_apex')).toBe(true);
    expect(g.progress.has('sss_star_judgment')).toBe(true);
    const sssFoe = g.spawnEnemy(g.player.x + 6, g.player.z, 'golem');
    const sssHp = sssFoe.hp;
    expect(g.actives.cast('sss_star_judgment', { x: sssFoe.x, z: sssFoe.z })).toBe(true);
    run(g, 1.0);
    expect(sssFoe.hp).toBeLessThan(sssHp);

    // Save and reload preserves S/SS/SSS rank arts
    const reloaded = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(reloaded.progress.has('s_vanguard')).toBe(true);
    expect(reloaded.progress.has('ss_cataclysm')).toBe(true);
    expect(reloaded.progress.has('sss_star_judgment')).toBe(true);
    expect(reloaded.progress.has('ex_sovereign')).toBe(false);
  });

  it('defines exclusive Guild rank weapons and staves for B through EX', () => {
    for (const [rank, ids] of Object.entries(RANK_WEAPONS)) {
      expect(rankWeapons(rank)).toEqual(ids);
      for (const id of ids) {
        expect(ITEMS[id], id).toBeTruthy();
        expect(ITEMS[id].weapon || ITEMS[id].magic, id).toBeTruthy();
        expect(RECIPES.some((r) => r.out === id), `${id} should be exclusive`).toBe(false);
      }
    }
  });
});
