import { describe, it, expect } from 'vitest';
import { Game } from '../src/game/game.js';
import { ITEMS } from '../src/game/items.js';
import { magicOf, inBody } from '../src/game/archery.js';
import { RECIPES, matchRecipe, layout } from '../src/game/crafting.js';
import { fits } from '../src/game/enhance.js';
import { categoryOf } from '../src/ui/panels.js';
import { INVOCATIONS, RANK_ARTS, NODE, MOD_LIMITS, SKILL_SLOTS, describe as describeNode } from '../src/game/skilltree.js';
import { Progress } from '../src/game/progress.js';
import { SKILL_KEYS } from '../src/ui/skillbar.js';
import { DEFAULT_KEYS } from '../src/settings.js';
import { hitRadiusOf, bodyOf, ENEMY_KINDS } from '../src/game/game.js';
import { WEAK_TAKES } from '../src/game/actives.js';
import { levelOf } from '../src/game/mythics.js';
import { skillShape } from '../src/render/skillaim.js';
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
      'earthsplitter',
      'dragon_breath',
      'blizzard',
      'meteor_fall',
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
    // a brute (level 10) against a will of 21 (level 12, rank 6) is one that flees
    g.progress.level = 12;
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

// What one shot of a staff does to a creature of this kind, from 8 tiles off: the blows it lands, not
// what daylight takes from a night creature meanwhile.
const staffDamage = (weapon, kind) => {
  const g = newGame(50);
  expect(g.critChance).toBe(0);
  g.inv.slots[0] = { id: weapon, n: 1, d: ITEMS[weapon].uses };
  g.selected = 0;
  const e = g.spawnEnemy(g.player.x + 8, g.player.z, kind);
  e.hp = 1e6;
  let dealt = 0;
  g.on((type, d) => { if (type === 'hit' && d.amount) dealt += d.amount; });
  expect(g.castWeapon({ x: e.x, y: e.y + 0.8, z: e.z })).toBeTruthy();
  run(g, 1.2);
  return dealt;
};
const atRankOf = (rank) => (v) => (Array.isArray(v) ? v[Math.min(v.length, rank) - 1] : v);

describe('weapons for the great creatures', () => {
  it('defines the siege arbalest, giantbane staff and meteor rod, made at a workbench', () => {
    for (const id of ['arbalest', 'giantbane_staff', 'meteor_rod']) {
      const recipe = RECIPES.find((r) => r.out === id);
      expect(recipe, id).toBeTruthy();
      expect(matchRecipe(layout(recipe), new Set(['workbench']))).toBe(recipe);
      expect(categoryOf(recipe)).toBe('weapons');
      expect(fits('swift', ITEMS[id])).toBe(true);
    }
    expect(ITEMS.arbalest.ranged.great).toBe(2);
    expect(ITEMS.giantbane_staff.magic.great).toBe(2.5);
    expect(ITEMS.meteor_rod.magic.fall).toBe(true);
  });

  it('hits a great creature two and a half times as hard with the giantbane staff', () => {
    const toTroll = staffDamage('giantbane_staff', 'troll'), toBrute = staffDamage('giantbane_staff', 'brute');
    expect(toBrute).toBeGreaterThan(0);
    expect(toTroll / toBrute).toBeCloseTo(2.5, 2);
    // an ordinary staff does the same to both
    expect(staffDamage('void_staff', 'troll') / staffDamage('void_staff', 'brute')).toBeCloseTo(1, 2);
  });

  it('shoots heavy bolts from the siege arbalest that hit great creatures twice as hard', () => {
    const g = newGame(50), p = g.player;
    g.inv.slots[0] = { id: 'arbalest', n: 1, d: ITEMS.arbalest.uses };
    g.inv.slots[1] = { id: 'arrow', n: 10 };
    g.selected = 0;
    const shot = g.shoot({ x: p.x + 10, y: p.y + 1, z: p.z });
    expect(shot.great).toBe(2);
    expect(shot.heavy).toBe(true);
    const troll = g.spawnEnemy(p.x + 30, p.z, 'troll'), golem = g.spawnEnemy(p.x - 30, p.z, 'golem');
    troll.hp = golem.hp = 1e6;
    g.arrowHit({ enemy: troll }, shot);
    g.arrowHit({ enemy: golem }, shot);
    expect((1e6 - troll.hp) / (1e6 - golem.hp)).toBeCloseTo(2, 5);
  });

  it('calls a meteor down on the spot aimed at with the meteor rod, no further than its range', () => {
    const g = newGame(50), p = g.player;
    g.inv.slots[0] = { id: 'meteor_rod', n: 1, d: ITEMS.meteor_rod.uses };
    g.selected = 0;
    const foe = g.spawnEnemy(p.x + 10, p.z, 'golem');
    const mana = p.mana;
    const zone = g.castWeapon({ x: foe.x, z: foe.z });
    expect(zone).toBeTruthy();
    expect(p.mana).toBeLessThan(mana);
    expect([zone.x, zone.z]).toEqual([foe.x, foe.z]);
    expect(g.actives.zones).toContain(zone);
    run(g, 1.2);
    expect(g.enemies.includes(foe)).toBe(false);
    expect(g.actives.zones).toHaveLength(0);
    const far = g.castWeapon({ x: p.x + 200, z: p.z });
    expect(Math.hypot(far.x - p.x, far.z - p.z)).toBeCloseTo(ITEMS.meteor_rod.magic.range, 3);
  });

  it('can be struck on the flanks: a great creature\'s hit body matches its size', () => {
    expect(hitRadiusOf('gloomling')).toBe(bodyOf('gloomling') + 0.15);
    expect(hitRadiusOf('dragon')).toBeGreaterThan(bodyOf('dragon') + 1);
    const g = newGame(50);
    const dragon = g.spawnEnemy(g.player.x + 20, g.player.z, 'dragon');
    const body = g.arrowTargets().find((b) => b.enemy === dragon);
    expect(body.hit).toBeGreaterThanOrEqual(hitRadiusOf('dragon')); // its whole drawn body counts (hitBodyOf)
    // an arrow three tiles off its middle, at chest height, is in it
    expect(inBody({ x: body.x + 2.8, y: body.y + 1, z: body.z }, body)).toBe(true);
  });
});

