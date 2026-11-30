import { ITEMS, ARMOR_SLOTS, armourBlock } from '../game/items.js';
import { RECIPES, ingredients } from '../game/crafting.js';
import { Inventory } from '../game/inventory.js';
import { HOTBAR, VEHICLES } from '../game/game.js';
import { renderSlot, tipFor, waterGauge } from './hud.js';
import { refreshTip } from './tooltip.js';
import { iconURL } from './icons.js';
import { ENHANCEMENTS, fits } from '../game/enhance.js';
import { touchDrag } from './dragswap.js';
import { equipSetView, gearRepairView, gearUpgradeView, outfitRecipeView, sortClothing, wornView, armorSetGroups } from './gear-view.js';
import { setView } from './set-view.js';
import { setOf, PART_PIECES } from '../game/sets.js';
import { badgeURL } from './set-badges.js';
import { OBJECTS, keepsLeftovers } from '../world/objects.js';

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

// Which tab a recipe sits under.
const VEHICLE_PARTS = ['wheel', 'axle', 'engine', 'steering_wheel', 'seat', 'sail', 'rudder', 'oar', 'ballast_tank', 'viewport', 'propeller',
  'handlebars', 'car_body', 'big_wheel', 'tracks', 'armor_plate', 'turret', 'cannon', 'landing_gear', 'wing', 'flight_controls', 'fuel_tank',
  'rotor', 'landing_skids'];
const VEHICLE_SUPPLIES = ['empty_canister', 'fuel_canister', 'repair_kit']; // listed under Vehicles, after the builds
const recipeFor = (id) => RECIPES.find((r) => r.out === id);
/**
 * Resolves the crafting menu tab identifier for a given recipe.
 *
 * How: Inspects the recipe output item definition (`ITEMS[r.out]`) in priority order so
 * vehicle items/parts go to `vehicles`, protective armor and bags go to `armor`, cosmetic
 * outfits go to `clothing`, and remaining items route to `build`, `weapons`, `tools`, `food`, or `materials`.
 * Why: Separating `armor` from `clothing` keeps functional protective gear and 5-piece sets
 * distinct from cosmetic/perk outfits in the crafting panel.
 * Benefits:
 * - Players can browse armor sets without scrolling past 20 outfit recipes.
 * - Keeps `categoryOf` pure and testable outside the browser DOM.
 *
 * @param {Object} r - Recipe object from `RECIPES`.
 * @returns {string} Crafting tab id (`'vehicles' | 'armor' | 'clothing' | 'build' | 'weapons' | 'tools' | 'food' | 'materials'`).
 */
