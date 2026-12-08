/**
 * World-Scale Main Storyline & Mercenary Fortress Saga ("World Chronicles") connected to Hesper.
 *
 * How: Generates 180 deterministic Main Story Quests across 15 Story Arcs (12 Continental Region
 * Arcs × 12 chapters = 144 regional main quests + 3 Mercenary Saga Arcs × 12 chapters = 36
 * dedicated mercenary & fortress-raid quests). Every quest binds to a real continental coordinate
 * across Emberglade's `22,464 × 10,560` world (Fortresses, Known/Calamity Dungeons, Twelve Seals,
 * Keeper Hearths, Velaris, or seeded sector outposts) and carries an explicit narrative link to
 * Hesper's Watchers, the Twelve Seals, and the Unmade Titan.
 * Why: Expands Emberglade's main story from Hesper's 3-day camp prologue into a true world-spanning
 * campaign of hundreds of connected chapters, physical 3D Fortress Raids, and Mercenary Sagas.
 * Benefits:
 * - Pure rules module (zero Three.js or DOM imports) — 100% unit-testable under Vitest.
 * - Reuses `game.mercenaries` (`spawnSiteFighter`) and `world/fortresses.js` for real 3D siege combat.
 * - Integrates seamlessly with Hesper's dialogue, Chronicle, Mercenaries Menu, Compass, Guide, and BigMap.
 *
 * @module game/world-story
 */
import { hash2 } from '../../core/noise.js';
import { xpToNext } from '../progression/progress.js';
import { bearing } from './quests.js';
import { BIOMES } from '../../world/terrain/biomes.js';
import { REGION_ORDER, regionOf } from '../../world/geography/regions.js';
import { FORTRESS_SPECS, fortressTierDef } from '../../world/settlements/fortresses.js';
import { TWELVE_ORDER, LORE, MYTHICS } from '../creatures/mythics.js';
import { KEEPERS } from '../settlements/keepers.js';
import { tierSpots } from '../../world/geography/region-map.js';
import { checkTitleUnlocks } from '../progression/titles.js';
import { isFeatureUnlocked } from '../progression/unlocks.js';

export const WORLD_STORY_GUIDE_ID = 'worldstory:tracked';
export const FORTRESS_WAKE = 38;
export const FORTRESS_DISCOVER = 46;
export const STORY_REACH = 16;
// Mercenary sagas, a region's mercenary contracts and every fortress chapter are claimed in the
// Mercenaries & Bounties menu (ui/bounty.js); the Chronicle's Stories chapter lists only the rest.
export const claimedInMercMenu = (q) => !!q && (q.isMerc || q.kind === 'merc' || q.kind === 'fortress');

/**
 * Hesper's Chronicle Milestone bonuses awarded as the player completes World & Mercenary Story Quests.
 */
export const HESPER_MILESTONES = Object.freeze([
  { count: 5, title: 'Scout of the Watchfire', coins: 250, xpLevels: 1.5, statPoints: 1, skillPoints: 2 },
  { count: 15, title: 'Bearer of Regional Tidings', coins: 750, xpLevels: 2.5, statPoints: 2, skillPoints: 3 },
  { count: 30, title: 'Breaker of Iron Bastions', coins: 1800, xpLevels: 3.5, statPoints: 3, skillPoints: 4 },
  { count: 50, title: 'Chronicler of the Continent', coins: 4000, xpLevels: 4.5, statPoints: 5, skillPoints: 6 },
  { count: 75, title: 'Scourge of the Unbound Choir', coins: 7500, xpLevels: 5.5, statPoints: 6, skillPoints: 8 },
  { count: 100, title: 'Grand Warden of Emberglade', coins: 12000, xpLevels: 7.0, statPoints: 8, skillPoints: 10 },
  { count: 125, title: 'Marshal of a Hundred Battles', coins: 18000, xpLevels: 8.5, statPoints: 10, skillPoints: 12 },
  { count: 150, title: 'Keeper of the Shattered Lore', coins: 26000, xpLevels: 10.0, statPoints: 12, skillPoints: 15 },
  { count: 180, title: 'Eternal Witness of the Watch', coins: 50000, xpLevels: 15.0, statPoints: 17, skillPoints: 20 },
]);

// Each arc's badge is its country's one name (BIOMES[biome].name, docs/world-lore.md Q8). The Open
// Ocean has no dungeon of its own: its eighth chapter is its second keeper's hearth instead.
const REGIONAL_ARCS = Object.freeze([
  { id: 'arc_meadow', biome: 'meadow', sector: 0, name: 'Chronicles of the First Watch', badge: 'Green Meadow', color: '#78c850', dungeonKey: 'known:0' },
  { id: 'arc_autumn', biome: 'autumn', sector: 1, name: 'Whispering Leaves & Spies', badge: 'Autumn Woods', color: '#e08b3a', dungeonKey: 'known:1' },
  { id: 'arc_blossom', biome: 'blossom', sector: 2, name: 'Petals of the Choir', badge: 'Blossom Grove', color: '#e87fa8', dungeonKey: 'calamity:2' },
  { id: 'arc_pine', biome: 'pine', sector: 3, name: 'Timber & Traitors', badge: 'Pine Forest', color: '#45a86b', dungeonKey: 'known:2' },
  { id: 'arc_sand', biome: 'sand', sector: 4, name: 'Sun-Scrolls of the Flats', badge: 'Sandy Flats', color: '#e6c25a', dungeonKey: 'calamity:4' },
  { id: 'arc_canyon', biome: 'canyon', sector: 5, name: 'Echoes in Red Sandstone', badge: 'Canyon Lands', color: '#d96548', dungeonKey: 'calamity:5' },
  { id: 'arc_mountain', biome: 'mountain', sector: 6, name: 'Stones of the Titan', badge: 'Mountains', color: '#9ab0c4', dungeonKey: 'known:3' },
  { id: 'arc_snow', biome: 'snow', sector: 7, name: 'Pale Signal Fires', badge: 'Snowy Peaks', color: '#bfe6f5', dungeonKey: 'calamity:7' },
  { id: 'arc_winter', biome: 'winter', sector: 8, name: 'Frozen Watchers of the Wastes', badge: 'Frozen Wastes', color: '#7fd8ff', dungeonKey: 'calamity:8' },
  { id: 'arc_ash', biome: 'ash', sector: 9, name: 'Cinders of the Pact', badge: 'Ashlands', color: '#9c8f88', dungeonKey: 'calamity:9' },
  { id: 'arc_volcano', biome: 'volcano', sector: 10, name: 'Heart of the Unmade', badge: 'Volcano', color: '#ff5a26', dungeonKey: 'calamity:10' },
  { id: 'arc_ocean', biome: 'ocean', sector: 11, name: 'Watchers Beyond the Tide', badge: 'Open Ocean', color: '#4298e6', dungeonKey: null },
]);

// A keeper's country: keepers.js names the sea, frozen and volcanic keepers by their harsh ground.
const KEEPER_COUNTRY = Object.freeze({ deep: 'ocean', frost: 'winter', heat: 'volcano' });

/** The id of the Twelve guardian whose seal lies in a country (`MYTHICS[id].biome`), or null. */
export const countryGuardian = (biome) => TWELVE_ORDER.find((id) => MYTHICS[id]?.biome === biome) ?? null;

/** The keepers whose hearths lie in a country, in keepers.js order (none for the Canyon Lands, Snowy Peaks and Ashlands). */
export const countryKeepers = (biome) => KEEPERS.filter((k) => (KEEPER_COUNTRY[k.biome] ?? k.biome) === biome);

// A dry spot inside a country (a region of that tier), for a chapter that has no fixed site there.
function countrySpot(gen, biome, salt) {
  if (!gen?.regionMap || !gen.natural) return null;
  let n = 0;
  for (const [x, z] of tierSpots(gen.regionMap, biome, (gen.seed ?? 1) + salt)) {
    if (++n > 400) break;
    const t = gen.natural(x, z);
    if (!t.water && !t.lava) return { x, z };
  }
  return null;
}

