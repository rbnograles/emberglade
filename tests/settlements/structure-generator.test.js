import { describe, expect, it } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { StructureGenerator } from '../../src/world/settlements/structure-generator.js';
import { timberHouse } from '../../src/world/settlements/building-kit.js';
import { LighthouseGenerator } from '../../src/world/geography/lighthouse.js';
import { CottageGenerator } from '../../src/world/geography/cottage.js';
import { RuinGenerator, RestoredRuinGenerator } from '../../src/world/geography/ruin.js';
import { PierGenerator } from '../../src/world/geography/pier.js';
import { PortGenerator } from '../../src/world/geography/port.js';
import { WreckGenerator } from '../../src/world/geography/wreck.js';

class TestHouse extends StructureGenerator {
  static storeyHeight = 2;

  static layout(plan) {
    timberHouse(plan, {
      x0: 0, x1: 6, z0: 0, z1: 6, storeys: 3, front: 's',
      style: { base: 'stone_wall', upper: 'timber_wall', roof: 'pagoda', floor: 'wood_floor' },
    });
  }
}

describe('shared structure compiler', () => {
  it('rejects unknown pieces rather than passing them to the renderer', () => {
    class Invalid extends StructureGenerator {
      static layout(plan) { plan.roof(2, 3, 'pagoda_missing_0'); }
    }
    expect(() => Invalid.generate()).toThrow('tile 2,3 at layer 0: invalid roof');
  });

  it('builds a turned clay slope from individual wall blocks and a player stair', () => {
    class Roof extends StructureGenerator {
      static layout(plan) { plan.roof(0, 0, 'clay_slope_2@3'); }
    }
    const cell = Roof.generate().cells.get('0,0');
    expect(cell.roof).toBeNull();
    expect(cell.up[1].obj.t).toBe('brick_wall');
    expect(cell.up[2].obj.t).toBe('brick_wall');
    expect(cell.up[3].obj).toEqual({ t: 'brick_stairs', placed: true, rotation: 2 });
  });

  it('compiles the existing landmark types through the same checks', () => {
    const generators = [
      [LighthouseGenerator], [CottageGenerator, () => 0.5], [RuinGenerator, () => 0.5],
      [RestoredRuinGenerator], [WreckGenerator, () => 0.5], [PierGenerator, [1, 0]], [PortGenerator, [1, 0]],
    ];
    for (const [generator, arg] of generators) expect(generator.generate(arg).cells.size).toBeGreaterThan(0);
  });

  it('builds closed walls, interior lights, and clear stair turns and landings', () => {
    const { cells } = TestHouse.generate();
    expect(cells.get('0,0').obj.t).toBe('stone_wall');
    expect(cells.get('0,0').up[1].obj.t).toBe('stone_wall');
    const layer = (x, z, l) => l ? cells.get(x + ',' + z).up?.[l] : cells.get(x + ',' + z);
    for (const l of [0, 2, 4]) {
      expect([...cells.keys()].some(key => {
        const [x, z] = key.split(',').map(Number);
        return layer(x, z, l)?.obj?.t === 'lamp';
      }), 'Light on layer ' + l).toBe(true);
    }
    expect(layer(1, 2, 0).obj).toMatchObject({ t: 'stairs', rotation: 3 });
    expect(layer(1, 1, 1)).toMatchObject({ floor: 'wood_floor', obj: null });
    expect(layer(2, 1, 1).obj).toMatchObject({ t: 'stairs', rotation: 0 });
    expect(layer(2, 1, 2).floor).toBeNull();
    expect(layer(3, 1, 2)).toMatchObject({ floor: 'wood_floor', obj: null });
    expect(layer(3, 2, 2).obj).toMatchObject({ t: 'stairs', rotation: 1 });
    expect(layer(1, 3, 4)).toMatchObject({ floor: 'wood_floor', obj: null });
  });

  it('walks the palace stair seam in both directions and climbs a furnished house', () => {
    const game = new Game();
    const site = game.gen.settlementsNear(0, 0, 4000).find(st => st.layout === 'blossom_lake');
    const p = game.player;
    Object.assign(p, { x: site.x, z: site.z - 15.5, y: site.h, vy: 0 });
    const walk = (dx, dz, frames) => {
      for (let i = 0; i < frames; i++) {
        game.move(dx, dz);
        game.physics(1 / 60, false);
      }
    };
    walk(0, -0.075, 269);
    expect(p.z).toBeLessThan(site.z - 35);
    expect(p.y).toBeCloseTo(site.h + 9);
    walk(0, 0.075, 275);
    expect(p.z).toBeGreaterThan(site.z - 16);
    expect(p.y).toBeCloseTo(site.h);

    Object.assign(p, { x: site.x - 26.5, z: site.z + 10.5, y: site.h, vy: 0 });
    walk(0, 0.05, 40);
    expect(p.y).toBeCloseTo(site.h + 1);
    walk(-0.05, 0, 40);
    expect(p.y).toBeCloseTo(site.h + 2);
  });
});
