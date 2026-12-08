import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { ENEMY_KINDS, Game } from '../../src/game/simulation/game.js';
import { GOALS } from '../../src/game/progression/goals.js';
import { CITY_STAGE, DEWHAVEN_TOTAL_TOTEMS } from '../../src/game/story/story.js';
import { DEWHAVEN_BOSS_KIND, WANDERERS, WANDERER_OF, levelOf, LORE } from '../../src/game/creatures/mythics.js';
import { ENEMY_RIGS } from '../../src/render/creature-rigs/creatures.js';
import { planDewhavenTotems } from '../../src/world/features/camp.js';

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
  it('keeps all pedestals on the camp island when Dewhaven also covers nearby land across the sea', () => {
    const continent = (x, z) => (Math.abs(x) <= 58 && Math.abs(z) <= 58) || Math.abs(x) >= 66 || Math.abs(z) >= 66 ? 1 : -1;
    const gen = {
      seed: 6,
      type: { sea: 0 },
      continent,
      regionMap: { start: 1 },
      regionAt: () => ({ rid: 1 }),
      tile: (x, z) => ({ water: continent(x, z) < 0, h: 0 }),
      landmarkFor: () => null,
      settlementsNear: () => [],
    };
    const totems = planDewhavenTotems(gen, { x: 0, z: 0 });
    expect(totems).toHaveLength(4);
    expect(new Set(totems.map(({ x, z }) => `${x},${z}`)).size).toBe(4);
    for (const { x, z } of totems) {
      expect(Math.max(Math.abs(x), Math.abs(z))).toBeLessThanOrEqual(58);
    }
  });

  it('places 4 deterministic outlying ward pedestals in Dewhaven alongside Hesper house totem', () => {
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

  it('requires winning raids to collect Ward Totems, then Hesper directs where to place and light them', () => {
    const g = new Game(null, { seed: 6, mode: 'story' });
    const s = g.story;
    const [t1, t2, t3, t4] = g.gen.dewhavenTotems;
    // Start at Stage 3 (The First Ward Raid), right after Fire, Roof, and Bed
    Object.assign(s, { met: true, day: 2, step: 0 });

    const beams = [];
    g.on((type, data) => { if (type === 'wardbeam') beams.push(data); });

    // Empty pedestal cannot be lit before defeating a raid for a Ward Totem
    standBy(g, t1.x, t1.z);
    expect(g.interact(t1.x, t1.z)).toBe(true);
    expect(s.totemsLitCount()).toBe(1);
    expect(g.world.get(t1.x, t1.z)?.lit).toBeFalsy();
    expect(beams).toHaveLength(0);

    // Speak to Hesper -> immediately launches Dewhaven Raid I (5 real raiders, not 1 mercenary)
    s.talkedTo(hesper);
    expect(g.raids.current?.storyRaidId).toBe('dewhaven_1');
    const raid1Foes = g.enemies.filter((e) => e.raid && e.hp > 0);
    expect(raid1Foes.length).toBe(5);
    expect(s.activeObjectiveSpot()?.color).toBe('#ff5a4a');

    // Breaching Raid I adds zero world-crumble breaks and can be retried via Hesper's house ward totem
    g.raids.breach('raid_breach');
    expect(g.raids.breaks).toBe(0);
    expect(g.raids.current).toBeNull();
    standBy(g, g.gen.camp.totem.x, g.gen.camp.totem.z);
    expect(g.interact(g.gen.camp.totem.x, g.gen.camp.totem.z)).toBe(true);
    expect(g.raids.current?.storyRaidId).toBe('dewhaven_1');
    expect(g.enemies.filter((e) => e.raid && e.hp > 0).length).toBe(5);

    // Repel Raid I -> awards 2 physical Dewhaven Ward Totems in inventory
    clearRaid(g);
    expect(s.dewhavenRaidsWon).toContain('dewhaven_1');
    expect(g.inv.count('dewhaven_totem')).toBe(2);
    expect(s.current.need).toEqual({ 'talk:hesper': 1 });

    // Return to Hesper -> she tells the player to place them at Northwatch and Eastbrook
    const moveWords = s.talkedTo(hesper);
    expect(moveWords.join(' ')).toMatch(/Northwatch/i);
    expect(s.current.totemId).toBe('totem_1');

    // Place & light Northwatch Totem (2/5) via F (interact)
    standBy(g, t1.x, t1.z);
    expect(g.interact(t1.x, t1.z)).toBe(true);
    expect(s.totemsLitCount()).toBe(2);
    expect(g.inv.count('dewhaven_totem')).toBe(1);
    expect(g.world.get(t1.x, t1.z)?.lit).toBe(true);
    expect(beams).toContainEqual({ x: t1.x + 0.5, y: g.ground(t1.x, t1.z), z: t1.z + 0.5 });
    expect(s.current.totemId).toBe('totem_2');

    // Place & light Eastbrook Totem (3/5) via Right-Click (secondary) while holding dewhaven_totem
    const slotIdx = g.inv.slots.findIndex((sl) => sl?.id === 'dewhaven_totem');
    expect(slotIdx).toBeGreaterThanOrEqual(0);
    g.selected = slotIdx;
    standBy(g, t2.x, t2.z);
    g.secondary(t2.x, t2.z, true);
    expect(s.totemsLitCount()).toBe(3);
    expect(g.inv.count('dewhaven_totem')).toBe(0);
    expect(g.world.get(t2.x, t2.z)?.lit).toBe(true);
    expect(s.day).toBe(3); // Stage 4: The Second Ward Raid

    // Speak to Hesper -> launches Dewhaven Raid II (6 real raiders)
    s.talkedTo(hesper);
    expect(g.raids.current?.storyRaidId).toBe('dewhaven_2');
    expect(g.enemies.filter((e) => e.raid && e.hp > 0).length).toBe(6);

    // Repel Raid II -> awards 1 Ward Totem -> return to Hesper -> place & light Westvale (4/5)
    clearRaid(g);
    expect(s.dewhavenRaidsWon).toContain('dewhaven_2');
    expect(g.inv.count('dewhaven_totem')).toBe(1);
    s.talkedTo(hesper);
    expect(s.current.totemId).toBe('totem_3');
    standBy(g, t3.x, t3.z);
    expect(g.interact(t3.x, t3.z)).toBe(true);
    expect(s.totemsLitCount()).toBe(4);
    expect(g.inv.count('dewhaven_totem')).toBe(0);
    expect(s.day).toBe(4); // Stage 5: The Fifth Totem

    s.talkedTo(hesper);
    const fort = g.gen.fortresses.get(s.current.fortressKey);
    expect(s.activeObjectiveSpot().name).toBe(fort.name);
    standBy(g, t4.x, t4.z);
    g.interact(t4.x, t4.z);
    expect(s.wakeDewhavenBoss()).toBeNull();
    expect(s.totemsLitCount()).toBe(4);
    const camp = g.gen.camp;
    g.time = 0.7;
    expect(g.campWardAt(camp.x + 24, camp.z, camp.h)).toBe(false);
    standBy(g, fort.banner.x, fort.banner.z);
    g.interact(fort.banner.x, fort.banner.z);
    const defenders = g.mercenaries.active.filter(h => h.fortressKey === fort.key);
    expect(defenders).toHaveLength(fort.raiders + 1);
    expect(defenders.find(h => !h.isRaider)).toMatchObject({ shortName: 'Dunstan', lv: 10 });
    g.interact(fort.banner.x, fort.banner.z);
    expect(g.inv.count('dewhaven_totem')).toBe(0);
    for (const h of defenders) g.woundMercenary(h, h.maxHp + 500, 0, 0, { melee: true });
    g.interact(fort.banner.x, fort.banner.z);
    expect(g.inv.count('dewhaven_totem')).toBe(1);
    standBy(g, t4.x, t4.z);
    // Place & light Duskhollow Totem (5/5) -> report to Hesper -> City of Beginning opens!
    expect(g.interact(t4.x, t4.z)).toBe(true);
    expect(s.totemsLitCount()).toBe(DEWHAVEN_TOTAL_TOTEMS);
    expect(g.campWardAt(camp.x + 24, camp.z, camp.h)).toBe(true);
    expect(g.inv.count('dewhaven_totem')).toBe(0);
    expect(g.world.get(t4.x, t4.z)?.lit).toBe(true);
    expect(s.current.need).toEqual({ 'talk:hesper': 1 });
    s.talkedTo(hesper);
    expect(s.day).toBe(CITY_STAGE);
    expect(s.village?.name).toBe('City of Beginning');

    // Persistence check: after save & reload, lit totems stay lit and the wider ward protects the camp
    const save = JSON.parse(JSON.stringify(g.serialize()));
    const oldWestvale = `${t3.x + 300},${t3.z}`;
    save.world[oldWestvale] = save.world[`${t3.x},${t3.z}`];
    delete save.world[`${t3.x},${t3.z}`];
    const reloaded = new Game(save);
    for (const game of [g, reloaded]) {
      for (const site of game.gen.dewhavenTotems) {
        expect(game.campWardAt(site.x + 0.5, site.z + 0.5, site.h)).toBe(true);
        expect(game.campWardAt(site.x + 0.5, site.z + 0.5, site.h + 3)).toBe(true);
      }
      expect(game.campWardAt(camp.x + game.gen.camp.wardRadius + 2, camp.z, camp.h)).toBe(false);
    }
    reloaded.progress.level = 64;
    reloaded.story.talkedTo(hesper);
    expect(reloaded.story.wakeDewhavenBoss()).toBeNull();
    reloaded.progress.level = 65;
    expect(reloaded.story.talkedTo(hesper).join(' ')).toContain('Duskhollow Hunt');
    standBy(reloaded, t4.x, t4.z);
    reloaded.story.tick(2);
    const boss = reloaded.enemies.find(e => e.kind === DEWHAVEN_BOSS_KIND);
    expect(boss.kind).toBe(DEWHAVEN_BOSS_KIND);
    expect(reloaded.story.wakeDewhavenBoss()).toBe(boss);
    reloaded.killEnemy(boss);
    expect(reloaded.inv.count('dewhaven_totem')).toBe(0);
    expect(reloaded.story.dewhavenBossSlain).toBe(true);
    expect(reloaded.story.totemsLitCount()).toBe(DEWHAVEN_TOTAL_TOTEMS);
    expect(reloaded.world.get(t1.x, t1.z)?.lit).toBe(true);
    expect(reloaded.world.get(t3.x, t3.z)?.lit).toBe(true);
    expect(reloaded.world.get(t4.x, t4.z)?.lit).toBe(true);
    expect(reloaded.world.over.has(oldWestvale)).toBe(false);
    expect(reloaded.spawnEnemy(t4.x + 2, t4.z + 2, DEWHAVEN_BOSS_KIND)).toBeNull();
  });

  it('defines Duskmaw as a story-only Legendary Lv 65 boss with a valid voxel rig', () => {
    expect(WANDERERS[DEWHAVEN_BOSS_KIND]).toMatchObject({ tier: 'legendary', story: true });
    expect(Object.values(WANDERER_OF)).not.toContain(DEWHAVEN_BOSS_KIND);
    expect(levelOf(DEWHAVEN_BOSS_KIND, 'legendary')).toBe(65);
    for (const [kind, spec] of Object.entries(ENEMY_KINDS)) {
      if (spec.tier === 'legendary') expect(levelOf(kind, spec.tier), kind).toBeGreaterThanOrEqual(65);
    }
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
    expect(loaded.story.blackthornTotem).toBe(true);
  });

  it('wires dewhaven_totem into main.js USABLE interaction list and removes the #guide-story UI overlay', () => {
    const mainJs = readFileSync(new URL('../../src/main.js', import.meta.url), 'utf8');
    const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    const hudJs = readFileSync(new URL('../../src/ui/hud/hud.js', import.meta.url), 'utf8');
    expect(mainJs).toContain("'dewhaven_totem'");
    expect(mainJs).toContain('Place & light totem');
    expect(html).not.toContain('id="guide-story"');
    expect(hudJs).not.toContain('refreshGuideStory');
  });
});

