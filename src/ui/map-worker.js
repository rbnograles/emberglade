import { Worldgen } from '../world/worldgen.js';
import { planFixedDungeons } from '../world/dungeons.js';
import { planFortresses } from '../world/fortresses.js';
import { sampleChunk } from './map-tiles.js';

// Draws world map chunks off the main thread. The land comes from the seed, so each worker grows its
// own copy of the world; the page sends the ground the player has dug or built up so it matches.
let gen = null;

self.onmessage = ({ data: m }) => {
  if (m.type === 'init') {
    gen = new Worldgen(m.seed, m.kind);
    if (Array.isArray(m.fixedDungeons) && m.fixedDungeons.length) {
      gen.setFixedDungeons(planFixedDungeons(gen, null, () => true, m.fixedDungeons));
    }
    if (Array.isArray(m.fortresses) && m.fortresses.length) {
      gen.setFortresses(planFortresses(gen, null, () => true, m.fortresses));
    }
  } else if (m.type === 'ground') {
    gen.ground = new Map(m.ground);
    gen.cache.clear();
  } else if (m.type === 'chunk') {
    const out = sampleChunk(gen, m.level, m.cx, m.cz);
    gen.cache.clear(); // samples are rarely needed twice, so keep this copy of the world small
    const transfer = [out.pixels.buffer, out.tierPixels.buffer, out.regGrid.buffer];
    if (out.objs) transfer.push(out.objs.buffer);
    self.postMessage({ key: m.key, req: m.req, ...out }, transfer);
  }
};
