// Web Worker: works out the natural land of chunks off the main thread (see render/natural-pool.js).
import { Worldgen } from '../generation/worldgen.js';
import { naturalChunk } from './natural-chunk.js';

let gen = null;

self.onmessage = ({ data: m }) => {
  if (m.type === 'init') {
    gen = new Worldgen(m.seed, m.kind);
    gen.noChambers = !!m.noChambers;
  } else if (m.type === 'chunk' && gen) {
    self.postMessage({ cx: m.cx, cz: m.cz, entries: naturalChunk(gen, m.cx, m.cz) });
  }
};