// `n` dry spots spread over a country's regions (tierSpots takes them in turn), nearest Hesper's camp
// first, so an arc's chapters walk outward through its own country. Short when the country has no land.
function countrySpots(gen, biome, salt, n) {
  if (!gen?.regionMap || !gen.natural) return [];
  const out = [];
  let tries = 0;
  for (const [x, z] of tierSpots(gen.regionMap, biome, (gen.seed ?? 1) + salt)) {
    if (++tries > 600 || out.length >= n) break;
    const t = gen.natural(x, z);
    if (!t.water && !t.lava && out.every((s) => Math.hypot(s.x - x, s.z - z) > 160)) out.push({ x, z });
  }
  const from = gen.camp ?? { x: 0, z: 0 };
  return out.sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z));
}

// The fortresses of each country, gentlest first (docs/world-lore.md Q3): a fortress belongs to the
// country it stands in. The Open Ocean has no land and so no fortress: its arc storms the four that
// stand nearest its waters.
function fortressesByCountry(gen, fortresses) {
  const by = new Map();
  for (const f of fortresses.values()) {
    const tier = gen?.regionAt?.(f.x, f.z)?.tier;
    if (!tier) continue;
    if (!by.has(tier)) by.set(tier, []);
    by.get(tier).push(f);
  }
  if (gen?.regionMap) {
    const sea = [];
    for (const s of tierSpots(gen.regionMap, 'ocean', (gen.seed ?? 1) + 977)) if (sea.push(s) >= 300) break;
    if (sea.length) {
      const reach = (f) => Math.min(...sea.map(([x, z]) => Math.hypot(f.x - x, f.z - z)));
      by.set('ocean', [...fortresses.values()].map((f) => [f, reach(f)]).sort((a, b) => a[1] - b[1]).slice(0, 4).map(([f]) => f));
    }
  }
  for (const list of by.values()) list.sort((a, b) => a.tier - b.tier || a.level - b.level);
  return by;
}

const MERC_ARCS = Object.freeze([
  {
    id: 'merc_iron_company',
    isMerc: true,
    name: 'Mercenary Saga I: The Iron Company Betrayal',
    badge: 'Mercenary Saga I',
    color: '#e67e35',
    summary: 'Hunt down Free-Company captains who broke Hesper\'s truce and fortified the borderlands.',
    levels: [15, 22, 30, 42, 55, 68, 82, 96, 110, 124, 138, 150],
    fortresses: ['fortress:0', 'fortress:1', 'fortress:4', 'fortress:9', 'fortress:12', 'fortress:15'],
    rosterIndices: [0, 3, 10, 14, 21, 29],
  },
  {
    id: 'merc_warlord_wars',
    isMerc: true,
    name: 'Mercenary Saga II: Blood & Banner of the Warlords',
    badge: 'Mercenary Saga II',
    color: '#c93a4a',
    summary: 'Break the Warlord coalition across canyons, peaks, and frozen passes, and uncover their Unbound masters.',
    levels: [160, 185, 215, 245, 280, 315, 350, 385, 420, 450, 475, 500],
    fortresses: ['fortress:17', 'fortress:18', 'fortress:20', 'fortress:23', 'fortress:27', 'fortress:31'],
    rosterIndices: [47, 50, 52, 55, 57, 60],
  },
  {
    id: 'merc_sovereign_watch',
    isMerc: true,
    name: 'Mercenary Saga III: Velaris Pact & Hesper\'s Guard',
    badge: 'Mercenary Saga III',
    color: '#ff2e55',
    summary: 'Unite High Arbiter Morvain, Tier 1 Apex Legends, and Hesper\'s Watchers against the Unbound Citadels.',
    levels: [520, 560, 600, 640, 680, 720, 760, 800, 840, 880, 920, 960],
    fortresses: ['fortress:34', 'fortress:36', 'fortress:40', 'fortress:42', 'fortress:45', 'fortress:47'],
    rosterIndices: [64, 66, 67, 68, 69, 99],
  },
]);

/**
 * Computes a deterministic continental dry-land coordinate inside angular sector `sector` (`0..11`)
 * and distance band `dist`, matching the `22,464 × 10,560` elliptical continent spread.
 *
 * @param {Object} gen - `Worldgen` instance.
 * @param {number} sector - Compass sector (`0..11`).
 * @param {number} dist - Nominal distance from camp/origin.
 * @param {number} salt - Deterministic hash salt.
 * @param {boolean} [allowSea=false] - Whether open ocean coordinates are permitted.
 * @returns {{ x: number, z: number }} Continental coordinate.
 */
function sectorSpot(gen, sector, dist, salt, allowSea = false) {
  const from = gen?.camp ?? { x: 0, z: 0 };
  const worldTurn = hash2(gen?.seed ?? 1, 71, 963) * Math.PI * 2;
  const span = (Math.PI * 2) / 12;
  const xStretch = 1.35;
  const zStretch = 0.68;

  for (let ring = 0; ring < 14; ring++) {
    const r = Math.max(220, dist + (ring % 2 === 0 ? 1 : -1) * Math.ceil(ring / 2) * 420);
    for (let i = 0; i < 7; i++) {
      const offset = (hash2(sector * 41 + ring, salt * 17 + i, (gen?.seed ?? 1) + 511) - 0.5) * span * 0.85;
      const a = worldTurn + sector * span + offset;
      const x = Math.round(from.x + Math.cos(a) * r * xStretch);
      const z = Math.round(from.z + Math.sin(a) * r * zStretch);
      if (!gen?.natural) return { x, z };
      if (!allowSea && gen.continent(x, z) < gen.type.sea + 0.015) continue;
      const t = gen.natural(x, z);
      if (allowSea || (!t.water && !t.lava)) return { x, z };
    }
  }
  const angle = worldTurn + sector * span;
  return {
    x: Math.round(from.x + Math.cos(angle) * dist * xStretch),
    z: Math.round(from.z + Math.sin(angle) * dist * zStretch),
  };
}

/**
 * Generates the complete catalog of **180 World & Mercenary Story Quests** (15 arcs × 12 chapters)
 * deterministically bound to the live world's Fortresses, Dungeons, Keepers, Twelve Seals, Velaris,
 * and continental sector spots.
 *
 * How:
 * - Builds 12 Regional Main Story Arcs (`144` quests), mapping each region's 4 continental Fortresses,
 *   regional Known/Calamity Dungeon, Keeper Hearth, Twelve Seal, and Watcher Reconnaissance posts.
 * - Builds 3 Mercenary Saga Arcs (`36` quests) tied directly to `FORTRESS_SPECS` and named fighters
 *   in `game.mercenaries.roster` (`STORY_LINKS`).
 * Why: Every quest has real coordinates across the `22,464 × 10,560` globe, explicit ties to Hesper's
 * overarching narrative, and concrete 3D gameplay objectives.
 * Benefits:
 * - 180 main questlines cleanly organized by Arc, Region, and Mercenary Saga with zero overlap clutter.
 *
 * @param {Object} game - Live `Game` instance.
 * @returns {{ arcs: Array<Object>, quests: Array<Object>, byId: Map<string, Object> }}
 */
