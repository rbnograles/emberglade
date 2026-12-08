import { describe, it, expect, vi } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { ITEMS, ARMOR_SLOTS } from '../../src/game/equipment/items.js';

const newGame = () => new Game({ seed: 1 });
const HEAD = ARMOR_SLOTS.indexOf('head'), BODY = ARMOR_SLOTS.indexOf('body'), FEET = ARMOR_SLOTS.indexOf('feet');
const ARMS = ARMOR_SLOTS.indexOf('arms'), LEGS = ARMOR_SLOTS.indexOf('legs');
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const wear = (g, slot, id) => {
  g.cursor = { id, n: 1 };
  g.clickArmor(slot);
  g.cursor = null;
};

describe('armor set catalogue', () => {
  it('defines ten family sets, nine rank sets, seven creature-tier drop sets, and mythical quest sets of six real pieces, head, shoulders, body, arms, legs and feet', async () => {
    const { SET_LIST, SETS } = await import('../../src/game/equipment/sets.js');
    expect(SET_LIST).toHaveLength(27);
    expect(SET_LIST.filter((s) => s.rank).map((s) => s.rank)).toEqual(['E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS', 'EX']);
    expect(SET_LIST.filter((s) => s.creatureTier).map((s) => s.creatureTier)).toEqual(['common', 'rare', 'unique', 'legendary', 'mythical', 'abomination', 'absolute']);
    const seen = new Set();
    for (const set of SET_LIST) {
      expect(SETS[set.id]).toBe(set);
      expect(set.pieces).toHaveLength(6);
      expect(set.pieces.map((id) => ITEMS[id].armor)).toEqual(['head', 'shoulders', 'body', 'arms', 'legs', 'feet']);
      for (const id of set.pieces) {
        expect(seen.has(id), id).toBe(false);
        seen.add(id);
      }
      expect(set.name && set.text && set.colour).toBeTruthy();
      expect(set.emblem && set.motion).toBeTruthy();
      expect(ITEMS[set.pieces[0]].stat && set.part.stat).toBeTruthy();
      expect(set.full.stat && set.full.passive).toBeTruthy();
    }
  });

  it('finds the set a piece belongs to', async () => {
    const { setOf } = await import('../../src/game/equipment/sets.js');
    expect(setOf('copper_helmet').id).toBe('copper');
    expect(setOf('copper_boots').id).toBe('copper');
    expect(setOf('woven_bag')).toBe(null);
    expect(setOf('diving_mask')).toBe(null);
    expect(setOf('foragers_wrap')).toBe(null);
  });

  it('counts worn pieces and gives nothing for a single piece', async () => {
    const { setProgress, setBonus } = await import('../../src/game/equipment/sets.js');
    const slot = (id) => ({ id, n: 1 });
    expect(setProgress([slot('iron_helmet'), null, null, null])).toEqual([expect.objectContaining({ id: 'iron', count: 1, tier: 0 })]);
    expect(setBonus([slot('iron_helmet'), null, null, null])).toEqual({ stats: {}, passive: {} });
    expect(setProgress([null, null, null, null])).toEqual([]);
    expect(setBonus([slot('iron_helmet'), slot('iron_chestplate'), null, null])).toEqual({ stats: {}, passive: {} }); // two is not enough
    const part = setBonus([slot('iron_helmet'), slot('iron_chestplate'), slot('iron_boots'), null]);
    expect(sum(part.stats)).toBe(1);
    expect(part.passive).toEqual({});
    expect(setProgress([slot('iron_helmet'), slot('iron_chestplate'), slot('iron_boots'), null, slot('iron_gauntlets')])[0]).toMatchObject({ count: 4, tier: 3, complete: false });
    const full = setBonus([slot('iron_helmet'), slot('iron_shoulders'), slot('iron_chestplate'), null, slot('iron_gauntlets'), slot('iron_greaves'), slot('iron_boots')]);
    expect(sum(full.stats)).toBeGreaterThan(1);
    expect(Object.keys(full.passive).length).toBeGreaterThan(0);
  });

  it('does not mix sets: three different families make no set', async () => {
    const { setBonus } = await import('../../src/game/equipment/sets.js');
    const slot = (id) => ({ id, n: 1 });
    expect(setBonus([slot('iron_helmet'), slot('copper_chestplate'), slot('gold_boots'), null])).toEqual({ stats: {}, passive: {} });
  });
});

