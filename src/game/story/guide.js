// Where a job sends the player, and the one job the player has asked to be guided on.
// A job with a place of its own (a lair, a trail, a parcel's village, the one to hand it back to) is
// sent there. One that asks for something to be brought is sent to the nearest country where that thing
// is found, or to the nearest village that sells it, worked out from the game's own tables of what grows,
// lives and lies where, so the answer never falls behind what is really in the game. One that asks for
// creatures to be seen off is sent to where creatures of that tier are found.
import { ITEMS } from '../equipment/items.js';
import { OBJECTS } from '../../world/features/objects.js';
import { BIOMES, SEABED } from '../../world/terrain/biomes.js';
import { WILDLIFE } from '../creatures/wildlife.js';
import { LOOT } from '../equipment/enhance.js';
import { MATERIALS } from '../../world/terrain/blocks.js';
import { RECIPES, ingredients } from '../equipment/crafting.js';
import { ROLES, villagersOf } from '../settlements/villagers.js';
import { CROPS } from '../../world/features/crops.js';
import { LORE, TIERS, COMMON_TIERS, DENIZENS, DENIZENS_OF, ROAM_BELOW, levelOf, atOrAbove, floorName, tierName } from '../creatures/mythics.js';

export const GUIDE_COLOR = '#7fd8ff';
export const BREAKOUT_GUIDE_ID = 'disaster:breakout';
export const WORLD_STORY_GUIDE_ID = 'worldstory:tracked';
const ARRIVE = 8; // tiles: a spot is reached this close
const REACH = 1600; // tiles: how far out the search for the right country goes
const STEP = 16; // tiles between the points it looks at
const SHOPS = 1500; // tiles: how far it looks for a village that sells the thing
const LAIRS = 3000; // tiles: and for a great creature's territory
// Where the creatures that carry things are found. The rest come out after dark, anywhere in the wild.
const HAUNTS = { golem: ['mountain', 'snow'], frostprowler: ['winter'], kilncrab: ['ash', 'volcano'], snapper: 'sea' };
const HAUNT_WORDS = { golem: 'in the mountains', frostprowler: 'in the Frozen Wastes', kilncrab: 'in the Ashlands and the Volcano', snapper: 'in the deep sea' };
const GOLEM_LANDS = ['mountain', 'snow', 'winter', 'ash', 'volcano']; // where golems and their kin come at any hour

