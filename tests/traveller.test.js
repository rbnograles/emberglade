import { describe, expect, it } from 'vitest';
import { DEFAULT_LOOK, normalizeLook } from '../src/game/looks.js';
import { PlayerModel } from '../src/render/characters.js';

describe('playable key art traveller', () => {
  it('keeps the hero editable and restores hair and cloak after armour changes', () => {
    const model = new PlayerModel(DEFAULT_LOOK);
    const hair = model.hairPieces.windswept, cape = model.accessoryPieces.cape[0];
    expect(hair.visible && cape.visible).toBe(true);
    const before = cape.geometry.attributes.color.array.slice();
    model.applyLook({ ...DEFAULT_LOOK, accent: 0xd9534f });
    expect(cape.geometry.attributes.color.array).not.toEqual(before);
    model.setArmor([0xffffff, 0xffffff, null, 0xffffff]);
    expect(hair.visible || cape.visible).toBe(false);
    expect(model.lookParts.shirt[0].visible).toBe(false);
    model.setArmor([]);
    expect(hair.visible && cape.visible && model.lookParts.shirt[0].visible).toBe(true);
  });

  it('keeps legacy choices and articulated limbs through wardrobe changes', () => {
    const old = normalizeLook({ ...DEFAULT_LOOK, style: 'bob', accessory: 'glasses', cut: 'vest' });
    const model = new PlayerModel(old);
    expect(model.hairPieces.windswept.visible).toBe(false);
    expect(model.hairPieces.fringe.visible).toBe(true);
    expect(model.accessoryPieces.glasses.every(m => m.visible)).toBe(true);
    const arm = model.armL.children[0];
    expect(arm.geometry.attributes.color.count).toBeGreaterThan(100);
    model.splitJoints();
    model.applyLook(DEFAULT_LOOK);
    model.splitJoints();
    model.joinJoints();
    expect(model.armL.children[0]).toBe(arm);
    model.hurt = .2;
    model.update(.016, true, 0);
    expect(model.hairPieces.windswept.visible).toBe(true);
  });
});
describe('articulated poses', () => {
  it('moves the grip with the forearm and restores it without drift', () => {
    const model = new PlayerModel(DEFAULT_LOOK);
    model.held.position.set(0, -.43, 0);
    const point = () => model.held.getWorldPosition(model.held.position.clone());
    const rest = point();
    for (let i = 0; i < 3; i++) {
      model.bendJoints({ elbowR: Math.PI / 2, kneeL: .8 });
      const bent = point();
      expect(bent.z - rest.z).toBeCloseTo(.19);
      expect(bent.y - rest.y).toBeCloseTo(.19);
      expect(model.splitJoints().map(j => j.rotation.x + 0)).toEqual([0, -Math.PI / 2, .8, 0]);
      model.joinJoints();
      expect(point().distanceTo(rest)).toBeLessThan(1e-8);
    }
  });

  it('alternates knees, flexes during a sword windup and releases the pose', () => {
    const model = new PlayerModel(DEFAULT_LOOK);
    model.update(.001, true, 5);
    expect(model.joints[3].hinge.rotation.x).toBeGreaterThan(.5);
    model.phase = Math.PI;
    model.update(.001, true, 5);
    expect(model.joints[2].hinge.rotation.x).toBeGreaterThan(.5);
    model.heldStyle = 'sword';
    model.heldKind = true;
    model.heldId = 'iron_sword';
    model.swing = 1;
    model.update(.055, false, 0);
    expect(model.joints[1].hinge.rotation.x).toBeCloseTo(-.85);
    model.update(.25, false, 0);
    expect(model.joints).toBeNull();
  });
});
