import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';

const fakeElement = (classes = []) => {
  const names = new Set(classes);
  const attributes = new Map();
  return {
    classList: {
      add: (...values) => values.forEach(value => names.add(value)),
      remove: (...values) => values.forEach(value => names.delete(value)),
      toggle: (value, on) => (on ? names.add(value) : names.delete(value)),
      contains: value => names.has(value),
    },
    setAttribute: (name, value) => attributes.set(name, String(value)),
    getAttribute: name => attributes.get(name),
  };
};

describe('first-person view mode', () => {
  const setup = async ({ rejectLock = false } = {}) => {
    const { createViewMode } = await import('../../src/ui/controls/view-mode.js');
    const button = fakeElement();
    const crosshair = fakeElement(['hidden']);
    let lockRequests = 0;
    const canvas = {
      requestPointerLock: () => {
        lockRequests++;
        return rejectLock ? Promise.reject(new Error('denied')) : Promise.resolve();
      },
    };
    const documentRef = {
      pointerLockElement: null,
      exits: 0,
      exitPointerLock() { this.exits++; this.pointerLockElement = null; },
    };
    const view = createViewMode({ canvas, button, crosshair, documentRef });
    return { view, button, crosshair, canvas, documentRef, lockRequests: () => lockRequests };
  };

  it('starts in third person and toggles button and crosshair state', async () => {
    const { view, button, crosshair, lockRequests } = await setup();
    expect(view.active).toBe(false);
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.classList.contains('active')).toBe(false);
    expect(crosshair.classList.contains('hidden')).toBe(true);

    view.toggle();

    expect(view.active).toBe(true);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.classList.contains('active')).toBe(true);
    expect(crosshair.classList.contains('hidden')).toBe(false);
    expect(lockRequests()).toBe(1);
  });

  it('releases pointer lock while blocked without leaving first person', async () => {
    const { view, crosshair, canvas, documentRef } = await setup();
    view.set(true);
    documentRef.pointerLockElement = canvas;

    view.updateBlocked(true);

    expect(view.active).toBe(true);
    expect(crosshair.classList.contains('hidden')).toBe(true);
    expect(documentRef.exits).toBe(1);
  });

  it('does not request pointer lock again while the canvas owns it', async () => {
    const { view, canvas, documentRef, lockRequests } = await setup();
    view.set(true);
    documentRef.pointerLockElement = canvas;
    view.requestPointerLock();
    expect(lockRequests()).toBe(1);
  });

  it('resets to third person and tolerates rejected pointer lock', async () => {
    const { view, button, crosshair } = await setup({ rejectLock: true });
    view.set(true);
    await Promise.resolve();

    view.reset();

    expect(view.active).toBe(false);
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(crosshair.classList.contains('hidden')).toBe(true);
  });

  it('keeps first person selected through a blocked panel and reacquires on request', async () => {
    const { view, lockRequests } = await setup();
    view.set(true);
    view.updateBlocked(true);
    view.updateBlocked(false);

    expect(view.active).toBe(true);
    expect(lockRequests()).toBe(1);
    view.requestPointerLock();
    expect(lockRequests()).toBe(2);
  });

  it('always shows the attack crosshair when holding a weapon in 3rd or 1st person', async () => {
    const { view, crosshair } = await setup();
    expect(crosshair.classList.contains('hidden')).toBe(true);

    // Holding a weapon in 3rd person shows the attack cursor.
    view.setWeaponHeld(true);
    expect(view.active).toBe(false);
    expect(crosshair.classList.contains('hidden')).toBe(false);
    expect(crosshair.classList.contains('attack')).toBe(true);

    // Switching to 1st person keeps the attack cursor visible.
    view.set(true);
    expect(crosshair.classList.contains('hidden')).toBe(false);
    expect(crosshair.classList.contains('attack')).toBe(true);

    // Opening a modal/panel hides it, closing restores it.
    view.updateBlocked(true);
    expect(crosshair.classList.contains('hidden')).toBe(true);
    view.updateBlocked(false);
    expect(crosshair.classList.contains('hidden')).toBe(false);

    // Returning to 3rd person without a weapon hides it again.
    view.set(false);
    expect(crosshair.classList.contains('hidden')).toBe(false);
    view.setWeaponHeld(false);
    expect(crosshair.classList.contains('hidden')).toBe(true);
    expect(crosshair.classList.contains('attack')).toBe(false);
  });

  it('hides the 3rd-person attack crosshair and weapon-cursor when hovering over HUD', async () => {
    const { createViewMode } = await import('../../src/ui/controls/view-mode.js');
    const button = fakeElement();
    const crosshair = fakeElement(['hidden']);
    const canvas = { classList: fakeElement().classList, requestPointerLock: () => Promise.resolve() };
    const documentRef = { pointerLockElement: null, exitPointerLock() {} };
    const view = createViewMode({ canvas, button, crosshair, documentRef });

    view.setWeaponHeld(true);
    expect(crosshair.classList.contains('hidden')).toBe(false);
    expect(canvas.classList.contains('weapon-cursor')).toBe(true);

    // Moving cursor onto HUD hides the crosshair and restores the normal themed cursor.
    view.setPointerOnField(false);
    expect(crosshair.classList.contains('hidden')).toBe(true);
    expect(crosshair.classList.contains('attack')).toBe(false);
    expect(canvas.classList.contains('weapon-cursor')).toBe(false);

    // Returning to the game field restores the attack crosshair and hides the arrow cursor.
    view.setPointerOnField(true);
    expect(crosshair.classList.contains('hidden')).toBe(false);
    expect(crosshair.classList.contains('attack')).toBe(true);
    expect(canvas.classList.contains('weapon-cursor')).toBe(true);

    // First-person mode keeps the centered reticle visible even if pointerOnField is false.
    view.setPointerOnField(false);
    view.set(true);
    expect(crosshair.classList.contains('hidden')).toBe(false);
    expect(crosshair.classList.contains('attack')).toBe(true);
    expect(canvas.classList.contains('weapon-cursor')).toBe(false);
  });

  it('detects whether the pointer hovers the open game field vs HUD widgets or plates', async () => {
    const { isPointerOverGameField } = await import('../../src/ui/controls/view-mode.js');
    const canvas = { id: 'game' };
    const bountyBtn = { id: 'bounty-hud' };
    const charbox = {
      hidden: false,
      classList: fakeElement().classList,
      getBoundingClientRect: () => ({ left: 12, right: 360, top: 600, bottom: 710, width: 348, height: 110 }),
    };
    const hiddenPlate = {
      hidden: true,
      classList: fakeElement(['hidden']).classList,
      getBoundingClientRect: () => ({ left: 0, right: 1200, top: 0, bottom: 800, width: 1200, height: 800 }),
    };

    const makeDoc = (hitEl) => ({
      elementFromPoint: () => hitEl,
      querySelectorAll: () => [charbox, hiddenPlate],
    });

    // Outside viewport / no pointer yet.
    expect(isPointerOverGameField({ clientX: 500, clientY: 300, hasPointer: false, canvas, documentRef: makeDoc(canvas) })).toBe(false);
    // Hovering an interactive HUD control (e.g. bounty meter).
    expect(isPointerOverGameField({ clientX: 900, clientY: 500, hasPointer: true, canvas, documentRef: makeDoc(bountyBtn) })).toBe(false);
    // Hovering a passive HUD plate (e.g. #charbox bars) where clicks pass through to canvas.
    expect(isPointerOverGameField({ clientX: 120, clientY: 640, hasPointer: true, canvas, documentRef: makeDoc(canvas) })).toBe(false);
    // Hovering open game field outside visible HUD plates (hidden plates are ignored).
    expect(isPointerOverGameField({ clientX: 500, clientY: 300, hasPointer: true, canvas, documentRef: makeDoc(canvas) })).toBe(true);
  });

  it('defines Emberglade-themed mouse cursor tokens across UI stylesheets', () => {
    const styleCss = readFileSync(new URL('../../src/ui/menus/style.css', import.meta.url), 'utf8');
    const hudCss = readFileSync(new URL('../../src/ui/hud/hud.css', import.meta.url), 'utf8');
    for (const token of ['--cursor-default', '--cursor-pointer', '--cursor-grab', '--cursor-grabbing', '--cursor-not-allowed']) {
      expect(styleCss).toContain(token);
    }
    expect(styleCss).toContain('cursor: var(--cursor-default)');
    expect(hudCss).toContain('cursor: var(--cursor-pointer)');
    expect(hudCss).toContain('canvas#game.weapon-cursor { cursor: none; }');
  });
});

describe('first-person camera', () => {
  it('uses the screen centre only in first person without mutating mouse aim', async () => {
    const { aimNdc } = await import('../../src/render/cameras/firstperson.js');
    const mouse = new THREE.Vector2(0.35, -0.6);

    expect(aimNdc(true, mouse)).toMatchObject({ x: 0, y: 0 });
    expect(aimNdc(false, mouse)).toBe(mouse);
    expect(mouse).toMatchObject({ x: 0.35, y: -0.6 });
    mouse.set(-0.8, 0.9); // a touch tap updates the stored cursor, but not first-person aim
    expect(aimNdc(true, mouse)).toMatchObject({ x: 0, y: 0 });
  });

  it('places the first-person eye at player head height and looks along yaw and pitch', async () => {
    const { FIRST_PERSON_FOV, placeFirstPersonCamera } = await import('../../src/render/cameras/firstperson.js');
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 300);
    placeFirstPersonCamera(camera, { x: 2, y: 4, z: 6 }, 0, 0);

    const forward = camera.getWorldDirection(new THREE.Vector3());
    expect(camera.position.toArray()).toEqual([2, 5.42, 6]);
    expect(forward.x).toBeCloseTo(0, 6);
    expect(forward.y).toBeCloseTo(0, 6);
    expect(forward.z).toBeCloseTo(-1, 6);
    expect(camera.fov).toBe(FIRST_PERSON_FOV);
  });

  it('uses the physics-adjusted player height while riding', async () => {
    const { placeFirstPersonCamera } = await import('../../src/render/cameras/firstperson.js');
    const camera = new THREE.PerspectiveCamera();

    placeFirstPersonCamera(camera, { x: 1, y: 10.8, z: 3 }, Math.PI / 2, 0);

    expect(camera.position.y).toBeCloseTo(12.22, 6);
    expect(camera.getWorldDirection(new THREE.Vector3()).x).toBeCloseTo(-1, 6);
  });

  it('keeps a nearby wall in view after switching from a wide orbit', async () => {
    const { FIRST_PERSON_EYE, placeFirstPersonCamera } = await import('../../src/render/cameras/firstperson.js');
    const camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.5, 300);
    const gen = { tile: (_x, z) => ({ h: z < 0 ? 3 : 0, slabs: [[1.5, 2.5]] }) };
    placeFirstPersonCamera(camera, { x: 0.5, y: 0, z: 0.01 }, 0, 0, gen);
    camera.updateMatrixWorld();
    const wall = new THREE.Vector3(camera.position.x, camera.position.y, 0).project(camera);
    expect(wall.z).toBeGreaterThan(-1);
    expect(wall.z).toBeLessThan(1);
    expect(camera.position.y).toBeLessThanOrEqual(FIRST_PERSON_EYE);
    expect(camera.near).toBeLessThan(0.1);
  });

  it('clamps pitch short of turning the camera upside down', async () => {
    const { placeFirstPersonCamera } = await import('../../src/render/cameras/firstperson.js');
    const camera = new THREE.PerspectiveCamera();

    placeFirstPersonCamera(camera, { x: 0, y: 0, z: 0 }, 0, 99);

    const forward = camera.getWorldDirection(new THREE.Vector3());
    expect(forward.y).toBeCloseTo(-Math.sin(1.48), 6);
    expect(forward.z).toBeCloseTo(-Math.cos(1.48), 6);
  });

  it('hides the player in open and enclosed vehicles only when the view requires it', async () => {
    const { firstPersonPresentation } = await import('../../src/render/cameras/firstperson.js');

    expect(firstPersonPresentation(true, { seat: 0.8 })).toEqual({ hidePlayer: true, showItem: true, eyeLift: 0 });
    expect(firstPersonPresentation(true, { enclosed: true, seat: 0 })).toEqual({ hidePlayer: true, showItem: true, eyeLift: 0 });
    expect(firstPersonPresentation(false, { seat: 0.8 })).toEqual({ hidePlayer: false, showItem: false, eyeLift: 0 });
    expect(firstPersonPresentation(false, { enclosed: true })).toEqual({ hidePlayer: true, showItem: false, eyeLift: 0 });
  });
});