describe('area skills, and how they are aimed', () => {
  it('Earthsplitter strikes and stuns along its line, and nothing beside or behind it', () => {
    const g = newGame(120), p = g.player;
    expect(g.learnSkill('earthsplitter')).toBe(true);
    const on = g.spawnEnemy(p.x + 8, p.z, 'golem'), off = g.spawnEnemy(p.x + 8, p.z + 6, 'golem'), behind = g.spawnEnemy(p.x - 5, p.z, 'golem');
    for (const e of [on, off, behind]) e.hp = 1e6;
    expect(g.actives.cast('earthsplitter', { x: p.x + 12, z: p.z })).toBe(true);
    expect(on.hp).toBeLessThan(1e6);
    expect(on.stun).toBeGreaterThan(0.5);
    expect(off.hp).toBe(1e6);
    expect(behind.hp).toBe(1e6);
  });

  it('Dragon\'s Breath burns what is in its cone and spares what is not', () => {
    const g = newGame(120), p = g.player;
    expect(g.learnSkill('dragon_breath')).toBe(true);
    const front = g.spawnEnemy(p.x + 5, p.z + 1, 'golem'), side = g.spawnEnemy(p.x, p.z + 6, 'golem'), back = g.spawnEnemy(p.x - 5, p.z, 'golem');
    for (const e of [front, side, back]) e.hp = 1e6;
    expect(g.actives.cast('dragon_breath', { x: p.x + 8, z: p.z })).toBe(true);
    expect(front.hp).toBeLessThan(1e6);
    expect(front.burn).toBeTruthy();
    expect(side.hp).toBe(1e6);
    expect(back.hp).toBe(1e6);
  });

  it('Blizzard strikes again and again, slows, and then ends', () => {
    const g = newGame(120), p = g.player;
    expect(g.learnSkill('blizzard')).toBe(true);
    const foe = g.spawnEnemy(p.x + 10, p.z, 'golem');
    foe.hp = 1e6;
    expect(g.actives.cast('blizzard', { x: foe.x, z: foe.z })).toBe(true);
    run(g, 0.2);
    const once = 1e6 - foe.hp;
    expect(once).toBeGreaterThan(0);
    run(g, 1);
    expect(1e6 - foe.hp).toBeGreaterThan(once * 2.5);
    expect(foe.slow).toBeGreaterThan(0);
    run(g, 5);
    expect(g.actives.zones).toHaveLength(0);
  });

  it('Meteor Fall lands after its delay and hits a great creature twice as hard', () => {
    const g = newGame(120), p = g.player;
    expect(g.learnSkill('meteor_fall')).toBe(true);
    const troll = g.spawnEnemy(p.x + 12, p.z, 'troll');
    troll.hp = 1e6;
    expect(g.actives.cast('meteor_fall', { x: troll.x, z: troll.z })).toBe(true);
    const zone = g.actives.zones.at(-1);
    expect(zone.great).toBe(2);
    run(g, 0.5);
    expect(troll.hp).toBe(1e6);
    run(g, 1.5);
    expect(1e6 - troll.hp).toBeGreaterThanOrEqual(zone.power * 2 * 0.999);
    expect(g.actives.zones).toHaveLength(0);
  });

  it('ends Thunder Call and Meteor Call when their time is up', () => {
    const g = newGame(120), p = g.player;
    expect(g.learnSkill('thunder_call')).toBe(true);
    expect(g.learnSkill('meteor_call')).toBe(true);
    expect(g.actives.cast('thunder_call', { x: p.x + 8, z: p.z })).toBe(true);
    expect(g.actives.zones[0].t).toBe(3.5);
    run(g, 4.5);
    expect(g.actives.zones).toHaveLength(0);
    g.player.mana = g.maxMana;
    expect(g.actives.cast('meteor_call', { x: p.x + 8, z: p.z })).toBe(true);
    run(g, 3);
    expect(g.actives.zones).toHaveLength(0);
  });

  it('weighs each creature in Conqueror\'s Haki by its level against the caster\'s: fall, freeze, flee, weaken or anger', () => {
    // a golem is level 10; at rank 1 the will is the caster's own level
    const aweAt = (level) => {
      const g = newGame(Math.max(20, level)), p = g.player; // enough Spirit for its mana
      expect(g.learnSkill('conquerors_haki')).toBe(true);
      g.progress.level = level;
      const e = g.spawnEnemy(p.x + 5, p.z, 'golem'), hp = e.hp;
      const said = [];
      g.on((type, d) => { if (type === 'toast') said.push(String(d?.text ?? d)); });
      expect(g.actives.cast('conquerors_haki')).toBe(true);
      g.actives.tickZones(0.01);
      return { g, e, hp, said: said.join(' | ') };
    };
    const fell = aweAt(200);
    expect(fell.g.enemies.includes(fell.e)).toBe(false);
    expect(fell.said).toMatch(/1 fell/);
    const froze = aweAt(40);
    expect(froze.e.stun).toBeGreaterThanOrEqual(3.9);
    expect(froze.e.hp).toBeLessThan(froze.hp);
    expect(froze.said).toMatch(/froze in fear/);
    const fled = aweAt(20);
    expect(fled.e.fear).toBeGreaterThan(3.9);
    expect(fled.e.hp).toBeLessThan(fled.hp);
    const weak = aweAt(12);
    expect(weak.e.weak).toBeGreaterThan(0);
    expect(weak.e.hp).toBeLessThan(weak.hp);
    // the stronger are not hurt or cowed: they are angered, and come for the caster
    const angry = aweAt(8);
    expect(angry.e.rage).toBeGreaterThan(0);
    expect(angry.e.hp).toBe(angry.hp);
    expect(angry.said).toMatch(/1 enraged/);
  });

  it('makes a weakened creature take more and deal less, and an angered one deal more', () => {
    const g = newGame(50), p = g.player;
    const e = g.spawnEnemy(p.x + 30, p.z, 'golem');
    e.hp = 1e6;
    const blow = () => { const before = e.hp; g.woundEnemy(e, 10, null, 0, 0, 0, 0); return before - e.hp; };
    const plain = blow();
    e.weak = 5;
    expect(blow()).toBeCloseTo(plain * WEAK_TAKES, 5);
    const taken = (setup) => {
      setup();
      p.health = g.maxHealth;
      g.hurt(1, e);
      return g.maxHealth - p.health;
    };
    const normal = taken(() => { e.weak = 0; e.rage = 0; });
    if (normal > 0) {
      expect(taken(() => { e.weak = 5; })).toBeLessThan(normal);
      expect(taken(() => { e.weak = 0; e.rage = 5; })).toBeGreaterThan(normal);
    }
  });

  it('kills the far weaker wild animals with Conqueror\'s Haki, and never simply fells a great creature', () => {
    const g = newGame(40), p = g.player;
    expect(g.learnSkill('conquerors_haki')).toBe(true);
    const deer = g.wildlife.spawn('deer', p.x + 5, p.z);
    expect(g.actives.cast('conquerors_haki')).toBe(true);
    g.actives.tickZones(0.01);
    expect(g.wildlife.list).not.toContain(deer);

    const big = newGame(1000);
    for (let r = 0; r < 6; r++) expect(big.learnSkill('conquerors_haki')).toBe(true);
    const kind = Object.keys(ENEMY_KINDS).find((k) => ENEMY_KINDS[k].tier === 'legendary' && !ENEMY_KINDS[k].sea && levelOf(k, 'legendary') < 170);
    const giant = big.spawnEnemy(big.player.x + 10, big.player.z, kind);
    expect(big.actives.cast('conquerors_haki')).toBe(true);
    big.actives.tickZones(0.01);
    expect(big.enemies).toContain(giant);
    expect(giant.stun).toBeGreaterThan(0);
  });

  it('lets area skills strike villagers of a lower level than the player, and no others', () => {
    const g = newGame(30), p = g.player;
    const low = { id: 'test:low', name: 'Ada', village: 'Testby', x: p.x + 3, z: p.z, hp: 10 };
    const high = { id: 'test:high', name: 'Bran', village: 'Testby', x: p.x - 3, z: p.z, hp: 10, lv: 60 };
    g.villagers.list.push(low, high);
    expect(g.arrowTargets().some((b) => b.soldier === low)).toBe(false);
    const area = g.areaTargets();
    expect(area.some((b) => b.soldier === low)).toBe(true);
    expect(area.some((b) => b.soldier === high)).toBe(false);
    g.actives.explode(p.x, p.z, 5, 4, 0, 'fire');
    expect(low.hp).toBeLessThan(10);
    expect(high.hp).toBe(10);
  });

  it('keeps Armament Haki within the damage-taken limit it can reach', () => {
    for (const node of INVOCATIONS) {
      for (const [key, v] of Object.entries(node.active.buff ?? {})) {
        if (key in MOD_LIMITS) expect(Math.max(...[v].flat()), `${node.id}.${key}`).toBeLessThanOrEqual(MOD_LIMITS[key]);
      }
    }
  });

  it('has nine skill keys, none bound twice, and a six-key save loads onto the first six', () => {
    expect(SKILL_SLOTS).toBe(9);
    expect(SKILL_KEYS.map((k) => DEFAULT_KEYS[k])).toEqual(['KeyZ', 'KeyG', 'KeyH', 'KeyB', 'KeyN', 'KeyY', 'KeyU', 'KeyI', 'KeyO']);
    const bound = Object.values(DEFAULT_KEYS);
    expect(new Set(bound).size).toBe(bound.length);
    const pr = new Progress({ level: 50, skills: { fireball: 1, dash: 1 }, bar: ['fireball', null, null, null, null, 'dash'] });
    expect(pr.bar).toEqual(['fireball', null, null, null, null, 'dash', null, null, null]);
    expect(pr.assign(8, 'fireball')).toBe(true);
    expect(pr.bar[8]).toBe('fireball');
    expect(pr.bar[0]).toBe(null);
  });

  it('draws each area skill\'s real shape at the rank held', () => {
    expect(skillShape(NODE.conquerors_haki.active, atRankOf(6))).toEqual({ mode: 'self', radius: 200 });
    expect(skillShape(NODE.meteor_fall.active, atRankOf(2))).toEqual({ mode: 'target', radius: 7 });
    expect(skillShape(NODE.blizzard.active, atRankOf(3))).toEqual({ mode: 'target', radius: 8 });
    expect(skillShape(NODE.earthsplitter.active, atRankOf(3))).toEqual({ mode: 'strip', length: 16, width: 2.4 });
    expect(skillShape(NODE.dragon_breath.active, atRankOf(1))).toEqual({ mode: 'cone', length: 8, arc: 70 });
  });
});
