import { describe, it, expect, vi } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { ITEMS } from '../../src/game/equipment/items.js';
import { RECIPES } from '../../src/game/equipment/crafting.js';
import { OUTFIT_LIST } from '../../src/game/equipment/outfits.js';
import { ENHANCEMENTS, fits, enhancementEffects } from '../../src/game/equipment/enhance.js';
import { QUESTLINES } from '../../src/game/story/questlines.js';
import { QUEST_UNLOCK_RULES, isQuestUnlocked } from '../../src/game/progression/unlocks.js';
import { buildModels, buildItemModels } from '../../src/render/engine/models.js';
import { PlayerModel } from '../../src/render/characters/characters.js';
import { tipFor } from '../../src/ui/hud/hud.js';
import { outfitEffectLine } from '../../src/ui/menus/sheet.js';

const NEW_MATERIALS = [
  'silk_thread',
  'sunweave_cloth',
  'tide_pearl',
  'ember_heart',
  'frost_heart',
  'gale_feather',
  'rune_vellum',
  'astral_thread',
];

/**
 * Helper constructing a deterministic flat-tile Game world for isolated gameplay effect tests.
 *
 * @param {Function} [spec] - Per-tile override function `(x, z) => Partial<Tile>`.
 * @returns {Game} Configured headless `Game` instance.
 */
function testWorld(spec = () => ({})) {
  const g = new Game({ seed: 42 });
  const cache = new Map();
  g.gen.tile = (x, z) => {
    const k = `${x},${z}`;
    if (!cache.has(k)) {
      cache.set(k, {
        h: 0,
        bed: null,
        water: false,
        salt: false,
        boiling: false,
        lava: false,
        ice: false,
        frost: 0,
        heat: 0,
        biome: 'meadow',
        shore: false,
        ...spec(x, z),
      });
    }
    return cache.get(k);
  };
  g.gen.object = () => null;
  g.gen.settlementAt = () => null;
  g.gen.settlementsNear = () => [];
  g.gen.floorAt = () => null;
  g.gen.roofAt = () => null;
  g.gen.upperAt = () => null;
  g.spawnTimer = g.golemTimer = Infinity;
  Object.assign(g.player, { x: 0.5, z: 0.5, y: 0, vy: 0 });
  return g;
}

describe('clothing materials, recipes, and questlines', () => {
  it('registers all 8 specialty clothing/enchantment materials with voxel models and artisan recipes', () => {
    const models = buildModels();
    const itemModels = buildItemModels(models);
    for (const id of NEW_MATERIALS) {
      expect(ITEMS[id], `ITEMS.${id}`).toBeTruthy();
      expect(itemModels.has(id), `itemModels.${id}`).toBe(true);
    }
    expect(RECIPES.some((r) => r.out === 'sunweave_cloth' && r.station === 'workbench')).toBe(true);
    expect(RECIPES.some((r) => r.out === 'rune_vellum' && r.station === 'workbench')).toBe(true);
    expect(QUESTLINES.some((ql) => ql.id === 'artisan' && ql.steps.length === 6)).toBe(true);
  });

  it('gates uncommon+ outfits behind story/quest/guild/dungeon clears unless unlocked or dev mode', () => {
    const g = new Game({ seed: 7 });
    // Normal outfits require no quest unlock
    for (const o of OUTFIT_LIST.filter((entry) => entry.rarity === 'normal')) {
      const r = RECIPES.find((rec) => rec.out === o.id);
      expect(g.knowsRecipe(r), o.id).toBe(true);
    }
    // Uncommon+ outfits start locked until their unlock rule passes
    const emberRecipe = RECIPES.find((r) => r.out === 'emberweave_robe');
    const frostRecipe = RECIPES.find((r) => r.out === 'frostwarden_mantle');
    expect(g.knowsRecipe(emberRecipe)).toBe(false);
    expect(g.knowsRecipe(frostRecipe)).toBe(false);

    // Restoring a Keeper unlocks keeper_hearth -> Emberweave Robe
    g.encounters.restored.add('hearth');
    expect(g.knowsRecipe(emberRecipe)).toBe(true);
    expect(g.knowsRecipe(frostRecipe)).toBe(false);

    // Discovering snow/winter unlocks frost_trial -> Frostwarden Mantle
    g.journal.places.add('snow');
    expect(g.knowsRecipe(frostRecipe)).toBe(true);
    // Clearing a dungeon unlocks dungeon_delver -> Stormglass Regalia
    const stormRecipe = RECIPES.find((r) => r.out === 'stormglass_regalia');
    expect(g.knowsRecipe(stormRecipe)).toBe(false);
    g.dungeons.clears = { d1: 1 };
    expect(g.knowsRecipe(stormRecipe)).toBe(true);

    // Every rule in QUEST_UNLOCK_RULES validates cleanly
    const devGame = new Game({ seed: 7 }, null, { dev: true });
    expect(devGame.knowsRecipe(RECIPES.find((r) => r.out === 'skyfire_sovereign'))).toBe(true);
    for (const [key, rule] of Object.entries(QUEST_UNLOCK_RULES)) {
      expect(typeof rule.unlocked(g), key).toBe('boolean');
      expect(rule.label.length, key).toBeGreaterThan(3);
      expect(typeof isQuestUnlocked(key, g)).toBe('boolean');
    }
  });
});

