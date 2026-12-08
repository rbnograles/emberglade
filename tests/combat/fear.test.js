/**
 * @file fear.test.js — Tests for the passive Fear Aura (src/game/fear.js).
 *
 * What: covers the pure rules (who is cowed, the defiance odds, who is exempt), the spawn gate wired
 * into Game's chance spawners, and the per-pulse behaviour over living creatures.
 * Why: the aura touches every ambient spawner, so a regression here could silently empty (or flood)
 * the world. Benefit: locks in "scripted spawns are never affected" and "Uniques may defy".
 */
import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import {
  FearAura, cowedBy, defyChance, exemptFromFear, kindLevel, enemyLevel,
  wildSpawnLevel, regionCreatureLevel, scaleEnemyToLevel,
  FEAR_AWAKEN, FEAR_RADIUS, FEAR_FLEE, DEFY_MAX, DEFY_MIN, NEAR_LEVEL_BAND,
} from '../../src/game/combat/fear.js';
import { rankPieceId, RANK_SET, tierPieceId, TIER_SET } from '../../src/game/equipment/armour.js';
import { ARMOR_SLOTS, ITEMS } from '../../src/game/equipment/items.js';

/** A quiet game with every timed spawner switched off, at the given level. */
const newGame = (level = 1, { haki = false } = {}) => {
  const g = new Game({ seed: 1 });
  g.spawnTimer = g.golemTimer = g.wanderTimer = g.denizenTimer = Infinity;
  g.progress.level = level;
  if (haki) g.progress.setHakiMastery(1);
  return g;
};

describe('fear aura rules', () => {
  it('guards Common to Unique levels without changing greater creatures', () => {
    const band = { min: 56, cap: 75 };
    expect(regionCreatureLevel('gloomling', band)).toBe(56);
    expect(regionCreatureLevel('thornback', band, 90)).toBe(75);
    expect(regionCreatureLevel('hydra', band, kindLevel('hydra'))).toBe(kindLevel('hydra'));
  });

  it('sleeps below the awakening level', () => {
    expect(cowedBy('gloomling', FEAR_AWAKEN - 1)).toBe(false);
    expect(cowedBy('gloomling', FEAR_AWAKEN)).toBe(true);
  });

  it('cows only kinds strictly below the player level', () => {
    expect(kindLevel('brute')).toBe(10);
    expect(cowedBy('brute', 10)).toBe(false);
    expect(cowedBy('brute', 11)).toBe(true);
  });

  it('never cows the great tiers', () => {
    expect(cowedBy('griffin', 1000)).toBe(false); // one of the Twelve
    expect(cowedBy('hydra', 1000)).toBe(false); // a Legendary wanderer
  });

  it('lets only Uniques defy, likelier the closer they are', () => {
    expect(defyChance('gloomling', 50)).toBe(0);
    const near = defyChance('thornback', 40), far = defyChance('thornback', 400);
    expect(near).toBeGreaterThan(far);
    expect(near).toBeLessThanOrEqual(DEFY_MAX);
    expect(far).toBe(DEFY_MIN);
    expect(defyChance('thornback', 20)).toBe(0); // Lv 32 is above a Lv 20 player: not cowed at all
  });

  it('exempts scripted creatures', () => {
    for (const flag of ['quest', 'raid', 'home', 'disaster', 'keeper', 'unleashed']) expect(exemptFromFear({ [flag]: 1 })).toBe(true);
    expect(exemptFromFear({})).toBe(false);
  });
});

describe('fear aura spawn gate', () => {
  it('refuses lower-level chance spawns near the player once Conqueror\'s Will is unlocked', () => {
    const g = newGame(50, { haki: true }), p = g.player;
    expect(g.spawnWild(p.x + 5, p.z, 'gloomling')).toBeNull();
    expect(g.enemies.length).toBe(0);
  });

  it('allows spawns outside the radius and whenever Conqueror\'s Will and aura armor sets are inactive', () => {
    const g = newGame(50, { haki: true }), p = g.player;
    expect(g.fear.allowSpawn('gloomling', p.x + FEAR_RADIUS + 5, p.z).ok).toBe(true);
    const locked = newGame(50);
    expect(locked.fear.awake).toBe(false);
    expect(locked.spawnWild(locked.player.x + 5, locked.player.z, 'gloomling')).not.toBeNull();
  });

  it('lets a Unique through as defiant when it wins its roll', () => {
    const g = newGame(40, { haki: true }), p = g.player;
    g.fear.roll = () => 0; // always defies
    const e = g.spawnWild(p.x + 5, p.z, 'thornback');
    expect(e).not.toBeNull();
    expect(e.defiant).toBe(true);
    expect(e.rage).toBeGreaterThan(0);
    g.fear.roll = () => 0.99; // never defies
    expect(g.spawnWild(p.x + 6, p.z, 'thornback')).toBeNull();
  });

  it('leaves scripted spawnEnemy untouched', () => {
    const g = newGame(500, { haki: true }), p = g.player;
    expect(g.spawnEnemy(p.x + 5, p.z, 'gloomling')).toBeTruthy();
  });
});

