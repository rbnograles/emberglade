import * as THREE from 'three';
import { C, V, geo, torsoV, cloakV, armV, legV } from './hero-voxels.js';
import { headGeometry, hairGeometry, beardGeometry } from './traveller-head.js';

const shade = (hex, factor) => new THREE.Color(hex).multiplyScalar(factor).getHex();
const FACE_KEYS = ['skin', 'hair', 'eyes', 'accent', 'eyeShape', 'brows', 'nose', 'mouth', 'mark', 'beard'];

/**
 * How: Replace the box figure's head, face, hair, body and limbs with voxel meshes built from the look.
 * Why: Every creator choice shapes the same key-art body, so the hero is one look among many.
 * Benefits: Animation, equipment visibility and damage tint stay on the rig's original meshes.
 * @param {object} rig PlayerModel
 * @param {THREE.Mesh} body Base shirt
 * @param {Function} part Coloured box builder
 * @returns {Function} Apply the current look and clothing cut.
 */
export function dressTraveller(rig, body, part) {
  const head = rig.lookParts.skin[0];
  rig.lookParts.skin.splice(0, 1); // the head carries its own colours now
  head.material.vertexColors = true;
  // The face and hair are sculpted into voxels, so the flat pieces they replace leave the figure.
  // They stay in the rig's lists, which still say which ones a look has.
  const flat = [...Object.values(rig.hairPieces), ...rig.brows, ...Object.values(rig.beardPieces), ...Object.values(rig.markPieces).flat(), ...rig.lookParts.eyes];
  for (const mesh of flat) mesh.removeFromParent();
  const tinted = () => {
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }));
    mesh.position.copy(head.position);
    mesh.castShadow = true;
    rig.frame.add(mesh);
    rig.lookParts.hair.push(mesh);
    return mesh;
  };
  const hair = (rig.voxelHair = tinted()), beard = (rig.voxelBeard = tinted());
  const cape = rig.accessoryPieces.cape[0];
  cape.position.set(0, .99, -.195);
  cape.rotation.x = .16;
  const fitted = part(.46, .5, .3, 0, 0, .75, 0);
  rig.lookParts.shirt.push(fitted);
  rig.frame.add(fitted);
  const roll = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }));
  roll.castShadow = true;
  body.add(roll);
  let style = 'short';
  /**
   * Adjusts the traveller's voxel body, cloak, bedroll, and hair meshes to match worn armour.
   *
   * How: Checks the head, body, and back armour flags on `rig`, switches torso and back pieces so
   * they do not clip through armour, sets `hair.geometry` from `hairGeometry`, and hides `hair`
   * whenever `helmet` is active.
   * Why: Wearing a helmet must completely hide the character's hair mesh instead of leaving side or
   * back locks poking through the helmet shell.
   * Benefits:
   * - Clean helmet silhouettes with zero hair clipping for every hairstyle.
   * - Restores the chosen hairstyle automatically when the helmet comes off.
   *
   * @returns {void}
   */
  rig.fitTravelGear = () => {
    const plate = rig.armorParts[1][0].visible || rig.wornBody;
    const pack = rig.bag.visible || rig.armorParts[3][0].visible || rig.wornBack;
    const helmet = rig.armorParts[0][0].visible || !!rig.wornHelm;
    fitted.visible = !!plate;
    body.visible = !plate;
    roll.visible = !pack && !!roll.geometry.attributes.position;
    if (pack) cape.visible = false;
    hair.geometry = hairGeometry(style, helmet ? 'helmet' : rig.hat ? 'hat' : '');
    hair.visible = !helmet && !!hair.geometry.attributes.position;
  };
  const lamp = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true }));
  lamp.userData.fx = true;
  body.add(lamp);
  for (const boot of rig.lookParts.boots) boot.visible = false;
  // Solid joint centres cover the inside of the cut when the lower limb turns.
  const jointOf = [];
  for (const [limb, y, width, channel] of [
    [rig.armL, -.24, .128, 'skin'], [rig.armR, -.24, .128, 'skin'],
    [rig.legL, -.25, .158, 'pants'], [rig.legR, -.25, .158, 'pants'],
  ]) {
    const pivot = new THREE.Group();
    pivot.position.y = y;
    const joint = part(width, width, width, 0, 0, 0, 0);
    if (channel === 'skin') jointOf.push(joint);
    else rig.lookParts[channel].push(joint);
    pivot.add(joint);
    limb.add(pivot);
  }
  const arms = [rig.armL, rig.armR].map(l => l.children[0]);
  const legs = [rig.legL, rig.legR].map(l => l.children[0]);
  for (const mesh of [body, cape, ...arms, ...legs]) mesh.material.vertexColors = true;
  const replace = (mesh, geometry) => {
    mesh.geometry.dispose();
    mesh.geometry = geometry;
  };
  let previous = {};
  return (look, trail, paint) => {
    const { shirt, accent, skin, pants, boots } = look;
    const sleeves = look.sleeves ?? 'wraps', kit = look.kit ?? 'traveller';
    const colours = { ...C, tunic: shirt, tunicL: shade(shirt, 1.45), tunicD: shade(shirt, .52),
      cloak: accent, cloakL: shade(accent, 1.55), cloakD: shade(accent, .48), cloakE: shade(accent, 2.1),
      pants, boot: boots, sole: shade(boots, .4) };
    for (const mesh of [head, body, cape, ...arms, ...legs]) paint(mesh, 0xffffff);
    if (FACE_KEYS.some((key) => previous[key] !== look[key])) replace(head, headGeometry(look));
    style = look.style;
    beard.geometry = beardGeometry(look.beard);
    beard.visible = !!beard.geometry.attributes.position;
    if (previous.accent !== accent) {
      const cloth = cloakV(colours);
      // A gold sprig follows the folds on the outward face of the cloak.
      for (const [x, y] of [[0, -7], [0, -8], [0, -9], [0, -10], [0, -11], [0, -12], [-1, -9], [-2, -8], [1, -10], [2, -9], [-1, -11], [-2, -10]]) {
        const z = Math.round((x / 6) ** 2 * 2) - Math.floor(-y * .12);
        cloth.set(x, y, z, C.goldL);
      }
      replace(cape, geo(cloth).solid.scale(.05, .039, .04));
    }
    if (previous.shirt !== shirt || previous.accent !== accent || previous.trail !== trail || previous.kit !== kit) {
      const bedroll = new V(), lantern = [];
      const v = torsoV(colours, bedroll);
      // the lantern at the hip is its own choice, whatever the cut
      for (const cell of [...v.m.values()]) {
        const [x, y, z] = cell;
        if (x <= -6 && y <= 1 && z >= 0 && z <= 2) { lantern.push(cell); v.del(x, y, z); }
      }
      // Keep fitted cloth beneath alternate cuts. Their own collars and belts sit outside it.
      if (!trail) {
        for (const [x, y, z] of [...v.m.values()]) {
          if (Math.abs(x) > 4 || Math.abs(z) > 2 || y < 0 || y > 10) v.del(x, y, z);
          else if (y >= 9 || y === 1 || y === 2) v.set(x, y, z, shirt);
        }
      } else {
        v.set(-3, 10, 4, C.gold).box(-4, 9, 4, -2, 9, 4, C.gold).set(-3, 9, 5, C.goldL).set(-3, 8, 4, C.gold);
      }
      if (kit === 'lantern' || kit === 'traveller') for (const [x, y, z, c, g] of lantern) v.set(x, y, z, c, g);
      const { solid, glow } = geo(v);
      const fit = g => g.scale(.051, .044, .052).translate(0, -.228, 0);
      const rolled = kit === 'bedroll' || kit === 'traveller';
      replace(roll, rolled ? fit(geo(bedroll).solid) : new THREE.BufferGeometry());
      replace(body, fit(solid));
      replace(lamp, glow ? fit(glow) : new THREE.BufferGeometry());
      lamp.visible = !!glow;
    }
    if (previous.shirt !== shirt || previous.skin !== skin || previous.sleeves !== sleeves) {
      const v = armV(colours);
      const cloth = (x, y) => (y === -10 ? colours.tunicD : shirt);
      const bareHand = () => v.box(-1, -13, -1, 1, -11, 1, skin).box(-1, -13, 0, 1, -13, 1, shade(skin, .82));
      const noCuff = () => { for (const [x, y, z] of [...v.m.values()]) if (y === -10 && (Math.abs(x) > 1 || Math.abs(z) > 1)) v.del(x, y, z); };
      if (sleeves !== 'long' && sleeves !== 'gloves') v.box(-1, -6, -1, 1, -4, 1, skin);
      if (sleeves === 'bare') { noCuff(); v.box(-1, -10, -1, 1, -7, 1, skin); bareHand(); }
      else if (sleeves === 'long') { noCuff(); v.box(-1, -10, -1, 1, -4, 1, cloth); bareHand(); }
      else if (sleeves === 'gloves') v.box(-1, -9, -1, 1, -4, 1, shirt);
      else if (sleeves === 'bracers') { v.box(-1, -9, -1, 1, -7, 1, (x, y) => (y === -8 ? C.leatherL : C.leather)); bareHand(); }
      for (const arm of arms) replace(arm, geo(v).solid.scale(.043, .035, .048).translate(0, .223, 0));
    }
    for (const joint of jointOf) paint(joint, sleeves === 'long' || sleeves === 'gloves' ? shirt : skin);
    if (previous.pants !== pants || previous.boots !== boots) {
      for (const leg of legs) replace(leg, geo(legV(colours)).solid.scale(.053, .04, .061).translate(0, .25, 0));
    }
    previous = { ...look, trail, sleeves, kit };
  };
}
