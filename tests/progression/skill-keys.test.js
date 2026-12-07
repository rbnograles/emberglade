import { describe, it, expect } from 'vitest';
import { skillSlotFor, skillKeyLabel, hotbarKeyLabel, SKILL_KEYS } from '../../src/ui/skills/skillbar.js';
import { DEFAULT_KEYS, settings } from '../../src/core/settings.js';

describe('skills on the number keys', () => {
  const keys = DEFAULT_KEYS;

  it('casts with the letter keys, and leaves 1 to 9 to the hotbar, by default', () => {
    expect(settings.skillDigits).toBe(false);
    SKILL_KEYS.forEach((k, i) => expect(skillSlotFor(keys[k], { keys, digits: false })).toBe(i));
    expect(skillSlotFor('Digit1', { keys, digits: false })).toBe(-1);
    expect(skillKeyLabel(0, { keys, digits: false })).toBe('Z');
    expect(hotbarKeyLabel(0, { digits: false })).toBe('1');
  });

  it('casts with 1 to 9 once toggled, and still with the letters', () => {
    for (let n = 1; n <= 9; n++) expect(skillSlotFor(`Digit${n}`, { keys, digits: true })).toBe(n - 1);
    expect(skillSlotFor('Digit0', { keys, digits: true })).toBe(-1);
    expect(skillSlotFor('KeyG', { keys, digits: true })).toBe(1);
    expect(skillKeyLabel(4, { keys, digits: true })).toBe('5');
    expect(hotbarKeyLabel(4, { digits: true })).toBe('Alt 5');
  });

  it('gives the numbers back to the hotbar while Alt is held or the pack is open', () => {
    expect(skillSlotFor('Digit3', { keys, digits: true, hotbar: true })).toBe(-1);
    expect(skillSlotFor('KeyZ', { keys, digits: true, hotbar: true })).toBe(0); // a skill's own key still casts
  });

  it('lets a skill key set to a number in the settings keep that number', () => {
    const mine = { ...keys, skill7: 'Digit2' };
    expect(skillSlotFor('Digit2', { keys: mine, digits: true })).toBe(6);
    expect(skillSlotFor('Digit2', { keys: mine, digits: false })).toBe(6);
  });
});