describe('first-person held item', () => {
  const setup = async () => {
    const { Vox } = await import('../../src/render/engine/voxel.js');
    const { FirstPersonItem } = await import('../../src/render/cameras/firstperson.js');
    const model = new Vox().box(0, 0, 0, 0, 2, 0, 0xd8b06a).build(0.1, { jitter: 0 });
    const camera = new THREE.PerspectiveCamera();
    const item = new FirstPersonItem(camera, new Map([['test_pick', model]]));
    return { camera, item };
  };

  it('hides with no held item and reuses geometry for the same item', async () => {
    const { item } = await setup();
    expect(item.mesh.visible).toBe(false);

    item.setHeld('test_pick', true);
    const geometry = item.mesh.geometry;
    item.setHeld(null);
    item.setHeld('test_pick', true);

    expect(item.mesh.visible).toBe(true);
    expect(item.mesh.geometry).toBe(geometry);
  });

  it('holds a chopping tool edge forward in the lower right and chops it across the crosshair', async () => {
    const { buildItemModels, buildModels } = await import('../../src/render/engine/models.js');
    const { FirstPersonItem } = await import('../../src/render/cameras/firstperson.js');
    const camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.1, 300);
    const item = new FirstPersonItem(camera, buildItemModels(buildModels()));
    const point = new THREE.Vector3();
    const edge = new THREE.Vector3(0.3, 0.42, 0); // the middle of the stone axe's cutting edge
    const onScreen = (p) => p.clone().applyMatrix4(item.mesh.matrixWorld).project(camera);

    for (const id of ['stone_axe', 'stone_pickaxe', 'shovel', 'hoe']) {
      item.setHeld(id, true);
      camera.updateMatrixWorld(true);
      expect(item.hand.visible).toBe(true); // gripped in the fist
      const position = item.mesh.geometry.getAttribute('position');
      const head = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i);
        if (point.y < 0.15) continue; // the handle may run off the bottom
        point.applyMatrix4(item.mesh.matrixWorld).project(camera);
        head.minX = Math.min(head.minX, point.x);
        head.maxX = Math.max(head.maxX, point.x);
        head.minY = Math.min(head.minY, point.y);
        head.maxY = Math.max(head.maxY, point.y);
      }
      // the whole head in view, right of the crosshair
      expect(head.minX).toBeGreaterThan(0);
      expect(head.maxX).toBeLessThan(1);
      expect(head.minY).toBeGreaterThan(-1);
      expect(head.maxY).toBeLessThan(1);
    }

    item.setHeld('stone_axe', true);
    item.update(1); // finish bringing it up into view
    camera.updateMatrixWorld(true);
    // the edge points forward, away from the eye
    expect(new THREE.Vector3(1, 0, 0).transformDirection(item.mesh.matrixWorld).z).toBeLessThan(-0.85);
    const rest = item.mesh.position.toArray();
    item.startSwing('mine', 0.32);
    let nearest = Infinity, leftmost = Infinity;
    for (let i = 0; i < 60; i++) {
      item.update(0.005);
      camera.updateMatrixWorld(true);
      const p = onScreen(edge);
      nearest = Math.min(nearest, Math.hypot(p.x, p.y));
      leftmost = Math.min(leftmost, p.x);
    }
    expect(nearest).toBeLessThan(0.1); // crosses the crosshair
    expect(leftmost).toBeLessThan(-0.15); // and follows through to the left
    item.update(1);
    expect(item.mesh.position.toArray()).toEqual(rest);
    expect(item.mesh.material.depthTest).toBe(false);
    expect(item.mesh.renderOrder).toBe(100);
  }, 30000); // imports every model: slow when the whole suite runs at once

  it('animates a swing and returns exactly to the resting pose', async () => {
    const { item } = await setup();
    item.setHeld('test_pick', true);
    const rest = [item.mesh.rotation.x, item.mesh.rotation.y, item.mesh.rotation.z];

    item.startSwing();
    item.update(0.1);
    expect([item.mesh.rotation.x, item.mesh.rotation.y, item.mesh.rotation.z]).not.toEqual(rest);
    item.update(1);

    expect([item.mesh.rotation.x, item.mesh.rotation.y, item.mesh.rotation.z]).toEqual(rest);
  });

  it('does not render in third person when its camera group is disabled', async () => {
    const { item } = await setup();
    item.setHeld('test_pick', true);
    item.group.visible = false;
    expect(item.group.visible).toBe(false);
    expect(item.mesh.visible).toBe(true);
  });

  it('disposes its material and detaches from the camera', async () => {
    const { camera, item } = await setup();
    let disposed = false;
    item.mesh.material.addEventListener('dispose', () => { disposed = true; });

    item.dispose();

    expect(item.group.parent).toBeNull();
    expect(camera.children).not.toContain(item.group);
    expect(disposed).toBe(true);
  });

  it('shows and swings a bare hand when no item is held, then returns cleanly to rest', async () => {
    const { item } = await setup();
    expect(item.mesh.visible).toBe(false);
    expect(item.hand.visible).toBe(true);
    const restPos = item.hand.position.toArray();
    const restRot = [item.hand.rotation.x, item.hand.rotation.y, item.hand.rotation.z];

    item.startSwing('mine', 0.32);
    item.update(0.1);
    expect(item.hand.position.toArray()).not.toEqual(restPos);
    expect([item.hand.rotation.x, item.hand.rotation.y, item.hand.rotation.z]).not.toEqual(restRot);

    item.update(1);
    expect(item.hand.position.toArray()).toEqual(restPos);
    expect([item.hand.rotation.x, item.hand.rotation.y, item.hand.rotation.z]).toEqual(restRot);

    item.setHeld('test_pick', true);
    expect(item.hand.visible).toBe(false); // a tool is shown alone in the corner, Minecraft-style
    expect(item.mesh.parent).toBe(item.group);
    item.setHeld(null);
    expect(item.hand.visible).toBe(true);
  });

  it('updates bare-hand geometry only when appearance colors change', async () => {
    const { item } = await setup();
    const initial = item.hand.geometry;
    const { DEFAULT_LOOK } = await import('../../src/game/equipment/looks.js');
    item.setLook(DEFAULT_LOOK);
    expect(item.hand.geometry).toBe(initial);

    item.setLook({ skin: 0x8a5a3c, shirt: 0xd9534f });
    expect(item.hand.geometry).not.toBe(initial);
  });

  it('animates distinct attack, dig, and mine swings and ignores bows', async () => {
    const { Vox } = await import('../../src/render/engine/voxel.js');
    const { FirstPersonItem } = await import('../../src/render/cameras/firstperson.js');
    const pick = new Vox().box(0, 0, 0, 0, 2, 0, 0xd8b06a).build(0.1, { jitter: 0 });
    const bow = new Vox().box(0, 0, 0, 1, 4, 0, 0x8a5a34).build(0.1, { jitter: 0 });
    const camera = new THREE.PerspectiveCamera();
    const item = new FirstPersonItem(camera, new Map([['test_pick', pick], ['test_bow', bow]]));

    const sample = (kind) => {
      item.setHeld('test_pick', true);
      item.startSwing(kind, 0.32);
      item.update(0.1);
      const pose = { pos: item.mesh.position.toArray(), rot: [item.mesh.rotation.x, item.mesh.rotation.y, item.mesh.rotation.z] };
      item.update(1);
      return pose;
    };

    const attack = sample('attack');
    const dig = sample('dig');
    const mine = sample('mine');
    expect(attack.pos).not.toEqual(dig.pos);
    expect(mine.rot).not.toEqual(attack.rot);
    expect(mine.rot).not.toEqual(dig.rot);

    item.setHeld('test_bow', 'bow');
    item.startSwing('attack', 0.32);
    expect(item.swing).toBe(0);
  });

  it('classifies first-person swing actions for attacking, digging, and mining', async () => {
    const { firstPersonSwingKind } = await import('../../src/render/cameras/firstperson.js');

    expect(firstPersonSwingKind({ foe: true, heldDef: { tool: 'pickaxe' } })).toBe('attack');
    expect(firstPersonSwingKind({ minesGround: true, blockTool: 'shovel' })).toBe('dig');
    expect(firstPersonSwingKind({ minesGround: true, blockTool: 'pickaxe' })).toBe('mine');
    expect(firstPersonSwingKind({ objectType: 'soil', heldDef: { tool: 'hoe' } })).toBe('dig');
    expect(firstPersonSwingKind({ objectTool: 'pickaxe' })).toBe('mine');
    expect(firstPersonSwingKind({ objectTool: 'axe' })).toBe('mine');
    expect(firstPersonSwingKind({ heldDef: { tool: 'shovel' } })).toBe('dig');
    expect(firstPersonSwingKind({ heldDef: { tool: 'pickaxe' } })).toBe('mine');
    expect(firstPersonSwingKind({ heldDef: { weapon: 5 } })).toBe('attack');
    expect(firstPersonSwingKind({})).toBe('attack');
  });

  it('classifies grip kinds and holds staves, arrows, and bows properly in 3rd and 1st person', async () => {
    const { buildItemModels, buildModels } = await import('../../src/render/engine/models.js');
    const { PlayerModel, heldGripKind, BOW_STANCE } = await import('../../src/render/characters/characters.js');
    const { FirstPersonItem, FIRST_PERSON_FOV } = await import('../../src/render/cameras/firstperson.js');
    const { ITEMS } = await import('../../src/game/equipment/items.js');
    const { DEFAULT_LOOK } = await import('../../src/game/equipment/looks.js');

    expect(heldGripKind(ITEMS.arcane_staff)).toBe('staff');
    expect(heldGripKind(ITEMS.meteor_rod)).toBe('staff');
    expect(heldGripKind(ITEMS.arrow)).toBe('arrow');
    expect(heldGripKind(ITEMS.fire_arrow)).toBe('arrow');
    expect(heldGripKind(ITEMS.longbow)).toBe('bow');
    expect(heldGripKind(ITEMS.iron_sword)).toBe(true);
    expect(heldGripKind(ITEMS.berry)).toBe(false);

    const itemModels = buildItemModels(buildModels());
    const player = new PlayerModel(DEFAULT_LOOK, itemModels);

    // Third-person staff: full-scale upright grip (not tiny palm scale 0.55) and preserves rotation after update().
    player.setHeld('arcane_staff', 'staff');
    expect(player.held.visible).toBe(true);
    expect(player.held.scale.x).toBe(1);
    expect(player.held.position.y).toBeCloseTo(-0.43);
    player.held.geometry.computeBoundingBox();
    const staffBox = player.held.geometry.boundingBox;
    expect(staffBox.max.y - staffBox.min.y).toBeGreaterThan(1.2);
    expect(staffBox.max.y).toBeGreaterThan(0.6); // crystal head rises above the fist
    player.update(0.016, false, 0);
    expect(player.held.rotation.y).toBeCloseTo(0); // not clobbered to -PI/4

    // Third-person arrow: single arrow gripped in the fist, angled forward along +z.
    player.setHeld('fire_arrow', 'arrow');
    expect(player.held.scale.x).toBe(1);
    expect(player.held.rotation.x).toBeGreaterThan(1.0);
    player.update(0.016, false, 0);
    expect(player.held.rotation.y).toBeCloseTo(0);

    // Third-person bow: in the left hand (armL; the frame is mirrored), its string cut out to bend.
    // Carried, its lower tip stays above the knees; drawn, the body turns side-on, the bow faces the
    // way the figure faces and the string comes back with the arrow on it.
    player.setHeld('longbow', 'bow');
    let hand = player.held;
    while (hand && hand !== player.armL) hand = hand.parent;
    expect(hand).toBe(player.armL);
    expect(player.bowString.group.visible).toBe(true);
    const lowest = () => {
      player.group.updateMatrixWorld(true);
      const pos = player.held.geometry.getAttribute('position'), v = new THREE.Vector3();
      let low = Infinity;
      for (let i = 0; i < pos.count; i++) low = Math.min(low, v.fromBufferAttribute(pos, i).applyMatrix4(player.held.matrixWorld).y);
      return low - player.group.position.y;
    };
    player.update(0.016, false, 0);
    expect(lowest()).toBeGreaterThan(0.3); // knees are at 0.25
    const straight = player.bowString.nockX;
    player.setDraw(0.8, 'fire_arrow');
    expect(player.heldNock.visible).toBe(true);
    player.update(0.016, false, 0);
    player.group.updateMatrixWorld(true);
    expect(player.frame.rotation.y).toBeCloseTo(-BOW_STANCE.aim.turn);
    const shoots = new THREE.Vector3(1, 0, 0).transformDirection(player.held.matrixWorld);
    expect(shoots.z).toBeGreaterThan(0.99); // the figure faces +z
    expect(player.bowString.nockX).toBeLessThan(straight - 0.1);
    player.setDraw(0, null);
    expect(player.heldNock.visible).toBe(false);

    // First-person bow: at rest the whole bow is on screen, gripped in the lower right. Drawn, it
    // stays right of the crosshair and the arrow's line runs through the crosshair.
    const view = new THREE.PerspectiveCamera(FIRST_PERSON_FOV, 1, 0.05, 100);
    const bowView = new FirstPersonItem(view, itemModels);
    bowView.setHeld('hunting_bow', 'bow');
    bowView.update(1);
    const onScreen = (local, object) => {
      view.updateMatrixWorld(true);
      return local.clone().applyMatrix4(object.matrixWorld).project(view);
    };
    const spread = () => {
      const pos = bowView.mesh.geometry.getAttribute('position'), v = new THREE.Vector3();
      const box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
      for (let i = 0; i < pos.count; i++) {
        const p = onScreen(v.fromBufferAttribute(pos, i), bowView.mesh);
        box.x0 = Math.min(box.x0, p.x); box.x1 = Math.max(box.x1, p.x);
        box.y0 = Math.min(box.y0, p.y); box.y1 = Math.max(box.y1, p.y);
      }
      return box;
    };
    let box = spread(), grip = onScreen(new THREE.Vector3(), bowView.mesh);
    expect(grip.x).toBeGreaterThan(0);
    expect(grip.y).toBeLessThan(0);
    expect(box.x0).toBeGreaterThan(0);
    expect(box.x1).toBeLessThan(1);
    expect(box.y0).toBeGreaterThan(-1);
    expect(box.y1).toBeLessThan(1);
    bowView.setDraw(1, 'arrow', itemModels.get('arrow'));
    for (let i = 0; i < 30; i++) bowView.update(0.05);
    box = spread();
    expect(box.x0).toBeGreaterThan(0.05);
    const tip = onScreen(new THREE.Vector3(), bowView.nock), tail = onScreen(new THREE.Vector3(-0.3, 0, 0), bowView.nock);
    const miss = Math.abs((tip.x - tail.x) * -tail.y - (tip.y - tail.y) * -tail.x) / Math.hypot(tip.x - tail.x, tip.y - tail.y);
    expect(miss).toBeLessThan(0.02);
    expect(tip.x).toBeLessThan(tail.x); // pointing in toward the crosshair
    bowView.dispose();

    // First-person staff and arrow grips use their dedicated profiles.
    const camera = new THREE.PerspectiveCamera();
    const fp = new FirstPersonItem(camera, itemModels);
    fp.setHeld('arcane_staff', 'staff');
    expect(fp.isStaff).toBe(true);
    expect(fp.mesh.visible).toBe(true);
    fp.setHeld('arrow', 'arrow');
    expect(fp.isArrow).toBe(true);
    expect(fp.mesh.visible).toBe(true);
    fp.dispose();
  });

  /**
   * Verifies upgraded third-person weapon holding across archetypes plus true swimming and
   * leaning-forward soaring flight postures in `PlayerModel`.
   *
   * How: Exercises `thirdPersonGripProfile()`, `setHeld()` geometry scales/orientations across
   * swords, greatswords, warhammers, polearms, daggers, grimoires, and `dreadvault_crossbow`,
   * then steps `PlayerModel.update()` through armed ready stance, melee swing, surface/submerged
   * swimming (while armed), and soaring hover/forward flight.
   * Why: Prevents regression to tiny uniform weapons, upright surface swimming, downward underwater
   * arm paddling, or vertical air-walking during flight.
   * Benefits: Ensures visual silhouettes and limb/body pitches remain locked by automated tests.
   */
  it('poses 3rd-person weapons by archetype and keeps swimming and leaning-forward flight poses', async () => {
    const { buildItemModels, buildModels } = await import('../../src/render/engine/models.js');
    const { PlayerModel, thirdPersonGripProfile } = await import('../../src/render/characters/characters.js');
    const { DEFAULT_LOOK } = await import('../../src/game/equipment/looks.js');

    const itemModels = buildItemModels(buildModels());
    const player = new PlayerModel(DEFAULT_LOOK, itemModels);

    // Distinct archetype proportions & ready stances
    expect(thirdPersonGripProfile('sunforged_claymore', true).style).toBe('greatsword');
    expect(thirdPersonGripProfile('forgemaster_maul', true).style).toBe('heavy');
    expect(thirdPersonGripProfile('copper_spear', true).style).toBe('polearm');
    expect(thirdPersonGripProfile('flint_dagger', true).style).toBe('dagger');
    expect(thirdPersonGripProfile('cinder_grimoire', 'staff').style).toBe('grimoire');
    expect(thirdPersonGripProfile('dreadvault_crossbow', 'bow').style).toBe('crossbow');

    player.setHeld('sunforged_claymore', true);
    player.held.geometry.computeBoundingBox();
    const claymoreBox = player.held.geometry.boundingBox;
    const claymoreLen = claymoreBox.max.y - claymoreBox.min.y;

    player.setHeld('flint_dagger', true);
    player.held.geometry.computeBoundingBox();
    const daggerBox = player.held.geometry.boundingBox;
    const daggerLen = daggerBox.max.y - daggerBox.min.y;
    expect(claymoreLen).toBeGreaterThan(daggerLen * 1.5);

    player.setHeld('forgemaster_maul', true);
    player.update(0.3, false, 0, false, 0.2, false); // past the swap: the new weapon has come up into the hand
    player.update(0.05, false, 0, false, 0.2, false);
    expect(player.armR.rotation.x).toBeLessThan(-0.35); // poised forward, not dangling vertically
    expect(player.armR.rotation.z).toBeGreaterThan(0.1); // angled outward clear of torso/armor

    // Dreadvault arbalest lays horizontally along +z when held
    player.setHeld('dreadvault_crossbow', 'bow');
    player.held.geometry.computeBoundingBox();
    const xbowBox = player.held.geometry.boundingBox;
    expect(xbowBox.max.x - xbowBox.min.x).toBeGreaterThan(xbowBox.max.y - xbowBox.min.y);

    // Melee swing animates windup -> cleave -> return
    player.setHeld('iron_sword', true);
    player.startSwing();
    player.update(0.04, false, 0);
    expect(player.armR.rotation.x).toBeLessThan(-1.0); // windup lifts high
    for (let i = 0; i < 12; i++) player.update(0.03, false, 0);
    expect(player.swing).toBe(0);
    expect(player.armR.rotation.x).toBeCloseTo(player.heldReadyArmX, 1);

    // Swimming posture: stays horizontal/angled both on surface and underwater, even while holding a weapon
    player.setHeld('iron_sword', true);
    for (let i = 0; i < 15; i++) {
      player.group.position.set(0, 0, 0);
      player.update(0.05, true, 2.4, true, i * 0.05, false);
    }
    expect(player.group.rotation.x).toBeGreaterThan(0.95); // true forward swimming pitch on surface
    expect(player.group.position.y).toBeGreaterThan(0.25); // pivot lift keeps swimmer afloat on surface
    expect(player.armL.rotation.x).toBeLessThan(-1.7); // arms reach forward into stroke, not straight down
    expect(player.legL.rotation.x + player.legR.rotation.x).toBeGreaterThan(0.3); // legs kick behind

    // Under the surface: upright, treading water in a fighting stance
    for (let i = 0; i < 15; i++) {
      player.group.position.set(0, 0, 0);
      player.update(0.05, true, 2.4, true, i * 0.05, true);
    }
    expect(player.group.rotation.x).toBeLessThan(0.35);

    // Poseidon's merfolk: a tail in place of the legs, and surfing lays the body flat like flight
    player.mermaid = true;
    player.surfing = true;
    for (let i = 0; i < 15; i++) {
      player.group.position.set(0, 0, 0);
      player.update(0.05, true, 12, true, i * 0.05, true);
    }
    expect(player.group.rotation.x).toBeGreaterThan(1.3);
    expect(player.tail.visible).toBe(true);
    expect(player.legL.visible).toBe(false);
    player.mermaid = player.surfing = false;
    player.update(0.05, false, 0, false, 0, false);
    expect(player.tail.visible).toBe(false);
    expect(player.legL.visible).toBe(true);

    // Exit water back to land, then soar in flight
    for (let i = 0; i < 20; i++) player.update(0.05, false, 0, false, i * 0.05, false);
    player.soaring = true;
    for (let i = 0; i < 15; i++) {
      player.group.position.set(0, 0, 0);
      player.update(0.05, false, 0, false, i * 0.05, false);
    }
    expect(player.wings.visible).toBe(true);
    expect(player.group.rotation.x).toBeGreaterThan(0.35); // poised forward hover lean

    for (let i = 0; i < 15; i++) {
      player.group.position.set(0, 0, 0);
      player.update(0.05, true, 9, false, i * 0.05, false);
    }
    expect(player.group.rotation.x).toBeGreaterThan(1.0); // true leaning-forward flight
    expect(player.legL.rotation.x).toBeGreaterThan(0.1); // legs trail behind instead of air-walking
    expect(player.legR.rotation.x).toBeGreaterThan(0.1);
    expect(player.armL.rotation.x).toBeGreaterThan(0.3); // arms swept back in flight

    // Descending / drop-slam should stay upright in a heroic drop stance (not lying flat ~1.55 rad)
    player.soarDropping = true;
    for (let i = 0; i < 15; i++) {
      player.group.position.set(0, 0, 0);
      player.update(0.05, false, 0, false, i * 0.05, false);
    }
    expect(player.group.rotation.x).toBeLessThan(0.45);
    expect(player.legL.rotation.x).toBeLessThan(-0.4); // raised knee
    expect(player.armR.rotation.x).toBeLessThan(-0.4); // cocked slam arm
  });
});

