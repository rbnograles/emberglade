/**
 * @file fear.test.js — Tests for the passive Fear Aura (src/game/combat/fear.js).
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
  wildSpawnLevel, scaleEnemyToLevel,
  FEAR_AWAKEN, FEAR_RADIUS, FEAR_FLEE, DEFY_MAX, DEFY_MIN, NEAR_LEVEL_BAND,
} from '../../src/game/combat/fear.js';
import { rankPieceId, RANK_SET, tierPieceId, TIER_SET } from '../../src/game/equipment/armour.js';
import { ARMOR_SLOTS, ITEMS } from '../../src/game/equipment/items.js';

/** A quiet game with every timed spawner switched off, at the given level. */
const newGame = (level = 1) => {
  const g = new Game({ seed: 1 });
  g.spawnTimer = g.golemTimer = g.wanderTimer = g.denizenTimer = Infinity;
  g.progress.level = level;
  return g;
};

describe('fear aura rules', () => {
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
  it('refuses lower-level chance spawns near the player', () => {
    const g = newGame(50), p = g.player;
    expect(g.spawnWild(p.x + 5, p.z, 'gloomling')).toBeNull();
    expect(g.enemies.length).toBe(0);
  });

  it('allows them outside the radius and before the aura awakens', () => {
    const g = newGame(50), p = g.player;
    expect(g.fear.allowSpawn('gloomling', p.x + FEAR_RADIUS + 5, p.z).ok).toBe(true);
    const young = newGame(1);
    expect(young.spawnWild(young.player.x + 5, young.player.z, 'gloomling')).not.toBeNull();
  });

  it('lets a Unique through as defiant when it wins its roll', () => {
    const g = newGame(40), p = g.player;
    g.fear.roll = () => 0; // always defies
    const e = g.spawnWild(p.x + 5, p.z, 'thornback');
    expect(e).not.toBeNull();
    expect(e.defiant).toBe(true);
    expect(e.rage).toBeGreaterThan(0);
    g.fear.roll = () => 0.99; // never defies
    expect(g.spawnWild(p.x + 6, p.z, 'thornback')).toBeNull();
  });

  it('leaves scripted spawnEnemy untouched', () => {
    const g = newGame(500), p = g.player;
    expect(g.spawnEnemy(p.x + 5, p.z, 'gloomling')).toBeTruthy();
  });
});

