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
// A figure's parts are looked over in full this often, for parts put on and colours changed
// (a part swapped or moved is seen at once, see swapped)
const LOOK_MS = 500;
// Making a skin takes a few ms (~23,000 vertices for one in armour): at most BUILD_MS of it a frame,
// over all figures, so a crowd coming into view is made over a few frames, not all in one
const BUILD_MS = 4, FRAME_MS = 12;
export const BUILDING = { at: -Infinity, spent: 0 }; // the time spent this frame (tests reset it)

// Whether a part is drawn mirrored: its place in the world turns it inside out.
const mirrored = (o) => o.matrixWorld.determinant() < 0;

// A part drawn in the skin: anything the shader below draws just as Lambert draws the part.
export function skinnable(o) {
  const m = o.material;
  return o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && !o.userData.fx && !o.userData.farFigure && !!o.geometry?.attributes?.position
    && m?.isMeshLambertMaterial === true && !m.map && !m.emissiveMap && !m.alphaMap && !m.transparent
    && m.opacity === 1 && !m.alphaTest && m.side === THREE.FrontSide && !m.wireframe && !m.flatShading
    && m.fog && m.visible && m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile;
}

// A painted part (painted-traveller.js): a Lambert box with the figure's skin texture, cut where it is clear.
export function paintable(o) {
  const m = o.material;
  return o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && !o.userData.fx && !o.userData.farFigure
    && !!o.geometry?.attributes?.position && !!o.geometry.attributes.uv
    && m?.isMeshLambertMaterial === true && m.map?.isDataTexture === true && !m.emissiveMap && !m.alphaMap && !m.transparent
    && m.opacity === 1 && m.alphaTest === 0.5 && !m.wireframe && !m.flatShading
    && m.fog && m.visible && m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile;
}
const textureOf = (o) => (o.material.map?.isDataTexture ? o.material.map : null);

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

