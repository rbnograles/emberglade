// The house types a village is built from, each one recognisable at a glance: the cozy cottage with
// its cross gable, the tall grain silo, the windmill and its farmhouse, the headman's manor, the log
// cottage of the pines, the flat-roofed stucco house of the sands, the shop and the stable. Each is
// laid out round a plot's centre (px, pz) facing its street, in a frame where u runs across the front
// and v runs toward the street (+v is the street side).
import { hash2 } from '../core/noise.js';
import { timberHouse, roofOver, roundTower } from './structures.js';
import { turnedRoof, roofItem, roofTurn } from './castle-roofs.js';

const placed = (t, extra = {}) => ({ t, placed: true, ...extra });
const facing = (dx, dz) => (Math.abs(dx) >= Math.abs(dz) ? (dx > 0 ? 0 : 2) : (dz > 0 ? 1 : 3));

export const HOUSE_TYPES = ['plain', 'cottage', 'towerHouse', 'windmill', 'manor', 'logCottage', 'stuccoHouse', 'shop', 'stable'];

// Which types a village's outer plots draw from, by the land it stands on. A type listed twice comes
// up twice as often. The manor is not drawn: one plot per village is given it (see village()).
const DISTRICT = {
  meadow: ['plain', 'cottage', 'towerHouse', 'shop', 'plain', 'cottage', 'windmill'],
  autumn: ['cottage', 'plain', 'towerHouse', 'shop', 'windmill', 'cottage'],
  blossom: ['cottage', 'stable', 'plain', 'shop', 'windmill', 'cottage'],
  pine: ['logCottage', 'logCottage', 'towerHouse', 'plain', 'windmill', 'shop'],
  sand: ['stuccoHouse', 'stuccoHouse', 'shop', 'towerHouse', 'stuccoHouse'],
  highland: ['plain', 'towerHouse', 'logCottage', 'cottage', 'shop'],
};

// A village's look, by its land. Meadows keep the three styles they always had, picked as before.
const REGION_STYLES = {
  pine: (pick) => ({ base: 'stone_wall', upper: 'log_wall', roof: pick < 0.5 ? 'shingle' : 'castle', floor: 'wood_floor', spire: '' }),
  sand: () => ({ base: 'stucco_wall', upper: 'stucco_wall', roof: 'clay', floor: 'stone_floor', spire: '_red' }),
  blossom: (pick) => ({ base: 'stone_wall', upper: 'timber_wall', roof: pick < 0.5 ? 'clay' : 'castle', floor: 'wood_floor', spire: '_red' }),
  autumn: (pick) => ({ base: pick < 0.5 ? 'brick_wall' : 'stone_wall', upper: 'timber_wall', roof: 'shingle', floor: 'wood_floor', spire: '' }),
};
export const styleFor = (biome, pick, meadowStyles) => REGION_STYLES[biome]?.(pick) ?? meadowStyles[(pick * meadowStyles.length) | 0];

// The type for one plot: rolled from its spot, and rolled again until it differs from the plots
// already built beside it. Only one windmill stands in a village.
export function pickHouseType(px, pz, biome, neighbours, windmillTaken) {
  const list = DISTRICT[biome] ?? DISTRICT.highland;
  const ok = (t) => !neighbours.includes(t) && !(t === 'windmill' && windmillTaken);
  for (let k = 0; k < 8; k++) {
    const t = list[(hash2(px, pz, 661 + k) * list.length) | 0];
    if (ok(t)) return t;
  }
  return list.find(ok) ?? HOUSE_TYPES.find(ok);
}

// The frame of a plot: world spots for (u, v), a box for a span of them, and its cells.
function frameOf(plan, px, pz, front) {
  const at = { s: (u, v) => [px + u, pz + v], n: (u, v) => [px - u, pz - v], e: (u, v) => [px + v, pz - u], w: (u, v) => [px - v, pz + u] }[front];
  const rect = (u0, u1, v0, v1) => {
    const [ax, az] = at(u0, v0), [bx, bz] = at(u1, v1);
    return { x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz) };
  };
  const [ox, oz] = at(0, 0), [fx, fz] = at(0, 1), [rx, rz] = at(1, 0);
  return { at, rect, front, cell: (u, v, l) => plan.level(...at(u, v), l), out: [fx - ox, fz - oz], side: [rx - ox, rz - oz] };
}

// A roof laid with roofOver has trim at both gable ends. Where one end runs into a bigger roof, that
// end goes back to plain courses.
function untrim(c, ridgeTurn) {
  if (!c.roof) return;
  const base = roofItem(c.roof), t = roofTurn(c.roof);
  if (/_gable_[lr]_/.test(base)) c.roof = turnedRoof(base.replace(/_gable_[lr]_/, '_slope_'), t);
  else if (base.includes('_ridge_end_')) c.roof = turnedRoof(base.replace('_ridge_end_', '_ridge_'), ridgeTurn);
}

