import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { ITEMS } from '../../src/game/equipment/items.js';
import { magicOf, inBody } from '../../src/game/combat/archery.js';
import { RECIPES, matchRecipe, layout } from '../../src/game/equipment/crafting.js';
import { fits } from '../../src/game/equipment/enhance.js';
import { categoryOf } from '../../src/ui/menus/panels.js';
import { INVOCATIONS, ELEMENTALS, RANK_ARTS, NODE, MOD_LIMITS, SKILL_SLOTS, skillElement, describe as describeNode } from '../../src/game/progression/skilltree.js';
import { Progress } from '../../src/game/progression/progress.js';
import { SKILL_KEYS } from '../../src/ui/skills/skillbar.js';
import { DEFAULT_KEYS } from '../../src/core/settings.js';
import { hitRadiusOf, bodyOf, ENEMY_KINDS } from '../../src/game/simulation/game.js';
import { WEAK_TAKES } from '../../src/game/combat/actives.js';
import { levelOf } from '../../src/game/creatures/mythics.js';
import { skillShape } from '../../src/render/effects/skillaim.js';
import { RANK_WEAPONS, rankWeapons } from '../../src/game/settlements/guild.js';
import { buildModels, buildItemModels } from '../../src/render/engine/models.js';
import { PlayerModel, FirstPersonItem, heldGripKind } from '../../src/render/characters/characters.js';
import * as firstPersonMod from '../../src/render/cameras/firstperson.js';
import * as THREE from 'three';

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
    const s3 = g.spawnEnemy(g.player.x + 12, g.player.z + 12, 'brute');
    const s2Hp = s2.hp, s3Hp = s3.hp;
    expect(g.castWeapon({ x: s1.x, y: s1.y + 0.8, z: s1.z })).toBeTruthy();
    run(g, 0.9);
    expect(bolts.length).toBeGreaterThanOrEqual(2);
    expect(g.actives.zones.some((z) => z.look === 'thunder')).toBe(true);
    expect(s2.hp).toBeLessThan(s2Hp);
    expect(s3.hp).toBeLessThan(s3Hp);
  });

  it('refuses to cast when mana is too low', () => {
    const g = newGame(10);
    g.inv.slots[0] = { id: 'arcane_staff', n: 1, d: ITEMS.arcane_staff.uses };
    g.selected = 0;
    g.player.mana = 0;
    expect(g.castWeapon({ x: g.player.x + 5, z: g.player.z })).toBeNull();
  });
});

