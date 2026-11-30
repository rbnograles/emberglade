// What active skills look like: bolts in flight, rings that spread from a burst, the ground glowing
// where a zone will strike, meteors and stars falling, lightning, and an aura while a buff or ward
// lasts. Everything here only reads the game (game.actives) and its events.
import * as THREE from 'three';
import { NODE, branchOf } from '../game/skilltree.js';
import { Sparks } from './effects.js';

const LOOKS = {
  fire: 0xff6a1a, meteor: 0xff5a1a, meteor_call: 0xff5a1a, frost: 0x9fe0ff, still: 0xd8d0ff, arrows: 0xf0dca8, arrow: 0xfff0c0,
  stars: 0xfff2a8, phoenix: 0xffa040, lightning: 0xbfe4ff, thunder: 0x6ecbff, decree: 0xf6c8ff,
  arcane: 0xb37aff, haki: 0xd92b4b, crush: 0x7c4dff,
  s_slash: 0xf2c94c, ss_nova: 0xff7a3a, sss_judgment: 0xff3a6a,
};
const AURAS = {
  iron_skin: 0xb8c4d0, wind_walk: 0x8fe8ff, unbreakable: 0xffffff, expose_weakness: 0xc890ff, slayers_oath: 0xff5a3a,
  avatar: 0xffd24a, rally: 0x8be06a, bulwark: 0x7fb8ff, phoenix_heart: 0xff9a3a, ex_form: 0xf4d8ff,
  armament_haki: 0x9b2c5e,
};
const colourOf = (look, id) => LOOKS[look] ?? LOOKS[id] ?? (NODE[id] ? Number('0x' + branchOf(NODE[id]).colour.slice(1)) : 0xffffff);

const ringGeometry = new THREE.RingGeometry(0.86, 1, 48);
ringGeometry.rotateX(-Math.PI / 2);
const ballGeometry = new THREE.SphereGeometry(0.28, 12, 8);
const dartGeometry = new THREE.BoxGeometry(0.08, 0.08, 1.1);
const glow = (hex, opacity = 0.85) => new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, fog: false });

