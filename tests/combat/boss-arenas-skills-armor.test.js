/**
 * Comprehensive unit tests for:
 *  1. Clear boss arenas (no trees/stones/clutter) & full-arena aggro on entry.
 *  2. 4 distinct telegraphed skills per boss (Impact, Line/Charge, Donut Nova, Staggered Cataclysm).
 *  3. Special creature-tier drop armor sets across all 7 tiers (Common through Absolute).
 *
 * How: Exercises `Worldgen.arenaAt()`, `Territories.arenaAt()`, `Game.updateEnemies()`,
 * `bossSkillsOf()`, `Game.castBossSkill()`, `Game.updateQuakes()`, `TIER_SETS`, `rollTierArmorDrop()`,
 * `Game.killEnemy()`, `SETS`, `badgePixels()`, and `addArmourModels()` directly in Vitest.
 * Why: Verifies all three pillars end-to-end without flaky timing or browser overhead.
 * Benefits:
 * - Prevents regressions across worldgen arena clearing, boss combat skills, and tier loot sets.
 */
import { describe, it, expect } from 'vitest';
import { Game, ENEMY_KINDS, hitBodyOf, seaSubmergeY } from '../../src/game/simulation/game.js';
import { WATER_Y } from '../../src/world/generation/worldgen.js';
import { TERRITORY_RADIUS } from '../../src/game/creatures/territories.js';
import { BOSS_SKILL_COUNT, bossSkillsOf, SLAM_WINDUP, NOVA_WINDUP, CATACLYSM_COUNT, CHARGE_STEPS } from '../../src/game/combat/bossfight.js';
import { TIERS, isGreat } from '../../src/game/creatures/mythics.js';
import { TIER_SETS, TIER_SET, tierSetPieces, rollTierArmorDrop } from '../../src/game/equipment/armour.js';
import { ITEMS, ARMOR_SLOTS } from '../../src/game/equipment/items.js';
import { SETS, setProgress, setBonus } from '../../src/game/equipment/sets.js';
import { addArmourModels } from '../../src/render/equipment/armour-models.js';
import { ModelSet } from '../../src/render/engine/model-set.js';
import { PlayerModel } from '../../src/render/characters/characters.js';
import { DEFAULT_LOOK } from '../../src/game/equipment/looks.js';

const newGame = () => {
  const g = new Game({ seed: 1 });
  g.spawnTimer = g.golemTimer = g.wanderTimer = g.seaTimer = g.denizenTimer = Infinity;
  return g;
};

const goTo = (g, x, z) => Object.assign(g.player, { x, z, y: g.ground(x, z), vy: 0 });

const wear = (g, id) => {
  const slot = ARMOR_SLOTS.indexOf(ITEMS[id].armor);
  g.cursor = { id, n: 1 };
  g.clickArmor(slot);
  g.cursor = null;
};

