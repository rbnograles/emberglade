import { Vector3 } from 'three';

// What the katana stances look and sound like (game/katana-stances.js sends the events):
// a white flash on the hilt when the sheathed charge is full, a red vertical trail behind each
// high-stance downward cut, the cleave's shockwave ring, the dash's cut line, the snap's flashes on
// everything the dash cut, and sparks where the guard blocks or deflects.
const WHITE = 0xffffff, STEEL = 0xdfe8ff, RED = 0xff2a3a, EMBER = 0xff7a3a;
const hilt = new Vector3(), tip = new Vector3();

/**
 * One katana stance event. `kit`: { fx (SkillFx), sparks, sfx, feedback, toast, model (PlayerModel), ground }.
 */
export function katanaStanceEvent(type, d, kit) {
  const { fx, sparks, sfx, feedback, toast, model, ground } = kit;
  if (type === 'katanastance') {
    toast(`${d.name}: ${d.role.toLowerCase()}`);
    sfx('ui');
  } else if (type === 'katanacharge') {
    sfx('draw');
  } else if (type === 'katanacharged') {
    // a bright white flash on the hilt: the charge is ready
    if (model?.held) {
      model.held.getWorldPosition(hilt);
      fx.flash(hilt.x, hilt.y, hilt.z, WHITE, 1.1, 0.25);
      sparks.burst(hilt.x, hilt.y, hilt.z, WHITE, 12, 2.4);
    }
    sfx('magic');
  } else if (type === 'katanamove' && d.warn) {
    // the high stance's long pull back: a red glint on the blade warns the foe
    if (model?.held) {
      model.held.getWorldPosition(hilt);
      sparks.burst(hilt.x, hilt.y + 0.3, hilt.z, RED, 6, 1.2);
    }
  } else if (type === 'katanashock') {
    const y = ground(d.x, d.z);
    fx.shockRing(d.x, y, d.z, d.r, RED, { life: 0.45 });
    fx.cracks?.(d.x, d.z, 6, d.r * 0.8, 0x3a1010, 1.4);
    sparks.burst(d.x, y + 0.3, d.z, EMBER, 18, 3.4);
    feedback('large', { x: d.x, y: y + 0.5, z: d.z }, RED);
    sfx('boom');
  } else if (type === 'katanadash') {
    sparks.burst(d.x, d.y + 0.5, d.z, STEEL, 10, 3);
    sfx('shoot');
  } else if (type === 'katanacut') {
    // a thin white line where the blade crossed, and sparks on each body it cut
    const y = d.y + 1.0, a = new Vector3(d.from.x, y, d.from.z), b = new Vector3(d.to.x, y, d.to.z);
    fx.zap(a, b, STEEL, WHITE, { thick: 0.06, spread: 0.02, life: 0.35, segs: 2 });
    const yaw = Math.atan2(d.to.x - d.from.x, d.to.z - d.from.z);
    fx.cut((d.from.x + d.to.x) / 2, y, (d.from.z + d.to.z) / 2, { yaw: yaw + Math.PI / 2, size: 2.4, edge: STEEL, life: 0.3, sweep: 1.1 });
    if (d.n) {
      feedback('medium');
      sfx('hit');
    }
  } else if (type === 'katanasnap') {
    // the blade clicks home: every body the dash cut flashes at once
    for (const q of d.at) {
      const y = (Number.isFinite(q.y) ? q.y : ground(q.x, q.z)) + 1;
      fx.flash(q.x, y, q.z, WHITE, 1.4, 0.3);
      sparks.burst(q.x, y, q.z, STEEL, 10, 3);
    }
    sfx('thunk');
    if (d.at.length) feedback('large', { x: d.x, y: d.y + 1, z: d.z }, WHITE);
  } else if (type === 'katanaguard') {
    if (d.kind === 'raise') return;
    const x = (d.x + (d.fx ?? d.x)) / 2, z = (d.z + (d.fz ?? d.z)) / 2, y = d.y + 1.1;
    if (d.kind === 'deflect') {
      fx.flash(x, y, z, WHITE, 1.2, 0.2);
      sparks.burst(x, y, z, 0xffe9a8, 16, 4);
      feedback('medium', { x, y, z });
    } else if (d.kind === 'block') sparks.burst(x, y, z, 0xffc86a, 8, 2.2);
    else sparks.burst(d.x, y, d.z, 0x9a8f80, 10, 2); // the guard breaks
    sfx('clash');
  } else if (type === 'guardbreak') {
    fx.flash(d.x, (d.y ?? 0) + 1.5, d.z, RED, 2, 0.3);
    sfx('clash');
  }
}

/**
 * The red vertical trail behind a high-stance downward cut: sparks along the blade each frame while
 * it moves fast down. view: KatanaStances.view().
 */
export function katanaTrail(model, view, sparks) {
  if (!view || view.stance !== 'high' || view.move !== 'cleave' || !model?.held?.geometry) return;
  if (view.progress < 0.42 || view.progress > 0.62) return; // only the fall of the blade
  const held = model.held;
  if (!held.geometry.boundingBox) held.geometry.computeBoundingBox();
  const top = held.geometry.boundingBox.max.y;
  held.updateWorldMatrix(true, false);
  for (const k of [0.75, 1]) {
    tip.set(0, top * k, 0).applyMatrix4(held.matrixWorld);
    sparks.one('square', tip.x, tip.y, tip.z, RED, { life: 0.22, size: 0.06, gravity: 0 });
  }
}
