import { describe, it, expect } from 'vitest';
import { Game, PLAYER_RADIUS } from '../../src/game/simulation/game.js';

/**
 * Creates a flat synthetic world with optional per-tile overrides for deterministic collider and
 * dash testing.
 *
 * How: Instantiates `Game` with silenced ambient spawns and replaces `gen.tile` with a clean map
 * defaulting to flat meadow at `h = 0`, placing the player centered at `(0.5, 0.5, 0)`.
 * Why: Isolates wall placement, depentration, doorway sliding, and dash elevation physics from
 * procedural terrain variation.
 * Benefits: Fast, deterministic, zero-flake test fixtures matching `tests/world/blocks.test.js`.
 *
 * @param {Record<string, object>} [tiles={}] - Map of `"x,z"` keys to partial tile overrides.
 * @returns {Game} Configured headless game instance.
 */
function flatWorld(tiles = {}) {
  const g = new Game({ seed: 1 });
  g.spawnTimer = g.golemTimer = g.wanderTimer = g.seaTimer = Infinity;
  g.gen.tile = (x, z) => ({ h: 0, bed: null, biome: 'meadow', frost: 0, heat: 0, water: false, lava: false, obj: null, ...(tiles[`${x},${z}`] ?? {}) });
  g.gen.object = () => null;
  g.gen.settlementAt = () => null;
  g.gen.settledCell = () => null;
  g.gen.floorAt = g.gen.roofAt = g.gen.upperAt = () => null;
  g.gen.campAt = () => false;
  g.gen.twelveAt = () => false;
  g.gen.dungeonAt = () => null;
  Object.assign(g.player, { x: 0.5, z: 0.5, y: 0, vy: 0, health: g.maxHealth, stamina: g.maxStamina, mana: g.maxMana });
  return g;
}

/**
 * Teaches Rank `rank` of Dash and refills mana/cooldowns so the skill can be cast immediately.
 *
 * How: Sets `progress.ranks` directly, restores full mana, and clears `actives.cool`.
 * Why: Keeps each dash test concise and focused on physics rather than leveling setup.
 * Benefits: Reusable helper for Rank 1–3 dash climb and vault tests.
 *
 * @param {Game} g - Game instance.
 * @param {number} [rank=1] - Dash rank (`1`, `2`, or `3`).
 * @returns {void}
 */
function teachDash(g, rank = 1) {
  g.progress.level = Math.max(g.progress.level, 50);
  g.progress.ranks.set('dash', rank);
  g.player.mana = g.maxMana;
  g.actives.cool = {};
}

/**
 * Advances simulation frames (`physics` + `actives.tick`) for `seconds` at step `dt`.
 *
 * How: Mirrors the real `main.js` loop order (`physics` then `actives.tick`) across `seconds`.
 * Why: Exercises the exact interaction between `Actives.dashStep()` and `Game.physics()` across
 * arbitrary frame rates (30fps, 60fps, 120fps).
 * Benefits: Catches frame-rate-sensitive gravity drops mid-vault.
 *
 * @param {Game} g - Game instance.
 * @param {number} seconds - Total simulated seconds.
 * @param {number} [dt=1 / 60] - Fixed timestep per frame.
 * @returns {void}
 */
function stepFrames(g, seconds, dt = 1 / 60) {
  for (let t = 0; t < seconds; t += dt) {
    g.physics(dt, false);
    g.actives.tick(dt);
  }
}

