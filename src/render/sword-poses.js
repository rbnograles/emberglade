import { BoxGeometry, Euler, Group, Mesh, MeshLambertMaterial, Quaternion, Vector3 } from 'three';

/** The sword settings a stance starts from, in the lab and in the game (settings.swordMotion overrides them). */
export const SWORD_DEFAULTS = Object.freeze({ stance: 'drawn', attackTime: 0.5, bodyWeight: 1, guard: 0, tilt: 0, tpLength: 1, tpSlide: 0, tpPitch: 0, tpHeading: 0, tpRoll: 0 });
// Stroke beats, as shares of one stroke: a slow wind-up, a short fast cut that carries on past
// its pose (follow-through), then a slower recovery. The next cut may start at `cancel`.
export const STROKE = Object.freeze({ wind: 0.34, cut: 0.46, follow: 0.62, hit: 0.4, cancel: 0.6 });
// The two-handed leap slam: crouch, spring up spinning once, blade overhead at the top, slam down
// as the feet land, then rise out of the crouch.
export const LEAP = Object.freeze({ crouch: 0.2, launch: 0.24, apex: 0.44, slam: 0.58, follow: 0.66, hit: 0.58, cancel: 0.84, peak: 1.0, travel: 1.0 });
const FOLLOW = 0.18; // how far the blade carries past the cut pose, as a share of the cut
const BODY_FOLLOW = 0.12; // the body carries on less, so a planted foot stays in reach
const DRIVE = 1.2; // speed kept through the cut pose (1 = Catmull-Rom)
const LUNGE = 0.22; // world units the body travels forward on each cut
const UPPER_ARM = 0.24, FOREARM = 0.19; // shoulder to elbow hinge, elbow to the middle of the fist

