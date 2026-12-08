import { ITEMS, ARMOR_SLOTS, armourBlock } from '../../game/equipment/items.js';
import { RECIPES, ingredients } from '../../game/equipment/crafting.js';
import { Inventory } from '../../game/equipment/inventory.js';
import { HOTBAR, VEHICLES } from '../../game/simulation/game.js';
import { renderSlot, tipFor, waterGauge } from '../hud/hud.js';
import { refreshTip } from '../hud/tooltip.js';
import { iconURL } from './icons.js';
import { ENHANCEMENTS, fits } from '../../game/equipment/enhance.js';
import { OUTFITS } from '../../game/equipment/outfits.js';
import { unlockRuleOf } from '../../game/progression/unlocks.js';
import { touchDrag } from '../controls/dragswap.js';
import { equipSetView, gearRepairView, gearUpgradeView, outfitRecipeView, sortClothing, wornView, armorSetGroups, ARMOR_TIER_BANDS, armorTierBand } from '../equipment/gear-view.js';
import { WEAPON_CLASSES, weaponCatalogueGroups, weaponSourceBadges, armorSetSourceLine, tierPieceHuntInfo } from '../equipment/weapon-view.js';
import { isWeaponItem } from '../../game/equipment/weapons.js';
import { setView } from '../equipment/set-view.js';
import { setOf, PART_PIECES } from '../../game/equipment/sets.js';
import { badgeURL } from '../equipment/set-badges.js';
import { OBJECTS, keepsLeftovers } from '../../world/features/objects.js';
import { CLASSES } from '../../game/progression/classes.js';
import { MAX_LEVEL, xpToNext } from '../../game/progression/progress.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
const range = (n, from = 0) => Array.from({ length: n }, (_, i) => i + from);
const icon = (id, cls = '') => {
  const img = el('img', cls);
  img.src = iconURL(id);

  img.draggable = false;
  return img;
};
// An element that shows the item's card when the mouse rests on it.
const withTip = (e, id) => {
  e.tip = tipFor({ id });
  e.classList.add('has-tip');
  return e;
};

const DISSOLVE_SPARKS = [
  [-20, -24, 0], [18, -26, 30], [-26, -4, 40], [25, -6, 20],
  [-16, 18, 60], [16, 16, 50], [0, -30, 15], [4, 22, 70],
];

/**
 * Plays a floating dissolve animation at the discard slot's screen position when an item is trashed.
 *
 * How: Measures `targetEl.getBoundingClientRect()` before the inventory card re-renders, mounts a
 * `position: fixed` `.discard-dissolve` overlay onto `document.body` containing the item's icon,
 * a pulsing dissolve ring, and 8 ember/ash spark particles, then removes the overlay after 560ms.
 * Why: Discarding emits `'inv'` and immediately replaces `.card.inventory`'s DOM; mounting the
 * effect on `document.body` keeps the dissolve animation smooth and uninterrupted.
 * Benefits:
 * - Immediate, unmistakable tactile feedback when dragging or clicking an item into discard.
 * - Zero DOM leaks via guaranteed timeout cleanup and reduced-motion friendly CSS.
 *
 * @param {HTMLElement|null} targetEl - The `.slot.trash` element where the item was discarded.
 * @param {Object|null} item - Discarded item stack `{ id, n }`.
 */
export function playDiscardDissolve(targetEl, item) {
  if (!targetEl || !item || typeof document === 'undefined' || !document.body) return;
  const rect = targetEl.getBoundingClientRect?.();
  if (!rect || (!rect.width && !rect.height)) return;
  const fx = el('div', 'discard-dissolve');
  fx.style.left = `${rect.left + rect.width / 2}px`;
  fx.style.top = `${rect.top + rect.height / 2}px`;
  fx.append(el('span', 'dissolve-ring'), icon(item.id, 'dissolve-icon'));
  for (const [dx, dy, delay] of DISSOLVE_SPARKS) {
    const spark = el('span', 'dissolve-spark');
    spark.style.setProperty('--dx', `${dx}px`);
    spark.style.setProperty('--dy', `${dy}px`);
    spark.style.setProperty('--delay', `${delay}ms`);
    fx.append(spark);
  }
  document.body.append(fx);
  setTimeout(() => fx.remove?.(), 560);
}

// Which tab a recipe sits under.
const VEHICLE_PARTS = ['wheel', 'axle', 'engine', 'steering_wheel', 'seat', 'sail', 'rudder', 'oar', 'ballast_tank', 'viewport', 'propeller',
  'handlebars', 'car_body', 'big_wheel', 'tracks', 'armor_plate', 'turret', 'cannon', 'landing_gear', 'wing', 'flight_controls', 'fuel_tank',
  'rotor', 'landing_skids'];
const VEHICLE_SUPPLIES = ['empty_canister', 'fuel_canister', 'repair_kit']; // listed under Vehicles, after the builds
/**
 * Canonical set of crafting stations, camp utilities, and storage/light fixtures
 * separated out of the structural `Building` tab into the dedicated `Stations` tab.
 *
 * How: Matches recipe output ids for interactive camp/homestead utilities (`workbench`,
 * `campfire`, `chart_table`, `bed`, `chest`, `cabinet`, `irrigator`, `lantern`, `lamp`)
 * before structural `place` / `floor` / `roof` checks run in `categoryOf()`.
 * Why: Keeps core survival stations immediately discoverable without scrolling past dozens
 * of castle roof courses, walls, floors, and architectural pieces.
 * Benefits:
 * - Zero-scroll access to Workbench, Campfire, Bed, Chest, and utility stations.
 * - Keeps structural building blocks clean and focused under `Building`.
 */
const STATIONS = new Set([
  'workbench', 'campfire', 'chart_table', 'bed', 'chest', 'cabinet',
  'irrigator', 'lantern', 'lamp',
]);
const recipeFor = (id) => RECIPES.find((r) => r.out === id);
/**
 * Resolves the crafting menu tab identifier for a given recipe.
 *
 * How: Inspects the recipe output item definition (`ITEMS[r.out]`) in priority order so
 * vehicle items/parts go to `vehicles`, wearable bags (`def.bag` / `armor: 'back'`) go to
 * `bags`, protective armor goes to `armor`, cosmetic outfits go to `clothing`, crafting/camp
 * stations (`STATIONS`) go to `stations`, and remaining items route to `build`, `weapons`,
 * `tools`, `food`, or `materials`.
 * Why: Separating `stations` from `build` and `bags` from `armor` prevents core survival
 * stations from being buried under architectural blocks and keeps inventory-expanding packs
 * in their own clean tab apart from 6-piece protective armor sets.
 * Benefits:
 * - Players can craft Workbench, Campfire, Bed, and Chest immediately under `Stations`.
 * - Players can compare and upgrade bags directly in `Bags` without scrolling past armor sets.
 * - Keeps `categoryOf` pure and testable outside the browser DOM.
 *
 * @param {Object} r - Recipe object from `RECIPES`.
 * @returns {string} Crafting tab id (`'vehicles' | 'bags' | 'armor' | 'clothing' | 'stations' | 'build' | 'weapons' | 'tools' | 'food' | 'materials'`).
 */
export const categoryOf = (r) => {
  const def = ITEMS[r.out];
  if (def.vehicle || def.glide || VEHICLE_PARTS.includes(r.out) || VEHICLE_SUPPLIES.includes(r.out)) return 'vehicles';
  if (def.bag || def.armor === 'back') return 'bags';
  if (def.armor) return 'armor';
  if (def.outfit) return 'clothing';
  if (STATIONS.has(r.out)) return 'stations';
  if (def.place || def.buildingBlock || def.floor || def.roof) return 'build';
  if (def.weapon || def.ranged || def.arrow || def.magic) return 'weapons';
  if (def.tool || def.flask || def.vehicle || def.glide || def.light) return 'tools';
  if (def.food) return 'food';
  return 'materials';
};
export const TABS = [
  ['all', 'All'],
  ['tools', 'Tools'],
  ['weapons', 'Weapons'],
  ['materials', 'Materials'],
  ['ore', 'Ore'],
  ['stations', 'Stations'],
  ['build', 'Building'],
  ['vehicles', 'Vehicles'],
  ['armor', 'Armor'],
  ['bags', 'Bags'],
  ['clothing', 'Clothing'],
  ['food', 'Food'],
  ['enhance', 'Enhance'],
];

/**
 * Raw mined blocks: ores, smelted bars, gems, and stone. These have no crafting
 * recipe of their own (they come out of the ground) so they get a dedicated Ore
 * tab where dev mode can hand them out with Take.
 */
const ORE_ITEMS = new Set([
  'stone', 'coal', 'copper_ore', 'copper_bar', 'iron_ore', 'iron_bar',
  'silver_ore', 'silver_bar', 'gold_ore', 'gold_bar', 'diamond',
  'starmetal_ore', 'starmetal_bar', 'crystal', 'rimeglass', 'emberglass',
]);

/**
 * Scrolls a strip of chips the least distance that brings one chip fully into view.
 *
 * @param {HTMLElement} strip - The scrolling strip (a row or a column of chips).
 * @param {HTMLElement|null} chip - The chip to show.
 * @param {number} [clear=24] - Room to keep after the chip, so the strip's faded end does not cover it.
 */
