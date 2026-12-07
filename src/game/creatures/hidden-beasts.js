import { hash2 } from '../../core/noise.js';
import { REGIONALS, LORE, levelOf } from './mythics.js';
import { regionCells } from '../../world/geography/region-map.js';
import { bodyOf } from '../simulation/game.js';

/** Minimum scattered hidden Divine/Secret beasts per land region. */
export const MIN_HIDDEN_BEASTS_PER_REGION = 2;
/** Maximum scattered hidden Divine/Secret beasts per land region. */
export const MAX_HIDDEN_BEASTS_PER_REGION = 3;
/** Minimum tile separation between hidden Divine/Secret spots in the same region. */
export const HIDDEN_BEAST_SPREAD = 340;
/** Distance (tiles) at which a hidden Divine/Secret beast wakes when approached. */
export const HIDDEN_BEAST_WAKE = 30;
/** Days before a slain hidden Divine/Secret beast returns to its spot. */
export const HIDDEN_BEAST_RETURN_DAYS = 7;

const HOME_PREFIX = 'hidden:';
const CLEAR_ORIGIN = 180;
const CLEAR_SETTLEMENT = 75;

const DIVINE_AND_SECRET = Object.freeze(
  Object.entries(REGIONALS)
    .filter(([, spec]) => spec.tier === 'divine' || spec.tier === 'secret')
    .map(([id, spec]) => ({ id, tier: spec.tier, biome: spec.biome, level: levelOf(id, spec.tier) })),
);

/**
 * Finds a standable tile near `(x, z)` for a waking hidden Divine/Secret beast.
 *
 * @param {object} game - Game instance.
 * @param {number} x - Target world X.
 * @param {number} z - Target world Z.
 * @param {string} kind - Creature id.
 * @returns {[number, number] | null} Standable coordinate or null.
 */
function standNear(game, x, z, kind) {
  const r = bodyOf(kind), p = game.player;
  for (let ring = 0; ring <= 6; ring++) {
    const n = Math.max(1, ring * 6);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const sx = x + Math.cos(a) * ring;
      const sz = z + Math.sin(a) * ring;
      if (game.enemyCanStand(sx, sz, r) && Math.hypot(sx - p.x, sz - p.z) > 5) return [sx, sz];
    }
  }
  return null;
}

/**
 * Manages unmarked, scattered Divine and Secret beasts across every land region (2–3 per region),
 * including rare high-level Divine/Secret beasts that can lurk even in low-tier regions.
 *
 * How: Lazily computes 2–3 spread-apart dry-land spots per land region (`regionSpots(rid)`),
 * drawing from all `divine` and `secret` creatures in `REGIONALS` at their full natural level.
 * Spots are never added to `BigMap` or `Minimap`; each beast wakes only when the player approaches
 * within `HIDDEN_BEAST_WAKE` tiles.
 * Why: Keeps exploration exciting with unmarked high-stakes encounters in every region without
 * cluttering the world map.
 * Benefits:
 * - Pure rules module (zero Three.js or DOM imports) with deterministic per-seed placement.
 * - Full save/load persistence for slain cooldowns and daily wound tracking.
 */
export class HiddenBeasts {
  constructor(game, saved) {
    this.game = game;
    const days = (o) => Object.entries(o && typeof o === 'object' ? o : {}).filter(([, v]) => Number.isFinite(v));
    this.slain = Object.fromEntries(days(saved?.slain));
    this.wounds = Object.fromEntries(days(saved?.wounds));
    this.regionCache = new Map(); // rid -> Array<spot>
    this.wait = 0;
  }

  /**
   * Serializes slain respawn days and active wounds for save files.
   *
   * @returns {{ slain: Record<string, number>, wounds: Record<string, number> }}
   */
  toJSON() {
    return { slain: { ...this.slain }, wounds: { ...this.wounds } };
  }

