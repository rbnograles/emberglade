import { describe, it, expect, vi } from 'vitest';
import { Worldgen } from '../../src/world/generation/worldgen.js';
import { planCamp, friendlyGround, CAMP_RADIUS, CAMP_CLEAR_OF_SETTLEMENTS, CAMP_CLEAR_OF_LANDMARKS } from '../../src/world/features/camp.js';
import { LCELL } from '../../src/world/geography/landmarks.js';
import { Game } from '../../src/game/simulation/game.js';
import { BLOCK } from '../../src/world/terrain/columns.js';
import { HESPER_ID } from '../../src/game/settlements/villagers.js';
import { ACT_I, CITY_STAGE, TRIALS_START } from '../../src/game/story/story.js';
import { questMark } from '../../src/render/characters/characters.js';
import { slotInfo } from '../../src/game/persistence/save.js';

const withCamp = (seed) => {
  const gen = new Worldgen(seed, 'continents');
  gen.setCamp(planCamp(gen));
  return gen;
};

describe("Hesper's camp", () => {
  it('is planned the same for the same seed, and elsewhere for another', () => {
    const a = planCamp(new Worldgen(1, 'continents')), b = planCamp(new Worldgen(1, 'continents'));
    const c = planCamp(new Worldgen(2, 'continents'));
    expect([a.x, a.z]).toEqual([b.x, b.z]);
    expect([a.x, a.z]).not.toEqual([c.x, c.z]);
  });

  it('stands on friendly lowland, clear of settlements and landmarks', { timeout: 30000 }, () => {
    for (const seed of [1, 2, 3]) {
      const gen = new Worldgen(seed, 'continents'), camp = planCamp(gen);
      expect(friendlyGround(gen, camp.x, camp.z, 1)).toBe(true); // the start region lies inland, so the sea need not be near
      expect(gen.settlementsNear(camp.x, camp.z, CAMP_CLEAR_OF_SETTLEMENTS)).toEqual([]);
      for (let cz = Math.floor((camp.z - 60) / LCELL); cz <= Math.floor((camp.z + 60) / LCELL); cz++) {
        for (let cx = Math.floor((camp.x - 60) / LCELL); cx <= Math.floor((camp.x + 60) / LCELL); cx++) {
          const lm = gen.landmarkFor(cx, cz);
          if (lm) expect(Math.max(Math.abs(lm.x - camp.x), Math.abs(lm.z - camp.z))).toBeGreaterThan(CAMP_CLEAR_OF_LANDMARKS + lm.radius);
        }
      }
    }
  });

  it('lays out a furnished cabin, ward and fire on a level, circular clearing', () => {
    const gen = withCamp(1), c = gen.camp;
    expect(c.radius).toBeGreaterThan(9);
    expect(c.totem).toEqual({ x: c.x, z: c.z });
    expect(gen.object(c.totem.x, c.totem.z)).toMatchObject({ t: 'ward_totem', fixed: true });
    for (const [dx, dz] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) {
      expect(gen.object(c.totem.x + dx, c.totem.z + dz)).toBeNull();
    }
    expect(gen.object(c.fire.x, c.fire.z)).toMatchObject({ t: 'campfire', fixed: true });
    expect(c.cells.get('1,-7').obj).toMatchObject({ t: 'door', rotation: 1 });
    expect(c.cells.get('-1,-9').obj.t).toBe('bed');
    expect(gen.campAt(c.x + c.radius, c.z + c.radius)).toBeNull();
    expect(gen.object(c.fire.x - 2, c.fire.z)).toMatchObject({ t: 'chair' });
    expect(gen.object(c.fire.x + 2, c.fire.z)).toMatchObject({ t: 'chair' });
    expect(gen.object(c.x + 1, c.z + 2)).toBe(null); // nothing wild grows inside it
    for (let dz = -CAMP_RADIUS; dz <= CAMP_RADIUS; dz++) {
      for (let dx = -CAMP_RADIUS; dx <= CAMP_RADIUS; dx++) {
        if (Math.hypot(dx, dz) > CAMP_RADIUS) continue;
        const t = gen.tile(c.x + dx, c.z + dz);
        expect(t.settled).toBe(true);
        expect(t.water).toBe(false);
        expect(t.h).toBe(c.houseColumns.get(`${dx},${dz}`)?.h ?? c.approach.get(`${dx},${dz}`) ?? c.h);
        expect(gen.campAt(c.x + dx, c.z + dz)).toBe(c);
      }
    }
    expect(gen.campAt(c.x + CAMP_RADIUS + 1, c.z)).toBe(null);
    expect(c.hesper).toEqual({ x: c.x + 1.5, z: c.z + 1.5 });
  });

  it('reports the ward state and takes camp flags once, with room in the bag', () => {
    const g = new Game(null, { seed: 1, mode: 'story' }), c = g.gen.camp;
    const toast = vi.spyOn(g, 'toast');
    const standBy = (x, z) => Object.assign(g.player, { x: x + 0.5, z: z + 1.5, y: c.h });
    standBy(c.totem.x, c.totem.z);
    g.time = 0.25;
    expect(g.interact(c.totem.x, c.totem.z)).toBe(true);
    expect(toast).toHaveBeenLastCalledWith(expect.stringMatching(/dusk/i));
    g.time = 0.75;
    expect(g.interact(c.totem.x, c.totem.z)).toBe(true);
    expect(toast).toHaveBeenLastCalledWith(expect.stringMatching(/active/i));

    const [key] = [...c.cells].find(([, cell]) => cell.obj?.t === 'camp_flag');
    const [dx, dz] = key.split(',').map(Number), x = c.x + dx, z = c.z + dz;
    expect(g.interact(x, z)).toBe(false);
    standBy(x, z);
    const limit = g.inv.limit;
    g.inv.limit = 0;
    expect(g.interact(x, z)).toBe(true);
    expect(g.world.get(x, z)?.t).toBe('camp_flag');
    g.inv.limit = limit;
    expect(g.interact(x, z)).toBe(true);
    expect(g.interact(x, z)).toBe(false);
    expect(g.inv.count('camp_flag')).toBe(1);
    const saved = JSON.parse(JSON.stringify(g.serialize()));
    saved.gen = 10;
    saved.player.checkpoints.camp = { kind: 'camp', x: c.x, z: c.z + 3, l: 0, order: 1 };
    const loaded = new Game(saved);
    expect(loaded.world.get(x, z)).toBeNull();
    expect(loaded.inv.count('camp_flag')).toBe(1);
    expect(loaded.player.checkpoints.camp).toMatchObject(c.fire);
  });

  it('is only in the world once it has been set, and tiles seen before then are forgotten', () => {
    const gen = new Worldgen(1, 'continents'), camp = planCamp(gen);
    expect(gen.campAt(camp.x, camp.z)).toBe(null);
    expect(gen.tile(camp.x, camp.z).settled).toBeUndefined();
    gen.setCamp(camp);
    expect(gen.tile(camp.x, camp.z).settled).toBe(true);
  });

  it('grows harvestable crops beside the plaza and remembers a harvested plot', () => {
    const g = new Game(null, { seed: 1, mode: 'story' }), c = g.gen.camp;
    const plots = [...c.cells].filter(([, cell]) => cell.obj?.t === 'soil');
    expect(new Set(plots.map(([, cell]) => cell.obj.species))).toEqual(new Set(['wheat', 'carrot', 'turnip', 'pumpkin']));
    const [key, cell] = plots.find(([, cell]) => cell.obj.species === 'carrot');
    const [dx, dz] = key.split(',').map(Number), x = c.x + dx, z = c.z + dz;
    expect(cell.floor).toBeNull();
    expect(Math.abs(dx)).toBeGreaterThan(4);
    Object.assign(g.player, { x: x + 0.5, z: z + 1.5, y: c.h });
    const before = g.inv.count('carrot');
    g.primary(x, z);
    expect(g.inv.count('carrot')).toBeGreaterThan(before);
    expect(g.world.get(x, z)?.crop).toBe(-1);
    const loaded = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(loaded.world.get(x, z)?.crop).toBe(-1);
  });
});