const BEARINGS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
// which way (x, z) lies from (fx, fz), as on the compass: north is -z
export const bearing = (fx, fz, x, z) => BEARINGS[Math.round(Math.atan2(x - fx, -(z - fz)) / (Math.PI / 4) + 8) % 8];
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const and = (words, most = 3) => {
  const list = words.length > most ? [...words.slice(0, most), 'more'] : words;
  return list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`;
};
const plural = (name) => {
  const s = name.toLowerCase();
  if (/(ss|deer|grouse|fish)$/.test(s)) return s;
  if (/(sh|ch|x|s)$/.test(s)) return s + 'es';
  if (/[^aeiou]y$/.test(s)) return s.slice(0, -1) + 'ies';
  return s + 's';
};
const biomeNames = (biomes) => and([...biomes].map((b) => BIOMES[b].name));

// The ways a thing is come by, from the game's own tables. Worked out once for each thing.
const WAYS = new Map();
export function waysOf(item) {
  if (WAYS.has(item)) return WAYS.get(item);
  const gives = (drops) => !!drops?.some(([id]) => id === item);
  const spawns = (table, id) => table.some(([o]) => o === id);
  // what lies on the land: the things it comes from first, when there are any (stone from loose
  // stones and boulders, not from the stone every ore rock also gives)
  const all = Object.keys(OBJECTS).filter((id) => gives(OBJECTS[id].drops));
  const first = all.filter((id) => OBJECTS[id].drops[0][0] === item);
  const objects = (first.length ? first : all).filter((id) => Object.values(BIOMES).some((b) => spawns(b.spawn, id)) || Object.values(SEABED).some((t) => spawns(t, id)));
  const ways = {
    objects: objects.filter((id) => Object.values(BIOMES).some((b) => spawns(b.spawn, id))),
    biomes: Object.keys(BIOMES).filter((b) => objects.some((id) => spawns(BIOMES[b].spawn, id))),
    seabed: objects.some((id) => Object.values(SEABED).some((t) => spawns(t, id))),
    // animals, but not the rare ones that are hardly ever met
    animals: Object.keys(WILDLIFE).filter((k) => (WILDLIFE[k].rare ?? 1) >= 0.5 && (WILDLIFE[k].produce === item || gives(WILDLIFE[k].drops))),
    creatures: Object.keys(COMMON_TIERS).filter((k) => gives(LOOT[k])),
    ore: Object.values(MATERIALS).find((m) => m.item === item && m.minDepth !== undefined) ?? null,
    recipe: RECIPES.find((r) => r.out === item) ?? null,
    seed: CROPS[item]?.seed ?? null,
    sellers: Object.keys(ROLES).filter((r) => r !== 'harbourmaster' && ROLES[r].sells.some(([id]) => id === item)), // (a harbourmaster is at a port, not a village)
  };
  WAYS.set(item, ways);
  return ways;
}

// How to come by a thing, in a few words: 'Copper rocks in Sandy Flats, Mountains and Canyon Lands. Dig
// for it from 4 blocks down. Dropped by brutes after dark'.
export function howToGet(item) {
  const w = waysOf(item), out = [];
  if (w.objects.length) out.push(`${cap(and(w.objects.map((id) => plural(OBJECTS[id].name))))} in ${biomeNames(w.biomes)}${w.seabed ? ', and on the sea floor' : ''}`);
  else if (w.seabed) out.push('On the sea floor');
  if (w.animals.length) out.push(`From ${and(w.animals.map((k) => plural(WILDLIFE[k].name)))} (${biomeNames(new Set(w.animals.flatMap((k) => WILDLIFE[k].biomes)))})`);
  if (w.seed) {
    const s = waysOf(w.seed), from = [...s.sellers.map((r) => `${plural(ROLES[r].title)} sell them`), ...s.objects.map((id) => `${OBJECTS[id].name.toLowerCase()} drops them`)];
    out.push(`Grow it from ${ITEMS[w.seed].name.toLowerCase()}${from.length ? ` (${and(from)})` : ''}`);
  }
  if (w.recipe) {
    const needs = Object.keys(ingredients(w.recipe)).map((id) => ITEMS[id].name.toLowerCase());
    out.push(`Make it ${w.recipe.station ? `at a ${OBJECTS[w.recipe.station]?.name.toLowerCase() ?? w.recipe.station}` : 'by hand'} from ${and(needs)}`);
  }
  if (w.sellers.length) out.push(`Buy it from ${and(w.sellers.map((r) => `a ${ROLES[r].title.toLowerCase()}`))} in a village`);
  if (w.creatures.length) {
    const night = w.creatures.filter((k) => !HAUNTS[k]), haunts = w.creatures.filter((k) => HAUNTS[k]);
    if (night.length) out.push(`Dropped by ${and(night.map((k) => plural(LORE[k].name)))} after dark`);
    for (const k of haunts) out.push(`Dropped by ${plural(LORE[k].name)} ${HAUNT_WORDS[k]}`);
  }
  if (w.ore) out.push(`Dig for it from ${w.ore.minDepth} blocks down${w.ore.item === 'rimeglass' ? ' under the Frozen Wastes' : w.ore.item === 'emberglass' ? ' under the Ashlands and the Volcano' : ''}`);
  return out.length ? out.join('. ') : `Look for it out in the world`;
}

// ---- searching the world ----

// The nearest tile that passes `test` (given the land as nature made it), looked for ring by ring out
// from `from`; nudged a few steps on into it, so that the spot stands inside the country rather than on
// its edge. Null when there is none within `reach`.
export function nearestWhere(game, from, test, reach = REACH) {
  const gen = game.gen, fx = Math.floor(from.x), fz = Math.floor(from.z);
  if (test(gen.natural(fx, fz))) return { x: from.x, z: from.z, d: 0, t: gen.natural(fx, fz) };
  for (let r = STEP; r <= Math.min(reach, REACH); r += STEP) {
    const n = Math.max(8, Math.round((Math.PI * 2 * r) / STEP));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a);
      let x = Math.floor(from.x + cx * r), z = Math.floor(from.z + cz * r), t = gen.natural(x, z);
      if (!test(t)) continue;
      for (let k = 0; k < 2; k++) {
        const nx = Math.floor(x + cx * 6), nz = Math.floor(z + cz * 6), nt = gen.natural(nx, nz);
        if (!test(nt)) break;
        [x, z, t] = [nx, nz, nt];
      }
      return { x: x + 0.5, z: z + 0.5, d: Math.hypot(x - from.x, z - from.z), t };
    }
  }
  return null;
}

// The nearest dry land of any of these kinds, as a spot ({ x, z, d, name, area }), or null. The frozen
// and the volcanic country lie each around one middle, often further off than a search goes: those are
// sent to their middle, as the world map names it.
function landSpot(game, from, biomes, reach = REACH) {
  const set = new Set(biomes), gen = game.gen, out = [];
  const regions = [[['winter'], gen.frostCentre, BIOMES.winter.name], [['ash', 'volcano'], gen.heatCentre, BIOMES.volcano.name]];
  for (const [kinds, c, name] of regions) {
    if (c && kinds.some((b) => set.has(b))) out.push({ x: c.x + 0.5, z: c.z + 0.5, d: Math.hypot(c.x - from.x, c.z - from.z), name, area: set });
  }
  const rest = [...set].filter((b) => !regions.some(([kinds]) => kinds.includes(b)));
  const near = Math.min(reach, ...out.map((s) => s.d));
  const hit = rest.length ? nearestWhere(game, from, (t) => !t.water && set.has(t.biome), near) : null;
  if (hit) out.push({ x: hit.x, z: hit.z, d: hit.d, name: BIOMES[hit.t.biome].name, area: set });
  return out.sort((a, b) => a.d - b.d)[0] ?? null;
}

function seaSpot(game, from, reach = REACH) {
  const hit = nearestWhere(game, from, (t) => t.water && t.salt, reach);
  return hit && { x: hit.x, z: hit.z, d: hit.d, name: 'The sea', area: 'sea' };
}

// The nearest settlement where someone of one of these trades lives, or null.
function shopSpot(game, from, roles, reach = SHOPS) {
  if (!roles.length) return null;
  const sts = game.gen.settlementsNear(from.x, from.z, Math.min(reach, SHOPS)).sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z));
  for (const st of sts) {
    const who = villagersOf(st, game.seed, game.player.spawn).find((v) => roles.includes(v.role));
    if (who) return { x: st.x, z: st.z, d: Math.hypot(st.x - from.x, st.z - from.z), name: st.name, settle: st.key, arrive: `${who.name} the ${ROLES[who.role].title.toLowerCase()} lives here` };
  }
  return null;
}

// The best place to come by a thing near `from`, by any of its ways, or null. The sea counts as half
// as far again, since what lies on its floor is dived for. Each search goes no further than the best
// place found before it. deep: how many steps back along a recipe or a seed this already is (one is taken).
const SEA_COST = 1.5;
function placeFor(game, item, from, deep = 0, best = null) {
  const w = waysOf(item), cost = (s) => s.d * (s.area === 'sea' ? SEA_COST : 1);
  const take = (s) => { if (s && (!best || cost(s) < cost(best))) best = s; };
  const reach = () => (best ? cost(best) : REACH);
  const land = [...w.biomes, ...w.animals.flatMap((k) => WILDLIFE[k].biomes), ...w.creatures.flatMap((k) => (Array.isArray(HAUNTS[k]) ? HAUNTS[k] : []))];
  if (land.length) take(landSpot(game, from, land, reach()));
  if (w.seabed || w.creatures.some((k) => HAUNTS[k] === 'sea')) take(seaSpot(game, from, reach() / SEA_COST));
  take(shopSpot(game, from, w.sellers, reach()));
  if (!deep) {
    if (w.seed) take(placeFor(game, w.seed, from, deep + 1, best));
    if (w.recipe) for (const id of Object.keys(ingredients(w.recipe))) if (id !== 'coal') take(placeFor(game, id, from, deep + 1, best));
  }
  return best;
}

// ---- where a job sends the player ----

// A spot made ready to show: how far off it is and which way, from `from`.
function spot(from, s) {
  const d = Math.round(Math.hypot(s.x - from.x, s.z - from.z));
  return { ...s, color: GUIDE_COLOR, distance: d, way: d < 1 ? '' : bearing(from.x, from.z, s.x, s.z) };
}

function nearestSettlement(game, from, kind = null) {
  return game.gen.settlementsNear(from.x, from.z, LAIRS).filter((st) => !kind || st.kind === kind)
    .sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z))[0] ?? null;
}

// Where a finished job is handed in.
function handIn(game, q, from) {
  if (q.guild) {
    const st = nearestSettlement(game, from, q.trial ? 'castle' : null);
    if (!st) return { name: 'Hand it in', note: q.trial ? 'Hand the trial in at a castle\'s guild hall' : 'Hand it in at any guild board' };
    return spot(from, { x: st.x, z: st.z, name: st.name, settle: st.key, note: q.trial ? `Done. Hand the trial in to the guild master in ${st.name}'s guild hall` : `Done. Hand it in at the guild board in ${st.name}, or any other` });
  }
  const place = game.guildPlace(q.elder ?? q.id);
  const who = q.elder ? `${q.giver} the Elder` : q.giver;
  if (!place) return { name: q.village, note: `Done. Go back to ${who} in ${q.village}` };
  return spot(from, { x: place.x, z: place.z, name: place.name, settle: place.key, note: `Done. Go back to ${who} in ${place.name}` });
}

