/**
 * Unit tests for 3D world creature/animal hover tooltips, HTML card rendering, and raycasting.
 *
 * Covers pure card formatting (`creatureTip`, `animalTip`, `enemyTip`, `keeperTip`, `fishTip`,
 * `mountTip`), HTML sanitization and badge/trait markup (`renderTipHtml`), and Three.js raycast
 * selection and occlusion (`pickHoverTarget`, `collectHoverRoots`).
 */
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { creatureTip, formatHealth } from '../../src/ui/hud/creature-tip.js';
import { ENEMY_KINDS } from '../../src/game/simulation/game.js';
import { pickHoverTarget, collectHoverRoots, createHoverMarker, updateHoverMarker } from '../../src/render/engine/hover-target.js';
import { renderTipHtml } from '../../src/ui/hud/tooltip.js';
import { KEEPERS } from '../../src/game/settlements/keepers.js';
import { tipFor } from '../../src/ui/hud/hud.js';

describe('creature and animal hover card formatting', () => {
  it('warns when the target is at least 21 levels above the player', () => {
    const game = { progress: { level: 36 } };
    const militia = { kind: 'villager', entity: { name: 'Quill', rank: 'militia', lv: 57, hit: 11.9 } };
    const enemy = { kind: 'enemy', entity: { kind: 'brute', level: 55, dungeon: { level: 57 } } };
    const hunter = { kind: 'mercenary', entity: { name: 'Hunter', lv: 100 } };

    expect(creatureTip(militia, game).dangerous).toBe(true);
    expect(creatureTip(enemy, game).dangerous).toBe(true);
    expect(creatureTip(hunter, game).dangerous).toBe(true);

    game.progress.level = 37;
    expect(creatureTip(militia, game).dangerous).toBe(false);
    game.progress.level = 100;
    expect(creatureTip(militia, game).dangerous).toBe(false);
    expect(creatureTip(militia, {}).dangerous).toBe(false);
    expect(creatureTip({ kind: 'villager', entity: { name: 'Villager' } }, game).dangerous).toBe(false);
  });

  it('formats wild, tame, young, and produce-ready animals accurately', () => {
    const game = { day: 4 };
    const deer = creatureTip(
      { kind: 'animal', entity: { id: 1, kind: 'deer', hp: 3.5 } },
      game,
      { portrait: (id) => `data:image/png;base64,${id}` },
    );
    expect(deer.name).toBe('Deer');
    expect(deer.icon).toBe('data:image/png;base64,deer');
    expect(deer.badge.text).toBe('Wild');
    expect(deer.wear).toBeCloseTo(3.5 / 5);
    expect(deer.stats).toContainEqual(['Health', '3.5 / 5']);
    // deer.shy = 3.5 → threshold: shy >= 4 → 'Skittish', shy >= 2 → 'Wary', else 'Bold'
    expect(deer.stats).toContainEqual(['Temper', 'Wary']);
    expect(deer.traits[0]).toMatchObject({ label: 'Drops', tone: 'gold' });

    // hare.shy = 5 → 'Skittish' (above the >= 4 threshold)
    const hare = creatureTip({ kind: 'animal', entity: { id: 7, kind: 'hare', hp: 2 } }, game);
    expect(hare.stats).toContainEqual(['Temper', 'Skittish']);

    const wildHorse = creatureTip({ kind: 'animal', entity: { id: 2, kind: 'wild_horse', hp: 12 } }, game);
    expect(wildHorse.kind).toBe('Wild mount');
    expect(wildHorse.stats).toContainEqual(['Likes', 'Carrot']);
    expect(wildHorse.stats).toContainEqual(['Mount', 'Horse']);
    expect(wildHorse.note).toMatch(/carrot/i);

    const tameHorse = creatureTip({ kind: 'animal', entity: { id: 3, kind: 'wild_horse', hp: 12, tame: true } }, game);
    expect(tameHorse.badge.text).toBe('Tame');
    expect(tameHorse.note).toMatch(/saddle/i);

    // ITEMS.egg.name === 'Farm egg' (see src/game/equipment/items.js:112)
    const tameHen = creatureTip({ kind: 'animal', entity: { id: 4, kind: 'hen', hp: 3, tame: true, harvested: 2 } }, game);
    expect(tameHen.stats).toContainEqual(['Gives', 'Farm egg · Ready (F)']);
    expect(tameHen.note).toMatch(/collect farm egg/i);

    const fedHen = creatureTip({ kind: 'animal', entity: { id: 5, kind: 'hen', hp: 3, tame: true, harvested: 4, fed: 4 } }, game);
    expect(fedHen.stats).toContainEqual(['Gives', 'Farm egg · Collected today']);
    expect(fedHen.note).toMatch(/Fed today/i);

    const youngRam = creatureTip({ kind: 'animal', entity: { id: 6, kind: 'ram', hp: 8, tame: true, grownDay: 6 } }, game);
    expect(youngRam.badge.text).toBe('Tame · Young');
    expect(youngRam.note).toMatch(/2 days until grown/i);
  });

  it('formats hostile creatures with tier, weaknesses, resistances, and live status effects', () => {
    const game = { day: 5 };
    const dragon = creatureTip(
      { kind: 'enemy', entity: { id: 9, kind: 'dragon', hp: ENEMY_KINDS.dragon.hp / 2, poison: 2, slow: 1, home: '1,2' } },
      game,
    );
    expect(dragon.name).toBe('Dragon Lord');
    expect(dragon.badge.text).toBe('Mythical');
    expect(dragon.kind).toContain('Ranged');
    expect(dragon.kind).toContain('Territory');
    expect(dragon.wear).toBeCloseTo(0.5);
    expect(dragon.stats).toContainEqual(['Health', `${ENEMY_KINDS.dragon.hp / 2} / ${ENEMY_KINDS.dragon.hp}`]);
    expect(dragon.kind).toContain('Mythical V creature · Lv 940');
    expect(dragon.stats).toContainEqual(['Attack', 'Fire']);
    expect(dragon.stats).toContainEqual(['Status', 'Burning / Poisoned, Chilled']);
    expect(dragon.traits).toContainEqual({ label: 'Weak to', text: 'Frost edge (+50%)', tone: 'good' });
    expect(dragon.traits).toContainEqual({ label: 'Resists', text: 'Ember edge (-50%)', tone: 'warn' });
    expect(dragon.traits.some((t) => t.label === 'Drops' && t.text.includes('Emberglass'))).toBe(true);
    // the blow as it lands: a fan of three shots, each half of 5, with the might of level 940
    expect(dragon.stats).toContainEqual(['Damage', `${Math.round(2.5 * ENEMY_KINDS.dragon.might)} × 3`]);

    // a great creature's blow is its might times the row's damage, scaled by the game's creature damage
    const leshy = { kind: 'enemy', entity: { id: 10, kind: 'leshy' } };
    expect(creatureTip(leshy, { day: 5 }).stats).toContainEqual(['Damage', String(Math.round(4 * ENEMY_KINDS.leshy.might))]);
    expect(creatureTip(leshy, { day: 5, rules: { enemyDamage: 0.5 } }).stats).toContainEqual(['Damage', String(Math.round(2 * ENEMY_KINDS.leshy.might))]);
    // a common creature hits for its own damage
    const brute = creatureTip({ kind: 'enemy', entity: { id: 11, kind: 'brute' } }, game);
    expect(brute.stats).toContainEqual(['Damage', String(ENEMY_KINDS.brute.damage)]);

    expect(formatHealth(0.02)).toBe('0.1');
    expect(formatHealth(0)).toBe('0');
  });

  it('formats keepers, fish, and saddled mounts', () => {
    const game = { day: 1 };
    const briar = KEEPERS[0];
    const sleepingKeeper = creatureTip({ kind: 'keeper', entity: { spec: briar, hp: briar.hp, engaged: false, warnings: [] } }, game);
    expect(sleepingKeeper.name).toBe('Briarhart');
    expect(sleepingKeeper.badge.text).toBe('Keeper');
    expect(sleepingKeeper.stats).toContainEqual(['State', 'Sleeping']);
    expect(sleepingKeeper.note).toMatch(/Wake with/i);

    const awakeKeeper = creatureTip({ kind: 'keeper', entity: { spec: briar, hp: 10, engaged: true, warnings: [{}] } }, game);
    expect(awakeKeeper.stats).toContainEqual(['State', `Winding up: ${briar.attack}`]);
    expect(awakeKeeper.wear).toBeCloseTo(10 / briar.hp);

    const fish = creatureTip({ kind: 'fish', entity: {} }, game);
    expect(fish.name).toBe('Sea fish');
    expect(fish.traits[0].text).toBe('Raw fish');

    const warHorse = creatureTip(
      { kind: 'mount', entity: { id: 7, kind: 'war_horse', coat: 'white', plate: 'horse_armor', hp: 90 } },
      game,
      { portrait: (k) => k },
    );
    expect(warHorse.name).toBe('War horse');
    expect(warHorse.icon).toBe('war_horse#white#barded');
    expect(warHorse.kind).toContain('Climbs ledges');
    expect(warHorse.kind).toContain('Armored');
    expect(warHorse.stats).toContainEqual(['Shields', '75%']);
    expect(warHorse.stats).toContainEqual(['Health', '90 / 180']);
    expect(creatureTip(null, game)).toBeNull();
    expect(creatureTip({ kind: 'unknown', entity: {} }, game)).toBeNull();
  });
});