export function buildWorldStoryCatalog(game) {
  const gen = game?.gen;
  const roster = game?.mercenaries?.roster ?? [];
  const fortresses = gen?.fortresses ?? new Map();
  const quests = [];
  const arcs = [];
  const byId = new Map();

  const fortByCountry = fortressesByCountry(gen, fortresses);

  const pushQuest = (arc, q) => {
    const full = {
      ...q,
      arcId: arc.id,
      arcName: arc.name,
      isMerc: !!arc.isMerc,
      color: arc.color,
    };
    arc.questIds.push(full.id);
    quests.push(full);
    byId.set(full.id, full);
  };

  // 1. 12 Continental Regional Main Story Arcs × 12 Chapters = 144 World Main Quests
  REGIONAL_ARCS.forEach((arcSpec, arcIdx) => {
    const reg = regionOf(arcSpec.biome);
    const biomeName = BIOMES[arcSpec.biome]?.name ?? arcSpec.badge;
    const regForts = fortByCountry.get(arcSpec.biome) ?? [];
    // Each arc takes its own country's seal and keepers (docs/world-lore.md Q3). Quest ids stay
    // `${arc}:${chapter}`, so a saved chapter keeps its id and only its target follows the fix.
    const [keeper = null, secondKeeper = null] = countryKeepers(arcSpec.biome);
    const keeperSite = keeper ? game?.encounters?.sites?.get(keeper.id) : null;
    const secondSite = secondKeeper ? game?.encounters?.sites?.get(secondKeeper.id) : null;
    const twelveId = countryGuardian(arcSpec.biome) ?? TWELVE_ORDER[arcIdx % TWELVE_ORDER.length];
    const twelveSite = gen?.twelve?.get(twelveId);
    const dungeon = arcSpec.dungeonKey ? gen?.fixedDungeons?.get(arcSpec.dungeonKey) : null;
    const quietSpot = keeper ? null : countrySpot(gen, arcSpec.biome, 613 + arcIdx * 7);
    const minLv = Math.max(1, reg.min ?? 10);
    const maxLv = Math.max(minLv + 20, reg.cap ?? 100);
    const lvAt = (stepIdx) => Math.round(minLv + ((maxLv - minLv) * stepIdx) / 11);

    const arc = {
      id: arcSpec.id,
      name: `${arcSpec.badge}: ${arcSpec.name}`,
      badge: arcSpec.badge,
      biome: arcSpec.biome,
      isMerc: false,
      color: arcSpec.color,
      summary: `Twelve connected main chapters across ${biomeName} (Lv ${minLv}–${maxLv}) tracing Hesper's Watchers, Unbound Fortresses, and the Seal of ${LORE[twelveId]?.name ?? twelveId}.`,
      questIds: [],
    };

    // the open-ground chapters stand in the arc's own country, nearest first; the Open Ocean's at sea
    const own = arcSpec.biome === 'ocean' ? [] : countrySpots(gen, arcSpec.biome, 431 + arcIdx * 13, 5);
    const spotA = own[0] ?? sectorSpot(gen, arcSpec.sector, 700 + arcIdx * 380, 1, arcSpec.biome === 'ocean');
    const spotB = own[1] ?? sectorSpot(gen, arcSpec.sector, 2900 + arcIdx * 620, 2, arcSpec.biome === 'ocean');
    const spotC = own[2] ?? sectorSpot(gen, arcSpec.sector, 5400 + arcIdx * 760, 3, arcSpec.biome === 'ocean');
    const spotD = own[3] ?? sectorSpot(gen, arcSpec.sector, 8600 + arcIdx * 820, 4, arcSpec.biome === 'ocean');
    const spotE = own[4] ?? sectorSpot(gen, arcSpec.sector, 12200 + arcIdx * 780, 5, arcSpec.biome === 'ocean');

    const f0 = regForts[0];
    const f1 = regForts[1];
    const f2 = regForts[2];
    const f3 = regForts[3];

    const captainA = roster[(arcIdx * 5 + 1) % Math.max(1, roster.length)];
    const captainB = roster[(arcIdx * 5 + 42) % Math.max(1, roster.length)];

    const hearth = (k, site, fallback) => ({
      title: `The Hearth of ${k.name}`,
      kind: 'keeper',
      keeperId: k.id,
      text: `Restore ${k.name}'s hearth at ${k.site}`,
      hesperLink: `Hesper taught that Keeper hearths stabilize the region's ley lines against Titan erosion.`,
      x: site?.x ?? fallback.x,
      z: site?.z ?? fallback.z,
      target: 1,
    });
    // The Canyon Lands, Snowy Peaks and Ashlands have no keeper: their seventh chapter is a Watch cairn.
    const cairn = {
      title: `No Hearth in ${biomeName}`,
      kind: 'beacon',
      text: `Reach the Watchers' cairn in ${biomeName}, a country with no keeper`,
      hesperLink: `No keeper ever lit a hearth in ${biomeName}, so nothing there pushes the dusk back. Hesper's Watchers keep a cairn there instead.`,
      x: quietSpot?.x ?? spotC.x,
      z: quietSpot?.z ?? spotC.z,
      target: 1,
    };

    const templates = [
      {
        title: `First Signal in ${biomeName}`,
        kind: 'beacon',
        text: `Reach Hesper's outer signal marker in ${biomeName}`,
        hesperLink: `Hesper planted old watch-cairns across ${biomeName} to track dusk tremors before the prologue began.`,
        x: spotA.x,
        z: spotA.z,
        target: 1,
      },
      {
        title: `Unbound Scouts of ${arcSpec.badge}`,
        kind: 'skirmish',
        text: `Ambush and defeat the Unbound scouting band in ${biomeName}`,
        hesperLink: `Hesper intercepted coded Choir dispatches moving across ${biomeName}'s border roads.`,
        x: spotB.x,
        z: spotB.z,
        target: 3,
      },
      {
        title: `Raid: ${f0?.name ?? `${arcSpec.badge} Palisade`}`,
        kind: 'fortress',
        fortressKey: f0?.key ?? null,
        text: `Storm ${f0?.name ?? `the ${arcSpec.badge} outpost`}, defeat its garrison, and claim the War Banner`,
        hesperLink: `Unbound sellswords seized ${f0?.name ?? 'this outpost'} to cut off Hesper's lowland couriers.`,
        x: f0?.x ?? spotB.x,
        z: f0?.z ?? spotB.z,
        target: 1,
      },
      {
        title: `Cipher for the Settlements`,
        kind: 'talk',
        text: `Carry Hesper's warning to any Village Elder or Guildmaster (or report to Hesper)`,
        hesperLink: `Hesper trusts only the Elders and Guildmasters to circulate Seal tremor charts.`,
        x: gen?.camp ? gen.camp.x + 0.5 : spotA.x,
        z: gen?.camp ? gen.camp.z + 0.5 : spotA.z,
        target: 1,
      },
      {
        title: `Sellsword Duel: ${captainA?.shortName ?? 'Rogue Captain'}`,
        kind: 'merc',
        mercRosterId: captainA?.id ?? null,
        mercName: captainA?.name ?? 'Rogue Captain',
        text: `Track down and defeat ${captainA?.name ?? 'the Unbound captain'} patrolling ${biomeName}`,
        hesperLink: `Hesper's dossier names ${captainA?.shortName ?? 'this captain'} as a paid escort for Choir relic thieves.`,
        x: spotC.x,
        z: spotC.z,
        target: 1,
      },
      {
        title: `Assault: ${f1?.name ?? `${arcSpec.badge} Bastion`}`,
        kind: 'fortress',
        fortressKey: f1?.key ?? null,
        text: `Raid ${f1?.name ?? 'the middle bastion'} and raise Hesper's peace over its War Banner`,
        hesperLink: `Breaking ${f1?.name ?? 'this bastion'} reopens the ancient Watcher road across ${biomeName}.`,
        x: f1?.x ?? spotC.x,
        z: f1?.z ?? spotC.z,
        target: 1,
      },
      keeper ? hearth(keeper, keeperSite, spotC) : cairn,
      !dungeon && secondKeeper ? hearth(secondKeeper, secondSite, spotD) : {
        title: `Depths of ${dungeon?.name ?? `${arcSpec.badge} Vault`}`,
        kind: 'dungeon',
        dungeonKey: dungeon?.key ?? null,
        text: `Reach Floor 3+ (or clear) inside ${dungeon?.name ?? 'a regional dungeon'}`,
        hesperLink: `Hesper believes fragments of the pre-Seal Titan blueprints lie buried inside ${dungeon?.name ?? 'deep vaults'}.`,
        x: dungeon ? dungeon.x + 0.5 : spotD.x,
        z: dungeon ? dungeon.z + 0.5 : spotD.z,
        target: 1,
      },
      {
        title: `Siege: ${f2?.name ?? `${arcSpec.badge} Redoubt`}`,
        kind: 'fortress',
        fortressKey: f2?.key ?? null,
        text: `Storm ${f2?.name ?? 'the outer redoubt'}, defeat its Warlord, and claim its War Banner`,
        hesperLink: `Outer Watchers vanished near ${f2?.name ?? 'this stronghold'} while mapping Unbound supply lines.`,
        x: f2?.x ?? spotD.x,
        z: f2?.z ?? spotD.z,
        target: 1,
      },
      {
        title: `Warband Intercept: ${captainB?.shortName ?? 'Choir Enforcer'}`,
        kind: 'merc',
        mercRosterId: captainB?.id ?? null,
        mercName: captainB?.name ?? 'Choir Enforcer',
        text: `Defeat ${captainB?.name ?? 'the mercenary warlord'} and scatter their Choir guard`,
        hesperLink: `Hesper warned that ${captainB?.shortName ?? 'this warlord'} hunts anyone carrying Seal fragments.`,
        x: spotE.x,
        z: spotE.z,
        target: 1,
      },
      {
        title: `Fall of ${f3?.name ?? `${arcSpec.badge} Citadel`}`,
        kind: 'fortress',
        fortressKey: f3?.key ?? null,
        text: `Liberate ${f3?.name ?? 'the grand citadel'} at the far reach of ${biomeName}`,
        hesperLink: `The deepest ${biomeName} fortress shelters an Unbound Choir War-Council threatening Hesper's camp.`,
        x: f3?.x ?? spotE.x,
        z: f3?.z ?? spotE.z,
        target: 1,
      },
      {
        title: `Chronicle of ${LORE[twelveId]?.name ?? biomeName}`,
        kind: 'seal',
        twelveId,
        text: `Defeat 12 creatures in ${biomeName}. After Act I, you can claim its Seal instead.`,
        hesperLink: `Completes Hesper's Grand Chronicle for ${biomeName}, binding its skies and roads back to the Watchfire.`,
        x: twelveSite ? twelveSite.x + 0.5 : spotE.x,
        z: twelveSite ? twelveSite.z + 0.5 : spotE.z,
        target: 1,
      },
    ];

    // A country with fewer than four fortresses (the Snowy Peaks, Frozen Wastes, Ashlands and Volcano have
    // three) fills the gap with its second keeper's hearth when no other chapter has it (Driftmuzzle in
    // the Frozen Wastes, Kilncrown in the Volcano), else an Unbound war camp in the open.
    let spare = secondKeeper && !templates.some((t) => t.keeperId === secondKeeper.id) ? secondKeeper : null;
    const CAMPS = ["Outriders' Camp", 'War Camp', 'Siege Camp', 'War-Council Camp'];
    let slot = -1; // which of the four fortress chapters: the camp takes that raid's weight
    const chapters = templates.map((tpl) => {
      if (tpl.kind === 'fortress') slot++;
      if (tpl.kind !== 'fortress' || tpl.fortressKey) return tpl;
      if (spare) {
        const k = spare;
        spare = null;
        return hearth(k, secondSite, tpl);
      }
      return {
        title: `Unbound ${CAMPS[Math.min(slot, CAMPS.length - 1)]} in ${biomeName}`,
        kind: 'skirmish',
        camp: true,
        text: `Break the Unbound camp in ${biomeName}: defeat its five marauders`,
        hesperLink: `${biomeName} has no fortress left for the Unbound to hold, so they camp in the open and move by night.`,
        x: tpl.x,
        z: tpl.z,
        target: 5,
      };
    });

    chapters.forEach((tpl, stepIdx) => {
      const lv = lvAt(stepIdx);
      const id = `${arcSpec.id}:${stepIdx + 1}`;
      const coins = Math.round((45 + lv * 3.2) * (tpl.kind === 'fortress' || tpl.camp ? 1.5 : 1));
      const xpLevels = +(0.35 + stepIdx * 0.12).toFixed(2);
      const statPoints = stepIdx === 5 || stepIdx === 11 ? 1 : 0;
      const skillPoints = stepIdx === 11 ? 2 : stepIdx === 5 ? 1 : 0;
      pushQuest(arc, {
        id,
        chapter: stepIdx + 1,
        biome: arcSpec.biome,
        regionName: biomeName,
        sector: arcSpec.sector,
        level: lv,
        ...tpl,
        reward: { coins, xpLevels, statPoints, skillPoints },
      });
    });

    arcs.push(arc);
  });

  // 2. 3 Dedicated Mercenary Saga Arcs × 12 Chapters = 36 Mercenary Story Quests
  MERC_ARCS.forEach((mArc, mIdx) => {
    const arc = {
      id: mArc.id,
      name: mArc.name,
      badge: mArc.badge,
      biome: 'meadow',
      isMerc: true,
      color: mArc.color,
      summary: mArc.summary,
      questIds: [],
    };

    for (let i = 0; i < 12; i++) {
      const lv = mArc.levels[i];
      const sector = (mIdx * 4 + i) % 12;
      const spot = sectorSpot(gen, sector, 900 + mIdx * 4200 + i * 1100, 30 + i);
      const fortKey = mArc.fortresses[Math.floor(i / 2)] ?? null;
      const fort = fortKey ? fortresses.get(fortKey) : null;
      const rosterIdx = mArc.rosterIndices[Math.floor(i / 2)] ?? (i * 7) % Math.max(1, roster.length);
      const merc = roster[rosterIdx % Math.max(1, roster.length)];
      const id = `${mArc.id}:${i + 1}`;
      const coins = Math.round(110 + lv * 5.2);
      const xpLevels = +(0.5 + i * 0.16).toFixed(2);
      const statPoints = i % 3 === 2 ? 1 : 0;
      const skillPoints = i === 5 || i === 11 ? 2 : 0;

      // Alternate between Mercenary Duel / Warband Skirmish (even) and 3D Fortress Raid (odd)
      if (i % 2 === 1 && fort) {
        pushQuest(arc, {
          id,
          chapter: i + 1,
          biome: fort.biome,
          regionName: BIOMES[fort.biome]?.name ?? 'Frontier',
          sector: fort.sector,
          level: Math.max(lv, fort.level),
          kind: 'fortress',
          fortressKey: fort.key,
          mercRosterId: merc?.id ?? null,
          mercName: merc?.name ?? null,
          title: `Mercenary Raid: ${fort.name}`,
          text: `Raid ${fort.name}, defeat ${merc?.shortName ?? 'its Warlord'}'s garrison, and seize the War Banner`,
          hesperLink: `Hesper tracked Free-Company bullion flowing into ${fort.name} to finance the Unbound Choir.`,
          x: fort.x,
          z: fort.z,
          target: 1,
          reward: { coins: Math.round(coins * 1.4), xpLevels, statPoints, skillPoints },
        });
      } else if (i === 11 && mIdx === 2 && gen?.exileCity) {
        const ex = gen.exileCity;
        pushQuest(arc, {
          id,
          chapter: i + 1,
          biome: 'meadow',
          regionName: 'City of Velaris',
          sector,
          level: lv,
          kind: 'talk',
          text: `Parley with High Arbiter Morvain in Velaris (or report to Hesper) to seal the Sovereign Watch`,
          hesperLink: `Hesper and High Arbiter Morvain bind the honorable Free Companies into Emberglade's final defense.`,
          title: `The Velaris Pact & Hesper's Guard`,
          x: ex.x,
          z: ex.z,
          target: 1,
          reward: { coins: coins * 2, xpLevels: 3.0, statPoints: 3, skillPoints: 4 },
        });
      } else if (i % 4 === 2) {
        pushQuest(arc, {
          id,
          chapter: i + 1,
          biome: REGION_ORDER[sector] ?? 'meadow',
          regionName: BIOMES[REGION_ORDER[sector]]?.name ?? 'Wilds',
          sector,
          level: lv,
          kind: 'skirmish',
          title: `Warband Ambush: Sector ${sector + 1}`,
          text: `Intercept and defeat the rogue mercenary raiding column in ${BIOMES[REGION_ORDER[sector]]?.name ?? 'the frontier'}`,
          hesperLink: `Hesper's scouts spotted rogue sellswords looting watcher supply wagons bound for the villages.`,
          x: spot.x,
          z: spot.z,
          target: 4,
          reward: { coins, xpLevels, statPoints, skillPoints },
        });
      } else {
        pushQuest(arc, {
          id,
          chapter: i + 1,
          biome: REGION_ORDER[sector] ?? 'meadow',
          regionName: BIOMES[REGION_ORDER[sector]]?.name ?? 'Frontier',
          sector,
          level: lv,
          kind: 'merc',
          mercRosterId: merc?.id ?? null,
          mercName: merc?.name ?? 'Mercenary Captain',
          title: `Mercenary Contract: ${merc?.shortName ?? 'The Iron Captain'}`,
          text: `Confront and defeat ${merc?.name ?? 'the mercenary captain'} at their frontier camp`,
          hesperLink: merc?.storyLink?.lore
            ? `Hesper's Ledger: ${merc.storyLink.lore}`
            : `Hesper uncovered a blood-contract linking ${merc?.shortName ?? 'this mercenary'} to the Unbound Choir.`,
          x: spot.x,
          z: spot.z,
          target: 1,
          reward: { coins, xpLevels, statPoints, skillPoints },
        });
      }
    }

    arcs.push(arc);
  });

  return { arcs, quests, byId };
}