function fetchGuide(game, q, from) {
  const name = ITEMS[q.item].name, have = game.inv.count(q.item);
  const note = `${name}${have ? ` (you have ${have} of ${q.n})` : ''}: ${howToGet(q.item)}`;
  const best = placeFor(game, q.item, from);
  if (!best) return { name, note };
  return spot(from, { ...best, note, arrive: best.arrive ?? `look for ${name.toLowerCase()} here` });
}

function slayGuide(game, q, from) {
  const least = q.least ?? 'common', at = TIERS.indexOf(least), tier = floorName(least, q.grade ?? 0);
  if (at >= TIERS.indexOf('legendary')) {
    const ter = game.territories;
    const match = (pool) => pool
      .filter((x) => !x.sea && ter.alive(x) && atOrAbove(x.kind, x.tier, least, q.grade ?? 0))
      .sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z))[0];
    let t = match(ter.near(from.x, from.z, LAIRS));
    // Abomination & Absolute territories reside strictly in the high-level volcanic/ashlands region;
    // when searching for Mythical+ territories from a starter country, fall back to the apex region.
    if (!t && at >= TIERS.indexOf('mythical') && game.gen.heatCentre) {
      const hc = game.gen.heatCentre;
      t = match(ter.near(hc.x, hc.z, 2600));
    }
    const note = `Creatures of ${tier} and above keep territories of their own, and the Twelve guard their seals`;
    if (!t) return { name: `${tier} creatures`, note };
    return spot(from, { x: t.x, z: t.z, name: `Territory of the ${LORE[t.kind].name}`, note: `${note}. The nearest is the ${LORE[t.kind].name} (${tierName(t.kind, t.tier)})` });
  }
  if (least === 'unique') {
    // the countries whose Unique creatures will show themselves to someone of the player's level, or any
    const level = game.progress.level;
    const lands = (reach) => Object.keys(DENIZENS_OF).filter((b) => BIOMES[b] && b !== 'ocean' && DENIZENS_OF[b].some((k) => DENIZENS[k].tier === 'unique' && (!reach || levelOf(k, 'unique') <= level + ROAM_BELOW)));
    const s = landSpot(game, from, lands(true).length ? lands(true) : lands(false));
    const note = 'Unique creatures roam their own country by day and by night, one at a time: walk through it until one shows itself';
    return s ? spot(from, { ...s, note, arrive: 'Unique creatures roam this country' }) : { name: 'Unique creatures', note };
  }
  const golems = landSpot(game, from, GOLEM_LANDS);
  if (least === 'rare') {
    const note = 'Golems guard the mountains, frost prowlers the Frozen Wastes and kiln crabs the Ashlands and the Volcano, at any hour. Brutes come out after dark anywhere';
    return golems ? spot(from, { ...golems, note, arrive: 'Rare creatures come here at any hour' }) : { name: 'Rare creatures', note };
  }
  if (game.isNight) return { name: 'Anywhere in the wild', note: 'Creatures are out now, anywhere in the wild away from villages and campfires. Caves breed them at any hour' };
  const note = 'Creatures come out after dark, anywhere in the wild. By day, golems guard the mountains and caves breed creatures at any hour';
  return golems ? spot(from, { ...golems, note, arrive: 'Golems come here by day and by night' }) : { name: 'After dark', note };
}