describe('where a Story or Exploration world begins', () => {
  it('wakes a Story player 8 to 12 tiles from the camp center', () => {
    const g = new Game(null, { seed: 1, mode: 'story' }), c = g.gen.camp, s = g.player.spawn;
    const d = Math.hypot(s.x - c.x, s.z - c.z);
    expect(d).toBeGreaterThanOrEqual(8);
    expect(d).toBeLessThanOrEqual(12);
    expect(g.gen.tile(s.x, s.z).water).toBe(false);
    expect(g.player.x).toBe(s.x + 0.5);
    expect(g.story.mode).toBe('story');
    expect(g.story.seen).toBe(true);
    expect(g.territories.near(c.x, c.z, 150)).toEqual([]); // the camp keeps clear of the great creatures
  });

  it('wakes an Exploration player 300 to 700 tiles from it', { timeout: 30000 }, () => {
    for (const seed of [1, 2]) {
      const g = new Game(null, { seed, mode: 'exploration' }), c = g.gen.camp, s = g.player.spawn;
      const d = Math.hypot(s.x - c.x, s.z - c.z);
      expect(d).toBeGreaterThanOrEqual(300);
      expect(d).toBeLessThanOrEqual(700);
      expect(g.gen.tile(s.x, s.z).water).toBe(false);
      expect(g.story.seen).toBe(false);
    }
  });

  it('gives a world saved before modes the same camp, as an Exploration world not yet begun', () => {
    const a = new Game(null, { seed: 1, mode: 'story' }), b = new Game({ seed: 1 });
    expect([b.gen.camp.x, b.gen.camp.z]).toEqual([a.gen.camp.x, a.gen.camp.z]);
    expect(b.story.mode).toBe('exploration');
    expect(b.story.met).toBe(false);
    expect(b.story.done).toBe(false);
  });

  it('keeps the mode and the story in the save', () => {
    const g = new Game(null, { seed: 1, mode: 'story' });
    const saved = JSON.parse(JSON.stringify(g.serialize()));
    expect(saved.mode).toBe('story');
    const copy = new Game(saved);
    expect(copy.story.mode).toBe('story');
    expect(copy.story.toJSON()).toEqual(g.story.toJSON());
  });

  // four whole worlds (one new, three from saves): over vitest's 15 s when every file runs at once
  it('keeps the camp where the save put it, without searching, and plans one for a save without', { timeout: 30000 }, () => {
    const g = new Game(null, { seed: 1, mode: 'story' }), c = g.gen.camp;
    const saved = JSON.parse(JSON.stringify(g.serialize()));
    expect(saved.camp).toEqual({ x: c.x, z: c.z });
    const moved = new Game({ ...saved, camp: { x: c.x + 40, z: c.z - 30 } });
    expect([moved.gen.camp.x, moved.gen.camp.z]).toEqual([c.x + 40, c.z - 30]);
    expect(moved.serialize().camp).toEqual({ x: c.x + 40, z: c.z - 30 });
    const bad = new Game({ ...saved, camp: { x: 'x', z: 1.5 } });
    expect([bad.gen.camp.x, bad.gen.camp.z]).toEqual([c.x, c.z]);
    const { camp, ...old } = saved;
    const planned = new Game(old);
    expect([planned.gen.camp.x, planned.gen.camp.z]).toEqual([c.x, c.z]);
    expect(planned.serialize().camp).toEqual({ x: c.x, z: c.z });
  });

  it('never starts a player on the fire, and the camp is on dry ground, in an ocean world with no friendly land', { timeout: 60000 }, () => {
    for (const seed of [1, 14]) {
      const story = new Game(null, { seed, worldType: 'ocean', mode: 'story' }), c = story.gen.camp;
      expect(story.gen.natural(c.x, c.z).water).toBe(false);
      for (const mode of ['exploration', null]) {
        const g = mode === 'exploration' ? new Game(null, { seed, worldType: 'ocean', mode }) : story;
        const s = mode ? g.player.spawn : g.wildSpawn(), t = g.gen.tile(s.x, s.z);
        expect(t.water || t.lava || t.ice).toBeFalsy();
        expect(g.gen.campAt(s.x, s.z) && s.x === c.x && s.z === c.z).toBeFalsy(); // not the fire tile
        expect(g.gen.object(s.x, s.z)).toBe(null);
      }
    }
  });

  it("will not let the camp's ground be dug or its pieces broken", () => {
    const g = new Game(null, { seed: 1, mode: 'story' }), c = g.gen.camp;
    const { x, z } = c.totem;
    Object.assign(g.player, { x: x + 1.5, z: z - 0.5, y: c.h });
    const h = g.gen.tile(c.x + 1, c.z + 1).h;
    expect(g.mineProblem({ x: c.x + 1, z: c.z + 1, y: h - BLOCK, face: 'top' })).toMatch(/Hesper/);
    for (let i = 0; i < 3; i++) g.primary(x, z);
    expect(g.world.get(x, z)?.t).toBe('ward_totem');
  });
});

