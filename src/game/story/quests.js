import { hash2 } from '../../core/noise.js';
import { ITEMS } from '../equipment/items.js';
import { ROLES } from '../settlements/villagers.js';
import { LORE, WANDERER_OF, TIERS, TIER_NAMES, isGreat, withinReach, atOrAbove, tierName } from '../creatures/mythics.js';
import { ENEMY_KINDS, bodyOf } from '../simulation/game.js';
import { ENHANCEMENTS } from '../equipment/enhance.js';
import { makeChain } from '../progression/chains.js';
import { VEHICLES } from '../simulation/vehicle-rules.js';
import { xpToNext } from '../progression/progress.js';
import { kindLevel, regionCreatureLevel, scaleEnemyToLevel } from '../combat/fear.js';

// A village job's experience (fetch, deliver, cargo, slay) is set for a newcomer (25 is about a fifth of a level at level 10). Past
// level 10 it pays the same share of whatever level the character has reached, so a job is never worth
// less than one kill.
export const villageXp = (xp, level) => Math.round(xp * Math.max(1, xpToNext(Math.max(1, level)) / xpToNext(10)));

// Quests: every villager has one job they would like done. It is worked out from who they are and
// how many jobs they have already had done, so the same villager always asks the same things in the
// same order. There are three kinds:
//   fetch   - bring so many of something (handed over when the job is turned in)
//   slay    - see off so many creatures (counted from the moment the job is taken)
//   deliver - carry a sealed parcel to another settlement (done on speaking to anyone who lives there)
//   hunt    - track one great creature to its lair, out in the wild, and bring it down. The lair is
//             marked on the maps; the creature is there whenever the hunter comes near
//   chain   - a great hunt, for a creature of the Mythical tier or above. It is several of the
//             above one after another: follow its trail to a marked place, bring what its weakness
//             is made from, then face it at its lair. The greatest of all has a herald to be dealt
//             with first. A job in a chain looks like any other job while it is the one in hand
//             (its type, text and place are those of the step); `chain` keeps the rest.
// A villager whose job was done today has nothing more until tomorrow.
// jobs that can be carried at once, of every kind together: villagers', Elders' stories and guild
// quests (a promotion trial apart)
export const MAX_QUESTS = 20;

// What each trade asks to be brought: [item, how many, coins paid].
const WANTS = {
  farmer: [['wheat', 6, 8], ['carrot', 4, 8], ['corn', 4, 10], ['tomato', 4, 10], ['pumpkin', 2, 9], ['egg', 4, 7]],
  hunter: [['hide', 3, 9], ['raw_meat', 4, 7], ['feather', 5, 7], ['bone', 4, 8]],
  smith: [['coal', 8, 8], ['copper_ore', 6, 10], ['iron_ore', 4, 14], ['stone', 14, 6]],
  trader: [['pearl', 2, 16], ['crystal', 2, 14], ['flower', 8, 6], ['berries', 10, 6]],
  cook: [['egg', 4, 8], ['raw_fish', 3, 8], ['potato', 4, 8], ['tomato', 4, 10], ['raw_meat', 3, 7]],
  carpenter: [['wood', 16, 8], ['stick', 12, 5], ['stone', 12, 6], ['fiber', 10, 6]],
  mechanic: [['iron_bar', 3, 20], ['copper_bar', 4, 16], ['coal', 8, 8], ['crystal', 1, 8]],
  tailor: [['fiber', 12, 6], ['fleece', 4, 9], ['leather', 3, 12], ['feather', 4, 6]],
  guard: [['bone', 4, 8], ['gloom_shard', 2, 12], ['torch', 6, 6]],
};
// How often each trade wants creatures seen off instead. Those who fight ask it most.
const SLAY = { guard: 0.6, hunter: 0.35 };
// How often each trade knows of a great creature that needs hunting. Anyone might.
const HUNT = { guard: 0.35, hunter: 0.32 }, HUNT_ANY = 0.14;
/**
 * World-scale quest search radii (in tiles) for lairs, territories, parcel deliveries, and sea cargo runs.
 *
 * How: Extends `LAIR_NEAR`/`LAIR_FAR` (120–420), `TERRITORY_FAR` (2,200), `DELIVER_RANGE` (2,600),
 * and `CARGO_NEAR`/`CARGO_FAR` (250–4,500) so quests span neighboring continents and open oceans.
 * Why: Previously short 170–900 tile caps kept every quest near the starting village, leaving
 * mounts, boats, cutters, and galleons underutilized.
 * Benefits:
 * - Encourages players to build and sail boats/ships for long-haul port cargo runs and sea hunts.
 * - Makes mounts and air/land vehicles valuable for cross-region parcel deliveries and great hunts.
 */