// Where a job (taken or only offered) sends the player now: { name, note } and, when it has a place,
// { x, z, distance, way, color } with `area` (a set of biomes, or 'sea') when it is a whole country, and
// `settle` (a settlement's key) when it is a village or castle.
/**
 * Resolves the destination descriptor (`{ name, note, x?, z?, distance?, way?, color?, area?, settle?, arrive? }`)
 * for any villager/guild job or the virtual Creature Breakout quest.
 *
 * How: Dispatches on `q.id === BREAKOUT_GUIDE_ID` to `game.disasters.guideSpot()`, or on `q.type`
 * (`cargo`, `deliver`, `track`, `hunt`, `fetch`, `slay`) using world/biome lookup tables.
 * Why: Centralizes map-focus and guide-card resolution so both jobs and monthly breakouts share
 * one BigMap + Compass + Waypoints pipeline.
 * Benefits:
 * - Single entry point keeps HUD click handling and BigMap rendering uniform.
 * - Breakout guides stay live and accurate without duplicating waypoint logic.
 *
 * @param {import('../simulation/game.js').Game} game - Active game instance.
 * @param {object} q - Quest or virtual breakout descriptor (`{ id: BREAKOUT_GUIDE_ID }`).
 * @returns {object} Destination descriptor for `BigMap.show()` and `Guide`.
 */