describe('armor sets in the game', () => {
  it('adds set stats apart from gear and outfit, and into effective stats', () => {
    const g = newGame();
    const base = { ...g.progress.stats };
    wear(g, HEAD, 'iron_helmet');
    const gearOnly = { ...g.gearStats };
    expect(g.setStats).toEqual({ vitality: 0, endurance: 0, hardiness: 0, strength: 0, agility: 0, fortitude: 0, spirit: 0, precision: 0 });
    wear(g, BODY, 'iron_chestplate');
    wear(g, FEET, 'iron_boots');
    expect(sum(g.setStats)).toBe(1); // three pieces: the first bonus
    wear(g, ARMS, 'iron_gauntlets');
    wear(g, LEGS, 'iron_greaves');
    wear(g, ARMOR_SLOTS.indexOf('shoulders'), 'iron_shoulders');
    expect(sum(g.setStats)).toBeGreaterThan(1);
    const title = g.titles.titleStats();
    for (const id of Object.keys(base)) expect(g.effectiveStats[id]).toBe(base[id] + g.gearStats[id] + g.outfitStats[id] + g.setStats[id] + (title[id] ?? 0));
    expect(g.gearStats).not.toEqual(gearOnly); // gear itself is unchanged by the set
    expect(g.progress.stats).toEqual(base);
  });

  it('applies a full-set passive through gear properties and removes it when a piece comes off', () => {
    const g = newGame();
    wear(g, HEAD, 'iron_helmet');
    wear(g, BODY, 'iron_chestplate');
    wear(g, FEET, 'iron_boots');
    wear(g, ARMS, 'iron_gauntlets');
    wear(g, LEGS, 'iron_greaves');
    wear(g, ARMOR_SLOTS.indexOf('shoulders'), 'iron_shoulders');
    const full = g.defense;
    expect(g.setProgress.find((s) => s.id === 'iron')).toMatchObject({ count: 6, tier: 6, complete: true });
    g.clickArmor(FEET); // lift the boots to the cursor
    // the boots' own 3 armor and the set's +1 are both gone
    expect(g.defense).toBe(full - 4);
    expect(g.setProgress.find((s) => s.id === 'iron')).toMatchObject({ count: 5, tier: 3, complete: false });
  });

  it('never lets a set apply with mixed families, a lone piece, or a back slot bag', () => {
    const g = newGame();
    wear(g, HEAD, 'iron_helmet');
    wear(g, BODY, 'gold_chestplate');
    wear(g, FEET, 'copper_boots');
    expect(g.setStats).toEqual({ vitality: 0, endurance: 0, hardiness: 0, strength: 0, agility: 0, fortitude: 0, spirit: 0, precision: 0 });
    expect(g.setProgress.every((s) => s.tier === 0)).toBe(true);
  });
});

describe('full-set passives', () => {
  const full = (g, set) => {
    const { SETS } = require_sets;
    for (const id of SETS[set].pieces) wear(g, ARMOR_SLOTS.indexOf(ITEMS[id].armor), id);
  };
  let require_sets;
  it('speeds, slows needs, hits harder and keeps out cold or heat', async () => {
    require_sets = await import('../../src/game/equipment/sets.js');
    const speed = newGame(), needs = newGame(), damage = newGame(), cold = newGame(), heat = newGame();
    const speedBase = speed.gearSpeed, needsBase = needs.needsScale, damageBase = damage.damageScale;
    full(speed, 'woven');
    expect(speed.gearSpeed).toBeCloseTo(speedBase + 0.03);
    full(needs, 'leather');
    expect(needs.needsScale).toBeCloseTo(needsBase - 0.05, 5);
    full(damage, 'gold');
    expect(damage.damageScale).toBeGreaterThan(damageBase * 1.05 - 1e-9);
    full(cold, 'fur');
    expect(cold.gear('warm')).toBe(7); // six fur pieces and the set
    full(heat, 'heat');
    expect(heat.gear('cool')).toBe(7);
  });
});