const hesper = { role: 'wanderer' };
const storyGame = () => new Game(null, { seed: 1, mode: 'story' });

describe("Hesper's prologue", () => {
  it('starts on meeting her, and counts only what is done once a step is in hand', () => {
    const g = storyGame(), s = g.story;
    expect(s.current.need).toEqual({ 'talk:hesper': 1 });
    expect(s.mark()).toBe('!');
    g.record('place:campfire'); // before meeting her: it does not count
    const said = s.talkedTo(hesper);
    expect(s.met).toBe(true);
    expect(said[0]).toMatch(/slept by my fire/);
    expect(s.step).toBe(1);
    expect(s.progress).toEqual({});
    expect(s.hudLine()).toMatchObject({ who: `Act I · Stage 1/${ACT_I.length}` });
    g.record('place:campfire');
    expect(s.step).toBe(2);
    expect(s.current.night).toBe(true);
    expect(s.mark()).toBe('');
  });

  it('counts the night only when it is lived through without fainting, and opens day 2 at that dawn', () => {
    const g = storyGame(), s = g.story;
    s.talkedTo(hesper);
    g.record('place:campfire');
    g.faint();
    expect([s.day, s.step]).toEqual([0, 2]);
    g.startDay();
    expect([s.day, s.step]).toEqual([1, 0]);
    expect(s.current.need).toEqual({ 'craft:stone_axe': 1, 'craft:stone_pickaxe': 1 });
    expect(s.mark()).toBe('!');
  });

  it("opens the next stage whenever the current stage ends", () => {
    const g = storyGame(), s = g.story;
    Object.assign(s, { met: true, day: 1, step: 2 });
    s.complete();
    expect(s.current.need).toEqual({ 'talk:hesper': 1 });
    expect(s.current.startsRaid).toBe('dewhaven_1');
    expect(s.fresh).toBe(true);
  });

  it('goes through day 2, and opens the Dewhaven First Ward Raid stage on waking from the bed', () => {
    const g = storyGame(), s = g.story;
    Object.assign(s, { met: true, day: 1, step: 0 });
    for (const key of ['craft:stone_axe', 'craft:stone_pickaxe', 'place:wall', 'place:wall', 'place:wall', 'place:wall', 'place:door', 'place:floor']) g.record(key);
    expect(s.step).toBe(2);
    g.time = 0.6;
    expect(g.sleep()).toBe(true);
    expect(s.day).toBe(2);
    expect(s.current.need).toEqual({ 'talk:hesper': 1 });
    expect(s.current.startsRaid).toBe('dewhaven_1');
  });

  it('sends the player to the City of Beginning after the 5 Dewhaven totems and pays once at the end', () => {
    const g = storyGame(), s = g.story;
    Object.assign(s, { met: true, day: CITY_STAGE - 1, step: ACT_I[CITY_STAGE - 1].steps.length - 1, dewhavenBossSlain: true });
    s.totemsLit = ['totem_1', 'totem_2', 'totem_3', 'totem_4'];
    s.dewhavenRaidsWon = ['dewhaven_1', 'dewhaven_2'];
    s.talkedTo(hesper);
    expect(s.day).toBe(CITY_STAGE);
    const v = s.village;
    expect(v.key).toBe(g.gen.beginningCity.key);
    expect(v.name).toBe('City of Beginning');
    expect(s.hudLine().what).toContain('City of Beginning');
    Object.assign(g.player, { x: v.x + 10, z: v.z });
    s.tick(1);
    expect(s.step).toBe(1);
    s.talkedTo({ role: 'farmer', place: 'somewhere else' });
    expect(s.step).toBe(1);
    s.talkedTo({ role: 'farmer', place: v.key });
    expect(s.step).toBe(2);
    expect(s.mark()).toBe('?');
    const coins = g.inv.count('coin'), before = g.progress.level * 1e6 + g.progress.xp;
    const said = s.talkedTo(hesper);
    expect(s.done).toBe(false);
    expect(said.join(' ')).toMatch(/Cockatrice/);
    expect(g.inv.count('coin')).toBe(coins + 30);
    expect(g.progress.level * 1e6 + g.progress.xp).toBeGreaterThan(before);
    s.talkedTo(hesper);
    expect(g.inv.count('coin')).toBe(coins + 30);
    expect(s.hudLine().who).toBe(`Act I · Stage ${TRIALS_START + 1}/${ACT_I.length}`);
    expect(s.mark()).toBe('');
  });

  it('in Exploration, tells of the camp until Hesper is met, and begins on meeting her', () => {
    const g = new Game(null, { seed: 1, mode: 'exploration' }), s = g.story, c = g.gen.camp;
    expect(s.hudLine()).toBe(null);
    expect(s.campMark()).toBe(null);
    const smith = { role: 'smith', home: { x: c.x + 0.5 - 300, z: c.z + 0.5 } };
    expect(s.rumour(smith)).toBe("There's an old watcher, Hesper, who keeps a fire about 300 tiles to the east of here.");
    expect(s.rumoured).toBe(true);
    expect(s.hudLine().who).toBe('Rumour');
    Object.assign(g.player, { x: c.x + 0.5, z: c.z + 150.5 });
    s.tick(1);
    expect(s.seen).toBe(true);
    expect(s.campMark()).toEqual({ x: c.x + 0.5, z: c.z + 0.5 });
    expect(s.hudLine().what).toBe('Speak to Hesper at her camp');
    const said = s.talkedTo(hesper);
    expect(said[0]).toMatch(/found my smoke/);
    expect(s.current.need).toEqual({ 'place:campfire': 1 });
    expect(s.rumour(smith)).toBe(null);
  });

  it("opens each new day with the day before's closing words, once", () => {
    const g = storyGame(), s = g.story;
    s.talkedTo(hesper);
    g.record('place:campfire');
    g.startDay();
    expect(s.day).toBe(1);
    expect(s.talkedTo(hesper)).toEqual([ACT_I[0].close, ACT_I[1].steps[0].say]);
    expect(s.talkedTo(hesper)).toEqual([ACT_I[1].steps[0].say]);
    Object.assign(s, { day: 1, step: 2 });
    g.time = 0.6;
    g.sleep();
    expect(s.day).toBe(2);
    expect(s.talkedTo(hesper)).toEqual([ACT_I[1].close, s.fill(ACT_I[2].steps[1].say)]);
    expect(s.talkedTo(hesper)).toEqual([s.fill(ACT_I[2].steps[1].say)]);
  });

  it('loads a saved story back as it was', () => {
    const g = storyGame(), s = g.story;
    s.talkedTo(hesper);
    g.record('place:campfire');
    const copy = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(copy.story.toJSON()).toEqual(s.toJSON());
    expect(copy.story.current.night).toBe(true);
  });
});