export function whereTo(game, q) {
  if (q?.id === BREAKOUT_GUIDE_ID) {
    return game.disasters?.guideSpot() ?? { name: 'Creature Breakout', note: 'No active creature breakout right now.' };
  }
  if (q?.id === WORLD_STORY_GUIDE_ID) {
    return game.worldStory?.guideSpot() ?? { name: 'World Story', note: 'No active World Story quest.' };
  }
  const p = game.player, from = { x: p.x, z: p.z };
  if (game.quests.active.has(q.id) && game.quests.ready(q)) return handIn(game, q, from);
  if (q.type === 'cargo') return spot(from, { x: q.x, z: q.z, name: q.toName, note: `Sail the ${q.n} crates to ${q.toName}`, arrive: 'speak to the harbourmaster with your boat alongside' });
  if (q.type === 'deliver') return spot(from, { x: q.x, z: q.z, name: q.toName, settle: q.to, note: `Give the ${q.guild ? 'letter' : 'parcel'} to anyone in ${q.toName}`, arrive: `give the ${q.guild ? 'letter' : 'parcel'} to anyone here` });
  if (q.type === 'track') return spot(from, { x: q.x, z: q.z, name: 'Trail', note: 'Walk up to the mark to find the trail' });
  if (q.type === 'hunt') {
    return spot(from, { x: q.x, z: q.z, name: `${q.territory ? 'Territory' : 'Lair'} of the ${q.name}`,
      note: q.territory ? `The ${q.name} keeps its territory here` : `The ${q.name} lairs here, and shows itself when you come near` });
  }
  if (q.type === 'warden') return spot(from, { x: q.x, z: q.z, name: 'The caldera stair', note: 'Oswin Lastlight, the Last Warden, keeps the head of the stair' });
  if (q.type === 'fetch') return fetchGuide(game, q, from);
  if (q.type === 'slay') return slayGuide(game, q, from);
  return { name: q.text, note: q.text };
}

// A job's own place without searching the land, for sorting jobs by how far off they are: its lair,
// trail or village, or where a finished job is handed in. Null for a job whose place is only found by
// looking (something to gather, creatures to see off).
export function placeOf(game, q) {
  const s = (game.quests.active.has(q.id) && game.quests.ready(q)) || q.x !== undefined ? whereTo(game, q) : null;
  return s?.x !== undefined ? s : null;
}

