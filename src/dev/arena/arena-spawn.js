// The dev arena's ground and its fighters: a flat clearing near the player, and creatures, bounty
// hunters and soldiers placed in it on demand. Everything put here carries `arena: true`, so the game
// keeps it about at any hour and any distance (Game.updateEnemies, fear.js exemptFromFear).
import { ENEMY_KINDS } from '../../game/simulation/game.js';
import { scaleEnemyToLevel, kindLevel } from '../../game/combat/fear.js';
import { COMMON_TIERS, LORE, TIERS } from '../../game/creatures/mythics.js';
import { ARCHETYPES, scaleStatsForLevel } from '../../game/settlements/mercenaries.js';
import { RANKS, soldierHealth, soldierHit } from '../../game/settlements/garrison.js';
import { RANK_LOOK } from '../../game/settlements/villagers.js';

export const ARENA_RADIUS = 11;
const SPOT_STEP = 12, SPOT_REACH = 240;

export const tierOf = (kind) => ENEMY_KINDS[kind]?.tier ?? COMMON_TIERS[kind] ?? 'common';
export const nameOf = (kind) => LORE[kind]?.name ?? kind;

// Every creature that can stand on land, weakest tier first, then by level.
export function arenaKinds() {
  return Object.keys(ENEMY_KINDS)
    .filter((k) => !ENEMY_KINDS[k].sea)
    .map((kind) => ({ kind, name: nameOf(kind), tier: tierOf(kind), level: kindLevel(kind) }))
    .sort((a, b) => TIERS.indexOf(a.tier) - TIERS.indexOf(b.tier) || a.level - b.level || a.name.localeCompare(b.name));
}

function flatAndOpen(game, cx, cz, r) {
  const gen = game.gen, h0 = gen.tile(cx, cz).h;
  if (gen.settlementsNear(cx, cz, r + 30).length || game.territories.near(cx, cz, r + 40).length) return false;
  for (const [x, z] of [[cx, cz], [cx + r, cz], [cx - r, cz], [cx, cz + r], [cx, cz - r]]) {
    if (gen.campAt(x, z) || gen.beginningCityAt(x, z) || gen.exileCityAt(x, z) || gen.twelveAt(x, z)) return false;
  }
  for (let dx = -r; dx <= r; dx++) {
    for (let dz = -r; dz <= r; dz++) {
      if (dx * dx + dz * dz > r * r) continue;
      const t = gen.tile(cx + dx, cz + dz);
      if (t.water || t.lava || t.ice || Math.abs(t.h - h0) > 1) return false;
    }
  }
  return true;
}

// The nearest flat, dry, open ground to (x0, z0), searched in rings outward; where it stands if none.
export function findArenaSpot(game, x0, z0, r = ARENA_RADIUS) {
  for (let ring = 0; ring <= SPOT_REACH; ring += SPOT_STEP) {
    const steps = ring ? Math.ceil((2 * Math.PI * ring) / SPOT_STEP) : 1;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * 2 * Math.PI;
      const x = Math.floor(x0 + Math.cos(a) * ring), z = Math.floor(z0 + Math.sin(a) * ring);
      if (flatAndOpen(game, x, z, r)) return { x: x + 0.5, z: z + 0.5, found: true };
    }
  }
  return { x: x0, z: z0, found: false };
}

// Trees, rocks and growth out of the way. Returns how many went.
export function clearArena(game, spot, r = ARENA_RADIUS + 1) {
  let cleared = 0;
  const cx = Math.floor(spot.x), cz = Math.floor(spot.z);
  for (let dx = -r; dx <= r; dx++) {
    for (let dz = -r; dz <= r; dz++) {
      if (dx * dx + dz * dz > r * r) continue;
      const x = cx + dx, z = cz + dz;
      if (!game.world.get(x, z)) continue;
      if (!game.crush(x, z)) game.world.remove(x, z, game.day, 0);
      cleared++;
    }
  }
  return cleared;
}

// A spot `dist` tiles from the player, toward the arena's middle (so it lands inside the clearing),
// fanned out to either side for the i-th of several.
export function spotNear(game, centre, dist, i = 0) {
  const p = game.player, toward = Math.hypot(centre.x - p.x, centre.z - p.z) > 1 ? Math.atan2(centre.z - p.z, centre.x - p.x) : 0;
  const a = toward + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.5;
  return { x: p.x + Math.cos(a) * dist, z: p.z + Math.sin(a) * dist };
}

