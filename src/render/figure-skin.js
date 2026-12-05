// A figure (render/characters.js PlayerModel) drawn as one skinned mesh instead of a mesh a part.
//
// How: every plain part of the figure (a Lambert mesh: no texture, no see-through, front faces only)
// is put into one geometry, each part's vertices tied whole to a bone of its own, and that bone is
// the part itself. So the one mesh is drawn exactly where the parts stand, pose for pose, and it
// casts the figure's shadow as it is now, swing and all. The parts go on moving as before, unseen
// (on HIDDEN_LAYER, which no camera draws but the hover pick still looks at). A part that is hidden
// (a bow's nocked arrow between draws, an item put away) shrinks to nothing in the mesh, so showing
// and hiding parts costs nothing. The mesh is made again only when a part is added or taken away,
// gets a new shape or material, or changes its colour.
//
// The look is the parts' own: each vertex keeps its part's colour (and its part's vertex colours),
// its part's glow, and the red of a damage flash on the parts that flash (PlayerModel.tinted).
//
// Why: a mercenary in armour is ~28 parts, each its own draw and its own shadow draw: ~73 draws a
// figure, 1,763 for 24 of them in the 'crowd' bench. Skinned, it is 2.
import * as THREE from 'three';

export const HIDDEN_LAYER = 31;

// The damage flash's colours (as characters.js HURT_RED, HURT_GLOW)
const HURT_RED = new THREE.Color(0xff2a2a), HURT_GLOW = new THREE.Color(0x8a0f0f);
const glsl = (c) => `vec3(${c.r.toFixed(6)}, ${c.g.toFixed(6)}, ${c.b.toFixed(6)})`;
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const BOUNDS = 4.5; // a figure's reach from its feet, with its weapon out (an EX suit is twice that)

// Whether a part is drawn mirrored: its place in the world turns it inside out.
const mirrored = (o) => o.matrixWorld.determinant() < 0;
// The k-th vertex of a part as the skin lists it: triangle by triangle, each in the order `turn`.
const vertexAt = (idx, k, turn) => {
  const at = k - (k % 3) + turn[k % 3];
  return idx ? idx.getX(at) : at;
};

// A part drawn in the skin: anything the shader below draws just as Lambert draws the part.
export function skinnable(o) {
  const m = o.material;
  return o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && !o.userData.fx && !!o.geometry?.attributes?.position
    && m?.isMeshLambertMaterial === true && !m.map && !m.emissiveMap && !m.alphaMap && !m.transparent
    && m.opacity === 1 && !m.alphaTest && m.side === THREE.FrontSide && !m.wireframe && !m.flatShading
    && m.fog && m.visible && m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile;
}

// Its bones are the figure's parts; a part not drawn (itself or a parent hidden) is scaled to nothing.
class PartSkeleton extends THREE.Skeleton {
  constructor(parts, root) {
    super(parts, parts.map(() => new THREE.Matrix4()));
    this.root = root;
  }

  update() {
    const out = this.boneMatrices;
    for (let i = 0; i < this.bones.length; i++) {
      let shown = true;
      for (let p = this.bones[i]; p && p !== this.root; p = p.parent) if (!p.visible) { shown = false; break; }
      if (shown && !this.root.visible) shown = false;
      (shown ? this.bones[i].matrixWorld : ZERO).toArray(out, i * 16);
    }
    if (this.boneTexture) this.boneTexture.needsUpdate = true;
  }
}

function skinMaterial(hurt) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.hurt = hurt;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 shade;\nattribute vec3 glow;\nattribute float tint;\nvarying vec3 vShade;\nvarying vec3 vGlow;\nvarying float vTint;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShade = shade; vGlow = glow; vTint = tint;');
    // the colour: the part's own (vColor) pulled toward red by the flash, times its vertex colours
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float hurt;\nvarying vec3 vShade;\nvarying vec3 vGlow;\nvarying float vTint;')
      .replace('#include <color_fragment>', `diffuseColor.rgb *= mix(vColor.rgb, ${glsl(HURT_RED)}, hurt * vTint) * vShade;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance = hurt * vTint > 0.0 ? ${glsl(HURT_GLOW)} * hurt : vGlow;`);
  };
  m.customProgramCacheKey = () => 'figure-skin';
  return m;
}

export class FigureSkin {
  /**
   * @param {THREE.Object3D} scene - Where the skin is drawn (it stands at the world's origin).
   * @param {object} model - A PlayerModel: its group, and its `tinted` parts (they flash red).
   */
  constructor(scene, model) {
    this.scene = scene;
    this.model = model;
    this.hurt = { value: 0 };
    this.material = skinMaterial(this.hurt);
    this.mesh = null;
    this.parts = [];
    this.keys = [];
    this.bounds = new THREE.Sphere();
  }

