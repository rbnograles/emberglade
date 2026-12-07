// A strong character of a level against one creature, the real game loop between them, with no one
// watching: the character closes in, swings whenever they can, steps out of a marked slam ring as a
// player would, and (when allowed) casts their actives, saving the life-savers for when they are
// needed. tests/progression/ascension.test.js judges the great fights with it; the dev arena's Sim tab runs it in
// a worker (dev/sim-worker.js).
import { Game, ENEMY_KINDS, reachOf } from '../../game/simulation/game.js';
import { NODES } from '../../game/progression/skilltree.js';
import { ITEMS } from '../../game/equipment/items.js';

// How a balanced build spends its stat points: the rest of a share is left unspent.
export const STAT_SPLIT = { vitality: 0.3, strength: 0.3, fortitude: 0.15, precision: 0.1, spirit: 0.15 };
const BRANCH_ORDER = ['warrior', 'guardian', 'beastslayer', 'survivor', 'ascendant', 'arcanist', 'explorer', 'hunter'];
// the order a fighting player reaches for their actives, the life-savers first while they are wanted
const ACTIVE_ORDER = ['unbreakable', 'phoenix_heart', 'mend', 'rally', 'bulwark', 'iron_skin', 'avatar', 'slayers_oath', 'expose_weakness', 'hunters_mark', 'titan_breaker', 'ground_slam', 'whirlwind'];
const STRIKES = ['titan_breaker', 'ground_slam', 'whirlwind'];

export const metalFor = (level) => (level >= 400 ? 'starmetal' : level >= 150 ? 'diamond' : 'iron');

// Every node the level allows, branch by branch and tier by tier, as many ranks as the points buy.
export function learnTree(progress) {
  for (const b of BRANCH_ORDER) {
    for (let t = 0; t < 8; t++) for (const n of NODES.filter((x) => x.branch === b && x.tier === t)) while (progress.learn(n.id));
  }
}

export function spreadStats(progress, split = STAT_SPLIT) {
  const points = progress.statPoints;
  for (const [s, f] of Object.entries(split)) for (let i = 0; i < Math.floor(points * f); i++) progress.raise(s);
}

// Dress a character in the metal of their level, a weapon in hand (that metal's sword unless one is named).
export function arm(g, level, weapon = null) {
  const metal = metalFor(level);
  g.inv.slots[0] = { id: weapon ?? metal + '_sword', n: 1 };
  g.selected = 0;
  g.armor.slots[0] = { id: metal + '_helmet', n: 1, u: 3 };
  g.armor.slots[1] = { id: metal + '_chestplate', n: 1, u: 3 };
  g.armor.slots[3] = { id: metal + '_boots', n: 1, u: 3 };
}

export function build(level, { weapon = null } = {}) {
  const g = new Game({ seed: 1 });
  g.spawnTimer = g.golemTimer = g.wanderTimer = g.seaTimer = Infinity;
  g.progress.level = level;
  learnTree(g.progress);
  spreadStats(g.progress);
  arm(g, level, weapon);
  g.player.health = g.maxHealth;
  g.player.mana = g.maxMana;
  return g;
}

// The same dice every run (critical hits, dodges, how creatures wander), so the fights are fair to judge.
export function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Numbers changed by hand in the arena's Tune tab, laid over the tables before a fight:
// { kinds: { golem: { hp: 30 } }, items: { iron_sword: { weapon: 7 } } }
export function applyOverrides({ kinds = {}, items = {} } = {}) {
  for (const [kind, patch] of Object.entries(kinds)) if (ENEMY_KINDS[kind]) Object.assign(ENEMY_KINDS[kind], patch);
  for (const [id, patch] of Object.entries(items)) if (ITEMS[id]) Object.assign(ITEMS[id], patch);
}

export function fight(kind, level, actives, seed = 7, opts = {}) {
  const random = Math.random;
  Math.random = seeded(seed);
  try {
    return fightOnce(kind, level, actives, opts);
  } finally {
    Math.random = random;
  }
}

function fightOnce(kind, level, actives, { weapon = null, limit = 240 } = {}) {
  const g = build(level, { weapon }), p = g.player, e = g.spawnEnemy(p.x + 6, p.z, kind), reach = reachOf(kind), dt = 1 / 20;
  let t = 0, swing = 0, fainted = false, dealt = 0, taken = 0, hits = 0, crits = 0;
  g.on((type, data) => {
    if (type === 'faint') fainted = true;
    else if (type === 'hit' && data.foe === e) {
      dealt += data.amount;
      hits++;
      if (data.crit) crits++;
    } else if (type === 'hurt' && data.from) taken += data.amount ?? 0;
  });
  while (t < limit && g.enemies.includes(e) && !fainted) {
    p.hunger = p.thirst = 10;
    g.tick(dt);
    t += dt;
    let d = Math.hypot(e.x - p.x, e.z - p.z);
    const ring = g.quakes.find((q) => Math.hypot(p.x - q.x, p.z - q.z) < q.r + 0.6);
    if (ring) {
      const rd = Math.hypot(p.x - ring.x, p.z - ring.z) || 1;
      g.move(((p.x - ring.x) / rd) * 4.2 * dt, ((p.z - ring.z) / rd) * 4.2 * dt);
      d = Math.hypot(e.x - p.x, e.z - p.z);
    } else if (d > reach * 0.8) {
      g.move(((e.x - p.x) / d) * 4.2 * dt, ((e.z - p.z) / d) * 4.2 * dt);
      d = Math.hypot(e.x - p.x, e.z - p.z);
    }
    if (actives) {
      const share = p.health / g.maxHealth, aim = { x: e.x, z: e.z, dx: (e.x - p.x) / d, dz: (e.z - p.z) / d };
      const want = (id) => g.progress.has(id) && !g.actives.blocker(id) &&
        !(id === 'unbreakable' && share > 0.3) && !(['mend', 'rally'].includes(id) && share > 0.55) && !(id === 'phoenix_heart' && share > 0.5) &&
        !(STRIKES.includes(id) && d > reach);
      const id = ACTIVE_ORDER.find(want);
      if (id) g.actives.cast(id, aim);
    }
    if ((swing -= dt) <= 0 && d < reach && g.enemies.includes(e)) {
      g.attack(e);
      swing = g.swingTime;
    }
  }
  const won = !g.enemies.includes(e) && !fainted;
  return { won, t, dealt, taken, hits, crits, dps: dealt / Math.max(t, dt), healthLeft: Math.max(0, p.health) / g.maxHealth, foeLeft: won ? 0 : Math.max(0, e.hp) / (e.maxHp ?? ENEMY_KINDS[kind].hp) };
}
