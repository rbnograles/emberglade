/**
 * @fileoverview Unit and integration tests for the Title Effect System.
 *
 * ## How
 * - Tests the `Titles` manager class: unlock, equip, unequip, stacking stat calculations,
 *   and visual priority resolution via `strongest()`.
 * - Tests integration with `Game`: verifying that equipped titles contribute directly
 *   to `effectiveStats` and player vital maximums (`maxHealth`, `maxStamina`, `maxMana`),
 *   and survive save/load roundtrips via `game.serialize()`.
 *
 * ## Why
 * Validates the core requirements requested by the user:
 * 1. Multiple titles can be equipped simultaneously.
 * 2. All equipped title stat bonuses stack additively.
 * 3. Only the single strongest title is selected as the active HUD representation (`strongest()`).
 *
 * ## Benefits
 * - Prevents regressions in stat calculations and save/load state.
 * - Guarantees deterministic title priority sorting across different rarity and power combinations.
 *
 * @module tests/titles.test
 */

import { describe, it, expect } from 'vitest';
import { Game, ENEMY_KINDS } from '../../src/game/simulation/game.js';
import { TITLES, TITLE_RARITY, Titles, checkTitleUnlocks, MAX_EQUIPPED_TITLES } from '../../src/game/progression/titles.js';
import { PlayerModel } from '../../src/render/characters/characters.js';

