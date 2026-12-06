import { ITEMS, FLASK_DRINKS, ARMOR_SLOTS, ARMOR_SHOWN } from '../game/items.js';
import { GOALS, rewardText } from '../game/goals.js';
import { xpToNext, MAX_LEVEL, STATS } from '../game/progress.js';
import { gearBonus, gearRank } from '../game/gear.js';
import { RARITIES, OUTFITS } from '../game/outfits.js';
import { unlockRuleOf, isFeatureUnlocked } from '../game/unlocks.js';
import { getGuideStep } from '../game/guide-story.js';
import { autoNeedAction } from './touch-actions.js';
import { setTip, hexOf } from './set-view.js';
import { weaponSourceBadges, tierPieceHuntInfo } from './weapon-view.js';
import { isWeaponItem } from '../game/weapons.js';
import { setOf, SETS, PART_PIECES } from '../game/sets.js';
import { vehicleMeters } from './vehicle-view.js';
import { HOTBAR, CAN_CAPACITY } from '../game/game.js';
import { OBJECTS } from '../world/objects.js';
import { cropFor } from '../world/crops.js';
import { iconURL } from './icons.js';
import { ENHANCEMENTS, fits } from '../game/enhance.js';
import { MAX_HEAT, MAX_BOUNTY, EXTREME_AT, TILES_PER_HELMET } from '../game/law.js';
import { resolveMusicMood } from '../game/mercenaries.js';
import { inExileSanctuary } from '../world/exile-city.js';
import { helmetIcon } from './bounty.js';
import { TITLE_RARITY, compareRarity } from '../game/titles.js';
import { CommandBar } from './command-bar.js';
import { touchDrag } from './dragswap.js';
import { MOUSE_LEFT, MOUSE_RIGHT, keyed } from './tooltip.js';
import { onPress } from './touch-look.js';
import { MAX_QUESTS } from '../game/quests.js';
import { BREAKOUT_GUIDE_ID, WORLD_STORY_GUIDE_ID } from '../game/guide.js';
import { jobRank, RANK } from '../game/guild.js';
import { settings, keyName } from '../settings.js';

const $ = (id) => document.getElementById(id);

export function objectToolVerb(tool, obj) {
  if (!obj) return tool === 'hoe' ? 'Till' : tool === 'shovel' ? 'Dig' : 'Tool';
  if (obj.t === 'soil') {
    if (obj.crop >= cropFor(obj).days) return 'Harvest';
    return obj.crop < 0 && tool === 'hoe' ? 'Restore ground' : 'Tool';
  }
  const def = OBJECTS[obj.t];
  if (def.pick && !(obj.t === 'bush' && tool === 'axe')) return obj.t === 'bush' ? 'Gather berries' : 'Pick up';
  if (def.tool === 'axe') return 'Chop';
  if (def.tool === 'pickaxe') return 'Mine';
  if (def.guild || obj.fixed) return 'Tool'; // the guild's board, Hesper's camp and the seal stones stay where they are
  return obj.placed ? 'Take' : 'Tool';
}

const KINDS = [['questItem', 'Quest item'], ['weapon', 'Weapon'], ['tool', 'Tool'], ['food', 'Food'], ['flask', 'Drink'], ['armor', 'Worn'], ['vehicle', 'Vehicle'], ['plant', 'Seeds'],
  ['roof', 'Building'], ['floor', 'Building'], ['buildingBlock', 'Building'], ['place', 'Building']];
const hexColor = (n) => '#' + n.toString(16).padStart(6, '0');

// The item card the themed tooltip draws (see tooltip.js).
export function tipFor(slot) {
  const def = ITEMS[slot.id], stats = [], outfit = !!def.outfit;
  // Enchantments apply to weapons/tools, non-bag armor, or wearable-runed clothing outfits.
  const e = slot.e && fits(slot.e, def) ? ENHANCEMENTS[slot.e] : null;
  const gear = gearBonus(slot), rank = gear ? gearRank(slot) : 0;
  if (def.food) stats.push(['Food', '+' + def.food]);
  if (def.water) stats.push(['Water', '+' + def.water]);
  if (def.weapon) stats.push(['Damage', def.weapon]);
  if (def.ranged) stats.push(['Ranged', def.ranged.damage], [def.ranged.reload ? 'Reload' : 'Draw', `${def.ranged.reload ?? def.ranged.draw}s`]);
  if (def.magic) stats.push(['Magic', def.magic.damage], ['Mana', def.magic.mana], ['Range', `${def.magic.range}m`]);
  if (def.power) stats.push(['Strength', def.power]);
  const armour = (def.def ?? 0) + (def.armor ? ENHANCEMENTS[slot.e]?.def ?? 0 : 0);
  if (armour) stats.push(['Armor', armour]);
  if (gear) stats.push([STATS[gear.stat].name, '+' + gear.value]);
  if (outfit) stats.push(['Outfit perk', `+${def.outfitValue} ${STATS[def.stat].name}`]);
  if (def.bag) stats.push(['Slots', def.bag === Infinity ? 'No limit' : '+' + def.bag]);
  if (def.uses) stats.push(['Uses left', `${slot.d ?? def.uses} / ${def.uses}`]);
  const weaponTraits = isWeaponItem(def)
    ? weaponSourceBadges(slot.id).map((b) => ({ label: b.label, text: b.fullText, tone: b.tone }))
    : [];
  const outfitDef = outfit ? OUTFITS[slot.id] : null;
  if (outfitDef?.effectText) weaponTraits.push({ label: 'Effect', text: outfitDef.effectText, tone: 'outfit' });
  if (def.questUnlock && !isWeaponItem(def)) {
    const rule = unlockRuleOf(def.questUnlock);
    if (rule) weaponTraits.push({ label: 'Unlock', text: rule.label, tone: 'quest' });
  }
  const tierHunt = def.tierSet ? tierPieceHuntInfo(slot.id) : null;
  if (tierHunt) weaponTraits.push({ label: 'Hunt', text: tierHunt.fullText, tone: 'hunt' });
  return {
    name: def.name + (rank ? ' +' + rank : ''),
    count: slot.n ?? 1,
    kind: outfit ? 'Outfit · ' + RARITIES[def.rarity].label : def.armor ? 'Worn on the ' + def.armor : def.ranged ? 'Ranged weapon' : def.magic ? 'Magic weapon' : KINDS.find(([key]) => def[key])?.[1] ?? 'Material',
    stats,
    wear: def.uses ? Math.max(0, (slot.d ?? def.uses) / def.uses) : undefined,
    traits: weaponTraits.length ? weaponTraits : undefined,
    enh: e ? { name: e.name, text: e.text, color: hexColor(e.color) } : null,
    color: e ? hexColor(e.color) : '',
    note: def.hint ? touchWords(def.hint, rmbWord(def)) : '',
    set: setTip(slot.id),
  };
}

// What the right mouse button does with this item in hand.
export function secondaryVerb(def) {
  if (!def) return '';
  if (def.food) return 'Eat';
  if (def.armor || def.outfit) return 'Wear';
  if (def.flask) return 'Drink';
  if (def.map) return 'Mark treasure';
  if (def.vehicle) return ['boat', 'cutter', 'galleon', 'submarine', 'rowboat'].includes(def.vehicle) ? 'Launch' : def.frame ? 'Set down' : 'Park';
  if (def.roof) return 'Roof over';
  if (def.buildingBlock) return 'Place block';
  if (def.floor) return 'Lay floor';
  if (def.place) return 'Place';
  if (def.lay) return 'Lay';
  if (def.light) return 'Set torch';
  if (def.plant) return 'Plant';
  if (def.tool === 'can') return 'Water';
  if (def.tool === 'bucket') return def.full ? 'Pour' : 'Fill';
  return '';
}