export function keepInView(strip, chip, clear = 24) {
  if (!chip) return;
  const left = chip.offsetLeft - strip.offsetLeft, top = chip.offsetTop - strip.offsetTop;
  if (left < strip.scrollLeft) strip.scrollLeft = left;
  else if (left + chip.offsetWidth + clear > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = left + chip.offsetWidth + clear - strip.clientWidth;
  if (top < strip.scrollTop) strip.scrollTop = top;
  else if (top + chip.offsetHeight + clear > strip.scrollTop + strip.clientHeight) strip.scrollTop = top + chip.offsetHeight + clear - strip.clientHeight;
}

/** True on a touch screen (a phone or a tablet), where the panel is one window with two tabs. */
// A number short enough for a small tile: 1,240 · 12.3k · 240k · 1.2M.
const short = (n) => {
  const v = Number(n) || 0, a = Math.abs(v);
  if (a >= 1e6) return `${(v / 1e6).toFixed(a >= 1e7 ? 0 : 1)}M`;
  if (a >= 1e5) return `${Math.round(v / 1e3)}k`;
  if (a >= 1e4) return `${(v / 1e3).toFixed(1)}k`;
  return (a >= 100 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('en-GB');
};

const phoneLayout = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

// Two cards side by side: the inventory on the left, crafting on the right.
// Items are moved by picking a stack up onto the cursor and putting it down.
export class Panels {
  constructor(game) {
    this.game = game;
    this.root = $('panel');
    this.cursorEl = $('cursor');
    this.chest = null; // Inventory view over the open chest's items
    this.hover = null; // inventory slot index under the mouse
    this.tab = 'all';
    this.view = 'pack'; // a phone shows one of these beside the character: 'pack' or 'craft'
    this.weaponClass = 'all';
    this.armorTier = 'all'; // the Armor tab's tier band (ARMOR_TIER_BANDS), or 'all'
    this.onlyReady = false; // "only show what I can make"
    this.openGroups = new Set(); // vehicles whose parts are unfolded on the Vehicles tab
    const follow = (e) => {
      this.cursorEl.style.left = e.clientX + 'px';
      this.cursorEl.style.top = e.clientY + 'px';
    };
    addEventListener('mousemove', follow);
    addEventListener('mousedown', follow, true);
    addEventListener('resize', () => this.fit());
  }

  get open() { return !this.root.classList.contains('hidden'); }

  /**
   * Opens the panel.
   *
   * @param {{x: number, z: number, l?: number}|null} [chestPos=null] - The chest, cabinet or dropped pack to open with the pack.
   * @param {'pack'|'craft'|null} [view=null] - On a phone, the side to show. `null` keeps the last one. A chest always shows the pack.
   * @param {{x: number, z: number, l: number|string}|null} [campfire=null] - The player-built campfire used to open crafting.
   */
  show(chestPos = null, view = null, campfire = null) {
    const obj = chestPos && this.game.world.getAt(chestPos.x, chestPos.z, chestPos.l ?? 0);
    const leftovers = keepsLeftovers(obj); // a hoard that did not all fit
    this.chest = obj?.t === 'chest' || obj?.t === 'cabinet' || obj?.t === 'lostbag' || leftovers ? new Inventory(0, obj.items) : null;
    this.chestPos = this.chest ? chestPos : null;
    this.campfire = campfire;
    this.chestTitle = leftovers ? OBJECTS[obj.t].name : this.chest?.slots.length > 18 ? 'Your dropped pack' : 'Chest';
    if (this.chest) this.view = 'pack';
    else if (view) this.view = view;
    this.root.classList.remove('hidden');
    this.render();
    if (campfire) this.root.querySelector('.camp-travel')?.focus();
    // the bars on the phone's character card follow the fight while the panel is open
    clearInterval(this.charTimer);
    this.charTimer = setInterval(() => (this.open && this.phone ? this.refreshCharacter() : null), 400);
    this.charTimer?.unref?.();
  }

  hide() {
    clearInterval(this.charTimer);
    this.root.classList.add('hidden');
    this.chest = null;
    this.campfire = null;
    this.hover = null;
    this.game.clearGrid();
    this.renderCursor();
    refreshTip();
  }

  toggle() {
    if (this.open) this.hide();
    else this.show();
  }

  renderCursor() {
    const c = this.open ? this.game.cursor : null;
    this.cursorEl.classList.toggle('hidden', !c);
    if (c) renderSlot(this.cursorEl, c);
  }

  /**
   * Builds a 9-column item slot grid backed by an `Inventory` instance.
   *
   * How: Renders each requested slot index with icon/count/water-gauge, binds mouse click/shift-click
   * handlers for pick-up/split/equip/transfer, and attaches `touchDrag` (passing `scrollable` so
   * scrollable bag/chest grids allow immediate native vertical touch scrolling while non-scrollable
   * hotbar rows keep instant drag-to-swap).
   * Why: Sharing one grid builder keeps chest, storage, and hotbar slots consistent while letting
   * touch gestures behave naturally inside scrollable vs. pinned regions.
   * Benefits:
   * - Fixes touch drag callbacks referencing `this.game` reliably across all grids.
   * - Enables effortless touch scrolling anywhere over bag/chest slots without losing drag-to-swap.
   *
   * @param {Inventory} inv - Backing inventory for the slots.
   * @param {number[]} order - Ordered list of slot indices to render.
   * @param {Inventory|null} other - Companion inventory for Shift+click transfers (e.g. open chest).
   * @param {string} [cls=''] - Extra CSS class names for the grid container.
   * @param {Object} [options] - Grid gesture options.
   * @param {boolean} [options.scrollable=false] - True when the grid sits inside a scrollable touch area.
   * @returns {HTMLElement} Populated `.grid` element.
   */
  grid(inv, order, other, cls = '', { scrollable = false } = {}) {
    const game = this.game;
    const grid = el('div', 'grid ' + cls);
    for (const i of order) {
      const slot = el('div', 'slot');
      // the can's and the flask's water is the player's, so only their own pack shows it
      renderSlot(slot, inv.slots[i], inv === game.inv ? waterGauge(inv.slots[i], game.player) : null);
      if (inv === game.inv) {
        if (i < HOTBAR) slot.dataset.key = i + 1;
        if (i === game.selected) slot.classList.add('selected');
        slot.addEventListener('mouseenter', () => (this.hover = i));
        slot.addEventListener('mouseleave', () => (this.hover = null));
      }
      slot.addEventListener('mousedown', (e) => {
        const s = inv.slots[i];
        // Shift + click an inventory item (no chest open): equip or wear it.
        if (e.shiftKey && inv === game.inv && !this.chest && !game.cursor) {
          if (s) game.equip(i);
          return;
        }
        game.clickSlot(inv, i, e.button === 2 ? 2 : 0, e.shiftKey, other);
      });
      // on touch, drag a stack onto another slot to move/swap it, or onto discard to dissolve it
      slot.slotRef = { inv, i };
      touchDrag(slot, (target) => {
        if (game.cursor) return;
        if (target.classList.contains('trash')) {
          const item = inv.slots[i];
          if (!item) return;
          playDiscardDissolve(target, item);
          game.trashSlot(inv, i);
          return;
        }
        const to = target.slotRef;
        if (!to) return;
        game.clickSlot(inv, i, 0, false, other); // pick the stack up
        game.clickSlot(to.inv, to.i, 0, false, other); // put it down there
        if (game.cursor) game.clickSlot(inv, i, 0, false, other); // what it displaced goes where it came from
      }, { scrollable });
      grid.append(slot);
    }
    return grid;
  }

  /**
   * The header and the slot grid of the open chest, cabinet or dropped pack.
   *
   * @returns {HTMLElement[]} The header (title and Take all) and the grid.
   */
  chestSection() {
    const game = this.game;
    const head = el('header');
    head.append(el('h2', '', this.chestTitle));
    const all = el('button', 'chip take-all', 'Take all');
    all.disabled = !this.chest.slots.some(Boolean);
    all.addEventListener('click', () => {
      // an emptied dropped pack is gone from the world and an emptied hoard is spent, so its view closes too
      if (game.takeAll(this.chest, this.chestPos) && !game.world.getAt(this.chestPos.x, this.chestPos.z, this.chestPos.l ?? 0)?.items) {
        this.chest = null;
        this.render();
      }
    });
    head.append(all);
    return [head, this.grid(this.chest, range(this.chest.slots.length), game.inv, '', { scrollable: true })];
  }

  /**
   * The worn slots as elements: the armor pieces and the bag, then the outfit.
   *
   * @param {Array<Object>} sets - `setView(game.setProgress)`, to mark the pieces of a set.
   * @returns {{ armor: HTMLElement[], outfit: HTMLElement }}
   */
  wornSlots(sets) {
    const game = this.game;
    const view = wornView({ armor: game.armor.slots, outfit: game.outfit });
    const armor = view.armor.map(({ label, slot: piece, index }) => {
      const slot = el('div', 'slot');
      slot.dataset.label = label;
      renderSlot(slot, piece);
      // a piece of a set being built is marked in the set's colour
      const made = piece && setOf(piece.id) && sets.find((s) => s.id === setOf(piece.id).id && s.count >= PART_PIECES);
      if (made) {
        slot.classList.add('set-piece');
        slot.style.setProperty('--set', made.colour);
      }
      slot.addEventListener('mousedown', () => game.clickArmor(index));
      return slot;
    });
    // the physical outfit sits apart from protective armor: its perk is separate from armor and enhancements
    const outfitSlot = el('div', 'slot outfit-slot');
    outfitSlot.dataset.label = view.outfit.label;
    renderSlot(outfitSlot, view.outfit.slot);
    if (!view.outfit.slot) outfitSlot.dataset.tip = view.outfit.empty;
    outfitSlot.setAttribute('role', 'button');
    outfitSlot.setAttribute('aria-label', view.outfit.slot ? `Outfit: ${ITEMS[view.outfit.slot.id].name}` : 'Outfit slot, empty');
    outfitSlot.addEventListener('mousedown', () => game.clickOutfit());
    return { armor, outfit: outfitSlot };
  }

  /** The discard slot: a stack on the cursor, or dragged here by touch, is thrown away. */
  trashSlot() {
    const game = this.game;
    const trash = el('div', 'slot trash', '✕');
    trash.dataset.label = 'discard';
    trash.dataset.tip ='Pick up a stack and click here to throw it away';
    trash.addEventListener('mousedown', () => {
      const item = game.cursor;
      if (!item) return;
      playDiscardDissolve(trash, item);
      game.trashCursor();
    });
    return trash;
  }

  /**
   * The armor sets being worn: how many pieces, and what that gives.
   *
   * @param {Array<Object>} sets - `setView(game.setProgress)`.
   * @returns {HTMLElement|null} The line of set chips, or `null` with no set worn.
   */
  setLine(sets) {
    if (!sets.length) return null;
    const line = el('div', 'set-line');
    for (const s of sets) {
      const chip = el('span', 'set-chip' + (s.complete ? ' full' : '') + (s.tier ? '' : ' idle'));
      chip.style.setProperty('--set', s.colour);
      const img = el('img');
      img.src = badgeURL(s.id);
      img.alt = '';
      chip.append(img, el('b', '', s.name), el('i', '', s.status));
      chip.tip = { name: s.name + ' set', count: 1, kind: 'Armor set · ' + s.status + ' worn', stats: [], color: s.colour, note: s.text, set: { id: s.id, name: 'Bonuses', colour: s.colour, lines: s.lines.map((l) => (l.active ? '✓ ' : '') + l.text) } };
      chip.classList.add('has-tip');
      line.append(chip);
    }
    return line;
  }

  /**
   * The phone's left card: who the hero is, how they stand, what they wear and what it comes to.
   *
   * How: A header (name, class and Guild rank), the level with its experience bar, health and mana,
   * the eight worn slots in a 4 x 2 grid, six fight numbers and the armor sets. `refreshCharacter()`
   * keeps the bars current while the panel is open.
   * Why: A phone has no room for a figure of the hero, and the figure told the player nothing new.
   * The numbers a player looks for (level, experience, health, attack, armor) do.
   *
   * @returns {HTMLElement} The `.card.hero` element.
   */
  renderCharacter() {
    const game = this.game, pr = game.progress;
    const card = el('div', 'card hero');

    const head = el('header', 'char-head');
    const who = el('div', 'char-id');
    const cls = CLASSES[game.character?.cls]?.name;
    const rank = game.guild?.rank;
    who.append(
      el('strong', 'char-name', game.character?.name || 'Wanderer'),
      el('span', 'char-sub', [cls, rank ? `Rank ${rank}` : ''].filter(Boolean).join(' · ')),
    );
    head.append(who);
    if (this.onSheet) {
      const points = pr.statPoints ?? 0;
      const more = el('button', 'chip char-more' + (points > 0 ? ' have' : ''), points > 0 ? `+${points} pts` : 'Stats');
      more.type = 'button';
      more.setAttribute('aria-label', points > 0 ? `Open your character sheet: ${points} stat points to spend` : 'Open your character sheet');
      more.addEventListener('click', () => this.onSheet('stats'));
      head.append(more);
    }
    card.append(head);

    const bar = (kind, label) => {
      const box = el('div', 'char-bar ' + kind);
      const fill = el('i'), text = el('b');
      box.append(fill);
      if (label) box.append(el('span', '', label));
      box.append(text);
      return { box, fill, text };
    };
    const level = el('div', 'char-level');
    const lv = el('b', 'char-lv');
    const xp = bar('xp');
    level.append(lv, xp.box);
    const vitals = el('div', 'char-vitals');
    const hp = bar('hp', 'HP'), mp = bar('mp', 'MP');
    vitals.append(hp.box, mp.box);
    card.append(level, vitals);
    this.charLive = { lv, xp, hp, mp };
    this.refreshCharacter();

    const body = el('div', 'char-body');
    const sets = setView(game.setProgress);
    const worn = this.wornSlots(sets);
    const gear = el('div', 'worn char-gear');
    gear.append(...worn.armor, worn.outfit);
    body.append(gear);

    const stats = el('div', 'char-stats');
    const stat = (label, value, tip) => {
      const box = el('div', '');
      if (tip) box.dataset.tip = tip;
      box.append(el('b', '', value), el('small', '', label));
      return box;
    };
    const chance = (x) => `${(x * 100).toFixed(x * 100 >= 10 ? 0 : 1)}%`;
    stats.append(
      stat('Attack', short(game.attackPower), 'The strength of one blow with the item in your hand'),
      stat('Armor', short(game.defense), 'The armor of all the pieces you wear'),
      stat('Stops', `${Math.round(armourBlock(game.defense) * 100)}%`, 'The part of each hit that your armor stops'),
      stat('Critical', chance(game.critChance), 'The chance that a blow is a critical hit'),
      stat('Dodge', chance(game.dodgeChance), 'The chance that a blow misses you'),
      stat('Coins', short(game.inv.coins ?? 0), 'Glade coins: kept in your purse, they take no bag space'),
    );
    body.append(stats);
    const line = this.setLine(sets);
    if (line) body.append(line);
    card.append(body);
    return card;
  }

  /**
   * Brings the level, experience, health and mana on the phone's character card up to date.
   *
   * How: Changes the text and the width of the bars that `renderCharacter()` made. It builds nothing.
   * Why: Health, mana and experience change while the panel is open, and a full render then would
   * close an open tooltip and stop a drag.
   */
  refreshCharacter() {
    const live = this.charLive;
    if (!live) return;
    const game = this.game, pr = game.progress, p = game.player;
    const set = (b, part, text) => {
      b.fill.style.width = `${Math.max(0, Math.min(1, part || 0)) * 100}%`;
      b.text.textContent = text;
    };
    const top = pr.level >= MAX_LEVEL, need = xpToNext(pr.level);
    live.lv.textContent = `Lv ${pr.level}`;
    set(live.xp, top ? 1 : pr.xp / need, top ? 'Highest level' : `${short(pr.xp)} / ${short(need)} XP`);
    set(live.hp, p.health / game.maxHealth, `${short(Math.ceil(p.health))} / ${short(game.maxHealth)}`);
    set(live.mp, (p.mana ?? 0) / game.maxMana, `${short(Math.floor(p.mana ?? 0))} / ${short(game.maxMana)}`);
  }

  /**
   * The phone's right card: the backpack or the crafting list, chosen with two tabs in its header.
   *
   * How: The Backpack side holds the open chest (if any), the bag and the pinned hotbar with the
   * discard slot at its end, ten slots to a row. The Crafting side holds `craftingBody()`: a rail of
   * groups and a list of recipes, each made with one tap on Craft.
   * Why: A phone has no room for the bag and the recipes at the same time. One card with two tabs
   * gives each of them the full width.
   *
   * @returns {[HTMLElement, HTMLElement|null]} The `.card.pack` element and its recipe list (`null` on the Backpack side).
   */
  renderPack() {
    const game = this.game, inv = game.inv;
    const craft = this.view === 'craft';
    const card = el('div', 'card pack ' + (craft ? 'crafting' : 'inventory'));
    const stations = game.stationsNear();

    const head = el('header', 'pack-head');
    const seg = el('div', 'seg');
    seg.setAttribute('role', 'tablist');
    for (const [id, label] of [['pack', this.chest ? this.chestTitle : 'Backpack'], ['craft', 'Crafting']]) {
      const b = el('button', 'chip' + (id === this.view ? ' active' : ''), label);
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(id === this.view));
      b.addEventListener('click', () => {
        if (this.view === id) return;
        this.view = id;
        this.render();
      });
      seg.append(b);
    }
    head.append(seg);
    if (craft) head.append(this.stationBadges(stations));
    else {
      const sort = el('button', 'chip', 'Sort');
      sort.addEventListener('click', () => game.sortInventory());
      head.append(el('span', 'count', `${inv.slots.filter(Boolean).length}/${game.endlessBag ? '∞' : game.capacity}`), sort);
    }
    head.append(this.closeButton());
    card.append(head);

    if (craft) {
      if (this.campfire) card.append(this.campTravelButton());
      const [main, list] = this.craftingBody(stations);
      card.append(main);
      return [card, list];
    }
    const scrollArea = el('div', 'inv-scroll');
    if (this.chest) scrollArea.append(...this.chestSection(), el('h3', 'group-title', 'Backpack'));
    scrollArea.append(this.grid(inv, range(game.capacity - HOTBAR, HOTBAR), this.chest, 'storage', { scrollable: true }));
    const bar = this.grid(inv, range(HOTBAR), this.chest, 'hotbar-row');
    bar.append(this.trashSlot());
    card.append(scrollArea, bar);
    return [card, null];
  }

  /**
   * Renders the left Inventory card with a scrollable bag/gear region and a persistently pinned
   * 9-slot hotbar footer.
   *
   * How: Places the optional open chest, Inventory header, worn armor/outfit/discard row, active
   * armor-set chips, and scrollable bag storage grid inside `.inv-scroll`, then appends the 9-slot
   * `.hotbar-row` directly to `.card.inventory` outside the scroll region.
   * Why: Keeps slots 1–9 permanently visible on both touch screens and compact desktop windows so
   * players can rapidly swap items between any bag row and their hotbar without scrolling back and
   * forth.
   * Benefits:
   * - Persistent 9-slot hotbar stays anchored at the bottom regardless of bag size or open chests.
   * - Touch users can scroll `.inv-scroll` smoothly from anywhere on the bag grid while still
   *   tapping or holding-and-dragging items straight into the always-visible hotbar.
   *
   * @returns {HTMLElement} The `.card.inventory` element.
   */
  renderInventory() {
    const game = this.game, inv = game.inv;
    const card = el('div', 'card inventory');
    const scrollArea = el('div', 'inv-scroll');
    if (this.chest) scrollArea.append(...this.chestSection());

    const head = el('header');
    const purse = el('span', 'purse');
    const coin = el('img');
    coin.src = iconURL('coin');
    purse.title = 'Glade coins: kept in your purse, they take no bag space';
    purse.append(coin, String(inv.coins ?? 0));
    head.append(el('h2', '', 'Inventory'), el('span', 'count', `${inv.slots.filter(Boolean).length}/${game.endlessBag ? '∞' : game.capacity}`), purse);
    const sort = el('button', 'chip', 'Sort');
    sort.addEventListener('click', () => game.sortInventory());
    head.append(sort);
    scrollArea.append(head);

    const worn = el('div', 'worn');
    const sets = setView(game.setProgress);
    const wornSlots = this.wornSlots(sets);
    worn.append(...wornSlots.armor, wornSlots.outfit);
    worn.append(el('b', 'armor-total', `Armor ${game.defense} · stops ${Math.round(armourBlock(game.defense) * 100)}%`));
    worn.append(this.trashSlot());
    scrollArea.append(worn);
    // the armor sets being worn: how many pieces, and what that gives
    const line = this.setLine(sets);
    if (line) scrollArea.append(line);

    // Only the slots you can carry are shown: a worn bag adds rows.
    // Bag storage sits inside `.inv-scroll` while the 9-slot hotbar stays pinned at the bottom.
    scrollArea.append(this.grid(inv, range(game.capacity - HOTBAR, HOTBAR), this.chest, 'storage', { scrollable: true }));
    card.append(scrollArea);
    card.append(this.grid(inv, range(HOTBAR), this.chest, 'hotbar-row'));
    card.append(el('p', 'note', this.chest
      ? 'Click to pick up or put down. Right click splits. Shift + click moves to or from the chest.'
      : !game.endlessBag
        ? 'Click to pick up or put down. Right click splits. Shift + click equips. Wear a bigger bag for more rows.'
        : 'Click to pick up or put down. Right click splits. Shift + click equips.'));
    return card;
  }

  // ---- right card: crafting list ----
  // need: how many of this the vehicle it is listed under takes (0 = not listed under one)
  recipeRow(r, stations, need = 0) {
    const game = this.game;
    const can = game.canMake(r, stations);
    const row = el('div', 'recipe' + (can ? '' : ' dim'));
    row.append(withTip(icon(r.out, 'big'), r.out));

    const body = el('div', 'body');
    const title = el('b', '', ITEMS[r.out].name + (r.n > 1 ? ` ×${r.n}` : ''));
    if (need) {
      const have = game.inv.count(r.out);
      title.append(el('i', 'have' + (have >= need ? ' met' : ''), `${Math.min(have, 99)}/${need}`));
    }
    body.append(title);
    // an outfit says its rarity, fixed perk, special effects, and quest unlock in words
    const outfit = outfitRecipeView(r.out);
    if (outfit) {
      row.dataset.rarity = outfit.rarity;
      const meta = el('div', 'outfit-meta');
      const badge = el('span', 'rarity-badge');
      const pips = el('span', 'rarity-pips', '◆'.repeat(outfit.pips));
      pips.setAttribute('aria-hidden', 'true');
      badge.append(pips, el('span', '', outfit.label));
      meta.append(badge, el('span', 'outfit-perk', outfit.text));
      body.append(meta);
      if (outfit.effectText) body.append(el('div', 'outfit-effects', outfit.effectText));
      if (outfit.unlockLabel) {
        const srcWrap = el('div', 'weapon-sources');
        const pill = el('span', 'src-pill quest');
        pill.title = outfit.unlockLabel;
        pill.append(el('em', '', 'Unlock: '), outfit.unlockLabel);
        srcWrap.append(pill);
        body.append(srcWrap);
      }
    }
    if (isWeaponItem(ITEMS[r.out])) {
      const badges = weaponSourceBadges(r.out);
      if (badges.length) {
        const srcWrap = el('div', 'weapon-sources');
        for (const b of badges) {
          const pill = el('span', `src-pill ${b.tone}`);
          pill.title = b.fullText;
          pill.append(el('em', '', b.label + ': '), b.text);
          srcWrap.append(pill);
        }
        body.append(srcWrap);
      }
    }
    const needs = el('div', 'needs');
    for (const [id, n] of Object.entries(ingredients(r))) {
      const have = game.inv.count(id);
      const chip = el('span', have >= n ? '' : 'missing');
      withTip(chip, id);
      chip.append(icon(id), `${Math.min(have, 999)}/${n}`);
      needs.append(chip);
    }
    if (r.station && !stations.has(r.station)) needs.append(el('span', 'missing station', `needs ${r.station}`));
    body.append(needs);

    const craft = el('button', 'craft-btn', 'Craft');
    craft.disabled = !can;
    craft.addEventListener('click', (e) => game.quickCraft(r, e.shiftKey ? 10 : 1));
    row.append(body, craft);
    if (this.phone && can) {
      const many = el('button', 'craft-btn many', '×10');
      many.setAttribute('aria-label', `Craft up to 10 ${ITEMS[r.out].name}`);
      many.addEventListener('click', () => game.quickCraft(r, 10));
      row.append(many);
    }
    return row;
  }

  // The Vehicles tab: one heading to a vehicle, with its frame and every part it takes listed
  // beneath in the order they are fitted. A part made from other parts brings those along.
  vehicleGroups(list, stations) {
    const game = this.game, grouped = new Set();
    for (const [kind, spec] of Object.entries(VEHICLES)) {
      if (!spec.parts) continue;
      const steps = [[spec.frame, 1], ...spec.parts], rows = [];
      for (const [id, n] of steps) {
        const r = recipeFor(id);
        if (!r) continue;
        for (const [sub, m] of Object.entries(ingredients(r))) if (VEHICLE_PARTS.includes(sub) && recipeFor(sub)) rows.push([recipeFor(sub), m * n]);
        rows.push([r, n]);
      }
      rows.forEach(([r]) => grouped.add(r));
      const open = this.openGroups.has(kind);
      const head = el('div', 'group' + (open ? ' open' : ''));
      head.setAttribute('role', 'button');
      head.tabIndex = 0;
      head.append(withTip(icon(kind, 'big'), kind));
      const body = el('div', 'body');
      body.append(el('b', '', ITEMS[kind].name));
      const strip = el('div', 'needs');
      for (const [id, n] of steps) {
        const have = game.inv.count(id);
        const chip = el('span', have >= n ? '' : 'missing');
        withTip(chip, id);
        chip.append(icon(id), `${Math.min(have, 99)}/${n}`);
        strip.append(chip);
      }
      body.append(strip);
      // with the frame and every part in the pack, the whole vehicle is put together in one go
      const ready = game.canAssemble(kind);
      const build = el('button', 'craft-btn assemble', 'Assemble');
      build.disabled = !ready;
      build.dataset.tip = ready ? `Put the ${ITEMS[kind].name.toLowerCase()} together from its frame and parts` : 'Needs the frame and every part in your pack';
      build.addEventListener('click', (e) => {
        e.stopPropagation();
        game.assembleVehicle(kind);
      });
      build.addEventListener('keydown', (e) => e.stopPropagation());
      head.append(body, build, el('i', 'chev', open ? '▾' : '▸'));
      const toggle = () => {
        if (open) this.openGroups.delete(kind);
        else this.openGroups.add(kind);
        this.render();
      };
      head.addEventListener('click', toggle);
      head.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') toggle(); });
      list.append(head);
      if (!open) continue;
      const inner = el('div', 'group-rows');
      for (const [r, n] of rows) if (!this.onlyReady || game.canMake(r, stations)) inner.append(this.recipeRow(r, stations, n));
      if (!inner.children.length) inner.append(el('p', 'note', 'Nothing here you can make yet.'));
      list.append(inner);
    }
    // whatever else gets you about
    const rest = RECIPES.filter((r) => categoryOf(r) === 'vehicles' && !grouped.has(r) && game.knowsRecipe(r) && (!this.onlyReady || game.canMake(r, stations)));
    if (rest.length) list.append(el('h3', 'group-title', 'Other'));
    for (const r of rest) list.append(this.recipeRow(r, stations));
  }

  /**
   * Renders the Crafting -> Armor tab as collapsible 6-piece armor set dropdowns across three
   * sections—Creature Drop Armor (auto-equip only, non-craftable once obtained), Guild Rank Armor,
   * and Craftable Armor—plus standalone non-set armor under `Other Armor`.
   *
   * How: Collects all known armor recipes and owned/discovered item IDs (pack, worn armor, journal),
   * passes them into `armorSetGroups()`, and renders each set header with a 1-click `Equip` button,
   * 6-piece status strip, and collapsible detail rows (crafting recipe rows for craftable/rank sets,
   * or read-only `Drop only` piece cards for creature-tier drop sets).
   * Why: Lets players auto-equip dropped creature-tier armor sets straight from the Crafting -> Armor
   * menu alongside Guild rank and craftable sets while keeping creature drops strictly non-craftable.
   * Benefits:
   * - Unified 1-click set swapping across every armor set in the game.
   * - Preserves open/collapsed state across updates via `this.openGroups` and keeps drop-only pieces clearly labeled.
   *
   * @param {HTMLElement} list - Scrollable `.list` container inside the crafting card.
   * @param {Set<string>} stations - Crafting stations near the player (`'workbench'`, `'campfire'`).
   */
  armorGroups(list, stations) {
    const game = this.game;
    const known = RECIPES.filter((r) => categoryOf(r) === 'armor' && game.knowsRecipe(r));
    const ready = new Map(known.map((r) => [r, game.canMake(r, stations)]));
    const ownedIds = new Set(game.journal?.items ?? []);
    for (const s of game.inv.slots) if (s?.id) ownedIds.add(s.id);
    for (const s of game.armor.slots) if (s?.id) ownedIds.add(s.id);
    const grouped = armorSetGroups(known, ready, { onlyReady: this.onlyReady, ownedIds, showAllDropSets: !!game.dev });

    // Tier band chips, like the weapon class bar: each set and loose piece counts in the band of its tier.
    const bandOf = (tier) => armorTierBand(tier);
    const otherTier = (r) => ITEMS[r.out]?.tier ?? 0;
    const counts = { all: grouped.sets.length + grouped.other.length };
    for (const g of grouped.sets) counts[bandOf(g.tier)] = (counts[bandOf(g.tier)] ?? 0) + 1;
    for (const r of grouped.other) counts[bandOf(otherTier(r))] = (counts[bandOf(otherTier(r))] ?? 0) + 1;
    if (this.armorTier !== 'all' && !counts[this.armorTier]) this.armorTier = 'all';
    const bar = el('div', 'weapon-class-tabs armor-tier-tabs');
    for (const b of [{ id: 'all', short: 'All' }, ...ARMOR_TIER_BANDS]) {
      const n = counts[b.id] ?? 0;
      if (b.id !== 'all' && n === 0) continue;
      const btn = el('button', 'chip sub' + (this.armorTier === b.id ? ' active' : ''), `${b.short} (${n})`);
      btn.addEventListener('click', () => {
        this.armorTier = b.id;
        this.render();
      });
      bar.append(btn);
    }
    list.append(bar);
    const inBand = (tier) => this.armorTier === 'all' || bandOf(tier) === this.armorTier;
    const sets = grouped.sets.filter((g) => inBand(g.tier)).sort((a, b) => a.tier - b.tier);
    const other = grouped.other.filter((r) => inBand(otherTier(r)));
    const tierLabel = (t) => (t ? t[0].toUpperCase() + t.slice(1) : '');

    const renderDropRow = (id) => {
      const def = ITEMS[id];
      const worn = game.armor.slots.some((s) => s?.id === id);
      const inPack = game.inv.count(id) > 0;
      const row = el('div', 'recipe drop-piece' + (worn || inPack ? ' ready' : ''));
      withTip(row, id);
      row.append(icon(id, 'big'));
      const b = el('div', 'body');
      const title = el('b', '', def?.name ?? id);
      const statusText = worn ? 'Equipped' : inPack ? 'In pack' : 'Not found';
      title.append(el('i', 'have' + (worn || inPack ? ' met' : ''), statusText));
      b.append(title);
      const pieceHunt = tierPieceHuntInfo(id);
      if (pieceHunt) {
        const srcWrap = el('div', 'weapon-sources');
        const pill = el('span', 'src-pill hunt');
        pill.title = pieceHunt.fullText;
        pill.append(el('em', '', 'Hunt: '), pieceHunt.text);
        srcWrap.append(pill);
        b.append(srcWrap);
      }
      const statInfo = def ? `${def.armor} · +${def.def} armor · +${def.tier} ${def.stat}` : '';
      b.append(el('div', 'needs', statInfo));
      if (game.dev) {
        const take = el('button', 'craft-btn', 'Take');
        take.addEventListener('click', () => game.devGive(id, 1));
        row.append(b, take);
      } else {
        row.append(b, el('span', 'drop-only-tag', def?.questSet ? 'Quest relic' : 'Drop only'));
      }
      return row;
    };

    const renderGroup = (group) => {
      const key = 'armor:' + group.id;
      const open = this.openGroups.has(key);
      const isDrop = !!group.creatureTier || !!group.questSet;
      const head = el('div', 'group armor-set' + (group.rank ? ' rank-set' : isDrop ? ' drop-set' : '') + (open ? ' open' : ''));
      head.style.setProperty('--set', group.colour);
      head.setAttribute('role', 'button');
      head.setAttribute('aria-expanded', String(open));
      head.tabIndex = 0;
      const setSource = armorSetSourceLine(group);
      head.tip = {
        name: group.name + ' set',
        count: 1,
        kind: group.rank
          ? `Guild rank ${group.rank} armor · ${group.total} pieces`
          : group.questSet
            ? `Quest armor · ${group.total} pieces (not craftable)`
            : isDrop
              ? `${tierLabel(group.creatureTier)} creature drop · ${group.total} pieces (not craftable)`
              : `Armor set · ${group.total} pieces`,
        stats: [],
        color: group.colour,
        traits: setSource ? [{ label: setSource.label, text: setSource.fullText, tone: group.creatureTier ? 'hunt' : 'guild' }] : undefined,
        note: group.text,
        set: { id: group.id, name: 'Bonuses', colour: group.colour, lines: group.lines.map((l) => l.text) },
      };
      head.classList.add('has-tip');
      head.append(icon(group.iconId, 'big'));

      const body = el('div', 'body');
      const title = el('div', 'set-head');
      const badge = el('img', 'set-badge');
      badge.src = badgeURL(group.id);
      badge.alt = '';
      title.append(badge, el('b', '', group.name));
      if (group.rank) title.append(el('span', 'rank-pill', `Rank ${group.rank}`));
      else if (group.questSet) title.append(el('span', 'rank-pill', group.id === 'vigil' ? 'EX · Story Path' : 'Mythical Quest'));
      else if (isDrop) title.append(el('span', 'rank-pill', `${tierLabel(group.creatureTier)} Drop`));

      if (isDrop) {
        const ownedNow = group.pieceIds.filter((id) => game.inv.count(id) > 0 || game.armor.slots.some((s) => s?.id === id)).length;
        title.append(el('i', 'have' + (ownedNow > 0 ? ' met' : ''), `${ownedNow}/${group.total} owned`));
      } else {
        const pillText = group.craftableCount > 0 ? `${group.craftableCount}/${group.total} ready` : `${group.total} pieces`;
        title.append(el('i', 'have' + (group.craftableCount > 0 ? ' met' : ''), pillText));
      }
      body.append(title);
      if (setSource) {
        const srcLine = el('div', 'set-hunt-line');
        srcLine.title = setSource.fullText;
        srcLine.append(el('em', '', setSource.label + ': '), setSource.text);
        body.append(srcLine);
      }

      const strip = el('div', 'needs piece-strip');
      if (isDrop) {
        for (const id of group.pieceIds) {
          const owned = game.inv.count(id) > 0 || game.armor.slots.some((s) => s?.id === id);
          const chip = el('span', owned ? 'owned' : 'missing');
          withTip(chip, id);
          chip.append(icon(id));
          if (owned) chip.append('✓');
          strip.append(chip);
        }
      } else {
        for (const r of group.pieces) {
          const owned = game.inv.count(r.out) > 0 || game.armor.slots.some((s) => s?.id === r.out);
          const can = !!ready.get(r);
          const chip = el('span', owned ? 'owned' : can ? '' : 'missing');
          withTip(chip, r.out);
          chip.append(icon(r.out));
          if (owned) chip.append('✓');
          strip.append(chip);
        }
      }
      body.append(strip);

      const equipState = equipSetView({ id: group.id, name: group.name, pieces: group.pieceIds, creatureTier: group.creatureTier }, game.inv.slots, game.armor.slots);
      // on the dev server Equip hands over missing pieces too (Game.equipSet), so it is never greyed out
      // unless the whole set is already worn
      const devEquip = game.dev && !equipState.can && !group.pieceIds.every((id) => game.armor.slots.some((s) => s?.id === id));
      const equip = el('button', 'craft-btn assemble', equipState.label);
      equip.disabled = !equipState.can && !devEquip;
      equip.dataset.tip = devEquip ? `Dev: put on the full ${group.name} set, pieces included` : equipState.tip;
      equip.addEventListener('click', (e) => {
        e.stopPropagation();
        game.equipSet(group.id);
      });
      equip.addEventListener('keydown', (e) => e.stopPropagation());

      head.append(body, equip, el('i', 'chev', open ? '▾' : '▸'));
      const toggle = () => {
        if (open) this.openGroups.delete(key);
        else this.openGroups.add(key);
        this.render();
      };
      head.addEventListener('click', toggle);
      head.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggle();
        }
      });
      list.append(head);
      if (!open) return;
      const inner = el('div', 'group-rows');
      if (isDrop) {
        for (const id of group.pieceIds) inner.append(renderDropRow(id));
      } else {
        for (const r of group.visiblePieces) inner.append(this.recipeRow(r, stations));
      }
      list.append(inner);
    };

    const dropSets = sets.filter((g) => g.creatureTier);
    const rankSets = sets.filter((g) => g.rank);
    const questSets = sets.filter((g) => g.questSet);
    const baseSets = sets.filter((g) => !g.rank && !g.creatureTier && !g.questSet);
    if (dropSets.length) {
      list.append(el('h3', 'group-title', 'Creature Drop Armor'));
      for (const group of dropSets) renderGroup(group);
    }
    if (rankSets.length) {
      list.append(el('h3', 'group-title', 'Guild Rank Armor'));
      for (const group of rankSets) renderGroup(group);
    }
    if (questSets.length) {
      list.append(el('h3', 'group-title', 'Quest Armor'));
      for (const group of questSets) renderGroup(group);
    }
    if ((dropSets.length || rankSets.length || questSets.length) && baseSets.length) {
      list.append(el('h3', 'group-title', 'Craftable Armor'));
    }
    for (const group of baseSets) renderGroup(group);

    if (other.length) {
      list.append(el('h3', 'group-title', 'Other Armor'));
      for (const r of other) list.append(this.recipeRow(r, stations));
    }
    if (!sets.length && !other.length) {
      list.append(el('p', 'note', this.onlyReady ? 'Nothing you can make here yet. Gather more, or stand near a workbench or campfire.' : 'Nothing in this group.'));
    }
  }

  /**
   * Renders the Crafting -> Weapons tab separated cleanly by weapon class (`Swords`, `Rods, Wands
   * & Tomes`, `Staves`, `Hammers & Mauls`, `Axes & Cleavers`, `Spears & Polearms`, `Daggers`,
   * `Bows & Crossbows`, `Arrows`) with a quick class filter chip bar at the top.
   *
   * How: Queries `weaponCatalogueGroups(this.game, stations, { onlyReady: this.onlyReady, weaponClass: this.weaponClass })`,
   * renders a horizontal filter chip strip (`All`, `Swords`, `Rods`, `Staves`, `Hammers`, etc.)
   * showing live item counts per class, and displays each class under its own heading with craftable
   * recipes (`recipeRow`) and non-craftable Guild/Dungeon weapons (`renderExclusiveRow`) together in
   * their matching class.
   * Why: Prevents 60+ weapons from mixing into one unstructured list and makes browsing specific
   * archetypes (such as Staves to find Singularity Blackhole staff, or Rods for Meteor rod) effortless.
   * Benefits:
   * - Instant one-click weapon class filtering plus clear section headers when viewing All.
   * - Preserves quest-unlock gating, Dungeon-Exclusive, and Guild-Exclusive rules.
   *
   * @param {HTMLElement} list - Scrollable `.list` container inside the crafting card.
   * @param {Set<string>} stations - Nearby crafting stations.
   */
  weaponGroups(list, stations) {
    const { byClass, counts } = weaponCatalogueGroups(this.game, stations, {
      onlyReady: this.onlyReady,
      weaponClass: this.weaponClass,
    });

    // Weapon class filter chips: All, Swords, Rods, Staves, Hammers, Axes, Spears, Daggers, Bows, Arrows
    const bar = el('div', 'weapon-class-tabs');
    const chips = [{ id: 'all', short: 'All' }, ...WEAPON_CLASSES];
    for (const c of chips) {
      const n = counts[c.id] ?? 0;
      if (c.id !== 'all' && n === 0 && this.weaponClass !== c.id) continue;
      const btn = el('button', 'chip sub' + (this.weaponClass === c.id ? ' active' : ''), `${c.short} (${n})`);
      btn.addEventListener('click', () => {
        this.weaponClass = c.id;
        this.render();
      });
      bar.append(btn);
    }
    list.append(bar);

    const renderExclusiveRow = (entry) => {
      const def = ITEMS[entry.id];
      const row = el('div', 'recipe drop-piece' + (entry.owned ? ' ready' : ''));
      row.append(withTip(icon(entry.id, 'big'), entry.id));
      const body = el('div', 'body');
      const title = el('b', '', def?.name ?? entry.id);
      if (entry.inPack) title.append(el('i', 'have met', 'In pack'));
      else if (entry.owned) title.append(el('i', 'have', 'Discovered'));
      body.append(title);
      if (entry.badges.length) {
        const srcWrap = el('div', 'weapon-sources');
        for (const b of entry.badges) {
          const pill = el('span', `src-pill ${b.tone}`);
          pill.title = b.fullText;
          pill.append(el('em', '', b.label + ': '), b.text);
          srcWrap.append(pill);
        }
        body.append(srcWrap);
      }
      if (entry.statsText) body.append(el('div', 'needs', entry.statsText));
      if (this.game.dev) {
        const take = el('button', 'craft-btn', 'Take');
        take.addEventListener('click', () => this.game.devGive(entry.id, 1));
        row.append(body, take);
      } else {
        const tagText = def?.dungeonExclusive ? 'Dungeon drop' : 'Guild / Drop';
        row.append(body, el('span', 'drop-only-tag', tagText));
      }
      return row;
    };

    for (const group of byClass) {
      list.append(el('h3', 'group-title', `${group.label} (${group.entries.length})`));
      for (const entry of group.entries) {
        list.append(entry.craftable ? this.recipeRow(entry.recipe, stations) : renderExclusiveRow(entry));
      }
    }
    if (!byClass.length) {
      list.append(el('p', 'note', this.onlyReady ? 'Nothing you can make in this weapon class yet. Gather more, or stand near a workbench or campfire.' : 'Nothing in this weapon class.'));
    }
  }

  /**
   * A row for a non-craftable item (food you forage/grow/catch, or raw mined ore).
   * In dev mode it carries a Take button; otherwise it is shown dimmed with its hint.
   */
  gatherRow(id, def) {
    const game = this.game;
    const row = el('div', 'recipe' + (game.dev ? '' : ' dim'));
    row.append(withTip(icon(id, 'big'), id));
    const body = el('div', 'body');
    body.append(el('b', '', def.name));
    if (def.hint) body.append(el('div', 'needs', def.hint));
    else if (def.food) body.append(el('div', 'needs', `+${def.food} food${def.water ? ` · +${def.water} water` : ''}`));
    if (game.dev) {
      const take = el('button', 'craft-btn', 'Take');
      take.addEventListener('click', (e) => game.devGive(id, e.shiftKey ? 10 : 1));
      row.append(body, take);
    } else {
      row.append(body);
    }
    return row;
  }

  /**
   * Fills the Food or Ore tab with every item of that kind, craftable or not.
   * Craftable items use the normal recipe row (with a Craft button); the rest are
   * gathered/raw and get a Take button in dev mode.
   */
  resourceTab(list, kind, stations) {
    const game = this.game;
    const isFood = kind === 'food';
    const recipeOuts = new Map(RECIPES.map((r) => [r.out, r]));
    const crafted = [];
    const gathered = [];
    for (const [id, def] of Object.entries(ITEMS)) {
      const match = isFood ? !!def.food : ORE_ITEMS.has(id);
      if (!match) continue;
      const r = recipeOuts.get(id);
      if (r) crafted.push([id, r]);
      else gathered.push(id);
    }
    const ready = new Map(crafted.map(([id, r]) => [id, game.canMake(r, stations)]));
    crafted.sort((a, b) => ready.get(b[0]) - ready.get(a[0])); // what you can make comes first
    let shown = 0;
    for (const [id, r] of crafted) {
      if (this.onlyReady && !ready.get(id)) continue;
      list.append(this.recipeRow(r, stations));
      shown++;
    }
    if (!this.onlyReady && gathered.length) {
      list.append(el('h3', 'group-title', isFood ? 'Foraged, Grown & Caught' : 'Raw Ore, Bars & Gems'));
      for (const id of gathered) {
        list.append(this.gatherRow(id, ITEMS[id]));
        shown++;
      }
    }
    if (!shown) list.append(el('p', 'note', this.onlyReady ? 'Nothing you can make here yet.' : 'Nothing in this group.'));
  }

  /** The two badges that say which crafting stations are near. */
  stationBadges(stations) {
    const badges = el('div', 'badges');
    for (const station of ['workbench', 'campfire']) {
      const on = stations.has(station);
      badges.append(el('span', 'badge' + (on ? ' on' : ''), on ? `✓ At ${station}` : `No ${station}`));
    }
    return badges;
  }

  campTravelButton() {
    const campfire = this.campfire;
    const button = el('button', 'chip camp-travel', 'Fast Travel');
    button.type = 'button';
    button.addEventListener('click', () => this.onCampTravel(campfire));
    return button;
  }

  /** The button that closes the panel. */
  closeButton() {
    const close = el('button', 'close', '✕');
    close.dataset.tip ='Close (Tab or Esc)';
    close.setAttribute('aria-label', 'Close');
    close.addEventListener('click', () => this.hide());
    return close;
  }

  /**
   * The desktop crafting card: its header, then `craftingBody()`.
   *
   * @returns {[HTMLElement, HTMLElement]} The `.card.crafting` element and its recipe list.
   */
  renderCrafting() {
    const stations = this.game.stationsNear();
    const card = el('div', 'card crafting');
    const head = el('header');
    head.append(el('h2', '', 'Crafting'), this.stationBadges(stations), this.closeButton());
    card.append(head);
    if (this.campfire) card.append(this.campTravelButton());
    const [main, list] = this.craftingBody(stations);
    card.append(main);
    return [card, list];
  }

  /**
   * The crafting groups and the recipes of the chosen group.
   *
   * How: Builds `.craft-main`: the `.tabs` rail of groups, then `.craft-pane` with the "only what I
   * can make" box, the group's filter chips and the scrolling `.list` of recipes.
   * Why: The desktop card and the phone's Crafting tab show the same content in different frames.
   *
   * @param {Set<string>} stations - Crafting stations near the player.
   * @returns {[HTMLElement, HTMLElement]} The `.craft-main` element and its recipe list.
   */
  craftingBody(stations) {
    const game = this.game;
    const tabs = el('div', 'tabs');
    for (const [id, label] of TABS) {
      const b = el('button', 'chip' + (id === this.tab ? ' active' : ''), label);
      b.addEventListener('click', () => {
        this.tab = id;
        this.render();
      });
      tabs.append(b);
    }
    // The groups sit in a rail and the recipes in a pane, so a phone shows both at once (style.css).
    const main = el('div', 'craft-main');
    const pane = el('div', 'craft-pane');
    main.append(tabs, pane);

    const only = el('label', 'only');
    const box = el('input');
    box.type = 'checkbox';
    box.checked = this.onlyReady;
    box.addEventListener('change', () => {
      this.onlyReady = box.checked;
      this.render();
    });
    // a phone shows the short label, beside the filter chips (style.css)
    const onlyText = el('span', 'only-text', 'Only show what I can make');
    onlyText.dataset.short = 'Can make';
    only.append(box, onlyText);
    const top = el('div', 'pane-top');
    top.append(only);
    pane.append(top);

    if (this.tab === 'enhance') {
      // enhancements go on whatever tool, weapon, armor, or clothing outfit is in hand
      const held = game.held, def = held ? ITEMS[held.id] : null;
      pane.append(el('p', 'note keep held', def && (def.uses || def.outfit || (def.armor && def.armor !== 'back'))
        ? `In hand: ${def.name}${held.e ? ' (' + ENHANCEMENTS[held.e].name + ')' : ''}. A new enhancement replaces the old one.`
        : 'Hold a tool, weapon, piece of armour, or clothing outfit in your hotbar, then choose a rune or enhancement to inscribe.'));
      const list = el('div', 'list');
      // worn gear: each piece takes up to three ranks, each adding one to its fixed stat
      list.append(el('h3', 'group-title', 'Worn gear'));
      let wornGear = 0;
      game.armor.slots.forEach((piece, i) => {
        const view = gearUpgradeView(piece, (id) => game.inv.count(id));
        if (!view) return;
        wornGear++;
        const repair = gearRepairView(piece, (id) => game.inv.count(id));
        const row = el('div', 'recipe gear-upgrade' + (view.can || repair?.can ? '' : ' dim'));
        const pic = icon(piece.id, 'big');
        pic.tip = tipFor(piece);
        pic.classList.add('has-tip');
        const body = el('div', 'body');
        const uses = ITEMS[piece.id].uses;
        const durText = uses ? ` · ${piece.d ?? uses}/${uses} durability` : '';
        body.append(el('b', '', view.name + (view.rank ? ` +${view.rank}` : '')),
          el('small', '', (view.maxed ? `${view.stat} +${view.now} · rank ${view.rank} of 3` : `${view.stat} +${view.now} → +${view.next} · rank ${view.rank} of 3`) + durText));
        const needs = el('div', 'needs');
        for (const [item, n, have] of view.cost) {
          const chip = el('span', have >= n ? '' : 'missing');
          withTip(chip, item);
          chip.append(icon(item), `${Math.min(have, 999)}/${n}`);
          needs.append(chip);
        }
        if (repair) {
          for (const [item, n, have] of repair.cost) {
            const chip = el('span', have >= n ? '' : 'missing');
            withTip(chip, item);
            chip.append(icon(item), `${Math.min(have, 999)}/${n} (mend)`);
            needs.append(chip);
          }
        }
        body.append(needs);
        const actions = el('div', 'gear-actions');
        if (repair) {
          const mend = el('button', 'craft-btn mend-btn', 'Repair');
          mend.disabled = !repair.can;
          mend.addEventListener('click', () => game.repairGear(i));
          actions.append(mend);
        }
        const apply = el('button', 'craft-btn', view.label);
        apply.disabled = !view.can;
        apply.addEventListener('click', () => game.upgradeGear(i));
        actions.append(apply);
        row.append(pic, body, actions);
        list.append(row);
      });
      if (game.outfit && ITEMS[game.outfit.id]) {
        wornGear++;
        const oDef = OUTFITS[game.outfit.id];
        const oEnh = game.outfit.e && ENHANCEMENTS[game.outfit.e];
        const row = el('div', 'recipe worn-outfit-note');
        const pic = icon(game.outfit.id, 'big');
        pic.tip = tipFor(game.outfit);
        pic.classList.add('has-tip');
        const body = el('div', 'body');
        body.append(
          el('b', '', `${ITEMS[game.outfit.id].name} (Equipped Outfit)`),
          el('small', '', (oDef?.effectText ? `${oDef.effectText} · ` : '') + (oEnh ? `Rune: ${oEnh.name}` : 'Hold an outfit in your hotbar to inscribe a wearable rune below')),
        );
        row.append(pic, body);
        list.append(row);
      }
      if (!wornGear) list.append(el('p', 'note', 'Wear armour or clothing to view upgrades and runes here. Bags take no upgrade.'));
      list.append(el('h3', 'group-title', 'Enchantments & wearable runes'));
      for (const [id, e] of Object.entries(ENHANCEMENTS)) {
        const unlocked = game.knowsEnhancement(id);
        const can = unlocked && fits(id, def) && held?.e !== id && (game.dev || Object.entries(e.cost).every(([item, n]) => game.inv.has(item, n)));
        const row = el('div', 'recipe' + (can ? '' : ' dim'));
        const gem = el('i', 'gem big');
        gem.style.background = '#' + e.color.toString(16).padStart(6, '0');
        const body = el('div', 'body');
        const targetLabel = e.on === 'weapon' ? ' · weapons only' : e.on === 'armor' ? ' · armour only' : e.on === 'wearable' ? ' · armour & clothing' : id === 'lasting' ? ' · tools, weapons & armour' : '';
        body.append(el('b', '', e.name), el('small', '', e.text + targetLabel));
        if (e.questUnlock) {
          const rule = unlockRuleOf(e.questUnlock);
          const srcWrap = el('div', 'weapon-sources');
          const pill = el('span', 'src-pill ' + (unlocked ? 'guild' : 'quest'));
          pill.title = rule?.label ?? e.questUnlock;
          pill.append(el('em', '', unlocked ? 'Unlocked: ' : 'Unlock: '), rule?.label ?? e.questUnlock);
          srcWrap.append(pill);
          body.append(srcWrap);
        }
        const needs = el('div', 'needs');
        for (const [item, n] of Object.entries(e.cost)) {
          const have = game.inv.count(item);
          const chip = el('span', have >= n ? '' : 'missing');
          withTip(chip, item);
          chip.append(icon(item), `${Math.min(have, 999)}/${n}`);
          needs.append(chip);
        }
        body.append(needs);
        const apply = el('button', 'craft-btn', !unlocked ? 'Locked' : held?.e === id ? 'Applied' : 'Apply');
        apply.disabled = !can;
        apply.addEventListener('click', () => game.enhance(id));
        row.append(gem, body, apply);
        list.append(row);
      }
      this.pinFilters(pane, list);
      return [main, list];
    }
    if (this.tab === 'vehicles') {
      const list = el('div', 'list');
      this.vehicleGroups(list, stations);
      this.pinFilters(pane, list);
      pane.append(el('p', 'note keep', 'With the frame and every part in your pack, Assemble builds the vehicle. Or set the frame down and fit each part with Use (F).'));
      return [main, list];
    }
    if (this.tab === 'armor') {
      const list = el('div', 'list');
      this.armorGroups(list, stations);
      this.pinFilters(pane, list);
      pane.append(el('p', 'note', 'Open a set to craft its six pieces, or press Equip to wear pieces from your pack.'));
      return [main, list];
    }
    if (this.tab === 'weapons') {
      const list = el('div', 'list');
      this.weaponGroups(list, stations);
      this.pinFilters(pane, list);
      pane.append(el('p', 'note', 'Every weapon is registered here with its hunt, mercenary, NPC, or quest source. Story & quest weapons appear once their quest is obtained.'));
      return [main, list];
    }
    if (this.tab === 'food' || this.tab === 'ore') {
      const list = el('div', 'list');
      this.resourceTab(list, this.tab, stations);
      this.pinFilters(pane, list);
      const note = this.tab === 'food'
        ? (game.dev ? 'DEV MODE: Every food is listed. Craft cooked meals at a campfire, or Take raw foraged, grown, and caught food. Hold Shift for ×10.' : 'Cooked meals need a campfire. Foraged, grown, and caught food is eaten straight from your pack.')
        : (game.dev ? 'DEV MODE: Every ore, bar, and gem is listed. Smelt bars at a campfire, or Take raw ore. Hold Shift for ×10.' : 'Mine ore from rocks, then smelt bars at a campfire.');
      pane.append(el('p', 'note', note));
      return [main, list];
    }
    const ready = new Map(RECIPES.map((r) => [r, game.canMake(r, stations)]));
    const shown = RECIPES.filter((r) => game.knowsRecipe(r) && (this.tab === 'all' || categoryOf(r) === this.tab) && (!this.onlyReady || ready.get(r)));
    shown.sort((a, b) => ready.get(b) - ready.get(a)); // what you can make comes first
    // Clothing lists outfits from Normal to Mythic
    const ordered = this.tab === 'clothing' ? sortClothing(shown, ready) : shown;
    const list = el('div', 'list');
    if (ordered.length) for (const r of ordered) list.append(this.recipeRow(r, stations));
    if (this.tab === 'clothing' && !this.onlyReady) {
      const lockedOutfits = sortClothing(RECIPES.filter((r) => categoryOf(r) === 'clothing' && !game.knowsRecipe(r)), new Map());
      if (lockedOutfits.length) {
        list.append(el('h3', 'group-title', 'Quest-Locked Clothing Patterns'));
        for (const r of lockedOutfits) {
          const row = this.recipeRow(r, stations);
          row.classList.add('locked');
          const btn = row.querySelector('.craft-btn');
          if (btn) {
            btn.textContent = 'Locked';
            btn.disabled = true;
          }
          row.querySelector('.many')?.remove();
          list.append(row);
        }
      }
    }
    // On dev mode, also surface non-recipe items (ores, relics, creature drops, etc.) under Materials & All
    if (game.dev && (this.tab === 'materials' || this.tab === 'all')) {
      const recipeOuts = new Set(RECIPES.map((r) => r.out));
      const extras = Object.entries(ITEMS).filter(([id, def]) => !recipeOuts.has(id) && !def.armor && !isWeaponItem(def) && !def.outfit && !def.vehicle && !def.food && !ORE_ITEMS.has(id));
      if (extras.length) {
        list.append(el('h3', 'group-title', 'Dev Items (All Materials & Drops)'));
        for (const [id, def] of extras) {
          const row = el('div', 'recipe');
          row.append(withTip(icon(id, 'big'), id));
          const body = el('div', 'body');
          body.append(el('b', '', def.name));
          if (def.hint) body.append(el('div', 'needs', def.hint));
          const take = el('button', 'craft-btn', 'Take');
          take.addEventListener('click', (e) => game.devGive(id, e.shiftKey ? 10 : 1));
          row.append(body, take);
          list.append(row);
        }
      }
    }
    if (!list.children.length) list.append(el('p', 'note', this.onlyReady ? 'Nothing you can make here yet. Gather more, or stand near a workbench or campfire.' : 'Nothing in this group.'));
    this.pinFilters(pane, list);
    pane.append(el('p', 'note', game.dev ? 'DEV MODE: All items are unlocked and free to craft or take. Hold Shift for ×10.' : 'Pick a recipe and press Craft. Hold Shift to make 10.'));
    return [main, list];
  }

  /**
   * Adds the recipe list to the crafting pane, with the list's filter chips pinned above it.
   *
   * How: Moves a `.weapon-class-tabs` bar (weapon classes, armor tier bands) out of the scrolling
   * `.list` and into the pane's `.pane-top` row, after the "only what I can make" box.
   * Why: On a phone the list is short. A filter bar that scrolls away with the recipes is hard to reach.
   *
   * @param {HTMLElement} pane - The `.craft-pane` element.
   * @param {HTMLElement} list - The scrollable `.list` of recipes.
   */
  pinFilters(pane, list) {
    const bar = list.querySelector(':scope > .weapon-class-tabs');
    if (bar) pane.querySelector('.pane-top').append(bar);
    pane.append(list);
  }

  /**
   * Re-renders both inventory and crafting cards while preserving active scroll positions.
   *
   * How: Captures `scrollTop` from `.list`, `.inv-scroll`, and `.storage` before replacing DOM
   * children, then restores all three immediately after re-mounting.
   * Why: Item swaps, sorts, and crafting trigger full card re-renders; preserving `.inv-scroll`
   * prevents touch users from losing their place in a large bag after every item swap.
   * Benefits:
   * - Seamless item management across large bags without jarring scroll resets.
   */
  render() {
    this.renderCursor();
    if (!this.open) return;
    // a new group or filter starts at the top of its list; the same one keeps its place
    const listKey = `${this.view}|${this.tab}|${this.weaponClass}|${this.armorTier}`;
    const scroll = listKey === this.listKey ? this.root.querySelector('.list')?.scrollTop ?? 0 : 0;
    this.listKey = listKey;
    const strips = ['.tabs', '.weapon-class-tabs'].map((sel) => {
      const strip = this.root.querySelector('.crafting ' + sel);
      return [sel, strip?.scrollLeft ?? 0, strip?.scrollTop ?? 0];
    });
    const invScroll = this.root.querySelector('.inv-scroll')?.scrollTop ?? 0;
    const stored = this.root.querySelector('.storage')?.scrollTop ?? 0;
    // a phone gets one window: the character on the left, the backpack or crafting on the right
    this.phone = phoneLayout();
    this.root.classList.toggle('phone', this.phone);
    const [crafting, list] = this.phone ? this.renderPack() : this.renderCrafting();
    this.root.replaceChildren(this.phone ? this.renderCharacter() : this.renderInventory(), crafting);
    if (list) list.scrollTop = scroll;
    // the tab rail and the filter chips scroll on a phone: keep their place, with the chosen chip in view
    for (const [sel, left, top] of strips) {
      const strip = crafting.querySelector(sel);
      if (!strip) continue;
      strip.scrollLeft = left;
      strip.scrollTop = top;
      keepInView(strip, strip.querySelector('.active'));
    }
    const nextInvScroll = this.root.querySelector('.inv-scroll');
    if (nextInvScroll) nextInvScroll.scrollTop = invScroll;
    const nextStored = this.root.querySelector('.storage');
    if (nextStored) nextStored.scrollTop = stored;
    this.fit();
    refreshTip(); // the slot under the mouse was just redrawn
  }

  // On a window too narrow for both cards side by side, shrink the pair to fit instead of letting
  // one slide over the other. Phones have their own layout and are left alone.
  fit() {
    const r = this.root;
    r.style.transform = '';
    r.style.setProperty('--fit', 1);
    if (!this.open || matchMedia('(pointer: coarse)').matches) return;
    const wide = [...r.children].reduce((sum, c) => sum + c.offsetWidth, 0) + 22 * (r.children.length - 1);
    const k = Math.min(1, (innerWidth - 28) / wide);
    // scaled about its middle, so it stays centred on the screen
    r.style.setProperty('--fit', k.toFixed(3));
    if (k < 1) r.style.transform = `translate(-50%, -50%) scale(${k.toFixed(3)})`;
  }
}
