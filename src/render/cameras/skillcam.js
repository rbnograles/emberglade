// Camera moves for the big skills, as Hero Descent has its own view: a short move of the follow camera,
// eased in and out, laid over where the player keeps it, so it always comes back to their own view.
// main.js applies it in third person only, and not at all with reduce motion or during a Hero Descent.
//
// A move is a list of beats, [time, pose], from where the camera is when it starts; between beats the
// pose eases (smoothstep), and the last beat of a move that does not hold is the camera back at rest.
// A pose: dist, a share of the camera's distance; pitch and yaw, radians added (pitch up is higher);
// fov, degrees added; focus, how far the view moves toward the skill's point (0 the hero, 1 the point);
// front, how far the camera turns round to the hero's front (1 looking them in the face); lift, metres the
// point looked at rises (to the face); look, radians the gaze tips up from where the camera stands (to the sky);
// track, how far the gaze is pulled onto a falling meteor (skillFx.meteorHead), so it is followed all the way down.

export const REST = Object.freeze({ dist: 1, pitch: 0, yaw: 0, fov: 0, focus: 0, front: 0, lift: 0, look: 0, track: 0 });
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
  // The meteor cast (Meteor, Meteor Fall), timed for a 2 s channel and a 1.3 s fall (play scales them):
  // in close on the hero as the circle grows, round to their face as the channel ends, held on the hand
  // cast down; then low and tipped up at the meteor coming out of the sky, and wide on where it lands.
  meteorChannel: { hold: true, beats: [[0.5, pose({ dist: 0.62, pitch: -0.04, yaw: 0.45, fov: -5 })], [1.35, pose({ dist: 0.5, pitch: -0.08, yaw: 0.7, fov: -9 })], [1.9, pose({ dist: 0.55, pitch: -0.3, front: 1, lift: 0.35, fov: -10 })]] },
  meteorRelease: { hold: true, beats: [[0.12, pose({ dist: 0.62, pitch: -0.2, front: 1, lift: 0.2, fov: -4 })]] },
  // the fall (timed for 2.4 s): low behind the hero, the gaze locked on the meteor from where it comes out of
  // the sky down to the ground, then wide on where it lands
  meteorSky: { beats: [[0.5, pose({ dist: 1.1, pitch: -0.22, yaw: 0.3, fov: 8, track: 1 })], [2.4, pose({ dist: 1.25, pitch: -0.05, yaw: 0.25, focus: 0.3, fov: 6, track: 1 })], [2.9, pose({ dist: 1.6, pitch: 0.22, yaw: 0.18, focus: 0.55, fov: 6 })], [3.9, pose({ dist: 1.6, pitch: 0.22, yaw: 0.18, focus: 0.55, fov: 6 })], [4.7, REST]] },
  // Starfall: low and looking up as the hero rises into the sky (timed for a 1.6 s rise), then back and
  // wide, turned toward the shower so the hero hangs at one side of it and the stars fall at the other
  starRise: { hold: true, beats: [[0.5, pose({ dist: 1.2, pitch: -0.2, yaw: 0.4, fov: 6 })], [1.6, pose({ dist: 1.45, pitch: -0.28, yaw: 0.55, fov: 10 })]] },
  starShower: { hold: true, beats: [[0.7, pose({ dist: 1.9, pitch: -0.12, yaw: 0.45, focus: 0.3, fov: 14 })]] },
  starLand: { beats: [[0.9, REST]] },
  // Decree of ending: round to the hero's face, close, as they rise in the circle (held while they rise),
  // then up and back as the decree strikes, so the chained lightning shows over the whole of its reach
  decreeFace: { hold: true, beats: [[0.55, pose({ dist: 0.55, pitch: -0.1, front: 1, lift: 0.45, fov: -12 })], [1.5, pose({ dist: 0.5, pitch: -0.16, front: 1, lift: 0.6, fov: -14 })]] },
  decreeRelease: { beats: [[0.3, pose({ dist: 2, pitch: 0.42 })], [1.1, pose({ dist: 2, pitch: 0.42 })], [1.9, REST]] },
  // Heaven cleave: low at the sword side while the sword is held out; pulled back and tipped up as it rises
  // and grows, so the blade of light shows to its tip; in on the blow, then high and wide down the gorge
  // Celestial judgment: low and looking up at the heavens opening over the point, held while they open;
  // then the gaze follows the sword down, and pulls back high to see it stand in the ground.
  judgmentOpen: { hold: true, beats: [[0.6, pose({ dist: 1.3, pitch: -0.3, yaw: 0.3, focus: 0.35, look: 0.5, fov: 10 })]] },
  judgmentFall: { beats: [[0.4, pose({ dist: 1.4, pitch: -0.1, yaw: 0.3, focus: 0.45, look: 0.05, fov: 6 })], [1.2, pose({ dist: 1.7, pitch: 0.24, yaw: 0.2, focus: 0.45, fov: 8 })], [2.6, pose({ dist: 1.7, pitch: 0.24, yaw: 0.2, focus: 0.45, fov: 8 })], [3.4, REST]] },
  // Ground slam: drawn back and low, looking up after the hero as they spring three trees high; then,
  // as they come down, wide and high over the cross the blow breaks in the ground
  slamLeap: { hold: true, beats: [[0.5, pose({ dist: 1.6, pitch: -0.32, yaw: 0.35, look: 0.6, fov: 10 })]] },
  slamImpact: { beats: [[0.1, pose({ dist: 1.2, pitch: 0.1, yaw: 0.3, fov: -4 })], [0.6, pose({ dist: 1.9, pitch: 0.42, yaw: 0.4, fov: 8 })], [1.6, pose({ dist: 1.9, pitch: 0.42, yaw: 0.4, fov: 8 })], [2.4, REST]] },
  // Cosmic rift (timed for a 2 s channel; play scales it): in close on the hero as the circle grows, round to
  // their face as it ends and held there on the hand cast down, then turned to the crack opening in space
  riftChannel: { hold: true, beats: [[0.6, pose({ dist: 0.6, pitch: -0.04, yaw: 0.45, fov: -6 })], [1.4, pose({ dist: 0.5, pitch: -0.08, yaw: 0.7, fov: -9 })], [2, pose({ dist: 0.5, pitch: -0.2, front: 1, lift: 0.45, fov: -12 })]] },
  riftCast: { hold: true, beats: [[0.2, pose({ dist: 0.55, pitch: -0.24, front: 1, lift: 0.3, fov: -8 })]] },
  riftOpen: { beats: [[0.7, pose({ dist: 1.5, pitch: 0.12, yaw: 0.3, focus: 0.7, lift: 1.5, fov: 8 })], [2.6, pose({ dist: 1.5, pitch: 0.12, yaw: 0.3, focus: 0.7, lift: 1.5, fov: 8 })], [3.4, REST]] },
  cleavePoise: { hold: true, beats: [[0.4, pose({ dist: 0.85, pitch: -0.12, yaw: 0.8 })]] },
  cleaveRaise: { hold: true, beats: [[1, pose({ dist: 1.4, pitch: -0.24, yaw: 0.6, fov: 8, lift: 1 })]] },
  cleaveStrike: { beats: [[0.12, pose({ dist: 0.9, yaw: 0.35, fov: -4 })], [0.7, pose({ dist: 1.8, pitch: 0.38, yaw: 0.5, focus: 0.2, fov: 10 })], [2, pose({ dist: 1.8, pitch: 0.38, yaw: 0.5, focus: 0.2, fov: 10 })], [2.8, REST]] },
  // Cataclysmic nova: a little back and to one side over the casting circle, then high and wide as the
  // ground erupts out to the edge
  novaCircle: { hold: true, beats: [[0.6, pose({ dist: 1.1, pitch: 0.1, yaw: 0.35 })]] },
  eruption: { beats: [[0.5, pose({ dist: 2, pitch: 0.42 })], [2, pose({ dist: 2, pitch: 0.42 })], [2.9, REST]] },
  // Back to rest from wherever a held move left it
  release: { beats: [[0.6, REST]] },
});

