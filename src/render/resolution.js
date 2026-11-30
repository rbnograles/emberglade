// Keeps the frame rate up on whatever the game happens to run on. When frames come slowly for a
// couple of seconds (a phone, a weak laptop, a crowded scene) the world is drawn at a lower
// resolution, a step at a time, and sharpened again once frames come quickly for a while. A device
// that holds its frame rate is never touched, and one whose browser caps it at 30 a second to save
// power sits between the two marks, so it neither loses sharpness nor hunts for it.
export const SLOW_MS = 40; // frames further apart than this on average (under 25 a second): too slow
export const FAST_MS = 20; // closer together than this (over 50 a second): room to spare
export const FLOOR = 0.5; // never below half the chosen resolution
const STEP = 0.15;
const WINDOW_MS = 2000; // frames are judged two seconds at a time
const SHARPEN_AFTER = 2; // judgements in a row with room to spare before sharpening again

export class Resolution {
  constructor() {
    this.restart();
  }

  // back to the full resolution of the chosen quality, judged afresh
  restart() {
    this.scale = 1;
    this.time = 0;
    this.frames = 0;
    this.quick = 0;
  }

  // ms: the time since the last frame. Returns true when the scale has changed.
  frame(ms) {
    // a hidden tab, or a stall while something loads, says nothing about how the game runs
    if (!(ms > 0) || ms > 250) return false;
    this.time += ms;
    this.frames++;
    if (this.time < WINDOW_MS) return false;
    const average = this.time / this.frames;
    this.time = this.frames = 0;
    if (average > SLOW_MS && this.scale > FLOOR) {
      this.scale = Math.max(FLOOR, Math.round((this.scale - STEP) * 100) / 100);
      this.quick = 0;
      return true;
    }
    if (average < FAST_MS && this.scale < 1) {
      if (++this.quick < SHARPEN_AFTER) return false;
      this.scale = Math.min(1, Math.round((this.scale + STEP) * 100) / 100);
      this.quick = 0;
      return true;
    }
    this.quick = 0;
    return false;
  }
}