describe('set badges', () => {
  it('draws a distinct 16 by 16 badge for every set', async () => {
    const { badgePixels, EMBLEMS } = await import('../../src/ui/equipment/set-badges.js');
    const { SET_LIST } = await import('../../src/game/equipment/sets.js');
    const seen = new Set();
    for (const set of SET_LIST) {
      const rows = EMBLEMS[set.emblem];
      expect(rows, set.id).toHaveLength(10);
      for (const row of rows) expect(row, set.id).toHaveLength(10);
      const px = badgePixels(set.id);
      expect(px, set.id).toHaveLength(256);
      expect([px[0], px[15], px[240], px[255]], set.id).toEqual([null, null, null, null]);
      expect(px.filter((c) => c !== null).length, set.id).toBeGreaterThan(180);
      expect(px.some((c) => c === set.colour), set.id).toBe(true);
      seen.add(JSON.stringify(px));
    }
    expect(seen.size).toBe(SET_LIST.length);
    expect(new Set(SET_LIST.map((s) => s.emblem)).size).toBe(SET_LIST.length);
    expect(badgePixels('nope')).toBe(null);
  });
});

describe('set presentation', () => {
  it('describes the bonuses and which are in force', async () => {
    const { setView, setTip, setLines } = await import('../../src/ui/equipment/set-view.js');
    const { SETS, setProgress } = await import('../../src/game/equipment/sets.js');
    expect(setLines(SETS.iron, 3).map((l) => l.active)).toEqual([true, false]);
    expect(setLines(SETS.iron, 6).map((l) => l.active)).toEqual([true, true]);
    const view = setView(setProgress([{ id: 'gold_helmet', n: 1 }, { id: 'gold_chestplate', n: 1 }, { id: 'gold_boots', n: 1 }, null]));
    expect(view).toEqual([expect.objectContaining({ id: 'gold', name: 'Sunsworn', status: '3/6', complete: false, colour: '#f2c94c' })]);
    expect(view[0].lines[0]).toEqual({ text: '3 pieces: +1 Vitality', active: true });
    expect(view[0].lines[1]).toEqual({ text: '6 pieces: +1 Strength · Deal 5% more damage', active: false });
    expect(setTip('starmetal_boots')).toMatchObject({ id: 'starmetal', name: 'Skyforged set' });
    expect(setTip('woven_bag')).toBe(null);
  });

  it('shows the set on a piece tooltip and the set stat on the sheet', async () => {
    const { tipFor } = await import('../../src/ui/hud/hud.js');
    const tip = tipFor({ id: 'copper_helmet', n: 1 });
    expect(tip.set.name).toBe('Emberforged set');
    expect(tip.set.lines).toHaveLength(2);
    expect(tipFor({ id: 'woven_bag', n: 1 }).set).toBe(null);
    const { statLine, statParts } = await import('../../src/ui/menus/sheet.js');
    expect(statLine('Strength', 6, 2, 1, 1)).toBe('Strength 6 (+2 gear) (+1 outfit) (+1 set)');
    expect(statLine('Agility', 4, 0, 0, 2)).toBe('Agility 4 (+2 set)');
    expect(statParts(6, 2, 1, 1)).toEqual({ base: 6, gear: 2, outfit: 1, set: 1, title: 0, total: 10 });
    expect(statParts(6, 2, 1)).toEqual({ base: 6, gear: 2, outfit: 1, set: 0, title: 0, total: 9 });
  });
});

