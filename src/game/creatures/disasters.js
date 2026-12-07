import { hash2 } from '../../core/noise.js';
import { LORE, withinReach, isGreat } from './mythics.js';
import { ENEMY_KINDS, bodyOf, reachOf, DAY_SECONDS } from '../simulation/game.js';
import { BOUNTY, bearing } from '../story/quests.js';
import { crushable } from '../combat/tank.js';
import { MAX_RAID_BREAKS } from '../simulation/raids.js';
import { OBJECTS } from '../../world/features/objects.js';
import { TOP_LEVEL } from '../../world/generation/worldstate.js';
import { giantStep, giantClear, giantAttackBreakLandscape, smashable, natural, vaultStep, SMASH_HITS, GIANT_REACH_HEIGHT } from './giants.js';
import { BREAKOUT_GUIDE_ID } from '../story/guide.js';
import { isFeatureUnlocked } from '../progression/unlocks.js';

export { SMASH_HITS, BREAKOUT_GUIDE_ID };

// The monthly breakout. The great creatures keep to their territories, held there by a field that
// weakens once a month. Three days before it gives way the world is warned: which creature will break
// loose, and the castle it will end its march on. At dusk on the day it breaks out of its pit (a winged
// one flies out, the rest leap the wall; see giants.js). It goes for the structure nearest to it, then
// the structure nearest to that one, one after another, until it comes to a castle (see route). It
// smashes what stands in its way and strikes whoever is near; towers and guards do little to it. The march goes on
// whether anyone is there to see it or not, and tramples what lies on its road. The raid lasts from the
// moment it leaves its field until its days are up (see RAID_DAYS). Killed, it pays a bounty; otherwise,
// once its days at the castle are done, it goes home, and the raid counts as one not prevented (twenty
// of those end the world; see raids.js). Whatever of a place it broke is rebuilt three days later.
export const BREAKOUT_EVERY = 15; // days: every 15 days
export const FIRST_DISASTER = 15; // the day of the first breakout
export const WARN_DAYS = 3; // the world is warned this many days before
export const BREAKOUT_FROM = 600; // tiles: the creature keeps a territory this close to the player
export const CASTLE_REACH = 2400; // tiles: it marches on the nearest castle to its territory within this
export const MAX_VILLAGE_STOPS = 4; // villages it wrecks, at most, before it makes for the nearest castle
// The raid runs from the moment it leaves its field to its last blow on the castle: RAID_DAYS, and a day
// more for each step up the great tiers (Legendary 4 days, Mythical and Abomination 5, Absolute 6). Most of that it is on the road,
// trampling what it walks over; what is left it spends battering the castle.
export const RAID_DAYS = 3;
export const RAID_DAY_PER_TIER = 1;
export const MARCH_SHARE = 0.75; // of its raid spent on the road (and in the villages on it)
export const VILLAGE_SHARE = 0.04; // of its raid spent wrecking each village on its way
export const MIN_PACE = 0.6; // tiles a second: however short its road, it never crawls slower than this
export const VILLAGE_STAY = 60; // seconds, at least, it spends wrecking each village on its way
export const CASTLE_STAY = 120; // seconds, at least, it batters the castle before it goes home
const CATCH_UP_STEP = 5; // seconds: time slept through is walked in steps this long
export const VILLAGE_BREAKS = 10; // pieces a village loses when nobody is there to see
export const OFFSCREEN_BREAKS = 20; // pieces the castle loses when nobody is there to see
export const DISASTER_NEAR = 60; // tiles: the creature is there to be seen while the player is this close to it
export const REBUILD_DAYS = 3;
export const DEFENDER_SHARE = 0.2; // towers and guards do a fifth of their damage to a great creature
// seconds between blows on a piece it stands and batters: a piece every six seconds, the same as it
// breaks with nobody there to see, so that watching it costs a place no more than leaving it alone
const BATTER_EVERY = 2;
const DUSK = 0.56;
// Defending a place is rewarded. Whoever brings its creature down is paid the bounty; whoever did a
// fair share of the damage is paid that share of it; and whoever was there (dealt a fair share, or
// stood guard near the creature long enough) is thanked besides, with half the bounty's coins and a
// quarter of its experience for every piece still standing, and gold from the castle's king. The castle
// saved forgives the player whatever they have done to it (law.js).
export const FAIR_SHARE = 0.1; // of the damage the creature took
export const STOOD_GUARD = 30; // seconds near the creature while it is out
export const KING_GOLD = { common: 1, rare: 1, unique: 2, legendary: 3, mythical: 4, abomination: 5, absolute: 6 }; // gold bars

const STAGES = ['march', 'wreck'];
const stayOf = (s) => (s.kind === 'castle' ? CASTLE_STAY : VILLAGE_STAY);
// days a raid by a creature of this kind lasts
const RAID_STEPS = { legendary: 1, mythical: 2, abomination: 2, absolute: 3 };
export const raidDays = (kind) => RAID_DAYS + RAID_DAY_PER_TIER * (RAID_STEPS[ENEMY_KINDS[kind]?.tier] ?? 0);
const quotaOf = (s) => (s.kind === 'castle' ? OFFSCREEN_BREAKS : VILLAGE_BREAKS);
// a place on its way, as the raid remembers it
const stopOf = (st) => ({ key: st.key, name: st.name, kind: st.kind, x: st.x + 0.5, z: st.z + 0.5, radius: st.radius ?? 20 });
const finite = (...v) => v.every(Number.isFinite);
const validStop = (s) => !!s && typeof s.key === 'string' && typeof s.name === 'string' && (s.kind === 'village' || s.kind === 'castle') && finite(s.x, s.z, s.radius);
const great = (c) => !!c && typeof c.kind === 'string' && !!ENEMY_KINDS[c.kind] && typeof c.territory === 'string' && typeof c.place === 'string' && finite(c.from?.x, c.from?.z);

