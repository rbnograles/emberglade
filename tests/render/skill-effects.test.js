import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Game } from '../../src/game/simulation/game.js';
import { ACTIVES, RANK_ARTS, EX_ARTS, NODE } from '../../src/game/progression/skilltree.js';
import { FX_VARIANTS, programKey } from '../../src/render/effects/fx-programs.js';
import { SkillFx } from '../../src/render/effects/skillfx.js';

// Every active on the skill bar draws its own effect from what the game tells the view. These cover the
// events that carry it (where a strike lands, where a blink began), and that every skill's effect runs
// in a real game, uses only pre-warmed shader programs, and leaves nothing behind once it is over.

// The sparks load two little textures; here an image that never arrives is enough (as in ui.test.js).
globalThis.document ??= { createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {}, setAttribute() {} }) };

const newGame = () => {
  const g = new Game({ seed: 1 });
  g.spawnTimer = g.golemTimer = g.wanderTimer = g.seaTimer = Infinity;
  g.progress.level = 900;
  for (let i = 0; i < 140; i++) g.raiseStat('spirit'); // enough mana for the EX arts (220)
  g.player.mana = g.maxMana;
  return g;
};
// quest arts come with their questline, rank arts with the guild's rank; the rest are learned
const learn = (g, id) => {
  if (NODE[id].questArt) g.progress.questArts.add(id);
  else if (NODE[id].granted) g.guild.rank = 'EX';
  else g.progress.ranks.set(id, 1);
};
const ready = (g) => {
  g.player.mana = g.maxMana;
  g.actives.cool = {};
};
const run = (g, seconds, fx = null, dt = 0.05, each = null) => {
  for (let t = 0; t < seconds; t += dt) {
    g.player.hunger = g.player.thirst = 10;
    g.player.hp = g.maxHealth ?? g.player.hp;
    g.tick(dt);
    fx?.update(dt, t);
    each?.();
  }
};
const foe = (g, ox, oz, kind = 'brute') => {
  const e = g.spawnEnemy(g.player.x + ox, g.player.z + oz, kind);
  e.hp = e.maxHp = 1e6;
  return e;
};
const listen = (g, type) => {
  const seen = [];
  g.on((t, d) => t === type && seen.push(d));
  return seen;
};

describe('skill effect events', () => {
  it('a strike says where the blow landed: on the creature struck, with its height', () => {
    const g = newGame();
    learn(g, 'titan_breaker');
    const e = foe(g, 2.5, 0);
    const strikes = listen(g, 'skillstrike');
    expect(g.actives.cast('titan_breaker', { x: e.x, z: e.z })).toBe(true);
    expect(strikes).toHaveLength(1);
    const s = strikes[0];
    expect(s.id).toBe('titan_breaker');
    expect(s.tx).toBeCloseTo(e.x, 5);
    expect(s.tz).toBeCloseTo(e.z, 5);
    expect(Number.isFinite(s.ty)).toBe(true);
    expect(s.h).toBeGreaterThan(0);
    expect(Math.hypot(s.dx, s.dz)).toBeCloseTo(1, 5);
  });

  it('a skill that moves the caster says where they stood before it', () => {
    const g = newGame();
    learn(g, 'blink');
    const p = g.player, x0 = p.x, z0 = p.z;
    const casts = listen(g, 'skill');
    expect(g.actives.cast('blink', { x: x0 + 8, z: z0 })).toBe(true);
    const c = casts.find((d) => d.id === 'blink');
    expect(c.fx).toBe(x0);
    expect(c.fz).toBe(z0);
    expect(Number.isFinite(c.fy)).toBe(true);
    expect(Math.hypot(c.x - x0, c.z - z0)).toBeGreaterThan(1); // it lands somewhere else
  });

  it('Celestial judgment lands its sword where it is aimed, and the sword\'s aura pulses there', () => {
    const g = newGame();
    learn(g, 'sss_star_judgment');
    const e = foe(g, 6, 0);
    const rites = listen(g, 'rite'), bursts = listen(g, 'skillburst');
    const ax = e.x, az = e.z;
    expect(g.actives.cast('sss_star_judgment', { x: e.x, z: e.z })).toBe(true);
    run(g, 4);
    const land = rites.find((d) => d.phase === 'land');
    expect(Math.hypot(land.tx - ax, land.tz - az)).toBeLessThan(0.5);
    expect(Number.isFinite(land.ty)).toBe(true);
    const pulses = bursts.filter((d) => d.look === 'sss_judgment');
    expect(pulses.length).toBeGreaterThan(0);
    for (const h of pulses) expect(Math.hypot(h.x - land.tx, h.z - land.tz)).toBeLessThan(0.01);
  });

  it('a blast that drags creatures in is marked as a pull', () => {
    const g = newGame();
    learn(g, 'gravity_crush');
    const e = foe(g, 6, 0);
    const bursts = listen(g, 'skillburst');
    expect(g.actives.cast('gravity_crush', { x: e.x, z: e.z })).toBe(true);
    run(g, 6);
    expect(bursts.some((d) => d.pull && d.look === 'crush')).toBe(true);
  });

  it('a ward tells the view how much it soaked, and when it broke', () => {
    const g = newGame();
    learn(g, 'bulwark');
    expect(g.actives.cast('bulwark', {})).toBe(true);
    const soaks = listen(g, 'wardsoak');
    const left = g.actives.ward.left;
    expect(g.actives.soak(1)).toBe(0);
    expect(soaks.at(-1)).toEqual({ taken: 1, broke: false });
    g.actives.soak(left * 10);
    expect(soaks.at(-1).broke).toBe(true);
    expect(soaks.at(-1).taken).toBeCloseTo(left - 1, 5);
  });
});