export class SkillFx {
  constructor(scene, game) {
    this.scene = scene;
    this.game = game;
    this.sparks = new Sparks(scene, 260);
    this.rings = []; // spreading rings: { mesh, life, span, size }
    this.bolts = new Map(); // skill shot -> its mesh
    this.marks = new Map(); // zone -> its ring on the ground (and a falling meteor)
    this.flashes = []; // lightning: { line, life }
    this.aura = new THREE.Mesh(ringGeometry, glow(0xffffff, 0.6));
    this.aura.visible = false;
    this.aura.renderOrder = 5;
    scene.add(this.aura);
    this.auraWard = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), glow(0x7fb8ff, 0.16));
    this.auraWard.visible = false;
    scene.add(this.auraWard);
    game.on((type, data) => this.event(type, data));
  }

  y(x, z) { return this.game.ground(x, z); }

  ring(x, z, r, hex, life = 0.45, y = null) {
    const mesh = new THREE.Mesh(ringGeometry, glow(hex));
    mesh.position.set(x, (y ?? this.y(x, z)) + 0.12, z);
    mesh.renderOrder = 5;
    this.scene.add(mesh);
    this.rings.push({ mesh, life, span: life, size: Math.max(0.6, r) });
  }

  event(type, d) {
    const g = this.game, p = g.player, s = this.sparks;
    if (type === 'skill') {
      const hex = colourOf(d.look, d.id), y = (p.y ?? this.y(p.x, p.z));
      if (d.kind === 'burst') {
        this.ring(p.x, p.z, d.r, hex, 0.5, y);
        if (d.look === 'haki') {
          this.ring(p.x, p.z, d.r * 0.65, 0x2a0814, 0.4, y);
          this.ring(p.x, p.z, d.r * 1.1, 0xffd24a, 0.35, y);
        }
        for (let i = 0; i < 26; i++) {
          const a = (i / 26) * Math.PI * 2;
          s.one(i % 2 ? 'swirl' : 'square', p.x + Math.cos(a) * 0.6, y + 0.5, p.z + Math.sin(a) * 0.6, hex, { vx: Math.cos(a) * d.r * 2.4, vy: 1.2, vz: Math.sin(a) * d.r * 2.4, life: 0.45, size: 0.3, spin: 6 });
        }
      } else if (d.kind === 'heal' || d.kind === 'phoenix') s.rise(p.x, y + 0.1, p.z, hex, 24, 0.9, 3);
      else if (d.kind === 'buff' || d.kind === 'ward') {
        s.rise(p.x, y + 0.1, p.z, AURAS[d.id] ?? hex, 18, 1.1, 2.6);
        this.ring(p.x, p.z, 1.6, AURAS[d.id] ?? hex, 0.5, y);
      } else if (d.kind === 'dash' || d.kind === 'blink') s.burst(p.x, y + 0.8, p.z, hex, 14, 2.6);
      else if (d.kind === 'mark') s.burst(d.tx, this.y(d.tx, d.tz) + 1.5, d.tz, 0xff5a3a, 12, 1.8);
      else if (d.kind === 'strike') {
        const tx = p.x + (d.tx - p.x) * 0.25, tz = p.z + (d.tz - p.z) * 0.25;
        s.burst(tx, y + 1, tz, hex ?? 0xffe08a, 26, 5);
        this.ring(tx, tz, 2.2, hex ?? 0xffe08a, 0.35, y);
      }
    } else if (type === 'skillburst') {
      const hex = colourOf(d.look), y = this.y(d.x, d.z);
      this.ring(d.x, d.z, d.r, hex, 0.4);
      s.burst(d.x, y + 0.5, d.z, hex, Math.min(28, 8 + d.r * 4), 2 + d.r);
      if (d.look === 'meteor') for (let i = 0; i < 10; i++) s.one('swirl', d.x + (Math.random() - 0.5) * d.r, y + 0.3, d.z + (Math.random() - 0.5) * d.r, 0x5a4a44, { vy: 1 + Math.random() * 2, life: 1.4, size: 0.8, spin: 1 });
    } else if (type === 'lightning') {
      const pts = d.path.map((q, i) => new THREE.Vector3(q.x, Number.isFinite(q.y) ? q.y : this.y(q.x, q.z) + (i ? 1 : 1.4), q.z));
      // a jagged line between each pair of points
      const jag = [];
      for (let i = 0; i < pts.length - 1; i++) {
        for (let k = 0; k < 4; k++) {
          const t = k / 4, v = pts[i].clone().lerp(pts[i + 1], t);
          if (k) v.add(new THREE.Vector3((Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6));
          jag.push(v);
        }
      }
      jag.push(pts[pts.length - 1]);
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(jag), new THREE.LineBasicMaterial({ color: LOOKS.lightning, transparent: true, fog: false }));
      line.renderOrder = 6;
      this.scene.add(line);
      this.flashes.push({ line, life: 0.3 });
      for (const q of pts.slice(1)) s.burst(q.x, q.y, q.z, LOOKS.lightning, 6, 2);
    } else if (type === 'dodge') s.burst(p.x, (p.y ?? 0) + 1, p.z, 0xffffff, 6, 1.6);
    else if (type === 'hit' && data_crit(d)) s.burst(d.at.x, d.at.y, d.at.z, 0xffd24a, 10, 3.2);
  }

  update(dt, clock) {
    const g = this.game, act = g.actives, p = g.player;
    this.sparks.update(dt);
    for (const r of [...this.rings]) {
      r.life -= dt;
      const k = 1 - r.life / r.span;
      r.mesh.scale.setScalar(r.size * (0.25 + 0.75 * k));
      r.mesh.material.opacity = 0.85 * (1 - k);
      if (r.life <= 0) {
        this.scene.remove(r.mesh);
        r.mesh.material.dispose();
        this.rings.splice(this.rings.indexOf(r), 1);
      }
    }
    for (const f of [...this.flashes]) {
      f.life -= dt;
      f.line.material.opacity = Math.max(0, f.life / 0.3) * (0.6 + Math.random() * 0.4);
      if (f.life <= 0) {
        this.scene.remove(f.line);
        f.line.geometry.dispose();
        f.line.material.dispose();
        this.flashes.splice(this.flashes.indexOf(f), 1);
      }
    }
    // bolts in flight
    for (const [shot, mesh] of this.bolts) if (!act.shots.includes(shot)) {
      this.scene.remove(mesh);
      mesh.material.dispose();
      this.bolts.delete(shot);
    }
    for (const shot of act.shots) {
      let mesh = this.bolts.get(shot);
      const hex = colourOf(shot.look, shot.id);
      if (!mesh) {
        mesh = new THREE.Mesh(shot.look === 'arrow' ? dartGeometry : ballGeometry, glow(hex, 0.95));
        mesh.renderOrder = 6;
        this.scene.add(mesh);
        this.bolts.set(shot, mesh);
      }
      mesh.position.set(shot.x, shot.y, shot.z);
      mesh.rotation.y = Math.atan2(shot.vx, shot.vz);
      if (shot.look !== 'arrow') mesh.scale.setScalar(1 + Math.sin(clock * 30) * 0.15);
      this.sparks.one('swirl', shot.x, shot.y, shot.z, hex, { vy: 0.4, life: 0.35, size: 0.26, spin: 4 });
    }
    // zones: a ring where they strike, and what falls into them
    for (const [zone, m] of this.marks) if (!act.zones.includes(zone)) {
      this.scene.remove(m.ring);
      m.ring.material.dispose();
      if (m.rock) {
        this.scene.remove(m.rock);
        m.rock.material.dispose();
      }
      this.marks.delete(zone);
    }
    for (const zone of act.zones) {
      const hex = colourOf(zone.look, zone.id);
      let m = this.marks.get(zone);
      if (!m) {
        m = { ring: new THREE.Mesh(ringGeometry, glow(hex, 0.5)) };
        m.ring.renderOrder = 5;
        this.scene.add(m.ring);
        if (zone.look === 'meteor') {
          m.rock = new THREE.Mesh(new THREE.SphereGeometry(0.9, 14, 10), glow(0xff7a2a, 1));
          this.scene.add(m.rock);
        }
        this.marks.set(zone, m);
      }
      const y = zone.self ? (p.y ?? this.y(p.x, p.z)) : this.y(zone.x, zone.z);
      m.ring.position.set(zone.x, y + 0.12, zone.z);
      const visR = zone.look === 'haki' ? Math.min(zone.r, 18) : zone.r;
      m.ring.scale.setScalar(visR * (0.94 + Math.sin(clock * 6) * 0.06));
      m.ring.material.opacity = 0.35 + Math.sin(clock * 8) * 0.15;
      if (m.rock) {
        const h = Math.max(0, zone.wait) * 22;
        m.rock.position.set(zone.x + h * 0.25, y + 0.8 + h, zone.z);
        this.sparks.one('swirl', m.rock.position.x, m.rock.position.y, m.rock.position.z, 0xff9a3a, { vy: 1.5, life: 0.5, size: 0.6, spin: 3 });
      }
      if (zone.look === 'arrows' && Math.random() < 0.8) {
        const a = Math.random() * Math.PI * 2, r = Math.random() * zone.r;
        this.sparks.one('square', zone.x + Math.cos(a) * r, y + 5, zone.z + Math.sin(a) * r, hex, { vy: -18, life: 0.28, size: 0.12 });
      }
      if (zone.look === 'stars' && Math.random() < 0.6) {
        const a = Math.random() * Math.PI * 2, r = Math.random() * zone.r;
        this.sparks.one('swirl', zone.x + Math.cos(a) * r, y + 9, zone.z + Math.sin(a) * r, hex, { vy: -22, life: 0.4, size: 0.45, spin: 8 });
      }
      if (zone.look === 'meteor_call' && Math.random() < 0.65) {
        const a = Math.random() * Math.PI * 2, r = Math.random() * zone.r * 0.75;
        this.sparks.one('swirl', zone.x + Math.cos(a) * r + 2.5, y + 11, zone.z + Math.sin(a) * r, 0xff7a2a, { vx: -4.5, vy: -20, life: 0.55, size: 0.65, spin: 6 });
      }
      if (zone.look === 'thunder' && Math.random() < 0.5) {
        const a = Math.random() * Math.PI * 2, r = Math.random() * zone.r;
        this.sparks.one('square', zone.x + Math.cos(a) * r, y + 0.4, zone.z + Math.sin(a) * r, 0x6ecbff, { vy: 2.5, life: 0.25, size: 0.2 });
      }
      if (zone.look === 'haki' && Math.random() < 0.75) {
        const a = Math.random() * Math.PI * 2, r = 1 + Math.random() * 4;
        this.sparks.one('swirl', zone.x + Math.cos(a) * r, y + 0.6, zone.z + Math.sin(a) * r, Math.random() < 0.3 ? 0xffd24a : 0xd92b4b, { vx: Math.cos(a) * 6, vy: 1.5, vz: Math.sin(a) * 6, life: 0.4, size: 0.35, spin: 8 });
      }
      if (zone.look === 'sss_judgment' && Math.random() < 0.65) {
        const a = Math.random() * Math.PI * 2, r = Math.random() * zone.r;
        this.sparks.one('swirl', zone.x + Math.cos(a) * r, y + 12, zone.z + Math.sin(a) * r, 0xff3a6a, { vy: -24, life: 0.4, size: 0.5, spin: 10 });
      }
    }
    // an aura round the character while a buff or ward lasts
    const buff = act.buffs[act.buffs.length - 1], py = p.y ?? this.y(p.x, p.z);
    const auraHex = buff ? AURAS[buff.id] : act.phoenix ? AURAS.phoenix_heart : null;
    this.aura.visible = !!auraHex;
    if (auraHex) {
      this.aura.material.color.setHex(auraHex);
      this.aura.position.set(p.x, py + 0.1, p.z);
      this.aura.scale.setScalar(1.1 + Math.sin(clock * 5) * 0.08);
      this.aura.rotation.y = clock;
      if (Math.random() < dt * 14) this.sparks.mote(p.x, py + 0.2, p.z, auraHex, 0.6);
    }
    this.auraWard.visible = !!act.ward;
    if (act.ward) this.auraWard.position.set(p.x, py + 1, p.z), this.auraWard.scale.setScalar(1.3);
    if (act.dash) this.sparks.one('swirl', p.x, py + 0.8, p.z, 0xffffff, { life: 0.3, size: 0.35, spin: 3 });
  }
}

const data_crit = (d) => !!d?.crit && !!d.at;
