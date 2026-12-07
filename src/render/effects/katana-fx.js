import { Vector3 } from 'three';
import { isKatana } from '../../game/equipment/katanas.js';

// Lightning that crackles along a held katana's blade: a small arc now and then at rest, many and
// longer ones while it cuts. In Armament Will the arcs are black with a crimson heart.
const COLOURS = {
  sparkreed_katana: [0x8fd8ff, 0xffffff],
  stormline_katana: [0x6ecbff, 0xffffff],
  nightbolt_katana: [0x9b8cff, 0xf0e8ff],
};
const WILL = [0x0a0204, 0xe0182d];
const REST_GAP = [0.25, 0.6]; // seconds between arcs at rest (shortest, longest)
const CUT_GAP = 0.04; // and while the blade cuts

const a = new Vector3(), b = new Vector3();

export class KatanaSparks {
  constructor() {
    this.wait = 0;
  }

  /** model: the PlayerModel; fx: SkillFx (its zap draws the arcs). */
  update(model, fx, dt, { armament = false, cutting: cuts = null } = {}) {
    const held = model.held;
    if (!isKatana(model.heldId) || !held?.visible || !held.geometry || !fx?.zap) return;
    this.wait -= dt;
    if (this.wait > 0) return;
    const cutting = cuts ?? model.swing > 0.15; // a stance move says so itself (game/katana-stances.js)
    this.wait = cutting ? CUT_GAP : REST_GAP[0] + Math.random() * (REST_GAP[1] - REST_GAP[0]);
    if (!held.geometry.boundingBox) held.geometry.computeBoundingBox();
    const box = held.geometry.boundingBox, tip = box.max.y, base = tip * 0.35;
    model.group.updateMatrixWorld(true);
    const [bolt, core] = armament ? WILL : COLOURS[model.heldId] ?? COLOURS.sparkreed_katana;
    const n = cutting ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const y0 = base + Math.random() * (tip - base) * 0.7, y1 = Math.min(tip, y0 + (tip - base) * (cutting ? 0.5 : 0.25));
      const out = cutting ? 0.25 : 0.12;
      a.set((Math.random() - 0.5) * 0.1, y0, (Math.random() - 0.5) * 0.1).applyMatrix4(held.matrixWorld);
      b.set((Math.random() - 0.5) * out * 2, y1, (Math.random() - 0.5) * out * 2).applyMatrix4(held.matrixWorld);
      fx.zap(a.clone(), b.clone(), bolt, core, { thick: cutting ? 0.05 : 0.03, life: cutting ? 0.1 : 0.07, segs: 4, spread: 0.08 });
    }
  }
}