// Fills a slot element with an item icon and count. Nothing is rebuilt while the slot holds the same
// thing, so hovering and transitions are not interrupted by the HUD's regular refresh.
export const slotSignature = (slot) => (slot ? `${slot.id}|${slot.n}|${slot.d}|${slot.e}|${slot.u}` : '');

/**
 * Computes the water gauge `{ n, max }` for a watering can or any tier of water flask/cask.
 *
 * How: Reads `player.water` for watering cans (`CAN_CAPACITY`) and `player.flask` for flasks,
 * clamping finite capacities to the slot item's `drinks` limit and returning `{ n: Infinity, max: Infinity }`
 * for the magical infinite water cask.
 * Why: Supports 5 progressive flask tiers in both the hotbar and inventory panels.
 * Benefits:
 * - Displays accurate per-tier fill levels even if the player carries multiple flasks.
 * - Clearly distinguishes the infinite water cask from finite flasks.
 *
 * @param {Object|null} slot - Item stack `{ id, n }`.
 * @param {Object} player - Player state containing `water` and `flask` counts.
 * @returns {{ n: number, max: number }|null} Water gauge data or `null` for non-water items.
 */
export function waterGauge(slot, player) {
  const def = slot && ITEMS[slot.id];
  if (def?.tool === 'can') return { n: player.water ?? 0, max: CAN_CAPACITY };
  if (def?.flask) {
    const max = def.drinks ?? FLASK_DRINKS;
    if (max === Infinity) return { n: Infinity, max: Infinity };
    return { n: Math.min(max, player.flask ?? 0), max };
  }
  return null;
}

/**
 * Renders an item slot's icon, durability/wear bar, enhancement gem, upgrade rank, stack count, and water gauge.
 *
 * How: Short-circuits via `slotSignature(slot)` when nothing visual changed, otherwise rebuilds the slot's
 * child nodes and attaches tooltip metadata. Durable armor items always render their life bar (defaulting
 * missing `slot.d` to full `uses`), while tools/weapons render it once `slot.d` is present.
 * Why: Gives every armor piece a clear tool-style durability life bar across inventory, worn slots, and HUD.
 * Benefits:
 * - Players can see armor health at a glance in both Inventory and HUD gear slots without opening tooltips.
 * - Preserves DOM-caching performance so hover cards and animations are never disrupted on steady ticks.
 *
 * @param {HTMLElement} el - Target `.slot` container element.
 * @param {Object|null} slot - Item stack `{ id, n, d?, e?, u? }` or `null`.
 * @param {{ n: number, max: number }|null} [gauge=null] - Optional water gauge for cans/flasks.
 */
export function renderSlot(el, slot, gauge = null) {
  const sig = slotSignature(slot) + (gauge ? `|${gauge.n}/${gauge.max}` : '');
  const old = el.dataset.sig;
  if (old === sig) return;
  // a new item, or a stack that grew, gives a little bounce
  const [oldId, oldN] = (old ?? '').split('|');
  if (slot && old !== undefined && el.animate && (oldId !== slot.id || slot.n > +oldN)) el.animate([{ transform: 'scale(1.14)' }, { transform: 'scale(1)' }], { duration: 160, easing: 'ease-out' });
  el.dataset.sig = sig;
  el.replaceChildren();
  el.tip = slot ? tipFor(slot) : null;
  if (!slot) return;
  const img = document.createElement('img');
  img.src = iconURL(slot.id);

  img.draggable = false;
  el.append(img);
  const def = ITEMS[slot.id], uses = def.uses;
  if (uses && (slot.d !== undefined || def.armor)) {
    // wear bar: green when fresh, yellow when worn, red when nearly broken
    const bar = document.createElement('u');
    const left = Math.max(0, (slot.d ?? uses) / uses);
    bar.style.width = Math.round(left * 100) + '%';
    bar.style.background = left > 0.5 ? '#7ad04f' : left > 0.2 ? '#f2c94c' : '#e8505b';
    el.append(bar);
  }
  if (slot.e && ENHANCEMENTS[slot.e]) {
    // a small gem in the corner marks an enhanced tool
    const gem = document.createElement('i');
    gem.className = 'gem';
    gem.style.background = '#' + ENHANCEMENTS[slot.e].color.toString(16).padStart(6, '0');
    el.append(gem);
  }
  if (gearRank(slot) && gearBonus(slot)) {
    // an upgraded piece of gear wears its rank in the corner
    const rank = document.createElement('span');
    rank.className = 'rank';
    rank.textContent = '+' + gearRank(slot);
    el.append(rank);
  }
  if (slot.n > 1) {
    const n = document.createElement('span');
    n.textContent = slot.n;
    el.append(n);
  }
  if (gauge) {
    const level = document.createElement('i'), fill = document.createElement('b'), count = document.createElement('span');
    level.className = 'water-level';
    const inf = gauge.max === Infinity;
    fill.style.width = (inf ? 100 : Math.round((Math.max(0, gauge.n) / gauge.max) * 100)) + '%';
    level.append(fill);
    count.className = 'water-count' + (!inf && gauge.n <= 0 ? ' empty' : '') + (inf ? ' infinite' : '');
    count.textContent = inf ? '∞' : `${gauge.n}/${gauge.max}`;
    el.append(level, count);
  }
}

function segments(parent) {
  return Array.from({ length: 10 }, () => {
    const seg = document.createElement('i');
    seg.append(document.createElement('b'));
    parent.append(seg);
    return seg.firstChild;
  });
}

// Ten segments always stand for the whole bar, however large max has grown.
const setBar = (segs, value, max = 10) => segs.forEach((s, i) => (s.style.width = Math.round(Math.max(0, Math.min(1, (value * 10) / max - i)) * 100) + '%'));

const RING = 2 * Math.PI * 45; // length of the portrait's experience ring, in its own units

