import { describe, it, expect } from 'vitest';
import { Game, COMBAT_HOLD } from '../../src/game/simulation/game.js';

const newGame = () => {
  const g = new Game({ seed: 1 });
  g.spawnTimer = g.golemTimer = g.wanderTimer = g.denizenTimer = Infinity;
  g.time = 0.2; // midday
  return g;
};
const beside = (g, dx = 1.5) => [g.player.x + dx, g.player.z];
const golemBy = (g) => g.spawnEnemy(...beside(g), 'golem');
// the game's own clock, a little at a time, with nothing left about to start a new fight
const waitOut = (g, seconds) => {
  for (let t = 0; t < seconds; t += 0.25) g.tick(0.25);
};

// Combat mode switches itself on when the player trades blows with a creature, a soldier or an animal
// being hunted, and off again once the fighting stops. The view hides the creature's details card
// while it is on (main.js setWorldHover), so the card never covers a fight.
describe('combat mode', () => {
  it('is off in a fresh world', () => {
    expect(newGame().inCombat).toBe(false);
  });

  it('starts with a blow on a creature, and ends a while after the last one', () => {
    const g = newGame(), e = golemBy(g);
    g.attack(e);
    expect(g.inCombat).toBe(true);
    g.enemies.length = 0; // gone: nothing left to fight
    waitOut(g, COMBAT_HOLD - 1);
    expect(g.inCombat).toBe(true);
    waitOut(g, 1.5);
    expect(g.inCombat).toBe(false);
  });

  it('every fresh blow keeps it going', () => {
    const g = newGame(), e = golemBy(g);
    e.hp = 1e6;
    g.attack(e);
    for (let i = 0; i < 4; i++) {
      g.combatTimer -= COMBAT_HOLD - 1; // most of the hold run down by the clock
      g.attack(e);
    }
    expect(g.combatTimer).toBe(COMBAT_HOLD);
  });

  it('starts when a creature strikes the player, even when the blow is dodged or turned aside', () => {
    const g = newGame(), e = golemBy(g);
    g.hurt(1, e);
    expect(g.inCombat).toBe(true);
    const h = newGame(), f = golemBy(h);
    h.actives.dash = { t: 0.2 }; // mid-dash: the blow passes through
    const health = h.player.health;
    h.hurt(1, f);
    expect(h.player.health).toBe(health);
    expect(h.inCombat).toBe(true);
  });

  it('starts when an animal is hunted, by blow or by arrow', () => {
    const g = newGame();
    g.wildlife.hit(g.wildlife.spawn('boar', ...beside(g)));
    expect(g.inCombat).toBe(true);
    const h = newGame();
    h.wildlife.hit(h.wildlife.spawn('deer', ...beside(h)), 1, false); // an arrow's
    expect(h.inCombat).toBe(true);
  });

  it('starts when a soldier of a castle strikes the player, or is struck', () => {
    const g = newGame(), soldier = { x: g.player.x + 1, z: g.player.z };
    g.hurt(1, { x: soldier.x, z: soldier.z, soldier });
    expect(g.inCombat).toBe(true);
  });

  it('does not start from a fall, lava or the weather', () => {
    const g = newGame();
    g.hurt(1); // a fall, lava: no one did it
    g.hurt(1, null, false); // a hard landing in a vehicle
    expect(g.inCombat).toBe(false);
  });

  it('tells the view when it starts and when it ends', () => {
    const g = newGame(), e = golemBy(g), seen = [];
    g.on((type, data) => type === 'combat' && seen.push(data.on));
    g.attack(e);
    g.attack(e);
    g.enemies.length = 0;
    waitOut(g, COMBAT_HOLD + 0.5);
    expect(seen).toEqual([true, false]);
  });

  it('is not saved: a world loads at peace', () => {
    const g = newGame();
    g.attack(golemBy(g));
    const copy = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(copy.inCombat).toBe(false);
  });
});
