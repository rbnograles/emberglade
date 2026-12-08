import { describe, expect, it } from 'vitest';
import { SPRITE_NAMES, spriteURL } from '../../src/render/effects/fx-sprites.js';

describe('effect sprites', () => {
  it('finds an image for every sprite, the pixel sheets too', () => {
    const missing = SPRITE_NAMES.filter((name) => !spriteURL(name));
    expect(missing).toEqual([]);
  });
});