describe('clear boss arenas and arena aggro', () => {
  it('clears all trees, stones, rocks, and natural clutter inside every land boss territory', () => {
    const g = newGame();
    const landTerritories = g.territories.near(0, 0, 2000).filter((t) => !t.sea).slice(0, 5);
    expect(landTerritories.length).toBeGreaterThan(0);

    for (const t of landTerritories) {
      const cx = Math.floor(t.x), cz = Math.floor(t.z);
      for (let dz = -TERRITORY_RADIUS; dz <= TERRITORY_RADIUS; dz += 2) {
        for (let dx = -TERRITORY_RADIUS; dx <= TERRITORY_RADIUS; dx += 2) {
          const tx = cx + dx, tz = cz + dz;
          const dist = Math.hypot(tx + 0.5 - t.x, tz + 0.5 - t.z);
          if (dist > TERRITORY_RADIUS - 0.5) continue;
          const tile = g.gen.tile(tx, tz);
          if (tile.water || tile.settled) continue;
          expect(g.gen.arenaAt(tx, tz), `${t.key} at (${tx},${tz})`).toBeTruthy();
          expect(g.gen.object(tx, tz), `${t.key} clutter at (${tx},${tz})`).toBe(null);
        }
      }
    }
  });

  it('clears wild clutter across Twelve guardian arenas while preserving the seal stone and corner standing stones', () => {
    const g = newGame();
    const griffinSite = g.gen.twelve.get('griffin');
    expect(griffinSite).toBeTruthy();
    // Seal stone in the center remains intact
    expect(g.gen.object(griffinSite.x, griffinSite.z)?.t).toBe('seal_stone');
    // Outer arena ring (outside the 9x9 settled dais, within TERRITORY_RADIUS) has zero trees/stones
    for (let dz = -TERRITORY_RADIUS; dz <= TERRITORY_RADIUS; dz += 2) {
      for (let dx = -TERRITORY_RADIUS; dx <= TERRITORY_RADIUS; dx += 2) {
        const tx = griffinSite.x + dx, tz = griffinSite.z + dz;
        const dist = Math.hypot(tx + 0.5 - (griffinSite.x + 0.5), tz + 0.5 - (griffinSite.z + 0.5));
        if (dist <= griffinSite.radius + 1 || dist > TERRITORY_RADIUS - 0.5) continue;
        const tile = g.gen.tile(tx, tz);
        if (tile.water || tile.settled) continue;
        expect(g.gen.object(tx, tz), `griffin arena (${tx},${tz})`).toBe(null);
      }
    }
  });

  it('fires from its post when the player enters its arena and disengages outside', () => {
    const g = newGame();
    const t = g.territories.near(0, 0, 3000).find((x) => !x.sea && !ENEMY_KINDS[x.kind].ranged);
    expect(t).toBeTruthy();
    g.time = 0.2;

    // Wake boss at the western side of its arena
    goTo(g, t.x - 10, t.z);
    g.territories.wait = 0;
    g.territories.tick(1);
    const e = g.enemies.find((x) => x.home === t.key);
    expect(e).toBeTruthy();
    e.x = t.x - 12;
    e.z = t.z;
    e.y = g.ground(e.x, e.z);
    e.engaged = 0;
    e.cool = 0;
    g.canSee = () => true;

    // Step JUST inside the eastern edge of the arena (32 tiles from boss—far beyond the old 14-tile dead zone!)
    goTo(g, t.x + t.radius - 2, t.z);
    const post = { x: e.x, z: e.z };
    for (let i = 0; i < 40; i++) g.updateEnemies(0.05);
    expect(e).toMatchObject(post);
    expect(g.projectiles).toContainEqual(expect.objectContaining({ by: e, shot: 'boulder' }));
    expect(e.engaged).toBeGreaterThan(0);

    // Step outside the arena: the boss disengages, resets its health and gates, and clears telegraphs.
    const fullHp = ENEMY_KINDS[t.kind].hp;
    e.hp = Math.floor(fullHp * 0.4);
    e.gate = 1;
    e.skillIndex = 2;
    g.castBossSkill(e, ENEMY_KINDS[t.kind], g.player, { x: t.x, z: t.z });
    expect(g.quakes.some((q) => q.by === e)).toBe(true);

    goTo(g, t.x + t.radius + 6, t.z);
    e.x = t.x + 18;
    const hpBefore = g.player.health;
    for (let i = 0; i < 60; i++) g.updateEnemies(0.05);
    expect(e.hp).toBe(fullHp);
    expect(e.gate).toBe(0);
    expect(e.skillIndex).toBe(0);
    expect(g.quakes.some((q) => q.by === e)).toBe(false);
    expect(g.player.health).toBe(hpBefore);
    expect(Math.hypot(e.x - t.x, e.z - t.z)).toBeLessThanOrEqual(t.radius);
  });

  it('prevents wild animals from spawning inside boss arenas and steers stray wildlife out', () => {
    const g = newGame();
    const t = g.territories.near(0, 0, 3000).find((x) => !x.sea);
    expect(t).toBeTruthy();
    goTo(g, t.x, t.z);
    g.wildlife.list.length = 0;

    // Attempt 80 wildlife spawns while standing in the center of the boss arena
    for (let i = 0; i < 80; i++) {
      g.wildlife.spawnWait = 0;
      g.wildlife.tick(0.05);
    }
    for (const a of g.wildlife.list) {
      expect(g.gen.arenaAt(Math.floor(a.x), Math.floor(a.z)), `${a.kind} inside arena`).toBe(null);
    }

    // A stray untamed animal inside the arena immediately steers outward away from the center
    const stray = g.wildlife.spawn('fox', t.x + 5, t.z);
    const startDist = Math.hypot(stray.x - t.x, stray.z - t.z);
    for (let i = 0; i < 25; i++) g.wildlife.tick(0.05);
    expect(Math.hypot(stray.x - t.x, stray.z - t.z)).toBeGreaterThan(startDist + 1);
  });

  it('keeps all sea creatures fully submerged beneath WATER_Y and fully visible above the seabed', async () => {
    const THREE = await import('three');
    const { Enemies } = await import('../../src/render/characters/characters.js');
    const g = newGame();
    const seaSpot = g.gen.twelve.get('kraken');
    expect(seaSpot).toBeTruthy();

    const waterX = seaSpot.x + 8, waterZ = seaSpot.z;
    const basinTile = g.gen.tile(Math.floor(waterX), Math.floor(waterZ));
    expect(basinTile.water && basinTile.salt, 'kraken basin is saltwater').toBe(true);
    expect(basinTile.bed, 'kraken basin carved deep enough for giant sea meshes').toBeLessThanOrEqual(-27);

    const seaCreatures = ['snapper', 'anglerking', 'megalodon', 'kraken', 'leviathan'];
    const scene = new THREE.Scene();
    const view = new Enemies(scene, g);

    for (const kind of seaCreatures) {
      const e = g.spawnEnemy(waterX, waterZ, kind);
      const body = hitBodyOf(kind);
      expect(e.y + body.h, `${kind} spawn submerged`).toBeLessThanOrEqual(WATER_Y);
      expect(seaSubmergeY(kind, basinTile.bed, WATER_Y) + body.h, `${kind} hunting submerged`).toBeLessThanOrEqual(WATER_Y);

      view.update(0.05, 1);
      const shown = view.shown.get(e.id);
      const scale = shown.group.scale.y;
      const bottomWorldY = shown.group.position.y;
      const topWorldY = bottomWorldY + view.kinds[kind].topY * scale;
      expect(topWorldY, `${kind} rendered top under water`).toBeLessThanOrEqual(WATER_Y);
      expect(bottomWorldY, `${kind} full mesh above seabed (not buried)`).toBeGreaterThan(basinTile.bed);
      expect(WATER_Y - topWorldY, `${kind} stays near water surface for visibility`).toBeLessThan(1.5);
      g.removeEnemy(e);
    }
  });
});