/**
 * Runtime controller for Emberglade's 180 World & Mercenary Story Quests and 48 3D Fortresses.
 */
export class WorldStory {
  /**
   * Initializes `WorldStory` from saved world data and builds the deterministic 180-quest catalog.
   *
   * @param {Object} game - Owning `Game` instance.
   * @param {Object|null} [saved=null] - Persisted `worldStory` state from save JSON.
   */
  constructor(game, saved = null) {
    this.game = game;
    const s = saved && typeof saved === 'object' ? saved : {};
    this.completed = new Set(Array.isArray(s.completed) ? s.completed.filter((id) => typeof id === 'string') : []);
    this.claimed = new Set(Array.isArray(s.claimed) ? s.claimed.filter((id) => typeof id === 'string') : []);
    this.liberated = new Set(Array.isArray(s.liberated) ? s.liberated.filter((id) => typeof id === 'string') : []);
    this.discovered = new Set(Array.isArray(s.discovered) ? s.discovered.filter((id) => typeof id === 'string') : []);
    this.progress = Object.fromEntries(
      Object.entries(s.progress && typeof s.progress === 'object' ? s.progress : {})
        .filter(([, n]) => Number.isFinite(n) && n >= 0),
    );
    this.milestonesClaimed = new Set(Array.isArray(s.milestonesClaimed) ? s.milestonesClaimed.filter((n) => Number.isFinite(n)) : []);
    this.trackedId = typeof s.trackedId === 'string' ? s.trackedId : null;
    this.userTracked = !!s.userTracked;

    this.catalog = buildWorldStoryCatalog(game);
    // Validate trackedId against catalog; pick the first open quest if none set
    if (this.trackedId && !this.catalog.byId.has(this.trackedId)) this.trackedId = null;
    if (!this.trackedId) {
      const first = this.catalog.quests.find((q) => !this.completed.has(q.id));
      if (first) this.trackedId = first.id;
    }

    this.activeFortressKey = null;
    this.activeEncounterId = null;
    this.wait = 0;
    this.syncRetroactive();
  }

