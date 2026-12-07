import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { titanRig, TITAN_SEAT, TITAN_PART, TITAN_MOVES, reach } from '../../src/render/creature-rigs/special/titan-rig.js';
import { buildRigs } from '../../src/render/characters/animals.js';
import { ENEMY_RIGS } from '../../src/render/creature-rigs/creatures.js';
import { Enemies } from '../../src/render/characters/characters.js';
import { THRONE } from '../../src/game/story/throne.js';
import { WANDERERS } from '../../src/game/creatures/mythics.js';

// The Unmade Titan's own rig (render/creature-rigs/special/titan-rig.js): its budget, its height, that its sculpt fits the
// throne game/throne.js builds, and that the motion Enemies drives it with keeps it there.

const KIND_SIZE = WANDERERS.unmade.size;

describe('the Titan sculpt', () => {
  const built = buildRigs({ unmade: titanRig() }).unmade;
  const tris = built.parts.reduce((n, p) => n + p.model.idx.length / 3, built.body.idx.length / 3);
  let top = 0;
  for (const p of built.parts) for (let i = 1; i < p.model.pos.length; i += 3) top = Math.max(top, p.model.pos[i]);

  it('stays near the dragons\' triangle budget', () => {
    // the dragons are 36-39k; the Titan is one creature on one screen, and is allowed a little more
    expect(tris).toBeLessThan(52000);
  });

  it('stands 38 to 40 tiles tall, at the kind\'s own size', () => {
    expect(KIND_SIZE).toBe(8);
    expect(top * KIND_SIZE).toBeGreaterThanOrEqual(38);
    expect(top * KIND_SIZE).toBeLessThanOrEqual(40);
  });

  it('has knees, elbows and hands jointed under their parents', () => {
    const parts = titanRig().parts;
    for (const side of [0, 1]) {
      expect(parts[TITAN_PART.shin[side]].kind).toBe('shin');
      expect(parts[TITAN_PART.shin[side]].parent).toBe(TITAN_PART.thigh[side]);
      expect(parts[TITAN_PART.foot[side]].parent).toBe(TITAN_PART.shin[side]);
      expect(parts[TITAN_PART.fore[side]].parent).toBe(TITAN_PART.arm[side]);
      expect(parts[TITAN_PART.hand[side]].parent).toBe(TITAN_PART.fore[side]);
    }
    expect(parts[TITAN_PART.jaw].parent).toBe(TITAN_PART.head);
    expect(parts[TITAN_PART.heart].parent).toBe(TITAN_PART.chest);
  });

  it('is the only rig posed by the Titan\'s motion', () => {
    const titans = Object.entries(ENEMY_RIGS).filter(([, rig]) => rig.parts.some((p) => p.kind === 'hips')).map(([k]) => k);
    expect(titans).toEqual(['unmade']);
  });
});

describe('the seat numbers agree with the throne', () => {
  it('rests its thighs on the seat and its forearms on the armrests', () => {
    expect(TITAN_SEAT.seatContact).toBeCloseTo(THRONE.seatHeight, 6);
    expect(TITAN_SEAT.armRest.under).toBeCloseTo(THRONE.seatHeight + THRONE.armHeight, 6);
    expect(Math.abs(TITAN_SEAT.armRest.out - THRONE.seatWidth / 2)).toBeLessThanOrEqual(1.5);
  });

  it('keeps its back off the backrest and its calves off the seat front', () => {
    expect(TITAN_SEAT.backBehind).toBeLessThanOrEqual(THRONE.frontGap + THRONE.seatDepth + 1e-6);
    expect(TITAN_SEAT.calfBehind).toBeLessThanOrEqual(THRONE.frontGap + 1e-6);
    expect(TITAN_SEAT.knee).toBeCloseTo(TITAN_SEAT.shin + TITAN_SEAT.tile * 3.5, 6); // the shin stands on the ankle
  });

  it('solves a reachable arm and refuses none', () => {
    const r = reach(0, 0, 5, -5, 7, 7);
    expect(Number.isFinite(r.upper) && Number.isFinite(r.lower)).toBe(true);
    const far = reach(0, 0, 40, 0, 7, 7); // out of reach: straightened, never NaN
    expect(Number.isFinite(far.upper) && Number.isFinite(far.lower)).toBe(true);
  });
});

