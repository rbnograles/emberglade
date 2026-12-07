import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { Enemies } from '../../src/render/characters/characters.js';
import { ENEMY_KINDS } from '../../src/game/simulation/game.js';

// A crowd of one kind is drawn in batches: each part of the kind (body, legs, arms, head...) is one
// instanced draw for every creature of it, however many there are. The creatures' own meshes still
// stand and move (for picking and anything else that reads them) but are not drawn themselves.
describe('creatures drawn in batches by kind', () => {
  let game, view, scene;
  beforeAll(() => {
    scene = new THREE.Scene();
    game = { enemies: [], projectiles: [], bolts: [], player: { x: 0, y: 0, z: 0 } };
    view = new Enemies(scene, game);
  });
  let id = 1000;
  const crowd = (kind, xs) => {
    game.enemies.length = 0;
    for (const x of xs) game.enemies.push({ id: ++id, kind, x, y: 0, z: x % 3, dir: 0, hp: ENEMY_KINDS[kind].hp, moving: true, strike: 0, struck: 0 });
    view.update(0.016, 1);
    return game.enemies.map((e) => [e, view.shown.get(e.id)]);
  };
  // what the renderer would draw: visible meshes, and for an instanced one, how many instances
  const draws = () => {
    const out = [];
    scene.traverse((o) => {
      if (!o.isMesh) return;
      for (let q = o; q; q = q.parent) if (!q.visible) return;
      if (o.isInstancedMesh && o.count === 0) return;
      out.push(o);
    });
    return out;
  };
  const batchOf = (kind) => view.kinds[kind].batch;

  it("twenty brutes close by are one draw per part of a brute, not twenty", () => {
    const shown = crowd('brute', Array.from({ length: 20 }, (_, i) => 3 + i * 0.5));
    const parts = shown[0][1].parts.length + 1;
    const drawn = draws().filter((o) => !o.userData.warm); // the shader warm-up speck hides after its first draw
    expect(drawn.length).toBe(parts);
    for (const o of drawn) {
      expect(o.isInstancedMesh).toBe(true);
      expect(o.count).toBe(20);
      expect(o.castShadow).toBe(true);
    }
    // the creatures' own meshes are not drawn
    for (const [, v] of shown) v.group.traverse((o) => { if (o.isMesh) expect(o.visible).toBe(false); });
  });

  it('each instance stands exactly where its creature\'s part stands', () => {
    const shown = crowd('brute', [4, 9]);
    const body = batchOf('brute').parts[0].mesh, m = new THREE.Matrix4();
    // instance matrices are stored as 32-bit floats
    const same = (a, b) => a.elements.forEach((x, k) => expect(x).toBeCloseTo(b.elements[k], 4));
    shown.forEach(([, v], i) => {
      body.getMatrixAt(i, m);
      same(m, v.group.children[0].matrixWorld);
    });
    // and a limb, posed on its own pivot (the last part: on a brute, carried on another part)
    const j = shown[1][1].parts.length;
    batchOf('brute').parts[j].mesh.getMatrixAt(1, m);
    same(m, shown[1][1].parts[j - 1].mesh.matrixWorld);
  });

  it('far creatures go to the merged batch: shadowed within 34 tiles, not past it', () => {
    crowd('gloomling', [5, 30, 31, 50, 60, 70]);
    const b = batchOf('gloomling');
    expect(b.parts[0].mesh.count).toBe(1);
    expect(b.far.mesh.count).toBe(2);
    expect(b.far.mesh.castShadow).toBe(true);
    expect(b.farDim.mesh.count).toBe(3);
    expect(b.farDim.mesh.castShadow).toBe(false);
  });

  it('turns a floor boss head toward a moving player while its body holds its bearing', () => {
    const [boss, shown] = crowd('golem', [4])[0];
    const head = shown.parts.find((part) => part.kind === 'head').mesh;
    const original = game.player;
    boss.dungeon = { isBoss: true };
    boss.moving = false;
    try {
      game.player = { x: boss.x + 5, y: -1, z: boss.z - 3 };
      for (let i = 0; i < 30; i++) view.update(1 / 60, i / 60);
      expect(shown.group.rotation.y).toBe(0);
      expect(head.rotation.y).toBeGreaterThan(0.4);
      expect(head.rotation.z).toBeLessThan(-0.15);

      game.player = { x: boss.x + 5, y: 4, z: boss.z + 3 };
      for (let i = 0; i < 30; i++) view.update(1 / 60, 0.5 + i / 60);
      expect(shown.group.rotation.y).toBe(0);
      expect(head.rotation.y).toBeLessThan(-0.4);
      expect(head.rotation.z).toBeGreaterThan(0.2);
    } finally {
      game.player = original;
    }
  });

  it('keeps a sea boss jaw attached to its turning head', () => {
    const [, shown] = crowd('leviathan', [5])[0];
    const head = shown.parts.find((part) => part.kind === 'head').mesh;
    const jaw = shown.parts.find((part) => part.kind === 'jaw').mesh;

    expect(jaw.parent).toBe(head);
  });

  it('a struck creature flashes on its own instance only, without copying the material', () => {
    const shown = crowd('golem', [4, 6, 8]);
    shown[1][0].struck = 1;
    view.update(0.016, 2);
    const flash = batchOf('golem').parts[0].flash;
    expect(flash.getX(0)).toBe(0);
    expect(flash.getX(1)).toBeCloseTo(1 - 0.016 * 4, 5); // struck this frame, fading at STRUCK_FADE (4 a second)
    expect(flash.getX(2)).toBe(0);
    expect(shown[1][1].hurtMat).toBeFalsy();
  });

  it('when creatures leave, their instances go with them', () => {
    crowd('spitter', [4, 5, 6, 7]);
    expect(batchOf('spitter').parts[0].mesh.count).toBe(4);
    game.enemies.splice(1, 2);
    view.update(0.016, 3);
    expect(batchOf('spitter').parts[0].mesh.count).toBe(2);
  });

  it('a batch grows past its first size', () => {
    crowd('brute', Array.from({ length: 70 }, (_, i) => 2 + i * 0.3));
    expect(batchOf('brute').parts[0].mesh.count).toBe(70);
  });

  it('big and winged creatures are still drawn part by part', () => {
    const big = Object.keys(view.kinds).find((k) => (ENEMY_KINDS[k]?.size ?? 1) > 2.5 && !view.kinds[k].winged && !view.kinds[k].titan);
    const shown = crowd(big, [10]);
    expect(view.kinds[big].batch).toBeUndefined();
    const own = [];
    shown[0][1].group.traverse((o) => { if (o.isMesh && o.visible) own.push(o); });
    expect(own.length).toBe(1 + shown[0][1].parts.length);
  });

  it('the hover outline still traces a batched creature, part by part', async () => {
    const { createHoverMarker, updateHoverMarker } = await import('../../src/render/engine/hover-target.js');
    const [[, v]] = crowd('brute', [5]);
    const marker = createHoverMarker();
    scene.add(marker);
    expect(updateHoverMarker(marker, v.group)).toBe(true);
    expect(marker.children.filter((c) => c.visible).length).toBe(1 + v.parts.length);
  });

  it('the flash shader keeps the struck look: a red tint and a red glow', () => {
    const mat = batchOf('brute').parts[0].mesh.material, shader = { vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader, uniforms: {} };
    mat.onBeforeCompile(shader);
    expect(shader.vertexShader).toContain('attribute float flash;');
    expect(shader.fragmentShader).toContain('1.0 - 0.6 * vFlash');
    expect(shader.fragmentShader).toMatch(/totalEmissiveRadiance = mix\(totalEmissiveRadiance, vec3\([^)]*\), vFlash\) \* \(1\.0 \+ 0\.5 \* vFlash\)/);
  });
});