// The character's face as 16 x 16 pixel art, in the look made on the character screen.
// canvas: where to draw it; the portrait in the corner of the screen unless told otherwise.
export function drawFace(look, canvas = $('face')) {
  const c = canvas.getContext('2d');
  const css = (n) => '#' + n.toString(16).padStart(6, '0');
  const fill = (color, x, y, w, h) => {
    c.fillStyle = css(color);
    c.fillRect(x, y, w, h);
  };
  const shade = (n, k) => (((n >> 16) * k) << 16) | ((((n >> 8) & 255) * k) << 8) | ((n & 255) * k);
  const mix = (a, b, k) => {
    const ch = (shift) => Math.round(((a >> shift) & 255) * (1 - k) + ((b >> shift) & 255) * k) << shift;
    return ch(16) | ch(8) | ch(0);
  };
  const { skin, hair, style } = look, accent = look.accent ?? 0xd9534f;
  c.clearRect(0, 0, 16, 16);
  fill(look.shirt, 3, 14, 10, 2); // shoulders
  fill(shade(skin, 0.86), 6, 13, 4, 1); // neck
  if (look.accessory === 'scarf') fill(accent, 4, 13, 8, 1);
  fill(skin, 3, 4, 10, 9); // face
  if (style === 'mohawk') fill(hair, 7, 0, 2, 5);
  else if (style !== 'bald') {
    fill(hair, 3, 2, 10, 3); // hair on top
    fill(hair, 2, 3, 1, 4);
    fill(hair, 13, 3, 1, 4);
    if (style === 'windswept') {
      fill(hair, 5, 1, 5, 2);
      fill(hair, 9, 0, 2, 2);
      fill(hair, 7, 5, 2, 1);
      fill(hair, 12, 4, 3, 2);
      fill(hair, 14, 6, 2, 1);
    } else if (style === 'long') {
      fill(hair, 2, 5, 2, 9);
      fill(hair, 12, 5, 2, 9);
    } else if (style === 'bob') {
      fill(hair, 2, 5, 2, 6);
      fill(hair, 12, 5, 2, 6);
      fill(hair, 3, 5, 10, 1);
    } else if (style === 'braids') {
      fill(hair, 2, 5, 1, 9);
      fill(hair, 13, 5, 1, 9);
    } else if (style === 'ponytail') fill(hair, 13, 6, 2, 5);
    else if (style === 'tuft' || style === 'bun') fill(hair, 6, 0, 4, 2);
    else if (style === 'spiky') {
      fill(hair, 4, 1, 2, 1);
      fill(hair, 7, 0, 2, 2);
      fill(hair, 10, 1, 2, 1);
    } else fill(hair, 3, 5, 2, 1); // a short fringe
  }
  if (look.mark === 'blush') {
    fill(mix(skin, 0xe8606e, 0.5), 4, 10, 2, 1);
    fill(mix(skin, 0xe8606e, 0.5), 10, 10, 2, 1);
  } else if (look.mark === 'freckles') {
    for (const [x, y] of [[4, 10], [5, 11], [10, 11], [11, 10]]) fill(mix(skin, 0x5a2f1a, 0.4), x, y, 1, 1);
  } else if (look.mark === 'scar') fill(mix(skin, 0x9a3038, 0.55), 11, 6, 1, 5);
  else if (look.mark === 'paint') {
    fill(accent, 4, 10, 3, 1);
    fill(accent, 9, 10, 3, 1);
  }
  if (look.brows === 'bold') {
    fill(shade(hair, 0.8), 5, 7, 2, 1);
    fill(shade(hair, 0.8), 9, 7, 2, 1);
  }
  fill(look.eyes ?? 0x2b2b33, 5, 8, 2, 2); // eyes
  fill(look.eyes ?? 0x2b2b33, 9, 8, 2, 2);
  fill(0xffffff, 5, 8, 1, 1);
  fill(0xffffff, 9, 8, 1, 1);
  if (look.beard === 'stubble') fill(mix(skin, hair, 0.4), 4, 11, 8, 2);
  else if (look.beard === 'full') fill(hair, 3, 10, 10, 3);
  else if (look.beard === 'goatee') fill(hair, 7, 12, 2, 1);
  if (look.beard === 'moustache' || look.beard === 'goatee') fill(hair, 6, 10, 4, 1);
  fill(shade(skin, 0.72), 7, 11, 2, 1); // mouth
  if (look.accessory === 'headband') fill(accent, 3, 5, 10, 1);
  else if (look.accessory === 'glasses') fill(accent, 4, 7, 8, 1);
  else if (look.accessory === 'hat') {
    fill(accent, 3, 0, 10, 3);
    fill(shade(accent, 0.85), 1, 3, 14, 1);
  }
}