const LAIR_NEAR = 120, LAIR_FAR = 420; // tiles from the village to the lair
const TERRITORY_FAR = 2200; // tiles: a great hunt may send you to a territory across the region or sea
const APEX_REGION_RADIUS = 1600; // tiles around heatCentre: covers the volcanic/ashlands region where Abomination/Absolute territories live
const TRAIL_FOUND = 10; // tiles: a trail is found on coming this close to its mark
const CHAIN_FROM = ['legendary', 3]; // a hunt is a great hunt (a chain of jobs) from Legendary III up
// the tiers a villager trusts a hunter with, one step for every two jobs done: not Mythical, whose
// creatures are the Twelve and keep no territories
const TRUST = ['common', 'rare', 'unique', 'legendary', 'abomination', 'absolute']; // the regional tiers keep no lairs either
const LAIR_WAKE = 28; // tiles: the creature is at its lair once the hunter is this close
// what a hunt pays, by the tier of the creature: [coins, experience]
export const BOUNTY = { common: [20, 30], uncommon: [30, 45], rare: [40, 60], unique: [80, 300], divine: [120, 600], secret: [200, 1200], legendary: [150, 2000], mythical: [300, 6000], abomination: [450, 15000], absolute: [600, 30000] };
const DELIVER = 0.22; // and how often anyone has a parcel for the next settlement
const DELIVER_RANGE = 2600; // tiles: across continents and outer settlements
const CARGO_NEAR = 120, CARGO_FAR = 900, CARGO_LONG_FAR = 1500; // tiles: regional sea runs first, widening for sparse oceans
const BIG_RUN = 8; // crates: a run this big needs a ship (a cutter or a galleon)
export const DOCK = 8; // tiles: a boat is alongside a harbourmaster within this
const GOODS = ['grain', 'salt fish', 'timber', 'glass', 'ore'];
const BEARINGS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];

const number = (text) => {
  let h = 7;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return h;
};
// which way (x, z) lies from (fx, fz), as on the compass: north is -z
export const bearing = (fx, fz, x, z) => BEARINGS[Math.round(Math.atan2(x - fx, -(z - fz)) / (Math.PI / 4) + 8) % 8];

export class Quests {
  constructor(game, saved) {
    this.game = game;
    this.active = new Map((saved?.active ?? []).map((q) => [q.id, q]));
    this.done = { ...saved?.done }; // villager id -> jobs done for them
    this.rested = { ...saved?.rested }; // villager id -> the day their last job was done
    this.chains = { ...saved?.chains }; // Elder id -> chains told to the end
  }

  get list() { return [...this.active.values()]; }

  // The job this villager has now: the one already taken, a fresh one, or null until tomorrow.
  offer(v) {
    if (v.role === 'elder' || v.role === 'guildmaster') return null; // they have work of their own: chains and the guild
    if (this.active.has(v.id)) return this.active.get(v.id);
    if (this.rested[v.id] === this.game.day) return null;
    return this.make(v);
  }

