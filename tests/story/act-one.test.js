import { describe, expect, it } from 'vitest';
import { Story } from '../../src/game/story/story.js';
import { isChronicleTabUnlocked, isFeatureUnlocked, isQuestUnlocked } from '../../src/game/progression/unlocks.js';

const hesper = { role: 'wanderer' };
function atStage(day, mode = 'story') {
  const game = {
    day: 50,
    player: { x: 0, z: 0 },
    progress: { level: 200, hakiMastery: 2 },
    journal: { slain: {} },
    guild: { rank: 'F' },
    encounters: { restored: new Set() },
    dungeons: { bestFloor: {} },
    disasters: { next: 90 },
    gen: { beginningCity: { key: 'city', name: 'City of Beginning', x: 1, z: 1 } },
    gainXp() {}, give() {}, emit() {}, toast() {},
  };
  game.story = new Story(game, mode, { day, met: true });
  return game;
}

describe('Act I', () => {
  it('opens the next stage of an older save immediately', () => {
    const g = atStage(2);
    g.story = new Story(g, 'story', { day: 2, step: 0, met: true, opens: 51 });
    expect(g.story.current.need).toEqual({ reach: 1 });
    expect(g.story.village.name).toBe('City of Beginning');
  });

  it('keeps Act II open for old saves that already earned a seal', () => {
    const g = atStage(0);
    g.story = new Story(g, 'exploration', { day: 0 }, { taken: ['griffin'] });
    expect(g.story.done).toBe(true);
    expect(g.story.introSeen).toBe(true);
    expect(isChronicleTabUnlocked('seals', g)).toBe(true);
  });

  it('requires the named Legendary, Guild Rank E and Briarhart to finish Stage 4', () => {
    const g = atStage(3);
    g.journal.slain.cockatrice = 1;
    g.story.tick(1);
    expect(g.story.day).toBe(3);
    g.guild.rank = 'E';
    g.story.tick(1);
    expect(g.story.day).toBe(3);
    g.encounters.restored.add('briarhart');
    g.story.tick(1);
    expect(g.story.day).toBe(4);
    g.journal.slain.manticore = 1;
    g.journal.slain.stormmare = 1;
    g.guild.rank = 'D';
    g.story.tick(1);
    expect(g.story.day).toBe(4);
    g.dungeons.bestFloor['known:0'] = 3;
    g.story.tick(1);
    expect(g.story.day).toBe(5);
  });

  it('accepts either named alternative once, including kills recorded before the stage', () => {
    const g = atStage(8);
    g.journal.slain = { wendigo: 1, hydra: 2, harvestwraith: 1 };
    const [wendigo, alternative] = g.story.trialObjectives();
    expect(wendigo.done).toBe(true);
    expect(alternative).toMatchObject({ text: expect.stringMatching(/Harvest wraith or Hydra/i), done: true });
    expect(g.story.trialDone(['webmother', 'greendragon'])).toBe(false);
  });

  it('keeps independent unlocks available before the Twelve are ready', () => {
    const g = atStage(3, 'exploration');
    g.progress.level = 10;
    g.twelve = { revealed: new Set(['griffin']), taken: ['griffin'] };
    expect(isFeatureUnlocked(g, 'world_story')).toBe(true);
    expect(isFeatureUnlocked(g, 'breakout')).toBe(false);
    expect(isChronicleTabUnlocked('seals', g)).toBe(false);
    expect(isQuestUnlocked('the_twelve', g)).toBe(false);
    g.progress.level = 1000;
    expect(isFeatureUnlocked(g, 'breakout')).toBe(false);
    g.story.done = true;
    expect(isFeatureUnlocked(g, 'breakout')).toBe(true);
    expect(isChronicleTabUnlocked('seals', g)).toBe(true);
  });

  it('requires level 200 before Hesper reveals the seals and schedules Low Ember', () => {
    const g = atStage(11);
    g.progress.level = 199;
    g.story.talkedTo(hesper);
    expect(g.story.done).toBe(false);
    g.progress.level = 200;
    expect(g.story.talkedTo(hesper)).toHaveLength(14);
    expect(g.story.done).toBe(true);
    expect(g.disasters.next).toBe(55);
  });
});
