import { describe, expect, it } from 'vitest';
import { Box3, Scene, Vector3 } from 'three';
import { ENEMY_KINDS } from '../../src/game/simulation/game.js';
import { Enemies } from '../../src/render/characters/characters.js';
import { ENEMY_RIGS } from '../../src/render/creature-rigs/creatures.js';
import { creatureSurface } from '../../src/render/creature-rigs/creature-surface.js';
import { Vox } from '../../src/render/engine/voxel.js';

describe('creature surface detail', () => {
  const sculpture = new Vox().box(-5, 0, -3, 5, 6, 2, 0x655958);

  it('adds tier-specific detail without changing geometry', () => {
    const source = sculpture.build(0.1);
    const finishes = ['common', 'legendary', 'mythical', 'abomination', 'absolute'].map((tier) => {
      const model = sculpture.build(0.1, { surface: creatureSurface({ tier, tint: 0x977675 }) });
      expect(model.pos).toEqual(source.pos);
      expect(model.idx).toEqual(source.idx);
      return model.col.join(',');
    });
    expect(new Set(finishes).size).toBe(finishes.length);
    expect(finishes).not.toContain(source.col.join(','));
  });

  it('paints matching flank marks on mirrored faces and keeps saturated accents', () => {
    const finish = creatureSurface({ tier: 'abomination', tint: 0xa83b21 });
    expect(finish(0x655958, 6, 4, 3, 4)).toBe(finish(0x655958, 6, 4, -4, 5));
    expect(finish(0xff7121, 6, 4, 3, 4)).toBe(0xff7121);
  });
});

describe('Cockatrice', () => {
  it('fits the boss mesh budget and the bestiary dimensions', () => {
    const rig = ENEMY_RIGS.cockatrice;
    const triangles = [rig.body, ...rig.parts.map((part) => part.model)].reduce((sum, mesh) => sum + mesh.idx.length / 3, 0);
    expect(triangles).toBeLessThanOrEqual(28000);
    const enemy = { id: 1, kind: 'cockatrice', x: 0, y: 0, z: 0, hp: ENEMY_KINDS.cockatrice.hp };
    const view = new Enemies(new Scene(), { enemies: [enemy], projectiles: [] });
    view.update(0, -enemy.id);
    const bounds = new Box3().setFromObject(view.shown.get(enemy.id).group);
    const size = bounds.getSize(new Vector3());
    expect(size.x).toBeCloseTo(6.7, 1);
    expect(size.y).toBeCloseTo(5.7, 1);
    expect(bounds.min.y).toBeCloseTo(0);
  });

  it('opens its hinged jaw on Plague Ring and braces for Venomous Slam', () => {
    const enemy = { id: 1, kind: 'cockatrice', x: 0, y: 0, z: 0, hp: ENEMY_KINDS.cockatrice.hp };
    const view = new Enemies(new Scene(), { enemies: [enemy], projectiles: [] });
    view.update(0, -enemy.id);
    const parts = view.shown.get(enemy.id).parts;
    const head = parts.find((part) => part.kind === 'head').mesh;
    const jaw = parts.find((part) => part.kind === 'jaw').mesh;
    const [left, right] = parts.filter((part) => part.kind === 'wing').map((part) => part.mesh);
    expect(jaw.parent).toBe(head);
    expect(jaw.rotation.z).toBeCloseTo(-Math.PI / 30);
    Object.assign(enemy, { windup: 1.25, skillShow: 2, activeSkill: { id: 'nova' } });
    view.update(0.3, 0);
    expect(head.rotation.z).toBeCloseTo(35 * Math.PI / 180);
    expect(jaw.rotation.z).toBeCloseTo(-38 * Math.PI / 180);
    expect(-left.rotation.x).toBeCloseTo(right.rotation.x);
    expect(Math.abs(left.rotation.x)).toBeLessThan(0.3);
    enemy.activeSkill = { id: 'slam' };
    view.update(0.3, 0);
    const [leg] = parts.filter((part) => part.kind === 'leg');
    expect(leg.mesh.rotation.x).toBeLessThan(0);
    expect(leg.mesh.rotation.z).toBe(0);
    expect(parts.find((part) => part.kind === 'tail').mesh.rotation.z).toBeLessThan(0);
  });
});

