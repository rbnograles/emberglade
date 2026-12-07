import * as THREE from 'three';

// Wings that beat, and the wind they make. A winged rig ('wing' and 'wingtip' parts, see creature-rigs/country/dragon-rigs.js)
// folds its wings along its back at rest, stretches them now and then, flares them when it breathes,
// and beats them steadily in flight; each downstroke near the ground throws a gust: streaks of wind
// fanning out across the ground and dust kicked up with them, and in the air a downwash under the wings.

const MAX = 400; // pieces of wind and dust on screen at once
const FOLDED = { up: 1.05, sweep: 1.0, tip: -2.3, tipSweep: 0.2 }; // raised and swept back, the hand folded down against the arm
const SPREAD = { up: 0.18, sweep: 0.06, tip: 0.12, tipSweep: 0.04 }; // held out, between beats

/**
 * Advances one winged creature's wings and says where they are this frame.
 *
 * How: eases toward open (flying, a stretch every 7–13 s on the ground, or a strike) or folded, and
 * runs a beat whose pace slows with size; the hand lags the arm so the wing moves as a wave.
 * Why: a single rigid flap reads as a toy; a two-joint wing that folds and lags reads as a dragon.
 *
 * @param {object} v - The view's entry for the creature (state is kept on it).
 * @param {{ flying?: boolean, vault?: { fly: boolean } }} e - The creature (a vault in flight counts as flying).
 * @param {number} size - Its drawn size (ENEMY_KINDS[kind].size).
 * @param {number} dt - Seconds since the last frame.
 * @param {number} strike - 0..1, how far through a strike it is.
 * @param {boolean} flare - Hold the wings open for a boss skill.
 * @param {boolean} bound - Beat the wings faster during a charge.
 * @returns {{ up: number, sweep: number, tip: number, tipSweep: number, gust: number }} Angles in
 *   radians (up: the arm raised; tip: the hand raised from the arm) and the strength of a gust thrown
 *   this frame (0 for none).
 */
export function flapWings(v, e, size, dt, strike, flare = false, bound = false) {
  const aloft = !!(e.flying || e.vault?.fly);
  if (v.flapT === undefined) {
    v.flapT = Math.random() * 6;
    v.open = aloft ? 1 : 0;
    v.stretch = 0;
    v.stretchWait = 3 + Math.random() * 4;
    v.low = false;
  }
  if ((v.stretchWait -= dt) <= 0 && !aloft) {
    v.stretch = 2.6; // two or three beats, then folded again
    v.stretchWait = 7 + Math.random() * 6;
  }
  v.stretch = Math.max(0, v.stretch - dt);
  const want = flare || bound || aloft || v.stretch > 0 || strike > 0.05 ? 1 : 0;
  v.open += (want - v.open) * Math.min(1, dt * (want ? 3 : 1.6));
  const rate = Math.max(2.6, 6.5 / Math.sqrt(Math.max(1, size / 2))); // a big dragon beats slowly
  v.flapT += dt * rate * (bound ? 2.5 : aloft ? 1 : 1.25);
  const beat = Math.sin(v.flapT), lag = Math.sin(v.flapT - 0.9), k = v.open;
  const swing = flare ? 0 : 0.85 * k, strikeLift = flare ? -strike * 0.75 : strike * 0.35;
  const out = {
    up: FOLDED.up + (SPREAD.up - FOLDED.up) * k + beat * swing + strikeLift,
    sweep: FOLDED.sweep + (SPREAD.sweep - FOLDED.sweep) * k,
    tip: FOLDED.tip + (SPREAD.tip - FOLDED.tip) * k + (flare ? strikeLift * 0.35 : lag * 0.55 * k),
    tipSweep: FOLDED.tipSweep + (SPREAD.tipSweep - FOLDED.tipSweep) * k,
    gust: 0,
  };
  // the bottom of a downstroke
  const low = beat < -0.95;
  if (!flare && low && !v.low && k > 0.6) out.gust = k;
  v.low = low;
  return out;
}

