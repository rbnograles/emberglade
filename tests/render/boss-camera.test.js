import { describe, expect, it } from 'vitest';
import { Box3, BoxGeometry, Mesh } from 'three';
import { bossCameraBounds, bossCameraLens } from '../../src/render/cameras/boss-camera.js';

describe('boss camera framing', () => {
  it('measures the model along the camera axes even when both are turned', () => {
    const model = new Mesh(new BoxGeometry(3, 6, 12));
    const bounds = new Box3();
    model.rotation.y = Math.PI / 4;

    bossCameraBounds(model, Math.PI / 4, bounds);

    expect(bounds.max.x - bounds.min.x).toBeCloseTo(3);
    expect(bounds.max.y - bounds.min.y).toBeCloseTo(6);
    expect(bounds.max.z - bounds.min.z).toBeCloseTo(12);
  });

  it('looks higher and widens for a towering creature while keeping the hero in frame', () => {
    const small = bossCameraLens(2.2, 0, 4, 3, 8, 1.5, 16 / 9);
    const giant = bossCameraLens(2.2, 0, 4, 38, 8, 4, 16 / 9);
    const halfFov = giant.fov * Math.PI / 360;
    expect(giant.pitch).toBeGreaterThan(small.pitch);
    expect(giant.fov).toBeGreaterThan(small.fov);
    expect(giant.pitch - halfFov).toBeLessThan(Math.atan2(-2.2, 4));
    expect(giant.pitch + halfFov).toBeGreaterThan(Math.atan2(38 - 2.2, 8));
  });

  it('widens on narrow screens and keeps the lens bounded when space is tight', () => {
    const landscape = bossCameraLens(2.2, 0, 4, 6, 8, 5, 16 / 9);
    const portrait = bossCameraLens(2.2, 0, 4, 6, 8, 5, 0.5);
    expect(portrait.fov).toBeGreaterThan(landscape.fov);
    expect(portrait.fov).toBeLessThanOrEqual(110);
  });
});