// Angles for shoulder/torso/elbow motion, intentionally separate from combat rules.
// Blade angles are [heading across the body, angle from vertical] in the torso frame.
const pose = (right, left, yaw, pitch, elbow, knee = 0.2) => ({ right, left, yaw, pitch, elbow, knee });
const STANCES = {
  // Drawn: the blade held out ahead at mid guard, one hand.
  drawn: {
    ready: pose([-0.55, -0.12, 0.18], [-0.45, 0.1, -0.2], 0, 0, 0.55, 0.08),
    guard: [0.56, 0.87],
    crouch: 0, width: 0.184, length: 1, time: 1,
    cuts: [
      [pose([-1.8, -0.45, 0.75], [-0.7, 0.15, -0.5], -0.55, -0.08, 1.0, 0.23), pose([-0.8, 0.5, -0.85], [0.2, -0.1, -0.3], 0.65, 0.14, 0.12, 0.28), [1.84, 0.96], [-1.13, 1.95]],
      [pose([-1.05, 0.5, -0.65], [-0.5, 0.2, -0.3], 0.5, 0.08, 0.8, 0.18), pose([-1.2, -0.75, 1.0], [-0.3, -0.1, -0.6], -0.7, -0.03, 0.15, 0.3), [-1.48, 1.42], [1.45, 1.62]],
      [pose([-2.1, -0.1, 0.25], [-1, 0.1, -0.3], -0.25, -0.12, 1.1, 0.15), pose([-0.55, 0.1, -0.1], [-0.2, 0.1, -0.25], 0.22, 0.24, 0.12, 0.4), [0.22, -0.96], [-0.24, 2.04]],
    ],
  },
  // Low guard: crouched and leaning in, the sword hand by the hip and the tip down at the ground
  // ahead. Cuts rise from the ground.
  low: {
    ready: pose([-0.28, 0.1, 0.32], [-0.4, 0.05, -0.38], 0.28, 0.2, 0.28),
    guard: [0.8, 2.2],
    crouch: 0.13, width: 0.24, length: 1, time: 0.95,
    cuts: [
      [pose([-0.1, -0.3, 0.5], [-0.3, 0, -0.45], 0.55, 0.24, 0.4), pose([-1.95, 0.4, -0.5], [0.1, 0, -0.3], -0.55, -0.04, 0.1, 0.28), [1.6, 2.15], [-0.9, 0.55]],
      [pose([-1.35, 0.4, -0.7], [-0.4, 0.1, -0.3], -0.5, 0.1, 0.7), pose([-1.15, -0.6, 0.9], [-0.3, -0.1, -0.6], 0.7, 0.16, 0.15, 0.3), [-1.4, 1.5], [1.5, 1.6]],
      [pose([-2.3, 0, 0.2], [-0.9, 0.1, -0.3], -0.2, -0.08, 1.1), pose([-0.4, 0.1, 0], [-0.2, 0.1, -0.25], 0.2, 0.34, 0.1, 0.4), [0.2, -0.8], [-0.1, 2.15]],
    ],
  },
  // Two-handed long sword: both fists on the hilt in front, the blade rising across the body.
  // Its third cut is the leap slam.
  great: {
    ready: pose([-0.8, 0.35, -0.32], [-0.8, -0.3, 0.3], 0.3, 0.06, 0.75),
    guard: [0.95, 0.6],
    crouch: 0.05, width: 0.22, length: 1.35, time: 1.25, twoHanded: true,
    // Where the right fist travels, in the body's space (shoulders at x ±0.34, y 0.98). Short blocky
    // arms only meet near the chest, so the hands stay central and the body twist carries the cut.
    hands: {
      ready: [0.06, 0.78, 0.25],
      cuts: [[[0.05, 1.3, 0.05], [0.04, 0.72, 0.2]], [[0.1, 0.86, 0.22], [-0.02, 0.84, 0.25]], null],
      leap: { crouch: [0.06, 0.72, 0.22], apex: [0.04, 1.32, 0], slam: [0.02, 0.7, 0.25] },
    },
    cuts: [
      [pose([-2.5, 0.25, 0.05], [-2.4, -0.3, 0.2], -0.35, -0.12, 0.8), pose([-0.55, -0.35, -0.25], [-0.6, -0.2, 0.3], 0.6, 0.26, 0.15, 0.32), [1.1, -0.55], [-0.95, 2.1]],
      [pose([-1.0, 0.6, -0.55], [-1.0, -0.2, 0.4], -0.75, 0.08, 0.7), pose([-1.15, -0.45, 0.35], [-1.0, -0.4, 0.5], 0.9, 0.12, 0.2, 0.3), [-1.7, 1.45], [1.75, 1.55]],
      null, // the leap slam, below
    ],
    leap: {
      crouch: pose([-0.55, 0.25, -0.25], [-0.6, -0.2, 0.3], 0.25, 0.38, 0.9), crouchBlade: [1.05, 1.85],
      apex: pose([-2.95, 0, -0.1], [-2.9, 0, 0.1], 0, -0.22, 0.45), apexBlade: [0, -1.15],
      slam: pose([-0.65, 0, -0.18], [-0.7, 0, 0.18], 0, 0.5, 0.05, 0.35), slamBlade: [0, 1.95],
    },
  },
  // Draw from the sheath (iai): crouched low over the front foot, the sword sheathed at the left
  // hip, the left hand on the sheath and the right hand across the body on the hilt. Each cut draws
  // the blade out of the sheath, and the recovery puts it back.
  iai: {
    ready: pose([-0.5, 0.3, -0.3], [-0.3, 0, 0.2], 0.35, 0.62, 1.3),
    guard: [-2.25, 1.99], // the blade along the sheath: back, left and 25 degrees down
    crouch: 0.175, width: 0.2, length: 1, time: 0.9, sheathed: true, hipPivot: true,
    feet: [[-0.2, -0.17], [0.11, 0.2]], // [x, z] of the left (back) and right (front) soles
    hands: {
      ready: [-0.01, 0.66, 0.29],
      cuts: [
        [[0.0, 0.7, 0.36], [0.3, 0.88, 0.34]], // a level cut out to the right
        [[0.0, 0.68, 0.36], [0.28, 1.08, 0.26]], // a rising cut up to the right
        [[0.08, 1.28, 0.14], [0.06, 0.78, 0.34]], // drawn up overhead, then straight down
      ],
    },
    cuts: [
      [pose([-0.6, 0.3, -0.3], [-0.3, 0, 0.2], 0.5, 0.6, 1.2), pose([-1.2, -0.4, 0.4], [-0.3, 0, 0.2], -0.45, 0.42, 0.2, 0.3), [-1.7, 1.75], [1.25, 1.58]],
      [pose([-0.6, 0.3, -0.3], [-0.3, 0, 0.2], 0.5, 0.62, 1.2), pose([-1.8, -0.3, 0.3], [-0.3, 0, 0.2], -0.4, 0.3, 0.2, 0.3), [-1.6, 1.85], [1.0, 0.75]],
      [pose([-2.6, 0, 0.1], [-0.3, 0, 0.2], 0.1, 0.25, 0.9), pose([-0.9, 0, 0], [-0.3, 0, 0.2], 0.05, 0.62, 0.2, 0.35), [0.1, -0.9], [0, 2.0]],
    ],
  },
  // The katana stances (game/katana-stances.js). A cut may carry its own beats (shares of the move,
  // as STROKE): the game times the move, and the pose follows it.
  // Middle: both fists on the hilt at the waist, the blade level and straight at the foe. Three cuts:
  // upper right to lower left, left to right, and a thrust with a step in.
  middle: {
    ready: pose([-0.85, 0.3, -0.3], [-0.85, -0.3, 0.3], 0.12, 0.08, 0.8, 0.22),
    guard: [0.04, 1.5],
    crouch: 0.07, width: 0.21, length: 1, time: 1, twoHanded: true,
    hands: {
      ready: [0.04, 0.7, 0.3],
      cuts: [
        [[0.1, 1.22, 0.1], [-0.03, 0.66, 0.28]],
        [[-0.06, 0.82, 0.22], [0.12, 0.82, 0.26]],
        [[0.05, 0.74, 0.1], [0.06, 0.84, 0.38]],
      ],
    },
    cuts: [
      [pose([-2.4, 0.3, 0.05], [-2.3, -0.3, 0.2], -0.4, -0.1, 0.8), pose([-0.6, -0.35, -0.25], [-0.65, -0.2, 0.3], 0.55, 0.24, 0.15, 0.32), [0.95, 0.3], [-1.05, 2.05]],
      [pose([-1.0, 0.6, -0.55], [-1.0, -0.2, 0.4], -0.7, 0.08, 0.7), pose([-1.15, -0.45, 0.35], [-1.0, -0.4, 0.5], 0.85, 0.12, 0.2, 0.3), [-1.6, 1.5], [1.6, 1.55]],
      [pose([-0.7, 0.3, -0.3], [-0.7, -0.3, 0.3], 0.25, -0.04, 1.1, 0.2), pose([-1.25, 0.15, -0.15], [-1.2, -0.15, 0.15], 0, 0.32, 0.1, 0.42), [0.05, 1.52], [0, 1.56], { wind: 0.3, cut: 0.42, follow: 0.56, hit: 0.4, cancel: 0.72 }],
    ],
  },
  // High: both fists over the head, the blade angled back over the right shoulder. Two slow cuts:
  // a long pull back that warns the foe, then straight down; and a cut dragged up off the ground.
  high: {
    ready: pose([-2.7, 0.2, -0.15], [-2.65, -0.2, 0.15], 0.1, -0.06, 0.6, 0.24),
    guard: [2.5, 0.75],
    crouch: 0.06, width: 0.23, length: 1, time: 1, twoHanded: true,
    hands: {
      ready: [0.08, 1.26, 0.04],
      cuts: [
        [[0.06, 1.34, -0.06], [0.02, 0.66, 0.3]],
        [[0.14, 0.58, 0.2], [0.03, 1.3, 0.12]],
      ],
    },
    cuts: [
      [pose([-2.95, 0.1, -0.1], [-2.9, -0.1, 0.1], 0.05, -0.2, 0.45, 0.2), pose([-0.65, 0, -0.18], [-0.7, 0, 0.18], 0, 0.5, 0.05, 0.38), [2.9, 1.3], [0, 2.02], { wind: 0.4, cut: 0.53, follow: 0.64, hit: 0.5, cancel: 1 }],
      [pose([-0.5, 0.2, -0.3], [-0.6, -0.2, 0.3], 0.35, 0.36, 0.9, 0.36), pose([-2.8, 0, -0.1], [-2.8, 0, 0.1], -0.25, -0.15, 0.45, 0.2), [1.3, 2.2], [-0.3, 0.2], { wind: 0.28, cut: 0.45, follow: 0.58, hit: 0.41, cancel: 1 }],
    ],
  },
  // Sheathed: the draw stance (iai) for the katana's dash. The blade comes out across the body as the
  // dash crosses the line and goes back into the sheath; the snap clicks it home again.
  sheathed: {
    ready: pose([-0.5, 0.3, -0.3], [-0.3, 0, 0.2], 0.35, 0.62, 1.3),
    guard: [-2.25, 1.99],
    crouch: 0.175, width: 0.2, length: 1, time: 1, sheathed: true, hipPivot: true,
    feet: [[-0.2, -0.17], [0.11, 0.2]],
    hands: {
      ready: [-0.01, 0.66, 0.29],
      cuts: [
        [[0.0, 0.7, 0.36], [0.3, 0.88, 0.34]],
        [[0.08, 0.7, 0.36], [-0.01, 0.66, 0.29]],
      ],
    },
    cuts: [
      [pose([-0.6, 0.3, -0.3], [-0.3, 0, 0.2], 0.5, 0.6, 1.2), pose([-1.2, -0.4, 0.4], [-0.3, 0, 0.2], -0.45, 0.42, 0.2, 0.3), [-1.7, 1.75], [1.25, 1.58], { wind: 0.06, cut: 0.3, follow: 0.45, hit: 0.3, cancel: 1 }],
      [pose([-0.7, 0.3, -0.3], [-0.3, 0, 0.2], 0.2, 0.5, 1.0), pose([-0.5, 0.3, -0.3], [-0.3, 0, 0.2], 0.4, 0.66, 1.3, 0.3), [-1.0, 1.7], [-2.25, 1.99], { wind: 0.35, cut: 0.6, follow: 0.72, hit: 0.6, cancel: 1 }],
    ],
  },
};
const SHEATH_GRIP = 0.07; // from the middle of the fist to the sheath's mouth, along the blade
export const STANCE_NAMES = Object.keys(STANCES);
const stanceOf = (name) => STANCES[name] ?? STANCES.drawn;

