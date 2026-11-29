import { hash2 } from '../core/noise.js';
import { MYTHICS, WANDERERS, isGreat } from './mythics.js';
import { ENEMY_KINDS } from './game.js';
import { castleWallPosts, VILLAGE_GUILD_MASTER } from '../world/structures.js';
import { STOREY } from '../world/worldstate.js';
import { floorFor, floorBelow } from '../world/floors.js';
import { OBJECTS } from '../world/objects.js';
import { RANKS, castleMight, garrisonPosts, rankLevel, soldierHealth, soldierHit } from './garrison.js';

// A villager steps up a little, down a little more, and needs a person's height of room.
const STEP = { up: 0.55, down: 1.05, height: 1.5 };

const ENEMY_SIZE = (kind) => MYTHICS[kind]?.size ?? 1;

// Villagers: who lives in each village, and what they trade. Everything comes from the world seed,
// so a village always has the same people; only where they are standing this minute is not saved.
// buys: [item, how many they take, coins they pay]. sells: [item, how many you get, coins it costs].
export const ROLES = {
  farmer: {
    title: 'Farmer',
    buys: [['wheat', 4, 2], ['turnip', 3, 2], ['pumpkin', 2, 3], ['egg', 3, 2], ['corn', 3, 3], ['carrot', 3, 2], ['potato', 3, 2], ['tomato', 3, 3]],
    sells: [['bread', 1, 2], ['seeds', 4, 1], ['turnip_seeds', 3, 2], ['pumpkin_seeds', 2, 3], ['carrot_seeds', 3, 2], ['potato_seeds', 3, 2], ['corn_seeds', 3, 3], ['tomato_seeds', 3, 3]],
  },
  hunter: {
    title: 'Hunter',
    buys: [['hide', 2, 3], ['raw_meat', 3, 2], ['feather', 4, 2], ['fleece', 2, 3], ['raw_fish', 3, 2]],
    sells: [['leather', 1, 3], ['cooked_meat', 1, 2], ['fur_coat', 1, 14], ['trail_pack', 1, 18], ['arrow', 8, 3], ['hunting_bow', 1, 10]],
  },
  smith: {
    title: 'Smith',
    buys: [['coal', 6, 2], ['copper_ore', 4, 3], ['iron_ore', 3, 4], ['stone', 10, 2], ['wood', 10, 2]],
    sells: [['copper_bar', 1, 4], ['iron_bar', 1, 8], ['lantern', 1, 12], ['iron_pickaxe', 1, 30]],
  },
  trader: {
    title: 'Trader',
    buys: [['pearl', 1, 6], ['crystal', 1, 5], ['flower', 6, 1], ['berries', 8, 2]],
    sells: [['flask', 1, 6], ['roof', 8, 3], ['diving_mask', 1, 20], ['glider', 1, 25]],
  },
  cook: {
    title: 'Cook',
    buys: [['egg', 3, 2], ['raw_fish', 3, 2], ['tomato', 3, 3], ['potato', 3, 2], ['corn', 3, 3]],
    sells: [['vegetable_stew', 1, 5], ['roasted_corn', 1, 3], ['baked_potato', 1, 3], ['omelet', 1, 3], ['cooked_fish', 1, 3]],
  },
  carpenter: {
    title: 'Carpenter',
    buys: [['wood', 10, 2], ['stick', 12, 1], ['fiber', 8, 2]],
    sells: [['table', 1, 6], ['chair', 1, 4], ['shelf', 1, 8], ['door', 1, 5], ['window', 2, 5], ['chest', 1, 8]],
  },
  mechanic: {
    title: 'Mechanic',
    buys: [['iron_bar', 1, 6], ['copper_bar', 1, 3], ['coal', 6, 2]],
    sells: [['wheel', 1, 10], ['steering_wheel', 1, 10], ['seat', 1, 10], ['propeller', 1, 18], ['engine', 1, 45]],
  },
  tailor: {
    title: 'Tailor',
    buys: [['fiber', 8, 2], ['fleece', 2, 3], ['leather', 1, 3], ['feather', 4, 2]],
    sells: [['woven_bag', 1, 8], ['leather_boots', 1, 10], ['fur_hat', 1, 10], ['leather_tunic', 1, 14], ['large_bag', 1, 40]],
  },
};
// Castle guards are not one of the village trades: they hold the walls, and their quartermaster's
// stores are open to anyone who brings what the garrison needs.
export const GUARD = {
  title: 'Guard',
  buys: [['bone', 3, 2], ['brute_tusk', 1, 5], ['snapper_fang', 1, 5], ['gloom_shard', 2, 4], ['venom_sac', 1, 4]],
  sells: [['iron_sword', 1, 28], ['copper_helmet', 1, 12], ['copper_chestplate', 1, 16], ['torch', 4, 2], ['arrow', 12, 4], ['longbow', 1, 32]],
};
const ROLE_IDS = Object.keys(ROLES);
ROLES.guard = GUARD;
// Two who trade nothing: a guild master, who keeps the Adventurers' Guild in a castle or a village's hall
// and sets its trials, and a village's Elder, who has long stories that need doing (chain quests).
ROLES.guildmaster = { title: 'Guild master', buys: [], sells: [] };
ROLES.elder = { title: 'Elder', buys: [], sells: [] };
export const GUILD_HALL = [7, 6]; // where the guild master stands in a castle: in the barracks, by the board
const ELDER_SPOT = [0, 3]; // and the Elder, on the village street south of the square
const GUARD_SIGHT = 9; // tiles: a guard goes for any creature this close to their post
const MILITIA_SIGHT = 15; // a village's militia answer for the whole village
const MILITIA_POSTS = [[-4, 3], [4, -3]]; // where they stand watch, either side of the square
const GUARD_HIT = 4; // damage of one blow
const NAMES = ['Ada', 'Bram', 'Cora', 'Dov', 'Esme', 'Finn', 'Greta', 'Hale', 'Ines', 'Joss', 'Kit', 'Lune', 'Mira', 'Nell', 'Odo', 'Pia', 'Quill', 'Rosa', 'Sten', 'Tess'];
// more names for a castle's archers and townsfolk: a castle is bigger than a village
const MORE_NAMES = ['Aldo', 'Bryn', 'Cael', 'Dara', 'Edda', 'Fen', 'Gil', 'Hana', 'Ivo', 'Jory', 'Kara', 'Lio', 'Maud', 'Noor', 'Orin', 'Penn', 'Rhea', 'Sol', 'Tam', 'Una',
  'Vale', 'Wren', 'Yara', 'Zed', 'Alba', 'Bors', 'Cleo', 'Drew', 'Elric', 'Faye', 'Gwen', 'Hugo',
  // and for the townsfolk of a castle's ward: a castle has more people than names otherwise
  'Ivy', 'Jude', 'Kai', 'Lena', 'Milo', 'Nia', 'Otto', 'Petra', 'Quin', 'Rafe', 'Sage', 'Teo',
  'Ula', 'Vera', 'Wynn', 'Xan', 'Yves', 'Zora', 'Arlo', 'Bea', 'Cass', 'Dax', 'Elin', 'Fitz'];