describe('Intro quest auto-completion for owned or higher-tier items', () => {
  it('auto-completes axe, pickaxe, sword, bag, and armor intro goals when higher-tier gear is owned or equipped', () => {
    const g = new Game(null, { seed: 6, mode: 'story' });
    // 1. Stone axe goal auto-completes when player already carries a higher-tier copper axe
    g.goals.index = GOALS.findIndex((x) => x.need['craft:stone_axe']);
    g.inv.add('copper_axe', 1);
    expect(g.syncAutoGoals()).toBe(true);
    expect(g.goals.index).toBe(GOALS.findIndex((x) => x.need['craft:stone_axe']) + 1);

    // 2. Stone sword goal auto-completes when player already carries an iron sword
    const swordIdx = GOALS.findIndex((x) => x.need['craft:stone_sword']);
    g.goals.index = swordIdx;
    g.goals.progress = {};
    g.inv.add('iron_sword', 1);
    expect(g.syncAutoGoals()).toBe(true);
    expect(g.goals.index).toBe(swordIdx + 1);

    // 3. Wear bag & Wear armor goals both auto-complete when higher-tier bag and armor are equipped
    const bagIdx = GOALS.findIndex((x) => x.need['wear:back']);
    g.goals.index = bagIdx;
    g.goals.progress = {};
    g.inv.add('trail_pack', 1);
    g.wear(g.inv.slots.findIndex((s) => s?.id === 'trail_pack'));
    g.inv.add('iron_chestplate', 1);
    g.wear(g.inv.slots.findIndex((s) => s?.id === 'iron_chestplate'));
    expect(g.goals.index).toBe(bagIdx + 2);

    // 4. Water flask goal auto-completes (and cascades past already-owned torch & iron sword)
    const flaskIdx = GOALS.findIndex((x) => x.need['craft:flask']);
    const killIdx = GOALS.findIndex((x) => x.need.kill);
    g.goals.index = flaskIdx;
    g.goals.progress = {};
    g.inv.add('copper_flask', 1);
    expect(g.syncAutoGoals()).toBe(true);
    expect(g.goals.index).toBe(killIdx);

    // 5. Hesper's Day 2 tool step auto-completes when player already owns copper axe + iron pickaxe
    Object.assign(g.story, { met: true, day: 1, step: 0, progress: {} });
    g.inv.add('iron_pickaxe', 1);
    g.story.syncIntroSteps();
    expect(g.story.day).toBe(1);
    expect(g.story.step).toBe(1); // skipped straight past stone axe & pickaxe to shelter!
  });
});