describe('clothing & enchantment gameplay effects', () => {
  it('gates Water Walking to Unique+ clothing, restricts Uncommon/Rare/Epic by stamina, and leaves Legendary/Mythic unrestricted', () => {
    const g = testWorld((x) => (x >= 1 ? { water: true, h: 0, bed: -4, biome: 'ocean' } : { h: 0 }));
    Object.assign(g.player, { x: 1.5, z: 0.5, y: 0 });
    expect(g.swimming).toBe(true);
    expect(g.inWater).toBe(true);
    expect(g.waterWalking).toBe(false);

    // Normal clothing cannot water-walk
    g.outfit = { id: 'reedwalker_set', n: 1 };
    expect(g.waterWalking).toBe(false);

    // Uncommon clothing walks on water while stamina holds, then pauses when winded/exhausted
    g.outfit = { id: 'tidecaller_garb', n: 1 };
    expect(g.waterWalking).toBe(true);
    expect(g.inWater).toBe(false);
    expect(g.swimming).toBe(false);
    expect(g.standY(1.5, 0.5, 0)).toBe(0);
    expect(g.clothingUnrestricted).toBe(false);

    const startStam = g.player.stamina;
    g.tick(0.5, false);
    expect(g.player.stamina).toBeLessThan(startStam);

    g.player.winded = true;
    expect(g.waterWalking).toBe(false);
    g.player.winded = false;

    // Legendary clothing has ZERO stamina drain & never pauses when winded
    g.outfit = { id: 'nightbloom_ensemble', n: 1 };
    expect(g.clothingUnrestricted).toBe(true);
    g.player.winded = true;
    expect(g.waterWalking).toBe(true);
    const legStam = g.player.stamina;
    g.tick(0.5, false);
    expect(g.player.stamina).toBeGreaterThanOrEqual(legStam);
    g.player.winded = false;

    // Holding dive while on deep water bypasses surface walk so player can swim underwater
    g.physics(0.05, false, true);
    expect(g.underWaterWalkBypass).toBe(true);
    expect(g.swimming).toBe(true);
  });

  it('requires boilingWalk or fireWalk to safely cross boiling volcanic seas', () => {
    const g = testWorld(() => ({ water: true, boiling: true, h: 0, bed: -4, heat: 0.8, biome: 'volcano' }));
    Object.assign(g.player, { x: 0.5, z: 0.5, y: 0 });
    g.outfit = { id: 'tidecaller_garb', n: 1 };
    expect(g.waterWalking).toBe(false);
    g.tick(0.6, false);
    expect(g.scalding).toBe(true);

    g.outfit = { id: 'deepcurrent_suit', n: 1 };
    expect(g.waterWalking).toBe(true);
    g.tick(0.6, false);
    expect(g.scalding).toBe(false);
  });

  it('protects against molten lava damage with fireResist and restricted vs unrestricted fireWalk outfits/runes', () => {
    const g = testWorld(() => ({ lava: true, h: 0, heat: 0, biome: 'volcano' }));
    const startHp = g.player.health;
    g.burnTimer = 0;
    g.tick(0.1, false);
    const bareHeartsLost = (startHp - g.player.health) / g.heart;
    expect(bareHeartsLost).toBeCloseTo(2, 1);

    // Hearthworker Apron halves lava burn damage
    g.outfit = { id: 'hearthworker_apron', n: 1 };
    g.player.health = g.maxHealth;
    const apronStart = g.player.health;
    g.burnTimer = 0;
    g.tick(0.1, false);
    const halfHeartsLost = (apronStart - g.player.health) / g.heart;
    expect(halfHeartsLost).toBeCloseTo(1, 1);

    // Emberweave Robe (Uncommon) grants restricted fire walking & drains stamina; Legendary Sunkeeper is unrestricted
    g.outfit = { id: 'emberweave_robe', n: 1 };
    g.player.health = g.maxHealth;
    const robeStart = g.player.health;
    g.burnTimer = 0;
    g.tick(0.2, false);
    expect(g.player.health).toBe(robeStart);
    expect(g.fireWalking).toBe(true);

    g.outfit = { id: 'mossbound_tunic', n: 1, e: 'emberstride' };
    g.player.health = g.maxHealth;
    const runeStart = g.player.health;
    g.burnTimer = 0;
    g.tick(0.1, false);
    expect(g.player.health).toBe(runeStart);
    expect(g.fireWalking).toBe(true);

    // Legendary & Mythic never drain stamina or fail on winded
    g.outfit = { id: 'sunkeeper_vestments', n: 1 };
    g.player.winded = true;
    expect(g.fireWalking).toBe(true);
  });

  it('applies frost/heat shields, chillAura, soar, minePower, armorBonus, and soulfire combat scaling', () => {
    const g = testWorld(() => ({ frost: 0.9, heat: 0 }));
    expect(g.exposure().short).toBeGreaterThan(0);
    g.outfit = { id: 'worldheart_raiment', n: 1 };
    expect(g.exposure().have).toBeGreaterThanOrEqual(3);
    expect(g.exposure().short).toBe(0);

    // Skyfire Sovereign enables Soaring flight & speed & damage bonuses
    g.outfit = { id: 'skyfire_sovereign', n: 1 };
    expect(g.canSoar).toBe(true);
    expect(g.gearSpeed).toBeGreaterThan(1.1);
    expect(g.damageBonus()).toBeGreaterThanOrEqual(0.2);

    // Ironroot Artisan grants +2 armor defense
    const baseDef = new Game({ seed: 1 }).defense;
    g.outfit = { id: 'ironroot_artisan', n: 1 };
    expect(g.defense).toBe(baseDef + 2);
    expect(g.effectValue('minePower')).toBe(1);

    // Chill aura slows melee attacker
    const foe = { kind: 'gloomling', hp: 50, maxHp: 50, x: 1, y: 0, z: 0.5, vx: 0, vz: 0 };
    g.enemies.push(foe);
    g.outfit = { id: 'frostwarden_mantle', n: 1 };
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    g.hurt(1, foe);
    vi.restoreAllMocks();
    expect(foe.slow).toBeGreaterThan(0);

    // Sovereign edge (soulfire) boosts sword damage + heals half heart on hit
    const swordGame = testWorld();
    swordGame.inv.slots[0] = { id: 'iron_sword', n: 1 };
    const baseAtk = swordGame.attackPower;
    swordGame.inv.slots[0] = { id: 'iron_sword', n: 1, e: 'soulfire' };
    expect(swordGame.attackPower).toBeGreaterThan(baseAtk);
  });

  it('supports wearable enchantments on Unique+ clothing and armor while rejecting Normal outfits for elemental runes', () => {
    expect(fits('waterstrider', ITEMS.foragers_wrap)).toBe(false);
    expect(fits('emberstride', ITEMS.reedwalker_set)).toBe(false);
    expect(fits('waterstrider', ITEMS.mossbound_tunic)).toBe(true);
    expect(fits('waterstrider', ITEMS.iron_chestplate)).toBe(true);
    expect(fits('waterstrider', ITEMS.iron_sword)).toBe(false);
    expect(fits('waterstrider', ITEMS.leather_pack)).toBe(false);
    expect(fits('soulfire', ITEMS.iron_sword)).toBe(true);
    expect(fits('soulfire', ITEMS.mossbound_tunic)).toBe(false);
    expect(enhancementEffects({ id: 'mossbound_tunic', n: 1, e: 'waterstrider' })).toMatchObject({ waterWalk: true });

    const g = testWorld();
    g.inv.slots[0] = { id: 'mossbound_tunic', n: 1 };
    g.selected = 0;
    for (const [k, n] of Object.entries(ENHANCEMENTS.waterstrider.cost)) g.inv.add(k, n);
    // Blocked before unlocking harbour_tide
    expect(g.enhance('waterstrider')).toBe(false);
    // Unlocks once Path of the Loom reaches stage 2 (or a harbourmaster cargo run is active)
    g.questlines.stage.artisan = 2;
    expect(g.knowsEnhancement('waterstrider')).toBe(true);
    expect(g.enhance('waterstrider')).toBe(true);
    expect(g.inv.slots[0].e).toBe('waterstrider');

    // Equipping enchanted Unique+ outfit enables Water Walking & persists across save serialization
    g.wearOutfit(0);
    expect(g.hasEffect('waterWalk')).toBe(true);
    const saved = g.serialize();
    const loaded = new Game(saved);
    expect(loaded.outfit).toEqual({ id: 'mossbound_tunic', n: 1, e: 'waterstrider' });
    expect(loaded.hasEffect('waterWalk')).toBe(true);

    // Tooltip and Character Sheet summary display both outfit effects and wearable runes
    const tip = tipFor(loaded.outfit);
    expect(tip.enh?.name).toBe('Tidewalker rune');
    expect(tip.traits?.some((t) => t.label === 'Effect')).toBe(true);
    expect(outfitEffectLine(loaded.outfit)).toContain('Rune: Tidewalker rune');
  });
});

