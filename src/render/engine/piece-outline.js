// The outline round whatever a swing would take on a tile: a wall, a window, a door, a floor, a
// roof piece, a rock or a crop. The ground has its own outline (the block a pickaxe or shovel
// would dig); this is the same thing for what is built or grows on top of it, on any storey.
import { OBJECTS } from '../../world/features/objects.js';
import { ITEMS } from '../../game/equipment/items.js';
import { roofItem, roofTurn } from '../../world/settlements/castle-roofs.js';
import { STOREY, isSeat, seatY } from '../../world/generation/worldstate.js';
import { hash2 } from '../../core/noise.js';
import { doorTurn, STAIR_TURN, turnOf } from '../environment/chunks.js';

// The piece a left click on this tile and level works on, in the order Game.primary and
// Game.primaryUpper take them: a roof (with a roof in hand, or with empty hands and nothing standing
// there), then what stands there, then the floor. Returns { kind, obj, floor, roof, level, y } or null.
export function swingPiece(game, x, z, level) {
  const w = game.world, def = game.held ? ITEMS[game.held.id] : null;
  const obj = w.getAt(x, z, level), roof = w.getRoof(x, z, level), floor = w.getFloor(x, z, level);
  const tile = game.gen.tile(x, z);
  // things in the sea rest on its bed, as the chunk mesh draws them
  const y = isSeat(level) ? seatY(level) : level ? tile.h + level * STOREY : tile.water ? tile.bed : tile.h;
  if (roof && (def?.roof || (!obj && !def))) return { kind: 'roof', roof, level, y };
  if (obj) return { kind: 'object', obj, level, y };
  if (floor) return { kind: 'floor', floor, level, y };
  return null;
}

// Where the chunk mesh puts the model(s) of this piece: [{ m, x, y, z, rot, scale }]. This mirrors
// Chunks.buildObjects, so the box hugs what is drawn.
function placements(models, world, piece, x, z) {
  const { y, level } = piece, px = x + 0.5, pz = z + 0.5;
  const at = (key, extra = {}) => (models.has(key) ? [{ m: models.get(key), x: px, y, z: pz, ...extra }] : []);
  if (piece.kind === 'roof') return at(roofItem(piece.roof), { rot: roofTurn(piece.roof), y: y + STOREY });
  if (piece.kind === 'floor') return at(piece.floor);
  const obj = piece.obj, t = obj.t, ground = level === 0;
  const od = OBJECTS[t];
  if (t === 'gate' || od?.gate) return at(t + (obj.open ? '_open' : ''), { rot: t === 'gate' ? 0 : turnOf(obj) });
  if (t === 'door' || od?.door) {
    return at(t + (obj.open === true ? '_open' : '_closed'), { rot: doorTurn(world, x, z, obj, level) });
  }
  if (t === 'fence' || od?.fence) {
    const arms = ground ? [[1, 0], [0, -1], [-1, 0], [0, 1]].flatMap(([dx, dz], rot) => {
      const nt = world.get(x + dx, z + dz)?.t;
      return nt === 'fence' || OBJECTS[nt]?.fence ? at(t + '_arm', { rot }) : [];
    }) : [];
    return [...at(t + '_post'), ...arms];
  }
  if (t === 'soil') {
    const crop = obj.crop >= 0 ? at((!obj.species || obj.species === 'wheat' ? 'crop' : obj.species) + obj.crop, { y: y + 0.07 }) : [];
    return [...at(obj.wet ? 'soil_wet' : 'soil'), ...crop];
  }
  if (!ground || (obj.placed && t !== 'flower')) {
    return at(t, { rot: OBJECTS[t]?.stairs ? STAIR_TURN[obj.rotation ?? 0] : turnOf(obj) });
  }
  // something that grew here: the same turn, size and nudge the chunk mesh gives it
  const small = t === 'flower' || t === 'tallgrass' || t === 'stick' || t === 'pebble' || t === 'clam' || t === 'glowcap';
  const j = small ? 0.25 : 0, alt = t + '#' + ((hash2(x, z, 95) * 3) | 0);
  const blockAligned = t.startsWith('tree_') || t.startsWith('rock_') || t === 'boulder' || t === 'cave_spire';
  const key = t === 'flower' ? 'flower' + (obj.v ?? 0) : models.has(alt) ? alt : t;
  return models.has(key) ? [{
    m: models.get(key), x: px + (hash2(x, z, 93) - 0.5) * j, y, z: pz + (hash2(x, z, 94) - 0.5) * j,
    rot: (hash2(x, z, 91) * 4) | 0, scale: blockAligned ? 1 : 0.9 + hash2(x, z, 92) * 0.2,
  }] : [];
}

// The extent of a built model in its own frame, worked out once.
const EXTENT = new WeakMap();
function extentOf(m) {
  let e = EXTENT.get(m);
  if (e) return e;
  e = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let k = 0; k < m.nv; k++) {
    for (let a = 0; a < 3; a++) {
      const v = m.pos[k * 3 + a];
      if (v < e[a]) e[a] = v;
      if (v > e[a + 3]) e[a + 3] = v;
    }
  }
  EXTENT.set(m, e);
  return e;
}

// The world-space box round a piece: { min: [x, y, z], max: [x, y, z] }. A piece with no model is
// given its tile, as tall as the thing is.
export function pieceBox(models, world, piece, x, z) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const p of placements(models, world, piece, x, z)) {
    if (!p.m?.nv) continue;
    const [x0, y0, z0, x1, y1, z1] = extentOf(p.m), s = p.scale ?? 1, rot = p.rot ?? 0;
    // the quarter turn mergeModels applies: x' = a*x + b*z, z' = -b*x + a*z
    const a = rot === 0 ? 1 : rot === 2 ? -1 : 0, b = rot === 1 ? 1 : rot === 3 ? -1 : 0;
    for (const [cx, cz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) {
      const wx = (a * cx + b * cz) * s + p.x, wz = (-b * cx + a * cz) * s + p.z;
      min[0] = Math.min(min[0], wx); max[0] = Math.max(max[0], wx);
      min[2] = Math.min(min[2], wz); max[2] = Math.max(max[2], wz);
    }
    min[1] = Math.min(min[1], y0 * s + p.y);
    max[1] = Math.max(max[1], y1 * s + p.y);
  }
  if (min[0] <= max[0]) return { min, max };
  const tall = piece.kind === 'object' ? OBJECTS[piece.obj.t]?.top ?? STOREY : 0.1;
  return { min: [x, piece.y, z], max: [x + 1, piece.y + tall, z + 1] };
}
