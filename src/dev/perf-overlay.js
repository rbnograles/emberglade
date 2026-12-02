// The ?perf readout on the dev server: frame times and the busiest counters, refreshed twice a second,
// and window.__bench(name), three fixed scenes that are timed the same way every run so a change can
// be judged by numbers: 'flight' (the dev plane straight east), 'fight' (a crowd and a run of skill
// effects) and 'town' (standing in the City of Beginning while the view turns).
export function installPerfOverlay({ probe, renderer, game, turnView }) {
  const box = Object.assign(document.createElement('pre'), { id: 'perf-overlay' });
  Object.assign(box.style, { position: 'fixed', left: '8px', bottom: '8px', margin: 0, padding: '6px 9px', background: 'rgba(20,18,14,0.82)', color: '#f2e6c9', font: '12px/1.35 monospace', zIndex: 50, pointerEvents: 'none', whiteSpace: 'pre' });
  document.body.append(box);
  let shown = 0;
  const f = (v) => (v ?? 0).toFixed(1);

  const line = (name) => {
    const s = probe.summary();
    return `${name}: avg ${f(s.avg)} p95 ${f(s.p95)} p99 ${f(s.p99)} worst ${f(s.worst)} ms | frames ${s.frames} calls ${s.peak.calls ?? 0} tris ${s.peak.triangles ?? 0} programs ${s.peak.programs ?? 0} chunkMs ${f(s.peak.chunkMs)} built ${s.peak.chunkBuilt ?? 0}`;
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const at = (x, z) => {
    const p = game.player;
    p.x = x; p.z = z;
    p.y = game.topAt(x, z);
  };

  window.__bench = async (name) => {
    const p = game.player, start = { x: p.x, z: p.z };
    const ms = name === 'town' ? 20000 : 30000;
    if (name === 'flight') {
      if (!game.vehicle?.dev) game.devPlane();
      await wait(1500);
      probe.reset();
      const t0 = performance.now();
      while (performance.now() - t0 < ms) {
        // a fixed step a tick, so every run crosses the same ground at the same pace
        const v = game.vehicle;
        if (v) v.x += 1.2;
        p.x += 1.2;
        await wait(16);
      }
      game.devPlane(); // lands it
    } else if (name === 'fight') {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        game.spawnEnemy(p.x + Math.cos(a) * 6, p.z + Math.sin(a) * 6, i % 3 ? 'gloomling' : 'brute');
      }
      probe.reset();
      const looks = ['haki', 'quake', 'stars', 'space', 'decree', 'still', null];
      const t0 = performance.now();
      for (let i = 0; performance.now() - t0 < ms; i++) {
        const y = game.topAt(p.x, p.z);
        game.emit('quake', { x: p.x + 4, z: p.z, r: 5, y, look: 'slam' });
        game.emit('skill', { kind: 'burst', r: 4, look: looks[i % looks.length], id: 'bench' });
        for (let s = 0; s < 9; s++) game.castSkill(s, { x: p.x + 3, z: p.z, dx: 1, dz: 0 });
        await wait(400);
      }
    } else if (name === 'town') {
      const city = game.gen.beginningCity;
      if (!city) return 'town: this world has no City of Beginning';
      at(city.x, city.z);
      await wait(4000); // let the town build round the player
      probe.reset();
      const t0 = performance.now();
      while (performance.now() - t0 < ms) {
        turnView?.(0.012); // a slow turn, so every side of the town is drawn
        await wait(16);
      }
      at(start.x, start.z);
    } else return `unknown scenario ${name}: flight, fight or town`;
    const out = line(name);
    console.log(out);
    return out;
  };

  return {
    tick(now) {
      const info = renderer.info;
      probe.count('calls', info.render.calls);
      probe.count('triangles', info.render.triangles);
      probe.count('programs', info.programs?.length ?? 0);
      if (now - shown < 500) return;
      shown = now;
      const s = probe.summary();
      box.textContent = `avg ${f(s.avg)}  p95 ${f(s.p95)}  p99 ${f(s.p99)}  worst ${f(s.worst)} ms\n` +
        `calls ${info.render.calls} (peak ${s.peak.calls ?? 0})  tris ${info.render.triangles}  programs ${info.programs?.length ?? 0}\n` +
        `chunk build ${f(s.peak.chunkMs)} ms peak  chunks ${s.peak.chunkBuilt ?? 0} peak a frame`;
    },
  };
}