export class Disasters {
  constructor(game, saved) {
    this.game = game;
    this.next = Number.isFinite(saved?.next) ? saved.next : Math.max(FIRST_DISASTER, game.day + 1);
    this.stopped = Number.isInteger(saved?.stopped) && saved.stopped >= 0 ? saved.stopped : 0;
    this.history = Array.isArray(saved?.history) ? saved.history.filter((k) => typeof k === 'string').slice(-16) : [];
    this.roll = Math.random;
    // the one the world has been warned of
    const c = saved?.coming;
    this.coming = great(c) && finite(c.day, c.x, c.z) ? { ...c, from: { ...c.from } } : null;
    // the one on the march; an older save's disaster (with no route) is let go
    const d = saved?.current;
    this.current = great(d) && Array.isArray(d.stops) && d.stops.length && d.stops.every(validStop) && Number.isInteger(d.stop) &&
      d.stop >= 0 && d.stop < d.stops.length && STAGES.includes(d.stage) &&
      finite(d.x, d.z, d.hp, d.max, d.pace, d.stay, d.unseen, d.here, d.broken, d.quota)
      ? { ...d, from: { ...d.from }, stops: d.stops.map((s) => ({ ...s })) } : null;
    // a raid saved before raids lasted days: it starts its days over from where it stands
    if (this.current && !finite(this.current.length, this.current.elapsed)) {
      Object.assign(this.current, { days: raidDays(this.current.kind), length: raidDays(this.current.kind) * DAY_SECONDS * (game.rules?.dayLength ?? 1), elapsed: 0 });
    }
    if (this.coming && !(Array.isArray(this.coming.stops) && this.coming.stops.every(validStop))) delete this.coming.stops;
    this.ruins = (Array.isArray(saved?.ruins) ? saved.ruins : [])
      .filter((r) => Number.isInteger(r?.x) && Number.isInteger(r?.z) && Number.isFinite(r?.day)).map((r) => ({ x: r.x, z: r.z, day: r.day }));
    this.hits = new Map(); // "x,z" -> blows a piece can still take
    this.pieces = new Map(); // a settlement's key -> its pieces a giant can bring down, as [x, z]
  }

  toJSON() {
    const e = this.current && this.creature();
    if (e && e.hp > 0) Object.assign(this.current, { hp: e.hp, x: e.x, z: e.z });
    return { next: this.next, stopped: this.stopped, history: [...this.history], coming: this.coming, current: this.current, ruins: this.ruins };
  }

  /**
   * Records a creature species that has just broken out or been prevented so the next breakout
   * chooses a different random species instead of repeating the same creature.
   *
   * How: Appends `kind` to `this.history` and caps retention to the most recent 16 breakouts.
   * Why: Prevents back-to-back repeats (e.g., stopping Creature A always brings a random Creature B next).
   * Benefits:
   * - Persisted in `toJSON()` so save/load remembers prevented creatures across sessions.
   *
   * @param {string} kind - Creature kind ID from `ENEMY_KINDS`.
   */
  recordKind(kind) {
    if (!kind || typeof kind !== 'string') return;
    this.history.push(kind);
    if (this.history.length > 16) this.history = this.history.slice(-16);
  }

  settlement(key) {
    const [cx, cz] = key.split(',').map(Number);
    return this.game.gen.settlementFor(cx, cz);
  }

  // The castle the current breakout marches on.
  place() { return this.settlement(this.current.place); }

  creature() { return this.game.enemies.find((e) => e.disaster) ?? null; }

  // Has a disaster broken the piece at, or next to, this tile? A tower that has does not shoot.
  ruinedNear(x, z) { return this.ruins.some((r) => Math.abs(r.x - x) <= 1 && Math.abs(r.z - z) <= 1); }

  /**
   * Reports whether Creature Breakouts have been revealed/unlocked for this world.
   *
   * How: Delegates to `isFeatureUnlocked(this.game, 'breakout')`, which unlocks when Act I ends
   * (`story.done`): the twelve Legendary trials are won and Hesper has told of the Twelve and the Low
   * Ember. The first breakout comes five days later (`Story.finish`).
   * Why: Prevents Creature Breakout warnings and countdowns from spoiling Hesper's Low Ember lore
   * revelation or overwhelming Level 1 players during their first survival quests.
   * Benefits:
   * - Single gating check shared by `tick()` and `hudLine()`.
   *
   * @returns {boolean} True when breakouts are unlocked.
   */
  isUnlocked() {
    return isFeatureUnlocked(this.game, 'breakout');
  }

  tick(dt = 0) {
    const g = this.game;
    if (!this.current && g.rules.enemies > 0 && this.isUnlocked()) {
      if (!this.coming && g.day >= this.next - WARN_DAYS) this.warn();
      if (this.coming && g.day >= this.coming.day && g.time >= DUSK) this.start();
    }
    const d = this.current;
    if (!d) return;
    const p = g.player;
    let e = this.creature();
    if (e) {
      d.x = e.x;
      d.z = e.z;
      if (e.hp > 0) d.hp = e.hp; // kept as it goes, so a save made mid-fight keeps its wounds
    }
    const near = Math.hypot(p.x - d.x, p.z - d.z) <= DISASTER_NEAR;
    if (near && !e) e = this.arrive();
    else if (!near && e) {
      g.removeEnemy(e); // its health is kept in `current` by gone()
      e = null;
    }
    d.elapsed += dt;
    d.clock = g.day + g.time;
    if (e) d.stood = (d.stood ?? 0) + dt;
    else this.march(dt);
    this.advance(dt, !e);
  }

  // The boss's bar, while it is on the march: { name, tier, hp, max, dealt, share, near, daysLeft },
  // where max is its full health, dealt the damage the player has done it this raid and share that
  // as a part of its full health; near: it is here, in sight. Or null when there is no raid.
  bossBar() {
    const d = this.current;
    if (!d) return null;
    const e = this.creature(), spec = ENEMY_KINDS[d.kind], max = spec.hp, hp = Math.max(0, e?.hp ?? d.hp);
    return {
      name: d.name, tier: spec.tier, hp, max, dealt: d.dealt ?? 0, share: Math.min(1, (d.dealt ?? 0) / max),
      near: !!e, daysLeft: this.daysLeft(),
    };
  }

