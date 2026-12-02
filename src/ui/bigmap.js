import { EXPLORE_CELL } from '../game/game.js';
import { KEEPER_BY_ID } from '../game/keepers.js';
import { ITEMS } from '../game/items.js';
import { LORE } from '../game/mythics.js';
import { BIOMES, placeName } from '../world/biomes.js';
import { REGION_ORDER, regionBandText, regionOf } from '../world/regions.js';
import {
  CHUNK_PX, MIN_LEVEL, MAX_LEVEL, DETAIL_LEVEL, chunkTiles, chunkKey, levelFor, clampScale,
  zoomAbout, visibleChunks, sampleChunk, roofTint, floorTint, fitScale, glide,
} from './map-tiles.js';
import { WORLD_HALF_X, WORLD_HALF_Z } from '../world/region-map.js';
import { RegionOverlay } from './map-regions.js';
import { REGIONS } from '../world/regions.js';
import { REGION_INDEX, buildRegionHighlightPixels, regionLoreOf, regionPlaceName, tierHexColor, tierLegendEntries, tileRegionId } from './map-tiers.js';

const DEFAULT_SCALE = 0.5; // pixels per tile the first time the map opens: two tiles to the pixel
const DRAG_THRESHOLD = 5; // screen pixels a press may wander and still count as a click
const WHEEL_ZOOM = 0.0022; // zoom per wheel pixel: one notch of a mouse wheel is about ×1.25
const PINCH_ZOOM = 0.012; // trackpad pinches arrive as small wheel steps with ctrl held
const ZOOM_EASE = 18; // how quickly the view catches up with the wheel, per second
const FLING_FRICTION = 4.5; // how quickly a flung map slows down, per second
const MAX_FLING = 3000; // fastest a flung map travels, in screen pixels per second
const PIXEL_BUDGET = 9e6; // cached chunk pixels kept before the least recently seen are let go
const COMPOSE_MS = 6; // time per frame spent drawing objects onto newly arrived close-up chunks
const LABEL_REACH = 800; // landmarks are named this many tiles each way from the middle, not a whole continent
const LABEL_MS = 3; // time per frame spent planning landmark squares not yet planned, to name them
const FLY_HOLD = 300; // a glide to a place (a treasure map's) waits this long on the player, so it is seen to start there
const FLY_MS = 1100; // and then takes this long
const FLY_FAR = DEFAULT_SCALE; // it ends no farther out than this, and no closer in than
const FLY_NEAR = 4; // this, where each tile's chest and tree are drawn
const BG = '#1c2542';
const hex = (n) => '#' + n.toString(16).padStart(6, '0');

const TREES = {
  tree_oak: '#3e8034', tree_pine: '#265c34', tree_snowpine: '#b8d7e3', tree_orange: '#d97228', tree_red: '#b83b2c',
  tree_yellow: '#d9b534', tree_pink: '#e88fb0', tree_purple: '#9d6bbf', tree_dead: '#6b625c',
};
const ORES = { rock_coal: '#242428', rock_copper: '#d4743b', rock_iron: '#b56d4c', rock_silver: '#dfe6ee', rock_gold: '#f2c94c', rock_crystal: '#69e2f5', rock_rime: '#9ee8ff', rock_ember: '#ff6a1a' };

// One object seen from above, filling a tile of P pixels whose top left corner is (x, y).
function drawObject(c, id, x, y, P, obj) {
  const cx = x + P / 2, cy = y + P / 2;
  const dot = (r, color) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(cx, cy, Math.max(0.8, r), 0, Math.PI * 2);
    c.fill();
  };
  const box = (pad, color) => {
    c.fillStyle = color;
    c.fillRect(x + pad, y + pad, P - pad * 2, P - pad * 2);
  };
  if (id.startsWith('tree_')) {
    if (P >= 8) {
      c.fillStyle = 'rgba(0, 0, 0, 0.22)';
      c.beginPath();
      c.arc(cx + P * 0.08, cy + P * 0.1, P * 0.42, 0, Math.PI * 2);
      c.fill();
    }
    dot(P * 0.42, TREES[id] ?? TREES.tree_oak);
    if (P >= 16) {
      c.fillStyle = 'rgba(255, 255, 255, 0.16)';
      c.beginPath();
      c.arc(cx - P * 0.13, cy - P * 0.13, P * 0.16, 0, Math.PI * 2);
      c.fill();
    }
  } else if (id === 'boulder' || id.startsWith('rock_')) {
    box(P * 0.16, '#7b7f86');
    if (P >= 8) {
      c.fillStyle = 'rgba(255, 255, 255, 0.14)';
      c.fillRect(x + P * 0.16, y + P * 0.16, P * 0.68, P * 0.14);
    }
    if (ORES[id]) box(P * 0.34, ORES[id]);
  } else if (/chest|hoard|lostbag/.test(id)) {
    box(P * 0.18, id === 'lostbag' ? '#c0392b' : '#9c632b');
    c.strokeStyle = '#ffd24a';
    c.lineWidth = Math.max(1, P * 0.08);
    c.strokeRect(x + P * 0.18, y + P * 0.18, P * 0.64, P * 0.64);
  } else if (/campfire|lamp|lantern|furnace|kiln/.test(id)) {
    if (P >= 8) dot(P * 0.36, 'rgba(255, 170, 60, 0.35)');
    dot(P * 0.2, '#ff8c24');
  } else if (/stairs|steps/.test(id)) {
    box(P * 0.08, id.startsWith('stone') || id.startsWith('brick') ? '#8b8e95' : '#9a6b3e');
    if (P >= 12) {
      c.fillStyle = 'rgba(0, 0, 0, 0.2)';
      for (let k = 1; k < 4; k++) c.fillRect(x + P * 0.08, y + (P * k) / 4, P * 0.84, Math.max(1, P * 0.05));
    }
  } else if (/wall|door|fence|gate|window|arch|battlement|pier/.test(id)) {
    box(Math.min(1, P * 0.06), /stone|brick|battlement|arch|pier|slit/.test(id) ? '#7d8087' : '#8f6239');
    if (id.startsWith('door') || id === 'gate') box(P * 0.3, '#5a3a20');
  } else if (id === 'soil') {
    box(P * 0.06, '#6e4a2c');
    if (P >= 12) {
      c.fillStyle = obj?.crop >= 0 ? '#7cc24a' : 'rgba(0, 0, 0, 0.25)';
      for (let k = 1; k < 4; k++) c.fillRect(x + P * 0.14, y + (P * k) / 4 - P * 0.04, P * 0.72, P * 0.08);
    }
  } else if (/bush|kelp|coral|clam|planter/.test(id)) {
    dot(P * 0.26, id.startsWith('coral') ? '#e86f8c' : id === 'kelp' ? '#2c7a52' : id === 'clam' ? '#d8c7a8' : id === 'bush_bare' ? '#8a7a5a' : '#4a8f3b');
  } else if (/bench|table|chair|shelf|cabinet|bed|irrigator|cairn/.test(id)) {
    box(P * 0.2, id === 'bed' ? '#c25b5b' : '#a0703f');
  } else if (P >= 12) {
    // the small things on the ground only show right up close
    const small = { flower: '#ffdf59', tallgrass: '#6cb54a', stick: '#8a6239', pebble: '#9a9ea5' }[id];
    if (small) box(P * 0.4, small);
    else dot(P * 0.16, '#d9cbb0');
  }
}

/**
 * The world map: a full-screen, pannable, zoomable view of the whole world.
 *
 * The land is drawn as square chunks at fixed zoom levels (see map-tiles.js), worked out by a few
 * background workers and cached, so panning and zooming only ever wait for ground not yet seen.
 * While a chunk is on its way, the same ground is stretched from a coarser level already in the cache,
 * or shrunk from a finer one, so the view never goes blank. Zooming eases towards each wheel step
 * around the cursor; dragging pans and can be flung; two fingers pinch. From DETAIL_LEVEL up each tile
 * also shows its tree, rock or ore, chest, campfire, wall, floor and roof, as the world has them now.
 */
