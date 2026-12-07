import { KEEPER_BY_ID } from '../settlements/keepers.js';
import { LORE } from '../creatures/mythics.js';
import { bearing } from '../story/quests.js';

/**
 * Checks whether a world coordinate `(x, z)` is revealed through fog-of-war.
 *
 * How: Returns `true` when fog is disabled or `game.isExploredAt(x, z)` reports the sector explored.
 * Why: Keeps gradual discovery rules consistent across BigMap, Minimap, and tests without DOM state.
 * Benefits:
 * - Single source of truth for coordinate-level marker visibility.
 *
 * @param {object} game - Game instance.
 * @param {number} x - World X coordinate.
 * @param {number} z - World Z coordinate.
 * @param {boolean} [showFog=true] - Whether fog-of-war gating is active.
 * @returns {boolean} True if the spot is revealed.
 */
export function isSpotExplored(game, x, z, showFog = true) {
  return !showFog || (game.isExploredAt?.(x, z) ?? true);
}

/**
 * Checks whether a named region (`rid`) is discovered for map reveals.
 *
 * How: Returns `true` when fog is disabled or `game.isRegionDiscovered(rid)` is true.
 * Why: Boss grounds appear only once their containing region is discovered.
 * Benefits:
 * - Prevents spoilers and clutter in distant, unvisited regions.
 *
 * @param {object} game - Game instance.
 * @param {number | null | undefined} rid - Region index in `regionMap.regions`.
 * @param {boolean} [showFog=true] - Whether fog-of-war gating is active.
 * @returns {boolean} True when the region is discovered or fog is off.
 */
export function isRegionShown(game, rid, showFog = true) {
  if (!showFog) return true;
  if (!Number.isInteger(rid)) return false;
  return game.isRegionDiscovered?.(rid) ?? true;
}

/**
 * Checks whether the named region containing `(x, z)` is discovered.
 *
 * How: Looks up `rid` from `game.gen.regionAt(x, z)` and delegates to `isRegionShown`.
 * Why: Lets site, Keeper, and Twelve markers test region discovery directly from world coordinates.
 * Benefits:
 * - Uniform region gating for all world-placed features.
 *
 * @param {object} game - Game instance.
 * @param {number} x - World X coordinate.
 * @param {number} z - World Z coordinate.
 * @param {boolean} [showFog=true] - Whether fog-of-war gating is active.
 * @returns {boolean} True when the region at `(x, z)` is discovered.
 */
export function isRegionShownAt(game, x, z, showFog = true) {
  if (!showFog) return true;
  const rid = game.gen?.regionAt?.(x, z)?.rid;
  return isRegionShown(game, rid, true);
}

/**
 * Determines whether a dungeon marker should appear on the map under gradual discovery.
 *
 * How: Allows a dungeon mark when fog is off, its tile is explored, the player has cleared or entered it,
 * or it is a player-discovered regional/uncharted dungeon. Hides distant Known and Calamity dungeons
 * until explored or delved so the opening map stays clean.
 * Why: Showing all 4 Known and 12 Calamity dungeons on Day 1 overwhelms new players with distant pins.
 * Benefits:
 * - Preserves `game.dungeons.marks()` data contract while gradually unveiling dungeons during play.
 * - Works identically on both BigMap and Minimap.
 *
 * @param {object} game - Game instance.
 * @param {object} mark - Dungeon mark from `game.dungeons.marks()`.
 * @param {boolean} [showFog=true] - Whether fog-of-war gating is active.
 * @returns {boolean} True if the dungeon marker should be drawn.
 */
export function canShowDungeonMark(game, mark, showFog = true) {
  if (!showFog) return true;
  if (isSpotExplored(game, mark.x, mark.z, true)) return true;
  const d = game.dungeons;
  if (!d) return false;
  if ((d.clears?.[mark.key] ?? 0) > 0 || (d.bestFloor?.[mark.key] ?? 0) > 0) return true;
  if (mark.kind === 'uncharted') return true;
  if (mark.kind === 'regional' && d.discovered?.has(mark.key)) return true;
  return false;
}