  // Days of its raid still to run.
  daysLeft() {
    const d = this.current;
    return d ? Math.max(0, (d.length - d.elapsed) / (DAY_SECONDS * (this.game.rules.dayLength ?? 1))) : 0;
  }

  // Time the player slept or fainted through: it walks on, unseen, as far as that time takes it.
  catchUp(seconds) {
    const g = this.game, e = this.creature();
    if (e) g.removeEnemy(e);
    while (this.current && seconds > 0) {
      const step = Math.min(CATCH_UP_STEP, seconds);
      seconds -= step;
      this.current.elapsed += step;
      this.march(step);
      if (this.current) this.advance(step, true);
    }
    if (this.current) this.current.clock = g.day + g.time;
  }

  // "about 300 tiles to the north-east", from (fx, fz) to (x, z), rounded as rumours are.
  static where(g, fx, fz, x, z) {
    return `about ${g.story.rounded(Math.hypot(x - fx, z - fz))} tiles to the ${bearing(fx, fz, x, z)}`;
  }

  // What a villager has heard of the raid, told from where they live; or null when none is coming or out.
  rumour(v) {
    const g = this.game, c = this.coming, d = this.current, home = v?.home;
    if (!home || (!c && !d)) return null;
    const here = (x, z) => `${Disasters.where(g, home.x, home.z, x, z)} of here`;
    const stops = d ? d.stops.slice(d.stop) : c.stops ?? [];
    const villages = stops.filter((s) => s.kind === 'village');
    const target = d ? d.place : c.place;
    const ours = v.place === target ? ' It is coming for us!' : villages.some((s) => s.key === v.place) ? ' We are in its path!' : '';
    const via = villages.length ? `, right through ${villages.map((s) => s.name).join(', ')}` : '';
    if (c && !d) {
      return `They say the field round the ${c.name}'s territory, ${here(c.from.x, c.from.z)}, is giving way. It breaks loose ${Disasters.when(c.day - g.day)} and will march on ${c.placeName}, ${here(c.x, c.z)}${via}.${ours}`;
    }
    const s = d.stops[d.stop], left = Math.ceil(this.daysLeft());
    const doing = d.stage === 'wreck' ? `tearing ${s.name} apart` : `making for ${s.name}`;
    const onward = s.kind === 'castle' ? '' : ` It marches on ${d.placeName}, ${here(d.stops.at(-1).x, d.stops.at(-1).z)}${via},`;
    return `The ${d.name} is out, ${here(d.x, d.z)}, ${doing}.${onward} It will rampage ${left} more day${left === 1 ? '' : 's'}.${ours}`;
  }

  // The creature that is to break loose, and the castle it will march on, are chosen, and the world is
  // told. When there is none to come, it looks again tomorrow.
  warn() {
    const g = this.game, c = this.pick();
    if (!c) {
      this.next = g.day + 1 + WARN_DAYS;
      return null;
    }
    this.coming = { ...c, day: Math.max(this.next, g.day + WARN_DAYS) };
    this.announce();
    g.emit('disaster', { state: 'warn', disaster: this.coming });
    return this.coming;
  }

  // The warning, given when the creature is chosen and again each morning until its night.
  announce() {
    const g = this.game, c = this.coming, p = g.player;
    g.herald(`The Low Ember is coming. The hearthward round the ${c.name}'s territory (${Disasters.where(g, p.x, p.z, c.from.x, c.from.z)} of you) is weakening! It will break loose ${Disasters.when(c.day - g.day)} and march on ${c.placeName} for ${raidDays(c.kind)} days`);
  }

  static when(days) { return days <= 0 ? 'tonight' : days === 1 ? 'tomorrow night' : `in ${days} days`; }

