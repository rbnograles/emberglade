import { beforeAll, describe, expect, it } from 'vitest';
import { Game, ENEMY_KINDS } from '../../src/game/simulation/game.js';

describe('boss guard posts', () => {
  let game;

  beforeAll(() => {
    game = new Game({ seed: 1 });
    game.rules.enemies = 0;
    game.time = 0.9;
    game.gen.litNear = () => false;
    game.villagers.preyNear = () => null;
    game.canSee = () => true;
  }, 60_000);

  it.each([
    ['griffin', 'boulder', false],
    ['dragon', ENEMY_KINDS.dragon.shot, false],
    ['golem', 'boulder', true],
  ])('keeps %s at its post while it fires', (kind, shot, dungeonBoss) => {
    game.enemies.length = 0;
    game.projectiles.length = 0;
    const { x, y, z } = game.player;
    const boss = game.spawnEnemy(x - 10, z, kind, y);
    if (dungeonBoss) boss.dungeon = { isBoss: true };
    boss.cool = 0;
    boss.slamIn = 99;
    const post = { x: boss.x, z: boss.z };

    game.updateEnemies(0.1);

    expect(boss).toMatchObject(post);
    expect(boss.moving).toBe(false);
    expect(game.projectiles).toContainEqual(expect.objectContaining({ by: boss, shot }));
  });

  it('holds an intercepted breakout in place while its boss throws a boulder', () => {
    game.enemies.length = 0;
    game.projectiles.length = 0;
    const { x, y, z } = game.player;
    const boss = game.spawnEnemy(x - 12, z, 'troll', y);
    boss.disaster = true;
    boss.cool = 0;
    game.disasters.current = { stage: 'march', stops: [{ x: x + 20, z }], stop: 0, pace: 1 };

    game.updateEnemies(0.1);

    expect(boss).toMatchObject({ x: x - 12, z, moving: false });
    expect(game.projectiles).toContainEqual(expect.objectContaining({ by: boss, shot: 'boulder' }));
  });
});
