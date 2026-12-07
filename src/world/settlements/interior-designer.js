// Furnishes usable floor space while leaving the doorway and stairs clear.
const LIGHTS = new Set(['lamp', 'lantern', 'campfire']);

export class InteriorDesigner {
  static hall(plan, { x0, x1, z0, z1, front, fixed = false }, style = 'hall') {
    const across = front === 'n' || front === 's';
    const w = 1 + (across ? x1 - x0 : z1 - z0), d = 1 + (across ? z1 - z0 : x1 - x0);
    const at = {
      s: (u, v) => [x0 + u, z0 + v], n: (u, v) => [x1 - u, z1 - v],
      e: (u, v) => [x0 + v, z1 - u], w: (u, v) => [x1 - v, z0 + u],
    }[front];
    const mid = Math.ceil((w - 1) / 2);
    this.furnish({
      cell: (u, v, l) => plan.level(...at(u, v), l),
      w, d, mid, storeys: 1, reserved: new Set(), fixed, entryHalfWidth: 1,
    }, style);
  }

  static furnish({ cell, w, d, mid, storeys, reserved, rotation = 0, fixed = false, entryHalfWidth = 0 }, style = 'home') {
    const place = (u, v, l, t) => {
      if (u <= 0 || u >= w - 1 || v <= 0 || v >= d - 1
        || (l === 0 && Math.abs(u - mid) <= entryHalfWidth && v >= d - 3)) return false;
      const tile = cell(u, v, l);
      if (!tile.floor || tile.obj || reserved.has(tile)) return false;
      tile.obj = { t, placed: true, rotation, ...(fixed ? { fixed: true } : {}) };
      return true;
    };
    for (let l = 0; l < storeys; l++) {
      const guests = l === 0 && style !== 'home';
      const furniture = style === 'storage'
        ? [[w - 2, 1, 'chest'], [w - 2, 2, 'cabinet'], [1, d - 2, 'chest'], [2, d - 2, 'shelf']]
        : guests
        ? [[w - 2, 1, style === 'workshop' ? 'workbench' : 'table'], [w - 2, 2, 'chair'],
          [1, d - 3, 'cabinet'], [w - 3, d - 3, 'table']]
        : [[w - 2, 1, 'bed'], [w - 2, 2, l === 0 ? 'cabinet' : 'chest'],
          [1, d - 3, 'shelf'], [w - 3, d - 4, 'table'], [w - 2, d - 4, 'chair']];
      for (const [u, v, t] of furniture) place(u, v, l, t);
      if (place(1, d - 2, l, 'lamp') || place(w - 2, d - 2, l, 'lamp')) continue;
      // Narrow rooms can use a free corner farther from the stairwell.
      let lit = false;
      for (let v = 1; v < d - 1 && !lit; v++) for (let u = 1; u < w - 1 && !lit; u++) {
        lit = LIGHTS.has(cell(u, v, l).obj?.t) || place(u, v, l, 'lamp');
      }
    }
  }
}
