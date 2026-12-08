import { describe, it, expect } from 'vitest';
import { Game, ENEMY_KINDS, VEHICLES, bodyOf } from '../../src/game/simulation/game.js';
import { ITEMS } from '../../src/game/equipment/items.js';
import { OBJECTS } from '../../src/world/features/objects.js';
import { ROOF_COURSES, roofItem, roofTurn } from '../../src/world/settlements/castle-roofs.js';
import { RECIPES, layout, matchRecipe } from '../../src/game/equipment/crafting.js';
import { CROPS } from '../../src/world/features/crops.js';
import { WILDLIFE } from '../../src/game/creatures/wildlife.js';
import { KEEPERS, carvingId } from '../../src/game/settlements/keepers.js';
import { suitsSite, attackWarnings, inWarning, rewardFor } from '../../src/game/creatures/encounters.js';
import { Progress, STATS, MAX_LEVEL, xpToNext, VITALITY_HEALTH, LEVELLED_KILL_SHARE, KILLS_AT_100, KILLS_AT_TOP, killsPerLevel } from '../../src/game/progression/progress.js';
import { TREE_COST } from '../../src/game/progression/skilltree.js';
import { tickSurvival, tickStamina } from '../../src/game/simulation/survival.js';
import { STOREY, TOP_LEVEL } from '../../src/world/generation/worldstate.js';
import { ENHANCEMENTS, LOOT, fits } from '../../src/game/equipment/enhance.js';
import { MYTHICS_OF, LORE, mightAt } from '../../src/game/creatures/mythics.js';
import { BIOMES, SEABED } from '../../src/world/terrain/biomes.js';
import { ENEMY_RIGS } from '../../src/render/creature-rigs/creatures.js';
import { ROLES, villagersOf } from '../../src/game/settlements/villagers.js';
import { garrisonPosts } from '../../src/game/settlements/garrison.js';
import { meleeFoe } from '../../src/game/combat/melee.js';
import { Worldgen } from '../../src/world/generation/worldgen.js';
import { castleLookout } from '../../src/world/settlements/structures.js';
import { summarise, eventFor } from '../../src/game/simulation/summary.js';
import { cloud, syncWorld, fetchWorld } from '../../src/core/cloud.js';
import { buildModels, buildItemModels } from '../../src/render/engine/models.js';
import { CHEST_TIERS, chestTier, chestLoot } from '../../src/world/features/chests.js';

const newGame = () => new Game({ seed: 1 });
const recipeFor = (id) => RECIPES.find((r) => r.out === id);

// A flat, empty square of land (side `size`) near the start, or near `from`; returns its corner.
function clearing(g, size, from = null) {
  const x0 = from ? Math.round(from.x) : 0, z0 = from ? Math.round(from.z) : 0;
  for (let r = 2; r < 200; r++) {
    for (let z = z0 - r; z <= z0 + r; z++) {
      for (let x = x0 - r; x <= x0 + r; x++) {
        if (Math.max(Math.abs(x - x0), Math.abs(z - z0)) !== r) continue;
        const h = g.gen.tile(x, z).h;
        let ok = true;
        for (let dz = 0; dz < size && ok; dz++) {
          for (let dx = 0; dx < size && ok; dx++) {
            const t = g.gen.tile(x + dx, z + dz);
            ok = !t.water && !t.lava && t.h === h && !g.world.get(x + dx, z + dz);
          }
        }
        if (ok) return [x, z];
      }
    }
  }
  throw new Error('no clearing');
}
const standAt = (g, x, z) => Object.assign(g.player, { x: x + 0.5, z: z + 0.5, y: g.ground(x + 0.5, z + 0.5), vy: 0 });
const hold = (g, id, n = 1) => {
  g.inv.slots[0] = { id, n };
  g.selected = 0;
};

describe('models', () => {
  it('has a sculpture for everything that can appear', () => {
    const world = buildModels(), items = buildItemModels(world);
    for (const id of Object.keys(ITEMS)) expect(items.get(id), 'item ' + id).toBeTruthy();
    for (const id of Object.keys(OBJECTS)) {
      if (id === 'soil' || id === 'fence' || id === 'flower') continue; // drawn from parts or variants
      expect(world.get(id), 'object ' + id).toBeTruthy();
    }
    for (const id of [...Object.keys(WILDLIFE), ...Object.keys(ENEMY_KINDS), ...Object.keys(VEHICLES)]) expect(world.get(id), id).toBeTruthy();
    for (const [id, crop] of Object.entries(CROPS)) {
      for (let stage = 0; stage <= crop.days; stage++) expect(world.get((id === 'wheat' ? 'crop' : id) + stage), id + stage).toBeTruthy();
    }
    // trees come in more than one shape
    expect(world.get('tree_oak#1')).not.toBe(world.get('tree_oak'));
    expect(world.get('tree_pine#1')).toBeTruthy();
  });

  it('has distinct open and closed door models', () => {
    const world = buildModels();
    const closed = world.get('door_closed');
    const open = world.get('door_open');
    const different = !!closed && !!open && JSON.stringify(closed.pos) !== JSON.stringify(open.pos);
    expect({ closed: !!closed, open: !!open, different }).toEqual({ closed: true, open: true, different: true });
  });
});

describe('farm', () => {
  it('has a kitchen garden of seven crops, each with its seed and something to cook', () => {
    expect(Object.keys(CROPS)).toEqual(expect.arrayContaining(['wheat', 'turnip', 'pumpkin', 'carrot', 'potato', 'corn', 'tomato']));
    for (const [id, crop] of Object.entries(CROPS)) {
      expect(ITEMS[crop.seed].plant, id).toBe(id);
      expect(ITEMS[id], id).toBeTruthy();
      expect(OBJECTS.tallgrass.drops.some(([drop]) => drop === crop.seed), id).toBe(true); // found in the wild
      if (id !== 'wheat') expect(ITEMS[id].food, id).toBeGreaterThan(0);
    }
    for (const [dish, from] of [['roasted_corn', 'corn'], ['baked_potato', 'potato'], ['vegetable_stew', 'tomato']]) {
      expect(recipeFor(dish).shapeless).toContain(from);
      expect(recipeFor(dish).station).toBe('campfire');
      expect(ITEMS[dish].food).toBeGreaterThan(ITEMS[from].food);
    }
    // planted, watered and harvested like any other
    const g = newGame();
    const [x, z] = clearing(g, 3);
    standAt(g, x + 1, z + 1);
    g.world.set(x, z, { t: 'soil', placed: true, wet: true, crop: -1 });
    hold(g, 'corn_seeds', 2);
    g.secondary(x, z, true);
    expect(g.world.get(x, z).species).toBe('corn');
    g.world.set(x, z, { ...g.world.get(x, z), crop: CROPS.corn.days });
    hold(g, 'hoe');
    g.primary(x, z, true);
    expect(g.inv.count('corn')).toBeGreaterThanOrEqual(1);
    expect(g.inv.count('corn_seeds')).toBeGreaterThanOrEqual(1);
  });

  it('grows each crop at its own pace, and a cistern waters its neighbours', () => {
    const g = newGame();
    const [x, z] = clearing(g, 3, g.gen.camp); // farmland: the meadow by the camp (the origin may be sand)
    standAt(g, x + 1, z);
    for (const [i, [seed, crop]] of [['turnip_seeds', 'turnip'], ['pumpkin_seeds', 'pumpkin']].entries()) {
      hold(g, 'hoe');
      g.primary(x + i * 2, z + 1);
      hold(g, seed);
      g.secondary(x + i * 2, z + 1, true);
      expect(g.world.get(x + i * 2, z + 1).species).toBe(crop);
    }
    // nothing grows dry
    g.startDay();
    expect(g.world.get(x, z + 1).crop).toBe(0);
    // the cistern between them waters both every morning
    hold(g, 'irrigator');
    g.secondary(x + 1, z + 1, true);
    expect(g.world.get(x + 1, z + 1).t).toBe('irrigator');
    g.startDay();
    g.startDay();
    expect(g.world.get(x, z + 1).crop).toBe(CROPS.turnip.days);
    expect(g.world.get(x + 2, z + 1).crop).toBe(2);
    hold(g, 'hoe');
    g.primary(x, z + 1);
    expect(g.inv.count('turnip')).toBeGreaterThanOrEqual(1);
    expect(g.inv.count('turnip_seeds')).toBeGreaterThanOrEqual(1);
    for (let d = 0; d < 3; d++) g.startDay();
    expect(g.world.get(x + 2, z + 1).crop).toBe(CROPS.pumpkin.days);
  });

  it('tames, pens, breeds and gathers from animals, and hunts wild ones', () => {
    const g = newGame();
    g.spawnTimer = Infinity;
    const [x, z] = clearing(g, 5);
    standAt(g, x + 2, z + 2);
    // a ring of fence with one gate around the middle 3x3
    for (let i = 0; i < 5; i++) {
      for (const [fx, fz] of [[x + i, z], [x + i, z + 4], [x, z + i], [x + 4, z + i]]) {
        if (!g.world.get(fx, fz)) g.world.set(fx, fz, { t: fx === x + 2 && fz === z ? 'gate' : 'fence', placed: true });
      }
    }
    expect(g.blocked(x + 2.5, z + 0.5)).toBe(true); // a shut gate stops you
    g.interact(x + 2, z);
    expect(g.blocked(x + 2.5, z + 0.5)).toBe(false);
    g.interact(x + 2, z);

    const a = g.wildlife.spawn('hen', x + 1.5, z + 1.5), b = g.wildlife.spawn('hen', x + 3.5, z + 3.5);
    hold(g, 'wheat', 5);
    g.wildlife.handle(a);
    expect(a.tame).toBe(true);
    expect(g.wildlife.list.length).toBe(2); // one fed hen is not a pair
    g.wildlife.handle(b);
    expect(g.wildlife.list.length).toBe(3);
    const chick = g.wildlife.list[2];
    expect(chick.tame).toBe(true);
    expect(chick.grownDay).toBeGreaterThan(g.day);
    g.wildlife.handle(a); // already fed today
    expect(g.inv.count('wheat')).toBe(3);

    // an open gate is not a pen
    g.day++;
    g.interact(x + 2, z);
    g.wildlife.handle(a);
    g.wildlife.handle(b);
    expect(g.wildlife.list.length).toBe(3);

    // a tame hen gives one egg a day
    g.inv.slots[0] = null;
    g.wildlife.handle(a);
    g.wildlife.handle(a);
    expect(g.inv.count('egg')).toBe(1);

    // tame animals are saved; wild ones are not
    g.wildlife.spawn('deer', x + 2.5, z + 2.5);
    const again = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(again.wildlife.list.length).toBe(3);

    // hunting
    const deer = g.wildlife.list.find((w) => w.kind === 'deer');
    hold(g, 'iron_sword');
    g.wildlife.hit(deer);
    expect(g.wildlife.list.includes(deer)).toBe(false);
    expect(g.inv.count('hide')).toBe(1);
  });
});

describe('house', () => {
  it('roofs a tile over furniture, lifts off again, and is saved', () => {
    const g = newGame();
    const [x, z] = clearing(g, 2);
    standAt(g, x + 1, z + 1);
    hold(g, 'table');
    g.secondary(x, z, true);
    hold(g, 'roof', 2);
    expect(g.canPlace(x, z)).toBe(true); // over furniture
    g.secondary(x, z, true);
    expect(g.world.getRoof(x, z)).toBe('roof');
    expect(g.canPlace(x, z)).toBe(false);
    expect(new Game(JSON.parse(JSON.stringify(g.serialize()))).world.getRoof(x, z)).toBe('roof');
    g.primary(x, z); // holding a roof: the roof comes off, the table stays
    expect(g.world.getRoof(x, z)).toBeFalsy();
    expect(g.world.get(x, z).t).toBe('table');
    expect(g.inv.count('roof')).toBe(2);
  });

  it('stores things in a cabinet', () => {
    const g = newGame();
    const [x, z] = clearing(g, 2);
    standAt(g, x + 1, z + 1);
    hold(g, 'cabinet');
    g.secondary(x + 1, z, true);
    expect(g.world.get(x + 1, z).items.length).toBeGreaterThan(0);
  });
});