/**
 * Determines whether a World Story / Fortress marker should appear on the map under gradual discovery.
 *
 * How: Always shows the currently tracked story quest (`mark.tracked`). Shows fortresses once discovered,
 * liberated, or explored. Shows other world story markers once their location is explored.
 * Why: Prevents 12+ distant fortresses and story pins from flooding the map before the player travels there.
 * Benefits:
 * - Keeps active story guidance visible while hiding spoilers in unvisited lands.
 *
 * @param {object} game - Game instance.
 * @param {object} mark - Marker from `game.worldStory.mapMarks()`.
 * @param {boolean} [showFog=true] - Whether fog-of-war gating is active.
 * @returns {boolean} True if the marker should be drawn.
 */
export function canShowWorldStoryMark(game, mark, showFog = true) {
  if (!showFog) return true;
  if (mark.tracked) return true;
  if (mark.kind === 'fortress' && mark.key) {
    if (game.worldStory?.discovered?.has(mark.key) || game.worldStory?.liberated?.has(mark.key)) return true;
  }
  return isSpotExplored(game, mark.x, mark.z, true);
}

/**
 * Returns the cached, quota-limited Legendary+ territory boss grounds that belong to region `rid`.
 *
 * How: Delegates directly to `game.territories.regionBosses(rid)`, which enforces `MAX_BOSSES_PER_REGION`
 * and `MIN_BOSS_SPREAD` and caches results per `rid`.
 * Why: Guarantees the map's `?` boss ground markers match the exact physical boss pits in the 3D world.
 * Benefits:
 * - Zero duplicate scanning and O(1) lookup on every draw frame once cached.
 *
 * @param {object} game - Game instance.
 * @param {number} rid - Region index.
 * @returns {Array<object>} Selected boss territory records inside `rid`.
 */
export function territoriesInRegion(game, rid) {
  return game.territories?.regionBosses?.(rid) ?? [];
}

/**
 * Collects all boss ground markers for the world map, always formatted as `?` markers and gated
 * strictly by region discovery.
 *
 * How: Combines Keeper hearths (`game.encounters.sites`), Twelve Seal sites (`game.twelve.marks()`),
 * and Great Creature territory arenas (`territoriesInRegion` for discovered regions plus `territories.marked()`).
 * Uses an optional `deadline` (ms) so caching many discovered regions spreads smoothly across frames.
 * Why: Enforces the rule that boss grounds are always marked with a question mark (`?`) and appear
 * only once the player discovers that region.
 * Benefits:
 * - Clean, unified boss-ground representation with rich inspection details for PC and mobile.
 * - Never leaks boss names before the player physically encounters the boss.
 *
 * @param {object} game - Game instance.
 * @param {object} [options] - Optional query configuration.
 * @param {boolean} [options.showFog=true] - Whether discovery gating is active.
 * @param {Array<object | null>} [options.boxes] - Region bounding boxes from `RegionOverlay.geo.box`.
 * @param {number} [options.deadline=Infinity] - Optional `performance.now()` deadline for incremental caching.
 * @returns {{ list: Array<object>, more: boolean }} Boss ground markers and whether more regions remain to cache.
 */
