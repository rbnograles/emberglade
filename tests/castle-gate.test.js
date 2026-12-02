// The great gate of a castle's outer ward, and the outline round whatever a swing would take.
import { describe, it, expect } from 'vitest';
import { Game } from '../src/game/game.js';
import { STOREY } from '../src/world/worldstate.js';
import { buildModels } from '../src/render/models.js';
import { swingPiece, pieceBox } from '../src/render/piece-outline.js';

const newGame = () => new Game({ seed: 1 });
const castleOf = (g) => g.gen.settlementsNear(0, 0, 3000).find((s) => s.kind === 'castle');
// a castle walled in stone (some lands build theirs of brick), for the tests that look for a stone wall
const stoneCastleOf = (g) => g.gen.settlementsNear(0, 0, 12500).find((s) => s.kind === 'castle'
  && [...s.cells.values()].some((cell) => cell.obj?.t === 'stone_wall' && cell.up?.[6]?.obj?.t === 'battlement'));
const gateOf = (c) => ({ cx: c.x + c.court.dx, gz: c.z + c.court.dz + (c.court.gateOffsetZ ?? 132) });
const wallTileOf = (g, c) => {
  for (const [k, cell] of c.cells) {
    if (cell.obj?.t === 'stone_wall' && cell.up?.[1]?.obj?.t === 'stone_wall' && cell.up?.[6]?.obj?.t === 'battlement') {
      const [dx, dz] = k.split(',').map(Number);
      const x = c.x + dx, z = c.z + dz;
      if (g.world.getAt(x, z, 0)?.t === 'stone_wall' && g.world.getAt(x, z, 1)?.t === 'stone_wall') return { x, z };
    }
  }
  return { x: c.x + c.court.dx - 20, z: c.z + c.court.dz + (c.court.gateOffsetZ ?? 132) };
};
const models = buildModels();

describe('the great gate', () => {
  it('opens three storeys high to the spring of its arch, with a portcullis raised behind the front', () => {
    const g = newGame(), w = g.world, { cx, gz } = gateOf(castleOf(g));
    for (let x = cx - 1; x <= cx + 1; x++) for (let z = gz - 4; z <= gz; z++) {
      for (let l = 0; l < 3; l++) expect(w.getAt(x, z, l), 'nothing stands in the passage').toBeNull();
      expect(w.getAt(x, z, 3)?.t, 'the vault overhead').toMatch(/^(great_arch|portcullis)/);
    }
    expect(w.getAt(cx, gz - 1, 3).t).toBe('portcullis');
    expect(w.getAt(cx, gz, 3).t).toBe('great_arch');
    // banded columns at the jambs, inside and out, with lanterns over them where the arch springs
    for (const x of [cx - 2, cx + 2]) for (const z of [gz - 4, gz]) {
      for (let l = 0; l < 3; l++) expect(w.getAt(x, z, l).t).toBe('arch_pilaster');
      expect(w.getAt(x, z, 3).t).toBe('arch_pilaster_top');
    }
    // the inner face looks into the ward, so its pieces are turned round and their sides swap
    expect(w.getAt(cx - 1, gz - 4, 3)).toMatchObject({ t: 'great_arch_r', rotation: 3 });
  });

  it('has rooms over the arch, the crest under its teeth fifteen tiles up, and a turret under a spire', () => {
    const g = newGame(), w = g.world, { cx, gz } = gateOf(castleOf(g));
    expect([-2, -1, 0, 1, 2].map((dx) => w.getAt(cx + dx, gz, 9).t))
      .toEqual(['corbel_wall', 'banner_wall', 'crest_wall', 'banner_wall_blue', 'corbel_wall']);
    expect(w.getAt(cx, gz, 10).t).toBe('battlement');
    for (let l = 4; l < 10; l++) for (let x = cx - 1; x <= cx + 1; x++) for (let z = gz - 3; z <= gz - 1; z++) {
      expect(w.getFloor(x, z, l)).toBe('stone_floor');
      expect(w.getAt(x, z, l)).toBeNull();
    }
    expect(w.getAt(cx, gz - 1, 11).t).toBe('rose_window');
    expect(w.getRoof(cx, gz - 2, 11)).toMatch(/^spire/);
  });

  it('every piece of it has a sculpture, and the arch closes over the top of its storey', () => {
    for (const id of ['great_arch_l', 'great_arch', 'great_arch_r', 'portcullis_l', 'portcullis', 'portcullis_r', 'arch_pilaster',
      'arch_pilaster_top', 'corbel_wall', 'banner_wall', 'banner_wall_blue', 'crest_wall', 'rose_window']) {
      expect(models.get(id)?.nv, id).toBeGreaterThan(0);
    }
    // the crown slice is the band over the opening, its keystone hanging to a metre above the storey
    // and standing proud of the front; the outline hugs just that, leaving the passage under it clear
    const g = newGame(), { cx, gz } = gateOf(castleOf(g));
    const piece = swingPiece(g, cx, gz, 3), box = pieceBox(models, g.world, piece, cx, gz);
    expect(box.min[0]).toBeCloseTo(cx);
    expect(box.max[0]).toBeCloseTo(cx + 1);
    expect(box.min[1]).toBeCloseTo(piece.y + 1);
    expect(box.max[1]).toBeCloseTo(piece.y + STOREY);
    expect(box.max[2]).toBeGreaterThan(gz + 1);
  });

  it('can be walked through from the top of the cliff steps into the ward', () => {
    const g = newGame(), c = castleOf(g), { cx, gz } = gateOf(c), p = g.player;
    Object.assign(p, { x: cx + 0.5, z: gz + 3.5, vy: 0 });
    p.y = g.ground(p.x, p.z);
    for (let i = 0; i < 200; i++) {
      g.move(0, -0.05);
      g.physics(0.016, false);
    }
    expect(p.z).toBeLessThan(gz - 4);
  });
});