describe('vehicles', () => {
  it('builds a vehicle the long way: a frame first, then every part fitted in its order', () => {
    const kinds = Object.keys(VEHICLES).filter((kind) => VEHICLES[kind].parts);
    expect(kinds).toEqual(expect.arrayContaining(['boat', 'submarine', 'trail_cart', 'motorbike', 'car', 'tractor', 'tank']));
    for (const kind of kinds) {
      const spec = VEHICLES[kind];
      expect(ITEMS[kind].vehicle, kind).toBe(kind);
      expect(recipeFor(kind), kind).toBeFalsy(); // nothing comes ready-made from the workbench
      expect(recipeFor(spec.frame), spec.frame).toBeTruthy();
      expect(ITEMS[spec.frame].vehicle).toBe(kind);
      expect(ITEMS[spec.frame].frame).toBe(true);
      // the wooden first vehicles are simple: a frame and one set of parts
      expect(spec.parts.length, kind).toBeGreaterThanOrEqual(['rowboat', 'bicycle', 'wood_car'].includes(kind) ? 1 : 4);
      for (const [part, n] of spec.parts) {
        expect(recipeFor(part), part).toBeTruthy();
        expect(n).toBeGreaterThan(0);
      }
    }
    // a car has wheels on axles and an engine; a submarine has an engine and a screw
    expect(VEHICLES.trail_cart.parts.map(([id]) => id)).toEqual(expect.arrayContaining(['axle', 'engine', 'steering_wheel', 'seat']));
    expect(VEHICLES.submarine.parts.map(([id]) => id)).toEqual(expect.arrayContaining(['engine', 'propeller', 'ballast_tank']));
    expect(recipeFor('axle').shapeless.filter((id) => id === 'wheel').length).toBe(2);

    const g = newGame();
    g.spawnTimer = Infinity;
    const [x, z] = clearing(g, 6);
    standAt(g, x, z + 2);
    hold(g, 'chassis');
    g.secondary(x + 1, z + 2, true);
    const v = g.vehicles[0];
    expect(v.kind).toBe('trail_cart');
    expect(v.stage).toBe(0);
    expect(g.board()).toBe(false); // nothing to drive yet
    expect(g.fitPart(v)).toBe(false); // and no parts to hand
    const parts = VEHICLES.trail_cart.parts;
    g.inv.add(parts[1][0], parts[1][1]);
    expect(g.fitPart(v)).toBe(false); // the second part will not go on before the first
    g.inv.add(parts[0][0], parts[0][1] - 1);
    expect(g.fitPart(v)).toBe(parts[0][1] === 1); // and not with too few of them
    g.inv.add(parts[0][0], 1);
    for (let i = 0; i < parts.length; i++) {
      if (i > 1) g.inv.add(parts[i][0], parts[i][1]);
      if (v.stage !== undefined && v.stage === i) expect(g.fitPart(v), parts[i][0]).toBe(true);
    }
    expect(v.stage).toBeUndefined(); // finished
    for (const [part] of parts) expect(g.inv.count(part), part).toBe(0);
    expect(g.board()).toBe(true);
    g.dismount();
    g.pickupVehicle(v);
    expect(g.inv.count('trail_cart')).toBe(1); // a finished one is carried whole

    // one taken apart half-built gives back its frame and what was fitted
    hold(g, 'chassis');
    g.secondary(x + 1, z + 2, true);
    const half = g.vehicles[0];
    g.inv.add(parts[0][0], parts[0][1]);
    expect(g.fitPart(half)).toBe(true);
    expect(half.stage).toBe(1);
    g.pickupVehicle(half);
    expect(g.vehicles.length).toBe(0);
    expect(g.inv.count('chassis')).toBe(1);
    expect(g.inv.count(parts[0][0])).toBe(parts[0][1]);
  });

  it('gives every new recipe its own arrangement, so none hides another', () => {
    const bench = new Set(['workbench', 'campfire']);
    for (const r of RECIPES) if (!r.keeper) expect(matchRecipe(layout(r), bench), r.out).toBe(r);
  });

  it('lets a tractor and a tank climb what a car cannot, and a tank shield its crew', () => {
    expect(VEHICLES.motorbike.speed).toBeGreaterThan(VEHICLES.car.speed);
    expect(VEHICLES.car.speed).toBeGreaterThan(VEHICLES.trail_cart.speed);
    expect(VEHICLES.tank.speed).toBeLessThan(VEHICLES.tractor.speed);
    const g = newGame();
    g.spawnTimer = Infinity;
    // a ledge one whole block high beside flat ground (find one nearby, or shape a clean 1-block step on flat dry ground)
    let spot = null;
    const ox = Math.floor(g.player.spawn.x), oz = Math.floor(g.player.spawn.z);
    for (let r = 2; r < 60 && !spot; r++) for (let dz = -r; dz <= r && !spot; dz++) for (let dx = -r; dx <= r && !spot; dx++) {
      const x = ox + dx, z = oz + dz;
      const a = g.gen.tile(x, z), b = g.gen.tile(x + 1, z);
      if (!a.water && !b.water && !a.lava && !b.lava && b.h - a.h === 1 && !g.world.get(x, z) && !g.world.get(x + 1, z) && !a.slabs && !b.slabs) spot = [x, z];
    }
    if (!spot) {
      for (let dz = -10; dz <= 10 && !spot; dz++) for (let dx = -10; dx <= 10 && !spot; dx++) {
        const x = ox + dx, z = oz + dz;
        const a = g.gen.tile(x, z), b = g.gen.tile(x + 1, z);
        if (!a.water && !b.water && !a.lava && !b.lava && !a.settled && !b.settled && !g.world.get(x, z) && !g.world.get(x + 1, z) && !a.slabs && !b.slabs) {
          g.gen.setGround(x + 1, z, { h: a.h + 1, slabs: null });
          spot = [x, z];
        }
      }
    }
    expect(spot).toBeTruthy();
    const drive = (kind) => {
      const [x, z] = spot;
      g.vehicles.length = 0;
      g.vehicles.push({ id: 7, kind, x: x + 0.5, z: z + 0.5, y: g.ground(x + 0.5, z + 0.5), dir: 0 });
      Object.assign(g.player, { x: x + 0.5, z: z + 0.5, y: g.ground(x + 0.5, z + 0.5), vy: 0, riding: 7 });
      for (let i = 0; i < 12; i++) { g.move(0.1, 0); g.physics(0.05, false, false); }
      const reached = g.player.x;
      g.player.riding = null;
      return reached;
    };
    expect(drive('car')).toBeLessThan(spot[0] + 1); // stopped by the ledge
    expect(drive('tractor')).toBeGreaterThan(spot[0] + 1);
    expect(drive('tank')).toBeGreaterThan(spot[0] + 1);
    // armor
    g.vehicles.push({ id: 8, kind: 'tank', x: 0.5, z: 0.5, y: 0, dir: 0 });
    g.player.health = 10;
    g.hurt(4);
    const onFoot = 10 - g.player.health;
    g.player.health = 10;
    g.player.riding = 8;
    g.hurt(4);
    expect(10 - g.player.health).toBeCloseTo(onFoot * 0.25);
    g.player.riding = null;
  });

  it('has a sculpture for every stage of every build, and they are the size of real vehicles', () => {
    const world = buildModels();
    const span = (model, axis) => {
      let lo = Infinity, hi = -Infinity;
      for (let i = axis; i < model.pos.length; i += 3) { lo = Math.min(lo, model.pos[i]); hi = Math.max(hi, model.pos[i]); }
      return hi - lo;
    };
    // a vehicle is its body and its moving parts (wheels, propellers, oars), each built where it sits
    const whole = (model) => [model, ...(model.rig ?? []).map((p) => p.model)];
    const size = (model) => whole(model).reduce((n, m) => n + m.pos.length, 0);
    for (const [kind, spec] of Object.entries(VEHICLES)) {
      if (!spec.parts) continue;
      let last = 0;
      for (let stage = 0; stage < spec.parts.length; stage++) {
        const model = world.get(kind + '@' + stage);
        expect(model, kind + '@' + stage).toBeTruthy();
        expect(size(model), kind + '@' + stage).toBeGreaterThan(last); // each part adds something to see
        last = size(model);
      }
      expect(size(world.get(kind))).toBeGreaterThan(last);
    }
    // a person here is about half a tile wide and a tile and a half tall
    expect(span(world.get('trail_cart'), 0)).toBeGreaterThan(2.4);
    expect(span(world.get('trail_cart'), 2)).toBeGreaterThan(1.3);
    expect(span(world.get('boat'), 0)).toBeGreaterThan(3);
    expect(span(world.get('submarine'), 0)).toBeGreaterThan(3.8);
    expect(span(world.get('submarine'), 0)).toBeGreaterThan(span(world.get('boat'), 0));
    expect(span(world.get('motorbike'), 0)).toBeLessThan(span(world.get('trail_cart'), 0));
    expect(span(world.get('car'), 0)).toBeGreaterThan(span(world.get('trail_cart'), 0));
    expect(span(world.get('tank'), 2)).toBeGreaterThan(span(world.get('car'), 2));
    expect(span(world.get('tractor'), 1)).toBeGreaterThan(span(world.get('car'), 1)); // tall rear wheels and a stack
  });

  it('drives a cart over land, faster than walking, and not into water', () => {
    const g = newGame();
    g.spawnTimer = Infinity;
    const [x, z] = clearing(g, 6);
    standAt(g, x, z + 2);
    hold(g, 'trail_cart');
    expect(g.canPlace(x + 1, z + 2)).toBe(true);
    g.secondary(x + 1, z + 2, true);
    expect(g.vehicles.length).toBe(1);
    expect(g.board()).toBe(true);
    const from = g.player.x;
    for (let i = 0; i < 10; i++) { g.move(0.2, 0); g.physics(0.05, false, false); }
    expect(g.player.x).toBeGreaterThan(from + 1.5);
    expect(g.vehicle.y).toBeCloseTo(g.ground(g.player.x, g.player.z));
    expect(VEHICLES.trail_cart.speed).toBeGreaterThan(6);
    // drive on until something stops it: it must never end up afloat
    for (let i = 0; i < 4000; i++) {
      const before = g.player.x;
      g.move(0.2, 0);
      if (g.player.x === before) break;
    }
    expect(g.gen.tile(Math.floor(g.player.x), Math.floor(g.player.z)).water).toBe(false);
  });
});

describe('keepers', () => {
  it('gives each of the twelve a fixed home in its own kind of place', () => {
    const a = newGame(), b = newGame();
    expect(KEEPERS.length).toBe(12);
    for (let i = 0; i < 6000 && a.encounters.sites.size < 12; i++) a.encounters.locate(a.gen, 40);
    for (let i = 0; i < 6000 && b.encounters.sites.size < 12; i++) b.encounters.locate(b.gen, 40);
    expect(a.encounters.sites.size).toBe(12);
    for (const k of KEEPERS) {
      const site = a.encounters.sites.get(k.id);
      expect(suitsSite(k, a.gen.tile(Math.floor(site.x), Math.floor(site.z))), k.id).toBe(true);
      expect(b.encounters.sites.get(k.id)).toEqual(site); // same seed, same place
    }
    // every kind of place matters
    for (const place of ['meadow', 'autumn', 'blossom', 'pine', 'sand', 'mountain', 'deep', 'frost', 'heat']) {
      expect(KEEPERS.some((k) => k.biome === place), place).toBe(true);
    }
  });

  it('is found, needs the right gear, fights back, and rewards a carving', () => {
    const g = newGame();
    g.spawnTimer = g.seaTimer = g.golemTimer = Infinity;
    const k = KEEPERS[0], carving = recipeFor(carvingId(k));
    while (!g.encounters.sites.has(k.id)) g.encounters.locate(g.gen, 40);
    const site = g.encounters.sites.get(k.id);
    Object.assign(g.player, { x: site.x + 1.5, z: site.z, y: site.y, vy: 0 });
    expect(g.knowsRecipe(carving)).toBe(false);
    g.tick(0.5);
    expect(g.encounters.discovered.has(k.id)).toBe(true);
    const boss = g.encounters.active;
    expect(boss.spec).toBe(k);

    // bare hands will not wake it
    expect(g.encounters.strike(g, boss)).toBe(false);
    expect(boss.engaged).toBe(false);
    hold(g, 'stone_sword');
    expect(g.encounters.strike(g, boss)).toBe(true);
    expect(boss.hp).toBeLessThan(k.hp);

    // it marks the ground first, then hurts whoever is still standing there
    g.player.health = 10;
    for (let i = 0; i < 200 && !boss.warnings.length; i++) g.encounters.step(g, 0.05);
    expect(boss.warnings.length).toBeGreaterThan(0);
    expect(boss.warnings.some((w) => inWarning(g.player, w))).toBe(true);
    for (let i = 0; i < 40 && boss.warnings.length; i++) g.encounters.step(g, 0.05);
    expect(g.player.health).toBeLessThan(10);

    // marked ground you are not standing on does no harm
    for (let i = 0; i < 200 && !boss.warnings.length; i++) g.encounters.step(g, 0.05);
    g.player.health = 10;
    for (const w of boss.warnings) w.x += 50;
    for (let i = 0; i < 40 && boss.warnings.length; i++) g.encounters.step(g, 0.05);
    expect(g.player.health).toBe(10);

    for (let i = 0; i < 40 && g.encounters.active; i++) g.encounters.strike(g, boss);
    expect(g.encounters.restored.has(k.id)).toBe(true);
    expect(g.encounters.active).toBe(null);
    expect(g.knowsRecipe(carving)).toBe(true);

    // progress survives a save
    const again = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(again.encounters.restored.has(k.id)).toBe(true);
    expect(again.knowsRecipe(carving)).toBe(true);
  });

  it('every attack pattern marks some ground, and the last keeper ends the story', () => {
    for (const k of KEEPERS) {
      for (const beat of [0, 1]) {
        const marks = attackWarnings({ x: 0, z: 0, beat, spec: k }, { x: 2, z: 1 });
        expect(marks.length, k.id).toBeGreaterThan(0);
      }
    }
    const g = newGame();
    let ended = 0;
    g.on((type) => { if (type === 'restored') ended++; });
    hold(g, 'ember_pike');
    for (const k of KEEPERS) {
      for (const slot of [0, 1, 2]) g.armor.slots[slot] = null;
      if (k.gear) g.armor.slots[1] = { id: k.gear, n: 1 };
      g.encounters.active = { x: g.player.x + 1, z: g.player.z, y: g.player.y, spec: k, hp: 1, beat: 0, timer: 1, warnings: [], engaged: false, hit: 0 };
      expect(g.encounters.strike(g, g.encounters.active), k.id).toBe(true);
    }
    expect(g.encounters.complete).toBe(true);
    expect(ended).toBe(1);
  });
});

