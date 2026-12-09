import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { CAMP_WARD_HEIGHT } from '../../src/world/features/camp.js';
import { CampSmoke } from '../../src/render/effects/camp-smoke.js';
import { distantList } from '../../src/render/environment/distant.js';
import { homesteadModels } from '../../src/render/environment/homestead.js';
import { ModelSet } from '../../src/render/engine/model-set.js';
import { TotemBeams } from '../../src/render/effects/totem-beams.js';

const models = new ModelSet();
homesteadModels(models);
const modelTop = (model) => {
  const result = new THREE.Box3();
  result.setFromArray(models.get(model).pos);
  return result.max.y;
};

describe('ward totem beams', () => {
  it('keeps the lit crystal at the same height in the distant mesh and uses the empty socket model', () => {
    const gen = { tile: () => ({ h: 6 }) };
    const objects = new Map([
      ['1,1', { t: 'ward_totem', placed: true }],
      ['2,1', { t: 'dewhaven_totem', lit: true }],
      ['3,1', { t: 'dewhaven_totem' }],
    ]);
    const world = { get: (x, z) => objects.get(`${x},${z}`), getRoof: () => null, cell: () => null };
    const [camp, lit, empty] = distantList(world, gen, models, 0, 0);
    expect(camp.y + camp.scale * modelTop('ward_totem')).toBe(9);
    expect(lit.y + lit.scale * modelTop('dewhaven_totem')).toBe(9);
    expect(empty.m).toBe(models.get('dewhaven_totem_empty'));
  });

  it('starts persistent beams inside the lit crystals on their own terrain and hides the camp beam at night', () => {
    const scene = new THREE.Scene();
    const game = {
      gen: {
        camp: { totem: { x: 1, z: 2 } },
        dewhavenTotems: [{ x: 4, z: 5 }, { x: 6, z: 7 }],
        tile: (x) => ({ h: x === 1 ? 4 : 11 }),
      },
      world: { get: (x) => x === 1 ? { t: 'ward_totem' } : { t: 'dewhaven_totem', lit: x === 4 } },
    };
    const beams = new TotemBeams(scene, game);
    beams.update(0.1);
    expect(beams.pillars.size).toBe(2);
    for (const [key, x, y, z, model] of [
      ['1,2', 1.5, 4, 2.5, 'ward_totem'],
      ['4,5', 4.5, 11, 5.5, 'dewhaven_totem'],
    ]) {
      const { group, core, glow } = beams.pillars.get(key);
      expect(group.position.toArray()).toEqual([x, y, z]);
      expect(glow.position.y).toBe(modelTop(model));
      core.geometry.computeBoundingBox();
      expect(core.geometry.boundingBox.min.y).toBeCloseTo(modelTop(model) - 0.15);
    }
    game.isNight = true;
    beams.update(0.1);
    expect([...beams.pillars.keys()]).toEqual(['4,5']);
  });

  it('starts the night beam at the current crystal even if the ground has moved', () => {
    vi.stubGlobal('document', { createElement: () => ({
      getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }),
    }) });
    try {
      const game = {
        isNight: true,
        player: { x: 1.5, z: 2.5 },
        gen: {
          camp: { x: 1, z: 2, h: 4, radius: 16, totem: { x: 1, z: 2 } },
          tile: () => ({ h: 6 }),
        },
        world: { get: () => ({ t: 'ward_totem' }) },
        on() {},
      };
      const smoke = new CampSmoke(new THREE.Scene(), game);
      smoke.update(0.1);
      smoke.ward.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(smoke.wardBeamCore);
      expect(box.min.y).toBeCloseTo(6 + modelTop('ward_totem') - 0.15);
      expect(box.max.y).toBeCloseTo(4 + CAMP_WARD_HEIGHT);

      Object.assign(game.gen.camp, { wardBase: 1, wardRadius: 145, wardHeight: 145 });
      game.player.x = 140;
      smoke.update(0.1);
      smoke.ward.updateMatrixWorld(true);
      expect(smoke.ward.visible).toBe(true);
      expect(smoke.shell.scale.toArray()).toEqual([145, 145, 145]);
      box.setFromObject(smoke.wardBeamCore);
      expect(box.min.y).toBeCloseTo(6 + modelTop('ward_totem') - 0.15);
      expect(box.max.y).toBeCloseTo(146);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});