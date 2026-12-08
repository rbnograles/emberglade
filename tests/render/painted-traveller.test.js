import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_LOOK, LOOK_CHOICES } from '../../src/game/equipment/looks.js';
import { HERO_FIGURE, PlayerModel } from '../../src/render/characters/characters.js';
import { ramp } from '../../src/render/characters/painted-traveller.js';
import { SwordMotion } from '../../src/render/characters/sword-motion.js';
import { Vector3 } from 'three';

// the triangles of every part that is shown
const triangles = (model) => {
  let n = 0;
  model.group.traverse((o) => {
    if (!o.isMesh || !o.geometry.attributes.position) return;
    for (let p = o; p; p = p.parent) if (!p.visible) return;
    n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
  });
  return n;
};
const painted = (model) => {
  const parts = [];
  model.group.traverse((o) => { if (o.isMesh && o.material.map?.isDataTexture) parts.push(o); });
  return parts;
};

describe('painted traveller (?painted trial)', () => {
  beforeAll(() => { HERO_FIGURE.painted = true; });
  afterAll(() => { HERO_FIGURE.painted = false; });

  it('builds the hero from a few boxes that share one skin texture', () => {
    HERO_FIGURE.painted = false;
    const voxel = triangles(new PlayerModel(DEFAULT_LOOK));
    HERO_FIGURE.painted = true;
    const model = new PlayerModel(DEFAULT_LOOK), parts = painted(model);
    expect(triangles(model)).toBeLessThan(400);
    expect(triangles(model)).toBeLessThan(voxel / 20);
    expect(parts.length).toBeGreaterThan(15);
    expect(new Set(parts.map((o) => o.material.map)).size).toBe(1);
  });

  it('builds every hair style, sleeve and kit the creator offers', () => {
    for (const key of ['style', 'sleeves', 'kit', 'beard', 'mark', 'eyeShape', 'mouth', 'nose']) {
      for (const [id] of LOOK_CHOICES[key] ?? []) {
        const model = new PlayerModel({ ...DEFAULT_LOOK, [key]: id });
        expect(triangles(model), `${key} ${id}`).toBeGreaterThan(100);
      }
    }
  });

  it('paints the skin again when the look changes', () => {
    const model = new PlayerModel(DEFAULT_LOOK), map = painted(model)[0].material.map;
    const before = map.image.data.slice(), version = map.version;
    model.applyLook({ ...DEFAULT_LOOK, shirt: 0xd9534f });
    expect(map.version).toBeGreaterThan(version);
    expect(map.image.data).not.toEqual(before);
  });

  it('hides the hair under a helmet and the shirt shells under plate', () => {
    const model = new PlayerModel(DEFAULT_LOOK), visible = () => painted(model).filter((o) => o.visible).length;
    const parts = visible();
    model.setArmor([0xffffff, 0xffffff, null, 0xffffff]);
    expect(visible()).toBeLessThan(parts - 3); // the hair shell, its locks and the sleeves
    expect(model.lookParts.shirt[0].visible).toBe(false);
    model.setArmor([]);
    expect(visible()).toBe(parts);
  });

  it('cuts the painted limbs at the joints and joins them again', () => {
    const model = new PlayerModel(DEFAULT_LOOK), whole = triangles(model);
    expect(model.splitJoints()).toHaveLength(4);
    const arm = model.armL.children[0];
    expect(arm.geometry.attributes.uv).toBeDefined();
    model.joinJoints();
    expect(triangles(model)).toBe(whole);
  });

  it('turns shadows toward violet and lights toward a warm white', () => {
    const yellow = ramp(0xe9c545), rgb = (c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
    const [r0, g0, b0] = rgb(yellow(0)), [r1, g1, b1] = rgb(yellow(-1)), [r2, g2, b2] = rgb(yellow(1));
    expect(g1 / r1).toBeLessThan(g0 / r0); // a yellow's shadow is more orange
    expect(r1).toBeLessThan(r0);
    expect(b2).toBeGreaterThan(b0);
    expect(r2 + g2 + b2).toBeGreaterThan(r0 + g0 + b0);
  });

  // one second of the animator at 60 frames per second
  const run = (model, seconds, { moving = false, speed = 0, from = 0 } = {}) => {
    for (let i = 0; i < seconds * 60; i++) {
      model.group.position.y = 0;
      model.update(1 / 60, moving, speed, false, from + i / 60);
    }
    model.group.updateMatrixWorld(true);
  };
  const place = (o) => o.getWorldPosition(new Vector3());
  const finite = (model) => {
    let ok = true;
    model.group.updateMatrixWorld(true);
    model.group.traverse((o) => { if (!o.matrixWorld.elements.every(Number.isFinite)) ok = false; });
    return ok;
  };

  it('stands at rest on bent joints, with the feet flat on the ground', () => {
    const model = new PlayerModel(DEFAULT_LOOK);
    run(model, 1);
    const [elbowL, , kneeL] = model.splitJoints();
    expect(kneeL.rotation.x).toBeGreaterThan(0.05);
    expect(elbowL.rotation.x).toBeLessThan(-0.2);
    expect(model.stance.yaw).toBeCloseTo(0, 3);
    expect(model.frame.position.length()).toBe(0);
    // the sole is level: the foot's own up axis points up
    const foot = model.joints[2].twins.find(([, of]) => of === model.feet[0])[0];
    const up = new Vector3(0, 1, 0).transformDirection(foot.matrixWorld);
    expect(up.y).toBeGreaterThan(0.999);
  });

  it('raises a guard after a bare-hand blow: the body turns at the waist and the feet stay', () => {
    const model = new PlayerModel(DEFAULT_LOOK);
    run(model, 1);
    const hip = place(model.legL), chest = place(model.armL), height = model.group.position.y;
    model.startSwing();
    run(model, 1, { from: 1 });
    expect(model.stance.guard).toBeGreaterThan(0.95);
    expect(model.stance.yaw).toBeLessThan(-0.25); // the left shoulder comes forward
    const hipNow = place(model.legL), chestNow = place(model.armL);
    expect(hipNow.x).toBeCloseTo(hip.x, 4);
    expect(hipNow.z).toBeCloseTo(hip.z, 4);
    expect(chestNow.z).toBeGreaterThan(chest.z + 0.05);
    expect(model.group.position.y).toBeLessThan(height - 0.01); // sunk on bent knees
    const [elbowL] = model.splitJoints();
    expect(elbowL.rotation.x).toBeLessThan(-1.4); // the lead fist is up
    // the guard drops again
    run(model, 6, { from: 2 });
    expect(model.stance.guard).toBeLessThan(0.05);
    expect(model.frame.position.length()).toBeLessThan(1e-3);
  });

  it('leans into a run and swings the shoulders against the legs', () => {
    const model = new PlayerModel(DEFAULT_LOOK);
    const turns = [];
    for (let i = 0; i < 20; i++) {
      run(model, 0.05, { moving: true, speed: 7, from: i * 0.05 });
      turns.push(model.stance.yaw);
    }
    expect(model.stance.pitch).toBeGreaterThan(0.12);
    expect(Math.max(...turns)).toBeGreaterThan(0.1);
    expect(Math.min(...turns)).toBeLessThan(-0.1);
    expect(finite(model)).toBe(true);
    run(model, 1, { from: 2 });
    expect(model.stance.pitch).toBeLessThan(0.01);
  });

  it('gives the body back whole when a sword swing takes it over', () => {
    const hero = new PlayerModel(DEFAULT_LOOK), motion = new SwordMotion();
    hero.heldStyle = 'sword';
    hero.heldId = 'a_runeblade';
    hero.heldKind = 'weapon';
    const frame = () => {
      const swordSwing = motion.prepare(hero);
      hero.group.position.y = 0;
      hero.update(1 / 120, false, 0, false, 0, false, swordSwing);
      motion.update(hero, null, 1 / 120);
    };
    for (let i = 0; i < 180; i++) frame();
    expect(hero.stance.guard).toBeGreaterThan(0.95); // a blade in hand: the guard is up
    hero.group.updateMatrixWorld(true);
    const hip = place(hero.legL), fist = place(hero.armL);
    hero.startSwing();
    for (let i = 0; i < 30; i++) frame();
    expect(motion.active).toBe(true);
    expect(Math.abs(hero.stance.yaw)).toBeLessThan(0.05); // the swing owns the body, the waist straightens
    expect(hero.hips.matrix.elements.every((v, i) => Math.abs(v - (i % 5 === 0 ? 1 : 0)) < 0.05)).toBe(true);
    expect(finite(hero)).toBe(true);
    for (let i = 0; i < 240; i++) frame();
    expect(motion.active).toBe(false);
    hero.group.updateMatrixWorld(true);
    expect(place(hero.legL).distanceTo(hip)).toBeLessThan(1e-3);
    expect(place(hero.armL).distanceTo(fist)).toBeLessThan(1e-3);
  });

  it('holds the bow in the right hand and draws it with the left', () => {
    const under = (o, limb) => { for (; o; o = o.parent) if (o === limb) return true; return false; };
    const model = new PlayerModel(DEFAULT_LOOK);
    model.setHeld('longbow', 'bow');
    expect(under(model.held, model.armR)).toBe(true);
    model.setDraw(1);
    run(model, 1);
    const [elbowL, elbowR] = model.splitJoints();
    expect(model.armR.rotation.x).toBeCloseTo(-Math.PI / 2, 1); // the bow arm straight out at the target
    expect(elbowR.rotation.x).toBeCloseTo(0, 2);
    expect(elbowL.rotation.x).toBeLessThan(-1.5); // the draw hand back at the cheek
    // side-on to the target, and the head still looks along the arrow
    expect(model.frame.rotation.y).toBeGreaterThan(0.5);
    const face = new Vector3(0, 0, 1).transformDirection(model.neck.matrixWorld);
    expect(face.z).toBeGreaterThan(0.95);
    // the voxel hero and a plain figure (a villager) hold it the same way
    HERO_FIGURE.painted = false;
    const voxel = new PlayerModel(DEFAULT_LOOK), plain = new PlayerModel(DEFAULT_LOOK, null, false);
    HERO_FIGURE.painted = true;
    for (const figure of [voxel, plain]) {
      figure.setHeld('longbow', 'bow');
      figure.setDraw(1);
      run(figure, 0.5);
      expect(under(figure.held, figure.armR)).toBe(true);
      expect(figure.armR.rotation.x).toBeCloseTo(-Math.PI / 2, 1);
      expect(figure.frame.rotation.y).toBeGreaterThan(0.5);
    }
  });

  it('leaves the voxel hero with no waist', () => {
    HERO_FIGURE.painted = false;
    const model = new PlayerModel(DEFAULT_LOOK);
    HERO_FIGURE.painted = true;
    run(model, 0.5, { moving: true, speed: 7 });
    expect(model.hips).toBeUndefined();
    expect(model.legL.parent).toBe(model.frame);
    expect(model.frame.position.length()).toBe(0);
  });
});
