import { describe, it, expect } from 'vitest';
import { flightBudget } from '../../src/render/engine/build-budget.js';

describe('flight build budget', () => {
  it('builds one chunk a frame while the world is built far enough ahead', () => {
    expect(flightBudget(120, 112, false)).toBe(1);
    expect(flightBudget(112, 112, true)).toBe(1);
  });
  it('gives more time the further behind it is, up to a cap', () => {
    expect(flightBudget(106, 112, false)).toBe(3);
    expect(flightBudget(96, 112, false)).toBe(6);
    expect(flightBudget(0, 112, false)).toBe(6);
  });
  it('lets a touch device, whose frames are twice as long, spend more of each', () => {
    expect(flightBudget(0, 112, true)).toBe(14);
    expect(flightBudget(40, 112, true)).toBe(14);
  });
  it('treats an unknown reach as far behind', () => {
    expect(flightBudget(undefined, 112, false)).toBe(6);
  });
});
