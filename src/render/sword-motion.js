import { SWORD_DEFAULTS, applyLabPose, releaseSwordPose, rootAt, stanceFor, strokeInfo, weaponStance } from './sword-poses.js';
import { ITEMS } from '../game/items.js';

const BLEND_TIME = 0.08; // seconds a chained cut takes to blend out of the pose it interrupted
const COMBO_RESET = 0.6; // seconds at rest before the next swing starts the combo again

/** True when nothing else owns the hero's body: on foot, a sword in hand, no art, flight or meal. */
function free(model, swimming, riding) {
  const blade = model.heldStyle === 'sword' || model.heldStyle === 'greatsword';
  return blade && !!model.heldId && !swimming && !riding && !model.soaring && !model.gliding && !model.seated
    && !model.surfing && !(model.eating > 0) && !(model.draw > 0) && !model.bladeArt && !model.meteorCast
    && !model.spin && !model.rite && !model.heroDive && !model.sovereign;
}

/**
 * Plays the Motion lab's sword stance and cuts on the game's third-person hero, once a stance has
 * been saved from the lab (settings.swordMotion). The game still decides when a swing happens and
 * what it hits; this only poses the body, the arms and the blade.
 */
export class SwordMotion {
  constructor() {
    this.stroke = 1;
    this.combo = -1;
    this.rest = COMBO_RESET;
    this.queued = false;
    this.lastSwing = 0;
    this.active = false;
    this.blend = { items: [], age: BLEND_TIME };
  }

  /** Poses `model` after its own update. Returns how far the body rises (the leap), in world units. */
  update(model, saved, dt, { moving = false, speed = 0, clock = 0, swimming = false, riding = false } = {}) {
    const swingStarted = model.swing > this.lastSwing + 1e-3; // the game's own swing timer jumps back to 1
    this.lastSwing = model.swing;
    // Every sword plays its own attack pattern, unless the lab's "Use the game's swing" turned it off.
    if (saved?.off || !free(model, swimming, riding)) {
      if (this.active) {
        releaseSwordPose(model);
        this.active = false;
        this.stroke = 1;
        this.combo = -1;
        this.queued = false;
      }
      return 0;
    }
    // A two-handed sword always takes the two-handed stance, as in the lab.
    // The weapon decides the stance; what was saved from the lab sets the timing and placement.
    const tuning = { ...SWORD_DEFAULTS, ...saved, stance: weaponStance(ITEMS[model.heldId], model.heldStyle) };
    const stance = stanceFor(model, tuning);
    if (swingStarted) {
      // A swing during the cut waits for the recovery; one in the recovery chains at once.
      if (this.stroke < strokeInfo(stance, this.combo).cancel) this.queued = this.stroke > 0.15;
      else this.start(model);
    }
    const info = strokeInfo(stance, this.combo);
    this.stroke = Math.min(1, this.stroke + dt / Math.max(0.05, tuning.attackTime * info.time));
    if (this.stroke >= 1) this.rest += dt;
    if (this.queued && this.stroke >= info.cancel) this.start(model);
    applyLabPose(model, this.stroke, this.combo, clock, moving ? speed : 0, tuning);
    this.applyBlend(dt);
    this.active = true;
    return this.stroke < 1 ? rootAt(this.stroke, stance, this.combo).up * model.frame.scale.y : 0;
  }

  start(model) {
    if (this.active) this.snapshot(model);
    if (this.stroke >= 1 && this.rest > COMBO_RESET) this.combo = -1;
    this.combo = (this.combo + 1) % 3;
    this.stroke = 0;
    this.rest = 0;
    this.queued = false;
  }

  snapshot(model) {
    this.blend.items.length = 0;
    model.frame.traverse((o) => this.blend.items.push([o, o.position.clone(), o.quaternion.clone()]));
    this.blend.age = 0;
  }

  applyBlend(dt) {
    if (this.blend.age >= BLEND_TIME) return;
    this.blend.age += dt;
    const u = Math.min(1, this.blend.age / BLEND_TIME), stay = 1 - u * u * (3 - 2 * u);
    for (const [o, p, q] of this.blend.items) {
      o.position.lerp(p, stay);
      o.quaternion.slerp(q, stay);
    }
  }
}