describe('levels, stats and skills', () => {
  it('levels up to 1000 and hands out a stat point and a skill point every level', () => {
    const pr = new Progress();
    expect(pr.level).toBe(1);
    expect(pr.skillPoints).toBe(1); // one to spend from the start
    expect(pr.addXp(xpToNext(1) - 1)).toBe(0);
    expect(pr.addXp(1)).toBe(1);
    expect(pr.statPoints).toBe(1);
    expect(pr.skillPoints).toBe(2);
    // The climb scales smoothly with same-level kill XP from level 1 through KILLS_AT_100 and KILLS_AT_TOP
    expect(xpToNext(1)).toBe(45);
    const kill = (lv) => LEVELLED_KILL_SHARE * mightAt(lv).xp;
    expect(xpToNext(50) / kill(50)).toBeCloseTo(killsPerLevel(50), 1);
    expect(xpToNext(100) / kill(100)).toBeCloseTo(KILLS_AT_100, 1);
    expect(xpToNext(500) / kill(500)).toBeCloseTo(killsPerLevel(500), 1);
    expect(xpToNext(999) / kill(999)).toBeCloseTo(KILLS_AT_TOP, 1);
    const riseAt = (level) => killsPerLevel(level + 1) - killsPerLevel(level);
    expect(riseAt(299)).toBeCloseTo(riseAt(100), 10);
    expect(riseAt(300)).toBeCloseTo(riseAt(100) * 5 / 2, 10);
    expect(riseAt(599)).toBeCloseTo(riseAt(300), 10);
    expect(riseAt(600)).toBeCloseTo(riseAt(100) * 9 / 2, 10);
    expect(killsPerLevel(MAX_LEVEL)).toBe(KILLS_AT_TOP);
    for (let lv = 1; lv < 999; lv++) expect(xpToNext(lv + 1), `level ${lv + 1}`).toBeGreaterThan(xpToNext(lv));
    expect(pr.addXp(1e12)).toBe(MAX_LEVEL - 2);
    expect(pr.level).toBe(1000);
    expect(pr.addXp(500)).toBe(0); // nothing past the top
    expect(pr.statPoints).toBe(999);
    expect(pr.skillPoints).toBe(1000);
    // each stat stops at its own cap
    for (let i = 0; i < 400; i++) pr.raise('vitality');
    expect(pr.stats.vitality).toBe(STATS.vitality.cap);
    expect(pr.maxHealth).toBe(10 + 300 * VITALITY_HEALTH);
    for (let i = 0; i < 50; i++) pr.raise('hardiness');
    expect(pr.stats.hardiness).toBe(30);
    // the whole tree is more than a lifetime of points: a build has to choose
    expect(TREE_COST).toBeGreaterThan(pr.skillPoints);
    const again = new Progress(JSON.parse(JSON.stringify(pr)));
    expect(again.level).toBe(1000);
    expect(again.stats.vitality).toBe(300);
  });

  it('opens each tier at its level, after a skill in the tier below, and takes ranks', () => {
    const pr = new Progress({ level: 30 });
    expect(pr.blocker('keen_edge')).toMatch(/tier below/); // Warrior II needs a Warrior I skill
    expect(pr.learn('tough_hide')).toBe(true);
    expect(pr.learn('keen_edge')).toBe(true);
    expect(pr.blocker('tool_care')).toMatch(/level 75/);
    expect(pr.blocker('transcend')).toMatch(/level 300/); // the Ascendant starts at 300
    // ranks: a passive adds up, and stops at its last rank
    for (let i = 0; i < 5; i++) expect(pr.learn('heavy_hand')).toBe(true);
    expect(pr.rank('heavy_hand')).toBe(5);
    expect(pr.learn('heavy_hand')).toBe(false);
    expect(pr.mod('melee')).toBeCloseTo(0.25);
    expect(pr.mod('damage')).toBeCloseTo(0.15);
    // a learned active goes on the first free key of the skill bar
    expect(pr.learn('whirlwind')).toBe(true);
    expect(pr.bar[0]).toBe('whirlwind');
    expect(pr.assign(3, 'whirlwind')).toBe(true);
    expect(pr.bar[0]).toBe(null);
    expect(pr.bar[3]).toBe('whirlwind');
    expect(pr.assign(1, 'tough_hide')).toBe(false); // only actives go on the bar
    expect(pr.skillPoints).toBe(30 - 1 - 1 - 5 - 1);
    // saved, and a save from before ranks keeps its skills at rank one
    const again = new Progress(JSON.parse(JSON.stringify(pr)));
    expect(again.rank('heavy_hand')).toBe(5);
    expect(again.bar[3]).toBe('whirlwind');
    const old = new Progress({ level: 40, skills: ['forager', 'tough_hide', 'nonsense'] });
    expect(old.rank('forager')).toBe(1);
    expect(old.has('tough_hide')).toBe(true);
    expect(old.skillPoints).toBe(38);
    // forgetting it all gives every point back, and the Transcend points with it
    const high = new Progress({ level: 400 });
    high.learn('forager');
    high.learn('second_wind');
    high.learn('mend');
    high.learn('rally');
    high.learn('field_medic');
    high.learn('transcend');
    for (let i = 0; i < high.level - 1 + 10; i++) high.raise(i % 2 ? 'strength' : 'vitality');
    expect(high.statPoints).toBe(0);
    high.reset();
    expect(high.skillPoints).toBe(400);
    expect(high.statPoints).toBe(0);
    expect(Object.values(high.stats).reduce((a, b) => a + b, 0)).toBe(399);
    expect(high.bar.every((s) => s === null)).toBe(true);
  });

  it('earns experience from play, and the points change the game', () => {
    const g = newGame();
    let ups = 0;
    g.on((type) => { if (type === 'levelup') ups++; });
    for (let i = 0; i < 30; i++) g.record('craft:stick');
    expect(g.progress.xp).toBe(0);
    g.record('hoard');
    expect(g.progress.level).toBe(1);
    g.record('hoard');
    expect(g.progress.level).toBe(2);
    expect(ups).toBe(g.progress.level - 1);
    g.gainXp(1e9);
    expect(g.raiseStat('nonsense')).toBe(false);

    // vitality: more health to fill, VITALITY_HEALTH of it for every point
    for (let i = 0; i < 10; i++) g.raiseStat('vitality');
    expect(g.maxHealth).toBe(10 + 10 * VITALITY_HEALTH);
    g.player.health = 10;
    g.player.hunger = g.player.thirst = 10;
    for (let i = 0; i < 400; i++) tickSurvival(g.player, 0.5, false, 1, 0, { maxHealth: g.maxHealth, heart: g.heart });
    expect(g.player.health).toBe(g.maxHealth);

    // endurance: a bigger pool lasts longer at a sprint
    const plain = { stamina: 10, hunger: 10 }, fit = { stamina: 15, hunger: 10 };
    let a = 0, b = 0;
    while (!tickStamina(plain, 0.1, true)) a++;
    while (!tickStamina(fit, 0.1, true, 1, { max: 15 })) b++;
    expect(b).toBeGreaterThan(a * 1.4);

    // hardiness: hunger comes slower
    for (let i = 0; i < 20; i++) g.raiseStat('hardiness');
    expect(g.progress.needsScale).toBeCloseTo(0.6);

    // strength and Keen edge: harder blows. Tough hide: armor without wearing any.
    hold(g, 'iron_sword');
    const base = g.attackPower;
    for (let i = 0; i < 5; i++) g.raiseStat('strength');
    expect(g.attackPower).toBeCloseTo(base * 1.2);
    expect(g.defense).toBe(0);
    expect(g.learnSkill('tough_hide')).toBe(true);
    expect(g.defense).toBe(1);
    g.learnSkill('keen_edge');
    expect(g.attackPower).toBeCloseTo(base * 1.2 * 1.15);

    // Hearty meals: food fills more
    g.learnSkill('forager');
    g.learnSkill('iron_stomach');
    g.player.hunger = 0;
    hold(g, 'berries');
    const plainMeal = ITEMS.berries.food;
    g.eatHeld();
    expect(g.player.hunger).toBeCloseTo(plainMeal * 1.25);

    // it all comes back from a save
    const again = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(again.progress.level).toBe(MAX_LEVEL);
    expect(again.maxHealth).toBe(g.maxHealth); // Vitality's own, and a point of health for each point in the others
    expect(again.maxHealth).toBe(10 + 10 * VITALITY_HEALTH + 25);
    expect(again.defense).toBe(1);
  });
});

describe('map markers', () => {
  it('pins, removes, cycles colours, drops the oldest and is saved', () => {
    const g = newGame();
    const first = g.toggleMarker(40.2, -17.9);
    expect(first).toMatchObject({ x: 40.5, z: -17.5 });
    expect(g.toggleMarker(42, -17, 4)).toBe(null); // close enough to the first: it comes off
    expect(g.markers.length).toBe(0);
    for (let i = 0; i < 5; i++) g.toggleMarker(i * 100, 0);
    expect(new Set(g.markers.map((m) => m.color)).size).toBe(5);
    g.toggleMarker(900, 900); // a sixth pushes out the oldest and takes its colour
    expect(g.markers.length).toBe(5);
    expect(g.markers.some((m) => m.x === 0.5)).toBe(false);
    expect(new Set(g.markers.map((m) => m.color)).size).toBe(5);
    const again = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(again.markers).toEqual(g.markers);
  });
});

describe('solid things stay solid', () => {
  it('cannot be jumped through: a wall, a tree or a chest stops a walker in the air as on the ground', () => {
    for (const thing of ['wood_wall', 'tree_oak', 'chest', 'stone_wall']) {
      const g = newGame();
      g.spawnTimer = Infinity;
      const [x, z] = clearing(g, 5);
      g.world.set(x + 2, z + 2, { t: thing, placed: true });
      // walk at it without jumping: stopped
      standAt(g, x, z + 2);
      for (let i = 0; i < 80; i++) { g.move(0.05, 0); g.physics(0.016, false); }
      const stoppedAt = g.player.x;
      expect(stoppedAt, thing).toBeLessThan(x + 2.3);
      // and again from further back, jumping all the way: stopped in the same place, never beyond it
      standAt(g, x, z + 2);
      let highest = 0;
      for (let i = 0; i < 240; i++) {
        g.move(0.05, 0);
        g.physics(0.016, true);
        highest = Math.max(highest, g.player.y - g.ground(g.player.x, g.player.z));
        expect(g.player.x, thing + ' at step ' + i).toBeLessThan(x + 2.3);
      }
      expect(highest, thing).toBeGreaterThan(0.8); // they really were off the ground
    }
  });

  it('still lets someone on the floor above walk over what stands below, and under what stands above', () => {
    const g = newGame();
    g.spawnTimer = Infinity;
    const [x, z] = clearing(g, 5);
    const h = g.gen.tile(x, z).h;
    // a chest on the ground under a floor: walked over from upstairs
    g.world.set(x + 2, z + 2, { t: 'chest', placed: true });
    for (let dx = 0; dx <= 4; dx++) g.world.setFloor(x + dx, z + 2, 'wood_floor', 1);
    Object.assign(g.player, { x: x + 0.5, z: z + 2.5, y: h + STOREY, vy: 0 });
    for (let i = 0; i < 80; i++) { g.move(0.05, 0); g.physics(0.016, false); }
    expect(g.player.x).toBeGreaterThan(x + 3.5);
    expect(g.player.y).toBeCloseTo(h + STOREY);
    // a chest on the floor above: walked under on the ground
    g.world.set(x + 2, z + 2, { t: 'empty' });
    g.world.setAt(x + 2, z + 2, 1, { t: 'chest', placed: true });
    standAt(g, x, z + 2);
    for (let i = 0; i < 80; i++) { g.move(0.05, 0); g.physics(0.016, false); }
    expect(g.player.x).toBeGreaterThan(x + 3.5);
  });

  it('stops a vehicle at a tree however high its seat is', () => {
    for (const kind of ['trail_cart', 'motorbike', 'tractor']) {
      const g = newGame();
      g.spawnTimer = Infinity;
      const [x, z] = clearing(g, 5);
      g.world.set(x + 3, z + 2, { t: 'tree_oak' });
      g.vehicles.push({ id: 5, kind, x: x + 0.5, z: z + 2.5, y: g.ground(x + 0.5, z + 2.5), dir: 0 });
      Object.assign(g.player, { x: x + 0.5, z: z + 2.5, riding: 5 });
      for (let i = 0; i < 120; i++) { g.move(0.05, 0); g.physics(0.016, false); }
      expect(g.player.x, kind).toBeLessThan(x + 3.3);
    }
  });
});

describe('treasure chests', () => {
  it('lie in the wild and on the seabed, pay out once and stay behind empty', () => {
    const world = buildModels();
    for (const id of ['treasure_chest', 'sunken_chest', 'treasure_open']) expect(world.get(id), id).toBeTruthy();
    expect(OBJECTS.treasure_chest.hoard.length).toBeGreaterThan(3);
    expect(OBJECTS.sunken_chest.hoard.some(([id]) => id === 'pearl')).toBe(true);
    for (const biome of ['meadow', 'autumn', 'blossom', 'pine', 'sand', 'mountain']) {
      expect(BIOMES[biome].spawn.some(([id]) => id === 'treasure_chest'), biome).toBe(true);
    }
    expect(SEABED.mid.some(([id]) => id === 'sunken_chest')).toBe(true);
    expect(SEABED.deep.some(([id]) => id === 'sunken_chest')).toBe(true);

    const g = newGame();
    const [x, z] = clearing(g, 2);
    standAt(g, x + 1, z + 1);
    g.world.set(x, z, { t: 'treasure_chest' });
    expect(g.interact(x, z)).toBe(true);
    const coins = g.inv.count('coin');
    expect(coins).toBeGreaterThanOrEqual(6);
    expect(g.world.get(x, z).t).toBe('treasure_open'); // the empty chest stays where it was found
    g.interact(x, z);
    expect(g.inv.count('coin')).toBe(coins); // nothing more to take
    expect(OBJECTS.treasure_open.hoard).toBeUndefined();

    // rare: a handful in a wide stretch of country, not one behind every tree
    let found = 0;
    for (let tz = -150; tz < 150; tz++) for (let tx = -150; tx < 150; tx++) if (g.gen.object(tx, tz)?.t === 'treasure_chest') found++;
    expect(found).toBeGreaterThan(0);
    expect(found).toBeLessThan(90);
  });

  it('keep what a full inventory has no room for, and give it up once there is room', () => {
    const g = newGame();
    const [x, z] = clearing(g, 2);
    standAt(g, x + 1, z + 1);
    const fill = (free = 0) => { for (let i = 0; i < g.inv.limit; i++) g.inv.slots[i] = i < free ? null : { id: 'stone_axe', n: 1 }; };
    const opened = [];
    g.on((type, e) => type === 'open' && opened.push(e));

    fill();
    g.world.set(x, z, { t: 'treasure_chest' });
    expect(g.interact(x, z)).toBe(true);
    const chest = g.world.get(x, z), bars = chest.items.find((s) => s?.id === 'copper_bar');
    expect(chest.t).toBe('treasure_open');
    expect(bars.n).toBeGreaterThanOrEqual(2); // left in the chest, not lost
    expect(g.inv.count('coin')).toBeGreaterThanOrEqual(6); // the purse is never full
    expect(opened).toEqual([{ what: 'chest', x, z, l: 0 }]); // and it opens on what is left
    expect(new Game(JSON.parse(JSON.stringify(g.serialize()))).world.get(x, z).items).toEqual(chest.items);
    g.primary(x, z); // a blow takes from it, as from a dropped pack, and does not break it
    expect(g.world.get(x, z).items).toContainEqual(bars);
    g.inv.slots.fill(null);
    expect(g.interact(x, z)).toBe(true);
    expect(g.inv.count('copper_bar')).toBe(bars.n);
    expect(g.world.get(x, z)).toEqual({ t: 'treasure_open' }); // emptied: just an opened chest again
    expect(g.interact(x, z)).toBe(false);

    // a hoard with no opened form keeps the rest itself; what fits comes out at once
    fill(1);
    g.world.set(x, z, { t: 'frost_hoard' });
    g.interact(x, z);
    const glass = g.inv.count('rimeglass'), hoard = g.world.get(x, z);
    expect(glass).toBeGreaterThanOrEqual(5);
    expect(hoard.t).toBe('frost_hoard');
    expect(hoard.items.some((s) => s?.id === 'iron_bar')).toBe(true);
    expect(hoard.items.some((s) => s?.id === 'rimeglass')).toBe(false);
    const kept = hoard.items.filter(Boolean).length;
    g.interact(x, z); // already opened: it does not pay out again
    expect(g.world.get(x, z).items.filter(Boolean).length).toBe(kept);
    expect(g.inv.count('rimeglass')).toBe(glass);
    g.inv.slots.fill(null);
    g.interact(x, z);
    expect(g.inv.count('iron_bar')).toBeGreaterThanOrEqual(2);
    expect(g.world.get(x, z)).toBe(null); // spent, as it would have been
  });
});

