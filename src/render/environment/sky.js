import * as THREE from 'three';
import { hash2 } from '../../core/noise.js';

// [time, light colour, light intensity, ambient intensity, horizon colour, zenith colour, stars]; time 0 = 6:00.
// Night eases into morning over roughly a fifth of the day: night -> pre-dawn glow -> sunrise -> day.
const KEYS = [
  [0.0, 0xffc08a, 1.6, 0.85, 0xf6c9a4, 0x86a8dc, 0.0],
  [0.07, 0xfff3dd, 2.4, 1.0, 0xbfe6f7, 0x5aa9e6, 0.0],
  [0.43, 0xfff3dd, 2.4, 1.0, 0xbfe6f7, 0x5aa9e6, 0.0],
  [0.5, 0xff9a5c, 1.4, 0.8, 0xf2a878, 0x5d6fb5, 0.1],
  [0.57, 0x8a94d6, 0.55, 0.42, 0x3d4474, 0x161c40, 0.75],
  [0.64, 0x7f93d9, 0.45, 0.32, 0x1c2542, 0x0a0f24, 1.0],
  [0.86, 0x7f93d9, 0.45, 0.32, 0x1c2542, 0x0a0f24, 1.0],
  [0.94, 0x9aa0d8, 0.6, 0.5, 0x6d719e, 0x28315e, 0.45],
  [1.0, 0xffc08a, 1.6, 0.85, 0xf6c9a4, 0x86a8dc, 0.0],
];

const SUN_URL = new URL('../../../assets/kenney_voxel-pack/PNG/Other/sun.png', import.meta.url).href;
const MOON_URL = new URL('../../../assets/kenney_voxel-pack/PNG/Other/moon.png', import.meta.url).href;
const PANORAMAS = {
  dayMap: new URL('../../../assets/kenney_skyboxes/day.webp', import.meta.url).href,
  morningMap: new URL('../../../assets/kenney_skyboxes/morning.webp', import.meta.url).href,
  nightMap: new URL('../../../assets/kenney_skyboxes/night.webp', import.meta.url).href,
};

const smooth = (t) => t * t * (3 - 2 * t);
const a = new THREE.Color(), b = new THREE.Color();
const dummy = new THREE.Object3D();
const CLOUD_AREA = 320, CLOUD_Y = 72; // above all but the very highest peaks
const CLOUD_VOXEL = 2.2, CLOUD_VARIANTS = 6, CLOUD_PER_VARIANT = 4;

