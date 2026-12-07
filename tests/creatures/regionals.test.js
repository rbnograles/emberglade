import { describe, it, expect } from 'vitest';
import { REGIONALS, REGIONALS_OF, REGIONAL_TIERS, REGIONAL_ODDS, LORE, SHOTS, TIERS, levelOf, atOrAbove, isGreat, LEVEL_XP } from '../../src/game/creatures/mythics.js';
import { ENEMY_KINDS, Game, regionalLevel } from '../../src/game/simulation/game.js';
import { LOOT } from '../../src/game/equipment/enhance.js';
import { ITEMS } from '../../src/game/equipment/items.js';
import { ENHANCEMENTS } from '../../src/game/equipment/enhance.js';
import { ENEMY_RIGS } from '../../src/render/creature-rigs/creatures.js';
import { REGIONS } from '../../src/world/geography/regions.js';

describe('the regional creatures', () => {
  const kinds = Object.keys(REGIONALS);

  it('gives a Divine regional creature one roll for its rune vellum', () => {
    expect(LOOT.petalseraph.filter(([id]) => id === 'rune_vellum')).toEqual([['rune_vellum', 1, 2, 0.6]]);
  });

  it.each([
    ['bluedragon', 'gale_feather', 2, 0.75],
    ['stormgiant', 'gale_feather', 3, 1],
    ['cinderwyrm', 'ember_heart', 3, 1],
    ['archon', 'ember_heart', 3, 1],
  ])('gives %s its tier-specific %s roll', (kind, item, max, chance) => {
    expect(LOOT[kind].filter(([id]) => id === item)).toEqual([[item, 1, max, chance]]);
  });

  it('are eight to each tier from Common to Secret, every one tied to a land country', () => {
    expect(REGIONAL_TIERS).toEqual(['common', 'uncommon', 'rare', 'unique', 'divine', 'secret']);
    for (const tier of REGIONAL_TIERS) expect(kinds.filter((k) => REGIONALS[k].tier === tier).length, tier).toBe(8);
    for (const k of kinds) {
      const spec = ENEMY_KINDS[k], region = REGIONS[spec.biome], lv = levelOf(k, spec.tier);
      expect(spec, k).toBe(REGIONALS[k]);
      expect(region && spec.biome !== 'ocean', k).toBeTruthy();
      expect(lv, k).toBeGreaterThanOrEqual(region.min);
      expect(lv, k).toBeLessThanOrEqual(region.cap);
      expect(REGIONALS_OF[spec.biome]).toContain(k);
      expect(isGreat(spec.tier)).toBe(false);
      expect(LORE[k].name && LORE[k].strong && LORE[k].text, k).toBeTruthy();
      expect(ENHANCEMENTS[spec.weak] && ENHANCEMENTS[spec.resist] && spec.weak !== spec.resist, k).toBeTruthy();
      expect(!!SHOTS[k], k).toBe(!!spec.ranged);
      for (const [item] of LOOT[k]) expect(ITEMS[item], `${k} drops ${item}`).toBeTruthy();
      expect(ENEMY_RIGS[k].parts.length, k).toBeGreaterThan(1);
      expect(LEVEL_XP[k], k).toBeGreaterThan(0);
    }
  });

  it('get rarer and stronger up the tiers, and rank below Legendary whatever their level', () => {
    const odds = REGIONAL_TIERS.map((t) => REGIONAL_ODDS[t]);
    expect([...odds].sort((a, b) => b - a)).toEqual(odds);
    for (const biome of Object.keys(REGIONALS_OF)) {
      const list = REGIONALS_OF[biome], rank = (k) => REGIONAL_TIERS.indexOf(REGIONALS[k].tier);
      // within a country, the rarer tier is the higher level
      for (const a of list) for (const b of list) if (rank(a) < rank(b)) expect(levelOf(a, REGIONALS[a].tier), `${a} < ${b}`).toBeLessThan(levelOf(b, REGIONALS[b].tier));
    }
    expect(TIERS.indexOf('secret')).toBeLessThan(TIERS.indexOf('legendary'));
    expect(atOrAbove('starfallen', 'secret', 'legendary')).toBe(false); // a Lv 940 Secret is still no great creature
    expect(atOrAbove('dawnhart', 'divine', 'unique')).toBe(true);
    expect(REGIONALS.dawnhart.hours).toBe('day');
    expect(REGIONALS.mirrorhare.hours).toBe('night');
  });

  it('come out in their own country, Divines only by day and Secrets only by night', { timeout: 60000 }, () => {
    const g = new Game(null);
    g.rules.enemies = 1;
    g.day = 5;
    const seen = {};
    for (const night of [false, true]) {
      g.time = night ? 0.7 : 0.2;
      g.progress.level = 4; // below the Fear Aura's waking, so it keeps none of them away
      for (let i = 0; i < 500; i++) {
        const e = g.trySpawnRegional();
        if (!e) continue;
        const spec = ENEMY_KINDS[e.kind];
        expect(spec.regional).toBe(true);
        expect(spec.biome).toBe(g.gen.tile(Math.floor(e.x), Math.floor(e.z)).biome);
        const band = g.gen.regionAt(e.x, e.z);
        expect(e.level, e.kind).toBeGreaterThanOrEqual(band.min);
        expect(e.level, e.kind).toBeLessThanOrEqual(band.cap);
        if (spec.hours === 'day') expect(night, e.kind).toBe(false);
        if (spec.hours === 'night') expect(night, e.kind).toBe(true);
        seen[spec.tier] = (seen[spec.tier] ?? 0) + 1;
        g.removeEnemy(e);
      }
    }
    expect(seen.common).toBeGreaterThan(seen.rare ?? 0);
    // asked for by name, one comes even out of its hours
    let asked = null;
    for (let i = 0; i < 200 && !asked; i++) asked = g.trySpawnRegional('mirrorhare');
    expect(asked?.kind).toBe('mirrorhare');
  });

  it("come at the same place in a region's band as they hold in their country's", () => {
    const island = { min: 1, cap: 10 }; // the starter island, inside the Meadow's 1–35
    expect(regionalLevel('mirrorhare', island)).toBe(10); // the top of the Meadow is the top of the island
    expect(regionalLevel('burrowmite', island)).toBe(2);
    expect(regionalLevel('mirrorhare', null)).toBe(35);
    const order = ['burrowmite', 'cloverstag', 'hedgeknight', 'dawnhart', 'mirrorhare'].map((k) => regionalLevel(k, island));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
});
