import { ITEMS } from '../equipment/items.js';
import { VEHICLES, normalizeVehicle } from '../simulation/vehicle-rules.js';
import { floorFor, floorBelow } from '../../world/terrain/floors.js';
import { campWardBodyLimit } from '../../world/features/camp.js';
import { animalWardBodyOf } from './creature-bounds.js';

// An animal steps up or down a little, and needs a body's height of room.
const STEP = { up: 0.55, down: 0.55, height: 1 };

// mount: the thing to ride it becomes once it is tame and saddled (see VEHICLES). rare: the share
// of the times it would have appeared that it really does.
export const WILDLIFE = {
  deer: { name: 'Deer', biomes: ['meadow', 'autumn', 'blossom', 'pine'], hp: 5, speed: 1.3, shy: 3.5, drops: [['raw_meat', 1, 2], ['hide', 1, 1], ['bone', 1, 1, 0.5]] },
  hen: { name: 'Crested hen', biomes: ['meadow', 'blossom'], hp: 3, speed: 0.8, shy: 1.2, feed: 'wheat', produce: 'egg', drops: [['raw_meat', 1, 1], ['feather', 1, 2]] },
  ram: { name: 'Bramble ram', biomes: ['pine', 'mountain', 'autumn'], hp: 8, speed: 0.7, shy: 2, feed: 'wheat', produce: 'fleece', drops: [['raw_meat', 1, 2], ['fleece', 1, 2], ['bone', 1, 1, 0.5]] },
  hare: { name: 'Dune hare', biomes: ['sand', 'autumn', 'blossom'], hp: 3, speed: 1.7, shy: 5, feed: 'wheat', drops: [['raw_meat', 1, 1], ['hide', 1, 1]] },
  ptarmigan: { name: 'Rime grouse', biomes: ['snow', 'winter'], hp: 4, speed: 1.1, shy: 4, feed: 'wheat', produce: 'egg', drops: [['raw_meat', 1, 2], ['feather', 1, 2]] },
  fox: { name: 'Red fox', biomes: ['autumn', 'pine', 'meadow'], hp: 5, speed: 1.6, shy: 5, drops: [['hide', 1, 2]] },
  boar: { name: 'Wild boar', biomes: ['autumn', 'pine', 'blossom'], hp: 9, speed: 1.0, shy: 1.5, drops: [['raw_meat', 2, 3], ['hide', 1, 1], ['bone', 1, 2, 0.7]] },
  wild_horse: { name: 'Wild horse', biomes: ['meadow', 'autumn', 'sand'], hp: 12, speed: 1.6, shy: 4, feed: 'carrot', mount: 'horse', rare: 0.6, drops: [['hide', 1, 2], ['raw_meat', 2, 3]] },
  // war horses: rare, black or white, half as big again as a horse. They come to a carrot like any horse.
  black_war_horse: { name: 'Black war horse', biomes: ['meadow', 'pine', 'mountain', 'autumn'], hp: 40, speed: 2.2, shy: 5, feed: 'carrot', mount: 'war_horse', coat: 'black', rare: 0.15, drops: [['hide', 3, 4], ['raw_meat', 4, 6]] },
  white_war_horse: { name: 'White war horse', biomes: ['meadow', 'blossom', 'snow', 'winter'], hp: 40, speed: 2.2, shy: 5, feed: 'carrot', mount: 'war_horse', coat: 'white', rare: 0.15, drops: [['hide', 3, 4], ['raw_meat', 4, 6]] },
  wild_camel: { name: 'Dune camel', biomes: ['sand', 'canyon'], hp: 14, speed: 1.0, shy: 2, feed: 'wheat', mount: 'camel', rare: 0.5, drops: [['hide', 1, 2], ['raw_meat', 2, 3]] },
  wild_unicorn: { name: 'Wild unicorn', biomes: ['blossom'], hp: 14, speed: 1.9, shy: 6, feed: 'flower', mount: 'unicorn', rare: 0.12, drops: [['crystal', 1, 2]] },
  wild_pegasus: { name: 'Wild pegasus', biomes: ['mountain', 'snow'], hp: 14, speed: 1.8, shy: 6, feed: 'apple', mount: 'pegasus', rare: 0.12, drops: [['feather', 3, 5]] },
  salamander: { name: 'Cinder newt', biomes: ['ash', 'volcano'], hp: 4, speed: 0.85, shy: 2.5, drops: [['emberglass', 1, 1]] },
};