describe('four distinct skills per boss', () => {
  it('defines exactly 4 distinct named skills for every great creature in the game', () => {
    const greatKinds = Object.entries(ENEMY_KINDS).filter(([, spec]) => isGreat(spec.tier));
    expect(greatKinds.length).toBeGreaterThan(40);
    for (const [kind, spec] of greatKinds) {
      // the true Titan has four more after these (tests/combat/unmade-titan.test.js)
      const kit = bossSkillsOf(kind, spec), core = kit.slice(0, BOSS_SKILL_COUNT);
      expect(kit, kind).toHaveLength(kind === 'unmade' ? 8 : BOSS_SKILL_COUNT);
      expect(core.map((s) => s.slot), kind).toEqual([1, 2, 3, 4]);
      expect(core.map((s) => s.type), kind).toEqual(['impact', 'line', 'nova', 'cataclysm']);
      expect(new Set(kit.map((s) => s.name)).size, kind).toBe(kit.length);
    }
  });

  it('cycles through all 4 skills and exposes the active skill name on greatFoe()', () => {
    const g = newGame(), p = g.player;
    const e = g.spawnEnemy(p.x + 5, p.z, 'dragon');
    e.engaged = 10;
    const spec = ENEMY_KINDS.dragon;

    const cast1 = g.castBossSkill(e, spec, p);
    expect(cast1.slot).toBe(1);
    expect(g.quakes.some((q) => q.by === e && q.look === 'barrage' && q.span === SLAM_WINDUP)).toBe(true);
    expect(g.greatFoe().skill).toBe(cast1.name);
    expect(g.greatFoe().skillSlot).toBe(1);

    g.quakes.length = 0;
    const cast2 = g.castBossSkill(e, spec, p);
    expect(cast2.slot).toBe(2);
    expect(g.quakes.filter((q) => q.by === e && q.look === 'line')).toHaveLength(CHARGE_STEPS);

    g.quakes.length = 0;
    const cast3 = g.castBossSkill(e, spec, p);
    expect(cast3.slot).toBe(3);
    const nova = g.quakes.find((q) => q.by === e && q.look === 'nova');
    expect(nova).toBeTruthy();
    expect(nova.innerR).toBeGreaterThan(0);
    expect(nova.r).toBeGreaterThan(nova.innerR);

    g.quakes.length = 0;
    const cast4 = g.castBossSkill(e, spec, p);
    expect(cast4.slot).toBe(4);
    expect(g.quakes.filter((q) => q.by === e && q.look === 'cataclysm')).toHaveLength(CATACLYSM_COUNT);

    // Wraps back to Skill 1 on the 5th cast
    g.quakes.length = 0;
    const cast5 = g.castBossSkill(e, spec, p);
    expect(cast5.slot).toBe(1);
  });

  it('spares a player standing inside the donut nova safe zone while hitting one in the outer ring', () => {
    const g = newGame(), p = g.player;
    g.rules.enemyDamage = 1;
    const e = g.spawnEnemy(p.x + 1, p.z, 'cyclops');
    e.y = p.y;
    const novaSkill = bossSkillsOf('cyclops', ENEMY_KINDS.cyclops)[2];

    // Inside inner safe zone: safe!
    g.castBossSkill(e, ENEMY_KINDS.cyclops, p, null, novaSkill);
    const hpSafe = p.health;
    for (let t = 0; t < NOVA_WINDUP + 0.15; t += 0.05) g.updateQuakes(0.05);
    expect(p.health).toBe(hpSafe);

    // Move into the outer danger ring (between innerR and outerR): struck!
    g.castBossSkill(e, ENEMY_KINDS.cyclops, p, null, novaSkill);
    const q = g.quakes.find((s) => s.by === e && s.look === 'nova');
    const midR = (q.innerR + q.r) / 2;
    p.x = q.x + midR;
    p.z = q.z;
    p.y = q.y;
    let struck = false;
    g.on((type, d) => { if (type === 'quake' && d.look === 'nova' && d.struck) struck = true; });
    for (let t = 0; t < NOVA_WINDUP + 0.15; t += 0.05) g.updateQuakes(0.05);
    expect(struck).toBe(true);
    expect(p.health).toBeLessThan(hpSafe);
  });
});