// Archers keep watch on a castle's wall-walks and shoot whatever comes within sight of them. An
// arrow loosed at the player strikes for this share of the archer's blow, and flies straight: keep moving.
const ARCHER_SIGHT = 18, ARCHER_RELOAD = 1.8, ARCHER_HIT = 2, ARCHER_PACE = 0.8, ARCHER_AT_PLAYER = 0.4;
// The garrison after the player: they run them down from this close, follow them no further than
// the leash from their post, and strike from arm's length.
const HUNT_SIGHT = 30, CHASE_LEASH = 90, SOLDIER_REACH = 1.4, SOLDIER_SWING = 1;
// How each rank looks: [helmet, body, feet] armour, and what is added to the guard's own colours.
const RANK_LOOK = {
  elite: { shirt: 0x7a2f3a, accent: 0xe0b04a, extra: ['broad_shoulders'] },
  knight: { shirt: 0x2f3d5c, pants: 0x23262e, accent: 0xc0c8d0, extra: ['half_cape', 'broad_shoulders'], height: 'tall' },
  king: { shirt: 0x7a1f3a, pants: 0x2b2440, accent: 0xf2c94c, extra: ['crown_trim', 'fur_mantle', 'brooch'], build: 'broad', height: 'tall' },
};
export const RANK_ARMOR = {
  militia: [0xb8c0c8, 0x8f98a3, 0x5a626c, null],
  soldier: [0xb8c0c8, 0x8f98a3, 0x5a626c, null],
  elite: [0xe2e8ee, 0xc9d1d9, 0x6a737d, null],
  knight: [0x5d6672, 0x4a525c, 0x30363d, null],
  king: [null, 0xe0b04a, 0x6b4a1e, null], // a crown, not a helmet
};
const SKIN = [0xf9dcc4, 0xf2c7a0, 0xd9a47a, 0xb9794f, 0x8a5a3c, 0x5c3a26];
const HAIR = [0x2b2b33, 0x6b3f24, 0xa8743c, 0xe9c545, 0xd9432f, 0xf2efe6];
const SHIRT = { farmer: 0x6a9a4e, hunter: 0x8a5a34, smith: 0x5a6b7a, trader: 0xb0558a, guard: 0x7a2f3a,
  cook: 0xf2efe6, carpenter: 0xc98f3a, mechanic: 0x3f6f96, tailor: 0x8a5ad9, guildmaster: 0x2f4f8f, elder: 0x7a6a9a };
