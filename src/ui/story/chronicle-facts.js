import { VEHICLES } from '../../game/simulation/vehicle-rules.js';
import { ITEMS } from '../../game/equipment/items.js';
import { RECIPES, ingredients } from '../../game/equipment/crafting.js';
import { OBJECTS } from '../../world/features/objects.js';
import { BIOMES, SEABED } from '../../world/terrain/biomes.js';
import { WILDLIFE } from '../../game/creatures/wildlife.js';
import { MATERIALS } from '../../world/terrain/blocks.js';
import { TIERS, TIER_NAMES, TWELVE, isGreat, levelOf } from '../../game/creatures/mythics.js';

// What the journal has to say that can be worked out from the game's own tables, so its pages never
// fall behind what is really in the game: every vehicle that can be built, how every craftable
// thing is made, and what is found in each kind of country.

// The vehicles that are built from a frame and parts, in the order the game lists them.
export const BUILDABLE = Object.keys(VEHICLES).filter((kind) => VEHICLES[kind].parts && ITEMS[kind]);

const count = (id, n) => (n > 1 ? `${n} × ` : '') + ITEMS[id].name;

// One vehicle's page.
export function vehicleFacts(kind) {
  const v = VEHICLES[kind];
  return {
    name: ITEMS[kind].name,
    goes: v.fly ? 'Flies' : v.dive ? 'On and under the sea' : v.land ? 'On land' : 'On water',
    speed: v.speed,
    condition: v.maxHp ?? null,
    shields: Math.round((v.protect ?? 0) * 100), // the share of a blow it takes for its rider, out of a hundred
    size: v.halfLength ? `${Math.round(v.halfLength * 2)} × ${Math.round(v.halfWidth * 2)}` : null,
    frame: ITEMS[v.frame].name,
    parts: v.parts.map(([id, n]) => count(id, n)),
    range: v.fuelCapacity ? Math.round(v.fuelCapacity / v.fuelPerMetre) : null, // tiles on a full tank; null needs no fuel
    climbs: !!v.climb,
    inside: !!v.enclosed,
  };
}

// Every part or frame of a vehicle, for sorting things into their own group.
export const VEHICLE_PIECES = new Set(BUILDABLE.flatMap((kind) => [VEHICLES[kind].frame, ...VEHICLES[kind].parts.map(([id]) => id)]));

// How a thing is made, or null if nothing makes it: { at, makes, needs: ['2 wood', ...] }.
export function madeFrom(id) {
  const r = RECIPES.find((recipe) => recipe.out === id);
  if (!r) return null;
  return {
    at: r.station ?? null, // null: by hand, anywhere
    makes: r.n,
    needs: Object.entries(ingredients(r)).map(([item, n]) => `${n} ${ITEMS[item].name.toLowerCase()}`),
  };
}

// What a kind of country holds: the things that grow and lie there, and the animals that live there.
export function placeFacts(biome) {
  const table = biome === 'ocean' ? [...SEABED.shallow, ...SEABED.mid, ...SEABED.deep] : BIOMES[biome].spawn;
  const found = [...new Set(table.map(([id]) => OBJECTS[id].name.replace(/ \(.*\)$/, '')))];
  const animals = Object.keys(WILDLIFE).filter((kind) => WILDLIFE[kind].biomes.includes(biome));
  return { found, animals };
}

// Every mount: what it is like to ride, and how it is come by.
export function mountFacts() {
  return Object.keys(VEHICLES).filter((kind) => VEHICLES[kind].mount).map((kind) => {
    const v = VEHICLES[kind], wilds = Object.keys(WILDLIFE).filter((id) => WILDLIFE[id].mount === kind), wild = wilds[0] ?? null;
    return {
      kind, wild, name: v.name, speed: v.speed, condition: v.maxHp, shields: Math.round((v.protect ?? 0) * 100), climbs: !!v.climb,
      goes: v.fly ? 'Flies' : 'On land',
      how: `Feed ${wilds.map((id) => 'a ' + WILDLIFE[id].name.toLowerCase()).join(' or ')} ${ITEMS[WILDLIFE[wild].feed].name.toLowerCase()} to tame it, then use a saddle on it`
        + (['horse', 'war_horse'].includes(kind) ? '. Horse armor makes it take more of every blow' : ''),
    };
  });
}

// What lies in the rock, shallowest first: every ore and the depth it is first met at.
// region: 'frost' or 'heat' for the glass found only under the frozen or the volcanic country.
export function underground() {
  return Object.values(MATERIALS).filter((m) => m.minDepth !== undefined && m.item).map((m) => ({
    name: m.name, item: m.item, depth: m.minDepth, hits: m.hits, color: m.color,
    region: m.item === 'rimeglass' ? 'frost' : m.item === 'emberglass' ? 'heat' : null,
  })).sort((a, b) => a.depth - b.depth || a.name.localeCompare(b.name));
}

// What lies under a kind of country: the ores of the rock everywhere, plus the region's own glass.
// rich: mountains, peaks, canyons and volcanoes carry nearly twice the ore.
export function rockUnder(biome) {
  const frost = biome === 'winter' || biome === 'snow', heat = biome === 'ash' || biome === 'volcano';
  return {
    ores: underground().filter((o) => !o.region || (o.region === 'frost' && frost) || (o.region === 'heat' && heat)),
    rich: ['mountain', 'snow', 'canyon', 'volcano'].includes(biome),
  };
}

// The creature logbook's sections after the animals: one to each tier, Common to Absolute. Within
// a tier creatures go by level, and those of a level keep the order of the game's table.
// kinds: ENEMY_KINDS (passed in, so this file need not import the game).
export function creatureSections(kinds) {
  return TIERS.map((tier) => {
    const list = Object.keys(kinds).filter((k) => kinds[k].tier === tier);
    list.sort((a, b) => levelOf(a, tier) - levelOf(b, tier)); // a stable sort: a level's own order holds
    return { tier, title: `${TIER_NAMES[tier]} · ${list.length}`, kinds: list };
  }).filter((s) => s.kinds.length);
}

// The line under a creature's name: where it is to be met. A great creature keeps a territory, and
// one of the Twelve guards its seal. kind: which creature, for the Twelve.
export function creatureWhere(spec, lore, known, kind = null) {
  const great = isGreat(spec.tier), land = spec.biome ? `the ${BIOMES[spec.biome].name}` : null;
  if (spec.twelve && TWELVE[kind]) return known ? `Guards the ${TWELVE[kind].seal} in ${land}` : `Something great guards a seal in ${land}.`;
  // the true Titan keeps no territory: it sits where the story puts it
  if (spec.story) return known ? lore.where : 'Something sleeps on a throne under the burning mountain.';
  if (!known) return great ? `Something great keeps a territory in ${land ?? 'some country'}.` : spec.wanderer ? 'It keeps to no country. Not yet met.' : 'Not yet met.';
  if (great) return `Keeps a territory in ${land ?? 'any country'}`;
  return lore.where ?? `${BIOMES[spec.biome].name}, ${lore.when ?? 'day and night'}`;
}
