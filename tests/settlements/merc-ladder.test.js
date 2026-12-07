import { describe, it, expect } from 'vitest';
import { buildOdysseyPages } from '../../src/ui/story/bounty.js';

// a tier of five mercenaries (weakest first) and a guild of five, around a player in tier `tier`
const fakeGame = (tier, beaten = []) => {
  const roster = [
    ...['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, faction: 'mercenary', tier: 1 })),
    ...['g1', 'g2', 'g3', 'g4', 'g5'].map((id) => ({ id, faction: 'guild', tier: 4, guildRank: 'C' })),
  ];
  return { mercenaries: { roster, defeated: new Set(beaten), playerTier: tier }, armor: { slots: [] }, character: { look: {} } };
};
const tierOne = (pages) => pages.filter((p) => !p.isGuild && p.tier === 1).map((p) => p.slots.map((s) => (s.isPlayer ? 'YOU' : s.id)));

describe('the Odyssey ladder places the player', () => {
  it('second from the left in their tier before they have beaten anyone there', () => {
    expect(tierOne(buildOdysseyPages(fakeGame(1)))).toEqual([['a', 'YOU', 'b', 'c', 'd'], ['e']]);
  });

  it('right above everyone they have beaten, the rest of the tier above them', () => {
    expect(tierOne(buildOdysseyPages(fakeGame(1, ['b', 'd'])))).toEqual([['b'], ['d', 'YOU', 'a', 'c', 'e']]);
  });

  it('rightmost on a full page once the whole tier is beaten', () => {
    expect(tierOne(buildOdysseyPages(fakeGame(1, ['a', 'b', 'c', 'd', 'e'])))).toEqual([['a'], ['b', 'c', 'd', 'e', 'YOU']]);
  });
});
