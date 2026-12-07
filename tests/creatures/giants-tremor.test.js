import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import {
  TREMOR_STEP_INTERVAL,
  TREMOR_RANGE,
  giantStep,
  giantClear,
  giantTremorIntensity,
  giantAttackBreakLandscape,
  shouldGroundShake,
} from '../../src/game/creatures/giants.js';

/**
 * Creates an isolated Game instance with ambient random spawns disabled for deterministic giant tests.
 *
 * How: Instantiates `Game({ seed: 1 })` and sets spawn timers to `Infinity`.
 * Why: Prevents unrelated night/golem/wanderer spawns from interfering with giant movement and combat assertions.
 * Benefits: Keeps tests fast, deterministic, and focused on giant tremor and landscape-breaking behaviour.
 *
 * @returns {Game} Configured game instance.
 */
const newGame = () => {
  const g = new Game({ seed: 1 });
  g.spawnTimer = g.golemTimer = g.wanderTimer = g.denizenTimer = Infinity;
  g.time = 0.2;
  return g;
};

/**
 * Finds a flat, open land tile near `(0, 0)` that is not water, lava, ice, or a settlement.
 *
 * How: Scans a small spiral/grid around `(0, 0)` checking `!g.sparedGround(x, z)` and `!t.water && !t.lava`.
 * Why: Ensures giant movement and crater tests run on valid modifiable natural terrain.
 * Benefits: Avoids flaky failures from starting on water or protected settlement tiles.
 *
 * @param {Game} g - Active game instance.
 * @returns {{ x: number, z: number }} Tile coordinates.
 */
const findOpenLand = (g) => {
  for (let tz = 30; tz <= 150; tz += 2) {
    for (let tx = 30; tx <= 150; tx += 2) {
      const t = g.gen.tile(tx, tz);
      const adj = g.gen.tile(tx - 1, tz);
      const nearWater = [
        [1, 0], [-1, 0], [0, 1], [0, -1],
      ].some(([ox, oz]) => g.gen.tile(tx + ox, tz + oz).water);
      if (
        !t.water && !t.lava && !t.ice && !nearWater &&
        !g.sparedGround(tx, tz) && t.h >= 1 &&
        Math.abs(adj.h - t.h) <= 0.5 && !adj.water &&
        giantClear(g, tx + 0.5, tz + 0.5, 1.4) &&
        giantClear(g, tx - 0.5, tz + 0.5, 1.4)
      ) {
        return { x: tx + 0.5, z: tz + 0.5 };
      }
    }
  }
  throw new Error('Could not find open land tile for giant test');
};