it('builds and poses the Manticore at its intended scale', () => {
  const rig = ENEMY_RIGS.manticore;
  const triangles = [rig.body, ...rig.parts.map((part) => part.model)].reduce((sum, mesh) => sum + mesh.idx.length / 3, 0);
  expect(triangles).toBeLessThanOrEqual(35000);
  const enemy = { id: 1, kind: 'manticore', x: 0, y: 0, z: 0, hp: ENEMY_KINDS.manticore.hp };
  const view = new Enemies(new Scene(), { enemies: [enemy], projectiles: [] });
  view.update(0, -enemy.id);
  const { group, parts } = view.shown.get(enemy.id);
  const bounds = new Box3().setFromObject(group, true);
  const size = bounds.getSize(new Vector3());
  expect(size.x).toBeCloseTo(14.4, 1);
  expect(size.y).toBeCloseTo(9.5, 1);
  expect(bounds.min.y).toBeCloseTo(0);

  enemy.previewRest = true;
  view.update(0.3, -enemy.id);
  expect(group.position.y).toBeLessThan(0);
  expect(new Box3().setFromObject(group, true).min.y).toBeCloseTo(0, 1);

  const [left, right, hind] = parts.filter((part) => part.kind === 'leg').map((part) => part.mesh);
  Object.assign(enemy, { previewRest: false, previewSprint: true });
  view.update(0.3, Math.PI / 22 - enemy.id);
  expect(left.rotation.z).toBeCloseTo(right.rotation.z);
  expect(left.rotation.z).toBeGreaterThan(0);
  expect(hind.rotation.z).toBeLessThan(0);

  Object.assign(enemy, { previewSprint: false, clawStrike: true, strike: 0.35 * 0.65 });
  view.update(0.05, -enemy.id);
  expect(left.rotation.z).toBeGreaterThan(1);
  expect(group.rotation.y).toBeGreaterThan(0);
  enemy.strike = 0.35 * 0.4;
  view.update(0.05, -enemy.id);
  expect(left.rotation.z).toBeLessThan(0);
});

it('builds the Petal hopper within the common budget and poses its hop, rest and pounce', () => {
  const rig = ENEMY_RIGS.petalhopper;
  const triangles = [rig.body, ...rig.parts.map((part) => part.model)].reduce((sum, mesh) => sum + mesh.idx.length / 3, 0);
  expect(triangles).toBeLessThanOrEqual(12000);
  const enemy = { id: 1, kind: 'petalhopper', x: 0, y: 0, z: 0, dir: 0, hp: ENEMY_KINDS.petalhopper.hp, engaged: 2 };
  const view = new Enemies(new Scene(), { enemies: [enemy], projectiles: [] });
  view.update(0, -enemy.id);
  const { group, parts } = view.shown.get(enemy.id);
  const bounds = new Box3().setFromObject(group, true);
  expect(bounds.getSize(new Vector3()).y).toBeCloseTo(0.91, 1);
  expect(bounds.min.y).toBeCloseTo(0);

  // nothing is after it: it sits down, its belly to the ground and its feet still on it
  enemy.engaged = 0;
  view.update(0.5, -enemy.id);
  expect(group.position.y).toBeLessThan(0);
  expect(new Box3().setFromObject(group, true).min.y).toBeCloseTo(0, 1);

  // at the top of a hop both hind legs trail back together
  Object.assign(enemy, { engaged: 2, moving: true });
  view.update(0.3, Math.PI / 14 - enemy.id);
  const [thigh, otherThigh] = parts.filter((part) => part.kind === 'leg' && part.mesh.position.x < 0).map((part) => part.mesh);
  expect(group.position.y).toBeGreaterThan(0.2);
  expect(thigh.rotation.z).toBeLessThan(-1.5);
  expect(otherThigh.rotation.z).toBeCloseTo(thigh.rotation.z);
  expect(parts.find((part) => part.kind === 'hock').mesh.rotation.z).toBeGreaterThan(1.5);

  // the pounce: forward, mouth wide
  Object.assign(enemy, { moving: false, strike: 0.35 * 0.45 });
  view.update(0.05, -enemy.id);
  expect(group.position.x).toBeGreaterThan(0.4);
  expect(parts.find((part) => part.kind === 'jaw').mesh.rotation.z).toBeLessThan(-0.6);
});

