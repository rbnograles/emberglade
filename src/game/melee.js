// Which hostile creature a melee swing would hit: the one under the cursor if it is close enough,
// else one right next to the player. These are the rules only — the game keeps the swing, the damage
// and the figures (see Game.strikeSoldier / Game.attack, and pickFoe in main.js for fish and game).
import { reachOf } from './game.js';

// The reach a swing has: a small creature must be within arm's length, a big one can be struck
// anywhere on its body from further off (reachOf). A soldier is a person, so bulk is 0.
const REACH = 2.8; // tiles: how near a creature must be to the player to be swung at
const DEPTH = 2.2; // tiles: how far above or below the player it may be
const CURSOR_REACH = 1.5; // tiles: how near the cursor must be to pick a creature out
const BODY_REACH = 1.5; // tiles: how near the player must be to hit one with no cursor on it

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
 * @returns {Object|null} The foe to strike, or `null` when nothing is in reach.
 */
export function meleeFoe(game, target, facing = null) {
  const p = game.player;
  let best = null, bestD = Infinity;
  const keeper = game.encounters.active;
  // the garrison of a castle that wants you can be fought back, like any creature
  const soldiers = game.law.wanted.size
    ? game.villagers.list.filter((v) => game.law.hostile(v)).map((v) => ({ soldier: v, x: v.x, y: v.y ?? game.ground(v.x, v.z), z: v.z }))
    : [];
  for (const e of [...(keeper ? [keeper] : []), ...game.enemies, ...soldiers]) {
    const bulk = reachOf(e.kind) - 0.95; // a big creature can be hit from further off, anywhere on its body
    const fromPlayer = Math.hypot(e.x - p.x, e.z - p.z);
    if (fromPlayer > REACH + bulk || Math.abs(e.y - p.y) > DEPTH + bulk) continue; // must be near in depth as well
    const fromCursor = target ? Math.hypot(e.x - target.px, e.z - target.pz) : Infinity;
    let d;
    if (facing !== null) {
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