  make(v) {
    const g = this.game, round = this.done[v.id] ?? 0, key = number(v.id);
    const roll = (salt) => hash2(key, round * 13 + salt, g.seed + 400);
    const quest = { id: v.id, giver: v.name, role: v.role, village: v.village, round, xp: 25 };
    const bonus = v.role === 'tailor'
      ? (round % 3 === 2 ? ['rune_vellum', 1] : ['silk_thread', 2])
      : round % 3 === 2 && v.role !== 'harbourmaster' ? ROLES[v.role].sells[(round / 3 | 0) % ROLES[v.role].sells.length] : null;
    if (bonus) quest.bonus = [bonus[0], bonus[1]]; // tailors weave silk & vellum; every third job earns stock
    if (v.role === 'harbourmaster') return this.cargoRun(v, quest, roll) ?? { ...quest, type: 'fetch', item: 'raw_fish', n: 6, coins: 10, text: 'Bring me 6 raw fish' };
    if (roll(5) < (HUNT[v.role] ?? HUNT_ANY)) {
      const hunt = this.lair(v, round, roll);
      if (hunt) return { ...quest, ...hunt };
    }
    if (roll(1) < (SLAY[v.role] ?? 0)) {
      const n = 3 + (round % 3);
      return { ...quest, type: 'slay', n, count: 0, coins: 10 + n * 3, text: `See off ${n} of the creatures that come by night` };
    }
    if (roll(2) < DELIVER) {
      const home = v.id.slice(0, v.id.lastIndexOf(':'));
      const others = g.gen.settlementsNear(v.home.x, v.home.z, DELIVER_RANGE).filter((st) => st.key !== home)
        .sort((a, b) => Math.hypot(a.x - v.home.x, a.z - v.home.z) - Math.hypot(b.x - v.home.x, b.z - v.home.z));
      const to = others[(roll(3) * Math.min(6, others.length)) | 0];
      if (to) {
        const far = Math.round(Math.hypot(to.x - v.home.x, to.z - v.home.z));
        return {
          ...quest, type: 'deliver', n: 1, to: to.key, toName: to.name, x: to.x, z: to.z,
          xp: 35 + Math.round(far / 30), coins: Math.min(120, 12 + Math.round(far / 20)),
          text: `Carry this parcel to ${to.name}, ${far} tiles to the ${bearing(v.home.x, v.home.z, to.x, to.z)}, and give it to anyone there`,
        };
      }
    }
    const wants = WANTS[v.role] ?? WANTS.trader;
    const [item, n, coins] = wants[(roll(4) * wants.length) | 0];
    return { ...quest, type: 'fetch', item, n, coins, text: `Bring me ${n} ${ITEMS[item].name.toLowerCase()}` };
  }

  // A cargo run for a harbourmaster: crates to carry in a boat or ship to another port, 250 to 4,500 tiles away
  // (one of the eight nearest), paid by the distance and the crates. null when there is no other port.
  cargoRun(v, quest, roll) {
    const g = this.game, here = v.id.slice(0, v.id.lastIndexOf(':'));
    const pickNear = (reach) => g.gen.portsNear(v.home.x, v.home.z, reach)
      .filter((p) => p.key !== here && Math.hypot(p.x - v.home.x, p.z - v.home.z) >= CARGO_NEAR)
      .sort((a, b) => Math.hypot(a.x - v.home.x, a.z - v.home.z) - Math.hypot(b.x - v.home.x, b.z - v.home.z));
    let others = pickNear(CARGO_FAR);
    if (!others.length) others = pickNear(CARGO_LONG_FAR);
    const to = others[(roll(3) * Math.min(8, others.length)) | 0];
    if (!to) return null;
    // one time in three, with a ship of a hold of 8 or more alongside, a big run: 8 crates up to what its hold takes
    const biggest = Math.max(0, ...g.vehicles.filter((b) => b.hp > 0 && b.stage === undefined && !b.hold && Math.hypot(b.x - v.x, b.z - v.z) <= DOCK).map((b) => VEHICLES[b.kind].hold ?? 0));
    const big = biggest >= BIG_RUN && roll(12) < 1 / 3;
    const far = Math.round(Math.hypot(to.x - v.home.x, to.z - v.home.z)), goods = GOODS[(roll(11) * GOODS.length) | 0];
    const crates = big ? BIG_RUN + ((roll(13) * (biggest - BIG_RUN + 1)) | 0) : 2 + ((roll(10) * 5) | 0);
    return {
      ...quest, type: 'cargo', n: crates, goods, to: to.key, toName: to.name, x: to.x, z: to.z, far,
      xp: 40 + crates * 8, coins: Math.round(12 + far / 6 + crates * 5),
      text: `Carry ${crates} crates of ${goods} by ${big ? 'ship' : 'boat'} to ${to.name}, ${far} tiles to the ${bearing(v.home.x, v.home.z, to.x, to.z)}. Bring ${big ? 'a ship with room for them' : 'a boat'} alongside to load`,
    };
  }

