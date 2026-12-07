// The skill bar: the nine actives chosen in the character sheet, on their keys, with their cooldowns
// sweeping down and the ones there is not mana for dimmed. Pressing a slot readies it to aim.
import { NODE, SKILL_SLOTS, branchOf } from '../../game/progression/skilltree.js';
import { isFeatureUnlocked } from '../../game/progression/unlocks.js';
import { settings, keyName, saveSettings } from '../../core/settings.js';
import { skillArtwork } from './skill-icons.js';

// A small line drawing for each kind of active, drawn in the colour of its branch.
const GLYPHS = {
  heal: '<path d="M12 5v14M5 12h14"/>',
  phoenix: '<path d="M12 21c-4-2-6-5-5-9 1 2 2 3 3 3-1-4 1-8 4-10 0 3 2 4 3 6 1 2 2 4 0 7-1 2-3 3-5 3z"/>',
  buff: '<path d="M6 14l6-6 6 6M6 19l6-6 6 6"/>',
  ward: '<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/>',
  dash: '<path d="M4 6l6 6-6 6M12 6l6 6-6 6"/>',
  blink: '<path d="M12 3l2 6 6 1-5 4 2 7-5-4-5 4 2-7-5-4 6-1z"/>',
  mark: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  burst: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
  strike: '<path d="M5 19L17 7M14 4h6v6M4 16l4 4"/>',
  bolt: '<circle cx="15" cy="9" r="4"/><path d="M11 13l-7 7M9 11l-4 1M13 15l-1 4"/>',
  chain: '<path d="M13 2L6 13h5l-2 9 8-12h-5z"/>',
  zone: '<circle cx="12" cy="14" r="7"/><path d="M12 2v8M9 7l3 3 3-3"/>',
  volley: '<path d="M4 20L20 4M4 20l12-14M4 20l14-12M16 4h4v4"/>',
  armament_haki: '<path d="M12 2l7 4v6c0 5-3 8-7 10-4-2-7-5-7-10V6l7-4z"/><path d="M9 12l2 2 4-4"/>',
  conquerors_haki: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7" stroke-dasharray="3 2"/><path d="M12 1v3M12 20v3M1 12h3M20 12h3"/>',
  thunder_call: '<path d="M13 2L7 12h4l-2 10 8-12h-4l2-8z"/>',
  meteor: '<circle cx="15" cy="13" r="4.4" style="fill:var(--glyph);stroke:none"/><path d="M3 2L17.6 9.4 11.6 15.4z" style="fill:var(--glyph);stroke:none"/><ellipse cx="12" cy="21" rx="9" ry="2"/>',
  meteor_call: '<circle cx="17" cy="9" r="2.6" style="fill:var(--glyph);stroke:none"/><path d="M9 2L18.6 7.4 15.4 10.6z" style="fill:var(--glyph);stroke:none"/><circle cx="8" cy="16" r="2.4" style="fill:var(--glyph);stroke:none"/><path d="M1.5 10L9.4 14.4 6.6 17.4z" style="fill:var(--glyph);stroke:none"/><circle cx="18" cy="20" r="2" style="fill:var(--glyph);stroke:none"/><path d="M12.5 15.5L19.3 18.7 16.7 21.3z" style="fill:var(--glyph);stroke:none"/>',
  gravity_crush: '<circle cx="12" cy="12" r="3"/><path d="M5 5l4 4M19 5l-4 4M5 19l4-4M19 19l-4-4"/>',
  earthsplitter: '<path d="M3 20h18M12 20l-2-4 3-3-2-4 2-5"/><path d="M6 20l1-3M18 20l-1-3"/>',
  dragon_breath: '<path d="M4 12h3M4 12l15-7M4 12l15 7"/><path d="M12 10c2 0 3 1 3 2s-1 2-3 2"/>',
  blizzard: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/><path d="M10 5l2 2 2-2M10 19l2-2 2 2"/>',
  meteor_fall: '<circle cx="15" cy="15" r="5.6" style="fill:var(--glyph);stroke:none"/><path d="M2 2L19.2 10.8 10.8 19.2z" style="fill:var(--glyph);stroke:none"/><path d="M20.5 22.5l2-1M22.5 19.5l1-1.6"/>',
  s_heaven_slash: '<path d="M10.6 1h2.8l.5 13.5h-3.8z" style="fill:var(--glyph);stroke:none"/><path d="M6.5 14.5h11v2h-11zM11 16.5h2v4h-2z" style="fill:var(--glyph);stroke:none"/><circle cx="12" cy="22" r="1.4" style="fill:var(--glyph);stroke:none"/><path d="M19 3c3 4 3 9 0 13M5 3c-3 4-3 9 0 13"/>',
  s_hero_descent: '<path d="M12 3v11M7 9l5 5 5-5"/><path d="M4 19c2.5-2 13.5-2 16 0M2 21h20"/>',
  observation_haki: '<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.5"/>',
  flash_step: '<path d="M4 17l7-5-3-2 12-6-6 12-2-3-7 5z"/>',
  // a black sun over a cloaked crescent cut that tears space into flakes
  dimensional_cleave: '<circle cx="6" cy="6" r="3.4" style="fill:var(--glyph);stroke:none"/><path d="M2 21C11 21 18.5 13.5 21 2.5 16 10.5 10 16 2 21z" style="fill:var(--glyph);stroke:none"/><path d="M13.5 19.5l1.6.8M17.5 16.5l1.6.3M20.5 12.5l1.3-.2"/>',
  // one crimson draw across, ending in a star burst: the departure
  divine_departure: '<path d="M1.5 18.5C10 21.5 17 15 20 8 15.5 12.5 9 16 1.5 18.5z" style="fill:var(--glyph);stroke:none"/><path d="M19.5 1l1.3 3.7 3.7 1.3-3.7 1.3-1.3 3.7-1.3-3.7-3.7-1.3 3.7-1.3z" style="fill:var(--glyph);stroke:none"/><path d="M3 13.5l3-1M2.5 23l4-1"/>',
  black_hole: '<circle cx="12" cy="12" r="3.5"/><circle cx="12" cy="12" r="8" stroke-dasharray="4 3"/><path d="M4 8c3-4 13-4 16 0M4 16c3 4 13 4 16 0"/>',
  spatial_warp: '<circle cx="12" cy="12" r="6"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M7 7l10 10"/>',
  cosmic_rift: '<polygon points="12 2 15 9 22 12 15 15 12 22 9 15 2 12 9 9"/><circle cx="12" cy="12" r="2.5"/>',
  ss_cataclysm: '<path d="M1 21h22v2.5H1z" style="fill:var(--glyph);stroke:none"/><path d="M3.5 21l1.3-8h2.4l1.3 8zM9.8 21l1-15h2.4l1 15zM15.5 21l1.3-10h2.4l1.3 10z" style="fill:var(--glyph);stroke:none"/><circle cx="12" cy="3" r="1.6" style="fill:var(--glyph);stroke:none"/><circle cx="6" cy="10" r="1.1" style="fill:var(--glyph);stroke:none"/><circle cx="18" cy="8" r="1.1" style="fill:var(--glyph);stroke:none"/>',
  sss_star_judgment: '<path d="M11 .5h2v3h-2zM5.5 3.5h13v2.2h-13zM9.8 5.7h4.4l-.4 12L12 21.5l-1.8-3.8z" style="fill:var(--glyph);stroke:none"/><path d="M2 22.5h6M16 22.5h6M4 17l3 2M20 17l-3 2"/>',
  quest_hunters_momentum: '<path d="M4 18L18 4M12 4h6v6"/><circle cx="10" cy="14" r="4"/>',
  quest_hearthfire_aura: '<path d="M12 3c2 4 6 6 6 11a6 6 0 1 1-12 0c0-3 2-5 3-7 0 2 1 3 2 3-1-3 0-5 1-7z"/>',
  quest_arcane_overdrive: '<polygon points="12 2 15 9 22 12 15 15 12 22 9 15 2 12 9 9 12 2"/>',
  quest_vanguard_warcry: '<path d="M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7l8-4z"/><path d="M12 8v6M9 11h6"/>',
  quest_world_cleaver: '<path d="M3 20L20 3M13 3h7v7M3 13l8 8"/>',
  quest_tempest_barrage: '<path d="M13 2L6 13h5l-2 9 9-12h-5l0-8z"/><path d="M4 6l3 2M18 16l3 2"/>',
  quest_astral_nova: '<circle cx="12" cy="12" r="3"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5M5 5l3.5 3.5M15.5 15.5L19 19M5 19l3.5-3.5M15.5 8.5L19 5"/>',
};