describe('harvest presentation', () => {
  it('uses a large leafy burst when a bush is destroyed', async () => {
    const effects = await import('../../src/render/effects/effects.js');
    const hitEffect = effects.hitEffect ?? (() => null);

    expect(hitEffect('bush', false)).toEqual({ color: 0x6cc257, cubes: 6, sparks: 4 });
    expect(hitEffect('bush', true)).toEqual({ color: 0x6cc257, cubes: 16, sparks: 10 });
  });

  it('labels tilling and restoring ground distinctly', async () => {
    const ui = await import('../../src/ui/hud/hud.js');
    const objectToolVerb = ui.objectToolVerb ?? (() => null);

    expect(objectToolVerb('hoe', null)).toBe('Till');
    expect(objectToolVerb('hoe', { t: 'soil', crop: -1 })).toBe('Restore ground');
    expect(objectToolVerb('hoe', { t: 'soil', crop: 0 })).toBe('Tool');
  });
});

describe('the touch button looks after hunger and thirst', () => {
  const game = ({ hunger = 5, thirst = 5, foodSlot = -1, source = null, held = null } = {}) => ({
    player: { hunger, thirst },
    held,
    foodSlot: () => foodSlot,
    drinkSource: () => source,
  });

  it('eats when food is held, or when hunger is getting low and there is food', async () => {
    const { needAction } = await import('../../src/ui/controls/touch-actions.js');
    expect(needAction(game({ hunger: 9, held: { id: 'berries' }, foodSlot: 0 }))).toBe('eat');
    expect(needAction(game({ hunger: 5, foodSlot: 12 }))).toBe('eat');
    expect(needAction(game({ hunger: 8, foodSlot: 12 }))).toBe(null); // not pressing yet, and nothing held
    expect(needAction(game({ hunger: 10, held: { id: 'berries' }, foodSlot: 0 }))).toBe(null); // full
    expect(needAction(game({ hunger: 2 }))).toBe(null); // nothing to eat
  });

  it('drinks at fresh water, from a held flask, or when thirst is getting low', async () => {
    const { needAction } = await import('../../src/ui/controls/touch-actions.js');
    expect(needAction(game({ thirst: 9, source: 'pond' }))).toBe('drink');
    expect(needAction(game({ thirst: 9, source: 'flask', held: { id: 'flask' } }))).toBe('drink');
    expect(needAction(game({ thirst: 5, source: 'flask' }))).toBe('drink');
    expect(needAction(game({ thirst: 8, source: 'flask' }))).toBe(null);
    expect(needAction(game({ thirst: 10, source: 'pond' }))).toBe(null); // not thirsty
    expect(needAction(game({ thirst: 1, source: null }))).toBe(null); // salt, ice, boiling or no water: nothing to drink
  });

  it('puts thirst first when both are pressing', async () => {
    const { needAction } = await import('../../src/ui/controls/touch-actions.js');
    expect(needAction(game({ hunger: 2, thirst: 2, foodSlot: 3, source: 'flask' }))).toBe('drink');
  });

  it('gauges the water left in a watering can and a flask, for their slots', async () => {
    const { waterGauge } = await import('../../src/ui/hud/hud.js');
    const player = { water: 4, flask: 1 };
    expect(waterGauge({ id: 'watering_can', n: 1 }, player)).toEqual({ n: 4, max: 10 });
    expect(waterGauge({ id: 'flask', n: 1 }, player)).toEqual({ n: 1, max: 3 });
    expect(waterGauge({ id: 'flask', n: 1 }, {})).toEqual({ n: 0, max: 3 }); // an old save with no flask yet
    expect(waterGauge({ id: 'leather_flask', n: 1 }, { flask: 5 })).toEqual({ n: 5, max: 6 });
    expect(waterGauge({ id: 'copper_flask', n: 1 }, { flask: 9 })).toEqual({ n: 9, max: 10 });
    expect(waterGauge({ id: 'iron_flask', n: 1 }, { flask: 14 })).toEqual({ n: 14, max: 16 });
    expect(waterGauge({ id: 'infinite_cask', n: 1 }, { flask: 0 })).toEqual({ n: Infinity, max: Infinity });
    expect(waterGauge({ id: 'stick', n: 4 }, player)).toBe(null);
    expect(waterGauge(null, player)).toBe(null);
  });
});

describe('one finger on the world turns the camera', () => {
  const setup = async () => {
    const { createTouchLook } = await import('../../src/ui/controls/touch-look.js');
    const calls = { orbit: [], zoom: [], tap: [] };
    let t = 0;
    const look = createTouchLook({
      orbit: (yaw, pitch) => calls.orbit.push([yaw, pitch]),
      zoom: (d) => calls.zoom.push(d),
      tap: (x, y, taps) => calls.tap.push(taps === 1 ? [x, y] : [x, y, taps]),
      now: () => t,
    });
    return { look, calls, wait: (ms) => (t += ms) };
  };

  it('turns the view as the finger drags, and does not count as a tap', async () => {
    const { look, calls, wait } = await setup();
    look.down(1, 100, 100);
    look.move(1, 104, 101); // a finger never holds perfectly still
    expect(calls.orbit).toEqual([]);
    look.move(1, 150, 100);
    look.move(1, 150, 140);
    wait(100);
    look.up(1, 150, 140);
    expect(calls.orbit.length).toBe(2);
    expect(calls.orbit[0][0]).toBeLessThan(0); // dragging right swings the view the same way the mouse does
    expect(calls.orbit[0][1]).toBe(0);
    expect(calls.orbit[1][0]).toBe(0);
    expect(calls.orbit[1][1]).toBeGreaterThan(0);
    expect(calls.tap).toEqual([]);
  });

  it('still takes a quick touch that stays put as a tap', async () => {
    const { look, calls, wait } = await setup();
    look.down(1, 100, 100);
    look.move(1, 103, 102);
    wait(150);
    look.up(1, 103, 102);
    expect(calls.tap).toEqual([[103, 102]]);
    expect(calls.orbit).toEqual([]);
    look.down(2, 50, 50);
    wait(900); // resting a finger is not a tap
    look.up(2, 50, 50);
    expect(calls.tap.length).toBe(1);
  });

  it('counts quick taps in a row on one spot, so two make a double tap', async () => {
    const { look, calls, wait } = await setup();
    const tapAt = (id, x, y) => { look.down(id, x, y); wait(80); look.up(id, x, y); };
    tapAt(1, 100, 100);
    wait(150);
    tapAt(2, 110, 104); // a second finger-fall near the first: a double tap
    wait(150);
    tapAt(3, 104, 98); // and a third: hammering at something
    expect(calls.tap).toEqual([[100, 100], [110, 104, 2], [104, 98, 3]]);
    wait(600);
    tapAt(4, 104, 98); // after a pause it starts again
    wait(150);
    tapAt(5, 300, 100); // too far from the last to follow on
    expect(calls.tap.slice(3)).toEqual([[104, 98], [300, 100]]);
  });

  it('pinches to zoom with two fingers and goes back to turning with the one that stays', async () => {
    const { look, calls } = await setup();
    look.down(1, 100, 100);
    look.down(2, 200, 100);
    look.move(2, 260, 100); // spreading apart
    expect(calls.zoom.length).toBe(1);
    expect(calls.zoom[0]).toBeLessThan(0); // closer
    expect(calls.orbit).toEqual([]); // a pinch does not swing the view about
    look.up(2, 260, 100);
    expect(calls.tap).toEqual([]); // the second finger of a pinch is not a tap
    look.move(1, 160, 100);
    expect(calls.orbit.length).toBeGreaterThan(0);
    look.up(1, 160, 100);
    expect(calls.tap).toEqual([]);
  });
});

describe('the run button', () => {
  it('runs while held, and a quick tap keeps it running until the next tap', async () => {
    const { createRunLatch } = await import('../../src/ui/controls/touch-look.js');
    let t = 0;
    const run = createRunLatch(() => t);
    expect(run.on).toBe(false);
    run.press();
    expect(run.on).toBe(true);
    t += 800;
    run.release(); // a long hold stops when the finger lifts
    expect(run.on).toBe(false);
    run.press(); t += 120; run.release(); // a tap latches it: no third finger needed
    expect(run.on).toBe(true);
    expect(run.latched).toBe(true);
    t += 5000;
    run.press(); t += 120; run.release();
    expect(run.on).toBe(false);
    run.press(); t += 100; run.release();
    run.clear();
    expect(run.on).toBe(false);
  });
});

describe('gear presentation', () => {
  it('shows the fixed stat and rank of a wearable in its tooltip', async () => {
    const { tipFor } = await import('../../src/ui/hud/hud.js');
    const plain = tipFor({ id: 'copper_helmet', n: 1 });
    expect(plain.name).toBe('Copper helmet');
    expect(plain.stats).toContainEqual(['Strength', '+3']);
    const ranked = tipFor({ id: 'copper_helmet', n: 1, u: 2 });
    expect(ranked.name).toBe('Copper helmet +2');
    expect(ranked.stats).toContainEqual(['Strength', '+5']);
    expect(tipFor({ id: 'woven_bag', n: 1 }).stats.some(([label]) => label === 'Strength')).toBe(false);
    // a pickaxe's own Strength line is its mining power, not a gear bonus
    expect(tipFor({ id: 'iron_pickaxe', n: 1 }).stats).toContainEqual(['Strength', 3]);
  });

  it('redraws a slot when only its rank changes', async () => {
    const { slotSignature } = await import('../../src/ui/hud/hud.js');
    expect(slotSignature({ id: 'copper_helmet', n: 1 })).not.toBe(slotSignature({ id: 'copper_helmet', n: 1, u: 1 }));
    expect(slotSignature(null)).toBe('');
  });

  it('writes base and gear apart on the character sheet', async () => {
    const { statLine } = await import('../../src/ui/menus/sheet.js');
    expect(statLine('Strength', 6, 2)).toBe('Strength 6 (+2 gear)');
    expect(statLine('Agility', 4, 0)).toBe('Agility 4');
  });

  it('describes the next armor upgrade for the Enhance tab', async () => {
    const { gearUpgradeView } = await import('../../src/ui/equipment/gear-view.js');
    const count = (have) => (id) => have[id] ?? 0;
    expect(gearUpgradeView({ id: 'copper_helmet', n: 1 }, count({ copper_bar: 1, crystal: 1 }))).toEqual({
      name: 'Copper helmet', rank: 0, stat: 'Strength', now: 3, next: 4, maxed: false, can: true,
      cost: [['copper_bar', 1, 1], ['crystal', 1, 1]], label: 'Upgrade to +1',
    });
    expect(gearUpgradeView({ id: 'copper_helmet', n: 1, u: 1 }, count({ iron_bar: 1 }))).toMatchObject({ rank: 1, now: 4, next: 5, can: false, cost: [['iron_bar', 2, 1], ['golem_core', 1, 0]], label: 'Upgrade to +2' });
    expect(gearUpgradeView({ id: 'copper_helmet', n: 1, u: 3 }, count({}))).toMatchObject({ rank: 3, now: 6, next: 6, maxed: true, can: false, cost: [], label: 'Fully upgraded' });
    expect(gearUpgradeView({ id: 'woven_bag', n: 1 }, count({}))).toBe(null);
    expect(gearUpgradeView(null, count({}))).toBe(null);
  });
});

