// Web Worker: works out the natural land of chunks off the main thread (see render/natural-pool.js),
// and keeps every chunk it works out in IndexedDB, packed (natural-pack.js), so land the player has
// seen, or that was made ahead of them, is read back instead of worked out again.
//
// Messages: { type: 'init', seed, kind, noChambers }; { type: 'chunk', cx, cz } answers { cx, cz, packed };
// { type: 'keep', cx, cz } only makes sure the chunk is kept, and answers { cx, cz, kept: true }.
import { GEN_VERSION, Worldgen } from '../generation/worldgen.js';
import { naturalChunk } from './natural-chunk.js';
import { packNatural, packedBuffers } from './natural-pack.js';

const DB = 'emberglade-natural-terrain';
const STORE = 'packed';
// Chunks kept, at about 8 KB each: ~50 MB. Past this the least recently written go first.
export const KEEP_CHUNKS = 6000;

let gen = null;
let canWrite = true;
let written = 0; // chunks written since the last trim
const database = new Promise((resolve) => {
  if (!self.indexedDB) return resolve(null);
  const open = indexedDB.open(DB, 2);
  open.onupgradeneeded = () => {
    const db = open.result;
    // version 1 kept whole tiles, about five times the size: let it go
    if (db.objectStoreNames.contains('chunks')) db.deleteObjectStore('chunks');
    if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE).createIndex('at', 'at');
  };
  open.onsuccess = () => resolve(open.result);
  open.onerror = open.onblocked = () => resolve(null);
}).catch(() => null);

const ask = (req) => new Promise((resolve) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => resolve(null);
});

// Forget the chunks of older versions of the land, and the oldest when there are too many.
async function trim(db) {
  try {
    const store = db.transaction(STORE, 'readwrite').objectStore(STORE);
    store.delete(IDBKeyRange.upperBound([GEN_VERSION], true));
    const count = await ask(store.count());
    if (!(count > KEEP_CHUNKS)) return;
    let extra = count - Math.floor(KEEP_CHUNKS * 0.8);
    const cursor = store.index('at').openCursor();
    cursor.onsuccess = () => {
      const c = cursor.result;
      if (!c || extra-- <= 0) return;
      c.delete();
      c.continue();
    };
  } catch {
    // keeping chunks is optional
  }
}

const keyOf = (cx, cz) => [GEN_VERSION, gen.seed, gen.kind, Number(gen.noChambers), cx, cz];

async function read(db, key) {
  if (!db) return null;
  try {
    return (await ask(db.transaction(STORE).objectStore(STORE).get(key)))?.p ?? null;
  } catch {
    return null;
  }
}

function write(db, key, packed) {
  if (!db || !canWrite) return;
  try {
    const tx = db.transaction(STORE, 'readwrite');
    tx.onabort = () => { canWrite = false; }; // storage full or refused: go on without it
    tx.objectStore(STORE).put({ p: packed, at: Date.now() }, key);
    if (++written >= 500) {
      written = 0;
      tx.oncomplete = () => trim(db);
    }
  } catch {
    canWrite = false; // Storage is optional. The worker can still generate and return terrain.
  }
}

self.onmessage = async ({ data: m }) => {
  if (m.type === 'init') {
    gen = new Worldgen(m.seed, m.kind);
    gen.noChambers = !!m.noChambers;
    const db = await database;
    if (db) trim(db);
    return;
  }
  if (!gen || (m.type !== 'chunk' && m.type !== 'keep')) return;
  const { cx, cz } = m, key = keyOf(cx, cz);
  const db = await database;
  if (m.type === 'keep') {
    let have = false;
    try {
      have = !!db && (await ask(db.transaction(STORE).objectStore(STORE).getKey(key))) !== undefined;
    } catch { /* not kept */ }
    if (!have && db && canWrite) write(db, key, packNatural(naturalChunk(gen, cx, cz)));
    self.postMessage({ cx, cz, kept: true });
    return;
  }
  let packed = await read(db, key);
  if (!packed) {
    packed = packNatural(naturalChunk(gen, cx, cz));
    write(db, key, packed); // cloned here, before its buffers are handed over below
  }
  self.postMessage({ cx, cz, packed }, packedBuffers(packed));
};
