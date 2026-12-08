// Times a distant chunk part by part: its list of models, its ground, the merge, and the byte size.
import * as THREE from 'three';
import { Game } from '../../src/game/simulation/game.js';
import { buildModels } from '../../src/render/engine/models.js';
import { distantList } from '../../src/render/environment/distant.js';
import { buildTerrain, CHUNK } from '../../src/render/environment/terrain.js';
import { mergeModels } from '../../src/render/engine/voxel.js';
import { toGeometry } from '../../src/render/environment/chunks.js';
import { Worldgen } from '../../src/world/generation/worldgen.js';
import { naturalChunk } from '../../src/world/terrain/natural-chunk.js';
import { packNatural } from '../../src/world/terrain/natural-pack.js';
const prefill = process.argv.includes('--prefill'); // as the chunk workers hand land in

const game = new Game({ seed: 6 });
const models = buildModels();
const now = () => performance.now();
const p = game.player, ccx = Math.floor(p.x / CHUNK), ccz = Math.floor(p.z / CHUNK);
const helper = new Worldgen(game.seed, game.gen.kind);
if (prefill) for (let dz = -11; dz <= 11; dz++) for (let dx = -11; dx <= 11; dx++) game.gen.prefillPacked(ccx + dx, ccz + dz, packNatural(naturalChunk(helper, ccx + dx, ccz + dz)));
const sum = { list: 0, terrain: 0, merge: 0, geo: 0, bytes: 0, items: 0, n: 0 };
for (let dz = -10; dz <= 10; dz++) for (let dx = -10; dx <= 10; dx++) {
  if (Math.max(Math.abs(dx), Math.abs(dz)) <= 3) continue;
  const cx = ccx + dx, cz = ccz + dz;
  let a = now();
  const list = distantList(game.world, game.gen, models, cx, cz);
  let b = now(); sum.list += b - a;
  const t = buildTerrain(game.gen, cx, cz);
  a = now(); sum.terrain += a - b;
  const merged = list.length ? mergeModels(list) : null;
  b = now(); sum.merge += b - a;
  const geos = [toGeometry(t.land), toGeometry(t.water)];
  if (merged) geos.push(toGeometry(merged));
  a = now(); sum.geo += a - b;
  for (const g of geos) for (const at of Object.values(g.attributes)) sum.bytes += at.array.byteLength;
  sum.items += list.length; sum.n++;
}
const f = (v) => (v / sum.n).toFixed(2);
console.log(`${sum.n} distant chunks: list ${f(sum.list)} terrain ${f(sum.terrain)} merge ${f(sum.merge)} geometry ${f(sum.geo)} ms each; ${Math.round(sum.items / sum.n)} models, ${Math.round(sum.bytes / sum.n / 1024)} KB each`);
