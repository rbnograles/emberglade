import { describe, it, expect } from 'vitest';

describe('harvest presentation', () => {
  it('uses a large leafy burst when a bush is destroyed', async () => {
    const effects = await import('../src/render/effects.js');
    const hitEffect = effects.hitEffect ?? (() => null);

    expect(hitEffect('bush', false)).toEqual({ color: 0x6cc257, cubes: 6, sparks: 4 });
    expect(hitEffect('bush', true)).toEqual({ color: 0x6cc257, cubes: 16, sparks: 10 });
  });

  it('labels tilling and restoring ground distinctly', async () => {
    const ui = await import('../src/ui/hud.js');
    const objectToolVerb = ui.objectToolVerb ?? (() => null);

    expect(objectToolVerb('hoe', null)).toBe('Till');
    expect(objectToolVerb('hoe', { t: 'soil', crop: -1 })).toBe('Restore ground');
    expect(objectToolVerb('hoe', { t: 'soil', crop: 0 })).toBe('Tool');
  });
});

describe('the touch button looks after hunger and thirst', () => {
  const game = ({ hunger = 5, thirst = 5, foodSlot = -1, source = null, held = null } = {}) => ({
    player: { hunger, thirst },
    held,
    foodSlot: () => foodSlot,
    drinkSource: () => source,
  });

  it('eats when food is held, or when hunger is getting low and there is food', async () => {
    const { needAction } = await import('../src/ui/touch-actions.js');
    expect(needAction(game({ hunger: 9, held: { id: 'berries' }, foodSlot: 0 }))).toBe('eat');
    expect(needAction(game({ hunger: 5, foodSlot: 12 }))).toBe('eat');
    expect(needAction(game({ hunger: 8, foodSlot: 12 }))).toBe(null); // not pressing yet, and nothing held
    expect(needAction(game({ hunger: 10, held: { id: 'berries' }, foodSlot: 0 }))).toBe(null); // full
    expect(needAction(game({ hunger: 2 }))).toBe(null); // nothing to eat
  });

  it('drinks at fresh water, from a held flask, or when thirst is getting low', async () => {
    const { needAction } = await import('../src/ui/touch-actions.js');
    expect(needAction(game({ thirst: 9, source: 'pond' }))).toBe('drink');
    expect(needAction(game({ thirst: 9, source: 'flask', held: { id: 'flask' } }))).toBe('drink');
    expect(needAction(game({ thirst: 5, source: 'flask' }))).toBe('drink');
    expect(needAction(game({ thirst: 8, source: 'flask' }))).toBe(null);
    expect(needAction(game({ thirst: 10, source: 'pond' }))).toBe(null); // not thirsty
    expect(needAction(game({ thirst: 1, source: null }))).toBe(null); // salt, ice, boiling or no water: nothing to drink
  });

  it('puts thirst first when both are pressing', async () => {
    const { needAction } = await import('../src/ui/touch-actions.js');
    expect(needAction(game({ hunger: 2, thirst: 2, foodSlot: 3, source: 'flask' }))).toBe('drink');
  });
});