  // A creature to hunt and where to find it. The first hunts a villager knows of are for the lesser
  // wanderers, at a lair somewhere on dry, open land a good walk from the village; the more jobs done
  // for them, the greater the creature they will trust you with. A great creature (Legendary and up)
  // is hunted in its own territory: one of the right tier near the village, or failing that a lesser
  // one; or, half the time, any creature from Legendary III to Abomination keeping a territory near by
  // (the Titan is only for a hunter they have come to trust).
  lair(v, round, roll) {
    const trust = TRUST[Math.min(TRUST.length - 1, (round >> 1) + (roll(9) < 0.3 ? 1 : 0))];
    const wanderer = roll(8) < 0.5;
    if (!wanderer || isGreat(trust)) {
      const great = wanderer ? this.territoryHunt(v, roll, trust) : this.territoryHunt(v, roll, 'legendary', { exact: true, grade: 3, above: 'abomination' });
      if (great) return great;
    }
    const kind = WANDERER_OF[isGreat(trust) || !wanderer ? 'unique' : trust];
    const hunt = this.lairFor(v.home, kind, roll);
    if (!hunt) return null;
    const [coins, xp] = BOUNTY[hunt.tier];
    return { ...hunt, coins, xp, text: `Hunt the ${hunt.name} (${TIER_NAMES[hunt.tier]}). It lairs ${hunt.far} tiles to the ${hunt.way}, and is marked on your map` };
  }

  // A lair for a wanderer of this kind, somewhere on dry, open land a good walk from `from` ({x, z}):
  // the hunt without its pay or words ({ type, kind, name, tier, n, count, x, z, far, way }), or null.
  lairFor(from, kind, roll) {
    const g = this.game;
    for (let k = 0; k < 8; k++) {
      const a = roll(6) * Math.PI * 2 + k * 0.8, far = LAIR_NEAR + roll(7) * (LAIR_FAR - LAIR_NEAR);
      const x = Math.floor(from.x + Math.cos(a) * far), z = Math.floor(from.z + Math.sin(a) * far), t = g.gen.tile(x, z);
      if (t.water || t.lava || t.ice || t.settled || t.slabs) continue;
      return { type: 'hunt', kind, name: LORE[kind].name, tier: ENEMY_KINDS[kind].tier, n: 1, count: 0, x: x + 0.5, z: z + 0.5, far: Math.round(far), way: bearing(from.x, from.z, x, z) };
    }
    return null;
  }

  // A hunt for the creature of a territory near the village, alive and on land. want and grade: the
  // floor asked for. above: anything from it up to that tier; otherwise that tier, at that grade or better.
  // exact: only those; otherwise, when none is near, any lesser great one. plain: the bare hunt,
  // never turned into a great hunt's chain of jobs (as the guild sets them). Null if none.
  territoryHunt(v, roll, want, { exact = false, plain = false, grade = 0, above = false } = {}) {
    const ter = this.game.territories;
    const near = ter.near(v.home.x, v.home.z, TERRITORY_FAR)
      .filter((t) => ter.alive(t) && Math.hypot(t.x - v.home.x, t.z - v.home.z) >= LAIR_NEAR);
    const matchWant = (pool) => pool.filter((t) => (above ? TIERS.indexOf(t.tier) <= TIERS.indexOf(above) : t.tier === want) && atOrAbove(t.kind, t.tier, want, grade));
    let same = matchWant(near);
    // Abomination & Absolute territories are capped to endgame Ashlands/Volcano regions; look inside the volcanic region for veteran hunters
    if (!same.length && (want === 'abomination' || want === 'absolute') && this.game.gen.heatCentre) {
      const hc = this.game.gen.heatCentre;
      const endgame = ter.near(hc.x, hc.z, APEX_REGION_RADIUS)
        .filter((t) => !t.sea && ter.alive(t) && Math.hypot(t.x - v.home.x, t.z - v.home.z) >= LAIR_NEAR);
      same = matchWant(endgame);
    }
    // and none far above the hunter, when there is one nearer their level (see withinReach)
    const list = withinReach(same.length || exact ? same : near.filter((t) => TIERS.indexOf(t.tier) <= TIERS.indexOf(want)), this.game.progress.level);
    if (!list.length) return null;
    const t = list[(roll(12) * list.length) | 0], far = Math.hypot(t.x - v.home.x, t.z - v.home.z);
    const [coins, xp] = BOUNTY[t.tier], name = LORE[t.kind].name;
    const hunt = {
      type: 'hunt', kind: t.kind, name, tier: t.tier, n: 1, count: 0, x: t.x, z: t.z, territory: t.key, coins, xp,
      text: `Hunt the ${name} (${tierName(t.kind, t.tier)}). It keeps a territory ${Math.round(far)} tiles to the ${bearing(v.home.x, v.home.z, t.x, t.z)}, marked on your map`,
    };
    return atOrAbove(t.kind, t.tier, ...CHAIN_FROM) && !plain ? this.chain(v, hunt, roll) : hunt;
  }