  /**
   * Selects a **random, non-repeating** Great Creature for the next monthly breakout, ensuring that
   * preventing Creature A causes the next breakout to unleash a different random Creature B.
   *
   * How:
   * 1. Collects alive land territories with a reachable castle within `BREAKOUT_FROM`, filtered by
   *    `withinReach(..., playerLevel)`, and groups them by distinct creature `kind` so every species
   *    has equal random weight.
   * 2. Excludes recently broken-out/prevented species (`this.history`) first, then excludes at least
   *    the immediately previous creature (`lastKind`).
   * 3. When only `lastKind` lives within `BREAKOUT_FROM` (e.g., player stays in one biome after
   *    preventing Creature A), widens the search radius (`1800`, `3600`) to find a different species B,
   *    or assigns a random different eligible land Great Creature species from `withinReach` so two
   *    consecutive breakouts never repeat the same creature.
   * Why: Makes every 30-day breakout feel varied and unpredictable — stopping Creature A guarantees
   * a fresh random Creature B next cycle.
   * Benefits:
   * - Equal per-species probability + strict anti-repeat memory saved across sessions.
   * - Preserves `<= BREAKOUT_FROM` locality whenever distinct species exist nearby (including breakout #1).
   *
   * @returns {Object|null} Breakout `coming` descriptor (minus `day`), or `null` when none eligible.
   */
  pick() {
    const g = this.game, p = g.player;
    const rng = () => {
      const v = typeof this.roll === 'function' ? this.roll() : Math.random();
      return Number.isFinite(v) ? Math.min(0.999999, Math.max(0, v)) : 0;
    };
    const gather = (radius) => {
      const raw = g.territories.near(p.x, p.z, radius)
        .filter((t) => !t.sea && g.territories.alive(t))
        .map((t) => ({ ...t, castle: this.castleFor(t) }))
        .filter((t) => t.castle);
      return withinReach(raw, g.progress.level);
    };

    const recent = new Set(this.history);
    const lastKind = this.history.length ? this.history[this.history.length - 1] : null;
    const chooseFrom = (sites, excludeSet) => {
      const filtered = sites.filter((s) => !excludeSet.has(s.kind));
      if (!filtered.length) return null;
      const byKind = new Map();
      for (const s of filtered) {
        if (!byKind.has(s.kind)) byKind.set(s.kind, []);
        byKind.get(s.kind).push(s);
      }
      const kinds = [...byKind.keys()];
      const chosenKind = kinds[Math.floor(rng() * kinds.length)];
      const pool = byKind.get(chosenKind);
      return pool[Math.floor(rng() * pool.length)];
    };

    const localSites = gather(BREAKOUT_FROM);
    let t = chooseFrom(localSites, recent) ?? (lastKind ? chooseFrom(localSites, new Set([lastKind])) : null);

    // If every nearby territory is the same species just prevented, widen search to find a different creature B
    if (!t && lastKind) {
      for (const wideR of [BREAKOUT_FROM * 3, BREAKOUT_FROM * 6]) {
        const wideSites = gather(wideR);
        t = chooseFrom(wideSites, recent) ?? chooseFrom(wideSites, new Set([lastKind]));
        if (t) break;
      }
    }

    // Final fallback: pick any local site, and if its species equals lastKind, roll a different eligible land Great Creature
    let chosenKind = t?.kind ?? null;
    if (!t && localSites.length) {
      t = localSites[Math.floor(rng() * localSites.length)];
      chosenKind = t.kind;
      if (lastKind && chosenKind === lastKind) {
        const allEligible = withinReach(
          Object.entries(ENEMY_KINDS)
            .filter(([, spec]) => !spec.sea && isGreat(spec.tier) && !spec.twelve && !spec.story) // never the true Titan, which keeps its throne
            .map(([kind, spec]) => ({ kind, tier: spec.tier })),
          g.progress.level,
        );
        const fresh = allEligible.filter((c) => !recent.has(c.kind));
        const alt = fresh.length ? fresh : allEligible.filter((c) => c.kind !== lastKind);
        if (alt.length) chosenKind = alt[Math.floor(rng() * alt.length)].kind;
      }
    }
    const stops = t && this.route(t);
    if (!t || !chosenKind || !stops) return null;
    return {
      kind: chosenKind, name: LORE[chosenKind]?.name ?? chosenKind, territory: t.key, from: { x: t.x, z: t.z },
      ...this.endOf(stops), stops,
    };
  }

  // The castle nearest a territory, within CASTLE_REACH; or null.
  castleFor(t) {
    const away = (s) => Math.hypot(s.x - t.x, s.z - t.z);
    return this.game.gen.settlementsNear(t.x, t.z, CASTLE_REACH).filter((s) => s.kind === 'castle').sort((a, b) => away(a) - away(b))[0] ?? null;
  }

  // The places it wrecks, in order: from its territory, the structure (village or castle) nearest to it,
  // then the one nearest to that, and so on. The first castle it comes to is the last stop. After
  // MAX_VILLAGE_STOPS villages it goes to the castle nearest to where it is. Null when no castle is in reach.
  route(from) {
    const left = this.game.gen.settlementsNear(from.x, from.z, CASTLE_REACH).filter((s) => s.kind === 'village' || s.kind === 'castle');
    const stops = [];
    let at = from;
    while (left.length) {
      const may = stops.length < MAX_VILLAGE_STOPS ? left : left.filter((s) => s.kind === 'castle');
      let next = null, far = Infinity;
      for (const s of may) {
        const sd = Math.hypot(s.x + 0.5 - at.x, s.z + 0.5 - at.z);
        if (sd < far) [next, far] = [s, sd];
      }
      if (!next) break;
      left.splice(left.indexOf(next), 1);
      stops.push((at = stopOf(next)));
      if (next.kind === 'castle') return stops;
    }
    return null;
  }

  // The castle at the end of a route, as the warning names it.
  endOf(stops) {
    const c = stops.at(-1);
    return { place: c.key, placeName: c.name, x: c.x, z: c.z };
  }

  // The field gives way: the creature the world was warned of breaks loose and sets off (or one chosen
  // now, when none was). Returns the breakout, or null when none comes: none to come, or the creature
  // was slain before its night.
  start() {
    const g = this.game, c = this.coming ?? this.pick();
    this.coming = null;
    this.next = g.day + BREAKOUT_EVERY;
    if (!c) return null;
    const t = g.territories.byKey(c.territory), stops = t && this.route(t), castle = stops && this.settlement(stops.at(-1).key);
    if (!t || !castle) return null;
    if (!g.territories.alive(t)) {
      this.stopped++;
      this.recordKind(c.kind);
      g.herald(`With the ${c.name} slain, the field round its territory holds. ${c.placeName} is safe until the next breakout`);
      g.emit('disaster', { state: 'prevented', disaster: c });
      return null;
    }
    const kind = c.kind || t.kind;
    const max = ENEMY_KINDS[kind].hp, hp = Math.min(max, g.territories.wounds[t.key] ?? max);
    let length = 0, at = t;
    for (const s of stops) {
      length += Math.hypot(s.x - at.x, s.z - at.z);
      at = s;
    }
    // its days on the road, less its time in the villages, set its pace
    const days = raidDays(kind), total = days * DAY_SECONDS * (g.rules.dayLength ?? 1);
    const villageStay = Math.max(VILLAGE_STAY, total * VILLAGE_SHARE), villages = stops.length - 1;
    const road = Math.max(60, total * MARCH_SHARE - villages * villageStay);
    const d = (this.current = {
      kind, name: c.name, territory: t.key, from: { x: t.x, z: t.z }, place: castle.key, placeName: castle.name,
      stops, stop: 0, stage: 'march', stay: 0, unseen: 0, here: 0, x: t.x, z: t.z,
      pace: Math.max(MIN_PACE, length / road), hp, max: hp, // max: what it came with, against which the player's share is reckoned
      days, length: total, elapsed: 0, clock: g.day + g.time, razed: 0,
      broken: 0, dealt: 0, stood: 0, quota: stops.reduce((n, s) => n + quotaOf(s), 0),
    });
    // out in its territory already, with the player there to see: it goes just as it is
    const e = g.territories.out(t);
    if (e) {
      e.disaster = true;
      Object.assign(d, { x: e.x, z: e.z, hp: e.hp, max: e.hp });
    }
    const via = stops.length > 1 ? `, through ${stops.slice(0, -1).map((s) => s.name).join(', ')}` : '';
    g.herald(`The ${c.name} has broken loose from its field and is marching on ${castle.name}${via}, wrecking all in its way for ${days} days! Stop it (${g.raids?.breaks ?? 0}/${MAX_RAID_BREAKS} raids unprevented)`);
    g.emit('disaster', { state: 'start', disaster: d });
    return d;
  }