describe('one finger on the world turns the camera', () => {
  const setup = async () => {
    const { createTouchLook } = await import('../src/ui/touch-look.js');
    const calls = { orbit: [], zoom: [], tap: [] };
    let t = 0;
    const look = createTouchLook({
      orbit: (yaw, pitch) => calls.orbit.push([yaw, pitch]),
      zoom: (d) => calls.zoom.push(d),
      tap: (x, y) => calls.tap.push([x, y]),
      now: () => t,
    });
    return { look, calls, wait: (ms) => (t += ms) };
  };

  it('turns the view as the finger drags, and does not count as a tap', async () => {
    const { look, calls, wait } = await setup();
    look.down(1, 100, 100);
    look.move(1, 104, 101); // a finger never holds perfectly still
    expect(calls.orbit).toEqual([]);
    look.move(1, 150, 100);
    look.move(1, 150, 140);
    wait(100);
    look.up(1, 150, 140);
    expect(calls.orbit.length).toBe(2);
    expect(calls.orbit[0][0]).toBeLessThan(0); // dragging right swings the view the same way the mouse does
    expect(calls.orbit[0][1]).toBe(0);
    expect(calls.orbit[1][0]).toBe(0);
    expect(calls.orbit[1][1]).toBeGreaterThan(0);
    expect(calls.tap).toEqual([]);
  });

  it('still takes a quick touch that stays put as a tap', async () => {
    const { look, calls, wait } = await setup();
    look.down(1, 100, 100);
    look.move(1, 103, 102);
    wait(150);
    look.up(1, 103, 102);
    expect(calls.tap).toEqual([[103, 102]]);
    expect(calls.orbit).toEqual([]);
    look.down(2, 50, 50);
    wait(900); // resting a finger is not a tap
    look.up(2, 50, 50);
    expect(calls.tap.length).toBe(1);
  });

  it('pinches to zoom with two fingers and goes back to turning with the one that stays', async () => {
    const { look, calls } = await setup();
    look.down(1, 100, 100);
    look.down(2, 200, 100);
    look.move(2, 260, 100); // spreading apart
    expect(calls.zoom.length).toBe(1);
    expect(calls.zoom[0]).toBeLessThan(0); // closer
    expect(calls.orbit).toEqual([]); // a pinch does not swing the view about
    look.up(2, 260, 100);
    expect(calls.tap).toEqual([]); // the second finger of a pinch is not a tap
    look.move(1, 160, 100);
    expect(calls.orbit.length).toBeGreaterThan(0);
    look.up(1, 160, 100);
    expect(calls.tap).toEqual([]);
  });
});

describe('the run button', () => {
  it('runs while held, and a quick tap keeps it running until the next tap', async () => {
    const { createRunLatch } = await import('../src/ui/touch-look.js');
    let t = 0;
    const run = createRunLatch(() => t);
    expect(run.on).toBe(false);
    run.press();
    expect(run.on).toBe(true);
    t += 800;
    run.release(); // a long hold stops when the finger lifts
    expect(run.on).toBe(false);
    run.press(); t += 120; run.release(); // a tap latches it: no third finger needed
    expect(run.on).toBe(true);
    expect(run.latched).toBe(true);
    t += 5000;
    run.press(); t += 120; run.release();
    expect(run.on).toBe(false);
    run.press(); t += 100; run.release();
    run.clear();
    expect(run.on).toBe(false);
  });
});
describe('first-person view', () => {
  it('looks the way the character walks, and turns with the hand', async () => {
    const { lookDir, facingOf, turnLook, clampLook, MAX_LOOK } = await import('../src/render/firstperson.js');
    // walking forward (as main.js works it out from the camera's yaw) goes where the eyes look
    for (const yaw of [0, 0.7, 2.4, -1.9]) {
      const forward = [-Math.sin(yaw), -Math.cos(yaw)];
      const [x, y, z] = lookDir(yaw, 0);
      expect(x).toBeCloseTo(forward[0]);
      expect(z).toBeCloseTo(forward[1]);
      expect(y).toBeCloseTo(0);
      expect(Math.sin(facingOf(yaw))).toBeCloseTo(forward[0]);
      expect(Math.cos(facingOf(yaw))).toBeCloseTo(forward[1]);
    }
    expect(lookDir(0, 0.5)[1]).toBeGreaterThan(0); // pitch up looks up
    expect(Math.hypot(...lookDir(1.1, -0.8))).toBeCloseTo(1);
    // from looking down -z, a move to the right swings the view toward +x; a move down looks down
    const [yaw, pitch] = turnLook(0, 0, 40, 30, 0.004);
    expect(lookDir(yaw, pitch)[0]).toBeGreaterThan(0);
    expect(pitch).toBeLessThan(0);
    // and the view never goes over the top
    expect(turnLook(0, 0, 0, -99999, 0.004)[1]).toBe(MAX_LOOK);
    expect(clampLook(-9)).toBe(-MAX_LOOK);
  });
});
