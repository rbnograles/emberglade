import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { VEHICLES } from '../../src/game/simulation/vehicle-rules.js';
import { WILDLIFE } from '../../src/game/creatures/wildlife.js';
import { ITEMS } from '../../src/game/equipment/items.js';
import { RECIPES } from '../../src/game/equipment/crafting.js';
import { BIOMES } from '../../src/world/terrain/biomes.js';
import { buildModels, buildItemModels } from '../../src/render/engine/models.js';
import { ANIMAL_RIGS } from '../../src/render/characters/animals.js';
import { mountFacts } from '../../src/ui/story/chronicle-facts.js';

const newGame = () => new Game({ seed: 1 });
// a flat, empty square of land near the start; returns its corner
function clearing(g, size) {
  for (let r = 2; r < 200; r++) {
    for (let z = -r; z <= r; z++) for (let x = -r; x <= r; x++) {
      if (Math.max(Math.abs(x), Math.abs(z)) !== r) continue;
      const h = g.gen.tile(x, z).h;
      let ok = true;
      for (let dz = 0; dz < size && ok; dz++) for (let dx = 0; dx < size && ok; dx++) {
        const t = g.gen.tile(x + dx, z + dz);
        ok = !t.water && !t.lava && t.h === h && !t.slabs && !g.world.get(x + dx, z + dz);
      }
      if (ok) return [x, z];
    }
  }
  throw new Error('no clearing');
}
const standAt = (g, x, z) => Object.assign(g.player, { x: x + 0.5, z: z + 0.5, y: g.ground(x + 0.5, z + 0.5), vy: 0, riding: null });
const hold = (g, id, n = 1) => {
  g.inv.slots[0] = { id, n };
  g.selected = 0;
};
const MOUNTS = Object.keys(VEHICLES).filter((kind) => VEHICLES[kind].mount);

