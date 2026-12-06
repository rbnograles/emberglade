import { fbm, hash2 } from '../core/noise.js';
import { BIOMES, SHORE, SEABED } from './biomes.js';
import { CELL, planSettlement, settlementCovers, settlementGround, castleWater } from './structures.js';
import { LCELL, PORT_LENGTH, planLandmark, landmarkCovers } from './landmarks.js';
import { DCELL, DUNGEON_REALM_X, FLOOR_CELL, isDungeonRealm, planDungeon, dungeonCovers, buildCaveFloorLayout, dungeonFootprintClear } from './dungeons.js';
import { fortressCovers, fortressGround } from './fortresses.js';
import { hermitageCovers } from './hermitage.js';
import { colosseumCovers, colosseumTile } from './colosseum.js';
import { calderaCovers, calderaGround } from './caldera.js';
import { pitGround } from './boss-pit.js';
import { exileCityCovers } from './exile-city.js';
import { beginningCityCovers } from './beginning-city.js';
import { Roads } from './roads.js';
import { WORLD_TYPES, worldType } from './worldtypes.js';
import { Landforms } from './landforms.js';
import { CUBE, cubeLevel, surfaces, ceilingAbove } from './columns.js';
import { MATERIALS, LEGACY_FLOOR_BLOCKS } from './blocks.js';
import { seatLevel } from './worldstate.js';
import { isTreasure, chestTier, CHEST_TIERS } from './chests.js';
import { buildRegionMap, cellX, cellZ, RCELL, RGRID_X, RGRID_Z, WORLD_HALF_X, WORLD_HALF_Z } from './region-map.js';
import { REGION_ORDER } from './regions.js';
import { layLands, landAt } from './lands.js';
export { WORLD_HALF_X, WORLD_HALF_Z };
const REGION_MAPS = new Map(); // "seed:kind" -> region map, shared by every Worldgen of that world
const NO_CLIMATE = Object.freeze({ frost: 0, heat: 0 });
const EDGE_START = 0.86; // past this share of the way to the rim the land sinks toward the edge of the world
const LANDS = new Map(); // seed -> the layout of its lands (see lands.js)
// The gentle regions near the start keep their mountains low: toward a region's heart its ranges sink to
// this share of their height, rising to full height again at its borders (so ranges tend to divide regions).
const TAME = { meadow: 0.12, blossom: 0.4 };
const TAME_REACH = 200; // tiles in from a border over which the taming comes in
const HILL = 6; // in a tamed region a rise lower than this is a grassy hill, not a mountain
// A region's tiles take its tier's biome, with patches of the tier below for variety (never the sea's).
function landBiome(tier, v) {
  if (v > 0.35) {
    const i = REGION_ORDER.indexOf(tier);
    let p = REGION_ORDER[i - 1];
    if (p === 'ocean') p = 'mountain';
    if (p) return p;
  }
  return tier === 'ocean' ? 'meadow' : tier;
}

export const WATER_Y = -0.3;
export const SWIM_DEPTH = 0.8; // water deeper than this (surface to bed) is swum, shallower is waded
// Where the sea level, the mountain line and the size of the two harsh regions come from: see worldtypes.js.
const SNOW_LINE = 18; // mountains this high are snow-capped (much lower inside the frozen region)
const VOLCANO_CELL = 560; // one possible volcano per square of this many tiles, inside the volcanic region
// What still grows or lies on dry ground with rock overhead: no trees, bushes, grass or flowers.
const UNDER_ROCK = new Set(['pebble', 'stick', 'boulder']);
/**
 * Cave passage & chamber natural floor spawn tables.
 *
 * How: Adds `rock_silver` and `rock_gold` exclusively inside natural cave passages (`CAVE`) and
 * wider cave chambers (`CHAMBER`), while trimming cave loose stones/sticks/boulders slightly for
 * cleaner navigation. Surface biomes in `biomes.js` never spawn `rock_silver` or `rock_gold`.
 * Why: Keeps Silver and Gold ore veins exclusive to caves and multi-floor dungeons, rewarding
 * players who explore underground chambers.
 * Benefits:
 * - Immediate visual and gameplay payoff for exploring caves as well as dungeons.
 */
const CAVE = [
  ['glowcap', 0.07], ['rock_crystal', 0.025], ['rock_silver', 0.022], ['rock_gold', 0.011],
  ['rock_coal', 0.015], ['rock_iron', 0.01], ['pebble', 0.015], ['stick', 0.005], ['boulder', 0.01],
];
const CAVE_ROOF = 4;
const CHAMBER = [
  ['cave_spire', 0.07], ['glowcap', 0.11], ['rock_crystal', 0.05], ['rock_silver', 0.04], ['rock_gold', 0.022],
  ['rock_iron', 0.02], ['rock_copper', 0.02], ['rock_coal', 0.025], ['boulder', 0.01], ['pebble', 0.015],
];
const HEART_CELL = 64, HEART_CHANCE = 0.5, HEART_REACH = 14; // a chamber's heart: where one lies, in a square of this many tiles
export const KEEPER_WAKE = 12; // tiles: a heart's keeper stirs when someone comes this close
export const LIGHT_RADIUS = 28; // how far a lighthouse's light keeps the night's creatures off
export const RUIN_RADIUS = 12; // and a restored tower's
// one number per tile; good for about 33 million tiles in every direction (the key tile() caches under)
export const tileKey = (x, z) => (x + 33554432) * 67108864 + (z + 33554432);
const PREFILL_CAP = 65536; // natural tiles waiting to be used: a few hundred chunks' worth
const SIDES4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
// The rock over open space as the world made it, before the player mined or laid anything.
const naturalSlabs = (t) => (t.h0 !== undefined ? t.slabs0 : t.slabs);

// Deterministic description of every tile: height, water, biome and natural object.
// The block a planned ground floor becomes: its own material indoors (a roof or a storey over it),
// and brown earth out in the open.
function groundBlock(cell) {
  const id = cell?.floor;
  if (!id) return null;
  const covered = !!cell.roof || Object.values(cell.up ?? {}).some((u) => u && (u.obj || u.floor || u.roof));
  if (!covered) return 'earth';
  if (id === 'stone_floor' || id === 'paving') return 'stone_bricks';
  const block = LEGACY_FLOOR_BLOCKS[id] ?? id;
  return MATERIALS[block] && !MATERIALS[block].slab ? block : 'stone_bricks';
}

export class Worldgen {
  // type: an id from WORLD_TYPES, the broad shape of the world (how much sea, how mountainous, ...)
  constructor(seed, type) {
    this.seed = seed | 0;
    this.kind = worldType(type);
    this.type = WORLD_TYPES[this.kind];
    this.cache = new Map();
    // natural land worked out ahead of time by the chunk workers (see render/natural-pool.js), used once
    this.prefilled = new Map();
    this.settledOf = new WeakMap(); // cached tile -> its settledCell (see settledAt)
    // ground the player has changed: "x,z" -> { h, hollows, slabs, put }, the tile's column as it
    // now stands, with what was laid on it (on water, h is the bed). Tiles never touched are not in here.
    this.ground = new Map();
    this.settlements = new Map(); // settlement grid square -> village, castle or null
    this.landmarks = new Map(); // landmark grid square -> lighthouse, ruin, pier or null
    this.dungeons = new Map(); // dungeon grid square -> multi-floor dungeon entrance or null
    this.fixedDungeons = null; // 4 Known Dungeons + 12 Calamity Dungeons (key -> descriptor)
    this.fortresses = null; // 48 Continental 3D Fortresses (key -> descriptor)
    this.hermitages = []; // remote Path Teacher homes (one per implemented path)
    this.colosseum = null; // the Sunken Colosseum (world/colosseum.js)
    this.dungeonSlotMeta = new Map(); // slot (0..511) -> { tier, totalFloors, calamity }
    this.dungeonFloorCache = new Map(); // "slot,floor" -> compiled 3D cave layout
    this.restored = new Set(); // keys of the ruined towers the player has restored
    this.noLandmarks = false; // set for a world saved before landmarks: its ground may already be built on
    this.noChambers = false; // set for a world saved before chambers
    this.hearts = new Map(); // heart grid square -> the heart of its cave, or null
    this.camp = null; // Hesper's camp (see camp.js), once the game has planned it
    this.starterOres = new Map(); // "x,z" -> { t, v } guaranteed surface coal/copper near spawn (see camp.js)
    this.dewhavenTotems = []; // 4 outlying ward totems in Dewhaven (see camp.js)
    this.dewhavenTotemMap = new Map(); // "x,z" -> totem descriptor
    this.beginningCity = null; // City of Beginning (see beginning-city.js), Hesper's prologue destination
    this.exileCity = null; // Great Exile Pardon City of Velaris (see exile-city.js)
    this.twelve = null; // the Twelve's sites (see twelve.js): id -> site, once the game has planned them
    this.arenaLookup = null; // optional (x, z) => arena descriptor callback registered once territories & Twelve exist
    // the highways between the countries' towns (none in a world saved before them, for the same reason)
    this.roads = new Roads(this);
    this.noRoads = false;
    this.volcanoes = new Map(); // grid cell -> volcano or null
    // stacks, islands, plateaus and canyon mesas: the rugged country between the gentle lowlands
    this.forms = new Landforms({
      seed: this.seed, sea: this.type.sea, rugged: this.type.rugged,
      continent: (x, z) => this.continent(x, z), plain: (x, z) => this.plain(x, z),
      // tiles the player has changed in a world saved before rivers: a river does not flood them
      keepDry: (x, z) => !!this.keepDry?.(x, z),
      // chambers in the caves: not in a world saved before them, whose rock may be built in
      chambers: () => !this.noChambers,
    });
    this.keepDry = null;
  }