  // A great hunt: the steps that lead up to facing a creature of Legendary III or above.
  // hunt: the last step, as lair() made it. Returns the whole job, standing at its first step.
  chain(v, hunt, roll) {
    const g = this.game, spec = ENEMY_KINDS[hunt.kind], top = hunt.tier === 'absolute';
    // dry open ground near a point, for a trail to be found at
    const ground = (x, z) => {
      for (let ring = 0; ring <= 12; ring += 3) {
        for (let i = 0; i < 8; i++) {
          const tx = Math.floor(x + Math.cos(i * 0.785) * ring), tz = Math.floor(z + Math.sin(i * 0.785) * ring), t = g.gen.tile(tx, tz);
          if (!t.water && !t.lava && !t.settled) return [tx + 0.5, tz + 0.5];
        }
      }
      return [x, z];
    };
    const along = (k, side) => {
      const dx = hunt.x - v.home.x, dz = hunt.z - v.home.z, len = Math.hypot(dx, dz) || 1;
      for (const frac of [k, 0.85, 0.92, 0.97, 1]) {
        const px = v.home.x + dx * frac - (dz / len) * (frac === 1 ? 0 : side);
        const pz = v.home.z + dz * frac + (dx / len) * (frac === 1 ? 0 : side);
        const pt = ground(px, pz);
        const t = g.gen.tile(Math.floor(pt[0]), Math.floor(pt[1]));
        if (!t.water && !t.lava) return pt;
      }
      return [hunt.x, hunt.z];
    };
    const [sx, sz] = along(0.55, (roll(10) - 0.5) * 50);
    const [bait, n] = Object.entries(ENHANCEMENTS[spec.weak].cost)[0];
    const edge = ENHANCEMENTS[spec.weak].name.toLowerCase();
    const steps = [
      { type: 'track', n: 1, count: 0, x: sx, z: sz, text: `Find the trail of the ${hunt.name}: go to the place marked on your map` },
      { type: 'fetch', item: bait, n: n * 2, text: `It is weak to a ${edge}. Bring me ${n * 2} ${ITEMS[bait].name.toLowerCase()}, and keep as much again for your own blade` },
    ];
    if (top) {
      // nothing reaches the greatest of them without first dealing with what goes before it
      const herald = WANDERER_OF.legendary, heraldName = LORE[herald].name;
      const [hx, hz] = along(0.75, (roll(11) - 0.5) * 40);
      steps.push({ type: 'hunt', kind: herald, name: heraldName, n: 1, count: 0, x: hx, z: hz, text: `Its herald, the ${heraldName}, bars the way. Kill it at the place marked on your map` });
      const [ax, az] = along(0.9, 0);
      steps.push({ type: 'track', n: 1, count: 0, x: ax, z: az, text: `The way is open. Follow the ${hunt.name}'s trail to the last mark before its lair` });
    }
    steps.push({ type: 'hunt', kind: hunt.kind, name: hunt.name, n: 1, count: 0, x: hunt.x, z: hunt.z, territory: hunt.territory, text: `Now face the ${hunt.name} (${tierName(hunt.kind, hunt.tier)}) in its territory, marked on your map` });
    /**
     * Resolves the bonus item drop for a completed Great Hunt chain based on target tier.
     *
     * How: Absolute-tier hunts award `infinite_bag`, Mythical/Abomination hunts award
     * `mythic_relic` (the Mythical quest drop required to craft `infinite_bag`), and
     * Legendary hunts award `golem_core`.
     * Why: Ensures both villager Great Mythical Hunts and Guild Mythical quests drop
     * `mythic_relic` while preserving existing Legendary and Absolute rewards.
     * Benefits:
     * - Gives solo explorers and guild hunters alike a clear Mythical quest path to `mythic_relic`.
     */
    const reward = top
      ? ['infinite_bag', 1]
      : (hunt.tier === 'mythical' || hunt.tier === 'abomination')
        ? ['mythic_relic', 1]
        : ['golem_core', 1];
    return {
      ...steps[0], title: `The great hunt for the ${hunt.name}`, tier: hunt.tier, target: hunt.kind,
      coins: Math.round(hunt.coins * 1.5), xp: Math.round(hunt.xp * 1.5), bonus: reward, chain: { at: 0, steps },
    };
  }

