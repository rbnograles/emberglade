import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { ALL_SKILL_NODES } from '../../src/game/progression/skilltree.js';
import { SKILL_ART, skillArtwork } from '../../src/ui/skills/skill-icons.js';
import { skillIcon } from '../../src/ui/skills/skillbar.js';

describe('skill artwork integration', () => {
  it('maps every equipable skill, including all special arts, to its own tile', () => {
    const actives = ALL_SKILL_NODES.filter((node) => node.active);
    expect(Object.keys(SKILL_ART).sort()).toEqual(actives.map((node) => node.id).sort());
    expect(new Set(Object.values(SKILL_ART).map((bounds) => bounds.join(' '))).size).toBe(actives.length);
    for (const node of actives) expect(skillIcon(node.id)).toContain('class="skill-art"');
  });

  it('uses crop bounds within the shipped image and excludes the caption rows', () => {
    const png = readFileSync(new URL('../../public/chronicle/skill-icons-design.png', import.meta.url));
    const width = png.readUInt32BE(16), height = png.readUInt32BE(20);
    expect([width, height]).toEqual([1254, 1254]);
    const captionStarts = [160, 340, 520, 690, 863, 1019, 1190];
    for (const [x, y, w, h] of Object.values(SKILL_ART)) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(x + w).toBeLessThanOrEqual(width);
      expect(y + h).toBeLessThanOrEqual(captionStarts.find((caption) => caption > y));
    }
  });

  it('leaves unknown skills and passive nodes without an active icon', () => {
    expect(skillArtwork('unknown')).toBe('');
    expect(skillIcon('unknown')).toBe('');
    for (const node of ALL_SKILL_NODES.filter((node) => !node.active)) {
      expect(skillIcon(node.id)).toBe('');
    }
  });
});
