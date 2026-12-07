// The true Unmade Titan (kind 'unmade'): its eight skills, how they unlock at its gates, Old Hunger's
// pull, a safe spot for every pattern, and that nothing random ever brings it out (see bossfight.js).
import { describe, it, expect } from 'vitest';
import { Game, ENEMY_KINDS, hitBodyOf } from '../../src/game/simulation/game.js';
import { bossSkillsOf, nextBossSkill, skillEveryOf, roarOf, UNMADE_TITLES, HUNGER_PULL, HUNGER_PULL_MIN, HUNGER_PULL_REACH, SLAM_EVERY, ROAR_WINDUP } from '../../src/game/combat/bossfight.js';
import { WANDERER_OF, WANDERERS, LORE } from '../../src/game/creatures/mythics.js';
import { territoryIn } from '../../src/game/creatures/territories.js';
import { TITLE_RULES } from '../../src/game/progression/titles-data.js';
import { creatureWhere } from '../../src/ui/story/chronicle-facts.js';
import { enemyTip } from '../../src/ui/hud/creature-tip.js';

const SPRINT = 6.5, REACT = 0.35; // a player sprinting, a moment after the zones are marked
const newGame = () => {
  const g = new Game({ seed: 1 });
  g.spawnTimer = g.golemTimer = g.wanderTimer = g.seaTimer = Infinity;
  g.rules.enemyDamage = 1;
  return g;
};
const kit = () => bossSkillsOf('unmade', ENEMY_KINDS.unmade);

