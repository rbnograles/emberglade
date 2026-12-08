import { roofItem, roofTurn } from '../../world/settlements/castle-roofs.js';
import { WATER_GLANCE } from '../effects/surface-fx.js';
import * as THREE from 'three';
import { hash2 } from '../../core/noise.js';
import { buildTerrain, CHUNK } from './terrain.js';
import { mergeModels, rgb } from '../engine/voxel.js';
import { isTreasure } from '../../world/features/chests.js';
import { ROCK_COLORS } from '../../world/terrain/biomes.js';
import { OBJECTS } from '../../world/features/objects.js';
import { dewhavenTotemModel, sealModel } from './homestead.js';
import { STOREY, TOP_LEVEL, seatY } from '../../world/generation/worldstate.js';
import { vineAt, SIDES } from '../../world/terrain/vines.js';
import { gridRaycast } from '../engine/ray-grid.js';
import { addSeeThrough, seeThroughUniforms } from '../cameras/follow-camera.js';

// Stairs are sculpted rising toward +x. Their saved rotation (0 +x, 1 +z, 2 -x, 3 -z) as quarter turns for the mesh builder.
export const STAIR_TURN = [0, 3, 2, 1];
// Everything else is sculpted with its front toward +z; the same saved rotation names where the front faces.
export const FRONT_TURN = [1, 0, 3, 2];
// Quarter turns that bring a sculpture's front (+z) round to face +x, -x, +z, -z: a vine on the face toward that side.
const VINE_TURN = [1, 3, 0, 2];
// Quarter turns for the mesh builder of a placed thing. Things saved before turning existed have no rotation and stay as they were.
export const turnOf = (obj) => (obj.rotation === undefined ? 0 : (OBJECTS[obj.t].stairs ? STAIR_TURN : FRONT_TURN)[obj.rotation]);

/**
 * How: Converts a door's saved axis into a quarter turn around the tile center.
 * Why: Older ground doors get their axis from the walls when no rotation was saved.
 * Benefits: Close meshes, distant meshes and selection outlines agree.
 * @param {WorldState} world - Source of adjacent walls.
 * @param {number} x - Tile X.
 * @param {number} z - Tile Z.
 * @param {Object} door - Door state.
 * @param {number|string} [level=0] - Door level.
 * @returns {number} Mesh quarter turn.
 */
export function doorTurn(world, x, z, door, level = 0) {
  const alongZ = door.rotation ?? (level === 0 &&
    (OBJECTS[world.get(x, z - 1)?.t]?.block || OBJECTS[world.get(x, z + 1)?.t]?.block));
  return alongZ ? 3 : 0;
}

export { CHUNK };
// Built pieces that press flat against their neighbours, so the faces between them can be left out
// (see mergeModels), and those that fill the whole tile under them, hiding the top of what they stand on.
const FILLS_TILE = new Set([
  'wood_wall', 'spruce_wall', 'birch_wall', 'blossom_wall', 'acacia_wall', 'dark_oak_wall',
  'stone_wall', 'cobblestone_wall', 'stone_brick_wall', 'deepslate_wall', 'sandstone_wall',
  'brick_wall', 'timber_wall', 'timber_wall_jetty', 'timber_wall_brace', 'log_wall', 'dark_oak_log',
  'stucco_wall', 'fieldstone_wall', 'chimney_cap', 'coral_wall', 'battlement',
  'cracked_brick_wall', 'ruin_wall', 'ruin_stub',
]);
const flush = (t) => !!OBJECTS[t]?.block;
// How far up the side of its tile a piece hides the face of the next one: a wall the whole storey,
// a parapet its base, a floor its own thickness.
// A broken piece covers only up to its jagged top course, so no hidden face shows through a lost brick.
const coverOf = (obj) => (!obj || !FILLS_TILE.has(obj.t) ? 0 : obj.t === 'battlement' ? 0.5 : obj.t === 'fieldstone_wall' ? 1
  : obj.t === 'ruin_stub' ? 0.5 : obj.t === 'ruin_wall' ? STOREY - 0.5 : STOREY);
const FLOOR_COVER = 0.07;
// the lantern on a hoist beam hangs most of a tile out from its wall, the way the piece faces
const hoistLight = (obj, px, pz) => {
  const [dx, dz] = [[1, 0], [0, 1], [-1, 0], [0, -1]][obj.rotation ?? 1];
  return { x: px + dx * 0.75, z: pz + dz * 0.75 };
};
// How living things move in the wind: sway is how freely, stem the height (above its foot) that stays put.
const WIND_IN = { tree: { sway: 1, stem: 1.2 }, tallgrass: { sway: 1.8, stem: 0.08 }, flower: { sway: 1.5, stem: 0.08 }, bush: { sway: 0.45, stem: 0.25 }, bush_bare: { sway: 0.45, stem: 0.25 }, kelp: { sway: 1.6, stem: 0.1 } };
const RADIUS = 3;
export const FLY_RADIUS = 32; // chunks kept built round an aircraft in the air, and how far ahead tile data is pre-sampled while warming
// How soon a chunk is wanted by a player travelling along (hx, hz): its squared distance d2 (dx, dz
// chunks away), shrunk the more nearly it lies straight ahead. One chunk ahead comes before the one
// beside, two ahead level with one beside, and those behind last; nearer still comes first in each.
export const ahead = (d2, dx, dz, hx, hz) => (d2 ? d2 * (1 - 0.75 * (dx * hx + dz * hz) / Math.sqrt(d2)) : 0);

export function toGeometry({ pos, norm, col, idx, sway, rock, lip }) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (sway) g.setAttribute('sway', new THREE.BufferAttribute(sway, 1));
  if (rock) g.setAttribute('rock', new THREE.BufferAttribute(rock, 1));
  if (lip) g.setAttribute('lip', new THREE.BufferAttribute(lip, 1));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}