export const categoryOf = (r) => {
  const def = ITEMS[r.out];
  if (def.vehicle || def.glide || VEHICLE_PARTS.includes(r.out) || VEHICLE_SUPPLIES.includes(r.out)) return 'vehicles';
  if (def.armor) return 'armor';
  if (def.outfit) return 'clothing';
  if (def.place || def.floor || def.roof) return 'build';
  if (def.weapon || def.ranged || def.arrow || def.magic) return 'weapons';
  if (def.tool || def.flask || def.vehicle || def.glide || def.light) return 'tools';
  if (def.food) return 'food';
  return 'materials';
};
const TABS = [['all', 'All'], ['tools', 'Tools'], ['weapons', 'Weapons'], ['materials', 'Materials'], ['build', 'Building'], ['vehicles', 'Vehicles'], ['armor', 'Armor'], ['clothing', 'Clothing'], ['food', 'Cooking'], ['enhance', 'Enhance']];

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

  show(chestPos = null) {
    const obj = chestPos && this.game.world.getAt(chestPos.x, chestPos.z, chestPos.l ?? 0);
    const leftovers = keepsLeftovers(obj); // a hoard that did not all fit
    this.chest = obj?.t === 'chest' || obj?.t === 'cabinet' || obj?.t === 'lostbag' || leftovers ? new Inventory(0, obj.items) : null;
    this.chestPos = this.chest ? chestPos : null;
    this.chestTitle = leftovers ? OBJECTS[obj.t].name : this.chest?.slots.length > 18 ? 'Your dropped pack' : 'Chest';
    this.root.classList.remove('hidden');
    this.render();
  }

  hide() {
    this.root.classList.add('hidden');
    this.chest = null;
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

  // A grid of slots over `inv`; shift-click sends a stack to `other`.
  grid(inv, order, other, cls = '') {
    const grid = el('div', 'grid ' + cls);
    for (const i of order) {
      const slot = el('div', 'slot');
      // the can's and the flask's water is the player's, so only their own pack shows it
      renderSlot(slot, inv.slots[i], inv === this.game.inv ? waterGauge(inv.slots[i], this.game.player) : null);
      if (inv === this.game.inv) {
        if (i < HOTBAR) slot.dataset.key = i + 1;
        if (i === this.game.selected) slot.classList.add('selected');
        slot.addEventListener('mouseenter', () => (this.hover = i));
        slot.addEventListener('mouseleave', () => (this.hover = null));
      }
      slot.addEventListener('mousedown', (e) => {
        const game = this.game, s = inv.slots[i];
        // Shift + click an inventory item (no chest open): equip or wear it.
        if (e.shiftKey && inv === game.inv && !this.chest && !game.cursor) {
          if (s) game.equip(i);
          return;
        }
        game.clickSlot(inv, i, e.button === 2 ? 2 : 0, e.shiftKey, other);
      });
      // on touch, drag a stack onto another slot to move it there or swap the two
      slot.slotRef = { inv, i };
      touchDrag(slot, (target) => {
        const to = target.slotRef;
        if (!to || game.cursor) return;
        game.clickSlot(inv, i, 0, false, other); // pick the stack up
        game.clickSlot(to.inv, to.i, 0, false, other); // put it down there
        if (game.cursor) game.clickSlot(inv, i, 0, false, other); // what it displaced goes where it came from
      });
      grid.append(slot);
    }
    return grid;
  }

  // ---- left card: chest (if open), worn items, inventory, hotbar ----
  renderInventory() {
    const game = this.game, inv = game.inv;
    const card = el('div', 'card inventory');
    if (this.chest) {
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
      card.append(head, this.grid(this.chest, range(this.chest.slots.length), inv));
    }

    const head = el('header');
    const purse = el('span', 'purse');
    const coin = el('img');
    coin.src = iconURL('coin');
    purse.title = 'Glade coins: kept in your purse, they take no bag space';
    purse.append(coin, String(inv.coins ?? 0));
    head.append(el('h2', '', 'Inventory'), el('span', 'count', `${inv.slots.filter(Boolean).length}/${game.capacity}`), purse);
    const sort = el('button', 'chip', 'Sort');
    sort.addEventListener('click', () => game.sortInventory());
    head.append(sort);
    card.append(head);

    const worn = el('div', 'worn');
    const wornSlots = wornView({ armor: game.armor.slots, outfit: game.outfit });
    const sets = setView(game.setProgress);
    wornSlots.armor.forEach(({ label, slot: piece, index }) => {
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
      worn.append(slot);
    });
    // the physical outfit sits apart from protective armor: its perk is separate from armor and enhancements
    const outfitSlot = el('div', 'slot outfit-slot');
    outfitSlot.dataset.label = wornSlots.outfit.label;
    renderSlot(outfitSlot, wornSlots.outfit.slot);
    if (!wornSlots.outfit.slot) outfitSlot.dataset.tip = wornSlots.outfit.empty;
    outfitSlot.setAttribute('role', 'button');
    outfitSlot.setAttribute('aria-label', wornSlots.outfit.slot ? `Outfit: ${ITEMS[wornSlots.outfit.slot.id].name}` : 'Outfit slot, empty');
    outfitSlot.addEventListener('mousedown', () => game.clickOutfit());
    worn.append(outfitSlot);
    worn.append(el('b', 'armor-total', `Armor ${game.defense} · stops ${Math.round(armourBlock(game.defense) * 100)}%`));
    const trash = el('div', 'slot trash', '✕');
    trash.dataset.label = 'discard';
    trash.dataset.tip ='Pick up a stack and click here to throw it away';
    trash.addEventListener('mousedown', () => game.trashCursor());
    worn.append(trash);
    card.append(worn);
    // the armor sets being worn: how many pieces, and what that gives
    if (sets.length) {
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
      card.append(line);
    }

    // Only the slots you can carry are shown: a worn bag adds rows.
    // More than five rows scroll, so a big bag does not push the hotbar off the card.
    card.append(this.grid(inv, range(game.capacity - HOTBAR, HOTBAR), this.chest, 'storage'));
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
    // an outfit says its rarity and fixed perk in words, so neither depends on colour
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
   * Renders the Armor crafting tab with collapsible dropdowns per armor set and a trailing section for bags & utility gear.
   *
   * How: Computes known armor recipes and readiness, groups them via `armorSetGroups()`, and renders
   * a `.group.armor-set` header for each craftable set showing its emblem badge, name, ready/owned piece summary,
   * and 5-piece icon strip; expanding a header reveals `.group-rows` with all five pieces (`head`, `body`, `arms`, `legs`, `feet`).
   * Why: Prevents arm/leg set pieces from appearing isolated from their head/body/feet counterparts and lets
   * players quickly check set bonuses and craft missing parts of any set.
   * Benefits:
   * - Groups every 5-piece craftable set together cleanly so no piece appears missing.
   * - Preserves open/collapsed state across crafts and inventory updates via `this.openGroups`.
   * - Supports keyboard toggling (`Enter` / `Space`) and rich set-bonus tooltips.
   *
   * @param {HTMLElement} list - Scrollable `.list` container inside the crafting card.
   * @param {Set<string>} stations - Crafting stations near the player (`'workbench'`, `'campfire'`).
   */
  armorGroups(list, stations) {
    const game = this.game;
    const known = RECIPES.filter((r) => categoryOf(r) === 'armor' && game.knowsRecipe(r));
    const ready = new Map(known.map((r) => [r, game.canMake(r, stations)]));
    const { sets, other } = armorSetGroups(known, ready, { onlyReady: this.onlyReady });

    for (const group of sets) {
      const key = 'armor:' + group.id;
      const open = this.openGroups.has(key);
      const head = el('div', 'group armor-set' + (open ? ' open' : ''));
      head.style.setProperty('--set', group.colour);
      head.setAttribute('role', 'button');
      head.setAttribute('aria-expanded', String(open));
      head.tabIndex = 0;
      head.tip = {
        name: group.name + ' set',
        count: 1,
        kind: `Armor set · ${group.total} pieces`,
        stats: [],
        color: group.colour,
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
      const pillText = group.craftableCount > 0 ? `${group.craftableCount}/${group.total} ready` : `${group.total} pieces`;
      title.append(el('i', 'have' + (group.craftableCount > 0 ? ' met' : ''), pillText));
      body.append(title);

      const strip = el('div', 'needs piece-strip');
      for (const r of group.pieces) {
        const owned = game.inv.count(r.out) > 0 || game.armor.slots.some((s) => s?.id === r.out);
        const can = !!ready.get(r);
        const chip = el('span', owned ? 'owned' : can ? '' : 'missing');
        withTip(chip, r.out);
        chip.append(icon(r.out));
        if (owned) chip.append('✓');
        strip.append(chip);
      }
      body.append(strip);

      const equipState = equipSetView({ id: group.id, name: group.name, pieces: group.pieceIds }, game.inv.slots, game.armor.slots);
      const equip = el('button', 'craft-btn assemble', equipState.label);
      equip.disabled = !equipState.can;
      equip.dataset.tip = equipState.tip;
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
      if (!open) continue;
      const inner = el('div', 'group-rows');
      for (const r of group.visiblePieces) inner.append(this.recipeRow(r, stations));
      list.append(inner);
    }

    if (other.length) {
      list.append(el('h3', 'group-title', 'Bags & Gear'));
      for (const r of other) list.append(this.recipeRow(r, stations));
    }
    if (!sets.length && !other.length) {
      list.append(el('p', 'note', this.onlyReady ? 'Nothing you can make here yet. Gather more, or stand near a workbench or campfire.' : 'Nothing in this group.'));
    }
  }

  renderCrafting() {
    const game = this.game;
    const stations = game.stationsNear();
    const card = el('div', 'card crafting');

    const head = el('header');
    head.append(el('h2', '', 'Crafting'));
    const badges = el('div', 'badges');
    for (const station of ['workbench', 'campfire']) {
      const on = stations.has(station);
      badges.append(el('span', 'badge' + (on ? ' on' : ''), on ? `✓ At ${station}` : `No ${station}`));
    }
    const close = el('button', 'close', '✕');
    close.dataset.tip ='Close (Tab or Esc)';
    close.addEventListener('click', () => this.hide());
    head.append(badges, close);
    card.append(head);

    const tabs = el('div', 'tabs');
    for (const [id, label] of TABS) {
      const b = el('button', 'chip' + (id === this.tab ? ' active' : ''), label);
      b.addEventListener('click', () => {
        this.tab = id;
        this.render();
      });
      tabs.append(b);
    }
    card.append(tabs);

    const only = el('label', 'only');
    const box = el('input');
    box.type = 'checkbox';
    box.checked = this.onlyReady;
    box.addEventListener('change', () => {
      this.onlyReady = box.checked;
      this.render();
    });
    only.append(box, 'Only show what I can make');
    card.append(only);

    if (this.tab === 'enhance') {
      // enhancements go on whatever tool or weapon is in the hand
      const held = game.held, def = held ? ITEMS[held.id] : null;
      card.append(el('p', 'note', def && (def.uses || (def.armor && def.armor !== 'back'))
        ? `In hand: ${def.name}${held.e ? ' (' + ENHANCEMENTS[held.e].name + ')' : ''}. A new enhancement replaces the old one.`
        : 'Hold a tool, a weapon or a piece of armour, then choose what to work into it. Creatures and animals drop what most of these need.'));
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
      if (!wornGear) list.append(el('p', 'note', 'Wear armour to upgrade or repair it here. Bags take no upgrade.'));
      list.append(el('h3', 'group-title', 'Tool or weapon in hand'));
      for (const [id, e] of Object.entries(ENHANCEMENTS)) {
        const can = fits(id, def) && held.e !== id && Object.entries(e.cost).every(([item, n]) => game.inv.has(item, n));
        const row = el('div', 'recipe' + (can ? '' : ' dim'));
        const gem = el('i', 'gem big');
        gem.style.background = '#' + e.color.toString(16).padStart(6, '0');
        const body = el('div', 'body');
        body.append(el('b', '', e.name), el('small', '', e.text + (e.on === 'weapon' ? ' · weapons only' : e.on === 'armor' ? ' · armour and clothing' : id === 'lasting' ? ' · tools, weapons and armour' : '')));
        const needs = el('div', 'needs');
        for (const [item, n] of Object.entries(e.cost)) {
          const have = game.inv.count(item);
          const chip = el('span', have >= n ? '' : 'missing');
          withTip(chip, item);
          chip.append(icon(item), `${Math.min(have, 999)}/${n}`);
          needs.append(chip);
        }
        body.append(needs);
        const apply = el('button', 'craft-btn', held?.e === id ? 'Applied' : 'Apply');
        apply.disabled = !can;
        apply.addEventListener('click', () => game.enhance(id));
        row.append(gem, body, apply);
        list.append(row);
      }
      card.append(list);
      return [card, list];
    }
    if (this.tab === 'vehicles') {
      const list = el('div', 'list');
      this.vehicleGroups(list, stations);
      card.append(list);
      card.append(el('p', 'note keep', 'With the frame and every part in your pack, Assemble builds the vehicle. Or set the frame down and fit each part with Use (F).'));
      return [card, list];
    }
    if (this.tab === 'armor') {
      const list = el('div', 'list');
      this.armorGroups(list, stations);
      card.append(list);
      card.append(el('p', 'note', 'Open a set to craft its six pieces. Pick a recipe and press Craft.'));
      return [card, list];
    }
    const ready = new Map(RECIPES.map((r) => [r, game.canMake(r, stations)]));
    const shown = RECIPES.filter((r) => game.knowsRecipe(r) && (this.tab === 'all' || categoryOf(r) === this.tab) && (!this.onlyReady || ready.get(r)));
    shown.sort((a, b) => ready.get(b) - ready.get(a)); // what you can make comes first
    // Clothing lists outfits from Normal to Mythic
    const ordered = this.tab === 'clothing' ? sortClothing(shown, ready) : shown;
    const list = el('div', 'list');
    if (ordered.length) for (const r of ordered) list.append(this.recipeRow(r, stations));
    else list.append(el('p', 'note', this.onlyReady ? 'Nothing you can make here yet. Gather more, or stand near a workbench or campfire.' : 'Nothing in this group.'));
    card.append(list);
    card.append(el('p', 'note', 'Pick a recipe and press Craft. Hold Shift to make 10.'));
    return [card, list];
  }

  render() {
    this.renderCursor();
    if (!this.open) return;
    const scroll = this.root.querySelector('.list')?.scrollTop ?? 0;
    const stored = this.root.querySelector('.storage')?.scrollTop ?? 0;
    const [crafting, list] = this.renderCrafting();
    this.root.replaceChildren(this.renderInventory(), crafting);
    list.scrollTop = scroll;
    this.root.querySelector('.storage').scrollTop = stored;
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
