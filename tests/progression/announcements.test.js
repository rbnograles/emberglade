/**
 * Unit and integration tests for Emberglade's Assassin's Creed Odyssey-style UI Console
 * Announcement & World Zone Transition System (`src/game/progression/announcements.js` & `src/ui/hud/announcer.js`).
 *
 * How: Tests pure announcement builders, live `Game` combat hooks (Legendary, Mythical / The Twelve,
 * Abomination, Absolute, Mercenaries, Guild Enforcers), live `ZoneTracker` spatial transitions
 * (new region discovery, cooldown anti-spam, Restricted Fortress entry & live hostility escalation,
 * Velaris Sanctuary Ward, Villages, Great Creature Territories), and `ConsoleAnnouncer` queue
 * deduplication, priority preemption, and persistent zone strip behavior.
 * Why: Guarantees zero regressions and verifies every single announcement category works end-to-end.
 * Benefits:
 * - Fast, deterministic verification under Vitest with zero browser dependency.
 */
import { describe, it, expect, vi } from 'vitest';
import {
  buildCreatureDefeatAnnouncement,
  buildMercenaryDefeatAnnouncement,
  buildHunterArrivalAnnouncement,
  buildBountyAnnouncement,
  buildRegionAnnouncement,
  buildZoneFeedback,
  ANNOUNCE_PRIORITY,
  REGION_COOLDOWN,
} from '../../src/game/progression/announcements.js';
import { ConsoleAnnouncer, EMBLEMS, EXIT_MS, PREEMPT_MS } from '../../src/ui/hud/announcer.js';
import { Game } from '../../src/game/simulation/game.js';
import { withinWalls } from '../../src/world/settlements/structures.js';

/**
 * Minimal fake DOM element supporting classList, dataset, hidden, and offsetWidth for headless tests.
 */
function makeFakeEl() {
  const classes = new Set();
  return {
    hidden: true,
    dataset: {},
    offsetWidth: 0,
    classList: {
      add: (...names) => names.forEach((n) => classes.add(n)),
      remove: (...names) => names.forEach((n) => classes.delete(n)),
      contains: (n) => classes.has(n),
    },
  };
}