  // The regions of this world (see region-map.js), built on first use and shared per seed.
  get regionMap() {
    if (!this._regionMap) {
      const key = this.seed + ':' + this.kind;
      let m = REGION_MAPS.get(key);
      if (!m) {
        let cont = 0; // the land test and the mountain test ask about the same cell in turn: one continent() for both
        m = buildRegionMap(this.seed, (x, z) => (cont = this.continent(x, z)) > this.type.sea, (x, z) => this.wildRange(x, z, cont), this.lands.home);
        if (REGION_MAPS.size >= 8) REGION_MAPS.clear();
        REGION_MAPS.set(key, m);
      }
      this._regionMap = m;
    }
    return this._regionMap;
  }

  // The region cell a tile falls in, nudged by noise so borders wander at tile scale.
  // (A tile is asked about several times as it is built, so the warp of the last spot asked is kept.)
  regionWarp(x, z) {
    if (this._warpX !== x || this._warpZ !== z) {
      const s = this.seed;
      this._warpX = x;
      this._warpZ = z;
      this._warpedX = x + fbm(x / 40, z / 40, s + 703, 2) * 16;
      this._warpedZ = z + fbm(x / 40, z / 40, s + 704, 2) * 16;
    }
  }

  regionCell(x, z) {
    this.regionWarp(x, z);
    return cellZ(this._warpedZ) * RGRID_X + cellX(this._warpedX);
  }

  regionAt(x, z) {
    const m = this.regionMap;
    return m.regions[m.grid[this.regionCell(x, z)]];
  }

  // Is this mountain country, before any region tames it? (The same test mountainRise makes.)
  wildRange(x, z, cont = this.continent(x, z)) {
    const OCEAN = this.type.sea;
    const heart = Math.min(1, Math.max(0, (cont - OCEAN - 0.06) / 0.12));
    return heart > 0 && fbm(x / 1500, z / 1500, this.seed + 30, 3) + heart * 0.12 > this.type.mountain;
  }

  // How far in from its region's border a tile lies, in tiles, smoothly (the cell field interpolated).
  borderDepth(x, z) {
    const m = this.regionMap;
    this.regionWarp(x, z);
    const fx = (this._warpedX + WORLD_HALF_X) / RCELL - 0.5, fz = (this._warpedZ + WORLD_HALF_Z) / RCELL - 0.5;
    const x0 = Math.floor(fx), z0 = Math.floor(fz), tx = fx - x0, tz = fz - z0;
    const at = (cx, cz) => m.border[Math.max(0, Math.min(RGRID_Z - 1, cz)) * RGRID_X + Math.max(0, Math.min(RGRID_X - 1, cx))];
    const top = at(x0, z0) + (at(x0 + 1, z0) - at(x0, z0)) * tx;
    const bottom = at(x0, z0 + 1) + (at(x0 + 1, z0 + 1) - at(x0, z0 + 1)) * tx;
    return (top + (bottom - top) * tz) * RCELL;
  }

  // The share of their height the mountains keep here: 1, except toward the heart of a gentle region.
  tameAt(x, z) {
    const f = TAME[this.regionAt(x, z).tier];
    if (f === undefined) return 1;
    return 1 + (f - 1) * Math.min(1, this.borderDepth(x, z) / TAME_REACH);
  }

  get startRegion() { return this.regionMap.regions[this.regionMap.start]; }

  // the hearts of the frozen and the volcanic lands: the farthest winter and volcano regions
  get frostCentre() {
    const r = this.regionMap.regions.find((q) => q.tier === 'winter' && q.sub === 2);
    return { x: r.x, z: r.z };
  }
  get heatCentre() {
    const r = this.regionMap.regions.find((q) => q.tier === 'volcano' && q.sub === 2);
    return { x: r.x, z: r.z };
  }

  // Land or sea. A very broad shape makes whole continents and whole oceans; a finer one on top only
  // roughens the coastline, so the land stays solid and the sea stays open.
  // The layout of this world's lands (see layLands), shared per seed.
  get lands() {
    if (!this._lands) {
      let l = LANDS.get(this.seed);
      if (!l) {
        l = layLands(this.seed);
        if (LANDS.size >= 8) LANDS.clear();
        LANDS.set(this.seed, l);
      }
      this._lands = l;
    }
    return this._lands;
  }

  // Land or sea: above this.type.sea is land, and the higher the value the farther from the coast.
  // The lands follow one composition (see lands.js): a northern mainland, a great southern peninsula,
  // two long islands, and the eastern isles with the starter island. The world's rim is sea.
  continent(x, z) {
    const s = this.seed, { mid, fine } = this.type;
    const land = landAt(this.lands, x, z, s);
    const ex = x / WORLD_HALF_X, ez = z / WORLD_HALF_Z, e = Math.pow(ex ** 4 + ez ** 4, 0.25); // a rounded rectangle
    const edge = e <= EDGE_START ? 0 : Math.min(3, ((e - EDGE_START) / 0.1) ** 2 * 0.6);
    return this.type.sea + land * 0.25 + fbm(x / 1400, z / 1400, s + 22, 2) * mid
      + fbm(x / 170, z / 170, s + 21, 3) * fine + Math.max(0, 1 - Math.hypot(x, z) / 60) * 0.5 - edge;
  }

  // How deep into each harsh region a spot is: 0 outside, rising to 1 at the heart. The edge is ragged.
  // The frozen lands are the winter regions, the burning ones the ash and volcano regions; depth grows
  // from their borders inward.
  climate(x, z) {
    const m = this.regionMap, c = this.regionCell(x, z), r = m.regions[m.grid[c]];
    if (r.tier !== 'winter' && r.tier !== 'ash' && r.tier !== 'volcano') return NO_CLIMATE;
    const wobble = fbm(x / 260, z / 260, this.seed + 60, 2) * 0.14;
    const depth = Math.max(0.02, Math.min(1, (m.border[c] * RCELL) / 500 + wobble));
    if (r.tier === 'winter') return { frost: depth, heat: 0 };
    return { frost: 0, heat: r.tier === 'volcano' ? Math.max(0.5, depth) : depth * 0.6 };
  }

  // How far the mountains lift the land at a spot, in tiles: 0 where there are none.
  // Great massifs in the heart of each continent: the land climbs steadily from the lowlands near
  // the coast to very high peaks far inland, with valleys and terraces cut into the slopes.
  mountainRise(x, z, cont = this.continent(x, z)) {
    const s = this.seed, OCEAN = this.type.sea, MOUNTAIN = this.type.mountain;
    if (cont < OCEAN + 0.002) return 0; // the sea and the coast
    const heart = Math.min(1, Math.max(0, (cont - OCEAN - 0.06) / 0.12));
    const range = fbm(x / 1500, z / 1500, s + 30, 3) + heart * 0.12;
    if (range <= MOUNTAIN || heart <= 0) return 0;
    const fade = Math.min(1, Math.max(0, (Math.hypot(x, z) - 40) / 40)) * heart * (2 - heart);
    const rough = 0.72 + 0.28 * fbm(x / 46, z / 46, s + 31, 3);
    return Math.floor((range - MOUNTAIN) * 230 * rough * fade * this.tameAt(x, z) * 2) / 2;
  }

  // Is this a spot nothing else has shaped: no mountain, and neither of the harsh regions?
  plain(x, z) {
    const { frost, heat } = this.climate(x, z);
    return frost <= 0 && heat <= 0 && this.mountainRise(x, z) < 0.5;
  }

  // The volcano whose slopes cover (x, z), with the distance to its centre, or null.
  volcanoAt(x, z) {
    const gx = Math.floor(x / VOLCANO_CELL), gz = Math.floor(z / VOLCANO_CELL);
    for (let cz = gz - 1; cz <= gz + 1; cz++) {
      for (let cx = gx - 1; cx <= gx + 1; cx++) {
        const key = cx + ',' + cz;
        let v = this.volcanoes.get(key);
        if (v === undefined) {
          const s = this.seed;
          v = null;
          if (hash2(cx, cz, s + 50) < 0.6) {
            const vx = Math.round((cx + 0.2 + hash2(cx, cz, s + 51) * 0.6) * VOLCANO_CELL);
            const vz = Math.round((cz + 0.2 + hash2(cx, cz, s + 52) * 0.6) * VOLCANO_CELL);
            // only on solid land, and only inside the volcanic region
            if (this.continent(vx, vz) > this.type.sea + 0.03 && this.climate(vx, vz).heat > 0.12) {
              v = { x: vx, z: vz, radius: 52 + hash2(cx, cz, s + 53) * 30, height: 28 + hash2(cx, cz, s + 54) * 16 };
            }
          }
          this.volcanoes.set(key, v);
        }
        if (!v) continue;
        const r = Math.hypot(x - v.x, z - v.z);
        if (r < v.radius) return { v, r };
      }
    }
    return null;
  }