// What a job asks of the player at the moment: when it changes, the guide looks again.
const stage = (game, q) => {
  if (q.id === BREAKOUT_GUIDE_ID) {
    const d = game.disasters?.current, c = game.disasters?.coming;
    return d ? `dis:${d.territory}:${d.stage}:${Math.round(d.x)},${Math.round(d.z)}` : c ? `warn:${c.territory}:${c.day}` : 'none';
  }
  if (q.id === WORLD_STORY_GUIDE_ID) {
    const tq = game.worldStory?.trackedQuest?.();
    return tq ? `ws:${tq.id}:${game.worldStory.completed.has(tq.id) ? 1 : 0}` : 'ws:none';
  }
  return [q.id, q.type, q.chain?.at ?? '', game.quests.ready(q) ? 1 : 0, q.item ?? '', q.x ?? '', q.z ?? '',
    q.type === 'slay' && (q.least ?? 'common') === 'common' ? game.isNight : ''].join('|');
};

// The job the player has chosen to follow. Its spot has a beam in the world, a pip on the compass and
// a mark on the maps until it is reached; the guide follows the job from step to step, and lets go of
// it when the job is done or given up.
export class Guide {
  constructor(game) {
    this.game = game;
    this.id = null;
    this.key = '';
    this.spot = null;
    this.wait = 0;
  }

  /**
   * Returns the currently followed quest object, or a virtual breakout descriptor when following
   * an active or warned Creature Breakout.
   *
   * How: Checks `this.id === BREAKOUT_GUIDE_ID` against `game.disasters.coming || game.disasters.current`,
   * otherwise looks up `this.id` in `game.quests.active`.
   * Why: Allows `Guide.tick()` to automatically update or clear breakout tracking using the same
   * lifecycle as standard quests.
   * Benefits:
   * - Stops guiding automatically once the breakout ends or is prevented.
   * - Requires zero special-case cleanup in `Disasters`.
   *
   * @returns {object | null} Active quest or virtual breakout descriptor, or `null`.
   */
  get quest() {
    if (!this.id) return null;
    if (this.id === BREAKOUT_GUIDE_ID) {
      return this.game.disasters?.coming || this.game.disasters?.current ? { id: BREAKOUT_GUIDE_ID } : null;
    }
    if (this.id === WORLD_STORY_GUIDE_ID) {
      return this.game.worldStory?.trackedQuest?.() ? { id: WORLD_STORY_GUIDE_ID } : null;
    }
    return this.game.quests.active.get(this.id) ?? null;
  }

  // What the world shows: the spot, while it is still to be reached.
  get mark() { return this.spot && !this.spot.arrived && this.spot.x !== undefined ? this.spot : null; }

  follow(q) {
    this.id = q.id;
    return this.look(q);
  }

  stop() {
    if (!this.id) return;
    this.id = null;
    this.key = '';
    this.spot = null;
    this.game.emit('guide', null);
  }

  look(q) {
    this.key = stage(this.game, q);
    this.spot = { ...whereTo(this.game, q), followed: true };
    this.spot.arrived = this.reached(this.spot);
    this.game.emit('guide', this.spot);
    return this.spot;
  }

  reached(s) {
    const g = this.game, p = g.player;
    if (s.x === undefined) return true;
    if (s.area) {
      const t = g.gen.tile(Math.floor(p.x), Math.floor(p.z));
      return s.area === 'sea' ? !!(t.water && t.salt) : !t.water && s.area.has(t.biome);
    }
    if (s.settle && g.gen.settlementAt(Math.floor(p.x), Math.floor(p.z))?.key === s.settle) return true;
    return Math.hypot(s.x - p.x, s.z - p.z) <= ARRIVE;
  }

  // Once a second: let go of a job that is gone, look again when it moves on, and say so on arrival.
  tick(dt) {
    if (!this.id || (this.wait -= dt) > 0) return;
    this.wait = 1;
    const q = this.quest;
    if (!q) return this.stop();
    if (stage(this.game, q) !== this.key) return void this.look(q);
    const s = this.spot;
    if (s.arrived || !this.reached(s)) return;
    s.arrived = true;
    if (s.arrive) this.game.toast(`${s.name}: ${s.arrive}`);
  }
}