// A dummy stands where it is put and takes every blow without falling (Game.updateEnemies).
export function setDummy(e, on) {
  e.dummy = !!on;
  if (on) e.maxHp ??= e.hp;
}

export function spawnFoe(game, kind, { level = null, at, dummy = false } = {}) {
  const e = game.spawnEnemy(at.x, at.z, kind);
  e.arena = true;
  if (level != null && level !== kindLevel(kind)) scaleEnemyToLevel(e, level);
  e.level ??= kindLevel(kind);
  e.maxHp ??= e.hp;
  setDummy(e, dummy);
  return e;
}

export const ARENA_ARCHETYPES = Object.entries(ARCHETYPES).map(([id, a]) => ({ id, label: a.label ?? id }));
let made = 0;

// A bounty hunter of an archetype at a level, with the stats a real one of that level would have
// (scaleStatsForLevel), held to the arena as a site fighter so it needs no bounty to fight.
export function spawnMercenary(game, { archetype = 'vanguard', level = 20, at, centre }) {
  const m = game.mercenaries, tpl = m.roster.find((h) => h.archetype === archetype) ?? m.roster[0];
  const h = m.spawnSiteFighter({ id: `arena:${tpl.id}:${++made}`, template: tpl, x: at.x, z: at.z, siteKey: 'arena', siteX: centre.x, siteZ: centre.z, level });
  const stats = scaleStatsForLevel(tpl, level);
  Object.assign(h, stats, { hp: stats.maxHp, arena: true });
  return h;
}

export const ARENA_RANKS = Object.entries(RANKS).map(([id, r]) => ({ id, label: r.title, band: r.band }));

// A soldier of a rank and level who has turned on the player: the garrison's own fighting (Villagers.defend).
export function spawnSoldier(game, { rank = 'soldier', level = 20, at, centre }) {
  const hp = soldierHealth(rank, level);
  const v = {
    id: `arena:soldier:${++made}`, name: `${RANKS[rank]?.title ?? 'Soldier'} ${made}`, role: 'guard', guard: true, rank, lv: level,
    hp, maxHp: hp, hit: soldierHit(rank, level), sight: 30, cool: 0.8, swing: 0, village: 'the Arena', place: null,
    home: { x: centre.x, z: centre.z }, x: at.x, z: at.z, y: game.ground(at.x, at.z), dir: 0, moving: false, wait: 0,
    angry: 30, chase: true, arena: true,
    look: { skin: 0xd9a47a, hair: 0x2b2b33, shirt: 0x7a2f3a, pants: 0x4a3a2c, style: 'short', ...RANK_LOOK[rank] },
  };
  game.villagers.list.push(v);
  return v;
}

// Everything the arena has put out that still stands.
export function arenaFighters(game) {
  return [
    ...game.enemies.filter((e) => e.arena).map((e) => ({ type: 'foe', ref: e, name: nameOf(e.kind), level: e.level, hp: e.hp, maxHp: e.maxHp ?? ENEMY_KINDS[e.kind].hp, dummy: !!e.dummy })),
    ...game.mercenaries.active.filter((h) => h.arena).map((h) => ({ type: 'mercenary', ref: h, name: `${h.shortName} (${ARCHETYPES[h.archetype]?.label ?? h.archetype})`, level: h.lv, hp: h.hp, maxHp: h.maxHp })),
    ...game.villagers.list.filter((v) => v.arena).map((v) => ({ type: 'soldier', ref: v, name: v.name, level: v.lv, hp: v.hp, maxHp: v.maxHp })),
  ];
}

export function removeFighter(game, f) {
  if (f.type === 'foe') game.removeEnemy(f.ref);
  else if (f.type === 'mercenary') {
    game.mercenaries.active = game.mercenaries.active.filter((h) => h !== f.ref);
    game.emit('hunter', { state: 'departed', hunter: f.ref });
  } else game.villagers.list = game.villagers.list.filter((v) => v !== f.ref);
}