describe('fear aura pulse', () => {
  it('scares lower-level creatures into flight once unlocked, but not exempt or stronger ones', () => {
    const g = newGame(50, { haki: true }), p = g.player;
    const weak = g.spawnEnemy(p.x + 4, p.z, 'gloomling');
    const raider = Object.assign(g.spawnEnemy(p.x - 4, p.z, 'gloomling'), { raid: true });
    const strong = g.spawnEnemy(p.x, p.z + 6, 'glasswalker'); // Lv 60 > 50
    g.fear.overawe();
    expect(weak.fear).toBe(FEAR_FLEE);
    expect(raider.fear ?? 0).toBe(0);
    expect(strong.fear ?? 0).toBe(0);
  });

  it('rolls a Unique once: defiant ones hunt, the rest flee', () => {
    const g = newGame(40, { haki: true }), p = g.player;
    const a = g.spawnEnemy(p.x + 4, p.z, 'thornback');
    g.fear.roll = () => 0;
    g.fear.overawe();
    expect(a.defiant).toBe(true);
    expect(a.fear).toBe(0);
    const b = g.spawnEnemy(p.x - 4, p.z, 'thornback');
    g.fear.roll = () => 0.99;
    g.fear.overawe();
    expect(b.defiant).toBeFalsy();
    expect(b.fear).toBe(FEAR_FLEE);
    g.fear.roll = () => 0; // already rolled: no second chance
    g.fear.overawe();
    expect(b.defiant).toBeFalsy();
  });

  it('heralds the awakening once on crossing the level when Conqueror\'s Will is unlocked', () => {
    const said = [];
    const aura = new FearAura({
      herald: (t) => said.push(t),
      progress: { level: 1, rank: (id) => (id === 'conquerors_haki' ? 1 : 0) },
    });
    aura.levelled(FEAR_AWAKEN, FEAR_AWAKEN - 1);
    aura.levelled(FEAR_AWAKEN + 1, FEAR_AWAKEN);
    expect(said.filter((t) => t.includes('fear you')).length).toBe(1);
  });
});

