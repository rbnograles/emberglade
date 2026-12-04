// Impact feedback ("game feel"): one tier table, hit-stop, trauma shake and the squash pop of a struck
// model. All of it is the look of a blow, never its rules: hit-stop slows the time the world is stepped
// with for a moment, the shake turns the camera after it has been aimed (and is undone once the frame is
// drawn, so aim and clicks never wobble), and the pop scales a model. See .claude/skills/game-feel.

// What each event gets, per the game-feel skill's tier table: trauma added to the shake, seconds of
// hit-stop, and extra sparks where it lands.
//   small: a footstep, a giant's stride far off, a skill's blow on one of many, an arrow
//   medium: a sword blow, the player hurt, a landing
//   large: a critical blow, a blow on a great creature, a sword art's cut, a great creature slain
export const TIERS = {
  small: { trauma: 0.15, stop: 0, sparks: 0 },
  medium: { trauma: 0.4, stop: 0.05, sparks: 4 },
  large: { trauma: 0.8, stop: 0.12, sparks: 24 },
};
export const TRAUMA_DECAY = 1.2; // trauma lost per real second: a full shake is gone in 0.83 s
export const STOP_SCALE = 0.05; // how fast the world runs during a hit-stop
export const STOP_MOST = 0.15; // the longest one freeze lasts, however many blows land inside it
// How far the view turns at full trauma and full strength, in radians. Only turned, never moved, so the
// close camera can never be pushed into a wall by a shake.
export const SHAKE_TURN = { yaw: 0.05, pitch: 0.04, roll: 0.035 };
export const POP_TIME = 0.18; // seconds a struck model takes to spring back
export const POP_SQUASH = 0.3; // how flat it is squashed at the blow (and as much wider)
export const DEFAULT_SHAKE = 0.7; // the screen-shake setting a new player starts with

const C1 = 1.70158, C3 = C1 + 1;
/** 0 to 1, out past 1 and back: an overshoot, for things that spring back into place. */
export const easeOutBack = (k) => {
  if (k <= 0) return 0;
  if (k >= 1) return 1;
  const m = k - 1;
  return 1 + C3 * m * m * m + C1 * m * m;
};
/** 0 to 1, fast then settling: for things that come to rest. */
export const easeOutCubic = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 - (1 - k) ** 3);

/**
 * The [across, up] scale of a model `age` seconds after a blow: squashed flat and wide, then springing
 * back past round and settling at exactly [1, 1] once `time` is up.
 *
 * @param {number} age - Seconds since the blow (Infinity or more than `time`: at rest).
 * @param {number} [time=POP_TIME] - How long the pop lasts.
 * @param {number} [squash=POP_SQUASH] - How far it is squashed at the blow.
 * @returns {[number, number]} Scale across (x and z) and up (y).
 */
export function popScale(age, time = POP_TIME, squash = POP_SQUASH) {
  if (!(age < time)) return [1, 1];
  const e = easeOutBack(Math.max(0, age) / time);
  return [1 + squash * (1 - e), 1 - squash * (1 - e)];
}

/**
 * The game's hit-stop and screen shake.
 *
 * How: `feedback(tier)` adds the tier's trauma and hit-stop. Trauma asked for within one frame is
 * pooled and only the largest is added (`update`), so a cut that strikes eight creatures shakes like
 * one blow; tremors hold trauma up to their level instead (`raiseTrauma`). Trauma decays by
 * `TRAUMA_DECAY` per real second, and the view turns by trauma² × strength through summed sines at
 * unrelated rates. A hit-stop is a deadline: `until = max(until, now + seconds)`, never more than
 * `STOP_MOST` after the freeze began, so overlapping stops cannot chain into a stall and the newest
 * never ends early.
 * Why: Hits read as weight (the freeze) and force (the shake), in proportion to what landed.
 *
 * @param {{ now?: () => number, settings?: { shake?: number, reduceMotion?: boolean } }} [opts] - now: the
 *   clock in milliseconds (performance.now in the game; a fake one in tests); settings: the player's.
 */
export class Feel {
  constructor({ now = () => performance.now(), settings = {} } = {}) {
    this.now = now;
    this.settings = settings;
    this.trauma = 0;
    this.pending = 0; // the largest trauma asked for since the last update
    this.floor = 0; // the level a tremor holds trauma up to, since the last update
    this.stopUntil = -Infinity; // ms: the world runs slow until then
    this.stopFrom = -Infinity; // ms: when the freeze under way began
    this.t = 0; // real seconds the shake has been running, for its sines
    this.turn = { yaw: 0, pitch: 0, roll: 0 };
    this.saved = null; // the camera's own turn, while a shaken frame is drawn
  }