describe('fear aura pulse', () => {
  it('scares lower-level creatures into flight but not exempt or stronger ones', () => {
    const g = newGame(50), p = g.player;
    const weak = g.spawnEnemy(p.x + 4, p.z, 'gloomling');
    const raider = Object.assign(g.spawnEnemy(p.x - 4, p.z, 'gloomling'), { raid: true });
    const strong = g.spawnEnemy(p.x, p.z + 6, 'glasswalker'); // Lv 60 > 50
    g.fear.overawe();
    expect(weak.fear).toBe(FEAR_FLEE);
    expect(raider.fear ?? 0).toBe(0);
    expect(strong.fear ?? 0).toBe(0);
  });

  it('rolls a Unique once: defiant ones hunt, the rest flee', () => {
    const g = newGame(40), p = g.player;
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

  it('heralds the awakening once on crossing the level', () => {
    const said = [];
    const aura = new FearAura({ herald: (t) => said.push(t), progress: { level: 1 } });
    aura.levelled(FEAR_AWAKEN, FEAR_AWAKEN - 1);
    aura.levelled(FEAR_AWAKEN + 1, FEAR_AWAKEN);
    expect(said.filter((t) => t.includes('fear you')).length).toBe(1);
  });
});

describe('near-level commons, frame-0 deterrence, rare-repel perks & aura visuals', () => {
  it('stops a Lv 1 common from attacking a Lv 105 player immediately without waiting for a pulse', () => {
    const g = newGame(105), p = g.player;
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

  it('repels near-level Rare and Common monsters via Titles, complete Armor Sets, or Skills', () => {
    // 1. Title: Hero / King / Dragon Lord / Emperor
    const gTitle = newGame(105);
    gTitle.titles.unlock('title_hero');
    gTitle.titles.equip('title_hero');
    expect(gTitle.fear.repelsRare()).toBe(true);
    const nearRare = gTitle.spawnEnemy(gTitle.player.x + 4, gTitle.player.z, 'brute');
    scaleEnemyToLevel(nearRare, 105);
    expect(gTitle.fear.isCowed(nearRare)).toBe(true);

    // 2. Armor Set: Champion (Rank A) or Riftwalker (Unique Tier)
    const gSet = newGame(105);
    const champPieces = ['helm', 'pauldrons', 'cuirass', 'vambraces', 'greaves', 'sabatons']
      .map((end) => rankPieceId(RANK_SET.A, end));
    champPieces.forEach((id) => {
      gSet.armor.slots[ARMOR_SLOTS.indexOf(ITEMS[id].armor)] = { id, n: 1 };
    });
    expect(gSet.setPassive.repelRare).toBeGreaterThan(0);
    expect(gSet.fear.repelsRare()).toBe(true);

    const gTierSet = newGame(105);
    const riftPieces = ['helm', 'pauldrons', 'cuirass', 'vambraces', 'greaves', 'sabatons']
      .map((end) => tierPieceId(TIER_SET.unique, end));
    riftPieces.forEach((id) => {
      gTierSet.armor.slots[ARMOR_SLOTS.indexOf(ITEMS[id].armor)] = { id, n: 1 };
    });
    expect(gTierSet.fear.repelsRare()).toBe(true);

    // 3. Skills: Conqueror's Will or Legend Killer
    const gSkill = newGame(105);
    gSkill.progress.ranks.set('conquerors_haki', 1);
    gSkill.progress._mods = null;
    expect(gSkill.fear.repelsRare()).toBe(true);
    expect(gSkill.fear.auraVisual().repelsRare).toBe(true);

    const gPassiveSkill = newGame(150);
    gPassiveSkill.progress.ranks.set('legend_killer', 1);
    gPassiveSkill.progress._mods = null;
    expect(gPassiveSkill.fear.repelsRare()).toBe(true);
    expect(gPassiveSkill.fear.auraVisual().tier).toBe('sovereign');
  });

  it('produces escalating auraVisual descriptors for character rendering', () => {
    const g = newGame(1);
    expect(g.fear.auraVisual().active).toBe(false);
    g.progress.level = FEAR_AWAKEN;
    expect(g.fear.auraVisual()).toMatchObject({ active: true, tier: 'awakened', repelsRare: false });
    g.progress.level = 105;
    expect(g.fear.auraVisual()).toMatchObject({ active: true, tier: 'strong', repelsRare: false });
    g.titles.unlock('title_king');
    g.titles.equip('title_king');
    expect(g.fear.auraVisual()).toMatchObject({ active: true, tier: 'repel_rare', repelsRare: true });
    g.progress.level = 300;
    expect(g.fear.auraVisual()).toMatchObject({ active: true, tier: 'sovereign', repelsRare: true });
  });

  it('scales raid wave creatures near the player level so Lv 105 players do not fight Lv 1 raiders', () => {
    const g = newGame(105);
    g.raids.spawnWave(g.player.x + 12, g.player.z + 12, 3, ['gloomling', 'brute', 'spitter']);
    const raiders = g.enemies.filter((e) => e.raid);
    expect(raiders.length).toBe(3);
    for (const r of raiders) {
      expect(enemyLevel(r)).toBeGreaterThanOrEqual(100);
      expect(r.hp).toBeGreaterThan(50);
    }
  });

  it('wires auraVisual onto PlayerModel presenceAura glow meshes without tinting them on hurt', async () => {
    const { PlayerModel } = await import('../../src/render/characters/characters.js');
    const { DEFAULT_LOOK } = await import('../../src/game/equipment/looks.js');
    const g = newGame(1);
    const model = new PlayerModel(DEFAULT_LOOK);
    model.setPresenceAura(g.fear.auraVisual());
    expect(model.presenceAura.visible).toBe(false);

    g.progress.level = 105;
    model.setPresenceAura(g.fear.auraVisual());
    expect(model.presenceAura.visible).toBe(true);
    expect(model.presenceInnerRing.material.color.getHex()).toBe(0xffc857);
    expect(model.presenceMotes.length).toBeGreaterThan(0);

    model.update(0.1, false, 0, false, 1.0, false);
    const tintedSet = new Set(model.tinted);
    expect(tintedSet.has(model.presenceInnerRing)).toBe(false);
    expect(tintedSet.has(model.presenceShell)).toBe(false);

    g.titles.unlock('title_hero');
    g.titles.equip('title_hero');
    model.setPresenceAura(g.fear.auraVisual());
    expect(model.presenceInnerRing.material.color.getHex()).toBe(0xc084fc);
  });

  it('emits rising flame and wisp aura sprites instead of swirls for player auras', async () => {
    const THREE = await import('three');
    globalThis.document ??= { createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {}, setAttribute() {} }) };
    const { Sparks } = await import('../../src/render/effects/effects.js');
    const sparks = new Sparks(new THREE.Scene(), 48);

    expect(sparks.maps.auraFlame).toBeDefined();
    expect(sparks.maps.auraWisp).toBeDefined();
    expect(sparks.maps.swirl).toBeDefined();

    for (let i = 0; i < 32; i++) {
      sparks.aura(0, 0, 0, 0xc084fc, { accent: 0xffd25a, radius: 0.52, intensity: 1.0 });
    }
    const emitted = sparks.items.slice(0, 32);
    const mapsUsed = new Set(emitted.map((it) => it.sprite.material.map));
    expect(mapsUsed.has(sparks.maps.swirl)).toBe(false);
    expect(mapsUsed.has(sparks.maps.auraFlame)).toBe(true);
    expect(mapsUsed.has(sparks.maps.auraWisp)).toBe(true);

    // World motes continue using swirl_white.png unchanged.
    sparks.mote(0, 0, 0, 0xffffff, 0.4);
    expect(sparks.items[32].sprite.material.map).toBe(sparks.maps.swirl);

    // Updating scales flames taller than wide without crashing.
    sparks.update(0.12);
    const flameItem = emitted.find((it) => it.sprite.material.map === sparks.maps.auraFlame);
    expect(flameItem.sprite.scale.y).toBeGreaterThan(flameItem.sprite.scale.x);
  });
});