describe('character outfit rendering', () => {
  it('resolves six distinct starter cuts and twenty distinct craftable visuals', async () => {
    const { outfitVisual } = await import('../../src/render/characters/characters.js');
    const { OUTFIT_LIST, STARTER_CUTS } = await import('../../src/game/equipment/outfits.js');
    const starter = STARTER_CUTS.map(([id]) => outfitVisual(null, id));
    expect(new Set(starter.map((visual) => JSON.stringify(visual.details))).size).toBe(6);
    expect(outfitVisual('not_real', 'trail')).toMatchObject({ id: 'trail', outfit: false });
    const crafted = OUTFIT_LIST.map((outfit) => outfitVisual(outfit.id));
    expect(new Set(crafted.map((visual) => JSON.stringify([visual.details, visual.primary, visual.secondary, visual.accent]))).size).toBe(20);
  });

  it('reuses outfit meshes and keeps armor layered without breaking hidden hair', async () => {
    const { PlayerModel } = await import('../../src/render/characters/characters.js');
    const { DEFAULT_LOOK } = await import('../../src/game/equipment/looks.js');
    const model = new PlayerModel({ ...DEFAULT_LOOK, style: 'spiky', accessory: 'scarf' });
    const children = model.frame.children.length;
    const meshes = model.outfitMeshes;

    model.applyLook({ ...DEFAULT_LOOK, style: 'spiky', accessory: 'scarf', outfit: 'worldheart_raiment' });
    expect(model.frame.children.length).toBe(children);
    expect(model.outfitMeshes).toBe(meshes);
    expect(meshes.some((mesh) => mesh.visible)).toBe(true);
    model.setArmor([0xb8c0c8, 0xb8c0c8, 0xb8c0c8, null]);
    expect(model.armorParts[0][0].visible).toBe(true);
    expect(model.armorParts[1][0].visible).toBe(true);
    expect(meshes.some((mesh) => mesh.visible)).toBe(true);
    expect(model.hairPieces.spikeA.visible).toBe(false);
    model.setArmor([null, null, null, null]);
    expect(model.hairPieces.spikeA.visible).toBe(true);
    expect(model.accessoryPieces.scarf.some((mesh) => mesh.visible)).toBe(true);
  });
});

describe('the journal keeps up with the game', () => {
  it('has a page for every vehicle that can be built, with its frame, parts and range', async () => {
    const { BUILDABLE, vehicleFacts, VEHICLE_PIECES } = await import('../../src/ui/story/chronicle-facts.js');
    const { VEHICLES } = await import('../../src/game/simulation/vehicle-rules.js');
    const { ITEMS } = await import('../../src/game/equipment/items.js');
    expect(BUILDABLE).toEqual(expect.arrayContaining(['trail_cart', 'boat', 'submarine', 'motorbike', 'car', 'tractor', 'tank']));
    for (const kind of BUILDABLE) {
      const f = vehicleFacts(kind);
      expect(f.name).toBe(ITEMS[kind].name);
      expect(f.frame).toBe(ITEMS[VEHICLES[kind].frame].name);
      expect(f.parts.length).toBe(VEHICLES[kind].parts.length);
      expect(f.goes).toBeTruthy();
      expect(f.speed).toBeGreaterThan(0);
      expect(VEHICLE_PIECES.has(VEHICLES[kind].frame)).toBe(true);
    }
    expect(vehicleFacts('boat').range).toBe(null); // wind and oars
    expect(vehicleFacts('car').range).toBeGreaterThan(1000);
    expect(vehicleFacts('tank').inside).toBe(true);
    expect(vehicleFacts('tractor').climbs).toBe(true);
    expect(vehicleFacts('car').parts).toContain('2 × Wheeled axle');
  });

  it('says how each craftable thing is made, and what each kind of country holds', async () => {
    const { madeFrom, placeFacts } = await import('../../src/ui/story/chronicle-facts.js');
    const { RECIPES } = await import('../../src/game/equipment/crafting.js');
    const { BIOMES } = await import('../../src/world/terrain/biomes.js');
    for (const r of RECIPES) {
      const made = madeFrom(r.out);
      expect(made, r.out).toBeTruthy();
      expect(made.needs.length).toBeGreaterThan(0);
    }
    expect(madeFrom('stick')).toEqual({ at: null, makes: 2, needs: ['1 wood'] });
    expect(madeFrom('bread').at).toBe('campfire');
    expect(madeFrom('stone')).toBe(null); // found, not made
    for (const biome of Object.keys(BIOMES)) {
      const facts = placeFacts(biome);
      if (biome !== 'ocean') expect(facts.found.length, biome).toBeGreaterThan(0);
      expect(Array.isArray(facts.animals)).toBe(true);
    }
    expect(placeFacts('ocean').found).toEqual(expect.arrayContaining(['Kelp', 'Clam', 'Coral']));
    expect(placeFacts('meadow').found).toContain('Treasure chest');
    expect(placeFacts('meadow').animals).toContain('hen');
  });
});

describe('vehicle status and the Use button', () => {
  const state = (over = {}) => ({ powered: true, fuel: 50, fuelCapacity: 100, fuelShare: 0.5, hp: 60, maxHp: 60, hpShare: 1, disabled: false, empty: false, infinite: false, ...over });

  it('shows fuel and condition as percentages, and warns when either runs low', async () => {
    const { vehicleMeters } = await import('../../src/ui/equipment/vehicle-view.js');
    expect(vehicleMeters(null)).toBe(null);
    expect(vehicleMeters(state())).toEqual({ fuel: { text: '50%', share: 0.5, low: false }, condition: { text: '100%', share: 1, low: false } });
    expect(vehicleMeters(state({ fuelShare: 0.2, hpShare: 0.25 }))).toEqual({ fuel: { text: '20%', share: 0.2, low: true }, condition: { text: '25%', share: 0.25, low: true } });
    expect(vehicleMeters(state({ fuelShare: 0.004, empty: false }))).toMatchObject({ fuel: { text: '1%' } }); // never 0% while it still runs
    expect(vehicleMeters(state({ fuel: 0, fuelShare: 0, empty: true }))).toMatchObject({ fuel: { text: '0%', share: 0, low: true } });
  });

  it('leaves Fuel off a sailboat and shows it as endless for developers', async () => {
    const { vehicleMeters } = await import('../../src/ui/equipment/vehicle-view.js');
    expect(vehicleMeters(state({ powered: false, fuel: 0, fuelCapacity: 0, fuelShare: 0 })).fuel).toBe(null);
    expect(vehicleMeters(state({ infinite: true, fuel: 0, fuelShare: 0 })).fuel).toEqual({ text: '∞', share: 1, low: false });
  });

  it('names what Use does around a vehicle the same for keyboard and phone', async () => {
    const { vehicleUseLabel } = await import('../../src/ui/equipment/vehicle-view.js');
    const game = ({ riding = null, near = null, action = null } = {}) => ({ vehicle: riding, vehicleNear: () => near, vehicleAction: () => action });
    expect(vehicleUseLabel(game({ riding: { kind: 'car' }, action: { action: 'refuel', label: 'Refuel' } }))).toBe('Refuel'); // a canister in hand fills what you ride
    expect(vehicleUseLabel(game())).toBe(null); // nothing to do with vehicles: Use means something else
    expect(vehicleUseLabel(game({ near: { kind: 'car' }, action: { action: 'repair', label: 'Repair' } }))).toBe('Repair');
    expect(vehicleUseLabel(game({ near: { kind: 'car' }, action: { action: 'refuel', label: 'Refuel' } }))).toBe('Refuel');
    expect(vehicleUseLabel(game({ near: { kind: 'car' }, action: { action: 'board', label: 'Board' } }))).toBe('Board');
    expect(vehicleUseLabel(game({ near: { kind: 'car' }, action: { action: 'disabled', label: 'Needs repair' } }))).toBe('Needs repair');
    expect(vehicleUseLabel(game({ near: { kind: 'car', stage: 1 }, action: { action: 'fit', label: 'Fit part' } }))).toBe('Fit part');
    expect(vehicleUseLabel(game({ riding: { kind: 'car' } }))).toBe('Get off');
    expect(vehicleUseLabel(game({ riding: { kind: 'plane', air: 2 } }))).toBe('Land');
    expect(vehicleUseLabel(game({ riding: { kind: 'plane' } }))).toBe('Get off');
  });

  it('does what the label says when Use is pressed', async () => {
    const { useVehicle } = await import('../../src/ui/equipment/vehicle-view.js');
    const calls = [];
    const game = (action, riding = null) => ({
      vehicle: riding, vehicleNear: () => (action ? { kind: 'car' } : null), vehicleAction: () => (action ? { action, label: action } : null),
      dismount: () => calls.push('dismount'), repairVehicle: () => calls.push('repair'), refuel: () => calls.push('refuel'),
      fitPart: () => calls.push('fit'), board: () => calls.push('board'),
    });
    expect(useVehicle(game(null))).toBe(false); // not a vehicle matter: the caller carries on
    for (const action of ['repair', 'refuel', 'fit', 'board', 'disabled']) expect(useVehicle(game(action))).toBe(true);
    expect(useVehicle(game('board', { kind: 'car' }))).toBe(true);
    expect(useVehicle(game('refuel', { kind: 'car' }))).toBe(true);
    expect(calls).toEqual(['repair', 'refuel', 'fit', 'board', 'board', 'dismount', 'refuel']); // boarding a wreck is what says it needs repair
  });
});

describe('Use acts on what is in front of the character', () => {
  // the character at (10.5, 10.5) facing +z; a tile is its corner, a body its middle
  const tile = (x, z, label) => ({ x: x + 0.5, z: z + 0.5, label, gap: null });
  const pick = async (things, facing = 0) => {
    const { inFront, tileGap } = await import('../../src/ui/controls/use-target.js');
    return inFront(things.map((t) => ({ ...t, gap: t.gap ?? tileGap(t.x - 0.5, t.z - 0.5, 10.5, 10.5) })), 10.5, 10.5, facing)?.label ?? null;
  };

  it('takes the pack the character stands on, even with a trader just ahead', async () => {
    const trader = { x: 10.5, z: 11.8, gap: 1, label: 'Trade' };
    expect(await pick([trader, tile(10, 10, 'Take')])).toBe('Take');
    expect(await pick([trader, tile(10, 10, 'Take')], Math.PI)).toBe('Take'); // whichever way they face
  });

  it('prefers what is ahead over something as near behind or beside', async () => {
    const trader = { x: 10.5, z: 11.8, gap: 1, label: 'Trade' };
    expect(await pick([trader, tile(10, 9, 'Take')])).toBe('Trade'); // the pack is behind
    expect(await pick([trader, tile(11, 10, 'Open')])).toBe('Trade'); // the chest is beside
    expect(await pick([trader, tile(10, 11, 'Take')])).toBe('Take'); // the pack is ahead and nearer
    expect(await pick([trader, tile(10, 9, 'Take')], Math.PI)).toBe('Take'); // turned round, the pack is ahead
  });

  it('measures a tile from its edge, and has nothing when nothing is at hand', async () => {
    const { tileGap } = await import('../../src/ui/controls/use-target.js');
    expect(tileGap(10, 10, 10.5, 10.5)).toBe(0);
    expect(tileGap(10, 11, 10.5, 10.5)).toBeCloseTo(0.5);
    expect(tileGap(11, 11, 10.5, 10.5)).toBeCloseTo(Math.SQRT1_2);
    expect(await pick([])).toBe(null);
  });
});

describe('the journal knows what lies underground', () => {
  it('lists every ore in the rock, shallowest first, and which only lie under the harsh regions', async () => {
    const { underground, rockUnder } = await import('../../src/ui/story/chronicle-facts.js');
    const { MATERIALS } = await import('../../src/world/terrain/blocks.js');
    const { ITEMS } = await import('../../src/game/equipment/items.js');
    const ores = underground();
    expect(ores.map((o) => o.item)).toEqual(expect.arrayContaining(['coal', 'copper_ore', 'iron_ore', 'silver_ore', 'gold_ore', 'diamond', 'starmetal_ore', 'crystal', 'rimeglass', 'emberglass']));
    expect(ores.length).toBe(Object.values(MATERIALS).filter((m) => m.minDepth !== undefined).length);
    for (let i = 1; i < ores.length; i++) expect(ores[i].depth).toBeGreaterThanOrEqual(ores[i - 1].depth);
    for (const o of ores) expect(ITEMS[o.item], o.item).toBeTruthy();
    expect(ores.at(-1).item).toBe('starmetal_ore'); // deepest of all
    // the regions' glass is only under them
    expect(rockUnder('meadow').ores.some((o) => o.item === 'rimeglass')).toBe(false);
    expect(rockUnder('winter').ores.some((o) => o.item === 'rimeglass')).toBe(true);
    expect(rockUnder('volcano').ores.some((o) => o.item === 'emberglass')).toBe(true);
    expect(rockUnder('volcano').ores.some((o) => o.item === 'rimeglass')).toBe(false);
    expect(rockUnder('mountain').rich).toBe(true);
    expect(rockUnder('meadow').rich).toBe(false);
  });
});

