/**
 * Unit tests verifying aerial Meteor Rod aiming, high-tier weapon damage & effects,
 * Black Hole Staff singularity blooming, Crafting -> Weapons class separation,
 * NPC tooltip status card formatting, and Velaris Lv 350 average citizens.
 *
 * How: Exercises pure game/world/UI helpers (`rayTerrainPoint`, `bodyOnRay`, `nearestBodyToPoint`,
 * `Game.castWeapon`, `Game.attack`, `Game.shoot`, `weaponClassOf`, `weaponCatalogueGroups`,
 * `exileCityFolk`, and `villagerTip`) directly under Vitest without requiring a browser.
 * Why: Guarantees every user-reported issue stays permanently fixed and regression-tested.
 * Benefits:
 * - Verifies aerial Meteor Rod clicks land on ground targets instead of below the flyer.
 * - Verifies Black Hole Staff, AoE chaining staves, and high-tier melee/bow effects fire cleanly.
 * - Verifies Velaris citizens average exactly Lv 350 and Arch-Confessor Vaelen never shows 6 / 6 HP.
 */
import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { ITEMS } from '../../src/game/equipment/items.js';
import { WEAPON_CLASSES, weaponClassOf, isWeaponItem } from '../../src/game/equipment/weapons.js';
import { bodyOnRay, rayTerrainPoint, nearestBodyToPoint } from '../../src/game/combat/archery.js';
import { weaponCatalogueGroups } from '../../src/ui/equipment/weapon-view.js';
import { exileCityFolk, EXILE_QUESTGIVER_ID, EXILE_BROKER_ID, VELARIS_AVERAGE_LEVEL } from '../../src/world/settlements/exile-city.js';
import { villagerTip } from '../../src/ui/hud/creature-tip.js';

const run = (g, seconds, dt = 0.05) => {
  for (let t = 0; t < seconds; t += dt) g.tick(dt);
};

describe('aerial aiming and Meteor Rod accuracy', () => {
  it('intersects ground terrain from high aerial flight instead of landing beneath the player', () => {
    // Player soaring 18 tiles up at (0, 18, 0); camera behind/above at (0, 25, -10)
    const player = { x: 0, y: 18, z: 0 };
    const camOrigin = { x: 0, y: 25, z: -10 };
    const horse = { x: 14, y: 0, z: 12, r: 0.4, h: 1.0, animal: { kind: 'wild_horse' } };
    // Ray aimed straight from camera through the horse on flat ground y = 0
    const dir = { x: horse.x - camOrigin.x, y: 0.5 - camOrigin.y, z: horse.z - camOrigin.z };

    // 1. Direct bodyOnRay hits the horse from high altitude
    const direct = bodyOnRay(camOrigin, dir, [horse], 140);
    expect(direct).toBe(horse);

    // 2. Terrain ray-march lands accurately at the horse's (x, z) — NOT beneath (0, 0)
    const groundPt = rayTerrainPoint(camOrigin, dir, player, 52, () => 0);
    expect(groundPt.hitGround).toBe(true);
    expect(Math.hypot(groundPt.x - horse.x, groundPt.z - horse.z)).toBeLessThan(0.8);
    expect(Math.hypot(groundPt.x - player.x, groundPt.z - player.z)).toBeGreaterThan(15);

    // 3. Slightly off-center ground click snaps onto the horse via nearestBodyToPoint
    const nearClick = { x: horse.x + 0.7, z: horse.z - 0.5 };
    expect(nearestBodyToPoint(nearClick, [horse], 1.35, player, 52)).toBe(horse);
  });
});