describe('what a swing would take, outlined', () => {
  it('outlines a castle wall as its own tile, a storey tall', () => {
    const g = newGame(), { x, z } = wallTileOf(g, stoneCastleOf(g));
    const piece = swingPiece(g, x, z, 0);
    expect(piece).toMatchObject({ kind: 'object', level: 0 });
    const { min, max } = pieceBox(models, g.world, piece, x, z), h = g.gen.tile(x, z).h;
    expect(min).toEqual([x, h, z].map((v, i) => expect.closeTo(v, 5)));
    expect(max[0]).toBeCloseTo(x + 1);
    expect(max[1]).toBeCloseTo(h + STOREY);
    expect(max[2]).toBeCloseTo(z + 1);
    // the wall's upper storey is a piece of its own, a storey higher
    const upper = pieceBox(models, g.world, swingPiece(g, x, z, 1), x, z);
    expect(upper.min[1]).toBeCloseTo(h + STOREY);
  });

  it('takes the roof first with empty hands, then what stands there, then the floor', () => {
    const g = newGame(), w = g.world, x = 3, z = 3, h = g.gen.tile(x, z).h;
    w.setFloor(x, z, 'stone_floor', 1);
    expect(swingPiece(g, x, z, 1)).toMatchObject({ kind: 'floor', floor: 'stone_floor', y: h + STOREY });
    w.setAt(x, z, 1, { t: 'stone_wall', placed: true });
    expect(swingPiece(g, x, z, 1).kind).toBe('object');
    w.setRoof(x, z, 'slate_roof', 1);
    g.inv.slots[g.selected] = null; // empty hands
    expect(swingPiece(g, x, z, 1).kind).toBe('object'); // something stands there, so the hand goes to it
    w.setAt(x, z, 1, null);
    expect(swingPiece(g, x, z, 1).kind).toBe('roof');
  });

  it('breaks the storey overhead that is aimed at, not the one underfoot', () => {
    const g = newGame(), w = g.world, { x, z } = wallTileOf(g, stoneCastleOf(g));
    const p = g.player;
    Object.assign(p, { x: x + 0.5, z: z - 1.5, vy: 0 });
    p.y = g.ground(p.x, p.z);
    for (let i = 0; i < 4; i++) g.primary(x, z, null, 1);
    expect(w.getAt(x, z, 1)).toBeNull();
    expect(w.get(x, z)).toBeTruthy();
  });
});
