import { describe, it, expect } from 'vitest';
import { dangerOf, attackKindOf, matchupOf } from '../../src/game/settlements/merc-matchup.js';

describe('mercenary danger by level gap', () => {
  it('grades a hunter from weaker to far beyond by how many levels they stand above you', () => {
    expect(dangerOf(5, 30).key).toBe('easy');
    expect(dangerOf(32, 30).key).toBe('even');
    expect(dangerOf(45, 30).key).toBe('hard');
    expect(dangerOf(80, 30).key).toBe('deadly');
    expect(dangerOf(959, 1)).toMatchObject({ key: 'skull', gap: 958 });
  });
});

describe('mercenary matchup against your weapon', () => {
  it('reads what the player holds as melee, ranged or magic', () => {
    expect(attackKindOf({ ranged: true })).toBe('ranged');
    expect(attackKindOf({ magic: true })).toBe('skill');
    expect(attackKindOf({ weapon: true })).toBe('melee');
    expect(attackKindOf(null)).toBe('melee');
  });

  it('says first when your weapon hits their weakness', () => {
    expect(matchupOf({ weakness: 'weak_ranged', strength: 'heavy_hitter' }, 'ranged')).toEqual({ tone: 'good', text: 'Weak to your arrows (+35%)' });
    expect(matchupOf({ weakness: 'glass_guard' }, 'melee').tone).toBe('good');
  });

  it('warns when their strength blunts your weapon and names a better one', () => {
    expect(matchupOf({ strength: 'iron_skin', weakness: 'weak_skill' }, 'melee')).toEqual({ tone: 'bad', text: 'Resists your blades (−25%) · try a staff' });
  });

  it('otherwise points to the weapon that hits their weakness', () => {
    expect(matchupOf({ strength: 'heavy_hitter', weakness: 'weak_melee' }, 'skill')).toEqual({ tone: 'hint', text: 'Weak to blades: bring a blade' });
    expect(matchupOf({ strength: 'heavy_hitter', weakness: 'heavy_armor' }, 'melee').tone).toBe('none');
  });
});
