import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { followHeight, sprintViewShare, followCameraInset, CLOSE_HEIGHT } from '../../src/render/cameras/follow-camera.js';

// a head height over time: run up a stair at `climb` tiles a second for `seconds`
const stairLag = (dt, climb = 3, seconds = 2) => {
  let head = 0, cam = 0;
  for (let t = 0; t < seconds; t += dt) {
    head += climb * dt;
    cam = followHeight(cam, head, dt);
  }
  return head - cam;
};

// the highest the camera rises through one jump (JUMP_SPEED 6.2, GRAVITY 20)
const jumpRise = (dt) => {
  let y = 0, vy = 6.2, cam = 0, top = 0;
  for (let t = 0; t < 2; t += dt) {
    vy -= 20 * dt;
    y = Math.max(0, y + vy * dt);
    cam = followHeight(cam, y, dt);
    top = Math.max(top, cam);
  }
  return top;
};

describe('close camera height', () => {
  it('trails a climb by the same amount at 30 and 144 frames a second', () => {
    const slow = stairLag(1 / 30), fast = stairLag(1 / 144);
    expect(Math.abs(fast - 3 / CLOSE_HEIGHT.rate)).toBeLessThan(0.05);
    expect(Math.abs(slow - fast)).toBeLessThan(0.05);
  });

  it('softens a jump the same way at any frame rate', () => {
    const slow = jumpRise(1 / 30), fast = jumpRise(1 / 144);
    expect(fast).toBeGreaterThan(0.3);
    expect(fast).toBeLessThan(0.75); // the head reaches about 0.95
    expect(Math.abs(slow - fast)).toBeLessThan(0.08);
  });

  it('never trails a fall or a teleport by more than maxLag', () => {
    expect(followHeight(50, 0, 1 / 60)).toBe(CLOSE_HEIGHT.maxLag);
    expect(followHeight(0, 50, 1 / 60)).toBe(50 - CLOSE_HEIGHT.maxLag);
  });

  it('opens the sprint view and closes it again', () => {
    let share = 0;
    for (let i = 0; i < 60; i++) share = sprintViewShare(share, true, 1 / 60);
    expect(share).toBeGreaterThan(0.95);
    for (let i = 0; i < 120; i++) share = sprintViewShare(share, false, 1 / 60);
    expect(share).toBeLessThan(0.01);
  });
});

it('shortens the camera arm before a wall and eases it back when the wall clears', () => {
  const focus = new THREE.Vector3(0, 1, 0);
  const desired = new THREE.Vector3(0, 1, 5);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(4, 2, 1));
  wall.position.set(0, 1, 3);
  wall.updateMatrixWorld();
  // in fast but not in one frame, so a bump does not jolt the view
  const first = followCameraInset(focus, desired, [wall], 0, 1 / 60, 0.25);
  expect(first).toBeGreaterThan(0.5);
  expect(first).toBeLessThan(2.75);
  let inset = first;
  for (let i = 0; i < 30; i++) inset = followCameraInset(focus, desired, [wall], inset, 1 / 60, 0.25);
  expect(inset).toBeCloseTo(2.75, 2);
  expect(followCameraInset(focus, desired, [], inset, 1 / 60, 0.25)).toBeGreaterThan(0);
  expect(followCameraInset(focus, desired, [], inset, 1 / 60, 0.25)).toBeLessThan(inset);
  wall.position.z = -3;
  wall.updateMatrixWorld();
  expect(followCameraInset(focus, desired, [wall], 0, 1 / 60, 0.25)).toBe(0);
});
