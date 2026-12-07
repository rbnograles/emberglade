import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { ITEMS } from '../../src/game/equipment/items.js';
import { RECIPES } from '../../src/game/equipment/crafting.js';
import { KATANA_ITEMS, katanaStrike } from '../../src/game/equipment/katanas.js';
import { weaponClassOf } from '../../src/game/equipment/weapons.js';

const quiet = () => {
  const g = new Game({ seed: 1 });
  g.spawnTimer = g.golemTimer = g.wanderTimer = g.seaTimer = g.denizenTimer = g.regionalTimer = g.caveTimer = Infinity;
  for (const e of [...g.enemies]) g.removeEnemy(e);
  g.time = 0.3;
  return g;
};
// one foe to strike and a row of others, each within a jump of the last
const lineUp = (g, n) => {
  const p = g.player;
  return Array.from({ length: n }, (_, i) => {
    const e = g.spawnEnemy(p.x + 2 + i * 2.5, p.z, 'golem');
    e.hp = e.maxHp = 1e6;
    return e;
  });
};
const lightning = (g) => {
  const out = [];
  g.on((type, d) => { if (type === 'lightning') out.push(d); });
  return out;
};

describe('the lightning katanas', () => {
  it('are craftable swords with their own lightning', () => {
    for (const id of Object.keys(KATANA_ITEMS)) {
      expect(ITEMS[id]?.weapon).toBeGreaterThan(0);
      expect(RECIPES.some((r) => r.out === id)).toBe(true);
      expect(weaponClassOf(id, ITEMS[id])).toBe('sword');
    }
  });

  it('jump on to as many foes as the blade allows', () => {
    const g = quiet(), [first, ...rest] = lineUp(g, 5);
    const spark = katanaStrike(g, first, 10, ITEMS.sparkreed_katana);
    expect(spark.struck).toBe(1);
    const storm = katanaStrike(g, first, 10, ITEMS.stormline_katana);
    expect(storm.struck).toBe(3);
    expect(rest[0].hp).toBeLessThan(1e6);
  });

  it('turn black and reach further in Armament Will, and Nightbolt calls the sky down every blow', () => {
    const g = quiet(), [first] = lineUp(g, 3);
    const seen = lightning(g);
    expect(katanaStrike(g, first, 10, ITEMS.nightbolt_katana).sky).toBe(false); // first blow in a row
    g.actives.addBuff('armament_haki', 10, {});
    const hit = katanaStrike(g, first, 10, ITEMS.nightbolt_katana);
    expect(hit.will).toBe(true);
    expect(hit.sky).toBe(true);
    expect(seen.some((d) => d.look === 'willsky')).toBe(true);
  });

  it('strike from the game\'s own melee blow', () => {
    const g = quiet(), [first, second] = lineUp(g, 2);
    g.inv.slots[0] = { id: 'stormline_katana', n: 1 };
    g.selected = 0;
    g.attack(first);
    expect(second.hp).toBeLessThan(1e6);
  });
});
