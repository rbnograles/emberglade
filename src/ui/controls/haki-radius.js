import { hakiPalette, hakiStage } from '../../game/combat/haki.js';

const hexCss = (value) => `#${value.toString(16).padStart(6, '0')}`;

/**
 * Resolves the live Conqueror's Will field into a compact circular-HUD model.
 *
 * How: Finds the newest active Will zone and combines its quest rank, true tile radius, palette,
 * remaining time, and original duration into display-safe values.
 * Why: Large 200–400 tile world rings frequently extend beyond the camera, so their reach still
 * needs an always-readable screen-space reference.
 * Benefits: Combat and UI use the same stage data while the DOM renderer remains trivial to test.
 *
 * @param {Object} game - Game-like owner containing `actives.zones`.
 * @returns {Object} Hidden state or the render-ready active Will state.
 */
export function hakiRadiusState(game) {
  const zone = [...(game?.actives?.zones ?? [])].reverse().find((entry) => entry.look === 'haki');
  if (!zone) return { visible: false };
  const stage = hakiStage(zone.hakiStage);
  const palette = hakiPalette(stage.rank, zone.hakiEx);
  const remaining = Math.max(0, Math.ceil(zone.t ?? 0));
  const span = Math.max(0.001, zone.maxT ?? zone.t ?? 1);
  return {
    visible: true,
    rank: stage.rank,
    name: stage.name,
    radius: zone.r ?? stage.radius,
    remaining,
    sweep: Math.max(0, Math.min(1, (zone.t ?? 0) / span)),
    core: hexCss(palette.core),
    primary: hexCss(palette.primary),
    accent: hexCss(palette.accent),
    ariaLabel: `Will Stage ${stage.rank} ${stage.name}, ${zone.r ?? stage.radius} tile radius, ${remaining} seconds remaining`,
  };
}

/**
 * Keeps the circular Will range HUD synchronized with the live aura.
 *
 * How: Updates CSS color variables, SVG countdown stroke, stage pips, and accessible text only when
 * the derived state changes.
 * Why: The main render loop may run at high frame rates; unchanged DOM must not be rewritten.
 * Benefits: Clear range feedback with negligible per-frame layout work and full screen-reader copy.
 */
export class HakiRadiusUi {
  /** @param {Object} game @param {HTMLElement|null} root */
  constructor(game, root) {
    this.game = game;
    this.root = root;
    this.last = '';
    this.circumference = 276.46;
    this.sweep = root?.querySelector('.haki-sweep') ?? null;
    this.stage = root?.querySelector('.haki-stage') ?? null;
    this.radius = root?.querySelector('.haki-distance') ?? null;
    this.name = root?.querySelector('.haki-name') ?? null;
    this.time = root?.querySelector('.haki-time') ?? null;
    this.pips = [...(root?.querySelectorAll('.haki-pip') ?? [])];
  }

  /** @returns {void} */
  update() {
    if (!this.root) return;
    const state = hakiRadiusState(this.game);
    if (!state.visible) {
      this.root.hidden = true;
      this.last = '';
      return;
    }
    const key = `${state.rank}|${state.radius}|${state.remaining}|${state.sweep.toFixed(3)}|${state.primary}|${state.accent}`;
    if (key === this.last) return;
    this.last = key;
    this.root.hidden = false;
    this.root.setAttribute('aria-label', state.ariaLabel);
    this.root.style.setProperty('--haki-core', state.core);
    this.root.style.setProperty('--haki-primary', state.primary);
    this.root.style.setProperty('--haki-accent', state.accent);
    this.sweep?.style.setProperty('stroke-dashoffset', String(this.circumference * (1 - state.sweep)));
    if (this.stage) this.stage.textContent = `STAGE ${state.rank}`;
    if (this.radius) this.radius.textContent = `${state.radius}`;
    if (this.name) this.name.textContent = state.name;
    if (this.time) this.time.textContent = `${state.remaining}s`;
    this.pips.forEach((pip, index) => pip.classList.toggle('earned', index < state.rank));
  }
}