const CLOUD_VERT = `
attribute float aShade;
attribute float aH;
varying vec3 vN;
varying vec3 vLocal;
varying vec3 vWorld;
varying float vShade;
varying float vH;
void main() {
  vec4 w = vec4(position, 1.0);
  #ifdef USE_INSTANCING
    w = instanceMatrix * w;
  #endif
  w = modelMatrix * w;
  vWorld = w.xyz;
  vN = normal;
  vLocal = position;
  vShade = aShade;
  vH = aH;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

// Each cloud face is lit by the sun (or the moon at night), darker underneath, speckled like pixel art,
// with a bright silver rim when you look toward the light, and fades out toward the edge of the cloud field.
const CLOUD_FRAG = `
uniform vec3 uSunDir;
uniform vec3 uLight;
uniform vec3 uShadow;
uniform float uGrey;
uniform float uFade;
varying vec3 vN;
varying vec3 vLocal;
varying vec3 vWorld;
varying float vShade;
varying float vH;
float hash3(vec3 q) { return fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
void main() {
  vec3 n = normalize(vN);
  float lit = smoothstep(-0.3, 0.85, dot(n, uSunDir));
  vec3 col = mix(uShadow, uLight, lit);
  // pixel texture: speckles on every voxel face
  vec3 q = floor((vLocal - n * 0.01) * 1.8);
  float t = hash3(q);
  col *= 0.9 + 0.1 * vShade + (t - 0.5) * 0.09;
  // the belly of the cloud is heavier and bluer than its crown
  col *= mix(0.8, 1.0, smoothstep(0.0, 0.65, vH));
  col = mix(col, col * vec3(0.82, 0.88, 1.0), step(n.y, -0.5) * 0.6);
  vec3 V = normalize(cameraPosition - vWorld);
  float rim = pow(1.0 - abs(dot(n, V)), 3.0);
  float toward = pow(max(dot(-V, uSunDir), 0.0), 3.0);
  col += uLight * rim * toward * 0.45;
  col = mix(col, vec3(dot(col, vec3(0.333))) * vec3(0.78, 0.82, 0.9), uGrey);
  float d = length(vWorld.xz - cameraPosition.xz);
  float a = 1.0 - smoothstep(uFade * 0.62, uFade, d);
  if (a < 0.01) discard;
  gl_FragColor = vec4(col, a * 0.97);
  #include <colorspace_fragment>
}`;

// [normal, u, v] per face with u x v = normal, so every quad winds counter-clockwise from outside
const CLOUD_FACES = [
  [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
  [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
  [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]],
];

// One fluffy cloud built from voxels: a few overlapping blobs with a flat belly and a ragged edge.
function buildCloud(seed) {
  const W = 16, H = 5, D = 10;
  const blobs = [];
  const count = 4 + ((hash2(seed, 1, 21) * 3) | 0);
  for (let k = 0; k < count; k++) {
    blobs.push({
      x: 3 + hash2(seed, k, 22) * (W - 6), y: 0.6 + hash2(seed, k, 23) * 1.2, z: 2.5 + hash2(seed, k, 24) * (D - 5),
      rx: 2.4 + hash2(seed, k, 25) * 3.2, ry: 1.3 + hash2(seed, k, 26) * 1.1, rz: 2 + hash2(seed, k, 27) * 2.2,
    });
  }
  const cells = new Uint8Array(W * H * D);
  const at = (x, y, z) => (x < 0 || y < 0 || z < 0 || x >= W || y >= H || z >= D ? 0 : cells[x + W * (y + H * z)]);
  for (let z = 0; z < D; z++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const ragged = 1 + (hash2(x + seed * 17, y * 31 + z, 28) - 0.5) * 0.55;
    for (const o of blobs) {
      const dx = (x + 0.5 - o.x) / o.rx, dy = (y + 0.5 - o.y) / o.ry, dz = (z + 0.5 - o.z) / o.rz;
      if (dx * dx + dy * dy + dz * dz < ragged) { cells[x + W * (y + H * z)] = 1; break; }
    }
  }
  const pos = [], nor = [], shade = [], height = [], idx = [];
  for (let z = 0; z < D; z++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!at(x, y, z)) continue;
    const tone = hash2(x, y * 29 + z, seed + 40);
    for (const [n, u, v] of CLOUD_FACES) {
      if (at(x + n[0], y + n[1], z + n[2])) continue;
      const o = [x + (n[0] > 0 ? 1 : 0), y + (n[1] > 0 ? 1 : 0), z + (n[2] > 0 ? 1 : 0)];
      const base = pos.length / 3;
      for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const cx = o[0] + u[0] * a + v[0] * b, cy = o[1] + u[1] * a + v[1] * b, cz = o[2] + u[2] * a + v[2] * b;
        pos.push((cx - W / 2) * CLOUD_VOXEL, cy * CLOUD_VOXEL, (cz - D / 2) * CLOUD_VOXEL);
        nor.push(...n);
        shade.push(tone);
        height.push(cy / H);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aShade', new THREE.Float32BufferAttribute(shade, 1));
  g.setAttribute('aH', new THREE.Float32BufferAttribute(height, 1));
  g.setIndex(idx);
  return g;
}

const DOME_VERT = `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const DOME_FRAG = `
uniform vec3 horizon;
uniform vec3 zenith;
uniform float stars;
uniform sampler2D dayMap;
uniform sampler2D morningMap;
uniform sampler2D nightMap;
uniform float twilight;
uniform float panoramaVisibility;
uniform bool panoramasReady;
varying vec3 vDir;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 d = normalize(vDir);
  vec3 col = mix(horizon, zenith, smoothstep(0.0, 0.65, d.y));
  if (panoramasReady && panoramaVisibility > 0.0) {
    vec2 panoUV = vec2(atan(d.z, d.x) / 6.2831853 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.1415927 + 0.5);
    // Sample nearby clear sky over Kenney's baked disc so the animated sun and moon remain the only discs.
    float bakedDisc = length((panoUV - vec2(0.916, 0.777)) * vec2(2.0, 1.0));
    vec2 clearUV = panoUV + vec2(0.044, 0.0);
    vec3 pano = mix(mix(texture2D(dayMap, panoUV).rgb, texture2D(nightMap, panoUV).rgb, stars),
                    texture2D(morningMap, panoUV).rgb, twilight);
    if (bakedDisc < 0.047) {
      vec3 clear = mix(mix(texture2D(dayMap, clearUV).rgb, texture2D(nightMap, clearUV).rgb, stars),
                       texture2D(morningMap, clearUV).rgb, twilight);
      pano = mix(clear, pano, smoothstep(0.036, 0.047, bakedDisc));
    }
    col = mix(col, pano, panoramaVisibility * smoothstep(0.0, 0.24, d.y));
  }
  // stars: one possible star per cell of a grid wrapped around the dome
  vec2 uv = vec2(atan(d.z, d.x) * 70.0, d.y * 110.0);
  vec2 cell = floor(uv);
  float r = hash(cell);
  float dotShape = smoothstep(0.22, 0.05, length(fract(uv) - 0.5));
  col += vec3(step(0.95, r) * dotShape * (0.5 + 0.5 * hash(cell + 7.0)) * stars * smoothstep(0.02, 0.2, d.y));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

// Sky dome, sun, moon, stars, clouds, lights and fog for the day/night cycle.
// Where the haze starts and where it is complete, as parts of the sight (how far the eye should reach in
// fair weather, see SIGHT in main.js): at the sight itself the land is still plainly seen, a little under
// half faded, and it is gone by a third again past it.
const HAZE_NEAR = 0.55, HAZE_FAR = 1.35;

export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xb59a78, 1);
    this.sun = new THREE.DirectionalLight(0xffffff, 2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048); // see setShadowSize
    const cam = this.sun.shadow.camera;
    cam.left = cam.bottom = -36;
    cam.right = cam.top = 36;
    cam.near = 1;
    cam.far = 140;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    scene.background = new THREE.Color();
    scene.fog = new THREE.Fog(0xffffff, 50, 95);
    scene.add(this.hemi, this.sun, this.sun.target);

    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(260, 32, 16),
      new THREE.ShaderMaterial({
        uniforms: {
          horizon: { value: new THREE.Color() }, zenith: { value: new THREE.Color() }, stars: { value: 0 },
          dayMap: { value: null }, morningMap: { value: null }, nightMap: { value: null },
          twilight: { value: 0 }, panoramaVisibility: { value: 0 }, panoramasReady: { value: false },
        },
        vertexShader: DOME_VERT, fragmentShader: DOME_FRAG, side: THREE.BackSide, depthWrite: false, fog: false,
      }),
    );
    this.dome.renderOrder = -2;
    this.dome.frustumCulled = false;
    scene.add(this.dome);

    const loader = new THREE.TextureLoader();
    const uniforms = this.dome.material.uniforms;
    let pending = Object.keys(PANORAMAS).length;
    for (const [name, url] of Object.entries(PANORAMAS)) {
      const map = loader.load(url, () => { uniforms.panoramasReady.value = --pending === 0; });
      map.colorSpace = THREE.SRGBColorSpace;
      map.wrapS = THREE.RepeatWrapping;
      uniforms[name].value = map;
    }
    const disc = (url, size) => {
      const tex = loader.load(url);
      tex.colorSpace = THREE.SRGBColorSpace;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, fog: false, depthWrite: false, transparent: true }));
      s.scale.setScalar(size);
      s.renderOrder = -1;
      scene.add(s);
      return s;
    };
    this.sunDisc = disc(SUN_URL, 46);
    this.moonDisc = disc(MOON_URL, 34);

    // Clouds: voxel puffs that drift and wrap around the camera, shaded by the sun or moon.
    this.cloudMat = new THREE.ShaderMaterial({
      uniforms: {
        uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uLight: { value: new THREE.Color() },
        uShadow: { value: new THREE.Color() }, uGrey: { value: 0 }, uFade: { value: CLOUD_AREA / 2 },
      },
      vertexShader: CLOUD_VERT, fragmentShader: CLOUD_FRAG, transparent: true, fog: false,
    });
    this.cloudGroups = [];
    for (let v = 0; v < CLOUD_VARIANTS; v++) {
      const mesh = new THREE.InstancedMesh(buildCloud(v), this.cloudMat, CLOUD_PER_VARIANT);
      const spots = [];
      for (let n = 0; n < CLOUD_PER_VARIANT; n++) {
        const id = v * CLOUD_PER_VARIANT + n;
        spots.push({ x: hash2(id, 1, 5) * CLOUD_AREA, z: hash2(id, 2, 5) * CLOUD_AREA, y: CLOUD_Y + hash2(id, 3, 5) * 14 });
      }
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.cloudGroups.push({ mesh, spots });
    }
  }

  // time: 0..1 of the day. (cx, cy, cz): player. cam: camera position. clock: seconds, for cloud drift.
  // haze: {level 0..1, color} closes the view in with snow or ash
  // gloom: how far from daylight the character is, 0 in the open to 1 deep underground
  // far: tiles of extra clear air before the haze begins, for the view from an aircraft
  // The size of the sun's shadow map, chosen by the quality level: sharper shadows cost more to draw.
  setShadowSize(size) {
    const s = this.sun.shadow;
    if (s.mapSize.x === size) return;
    s.mapSize.set(size, size);
    s.map?.dispose();
    s.map = null; // three.js makes it again at the new size
  }

  update(time, cx, cy, cz, camDist, cam, clock, raining = false, haze = null, gloom = 0, sight = 120, fogLimit = Infinity) {
    // rain eases in and out, dimming the light and greying the sky
    this.rain = (this.rain ?? 0) + ((raining ? 1 : 0) - (this.rain ?? 0)) * 0.02;
    let i = 0;
    while (i < KEYS.length - 2 && time >= KEYS[i + 1][0]) i++;
    const k0 = KEYS[i], k1 = KEYS[i + 1];
    const f = smooth(Math.min(1, Math.max(0, (time - k0[0]) / (k1[0] - k0[0]))));
    const lerp = (n) => k0[n] + (k1[n] - k0[n]) * f;
    const u = this.dome.material.uniforms;
    u.horizon.value.copy(a.setHex(k0[4])).lerp(b.setHex(k1[4]), f);
    u.zenith.value.copy(a.setHex(k0[5])).lerp(b.setHex(k1[5]), f);
    u.stars.value = lerp(6);
    u.horizon.value.lerp(a.setHex(0x9aa7b3), this.rain * 0.7);
    u.zenith.value.lerp(b.setHex(0x7d8a98), this.rain * 0.7);
    const thick = haze ? haze.level : 0;
    const twilightDistance = Math.min(time, Math.abs(time - 0.5), 1 - time);
    u.twilight.value = 1 - smooth(Math.min(1, twilightDistance / 0.12));
    u.panoramaVisibility.value = 0.76 * (1 - this.rain * 0.8) * (1 - thick) * (1 - gloom);
    if (thick > 0) {
      u.horizon.value.lerp(a.setHex(haze.color), thick * 0.85);
      u.zenith.value.lerp(b.setHex(haze.color), thick * 0.6);
    }
    this.scene.background.copy(u.horizon.value);
    this.scene.fog.color.copy(u.horizon.value);
    // a blizzard or an ash storm pulls the fog in close
    // the far view (see farland.js) is seen through a thin haze that thickens with distance; a blizzard or
    // an ash storm still closes it in
    this.scene.fog.near = camDist + sight * HAZE_NEAR * (1 - thick) + thick * -4;
    this.scene.fog.far = camDist + sight * HAZE_FAR * (1 - thick) + thick * 18;
    // never clear past the end of the far land: its edge stays inside thick fog
    this.scene.fog.far = Math.min(this.scene.fog.far, fogLimit);
    this.scene.fog.near = Math.min(this.scene.fog.near, this.scene.fog.far - 20);

    // The shadow light is the sun by day and the moon by night. It dims to almost nothing
    // at the two hand-overs (6:00 and 18:00) so the change of direction is never seen.
    const flip = smooth(Math.min(1, Math.min(time, Math.abs(time - 0.5), 1 - time) / 0.04));
    this.sun.color.copy(a.setHex(k0[1])).lerp(b.setHex(k1[1]), f);
    this.sun.intensity = lerp(2) * (0.12 + 0.88 * flip) * (1 - this.rain * 0.45);
    this.hemi.intensity = lerp(3) + (1 - flip) * 0.3;
    // underground the daylight thins out and the far end of a tunnel fades to dark stone
    if (gloom > 0) {
      this.sun.intensity *= 1 - 0.7 * gloom;
      this.hemi.intensity *= 1 - 0.55 * gloom;
      this.scene.fog.color.lerp(a.setHex(0x2b2826), gloom);
      this.scene.fog.near += (6 - this.scene.fog.near) * gloom;
      this.scene.fog.far += (26 - this.scene.fog.far) * gloom;
    }
    const ang = (time % 0.5) * 2 * Math.PI;
    const dx = Math.cos(ang) * 0.75, dy = Math.max(0.45, Math.min(0.8, Math.sin(ang))), dz = 0.5;
    this.sun.position.set(cx + dx * 60, cy + dy * 60, cz + dz * 60);
    this.sun.target.position.set(cx, cy, cz);

    // Sky bodies follow the true arc: sun up at 6:00, overhead at noon, down at 18:00; moon opposite.
    const arc = time * 2 * Math.PI;
    const sx = Math.cos(arc), sy = Math.sin(arc), sz = 0.35, len = Math.hypot(sx, sy, sz);
    this.dome.position.copy(cam);
    this.sunDisc.position.set(cam.x + (sx / len) * 230, cam.y + (sy / len) * 230, cam.z + (sz / len) * 230);
    this.moonDisc.position.set(cam.x - (sx / len) * 230, cam.y - (sy / len) * 230, cam.z + (sz / len) * 230);
    this.sunDisc.material.opacity = Math.min(1, Math.max(0, sy * 6 + 0.6));
    this.moonDisc.material.opacity = Math.min(1, Math.max(0, -sy * 6 + 0.6));

    // clouds: lit from whichever of the sun and moon is up, dimmer at dusk, greyer in rain
    const bright = Math.min(1, lerp(3));
    const cu = this.cloudMat.uniforms;
    cu.uSunDir.value.set(sy >= 0 ? sx : -sx, Math.abs(sy), sz).normalize();
    cu.uLight.value.copy(a.set(0xffffff)).lerp(b.setHex(k0[1]).lerp(a.setHex(k1[1]), f), 0.35).multiplyScalar(0.3 + 0.7 * bright);
    cu.uShadow.value.copy(cu.uLight.value).multiply(b.setRGB(0.8, 0.85, 0.95)).lerp(u.horizon.value, 0.22 + 0.4 * (1 - bright));
    cu.uGrey.value = this.rain * 0.55;
    const drift = clock * 1.2;
    const wrap = (v, centre) => ((((v - centre) % CLOUD_AREA) + CLOUD_AREA * 1.5) % CLOUD_AREA) - CLOUD_AREA / 2 + centre;
    for (const { mesh, spots } of this.cloudGroups) {
      spots.forEach((c, n) => {
        dummy.position.set(wrap(c.x + drift, cam.x), c.y, wrap(c.z, cam.z));
        dummy.updateMatrix();
        mesh.setMatrixAt(n, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
