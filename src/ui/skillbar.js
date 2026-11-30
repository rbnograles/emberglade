// The skill bar: the nine actives chosen in the character sheet, on their keys, with their cooldowns
// sweeping down and the ones there is not mana for dimmed. Pressing a slot readies it to aim.
import { NODE, SKILL_SLOTS, branchOf } from '../game/skilltree.js';
import { settings, keyName } from '../settings.js';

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
  meteor_call: '<circle cx="15" cy="15" r="4"/><path d="M4 4l8 8M7 2l7 7M2 7l7 7"/>',
  gravity_crush: '<circle cx="12" cy="12" r="3"/><path d="M5 5l4 4M19 5l-4 4M5 19l4-4M19 19l-4-4"/>',
  earthsplitter: '<path d="M3 20h18M12 20l-2-4 3-3-2-4 2-5"/><path d="M6 20l1-3M18 20l-1-3"/>',
  dragon_breath: '<path d="M4 12h3M4 12l15-7M4 12l15 7"/><path d="M12 10c2 0 3 1 3 2s-1 2-3 2"/>',
  blizzard: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/><path d="M10 5l2 2 2-2M10 19l2-2 2 2"/>',
  meteor_fall: '<circle cx="14" cy="14" r="5"/><path d="M3 3l7 7M8 2l5 5M2 8l5 5"/><path d="M12 13l2 2"/>',
  s_heaven_slash: '<path d="M4 20L20 4M14 4h6v6M8 14l-4 4"/>',
  ss_cataclysm: '<circle cx="12" cy="12" r="5"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M4.9 19.1l2.8-2.8M16.3 7.7l2.8-2.8"/>',
  sss_star_judgment: '<path d="M12 2l2.4 6.6L21 9l-5 4.2L17.5 20 12 16.2 6.5 20 8 13.2 3 9l6.6-.4z"/>',
};

export function skillIcon(id) {
  const node = NODE[id];
  if (!node?.active) return '';
  const colour = branchOf(node).colour;
  return `<svg viewBox="0 0 24 24" aria-hidden="true" style="--glyph:${colour}">${GLYPHS[id] ?? GLYPHS[node.active.kind] ?? GLYPHS.burst}</svg>`;
}

export const SKILL_KEYS = Array.from({ length: SKILL_SLOTS }, (_, i) => 'skill' + (i + 1));

export class SkillBar {
  // cast(slot, pointerEvent): what pressing a slot does (main.js aims it, and casts on release)
  constructor(game, root, cast) {
    this.game = game;
    this.root = root;
    this.aimed = -1; // the slot held ready to aim (main.js sets it), lit until it is cast or put away
    this.slots = Array.from({ length: SKILL_SLOTS }, (_, i) => {
      const b = document.createElement('button');
      b.className = 'skill-slot empty';
      b.innerHTML = '<span class="icon"></span><span class="cool"></span><em class="key"></em><b class="secs"></b>';
      // pressed, the skill is held ready and aimed (main.js); it goes off when the press ends
      b.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.stopPropagation();
        e.preventDefault();
        cast(i, e);
      });
      b.addEventListener('mousedown', (e) => e.stopPropagation());
      b.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
      root.append(b);
      return { b, id: undefined, icon: b.querySelector('.icon'), cool: b.querySelector('.cool'), key: b.querySelector('.key'), secs: b.querySelector('.secs') };
    });
    const loop = () => {
      this.update();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  update() {
    const g = this.game, bar = g.progress.bar, act = g.actives, mana = g.player.mana ?? 0;
    // the bar stays out of the way until there is an active to put on it
    const any = bar.some(Boolean);
    this.root.classList.toggle('hidden', !any);
    if (!any) return;
    this.slots.forEach((s, i) => {
      const id = bar[i], keyText = keyName(settings.keys[SKILL_KEYS[i]] ?? '');
      if (s.key.textContent !== keyText) s.key.textContent = keyText;
      if (s.id !== id) {
        s.id = id;
        s.icon.innerHTML = id ? skillIcon(id) : '';
        s.b.classList.toggle('empty', !id);
        s.b.dataset.tip = id ? `${NODE[id].name} (${keyText}) · ${act.manaCost(id)} mana` : `Empty (${keyText}). Put an active skill here from the character sheet (K)`;
      }
      if (!id) return;
      const left = act.left(id), full = act.cooldownOf(id) || 1;
      s.cool.style.height = left > 0 ? Math.min(100, (left / full) * 100) + '%' : '0%';
      const secs = left > 0 ? String(Math.ceil(left)) : '';
      if (s.secs.textContent !== secs) s.secs.textContent = secs;
      s.b.classList.toggle('low', mana < act.manaCost(id));
      s.b.classList.toggle('aiming', this.aimed === i);
      s.b.classList.toggle('on', !!act.buffOf(id) || (id === 'phoenix_heart' && !!act.phoenix) || (id === 'bulwark' && !!act.ward));
    });
  }
}
