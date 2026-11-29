// The great gate of a castle's outer ward, and the outline round whatever a swing would take.
import { describe, it, expect } from 'vitest';
import { Game } from '../src/game/game.js';
import { STOREY } from '../src/world/worldstate.js';
import { buildModels } from '../src/render/models.js';
import { swingPiece, pieceBox } from '../src/render/piece-outline.js';

const newGame = () => new Game({ seed: 1 });
const castleOf = (g) => g.gen.settlementsNear(0, 0, 3000).find((s) => s.kind === 'castle');
const gateOf = (c) => ({ cx: c.x + c.court.dx, gz: c.z + c.court.dz + 45 });
const models = buildModels();

describe('the great gate', () => {
  it('opens four storeys high under an arch, a fifth in the middle, with the way in kept clear', () => {
    const g = newGame(), w = g.world, { cx, gz } = gateOf(castleOf(g));
    for (let x = cx - 1; x <= cx + 1; x++) for (let z = gz - 4; z <= gz; z++) {
      for (let l = 0; l < 4; l++) expect(w.getAt(x, z, l), `open at ${l}`).toBeNull();
      expect(w.get(x, z), 'nothing stands in the passage').toBeNull();
    }
    // the vault: stone over the sides at the fifth storey, open over the middle
    expect(w.getAt(cx, gz - 2, 4)).toBeNull();
    for (const x of [cx - 1, cx + 1]) expect(w.getAt(x, gz - 2, 4).t).toMatch(/wall/);
    // the jambs: the gatehouse's walls to either side of the arch, five storeys at least
    for (const x of [cx - 2, cx + 2]) for (let l = 0; l < 5; l++) expect(w.getAt(x, gz - 2, l)?.t, `jamb ${l}`).toMatch(/wall|window|slit/);
  });

  it('has rooms over the arch that the wall-walk runs through, and a pair of round towers under spires', () => {
    const g = newGame(), c = castleOf(g), w = g.world, { cx, gz } = gateOf(c);
    for (let x = cx - 1; x <= cx + 1; x++) for (let z = gz - 3; z <= gz - 1; z++) {
      expect(w.getFloor(x, z, 6), `walk across ${x},${z}`).toBe('stone_floor');
      expect(w.getAt(x, z, 6)).toBeNull();
    }
    expect(w.getAt(cx, gz, 10).t).toBe('battlement'); // the teeth, fifteen tiles up
    for (const dx of [-5, 5]) expect(w.getRoof(cx + dx, gz - 2, 12)).toMatch(/^spire/);
  });

  it('is built of pieces that all have a sculpture, and the outline hugs a jamb of the gatehouse', () => {
    for (const id of ['great_arch_l', 'great_arch', 'great_arch_r', 'portcullis_l', 'portcullis', 'portcullis_r', 'arch_pilaster',
      'arch_pilaster_top', 'corbel_wall', 'banner_wall', 'banner_wall_blue', 'crest_wall', 'rose_window']) {
      expect(models.get(id)?.nv, id).toBeGreaterThan(0);
    }
    // a jamb of the gatehouse is a wall a storey tall, and a piece of its own on each storey
    const g = newGame(), { cx, gz } = gateOf(castleOf(g)), x = cx - 2, z = gz - 2;
    const piece = swingPiece(g, x, z, 1), box = pieceBox(models, g.world, piece, x, z);
    expect(piece).toMatchObject({ kind: 'object', level: 1 });
    expect(box.min[0]).toBeCloseTo(x);
    expect(box.max[0]).toBeCloseTo(x + 1);
    expect(box.min[1]).toBeCloseTo(piece.y);
    expect(box.max[1]).toBeCloseTo(piece.y + STOREY);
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
    const g = newGame(), { cx, gz } = gateOf(castleOf(g)), x = cx - 20, z = gz;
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
    const g = newGame(), w = g.world, { cx, gz } = gateOf(castleOf(g)), x = cx - 20, z = gz;
    const p = g.player;
    Object.assign(p, { x: x + 0.5, z: z - 1.5, vy: 0 });
    p.y = g.ground(p.x, p.z);
    for (let i = 0; i < 4; i++) g.primary(x, z, null, 1);
    expect(w.getAt(x, z, 1)).toBeNull();
    expect(w.get(x, z)).toBeTruthy();
  });
});
