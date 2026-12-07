import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { claimedInMercMenu } from '../../src/game/story/world-story.js';

// Every World Story chapter must be claimable somewhere. The Chronicle's Stories chapter lists the
// ones claimedInMercMenu says no to; the Mercenaries & Bounties menu (ui/bounty.js) lists the sagas
// and the regions' mercenary contracts, and claims fortress chapters from their liberated fortress.
describe('where a finished story chapter is claimed', () => {
  const g = new Game(null, { seed: 42, mode: 'story' });
  const ws = g.worldStory;

  it('has a place to claim every chapter', { timeout: 30000 }, () => {
    for (const q of ws.quests) {
      if (!claimedInMercMenu(q)) continue; // the Chronicle lists it
      const inMercList = q.isMerc || q.kind === 'merc';
      const atFortress = q.kind === 'fortress' && g.gen.fortresses.has(q.fortressKey);
      expect(inMercList || atFortress, q.id).toBe(true);
    }
    // a region's arc has fortress and mercenary chapters that only the Mercenaries menu can claim
    expect(ws.quests.some((q) => !q.isMerc && q.kind === 'fortress')).toBe(true);
    expect(ws.quests.some((q) => !q.isMerc && q.kind === 'merc')).toBe(true);
  });

  it('points a finished fortress chapter to the Mercenaries menu, not the Chronicle', () => {
    const q = ws.quests.find((x) => !x.isMerc && x.kind === 'fortress');
    const toasts = [];
    g.on((type, data) => type === 'toast' && toasts.push(data.text));
    ws.markComplete(q);
    expect(toasts.at(-1)).toContain('Claim in Mercenaries');
    ws.track(q.id);
    expect(ws.hudLine()?.state).toContain('Claim in Mercenaries');
    expect(ws.claim(q.id)).toBe(true);
  });

  it('still points a main story chapter to the Chronicle', () => {
    const q = ws.quests.find((x) => !claimedInMercMenu(x));
    const toasts = [];
    g.on((type, data) => type === 'toast' && toasts.push(data.text));
    ws.markComplete(q);
    expect(toasts.at(-1)).toContain('Claim in Chronicle');
  });
});
