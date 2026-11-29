// Story and Exploration: how a world begins, and Hesper's story. In Story the player wakes beside her
// camp; in Exploration somewhere a long walk from it, and the story starts when they find her.
export const MODES = ['story', 'exploration'];
export const MODE_NAMES = { story: 'Story', exploration: 'Exploration' };
export const MODE_TEXT = {
  story: "Wake beside Hesper's camp, with a task for your first day.",
  exploration: "Wake somewhere in the wild. Hesper's camp is out there; find it to begin the story.",
};
export const STORY_START = 10; // tiles south of the fire a Story player wakes, give or take two
export const EXPLORE_NEAR = 300; // and an Exploration player, between these two distances from it
export const EXPLORE_FAR = 700;

export class Story {
  constructor(game, mode, saved) {
    this.game = game;
    this.mode = MODES.includes(mode) ? mode : 'exploration';
    const s = saved && typeof saved === 'object' ? saved : {};
    this.met = !!s.met;
    this.day = Number.isInteger(s.day) && s.day >= 0 ? s.day : 0;
    this.step = Number.isInteger(s.step) && s.step >= 0 ? s.step : 0;
    this.progress = Object.fromEntries(Object.entries(s.progress && typeof s.progress === 'object' ? s.progress : {}).filter(([, n]) => Number.isFinite(n)));
    this.opens = Number.isFinite(s.opens) ? s.opens : null;
    this.fainted = !!s.fainted;
    const v = s.village;
    this.village = v && typeof v.key === 'string' && Number.isFinite(v.x) && Number.isFinite(v.z) ? { key: v.key, name: String(v.name ?? 'the village'), x: v.x, z: v.z } : null;
    this.rumoured = !!s.rumoured;
    this.seen = this.mode === 'story' || !!s.seen;
    this.fresh = !!s.fresh;
    this.done = !!s.done;
    this.wait = 0;
  }

  get camp() { return this.game.gen.camp; }

  toJSON() {
    const { met, day, step, progress, opens, fainted, village, rumoured, seen, fresh, done } = this;
    return { met, day, step, progress: { ...progress }, opens, fainted, village, rumoured, seen, fresh, done };
  }
}
