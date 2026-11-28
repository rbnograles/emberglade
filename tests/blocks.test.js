import { describe, it, expect } from 'vitest';
import { solids, surfaces, surfaceBelow, ceilingAbove, solidAt, mine, place, rockBetween, columnOf, BLOCK, BEDROCK } from '../src/world/columns.js';

describe('a column with hollows dug in it', () => {
  const t = { h: 10, hollows: [[2, 4]], slabs: [[14, 16]] };

  it('reads as rock and open space', () => {
    expect(BLOCK).toBe(0.5);
    expect(BEDROCK).toBe(-30);
    expect(solids(t)).toEqual([[-Infinity, 2], [4, 10], [14, 16]]);
    expect(surfaces(t)).toEqual([2, 10, 16]);
    expect(surfaces({ h: 3 })).toEqual([3]);
    expect(surfaceBelow(t, 3)).toBe(2);
    expect(surfaceBelow(t, 10.1)).toBe(10);
    expect(surfaceBelow(t, 1)).toBe(-Infinity);
    expect(surfaceBelow(t, 99)).toBe(16);
  });

  it('finds the roof over a hollow and under a slab', () => {
    expect(ceilingAbove(t, 2)).toBe(4);
    expect(ceilingAbove(t, 10)).toBe(14);
    expect(ceilingAbove(t, 16)).toBe(Infinity);
    expect(ceilingAbove({ h: 0 }, 0)).toBe(Infinity);
  });

  it('is open inside a hollow up to its roof, and solid in the ground around it', () => {
    expect(solidAt(t, 2.2, 3.7)).toBe(false);
    expect(solidAt(t, 2.2, 4.2)).toBe(true);
    expect(solidAt(t, 5, 6)).toBe(true);
    expect(solidAt(t, 10.2, 11.7)).toBe(false);
    expect(solidAt(t, 13, 14.5)).toBe(true);
    expect(solidAt({ h: 5 }, 0.2, 1.7)).toBe(false); // an ordinary ledge is judged elsewhere, as before
  });
});

describe('mining a column', () => {
  it('lowers the surface when dug from above', () => {
    expect(mine({ h: 5 }, 4, 5)).toEqual({ h: 4, hollows: undefined, slabs: undefined });
    expect(mine({ h: 5 }, 4.5, 5)).toEqual({ h: 4.5, hollows: undefined, slabs: undefined });
  });
  it('leaves a hollow when dug from the side, and grows and joins hollows', () => {
    expect(mine({ h: 5 }, 1, 2)).toEqual({ h: 5, hollows: [[1, 2]], slabs: undefined });
    expect(mine({ h: 5, hollows: [[1, 2]] }, 2, 3)).toEqual({ h: 5, hollows: [[1, 3]], slabs: undefined });
    expect(mine({ h: 5, hollows: [[1, 2]] }, 3, 4)).toEqual({ h: 5, hollows: [[1, 2], [3, 4]], slabs: undefined });
    expect(mine({ h: 5, hollows: [[1, 2], [3, 4]] }, 2, 3)).toEqual({ h: 5, hollows: [[1, 4]], slabs: undefined });
  });
  it('drops the surface to the hollow floor when the roof is broken through', () => {
    expect(mine({ h: 5, hollows: [[1, 4]] }, 4, 5)).toEqual({ h: 1, hollows: undefined, slabs: undefined });
    expect(mine({ h: 5, hollows: [[1, 4.5]] }, 4.5, 5)).toEqual({ h: 1, hollows: undefined, slabs: undefined });
  });
  it('shortens, splits and removes slabs', () => {
    expect(mine({ h: 0, slabs: [[4, 8]] }, 5, 6)).toEqual({ h: 0, hollows: undefined, slabs: [[4, 5], [6, 8]] });
    expect(mine({ h: 0, slabs: [[4, 8]] }, 7.5, 9)).toEqual({ h: 0, hollows: undefined, slabs: [[4, 7.5]] });
    expect(mine({ h: 0, slabs: [[4, 8]] }, 4, 8)).toEqual({ h: 0, hollows: undefined, slabs: undefined });
  });
  it('never goes through bedrock, and mining air changes nothing', () => {
    expect(mine({ h: BEDROCK + 1 }, BEDROCK - 3, BEDROCK + 1).h).toBe(BEDROCK);
    expect(mine({ h: 5 }, 7, 8)).toEqual({ h: 5, hollows: undefined, slabs: undefined });
  });
});

describe('placing in a column', () => {
  it('raises the surface, fills hollows and makes rock overhead', () => {
    expect(place({ h: 5 }, 5, 5.5)).toEqual({ h: 5.5, hollows: undefined, slabs: undefined });
    expect(place({ h: 5 }, 8, 8.5)).toEqual({ h: 5, hollows: undefined, slabs: [[8, 8.5]] });
    expect(place({ h: 5, hollows: [[1, 3]] }, 1, 1.5)).toEqual({ h: 5, hollows: [[1.5, 3]], slabs: undefined });
    expect(place({ h: 5, hollows: [[1, 3]] }, 2.5, 3)).toEqual({ h: 5, hollows: [[1, 2.5]], slabs: undefined });
    expect(place({ h: 5, hollows: [[1, 3]] }, 1, 3)).toEqual({ h: 5, hollows: undefined, slabs: undefined });
    expect(place({ h: 5, slabs: [[8, 9]] }, 7.5, 8)).toEqual({ h: 5, hollows: undefined, slabs: [[7.5, 9]] });
  });
  it('joins the surface to rock it is built up to', () => {
    expect(place({ h: 5, slabs: [[5.5, 9]] }, 5, 5.5)).toEqual({ h: 9, hollows: undefined, slabs: undefined });
  });
  it('undoes a tunnel exactly', () => {
    let c = { h: 20 };
    c = mine(c, 3, 4);
    c = mine(c, 4, 4.5);
    expect(c.hollows).toEqual([[3, 4.5]]);
    expect(place(c, 3, 4.5)).toEqual({ h: 20, hollows: undefined, slabs: undefined });
  });
  it('measures rock and reads a column off a tile', () => {
    expect(rockBetween({ h: 5, hollows: [[1, 2]] }, 0, 3)).toBe(2);
    expect(columnOf({ h: 3, slabs: [[6, 7]] })).toEqual({ h: 3, hollows: undefined, slabs: [[6, 7]] });
  });
});
