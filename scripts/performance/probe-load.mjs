// Times a cold world load part by part, headless, as main.js does it at top quality.
// node scripts/performance/probe-load.mjs [seed]     (the game's one world, seed 6, by default)
import * as THREE from 'three';
const t0 = performance.now();
const { Game } = await import('../../src/game/simulation/game.js');
const { buildModels } = await import('../../src/render/engine/models.js');
const { Chunks } = await import('../../src/render/environment/chunks.js');
const { DistantChunks } = await import('../../src/render/environment/distant.js');
const { FarLand } = await import('../../src/render/environment/farland.js');
const now = () => performance.now();
const lap = (label, a) => console.log(label.padEnd(26), (now() - a).toFixed(0), 'ms');
lap('imports', t0);
let a = now(); const game = new Game({ seed: Number(process.argv[2] ?? 6) }); lap('new Game', a);
a = now(); const models = buildModels(); lap('buildModels', a);
const scene = new THREE.Scene();
const chunks = new Chunks(scene, game, models);
const distant = new DistantChunks(scene, game, models, chunks);
const p = game.player, view = { x: 0, z: -1 };
a = now(); chunks.update(p.x, p.z, 9); lap('first 9 chunks', a);
a = now(); chunks.update(p.x, p.z, 999, 3, Infinity, view, view); lap(`full ring (${chunks.map.size})`, a);
a = now(); distant.update(p.x, p.z, { radius: 12, fullRadius: 3, ms: Infinity, heading: view, view, isFull: (cx, cz) => chunks.map.has(cx + ',' + cz) }); lap(`distant ring (${distant.map.size})`, a);
const far = new FarLand(scene, game.gen, (cx, cz) => chunks.map.has(cx + ',' + cz) || distant.map.has(cx + ',' + cz), { ms: Infinity, rows: 999 });
a = now(); for (let i = 0; i < 40 && far.cx === null; i++) far.update(p.x, p.z, 1); for (let i = 0; i < 40; i++) far.update(p.x, p.z, 1); lap('far land', a);
const outer = FarLand.outer(scene, game.gen, far);
outer.ms = Infinity; outer.rows = 999;
a = now(); for (let i = 0; i < 80; i++) outer.update(p.x, p.z, far.cx + ',' + far.cz); lap('outer land', a);
console.log('tile cache', game.gen.cache?.size ?? '?');
