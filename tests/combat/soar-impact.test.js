import { describe, it, expect, vi } from 'vitest';
import { Game, SOAR_IMPACT, SONIC_BURST } from '../../src/game/simulation/game.js';
import { PlayerModel } from '../../src/render/characters/characters.js';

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
  it('leaves the ground and foliage whole, damages enemies, and emits shockwaves when booting up to soar', () => {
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
    expect(g.gen.tile(10, 10).h).toBe(4);
    expect(g.world.get(11, 10)?.t).toBe('tallgrass');
    expect(foe.hp).toBeLessThan(60);
    expect(impacts).toHaveLength(1);
    expect(impacts[0]).toMatchObject({ phase: 'takeoff', fire: true });
    expect(impacts[0].dented).toBe(0);
    expect(impacts[0].hit).toBeGreaterThanOrEqual(1);
    expect(tremors[0]).toMatchObject({ source: 'soar_impact', phase: 'takeoff' });
  });

  it('leaves the ground uncarved, scales shockwave damage with altitude, and lands feet squarely on the dent floor when descending', () => {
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
    expect(4 - g.gen.tile(10, 10).h).toBe(afterTakeoffDepth); // landing no longer cleaves the ground
    expect(impacts[0].dented).toBe(0);
    expect(g.player.y).toBeCloseTo(g.standY(g.player.x, g.player.z), 3);
    expect(strongFoe.hp).toBeLessThan(180);
    expect(strongFoe.stun).toBeGreaterThan(0);
  });

  it('supports double-tap Space drop-down slam in flight and tiered Shift Sonic Speed Boost up to 60s on Mythic', () => {
    const g = skyWorld();
    // Tier durations: Rare 10s, Epic 20s, Legendary 40s, Mythic 60s
    g.outfit = { id: 'wildwood_ranger', n: 1 };
    expect(g.flightSpec).toMatchObject({ unrestricted: false, sonicSeconds: 10, ceil: 18 });
    g.outfit = { id: 'stormglass_regalia', n: 1 };
    expect(g.flightSpec).toMatchObject({ unrestricted: false, sonicSeconds: 20, ceil: 32 });
    g.outfit = { id: 'sunkeeper_vestments', n: 1 };
    expect(g.flightSpec).toMatchObject({ unrestricted: true, sonicSeconds: 40, ceil: 64 });
    g.outfit = { id: 'skyfire_sovereign', n: 1 };
    expect(g.flightSpec).toMatchObject({ unrestricted: true, sonicSeconds: 60, ceil: 64 });

    // Takeoff by double-tapping Space (jump -> air press)
    g.physics(0.05, true, false, false);
    g.physics(0.05, false, false, false);
    g.physics(0.05, true, false, false);
    expect(g.soaring).toBe(true);
    expect(g.soarDropping).toBe(false);

    // Climbing higher and engaging Shift Sonic Speed Boost emits sonicboom and lasts up to 60s on Mythic
    const booms = [];
    g.on((type, data) => {
      if (type === 'sonicboom') booms.push(data);
    });
    for (let i = 0; i < 30; i++) g.physics(0.05, true, false, false);
    expect(g.player.y).toBeGreaterThan(12);

    g.physics(0.05, false, false, true);
    expect(g.sonicBoosting).toBe(true);
    expect(g.sonicSpeedScale).toBeGreaterThanOrEqual(3.1);
    expect(booms).toHaveLength(1);
    expect(booms[0].duration).toBe(60);

    // Sustaining boost drains from 60s -> ~0 after ~60s, never starving Mythic stamina
    const mythStam = g.player.stamina;
    for (let i = 0; i < 1200; i++) g.physics(0.05, false, false, true);
    expect(g.sonicBoosting).toBe(false);
    expect(g.player.stamina).toBe(mythStam);

    // Double-tapping Space in flight initiates rapid drop-down crater slam
    g.physics(0.05, false, false, false); // ensure Space released
    g.physics(0.05, true, false, false); // tap 1
    g.physics(0.05, false, false, false);
    g.physics(0.05, true, false, false); // tap 2 -> drop slam!
    expect(g.soarDropping).toBe(true);

    const foe = { kind: 'brute', hp: 160, maxHp: 160, x: 12.2, y: 4, z: 10.5, vx: 0, vz: 0 };
    g.enemies.push(foe);
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    for (let i = 0; i < 60 && g.soaring; i++) g.physics(0.05, false, false, false);
    vi.restoreAllMocks();

    expect(g.soaring).toBe(false);
    expect(g.soarDropping).toBe(false);
    expect(g.player.y).toBeCloseTo(g.standY(g.player.x, g.player.z), 3);
    expect(foe.hp).toBeLessThan(160);
  });

  it('starts the same drop-slam from the touch Sky Dive button, even mid Sonic Boost, and ignores it on the ground', () => {
    const g = skyWorld();
    g.outfit = { id: 'skyfire_sovereign', n: 1 };
    g.soarDiveAsked = true;
    g.physics(0.05, false, false, false);
    expect(g.soaring).toBe(false);
    expect(g.soarDiveAsked).toBe(false); // not kept for later
    g.physics(0.05, true, false, false);
    g.physics(0.05, false, false, false);
    g.physics(0.05, true, false, false);
    expect(g.soaring).toBe(true);
    for (let i = 0; i < 30; i++) g.physics(0.05, true, false, false);
    g.physics(0.05, false, false, true);
    expect(g.sonicBoost.active).toBe(true);
    const dives = [];
    g.on((type) => { if (type === 'soardive') dives.push(type); });
    g.soarDiveAsked = true;
    g.physics(0.05, false, false, true);
    expect(g.soarDropping).toBe(true);
    expect(g.sonicBoost.active).toBe(false);
    expect(dives).toHaveLength(1);
  });

  it('fires a Double Burst only when Space is tapped while a Sonic Boost already burns: two shockwaves and a passing surge', () => {
    const g = skyWorld();
    g.outfit = { id: 'skyfire_sovereign', n: 1 };
    g.physics(0.05, true, false, false);
    g.physics(0.05, false, false, false);
    g.physics(0.05, true, false, false);
    for (let i = 0; i < 20; i++) g.physics(0.05, true, false, false);
    expect(g.soaring).toBe(true);
    const booms = [];
    g.on((type, data) => {
      if (type === 'sonicboom') booms.push(data);
    });
    const base = g.flightSpec.sonicMult;

    // lighting the boost is a plain boom, even with Space held as Shift goes down
    g.physics(0.05, true, false, true);
    expect(booms).toHaveLength(1);
    expect(booms[0]).toMatchObject({ burst: 0, zoomForward: false });
    expect(g.sonicBurst).toBeNull();
    // a tap of Space while the boost burns lights the burst and marks the camera lunge, without arming the drop slam
    g.physics(0.05, false, false, true);
    g.physics(0.05, true, false, true);
    expect(booms).toHaveLength(2);
    expect(booms[1]).toMatchObject({ burst: 1, zoomForward: true });
    expect(g.spaceTapTimer).toBe(0);
    // the second, wider shockwave follows a moment later, and the boost surges past its usual speed
    for (let t = 0; t < SONIC_BURST.gap + 0.1; t += 0.05) g.physics(0.05, false, false, true);
    expect(booms).toHaveLength(3);
    expect(booms[2]).toMatchObject({ burst: 2, zoomForward: false });
    expect(booms[2].radius).toBeGreaterThan(booms[1].radius);
    expect(g.sonicSpeedScale).toBeGreaterThan(base * 1.5);
    expect(g.soarDropping).toBe(false);
    // then it eases off back to the plain boost
    for (let t = 0; t < SONIC_BURST.seconds; t += 0.05) g.physics(0.05, false, false, true);
    expect(g.sonicBurst).toBeNull();
    expect(g.sonicSpeedScale).toBeCloseTo(base, 5);
    expect(booms).toHaveLength(3);

    // with no boost burning, a tap of Space is no burst
    g.physics(0.05, false, false, false);
    for (let i = 0; i < 20; i++) g.physics(0.05, false, false, false);
    g.physics(0.05, true, false, false);
    expect(booms).toHaveLength(3);
    expect(g.sonicBurst).toBeNull();
    expect(g.soaring).toBe(true);
  });

  it('squeezes the ring at the feet and flares the wings open through a Double Burst', () => {
    const model = new PlayerModel();
    model.soaring = true;
    for (let i = 0; i < 30; i++) model.update(0.05, true, 9, false, i * 0.05, false);
    expect(model.wings.visible).toBe(true);
    expect(model.wingOpen).toBeGreaterThan(0.95);
    expect(model.burstRing.visible).toBe(false);
    model.sonicBoosting = true;
    for (let t = 0; t < 0.6; t += 0.05) {
      model.sonicBurstT = t;
      model.update(0.05, true, 9, false, t, false);
    }
    expect(model.burstRing.visible).toBe(true);
    expect(model.burstSqueeze).toBeGreaterThan(0.8);
    expect(model.wingOpen).toBeGreaterThan(1.05); // flung wide by the second shockwave
    // landing folds the wings away
    model.sonicBurstT = null;
    model.sonicBoosting = false;
    model.soaring = false;
    for (let i = 0; i < 40; i++) model.update(0.05, false, 0, false, i * 0.05, false);
    expect(model.wings.visible).toBe(false);
    expect(model.burstRing.visible).toBe(false);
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

  it('poses descending and soaring-drop characters upright in a heroic drop stance rather than lying flat', () => {
    const model = new PlayerModel();
    expect(model.sonicConeFx).toBeUndefined();
    model.soaring = true;
    model.soarDropping = true;
    model.descending = true;
    model.update(0.25, false, 9, false, 1.0, false);

    expect(model.group.rotation.x).toBeGreaterThan(0);
    expect(model.group.rotation.x).toBeLessThan(0.35);
    expect(model.legL.rotation.x).toBeLessThan(-0.4);
    expect(model.legR.rotation.x).toBeGreaterThan(0.15);
    expect(model.armR.rotation.x).toBeLessThan(-0.5);

    // high in a sky dive they go head-first, and turn upright into that stance as the ground nears
    const diver = new PlayerModel();
    diver.soaring = diver.soarDropping = diver.descending = diver.soarDive = true;
    for (let i = 0; i < 20; i++) diver.update(0.05, false, 9, false, 1.0, false);
    expect(diver.group.rotation.x).toBeGreaterThan(2);
    diver.soarDive = false;
    for (let i = 0; i < 20; i++) diver.update(0.05, false, 9, false, 1.0, false);
    expect(diver.group.rotation.x).toBeLessThan(0.35);
  });

  it('supports crater-free graceful descent with gentle wing posture and softland event', () => {
    const g = skyWorld();
    g.outfit = { id: 'skyfire_sovereign', n: 1 };
    const foe = { kind: 'brute', hp: 160, maxHp: 160, x: 12.2, y: 4, z: 10.5, vx: 0, vz: 0 };

    // Jump & soar away, then place an untouched landing site & bystander
    g.physics(0.05, true, false, false, false);
    g.physics(0.05, false, false, false, false);
    g.physics(0.05, true, false, false, false);
    for (let i = 0; i < 20; i++) g.physics(0.05, true, false, false, false);
    g.player.x = 22.5;
    g.player.z = 22.5;
    foe.x = 22.8;
    foe.z = 22.5;
    g.enemies.push(foe);

    const impacts = [];
    const softlands = [];
    g.on((type, data) => {
      if (type === 'soarimpact') impacts.push(data);
      if (type === 'softland') softlands.push(data);
    });

    // Descend gracefully with gentle=true: should never carve a crater or harm nearby entities
    g.physics(0.05, false, false, false, true);
    expect(g.gracefulDescending).toBe(true);
    for (let i = 0; i < 120 && g.soaring; i++) g.physics(0.05, false, false, false, true);

    expect(g.soaring).toBe(false);
    expect(g.gracefulDescending).toBe(false);
    expect(impacts).toHaveLength(0);
    expect(softlands).toHaveLength(1);
    expect(g.gen.tile(22, 22).h).toBe(4);
    expect(foe.hp).toBe(160);

    const model = new PlayerModel();
    model.soaring = true;
    model.gracefulDescending = true;
    model.update(0.25, false, 4, false, 1.0, false);
    expect(model.group.rotation.x).toBeGreaterThan(0);
    expect(model.group.rotation.x).toBeLessThan(0.25);
  });

  it('respawns Hero Descent takeoff-shattered craters after half a game day (0.5d) and preserves save/manual-edit state', () => {
    const g = skyWorld();
    g.day = 2;
    g.time = 0.25;

    g.carveCrater(g.player.x, g.player.z, 3.2, 1.1, { shatterAt: g.day + g.time + 0.5 });
    expect(g.gen.tile(10, 10).h).toBeLessThan(4);
    expect(g.shatteredGround.size).toBeGreaterThan(0);

    // Manually mining a shattered tile claims it as player-edited so crater repair will not overwrite it.
    g.shatteredGround.delete('9,10');
    const manualGround = { ...g.gen.tile(9, 10), h: 2.5 };
    g.gen.setGround(9, 10, manualGround);

    // Round-trip save before 0.5 day elapses: crater stays dented until 0.5 days have passed
    const reloaded = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(reloaded.shatteredGround.size).toBe(g.shatteredGround.size);
    expect(reloaded.gen.ground.has('10,10')).toBe(true);

    // Advance clock past +0.49 days -> still dented; pass +0.51 days -> restored!
    g.time = 0.7;
    g.restoreShatteredGround();
    expect(g.gen.tile(10, 10).h).toBeLessThan(4);

    g.time = 0.76;
    g.tick(0.01);
    expect(g.gen.tile(10, 10).h).toBe(4);
    expect(g.shatteredGround.size).toBe(0);
    expect(g.gen.tile(9, 10).h).toBe(2.5);

    reloaded.time = 0.76;
    reloaded.tick(0.01);
    expect(reloaded.shatteredGround.size).toBe(0);
    expect(reloaded.gen.ground.has('10,10')).toBe(false);
    expect(reloaded.gen.tile(9, 10).h).toBe(2.5);
  });

  it('strikes enemies FIRST upon mid-air drop-from-flight collision and blocks all player damage during drop', () => {
    const g = skyWorld();
    g.outfit = { id: 'skyfire_sovereign', n: 1 };
    const startHp = g.player.health;

    // Soar upward high, trigger double-tap Space drop slam directly above a foe
    g.physics(0.05, true, false, false);
    g.physics(0.05, false, false, false);
    g.physics(0.05, true, false, false);
    for (let i = 0; i < 40; i++) g.physics(0.05, true, false, false);
    expect(g.player.y).toBeGreaterThan(14);

    const foe = { kind: 'brute', hp: 500, maxHp: 500, x: g.player.x, y: 10, z: g.player.z, vx: 0, vz: 0 };
    g.enemies.push(foe);
    const collisions = [];
    g.on((type, data) => { if (type === 'soardropcollision') collisions.push(data); });

    g.physics(0.05, false, false, false);
    g.physics(0.05, true, false, false);
    g.physics(0.05, false, false, false);
    g.physics(0.05, true, false, false);
    expect(g.soarDropping).toBe(true);

    // Any enemy attack on the diving player deals zero damage while soarDropping
    g.hurt(25, foe);
    expect(g.player.health).toBe(startHp);

    // Plunge through mid-air enemy: deals collision damage FIRST before ground landing
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    for (let i = 0; i < 15 && g.soarDropping; i++) {
      g.physics(0.05, false, false, false);
    }
    vi.restoreAllMocks();
    expect(collisions.length).toBeGreaterThanOrEqual(1);
    expect(foe.hp).toBeLessThan(500);

    // Touchdown also grants brief drop-landing immunity
    while (g.soaring) g.physics(0.05, false, false, false);
    g.hurt(25, foe);
    expect(g.player.health).toBe(startHp);
  });
});
