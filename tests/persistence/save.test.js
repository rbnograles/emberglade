import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { DEFAULT_LOOK } from '../../src/game/equipment/looks.js';
import { RECIPES } from '../../src/game/equipment/crafting.js';

const copy = (value) => JSON.parse(JSON.stringify(value));
const character = () => ({ name: 'Wren', cls: 'forager', look: { ...DEFAULT_LOOK } });

describe('wardrobe state', () => {
  it('unlocks on successful crafting once and can apply only an unlocked cosmetic', () => {
    const g = new Game(null, { seed: 1, character: character() });
    const messages = [];
    g.on((type, data) => type === 'toast' && messages.push(data.text));
    g.inv.add('fiber', 4);
    g.inv.add('leather', 1);
    g.inv.add('flower', 2);
    const recipe = RECIPES.find((r) => r.out === 'foragers_wrap');

    expect(g.quickCraft(recipe)).toBe(1);
    expect(g.wardrobe).toEqual(new Set(['foragers_wrap']));
    expect(messages.filter((text) => text === "Design unlocked: Forager's Wrap")).toHaveLength(1);
    expect(g.applyOutfit('skyfire_sovereign')).toBe(false);
    expect(g.character.look.outfit).toBe(null);
    expect(g.applyOutfit('foragers_wrap')).toBe(true);
    expect(g.character.look.outfit).toBe('foragers_wrap');
    expect(g.applyOutfit(null)).toBe(true);
    expect(g.character.look.outfit).toBe(null);
  });

  it('unlocks an acquired outfit through the normal inventory event path', () => {
    const g = new Game(null, { seed: 2, character: character() });
    expect(g.give('nightbloom_ensemble', 1)).toBe(1);
    expect(g.wardrobe.has('nightbloom_ensemble')).toBe(true);
    expect(g.unlockOutfit('nightbloom_ensemble')).toBe(false);
    expect(g.unlockOutfit('not_real')).toBe(false);
  });

  it('does not consume materials or unlock when a crafted outfit cannot fit', () => {
    const g = new Game(null, { seed: 3, character: character() });
    g.inv.slots[0] = { id: 'fiber', n: 99 };
    g.inv.slots[1] = { id: 'flower', n: 99 };
    g.inv.slots[2] = { id: 'leather', n: 99 };
    for (let i = 3; i < g.inv.limit; i++) g.inv.slots[i] = { id: 'stone_axe', n: 1 };
    const recipe = RECIPES.find((r) => r.out === 'foragers_wrap');

    expect(g.quickCraft(recipe)).toBe(0);
    expect(g.inv.count('fiber')).toBe(99);
    expect(g.inv.count('flower')).toBe(99);
    expect(g.inv.count('leather')).toBe(99);
    expect(g.wardrobe.has('foragers_wrap')).toBe(false);
  });

  it('equips, swaps and removes a physical outfit independently of its appearance', () => {
    const g = new Game(null, { seed: 4, character: character() });
    g.inv.slots[0] = { id: 'foragers_wrap', n: 1 };
    g.inv.slots[1] = { id: 'worldheart_raiment', n: 1 };
    expect(g.wearOutfit(0)).toBe(true);
    expect(g.outfit).toEqual({ id: 'foragers_wrap', n: 1 });
    expect(g.inv.slots[0]).toBe(null);
    expect(g.wearOutfit(1)).toBe(true);
    expect(g.outfit).toEqual({ id: 'worldheart_raiment', n: 1 });
    expect(g.inv.slots[1]).toEqual({ id: 'foragers_wrap', n: 1 });
    g.clickOutfit();
    expect(g.outfit).toBe(null);
    expect(g.cursor).toEqual({ id: 'worldheart_raiment', n: 1 });
    g.cursor = { id: 'stone', n: 1 };
    g.clickOutfit();
    expect(g.outfit).toBe(null);
    expect(g.cursor).toEqual({ id: 'stone', n: 1 });
  });

  it('round-trips unlocks, equipped item and cosmetic selection', () => {
    const g = new Game(null, { seed: 5, character: character() });
    g.give('skyfire_sovereign', 1);
    expect(g.applyOutfit('skyfire_sovereign')).toBe(true);
    expect(g.wearOutfit(g.inv.slots.findIndex((slot) => slot?.id === 'skyfire_sovereign'))).toBe(true);

    const save = g.serialize();
    expect(save.wardrobe).toEqual(['skyfire_sovereign']);
    expect(save.outfit).toEqual({ id: 'skyfire_sovereign', n: 1 });
    const again = new Game(copy(save));
    expect(again.wardrobe).toEqual(new Set(['skyfire_sovereign']));
    expect(again.outfit).toEqual({ id: 'skyfire_sovereign', n: 1 });
    expect(again.character.look.outfit).toBe('skyfire_sovereign');
  });
});