const flat = (p) => [...p.right, ...p.left, p.yaw, p.pitch, p.elbow, p.knee];
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const smooth = (t) => { const u = clamp01(t); return u * u * (3 - 2 * u); };
// The cut a combo count stands for: a stance has two or three cuts.
const wrapIn = (stance, combo) => { const n = stanceOf(stance).cuts.length; return ((combo % n) + n) % n; };
const beatsOf = (cut) => cut?.[4] ?? STROKE;
const bladeLimit = (v, i) => (i === 1 ? Math.min(2.2, v) : v); // past 2.2 rad from vertical the blade folds back on itself

// Hermite keys through points [{ t, v, drive? }]. Every point is a stop except a driven one, which
// is passed at speed (Catmull-Rom times `drive`), so the blade never halts on the cut pose.
function keysFrom(points) {
  return points.map((p, i) => {
    if (!p.drive) return { t: p.t, v: p.v, m: p.v.map(() => 0) };
    const a = points[i - 1], b = points[i + 1];
    return { t: p.t, v: p.v, m: p.v.map((_, j) => p.drive * (b.v[j] - a.v[j]) / (b.t - a.t)) };
  });
}

// Keys for one stroke: rest, wind-up, cut, follow-through, rest.
function strokeKeys(rest, wind, cut, carry = FOLLOW, limit = (v) => v, beats = STROKE) {
  const follow = cut.map((v, i) => limit(v + (v - wind[i]) * carry, i));
  return keysFrom([{ t: 0, v: rest }, { t: beats.wind, v: wind }, { t: beats.cut, v: cut, drive: DRIVE },
    { t: beats.follow, v: follow }, { t: 1, v: rest }]);
}