export function bossGroundMarks(game, { showFog = true, boxes = null, deadline = Infinity } = {}) {
  const list = [];
  let more = false;
  const terrSeenKeys = new Set();

  // 1. Keeper boss grounds (always `?`, shown once their region is discovered or they are found/restored)
  for (const [id, site] of game.encounters?.sites ?? []) {
    const k = KEEPER_BY_ID[id];
    if (!k) continue;
    const restored = game.encounters.restored.has(id);
    const discovered = game.encounters.discovered.has(id);
    if (!restored && !discovered && !isRegionShownAt(game, site.x, site.z, showFog)) continue;
    const color = restored ? '#ffd24a' : discovered ? '#ff6a8a' : '#7d6f94';
    const label = restored ? `${k.site} ✓` : discovered ? k.name : 'Unknown Boss Ground';
    const detail = restored
      ? `${k.name}'s hearth is restored.`
      : discovered
        ? `${k.site}. Bring matching tier tools and climate gear to challenge this Keeper.`
        : 'A Keeper guards this boss ground. Approach on foot to reveal it.';
    const facts = [
      { label: 'Status', value: restored ? 'Restored ✓' : discovered ? 'Discovered' : 'Unexplored' },
      { label: 'Type', value: 'Keeper Hearth' },
      { label: 'Tier', value: k.tier ? k.tier.toUpperCase() : 'Boss' },
    ];
    list.push({
      unknown: true,
      wx: site.x,
      wz: site.z,
      color,
      label,
      category: 'Boss Ground',
      detail,
      facts,
      revealLabel: true,
      priority: false,
    });
  }

  // 2. Twelve Seal boss grounds (always `?`, shown once their region is discovered or physically revealed/taken)
  for (const m of game.twelve?.marks?.() ?? []) {
    const taken = game.twelve.taken?.includes(m.id);
    const revealed = game.twelve.revealed?.has(m.id);
    if (!taken && !revealed && !isRegionShownAt(game, m.x, m.z, showFog)) continue;
    const isUnknown = !taken && !revealed;
    const label = isUnknown ? 'Unknown Boss Ground' : (m.state === 'dormant' ? `◇ ${m.label}` : m.label);
    const detail = taken
      ? 'Seal taken. Guardian defeated.'
      : m.state === 'dormant'
        ? 'Dormant Seal stone. Finish the prologue to wake its guardian.'
        : revealed
          ? 'Guardian of the Twelve Seals. Defeat it to unseal the stone.'
          : 'A Seal guardian waits in this region. Approach on foot to reveal it.';
    const facts = [
      { label: 'Status', value: taken ? 'Seal Taken ✓' : m.state === 'dormant' ? 'Dormant' : revealed ? 'Active' : 'Unexplored' },
      { label: 'Type', value: 'Twelve Seal' },
    ];
    list.push({
      unknown: true,
      wx: m.x,
      wz: m.z,
      color: m.color,
      label,
      category: 'Boss Ground',
      detail,
      facts,
      revealLabel: true,
      priority: false,
    });
  }

  // 3. Great Creature territory boss grounds (always `?`, shown for discovered regions + seen territories)
  const addTerritory = (t, seen, back) => {
    if (terrSeenKeys.has(t.key)) return;
    terrSeenKeys.add(t.key);
    const name = LORE[t.kind]?.name ?? t.kind;
    const color = seen ? (back ? '#8a8a8a' : '#c0392b') : '#a83b4a';
    const label = seen ? (back ? `${name} (returns day ${back})` : name) : 'Unknown Boss Ground';
    const detail = seen
      ? (back ? `Boss defeated. Returns on day ${back}.` : 'Discovered boss arena. Enter the pit to fight for rare drops.')
      : 'Unexplored boss arena in this region. Approach on foot to reveal the boss.';
    const facts = [
      { label: 'Status', value: seen ? (back ? `Returns Day ${back}` : 'Active') : 'Unexplored' },
      { label: 'Tier', value: seen ? (t.tier ? t.tier[0].toUpperCase() + t.tier.slice(1) : 'Legendary') : 'Legendary+' },
      { label: 'Arena', value: t.sea ? 'Deep Sea' : 'Boss Pit' },
    ];
    list.push({
      unknown: true,
      wx: t.x,
      wz: t.z,
      color,
      label,
      category: 'Boss Ground',
      detail,
      facts,
      revealLabel: true,
      priority: false,
    });
  };

  for (const t of game.territories?.marked?.() ?? []) {
    addTerritory(t, true, t.back);
  }

  const rids = [...(game.discoveredRegions ?? [])];
  for (const rid of rids) {
    const alreadyCached = game.territories?.regionPlans?.has(rid);
    if (!alreadyCached && Number.isFinite(deadline) && performance.now() >= deadline) {
      more = true;
      continue;
    }
    for (const t of territoriesInRegion(game, rid)) {
      const seen = game.territories.seen.has(t.key);
      const back = seen && !game.territories.alive(t) ? game.territories.slain[t.key] : null;
      addTerritory(t, seen, back);
    }
  }

  return { list, more };
}