  // What the skin was made from: each part, its shape, its material and its colours.
  look() {
    const parts = [], keys = [];
    this.model.group.updateMatrixWorld();
    // the parts that flash red: read again when the figure gains some (armour put on)
    const list = this.model.tinted ?? [];
    if (!this.tinted || this.tintedCount !== list.length) {
      this.tinted = new Set(list);
      this.tintedCount = list.length;
    }
    const tinted = this.tinted;
    this.model.group.traverse((o) => {
      if (o === this.mesh || !skinnable(o)) return;
      const m = o.material, flashes = tinted.has(o);
      parts.push(o);
      // a part that flashes red has its colour and glow changed by the flash: its own colour is
      // userData.base, and its glow comes from the shader while it flashes
      keys.push(o.id, o.geometry.id, m.id, (flashes ? o.userData.base ?? m.color : m.color).getHex(),
        flashes ? 0 : m.emissive.getHex(), flashes ? 0 : m.emissiveIntensity, m.vertexColors ? 1 : 0, o.castShadow ? 1 : 0,
        mirrored(o) ? 1 : 0);
    });
    return { parts, keys };
  }

  // Each frame, after the figure is posed: made again if its parts changed, and the flash passed on.
  sync() {
    const { parts, keys } = this.look();
    if (keys.length !== this.keys.length || keys.some((k, i) => k !== this.keys[i])) this.build(parts, keys);
    const model = this.model, group = model.group;
    this.hurt.value = model.hurt > 0 ? Math.min(1, model.hurt * 1.6) : 0;
    if (!this.mesh) return;
    this.mesh.visible = group.visible;
    // the figure's reach round where it stands, for culling (worked out from the parts it would be too slow)
    group.getWorldPosition(this.bounds.center);
    this.bounds.radius = BOUNDS * Math.max(group.scale.x, group.scale.y, group.scale.z, model.armourScale ?? 1);
  }

  build(parts, keys) {
    this.dispose(false);
    this.parts = parts;
    this.keys = keys;
    for (const o of parts) o.layers.set(HIDDEN_LAYER);
    if (!parts.length) return;
    const tinted = this.tinted, flashing = this.model.hurt > 0 || this.model.wasHurt;
    const pos = [], norm = [], col = [], shade = [], glow = [], tint = [], bone = [];
    const c = new THREE.Color(), e = new THREE.Color();
    parts.forEach((o, i) => {
      const g = o.geometry, idx = g.index, p = g.attributes.position, n = g.attributes.normal, vc = o.material.vertexColors ? g.attributes.color : null;
      const m = o.material, flashes = tinted.has(o);
      c.copy(flashes ? (o.userData.base ?? m.color) : m.color);
      // mid-flash a flashing part's glow is the flash's: it has none of its own until made again
      if (flashes && flashing) e.setRGB(0, 0, 0);
      else e.copy(m.emissive).multiplyScalar(m.emissiveIntensity);
      const count = idx ? idx.count : p.count;
      // a part drawn mirrored (a negative scale, as the whole figure is) has its faces turned the
      // other way round, as Three turns them when it draws the part itself
      const turn = mirrored(o) ? [0, 2, 1] : [0, 1, 2];
      for (let k = 0; k < count; k++) {
        const v = vertexAt(idx, k, turn);
        pos.push(p.getX(v), p.getY(v), p.getZ(v));
        if (n) norm.push(n.getX(v), n.getY(v), n.getZ(v));
        col.push(c.r, c.g, c.b);
        if (vc) shade.push(vc.getX(v), vc.getY(v), vc.getZ(v));
        else shade.push(1, 1, 1);
        glow.push(e.r, e.g, e.b);
        tint.push(flashes ? 1 : 0);
        bone.push(i);
      }
      if (!n) {
        // as Three would light it: normals worked out from the faces
        const tmp = g.clone();
        tmp.computeVertexNormals();
        const tn = tmp.attributes.normal;
        for (let k = 0; k < count; k++) {
          const v = vertexAt(idx, k, turn);
          norm.push(tn.getX(v), tn.getY(v), tn.getZ(v));
        }
        tmp.dispose();
      }
    });
    const geometry = new THREE.BufferGeometry();
    const vertices = bone.length;
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geometry.setAttribute('shade', new THREE.Float32BufferAttribute(shade, 3));
    geometry.setAttribute('glow', new THREE.Float32BufferAttribute(glow, 3));
    geometry.setAttribute('tint', new THREE.Float32BufferAttribute(tint, 1));
    const skinIndex = new Uint16Array(vertices * 4), skinWeight = new Float32Array(vertices * 4);
    for (let k = 0; k < vertices; k++) {
      skinIndex[k * 4] = bone[k];
      skinWeight[k * 4] = 1;
    }
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));
    const mesh = new THREE.SkinnedMesh(geometry, this.material);
    // it stands at the world's origin: the bones carry the parts' places in the world
    mesh.matrixAutoUpdate = false;
    mesh.bindMode = THREE.DetachedBindMode;
    mesh.bind(new PartSkeleton(parts, this.model.group), new THREE.Matrix4());
    mesh.castShadow = parts.some((o) => o.castShadow);
    mesh.receiveShadow = parts.some((o) => o.receiveShadow);
    mesh.boundingSphere = this.bounds;
    mesh.computeBoundingSphere = () => mesh.boundingSphere; // kept by sync, not worked out vertex by vertex
    mesh.userData.figureSkin = this;
    this.mesh = mesh;
    this.scene.add(mesh);
  }

  // Takes the skin away. With `all`, the parts are drawn as themselves again.
  dispose(all = true) {
    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh.geometry.dispose();
      this.mesh.skeleton.dispose();
      this.mesh = null;
    }
    for (const o of this.parts) o.layers.set(0);
    if (all) {
      this.parts = [];
      this.keys = [];
      this.material.dispose();
    }
  }
}
