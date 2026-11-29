import { describe, it, expect } from 'vitest';
import { Game } from '../src/game/game.js';
import { meleeFoe } from '../src/game/melee.js';

const newGame = () => {
  const g = new Game({ seed: 1 });
  g.spawnTimer = g.golemTimer = g.wanderTimer = Infinity;
  g.time = 0.2; // midday
  return g;
};
const castlesOf = (g) => g.gen.settlementsNear(0, 0, 4000).filter((s) => s.kind === 'castle');
const castleOf = (g) => castlesOf(g).find((s) => g.territories.near(s.x, s.z, 600).some((t) => !t.sea));
// stand in the citadel yard so the garrison is loaded, then make the castle want the player
const roused = (stars) => {
  const g = newGame(), st = castleOf(g);
  Object.assign(g.player, { x: st.x + 0.5, z: st.z + 6.5, y: g.ground(st.x + 0.5, st.z + 6.5), vy: 0 });
  g.villagers.scan = 0; // look about now, not in a second's time
  g.villagers.tick(0.1);
  g.law.offend(st, stars);
  return { g, st };
};
const standBy = (g, v) => Object.assign(g.player, { x: v.x + 1.2, z: v.z, y: g.ground(v.x + 1.2, v.z), vy: 0 });

// The click-to-attack target picker (main.js pickFoe) had no test: these lock in that a hostile
// soldier under the cursor, within arm's reach, is the one a melee swing hits.
describe('melee target picking', () => {
  it('hits an adjacent hostile king, and the blow damages it', () => {
    const { g } = roused(4); // four stars: the king joins the hunt
    const king = g.villagers.list.find((v) => v.rank === 'king');
    expect(g.law.hostile(king)).toBe(true);
    standBy(g, king);
    const foe = meleeFoe(g, { px: king.x, pz: king.z });
    expect(foe?.soldier).toBe(king);
    const hp = king.hp;
    g.strikeSoldier(foe.soldier);
    expect(king.hp).toBeLessThan(hp);
  });

  it('hits an adjacent hostile soldier', () => {
    const { g } = roused(1); // one star: soldiers and archers come after the player
    const soldier = g.villagers.list.find((v) => g.law.hostile(v) && !v.archer);
    standBy(g, soldier);
    const foe = meleeFoe(g, { px: soldier.x, pz: soldier.z });
    expect(foe?.soldier).toBe(soldier);
  });

  it('leaves the king alone while the castle is at peace', () => {
    const { g } = roused(0); // no stars: nobody is hostile
    const king = g.villagers.list.find((v) => v.rank === 'king');
    standBy(g, king);
    expect(meleeFoe(g, { px: king.x, pz: king.z })).toBe(null);
  });

  it('leaves the king alone out of melee reach, even when hostile', () => {
    const { g } = roused(4);
    const king = g.villagers.list.find((v) => v.rank === 'king');
    // player and cursor both far from the king
    expect(meleeFoe(g, { px: king.x + 10, pz: king.z + 10 })).not.toBe(king);
  });

  it('hits a hostile soldier beside the player even with no tile aimed at', () => {
    const { g } = roused(1);
    const soldier = g.villagers.list.find((v) => g.law.hostile(v) && !v.archer);
    standBy(g, soldier);
    const foe = meleeFoe(g, null); // cursor on the sky: the one right next to the player still counts
    expect(foe?.soldier).toBe(soldier);
  });
});