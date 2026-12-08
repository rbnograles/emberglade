// Web Worker: works out the natural land of chunks off the main thread (see render/natural-pool.js).
import { GEN_VERSION, Worldgen } from '../generation/worldgen.js';
import { naturalChunk } from './natural-chunk.js';

let gen = null;
let canWrite = true;
const database = new Promise((resolve) => {
  if (!self.indexedDB) return resolve(null);
  const open = indexedDB.open('emberglade-natural-terrain', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('chunks');
  open.onsuccess = () => resolve(open.result);
  open.onerror = open.onblocked = () => resolve(null);
}).catch(() => null);

self.onmessage = async ({ data: m }) => {
  if (m.type === 'init') {
    gen = new Worldgen(m.seed, m.kind);
    gen.noChambers = !!m.noChambers;
  } else if (m.type === 'chunk' && gen) {
    const { cx, cz } = m;
    const key = [GEN_VERSION, gen.seed, gen.kind, Number(gen.noChambers), cx, cz];
    const db = await database;
    const cached = db && await new Promise((resolve) => {
      const read = db.transaction('chunks').objectStore('chunks').get(key);
      read.onsuccess = () => resolve(read.result);
      read.onerror = () => resolve(null);
    }).catch(() => null);
    const entries = cached ?? naturalChunk(gen, cx, cz);
    self.postMessage({ cx, cz, entries });
    if (db && !cached && canWrite) {
      try {
        const tx = db.transaction('chunks', 'readwrite');
        tx.onabort = () => { canWrite = false; };
        tx.objectStore('chunks').put(entries, key);
      } catch {
        canWrite = false; // Storage is optional. The worker can still generate and return terrain.
      }
    }
  }
};
