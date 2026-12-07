import { Vox } from '../../engine/voxel.js';
import { part, WHITE } from '../../characters/animals.js';
import { limb, shade } from '../shared.js';
import { tube, paintBelly, path, ridge, scales, veins } from '../country/dragon-rigs.js';

/**
 * Palette for Duskmaw, the unique one-time Legendary beast of Dewhaven.
 * Charcoal-indigo hide cracked with faint violet-ember veins, pale ash belly,
 * sweeping dark-bone dusk horns, and bright violet-amber eyes and ridge tips.
 */
const DUSKMAW_PALETTE = Object.freeze({
  coat: 0x262034,
  dark: 0x161220,
  belly: 0x5c536e,
  horn: 0x3b3348,
  hornTip: 0xe68a5c,
  claw: 0x1b1726,
  eye: 0xffb84d,
  mouth: 0x6b2842,
  spike: 0x2e2640,
  spikeTip: 0xc26eff,
  vein: 0x8f4ce6,
  glow: 0x160a1e,
});

/**
 * Builds the high-resolution voxel rig for **Duskmaw**, Dewhaven's unique one-time Legendary monster.
 *
 * How: Sculpted to the dragon-rig standard (`emberglade-creatures`): overlapping chest, barrel, and
 * hip blobs with `veins(scales(...))` hide and banded pale belly; a curved neck and tapered barbed
 * tail via `tube()`; a multi-piece skull with overhanging dark brow, corner-set eyes, teeth, and a
 * parented animated `jaw`; twin curling horns drawn with `path()`; swept dorsal spine plates via
 * `ridge()`; and four jointed legs with bent-back feline hind hocks and clawed feet.
 * Why: As Hesper's signature Dewhaven boss guarding the fifth ward totem, Duskmaw must read at game
 * distance and up close as a menacing, one-of-a-kind Legendary creature rather than a generic hound.
 * Benefits:
 * - Distinct silhouette (curling horns, tall shoulder ridge, barbed spade tail, glowing eyes).
 * - Stays well within the Legendary boss triangle budget while matching dragon-rig polish.
 * - Uses shared `dragon-rigs.js` sculpture helpers with zero duplicated geometry utilities.
 *
 * @returns {{ size: number, gait: string, glow: number, body: Vox, parts: Array<Object> }} Complete voxel rig descriptor.
 */