describe('the true Titan\'s kit', () => {
  it('has eight skills: the four slots, harder than the roaming Titan\'s, and four parts the seals held', () => {
    const own = kit(), roaming = bossSkillsOf('titan', ENEMY_KINDS.titan);
    expect(own.map((s) => s.slot)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(own.map((s) => s.id)).toEqual(['slam', 'charge', 'nova', 'cataclysm', 'gaze', 'hunger', 'voice', 'seals']);
    expect(own.map((s) => s.name)).toEqual([...UNMADE_TITLES]);
    expect(new Set(own.map((s) => s.name)).size).toBe(8);
    expect(own.map((s) => s.gate)).toEqual([0, 0, 0, 0, 1, 1, 2, 2]);
    for (let i = 0; i < 4; i++) {
      expect(own[i].type, own[i].id).toBe(roaming[i].type);
      expect(own[i].blow, own[i].id).toBeGreaterThan(roaming[i].blow);
    }
    expect(ENEMY_KINDS.unmade.hp).toBeGreaterThan(ENEMY_KINDS.titan.hp);
    expect(ENEMY_KINDS.unmade.might).toBeGreaterThan(ENEMY_KINDS.titan.might);
    // it keeps them coming faster, and its rally roar can be outrun; the roaming Titan is as it was
    expect(skillEveryOf('unmade')).toBeLessThan(SLAM_EVERY);
    expect(skillEveryOf('titan')).toBe(SLAM_EVERY);
    expect(roarOf('titan').windup).toBe(ROAR_WINDUP);
  });

  it('opens with the four slots, and adds two more at each gate, the new ones first', () => {
    const e = { kind: 'unmade' }, spec = ENEMY_KINDS.unmade;
    const ids = (n) => Array.from({ length: n }, () => nextBossSkill(e, spec).id);
    expect(ids(8)).toEqual(['slam', 'charge', 'nova', 'cataclysm', 'slam', 'charge', 'nova', 'cataclysm']);
    e.gate = 1;
    expect(ids(7)).toEqual(['gaze', 'hunger', 'slam', 'charge', 'nova', 'cataclysm', 'gaze']);
    e.gate = 2;
    expect(ids(9)).toEqual(['voice', 'seals', 'slam', 'charge', 'nova', 'cataclysm', 'gaze', 'hunger', 'voice']);
    // an arena that resets its gates takes the new ones away again
    e.gate = 0;
    expect(ids(5).every((id) => ['slam', 'charge', 'nova', 'cataclysm'].includes(id))).toBe(true);
    // and an ordinary boss's rotation is untouched by gates
    const dragon = { kind: 'dragon', gate: 2 };
    expect(Array.from({ length: 5 }, () => nextBossSkill(dragon, ENEMY_KINDS.dragon).slot)).toEqual([1, 2, 3, 4, 1]);
  });

  it('shows the skill it is winding up, and the boss bar counts eight', () => {
    const g = newGame(), p = g.player, e = g.spawnEnemy(p.x + 5, p.z, 'unmade');
    e.engaged = 10;
    for (const s of kit()) {
      g.quakes.length = 0;
      e.windup = 0;
      expect(g.castBossSkill(e, ENEMY_KINDS.unmade, p, null, s).id).toBe(s.id);
      expect(e.activeSkill.id).toBe(s.id);
      expect(e.windup, s.id).toBeGreaterThanOrEqual(s.windup);
      expect(e.skillShow, s.id).toBeGreaterThan(e.windup);
      expect(g.quakes.length, s.id).toBeGreaterThan(0);
    }
    expect(g.greatFoe().skills).toHaveLength(8);
    expect(g.greatFoe().skill).toBe('Twelve Seals Breaking');
  });
});

describe('Old Hunger', () => {
  const setup = (dist) => {
    const g = newGame(), p = g.player, e = g.spawnEnemy(p.x + dist, p.z, 'unmade');
    g.castBossSkill(e, ENEMY_KINDS.unmade, p, null, kit()[5]);
    return { g, p, e, q: g.quakes[0], away: () => Math.hypot(p.x - g.quakes[0].x, p.z - g.quakes[0].z) };
  };

  it('drags the player in no faster than its pull, whatever the frame, and never into its middle', () => {
    const { g, p, q, away } = setup(9);
    expect(q.pull).toEqual({ speed: HUNGER_PULL, reach: HUNGER_PULL_REACH, min: HUNGER_PULL_MIN });
    let before = away();
    g.updateQuakes(0.05);
    expect(before - away()).toBeGreaterThan(0);
    expect(before - away()).toBeLessThanOrEqual(HUNGER_PULL * 0.05 + 1e-9);
    // a long frame is clamped to a tenth of a second of pull
    before = away();
    g.updateQuakes(1);
    expect(before - away()).toBeLessThanOrEqual(HUNGER_PULL * 0.1 + 1e-9);
    // standing close to its middle, it pulls no further in
    p.x = q.x + HUNGER_PULL_MIN * 0.5;
    p.z = q.z;
    g.updateQuakes(0.05);
    expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeCloseTo(HUNGER_PULL_MIN * 0.5);
  });

  it('cannot reach one far off, and stops when it lands', () => {
    const { g, p, q } = setup(HUNGER_PULL_REACH + 5);
    const x = p.x;
    g.updateQuakes(0.05);
    expect(p.x).toBe(x);
    // landed: nothing pending, nothing pulls
    p.x = q.x + 10;
    g.updateQuakes(q.wait + 0.01);
    const after = p.x;
    g.updateQuakes(0.05);
    expect(p.x).toBe(after);
  });

  it('is outrun by a sprint: the slam lands on one who stood, not on one who ran', () => {
    for (const run of [false, true]) {
      const { g, p, q, away } = setup(4.5);
      let struck = false;
      g.on((type, d) => { if (type === 'quake' && d.struck) struck = true; });
      for (let t = 0; g.quakes.length; t += 0.05) {
        if (run && t >= REACT) {
          const d = away() || 1;
          p.x += ((p.x - q.x) / d) * SPRINT * 0.05;
          p.z += ((p.z - q.z) / d) * SPRINT * 0.05;
        }
        g.updateQuakes(0.05);
      }
      expect(struck, run ? 'ran' : 'stood').toBe(!run);
    }
  });
});

// Is there somewhere a player starting at (sx, sz), sprinting straight after REACT seconds, reaches
// without being inside any of this skill's zones as it lands? Re-casts the skill for every try.
function safeSpot(skill, startDist) {
  const g = newGame(), p = g.player, spec = ENEMY_KINDS.unmade;
  const e = g.spawnEnemy(p.x + startDist, p.z, 'unmade');
  const sx = p.x, sz = p.z, y = p.y;
  const tries = [];
  for (let r = 0; r <= 34; r += 1) for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2, tx = e.x + Math.cos(a) * r, tz = e.z + Math.sin(a) * r;
    tries.push({ tx, tz, far: Math.hypot(tx - sx, tz - sz) });
  }
  tries.sort((a, b) => a.far - b.far);
  let struck = false;
  g.on((type, d) => { if (type === 'quake' && d.struck) struck = true; });
  const attempt = (spot) => {
    Object.assign(p, { x: sx, z: sz, y });
    g.quakes.length = 0;
    e.windup = 0;
    e.gazeTurn = undefined;
    struck = false;
    g.castBossSkill(e, spec, p, null, skill);
    for (let t = 0; g.quakes.length; t += 0.05) {
      if (spot && t >= REACT) {
        const dx = spot.tx - p.x, dz = spot.tz - p.z, d = Math.hypot(dx, dz), step = Math.min(d, SPRINT * 0.05);
        if (d > 1e-6) {
          p.x += (dx / d) * step;
          p.z += (dz / d) * step;
        }
      }
      for (const q of g.quakes) q.y = y; // level ground, as the arena floor is
      g.updateQuakes(0.05);
      if (struck) return false;
    }
    return true;
  };
  const stood = attempt(null);
  const spot = tries.find((s) => attempt(s)) ?? null;
  return { stood, spot };
}