  // Natural land worked out elsewhere (a worker with its own generator from the same seed): [key, tile]
  // pairs, each used by natural() once instead of working the tile out again. The oldest go first.
  prefillNatural(entries) {
    for (const [k, t] of entries) this.prefilled.set(k, t);
    for (const k of this.prefilled.keys()) {
      if (this.prefilled.size <= PREFILL_CAP) break;
      this.prefilled.delete(k);
    }
  }

  tile(x, z) {
    const k = tileKey(x, z);
    let t = this.cache.get(k);
    if (t) return t;
    t = this.build(x, z, true);
    if (this._inLookup) return t;
    if (t.planned !== undefined) {
      this.settledOf.set(t, t.planned); // worked out already, to choose its top block
      delete t.planned;
    }
    if (this.cache.size > 200000) this.cache.clear();
    this.cache.set(k, t);
    return t;
  }

  // The tile as the world map draws it from far out, below a pixel a tile, where a landmark (a few tiles
  // across) would be a speck: like tile(), but without planning the squares of the landmark grid, the
  // slowest part of working out land never visited. Not kept, so it never stands in for the real tile.
  overview(x, z) {
    return this.cache.get((x + 33554432) * 67108864 + (z + 33554432)) ?? this.build(x, z, false);
  }

  // Works out a tile: the land as nature made it, levelled where people built, and as the player left it.
  build(x, z, landmarks) {
    const t = this.natural(x, z);
    // the Caldera of the Unmade (caldera.js): its bowl, stair and throne, and nothing else built in it
    const cal = this.calderaAt(x, z);
    if (cal) Object.assign(t, { h: calderaGround(cal, x, z, t.h), bed: null, water: false, salt: false, shore: false, lava: false, ice: false, boiling: false, settled: true, slabs: undefined, land: undefined, path: undefined });
    // a village or castle stands on level, dry ground (or terraced mountainside for mountain_merge)
    const st = cal ? null : this.settlementAt(x, z);
    if (st) {
      const h = settlementGround(st, x, z, t.h);
      if (st.court || st.shape === 'mountain_merge') {
        t.cliff = true;
        if (t.water || t.lava || t.ice) t.biome = 'meadow';
      }
      Object.assign(t, { h, bed: null, water: false, salt: false, shore: false, lava: false, ice: false, boiling: false, settled: true, slabs: undefined, land: undefined, path: undefined });
      // a castle's river town: its canals run sunk between paved quays
      const canal = st.court ? castleWater(st, x, z, h) : null;
      if (canal) Object.assign(t, { h: canal.h, bed: canal.bed, water: true });
    }
    // Hesper's camp: level, dry ground around her fire
    const camp = st || cal ? null : this.campAt(x, z);
    if (camp) Object.assign(t, { h: camp.approach?.get(`${x - camp.x},${z - camp.z}`) ?? camp.h, bed: null, water: false, salt: false, shore: false, lava: false, ice: false, boiling: false, settled: true, slabs: undefined, land: undefined, path: undefined });
    // City of Beginning: sunlit octagonal starter city visited on Hesper's quest
    const begin = st || camp || cal ? null : this.beginningCityAt(x, z);
    if (begin) Object.assign(t, { h: begin.h, bed: null, water: false, salt: false, shore: false, lava: false, ice: false, boiling: false, settled: true, slabs: undefined, land: undefined, path: undefined });
    // Great Exile Pardon City of Velaris: 5× star-shaped Gothic sanctuary metropolis
    const exile = st || camp || begin || cal ? null : this.exileCityAt(x, z);
    if (exile) Object.assign(t, { h: exile.h, bed: null, water: false, salt: false, shore: false, lava: false, ice: false, boiling: false, settled: true, slabs: undefined, land: undefined, path: undefined });
    // remote Path Teacher hermitage: level dojo yard on its saved island site
    const hermitage = st || camp || begin || exile || cal ? null : this.hermitageAt(x, z);
    if (hermitage) Object.assign(t, { h: hermitage.h, bed: null, water: false, salt: false, shore: false, lava: false, ice: false, boiling: false, settled: true, slabs: undefined, land: undefined, path: undefined });
    // the Sunken Colosseum: a deep round pit of terraces under a colonnade, with a pool in its floor
    const col = st || camp || begin || exile || hermitage || cal ? null : this.colosseumAt(x, z);
    if (col) {
      const c = colosseumTile(col, x - col.x, z - col.z);
      Object.assign(t, { h: c.h, bed: c.bed ?? null, water: !!c.water, salt: false, shore: false, lava: false, ice: false, boiling: false, settled: true, paved: true, cliff: c.cliff, slabs: c.slabs, land: undefined, path: undefined, biome: t.biome === 'sand' || t.biome === 'winter' ? t.biome : 'meadow' });
    }
    // a seal of the Twelve: level ground round its stone, or at sea a ring of old stone over the water
    const seal = st || camp || begin || exile || hermitage || cal || col ? null : this.twelveAt(x, z);
    if (seal?.sea) {
      if (t.water) Object.assign(t, { h: 0, bed: null, water: false, salt: false, shore: true, boiling: false });
      t.settled = true;
    } else if (seal) Object.assign(t, { h: seal.h, bed: null, water: false, salt: false, shore: false, lava: false, ice: false, boiling: false, settled: true, slabs: undefined, land: undefined, path: undefined });
    // a landmark: a lighthouse or ruin on level ground, or a pier whose deck stands over the water
    const lm = st || camp || begin || exile || hermitage || cal || col || seal || this.noLandmarks || !landmarks ? null : this.landmarkAt(x, z);
    if (lm) {
      if (lm.deck) {
        if (t.water) Object.assign(t, { h: 0, bed: null, water: false, salt: false, shore: true, boiling: false });
      } else Object.assign(t, { h: lm.h, bed: null, water: false, salt: false, shore: false, lava: false, ice: false, boiling: false, slabs: undefined, land: undefined, path: undefined });
      t.settled = true;
    }
    // a dungeon entrance hall: leveled dry ground with 11x11 stone structure and central stairwell
    const dg = st || camp || begin || exile || hermitage || cal || col || seal || lm ? null : this.dungeonAt(x, z);
    if (dg) {
      Object.assign(t, { h: dg.h, bed: null, water: false, salt: false, shore: false, lava: false, ice: false, boiling: false, slabs: undefined, land: undefined, path: undefined, settled: true });
    }
    // a continental 3D fortress: shaped dry stone plaza (or terraced mountain_merge stronghold)
    const ft = st || camp || begin || exile || hermitage || cal || col || seal || lm || dg ? null : this.fortressAt(x, z);
    if (ft) {
      const fh = fortressGround(ft, x, z, t.h);
      Object.assign(t, { h: fh, bed: null, water: false, salt: false, shore: false, lava: false, ice: false, boiling: false, slabs: undefined, land: undefined, path: undefined, settled: true });
    }
    // a highway between towns: a cobbled road kept clear, on the land as it lies (never under rock or up a
    // landform); where it crosses a river, a pond or a strait, a stone causeway raised out of the water
    if (!st && !lm && !dg && !ft && !camp && !begin && !exile && !hermitage && !cal && !col && !seal && !this.noRoads && !t.lava && !t.ice && !t.slabs && !t.land && this.roads.at(x, z) !== undefined) {
      if (t.water) Object.assign(t, { h: 0, bed: null, water: false, salt: false, shore: false, boiling: false });
      t.road = true;
    }
    // a great creature's arena on land is a pit deeper than it stands tall (boss-pit.js). A lookup works
    // out territories, which reads tiles: those are built without pits or basins, and never kept. The
    // world map's far view (overview) leaves them out, as it does landmarks: a pit is a speck there.
    if (landmarks && !t.settled && !this._inLookup && this.pitLookup) {
      this._inLookup = true;
      let pit = null;
      try { pit = this.pitLookup(x, z); } finally { this._inLookup = false; }
      if (pit) pitGround(t, pit);
    }
    // Deep ocean basins around sea boss territories and Twelve sea sites so giant sea creatures
    // (megalodon, kraken, leviathan, anglerking) can stay fully submerged without clipping the seabed.
    if (t.water && t.salt && !t.settled && !this._inLookup && this.seaBasinLookup) {
      this._inLookup = true;
      let basin = null;
      try { basin = this.seaBasinLookup(x, z); } finally { this._inLookup = false; }
      if (basin && Number.isFinite(basin.floorBed) && basin.floorBed < t.bed) {
        const flatR = basin.radius + 6, rimR = flatR + 8;
        const blend = basin.dist <= flatR ? 1 : Math.max(0, 1 - (basin.dist - flatR) / (rimR - flatR));
        if (blend > 0) {
          const targetBed = t.bed + (basin.floorBed - t.bed) * blend;
          t.bed = Math.max(-28, Math.min(t.bed, Math.floor(targetBed)));
        }
      }
    }
    if (t.water) t.bed = Math.min(Math.floor(t.h), cubeLevel(t.bed));
    // Planned landings and terraces already have elevations matched to their built stair pieces.
    else if (!st && !camp && !cal) t.h = cubeLevel(t.h);
    if (t.slabs) t.slabs = t.slabs.map(([lo, hi]) => [cubeLevel(lo), Math.max(cubeLevel(lo) + CUBE, cubeLevel(hi))]);
    // Built ground is made of blocks, not floors laid on it: the top block of a floored tile is the
    // floor's own material under a roof or a storey, and brown earth in the open, as a road is.
    if (landmarks && !t.water && !t.lava && !t.slabs) {
      if (t.settled) t.planned = this.settledCell(x, z);
      const paved = t.settled ? groundBlock(t.planned) : t.road ? (this.roads.at(x, z)?.causeway ? 'cobblestone' : 'earth') : null;
      if (paved) t.put = [[t.h - CUBE, t.h, paved]];
    }
    const house = camp?.houseColumns?.get(`${x - camp.x},${z - camp.z}`);
    if (house) Object.assign(t, house);
    // ground the player has mined or laid: h0 and slabs0 keep the surface and the rock overhead as
    // nature left them. On water `h` stays the water's surface: only the rock over it can change.
    const changed = this.ground.size ? this.ground.get(x + ',' + z) : null;
    if (changed) {
      t.slabs0 = t.slabs;
      t.slabs = changed.slabs;
      t.put = changed.put;
      if (changed.wet && (t.water || Number.isFinite(changed.flood))) {
        // water reaches this ground: a bed dug deeper, or dry ground dug below the water beside it
        if (!t.water) Object.assign(t, { h0: t.h, h: changed.flood, water: true, salt: !!changed.salt, shore: false, flooded: true });
        t.bed = changed.h;
        t.hollows = changed.hollows;
      } else if (!t.water) {
        t.h0 = t.h;
        t.h = changed.h;
        t.hollows = changed.hollows;
      }
    }
    return t;
  }

