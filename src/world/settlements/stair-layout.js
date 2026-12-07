// Draws stairs and reserves the space a player needs to climb them.
export const STAIR_DIRECTIONS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const direction = (dx, dz) => STAIR_DIRECTIONS.findIndex(([x, z]) => x === dx && z === dz);

export class StairLayout {
  // The two flights alternate around a 3 by 3 stairwell. Each ends at the next approach.
  static room(cell, across, front, count, width, depth, type = 'stairs') {
    const reserved = new Set();
    if (width < 5 || depth < 5) throw new Error('A multi-storey room needs a 3 by 3 stairwell.');
    for (let l = 0; l < count; l++) {
      const reverse = l % 2 === 1;
      const [u, v] = reverse ? [3, 2] : [1, 2];
      const approach = [u, reverse ? 1 : 3];
      const turn = [u, reverse ? 3 : 1];
      const second = [2, turn[1]], landing = [reverse ? 1 : 3, turn[1]];
      const sign = reverse ? -1 : 1;
      const rotation = direction(-front[0] * sign, -front[1] * sign);
      const exit = direction(across[0] * sign, across[1] * sign);
      cell(u, v, l).obj = { t: type, placed: true, rotation, flightExit: exit };
      cell(u, v, l + 1).floor = null;
      for (const [cu, cv] of [approach, [u, v], turn, second]) reserved.add(cell(cu, cv, l));
      for (const [cu, cv] of [[u, v], turn, second, landing]) reserved.add(cell(cu, cv, l + 1));
    }
    return reserved;
  }

  static outdoor(plan, { x, z, length, halfWidth, rotation, type, floor, fixed = false }) {
    const [dx, dz] = STAIR_DIRECTIONS[rotation];
    for (let step = 0; step < length; step++) for (let lane = -halfWidth; lane <= halfWidth; lane++) {
      const tx = x + dx * step - dz * lane, tz = z + dz * step + dx * lane;
      plan.obj(tx, tz, { t: type, rotation, placed: true, ...(fixed ? { fixed: true } : {}) });
      if (floor) plan.floor(tx, tz, floor);
    }
  }
}