// Which skills move the camera on their cast, and how. The sword arts move it by phase (see event).
export const SKILL_MOVES = Object.freeze({
  quest_astral_nova: 'wide', ex_stillworld: 'wide', conquerors_haki: 'wide',
  meteor_call: 'sky',
  black_hole: 'well', gravity_crush: 'well',
  ex_form: 'orbit', avatar: 'orbit',
  titan_breaker: 'punch', flash_step: 'punch',
});
const BLADE_MOVES = Object.freeze({ pose: 'bladePose', charge: 'bladeCharge', dash: 'bladeDash', cut: 'bladeCut' });
const METEOR_MOVES = Object.freeze({ channel: ['meteorChannel', 'time', 2], release: ['meteorRelease'], fall: ['meteorSky', 'fall', 2.4] });
// The rites (the Decree, Heaven cleave, Cataclysmic nova, Celestial judgment) move it by beat.
const RITE_MOVES = Object.freeze({
  decree: { rise: 'decreeFace', release: 'decreeRelease' },
  cleave: { poise: 'cleavePoise', raise: 'cleaveRaise', strike: 'cleaveStrike' },
  nova: { circle: 'novaCircle', erupt: 'eruption' },
  judgment: { open: 'judgmentOpen', fall: 'judgmentFall' },
  slam: { leap: 'slamLeap', impact: 'slamImpact' },
  rift: { channel: ['riftChannel', 'time', 2], cast: 'riftCast', open: 'riftOpen' },
});
const STAR_MOVES = Object.freeze({ channel: ['starRise', 'time', 1.6], shower: ['starShower'], descend: ['starLand'] });

