import { EXPLORE_CELL } from '../../game/simulation/game.js';
import { KEEPER_BY_ID } from '../../game/settlements/keepers.js';
import { ITEMS } from '../../game/equipment/items.js';
import { teacherById } from '../../game/story/teachers.js';
import { LORE } from '../../game/creatures/mythics.js';
import { BIOMES } from '../../world/terrain/biomes.js';
import { WORLD_LORE } from '../story/world-lore.js';
import { REGION_ORDER, regionBandText, regionOf } from '../../world/geography/regions.js';
import {
  CHUNK_PX, MIN_LEVEL, MAX_LEVEL, DETAIL_LEVEL, chunkTiles, chunkKey, levelFor, clampScale,
  zoomAbout, visibleChunks, sampleChunk, roofTint, floorTint, fitScale, glide,
} from './map-tiles.js';
import { WORLD_HALF_X, WORLD_HALF_Z } from '../../world/geography/region-map.js';
import { RegionOverlay } from './map-regions.js';
import { REGIONS } from '../../world/geography/regions.js';
import { REGION_INDEX, buildRegionHighlightPixels, regionLoreOf, regionPlaceName, tierHexColor, tierLegendEntries, tileRegionId } from './map-tiers.js';
import {
  bossGroundMarks, canShowDungeonMark, canShowWorldStoryMark, formatMarkerInspection, isSpotExplored, pickRenderedMark,
} from '../../game/persistence/map-discovery.js';