export class BigMap {
  constructor(game) {
    this.game = game;
    this.root = document.getElementById('bigmap');
    this.canvas = this.root.querySelector('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.info = this.root.querySelector('.info');
    this.scale = DEFAULT_SCALE; // screen pixels per world tile, kept between openings
    this.cx = 0; // world tile at the middle of the screen
    this.cz = 0;
    this.width = 0; // canvas size in CSS pixels
    this.height = 0;
    this.dpr = 1;
    this.chunks = new Map(); // chunkKey -> { level, cx, cz, req, state, n, small, canvas, objs, names, stale, used }
    this.pixels = 0; // pixels held by cached chunks
    this.wanted = []; // chunks to work out next, most wanted first
    this.workers = null; // started the first time the map opens; empty when workers are unavailable
    this.requests = 0;
    this.sentGround = null; // the dug and built-up ground the workers were last given
    this.groundVersion = -1;
    this.zoomGoal = null; // { scale, sx, sy }: where the wheel is easing the view, about screen point sx, sy
    this.fling = null; // { vx, vy } in screen pixels per second, after a drag is let go
    this.flight = null; // { from, to, t0, ms }: a glide from one { cx, cz, scale } to another (see map-tiles glide)
    this.pointers = new Map(); // pointerId -> { x, y } while pressed
    this.gesture = null;
    this.cursor = null; // [x, y] of the mouse over the map, for naming the place under it
    this.frame = 0;
    this.last = 0;
    this.lastDraw = 0;
    this.dirty = true;
    this.infoText = '';
    this.showTiers = true;
    this.showFog = true;
    this.filters = { quests: true, sites: true, dungeons: true, towns: true };
    this.selectedRegion = null;
    this.hoveredRegion = null;
    this.hoverRid = null; // the region (id in the world's region map) under the mouse
    this.selectedRid = null; // the region clicked on, held until clicked again
    this.biomeTiers = false; // the old per-biome tier tint of the chunks: replaced by the regions' own patches
    this.loadLegend();
    this.facing = 0;
    this.labelBoxes = [];
    this.regionAnchors = new Map();
    this.tiersBtn = this.root.querySelector('#map-tiers');
    this.fogBtn = this.root.querySelector('#map-fog');
    this.coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    const frame = this.root.querySelector('.frame') ?? this.root;
    // where a job sends the player and what to do there, over the top of the map
    this.card = document.createElement('div');
    this.card.className = 'guide-card';
    this.card.hidden = true;
    this.card.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.legend = this.buildMapLegend();
    this.regionCard = this.buildRegionCard();
    frame.append(this.card, this.legend, this.regionCard);
    this.bind();
  }

  get open() { return !this.root.classList.contains('hidden'); }

  toggle() {
    if (this.open) this.hide();
    else this.show();
  }

  /**
   * Resolves the player's overworld map position, projecting underground dungeon delvers cleanly onto
   * their dungeon's overworld entrance hall.
   *
   * How: When `game.dungeons?.inside` is set, returns `{ x: inside.returnX, z: inside.returnZ, label }`
   * instead of the Underground Dungeon Realm coordinate (`x >= 65536`).
   * Why: Pressing `M` inside a 10–100F cave floor should show where you are in the real world rather
   * than panning off into the underground realm band.
   * Benefits:
   * - Consistent overworld map centering, flight animations, and `Locate Me` button behavior.
   *
   * @returns {{ x: number, z: number, label: string }}
   */
  playerMapSpot() {
    const inside = this.game.dungeons?.inside;
    if (inside) return { x: inside.returnX, z: inside.returnZ, label: `You (Floor ${inside.floor})` };
    return { x: this.game.player.x, z: this.game.player.z, label: 'You' };
  }

  // Opens the map on the player, or on a place being surveyed ({ name, distance, x, z }). A job's place
  // (see game/guide.js) also has a note on what to do there, and may be a whole country (`area`) or
  // have no one place at all (no x). A place to `fly` to (a read treasure map's) is glided to from the
  // player, so the way there is seen.
  show(survey = null) {
    this.game.revealForPlayer?.();
    this.survey = survey;
    this.showCard(survey?.note ? survey : null);
    this.root.classList.remove('hidden');
    this.resize();
    this.startWorkers();
    this.syncGround();
    // what stands on the land may have changed since the map was last open: draw it again as it is now
    for (const rec of this.chunks.values()) if (rec.level >= DETAIL_LEVEL && rec.state === 'ready') rec.stale = true;
    const at = survey?.x !== undefined && !survey.fly ? survey : this.playerMapSpot();
    this.cx = at.x;
    this.cz = at.z;
    this.zoomGoal = null;
    this.fling = null;
    this.flight = survey?.fly && survey.x !== undefined ? this.flightTo(survey.x, survey.z) : null;
    this.last = performance.now();
    this.dirty = true;
    this.game.encounters.visit(this.game, 'travel:map');
    this.update();
  }

  // A glide from the view as it is to (x, z), ending close enough in to make out the ground there, with
  // the player still on screen when they are near enough. Straight there when motion is turned down.
  flightTo(x, z) {
    const p = this.playerMapSpot(), scale = fitScale(p.x - x, p.z - z, this.width, this.height, FLY_FAR, FLY_NEAR);
    const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    return { from: { cx: this.cx, cz: this.cz, scale: this.scale }, to: { cx: x, cz: z, scale }, t0: performance.now() + (still ? 0 : FLY_HOLD), ms: still ? 0 : FLY_MS };
  }

  // Readies the map before it is first opened: the workers started and given the world, and the land
  // round the player worked out at the scale the map opens at. The landmarks there are planned for
  // naming in the game's idle moments. The first press of M then shows a finished map at once.
  warm() {
    if (this.open || this.workers) return;
    this.startWorkers();
    this.syncGround();
    const { x, z } = this.game.player;
    this.plan({ cx: x, cz: z, scale: this.scale, width: innerWidth || 800, height: innerHeight || 600 });
    this.pump();
    const idle = globalThis.requestIdleCallback ?? ((fn) => setTimeout(() => fn({ timeRemaining: () => 12 }), 50));
    const name = (deadline) => {
      if (this.open) return; // the map names them itself now
      // a square can take several milliseconds to plan: only start one with time to spare in the frame
      const left = deadline.timeRemaining();
      if (left < 10) return void idle(name);
      const r = LABEL_REACH, list = this.game.gen.landmarksIn(x - r, z - r, x + r, z + r, performance.now() + left - 8);
      if (list.more) idle(name);
    };
    idle(name);
  }

  // The card naming where a job sends the player: the place, how far and which way, what to do there,
  // and, for the job being followed, a way to stop.
  showCard(s) {
    const card = this.card, el = (tag, text) => {
      const e = document.createElement(tag);
      e.textContent = text;
      return e;
    };
    card.hidden = !s;
    if (!s) return card.replaceChildren();
    const where = s.x === undefined ? '' : s.arrived || s.distance < 8 ? 'You are here' : `${s.distance.toLocaleString()} tiles to the ${s.way}`;
    card.replaceChildren(el('b', s.name), ...(where ? [el('span', where)] : []), el('p', s.note));
    if (s.followed) {
      const stop = el('button', 'Stop guiding');
      stop.addEventListener('click', (e) => {
        e.stopPropagation();
        this.game.guide.stop();
        stop.remove();
        this.dirty = true;
      });
      card.append(stop);
    }
  }

  hide() {
    this.pointers.clear();
    this.gesture = null;
    this.fling = null;
    this.flight = null;
    this.zoomGoal = null;
    this.canvas.classList.remove('dragging');
    this.root.classList.add('hidden');
  }

  /**
   * Advances map animations (flights, wheel zoom easing, fling inertia), redraws when dirty,
   * and updates the live player facing angle for the map compass.
   *
   * How: Stores `facing` when provided, marks dirty if facing changed while open, runs flight/zoom/fling
   * interpolation, and invokes `draw()` + `updateInfo()` + `pump()`.
   * Why: Keeps the BigMap compass needle synced to the player's live world orientation.
   * Benefits:
   * - Smooth animations and real-time compass feedback without per-frame DOM thrashing.
   *
   * @param {number} [facing] - Player facing angle in radians (`sin` = +x, `cos` = +z).
   */
  update(facing) {
    if (Number.isFinite(facing) && Math.abs(facing - this.facing) > 0.01) {
      this.facing = facing;
      if (this.open) this.dirty = true;
    }
    if (!this.open) return;
    const now = performance.now(), dt = Math.min(0.05, Math.max(0, now - this.last) / 1000);
    this.last = now;
    const f = this.flight;
    if (f) {
      const k = f.ms ? (now - f.t0) / f.ms : 1, v = glide(f.from, f.to, k);
      this.cx = v.cx;
      this.cz = v.cz;
      this.scale = v.scale;
      if (k >= 1) this.flight = null;
      this.dirty = true;
    }
    const goal = this.zoomGoal;
    if (goal) {
      const a = Math.log(this.scale), b = Math.log(goal.scale);
      const next = Math.abs(b - a) < 0.003 ? goal.scale : Math.exp(a + (b - a) * (1 - Math.exp(-ZOOM_EASE * dt)));
      if (next === goal.scale) this.zoomGoal = null;
      this.setScale(next, goal.sx, goal.sy);
    }
    if (this.fling) {
      const f = this.fling, k = Math.exp(-FLING_FRICTION * dt);
      this.cx -= (f.vx * dt) / this.scale;
      this.cz -= (f.vy * dt) / this.scale;
      f.vx *= k;
      f.vy *= k;
      if (Math.hypot(f.vx, f.vy) < 15) this.fling = null;
      this.dirty = true;
    }
    if (now - this.lastDraw > 250) this.dirty = true; // the player, vehicles and quests move on
    if (this.keepToWorld()) this.dirty = true;
    if (this.dirty) {
      this.dirty = false;
      this.lastDraw = now;
      this.draw();
      this.updateInfo();
    }
    this.pump();
  }

  // ---------- input ----------

  bind() {
    const c = this.canvas;
    this.root.addEventListener('wheel', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!e.deltaY) return;
      const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? this.height : 1; // lines: Firefox's 3 a notch ≈ 100 px
      const dy = Math.max(-240, Math.min(240, e.deltaY * unit));
      const [sx, sy] = this.point(e);
      this.zoomBy(Math.exp(-dy * (e.ctrlKey ? PINCH_ZOOM : WHEEL_ZOOM)), sx, sy);
    }, { passive: false });
    this.root.addEventListener('mousedown', (e) => e.stopPropagation());
    const button = (id, fn) => this.root.querySelector(id)?.addEventListener('click', (e) => {
      e.stopPropagation();
      fn();
    });
    button('#map-tiers', () => this.toggleTiers());
    button('#map-fog', () => this.toggleFog());
    button('#map-filter-quests', () => this.toggleFilter('quests', '#map-filter-quests'));
    button('#map-filter-sites', () => this.toggleFilter('sites', '#map-filter-sites'));
    button('#map-filter-dungeons', () => this.toggleFilter('dungeons', '#map-filter-dungeons'));
    button('#map-filter-towns', () => this.toggleFilter('towns', '#map-filter-towns'));
    button('#map-center', () => this.locatePlayer());
    button('#map-legend', () => this.toggleLegend());
    addEventListener('keydown', (e) => {
      if (!this.open || e.repeat) return;
      if (e.key === '+' || e.key === '=') this.zoomBy(2);
      else if (e.key === '-' || e.key === '_') this.zoomBy(0.5);
      else if (e.key === 't' || e.key === 'T') this.toggleTiers();
      else if (e.key === 'f' || e.key === 'F') this.toggleFog();
      else if (e.key === 'q' || e.key === 'Q') this.toggleFilter('quests', '#map-filter-quests');
      else if (e.key === 's' || e.key === 'S') this.toggleFilter('sites', '#map-filter-sites');
      else if (e.key === 'd' || e.key === 'D') this.toggleFilter('dungeons', '#map-filter-dungeons');
      else if (e.key === 'v' || e.key === 'V') this.toggleFilter('towns', '#map-filter-towns');
      else if (e.key === 'l' || e.key === 'L') this.toggleLegend();
      else if (e.key === 'c' || e.key === 'C') this.locatePlayer();
      else if (e.key === 'Backspace' && this.selectedRid !== null) {
        this.selectedRid = null;
        this.dirty = true;
        this.updateInfo();
      }
    });
    c.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const [x, y] = this.point(e);
      this.mark(x, y);
    });

    c.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.stopPropagation();
      try { c.setPointerCapture(e.pointerId); } catch {}
      const [x, y] = this.point(e);
      this.pointers.set(e.pointerId, { x, y });
      this.fling = null;
      this.flight = null; // a hand on the map takes over from a glide
      this.beginGesture(this.pointers.size > 1);
    });
    c.addEventListener('pointermove', (e) => {
      const [x, y] = this.point(e);
      this.hoverAt(x, y);
      const p = this.pointers.get(e.pointerId), g = this.gesture;
      if (!p || !g) return;
      p.x = x;
      p.y = y;
      if (g.kind === 'pinch') return this.pinch(g);
      if (!g.moved && Math.hypot(x - g.x0, y - g.y0) < DRAG_THRESHOLD) return;
      if (!g.moved) {
        g.moved = true;
        c.classList.add('dragging');
      }
      // fling speed, smoothed over the last few moves; a single jump of the pointer must not hurl the map
      const now = performance.now(), dt = Math.max(16, now - g.t) / 1000;
      g.vx = g.vx * 0.5 + ((x - g.lx) / dt) * 0.5;
      g.vy = g.vy * 0.5 + ((y - g.ly) / dt) * 0.5;
      const speed = Math.hypot(g.vx, g.vy);
      if (speed > MAX_FLING) {
        g.vx *= MAX_FLING / speed;
        g.vy *= MAX_FLING / speed;
      }
      this.cx -= (x - g.lx) / this.scale;
      this.cz -= (y - g.ly) / this.scale;
      g.lx = x;
      g.ly = y;
      g.t = now;
      this.dirty = true;
    });
    const release = (e) => {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      this.pointers.delete(e.pointerId);
      try { c.releasePointerCapture(e.pointerId); } catch {}
      const g = this.gesture;
      // one finger of a pinch lifted: carry on panning with the other, and never count it as a click
      if (this.pointers.size) return this.beginGesture(true);
      this.gesture = null;
      c.classList.remove('dragging');
      if (e.type !== 'pointerup' || !g || g.kind !== 'pan') return;
      if (!g.moved) {
        if (e.shiftKey) return this.mark(p.x, p.y);
        return this.selectCountryAt(p.x, p.y);
      }
      if (performance.now() - g.t < 90 && Math.hypot(g.vx, g.vy) > 150) this.fling = { vx: g.vx, vy: g.vy };
    };
    c.addEventListener('pointerup', release);
    c.addEventListener('pointercancel', release);
    c.addEventListener('pointerleave', () => {
      if (this.pointers.size) return;
      this.cursor = null;
      if (this.open) this.updateInfo();
    });
    addEventListener('resize', () => {
      if (this.open && this.resize()) this.dirty = true;
    });
  }

  // A pan with one pointer down, a pinch with two. `moved` keeps a gesture that grew out of another from
  // ending in a click.
  beginGesture(moved) {
    const pts = [...this.pointers.values()];
    if (pts.length >= 2) {
      const [a, b] = pts;
      const [wx, wz] = this.toWorld((a.x + b.x) / 2, (a.y + b.y) / 2);
      this.zoomGoal = null;
      this.gesture = { kind: 'pinch', d0: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), s0: this.scale, wx, wz };
      return;
    }
    const [p] = pts;
    this.gesture = { kind: 'pan', x0: p.x, y0: p.y, lx: p.x, ly: p.y, t: performance.now(), vx: 0, vy: 0, moved };
  }

  pinch(g) {
    const [a, b] = this.pointers.values();
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    this.scale = Math.max(this.worldScale(), clampScale((g.s0 * Math.hypot(a.x - b.x, a.y - b.y)) / g.d0));
    this.cx = g.wx - (mx - this.width / 2) / this.scale;
    this.cz = g.wz - (my - this.height / 2) / this.scale;
    this.dirty = true;
  }

  // The farthest out the map zooms: the whole world, just fitting the screen.
  worldScale() {
    return Math.min((this.width || 1280) / (WORLD_HALF_X * 2), (this.height || 720) / (WORLD_HALF_Z * 2));
  }

  // Keeps the view on the world: never zoomed out past it, never panned off its rim. True if it moved.
  keepToWorld() {
    const was = [this.scale, this.cx, this.cz];
    if (this.scale < this.worldScale()) this.scale = this.worldScale();
    const halfW = this.width / 2 / this.scale, halfH = this.height / 2 / this.scale;
    const keep = (c, half, view) => (view >= half ? 0 : Math.max(-half + view, Math.min(half - view, c)));
    this.cx = keep(this.cx, WORLD_HALF_X, halfW);
    this.cz = keep(this.cz, WORLD_HALF_Z, halfH);
    return was[0] !== this.scale || was[1] !== this.cx || was[2] !== this.cz;
  }

  zoomBy(factor, sx = this.width / 2, sy = this.height / 2) {
    const scale = Math.max(this.worldScale(), clampScale((this.zoomGoal?.scale ?? this.scale) * factor));
    this.zoomGoal = { scale, sx, sy };
    this.fling = null;
    this.flight = null;
  }

  setScale(scale, sx, sy) {
    const at = zoomAbout(this.view(), scale, sx, sy);
    this.cx = at.cx;
    this.cz = at.cz;
    this.scale = scale;
    this.dirty = true;
  }

  // A click places a marker there, or removes the one already there.
  mark(x, y) {
    const [wx, wz] = this.toWorld(x, y);
    this.game.toggleMarker(wx, wz, Math.max(0.75, 12 / this.scale));
    this.dirty = true;
  }

  hoverAt(x, y) {
    this.cursor = [x, y];
    this.updateInfo();
  }

  point(e) {
    const box = this.canvas.getBoundingClientRect();
    if (!box.width || (!e.clientX && !e.clientY)) return [this.width / 2, this.height / 2];
    return [e.clientX - box.left, e.clientY - box.top];
  }

  view() { return { cx: this.cx, cz: this.cz, scale: this.scale, width: this.width, height: this.height }; }

  // The view a glide or the wheel is easing towards, or the view as it is.
  heading() {
    const f = this.flight, goal = this.zoomGoal, size = { width: this.width, height: this.height };
    if (f) return { ...f.to, ...size };
    if (goal) return { ...zoomAbout(this.view(), goal.scale, goal.sx, goal.sy), scale: goal.scale, ...size };
    return this.view();
  }

  toWorld(x, y) { return [this.cx + (x - this.width / 2) / this.scale, this.cz + (y - this.height / 2) / this.scale]; }

  toScreen(wx, wz) { return [this.width / 2 + (wx - this.cx) * this.scale, this.height / 2 + (wz - this.cz) * this.scale]; }

  // Matches the canvas to its size on screen, at up to twice the pixel density for sharp labels.
  resize() {
    const w = Math.max(1, Math.round(this.canvas.clientWidth || innerWidth || 800));
    const h = Math.max(1, Math.round(this.canvas.clientHeight || innerHeight || 600));
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (w === this.width && h === this.height && dpr === this.dpr) return false;
    this.width = w;
    this.height = h;
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.dirty = true;
    return true;
  }

  /**
   * Builds the DOM element for the world-map level-tier legend.
   *
   * How: Creates a `.tier-legend` container populated from `tierLegendEntries()`, indexing each row
   * by `data-region` so active/hovered regions can be highlighted without rebuilding DOM nodes.
   * Why: Gives players an immediate color key for all 12 region level bands (`Lv 1–50` to `Lv 860–940`).
   * Benefits:
   * - Stays hidden until the tier overlay is toggled on and stops pointer propagation so scrolling
   *   or clicking inside the legend never pans or places markers on the map underneath.
   *
   * @returns {HTMLDivElement} Legend container element.
   */
  buildLegend() { return this.buildMapLegend(); }

  // The Legend panel (L): what the map shows, each a row to switch on and off. The choices are kept
  // in this browser for the next time the map opens.
  buildMapLegend() {
    const box = document.createElement('div');
    box.className = 'tier-legend map-legend';
    box.hidden = true;
    box.addEventListener('pointerdown', (e) => e.stopPropagation());
    box.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
    const title = document.createElement('h4');
    title.textContent = 'Legend';
    box.append(title);
    this.legendToggles = [
      ['Region colours', '#e8c46e', () => this.showTiers, () => this.toggleTiers()],
      ['Undiscovered (fog)', '#64748b', () => this.showFog, () => this.toggleFog()],
      ['Quests', '#ffd24a', () => this.filters.quests, () => this.toggleFilter('quests', '#map-filter-quests')],
      ['Sites & the Twelve', '#bfe6f5', () => this.filters.sites, () => this.toggleFilter('sites', '#map-filter-sites')],
      ['Dungeons', '#c58bff', () => this.filters.dungeons, () => this.toggleFilter('dungeons', '#map-filter-dungeons')],
      ['Towns & landmarks', '#8be06a', () => this.filters.towns, () => this.toggleFilter('towns', '#map-filter-towns')],
    ].map(([label, color, on, flip]) => {
      const row = document.createElement('div');
      row.className = 'tier-row legend-toggle';
      row.setAttribute('role', 'switch');
      row.tabIndex = 0;
      const swatch = document.createElement('span');
      swatch.className = 'tier-swatch';
      swatch.style.background = color;
      const name = document.createElement('span');
      name.className = 'tier-name';
      name.textContent = label;
      const state = document.createElement('span');
      state.className = 'tier-band';
      row.append(swatch, name, state);
      const press = (ev) => {
        ev.stopPropagation();
        flip();
        this.saveLegend();
      };
      row.addEventListener('click', press);
      row.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); press(ev); } });
      box.append(row);
      return { row, state, on };
    });
    this.paintLegend(box);
    return box;
  }

  paintLegend() {
    for (const t of this.legendToggles ?? []) {
      const on = !!t.on();
      t.state.textContent = on ? 'On' : 'Off';
      t.row.classList.toggle('current', on);
      t.row.setAttribute('aria-checked', String(on));
    }
  }

  toggleLegend(force = this.legend?.hidden) {
    if (!this.legend) return;
    this.legend.hidden = !force;
    this.root.querySelector('#map-legend')?.classList.toggle('active', !!force);
  }

  loadLegend() {
    try {
      const saved = JSON.parse(localStorage.getItem('emberglade.mapLegend') ?? 'null');
      if (!saved) return;
      if (typeof saved.tiers === 'boolean') this.showTiers = saved.tiers;
      if (typeof saved.fog === 'boolean') this.showFog = saved.fog;
      for (const k of Object.keys(this.filters)) if (typeof saved.filters?.[k] === 'boolean') this.filters[k] = saved.filters[k];
    } catch {}
  }

  saveLegend() {
    try {
      localStorage.setItem('emberglade.mapLegend', JSON.stringify({ tiers: this.showTiers, fog: this.showFog, filters: this.filters }));
    } catch {}
  }

  /**
   * Toggles the world-map level-tier overlay and legend visibility.
   *
   * How: Flips `this.showTiers` (or sets it to `force` when provided), syncs `#map-tiers` active/ARIA
   * state and `this.legend.hidden`, then marks the canvas dirty for immediate redraw.
   * Why: Lets players switch cleanly between the unobstructed terrain map and the color-coded
   * level-tier division overlay via button click or the `T` shortcut.
   * Benefits:
   * - Instantaneous toggle with zero chunk regeneration since `tierCanvas` is cached per chunk.
   *
   * @param {boolean} [force] - Optional explicit visibility state.
   */
  toggleTiers(force = !this.showTiers) {
    this.showTiers = Boolean(force);
    if (!this.showTiers) this.selectedRegion = null;
    if (this.tiersBtn) {
      this.tiersBtn.classList.toggle('active', this.showTiers);
      this.tiersBtn.setAttribute('aria-pressed', String(this.showTiers));
    }
    this.paintLegend();
    this.dirty = true;
    this.updateInfo();
  }

  /**
   * Toggles the unexplored fog-of-war overlay on the world map.
   *
   * How: Sets `this.showFog`, updates `#map-fog` active/ARIA state, and flags the canvas dirty.
   * Why: Lets players view explored territory progress with atmospheric fog, or toggle it off to
   * inspect the full generated world.
   * Benefits:
   * - Zero worldgen cost to toggle; fog is rendered directly over the map viewport.
   *
   * @param {boolean} [force] - Optional explicit fog visibility state.
   */
  toggleFog(force = !this.showFog) {
    this.showFog = Boolean(force);
    if (this.fogBtn) {
      this.fogBtn.classList.toggle('active', this.showFog);
      this.fogBtn.setAttribute('aria-pressed', String(this.showFog));
    }
    this.paintLegend();
    this.dirty = true;
    this.updateInfo();
  }

  /**
   * Toggles a map marker filter category (`quests`, `sites`, or `towns`) and syncs its button state.
   *
   * How: Flips `this.filters[key]`, updates `.active` and `aria-pressed` on `selector`, and marks dirty.
   * Why: Gives players clean control over map clutter (e.g. showing only quests or only sites).
   * Benefits:
   * - Keeps the map readable even when exploring dense regions.
   *
   * @param {'quests' | 'sites' | 'towns'} key - Filter category key.
   * @param {string} selector - CSS selector of the corresponding filter button.
   */
  toggleFilter(key, selector) {
    this.filters[key] = !this.filters[key];
    const btn = this.root.querySelector(selector);
    if (btn) {
      btn.classList.toggle('active', this.filters[key]);
      btn.setAttribute('aria-pressed', String(this.filters[key]));
    }
    this.paintLegend();
    this.dirty = true;
  }

  /**
   * Smoothly flies and zooms the map camera directly to the player's current position.
   *
   * How: Clears any locked `selectedRegion`, cancels active fling inertia, and starts a `glide()`
   * flight targeting `(player.x, player.z)` at `Math.max(this.scale, 1)` (respecting reduced motion).
   * Why: Previously the Center button only snapped `(cx, cz)` at the current zoom, leaving players
   * lost when zoomed out across 60,000 tiles.
   * Benefits:
   * - One click immediately zooms right to the player's live location on the world map.
   */
  locatePlayer() {
    const p = this.playerMapSpot();
    this.selectedRegion = null;
    this.fling = null;
    this.zoomGoal = null;
    const targetScale = clampScale(Math.max(this.scale, 1));
    const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still || (Math.hypot(this.cx - p.x, this.cz - p.z) < 2 && Math.abs(this.scale - targetScale) < 0.05)) {
      this.cx = p.x;
      this.cz = p.z;
      this.scale = targetScale;
      this.flight = null;
    } else {
      this.flight = {
        from: { cx: this.cx, cz: this.cz, scale: this.scale },
        to: { cx: p.x, cz: p.z, scale: targetScale },
        t0: performance.now(),
        ms: 650,
      };
    }
    this.dirty = true;
    this.updateInfo();
  }

  /**
   * Estimates the local bounding box `[minX, minZ, maxX, maxZ]` of `regionId` around `(wx, wz)`.
   *
   * How: Scans radially around `(wx, wz)` using `gen.overview()` at an adaptive step size,
   * tracking the contiguous/local cluster belonging to `regionId` to frame it cleanly on screen.
   * Why: Enables clicking any country on the map or in the legend to zoom smoothly to fit that country.
   * Benefits:
   * - Runs in <1ms using lightweight `overview()` samples without triggering landmark generation.
   *
   * @param {string} regionId - Target canonical region id.
   * @param {number} wx - Seed world X coordinate inside the region.
   * @param {number} wz - Seed world Z coordinate inside the region.
   * @returns {{ cx: number, cz: number, dx: number, dz: number }} Region center and half-extents.
   */
  regionBoundsAround(regionId, wx, wz) {
    const g = this.game;
    const maxSpan = regionId === 'ocean' ? 2400 : 1200;
    const step = Math.max(48, Math.round(maxSpan / 10));
    let minX = wx, maxX = wx, minZ = wz, maxZ = wz, count = 0;
    for (let dz = -maxSpan; dz <= maxSpan; dz += step) {
      for (let dx = -maxSpan; dx <= maxSpan; dx += step) {
        const x = Math.floor(wx + dx), z = Math.floor(wz + dz);
        if (tileRegionId(g.gen.overview(x, z)) !== regionId) continue;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
        count++;
      }
    }
    if (count < 2) return { cx: wx, cz: wz, dx: 260, dz: 260 };
    return {
      cx: (minX + maxX) / 2,
      cz: (minZ + maxZ) / 2,
      dx: Math.max(220, (maxX - minX) / 2),
      dz: Math.max(220, (maxZ - minZ) / 2),
    };
  }

  /**
   * Selects a country/region and smoothly zooms the map to frame it with a highlighted border.
   *
   * How: Computes `regionBoundsAround(regionId, wx, wz)`, derives `fitScale` bounded to `[0.08, 0.85]`,
   * sets `this.selectedRegion = regionId`, and triggers a smooth flight animation.
   * Why: Delivers the Assassin's Creed map interaction where clicking a country highlights its
   * borders and zooms smoothly to inspect its quests and terrain.
   * Benefits:
   * - Consistent smooth camera framing whether triggered from the canvas or the Level Tiers legend.
   *
   * @param {string} regionId - Target region identifier.
   * @param {number} wx - World X inside the region.
   * @param {number} wz - World Z inside the region.
   */
  flyToRegion(regionId, wx, wz) {
    const { cx, cz, dx, dz } = this.regionBoundsAround(regionId, wx, wz);
    const targetScale = fitScale(dx, dz, this.width || 1280, this.height || 720, 0.08, 0.85, 72);
    this.selectedRegion = regionId;
    this.fling = null;
    this.zoomGoal = null;
    const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still) {
      this.cx = cx;
      this.cz = cz;
      this.scale = targetScale;
      this.flight = null;
    } else {
      this.flight = {
        from: { cx: this.cx, cz: this.cz, scale: this.scale },
        to: { cx, cz, scale: targetScale },
        t0: performance.now(),
        ms: 700,
      };
    }
    this.dirty = true;
    this.updateInfo();
  }

  /**
   * Handles left-clicking a country directly on the world map canvas.
   *
   * How: Converts screen `(sx, sy)` to world `(wx, wz)`, resolves `id = tileRegionId(overview(wx, wz))`,
   * clears selection if clicking the already-selected region, otherwise calls `flyToRegion(id, wx, wz)`.
   * Why: Makes every region on the map directly interactive on click.
   * Benefits:
   * - Allows instant focus on any country and easy toggle-off by clicking it again.
   *
   * @param {number} sx - Screen X in CSS pixels.
   * @param {number} sy - Screen Y in CSS pixels.
   */
  selectCountryAt(sx, sy) {
    const [wx, wz] = this.toWorld(sx, sy);
    const rid = this.inWorld(wx, wz) ? this.game.gen.regionAt(wx, wz).rid : null;
    if (rid === null || this.selectedRid === rid) {
      this.selectedRid = null;
      this.dirty = true;
      this.updateInfo();
      return;
    }
    this.selectedRid = rid;
    const box = this.overlay().geo.box[rid];
    if (box) {
      const cx = (box.x0 + box.x1) / 2, cz = (box.z0 + box.z1) / 2;
      const scale = Math.max(this.worldScale(), fitScale((box.x1 - box.x0) / 2, (box.z1 - box.z0) / 2, this.width || 1280, this.height || 720, 0.05, 0.85, 72));
      const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.fling = null;
      this.zoomGoal = null;
      if (still) Object.assign(this, { cx, cz, scale, flight: null });
      else this.flight = { from: { cx: this.cx, cz: this.cz, scale: this.scale }, to: { cx, cz, scale }, t0: performance.now(), ms: 700 };
    }
    this.dirty = true;
    this.updateInfo();
  }

  inWorld(wx, wz) { return Math.abs(wx) < WORLD_HALF_X && Math.abs(wz) < WORLD_HALF_Z; }

  // The highways (see world/roads.js) as pale lines: a hair's breadth with the whole world in view, as
  // wide as the road itself up close. Drawn over the fog too, as a chart shows the roads it knows of.
  drawRoads(c, v) {
    const gen = this.game.gen;
    if (gen.noRoads) return;
    if (this._roadsFor !== gen) {
      gen.roads.network; // planned once per world
      const path = new Path2D();
      for (const { way } of gen.roads.ways) {
        path.moveTo(way[0][0], way[0][1]);
        for (let k = 1; k < way.length; k++) path.lineTo(way[k][0], way[k][1]);
      }
      this._roadsFor = gen;
      this._roadPath = path;
    }
    const k = v.dpr * v.scale;
    c.save();
    c.setTransform(k, 0, 0, k, v.dpr * (v.width / 2 - v.cx * v.scale), v.dpr * (v.height / 2 - v.cz * v.scale));
    c.lineJoin = c.lineCap = 'round';
    const px = Math.max(1, Math.min(4, 3 * v.scale)); // screen pixels: 1 far out, the road's three tiles up close
    c.strokeStyle = 'rgba(40, 30, 18, 0.55)';
    c.lineWidth = (px + 1.5) / v.scale;
    c.stroke(this._roadPath);
    c.strokeStyle = 'rgba(236, 220, 178, 0.9)';
    c.lineWidth = px / v.scale;
    c.stroke(this._roadPath);
    c.restore();
  }

  // The regions as the map draws them (see map-regions.js), worked out once for the world.
  overlay() {
    const map = this.game.gen.regionMap;
    if (this._overlay?.map !== map) this._overlay = new RegionOverlay(map, tierHexColor);
    return this._overlay;
  }

  // The countries far above the player: more than ten levels past their reach.
  dangerRids() {
    const lv = this.game.progress?.level ?? 1;
    if (this._dangerLv !== lv) {
      this._dangerLv = lv;
      const far = this.game.gen.regionMap.regions.filter((r) => !r.sea && r.min > lv + 10);
      this._danger = new Set(far.map((r) => r.rid));
      // the red outline goes only round the next of them, the ones a traveller could stray into: the
      // far end of the world needs no warning line (its badge is red all the same)
      this._warn = new Set(far.filter((r) => r.min <= lv + 150).map((r) => r.rid));
    }
    return this._danger;
  }

  warnRids() {
    this.dangerRids();
    return this._warn;
  }

  // The places of a region that count as its sites (towns and castles, fortresses, dungeons, a seal of
  // the Twelve), each { x, z }; found once per region.
  sitesOf(rid) {
    this._sites ??= new Map();
    if (!this._sites.has(rid)) {
      const g = this.game.gen, all = [
        ...g.settlementsNear(0, 0, WORLD_HALF_X + WORLD_HALF_Z),
        ...(g.fortresses?.values() ?? []),
        ...(g.fixedDungeons?.values() ?? []),
        ...(g.twelve?.values() ?? []),
      ];
      const by = new Map();
      for (const s of all) {
        const r = g.regionAt(s.x, s.z).rid;
        if (!by.has(r)) by.set(r, []);
        by.get(r).push(s);
      }
      for (const r of g.regionMap.regions) this._sites.set(r.rid, by.get(r.rid) ?? []);
    }
    return this._sites.get(rid);
  }

  /**
   * Locates and focuses the nearest or primary territory for `regionId` from the Level Tiers legend.
   *
   * How: Toggles off if `regionId` is already selected; otherwise checks cached `regionAnchors`,
   * harsh region centers (`frostCentre`/`heatCentre`), or a golden-angle spiral from the current view.
   * Why: Lets players click any tier in the legend to jump directly to that biome's country on the map.
   * Benefits:
   * - Works reliably across all 12 biomes including polar Frozen Wastes and Volcanic Lands.
   *
   * @param {string} regionId - Target region id from `REGION_ORDER`.
   */
  focusRegion(regionId) {
    if (this.selectedRegion === regionId) {
      this.selectedRegion = null;
      this.dirty = true;
      this.updateInfo();
      return;
    }
    const g = this.game;
    let seedSpot = null;
    if (regionId === 'snow' || regionId === 'winter') seedSpot = g.gen.frostCentre;
    else if (regionId === 'ash' || regionId === 'volcano') seedSpot = g.gen.heatCentre;

    if (seedSpot && tileRegionId(g.gen.overview(Math.floor(seedSpot.x), Math.floor(seedSpot.z))) === regionId) {
      return this.flyToRegion(regionId, seedSpot.x, seedSpot.z);
    }
    for (const anchor of this.regionAnchors.values()) {
      if (anchor?.id === regionId) return this.flyToRegion(regionId, anchor.wx, anchor.wz);
    }
    const originX = seedSpot?.x ?? this.cx, originZ = seedSpot?.z ?? this.cz;
    for (let i = 0; i < 2200; i++) {
      const a = i * 2.39996323, r = 160 * Math.sqrt(i);
      const x = Math.floor(originX + Math.cos(a) * r), z = Math.floor(originZ + Math.sin(a) * r);
      if (tileRegionId(g.gen.overview(x, z)) === regionId) {
        return this.flyToRegion(regionId, x, z);
      }
    }
    this.selectedRegion = regionId;
    this.dirty = true;
    this.updateInfo();
  }

  /**
   * Builds the Assassin's Creed-style hovered region detail card shown on the right of the map.
   *
   * How: Creates a `.region-card` container with lore name, biome subtitle, tier/level-band,
   * guardian, main-quest tie, and interaction hint nodes.
   * Why: Mirrors the region summary panel in open-world maps so players hovering or clicking any
   * territory immediately see its lore name, danger tier, and connection to Emberglade's main story.
   * Benefits:
   * - Connects every region directly to the Twelve Seals & Unmade Titan progression.
   *
   * @returns {HTMLDivElement} Region card element.
   */
  buildRegionCard() {
    const card = document.createElement('div');
    card.className = 'region-card';
    card.hidden = true;
    this.rcName = document.createElement('div');
    this.rcName.className = 'rc-name';
    this.rcSub = document.createElement('div');
    this.rcSub.className = 'rc-sub';
    this.rcTier = document.createElement('div');
    this.rcTier.className = 'rc-tier';
    this.rcGuard = document.createElement('div');
    this.rcGuard.className = 'rc-guard';
    this.rcQuest = document.createElement('div');
    this.rcQuest.className = 'rc-quest';
    this.rcHint = document.createElement('div');
    this.rcHint.className = 'rc-hint';
    card.append(this.rcName, this.rcSub, this.rcTier, this.rcGuard, this.rcQuest, this.rcHint);
    return card;
  }

  /**
   * Updates the right-side region card for the hovered, selected, or player-occupied region.
   *
   * How: Reads `regionLoreOf(regionId)`, `BIOMES[regionId]`, `regionOf(regionId)`, `regionBandText(regionId)`,
   * and `LORE[reg.guardian]`. Respects fog-of-war (`explored`) by masking unknown details until discovered.
   * Why: Mirrors Assassin's Creed's territory panel while tying each region to the main quest.
   * Benefits:
   * - Immediately tells players danger level, guardian, main-quest tie, and lock status.
   *
   * @param {string | null} regionId - Active region id, or null to hide.
   * @param {boolean} [explored=true] - Whether the sampled point/region is explored.
   */
  updateRegionCard(rid) {
    if (!this.regionCard) return;
    const g = this.game, r = rid === null || rid === undefined ? null : g.gen.regionMap.regions[rid];
    if (!r) {
      this.regionCard.hidden = true;
      return;
    }
    const color = tierHexColor(r.tier), danger = this.dangerRids().has(rid);
    const found = (s) => !this.showFog || g.isExploredAt(s.x, s.z);
    const sites = this.sitesOf(rid), seen = sites.filter(found).length;
    const seal = [...(g.gen.twelve?.values() ?? [])].find((s) => g.gen.regionAt(s.x, s.z).rid === rid);
    this.regionCard.hidden = false;
    this.regionCard.style.borderLeftColor = danger ? '#e64034' : color;
    this.rcName.textContent = r.name;
    this.rcSub.textContent = r.sea ? 'Open sea' : `${BIOMES[r.tier]?.name ?? r.tier} · ${REGIONS[r.tier]?.tier ?? ''}`;
    this.rcTier.textContent = `Lv ${r.min}–${r.cap}${danger ? ' · far above your level' : ''}`;
    this.rcTier.style.color = danger ? '#ff7a5c' : color;
    this.rcGuard.textContent = sites.length ? `Sites found: ${seen} / ${sites.length}` : 'No sites known';
    this.rcQuest.textContent = seal ? `Guardian: ${found(seal) ? (LORE[seal.id]?.name ?? seal.id) : '???'}` : '';
    this.rcHint.textContent = this.selectedRid === rid ? 'Selected · click it again or Backspace to clear' : 'Click to zoom to this region';
  }

  /**
   * Highlights the hovered and selected region rows inside the tier legend.
   *
   * How: Toggles `.current` for `hoveredId` and `.selected` for `this.selectedRegion`.
   * Why: Gives instant visual feedback showing both cursor position and locked country focus.
   * Benefits:
   * - Keeps the legend synchronized with map hover and click states.
   *
   * @param {string | null} hoveredId - Region id currently under cursor or player.
   */
  highlightLegend(hoveredId) {
    if (!this.legendRows || this.legendToggles) return;
    for (const [id, row] of this.legendRows) {
      row.classList.toggle('current', id === hoveredId);
      row.classList.toggle('selected', id === this.selectedRegion);
    }
  }

  /**
   * Updates the bottom info bar with cursor place, region level band, viewport span, and controls.
   *
   * How: Samples `g.gen.overview(x, z)` under the cursor (if present) to resolve both place name and
   * canonical region (`tileRegionId(t)`), masking unexplored spots as `Hidden Region` when fog is on.
   * Why: Surfaces exact level-tier context directly on hover even when zoomed in or with the overlay off.
   * Benefits:
   * - Keeps the player informed of safe vs. dangerous zones while panning across the world.
   */
  updateInfo() {
    const g = this.game;
    const route = this.survey && !this.survey.note ? `${this.survey.name} · ${this.survey.distance} tiles away · ` : '';
    let here = '', rid = null;
    if (this.cursor) {
      const [wx, wz] = this.toWorld(...this.cursor), x = Math.floor(wx), z = Math.floor(wz);
      if (this.inWorld(wx, wz)) {
        rid = g.gen.regionAt(x, z).rid;
        // (the overview: a mouse swept over far land must not plan a landmark square at every move)
        if (!this.showFog || g.isExploredAt(x, z)) {
          const t = g.gen.overview(x, z), st = g.gen.settlementAt?.(x, z);
          here = `${st?.name ?? (t.salt ? 'Sea' : t.water ? 'Water' : placeName(t))} · `;
        }
      }
    }
    if (rid !== this.hoverRid) {
      this.hoverRid = rid;
      this.dirty = true;
    }
    this.updateRegionCard(this.selectedRid ?? rid);
    const help = this.coarse
      ? 'Drag to pan · Pinch to zoom · Tap a region'
      : 'Drag Pan · Scroll Zoom · Click Region · Right-click Mark · L Legend · C Center · Esc Close';
    const text = `${route}${here}${help}`;
    if (text !== this.infoText) this.info.textContent = this.infoText = text;
  }

  // ---------- chunks ----------

  startWorkers() {
    if (this.workers) return;
    this.workers = [];
    if (typeof Worker === 'undefined') return;
    const count = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 2));
    try {
      for (let i = 0; i < count; i++) {
        const w = new Worker(new URL('./map-worker.js', import.meta.url), { type: 'module' });
        w.job = null;
        w.onmessage = (e) => this.received(w, e.data);
        w.onerror = (e) => {
          e.preventDefault?.();
          this.stopWorkers();
        };
        const fixedDungeons = this.game.gen.fixedDungeons
          ? [...this.game.gen.fixedDungeons.values()].map((d) => ({ key: d.key, x: d.x, z: d.z, h: d.h }))
          : null;
        const fortresses = this.game.gen.fortresses
          ? [...this.game.gen.fortresses.values()].map((f) => ({ key: f.key, x: f.x, z: f.z, h: f.h }))
          : null;
        const exileCity = this.game.gen.exileCity ? { x: this.game.gen.exileCity.x, z: this.game.gen.exileCity.z } : null;
        const beginningCity = this.game.gen.beginningCity ? { x: this.game.gen.beginningCity.x, z: this.game.gen.beginningCity.z } : null;
        w.postMessage({ type: 'init', seed: this.game.gen.seed, kind: this.game.gen.kind, fixedDungeons, fortresses, exileCity, beginningCity });
        this.workers.push(w);
      }
    } catch {
      this.stopWorkers();
    }
  }

  // Without workers the map still works, a chunk per frame on the page.
  stopWorkers() {
    for (const w of this.workers ?? []) w.terminate();
    this.workers = [];
    for (const [key, rec] of this.chunks) if (rec.state === 'pending') this.chunks.delete(key);
    this.dirty = true;
  }

  // Gives the workers the ground the player has dug or built up since they last saw it, and forgets
  // the close-up chunks over the tiles that changed.
  syncGround() {
    const gen = this.game.gen, version = gen.groundVersion ?? 0;
    if (version === this.groundVersion) return;
    this.groundVersion = version;
    const before = this.sentGround;
    this.sentGround = new Map(gen.ground);
    if (this.workers.length && (before || gen.ground.size)) {
      const ground = [...gen.ground];
      try {
        for (const w of this.workers) w.postMessage({ type: 'ground', ground });
      } catch {}
    }
    if (!before) return;
    const changed = [];
    for (const [k, v] of gen.ground) if (before.get(k) !== v) changed.push(k);
    for (const k of before.keys()) if (!gen.ground.has(k)) changed.push(k);
    for (const k of changed) {
      const [x, z] = k.split(',').map(Number);
      for (let level = 1; level <= MAX_LEVEL; level++) {
        const span = chunkTiles(level);
        this.forget(chunkKey(level, Math.floor(x / span), Math.floor(z / span)));
      }
    }
  }

  forget(key) {
    const rec = this.chunks.get(key);
    if (!rec) return;
    this.chunks.delete(key);
    if (rec.state === 'ready') this.pixels -= weight(rec);
  }

  // Hands the most wanted chunks to idle workers (or works one out here when there are none).
  pump() {
    const idle = this.workers?.length ? this.workers.filter((w) => !w.job) : null;
    if (idle && !idle.length) return;
    while (this.wanted.length) {
      const { level, cx, cz } = this.wanted.shift();
      const key = chunkKey(level, cx, cz);
      if (this.chunks.has(key)) continue;
      const rec = { key, level, cx, cz, req: ++this.requests, state: 'pending', used: this.frame };
      this.chunks.set(key, rec);
      if (!idle) return this.received(null, { key, req: rec.req, ...sampleChunk(this.game.gen, level, cx, cz) });
      const w = idle.pop();
      w.job = key;
      w.postMessage({ type: 'chunk', key, req: rec.req, level, cx, cz });
      if (!idle.length) return;
    }
  }

  received(worker, data) {
    if (worker) worker.job = null;
    const rec = this.chunks.get(data.key);
    if (rec && rec.req === data.req && this.ctx) {
      const small = document.createElement('canvas');
      small.width = small.height = data.n;
      small.getContext('2d').putImageData(new ImageData(data.pixels, data.n, data.n), 0, 0);
      let tierCanvas = null;
      if (data.tierPixels) {
        tierCanvas = document.createElement('canvas');
        tierCanvas.width = tierCanvas.height = data.n;
        tierCanvas.getContext('2d').putImageData(new ImageData(data.tierPixels, data.n, data.n), 0, 0);
      }
      Object.assign(rec, {
        state: 'ready', n: data.n, small, tierCanvas, regGrid: data.regGrid ?? null,
        hlCanvas: null, hlKey: null, objs: data.objs, names: data.names, canvas: null,
      });
      rec.stale = rec.level >= DETAIL_LEVEL; // its objects are still to be drawn
      this.pixels += weight(rec);
      this.dirty = true;
      this.evict();
    }
    if (worker) this.pump();
  }

  // Lets go of the chunks seen longest ago once the cache holds too many pixels.
  evict() {
    if (this.pixels <= PIXEL_BUDGET) return;
    const ready = [...this.chunks.values()].filter((r) => r.state === 'ready' && r.used < this.frame).sort((a, b) => a.used - b.used);
    for (const rec of ready) {
      if (this.pixels <= PIXEL_BUDGET * 0.8) break;
      this.forget(rec.key);
    }
  }

  // Draws the trees, rocks, floors, roofs and torches of a close-up chunk over its terrain.
  compose(rec) {
    if (!rec.canvas) {
      rec.canvas = document.createElement('canvas');
      rec.canvas.width = rec.canvas.height = CHUNK_PX;
    }
    const c = rec.canvas.getContext('2d'), n = rec.n, P = CHUNK_PX / n;
    const world = this.game.world, over = world?.over;
    const x0 = rec.cx * n, z0 = rec.cz * n;
    c.imageSmoothingEnabled = false;
    c.drawImage(rec.small, 0, 0, CHUNK_PX, CHUNK_PX);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const tx = x0 + i, tz = z0 + j, x = i * P, y = j * P;
        const floor = world?.getFloor?.(tx, tz);
        if (floor) {
          c.fillStyle = hex(floorTint(floor));
          c.fillRect(x, y, P, P);
        }
        let obj, id;
        if (over) {
          obj = over.get(tx + ',' + tz);
          const k = rec.objs[j * n + i];
          id = obj ? (obj.t === 'empty' ? null : obj.t) : k ? rec.names[k - 1] : null;
        } else {
          obj = world?.get?.(tx, tz);
          id = obj?.t;
        }
        if (id) drawObject(c, id, x, y, P, obj);
        const roof = world?.getRoof?.(tx, tz);
        if (roof) {
          c.globalAlpha = P >= 32 ? 0.55 : 1; // right up close, see into the rooms below
          c.fillStyle = hex(roofTint(roof));
          c.fillRect(x, y, P, P);
          c.globalAlpha = 1;
          if (P >= 8) {
            c.strokeStyle = 'rgba(28, 37, 66, 0.4)';
            c.lineWidth = 1;
            c.strokeRect(x + 0.5, y + 0.5, P - 1, P - 1);
          }
        }
        if (P >= 16) {
          c.strokeStyle = 'rgba(0, 0, 0, 0.08)';
          c.lineWidth = 1;
          c.strokeRect(x + 0.5, y + 0.5, P - 1, P - 1);
        }
      }
    }
    if (P >= 8 && world?.torches?.size) {
      for (const key of world.torches.keys()) {
        const [tx, tz] = key.split(',').map(Number);
        if (tx < x0 || tx >= x0 + n || tz < z0 || tz >= z0 + n) continue;
        const x = (tx - x0 + 0.5) * P, y = (tz - z0 + 0.5) * P;
        c.fillStyle = 'rgba(255, 207, 77, 0.3)';
        c.beginPath();
        c.arc(x, y, P * 0.4, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#ffcf4d';
        c.beginPath();
        c.arc(x, y, Math.max(1.5, P * 0.14), 0, Math.PI * 2);
        c.fill();
      }
    }
    rec.stale = false;
  }

  // Where a chunk lands on the canvas, in device pixels, with edges rounded so neighbours meet exactly.
  rect(level, cx, cz) {
    const span = chunkTiles(level), s = this.scale, d = this.dpr;
    const sx = (wx) => Math.round((this.width / 2 + (wx - this.cx) * s) * d);
    const sy = (wz) => Math.round((this.height / 2 + (wz - this.cz) * s) * d);
    const x = sx(cx * span), y = sy(cz * span);
    return { x, y, w: sx((cx + 1) * span) - x, h: sy((cz + 1) * span) - y };
  }

  /**
   * Returns a cached per-chunk canvas highlighting only the active (hovered or selected) country's
   * territory and 2-pixel glowing border.
   *
   * How: Checks if `rec.hlKey` already matches `${activeIdx}:${dimOthers ? 1 : 0}`; otherwise computes
   * RGBA pixels via `buildRegionHighlightPixels(rec.regGrid, rec.n, activeIdx, dimOthers)` once.
   * Why: Highlighting a single country's borders dynamically across all visible chunks without
   * re-running worldgen or redrawing every pixel on every pan frame.
   * Benefits:
   * - Instantaneous AC-style glowing country border when hovering or clicking any region.
   *
   * @param {object} rec - Ready chunk record containing `regGrid`.
   * @param {number} activeIdx - Active `REGION_ORDER` index.
   * @param {boolean} dimOthers - Whether unselected regions should softly dim.
   * @returns {HTMLCanvasElement | null} Cached highlight canvas or null if unavailable.
   */
  highlightCanvasFor(rec, activeIdx, dimOthers) {
    if (!rec.regGrid || activeIdx < 0) return null;
    const key = `${activeIdx}:${dimOthers ? 1 : 0}`;
    if (rec.hlCanvas && rec.hlKey === key) return rec.hlCanvas;
    const px = buildRegionHighlightPixels(rec.regGrid, rec.n, activeIdx, dimOthers);
    const canvas = rec.hlCanvas ?? document.createElement('canvas');
    canvas.width = canvas.height = rec.n;
    canvas.getContext('2d').putImageData(new ImageData(px, rec.n, rec.n), 0, 0);
    rec.hlCanvas = canvas;
    rec.hlKey = key;
    return canvas;
  }

  // Fills in for a chunk not worked out yet: the same ground stretched from a coarser level, with any
  // finer chunks already seen drawn over it. False when there is nothing to show.
  fallback(level, cx, cz, rect, activeIdx = -1, dimOthers = false) {
    const c = this.ctx;
    let drawn = false;
    for (let k = 1; level - k >= MIN_LEVEL; k++) {
      const f = 2 ** k, px = Math.floor(cx / f), pz = Math.floor(cz / f);
      const p = this.chunks.get(chunkKey(level - k, px, pz));
      if (p?.state !== 'ready') continue;
      const img = p.canvas ?? p.small, sw = img.width / f, sh = img.height / f;
      c.drawImage(img, (cx - px * f) * sw, (cz - pz * f) * sh, sw, sh, rect.x, rect.y, rect.w, rect.h);
      if (this.biomeTiers && p.tierCanvas) {
        const tw = p.tierCanvas.width / f, th = p.tierCanvas.height / f;
        c.drawImage(p.tierCanvas, (cx - px * f) * tw, (cz - pz * f) * th, tw, th, rect.x, rect.y, rect.w, rect.h);
      }
      if (this.showTiers && activeIdx >= 0) {
        const hl = this.highlightCanvasFor(p, activeIdx, dimOthers);
        if (hl) {
          const hw = hl.width / f, hh = hl.height / f;
          c.drawImage(hl, (cx - px * f) * hw, (cz - pz * f) * hh, hw, hh, rect.x, rect.y, rect.w, rect.h);
        }
      }
      p.used = this.frame;
      drawn = true;
      break;
    }
    if (level < MAX_LEVEL) {
      for (let q = 0; q < 4; q++) {
        const fx = cx * 2 + (q & 1), fz = cz * 2 + (q >> 1);
        const fine = this.chunks.get(chunkKey(level + 1, fx, fz));
        if (fine?.state !== 'ready') continue;
        const r = this.rect(level + 1, fx, fz);
        c.drawImage(fine.canvas ?? fine.small, r.x, r.y, r.w, r.h);
        if (this.biomeTiers && fine.tierCanvas) c.drawImage(fine.tierCanvas, r.x, r.y, r.w, r.h);
        if (this.showTiers && activeIdx >= 0) {
          const hl = this.highlightCanvasFor(fine, activeIdx, dimOthers);
          if (hl) c.drawImage(hl, r.x, r.y, r.w, r.h);
        }
        fine.used = this.frame;
        drawn = true;
      }
    }
    return drawn;
  }

  draw() {
    this.frame++;
    const c = this.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.imageSmoothingEnabled = false;
    c.fillStyle = BG;
    c.fillRect(0, 0, this.canvas.width, this.canvas.height);
    const activeIdx = -1, dimOthers = false; // (the old per-biome highlight: the regions glow instead)
    const level = levelFor(this.scale), until = performance.now() + COMPOSE_MS;
    for (const { cx, cz } of visibleChunks(this.view(), level)) {
      const rect = this.rect(level, cx, cz), rec = this.chunks.get(chunkKey(level, cx, cz));
      if (rec?.state !== 'ready') {
        this.fallback(level, cx, cz, rect, activeIdx, dimOthers);
        continue;
      }
      if (rec.stale) {
        if (performance.now() < until) this.compose(rec);
        else this.dirty = true; // more next frame
      }
      rec.used = this.frame;
      c.drawImage(rec.canvas ?? rec.small, rect.x, rect.y, rect.w, rect.h);
      if (this.biomeTiers && rec.tierCanvas) c.drawImage(rec.tierCanvas, rect.x, rect.y, rect.w, rect.h);
      if (this.showTiers && activeIdx >= 0) {
        const hl = this.highlightCanvasFor(rec, activeIdx, dimOthers);
        if (hl) c.drawImage(hl, rect.x, rect.y, rect.w, rect.h);
      }
    }
    this.plan();
    const v = { ...this.view(), dpr: this.dpr }, regions = this.overlay();
    if (this.showTiers) regions.drawPatches(c, v);
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.showFog) this.drawFog();
    regions.drawLines(c, v, { hover: this.hoverRid, selected: this.selectedRid, danger: this.warnRids() });
    this.drawRoads(c, v);
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.scale <= 2) this.drawRegionLabels();
    else this.regionBoxes = [];
    this.drawMarkers();
    this.drawCompass();
  }

  /**
   * Renders a seamless fog-of-war shroud over unexplored `EXPLORE_CELL` sectors in the viewport.
   *
   * How: Computes non-overlapping pixel boundaries for each unexplored `EXPLORE_CELL` stride block
   * and batches all unexplored rectangles into a single `beginPath()` / `fill()` call.
   * Why: Batching into one path with exact integer boundaries eliminates double-blended grid lines
   * across adjacent fog tiles.
   * Benefits:
   * - Smooth, grid-free atmospheric fog at 60fps across all zoom levels.
   */
  drawFog() {
    const g = this.game, c = this.ctx;
    if (!g.isExploredCell) return;
    const hw = this.width / (2 * this.scale), hh = this.height / (2 * this.scale);
    const sx0 = Math.floor((this.cx - hw) / EXPLORE_CELL) - 1;
    const sx1 = Math.floor((this.cx + hw) / EXPLORE_CELL) + 1;
    const sz0 = Math.floor((this.cz - hh) / EXPLORE_CELL) - 1;
    const sz1 = Math.floor((this.cz + hh) / EXPLORE_CELL) + 1;
    const cellsX = sx1 - sx0 + 1, cellsZ = sz1 - sz0 + 1;
    const stride = cellsX * cellsZ > 3600 ? Math.max(2, Math.ceil(Math.sqrt((cellsX * cellsZ) / 2400))) : 1;
    const sxAlign = Math.floor(sx0 / stride) * stride;
    const szAlign = Math.floor(sz0 / stride) * stride;
    c.save();
    c.fillStyle = 'rgba(10, 14, 28, 0.72)';
    c.beginPath();
    for (let sz = szAlign; sz <= sz1; sz += stride) {
      const py0 = Math.floor(this.toScreen(0, sz * EXPLORE_CELL)[1]);
      const py1 = Math.floor(this.toScreen(0, (sz + stride) * EXPLORE_CELL)[1]);
      const h = py1 - py0;
      if (h <= 0) continue;
      for (let sx = sxAlign; sx <= sx1; sx += stride) {
        let explored = false;
        for (let dz = 0; dz < stride && !explored; dz++) {
          for (let dx = 0; dx < stride; dx++) {
            if (g.isExploredCell(sx + dx, sz + dz)) { explored = true; break; }
          }
        }
        if (explored) continue;
        const px0 = Math.floor(this.toScreen(sx * EXPLORE_CELL, 0)[0]);
        const px1 = Math.floor(this.toScreen((sx + stride) * EXPLORE_CELL, 0)[0]);
        const w = px1 - px0;
        if (w > 0) c.rect(px0, py0, w, h);
      }
    }
    c.fill();
    c.restore();
  }

  /**
   * Resolves and caches a deterministic world-space label anchor and lore name for a grid cell.
   *
   * How: Samples a fixed `5 x 5` world coordinate pattern inside `[gx * cellSize, (gx + 1) * cellSize)`
   * using `gen.overview()`, picks the dominant land region (or `'ocean'` if sea-dominated), and
   * assigns a lore-themed province name via `regionPlaceName()`.
   * Why: Anchoring labels to fixed world coordinates eliminates all label jumping while giving
   * every continent a memorable Emberglade lore name instead of repetitive biome words.
   * Benefits:
   * - Cached permanently per `(cellSize, gx, gz)` so panning/zooming is fast and 100% stable.
   *
   * @param {number} cellSize - World cell width in tiles.
   * @param {number} gx - Grid cell X index.
   * @param {number} gz - Grid cell Z index.
   * @returns {{ id: string, wx: number, wz: number, name: string } | null} Cached anchor descriptor.
   */
  anchorForCell(cellSize, gx, gz) {
    const key = `${cellSize}:${gx}:${gz}`;
    if (this.regionAnchors.has(key)) return this.regionAnchors.get(key);
    const g = this.game;
    const x0 = gx * cellSize, z0 = gz * cellSize;
    const counts = new Map();
    const samples = new Map();
    for (let j = 0; j < 5; j++) {
      const wz = Math.floor(z0 + ((j + 0.5) / 5) * cellSize);
      for (let i = 0; i < 5; i++) {
        const wx = Math.floor(x0 + ((i + 0.5) / 5) * cellSize);
        const id = tileRegionId(g.gen.overview(wx, wz));
        counts.set(id, (counts.get(id) ?? 0) + 1);
        let list = samples.get(id);
        if (!list) samples.set(id, (list = []));
        list.push([wx, wz]);
      }
    }
    let bestId = 'ocean', bestScore = -1;
    for (const [id, n] of counts) {
      // Favor land regions over open ocean when a cell mixes coast and sea so continents get named
      const score = id === 'ocean' ? n * 0.35 : n;
      if (score > bestScore) { bestScore = score; bestId = id; }
    }
    const pts = samples.get(bestId) ?? [];
    if (!pts.length) { this.regionAnchors.set(key, null); return null; }
    let ax = 0, az = 0;
    for (const [px, pz] of pts) { ax += px; az += pz; }
    ax /= pts.length;
    az /= pts.length;
    let best = pts[0], bestD = Infinity;
    for (const pt of pts) {
      const d = Math.hypot(pt[0] - ax, pt[1] - az);
      if (d < bestD) { bestD = d; best = pt; }
    }
    const anchor = { id: bestId, wx: best[0], wz: best[1], name: regionPlaceName(bestId, g.seed ?? 1, gx, gz) };
    this.regionAnchors.set(key, anchor);
    return anchor;
  }

  /**
   * Draws clean, world-anchored lore place names and level-tier badges without ocean spam.
   *
   * How: Gathers cached `anchorForCell()` entries in the viewport, prioritizes land provinces first
   * with generous spacing (`250 x 95` px) so labels breathe, caps `'ocean'` labels to at most 2
   * well-separated sea names, and shows `Uncharted Reach` under fog.
   * Why: Keeps the map looking clean and epic like Assassin's Creed instead of repeating `OPEN OCEAN`
   * across every square.
   * Benefits:
   * - Rock-solid world-locked labels with readable spacing and lore-tied names.
   */
  drawRegionLabels() {
    const c = this.ctx, regions = this.game.gen.regionMap?.regions;
    this.regionBoxes = [];
    if (!regions) return;
    // Every region's name lies over the map, found or not, as a country's name does on a chart: the
    // biggest first, and one that would crowd a name already laid is left out at this zoom.
    c.save();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const r of [...regions].sort((a, b) => b.cells - a.cells)) {
      const [lx, ly] = this.toScreen(r.x, r.z);
      if (lx < 40 || lx > this.width - 40 || ly < 30 || ly > this.height - 30) continue;
      const title = r.name.toUpperCase(), band = `Lv ${r.min}–${r.cap}`;
      c.font = r.sea ? 'italic 700 12px Nunito, sans-serif' : '900 12px Nunito, sans-serif';
      const tw = c.measureText(title).width;
      c.font = '800 10px Nunito, sans-serif';
      const bw = c.measureText(band).width + 14;
      const w = Math.max(tw, bw) + 8, h = r.sea ? 18 : 34;
      const box = { x: lx - w / 2, y: ly - 13, w, h };
      if (this.regionBoxes.some((o) => box.x < o.x + o.w + 6 && o.x < box.x + box.w + 6 && box.y < o.y + o.h + 4 && o.y < box.y + box.h + 4)) continue;
      this.regionBoxes.push(box);

      c.font = r.sea ? 'italic 700 12px Nunito, sans-serif' : '900 12px Nunito, sans-serif';
      c.lineWidth = 4;
      c.strokeStyle = 'rgba(10, 14, 28, 0.9)';
      c.strokeText(title, lx, ly - 4);
      c.fillStyle = r.sea ? '#9fc2e8' : '#f4ecd6';
      c.fillText(title, lx, ly - 4);
      if (r.sea) continue;

      // the level band in a small badge under the name, rimmed in the tier's colour
      c.font = '800 10px Nunito, sans-serif';
      c.fillStyle = 'rgba(15, 21, 38, 0.86)';
      const danger = this.dangerRids().has(r.rid);
      c.strokeStyle = danger ? '#e64034' : tierHexColor(r.tier);
      c.lineWidth = danger ? 1.8 : 1.2;
      c.beginPath();
      if (c.roundRect) c.roundRect(lx - bw / 2, ly + 5, bw, 15, 7.5);
      else c.rect(lx - bw / 2, ly + 5, bw, 15);
      c.fill();
      c.stroke();
      c.fillStyle = danger ? '#ff9a85' : '#e2e8f0';
      c.fillText(band, lx, ly + 12.5);
    }
    c.restore();
  }

  /**
   * Draws an Assassin's Creed-style Compass Rose in the bottom-right corner of the world map,
   * showing cardinal directions and the player's live facing arrow.
   *
   * How: Renders a circular dark-slate dial with gold rim, `N/E/S/W` markers, 8-point ticks, and
   * a directional arrow oriented by `this.facing` (`sin(facing), cos(facing)`), plus a bearing readout.
   * Why: Gives clear spatial orientation across vast oceans and continents when planning routes.
   * Benefits:
   * - Updates smoothly with live character facing and stays clear of legend, region card, and info bar.
   */
  drawCompass() {
    if (this.width < 260 || this.height < 220) return;
    const c = this.ctx;
    const cx = this.width - 52, cy = this.height - 96, r = 30;
    c.save();
    c.fillStyle = 'rgba(18, 24, 44, 0.88)';
    c.strokeStyle = 'rgba(255, 210, 74, 0.65)';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    c.strokeStyle = 'rgba(255, 246, 227, 0.25)';
    c.lineWidth = 1;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const inner = i % 2 === 0 ? r - 8 : r - 5;
      c.beginPath();
      c.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      c.lineTo(cx + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2));
      c.stroke();
    }

    c.font = '900 10px Nunito, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const [label, dx, dy, color] of [
      ['N', 0, -(r - 13), '#ff6b6b'],
      ['E', r - 13, 0, '#e2e8f0'],
      ['S', 0, r - 13, '#e2e8f0'],
      ['W', -(r - 13), 0, '#e2e8f0'],
    ]) {
      c.fillStyle = color;
      c.fillText(label, cx + dx, cy + dy);
    }

    // Live player facing needle: sin(facing) = +x (east), cos(facing) = +z (south)
    const fx = Math.sin(this.facing), fz = Math.cos(this.facing);
    const px = -fz, py = fx;
    c.fillStyle = '#7fd8ff';
    c.strokeStyle = '#0f172a';
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(cx + fx * 15, cy + fz * 15);
    c.lineTo(cx + px * 4.5 - fx * 4, cy + py * 4.5 - fz * 4);
    c.lineTo(cx - fx * 2, cy - fz * 2);
    c.lineTo(cx - px * 4.5 - fx * 4, cy - py * 4.5 - fz * 4);
    c.closePath();
    c.fill();
    c.stroke();

    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const bearing = dirs[Math.round(Math.atan2(fx, -fz) / (Math.PI / 4) + 8) % 8];
    c.font = '800 10px Nunito, sans-serif';
    c.fillStyle = '#7fd8ff';
    c.fillText(`Facing ${bearing}`, cx, cy + r + 12);
    c.restore();
  }

  // Decides which chunks to work out next: for where a zoom or a glide is heading, not the frames on the
  // way. A coarse chunk under ground with nothing to show yet comes first, so the whole screen fills fast.
  plan(view = this.heading()) {
    const level = levelFor(view.scale), coarse = Math.max(MIN_LEVEL, level - 3);
    const missing = ({ cx, cz }, l = level) => !this.chunks.has(chunkKey(l, cx, cz));
    const first = [], next = [], seen = new Set();
    for (const ch of visibleChunks(view, level, 1)) {
      if (!missing(ch)) continue;
      next.push({ level, cx: ch.cx, cz: ch.cz });
      if (coarse === level || this.covered(level, ch.cx, ch.cz)) continue;
      const f = 2 ** (level - coarse), pc = { cx: Math.floor(ch.cx / f), cz: Math.floor(ch.cz / f) }, key = chunkKey(coarse, pc.cx, pc.cz);
      if (!seen.has(key) && missing(pc, coarse)) first.push({ level: coarse, ...pc });
      seen.add(key);
    }
    this.wanted = first.concat(next);
  }

  // Whether some coarser chunk already in the cache (or on its way) covers this one.
  covered(level, cx, cz) {
    for (let k = 1; level - k >= MIN_LEVEL; k++) {
      const f = 2 ** k;
      if (this.chunks.has(chunkKey(level - k, Math.floor(cx / f), Math.floor(cz / f)))) return true;
    }
    return false;
  }

  // A bar of a round number of tiles in the top left corner, over any markers held at the edge there.
  drawScaleBar() {
    const c = this.ctx, most = 120 / this.scale;
    const pow = 10 ** Math.floor(Math.log10(most));
    const tiles = [5, 2, 1].map((m) => m * pow).find((v) => v <= most) ?? pow;
    const len = tiles * this.scale, x = 22, y = 26;
    const label = `${tiles.toLocaleString()} ${tiles === 1 ? 'tile' : 'tiles'}`;
    c.font = '800 12px Nunito, sans-serif';
    c.fillStyle = 'rgba(28, 37, 66, 0.84)';
    c.beginPath();
    const w = Math.max(len, c.measureText(label).width) + 20;
    if (c.roundRect) c.roundRect(x - 10, y - 14, w, 38, 10);
    else c.rect(x - 10, y - 14, w, 38);
    c.fill();
    c.lineCap = 'round';
    for (const [width, color] of [[5, BG], [2, '#ffffff']]) {
      c.lineWidth = width;
      c.strokeStyle = color;
      c.beginPath();
      c.moveTo(x, y - 5);
      c.lineTo(x, y);
      c.lineTo(x + len, y);
      c.lineTo(x + len, y - 5);
      c.stroke();
    }
    c.textAlign = 'left';
    c.lineWidth = 3;
    c.strokeStyle = BG;
    c.strokeText(label, x, y + 16);
    c.fillStyle = '#ffffff';
    c.fillText(label, x, y + 16);
  }

  /**
   * Reserves a screen-space label bounding box if it does not collide with previously placed labels.
   *
   * How: Checks AABB intersection against `this.labelBoxes`; when `force` is true, always places
   * the label and records its box so lower-priority labels yield to it.
   * Why: Prevents dozens of markers from piling into an unreadable text blob when zoomed out.
   * Benefits:
   * - Keeps `You`, active quests, and guided targets readable at every zoom level.
   *
   * @param {number} x - Box left in CSS pixels.
   * @param {number} y - Box top in CSS pixels.
   * @param {number} w - Box width in CSS pixels.
   * @param {number} h - Box height in CSS pixels.
   * @param {boolean} [force=false] - Whether to bypass collision rejection.
   * @returns {boolean} True when the label should be drawn.
   */
  reserveLabel(x, y, w, h, force = false) {
    if (!force) {
      for (const b of this.labelBoxes) {
        if (x < b.x + b.w && x + w > b.x && y < b.y + b.h && y + h > b.y) return false;
      }
    }
    this.labelBoxes.push({ x, y, w, h });
    return true;
  }

  // A dot (or a diamond, for quests, disasters and the player's own markers) with its name beside it,
  // held at the edge of the screen when the place is off it.
  // Is (wx, wz) still undiscovered on this map? Nothing there shows its name until it is found.
  hiddenAt(wx, wz) {
    return this.showFog && !(this.game.isExploredAt?.(wx, wz) ?? true);
  }

  marker(wx, wz, color, label, diamond = false, priority = false) {
    const [x, y] = this.toScreen(wx, wz), c = this.ctx;
    if (this.hiddenAt(wx, wz)) label = '';
    const cx = Math.max(8, Math.min(this.width - 8, x)), cy = Math.max(8, Math.min(this.height - 8, y));
    c.fillStyle = color;
    c.strokeStyle = diamond ? '#ffffff' : BG;
    c.lineWidth = 2;
    c.beginPath();
    if (diamond) {
      c.moveTo(cx, cy - 8);
      c.lineTo(cx + 8, cy);
      c.lineTo(cx, cy + 8);
      c.lineTo(cx - 8, cy);
      c.closePath();
    } else c.arc(cx, cy, 6, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    if (!label) return;
    c.font = '800 12px Nunito, sans-serif';
    const w = c.measureText(label).width;
    const left = cx + 9 + w > this.width;
    const lx = left ? cx - 9 - w : cx + 9;
    if (!this.reserveLabel(lx - 2, cy - 8, w + 4, 16, priority)) return;
    c.lineWidth = 3;
    c.strokeStyle = BG;
    c.textAlign = left ? 'right' : 'left';
    c.strokeText(label, cx + (left ? -9 : 9), cy + 4);
    c.fillStyle = '#ffffff';
    c.fillText(label, cx + (left ? -9 : 9), cy + 4);
  }

  // A place not found yet: a grey disc with a question mark in it, and its name beside it.
  unknown(wx, wz, label, color = '#6f6880', priority = false) {
    const [x, y] = this.toScreen(wx, wz), c = this.ctx;
    const cx = Math.max(10, Math.min(this.width - 10, x)), cy = Math.max(10, Math.min(this.height - 10, y));
    c.fillStyle = color;
    c.strokeStyle = '#ffffff';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(cx, cy, 9, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.font = '900 13px Nunito, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#ffffff';
    c.fillText('?', cx, cy + 1);
    c.textBaseline = 'alphabetic';
    if (this.hiddenAt(wx, wz)) return; // not found yet: the mark shows, the name does not
    c.font = '800 12px Nunito, sans-serif';
    const w = c.measureText(label).width, left = cx + 12 + w > this.width;
    const bx = left ? cx - 16 - w : cx + 8;
    if (!this.reserveLabel(bx, cy - 9, w + 8, 18, priority)) return;
    c.lineWidth = 3;
    c.strokeStyle = BG;
    c.fillStyle = BG;
    c.beginPath();
    c.roundRect(bx, cy - 9, w + 8, 18, 6);
    c.fill();
    c.textAlign = left ? 'right' : 'left';
    c.strokeText(label, cx + (left ? -12 : 12), cy + 4);
    c.fillStyle = '#ffffff';
    c.fillText(label, cx + (left ? -12 : 12), cy + 4);
  }

  // A soft ring round a spot that stands for a whole country: "somewhere about here".
  ring(wx, wz, color) {
    const [x, y] = this.toScreen(wx, wz), c = this.ctx, r = Math.max(22, 48 * this.scale);
    c.save();
    c.globalAlpha = 0.18;
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = 0.85;
    c.setLineDash([6, 5]);
    c.lineWidth = 2;
    c.strokeStyle = color;
    c.stroke();
    c.restore();
  }

  /**
   * Draws world-map markers, regional quest opportunities, hidden-region hints, and settlements.
   *
   * How: Renders high-priority markers (`You`, active quests, guide targets) first so collision-checked
   * labels stay stable, then draws regional quest pins (`!`) across visible settlements/ports so
   * every continent displays work to pursue, and respects fog-of-war for unexplored landmarks.
   * Why: Eliminates overlapping text clutter while showing quests and hidden regions across the world.
   * Benefits:
   * - Players can spot quests and uncharted territories across every ocean and continent.
   */
  drawMarkers() {
    this.labelBoxes = [...(this.regionBoxes ?? [])]; // the region names hold their ground: no place's name is laid over one
    const g = this.game, p = g.player, spot = this.playerMapSpot();
    this.marker(spot.x, spot.z, '#ffffff', spot.label, false, true);
    const activeHunterIds = new Set();
    for (const h of g.mercenaries?.active ?? []) {
      activeHunterIds.add(h.rosterId ?? h.id);
      const color = h.faction === 'guild' ? '#ffb833' : '#ff2e3b';
      const tag = h.faction === 'guild' ? `Guild ${h.guildRank}` : `Merc T${h.tier}`;
      this.marker(h.x, h.z, color, `⚔ ${h.name} (${tag} · Lv ${h.lv})`, true, true);
    }
    for (const h of g.mercenaries?.roster ?? []) {
      if (activeHunterIds.has(h.id) || g.mercenaries.defeated.has(h.id) || !g.mercenaries.isDiscovered(h.id)) continue;
      this.marker(h.x, h.z, '#d99a4a', `${h.shortName} (Lv ${h.lv} · ${h.activity ?? 'Roaming'})`);
    }
    for (const v of g.vehicles) this.marker(v.x, v.z, '#ff9a3a', ITEMS[v.kind]?.name ?? 'Vehicle');
    if (p.lost) this.marker(p.lost.x + 0.5, p.lost.z + 0.5, '#ff4a4a', 'Dropped pack', true, true);
    // (a job's own mark gives way to the guide's, where the guide is showing the same place)
    const guided = [this.survey, g.guide?.mark].filter((s) => s?.x !== undefined);
    if (this.filters.quests) {
      for (const q of g.quests.list) {
        if (q.x !== undefined && !guided.some((s) => s.x === q.x && s.z === q.z)) {
          this.marker(q.x, q.z, q.type === 'hunt' ? '#ff5a3a' : q.type === 'track' ? '#ffd24a' : '#b9e89a', q.type === 'hunt' ? `Lair: ${q.name}` : q.type === 'track' ? 'Trail' : `Parcel for ${q.toName}`, true, true);
        }
      }
    }
    this.marker(p.spawn.x + 0.5, p.spawn.z + 0.5, '#b9e89a', 'Start');
    const camp = g.story.campPlace();
    if (camp?.seen) this.marker(camp.x, camp.z, '#e8a24a', "Hesper's camp");
    const begin = g.gen?.beginningCity;
    if (begin) this.marker(begin.x, begin.z, '#78e87c', '✦ City of Beginning', true, true);
    const exile = g.gen?.exileCity;
    if (exile) this.marker(exile.x, exile.z, '#5ce1e6', '★ Great Exile Pardon City of Velaris', true, true);
    const home = g.wakeCheckpoint();
    if (home.kind !== 'start') this.marker(home.x + 0.5, home.z + 0.5, '#ffd24a', { sleep: 'Bed', camp: 'Campsite', morning: 'Morning camp' }[home.kind]);
    if (this.filters.sites) {
      this.marker(g.gen.frostCentre.x, g.gen.frostCentre.z, '#bfe6f5', 'Rimeheart Tundra');
      this.marker(g.gen.heatCentre.x, g.gen.heatCentre.z, '#ff7a1a', 'Caldera of the Unmade');
      for (const [id, site] of g.encounters.sites) {
        const k = KEEPER_BY_ID[id];
        if (g.encounters.restored.has(id)) this.marker(site.x, site.z, '#ffd24a', k.site + ' ✓');
        else if (g.encounters.discovered.has(id)) this.marker(site.x, site.z, '#ff6a8a', k.name);
        else this.unknown(site.x, site.z, k.site);
      }
      for (const t of g.territories.marked()) this.marker(t.x, t.z, t.back ? '#8a8a8a' : '#c0392b', t.back ? `${t.name} (returns day ${t.back})` : t.name);
      for (const m of g.twelve.marks()) this.marker(m.x, m.z, m.color, m.label); // the seals of the Twelve
    }
    // 4 Known Dungeons, 12 Calamity Dungeons (Lv 100+), and discovered/regional Guild dungeons.
    // Zoom-aware: when zoomed far out across continents (< 0.22 px/tile), show only global Known,
    // Calamity, and player-discovered Uncharted dungeons so continents stay crisp and uncluttered.
    if (this.filters.dungeons && g.dungeons) {
      const rx = this.width / (2 * this.scale), rz = this.height / (2 * this.scale);
      const dReach = this.scale >= 0.22 ? Math.min(Math.hypot(rx, rz), 3200) : 0;
      for (const m of g.dungeons.marks(this.cx, this.cz, dReach)) {
        if (m.kind === 'regional' && (Math.abs(m.x - this.cx) > rx + 40 || Math.abs(m.z - this.cz) > rz + 40)) continue;
        this.marker(m.x, m.z, m.color, m.label, !!m.diamond, !!m.priority);
      }
    }
    // 48 Continental Fortresses & 180 World / Mercenary Story Quests (zoom-aware per world-scale-distribution)
    if ((this.filters.quests || this.filters.sites) && g.worldStory) {
      const rx = this.width / (2 * this.scale), rz = this.height / (2 * this.scale);
      for (const m of g.worldStory.mapMarks(this.scale, this.cx, this.cz, rx, rz)) {
        this.marker(m.x, m.z, m.color, m.label, !!m.diamond, !!m.priority);
      }
    }
    // a great creature on the march (or about to break loose), and the castle it is making for
    const dis = g.disasters.current, coming = g.disasters.coming;
    if (dis) this.marker(dis.x, dis.z, '#ff2a2a', `Raid: ${dis.name} (${Math.ceil(g.disasters.daysLeft())}d left)`, true, true);
    // the villages still on its road
    const road = dis ? dis.stops.slice(dis.stop, -1) : coming?.stops?.slice(0, -1) ?? [];
    for (const s of road) this.marker(s.x, s.z, '#ff9a5a', `In its path: ${s.name}`, true);
    if (coming) this.marker(coming.from.x, coming.from.z, '#ff2a2a', `Breaking loose: ${coming.name}`, true);
    const target = dis ?? coming;
    if (target) {
      const castle = dis ? dis.stops.at(-1) : coming;
      this.marker(castle.x, castle.z, '#ff7a3a', `${target.name} marches on ${target.placeName}`, true);
    }
    // Regional quests & settlements across the visible world (capped radius when zoomed far out for 60fps)
    const reachX = this.width / (2 * this.scale), reachZ = this.height / (2 * this.scale);
    const queryReach = Math.min(Math.hypot(reachX, reachZ), 9000);
    const seenSectors = new Set();
    const sectorSize = this.scale < 0.25 ? 4200 : 0;
    if (this.filters.quests || this.filters.towns) {
      const settlements = g.gen.settlementsNear(this.cx, this.cz, queryReach)
        .sort((a, b) => a.key.localeCompare(b.key));
      for (const st of settlements) {
        if (Math.abs(st.x - this.cx) > reachX || Math.abs(st.z - this.cz) > reachZ) continue;
        const explored = !this.showFog || (g.isExploredAt?.(st.x, st.z) ?? true);
        if (sectorSize) {
          if (!this.filters.quests || seenSectors.size >= 8) continue;
          const sk = `${Math.floor(st.x / sectorSize)},${Math.floor(st.z / sectorSize)}`;
          if (seenSectors.has(sk)) continue;
          seenSectors.add(sk);
          if (explored) this.marker(st.x, st.z, '#ffd24a', `! ${st.name}`, true);
          else this.unknown(st.x, st.z, 'Uncharted Contract', '#9a7b3c');
        } else if (this.filters.towns) {
          if (explored) this.marker(st.x, st.z, st.kind === 'village' ? '#f2c94c' : '#c9c9d6', st.name);
          else if (st.kind === 'castle') this.unknown(st.x, st.z, 'Uncharted Keep', '#5b6478');
        }
      }
    }
    if (this.filters.towns && this.scale >= 0.25) {
      // lighthouses, ruined towers and piers, in teal. Those never planned are planned a few a frame,
      // nearest the middle first, so opening the map or panning it over new land never stalls.
      const rx = Math.min(reachX, LABEL_REACH), rz = Math.min(reachZ, LABEL_REACH);
      const marks = g.gen.landmarksIn(this.cx - rx, this.cz - rz, this.cx + rx, this.cz + rz, performance.now() + LABEL_MS);
      if (marks.more) this.dirty = true; // more next frame
      for (const lm of marks) {
        if (this.showFog && !(g.isExploredAt?.(lm.x, lm.z) ?? true)) continue;
        this.marker(lm.x, lm.z, '#5fd0c4', g.gen.restored.has(lm.key) ? lm.name.replace(/ Ruin$/, ' Tower') : lm.name);
      }
    }
    // the job being followed, and the place a job was looked up for: a whole country gets a ring
    const s = this.survey, mark = g.guide?.mark;
    if (mark && mark !== s) this.marker(mark.x, mark.z, mark.color, mark.name, true, true);
    if (s?.x !== undefined) {
      if (s.area) this.ring(s.x, s.z, s.color ?? '#ffd24a');
      this.marker(s.x, s.z, s.color ?? '#ffd24a', s.name, !!s.note, true);
    }
    g.markers.forEach((m, i) => {
      if (s?.x === m.x && s.z === m.z) return; // the place being looked at, named already
      this.marker(m.x, m.z, m.color, m.treasure ? 'Buried treasure' : 'Marker ' + (i + 1), true);
    });
    // the first place to find in Exploration, drawn over every other name so it is never hidden
    if (camp && !camp.seen) this.unknown(camp.x, camp.z, "Hesper's camp", '#c9771f', true);
  }
}

// Pixels a cached chunk holds: its terrain, optional tier overlay, and the full-size picture of a close-up chunk.
const weight = (rec) => rec.n * rec.n * (rec.tierCanvas ? 2 : 1) + (rec.level >= DETAIL_LEVEL ? CHUNK_PX * CHUNK_PX : 0);