describe('harsh regions', () => {
  it('pay off: glass tools, one-time hoards and keeper spoils', () => {
    const g = newGame();
    expect(ITEMS.rime_pickaxe.power).toBeGreaterThan(ITEMS.iron_pickaxe.power);
    expect(ITEMS.ember_axe.power).toBeGreaterThan(ITEMS.iron_axe.power);
    expect(recipeFor('rime_pickaxe').shapeless).toContain('rimeglass');
    expect(recipeFor('ember_axe').shapeless).toContain('emberglass');
    const [x, z] = clearing(g, 2);
    standAt(g, x + 1, z + 1);
    g.world.set(x, z, { t: 'frost_hoard' });
    expect(g.interact(x, z)).toBe(true);
    expect(g.inv.count('rimeglass')).toBeGreaterThanOrEqual(5);
    expect(g.inv.count('iron_bar')).toBeGreaterThanOrEqual(2);
    expect(g.world.get(x, z)).toBe(null); // gone for good
    // every keeper leaves something, and the harsh ones leave their region's glass
    for (const k of KEEPERS) expect(rewardFor(k).length, k.id).toBeGreaterThan(0);
    const frost = KEEPERS.find((k) => k.biome === 'frost');
    hold(g, 'ember_pike');
    g.armor.slots[1] = { id: frost.gear, n: 1 };
    const before = g.inv.count('rimeglass');
    g.encounters.active = { x: g.player.x + 1, z: g.player.z, y: g.player.y, spec: frost, hp: 1, beat: 0, timer: 1, warnings: [], engaged: false, hit: 0 };
    g.encounters.strike(g, g.encounters.active);
    expect(g.inv.count('rimeglass')).toBe(before + 8);
  });

  it('hold their own ore, caches and creatures', () => {
    const g = newGame();
    expect(OBJECTS.rock_rime.drops[0][0]).toBe('rimeglass');
    expect(OBJECTS.rock_ember.drops[0][0]).toBe('emberglass');
    expect(ENEMY_KINDS.frostprowler.loot).toBe('rimeglass');
    expect(ENEMY_KINDS.kilncrab.loot).toBe('emberglass');
    expect(recipeFor('rime_pack')).toBeTruthy();
    expect(recipeFor('ember_pike')).toBeTruthy();
    // a wayfarer cairn gives rimeglass once a day
    const [x, z] = clearing(g, 2);
    standAt(g, x + 1, z + 1);
    g.world.set(x, z, { t: 'weather_cairn' });
    g.interact(x, z);
    g.interact(x, z);
    expect(g.inv.count('rimeglass')).toBe(2);
    g.day++;
    g.interact(x, z);
    expect(g.inv.count('rimeglass')).toBe(4);
  });
});

describe('cloud', () => {
  it('sums a world up in plain numbers and picks out the milestones', () => {
    const g = newGame();
    g.gainXp(200);
    g.encounters.discovered.add(KEEPERS[0].id);
    g.encounters.restored.add(KEEPERS[0].id);
    expect(summarise(g)).toEqual({
      seed: 1, day: g.day, level: g.progress.level, difficulty: 'standard', goals_done: g.goals.index,
      keepers_found: 1, keepers_restored: 1, finished: false,
    });
    expect(eventFor('keeper:restore', g)).toMatchObject({ type: 'keeper_restored', detail: { restored: 1 } });
    expect(eventFor('hoard', g).type).toBe('hoard_opened');
    expect(eventFor('collect:stick', g)).toBe(null); // everyday things are not logged
  });

  it('stays out of the way when no project is set up', async () => {
    expect(cloud.enabled).toBe(false);
    expect(cloud.status).toBe('Not set up');
    expect(await syncWorld(newGame(), 1)).toBe(false);
    expect(await fetchWorld(1)).toBe(null);
  });
});

describe('multi-storey building', () => {
  const EAST = Math.PI / 2; // facing +x
  // A strip of ground floor two tiles deep with a staircase at its west end:
  //   S B C      S = stairs (climbing east), B and C = floored tiles, and the row behind them floored too
  function site() {
    const g = newGame();
    g.spawnTimer = g.golemTimer = Infinity;
    const [x, z] = clearing(g, 6);
    const S = [x + 1, z + 2], B = [x + 2, z + 2], C = [x + 3, z + 2], B2 = [x + 2, z + 3], C2 = [x + 3, z + 3];
    standAt(g, x + 2, z + 4);
    for (const [fx, fz] of [B, C, B2, C2]) {
      hold(g, 'wood_floor');
      g.secondary(fx, fz, true, EAST);
    }
    hold(g, 'stairs');
    g.secondary(S[0], S[1], true, EAST);
    return { g, S, B, C, B2, C2, ground: g.ground(x + 2.5, z + 2.5) };
  }
  const walk = (g, dx, dz, steps) => {
    for (let i = 0; i < steps; i++) {
      g.move(dx, dz);
      g.physics(0.016, false);
    }
  };
  const climb = (g, S) => {
    Object.assign(g.player, { x: S[0] + 0.05, z: S[1] + 0.5, y: g.ground(S[0] + 0.5, S[1] + 0.5), vy: 0 });
    walk(g, 0.04, 0, 40); // to the middle of the tile beyond the stairs
  };

  it('builds upward only where there is support, and keeps what it cannot place', () => {
    const { g, S, B, C } = site();
    expect(g.world.get(S[0], S[1]).rotation).toBe(0); // climbs the way the builder faced
    hold(g, 'wood_floor', 5);
    expect(g.buildLevel).toBe(0);
    expect(g.shiftBuildLevel(-1)).toBe(0); // nothing below the ground
    expect(g.shiftBuildLevel(1)).toBe(1);
    expect(g.shiftBuildLevel(1)).toBe(2); // any storey can be aimed at from the ground
    expect(g.shiftBuildLevel(-1)).toBe(1);
    expect(g.canPlace(B[0], B[1])).toBe(true); // over a ground floor
    expect(g.canPlace(S[0], S[1])).toBe(true); // a stair supports another piece
    expect(g.canPlace(B[0], B[1] - 1)).toBe(false); // over bare ground: nothing to rest on
    g.secondary(B[0], B[1] - 1, true, EAST);
    expect(g.inv.count('wood_floor')).toBe(5); // nothing spent on a refusal
    g.secondary(B[0], B[1], true, EAST);
    g.secondary(C[0], C[1], true, EAST);
    expect(g.world.getFloor(B[0], B[1], 1)).toBe('wood_floor');
    expect(g.world.getFloor(B[0], B[1])).toBe('wood_floor'); // the ground floor is its own layer
    expect(g.inv.count('wood_floor')).toBe(3);
    // a wall upstairs needs the upstairs floor under it, or a wall below it
    hold(g, 'wood_wall', 2);
    expect(g.canPlace(C[0], C[1])).toBe(true);
    expect(g.canPlace(C[0], C[1] - 1)).toBe(true); // touches the floor beside it
    // holding something that is not for building always aims at your own storey
    hold(g, 'stone_axe');
    expect(g.buildLevel).toBe(0);
  });

  it('climbs the stairs, walks over the room below and falls off the edge', () => {
    const { g, S, B, C, ground } = site();
    hold(g, 'wood_floor', 2);
    g.shiftBuildLevel(1);
    g.secondary(B[0], B[1], true, EAST);
    g.secondary(C[0], C[1], true, EAST);
    g.shiftBuildLevel(-1);
    hold(g, 'wood_wall');
    g.secondary(C[0], C[1], true, EAST); // a ground-storey wall under the upper floor
    // in the way of someone on the ground, and underfoot for someone on the floor above
    g.player.y = ground;
    expect(g.blocked(C[0] + 0.5, C[1] + 0.5)).toBe(true);
    g.player.y = ground + STOREY;
    expect(g.blocked(C[0] + 0.5, C[1] + 0.5)).toBe(false);

    // the side and the high end of the stairs are solid; only the low end lets you on
    Object.assign(g.player, { x: S[0] + 0.5, z: S[1] - 0.4, y: ground, vy: 0 });
    walk(g, 0, 0.04, 20);
    expect(g.player.z).toBeLessThan(S[1]);

    climb(g, S);
    expect(g.player.y).toBeCloseTo(ground + STOREY);
    expect(g.playerLevel).toBe(1);
    expect(Math.floor(g.player.x)).toBe(B[0]);
    walk(g, 0.04, 0, 25); // on over the wall below
    expect(Math.floor(g.player.x)).toBe(C[0]);
    expect(g.player.y).toBeCloseTo(ground + STOREY);
    // someone on the ground walks under the upper floor without popping up onto it
    expect(g.standY(B[0] + 0.5, B[1] + 0.5, ground)).toBe(ground);
    // and stepping off the end of the floor drops you back to the ground
    walk(g, 0.04, 0, 60);
    for (let i = 0; i < 80; i++) g.physics(0.016, false);
    expect(g.player.y).toBeCloseTo(g.ground(g.player.x, g.player.z));
    expect(g.playerLevel).toBe(0);
  });

  it('walks back down the stairs without it counting as a fall', () => {
    const { g, S, B, C, ground } = site();
    hold(g, 'wood_floor', 2);
    g.shiftBuildLevel(1);
    g.secondary(B[0], B[1], true, EAST);
    g.secondary(C[0], C[1], true, EAST);
    climb(g, S);
    expect(g.player.y).toBeCloseTo(ground + STOREY);
    g.player.health = 10;
    let fastest = 0;
    // slowly, so that the way down takes longer than a harmful fall would
    for (let i = 0; i < 110; i++) {
      g.move(-0.02, 0);
      g.physics(0.016, false);
      fastest = Math.min(fastest, g.player.vy);
    }
    expect(g.player.x).toBeLessThan(S[0]);
    expect(g.player.y).toBeCloseTo(ground);
    expect(g.player.health).toBe(10);
    expect(fastest).toBeGreaterThan(-3); // feet on the steps all the way: no speed builds up
  });

  it('takes one storey apart at a time and hands back the same pieces', () => {
    const { g, S, B, C, ground } = site();
    hold(g, 'wood_floor', 2);
    g.shiftBuildLevel(1);
    g.secondary(B[0], B[1], true, EAST);
    g.secondary(C[0], C[1], true, EAST);
    climb(g, S);
    g.inv.slots.fill(null);
    hold(g, 'brick_wall');
    g.secondary(C[0], C[1], true, EAST);
    expect(g.world.getAt(C[0], C[1], 1).t).toBe('brick_wall');
    expect(g.blocked(C[0] + 0.5, C[1] + 0.5, 0.28, false, 1)).toBe(true);
    hold(g, 'slate_roof');
    g.secondary(C[0], C[1], true, EAST);
    expect(g.world.getRoof(C[0], C[1], 1)).toBe('slate_roof');
    g.inv.slots.fill(null);
    g.selected = 8; // an empty hand, and it stays empty as the pieces come back into the first slots
    // the wall first (it takes its hits), then the roof with empty hands, then the floor
    for (let i = 0; i < 6 && g.world.getAt(C[0], C[1], 1); i++) g.primary(C[0], C[1]);
    expect(g.inv.count('brick_wall')).toBe(1);
    g.primary(C[0], C[1]);
    expect(g.inv.count('slate_roof')).toBe(1);
    g.primary(C[0], C[1]);
    expect(g.inv.count('plank_block')).toBe(1);
    expect(g.world.getFloor(C[0], C[1], 1)).toBe(null);
    expect(g.world.getFloor(C[0], C[1])).toBe('wood_floor'); // the storey below is untouched
    g.primary(B[0], B[1]); // you cannot pull the floor out from under yourself
    expect(g.world.getFloor(B[0], B[1], 1)).toBe('wood_floor');
    expect(g.player.y).toBeCloseTo(ground + STOREY);
  });

  it('shelters, opens doors, sleeps and wakes upstairs, and survives saving', () => {
    const { g, S, B, C, B2, C2, ground } = site();
    hold(g, 'wood_floor', 4);
    g.shiftBuildLevel(1);
    for (const [fx, fz] of [B, C, B2, C2]) g.secondary(fx, fz, true, EAST);
    climb(g, S);
    g.time = 0.7;
    g.updateStatus();
    expect(g.status).toBe('sheltered');
    hold(g, 'door');
    g.secondary(C[0], C[1], true, EAST);
    expect(g.blocked(C[0] + 0.5, C[1] + 0.5, 0.28, false, 1)).toBe(true);
    g.interact(C[0], C[1]);
    expect(g.world.getAt(C[0], C[1], 1).open).toBe(true);
    expect(g.blocked(C[0] + 0.5, C[1] + 0.5, 0.28, false, 1)).toBe(false);
    hold(g, 'bed');
    g.secondary(B2[0] + 1, B2[1] - 1 === C[1] ? B2[1] : B2[1], true, EAST); // on C2's neighbour row
    const bed = g.player.bed;
    expect(bed.l).toBe(1);
    // a roof may not share a tile with the floor above it, and the top storey takes no stairs
    hold(g, 'tile_roof');
    expect(g.canPlace(B[0], B[1])).toBe(true);
    g.secondary(B[0], B[1], true, EAST);
    hold(g, 'wood_floor');
    g.shiftBuildLevel(1);
    expect(g.buildLevel).toBe(2);
    expect(g.canPlace(B[0], B[1])).toBe(false);

    const again = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(again.world.getFloor(C[0], C[1], 1)).toBe('wood_floor');
    expect(again.world.getAt(C[0], C[1], 1)).toMatchObject({ t: 'door', open: true });
    expect(again.world.getRoof(B[0], B[1], 1)).toBe('tile_roof');
    expect(again.player.bed).toEqual(bed);
    expect(again.playerLevel).toBe(1);

    // a world saved before upper storeys existed loads as it was; nonsense entries are dropped
    const old = JSON.parse(JSON.stringify(g.serialize()));
    delete old.upper;
    const legacy = new Game(old);
    expect(legacy.world.upper.size).toBe(0);
    expect(legacy.world.getFloor(B[0], B[1])).toBe('wood_floor');
    expect(legacy.world.get(S[0], S[1]).t).toBe('stairs');
    const odd = JSON.parse(JSON.stringify(g.serialize()));
    Object.assign(odd.upper, { 'a,b,c': { floor: 'wood_floor' }, '1,2,99': { floor: 'wood_floor' }, '3,4,1': null });
    expect(new Game(odd).world.upper.size).toBe(g.world.upper.size);

    // fainting wakes you beside the bed, on its own storey when there is floor there
    g.faint();
    const wake = [Math.floor(g.player.x), Math.floor(g.player.z)];
    const floored = !!g.world.getFloor(wake[0], wake[1], 1);
    expect(g.player.y).toBeCloseTo(g.ground(g.player.x, g.player.z) + (floored ? STOREY : 0));
    expect(ground).toBe(g.ground(B[0] + 0.5, B[1] + 0.5));
  });

  it('crafts walls and stairs in wood, stone and brick and reads legacy surface pieces', () => {
    for (const [wall, floor, stairs, roof] of [
      ['wood_wall', 'wood_floor', 'stairs', 'roof'], ['stone_wall', 'stone_floor', 'stone_stairs', 'slate_roof'], ['brick_wall', 'brick_floor', 'brick_stairs', 'tile_roof'],
    ]) {
      expect(OBJECTS[wall].block, wall).toBe(true);
      expect(ITEMS[floor].floor, floor).toBe(true);
      expect(OBJECTS[stairs].stairs, stairs).toBe(true);
      expect(ITEMS[roof].roof, roof).toBe(true);
      for (const id of [wall, stairs]) expect(recipeFor(id), id).toBeTruthy();
      for (const id of [floor, roof]) expect(recipeFor(id), id).toBeFalsy();
    }
  });
});
describe('animal goods and enhancing', () => {
  it('names only real items in every drop, cost and trade', () => {
    for (const [kind, drops] of Object.entries(LOOT)) {
      expect(ENEMY_KINDS[kind], kind).toBeTruthy();
      for (const [id] of drops) expect(ITEMS[id], id).toBeTruthy();
    }
    for (const kind of Object.keys(ENEMY_KINDS)) expect(LOOT[kind], kind).toBeTruthy();
    for (const spec of Object.values(WILDLIFE)) for (const [id] of spec.drops) expect(ITEMS[id], id).toBeTruthy();
    for (const e of Object.values(ENHANCEMENTS)) for (const id of Object.keys(e.cost)) expect(ITEMS[id], id).toBeTruthy();
    for (const role of Object.values(ROLES)) for (const [id] of [...role.buys, ...role.sells]) expect(ITEMS[id], id).toBeTruthy();
    // feathers, wool, bone and leather all come from somewhere
    const fromAnimals = new Set(Object.values(WILDLIFE).flatMap((s) => s.drops.map(([id]) => id)));
    for (const id of ['feather', 'fleece', 'bone', 'hide']) expect(fromAnimals.has(id), id).toBe(true);
    expect(recipeFor('leather').shapeless).toEqual(['hide']);
    for (const id of ['leather_cap', 'leather_tunic', 'leather_boots']) expect(recipeFor(id), id).toBeTruthy();
  });

  it('works an enhancement into the weapon in hand, once, for its cost', () => {
    const g = newGame();
    expect(fits('venom', ITEMS.iron_sword)).toBe(true);
    expect(fits('venom', ITEMS.iron_pickaxe)).toBe(false); // weapons only
    expect(fits('lasting', ITEMS.iron_pickaxe)).toBe(true);
    expect(fits('lasting', ITEMS.berries)).toBe(false);
    hold(g, 'iron_sword');
    expect(g.enhance('keen')).toBe(false); // nothing to pay with
    g.inv.add('snapper_fang', 2);
    g.inv.add('leather', 1);
    const plain = g.attackPower;
    expect(g.enhance('keen')).toBe(true);
    expect(g.held.e).toBe('keen');
    expect(g.inv.count('snapper_fang')).toBe(0);
    expect(g.attackPower).toBeCloseTo(plain * 1.25);
    expect(g.enhance('keen')).toBe(false); // already there
    // it travels with the weapon through a save, and a new one replaces it
    const again = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(again.held.e).toBe('keen');
    g.inv.add('feather', 4);
    g.inv.add('fiber', 1);
    expect(g.swingTime).toBeCloseTo(0.32);
    expect(g.enhance('swift')).toBe(true);
    expect(g.swingTime).toBeLessThan(0.25);
    expect(g.attackPower).toBeCloseTo(plain);
  });

  it('poisons, chills and leaves loot', () => {
    const g = newGame();
    g.spawnTimer = g.golemTimer = Infinity;
    g.time = 0.75; // night, so the creature does not burn away
    hold(g, 'stone_sword');
    g.held.e = 'venom';
    const e = g.spawnEnemy(g.player.x + 1, g.player.z, 'brute');
    const hp = e.hp;
    g.attack(e);
    expect(e.poison).toBeGreaterThan(0);
    const after = e.hp;
    for (let i = 0; i < 20; i++) g.updateEnemies(0.1);
    expect(e.hp).toBeLessThan(after - 1.5); // two seconds of venom
    expect(hp).toBeGreaterThan(after);
    g.held.e = 'frost';
    g.attack(e);
    expect(e.slow).toBeGreaterThan(0);
    // a creature under your floor cannot reach you
    const far = g.spawnEnemy(g.player.x + 0.5, g.player.z, 'gloomling');
    g.player.health = 10;
    g.player.y = g.ground(g.player.x, g.player.z) + STOREY;
    far.cool = 0;
    g.updateEnemies(0.05);
    expect(g.player.health).toBe(10);
    // killing one hands over its kind's loot
    let got = 0;
    for (let i = 0; i < 40; i++) {
      const s = g.spawnEnemy(g.player.x + 1, g.player.z, 'spitter');
      s.hp = 0.1;
      g.attack(s);
    }
    got = g.inv.count('venom_sac');
    expect(got).toBeGreaterThan(10);
  });
});