// A pen is a closed boundary of fences, walls and shut gates around both animals.
function penContains(game, a, b) {
  const key = (x, z) => x + ',' + z;
  const queue = [[Math.floor(a.x), Math.floor(a.z)]], seen = new Set();
  const target = key(Math.floor(b.x), Math.floor(b.z));
  for (let i = 0; i < queue.length; i++) {
    const [x, z] = queue[i], k = key(x, z);
    if (seen.has(k)) continue;
    const obj = game.world.get(x, z), od = obj && OBJECTS[obj.t];
    if (obj?.t === 'fence' || od?.fence || ((obj?.t === 'gate' || od?.gate) && !obj.open) || obj?.t === 'door' || od?.door || od?.block || obj?.t.endsWith('_wall')) continue;
    seen.add(k);
    if (seen.size > 256) return false;
    queue.push([x+1,z], [x-1,z], [x,z+1], [x,z-1]);
  }
  return seen.has(target);
}

export class Wildlife {
  constructor(game, saved = []) {
    this.game = game;
    this.list = saved.map(a => ({ ...a }));
    this.nextId = 1 + this.list.reduce((n, a) => Math.max(n, a.id), 0);
    this.spawnWait = 0;
  }

  spawn(kind, x, z, extra = {}) {
    const animal = { id: this.nextId++, kind, x, z, dir: 0, hp: WILDLIFE[kind].hp, rest: 1, roam: 0, flee: 0, ...extra };
    this.list.push(animal);
    return animal;
  }

  // Every animal within `range` of the player, close enough to tend.
  around(range = 1.2) {
    const p = this.game.player;
    return this.list.filter((a) => Math.hypot(a.x - p.x, a.z - p.z) <= range && Math.abs((a.y ?? this.game.ground(a.x, a.z)) - p.y) <= 2.2);
  }

  near(x, z, range = 1.2) {
    const p = this.game.player;
    let best = null;
    for (const a of this.list) {
      if (Math.hypot(a.x-p.x, a.z-p.z) > 2.8 || Math.abs((a.y ?? this.game.ground(a.x, a.z))-p.y) > 2.2) continue;
      const d = Math.hypot(a.x-x, a.z-z);
      if (d <= range) { best = a; range = d; }
    }
    return best;
  }

  handle(a) {
    if (!a) return false;
    const g = this.game, spec = WILDLIFE[a.kind];
    const adult = (a.grownDay ?? 0) <= g.day;
    const likes = spec.feed ? ITEMS[spec.feed].name.toLowerCase() : '';
    if (g.held?.id === 'saddle') {
      // a saddle goes on a tame, grown animal that will carry a rider: from then on it is a mount
      if (!spec.mount) g.toast(`A ${spec.name.toLowerCase()} will not carry a rider`);
      else if (!a.tame || !adult) g.toast(adult ? `It will not stand for a saddle yet. Tame it first: it likes ${likes}` : 'This youngster is still growing');
      else {
        g.inv.removeAt(g.selected, 1);
        this.list.splice(this.list.indexOf(a), 1);
        const mount = normalizeVehicle({ id: g.nextVehicleId++, kind: spec.mount, x: a.x, z: a.z, y: a.y ?? g.ground(a.x, a.z), dir: a.dir ?? 0 });
        if (spec.coat) mount.coat = spec.coat;
        g.vehicles.push(mount);
        g.toast(`${VEHICLES[spec.mount].name} saddled. Press F beside it to ride`);
        g.record('tame:' + spec.mount);
        g.emit('charm', { x: a.x, z: a.z });
        g.emit('inv');
      }
      return true;
    }
    if (spec.feed && g.held?.id === spec.feed) {
      if (!adult || a.fed === g.day) {
        g.toast(adult ? 'Already fed today' : 'This youngster is still growing');
        return true;
      }
      const mate = this.list.find(b => b !== a && b.kind === a.kind && b.tame && b.fed === g.day &&
        b.bred !== g.day && Math.hypot(a.x-b.x, a.z-b.z) < 5 && penContains(g, a, b));
      g.inv.removeAt(g.selected, 1);
      a.tame = true;
      a.fed = g.day;
      if (mate) {
        a.bred = mate.bred = g.day;
        this.spawn(a.kind, a.x, a.z, { tame: true, grownDay: g.day + 2, fed: g.day });
        g.toast('A new ' + spec.name.toLowerCase() + ' was born!');
        g.emit('charm', { x: a.x, z: a.z, born: true });
      } else {
        g.toast(spec.mount ? `${spec.name} fed: it is tame now. Put a saddle on it to ride` : `${spec.name} fed. Lead a pair into a closed pen with ${likes}.`);
        g.emit('charm', { x: a.x, z: a.z });
      }
      g.emit('inv');
      return true;
    }
    if (a.tame && adult && spec.produce && a.harvested !== g.day) {
      if (g.give(spec.produce, 1)) a.harvested = g.day;
      return true;
    }
    g.toast(spec.name + (spec.feed && !a.tame ? ' likes ' + likes : a.tame && spec.mount ? ' is tame. It needs a saddle to be ridden' : a.tame ? ' is resting' : ' watches you'));
    return true;
  }

