import { describe, it, expect } from 'vitest';
import { Game } from '../src/game/game.js';
import { CITY_STAGE, DEWHAVEN_TOTAL_TOTEMS } from '../src/game/story.js';
import { DEWHAVEN_BOSS_KIND, WANDERERS, WANDERER_OF, levelOf, LORE } from '../src/game/mythics.js';
import { ENEMY_RIGS } from '../src/render/creatures.js';

const hesper = { role: 'wanderer', name: 'Hesper', place: 'camp' };

function standBy(game, x, z) {
  const h = game.gen.tile(x, z).h;
  Object.assign(game.player, { x: x + 0.5, z: z + 1.2, y: h });
}

function clearRaid(game) {
  for (const e of game.enemies.filter((x) => x.raid && x.hp > 0)) {
    e.hp = 0;
  }
  game.raids.tick(0.1);
}

describe('Dewhaven 5-totem ward missions, 2 raids, and Duskmaw', () => {
  it('places 4 deterministic outlying ward totems in Dewhaven alongside Hesper house totem', () => {
    const a = new Game(null, { seed: 6, mode: 'story' });
    const b = new Game(null, { seed: 6, mode: 'story' });
    expect(a.gen.dewhavenTotems).toHaveLength(4);
    expect(a.gen.dewhavenTotems.map((t) => [t.id, t.x, t.z])).toEqual(b.gen.dewhavenTotems.map((t) => [t.id, t.x, t.z]));
    expect(a.story.totemsLitCount()).toBe(1); // 1 totem already at Hesper's house
    for (const t of a.gen.dewhavenTotems) {
      expect(a.gen.object(t.x, t.z)).toMatchObject({ t: 'dewhaven_totem', totemId: t.id, fixed: true });
      expect(a.gen.tile(t.x, t.z).water).toBe(false);
    }
  });

  it('runs the full Dewhaven arc (4 totems, 2 raids, Duskmaw) before opening the City of Beginning', () => {
    const g = new Game(null, { seed: 6, mode: 'story' });
    const s = g.story;
    // Start at Stage 3 (The Outer Wards), right after Fire, Roof, and Bed
    Object.assign(s, { met: true, day: 2, step: 0 });

    // Totem 1 (2/5)
    const [t1, t2, t3, t4] = g.gen.dewhavenTotems;
    standBy(g, t1.x, t1.z);
    expect(g.interact(t1.x, t1.z)).toBe(true);
    expect(s.totemsLitCount()).toBe(2);
    expect(s.step).toBe(1);

    // Totem 2 (3/5) -> triggers Dewhaven Raid I
    standBy(g, t2.x, t2.z);
    expect(g.interact(t2.x, t2.z)).toBe(true);
    expect(s.totemsLitCount()).toBe(3);
    expect(g.raids.current?.storyRaidId).toBe('dewhaven_1');
    expect(g.enemies.filter((e) => e.raid && e.hp > 0).length).toBeGreaterThan(0);

    // Breaching a story raid never adds a world-crumble break and can be retried by touching the totem
    g.raids.breach('raid_breach');
    expect(g.raids.breaks).toBe(0);
    expect(g.raids.current).toBeNull();
    expect(g.interact(t2.x, t2.z)).toBe(true);
    expect(g.raids.current?.storyRaidId).toBe('dewhaven_1');

    // Repel Raid I -> report to Hesper -> Stage 4 (The Gathering Dusk)
    clearRaid(g);
    expect(s.dewhavenRaidsWon).toContain('dewhaven_1');
    expect(s.current.need).toEqual({ 'talk:hesper': 1 });
    s.talkedTo(hesper);
    expect(s.day).toBe(3);

    // Totem 3 (4/5) -> triggers Dewhaven Raid II
    standBy(g, t3.x, t3.z);
    expect(g.interact(t3.x, t3.z)).toBe(true);
    expect(s.totemsLitCount()).toBe(4);
    expect(g.raids.current?.storyRaidId).toBe('dewhaven_2');
    clearRaid(g);
    expect(s.dewhavenRaidsWon).toContain('dewhaven_2');
    s.talkedTo(hesper);
    expect(s.day).toBe(4); // Stage 5: The Fifth Totem

    // Totem 4 (Duskhollow Totem) wakes Duskmaw; cannot light totem before Duskmaw falls
    standBy(g, t4.x, t4.z);
    expect(g.interact(t4.x, t4.z)).toBe(true);
    expect(s.totemsLitCount()).toBe(4);
    const boss = g.enemies.find((e) => e.kind === DEWHAVEN_BOSS_KIND && e.hp > 0);
    expect(boss).toBeTruthy();

    // Defeat Duskmaw -> permanently gone from Dewhaven and every part of the game
    g.killEnemy(boss);
    expect(s.dewhavenBossSlain).toBe(true);
    expect(g.journal.slain[DEWHAVEN_BOSS_KIND]).toBe(1);
    expect(g.spawnEnemy(t4.x + 2, t4.z + 2, DEWHAVEN_BOSS_KIND)).toBeNull();
    expect(s.wakeDewhavenBoss()).toBeNull();

    // Now kindle Totem 4 (5/5) -> report to Hesper -> City of Beginning opens!
    expect(g.interact(t4.x, t4.z)).toBe(true);
    expect(s.totemsLitCount()).toBe(DEWHAVEN_TOTAL_TOTEMS);
    expect(s.current.need).toEqual({ 'talk:hesper': 1 });
    s.talkedTo(hesper);
    expect(s.day).toBe(CITY_STAGE);
    expect(s.village?.name).toBe('City of Beginning');

    // Persistence check: after save & reload, Duskmaw still cannot spawn anywhere
    const reloaded = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(reloaded.story.dewhavenBossSlain).toBe(true);
    expect(reloaded.story.totemsLitCount()).toBe(DEWHAVEN_TOTAL_TOTEMS);
    expect(reloaded.spawnEnemy(t4.x + 2, t4.z + 2, DEWHAVEN_BOSS_KIND)).toBeNull();
  });

  it('defines Duskmaw as a story-only Legendary Lv 10 boss with a valid voxel rig', () => {
    expect(WANDERERS[DEWHAVEN_BOSS_KIND]).toMatchObject({ tier: 'legendary', story: true });
    expect(Object.values(WANDERER_OF)).not.toContain(DEWHAVEN_BOSS_KIND);
    expect(levelOf(DEWHAVEN_BOSS_KIND, 'legendary')).toBe(10);
    expect(LORE[DEWHAVEN_BOSS_KIND].name).toBe('Duskmaw');
    const rig = ENEMY_RIGS[DEWHAVEN_BOSS_KIND];
    expect(rig.parts.length).toBeGreaterThanOrEqual(7);
    const tris = (rig.body.idx.length + rig.parts.reduce((sum, p) => sum + p.model.idx.length, 0)) / 3;
    expect(tris).toBeLessThan(40000);
  });

  it('migrates legacy saves already at City of Beginning without regressing progress', () => {
    const base = new Game(null, { seed: 6, mode: 'story' });
    const raw = JSON.parse(JSON.stringify(base.serialize()));
    delete raw.story.totemsLit;
    delete raw.story.dewhavenRaidsWon;
    delete raw.story.dewhavenBossSlain;
    raw.story.met = true;
    raw.story.day = 2; // old City of Beginning index
    raw.story.step = 0;
    const loaded = new Game(raw);
    expect(loaded.story.day).toBe(CITY_STAGE);
    expect(loaded.story.totemsLitCount()).toBe(DEWHAVEN_TOTAL_TOTEMS);
    expect(loaded.story.dewhavenBossSlain).toBe(true);
  });
});