describe('settlements', () => {
  it('puts the same villages and castles in the same places, on level dry ground, away from the start', () => {
    const a = new Worldgen(7), b = new Worldgen(7);
    const near = a.settlementsNear(0, 0, 2500);
    expect(near.filter((s) => s.kind === 'village').length).toBeGreaterThan(5);
    expect(near.filter((s) => s.kind === 'castle').length).toBeGreaterThan(1);
    expect(b.settlementsNear(0, 0, 2500).map((s) => [s.kind, s.x, s.z, s.name])).toEqual(near.map((s) => [s.kind, s.x, s.z, s.name]));
    for (const st of near.slice(0, 12)) {
      expect(Math.hypot(st.x, st.z)).toBeGreaterThanOrEqual(90);
      for (const [dx, dz] of [[0, 0], [st.radius, st.radius], [-st.radius, 0], [3, -st.radius]]) {
        if (a.settlementAt(st.x + dx, st.z + dz) !== st) continue;
        const t = a.tile(st.x + dx, st.z + dz);
        if ((!st.court && st.shape !== 'mountain_merge') || (dx === 0 && dz === 0)) expect(t.h).toBe(st.h);
        expect(t.water || t.lava).toBe(false);
      }
      for (const cell of st.cells.values()) {
        if (cell.obj) expect(OBJECTS[cell.obj.t], cell.obj.t).toBeTruthy();
        if (cell.floor) expect(ITEMS[cell.floor].floor, cell.floor).toBe(true);
        if (cell.roof) expect(ITEMS[roofItem(cell.roof)].roof, cell.roof).toBe(true);
      }
    }
    // the start itself stays as it was
    expect(a.settlementAt(0, 0)).toBe(null);
  });

  it('has houses you can enter, floors that can be lifted for good, and a hoard in each castle', () => {
    const g = newGame();
    const village = g.gen.settlementsNear(0, 0, 3000).find((s) => s.kind === 'village');
    const castle = g.gen.settlementsNear(0, 0, 3000).find((s) => s.kind === 'castle');
    const at = (st, dx, dz) => [st.x + dx, st.z + dz];
    // the square is paved, with the hearth in the middle
    expect(g.world.getFloor(...at(village, 1, 0))).toBe('stone_floor');
    expect(g.world.get(...at(village, 0, 0)).t).toBe('campfire');
    // a door somewhere, shut, that opens with Use and stays open after saving
    const door = [...village.cells].find(([, c]) => c.obj?.t === 'door')[0].split(',').map(Number);
    const [dx, dz] = at(village, door[0], door[1]);
    standAt(g, dx, dz + (door[1] > 0 ? -1 : 1));
    expect(g.blocked(dx + 0.5, dz + 0.5)).toBe(true);
    g.interact(dx, dz);
    expect(g.blocked(dx + 0.5, dz + 0.5)).toBe(false);
    // lifting a paving stone removes it for good
    const [fx, fz] = at(village, 5, 0);
    g.selected = 8;
    g.inv.slots.fill(null);
    g.primary(fx, fz);
    expect(g.world.getFloor(fx, fz)).toBe(null);
    const again = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(again.world.getFloor(fx, fz)).toBe(null);
    expect(again.world.get(dx, dz).open).toBe(true);
    expect(again.world.getFloor(...at(village, 1, 0))).toBe('stone_floor');
    // the castle's hoard pays out once
    const [hx, hz] = at(castle, 0, -8);
    expect(g.world.get(hx, hz).t).toBe('royal_hoard');
    standAt(g, hx, hz + 1);
    g.interact(hx, hz);
    expect(g.inv.count('coin')).toBeGreaterThanOrEqual(12);
    expect(g.world.get(hx, hz)).toBe(null);
  });

  it('is lived in: villagers who buy and sell for coins', () => {
    const g = newGame();
    const village = g.gen.settlementsNear(0, 0, 3000).find((s) => s.kind === 'village');
    const people = villagersOf(village, g.seed), traders = people.filter((v) => !v.guard);
    expect(traders.length).toBeGreaterThanOrEqual(2);
    expect(new Set(traders.map((v) => v.role)).size).toBe(traders.length); // each has their own trade
    // and eight militia: two stand watch on the square, two walk the streets, four keep its gates
    expect(people.length - traders.length).toBe(8);
    expect(people.filter((v) => v.patrol)).toHaveLength(2);
    expect(people.filter((v) => v.gate)).toHaveLength(4);
    expect(villagersOf(village, g.seed).map((v) => [v.name, v.role])).toEqual(people.map((v) => [v.name, v.role]));
    standAt(g, village.x + 1, village.z + 2);
    g.villagers.tick(0.1);
    expect(g.villagers.list.length).toBe(people.length);
    const v = g.villagers.list.find((x) => !x.guard);
    expect(g.villagers.near(6)).toBeTruthy();
    const role = ROLES[v.role], [want, n, pay] = role.buys[0], [item, count, price] = role.sells[0];
    expect(g.villagers.trade(v, 'buy', 0)).toBe(false); // nothing to sell yet
    g.inv.add(want, n * 5);
    for (let i = 0; i < 5; i++) expect(g.villagers.trade(v, 'buy', 0)).toBe(true);
    expect(g.inv.count('coin')).toBe(pay * 5);
    expect(g.inv.count(want)).toBe(0);
    const before = g.inv.count(item);
    expect(g.villagers.trade(v, 'sell', 0)).toBe(pay * 5 >= price);
    if (pay * 5 >= price) expect(g.inv.count(item)).toBe(before + count);
    // walking away (somewhere with no settlement or port for hundreds of tiles), they are forgotten;
    // they are not part of the save
    let away = null;
    for (let d = 400; d < 5000 && !away; d += 200) {
      for (const [x, z] of [[village.x + d, village.z], [village.x - d, village.z], [village.x, village.z + d], [village.x, village.z - d]]) {
        if (!away && !g.gen.settlementsNear(x, z, 400).length && !g.gen.portsNear(x, z, 400).length) away = [x, z];
      }
    }
    standAt(g, ...away);
    g.villagers.scan = 0;
    g.villagers.tick(0.1);
    expect(g.villagers.list.length).toBe(0);
  });

  it('goes about the village by the clock: off to work by day, home to bed at night, never through a wall', () => {
    const g = newGame();
    const village = g.gen.settlementsNear(0, 0, 3000).find((s) => s.kind === 'village');
    standAt(g, village.x + 30, village.z + 30); // near enough to keep them in mind, too far to stop them for a word
    g.time = 0.1; // mid-morning
    g.villagers.tick(0.1);
    const folk = g.villagers.list.filter((v) => v.place === village.key && v.day);
    expect(folk.length).toBeGreaterThan(1);
    const start = folk.map((v) => [v.x, v.z]);
    const watch = g.villagers.list.filter((v) => v.place === village.key && v.patrol), beats = watch.map(() => new Set());
    for (let i = 0; i < 300; i++) {
      g.villagers.tick(0.1);
      watch.forEach((v, k) => beats[k].add(Math.floor(v.x) + ',' + Math.floor(v.z)));
    }
    expect(folk.some((v, k) => Math.hypot(v.x - start[k][0], v.z - start[k][1]) > 3)).toBe(true); // they left the square
    for (const tiles of beats) expect(tiles.size).toBeGreaterThan(10); // the watch walk their rounds
    expect(folk.every((v) => !g.blocked(v.x, v.z, 0.2, true, v.y))).toBe(true);
    // night: each walks home and goes to bed
    g.time = 0.6;
    for (let i = 0; i < 900; i++) g.villagers.tick(0.1);
    const abed = folk.filter((v) => v.day.bed);
    expect(abed.length).toBe(folk.length);
    for (const v of abed) {
      expect(Math.hypot(v.x - v.day.bed.x - 0.5, v.z - v.day.bed.z - 0.5)).toBeLessThan(1.6);
      expect(v.asleep).toBe(true);
      expect(g.villagers.storeyOf(v)).toBe(v.day.bed.level ?? 0); // up the stairs to it, where it is upstairs
    }
    expect(abed.some((v) => g.villagers.storeyOf(v) > 0)).toBe(true);
    // and they shut the doors behind them
    for (const [key, cell] of village.cells) {
      if (cell.obj?.t !== 'door') continue;
      const [dx, dz] = key.split(',').map(Number);
      expect(g.world.get(village.x + dx, village.z + dz)?.open).not.toBe(true);
    }
  });
});