describe('AC Odyssey announcement payload builders', () => {
  it('returns null for creatures below Legendary tier and builds themed payloads for Legendary and above', () => {
    expect(buildCreatureDefeatAnnouncement({ kind: 'gloomling', tier: 'common', xp: 10 })).toBeNull();
    expect(buildCreatureDefeatAnnouncement({ kind: 'brute', tier: 'rare', xp: 30 })).toBeNull();
    expect(buildCreatureDefeatAnnouncement({ kind: 'glasswalker', tier: 'unique', xp: 200 })).toBeNull();

    const leg = buildCreatureDefeatAnnouncement({
      kind: 'manticore',
      tier: 'legendary',
      xp: 650,
      slainCount: 1,
      dropNames: ['Legendary Crown'],
    });
    expect(leg).toMatchObject({
      theme: 'legendary',
      emblem: 'laurel_beast',
      eyebrow: 'LEGENDARY CREATURE DEFEATED',
      title: 'Manticore',
      shimmer: true,
    });
    expect(leg.subtitle).toContain('Legendary');
    expect(leg.subtitle).toContain('First Victory');
    expect(leg.chips).toEqual(expect.arrayContaining(['+650 XP', 'Set Drop: Legendary Crown']));

    const mythic = buildCreatureDefeatAnnouncement({ kind: 'dragon', tier: 'mythical', xp: 45000, slainCount: 1 });
    expect(mythic).toMatchObject({
      theme: 'mythical',
      emblem: 'seal_crown',
      eyebrow: 'GUARDIAN OF THE TWELVE FALLEN',
      title: 'Dragon Lord',
      sfx: 'announce_mythic',
    });
    expect(mythic.subtitle).toContain('Seal of the Heart Unlocked');

    const abom = buildCreatureDefeatAnnouncement({ kind: 'behemoth', tier: 'abomination', xp: 55000, slainCount: 2 });
    expect(abom.theme).toBe('abomination');
    expect(abom.eyebrow).toBe('ABOMINATION VANQUISHED');
    expect(abom.chips).toContain('Slain ×2');

    const abs = buildCreatureDefeatAnnouncement({ kind: 'titan', tier: 'absolute', xp: 60000, slainCount: 1 });
    expect(abs.theme).toBe('absolute');
    expect(abs.eyebrow).toBe('ABSOLUTE ENTITY VANQUISHED');
    expect(abs.priority).toBeGreaterThan(mythic.priority);
  });

  it('builds distinct defeat announcements for Free-Company Mercenaries and Adventurers Guild Enforcers', () => {
    const merc = buildMercenaryDefeatAnnouncement({
      hunter: { id: 'm1', shortName: 'Kaelen', title: 'The Iron Hound', faction: 'mercenary', tier: 4, lv: 38 },
      coins: 240,
      xp: 1200,
      lootName: '3 Diamond',
      kills: 5,
    });
    expect(merc).toMatchObject({
      theme: 'mercenary',
      emblem: 'spartan_helm',
      eyebrow: 'MERCENARY DEFEATED',
      title: 'Kaelen',
      sfx: 'hunter_down',
    });
    expect(merc.subtitle).toContain('The Iron Hound');
    expect(merc.subtitle).toContain('Tier 4 Mercenary');
    expect(merc.chips).toEqual(expect.arrayContaining(['+240 Coins', '+1,200 XP', '3 Diamond', 'Rivals Defeated: 5']));

    const guild = buildMercenaryDefeatAnnouncement({
      hunter: { id: 'g1', shortName: 'Aurelia', title: 'The Silver Lance', faction: 'guild', guildRank: 'SS', lv: 112 },
      coins: 520,
      xp: 3400,
      lootName: '1 Mythic Relic',
      kills: 6,
    });
    expect(guild).toMatchObject({
      theme: 'guild',
      emblem: 'guild_crest',
      eyebrow: 'GUILD ENFORCER VANQUISHED',
      title: 'Aurelia',
    });
    expect(guild.subtitle).toContain('Rank SS Guild Enforcer');
  });

  it('builds hunter arrival, bounty decree, region discovery, and restricted fortress payloads', () => {
    const arrival = buildHunterArrivalAnnouncement({
      id: 'm2', shortName: 'Vexa', title: 'The Shadow', faction: 'mercenary', tier: 3, lv: 50, sponsor: 'Oakhaven',
    });
    expect(arrival.eyebrow).toContain('TIER 3 MERCENARY');
    expect(arrival.subtitle).toContain('Hired by Oakhaven');

    const decree = buildBountyAnnouncement({
      level: 6,
      tierMeta: { label: 'BLOOD OATH', extreme: true, penaltyText: '6 hunters · Trade Embargo' },
    });
    expect(decree.theme).toBe('abomination');
    expect(decree.eyebrow).toContain('EXTREME BOUNTY DECREE');

    const reg = buildRegionAnnouncement({
      biomeId: 'volcano',
      regionName: 'Volcano',
      discovered: true,
      hazards: { heat: true },
    });
    expect(reg.eyebrow).toBe('NEW REGION DISCOVERED');
    expect(reg.theme).toBe('discover');
    expect(reg.chips).toEqual(expect.arrayContaining(['Lv 881–940', 'Scorching Climate · Crystal Gear Needed']));

    const subReg = buildRegionAnnouncement({
      biomeId: 'meadow',
      regionName: 'Dewhaven',
      band: 'Lv 1–10',
      discovered: false,
    });
    expect(subReg.title).toBe('Dewhaven');
    expect(subReg.subtitle).toBe('Lv 1–10 · Starter Territory');
    expect(subReg.chips).toContain('Lv 1–10');

    const fort = buildZoneFeedback(
      { kind: 'fortress', key: 'fortress:1,1', name: 'Ironhold Castle', minLv: 20, maxLv: 190 },
      { heat: 3, bountyLevel: 3 },
    );
    expect(fort.announcement.eyebrow).toBe('RESTRICTED FORTRESS · HOSTILE');
    expect(fort.announcement.theme).toBe('restricted');
    expect(fort.strip).toMatchObject({ tone: 'hostile', label: 'HOSTILE RESTRICTED FORTRESS' });
  });
});