describe('Title Effect System', () => {
  it('defines valid catalogue with correct power, rarities, and stats', () => {
    for (const [id, def] of Object.entries(TITLES)) {
      expect(def.name).toBeTruthy();
      expect(def.text).toBeTruthy();
      expect(TITLE_RARITY[def.rarity]).toBeDefined();
      expect(typeof def.power).toBe('number');
      expect(def.power).toBeGreaterThan(0);
      expect(typeof def.stats).toBe('object');
      for (const [stat, val] of Object.entries(def.stats)) {
        expect(['vitality', 'endurance', 'hardiness', 'strength', 'agility', 'fortitude', 'spirit', 'precision']).toContain(stat);
        expect(val).toBeGreaterThan(0);
      }
    }
  });

  it('correctly manages unlock, equip, and unequip workflows', () => {
    const fakeGame = { toast: () => {}, emit: () => {} };
    const tm = new Titles(fakeGame, null);

    expect(tm.unlocked.size).toBe(0);
    expect(tm.equipped.size).toBe(0);
    expect(tm.strongest()).toBe(null);

    // Unlock Greenhorn (power 10)
    tm.unlock('guild_f');
    expect(tm.has('guild_f')).toBe(true);
    expect(tm.isEquipped('guild_f')).toBe(false);

    // Equip Greenhorn
    tm.equip('guild_f');
    expect(tm.isEquipped('guild_f')).toBe(true);
    expect(tm.strongest().name).toBe('Greenhorn');

    // Unlock Dawnbreaker (power 70) and equip it -> becomes the strongest
    tm.unlock('guild_b');
    expect(tm.has('guild_b')).toBe(true);
    tm.equip('guild_b');
    expect(tm.isEquipped('guild_b')).toBe(true);
    expect(tm.strongest().name).toBe('Dawnbreaker');

    // Unequip Dawnbreaker -> Greenhorn becomes strongest again
    tm.unequip('guild_b');
    expect(tm.isEquipped('guild_b')).toBe(false);
    expect(tm.strongest().name).toBe('Greenhorn');

    // Re-equip Dawnbreaker
    tm.equip('guild_b');
    expect(tm.strongest().name).toBe('Dawnbreaker');
  });

  it('stacks all equipped titles stat bonuses additively', () => {
    const fakeGame = { toast: () => {}, emit: () => {} };
    const tm = new Titles(fakeGame, null);

    // guild_f (common, 1x): { vitality: 1 }
    tm.unlock('guild_f');
    tm.equip('guild_f');
    // guild_b (rare, 1.5x): { strength: 2 -> 3, endurance: 1 -> 2 }
    tm.unlock('guild_b');
    tm.equip('guild_b');
    // guild_s (epic, 2.5x): { strength: 3 -> 8, spirit: 2 -> 5 }
    tm.unlock('guild_s');
    tm.equip('guild_s');

    const stats = tm.titleStats();
    expect(stats.vitality).toBe(TITLES.guild_f.stats.vitality);
    expect(stats.endurance).toBe(TITLES.guild_b.stats.endurance);
    expect(stats.strength).toBe(TITLES.guild_b.stats.strength + TITLES.guild_s.stats.strength);
    expect(stats.spirit).toBe(TITLES.guild_s.stats.spirit);
    expect(stats.agility).toBe(0);
  });

  it('identifies the strongest title as the sole HUD display title', () => {
    const fakeGame = { toast: () => {}, emit: () => {} };
    const tm = new Titles(fakeGame, null);

    tm.unlock('guild_f'); tm.equip('guild_f'); // power: 10
    tm.unlock('guild_d'); tm.equip('guild_d'); // power: 35
    tm.unlock('guild_s'); tm.equip('guild_s'); // power: 120
    tm.unlock('guild_ex'); tm.equip('guild_ex'); // power: 300

    // Only the strongest (guild_ex: Sovereign) is returned
    expect(tm.strongest().id).toBe('guild_ex');
    expect(tm.strongest().name).toBe('Sovereign');

    // If Sovereign is unequipped, Stormwarden (power 120) takes the display spot
    tm.unequip('guild_ex');
    expect(tm.strongest().id).toBe('guild_s');
    expect(tm.strongest().name).toBe('Stormwarden');
  });

  it('integrates with Game effectiveStats and serialization', () => {
    const game = new Game({ seed: 42 });

    // Initial title stats should be from any initial unlocked titles
    const baseVitality = game.progress.stats.vitality;
    const initialEffective = game.effectiveStats.vitality;

    // Unlock and equip Sovereign (mythical, 8x scaled)
    game.titles.unlock('guild_ex');
    game.titles.equip('guild_ex');

    expect(game.effectiveStats.vitality).toBe(initialEffective + TITLES.guild_ex.stats.vitality);
    expect(game.effectiveStats.strength).toBe(game.progress.stats.strength + game.gearStats.strength + TITLES.guild_ex.stats.strength);

    // Test save serialization
    const save = game.serialize();
    expect(save.titles).toBeDefined();
    expect(save.titles.unlocked).toContain('guild_ex');
    expect(save.titles.equipped).toContain('guild_ex');

    // Test restoring from save
    const loadedGame = new Game(save);
    expect(loadedGame.titles.has('guild_ex')).toBe(true);
    expect(loadedGame.titles.isEquipped('guild_ex')).toBe(true);
    expect(loadedGame.titles.strongest().name).toBe('Sovereign');
    expect(loadedGame.effectiveStats.vitality).toBe(game.effectiveStats.vitality);
  });

  it('contains at least 500 unique titles and evaluates creature, mass-kill, and quest unlocks', () => {
    expect(Object.keys(TITLES).length).toBeGreaterThanOrEqual(500);

    const game = new Game({ seed: 77 });
    expect(game.titles.catalogueList().length).toBe(Object.keys(TITLES).length);

    // Simulate slaying 10 dragons and 90 gloomlings (100 total kills)
    game.journal.slain.dragon = 10;
    game.journal.slain.gloomling = 90;
    // Simulate completing 25 guild quests
    game.guild.done = 25;

    checkTitleUnlocks(game);

    // Creature-specific titles
    expect(game.titles.has('slay_dragon_1')).toBe(true);
    expect(game.titles.has('slay_dragon_10')).toBe(true);
    expect(game.titles.has('dragon_lord')).toBe(true);
    expect(game.titles.has('slay_gloomling_50')).toBe(true);

    // Mass-kill titles
    expect(game.titles.has('totalkills_10')).toBe(true);
    expect(game.titles.has('totalkills_100')).toBe(true);
    expect(game.titles.has('totalkills_200')).toBe(false);

    // Quest completion titles
    expect(game.titles.has('quests_1')).toBe(true);
    expect(game.titles.has('quests_25')).toBe(true);
    expect(game.titles.has('quests_30')).toBe(false);
  });

  /**
   * Tests enforcement of the 35-title equip capacity limit, as well as bulk
   * operations: `equipAll` (prioritizing strongest titles) and `unequipAll`.
   *
   * ## How
   * - Unlocks 120 titles on a Titles instance.
   * - Attempts to individually equip past 35 to verify rejection.
   * - Uses `equipAll` to verify it caps at exactly 35 and prioritizes the highest power titles.
   * - Uses `unequipAll` to verify full clearance.
   *
   * ## Why
   * - Verifies that player loadouts cannot exceed 35 equipped titles, and that the
   *   "Equip All" quality-of-life feature correctly optimizes selection.
   *
   * ## Benefits
   * - Ensures robust stat boundary protection and regression-free bulk equipment.
   */
  it('enforces 35 title equip limit and supports equipAll and unequipAll', () => {
    expect(MAX_EQUIPPED_TITLES).toBe(35);
    let lastToast = null;
    const fakeGame = {
      toast: (msg) => { lastToast = msg; },
      emit: () => {},
    };
    const tm = new Titles(fakeGame, null);

    // Unlock 120 titles from the catalogue
    const catalogueKeys = Object.keys(TITLES).slice(0, 120);
    for (const key of catalogueKeys) {
      tm.unlock(key);
    }
    expect(tm.unlocked.size).toBe(120);

    // Manually equip as many titles as the limit lets
    for (let i = 0; i < MAX_EQUIPPED_TITLES; i++) {
      const ok = tm.equip(catalogueKeys[i]);
      expect(ok).toBe(true);
    }
    expect(tm.equipped.size).toBe(MAX_EQUIPPED_TITLES);

    // Attempting to equip one more title fails due to limit
    const okOver = tm.equip(catalogueKeys[MAX_EQUIPPED_TITLES]);
    expect(okOver).toBe(false);
    expect(tm.equipped.size).toBe(MAX_EQUIPPED_TITLES);
    expect(lastToast).toContain('Equip limit reached');

    // Unequip all
    const unequippedCount = tm.unequipAll();
    expect(unequippedCount).toBe(MAX_EQUIPPED_TITLES);
    expect(tm.equipped.size).toBe(0);
    expect(tm.titleStats().vitality).toBe(0);

    // Now test equipAll()
    const newlyEquipped = tm.equipAll(MAX_EQUIPPED_TITLES);
    expect(newlyEquipped).toBe(MAX_EQUIPPED_TITLES);
    expect(tm.equipped.size).toBe(MAX_EQUIPPED_TITLES);

    // All equipped titles must be within the strongest of the 120 unlocked titles by power
    const sortedUnlocked = [...tm.unlocked]
      .map((id) => ({ id, ...TITLES[id] }))
      .sort((a, b) => b.power - a.power);
    const floor = sortedUnlocked[MAX_EQUIPPED_TITLES - 1].power;

    for (const id of tm.equipped) {
      expect(TITLES[id].power).toBeGreaterThanOrEqual(floor);
    }

    // Save serialization & deserialization respects the limit
    const json = tm.toJSON();
    expect(json.equipped.length).toBe(MAX_EQUIPPED_TITLES);
    const reloaded = new Titles(fakeGame, { unlocked: json.unlocked, equipped: [...json.equipped, catalogueKeys[105]] });
    expect(reloaded.equipped.size).toBe(MAX_EQUIPPED_TITLES);

    // A save from before the limit came down: the strongest stay, in the order the player gave them
    const old = [...catalogueKeys].slice(0, 100);
    const trimmed = new Titles(fakeGame, { unlocked: catalogueKeys, equipped: old });
    expect(trimmed.equipped.size).toBe(MAX_EQUIPPED_TITLES);
    const keptFloor = Math.min(...[...trimmed.equipped].map((id) => TITLES[id].power));
    for (const id of old) if (!trimmed.equipped.has(id)) expect(TITLES[id].power).toBeLessThanOrEqual(keptFloor);
    expect([...trimmed.equipped]).toEqual(old.filter((id) => trimmed.equipped.has(id)));
  });

  /**
   * Tests custom selection of displayed titles (overhead & HUD) and PlayerModel banner updates.
   *
   * ## How
   * - Unlocks multiple titles with distinct power tiers (e.g. guild_f, guild_b, guild_ex).
   * - Verifies that default display defaults to strongest (`guild_ex`).
   * - Calls `selectDisplayTitle('guild_f')` to manually showcase Greenhorn over the character's head.
   * - Verifies that `displayTitle()` reports `isCustom: true` and the selected id.
   * - Tests unequip and clear operations to verify graceful fallback to strongest.
   * - Tests `PlayerModel.setTitle()` to ensure overhead title sprite updates safely.
   *
   * ## Why
   * - Guarantees players can customize their visible character title independently of stat stacking.
   *
   * ## Benefits
   * - Full confidence in overhead sprite management, persistence, and state transitions.
   */
  it('allows selecting a custom title to display overhead and updates PlayerModel', () => {
    let lastEmitted = null;
    const fakeGame = {
      toast: () => {},
      emit: (evt, data) => { lastEmitted = { evt, data }; },
    };
    const tm = new Titles(fakeGame, null);

    tm.unlock('guild_f'); // power 10
    tm.unlock('guild_b'); // power 70
    tm.unlock('guild_ex'); // power 300
    tm.equip('guild_f');
    tm.equip('guild_b');
    tm.equip('guild_ex');

    // Default display is the strongest (guild_ex: Sovereign)
    expect(tm.displayTitle().id).toBe('guild_ex');
    expect(tm.displayTitle().isCustom).toBe(false);

    // Player chooses to show 'guild_f' (Greenhorn) over their head
    const selectedOk = tm.selectDisplayTitle('guild_f');
    expect(selectedOk).toBe(true);
    expect(tm.selectedTitleId).toBe('guild_f');
    expect(tm.displayTitle().id).toBe('guild_f');
    expect(tm.displayTitle().isCustom).toBe(true);
    expect(lastEmitted.evt).toBe('title');

    // Cannot select an unequipped title
    expect(tm.selectDisplayTitle('totalkills_100')).toBe(false);

    // Save serialization persists custom selected title
    const saveState = tm.toJSON();
    expect(saveState.selected).toBe('guild_f');
    const restoredTm = new Titles(fakeGame, saveState);
    expect(restoredTm.selectedTitleId).toBe('guild_f');
    expect(restoredTm.displayTitle().id).toBe('guild_f');

    // Revert to auto strongest
    tm.selectDisplayTitle(null);
    expect(tm.selectedTitleId).toBe(null);
    expect(tm.displayTitle().id).toBe('guild_ex');
    expect(tm.displayTitle().isCustom).toBe(false);

    // If player selects 'guild_b' and then unequips it, fallback to strongest
    tm.selectDisplayTitle('guild_b');
    expect(tm.displayTitle().id).toBe('guild_b');
    tm.unequip('guild_b');
    expect(tm.selectedTitleId).toBe(null);
    expect(tm.displayTitle().id).toBe('guild_ex');

    // Verify PlayerModel.setTitle integration
    const model = new PlayerModel(null, null);
    expect(() => model.setTitle(tm.displayTitle())).not.toThrow();
    expect(model.titleKey).toBe(`${tm.displayTitle().name}:${tm.displayTitle().rarity}`);

    // Clearing title hides or clears the key
    model.setTitle(null);
    expect(model.titleKey).toBe(null);
  });

  it('defines a dedicated Legendary-rarity title for every Legendary-tier creature', () => {
    const legendaryKinds = Object.entries(ENEMY_KINDS)
      .filter(([, spec]) => spec.tier === 'legendary')
      .map(([kind]) => kind);

    expect(legendaryKinds.length).toBe(40); // with the five country dragons

    const seenNames = new Set();
    for (const kind of legendaryKinds) {
      const def = TITLES[`legendary_${kind}`];
      expect(def, `Missing legendary_${kind}`).toBeDefined();
      expect(def.rarity).toBe('legendary');
      expect(def.power).toBe(180);
      expect(def.source).toBe('hunt');
      expect(Object.keys(def.stats).length).toBeGreaterThan(0);
      expect(seenNames.has(def.name)).toBe(false);
      seenNames.add(def.name);
      // Existing Common-rarity slay_<kind>_1 title remains intact
      expect(TITLES[`slay_${kind}_1`]).toBeDefined();
    }
  });

  it('retroactively unlocks Legendary creature titles from journal.slain and territories.slain on load', () => {
    // 1. Save with journal.slain already containing legendary creatures (pre-update save)
    const g = new Game({
      seed: 12345,
      journal: {
        seen: ['manticore', 'hydra'],
        slain: { manticore: 1, hydra: 2 },
        items: [],
        places: [],
      },
    });

    expect(g.titles.has('legendary_manticore')).toBe(true);
    expect(g.titles.has('slay_manticore_1')).toBe(true);
    expect(g.titles.has('legendary_hydra')).toBe(true);
    expect(g.titles.has('slay_hydra_1')).toBe(true);
    expect(g.titles.has('legendary_leviathan')).toBe(false);

    // 2. Fallback via territories.slain when journal.slain does not have the entry
    const fakeGame = {
      toast: () => {},
      emit: () => {},
      journal: { slain: {}, places: new Set(), items: new Set(), seen: new Set() },
      territories: {
        slain: { '0,0': 10 },
        byKey: (k) => (k === '0,0' ? { kind: 'sunscarab' } : null),
      },
    };
    fakeGame.titles = new Titles(fakeGame, null);
    checkTitleUnlocks(fakeGame);

    expect(fakeGame.titles.has('legendary_sunscarab')).toBe(true);
    expect(fakeGame.titles.has('slay_sunscarab_1')).toBe(true);
  });
});