describe('building help', () => {
  it('says why a piece will not go where it is aimed', () => {
    const g = newGame();
    const [x, z] = clearing(g, 4);
    standAt(g, x + 1, z + 1);
    hold(g, 'wood_wall', 3);
    expect(g.placeProblem(x + 2, z + 1)).toBe(null);
    expect(g.placeProblem(x + 1, z + 1)).toMatch(/standing/);
    expect(g.placeProblem(x + 40, z + 1)).toMatch(/Too far/);
    g.secondary(x + 2, z + 1, true);
    expect(g.placeProblem(x + 2, z + 1)).toMatch(/Clear the tile/);
    hold(g, 'wood_floor', 3);
    g.shiftBuildLevel(1);
    expect(g.placeProblem(x + 3, z + 3)).toMatch(/against a block/);
    expect(g.placeProblem(x + 2, z + 1)).toBe(null); // over the wall
    hold(g, 'berries');
    expect(g.placeProblem(x + 2, z + 2)).toBe(null); // not a building piece: nothing to say
  });

  it('hurts after a long fall but not a short one', () => {
    const g = newGame();
    const land = (height) => {
      g.player.health = 10;
      Object.assign(g.player, { y: g.ground(g.player.x, g.player.z) + height, vy: 0 });
      for (let i = 0; i < 400; i++) g.physics(0.01, false);
      return g.player.health;
    };
    expect(land(STOREY * 2)).toBe(10);
    expect(land(8)).toBeLessThan(10);
    expect(land(60)).toBeGreaterThanOrEqual(6); // even a cliff is not a death sentence
  });
});
describe('mythical creatures and the journal', () => {
  it('keeps three mythical creatures in every biome, each with a body, a page and loot that exists', () => {
    expect(Object.keys(MYTHICS_OF).sort()).toEqual(Object.keys(BIOMES).sort());
    for (const [biome, kinds] of Object.entries(MYTHICS_OF)) {
      expect(kinds.length).toBe(3);
      for (const kind of kinds) {
        const spec = ENEMY_KINDS[kind];
        expect(spec.mythic && spec.biome === biome).toBe(true);
        expect(!!spec.sea).toBe(biome === 'ocean');
        expect(ENHANCEMENTS[spec.weak] && ENHANCEMENTS[spec.resist] && spec.weak !== spec.resist).toBeTruthy();
        expect(LORE[kind].name && LORE[kind].strong && LORE[kind].text).toBeTruthy();
        expect(ENEMY_RIGS[kind].parts.length).toBeGreaterThan(1);
        expect(LOOT[kind].every(([item]) => ITEMS[item])).toBe(true);
      }
    }
    // every creature, common or rare, has a page and a weakness
    for (const kind of Object.keys(ENEMY_KINDS)) expect(LORE[kind] && ENEMY_KINDS[kind].weak).toBeTruthy();
    // names are unique, save the true Titan (a story kind), which shares its name with the roaming one
    expect(new Set(Object.entries(LORE).filter(([k]) => !ENEMY_KINDS[k]?.story).map(([, l]) => l.name)).size).toBe(Object.keys(ENEMY_KINDS).filter((k) => !ENEMY_KINDS[k].story).length);
  });

  it('keeps them to their territories: none comes out at random, by day or by night', () => {
    const g = newGame();
    g.spawnTimer = g.golemTimer = Infinity;
    for (const [day, time] of [[3, 0.2], [5, 0.7], [9, 0.3]]) {
      g.day = day;
      g.time = time;
      for (let i = 0; i < 600; i++) g.updateEnemies(1 / 30);
    }
    expect(g.enemies.filter((x) => ENEMY_KINDS[x.kind].mythic)).toEqual([]);
    expect(g.trySpawnMythic).toBeUndefined();
  });

  it('writes up creatures met and slain, things held and places walked, and keeps them in the save', () => {
    const g = newGame(), p = g.player;
    g.spawnTimer = Infinity;
    g.time = 0.7;
    expect(g.journal.seen.size).toBe(0);
    const far = g.spawnEnemy(p.x + 30, p.z, 'brute');
    g.updateEnemies(1 / 30);
    expect(g.journal.seen.has('brute')).toBe(false); // too far off to make out
    g.removeEnemy(far);
    const e = g.spawnEnemy(p.x + 3, p.z, 'gloomling');
    g.updateEnemies(1 / 30);
    expect(g.journal.seen.has('gloomling')).toBe(true);
    expect([...g.journal.places]).toEqual([g.gen.tile(Math.floor(p.x), Math.floor(p.z)).biome]);
    hold(g, 'iron_sword');
    g.attack(e);
    expect(g.journal.slain.gloomling).toBe(1);
    g.give('pearl', 1);
    g.emit('inv');
    expect(g.journal.items.has('pearl') && g.journal.items.has('iron_sword')).toBe(true);
    const again = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect([...again.journal.seen]).toEqual(['gloomling']);
    expect(again.journal.slain).toEqual({ gloomling: 1 });
    expect(again.journal.items.has('pearl')).toBe(true);
    expect(again.journal.places.size).toBe(1);
    expect(new Game({ seed: 1 }).journal.seen.size).toBe(0); // a save from before the journal opens a blank one
  });

  it('writes up an animal once it has been seen up close', () => {
    const g = newGame(), p = g.player;
    g.spawnTimer = g.golemTimer = g.mythicTimer = Infinity;
    g.wildlife.list.length = 0;
    g.wildlife.spawn('fox', p.x + 30, p.z);
    g.journalScan = 0;
    g.updateEnemies(1 / 30);
    expect(g.journal.seen.has('fox')).toBe(false);
    g.wildlife.spawn('deer', p.x + 4, p.z);
    g.journalScan = 0;
    g.updateEnemies(1 / 30);
    expect([...g.journal.seen]).toEqual(['deer']);
    expect(Object.keys(WILDLIFE).every((kind) => !ENEMY_KINDS[kind])).toBe(true); // one logbook, no name used twice
    // one brought down is counted, and is written up even if it was never seen first
    const hen = g.wildlife.spawn('hen', p.x + 1, p.z);
    hold(g, 'iron_sword');
    expect(g.journal.slain.hen).toBe(undefined);
    while (g.wildlife.list.includes(hen)) g.wildlife.hit(hen);
    expect(g.journal.slain).toEqual({ hen: 1 });
    expect(g.journal.seen.has('hen')).toBe(true);
    expect(new Game(JSON.parse(JSON.stringify(g.serialize()))).journal.slain).toEqual({ hen: 1 });
    const models = buildModels();
    for (const id of [...Object.keys(WILDLIFE), 'icon_chronicle', 'icon_bag']) expect(models.get(id).pos.length).toBeGreaterThan(0);
  });

  it('gives a big creature a wide body: it keeps clear of trees and goes round a gap too narrow for it', () => {
    expect(bodyOf('gloomling')).toBeCloseTo(0.3);
    expect(bodyOf('troll')).toBeGreaterThan(0.5);
    expect(bodyOf('dragon')).toBeGreaterThan(1);
    expect(bodyOf('leviathan')).toBeLessThanOrEqual(1.4);
    const g = newGame();
    // a field to work in: fifteen tiles square of dry, nearly level ground, swept bare
    const field = () => {
      for (let r = 8; r < 400; r += 3) for (let cz = -r; cz <= r; cz += 3) for (let cx = -r; cx <= r; cx += 3) {
        if (Math.max(Math.abs(cx), Math.abs(cz)) !== r) continue;
        const h = g.gen.tile(cx, cz).h;
        let ok = true;
        for (let dz = -7; dz <= 7 && ok; dz++) for (let dx = -7; dx <= 7 && ok; dx++) {
          const t = g.gen.tile(cx + dx, cz + dz);
          ok = !t.water && !t.lava && !t.slabs && Math.abs(t.h - h) <= 0.5 && !g.gen.settlementAt(cx + dx, cz + dz);
        }
        if (ok) return [cx, cz];
      }
      throw new Error('no field');
    };
    const [x, z] = field();
    for (let dz = -7; dz <= 7; dz++) for (let dx = -7; dx <= 7; dx++) g.world.remove(x + dx, z + dz);
    g.spawnTimer = g.golemTimer = g.mythicTimer = Infinity;
    g.time = 0.2;
    // one tree: a gloomling can stand a tile from it, a dragon cannot, and neither can stand in it
    g.world.set(x, z, { t: 'tree_oak' });
    expect(g.enemyCanStand(x + 0.5, z + 0.5)).toBe(false);
    expect(g.enemyCanStand(x + 1.5, z + 0.5)).toBe(true);
    expect(g.enemyCanStand(x + 1.5, z + 0.5, bodyOf('dragon'))).toBe(false);
    expect(g.enemyCanStand(x + 3.5, z + 0.5, bodyOf('dragon'))).toBe(true);
    g.world.remove(x, z);
    // a wall with a one-tile gap between the player and the creature
    for (let dz = -6; dz <= 6; dz++) if (dz) g.world.set(x, z + dz, { t: 'stone_wall', placed: true });
    standAt(g, x - 4, z);
    const small = g.spawnEnemy(x + 4.5, z + 0.5, 'golem');
    for (let i = 0; i < 30 * 6; i++) g.updateEnemies(1 / 30);
    expect(small.x).toBeLessThan(x); // straight through the gap
    g.removeEnemy(small);
    g.player.health = 10;
    const big = g.spawnEnemy(x + 4.5, z + 0.5, 'troll');
    let through = false;
    for (let i = 0; i < 30 * 6; i++) {
      g.updateEnemies(1 / 30);
      if (Math.abs(big.x - x - 0.5) < 0.5 && Math.abs(big.z - z - 0.5) < 1) through = true;
      // wherever it is, it is never pressed into the wall
      expect(g.blocked(big.x, big.z, bodyOf('troll') - 0.02, true)).toBe(false);
    }
    expect(through).toBe(false);
  });

  it('makes a weakness count: the right edge does half as much again, the wrong one half', () => {
    const g = newGame(), p = g.player;
    const blow = (edge) => {
      g.inv.slots[0] = { id: 'iron_sword', n: 1, ...(edge ? { e: edge } : {}) };
      g.selected = 0;
      const e = g.spawnEnemy(p.x + 1, p.z, 'troll'), power = g.attackPower;
      g.attack(e);
      g.removeEnemy(e);
      return (ENEMY_KINDS.troll.hp - e.hp) / power;
    };
    expect(blow(null)).toBeCloseTo(1);
    expect(blow(ENEMY_KINDS.troll.weak)).toBeCloseTo(1.5);
    expect(blow(ENEMY_KINDS.troll.resist)).toBeCloseTo(0.5);
    expect(blow('keen')).toBeCloseTo(1);
  });

  it('has each creature throw its own kind of shot: fire in a fan, lightning fastest, all of it able to land', () => {
    for (const [kind, spec] of Object.entries(ENEMY_KINDS)) expect(!!spec.shot).toBe(!!spec.ranged);
    const g = newGame(), p = g.player;
    g.spawnTimer = g.golemTimer = Infinity;
    g.mythicTimer = Infinity;
    g.time = 0.7; // night, so the spitter hunts too
    const volley = (kind) => {
      g.projectiles.length = 0;
      const e = g.spawnEnemy(p.x + 6, p.z, kind);
      e.cool = 0;
      g.updateEnemies(1 / 30);
      g.removeEnemy(e);
      return [...g.projectiles];
    };
    const spit = volley('spitter'), fire = volley('dragon'), bolt = volley('thunderbird');
    expect(spit.map((s) => s.shot)).toEqual(['spit']);
    expect(fire.map((s) => s.shot)).toEqual(['fire', 'fire', 'fire']);
    expect(new Set(fire.map((s) => Math.atan2(s.vz, s.vx).toFixed(2))).size).toBe(3); // spread in a fan
    expect(fire[0].damage).toBe(ENEMY_KINDS.dragon.damage / 2);
    expect(bolt[0].shot).toBe('bolt');
    expect(Math.hypot(bolt[0].vx, bolt[0].vz)).toBeGreaterThan(Math.hypot(fire[1].vx, fire[1].vz) * 1.5);
    // breathed from high up on a big creature, and it still comes down onto the player
    expect(fire[1].y).toBeGreaterThan(p.y + 3);
    g.projectiles.length = 0;
    g.projectiles.push(fire[1]);
    g.player.health = 10;
    for (let i = 0; i < 90 && g.projectiles.length; i++) g.updateProjectiles(1 / 30);
    expect(g.player.health).toBeLessThan(10);
  });

  it('posts militia in a village, two on watch and two on patrol, who run down and kill what raids it', () => {
    const g = newGame();
    const village = g.gen.settlementsNear(0, 0, 3000).find((s) => s.kind === 'village');
    standAt(g, village.x + 1, village.z + 2);
    g.villagers.tick(0.1);
    const militia = g.villagers.list.filter((v) => v.guard && v.place === village.key);
    expect(militia.length).toBe(8);
    expect(militia.filter((v) => v.gate)).toHaveLength(4);
    expect(militia.filter((v) => v.patrol)).toHaveLength(2);
    expect(g.villagers.preyNear({ x: militia[0].x, z: militia[0].z }, 0.5)).toBe(militia[0]); // the armed are fair game too
    const foe = g.spawnEnemy(militia[0].x + 5, militia[0].z + 1, 'brute'), xp = g.progress.xp;
    for (let i = 0; i < 600 && g.enemies.includes(foe); i++) g.villagers.tick(0.1);
    expect(g.enemies.includes(foe)).toBe(false);
    expect(g.progress.xp).toBe(xp); // their kill, not the player's
  });

  it('walks on past the player, stops only to talk, and comes to help when a creature strikes the player there', () => {
    const g = newGame();
    const village = g.gen.settlementsNear(0, 0, 3000).find((s) => s.kind === 'village');
    standAt(g, village.x + 1, village.z + 2);
    g.time = 0.1;
    g.villagers.tick(0.1);
    let v = null;
    for (let i = 0; i < 200 && !v; i++) {
      g.villagers.tick(0.1);
      v = g.villagers.list.find((u) => u.place === village.key && u.day && u.path?.length >= 4);
    }
    // the player right beside them: they carry on
    Object.assign(g.player, { x: v.x + 0.8, z: v.z });
    const at = [v.x, v.z];
    for (let i = 0; i < 10; i++) g.villagers.tick(0.1);
    expect(Math.hypot(v.x - at[0], v.z - at[1])).toBeGreaterThan(0.5);
    // in a conversation, they stand and face the player
    g.villagers.talking = v;
    const still = [v.x, v.z];
    for (let i = 0; i < 20; i++) g.villagers.tick(0.1);
    expect([v.x, v.z]).toEqual(still);
    g.villagers.talking = null;
    // a creature strikes the player in the village: the watch, and those with a weapon to hand, come
    standAt(g, village.x + 1, village.z + 2);
    g.time = 0.7;
    g.spawnTimer = Infinity;
    const foe = g.spawnEnemy(g.player.x + 1.5, g.player.z, 'brute'), xp = g.progress.xp;
    g.hurt(1, foe);
    const helpers = g.villagers.list.filter((u) => u.rally === foe);
    expect(helpers.some((u) => u.guard)).toBe(true);
    expect(helpers.every((u) => u.guard || ['hunter', 'smith', 'carpenter', 'farmer', 'mechanic'].includes(u.role))).toBe(true);
    expect(g.villagers.list.some((u) => u.place === village.key && ['cook', 'tailor', 'trader'].includes(u.role) && u.rally)).toBe(false);
    for (let i = 0; i < 30 * 30 && g.enemies.includes(foe); i++) g.villagers.tick(1 / 30);
    expect(g.enemies.includes(foe)).toBe(false);
    expect(g.progress.xp).toBe(xp); // their kill, not the player's
  });

  it('fights back when the player strikes one of them, with the guards who see it, and calms down after', () => {
    const g = newGame();
    const village = g.gen.settlementsNear(0, 0, 3000).find((s) => s.kind === 'village');
    standAt(g, village.x + 1, village.z + 2);
    g.time = 0.1;
    g.spawnTimer = Infinity;
    g.villagers.tick(0.1);
    const v = g.villagers.list.find((u) => u.place === village.key && u.day && u.role !== 'hunter');
    standAt(g, v.x + 1, v.z);
    expect(meleeFoe(g, { px: v.x, pz: v.z })?.soldier).toBe(v); // picked out under the cursor
    expect(meleeFoe(g, null, 0)).toBe(null); // but never swung at by chance
    const health = g.player.health;
    g.strikeSoldier(v);
    expect(v.angry).toBeGreaterThan(0);
    expect(g.villagers.list.some((u) => u.guard && u.place === village.key && u.angry > 0)).toBe(true);
    expect(g.law.hostile(v)).toBe(true);
    for (let i = 0; i < 30 * 5 && g.player.health >= health; i++) g.villagers.tick(1 / 30);
    expect(g.player.health).toBeLessThan(health); // they hit back
    // well away from them, they let it go
    g.player.x += 60;
    g.villagers.tick(0.1);
    expect(g.villagers.list.filter((u) => u.place === village.key).every((u) => !(u.angry > 0))).toBe(true);
  });

  it('sets creatures on soldiers as well as villagers: the watch take wounds and fall back, those abed are safe', () => {
    const g = newGame();
    const village = g.gen.settlementsNear(0, 0, 3000).find((s) => s.kind === 'village');
    standAt(g, village.x + 1, village.z + 2);
    g.villagers.tick(0.1);
    const guard = g.villagers.list.find((v) => v.guard && v.place === village.key);
    const sleeper = g.villagers.list.find((v) => v.day && v.place === village.key);
    g.player.x = village.x + 30.5; // well off: the creature has only the village to go for
    g.spawnTimer = g.golemTimer = Infinity; // and no golem down from the hills fells the player meanwhile
    g.time = 0.7;
    const foe = g.spawnEnemy(guard.x + 1.5, guard.z, 'brute');
    Object.assign(sleeper, { x: foe.x, z: foe.z + 0.5, asleep: true });
    expect(g.villagers.preyNear(foe, 30)).not.toBe(sleeper); // tucked up indoors, out of its reach
    // a creature's spit lands on a soldier as on anyone
    const hp = guard.hp;
    g.projectiles.push({ x: guard.x, z: guard.z, y: guard.y + 0.7, vx: 0, vz: 0, vy: 0, life: 1, damage: 1, shot: 'spit', src: 'gloomling', big: 1 });
    g.updateProjectiles(0.01);
    expect(guard.hp).toBe(hp - 1);
    // the two fight it out; a creature too tough for them wounds the guard, who falls back till morning
    g.villagers.list = [guard];
    for (let i = 0; i < 30 * 90 && !g.villagers.down.has(guard.id); i++) {
      g.villagers.tick(1 / 30);
      g.updateEnemies(1 / 30);
      foe.hp = 999;
    }
    expect(g.villagers.down.get(guard.id)).toBe(g.day + 1);
    expect(g.villagers.list.includes(guard)).toBe(false);
  });
});