describe('wall colliders, safe placement, and unstuck recovery', () => {
  it('nudges the player cleanly clear when placing a wall beside their shoulder instead of trapping them', () => {
    const g = flatWorld();
    const p = g.player;
    g.inv.slots[0] = { id: 'wood_wall', n: 4 };
    g.selected = 0;
    // Stand in tile (0,0) with shoulder overlapping tile (1,0) (1.0 - 0.78 = 0.22 < PLAYER_RADIUS 0.47)
    Object.assign(p, { x: 0.78, z: 0.5, y: 0 });
    expect(g.canPlace(1, 0)).toBe(true);
    g.secondary(1, 0, true);
    expect(g.world.get(1, 0)?.t).toBe('wood_wall');
    expect(g.blocked(p.x, p.z, PLAYER_RADIUS)).toBe(false);
    expect(g.canEnter(p.x, p.z)).toBe(true);
    // Player can immediately walk away freely in any open direction
    const beforeX = p.x;
    g.move(-0.4, 0);
    expect(p.x).toBeLessThan(beforeX - 0.35);
    // And cannot walk forward through the wall
    g.move(1.5, 0);
    expect(p.x).toBeLessThanOrEqual(1 - PLAYER_RADIUS + 0.01);
  });

  it('refuses to place a wall on the player tile itself or when no clear push-out exists', () => {
    const g = flatWorld({ '-1,0': { h: 3 }, '0,-1': { h: 3 }, '0,1': { h: 3 } });
    const p = g.player;
    g.inv.slots[0] = { id: 'wood_wall', n: 2 };
    g.selected = 0;
    // Same tile is always forbidden
    expect(g.canPlace(0, 0)).toBe(false);
    // Standing tightly wedged with a solid boulder inside (0,0) and high rock on 3 sides leaves no clear push-out
    g.world.set(0, 0, { t: 'boulder' });
    Object.assign(p, { x: 0.85, z: 0.5, y: 0 });
    expect(g.canPlace(1, 0)).toBe(false);
  });

  it('never traps a player who closes a door while grazing the doorway edge', () => {
    const g = flatWorld();
    const p = g.player;
    g.world.set(1, 0, { t: 'door', placed: true, open: true, rotation: 1 });
    Object.assign(p, { x: 0.76, z: 0.5, y: 0 });
    expect(g.interact(1, 0)).toBe(true);
    expect(g.world.get(1, 0)?.open).toBe(false);
    expect(g.blocked(p.x, p.z, PLAYER_RADIUS)).toBe(false);
    expect(g.canEnter(p.x, p.z)).toBe(true);
  });

  it('lets an already-wedged player walk smoothly out of a wall without letting them walk deeper in', () => {
    const g = flatWorld();
    const p = g.player;
    g.world.set(1, 0, { t: 'wood_wall', placed: true });
    // Simulate a legacy/stuck state: wedged at x = 0.80 (distance 0.20 < PLAYER_RADIUS 0.47, and < 0.28 too)
    Object.assign(p, { x: 0.8, z: 0.5, y: 0 });
    expect(g.blocked(p.x, p.z, PLAYER_RADIUS)).toBe(true);
    // Attempting to walk deeper into the wall (+x) must stay blocked
    g.move(0.07, 0);
    expect(p.x).toBeCloseTo(0.8, 5);
    // Walking away (-x) in realistic 60fps steps (0.07/frame) must smoothly free the player
    for (let i = 0; i < 10; i++) g.move(-0.07, 0);
    expect(p.x).toBeLessThan(0.54);
    expect(g.blocked(p.x, p.z, PLAYER_RADIUS)).toBe(false);

    // Also verify recovery from the dead-zone (0.28..0.47) where old walkingOut froze completely
    Object.assign(p, { x: 0.65, z: 0.5, y: 0 });
    expect(g.blocked(p.x, p.z, 0.28)).toBe(false);
    expect(g.blocked(p.x, p.z, PLAYER_RADIUS)).toBe(true);
    for (let i = 0; i < 6; i++) g.move(-0.07, 0);
    expect(p.x).toBeLessThan(0.54);
    expect(g.blocked(p.x, p.z, PLAYER_RADIUS)).toBe(false);
  });

  it('guides the player smoothly through a 1-tile doorway without pixel-perfect alignment', () => {
    const g = flatWorld();
    const p = g.player;
    // Wall-door-wall row along x = 1: walls at (1,-1) and (1,1), open door at (1,0)
    g.world.set(1, -1, { t: 'wood_wall', placed: true });
    g.world.set(1, 0, { t: 'door', placed: true, open: true, rotation: 1 });
    g.world.set(1, 1, { t: 'wood_wall', placed: true });
    // Stand noticeably off-center (z = 0.35 instead of 0.50) and walk straight +x
    Object.assign(p, { x: 0.5, z: 0.35, y: 0 });
    for (let i = 0; i < 30; i++) g.move(0.07, 0);
    expect(p.x).toBeGreaterThan(2.0);
  });

  it('unsticks a player saved while overlapping a wall on load', () => {
    const base = new Game({ seed: 1 });
    const tx = Math.floor(base.player.x), tz = Math.floor(base.player.z);
    // Clear surrounding tiles on the real terrain and place a wall right beside the saved position
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) base.world.set(tx + dx, tz + dz, { t: 'empty' });
    base.world.set(tx + 1, tz, { t: 'wood_wall', placed: true });
    const save = JSON.parse(JSON.stringify(base.serialize()));
    save.player.x = tx + 0.78;
    save.player.z = tz + 0.5;
    const loaded = new Game(save);
    expect(loaded.blocked(loaded.player.x, loaded.player.z, PLAYER_RADIUS)).toBe(false);
    expect(loaded.canEnter(loaded.player.x, loaded.player.z)).toBe(true);
  });
});