  // Remember how the player has left the ground of one tile (null: as nature made it).
  setGround(x, z, ground) {
    if (ground) this.ground.set(x + ',' + z, ground);
    else this.ground.delete(x + ',' + z);
    this.cache.delete((x + 33554432) * 67108864 + (z + 33554432));
    this.groundVersion = (this.groundVersion ?? 0) + 1; // lets the world map know its copy is stale
  }

  // Put Hesper's camp in the world. Tiles already worked out did not know it was there.
  setCamp(camp) {
    this.camp = camp;
    this.cache.clear();
  }

  /**
   * Registers guaranteed starter surface coal and copper outcrops near spawn and invalidates cached tiles.
   *
   * How: Stores validated `{ t, v }` descriptors keyed by `"x,z"` in `this.starterOres` and clears
   * `this.cache` so previously sampled tiles pick up the starter outcrops cleanly.
   * Why: Keeps starter coal/copper rocks part of natural `Worldgen.object()` output so they regrow
   * normally after mining and never pollute `WorldState.over` on a fresh world.
   * Benefits:
   * - Zero save bloat for untouched tiles and normal 6-day ore regrowth when mined.
   * - Clean invalidation mirroring `setCamp`, `setBeginningCity`, and `setExileCity`.
   *
   * @param {Array<{ x: number, z: number, t: string, v?: number }>|null|undefined} ores - Starter outcrop descriptors.
   * @returns {void}
   */
  setStarterOres(ores) {
    this.starterOres.clear();
    for (const o of ores ?? []) {
      if (!o || !Number.isInteger(o.x) || !Number.isInteger(o.z)) continue;
      if (o.t !== 'rock_coal' && o.t !== 'rock_copper') continue;
      this.starterOres.set(o.x + ',' + o.z, { t: o.t, v: Number.isInteger(o.v) ? (o.v & 3) : 0 });
    }
    this.cache.clear();
  }

  /**
   * Registers the 4 outlying Dewhaven ward totems on this worldgen instance and clears tile cache.
   *
   * How: Stores the ordered totem array on `this.dewhavenTotems`, indexes each by `"x,z"` in
   * `this.dewhavenTotemMap`, and clears `this.cache` so `object(x, z)` returns them immediately.
   * Why: Keeps Dewhaven's 4 outlying totems deterministic and lightweight with zero terrain edits.
   * Benefits: Clean invalidation matching `setStarterOres` and `setCamp`.
   *
   * @param {Array<{ id: string, index: number, name: string, x: number, z: number, h: number }>} totems
   * @returns {void}
   */
  setDewhavenTotems(totems) {
    this.dewhavenTotems = Array.isArray(totems) ? totems.map((t) => ({ ...t })) : [];
    this.dewhavenTotemMap.clear();
    for (const t of this.dewhavenTotems) {
      if (Number.isInteger(t.x) && Number.isInteger(t.z)) this.dewhavenTotemMap.set(t.x + ',' + t.z, t);
    }
    this.cache.clear();
  }

  // The camp, when this tile is part of its ground, or null.
  campAt(x, z) {
    const c = this.camp;
    if (!c) return null;
    const dx = x - c.x, dz = z - c.z;
    return Math.hypot(dx, dz) <= c.radius || c.approach?.has(`${dx},${dz}`) ? c : null;
  }

  /**
   * Registers the **City of Beginning** in the world and invalidates cached tiles.
   *
   * How: Stores `city` on `this.beginningCity` and clears `this.cache` (mirroring `setExileCity`).
   * Why: Ensures previously sampled tiles reflect the octagonal starter city's plaza, walls, and buildings.
   * Benefits:
   * - Clean dynamic placement without breaking terrain seed determinism.
   *
   * @param {Object|null} city - City of Beginning descriptor from `beginning-city.js`.
   */
  setBeginningCity(city) {
    this.beginningCity = city;
    this.cache.clear();
  }

  /**
   * Returns the City of Beginning if `(x, z)` lies within its octagonal starter city footprint.
   *
   * @param {number} x - Tile X.
   * @param {number} z - Tile Z.
   * @returns {Object|null} City of Beginning descriptor or `null`.
   */
  beginningCityAt(x, z) {
    return beginningCityCovers(this.beginningCity, x, z) ? this.beginningCity : null;
  }

  /**
   * Registers the Great Exile Pardon City of Velaris in the world and invalidates cached tiles.
   *
   * How: Stores `city` on `this.exileCity` and clears `this.cache` (mirroring `setCamp`).
   * Why: Tiles queried before the city was planned need to pick up its 5× star stone plaza and walls.
   * Benefits:
   * - Clean dynamic placement without touching terrain seed determinism.
   *
   * @param {Object|null} city - Velaris structure descriptor from `exile-city.js`.
   */
  setExileCity(city) {
    this.exileCity = city;
    this.cache.clear();
  }

  /**
   * Returns the Great Exile Pardon City of Velaris if `(x, z)` lies within its 5-pointed star footprint.
   *
   * @param {number} x - Tile X.
   * @param {number} z - Tile Z.
   * @returns {Object|null} Velaris descriptor or `null`.
   */
  exileCityAt(x, z) {
    return exileCityCovers(this.exileCity, x, z) ? this.exileCity : null;
  }

  // Put the Twelve's sites in the world. Tiles already worked out did not know they were there.
  setTwelve(sites) {
    this.twelve = sites;
    this.cache.clear();
  }

  // The site of the Twelve whose ground this tile is part of, or null.
  twelveAt(x, z) {
    if (!this.twelve) return null;
    for (const s of this.twelve.values()) if (Math.abs(x - s.x) <= s.radius && Math.abs(z - s.z) <= s.radius) return s;
    return null;
  }

  /**
   * Registers the boss-arena spatial lookup callback and clears cached tile objects so previously
   * queried tiles re-evaluate without natural clutter inside boss arenas.
   *
   * How: Stores `fn(x, z)` on `this.arenaLookup` and clears `this.cache` (mirroring `setCamp` and
   * `setTwelve`), without mutating `tile.settled` or creating circular imports between `world/` and `game/`.
   * Why: Grid territories and Twelve guardian sites are owned by `game/territories.js` and `world/twelve.js`,
   * yet `Worldgen.object()`, `Worldgen.seatNatural()`, and `render/terrain.js` need to clear trees, boulders,
   * rocks, and bushes across each boss's full arena radius and render a clear arena boundary.
   * Benefits:
   * - Zero circular dependencies and zero recursion during `territoryIn()` tile inspection.
   * - Guarantees every boss field is a clean, unobstructed circular arena with a readable border.
   *
   * @param {((x: number, z: number) => ({ x: number, z: number, radius: number, dist: number, tier: string, kind: string, sea: boolean }|null))|null} fn
   */
  setArenaLookup(fn) {
    this.arenaLookup = typeof fn === 'function' ? fn : null;
    this.cache.clear();
  }

  /**
   * Returns the land boss arena covering tile `(x, z)`, or `null` when outside every land boss arena.
   *
   * How: Delegates to `this.arenaLookup(x, z)` when registered, returning `{ x, z, radius, dist, tier, kind, sea }`.
   * Why: Provides a single O(1)-cached spatial query for clearing wild objects (`object`, `seatNatural`)
   * and styling the arena floor and perimeter ring (`render/terrain.js`).
   * Benefits:
   * - Consistent circular arena geometry across worldgen, terrain rendering, and boss aggro logic.
   *
   * @param {number} x - Integer tile X coordinate.
   * @param {number} z - Integer tile Z coordinate.
   * @returns {{ x: number, z: number, radius: number, dist: number, tier: string, kind: string, sea: boolean }|null}
   */
  arenaAt(x, z) {
    return this.arenaLookup ? this.arenaLookup(x, z) : null;
  }