const STYLES = ['short', 'long', 'tuft', 'bald'];
const RANGE = 70; // villagers are only kept in mind this close to the player
export const VILLAGER_HP = 6; // what a villager can take before going indoors until morning
const PREY_SIGHT = 12; // tiles: a hunting creature goes for a villager this close, if you are no nearer
const FRIGHT = 6; // tiles: a villager runs from any creature this close

// A member of a garrison, or of a village's militia: their rank, level (lv; `level` is the storey an
// archer stands on), health and the blow they strike the player with. jitter: 0 to 1, from the seed.
function armed(rank, might, jitter) {
  const lv = rankLevel(rank, might, jitter), hp = soldierHealth(rank, lv);
  return { rank, lv, hp, maxHp: hp, hit: soldierHit(rank, lv) };
}

// The people of one village, at their starting spots. A village also keeps two militia, armed like
// castle guards: they do not trade a craft of their own, and they fight whatever raids the village.
// A castle has its garrison posted about the citadel and the wards (garrisonPosts): soldiers, the
// elite, two knights and the king; and archers along its wall-walks (castleWallPosts). from: where
// the player first woke; the further a place is from it, the stronger its people (castleMight).
export function villagersOf(st, seed, from = null) {
  const castle = st.kind === 'castle', might = castleMight(st, seed, from);
  const spots = castle ? garrisonPosts(st) : [...st.spots, ...MILITIA_POSTS];
  const watch = castle ? castleWallPosts(st) : [];
  const taken = new Set(); // names already given out here: no two neighbours share one
  const names = [...NAMES, ...MORE_NAMES];
  const pick = (i, list, salt) => list[(hash2(st.x + i * 17, st.z - i * 31, seed + salt) * list.length) | 0];
  // the first twenty folk take their names from the short list, as they always have
  const nameFor = (i, list) => {
    let n = names.indexOf(pick(i, list, 321));
    while (taken.has(n)) n = (n + 1) % list.length;
    taken.add(n);
    return names[n];
  };
  const jitter = (i) => hash2(st.x - i * 13, st.z + i * 29, seed + 641);
  const people = spots.map(([dx, dz, rankId], i) => {
    const name = nameFor(i, NAMES);
    const guard = castle || i >= st.spots.length;
    const role = guard ? 'guard' : ROLE_IDS[(i + ((hash2(st.x, st.z, seed + 320) * ROLE_IDS.length) | 0)) % ROLE_IDS.length]; // no two alike
    const home = { x: st.x + dx + 0.5, z: st.z + dz + 0.5 }, rank = castle ? rankId : guard ? 'militia' : null;
    return {
      id: st.key + ':' + i, name, role, guard, sight: castle ? GUARD_SIGHT : MILITIA_SIGHT, cool: 0, swing: 0, hp: VILLAGER_HP, village: st.name, place: st.key,
      home, x: home.x, z: home.z, dir: 0, moving: false, wait: i,
      look: { skin: pick(i, SKIN, 322), hair: pick(i, HAIR, 323), shirt: SHIRT[role], pants: 0x4a3a2c, style: pick(i, STYLES, 324), ...RANK_LOOK[rank] },
      ...(castle ? { castle: st.key } : {}), ...(rank ? armed(rank, might, jitter(i)) : {}),
    };
  });
  // the archers, each on storey 2 at its post, looking out; their reloads start out of step
  watch.forEach((post, k) => {
    const i = people.length;
    people.push({
      id: st.key + ':' + i, name: nameFor(i, names), role: 'guard', guard: true, archer: true, post, level: post.level, sight: ARCHER_SIGHT,
      cool: ARCHER_RELOAD * ((k * 0.37) % 1), draw: 0, swing: 0, village: st.name, place: st.key, castle: st.key, home: { x: post.x, z: post.z },
      x: post.x, z: post.z, dir: Math.atan2(post.ox, post.oz), moving: false, wait: k % 5,
      look: { skin: pick(i, SKIN, 322), hair: pick(i, HAIR, 323), shirt: SHIRT.guard, pants: 0x4a3a2c, style: pick(i, STYLES, 324) },
      ...armed('soldier', might, jitter(i)),
    });
  });
  // last of all (so nobody else's id moves): the castle's guild master, or the village's Elder and
  // then the guild master of its guild hall. They keep to their place, to be found again.
  const keepers = st.kind === 'castle' ? [['guildmaster', GUILD_HALL]] : [['elder', ELDER_SPOT], ['guildmaster', VILLAGE_GUILD_MASTER]];
  for (const [role, [dx, dz]] of keepers) {
    const i = people.length, home = { x: st.x + dx + 0.5, z: st.z + dz + 0.5 };
    people.push({
      id: st.key + ':' + i, name: nameFor(i, names), role, guard: false, still: true, sight: 0, cool: 0, swing: 0, hp: VILLAGER_HP, village: st.name, place: st.key, home, x: home.x, z: home.z, dir: Math.PI, moving: false, wait: 0,
      look: { skin: pick(i, SKIN, 322), hair: role === 'elder' ? 0xf2efe6 : pick(i, HAIR, 323), shirt: SHIRT[role], pants: 0x3a3040, style: role === 'elder' ? 'long' : pick(i, STYLES, 324) },
    });
  }
  // a castle's townsfolk, who live and trade in its outer ward, no two of a trade (after everyone
  // else, so nobody's id moves). They are not of the garrison: the castle's quarrels are not theirs.
  if (castle) (st.town ?? []).forEach(([dx, dz], k) => {
    const i = people.length, role = ROLE_IDS[(k + ((hash2(st.x, st.z, seed + 330) * ROLE_IDS.length) | 0)) % ROLE_IDS.length];
    const home = { x: st.x + dx + 0.5, z: st.z + dz + 0.5 };
    people.push({
      id: st.key + ':' + i, name: nameFor(i, names), role, guard: false, sight: MILITIA_SIGHT, cool: 0, swing: 0, hp: VILLAGER_HP, village: st.name, place: st.key,
      home, x: home.x, z: home.z, dir: 0, moving: false, wait: k,
      look: { skin: pick(i, SKIN, 322), hair: pick(i, HAIR, 323), shirt: SHIRT[role], pants: 0x4a3a2c, style: pick(i, STYLES, 324) },
    });
  });
  return people;
}