describe('Hesper at her camp', () => {
  it('walks her camp route, faces the player while talking, and leaves simulation range', () => {
    const g = new Game(null, { seed: 1, mode: 'story' }), c = g.gen.camp;
    g.villagers.tick(0.1);
    const h = g.villagers.list.find((v) => v.id === HESPER_ID);
    expect(h).toMatchObject({ name: 'Hesper', role: 'wanderer', place: 'camp' });
    expect(Math.hypot(h.x - c.x - 0.5, h.z - c.z - 0.5)).toBeLessThan(2);
    expect(questMark(g, h)).toBe('!');
    for (let i = 0; i < 8; i++) g.villagers.tick(0.1);
    expect(h.moving).toBe(true);
    const position = [h.x, h.z];
    g.villagers.talking = h;
    g.villagers.tick(0.1);
    expect([h.x, h.z]).toEqual(position);
    g.villagers.talking = null;
    Object.assign(g.player, { x: c.x + 500, z: c.z });
    g.villagers.tick(1.1);
    expect(g.villagers.list.some((v) => v.id === HESPER_ID)).toBe(false);
  });

  it('is never prey and never hurt', () => {
    const g = new Game(null, { seed: 1, mode: 'story' });
    g.villagers.tick(0.1);
    const h = g.villagers.list.find((v) => v.id === HESPER_ID);
    expect(g.villagers.preyNear({ x: h.x + 1, z: h.z, y: h.y }, 20)).toBe(null);
    g.villagers.hurt(h, 999);
    expect(g.villagers.list).toContain(h);
    // nor does the player's blow draw her into a fight
    expect(g.woundSoldier(h, 50)).toBe(0);
    expect(h.angry).toBeUndefined();
    expect(g.villagers.list).toContain(h);
  });
});

describe("protecting Hesper's camp", () => {
  it("spares its ground from tanks, and refuses blocks laid on it", () => {
    const g = new Game(null, { seed: 1, mode: 'story' }), c = g.gen.camp;
    expect(g.sparedGround(c.x + 1, c.z + 1)).toBe(true);
    expect(g.sparedGround(c.x - CAMP_RADIUS, c.z)).toBe(true);
    g.inv.slots[0] = { id: 'dirt', n: 5 };
    g.selected = 0;
    const h = g.gen.tile(c.x + 1, c.z + 1).h;
    expect(g.placeBlockProblem({ x: c.x + 1, z: c.z + 1, y: h - 0.5, face: 'top', ox: c.x + 1, oz: c.z + 1, oy: h })).toMatch(/Hesper/);
  });
});

describe('save slots', () => {
  it("name each world's mode, and call a world from before modes Exploration", () => {
    const store = new Map([['emberglade-save-v1', JSON.stringify({ day: 2, mode: 'story' })], ['emberglade-save-v1-slot2', JSON.stringify({ day: 5 })]]);
    vi.stubGlobal('localStorage', { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) });
    try {
      expect(slotInfo(1).mode).toBe('story');
      expect(slotInfo(2).mode).toBe('exploration');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
