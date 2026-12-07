// Which hostile creature a melee swing would hit: the one under the cursor if it is close enough,
// else one right next to the player. These are the rules only — the game keeps the swing, the damage
// and the figures (see Game.strikeSoldier / Game.attack, and pickFoe in main.js for fish and game).
import { reachOf, hitBodyOf } from '../simulation/game.js';

// The reach a swing has: a small creature must be within arm's length, a big one can be struck
// anywhere on its body from further off (reachOf). A soldier is a person, so bulk is 0.
const REACH = 2.8; // tiles: how near a creature must be to the player to be swung at
const DEPTH = 2.2; // tiles: how far above or below the player it may be
const CURSOR_REACH = 1.5; // tiles: how near the cursor must be to pick a creature out
const BODY_REACH = 1.5; // tiles: how near the player must be to hit one with no cursor on it
const PICK_PERSON = 0.7; // tiles: how near the cursor must be to a peaceful villager to strike them

/**
 * The hostile creature, keeper, or soldier a melee swing would hit, or `null`.
 *
 * A soldier is wrapped as `{ soldier }` so the caller can tell it from a creature; a creature or the
 * keeper is returned as itself. Pure query over game state, so the click-to-attack target can be
 * tested without a DOM.
 *
 * @param {Object} game - Live `Game` state (`player`, `enemies`, `encounters`, `villagers`, `law`).
 * @param {{ px: number, pz: number }|null} target - The ground point under the cursor, or `null`.
 * @param {number|null} [facing=null] - Assisted aim (touch, or a weapon in hand): the way the player
 *   faces, in radians. Any foe within reach then counts, the nearest and most nearly ahead first.
 * @param {Object|null} [aimed=null] - The villager the cursor or crosshair is on (their figure, not
 *   the ground behind them), if nothing nearer is in the way. Within reach they are the one struck,
 *   soldier, king or townsman, at peace or not.
 * @returns {Object|null} The foe to strike, or `null` when nothing is in reach.
 */
export function meleeFoe(game, target, facing = null, aimed = null) {
  const p = game.player;
  let best = null, bestD = Infinity;
  const keeper = game.encounters.active;
  // The garrison of a castle that wants you, and anyone who has turned on you, can be fought like any
  // creature. Anyone else only when picked out right under the cursor or the crosshair, and never by
  // assisted aim, so no fight starts by accident: a blow on them is a choice (they fight back:
  // Villagers.provoked).
  const people = game.villagers.list.map((v) => ({ soldier: v, calm: !game.law.hostile(v), x: v.x, y: v.y ?? game.ground(v.x, v.z), z: v.z }));
  const hunters = (game.mercenaries?.active ?? []).map((h) => ({ mercenary: h, calm: false, x: h.x, y: h.y ?? game.ground(h.x, h.z), z: h.z }));
  for (const e of [...(keeper ? [keeper] : []), ...game.enemies, ...hunters, ...people]) {
    // a big creature can be hit from further off, anywhere on its body: a great one on its legs, wings,
    // head or tail as much as its middle, and from below its belly up to its back
    const body = e.kind && !e.soldier && !e.mercenary ? hitBodyOf(e.kind) : null;
    const bulk = Math.max(reachOf(e.kind) - 0.95, body ? body.r - 1 : 0), top = body?.h ?? 0;
    const fromPlayer = Math.hypot(e.x - p.x, e.z - p.z);
    if (fromPlayer > REACH + bulk || p.y - e.y < -(DEPTH + bulk) || p.y - e.y > DEPTH + Math.max(bulk, top)) continue;
    const fromCursor = target ? Math.hypot(e.x - target.px, e.z - target.pz) : Infinity;
    let d;
    if (aimed && e.soldier === aimed) {
      d = 0; // pointed at: the ray stopped on them, so nothing stands in front
    } else if (e.calm) {
      if (fromCursor > PICK_PERSON) continue;
      d = fromCursor + 0.3; // a creature by them is struck first
    } else if (facing !== null) {
      // one off to the side or behind counts for a little further away than it is
      const ahead = fromPlayer > 0.01 ? ((e.x - p.x) * Math.sin(facing) + (e.z - p.z) * Math.cos(facing)) / fromPlayer : 1;
      d = Math.min(fromCursor, fromPlayer + (1 - ahead) * 0.9);
    } else {
      if (fromCursor > CURSOR_REACH + bulk && fromPlayer > BODY_REACH + bulk) continue;
      d = Math.min(fromCursor, fromPlayer);
    }
    if (d < bestD) {
      best = e;
      bestD = d;
    }
  }
  return best;
}