describe('weapon damage buffs, Black Hole Staff, and true-to-description magic/melee/bow effects', () => {
  it('blooms a Black Hole right at the aimed target spot and pulls/crushes foes', () => {
    const g = new Game({ seed: 7 });
    g.progress.level = 120;
    g.player.mana = 200;
    g.inv.slots[0] = { id: 'blackhole_staff', n: 1, d: ITEMS.blackhole_staff.uses };
    g.selected = 0;

    const p = g.player;
    const foe = g.spawnEnemy(p.x + 12, p.z, 'golem');
    foe.hp = 50000;

    // Fire at exact aimed coordinates 12 tiles ahead (not 58 tiles away!)
    const shot = g.castWeapon({ x: foe.x, y: foe.y + 0.8, z: foe.z });
    expect(shot).toBeTruthy();
    expect(shot.blackhole).toBe(true);
    expect(shot.left).toBeLessThan(15);

    run(g, 0.5);
    const bhZone = g.actives.zones.find((z) => z.look === 'blackhole');
    expect(bhZone).toBeTruthy();
    expect(Math.hypot(bhZone.x - foe.x, bhZone.z - foe.z)).toBeLessThan(2.5);
    expect(bhZone.pull).toBe(true);
    expect(bhZone.devour).toBe(true);
    expect(foe.hp).toBeLessThan(50000);
  });

  it('triggers both AoE burst and chain arcs on high-tier chaining staves like Astral Weaver and Sovereign staff', () => {
    const g = new Game({ seed: 7 });
    g.progress.level = 150;
    g.player.mana = 200;
    g.inv.slots[0] = { id: 'astral_weaver_staff', n: 1, d: ITEMS.astral_weaver_staff.uses };
    g.selected = 0;

    const p = g.player;
    const e1 = g.spawnEnemy(p.x + 10, p.z, 'golem');
    const e2 = g.spawnEnemy(p.x + 14, p.z + 2, 'golem');
    e1.hp = e2.hp = 50000;

    const events = [];
    g.on((type, d) => { if (type === 'lightning' || type === 'skillburst') events.push({ type, d }); });

    expect(g.castWeapon({ x: e1.x, y: e1.y + 0.8, z: e1.z })).toBeTruthy();
    run(g, 0.5);

    expect(events.some((ev) => ev.type === 'skillburst' && ev.d.look === 'stars')).toBe(true);
    expect(events.some((ev) => ev.type === 'lightning' && ev.d.look === 'stars')).toBe(true);
    expect(e1.hp).toBeLessThan(50000);
    expect(e2.hp).toBeLessThan(50000);
  });

  it('emits melee weaponfx for high-tier blades/hammers and tags high-tier bow arrows with bowId', () => {
    const g = new Game({ seed: 7 });
    g.inv.slots[0] = { id: 'dawnbreaker_blade', n: 1, d: ITEMS.dawnbreaker_blade.uses };
    g.selected = 0;
    const foe = g.spawnEnemy(g.player.x + 1.5, g.player.z, 'golem');
    foe.hp = 50000;

    let fxPayload = null;
    g.on((type, d) => { if (type === 'weaponfx') fxPayload = d; });
    g.attack(foe);
    expect(fxPayload).toBeTruthy();
    expect(fxPayload.weaponId).toBe('dawnbreaker_blade');
    expect(fxPayload.power).toBe(ITEMS.dawnbreaker_blade.weapon);
    expect(ITEMS.dawnbreaker_blade.weapon).toBeGreaterThanOrEqual(40);
    expect(ITEMS.titan_crusher.weapon).toBeGreaterThanOrEqual(60);

    // High-tier bow carries bowId on shot & arrowhit
    g.inv.slots[0] = { id: 'starfall_bow', n: 1, d: ITEMS.starfall_bow.uses };
    g.inv.slots[1] = { id: 'arrow', n: 10 };
    const arrow = g.shoot({ x: g.player.x + 10, y: g.player.y + 1, z: g.player.z }, 1);
    expect(arrow.bowId).toBe('starfall_bow');
    expect(ITEMS.starfall_bow.ranged.damage).toBeGreaterThanOrEqual(45);
  });
});