  // A step of a chain is done: the job becomes its next step. A parcel to carry is handed over now.
  advance(q) {
    const next = q.chain.steps[++q.chain.at];
    for (const key of ['item', 'kind', 'name', 'x', 'z', 'count', 'territory', 'least', 'grade', 'to', 'toName', 'far', 'way']) delete q[key];
    Object.assign(q, next);
    if (q.type === 'deliver' && this.game.inv.add('parcel', 1) > 0) this.game.toast('No room for the parcel: make some, then speak to the one who gave you the job');
    this.game.toast(`${q.title}, step ${q.chain.at + 1} of ${q.chain.steps.length}: ${q.text}`);
    this.game.emit('inv');
    this.game.emit('quest', { quest: q, state: 'step' });
  }

  // A step of an Elder's chain is done: it pays its share and the chain goes on, or ends.
  stepDone(q) {
    const g = this.game;
    if (this.last(q)) return this.reward(q);
    g.gainXp(q.stepXp ?? 0);
    this.advance(q);
  }

  // The jobs carried for villagers and Elders, the guild quests, and all of them together (the trial
  // apart), which is what MAX_QUESTS limits.
  get jobCount() { return this.list.filter((q) => !q.guild).length; }
  get guildCount() { return this.list.filter((q) => q.guild && !q.trial).length; }
  get count() { return this.list.filter((q) => !q.trial).length; }

  // Is every place taken? Says so when it is.
  full() {
    if (this.count < MAX_QUESTS) return false;
    this.game.toast(`You are already on ${MAX_QUESTS} jobs. Finish one or give one up first`);
    return true;
  }

  // Where a job that is done goes to be handed in, in words.
  backTo(q) { return q.guild ? 'hand it in at any guild board' : `go back to ${q.giver} in ${q.village}`; }

  // Dry, open ground near a point, for a trail to be found at.
  groundNear(x, z) {
    const g = this.game;
    for (let ring = 0; ring <= 12; ring += 3) {
      for (let i = 0; i < 8; i++) {
        const tx = Math.floor(x + Math.cos(i * 0.785) * ring), tz = Math.floor(z + Math.sin(i * 0.785) * ring), t = g.gen.tile(tx, tz);
        if (!t.water && !t.lava && !t.settled) return [tx + 0.5, tz + 0.5];
      }
    }
    return [x, z];
  }

  // Once a second: a trail is found on reaching its mark, a hunted creature is at its lair whenever
  // the hunter comes near it, and the steps of an Elder's chain that are done move on by themselves.
  tick(dt) {
    if ((this.wait = (this.wait ?? 0) - dt) > 0) return;
    this.wait = 1;
    const g = this.game, p = g.player;
    for (const q of [...this.active.values()]) {
      if (q.type === 'track' && Math.hypot(q.x - p.x, q.z - p.z) <= TRAIL_FOUND) {
        if (q.elder) this.stepDone(q);
        else {
          g.gainXp(10);
          this.advance(q);
        }
        continue;
      }
      if (q.elder && (q.type === 'slay' || q.type === 'hunt') && q.count >= q.n) {
        this.stepDone(q);
        continue;
      }
      // (a creature that keeps a territory is woken by the territory itself, not called out here)
      if (q.type !== 'hunt' || q.territory || q.count >= q.n || Math.hypot(q.x - p.x, q.z - p.z) > LAIR_WAKE) continue;
      if (g.enemies.some((e) => e.quest === q.id)) continue;
      // the nearest spot to the lair with room for it to stand
      const r = bodyOf(q.kind);
      let spot = null;
      for (let ring = 0; ring <= 8 && !spot; ring++) {
        for (let i = 0; i < Math.max(1, ring * 6) && !spot; i++) {
          const a = (i / Math.max(1, ring * 6)) * Math.PI * 2, x = q.x + Math.cos(a) * ring, z = q.z + Math.sin(a) * ring;
          if (g.enemyCanStand(x, z, r) && Math.hypot(x - p.x, z - p.z) > 6) spot = [x, z];
        }
      }
      if (!spot) continue;
      const e = g.spawnEnemy(spot[0], spot[1], q.kind);
      if (!e) continue;
      if (!q.chain) {
        const level = kindLevel(q.kind);
        const local = regionCreatureLevel(q.kind, g.gen.regionAt(q.x, q.z), level);
        if (local !== level) scaleEnemyToLevel(e, local);
      }
      e.quest = q.id;
      g.toast(`The ${q.name} is close. This is its lair`);
    }
  }