const redden = (f, u0, u1, v0, v1, top) => {
  for (let l = 0; l <= top; l++) for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) {
    const c = f.cell(u, v, l);
    if (c.obj?.t === 'window') c.obj = { ...c.obj, t: 'window_red' };
  }
};

const BUILD = {
  // The Cozy Winter House: a symmetric front with a cross gable over the door, two dormers, red
  // window frames and a brick chimney.
  cottage(plan, f, style) {
    timberHouse(plan, { ...f.rect(-4, 4, -3, 3), front: f.front, storeys: 2, style: { ...style, upper: 'wood_wall' }, chimney: true, stack: 'brick_wall', dormers: false });
    const out = { rotation: facing(...f.out) };
    // the bay: its walls stand a row out from the front, a window over the door, and the room behind opens into it
    for (const u of [-1, 1]) for (const l of [0, 1]) f.cell(u, 4, l).obj = placed(l ? 'wood_wall' : style.base);
    f.cell(0, 4, 1).obj = placed('window', out);
    f.cell(0, 4, 1).floor = null;
    f.cell(0, 3, 1).obj = null;
    f.cell(0, 3, 1).floor = 'wood_floor';
    for (const u of [-1, 1]) {
      const c = f.cell(u, 5, 0);
      if (!c.obj) c.obj = placed('lantern');
    }
    // its own little roof, ridge across the main one, running back into the main slope
    const across = f.out[0] ? 'x' : 'z', r = f.rect(-2, 2, 2, 5);
    roofOver(plan, r.x0, r.x1, r.z0, r.z1, 1, style.roof, across, true);
    for (let u = -2; u <= 2; u++) untrim(f.cell(u, 2, 1), across === 'x' ? 0 : 1);
    for (const u of [-3, 3]) {
      const c = f.cell(u, 3, 1);
      if (c.roof?.includes('_slope_1')) c.roof = c.roof.replace('_slope_1', '_dormer_1');
    }
    redden(f, -5, 5, -4, 5, 1);
  },

  // The grain silo: tall and narrow, a stone base, a braced timber top storey, and a hoist beam out
  // of the front gable with a lantern on its chain.
  towerHouse(plan, f, style) {
    timberHouse(plan, { ...f.rect(-2, 2, -2, 2), front: f.front, storeys: 4, style: { ...style, base: 'stone_wall', upper: 'timber_wall' }, gableFront: true, furnish: false });
    for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) {
      const c = f.cell(u, v, 3);
      if (c.obj?.t === 'timber_wall') c.obj = placed('timber_wall_brace');
    }
    f.cell(1, 0, 2).obj = placed('stairs', { rotation: facing(...f.out) });
    f.cell(1, 0, 3).floor = null;
    for (const [u, v, l, t] of [[-1, -1, 0, 'chest'], [1, -1, 0, 'chest'], [1, 1, 0, 'cabinet'], [-1, -1, 1, 'bed'], [1, 1, 1, 'lamp'], [-1, -1, 2, 'chest'], [-1, 1, 3, 'chest']]) f.cell(u, v, l).obj = placed(t);
    f.cell(0, 3, 3).obj = placed('hoist_beam', { rotation: facing(...f.out) });
  },

  // The windmill farmhouse: a stone-footed timber mill tower under a cap roof with its sails on the
  // front, and a lower farmhouse wing beside it.
  windmill(plan, f, style) {
    timberHouse(plan, { ...f.rect(-5, 1, -1, 3), front: f.front, storeys: 1, style, chimney: true, porch: true });
    const T = 4;
    for (let l = 0; l <= T; l++) for (let v = -3; v <= 1; v++) for (let u = 2; u <= 6; u++) {
      const edge = u === 2 || u === 6 || v === -3 || v === 1, c = f.cell(u, v, l);
      c.roof = null;
      if (!edge) {
        c.obj = null;
        c.floor = l ? 'wood_floor' : 'stone_floor';
        continue;
      }
      const look = l && (u === 4 || v === -1) && !(u === 2 && v === -1);
      const out = u === 2 ? [-f.side[0], -f.side[1]] : u === 6 ? f.side : v === 1 ? f.out : [-f.out[0], -f.out[1]];
      c.obj = look ? placed('window', { rotation: facing(...out) }) : placed(l ? 'timber_wall' : 'stone_wall');
      c.floor = l ? null : 'stone_floor';
    }
    f.cell(4, 1, 0).obj = placed('door', { open: false, rotation: f.out[0] ? 1 : 0 });
    for (let l = 0; l < T; l++) {
      const [u, v] = l % 2 ? [5, -1] : [3, -1];
      f.cell(u, v, l).obj = placed('stairs', { rotation: facing(...(l % 2 ? [-f.out[0], -f.out[1]] : f.out)) });
      f.cell(u, v, l + 1).floor = null;
    }
    for (const [u, v, l, t] of [[5, 0, 0, 'chest'], [3, 0, 0, 'workbench'], [3, -2, 1, 'chest'], [5, -2, 2, 'bed'], [3, 0, 3, 'chest'], [4, 0, T, 'lamp']]) f.cell(u, v, l).obj = placed(t);
    // a tight cap, no wider than the tower, so the sails stand clear of it
    const r = f.rect(2, 6, -3, 1);
    roofOver(plan, r.x0, r.x1, r.z0, r.z1, T, style.roof === 'clay' ? 'clay' : 'shingle');
    f.cell(4, 2, T).obj = placed('windmill_sails', { rotation: facing(...f.out) });
    for (let v = 2; v <= 4; v++) {
      const c = f.cell(4, v, 0);
      if (!c.obj) c.floor = 'stone_floor';
    }
  },

  // The headman's manor: a stone hall under a steep slate roof with dormers, crenellated square
  // turrets at its four corners, and an entrance tower on the front.
  manor(plan, f) {
    const stone = { base: 'stone_wall', upper: 'stone_wall', roof: 'castle', floor: 'stone_floor' };
    timberHouse(plan, { ...f.rect(-5, 5, -3, 3), front: f.front, storeys: 2, style: stone, chimney: 2, dormers: true });
    const turret = (u, v, top, doors = []) => {
      const [x, z] = f.at(u, v);
      for (let dv = -1; dv <= 1; dv++) for (let du = -1; du <= 1; du++) for (let l = 0; l <= top; l++) f.cell(u + du, v + dv, l).roof = null;
      roundTower(plan, x, z, 1, top, { wall: 'stone_wall', spire: null, square: true, crown: true, doors });
    };
    for (const u of [-5, 5]) for (const v of [-3, 3]) {
      turret(u, v, 3);
      f.cell(u, v, 3).obj = null; // the corner turrets stand dark; only the gate tower burns a brazier
    }
    turret(0, 4, 4, [[...f.at(0, 5), 0], [...f.at(0, 3), 0]]);
    for (const u of [-2, 2]) {
      const c = f.cell(u, 5, 0);
      if (!c.obj) c.obj = placed('lantern');
    }
    for (let v = 6; v <= 7; v++) {
      const c = f.cell(0, v, 0);
      if (!c.obj) c.floor = 'stone_floor';
    }
  },

  // A pine-country cottage of round logs with a chimney at either end.
  logCottage(plan, f, style) {
    timberHouse(plan, { ...f.rect(-4, 4, -3, 3), front: f.front, storeys: 2, style: { ...style, base: 'log_wall', upper: 'log_wall', floor: 'wood_floor' }, chimney: 2, porch: true });
  },

  // A whitewashed house of the sands, flat-roofed, with a terrace behind a parapet on top.
  stuccoHouse(plan, f, style) {
    timberHouse(plan, { ...f.rect(-4, 4, -3, 3), front: f.front, storeys: 2, style: { ...style, base: 'stucco_wall', upper: 'stucco_wall', floor: 'stone_floor' }, flat: true });
    for (const u of [-3, 3]) f.cell(u, -2, 2).obj = placed('planter', { rotation: facing(...f.out) });
  },

  // A shop: a stall under a striped awning either side of its door, on the street.
  shop(plan, f, style, roll) {
    timberHouse(plan, { ...f.rect(-4, 4, -3, 3), front: f.front, storeys: 2, style, gableFront: true, chimney: true });
    const awning = roll < 0.5 ? 'awning_red' : 'awning_green';
    for (const u of [-3, -2, 2, 3]) f.cell(u, 4, 0).obj = placed(awning, { rotation: facing(...f.out) });
  },

  // A stable: a low plank barn open along its front in stalls, with hay at the back and a trough
  // in each.
  stable(plan, f, style) {
    timberHouse(plan, { ...f.rect(-4, 4, -2, 2), front: f.front, storeys: 1, style: { ...style, base: 'wood_wall', upper: 'wood_wall', floor: 'wood_floor' }, furnish: false, hollow: true });
    for (const u of [-3, -1, 1, 3]) f.cell(u, 2, 0).obj = null;
    // plank pillars between the stalls, not windows, and no flower boxes on a stable
    for (const u of [-2, 2]) {
      f.cell(u, 2, 0).obj = placed('wood_wall');
      if (f.cell(u, 3, 0).obj?.t === 'planter') f.cell(u, 3, 0).obj = null;
    }
    f.cell(0, 2, 0).obj = placed('gate');
    for (const u of [-2, 2]) for (const v of [-1, 0]) f.cell(u, v, 0).obj = placed('fence');
    for (const u of [-3, -1, 1, 3]) {
      f.cell(u, -1, 0).obj = placed('hay_bale');
      f.cell(u, 1, 0).obj = placed('trough', { rotation: facing(...f.out) });
    }
  },
};

// Builds a house of a type on the plot centred at (px, pz) facing `front`.
export function buildHouse(plan, type, px, pz, front, style) {
  BUILD[type](plan, frameOf(plan, px, pz, front), style, hash2(px, pz, 669));
}
