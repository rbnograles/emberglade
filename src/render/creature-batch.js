// Crowds of creatures drawn in batches. A creature is a body and a handful of jointed parts, each its
// own mesh, so fifty of them were three hundred and more draws, and as many again for their shadows.
// Here every part of a kind is one instanced mesh for all the creatures of that kind: fifty brutes are
// seven draws. Each creature is still posed part by part as before (render/characters.js); its meshes
// stand and move, unseen, and their places are copied into the batch each frame.
import * as THREE from 'three';

// The red of a struck creature (as characters.js STRUCK_RED), in the linear colour the shader works in.
const STRUCK = new THREE.Color(0xff2a14);
const glsl = (n) => n.toFixed(6);

// The kind's own material, with a per-creature `flash` (0..1): 1 the moment a blow lands, fading to 0.
// It does what a struck creature's own red copy of the material did: the colour pulled toward red
// (1, 1 - 0.6k, 1 - 0.6k) and the glow turned to red and brightened by half (emissiveIntensity 1 + 0.5k).
export function flashMaterial(base) {
  const m = base.clone();
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float flash;\nvarying float vFlash;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlash = flash;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFlash;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vec3(1.0, 1.0 - 0.6 * vFlash, 1.0 - 0.6 * vFlash);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(${glsl(STRUCK.r)}, ${glsl(STRUCK.g)}, ${glsl(STRUCK.b)}), vFlash) * (1.0 + 0.5 * vFlash);`);
  };
  m.customProgramCacheKey = () => 'creature-flash';
  return m;
}

// A geometry of its own over the same vertices, so each batch can carry its own per-creature flash.
function sharing(g) {
  const out = new THREE.BufferGeometry();
  out.setIndex(g.index);
  for (const [name, a] of Object.entries(g.attributes)) out.setAttribute(name, a);
  out.boundingSphere = g.boundingSphere;
  return out;
}

// One instanced mesh that grows as the crowd does. Filled afresh every frame: begin, push, end.
export class Instances {
  constructor(scene, geometry, material, castShadow) {
    this.scene = scene;
    this.geometry = sharing(geometry);
    this.material = material;
    this.castShadow = castShadow;
    this.mesh = null;
    this.flash = null;
    this.size = 0;
    this.n = 0;
  }

  begin() { this.n = 0; }

  push(matrix, flash = 0) {
    if (this.n >= this.size) this.grow();
    this.mesh.setMatrixAt(this.n, matrix);
    this.flash.setX(this.n, flash);
    this.n++;
  }

  end() {
    if (!this.mesh) return;
    this.mesh.count = this.n;
    if (!this.n) return;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.flash.needsUpdate = true;
  }

  grow() {
    const size = Math.max(8, this.size * 2), old = this.mesh;
    const mesh = new THREE.InstancedMesh(this.geometry, this.material, size);
    const flash = new THREE.InstancedBufferAttribute(new Float32Array(size), 1);
    if (old) {
      mesh.instanceMatrix.array.set(old.instanceMatrix.array);
      flash.array.set(this.flash.array);
      this.scene.remove(old);
      old.dispose();
    }
    flash.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('flash', flash);
    // the crowd spreads far wider than any one part's own bounds: never culled as a whole
    mesh.frustumCulled = false;
    mesh.castShadow = this.castShadow;
    mesh.count = 0;
    this.scene.add(mesh);
    this.mesh = mesh;
    this.flash = flash;
    this.size = size;
  }
}

// A drop of the batched program drawn once, far under the world, in the first frame, so the first
// crowd does not build its shader in the middle of a fight (see render/fx-programs.js).
export function warmCreatureProgram(scene, material) {
  const box = new THREE.BoxGeometry(0.01, 0.01, 0.01);
  const mesh = new THREE.InstancedMesh(box, flashMaterial(material), 1);
  box.setAttribute('flash', new THREE.InstancedBufferAttribute(new Float32Array(1), 1));
  mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, -1000, 0));
  mesh.frustumCulled = false;
  mesh.userData.warm = true;
  mesh.onAfterRender = () => (mesh.visible = false);
  scene.add(mesh);
  return mesh;
}