// Keys for the leap slam: rest, crouch, blade overhead at the top, slam, follow-through, rest.
function leapKeys(rest, crouch, apex, slam, carry, limit = (v) => v) {
  const follow = slam.map((v, i) => limit(v + (v - apex[i]) * carry, i));
  return keysFrom([{ t: 0, v: rest }, { t: LEAP.crouch, v: crouch }, { t: LEAP.apex, v: apex },
    { t: LEAP.slam, v: slam, drive: DRIVE }, { t: LEAP.follow, v: follow }, { t: 1, v: rest }]);
}

// Cubic Hermite through the keys: position and speed are both continuous.
function hermite(keys, t) {
  const u = clamp01(t);
  let i = 0;
  while (i < keys.length - 2 && u > keys[i + 1].t) i++;
  const a = keys[i], b = keys[i + 1], h = b.t - a.t, s = (u - a.t) / h, s2 = s * s, s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = 3 * s2 - 2 * s3, h11 = s3 - s2;
  return a.v.map((v, j) => h00 * v + h10 * h * a.m[j] + h01 * b.v[j] + h11 * h * b.m[j]);
}

const BODY_KEYS = Object.fromEntries(Object.entries(STANCES).map(([name, s]) => [name, s.cuts.map((cut) => (cut
  ? strokeKeys(flat(s.ready), flat(cut[0]), flat(cut[1]), BODY_FOLLOW, undefined, beatsOf(cut))
  : leapKeys(flat(s.ready), flat(s.leap.crouch), flat(s.leap.apex), flat(s.leap.slam), BODY_FOLLOW)))]));

const HAND_KEYS = Object.fromEntries(Object.entries(STANCES).filter(([, s]) => s.hands).map(([name, s]) => [name,
  s.cuts.map((cut, i) => {
    const h = s.hands;
    return cut ? strokeKeys(h.ready, h.cuts[i][0], h.cuts[i][1], BODY_FOLLOW, undefined, beatsOf(cut)) : leapKeys(h.ready, h.leap.crouch, h.leap.apex, h.leap.slam, BODY_FOLLOW);
  })]));

/** The stance in use: the chosen one for a sword or greatsword, 'drawn' for anything else. */
/**
 * The attack pattern a weapon carries: its own `stance` (katanas draw from the sheath, rapiers and
 * duelists' blades hold the low guard), else the two-handed stance for a greatsword, else drawn.
 */
export const weaponStance = (def, heldStyle) => (STANCES[def?.stance] ? def.stance : heldStyle === 'greatsword' ? 'great' : 'drawn');

export const stanceFor = (hero, tuning) => ((hero.heldStyle === 'sword' || hero.heldStyle === 'greatsword') && STANCES[tuning.stance] ? tuning.stance : 'drawn');

/** True when this stance's cut is the leap slam. */
export const isLeap = (stance, combo) => !stanceOf(stance).cuts[wrapIn(stance, combo)];

/**
 * The timing of one stroke: when it lands (`hit`), when the next may start (`cancel`), how long it
 * takes against the stroke-duration setting (`time`), and whether it is the leap slam.
 */
export function strokeInfo(stance, combo) {
  const s = stanceOf(stance), leap = isLeap(stance, combo);
  const beats = beatsOf(s.cuts[wrapIn(stance, combo)]);
  return { hit: leap ? LEAP.hit : beats.hit, cancel: leap ? LEAP.cancel : beats.cancel, time: s.time * (leap ? 1.45 : 1), leap };
}

/**
 * How: Samples the wind-up, cut, follow-through and recovery keys, starting/ending at the same stance.
 * Why: The reel's full-body attacks need readable weight shifts rather than just a moving wrist.
 * Benefits: Pause and slow-motion inspect continuous motion with the real articulated grip.
 * @param {number} progress Normalized attack time, or 1 for ready stance.
 * @param {number} combo Stroke index.
 * @param {string} [stance='drawn'] One of STANCE_NAMES.
 * @returns {object} Interpolated local joint angles.
 */
export function sampleLabPose(progress, combo = 0, stance = 'drawn') {
  const name = BODY_KEYS[stance] ? stance : 'drawn';
  const v = hermite(BODY_KEYS[name][wrapIn(name, combo)], progress);
  return { right: v.slice(0, 3), left: v.slice(3, 6), yaw: v[6], pitch: v[7], elbow: v[8], knee: v[9] };
}

