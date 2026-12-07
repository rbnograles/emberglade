import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { ITEMS } from '../../src/game/equipment/items.js';
import { BIOMES } from '../../src/world/terrain/biomes.js';
import { villagersOf } from '../../src/game/settlements/villagers.js';
import { ASKS } from '../../src/game/settlements/guild.js';
import { whereTo, howToGet, placeOf, GUIDE_COLOR } from '../../src/game/story/guide.js';

const newGame = () => new Game({ seed: 1 });
const everyone = (g) => g.gen.settlementsNear(0, 0, 6000).flatMap((st) => villagersOf(st, g.seed));
const withJob = (g, test) => {
  const v = everyone(g).find((who) => { const q = g.quests.offer(who); return q && test(q); });
  if (!v) throw new Error('nobody offers such a job');
  return v;
};
const toasts = (g) => {
  const said = [];
  g.on((type, data) => type === 'toast' && said.push(data.text));
  return said;
};

describe('where a job sends the player', () => {
  it('knows how to come by everything a job asks to be brought', { timeout: 30000 }, () => {
    const g = newGame();
    const asked = new Set(Object.values(ASKS).flatMap((a) => a.fetch.map(([item]) => item)));
    for (const who of everyone(g)) {
      for (let round = 0; round < 6; round++) {
        g.quests.done[who.id] = round;
        const q = g.quests.make(who);
        if (q.type === 'fetch') asked.add(q.item);
      }
    }
    expect(asked.size).toBeGreaterThan(20);
    for (const item of asked) {
      expect(ITEMS[item], item).toBeTruthy();
      expect(howToGet(item), item).not.toBe('Look for it out in the world');
      const s = whereTo(g, { id: 'probe', type: 'fetch', item, n: 2 });
      expect(s.note, item).toContain(ITEMS[item].name);
    }
  });

  it('sends a gatherer to the nearest country where the thing lies', () => {
    const g = newGame();
    const s = whereTo(g, { id: 'probe', type: 'fetch', item: 'copper_ore', n: 4 });
    expect(s.x).toBeDefined();
    expect(s.color).toBe(GUIDE_COLOR);
    expect(s.note).toMatch(/copper rocks/i);
    // the spot stands on land where copper rocks are found
    const t = g.gen.natural(Math.floor(s.x), Math.floor(s.z));
    expect(t.water).toBeFalsy();
    expect(BIOMES[t.biome].spawn.some(([id]) => id === 'rock_copper')).toBe(true);
    expect(s.area.has(t.biome)).toBe(true);
    // things of the far frozen and volcanic country are sent there
    expect(whereTo(g, { id: 'probe', type: 'fetch', item: 'rimeglass', n: 2 }).name).toBe('Frozen Wastes');
    expect(whereTo(g, { id: 'probe', type: 'fetch', item: 'emberglass', n: 2 }).name).toBe('Volcano');
    // and what is only dug for says so, with nowhere in particular to go
    const deep = whereTo(g, { id: 'probe', type: 'fetch', item: 'diamond', n: 1 });
    expect(deep.x).toBeUndefined();
    expect(deep.note).toContain('blocks down');
  });

  it('sends a hunter to the lair, a carrier to the village, and a finished job back to its giver', () => {
    const g = newGame();
    const hunt = g.quests.offer(withJob(g, (q) => q.type === 'hunt' && !q.chain));
    expect(whereTo(g, hunt)).toMatchObject({ x: hunt.x, z: hunt.z });
    expect(whereTo(g, hunt).name).toContain(hunt.name);

    const parcel = g.quests.offer(withJob(g, (q) => q.type === 'deliver'));
    expect(whereTo(g, parcel)).toMatchObject({ x: parcel.x, z: parcel.z, name: parcel.toName, settle: parcel.to });

    const v = withJob(g, (q) => q.type === 'fetch');
    expect(g.quests.accept(v)).toBe(true);
    const q = g.quests.list[0];
    g.inv.add(q.item, q.n);
    const back = whereTo(g, q), home = g.guildPlace(v.id);
    expect(back).toMatchObject({ x: home.x, z: home.z, settle: home.key });
    expect(back.note).toContain(v.name);

    // a guild quest goes to any board: the nearest settlement; a trial to a castle's hall
    const board = { ...q, id: 'guild:test', guild: true };
    g.quests.active.set(board.id, board);
    const nearest = g.gen.settlementsNear(g.player.x, g.player.z, 3000).sort((a, b) => Math.hypot(a.x - g.player.x, a.z - g.player.z) - Math.hypot(b.x - g.player.x, b.z - g.player.z))[0];
    expect(whereTo(g, board).settle).toBe(nearest.key);
    const trial = { ...board, id: 'guild:trial', trial: true };
    g.quests.active.set(trial.id, trial);
    expect(g.gen.settlementAt(whereTo(g, trial).x, whereTo(g, trial).z)?.kind).toBe('castle');
  });

  it('knows a job\'s own place without searching, for sorting jobs by distance', () => {
    const g = newGame();
    const parcel = g.quests.offer(withJob(g, (q) => q.type === 'deliver'));
    expect(placeOf(g, parcel)).toMatchObject({ x: parcel.x, z: parcel.z });
    expect(placeOf(g, { id: 'probe', type: 'fetch', item: 'copper_ore', n: 4 })).toBe(null);
  });

  it('sends someone seeing off great creatures to the nearest territory of that tier', () => {
    const g = newGame();
    const s = whereTo(g, { id: 'probe', type: 'slay', least: 'mythical', n: 1, count: 0 });
    expect(s.name).toMatch(/^Territory of the /);
    const t = g.territories.near(s.x, s.z, 1).find((x) => x.x === s.x && x.z === s.z);
    expect(['abomination', 'absolute']).toContain(t.tier); // the Twelve keep no territories
    // the common sort come by night, anywhere
    g.time = 0.7;
    expect(whereTo(g, { id: 'probe', type: 'slay', n: 3, count: 0 }).note).toMatch(/after dark|out now/);
  });
});

describe('the guide', () => {
  it('follows a job to its place, says so on arrival, and lets go when the job is given up', () => {
    const g = newGame(), said = toasts(g);
    const v = withJob(g, (q) => q.type === 'deliver');
    expect(g.quests.accept(v)).toBe(true);
    const q = g.quests.list[0];
    const spot = g.guide.follow(q);
    expect(g.guide.id).toBe(q.id);
    expect(g.guide.mark).toBe(spot);
    expect(spot.distance).toBeGreaterThan(0);
    // walking into the village it is bound for
    g.player.x = q.x;
    g.player.z = q.z;
    g.guide.tick(1);
    expect(g.guide.mark).toBe(null);
    expect(said.some((text) => text.includes(q.toName))).toBe(true);
    expect(g.quests.abandon(q.id)).toBe(true);
    g.guide.tick(1);
    expect(g.guide.id).toBe(null);
  });

  it('moves on with a great hunt from its trail to its next step', () => {
    const g = newGame();
    g.spawnTimer = g.golemTimer = g.mythicTimer = g.wanderTimer = Infinity;
    const v = withJob(g, (q) => q.type === 'track' && q.chain);
    expect(g.quests.accept(v)).toBe(true);
    const q = g.quests.list[0];
    expect(g.guide.follow(q)).toMatchObject({ x: q.x, z: q.z, name: 'Trail' });
    g.player.x = q.x;
    g.player.z = q.z;
    g.quests.tick(1); // the trail is found
    expect(q.type).toBe('fetch');
    g.guide.tick(1);
    expect(g.guide.spot.note).toContain(ITEMS[q.item].name);
  });
});