/**
 * How: Uses the skill's approved artwork, falling back to its original branch glyph.
 * Why: Gives every existing active a distinct icon throughout the skill interfaces.
 * Benefits: Preserves glyphs for future skills and leaves passive nodes undecorated.
 * @param {string} id - Canonical skill ID.
 * @returns {string} Decorative skill markup, or empty for a non-active skill.
 */
export function skillIcon(id) {
  const node = NODE[id];
  if (!node?.active) return '';
  const artwork = skillArtwork(id);
  if (artwork) return artwork;
  const colour = branchOf(node).colour;
  return `<svg viewBox="0 0 24 24" aria-hidden="true" style="--glyph:${colour}">${GLYPHS[id] ?? GLYPHS[node.active.kind] ?? GLYPHS.burst}</svg>`;
}

export const SKILL_KEYS = Array.from({ length: SKILL_SLOTS }, (_, i) => 'skill' + (i + 1));

// Which skill-bar slot a key casts, or -1. A slot's own key always casts it. With skills on the number
// keys (settings.skillDigits, the toggle at the end of the desktop skill bar) 1 to 9 cast them too,
// unless `hotbar` is set: Alt is held, or the inventory is open, and then a number picks the hotbar.
export function skillSlotFor(code, { keys = settings.keys, digits = settings.skillDigits, hotbar = false } = {}) {
  const own = SKILL_KEYS.findIndex((k) => keys[k] === code);
  if (own >= 0) return own;
  return digits && !hotbar && /^Digit[1-9]$/.test(code) ? Number(code.slice(5)) - 1 : -1;
}