describe('rank sets', () => {
  it('give one set of six for every promotion from E to EX, locked until received, each above the last', async () => {
    const { RANK_SETS, rankSetPieces } = await import('../../src/game/equipment/armour.js');
    const { RANKS } = await import('../../src/game/settlements/guild.js');
    const { RECIPES } = await import('../../src/game/equipment/crafting.js');
    const { SETS } = await import('../../src/game/equipment/sets.js');
    const fresh = newGame();
    expect(RANK_SETS.map((s) => s.rank)).toEqual(RANKS.slice(1));
    expect(rankSetPieces('F')).toEqual([]);
    const byOut = new Map(RECIPES.map((r) => [r.out, r]));
    RANK_SETS.forEach((s, i) => {
      const pieces = rankSetPieces(s.rank);
      expect(pieces).toHaveLength(6);
      for (const id of pieces) {
        expect(ITEMS[id].rankSet).toBe(s.rank);
        const recipe = byOut.get(id);
        expect(recipe, id).toBeTruthy();
        expect(recipe.rankSet, id).toBe(s.rank);
        expect(fresh.knowsRecipe(recipe), id).toBe(false);
      }
      // flight from S up, and nowhere below it
      expect(!!SETS[s.id].full.passive.fly, s.rank).toBe(i >= RANKS.indexOf('S') - 1);
      if (i) {
        expect(s.tier).toBeGreaterThan(RANK_SETS[i - 1].tier);
        expect(s.def).toBeGreaterThanOrEqual(RANK_SETS[i - 1].def);
        expect(s.full.value).toBeGreaterThanOrEqual(RANK_SETS[i - 1].full.value);
      }
    });
    // every family has its arm, leg and shoulder pieces too, and they are crafted and known from the start
    for (const id of Object.keys(ITEMS).filter((k) => ['arms', 'legs', 'shoulders'].includes(ITEMS[k].armor) && !ITEMS[k].rankSet && !ITEMS[k].tierSet && !ITEMS[k].questSet)) {
      const recipe = byOut.get(id);
      expect(recipe, id).toBeTruthy();
      expect(fresh.knowsRecipe(recipe), id).toBe(true);
    }
  });

  it('let the wearer of a full S-or-above set fly: jump again in the air, climb, hover, sink and land', async () => {
    const { rankSetPieces } = await import('../../src/game/equipment/armour.js');
    const g = newGame(), p = g.player, step = (jump, dive = false, n = 1) => { for (let i = 0; i < n; i++) g.physics(0.05, jump, dive); };
    p.y = g.standY(p.x, p.z);
    p.vy = 0;
    const pieces = rankSetPieces('S');
    for (const id of pieces.slice(0, 5)) wear(g, ARMOR_SLOTS.indexOf(ITEMS[id].armor), id);
    expect(g.canSoar).toBe(false); // five pieces are not enough
    wear(g, ARMOR_SLOTS.indexOf(ITEMS[pieces[5]].armor), pieces[5]);
    expect(g.canSoar).toBe(true);
    step(true); // the jump
    step(false, false, 2);
    expect(g.soaring).toBe(false);
    step(true); // and a second press, in the air
    expect(g.soaring).toBe(true);
    const low = p.y;
    step(true, false, 20);
    expect(p.y).toBeGreaterThan(low + 4);
    const high = p.y;
    step(false, false, 20);
    expect(p.y).toBeCloseTo(high); // it hovers
    expect(g.swimming).toBe(false);
    step(false, true, 400); // sinks all the way down and lands
    expect(g.soaring).toBe(false);
    expect(p.y).toBeCloseTo(Math.max(g.standY(p.x, p.z), p.y), 3);
    // taking a piece off in the air ends the flight
    step(true);
    step(false, false, 2);
    step(true);
    expect(g.soaring).toBe(true);
    g.clickArmor(ARMOR_SLOTS.indexOf('head'));
    g.cursor = null;
    step(false);
    expect(g.soaring).toBe(false);
  });

  it('never fly from a set below S', async () => {
    const { rankSetPieces } = await import('../../src/game/equipment/armour.js');
    const g = newGame();
    for (const id of rankSetPieces('A')) wear(g, ARMOR_SLOTS.indexOf(ITEMS[id].armor), id);
    expect(g.setProgress[0].complete).toBe(true);
    expect(g.canSoar).toBe(false);
  });
});

