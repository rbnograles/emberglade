// The distant ring: past the chunks drawn in full, a ring of cheap stand-ins out to about 120 tiles,
// so forests, towns and castles are seen from far off instead of bare coloured hills. Each is the
// ground, the water surface and the larger things standing on it (trees, rocks, walls, houses and
// their roofs, the first storey of a tower) merged into three meshes, with no shadows, no small
// plants, no storeys above the first and nothing the cursor can point at. When the player comes
// near, the full chunk is built first and the stand-in goes after, so there is never a hole.
//
// The stand-ins are drawn in pages (render/batch-pages.js): a few draws for the whole ring, one a
// page, instead of one a mesh (~130 a frame). Each chunk is still culled on its own.
import * as THREE from 'three';
import { hash2 } from '../../core/noise.js';
import { buildTerrain, CHUNK } from './terrain.js';
import { toGeometry, turnOf, doorTurn, ahead, viewBounds, viewRadius, sidesFinder } from './chunks.js';
import { mergeModels } from '../engine/voxel.js';
import { roofItem, roofTurn } from '../../world/settlements/castle-roofs.js';
import { STOREY } from '../../world/generation/worldstate.js';
import { OBJECTS } from '../../world/features/objects.js';
import { glancingWater } from '../effects/surface-fx.js';
import { BatchPages } from '../engine/batch-pages.js';
import { dewhavenTotemModel } from './homestead.js';
import { deepTest, indoorTest, shellPiece } from './interiors.js';
import { boxable, boxModel } from './far-models.js';

// too small to see from a hundred tiles, and many: left out
const SMALL = /^(flower|tallgrass|stick|pebble|clam|glowcap|vine|crop|soil|torch)/;

// What one chunk's rows share while they are listed: which storeys are indoors, and what hides the
// sides of a wall. Made once a chunk, since a chunk is listed a row at a time.
const chunkContext = (world, gen) => ({ indoors: indoorTest(world), deep: deepTest(gen), sidesOf: sidesFinder(world, gen) });

const addDistantRow = (world, gen, models, cx, z, out, ctx = chunkContext(world, gen)) => {
  const model = (id) => (models.has(id) ? models.get(id) : null);
  const add = (id, x, y, z, rot = 0, scale = 1, sides = undefined, box = false) => {
    const m = box && models.has(id) ? boxModel(models.get(id)) : model(id);
    if (!m || ctx.deep(Math.floor(x), Math.floor(z), y)) return;
    out.push(sides ? { m, x, y, z, rot, scale, sides } : { m, x, y, z, rot, scale });
  };
  // Nothing inside a building shows from this far; a wall's faces against its neighbours are left out.
  const addPlaced = (obj, x, y, z, level, water = false) => {
    if (!shellPiece(obj.t) && ctx.indoors(x, z, level)) return;
    const od = OBJECTS[obj.t];
    const door = obj.t === 'door' || !!od?.door;
    const fence = obj.t === 'fence' || !!od?.fence;
    const gate = obj.t === 'gate' || !!od?.gate;
    const id = door ? obj.t + (obj.open === true ? '_open' : '_closed')
      : fence ? obj.t + '_post'
        : gate ? obj.t + (obj.open ? '_open' : '')
          : obj.t;
    const box = boxable(obj.t); // walls, stairs and doors as plain boxes
    add(id, x + 0.5, y, z + 0.5, door ? doorTurn(world, x, z, obj, level) : gate && obj.t === 'gate' ? 0 : turnOf(obj), 1, od?.block && !water ? ctx.sidesOf(x, z, level) : undefined, box);
  };
  for (let x = cx * CHUNK; x < (cx + 1) * CHUNK; x++) {
    const tile = gen.tile(x, z), px = x + 0.5, pz = z + 0.5;
    const roof = world.getRoof(x, z);
    if (roof) add(roofItem(roof), px, tile.h + STOREY, pz, roofTurn(roof));
    // Include up to 3 unit layers (matching the old 1.5-2 storey distant silhouette) on the 1x1x1 grid.
    for (const l of [1, 2, 3]) {
      const up = world.cell(x, z, l);
      if (!up) continue;
      if (up.obj && !SMALL.test(up.obj.t)) addPlaced(up.obj, x, tile.h + l * STOREY, z, l);
      if (up.roof) add(roofItem(up.roof), px, tile.h + (l + 1) * STOREY, pz, roofTurn(up.roof));
    }
    const obj = world.get(x, z);
    if (!obj || obj.t === 'empty' || SMALL.test(obj.t)) continue;
    const y = tile.water ? tile.bed : tile.h;
    if (obj.t === 'dewhaven_totem') {
      add(dewhavenTotemModel(obj), px, y, pz);
      continue;
    }
    if (obj.placed) {
      addPlaced(obj, x, y, z, 0, !!tile.water);
      continue;
    }
    // grown things look as they do close up: the same variant, turn and size (see Chunks.buildObjects)
    const alt = obj.tier ? obj.t + '@' + obj.tier : obj.t + '#' + ((hash2(x, z, 95) * 3) | 0);
    const tall = obj.t.startsWith('tree_');
    add(models.has(alt) ? alt : obj.t, px, y, pz, (hash2(x, z, 91) * 4) | 0, tall ? 0.8 + hash2(x, z, 92) * 0.5 : 0.85 + hash2(x, z, 92) * 0.3);
  }
};

