import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { ITEMS } from '../../src/game/equipment/items.js';
import { RECIPES, matchRecipe, layout } from '../../src/game/equipment/crafting.js';
import { fits } from '../../src/game/equipment/enhance.js';
import { ROLES, GUARD } from '../../src/game/settlements/villagers.js';
import { KEEPERS } from '../../src/game/settlements/keepers.js';
import {
  shotPower, readyTime, launchVelocity, velocityAlong, fly, nextArrowSlot, arrowCount, arrowBonus,
  bodyOnRay, assistTarget, leadAimPoint, staffTarget, inBody, chestOf, STUCK_SECONDS, ARROW_LIFE,
} from '../../src/game/combat/archery.js';

const newGame = () => new Game({ seed: 1 });
const recipeFor = (id) => RECIPES.find((r) => r.out === id);
const hold = (g, id, extra = {}) => {
  g.inv.slots[0] = { id, n: 1, ...extra };
  g.selected = 0;
};
const flyFor = (g, seconds) => { for (let i = 0; i < seconds * 60; i++) g.updateArrows(1 / 60); };

// A flat, empty strip of land `len` tiles long and three wide, near the start; returns its corner.
function strip(g, len = 16) {
  for (let r = 2; r < 200; r++) {
    for (let z = -r; z <= r; z++) {
      for (let x = -r; x <= r; x++) {
        if (Math.max(Math.abs(x), Math.abs(z)) !== r) continue;
        const h = g.gen.tile(x, z).h;
        let ok = true;
        for (let dz = 0; dz < 3 && ok; dz++) {
          for (let dx = 0; dx < len && ok; dx++) {
            const t = g.gen.tile(x + dx, z + dz);
            ok = !t.water && !t.lava && !t.slabs && !t.hollows && t.h === h && !g.world.get(x + dx, z + dz);
          }
        }
        if (ok) return [x, z];
      }
    }
  }
  throw new Error('no strip');
}

// A game with the player at the west end of an empty strip, no animals about, a bow in hand and
// arrows in the pack. Returns the game and the strip's corner.
function range(bow = 'hunting_bow', arrows = [['arrow', 10]]) {
  const g = newGame();
  const [x, z] = strip(g);
  g.wildlife.list.length = 0;
  Object.assign(g.player, { x: x + 0.5, z: z + 1.5, y: g.ground(x + 0.5, z + 1.5), vy: 0, riding: null });
  g.inv.slots.fill(null);
  hold(g, bow);
  arrows.forEach(([id, n], i) => (g.inv.slots[3 + i] = { id, n }));
  return { g, x, z, h: g.gen.tile(x, z).h };
}

