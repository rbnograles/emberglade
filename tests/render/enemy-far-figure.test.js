import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { Enemies } from '../../src/render/characters/characters.js';
import { ENEMY_KINDS } from '../../src/game/simulation/game.js';

// Creatures far from the player are drawn as one merged mesh of their parts (one draw, not seven),
// cast no shadow past where the sun's shadow reaches, and still flash red when struck.
describe('creatures far from the player', () => {
  let game, view;
  beforeAll(() => {
    game = { enemies: [], projectiles: [], bolts: [], player: { x: 0, y: 0, z: 0 } };
    // unbatched, as the bestiary draws them (crowds in the game are batched: enemy-instancing.test.js)
    view = new Enemies(new THREE.Scene(), game, null, { batched: false });
  });
  let id = 100;
  const place = (kind, x) => {
    const e = { id: ++id, kind, x, y: 0, z: 0, dir: 0, hp: ENEMY_KINDS[kind].hp, moving: true, strike: 0, struck: 0 };
    game.enemies.length = 0;
    game.enemies.push(e);
    view.update(0.016, 1);
    return { e, v: view.shown.get(e.id) };
  };
  // the meshes of a creature that would be drawn: visible all the way up to its group
  const drawn = (v) => {
    const out = [];
    v.group.traverse((o) => {
      if (!o.isMesh) return;
      for (let q = o; q; q = q.parent) if (!q.visible) return;
      out.push(o);
    });
    return out;
  };

  it('up close a creature is drawn part by part, every part casting a shadow', () => {
    const { v } = place('brute', 8);
    const meshes = drawn(v);
    expect(meshes.length).toBe(1 + v.parts.length);
    for (const m of meshes) expect(m.castShadow).toBe(true);
  });

  it('past 26 tiles it is one merged mesh that still casts a shadow', () => {
    const { v } = place('brute', 30);
    const meshes = drawn(v);
    expect(meshes.length).toBe(1);
    expect(meshes[0]).toBe(v.far);
    expect(v.far.castShadow).toBe(true);
    expect(v.far.geometry.attributes.position.count).toBeGreaterThan(0);
  });

  it('past 34 tiles it casts no shadow', () => {
    const { v } = place('brute', 50);
    expect(drawn(v)).toEqual([v.far]);
    expect(v.far.castShadow).toBe(false);
  });

  it('coming back near, it is drawn part by part again', () => {
    const { e, v } = place('gloomling', 40);
    e.x = 6;
    view.update(0.016, 2);
    expect(drawn(v).length).toBe(1 + v.parts.length);
  });

  it('a far creature struck flashes red like a near one', () => {
    const { e, v } = place('golem', 30);
    e.struck = 1;
    view.update(0.016, 2);
    expect(v.hurtMat).toBeTruthy();
    expect(v.far.material).toBe(v.hurtMat);
  });

  it('every creature of a kind shares one merged geometry', () => {
    const a = place('spitter', 30).v.far.geometry;
    const b = place('spitter', 31).v.far.geometry;
    expect(b).toBe(a);
  });

  it('big, winged and titan creatures keep every part moving at any distance', () => {
    const big = Object.keys(view.kinds).find((k) => (ENEMY_KINDS[k]?.size ?? 1) > 2.5 && !view.kinds[k].winged && !view.kinds[k].titan);
    const winged = Object.keys(view.kinds).find((k) => view.kinds[k].winged);
    for (const kind of [big, winged]) {
      const { v } = place(kind, 60);
      expect(v.far).toBeUndefined();
      expect(drawn(v).length).toBe(1 + v.parts.length);
    }
  });
});