describe('Crafting -> Weapons separation into weapon classes', () => {
  it('classifies every weapon into its proper class (sword, rod, staff, hammer, axe, spear, dagger, bow, arrow)', () => {
    expect(weaponClassOf('iron_sword', ITEMS.iron_sword)).toBe('sword');
    expect(weaponClassOf('dawnbreaker_blade', ITEMS.dawnbreaker_blade)).toBe('sword');
    expect(weaponClassOf('meteor_rod', ITEMS.meteor_rod)).toBe('rod');
    expect(weaponClassOf('glacier_wand', ITEMS.glacier_wand)).toBe('rod');
    expect(weaponClassOf('frost_scepter', ITEMS.frost_scepter)).toBe('rod');
    expect(weaponClassOf('cinder_grimoire', ITEMS.cinder_grimoire)).toBe('grimoire');
    expect(weaponClassOf('blackhole_staff', ITEMS.blackhole_staff)).toBe('staff');
    expect(weaponClassOf('astral_weaver_staff', ITEMS.astral_weaver_staff)).toBe('staff');
    expect(weaponClassOf('iron_warhammer', ITEMS.iron_warhammer)).toBe('hammer');
    expect(weaponClassOf('titan_crusher', ITEMS.titan_crusher)).toBe('hammer');
    expect(weaponClassOf('volcanic_greataxe', ITEMS.volcanic_greataxe)).toBe('axe');
    expect(weaponClassOf('frostbite_halberd', ITEMS.frostbite_halberd)).toBe('spear');
    expect(weaponClassOf('flint_dagger', ITEMS.flint_dagger)).toBe('dagger');
    expect(weaponClassOf('starfall_bow', ITEMS.starfall_bow)).toBe('bow');
    expect(weaponClassOf('fire_arrow', ITEMS.fire_arrow)).toBe('arrow');

    const validIds = new Set(WEAPON_CLASSES.map((c) => c.id));
    for (const [id, def] of Object.entries(ITEMS)) {
      if (!isWeaponItem(def) && !def.arrow) continue;
      expect(validIds.has(weaponClassOf(id, def)), `valid class for ${id}`).toBe(true);
    }
  });

  it('groups and filters Crafting -> Weapons cleanly by class including Singularity Blackhole staff under Staves', () => {
    const g = new Game(null, { seed: 7 }, { dev: true });
    const stations = new Set(['workbench', 'campfire']);
    const all = weaponCatalogueGroups(g, stations);
    expect(all.byClass.length).toBe(WEAPON_CLASSES.length);

    const stavesOnly = weaponCatalogueGroups(g, stations, { weaponClass: 'staff' });
    expect(stavesOnly.byClass.length).toBe(1);
    expect(stavesOnly.byClass[0].id).toBe('staff');
    expect(stavesOnly.byClass[0].entries.some((e) => e.id === 'blackhole_staff')).toBe(true);

    const rodsOnly = weaponCatalogueGroups(g, stations, { weaponClass: 'rod' });
    expect(rodsOnly.byClass.length).toBe(1);
    expect(rodsOnly.byClass[0].entries.some((e) => e.id === 'meteor_rod')).toBe(true);
  });
});

describe('Velaris Lv 350 peace-loving citizens and fixed NPC status card tooltip', () => {
  it('gives all 24 Velaris citizens an exact average level of 350 with massive HP and Strike power', () => {
    const g = new Game({ seed: 7 });
    const folk = exileCityFolk(g.gen.exileCity);
    expect(folk.length).toBe(24);
    expect(folk.every((v) => v.calm === true)).toBe(true);

    const avgLv = folk.reduce((sum, v) => sum + v.lv, 0) / folk.length;
    expect(avgLv).toBeCloseTo(VELARIS_AVERAGE_LEVEL, 5);
    expect(folk.every((v) => v.lv >= 320 && v.lv <= 400)).toBe(true);
    expect(folk.every((v) => v.maxHp >= 5000 && v.hp === v.maxHp)).toBe(true);
    expect(folk.every((v) => v.hit >= 100)).toBe(true);

    const vaelen = folk.find((v) => v.id === EXILE_QUESTGIVER_ID);
    const morvain = folk.find((v) => v.id === EXILE_BROKER_ID);
    expect(vaelen.lv).toBe(395);
    expect(morvain.lv).toBe(400);

    // Tooltip card for Arch-Confessor Vaelen displays real massive HP, Level 395, Strikes, and compact non-overflowing badge
    const tip = villagerTip(vaelen, g);
    expect(tip.badge.text).toBe('Arch-Confessor');
    expect(tip.kind).toContain('Lv 395');
    const hpRow = tip.stats.find(([k]) => k === 'Health');
    expect(hpRow[1]).not.toBe('6 / 6');
    expect(hpRow[1]).toBe(`${vaelen.maxHp} / ${vaelen.maxHp}`);
    expect(tip.stats).toContainEqual(['Level', '395']);
    expect(tip.stats.some(([k]) => k === 'Strikes')).toBe(true);
    expect(tip.stats).toContainEqual(['Oath', 'Peace-Loving Sanctuary']);
  });
});
