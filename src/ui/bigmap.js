import { KEEPER_BY_ID } from '../game/keepers.js';
import { ITEMS } from '../game/items.js';
import { LORE } from '../game/mythics.js';
import { BIOMES, placeName } from '../world/biomes.js';
import { regionBandText, regionOf } from '../world/regions.js';
import {
  CHUNK_PX, MIN_LEVEL, MAX_LEVEL, DETAIL_LEVEL, chunkTiles, chunkKey, levelFor, clampScale,
  zoomAbout, visibleChunks, sampleChunk, roofTint, floorTint, fitScale, glide,
} from './map-tiles.js';
import { tierHexColor, tierLegendEntries, tileRegionId } from './map-tiers.js';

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
const ORES = { rock_coal: '#242428', rock_copper: '#d4743b', rock_iron: '#b56d4c', rock_crystal: '#69e2f5', rock_rime: '#9ee8ff', rock_ember: '#ff6a1a' };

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
    this.hoveredRegion = null;
    this.labelBoxes = [];
    this.tiersBtn = this.root.querySelector('#map-tiers');
    this.coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    const frame = this.root.querySelector('.frame') ?? this.root;
    // where a job sends the player and what to do there, over the top of the map
    this.card = document.createElement('div');
    this.card.className = 'guide-card';
    this.card.hidden = true;
    this.card.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.legend = this.buildLegend();
    this.regionCard = this.buildRegionCard();
    frame.append(this.card, this.legend, this.regionCard);
    this.bind();
  }

  get open() { return !this.root.classList.contains('hidden'); }

  toggle() {
    if (this.open) this.hide();
    else this.show();
  }

  // Opens the map on the player, or on a place being surveyed ({ name, distance, x, z }). A job's place
  // (see game/guide.js) also has a note on what to do there, and may be a whole country (`area`) or
  // have no one place at all (no x). A place to `fly` to (a read treasure map's) is glided to from the
  // player, so the way there is seen.
  show(survey = null) {
    this.survey = survey;
    this.showCard(survey?.note ? survey : null);
    this.root.classList.remove('hidden');
    this.resize();
    this.startWorkers();
    this.syncGround();
    // what stands on the land may have changed since the map was last open: draw it again as it is now
    for (const rec of this.chunks.values()) if (rec.level >= DETAIL_LEVEL && rec.state === 'ready') rec.stale = true;
    const at = survey?.x !== undefined && !survey.fly ? survey : this.game.player;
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
    const p = this.game.player, scale = fitScale(p.x - x, p.z - z, this.width, this.height, FLY_FAR, FLY_NEAR);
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

  // Called every frame by the game loop.
  update() {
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
    button('#map-in', () => this.zoomBy(2));
    button('#map-out', () => this.zoomBy(0.5));
    button('#map-tiers', () => this.toggleTiers());
    button('#map-center', () => {
      const p = this.game.player;
      this.cx = p.x;
      this.cz = p.z;
      this.fling = null;
      this.flight = null;
      this.dirty = true;
    });
    addEventListener('keydown', (e) => {
      if (!this.open || e.repeat) return;
      if (e.key === '+' || e.key === '=') this.zoomBy(2);
      else if (e.key === '-' || e.key === '_') this.zoomBy(0.5);
      else if (e.key === 't' || e.key === 'T') this.toggleTiers();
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
      if (!g.moved) return this.mark(p.x, p.y);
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
    this.scale = clampScale((g.s0 * Math.hypot(a.x - b.x, a.y - b.y)) / g.d0);
    this.cx = g.wx - (mx - this.width / 2) / this.scale;
    this.cz = g.wz - (my - this.height / 2) / this.scale;
    this.dirty = true;
  }

  zoomBy(factor, sx = this.width / 2, sy = this.height / 2) {
    const scale = clampScale((this.zoomGoal?.scale ?? this.scale) * factor);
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
  buildLegend() {
    const box = document.createElement('div');
    box.className = 'tier-legend';
    box.hidden = !this.showTiers;
    box.addEventListener('pointerdown', (e) => e.stopPropagation());
    box.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
    const title = document.createElement('h4');
    title.textContent = 'Level Tiers';
    box.append(title);
    this.legendRows = new Map();
    for (const entry of tierLegendEntries()) {
      const row = document.createElement('div');
      row.className = 'tier-row';
      row.dataset.region = entry.id;
      row.title = `${entry.name} · ${entry.tier} (${entry.band})`;
      const swatch = document.createElement('span');
      swatch.className = 'tier-swatch';
      swatch.style.background = entry.color;
      const name = document.createElement('span');
      name.className = 'tier-name';
      name.textContent = entry.name;
      const band = document.createElement('span');
      band.className = 'tier-band';
      band.textContent = entry.band;
      row.append(swatch, name, band);
      box.append(row);
      this.legendRows.set(entry.id, row);
    }
    return box;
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
    if (this.tiersBtn) {
      this.tiersBtn.classList.toggle('active', this.showTiers);
      this.tiersBtn.setAttribute('aria-pressed', String(this.showTiers));
    }
    if (this.legend) this.legend.hidden = !this.showTiers;
    this.dirty = true;
    this.updateInfo();
  }

  /**
   * Builds the Assassin's Creed-style hovered region detail card shown on the right of the map.
   *
   * How: Creates a `.region-card` container with name, tier/level-band, and guardian subtitle nodes.
   * Why: Mirrors the region summary panel in open-world maps so players hovering any territory
   * immediately see its name, difficulty tier, level range, and Twelve guardian.
   * Benefits:
   * - Keeps the map canvas uncluttered while giving rich region context on hover.
   *
   * @returns {HTMLDivElement} Region card element.
   */
  buildRegionCard() {
    const card = document.createElement('div');
    card.className = 'region-card';
    card.hidden = true;
    this.rcName = document.createElement('div');
    this.rcName.className = 'rc-name';
    this.rcTier = document.createElement('div');
    this.rcTier.className = 'rc-tier';
    this.rcGuard = document.createElement('div');
    this.rcGuard.className = 'rc-guard';
    card.append(this.rcName, this.rcTier, this.rcGuard);
    return card;
  }

  /**
   * Updates the right-side region card for the hovered or player-occupied region.
   *
   * How: Reads `BIOMES[regionId]`, `regionOf(regionId)`, `regionBandText(regionId)`, and
   * `LORE[reg.guardian]`, coloring the left accent bar and tier line with `tierHexColor(regionId)`.
   * Why: Highlights the active region's identity and danger level as the cursor sweeps the map.
   * Benefits:
   * - Gives instant clarity on whether a region is safe (`Starter`) or lethal (`Endgame`).
   *
   * @param {string | null} regionId - Active region id, or null to hide.
   */
  updateRegionCard(regionId) {
    if (!this.regionCard) return;
    if (!this.showTiers || !regionId) {
      this.regionCard.hidden = true;
      return;
    }
    const reg = regionOf(regionId);
    const color = tierHexColor(regionId);
    const guardian = LORE[reg.guardian]?.name ?? reg.guardian;
    this.regionCard.hidden = false;
    this.regionCard.style.borderLeftColor = color;
    this.rcName.textContent = BIOMES[regionId]?.name ?? regionId;
    this.rcTier.textContent = `${reg.tier} · ${regionBandText(regionId)}`;
    this.rcTier.style.color = color;
    this.rcGuard.textContent = `Guardian: ${guardian}`;
  }

  /**
   * Highlights the active region row inside the tier legend.
   *
   * How: Toggles `.current` on the matching `data-region` row in `this.legendRows`.
   * Why: Gives instant visual feedback showing which tier the cursor (or player) is currently in.
   * Benefits:
   * - Helps players orient themselves against the 12-tier progression ladder while scanning the map.
   *
   * @param {string} regionId - Canonical region id from `REGION_ORDER`.
   */
  highlightLegend(regionId) {
    if (!this.legendRows) return;
    for (const [id, row] of this.legendRows) {
      row.classList.toggle('current', id === regionId);
    }
  }

  /**
   * Updates the bottom info bar with cursor place, region level band, viewport span, and controls.
   *
   * How: Samples `g.gen.overview(x, z)` under the cursor (if present) to resolve both place name and
   * canonical region (`tileRegionId(t)`), appending `regionBandText(regId)` and `regionOf(regId).tier`.
   * Why: Surfaces exact level-tier context directly on hover even when zoomed in or with the overlay off.
   * Benefits:
   * - Keeps the player informed of safe vs. dangerous zones while panning across the world.
   */
  updateInfo() {
    const g = this.game, s = this.scale;
    const route = this.survey && !this.survey.note ? `${this.survey.name} · ${this.survey.distance} tiles away · ` : '';
    let here = '';
    let activeRegion = null;
    if (this.cursor) {
      const [wx, wz] = this.toWorld(...this.cursor), x = Math.floor(wx), z = Math.floor(wz);
      // (the overview: a mouse swept over far land must not plan a landmark square at every move)
      const t = g.gen.overview(x, z), st = g.gen.settlementAt?.(x, z);
      activeRegion = tileRegionId(t);
      const reg = regionOf(activeRegion);
      const label = st?.name ?? (t.salt ? 'Sea' : t.water ? 'Water' : placeName(t));
      here = `${label} · ${regionBandText(activeRegion)} (${reg.tier}) (${x}, ${z}) · `;
    } else if (g.player) {
      const pt = g.gen.overview(Math.floor(g.player.x), Math.floor(g.player.z));
      activeRegion = tileRegionId(pt);
    }
    if (activeRegion !== this.hoveredRegion) {
      this.hoveredRegion = activeRegion;
      this.dirty = true;
    }
    if (activeRegion) this.highlightLegend(activeRegion);
    this.updateRegionCard(activeRegion);
    const span = `${Math.round(this.width / s).toLocaleString()} × ${Math.round(this.height / s).toLocaleString()} tiles`;
    const help = this.coarse ? 'drag to pan · pinch to zoom · tap to mark' : 'drag to pan · scroll to zoom · click to mark · T tiers · M or Esc to close';
    const text = `${route}${here}${span} · ${help}`;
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
        w.postMessage({ type: 'init', seed: this.game.gen.seed, kind: this.game.gen.kind });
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
      Object.assign(rec, { state: 'ready', n: data.n, small, tierCanvas, objs: data.objs, names: data.names, canvas: null });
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

  // Fills in for a chunk not worked out yet: the same ground stretched from a coarser level, with any
  // finer chunks already seen drawn over it. False when there is nothing to show.
  fallback(level, cx, cz, rect) {
    const c = this.ctx;
    let drawn = false;
    for (let k = 1; level - k >= MIN_LEVEL; k++) {
      const f = 2 ** k, px = Math.floor(cx / f), pz = Math.floor(cz / f);
      const p = this.chunks.get(chunkKey(level - k, px, pz));
      if (p?.state !== 'ready') continue;
      const img = p.canvas ?? p.small, sw = img.width / f, sh = img.height / f;
      c.drawImage(img, (cx - px * f) * sw, (cz - pz * f) * sh, sw, sh, rect.x, rect.y, rect.w, rect.h);
      if (this.showTiers && p.tierCanvas) {
        const tw = p.tierCanvas.width / f, th = p.tierCanvas.height / f;
        c.drawImage(p.tierCanvas, (cx - px * f) * tw, (cz - pz * f) * th, tw, th, rect.x, rect.y, rect.w, rect.h);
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
        if (this.showTiers && fine.tierCanvas) c.drawImage(fine.tierCanvas, r.x, r.y, r.w, r.h);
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
    const level = levelFor(this.scale), until = performance.now() + COMPOSE_MS;
    for (const { cx, cz } of visibleChunks(this.view(), level)) {
      const rect = this.rect(level, cx, cz), rec = this.chunks.get(chunkKey(level, cx, cz));
      if (rec?.state !== 'ready') {
        this.fallback(level, cx, cz, rect);
        continue;
      }
      if (rec.stale) {
        if (performance.now() < until) this.compose(rec);
        else this.dirty = true; // more next frame
      }
      rec.used = this.frame;
      c.drawImage(rec.canvas ?? rec.small, rect.x, rect.y, rect.w, rect.h);
      if (this.showTiers && rec.tierCanvas) c.drawImage(rec.tierCanvas, rect.x, rect.y, rect.w, rect.h);
    }
    this.plan();
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.showTiers && this.scale <= 2) this.drawRegionLabels();
    this.drawMarkers();
    this.drawScaleBar();
  }

  /**
   * Draws Assassin's Creed-style region names and level-range badges directly over visible regions.
   *
   * How: Samples a lightweight `14 x 9` overview grid across the viewport, groups points by
   * `tileRegionId(t)`, selects the sample closest to each region's centroid, and renders non-overlapping
   * uppercase region titles with `Lv min–cap` badges. Highlights `this.hoveredRegion`.
   * Why: Makes the world map immediately readable at continent and regional zoom levels, showing
   * each territory's name and level tier directly on the terrain.
   * Benefits:
   * - Zero landmark planning overhead (`gen.overview()` only, ~126 samples per redraw).
   * - Collision-checked label placement keeps the map clean and legible.
   */
  drawRegionLabels() {
    const g = this.game, c = this.ctx;
    const cols = 14, rows = 9;
    const padX = Math.min(180, this.width * 0.16), padY = Math.min(90, this.height * 0.14);
    const spanX = Math.max(1, this.width - padX * 2), spanY = Math.max(1, this.height - padY * 2);
    const groups = new Map();
    for (let r = 0; r < rows; r++) {
      const sy = padY + (r / Math.max(1, rows - 1)) * spanY;
      for (let col = 0; col < cols; col++) {
        const sx = padX + (col / Math.max(1, cols - 1)) * spanX;
        const [wx, wz] = this.toWorld(sx, sy);
        const t = g.gen.overview(Math.floor(wx), Math.floor(wz));
        const id = tileRegionId(t);
        let list = groups.get(id);
        if (!list) groups.set(id, (list = []));
        list.push([sx, sy]);
      }
    }
    const placed = [];
    c.save();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const [id, pts] of groups) {
      if (pts.length < 2) continue;
      let ax = 0, ay = 0;
      for (const [px, py] of pts) { ax += px; ay += py; }
      ax /= pts.length;
      ay /= pts.length;
      let best = pts[0], bestD = Infinity;
      for (const pt of pts) {
        const d = Math.hypot(pt[0] - ax, pt[1] - ay);
        if (d < bestD) { bestD = d; best = pt; }
      }
      const [lx, ly] = best;
      if (placed.some(([ox, oy]) => Math.abs(lx - ox) < 135 && Math.abs(ly - oy) < 46)) continue;
      placed.push([lx, ly]);

      const active = id === this.hoveredRegion;
      const color = tierHexColor(id);
      const title = (BIOMES[id]?.name ?? id).toUpperCase();
      const band = regionBandText(id);

      c.font = active ? '900 13px Nunito, sans-serif' : '800 12px Nunito, sans-serif';
      c.lineWidth = 4;
      c.strokeStyle = 'rgba(12, 16, 30, 0.92)';
      c.strokeText(title, lx, ly - 8);
      c.fillStyle = active ? '#ffd24a' : '#ffffff';
      c.fillText(title, lx, ly - 8);

      c.font = '800 11px Nunito, sans-serif';
      const bw = c.measureText(band).width + 20;
      c.fillStyle = active ? 'rgba(28, 37, 66, 0.95)' : 'rgba(18, 24, 44, 0.82)';
      c.strokeStyle = active ? '#ffd24a' : color;
      c.lineWidth = active ? 1.8 : 1.2;
      c.beginPath();
      if (c.roundRect) c.roundRect(lx - bw / 2, ly + 1, bw, 18, 9);
      else c.rect(lx - bw / 2, ly + 1, bw, 18);
      c.fill();
      c.stroke();

      c.fillStyle = color;
      c.beginPath();
      c.arc(lx - bw / 2 + 8, ly + 10, 3.2, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = '#e2e8f0';
      c.fillText(band, lx + 4, ly + 10.5);
    }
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
  marker(wx, wz, color, label, diamond = false, priority = false) {
    const [x, y] = this.toScreen(wx, wz), c = this.ctx;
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

  drawMarkers() {
    this.labelBoxes = [];
    const g = this.game, p = g.player;
    this.marker(p.x, p.z, '#ffffff', 'You', false, true);
    for (const v of g.vehicles) this.marker(v.x, v.z, '#ff9a3a', ITEMS[v.kind]?.name ?? 'Vehicle');
    if (p.lost) this.marker(p.lost.x + 0.5, p.lost.z + 0.5, '#ff4a4a', 'Dropped pack');
    // (a job's own mark gives way to the guide's, where the guide is showing the same place)
    const guided = [this.survey, g.guide?.mark].filter((s) => s?.x !== undefined);
    for (const q of g.quests.list) if (q.x !== undefined && !guided.some((s) => s.x === q.x && s.z === q.z)) this.marker(q.x, q.z, q.type === 'hunt' ? '#ff5a3a' : q.type === 'track' ? '#ffd24a' : '#b9e89a', q.type === 'hunt' ? `Lair: ${q.name}` : q.type === 'track' ? 'Trail' : `Parcel for ${q.toName}`, true);
    this.marker(p.spawn.x + 0.5, p.spawn.z + 0.5, '#b9e89a', 'Start');
    const camp = g.story.campPlace();
    if (camp?.seen) this.marker(camp.x, camp.z, '#e8a24a', "Hesper's camp");
    const home = g.wakeCheckpoint();
    if (home.kind !== 'start') this.marker(home.x + 0.5, home.z + 0.5, '#ffd24a', { sleep: 'Bed', camp: 'Campsite', morning: 'Morning camp' }[home.kind]);
    this.marker(g.gen.frostCentre.x, g.gen.frostCentre.z, '#bfe6f5', 'Frozen Wastes');
    this.marker(g.gen.heatCentre.x, g.gen.heatCentre.z, '#ff7a1a', 'Volcanic Lands');
    for (const [id, site] of g.encounters.sites) {
      const k = KEEPER_BY_ID[id];
      if (g.encounters.restored.has(id)) this.marker(site.x, site.z, '#ffd24a', k.site + ' ✓');
      else if (g.encounters.discovered.has(id)) this.marker(site.x, site.z, '#ff6a8a', k.name);
      else this.unknown(site.x, site.z, k.site);
    }
    for (const t of g.territories.marked()) this.marker(t.x, t.z, t.back ? '#8a8a8a' : '#c0392b', t.back ? `${t.name} (returns day ${t.back})` : t.name);
    for (const m of g.twelve.marks()) this.marker(m.x, m.z, m.color, m.label); // the seals of the Twelve
    // a great creature on the march (or about to break loose), and the castle it is making for
    const dis = g.disasters.current, coming = g.disasters.coming;
    if (dis) this.marker(dis.x, dis.z, '#ff2a2a', `Raid: ${dis.name} (${Math.ceil(g.disasters.daysLeft())}d left)`, true);
    // the villages still on its road
    const road = dis ? dis.stops.slice(dis.stop, -1) : coming?.stops?.slice(0, -1) ?? [];
    for (const s of road) this.marker(s.x, s.z, '#ff9a5a', `In its path: ${s.name}`, true);
    if (coming) this.marker(coming.from.x, coming.from.z, '#ff2a2a', `Breaking loose: ${coming.name}`, true);
    const target = dis ?? coming;
    if (target) {
      const castle = dis ? dis.stops.at(-1) : coming;
      this.marker(castle.x, castle.z, '#ff7a3a', `${target.name} marches on ${target.placeName}`, true);
    }
    // villages and castles are named once the map is close enough for them not to crowd each other
    if (this.scale >= 0.25) {
      const reachX = this.width / (2 * this.scale), reachZ = this.height / (2 * this.scale);
      for (const st of g.gen.settlementsNear(this.cx, this.cz, Math.hypot(reachX, reachZ))) {
        if (Math.abs(st.x - this.cx) > reachX || Math.abs(st.z - this.cz) > reachZ) continue;
        this.marker(st.x, st.z, st.kind === 'village' ? '#f2c94c' : '#c9c9d6', st.name);
      }
      // lighthouses, ruined towers and piers, in teal. Those never planned are planned a few a frame,
      // nearest the middle first, so opening the map or panning it over new land never stalls.
      const rx = Math.min(reachX, LABEL_REACH), rz = Math.min(reachZ, LABEL_REACH);
      const marks = g.gen.landmarksIn(this.cx - rx, this.cz - rz, this.cx + rx, this.cz + rz, performance.now() + LABEL_MS);
      if (marks.more) this.dirty = true; // more next frame
      for (const lm of marks) this.marker(lm.x, lm.z, '#5fd0c4', g.gen.restored.has(lm.key) ? lm.name.replace(/ Ruin$/, ' Tower') : lm.name);
    }
    // the job being followed, and the place a job was looked up for: a whole country gets a ring
    const s = this.survey, mark = g.guide?.mark;
    if (mark && mark !== s) this.marker(mark.x, mark.z, mark.color, mark.name, true);
    if (s?.x !== undefined) {
      if (s.area) this.ring(s.x, s.z, s.color ?? '#ffd24a');
      this.marker(s.x, s.z, s.color ?? '#ffd24a', s.name, !!s.note);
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
