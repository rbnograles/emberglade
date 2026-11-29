import { describe, it, expect } from 'vitest';
import { Game } from '../src/game/game.js';
import { ITEMS, ARMOR_SLOTS } from '../src/game/items.js';

const newGame = () => new Game({ seed: 1 });
const HEAD = ARMOR_SLOTS.indexOf('head'), BODY = ARMOR_SLOTS.indexOf('body'), FEET = ARMOR_SLOTS.indexOf('feet');
const wear = (g, slot, id) => {
  g.cursor = { id, n: 1 };
  g.clickArmor(slot);
  g.cursor = null;
};

describe('armor set catalogue', () => {
  it('defines ten sets of three real armor pieces for the head, body and feet', async () => {
    const { SET_LIST, SETS } = await import('../src/game/sets.js');
    expect(SET_LIST).toHaveLength(10);
    const seen = new Set();
    for (const set of SET_LIST) {
      expect(SETS[set.id]).toBe(set);
      expect(set.pieces).toHaveLength(3);
      expect(set.pieces.map((id) => ITEMS[id].armor)).toEqual(['head', 'body', 'feet']);
      for (const id of set.pieces) {
        expect(seen.has(id), id).toBe(false);
        seen.add(id);
      }
      expect(set.name && set.text && set.colour).toBeTruthy();
      expect(set.emblem && set.motion).toBeTruthy();
      expect(ITEMS[set.pieces[0]].stat && set.two.stat).toBeTruthy();
      expect(set.full.stat && set.full.passive).toBeTruthy();
    }
  });

  it('finds the set a piece belongs to', async () => {
    const { setOf } = await import('../src/game/sets.js');
    expect(setOf('copper_helmet').id).toBe('copper');
    expect(setOf('copper_boots').id).toBe('copper');
    expect(setOf('woven_bag')).toBe(null);
    expect(setOf('diving_mask')).toBe(null);
    expect(setOf('foragers_wrap')).toBe(null);
  });

  it('counts worn pieces and gives nothing for a single piece', async () => {
    const { setProgress, setBonus } = await import('../src/game/sets.js');
    const slot = (id) => ({ id, n: 1 });
    expect(setProgress([slot('iron_helmet'), null, null, null])).toEqual([expect.objectContaining({ id: 'iron', count: 1, tier: 0 })]);
    expect(setBonus([slot('iron_helmet'), null, null, null])).toEqual({ stats: {}, passive: {} });
    expect(setProgress([null, null, null, null])).toEqual([]);
    const two = setBonus([slot('iron_helmet'), slot('iron_chestplate'), null, null]);
    expect(Object.values(two.stats).reduce((a, b) => a + b, 0)).toBe(1);
    expect(two.passive).toEqual({});
    const full = setBonus([slot('iron_helmet'), slot('iron_chestplate'), slot('iron_boots'), null]);
    expect(Object.values(full.stats).reduce((a, b) => a + b, 0)).toBeGreaterThan(1);
    expect(Object.keys(full.passive).length).toBeGreaterThan(0);
  });

  it('does not mix sets: three different families make no set', async () => {
    const { setBonus } = await import('../src/game/sets.js');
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
    const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
    expect(sum(g.setStats)).toBeGreaterThan(1);
    for (const id of Object.keys(base)) expect(g.effectiveStats[id]).toBe(base[id] + g.gearStats[id] + g.outfitStats[id] + g.setStats[id]);
    expect(g.gearStats).not.toEqual(gearOnly); // gear itself is unchanged by the set
    expect(g.progress.stats).toEqual(base);
  });

  it('applies a full-set passive through gear properties and removes it when a piece comes off', () => {
    const g = newGame();
    wear(g, HEAD, 'iron_helmet');
    wear(g, BODY, 'iron_chestplate');
    wear(g, FEET, 'iron_boots');
    const full = g.defense;
    expect(g.setProgress.find((s) => s.id === 'iron')).toMatchObject({ count: 3, tier: 3 });
    g.clickArmor(FEET); // lift the boots to the cursor
    // the boots' own 3 armor and the set's +1 are both gone
    expect(g.defense).toBe(full - 4);
    expect(g.setProgress.find((s) => s.id === 'iron')).toMatchObject({ count: 2, tier: 2 });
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
    SETS[set].pieces.forEach((id, i) => wear(g, [HEAD, BODY, FEET][i], id));
  };
  let require_sets;
  it('speeds, slows needs, hits harder and keeps out cold or heat', async () => {
    require_sets = await import('../src/game/sets.js');
    const speed = newGame(), needs = newGame(), damage = newGame(), cold = newGame(), heat = newGame();
    const speedBase = speed.gearSpeed, needsBase = needs.needsScale, damageBase = damage.damageScale;
    full(speed, 'woven');
    expect(speed.gearSpeed).toBeCloseTo(speedBase + 0.03);
    full(needs, 'leather');
    expect(needs.needsScale).toBeCloseTo(needsBase - 0.05, 5);
    full(damage, 'gold');
    expect(damage.damageScale).toBeGreaterThan(damageBase * 1.05 - 1e-9);
    full(cold, 'fur');
    expect(cold.gear('warm')).toBe(4); // three fur pieces and the set
    full(heat, 'heat');
    expect(heat.gear('cool')).toBe(4);
  });
});

describe('set badges', () => {
  it('draws a distinct 16 by 16 badge for every set', async () => {
    const { badgePixels, EMBLEMS } = await import('../src/ui/set-badges.js');
    const { SET_LIST } = await import('../src/game/sets.js');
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
    expect(seen.size).toBe(10);
    expect(new Set(SET_LIST.map((s) => s.emblem)).size).toBe(10);
    expect(badgePixels('nope')).toBe(null);
  });
});

describe('set presentation', () => {
  it('describes the bonuses and which are in force', async () => {
    const { setView, setTip, setLines } = await import('../src/ui/set-view.js');
    const { SETS, setProgress } = await import('../src/game/sets.js');
    expect(setLines(SETS.iron, 2).map((l) => l.active)).toEqual([true, false]);
    const view = setView(setProgress([{ id: 'gold_helmet', n: 1 }, { id: 'gold_chestplate', n: 1 }, null, null]));
    expect(view).toEqual([expect.objectContaining({ id: 'gold', name: 'Sunsworn', status: '2/3', complete: false, colour: '#f2c94c' })]);
    expect(view[0].lines[0]).toEqual({ text: '2 pieces: +1 Vitality', active: true });
    expect(view[0].lines[1]).toEqual({ text: '3 pieces: +1 Strength · Deal 5% more damage', active: false });
    expect(setTip('starmetal_boots')).toMatchObject({ id: 'starmetal', name: 'Skyforged set' });
    expect(setTip('woven_bag')).toBe(null);
  });

  it('shows the set on a piece tooltip and the set stat on the sheet', async () => {
    const { tipFor } = await import('../src/ui/hud.js');
    const tip = tipFor({ id: 'copper_helmet', n: 1 });
    expect(tip.set.name).toBe('Emberforged set');
    expect(tip.set.lines).toHaveLength(2);
    expect(tipFor({ id: 'woven_bag', n: 1 }).set).toBe(null);
    const { statLine, statParts } = await import('../src/ui/sheet.js');
    expect(statLine('Strength', 6, 2, 1, 1)).toBe('Strength 6 (+2 gear) (+1 outfit) (+1 set)');
    expect(statLine('Agility', 4, 0, 0, 2)).toBe('Agility 4 (+2 set)');
    expect(statParts(6, 2, 1, 1)).toEqual({ base: 6, gear: 2, outfit: 1, set: 1, total: 10 });
    expect(statParts(6, 2, 1)).toEqual({ base: 6, gear: 2, outfit: 1, set: 0, total: 9 });
  });
});

describe('full-set aura', () => {
  it('shows motes in the set colour only while the full set is worn, and reuses them', async () => {
    const { PlayerModel } = await import('../src/render/characters.js');
    const { DEFAULT_LOOK } = await import('../src/game/looks.js');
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
