import { describe, expect, it } from 'vitest';
import { ITEMS } from '../../src/game/equipment/items.js';
import { OBJECTS } from '../../src/world/features/objects.js';
import { Plan } from '../../src/world/settlements/structures.js';
import { buildQuestHouse, QUEST_HOUSE_STYLE } from '../../src/world/settlements/quest-houses.js';
import { campAtSpot, campWardContains, CAMP_RADIUS, CAMP_WARD_HEIGHT } from '../../src/world/features/camp.js';
import { Game } from '../../src/game/simulation/game.js';
import { blockHeight, materialAt, PLACEABLE } from '../../src/world/terrain/blocks.js';
import { CUBE, solidAt } from '../../src/world/terrain/columns.js';
import { Worldgen } from '../../src/world/generation/worldgen.js';
import { buildModels } from '../../src/render/engine/models.js';

function walk(game, dx, dz, steps) {
  for (let i = 0; i < steps; i++) {
    game.move(dx, dz);
    game.physics(0.025, false);
  }
}

describe('quest buildings', () => {
  it('assembles each home from placeable pieces and supported roof stairs', () => {
    for (const design of new Set(['camp', ...Object.values(QUEST_HOUSE_STYLE)])) {
      const plan = new Plan();
      buildQuestHouse(plan, design, 0);
      const pieces = new Set();
      for (const cell of plan.cells.values()) {
        const levels = [cell, ...Array.from({ length: 16 }, (_, i) => cell.up?.[i + 1])];
        for (const [i, level] of levels.entries()) {
          if (!level) continue;
          expect(level.roof, design).toBeNull();
          if (level.floor) expect(PLACEABLE[level.floor], level.floor).toBeTruthy();
          if (!level.obj) continue;
          const t = level.obj.t;
          pieces.add(t);
          expect(ITEMS[t]?.place, t).toBe(t);
          if (i) expect(level.floor || (levels[i - 1]?.obj && !OBJECTS[levels[i - 1].obj.t].stairs), `${design} ${i} ${t}`).toBeTruthy();
          if (OBJECTS[t].stairs) expect(levels[i + 1]?.obj || levels[i + 1]?.floor, `${design} ${i} ${t}`).toBeFalsy();
        }
      }
      for (const id of ['door', 'bed', 'lamp', 'table', 'arch_bracket', 'glass_pane']) expect(pieces.has(id), design).toBe(true);
    }
  });

  it('generates Hesper’s house as cube columns at the saved camp anchor', () => {
    const gen = new Worldgen(1, 'continents');
    gen.natural = () => ({ h: 4.5, biome: 'meadow' });
    const camp = campAtSpot(gen, 50, 60);
    gen.setCamp(camp);
    const tile = (dx, dz) => gen.tile(camp.x + dx, camp.z + dz);
    const at = (dx, y, dz) => materialAt(gen.seed, tile(dx, dz), camp.x + dx, camp.h + y, camp.z + dz);
    expect(at(-3, 0, -10)).toBe('stone_bricks');
    expect(at(0, 5, -10)).toBe('dark_oak_planks');
    expect(solidAt(tile(1, -10), camp.h + 4, camp.h + 6)).toBe(false);
    expect(at(0, 11, -7)).toBe('deepslate');
    const slope = camp.cells.get('0,-6');
    const roofLevel = camp.h + 10 - tile(0, -6).h;
    expect(slope.up[roofLevel].obj).toMatchObject({ t: 'deepslate_stairs', rotation: 3 });
    expect(at(-4, 11, -7)).toBe('cobblestone');
    expect(at(-2, 11, -10)).toBe('stone_bricks');
    expect(at(0, 3, -14)).toBe('deepslate');
    const pieces = [...camp.houseColumns.values()].flatMap(({ put }) => put);
    expect(pieces.every(([lo, hi, id]) => hi - lo === CUBE && blockHeight(id) === CUBE && PLACEABLE[id])).toBe(true);
    expect(solidAt(tile(2, -7), camp.h + 0.01, camp.h + 1.5)).toBe(false);
    expect(tile(0, -7).slabs).toContainEqual([camp.h + 3, camp.h + 4]);
    expect(gen.object(camp.x + 1, camp.z - 7)?.t).toBe('door');
    // Totem sits at the exact ward center with open sky above it, and every cabin block fits inside the dome.
    expect(camp.totem).toEqual({ x: camp.x, z: camp.z });
    expect(camp.houseColumns.has('0,0')).toBe(false);
    for (const [key, col] of camp.houseColumns) {
      const [dx, dz] = key.split(',').map(Number);
      const topY = Math.max(...col.put.map(([, hi]) => hi));
      for (const ox of [0, 1]) for (const oz of [0, 1]) {
        expect(campWardContains(camp, camp.x + dx + ox, camp.z + dz + oz, topY), `${key} corner (${ox},${oz})`).toBe(true);
      }
    }

    const roof = tile(0, -7);
    const top = camp.h + 12;
    const edited = { h: roof.h, slabs: [[camp.h + 3, camp.h + 4], [top - 2, top - 1]], put: roof.put.slice(0, -1) };
    gen.setGround(camp.x, camp.z - 7, edited);
    expect(tile(0, -7).slabs.at(-1)[1]).toBe(top - 1);
  });

  it('protects the round camp volume at night and clears it at dawn', () => {
    const camp = campAtSpot({ natural: () => ({ h: 0 }) }, 50, 60);
    const g = { gen: { camp }, isNight: false };
    const inside = [54.5, 60.5, 1], outside = [50.5 + CAMP_RADIUS + 1, 60.5, 1];
    const ward = Game.prototype.campWardAt.bind(g);
    expect(ward(...inside)).toBe(false);
    g.isNight = true;
    expect(ward(...inside)).toBe(true);
    expect(ward(...outside)).toBe(false);
    expect(campWardContains(camp, 50.5, 60.5, CAMP_WARD_HEIGHT + 1)).toBe(false);
  });

  it('matches each camp approach stair to the next landing and the surrounding ground', () => {
    for (const drop of [1, 2, 3]) {
      const camp = campAtSpot({ natural: (_, z) => ({ h: z < CAMP_RADIUS ? 4 : 4 - drop }) }, 0, 0);
      let uphill = camp.h;
      for (let z = CAMP_RADIUS; camp.approach.has(`0,${z}`); z++) {
        const base = camp.approach.get(`0,${z}`);
        const type = camp.cells.get(`0,${z}`).obj?.t;
        expect(base + (OBJECTS[type]?.rise ?? 0)).toBe(uphill);
        uphill = base;
      }
      expect(uphill).toBe(4 - drop);
    }
  });

  it('closes the underside of ceiling and roof blocks', () => {
    const models = buildModels();
    for (const id of ['plank_block_surface', 'stone_surface', 'brick_block_surface', 'wood_wall', 'stairs', 'stone_stairs', 'blossom_stairs', 'frost_stairs', 'verdigris_stairs']) {
      const model = models.get(id);
      expect(model.norm.some((normal, i) => i % 3 === 1 && normal === -1 && model.pos[i] === 0), id).toBe(true);
    }
  });

  it('uses authentic Minecraft 2-step L-shaped stair risers across all stair materials', () => {
    const models = buildModels();
    for (const id of [
      'stairs', 'acacia_stairs', 'deepslate_stairs', 'cut_copper_stairs',
      'stone_stairs', 'brick_stairs', 'blossom_stairs', 'frost_stairs', 'verdigris_stairs', 'stone_steps',
    ]) {
      const { pos, norm } = models.get(id);
      const heights = [...new Set(pos.filter((v, i) => i % 3 === 1 && norm[i] === 1).map((h) => Number(h.toFixed(6))))].sort((a, b) => a - b);
      const rise = id === 'stone_steps' ? 0.75 : 1;
      expect(heights, id).toEqual([rise / 2, rise]);
    }
  });

  it('keeps the open door leaf inside its tile', () => {
    const { pos } = buildModels().get('door_open');
    expect(pos.every((v, i) => i % 3 === 1 || Math.abs(v) <= 0.5)).toBe(true);
  });

  it('lets the player follow the camp path and climb to Hesper’s loft', () => {
    const g = new Game(null, { seed: 1, mode: 'story' });
    const p = g.player;
    const camp = g.gen.camp;
    Object.assign(p, { x: camp.x + 2.5, z: camp.z + 0.5, y: camp.h, vy: 0 });
    walk(g, 0.08, 0, 25);
    walk(g, 0, -0.07, 100);
    expect(p.x).toBeCloseTo(camp.x + 4.5);
    expect(p.z).toBeCloseTo(camp.z - 6.5);
    expect(g.interact(camp.x + 1, camp.z - 7)).toBe(true);
    walk(g, -0.075, 0, 53);
    expect(p.x).toBeLessThan(camp.x + 1);

    Object.assign(p, { x: camp.x + 1.5, z: camp.z - 7.5, y: camp.h, vy: 0 });
    walk(g, -0.04, 0, 75);
    expect(p.y - camp.h).toBeCloseTo(2);
    walk(g, 0, 0.04, 75);
    expect(p.y - camp.h).toBeCloseTo(4);
  });

  it('lets the player enter the raised treehouse and climb every hermitage loft', () => {
    const g = new Game(null, { seed: 1, mode: 'story' });
    const site = g.gen.hermitages.find(({ pathId }) => pathId === 'hunter');
    const p = g.player;
    Object.assign(p, { x: site.x + 0.5, z: site.z + 0.5, y: site.h, vy: 0 });
    walk(g, 0, -0.075, 77);
    expect(p.y - site.h).toBeCloseTo(2);
    expect(g.interact(site.x, site.z - 6)).toBe(true);
    walk(g, 0, -0.075, 20);
    expect(p.z).toBeLessThan(site.z - 6);
    expect(p.y - site.h).toBeCloseTo(2);

    for (const home of g.gen.hermitages) {
      const floor = home.h + (home === site ? 2 : 0);
      Object.assign(p, { x: home.x - 0.5, z: home.z - 5.75, y: floor, vy: 0 });
      walk(g, 0, -0.075, 23);
      expect(p.y - floor, home.pathId).toBeCloseTo(1);
      walk(g, 0.075, 0, 25);
      expect(p.y - floor, home.pathId).toBeCloseTo(2);
    }
  });
});
