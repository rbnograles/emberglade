// Lay, sprint and slash for the jointed regional rigs (see regional/divine-rigs.js). A rig opts in
// with `motion`. Enemies.update (render/characters) does not call applyExtendedMotion() yet: until it
// does, these rigs only walk, strike and fly, and only paceFor() is in use.
//
// motion: {
//   stance  'quad' | 'biped' | 'bird' | 'drift' | 'serpent'
//   lead    the part kind that slashes: 'leg', 'arm', 'wing' or 'head'
//   drop    belly clearance in voxels: how far the root sinks when it lies down
//   bounce  vertical bounce of a sprint, in voxels
//   cadence sprint beat, radians per second
//   pace    walk beat, radians per second, from the creature's speed and stride length
//   lean, restPitch, tailLevel, tipLevel, sprintHead, restHead, restTail   optional angles, radians
// }
const mix = (a, b, k) => a + (b - a) * k;
const BREATH = Math.PI * 2 * 0.8; // 0.8 Hz

/** The radians-per-second walk beat that keeps the feet from sliding at `speed` tiles a second. */
export const paceFor = (speed, legLength, swing = 0.65) => Math.min(9, Math.max(2.4, (Math.PI * speed) / (2 * legLength * Math.sin(swing))));

/**
 * How: Overrides one part's rotation for the lay, sprint and slash states of a rig with `motion`.
 * Why: The standard pose only walks, strikes and flies.
 * Benefits: One table of angles serves every stance, and a rig without `motion` is not touched.
 * @param {{kind: string, phase: number, mesh: {position: {x: number, z: number}}}} p Posed part.
 * @param {{x: number, y: number, z: number}} r The part's rotation, already holding its standard pose.
 * @param {object} s State: motion, rest (0..1), sprint, slashing, slash, wind, cleave, recover, strike, gallop, t, folded.
 * @returns {void}
 */
export function applyExtendedMotion(p, r, s) {
  const m = s.motion, { rest, sprint, slashing, slash, gallop } = s;
  const side = Math.sign(p.mesh.position.z), front = p.mesh.position.x > 0, lead = side > 0;
  const upright = m.stance === 'biped' || m.stance === 'bird';
  const breath = Math.sin(s.t * BREATH) * 0.03;
  if (p.kind === 'leg') {
    if (sprint) r.z = upright ? gallop * p.phase * 0.8 : gallop * (front ? 0.9 : -1);
    if (slashing) r.z = m.lead === 'leg' && front && lead ? slash * 1.35 : upright ? p.phase * slash * 0.16 : -s.strike * 0.2;
    r.x = slashing && m.lead === 'leg' && front && lead ? -slash * 0.3 : 0;
    // folded forward, flat on the ground, the feet splayed out
    r.z = mix(r.z, upright ? 1.5 : front ? 1.4 : 1.25, rest);
    r.y = mix(0, -side * (front || upright ? 0.2 : 0.3), rest);
  } else if (p.kind === 'arm') {
    // raised over the shoulder, cleft down in front, then lowered
    const arc = (s.wind * 2.7 - s.cleave * 2.2) * s.recover;
    if (sprint) r.z = m.stance === 'drift' ? -0.9 + gallop * 0.08 : gallop * p.phase * 0.7;
    if (slashing) r.z = m.lead === 'arm' && lead ? arc : -slash * 0.5;
    r.z = mix(r.z, m.stance === 'drift' ? 0.55 : 0.35, rest);
    r.x = mix(0, side * 0.15, rest);
  } else if (p.kind === 'head') {
    if (sprint) r.z = (m.sprintHead ?? -0.22) + gallop * 0.05;
    if (slashing) r.z += slash * (m.lead === 'head' ? 0.55 : 0.25);
    r.z = mix(r.z, (m.restHead ?? -0.25) + breath, rest);
  } else if (p.kind === 'jaw') {
    if (sprint) r.z = -0.18;
    if (slashing) r.z = -mix(0.14, 0.6, s.wind * (1 - s.cleave)); // open on the wind-up, shut on the cleave
    r.z = mix(r.z, 0, rest);
  } else if (p.kind === 'wing' || p.kind === 'wingtip') {
    const arm = p.kind === 'wing', f = s.folded;
    if (sprint) r.x += p.phase * gallop * (arm ? 0.25 : 0.15);
    if (slashing && m.lead === 'wing' && p.phase > 0) r.y -= slash * 0.48;
    r.x = mix(r.x, -p.phase * (arm ? f.up : f.tip), rest);
    r.y = mix(r.y, -p.phase * (arm ? f.sweep : f.tipSweep), rest);
  } else if (p.kind === 'tail') {
    if (sprint) {
      r.y = gallop * (m.stance === 'serpent' ? 0.3 : 0.12);
      r.z = m.tailLevel ?? 0.3;
    }
    if (slashing) r.z -= slash * 0.3;
    r.y = mix(r.y, m.restTail ?? 0.45, rest);
    r.z = mix(r.z, m.restTailDip ?? -0.1, rest);
  } else if (p.kind === 'tailtip') {
    if (sprint) {
      r.y = m.stance === 'serpent' ? -gallop * 0.4 : r.y;
      r.z = m.tipLevel ?? 0;
    }
    r.y = mix(r.y, (m.restTail ?? 0.45) * 0.8, rest);
    r.z = mix(r.z, 0, rest);
  }
}
