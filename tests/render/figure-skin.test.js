import { describe, it, expect, beforeEach } from 'vitest';
import * as THREE from 'three';
import { PlayerModel, hunterArmourIds } from '../../src/render/characters/characters.js';
import { FigureSkin, HIDDEN_LAYER, skinnable, BUILDING } from '../../src/render/characters/figure-skin.js';
import { DEFAULT_LOOK } from '../../src/game/equipment/looks.js';
import { Game } from '../../src/game/simulation/game.js';

// a mercenary as MercenaryFigures dresses one: its colours and its crafted armour
function mercenary(scene) {
  const g = new Game({ seed: 7, rivers: 1 }), h = g.mercenaries.roster[5];
  const model = new PlayerModel(h.look ?? DEFAULT_LOOK, null, false);
  model.setArmor(h.armor);
  const wear = hunterArmourIds(h);
  if (wear) model.setWornArmour(wear);
  model.group.position.set(12, 3, -7);
  model.facing = 0.8;
  scene.add(model.group);
  return model;
}

// where the skin puts vertex k, worked out as the renderer's shader does it: its bone's matrix from
// the skeleton's own list (where a hidden part's is all zeros), between the bind matrices
function skinned(mesh, k) {
  const g = mesh.geometry, i = g.attributes.skinIndex.getX(k);
  const bone = new THREE.Matrix4().fromArray(mesh.skeleton.boneMatrices, i * 16);
  return new THREE.Vector3().fromBufferAttribute(g.attributes.position, k)
    .applyMatrix4(mesh.bindMatrix).applyMatrix4(bone).applyMatrix4(mesh.bindMatrixInverse);
}

describe('a figure drawn as one skinned mesh', () => {
  // each test's skins are made at once, not held for the next frame's building time
  beforeEach(() => { BUILDING.at = -Infinity; });

  it('puts every vertex where its part stands, mid-swing and mid-step', () => {
    const scene = new THREE.Scene(), model = mercenary(scene);
    model.startSwing();
    for (let i = 0; i < 9; i++) model.update(1 / 30, true, 3.5);
    const skin = new FigureSkin(scene, model);
    skin.sync();
    scene.updateMatrixWorld(true);
    skin.mesh.skeleton.update();
    const parts = skin.parts, geo = skin.mesh.geometry, bone = geo.attributes.skinIndex;
    expect(parts.length).toBeGreaterThan(15);
    // a part's first vertex sits at the start of its run in the skin: compare them all, part by part
    let k = 0;
    for (let i = 0; i < parts.length; i++) {
      const o = parts[i], g = o.geometry, count = g.index ? g.index.count : g.attributes.position.count;
      let shown = true;
      for (let p = o; p && p !== model.group; p = p.parent) if (!p.visible) shown = false;
      for (const at of [0, count - 1]) {
        expect(bone.getX(k + at)).toBe(i);
        // a mirrored part's triangles are listed the other way round (b and c swapped)
        const turned = o.matrixWorld.determinant() < 0 ? at - (at % 3) + [0, 2, 1][at % 3] : at;
        const v = g.index ? g.index.getX(turned) : turned;
        const want = shown ? o.localToWorld(new THREE.Vector3().fromBufferAttribute(g.attributes.position, v)) : new THREE.Vector3();
        expect(skinned(skin.mesh, k + at).distanceTo(want)).toBeLessThan(1e-4);
      }
      k += count;
    }
    expect(k).toBe(geo.attributes.position.count);
  });

  it('faces each triangle the way the part itself is drawn, mirrored or not', () => {
    const scene = new THREE.Scene(), model = mercenary(scene), skin = new FigureSkin(scene, model);
    skin.sync();
    scene.updateMatrixWorld(true);
    skin.mesh.skeleton.update();
    const parts = skin.parts, cam = new THREE.Vector3(30, 20, 40);
    let k = 0, checked = 0;
    for (const o of parts) {
      const g = o.geometry, count = g.index ? g.index.count : g.attributes.position.count;
      let shown = true;
      for (let p = o; p && p !== model.group; p = p.parent) if (!p.visible) shown = false;
      if (shown) {
        // Three draws a part's triangle front-on when, after the part's matrix, it winds anticlockwise
        // to the eye, the winding reversed for a mirrored matrix; the skin's must agree
        const flip = o.matrixWorld.determinant() < 0 ? -1 : 1;
        for (let t = 0; t < count; t += 3) {
          const at = (j) => o.localToWorld(new THREE.Vector3().fromBufferAttribute(g.attributes.position, g.index ? g.index.getX(t + j) : t + j));
          const [a, b, c] = [at(0), at(1), at(2)];
          const partFront = flip * new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)).dot(cam.clone().sub(a));
          const [sa, sb, sc] = [0, 1, 2].map((j) => skinned(skin.mesh, k + t + j));
          const skinFront = new THREE.Vector3().crossVectors(sb.clone().sub(sa), sc.clone().sub(sa)).dot(cam.clone().sub(sa));
          if (Math.abs(partFront) > 1e-6) { expect(Math.sign(skinFront)).toBe(Math.sign(partFront)); checked++; }
        }
      }
      k += count;
    }
    expect(checked).toBeGreaterThan(100);
  });

  it('keeps the parts, unseen, on the hidden layer, and draws them again when taken away', () => {
    const scene = new THREE.Scene(), model = mercenary(scene), skin = new FigureSkin(scene, model);
    skin.sync();
    expect(skin.parts.every((o) => o.layers.isEnabled(HIDDEN_LAYER) && !o.layers.isEnabled(0))).toBe(true);
    expect(scene.children).toContain(skin.mesh);
    // only parts the skin cannot draw as they are stay meshes of their own
    model.group.traverse((o) => { if (o.isMesh && o.layers.mask === 1) expect(skinnable(o)).toBe(false); });
    skin.dispose();
    expect(scene.children).not.toContain(skin.mesh);
    expect(skin.parts.length).toBe(0);
    model.group.traverse((o) => { if (o.isMesh) expect(o.layers.mask).toBe(1); });
  });

  it('is made again only when the figure changes: not for a pose, a step or a flash', () => {
    const scene = new THREE.Scene(), model = mercenary(scene), skin = new FigureSkin(scene, model);
    skin.sync();
    const first = skin.mesh;
    model.flash();
    for (let i = 0; i < 6; i++) { model.update(1 / 30, true, 3.5); skin.sync(); }
    expect(skin.mesh).toBe(first);
    expect(skin.hurt.value).toBeGreaterThan(0); // the flash goes to the shader
    model.setArmor([0x223344, 0x223344, 0x223344, 0x223344, 0x223344, 0x223344, 0x223344]);
    skin.nextLook = 0; // a colour change is seen at the next full look
    BUILDING.at = -Infinity;
    skin.sync();
    expect(skin.mesh).not.toBe(first);
  });
});