  get arcs() { return this.catalog.arcs; }
  get quests() { return this.catalog.quests; }
  get totalCount() { return this.catalog.quests.length; }
  get completedCount() { return this.completed.size; }
  get readyCount() {
    let n = 0;
    for (const id of this.completed) if (!this.claimed.has(id)) n++;
    return n;
  }

  /**
   * Re-evaluates passive state-backed story chapters (Keepers restored, Twelve seals claimed,
   * Dungeons cleared, Mercenaries defeated, Fortresses liberated) so progress never gets stuck.
   */
  syncRetroactive() {
    const g = this.game;
    for (const q of this.catalog.quests) {
      if (this.completed.has(q.id)) continue;
      if (q.kind === 'fortress' && q.fortressKey && this.liberated.has(q.fortressKey)) {
        this.markComplete(q, false);
      } else if (q.kind === 'keeper' && q.keeperId && (g.encounters?.restored?.has(q.keeperId) || g.gen?.restored?.has(q.keeperId))) {
        this.markComplete(q, false);
      } else if (q.kind === 'seal' && q.twelveId && g.twelve?.taken?.includes(q.twelveId)) {
        this.markComplete(q, false);
      } else if (q.kind === 'dungeon' && q.dungeonKey && ((g.dungeons?.bestFloor?.[q.dungeonKey] ?? 0) >= 3 || (g.dungeons?.clears?.[q.dungeonKey] ?? 0) > 0)) {
        this.markComplete(q, false);
      } else if (q.kind === 'merc' && q.mercRosterId && g.mercenaries?.defeated?.has(q.mercRosterId)) {
        this.markComplete(q, false);
      }
    }
  }

  /**
   * Returns a quest descriptor by ID.
   *
   * @param {string} id - Quest ID.
   * @returns {Object|null} Quest descriptor or `null`.
   */
  byId(id) {
    return this.catalog.byId.get(id) ?? null;
  }

  /**
   * Pins a World Story or Mercenary Story quest to the HUD, Compass, and Guide beam.
   *
   * @param {string} id - Quest ID.
   * @returns {boolean} True when tracked successfully.
   */
  track(id) {
    const q = this.byId(id);
    if (!q) return false;
    this.trackedId = q.id;
    this.userTracked = true;
    this.discovered.add(q.id);
    this.game.guide?.follow({ id: WORLD_STORY_GUIDE_ID });
    this.game.emit('worldstory', { state: 'track', id: q.id });
    return true;
  }

  /** @returns {Object|null} Currently tracked quest descriptor (auto-advancing to next open if done). */
  trackedQuest() {
    if (this.trackedId) {
      const q = this.byId(this.trackedId);
      if (q && !this.claimed.has(q.id)) return q;
    }
    const pLv = this.game.progress?.level ?? 1;
    const open = this.catalog.quests.filter((q) => !this.completed.has(q.id));
    if (!open.length) return this.catalog.quests.find((q) => !this.claimed.has(q.id)) ?? null;
    open.sort((a, b) => Math.abs(a.level - pLv) - Math.abs(b.level - pLv));
    return open[0];
  }

  /**
   * Resolves the Guide destination descriptor for `WORLD_STORY_GUIDE_ID`.
   *
   * @returns {Object} Destination descriptor compatible with `Guide` and `BigMap`.
   */
  guideSpot() {
    const q = this.trackedQuest();
    if (!q) return { name: 'World Story Complete', note: 'All 180 World & Mercenary Story Chronicles are complete!' };
    if (this.completed.has(q.id)) return { name: q.title, note: 'Reward ready to claim.' };
    const p = this.game.player;
    const d = Math.round(Math.hypot(q.x - p.x, q.z - p.z));
    return {
      x: q.x,
      z: q.z,
      name: q.title,
      note: `${q.arcName} (Lv ${q.level}) · ${q.text} — ${q.hesperLink}`,
      arrive: q.kind === 'fortress' ? 'Storm the Fortress and defeat its garrison!' : q.text,
      color: q.color ?? '#ffd24a',
      distance: d,
      way: bearing(p.x, p.z, q.x, q.z),
    };
  }

  /**
   * Marks a quest complete, notifies the player, and rotates tracking if needed.
   *
   * @param {Object} q - Quest descriptor.
   * @param {boolean} [announce=true] - Whether to emit toast notifications.
   */
  markComplete(q, announce = true) {
    if (!q || this.completed.has(q.id)) return;
    this.completed.add(q.id);
    this.discovered.add(q.id);
    this.progress[q.id] = q.target ?? 1;
    if (announce) {
      this.game.toast(`★ Story Complete: ${q.title}! ${claimedInMercMenu(q) ? 'Claim in Mercenaries & Bounties' : 'Claim in Chronicle (J → Chronicle)'}`);
    }
    this.game.emit('worldstory', { state: 'complete', id: q.id });
  }