  /**
   * Registers the sea-boss ocean-basin spatial lookup callback and clears the tile cache so
   * saltwater tiles around sea territories and sea Twelve sites re-evaluate with full-depth basins.
   *
   * How: Stores `fn(x, z)` on `this.seaBasinLookup` and resets `this.cache`, mirroring `setArenaLookup`
   * without introducing circular imports between `world/` and `game/`.
   * Why: Giant sea bosses (`megalodon`, `kraken`, `leviathan`) stand 23.8–24.2 tiles tall, whereas
   * default ocean seabeds average `-3.7` to `-8.7` (capped at `-22`), burying up to 80% of their
   * meshes beneath the opaque seabed once submerged under `WATER_Y`.
   * Benefits:
   * - Carves smooth, voxel-stepped deep basins (`-27.5` / `-12.5`) strictly beneath saltwater tiles
   *   so every sea boss's full 3D mesh stays completely visible above the seabed and below `WATER_Y`.
   * - Zero circular dependencies and re-entrancy guarded during `territoryIn()` tile inspection.
   *
   * @param {((x: number, z: number) => ({ x: number, z: number, radius: number, dist: number, floorBed: number, kind: string }|null))|null} fn
   */
  setSeaBasinLookup(fn) {
    this.seaBasinLookup = typeof fn === 'function' ? fn : null;
    this.cache.clear();
  }

  // Registers the boss-pit lookup ((x, z) => pit or null, see boss-pit.js). Tiles already worked out
  // did not know of the pits.
  setPitLookup(fn) {
    this.pitLookup = typeof fn === 'function' ? fn : null;
    this.cache.clear();
  }

  /**
   * Returns the sea-boss deep ocean basin covering tile `(x, z)`, or `null` when outside every basin.
   *
   * How: Delegates to `this.seaBasinLookup(x, z)` when registered.
   * Why: Exposes a clean query for tests and terrain/spawn checks to verify basin coverage.
   * Benefits:
   * - Single source of truth shared between `Worldgen.build()` and verification tests.
   *
   * @param {number} x - Integer tile X coordinate.
   * @param {number} z - Integer tile Z coordinate.
   * @returns {{ x: number, z: number, radius: number, dist: number, floorBed: number, kind: string }|null}
   */
  seaBasinAt(x, z) {
    return this.seaBasinLookup ? this.seaBasinLookup(x, z) : null;
  }

  // The settlement planned for one square of the settlement grid, or null. Worked out once.
  settlementFor(cellX, cellZ) {
    const key = cellX + ',' + cellZ;
    if (!this.settlements.has(key)) this.settlements.set(key, planSettlement(this.seed, cellX, cellZ, (x, z) => this.natural(x, z)));
    return this.settlements.get(key);
  }

  // The settlement whose shaped ground this tile is part of, or null.
  settlementAt(x, z) {
    const st = this.settlementFor(Math.floor(x / CELL), Math.floor(z / CELL));
    return settlementCovers(st, x, z) ? st : null;
  }

  // The landmark planned for one square of the landmark grid, or null. Worked out once.
  landmarkFor(cellX, cellZ) {
    const key = cellX + ',' + cellZ;
    if (!this.landmarks.has(key)) {
      this.landmarks.set(key, planLandmark(this.seed, cellX, cellZ, (x, z) => this.natural(x, z), (x, z) => !this.settlementsNear(x, z, 50).length));
    }
    return this.landmarks.get(key);
  }

  // The landmark whose ground this tile is part of, or null.
  landmarkAt(x, z) {
    const lm = this.landmarkFor(Math.floor(x / LCELL), Math.floor(z / LCELL));
    return lm && landmarkCovers(lm, x, z) ? lm : null;
  }

  /**
   * Registers the 4 Known Dungeons and 12 Calamity Dungeons on `Worldgen` and primes their floor metadata.
   *
   * How: Stores the `Map<string, Object>` on `this.fixedDungeons`, registers each dungeon's underground
   * slot metadata (`tier`, `totalFloors`, `calamity`), and invalidates `this.cache`.
   * Why: Mirrors `setTwelve()` so fixed world dungeons sit on leveled `11×11` plazas and render their
   * walkable 3D stone halls cleanly across all chunks and maps.
   * Benefits:
   * - Deterministic, save-stable coordinates for all 16 world-featured dungeons.
   *
   * @param {Map<string, Object>|null} sites - Map of fixed dungeon descriptors.
   */
  setFixedDungeons(sites) {
    this.fixedDungeons = sites;
    if (sites) {
      for (const d of sites.values()) {
        this.dungeonSlotMeta.set(d.slot, { tier: d.tier, totalFloors: d.totalFloors, calamity: !!d.calamity });
      }
    }
    this.cache.clear();
  }

  /**
   * Registers the 48 continental 3D Fortresses on `Worldgen` and invalidates cached tiles.
   *
   * How: Stores `sites` (`Map<string, Object>`) on `this.fortresses` and clears `this.cache` so
   * fortress tiles level cleanly onto dry stone plazas.
   * Why: Mirrors `setFixedDungeons()` for save-stable continental fortresses.
   * Benefits: Zero circular imports and immediate 3D chunk/map integration.
   *
   * @param {Map<string, Object>|null} sites - Map of fortress descriptors from `planFortresses()`.
   */
  setFortresses(sites) {
    this.fortresses = sites;
    this.cache.clear();
  }

  // Put the Caldera of the Unmade in the world (caldera.js). Tiles already worked out did not know it was there.
  setCaldera(site) {
    this.caldera = site ?? null;
    this.cache.clear();
  }

  // The Caldera of the Unmade, when this tile is part of its ground, or null.
  calderaAt(x, z) {
    return calderaCovers(this.caldera, x, z) ? this.caldera : null;
  }

  /** Registers stable Path Teacher hermitages and invalidates sampled terrain. */
  setHermitages(sites) {
    this.hermitages = sites ?? [];
    this.cache.clear();
  }

  /** Registers the Sunken Colosseum (or null) and invalidates sampled terrain. */
  setColosseum(site) {
    this.colosseum = site ?? null;
    this.cache.clear();
  }

  /** Returns the Sunken Colosseum when its footprint covers `(x, z)`, or `null`. */
  colosseumAt(x, z) {
    if (!this.colosseum || isDungeonRealm(x, z)) return null;
    return colosseumCovers(this.colosseum, x, z) ? this.colosseum : null;
  }

  /** Returns the Path Teacher hermitage covering `(x, z)`, or `null`. */
  hermitageAt(x, z) {
    if (isDungeonRealm(x, z)) return null;
    return this.hermitages.find((site) => hermitageCovers(site, x, z)) ?? null;
  }

  /**
   * Returns the continental Fortress whose 3D footprint covers `(x, z)`, or `null`.
   *
   * @param {number} x - Tile X.
   * @param {number} z - Tile Z.
   * @returns {Object|null} Fortress descriptor or `null`.
   */
  fortressAt(x, z) {
    if (!this.fortresses || isDungeonRealm(x, z)) return null;
    for (const f of this.fortresses.values()) {
      if (fortressCovers(f, x, z)) return f;
    }
    return null;
  }

  /**
   * Collects every continental Fortress within `radius` tiles of `(x, z)`.
   *
   * @param {number} x - Center X.
   * @param {number} z - Center Z.
   * @param {number} radius - Search radius in tiles.
   * @returns {Object[]} Array of matching fortress descriptors.
   */
  fortressesNear(x, z, radius) {
    if (!this.fortresses || isDungeonRealm(x, z)) return [];
    const out = [];
    for (const f of this.fortresses.values()) {
      if (Math.hypot(f.x - x, f.z - z) <= radius) out.push(f);
    }
    return out;
  }

  /**
   * Registers underground floor generation metadata for a dungeon slot (`0..511`) and clears any
   * stale cached layout if metadata changed.
   *
   * @param {number} slot - Underground slot index.
   * @param {{ tier: number, totalFloors: number, calamity?: boolean }} meta - Tier and depth config.
   */
  registerDungeonSlot(slot, meta) {
    const prev = this.dungeonSlotMeta.get(slot);
    if (!prev || prev.tier !== meta.tier || prev.totalFloors !== meta.totalFloors || !!prev.calamity !== !!meta.calamity) {
      this.dungeonSlotMeta.set(slot, meta);
      for (const k of [...this.dungeonFloorCache.keys()]) {
        if (k.startsWith(slot + ',')) this.dungeonFloorCache.delete(k);
      }
    }
  }

  /**
   * Retrieves (or builds & LRU-caches) the 3D underground cave floor layout for `(slot, floor)`.
   *
   * @param {number} slot - Dungeon slot (`0..511`).
   * @param {number} floor - 1-based floor number (`1..100`).
   * @returns {Object} Compiled cave layout from `buildCaveFloorLayout`.
   */
  caveFloorLayout(slot, floor) {
    const key = `${slot},${floor}`;
    let layout = this.dungeonFloorCache.get(key);
    if (!layout) {
      if (this.dungeonFloorCache.size >= 24) {
        const oldest = this.dungeonFloorCache.keys().next().value;
        this.dungeonFloorCache.delete(oldest);
      }
      layout = buildCaveFloorLayout(this.seed, slot, floor, this.dungeonSlotMeta.get(slot));
      this.dungeonFloorCache.set(key, layout);
    }
    return layout;
  }