  // A blow lands on an animal, or an arrow does (power: the arrow's; melee false: no swing, and the
  // bow has already worn for the shot).
  hit(a, power = this.game.attackPower, melee = true) {
    const g = this.game;
    g.engage(); // hunting is a fight too
    a.hp -= power;
    a.flee = 3;
    a.hit = 0.32; // a short red flash over the coat, shown by the view
    if (a.hp <= 0) {
      this.list.splice(this.list.indexOf(a), 1);
      g.giveDrops(WILDLIFE[a.kind].drops);
      // the journal keeps count, and an animal brought down is one seen up close
      g.noteCreature(a.kind, WILDLIFE[a.kind].name);
      g.journal.slain[a.kind] = (g.journal.slain[a.kind] ?? 0) + 1;
      if (g.stats) g.stats.slain += 1;
      g.record('hunt');
    }
    if (melee) {
      g.wearTool();
      g.emit('swing', { x: a.x - 0.5, z: a.z - 0.5 });
    }
    g.emit('hit', { x: Math.floor(a.x), z: Math.floor(a.z) });
  }

  tick(dt) {
    const g = this.game, p = g.player;
    this.spawnWait -= dt;
    // down in the Sunken Colosseum the wild beyond the rim is out of sight: none are kept or called up
    const inPit = !!g.colosseum?.inPit();
    if (inPit) for (let i = this.list.length - 1; i >= 0; i--) if (!this.list[i].tame) this.list.splice(i, 1);
    if (this.spawnWait <= 0 && !inPit) {
      this.spawnWait = 1.4;
      if (this.list.filter(a => !a.tame).length < 8) {
        const angle = Math.random() * Math.PI * 2, radius = 6 + Math.random() * 16;
        const x = p.x + Math.cos(angle)*radius, z = p.z + Math.sin(angle)*radius;
        const tx = Math.floor(x), tz = Math.floor(z);
        const tile = g.gen.tile(tx, tz);
        const kinds = Object.keys(WILDLIFE).filter(k => WILDLIFE[k].biomes.includes(tile.biome));
        if (kinds.length && !tile.water && !tile.lava && !g.gen.arenaAt?.(tx, tz) && !g.gen.colosseumAt?.(tx, tz) && !g.blocked(x,z,0.3,true)) {
          const kind = kinds[Math.floor(Math.random()*kinds.length)];
          const wardLimit = g.isNight && g.gen.camp ? campWardBodyLimit(g.gen.camp, tile.h, animalWardBodyOf(kind)) : 0;
          const inWard = wardLimit > 0 && Math.hypot(x - (g.gen.camp.x + 0.5), z - (g.gen.camp.z + 0.5)) < wardLimit;
          if (!inWard && Math.random() < (WILDLIFE[kind].rare ?? 1)) this.spawn(kind, x, z); // the rare ones mostly stay away
        }
      }
    }
    for (let i = this.list.length-1; i >= 0; i--) {
      const a = this.list[i], spec = WILDLIFE[a.kind], dx = p.x-a.x, dz = p.z-a.z, d = Math.hypot(dx,dz);
      // the floor it stands on, kept every frame: the ground under it may have been dug away or built up
      const here = g.gen.tile(Math.floor(a.x), Math.floor(a.z));
      a.y = floorFor(here, a.y ?? here.h, { up: STEP.up, down: 3.05, height: STEP.height }) ?? floorBelow(here, a.y ?? here.h);
      if (!a.tame && g.isNight && g.gen.camp) {
        this.repelFromWard(a);
      }
      // nothing wild lives in the Sunken Colosseum: one found there (walked or fallen in) is gone
      if (d > 48 || (!a.tame && g.gen.colosseumAt?.(Math.floor(a.x), Math.floor(a.z)))) {
        if (!a.tame) this.list.splice(i,1);
        continue;
      }
      a.moving = false;
      a.flee = Math.max(0,a.flee-dt);
      a.hit = Math.max(0, (a.hit ?? 0) - dt);
      let speed = spec.speed;
      const bait = spec.feed && g.held?.id === spec.feed && d < 8;
      const inArena = !a.tame ? g.gen.arenaAt?.(Math.floor(a.x), Math.floor(a.z)) : null;
      if (inArena) {
        // Wild animals steer cleanly out of boss arenas so boss fields stay free of wildlife
        a.dir = Math.atan2(-(a.z - inArena.z), a.x - inArena.x);
        speed *= 2.2;
      } else if (a.flee || (!a.tame && !bait && d < spec.shy)) {
        a.dir = Math.atan2(dz,-dx);
        speed *= 2.8;
      } else if (bait) {
        if (d < 1.4) continue;
        a.dir = Math.atan2(-dz,dx);
        speed *= 1.5;
      } else {
        if (a.rest > 0) { a.rest -= dt; continue; }
        if (a.roam <= 0) {
          a.dir = Math.random()*Math.PI*2;
          a.roam = 0.4 + Math.random()*2;
        }
        a.roam -= dt;
        if (a.roam <= 0) a.rest = 0.8 + Math.random()*2;
      }
      const distance = speed * Math.min(dt,0.12);
      const x = a.x + Math.cos(a.dir)*distance, z = a.z - Math.sin(a.dir)*distance;
      const nx = Math.floor(x), nz = Math.floor(z);
      const tile = g.gen.tile(nx, nz), floor = floorFor(tile, a.y, STEP);
      const enteringArena = !a.tame && !inArena && (!!g.gen.arenaAt?.(nx, nz) || !!g.gen.colosseumAt?.(nx, nz));
      const enteringWard = !a.tame && floor !== null && this.wardBlocks(a.kind, x, z, floor);
      if (floor !== null && !enteringArena && !enteringWard && !g.blocked(x,z,0.29,true,a.y) && !tile.lava) {
        a.x = x; a.z = z; a.y = floor; a.moving = true;
      } else { a.roam = 0; a.rest = 0.4; }
    }
  }

