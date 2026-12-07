// One material of every kind the skill effects use, kept for the whole session. three.js lets go of
// a shader program once the last material using it is thrown away, and effects throw their materials
// away as they end, so a quiet moment between casts meant the next cast built its shader again: a
// stall in the middle of a fight. These are compiled at load and never thrown away.
import * as THREE from 'three';

// a texture of one white texel: the soft sprites' program is built from any texture at all (fx-sprites.js)
const WHITE = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
WHITE.needsUpdate = true;

export const FX_VARIANTS = [
  new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }), // glow (skillfx glow)
  new THREE.MeshLambertMaterial({ flatShading: true, transparent: true }), // stone (skillfx stoneOf)
  new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true }), // voxel ground torn up (Starfall's rock)
  new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true }), // Starfall's voxel star, glowing by itself
  new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: false }), // mark (skillfx markOf)
  new THREE.MeshBasicMaterial({ fog: false }), // a solid dark core (a black hole, a void crystal)
  new THREE.LineBasicMaterial({ transparent: true, fog: false }), // lightning
  new THREE.MeshBasicMaterial({ map: WHITE, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }), // a soft sprite (skillfx sprite)
];

// What three.js builds a program from, as far as these materials differ: the kind of material, flat
// or smooth shading, one side or both, fog, and whether it has a texture or vertex colours. Colour and
// opacity are only values handed to the program, so materials differing in them share one.
export const programKey = (m) =>
  [m.type, !!m.flatShading, m.side === THREE.DoubleSide, !!m.fog, !!m.map, !!m.vertexColors].join('|');

// Each material is drawn once, a speck far under the world, in the first real frame, so its program
// is built for the scene exactly as the game draws it (the lights and fog in the scene are part of a
// program: compiled before the player's torch was added, they were the wrong ones). Then it hides,
// still alive, so its program is never let go.
export function warmFxPrograms(scene) {
  const box = new THREE.BoxGeometry(0.01, 0.01, 0.01);
  const line = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0.01, 0)]);
  return FX_VARIANTS.map((m) => {
    const o = m.isLineBasicMaterial ? new THREE.Line(line, m) : new THREE.Mesh(box, m);
    o.frustumCulled = false;
    o.position.set(0, -1000, 0);
    o.renderOrder = 5; // drawn in the same pass as the effects
    o.onAfterRender = () => (o.visible = false);
    scene.add(o);
    return o;
  });
}