describe('creator look history', () => {
  const setup = async () => {
    const { createLookHistory } = await import('../../src/ui/menus/creator-history.js');
    const { DEFAULT_LOOK } = await import('../../src/game/equipment/looks.js');
    return { createLookHistory, DEFAULT_LOOK };
  };

  it('undoes and redoes whole appearance steps with cloned, normalized snapshots', async () => {
    const { createLookHistory, DEFAULT_LOOK } = await setup();
    const history = createLookHistory(DEFAULT_LOOK);
    expect(history.canUndo).toBe(false);
    expect(history.canRedo).toBe(false);
    const edit = { ...DEFAULT_LOOK, style: 'locs', beard: 'full' };
    history.push(edit);
    edit.style = 'bald'; // later mutation of the live look must not rewrite history
    expect(history.canUndo).toBe(true);
    expect(history.undo()).toEqual(DEFAULT_LOOK);
    expect(history.canRedo).toBe(true);
    expect(history.redo()).toEqual({ ...DEFAULT_LOOK, style: 'locs', beard: 'full' });
    expect(history.redo()).toBe(null);
    const snapshot = history.undo();
    snapshot.style = 'mohawk';
    expect(history.redo().style).toBe('locs');
    history.push({ ...DEFAULT_LOOK, style: 'not-real', skin: -4 });
    expect(history.undo()).toEqual({ ...DEFAULT_LOOK, style: 'locs', beard: 'full' });
  });

  it('drops the redo line after a new action and ignores a no-op', async () => {
    const { createLookHistory, DEFAULT_LOOK } = await setup();
    const history = createLookHistory(DEFAULT_LOOK);
    history.push({ ...DEFAULT_LOOK, style: 'bun' });
    history.undo();
    expect(history.canRedo).toBe(true);
    history.push({ ...DEFAULT_LOOK, style: 'waves' });
    expect(history.canRedo).toBe(false);
    expect(history.undo()).toEqual(DEFAULT_LOOK);
    history.push(DEFAULT_LOOK); // nothing changed: not a step
    expect(history.canUndo).toBe(false);
  });

  it('makes Reset one undoable step back to the default look', async () => {
    const { createLookHistory, DEFAULT_LOOK } = await setup();
    const history = createLookHistory({ ...DEFAULT_LOOK, build: 'broad', hair: 0x278b8b });
    expect(history.reset()).toEqual(DEFAULT_LOOK);
    expect(history.canUndo).toBe(true);
    expect(history.undo()).toEqual({ ...DEFAULT_LOOK, build: 'broad', hair: 0x278b8b });
    expect(history.redo()).toEqual(DEFAULT_LOOK);
  });

  it('starts every history fresh', async () => {
    const { createLookHistory, DEFAULT_LOOK } = await setup();
    const a = createLookHistory(DEFAULT_LOOK);
    a.push({ ...DEFAULT_LOOK, style: 'bun' });
    const b = createLookHistory(a.current);
    expect(b.canUndo).toBe(false);
    expect(b.canRedo).toBe(false);
    expect(b.undo()).toBe(null);
  });
});

describe('creator wardrobe view', () => {
  it('lists all twenty designs as cards with written rarity and perk', async () => {
    const { wardrobeCards } = await import('../../src/ui/equipment/wardrobe-view.js');
    const cards = wardrobeCards({ unlocked: new Set() });
    expect(cards).toHaveLength(20);
    expect(cards.every((card) => card.locked && card.state === 'locked' && card.canPreview && !card.canApply)).toBe(true);
    expect(cards[0]).toMatchObject({ id: 'foragers_wrap', rarityLabel: 'Normal', perk: '+1 Agility' });
    expect(cards.at(-1)).toMatchObject({ id: 'skyfire_sovereign', rarityLabel: 'Mythic', perk: '+6 Strength' });
    expect(cards[0].status).toMatch(/craft in this world to unlock/i);
  });

  it('filters by rarity and treats an unknown filter as All', async () => {
    const { wardrobeCards, WARDROBE_FILTERS } = await import('../../src/ui/equipment/wardrobe-view.js');
    expect(WARDROBE_FILTERS.map(([, label]) => label)).toEqual(['All', 'Normal', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mythic']);
    expect(wardrobeCards({ rarity: 'normal' })).toHaveLength(4);
    expect(wardrobeCards({ rarity: 'mythic' }).map((c) => c.id)).toEqual(['worldheart_raiment', 'skyfire_sovereign']);
    expect(wardrobeCards({ rarity: 'bogus' })).toHaveLength(20);
  });

  it('marks unlocked, applied and previewing designs without ever applying a locked one', async () => {
    const { wardrobeCards } = await import('../../src/ui/equipment/wardrobe-view.js');
    const unlocked = new Set(['foragers_wrap', 'trailhand_vest']);
    const cards = wardrobeCards({ unlocked, applied: 'foragers_wrap', preview: 'skyfire_sovereign' });
    const by = Object.fromEntries(cards.map((c) => [c.id, c]));
    expect(by.foragers_wrap).toMatchObject({ state: 'applied', locked: false, canApply: false, status: 'Applied' });
    expect(by.trailhand_vest).toMatchObject({ state: 'apply', locked: false, canApply: true, status: 'Apply' });
    expect(by.skyfire_sovereign).toMatchObject({ state: 'locked', locked: true, previewing: true, canApply: false });
    expect(cards.filter((c) => c.previewing)).toHaveLength(1);
    // an applied id that is not unlocked is not shown as applied
    expect(wardrobeCards({ unlocked: new Set(), applied: 'skyfire_sovereign' }).some((c) => c.state === 'applied')).toBe(false);
  });
});

describe('creator choice labels', () => {
  it('gives every colour a name and every choice a pressed state with visible text', async () => {
    const { choiceModels } = await import('../../src/ui/equipment/wardrobe-view.js');
    const { LOOK_COLOURS, LOOK_CHOICES, LOOK_LABELS, COLOUR_NAMES, DEFAULT_LOOK } = await import('../../src/game/equipment/looks.js');
    for (const [key, list] of Object.entries(LOOK_COLOURS)) {
      for (const c of list) expect(COLOUR_NAMES[c], `${key} ${c.toString(16)}`).toBeTruthy();
      const models = choiceModels(key, DEFAULT_LOOK);
      expect(models).toHaveLength(list.length);
      expect(new Set(models.map((m) => m.ariaLabel)).size).toBe(list.length);
      expect(models.every((m) => m.ariaLabel.startsWith(LOOK_LABELS[key] + ' '))).toBe(true);
      expect(models.filter((m) => m.ariaPressed === 'true')).toHaveLength(1);
      expect(models.find((m) => m.selected).text).toMatch(/selected/i);
    }
    for (const key of Object.keys(LOOK_CHOICES)) {
      const models = choiceModels(key, DEFAULT_LOOK);
      expect(models).toHaveLength(LOOK_CHOICES[key].length);
      expect(models.filter((m) => m.selected)).toHaveLength(1);
      expect(models.every((m) => m.ariaPressed === (m.selected ? 'true' : 'false'))).toBe(true);
    }
  });
});

describe('outfit crafting and equipment presentation', () => {
  it('routes outfits to Clothing, bags to Bags, protective armor to Armor, and stations to Stations', async () => {
    const { categoryOf, TABS } = await import('../../src/ui/menus/panels.js');
    const { RECIPES } = await import('../../src/game/equipment/crafting.js');
    const { OUTFIT_LIST } = await import('../../src/game/equipment/outfits.js');
    const { ITEMS } = await import('../../src/game/equipment/items.js');

    expect(TABS).toContainEqual(['stations', 'Stations']);
    expect(TABS).toContainEqual(['bags', 'Bags']);

    for (const outfit of OUTFIT_LIST) {
      const recipe = RECIPES.find((r) => r.out === outfit.id);
      expect(recipe, outfit.id).toBeTruthy();
      expect(categoryOf(recipe), outfit.id).toBe('clothing');
    }
    const bagRecipes = RECIPES.filter((r) => ITEMS[r.out]?.bag || ITEMS[r.out]?.armor === 'back');
    expect(bagRecipes.map((r) => r.out).sort()).toEqual([
      'huge_bag', 'infinite_bag', 'large_bag', 'rime_pack', 'trail_pack', 'woven_bag',
    ]);
    for (const recipe of bagRecipes) {
      expect(categoryOf(recipe), recipe.out).toBe('bags');
    }
    for (const recipe of RECIPES.filter((r) => ITEMS[r.out]?.armor && !ITEMS[r.out]?.bag && ITEMS[r.out]?.armor !== 'back')) {
      expect(categoryOf(recipe), recipe.out).toBe('armor');
    }

    const stationIds = ['workbench', 'campfire', 'chart_table', 'bed', 'chest', 'cabinet', 'irrigator', 'lantern', 'lamp'];
    for (const id of stationIds) {
      const recipe = RECIPES.find((r) => r.out === id);
      expect(recipe, id).toBeTruthy();
      expect(categoryOf(recipe), id).toBe('stations');
    }
    for (const id of ['wood_wall', 'stone_wall', 'plank_block', 'brick_block', 'glass_block', 'glass_pane', 'door', 'stairs', 'fence']) {
      const recipe = RECIPES.find((r) => r.out === id);
      expect(recipe, id).toBeTruthy();
      expect(categoryOf(recipe), id).toBe('build');
    }
  });

  it('groups every known armor set into six head-to-feet pieces, including unlocked Guild rank sets, and keeps standalone armor separate from bags', async () => {
    const { categoryOf } = await import('../../src/ui/menus/panels.js');
    const { armorSetGroups } = await import('../../src/ui/equipment/gear-view.js');
    const { RECIPES } = await import('../../src/game/equipment/crafting.js');
    const { SET_LIST } = await import('../../src/game/equipment/sets.js');
    const { ITEMS } = await import('../../src/game/equipment/items.js');
    const { Game } = await import('../../src/game/simulation/game.js');

    const g = new Game({ seed: 1 });
    const craftableSets = SET_LIST.filter((s) => !s.rank && !s.creatureTier && !s.questSet);
    const freshKnown = RECIPES.filter((r) => categoryOf(r) === 'armor' && g.knowsRecipe(r));
    const { sets: freshSets, other } = armorSetGroups(freshKnown);

    expect(freshSets.map((s) => s.id)).toEqual(craftableSets.map((s) => s.id));
    for (const group of freshSets) {
      expect(group.pieces).toHaveLength(6);
      expect(group.pieces.map((r) => ITEMS[r.out].armor)).toEqual(['head', 'shoulders', 'body', 'arms', 'legs', 'feet']);
      expect(group.visiblePieces).toEqual(group.pieces);
      expect(group.total).toBe(6);
      expect(group.rank).toBe(null);
      expect(ITEMS[group.iconId].armor).toBe('body');
    }
    expect(other.map((r) => r.out).sort()).toEqual(['diving_mask']);

    // Receiving a Guild rank armor piece registers that rank set in the Armor tab groups
    g.give('rank_e_helm', 1);
    const afterRankE = armorSetGroups(RECIPES.filter((r) => categoryOf(r) === 'armor' && g.knowsRecipe(r)));
    const fledgling = afterRankE.sets.find((s) => s.id === 'fledgling');
    expect(fledgling).toMatchObject({ id: 'fledgling', name: 'Fledgling', rank: 'E', total: 6, iconId: 'rank_e_cuirass' });
    expect(fledgling.pieces.map((r) => ITEMS[r.out].armor)).toEqual(['head', 'shoulders', 'body', 'arms', 'legs', 'feet']);

    // Passing all armor recipes groups all 19 craftable & Guild rank sets (creature-tier sets are drop-only)
    const allArmorRecipes = RECIPES.filter((r) => categoryOf(r) === 'armor');
    expect(armorSetGroups(allArmorRecipes).sets.map((s) => s.id)).toEqual(SET_LIST.filter((s) => !s.creatureTier && !s.questSet).map((s) => s.id));

    const ready = new Map(freshKnown.map((r) => [r, r.out === 'copper_gauntlets' || r.out === 'diving_mask']));
    const filtered = armorSetGroups(freshKnown, ready, { onlyReady: true });
    expect(filtered.sets.map((s) => s.id)).toEqual(['copper']);
    expect(filtered.sets[0].craftableCount).toBe(1);
    expect(filtered.sets[0].visiblePieces.map((r) => r.out)).toEqual(['copper_gauntlets']);
    expect(filtered.other.map((r) => r.out)).toEqual(['diving_mask']);
  });

  it('sorts Clothing Normal to Mythic then by name, keeping armor ahead and ready-first', async () => {
    const { sortClothing } = await import('../../src/ui/equipment/gear-view.js');
    const { RECIPES } = await import('../../src/game/equipment/crafting.js');
    const { OUTFITS, RARITIES } = await import('../../src/game/equipment/outfits.js');
    const clothing = RECIPES.filter((r) => OUTFITS[r.out] || r.out === 'copper_helmet' || r.out === 'woven_hat');
    const shuffled = [...clothing].reverse();
    const ready = new Map(clothing.map((r) => [r, r.out === 'woven_hat']));
    const sorted = sortClothing(shuffled, ready);
    const outfits = sorted.filter((r) => OUTFITS[r.out]);
    expect(sorted.slice(0, 2).map((r) => r.out)).toEqual(['woven_hat', 'copper_helmet']);
    expect(sorted.slice(2)).toEqual(outfits);
    const order = Object.keys(RARITIES);
    const keys = outfits.map((r) => [order.indexOf(OUTFITS[r.out].rarity), OUTFITS[r.out].name]);
    expect(keys).toEqual([...keys].sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1])));
    expect(outfits).toHaveLength(20);
  });

  it('writes the rarity, fixed perk, effects, and unlock on an outfit recipe and nothing on other recipes', async () => {
    const { outfitRecipeView } = await import('../../src/ui/equipment/gear-view.js');
    expect(outfitRecipeView('skyfire_sovereign')).toMatchObject({
      rarity: 'mythic',
      label: 'Mythic',
      perk: '+6 Strength',
      text: 'Outfit perk +6 Strength',
      pips: 6,
    });
    expect(outfitRecipeView('skyfire_sovereign').effectText).toContain('Fire & Water Walking');
    expect(outfitRecipeView('skyfire_sovereign').unlockLabel).toBeTruthy();
    expect(outfitRecipeView('foragers_wrap')).toMatchObject({ label: 'Normal', perk: '+1 Agility', pips: 1, unlockLabel: null });
    expect(outfitRecipeView('copper_helmet')).toBe(null);
  });

  it('tells outfit perks apart from armor gear and ranks in tooltips', async () => {
    const { tipFor, secondaryVerb } = await import('../../src/ui/hud/hud.js');
    const { ITEMS } = await import('../../src/game/equipment/items.js');
    const tip = tipFor({ id: 'copperstitch_coat', n: 1, u: 3, e: 'ember' });
    expect(tip.name).toBe('Copperstitch Coat');
    expect(tip.kind).toBe('Outfit · Uncommon');
    expect(tip.stats).toEqual([['Outfit perk', '+2 Vitality']]);
    expect(tip.enh).toBe(null);
    expect(tip.stats.some(([label]) => label === 'Armor')).toBe(false);
    expect(secondaryVerb(ITEMS.copperstitch_coat)).toBe('Wear');
    // armor tooltips keep their own presentation
    expect(tipFor({ id: 'copper_helmet', n: 1 }).kind).toBe('Worn on the head');
  });

  it('names the right-click of a treasure map in the PC hint line', async () => {
    const { secondaryVerb } = await import('../../src/ui/hud/hud.js');
    const { ITEMS } = await import('../../src/game/equipment/items.js');
    expect(secondaryVerb(ITEMS.treasure_map)).toBe('Mark treasure');
  });

  it('gives the physical Outfit its own slot outside the armor slots', async () => {
    const { wornView } = await import('../../src/ui/equipment/gear-view.js');
    const { ARMOR_SLOTS, ARMOR_SHOWN } = await import('../../src/game/equipment/items.js');
    expect(ARMOR_SLOTS).not.toContain('outfit');
    expect(ARMOR_SLOTS).not.toContain('Outfit');
    const view = wornView({ armor: [null, { id: 'copper_chestplate', n: 1 }, null, null], outfit: { id: 'foragers_wrap', n: 1 } });
    expect(view.armor.map((s) => s.label)).toEqual(['head', 'shoulders', 'body', 'arms', 'legs', 'feet', 'back']);
    expect(view.armor.map((s) => s.index)).toEqual(ARMOR_SHOWN);
    expect(view.armor[2].slot).toEqual({ id: 'copper_chestplate', n: 1 });
    expect([...ARMOR_SHOWN].sort()).toEqual(ARMOR_SLOTS.map((_, i) => i));
    expect(view.outfit).toEqual({ label: 'Outfit', slot: { id: 'foragers_wrap', n: 1 }, empty: 'Nothing worn as an outfit. Its perk is active while worn; change its look in Character.' });
    expect(wornView({ armor: [], outfit: null }).outfit.slot).toBe(null);
  });

  it('builds a repair view model for damaged armor and shows durability on armor tooltips', async () => {
    const { gearRepairView } = await import('../../src/ui/equipment/gear-view.js');
    const { tipFor } = await import('../../src/ui/hud/hud.js');
    const { ITEMS } = await import('../../src/game/equipment/items.js');
    const count = (have) => (id) => have[id] ?? 0;
    expect(gearRepairView({ id: 'copper_shoulders', n: 1 }, count({}))).toBe(null);
    expect(gearRepairView({ id: 'copper_shoulders', n: 1, d: 120 }, count({ repair_kit: 1 }))).toEqual({
      left: 120, max: ITEMS.copper_shoulders.uses, can: true, cost: [['repair_kit', 1, 1]],
    });
    expect(gearRepairView({ id: 'woven_shoulders', n: 1, d: 50 }, count({ fiber: 1 }))).toEqual({
      left: 50, max: ITEMS.woven_shoulders.uses, can: false, cost: [['fiber', 2, 1]],
    });
    const tip = tipFor({ id: 'copper_shoulders', n: 1, d: 180 });
    expect(tip.kind).toBe('Worn on the shoulders');
    expect(tip.stats).toContainEqual(['Uses left', `180 / ${ITEMS.copper_shoulders.uses}`]);
    expect(tip.wear).toBeCloseTo(180 / ITEMS.copper_shoulders.uses);
  });

  it('computes quick-equip button state for armor sets', async () => {
    const { equipSetView } = await import('../../src/ui/equipment/gear-view.js');
    const { SETS } = await import('../../src/game/equipment/sets.js');
    const { ARMOR_SLOTS } = await import('../../src/game/equipment/items.js');
    const emptyArmor = Array(ARMOR_SLOTS.length).fill(null);

    expect(equipSetView(SETS.copper, [], emptyArmor)).toMatchObject({ can: false, label: 'Equip', count: 0 });
    expect(equipSetView(SETS.copper, [{ id: 'copper_helmet', n: 1 }, { id: 'copper_shoulders', n: 1 }], emptyArmor))
      .toMatchObject({ can: true, label: 'Equip', count: 2 });

    const partialWorn = [...emptyArmor];
    partialWorn[ARMOR_SLOTS.indexOf('head')] = { id: 'copper_helmet', n: 1 };
    expect(equipSetView(SETS.copper, [], partialWorn)).toMatchObject({ can: false, label: 'Equipped', count: 0 });

    const fullWorn = [...emptyArmor];
    for (const id of SETS.copper.pieces) {
      const slot = ARMOR_SLOTS.indexOf(id.endsWith('helmet') ? 'head' : id.endsWith('shoulders') ? 'shoulders' : id.endsWith('chestplate') ? 'body' : id.endsWith('gauntlets') ? 'arms' : id.endsWith('greaves') ? 'legs' : 'feet');
      fullWorn[slot] = { id, n: 1 };
    }
    expect(equipSetView(SETS.copper, [], fullWorn)).toMatchObject({ can: false, label: 'Equipped', count: 0, tip: 'Wearing the full Emberforged set' });
  });

  it('draws a tool-style durability life bar on durable armor slots even before taking hits', async () => {
    const { renderSlot } = await import('../../src/ui/hud/hud.js');
    const { setRenderedIcons } = await import('../../src/ui/menus/icons.js');
    const { ITEMS } = await import('../../src/game/equipment/items.js');
    const makeEl = (tag) => ({ tag, children: [], dataset: {}, style: {}, append(...nodes) { this.children.push(...nodes); }, replaceChildren(...nodes) { this.children = [...nodes]; } });
    const prevDoc = globalThis.document;
    globalThis.document = { createElement: makeEl };
    setRenderedIcons((id) => `data:${id}`);
    try {
      const fresh = makeEl('div');
      renderSlot(fresh, { id: 'copper_helmet', n: 1 });
      const bar = fresh.children.find((c) => c.tag === 'u');
      expect(bar).toBeTruthy();
      expect(bar.style.width).toBe('100%');
      expect(bar.style.background).toBe('#7ad04f');

      const low = makeEl('div');
      renderSlot(low, { id: 'copper_helmet', n: 1, d: Math.round(ITEMS.copper_helmet.uses * 0.15) });
      const lowBar = low.children.find((c) => c.tag === 'u');
      expect(lowBar.style.width).toBe('15%');
      expect(lowBar.style.background).toBe('#e8505b');
    } finally {
      globalThis.document = prevDoc;
    }
  });

  it('writes outfit apart from armor gear on the character sheet', async () => {
    const { statLine, statParts, outfitSummary } = await import('../../src/ui/menus/sheet.js');
    expect(statLine('Strength', 6, 2)).toBe('Strength 6 (+2 gear)');
    expect(statLine('Strength', 6, 2, 1)).toBe('Strength 6 (+2 gear) (+1 outfit)');
    expect(statLine('Agility', 4, 0, 3)).toBe('Agility 4 (+3 outfit)');
    expect(statParts(6, 2, 1)).toMatchObject({ base: 6, gear: 2, outfit: 1, total: 9 });
    expect(outfitSummary({ id: 'foragers_wrap', n: 1 })).toBe("Outfit: Forager's Wrap · Normal · +1 Agility");
    expect(outfitSummary(null)).toBe('Outfit: none worn');
  });
});