  /**
   * Returns the deterministic regional dungeon planned for grid cell `(cellX, cellZ)`, or `null`.
   *
   * @param {number} cellX - Dungeon grid X index.
   * @param {number} cellZ - Dungeon grid Z index.
   * @returns {Object|null} Dungeon descriptor or `null`.
   */
  dungeonFor(cellX, cellZ) {
    const key = cellX + ',' + cellZ;
    if (!this.dungeons.has(key)) {
      const dg = planDungeon(
        this.seed,
        cellX,
        cellZ,
        (x, z) => this.natural(x, z),
        (x, z) => !this.settlementsNear(x, z, 165).length
          && dungeonFootprintClear(this, x, z)
          && !(this.fixedDungeons && [...this.fixedDungeons.values()].some((f) => Math.hypot(f.x - x, f.z - z) < 85)),
      );
      if (dg) this.dungeonSlotMeta.set(dg.slot, { tier: dg.tier, totalFloors: dg.totalFloors, calamity: false });
      this.dungeons.set(key, dg);
    }
    return this.dungeons.get(key);
  }

  /**
   * Returns the dungeon (Known, Calamity, or Regional) whose 3D structure covers tile `(x, z)`, or `null`.
   *
   * @param {number} x - Tile X.
   * @param {number} z - Tile Z.
   * @returns {Object|null} Dungeon descriptor or `null`.
   */
  dungeonAt(x, z) {
    if (isDungeonRealm(x, z)) return null;
    if (this.fixedDungeons) {
      for (const d of this.fixedDungeons.values()) {
        if (dungeonCovers(d, x, z)) return d;
      }
    }
    const dg = this.dungeonFor(Math.floor(x / DCELL), Math.floor(z / DCELL));
    return dg && dungeonCovers(dg, x, z) ? dg : null;
  }

  /**
   * Collects every dungeon entrance (Known, Calamity, and Regional) within `radius` tiles of `(x, z)`.
   *
   * @param {number} x - Center X.
   * @param {number} z - Center Z.
   * @param {number} radius - Search radius in tiles.
   * @returns {Object[]} Array of dungeon descriptors within range.
   */
  dungeonsNear(x, z, radius) {
    if (isDungeonRealm(x, z)) return [];
    const out = [];
    if (this.fixedDungeons) {
      for (const d of this.fixedDungeons.values()) {
        if (Math.hypot(d.x - x, d.z - z) <= radius) out.push(d);
      }
    }
    for (let cz = Math.floor((z - radius) / DCELL); cz <= Math.floor((z + radius) / DCELL); cz++) {
      for (let cx = Math.floor((x - radius) / DCELL); cx <= Math.floor((x + radius) / DCELL); cx++) {
        const dg = this.dungeonFor(cx, cz);
        if (dg && Math.hypot(dg.x - x, dg.z - z) <= radius) out.push(dg);
      }
    }
    return out;
  }

  // The ports within `radius` tiles, as places the people of a village are: { kind: 'port', key, name, x, z, radius, spots }.
  portsNear(x, z, radius) {
    return this.landmarksNear(x, z, radius).filter((lm) => lm.kind === 'port').map((lm) => lm.place ??= {
      kind: 'port', key: 'port:' + lm.key, name: lm.name, x: lm.x, z: lm.z, radius: PORT_LENGTH, h: 0, spots: [lm.spot], cells: new Map(), landmark: lm,
    });
  }

  // The buried treasure of a landmark: where its cache lies, { x, z }, or null. One a landmark, 10 to 24
  // tiles from it in a hashed direction, on dry open ground. A pure function of the seed.
  cacheFor(lm) {
    if (lm.cache !== undefined) return lm.cache;
    lm.cache = null;
    for (let k = 0; k < 8 && !lm.cache; k++) {
      const a = (hash2(lm.x, lm.z, this.seed + 640) + k / 8) * Math.PI * 2, r = 10 + hash2(lm.x, lm.z, this.seed + 641 + k) * 14;
      const x = Math.round(lm.x + Math.cos(a) * r), z = Math.round(lm.z + Math.sin(a) * r), t = this.tile(x, z);
      if (t.water || t.lava || t.ice || t.boiling || t.shore || t.land || t.settled || t.path || t.road || t.slabs) continue;
      lm.cache = { x, z };
    }
    return lm.cache;
  }

  // The chest of a landmark's cache if it lies on this tile, as a world-grown object, or null.
  cacheAt(x, z) {
    for (const lm of this.landmarksNear(x, z, 26)) {
      const c = this.cacheFor(lm);
      if (c && c.x === x && c.z === z) return { t: 'treasure_chest', v: 0, tier: Math.min(CHEST_TIERS.length - 1, chestTier(this.seed, x, z) + 1) };
    }
    return null;
  }

  // Is this spot lit by a lighthouse, whose light keeps the night's creatures off the coast round it?
  // A restored ruin (this.restored holds the keys of those the player has brought back) keeps a smaller circle.
  litNear(x, z) {
    for (const lm of this.landmarksNear(x, z, LIGHT_RADIUS)) {
      const reach = lm.lit ? LIGHT_RADIUS : this.restored.has(lm.key) ? RUIN_RADIUS : 0;
      if (reach && Math.hypot(lm.x - x, lm.z - z) <= reach) return true;
    }
    return false;
  }

  // Every landmark whose anchor is within `radius` tiles (none in a world saved before landmarks).
  landmarksNear(x, z, radius) {
    const out = [];
    if (this.noLandmarks) return out;
    for (let cz = Math.floor((z - radius) / LCELL); cz <= Math.floor((z + radius) / LCELL); cz++) {
      for (let cx = Math.floor((x - radius) / LCELL); cx <= Math.floor((x + radius) / LCELL); cx++) {
        const lm = this.landmarkFor(cx, cz);
        if (lm && Math.hypot(lm.x - x, lm.z - z) <= radius) out.push(lm);
      }
    }
    return out;
  }

  // The landmarks whose anchors lie in a box of tiles, for naming on the world map. Planning a square of
  // the grid can take a few milliseconds, so the squares not planned yet are planned nearest the middle
  // of the box first, and only until `until` (a performance.now() time) has passed, though always at
  // least one: the list then leaves out those still to plan, and `more` is set on it.
  landmarksIn(x0, z0, x1, z1, until = Infinity) {
    const out = [];
    if (this.noLandmarks) return out;
    const gx0 = Math.floor(x0 / LCELL), gx1 = Math.floor(x1 / LCELL), gz0 = Math.floor(z0 / LCELL), gz1 = Math.floor(z1 / LCELL);
    const mx = (x0 + x1) / 2 / LCELL - 0.5, mz = (z0 + z1) / 2 / LCELL - 0.5, todo = [];
    const take = (lm) => lm && lm.x >= x0 && lm.x <= x1 && lm.z >= z0 && lm.z <= z1 && out.push(lm);
    for (let cz = gz0; cz <= gz1; cz++) {
      for (let cx = gx0; cx <= gx1; cx++) {
        const lm = this.landmarks.get(cx + ',' + cz);
        if (lm === undefined) todo.push({ cx, cz, d: (cx - mx) ** 2 + (cz - mz) ** 2 });
        else take(lm);
      }
    }
    todo.sort((a, b) => a.d - b.d);
    let k = 0;
    while (k < todo.length && (k === 0 || performance.now() < until)) {
      const { cx, cz } = todo[k++];
      take(this.landmarkFor(cx, cz));
    }
    if (k < todo.length) out.more = true;
    return out;
  }

  // One cell of a settlement's or landmark's plan ({ obj, floor, roof }), or null.
  settledCell(x, z) {
    const cal = this.calderaAt(x, z);
    if (cal) return cal.cells.get((x - cal.x) + ',' + (z - cal.z)) ?? null;
    const st = this.settlementAt(x, z);
    if (st) return st.cells.get((x - st.x) + ',' + (z - st.z)) ?? null;
    const camp = this.campAt(x, z);
    if (camp) return camp.cells.get((x - camp.x) + ',' + (z - camp.z)) ?? null;
    const begin = this.beginningCityAt(x, z);
    if (begin) return begin.cells.get((x - begin.x) + ',' + (z - begin.z)) ?? null;
    const exile = this.exileCityAt(x, z);
    if (exile) return exile.cells.get((x - exile.x) + ',' + (z - exile.z)) ?? null;
    const hermitage = this.hermitageAt(x, z);
    if (hermitage) return hermitage.cells.get((x - hermitage.x) + ',' + (z - hermitage.z)) ?? null;
    const col = this.colosseumAt(x, z);
    if (col) return col.cells.get((x - col.x) + ',' + (z - col.z)) ?? null;
    const seal = this.twelveAt(x, z);
    if (seal) return seal.cells.get((x - seal.x) + ',' + (z - seal.z)) ?? null;
    const lm = this.noLandmarks ? null : this.landmarkAt(x, z);
    if (lm) return lm.cells.get((x - lm.x) + ',' + (z - lm.z)) ?? null;
    const dg = this.dungeonAt(x, z);
    if (dg) return dg.cells.get((x - dg.x) + ',' + (z - dg.z)) ?? null;
    const ft = this.fortressAt(x, z);
    return ft ? ft.cells.get((x - ft.x) + ',' + (z - ft.z)) ?? null : null;
  }

