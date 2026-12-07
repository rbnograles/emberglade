import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { ITEMS } from '../../src/game/equipment/items.js';
import { weaponClassOf } from '../../src/game/equipment/weapons.js';
import { FX_VARIANTS, programKey } from '../../src/render/effects/fx-programs.js';
import { SkillFx } from '../../src/render/effects/skillfx.js';

// The sky dive's look (a double tap of Space in flight) and what each melee weapon draws on a blow.
// Both only read the game: a stub with a player and an event list is enough to run them.

globalThis.document ??= { createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {}, setAttribute() {} }) };

const stub = () => {
  const subs = [];
  return {
    on: (fn) => subs.push(fn),
    emit: (type, data) => subs.forEach((fn) => fn(type, data)),
    topAt: () => 0, ground: () => 0, hasEffect: () => false,
    player: { x: 0, z: 0, y: 0 }, arrows: [], quakes: [], soarDropping: false,
    actives: { shots: [], zones: [], buffs: [], ward: null, dash: null, phoenix: null },
  };
};
const stage = () => {
  const g = stub(), scene = new THREE.Scene(), fx = new SkillFx(scene, g);
  fx.camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 500);
  fx.camera.position.set(0, 4, -9);
  const before = new Set();
  scene.traverse((o) => before.add(o));
  const made = () => {
    const list = [];
    scene.traverse((o) => !before.has(o) && !o.isSprite && list.push(o));
    return list;
  };
  return { g, scene, fx, made };
};
const keys = new Set(FX_VARIANTS.map(programKey));
const unwarmed = (objects) => [...new Set(objects.flatMap((o) => [].concat(o.material ?? []).map(programKey)).filter((k) => !keys.has(k)))];

describe('the sky dive', () => {
  it('lights a seal under the diver, leaves rings in the air on the way down, and clears up when it lands', () => {
    const { g, fx, made } = stage();
    g.player.y = 40;
    g.soarDropping = true;
    g.emit('soardive', { x: 0, y: 40, z: 0, floor: 0, fire: false });
    expect(fx.dive).toBeTruthy();
    const seal = fx.dive.seal.group;
    let rings = 0, bad = [];
    for (let t = 0; t < 1.5; t += 0.05) {
      g.player.y = Math.max(0, g.player.y - 24 * 0.05);
      fx.update(0.05, t);
      rings = Math.max(rings, fx.rings.length);
      bad = bad.concat(unwarmed(made()));
    }
    expect(rings).toBeGreaterThan(3); // the tunnel of rings
    expect(seal.position.y).toBeCloseTo(0.16, 5); // the seal lies on the ground below
    expect(seal.scale.x).toBeGreaterThan(3); // and has grown as the diver neared it
    expect(bad).toEqual([]);

    g.soarDropping = false;
    g.emit('soarimpact', { phase: 'land', dive: true, x: 0, y: 0, z: 0, radius: 4 });
    fx.update(0.05, 2);
    expect(fx.dive).toBeNull();
    expect(seal.parent).toBeNull();
    expect(fx.zaps.length).toBeGreaterThan(3); // lightning crawls out from the landing
    expect(unwarmed(made())).toEqual([]);
    for (let t = 0; t < 3; t += 0.05) fx.update(0.05, 2 + t);
    expect(made()).toEqual([]);
  });

  it('keeps a plain hard landing to its rings, with no dive burst', () => {
    const { g, fx } = stage();
    g.emit('soarimpact', { phase: 'land', dive: false, x: 0, y: 0, z: 0, radius: 4 });
    expect(fx.zaps).toHaveLength(0);
    expect(fx.rings).toHaveLength(2);
  });

  it('is calmer with reduce flashing: no star, fewer bolts', () => {
    const { g, fx } = stage();
    fx.reduceFlash = true;
    g.emit('soarimpact', { phase: 'land', dive: true, x: 0, y: 0, z: 0, radius: 4 });
    expect(fx.zaps).toHaveLength(3);
  });
});

describe('melee weapon effects', () => {
  const melee = Object.keys(ITEMS).filter((id) => ITEMS[id].weapon);

  it('draws a blow for every melee weapon and leaves nothing behind', () => {
    expect(melee.length).toBeGreaterThan(30);
    const { g, fx, made } = stage();
    for (const id of melee) {
      const def = ITEMS[id];
      for (let swing = 0; swing < 4; swing++) {
        g.emit('weaponfx', { weaponId: id, kind: 'melee', x: 2, y: 1, z: 0, dx: 1, dz: 0, power: def.weapon, cleave: def.cleave ?? 0, stun: def.stun ?? 0.25, great: def.great ?? 1, edge: null });
        if (!swing) expect(made().length, id).toBeGreaterThan(0);
        expect(unwarmed(made()), id).toEqual([]);
        fx.update(0.1, swing * 0.1);
      }
      for (let t = 0; t < 3; t += 0.1) fx.update(0.1, t);
      expect(made(), id).toEqual([]);
      expect(fx.puffs, id).toHaveLength(0);
    }
  });

  it('gives a plain sword a cut of its own', () => {
    const { g, fx, made } = stage();
    expect(weaponClassOf('iron_sword')).toBe('sword');
    g.emit('weaponfx', { weaponId: 'iron_sword', kind: 'melee', x: 2, y: 1, z: 0, dx: 1, dz: 0, power: 7, cleave: 0, stun: 0.25, great: 1, edge: null });
    expect(made().length).toBeGreaterThan(0);
    expect(fx.fx).toHaveLength(1); // one cut, no sweep over the ground
  });

  it('throws a blade wave from the weapons whose descriptions promise one', () => {
    const { g, fx } = stage();
    const waves = [], wave = fx.bladeWave.bind(fx);
    fx.bladeWave = (d, ...rest) => (waves.push(d.weaponId), wave(d, ...rest));
    for (const id of ['titan_eclipse_edge', 'abyss_reaper', 'ex_blade', 'iron_sword', 'dawnbreaker_blade', 'cataclysm_greatsword']) {
      g.emit('weaponfx', { weaponId: id, kind: 'melee', x: 2, y: 1, z: 0, dx: 1, dz: 0, power: 40, cleave: 0.5, stun: 0.25, great: 1, edge: null });
    }
    expect(waves).toEqual(['titan_eclipse_edge', 'ex_blade', 'dawnbreaker_blade', 'cataclysm_greatsword']);
  });
});