const smooth = (k) => k * k * (3 - 2 * k);
const atRest = (o) => Object.keys(REST).every((k) => o[k] === REST[k]);

export class SkillCam {
  constructor(game) {
    this.game = game;
    this.move = null; // the move playing, or null at rest
    this.name = null;
    this.t = 0;
    this.scale = 1; // beat times are stretched by this (a shorter channel plays its move faster)
    this.from = { ...REST }; // the pose the move started from
    this.now = { ...REST }; // the pose this frame
    this.at = null; // the skill's point { x, y, z }, for focus
    game.on((type, d) => this.event(type, d));
  }

  get active() { return !!this.move || !atRest(this.now); }

  play(name, at = null, scale = 1) {
    const move = MOVES[name];
    if (!move) return;
    this.from = { ...this.now };
    this.move = move;
    this.name = name;
    this.t = 0;
    this.scale = scale > 0 ? scale : 1;
    if (at) this.at = { x: at.x, y: Number.isFinite(at.y) ? at.y : this.game.topAt?.(at.x, at.z) ?? 0, z: at.z };
    else if (name !== 'release') this.at = null;
  }

  event(type, d) {
    if (type === 'skill' && SKILL_MOVES[d.id]) this.play(SKILL_MOVES[d.id], Number.isFinite(d.tx) ? { x: d.tx, z: d.tz } : null);
    else if (type === 'bladeart' && BLADE_MOVES[d.phase]) this.play(BLADE_MOVES[d.phase], Number.isFinite(d.tx) ? { x: d.tx, y: d.ty, z: d.tz } : null);
    else if (type === 'rite' && RITE_MOVES[d.kind]?.[d.phase]) {
      // a move named with its timing ([name, key, span]) is stretched to the rite's own (a channel shortened by rank)
      const [name, key, span] = [].concat(RITE_MOVES[d.kind][d.phase]);
      this.play(name, Number.isFinite(d.tx) ? { x: d.tx, y: d.ty, z: d.tz } : null, key && d[key] ? d[key] / span : 1);
    }
    else if (type === 'meteorcast' && (d.star ? STAR_MOVES : METEOR_MOVES)[d.phase]) {
      const [name, key, span] = (d.star ? STAR_MOVES : METEOR_MOVES)[d.phase];
      this.play(name, { x: d.tx, y: d.ty, z: d.tz }, key && d[key] ? d[key] / span : 1);
    }
  }

  // Moves the camera's pose on by dt and returns it (REST when nothing plays).
  update(dt) {
    const move = this.move;
    if (!move) return this.now;
    // a held move stays on its last pose until the next phase, or until the sword art is over
    if (move.hold && !this.game.actives?.blade && !this.game.actives?.meteor && !this.game.actives?.rite) {
      this.play('release');
      return this.update(dt);
    }
    this.t += dt;
    const beats = move.beats, sc = this.scale, end = beats[beats.length - 1][0] * sc;
    let i = 0;
    while (i < beats.length - 1 && this.t >= beats[i][0] * sc) i++;
    const t0 = i ? beats[i - 1][0] * sc : 0, a = i ? beats[i - 1][1] : this.from, t1 = beats[i][0] * sc, b = beats[i][1];
    const k = smooth(Math.min(1, Math.max(0, (this.t - t0) / Math.max(1e-6, t1 - t0))));
    for (const key of Object.keys(REST)) this.now[key] = a[key] + (b[key] - a[key]) * k;
    if (this.t >= end && !move.hold) {
      Object.assign(this.now, beats[beats.length - 1][1]);
      if (move.wrap) this.now.yaw %= TURN; // once round is no turn at all
      if (atRest(this.now)) this.at = null;
      this.move = null;
      this.name = null;
    }
    return this.now;
  }
}