// The key shown on a skill slot, and on a hotbar slot, for the way the keys are set now.
export const skillKeyLabel = (i, { keys = settings.keys, digits = settings.skillDigits } = {}) => (digits ? String(i + 1) : keyName(keys[SKILL_KEYS[i]] ?? ''));
export const hotbarKeyLabel = (i, { digits = settings.skillDigits } = {}) => (digits ? `Alt ${i + 1}` : String(i + 1));

/**
 * Formats an active skill's full display name into a concise label that fits cleanly on mobile skill tiles.
 *
 * How: Strips leading articles/possessives if long and returns up to two short words (max ~11 chars)
 * while preserving recognizable core nouns so players can distinguish skills at a glance.
 * Why: Mobile touch skill tiles have limited horizontal width and previously showed only icons,
 * making similarly colored skills difficult to tell apart during combat.
 * Benefits:
 * - Instant visual recognition of every equipped skill on small touch screens.
 * - Prevents multi-line wrapping or awkward clipping inside compact landscape buttons.
 *
 * @param {string} name - Full skill display name from `NODE[id].name`.
 * @returns {string} Concise label suitable for a mobile skill tile.
 */
export function shortSkillName(name) {
  if (!name) return '';
  if (name.length <= 11) return name;
  const words = name.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    const first = words[0].replace(/'s$/i, '');
    if (first.length <= 10) return first;
  }
  return name.slice(0, 10) + '…';
}