it('builds and poses the Stormmare at its measured scale', () => {
  const rig = ENEMY_RIGS.stormmare;
  const triangles = [rig.body, ...rig.parts.map((part) => part.model)].reduce((sum, mesh) => sum + mesh.idx.length / 3, 0);
  expect(triangles).toBeGreaterThanOrEqual(24000);
  expect(triangles).toBeLessThanOrEqual(34000);
  const enemy = { id: 1, kind: 'stormmare', x: 0, y: 0, z: 0, hp: ENEMY_KINDS.stormmare.hp };
  const view = new Enemies(new Scene(), { enemies: [enemy], projectiles: [] });
  view.update(0, -enemy.id);
  const { group, parts } = view.shown.get(enemy.id);
  const box = () => new Box3().setFromObject(group, true);
  const size = box().getSize(new Vector3());
  expect(size.x).toBeCloseTo(11.2, 1);
  expect(size.y).toBeCloseTo(8.7, 1);
  expect(box().min.y).toBeCloseTo(0);

  enemy.previewRest = true;
  for (let i = 0; i < 20; i++) view.update(0.1, -enemy.id);
  expect(group.position.y).toBeLessThan(-1);
  expect(box().min.y).toBeCloseTo(0, 1);

  const [nearFore, farFore, nearHind] = parts.filter((part) => part.kind === 'leg').map((part) => part.mesh);
  Object.assign(enemy, { previewRest: false, previewSprint: true });
  for (let i = 0; i < 20; i++) view.update(0.1, -enemy.id);
  view.update(0.1, Math.PI / 22 - enemy.id);
  expect(nearFore.rotation.z).toBeCloseTo(farFore.rotation.z);
  expect(nearFore.rotation.z).toBeGreaterThan(0.7);
  expect(nearHind.rotation.z).toBeLessThan(-0.7);
  expect(group.rotation.z).toBeCloseTo(-0.14);

  Object.assign(enemy, { previewSprint: false, clawStrike: true, strike: 0.35 * 0.65 });
  view.update(0.05, -enemy.id);
  expect(nearFore.rotation.z).toBeGreaterThan(1);
  expect(nearFore.rotation.z).toBeGreaterThan(farFore.rotation.z);
  enemy.strike = 0.35 * 0.4;
  view.update(0.05, -enemy.id);
  expect(nearFore.rotation.z).toBeLessThan(0);

  // Thunderburst: it rears on its hind legs through the wind-up
  Object.assign(enemy, { clawStrike: false, strike: 0, windup: 1, skillShow: 2, activeSkill: { id: 'barrage' } });
  view.update(0.3, -enemy.id);
  expect(group.rotation.z).toBeCloseTo(0.38, 2);
  expect(nearFore.rotation.z).toBeCloseTo(0.52, 2);
  expect(box().min.y).toBeGreaterThan(-0.3);

  // Lightning Lance: the head drops to aim the horn
  enemy.activeSkill = { id: 'line' };
  view.update(0.3, -enemy.id);
  expect(parts.find((part) => part.kind === 'head').mesh.rotation.z).toBeCloseTo(-0.34);
});
