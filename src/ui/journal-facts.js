import { VEHICLES } from '../game/vehicle-rules.js';
import { ITEMS } from '../game/items.js';
import { RECIPES, ingredients } from '../game/crafting.js';
import { OBJECTS } from '../world/objects.js';
import { BIOMES, SEABED } from '../world/biomes.js';
import { WILDLIFE } from '../game/wildlife.js';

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
    const v = VEHICLES[kind], wild = Object.keys(WILDLIFE).find((id) => WILDLIFE[id].mount === kind) ?? null;
    return {
      kind, wild, name: v.name, speed: v.speed, condition: v.maxHp, shields: Math.round((v.protect ?? 0) * 100), climbs: !!v.climb,
      goes: v.fly ? 'Flies' : 'On land',
      how: wild ? `Feed a ${WILDLIFE[wild].name.toLowerCase()} ${ITEMS[WILDLIFE[wild].feed].name.toLowerCase()} to tame it, then use a saddle on it`
        : 'Hold horse armor beside a saddled horse and press F',
    };
  });
}