export function duskmawRig() {
  const P = DUSKMAW_PALETTE;
  const hide = veins(scales(P.coat, 41), P.vein, 41);
  const darkHide = scales(P.dark, 43);

  // Overlapping chest, barrel, and hips — never a single ellipsoid.
  const body = new Vox()
    .blob(4.5, 9.5, 0, 5.2, 4.6, 4.4, hide, 0.14, 101)
    .blob(-1.0, 9.0, 0, 5.4, 3.9, 3.8, hide, 0.14, 102)
    .blob(-7.0, 9.2, 0, 4.4, 4.1, 3.9, hide, 0.14, 103);

  // Muscular neck rising forward from the chest.
  tube(body, [[7.5, 10.5, 3.3], [10.5, 12.5, 2.7], [13.0, 14.0, 2.3]], hide, 104);
  paintBelly(body, P.belly, 2);

  // Swept-back dorsal ridge plates, tallest over the shoulders and hips.
  ridge(body, [-9, -6, -3, 0, 3, 6, 9], P, (x) => (x >= 2 && x <= 7 ? 4 : x <= -5 ? 3 : 2));

  // Multi-piece head with brow, snout, nostrils, teeth, cheek ruff, and twin curling dusk-horns.
  const head = new Vox()
    .blob(14.5, 14.8, 0, 3.4, 2.8, 3.2, hide, 0.1, 105)
    .box(16, 13, -2, 20, 15, 1, hide)
    .box(20, 13, -2, 22, 14, 1, darkHide)
    .box(15, 16, -3, 19, 17, 2, P.dark); // overhanging dark brow

  for (const side of [0, 1]) {
    const zs = (z) => (side ? -1 - z : z);
    // Corner-set glowing eyes (front and side voxels).
    head.set(17, 15, zs(2), P.eye).set(16, 15, zs(3), P.eye);
    // Nostrils & upper fangs visible even with the mouth shut.
    head.set(22, 14, zs(1), P.dark);
    head.set(20, 12, zs(1), WHITE).set(18, 12, zs(1), WHITE);
    // Cheek ruff spines.
    head.box(13, 13, zs(3), 14, 14, zs(4), P.spike).set(12, 13, zs(4), P.spikeTip);
  }
  // Twin thick curling horns sweeping back and slightly upward.
  path(head, [[14, 17, 2], [11, 19, 3], [8, 21, 4], [5, 22, 3], [3, 24, 3]], P.horn, P.hornTip, 3, true);
  path(head, [[14, 16, 2], [11, 18, 3], [9, 20, 4]], P.dark, P.horn, 1, true);

  // Separate animated lower jaw parented to the head.
  const jaw = new Vox()
    .box(15, 11, -2, 20, 12, 1, darkHide)
    .box(16, 12, -1, 19, 12, 0, P.mouth);
  for (const side of [0, 1]) {
    const zs = (z) => (side ? -1 - z : z);
    jaw.set(19, 13, zs(1), WHITE).set(17, 13, zs(1), WHITE);
  }

  // Tapered tail ending in a sharp barbed spade.
  const tail = new Vox();
  tube(tail, [[-10.5, 9.2, 2.3], [-14.5, 8.6, 1.7], [-18.5, 7.6, 1.2], [-22.5, 7.2, 0.8]], hide, 106);
  ridge(tail, [-13, -16, -19], P, () => 2);
  tail.box(-26, 7, -2, -23, 7, 1, P.spike)
    .box(-28, 7, -1, -26, 7, 0, P.spikeTip)
    .set(-25, 7, -3, P.spikeTip).set(-25, 7, 2, P.spikeTip);

  // Four jointed legs: straight forelegs and feline bent-back hind legs with clawed feet.
  const parts = [];
  for (const side of [0, 1]) {
    const sign = side ? -1 : 1;
    const zs = (z) => (side ? -1 - z : z);
    const zBox = (v, x0, y0, z0, x1, y1, z1, c) => v.box(x0, y0, Math.min(zs(z0), zs(z1)), x1, y1, Math.max(zs(z0), zs(z1)), c);

    // Foreleg
    const fore = new Vox();
    fore.blob(5.5, 7.5, zs(3.8), 1.9, 2.4, 1.7, hide, 0.1, 110 + side);
    zBox(fore, 4, 2, 3, 6, 6, 4, darkHide);
    zBox(fore, 4, 0, 3, 7, 1, 5, P.dark);
    fore.set(8, 0, zs(3), P.claw).set(8, 0, zs(4), P.claw).set(8, 0, zs(5), P.claw).set(3, 1, zs(4), P.hornTip);
    parts.push(limb('leg', side ? -1 : 1, [5.5, 8.5, sign * 3.8], fore));

    // Hind leg with thigh blob and backward-bent hock
    const hind = new Vox();
    hind.blob(-7.0, 8.0, zs(3.6), 2.3, 2.7, 1.8, hide, 0.1, 120 + side);
    zBox(hind, -9, 4, 3, -7, 7, 4, darkHide);
    zBox(hind, -8, 1, 3, -6, 4, 4, darkHide);
    zBox(hind, -7, 0, 3, -4, 1, 5, P.dark);
    hind.set(-3, 0, zs(3), P.claw).set(-3, 0, zs(4), P.claw).set(-3, 0, zs(5), P.claw).set(-9, 2, zs(4), P.hornTip);
    parts.push(limb('leg', side ? 1 : -1, [-7.0, 8.5, sign * 3.6], hind));
  }

  const headIndex = parts.length;
  parts.push(part('head', [12.5, 13.8, 0], head));
  parts.push({ ...part('jaw', [15.5, 12.0, 0], jaw), parent: headIndex });
  parts.push(part('tail', [-10.0, 9.2, 0], tail));

  return { size: 0.085, gait: 'walk', glow: P.glow, body, parts };
}