describe('creature-tier special drop armor sets', () => {
  it('defines one complete 6-piece armor set per creature tier with escalating stats and 3D models', () => {
    expect(TIER_SETS.map((s) => s.creatureTier)).toEqual(TIERS);
    const models = new ModelSet();
    addArmourModels(models);

    let prevTier = 0, prevDef = 0;
    for (const set of TIER_SETS) {
      const pieces = tierSetPieces(set.creatureTier);
      expect(pieces).toHaveLength(6);
      expect(SETS[set.id].pieces).toEqual(pieces);
      expect(SETS[set.id].creatureTier).toBe(set.creatureTier);
      expect(set.tier).toBeGreaterThan(prevTier);
      expect(set.def).toBeGreaterThan(prevDef);
      prevTier = set.tier;
      prevDef = set.def;

      for (const id of pieces) {
        expect(ITEMS[id].tierSet).toBe(set.creatureTier);
        expect(ITEMS[id].uses).toBeGreaterThan(0);
        expect(models.has(id), `voxel model for ${id}`).toBe(true);
      }
    }
  });

  it('activates 3-piece and 6-piece set bonuses and 3D avatar ornaments when worn', () => {
    const g = newGame();
    const mythPieces = tierSetPieces('mythical');
    for (const id of mythPieces.slice(0, 3)) wear(g, id);
    expect(setProgress(g.armor.slots)[0]).toMatchObject({ id: 'tier_mythical', count: 3, tier: 3, complete: false });
    expect(setBonus(g.armor.slots).stats.spirit).toBe(TIER_SET.mythical.part.value);
    expect(g.canSoar).toBe(false);

    for (const id of mythPieces.slice(3)) wear(g, id);
    expect(setProgress(g.armor.slots)[0]).toMatchObject({ id: 'tier_mythical', count: 6, tier: 6, complete: true });
    expect(g.canSoar).toBe(true); // Sealbound (Mythical) 6-piece passive grants flight

    const avatar = new PlayerModel(DEFAULT_LOOK);
    avatar.setRankArmor(Object.fromEntries(ARMOR_SLOTS.map((slot) => [slot, TIER_SET.mythical])));
    expect(avatar.rankBits.some((b) => b.mesh.visible)).toBe(true);
  });

  it('drops tier armor pieces on killEnemy and prioritizes unowned pieces for finite bosses', () => {
    const g = newGame(), p = g.player;
    const toasts = [];
    g.on((type, d) => { if (type === 'toast') toasts.push(d.text); });

    // Six guardians with different usual drops grant all six Sealbound pieces.
    const collected = new Set();
    for (const kind of ['griffin', 'kitsune', 'leshy', 'troll', 'sphinx', 'minotaur']) {
      // Keep bag space open across all 6 mythical boss kills (each also drops material loot + weapons)
      for (let i = 0; i < g.inv.slots.length; i++) {
        const s = g.inv.slots[i];
        if (s?.id && ITEMS[s.id]?.tierSet !== 'mythical') g.inv.slots[i] = null;
      }
      const e = g.spawnEnemy(p.x + 3, p.z, kind);
      g.killEnemy(e);
      for (const s of g.inv.slots) if (s?.id && ITEMS[s.id]?.tierSet === 'mythical') collected.add(s.id);
    }
    expect(collected.size).toBe(6);
    expect(toasts.some((t) => /Special drop: Sealbound /.test(t))).toBe(true);

    // Defeating the Unmade Titan guarantees 2 distinct Unmade pieces
    const titanDrops = rollTierArmorDrop('absolute', [], () => 0.1);
    expect(titanDrops).toHaveLength(2);
    expect(new Set(titanDrops).size).toBe(2);
    for (const id of titanDrops) expect(ITEMS[id].tierSet).toBe('absolute');

    // Low roll drops Common armor; high roll above dropChance drops nothing
    expect(rollTierArmorDrop('common', [], () => 0.01)).toHaveLength(1);
    expect(rollTierArmorDrop('common', [], () => 0.99)).toEqual([]);
  });

  it('favors the fewest copies in the pack and worn slots over a creature’s usual drop', () => {
    const g = newGame();
    const tier = 'legendary';
    const [helm, shoulders, chest, arms, legs, feet] = tierSetPieces(tier);
    for (const id of [helm, shoulders, chest, arms]) {
      wear(g, id);
      g.inv.add(id);
    }
    wear(g, feet);
    g.journal.items.add(legs);

    const award = (balanceRoll) => {
      const rolls = [0.01, balanceRoll];
      return g.awardTierArmorDrop(tier, { kind: 'cockatrice' }, () => rolls.shift());
    };
    expect(award(0.8)).toEqual([helm]);
    expect(award(0.79)).toEqual([legs]);
    wear(g, legs);
    g.inv.add(legs);
    expect(award(0.79)).toEqual([feet]);
  });

  it('shows discovered creature-tier drop sets in the Craft -> Armor menu for 1-click auto-equip while remaining non-craftable', async () => {
    const { RECIPES } = await import('../../src/game/equipment/crafting.js');
    const { categoryOf } = await import('../../src/ui/menus/panels.js');
    const { armorSetGroups, equipSetView } = await import('../../src/ui/equipment/gear-view.js');
    const g = newGame();

    // Strictly non-craftable: zero creature-tier pieces exist in RECIPES
    const recipeOuts = new Set(RECIPES.map((r) => r.out));
    for (const set of TIER_SETS) {
      for (const id of tierSetPieces(set.creatureTier)) {
        expect(recipeOuts.has(id), `${id} should not be craftable`).toBe(false);
      }
    }

    const known = RECIPES.filter((r) => categoryOf(r) === 'armor' && g.knowsRecipe(r));
    // Before obtaining any piece, drop sets stay hidden
    const before = armorSetGroups(known, new Map(), { ownedIds: new Set() });
    expect(before.sets.some((s) => s.creatureTier)).toBe(false);

    // Loot 3 Legendary Sovereign pieces into inventory
    const legPieces = tierSetPieces('legendary').slice(0, 3);
    for (const id of legPieces) g.give(id, 1);

    const ownedIds = new Set([...g.journal.items, ...g.inv.slots.filter(Boolean).map((s) => s.id)]);
    const after = armorSetGroups(known, new Map(), { ownedIds });
    const sovereign = after.sets.find((s) => s.id === 'tier_legendary');
    expect(sovereign).toMatchObject({
      id: 'tier_legendary',
      name: 'Sovereign',
      creatureTier: 'legendary',
      craftable: false,
      pieces: [],
      ownedCount: 3,
      total: 6,
    });
    expect(sovereign.pieceIds).toHaveLength(6);

    // Hidden when filtering "Only what I can make" (onlyReady: true)
    const onlyReady = armorSetGroups(known, new Map(), { onlyReady: true, ownedIds });
    expect(onlyReady.sets.some((s) => s.id === 'tier_legendary')).toBe(false);

    // 1-click Equip button is active and equips all 3 pieces straight from inventory
    const btnBefore = equipSetView({ id: sovereign.id, name: sovereign.name, pieces: sovereign.pieceIds, creatureTier: sovereign.creatureTier }, g.inv.slots, g.armor.slots);
    expect(btnBefore).toMatchObject({ can: true, label: 'Equip', count: 3 });

    g.equipSet(sovereign.id);
    for (const id of legPieces) {
      const slotIdx = ARMOR_SLOTS.indexOf(ITEMS[id].armor);
      expect(g.armor.slots[slotIdx]?.id).toBe(id);
    }
    const btnAfter = equipSetView({ id: sovereign.id, name: sovereign.name, pieces: sovereign.pieceIds, creatureTier: sovereign.creatureTier }, g.inv.slots, g.armor.slots);
    expect(btnAfter).toMatchObject({ can: false, label: 'Equipped', count: 0 });
  });
});