export class Gusts {
  constructor(scene) {
    const box = new THREE.BoxGeometry(1, 1, 1);
    const make = (material) => {
      const m = new THREE.InstancedMesh(box, material, MAX);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.setColorAt(0, new THREE.Color());
      m.count = 0;
      m.frustumCulled = false;
      scene.add(m);
      return m;
    };
    // the wind is drawn light on light (it brightens what is behind it); the dust is solid and shrinks away
    this.wind = make(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.dust = make(new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false }));
    this.list = [];
    this.o = new THREE.Object3D();
    this.c = new THREE.Color();
  }

  /**
   * A gust from wings beating over (x, z).
   *
   * @param {number} x - Where the creature is.
   * @param {number} y - Its feet.
   * @param {number} z - Where the creature is.
   * @param {number} ground - The height of the ground under it.
   * @param {number} reach - Half its wingspan, in tiles: how far the gust carries scales with it.
   * @param {number} strength - 0..1.
   * @param {number} [dust] - The colour of the dust it raises.
   */
  blow(x, y, z, ground, reach, strength, dust = 0xd8c8a8) {
    const height = Math.max(0, y - ground), near = Math.max(0, 1 - height / (reach * 1.8)) * strength;
    const add = (p) => this.list.length < MAX * 2 && this.list.push(p);
    if (near > 0.05) {
      // streaks of wind running out across the ground in a ring, and dust thrown up behind them
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2 + Math.random() * 0.25, r = reach * (0.3 + Math.random() * 0.25), speed = reach * (1.4 + Math.random() * 0.8);
        add({ dust: false, x: x + Math.cos(a) * r, y: ground + 0.15 + Math.random() * reach * 0.06, z: z + Math.sin(a) * r, vx: Math.cos(a) * speed, vy: 0, vz: Math.sin(a) * speed,
          a, life: 0.8 + Math.random() * 0.4, max: 1.2, len: reach * 0.22, w: Math.max(0.06, reach * 0.018), k: near });
      }
      for (let i = 0; i < 26; i++) {
        const a = Math.random() * Math.PI * 2, r = reach * (0.2 + Math.random() * 0.6), speed = reach * (0.5 + Math.random() * 0.7);
        add({ dust: true, x: x + Math.cos(a) * r, y: ground + 0.1, z: z + Math.sin(a) * r, vx: Math.cos(a) * speed, vy: reach * (0.1 + Math.random() * 0.3), vz: Math.sin(a) * speed,
          a: Math.random() * 6, life: 1 + Math.random() * 0.6, max: 1.6, len: reach * (0.03 + Math.random() * 0.03), k: near, color: dust });
      }
    }
    if (height > reach * 0.4) {
      // aloft: the downwash under each wing
      for (let i = 0; i < 12; i++) {
        const a = Math.random() * Math.PI * 2, r = reach * (0.35 + Math.random() * 0.6);
        add({ dust: false, up: true, x: x + Math.cos(a) * r, y: y + reach * 0.2, z: z + Math.sin(a) * r, vx: Math.cos(a) * reach * 0.2, vy: -reach * (1.2 + Math.random() * 0.6), vz: Math.sin(a) * reach * 0.2,
          a, life: 0.6 + Math.random() * 0.3, max: 0.9, len: reach * 0.25, w: Math.max(0.06, reach * 0.015), k: strength * 0.8 });
      }
    }
  }

  update(dt) {
    const o = this.o, c = this.c;
    let wind = 0, dust = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      if ((p.life -= dt) <= 0) {
        this.list[i] = this.list[this.list.length - 1];
        this.list.pop();
        continue;
      }
      const f = p.life / p.max; // 1 when thrown, 0 when gone
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vx *= 1 - dt * 1.2; // the air slows it
      p.vz *= 1 - dt * 1.2;
      if (p.dust) p.vy -= p.len * 6 * dt;
      o.position.set(p.x, p.y, p.z);
      if (p.dust) {
        if (dust >= MAX) continue;
        const s = p.len * (0.4 + f);
        o.rotation.set(p.a, p.a * 0.7, 0);
        o.scale.set(s, s, s);
        o.updateMatrix();
        this.dust.setMatrixAt(dust, o.matrix);
        this.dust.setColorAt(dust++, c.setHex(p.color));
      } else {
        if (wind >= MAX) continue;
        const long = p.len * (1.6 - f * 0.6); // it stretches as it runs
        o.rotation.set(0, -p.a, 0);
        if (p.up) o.scale.set(p.w, long, p.w);
        else o.scale.set(long, p.w, p.w * 2.5);
        o.updateMatrix();
        this.wind.setMatrixAt(wind, o.matrix);
        const glow = Math.min(1, f * 1.6) * p.k * 0.8;
        this.wind.setColorAt(wind++, c.setRGB(glow, glow, glow * 1.05));
      }
    }
    for (const [m, n] of [[this.wind, wind], [this.dust, dust]]) {
      m.count = n;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}