/** World units the body has moved forward by `progress` through a cut. */
export const lungeAt = (progress) => LUNGE * smooth((progress - 0.22) / 0.3);

/**
 * Where the stroke carries the body: `forward` along the facing and `up` off the ground (the leap).
 * @returns {{ forward: number, up: number }}
 */
export function rootAt(progress, stance, combo) {
  if (!isLeap(stance, combo)) return { forward: lungeAt(progress), up: 0 };
  const u = clamp01((progress - LEAP.launch) / (LEAP.slam - LEAP.launch));
  // A quick rise, a short hang, then a hard drop onto the slam.
  const up = u <= 0 || u >= 1 ? 0 : u < 0.5 ? 1 - (1 - u / 0.5) ** 2 : 1 - ((u - 0.5) / 0.5) ** 2;
  return { forward: LEAP.travel * smooth((progress - LEAP.launch) / (LEAP.slam - LEAP.launch)), up: LEAP.peak * up };
}

const foot = new Vector3();
const inverse = new Quaternion();
const chain = new Quaternion();
const blade = new Quaternion();
const angles = new Euler(0, 0, 0, 'YXZ');
const reach = new Vector3(), wrist = new Vector3(), elbow = new Vector3(), pole = new Vector3(), along = new Vector3();
const bend = new Quaternion(), twist = new Quaternion();
const turnNow = new Quaternion(), turnNext = new Quaternion(), roll = new Quaternion(), cant = new Quaternion();
const motion = new Vector3(), axisNext = new Vector3();
const gripAt = new Vector3(), tipAt = new Vector3(), upAt = new Vector3(), floorAt = new Vector3(), lift = new Quaternion(), hip = new Vector3();
const Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
// The game holds a sword with its edge in line with the knuckles (characters.js turns it a quarter
// about its length). Measured against the game's ready pose, that grip is this turn in the lab's frame.
const REST_ROLL = -1.1;
const bladeCache = new Map();

// Blade keys for a stance and cut, with the guard (the rest pose) turned by the placement offsets.
function bladeKeys(stance, combo, tuning) {
  const dp = tuning.tpPitch ?? 0, dh = tuning.tpHeading ?? 0, key = `${stance}:${wrapIn(stance, combo)}:${dh}:${dp}`;
  if (!bladeCache.has(key)) {
    if (bladeCache.size > 64) bladeCache.clear();
    const s = stanceOf(stance), guard = [s.guard[0] + dh, s.guard[1] + dp], cut = s.cuts[wrapIn(stance, combo)];
    bladeCache.set(key, cut ? strokeKeys(guard, cut[2], cut[3], FOLLOW, bladeLimit, beatsOf(cut))
      : leapKeys(guard, s.leap.crouchBlade, s.leap.apexBlade, s.leap.slamBlade, FOLLOW, bladeLimit));
  }
  return bladeCache.get(key);
}

/**
 * The blade's turn about its own length. At rest it holds REST_ROLL (plus the roll setting); in a
 * fast cut it turns so an edge leads the swing and the flat never slaps through the air.
 */
function bladeRoll(keys, progress, tuning) {
  const rest = REST_ROLL + (tuning.tpRoll ?? 0), e = 1e-3;
  const [h0, p0] = hermite(keys, progress), [h1, p1] = hermite(keys, Math.min(1, progress + e));
  turnNow.setFromEuler(angles.set(p0, h0, 0, 'YXZ'));
  turnNext.setFromEuler(angles.set(p1, h1, 0, 'YXZ'));
  axisNext.copy(Y).applyQuaternion(turnNext);
  motion.copy(axisNext).applyQuaternion(turnNow.invert()); // where the blade is heading, in its own frame
  const speed = Math.hypot(motion.x, motion.z) / e;
  if (speed < 1e-6) return rest;
  let edge = Math.atan2(-motion.z, motion.x); // the edge (local x) laid along the motion
  edge -= Math.PI * Math.round((edge - rest) / Math.PI); // either edge will do: take the nearer turn
  return rest + (edge - rest) * smooth((speed - 4) / 10);
}

function aimBlade(hero, progress, combo, stance, tuning) {
  const keys = bladeKeys(stance, combo, tuning);
  const [heading, pitch] = hermite(keys, progress);
  blade.setFromEuler(angles.set(pitch, heading, 0, 'YXZ'))
    .multiply(roll.setFromAxisAngle(Y, bladeRoll(keys, progress, tuning)))
    .multiply(cant.setFromAxisAngle(Z, (tuning.tilt ?? 0) - 0.15));
  chain.identity();
  for (let node = hero.held.parent; node !== hero.frame; node = node.parent) chain.premultiply(node.quaternion);
  hero.held.quaternion.copy(chain.invert()).multiply(blade);
}

