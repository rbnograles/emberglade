import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { FX_VARIANTS, programKey } from '../../src/render/effects/fx-programs.js';
import { SkillFx } from '../../src/render/effects/skillfx.js';

const stubGame = () => ({
  on: () => {}, topAt: () => 0, ground: () => 0, player: { x: 0, z: 0, y: 0 }, arrows: [], quakes: [],
  actives: { shots: [], zones: [], buffs: [], ward: null, dash: null, phoenix: null },
});
// The sparks load two little textures; here an image that never arrives is enough (as in ui.test.js).
globalThis.document ??= { createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {}, setAttribute() {} }) };

describe('skill effect shader programs', () => {
  it('keeps one live material for every kind of material the effects make', () => {
    const keys = new Set(FX_VARIANTS.map(programKey));
    const made = [];
    const scene = new THREE.Scene();
    const fx = new SkillFx(scene, stubGame()); // its sparks and aura are made once and kept: not counted
    const add = scene.add.bind(scene);
    scene.add = (...objs) => {
      for (const o of objs) o.traverse((m) => m.material && made.push(...[].concat(m.material)));
      return add(...objs);
    };
    fx.ring(0, 0, 2, 0xff0000);
    fx.event('quake', { x: 0, z: 0, r: 4, innerR: 1, y: 0, look: 'slam' });
    for (const look of ['haki', 'quake', 'stars', 'space', 'decree', 'still', null]) fx.event('skill', { kind: 'burst', r: 4, look, id: 'test' });
    for (let i = 0; i < 40; i++) fx.update(0.05, i * 0.05); // let the passing effects grow their parts
    expect(made.length).toBeGreaterThan(0);
    for (const m of made) expect(keys.has(programKey(m)), programKey(m)).toBe(true);
  });

  it('names a program apart only by what three.js builds it from', () => {
    const a = new THREE.MeshBasicMaterial({ color: 0xff0000, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const b = new THREE.MeshBasicMaterial({ color: 0x00ff00, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, fog: false });
    expect(programKey(a)).toBe(programKey(b));
    expect(programKey(a)).not.toBe(programKey(new THREE.MeshLambertMaterial({ flatShading: true })));
  });
});

describe('live skill effects are capped by quality', () => {
  it('ends the oldest passing effect early once the cap is reached', () => {
    const fx = new SkillFx(new THREE.Scene(), stubGame());
    fx.setEffects(0.35);
    const ended = [];
    for (let i = 0; i < fx.maxFx + 5; i++) fx.play(10, () => {}, () => ended.push(i));
    expect(fx.fx.length).toBe(fx.maxFx);
    expect(ended).toEqual([0, 1, 2, 3, 4]);
  });

  it('draws fewer sparks at a lower share, and all of them at full', () => {
    const fx = new SkillFx(new THREE.Scene(), stubGame());
    const all = fx.sparks.items.length;
    fx.setEffects(0.35);
    for (let i = 0; i < all; i++) fx.sparks.one('square', 0, 0, 0, 0xffffff);
    expect(fx.sparks.items.filter((it) => it.sprite.visible).length).toBe(fx.sparks.limit);
    expect(fx.sparks.limit).toBeLessThan(all);
    fx.setEffects(1);
    expect(fx.sparks.limit).toBe(all);
  });
});

it('builds the overhead seal in layers, flares on release and clears both circles', () => {
  const scene = new THREE.Scene(), game = stubGame(), fx = new SkillFx(scene, game);

  game.actives.meteor = {};
  fx.meteorCastFx({ phase: 'channel', time: 2 });
  const entry = fx.meteorCircle.entry;
  const rays = scene.getObjectByName('cast-rays'), glyphs = scene.getObjectByName('cast-glyphs');
  expect(rays).toBeDefined();
  expect(glyphs.material.map).toBeTruthy();
  entry.update(0.2, 0.2);
  const early = rays.material.opacity, angle = glyphs.parent.rotation.y;
  entry.update(1.9, 0.1);
  expect(glyphs.parent.rotation.y).not.toBe(angle);
  expect(rays.material.opacity).toBeGreaterThan(early);
  const charged = rays.material.opacity;
  fx.meteorCircle.flare = 2;
  entry.update(2.01, 0.01);
  expect(rays.material.opacity).toBeGreaterThan(charged);
  const peak = rays.material.opacity;
  fx.reduceFlash = true;
  entry.update(2.01, 0);
  expect(rays.material.opacity).toBeLessThan(peak);
  entry.update(2.51, 0.5);
  expect(rays.material.opacity).toBe(0);
  entry.dispose();
  expect(scene.getObjectByName('cast-rays')).toBeUndefined();
  expect(scene.getObjectByName('cast-glyphs')).toBeUndefined();
});