describe('giant walking tremors and landscape-breaking attacks', () => {
  it('emits footstep tremors as a giant walks near the player and stops when stationary or out of range', () => {
    const g = newGame();
    const spot = findOpenLand(g);
    g.player.x = spot.x + 6;
    g.player.z = spot.z;
    g.player.y = g.ground(g.player.x, g.player.z);

    const tremors = [];
    g.on((type, data) => {
      if (type === 'tremor') tremors.push(data);
    });

    const giant = g.spawnEnemy(spot.x, spot.z, 'jotun');
    giant.stepTimer = 0.05;

    // Walking step triggers a giant footstep tremor once the stride timer elapses.
    const moved = giantStep(g, giant, 1, 0, 0.2, 0.1);
    expect(moved).toBe(true);
    expect(tremors.length).toBe(1);
    expect(tremors[0].source).toBe('giant');
    expect(tremors[0].kind).toBe('jotun');
    expect(tremors[0].intensity).toBeGreaterThan(0);

    // Moving the player beyond TREMOR_RANGE suppresses tremors.
    g.player.x = giant.x + TREMOR_RANGE + 10;
    giant.stepTimer = 0.01;
    giantStep(g, giant, 1, 0, 0.2, TREMOR_STEP_INTERVAL);
    expect(tremors.length).toBe(1);
  });

  it('scales tremor intensity down with distance and up with creature size', () => {
    const nearJotun = giantTremorIntensity({ kind: 'jotun' }, 4);
    const farJotun = giantTremorIntensity({ kind: 'jotun' }, 30);
    const outOfRange = giantTremorIntensity({ kind: 'jotun' }, TREMOR_RANGE + 1);
    const nearCyclops = giantTremorIntensity({ kind: 'cyclops' }, 4);

    expect(nearJotun).toBeGreaterThan(farJotun);
    expect(farJotun).toBeGreaterThan(0);
    expect(outOfRange).toBe(0);
    expect(nearJotun).toBeGreaterThanOrEqual(nearCyclops);
  });

  it('flattens wild growth and emits attack tremors on melee without carving terrain height', () => {
    const g = newGame();
    const spot = findOpenLand(g);
    const tx = Math.floor(spot.x), tz = Math.floor(spot.z);
    const beforeH = g.gen.tile(tx, tz).h;

    // Place a wild tree on the adjacent tile inside the impact radius so we verify wild growth is crushed.
    g.world.set(tx + 1, tz, { t: 'tree_oak' });
    expect(g.world.get(tx + 1, tz)?.t).toBe('tree_oak');

    g.player.x = spot.x;
    g.player.z = spot.z;
    g.player.y = beforeH;
    g.rules.enemyDamage = 0;

    const tremors = [];
    g.on((type, data) => {
      if (type === 'tremor') tremors.push(data);
    });

    const giant = g.spawnEnemy(spot.x - 1.5, spot.z, 'jotun');
    giant.y = beforeH;
    giant.cool = 0;
    g.rules.enemyDamage = 0;

    g.updateEnemies(0.05);

    const afterH = g.gen.tile(tx, tz).h;
    expect(afterH).toBe(beforeH);
    expect(g.world.get(tx + 1, tz)).toBeFalsy();
    expect(tremors.some((t) => t.source === 'giant_attack')).toBe(true);
  });

  it('spares settlements and placed structures when attacking', () => {
    const g = newGame();
    const spot = findOpenLand(g);
    const tx = Math.floor(spot.x), tz = Math.floor(spot.z);
    const beforeH = g.gen.tile(tx, tz).h;

    // Place a player-owned chest on the tile; it remains intact.
    g.world.set(tx, tz, { t: 'chest', placed: true, items: [] });
    g.player.x = spot.x;
    g.player.z = spot.z;
    g.player.y = beforeH;
    g.rules.enemyDamage = 0;

    const giant = { kind: 'jotun', x: spot.x - 1, y: beforeH, z: spot.z };
    giantAttackBreakLandscape(g, giant, spot.x, beforeH, spot.z);

    expect(g.gen.tile(tx, tz).h).toBe(beforeH);
    expect(g.world.get(tx, tz)?.t).toBe('chest');
  });

  it('emits attack tremors without carving terrain when a ranged giant projectile impacts', () => {
    const g = newGame();
    const spot = findOpenLand(g);
    const tx = Math.floor(spot.x), tz = Math.floor(spot.z);
    const beforeH = g.gen.tile(tx, tz).h;

    g.player.x = spot.x;
    g.player.z = spot.z;
    g.player.y = beforeH;
    g.rules.enemyDamage = 0;

    const tremors = [];
    g.on((type, data) => {
      if (type === 'tremor') tremors.push(data);
    });

    const dragon = g.spawnEnemy(spot.x - 6, spot.z, 'dragon');
    g.projectiles.push({
      x: spot.x,
      y: beforeH + 0.5,
      z: spot.z,
      vx: 1,
      vy: -1,
      vz: 0,
      life: 1,
      damage: 5,
      shot: 'fire',
      src: 'dragon',
      by: dragon,
    });

    g.updateProjectiles(0.05);

    expect(g.gen.tile(tx, tz).h).toBe(beforeH);
    expect(tremors.some((t) => t.source === 'giant_attack')).toBe(true);
  });

  it('does not break landscape when a non-giant enemy attacks', () => {
    const g = newGame();
    const spot = findOpenLand(g);
    const tx = Math.floor(spot.x), tz = Math.floor(spot.z);
    const beforeH = g.gen.tile(tx, tz).h;

    g.player.x = spot.x;
    g.player.z = spot.z;
    g.player.y = beforeH;
    g.rules.enemyDamage = 0;

    const tremors = [];
    g.on((type, data) => {
      if (type === 'tremor') tremors.push(data);
    });

    const imp = g.spawnEnemy(spot.x - 0.5, spot.z, 'gloomling');
    imp.y = beforeH;
    imp.cool = 0;

    g.updateEnemies(0.05);

    expect(g.gen.tile(tx, tz).h).toBe(beforeH);
    expect(tremors.length).toBe(0);
  });

  it('suppresses ground shake when player is airborne while still emitting stomp events for sound', () => {
    const g = newGame();
    const spot = findOpenLand(g);
    const groundY = g.ground(spot.x + 5, spot.z);

    // Grounded player feels ground shake.
    g.player.x = spot.x + 5;
    g.player.z = spot.z;
    g.player.y = groundY;
    expect(g.inAir).toBe(false);
    expect(shouldGroundShake(g)).toBe(true);

    const tremors = [];
    g.on((type, data) => {
      if (type === 'tremor') tremors.push(data);
    });

    const giant = g.spawnEnemy(spot.x, spot.z, 'jotun');
    giant.stepTimer = 0.05;
    giantStep(g, giant, 1, 0, 0.2, 0.1);
    expect(tremors.at(-1)?.source).toBe('giant');
    expect(tremors.at(-1)?.airborne).toBe(false);

    // Jumping/elevated in the air suppresses ground shake while keeping stomp tremor events.
    g.player.y = groundY + 4;
    expect(g.inAir).toBe(true);
    expect(shouldGroundShake(g)).toBe(false);
    giant.stepTimer = 0.05;
    giantStep(g, giant, 1, 0, 0.2, 0.1);
    expect(tremors.at(-1)?.source).toBe('giant');
    expect(tremors.at(-1)?.airborne).toBe(true);

    // Soaring / gliding / airborne aircraft all suppress ground shake.
    g.player.y = groundY;
    g.soaring = true;
    expect(g.inAir).toBe(true);
    expect(shouldGroundShake(g)).toBe(false);
    g.soaring = false;

    g.gliding = true;
    expect(g.inAir).toBe(true);
    expect(shouldGroundShake(g)).toBe(false);
    g.gliding = false;

    g.vehicles.push({ id: 901, kind: 'plane', x: g.player.x, z: g.player.z, y: groundY + 10, air: 2 });
    g.player.riding = 901;
    expect(g.inAir).toBe(true);
    expect(shouldGroundShake(g)).toBe(false);
  });
});
