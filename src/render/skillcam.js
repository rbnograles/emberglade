// Camera moves for the big skills, as Hero Descent has its own view: a short move of the follow camera,
// eased in and out, laid over where the player keeps it, so it always comes back to their own view.
// main.js applies it in third person only, and not at all with reduce motion or during a Hero Descent.
//
// A move is a list of beats, [time, pose], from where the camera is when it starts; between beats the
// pose eases (smoothstep), and the last beat of a move that does not hold is the camera back at rest.
// A pose: dist, a share of the camera's distance; pitch and yaw, radians added (pitch up is higher);
// fov, degrees added; focus, how far the view moves toward the skill's point (0 the hero, 1 the point).

export const REST = Object.freeze({ dist: 1, pitch: 0, yaw: 0, fov: 0, focus: 0 });
const pose = (o) => Object.freeze({ ...REST, ...o });
const TURN = Math.PI * 2;

export const MOVES = Object.freeze({
  // A sword art: low and to the side in the stance, in close on the dash, then wide as the cut lands and
  // turned a little toward it. In the air the charge pulls back and up, so the aim stays easy to read.
  bladePose: { hold: true, beats: [[0.35, pose({ dist: 0.8, pitch: -0.16, yaw: 0.5 })]] },
  bladeCharge: { hold: true, beats: [[0.5, pose({ dist: 1.3, pitch: 0.12 })]] },
  bladeDash: { hold: true, beats: [[0.15, pose({ dist: 0.68, pitch: -0.1, yaw: 0.3, fov: -6 })]] },
  bladeCut: { beats: [[0.12, pose({ dist: 0.75, yaw: 0.25, fov: -8 })], [0.5, pose({ dist: 1.6, pitch: 0.22, yaw: 0.15, fov: 8, focus: 0.45 })], [1.5, pose({ dist: 1.6, pitch: 0.22, yaw: 0.15, fov: 8, focus: 0.45 })], [2.3, REST]] },
  // A blast round the caster (Cataclysm, Astral Nova, the EX arts): up and back so the whole of it shows
  wide: { beats: [[0.35, pose({ dist: 1.9, pitch: 0.38 })], [1.2, pose({ dist: 1.9, pitch: 0.38 })], [2.1, REST]] },
  // A strike from the sky (Star Judgment, Meteor Call): the view drops low and tips up toward the sky
  // over the aim, then rises to watch it land; turned a little, over the shoulder, so the hero stands to
  // one side and not in front of the strike
  sky: { beats: [[0.4, pose({ dist: 1.3, pitch: -0.3, yaw: 0.32, focus: 0.35 })], [1.1, pose({ dist: 1.4, pitch: -0.22, yaw: 0.32, focus: 0.4 })], [1.6, pose({ dist: 1.5, pitch: 0.2, yaw: 0.2, focus: 0.4 })], [2.6, REST]] },
  // A well (Black Hole, Gravity Crush): a slow push toward it, narrowing, and a little higher so the view
  // looks over the hero's head into it
  well: { beats: [[1.2, pose({ dist: 0.95, pitch: 0.2, fov: -8, focus: 0.3 })], [1.8, pose({ dist: 0.95, pitch: 0.2, fov: -8, focus: 0.3 })], [2.6, REST]] },
  // A transformation (EX Form, Avatar): once round the hero, a little wider than the follow camera so it
  // stays outside the column of light the cast raises; a full turn ends where it began
  orbit: { wrap: true, beats: [[0.3, pose({ dist: 1.15, pitch: 0.06, yaw: 0.4 })], [1.9, pose({ dist: 1.2, pitch: 0.08, yaw: TURN - 0.3 })], [2.4, pose({ yaw: TURN })]] },
  // A heavy blow: a punch in and straight back
  punch: { beats: [[0.08, pose({ dist: 0.88, fov: -5 })], [0.45, REST]] },
  // Back to rest from wherever a held move left it
  release: { beats: [[0.6, REST]] },
});

// Which skills move the camera on their cast, and how. The sword arts move it by phase (see event).
export const SKILL_MOVES = Object.freeze({
  ss_cataclysm: 'wide', quest_astral_nova: 'wide', ex_decree: 'wide', ex_stillworld: 'wide', conquerors_haki: 'wide',
  sss_star_judgment: 'sky', meteor_call: 'sky', meteor_fall: 'sky', starfall: 'sky',
  black_hole: 'well', gravity_crush: 'well',
  ex_form: 'orbit', avatar: 'orbit',
  s_heaven_slash: 'punch', titan_breaker: 'punch', flash_step: 'punch', ground_slam: 'punch',
});
const BLADE_MOVES = Object.freeze({ pose: 'bladePose', charge: 'bladeCharge', dash: 'bladeDash', cut: 'bladeCut' });

const smooth = (k) => k * k * (3 - 2 * k);

export class SkillCam {
  constructor(game) {
    this.game = game;
    this.move = null; // the move playing, or null at rest
    this.name = null;
    this.t = 0;
    this.from = { ...REST }; // the pose the move started from
    this.now = { ...REST }; // the pose this frame
    this.at = null; // the skill's point { x, y, z }, for focus
    game.on((type, d) => this.event(type, d));
  }

  get active() { return !!this.move || this.now.dist !== 1 || !!this.now.pitch || !!this.now.yaw || !!this.now.fov || !!this.now.focus; }

  play(name, at = null) {
    const move = MOVES[name];
    if (!move) return;
    this.from = { ...this.now };
    this.move = move;
    this.name = name;
    this.t = 0;
    if (at) this.at = { x: at.x, y: Number.isFinite(at.y) ? at.y : this.game.topAt?.(at.x, at.z) ?? 0, z: at.z };
    else if (name !== 'release') this.at = null;
  }

  event(type, d) {
    if (type === 'skill' && SKILL_MOVES[d.id]) this.play(SKILL_MOVES[d.id], Number.isFinite(d.tx) ? { x: d.tx, z: d.tz } : null);
    else if (type === 'bladeart' && BLADE_MOVES[d.phase]) this.play(BLADE_MOVES[d.phase], Number.isFinite(d.tx) ? { x: d.tx, y: d.ty, z: d.tz } : null);
  }

  // Moves the camera's pose on by dt and returns it (REST when nothing plays).
  update(dt) {
    const move = this.move;
    if (!move) return this.now;
    // a held move stays on its last pose until the next phase, or until the sword art is over
    if (move.hold && !this.game.actives?.blade) {
      this.play('release');
      return this.update(dt);
    }
    this.t += dt;
    const beats = move.beats, end = beats[beats.length - 1][0];
    let i = 0;
    while (i < beats.length - 1 && this.t >= beats[i][0]) i++;
    const t0 = i ? beats[i - 1][0] : 0, a = i ? beats[i - 1][1] : this.from, [t1, b] = beats[i];
    const k = smooth(Math.min(1, Math.max(0, (this.t - t0) / Math.max(1e-6, t1 - t0))));
    for (const key of Object.keys(REST)) this.now[key] = a[key] + (b[key] - a[key]) * k;
    if (this.t >= end && !move.hold) {
      Object.assign(this.now, beats[beats.length - 1][1]);
      if (move.wrap) this.now.yaw %= TURN; // once round is no turn at all
      if (this.now.dist === 1 && !this.now.pitch && !this.now.yaw && !this.now.fov && !this.now.focus) this.at = null;
      this.move = null;
      this.name = null;
    }
    return this.now;
  }
}