describe('3D character clothing and effect visuals', () => {
  it('toggles visible 3D water, fire, frost, light, and enchantment visuals without altering body child counts', () => {
    const model = new PlayerModel();
    const baseCount = model.frame.children.length + model.legL.children.length + model.armL.children.length;
    expect(model.waterFxGroup.visible).toBe(false);
    expect(model.fireFxGroup.visible).toBe(false);
    expect(model.frostFxGroup.visible).toBe(false);
    expect(model.lightFxGroup.visible).toBe(false);
    expect(model.enchantFxGroup.visible).toBe(false);

    model.applyLook({ outfit: 'skyfire_sovereign' });
    model.setClothingEffects({ waterWalk: true, fireWalk: true, chillAura: true, light: true });
    model.setEnchantGlow(ENHANCEMENTS.waterstrider.color);
    model.update(0.05, true, 4.2, false, 1.0, false);

    expect(model.waterFxGroup.visible).toBe(true);
    expect(model.fireFxGroup.visible).toBe(true);
    expect(model.frostFxGroup.visible).toBe(true);
    expect(model.lightFxGroup.visible).toBe(true);
    expect(model.enchantFxGroup.visible).toBe(true);
    model.joinJoints(); // walking bends the knees, which adds hinges until the joints rejoin
    expect(model.frame.children.length + model.legL.children.length + model.armL.children.length).toBe(baseCount);

    model.setClothingEffects({});
    model.setEnchantGlow(null);
    expect(model.waterFxGroup.visible).toBe(false);
    expect(model.enchantFxGroup.visible).toBe(false);
  });
});
