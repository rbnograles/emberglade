import * as THREE from 'three';
import { C, V, geo, hairV, torsoV, cloakV, armV, legV } from './hero-voxels.js';

const shade = (hex, factor) => new THREE.Color(hex).multiplyScalar(factor).getHex();

/**
 * How: Fit the loading artwork to the existing shoulder, hip and face anchors.
 * Why: Keep animation, equipment visibility and damage tint on their original meshes.
 * Benefits: The creator and world use identical silhouettes and only remesh changed dyes.
 * @param {object} rig PlayerModel
 * @param {THREE.Mesh} body Base shirt
 * @param {Function} part Coloured box builder
 * @param {Function} some Optional feature registration
 * @returns {Function} Apply the current palette and clothing cut.
 */
export function dressTraveller(rig, body, part, some) {
  const head = rig.lookParts.skin[0];
  const face = new V().box(-4, -3, -4, 4, 4, 4, 0xffffff)
    .box(-3, -4, -4, 3, -4, 4, 0xeee0d5);
  for (const side of [-1, 1]) face.set(side * 3, -1, 4, 0xffd9d4);
  head.geometry.dispose();
  head.geometry = geo(face, { jitter: .018 }).solid.scale(.46 / 9, .42 / 9, .42 / 9);
  head.material.vertexColors = true;
  const locks = hairV(new V(), { hair: 0xbcbcbc, hairL: 0xffffff });
  // Sweep connected locks out from the temples, with a broken fringe and a raised crown.
  for (const [x,y,z] of [...locks.m.values()]) {
    if (Math.abs(x) === 6 || y > 10 || (z === 5 && y < 7)) locks.del(x,y,z);
  }
  for (const [x,y,z,n] of [[-4,8,5,4],[-1,9,5,4],[3,8,5,3],[-4,9,2,4],[-5,7,0,3],[-5,5,-3,3],[-2,10,0,4],[2,10,-2,3]]) {
    for (let i=0; i<n; i++) {
      const a=x-i, b=y-i;
      locks.box(a,b,z,a+1,b+1,z+1,i===0 ? 0xffffff : 0xd2d2d2);
    }
  }
  const hair = some(new THREE.Mesh(geo(locks).solid, new THREE.MeshLambertMaterial({vertexColors:true})), 'helmet hat');
  hair.geometry.scale(.05,.046,.046).translate(0,1.04,0);
  // Lift the sun-facing ridges so dark hair still reads against the night sky.
  const tones = hair.geometry.attributes.color;
  for (let i = 0; i < tones.count; i++) {
    const light = tones.getX(i);
    tones.setXYZ(i, light * 2.1, light * 1.8, light * 1.65);
  }
  hair.castShadow = true;
  rig.hairPieces.windswept = hair;
  rig.lookParts.hair.push(hair);
  const nose = part(.038,.048,.032,0,0,1.17,.216);
  const mouth = part(.085,.012,.009,0,0,1.103,.212);
  rig.frame.add(nose,mouth);
  rig.lookParts.skin.push(nose);
  for (const s of [-1,1]) {
    const ear = part(.045,.085,.064,0,s*.231,1.18,.015);
    rig.lookParts.skin.push(ear);
    rig.frame.add(ear, part(.036,.063,.013,0xfff4db,s*.152,1.22,.213),
      part(.022,.043,.009,0x241d26,s*.098,1.232,.226),
      part(.015,.015,.006,0xffffff,s*.119,1.238,.232));
  }
  const cape = rig.accessoryPieces.cape[0];
  cape.position.set(0,.99,-.195);
  cape.rotation.x = .16;
  const fitted = part(.46, .5, .3, 0, 0, .75, 0);
  rig.lookParts.shirt.push(fitted);
  rig.frame.add(fitted);
  const roll = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({vertexColors:true}));
  roll.castShadow = true;
  body.add(roll);
  rig.fitTravelGear = () => {
    const plate = rig.armorParts[1][0].visible || rig.wornBody;
    const pack = rig.bag.visible || rig.armorParts[3][0].visible || rig.wornBack;
    fitted.visible = !!plate;
    body.visible = !plate;
    roll.visible = !pack && !!roll.geometry.attributes.position;
    if (pack) cape.visible = false;
  };
  const lamp = new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshBasicMaterial({vertexColors:true}));
  lamp.userData.fx = true;
  body.add(lamp);
  for (const boot of rig.lookParts.boots) boot.visible = false;
  // Solid joint centres cover the inside of the cut when the lower limb turns.
  for (const [limb, y, width, channel] of [
    [rig.armL, -.24, .128, 'skin'], [rig.armR, -.24, .128, 'skin'],
    [rig.legL, -.25, .158, 'pants'], [rig.legR, -.25, .158, 'pants'],
  ]) {
    const pivot = new THREE.Group();
    pivot.position.y = y;
    const joint = part(width, width, width, 0, 0, 0, 0);
    rig.lookParts[channel].push(joint);
    pivot.add(joint);
    limb.add(pivot);
  }
  const arms = [rig.armL,rig.armR].map(l => l.children[0]);
  const legs = [rig.legL,rig.legR].map(l => l.children[0]);
  for (const mesh of [body,cape,...arms,...legs]) mesh.material.vertexColors = true;
  const replace = (mesh,geometry) => {
    mesh.geometry.dispose();
    mesh.geometry = geometry;
  };
  let previous = {};
  return (look,trail,paint) => {
    const {shirt,accent,skin,pants,boots} = look;
    const colours = {...C, tunic:shirt,tunicL:shade(shirt,1.45),tunicD:shade(shirt,.52),
      cloak:accent,cloakL:shade(accent,1.55),cloakD:shade(accent,.48),cloakE:shade(accent,2.1),
      pants,boot:boots,sole:shade(boots,.4)};
    paint(mouth,shade(skin,.35));
    for (const mesh of [body,cape,...arms,...legs]) paint(mesh,0xffffff);
    if (previous.accent !== accent) {
      const cloth = cloakV(colours);
      // A gold sprig follows the folds on the outward face of the cloak.
      for (const [x,y] of [[0,-7],[0,-8],[0,-9],[0,-10],[0,-11],[0,-12],[-1,-9],[-2,-8],[1,-10],[2,-9],[-1,-11],[-2,-10]]) {
        const z = Math.round((x / 6) ** 2 * 2) - Math.floor(-y * .12);
        cloth.set(x,y,z,C.goldL);
      }
      replace(cape,geo(cloth).solid.scale(.05,.039,.04));
    }
    if (previous.shirt !== shirt || previous.accent !== accent || previous.trail !== trail) {
      const bedroll = new V();
      const v = torsoV(colours, bedroll);
      // Keep fitted cloth beneath alternate cuts. Their own collars and belts sit outside it.
      if (!trail) {
        for (const [x,y,z] of [...v.m.values()]) {
          if (Math.abs(x)>4 || Math.abs(z)>2 || y<0 || y>10) v.del(x,y,z);
          else if (y>=9 || y===1 || y===2) v.set(x,y,z,shirt);
        }
      } else {
        v.set(-3,10,4,C.gold).box(-4,9,4,-2,9,4,C.gold).set(-3,9,5,C.goldL).set(-3,8,4,C.gold);
      }
      const {solid,glow} = geo(v);
      const fit = g => g.scale(.051,.044,.052).translate(0,-.228,0);
      replace(roll,trail ? fit(geo(bedroll).solid) : new THREE.BufferGeometry());
      replace(body,fit(solid));
      replace(lamp,glow ? fit(glow) : new THREE.BufferGeometry());
      lamp.visible = !!glow;
    }
    if (previous.shirt !== shirt || previous.skin !== skin) {
      const v = armV(colours).box(-1,-6,-1,1,-4,1,skin);
      for (const arm of arms) replace(arm,geo(v).solid.scale(.043,.035,.048).translate(0,.223,0));
    }
    if (previous.pants !== pants || previous.boots !== boots) {
      for (const leg of legs) replace(leg,geo(legV(colours)).solid.scale(.053,.04,.061).translate(0,.25,0));
    }
    previous = {shirt,accent,skin,pants,boots,trail};
  };
}