  /**
   * Computes and caches 2–3 unmarked, spread-apart Divine/Secret beast spots inside land region `rid`.
   *
   * How: Shuffles the region's land cells deterministically by `(seed, rid)`, keeps dry spots clear
   * of origin, starter/exile cities, and settlements, spreads picks by `HIDDEN_BEAST_SPREAD`, and
   * assigns distinct Divine/Secret species (allowing high-level beasts even in low-tier regions).
   * Why: Ensures every land region hosts 2–3 hidden Divine/Secret encounters without ocean misses
   * or clustered spawns.
   * Benefits:
   * - O(1) lookup after first visit to a region; zero map markers emitted.
   *
   * @param {number} rid - Region index in `gen.regionMap.regions`.
   * @returns {Array<{ key: string, rid: number, x: number, z: number, kind: string, tier: 'divine'|'secret', level: number }>}
   */
  regionSpots(rid) {
    const gen = this.game.gen;
    if (!gen?.regionMap || !Number.isInteger(rid) || !DIVINE_AND_SECRET.length) return [];
    if (this.regionCache.has(rid)) return this.regionCache.get(rid);
    const reg = gen.regionMap.regions[rid];
    if (!reg || reg.sea) {
      this.regionCache.set(rid, []);
      return [];
    }
    const quota = reg.cells < 480 ? MIN_HIDDEN_BEASTS_PER_REGION : MAX_HIDDEN_BEASTS_PER_REGION;
    const cells = regionCells(gen.regionMap, rid);
    const shuffled = cells
      .map((c, idx) => [c, hash2(idx, rid, gen.seed + 811)])
      .sort((a, b) => a[1] - b[1])
      .slice(0, 64)
      .map(([c]) => c);

    const spots = [];
    const usedKinds = new Set();
    for (let i = 0; i < shuffled.length && spots.length < quota; i++) {
      const [cx, cz] = shuffled[i];
      const x = Math.round(cx + (hash2(i, rid, gen.seed + 817) - 0.5) * 28);
      const z = Math.round(cz + (hash2(rid, i, gen.seed + 823) - 0.5) * 28);
      if (Math.hypot(x, z) < CLEAR_ORIGIN) continue;
      if (gen.beginningCityAt?.(x, z) || gen.exileCityAt?.(x, z)) continue;
      if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < HIDDEN_BEAST_SPREAD)) continue;
      const t = gen.natural(x, z);
      if (t.water || t.lava || t.ice || t.land || t.boiling) continue;
      if (gen.settlementsNear?.(x, z, CLEAR_SETTLEMENT).length) continue;

      // Pick from all Divine/Secret beasts (preferring distinct species; high-level beasts allowed anywhere)
      const pool = DIVINE_AND_SECRET.filter((b) => !usedKinds.has(b.id));
      const pickPool = pool.length ? pool : DIVINE_AND_SECRET;
      const idx = Math.floor(hash2(x, z, gen.seed + 829 + spots.length * 13) * pickPool.length) % pickPool.length;
      const chosen = pickPool[idx];
      usedKinds.add(chosen.id);
      spots.push({
        key: `${rid}:${spots.length}`,
        rid,
        x: x + 0.5,
        z: z + 0.5,
        kind: chosen.id,
        tier: chosen.tier,
        level: chosen.level,
      });
    }
    this.regionCache.set(rid, spots);
    return spots;
  }

  /**
   * Returns true if a hidden beast spot is currently alive (not on respawn cooldown).
   *
   * @param {{ key: string }} spot - Hidden beast spot descriptor.
   * @returns {boolean}
   */
  alive(spot) {
    return !(spot.key in this.slain) || this.game.day >= this.slain[spot.key];
  }

  /**
   * Returns the live spawned enemy instance for `spot`, or null.
   *
   * @param {{ key: string }} spot - Hidden beast spot descriptor.
   * @returns {object | null}
   */
  out(spot) {
    return this.game.enemies.find((e) => e.home === HOME_PREFIX + spot.key) ?? null;
  }

  /**
   * Checks hidden Divine/Secret spots in the player's current region once a second and wakes any
   * beast within `HIDDEN_BEAST_WAKE` tiles at its natural level.
   *
   * @param {number} dt - Elapsed simulation seconds.
   */
  tick(dt) {
    if ((this.wait -= dt) > 0) return;
    this.wait = 1;
    const g = this.game, p = g.player;
    if (!g.rules.enemies || g.dungeons?.inside) return;
    const reg = g.gen?.regionAt?.(p.x, p.z);
    if (!reg || reg.sea) return;
    for (const spot of this.regionSpots(reg.rid)) {
      if (Math.hypot(spot.x - p.x, spot.z - p.z) > HIDDEN_BEAST_WAKE) continue;
      if (!this.alive(spot) || this.out(spot)) continue;
      const pos = standNear(g, spot.x, spot.z, spot.kind);
      if (!pos) continue;
      const e = g.spawnEnemy(pos[0], pos[1], spot.kind);
      if (!e) continue;
      e.home = HOME_PREFIX + spot.key;
      e.hiddenBeast = true;
      e.level = spot.level;
      if (this.wounds[spot.key]) e.hp = Math.min(e.hp, this.wounds[spot.key]);
      g.toast(`A hidden ${spot.tier === 'divine' ? 'Divine' : 'Secret'} beast stirs: ${LORE[spot.kind]?.name ?? spot.kind} (Lv ${spot.level})!`);
    }
  }

  /**
   * Records defeat cooldown or remaining wounds when a hidden beast leaves play.
   *
   * @param {object} e - Enemy instance whose `home` starts with `'hidden:'`.
   */
  gone(e) {
    if (!e.home?.startsWith(HOME_PREFIX)) return;
    const key = e.home.slice(HOME_PREFIX.length);
    if (e.hp <= 0) {
      this.slain[key] = this.game.day + HIDDEN_BEAST_RETURN_DAYS;
      delete this.wounds[key];
    } else if (Number.isFinite(e.maxHp) && e.hp < e.maxHp) {
      this.wounds[key] = e.hp;
    }
  }

  /**
   * Heals wounds at dawn and clears expired respawn timers.
   */
  newDay() {
    this.wounds = {};
    for (const [key, day] of Object.entries(this.slain)) {
      if (this.game.day >= day) delete this.slain[key];
    }
  }
}