describe('the journal sorts creatures by tier', () => {
  it('has one section to each tier, Common to Absolute, with every creature in its own', async () => {
    const { creatureSections, creatureWhere } = await import('../../src/ui/story/chronicle-facts.js');
    const { ENEMY_KINDS } = await import('../../src/game/simulation/game.js');
    const { TIERS, LORE, levelOf } = await import('../../src/game/creatures/mythics.js');
    const { BIOMES } = await import('../../src/world/terrain/biomes.js');
    const sections = creatureSections(ENEMY_KINDS);
    expect(sections.map((s) => s.tier)).toEqual(TIERS);
    for (const s of sections) {
      for (const k of s.kinds) expect(ENEMY_KINDS[k].tier, k).toBe(s.tier);
      expect(s.title).toContain(String(s.kinds.length));
    }
    expect(sections.flatMap((s) => s.kinds).sort()).toEqual(Object.keys(ENEMY_KINDS).sort());
    // Mythical holds only the Twelve, by level, and the Behemoth is the highest of the Abominations
    expect(sections.find((s) => s.tier === 'mythical').kinds).toEqual(['griffin', 'kitsune', 'leshy', 'troll', 'sphinx', 'minotaur', 'cyclops', 'kraken', 'jotun', 'mammoth', 'cerberus', 'dragon']);
    expect(sections.find((s) => s.tier === 'abomination').kinds).toEqual(['cinderwyrm', 'stormgiant', 'archon', 'behemoth']);
    // within a tier, by level: the lowest-region Legendary I boss (Lv 24 Cockatrice in Lv 1–35 Meadow) comes first
    const legendary = sections.find((s) => s.tier === 'legendary').kinds, levels = legendary.map((k) => levelOf(k, 'legendary'));
    expect(levelOf(legendary[0], 'legendary')).toBe(24);
    expect(legendary).toContain('hydra');
    expect(legendary.length).toBeGreaterThan(1);
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
    expect(sections.find((s) => s.tier === 'absolute').kinds).toEqual(['titan', 'unmade']); // the roaming Titan, then the true one on its throne
    expect(sections.find((s) => s.tier === 'common').kinds).toContain('mosshound');
    // where each is to be found
    expect(creatureWhere(ENEMY_KINDS.griffin, LORE.griffin, true)).toBe(`Keeps a territory in the ${BIOMES.meadow.name}`);
    expect(creatureWhere(ENEMY_KINDS.titan, LORE.titan, true)).toBe('Keeps a territory in any country');
    expect(creatureWhere(ENEMY_KINDS.kraken, LORE.kraken, false)).toBe(`Something great keeps a territory in the ${BIOMES.ocean.name}.`);
    expect(creatureWhere(ENEMY_KINDS.hydra, LORE.hydra, false)).toBe('Something great keeps a territory in some country.');
    expect(creatureWhere(ENEMY_KINDS.gloomling, LORE.gloomling, true)).toBe(LORE.gloomling.where);
    expect(creatureWhere(ENEMY_KINDS.mosshound, LORE.mosshound, false)).toBe('It keeps to no country. Not yet met.');
  });
});

describe('outfit voxel silhouettes', () => {
  it('gives every craftable design its own set of pieces, several of them beyond the base clothes', async () => {
    const { PlayerModel } = await import('../../src/render/characters/characters.js');
    const { DEFAULT_LOOK } = await import('../../src/game/equipment/looks.js');
    const { OUTFIT_LIST } = await import('../../src/game/equipment/outfits.js');
    const model = new PlayerModel(DEFAULT_LOOK);
    const count = model.frame.children.length + model.legL.children.length + model.armL.children.length;
    const shapes = OUTFIT_LIST.map((outfit) => {
      model.applyLook({ ...DEFAULT_LOOK, outfit: outfit.id });
      const shown = model.outfitMeshes.map((mesh, i) => (mesh.visible ? i : -1)).filter((i) => i >= 0);
      expect(shown.length, outfit.id).toBeGreaterThanOrEqual(3);
      return shown.join();
    });
    expect(new Set(shapes).size).toBe(20);
    // switching designs reuses the same meshes
    expect(model.frame.children.length + model.legL.children.length + model.armL.children.length).toBe(count);
  });

  it('shades every outfit colour in a shadow and a light tone that differ from the mid tone', async () => {
    const { PlayerModel } = await import('../../src/render/characters/characters.js');
    const { DEFAULT_LOOK } = await import('../../src/game/equipment/looks.js');
    const model = new PlayerModel(DEFAULT_LOOK);
    model.applyLook({ ...DEFAULT_LOOK, outfit: 'sunkeeper_vestments' });
    const byChannel = {};
    for (const mesh of model.outfitMeshes) (byChannel[mesh.userData.outfitChannel] ??= new Set()).add(mesh.material.color.getHex());
    for (const name of ['primaryDark', 'secondaryDark', 'secondaryLight', 'accentDark', 'accentLight']) {
      const colours = byChannel[name];
      expect(colours, name).toBeTruthy();
      expect(colours.size, name).toBe(1);
      const mid = [...byChannel[name.replace(/Dark|Light/, '')] ?? []][0];
      if (mid !== undefined) expect(colours.has(mid), name).toBe(false);
    }
  });
});