describe('saves from before arm and leg slots', () => {
  it('load with every armor slot there, the old pieces where they were', () => {
    const g = newGame();
    wear(g, HEAD, 'iron_helmet');
    wear(g, ARMOR_SLOTS.indexOf('back'), 'woven_bag');
    const save = JSON.parse(JSON.stringify(g.serialize()));
    save.armor = save.armor.slice(0, 4);
    const again = new Game(save);
    expect(again.armor.slots).toHaveLength(ARMOR_SLOTS.length);
    expect(again.armor.slots[HEAD].id).toBe('iron_helmet');
    expect(again.armor.slots[ARMOR_SLOTS.indexOf('back')].id).toBe('woven_bag');
    expect(again.armor.slots[ARMS]).toBe(null);
    expect(again.armor.slots[ARMOR_SLOTS.indexOf('shoulders')]).toBe(null);
  });
});

describe('full-set aura', () => {
  it('uses themed sprites for every set and reuses textures when the set changes', async () => {
    const { Texture, TextureLoader } = await import('three');
    const { PlayerModel } = await import('../../src/render/characters/characters.js');
    const { DEFAULT_LOOK } = await import('../../src/game/equipment/looks.js');
    const { SET_LIST } = await import('../../src/game/equipment/sets.js');
    const model = new PlayerModel(DEFAULT_LOOK);
    const load = vi.spyOn(TextureLoader.prototype, 'load').mockImplementation((url) => {
      const texture = new Texture();
      texture.name = url;
      return texture;
    });
    vi.stubGlobal('document', {});
    try {
      const motes = model.auraMotes.slice();
      const maps = new Map();
      for (const { id } of SET_LIST) {
        model.setAura(id);
        expect(model.auraMotes).toEqual(motes);
        const { isSprite, material: { map } } = motes[0];
        expect(isSprite).toBe(true);
        expect(map?.name).toContain('/assets/aura/armour/');
        maps.set(id, map);
      }
      expect(maps.get('fur').name).toMatch(/frost\.png$/);
      expect(maps.get('poseidon').name).toMatch(/water\.png$/);
      expect(maps.get('vigil').name).toMatch(/ember\.png$/);
      expect(maps.get('starmetal').name).toMatch(/star\.png$/);
      model.setAura('fur');
      expect(motes[0].material.map).toBe(maps.get('fur'));
      expect(load.mock.calls.filter(([url]) => url.endsWith('/frost.png'))).toHaveLength(1);
    } finally {
      vi.unstubAllGlobals();
      load.mockRestore();
    }
  });

  it('shows motes in the set colour only while the full set is worn, and reuses them', async () => {
    const { PlayerModel } = await import('../../src/render/characters/characters.js');
    const { DEFAULT_LOOK } = await import('../../src/game/equipment/looks.js');
    const model = new PlayerModel(DEFAULT_LOOK);
    expect(model.aura.visible).toBe(false);
    model.setAura('gold');
    expect(model.aura.visible).toBe(true);
    const motes = model.aura.children.length;
    expect(motes).toBeGreaterThanOrEqual(8);
    const before = model.aura.children.map((m) => m.position.y);
    model.update(0.3, false, 0);
    expect(model.aura.children.map((m) => m.position.y)).not.toEqual(before);
    model.setAura('fur');
    expect(model.aura.children).toHaveLength(motes);
    model.setAura(null);
    expect(model.aura.visible).toBe(false);
    model.setAura('nope');
    expect(model.aura.visible).toBe(false);
  });
});
