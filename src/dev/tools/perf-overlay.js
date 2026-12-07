// The ?perf readout on the dev server: frame times and the busiest counters, refreshed twice a second,
// and window.__bench(name), fixed scenes that are timed the same way every run so a change can be
// judged by numbers: 'flight' (the dev plane straight east), 'fight' (a crowd and a run of skill
// effects), 'town' (standing in the City of Beginning while the view turns) and 'raid' (a dense raid
// in that city at dusk: 40 raiders that cannot fall, its guards, and a run of skills) and 'crowd'
// (that raid with 24 mercenaries and guild enforcers in it too).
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
    if (name === 'raid') return raid(ms);
    if (name === 'crowd') return raid(ms, 24);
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
    } else return `unknown scenario ${name}: flight, fight, town, raid or crowd`;
    const out = line(name);
    console.log(out);
    return out;
  };

  // A dense raid in the City of Beginning at dusk, timed once the town has built round the player.
  // The raiders cannot hurt the player and cannot fall, so the crowd stays the same size the whole
  // run; the town's guards fight them. Everything is put back afterwards: the time of day, the
  // rules (they are saved) and where the player stood. 'crowd' adds `fighters` mercenaries and guild
  // enforcers from the roster to the fight, each with its own armour, weapon and skills.
  const raid = async (ms, fighters = 0) => {
    const city = game.gen.beginningCity;
    if (!city) return 'raid: this world has no City of Beginning';
    const p = game.player, start = { x: p.x, z: p.z }, time = game.time, harm = game.rules.enemyDamage;
    at(city.x + 6, city.z + 6);
    game.time = 0.6; // dusk, when raids come
    await wait(8000); // the town builds round the player, and its folk come out
    game.rules.enemyDamage = 0;
    game.raids.coming = { targetName: 'the bench', x: p.x, z: p.z, count: 40, kinds: ['gloomling', 'brute', 'spitter', 'frostprowler'] };
    game.raids.start();
    const raiders = game.enemies.filter((e) => e.raid);
    for (const e of raiders) e.hp = e.maxHp = 1e9;
    const roster = game.mercenaries?.roster ?? [];
    for (let i = 0; i < fighters && roster.length; i++) {
      const a = (i / fighters) * Math.PI * 2, r = 7 + (i % 3) * 3;
      const h = game.mercenaries.spawnSiteFighter({
        id: `bench:${i}`, template: roster[(i * 7) % roster.length], siteKey: 'bench', level: 60,
        x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r, isRaider: i % 2 === 0,
      });
      h.hp = h.maxHp = 1e9;
    }
    await wait(1500);
    probe.reset();
    const looks = ['haki', 'quake', 'stars', 'space', 'decree', 'still', null];
    const t0 = performance.now();
    for (let i = 0; performance.now() - t0 < ms; i++) {
      const foe = raiders[i % raiders.length];
      game.emit('skill', { kind: 'burst', r: 4, look: looks[i % looks.length], id: 'bench' });
      for (let s = 0; s < 9; s++) game.castSkill(s, { x: foe.x, z: foe.z, dx: Math.sign(foe.x - p.x) || 1, dz: 0 });
      turnView?.(0.3);
      p.health = game.maxHealth; // the fighters strike back: keep the run going
      await wait(400);
    }
    const out = line(fighters ? 'crowd' : 'raid') + ` | raiders ${game.enemies.filter((e) => e.raid).length} folk ${game.villagers.list.length}`
      + ` fighters ${game.mercenaries?.active.filter((h) => h.pinnedSite === 'bench').length ?? 0}`;
    game.mercenaries?.clearSiteFighters('bench');
    for (const e of game.enemies.filter((e) => e.raid)) game.removeEnemy(e);
    game.raids.current = null;
    game.rules.enemyDamage = harm;
    game.time = time;
    at(start.x, start.z);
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
