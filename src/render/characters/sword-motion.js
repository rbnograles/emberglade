import { SWORD_DEFAULTS, applyLabPose, releaseSwordPose, rootAt, stanceFor, strokeInfo, weaponStance } from './sword-poses.js';
import { ITEMS } from '../../game/equipment/items.js';
import { isKatana } from '../../game/equipment/katanas.js';

const BLEND_TIME = 0.08;
const COMBO_RESET = 0.6; // seconds at rest before the next swing starts the combo again
const BLOCK_LIFT = 0.55; // the guard raises the blade's tip this far (radians) above the stance's rest
const BLOCK_EASE = 14; // how fast the guard rises and falls (per second)

/** True when nothing else owns the hero's body: on foot, a sword in hand, no art, flight or meal. */
function free(model, swimming, riding) {
  const blade = model.heldStyle === 'sword' || model.heldStyle === 'greatsword';
  return blade && !!model.heldId && !swimming && !riding && !model.soaring && !model.gliding && !model.seated
    && !model.surfing && !(model.eating > 0) && !(model.draw > 0) && !model.bladeArt && !model.meteorCast
    && !model.spin && !model.rite && !model.heroDive && !model.sovereign;
}

/**
 * Layers the Motion lab's sword cuts over the hero's regular animation for the duration of a swing.
 */
export class SwordMotion {
  constructor() {
    this.stroke = 1;
    this.combo = -1;
    this.rest = COMBO_RESET;
    this.queued = false;
    this.lastSwing = 0;
    this.active = false;
    this.base = [];
    this.previous = [];
    this.chain = [];
    this.serial = -1; // the katana move last posed (game/katana-stances.js)
    this.block = 0; // the guard's rise, 0 to 1
    this.katanaBlend = BLEND_TIME; // seconds since the katana pose last changed move
  }

  /**
   * How: Releases the last frame's sword pose before the regular animator runs.
   * Why: The regular animator supplies the pose to blend against.
   * Benefits: Idle and movement resume with the normal weapon grip and body position.
   * @param {PlayerModel} model
   * @param {object} [saved] Sword motion settings.
   * @param {boolean} [swimming]
   * @param {boolean} [riding]
   * @param {object} [katana] KatanaStances.view(), when a katana is held.
   * @returns {boolean} Whether this animator owns the sword swing.
   */
  prepare(model, saved, swimming, riding, katana = null) {
    if (this.active) releaseSwordPose(model);
    if (katana && isKatana(model.heldId) && free(model, swimming, riding)) return true; // a katana always fights in its stance
    const continuing = this.active && this.weapon === model.heldId;
    return !saved?.off && free(model, swimming, riding) && (continuing || model.swing === 1);
  }