describe('a safe spot from every skill', () => {
  for (const s of kit()) {
    it(`${s.name}: reached by a sprint from beside it and from mid range`, () => {
      const near = safeSpot(s, 4.5);
      expect(near.spot, 'from beside it').not.toBeNull();
      // a real threat to one who stands beside it (the nova's inner ring is the one safe place there)
      if (s.id !== 'nova') expect(near.stood, 'standing still beside it').toBe(false);
      expect(safeSpot(s, 15).spot, 'from mid range').not.toBeNull();
    }, 60000);
  }
});

describe('kept out of every random spawn', () => {
  it('is no tier\'s wanderer, keeps no territory, and is marked as the story\'s', () => {
    expect(Object.values(WANDERER_OF)).not.toContain('unmade');
    expect(WANDERER_OF.absolute).toBe('titan');
    expect(WANDERERS.unmade.story).toBe(true);
    expect(WANDERERS.titan.story).toBeUndefined();
    const g = newGame();
    for (let cx = -12; cx < 12; cx++) for (let cz = -12; cz < 12; cz++) expect(territoryIn(g.gen, cx, cz)?.kind).not.toBe('unmade');
    for (let i = 0; i < 60; i++) {
      for (const tier of [null, 'absolute', 'abomination', 'legendary']) expect(g.trySpawnWanderer(tier)?.kind).not.toBe('unmade');
    }
  });

  it('is told of where it sits, on the hover card, in the chronicle and by its title', () => {
    const spec = ENEMY_KINDS.unmade;
    expect(LORE.unmade.where).toMatch(/Caldera of the Unmade/);
    expect(creatureWhere(spec, LORE.unmade, true, 'unmade')).toMatch(/throne/);
    expect(creatureWhere(spec, LORE.unmade, false, 'unmade')).not.toMatch(/territory/);
    const g = newGame(), e = g.spawnEnemy(g.player.x + 9, g.player.z, 'unmade');
    expect(enemyTip(e, null, g).kind).toMatch(/Caldera of the Unmade/);
    expect(enemyTip(e, null, g).kind).not.toMatch(/Wanderer/);
    expect(hitBodyOf('unmade').r).toBeGreaterThan(5);
    // Titan Breaker is for the true Titan; the roaming one keeps its own slaying titles
    expect(TITLE_RULES.find((r) => r.id === 'titan_breaker').kind).toBe('unmade');
    expect(TITLE_RULES.find((r) => r.id === 'slay_titan_1').kind).toBe('titan');
  });
});