// What a distant chunk draws: [{ m, x, y, z, rot, scale }], ready for mergeModels.
export function distantList(world, gen, models, cx, cz) {
  const out = [], ctx = chunkContext(world, gen);
  for (let z = cz * CHUNK; z < (cz + 1) * CHUNK; z++) addDistantRow(world, gen, models, cx, z, out, ctx);
  return out;
}

export class DistantChunks {
  // chunks: the full chunks, for their materials (the same shaders, so nothing new to compile)
  constructor(scene, game, models, chunks) {
    this.scene = scene;
    this.world = game.world;
    this.gen = game.gen;
    this.models = models;
    this.landMat = chunks.terrainMat;
    this.objectMat = chunks.objectMat;
    this.waterMat = glancingWater(new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, opacity: chunks.waterMat.opacity }), chunks.time);
    // a page each: land ~1,100 vertices a chunk, water up to ~1,000, objects ~25,000 (up to ~330,000
    // in a city: a chunk bigger than a page is a mesh of its own)
    this.pages = {
      land: new BatchPages(scene, this.landMat, { vertices: 1 << 17, instances: 128 }),
      water: new BatchPages(scene, this.waterMat, { vertices: 1 << 15, instances: 64 }),
      objects: new BatchPages(scene, this.objectMat, { vertices: 1 << 19, instances: 64 }),
    };
    this.map = new Map();
    this.version = 0; // counts the chunks built and let go, for what is cut out round them
    this.reach = 0; // how far out, in tiles, everything is built (full or distant)
    this.dirty = new Set();
    this.failed = new Set(); // chunks that threw while building: left as far land until changed
    this.pending = null; // one cold chunk prepared a row at a time before its meshes are published
    this.world.onChange((x, z) => {
      const key = Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK);
      if (this.map.has(key)) this.dirty.add(key);
      this.failed.delete(key);
    });
  }

  // radius / fullRadius: chunks out from the player's own. isFull(cx, cz): is a full chunk built there?
  // ms: time this frame may spend building. heading: { x, z } while travelling fast, or null.
  // within(cx, cz): when given, only the chunks it accepts are built and kept (the Sunken Colosseum's pit).
  update(px, pz, { radius, fullRadius, ms, heading, isFull, within = null, view = null }) {
    const ccx = Math.floor(px / CHUNK), ccz = Math.floor(pz / CHUNK);
    // let go of those with a full chunk in their place, and those left behind
    for (const [key, c] of this.map) {
      const ring = viewRadius(c.cx - ccx, c.cz - ccz, view);
      if (isFull(c.cx, c.cz) || ring > radius + 1 || radius <= fullRadius || (within && !within(c.cx, c.cz))) this.drop(key, c);
    }
    if (radius <= fullRadius) {
      this.reach = 0;
      this.pending = null;
      return;
    }
    const missing = [];
    const len = heading ? Math.hypot(heading.x, heading.z) : 0, hx = len ? heading.x / len : 0, hz = len ? heading.z / len : 0;
    const bound = viewBounds(radius, view);
    for (let dz = -bound; dz <= bound; dz++) {
      for (let dx = -bound; dx <= bound; dx++) {
        const ring = viewRadius(dx, dz, view);
        if (ring <= fullRadius || ring > radius) continue;
        const cx = ccx + dx, cz = ccz + dz, key = cx + ',' + cz;
        if (this.map.has(key) || isFull(cx, cz) || this.failed.has(key) || (within && !within(cx, cz))) continue;
        const d2 = dx * dx + dz * dz;
        missing.push([len ? ahead(d2, dx, dz, hx, hz) : d2, cx, cz, d2]);
      }
    }
    missing.sort((a, b) => a[0] - b[0]);
    const start = performance.now();
    let built = 0;
    if (!Number.isFinite(ms)) {
      while (built < missing.length) {
        const [, cx, cz] = missing[built++];
        this.build(cx, cz);
      }
      this.pending = null;
    } else if (missing.length) {
      const [, cx, cz] = missing[0], key = cx + ',' + cz;
      if (!this.pending || this.pending.key !== key) this.pending = { key, cx, cz, row: 0, list: [], ctx: chunkContext(this.world, this.gen) };
      if (this.pending.row < CHUNK) {
        do {
          addDistantRow(this.world, this.gen, this.models, cx, cz * CHUNK + this.pending.row, this.pending.list, this.pending.ctx);
          this.pending.row++;
        } while (this.pending.row < CHUNK && performance.now() - start < ms);
      } else {
        this.build(cx, cz, this.pending.list);
        this.pending = null;
        built = 1;
      }
    } else {
      this.pending = null;
    }
    const left = missing.slice(built).reduce((m, e) => Math.min(m, e[3]), Infinity);
    this.reach = (left === Infinity ? radius : Math.max(0, Math.sqrt(left) - 1.2)) * CHUNK;
    // changed chunks, nearest first, with what time is left
    if (this.dirty.size) {
      const todo = [...this.dirty].map((key) => this.map.get(key)).filter(Boolean)
        .sort((a, b) => Math.hypot(a.cx - ccx, a.cz - ccz) - Math.hypot(b.cx - ccx, b.cz - ccz));
      for (const c of todo) {
        if (performance.now() - start >= ms) break;
        this.dirty.delete(c.cx + ',' + c.cz);
        this.drop(c.cx + ',' + c.cz, c);
        this.build(c.cx, c.cz);
      }
      for (const key of this.dirty) if (!this.map.has(key)) this.dirty.delete(key);
    }
  }

  build(cx, cz, preparedList = null) {
    const key = cx + ',' + cz;
    try {
      const t = buildTerrain(this.gen, cx, cz);
      const list = preparedList ?? distantList(this.world, this.gen, this.models, cx, cz);
      const merged = list.length ? toGeometry(mergeModels(list)) : null;
      // each into its page (a handle to take it out by); the geometries are let go after
      const land = this.pages.land.add(toGeometry(t.land));
      const water = t.water.pos.length ? this.pages.water.add(toGeometry(t.water)) : null;
      const objects = merged ? this.pages.objects.add(merged) : null;
      this.map.set(key, { cx, cz, land, water, objects });
      this.version++;
    } catch (err) {
      this.failed.add(key);
      if (!this.warned) console.warn('A distant chunk could not be built and is left as far land', key, err);
      this.warned = true;
    }
  }

  drop(key, c) {
    if (this.pending?.key === key) this.pending = null;
    if (c.land) this.pages.land.remove(c.land);
    if (c.water) this.pages.water.remove(c.water);
    if (c.objects) this.pages.objects.remove(c.objects);
    this.map.delete(key);
    this.dirty.delete(key);
    this.version++;
  }

  dispose() {
    for (const [key, c] of this.map) this.drop(key, c);
    for (const pages of Object.values(this.pages)) pages.dispose();
    this.waterMat.dispose();
  }
}
