import { describe, expect, it } from 'vitest';
import { DEFAULT_LOOK, LOOK_CHOICES, normalizeLook } from '../../src/game/equipment/looks.js';
import { PlayerModel } from '../../src/render/characters/characters.js';
import { npcArmourIds } from '../../src/render/equipment/armour-models.js';
import { hairGeometry, beardGeometry, headGeometry, HAIR_STYLES } from '../../src/render/characters/traveller-head.js';

describe('playable key art traveller', () => {
  it('keeps the hero editable, and hides hair and cloak under armour', () => {
    const model = new PlayerModel(DEFAULT_LOOK);
    const hair = model.voxelHair, cape = model.accessoryPieces.cape[0];
    expect(hair.visible && cape.visible).toBe(true);
    expect(hair.geometry).toBe(hairGeometry('windswept'));
    const before = cape.geometry.attributes.color.array.slice();
    model.applyLook({ ...DEFAULT_LOOK, accent: 0xd9534f });
    expect(cape.geometry.attributes.color.array).not.toEqual(before);
    model.setArmor([0xffffff, 0xffffff, null, 0xffffff]);
    expect(hair.geometry).toBe(hairGeometry('windswept', 'helmet'));
    expect(hair.geometry.attributes.position).toBeUndefined();
    expect(hair.visible).toBe(false);
    expect(cape.visible).toBe(false);
    expect(model.lookParts.shirt[0].visible).toBe(false);
    model.setArmor([]);
    expect(hair.geometry).toBe(hairGeometry('windswept'));
    expect(hair.visible).toBe(true);
    expect(cape.visible && model.lookParts.shirt[0].visible).toBe(true);
  });

  it('hides every hair style under crafted and mecha helmets, while keeping cosmetic hats and crowns working', () => {
    for (const [id] of LOOK_CHOICES.style) {
      expect(hairGeometry(id, 'helmet').attributes.position, id).toBeUndefined();
    }

    const detailed = new PlayerModel({ ...DEFAULT_LOOK, style: 'long', accessory: 'hat' });
    expect(detailed.voxelHair.visible).toBe(true);
    expect(detailed.voxelHair.geometry).toBe(hairGeometry('long', 'hat'));

    // Wearing a sculpted crafted helmet hides all hair meshes and the cosmetic hat.
    detailed.setArmor([0xb8c0c8, null, null, null, null, null, null]);
    detailed.setWornArmour(['iron_helmet', null, null, null, null, null, null]);
    expect(detailed.voxelHair.visible).toBe(false);
    expect(Object.values(detailed.hairPieces).every((mesh) => !mesh.visible)).toBe(true);

    // Switching to a mecha helmet keeps hair hidden.
    detailed.setWornArmour(['rank_s_helm', null, null, null, null, null, null]);
    expect(detailed.voxelHair.visible).toBe(false);

    // Wearing a royal crown leaves hair visible.
    detailed.setWornArmour(npcArmourIds('king'));
    expect(detailed.voxelHair.visible).toBe(true);
    expect(detailed.voxelHair.geometry).toBe(hairGeometry('long', 'hat'));

    // Removing headwear restores the full hair style.
    detailed.applyLook({ ...DEFAULT_LOOK, style: 'long', accessory: 'none' });
    detailed.setArmor([null, null, null, null, null, null, null]);
    detailed.setWornArmour([null, null, null, null, null, null, null]);
    expect(detailed.voxelHair.visible).toBe(true);
    expect(detailed.voxelHair.geometry).toBe(hairGeometry('long'));

    // Non-detailed crowd rigs hide all flat hair pieces under helmets (including long, back, sides, braids, tail).
    for (const style of ['long', 'ponytail', 'braids']) {
      const npc = new PlayerModel({ ...DEFAULT_LOOK, style }, null, false);
      expect(Object.values(npc.hairPieces).some((mesh) => mesh.visible), style).toBe(true);
      npc.setArmor([0xb8c0c8, null, null, null, null, null, null]);
      npc.setWornArmour(['iron_helmet', null, null, null, null, null, null]);
      expect(Object.values(npc.hairPieces).every((mesh) => !mesh.visible), style).toBe(true);
      npc.setArmor([null, null, null, null, null, null, null]);
      npc.setWornArmour([null, null, null, null, null, null, null]);
      expect(Object.values(npc.hairPieces).some((mesh) => mesh.visible), style).toBe(true);
    }
  });

  it('keeps legacy choices and articulated limbs through wardrobe changes', () => {
    const old = normalizeLook({ ...DEFAULT_LOOK, style: 'bob', accessory: 'glasses', cut: 'vest' });
    const model = new PlayerModel(old);
    expect(model.voxelHair.geometry).toBe(hairGeometry('bob'));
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
    expect(model.voxelHair.geometry).toBe(hairGeometry('windswept'));
  });

  it('builds every hair style, beard and face the creator offers', () => {
    expect(LOOK_CHOICES.style.map(([id]) => id).sort()).toEqual([...HAIR_STYLES].sort());
    const sizes = new Set();
    for (const [id] of LOOK_CHOICES.style) {
      const count = hairGeometry(id).attributes.position?.count ?? 0;
      expect(count > 0, id).toBe(id !== 'bald');
      sizes.add(count);
    }
    expect(sizes.size).toBe(LOOK_CHOICES.style.length); // no two styles share a shape
    for (const [id] of LOOK_CHOICES.beard) expect(!!beardGeometry(id).attributes.position, id).toBe(!['none', 'stubble'].includes(id));
    const plain = Array.from(headGeometry(DEFAULT_LOOK).attributes.color.array).join();
    for (const key of ['eyeShape', 'brows', 'nose', 'mouth', 'mark']) {
      const faces = new Set(LOOK_CHOICES[key].map(([id]) => {
        const g = headGeometry({ ...DEFAULT_LOOK, [key]: id });
        return Array.from(g.attributes.position.array).join() + Array.from(g.attributes.color.array).join();
      }));
      expect(faces.size, key).toBe(LOOK_CHOICES[key].length); // every choice changes the face
    }
    expect(Array.from(headGeometry({ ...DEFAULT_LOOK, eyes: 0x3d7fbd }).attributes.color.array).join()).not.toBe(plain);
  });

  it('remakes the face and sleeves only when their choices change', () => {
    const model = new PlayerModel(DEFAULT_LOOK);
    const head = model.frame.children[1], face = head.geometry, arm = model.armL.children[0].geometry;
    model.applyLook({ ...DEFAULT_LOOK, pants: 0x263a59 });
    expect(head.geometry).toBe(face);
    model.applyLook({ ...DEFAULT_LOOK, eyeShape: 'sharp', sleeves: 'bare', kit: 'none' });
    expect(head.geometry).not.toBe(face);
    expect(model.armL.children[0].geometry).not.toBe(arm);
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