// Weapon placement: the blade's length in the hand and where along the hilt the fist closes.
function placeWeapon(hero, stance, tuning) {
  const held = hero.held;
  if (!held.userData.labBase || held.userData.labBaseFor !== hero.heldId) {
    // A new weapon came into the hand: its grip, as the game set it, is where placement starts.
    held.userData.labBase = held.position.clone();
    held.userData.labBaseFor = hero.heldId;
  }
  held.scale.setScalar((hero.heldBaseScale ?? 1) * stanceOf(stance).length * (tuning.tpLength ?? 1));
  held.position.copy(held.userData.labBase).add(along.set(0, -(tuning.tpSlide ?? 0), 0).applyQuaternion(held.quaternion));
}

/**
 * Two-bone reach: puts the fist of `arm` on `point` (in the arm's parent space) with the elbow
 * hanging down and out to `side` (-1 left, 1 right). Past full reach the arm may stretch up to
 * `stretch` times its length (only the free arm: a stretched sword arm would stretch the sword).
 * Returns the elbow bend in radians.
 */
export function reachHand(arm, point, side, stretch = 1) {
  reach.copy(point).sub(arm.position);
  const full = UPPER_ARM + FOREARM, grow = Math.min(stretch, Math.max(1, reach.length() / full));
  arm.scale.set(1, grow, 1);
  const d = Math.min(full - 1e-4, Math.max(UPPER_ARM - FOREARM + 1e-3, reach.length() / grow));
  const flex = Math.acos(Math.max(-1, Math.min(1, (d * d - UPPER_ARM ** 2 - FOREARM ** 2) / (2 * UPPER_ARM * FOREARM))));
  wrist.set(0, -UPPER_ARM - FOREARM * Math.cos(flex), FOREARM * Math.sin(flex)).normalize();
  reach.normalize();
  bend.setFromUnitVectors(wrist, reach);
  // Turn about the reach line so the elbow points at the pole: down and out from the body.
  elbow.set(0, -1, 0).applyQuaternion(bend).projectOnPlane(reach);
  pole.set(0.7 * side, -1, -0.25).projectOnPlane(reach);
  if (elbow.lengthSq() > 1e-8 && pole.lengthSq() > 1e-8) {
    const angle = Math.atan2(elbow.clone().cross(pole).dot(reach), elbow.dot(pole));
    twist.setFromAxisAngle(reach, angle);
    bend.premultiply(twist);
  }
  arm.quaternion.copy(bend);
  return flex;
}

// Solve the two equal-length leg segments to a sole target. Undo the body twist and
// weight shift first so a planted foot stays on its mark as the hips move over it.
export function placeFoot(hero, leg, hinge, x, lift, z) {
  const frame = hero.frame;
  foot.set(x, lift, z).multiply(frame.scale).sub(frame.position)
    .applyQuaternion(inverse.copy(frame.quaternion).invert()).divide(frame.scale).sub(leg.position);
  const down = Math.hypot(foot.x, foot.y);
  const knee = 2 * Math.acos(Math.min(1, foot.length() / 0.50));
  leg.rotation.set(-Math.atan2(foot.z, down) - knee / 2, 0, Math.atan2(foot.x, -foot.y), 'ZXY');
  hinge.rotation.x = knee;
}

/** Gives the model back to its own animation: the weapon to its grip and size, the arm and hips to rest. */
export function releaseSwordPose(hero) {
  const held = hero.held;
  if (held.userData.labBase) {
    if (held.userData.labBaseFor === hero.heldId) held.position.copy(held.userData.labBase);
    delete held.userData.labBase;
    delete held.userData.labBaseFor;
  }
  held.scale.setScalar(hero.heldBaseScale ?? 1);
  hero.armL.scale.set(1, 1, 1);
  hero.armR.scale.set(1, 1, 1);
  if (hero.armR.userData.swordBase) hero.armR.position.copy(hero.armR.userData.swordBase);
  if (hero.swordSheath) hero.swordSheath.visible = false;
  hero.frame.position.set(0, 0, 0);
}

/**
 * Samples the feet, hips, arms and blade on the same stroke clock. `tuning.stance` picks the stance;
 * the tp* settings place the weapon in the hand.
 */