describe('soft effect sprites', () => {
  const stub = () => ({
    on: () => {}, topAt: () => 0, ground: () => 0, player: { x: 0, z: 0, y: 0 }, arrows: [], quakes: [],
    actives: { shots: [], zones: [], buffs: [], ward: null, dash: null, phoenix: null },
  });

  it('plays the frames of a sheet in order over its life, then is gone', () => {
    const scene = new THREE.Scene(), fx = new SkillFx(scene, stub());
    const before = scene.children.length;
    const pf = fx.sprite('puff', 0, 1, 0, { life: 1 });
    const frames = [];
    for (let t = 0; t < 0.99; t += 0.1) {
      frames.push([pf.map.offset.x, pf.map.offset.y].join());
      fx.update(0.1, t);
    }
    expect(new Set(frames).size).toBeGreaterThan(5); // the frames move on
    expect(frames[0]).toBe([0, 0.8].join()); // the first frame is the sheet's top left
    fx.update(0.1, 1);
    expect(fx.puffs).toHaveLength(0);
    expect(scene.children.length).toBe(before);
  });

  it('keeps no more than its share alive, dropping the oldest first', () => {
    const fx = new SkillFx(new THREE.Scene(), stub());
    fx.setEffects(0.35);
    const first = fx.sprite('glow', 0, 0, 0, { life: 10 });
    for (let i = 0; i < fx.maxPuffs + 3; i++) fx.sprite('glow', 0, 0, 0, { life: 10 });
    expect(fx.puffs).toHaveLength(fx.maxPuffs);
    expect(fx.puffs.includes(first)).toBe(false);
    expect(fx.fx).toHaveLength(0); // the passing effects' cap is left alone
  });

  it('adds a crisp sword sheet and a Foundry rune without changing the comfort setting', () => {
    const fx = new SkillFx(new THREE.Scene(), stub());
    fx.reduceFlash = true;
    const cast = { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, dx: 1, dz: 0, r: 0 };
    fx.event('skill', { ...cast, id: 'titan_breaker', kind: 'strike', look: 'titan_breaker' });
    fx.event('skill', { ...cast, id: 'fireball', kind: 'bolt', look: 'fire' });
    const [slash, rune] = fx.puffs.filter((puff) => puff.sheet?.pixel);
    expect(slash.m.name).toBe('pixel-swing');
    expect(rune.m.name).toBe('fire-cast');
    expect(slash.map.magFilter).toBe(THREE.NearestFilter);
    expect(rune.mat.blending).toBe(THREE.NormalBlending);
    expect(rune.opacity).toBeLessThan(0.6);
  });

  it('starts ranged impact sheets at the projectile contact point', () => {
    const fx = new SkillFx(new THREE.Scene(), stub());
    fx.event('magicimpact', { id: 'fireball', look: 'fire', x: 3, y: 1, z: 4 });
    fx.event('magicimpact', { id: 'piercing_shot', look: 'arrow', x: 6, y: 2, z: 8 });
    const impacts = fx.puffs.filter((puff) => puff.sheet?.pixel);
    expect(impacts.map(({ m, x, y, z }) => [m.name, x, y, z])).toEqual([
      ['fireball-impact', 3, 1, 4],
      ['arrow-impact', 6, 2, 8],
    ]);
    expect(impacts.map(({ map }) => map.offset.x)).toEqual([4 / 8, 3 / 8]);
  });

  it('puts the Hunter’s Mark sprite on the marked creature, away from the cursor', () => {
    const game = stub();
    game.enemies = [{ x: 4, y: 3, z: 6, kind: 'brute', mark: { t: 10 } }];
    const fx = new SkillFx(new THREE.Scene(), game);
    fx.event('skill', { id: 'hunters_mark', kind: 'mark', tx: 10, tz: 10 });
    const mark = fx.puffs.find((puff) => puff.m.name === 'target-mark');
    expect([mark.x, mark.z]).toEqual([4, 6]);
    expect(mark.y).toBeGreaterThan(3);
  });
});