  // settledCell, worked out once per tile and kept beside the cached tile. Drawing a chunk asks it for
  // every storey of every tile, and each answer meant searching the camps, cities, landmarks, dungeons
  // and all the fortresses again: three quarters of the time a chunk took to build. The memo is keyed
  // by the cached tile itself, so it is forgotten exactly when the tile is (a new plan, changed ground).
  settledAt(x, z) {
    const t = this.cache.get((x + 33554432) * 67108864 + (z + 33554432));
    if (!t) return this.settledCell(x, z);
    let s = this.settledOf.get(t);
    if (s === undefined) this.settledOf.set(t, (s = this.settledCell(x, z)));
    return s;
  }

  // Nothing is laid on the ground any more: a planned floor is the tile's top block (see build).
  floorAt() { return null; }
  // The floor a plan has on the ground here, for the world map's picture of a town's streets.
  plannedFloorAt(x, z) { return this.settledAt(x, z)?.floor ?? (this.tile(x, z).road ? 'stone_floor' : null); }
  // What a settlement built on a storey above the ground here ({ obj, floor, roof }), or null.
  upperAt(x, z, level) { return this.settledAt(x, z)?.up?.[level] ?? null; }
  roofAt(x, z) { return this.settledAt(x, z)?.roof ?? null; }

  // Every settlement whose middle is within `radius` tiles.
  settlementsNear(x, z, radius) {
    const out = [];
    for (let cz = Math.floor((z - radius) / CELL); cz <= Math.floor((z + radius) / CELL); cz++) {
      for (let cx = Math.floor((x - radius) / CELL); cx <= Math.floor((x + radius) / CELL); cx++) {
        const st = this.settlementFor(cx, cz);
        if (st && Math.hypot(st.x - x, st.z - z) <= radius) out.push(st);
      }
    }
    return out;
  }

  // Every stack, island, plateau and mesa whose middle is within `radius` tiles, nearest first: only those
  // that stand on the ground. Some are planned where the world does not build them (in a frozen, burning,
  // mountain or snow country, or under a river): those are left out, so nothing names or marks a mesa
  // that is not there.
  landformsNear(x, z, radius) {
    return this.forms.near(x, z, radius).filter((f) => this.natural(Math.round(f.x), Math.round(f.z)).land === f.layer.land);
  }

  // The land as it would be with nobody living on it. A fresh object each time; tile() is the cached, final answer.
  natural(x, z) {
    if (this.prefilled.size) {
      const k = tileKey(x, z), pre = this.prefilled.get(k);
      if (pre) {
        this.prefilled.delete(k); // build() changes the tile it is given: never hand the same one out twice
        return pre;
      }
    }
    if (isDungeonRealm(x, z)) {
      const slot = Math.floor((x - DUNGEON_REALM_X) / FLOOR_CELL);
      const floor = Math.floor(z / FLOOR_CELL) + 50;
      if (slot >= 0 && slot < 512 && floor >= 1 && floor <= 100) {
        const layout = this.caveFloorLayout(slot, floor);
        if (layout.carved.has(`${x},${z}`)) {
          return {
            h: 0, bed: null, water: false, salt: false, biome: 'mountain', shore: false,
            lava: false, ice: false, boiling: false, frost: 0, heat: 0,
            slabs: [[7, 16]], land: 'stacks', path: undefined, cave: 'chamber',
            dungeonRealm: true, obj: undefined,
          };
        }
      }
      return {
        h: 16, bed: null, water: false, salt: false, biome: 'mountain', shore: false,
        lava: false, ice: false, boiling: false, frost: 0, heat: 0,
        slabs: undefined, land: 'stacks', path: undefined, cave: undefined,
        dungeonRealm: true, obj: undefined,
      };
    }
    const s = this.seed;
    const OCEAN = this.type.sea;
    const d = Math.hypot(x, z);
    // Shapes at several scales: continents and vast oceans, mountain ranges, and local bumps with ponds.
    // The old start area at the origin is lifted so it is always dry, gentle land.
    const cont = this.continent(x, z);
    const n = fbm(x / 48, z / 48, s, 3) + Math.max(0, 1 - d / 12) * 0.5;
    const { frost, heat } = this.climate(x, z);
    let h, bed = null, water = false, salt = false, shore = false, biome = 'meadow', lava = false, ice = false, boiling = false;

    if (cont < OCEAN) {
      // Sea: the bed drops away in steps, down to deep trenches far from land (safely above BEDROCK = -30).
      water = salt = true;
      h = WATER_Y;
      bed = Math.max(-28, -0.7 - Math.floor((OCEAN - cont) * 330) * 0.5);
      biome = 'ocean';
      // the sea of the volcanic region boils: only a submarine survives it
      boiling = heat > 0.04;
      // the sea of the frozen region is one great sheet of ice, broken by the odd patch of open water
      if (frost > 0.1 && fbm(x / 34, z / 34, s + 61, 2) < 0.3) {
        water = salt = false;
        ice = true;
        bed = null;
        h = WATER_Y + 0.1;
        biome = 'winter';
      }
    } else {
      const coast = cont < OCEAN + 0.002;
      if (n < -0.3 && !coast) {
        if (frost > 0) {
          // frozen pond: solid ice to walk on
          ice = true;
          h = 0;
        } else if (heat > 0.45) {
          // in the heart of the volcanic region the hollows hold lava instead of water
          lava = true;
          h = 0;
        } else if (heat > 0) h = 0; // the ponds have dried up
        else {
          // freshwater pond, shallow enough to wade
          water = true;
          h = WATER_Y;
          bed = -0.9;
        }
      } else h = Math.min(2.5, Math.max(0, Math.floor((n + 0.3) * 5) * 0.5));
      shore = !water && !ice && !lava && frost <= 0 && heat <= 0 && (coast || n < -0.24);

      if (frost > 0) biome = 'winter';
      else if (heat > 0) biome = 'ash';
      const tier = this.regionAt(x, z).tier;
      if (frost <= 0 && heat <= 0) biome = landBiome(tier, fbm(x / 90, z / 90, s + 705, 2));

      const inland = Math.min(1, Math.max(0, (cont - OCEAN - 0.002) / 0.05));
      // Mountains: broad ranges that climb very high, fading in away from the old start and the coast.
      const rise = this.mountainRise(x, z, cont);
      if (rise >= 0.5) {
        if (water) {
          water = false;
          bed = null;
          h = 0;
        }
        ice = lava = false;
        h = Math.min(56, h + rise);
        shore = false;
        // snow caps: only the highest peaks elsewhere, nearly everything in the frozen region, none in the heat
        if (!(TAME[tier] !== undefined && rise < HILL)) biome = heat <= 0 && h >= (frost > 0 ? 5 : SNOW_LINE) ? 'snow' : 'mountain';
      }

      // Volcanoes: cones with a crater of lava at the top, found only in the volcanic region.
      const vol = coast || heat <= 0 ? null : this.volcanoAt(x, z);
      if (vol) {
        const { v, r } = vol;
        const cone = (q) => v.height * Math.pow(Math.max(0, 1 - q / v.radius), 1.5);
        const rough = 1 + 0.08 * fbm(x / 9, z / 9, s + 55, 2);
        // inside the rim the ground drops to a crater floor
        const top = r < 8 ? cone(8) - 3.5 : cone(r) * rough;
        const vh = Math.floor(top * inland * 2) / 2;
        if (vh > h) {
          h = vh;
          shore = false;
          lava = false;
        }
        if (r < v.radius * 0.85 && vh >= 1) biome = 'volcano';
        if (r < 6 && vh === h) lava = true;
      }
    }
    // bed: seabed height under water (null on land). salt: sea water, not drinkable.
    // lava: burns whoever stands in it. ice: frozen water, solid to walk on.
    // frost / heat: how deep this spot is in the frozen or the volcanic region (0 = outside).
    // boiling: scalding sea in the volcanic region.
    // The rugged country: rock raised into stacks, plateaus and mesas, with slabs that overhang,
    // arch over and roof caves. Never in the harsh regions, never on a mountain.
    // slabs: rock above open space, [[lo, hi], ...]. land: which rugged country this is.
    // path: part of a route up, kept clear.
    let slabs, land, path, cave;
    if (frost <= 0 && heat <= 0 && !ice && !lava && biome !== 'mountain' && biome !== 'snow') {
      const form = this.forms.at(x, z, { h, water, salt, bed });
      if (form) {
        if (form.water) {
          water = true; // a river
          salt = shore = false;
        }
        if (form.dry) {
          water = salt = shore = false;
          bed = null;
          if (biome === 'ocean') biome = 'meadow'; // rock that rises from the sea is grassed over
        }
        if (form.h !== undefined) h = form.h;
        if (form.bed !== undefined) bed = form.bed;
        if (form.shore) shore = true;
        if (form.biome) biome = form.biome;
        ({ slabs, land, path, cave } = form);
      }
    }
    if (water) bed = Math.min(Math.floor(h), cubeLevel(bed));
    else h = cubeLevel(h);
    if (slabs) slabs = slabs.map(([lo, hi]) => [cubeLevel(lo), Math.max(cubeLevel(lo) + CUBE, cubeLevel(hi))]);
    return { h, bed, water, salt, biome, shore, lava, ice, boiling, frost, heat, slabs, land, path, cave, obj: undefined };
  }
  // Natural object on a tile, or null. The returned object is shared: do not mutate it.
  object(x, z) {
    const t = this.tile(x, z);
    if (t.obj !== undefined) return t.obj;
    if (t.dungeonRealm) {
      if (!t.cave) return (t.obj = null);
      const slot = Math.floor((x - DUNGEON_REALM_X) / FLOOR_CELL);
      const floor = Math.floor(z / FLOOR_CELL) + 50;
      const found = slot >= 0 && slot < 512 && floor >= 1 && floor <= 100
        ? this.caveFloorLayout(slot, floor).objs.get(`${x},${z}`)
        : null;
      return (t.obj = found ? { ...found } : null);
    }
    if (t.settled) {
      // inside a settlement only what was planned stands; nothing grows wild
      const planned = this.settledCell(x, z)?.obj;
      t.obj = planned ? { ...planned } : null;
      return t.obj;
    }
    // a highway is kept clear but for the lanterns along it
    if (t.road) {
      const here = this.roads.at(x, z);
      t.obj = here?.t ? { ...here } : null; // a lantern stands here; a causeway is the road itself
      return t.obj;
    }
    // a route up is kept clear from end to end
    if (t.path) {
      t.obj = null;
      return null;
    }
    // a boss field's arena is kept clear of trees, boulders, rocks, bushes and clutter, and so is the
    // stair out of its pit
    if (!t.water && (t.stair || this.arenaAt(x, z))) {
      t.obj = null;
      return null;
    }
    // a landmark's buried treasure, and the hoard at the heart of a cave
    const buried = this.noLandmarks ? null : this.cacheAt(x, z);
    if (buried) return (t.obj = buried);
    const hoard = this.noChambers || t.cave !== 'chamber' ? null : this.heartAt(x, z);
    if (hoard) return (t.obj = hoard);
    // 4 outlying Dewhaven ward totems (Hesper's 5-totem ward mission before the City of Beginning)
    const dewTotem = this.dewhavenTotemMap.size && !t.water && !t.lava && !t.ice && !t.boiling && !t.slabs
      ? this.dewhavenTotemMap.get(x + ',' + z)
      : null;
    if (dewTotem) return (t.obj = { t: 'dewhaven_totem', totemId: dewTotem.id, fixed: true });
    // guaranteed starter coal and copper surface rocks near a new player's spawn
    const starter = this.starterOres.size && !t.water && !t.lava && !t.ice && !t.boiling && !t.slabs
      ? this.starterOres.get(x + ',' + z)
      : null;
    if (starter) return (t.obj = { ...starter });
    let obj = null;
    if ((t.salt || !t.water) && !t.lava && !t.ice && !t.boiling && Math.hypot(x, z) > 2) {
      // the seabed has its own life, changing with depth
      const depth = t.salt ? WATER_Y - t.bed : 0;
      const table = t.salt ? (depth < 2 ? SEABED.shallow : depth < 4 ? SEABED.mid : SEABED.deep) : t.shore ? SHORE.spawn : BIOMES[t.biome].spawn;
      let r = hash2(x, z, this.seed + 11);
      const trees = this.type.trees;
      for (const [id, chance] of table) {
        const p = trees !== 1 && id.startsWith('tree_') ? chance * trees : chance;
        if (r < p) {
          obj = { t: id, v: (hash2(x, z, this.seed + 12) * 4) | 0 };
          if (isTreasure(id)) obj.tier = chestTier(this.seed, x, z);
          break;
        }
        r -= p;
      }
    }
    // under rock there is no light to grow by: a natural cave has its own things instead
    const nat = naturalSlabs(t), floor = t.h0 ?? t.h; // as the world made it, whatever the player has dug since
    const chamber = !this.noChambers && t.cave === 'chamber'; // a chamber's roof is higher than a passage's, and its floor richer
    if (nat && !t.water && !t.lava && !t.ice && !t.boiling && Math.hypot(x, z) > 2 && (chamber || ceilingAbove({ h: floor, slabs: nat }, floor + 0.01) - floor <= CAVE_ROOF)) obj = this.caveFind(x, z, chamber);
    else if (obj && t.slabs && !t.water && !UNDER_ROCK.has(obj.t) && !obj.t.startsWith('rock_')) obj = null;
    t.obj = obj;
    return obj;
  }