export class Villagers {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.known = new Set(); // villages whose people are in the list
    this.down = new Map(); // villager id -> the day they come back out, for those a creature has hurt
    this.scan = 0;
  }

  // The villager a hunting creature goes for instead of the player: the nearest one in its sight
  // who is closer to it than the player is (`away` tiles off). Guards are left to their own fight.
  preyNear(e, away) {
    let best = null, reach = Math.min(away, PREY_SIGHT);
    for (const v of this.list) {
      const d = v.guard || Math.abs((v.y ?? e.y) - e.y) >= 3 ? Infinity : Math.hypot(v.x - e.x, v.z - e.z);
      if (d < reach) {
        best = v;
        reach = d;
      }
    }
    return best;
  }

  // A creature's blow lands on a villager. One who has taken too much goes indoors until morning.
  hurt(v, amount) {
    const g = this.game;
    v.hp -= amount;
    g.emit('hit', { x: Math.floor(v.x), z: Math.floor(v.z), object: 'villager', destroyed: false });
    if (v.hp > 0) return;
    this.list.splice(this.list.indexOf(v), 1);
    this.down.set(v.id, g.day + 1);
    g.toast(`${v.name} of ${v.village} is hurt and has gone indoors until morning`);
  }

  // The player's blow or arrow lands on one of the garrison who is after them: they reel and are
  // shoved back; one beaten goes indoors until morning. Returns true when they were beaten.
  struck(v, amount, kx = 0, kz = 0) {
    const g = this.game;
    v.hp -= amount;
    v.stun = Math.max(v.stun ?? 0, 0.25);
    const nx = v.x + kx * 0.35, nz = v.z + kz * 0.35, floor = v.archer ? null : this.floorAt(v, nx, nz);
    if (floor !== null && !g.blocked(nx, nz, 0.25, true, v.y)) {
      v.x = nx;
      v.z = nz;
      v.y = floor;
    }
    if (v.hp > 0) return false;
    this.list.splice(this.list.indexOf(v), 1);
    this.down.set(v.id, g.day + 1);
    return true;
  }

  // Back to the post after a chase, at a walk.
  returning(v, dt) {
    if (v.archer || Math.hypot(v.home.x - v.x, v.home.z - v.z) < 3) return false;
    v.goal = null;
    if (!this.stepToward(v, v.home.x, v.home.z, dt * 1.6, true)) v.dir += dt; // stuck: look about
    return true;
  }

  // The floor a villager steps to at this spot, or null: a cliff or a low roof stops them.
  floorAt(v, x, z) { return floorFor(this.game.gen.tile(Math.floor(x), Math.floor(z)), v.y ?? this.game.ground(v.x, v.z), STEP); }

  // Run from the nearest creature that has come too close. Returns true while there is one.
  flee(v, dt) {
    const g = this.game;
    let foe = null, best = FRIGHT;
    for (const e of g.enemies) {
      const d = Math.abs(e.y - (v.y ?? e.y)) >= 3 ? Infinity : Math.hypot(e.x - v.x, e.z - v.z);
      if (d < best) {
        foe = e;
        best = d;
      }
    }
    if (!foe) return false;
    v.goal = null;
    const away = Math.atan2(v.z - foe.z, v.x - foe.x);
    // straight away from it, or failing that off to one side
    for (const turn of [0, 0.9, -0.9, 1.6, -1.6]) {
      const nx = v.x + Math.cos(away + turn) * dt * 2.3, nz = v.z + Math.sin(away + turn) * dt * 2.3;
      const floor = this.floorAt(v, nx, nz);
      if (floor === null || g.blocked(nx, nz, 0.25, true, v.y)) continue;
      v.dir = Math.atan2(nx - v.x, nz - v.z);
      v.x = nx;
      v.z = nz;
      v.y = floor;
      v.moving = true;
      break;
    }
    return true;
  }

  // The height a villager stands at: the ground, or the storey of a wall-walk.
  heightOf(v) { return this.game.ground(v.x, v.z) + (v.level ?? 0) * STOREY; }

  // The villager close enough to talk to, or null.
  near(range = 2.2) {
    const p = this.game.player;
    let best = null;
    for (const v of this.list) {
      const d = Math.hypot(v.x - p.x, v.z - p.z);
      if (d <= range && Math.abs((v.y ?? this.game.ground(v.x, v.z)) - p.y) < 1.2) {
        best = v;
        range = d;
      }
    }
    return best;
  }

  // One exchange with a villager. kind: 'sell' (you buy what they sell) or 'buy' (they buy from you).
  trade(v, kind, index) {
    const g = this.game, offer = ROLES[v.role][kind === 'sell' ? 'sells' : 'buys'][index];
    if (!offer) return false;
    const [item, n, coins] = offer;
    const pay = kind === 'sell' ? ['coin', coins] : [item, n], gain = kind === 'sell' ? [item, n] : ['coin', coins];
    if (!g.inv.has(...pay)) {
      g.toast(kind === 'sell' ? 'Not enough coins' : 'You do not have enough of that');
      return false;
    }
    g.inv.remove(...pay);
    g.give(...gain);
    g.record('trade');
    g.emit('inv');
    return true;
  }

  // One step of `step` tiles toward (gx, gz): straight on if the way is clear, else a little to
  // either side. One of the garrison on the hunt has the keys: a shut door or gate ahead is thrown
  // open. Returns true when they moved.
  stepToward(v, gx, gz, step, keys = false) {
    const g = this.game, a = Math.atan2(gz - v.z, gx - v.x);
    for (const turn of [0, 0.7, -0.7, 1.4, -1.4]) {
      const ux = Math.cos(a + turn), uz = Math.sin(a + turn), nx = v.x + ux * step, nz = v.z + uz * step;
      if (keys && !turn) this.openWay(v.x + ux * 0.6, v.z + uz * 0.6);
      const floor = this.floorAt(v, nx, nz);
      if (floor === null || g.blocked(nx, nz, 0.25, true, v.y)) continue;
      v.dir = Math.atan2(ux, uz);
      v.x = nx;
      v.z = nz;
      v.y = floor;
      v.moving = true;
      return true;
    }
    return false;
  }

  // A shut door or gate on the ground here swings open.
  openWay(x, z) {
    const w = this.game.world, tx = Math.floor(x), tz = Math.floor(z), o = w.get(tx, tz);
    if (!o || o.open === true || !(OBJECTS[o.t]?.door || o.t === 'gate')) return false;
    w.setAt(tx, tz, 0, { ...o, open: true });
    return true;
  }

  // One of the garrison out to get the player, and still in reach of their post: the player, or null.
  quarry(v) {
    const g = this.game, p = g.player;
    if (v.archer || !g.law.hostile(v)) return null;
    if (Math.hypot(p.x - v.home.x, p.z - v.home.z) > CHASE_LEASH || Math.abs(p.y - (v.y ?? p.y)) > 6) return null;
    return v.chase || Math.hypot(p.x - v.x, p.z - v.z) < HUNT_SIGHT ? p : null;
  }

  // A guard's duty: run down the nearest creature that has come near the post, and strike it; and
  // for the garrison of a castle that wants the player, the player too, wherever they run within
  // CHASE_LEASH of the post. Returns true while there is someone to deal with. What a guard kills
  // leaves nothing for the player.
  defend(v, dt) {
    const g = this.game, p = g.player;
    v.cool = Math.max(0, v.cool - dt);
    if (v.stun > 0) {
      v.stun -= dt;
      return true;
    }
    let foe = null, best = v.sight;
    for (const e of g.enemies) {
      const d = Math.abs(e.y - (v.y ?? e.y)) >= 3 ? Infinity : Math.hypot(e.x - v.home.x, e.z - v.home.z);
      if (d < best) {
        foe = e;
        best = d;
      }
    }
    const quarry = this.quarry(v);
    if (quarry && (!foe || Math.hypot(p.x - v.x, p.z - v.z) < Math.hypot(foe.x - v.x, foe.z - v.z))) foe = quarry;
    v.chase = !!quarry;
    if (!foe) return false;
    const dx = foe.x - v.x, dz = foe.z - v.z, d = Math.hypot(dx, dz) || 0.001;
    v.dir = Math.atan2(dx, dz);
    v.goal = null;
    if (foe === p) {
      const speed = RANKS[v.rank]?.speed ?? 2.6;
      if (d > SOLDIER_REACH - 0.2) this.stepToward(v, p.x, p.z, Math.min(d - SOLDIER_REACH + 0.4, dt * speed), true);
      if (d <= SOLDIER_REACH && v.cool <= 0 && Math.abs(p.y - (v.y ?? p.y)) < 2 && g.canSee(v.x, (v.y ?? p.y) + 1, v.z, p.x, p.y + 1, p.z)) {
        v.cool = SOLDIER_SWING;
        v.swing = 0.3;
        g.hurt(v.hit * g.rules.enemyDamage, { x: v.x, z: v.z, soldier: v });
      }
      return true;
    }
    const near = 1.3 + Math.max(0, (ENEMY_SIZE(foe.kind)) - 1) * 0.9; // a big one is fought from further off
    if (d > near) {
      const step = Math.min(d - near + 0.2, dt * 2.6), nx = v.x + (dx / d) * step, nz = v.z + (dz / d) * step;
      const floor = this.floorAt(v, nx, nz);
      if (floor !== null && !g.blocked(nx, nz, 0.25, true, v.y)) {
        v.x = nx;
        v.z = nz;
        v.y = floor;
        v.moving = true;
      }
    } else if (v.cool <= 0 && g.canSee(v.x, (v.y ?? foe.y) + 1, v.z, foe.x, foe.y + 1, foe.z)) {
      v.cool = 0.8;
      v.swing = 0.3;
      const great = isGreat((MYTHICS[foe.kind] ?? WANDERERS[foe.kind])?.tier);
      foe.hp -= GUARD_HIT * (great ? 0.2 : 1); // a great creature shrugs off most of it (DEFENDER_SHARE in disasters.js)
      foe.stun = Math.max(foe.stun ?? 0, 0.25);
      g.emit('hit', { x: Math.floor(foe.x), z: Math.floor(foe.z), object: 'guard', destroyed: foe.hp <= 0 });
      if (foe.hp <= 0) g.removeEnemy(foe);
    }
    return true;
  }

  // An archer's duty: shoot the nearest creature in sight, drawing the bow while it reloads. With none
  // about, pace a few steps of its stretch of the walk, and stand looking out over the battlements.
  // It never leaves the walk, so it never needs to look where it is going.
  keepWatch(v, dt) {
    const g = this.game, p = g.player, post = v.post;
    v.cool = Math.max(0, v.cool - dt);
    let foe = null, best = v.sight;
    for (const e of g.enemies) {
      const d = Math.hypot(e.x - v.x, e.z - v.z);
      if (d < best && !ENEMY_KINDS[e.kind]?.sea) {
        foe = e;
        best = d;
      }
    }
    // a castle that wants the player: its archers shoot at them as at any creature
    if (g.law.hostile(v) && Math.hypot(p.x - v.x, p.z - v.z) < best && !g.vehicle?.air) foe = p;
    if (foe) {
      v.goal = null;
      v.dir = Math.atan2(foe.x - v.x, foe.z - v.z);
      v.draw = 1 - v.cool / ARCHER_RELOAD;
      if (v.cool > 0) return;
      const from = { x: v.x + Math.sin(v.dir) * 0.4, y: v.y + 1.35, z: v.z + Math.cos(v.dir) * 0.4 };
      // a cliff or a hill in the way: hold the shot and look again in a moment (sight is only
      // checked when about to loose, so thirty archers cost little)
      if (!g.canSee(from.x, from.y, from.z, foe.x, foe.y + 0.5, foe.z) || (foe === p && !g.clearShot(from))) {
        v.cool = 0.4;
        return;
      }
      v.cool = ARCHER_RELOAD;
      v.draw = 0;
      if (foe === p) g.looseAtPlayer(from, 'arrow', v.hit * ARCHER_AT_PLAYER);
      else g.looseArrow(from, foe, ARCHER_HIT);
      return;
    }
    v.draw = Math.max(0, (v.draw ?? 0) - dt * 3);
    // someone has come up to them: stop and face them
    if (Math.hypot(p.x - v.x, p.z - v.z) < 3 && Math.abs(p.y - this.heightOf(v)) < 1.2) {
      v.dir = Math.atan2(p.x - v.x, p.z - v.z);
      return;
    }
    if ((v.wait -= dt) > 0) return;
    if (!v.goal) {
      const t = (Math.random() * 2 - 1) * post.reach;
      v.goal = { x: post.x + post.ax * t, z: post.z + post.az * t };
    }
    const dx = v.goal.x - v.x, dz = v.goal.z - v.z, d = Math.hypot(dx, dz);
    if (d < 0.05) {
      v.goal = null;
      v.wait = 2 + Math.random() * 5;
      v.dir = Math.atan2(post.ox, post.oz); // look out while standing
      return;
    }
    const step = Math.min(d, dt * ARCHER_PACE);
    v.x += (dx / d) * step;
    v.z += (dz / d) * step;
    v.dir = Math.atan2(dx, dz);
    v.moving = true;
  }

  tick(dt) {
    const g = this.game, p = g.player;
    this.scan -= dt;
    if (this.scan <= 0) {
      // every second or so: welcome the people of villages coming into range, forget those left behind
      this.scan = 1;
      const here = g.gen.settlementsNear(p.x, p.z, RANGE); // villages and castles alike
      const keys = new Set(here.map((st) => st.key));
      for (const st of here) {
        if (this.known.has(st.key)) continue;
        this.known.add(st.key);
        const ids = new Set(this.list.map((v) => v.id)); // someone still out on a chase is already here
        this.list.push(...villagersOf(st, g.seed, p.spawn).filter((v) => !this.down.has(v.id) && !ids.has(v.id)));
      }
      // the hurt come back out once their morning has come
      for (const [id, day] of this.down) {
        if (g.day < day || g.isNight) continue;
        this.down.delete(id);
        const st = here.find((s) => id.startsWith(s.key + ':'));
        const back = st && !this.list.some((v) => v.id === id) && villagersOf(st, g.seed, p.spawn).find((v) => v.id === id);
        if (back) this.list.push(back);
      }
      for (const key of [...this.known]) {
        if (keys.has(key)) continue;
        this.known.delete(key);
      }
      // the people of places left behind are forgotten, but not those still running the player down
      this.list = this.list.filter((v) => !v.place || this.known.has(v.place) || v.chase);
    }
    for (const v of this.list) {
      // the floor they stand on, kept every frame: the ground under them may have been dug away or built
      // up. An archer stands on the wall-walk, a built storey the rock beneath knows nothing of.
      const here = g.gen.tile(Math.floor(v.x), Math.floor(v.z));
      v.y = v.archer ? this.heightOf(v) : floorFor(here, v.y ?? here.h, { up: STEP.up, down: 3.05, height: STEP.height }) ?? floorBelow(here, v.y ?? here.h);
      const toPlayer = Math.hypot(p.x - v.x, p.z - v.z);
      v.moving = false;
      v.swing = Math.max(0, v.swing - dt);
      if (v.archer) {
        if (!g.isNight && !g.law.hostile(v)) v.hp = v.maxHp ?? VILLAGER_HP;
        this.keepWatch(v, dt);
        continue;
      }
      if (v.guard && this.defend(v, dt)) continue;
      if (!g.isNight) v.hp = v.maxHp ?? VILLAGER_HP; // a day's rest mends them
      if (v.guard && this.returning(v, dt)) continue;
      if (!v.guard && this.flee(v, dt)) continue;
      if (toPlayer < 3) {
        // someone is here: stop and face them
        v.dir = Math.atan2(p.x - v.x, p.z - v.z);
        continue;
      }
      if ((v.wait -= dt) > 0) continue;
      // one who keeps to their place walks back to it, if a fright moved them, and stays
      if (v.still && Math.hypot(v.x - v.home.x, v.z - v.home.z) < 0.3) continue;
      if (!v.goal) {
        const a = Math.random() * Math.PI * 2, r = v.still ? 0 : Math.random() * 2.5;
        v.goal = { x: v.home.x + Math.cos(a) * r, z: v.home.z + Math.sin(a) * r };
      }
      const dx = v.goal.x - v.x, dz = v.goal.z - v.z, d = Math.hypot(dx, dz);
      if (d < 0.15) {
        v.goal = null;
        v.wait = 1.5 + Math.random() * 4;
        continue;
      }
      const step = Math.min(d, dt * 0.9), nx = v.x + (dx / d) * step, nz = v.z + (dz / d) * step;
      const floor = this.floorAt(v, nx, nz);
      if (floor === null || g.blocked(nx, nz, 0.25, true, v.y)) {
        v.goal = null;
        v.wait = 1;
        continue;
      }
      v.x = nx;
      v.z = nz;
      v.y = floor;
      v.dir = Math.atan2(dx, dz);
      v.moving = true;
    }
  }
}