describe('mounts', () => {
  it('has horses, camels, unicorns and pegasi in the wild, and five things to ride from them', () => {
    expect(MOUNTS.sort()).toEqual(['camel', 'horse', 'pegasus', 'unicorn', 'war_horse']);
    const world = buildModels(), items = buildItemModels(world);
    for (const [kind, spec] of Object.entries(WILDLIFE)) {
      if (!spec.mount) continue;
      expect(VEHICLES[spec.mount].mount, kind).toBe(true);
      expect(ITEMS[spec.feed], kind).toBeTruthy(); // something real tames it
      for (const biome of spec.biomes) expect(BIOMES[biome], biome).toBeTruthy();
      expect(ANIMAL_RIGS[kind].parts.length, kind).toBeGreaterThan(4); // it walks on its own legs
      expect(world.get(kind), kind).toBeTruthy();
    }
    expect([...new Set(Object.values(WILDLIFE).filter((s) => s.mount).map((s) => s.mount))].sort()).toEqual(['camel', 'horse', 'pegasus', 'unicorn', 'war_horse']);
    // the saddled ones are sculptures of their own, with tack on, the size of a real horse
    const span = (model, axis) => {
      let lo = Infinity, hi = -Infinity;
      for (let i = axis; i < model.pos.length; i += 3) { lo = Math.min(lo, model.pos[i]); hi = Math.max(hi, model.pos[i]); }
      return hi - lo;
    };
    for (const kind of MOUNTS.filter((k) => k !== 'war_horse')) {
      expect(world.get(kind), kind).toBeTruthy();
      expect(span(world.get(kind), 0), kind).toBeGreaterThan(1.8);
      expect(span(world.get(kind), 0), kind).toBeLessThan(3.6);
      expect(span(world.get(kind), 1), kind).toBeGreaterThan(1.6); // taller than its rider's waist by a long way
    }
    // the war horse: half as big again as a horse, in black or white, with or without barding
    for (const look of ['war_horse', 'war_horse#white', 'war_horse#barded', 'war_horse#white#barded', 'horse#barded']) expect(world.get(look), look).toBeTruthy();
    expect(span(world.get('war_horse'), 0) / span(world.get('horse'), 0)).toBeGreaterThan(1.4);
    expect(span(world.get('war_horse'), 1) / span(world.get('horse'), 1)).toBeGreaterThan(1.4);
    expect(world.get('war_horse#white').col).not.toEqual(world.get('war_horse').col);
    expect(WILDLIFE.black_war_horse.coat).toBe('black');
    expect(WILDLIFE.white_war_horse.coat).toBe('white');
    expect(world.get('horse').pos.length).toBeGreaterThan(world.get(Object.keys(WILDLIFE).find((k) => WILDLIFE[k].mount === 'horse')).pos.length);
    expect(span(world.get('pegasus'), 2)).toBeGreaterThan(span(world.get('horse'), 2) * 2); // wings
    for (const id of ['saddle', 'horse_armor']) {
      expect(RECIPES.find((r) => r.out === id), id).toBeTruthy();
      expect(items.get(id), id).toBeTruthy();
    }
    // each differs in what it is good for
    expect(VEHICLES.unicorn.speed).toBeGreaterThan(VEHICLES.horse.speed);
    expect(VEHICLES.war_horse.speed).toBeGreaterThan(VEHICLES.horse.speed * 1.4); // a war horse is faster, not slower
    expect(VEHICLES.war_horse.protect).toBeGreaterThan(VEHICLES.horse.protect * 2);
    expect(VEHICLES.war_horse.maxHp).toBeGreaterThanOrEqual(VEHICLES.horse.maxHp * 3);
    expect(VEHICLES.war_horse.halfLength).toBeCloseTo(VEHICLES.horse.halfLength * 1.5);
    expect(VEHICLES.camel.climb).toBeGreaterThan(1);
    expect(VEHICLES.pegasus.fly).toBe(true);
    for (const kind of MOUNTS) expect(VEHICLES[kind].fuelCapacity, kind).toBeUndefined(); // hay, not fuel
    expect(mountFacts().map((m) => m.kind).sort()).toEqual([...MOUNTS].sort());
    for (const m of mountFacts()) expect(m.how.length).toBeGreaterThan(10);
  });

  it('tames a wild horse with a carrot, saddles it and rides it faster than walking', () => {
    const g = newGame();
    g.spawnTimer = Infinity;
    const [x, z] = clearing(g, 9);
    standAt(g, x + 1, z + 4);
    const wild = g.wildlife.spawn('wild_horse', x + 2.5, z + 4.5);
    // a saddle will not go on a wild one
    hold(g, 'saddle');
    expect(g.wildlife.handle(wild)).toBe(true);
    expect(g.vehicles.length).toBe(0);
    expect(g.inv.count('saddle')).toBe(1);
    // right click with what it likes, aimed at it: fed, and tame
    hold(g, 'carrot', 2);
    g.secondary(Math.floor(wild.x), Math.floor(wild.z), true);
    expect(wild.tame).toBe(true);
    expect(g.inv.count('carrot')).toBe(1);
    // now the saddle goes on: the animal is gone and a mount stands in its place
    hold(g, 'saddle');
    g.secondary(Math.floor(wild.x), Math.floor(wild.z), true);
    expect(g.wildlife.list.includes(wild)).toBe(false);
    expect(g.vehicles.length).toBe(1);
    const mount = g.vehicles[0];
    expect(mount.kind).toBe('horse');
    expect(g.inv.count('saddle')).toBe(0);
    expect(g.vehicleName(mount)).toBe('Horse');
    expect(g.vehicleAction(mount).label).toBe('Mount');
    // it is not something to put in a pack
    expect(g.pickupVehicle(mount)).toBe(false);
    expect(g.vehicles.length).toBe(1);

    expect(g.board(mount)).toBe(true);
    const from = g.player.x;
    for (let i = 0; i < 20; i++) { g.move(VEHICLES.horse.speed * 0.016, 0); g.physics(0.016, false, false); }
    expect(g.player.x - from).toBeGreaterThan(4.2 * 0.32 * 1.5); // a good deal further than twenty steps on foot
    expect(g.player.y).toBeCloseTo(g.ground(g.player.x, g.player.z) + VEHICLES.horse.seat);
    // and it stays where it is left, in the save too
    g.dismount();
    expect(g.player.riding).toBe(null);
    const copy = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(copy.vehicles.map((v) => v.kind)).toEqual(['horse']);
  });

  it('tames a white war horse, keeps its coat, and armors it to shield its rider still better', () => {
    const g = newGame();
    g.spawnTimer = Infinity;
    const [x, z] = clearing(g, 9);
    standAt(g, x + 1, z + 4);
    const wild = g.wildlife.spawn('white_war_horse', x + 3.5, z + 4.5, { tame: true });
    hold(g, 'saddle');
    expect(g.wildlife.handle(wild)).toBe(true);
    const mount = g.vehicles[0];
    expect(mount.kind).toBe('war_horse');
    expect(mount.coat).toBe('white');
    expect(g.vehicleName(mount)).toBe('War horse');
    // it is faster than a horse under the rider
    expect(g.board(mount)).toBe(true);
    const from = g.player.x;
    for (let i = 0; i < 20; i++) { g.move(VEHICLES.war_horse.speed * 0.016, 0); g.physics(0.016, false, false); }
    expect(g.player.x - from).toBeGreaterThan(VEHICLES.horse.speed * 0.016 * 20 * 1.3);
    expect(g.player.y).toBeCloseTo(g.ground(g.player.x, g.player.z) + VEHICLES.war_horse.seat);
    // a blow lands lighter on its rider
    g.player.health = 10;
    g.hurt(4);
    const plain = 10 - g.player.health;
    g.dismount();
    g.player.health = 10;
    g.hurt(4);
    const onFoot = 10 - g.player.health;
    expect(plain).toBeLessThan(onFoot * 0.6);
    // armor makes it lighter still, and only goes on once
    expect(g.armorMount(mount)).toBe(false); // nothing in hand
    hold(g, 'horse_armor');
    expect(g.vehicleAction(mount).label).toBe('Armor it');
    expect(g.armorMount(mount)).toBe(true);
    expect(mount.plate).toBe('horse_armor');
    expect(mount.kind).toBe('war_horse'); // still itself
    expect(g.inv.count('horse_armor')).toBe(0);
    hold(g, 'horse_armor');
    expect(g.armorMount(mount)).toBe(false);
    g.player.health = 10;
    expect(g.board(mount)).toBe(true);
    g.hurt(4);
    expect(10 - g.player.health).toBeLessThan(plain);
    // the coat and the armor survive a save
    const copy = new Game(JSON.parse(JSON.stringify(g.serialize())));
    expect(copy.vehicles[0]).toMatchObject({ kind: 'war_horse', coat: 'white', plate: 'horse_armor' });
  }, 30000); // builds two whole games: slow when the whole suite runs at once

  it('armors a plain horse too, and does not make it something else', () => {
    const g = newGame();
    const [x, z] = clearing(g, 7);
    standAt(g, x + 1, z + 3);
    g.vehicles.push({ id: 3, kind: 'horse', x: x + 3.5, z: z + 3.5, y: g.ground(x + 3.5, z + 3.5), dir: 0 });
    hold(g, 'horse_armor');
    expect(g.armorMount(g.vehicles[0])).toBe(true);
    expect(g.vehicles[0].kind).toBe('horse');
    expect(g.vehicles[0].plate).toBe('horse_armor');
    g.vehicles.push({ id: 4, kind: 'camel', x: x + 1.5, z: z + 5.5, y: g.ground(x + 1.5, z + 5.5), dir: 0 });
    hold(g, 'horse_armor');
    expect(g.armorMount(g.vehicles[1])).toBe(false); // it does not fit a camel
  });

  it('flies a pegasus: up on Space, and over what a horse must go round', () => {
    const g = newGame();
    g.spawnTimer = Infinity;
    const [x, z] = clearing(g, 7);
    standAt(g, x + 1, z + 3);
    const wild = g.wildlife.spawn('wild_pegasus', x + 3.5, z + 3.5, { tame: true });
    hold(g, 'saddle');
    expect(g.wildlife.handle(wild)).toBe(true);
    const mount = g.vehicles[0];
    expect(mount.kind).toBe('pegasus');
    expect(g.board(mount)).toBe(true);
    const ground = g.ground(g.player.x, g.player.z);
    for (let i = 0; i < 120; i++) g.physics(0.016, true, false);
    expect(mount.y).toBeGreaterThan(ground + 1.5);
    expect(g.flying).toBe(true);
    // a wall in the way does not stop it now
    g.world.set(x + 5, z + 3, { t: 'stone_wall', placed: true });
    for (let i = 0; i < 60; i++) { g.move(0.1, 0); g.physics(0.016, false, false); }
    expect(g.player.x).toBeGreaterThan(x + 6);
    // and it needs no fuel to do it
    expect(g.vehicleStatus(mount).empty).toBeFalsy();
    // F brings it down on open ground nearby, and the rider gets off
    expect(g.dismount()).toBe(true);
    for (let i = 0; i < 600 && mount.landing; i++) g.physics(0.016, false, false);
    expect(g.player.riding).toBe(null);
    expect(mount.y).toBeCloseTo(g.topAt(mount.x, mount.z));
  });

  it('keeps the rare ones rare, and tells a rider what an animal wants', () => {
    expect(WILDLIFE.wild_unicorn.rare).toBeLessThan(0.2);
    expect(WILDLIFE.wild_pegasus.rare).toBeLessThan(0.2);
    expect(WILDLIFE.wild_horse.rare).toBeGreaterThan(WILDLIFE.wild_unicorn.rare);
    const g = newGame();
    const said = [];
    g.toast = (text) => said.push(text);
    const [x, z] = clearing(g, 5);
    standAt(g, x + 1, z + 2);
    const wild = g.wildlife.spawn('wild_unicorn', x + 2.5, z + 2.5);
    g.inv.slots[0] = null;
    g.wildlife.handle(wild);
    expect(said.at(-1)).toContain('flower');
    hold(g, 'saddle');
    g.wildlife.handle(g.wildlife.spawn('deer', x + 2.5, z + 3.5));
    expect(said.at(-1)).toContain('will not carry a rider');
  });
});