describe('the player\'s own order of equipped titles', () => {
  it('keeps the order titles were equipped in, lets them be moved, and saves it', () => {
    const game = new Game({ seed: 5 });
    const tm = game.titles, ids = Object.keys(TITLES).slice(0, 6);
    for (const id of ids) tm.unlock(id);
    for (const id of [ids[4], ids[1], ids[3]]) tm.equip(id);
    const equippedFirst = () => tm.catalogueList().filter((t) => t.equipped).map((t) => t.id);
    expect(equippedFirst()).toEqual([ids[4], ids[1], ids[3]]);
    // moved, and held at the ends
    expect(tm.move(ids[3], -2)).toBe(true);
    expect(equippedFirst()).toEqual([ids[3], ids[4], ids[1]]);
    expect(tm.move(ids[3], -1)).toBe(false);
    expect(tm.move(ids[1], 5)).toBe(false);
    expect(tm.move(ids[0], 1)).toBe(false); // not equipped
    tm.selectDisplayTitle(ids[4]);
    // through a save, as the page reload does it
    const again = new Game(JSON.parse(JSON.stringify(game.serialize())));
    expect([...again.titles.equipped]).toEqual([ids[3], ids[4], ids[1]]);
    expect(again.titles.catalogueList().filter((t) => t.equipped).map((t) => t.id)).toEqual([ids[3], ids[4], ids[1]]);
    expect(again.titles.selectedTitleId).toBe(ids[4]);
  });

  it('tells the game at once, so the world is saved straight away', () => {
    const game = new Game({ seed: 6 });
    const ids = Object.keys(TITLES).slice(0, 3), heard = [];
    for (const id of ids) game.titles.unlock(id);
    game.on((type) => { if (type === 'title') heard.push(type); });
    game.titles.equip(ids[0]);
    game.titles.equip(ids[1]);
    game.titles.move(ids[1], -1);
    game.titles.selectDisplayTitle(ids[0]);
    expect(heard.length).toBe(4);
  });

  it('orders equipped titles strictly from strongest down to lowest when Equip All is clicked', () => {
    const game = new Game({ seed: 7 });
    const tm = game.titles;
    const emitted = [];
    game.on((type) => { if (type === 'title') emitted.push(type); });

    // Unlock a mix of weak, mid, and mythical titles and equip weak ones first
    const pool = ['guild_f', 'guild_d', 'guild_b', 'guild_s', 'guild_ex'];
    for (const id of pool) tm.unlock(id);
    tm.equip('guild_f'); // power 10 (weakest)
    tm.equip('guild_d'); // power 35
    expect([...tm.equipped]).toEqual(['guild_f', 'guild_d']);

    emitted.length = 0;
    const newlyAdded = tm.equipAll(MAX_EQUIPPED_TITLES);
    expect(newlyAdded).toBe(tm.unlocked.size - 2);
    expect(emitted.length).toBe(1);

    // Catalogue equipped entries must be strictly strongest down to lowest (including Day 1 survivor_1 at the bottom)
    const equippedCatalogue = tm.catalogueList().filter((t) => t.equipped);
    expect(equippedCatalogue.slice(0, 5).map((t) => t.id)).toEqual(['guild_ex', 'guild_s', 'guild_b', 'guild_d', 'guild_f']);
    for (let i = 1; i < equippedCatalogue.length; i++) {
      expect(equippedCatalogue[i - 1].power).toBeGreaterThanOrEqual(equippedCatalogue[i].power);
    }

    // Even if the player manually moves the weakest title to the front and clicks Equip All again,
    // Equip All re-sorts strongest -> lowest and emits 'title' so DB sync runs
    const expectedOrder = [...tm.equipped];
    const weakestId = expectedOrder[expectedOrder.length - 1];
    tm.move(weakestId, -(expectedOrder.length - 1));
    expect([...tm.equipped][0]).toBe(weakestId);
    emitted.length = 0;
    expect(tm.equipAll(MAX_EQUIPPED_TITLES)).toBe(0);
    expect([...tm.equipped]).toEqual(expectedOrder);
    expect(emitted.length).toBe(1);

    // Survives save/reload roundtrip in exact strongest-to-lowest order
    const reloaded = new Game(JSON.parse(JSON.stringify(game.serialize())));
    expect([...reloaded.titles.equipped]).toEqual(expectedOrder);
  });

  it('replaces previously equipped weak titles when Equip All caps at the limit out of 120+ unlocked', () => {
    const fakeGame = { toast: () => {}, emit: () => {} };
    const tm = new Titles(fakeGame, null);
    const stronger = Object.entries(TITLES)
      .filter(([, def]) => def.power >= 25)
      .slice(0, 115)
      .map(([id]) => id);
    const weaker = Object.entries(TITLES)
      .filter(([, def]) => def.power <= 15)
      .slice(0, 5)
      .map(([id]) => id);
    for (const k of [...weaker, ...stronger]) tm.unlock(k);

    // Pre-equip the 5 strictly weakest unlocked titles and select the weakest for display
    for (const id of weaker) tm.equip(id);
    tm.selectDisplayTitle(weaker[0]);

    tm.equipAll(MAX_EQUIPPED_TITLES);
    expect(tm.equipped.size).toBe(MAX_EQUIPPED_TITLES);

    const list = tm.catalogueList().filter((t) => t.equipped);
    expect(list.length).toBe(MAX_EQUIPPED_TITLES);
    for (let i = 1; i < list.length; i++) {
      expect(list[i - 1].power).toBeGreaterThanOrEqual(list[i].power);
    }
    // Strictly weaker pre-equipped titles fell outside the strongest and custom display selection cleared
    for (const id of weaker) expect(tm.equipped.has(id)).toBe(false);
    expect(tm.selectedTitleId).toBe(null);
  });
});