describe('Game integration: combat defeats and world zone transitions', () => {
  it('emits console announcements when defeating Legendary+ creatures and Mercenaries, but not Common foes', () => {
    const g = new Game({ seed: 7 });
    const announced = [];
    g.on((type, data) => {
      if (type === 'announce') announced.push(data);
    });

    // Common creature -> no console announcement
    const common = g.spawnEnemy(g.player.x + 2, g.player.z + 2, 'gloomling');
    g.killEnemy(common);
    expect(announced.length).toBe(0);

    // Legendary creature -> LEGENDARY CREATURE DEFEATED
    const manticore = g.spawnEnemy(g.player.x + 3, g.player.z + 2, 'manticore');
    g.killEnemy(manticore);
    expect(announced.length).toBe(1);
    expect(announced[0].kind).toBe('creature_defeat');
    expect(announced[0].theme).toBe('legendary');
    expect(announced[0].title).toBe('Manticore');

    // Mythical (The Twelve) -> GUARDIAN OF THE TWELVE FALLEN
    const griffin = g.spawnEnemy(g.player.x + 3, g.player.z + 3, 'griffin');
    g.killEnemy(griffin);
    expect(announced.length).toBe(2);
    expect(announced[1].theme).toBe('mythical');
    expect(announced[1].eyebrow).toBe('GUARDIAN OF THE TWELVE FALLEN');

    // Mercenary defeated -> MERCENARY DEFEATED
    const hunter = g.mercenaries.dispatchHunter('mercenary');
    expect(hunter).toBeTruthy();
    g.mercenaries.struck(hunter, hunter.maxHp + 500);
    expect(announced.length).toBe(3);
    expect(announced[2].kind).toBe('mercenary_defeat');
    expect(announced[2].eyebrow).toBe('MERCENARY DEFEATED');
    expect(g.zones.history.length).toBeGreaterThanOrEqual(3);
  });

  it('announces entering a Restricted Fortress, updates persistent zone strip on hostility, and clears on exit', () => {
    const g = new Game({ seed: 11 });
    const announced = [];
    const zoneUpdates = [];
    g.on((type, data) => {
      if (type === 'announce') announced.push(data);
      if (type === 'zone') zoneUpdates.push(data.zone);
    });

    // Locate a real castle in the world
    const castles = g.gen.settlementsNear(g.player.x, g.player.z, 2500).filter((s) => s.kind === 'castle');
    expect(castles.length).toBeGreaterThan(0);
    const castle = castles[0];
    const cx = castle.x + castle.court.dx;
    const cz = castle.z + castle.court.dz;
    expect(withinWalls(castle, cx, cz)).toBe(true);

    // Move inside the castle's curtain walls
    g.player.x = cx + 0.5;
    g.player.z = cz + 0.5;
    g.zones.tick(0.5, true);

    const fortBanner = announced.find((a) => a.kind === 'fortress');
    expect(fortBanner).toBeTruthy();
    expect(fortBanner.eyebrow).toBe('RESTRICTED FORTRESS');
    expect(fortBanner.title).toBe(castle.name);
    expect(g.zones.zoneState?.label).toBe('RESTRICTED FORTRESS');

    // Commit a crime while inside -> live escalation to HOSTILE RESTRICTED FORTRESS
    g.law.offend(castle, 2, 'damage');
    g.zones.tick(0.5, true);
    expect(g.zones.zoneState?.tone).toBe('hostile');
    expect(g.zones.zoneState?.label).toBe('HOSTILE RESTRICTED FORTRESS');
    expect(announced.some((a) => a.eyebrow === 'RESTRICTED FORTRESS · HOSTILE')).toBe(true);

    // Exit well outside the castle walls -> zone strip clears (toward open country: not into a creature's
    // territory or another settlement, which have zones of their own)
    let out = false;
    for (let r = castle.radius + 30; r < castle.radius + 400 && !out; r += 40) {
      for (let k = 0; k < 16 && !out; k++) {
        const a = (k / 16) * Math.PI * 2;
        g.player.x = castle.x + Math.cos(a) * r;
        g.player.z = castle.z + Math.sin(a) * r;
        g.zones.tick(0.5, true);
        out = g.zones.zoneState === null;
      }
    }
    expect(out).toBe(true);
    expect(g.zones.zoneState).toBeNull();
    expect(zoneUpdates[zoneUpdates.length - 1]).toBeNull();
  });

  it('announces entering the City of Velaris Sanctuary Ward and new Region transitions with cooldown protection', () => {
    const g = new Game({ seed: 13 });
    const announced = [];
    g.on((type, data) => {
      if (type === 'announce') announced.push(data);
    });

    // Starting position should NOT spam an arrival banner on first tick
    g.zones.tick(0.5, true);
    expect(announced.length).toBe(0);

    // Starting region resolves to the World Map's named starter region and sub-band (e.g. Lv 1–10)
    const startSnap = g.zones.inspectAt(g.player.x, g.player.z);
    const mapRegion = g.gen.regionAt(Math.floor(g.player.x), Math.floor(g.player.z));
    expect(startSnap.regionName).toBe(mapRegion.name);
    expect(startSnap.regionBand).toBe(`Lv ${mapRegion.min}–${mapRegion.cap}`);

    // Walk into City of Velaris Sanctuary Ward
    const city = g.gen.exileCity;
    expect(city).toBeTruthy();
    g.player.x = city.x + 0.5;
    g.player.z = city.z + 0.5;
    g.zones.tick(0.5, true);

    expect(announced.some((a) => a.kind === 'sanctuary' && a.eyebrow === 'SANCTUARY WARD')).toBe(true);
    expect(g.zones.zoneState?.tone).toBe('sanctuary');

    // Verify region discovery and border anti-spam cooldown
    const startBiome = g.zones.inspectAt(g.player.x, g.player.z).biomeId;
    let otherSpot = null;
    for (let r = 80; r <= 2400 && !otherSpot; r += 80) {
      for (let a = 0; a < 12; a++) {
        const ang = (a / 12) * Math.PI * 2;
        const x = g.player.x + Math.cos(ang) * r;
        const z = g.player.z + Math.sin(ang) * r;
        const info = g.zones.inspectAt(x, z);
        if (info.biomeId !== startBiome && !info.zone) {
          otherSpot = { x, z, info };
          break;
        }
      }
    }
    expect(otherSpot).toBeTruthy();

    const prevPos = { x: g.player.x, z: g.player.z };
    g.player.x = otherSpot.x;
    g.player.z = otherSpot.z;
    g.zones.tick(0.5, true);
    const regionCountAfterEnter = announced.filter((a) => a.kind === 'region' && a.title === otherSpot.info.regionName).length;
    expect(regionCountAfterEnter).toBe(1);

    // Rapidly bounce back and forth across the border -> cooldown suppresses duplicate spam
    g.player.x = prevPos.x;
    g.player.z = prevPos.z;
    g.zones.tick(1, true);
    g.player.x = otherSpot.x;
    g.player.z = otherSpot.z;
    g.zones.tick(1, true);
    expect(announced.filter((a) => a.kind === 'region' && a.title === otherSpot.info.regionName).length).toBe(1);

    // After REGION_COOLDOWN seconds elapse, re-entering announces again cleanly
    g.player.x = prevPos.x;
    g.player.z = prevPos.z;
    g.zones.tick(REGION_COOLDOWN + 2, true);
    g.player.x = otherSpot.x;
    g.player.z = otherSpot.z;
    g.zones.tick(1, true);
    expect(announced.filter((a) => a.kind === 'region' && a.title === otherSpot.info.regionName).length).toBe(2);
  });
});