export function applyLabPose(hero, progress, combo, clock, speed, tuning) {
  const blades = hero.heldStyle === 'sword' || hero.heldStyle === 'greatsword';
  const stance = stanceFor(hero, tuning);
  hero.armL.scale.set(1, 1, 1);
  hero.armR.userData.swordBase ??= hero.armR.position.clone();
  hero.armR.position.copy(hero.armR.userData.swordBase);
  const s = STANCES[stance], leap = isLeap(stance, combo);
  const pose = sampleLabPose(progress, combo, stance);
  const stride = Math.min(1, speed / 4);
  const step = Math.sin(hero.phase);
  const lead = wrapIn(stance, combo) === 1 ? 1 : -1;
  const scale = hero.frame.scale;
  let soleLift = [0, 0], soleZ = [0, 0], drop, shift, forward, spin = 0;
  if (leap) {
    // Sink into the crouch, spring, tuck the feet and spin once on the way up, land in a crouch.
    const load = smooth(progress / LEAP.crouch) - smooth((progress - LEAP.crouch) / (LEAP.launch - LEAP.crouch));
    const air = smooth((progress - LEAP.launch) / 0.06) - smooth((progress - (LEAP.slam - 0.08)) / 0.08);
    const land = smooth((progress - (LEAP.slam - 0.02)) / 0.04) - smooth((progress - LEAP.follow) / (1 - LEAP.follow));
    drop = 0.17 * load + 0.2 * land;
    shift = 0;
    forward = 0.06 * land;
    soleLift = [0.2 * air, 0.14 * air];
    soleZ = [0.08 * air - 0.06 * land, -0.04 * air + 0.12 * land];
    spin = -2 * Math.PI * smooth((progress - LEAP.launch) / (LEAP.apex - LEAP.launch));
  } else {
    // Lift during the wind-up, plant as the cut lands, then pick up and return.
    const advance = smooth((progress - 0.06) / 0.34);
    const retract = smooth((progress - 0.66) / 0.34);
    const reachOut = advance - retract;
    const lift = Math.sin(Math.PI * advance) * 0.095 + Math.sin(Math.PI * retract) * 0.065;
    const load = smooth(progress / 0.24) - smooth((progress - 0.24) / 0.2);
    const transfer = smooth((progress - 0.26) / 0.24) - retract;
    const travel = stride * (1 - reachOut * 0.8);
    shift = lead * (0.054 * transfer - 0.035 * load) + travel * Math.cos(hero.phase) * 0.022;
    drop = 0.032 * load + 0.03 * transfer;
    forward = 0.085 * transfer - 0.04 * load;
    for (const [i, side] of [[0, -1], [1, 1]]) {
      const stepping = side === lead;
      soleLift[i] = Math.max(0, side * Math.cos(hero.phase)) ** 2 * travel * 0.09 + (stepping ? lift : 0);
      soleZ[i] = side * step * travel * 0.14 + (stepping ? reachOut * 0.19 : 0);
    }
  }
  // the sheathed charge sinks lower and leans in as it fills (tuning.charge, 0 to 1)
  const charge = tuning.charge ?? 0;
  hero.frame.position.set(shift * scale.x, (-0.065 - s.crouch - drop - CHARGE_SINK * charge) * scale.y, forward * scale.z);
  hero.frame.rotation.set(pose.pitch * tuning.bodyWeight + CHARGE_LEAN * charge + Math.sin(clock * 1.7) * 0.012,
    pose.yaw * tuning.bodyWeight + spin, -shift * 0.9);
  if (s.hipPivot) {
    // A deep lean bends at the hips, not at the feet: keep the hips over the feet.
    hip.set(0, HIP_HEIGHT, 0).multiply(scale);
    hero.frame.position.add(hip).sub(hip.applyQuaternion(hero.frame.quaternion));
  }
  hero.armR.rotation.set(...pose.right);
  hero.armL.rotation.set(...pose.left);
  if (!s.twoHanded) hero.armL.rotation.x -= step * stride * 0.42;
  hero.bendJoints({ elbowR: Math.max(0, pose.elbow + tuning.guard), elbowL: 0.48 });
  for (const [i, side] of [[0, -1], [1, 1]]) {
    const [x, z] = s.feet?.[i] ?? [side * s.width, -side * 0.035];
    placeFoot(hero, side < 0 ? hero.legL : hero.legR, hero.joints[i + 2].hinge, x, soleLift[i], z + soleZ[i]);
  }
  if (blades) aimBlade(hero, progress, combo, stance, tuning);
  else hero.held.rotation.z += tuning.tilt ?? 0;
  if (hero.heldId) placeWeapon(hero, stance, tuning);
  if (s.hands && blades) {
    // The right fist follows the hand path; the blade keeps its own aim, so it is re-aimed after.
    const hand = hermite(HAND_KEYS[stance][wrapIn(stance, combo)], progress);
    if (s.sheathed) shoulderToward(hero.armR, reach.set(...hand));
    hero.joints[1].hinge.rotation.set(-reachHand(hero.armR, reach.set(...hand), 1), 0, 0);
    aimBlade(hero, progress, combo, stance, tuning);
    placeWeapon(hero, stance, tuning);
  }
  if (blades) keepTipOffGround(hero);
  const sheath = s.sheathed && blades ? placeSheath(hero, progress <= 0 || progress >= 1) : null;
  if (hero.swordSheath) hero.swordSheath.visible = !!sheath;
  if (s.twoHanded && blades) {
    // The left fist closes on the hilt one fist below the right.
    hero.held.updateWorldMatrix(true, false);
    const grip = hero.held.parent.localToWorld((hero.held.userData.labBase ?? hero.held.position).clone());
    const up = new Vector3(0, 1, 0).transformDirection(hero.held.matrixWorld);
    grip.addScaledVector(up, -0.12 * Math.abs(scale.y));
    hero.armL.parent.updateWorldMatrix(true, false);
    hero.armL.parent.worldToLocal(grip);
    hero.joints[0].hinge.rotation.set(-reachHand(hero.armL, grip, -1, 1.25), 0, 0);
  } else if (sheath) {
    // The left hand holds the sheath just behind its mouth, whatever the right hand does.
    hero.joints[0].hinge.rotation.set(-reachHand(hero.armL, sheath, -1, 1.2), 0, 0);
  }
}

const HIP_HEIGHT = 0.5; // the top of the legs, in the body's space
const CHARGE_SINK = 0.06, CHARGE_LEAN = 0.14; // a full sheathed charge: this much lower, this much more lean

