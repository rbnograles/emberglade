import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import {
  MAX_RAID_BREAKS,
  CRUMBLE_DAYS,
  RAID_DUSK,
} from '../../src/game/simulation/raids.js';
import { CrumbleCutscene, CRUMBLE_ACTS, CUTSCENE_DURATION } from '../../src/ui/story/crumble-cutscene.js';

/**
 * Helper to create a deterministic Game instance with random enemy timers silenced
 * so raid behavior can be tested in isolation.
 *
 * @returns {Game} Configured test game instance.
 */
const newGame = () => {
  const g = new Game({ seed: 1 });
  g.spawnTimer = g.golemTimer = g.wanderTimer = g.denizenTimer = Infinity;
  g.time = 0.2;
  return g;
};

describe('creature raids and world crumble', () => {
  it('warns and starts a creature raid at dusk, and rewards the player when repelled', () => {
    const g = newGame();
    const events = [];
    g.on((type, data) => events.push({ type, data }));

    const coming = g.raids.warn();
    expect(coming).toBeTruthy();
    expect(g.raids.hudLine()?.who).toBe('Raid Warning');

    g.day = coming.day;
    g.time = RAID_DUSK;
    g.raids.tick(0.1);

    expect(g.raids.current).toBeTruthy();
    const raiders = g.enemies.filter((e) => e.raid);
    expect(raiders.length).toBeGreaterThan(0);
    expect(g.raids.hudLine()?.who).toBe('Creature Raid');

    const coinsBefore = g.inv.count('coin');
    // Defeat all raiders
    for (const r of raiders) g.removeEnemy(r);
    g.raids.tick(0.1);

    expect(g.raids.current).toBeNull();
    expect(g.raids.breaks).toBe(0);
    expect(g.inv.count('coin')).toBeGreaterThan(coinsBefore);
    expect(events.some((e) => e.type === 'raid' && e.data.state === 'defended')).toBe(true);
  });

  it('ends a wave the player fails to repel without counting it toward the world\'s end', () => {
    const g = newGame();
    const events = [];
    g.on((type, data) => events.push({ type, data }));
    g.raids.start();
    expect(g.raids.current).toBeTruthy();

    // Fast-forward past raid duration without defeating raiders
    g.raids.tick(g.raids.current.duration + 1);

    expect(g.raids.current).toBeNull();
    expect(g.enemies.some((e) => e.raid)).toBe(false);
    expect(g.raids.breaks).toBe(0);
    expect(events.some((e) => e.type === 'raid' && e.data.state === 'breached')).toBe(true);

    // slept through: the same
    g.raids.start();
    g.time = 0.6;
    g.sleep();
    expect(g.raids.current).toBeNull();
    expect(g.raids.breaks).toBe(0);
  });

  it('brings a wave\'s raiders back after a reload instead of calling it repelled', () => {
    const g = newGame();
    g.raids.start();
    const raiders = g.enemies.filter((e) => e.raid);
    g.removeEnemy(raiders[0]); // one down before the save
    const copy = new Game(JSON.parse(JSON.stringify(g.serialize())));
    copy.spawnTimer = copy.golemTimer = copy.wanderTimer = copy.denizenTimer = Infinity;
    const coins = copy.inv.count('coin');
    copy.raids.tick(0.1);
    expect(copy.raids.current).toBeTruthy();
    expect(copy.enemies.filter((e) => e.raid).length).toBe(raiders.length - 1);
    expect(copy.inv.count('coin')).toBe(coins);
  });

  it('counts only great creature raids that run out their days unstopped', () => {
    const g = newGame();
    g.raids.recordBreak(1, 'disaster');
    expect(g.raids.breaks).toBe(1);
    expect(g.raids.breaksLeft()).toBe(MAX_RAID_BREAKS - 1);
    expect(g.raids.crumbled).toBe(false);
    expect(g.raids.hudLine()?.state).toBe(`1/${MAX_RAID_BREAKS}`);
  });

  it('crumbles the world at 20 raid breaks, unleashes all creatures, and ends the game after 3 days', () => {
    const g = newGame();
    const events = [];
    g.on((type, data) => events.push({ type, data }));

    // Record 19 breaks — world should still hold
    for (let i = 0; i < MAX_RAID_BREAKS - 1; i++) {
      const triggered = g.raids.recordBreak(1, 'raid_breach');
      expect(triggered).toBe(false);
    }
    expect(g.raids.breaks).toBe(19);
    expect(g.raids.crumbled).toBe(false);

    // 20th break triggers world crumble
    const crumbledNow = g.raids.recordBreak(1, 'raid_breach');
    expect(crumbledNow).toBe(true);
    expect(g.raids.breaks).toBe(20);
    expect(g.raids.crumbled).toBe(true);
    expect(g.raids.crumbleDay).toBe(g.day);
    expect(g.raids.gameOverDay).toBe(g.day + CRUMBLE_DAYS);
    expect(g.raids.daysLeft()).toBe(CRUMBLE_DAYS);
    expect(g.isGameOver()).toBe(false);
    expect(events.some((e) => e.type === 'worldcrumble' && e.data.daysLeft === 3)).toBe(true);
    expect(g.raids.hudLine()?.who).toBe('WORLD CRUMBLING');

    // Day + 1: 2 days left
    g.startDay('natural');
    expect(g.raids.daysLeft()).toBe(2);
    expect(g.isGameOver()).toBe(false);

    // Day + 2: 1 day left
    g.startDay('natural');
    expect(g.raids.daysLeft()).toBe(1);
    expect(g.isGameOver()).toBe(false);

    // Day + 3: Game Over!
    g.startDay('natural');
    expect(g.raids.daysLeft()).toBe(0);
    expect(g.raids.gameOver).toBe(true);
    expect(g.isGameOver()).toBe(true);
    expect(events.some((e) => e.type === 'gameover' && e.data.reason === 'world_crumbled')).toBe(true);
    expect(g.raids.hudLine()?.state).toBe('GAME OVER');

    // Game tick should freeze once game over is reached
    const timeBefore = g.time;
    g.tick(5);
    expect(g.time).toBe(timeBefore);
  });

  it('unleashes territory creatures when the world crumbles so they do not burn in daylight', () => {
    const g = newGame();
    g.time = 0.25; // bright noon
    const t = g.territories.near(0, 0, 3000).find((x) => !x.sea);
    expect(t).toBeTruthy();

    const e = g.spawnEnemy(t.x, t.z, t.kind);
    e.home = t.key;

    g.raids.recordBreak(MAX_RAID_BREAKS, 'raid_breach');
    expect(e.unleashed).toBe(true);

    const hpBefore = e.hp;
    g.updateEnemies(1);
    // Unleashed creatures do not burn in daylight
    expect(e.hp).toBe(hpBefore);
  });

  it('persists raid breaks, crumble state, and gameOver across save/load serialization', () => {
    const g = newGame();
    g.raids.recordBreak(MAX_RAID_BREAKS, 'raid_breach');
    g.startDay('natural'); // 2 days left

    const saved = JSON.parse(JSON.stringify(g.serialize()));
    const restored = new Game(saved);

    expect(restored.raids.breaks).toBe(MAX_RAID_BREAKS);
    expect(restored.raids.crumbled).toBe(true);
    expect(restored.raids.crumbleDay).toBe(g.raids.crumbleDay);
    expect(restored.raids.gameOverDay).toBe(g.raids.gameOverDay);
    expect(restored.raids.daysLeft()).toBe(2);
    expect(restored.isGameOver()).toBe(false);
  });

  it('plays through all three screenplay acts with drastic audio and camera callbacks', () => {
    const sounds = [];
    const shakes = [];
    let ended = false;
    const cs = new CrumbleCutscene({
      playSfx: (name) => sounds.push(name),
      onCamera: (shake) => shakes.push(shake),
      onEnd: () => { ended = true; },
    });
    cs.active = true;
    cs.seedEffects();

    // Step across Act I, II, and III
    for (let t = 0; t < CUTSCENE_DURATION + 0.5; t += 0.5) {
      cs.update(0.5);
    }

    expect(CRUMBLE_ACTS.map((a) => a.sfx)).toEqual(['seal_break', 'roar', 'collapse']);
    expect(sounds).toContain('seal_break');
    expect(sounds).toContain('roar');
    expect(sounds).toContain('collapse');
    expect(shakes.length).toBeGreaterThan(10);
    expect(ended).toBe(true);
    expect(cs.active).toBe(false);
  });
});
