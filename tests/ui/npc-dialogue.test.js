/**
 * @fileoverview Unit tests for RPG NPC dialogue visual assets and helpers.
 *
 * How it works:
 * Verifies that every NPC role defined in `src/game/settlements/villagers.js` resolves to an
 * existing Nano Banana portrait file under `public/portraits/`, every dialogue
 * scene backdrop resolves to an existing file under `public/scenes/`, and Hesper's
 * chapter badge formatter accurately reflects Prologue and Chapter I states.
 *
 * Why it exists:
 * Prevents broken portrait or backdrop URLs when new NPC roles are added or assets
 * are reorganized, and guards narrative chapter labels against regressions.
 *
 * Benefits:
 * Fast, deterministic Node-based validation integrated into `npm test`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { ROLES } from '../../src/game/settlements/villagers.js';
import { DIALOGUE_SCENES, portraitForRole, sceneBackdrop } from '../../src/ui/settlements/npc-dialogue.js';
import { storyChapterLabel } from '../../src/ui/story/story.js';

const PUBLIC_DIR = path.resolve(process.cwd(), 'public');

describe('NPC RPG dialogue visual assets', () => {
  it('resolves every villager role in ROLES to an existing portrait asset in public/', () => {
    for (const role of Object.keys(ROLES)) {
      const url = portraitForRole(role);
      expect(url.startsWith('/portraits/')).toBe(true);
      const diskPath = path.join(PUBLIC_DIR, url.replace(/^\//, ''));
      expect(fs.existsSync(diskPath), `Missing portrait for role "${role}" at ${diskPath}`).toBe(true);
    }
  });

  it('falls back cleanly for unknown roles', () => {
    const url = portraitForRole('mystery_wanderer');
    const diskPath = path.join(PUBLIC_DIR, url.replace(/^\//, ''));
    expect(fs.existsSync(diskPath)).toBe(true);
  });

  it('resolves every configured dialogue backdrop scene to an existing file in public/', () => {
    for (const scene of Object.keys(DIALOGUE_SCENES)) {
      const url = sceneBackdrop(scene);
      expect(url.startsWith('/scenes/')).toBe(true);
      const diskPath = path.join(PUBLIC_DIR, url.replace(/^\//, ''));
      expect(fs.existsSync(diskPath), `Missing backdrop for scene "${scene}" at ${diskPath}`).toBe(true);
    }
  });
});

describe('Hesper story chapter badge labels', () => {
  it('formats Prologue day badges and Chapter I states accurately', () => {
    expect(storyChapterLabel({ story: { done: false, day: 0 } })).toBe('Act I · Stage 1/12');
    expect(storyChapterLabel({ story: { done: false, day: 2 } })).toBe('Act I · Stage 3/12');
    expect(storyChapterLabel({ story: { done: true }, twelve: { done: false } })).toBe('Act II · The Twelve Seals');
    expect(storyChapterLabel({ story: { done: true }, twelve: { done: true } })).toBe('Act III · The Unmade Titan');
  });
});