describe('Work done for Hesper counts for the guided goals', () => {
  const goalAt = (key) => GOALS.findIndex((x) => key in x.need);

  it('does not ask for a second campfire after Hesper asked for one', () => {
    const g = new Game(null, { seed: 6, mode: 'story' });
    expect(g.goals.index).toBe(0);
    g.record('place:campfire');
    expect(g.goals.carried('place:campfire')).toBe(1);
    g.goals.index = goalAt('place:campfire');
    g.goals.progress = {};
    expect(g.syncAutoGoals()).toBe(true);
    expect(g.goals.index).toBeGreaterThan(goalAt('place:campfire'));
  });

  it('does not ask for a second shelter or a second sleep', () => {
    const g = new Game(null, { seed: 6, mode: 'story' });
    for (const key of ['place:wall', 'place:wall', 'place:wall', 'place:wall', 'place:door', 'place:bed', 'sleep']) g.record(key);
    const shelter = goalAt('place:bed');
    g.goals.index = shelter;
    g.goals.progress = {};
    expect(g.syncAutoGoals()).toBe(true);
    expect(g.goals.index).toBe(goalAt('dive')); // past the shelter and the sleep goal
  });

  it('keeps gathering lessons fresh', () => {
    const g = new Game(null, { seed: 6, mode: 'story' });
    g.record('collect:wood', 20);
    expect(g.goals.carried('collect:wood')).toBe(0);
  });

  it('counts walls placed before Hesper opens her shelter step', () => {
    const g = new Game(null, { seed: 6, mode: 'story' });
    for (const key of ['place:wall', 'place:wall', 'place:wall', 'place:wall', 'place:door', 'place:bed']) g.record(key);
    Object.assign(g.story, { met: true, day: 1, step: 1, progress: {} });
    g.story.syncIntroSteps();
    expect(g.story.step).toBe(2); // straight to "Sleep in a bed"
  });

  it('seeds an old save from the story steps already done, and saves the history', () => {
    const fresh = new Game(null, { seed: 6, mode: 'story' });
    const save = JSON.parse(JSON.stringify(fresh.serialize()));
    delete save.goals.history;
    Object.assign(save.story, { met: true, day: 2, step: 0 });
    save.goals.index = goalAt('place:campfire');
    save.goals.progress = {};
    const g = new Game(save);
    expect(g.goals.carried('place:campfire')).toBe(1);
    expect(g.goals.carried('place:wall')).toBe(4);
    expect(g.goals.carried('place:bed')).toBe(1);
    expect(g.goals.index).toBeGreaterThan(goalAt('place:campfire'));
    expect(g.goals.toJSON().history['place:campfire']).toBe(1);
  });
});