describe('every active skill draws its effect', () => {
  it('casts each one in a live game: no errors, warmed programs only, and nothing left once over', () => {
    const g = newGame();
    const scene = new THREE.Scene();
    const fx = new SkillFx(scene, g);
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 500);
    fx.camera = camera;
    const follow = () => {
      const p = g.player;
      camera.position.set(p.x, p.y + 4, p.z - 9); // close behind the player, as in the game
      camera.lookAt(p.x, p.y + 1.5, p.z);
    };
    // only what the effects make counts: the sparks' sprites and the kept aura were there before any cast
    const before = new Set();
    scene.traverse((o) => before.add(o));
    const keys = new Set(FX_VARIANTS.map(programKey));
    const bad = new Map();
    let peak = 0;
    const check = () => {
      follow();
      let n = 0;
      scene.traverse((o) => {
        if (before.has(o) || o.isSprite) return;
        n++;
        for (const m of [].concat(o.material ?? [])) {
          const k = programKey(m);
          if (!keys.has(k)) bad.set(k, (bad.get(k) ?? 0) + 1);
        }
      });
      peak = Math.max(peak, n);
    };

    const ids = [...ACTIVES, ...RANK_ARTS, ...EX_ARTS].filter((n) => n.active).map((n) => n.id);
    expect(ids.length).toBeGreaterThan(40);
    g.inv.slots[0] = { id: 'hunting_bow', n: 1, d: 150 };
    g.inv.slots[1] = { id: 'arrow', n: 99 };
    const refused = [];
    const missingPixels = [];
    for (const id of ids) {
      learn(g, id);
      ready(g);
      g.selected = NODE[id].active.kind === 'volley' || NODE[id].active.bow ? 0 : 2;
      const near = g.enemies.filter((e) => Math.hypot(e.x - g.player.x, e.z - g.player.z) < 12);
      for (let i = near.length; i < 3; i++) foe(g, 5 + i * 1.5, i - 1);
      // a strike reaches only what stands within arm's length
      const t = NODE[id].active.kind === 'strike' ? foe(g, 2.2, 0) : g.enemies.find((e) => Math.hypot(e.x - g.player.x, e.z - g.player.z) < 12) ?? { x: g.player.x + 6, z: g.player.z };
      follow();
      const why = g.actives.blocker(id);
      const previous = new Set(fx.puffs);
      if (!g.actives.cast(id, { x: t.x, z: t.z, y: t.y })) refused.push(`${id}: ${why || 'no target'}`);
      if (!fx.puffs.some((puff) => puff.sheet?.pixel && !previous.has(puff))) missingPixels.push(id);
      if (NODE[id].active.kind === 'hero_descent') {
        run(g, 1.2, fx, 0.05, check);
        g.actives.cast(id, { x: t.x, z: t.z }); // confirm the plunge from the hover
      }
      run(g, 2.5, fx, 0.05, check);
      for (let i = 0; i < 30 && (g.actives.meteor || g.actives.rite); i++) run(g, 0.5, fx, 0.05, check); // a cast that holds the caster (Starfall, the rites) plays out
    }
    expect(refused).toEqual([]);
    expect(missingPixels).toEqual([]);
    expect([...bad.entries()]).toEqual([]);
    expect(peak).toBeGreaterThan(50); // the effects were really there

    // a hit or two on a ward while it lasts, then everything runs out
    for (const e of [...g.enemies]) g.removeEnemy(e);
    g.actives.soak(1);
    g.actives.buffs.length = 0;
    g.actives.ward = null;
    run(g, 40, fx, 0.1, check);
    expect(g.actives.zones).toHaveLength(0);
    expect(fx.fx).toHaveLength(0);
    expect(fx.zaps).toHaveLength(0);
    expect(fx.puffs).toHaveLength(0);
    const left = [];
    scene.traverse((o) => !before.has(o) && left.push(o.type + (o.name ? ':' + o.name : '')));
    expect(left).toEqual([]);
  });
});