// With `map`, the skin of a figure's painted parts: both sides drawn, for the shells (hair, a skirt).
function skinMaterial(hurt, map = null) {
  const m = new THREE.MeshLambertMaterial(map ? { vertexColors: true, map, alphaTest: 0.5, side: THREE.DoubleSide } : { vertexColors: true });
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
  m.customProgramCacheKey = () => (map ? 'figure-skin-map' : 'figure-skin');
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
    this.painted = new Map(); // a texture -> the material that draws its parts
    this.mesh = null;
    this.parts = [];
    this.keys = [];
    this.made = [];
    this.stale = null;
    this.nextLook = 0;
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
      if (o === this.mesh || !(skinnable(o) || paintable(o))) return;
      const m = o.material, flashes = tinted.has(o);
      parts.push(o);
      // a part that flashes red has its colour and glow changed by the flash: its own colour is
      // userData.base, and its glow comes from the shader while it flashes
      keys.push(o.id, o.geometry.id, m.id, (flashes ? o.userData.base ?? m.color : m.color).getHex(),
        flashes ? 0 : m.emissive.getHex(), flashes ? 0 : m.emissiveIntensity, m.vertexColors ? 1 : 0, o.castShadow ? 1 : 0,
        mirrored(o) ? 1 : 0, m.map?.id ?? 0);
    });
    return { parts, keys };
  }

  // Whether a part has been swapped for another shape or material, or moved to another parent, since
  // the skin was made: looked at every frame (cheap). Parts put on and colours changed are found by
  // the full look, every LOOK_MS.
  swapped() {
    const parts = this.parts, made = this.made;
    for (let i = 0; i < parts.length; i++) {
      const o = parts[i];
      if (o.geometry.id !== made[i * 3] || o.material.id !== made[i * 3 + 1] || o.parent?.id !== made[i * 3 + 2]) return true;
    }
    return false;
  }

  // Each frame, after the figure is posed: made again if its parts changed, and the flash passed on.
  sync() {
    const now = performance.now();
    let want = this.stale;
    if (!want && (!this.mesh || now >= this.nextLook || this.swapped())) {
      this.nextLook = now + LOOK_MS * (0.75 + Math.random() * 0.5); // spread out, not all in one frame
      const seen = this.look();
      if (seen.keys.length !== this.keys.length || seen.keys.some((k, i) => k !== this.keys[i])) want = seen;
    }
    // made only while this frame's building time lasts: one still waiting draws as before (part by
    // part, or as its old skin) until its turn
    if (want) {
      if (now - BUILDING.at > FRAME_MS) { BUILDING.at = now; BUILDING.spent = 0; }
      if (BUILDING.spent < BUILD_MS) {
        this.build(want.parts, want.keys);
        BUILDING.spent += performance.now() - now;
        this.stale = null;
      } else this.stale = want;
    }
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
    // Painted parts are drawn with their texture. Plain parts ride with the first texture that has a
    // white pixel for them (texture.userData.white), so a painted figure is still one draw.
    const host = parts.map(textureOf).find((t) => t?.userData.white) ?? null;
    const home = (o) => textureOf(o) ?? host;
    const order = [...new Set(parts.map(home))];
    parts = [...parts].sort((a, b) => order.indexOf(home(a)) - order.indexOf(home(b)));
    this.parts = parts;
    this.keys = keys;
    this.made = parts.flatMap((o) => [o.geometry.id, o.material.id, o.parent?.id]);
    for (const o of parts) o.layers.set(HIDDEN_LAYER);
    if (!parts.length) return;
    const tinted = this.tinted, flashing = this.model.hurt > 0 || this.model.wasHurt;
    let vertices = 0;
    for (const o of parts) vertices += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count;
    const pos = new Float32Array(vertices * 3), norm = new Float32Array(vertices * 3), col = new Float32Array(vertices * 3);
    const shade = new Float32Array(vertices * 3).fill(1), glow = new Float32Array(vertices * 3), tint = new Float32Array(vertices);
    const skinIndex = new Uint16Array(vertices * 4), skinWeight = new Float32Array(vertices * 4);
    const uv = order.some(Boolean) ? new Float32Array(vertices * 2) : null, runs = [];
    const c = new THREE.Color(), e = new THREE.Color();
    let at = 0;
    parts.forEach((o, i) => {
      const g = o.geometry, idx = g.index?.array, P = g.attributes.position.array, m = o.material, flashes = tinted.has(o);
      const vc = m.vertexColors ? g.attributes.color : null;
      let n = g.attributes.normal, tmp = null;
      if (!n) {
        // as Three would light it: normals worked out from the faces
        tmp = g.clone();
        tmp.computeVertexNormals();
        n = tmp.attributes.normal;
      }
      // packed attributes are read straight from their arrays; any other kind through get
      const N = n.isInterleavedBufferAttribute || n.itemSize !== 3 ? null : n.array;
      const V = vc && !vc.isInterleavedBufferAttribute && vc.itemSize >= 3 && !vc.normalized ? vc.array : null, vs = vc?.itemSize;
      const packed = !g.attributes.position.isInterleavedBufferAttribute && g.attributes.position.itemSize === 3;
      const pa = g.attributes.position;
      const tex = home(o), U = textureOf(o) ? g.attributes.uv : null, white = tex?.userData.white, from = at;
      c.copy(flashes ? (o.userData.base ?? m.color) : m.color);
      // mid-flash a flashing part's glow is the flash's: it has none of its own until made again
      if (flashes && flashing) e.setRGB(0, 0, 0);
      else e.copy(m.emissive).multiplyScalar(m.emissiveIntensity);
      const count = idx ? idx.length : pa.count;
      // a part drawn mirrored (a negative scale, as the whole figure is) has its faces turned the
      // other way round, as Three turns them when it draws the part itself
      const turned = mirrored(o);
      for (let k = 0; k < count; k++, at++) {
        const r = k % 3, src = turned && r ? k - r + 3 - r : k, v = idx ? idx[src] : src;
        const a3 = at * 3, v3 = v * 3;
        if (packed) { pos[a3] = P[v3]; pos[a3 + 1] = P[v3 + 1]; pos[a3 + 2] = P[v3 + 2]; }
        else { pos[a3] = pa.getX(v); pos[a3 + 1] = pa.getY(v); pos[a3 + 2] = pa.getZ(v); }
        if (N) { norm[a3] = N[v3]; norm[a3 + 1] = N[v3 + 1]; norm[a3 + 2] = N[v3 + 2]; }
        else { norm[a3] = n.getX(v); norm[a3 + 1] = n.getY(v); norm[a3 + 2] = n.getZ(v); }
        col[a3] = c.r; col[a3 + 1] = c.g; col[a3 + 2] = c.b;
        if (V) { const s = v * vs; shade[a3] = V[s]; shade[a3 + 1] = V[s + 1]; shade[a3 + 2] = V[s + 2]; }
        else if (vc) { shade[a3] = vc.getX(v); shade[a3 + 1] = vc.getY(v); shade[a3 + 2] = vc.getZ(v); }
        glow[a3] = e.r; glow[a3 + 1] = e.g; glow[a3 + 2] = e.b;
        if (flashes) tint[at] = 1;
        if (U) { uv[at * 2] = U.getX(v); uv[at * 2 + 1] = U.getY(v); }
        else if (white) { uv[at * 2] = white[0]; uv[at * 2 + 1] = white[1]; }
        skinIndex[at * 4] = i;
        skinWeight[at * 4] = 1;
      }
      tmp?.dispose();
      const last = runs[runs.length - 1];
      if (last && last.tex === tex) last.count += at - from;
      else runs.push({ tex, start: from, count: at - from });
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geometry.setAttribute('shade', new THREE.BufferAttribute(shade, 3));
    geometry.setAttribute('glow', new THREE.BufferAttribute(glow, 3));
    geometry.setAttribute('tint', new THREE.BufferAttribute(tint, 1));
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
    if (uv) geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    let material = this.material;
    if (uv) {
      material = runs.map((run, k) => {
        geometry.addGroup(run.start, run.count, k);
        if (!run.tex) return this.material;
        if (!this.painted.has(run.tex)) this.painted.set(run.tex, skinMaterial(this.hurt, run.tex));
        return this.painted.get(run.tex);
      });
    }
    const mesh = new THREE.SkinnedMesh(geometry, material);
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
      for (const m of this.painted.values()) m.dispose();
      this.painted.clear();
    }
  }
}