/**
 * Hit-tests rendered map markers against a screen coordinate `(sx, sy)` for both PC and mobile.
 *
 * How: Searches `renderedMarks` within `hitRadius` pixels, preferring priority markers and the
 * closest center to `(sx, sy)`.
 * Why: Gives PC clicks/hover and mobile taps reliable, generous target selection on every marker.
 * Benefits:
 * - Pure geometry function — 100% unit-testable without a canvas or browser DOM.
 *
 * @param {Array<{ x: number, y: number, priority?: boolean, list: Array<object> }>} renderedMarks - Drawn markers.
 * @param {number} sx - Screen X in CSS pixels.
 * @param {number} sy - Screen Y in CSS pixels.
 * @param {number} [hitRadius=16] - Hit radius in CSS pixels.
 * @returns {object | null} Best matching rendered marker entry or null.
 */
export function pickRenderedMark(renderedMarks, sx, sy, hitRadius = 16) {
  let best = null;
  let bestDist = hitRadius;
  for (const entry of renderedMarks ?? []) {
    const d = Math.hypot(entry.x - sx, entry.y - sy);
    if (d > hitRadius) continue;
    if (!best || (entry.priority && !best.priority) || (!!entry.priority === !!best.priority && d < bestDist)) {
      best = entry;
      bestDist = d;
    }
  }
  return best;
}

/**
 * Formats a rendered marker entry into structured inspection details for the PC and mobile card.
 *
 * How: Extracts the primary marker's title, category, color, shape symbol, distance/bearing from
 * the player, containing region name, and (for merged clusters) the full list of grouped marks.
 * Why: Both mobile touch players (who cannot hover) and PC players need a clear way to inspect
 * any map mark and understand what it represents.
 * Benefits:
 * - Consistent, human-readable marker inspection text across single pins and merged clusters.
 *
 * @param {{ list: Array<object> }} hit - Selected rendered marker entry.
 * @param {{ x: number, z: number }} player - Player world coordinates.
 * @param {object} [gen] - Optional `Worldgen` instance for region lookup.
 * @returns {{
 *   title: string,
 *   category: string,
 *   color: string,
 *   symbol: string,
 *   detail: string,
 *   distanceText: string,
 *   regionText: string,
 *   wx: number,
 *   wz: number,
 *   customPinIndex: number | null,
 *   items: Array<{ label: string, category: string, detail: string, color: string }>
 * }}
 */
export function formatMarkerInspection(hit, player, gen = null) {
  const list = hit?.list ?? [];
  const primary = list[0];
  if (!primary) return null;
  const dist = Math.round(Math.hypot(primary.wx - player.x, primary.wz - player.z));
  const dir = dist < 8 ? '' : bearing(player.x, player.z, primary.wx, primary.wz);
  const distanceText = dist < 8 ? 'Right here' : `${dist.toLocaleString()} tiles ${dir}`;
  const reg = gen?.regionAt?.(primary.wx, primary.wz);
  const regionText = reg ? `${reg.name} · Lv ${reg.min}–${reg.cap}` : '';
  const symbol = primary.unknown ? '?' : primary.diamond ? '◆' : '●';
  const title = list.length > 1 ? `${primary.label} (+${list.length - 1} more)` : primary.label;
  const items = list.map((m) => ({
    label: m.label || 'Map Mark',
    category: m.category || (m.unknown ? 'Boss Ground' : 'Location'),
    detail: m.detail || '',
    color: m.color,
  }));
  const coords = `${Math.round(primary.wx)}, ${Math.round(primary.wz)}`;
  const facts = [
    ...(Array.isArray(primary.facts) ? primary.facts : []),
    { label: 'Coords', value: coords },
  ];
  return {
    title,
    category: primary.category || (primary.unknown ? 'Boss Ground' : 'Location'),
    color: primary.color,
    symbol,
    detail: primary.detail || '',
    distanceText,
    regionText,
    coords,
    facts,
    wx: primary.wx,
    wz: primary.wz,
    customPinIndex: Number.isInteger(primary.customPinIndex) ? primary.customPinIndex : null,
    items,
  };
}