describe('ConsoleAnnouncer UI queue, preemption, and zone strip', () => {
  it('keeps phone exploration banners out of boss fights without dropping victories', () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })));
    vi.useFakeTimers();
    try {
      const bannerEl = makeFakeEl();
      const announcer = new ConsoleAnnouncer({ bannerEl });
      const region = buildRegionAnnouncement({ biomeId: 'mountain', regionName: 'Mountains', discovered: true });
      const discovery = { kind: 'boss_discovery', title: 'Roc', priority: ANNOUNCE_PRIORITY.territory };
      expect(announcer.push({ ...region, theme: 'region' })).toBe(false);
      expect(announcer.push(region)).toBe(true);
      expect(announcer.push(discovery)).toBe(true);
      announcer.setBossFight(true);
      expect(bannerEl.hidden).toBe(true);
      expect(announcer.queue).toEqual([]);
      expect(announcer.push(discovery)).toBe(false);
      expect(announcer.push({ kind: 'creature_defeat', title: 'Roc defeated' })).toBe(true);

      matchMedia.mockReturnValue({ matches: false });
      announcer.clear();
      expect(announcer.push({ ...region, theme: 'region' })).toBe(true);
      expect(bannerEl.hidden).toBe(false);
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it('clears a touch camp banner in about two seconds and keeps desktop timing', () => {
    const camp = { kind: 'camp', title: "Hesper's camp", duration: 3600 };
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })));
    try {
      const bannerEl = makeFakeEl();
      const setTimer = vi.fn();
      const announcer = new ConsoleAnnouncer({ bannerEl, setTimer, clearTimer: vi.fn() });
      announcer.push(camp);
      const [dismiss, hold] = setTimer.mock.calls[0];
      expect(hold).toBe(1800);
      dismiss();
      const [finish, fade] = setTimer.mock.calls[1];
      expect(fade).toBe(180);
      finish();
      expect(bannerEl.hidden).toBe(true);

      matchMedia.mockReturnValue({ matches: false });
      announcer.push(camp);
      expect(setTimer.mock.calls[2][1]).toBe(3600);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('preempts routine region banners for Legendary/Mercenary victories and deduplicates queued regions', () => {
    const bannerEl = makeFakeEl();
    const zoneEl = makeFakeEl();
    const playedSfx = [];
    const scheduled = [];
    let nextId = 1;

    const announcer = new ConsoleAnnouncer({
      bannerEl,
      zoneEl,
      playSfx: (name) => playedSfx.push(name),
      setTimer: (fn, ms) => {
        const id = nextId++;
        scheduled.push({ id, fn, ms, cleared: false });
        return id;
      },
      clearTimer: (id) => {
        const entry = scheduled.find((t) => t.id === id);
        if (entry) entry.cleared = true;
      },
    });

    // Show a routine region banner
    announcer.push({
      id: 'region:blossom',
      title: 'Blossom Grove',
      eyebrow: 'ENTERING REGION',
      theme: 'region',
      emblem: 'compass',
      priority: ANNOUNCE_PRIORITY.region,
      duration: 3800,
      sfx: 'announce_region',
      replaceGroup: 'region',
    });
    expect(announcer.active.title).toBe('Blossom Grove');
    expect(bannerEl.hidden).toBe(false);
    expect(bannerEl.classList.contains('on')).toBe(true);
    expect(playedSfx).toEqual(['announce_region']);

    // Queue two rapid region transitions -> second replaces the first in queue
    announcer.push({
      id: 'region:autumn',
      title: 'Autumn Woods',
      priority: ANNOUNCE_PRIORITY.region,
      replaceGroup: 'region',
    });
    announcer.push({
      id: 'region:pine',
      title: 'Pine Forest',
      priority: ANNOUNCE_PRIORITY.region,
      replaceGroup: 'region',
    });
    expect(announcer.queue.map((q) => q.title)).toEqual(['Pine Forest']);

    // High-priority Mercenary Defeated arrives -> jumps to front and preempts Blossom Grove!
    announcer.push({
      id: 'mercenary_defeat:m1',
      title: 'Kaelen',
      eyebrow: 'MERCENARY DEFEATED',
      theme: 'mercenary',
      emblem: 'spartan_helm',
      priority: ANNOUNCE_PRIORITY.victory,
      sfx: 'hunter_down',
      shimmer: true,
    });
    expect(announcer.exiting).toBe(true);
    expect(announcer.queue[0].title).toBe('Kaelen');
    const preemptTimer = scheduled.find((t) => !t.cleared && t.ms === PREEMPT_MS);
    expect(preemptTimer).toBeTruthy();

    // Advance preemption exit -> Kaelen takes the stage immediately
    preemptTimer.fn();
    expect(announcer.active.title).toBe('Kaelen');
    expect(bannerEl.dataset.theme).toBe('mercenary');
    expect(bannerEl.classList.contains('shimmer')).toBe(true);
    expect(playedSfx).toEqual(['announce_region', 'hunter_down']);

    // Verify persistent zone strip toggle
    announcer.setZone({ key: 'f1', tone: 'hostile', emblem: 'fortress_alert', label: 'HOSTILE RESTRICTED FORTRESS', detail: 'Ironhold' });
    expect(zoneEl.hidden).toBe(false);
    expect(zoneEl.dataset.tone).toBe('hostile');
    expect(zoneEl.classList.contains('on')).toBe(true);

    announcer.setZone(null);
    expect(zoneEl.hidden).toBe(true);
    expect(zoneEl.classList.contains('on')).toBe(false);

    // Every registered emblem renders valid SVG markup
    for (const [key, svg] of Object.entries(EMBLEMS)) {
      expect(svg, `emblem ${key}`).toContain('<svg');
      expect(svg, `emblem ${key}`).toContain('</svg>');
    }

    // Complete hold + exit timers cleanly
    const hold = scheduled.find((t) => !t.cleared && t.ms >= 1200);
    hold.fn();
    const exit = scheduled.find((t) => !t.cleared && t.ms === EXIT_MS);
    exit.fn();
    expect(announcer.active.title).toBe('Pine Forest');
  });
});
