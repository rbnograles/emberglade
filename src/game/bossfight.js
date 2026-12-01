// The great creatures (Legendary, Mythical, Abomination and Absolute) fight as bosses. Pure rules:
// the Game asks this what a blow does to one, and keeps the slams and roars it sets going.
//
// - No blow takes more than HIT_CEILING of its health, however strong the one who strikes it: a
//   character far above it, or a skill made to break giants, still has a fight on their hands.
// - Its health has GATES. No blow carries it past the next one; reaching one, it rallies: for
//   RALLY_TIME it takes only RALLY_TAKES of every blow, it roars, and ROAR_WINDUP later a shockwave
//   goes out ROAR_REACH tiles past its body. From then on it is angrier (FURY_PACE, FURY_SPEED for
//   every gate it has passed).
// - Every SLAM_EVERY seconds or so, one on land that is after the player marks the ground and slams it
//   SLAM_WINDUP later: round itself if it fights up close, where the player stands if it spits.
// A raid's creature (a disaster) keeps the ceiling but not the gates: its fight runs over days.
import { isGreat } from './mythics.js';

export const HIT_CEILING = { legendary: 0.08, mythical: 0.05, abomination: 0.04, absolute: 0.03 };
export const GATES = [2 / 3, 1 / 3];
export const RALLY_TIME = 2.5, RALLY_TAKES = 0.2;
export const ROAR_WINDUP = 1.2, ROAR_BLOW = 2, ROAR_REACH = 7;
export const SLAM_EVERY = 7, SLAM_WINDUP = 1.1, SLAM_BLOW = 1.5, SLAM_REACH = 3;
export const FURY_PACE = 0.15, FURY_SPEED = 0.12;
// Fire and venom left by a blow burn a great creature for no more than this share of its ceiling a second.
export const BURN_CEILING = 0.25;

const tierOf = (spec) => (spec && isGreat(spec.tier) ? spec.tier : null);

// The most one blow can take from a creature of this kind, or Infinity for a lesser one.
export const ceilingOf = (spec) => (tierOf(spec) ? HIT_CEILING[spec.tier] * spec.hp : Infinity);

// How many gates a creature at this health has already passed.
export const gatesPassed = (hp, max) => GATES.filter((g) => hp <= g * max + 1e-9).length;

// What a blow of `amount` takes from great creature `e` (whose kind is `spec`), and whether it
// reached a gate and should rally. Keeps e.gate, the gates passed. A lesser creature takes all of it.
export function guardBlow(e, spec, amount) {
  if (!tierOf(spec) || !(amount > 0)) return { taken: Math.max(0, amount), guarded: false, rally: false };
  const max = spec.hp;
  let taken = amount, guarded = false;
  if (e.rally > 0) {
    taken *= RALLY_TAKES;
    guarded = true;
  }
  if (taken > HIT_CEILING[spec.tier] * max) {
    taken = HIT_CEILING[spec.tier] * max;
    guarded = true;
  }
  if (e.disaster) return { taken, guarded, rally: false };
  e.gate ??= gatesPassed(e.hp, max);
  const gate = GATES[e.gate];
  if (gate === undefined || e.hp - taken > gate * max) return { taken, guarded, rally: false };
  // it stops at the gate, and rallies
  e.gate++;
  return { taken: Math.max(0, e.hp - gate * max), guarded: true, rally: true };
}

// How much quicker and faster a creature that has passed this many gates is.
export const furyPace = (e) => 1 - FURY_PACE * (e.gate ?? 0);
export const furySpeed = (e) => 1 + FURY_SPEED * (e.gate ?? 0);