describe('castle starts, guards and digging', () => {
  it('starts a new world in safe open wilderness, never at a settlement', { timeout: 30000 }, () => { // four whole random worlds
    const lowland = new Set(['meadow', 'autumn', 'blossom', 'pine']);
    for (let i = 0; i < 4; i++) {
      const g = new Game(null), { x, z } = g.player.spawn;
      const t = g.gen.tile(x, z);
      expect(g.gen.settlementAt(x, z)).toBeFalsy();
      expect(t.water || t.lava || t.land).toBeFalsy();
      expect(lowland.has(t.biome)).toBe(true);
    }
  });

  it('wakes a legacy save without checkpoints beside its bed, or at the start', () => {
    const g = newGame(), p = g.player;
    const x = Math.floor(p.x), z = Math.floor(p.z);
    g.world.set(x + 3, z, { t: 'bed', placed: true });
    p.bed = { x: x + 3, z };
    const save = JSON.parse(JSON.stringify(g.serialize()));
    delete save.player.checkpoints;
    delete save.player.checkpointOrder;
    const old = new Game(save);
    expect(old.player.checkpoints).toEqual({});
    expect(old.wakeCheckpoint()).toMatchObject({ kind: 'sleep', x: x + 3, z: z + 1 });
    old.world.remove(x + 3, z);
    old.player.bed = null;
    expect(old.wakeCheckpoint().kind).toBe('start');

    // malformed records are dropped rather than trusted
    save.player.checkpoints = { camp: { x: NaN, z: 2, order: 9 }, bogus: { x: 1, z: 1, order: 4 }, morning: null };
    save.player.checkpointOrder = 'nope';
    const bad = new Game(save);
    expect(bad.player.checkpoints).toEqual({});
    expect(bad.player.checkpointOrder).toBe(0);
  });

  it('posts guards in a castle, who trade and strike down creatures', () => {
    const g = new Game(null), { x, z } = g.player.spawn;
    const castle = g.gen.settlementsNear(x, z, 2400).find((st) => st.kind === 'castle');
    g.player.x = castle.x + 0.5;
    g.player.z = castle.z + 5.5;
    g.villagers.tick(0.1);
    const guards = g.villagers.list.filter((v) => v.guard && !v.archer); // the archers on the walls are tested in castle-defences
    expect(guards.length).toBe(garrisonPosts(castle).length);
    expect(guards.every((v) => v.role === 'guard' && v.village === castle.name)).toBe(true);
    g.inv.add('coin', 40);
    expect(g.villagers.trade(guards[0], 'sell', 0)).toBe(true);
    expect(g.inv.count('iron_sword')).toBe(1);
    const foe = g.spawnEnemy(guards[0].x + 1, guards[0].z);
    const kills = g.goals.toJSON(), xp = g.progress.xp;
    for (let i = 0; i < 200 && g.enemies.includes(foe); i++) g.villagers.tick(0.1);
    expect(g.enemies.includes(foe)).toBe(false);
    expect(g.progress.xp).toBe(xp); // a guard's kill is not the player's
    expect(g.goals.toJSON()).toEqual(kills);
  });

  it('keeps creatures out of a castle, and its towers shoot down those that come near', () => {
    const g = new Game(null), { x, z } = g.player.spawn;
    const castle = g.gen.settlementsNear(x, z, 2400).find((st) => st.kind === 'castle');
    const cx = castle.x + castle.court.dx, cz = castle.z + castle.court.dz;
    const gz = castle.court.gateOffsetZ;
    // nowhere inside the walls will hold a creature, so none spawns or walks there
    for (const [dx, dz] of [[0, 0], [10, 30], [-40, -40], [0, gz]]) expect(g.enemyCanStand(cx + dx + 0.5, cz + dz + 0.5)).toBe(false);
    // out beyond the south gate cannon towers, far enough past the cliff lip for clear parapet line-of-sight
    const tx = cx + 6, tz = cz + gz - 2;
    g.player.x = tx + 2;
    g.player.z = tz + 26;
    const foe = g.spawnEnemy(tx + 2, tz + 22, 'brute'), xp = g.progress.xp, kills = g.goals.toJSON();
    let loosed = 0;
    g.on((type) => { if (type === 'bolt' || type === 'cannon') loosed++; }); // a ballista's bolt or a cannon's ball
    for (let i = 0; i < 400 && g.enemies.includes(foe); i++) g.updateDefences(0.05);
    expect(loosed).toBeGreaterThan(1);
    expect(g.enemies.includes(foe)).toBe(false);
    expect(g.progress.xp).toBe(xp); // a tower's kill is not the player's
    expect(g.goals.toJSON()).toEqual(kills);
    for (let i = 0; i < 20; i++) g.updateDefences(0.05);
    expect(g.bolts.length).toBe(0);
    // far from any castle the towers have nothing to say
    const stray = g.spawnEnemy(cx + 320.5, cz + 320.5, 'brute');
    for (let i = 0; i < 100; i++) g.updateDefences(0.05);
    expect(stray.hp).toBe(ENEMY_KINDS.brute.hp);
  });

  it('lets creatures raid a village: its people run, are hurt, and are back in the morning', () => {
    const g = newGame();
    const village = g.gen.settlementsNear(0, 0, 3000).find((s) => s.kind === 'village');
    standAt(g, village.x + 1, village.z + 2);
    g.villagers.tick(0.1);
    const first = g.villagers.list[0], homes = new Map(g.villagers.list.map((x) => [x.id, { x: x.x, z: x.z }]));
    // the player stands well off, so the creature has only the village to go for
    g.player.x = village.x + 24.5;
    g.spawnTimer = Infinity;
    g.time = 0.7;
    const foe = g.spawnEnemy(first.x + 3, first.z, 'frostprowler');
    foe.cool = 0;
    expect(g.villagers.preyNear(foe, Math.hypot(g.player.x - foe.x, g.player.z - foe.z))).toBeTruthy();
    expect(g.villagers.preyNear(foe, 0)).toBe(null); // with the player nearer still, it goes for the player
    const health = g.player.health, people = [...g.villagers.list];
    for (let i = 0; i < 30 * 90 && !g.villagers.down.size; i++) {
      g.villagers.tick(1 / 30);
      g.updateEnemies(1 / 30);
      foe.hp = 12; // keep it in the fight
    }
    const [id] = [...g.villagers.down.keys()], v = people.find((x) => x.id === id);
    expect(Math.hypot(v.x - homes.get(id).x, v.z - homes.get(id).z)).toBeGreaterThan(0.5); // ran from it
    expect(g.villagers.list.includes(v)).toBe(false);
    expect(g.villagers.down.get(id)).toBe(g.day + 1);
    expect(g.player.health).toBe(health);
    // still indoors for the rest of the night, and out again once the next day has come
    g.removeEnemy(foe);
    g.villagers.scan = 0;
    g.villagers.tick(0.1);
    expect(g.villagers.list.some((x) => x.id === id)).toBe(false);
    g.day++;
    g.time = 0.2;
    g.villagers.scan = 0;
    g.villagers.tick(0.1);
    expect(g.villagers.list.find((x) => x.id === id).hp).toBeGreaterThan(0);
    expect(g.villagers.down.size).toBe(0);
  });

  it('digs the ground down with a shovel and builds it back up with dirt', () => {
    const g = new Game({ seed: 1 }), p = g.player;
    let tx = 0, tz = 0;
    // a bare, dry tile beside the player
    search: for (tz = -3; tz <= 3; tz++) for (tx = -3; tx <= 3; tx++) {
      const t = g.gen.tile(tx, tz);
      if (!t.water && !g.world.get(tx, tz) && t.h > 1 && (tx || tz)) break search;
    }
    p.x = tx + 1.5;
    p.z = tz + 0.5;
    const before = g.gen.tile(tx, tz).h;
    g.inv.slots[0] = { id: 'shovel', n: 1 };
    g.selected = 0;
    let ground = 0;
    g.world.onChange((x, z, isGround) => { if (isGround) ground++; });
    // one blow of the shovel takes the turf and the earth under it: a piece one tile tall
    const top = { x: tx, z: tz, y: before - 0.5, face: 'top', ox: tx, oz: tz, oy: before };
    g.primary(tx, tz, top);
    expect(g.gen.tile(tx, tz).h).toBe(before - 1);
    expect(g.ground(tx + 0.5, tz + 0.5)).toBe(before - 1);
    expect(g.inv.count('dirt')).toBe(2);
    expect(g.inv.slots[0].d).toBe(149);
    expect(ground).toBe(1);
    // it survives a save
    const copy = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(copy.gen.tile(tx, tz).h).toBe(before - 1);
    // dirt puts it back, half a tile at a time
    g.selected = g.inv.slots.findIndex((s) => s?.id === 'dirt');
    g.secondary(tx, tz, true, 0, { x: tx, z: tz, y: before - 1.5, face: 'top', ox: tx, oz: tz, oy: before - 1 });
    g.secondary(tx, tz, true, 0, { x: tx, z: tz, y: before - 1, face: 'top', ox: tx, oz: tz, oy: before - 0.5 });
    expect(g.gen.tile(tx, tz).h).toBe(before);
    expect(g.inv.count('dirt')).toBe(0);
    expect(g.serialize().dug).toBeUndefined();
  });
});