describe('tooltip HTML rendering', () => {
  it('renders creature portraits, badges, traits, and escaped values without breaking item tips', () => {
    const card = creatureTip(
      { kind: 'enemy', entity: { id: 1, kind: 'gloomling', hp: 4 } },
      { day: 1 },
      { portrait: () => 'data:image/png;base64,ABC' },
    );
    const out = renderTipHtml(card);
    expect(out).toContain('class="tip-head"');
    expect(out).toContain('class="tip-icon"');
    expect(out).toContain('class="tip-badge"');
    expect(out).toContain('Gloomling');
    expect(out).toContain('4 / 6');
    expect(out).toContain('class="tip-traits"');
    expect(out).toContain('Ember edge (+50%)');

    const itemHtml = renderTipHtml(tipFor({ id: 'stone_sword', n: 1 }));
    expect(itemHtml).toContain('Stone sword');
    expect(itemHtml).not.toContain('tip-head');

    const stringHtml = renderTipHtml('LMB to swing & RMB <test>');
    expect(stringHtml).toContain('class="mouse l"');
    expect(stringHtml).toContain('class="mouse r"');
    expect(stringHtml).toContain('&amp;');
    expect(stringHtml).toContain('&lt;test&gt;');
  });
});

describe('3D hover target raycasting', () => {
  const makeCamera = () => {
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    camera.position.set(0, 5, 10);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld(true);
    return camera;
  };

  it('picks the closest visible animal/creature mesh and ignores mounted player horse', () => {
    const camera = makeCamera();
    const raycaster = new THREE.Raycaster();
    const deerGroup = new THREE.Group();
    deerGroup.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial()));
    deerGroup.position.set(0, 0, 0);
    deerGroup.updateMatrixWorld(true);

    const hiddenGroup = new THREE.Group();
    hiddenGroup.visible = false;
    hiddenGroup.add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial()));
    hiddenGroup.position.set(0, 0, 2);
    hiddenGroup.updateMatrixWorld(true);

    const horseMesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial());
    horseMesh.position.set(0, 0, 4);
    horseMesh.updateMatrixWorld(true);

    const deer = { id: 1, kind: 'deer', x: 0, z: 0 };
    const fox = { id: 2, kind: 'fox', x: 0, z: 2 };
    const horse = { id: 10, kind: 'horse', x: 0, z: 4 };
    const game = {
      player: { x: 0, z: 4, riding: 10 },
      wildlife: { list: [deer, fox] },
      enemies: [],
      vehicles: [horse],
      encounters: { active: null },
    };

    const { roots } = collectHoverRoots({
      game,
      animals: { shown: new Map([[1, { group: deerGroup }], [2, { group: hiddenGroup }]]) },
      vehicles: { meshes: new Map([[10, horseMesh]]) },
    });
    expect(roots).toEqual([deerGroup]);

    const hit = pickHoverTarget({
      raycaster,
      camera,
      ndc: new THREE.Vector2(0, 0),
      game,
      animals: { shown: new Map([[1, { group: deerGroup }], [2, { group: hiddenGroup }]]) },
      vehicles: { meshes: new Map([[10, horseMesh]]) },
    });
    expect(hit).toMatchObject({ kind: 'animal', entity: deer });
  });

  it('supports padded AABB fallback for small gaps and blocks hovering through a wall', () => {
    const camera = makeCamera();
    const raycaster = new THREE.Raycaster();

    // Small target slightly offset from center ray so exact 0.2 box misses, but 0.1 padding catches it.
    const hareGroup = new THREE.Group();
    const hareMesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), new THREE.MeshBasicMaterial());
    hareMesh.position.set(0.15, 0, 0);
    hareGroup.add(hareMesh);
    hareGroup.updateMatrixWorld(true);

    const hare = { id: 3, kind: 'hare', x: 0.15, z: 0 };
    const game = {
      player: { x: 0, z: 0, riding: null },
      wildlife: { list: [hare] },
      enemies: [],
      vehicles: [],
      encounters: { active: null },
    };

    const hit = pickHoverTarget({
      raycaster,
      camera,
      ndc: new THREE.Vector2(0, 0),
      game,
      animals: { shown: new Map([[3, { group: hareGroup }]]) },
    });
    expect(hit).toMatchObject({ kind: 'animal', entity: hare });

    // Place a solid wall mesh between camera (0, 5, 10) and hare (0.15, 0, 0) at (0, 2.5, 5).
    const objectMat = new THREE.MeshBasicMaterial();
    const wall = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 1), objectMat);
    wall.position.set(0, 2.5, 5);
    wall.updateMatrixWorld(true);

    const chunks = { nearMeshes: () => [wall] };

    const blocked = pickHoverTarget({
      raycaster,
      camera,
      ndc: new THREE.Vector2(0, 0),
      game,
      animals: { shown: new Map([[3, { group: hareGroup }]]) },
      chunks,
    });
    expect(blocked).toBeNull();
  });

  it('in a crowd, measures figures far off the ray once, not on every pick, and still finds a long tail', () => {
    const camera = makeCamera();
    const raycaster = new THREE.Raycaster();
    // a creature at (6, 0, 0) whose thin tail tip, grazed by the padded box, ends just off the ray
    const beast = new THREE.Group();
    beast.position.set(6, 0, 0);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(5.84, 0.1, 0.1), new THREE.MeshBasicMaterial());
    tail.position.set(-3, 0, 0); // reaches from x 0.08 to x 5.92: the ray through the origin misses it bare
    beast.add(tail);
    // a crowd far to the side
    const crowd = Array.from({ length: 30 }, (_, i) => {
      const g = new THREE.Group();
      g.position.set(-20 - i, 0, -5);
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.8, 0.6), new THREE.MeshBasicMaterial()));
      return g;
    });
    const enemies = [{ id: 0, kind: 'drake', x: 6, z: 0 }, ...crowd.map((_, i) => ({ id: i + 1, kind: 'gloomling', x: -20 - i, z: -5 }))];
    const shown = new Map([[0, { group: beast }], ...crowd.map((g, i) => [i + 1, { group: g }])]);
    for (const g of [beast, ...crowd]) g.updateMatrixWorld(true);
    const game = { player: { x: 0, z: 0, riding: null }, wildlife: { list: [] }, enemies, vehicles: [], encounters: { active: null } };
    const pick = () => pickHoverTarget({ raycaster, camera, ndc: new THREE.Vector2(0, 0), game, enemies: { shown } });

    expect(pick()).toMatchObject({ kind: 'enemy', entity: enemies[0] });
    let built = 0;
    for (const g of crowd) {
      const update = g.updateMatrixWorld.bind(g);
      g.updateMatrixWorld = (force) => { built++; return update(force); };
      const part = g.children[0], cast = part.raycast.bind(part);
      part.raycast = (...a) => { built++; return cast(...a); };
    }
    for (let i = 0; i < 5; i++) expect(pick()).toMatchObject({ kind: 'enemy', entity: enemies[0] });
    expect(built).toBe(0); // the crowd was neither cast at nor had its boxes built again
  });

  it('traces the exact visible mesh parts of the hovered creature with pooled white edge outlines', () => {
    const marker = createHoverMarker();
    expect(marker.visible).toBe(false);

    const group = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.8, 1.4), new THREE.MeshBasicMaterial());
    body.position.set(3, 0.4, -2);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshBasicMaterial());
    head.position.set(3, 1.0, -1.2);
    const hiddenPart = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), new THREE.MeshBasicMaterial());
    hiddenPart.visible = false;
    group.add(body, head, hiddenPart);

    expect(updateHoverMarker(marker, group, 0.02)).toBe(true);
    expect(marker.visible).toBe(true);
    expect(marker.children).toHaveLength(2);
    expect(marker.children.every((c) => c.visible && c.isLineSegments)).toBe(true);

    const pos = new THREE.Vector3();
    pos.setFromMatrixPosition(marker.children[0].matrix);
    expect(pos.x).toBeCloseTo(3);
    expect(pos.y).toBeCloseTo(0.4);
    expect(pos.z).toBeCloseTo(-2);

    // Switching to a single-mesh target reuses the pool and hides the extra line segment.
    const fishMesh = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.6), new THREE.MeshBasicMaterial());
    fishMesh.position.set(1, 0, 1);
    expect(updateHoverMarker(marker, fishMesh, 0.02)).toBe(true);
    expect(marker.children[0].visible).toBe(true);
    expect(marker.children[1].visible).toBe(false);

    expect(updateHoverMarker(marker, null)).toBe(false);
    expect(marker.visible).toBe(false);
  });
});