  // A creature has fallen: was it one that somebody wanted hunted, or of a tier somebody wanted seen off?
  slain(e) {
    const tier = ENEMY_KINDS[e.kind]?.tier ?? 'common';
    for (const q of this.active.values()) {
      if (q.type === 'slay' && q.least && q.count < q.n && atOrAbove(e.kind, tier, q.least, q.grade ?? 0)) {
        q.count++;
        if (q.count >= q.n && !q.elder) this.game.toast(`${q.guild ? 'Guild quest' : 'Job'} done: ${this.backTo(q)}`);
        continue;
      }
      if (q.type !== 'hunt' || q.count >= q.n || (e.quest !== q.id && e.kind !== q.kind)) continue;
      q.count = q.n;
      this.game.toast(`The ${q.name} is dead${q.elder ? '' : `. ${this.backTo(q)[0].toUpperCase()}${this.backTo(q).slice(1)}`}`);
    }
  }

  accept(v) {
    const g = this.game, q = this.offer(v);
    if (!q || this.active.has(v.id)) return false;
    if (this.full()) return false;
    if (q.type === 'deliver' && g.inv.add('parcel', 1) > 0) {
      g.toast('No room to carry the parcel');
      return false;
    }
    if (q.type === 'cargo') {
      // the crates go into the hold of an empty boat alongside
      // the nearest ship alongside with room for it
      const boat = g.vehicles.filter((b) => VEHICLES[b.kind].hold >= q.n && !b.hold && b.hp > 0 && b.stage === undefined && Math.hypot(b.x - v.x, b.z - v.z) <= DOCK)
        .sort((a, b) => Math.hypot(a.x - v.x, a.z - v.z) - Math.hypot(b.x - v.x, b.z - v.z))[0];
      if (!boat) {
        g.toast(`Bring an empty ${q.n > VEHICLES.boat.hold ? 'ship' : 'boat'} alongside the harbourmaster, with room for ${q.n} crates, to load the cargo`);
        return false;
      }
      boat.hold = { n: q.n, goods: q.goods, job: q.id };
      g.toast(`${q.n} crates loaded into the ${g.vehicleName(boat).toLowerCase()}`);
    }
    this.active.set(v.id, q);
    g.toast(`Job taken for ${v.name}: ${q.text}`);
    g.emit('inv');
    g.emit('quest', { quest: q, state: 'taken' });
    return true;
  }

  // ---- an Elder's chains ----
  // The chain an Elder has: the one already taken, or the next they have to tell.
  chainOffer(v) { return this.active.get('chain:' + v.id) ?? makeChain(this.game, v, this.chains[v.id] ?? 0); }

  acceptChain(v) {
    const g = this.game, q = this.chainOffer(v);
    if (this.active.has(q.id)) return false;
    if (this.full()) return false;
    if (q.type === 'deliver' && g.inv.add('parcel', 1) > 0) {
      g.toast('No room to carry the parcel');
      return false;
    }
    this.active.set(q.id, q);
    g.toast(`${q.title} (rank ${q.rank}), step 1 of ${q.chain.steps.length}: ${q.text}`);
    g.emit('inv');
    g.emit('quest', { quest: q, state: 'taken' });
    return true;
  }

  // Hand the Elder what a step asked to be brought. Returns true when it was taken.
  turnInChain(v) {
    const q = this.active.get('chain:' + v.id);
    if (!q || q.type !== 'fetch' || !this.ready(q)) return false;
    this.game.inv.remove(q.item, q.n);
    this.stepDone(q);
    return true;
  }

  // Hand a guild quest in at a board or to a guild master. Returns true when it was taken.
  turnInGuild(id) {
    const q = this.active.get(id);
    if (!q?.guild || q.trial || !this.ready(q)) return false;
    if (q.type === 'fetch') this.game.inv.remove(q.item, q.n);
    this.reward(q);
    return true;
  }

  // How far along a job is, as [done, of].
  progress(q) {
    if (q.type === 'fetch') return [Math.min(q.n, this.game.inv.count(q.item)), q.n];
    if (q.type === 'slay' || q.type === 'hunt' || q.type === 'warden') return [Math.min(q.n, q.count), q.n];
    if (q.type === 'track') return [0, 1];
    return [0, 1];
  }

  // Can it be handed in to the one who asked? A parcel is finished where it is delivered instead.
  ready(q) {
    const [done, of] = this.progress(q);
    return q.type !== 'deliver' && q.type !== 'track' && done >= of;
  }