const IDLE_REDRAW_MS = 1000; // with nothing else changing, how often the map catches up with what moves on its own
const MERGE_PX = 20; // marks of one kind closer than this on screen are drawn as one, with a count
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
    this.pressedOpen = false; // a press came down on the map since it opened: only then may a right-click mark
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
    this.pending = []; // the marks gathered for this frame (see marker, flushMarkers)
    this.renderedMarks = []; // screen-space hit targets populated during flushMarkers
    this.hoveredMark = null;
    this.selectedMark = null;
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
    this.markerCard = this.buildMarkerCard();
    frame.append(this.card, this.legend, this.regionCard, this.markerCard);
    this.campButton = document.createElement('button');
    this.campButton.type = 'button';
    this.campButton.textContent = 'Campfires';
    this.campButton.setAttribute('aria-controls', 'map-campfires');
    this.campButton.setAttribute('aria-expanded', 'false');
    this.campButton.addEventListener('click', () => this.toggleCampfires());
    this.root.querySelector('#map-close')?.before(this.campButton);
    this.campCard = document.createElement('section');
    this.campCard.id = 'map-campfires';
    this.campCard.className = 'guide-card';
    this.campCard.hidden = true;
    this.campCard.setAttribute('aria-label', 'Campfire fast travel');
    this.campCard.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
    frame.append(this.campCard);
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
    this.pressedOpen = false;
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
    this.toggleCampfires(false);
    this.campOrigin = null;
    this.pointers.clear();
    this.gesture = null;
    this.fling = null;
    this.flight = null;
    this.zoomGoal = null;
    this.hoveredMark = null;
    this.selectedMark = null;
    if (this.markerCard) this.markerCard.hidden = true;
    this.canvas.style.cursor = '';
    this.canvas.classList.remove('dragging');
    this.root.classList.add('hidden');
  }

  showCampfires(campfire) {
    this.show();
    this.campOrigin = campfire;
    this.toggleCampfires(true);
  }

  toggleCampfires(open = this.campCard.hidden) {
    this.campCard.hidden = !open;
    this.campButton.setAttribute('aria-expanded', String(open));
    if (!open) return;
    const title = document.createElement('b');
    title.textContent = 'Fast travel';
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    const from = this.campOrigin;
    const camps = this.game.world.playerCampfires().filter(({ x, z, l }) => !from || x !== from.x || z !== from.z || l !== from.l);
    status.textContent = camps.length ? 'Select a campfire to travel.' : from ? 'Place another campfire to travel there.' : 'Place a campfire to unlock fast travel.';
    this.campCard.replaceChildren(title, status);
    for (const camp of camps) {
      const button = document.createElement('button');
      button.type = 'button';
      const height = this.game.baseAt(camp.x, camp.z, camp.l).toFixed(2);
      button.textContent = `Campfire · X ${camp.x} · Z ${camp.z} · Height ${height}`;
      button.addEventListener('click', () => {
        const problem = this.game.fastTravelToCamp(camp);
        if (problem) status.textContent = problem;
        else this.hide();
      });
      this.campCard.append(button);
    }
    (this.campCard.querySelector('button') ?? this.campButton).focus();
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
    const guideSpot = this.game.guide?.spot ?? null;
    if (this.survey?.followed && this.survey !== guideSpot) {
      this.survey = guideSpot;
      this.showCard(guideSpot?.note ? guideSpot : null);
      this.dirty = true;
    }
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
    // Drawn again only when something has changed: the view (pan, zoom, glide), the mouse, the land found,
    // or the player moving on screen. Hunters, raids and boats move on their own: once a second for them.
    const [px, py] = this.toScreen(this.game.player.x, this.game.player.z);
    if (Math.abs(px - (this.lastPlayerPx ?? px)) >= 1 || Math.abs(py - (this.lastPlayerPy ?? py)) >= 1) this.dirty = true;
    if ((this.game.explored?.size ?? 0) !== this.fogCount) this.dirty = true;
    if (now - this.lastDraw > IDLE_REDRAW_MS) this.dirty = true;
    if (this.keepToWorld()) this.dirty = true;
    if (this.dirty) {
      this.dirty = false;
      this.lastDraw = now;
      [this.lastPlayerPx, this.lastPlayerPy] = this.toScreen(this.game.player.x, this.game.player.z);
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
      else if (e.key === 'Backspace' && (this.selectedMark || this.selectedRid !== null)) {
        if (this.selectedMark) this.selectMark(null);
        else this.selectedRid = null;
        this.dirty = true;
        this.updateInfo();
      }
    });
    c.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      // On Windows the contextmenu comes after the button is let go. A right-click that reads a
      // treasure map opens the map first, so its contextmenu lands here: it must not drop a marker.
      if (!this.pressedOpen) return;
      const [x, y] = this.point(e);
      this.mark(x, y);
    });

    c.addEventListener('pointerdown', (e) => {
      this.pressedOpen = true; // before the button test: the right button's press is what lets its click mark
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
        const hit = pickRenderedMark(this.renderedMarks, p.x, p.y, this.coarse ? 26 : 16);
        if (hit) return this.selectMark(hit);
        if (this.selectedMark) this.selectMark(null);
        return this.selectCountryAt(p.x, p.y);
      }
      if (performance.now() - g.t < 90 && Math.hypot(g.vx, g.vy) > 150) this.fling = { vx: g.vx, vy: g.vy };
    };
    c.addEventListener('pointerup', release);
    c.addEventListener('pointercancel', release);
    c.addEventListener('pointerleave', (e) => {
      if (e.relatedTarget instanceof Node && (this.regionCard.contains(e.relatedTarget) || this.markerCard?.contains(e.relatedTarget))) return;
      if (this.pointers.size) return;
      this.cursor = null;
      this.hoveredMark = null;
      this.canvas.style.cursor = '';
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
    this.hoveredMark = pickRenderedMark(this.renderedMarks, x, y, 15);
    this.canvas.style.cursor = this.hoveredMark ? 'pointer' : '';
    this.dirty = true; // a mark's name shows while the mouse is on it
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
      ['Boss grounds & sites', '#a83b4a', () => this.filters.sites, () => this.toggleFilter('sites', '#map-filter-sites')],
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

  // A click on a region frames it on screen and holds it selected (its glow and its card); a click on it
  // again, or out at sea past the world's rim, lets it go.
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
    this.rcArt = document.createElement('img');
    this.rcArt.className = 'rc-art';
    this.rcArt.alt = '';
    this.rcArt.addEventListener('error', () => { this.rcArt.hidden = true; });
    this.rcLore = document.createElement('p');
    this.rcLore.className = 'rc-lore';
    this.rcRead = document.createElement('button');
    this.rcRead.className = 'chip rc-read';
    this.rcRead.textContent = 'Read in Chronicle';
    this.rcRead.addEventListener('click', () => {
      if (!this.loreRegion) return;
      this.hide();
      this.game.emit('openworldlore', { region: this.loreRegion });
    });
    for (const type of ['pointerdown', 'pointerup', 'wheel', 'dblclick']) card.addEventListener(type, e => e.stopPropagation());
    card.append(this.rcName, this.rcSub, this.rcArt, this.rcTier, this.rcLore, this.rcGuard, this.rcQuest, this.rcRead, this.rcHint);
    return card;
  }

  /**
   * Builds the marker inspection card shown when a player clicks (PC) or taps (mobile) any map marker.
   *
   * How: Creates a `.marker-card` panel with a symbol badge, category pill, close button, title,
   * region/distance meta line, description, optional cluster list for merged marks, and zoom/remove buttons.
   * Why: Mobile players cannot hover and PC players need clear details on merged clusters and boss grounds.
   * Benefits:
   * - Unified, touch-friendly and click-friendly marker inspection across both PC and mobile.
   *
   * @returns {HTMLDivElement} Marker card element.
   */
  buildMarkerCard() {
    const card = document.createElement('div');
    card.className = 'marker-card';
    card.hidden = true;
    const head = document.createElement('div');
    head.className = 'mc-head';
    this.mcBadge = document.createElement('span');
    this.mcBadge.className = 'mc-badge';
    this.mcCat = document.createElement('span');
    this.mcCat.className = 'mc-cat';
    this.mcClose = document.createElement('button');
    this.mcClose.className = 'mc-close';
    this.mcClose.type = 'button';
    this.mcClose.setAttribute('aria-label', 'Close marker details');
    this.mcClose.textContent = '×';
    this.mcClose.addEventListener('click', (e) => {
      e.stopPropagation();
      this.selectMark(null);
    });
    head.append(this.mcBadge, this.mcCat, this.mcClose);
    this.mcTitle = document.createElement('div');
    this.mcTitle.className = 'mc-title';
    this.mcMeta = document.createElement('div');
    this.mcMeta.className = 'mc-meta';
    this.mcFacts = document.createElement('div');
    this.mcFacts.className = 'mc-facts';
    this.mcDetail = document.createElement('p');
    this.mcDetail.className = 'mc-detail';
    this.mcList = document.createElement('ul');
    this.mcList.className = 'mc-list';
    this.mcActions = document.createElement('div');
    this.mcActions.className = 'mc-actions';
    this.mcZoom = document.createElement('button');
    this.mcZoom.className = 'chip';
    this.mcZoom.type = 'button';
    this.mcZoom.textContent = 'Zoom here';
    this.mcZoom.addEventListener('click', (e) => {
      e.stopPropagation();
      const sel = this.selectedMark;
      if (!sel) return;
      const targetScale = clampScale(Math.max(this.scale * 2, 1.5));
      const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.fling = null;
      this.zoomGoal = null;
      if (still) {
        this.cx = sel.wx;
        this.cz = sel.wz;
        this.scale = targetScale;
        this.flight = null;
      } else {
        this.flight = {
          from: { cx: this.cx, cz: this.cz, scale: this.scale },
          to: { cx: sel.wx, cz: sel.wz, scale: targetScale },
          t0: performance.now(),
          ms: 550,
        };
      }
      this.dirty = true;
    });
    this.mcRemove = document.createElement('button');
    this.mcRemove.className = 'chip mc-remove';
    this.mcRemove.type = 'button';
    this.mcRemove.textContent = 'Remove pin';
    this.mcRemove.addEventListener('click', (e) => {
      e.stopPropagation();
      const sel = this.selectedMark;
      if (!sel || sel.customPinIndex === null) return;
      this.game.toggleMarker(sel.wx, sel.wz, 2);
      this.selectMark(null);
    });
    this.mcActions.append(this.mcZoom, this.mcRemove);
    for (const type of ['pointerdown', 'pointerup', 'wheel', 'dblclick']) card.addEventListener(type, (e) => e.stopPropagation());
    card.append(head, this.mcTitle, this.mcMeta, this.mcFacts, this.mcDetail, this.mcList, this.mcActions);
    return card;
  }

  /**
   * Selects or clears an inspected map marker and refreshes the marker detail card.
   *
   * How: Formats `hit` with `formatMarkerInspection()`, toggles off if clicking the same marker again,
   * and updates `this.markerCard` and canvas dirty state.
   * Why: Lets players on both mobile (tap) and PC (click) inspect any mark on the world map.
   * Benefits:
   * - Clean toggle behavior and immediate visual highlight on the map canvas.
   *
   * @param {object | null} hit - Hit entry from `pickRenderedMark`, or null to close.
   */
  selectMark(hit) {
    if (!hit) {
      this.selectedMark = null;
      this.updateMarkerCard();
      this.dirty = true;
      return;
    }
    const info = formatMarkerInspection(hit, this.playerMapSpot(), this.game.gen);
    if (!info) return;
    if (this.selectedMark && Math.hypot(this.selectedMark.wx - info.wx, this.selectedMark.wz - info.wz) < 1 && this.selectedMark.title === info.title) {
      this.selectedMark = null;
    } else {
      this.selectedMark = info;
    }
    this.updateMarkerCard();
    this.dirty = true;
  }

  /**
   * Renders the current `this.selectedMark` details into `.marker-card`.
   *
   * How: Populates title, symbol badge, category, distance/region line, detail text, and (for merged
   * clusters) up to 8 individual items, hiding the card when nothing is selected.
   * Why: Keeps DOM updates isolated to selection changes rather than per-frame redraws.
   * Benefits:
   * - Zero DOM churn while panning or zooming the map.
   */
  updateMarkerCard() {
    if (!this.markerCard) return;
    const info = this.selectedMark;
    if (!info) {
      this.markerCard.hidden = true;
      return;
    }
    this.markerCard.hidden = false;
    this.markerCard.style.borderLeftColor = info.color;
    this.mcBadge.textContent = info.symbol;
    this.mcBadge.style.background = info.color;
    this.mcCat.textContent = info.category;
    this.mcTitle.textContent = info.title;
    this.mcMeta.textContent = [info.regionText, info.distanceText].filter(Boolean).join(' · ');
    this.mcFacts.replaceChildren();
    if (info.facts?.length) {
      this.mcFacts.hidden = false;
      for (const f of info.facts) {
        const chip = document.createElement('span');
        chip.className = 'mc-fact';
        const lbl = document.createElement('small');
        lbl.textContent = f.label;
        const val = document.createElement('b');
        val.textContent = f.value;
        chip.append(lbl, val);
        this.mcFacts.append(chip);
      }
    } else {
      this.mcFacts.hidden = true;
    }
    this.mcDetail.textContent = info.detail;
    this.mcDetail.hidden = !info.detail;
    this.mcList.replaceChildren();
    if (info.items.length > 1) {
      this.mcList.hidden = false;
      for (const item of info.items.slice(0, 8)) {
        const li = document.createElement('li');
        const dot = document.createElement('span');
        dot.className = 'mc-dot';
        dot.style.background = item.color;
        const text = document.createElement('span');
        text.textContent = item.label;
        li.append(dot, text);
        this.mcList.append(li);
      }
      if (info.items.length > 8) {
        const li = document.createElement('li');
        li.textContent = `+${info.items.length - 8} more marks in this area`;
        this.mcList.append(li);
      }
    } else {
      this.mcList.hidden = true;
    }
    this.mcRemove.hidden = info.customPinIndex === null;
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
    const known = !this.showFog || g.journal.places.has(r.tier);
    this.loreRegion = known ? r.tier : null;
    const art = `/chronicle/stories/arc_${r.tier}.jpg`;
    if (this.rcArt.getAttribute('src') !== art) {
      this.rcArt.src = art;
      this.rcArt.hidden = !known;
    } else this.rcArt.hidden = !known;
    this.rcLore.textContent = known ? WORLD_LORE[r.tier] ?? '' : 'Walk this country to uncover its lore.';
    this.rcRead.hidden = !known;
    this.rcSub.textContent = r.sea ? 'Open sea' : `${BIOMES[r.tier]?.name ?? r.tier} · ${REGIONS[r.tier]?.tier ?? ''}`;
    this.rcTier.textContent = `Lv ${r.min}–${r.cap}${danger ? ' · far above your level' : ''}`;
    this.rcTier.style.color = danger ? '#ff7a5c' : color;
    this.rcGuard.textContent = sites.length ? `Sites found: ${seen} / ${sites.length}` : 'No sites known';
    this.rcQuest.textContent = known && g.twelve.told ? regionLoreOf(r.tier).questTie : '';
    if (seal) this.rcQuest.textContent += `${this.rcQuest.textContent ? ' · ' : ''}Guardian: ${found(seal) ? (LORE[seal.id]?.name ?? seal.id) : '???'}`;
    this.rcHint.textContent = this.selectedRid === rid ? 'Selected · click it again or Backspace to clear' : 'Click to zoom to this region';
  }

  /**
   * Updates the bottom info bar with cursor place, hovered region name, viewport span, and controls.
   *
   * How: Resolves the world region via `g.gen.regionAt(x, z)` and checks for settlements under the
   * cursor, displaying the settlement name or the map's named region (e.g., `Dewhaven`) rather than
   * generic biome labels (e.g., `Green Meadow`) while respecting fog-of-war exploration.
   * Why: Eliminates confusing mismatches between the map's named regions (`DEWHAVEN`) and legacy
   * biome names (`Green Meadow`) when hovering explored terrain.
   * Benefits:
   * - Bottom info bar, map labels, and region card all agree on the exact same region name.
   * - Preserves zero-allocation cursor sweeps without planning unvisited landmark squares.
   */
  updateInfo() {
    const g = this.game;
    const route = this.survey && !this.survey.note ? `${this.survey.name} · ${this.survey.distance} tiles away · ` : '';
    let here = '', rid = null;
    if (this.cursor) {
      const [wx, wz] = this.toWorld(...this.cursor), x = Math.floor(wx), z = Math.floor(wz);
      if (this.inWorld(wx, wz)) {
        const reg = g.gen.regionAt(x, z);
        rid = reg.rid;
        // (the overview: a mouse swept over far land must not plan a landmark square at every move)
        if (!this.showFog || g.isExploredAt(x, z)) {
          const t = g.gen.overview(x, z), st = g.gen.settlementAt?.(x, z);
          here = `${st?.name ?? (t.salt ? (reg.sea ? reg.name : 'Sea') : t.water ? 'Water' : reg.name)} · `;
        }
      }
    }
    if (rid !== this.hoverRid) {
      this.hoverRid = rid;
      this.dirty = true;
    }
    this.updateRegionCard(this.selectedRid ?? rid);
    const help = this.coarse
      ? 'Drag to pan · Pinch to zoom · Tap a mark or region'
      : 'Drag Pan · Scroll Zoom · Click Mark or Region · Right-click Pin · L Legend · C Center · Esc Close';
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
    if (!g.explored) return;
    const ox = Math.floor(-WORLD_HALF_X / EXPLORE_CELL), oz = Math.floor(-WORLD_HALF_Z / EXPLORE_CELL);
    const nx = Math.ceil(WORLD_HALF_X / EXPLORE_CELL) - ox, nz = Math.ceil(WORLD_HALF_Z / EXPLORE_CELL) - oz;
    // worked out again only when more of the world has been found
    if (!this.fogCanvas || this.fogCount !== g.explored.size) {
      const canvas = this.fogCanvas ?? document.createElement('canvas');
      canvas.width = nx;
      canvas.height = nz;
      const fc = canvas.getContext('2d'), img = fc.createImageData(nx, nz);
      for (let i = 0; i < nx * nz; i++) {
        img.data[i * 4] = 10; img.data[i * 4 + 1] = 14; img.data[i * 4 + 2] = 28; img.data[i * 4 + 3] = 184;
      }
      for (const key of g.explored) {
        const [sx, sz] = key.split(',').map(Number), px = sx - ox, pz = sz - oz;
        if (px >= 0 && pz >= 0 && px < nx && pz < nz) img.data[(pz * nx + px) * 4 + 3] = 0;
      }
      fc.putImageData(img, 0, 0);
      this.fogCanvas = canvas;
      this.fogCount = g.explored.size;
    }
    const k = this.dpr * this.scale;
    c.save();
    c.setTransform(k, 0, 0, k, this.dpr * (this.width / 2 - this.cx * this.scale), this.dpr * (this.height / 2 - this.cz * this.scale));
    c.imageSmoothingEnabled = false; // blocky, as the regions are
    c.drawImage(this.fogCanvas, ox * EXPLORE_CELL, oz * EXPLORE_CELL, nx * EXPLORE_CELL, nz * EXPLORE_CELL);
    c.restore();
  }

  // The name and level band of every region, over the map (see the comment inside).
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

  // A place to mark: gathered first, then drawn in one pass (see flushMarkers), so marks of a kind that
  // crowd together can be merged into one.
  marker(wx, wz, color, label, diamond = false, priority = false, meta = null) {
    this.pending.push({ unknown: false, wx, wz, color, label, diamond, priority, ...(meta ?? {}) });
  }

  unknown(wx, wz, label, color = '#6f6880', priority = false, meta = null) {
    this.pending.push({ unknown: true, wx, wz, color, label, diamond: false, priority, ...(meta ?? {}) });
  }

  // Draws a soft selection/hover ring behind a marker on screen.
  drawMarkRing(cx, cy, color, selected = false) {
    const c = this.ctx;
    c.save();
    c.strokeStyle = selected ? '#ffd24a' : '#ffffff';
    c.lineWidth = selected ? 2.6 : 1.8;
    c.globalAlpha = selected ? 0.95 : 0.7;
    c.beginPath();
    c.arc(cx, cy, selected ? 14 : 12, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }

  // Draws the marks gathered this frame. A priority mark (you, a job, a city, a raid, the place looked at)
  // always shows, with its name, held at the screen's edge when the place is off it. Any other shows
  // only on screen; marks of one kind within MERGE_PX of each other become one, with how many beside it;
  // and its name shows while hovered or tapped/clicked.
  flushMarkers() {
    const marks = this.pending;
    this.pending = [];
    this.renderedMarks = [];
    const [mx, my] = this.cursor ?? [-1e9, -1e9];
    const near = (x, y, r) => Math.hypot(x - mx, y - my) <= r;
    const isSelected = (list) => !!this.selectedMark && list.some((m) => Math.hypot(m.wx - this.selectedMark.wx, m.wz - this.selectedMark.wz) < 1);
    const groups = [];
    for (const m of marks) {
      const [x, y] = this.toScreen(m.wx, m.wz);
      if (m.priority) continue;
      if (x < -10 || y < -10 || x > this.width + 10 || y > this.height + 10) continue;
      const kind = (m.unknown ? '?' : m.diamond ? '<>' : 'o') + m.color;
      const g = groups.find((o) => o.kind === kind && Math.hypot(o.x - x, o.y - y) < MERGE_PX);
      if (g) g.list.push(m);
      else groups.push({ kind, x, y, list: [m] });
    }
    for (const g of groups) {
      const m = g.list[0];
      const cx = Math.max(10, Math.min(this.width - 10, g.x));
      const cy = Math.max(10, Math.min(this.height - 10, g.y));
      this.renderedMarks.push({ x: cx, y: cy, priority: false, list: g.list });
      const selected = isSelected(g.list);
      const hover = near(cx, cy, 14) || selected;
      if (hover) this.drawMarkRing(cx, cy, m.color, selected);
      const label = g.list.length > 1 ? (hover ? `${m.label} and ${g.list.length - 1} more` : '') : hover ? m.label : '';
      if (m.unknown) this.drawUnknown(m.wx, m.wz, label, m.color, hover, !!m.revealLabel);
      else this.drawMarker(m.wx, m.wz, m.color, label, m.diamond, hover, !!m.revealLabel);
      if (g.list.length > 1) this.countBadge(cx, cy, g.list.length);
    }
    for (const m of marks) {
      if (!m.priority) continue;
      const [x, y] = this.toScreen(m.wx, m.wz);
      const pad = m.unknown ? 10 : 8;
      const cx = Math.max(pad, Math.min(this.width - pad, x));
      const cy = Math.max(pad, Math.min(this.height - pad, y));
      this.renderedMarks.push({ x: cx, y: cy, priority: true, list: [m] });
      const selected = isSelected([m]);
      if (selected || near(cx, cy, 14)) this.drawMarkRing(cx, cy, m.color, selected);
      if (m.unknown) this.drawUnknown(m.wx, m.wz, m.label, m.color, true, !!m.revealLabel);
      else this.drawMarker(m.wx, m.wz, m.color, m.label, m.diamond, true, !!m.revealLabel);
    }
  }

  // How many marks a merged one stands for, in a small round badge at its upper right.
  countBadge(x, y, n) {
    const c = this.ctx, bx = Math.max(10, Math.min(this.width - 10, x)) + 8, by = Math.max(10, Math.min(this.height - 10, y)) - 8;
    c.save();
    c.font = '900 10px Nunito, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const w = Math.max(14, c.measureText(String(n)).width + 8);
    c.fillStyle = '#1b2236';
    c.strokeStyle = '#ffd24a';
    c.lineWidth = 1.4;
    c.beginPath();
    if (c.roundRect) c.roundRect(bx - w / 2, by - 7, w, 14, 7);
    else c.rect(bx - w / 2, by - 7, w, 14);
    c.fill();
    c.stroke();
    c.fillStyle = '#ffd24a';
    c.fillText(String(n), bx, by + 0.5);
    c.restore();
  }

  drawMarker(wx, wz, color, label, diamond = false, priority = false, revealLabel = false) {
    const [x, y] = this.toScreen(wx, wz), c = this.ctx;
    if (!revealLabel && this.hiddenAt(wx, wz)) label = '';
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

  // A place not found yet: a disc with a question mark in it, and its name beside it.
  drawUnknown(wx, wz, label, color = '#6f6880', priority = false, revealLabel = false) {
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
    if (!label || (!revealLabel && this.hiddenAt(wx, wz))) return; // not found yet: the mark shows, the name does not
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
   * Draws world-map markers with gradual discovery, region-gated `?` boss grounds, and rich
   * metadata for both PC and mobile marker inspection.
   *
   * How: Renders player-owned and active story/quest markers immediately, gates world cities,
   * dungeons, fortresses, settlements, and landmarks behind exploration/discovery, and draws all
   * boss grounds (Keepers, Twelve Seals, Great Creature arenas) strictly as `?` pins once their
   * containing region is discovered.
   * Why: Prevents dozens of distant markers from confusing new players at the start of the story
   * while making every visible mark inspectable on both PC and mobile.
   * Benefits:
   * - Clean, progressive world map that grows naturally as the player explores Emberglade.
   * - Unified `?` boss-ground rule across every region.
   */
  drawMarkers() {
    this.labelBoxes = [...(this.regionBoxes ?? [])]; // the region names hold their ground: no place's name is laid over one
    this.pending = [];
    const g = this.game, p = g.player, spot = this.playerMapSpot();
    // (the player is drawn last, over everything: see drawPlayer)
    const [psx, psy] = this.toScreen(spot.x, spot.z);
    this.reserveLabel(psx - 22, psy - 22, 44, 44, true); // room round the arrow: no other name is laid over it
    const activeHunterIds = new Set();
    for (const h of g.mercenaries?.active ?? []) {
      activeHunterIds.add(h.rosterId ?? h.id);
      const color = h.faction === 'guild' ? '#ffb833' : '#ff2e3b';
      const tag = h.faction === 'guild' ? `Guild ${h.guildRank}` : `Merc T${h.tier}`;
      this.marker(h.x, h.z, color, `⚔ ${h.name} (${tag} · Lv ${h.lv})`, true, true, {
        category: 'Pursuer',
        detail: `${tag} hunter pursuing you.`,
        revealLabel: true,
      });
    }
    for (const h of g.mercenaries?.roster ?? []) {
      if (activeHunterIds.has(h.id) || g.mercenaries.defeated.has(h.id) || !g.mercenaries.isDiscovered(h.id)) continue;
      this.marker(h.x, h.z, '#d99a4a', `${h.shortName} (Lv ${h.lv} · ${h.activity ?? 'Roaming'})`, false, false, {
        category: 'Hunter',
        detail: `Discovered ${h.faction === 'guild' ? 'Guild enforcer' : 'mercenary'} (Lv ${h.lv}).`,
        revealLabel: true,
      });
    }
    for (const v of g.vehicles) {
      this.marker(v.x, v.z, '#ff9a3a', ITEMS[v.kind]?.name ?? 'Vehicle', false, false, {
        category: 'Vehicle',
        detail: 'Your parked vehicle.',
        revealLabel: true,
      });
    }
    if (p.lost) {
      this.marker(p.lost.x + 0.5, p.lost.z + 0.5, '#ff4a4a', 'Dropped pack', true, true, {
        category: 'Dropped Pack',
        detail: 'Walk here to recover your dropped items.',
        revealLabel: true,
      });
    }
    // (a job's own mark gives way to the guide's, where the guide is showing the same place)
    const guided = [this.survey, g.guide?.mark].filter((s) => s?.x !== undefined);
    if (this.filters.quests) {
      for (const q of g.quests.list) {
        if (q.x !== undefined && !guided.some((s) => s.x === q.x && s.z === q.z)) {
          this.marker(
            q.x,
            q.z,
            q.type === 'hunt' ? '#ff5a3a' : q.type === 'track' ? '#ffd24a' : '#b9e89a',
            q.type === 'hunt' ? `Lair: ${q.name}` : q.type === 'track' ? 'Trail' : `Parcel for ${q.toName}`,
            true,
            true,
            { category: 'Active Quest', detail: q.note || 'Active Guild contract target.', revealLabel: true },
          );
        }
      }
    }
    this.marker(p.spawn.x + 0.5, p.spawn.z + 0.5, '#b9e89a', 'Start', false, false, {
      category: 'Camp',
      detail: 'Where your journey began.',
      revealLabel: true,
    });
    const camp = g.story.campPlace();
    if (camp?.seen) {
      this.marker(camp.x, camp.z, '#e8a24a', "Hesper's camp", false, false, {
        category: 'Story Camp',
        detail: "Hesper's watchfire. Speak with Hesper to advance the story.",
        revealLabel: true,
      });
    }
    // 4 outlying Dewhaven ward totems (shown once Hesper is met during Dewhaven stages or once lit)
    const activeTotemId = g.story?.activeTotemTarget?.()?.id ?? null;
    for (const t of g.gen?.dewhavenTotems ?? []) {
      const lit = g.story?.totemsLit?.includes(t.id);
      const active = activeTotemId === t.id;
      if (!lit && !active && (g.story?.day ?? 0) < 2) continue;
      if (t.id === 'totem_4' && g.story?.duskmawHunt && !g.story.dewhavenBossSlain) {
        this.marker(t.x + 0.5, t.z + 0.5, '#d96bff', 'Duskmaw · Lv 65', true, true, {
          category: 'The Duskhollow Hunt', detail: 'Hunt Duskmaw near the Duskhollow stones.', revealLabel: true,
        });
      } else if (lit) {
        this.marker(t.x + 0.5, t.z + 0.5, '#78e8d8', `✦ ${t.name} ✓`, true, false, {
          category: 'Dewhaven Ward',
          detail: 'Restored ward totem protecting Dewhaven.',
          revealLabel: true,
        });
      } else if (active) {
        this.marker(t.x + 0.5, t.z + 0.5, '#ffd24a', `◈ ${t.name}`, true, true, {
          category: 'Dewhaven Ward',
          detail: 'Cold Dewhaven ward totem. Restore it for Hesper.',
          revealLabel: true,
        });
      }
    }
    const begin = g.gen?.beginningCity;
    if (begin && isSpotExplored(g, begin.x, begin.z, this.showFog)) {
      this.marker(begin.x, begin.z, '#78e87c', '✦ City of Beginning', true, true, {
        category: 'City',
        detail: 'Starter sanctuary city with shops, Guild hall, and trainers.',
        revealLabel: true,
      });
    }
    const exile = g.gen?.exileCity;
    if (exile && (isSpotExplored(g, exile.x, exile.z, this.showFog) || (g.law?.bountyLevel ?? 0) > 0)) {
      this.marker(exile.x, exile.z, '#5ce1e6', '★ Great Exile Pardon City of Velaris', true, true, {
        category: 'Sanctuary City',
        detail: 'Safe haven for outlaws. Pay bounties or trade under the peace ward.',
        revealLabel: true,
      });
    }
    const colosseum = g.gen?.colosseum;
    if (colosseum && isSpotExplored(g, colosseum.x, colosseum.z, this.showFog)) {
      this.marker(colosseum.x, colosseum.z, '#e8c26a', `⚔ ${colosseum.name} · ${g.colosseum?.rankName ?? 'Sand'} rank`, true, true, {
        category: 'Arena',
        detail: 'Challenge gladiators and climb Colosseum ranks.',
        revealLabel: true,
      });
    }
    for (const site of g.gen?.hermitages ?? []) {
      const teacher = teacherById(site.teacherId);
      if (isSpotExplored(g, site.x, site.z, this.showFog) && ((g.progress?.level ?? 1) >= (teacher?.minLevel ?? Infinity) || Math.hypot(site.x - p.x, site.z - p.z) <= 60)) {
        this.marker(site.x, site.z, '#d9b45f', `☯ ${teacher?.name ?? 'Path Teacher'} · Hermitage`, true, true, {
          category: 'Hermitage',
          detail: 'Master hermitage. Train to unlock path techniques.',
          revealLabel: true,
        });
      }
    }
    const home = g.wakeCheckpoint();
    if (home.kind !== 'start') {
      const homeName = { sleep: 'Bed', camp: 'Campsite', morning: 'Morning camp' }[home.kind];
      this.marker(home.x + 0.5, home.z + 0.5, '#ffd24a', homeName, false, false, {
        category: 'Checkpoint',
        detail: 'Your current wake-up checkpoint.',
        revealLabel: true,
      });
    }
    if (this.filters.sites) {
      if (isSpotExplored(g, g.gen.frostCentre.x, g.gen.frostCentre.z, this.showFog)) {
        this.marker(g.gen.frostCentre.x, g.gen.frostCentre.z, '#bfe6f5', BIOMES.winter.name, false, false, {
          category: 'Harsh Region',
          detail: 'Heart of the Frozen Wastes. Bring cold protection.',
        });
      }
      if (isSpotExplored(g, g.gen.heatCentre.x, g.gen.heatCentre.z, this.showFog)) {
        this.marker(g.gen.heatCentre.x, g.gen.heatCentre.z, '#ff7a1a', BIOMES.volcano.name, false, false, {
          category: 'Harsh Region',
          detail: 'Heart of the Volcano. Bring heat protection.',
        });
      }
      // All boss grounds (Keepers, Twelve Seals, Great Creature arenas): always `?`, shown once region is discovered
      const bosses = bossGroundMarks(g, {
        showFog: this.showFog,
        boxes: this.overlay().geo.box,
        deadline: performance.now() + 2.5,
      });
      if (bosses.more) this.dirty = true;
      for (const b of bosses.list) {
        this.unknown(b.wx, b.wz, b.label, b.color, b.priority, {
          category: b.category,
          detail: b.detail,
          revealLabel: true,
        });
      }
    }
    // Dungeons: revealed gradually once explored or discovered (no continental clutter at game start)
    if (this.filters.dungeons && g.dungeons) {
      const rx = this.width / (2 * this.scale), rz = this.height / (2 * this.scale);
      const dReach = this.scale >= 0.22 ? Math.min(Math.hypot(rx, rz), 3200) : 0;
      for (const m of g.dungeons.marks(this.cx, this.cz, dReach)) {
        if (!canShowDungeonMark(g, m, this.showFog)) continue;
        if (m.kind === 'regional' && (Math.abs(m.x - this.cx) > rx + 40 || Math.abs(m.z - this.cz) > rz + 40)) continue;
        const dg = g.dungeons.byKey(m.key);
        const best = g.dungeons.bestFloor?.[m.key] ?? 0;
        const clears = g.dungeons.clears?.[m.key] ?? 0;
        const detail = m.kind === 'calamity'
          ? 'High-level Calamity Dungeon. Enter on foot to descend cave floors and fight floor bosses.'
          : m.kind === 'uncharted'
            ? 'Uncharted dungeon. Report it to the Adventurers\' Guild for a discovery bonus.'
            : 'Walkable 3D cave dungeon. Descend floors to mine silver/gold ore and claim exclusive weapons.';
        const facts = [
          ...(dg ? [{ label: 'Floors', value: `${dg.totalFloors}F` }, { label: 'Entry', value: `Lv ${dg.minLevel ?? 1}+` }] : []),
          { label: 'Progress', value: clears > 0 ? `Cleared ×${clears}` : best > 0 ? `Floor ${best}` : 'Not entered' },
        ];
        this.marker(m.x, m.z, m.color, m.label, !!m.diamond, !!m.priority, {
          category: m.kind === 'calamity' ? 'Calamity Dungeon' : 'Dungeon',
          detail,
          facts,
          revealLabel: true,
        });
      }
    }
    // Fortresses & World Story Quests: tracked quest always shows; other sites appear once discovered/explored
    if ((this.filters.quests || this.filters.sites) && g.worldStory) {
      const rx = this.width / (2 * this.scale), rz = this.height / (2 * this.scale);
      for (const m of g.worldStory.mapMarks(this.scale, this.cx, this.cz, rx, rz)) {
        if (!canShowWorldStoryMark(g, m, this.showFog)) continue;
        const isFort = m.kind === 'fortress';
        const liberated = isFort && g.worldStory.liberated.has(m.key);
        this.marker(m.x, m.z, m.color, m.label, !!m.diamond, !!m.priority, {
          category: isFort ? 'Raid Fortress' : 'Story Quest',
          detail: isFort
            ? (liberated ? 'Fortress liberated. Garrison cleared.' : 'Enemy fortress. Defeat the garrison and Warlord Captain to claim the banner.')
            : 'Active World Chronicles objective.',
          facts: isFort ? [{ label: 'Status', value: liberated ? 'Liberated ✓' : 'Hostile' }] : [{ label: 'Status', value: m.tracked ? 'Tracked' : 'Open' }],
          revealLabel: true,
        });
      }
    }
    // a great creature on the march (or about to break loose), and the castle it is making for
    const dis = g.disasters.current, coming = g.disasters.coming;
    if (dis) {
      this.marker(dis.x, dis.z, '#ff2a2a', `Raid: ${dis.name} (${Math.ceil(g.disasters.daysLeft())}d left)`, true, true, {
        category: 'Disaster Raid',
        detail: 'Great creature marching across the land. Intercept it before it reaches the castle.',
        revealLabel: true,
      });
    }
    // the villages still on its road
    const road = dis ? dis.stops.slice(dis.stop, -1) : coming?.stops?.slice(0, -1) ?? [];
    for (const s of road) {
      this.marker(s.x, s.z, '#ff9a5a', `In its path: ${s.name}`, true, false, {
        category: 'Raid Path',
        detail: 'Settlement in the marching boss\'s path.',
        revealLabel: true,
      });
    }
    if (coming) {
      this.marker(coming.from.x, coming.from.z, '#ff2a2a', `Breaking loose: ${coming.name}`, true, false, {
        category: 'Disaster Warning',
        detail: 'Boss stirring in its territory.',
        revealLabel: true,
      });
    }
    const target = dis ?? coming;
    if (target) {
      const castle = dis ? dis.stops.at(-1) : coming;
      this.marker(castle.x, castle.z, '#ff7a3a', `${target.name} marches on ${target.placeName}`, true, false, {
        category: 'Raid Target',
        detail: 'Target castle under threat.',
        revealLabel: true,
      });
    }
    // Settlements & regional contracts: only show once explored (no unexplored `?` spam)
    const reachX = this.width / (2 * this.scale), reachZ = this.height / (2 * this.scale);
    const queryReach = Math.min(Math.hypot(reachX, reachZ), 9000);
    const seenSectors = new Set();
    const sectorSize = this.scale < 0.25 ? 4200 : 0;
    if (this.filters.quests || this.filters.towns) {
      const settlements = g.gen.settlementsNear(this.cx, this.cz, queryReach)
        .sort((a, b) => a.key.localeCompare(b.key));
      for (const st of settlements) {
        if (Math.abs(st.x - this.cx) > reachX || Math.abs(st.z - this.cz) > reachZ) continue;
        const explored = isSpotExplored(g, st.x, st.z, this.showFog);
        if (!explored) continue;
        if (sectorSize) {
          if (!this.filters.quests || seenSectors.size >= 8) continue;
          const sk = `${Math.floor(st.x / sectorSize)},${Math.floor(st.z / sectorSize)}`;
          if (seenSectors.has(sk)) continue;
          seenSectors.add(sk);
          this.marker(st.x, st.z, '#ffd24a', `! ${st.name}`, true, false, {
            category: 'Settlement',
            detail: 'Discovered settlement with local work and trade.',
            revealLabel: true,
          });
        } else if (this.filters.towns) {
          this.marker(st.x, st.z, st.kind === 'village' ? '#f2c94c' : '#c9c9d6', st.name, false, false, {
            category: st.kind === 'castle' ? 'Castle' : 'Village',
            detail: st.kind === 'castle' ? 'Fortified castle and garrison.' : 'Village with traders and villagers.',
            revealLabel: true,
          });
        }
      }
    }
    if (this.filters.towns && this.scale >= 0.25) {
      // lighthouses, ruined houses and piers, in teal. Those never planned are planned a few a frame,
      // nearest the middle first, so opening the map or panning it over new land never stalls.
      const rx = Math.min(reachX, LABEL_REACH), rz = Math.min(reachZ, LABEL_REACH);
      const marks = g.gen.landmarksIn(this.cx - rx, this.cz - rz, this.cx + rx, this.cz + rz, performance.now() + LABEL_MS);
      if (marks.more) this.dirty = true; // more next frame
      for (const lm of marks) {
        if (!isSpotExplored(g, lm.x, lm.z, this.showFog)) continue;
        const restored = g.gen.restored.has(lm.key);
        const lmInfo = {
          wreck: ['Shipwreck', 'Beached shipwreck along the coast. Search the hull for salvage and chests.'],
          lighthouse: ['Lighthouse', 'Coastal stone beacon with a safe keeper\'s bed and treasure chest at the top.'],
          ruin: [restored ? 'Restored House' : 'Ruined House', restored ? 'Restored shelter with a lit hearth and safe rest.' : 'Ruined stone house. Repair it to build a safe hearth and clear nearby fog.'],
          cottage: ['Cottage', 'Lone woodland cottage offering shelter and supplies.'],
          pier: ['Pier', 'Wooden sea dock. Good spot to launch a boat or fish.'],
          port: ['Harbour Port', 'Coastal dock with a slipway for boats and ships.'],
        }[lm.kind] ?? ['Landmark', 'Discovered world landmark.'];
        this.marker(lm.x, lm.z, '#5fd0c4', restored ? lm.name.replace(/ Ruin$/, ' House') : lm.name, false, false, {
          category: 'Landmark',
          detail: lmInfo[1],
          facts: [
            { label: 'Type', value: lmInfo[0] },
            { label: 'Status', value: restored ? 'Restored ✓' : 'Discovered' },
          ],
          revealLabel: true,
        });
      }
    }
    // the job being followed, and the place a job was looked up for: a whole country gets a ring
    const s = this.survey, mark = g.guide?.mark;
    if (mark && mark !== s) {
      this.marker(mark.x, mark.z, mark.color, mark.name, true, true, {
        category: 'Guided Objective',
        detail: mark.note || 'Your active guided objective.',
        revealLabel: true,
      });
    }
    if (s?.x !== undefined) {
      if (s.area) this.ring(s.x, s.z, s.color ?? '#ffd24a');
      this.marker(s.x, s.z, s.color ?? '#ffd24a', s.name, !!s.note, true, {
        category: 'Guided Objective',
        detail: s.note || 'Marked location.',
        revealLabel: true,
      });
    }
    g.markers.forEach((m, i) => {
      if (s?.x === m.x && s.z === m.z) return; // the place being looked at, named already
      this.marker(m.x, m.z, m.color, m.treasure ? 'Buried treasure' : 'Marker ' + (i + 1), true, false, {
        category: m.treasure ? 'Treasure' : 'Custom Pin',
        detail: m.treasure ? 'Dig here to unearth buried treasure.' : 'Your custom map pin.',
        revealLabel: true,
        customPinIndex: m.treasure ? null : i,
      });
    });
    // the first place to find in Exploration, drawn over every other name so it is never hidden
    if (camp && !camp.seen) {
      this.unknown(camp.x, camp.z, "Hesper's camp", '#c9771f', true, {
        category: 'Story Clue',
        detail: "Search this area to find Hesper's camp.",
        revealLabel: true,
      });
    }
    this.flushMarkers();
    this.drawPlayer(spot);
  }

  // The player: a big arrow pointing the way the character faces, with a glow round it and a faint cone
  // of where they are heading, held at the screen's edge when they are off it.
  drawPlayer(spot) {
    const c = this.ctx, [sx, sy] = this.toScreen(spot.x, spot.z);
    const x = Math.max(18, Math.min(this.width - 18, sx)), y = Math.max(18, Math.min(this.height - 18, sy));
    const turn = Math.atan2(Math.cos(this.facing), Math.sin(this.facing)) + Math.PI / 2; // as the minimap turns its arrow
    c.save();
    c.translate(x, y);
    // the glow: a soft ring the eye finds at once
    const glow = c.createRadialGradient(0, 0, 4, 0, 0, 24);
    glow.addColorStop(0, 'rgba(255, 214, 90, 0.55)');
    glow.addColorStop(1, 'rgba(255, 214, 90, 0)');
    c.fillStyle = glow;
    c.beginPath();
    c.arc(0, 0, 24, 0, Math.PI * 2);
    c.fill();
    c.rotate(turn);
    // the heading: a faint cone ahead
    const cone = c.createLinearGradient(0, -4, 0, -46);
    cone.addColorStop(0, 'rgba(255, 236, 170, 0.45)');
    cone.addColorStop(1, 'rgba(255, 236, 170, 0)');
    c.fillStyle = cone;
    c.beginPath();
    c.moveTo(0, -4);
    c.lineTo(15, -46);
    c.lineTo(-15, -46);
    c.closePath();
    c.fill();
    // the arrow: gold, rimmed in white over a dark outline so it stands out on any ground
    const arrow = () => {
      c.beginPath();
      c.moveTo(0, -17);
      c.lineTo(11.5, 12);
      c.lineTo(0, 6);
      c.lineTo(-11.5, 12);
      c.closePath();
    };
    c.lineJoin = 'round';
    arrow();
    c.strokeStyle = 'rgba(12, 16, 30, 0.95)';
    c.lineWidth = 6;
    c.stroke();
    c.strokeStyle = '#ffffff';
    c.lineWidth = 3;
    c.stroke();
    c.fillStyle = '#ffc93c';
    c.fill();
    c.restore();
    // the name, beside it
    c.save();
    c.font = '900 13px Nunito, sans-serif';
    c.textBaseline = 'middle';
    const left = x + 22 + c.measureText(spot.label).width > this.width;
    c.textAlign = left ? 'right' : 'left';
    const lx = left ? x - 22 : x + 22;
    c.lineWidth = 4;
    c.strokeStyle = BG;
    c.strokeText(spot.label, lx, y);
    c.fillStyle = '#ffe9a8';
    c.fillText(spot.label, lx, y);
    c.restore();
  }
}

// Pixels a cached chunk holds: its terrain, optional tier overlay, and the full-size picture of a close-up chunk.
const weight = (rec) => rec.n * rec.n * (rec.tierCanvas ? 2 : 1) + (rec.level >= DETAIL_LEVEL ? CHUNK_PX * CHUNK_PX : 0);
