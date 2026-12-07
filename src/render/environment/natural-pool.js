// Workers that work out the natural land of the chunks the player is heading for, so that building
// those chunks later finds most of its tiles already made (see Worldgen.prefillNatural). It only ever
// runs ahead of the chunk builder: a chunk wanted before its land arrives is worked out on the main
// thread as before, so nothing waits on a worker and no hole can open in the world.
const IN_FLIGHT = 2; // chunks asked of one worker at a time: enough to keep it busy, few enough to steer
const ASKED_CAP = 4096; // chunks remembered as asked for, so the same one is not worked out twice

export class NaturalPool {
  // workers: how many (0 for none). makeWorker: () => Worker, for tests; the real one by default.
  constructor(gen, { workers = defaultCount(), makeWorker = realWorker } = {}) {
    this.gen = gen;
    this.inbox = [];
    this.queue = []; // [cx, cz, key] still to send, most wanted first
    this.asked = new Set(); // "cx,cz" sent, answered or not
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
          this.inbox.push(data);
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
    this.queue = [];
    const seen = new Set();
    for (const [cx, cz] of list) {
      const key = cx + ',' + cz;
      if (this.asked.has(key) || seen.has(key)) continue;
      seen.add(key);
      this.queue.push([cx, cz, key]);
    }
    this.pump();
  }

  pump() {
    for (const w of this.workers) {
      while (w.jobs < IN_FLIGHT && this.queue.length) {
        const [cx, cz, key] = this.queue.shift();
        if (this.asked.size >= ASKED_CAP) this.asked.clear();
        this.asked.add(key);
        w.jobs++;
        w.postMessage({ type: 'chunk', cx, cz });
      }
    }
  }

  // Hand what has come back to the generator. -> how many chunks' worth.
  drain() {
    const n = this.inbox.length;
    for (const { entries } of this.inbox) this.gen.prefillNatural(entries);
    this.inbox.length = 0;
    return n;
  }

  stop() {
    for (const w of this.workers) w.terminate?.();
    this.workers = [];
    this.queue = [];
  }
}

function realWorker() {
  return new Worker(new URL('../../world/terrain/natural-worker.js', import.meta.url), { type: 'module' });
}

// Leave a core for the main thread and one for the browser; the world map has workers of its own.
function defaultCount() {
  if (typeof navigator === 'undefined') return 0;
  return Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 2));
}