describe('mobile inventory bar tap details and drag swap', () => {
  const createTouchDom = () => {
    const winListeners = new Map();
    const docListeners = new Map();
    const created = [];
    const makeEl = (tag = 'div', { inHotbar = false, slot = false } = {}) => {
      const classes = new Set(slot ? ['slot'] : []);
      const listeners = new Map();
      const children = [];
      const el = {
        tagName: tag.toUpperCase(),
        style: {},
        dataset: {},
        children,
        set className(v) { classes.clear(); for (const c of String(v).split(/\s+/).filter(Boolean)) classes.add(c); },
        get className() { return [...classes].join(' '); },
        get firstChild() { return children[0] ?? null; },
        innerHTML: '',
        offsetWidth: 160,
        offsetHeight: 80,
        classList: {
          add: (...v) => v.forEach((c) => classes.add(c)),
          remove: (...v) => v.forEach((c) => classes.delete(c)),
          toggle: (c, on) => (on === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (on ? classes.add(c) : classes.delete(c))),
          contains: (c) => classes.has(c),
        },
        append: (...nodes) => children.push(...nodes),
        replaceChildren: (...nodes) => { children.length = 0; children.push(...nodes); },
        cloneNode: () => ({ ...el, children: [...children], dataset: { ...el.dataset } }),
        getBoundingClientRect: () => ({ left: 100, top: 500, width: 44, height: 44 }),
        closest: (sel) => {
          if (sel === '#hotbar') return inHotbar ? { id: 'hotbar' } : null;
          if (sel.includes('.slot') && classes.has('slot')) return el;
          return null;
        },
        addEventListener: (type, fn) => {
          if (!listeners.has(type)) listeners.set(type, []);
          listeners.get(type).push(fn);
        },
        dispatch: (type, ev) => {
          for (const fn of listeners.get(type) ?? []) fn(ev);
        },
      };
      return el;
    };

    let pointTarget = null;
    const prev = {
      document: globalThis.document,
      addEventListener: globalThis.addEventListener,
      removeEventListener: globalThis.removeEventListener,
      innerWidth: globalThis.innerWidth,
      innerHeight: globalThis.innerHeight,
    };

    const addL = (map) => (type, fn) => {
      if (!map.has(type)) map.set(type, []);
      map.get(type).push(fn);
    };
    const remL = (map) => (type, fn) => {
      const list = map.get(type);
      if (!list) return;
      const idx = list.indexOf(fn);
      if (idx >= 0) list.splice(idx, 1);
    };
    const emitWin = (type, ev) => {
      for (const fn of [...(winListeners.get(type) ?? [])]) fn(ev);
    };

    globalThis.innerWidth = 800;
    globalThis.innerHeight = 600;
    globalThis.addEventListener = addL(winListeners);
    globalThis.removeEventListener = remL(winListeners);
    globalThis.document = {
      body: { append: (el) => created.push(el) },
      createElement: (tag) => makeEl(tag),
      addEventListener: addL(docListeners),
      elementFromPoint: () => pointTarget,
    };

    return {
      makeSlot: (opts) => makeEl('div', { slot: true, ...opts }),
      created,
      emitWin,
      setPointTarget: (el) => { pointTarget = el; },
      touchTap: (target, x = 120, y = 520, id = 1) => {
        const downEv = { pointerType: 'touch', pointerId: id, clientX: x, clientY: y, target };
        target.dispatch?.('pointerdown', downEv);
        emitWin('pointerdown', downEv);
        const upEv = { type: 'pointerup', pointerType: 'touch', pointerId: id, clientX: x, clientY: y, target };
        emitWin('pointerup', upEv);
      },
      touchDragTo: (from, to, { sx = 120, sy = 520, ex = 180, ey = 520, id = 2 } = {}) => {
        pointTarget = to;
        const downEv = { pointerType: 'touch', pointerId: id, clientX: sx, clientY: sy, target: from };
        from.dispatch?.('pointerdown', downEv);
        emitWin('pointerdown', downEv);
        emitWin('pointermove', { pointerType: 'touch', pointerId: id, clientX: ex, clientY: ey, target: from });
        emitWin('pointerup', { type: 'pointerup', pointerType: 'touch', pointerId: id, clientX: ex, clientY: ey, target: to });
      },
      restore: () => {
        globalThis.document = prev.document;
        globalThis.addEventListener = prev.addEventListener;
        globalThis.removeEventListener = prev.removeEventListener;
        globalThis.innerWidth = prev.innerWidth;
        globalThis.innerHeight = prev.innerHeight;
      },
    };
  };

  it('shows item details on mobile hotbar tap, toggles off on re-tap, and dismisses on outside tap or drag', async () => {
    const dom = createTouchDom();
    try {
      const { startTooltips } = await import('../../src/ui/hud/tooltip.js');
      startTooltips();
      const tipBox = dom.created.find((el) => el.id === 'tip');
      expect(tipBox).toBeTruthy();

      const slotA = dom.makeSlot({ inHotbar: true });
      slotA.tip = { name: 'Iron Sword', kind: 'Weapon', stats: [['Damage', '12']], note: 'Sharp blade' };
      const slotB = dom.makeSlot({ inHotbar: true });
      slotB.tip = { name: 'Stone Axe', kind: 'Tool', note: 'Chops wood' };
      const emptySlot = dom.makeSlot({ inHotbar: true });
      const worldCanvas = dom.makeSlot({ inHotbar: false });
      worldCanvas.classList.remove('slot');

      // Tapping an item in the inventory bar shows its details card and keeps it visible after pointerup
      dom.touchTap(slotA);
      expect(tipBox.classList.contains('on')).toBe(true);
      expect(tipBox.innerHTML).toContain('Iron Sword');
      expect(tipBox.innerHTML).toContain('Sharp blade');

      // Tapping the same slot again toggles the details card closed
      dom.touchTap(slotA);
      expect(tipBox.classList.contains('on')).toBe(false);

      // Tapping a slot, then another slot switches the card to the new item
      dom.touchTap(slotA);
      expect(tipBox.classList.contains('on')).toBe(true);
      dom.touchTap(slotB);
      expect(tipBox.classList.contains('on')).toBe(true);
      expect(tipBox.innerHTML).toContain('Stone Axe');

      // Tapping an empty slot dismisses the card
      dom.touchTap(emptySlot);
      expect(tipBox.classList.contains('on')).toBe(false);

      // Dragging an item in the inventory bar does not show the details card
      dom.touchDragTo(slotA, slotB);
      expect(tipBox.classList.contains('on')).toBe(false);

      // Tapping outside the inventory bar dismisses an open details card
      dom.touchTap(slotA);
      expect(tipBox.classList.contains('on')).toBe(true);
      dom.touchTap(worldCanvas, 400, 300);
      expect(tipBox.classList.contains('on')).toBe(false);
    } finally {
      dom.restore();
    }
  });

  it('moves items between slots on drag without triggering on a plain tap', async () => {
    const dom = createTouchDom();
    try {
      const { touchDrag } = await import('../../src/ui/controls/dragswap.js');
      const slot1 = dom.makeSlot({ inHotbar: true });
      const img = document.createElement('img');
      img.src = 'sword.png';
      slot1.append(img);
      const slot2 = dom.makeSlot({ inHotbar: true });

      const drops = [];
      touchDrag(slot1, (target) => drops.push(target));

      // Plain tap (< 10px) leaves the item in place
      dom.touchTap(slot1, 120, 520);
      expect(drops).toEqual([]);

      // Dragging >= 10px onto slot2 triggers onDrop(slot2) and clears ghost state
      dom.touchDragTo(slot1, slot2, { sx: 120, sy: 520, ex: 180, ey: 520 });
      expect(drops).toEqual([slot2]);
      expect(slot1.classList.contains('dragging')).toBe(false);
      const ghost = dom.created.find((el) => el.classList.contains('drag-ghost'));
      expect(ghost.style.display).toBe('none');
      expect(ghost.dataset.from).toBe('');
    } finally {
      dom.restore();
    }
  });

  it('allows immediate touch scrolling on scrollable bag slots and arms drag after short hold', async () => {
    vi.useFakeTimers();
    const dom = createTouchDom();
    try {
      const { touchDrag } = await import('../../src/ui/controls/dragswap.js');
      const bagSlot = dom.makeSlot({ inHotbar: false });
      const img = document.createElement('img');
      img.src = 'wood.png';
      bagSlot.append(img);
      const hotbarSlot = dom.makeSlot({ inHotbar: true });

      const drops = [];
      touchDrag(bagSlot, (target) => drops.push(target), { scrollable: true, holdMs: 200 });

      // Scrollable bag slots allow native vertical panning instead of locking touch-action to none
      expect(bagSlot.style.touchAction).toBe('pan-y');

      // Immediate vertical swipe (< holdMs, >= 10px) cancels drag so native scrolling takes over
      dom.touchDragTo(bagSlot, hotbarSlot, { sx: 120, sy: 200, ex: 120, ey: 280, id: 10 });
      expect(drops).toEqual([]);
      expect(bagSlot.classList.contains('dragging')).toBe(false);

      // Immediate horizontal drag on a bag slot arms right away without waiting for holdMs
      dom.touchDragTo(bagSlot, hotbarSlot, { sx: 120, sy: 200, ex: 200, ey: 204, id: 13 });
      expect(drops).toEqual([hotbarSlot]);
      drops.length = 0;

      // Holding steady for holdMs arms drag, locks touchmove scroll, and drops onto the persistent hotbar
      dom.setPointTarget(hotbarSlot);
      bagSlot.dispatch('pointerdown', { pointerType: 'touch', pointerId: 11, clientX: 120, clientY: 200, target: bagSlot });

      // Before holdMs elapses, touchmove does NOT preventDefault so native scrolling stays unblocked
      let preventedBefore = false;
      dom.emitWin('touchmove', { preventDefault: () => { preventedBefore = true; } });
      expect(preventedBefore).toBe(false);

      vi.advanceTimersByTime(220);
      expect(bagSlot.classList.contains('dragging')).toBe(true);

      // Once armed, touchmove calls preventDefault so dragging down to the hotbar will not scroll the bag
      let preventedAfter = false;
      dom.emitWin('touchmove', { preventDefault: () => { preventedAfter = true; } });
      expect(preventedAfter).toBe(true);

      dom.emitWin('pointermove', { pointerType: 'touch', pointerId: 11, clientX: 120, clientY: 520, target: bagSlot });
      dom.emitWin('pointerup', { type: 'pointerup', pointerType: 'touch', pointerId: 11, clientX: 120, clientY: 520, target: hotbarSlot });

      expect(drops).toEqual([hotbarSlot]);
      expect(bagSlot.classList.contains('dragging')).toBe(false);
    } finally {
      vi.useRealTimers();
      dom.restore();
    }
  });

  it('pins the 9-slot hotbar outside .inv-scroll and preserves bag scroll on touch', () => {
    const css = readFileSync(new URL('../../src/ui/menus/style.css', import.meta.url), 'utf8');
    const panelsSrc = readFileSync(new URL('../../src/ui/menus/panels.js', import.meta.url), 'utf8');

    // Inventory card keeps overflow hidden so .inv-scroll scrolls independently above the persistent hotbar-row
    expect(css).toContain('#panel .card.inventory { overflow: hidden; }');
    expect(css).toContain('#panel .inv-scroll { flex: 1 1 auto; min-height: 0; overflow-x: hidden; overflow-y: auto;');
    expect(css).toContain('touch-action: pan-y;');
    expect(css).toContain('#panel .grid.hotbar-row { flex: none;');

    // panels.js puts storage inside .inv-scroll with scrollable touchDrag, keeps hotbar-row pinned on card, and restores .inv-scroll scrollTop
    expect(panelsSrc).toContain("const scrollArea = el('div', 'inv-scroll');");
    expect(panelsSrc).toContain("scrollArea.append(this.grid(inv, range(game.capacity - HOTBAR, HOTBAR), this.chest, 'storage', { scrollable: true }));");
    expect(panelsSrc).toContain("card.append(this.grid(inv, range(HOTBAR), this.chest, 'hotbar-row'));");
    expect(panelsSrc).toContain("this.root.querySelector('.inv-scroll')?.scrollTop ?? 0");
    // Mobile worn armor HUD uses a compact 9-column proportional grid matching the bag and hotbar below
    expect(css).toContain('#panel .worn { display: grid; grid-template-columns: repeat(9, minmax(0, 1fr));');
    expect(css).toContain('@keyframes discard-item-dissolve');
    expect(panelsSrc).toContain("game.endlessBag ? '∞' : game.capacity");
    expect(panelsSrc).toContain("target.classList.contains('trash')");
  });

  it('plays and cleans up the discard dissolve animation and highlights trash on drag-over', async () => {
    vi.useFakeTimers();
    const dom = createTouchDom();
    try {
      const { touchDrag } = await import('../../src/ui/controls/dragswap.js');
      const { playDiscardDissolve } = await import('../../src/ui/menus/panels.js');

      const slot = dom.makeSlot({ inHotbar: true });
      const img = document.createElement('img');
      img.src = 'wood.png';
      slot.append(img);

      const trash = dom.makeSlot({ inHotbar: false });
      trash.classList.add('trash');
      trash.getBoundingClientRect = () => ({ left: 300, top: 80, width: 40, height: 40 });

      const drops = [];
      touchDrag(slot, (target) => drops.push(target));

      // Dragging onto trash toggles .drag-over while hovering and clears it on drop
      dom.setPointTarget(trash);
      slot.dispatch('pointerdown', { pointerType: 'touch', pointerId: 21, clientX: 100, clientY: 200, target: slot });
      dom.emitWin('pointermove', { pointerType: 'touch', pointerId: 21, clientX: 320, clientY: 100, target: slot });
      expect(trash.classList.contains('drag-over')).toBe(true);
      dom.emitWin('pointerup', { type: 'pointerup', pointerType: 'touch', pointerId: 21, clientX: 320, clientY: 100, target: trash });
      expect(trash.classList.contains('drag-over')).toBe(false);
      expect(drops).toEqual([trash]);

      // Dissolve animation mounts floating icon + ring + 8 sparks and auto-removes after 560ms
      let removed = false;
      const origCreate = document.createElement;
      document.createElement = (tag) => {
        const node = origCreate(tag);
        node.style.setProperty = (k, v) => { node.style[k] = v; };
        node.remove = () => { removed = true; };
        return node;
      };
      playDiscardDissolve(trash, { id: 'wood', n: 5 });
      const fx = dom.created.find((el) => el.classList.contains('discard-dissolve'));
      expect(fx).toBeTruthy();
      expect(fx.children.some((c) => c.classList.contains('dissolve-ring'))).toBe(true);
      expect(fx.children.some((c) => c.classList.contains('dissolve-icon'))).toBe(true);
      expect(fx.children.filter((c) => c.classList.contains('dissolve-spark')).length).toBe(8);
      vi.advanceTimersByTime(600);
      expect(removed).toBe(true);
    } finally {
      vi.useRealTimers();
      dom.restore();
    }
  });

  it('keeps the Infinite bag truly unlimited past 72 slots and supports direct trashSlot', async () => {
    const { Inventory } = await import('../../src/game/equipment/inventory.js');
    const { ITEMS, ARMOR_SLOTS } = await import('../../src/game/equipment/items.js');

    expect(ITEMS.infinite_bag.bag).toBe(Infinity);
    const inv = new Inventory(36);
    inv.limit = Infinity;

    // Add 110 non-stacking tools (well beyond the 72-slot initial display floor)
    for (let k = 0; k < 110; k++) {
      expect(inv.add('stone_sword', 1)).toBe(0);
    }
    expect(inv.slots.filter(Boolean).length).toBe(110);
    expect(inv.slots.length).toBeGreaterThanOrEqual(110);

    // Mirror Game.capacity formula for an endless bag: always at least 1 empty row past the last used slot
    const lastUsed = inv.slots.findLastIndex(Boolean);
    const cap = Math.max(72, Math.ceil((lastUsed + 1) / 9) * 9 + 9);
    expect(cap).toBeGreaterThan(110);
    expect(ARMOR_SLOTS.indexOf('back')).toBeGreaterThanOrEqual(0);
  });
});