describe('the Titan in Enemies', () => {
  const v3 = new THREE.Vector3();
  let game, view, e;
  // One Enemies for the whole file: building another would move the shared part geometry again.
  beforeAll(() => {
    game = { enemies: [], projectiles: [], bolts: [], player: { x: 30, y: 0, z: 0 } };
    view = new Enemies(new THREE.Scene(), game);
    e = { id: 1, kind: 'unmade', x: 0, y: 0, z: 0, dir: 0, hp: 1e9, moving: false, strike: 0 };
    game.enemies.push(e);
  });
  const run = (frames, dt = 0.05, step) => {
    for (let k = 0; k < frames; k++) {
      step?.(k);
      view.update(dt, k * dt);
    }
  };
  // a part's box in the Titan's own frame: x forward from its feet, y up, z to its right
  const box = (i) => {
    const m = view.shown.get(1).parts[i].mesh;
    m.updateWorldMatrix(true, false);
    const d = view.shown.get(1).group.rotation.y, c = Math.cos(d), s = Math.sin(d);
    const b = new THREE.Box3(), p = m.geometry.attributes.position;
    for (let k = 0; k < p.count; k++) {
      v3.fromBufferAttribute(p, k).applyMatrix4(m.matrixWorld);
      const x = v3.x - e.x, z = v3.z - e.z;
      b.expandByPoint(new THREE.Vector3(x * c - z * s, v3.y - e.y, x * s + z * c));
    }
    return b;
  };
  const all = () => view.shown.get(1).parts.map((_, i) => box(i));
  const finite = () => all().every((b) => [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].every(Number.isFinite));

  it('stands on the ground', () => {
    run(30);
    const feet = TITAN_PART.foot.map(box);
    for (const f of feet) {
      expect(f.min.y).toBeGreaterThanOrEqual(-0.1);
      expect(f.min.y).toBeLessThan(0.5);
    }
    expect(Math.max(...all().map((b) => b.max.y))).toBeGreaterThan(36);
  });

  for (const dir of [0, 1.1]) {
    it(`sits on the throne's seat and armrests, facing ${dir}`, () => {
      Object.assign(e, { seated: true, rise: undefined, dir, x: 3, z: -2 });
      run(40);
      const P = TITAN_PART, back = -(THRONE.frontGap + THRONE.seatDepth), arm = THRONE.seatHeight + THRONE.armHeight;
      for (const side of [0, 1]) {
        const thigh = box(P.thigh[side]), shin = box(P.shin[side]), foot = box(P.foot[side]), fore = box(P.fore[side]);
        expect(thigh.min.y).toBeGreaterThan(THRONE.seatHeight - 0.15); // on the seat, not in it
        expect(thigh.min.y).toBeLessThan(THRONE.seatHeight + 0.4);
        expect(shin.min.x).toBeGreaterThan(-THRONE.frontGap - 0.1); // the calves clear the seat's front
        expect(foot.min.x).toBeGreaterThan(-THRONE.frontGap - 0.1);
        expect(foot.min.y).toBeGreaterThan(-0.1); // the feet still on the ground
        expect(foot.min.y).toBeLessThan(0.5);
        expect(fore.min.y).toBeGreaterThan(arm - 0.15); // the forearms lie on the armrests
        expect(fore.min.y).toBeLessThan(arm + 0.6);
        const mid = (fore.min.z + fore.max.z) / 2;
        expect(Math.abs(Math.abs(mid) - THRONE.seatWidth / 2)).toBeLessThan(1.5);
      }
      expect(box(P.hips).min.y).toBeGreaterThan(THRONE.seatHeight - 0.15);
      for (const b of all()) expect(b.min.x).toBeGreaterThan(back - 0.1); // nothing through the backrest
    });
  }

  it('rises from the throne with its feet planted, and never breaks', () => {
    Object.assign(e, { seated: false, dir: 0.4, x: 0, z: 0 });
    let lowest = Infinity, highest = -Infinity;
    for (let r = 0; r <= 1.0001; r += 0.05) {
      e.rise = Math.min(1, r);
      run(6);
      expect(finite()).toBe(true);
      for (const f of TITAN_PART.foot.map(box)) {
        lowest = Math.min(lowest, f.min.y);
        highest = Math.max(highest, f.min.y);
        expect(f.min.x).toBeGreaterThan(-THRONE.frontGap - 0.3);
      }
    }
    expect(lowest).toBeGreaterThan(-0.15);
    expect(highest).toBeLessThan(0.6);
    e.rise = undefined;
    run(40);
    expect(Math.max(...all().map((b) => b.max.y))).toBeGreaterThan(36); // stood all the way up
  });

  it('walks with its legs swinging and does not sink or float', () => {
    Object.assign(e, { seated: false, rise: undefined, dir: 0, moving: true });
    const swing = [];
    run(120, 0.05, () => {
      e.x += 1.4 * 0.05;
      const [a, b] = TITAN_PART.foot.map(box);
      swing.push(a.max.x - b.max.x);
    });
    expect(finite()).toBe(true);
    const tail = swing.slice(40);
    expect(Math.max(...tail) - Math.min(...tail)).toBeGreaterThan(2); // the feet pass each other
    expect(Math.min(...TITAN_PART.foot.map((i) => box(i).min.y))).toBeGreaterThan(-0.3);
    e.moving = false;
    run(40);
  });

  it('raises its arms through a slam\'s wind-up and brings them down on the blow', () => {
    const hands = () => Math.max(...TITAN_PART.hand.map((i) => box(i).max.y));
    run(20);
    const rest = hands();
    Object.assign(e, { windup: 1.4, skillShow: 1.4, activeSkill: { id: 'slam' } });
    let high = -Infinity;
    run(24, 0.05, () => {
      e.windup = Math.max(0, e.windup - 0.05);
      e.skillShow = Math.max(0, e.skillShow - 0.05);
      high = Math.max(high, hands());
    });
    expect(high).toBeGreaterThan(rest + 8);
    run(30, 0.05, () => {
      e.windup = 0;
      e.skillShow = 0;
    });
    expect(hands()).toBeLessThan(high - 6);
    expect(finite()).toBe(true);
  });

  it('has a wind-up for every one of its skills, and a default for any other', () => {
    for (const id of ['slam', 'charge', 'nova', 'cataclysm', 'gaze', 'hunger', 'voice', 'seals', 'roar']) expect(TITAN_MOVES[id], id).toBeTruthy();
    Object.assign(e, { windup: 1, skillShow: 1, activeSkill: { id: 'not-a-skill', look: 'unknown' } });
    run(10);
    expect(finite()).toBe(true);
    Object.assign(e, { windup: 0, skillShow: 0, activeSkill: null });
    run(20);
  });
});