  // Is this the last thing the job asks, so that handing it in pays?
  last(q) { return !q.chain || q.chain.at >= q.chain.steps.length - 1; }

  turnIn(v) {
    const q = this.active.get(v.id);
    if (!q || !this.ready(q)) return false;
    if (q.type === 'fetch') this.game.inv.remove(q.item, q.n);
    if (this.last(q)) this.reward(q);
    else {
      this.game.emit('inv');
      this.advance(q); // a great hunt goes on to its next step
    }
    return true;
  }

  // The hold of a boat that has been wrecked goes down with it, and the job with the hold.
  cargoLost(boat) {
    if (!boat.hold) return;
    const q = this.active.get(boat.hold.job);
    boat.hold = undefined;
    if (!q) return;
    this.active.delete(q.id);
    this.game.toast(`The cargo for ${q.toName} is lost with the boat. The job is over`);
    this.game.emit('quest', { quest: q, state: 'dropped' });
  }

  // Speaking to someone: if they live where a parcel is bound for, it is handed over. A cargo run is
  // finished by a harbourmaster, with the boat that carries it alongside.
  deliver(v) {
    const g = this.game, home = v.id.slice(0, v.id.lastIndexOf(':'));
    for (const q of [...this.active.values()]) {
      if (q.type === 'cargo' && q.to === home) {
        const boat = g.vehicles.find((b) => b.hold?.job === q.id);
        if (!boat || Math.hypot(boat.x - v.x, boat.z - v.z) > DOCK) {
          g.toast(`${v.name} is expecting ${q.n} crates: bring the boat that carries them alongside`);
          return null;
        }
        boat.hold = undefined;
        this.reward(q);
        return q;
      }
      if (q.type !== 'deliver' || q.to !== home) continue;
      if (!g.inv.remove('parcel', 1)) {
        g.toast(`${v.name} was expecting a parcel, but you no longer have it`);
        return null;
      }
      if (q.elder) this.stepDone(q);
      else this.reward(q);
      return q;
    }
    return null;
  }

  abandon(id) {
    const q = this.active.get(id);
    if (!q) return false;
    this.active.delete(id);
    if (q.type === 'deliver') this.game.inv.remove('parcel', 1);
    if (q.type === 'cargo') for (const b of this.game.vehicles) if (b.hold?.job === q.id) b.hold = undefined; // the crates are put ashore
    this.game.toast(q.guild ? `Gave up the guild quest` : `Gave up the job for ${q.giver}`);
    this.game.emit('inv');
    this.game.emit('quest', { quest: q, state: 'dropped' });
    return true;
  }

  // Things that happen in the world count toward the jobs that ask for them (a slay of a tier is
  // counted in slain() instead).
  note(key, n = 1) {
    if (key !== 'kill') return;
    for (const q of this.active.values()) {
      if (q.type !== 'slay' || q.least || q.count >= q.n) continue;
      q.count = Math.min(q.n, q.count + n);
      if (q.count >= q.n) this.game.toast(`Job done: ${this.backTo(q)}`);
    }
  }

  reward(q) {
    const g = this.game;
    this.active.delete(q.id);
    if (q.guild) g.guild.finished(q);
    else {
      if (q.elder) this.chains[q.elder] = (this.chains[q.elder] ?? 0) + 1;
      else {
        this.done[q.id] = (this.done[q.id] ?? 0) + 1;
        this.rested[q.id] = g.day;
      }
      g.give('coin', q.coins);
      if (q.bonus) g.give(...q.bonus);
      else if (q.type === 'cargo') g.give('tide_pearl', q.n >= BIG_RUN ? 2 : 1);
      // an elder's chain is paid in shares of a level already, and a hunt by its quarry's tier
      g.gainXp(q.elder || q.type === 'hunt' ? q.xp : villageXp(q.xp, g.progress?.level ?? 1));
      g.toast(`${q.elder ? `${q.title} is done` : `Job done for ${q.giver}`}: ${q.coins} coins${q.bonus ? ' and ' + ITEMS[q.bonus[0]].name.toLowerCase() : ''}`);
    }
    g.emit('inv');
    g.emit('quest', { quest: q, state: 'done' });
    g.questlines?.jobDone();
  }

  get total() { return Object.values(this.done).reduce((sum, n) => sum + n, 0); }

  toJSON() { return { active: this.list, done: this.done, rested: this.rested, chains: this.chains }; }
}