export class SkillBar {
  /**
   * Creates a live skill bar controller (used for both the desktop `#skillbar` and mobile `#touch-skills`).
   *
   * How: Builds `SKILL_SLOTS` interactive `<button class="skill-slot">` elements containing icon, mana-cost badge,
   * short name label, cooldown sweep curtain, desktop keycap, and countdown seconds, then refreshes state on
   * every animation frame. When `onKeys` is provided, also builds a compact Skill Mode icon toggle button
   * mounted inside `toggleHost` (or `root` as fallback) whose arcane outer ring rotates while 1–9 skill mode
   * is active.
   * Why: Shares one consistent reactive controller across desktop and touch while keeping the 9 desktop skill
   * slots mathematically centered above the 9 hotbar item slots (by hosting the toggle icon outside `#skillbar`).
   * Benefits:
   * - Clean icon-first Skill Mode toggle with an unmistakable rotating ring when active.
   * - Pixel-centered skill bar alignment directly above the hotbar item slots.
   * - Keeps zero-allocation DOM diffing so touch interactions and CSS transitions stay smooth.
   *
   * @param {Object} game - Live game instance containing `progress`, `actives`, and `player`.
   * @param {HTMLElement} root - Container element to populate with skill slots.
   * @param {Function} cast - Callback `(slotIndex, pointerEvent)` invoked on `pointerdown`.
   * @param {{ manaEl?: HTMLElement|null, onKeys?: Function|null, toggleHost?: HTMLElement|null }} [options] - Optional
   * mobile mana readout, skill-key toggle callback, and host element for the Skill Mode icon button.
   */
  constructor(game, root, cast, { manaEl = null, onKeys = null, toggleHost = null, press = true } = {}) {
    this.game = game;
    this.root = root;
    this.manaEl = manaEl;
    this.toggleHost = toggleHost;
    this.lastManaText = '';
    this.aimed = -1; // the slot held ready to aim (main.js sets it), lit until it is cast or put away
    this.slots = Array.from({ length: SKILL_SLOTS }, (_, i) => {
      const b = document.createElement('button');
      b.className = 'skill-slot empty';
      b.innerHTML = '<span class="icon"></span><span class="mana-cost"></span><span class="name"></span><span class="cool"></span><em class="key"></em><b class="secs"></b>';
      // pressed, the skill is held ready and aimed (main.js); it goes off when the press ends.
      // Without `press` the slots are drawn only, and their container handles input (the touch wheel).
      if (press) {
        b.addEventListener('pointerdown', (e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          e.stopPropagation();
          e.preventDefault();
          cast(i, e);
        });
        b.addEventListener('mousedown', (e) => e.stopPropagation());
        b.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
      }
      root.append(b);
      return {
        b,
        id: undefined,
        cost: undefined,
        icon: b.querySelector('.icon'),
        manaCost: b.querySelector('.mana-cost'),
        name: b.querySelector('.name'),
        cool: b.querySelector('.cool'),
        key: b.querySelector('.key'),
        secs: b.querySelector('.secs'),
      };
    });
    // Icon-only Skill Mode toggle: casts skills with 1–9 when active (outer arcane ring rotates smoothly),
    // or reverts skills to their letter keys when off. Mounted in `toggleHost` so `#skillbar` stays dead-center.
    this.digits = undefined;
    if (onKeys) {
      const t = document.createElement('button');
      t.type = 'button';
      t.className = 'skill-keys-toggle';
      t.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">'
        + '<g class="skill-mode-ring">'
        + '<circle cx="12" cy="12" r="8.5" stroke-dasharray="4 3"/>'
        + '<path d="M12 1.8v2.2M12 20v2.2M1.8 12h2.2M20 12h2.2"/>'
        + '</g>'
        + '<path class="skill-mode-core" d="M12 6.8l1.35 3.85L17.2 12l-3.85 1.35L12 17.2l-1.35-3.85L6.8 12l3.85-1.35z"/>'
        + '</svg>';
      t.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.stopPropagation();
        e.preventDefault();
        settings.skillDigits = !settings.skillDigits;
        saveSettings();
        onKeys(settings.skillDigits);
      });
      t.addEventListener('mousedown', (e) => e.stopPropagation());
      (toggleHost ?? root).append(t);
      this.toggle = t;
    }
    const loop = () => {
      this.update();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  update() {
    const g = this.game, bar = g.progress.bar, act = g.actives, mana = g.player.mana ?? 0;
    // the bar (and its Skill Mode toggle wrapper) stays hidden until Skills unlock and an active is slotted
    const any = isFeatureUnlocked(g, 'skills') && bar.some(Boolean);
    this.root.classList.toggle('hidden', !any);
    if (this.toggleHost) this.toggleHost.classList.toggle('hidden', !any);
    if (!any) return;
    if (this.manaEl) {
      const manaText = `${Math.floor(mana)}/${Math.round(g.maxMana ?? 0)} MP`;
      if (this.lastManaText !== manaText) {
        this.lastManaText = manaText;
        this.manaEl.textContent = manaText;
      }
    }
    const digits = !!settings.skillDigits;
    if (this.digits !== digits) {
      // the keys changed: every slot's tip is written again, and the toggle shows the way they are now
      this.digits = digits;
      for (const s of this.slots) s.id = undefined;
      if (this.toggle) {
        this.toggle.classList.toggle('on', digits);
        this.toggle.setAttribute('aria-pressed', String(digits));
        this.toggle.setAttribute('aria-label', 'Cast skills with the number keys');
        this.toggle.dataset.tip = digits
          ? 'Skills are on 1–9, and Alt + 1–9 picks the hotbar. Click to put them back on their letter keys'
          : 'Skills are on their letter keys. Click to cast them with 1–9 instead (the hotbar moves to Alt + 1–9)';
      }
    }
    this.slots.forEach((s, i) => {
      const id = bar[i], keyText = skillKeyLabel(i, { digits });
      if (s.key.textContent !== keyText) s.key.textContent = keyText;
      if (s.id !== id) {
        s.id = id;
        s.cost = undefined;
        s.icon.innerHTML = id ? skillIcon(id) : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v12M6 12h12"/></svg>';
        s.name.textContent = id ? shortSkillName(NODE[id].name) : 'Equip';
        if (id) s.b.style.setProperty('--glyph', branchOf(NODE[id]).colour);
        else s.b.style.removeProperty('--glyph');
        s.b.classList.toggle('empty', !id);
        s.b.dataset.tip = id ? `${NODE[id].name} (${keyText}) · ${act.manaCost(id)} mana` : `Empty (${keyText}). Put an active skill here from the character sheet (K)`;
      }
      if (!id) {
        if (s.manaCost.textContent !== '') s.manaCost.textContent = '';
        s.b.classList.remove('low', 'aiming', 'on', 'cooling');
        return;
      }
      const cost = act.manaCost(id);
      if (s.cost !== cost) {
        s.cost = cost;
        s.manaCost.textContent = cost > 0 ? String(cost) : '';
      }
      const left = act.left(id), full = act.cooldownOf(id) || 1;
      s.cool.style.height = left > 0 ? Math.min(100, (left / full) * 100) + '%' : '0%';
      const secs = left > 0 ? String(Math.ceil(left)) : '';
      if (s.secs.textContent !== secs) s.secs.textContent = secs;
      s.b.classList.toggle('cooling', left > 0);
      s.b.classList.toggle('low', mana < cost);
      s.b.classList.toggle('aiming', this.aimed === i);
      s.b.classList.toggle('on', !!act.buffOf(id) || (id === 'phoenix_heart' && !!act.phoenix) || (id === 'bulwark' && !!act.ward));
    });
  }
}
