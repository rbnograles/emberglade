import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { HERO_FIGURE, PlayerModel } from '../../src/render/characters/characters.js';
import { BUILDING, FigureSkin } from '../../src/render/characters/figure-skin.js';
import { paintedArmourPart } from '../../src/render/equipment/painted-armour.js';
import { npcArmourIds, wornArmourParts } from '../../src/render/equipment/armour-models.js';
import { SET_LIST } from '../../src/game/equipment/sets.js';
import { RANK_ARMOR } from '../../src/game/settlements/villagers.js';

const LOOK = { skin: 0xf2c7a0, hair: 0x6b3f24, shirt: 0x6a9a4e, pants: 0x4a3c2c, style: 'short' };
const shown = (o) => {
  for (let p = o; p; p = p.parent) if (p.visible === false) return false;
  return true;
};
// the triangles of every part that is drawn (three.js draws a part unless its `visible` is false)
const triangles = (model) => {
  let n = 0;
  model.group.traverse((o) => {
    if (o.isMesh && o.geometry.attributes.position && shown(o)) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
  });
  return n;
};
const paintedParts = (model) => {
  const parts = [];
  model.group.traverse((o) => { if (o.isMesh && o.material.map?.isDataTexture && o.geometry.attributes.position?.count && shown(o)) parts.push(o); });
  return parts;
};
// a guard as VillagerFigures dresses one
const guard = (painted, rank = 'soldier') => {
  HERO_FIGURE.painted = painted;
  const model = new PlayerModel(LOOK, null, false);
  model.setArmor(RANK_ARMOR[rank]);
  model.setWornArmour(npcArmourIds(rank));
  HERO_FIGURE.painted = true;
  return model;
};

describe('painted crowd figures and armour (?painted trial)', () => {
  beforeAll(() => { HERO_FIGURE.painted = true; });
  afterAll(() => { HERO_FIGURE.painted = false; });
  beforeEach(() => { BUILDING.at = -Infinity; });

  it('paints a villager, with a hood and a mantle only when its look has them', () => {
    const plain = new PlayerModel(LOOK, null, false), hooded = new PlayerModel({ ...LOOK, extra: ['hood', 'mantle'] }, null, false);
    expect(plain.crowd).toBe(true);
    expect(paintedParts(plain).length).toBeGreaterThan(15);
    expect(paintedParts(hooded).length).toBe(paintedParts(plain).length + 2);
    expect(triangles(plain)).toBeLessThan(450);
    // the plain boxes of the look's hood and mantle stay hidden under the painted ones
    for (const name of ['hood', 'mantle']) for (const mesh of hooded.outfitPieces[name]) expect(mesh.visible).toBe(false);
  });

  it('bakes every armour part into far fewer triangles and loses no voxel', () => {
    let was = 0, now = 0, parts = 0;
    const ids = [...npcArmourIds('soldier'), ...npcArmourIds('king'), ...SET_LIST.flatMap((set) => set.pieces)].filter(Boolean);
    for (const id of ids) {
      const worn = wornArmourParts(id);
      for (const [part, model] of Object.entries(worn?.parts ?? {})) {
        const baked = paintedArmourPart(id, part), pos = baked.g.attributes.position;
        expect(baked.lost).toBe(0);
        expect(baked.g.attributes.uv.count).toBe(pos.count);
        expect(baked.texture.isDataTexture).toBe(true);
        was += model.idx.length / 3;
        now += pos.count / 3;
        parts++;
      }
    }
    expect(parts).toBeGreaterThan(300);
    expect(now).toBeLessThan(was / 6);
    // made once: the second asking gives the same part back
    expect(paintedArmourPart(ids[0], 'whole')).toBe(paintedArmourPart(ids[0], 'whole'));
  });

  it('wears painted armour in place of the voxel sculpture', () => {
    const voxel = guard(false), paint = guard(true);
    expect(paint.wornMeshes.length).toBe(voxel.wornMeshes.length);
    for (const mesh of paint.wornMeshes) {
      expect(mesh.material.map?.isDataTexture).toBe(true);
      expect(mesh.children.some((child) => child.isLineSegments)).toBe(false);
    }
    for (const mesh of voxel.wornMeshes) expect(mesh.material.map).toBeNull();
    expect(new Set(paint.wornMeshes.map((mesh) => mesh.material.map)).size).toBe(1);
    expect(triangles(paint)).toBeLessThan(triangles(voxel) / 4);
    // each painted part sits where the voxel part does, to within the voxel of relief that is now paint
    for (let i = 0; i < paint.wornMeshes.length; i++) {
      const a = new THREE.Box3().setFromBufferAttribute(paint.wornMeshes[i].geometry.attributes.position);
      const b = new THREE.Box3().setFromBufferAttribute(voxel.wornMeshes[i].geometry.attributes.position);
      expect(a.min.distanceTo(b.min)).toBeLessThan(0.1);
      expect(a.max.distanceTo(b.max)).toBeLessThan(0.1);
    }
  });

  it('widens a crown round the hair, and leaves the cloak off a look with a mantle of its own', () => {
    const king = guard(true, 'king'), soldier = guard(true);
    expect(king.crownMesh.scale.x).toBeGreaterThan(1.1);
    expect(soldier.crownMesh).toBeNull();
    const robed = new PlayerModel({ ...LOOK, accessory: 'cape', extra: ['fur_mantle'] }, null, false);
    const cloaked = new PlayerModel({ ...LOOK, accessory: 'cape' }, null, false);
    expect(robed.accessoryPieces.cape[0].visible).toBe(false);
    expect(cloaked.accessoryPieces.cape[0].visible).toBe(true);
  });

  it('draws a painted, armoured guard as one skinned mesh', () => {
    const scene = new THREE.Scene(), model = guard(true);
    scene.add(model.group);
    for (let i = 0; i < 9; i++) model.update(1 / 30, true, 3.2);
    const skin = new FigureSkin(scene, model);
    skin.sync();
    const geo = skin.mesh.geometry, maps = skin.mesh.material.map((m) => m.map);
    // two runs of triangles: the body's skin texture and the armour's page
    expect(maps.length).toBe(2);
    expect(new Set(maps).size).toBe(2);
    expect(geo.groups.reduce((n, g) => n + g.count, 0)).toBe(geo.index ? geo.index.count : geo.attributes.position.count);
    expect(geo.attributes.uv.count).toBe(geo.attributes.position.count);
  });
});
