// Workers that work out the natural land of the chunks the player is heading for, so that building
// those chunks later finds most of its tiles already made (see Worldgen.prefillPacked). It only ever
// runs ahead of the chunk builder: a chunk wanted before its land arrives is worked out on the main
// thread as before, so nothing waits on a worker and no hole can open in the world.
//
// The workers keep every chunk they work out in IndexedDB (natural-worker.js), so land seen once is
// read back on a return, in this visit or a later one. When nothing is wanted, they also make and keep
// the land round the player ahead of time (keep), out past what the view reaches, nearest first.
const IN_FLIGHT = 2; // chunks asked of one worker at a time: enough to keep it busy, few enough to steer
const ASKED_CAP = 4096; // chunks remembered as asked for, so the same one is not worked out twice
const KEPT_CAP = 16384; // chunks remembered as kept

export class NaturalPool {
  // workers: how many (0 for none). makeWorker: () => Worker, for tests; the real one by default.
  constructor(gen, { workers = defaultCount(), makeWorker = realWorker } = {}) {
    this.gen = gen;
    this.inbox = [];
    this.queue = []; // [cx, cz, key] still to send, most wanted first
    this.keepQueue = []; // [cx, cz, key] to make and keep only, sent when `queue` is empty
    this.asked = new Set(); // "cx,cz" sent, answered or not
    this.kept = new Set(); // "cx,cz" made and kept (or found kept) by a worker
    this.keptCount = 0; // chunks the workers have made sure are kept, for the console
    this.workers = [];
    if (!workers || (makeWorker === realWorker && typeof Worker === 'undefined')) return;
    // A world saved before rivers keeps its old dry tiles by asking the game (keepDry): not knowable here.
    if (gen.keepDry) return;
    try {
      for (let i = 0; i < workers; i++) {
        const w = makeWorker();
        w.jobs = 0;
        w.onmessage = ({ data }) => {
          w.jobs--;
          if (data.kept) {
            this.keptCount++;
          } else this.inbox.push(data);
          this.pump();
        };
        w.onerror = (e) => {
          e?.preventDefault?.();
          this.stop();
        };
        w.postMessage({ type: 'init', seed: gen.seed, kind: gen.kind, noChambers: gen.noChambers });
        this.workers.push(w);
      }
    } catch {
      this.stop();
    }
  }

  get busy() { return this.workers.reduce((n, w) => n + w.jobs, 0); }

  // The chunks wanted next, most wanted first, as [cx, cz]. Replaces whatever was still waiting.
  request(list) {
    if (!this.workers.length) return;
    this.queue = this.fresh(list, this.asked);
    this.pump();
  }

  // Chunks to make and keep ahead of time, nearest first, as [cx, cz]: done only while nothing is
  // wanted. Replaces whatever was still waiting.
  keep(list) {
    if (!this.workers.length) return;
    this.keepQueue = this.fresh(list, this.kept, this.asked);
    this.pump();
  }

  // [cx, cz, key] for each of `list` in none of `sets`, once each
  fresh(list, ...sets) {
    const out = [], seen = new Set();
    for (const [cx, cz] of list) {
      const key = cx + ',' + cz;
      if (seen.has(key) || sets.some((s) => s.has(key))) continue;
      seen.add(key);
      out.push([cx, cz, key]);
    }
    return out;
  }

  pump() {
    for (const w of this.workers) {
      while (w.jobs < IN_FLIGHT && (this.queue.length || this.keepQueue.length)) {
        const keepOnly = !this.queue.length;
        const [cx, cz, key] = keepOnly ? this.keepQueue.shift() : this.queue.shift();
        const set = keepOnly ? this.kept : this.asked;
        if (set.size >= (keepOnly ? KEPT_CAP : ASKED_CAP)) set.clear();
        set.add(key);
        if (!keepOnly) this.kept.add(key); // a chunk worked out to send is kept as well
        w.jobs++;
        w.postMessage({ type: keepOnly ? 'keep' : 'chunk', cx, cz });
      }
    }
  }

  // Hand what has come back to the generator. -> how many chunks' worth.
  drain() {
    const n = this.inbox.length;
    for (const { cx, cz, packed } of this.inbox) if (packed) this.gen.prefillPacked(cx, cz, packed);
    this.inbox.length = 0;
    return n;
  }

  stop() {
    for (const w of this.workers) w.terminate?.();
    this.workers = [];
    this.queue = [];
    this.keepQueue = [];
  }
}

// The chunks within `radius` chunks of (cx, cz), nearest first, as [cx, cz]: the land to make ahead of time.
export function ringsAround(cx, cz, radius) {
  const out = [];
  for (let dz = -radius; dz <= radius; dz++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const d2 = dx * dx + dz * dz;
      if (d2 <= radius * radius) out.push([d2, cx + dx, cz + dz]);
    }
  }
  return out.sort((a, b) => a[0] - b[0]).map(([, x, z]) => [x, z]);
}

function realWorker() {
  return new Worker(new URL('../../world/terrain/natural-worker.js', import.meta.url), { type: 'module' });
}

// Leave a core for the main thread and one for the browser; the world map has workers of its own.
function defaultCount() {
  if (typeof navigator === 'undefined') return 0;
  return Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 2));
}