  /** How strongly the view may shake, 0 to 1: the player's setting, nothing under reduce motion. */
  get strength() {
    if (this.settings.reduceMotion) return 0;
    const s = this.settings.shake;
    return Number.isFinite(s) ? Math.max(0, Math.min(1, s)) : DEFAULT_SHAKE;
  }

  /** Freeze the world for `seconds` (real time). */
  hitStop(seconds) {
    if (!(seconds > 0)) return;
    const now = this.now();
    if (now >= this.stopUntil) this.stopFrom = now;
    this.stopUntil = Math.min(Math.max(this.stopUntil, now + seconds * 1000), this.stopFrom + STOP_MOST * 1000);
  }

  /** The share of real time the world is stepped with right now: 1, or STOP_SCALE during a hit-stop. */
  timeScale(now = this.now()) {
    return now < this.stopUntil ? STOP_SCALE : 1;
  }

  /** Shake added by a blow (pooled with the others of this frame: the largest counts). */
  addTrauma(amount) {
    if (amount > 0) this.pending = Math.max(this.pending, Math.min(1, amount));
  }

  /** Shake held up to `level` by a tremor or a rumble, without stacking on what is already there. */
  raiseTrauma(level) {
    if (level > 0) this.floor = Math.max(this.floor, Math.min(1, level));
  }

  /**
   * Fire a tier's bundle: its trauma and its hit-stop.
   *
   * @param {'small'|'medium'|'large'} tier - See TIERS.
   * @param {{ stop?: boolean }} [opts] - stop: false to shake without freezing.
   * @returns {{ trauma: number, stop: number, sparks: number } | null} The tier, for the caller's sparks.
   */
  feedback(tier, { stop = true } = {}) {
    const t = TIERS[tier];
    if (!t) return null;
    this.addTrauma(t.trauma);
    if (stop && t.stop) this.hitStop(t.stop);
    return t;
  }

  /**
   * One frame, in real seconds (it keeps decaying through a hit-stop, so the view never freezes off
   * centre): adds this frame's trauma, decays it and works out the turn of the view.
   */
  update(realDt) {
    this.trauma = Math.min(1, Math.max(this.trauma + this.pending, this.floor));
    this.pending = this.floor = 0;
    this.trauma = Math.max(0, this.trauma - TRAUMA_DECAY * Math.max(0, realDt));
    const s = this.trauma * this.trauma * this.strength;
    if (s <= 0) {
      this.t = 0;
      this.turn.yaw = this.turn.pitch = this.turn.roll = 0;
      return;
    }
    const t = (this.t += realDt);
    // about 4 to 8 swings a second: heavy enough to read as a blow, never a buzz
    this.turn.yaw = SHAKE_TURN.yaw * s * (0.6 * Math.sin(t * 31) + 0.4 * Math.sin(t * 47 + 1.3));
    this.turn.pitch = SHAKE_TURN.pitch * s * (0.6 * Math.sin(t * 37 + 0.7) + 0.4 * Math.sin(t * 53 + 2.1));
    this.turn.roll = SHAKE_TURN.roll * s * (0.6 * Math.sin(t * 23 + 2.9) + 0.4 * Math.sin(t * 41 + 0.4));
  }

  /**
   * Turn the camera by the shake for the frame about to be drawn. Call `unshake` after drawing.
   *
   * @param {import('three').Camera} camera - Already aimed (after lookAt).
   * @returns {boolean} True when it was turned.
   */
  shake(camera) {
    const { yaw, pitch, roll } = this.turn;
    if (!yaw && !pitch && !roll) return false;
    if (this.saved) this.saved.copy(camera.quaternion);
    else this.saved = camera.quaternion.clone();
    camera.rotateY(yaw);
    camera.rotateX(pitch);
    camera.rotateZ(roll);
    camera.updateMatrixWorld();
    return true;
  }

  /** Put the camera back where it was aimed, after a shaken frame is drawn. */
  unshake(camera) {
    if (!this.saved) return;
    camera.quaternion.copy(this.saved);
    camera.updateMatrixWorld();
  }
}