describe('bows, the crossbow and arrows', () => {
  it('defines three ranged weapons and four kinds of arrow', () => {
    for (const id of ['hunting_bow', 'longbow', 'crossbow']) {
      expect(ITEMS[id].ranged.damage, id).toBeGreaterThan(0);
      expect(ITEMS[id].uses, id).toBeGreaterThan(0);
      expect(ITEMS[id].stack).toBe(1);
    }
    expect(ITEMS.hunting_bow.ranged.damage).toBeLessThan(ITEMS.longbow.ranged.damage);
    expect(ITEMS.longbow.ranged.damage).toBeLessThan(ITEMS.crossbow.ranged.damage);
    expect(ITEMS.crossbow.ranged.reload).toBeGreaterThan(0);
    expect(ITEMS.hunting_bow.ranged.draw).toBeLessThan(ITEMS.longbow.ranged.draw);
    expect(['arrow', 'fire_arrow', 'frost_arrow', 'venom_arrow'].map((id) => ITEMS[id].edge ?? null)).toEqual([null, 'ember', 'frost', 'venom']);
    expect(arrowBonus('fire_arrow')).toBe(2);
    expect(arrowBonus('arrow')).toBe(0);
  });

  it('makes arrows by hand, and bows and the special arrows at a workbench', () => {
    const arrow = recipeFor('arrow');
    expect(arrow.n).toBe(4);
    expect(matchRecipe(layout(arrow), new Set())).toBe(arrow);
    for (const id of ['hunting_bow', 'longbow', 'crossbow', 'fire_arrow', 'frost_arrow', 'venom_arrow']) {
      const r = recipeFor(id);
      expect(r.station, id).toBe('workbench');
      expect(matchRecipe(layout(r), new Set(['workbench'])), id).toBe(r);
      expect(matchRecipe(layout(r), new Set()), id).toBeNull();
    }
    expect(recipeFor('crossbow').pattern.join('')).toContain('S'); // a silver bar: found 12 tiles down
    expect(recipeFor('fire_arrow').n).toBe(4);
  });

  it('takes feather balance and a golem core, but not an edge: the arrow carries that', () => {
    for (const id of ['hunting_bow', 'longbow', 'crossbow']) {
      expect(fits('swift', ITEMS[id]), id).toBe(true);
      expect(fits('lasting', ITEMS[id]), id).toBe(true);
      expect(fits('venom', ITEMS[id]), id).toBe(false);
    }
    expect(readyTime({ id: 'hunting_bow' })).toBeCloseTo(0.8);
    expect(readyTime({ id: 'hunting_bow', e: 'swift' })).toBeCloseTo(0.8 * 2 / 3);
    expect(readyTime({ id: 'crossbow' })).toBeCloseTo(1.3);
    expect(readyTime({ id: 'iron_sword' })).toBe(0);
  });

  it('is sold by hunters and the castle quartermaster', () => {
    const sells = (list, id) => list.some(([item]) => item === id);
    expect(sells(ROLES.hunter.sells, 'arrow')).toBe(true);
    expect(sells(ROLES.hunter.sells, 'hunting_bow')).toBe(true);
    expect(sells(GUARD.sells, 'arrow')).toBe(true);
    expect(sells(GUARD.sells, 'longbow')).toBe(true);
    expect(Object.values(ROLES).some((r) => sells(r.sells, 'crossbow')) || sells(GUARD.sells, 'crossbow')).toBe(false);
  });

  it('shoots harder and faster the further a bow is drawn; the crossbow always at full strength', () => {
    const bow = ITEMS.hunting_bow.ranged, cross = ITEMS.crossbow.ranged;
    expect(shotPower(bow, 0)).toEqual({ damage: 1, speed: 8 });
    expect(shotPower(bow, 1)).toEqual({ damage: 4, speed: 20 });
    expect(shotPower(bow, 3)).toEqual(shotPower(bow, 1));
    expect(shotPower(bow, 0.5).damage).toBeCloseTo(2.5);
    expect(shotPower(cross, 0)).toEqual(shotPower(cross, 1));
  });

  it('launches an arrow on an arc that lands where it is aimed, and a weak one falls short', () => {
    const closest = (from, to, speed) => {
      const a = { ...from, ...launchVelocity(from, to, speed), life: 10 };
      let best = Infinity;
      fly(a, 6, (p) => {
        best = Math.min(best, Math.hypot(p.x - to.x, p.y - to.y, p.z - to.z));
        return p.y < to.y - 3 ? 'done' : null;
      });
      return best;
    };
    const from = { x: 0, y: 1.3, z: 0 };
    expect(closest(from, { x: 15, y: 0, z: 4 }, 20)).toBeLessThan(0.3);
    expect(closest(from, { x: -6, y: 3, z: 9 }, 28)).toBeLessThan(0.3); // up a slope
    expect(closest(from, { x: 0, y: 0, z: 2 }, 34)).toBeLessThan(0.3); // at the feet
    expect(closest(from, { x: 40, y: 0, z: 0 }, 8)).toBeGreaterThan(20); // a tap does not carry far
    const up = velocityAlong({ x: 0, y: 2, z: 0 }, 10);
    expect(up).toEqual({ vx: 0, vy: 10, vz: 0 });
  });

  it('shoots the first arrows in the inventory, hotbar first', () => {
    const slots = [{ id: 'longbow', n: 1 }, null, { id: 'fire_arrow', n: 3 }, { id: 'arrow', n: 9 }, null];
    expect(nextArrowSlot(slots)).toBe(2);
    expect(arrowCount(slots)).toBe(12);
    expect(nextArrowSlot([{ id: 'stone', n: 4 }, null])).toBe(-1);
  });

  it('aims at what the cursor is on, and for touch at the nearest creature ahead', () => {
    const near = { x: 5, y: 0, z: 0, r: 0.45, h: 0.8 }, far = { x: 12, y: 0, z: 0.5, r: 0.45, h: 0.8 };
    const animal = { x: 2, y: 0, z: 0.2, r: 0.4, h: 1, animal: true };
    // a camera behind and above, looking down the line
    const origin = { x: -6, y: 6, z: 0 };
    const at = (b) => ({ x: chestOf(b).x - origin.x, y: chestOf(b).y - origin.y, z: chestOf(b).z - origin.z });
    expect(bodyOnRay(origin, at(far), [near, far])).toBe(far);
    expect(bodyOnRay(origin, at(near), [near, far])).toBe(near);
    expect(bodyOnRay(origin, { x: 0, y: 1, z: 0 }, [near, far])).toBeNull(); // the sky
    // facing +x is sin/cos 90°
    expect(assistTarget({ x: 0, z: 0 }, Math.PI / 2, [far, near, animal])).toBe(near); // a creature before an animal
    expect(assistTarget({ x: 0, z: 0 }, Math.PI / 2, [animal])).toBe(animal);
    expect(assistTarget({ x: 0, z: 0 }, -Math.PI / 2, [near, far])).toBeNull(); // behind
    expect(assistTarget({ x: 0, z: 0 }, -Math.PI / 2, [far, near], 24, Math.PI)).toBe(near); // all the way round
    expect(inBody({ x: 5.2, y: 0.5, z: 0 }, near)).toBe(true);
    expect(inBody({ x: 5.2, y: 1.5, z: 0 }, near)).toBe(false);
  });

  it('uses up an arrow and a use of the bow with every shot, and needs arrows to shoot', () => {
    const { g, x, z, h } = range();
    const arrow = g.shoot({ x: x + 10.5, y: h, z: z + 1.5 }, 1);
    expect(arrow).toBeTruthy();
    expect(g.arrows.length).toBe(1);
    expect(g.inv.count('arrow')).toBe(9);
    expect(g.held.d).toBe(ITEMS.hunting_bow.uses - 1);
    g.inv.slots[3] = null;
    expect(g.shoot({ x: x + 10.5, y: h, z: z + 1.5 }, 1)).toBeNull();
    expect(g.arrows.length).toBe(1);
    hold(g, 'iron_sword');
    g.inv.slots[3] = { id: 'arrow', n: 5 };
    expect(g.shoot({ x: x + 10.5, y: h, z: z + 1.5 }, 1)).toBeNull(); // a sword shoots nothing
  });

  it('kills a creature at range, leaves the arrow\'s mark, and a crossbow knocks it further', () => {
    const { g, x, z } = range('longbow', [['arrow', 5], ['venom_arrow', 5]]);
    const e = g.spawnEnemy(x + 9.5, z + 1.5, 'gloomling');
    g.shoot(chestOf(g.arrowTargets()[0]), 1);
    flyFor(g, 1);
    expect(g.enemies).not.toContain(e); // 7 damage or more against 6
    expect(g.journal.slain.gloomling).toBe(1);

    g.inv.slots[3] = null; // the venom arrows are next
    const brute = g.spawnEnemy(x + 9.5, z + 1.5, 'brute');
    g.shoot(chestOf(g.arrowTargets()[0]), 1);
    flyFor(g, 1);
    expect(brute.hp).toBeLessThan(14);
    expect(brute.poison).toBe(4);
    const shove = Math.hypot(brute.kx, brute.kz);

    hold(g, 'crossbow');
    brute.poison = 0;
    g.shoot(chestOf(g.arrowTargets()[0]), 0); // no draw needed
    flyFor(g, 1);
    expect(Math.hypot(brute.kx, brute.kz)).toBeGreaterThan(shove);
  });

  it('a miss sticks in the ground for a while, and walking over it picks it up', () => {
    const { g, x, z, h } = range();
    g.shoot({ x: x + 6.5, y: h, z: z + 1.5 }, 1);
    flyFor(g, 2);
    expect(g.arrows.length).toBe(0);
    expect(g.stuck.length).toBe(1);
    const s = g.stuck[0];
    expect(s.x).toBeGreaterThan(x + 5.5);
    expect(s.x).toBeLessThan(x + 7.5);
    expect(g.inv.count('arrow')).toBe(9);
    Object.assign(g.player, { x: s.x, z: s.z });
    g.updateArrows(1 / 60);
    expect(g.stuck.length).toBe(0);
    expect(g.inv.count('arrow')).toBe(10);

    // left alone, it is gone after a minute
    g.player.x = x + 0.5;
    g.player.z = z + 1.5;
    g.shoot({ x: x + 6.5, y: h, z: z + 1.5 }, 1);
    flyFor(g, 2);
    expect(g.stuck.length).toBe(1);
    g.updateArrows(STUCK_SECONDS);
    expect(g.stuck.length).toBe(0);
  });

  it('flies out of sight and is gone when shot into the sky', () => {
    const { g } = range();
    g.shoot({ dir: { x: 0.2, y: 1, z: 0 } }, 1);
    flyFor(g, ARROW_LIFE + 0.5);
    expect(g.arrows.length).toBe(0);
  });

  it('is stopped by a wall, but flies through an arrow loop', () => {
    const { g, x, z } = range();
    const e = g.spawnEnemy(x + 9.5, z + 1.5, 'golem');
    g.world.set(x + 5, z + 1, { t: 'stone_wall', placed: true });
    g.shoot(chestOf(g.arrowTargets()[0]), 1);
    flyFor(g, 1.5);
    expect(e.hp).toBe(22);
    expect(g.stuck.length).toBe(1);
    expect(Math.floor(g.stuck[0].x)).toBe(x + 5);

    g.world.set(x + 5, z + 1, { t: 'slit_window', placed: true, rot: 1 });
    g.shoot(chestOf(g.arrowTargets()[0]), 1);
    flyFor(g, 1.5);
    expect(e.hp).toBeLessThan(22);
  });

  it('hunts wild animals, but flies past tame ones', () => {
    const { g, x, z, h } = range('longbow');
    const tame = g.wildlife.spawn('hen', x + 4.5, z + 1.5, { tame: true });
    const deer = g.wildlife.spawn('deer', x + 9.5, z + 1.5);
    g.shoot({ x: deer.x, y: h + 0.55, z: deer.z }, 1);
    flyFor(g, 1);
    expect(tame.hp).toBe(3);
    expect(g.wildlife.list).not.toContain(deer); // 7 or more against 5
    expect(g.inv.count('raw_meat')).toBeGreaterThan(0);
  });

  it('wakes a keeper only with an arrow strong enough for its tier', () => {
    const { g, x, z, h } = range('longbow');
    const spec = KEEPERS.find((k) => k.tier === 'stone' && !k.gear);
    const b = { x: x + 9.5, y: h, z: z + 1.5, spec, hp: spec.hp, beat: 0, timer: 99, warnings: [], engaged: false, hit: 0 };
    g.encounters.active = b;
    g.shoot(chestOf(g.arrowTargets()[0]), 0); // a tap: 1.75, short of a stone sword's 3
    flyFor(g, 3);
    expect(b.hp).toBe(spec.hp);
    expect(b.warned).toBe(true);
    g.player.x = x + 0.5; // the tap may have fallen short and been picked up; stand back
    g.shoot(chestOf(g.arrowTargets()[0]), 1);
    flyFor(g, 1);
    expect(b.hp).toBeLessThan(spec.hp);
    expect(b.engaged).toBe(true);
  });

  it('shoots from a mount, but not from a vehicle or under water', () => {
    const { g, x, z } = range();
    expect(g.canShoot).toBe(true);
    g.vehicles.push({ id: 991, kind: 'horse', x: x + 0.5, z: z + 1.5, y: g.player.y, dir: 0, hp: 60 });
    g.player.riding = 991;
    expect(g.canShoot).toBe(true);
    g.vehicles.push({ id: 992, kind: 'car', x: x + 0.5, z: z + 1.5, y: g.player.y, dir: 0, hp: 100, fuel: 1 });
    g.player.riding = 992;
    expect(g.canShoot).toBe(false);
    expect(g.shoot({ x: x + 6.5, y: g.player.y, z: z + 1.5 }, 1)).toBeNull();
  });

  it('resolves mobile 3rd-person staff targeting with full range, lock-on, drag-aim snap, lead, and forward fallback', () => {
    const from = { x: 0, y: 1.3, z: 0 };
    const farEnemy = { id: 'e1' };
    const closeEnemy = { id: 'e2', vx: 4, vz: 0 };
    const bodies = [
      { x: 0, y: 0, z: 34, r: 0.6, h: 1.6, enemy: farEnemy },
      { x: 10, y: 0, z: 10, r: 0.6, h: 1.6, enemy: closeEnemy },
    ];
    // Full staff range (42 tiles) reaches enemies beyond the 24-tile bow assist range.
    const auto = staffTarget(from, 0, [bodies[0]], 42);
    expect(auto.mode).toBe('auto');
    expect(auto.body).toBe(bodies[0]);
    expect(auto.z).toBeCloseTo(34);

    // Sticky lock-on prioritizes the chosen enemy even when another enemy is closer.
    const locked = staffTarget(from, 0, bodies, 42, { locked: farEnemy });
    expect(locked.mode).toBe('lock');
    expect(locked.body).toBe(bodies[0]);

    // Predictive lead shifts aim ahead of moving targets and clamps extreme speeds.
    const led = leadAimPoint(from, bodies[1], 28);
    expect(led.x).toBeGreaterThan(10);
    expect(led.x).toBeLessThanOrEqual(13);

    // Manual drag-to-aim snaps magnetically onto an enemy near the dragged point.
    const dragged = staffTarget(from, 0, bodies, 40, { drag: { dx: 0, dy: 76 }, yaw: 0, snapRadius: 3 });
    expect(dragged.mode).toBe('drag');
    expect(dragged.body).toBe(bodies[0]);

    // With no foes in range, falls back cleanly along character facing at chest height.
    const fwd = staffTarget(from, Math.PI / 2, [], 36);
    expect(fwd.mode).toBe('forward');
    expect(fwd.x).toBeCloseTo(36);
    expect(fwd.y).toBeCloseTo(1.3);
    expect(fwd.z).toBeCloseTo(0);
  });
});