describe('near-level commons, frame-0 deterrence, Conqueror\'s Will & armor set aura gating', () => {
  it('stops a Lv 1 common from attacking immediately once Conqueror\'s Will is unlocked', () => {
    const g = newGame(105, { haki: true }), p = g.player;
    const hpBefore = p.health;
    const weak = g.spawnEnemy(p.x + 1.0, p.z, 'gloomling');
    weak.cool = 0;
    // Freeze the periodic pulse so we prove frame-0 deterrence in updateEnemies() works immediately
    g.fear.pulse = 99;
    g.tick(0.05);
    expect(weak.fear).toBeGreaterThan(0);
    expect(p.health).toBe(hpBefore);
  });

  it('allows near-level Commons and Rares to engage when no Rare-repel perk is equipped, but cows weaker ones', () => {
    expect(cowedBy('gloomling', 105, { enemyLevel: 1 })).toBe(true);
    expect(cowedBy('gloomling', 105, { enemyLevel: 105 - NEAR_LEVEL_BAND - 1 })).toBe(true);
    expect(cowedBy('gloomling', 105, { enemyLevel: 100 })).toBe(false);
    expect(cowedBy('brute', 105, { enemyLevel: 102 })).toBe(false);
    expect(cowedBy('gloomling', 105, { enemyLevel: 105, repelRare: true })).toBe(true);
    expect(cowedBy('brute', 105, { enemyLevel: 105, repelRare: true })).toBe(true);
    // Uniques are above Rare and not unconditionally repelled by repelRare
    expect(cowedBy('glasswalker', 105, { enemyLevel: 105, repelRare: true })).toBe(false);
  });

  it('scales wild Common/Rare spawn levels per region band without letting Meadow reach Lv 105', () => {
    const meadowLv = wildSpawnLevel('meadow', 'gloomling', 105, () => 1);
    expect(meadowLv).toBe(35);
    expect(cowedBy('gloomling', 105, { enemyLevel: meadowLv })).toBe(true);

    const autumnLv = wildSpawnLevel('autumn', 'gloomling', 105, () => 0.5);
    expect(autumnLv).toBeGreaterThanOrEqual(99);
    expect(autumnLv).toBeLessThanOrEqual(105);
    expect(cowedBy('gloomling', 105, { enemyLevel: autumnLv })).toBe(false);

    const g = newGame(105);
    const e = g.spawnEnemy(g.player.x + 5, g.player.z, 'gloomling');
    scaleEnemyToLevel(e, 105);
    expect(enemyLevel(e)).toBe(105);
    expect(e.hp).toBeGreaterThan(50);
    expect(e.might).toBeGreaterThan(1);
  });

  it('activates monster-repelling aura only via Conqueror\'s Will or a qualifying complete Armor Set', () => {
    // 1. Titles or levels alone do NOT activate the aura before Conqueror's Will or an armor set
    const gTitle = newGame(105);
    gTitle.titles.unlock('title_hero');
    gTitle.titles.equip('title_hero');
    expect(gTitle.fear.awake).toBe(false);
    expect(gTitle.fear.repelsRare()).toBe(false);
    expect(gTitle.fear.auraVisual().active).toBe(false);
    const nearRare = gTitle.spawnEnemy(gTitle.player.x + 4, gTitle.player.z, 'brute');
    scaleEnemyToLevel(nearRare, 105);
    expect(gTitle.fear.isCowed(nearRare)).toBe(false);

    // 2. Armor Set: Champion (Rank A) or Riftwalker (Unique Tier) activates aura even without Conqueror's Will
    const gSet = newGame(105);
    const champPieces = ['helm', 'pauldrons', 'cuirass', 'vambraces', 'greaves', 'sabatons']
      .map((end) => rankPieceId(RANK_SET.A, end));
    champPieces.forEach((id) => {
      gSet.armor.slots[ARMOR_SLOTS.indexOf(ITEMS[id].armor)] = { id, n: 1 };
    });
    expect(gSet.setPassive.repelRare).toBeGreaterThan(0);
    expect(gSet.fear.awake).toBe(true);
    expect(gSet.fear.repelsRare()).toBe(true);
    expect(gSet.fear.auraVisual()).toMatchObject({ active: true, tier: 'repel_rare', repelsRare: true });
    // Removing one piece breaks the set and turns the aura back off
    gSet.armor.slots[ARMOR_SLOTS.indexOf('head')] = null;
    expect(gSet.fear.awake).toBe(false);
    expect(gSet.fear.auraVisual().active).toBe(false);

    const gTierSet = newGame(105);
    const riftPieces = ['helm', 'pauldrons', 'cuirass', 'vambraces', 'greaves', 'sabatons']
      .map((end) => tierPieceId(TIER_SET.unique, end));
    riftPieces.forEach((id) => {
      gTierSet.armor.slots[ARMOR_SLOTS.indexOf(ITEMS[id].armor)] = { id, n: 1 };
    });
    expect(gTierSet.fear.repelsRare()).toBe(true);

    // 3. Conqueror's Will unlocks the aura permanently
    const gSkill = newGame(105);
    gSkill.progress.setHakiMastery(1);
    expect(gSkill.fear.awake).toBe(true);
    expect(gSkill.fear.repelsRare()).toBe(true);
    expect(gSkill.fear.auraVisual()).toMatchObject({ active: true, tier: 'repel_rare', repelsRare: true });
    expect(gSkill.progress.fearAuraUnlocked).toBe(true);

    gSkill.progress.level = 150;
    expect(gSkill.fear.auraVisual().tier).toBe('sovereign');
  });

  it('produces blazing flame auraVisual descriptors only when unlocked by Conqueror\'s Will or Armor Set', () => {
    const g = newGame(1);
    expect(g.fear.auraVisual().active).toBe(false);
    g.progress.level = 105;
    expect(g.fear.auraVisual().active).toBe(false);
    g.titles.unlock('title_king');
    g.titles.equip('title_king');
    expect(g.fear.auraVisual().active).toBe(false);
    g.progress.setHakiMastery(1);
    expect(g.fear.auraVisual()).toMatchObject({ active: true, tier: 'repel_rare', repelsRare: true });
    g.progress.level = 150;
    expect(g.fear.auraVisual()).toMatchObject({ active: true, tier: 'sovereign', repelsRare: true });
  });

  it('uses the region cap for ordinary raiders and keeps scripted raid levels', () => {
    const g = newGame(105);
    const x = g.player.x + 12, z = g.player.z + 12;
    const band = g.gen.regionAt(x, z);
    g.raids.spawnWave(x, z, 3, ['gloomling', 'brute', 'spitter']);
    const raiders = g.enemies.filter((e) => e.raid);
    expect(raiders.length).toBe(3);
    expect(raiders.map(enemyLevel)).toEqual(Array(3).fill(band.cap));

    g.raids.spawnWave(x, z, 1, ['brute'], 90, 90, 'test-quest');
    const scripted = g.enemies.find((e) => e.storyRaidId === 'test-quest');
    expect(enemyLevel(scripted)).toBe(90);
  });

  it('wires auraVisual onto PlayerModel low Presence flames and embers without tinting on hurt', async () => {
    const { PlayerModel } = await import('../../src/render/characters/characters.js');
    const { DEFAULT_LOOK } = await import('../../src/game/equipment/looks.js');
    const g = newGame(105);
    const model = new PlayerModel(DEFAULT_LOOK);
    model.setPresenceAura(g.fear.auraVisual());
    expect(model.presenceAura.visible).toBe(false);

    g.progress.setHakiMastery(1);
    model.setPresenceAura(g.fear.auraVisual());
    expect(model.presenceAura.visible).toBe(true);
    expect(model.presenceGround.material.color.getHex()).toBe(0xff6b1a);
    expect(model.presenceFlames.length).toBeGreaterThan(0);
    expect(model.presenceFlames.every((flame) => flame.isSprite && flame.scale.y < 1)).toBe(true);
    expect(model.presenceMotes.every((ember) => ember.isSprite && ember.visible)).toBe(true);
    expect(model.auraRing.visible).toBe(false);
    expect(model.auraDisc.visible).toBe(false);

    model.update(0.1, false, 0, false, 1.0, false);
    const tintedSet = new Set(model.tinted);
    expect(tintedSet.has(model.presenceGround)).toBe(false);
    for (const f of model.presenceFlames) expect(tintedSet.has(f)).toBe(false);

    g.progress.level = 150;
    model.setPresenceAura(g.fear.auraVisual());
    expect(model.presenceGround.material.color.getHex()).toBe(0xff5a14);
    model.setPresenceAura(null);
    expect(model.presenceAura.visible).toBe(false);
    expect(model.auraRing.visible).toBe(true);
    expect(model.auraDisc.visible).toBe(true);
  });

  it('emits rising flame and wisp aura sprites instead of swirls for player auras', async () => {
    const THREE = await import('three');
    globalThis.document ??= { createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {}, setAttribute() {} }) };
    const { Sparks } = await import('../../src/render/effects/effects.js');
    const sparks = new Sparks(new THREE.Scene(), 80);

    expect(sparks.maps.auraFlame).toBeDefined();
    expect(sparks.maps.auraFire).toBeDefined();
    expect(sparks.maps.auraWisp).toBeDefined();
    expect(sparks.maps.swirl).toBeDefined();

    // Presence / Fear Aura fire mode emits thermal anime fire plumes and wisps
    for (let i = 0; i < 32; i++) {
      sparks.aura(0, 0, 0, 0xff6b1a, { accent: 0xffd24a, radius: 0.56, intensity: 1.0, fire: true });
    }
    const fireEmitted = sparks.items.slice(0, 32);
    const fireMaps = new Set(fireEmitted.map((it) => it.sprite.material.map));
    expect(fireMaps.has(sparks.maps.swirl)).toBe(false);
    expect(fireMaps.has(sparks.maps.auraFire)).toBe(true);
    expect(fireMaps.has(sparks.maps.auraWisp)).toBe(true);

    // Buff aura mode emits tintable stylized flame tongues and wisps
    for (let i = 0; i < 32; i++) {
      sparks.aura(0, 0, 0, 0x9beeff, { accent: 0xe6fbff, radius: 0.48, intensity: 0.8 });
    }
    const buffEmitted = sparks.items.slice(32, 64);
    const buffMaps = new Set(buffEmitted.map((it) => it.sprite.material.map));
    expect(buffMaps.has(sparks.maps.swirl)).toBe(false);
    expect(buffMaps.has(sparks.maps.auraFlame)).toBe(true);
    expect(buffMaps.has(sparks.maps.auraWisp)).toBe(true);

    // World motes continue using swirl_white.png unchanged.
    sparks.mote(0, 0, 0, 0xffffff, 0.4);
    expect(sparks.items[64].sprite.material.map).toBe(sparks.maps.swirl);

    // Updating scales flames taller than wide without crashing.
    sparks.update(0.12);
    const flameItem = fireEmitted.find((it) => it.sprite.material.map === sparks.maps.auraFire);
    expect(flameItem.sprite.scale.y).toBeGreaterThan(flameItem.sprite.scale.x);
  });
});