describe('a castle worth the name', () => {
  const castleOf = (g) => g.gen.settlementsNear(g.player.spawn.x, g.player.spawn.z, 2400).find((st) => st.kind === 'castle');

  it('stands tall: a gatehouse fifteen tiles high, round towers, wall-walks and a keep', { timeout: 30000 }, () => {
    const g = newGame(), w = g.world, c = g.gen.settlementsNear(0, 0, 3000).find((s) => s.kind === 'castle');
    const cx = c.x + c.court.dx, cz = c.z + c.court.dz, gz = cz + c.court.gateOffsetZ;
    // the outer gatehouse: a passage three storeys high to the spring of its arch, the crest under the
    // teeth, and the teeth on storey 10, fifteen tiles up
    for (let l = 0; l <= 2; l++) expect(w.getAt(cx, gz, l)).toBeNull();
    expect(w.getAt(cx, gz, 3).t).toBe('great_arch');
    expect(w.getAt(cx, gz - 1, 3).t).toBe('portcullis');
    expect(w.getAt(cx, gz, 9).t).toBe('crest_wall');
    expect(w.getAt(cx - 2, gz, 10).t).toBe('battlement');
    expect(10 * STOREY).toBe(15);
    // an outer bastion tower stands eleven storeys, open on top to fight from
    const [tdx, tdz] = c.court.outerTowers[0];
    expect(w.getAt(cx + tdx, cz + tdz, 10).t).toMatch(/ballista_mount|cannon_mount/);
    expect(w.getAt(cx + tdx + 3, cz + tdz, 10).t).toBe('battlement');
    // the outer wall: six storeys, teeth on the seventh and a walk behind them
    const hasWalk = [...c.cells.entries()].some(([, cell]) => cell.up?.[5]?.obj && cell.up?.[6]?.obj?.t === 'battlement');
    expect(hasWalk).toBe(true);
    // the citadel stands over its town: towers under spires/peaks at its corners, a paved walk on storey 9
    expect(w.getRoof(c.x + 12, c.z + 12, 14)).toMatch(/^(spire|castle_peak).*_2$/);
    expect(w.getAt(c.x + 6, c.z - 13, 9).t).toBe('battlement');
    expect(w.getFloor(c.x + 6, c.z - 12, 9)).toBe('paving');
    // the keep, of whichever design, has floors upstairs, and a lookout high up under a roof
    expect(w.getFloor(c.x + 4, c.z - 6, 1)).toBe('wood_floor');
    const [lx, lz, ll] = castleLookout(c);
    expect(ll).toBeGreaterThanOrEqual(14);
    expect(ll).toBeLessThanOrEqual(TOP_LEVEL);
    expect(w.getAt(c.x + lx, c.z + lz, ll).t).toBe('chart_table');
    expect(w.getRoof(c.x + lx, c.z + lz, ll)).toBeTruthy();
  });

  it('lifts an older save with its keep floor and preserves edits after a second load', () => {
    const g = newGame(), c = g.gen.settlementsNear(0, 0, 3000).find(s => s.kind === 'castle');
    const save = g.serialize();
    delete save.cliffCastles;
    Object.assign(save.player, { x: c.x + 0.5, z: c.z - 6.5, y: g.gen.natural(c.x, c.z).h + 2 * STOREY });
    save.world[c.x + ',' + (c.z - 8)] = { t: 'empty' };
    const loaded = new Game(save);
    expect(loaded.player.y).toBe(c.h + 2 * STOREY);
    expect(loaded.world.get(c.x, c.z - 8)).toBeNull();
    expect(new Game(JSON.parse(JSON.stringify(loaded.serialize()))).player.y).toBe(loaded.player.y);
  });

  it('walks from the foot of the cliff up the twenty broad steps and through the outer gate', () => {
    const g = newGame();
    const c = g.gen.settlementsNear(0, 0, 3000).find(s => s.kind === 'castle' && s.shape !== 'mountain_merge');
    const cx = c.x + c.court.dx, cz = c.z + c.court.dz, gz = cz + c.court.gateOffsetZ;
    expect(g.world.get(cx - 2, gz)?.placed).toBe(true);
    expect(g.world.get(cx + 2, gz)?.placed).toBe(true);
    standAt(g, c.foot.x, c.foot.z);
    const low = g.player.y;
    for (let i = 0; i < 420; i++) {
      g.move(-0.05, 0);
      g.physics(0.016, false);
    }
    expect(g.player.x).toBeCloseTo(cx + 0.5);
    expect(g.player.y - low).toBeCloseTo(15);
    for (let i = 0; i < 120; i++) {
      g.move(0, -0.05);
      g.physics(0.016, false);
    }
    expect(g.player.z).toBeLessThan(gz);
    expect(g.player.y).toBe(c.h - c.court.innerFlights * STOREY / 2);
    standAt(g, c.x, c.z + 15 + c.court.innerFlights);
    for (let i = 0; i < (1 + c.court.innerFlights) * 20; i++) {
      g.move(0, -0.05);
      g.physics(0.016, false);
    }
    expect(g.player.y).toBeCloseTo(c.h);
  });

  it('can be climbed: the great tower stairs zigzag up, and a corner tower reaches the wall-walk', () => {
    const g = new Game(null), c = castleOf(g), p = g.player, h = c.h;
    const walk = (x0, z0, x1, z1) => {
      p.x = x0; p.z = z0;
      for (let i = 0; i < 400 && Math.hypot(x1 - p.x, z1 - p.z) > 0.08; i++) {
        const d = Math.hypot(x1 - p.x, z1 - p.z), s = Math.min(0.05, d);
        g.move(((x1 - p.x) / d) * s, ((z1 - p.z) / d) * s);
        g.physics(0.016, false);
      }
    };
    // up a storey at a time inside a round tower whose middle is (tx, tz): each flight climbs toward
    // -z, and the next starts on the other side of the middle
    const climb = (tx, tz, flights) => {
      const at = (dx, dz) => [tx + dx + 0.5, tz + dz + 0.5];
      walk(...at(1, 1), ...at(1, -1));
      for (let l = 1; l < flights; l++) {
        const s = l % 2 ? -1 : 1;
        walk(p.x, p.z, ...at(0, -1));
        walk(p.x, p.z, ...at(0, 1));
        walk(p.x, p.z, ...at(s, 1));
        walk(p.x, p.z, ...at(s, -1));
      }
    };
    p.y = h;
    const [lx, lz] = castleLookout(c);
    climb(c.x + lx, c.z + lz, 2); // the tower that holds the lookout
    expect(g.playerLevel).toBe(2);
    // a corner tower of the citadel climbs to its wall-walk, with a door out onto it
    p.y = h;
    climb(c.x - 12, c.z + 12, 9);
    expect(g.playerLevel).toBe(9);
    expect(g.world.getAt(c.x - 12, c.z + 10, 9).t).toBe('door');
    expect(g.world.getFloor(c.x - 12, c.z + 9, 9)).toBe('paving');
  });

  it('keeps what the player changes upstairs, and leaves the rest of the castle standing', () => {
    const g = new Game(null), c = castleOf(g), x = c.x + 6, z = c.z - 13;
    g.world.setAt(x, z, 9, null); // knock a tooth off the wall
    expect(g.world.getAt(x, z, 9)).toBeNull();
    const copy = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(copy.world.getAt(x, z, 9)).toBeNull();
    expect(copy.world.getAt(x + 1, z, 9).t).toBe('battlement');
    expect(Object.keys(copy.serialize().upper).length).toBe(1);
  });
});

describe('turning things and building upward freely', () => {
  const EAST = Math.PI / 2, SOUTH = 0; // facing +x, facing +z
  const setup = () => {
    const g = newGame();
    g.spawnTimer = g.golemTimer = Infinity;
    const [x, z] = clearing(g, 6);
    standAt(g, x + 2, z + 4);
    return { g, x, z };
  };

  it('turns a chest to face the builder, or wherever the rotate key says', () => {
    const { g, x, z } = setup();
    hold(g, 'chest', 3);
    expect(g.placeRotation('chest', SOUTH)).toBe(3); // builder faces +z, so the front faces back at them
    g.secondary(x + 2, z + 2, true, SOUTH);
    expect(g.world.get(x + 2, z + 2).rotation).toBe(3);
    expect(g.turnPlacing(SOUTH)).toBe(0); // a quarter turn on from there
    expect(g.turnPlacing(SOUTH)).toBe(1);
    g.secondary(x + 3, z + 2, true, EAST); // which way the builder faces no longer matters
    expect(g.world.get(x + 3, z + 2).rotation).toBe(1);
    // taking something else in hand forgets the turn; stairs still climb the way you face
    hold(g, 'stairs');
    expect(g.placeRotation('stairs', EAST)).toBe(0);
    expect(g.turnPlacing(EAST)).toBe(1);
    // walls look the same from every side, so they are not turned and keep no rotation
    hold(g, 'wood_wall');
    expect(g.turnPlacing(EAST)).toBeNull();
    g.secondary(x + 1, z + 2, true, EAST);
    expect(g.world.get(x + 1, z + 2).rotation).toBeUndefined();
  });

  it('stacks walls three high from the ground with no floors, and lets you stand on a wall', () => {
    const { g, x, z } = setup();
    const W = [x + 2, z + 2];
    hold(g, 'stone_wall', 3);
    g.secondary(W[0], W[1], true, EAST);
    g.shiftBuildLevel(1);
    expect(g.canPlace(W[0] + 1, W[1])).toBe(false); // not in thin air
    g.secondary(W[0], W[1], true, EAST); // straight on top of the wall below
    expect(g.world.getAt(W[0], W[1], 1).t).toBe('stone_wall');
    g.shiftBuildLevel(1);
    expect(g.buildLevel).toBe(2); // the third storey, still standing on the ground
    g.secondary(W[0], W[1], true, EAST);
    expect(g.world.getAt(W[0], W[1], 2).t).toBe('stone_wall');
    expect(g.inv.count('stone_wall')).toBe(0);
    // a floor may carry on sideways from what is built beside it
    hold(g, 'wood_floor');
    expect(g.canPlace(W[0] + 1, W[1])).toBe(true);
    // the top of a wall holds you up once you are that high, and not before
    const ground = g.ground(W[0] + 0.5, W[1] + 0.5);
    expect(g.standY(W[0] + 0.5, W[1] + 0.5, ground)).toBe(ground);
    expect(g.standY(W[0] + 0.5, W[1] + 0.5, ground + STOREY)).toBe(ground + STOREY);
  });
});

describe('the castle workshop', () => {
  it('makes each slate shape from its own workbench recipe', () => {
    for (const { id } of ROOF_COURSES) {
      const recipe = recipeFor(id);
      expect(matchRecipe(layout(recipe), new Set(['workbench']))).toBe(recipe);
      expect(matchRecipe(layout(recipe), new Set())).toBeNull();
      expect(recipe.n).toBe(4);
    }
  });

  it('turns a roof on a six-storey tower, saves it and returns the original piece', () => {
    const g = newGame(), [x, z] = clearing(g, 3);
    standAt(g, x + 1, z);
    hold(g, 'stone_wall', 6);
    for (let l = 0; l < 6; l++) {
      if (l) g.shiftBuildLevel(1);
      g.secondary(x, z, true);
      expect(g.world.getAt(x, z, l)?.t).toBe('stone_wall');
    }
    const id = 'castle_corner_1';
    hold(g, id, 2);
    expect(g.buildLevel).toBe(5); // a roof goes on the storey of the wall it caps
    const before = g.roofForPlacement(id, 0);
    g.turnPlacing(0);
    g.secondary(x, z, true);
    const placed = g.world.getRoof(x, z, 5);
    expect(roofTurn(placed)).not.toBe(roofTurn(before));
    expect(roofItem(placed)).toBe(id);
    g.secondary(x, z, true);
    expect(g.inv.count(id)).toBe(1);
    const copy = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(copy.world.getRoof(x, z, 5)).toBe(placed);
    copy.shiftBuildLevel(5);
    copy.primary(x, z);
    expect(copy.world.getRoof(x, z, 5)).toBeNull();
    expect(copy.inv.count(id)).toBe(2);
  });

  it('surveys a different settlement from the lookout and uses the barracks chest', () => {
    const g = new Game(null);
    const castle = g.gen.settlementsNear(g.player.spawn.x, g.player.spawn.z, 2400).find(s => s.kind === 'castle');
    const { x, z, h } = castle;
    const [lx, lz, ll] = castleLookout(castle);
    standAt(g, x + lx + 1, z + lz);
    g.player.y = h + ll * STOREY; // the lookout at the top of the keep's tallest tower
    let route;
    g.on((type, data) => { if (type === 'survey') route = data; });
    expect(g.interact(x + lx, z + lz)).toBe(true);
    expect(route.distance).toBeGreaterThan(castle.radius);
    expect(route.name).toBeTruthy();
    standAt(g, x - 7, z + 7);
    g.player.y = h + STOREY;
    expect(g.interact(x - 6, z + 7)).toBe(true);
    const chest = g.world.getAt(x - 6, z + 7, 1);
    expect(chest.items).toHaveLength(18);
    chest.items[0] = { id: 'stone', n: 3 };
    const copy = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(copy.world.getAt(x - 6, z + 7, 1).items[0]).toEqual(chest.items[0]);
  });
});

describe('MagicaVoxel files', () => {
  it('writes a sculpture and reads the same one back, the right way up and round', async () => {
    const { Vox } = await import('../../src/render/engine/voxel.js');
    const { parseVox, writeVox } = await import('../../src/render/engine/voxfile.js');
    // an L: a red post three tall, with a blue foot sticking out toward the front (+z)
    const made = new Vox().box(5, 0, 2, 5, 2, 2, 0xd9432f).set(5, 0, 3, 0x3d7fbd).set(6, 0, 2, 0x8be06a);
    const bytes = writeVox(made);
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('VOX ');
    const read = parseVox(bytes);
    const cells = [...read.m.values()].map((c) => c.join()).sort();
    // the same shape, moved to start at the origin
    expect(cells).toEqual(['0,0,0,14238511', '0,1,0,14238511', '0,2,0,14238511', '0,0,1,4030397', '1,0,0,9166954'].sort());
    // in the file itself, height is z and the front is toward -y, as MagicaVoxel has it
    const view = new DataView(bytes.buffer);
    expect([view.getInt32(32, true), view.getInt32(36, true), view.getInt32(40, true)]).toEqual([2, 2, 3]);
    expect(() => parseVox(new Uint8Array(40))).toThrow(/not a MagicaVoxel/);
  });
});

describe('treasure chest tiers', () => {
  it('come in seven tiers, Common and up: the better, the rarer and the richer', () => {
    expect(CHEST_TIERS.map((t) => t.id)).toEqual(['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'celestial']);
    for (let i = 1; i < CHEST_TIERS.length; i++) expect(CHEST_TIERS[i].weight).toBeLessThan(CHEST_TIERS[i - 1].weight);
    const counts = CHEST_TIERS.map(() => 0);
    for (let i = 0; i < 20000; i++) counts[chestTier(1, i, 7)]++;
    expect(counts[0]).toBeGreaterThan(counts[2]);
    expect(counts[2]).toBeGreaterThan(counts[6]);
    const coins = (loot) => loot.find(([id]) => id === 'coin');
    expect(coins(chestLoot(OBJECTS.treasure_chest.hoard, 5))[1]).toBeGreaterThan(coins(OBJECTS.treasure_chest.hoard)[1]);
    // a chest the world grew carries its tier, and opening it pays that tier
    const g = newGame();
    let grown = null;
    for (let tz = -300; tz < 300 && !grown; tz++) for (let tx = -300; tx < 300 && !grown; tx++) if (g.gen.object(tx, tz)?.t === 'treasure_chest') grown = g.gen.object(tx, tz);
    expect(Number.isInteger(grown.tier)).toBe(true);
    const [x, z] = clearing(g, 2);
    standAt(g, x + 1, z + 1);
    g.world.set(x, z, { t: 'treasure_chest', tier: 6 });
    expect(g.interact(x, z)).toBe(true);
    expect(g.inv.count('starmetal_bar')).toBeGreaterThanOrEqual(1);
    expect(g.inv.count('coin')).toBeGreaterThanOrEqual(30);
  });
});
