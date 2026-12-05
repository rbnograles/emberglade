// The three katanas: thin, curved blades that carry lightning. Each blow throws bolts out of the blade
// into the foes near the one struck (game.attack calls katanaStrike). In Armament Will the bolts turn
// black and crimson, hit harder and reach further, and Nightbolt calls them down from the sky.

/**
 * lightning:
 *   arcs  - foes a blow's lightning jumps on to, one after the other
 *   leap  - how far each jump reaches (tiles)
 *   share - of the blow's power that each jump deals
 *   stun  - seconds each foe it strikes is stunned
 *   sky   - every `sky`th blow in a row calls a bolt down from the sky on the one struck (0: never)
 *   willSky - in Armament Will, every blow calls the bolt down, black
 */
export const KATANA_ITEMS = Object.freeze({
  sparkreed_katana: {
    name: 'Sparkreed katana', weapon: 10, cleave: 0.2, uses: 1100, stack: 1, stance: 'iai',
    lightning: { arcs: 1, leap: 4, share: 0.3, stun: 0.2, sky: 0 },
    hint: 'LMB: a quick, thin blade. Each blow throws a spark into one foe near the one you hit. In Armament Will the spark turns black. Middle-click: change stance (middle, high, sheathed)',
  },
  stormline_katana: {
    name: 'Stormline katana', weapon: 17, cleave: 0.25, uses: 2400, stack: 1, stance: 'iai',
    lightning: { arcs: 3, leap: 5, share: 0.45, stun: 0.45, sky: 0 },
    hint: 'LMB: lightning jumps from the blade through three foes and stuns them. In Armament Will it turns black and reaches further. Middle-click: change stance (middle, high, sheathed)',
  },
  nightbolt_katana: {
    name: 'Nightbolt katana', weapon: 30, cleave: 0.3, great: 1.35, uses: 6000, relic: true, stack: 1, stance: 'iai',
    lightning: { arcs: 2, leap: 5, share: 0.4, stun: 0.4, sky: 3, willSky: true },
    hint: 'Relic. LMB: every third blow calls lightning down from the sky (1.35x to great creatures). In Armament Will every blow calls black lightning. Middle-click: change stance (middle, high, sheathed)',
  },
});

export const KATANA_RECIPES = Object.freeze([
  { out: 'sparkreed_katana', n: 1, shapeless: ['silver_bar', 'silver_bar', 'crystal', 'leather'], station: 'workbench' },
  { out: 'stormline_katana', n: 1, shapeless: ['sparkreed_katana', 'diamond', 'gold_bar', 'crystal', 'crystal'], station: 'workbench' },
  { out: 'nightbolt_katana', n: 1, shapeless: ['stormline_katana', 'starmetal_bar', 'starmetal_bar', 'gloom_shard', 'golem_core'], station: 'workbench' },
]);

export const isKatana = (id) => typeof id === 'string' && id.endsWith('_katana');

const WILL_POWER = 1.3; // Armament Will: the bolts hit this much harder
const WILL_LEAP = 1.5; // and each jump reaches this much further
const SKY_SHARE = 0.8; // a bolt from the sky deals this share of the blow to the one struck
const SKY_SPLASH = 2.2; // and half of that to everything this close round it
const STREAK_GAP = 1.6; // seconds between blows before the count toward a sky bolt starts again

/**
 * The lightning of a katana blow that has just landed on `e` with `power`. Jumps from the one struck
 * to the nearest foe not yet struck, `arcs` times; a sky bolt comes down on `e` when it is due.
 * Returns what it did, for tests: { struck, sky, will }.
 */
export function katanaStrike(game, e, power, def) {
  const L = def?.lightning, actives = game.actives;
  if (!L || !actives?.within) return null;
  const will = !!actives.buffOf?.('armament_haki');
  const look = will ? 'will' : 'lightning';
  const now = globalThis.performance?.now?.() / 1000 || 0;
  const streak = game.katanaStreak ?? { n: 0, at: -Infinity };
  streak.n = now - streak.at > STREAK_GAP ? 1 : streak.n + 1;
  streak.at = now;
  game.katanaStreak = streak;
  const p = game.player, hitY = (b) => (b.y ?? game.ground?.(b.x, b.z) ?? 0) + 1;
  const owner = (b) => b.enemy ?? b.keeper ?? b.animal ?? b.soldier ?? b.mercenary;

  // the bolt leaves the blade a little in front of the hero, strikes the one cut, then jumps on
  const path = [{ x: p.x + (e.x - p.x) * 0.25, y: (p.y ?? 0) + 1.2, z: p.z + (e.z - p.z) * 0.25 }, { x: e.x, y: hitY(e), z: e.z }];
  const struck = new Set([e]);
  const leap = L.leap * (will ? WILL_LEAP : 1), share = L.share * (will ? WILL_POWER : 1);
  let from = e;
  for (let i = 0; i < L.arcs; i++) {
    const next = actives.within(from.x, from.z, leap, true)
      .filter((b) => !struck.has(owner(b)))
      .sort((m, n) => Math.hypot(m.x - from.x, m.z - from.z) - Math.hypot(n.x - from.x, n.z - from.z))[0];
    if (!next) break;
    struck.add(owner(next));
    path.push({ x: next.x, y: hitY(next), z: next.z });
    const d = Math.hypot(next.x - from.x, next.z - from.z) || 1;
    actives.hit(next, power * share, { kx: (next.x - from.x) / d, kz: (next.z - from.z) / d, shove: 1.5, stun: L.stun });
    from = next;
  }
  game.emit('lightning', { path, look });

  const sky = (L.sky && streak.n % L.sky === 0) || (will && L.willSky);
  if (sky && game.enemies?.includes(e)) {
    const gy = game.ground?.(e.x, e.z) ?? e.y ?? 0;
    game.emit('lightning', { path: [{ x: e.x, y: gy + 18, z: e.z }, { x: e.x, y: gy + 0.5, z: e.z }], look: will ? 'willsky' : 'thunder' });
    game.woundEnemy(e, power * SKY_SHARE * (will ? WILL_POWER : 1), null, 0, 0, L.stun, 0, { skill: true });
    for (const b of actives.within(e.x, e.z, SKY_SPLASH, true)) {
      if (owner(b) === e) continue;
      actives.hit(b, power * SKY_SHARE * 0.5, { stun: L.stun });
    }
  }
  return { struck: struck.size - 1, sky: !!sky, will };
}