  /**
   * Claims rewards (coins, scaled XP, bonus stat/skill points) for a completed World Story quest.
   *
   * @param {string} id - Quest ID.
   * @returns {boolean} True when claimed.
   */
  claim(id) {
    const q = this.byId(id);
    if (!q || !this.completed.has(id) || this.claimed.has(id)) return false;
    this.claimed.add(id);
    const g = this.game;
    const r = q.reward ?? {};
    if (r.coins) g.give('coin', r.coins, true);
    if (r.statPoints) g.progress?.addBonusStats?.(r.statPoints);
    if (r.skillPoints) g.progress?.addBonusSkills?.(r.skillPoints);
    if (r.xpLevels) g.gainXp(Math.round(xpToNext(g.progress?.level ?? 1) * r.xpLevels));
    checkTitleUnlocks(g);
    g.toast(`Claimed ${q.title}: +${r.coins ?? 0} coins, +${r.xpLevels ?? 0} lv XP`);
    g.emit('inv');
    g.emit('progress');
    g.emit('worldstory', { state: 'claimed', id });
    return true;
  }

  /**
   * Claims every completed-but-unclaimed World Story quest reward at once.
   *
   * @returns {number} Number of quests claimed.
   */
  claimAllReady() {
    let total = 0;
    for (const q of this.catalog.quests) {
      if (this.completed.has(q.id) && !this.claimed.has(q.id)) {
        if (this.claim(q.id)) total++;
      }
    }
    return total;
  }

  /**
   * Returns the next unclaimed Hesper Chronicle Milestone (if its required completion count is met or upcoming).
   *
   * @returns {{ next: Object|null, ready: Object|null }}
   */
  hesperMilestoneState() {
    const done = this.completed.size;
    const ready = HESPER_MILESTONES.find((m) => done >= m.count && !this.milestonesClaimed.has(m.count)) ?? null;
    const next = HESPER_MILESTONES.find((m) => !this.milestonesClaimed.has(m.count)) ?? null;
    return { ready, next, done };
  }

  /**
   * Claims Hesper's Chronicle Milestone reward once `completed.size >= milestone.count`.
   *
   * @returns {Object|null} Claimed milestone descriptor or `null`.
   */
  claimHesperMilestone() {
    const { ready } = this.hesperMilestoneState();
    if (!ready) return null;
    this.milestonesClaimed.add(ready.count);
    const g = this.game;
    g.give('coin', ready.coins, true);
    if (ready.statPoints) g.progress?.addBonusStats?.(ready.statPoints);
    if (ready.skillPoints) g.progress?.addBonusSkills?.(ready.skillPoints);
    g.gainXp(Math.round(xpToNext(g.progress?.level ?? 1) * ready.xpLevels));
    checkTitleUnlocks(g);
    g.toast(`Hesper's Watchfire Milestone (${ready.count} Chronicles): ${ready.title}! +${ready.coins} coins`);
    g.emit('inv');
    g.emit('progress');
    g.emit('worldstory', { state: 'milestone', count: ready.count });
    return ready;
  }

  /**
   * Generates dynamic RPG dialogue lines for Hesper reacting to the player's World Story & Fortress progress.
   *
   * @returns {string[]} Lines for Hesper's dialogue window.
   */
  hesperChronicleLines() {
    const done = this.completed.size;
    const forts = this.liberated.size;
    const mercDone = this.catalog.quests.filter((q) => q.isMerc && this.completed.has(q.id)).length;
    const nextQ = this.trackedQuest();
    const lines = [
      `My Watchers across the twelve seas report ${done} of ${this.totalCount} Chronicles fulfilled, and ${forts} of ${this.game.gen?.fortresses?.size ?? 48} Fortresses liberated.`,
    ];
    if (mercDone > 0) {
      lines.push(`You've broken ${mercDone} links of the Mercenary Choir's iron chain. Even the Free Companies whisper your name now.`);
    }
    if (nextQ) {
      lines.push(`Next dispatch — ${nextQ.title} (${nextQ.regionName}, Lv ${nextQ.level}): ${nextQ.hesperLink}`);
    }
    return lines;
  }

  /**
   * Spawns real 3D Fortress Raiders + a Named Fortress Captain when the player approaches an
   * unliberated Fortress within `FORTRESS_WAKE` tiles.
   *
   * @param {Object} f - Fortress descriptor from `gen.fortresses`.
   */
  wakeFortress(f) {
    const g = this.game;
    if (!f || this.liberated.has(f.key) || g.rules?.enemies === 0) return;
    if (this.activeFortressKey === f.key) return;
    const mercs = g.mercenaries;
    if (!mercs) return;
    this.activeFortressKey = f.key;
    mercs.clearSiteFighters(f.key);

    const roster = mercs.roster;
    const capTpl = roster[(f.captainIdx ?? 0) % roster.length];
    const raiderCount = f.raiders ?? 3;
    const rOffsets = [[-3, 3], [3, 3], [-4, 0], [4, 0], [-2, -2], [2, -2], [0, 4], [-3, -4]];

    for (let i = 0; i < raiderCount; i++) {
      const [ox, oz] = rOffsets[i % rOffsets.length];
      const tpl = roster[(f.captainIdx + i + 3) % roster.length];
      const fx = f.x + ox + 0.5, fz = f.z + oz + 0.5;
      mercs.spawnSiteFighter({
        id: `${f.key}:raider:${i}`,
        template: tpl,
        x: fx,
        y: f.h,
        z: fz,
        siteKey: f.key,
        siteX: f.x + 0.5,
        siteZ: f.z + 0.5,
        fortressKey: f.key,
        level: Math.max(1, Math.round(f.level * 0.85)),
        hpScale: 0.78,
        hitScale: 0.85,
        shortName: `${f.name.split(' ')[0]} Raider`,
        title: `Fortress Garrison (${f.tierLabel})`,
        isRaider: true,
      });
    }

    // Fortress Captain / Warlord standing near the War Banner
    mercs.spawnSiteFighter({
      id: `${f.key}:captain`,
      template: capTpl,
      x: f.x + 0.5,
      y: f.h,
      z: f.z - 0.5,
      siteKey: f.key,
      siteX: f.x + 0.5,
      siteZ: f.z + 0.5,
      fortressKey: f.key,
      level: f.level,
      hpScale: 1.35,
      hitScale: 1.15,
      title: `Warlord of ${f.name}`,
      cry: `You dare storm ${f.name}? The Unbound banner will never fall!`,
      isRaider: false,
    });

    g.toast(`⚔ Fortress Raid: ${f.name} (Lv ${f.level})! Defeat the garrison and claim the War Banner!`);
    g.emit('worldstory', { state: 'raid_start', fortress: f.key });
  }