// Builds and streams chunk meshes (terrain + objects) around the player.
export class Chunks {
  constructor(scene, game, models) {
    this.scene = scene;
    this.gen = game.gen;
    this.world = game.world;
    this.models = models;
    this.map = new Map();
    this.version = 0; // counts the chunks built and let go, for whatever is cut out round them
    this.game = game;
    // Each storey above the ground, and each storey's roofs, are drawn in a group of their own, so
    // everything above the player can be lifted out of view when they step indoors.
    this.roofGroups = Array.from({ length: TOP_LEVEL + 1 }, () => new THREE.Group());
    this.storeyGroups = [null, ...Array.from({ length: TOP_LEVEL }, () => new THREE.Group())];
    this.roofGroup = this.roofGroups[0];
    this.scene.add(...this.roofGroups, ...this.storeyGroups.slice(1));
    this.dirty = new Set();
    this.shadowRing = 2; // chunks further than this from the player's own cast no shadow (see update)
    this.terrainMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.objectMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    // Window panes: dark glass by day, lit warm from inside once the stars are out (see setGlow).
    this.glassMat = new THREE.MeshLambertMaterial({ color: 0xaedef0, emissive: 0xffd6a6, emissiveIntensity: 0, transparent: true, opacity: 0.36, depthWrite: false, vertexColors: true });
    this.windowGlow = { value: 0 };
    // the layers of the cliffs: four colours each for limestone, earth and sandstone, in that order
    this.rockTints = { value: [ROCK_COLORS.stacks, ROCK_COLORS.table, ROCK_COLORS.canyon].flat().map((hex) => new THREE.Color(...rgb(hex))) };
    // Seconds, for everything that moves by itself: wind in the leaves, waves, the glow of lava.
    this.time = { value: 0 };
    // Wind: each corner carries a sway weight (none for trunks, walls and rocks; more the higher up
    // a crown or a blade of grass it is). Gusts roll across the land, so neighbours move together.
    const WIND = `
      float gust = sin(uTime * 1.5 + windAt.x * 0.55 + windAt.z * 0.4) + 0.5 * sin(uTime * 2.7 + windAt.z * 0.9);
      transformed.x += gust * 0.03 * sway;
      transformed.z += cos(uTime * 1.2 + windAt.x * 0.5 - windAt.z * 0.3) * 0.022 * sway;`;
    const windy = (shader) => {
      shader.uniforms.uTime = this.time;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;\nattribute float sway;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec3 windAt = (modelMatrix * vec4(position, 1.0)).xyz;${WIND}`);
    };
    // the shadow of a swaying tree sways with it
    this.objectDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    this.objectDepth.onBeforeCompile = windy;
    // scenery between the camera and the character is cut away (see addSeeThrough); shadows stay whole
    this.seeThrough = seeThroughUniforms();
    this.objectMat.onBeforeCompile = (shader) => {
      windy(shader);
      addSeeThrough(shader, this.seeThrough);
    };
    this.glassMat.onBeforeCompile = (shader) => {
      addSeeThrough(shader, this.seeThrough);
      shader.uniforms.uWindowGlow = this.windowGlow;
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uWindowGlow;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          if (vColor.b < 0.5) {
            diffuseColor.a = mix(diffuseColor.a, 0.96, uWindowGlow);
            totalEmissiveRadiance = vec3(1.0, 0.4, 0.085) * uWindowGlow * 1.85;
          }`);
    };
    // Where in the world a pixel is, snapped to an eighth of a tile, so every effect below is drawn
    // in little squares that match the voxels. Kept within one 64-tile block so the numbers stay
    // small enough to be exact on a phone.
    const PLACE = {
      vertexHead: '#include <common>\nvarying vec3 vPlace;',
      vertexBody: '#include <begin_vertex>\nvPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      fragmentHead: `#include <common>
        varying vec3 vPlace;
        uniform float uTime;
        float grainAt(vec3 q) { return fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }`,
    };
    const placed = (shader, vertexExtra = '') => {
      shader.uniforms.uTime = this.time;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', PLACE.vertexHead + '\nuniform float uTime;')
        .replace('#include <begin_vertex>', PLACE.vertexBody + vertexExtra);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', PLACE.fragmentHead);
    };

    // Ground: a fine grain, so grass, sand and rock are not flat sheets of one colour; cliffs of
    // the rugged country in layers of rock.
    this.terrainMat.onBeforeCompile = (shader) => {
      placed(shader, '\nvRock = rock;\nvLip = lip;');
      shader.uniforms.rockTints = this.rockTints;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float rock;\nattribute float lip;\nvarying float vRock;\nvarying float vLip;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying float vRock;
          varying float vLip;
          uniform vec3 rockTints[12];`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          if (vRock > 0.5) {
            // layers a tile and a half deep, lying a little higher or lower from one place to the next
            float shift = floor(grainAt(vec3(floor(vPlace.x / 6.0), 3.0, floor(vPlace.z / 6.0))) * 3.0) * 0.5;
            float layer = floor((vPlace.y + shift) / 1.5);
            int tint = (int(vRock + 0.5) - 1) * 4 + int(grainAt(vec3(layer, 5.0, 1.0)) * 3.999);
            diffuseColor.rgb *= rockTints[tint];
            // moss and lichen growing down from the lip, thicker near it, in blotches
            float drop = vLip - vPlace.y;
            if (drop >= 0.0) {
              float reach = 1.0 + 3.5 * grainAt(vec3(floor(vPlace.x * 0.5), 7.0, floor(vPlace.z * 0.5)));
              float amount = clamp(1.0 - drop / reach, 0.0, 1.0);
              float blot = grainAt(floor(vPlace * 6.0));
              amount *= smoothstep(0.2, 0.75, blot + amount * 0.6);
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.30, 0.08), amount * 0.85);
            }
          }
          // Minecraft 16x16 procedural pixel-art surface texture for grass, soil, stone, sand & cliffs
          vec3 faceNorm = normalize(cross(dFdx(vPlace), dFdy(vPlace)));
          vec3 cell = floor(mod(vPlace, 64.0) * 16.0 + 0.001);
          float px = grainAt(cell);
          float coarse = grainAt(floor(cell / 4.0));
          if (abs(faceNorm.y) > 0.5) {
            // Horizontal ground/rock tops: crisp 16x16 pixel blade/pebble dither & subtle tile highlights
            float micro = (px < 0.18) ? 0.86 : (px > 0.82) ? 1.12 : (0.95 + 0.08 * px);
            diffuseColor.rgb *= micro * (0.96 + 0.07 * coarse);
          } else {
            // Vertical faces: Minecraft Grass-Block overhanging turf lip on earthy banks + cobble/soil pixel strata
            float fracY = fract(vPlace.y);
            float colJagger = 0.72 + 0.18 * grainAt(vec3(cell.x, 19.0, cell.z));
            if (vRock < 0.5 && fracY > colJagger && diffuseColor.r > diffuseColor.b * 1.12) {
              // Overhanging turf lip pixels at the top 2..4 rows of a grass/autumn bank
              diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.88, 1.32, 0.78), 0.65);
            } else if (vRock < 0.5 && diffuseColor.r > diffuseColor.b * 1.12) {
              // Textured soil pebbles & root flecks in dirt banks
              float pebble = step(0.89, px);
              diffuseColor.rgb = mix(diffuseColor.rgb * (0.90 + 0.16 * px), diffuseColor.rgb * 1.22, pebble * 0.45);
            } else {
              // Stone / masonry cliff strata crevices on 16x16 grid
              float seam = step(0.75, fract(cell.y * 0.25)) * step(0.65, px);
              diffuseColor.rgb *= (0.90 + 0.16 * px) * (1.0 - 0.14 * seam);
            }
          }`);
    };

    // Lava: slow bright veins crawling through it, and a pulse like breathing.
    this.lavaMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
    this.lavaMat.onBeforeCompile = (shader) => {
      placed(shader);
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec2 at = floor(mod(vPlace.xz, 64.0) * 4.0) / 4.0;
        float vein = sin(at.x * 2.3 + uTime * 0.5 + sin(at.y * 1.7 - uTime * 0.35) * 1.6) * sin(at.y * 2.1 + uTime * 0.4);
        diffuseColor.rgb *= 0.82 + 0.1 * sin(uTime * 1.1 + at.x + at.y);
        diffuseColor.rgb += vec3(0.5, 0.32, 0.08) * smoothstep(0.55, 1.0, vein);
        diffuseColor.rgb *= mix(1.0, 0.6, smoothstep(0.5, 1.0, -vein));`);
    };

    // Water: the surface rises and falls in long waves, and ripples cross it that catch the light.
    this.waterMat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.68, depthWrite: false });
    this.waterMat.onBeforeCompile = (shader) => {
      placed(shader, `
        transformed.y += (sin(vPlace.x * 0.8 + uTime * 1.3) + sin(vPlace.z * 1.05 + uTime * 1.0)) * 0.03;`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec2 at = floor(mod(vPlace.xz, 64.0) * 8.0) / 8.0;
        float ripple = sin(at.x * 3.1 + uTime * 1.6 + sin(at.y * 2.3 + uTime * 0.8) * 1.3) * sin(at.y * 2.7 - uTime * 1.2 + sin(at.x * 1.9) * 1.1);
        float glint = smoothstep(0.8, 1.0, ripple);
        diffuseColor.rgb *= 1.0 + 0.07 * sin(at.x * 0.6 + at.y * 0.5 + uTime * 0.6); // slow light and dark bands
        diffuseColor.rgb += glint * 0.2;
        diffuseColor.rgb *= mix(1.0, 0.9, smoothstep(0.75, 1.0, -ripple)); // the troughs between
        diffuseColor.a = min(1.0, diffuseColor.a + glint * 0.22);
        // the sheet of a waterfall: upright, white, streaked, running down
        vec3 faceNormal = normalize(cross(dFdx(vPlace), dFdy(vPlace))); // in the world, whatever the camera does
        float sheet = 1.0 - smoothstep(0.3, 0.6, abs(faceNormal.y));
        float run = vPlace.x + vPlace.z;
        float streak = step(0.6, fract(run * 6.0 + sin(run * 17.0) * 0.5)) * (0.5 + 0.5 * sin(vPlace.y * 9.0 + uTime * 7.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), sheet * (0.3 + 0.35 * streak));
        diffuseColor.a = mix(diffuseColor.a, 0.92, sheet);
        float glanceMask = 1.0 - sheet;${WATER_GLANCE}`);
    };
    this.groundDirty = new Set();
    this.world.onChange((x, z, ground = false) => {
      if (ground) for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) this.groundDirty.add(Math.floor((x + dx) / CHUNK) + ',' + Math.floor((z + dz) / CHUNK));
      // Neighbours too, so fences across a chunk border reconnect.
      for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        this.dirty.add(Math.floor((x + dx) / CHUNK) + ',' + Math.floor((z + dz) / CHUNK));
      }
    });
  }

  // budget: how many missing chunks to build this frame, and ms: the time they may take between
  // them (one is always built if any is missing). radius: how many chunks out from the player's
  // own are kept built (more from the air, where the view reaches much further). heading: which way,
  // and how fast, the player is travelling ({ x, z } a second), or null when not moving fast.
  // Afterwards this.reach is how far out, in tiles, the world round the player is all built.
  update(px, pz, budget = 2, radius = RADIUS, ms = Infinity, heading = null) {
    const ccx = Math.floor(px / CHUNK), ccz = Math.floor(pz / CHUNK);
    // Under a roof or an upstairs floor (1 or 2 unit layers overhead), hide overhead layers so the room can be seen.
    const tx = Math.floor(px), tz = Math.floor(pz), level = this.game.playerLevel;
    const hideFrom = typeof level === 'number'
      ? (this.world.getRoof(tx, tz, level) || (level < TOP_LEVEL && this.world.getFloor(tx, tz, level + 1)) ? level + 1
        : (level < TOP_LEVEL && this.world.getRoof(tx, tz, level + 1)) || (level + 2 <= TOP_LEVEL && this.world.getFloor(tx, tz, level + 2)) ? level + 2
          : Infinity)
      : Infinity;
    for (let l = 0; l <= TOP_LEVEL; l++) {
      this.roofGroups[l].visible = !(l >= hideFrom - 1);
      if (l > 0) this.storeyGroups[l].visible = !(l >= hideFrom);
    }
    const missing = [];
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (!this.map.has(ccx + dx + ',' + (ccz + dz))) missing.push([dx * dx + dz * dz, ccx + dx, ccz + dz]);
      }
    }
    // Moving fast, the chunks ahead come first: a chunk counts as nearer by how far it lies along the
    // way the player is going, so a plane flies into built ground and not past the edge of it.
    if (heading && (heading.x || heading.z)) {
      const len = Math.hypot(heading.x, heading.z), hx = heading.x / len, hz = heading.z / len;
      for (const m of missing) m[3] = ahead(m[0], m[1] - ccx, m[2] - ccz, hx, hz);
      missing.sort((a, b) => a[3] - b[3]);
    } else missing.sort((a, b) => a[0] - b[0]);
    const start = performance.now();
    let built = 0;
    while (built < Math.min(budget, missing.length) && (built === 0 || performance.now() - start < ms)) {
      const [, cx, cz] = missing[built++];
      this.create(cx, cz);
    }
    // the nearest chunk still to build, less the way across the player's own chunk
    this.reach = (built < missing.length ? Math.max(0, Math.sqrt(missing[built][0]) - 1.2) : radius) * CHUNK;
    // the same, counting only what lies ahead (within 30° of the way the player is going)
    this.reachAhead = this.reach;
    if (heading && (heading.x || heading.z)) {
      const len = Math.hypot(heading.x, heading.z), hx = heading.x / len, hz = heading.z / len;
      let near = radius + 1.2;
      for (let i = built; i < missing.length; i++) {
        const [d2, mx, mz] = missing[i], dx = mx - ccx, dz = mz - ccz, d = Math.sqrt(d2);
        if (d > 0 && (dx * hx + dz * hz) / d >= 0.866 && d < near) near = d;
      }
      this.reachAhead = Math.min(radius, Math.max(0, near - 1.2)) * CHUNK;
    }

    for (const [key, c] of this.map) {
      if (Math.abs(c.cx - ccx) > radius + 1 || Math.abs(c.cz - ccz) > radius + 1) {
        this.scene.remove(c.terrain, c.water, c.lava, c.objects);
        c.terrain.geometry.dispose();
        c.water.geometry.dispose();
        c.lava.geometry.dispose();
        this.roofGroup.remove(c.roof);
        c.roof.geometry.dispose();
        this.scene.remove(c.glass);
        c.glass.geometry.dispose();
        for (let l = 1; l <= TOP_LEVEL; l++) {
          if (!c.upper[l]) continue;
          this.storeyGroups[l].remove(c.upper[l], c.upperGlass[l]);
          this.roofGroups[l].remove(c.upperRoof[l]);
          c.upper[l].geometry.dispose();
          c.upperRoof[l].geometry.dispose();
          c.upperGlass[l].geometry.dispose();
        }
        c.objects.geometry.dispose();
        this.map.delete(key);
        this.version++;
      }
    }
    // dug or filled ground: the land itself is drawn again
    // Only the land near the player throws shadows. Further out they are small and hazy, and drawing
    // every town's walls, roofs and towers a second time for the sun's shadow map was most of the
    // cost of standing in a city (about 500 of 700 draws in the City of Beginning).
    for (const c of this.map.values()) {
      const near = Math.max(Math.abs(c.cx - ccx), Math.abs(c.cz - ccz)) <= this.shadowRing;
      if (c.objects.castShadow === near && c.shadowed === near) continue;
      c.shadowed = c.objects.castShadow = c.roof.castShadow = near;
      for (let l = 1; l <= TOP_LEVEL; l++) if (c.upper[l]) c.upper[l].castShadow = c.upperRoof[l].castShadow = near;
    }
    this.redraw(this.groundDirty, ccx, ccz, start, ms, (c) => {
      const built = this.buildTerrain(c.cx, c.cz);
      for (const part of ['terrain', 'water', 'lava']) c[part].geometry.dispose();
      c.terrain.geometry = built.land;
      c.water.geometry = built.water;
      c.lava.geometry = built.lava;
    });
    this.redraw(this.dirty, ccx, ccz, start, ms, (c) => this.buildObjects(c));
  }

  // The chunks not yet built round (px, pz), out to `radius` chunks (the flying radius and one by
  // default), in the order they will be wanted (ahead first when travelling): at most `limit`, as [cx, cz]. For the
  // workers that work out their natural land ahead of time (see natural-pool.js).
  wanted(px, pz, heading, limit, radius = FLY_RADIUS + 1) {
    const ccx = Math.floor(px / CHUNK), ccz = Math.floor(pz / CHUNK), r = radius;
    const len = heading ? Math.hypot(heading.x, heading.z) : 0;
    const hx = len ? heading.x / len : 0, hz = len ? heading.z / len : 0;
    const todo = [];
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        const d2 = dx * dx + dz * dz;
        if (d2 > r * r || this.map.has(ccx + dx + ',' + (ccz + dz))) continue;
        todo.push([ahead(d2, dx, dz, hx, hz), ccx + dx, ccz + dz]);
      }
    }
    todo.sort((a, b) => a[0] - b[0]);
    return todo.slice(0, limit).map(([, cx, cz]) => [cx, cz]);
  }

  // Work out the ground of the next chunks still to build, ahead first, until `ms` has passed, so that
  // building them later finds every tile already sampled (about half of a chunk's cost). Nothing is
  // drawn here: it only fills the generator's tile cache, in time a frame has left over.
  warm(px, pz, heading, ms) {
    if (!(ms > 0)) return;
    const start = performance.now();
    const ccx = Math.floor(px / CHUNK), ccz = Math.floor(pz / CHUNK), r = FLY_RADIUS + 1;
    const len = heading ? Math.hypot(heading.x, heading.z) : 0;
    const hx = len ? heading.x / len : 0, hz = len ? heading.z / len : 0;
    const todo = [];
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        const d2 = dx * dx + dz * dz;
        if (d2 > r * r || this.map.has(ccx + dx + ',' + (ccz + dz))) continue;
        todo.push([ahead(d2, dx, dz, hx, hz), ccx + dx, ccz + dz]);
      }
    }
    todo.sort((a, b) => a[0] - b[0]);
    for (const [, cx, cz] of todo) {
      for (let z = cz * CHUNK; z < (cz + 1) * CHUNK; z++) {
        for (let x = cx * CHUNK; x < (cx + 1) * CHUNK; x++) this.gen.tile(x, z);
        if (performance.now() - start >= ms) return;
      }
    }
  }

  // Draw again the chunks named in `keys`, taking each out of it once done. Those round the player go
  // at once, so an edit shows the moment it is made; the rest nearest first, only while the frame
  // still has time (ms after start), so a change across the whole land (a morning's crops, rain on
  // every plot) is spread over a few frames instead of stalling one.
  redraw(keys, ccx, ccz, start, ms, build) {
    const todo = [];
    for (const key of keys) {
      const c = this.map.get(key);
      if (c) todo.push([Math.max(Math.abs(c.cx - ccx), Math.abs(c.cz - ccz)), key, c]);
      else keys.delete(key); // let go since: nothing to draw
    }
    todo.sort((a, b) => a[0] - b[0]);
    for (const [ring, key, c] of todo) {
      if (ring > 1 && performance.now() - start >= ms) break;
      build(c);
      keys.delete(key);
    }
  }

  create(cx, cz) {
    const built = this.buildTerrain(cx, cz);
    const terrain = new THREE.Mesh(built.land, this.terrainMat);
    terrain.receiveShadow = true;
    const water = new THREE.Mesh(built.water, this.waterMat);
    water.renderOrder = 1;
    const lava = new THREE.Mesh(built.lava, this.lavaMat);
    const objects = new THREE.Mesh(new THREE.BufferGeometry(), this.objectMat);
    objects.castShadow = true;
    objects.receiveShadow = true;
    objects.customDepthMaterial = this.objectDepth;
    const roof = new THREE.Mesh(new THREE.BufferGeometry(), this.objectMat);
    roof.castShadow = true;
    this.roofGroup.add(roof);
    const glass = new THREE.Mesh(new THREE.BufferGeometry(), this.glassMat);
    // the cursor, the camera arm and hover cards look along a ray for the first thing it meets:
    // through a grid of tile columns, not every triangle (see ray-grid.js)
    for (const m of [terrain, water, lava, objects, roof, glass]) m.raycast = gridRaycast;
    const c = { cx, cz, terrain, water, lava, objects, roof, glass, upper: [null], upperRoof: [null], upperGlass: [null], fires: [] };
    this.buildObjects(c);
    this.scene.add(terrain, water, lava, objects, glass);
    this.map.set(cx + ',' + cz, c);
    this.version++;
  }

  // -> {land, water, lava}: the geometry of one chunk's ground (see terrain.js)
  buildTerrain(cx, cz) {
    const built = buildTerrain(this.gen, cx, cz);
    return { land: toGeometry(built.land), water: toGeometry(built.water), lava: toGeometry(built.lava) };
  }

  buildObjects(c) {
    const list = [], roofs = [];
    const upper = Array.from({ length: TOP_LEVEL + 1 }, () => []);
    const upperRoofs = upper.map(() => []);
    // the panes of every window, drawn apart so they can glow at night: [ground, storey 1, ...]
    const panes = upper.map(() => []);
    const pane = (obj, x, y, z, level) => {
      const id = obj.post && obj.warm ? 'lantern_post_glass_amber'
        : obj.t === 'window' || obj.t === 'window_red' ? (obj.warm ? 'window_glass_amber' : 'window_glass') : obj.t + '_clear';
      if (M.has(id)) panes[level ?? 0].push({ m: M.get(id), x, y, z, rot: turnOf(obj) });
    };
    c.fires = [];
    c.chests = [];
    c.sails = []; // windmill sails, drawn turning by render/windmills.js
    const M = this.models;
    const surface = (id) => M.get(id + '_surface') ?? M.get(id);
    // What stands on a storey of a tile, and how far it covers the sides of the tiles beside it.
    const objAt = (x, z, level) => (level ? this.world.cell(x, z, level)?.obj : this.world.get(x, z));
    const floorAt = (x, z, level) => (level ? this.world.cell(x, z, level)?.floor : this.world.getFloor(x, z));
    const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    // A neighbour standing on higher ground hides nothing; one on lower ground hides less.
    const sidesOf = (x, z, level, floor = false) => {
      let any = false;
      const h = this.gen.tile(x, z).h;
      const sides = SIDES.map(([dx, dz]) => {
        const c = Math.max(coverOf(objAt(x + dx, z + dz, level)), floor && floorAt(x + dx, z + dz, level) ? FLOOR_COVER : 0);
        const there = c && this.gen.tile(x + dx, z + dz);
        if (!c || there.water) return 0; // in the water things stand on the bed, not at its surface
        const drop = there.h - h;
        if (drop > 1e-6 || c + drop <= 0) return 0;
        any = true;
        return c + drop;
      });
      return any ? sides : undefined;
    };
    // The height over a piece on this storey where what stands on the storey above begins, or 0.
    const lidded = (x, z, level) => {
      if (level >= TOP_LEVEL) return 0;
      const above = this.world.cell(x, z, level + 1);
      return above && (above.floor || FILLS_TILE.has(above.obj?.t)) ? STOREY : 0;
    };
    // One built piece on an upper storey. Doors and stairs are turned the way they were placed.
    const piece = (obj, x, z, y, out, level = null) => {
      const px = x + 0.5, pz = z + 0.5;
      if (obj.t === 'windmill_sails') return void c.sails.push({ x: px, y, z: pz, rotation: obj.rotation ?? 1 });
      if (level !== null && flush(obj.t) && M.has(obj.t)) {
        out.push({ m: M.get(obj.t), x: px, y, z: pz, rot: turnOf(obj), sides: sidesOf(x, z, level), coverTop: lidded(x, z, level) });
        pane(obj, px, y, pz, level);
        return;
      }
      const od = OBJECTS[obj.t];
      if (obj.t === 'gate' || od?.gate) out.push({ m: M.get(obj.t + (obj.open ? '_open' : '')), x: px, y, z: pz, rot: obj.t === 'gate' ? 0 : turnOf(obj) });
      else if (obj.t === 'door' || od?.door) {
        const model = M.get(obj.t + (obj.open === true ? '_open' : '_closed'));
        out.push({ m: model, x: px, y, z: pz, rot: doorTurn(this.world, x, z, obj, level) });
      } else if (obj.t === 'fence' || od?.fence) out.push({ m: M.get(obj.t + '_post'), x: px, y, z: pz });
      else if (M.has(obj.t)) {
        out.push({ m: M.get(obj.t), x: px, y, z: pz, rot: OBJECTS[obj.t].stairs ? STAIR_TURN[obj.rotation ?? 0] : turnOf(obj) });
        pane(obj, px, y, pz, level);
        if (obj.t === 'campfire') c.fires.push({ x: px, y, z: pz });
        if (obj.t === 'lantern' || obj.t === 'lamp' || obj.t === 'paper_lantern' || od?.lantern) c.fires.push({ x: px, y, z: pz, lantern: true, warm: obj.warm });
        if (obj.t === 'wall_lantern') c.fires.push({ x: px, y: y + 0.8, z: pz, lantern: true, warm: obj.warm });
        if (obj.t === 'hoist_beam') c.fires.push({ ...hoistLight(obj, px, pz), y: y + 1.2, lantern: true });
      }
    };
    // What the world grew: a stable random turn, size and (if small) nudge. Glowcaps give light.
    const natural = (obj, x, z, y) => {
      const px = x + 0.5, pz = z + 0.5;
      const small = obj.t === 'flower' || obj.t === 'tallgrass' || obj.t === 'stick' || obj.t === 'pebble' || obj.t === 'clam' || obj.t === 'glowcap';
      const j = small ? 0.25 : 0;
      const tall = obj.t.startsWith('tree_');
      const kind = obj.blossomGrove ? 'tree_blossom_grove' : obj.t;
      const alt = obj.tier ? kind + '@' + obj.tier : kind + '#' + ((hash2(x, z, 95) * 3) | 0);
      const placed = {
        m: M.get(obj.blossomPetals ? 'blossom_petals' : obj.t === 'flower' ? 'flower' + (obj.v ?? 0) : M.has(alt) ? alt : kind),
        x: px + (hash2(x, z, 93) - 0.5) * j, y, z: pz + (hash2(x, z, 94) - 0.5) * j,
        rot: (hash2(x, z, 91) * 4) | 0, scale: tall ? (obj.blossomGrove ? 1.35 : 0.8) + hash2(x, z, 92) * 0.5 : 0.85 + hash2(x, z, 92) * 0.3,
        ...WIND_IN[obj.t.startsWith('tree_') && obj.t !== 'tree_dead' ? 'tree' : obj.t],
      };
      list.push(placed);
      // treasure is picked out with a sheen (render/chestglow.js), so it is listed with how it stands
      if (isTreasure(obj.t)) c.chests.push({ x: placed.x, y, z: placed.z, rot: placed.rot, scale: placed.scale, model: M.has(alt) ? alt : obj.t, tier: obj.tier ?? 0 });
      if (obj.t === 'glowcap') c.fires.push({ x: px, y, z: pz, lantern: true });
    };
    for (let z = c.cz * CHUNK; z < (c.cz + 1) * CHUNK; z++) {
      for (let x = c.cx * CHUNK; x < (c.cx + 1) * CHUNK; x++) {
        // vines hanging down the cliffs of the rugged country, a strip at a time from the lip to the foot
        for (let dir = 0; dir < 4; dir++) {
          const v = vineAt(this.gen, x, z, dir);
          if (!v) continue;
          const [dx, dz] = SIDES[dir], rot = VINE_TURN[dir];
          for (let k = 0; k * 3 < v.len; k++) {
            list.push({ m: M.get('vine'), x: x + 0.5 + dx * 0.505, y: Math.max(v.foot, v.top - 3 * (k + 1)), z: z + 0.5 + dz * 0.505, rot });
          }
        }
        const obj = this.world.get(x, z);
        const floor = this.world.getFloor(x, z);
        const roof = this.world.getRoof(x, z);
        const roofPiece = (id, y) => ({ m: M.get(roofItem(id)), rot: roofTurn(id), x: x + 0.5, y, z: z + 0.5, cull: !id.startsWith('spire') });
        // a dormer's window glows with the house's other windows after dusk
        const dormerPane = (id, y, level) => {
          const glass = roofItem(id).replace('_dormer_', '_dormer_glass_');
          if (id.includes('_dormer_') && M.has(glass)) panes[level].push({ m: M.get(glass), rot: roofTurn(id), x: x + 0.5, y, z: z + 0.5 });
        };
        if (roof) {
          const base = this.gen.tile(x, z).h + STOREY;
          roofs.push(roofPiece(roof, base));
          dormerPane(roof, base, 0);
        }
        const levels = this.world.upperLevelsAt ? this.world.upperLevelsAt(x, z) : Array.from({ length: TOP_LEVEL }, (_, i) => i + 1);
        for (const l of levels) {
          const cell = this.world.cell(x, z, l);
          if (!cell) continue;
          const base = this.gen.tile(x, z).h + l * STOREY;
          if (cell.floor && surface(cell.floor)) {
            // Where a deck carries a roof block, its underside must not share the block's plane.
            const y = cell.obj && M.has(cell.floor + '_surface') ? base - 0.01 : base;
            upper[l].push({ m: surface(cell.floor), x: x + 0.5, y, z: z + 0.5, sides: sidesOf(x, z, l, true) });
          }
          if (cell.obj) piece(cell.obj, x, z, base, upper[l], l);
          if (cell.roof && M.has(roofItem(cell.roof))) {
            upperRoofs[l].push(roofPiece(cell.roof, base + STOREY));
            dormerPane(cell.roof, base + STOREY, l);
          }
        }
        // what is built on a floor of rock in this tile (a hollow's floor, a ledge), at its height
        for (const s of this.world.seatsAt(x, z)) {
          const cell = this.world.cell(x, z, s), o = cell?.obj, base = seatY(s);
          if (!cell) continue;
          if (cell.roof) list.push(roofPiece(cell.roof, base + STOREY));
          if (cell.floor && surface(cell.floor)) list.push({ m: surface(cell.floor), x: x + 0.5, y: base, z: z + 0.5 });
          if (!o || o.t === 'empty') continue;
          if (!o.placed && o.t !== 'soil' && !OBJECTS[o.t]?.item) natural(o, x, z, base);
          else if (o.t === 'soil') {
            list.push({ m: M.get(o.wet ? 'soil_wet' : 'soil'), x: x + 0.5, y: base, z: z + 0.5 });
            if (o.crop >= 0) list.push({ m: M.get((!o.species || o.species === 'wheat' ? 'crop' : o.species) + o.crop), x: x + 0.5, y: base + 0.07, z: z + 0.5, sway: 1.2, stem: 0.15 });
          } else piece(o, x, z, base, list);
        }
        if (!obj && !floor) continue;
        // things in the sea rest on the bed
        const tile = this.gen.tile(x, z);
        const y = tile.water ? tile.bed : tile.h, px = x + 0.5, pz = z + 0.5;
        const add = (key, extra = {}) => list.push({ m: M.get(key), x: px, y, z: pz, ...extra });
        if (floor && surface(floor)) list.push({ m: surface(floor), x: px, y, z: pz, sides: tile.water ? undefined : sidesOf(x, z, 0, true) });
        if (!obj) continue;
        const od = OBJECTS[obj.t];
        if (obj.t === 'soil') {
          add(obj.wet ? 'soil_wet' : 'soil');
          if (obj.crop >= 0) add((!obj.species || obj.species === 'wheat' ? 'crop' : obj.species) + obj.crop, { y: y + 0.07, sway: 1.2, stem: 0.15 });
        } else if (obj.t === 'gate' || od?.gate) {
          add(obj.t + (obj.open ? '_open' : ''), { rot: obj.t === 'gate' ? 0 : turnOf(obj) });
        } else if (obj.t === 'fence' || od?.fence) {
          add(obj.t + '_post');
          [[1, 0], [0, -1], [-1, 0], [0, 1]].forEach(([dx, dz], rot) => {
            const nt = this.world.get(x + dx, z + dz)?.t;
            if (nt === 'fence' || OBJECTS[nt]?.fence) add(obj.t + '_arm', { rot });
          });
        } else if (obj.t === 'door' || od?.door) {
          add(obj.t + (obj.open === true ? '_open' : '_closed'), { rot: doorTurn(this.world, x, z, obj) });
        } else if (obj.t === 'lostbag') {
          // the dropped pack is the bag that was worn, standing where it fell
          add(M.has('lostbag@' + obj.bag) ? 'lostbag@' + obj.bag : 'lostbag', { rot: (hash2(x, z, 91) * 4) | 0 });
        } else if (obj.t === 'seal_stone') {
          // a seal of the Twelve, by its look; it glows while its seal is there to be taken
          add(sealModel(obj));
          if ((obj.look ?? 'lit') !== 'dark') c.fires.push({ x: px, y: y + 1.2, z: pz, lantern: obj.look !== 'open' });
        } else if (obj.t === 'dewhaven_totem') {
          // Dewhaven ward pedestal: empty dark stone socket until the player places & lights a Ward Totem
          add(dewhavenTotemModel(obj));
          if (obj.lit) c.fires.push({ x: px, y: y + 2.2, z: pz, lantern: true });
        } else if (obj.t === 'windmill_sails') {
          c.sails.push({ x: px, y, z: pz, rotation: obj.rotation ?? 1 });
        } else if (obj.placed && obj.t !== 'flower') {
          const built = flush(obj.t) && !tile.water ? { sides: sidesOf(x, z, 0), coverTop: lidded(x, z, 0) } : {};
          add(obj.post && obj.warm ? 'lantern_post_amber' : obj.t, { rot: OBJECTS[obj.t].stairs ? STAIR_TURN[obj.rotation ?? 0] : turnOf(obj), ...built });
          if (!tile.water) pane(obj, px, y, pz, 0);
          if (obj.t === 'campfire') c.fires.push({ x: px, y, z: pz });
          if (obj.t === 'lantern' || obj.t === 'lamp' || obj.t === 'paper_lantern' || od?.lantern) {
            c.fires.push({ x: px, y: y + (obj.post ? 0.9 : 0), z: pz, lantern: true, warm: obj.warm, post: obj.post, landmark: obj.landmarkLight });
          }
          if (obj.t === 'wall_lantern') c.fires.push({ x: px, y: y + 0.8, z: pz, lantern: true, warm: obj.warm });
          if (obj.t === 'hoist_beam') c.fires.push({ ...hoistLight(obj, px, pz), y: y + 1.2, lantern: true });
        } else natural(obj, x, z, y);
      }
    }
    // torches the player has set down: standing on their floor, or up on the wall they hang on
    for (const t of this.world.torchesIn(c.cx, c.cz)) {
      const [ox, oz] = t.wall === null ? [0, 0] : [[0.38, 0], [0, 0.38], [-0.38, 0], [0, -0.38]][t.wall];
      const at = { x: t.x + 0.5 + ox, y: t.y + (t.wall === null ? 0 : 1.1), z: t.z + 0.5 + oz };
      list.push({ m: M.get('torch_placed'), ...at });
      c.fires.push({ ...at, lantern: true });
    }
    c.objects.geometry.dispose();
    c.objects.geometry = toGeometry(mergeModels(list));
    c.roof.geometry.dispose();
    c.roof.geometry = toGeometry(mergeModels(roofs));
    c.glass.geometry.dispose();
    c.glass.geometry = toGeometry(mergeModels(panes[0]));
    for (let l = 1; l <= TOP_LEVEL; l++) {
      if (!c.upper[l]) {
        if (!upper[l].length && !upperRoofs[l].length) continue;
        c.upper[l] = new THREE.Mesh(new THREE.BufferGeometry(), this.objectMat);
        c.upper[l].userData.storey = l; // so the cursor knows which storey it points at
        c.upperRoof[l] = new THREE.Mesh(new THREE.BufferGeometry(), this.objectMat);
        c.upperGlass[l] = new THREE.Mesh(new THREE.BufferGeometry(), this.glassMat);
        c.upperGlass[l].userData.storey = l;
        for (const m of [c.upper[l], c.upperRoof[l], c.upperGlass[l]]) m.raycast = gridRaycast;
        c.upper[l].receiveShadow = true;
        c.upper[l].castShadow = c.upperRoof[l].castShadow = c.shadowed ?? true; // as the rest of its chunk (see update)
        this.storeyGroups[l].add(c.upper[l], c.upperGlass[l]);
        this.roofGroups[l].add(c.upperRoof[l]);
      }
      c.upper[l].geometry.dispose();
      c.upper[l].geometry = toGeometry(mergeModels(upper[l]));
      c.upperRoof[l].geometry.dispose();
      c.upperRoof[l].geometry = toGeometry(mergeModels(upperRoofs[l]));
      c.upperGlass[l].geometry.dispose();
      c.upperGlass[l].geometry = toGeometry(mergeModels(panes[l]));
    }
  }

  // How far night has come, 0 by day to 1 under the stars: the window panes glow with it.
  setGlow(k) {
    this.glassMat.emissiveIntensity = k * 0.5;
    this.windowGlow.value = k;
  }

  // Meshes of the 3x3 chunks around a position, for cursor picking and camera clearance.
  // withWater: include the water surface (leave it out to point through it at the bed)
  // withRoofs: include visible roofs when checking clearance for the camera.
  nearMeshes(px, pz, withWater = true, withRoofs = false) {
    const ccx = Math.floor(px / CHUNK), ccz = Math.floor(pz / CHUNK);
    const out = [];
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const c = this.map.get(ccx + dx + ',' + (ccz + dz));
        if (c) {
          out.push(c.terrain, c.objects, c.glass);
          // built storeys can be pointed at too, unless they are hidden for being overhead
          for (let l = 1; l <= TOP_LEVEL; l++) if (c.upper[l] && this.storeyGroups[l].visible) out.push(c.upper[l], c.upperGlass[l]);
          if (withRoofs) {
            if (this.roofGroups[0].visible) out.push(c.roof);
            for (let l = 1; l <= TOP_LEVEL; l++) if (c.upperRoof[l] && this.roofGroups[l].visible) out.push(c.upperRoof[l]);
          }
          if (withWater) out.push(c.water);
        }
      }
    }
    return out;
  }

  // The ground and rock round a spot, without scenery: what still stops the follow camera.
  nearTerrain(px, pz) {
    const ccx = Math.floor(px / CHUNK), ccz = Math.floor(pz / CHUNK);
    const out = [];
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const c = this.map.get(ccx + dx + ',' + (ccz + dz));
        if (c) out.push(c.terrain);
      }
    }
    return out;
  }

  fires() {
    const out = [];
    for (const c of this.map.values()) out.push(...c.fires);
    return out;
  }

  // Windmill sails in the chunks built, as { x, y, z, rotation }.
  sails() {
    const out = [];
    for (const c of this.map.values()) if (c.sails) out.push(...c.sails);
    return out;
  }

  // Unopened treasure chests in the chunks built, as { x, y, z, rot, scale, model, tier }.
  chests() {
    const out = [];
    for (const c of this.map.values()) if (c.chests) out.push(...c.chests);
    return out;
  }
}