describe('mobile skill menu labels', () => {
  it('formats short and long active skill names concisely for touch tiles', async () => {
    const { shortSkillName } = await import('../../src/ui/skills/skillbar.js');
    expect(shortSkillName('')).toBe('');
    expect(shortSkillName('Dash')).toBe('Dash');
    expect(shortSkillName('Meteor Fall')).toBe('Meteor Fall');
    expect(shortSkillName("Hunter's Momentum")).toBe('Hunter');
    expect(shortSkillName('Armament Will')).toBe('Armament');
    expect(shortSkillName('Supercalifragilistic')).toBe('Supercalif…');
  });

  it('resolves distinct SVG icons for touch action button verbs', async () => {
    const { actionIconSvg } = await import('../../src/ui/controls/touch-actions.js');
    expect(actionIconSvg('Jump')).toContain('<svg');
    expect(actionIconSvg('Run')).not.toBe(actionIconSvg('Jump'));
    expect(actionIconSvg('Drink')).not.toBe(actionIconSvg('Use'));
    expect(actionIconSvg('Chop')).not.toBe(actionIconSvg('Attack'));
    // the movement buttons' words keep their own icons ("Take off" is not taking an item)
    expect(actionIconSvg('Take off')).toBe(actionIconSvg('Jump'));
    expect(actionIconSvg('Descend')).toBe(actionIconSvg('Dive'));
    expect(actionIconSvg('Boost')).toBe(actionIconSvg('Run'));
  });

  it('names the touch movement buttons for flight, water and vehicles, and hides those that do nothing', async () => {
    const { movementLabels } = await import('../../src/ui/controls/touch-actions.js');
    const on = { vehicle: null, vehicleAir: false, soaring: false, canBoost: false, canSoar: false, airborne: false, swimming: false, submerged: false, waterWalking: false, canSurf: false };
    expect(movementLabels(on)).toEqual({ jump: 'Jump', dive: null, run: 'Run' });
    expect(movementLabels({ ...on, canSoar: true, airborne: true }).jump).toBe('Fly');
    expect(movementLabels({ ...on, soaring: true, canBoost: true })).toEqual({ jump: 'Climb', dive: 'Descend', run: 'Boost' });
    expect(movementLabels({ ...on, swimming: true })).toEqual({ jump: 'Leap', dive: 'Dive', run: null });
    expect(movementLabels({ ...on, swimming: true, submerged: true, canSurf: true })).toEqual({ jump: 'Swim up', dive: 'Swim down', run: 'Surf' });
    expect(movementLabels({ ...on, vehicle: { fly: true } })).toEqual({ jump: 'Take off', dive: null, run: null });
    expect(movementLabels({ ...on, vehicle: { fly: true }, vehicleAir: true })).toEqual({ jump: 'Climb', dive: 'Descend', run: null });
    expect(movementLabels({ ...on, vehicle: { dive: true } })).toEqual({ jump: 'Rise', dive: 'Dive', run: null });
    expect(movementLabels({ ...on, vehicle: { land: true } })).toEqual({ jump: null, dive: null, run: null });
  });

  it('picks the skill-wheel slice a drag points at, slice 0 straight up and clockwise', async () => {
    const { wheelSlice } = await import('../../src/ui/skills/skillwheel.js');
    expect(wheelSlice(0, -50, 9)).toBe(0);
    expect(wheelSlice(50, -2, 9)).toBe(2);
    expect(wheelSlice(6, 50, 9)).toBe(4);
    expect(wheelSlice(-40, -48, 9)).toBe(8);
  });
});

describe('centered skill bar, rotating skill-mode icon, and Adventurer Rank HUD badge', () => {
  it('centers #skillbar directly above #hotbar inside #hotbar-stack and puts #guild-rank on #portrait', () => {
    const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    const hudCss = readFileSync(new URL('../../src/ui/hud/hud.css', import.meta.url), 'utf8');
    const skillsCss = readFileSync(new URL('../../src/ui/skills/skills.css', import.meta.url), 'utf8');
    const skillbarSrc = readFileSync(new URL('../../src/ui/skills/skillbar.js', import.meta.url), 'utf8');
    const hudSrc = readFileSync(new URL('../../src/ui/hud/hud.js', import.meta.url), 'utf8');

    // #skillbar sits inside #hotbar-stack right above #hotbar, separate from #hotbar-actions (Chronicle & Pack)
    const stackMatch = html.match(/<div id="hotbar-stack">([\s\S]*?)<\/div>\s*<div id="hotbar-actions">/);
    expect(stackMatch).toBeTruthy();
    expect(stackMatch[1]).toContain('id="skillbar-row"');
    expect(stackMatch[1]).toContain('id="skillbar"');
    expect(stackMatch[1]).toContain('id="hotbar"');
    expect(hudCss).toContain('#hotbar-stack { display: flex; flex-direction: column; align-items: center;');

    // Skill-mode toggle is an icon button with an outer ring that rotates only when active (.on)
    expect(skillbarSrc).toContain('class="skill-mode-ring"');
    expect(skillbarSrc).toContain('class="skill-mode-core"');
    expect(skillbarSrc).not.toContain('<b>1–9</b><small>keys</small>');
    expect(skillsCss).toContain('.skill-keys-toggle.on .skill-mode-ring { animation: skill-mode-spin');
    expect(skillsCss).toContain('@keyframes skill-mode-spin');

    // Adventurer Rank emblem lives directly below #portrait / #level inside #char-left and is updated via refreshGuildRank()
    const charLeftMatch = html.match(/<div id="char-left">([\s\S]*?)<\/div>/);
    expect(charLeftMatch).toBeTruthy();
    expect(charLeftMatch[1]).toContain('id="portrait"');
    expect(charLeftMatch[1]).toContain('id="level"');
    expect(charLeftMatch[1]).toContain('id="guild-rank"');
    expect(charLeftMatch[1].indexOf('id="guild-rank"')).toBeGreaterThan(charLeftMatch[1].indexOf('id="level"'));
    expect(hudCss).toContain('#char-left { display: flex; flex-direction: column; align-items: center;');
    expect(hudCss).toContain('#guild-rank {');
    expect(hudSrc).toContain('refreshGuildRank()');
    expect(hudSrc).toContain('Adventurer Rank ${rank}');
  });
});

describe('Mercenaries 3D player and NPC figure previews', () => {
  it('extracts player look, 7-slot armor, backpack, rank ornaments, set aura, and held weapon grip', async () => {
    const { buildPlayerFigureDescriptor } = await import('../../src/ui/story/bounty.js');
    const { ITEMS, ARMOR_SLOTS } = await import('../../src/game/equipment/items.js');
    const { RANK_SET } = await import('../../src/game/equipment/armour.js');

    const backIdx = ARMOR_SLOTS.indexOf('back');
    const slots = ARMOR_SLOTS.map(() => null);
    slots[0] = { id: 'rank_s_helm' };
    slots[1] = { id: 'rank_s_cuirass' };
    slots[2] = { id: 'rank_s_sabatons' };
    slots[backIdx] = { id: 'explorer_pack' };
    slots[4] = { id: 'rank_s_vambraces' };
    slots[5] = { id: 'rank_s_greaves' };
    slots[6] = { id: 'rank_s_pauldrons' };

    const mockGame = {
      character: {
        name: 'Aeliana',
        look: { skin: 0xffe8d6, hair: 0xe9c545, style: 'waves', outfit: 'royal_cloak' },
      },
      progress: { level: 108 },
      armor: { slots },
      held: { id: 's_solar_staff' },
      setProgress: [{ id: 'paragon', complete: true }],
      mercenaries: { playerTier: 4 },
      titles: { displayTitle: () => ({ name: 'Hero', rarity: 'legendary' }) },
    };

    const desc = buildPlayerFigureDescriptor(mockGame);
    expect(desc.isPlayer).toBe(true);
    expect(desc.characterName).toBe('Aeliana');
    expect(desc.lv).toBe(108);
    expect(desc.tier).toBe(4);
    expect(desc.title).toBe('Hero');
    expect(desc.look).toEqual(mockGame.character.look);
    expect(desc.bagId).toBe('explorer_pack');
    expect(desc.armor[backIdx]).toBeNull();
    expect(desc.armor[0]).toBe(ITEMS.rank_s_helm.color);
    expect(desc.rankArmor.head).toBe(RANK_SET.S);
    expect(desc.fullSetId).toBe('paragon');
    expect(desc.wingsColor).toBe(RANK_SET.S.glow);
    expect(desc.weapon).toBe('s_solar_staff');
    expect(desc.heldKind).toBe('staff');
  });

  it('produces distinct figure signatures and instantiates real 3D PlayerModels for both player and NPCs without errors', async () => {
    const { figureSignature, renderFigureToCanvas } = await import('../../src/render/characters/figure-preview.js');
    const { PlayerModel, heldGripKind } = await import('../../src/render/characters/characters.js');
    const { buildModels, buildItemModels, addDroppedPacks } = await import('../../src/render/engine/models.js');
    const { buildHundredHunters } = await import('../../src/game/settlements/mercenaries-data.js');
    const { ARCHETYPES } = await import('../../src/game/settlements/mercenaries.js');
    const { ITEMS } = await import('../../src/game/equipment/items.js');

    const worldModels = buildModels();
    const itemModels = buildItemModels(worldModels);
    addDroppedPacks(worldModels, itemModels);

    const roster = buildHundredHunters(12345, ARCHETYPES);
    expect(roster.length).toBe(100);

    // Sample across archetypes & factions (melee, bow, magic, Guild Enforcers, Apex Tier 1)
    for (const h of [roster[0], roster[1], roster[9], roster[69], roster[70], roster[99]]) {
      const m = new PlayerModel(h.look, itemModels);
      m.setArmor(h.armor);
      const arch = ARCHETYPES[h.archetype];
      const grip = heldGripKind(ITEMS[h.weapon]) || (arch?.style === 'bow' ? 'bow' : arch?.style === 'magic' ? 'staff' : true);
      if (itemModels.has(h.weapon)) m.setHeld(h.weapon, grip);
      expect(m.group.children.length).toBeGreaterThan(0);
    }

    const sigShown = figureSignature(roster[0], true, { hunting: false, defeated: false });
    const sigFogged = figureSignature(roster[0], false, { hunting: false, defeated: false });
    const sigOther = figureSignature(roster[1], true, { hunting: false, defeated: false });
    expect(sigShown).not.toBe(sigFogged);
    expect(sigShown).not.toBe(sigOther);

    // Headless safety: returns false cleanly when document/WebGL is absent
    expect(renderFigureToCanvas(null, roster[0], true)).toBe(false);
  });
});

describe('top-left HUD biome pill removal', () => {
  it('removes the legacy #biome pill from index.html, hud.js, hud.css, and main.js', () => {
    const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    const hudJs = readFileSync(new URL('../../src/ui/hud/hud.js', import.meta.url), 'utf8');
    const hudCss = readFileSync(new URL('../../src/ui/hud/hud.css', import.meta.url), 'utf8');
    const mainJs = readFileSync(new URL('../../src/main.js', import.meta.url), 'utf8');

    expect(html).not.toContain('id="biome"');
    expect(hudJs).not.toContain("$('biome')");
    expect(hudCss).not.toContain('#biome');
    expect(mainJs).not.toContain("$('biome')");
  });
});

describe('mobile Goals & Tasks non-overlap bounds', () => {
  it('pins #topleft strictly between #charbox above and #walk-stick below on touch layouts', () => {
    const hudCss = readFileSync(new URL('../../src/ui/hud/hud.css', import.meta.url), 'utf8');

    // #topleft uses explicit top + bottom anchors (no fragile margin-top push into #walk-stick)
    expect(hudCss).toContain('#topleft { top: calc(56 * var(--u) + 46px); bottom: calc(var(--safe-b) + 118 * var(--u) + 22px);');
    expect(hudCss).toContain('#topleft > #quests { flex: 0 1 auto; min-height: 0; max-height: 100%; box-sizing: border-box; }');
    expect(hudCss).toContain('#topleft { bottom: calc(var(--safe-b) + 130px); }');
    expect(hudCss).not.toContain('#topleft { margin-top: 12px; }');

    // Verify mathematical clearance across common mobile/tablet landscape heights (360px..820px)
    const safeB = 8;
    for (const [vw, vh] of [[667, 375], [844, 390], [915, 412], [960, 560], [1024, 600], [1180, 820]]) {
      const u = Math.max(1, Math.min(1.55, Math.min(vw, vh) / 470));
      const charboxBottom = 6 + 8 * u + 4 + 48 * u + 28; // top + padding + border + portrait + guild-rank
      const topleftTop = 56 * u + 46;
      const stickHeight = vw <= 720 ? 108 : 118 * u;
      const stickTopFromBottom = safeB + 6 + stickHeight + 4; // bottom + height + 2px border*2
      const topleftBottom = vw <= 720 ? safeB + 130 : safeB + 118 * u + 22;

      expect(topleftTop, `${vw}x${vh} top gap`).toBeGreaterThanOrEqual(charboxBottom + 8);
      expect(topleftBottom, `${vw}x${vh} bottom gap`).toBeGreaterThanOrEqual(stickTopFromBottom + 10);
      expect(vh - topleftTop - topleftBottom, `${vw}x${vh} scrollable height`).toBeGreaterThanOrEqual(110);
    }
  });
});

describe('Quests HUD rename and Quest Details popup builder', () => {
  it('renames Goals & Tasks to Quests and wires detail popups for quests without dedicated screens', () => {
    const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    const hudJs = readFileSync(new URL('../../src/ui/hud/hud.js', import.meta.url), 'utf8');
    const mainJs = readFileSync(new URL('../../src/main.js', import.meta.url), 'utf8');

    expect(html).toContain('<small>Quests</small>');
    expect(html).not.toContain('Goals &amp; Tasks');
    expect(html).toContain('id="goal" data-id="detail:goal"');
    expect(hudJs).toContain("head.querySelector('small').textContent = count || 'Quests'");
    expect(hudJs).toContain("game.emit('openquestdetail'");
    // Paths and World Story keep their existing dedicated UI screens
    expect(hudJs).toContain("game.emit('openpaths')");
    expect(hudJs).toContain("game.emit('openworldstory')");
    expect(mainJs).toContain("if (type === 'openquestdetail')");
    expect(mainJs).toContain('openQuestDetail(game, data?.key)');
  });

  it('builds detailed popup descriptors for Guided Goals, Story, Raids, Wanted bounties, and Jobs', async () => {
    const { buildQuestDetail, formatNeedLabel } = await import('../../src/ui/story/quest-detail.js');
    const { Game } = await import('../../src/game/simulation/game.js');

    expect(formatNeedLabel('collect:copper_ore')).toBe('Gather Copper ore');
    expect(formatNeedLabel('place:campfire')).toBe('Place Campfire');

    const g = new Game(null, { seed: 7, mode: 'story' });

    // 1. Guided Goal detail
    const goalDetail = buildQuestDetail(g, 'detail:goal');
    expect(goalDetail).toBeTruthy();
    expect(goalDetail.tone).toBe('goal');
    expect(goalDetail.eyebrow).toContain('Guided Goal');
    expect(goalDetail.title).toBe(g.goals.current.text);
    expect(goalDetail.checklist.length).toBeGreaterThan(0);
    expect(goalDetail.reward).toBeTruthy();

    // 2. Story detail (Prologue)
    const storyDetail = buildQuestDetail(g, 'detail:story');
    expect(storyDetail).toBeTruthy();
    expect(storyDetail.tone).toBe('story');
    expect(storyDetail.title).toBeTruthy();
    expect(storyDetail.summary).toBeTruthy();

    // 3. Raid Warning detail + Map action
    g.raids.coming = { day: g.day + 1, targetName: 'Dewhaven', x: g.player.x + 80, z: g.player.z - 40, count: 5, kinds: ['gloomling'] };
    const raidDetail = buildQuestDetail(g, 'detail:raid');
    expect(raidDetail).toBeTruthy();
    expect(raidDetail.tone).toBe('danger');
    expect(raidDetail.eyebrow).toBe('Raid Warning');
    expect(raidDetail.summary).toContain('Dewhaven');
    expect(raidDetail.mapAction).toBeTruthy();

    let surveyed = null;
    g.on((type, data) => { if (type === 'survey') surveyed = data; });
    raidDetail.mapAction.run();
    expect(surveyed).toMatchObject({ x: g.raids.coming.x, z: g.raids.coming.z });

    // 4. Unknown detail key returns null safely
    expect(buildQuestDetail(g, 'detail:unknown')).toBeNull();
  });
});