  // The heart of the cave in one square of the heart grid: { x, z }, the chamber tile nearest its middle
  // (within HEART_REACH), or null. Where the keeper is, and the hoard it keeps. A pure function of the seed.
  heartFor(cellX, cellZ) {
    const key = cellX + ',' + cellZ;
    if (!this.hearts.has(key)) {
      let heart = null;
      if (hash2(cellX, cellZ, this.seed + 660) < HEART_CHANCE) {
        const mx = cellX * HEART_CELL + 16 + Math.floor(hash2(cellX, cellZ, this.seed + 661) * (HEART_CELL - 32));
        const mz = cellZ * HEART_CELL + 16 + Math.floor(hash2(cellX, cellZ, this.seed + 662) * (HEART_CELL - 32));
        let best = Infinity;
        for (let dz = -HEART_REACH; dz <= HEART_REACH; dz++) for (let dx = -HEART_REACH; dx <= HEART_REACH; dx++) {
          const d = Math.hypot(dx, dz);
          if (d >= best || d > HEART_REACH) continue;
          const t = this.tile(mx + dx, mz + dz);
          if (t.cave === 'chamber' && !t.water && !t.lava && !t.settled) {
            // in the body of a chamber, not on a thin edge of one: most of the ground round it is chamber too
            let room = 0;
            for (let oz = -2; oz <= 2; oz++) for (let ox = -2; ox <= 2; ox++) {
              const n = this.tile(mx + dx + ox, mz + dz + oz);
              if (n.cave === 'chamber' && !n.water && Math.abs(n.h - t.h) <= 1) room++;
            }
            if (room < 15) continue;
            best = d;
            heart = { x: mx + dx, z: mz + dz };
          }
        }
      }
      this.hearts.set(key, heart);
    }
    return this.hearts.get(key);
  }

  // The hoard of a cave's heart if it lies on this tile, a chest of tier three or better, or null.
  heartAt(x, z) {
    const h = this.heartFor(Math.floor(x / HEART_CELL), Math.floor(z / HEART_CELL));
    return h && h.x === x && h.z === z ? { t: 'treasure_chest', v: 0, tier: 3 + (hash2(x, z, this.seed + 663) < 0.3 ? 1 : 0) } : null;
  }

  // Every heart within `radius` tiles of a spot: [{ x, z }].
  heartsNear(x, z, radius) {
    const out = [];
    for (let cz = Math.floor((z - radius) / HEART_CELL); cz <= Math.floor((z + radius) / HEART_CELL); cz++) {
      for (let cx = Math.floor((x - radius) / HEART_CELL); cx <= Math.floor((x + radius) / HEART_CELL); cx++) {
        const h = this.noChambers ? null : this.heartFor(cx, cz);
        if (h && Math.hypot(h.x - x, h.z - z) <= radius) out.push(h);
      }
    }
    return out;
  }

  // What the dice leave on the floor of a natural cave here, or null.
  caveFind(x, z, chamber = false) {
    let r = hash2(x, z, this.seed + 31);
    for (const [id, chance] of chamber ? CHAMBER : CAVE) {
      if (r < chance) return { t: id, v: (hash2(x, z, this.seed + 32) * 4) | 0 };
      r -= chance;
    }
    return null;
  }

  // What grows on the tops of rock over open space (arches, overhangs, ledges), as { '@4': object }, or
  // null: a thinner version of the biome's own plants, only on a top with open sky over it and a floor
  // at the same height on at least three sides, so a thin crest stays bare. A tree wants all four.
  seatNatural(x, z) {
    const t = this.tile(x, z);
    if (t.seatObjs !== undefined) return t.seatObjs;
    if (t.stair || this.arenaAt?.(x, z)) {
      t.seatObjs = null;
      return null;
    }
    let out = null;
    const nat = naturalSlabs(t);
    if (nat && !t.settled && !t.path && !t.water && !t.lava && !t.ice && !t.boiling && BIOMES[t.biome]) {
      const floors = surfaces(t);
      nat.forEach(([, top], k) => {
        if (nat.some(([lo]) => lo >= top - 1e-6)) return; // rock over it
        if (!floors.some((f) => Math.abs(f - top) < 0.05)) return; // dug away, or laid over, since
        let level = 0;
        for (const [dx, dz] of SIDES4) if (surfaces(this.tile(x + dx, z + dz)).some((f) => Math.abs(f - top) < 0.05)) level++;
        if (level < 3) return;
        let r = hash2(x, z, this.seed + 21 + k);
        for (const [id, chance] of BIOMES[t.biome].spawn) {
          const tree = id.startsWith('tree_');
          if (tree && level < 4) continue;
          const p = chance * (tree ? 0.4 : 0.7);
          if (r < p) {
            (out ??= {})[seatLevel(top)] = { t: id, v: (hash2(x, z, this.seed + 22 + k) * 4) | 0 };
            return;
          }
          r -= p;
        }
      });
    }
    t.seatObjs = out;
    return out;
  }
}