describe('Dash wall vaulting and ground-layer elevation', () => {
  it('lifts the player from a lower ground layer onto a higher level (1, 2, and 4 tiles high)', () => {
    for (const height of [1, 2, 4]) {
      const tiles = {};
      for (let x = 1; x <= 8; x++) tiles[`${x},0`] = { h: height };
      const g = flatWorld(tiles);
      teachDash(g, 1); // Rank 1: dist 6, climb 4
      expect(g.actives.cast('dash', { x: 7, z: 0.5, dx: 1, dz: 0 })).toBe(true);
      stepFrames(g, 0.3, 1 / 60);
      expect(g.player.x).toBeGreaterThan(4.5);
      expect(g.player.y).toBeCloseTo(height, 2);
    }
  });

  it('climbs multi-step terraced ground layers smoothly in a single dash', () => {
    const tiles = {
      '1,0': { h: 1 }, '2,0': { h: 1 },
      '3,0': { h: 2 }, '4,0': { h: 2 },
      '5,0': { h: 3 }, '6,0': { h: 3 }, '7,0': { h: 3 },
    };
    const g = flatWorld(tiles);
    teachDash(g, 1);
    expect(g.actives.cast('dash', { x: 8, z: 0.5, dx: 1, dz: 0 })).toBe(true);
    stepFrames(g, 0.35, 1 / 60);
    expect(g.player.x).toBeGreaterThan(5.5);
    expect(g.player.y).toBeCloseTo(3, 2);
  });

  it('vaults cleanly over player-built walls (1-storey and 2-storey) at both 60fps and 120fps', () => {
    for (const dt of [1 / 60, 1 / 120]) {
      const g = flatWorld();
      g.world.set(1, 0, { t: 'wood_wall', placed: true });
      teachDash(g, 1);
      expect(g.actives.cast('dash', { x: 8, z: 0.5, dx: 1, dz: 0 })).toBe(true);
      stepFrames(g, 0.7, dt);
      expect(g.player.x).toBeGreaterThan(5.0);
      expect(g.player.y).toBeCloseTo(0, 2);
    }

    // 2-storey wall (height 3.0 <= Rank 1 climb 4)
    const g2 = flatWorld();
    g2.world.set(1, 0, { t: 'stone_wall', placed: true });
    g2.world.setAt(1, 0, 1, { t: 'stone_wall', placed: true });
    teachDash(g2, 1);
    expect(g2.actives.cast('dash', { x: 8, z: 0.5, dx: 1, dz: 0 })).toBe(true);
    stepFrames(g2, 0.7, 1 / 60);
    expect(g2.player.x).toBeGreaterThan(4.5);
  });

  it('frees a player wedged against a wall and vaults out of a 4-wall enclosure', () => {
    const g = flatWorld();
    for (const [tx, tz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      g.world.set(tx, tz, { t: 'wood_wall', placed: true });
    }
    // Even starting wedged into the east wall at x = 0.78, dashing east vaults straight over it
    Object.assign(g.player, { x: 0.78, z: 0.5, y: 0 });
    teachDash(g, 1);
    expect(g.actives.cast('dash', { x: 7, z: 0.5, dx: 1, dz: 0 })).toBe(true);
    stepFrames(g, 0.5, 1 / 60);
    expect(g.player.x).toBeGreaterThan(4.5);
    expect(g.blocked(g.player.x, g.player.z, PLAYER_RADIUS)).toBe(false);
  });

  it('respects the climb height cap and does not glitch upward on cliffs taller than dash.climb', () => {
    const tiles = {};
    for (let x = 1; x <= 6; x++) tiles[`${x},0`] = { h: 8 };
    const g = flatWorld(tiles);
    teachDash(g, 1); // climb 4 < 8
    expect(g.actives.cast('dash', { x: 7, z: 0.5, dx: 1, dz: 0 })).toBe(true);
    stepFrames(g, 0.35, 1 / 60);
    expect(g.player.x).toBeLessThan(1);
    expect(g.player.y).toBeCloseTo(0, 2);
  });
});
