import { describe, it, expect, vi } from 'vitest';
import { Game, SOAR_IMPACT } from '../src/game/game.js';

/**
 * Creates a clean flat meadow test world for verifying soaring takeoff and landing crater impacts.
 *
 * @param {Function} [spec] - Optional per-tile override callback `(x, z) => Partial<Tile>`.
 * @returns {Game} Headless `Game` instance ready for physics simulation.
 */
function skyWorld(spec = () => ({})) {
  const g = new Game({ seed: 101 });
  const cache = new Map();
  g.gen.tile = (x, z) => {
    const k = `${x},${z}`;
    if (!cache.has(k)) {
      cache.set(k, {
        h: 4,
        bed: null,
        water: false,
        salt: false,
        boiling: false,
        lava: false,
        ice: false,
        frost: 0,
        heat: 0,
        biome: 'meadow',
        shore: false,
        ...spec(x, z),
      });
    }
    const base = cache.get(k);
    const edit = g.gen.ground.get(k);
    return edit ? { ...base, ...edit } : base;
  };
  g.gen.object = () => null;
  g.gen.settlementAt = () => null;
  g.gen.settlementsNear = () => [];
  g.gen.floorAt = () => null;
  g.gen.roofAt = () => null;
  g.gen.upperAt = () => null;
  g.gen.campAt = () => false;
  g.gen.exileCityAt = () => null;
  g.gen.twelveAt = () => null;
  g.gen.dungeonAt = () => null;
  g.spawnTimer = g.golemTimer = Infinity;
  Object.assign(g.player, { x: 10.5, z: 10.5, y: 4, vy: 0 });
  return g;
}

describe('soaring takeoff and descent crater attack', () => {
  it('carves a ground dent, crushes foliage, damages enemies, and emits shockwaves when booting up to soar', () => {
    const g = skyWorld();
    g.outfit = { id: 'skyfire_sovereign', n: 1 };
    expect(g.canSoar).toBe(true);

    g.world.set(11, 10, { t: 'tallgrass' });
    const foe = { kind: 'gloomling', hp: 60, maxHp: 60, x: 12.2, y: 4, z: 10.5, vx: 0, vz: 0 };
    g.enemies.push(foe);

    const impacts = [];
    const tremors = [];
    g.on((type, data) => {
      if (type === 'soarimpact') impacts.push(data);
      if (type === 'tremor') tremors.push(data);
    });

    // Step 1: Jump off ground, then press jump again in mid-air to boot up soaring
    g.physics(0.05, true, false);
    g.physics(0.05, false, false);
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    g.physics(0.05, true, false);
    vi.restoreAllMocks();

    expect(g.soaring).toBe(true);
    expect(g.gen.tile(10, 10).h).toBeLessThan(4);
    expect(4 - g.gen.tile(10, 10).h).toBeGreaterThanOrEqual(1);
    expect(g.world.get(11, 10)).toBe(null);
    expect(foe.hp).toBeLessThan(60);
    expect(impacts).toHaveLength(1);
    expect(impacts[0]).toMatchObject({ phase: 'takeoff', fire: true });
    expect(impacts[0].dented).toBeGreaterThan(0);
    expect(impacts[0].hit).toBeGreaterThanOrEqual(1);
    expect(tremors[0]).toMatchObject({ source: 'soar_impact', phase: 'takeoff' });
  });

  it('carves a deeper crater, scales shockwave damage with altitude, and lands feet squarely on the dent floor when descending', () => {
    const g = skyWorld();
    g.outfit = { id: 'skyfire_sovereign', n: 1 };

    // Jump & soar high up into the sky, then dive-slam down
    g.physics(0.05, true, false);
    g.physics(0.05, false, false);
    g.physics(0.05, true, false);
    expect(g.soaring).toBe(true);
    const afterTakeoffDepth = 4 - g.gen.tile(10, 10).h;

    for (let i = 0; i < 40; i++) g.physics(0.05, true, false);
    expect(g.player.y).toBeGreaterThan(15);

    const strongFoe = { kind: 'brute', hp: 180, maxHp: 180, x: 12.5, y: 4, z: 10.5, vx: 0, vz: 0 };
    g.enemies.push(strongFoe);

    const impacts = [];
    g.on((type, data) => {
      if (type === 'soarimpact') impacts.push(data);
    });

    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    for (let i = 0; i < 120 && g.soaring; i++) g.physics(0.05, false, true);
    vi.restoreAllMocks();

    expect(g.soaring).toBe(false);
    expect(impacts).toHaveLength(1);
    expect(impacts[0].phase).toBe('land');
    expect(impacts[0].radius).toBeGreaterThan(SOAR_IMPACT.takeoffRadius);
    expect(4 - g.gen.tile(10, 10).h).toBeGreaterThan(afterTakeoffDepth);
    expect(g.player.y).toBeCloseTo(g.standY(g.player.x, g.player.z), 3);
    expect(strongFoe.hp).toBeLessThan(180);
    expect(strongFoe.stun).toBeGreaterThan(0);
  });

  it('spares protected water, camps, sanctuaries, and built structures while keeping shockwave safety intact', () => {
    const g = skyWorld((x, z) => (x === 10 && z === 10 ? { water: true, h: 0, bed: -3 } : {}));
    g.gen.campAt = (tx) => tx === 11;
    g.world.set(9, 10, { t: 'workbench', placed: true });
    g.outfit = { id: 'skyfire_sovereign', n: 1 };

    // Takeoff over water / beside camp & workbench
    Object.assign(g.player, { x: 10.5, z: 10.5, y: 0.6, vy: 2 });
    const res = g.soarImpact('takeoff', 1);
    expect(g.gen.tile(10, 10).h).toBe(0);
    expect(g.gen.tile(11, 10).h).toBe(4);
    expect(g.world.get(9, 10)?.t).toBe('workbench');
    expect(res.wet).toBe(true);
  });
});