  /**
   * Spawns a site-pinned Mercenary Duelist or Unbound Skirmish band when approaching a `'merc'`
   * or `'skirmish'` World Story site.
   *
   * @param {Object} q - Story quest descriptor.
   */
  wakeEncounter(q) {
    const g = this.game;
    const mercs = g.mercenaries;
    if (!q || !mercs || g.rules?.enemies === 0 || this.completed.has(q.id)) return;
    if (this.activeEncounterId === q.id) return;
    if (mercs.active.some((h) => h.pinnedSite === q.id)) return;

    this.activeEncounterId = q.id;
    const roster = mercs.roster;
    const mainTpl = (q.mercRosterId && roster.find((r) => r.id === q.mercRosterId))
      ?? roster[Math.abs(q.chapter * 11 + q.sector * 7) % roster.length];

    if (q.kind === 'merc') {
      const y = g.ground(q.x, q.z);
      mercs.spawnSiteFighter({
        id: `${q.id}:merc`,
        template: mainTpl,
        x: q.x,
        y,
        z: q.z,
        siteKey: q.id,
        siteX: q.x,
        siteZ: q.z,
        storyQuestId: q.id,
        level: q.level,
        hpScale: 1.25,
        hitScale: 1.08,
        cry: `Hesper sent you to cross my path? Draw steel!`,
        isRaider: false,
      });
      g.toast(`⚔ Mercenary Encounter: ${mainTpl.name} (Lv ${q.level}) awaits!`);
    } else if (q.kind === 'skirmish') {
      const count = q.target ?? 3;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2;
        const sx = q.x + Math.cos(ang) * 4.5, sz = q.z + Math.sin(ang) * 4.5;
        const tpl = roster[(i * 9 + q.sector * 5) % roster.length];
        mercs.spawnSiteFighter({
          id: `${q.id}:skirmish:${i}`,
          template: tpl,
          x: sx,
          y: g.ground(sx, sz),
          z: sz,
          siteKey: q.id,
          siteX: q.x,
          siteZ: q.z,
          storyQuestId: q.id,
          level: Math.max(1, q.level),
          hpScale: 0.8,
          hitScale: 0.9,
          shortName: 'Unbound Marauder',
          title: 'Choir Warband',
          isRaider: true,
        });
      }
      g.toast(`⚔ Choir Ambush: ${q.title} (${count} Unbound Marauders)!`);
    }
  }

  /**
   * Handles defeating any site-pinned Fortress defender, Story Mercenary, or Skirmish raider.
   *
   * @param {Object} h - Defeated fighter from `game.mercenaries.struck()`.
   */
  onFighterDefeated(h) {
    if (!h) return;
    if (h.fortressKey) {
      const left = (this.game.mercenaries?.active ?? []).filter((f) => f.fortressKey === h.fortressKey).length;
      const fort = this.game.gen?.fortresses?.get(h.fortressKey);
      if (left === 0 && fort) {
        this.game.toast(`🏰 ${fort.name} garrison defeated! Claim the War Banner inside the keep!`);
      }
    }
    if (h.storyQuestId) {
      const q = this.byId(h.storyQuestId);
      if (q && !this.completed.has(q.id)) {
        if (q.kind === 'merc') {
          this.markComplete(q);
        } else if (q.kind === 'skirmish') {
          const next = (this.progress[q.id] ?? 0) + 1;
          this.progress[q.id] = next;
          if (next >= (q.target ?? 3)) this.markComplete(q);
        }
      }
    }
    if (h.rosterId && !h.isRaider) {
      for (const q of this.catalog.quests) {
        if (q.kind === 'merc' && q.mercRosterId === h.rosterId && !this.completed.has(q.id)) {
          this.markComplete(q);
        }
      }
    }
  }

  /**
   * How: Checks the garrison, then takes the banner before awarding liberation rewards.
   * Why: The flag and rewards should only be claimed once, and only when the flag fits in the pack.
   * Benefits: Earlier liberated saves can take their banner with their original payout intact.
   *
   * @param {string} fortressKey - Fortress identifier (`'fortress:0..47'`).
   * @returns {boolean} True when the interaction was handled.
   */
  useBanner(fortressKey) {
    const g = this.game;
    const f = g.gen?.fortresses?.get(fortressKey);
    if (!f) return false;
    const liberated = this.liberated.has(fortressKey);
    const { x, z } = f.banner;
    if (g.world.get(x, z)?.t !== 'fortress_banner') return false;
    if (!liberated) this.wakeFortress(f);
    const left = (g.mercenaries?.active ?? []).filter((h) => h.fortressKey === fortressKey).length;
    if (!liberated && left > 0 && g.rules?.enemies !== 0) {
      g.toast(`War Banner guarded! Defeat the remaining ${left} defender${left === 1 ? '' : 's'} of ${f.name} first!`);
      return true;
    }
    if (!g.takeQuestFlag(x, z, 'fortress_banner') || liberated) return true;
    this.liberated.add(fortressKey);
    if (fortressKey === 'fortress:0') g.story?.syncDewhavenSteps();
    this.discovered.add(fortressKey);
    const def = fortressTierDef(f.tier);
    const xp = Math.round(xpToNext(g.progress?.level ?? 1) * def.xpShare);
    g.give('coin', def.coins, true);
    g.gainXp(xp);
    g.herald?.(`Fortress Liberated: ${f.name}!`);
    g.toast(`🏰 Liberated ${f.name}! +${def.coins} coins, +${xp} XP`);

    // Reveal the Fortress Captain's story link intel in Mercenaries Menu
    const cap = g.mercenaries?.roster?.[f.captainIdx % (g.mercenaries?.roster?.length || 1)];
    if (cap) g.mercenaries.discovered.add(cap.id);

    for (const q of this.catalog.quests) {
      if (q.kind === 'fortress' && q.fortressKey === fortressKey) this.markComplete(q);
    }
    checkTitleUnlocks(g);
    g.emit('inv');
    g.emit('progress');
    g.emit('worldstory', { state: 'fortress_liberated', fortress: fortressKey });
    return true;
  }

  /**
   * Records world events (`talk:hesper`, `talk:elder`, `talk:guildmaster`, `talk:exile_broker`,
   * `keeper:restore`, `seal`, `dungeon_clear`) toward matching World Story quests.
   *
   * How: Gates passive `'talk'` World Story completions behind `isFeatureUnlocked(this.game, 'world_story')`
   * (unless explicitly tracked) and requires the player to have walked the quest's country (or Green Meadow)
   * so speaking to Hesper on Day 1 never auto-completes 12 continental dispatches at once.
   * Why: Previously, talking to Hesper during the Prologue fired all 12 regional talk chapters placed
   * near camp in one click, prematurely unlocking World Chronicles with 12/76 chapters done on Day 1.
   * Benefits:
   * - Preserves Hesper's clean 3-day Prologue pacing without spam toasts or spoiled World Story chapters.
   * - Regional dispatches complete naturally one country at a time once World Chronicles opens.
   *
   * @param {string} key - Event identifier.
   */
  note(key) {
    if (!key) return;
    if (key === 'talk:elder' || key === 'talk:guildmaster' || key === 'talk:hesper' || key === 'talk:exile_broker') {
      const unlocked = isFeatureUnlocked(this.game, 'world_story');
      for (const q of this.catalog.quests) {
        if (q.kind === 'talk' && !this.completed.has(q.id)) {
          const isTracked = q.id === this.trackedId;
          if (!unlocked && !isTracked) continue;
          const countryWalked = q.biome === 'meadow' || !!this.game.journal?.places?.has?.(q.biome);
          if (isTracked || (countryWalked && Math.hypot((q.x ?? 0) - this.game.player.x, (q.z ?? 0) - this.game.player.z) < 900)) {
            this.markComplete(q);
          }
        }
      }
    }
    if (key === 'keeper:restore' || key === 'seal' || key === 'dungeon_clear') {
      this.syncRetroactive();
    }
  }

  /**
   * Advances regional seal-echo chronicle chapters when slaying creatures in the matching biome.
   *
   * @param {Object} e - Slain enemy.
   * @param {string} biome - Canonical biome id where the creature died.
   */
  onCreatureSlain(e, biome) {
    if (!biome) return;
    // Record regional kills even while Act I keeps the seals dormant.
    for (const q of this.catalog.quests) {
      if (q.kind === 'seal' && q.biome === biome && !this.completed.has(q.id)) {
        const next = (this.progress[q.id] ?? 0) + 1;
        this.progress[q.id] = next;
        if (next >= 12) this.markComplete(q);
      }
    }
  }

  /**
   * Periodic world-proximity scan (`1 Hz`): discovers Fortresses & Story sites, wakes Fortress
   * garrisons and Mercenary encounters, and completes `'beacon'` reconnaissance chapters on arrival.
   *
   * @param {number} dt - Frame delta time in seconds.
   */
  tick(dt) {
    if ((this.wait -= dt) > 0) return;
    this.wait = 1;
    const g = this.game, p = g.player;
    if (!p || !g.gen) return;

    // 1. Check nearby Fortresses
    const nearForts = g.gen.fortressesNear?.(p.x, p.z, FORTRESS_DISCOVER + 10) ?? [];
    for (const f of nearForts) {
      const d = Math.hypot(f.x + 0.5 - p.x, f.z + 0.5 - p.z);
      if (d <= FORTRESS_DISCOVER && !this.discovered.has(f.key)) {
        this.discovered.add(f.key);
        g.toast(`Discovered Fortress: ${f.name} (${f.tierLabel} · Lv ${f.level})`);
      }
      if (d <= FORTRESS_WAKE && !this.liberated.has(f.key)) {
        this.wakeFortress(f);
      }
    }
    if (this.activeFortressKey) {
      const af = g.gen.fortresses?.get(this.activeFortressKey);
      if (!af || Math.hypot(af.x + 0.5 - p.x, af.z + 0.5 - p.z) > 90) {
        g.mercenaries?.clearSiteFighters(this.activeFortressKey);
        this.activeFortressKey = null;
      }
    }

    // 2. Check nearby World Story encounter / beacon sites
    const storyUnlocked = isFeatureUnlocked(g, 'world_story');
    for (const q of this.catalog.quests) {
      if (this.completed.has(q.id)) continue;
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d <= 45 && !this.discovered.has(q.id) && (storyUnlocked || q.id === this.trackedId)) this.discovered.add(q.id);
      if (q.kind === 'beacon' && d <= STORY_REACH && (storyUnlocked || q.id === this.trackedId)) {
        this.markComplete(q);
      } else if ((q.kind === 'merc' || q.kind === 'skirmish') && d <= 36) {
        this.wakeEncounter(q);
      }
    }
  }

  /**
   * Returns HUD tracker row `{ id, who, what, state, ready }` for the currently tracked World Story
   * or Mercenary quest, or `null` while gated behind Hesper's Prologue or when all 180 chapters are claimed.
   *
   * How: Checks `isFeatureUnlocked(this.game, 'world_story') || this.userTracked` before emitting a
   * row so new players finish Hesper's Prologue (or explicitly track a chapter) before the 180-chapter
   * continental campaign appears on the HUD.
   * Why: Keeps the opening HUD focused on Hesper's camp and survival basics instead of immediately
   * pointing Level 1 players to distant continental objectives.
   * Benefits:
   * - Clean early-game progression while preserving explicit tracking (`ws.track(id)`) and endgame visibility.
   *
   * @returns {Object|null} HUD row descriptor.
   */
  hudLine() {
    if (!this.userTracked && !isFeatureUnlocked(this.game, 'world_story')) return null;
    const q = this.trackedQuest();
    if (!q) return null;
    const isDone = this.completed.has(q.id);
    const isClaimed = this.claimed.has(q.id);
    if (isClaimed) return null;
    const d = Math.round(Math.hypot(q.x - this.game.player.x, q.z - this.game.player.z));
    const who = `${q.isMerc ? 'Merc Story' : 'World Story'} (${this.completed.size}/${this.totalCount}) · ${q.arcName.split(':')[0]}`;
    const state = isDone ? (claimedInMercMenu(q) ? '★ Claim in Mercenaries' : '★ Claim in Chronicle') : `${d} m`;
    return {
      id: `worldstory:${q.id}`,
      who,
      what: `${q.title} — ${q.text}`,
      state,
      ready: isDone,
    };
  }

  /**
   * Returns live Fortress Raid status when the player stands inside or beside a Fortress, or `null`.
   *
   * @returns {{ key: string, name: string, tierLabel: string, level: number, remaining: number, liberated: boolean }|null}
   */
  fortressHud() {
    const g = this.game, p = g.player;
    const f = g.gen?.fortressAt?.(Math.floor(p.x), Math.floor(p.z));
    if (!f) return null;
    const remaining = (g.mercenaries?.active ?? []).filter((h) => h.fortressKey === f.key).length;
    return {
      key: f.key,
      name: f.name,
      tierLabel: f.tierLabel,
      level: f.level,
      remaining,
      liberated: this.liberated.has(f.key),
    };
  }

  /**
   * Produces zoom-aware BigMap markers for Fortresses & World Story Quests adhering strictly to
   * `world-scale-distribution` (no zoomed-out marker pileups).
   *
   * @param {number} scale - Current BigMap scale (`px/tile`).
   * @param {number} cx - Map center X.
   * @param {number} cz - Map center Z.
   * @param {number} rx - Viewport half-width in tiles.
   * @param {number} rz - Viewport half-height in tiles.
   * @returns {Array<Object>} Marker descriptors `{ x, z, color, label, diamond, priority }`.
   */
  mapMarks(scale, cx, cz, rx, rz) {
    const out = [];
    const tracked = this.trackedQuest();
    const guideMark = this.game.guide?.mark;
    if (tracked && !this.completed.has(tracked.id)
        && (!guideMark || Math.hypot(guideMark.x - tracked.x, guideMark.z - tracked.z) > 2)) {
      out.push({
        key: tracked.id,
        kind: 'tracked',
        tracked: true,
        x: tracked.x,
        z: tracked.z,
        color: tracked.isMerc ? '#ff5a4a' : '#ffd24a',
        label: `★ ${tracked.title} (Lv ${tracked.level})`,
        diamond: true,
        priority: false,
      });
    }

    const fortresses = this.game.gen?.fortresses;
    if (scale < 0.22) {
      // Continental view: show at most 1 unliberated Fortress per sector (next tier) + discovered/liberated
      const bySector = new Map();
      if (fortresses) {
        for (const f of fortresses.values()) {
          if (this.liberated.has(f.key) || this.discovered.has(f.key)) {
            out.push({
              key: f.key,
              kind: 'fortress',
              x: f.x + 0.5,
              z: f.z + 0.5,
              color: this.liberated.has(f.key) ? '#7fe08a' : f.color,
              label: this.liberated.has(f.key) ? `🏰 ${f.name} ✓` : `🏰 ${f.name} (Lv ${f.level})`,
              diamond: true,
              priority: false,
            });
          } else if (!bySector.has(f.sector)) {
            bySector.set(f.sector, f);
          }
        }
        for (const f of bySector.values()) {
          out.push({
            key: f.key,
            kind: 'fortress',
            x: f.x + 0.5,
            z: f.z + 0.5,
            color: f.color,
            label: `🏰 ${f.name} (Lv ${f.level})`,
            diamond: true,
            priority: false,
          });
        }
      }
      return out;
    }

    // Zoomed-in regional view: show viewport Fortresses & open World Story Quests cleanly
    if (fortresses) {
      for (const f of fortresses.values()) {
        if (Math.abs(f.x - cx) > rx + 60 || Math.abs(f.z - cz) > rz + 60) continue;
        const done = this.liberated.has(f.key);
        out.push({
          key: f.key,
          kind: 'fortress',
          x: f.x + 0.5,
          z: f.z + 0.5,
          color: done ? '#7fe08a' : f.color,
          label: done ? `🏰 ${f.name} ✓` : `🏰 Raid: ${f.name} (Lv ${f.level})`,
          diamond: true,
          priority: false,
        });
      }
    }
    for (const q of this.catalog.quests) {
      if (tracked && q.id === tracked.id) continue;
      if (this.completed.has(q.id) || q.kind === 'fortress') continue;
      if (Math.abs(q.x - cx) > rx + 40 || Math.abs(q.z - cz) > rz + 40) continue;
      out.push({
        key: q.id,
        kind: 'quest',
        x: q.x,
        z: q.z,
        color: q.isMerc ? '#ff8243' : '#f2c94c',
        label: `${q.isMerc ? '⚔' : '✦'} ${q.title} (Lv ${q.level})`,
        diamond: true,
        priority: false,
      });
    }
    return out;
  }

  /**
   * Serializes World Story, Mercenary Saga, and Fortress Liberation state for saving.
   *
   * @returns {Object} Save-safe JSON payload.
   */
  toJSON() {
    return {
      completed: [...this.completed],
      claimed: [...this.claimed],
      liberated: [...this.liberated],
      discovered: [...this.discovered],
      progress: { ...this.progress },
      milestonesClaimed: [...this.milestonesClaimed],
      trackedId: this.trackedId,
      userTracked: this.userTracked || undefined,
    };
  }
}