  /**
   * How: Blends the current cut into the regular pose or the preceding cut.
   * Why: The attack stance only applies from wind-up through recovery.
   * Benefits: Starting, chaining, and finishing swings avoid visible pose jumps.
   * @param {PlayerModel} model
   * @param {object} saved Sword motion settings.
   * @param {number} dt Seconds since the previous frame.
   * @param {object} [options] Movement and animation clock.
   * @returns {number} Vertical leap offset in world units.
   */
  update(model, saved, dt, { moving = false, speed = 0, clock = 0, swimming = false, riding = false, katana = null } = {}) {
    const swingStarted = model.swing > this.lastSwing + 1e-3; // the game's own swing timer jumps back to 1
    this.lastSwing = model.swing;
    // A katana always fights in its stance, even with the lab's "Use the game's swing" turned off.
    if (katana && isKatana(model.heldId) && free(model, swimming, riding)) {
      this.weapon = model.heldId;
      return this.poseKatana(model, saved?.off ? null : saved, dt, katana, clock, moving ? speed : 0);
    }
    const enabled = !saved?.off && free(model, swimming, riding);
    if (!enabled || this.weapon !== model.heldId) {
      this.active = false;
      this.stroke = 1;
      this.combo = -1;
      this.queued = false;
      this.weapon = model.heldId;
    }
    if (!enabled) return 0;
    if (this.stroke >= 1 && !swingStarted) {
      this.active = false;
      this.rest += dt;
      return 0;
    }
    const tuning = { ...SWORD_DEFAULTS, ...saved, stance: weaponStance(ITEMS[model.heldId], model.heldStyle) };
    const stance = stanceFor(model, tuning);
    if (swingStarted) {
      // A swing during the cut waits for the recovery; one in the recovery chains at once.
      if (this.stroke < strokeInfo(stance, this.combo).cancel) this.queued = this.stroke > 0.15;
      else this.start();
    }
    const info = strokeInfo(stance, this.combo);
    let duration = Math.max(0.05, tuning.attackTime * info.time);
    this.stroke = Math.min(1, this.stroke + dt / duration);
    if (this.queued && this.stroke >= info.cancel) {
      this.start();
      duration = Math.max(0.05, tuning.attackTime * strokeInfo(stance, this.combo).time);
    }
    if (this.stroke >= 1) {
      this.active = false;
      return 0;
    }
    const nodes = [model.frame, model.armL, model.armR, model.legL, model.legR, model.held, ...model.splitJoints()];
    const inTime = this.stroke * duration;
    const outTime = (1 - this.stroke) * duration;
    const blendTime = Math.min(BLEND_TIME, duration / 3);
    const toBase = outTime < blendTime || inTime < blendTime && !this.chained;
    if (toBase) this.capture(this.base, nodes);
    applyLabPose(model, this.stroke, this.combo, clock, moving ? speed : 0, tuning);
    if (toBase) this.applyBlend(nodes, this.base, Math.min(inTime, outTime) / blendTime);
    else if (inTime < blendTime) this.applyBlend(nodes, this.chain, inTime / blendTime);
    this.capture(this.previous, nodes);
    this.active = true;
    return rootAt(this.stroke, stance, this.combo).up * model.frame.scale.y;
  }

  /**
   * A katana: the stance module (game/katana-stances.js) times the move, so the pose follows its
   * clock. A new move blends from the last pose; the guard tilts the blade's tip up; the sheathed
   * charge sinks the body as it fills.
   */
  poseKatana(model, saved, dt, view, clock, speed) {
    const nodes = [model.frame, model.armL, model.armR, model.legL, model.legR, model.held, ...model.splitJoints()];
    if (!this.active) {
      this.capture(this.chain, nodes); // the regular pose this frame: blend in from it
      this.katanaBlend = 0;
    } else if (view.serial !== this.serial) {
      [this.chain, this.previous] = [this.previous, this.chain];
      this.katanaBlend = 0;
    }
    this.serial = view.serial;
    this.block += ((view.guard ? 1 : 0) - this.block) * Math.min(1, dt * BLOCK_EASE);
    const lift = Math.round(this.block * 10) / 10; // steps of a tenth keep the blade's key cache small
    const tuning = { ...SWORD_DEFAULTS, ...saved, stance: view.pose, charge: view.charge, tpPitch: (saved?.tpPitch ?? 0) - BLOCK_LIFT * lift };
    applyLabPose(model, view.progress, view.combo, clock, speed, tuning);
    if (this.katanaBlend < BLEND_TIME) {
      this.katanaBlend += dt;
      this.applyBlend(nodes, this.chain, Math.min(1, this.katanaBlend / BLEND_TIME));
    }
    this.capture(this.previous, nodes);
    this.active = true;
    this.stroke = view.progress;
    return 0;
  }

  start() {
    this.chained = this.active;
    if (this.chained) [this.chain, this.previous] = [this.previous, this.chain];
    if (this.stroke >= 1 && this.rest > COMBO_RESET) this.combo = -1;
    this.combo = (this.combo + 1) % 3;
    this.stroke = 0;
    this.rest = 0;
    this.queued = false;
  }

  capture(pose, nodes) {
    for (const [i, node] of nodes.entries()) {
      const [position, rotation, scale] = pose[i] ??= [node.position.clone(), node.quaternion.clone(), node.scale.clone()];
      position.copy(node.position);
      rotation.copy(node.quaternion);
      scale.copy(node.scale);
    }
  }

  applyBlend(nodes, pose, u) {
    const stay = 1 - u * u * (3 - 2 * u);
    for (const [i, node] of nodes.entries()) {
      const [position, rotation, scale] = pose[i];
      node.position.lerp(position, stay);
      node.quaternion.slerp(rotation, stay);
      node.scale.lerp(scale, stay);
    }
  }
}
