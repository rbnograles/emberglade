/**
 * Screenplay acts for the world-crumble sequence.
 * Each act defines its start/end time in seconds, title, narrative caption,
 * sound cue name, and camera shake intensity.
 * @type {Array<{id: string, start: number, end: number, act: string, line: string, sfx?: string, shake: number}>}
 */
export const CRUMBLE_ACTS = [
  {
    id: 'seal',
    start: 0,
    end: 3.6,
    act: 'ACT I · THE TWENTIETH SEAL SHATTERS',
    line: 'Twenty raid breaks have torn the wards apart. The sky bleeds ash as the final seal gives way.',
    sfx: 'seal_break',
    shake: 0.45,
  },
  {
    id: 'unleash',
    start: 3.6,
    end: 8.2,
    act: 'ACT II · ALL CREATURES BREAK LOOSE',
    line: 'From every territory, great beasts and night horrors surge into the open. Nothing holds them back.',
    sfx: 'roar',
    shake: 0.35,
  },
  {
    id: 'collapse',
    start: 8.2,
    end: 13.5,
    act: 'ACT III · THE MAP FALLS APART',
    line: 'Chasms split the earth beneath your feet. The world is crumbling — only 3 days remain.',
    sfx: 'collapse',
    shake: 0.85,
  },
];

/**
 * Total duration in seconds of the world-crumble screenplay cutscene.
 * @type {number}
 */
export const CUTSCENE_DURATION = 13.5;

/**
 * Plays a multi-act cinematic screenplay overlay over the live 3D world when the
 * 20th raid break triggers the world crumble.
 *
 * How it works:
 * - Creates a full-screen letterboxed overlay with a `<canvas>` for procedural
 *   earth-fissure cracks, falling debris chunks, and crimson/ash flashes.
 * - Steps through `CRUMBLE_ACTS` on `requestAnimationFrame`, triggering drastic
 *   synthesized Web Audio SFX (`seal_break`, `roar`, `rumble`, `collapse`) and
 *   passing camera shake/orbit impulses back to the 3D renderer.
 * - Supports immediate dismissal via the "Skip" button or `Escape`.
 *
 * Why & Benefits:
 * - Gives the 20-break apocalypse an unforgettable, high-impact audiovisual payoff
 *   without needing external video or audio assets.
 * - Cleanly decoupled from `Game` state so it can be triggered automatically on
 *   `worldcrumble` or replayed anytime via `play()`.
 */
export class CrumbleCutscene {
  /**
   * Creates a `CrumbleCutscene` controller.
   *
   * @param {object} opts - Callbacks for audio and 3D camera integration.
   * @param {(name: string) => void} [opts.playSfx] - Plays a named sound effect from `audio.js`.
   * @param {(shake: number, yawDelta: number) => void} [opts.onCamera] - Applies camera shake and slow pan.
   * @param {() => void} [opts.onEnd] - Invoked when the cutscene finishes or is skipped.
   */
  constructor({ playSfx = () => {}, onCamera = () => {}, onEnd = () => {} } = {}) {
    this.playSfx = playSfx;
    this.onCamera = onCamera;
    this.onEnd = onEnd;
    this.active = false;
    this.elapsed = 0;
    this.lastTime = 0;
    this.rafId = null;
    this.firedActs = new Set();
    this.roarPulse = 0;
    this.el = null;
    this.canvas = null;
    this.ctx = null;
    this.cracks = [];
    this.debris = [];
  }

  /**
   * Builds and mounts the DOM overlay for the cutscene if not already created.
   */
  mount() {
    if (this.el || typeof document === 'undefined') return;
    const root = document.createElement('div');
    root.id = 'crumble-cutscene';
    root.style.cssText = [
      'position:fixed;inset:0;z-index:9000;pointer-events:auto;display:none;',
      'background:radial-gradient(circle at center, rgba(45,8,8,0.18) 0%, rgba(12,2,2,0.72) 100%);',
      'font-family:system-ui,-apple-system,sans-serif;color:#f8e8e0;overflow:hidden;',
    ].join('');

    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';

    const topBar = document.createElement('div');
    topBar.style.cssText = 'position:absolute;top:0;left:0;right:0;height:11vh;background:#070304;border-bottom:1px solid rgba(255,90,60,0.35);';

    const botBar = document.createElement('div');
    botBar.style.cssText = [
      'position:absolute;bottom:0;left:0;right:0;min-height:15vh;padding:18px 28px;',
      'background:linear-gradient(180deg, rgba(7,3,4,0.92), #050203);',
      'border-top:1px solid rgba(255,90,60,0.45);display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;',
    ].join('');

    const actEl = document.createElement('div');
    actEl.style.cssText = 'font-size:12px;letter-spacing:0.22em;font-weight:700;color:#ff6a4a;margin-bottom:6px;text-transform:uppercase;';

    const lineEl = document.createElement('div');
    lineEl.style.cssText = 'font-size:20px;line-height:1.4;max-width:720px;font-weight:500;text-shadow:0 2px 10px rgba(0,0,0,0.9);';

    const skipBtn = document.createElement('button');
    skipBtn.textContent = 'Skip Screenplay';
    skipBtn.style.cssText = [
      'position:absolute;top:18px;right:24px;z-index:2;padding:8px 14px;border-radius:6px;',
      'background:rgba(255,90,60,0.2);color:#ffd7cc;border:1px solid rgba(255,90,60,0.55);',
      'cursor:var(--cursor-pointer, pointer);font-size:12px;letter-spacing:0.08em;text-transform:uppercase;',
    ].join('');
    skipBtn.addEventListener('click', () => this.stop());

    botBar.append(actEl, lineEl);
    root.append(canvas, topBar, botBar, skipBtn);
    document.body.appendChild(root);

    this.el = root;
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.actEl = actEl;
    this.lineEl = lineEl;
  }

