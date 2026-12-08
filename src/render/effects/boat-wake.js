// Draw two foam trails and short splashes from the sides of a moving boat.
import * as THREE from 'three';

const LIFETIME = 1.3;
const INTERVAL = 0.04;
const QUADS = Math.ceil(LIFETIME / INTERVAL) * 2 * 3;

export class BoatWake {
  constructor() {
    this.trails = [[], []];
    this.next = 0;
    this.position = new THREE.BufferAttribute(new Float32Array(QUADS * 4 * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.color = new THREE.BufferAttribute(new Float32Array(QUADS * 4 * 4).fill(1), 4).setUsage(THREE.DynamicDrawUsage);
    const indices = [];
    for (let i = 0; i < QUADS * 4; i += 4) indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', this.position);
    geometry.setAttribute('color', this.color);
    geometry.setIndex(indices);
    const material = new THREE.MeshBasicMaterial({
      color: 0xdbf6ff, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.name = 'boat foam';
    this.mesh.renderOrder = 2;
    this.mesh.frustumCulled = false;
  }

  emit(clock, boat, spec, dx, dz, speed, world) {
    if (clock < this.next) return;
    this.next = clock + INTERVAL;
    const strength = Math.min(1.3, speed / spec.speed);
    this.trails.forEach((trail, index) => {
      const side = index === 0 ? -1 : 1;
      const nx = -dz * side, nz = dx * side;
      const x = boat.x - dx * spec.halfLength * 0.58 + nx * spec.halfWidth * 0.86;
      const z = boat.z - dz * spec.halfLength * 0.58 + nz * spec.halfWidth * 0.86;
      const tile = world.tile(Math.floor(x), Math.floor(z));
      if (!tile.water) return;
      const spread = (0.43 + strength * 0.35) * Math.sqrt(spec.halfWidth);
      const edge = world.tile(Math.floor(x + nx * spread), Math.floor(z + nz * spread));
      trail.push({ clock, x, y: tile.h, z, dx, dz, nx, nz, strength,
        spread: edge.water && Math.abs(edge.h - tile.h) < 0.1 ? spread : 0,
        ripple: Math.sin(clock * 51 + side * 3),
      });
    });
  }

  vertex(x, y, z, alpha) {
    this.position.setXYZ(this.vertices, x, y, z);
    this.color.setW(this.vertices++, alpha);
  }

  update(clock) {
    this.vertices = 0;
    for (const trail of this.trails) {
      while (trail.length && clock - trail[0].clock >= LIFETIME) trail.shift();
      let previous = null;
      for (const sample of trail) {
        const { dx, dz, nx, nz, strength, ripple } = sample;
        const seconds = clock - sample.clock;
        const age = seconds / LIFETIME;
        const fade = (1 - age) ** 1.5 * Math.min(1, strength * 1.7);
        const outward = sample.spread * age * (1 + ripple * 0.11);
        const x = sample.x + nx * outward, z = sample.z + nz * outward;
        const y = sample.y + 0.035;
        const width = (0.05 + strength * 0.042) * (1 - age * 0.65);
        const alpha = fade * (0.54 + ripple * 0.14);
        if (previous && sample.clock - previous.clock < 0.16 &&
            dx * previous.dx + dz * previous.dz > 0.2 && Math.abs(y - previous.y) < 0.1) {
          const p = previous;
          this.vertex(p.x - p.wx, p.y, p.z - p.wz, p.alpha);
          this.vertex(p.x + p.wx, p.y, p.z + p.wz, p.alpha);
          this.vertex(x - nx * width, y, z - nz * width, alpha);
          this.vertex(x + nx * width, y, z + nz * width, alpha);
        }
        previous = { clock: sample.clock, x, y, z, dx, dz, wx: nx * width, wz: nz * width, alpha };

        if (ripple > -0.25) {
          const reach = sample.spread * (0.12 + ripple * 0.12);
          const fx = x + nx * reach, fz = z + nz * reach;
          const size = (0.075 + ripple * 0.05) * (0.8 + strength * 0.45);
          this.vertex(fx - dx * size, y, fz - dz * size, fade * 0.46);
          this.vertex(fx + nx * size, y, fz + nz * size, fade * 0.65);
          this.vertex(fx - nx * size, y, fz - nz * size, fade * 0.42);
          this.vertex(fx + dx * size, y, fz + dz * size, fade * 0.52);
        }

        const splash = seconds / 0.26;
        if (splash < 1 && ripple > 0.1) {
          const drift = sample.spread * (0.22 + splash * 0.65);
          const sx = sample.x + nx * drift, sz = sample.z + nz * drift;
          const sy = y + (0.19 + strength * 0.25) * 4 * splash * (1 - splash);
          const size = (0.095 + strength * 0.075) * (1 - splash * 0.75);
          const opacity = fade * (1 - splash) * 0.96;
          this.vertex(sx - dx * size, sy, sz - dz * size, opacity);
          this.vertex(sx + nx * size, sy + size, sz + nz * size, opacity);
          this.vertex(sx - nx * size, sy + size, sz - nz * size, opacity);
          this.vertex(sx + dx * size, sy + size * 2, sz + dz * size, opacity);
        }
      }
    }
    this.mesh.visible = this.vertices > 0;
    this.mesh.geometry.setDrawRange(0, this.vertices / 4 * 6);
    if (!this.mesh.visible) return;
    this.position.needsUpdate = true;
    this.color.needsUpdate = true;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
