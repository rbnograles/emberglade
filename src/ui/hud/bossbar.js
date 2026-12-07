// The raid boss's health bar, under the compass while it is in sight, and the damage of every blow,
// arrow or spell the player lands, floating up off what it struck. Both are plain elements over the
// canvas, placed each frame.
import * as THREE from 'three';
import { TIER_NAMES } from '../../game/creatures/mythics.js';
import { GATES } from '../../game/combat/bossfight.js';
import { POP_TIME, easeOutBack, easeOutCubic } from '../../render/effects/feel.js';

const LIFE = 1.1; // seconds a number floats before it is gone
const RISE = 70; // pixels it rises over its life
const MOST = 40; // numbers on screen at once; the oldest goes first
const SPREAD = 0.6; // tiles: numbers from blows in quick succession scatter this much
const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
const whole = new Intl.NumberFormat('en');
const at = new THREE.Vector3();

export const formatDamage = (n) => (n >= 10000 ? compact.format(n) : whole.format(Math.round(n)));

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

export class BossBar {
  constructor(root = document.getElementById('hud')) {
    this.bar = el('div', 'bossbar');
    this.bar.id = 'bossbar';
    this.bar.hidden = true;
    this.bar.setAttribute('role', 'status');
    this.name = el('b', 'bb-name');
    this.tier = el('span', 'bb-tier');
    this.days = el('span', 'bb-days');
    const head = el('div', 'bb-head');
    head.append(this.name, this.tier, this.days);
    this.track = el('div', 'bb-track');
    this.track.setAttribute('role', 'progressbar');
    this.track.setAttribute('aria-valuemin', '0');
    this.lag = el('div', 'bb-lag'); // the health just lost, trailing the bar down
    this.fill = el('div', 'bb-fill');
    this.track.append(this.lag, this.fill);
    // the notches at a great creature's gates (bossfight.js); a raid's creature has none
    this.gates = GATES.map((g) => {
      const n = el('div', 'bb-gate');
      n.style.left = `${(g * 100).toFixed(2)}%`;
      this.track.append(n);
      return n;
    });
    this.hp = el('span', 'bb-hp');
    this.dealt = el('span', 'bb-dealt');
    const foot = el('div', 'bb-foot');
    foot.append(this.hp, this.dealt);
    this.bar.append(head, this.track, foot);
    this.layer = el('div', 'damage-numbers');
    root.append(this.bar, this.layer);
    this.numbers = [];
    this.shownLag = 1;
    this.last = '';
  }

  // A blow landed (the game's 'hit' event for a creature): float its damage up from where it struck.
  hit(data) {
    if (!data?.at || !(data.amount > 0)) return;
    // guarded: a great creature took less than the blow (its ceiling, its gate, or a rally)
    const n = el('div', `dmg${data.crit ? ' crit' : ''}${data.boss ? ' boss' : ''}${data.guarded ? ' guarded' : ''}`, formatDamage(Math.max(1, data.amount)));
    this.layer.append(n);
    const j = () => (Math.random() - 0.5) * SPREAD * 2;
    this.numbers.push({ el: n, x: data.at.x + j(), y: data.at.y + j() * 0.5, z: data.at.z + j(), t: 0 });
    while (this.numbers.length > MOST) this.numbers.shift().el.remove();
  }

  update(game, camera, dt, canvas) {
    this.updateBar(game, dt);
    if (!this.numbers.length) return;
    const box = canvas.getBoundingClientRect();
    this.numbers = this.numbers.filter((n) => {
      n.t += dt;
      if (n.t >= LIFE) {
        n.el.remove();
        return false;
      }
      at.set(n.x, n.y, n.z).project(camera);
      const behind = at.z > 1 || at.z < -1;
      n.el.style.display = behind ? 'none' : '';
      if (behind) return true;
      // it pops in (springing past full size and back, settling at exactly 1 after POP_TIME) and rises
      // fast, then slows to a stop, on real time so it keeps moving through a hit-stop
      const k = n.t / LIFE, x = box.left + ((at.x + 1) / 2) * box.width, y = box.top + ((1 - at.y) / 2) * box.height - RISE * easeOutCubic(k);
      const scale = 0.3 + 0.7 * easeOutBack(n.t / POP_TIME);
      n.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(${scale.toFixed(3)})`;
      n.el.style.opacity = String(k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4);
      return true;
    });
  }

  updateBar(game, dt) {
    // a raid's creature in sight comes first; otherwise the great creature the player is fighting
    const raid = game.disasters?.bossBar();
    const b = raid?.near ? raid : game.greatFoe?.() ?? null;
    const show = !!b;
    if (this.bar.hidden === show) this.bar.hidden = !show;
    if (!show) {
      this.shownLag = 1;
      this.foe = null;
      return;
    }
    if (b.name !== this.foe) {
      this.foe = b.name;
      this.shownLag = Math.max(0, Math.min(1, b.hp / b.max));
    }
    const part = Math.max(0, Math.min(1, b.hp / b.max));
    this.shownLag = Math.max(part, this.shownLag - dt * 0.35);
    this.fill.style.width = `${(part * 100).toFixed(2)}%`;
    this.lag.style.width = `${(this.shownLag * 100).toFixed(2)}%`;
    const fight = !raid?.near;
    const key = fight ? `${b.name}|${Math.ceil(b.hp)}|${b.gate}|${b.rally}|${b.skill ?? ''}` : `${b.name}|${Math.ceil(b.hp)}|${Math.round(b.dealt)}|${Math.ceil(b.daysLeft)}`;
    if (key === this.last) return;
    this.last = key;
    this.name.textContent = b.name;
    this.tier.dataset.tier = b.tier;
    this.hp.textContent = `${formatDamage(b.hp)} / ${formatDamage(b.max)}`;
    this.gates.forEach((n, i) => {
      n.hidden = !fight;
      n.classList.toggle('passed', fight && i < b.gate);
    });
    this.bar.classList.toggle('rallying', fight && b.rally);
    if (fight) {
      // a great creature met in the wild: its rank, level, active boss skill callout, and rage phase
      this.tier.textContent = b.rank ?? TIER_NAMES[b.tier] ?? '';
      this.days.textContent = `Lv ${b.level}`;
      const phase = b.rally ? 'Rallying: it shrugs off blows' : b.gate >= b.gates.length ? 'In a last fury' : b.gate ? 'Enraged' : '';
      const cast = b.skill ? `Skill ${b.skillSlot ?? ''}/${b.skills?.length ?? 4}: ${b.skill}` : '';
      this.dealt.textContent = cast && phase ? `${cast} · ${phase}` : cast || phase;
      this.track.setAttribute('aria-valuemax', String(Math.round(b.max)));
      this.track.setAttribute('aria-valuenow', String(Math.round(b.hp)));
      this.track.setAttribute('aria-label', `${b.name} health`);
      return;
    }
    this.tier.textContent = TIER_NAMES[b.tier] ?? '';
    const days = Math.ceil(b.daysLeft);
    this.days.textContent = days >= 1 ? `raid · ${days}d left` : 'raid · last hours';
    this.dealt.textContent = b.dealt > 0 ? `Your damage ${formatDamage(b.dealt)} (${(b.share * 100).toFixed(1)}%)` : 'Your damage 0';
    this.track.setAttribute('aria-valuemax', String(Math.round(b.max)));
    this.track.setAttribute('aria-valuenow', String(Math.round(b.hp)));
    this.track.setAttribute('aria-label', `${b.name} health`);
  }
}