  /**
   * Checks whether an untamed wild animal at `(x, z, y)` would overlap Hesper's active nighttime
   * ward dome.
   *
   * How: Evaluates `campWardBodyLimit(camp, y, animalWardBodyOf(kind))` against the horizontal
   * distance to the ward center `(camp.x + 0.5, camp.z + 0.5)`.
   * Why: Keeps wild deer, boars, and foxes from walking through or straddling the glowing barrier
   * ring at night while letting tame livestock stay inside camp.
   * Benefits:
   * - Consistent barrier collision across both hostile creatures and untamed wildlife.
   *
   * @param {string} kind - Animal identifier in `WILDLIFE`.
   * @param {number} x - Candidate world X.
   * @param {number} z - Candidate world Z.
   * @param {number} y - Candidate world Y.
   * @returns {boolean} True when the ward blocks the wild animal.
   */
  wardBlocks(kind, x, z, y) {
    const g = this.game, camp = g.gen.camp;
    if (!g.isNight || !camp) return false;
    const limit = campWardBodyLimit(camp, y, animalWardBodyOf(kind));
    return limit > 0 && Math.hypot(x - (camp.x + 0.5), z - (camp.z + 0.5)) < limit;
  }

  /**
   * Pushes an untamed wild animal radially outside Hesper's nighttime ward dome if it overlaps the
   * barrier at dusk.
   *
   * How: Projects `(a.x, a.z)` outward along the radial vector from `(camp.x + 0.5, camp.z + 0.5)`
   * to `limit + 0.01` whenever its visual radius intersects the dome.
   * Why: Wild animals roaming through camp during the day would otherwise straddle the barrier ring
   * when night begins.
   * Benefits:
   * - Clean nighttime perimeter with zero animal clipping; tame animals are unaffected.
   *
   * @param {Object} a - Untamed animal entity.
   * @returns {void}
   */
  repelFromWard(a) {
    const camp = this.game.gen.camp;
    const limit = campWardBodyLimit(camp, a.y, animalWardBodyOf(a.kind));
    if (!limit) return;
    const cx = camp.x + 0.5, cz = camp.z + 0.5;
    const dx = a.x - cx, dz = a.z - cz;
    const distance = Math.hypot(dx, dz);
    if (distance >= limit) return;
    const radius = limit + 0.01;
    a.x = cx + (distance ? dx / distance : 1) * radius;
    a.z = cz + (distance ? dz / distance : 0) * radius;
  }
}