  // The player has come near: there it is, wherever its march has brought it.
  arrive() {
    const g = this.game, d = this.current, body = bodyOf(d.kind);
    for (let ring = 0; ring <= 8; ring++) {
      const n = Math.max(1, ring * 6);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, x = d.x + Math.cos(a) * ring, z = d.z + Math.sin(a) * ring;
        if (!giantClear(g, x, z, body, d.kind)) continue;
        const e = g.spawnEnemy(x, z, d.kind);
        Object.assign(e, { home: d.territory, disaster: true, hp: d.hp });
        return e;
      }
    }
    return null;
  }

  // Unseen, it goes on toward the next place on its way, over everything, at its pace.
  march(dt) {
    const d = this.current;
    if (d.stage !== 'march') return;
    const s = d.stops[d.stop], dx = s.x - d.x, dz = s.z - d.z, dist = Math.hypot(dx, dz);
    if (dist < 0.01) return;
    const step = Math.min(dist, d.pace * dt), x0 = d.x, z0 = d.z;
    d.x += (dx / dist) * step;
    d.z += (dz / dist) * step;
    this.trample(x0, z0, d.x, d.z, false);
  }

  // What lies in its road from (x0, z0) to (x1, z1), as wide as its body: wild growth is flattened, and,
  // unseen, trees, rocks and whatever the player built there are knocked down too (seen, its own steps
  // knock those down; see giantStep). The places on its way are left to their own reckoning.
  trample(x0, z0, x1, z1, seen) {
    const g = this.game, w = g.world, d = this.current, r = Math.max(1, bodyOf(d.kind));
    const lx = x1 - x0, lz = z1 - z0, len2 = lx * lx + lz * lz;
    for (let z = Math.floor(Math.min(z0, z1) - r); z <= Math.floor(Math.max(z0, z1) + r); z++) {
      for (let x = Math.floor(Math.min(x0, x1) - r); x <= Math.floor(Math.max(x0, x1) + r); x++) {
        const px = x + 0.5 - x0, pz = z + 0.5 - z0, t = len2 ? Math.max(0, Math.min(1, (px * lx + pz * lz) / len2)) : 0;
        if (Math.hypot(px - lx * t, pz - lz * t) > r) continue;
        const o = w.get(x, z);
        if (!o || g.gen.settlementAt(x, z)) continue;
        if (crushable(o)) {
          if (seen) g.crush(x, z);
          else w.remove(x, z, g.day, o.regrow ?? OBJECTS[o.t]?.regrow ?? 0);
        } else if (!seen && smashable(o)) this.breakColumn(x, z);
        else continue;
        g.damage?.delete(x + ',' + z);
        d.razed = (d.razed ?? 0) + 1;
      }
    }
  }

  // How long it stays at a place on its way: a share of its raid at a village; at the castle, the rest of
  // its days.
  stayFor(s) {
    const d = this.current;
    if (!finite(d.length, d.elapsed)) return stayOf(s);
    return s.kind === 'castle' ? Math.max(CASTLE_STAY, d.length - d.elapsed) : Math.max(VILLAGE_STAY, d.length * VILLAGE_SHARE);
  }

  // It comes to the place it is making for, and leaves once its time there is up. unseen: nobody is
  // there to see it, this moment.
  advance(dt, unseen) {
    const d = this.current, s = d.stops[d.stop];
    if (d.stage === 'march') {
      if (Math.hypot(s.x - d.x, s.z - d.z) > s.radius) return;
      const stay = this.stayFor(s);
      Object.assign(d, { stage: 'wreck', stay, full: stay, unseen: 0, here: 0 });
      this.game.emit('disaster', { state: 'arrive', disaster: d });
      return;
    }
    d.stay -= dt;
    if (unseen) d.unseen += dt;
    if (d.stay <= 0) this.leave();
  }

  // Its time at a place is up. What nobody saw it break there is down by now, in proportion to the time
  // nobody watched; and it goes on to the next place, or home from the castle.
  leave() {
    const d = this.current, s = d.stops[d.stop];
    this.breakAway(s, Math.round((quotaOf(s) - d.here) * Math.min(1, d.unseen / (d.full || stayOf(s)))));
    delete d.full;
    d.stop++;
    d.stage = 'march';
    if (d.stop >= d.stops.length) this.goHome();
  }

  // Done with the castle: it goes back to its territory, with whatever wounds it has.
  goHome() {
    const g = this.game, d = this.current, e = this.creature(), r = this.reward(false, e?.hp ?? d.hp);
    if (e) g.removeEnemy(e); // home, with its wounds (see Territories.gone)
    else if (d.hp < ENEMY_KINDS[d.kind].hp) g.territories.wounds[d.territory] = d.hp;
    g.toast(`The ${d.name} has gone back to its territory. ${d.placeName} will rebuild${r ? `. For holding the line:${Disasters.thanks(r)}` : ''}`);
    this.finish();
    g.raids?.recordBreak(1, 'disaster');
  }

  /**
   * Builds the persistent HUD "Creature Breakout" big-quest row summarizing active breakouts,
   * 3-day warnings, or the countdown until the next monthly barrier weakening.
   *
   * How: Evaluates `this.current`, `this.coming`, or `this.next` against `game.day`, returning
   * `{ who, what, state, danger, trackable }`. Returns `null` only when enemies are disabled or
   * the world has already crumbled (`raids.crumbled` / `raids.gameOver`).
   * Why: Previously `hudLine()` returned `null` for ~23+ days of every 30-day cycle, leaving
   * players with no persistent quest visibility, countdown, or progress tracking for Legendary and
   * higher creature breakouts.
   * Benefits:
   * - Surfaces the monthly creature breakout threat as a persistent big quest alongside The Twelve.
   * - Separates active/imminent danger styling (`danger: true`) from the calm countdown (`danger: false`).
   * - Exposes `trackable` so the HUD can center the map and attach a compass/waypoint guide.
   *
   * @returns {{ who: string, what: string, state: string, danger: boolean, trackable: boolean } | null} HUD row descriptor or `null`.
   */
  hudLine() {
    const g = this.game, c = this.coming, d = this.current, p = g.player;
    if (g.rules.enemies <= 0 || g.raids?.crumbled || g.raids?.gameOver) return null;
    if (!this.isUnlocked()) return null;
    const away = (x, z) => `${Math.round(Math.hypot(x - p.x, z - p.z))} m ${bearing(p.x, p.z, x, z)}`;
    const breaks = g.raids?.breaks ?? 0;
    const count = ` (${breaks}/${MAX_RAID_BREAKS} unprevented)`;
    const stoppedTag = this.stopped > 0 ? ` · ${this.stopped} stopped` : '';
    const who = `Creature Breakout${stoppedTag}`;
    if (d) {
      const s = d.stops[d.stop], at = d.stage === 'wreck', castle = d.stops.at(-1);
      const what = at && s.kind === 'village' ? `The ${d.name} is wrecking ${s.name} on its way to ${d.placeName}`
        : at ? `The ${d.name} is attacking ${d.placeName}` : `The ${d.name} is marching on ${d.placeName}${s.kind === 'village' ? `. ${s.name} lies in its path` : ''}`;
      const where = ` It is ${away(d.x, d.z)}${at && s.kind === 'castle' ? '' : `; ${d.placeName} is ${away(castle.x, castle.z)}`}.`;
      const left = this.daysLeft();
      return { who, what: `${what}.${where} Stop it for a reward${count}`, state: left >= 1 ? `${Math.ceil(left)}d left` : 'last hours', danger: true, trackable: true };
    }
    if (c) {
      return {
        who,
        what: `The ${c.name} will break loose ${Disasters.when(c.day - g.day)}, ${away(c.from.x, c.from.z)}, and march on ${c.placeName} (${away(c.x, c.z)}) for ${raidDays(c.kind)} days${count}`,
        state: c.day - g.day > 0 ? `in ${c.day - g.day}d` : 'tonight',
        danger: true,
        trackable: true,
      };
    }
    const days = Math.max(0, this.next - g.day);
    return {
      who,
      what: `Great creatures break loose every ${BREAKOUT_EVERY} days. Stop them to protect the realm${count}`,
      state: days > 0 ? `in ${days}d` : 'soon',
      danger: false,
      trackable: false,
    };
  }

  /**
   * Resolves a map/compass guide descriptor for the current breakout state so clicking the
   * HUD "Creature Breakout" row centers the world map and enables live directional tracking.
   *
   * How: Computes distance and bearing from the player to the active rampaging creature (`current`)
   * or the weakening territory (`coming`). When dormant between cycles, returns a non-positional
   * summary card explaining the 30-day cycle and `MAX_RAID_BREAKS` stakes.
   * Why: Gives players one-click map inspection and compass/waypoint guidance to intercept
   * Legendary+ breakouts instead of searching blindly across the map.
   * Benefits:
   * - Reuses `BigMap.show()` and `Guide` seamlessly for both active threats and dormant info cards.
   * - Updates dynamically as the giant marches when paired with `Guide.tick()`.
   *
   * @returns {{ name: string, note: string, x?: number, z?: number, distance?: number, way?: string, color?: string, arrive?: string } | null} Guide target or `null`.
   */
  guideSpot() {
    const g = this.game, p = g.player;
    if (g.rules.enemies <= 0 || g.raids?.crumbled || g.raids?.gameOver) return null;
    const spotAt = (x, z, name, note, color, arrive) => ({
      x,
      z,
      name,
      note,
      distance: Math.round(Math.hypot(x - p.x, z - p.z)),
      way: bearing(p.x, p.z, x, z),
      color,
      arrive,
    });
    const d = this.current;
    if (d) {
      const s = d.stops[d.stop];
      const doing = d.stage === 'wreck' ? `wrecking ${s.name}` : `marching on ${d.placeName}`;
      return spotAt(d.x, d.z, d.name, `The ${d.name} is ${doing} (${Math.ceil(this.daysLeft())}d left). Slay it before its rampage ends.`, '#ff2a2a', `slay the ${d.name}`);
    }
    const c = this.coming;
    if (c) {
      return spotAt(c.from.x, c.from.z, `${c.name}'s territory`, `The ${c.name} breaks loose ${Disasters.when(c.day - g.day)} to march on ${c.placeName}. Slay it here before dusk to stop the breakout early.`, '#ff7a3a', `slay the ${c.name} before dusk`);
    }
    const days = Math.max(0, this.next - g.day);
    return {
      name: 'Creature Breakout',
      note: `Every ${BREAKOUT_EVERY} days the field holding great creatures weakens and one breaks loose near you (next ${days > 0 ? `in ${days} day${days === 1 ? '' : 's'}` : 'soon'}). Stopping them protects castles and earns bounties; ${MAX_RAID_BREAKS} unprevented breakouts end the world.`,
    };
  }

  // The standing piece of the place it is wrecking nearest to it, looked for afresh once a second.
  pieceNear(e, dt) {
    const g = this.game, d = this.current;
    if ((e.look = (e.look ?? 0) - dt) > 0 && e.piece && smashable(g.world.get(e.piece[0], e.piece[1]))) return e.piece;
    e.look = 1;
    const st = this.settlement(d.stops[d.stop].key);
    let best = null, far = Infinity;
    for (const pc of st ? this.piecesOf(st) : []) {
      const pd = Math.hypot(pc[0] + 0.5 - e.x, pc[1] + 0.5 - e.z);
      if (pd < far && smashable(g.world.get(pc[0], pc[1]))) {
        best = pc;
        far = pd;
      }
    }
    return (e.piece = best);
  }

  /**
   * How: Fights an intercepting player from its position, then resumes the siege route.
   * Why: A breakout needs ranged pressure without chasing the player away from the threatened place.
   * Benefits: The siege clock and civilian attacks still use the existing breakout rules.
   * @param {Object} e - Live breakout creature.
   * @param {number} dt - Elapsed simulation time in seconds.
   * @returns {void}
   */
  move(e, dt) {
    const g = this.game, d = this.current, spec = ENEMY_KINDS[e.kind], reach = reachOf(e.kind), p = g.player;
    if (!d) return;
    // out of its pit or over a cliff, in flight or in a leap: it finishes that before anything else
    if (e.vault) {
      e.moving = vaultStep(g, e, dt);
      return;
    }
    e.cool -= dt;
    if (e.engaged > 0) e.engaged = Math.max(0, e.engaged - dt);
    e.strike = Math.max(0, (e.strike ?? 0) - dt);
    if (e.slow > 0) e.slow -= dt;
    if (e.stun > 0) {
      e.stun -= dt;
      return;
    }
    let foe = p, best = Math.hypot(p.x - e.x, p.z - e.z);
    const confrontsPlayer = best < 24 && g.canSee(e.x, e.y + 0.6 + Math.max(0, spec.size - 1) * 2.2, e.z, p.x, p.y + 0.7, p.z);
    if (!confrontsPlayer) {
      for (const v of g.villagers.list) {
        if (v.calm) continue; // Hesper is no one's prey
        const dv = Math.hypot(v.x - e.x, v.z - e.z);
        if (dv < best) {
          foe = v;
          best = dv;
        }
      }
    }
    // it strikes what it can reach: not across rock, nor from a floor far above or below
    const fy = foe === p ? p.y : foe.y ?? g.ground(foe.x, foe.z);
    const inMelee = best < reach + 0.3 && Math.abs(fy - e.y) <= GIANT_REACH_HEIGHT;
    if (confrontsPlayer) {
      e.engaged = 2;
      e.dir = Math.atan2(e.z - p.z, p.x - e.x);
      if (spec.ranged || !inMelee) g.fireBossShot(e, spec, p, p.y);
    }
    if ((!confrontsPlayer || !spec.ranged) && inMelee && e.cool <= 0 && !g.campWardAt(foe.x, foe.z, fy) && g.canSee(e.x, e.y + 1, e.z, foe.x, fy + 1, foe.z)) {
      e.cool = 1.3;
      e.strike = 0.35;
      const ax = foe.x, az = foe.z;
      if (foe === p) g.hurt(spec.damage * g.rules.enemyDamage, e);
      else g.villagers.hurt(foe, spec.damage);
      giantAttackBreakLandscape(g, e, ax, Math.max(fy, e.y), az, 1, foe !== p); // from its own feet, when its foe is in the last crater
    }
    e.moving = false;
    if (confrontsPlayer) return;
    let goal = best < 10 && foe !== p ? foe : null;
    if (!goal && d.stage === 'wreck') {
      const piece = this.pieceNear(e, dt);
      if (piece && Math.hypot(piece[0] + 0.5 - e.x, piece[1] + 0.5 - e.z) <= reach + 0.5) {
        // within its reach: it stands and batters it
        e.dir = Math.atan2(-(piece[1] + 0.5 - e.z), piece[0] + 0.5 - e.x);
        if ((e.smash = (e.smash ?? 0) - dt) <= 0) {
          // over a long siege it batters no faster than it would break the place unseen
          const s = d.stops[d.stop];
          e.smash = Math.max(BATTER_EVERY, (d.full ?? stayOf(s)) / (quotaOf(s) * SMASH_HITS));
          e.strike = 0.35;
          this.smash(piece[0], piece[1]);
        }
        return;
      }
      if (piece) goal = { x: piece[0] + 0.5, z: piece[1] + 0.5 };
    }
    goal ??= d.stops[d.stop];
    const dx = goal.x - e.x, dz = goal.z - e.z, dist = Math.hypot(dx, dz);
    if (dist < reach * 0.7) return;
    const ux = dx / dist, uz = dz / dist;
    e.dir = Math.atan2(-uz, ux);
    // on the road it keeps its raid's pace, seen or not; after a foe or a piece it goes at full speed
    const speed = goal === d.stops[d.stop] && d.stage === 'march' ? Math.min(spec.speed, d.pace) : spec.speed;
    const x0 = e.x, z0 = e.z;
    const keep = (x, z) => !g.creatureWardBlocks(e, x, z);
    e.moving = giantStep(g, e, ux, uz, speed * (e.slow > 0 ? 0.5 : 1) * dt, dt, keep, true);
    g.repelCreatureFromWard(e);
    if (e.moving) this.trample(x0, z0, e.x, e.z, true);
  }

  // One blow on the piece at (x, z); the last brings it down. A tree or a rock goes at the first.
  smash(x, z) {
    const g = this.game, key = x + ',' + z, o = g.world.get(x, z);
    if (!smashable(o)) return;
    const left = natural(g, x, z, o) ? 0 : (this.hits.get(key) ?? SMASH_HITS) - 1;
    g.emit('hit', { x, z, object: o.t, destroyed: left <= 0 });
    if (left > 0) return void this.hits.set(key, left);
    this.hits.delete(key);
    this.breakColumn(x, z);
  }

  // Bring down the piece on the ground here and everything built above it: walls, windows and roofs
  // on every storey (floors stay). A piece of a settlement's own is remembered, to be rebuilt.
  breakColumn(x, z) {
    const g = this.game, w = g.world, o = w.get(x, z), planned = !!g.gen.settledCell(x, z)?.obj;
    w.remove(x, z, g.day, planned ? 0 : OBJECTS[o?.t]?.regrow ?? 0);
    if (!planned) return; // a tree or a rock knocked aside on the way: nature regrows it, and it does not count
    for (let l = 1; l <= TOP_LEVEL; l++) {
      if (w.getAt(x, z, l)) w.put(x, z, l, 'obj', null);
      if (w.getRoof(x, z, l)) w.put(x, z, l, 'roof', null);
    }
    if (w.getRoof(x, z)) w.setRoof(x, z, null);
    this.ruins.push({ x, z, day: g.day });
    if (this.current) {
      this.current.broken++;
      this.current.here++;
    }
  }

  // A settlement's pieces that a giant can bring down, as [x, z], worked out once.
  piecesOf(st) {
    if (!this.pieces.has(st.key)) {
      const list = [];
      for (const [k, cell] of st.cells) {
        if (!smashable(cell.obj)) continue;
        const [dx, dz] = k.split(',').map(Number);
        list.push([st.x + dx, st.z + dz]);
      }
      this.pieces.set(st.key, list);
    }
    return this.pieces.get(st.key);
  }

  // Nobody saw: this many of the place's pieces are down, the same ones for the same day.
  breakAway(s, n) {
    const g = this.game, st = this.settlement(s.key);
    if (!st || n <= 0) return;
    const pieces = this.piecesOf(st).filter(([x, z]) => smashable(g.world.get(x, z)));
    const order = (a) => hash2(a[0], a[1], g.seed + g.day);
    pieces.sort((a, b) => order(a) - order(b));
    for (const [x, z] of pieces.slice(0, n)) this.breakColumn(x, z);
  }

  // Damage the player has done to the creature of the breakout.
  credit(amount) {
    if (this.current && amount > 0) this.current.dealt = (this.current.dealt ?? 0) + amount;
  }

  // The castle thanks its defender (see FAIR_SHARE). killed: the player brought its creature down;
  // left: the health it still has. Pays it out and returns { coins, xp, gold, pardoned }, or null
  // when the player did nothing to earn it.
  reward(killed, left = 0) {
    const g = this.game, d = this.current, tier = ENEMY_KINDS[d.kind].tier, [coins, xp] = BOUNTY[tier];
    const taken = Math.max(1, (d.max ?? d.hp) - Math.max(0, left));
    const share = killed ? 1 : Math.min(1, (d.dealt ?? 0) / taken), fair = share >= FAIR_SHARE;
    if (!fair && (d.stood ?? 0) < STOOD_GUARD) return null;
    const saved = Math.max(0, 1 - d.broken / (d.quota || OFFSCREEN_BREAKS));
    const paid = fair ? share : 0, st = this.place(), castle = st?.kind === 'castle';
    const r = {
      coins: Math.round(coins * (paid + 0.5 * saved)), xp: Math.round(xp * (paid + 0.25 * saved)),
      gold: castle && fair ? KING_GOLD[tier] ?? 1 : 0, pardoned: false,
    };
    if (!r.coins && !r.xp && !r.gold) return null; // stood by while it was all wrecked: nothing to thank them for
    r.pardoned = castle && g.law.pardon(d.place, 'saved');
    if (r.coins) g.give('coin', r.coins);
    if (r.gold) g.give('gold_bar', r.gold);
    if (r.xp) g.gainXp(r.xp);
    return r;
  }

  // What a reward came to, for the toast.
  static thanks(r) {
    if (!r) return '';
    const gold = r.gold ? ` and ${r.gold} gold bar${r.gold > 1 ? 's' : ''} from the King` : '';
    return ` ${r.coins} coins, ${r.xp} XP${gold}.${r.pardoned ? ' All you did here is forgiven.' : ''}`;
  }

  // Its creature has gone: walked off with the player away (its health kept), or brought down.
  gone(e) {
    const g = this.game, d = this.current;
    if (!d) return;
    if (e.hp > 0) {
      d.hp = e.hp;
      return;
    }
    const r = this.reward(!!e.byPlayer);
    this.stopped++;
    if (e.byPlayer) g.toast(`You have saved ${d.placeName} from the ${d.name}! Its people thank you:${Disasters.thanks(r)}`);
    else g.toast(`The defenders of ${d.placeName} have brought down the ${d.name}${r ? `. For your part:${Disasters.thanks(r)}` : ''}`);
    this.finish();
  }

  finish() {
    const g = this.game;
    if (this.current?.kind) this.recordKind(this.current.kind);
    g.emit('disaster', { state: 'end', disaster: this.current });
    this.current = null;
    this.hits.clear();
  }

  // Dawn. A breakout goes on through the night the player slept or fainted through, unseen, as far as
  // those hours take it; the warning of one to come is given again; and what fell three or more days ago
  // is rebuilt, unless the player has built something of their own there since.
  newDay(reason = 'natural') {
    const g = this.game, w = g.world, d = this.current;
    if (d && reason !== 'natural') {
      const slept = Math.max(0, g.day + g.time - (d.clock ?? g.day));
      this.catchUp(slept * DAY_SECONDS * (g.rules.dayLength ?? 1));
    }
    if (this.coming && !this.current && this.isUnlocked()) this.announce();
    this.ruins = this.ruins.filter((r) => {
      if (g.day - r.day < REBUILD_DAYS) return true;
      const key = r.x + ',' + r.z;
      if (w.over.get(key)?.t === 'empty') {
        w.over.delete(key);
        for (let l = 1; l <= TOP_LEVEL; l++) w.upper.delete(key + ',' + l);
        w.roofs.delete(key);
        w.changed(r.x, r.z);
      }
      return false;
    });
  }
}