describe('invocation questline skills and Elemental & Space branch', () => {
  it('defines questline-gated Will/sovereign invocations and moved Elemental & Space skills', () => {
    expect(INVOCATIONS.map((n) => n.id)).toEqual([
      'observation_haki',
      'armament_haki',
      'conquerors_haki',
      'flash_step',
      'dimensional_cleave',
      'divine_departure',
    ]);
    expect(ELEMENTALS.map((n) => n.id)).toEqual([
      'thunder_call',
      'earthsplitter',
      'meteor_call',
      'dragon_breath',
      'spatial_warp',
      'gravity_crush',
      'blizzard',
      'black_hole',
      'meteor_fall',
      'cosmic_rift',
    ]);
    for (const node of [...INVOCATIONS, ...ELEMENTALS]) {
      expect(NODE[node.id]).toBe(node);
      for (let r = 1; r <= node.ranks; r++) {
        expect(describeNode(node, r), node.id).not.toMatch(/undefined|NaN|\{|\}/);
      }
    }
    expect(skillElement('black_hole')).toBe('space');
    expect(skillElement('spatial_warp')).toBe('space');
    expect(skillElement('cosmic_rift')).toBe('space');
    expect(skillElement('gravity_crush')).toBe('space');
  });

  it('gates Invocations behind Path of the Kindled Will questline and unlocks Rank 1 free on claim', () => {
    const g = newGame(100);
    expect(g.progress.blocker('observation_haki')).toMatch(/Kindled Will/);
    expect(g.learnSkill('armament_haki')).toBe(false);

    // Meet Kaien, complete his first authored trial, and learn at the teacher rather than claiming in Chronicle.
    g.questlines.note('teacher:invocations:met', 1);
    expect(g.trials.accept('invocations')).toBe(true);
    for (let i = 0; i < 30; i++) g.trials.strikeResolved('invocations', { sourceId: 'kaien_student', strikeId: `magic-test:${i}`, hit: i < 5 });
    expect(g.questlines.ready('invocations')).toBe(true);
    expect(g.questlines.claim('invocations')).toBe(false);
    expect(g.questlines.learnFromTeacher('invocations', 'teacher_unbound')).toBe(true);
    expect(g.progress.has('observation_haki')).toBe(true);

    g.progress.setUnlockedInvocations(INVOCATIONS.map((n) => n.id));
    expect(g.progress.blocker('observation_haki')).toBe('');
    expect(g.progress.has('observation_haki')).toBe(true);
    expect(g.progress.has('armament_haki')).toBe(true);
    expect(g.progress.has('conquerors_haki')).toBe(true);
    expect(g.progress.has('flash_step')).toBe(true);

    const baseDamage = g.damageScale;
    expect(g.actives.cast('armament_haki')).toBe(true);
    expect(g.damageScale).toBeGreaterThan(baseDamage);
    expect(g.mod('guard')).toBeGreaterThan(0);

    const foe = g.spawnEnemy(g.player.x + 2, g.player.z, 'brute');
    foe.hp = 10000;
    const hpBefore = foe.hp;
    const distBefore = Math.hypot(foe.x - g.player.x, foe.z - g.player.z);
    g.progress.setHakiMastery(10);
    expect(g.learnSkill('conquerors_haki')).toBe(false); // all ten ranks come from Kaien, never points
    expect(NODE.conquerors_haki.active.radius).toEqual([5, 10, 20, 40, 70, 100, 150, 200, 300, 400]);
    g.progress.level = 12;
    expect(g.actives.cast('conquerors_haki')).toBe(true);
    run(g, 1.0);
    expect(foe.hp).toBeLessThan(hpBefore);
    expect(foe.fear).toBeGreaterThan(0);
    expect(Math.hypot(foe.x - g.player.x, foe.z - g.player.z)).toBeGreaterThan(distBefore);
  });

  it('casts Elemental & Space skills including Black Hole terrain devouring and Spatial Warp teleportation', () => {
    const g = newGame(100);
    expect(g.learnSkill('thunder_call')).toBe(true);
    expect(g.learnSkill('meteor_call')).toBe(true);
    expect(g.learnSkill('gravity_crush')).toBe(true);
    expect(g.learnSkill('spatial_warp')).toBe(true);
    expect(g.learnSkill('black_hole')).toBe(true);

    const foe = g.spawnEnemy(g.player.x + 10, g.player.z, 'brute');
    const lightning = [];
    g.on((type, data) => { if (type === 'lightning') lightning.push(data); });

    const hp1 = foe.hp;
    expect(g.actives.cast('thunder_call', { x: foe.x, z: foe.z })).toBe(true);
    run(g, 1.0);
    expect(lightning.length).toBeGreaterThanOrEqual(1);
    expect(foe.hp).toBeLessThan(hp1);

    g.player.mana = g.maxMana;
    const meteorFoe = g.spawnEnemy(g.player.x + 6, g.player.z + 3, 'golem');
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

    // Spatial Warp teleports player to aimed spot and damages enemies on arrival
    g.player.mana = g.maxMana;
    const warpTarget = g.spawnEnemy(g.player.x + 8, g.player.z, 'brute');
    const hpWarp = warpTarget.hp;
    expect(g.actives.cast('spatial_warp', { x: warpTarget.x, z: warpTarget.z })).toBe(true);
    expect(Math.hypot(g.player.x - warpTarget.x, g.player.z - warpTarget.z)).toBeLessThan(2);
    expect(warpTarget.hp).toBeLessThan(hpWarp);

    // Black Hole pulls nearby foes inward + downward into the sinking earth and devours foliage & terrain
    g.player.mana = g.maxMana;
    const tx = Math.floor(g.player.x + 8), tz = Math.floor(g.player.z);
    g.world.set(tx, tz, { t: 'tree_oak' });
    g.gen.settlementAt = () => null;
    g.gen.campAt = () => false;
    g.gen.exileCityAt = () => null;
    g.gen.twelveAt = () => null;
    g.gen.dungeonAt = () => null;
    const hBefore = g.gen.tile(tx, tz).h;
    const bhFoe = g.spawnEnemy(tx + 2.5, tz + 0.5, 'brute');
    bhFoe.y = hBefore + 5; // start airborne to verify vertical gravity pull
    const bhHp = bhFoe.hp;
    const bhDistBefore = Math.hypot(bhFoe.x - (tx + 0.5), bhFoe.z - (tz + 0.5));
    expect(g.actives.cast('black_hole', { x: tx + 0.5, y: hBefore, z: tz + 0.5 })).toBe(true);
    const bhZone = g.actives.zones.find((z) => z.devour);
    expect(bhZone).toBeTruthy();
    const startR = bhZone.r, startGrowth = bhZone.growth;
    expect(startGrowth).toBeLessThan(0.5);
    expect(startR).toBeLessThan(bhZone.maxR);
    expect(bhZone.y).toBeGreaterThan(hBefore); // phase 1: floats above impact while growing
    expect(bhZone.sink).toBe(0);

    run(g, 1.0); // still growing smoothly while floating
    const midR = bhZone.r;
    expect(midR).toBeGreaterThan(startR);

    run(g, 1.4); // crosses half-life -> reaches large size and begins descending downward into the earth
    expect(bhZone.r).toBeGreaterThan(midR);
    expect(bhZone.sink).toBeGreaterThan(0);
    expect(bhZone.y).toBeLessThan(bhZone.floatY);
    expect(g.world.get(tx, tz)).toBe(null);
    expect(g.gen.tile(tx, tz).h).toBeLessThan(hBefore);
    expect(bhFoe.y).toBeLessThan(hBefore + 4);
    expect(Math.hypot(bhFoe.x - (tx + 0.5), bhFoe.z - (tz + 0.5))).toBeLessThan(bhDistBefore);
    expect(bhFoe.hp).toBeLessThan(bhHp);
  });

  it('casts 2-part S-Rank Hero Descent: leap shatters ground, pauses above to adjust aim, then slams crater & stun', () => {
    const g = newGame(500);
    g.guild.rank = 'S';
    expect(g.progress.has('s_hero_descent')).toBe(true);
    g.gen.settlementAt = () => null;
    g.gen.campAt = () => false;
    g.gen.exileCityAt = () => null;
    g.gen.twelveAt = () => null;
    g.gen.dungeonAt = () => null;

    const launchX = Math.floor(g.player.x), launchZ = Math.floor(g.player.z);
    const takeoffHBefore = g.gen.tile(launchX, launchZ).h;
    const initialAim = { x: g.player.x + 6, z: g.player.z };
    const leaps = [];
    const impacts = [];
    g.on((type, d) => {
      if (type === 'herodescentleap') leaps.push(d);
      if (type === 'herodescent') impacts.push(d);
    });

    // Part 1: Leap shatters takeoff earth and rises into aerial hover pause
    expect(g.actives.cast('s_hero_descent', initialAim)).toBe(true);
    expect(leaps.length).toBe(1);
    expect(g.gen.tile(launchX, launchZ).h).toBeLessThan(takeoffHBefore);
    expect(g.actives.descent.phase).toBe('leap');
    expect(g.actives.immune).toBe(true);

    run(g, 0.45);
    expect(g.actives.descent?.phase).toBe('hover');
    expect(g.player.y).toBeGreaterThan(takeoffHBefore + 14);

    // Part 2: Spawn enemy at adjusted target, adjust aim while paused above, confirm plunge!
    const foe = g.spawnEnemy(g.player.x + 10, g.player.z + 4, 'brute');
    foe.hp = 5000;
    const adjX = foe.x, adjZ = foe.z;
    const landingHBefore = g.gen.tile(Math.floor(adjX), Math.floor(adjZ)).h;
    expect(g.actives.confirmHeroDescent({ x: adjX, z: adjZ })).toBe(true);
    expect(g.actives.descent.phase).toBe('plunge');

    run(g, 0.45);
    expect(g.actives.descent).toBe(null);
    expect(impacts.length).toBe(1);
    expect(Math.hypot(g.player.x - adjX, g.player.z - adjZ)).toBeLessThan(0.5);
    expect(foe.hp).toBeLessThan(5000);
    expect(foe.stun).toBeGreaterThan(0);
    expect(g.gen.tile(Math.floor(adjX), Math.floor(adjZ)).h).toBeLessThanOrEqual(landingHBefore);
  });

  it('allows all attacks to destroy walls, pillars, doors, craftables, roofs, floors, and player houses', () => {
    const g = newGame(200);
    g.learnSkill('black_hole');
    g.player.mana = g.maxMana;
    const vx = Math.floor(g.player.x + 3), vz = Math.floor(g.player.z);
    const px = Math.floor(g.player.x - 3), pz = Math.floor(g.player.z);

    // Native wall + roof on (vx, vz), settlement placed pier/door/chimney nearby, and player house + craftables on (px, pz)
    g.world.set(vx, vz, { t: 'wood_wall' });
    g.gen.roofAt = (x, z) => (x === vx && z === vz ? 'thatch' : null);
    g.world.set(vx + 1, vz, { t: 'stone_pier', placed: true });
    g.world.setAt(vx + 1, vz, 1, { t: 'stone_wall', placed: true });
    g.world.set(vx + 2, vz, { t: 'door', placed: true });

    g.world.set(px, pz, { t: 'wood_wall', placed: true });
    g.world.setRoof(px, pz, 'thatch', 0);
    g.playerRoofs.add(`${px},${pz},0`);
    g.world.setFloor(px, pz, 'wood', 1);
    g.playerFloors.add(`${px},${pz},1`);
    g.world.set(px - 1, pz, { t: 'workbench', placed: true });
    g.world.set(px, pz - 1, { t: 'bed', placed: true });
    g.player.bed = { x: px, z: pz - 1, l: 0 };

    // Protected fixtures remain immune (filled chest + lostbag + fixed prop)
    g.world.set(px + 1, pz, { t: 'chest', placed: true, items: [{ id: 'wood', n: 2 }] });
    g.world.set(px, pz + 1, { t: 'stone_wall', placed: true, fixed: true });

    // Weapon primary swing breaks native wall and player-built door/craftable without needing a tool
    g.inv.slots[0] = { id: 'iron_sword', n: 1, d: ITEMS.iron_sword.uses };
    g.selected = 0;
    g.primary(vx, vz);
    g.primary(vx + 2, vz);
    expect(g.world.get(vx, vz)).toBe(null);
    expect(g.world.get(vx + 2, vz)).toBe(null);

    // Skill AoE explosion destroys settlement placed pier/chimney & roof
    g.actives.explode(vx + 1.5, vz + 0.5, 2.5, 80, 0, 'fire');
    expect(g.world.get(vx + 1, vz)).toBe(null);
    expect(g.world.getAt(vx + 1, vz, 1)).toBe(null);
    expect(g.world.getRoof(vx, vz, 0)).toBe(null);

    // AoE / Black Hole attack destroys player-built house walls, roof, upper floor, workbench, and bed
    const hits = [];
    g.on((type, d) => { if (type === 'hit') hits.push(d); });
    g.actives.explode(px + 0.5, pz + 0.5, 3, 80, 0, 'void');
    expect(hits.some((h) => h.object === 'thatch')).toBe(true);
    expect(hits.some((h) => h.object === 'wood')).toBe(true);
    expect(hits.every((h) => typeof h.object === 'string')).toBe(true);
    expect(g.world.get(px, pz)).toBe(null);
    expect(g.world.getRoof(px, pz, 0)).toBe(null);
    expect(g.world.getFloor(px, pz, 1)).toBe(null);
    expect(g.playerRoofs.has(`${px},${pz},0`)).toBe(false);
    expect(g.playerFloors.has(`${px},${pz},1`)).toBe(false);
    expect(g.world.get(px - 1, pz)).toBe(null);
    expect(g.world.get(px, pz - 1)).toBe(null);
    expect(g.player.bed).toBe(null);

    // Filled chest & fixed quest stone are still protected
    expect(g.world.get(px + 1, pz)?.t).toBe('chest');
    expect(g.world.get(px, pz + 1)?.t).toBe('stone_wall');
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
    run(g, 3); // the sword is held out, raised and brought down, and the cut runs out
    expect(g.enemies.includes(foe) ? foe.hp : 0).toBeLessThan(hpBefore);

    g.guild.rank = 'SS';
    expect(g.progress.has('ss_immortal_spirit')).toBe(true);
    expect(g.progress.has('ss_cataclysm')).toBe(true);
    expect(g.progress.has('sss_apex')).toBe(false);
    const ssFoe = g.spawnEnemy(g.player.x + 8, g.player.z, 'brute');
    const ssHp = ssFoe.hp;
    g.player.mana = g.maxMana; // an SS art costs more than the S art just cast left over
    expect(g.actives.cast('ss_cataclysm')).toBe(true);
    run(g, 2.5); // the casting circle, then the eruption rolls out to it
    expect(g.enemies.includes(ssFoe) ? ssFoe.hp : 0).toBeLessThan(ssHp);

    g.guild.rank = 'SSS';
    g.player.mana = g.maxMana;
    expect(g.progress.has('sss_apex')).toBe(true);
    expect(g.progress.has('sss_star_judgment')).toBe(true);
    const sssFoe = g.spawnEnemy(g.player.x + 6, g.player.z, 'golem');
    const sssHp = sssFoe.hp;
    expect(g.actives.cast('sss_star_judgment', { x: sssFoe.x, z: sssFoe.z })).toBe(true);
    run(g, 2.5); // the heavens open, then the sword falls
    expect(g.enemies.includes(sssFoe) ? sssFoe.hp : 0).toBeLessThan(sssHp);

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
    g.time = 0.7; // night: a troll burns away in daylight before the channel ends
    g.hurt = () => {}; // and it would beat the caster down over the long cast and fall
    expect(g.learnSkill('meteor_fall')).toBe(true);
    const troll = g.spawnEnemy(p.x + 12, p.z, 'troll');
    troll.hp = 1e6;
    const update = g.updateEnemies.bind(g), [tx, tz] = [troll.x, troll.z];
    g.updateEnemies = (dt) => (update(dt), Object.assign(troll, { x: tx, z: tz })); // held where the meteor is aimed
    const remove = g.removeEnemy.bind(g);
    g.removeEnemy = (e) => (e === troll && e.hp > 0 ? undefined : remove(e)); // and kept from wandering off over the long cast
    expect(g.actives.cast('meteor_fall', { x: troll.x, z: troll.z })).toBe(true);
    run(g, 2.5); // the channel, then the hand cast down
    const zone = g.actives.zones.at(-1);
    expect(zone.great).toBe(2);
    run(g, 0.5);
    expect(troll.hp).toBe(1e6);
    run(g, 3); // the rest of its fall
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

  it('weighs each creature in Conqueror\'s Will by its level against the caster\'s: fall, freeze, flee, weaken or anger', () => {
    // a golem is level 10; at rank 1 the will is the caster's own level
    const aweAt = (level) => {
      const g = newGame(Math.max(20, level)), p = g.player; // enough Spirit for its mana
      g.progress.setUnlockedInvocations(['conquerors_haki']);
      expect(g.progress.has('conquerors_haki')).toBe(true);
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
    expect(froze.e.stun).toBeGreaterThanOrEqual(1.9);
    expect(froze.e.hp).toBeLessThan(froze.hp);
    expect(froze.said).toMatch(/froze in fear/);
    const fled = aweAt(20);
    expect(fled.e.fear).toBeGreaterThan(1.9);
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

  it('kills the far weaker wild animals with Conqueror\'s Will, and never simply fells a great creature', () => {
    const g = newGame(40), p = g.player;
    g.progress.setUnlockedInvocations(['conquerors_haki']);
    expect(g.progress.has('conquerors_haki')).toBe(true);
    const deer = g.wildlife.spawn('deer', p.x + 5, p.z);
    expect(g.actives.cast('conquerors_haki')).toBe(true);
    g.actives.tickZones(0.01);
    expect(g.wildlife.list).not.toContain(deer);

    const big = newGame(1000);
    big.progress.setUnlockedInvocations(['conquerors_haki']);
    big.progress.setHakiMastery(10);
    const kind = Object.keys(ENEMY_KINDS).find((k) => ENEMY_KINDS[k].tier === 'legendary' && !ENEMY_KINDS[k].sea && levelOf(k, 'legendary') < 170);
    const giant = big.spawnEnemy(big.player.x + 10, big.player.z, kind);
    expect(big.actives.cast('conquerors_haki')).toBe(true);
    big.actives.tickZones(0.01);
    expect(big.enemies).toContain(giant);
    expect(giant.stun).toBeGreaterThan(0);
  });

  it('affects all NPCs (villagers, soldiers, knights, kings) with skills & Black Holes and triggers settlement hostility', () => {
    const g = newGame(20), p = g.player;
    g.actives.flashImmune = 5; // Keep the Lv 20 caster standing while angry knights & kings strike back
    const castle = g.gen.settlementsNear(0, 0, 4000).find((s) => s.kind === 'castle');
    expect(castle).toBeTruthy();
    Object.assign(p, { x: castle.x + 0.5, z: castle.z + 6.5, y: g.ground(castle.x + 0.5, castle.z + 6.5), mana: g.maxMana });
    g.villagers.scan = 0;
    g.villagers.tick(0.1);

    const king = g.villagers.list.find((v) => v.castle === castle.key && v.rank === 'king');
    const knight = g.villagers.list.find((v) => v.castle === castle.key && v.rank === 'knight');
    const low = { id: 'test:low', name: 'Ada', village: 'Testby', x: p.x + 2, z: p.z, home: { x: p.x + 2, z: p.z }, hp: 20, maxHp: 20 };
    const calmHesper = { id: 'test:hesper', name: 'Hesper', calm: true, x: p.x + 2, z: p.z, home: { x: p.x + 2, z: p.z }, hp: 50, maxHp: 50 };
    const allyGuard = { id: 'test:ally', name: 'Ally', commanded: true, x: p.x + 2, z: p.z, home: { x: p.x + 2, z: p.z }, hp: 50, maxHp: 50 };
    g.villagers.list.push(low, calmHesper, allyGuard);
    expect(king).toBeTruthy();
    expect(knight).toBeTruthy();

    // Bring king & high-level knight into Black Hole range right beside the player
    Object.assign(king, { x: p.x + 2.5, z: p.z + 1.0, home: { x: p.x + 2.5, z: p.z + 1.0 }, y: g.ground(p.x + 2.5, p.z + 1.0) });
    Object.assign(knight, { x: p.x + 1.0, z: p.z + 2.0, home: { x: p.x + 1.0, z: p.z + 2.0 }, y: g.ground(p.x + 1.0, p.z + 2.0) });
    const kingHp = king.hp, knightHp = knight.hp;

    const area = g.areaTargets();
    expect(area.some((b) => b.soldier === low)).toBe(true);
    expect(area.some((b) => b.soldier === king)).toBe(true);
    expect(area.some((b) => b.soldier === knight)).toBe(true);
    expect(area.some((b) => b.soldier === calmHesper)).toBe(false);
    expect(area.some((b) => b.soldier === allyGuard)).toBe(false);

    // Black Hole pull + devour hits villager, knight, and king regardless of level & triggers castle hostility
    g.inv.slots[0] = { id: 'blackhole_staff', n: 1, d: ITEMS.blackhole_staff.uses };
    g.selected = 0;
    expect(g.castWeapon({ x: p.x + 1.5, y: p.y + 0.8, z: p.z + 0.5 })).toBeTruthy();
    run(g, 0.9);
    expect(low.hp).toBeLessThan(20);
    expect(king.hp).toBeLessThan(kingHp);
    expect(knight.hp).toBeLessThan(knightHp);
    expect(calmHesper.hp).toBe(50);
    expect(allyGuard.hp).toBe(50);
    expect(king.angry).toBeGreaterThan(0);
    expect(knight.angry).toBeGreaterThan(0);
    expect(g.law.heat(castle.key)).toBeGreaterThanOrEqual(1);
    expect(g.law.hostile(knight)).toBe(true);
  });

  it('defines blackhole_staff and new Elemental & Space staves with recipes, voxel models, and staff tip auras', () => {
    const staffIds = ['earthshaker_staff', 'verdant_staff', 'nebula_staff', 'cosmos_staff', 'blackhole_staff'];
    const items = buildItemModels(buildModels());
    const player = new PlayerModel(undefined, items);
    const cam = new THREE.PerspectiveCamera();
    const fp = new firstPersonMod.FirstPersonItem(cam, items);

    for (const id of staffIds) {
      expect(ITEMS[id]?.magic, id).toBeTruthy();
      expect(heldGripKind(ITEMS[id])).toBe('staff');
      const recipe = RECIPES.find((r) => r.out === id);
      expect(recipe, id).toBeTruthy();
      expect(matchRecipe(layout(recipe), new Set(['workbench']))).toBe(recipe);
      expect(items.get(id)?.nv, `voxel model for ${id}`).toBeGreaterThan(0);

      player.setHeld(id, 'staff');
      expect(player.staffAuraGroup.visible, `3rd-person aura for ${id}`).toBe(true);
      expect(player.held.rotation.x, `tilted staff pose for ${id}`).toBeGreaterThan(0.5);
      fp.setHeld(id, 'staff');
      expect(fp.staffAuraGroup.visible, `1st-person aura for ${id}`).toBe(true);
    }

    // Blackhole staff carries event-horizon core and casts devouring Black Hole vortex
    player.setHeld('blackhole_staff', 'staff');
    expect(player.staffAuraVoid.visible).toBe(true);
    player.setHeld('longbow', 'bow');
    expect(player.staffAuraGroup.visible).toBe(false);
    expect(Math.abs(player.held.rotation.z)).toBeGreaterThan(0.2);

    const g = newGame(200);
    g.inv.slots[0] = { id: 'blackhole_staff', n: 1, d: ITEMS.blackhole_staff.uses };
    g.selected = 0;
    const foe = g.spawnEnemy(g.player.x + 12, g.player.z, 'brute');
    const hpBefore = foe.hp;
    expect(g.castWeapon({ x: foe.x, y: foe.y + 0.8, z: foe.z })).toBeTruthy();
    run(g, 0.8);
    expect(foe.hp).toBeLessThan(hpBefore);
    fp.dispose();
  });

  it('keeps Armament Will within the damage-taken limit it can reach', () => {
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
    expect(skillShape(NODE.conquerors_haki.active, atRankOf(6))).toEqual({ mode: 'self', radius: 100 });
    expect(skillShape(NODE.meteor_fall.active, atRankOf(2))).toEqual({ mode: 'target', radius: 7 });
    expect(skillShape(NODE.blizzard.active, atRankOf(3))).toEqual({ mode: 'target', radius: 8 });
    expect(skillShape(NODE.earthsplitter.active, atRankOf(3))).toEqual({ mode: 'strip', length: 16, width: 2.4 });
    expect(skillShape(NODE.dragon_breath.active, atRankOf(1))).toEqual({ mode: 'cone', length: 10, arc: 70 });
  });
});