// On a touch screen there are no keys or mouse buttons, so messages name the on-screen buttons instead.
const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const TOUCH_WORDS = [
  [/\bLMB\b/g, 'Tool'], [/\b([Pp])ress F\b/g, (m, p) => (p === 'P' ? 'Tap' : 'tap') + ' Use'], [/\bF: /g, 'Use: '], [/\(F to /g, '(Use to '],
  [/\b([Pp])ress [XC]\b/g, (m, p) => (p === 'P' ? 'Tap here' : 'tap here')], [/\bX: drink\b/g, 'Tool: drink'],
  [/\b([Pp])ress K\b/g, (m, p) => (p === 'P' ? 'Tap' : 'tap') + ' your portrait'], [/\b([Pp])ress M\b/g, (m, p) => (p === 'P' ? 'Tap' : 'tap') + ' the minimap'],
  [/\bclick\b/g, 'tap'], [/\bClick\b/g, 'Tap'], [/\bhold Space\b/g, 'hold Jump'], [/\bHold Shift\b/g, 'Hold Run'], [/\bShift\b/g, 'Run'], [/\bSpace\b/g, 'Jump'],
];
// RMB becomes the name of the touch button that does the right-click: Place, or Mark for a treasure map
// (a map is not set down in the world, so "Place" told the player the wrong thing).
export const touchWords = (text, rmb = 'Place') => (TOUCH ? TOUCH_WORDS.reduce((s, [from, to]) => s.replace(from, to), text.replace(/\bRMB\b/g, rmb)) : text);
const rmbWord = (def) => (def?.map ? 'Mark' : 'Place');

// Renders a per-path Gemini visual card for HUD path rows. The card holds the scene prompt
// as data so it can be swapped for an actual Gemini image URL later, and is styled with the
// path's accent colour. Returns null when the path has no scene.
function renderPathVisual(pathId, game) {
  const scene = game.questlines?.sceneFor?.(pathId) ?? null;
  if (!scene) return null;
  const colour = game.questlines?.colourFor?.(pathId) ?? '#a8a29a';
  const card = document.createElement('div');
  card.className = 'path-visual';
  card.dataset.scene = scene;
  card.title = `Gemini scene: ${scene}`;
  const swatch = document.createElement('div');
  swatch.className = 'path-swatch';
  swatch.style.background = colour;
  const label = document.createElement('div');
  label.className = 'path-label';
  label.textContent = pathId;
  card.append(swatch, label);
  return card;
}

export class Hud {
  constructor(game) {
    this.game = game;

    this.hearts = segments($('hearts'));
    this.hunger = segments($('hunger'));
    this.thirst = segments($('thirst'));
    this.stamina = segments($('stamina'));
    this.mana = segments($('mana'));
    this.air = segments($('air'));
    this.fuel = segments($('fuel'));
    this.condition = segments($('condition'));
    // the worn gear beside the portrait, head to toe and then the bag (in ARMOR_SHOWN order)
    this.gear = ARMOR_SHOWN.map((i) => {
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.dataset.label = ARMOR_SLOTS[i];
      $('gear').append(slot);
      return slot;
    });
    this.questsCollapsed = false;
    this.questsBeforeBossFight = null;
    this.guideCollapsed = TOUCH;
    this.seenChronicle = false;
    this.touchActive = TOUCH;
    this.lastHighlightEl = null;
    const guideBox = $('guide-story');
    const guideToggle = $('guide-story-toggle');
    if (guideBox) {
      for (const ev of ['mousedown', 'pointerdown']) guideBox.addEventListener(ev, (e) => e.stopPropagation());
      guideToggle?.addEventListener('keydown', (e) => {
        if (e.key === ' ') e.stopPropagation();
      });
      const updateGuideDisclosure = () => {
        guideBox.classList.toggle('collapsed', this.guideCollapsed);
        $('guide-story-details').hidden = this.guideCollapsed;
        if (guideToggle) {
          guideToggle.setAttribute('aria-expanded', String(!this.guideCollapsed));
          guideToggle.setAttribute('aria-label', this.guideCollapsed ? 'Show guide' : 'Hide guide');
          guideToggle.textContent = this.guideCollapsed ? '+' : '−';
        }
      };
      const toggleGuide = (e) => {
        e.stopPropagation();
        this.guideCollapsed = !this.guideCollapsed;
        updateGuideDisclosure();
      };
      updateGuideDisclosure();
      guideToggle?.addEventListener('click', toggleGuide);
      guideBox.querySelector('.guide-story-head')?.addEventListener('click', (e) => {
        if (this.guideCollapsed && !e.target.closest('button')) toggleGuide(e);
      });
    }
    const questToggle = $('quests').querySelector('[data-quests-toggle]');
    questToggle.addEventListener('keydown', (e) => {
      if (e.key === ' ') e.stopPropagation(); // Space is also the default game jump key.
    });
    questToggle.addEventListener('click', (e) => {
      if (e.detail === 0) this.setQuestsCollapsed(!this.questsCollapsed);
    });

    // a job in the list, clicked or tapped: the world map opens on where it sends you, and you are guided
    // there. The button over the list opens the job menu. A long list scrolls under the wheel or a finger,
    // and the wheel then turns the list instead of zooming the view.
    onPress($('quests'), (e) => {
      if (e.target.closest?.('[data-jobs]')) return void game.emit('openjobs');
      if (e.target.closest?.('[data-quests-toggle]')) {
        this.setQuestsCollapsed(!this.questsCollapsed);
        return;
      }
      const id = e.target.closest?.('[data-id]')?.dataset.id;
      if (id?.startsWith('path:')) {
        const pathId = id.slice(5);
        if (game.questlines?.ready(pathId)) {
          game.questlines.claim(pathId);
          this.refresh();
        } else if (pathId === 'pardon') {
          game.emit('openpardon');
        } else {
          game.emit('openpaths');
        }
        return;
      }
      if (id?.startsWith('worldstory:')) {
        const qid = id.slice(11);
        if (game.worldStory?.completed?.has(qid) && !game.worldStory.claimed.has(qid)) {
          game.worldStory.claim(qid);
          this.refresh();
        } else if (e.shiftKey) {
          game.emit('openworldstory');
        } else {
          game.worldStory?.track(qid);
          game.emit('showguide', { quest: { id: WORLD_STORY_GUIDE_ID }, follow: true });
        }
        return;
      }
      if (id === BREAKOUT_GUIDE_ID) {
        return void game.emit('openquestdetail', { key: 'detail:breakout' });
      }
      if (id?.startsWith('detail:')) {
        return void game.emit('openquestdetail', { key: id });
      }
      const q = id && game.quests.active.get(id);
      if (q) game.emit('openquestdetail', { key: `detail:job:${q.id}` });
    });
    $('quests').addEventListener('wheel', (e) => {
      const list = e.currentTarget;
      if (list.scrollHeight > list.clientHeight + 1) e.stopPropagation();
    });
    // Hotbar: click a slot to select it, or drag it onto another slot to swap the two.
    this.dragFrom = null;
    addEventListener('mouseup', () => (this.dragFrom = null));
    this.slots = Array.from({ length: HOTBAR }, (_, i) => {
      const el = document.createElement('div');
      el.className = 'slot';
      el.dataset.key = i + 1;
      el.addEventListener('mousedown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        this.dragFrom = i;
        game.selected = i;
        this.refresh();
      });
      el.addEventListener('mouseup', () => {
        if (this.dragFrom === null || this.dragFrom === i) return;
        game.inv.swap(this.dragFrom, i);
        game.selected = i;
        game.emit('inv');
      });
      touchDrag(el, (target) => {
        const j = this.slots.indexOf(target);
        if (j < 0) return;
        game.inv.swap(i, j);
        game.selected = j;
        game.emit('inv');
      });
      $('hotbar').append(el);
      return el;
    });
    this.commandBar = new CommandBar(game);
    this.refresh();
  }

  /**
   * How: Applies the saved visibility state to the tracker and its arrow button.
   * Why: The player needs a way to hide or restore the tracker at any time.
   * Benefits: The tracker stays hidden until the player opens it again.
   *
   * @param {boolean} collapsed - Whether only the show arrow should be visible.
   * @returns {void}
   */
  setQuestsCollapsed(collapsed) {
    this.questsCollapsed = collapsed;
    const quests = $('quests');
    quests.classList.toggle('collapsed', collapsed);
    const btn = quests.querySelector('[data-quests-toggle]');
    if (btn) {
      btn.setAttribute('aria-expanded', String(!collapsed));
      btn.setAttribute('aria-label', collapsed ? 'Show quest tracker' : 'Hide quest tracker');
      btn.textContent = collapsed ? '→' : '←';
    }
  }

  /**
   * How: Collapses the tracker once when a phone boss fight starts and restores its earlier state afterward.
   * Why: The existing arrow should still open the tracker during the fight.
   * Benefits: A temporary collapse preserves the player's exploration layout.
   * @param {boolean} active - Whether the phone boss health bar is visible.
   * @returns {void}
   */
  setBossFight(active) {
    if (active === (this.questsBeforeBossFight !== null)) return;
    if (active) {
      this.questsBeforeBossFight = this.questsCollapsed;
      this.setQuestsCollapsed(true);
    } else {
      this.setQuestsCollapsed(this.questsBeforeBossFight);
      this.questsBeforeBossFight = null;
    }
  }

  // Fuel and Condition for the vehicle being ridden; nothing at all on foot, and no Fuel under sail.
  refreshVehicle() {
    const g = this.game, meters = vehicleMeters(g.vehicle ? g.vehicleStatus() : null);
    $('vehicle-status').classList.toggle('hidden', !meters);
    if (!meters) return;
    const show = (el, segs, meter) => {
      el.classList.toggle('hidden', !meter);
      if (!meter) return;
      setBar(segs, meter.share * 10);
      el.dataset.value = meter.text;
      el.classList.toggle('low', meter.low);
    };
    show($('fuel'), this.fuel, meters.fuel);
    show($('condition'), this.condition, meters.condition);
  }

  /**
   * Renders the player's Adventurer Guild rank emblem (`#guild-rank`) directly beneath the
   * character level pill inside `#char-left`.
   *
   * How: Reads `game.guild.rank`, `game.guild.xpBonus`, and `game.guild.done`, skips redundant DOM
   * updates via a cached signature (`this.guildRankKey`), and paints a shield crest, subtle `RANK`
   * label, and bold rank tier (`F`–`EX`) styled in `RANK[rank].colour` with metallic glow for
   * high tiers (`S`, `SS`, `SSS`, `EX`).
   * Why: Placing the Adventurer Rank directly below `Lv N` creates a crisp, prestigious RPG
   * hierarchy on the character plate without crowding the circular portrait or overlapping `+points`.
   * Benefits:
   * - Clean visual balance matching the height of `#vitals` on the right side of `#charbox`.
   * - Consistent color coding with the Guild board and Character Sheet rank ladder.
   * - Hover tooltip shows live guild XP bonus and completed guild quest count; click opens sheet.
   *
   * @returns {void}
   */
  refreshGuildRank() {
    const el = $('guild-rank');
    if (!el || !this.game.guild) return;
    const rank = this.game.guild.rank ?? 'F';
    const xpPct = Math.round((this.game.guild.xpBonus ?? 0) * 100);
    const done = this.game.guild.done ?? 0;
    const key = `${rank}|${xpPct}|${done}`;
    if (this.guildRankKey === key) return;
    this.guildRankKey = key;
    const colour = RANK[rank]?.colour ?? '#a8a29a';
    el.style.setProperty('--rank-color', colour);
    el.className = (['S', 'SS', 'SSS', 'EX'].includes(rank) ? 'high' : '') + (rank === 'EX' ? ' ex' : '');
    el.dataset.tip = `Adventurer Rank ${rank}${xpPct > 0 ? ` · +${xpPct}% experience` : ''} (${done} guild quest${done === 1 ? '' : 's'} completed)\nClick to open character sheet`;
    el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8 3.5V11c0 5.2-3.4 9.5-8 11-4.6-1.5-8-5.8-8-11V5.5L12 2z"/><path class="crest-star" d="M12 6.8l1.2 3.1 3.3.3-2.5 2.1.8 3.2L12 13.7l-2.8 1.8.8-3.2-2.5-2.1 3.3-.3z"/></svg><small class="rank-lbl">RANK</small><b class="rank-val">${rank}</b>`;
  }

  /**
   * Render the strongest equipped title as a compact badge under the gear slots.
   * Only redraws when the displayed title has changed, so hovering and animations
   * are not interrupted by the HUD's regular refresh.
   *
   * @returns {void}
   */
  refreshTitle() {
    const badge = $('title-badge');
    if (!badge) return;
    const title = this.game.titles?.displayTitle ? this.game.titles.displayTitle() : this.game.titles?.strongest();
    const key = title ? `${title.id}:${title.isCustom ? 'custom' : 'auto'}:${this.game.titles?.equipped?.size ?? 0}` : '';
    if (this.titleKey === key) return;
    this.titleKey = key;
    if (!title) {
      badge.hidden = true;
      return;
    }
    const rarity = TITLE_RARITY[title.rarity] ?? TITLE_RARITY.common;
    badge.hidden = false;
    badge.style.setProperty('--title-color', rarity.color);
    badge.style.setProperty('--title-glow', rarity.glow);
    badge.className = 'title-badge' + (title.rarity === 'legendary' || title.rarity === 'mythical' ? ' glow' : '');
    // Show only high-tier equipped titles (Epic, Legendary, Mythical) on HUD hover; lower tiers stay in Character Sheet (K)
    const equipped = this.game.titles.equippedList();
    const highTier = equipped.filter((t) => compareRarity(t.rarity, 'epic') >= 0);
    const hiddenCount = equipped.length - highTier.length;
    const tipParts = [`Displayed title: ${title.name} (${rarity.name})`];
    if (highTier.length > 0) {
      const highList = highTier.map((t) => `${t.name} (${TITLE_RARITY[t.rarity]?.name ?? t.rarity})`).join(', ');
      tipParts.push(`High-tier equipped (${highTier.length}): ${highList}`);
    }
    if (hiddenCount > 0) {
      tipParts.push(`+${hiddenCount} Rare/Uncommon/Common title${hiddenCount === 1 ? '' : 's'} hidden — view all in Character Sheet (K)`);
    }
    tipParts.push('Click for title management');
    badge.dataset.tip = tipParts.join('\n');
    badge.replaceChildren();
    const icon = document.createElement('span');
    icon.className = 'title-icon';
    const name = document.createElement('span');
    name.className = 'title-name';
    name.textContent = title.name;
    const rarityLabel = document.createElement('span');
    rarityLabel.className = 'title-rarity';
    rarityLabel.textContent = rarity.name;
    badge.append(icon, name, rarityLabel);
    this.commandBar?.refresh();
  }

  /**
   * Synchronizes all live HUD plates (goals, quests, bounty meter, clock, status prompts,
   * vitals, worn gear, portrait ring, and hotbar) with current game state.
   *
   * How: Reads `this.game` state and updates DOM elements with signature-gated diffs where
   * possible so hover tooltips and animations are preserved. The legacy top-left `#biome`
   * biome/tier pill (`Green Meadow · Lv 1–35`) was intentionally removed so players are not
   * confused by broad biome bands conflicting with named World Map regions (e.g. Dewhaven Lv 1–10).
   * Why: Keeps the top-left HUD uncluttered and consistent with the 72-region World Map naming.
   * Benefits:
   * - Eliminates conflicting region names/level ranges between the HUD and World Map.
   * - Avoids a redundant per-refresh terrain tile lookup and frees top-left space for Goals & Tasks.
   *
   * @returns {void}
   */
  refresh() {
    this.commandBar?.refresh();
    const g = this.game, p = g.player;
    const goal = g.goals.current;
    // the goal is the first section of the Goals & Tasks tracker; it leaves once every goal is done
    $('goal').hidden = !goal;
    if (goal) {
      const { done, total } = g.goals.status;
      $('goal-title').textContent = `GOAL ${g.goals.index + 1}/${GOALS.length}`;
      $('goal-text').textContent = total > 1 ? `${goal.text} (${done}/${total})` : goal.text;
      // how to do it, and what finishing it pays: the reward is the pull toward the next lesson
      const tip = touchWords(goal.tip ?? ''), reward = rewardText(goal.reward, (id) => ITEMS[id]?.name ?? id);
      if ($('goal-tip') && $('goal-tip').textContent !== tip) $('goal-tip').textContent = tip;
      if ($('goal-reward') && $('goal-reward').textContent !== reward) $('goal-reward').textContent = reward;
    } else {
      $('goal-title').textContent = 'ALL GOALS COMPLETE';
      $('goal-text').textContent = 'The glade is yours. Keep building!';
      if ($('goal-tip')) $('goal-tip').textContent = '';
      if ($('goal-reward')) $('goal-reward').textContent = '';
    }
    // the jobs taken for villagers, under the goal, and above them a disaster while one lasts and
    // every castle that wants the player, with its stars
    const jobs = g.quests.list, quests = $('quests'), dis = g.disasters.hudLine(), raid = g.raids?.hudLine();
    const wanted = g.law.list.map((w) => {
      const who = w.kind === 'castle' ? 'a soldier' : 'a guard or the Bounty HUD';
      return `Wanted ${'★'.repeat(w.heat)}${'☆'.repeat(MAX_HEAT - w.heat)}|${w.name} has placed a bounty on you. Lie low, or pay ${g.law.fine(w.key)} coins (${who})|${g.law.seen(w.key) ? 'hunted' : 'lying low'}|detail:wanted:${w.key}`;
    });
    const bountyEl = $('bounty-hud');
    if (bountyEl && g.mercenaries) {
      const mercOpen = isFeatureUnlocked(g, 'mercenaries');
      if (!mercOpen) {
        bountyEl.classList.add('hidden');
      } else {
        const bounty = g.law.bountyLevel;
        const tileProg = g.law.bountyTileProgress ?? { filled: 0, total: TILES_PER_HELMET, tiles: 0 };
        const activeHunters = g.mercenaries.bountyActive?.length ?? g.mercenaries.active?.length ?? 0;
        const totalFine = g.law.isExtreme ? g.law.exileRansom : g.law.totalFine;
        const kills = g.mercenaries.kills ?? 0;
        const hunted = bounty > 0 || activeHunters > 0 || tileProg.tiles > 0;
        const extreme = g.law.isExtreme;
        const inSanctuary = inExileSanctuary(g.gen?.exileCity, g.player.x, g.player.z);
        const mood = resolveMusicMood(g);
        const moodTag = inSanctuary ? '⚖ Velaris Sanctuary' : extreme ? g.law.tierMeta.label : mood === 'combat' ? '⚔ Combat' : mood === 'chased' ? 'Chased' : mood === 'hunted' ? 'Hunted' : '';
        const helmSlots = extreme ? MAX_BOUNTY : MAX_HEAT;
        const key = `${bounty}|${tileProg.tiles}|${activeHunters}|${totalFine}|${kills}|${hunted}|${extreme}|${inSanctuary}|${mood}`;
        bountyEl.classList.remove('hidden');
        bountyEl.classList.toggle('hunted', (bounty > 0 || activeHunters > 0) && !inSanctuary);
        bountyEl.classList.toggle('extreme', extreme);
        if (bountyEl.dataset.key !== key) {
          bountyEl.dataset.key = key;
          bountyEl.replaceChildren();
          const topRow = document.createElement('span');
          topRow.className = 'bounty-hud-top';
          const helms = document.createElement('span');
          helms.className = 'bounty-hud-helms';
          for (let i = 1; i <= helmSlots; i++) helms.append(helmetIcon(i <= bounty, i >= EXTREME_AT));
          const tileBar = document.createElement('span');
          tileBar.className = 'bounty-wanted-tiles';
          tileBar.title = `${tileProg.filled}/${tileProg.total} wanted tiles toward next Red Helmet`;
          for (let t = 0; t < tileProg.total; t++) {
            const pip = document.createElement('i');
            pip.className = 'bounty-tile' + (t < tileProg.filled ? ' on' : '') + (extreme ? ' extreme' : '');
            tileBar.append(pip);
          }
          topRow.append(helms, tileBar);
          const label = document.createElement('span');
          label.className = 'bounty-hud-label';
          label.textContent = bounty > 0 || activeHunters > 0
            ? `${moodTag ? `${moodTag} · ` : ''}${activeHunters ? `${activeHunters} hunting` : 'Bounty active'} · ${totalFine}c`
            : tileProg.tiles > 0
              ? `Wanted ${tileProg.filled}/${tileProg.total} tiles · ${totalFine}c`
              : inSanctuary ? '⚖ City of Velaris · Clean' : kills > 0 ? `Mercenaries (${kills} beaten)` : 'Mercenaries & Bounties';
          bountyEl.append(topRow, label);
        }
      }
    }
    // Progressive Journal (Your Chronicle) button unlock (Level 3+)
    const journalOpen = isFeatureUnlocked(g, 'journal');
    const chronBtn = $('btn-chronicle');
    if (chronBtn && chronBtn.hidden === journalOpen) chronBtn.hidden = !journalOpen;
    const touchChron = $('touch-chronicle');
    if (touchChron && touchChron.hidden === journalOpen) touchChron.hidden = !journalOpen;
    const tale = g.story.hudLine(); // Hesper's story, above everything else under the goal
    const ws = g.worldStory?.hudLine(); // World & Mercenary Story quest tracker
    const fort = g.worldStory?.fortressHud(); // Live Fortress Raid banner when inside a Fortress
    const path = g.questlines?.hudLine(); // Active Progression Path milestone tracked alongside Hesper's story
    const pardon = g.questlines?.pardonHudLine(); // Velaris Mythical Questline shown immediately on HUD once acquired
    const readyJobs = jobs.filter((q) => g.quests.ready(q)).length;
    const lines = [
      ...(fort ? [`🏰 Fortress Raid · ${fort.name}|${fort.liberated ? 'Liberated ✓' : fort.remaining > 0 ? `Defeat ${fort.remaining} defenders, then claim War Banner` : 'Garrison defeated! Press F on War Banner'}|${fort.liberated ? '✓' : fort.remaining > 0 ? `${fort.remaining} left` : '★ Banner'}|detail:fortress|${fort.liberated ? '' : 'danger'}`] : []),
      ...(tale ? [`${tale.who}|${tale.what}|${tale.state}|detail:story|main`] : []),
      ...(ws ? [`${ws.who}|${ws.what}|${ws.state}|${ws.id}`] : []),
      ...(pardon ? [`${pardon.who}|${pardon.what}|${pardon.state}|${pardon.id}`] : []),
      ...(path && path.id !== pardon?.id ? [`${path.who}|${path.what}|${path.state}|${path.id}`] : []),
      ...(raid ? [`${raid.who}|${raid.what}|${raid.state}|detail:raid`] : []),
      ...(dis ? [`${dis.who ?? 'Creature Breakout'}|${dis.what}|${dis.state}|${BREAKOUT_GUIDE_ID}|${dis.danger ? 'danger' : ''}`] : []),
      ...wanted,
      ...jobs.map((q) => {
        const [done, of] = g.quests.progress(q);
        const state = q.type === 'deliver' || q.type === 'cargo' ? `to ${q.toName}` : q.type === 'track' ? 'see map' : g.quests.ready(q) ? (q.guild ? 'done: any board' : 'done: go back') : `${done}/${of}`;
        const step = q.chain ? ` · step ${q.chain.at + 1}/${q.chain.steps.length}` : '';
        // every job leads with its rank; a guild quest says so, and an Elder's chain names its story
        const who = `${jobRank(q)} · ${q.guild ? (q.trial ? 'Guild trial' : 'Guild') : q.elder ? q.title : `${q.giver}, ${q.village}`}`;
        return `${who}${step}|${q.text}|${state}|${q.id}`;
      }),
    ].join('\n') + `\n${jobs.length ? `Quests · ${g.quests.count}/${MAX_QUESTS}` : ''}\n${readyJobs}\n${g.guide.id ?? ''}`;
    if (quests.dataset.lines !== lines) {
      quests.dataset.lines = lines;
      const rows = lines.split('\n'), followed = rows.pop(), readyCount = Number(rows.pop() || 0), count = rows.pop();
      const nonEmpty = rows.filter(Boolean);
      quests.dataset.rows = nonEmpty.length;
      const head = quests.firstElementChild;
      head.querySelector('small').textContent = count || 'Quests';
      const badge = head.querySelector('.quests-ready-pill');
      badge.hidden = readyCount === 0;
      badge.textContent = `${readyCount} ready`;
      const actions = head.querySelector('.quests-head-actions');
      actions.hidden = !count;
      actions.firstElementChild.dataset.tip = `Sort and filter your jobs (${keyName(settings.keys.jobs)})`;
      const rowEls = nonEmpty.map((line) => {
        const [who, what, state, id, tone] = line.split('|'), row = document.createElement('div');
        const from = document.createElement('small'), text = document.createElement('span'), at = document.createElement('b');
        from.textContent = who;
        text.textContent = what;
        at.textContent = state;
        const isDanger = tone === 'danger' || who === 'Raid' || who === 'Creature Raid' || who === 'Raid Warning' || who === 'Raid Threat' || who === 'WORLD CRUMBLING' || who === 'WORLD ENDED' || state === 'hunted' || state === 'lying low';
        const isReady = state.startsWith('done') || state.startsWith('★');
        row.className = isDanger ? 'danger' : isReady ? 'ready' : '';
        if (tone === 'main') row.classList.add('main');
        if (id) {
          // a quest, Progression Path, or event: Paths/Stories open their own screens; everything else opens Quest Details
          row.dataset.id = id;
          row.dataset.tip = id.startsWith('path:')
            ? (isReady ? 'Click to claim reward now!' : 'Click to view your Progression Paths (Your Chronicle → Paths)')
            : id.startsWith('worldstory:')
              ? (isReady ? 'Click to claim World Story reward!' : 'Click to track on map · Shift-click to open Stories (Your Chronicle)')
              : 'Click for quest details';
          row.classList.toggle('followed', id === followed);
        }
        row.append(from, text, at);
        // Progression Path rows show a Gemini visual card (scene prompt held as data) before the text
        if (id?.startsWith('path:')) {
          const visual = renderPathVisual(id.slice(5), this.game);
          if (visual) row.prepend(visual);
        }
        return row;
      });
      const goalEl = $('goal'); // the goal section stays; only the task rows under it are rebuilt
      while (goalEl.nextElementSibling) goalEl.nextElementSibling.remove();
      quests.append(...rowEls);
    }
    quests.hidden = !goal && quests.dataset.rows === '0';
    const minutes = Math.floor(((6 + g.time * 24) % 24) * 60);
    const clock = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
    $('day').textContent = `${g.isNight ? '☾' : '☀'} DAY ${g.day} · ${clock}`;
    const ride = g.vehicle;
    const STATUS = {
      cold: 'Cold: you get hungry faster. Find a campfire, shelter, or warm armor',
      warm: 'Warm by the fire',
      sheltered: g.shelter === 'rock' ? 'Sheltered under rock' : 'Sheltered indoors',
      swim: g.setPassive.mermaid ? 'Poseidon swims: hold Shift to surf, Alt to dive' : 'Swimming: your energy drains. Hold Alt to dive',
      dive: g.setPassive.mermaid ? 'Poseidon dives: hold Shift to surf, Space rises, Alt sinks' : 'Under water: watch your air. Space swims up',
      boat: 'Sailing. F to get off',
      cutter: 'Sailing the cutter. F to get off',
      galleon: 'Sailing the galleon: click to fire its guns. F to get off',
      submarine: 'Submarine: Shift dives, Space rises, F to get out',
      trail_cart: 'Driving the buggy. F to get off',
      motorbike: 'Riding the motorbike. F to get off',
      car: 'Driving. F to get out',
      tractor: 'On the tractor: it climbs ledges. F to get off',
      tank: 'In the tank: click fires the cannon, and it grinds its way through trees and up slopes. F to get out',
      plane: ride?.landing ? 'Coming in to land. Space pulls up' : ride?.air ? 'Flying: Space climbs, Shift sinks, F lands' : 'In the aircraft: Space or a push forward takes off. F to get out',
      helicopter: ride?.landing ? 'Coming in to land. Space pulls up' : ride?.air ? 'Flying: Space climbs, Shift sinks, F lands' : 'In the helicopter: Space or a push forward lifts off. F to get out',
      jetski: 'Riding the jet ski. F to get off',
      rowboat: 'Rowing. F to get out',
      bicycle: 'Cycling. F to get off',
      wood_car: 'Pedalling the wooden car. F to get out',
    };
    const status = $('status');
    // the harsh regions come first: they kill fastest
    const ex = g.exposed ?? g.exposure();
    const missing = ex.short > 0 ? `need ${ex.short} more ${ex.kind === 'frost' ? 'fur' : 'crystal'} piece${ex.short > 1 ? 's' : ''}` : '';
    const harsh = ex.kind === 'frost' ? (ex.short ? `Freezing! You ${missing}, or a campfire` : ex.need ? 'Your furs keep out the cold' : '')
      : ex.kind === 'heat' ? (ex.short ? `Scorching! You ${missing}` : ex.need ? 'Your crystal gear keeps out the heat' : '') : '';
    const scald = g.scalding ? 'The sea is boiling! Only a submarine can cross it' : '';
    const state = scald ? 'harsh' : harsh ? (ex.short ? 'harsh' : 'safe') : ride ? ride.kind : g.submerged ? 'dive' : g.swimming ? 'swim' : g.status;
    status.className = scald || harsh || STATUS[state] ? state : 'hidden';
    status.textContent = scald || harsh || (STATUS[state] ?? '');
    // Quick Auto Eat / Drink action button (on desktop and when critically low with no food/water in pack)
    const foodSlot = g.foodSlot(), food = foodSlot >= 0 ? g.inv.slots[foodSlot] : null;
    const source = g.drinkSource();
    const autoNeed = autoNeedAction(g);
    const prompt = $('hungry');
    const eatKey = keyName(settings.keys.eat), drinkKey = keyName(settings.keys.drink);
    if (autoNeed === 'drink' && !this.touchActive) {
      prompt.dataset.need = 'drink';
      prompt.className = 'drink';
      prompt.textContent = source === 'pond'
        ? `Drink at pond (${drinkKey})`
        : `Auto Drink from flask (${drinkKey})`;
    } else if (autoNeed === 'eat' && !this.touchActive) {
      prompt.dataset.need = 'eat';
      prompt.className = '';
      prompt.textContent = `Auto Eat ${ITEMS[food.id].name} (${eatKey})`;
    } else if (p.thirst < 4 && !source) {
      delete prompt.dataset.need;
      prompt.className = 'drink';
      prompt.textContent = touchWords(`You are thirsty. Stand next to fresh water to drink (${drinkKey})`);
    } else if (p.hunger < 4 && !food) {
      delete prompt.dataset.need;
      prompt.className = '';
      prompt.textContent = touchWords('You are hungry. Pick berries from bushes or apples from oak trees');
    } else {
      delete prompt.dataset.need;
      prompt.className = 'hidden';
    }
    this.refreshGuideStory();
    setBar(this.hearts, p.health, g.maxHealth);
    setBar(this.hunger, p.hunger);
    setBar(this.thirst, p.thirst);
    setBar(this.stamina, p.stamina, g.maxStamina);
    setBar(this.mana, p.mana ?? 0, g.maxMana);
    // the bars are always ten segments; the tip gives the real numbers, which grow large by level 1000
    $('hearts').dataset.tip = `${Math.ceil(p.health)} / ${Math.round(g.maxHealth)} health`;
    $('mana').dataset.tip = `${Math.floor(p.mana ?? 0)} / ${Math.round(g.maxMana)} mana. Active skills cost mana`;
    $('hunger').dataset.tip = `Food ${Math.ceil(p.hunger)} / 10`;
    $('thirst').dataset.tip = `Water ${Math.ceil(p.thirst)} / 10`;
    $('stamina').dataset.tip = `Energy ${Math.ceil(p.stamina)} / ${Math.round(g.maxStamina)}`;
    // a picture pulses once its bar runs low
    $('hearts').classList.toggle('low', p.health <= g.maxHealth * 0.3);
    $('hunger').classList.toggle('low', p.hunger < 4);
    $('thirst').classList.toggle('low', p.thirst < 4);
    this.refreshVehicle();
    const pr = g.progress, need = xpToNext(pr.level), points = pr.statPoints + (isFeatureUnlocked(g, 'skills') ? pr.skillPoints : 0);
    this.gear.forEach((slot, k) => {
      const i = ARMOR_SHOWN[k], worn = g.armor.slots[i];
      renderSlot(slot, worn);
      if (!worn) slot.dataset.tip = 'Nothing worn on your ' + ARMOR_SLOTS[i];
      else delete slot.dataset.tip;
      // a piece of a set with its first bonus in force glows in the set's colour
      const made = worn && setOf(worn.id) && g.setProgress.find((s) => s.id === setOf(worn.id).id && s.count >= PART_PIECES);
      slot.classList.toggle('set-piece', !!made);
      if (made) slot.style.setProperty('--set', hexOf(SETS[made.id].colour));
      else slot.style.removeProperty('--set');
    });
    // the strongest equipped title badge, shown under the gear, and the Adventurer Guild rank crest on the portrait
    this.refreshTitle();
    this.refreshGuildRank();
    // the portrait: the ring fills with experience toward the next level
    const full = pr.level >= MAX_LEVEL ? 1 : pr.xp / need;
    $('xp-ring').style.strokeDashoffset = RING * (1 - full);
    $('level').textContent = 'Lv ' + pr.level;
    $('level-points').textContent = points > 0 ? '+' + points : '';
    $('portrait').dataset.tip = (pr.level >= MAX_LEVEL ? 'Highest level reached' : pr.xp + ' / ' + need + ' experience') + '. Press K for your character sheet.';
    setBar(this.air, p.breath);
    $('air').classList.toggle('hidden', p.breath >= 10 && !g.submerged); // only shown while diving or catching breath
    $('stamina').classList.toggle('winded', !!p.winded);
    this.slots.forEach((el, i) => {
      renderSlot(el, g.inv.slots[i], waterGauge(g.inv.slots[i], p));
      el.classList.toggle('selected', i === g.selected);
    });
  }

  /**
   * Refreshes the Progressing Story & Action Button Guide banner (`#guide-story`) and applies a
   * gentle golden highlight pulse to the relevant HUD/touch button for the current step.
   *
   * How: Queries `getGuideStep(this.game, { seenChronicle })`, updates badge/title/storyLine/action
   * text only when the step, input mode, or displayed keys change, and toggles `.guide-pulse` on the step's target
   * DOM selector when visible.
   * Why: Gives new players clear, step-by-step narrative guidance naming the exact button/key to
   * press next as they progress through Hesper's camp, crafting, survival, and early unlocks.
   * Benefits:
   * - Zero DOM churn on steady frames via signature diffing.
   * - Adapts automatically between Desktop keybinds and Touch action button names.
   *
   * @returns {void}
   */
  refreshGuideStory() {
    const box = $('guide-story');
    if (!box) return;
    const step = getGuideStep(this.game, { seenChronicle: this.seenChronicle });
    const useTouch = !!(TOUCH || this.touchActive);
    const action = useTouch ? step?.actionTouch : step?.actionDesktop;
    const hasControls = Array.isArray(action);
    const keyLabel = (control) => !useTouch && Object.hasOwn(settings.keys, control)
      ? keyName(settings.keys[control]) : control;
    const controlsKey = hasControls ? action.map(([, control]) => keyLabel(control)).join('|') : '';
    const key = step ? `${step.id}|${useTouch}|${controlsKey}` : '';
    if (this.guideKey !== key) {
      this.guideKey = key;
      if (this.lastHighlightEl) {
        this.lastHighlightEl.classList.remove('guide-pulse');
        this.lastHighlightEl = null;
      }
      box.classList.toggle('hidden', !step);
      if (step) {
        $('guide-story-badge').textContent = step.badge;
        $('guide-story-title').textContent = step.title;
        $('guide-story-line').textContent = step.storyLine;
        const requirements = $('guide-story-requirements');
        requirements.textContent = step.requirements ?? '';
        requirements.hidden = !step.requirements;
        const actionBox = $('guide-story-action');
        if (hasControls) {
          const list = document.createElement('ul');
          list.className = 'guide-story-controls';
          list.setAttribute('aria-label', 'Controls');
          for (const [label, control] of action) {
            const row = document.createElement('li');
            const task = document.createElement('span');
            task.textContent = label;
            const input = document.createElement(useTouch ? 'span' : 'kbd');
            input.className = 'guide-story-control';
            input.textContent = keyLabel(control);
            row.append(task, input);
            list.append(row);
          }
          actionBox.replaceChildren(list);
        } else {
          actionBox.textContent = action;
        }
      }
    }
    if (step?.highlight) {
      const target = document.querySelector(step.highlight);
      const visible = target && !target.hidden && !target.classList.contains('hidden');
      if (this.lastHighlightEl && this.lastHighlightEl !== target) {
        this.lastHighlightEl.classList.remove('guide-pulse');
        this.lastHighlightEl = null;
      }
      if (visible && (useTouch || !this.guideCollapsed)) {
        target.classList.add('guide-pulse');
        this.lastHighlightEl = target;
      } else if (this.lastHighlightEl) {
        this.lastHighlightEl.classList.remove('guide-pulse');
        this.lastHighlightEl = null;
      }
    }
  }

  // Bottom line: what is under the cursor, and what each button would do right now. With a mouse
  // the buttons are drawn as little mice and keycaps; on touch the round buttons already say it.
  // target: name of the thing aimed at. primary: left button verb. use: F verb. extra: a plain note.
  setHint({ target = '', primary = '', use = '', extra = '', rotate = '' }) {
    const g = this.game, held = g.held, def = held ? ITEMS[held.id] : null;
    const parts = [];
    if (target) parts.push(`<span class="what">${target}</span>`);
    if (!TOUCH) {
      if (primary) parts.push(`<span class="act">${MOUSE_LEFT}${primary}</span>`);
      const second = secondaryVerb(def);
      if (second) parts.push(`<span class="act">${MOUSE_RIGHT}${second}</span>`);
      if (use) parts.push(`<span class="act"><kbd>F</kbd>${use}</span>`);
      if (rotate) parts.push(`<span class="act"><kbd>${rotate}</kbd>Turn</span>`);
    }
    if (def?.tool === 'can') parts.push(`<span class="more">Water ${g.player.water}/${CAN_CAPACITY}</span>`);
    if (def?.flask) {
      const max = def.drinks ?? FLASK_DRINKS;
      parts.push(`<span class="more">${max === Infinity ? 'Cask ∞' : `Flask ${Math.min(max, g.player.flask ?? 0)}/${max}`}</span>`);
    }
    if (extra) parts.push(`<span class="more">${extra}</span>`);
    const full = parts.join('');
    const el = $('hint');
    if (this.hintShown !== full) {
      this.hintShown = full;
      if (full) el.innerHTML = full; // when emptying, the old words stay while the bar fades out
      el.classList.toggle('on', !!full);
    }
    this.nameHeld();
  }

  // The name of what is in the hand pops up over the hotbar whenever it changes, then fades.
  nameHeld() {
    const held = this.game.held, key = held ? this.game.selected + ':' + held.id : '';
    if (key === this.heldKey) return;
    const first = this.heldKey === undefined; // nothing pops up as the game loads
    this.heldKey = key;
    const el = $('held-name');
    clearTimeout(this.heldTimer);
    if (!held || first) return void el.classList.remove('on');
    const def = ITEMS[held.id], e = held.e && ENHANCEMENTS[held.e];
    el.innerHTML = `<b></b><span></span>`;
    el.firstChild.textContent = def.name + (e ? ' · ' + e.name : '');
    if (e) el.firstChild.style.color = hexColor(e.color);
    el.lastChild.innerHTML = def.hint ? keyed(touchWords(def.hint, rmbWord(def))) : '';
    el.classList.remove('on');
    void el.offsetWidth; // start the pop again even if it was already showing
    el.classList.add('on');
    this.heldTimer = setTimeout(() => el.classList.remove('on'), 2400);
  }

  toast(text) {
    const el = document.createElement('div');
    el.textContent = touchWords(text);
    const box = $('toasts');
    box.append(el);
    while (box.children.length > 6) box.firstChild.remove();
    setTimeout(() => el.classList.add('out'), 2200);
    setTimeout(() => el.remove(), 2700);
  }

  // News for the whole world, large across the top of the screen for several seconds; a newer one
  // takes the place of the last.
  herald(text) {
    const el = $('herald');
    if (!el) return;
    $('herald-text').textContent = touchWords(text);
    el.classList.remove('on');
    void el.offsetWidth; // start the fade in again even if one was showing
    el.classList.add('on');
    clearTimeout(this.heraldTimer);
    this.heraldTimer = setTimeout(() => el.classList.remove('on'), 7000);
  }
}