  /**
   * Generates procedural fissure lines and falling debris particles for the canvas overlay.
   */
  seedEffects() {
    this.cracks = Array.from({ length: 14 }, (_, i) => {
      const startX = (i / 13) * 1.0;
      const pts = [{ x: startX, y: i % 2 === 0 ? 0.12 : 0.88 }];
      let cx = startX, cy = pts[0].y;
      for (let s = 0; s < 6; s++) {
        cx += (Math.random() - 0.5) * 0.12;
        cy += (i % 2 === 0 ? 1 : -1) * (0.08 + Math.random() * 0.09);
        pts.push({ x: cx, y: cy });
      }
      return { pts, appearAt: 8.2 + (i % 5) * 0.65 };
    });

    this.debris = Array.from({ length: 55 }, () => ({
      x: Math.random(),
      y: Math.random() * 0.8,
      vy: 0.12 + Math.random() * 0.35,
      vx: (Math.random() - 0.5) * 0.06,
      size: 3 + Math.random() * 8,
      rot: Math.random() * Math.PI * 2,
      color: Math.random() < 0.35 ? '#ff5c33' : '#2a1c1a',
    }));
  }

  /**
   * Starts playing the world-crumble screenplay cutscene from Act I.
   */
  play() {
    this.mount();
    if (!this.el) return;
    this.active = true;
    this.elapsed = 0;
    this.roarPulse = 0;
    this.firedActs.clear();
    this.seedEffects();
    this.el.style.display = 'block';
    this.lastTime = performance.now();
    this.playSfx('rumble');
    const step = (now) => {
      if (!this.active) return;
      const dt = Math.min(0.1, (now - this.lastTime) / 1000);
      this.lastTime = now;
      this.update(dt);
      if (this.active) this.rafId = requestAnimationFrame(step);
    };
    this.rafId = requestAnimationFrame(step);
  }

  /**
   * Advances the cutscene clock, triggers act SFX, updates camera shake, and draws
   * cracks and falling debris on the canvas.
   *
   * @param {number} dt - Frame delta in seconds.
   */
  update(dt) {
    this.elapsed += dt;
    if (this.elapsed >= CUTSCENE_DURATION) {
      this.stop();
      return;
    }

    const act = CRUMBLE_ACTS.find((a) => this.elapsed >= a.start && this.elapsed < a.end) ?? CRUMBLE_ACTS[CRUMBLE_ACTS.length - 1];
    if (!this.firedActs.has(act.id)) {
      this.firedActs.add(act.id);
      if (this.actEl) this.actEl.textContent = act.act;
      if (this.lineEl) this.lineEl.textContent = act.line;
      if (act.sfx) this.playSfx(act.sfx);
    }

    // Extra staggered creature roars during Act II and earth booms during Act III
    if (act.id === 'unleash') {
      this.roarPulse += dt;
      if (this.roarPulse >= 1.55) {
        this.roarPulse = 0;
        this.playSfx('roar');
      }
    } else if (act.id === 'collapse') {
      this.roarPulse += dt;
      if (this.roarPulse >= 1.8) {
        this.roarPulse = 0;
        this.playSfx('rumble');
      }
    }

    this.onCamera(act.shake, dt * 0.45);
    this.draw(dt, act);
  }

  /**
   * Renders cracks, falling rock debris, and crimson flash pulses onto the overlay canvas.
   *
   * @param {number} dt - Frame delta in seconds.
   * @param {object} act - Currently active screenplay act.
   */
  draw(dt, act) {
    if (!this.canvas || !this.ctx) return;
    const w = (this.canvas.width = window.innerWidth);
    const h = (this.canvas.height = window.innerHeight);
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);

    // Crimson pulse during seal shatter and collapse
    const flash = act.id === 'seal' ? Math.max(0, 1 - this.elapsed * 1.4) * 0.45
      : act.id === 'collapse' ? (Math.sin(this.elapsed * 9) * 0.5 + 0.5) * 0.16 : 0.06;
    ctx.fillStyle = `rgba(170, 24, 14, ${flash.toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);

    // Draw fissures spreading across the screen in Act III
    for (const crack of this.cracks) {
      if (this.elapsed < crack.appearAt) continue;
      ctx.beginPath();
      crack.pts.forEach((p, idx) => {
        const px = p.x * w, py = p.y * h;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.strokeStyle = 'rgba(255, 92, 48, 0.78)';
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(15, 5, 5, 0.92)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // Draw falling debris chunks once the collapse begins
    if (this.elapsed >= 7.8) {
      for (const d of this.debris) {
        d.y += d.vy * dt;
        d.x += d.vx * dt;
        if (d.y > 1.05) {
          d.y = -0.05;
          d.x = Math.random();
        }
        ctx.save();
        ctx.translate(d.x * w, d.y * h);
        ctx.rotate(d.rot + this.elapsed * 1.6);
        ctx.fillStyle = d.color;
        ctx.fillRect(-d.size / 2, -d.size / 2, d.size, d.size * 0.8);
        ctx.restore();
      }
    }
  }

  /**
   * Stops and hides the cutscene overlay.
   */
  stop() {
    if (!this.active) return;
    this.active = false;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafId = null;
    if (this.el) this.el.style.display = 'none';
    this.onEnd();
  }
}