/**
 * Short blocky arms cannot cross the body, so a reach past the arm's length brings the shoulder
 * forward and in (up to 0.1) instead of stretching the arm and the sword with it.
 */
function shoulderToward(arm, point) {
  const base = arm.userData.swordBase;
  const gap = point.distanceTo(base) - (UPPER_ARM + FOREARM) + 0.01;
  if (gap > 0) arm.position.copy(base).addScaledVector(along.copy(point).sub(base).normalize(), Math.min(0.1, gap));
}

/**
 * Turns the blade up about the fist when its tip would go into the ground (the low guard's tip
 * rests just above it). Works in the body's space, where the rig has no mirror.
 */
function keepTipOffGround(hero) {
  const held = hero.held, frame = hero.frame;
  if (!held.geometry) return;
  if (!held.geometry.boundingBox) held.geometry.computeBoundingBox();
  if (!(held.geometry.boundingBox.max.y > 0)) return; // an empty hand model
  hero.group.updateMatrixWorld(true);
  gripAt.setFromMatrixPosition(held.matrixWorld);
  tipAt.set(0, held.geometry.boundingBox.max.y, 0).applyMatrix4(held.matrixWorld);
  floorAt.copy(hero.group.position);
  floorAt.y += 0.03;
  if (tipAt.y >= floorAt.y) return;
  upAt.copy(floorAt).setY(floorAt.y + 1);
  frame.worldToLocal(gripAt);
  frame.worldToLocal(tipAt);
  frame.worldToLocal(floorAt);
  frame.worldToLocal(upAt);
  upAt.sub(floorAt).normalize(); // world up, in the body's space
  const length = tipAt.distanceTo(gripAt);
  const now = tipAt.sub(gripAt).divideScalar(length);
  const rise = Math.min(1, Math.max(-1, -gripAt.clone().sub(floorAt).dot(upAt) / length)); // lowest the tip may point
  const flat = now.clone().addScaledVector(upAt, -now.dot(upAt));
  if (flat.lengthSq() < 1e-8) return;
  const wanted = flat.normalize().multiplyScalar(Math.sqrt(1 - rise * rise)).addScaledVector(upAt, rise);
  lift.setFromUnitVectors(now, wanted);
  chain.identity();
  for (let node = held.parent; node !== frame; node = node.parent) chain.premultiply(node.quaternion);
  held.quaternion.premultiply(chain).premultiply(lift).premultiply(chain.invert());
}

/**
 * The sheath takes the blade's place at rest (measured whenever the sword is at rest, kept through
 * the stroke), so the sword always goes back into it. Returns the point the left hand holds, in the
 * body's space.
 */
function placeSheath(hero, atRest) {
  if (!hero.held.geometry.boundingBox) hero.held.geometry.computeBoundingBox();
  if (!(hero.held.geometry.boundingBox.max.y > 0)) return null; // an empty hand model
  let sheath = hero.swordSheath;
  if (!sheath) {
    sheath = new Group();
    const lacquer = new MeshLambertMaterial({ color: 0x2a1c1a }), collar = new MeshLambertMaterial({ color: 0xb08a3e });
    const box = new BoxGeometry(1, 1, 1);
    const body = new Mesh(box, lacquer), mouth = new Mesh(box, collar), end = new Mesh(box, collar);
    for (const part of [body, mouth, end]) part.castShadow = true;
    sheath.add(body, mouth, end);
    sheath.userData.parts = { body, mouth, end };
    hero.frame.add(sheath);
    hero.swordSheath = sheath;
  }
  const held = hero.held, frame = hero.frame;
  if (atRest || !sheath.userData.rest) {
    if (!held.geometry.boundingBox) held.geometry.computeBoundingBox();
    hero.group.updateMatrixWorld(true);
    const grip = frame.worldToLocal(gripAt.setFromMatrixPosition(held.matrixWorld)).clone();
    const tip = frame.worldToLocal(tipAt.set(0, held.geometry.boundingBox.max.y, 0).applyMatrix4(held.matrixWorld));
    const length = tip.distanceTo(grip);
    chain.identity();
    for (let node = held.parent; node !== frame; node = node.parent) chain.premultiply(node.quaternion);
    sheath.userData.rest = { grip, axis: tip.sub(grip).normalize().clone(), length, turn: chain.multiply(held.quaternion).clone() };
  }
  const { grip, axis, length: reach, turn } = sheath.userData.rest;
  const length = reach - SHEATH_GRIP + 0.03;
  sheath.position.copy(grip).addScaledVector(axis, SHEATH_GRIP);
  sheath.quaternion.copy(turn); // the blade's own turn, so the sheath's flat lies with the blade's
  const { body, mouth, end } = sheath.userData.parts;
  body.scale.set(0.1, length, 0.065);
  body.position.set(0, length / 2, 0);
  mouth.scale.set(0.115, 0.035, 0.08);
  mouth.position.set(0, 0.0175, 0);
  end.scale.set(0.11, 0.03, 0.075);
  end.position.set(0, length - 0.015, 0);
  return along.copy(grip).addScaledVector(axis, SHEATH_GRIP + 0.07);
}
