/**
 * Comprehensive unit tests for the AC Odyssey-inspired Mercenaries & Adventurers' Guild Enforcers
 * bounty system across castles, villages, and ports.
 *
 * How: Exercises pure game rules (`Game`, `Law`, `Mercenaries`, `meleeFoe`, `creatureTip`) under
 * Vitest without DOM or Three.js dependencies, validating roster generation, cross-settlement crime
 * detection, Guild Enforcer dispatch, pursuit & combat AI, strengths/weaknesses, bounty payoffs,
 * arrest recovery, save/load persistence, and hover inspection cards.
 * Why: Guarantees every crime trigger, combat channel, and de-escalation path works reliably and
 * never regresses existing castle garrison or villager mechanics.
 * Benefits:
 * - Fast deterministic test execution using fixed seed `1`.
 * - Verifies end-to-end rules before live browser play-testing.
 */
import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { ITEMS } from '../../src/game/equipment/items.js';
import { MAX_HEAT, MAX_BOUNTY, EXTREME_AT, FINE_PER_STAR, CALM_PER_STAR, TILES_PER_HELMET } from '../../src/game/settlements/law.js';
import { EXILE_CITY_NAME, EXILE_BROKER_ID, EXILE_MERCHANT_ID, EXILE_QUESTGIVER_ID, inExileSanctuary } from '../../src/world/settlements/exile-city.js';
import {
  buildHunterRoster,
  damageMultiplier,
  scaleHunterStats,
  rollHunterLoot,
  resolveMusicMood,
  wantedHunterCount,
  ARCHETYPES,
  ARMOR_THEMES,
  HUNTER_SKILLS,
  STRENGTHS,
  WEAKNESSES,
  TIER_LEVEL_BANDS,
  GUILD_RANK_LEVEL_BANDS,
  DISPATCH_DELAY,
  OVERLAND_APPROACH_DIST,
} from '../../src/game/settlements/mercenaries.js';
import { TITLES, checkTitleUnlocks } from '../../src/game/progression/titles.js';
import { meleeFoe } from '../../src/game/combat/melee.js';
import { creatureTip, mercenaryTip } from '../../src/ui/hud/creature-tip.js';

const newGame = (level = 15) => {
  const g = new Game({ seed: 1 });
  g.spawnTimer = g.golemTimer = g.wanderTimer = g.seaTimer = Infinity;
  g.time = 0.2; // midday
  g.progress.level = level;
  return g;
};

const goTo = (g, x, z) => Object.assign(g.player, { x, z, y: g.ground(x, z), vy: 0 });
const villageOf = (g) => g.gen.settlementsNear(0, 0, 4000).find((s) => s.kind === 'village');
const castleOf = (g) => g.gen.settlementsNear(0, 0, 4000).find((s) => s.kind === 'castle');

describe('Mercenaries & Guild Enforcers 100-NPC roster, titles, armor, and skills', () => {
  it('builds a deterministic 100-hunter roster with 70 mercenaries, 30 guild enforcers, 100 unique names & titles, 20 armor sets, and 12 skills', () => {
    const a = buildHunterRoster(1);
    const b = buildHunterRoster(1);
    expect(a).toEqual(b);
    expect(a.length).toBe(100);
    const mercs = a.filter((h) => h.faction === 'mercenary');
    const guild = a.filter((h) => h.faction === 'guild');
    expect(mercs.length).toBe(70);
    expect(guild.length).toBe(30);

    // Strictly 100 unique IDs, 100 unique names, and 100 unique Titles
    expect(new Set(a.map((h) => h.id)).size).toBe(100);
    expect(new Set(a.map((h) => h.shortName)).size).toBe(100);
    expect(new Set(a.map((h) => h.title)).size).toBe(100);

    // All 20 armor sets and all 12 executable hunter skills are represented
    const usedArmors = new Set(a.map((h) => h.armorId));
    const usedSkills = new Set(a.flatMap((h) => h.skills));
    expect(usedArmors.size).toBe(ARMOR_THEMES.length);
    expect(usedSkills.size).toBe(Object.keys(HUNTER_SKILLS).length);

    for (const h of a) {
      expect(ARCHETYPES[h.archetype]).toBeTruthy();
      expect(ITEMS[h.weapon]).toBeTruthy();
      expect(h.armorName).toBeTruthy();
      expect(h.bio).toBeTruthy();
      expect(h.skills.length).toBeGreaterThanOrEqual(1);
      for (const sid of h.skills) expect(HUNTER_SKILLS[sid]).toBeTruthy();
      expect(STRENGTHS[h.strength]).toBeTruthy();
      expect(WEAKNESSES[h.weakness]).toBeTruthy();
      const sKind = STRENGTHS[h.strength].kind;
      const wKind = WEAKNESSES[h.weakness].kind;
      if (sKind) expect(sKind).not.toBe(wKind);
      expect(h.armor.length).toBe(7);
    }
  });

  it('anchors hunter levels tightly to their Mercenary Tier (9..1) & Guild Rank (E..EX) bands and applies strength/weakness multipliers', () => {
    const roster = buildHunterRoster(1);
    // EX Guild Enforcer is ALWAYS Lv 980-1000 even if player is low level!
    const exHunter = roster.find((h) => h.guildRank === 'EX');
    const sssHunter = roster.find((h) => h.guildRank === 'SSS');
    const eHunter = roster.find((h) => h.guildRank === 'E');
    const tier1Merc = roster.find((h) => h.faction === 'mercenary' && h.tier === 1);
    const tier9Merc = roster.find((h) => h.faction === 'mercenary' && h.tier === 9);

    const exStats = scaleHunterStats(exHunter, 20, 1);
    const sssStats = scaleHunterStats(sssHunter, 20, 1);
    const eStats = scaleHunterStats(eHunter, 20, 1);
    const t1Stats = scaleHunterStats(tier1Merc, 20, 1);
    const t9Stats = scaleHunterStats(tier9Merc, 20, 1);

    expect(exStats.lv).toBeGreaterThanOrEqual(GUILD_RANK_LEVEL_BANDS.EX[0]);
    expect(exStats.lv).toBeLessThanOrEqual(GUILD_RANK_LEVEL_BANDS.EX[1]);
    expect(sssStats.lv).toBeGreaterThanOrEqual(GUILD_RANK_LEVEL_BANDS.SSS[0]);
    expect(eStats.lv).toBeLessThanOrEqual(GUILD_RANK_LEVEL_BANDS.E[1]);
    expect(t1Stats.lv).toBeGreaterThanOrEqual(TIER_LEVEL_BANDS[1][0]);
    expect(t9Stats.lv).toBeLessThanOrEqual(TIER_LEVEL_BANDS[9][1]);
    expect(exStats.maxHp).toBeGreaterThan(eStats.maxHp * 10);
    expect(exStats.hit).toBeGreaterThan(eStats.hit * 5);
    expect(exStats.coins).toBeGreaterThan(eStats.coins * 5);

    const mock = { strength: 'iron_skin', weakness: 'weak_ranged' };
    expect(damageMultiplier(mock, { melee: true })).toEqual({ mul: 0.75, resisted: true, weak: false });
    expect(damageMultiplier(mock, { ranged: true })).toEqual({ mul: 1.35, resisted: false, weak: true });
    expect(damageMultiplier(mock, { skill: true })).toEqual({ mul: 1, resisted: false, weak: false });
  });
});

describe('Cross-settlement crimes (villages, castles, ports) & bounty escalation', () => {
  it('makes a village wanted when breaking planned village structures, turns militia hostile, and dispatches hunters', () => {
    const g = newGame(20);
    const village = villageOf(g);
    expect(village).toBeTruthy();
    goTo(g, village.x + 0.5, village.z + 0.5);
    g.villagers.scan = 0;
    g.villagers.tick(0.1);

    // Find a planned solid building piece in the village (e.g., wood_wall or stone_wall)
    let targetCell = null;
    for (const [k, cell] of village.cells) {
      if (cell?.obj?.t && (cell.obj.t === 'wood_wall' || cell.obj.t === 'stone_wall')) {
        const [dx, dz] = k.split(',').map(Number);
        targetCell = [village.x + dx, village.z + dz, cell.obj.t];
        break;
      }
    }
    expect(targetCell).toBeTruthy();
    const [tx, tz, piece] = targetCell;

    // First blow warns without raising heat
    g.castleStruck(tx, tz, 0, 'obj', piece, false);
    expect(g.law.heat(village.key)).toBe(0);

    // Destroying 1 piece raises village heat to 1 and fills 1/4 wanted bar tiles (0 helmets yet)
    g.castleStruck(tx, tz, 0, 'obj', piece, true);
    expect(g.law.heat(village.key)).toBe(1);
    expect(g.law.bountyTiles).toBe(1);
    expect(g.law.bountyLevel).toBe(0);
    const militia = g.villagers.list.find((v) => v.place === village.key && v.guard);
    expect(militia).toBeTruthy();
    expect(g.law.hostile(militia)).toBe(true);

    // Filling 4 tiles (TILES_PER_HELMET = 4) ignites 1 full Red Helmet and mobilizes 1 far-away hunter
    g.law.addBountyTiles(TILES_PER_HELMET - 1, village, 'damage');
    expect(g.law.bountyLevel).toBe(1);
    g.mercenaries.tick(DISPATCH_DELAY + 0.5);
    expect(g.mercenaries.active.length).toBe(1);
    expect(g.mercenaries.active[0].sponsor).toBe(village.name);
    // Dispatched hunter must NOT auto-spawn right beside the player; starts from global scatter
    expect(Math.hypot(g.mercenaries.active[0].x - g.player.x, g.mercenaries.active[0].z - g.player.z)).toBeGreaterThan(100);

    // Surrendering to the village militia clears the village fine and calls off hunters
    g.inv.add('coin', FINE_PER_STAR * g.law.heat(village.key));
    expect(g.law.surrender(militia)).toBe(true);
    expect(g.law.heat(village.key)).toBe(0);
    expect(g.law.bountyLevel).toBe(0);
    expect(g.mercenaries.active.length).toBe(0);
  });

  it('dispatches an Adventurers\' Guild Enforcer immediately when committing a Guild crime in a village', () => {
    const g = newGame(40);
    const village = villageOf(g);
    goTo(g, village.x + 0.5, village.z + 0.5);
    g.villagers.scan = 0;
    g.villagers.tick(0.1);

    const guildMaster = g.villagers.list.find((v) => v.place === village.key && v.role === 'guildmaster');
    expect(guildMaster).toBeTruthy();
    // Defeating a Guild Master adds +2 village heat & +2 tiles; 6 more tiles reaches 2 Red Helmets
    g.woundSoldier(guildMaster, 1000);
    expect(g.law.heat(village.key)).toBe(2);
    expect(g.law.bountyTiles).toBe(2);
    g.law.addBountyTiles(6, village, 'guild_crime');
    expect(g.law.bountyLevel).toBe(2);
    expect(g.mercenaries.lastCrime?.why).toBe('guild_crime');

    // First dispatched hunter for a guild crime is an Adventurers' Guild Enforcer
    const first = g.mercenaries.dispatchHunter();
    expect(first).toBeTruthy();
    expect(first.faction).toBe('guild');
    expect(first.guildRank).toBeTruthy();

    // Second dispatched hunter adds a Free-Company Mercenary for mixed faction pressure
    const second = g.mercenaries.dispatchHunter();
    expect(second).toBeTruthy();
    expect(second.faction).toBe('mercenary');
  });

  it('requires 4 tiles per Red Helmet and escalates hunter counts (3->3, 4->6, 5->12, 8->ALL even Lv 600 vs Lv 50)', () => {
    const g = newGame(50);
    const village = villageOf(g);

    // 3 tiles -> 0 helmets; 4 tiles -> 1 helmet
    g.law.addBountyTiles(3, village, 'damage');
    expect(g.law.bountyLevel).toBe(0);
    expect(g.mercenaries.desiredCount).toBe(0);
    g.law.addBountyTiles(1, village, 'damage');
    expect(g.law.bountyLevel).toBe(1);
    expect(g.mercenaries.desiredCount).toBe(1);

    // 3 Red Helmets (12 tiles) -> 3 hunters
    g.law.addBountyTiles(8, village, 'damage');
    expect(g.law.bountyLevel).toBe(3);
    expect(g.mercenaries.desiredCount).toBe(3);

    // 4 Red Helmets (16 tiles) -> 6 hunters
    g.law.addBountyTiles(4, village, 'damage');
    expect(g.law.bountyLevel).toBe(4);
    expect(g.mercenaries.desiredCount).toBe(6);

    // 5 Red Helmets (20 tiles) -> 12 hunters (still level-gated near Lv 50 player, never Lv 600+)
    g.law.addBountyTiles(4, village, 'damage');
    expect(g.law.bountyLevel).toBe(5);
    expect(g.mercenaries.desiredCount).toBe(12);
    for (let i = 0; i < 12; i++) g.mercenaries.dispatchHunter();
    expect(g.mercenaries.active.length).toBe(12);
    expect(g.mercenaries.active.every((h) => h.lv < 400)).toBe(true);

    // 8 Red Helmets (32 tiles) -> ALL living mercenaries across the globe hunt regardless of level!
    g.law.addBountyTiles(12, village, 'damage');
    expect(g.law.bountyLevel).toBe(8);
    expect(g.mercenaries.desiredCount).toBe(100);
    expect(wantedHunterCount(8, 100)).toBe(100);
    for (let i = 12; i < 100; i++) g.mercenaries.dispatchHunter(null, { silent: true });
    expect(g.mercenaries.active.length).toBe(100);
    expect(g.mercenaries.active.some((h) => h.lv >= 600)).toBe(true);
  });
});

describe('Pursuit, living world hunting, rewards, bounty payoff, and persistence', () => {
  it('supports melee, arrow targeting, tactical combat, loot drops, and roster defeat tracking', () => {
    const g = newGame(25);
    const village = villageOf(g);
    goTo(g, village.x + 0.5, village.z + 0.5);
    g.law.addBountyTiles(4, village, 'damage');
    const hunter = g.mercenaries.dispatchHunter('mercenary');
    expect(hunter).toBeTruthy();

    // Place hunter beside player and verify meleeFoe & arrowTargets detect them
    hunter.x = g.player.x + 1.1;
    hunter.z = g.player.z;
    hunter.y = g.ground(hunter.x, hunter.z);
    expect(meleeFoe(g, null, 0)?.mercenary).toBe(hunter);
    expect(g.arrowTargets().some((b) => b.mercenary === hunter)).toBe(true);

    // Active hunter within sight keeps law.seen() true so wanted heat does not decay
    expect(g.law.seen(village.key)).toBe(true);
    const heatBefore = g.law.heat(village.key);
    g.law.tick(CALM_PER_STAR + 1);
    expect(g.law.heat(village.key)).toBe(heatBefore);

    // Strike and defeat the hunter
    const coinsBefore = g.inv.count('coin');
    const xpBefore = g.progress.xp + g.progress.level * 1e9;
    g.woundMercenary(hunter, hunter.maxHp * 10, 1, 0, { melee: true });
    expect(g.mercenaries.active.includes(hunter)).toBe(false);
    expect(g.mercenaries.defeated.has(hunter.id)).toBe(true);
    expect(g.mercenaries.kills).toBe(1);
    expect(g.inv.count('coin')).toBe(coinsBefore + hunter.coins);
    expect(g.progress.xp + g.progress.level * 1e9).toBeGreaterThan(xpBefore);
  });

  it('marches far-away hunters overland without pop-spawn teleports and lets them clear everything with payBounty or arrest', () => {
    const g = newGame(30);
    const village = villageOf(g);
    goTo(g, village.x + 0.5, village.z + 0.5);
    g.law.addBountyTiles(8, village, 'damage');
    expect(g.law.bountyLevel).toBe(2);
    const hunter = g.mercenaries.dispatchHunter('guild');
    expect(hunter).toBeTruthy();

    // Far-away hunter starts well beyond OVERLAND_APPROACH_DIST and physically moves closer over ticks (never teleports!)
    const startDist = Math.hypot(hunter.x - g.player.x, hunter.z - g.player.z);
    expect(startDist).toBeGreaterThan(OVERLAND_APPROACH_DIST);
    g.mercenaries.tick(2.0);
    const afterDist = Math.hypot(hunter.x - g.player.x, hunter.z - g.player.z);
    expect(afterDist).toBeLessThan(startDist);
    expect(afterDist).toBeGreaterThan(OVERLAND_APPROACH_DIST - 10);

    // Save & restore preserves active hunters, roster world state, and 4-tile bounty state
    const snapshot = JSON.parse(JSON.stringify(g.serialize()));
    const restored = new Game(snapshot);
    expect(restored.law.bountyLevel).toBe(2);
    expect(restored.law.bountyTiles).toBe(8);
    expect(restored.mercenaries.active.some((h) => h.id === hunter.id)).toBe(true);

    // Remote payoff outside Velaris is blocked: player must travel to the City of Velaris!
    restored.inv.add('coin', restored.law.totalFine);
    expect(restored.law.payBounty()).toBe(false);
    expect(restored.law.bountyLevel).toBe(2);

    // Entering Velaris lets payBounty() pay the Exile Ransom and clear everything
    goTo(restored, restored.gen.exileCity.x, restored.gen.exileCity.z);
    expect(restored.law.payBounty()).toBe(true);
    expect(restored.law.bountyLevel).toBe(0);
    expect(restored.law.bountyTiles).toBe(0);
    expect(restored.mercenaries.active.length).toBe(0);

    // Arrest while seen by a hunter collects available coins and ends the hunt
    g.inv.add('coin', 25);
    hunter.x = g.player.x + 3;
    hunter.z = g.player.z;
    g.law.arrest();
    expect(g.law.bountyLevel).toBe(0);
    expect(g.mercenaries.active.length).toBe(0);
    expect(g.inv.count('coin')).toBe(0);
  });

  it('scatters all 100 mercenaries across the globe where they hunt wild creatures and level up', () => {
    const g = newGame(25);
    // All 100 mercenaries start scattered across the globe away from starter spawn
    expect(g.mercenaries.roster.every((h) => Math.hypot(h.x - g.player.x, h.z - g.player.z) > 150)).toBe(true);

    // Bring one roaming Tier 9 mercenary into an open field beside a wild creature
    const roamer = g.mercenaries.roster.find((h) => h.tier === 9);
    const startLv = roamer.lv;
    roamer.x = roamer.homeX = g.player.x + 30;
    roamer.z = roamer.homeZ = g.player.z;
    roamer.y = g.ground(roamer.x, roamer.z);
    const beast = g.spawnEnemy(roamer.x + 1.2, roamer.z, 'gloomling');
    beast.hp = 1;
    roamer.cool = 0;

    g.mercenaries.tick(0.2);
    expect(g.enemies.includes(beast)).toBe(false);
    expect(roamer.creatureKills).toBeGreaterThanOrEqual(1);

    // Award enough creature XP to verify dynamic hunter level-up and stat growth
    const hpBefore = roamer.maxHp;
    expect(g.mercenaries.awardHunterXp(roamer, roamer.nextXp + 50)).toBe(true);
    expect(roamer.lv).toBeGreaterThan(startLv);
    expect(roamer.maxHp).toBeGreaterThan(hpBefore);
  });

  it('produces rich AC Odyssey inspection hover cards with title, armor set, skills, and traits', () => {
    const g = newGame(35);
    const village = villageOf(g);
    goTo(g, village.x + 0.5, village.z + 0.5);
    g.law.offend(village, 2, 'guild_crime');
    const enforcer = g.mercenaries.dispatchHunter('guild');
    const card = creatureTip({ kind: 'mercenary', entity: enforcer }, g);
    expect(card).toBeTruthy();
    expect(card.name).toContain(enforcer.title);
    expect(card.badge.text).toContain('Guild');
    expect(card.stats.some(([k, v]) => k === 'Title' && v.includes(enforcer.title))).toBe(true);
    expect(card.stats.some(([k, v]) => k === 'Armor' && v === enforcer.armorName)).toBe(true);
    expect(card.traits.some((t) => t.label === 'Signature Skills')).toBe(true);
    expect(card.traits.some((t) => t.label.includes('Strength'))).toBe(true);
    expect(card.traits.some((t) => t.label.includes('Weakness'))).toBe(true);
    expect(mercenaryTip(enforcer, g).stats.some(([k]) => k === 'Sponsor')).toBe(true);
  });

  it('executes hunter signature skills in combat and unlocks player Mercenary Titles on defeat', () => {
    const g = newGame(30);
    const village = villageOf(g);
    goTo(g, village.x + 0.5, village.z + 0.5);
    g.law.offend(village, 2, 'damage');
    const hunter = g.mercenaries.dispatchHunter('mercenary');
    expect(hunter).toBeTruthy();

    // Test Battle Elixir healing when below 48% HP
    const events = [];
    g.on((t, d) => { if (t === 'hunter_skill') events.push(d.skill.id); });
    hunter.skills = ['battle_mend', 'war_cry', 'fire_volley'];
    hunter.skillCool = { battle_mend: 0, war_cry: 0, fire_volley: 0 };
    hunter.hp = Math.floor(hunter.maxHp * 0.3);
    hunter.x = g.player.x + 8;
    hunter.z = g.player.z;
    hunter.y = g.ground(hunter.x, hunter.z);

    expect(g.mercenaries.useSkill(hunter, 8, -8, 0)).toBe(true);
    expect(events).toContain('battle_mend');
    expect(hunter.hp).toBeGreaterThan(Math.floor(hunter.maxHp * 0.3));

    // Next skill: War Cry boosts enraged timer
    expect(g.mercenaries.useSkill(hunter, 8, -8, 0)).toBe(true);
    expect(events).toContain('war_cry');
    expect(hunter.enraged).toBeGreaterThan(0);

    // Next skill: Fire Volley launches 3 arrows
    const boltsBefore = g.bolts.length;
    expect(g.mercenaries.useSkill(hunter, 8, -8, 0)).toBe(true);
    expect(events).toContain('fire_volley');
    expect(g.bolts.length - boltsBefore).toBe(3);

    // Defeating first hunter unlocks "Bounty Breaker" player title automatically
    expect(g.titles.has('merc_slayer_1')).toBe(false);
    g.woundMercenary(hunter, hunter.maxHp * 10, 1, 0, { melee: true });
    expect(g.titles.has('merc_slayer_1')).toBe(true);
  });

  it('transitions adaptive music moods cleanly across explore, hunted, chased, and combat', () => {
    const g = newGame(20);
    const village = villageOf(g);
    goTo(g, village.x + 0.5, village.z + 0.5);
    expect(resolveMusicMood(g)).toBe('explore');

    // Crime raises bounty -> hunted mood while no hunter is within chase range yet
    g.law.addBountyTiles(4, village, 'damage');
    expect(resolveMusicMood(g)).toBe('hunted');

    // Hunter closing within 46 tiles -> chased mood (adrenaline pursuit drums)
    const hunter = g.mercenaries.dispatchHunter('mercenary');
    hunter.x = g.player.x + 28;
    hunter.z = g.player.z;
    expect(resolveMusicMood(g)).toBe('chased');

    // Hunter closing within 13 tiles -> combat mood (full battle percussion & brass)
    hunter.x = g.player.x + 8;
    hunter.z = g.player.z;
    expect(resolveMusicMood(g)).toBe('combat');

    // Travelling to Velaris and paying off bounty restores peaceful explore mood immediately
    goTo(g, g.gen.exileCity.x, g.gen.exileCity.z);
    g.inv.add('coin', g.law.totalFine);
    expect(g.law.payBounty()).toBe(true);
    expect(resolveMusicMood(g)).toBe('explore');
  });
});

describe('Anti-air attacks, Extreme Bounty Levels 6–8, and Great Exile Pardon City of Velaris', () => {
  it('attacks airborne players in air vehicles using spears, arrows, wand bolts, and adapted anti-air skills', () => {
    const g = newGame(30);
    const village = villageOf(g);
    goTo(g, village.x + 0.5, village.z + 25.5);
    g.law.addBountyTiles(12, village, 'damage');

    // Mount an airborne helicopter hovering 10 tiles above the ground
    const heli = { id: 'air_test', kind: 'helicopter', x: g.player.x, y: g.player.y + 10, z: g.player.z, air: true, hp: 100 };
    g.vehicles.push(heli);
    g.player.riding = heli.id;
    g.player.y = heli.y;

    // 1. Melee vanguard hurls anti-air throwing spears AND adapts bull_rush into an anti-air spear barrage
    const meleeHunter = g.mercenaries.dispatchHunter('mercenary');
    meleeHunter.archetype = 'vanguard';
    meleeHunter.skills = ['bull_rush'];
    meleeHunter.skillCool = { bull_rush: 0 };
    meleeHunter.x = g.player.x + 12;
    meleeHunter.z = g.player.z;
    meleeHunter.y = g.ground(meleeHunter.x, meleeHunter.z);
    meleeHunter.cool = 0;

    const boltsBeforeSkill = g.bolts.length;
    g.mercenaries.tick(0.1);
    expect(g.bolts.length).toBeGreaterThan(boltsBeforeSkill);
    expect(g.bolts.some((b) => b.antiAir && b.kind === 'arrow')).toBe(true);

    // 2. Magic pyromancer/inquisitor casts anti-air wand/staff bolts into the sky
    const mageHunter = g.mercenaries.dispatchHunter('guild');
    mageHunter.archetype = 'pyromancer';
    mageHunter.skills = [];
    mageHunter.x = g.player.x - 14;
    mageHunter.z = g.player.z;
    mageHunter.y = g.ground(mageHunter.x, mageHunter.z);
    mageHunter.cool = 0;

    const boltsBeforeMage = g.bolts.length;
    g.mercenaries.tick(0.1);
    expect(g.bolts.length).toBeGreaterThan(boltsBeforeMage);
    expect(g.bolts.some((b) => b.antiAir && b.kind === 'bolt')).toBe(true);

    // 3. Anti-air bolts travel up (stepped by updateDefences) and strike the flying air vehicle / player
    const hpBefore = g.player.health, vHpBefore = heli.hp;
    for (let i = 0; i < 60 && g.bolts.length; i++) g.updateDefences(0.05);
    expect(g.player.health < hpBefore || heli.hp < vHpBefore).toBe(true);
  });

  it('enforces Extreme Bounty Levels 6, 7, and 8 penalties (Trade Embargo, Guild Lockdown, Zero Decay, Velaris-only ransom)', () => {
    const g = newGame(40);
    const village = villageOf(g);
    const castle = castleOf(g);
    goTo(g, village.x + 0.5, village.z + 0.5);
    g.villagers.scan = 0;
    g.villagers.tick(0.1);

    // Level 6 (BLOOD OATH): 24 tiles = 6 helmets -> 24 hunters, 2x ransom, Trade Embargo, remote payBounty blocked
    g.law.addBountyTiles(24, village, 'guild_crime');
    expect(g.law.bountyLevel).toBe(EXTREME_AT);
    expect(g.law.isExtreme).toBe(true);
    expect(g.law.tierMeta.label).toBe('BLOOD OATH');
    expect(g.mercenaries.desiredCount).toBe(24);
    expect(g.law.embargoed).toBe(true);
    expect(g.law.guildLocked).toBe(false);
    expect(g.law.exileRansom).toBe(g.law.totalFine * 2);
    g.inv.add('coin', 50000);
    expect(g.law.payBounty()).toBe(false); // remote payoff locked at Extreme Lv 6+

    // Trade Embargo rejects villager trades
    const trader = g.villagers.list.find((v) => v.place === village.key && !v.guard && v.role !== 'elder' && v.role !== 'guildmaster');
    expect(trader).toBeTruthy();
    expect(g.villagers.trade(trader, 'sell', 0)).toBe(false);

    // Level 7 (CRIMSON PURGE): 28 tiles = 7 helmets -> 50 elite hunters, Guild Lockdown, Zero Decay, 3x ransom
    g.law.addBountyTiles(4, castle, 'damage');
    expect(g.law.bountyLevel).toBe(7);
    expect(g.law.tierMeta.label).toBe('CRIMSON PURGE');
    expect(g.mercenaries.desiredCount).toBe(50);
    expect(g.law.guildLocked).toBe(true);
    expect(g.law.decayLocked).toBe(true);
    expect(g.law.exileRansom).toBe(g.law.totalFine * 3);
    expect(g.guild.take(village, 0)).toBe(false); // guild board frozen!

    // Passive decay does NOT reduce heat at Lv 7–8 even when unseen
    goTo(g, village.x + 500, village.z + 500);
    g.law.tick(CALM_PER_STAR * 3);
    expect(g.law.bountyLevel).toBe(7);

    // Level 8 (APEX ANATHEMA): 32 tiles = 8 helmets -> ALL 100 hunters across the globe, 5x ransom, survives save/load
    g.law.addBountyTiles(4, village, 'damage');
    expect(g.law.bountyLevel).toBe(MAX_BOUNTY);
    expect(g.law.tierMeta.label).toBe('APEX ANATHEMA');
    expect(g.mercenaries.desiredCount).toBe(100);
    expect(g.law.exileRansom).toBe(g.law.totalFine * 5);

    const saved = JSON.parse(JSON.stringify(g.serialize()));
    const restored = new Game(saved);
    expect(restored.law.bountyLevel).toBe(MAX_BOUNTY);
    expect(restored.gen.exileCity.x).toBe(g.gen.exileCity.x);
    expect(restored.gen.exileCity.z).toBe(g.gen.exileCity.z);
  });

  it('generates the Gothic citadel-city of Velaris as a strict Neutral Zone with 24 neutral NPCs, 12+ buildings, viaduct bridge, embargo-free merchants, and Exile Ransom auto-clear', () => {
    const g = newGame(45);
    const city = g.gen.exileCity;
    expect(city).toBeTruthy();
    expect(city.name).toBe(EXILE_CITY_NAME);

    // Verify Gothic citadel-city architecture (battlements, multi-storey walls, dark slate spires, crimson clay roofs, eastern bastion!)
    const allCells = [...city.cells.values()];
    const upperLayers = allCells.flatMap((c) => Object.values(c.up ?? {}));
    expect(upperLayers.some((l) => l?.obj?.t === 'battlement')).toBe(true);
    expect(upperLayers.some((l) => l?.roof && String(l.roof).startsWith('spire'))).toBe(true);
    expect(upperLayers.some((l) => l?.roof && String(l.roof).startsWith('clay_'))).toBe(true);
    expect(city.cells.has('32,0')).toBe(true); // Eastern Crimson Bastion Keep across the viaduct bridge!

    // Escalate to Extreme Bounty Level 8 (32 tiles)
    const village = villageOf(g);
    const castle = castleOf(g);
    g.law.addBountyTiles(20, village, 'guild_crime');
    g.law.addBountyTiles(12, castle, 'damage');
    expect(g.law.bountyLevel).toBe(8);
    const hunter = g.mercenaries.dispatchHunter('guild');
    expect(hunter).toBeTruthy();

    // Outside Velaris, payExileRansom() is strictly rejected
    const ransom = g.law.exileRansom;
    g.inv.add('coin', ransom + 50);
    expect(g.law.payExileRansom()).toBe(false);

    // Enter Velaris: all 24 peaceful citizens spawn (Morvain, Vaelen, 4 embargo-free merchants, 6 Wardens, 12 Citizens)
    goTo(g, city.broker.x, city.broker.z + 1.2);
    expect(inExileSanctuary(city, g.player.x, g.player.z)).toBe(true);
    expect(g.inNeutralZone).toBe(true);
    g.villagers.scan = 0;
    g.villagers.tick(0.1);
    const velarisNpc = g.villagers.list.filter((v) => v.place === 'exile:velaris');
    expect(velarisNpc.length).toBe(24);
    expect(velarisNpc.every((v) => v.calm)).toBe(true);
    const broker = velarisNpc.find((v) => v.id === EXILE_BROKER_ID);
    const merchant = velarisNpc.find((v) => v.id === EXILE_MERCHANT_ID);
    const questgiver = velarisNpc.find((v) => v.id === EXILE_QUESTGIVER_ID);
    expect(broker).toBeTruthy();
    expect(merchant).toBeTruthy();
    expect(questgiver).toBeTruthy();

    // Quartermaster Cassia trades freely even under Level 8 Trade Embargo!
    expect(g.law.embargoed).toBe(true);
    expect(g.villagers.trade(merchant, 'sell', 0)).toBe(true);

    // Strict Neutral Zone: no combat damage, no player melee strikes, no arrows inside Velaris!
    hunter.x = g.player.x + 1.1;
    hunter.z = g.player.z;
    hunter.y = g.ground(hunter.x, hunter.z);
    const hpBefore = g.player.health;
    g.hurt(25, { x: hunter.x, z: hunter.z, mercenary: hunter });
    expect(g.player.health).toBe(hpBefore);
    expect(g.strikeMercenary(hunter)).toBe(0);
    g.inv.add('longbow', 1);
    g.inv.add('arrow', 10);
    g.selected = g.inv.slots.findIndex((s) => s?.id === 'longbow');
    expect(g.shoot({ dir: { x: 1, y: 0, z: 0 } }, 1)).toBe(null);

    // Hunter placed inside Velaris holds fire and backs out of the Sanctuary Ward
    g.mercenaries.tick(0.2);
    expect(g.player.health).toBe(hpBefore);

    // Paying the Exile Ransom inside Velaris auto-clears Level 8, all settlements, embargo, guild lock, and hunters!
    expect(g.law.payExileRansom()).toBe(true);
    expect(g.law.bountyLevel).toBe(0);
    expect(g.law.list.length).toBe(0);
    expect(g.law.embargoed).toBe(false);
    expect(g.law.guildLocked).toBe(false);
    expect(g.mercenaries.active.length).toBe(0);
  });

  it('gates the Mythical Velaris Path of Absolute Pardon questline behind Lv 350, hides unobtained clues until unlocked, shows on HUD immediately when acquired, and grants permanent Bounty Immunity', () => {
    const g = newGame(46);
    const city = g.gen.exileCity;
    const village = villageOf(g);
    const castle = castleOf(g);

    // Below Level 350: questline stays locked & hidden from HUD/Chronicle even when speaking to Vaelen
    goTo(g, city.questgiver.x, city.questgiver.z + 1);
    g.questlines.note('talk:exile_questgiver', 1);
    expect(g.questlines.isUnlocked('pardon')).toBe(false);
    expect(g.questlines.pardonHudLine()).toBe(null);
    expect(g.questlines.ready('pardon')).toBe(false);
    const lockedRow = g.questlines.journalRows().find((r) => r.id === 'pardon');
    expect(lockedRow.hidden).toBe(true);
    expect(lockedRow.steps.every((s) => s.hidden)).toBe(true);

    // Reach Level 350 and speak with Arch-Confessor Vaelen -> questline unlocks, shows on HUD immediately, and reveals ONLY Step 1 while hiding Steps 2–6!
    g.progress.level = 350;
    g.questlines.note('talk:exile_questgiver', 1);
    expect(g.questlines.isUnlocked('pardon')).toBe(true);
    const hudBefore = g.questlines.pardonHudLine();
    expect(hudBefore).toBeTruthy();
    expect(hudBefore.who).toMatch(/Path of Absolute Pardon · 1\/6/);
    const step1Row = g.questlines.journalRows().find((r) => r.id === 'pardon');
    expect(step1Row.hidden).toBe(false);
    expect(step1Row.steps[0].hidden).toBe(false);
    expect(step1Row.steps.slice(1).every((s) => s.hidden)).toBe(true);

    // Claim Step 1 -> awards Sovereign's Absolution Sabatons, immediately uncovers Clue 2 on HUD & Chronicle while keeping Steps 3–6 hidden!
    expect(g.questlines.ready('pardon')).toBe(true);
    expect(g.questlines.claim('pardon')).toBe(true);
    expect(g.inv.count('absolution_sabatons')).toBe(1);
    expect(g.questlines.pardonHudLine().who).toMatch(/Path of Absolute Pardon · 2\/6/);
    const step2Row = g.questlines.journalRows().find((r) => r.id === 'pardon');
    expect(step2Row.steps[1].hidden).toBe(false);
    expect(step2Row.steps[1].title).toBe('Voices of the Sanctuary');
    expect(step2Row.steps.slice(2).every((s) => s.hidden)).toBe(true);

    // Step 2: Speak with 4 Velaris citizens/wardens -> awards Vambraces and reveals Clue 3
    g.questlines.note('velaris:voices', 4);
    expect(g.questlines.claim('pardon')).toBe(true);
    expect(g.inv.count('absolution_vambraces')).toBe(1);
    expect(g.questlines.pardonHudLine().who).toMatch(/Path of Absolute Pardon · 3\/6/);

    // Step 3: Defeat 3 mercenaries or pay Velaris ransom -> awards Greaves and reveals Clue 4
    g.questlines.note('velaris:ransom', 1);
    expect(g.questlines.claim('pardon')).toBe(true);
    expect(g.inv.count('absolution_greaves')).toBe(1);
    expect(g.questlines.pardonHudLine().who).toMatch(/Path of Absolute Pardon · 4\/6/);

    // Step 4: Slay 2 Legendary creatures -> awards Pauldrons and reveals Clue 5
    g.questlines.slain({ kind: 'wyvern' }, 'legendary');
    g.questlines.slain({ kind: 'hydra' }, 'legendary');
    expect(g.questlines.claim('pardon')).toBe(true);
    expect(g.inv.count('absolution_pauldrons')).toBe(1);
    expect(g.questlines.pardonHudLine().who).toMatch(/Path of Absolute Pardon · 5\/6/);

    // Step 5: Claim 2 Seals of the Twelve -> awards Cuirass and reveals Clue 6
    g.twelve.taken.push('griffin', 'kitsune');
    expect(g.questlines.claim('pardon')).toBe(true);
    expect(g.inv.count('absolution_cuirass')).toBe(1);
    expect(g.questlines.pardonHudLine().who).toMatch(/Path of Absolute Pardon · 6\/6/);

    // Step 6: Stand in Velaris -> awards Sovereign's Absolution Crown-Helm!
    expect(g.questlines.claim('pardon')).toBe(true);
    expect(g.inv.count('absolution_helm')).toBe(1);
    expect(g.questlines.pardonHudLine()).toBe(null);

    // Leave Velaris and rack up a Level 8 Extreme Bounty first (32 tiles)
    goTo(g, village.x + 0.5, village.z + 25.5);
    g.law.addBountyTiles(20, village, 'guild_crime');
    g.law.addBountyTiles(12, castle, 'damage');
    expect(g.law.bountyLevel).toBe(8);
    expect(g.law.isImmune).toBe(false);

    // Equip the full 6-piece Sovereign's Absolution set -> immediately wipes Level 8 bounty & grants permanent immunity!
    expect(g.equipSet('absolution')).toBe(true);
    expect(g.law.isImmune).toBe(true);
    expect(g.law.bountyLevel).toBe(0);
    expect(g.mercenaries.active.length).toBe(0);

    // Further crimes can NEVER place a bounty on the player again while wearing Sovereign's Absolution!
    expect(g.law.offend(village, 5, 'guild_crime')).toBe(0);
    expect(g.law.offend(castle, 3, 'damage')).toBe(0);
    expect(g.law.bountyLevel).toBe(0);
    expect(g.law.embargoed).toBe(false);
    expect(g.law.guildLocked).toBe(false);
    expect(g.mercenaries.active.length).toBe(0);
  });

  it('keeps undiscovered hunters shrouded in Fog of War until encountered or revealed by Boss & NPC stories, and climbs playerTier', () => {
    const g = newGame(40);
    // All 100 hunters start shrouded in Fog of War
    expect(g.mercenaries.roster.every((h) => !g.mercenaries.isDiscovered(h.id))).toBe(true);
    expect(g.mercenaries.playerTier).toBe(9);

    // High-tier mercenaries have Boss & NPC story links
    const storyHunters = g.mercenaries.roster.filter((h) => !!h.storyLink);
    expect(storyHunters.length).toBeGreaterThanOrEqual(15);

    // Slaying the Hydra reveals Volden (Tier 2 Boss-linked hunter) out of the fog
    const revealedBoss = g.mercenaries.revealByStory('boss', 'hydra');
    expect(revealedBoss.some((h) => h.shortName === 'Volden')).toBe(true);
    expect(g.mercenaries.isDiscovered(revealedBoss[0].id)).toBe(true);

    // Talking to High Arbiter Morvain reveals Leonidas-Rex (Tier 1 Velaris founder)
    const revealedNpc = g.mercenaries.revealByStory('npc', 'exile_broker');
    expect(revealedNpc.some((h) => h.shortName === 'Leonidas-Rex')).toBe(true);

    // Defeating a Tier 3 mercenary climbs the player's own Mercenary Tier from 9 -> 3
    const tier3 = g.mercenaries.roster.find((h) => h.tier === 3);
    g.mercenaries.defeated.add(tier3.id);
    expect(g.mercenaries.playerTier).toBe(3);
  });

  it('guarantees rich multi-item loot drops on every defeat and unlocks 14 Mercenary Titles including 4 high-tier apex titles', () => {
    const g = newGame(40);
    const village = villageOf(g);
    goTo(g, village.x + 0.5, village.z + 0.5);
    g.law.offend(village, 2, 'damage');
    const hunter = g.mercenaries.dispatchHunter('mercenary');
    expect(hunter).toBeTruthy();

    // Guaranteed loot drops include primary material, supply, AND hunter signature weapon on first kill
    const expectedDrops = rollHunterLoot(hunter, 1, true);
    expect(expectedDrops.length).toBeGreaterThanOrEqual(2);
    expect(expectedDrops.some((d) => d.id === hunter.weapon)).toBe(true);
    for (const d of expectedDrops) expect(ITEMS[d.id]).toBeTruthy();

    const defeatedEvents = [];
    g.on((t, d) => { if (t === 'hunter' && d.state === 'defeated') defeatedEvents.push(d); });
    g.woundMercenary(hunter, hunter.maxHp * 10, 1, 0, { melee: true });
    expect(defeatedEvents.length).toBe(1);
    expect(defeatedEvents[0].drops.length).toBeGreaterThanOrEqual(2);
    for (const d of defeatedEvents[0].drops) {
      expect(g.inv.count(d.id)).toBeGreaterThanOrEqual(d.count);
    }

    // Verify 14 Mercenary Titles (10 progressive + 4 high-tier apex titles!)
    const allMercIds = [
      'merc_slayer_1', 'merc_slayer_3', 'merc_slayer_5', 'merc_slayer_10', 'merc_slayer_15',
      'merc_slayer_25', 'guild_defier_5', 'merc_slayer_35', 'merc_slayer_50', 'merc_slayer_60',
      'merc_lord', 'merc_king', 'merc_overlord', 'merc_slayer_100',
    ];
    for (const id of allMercIds) expect(TITLES[id]).toBeTruthy();
    expect(TITLES.merc_lord.name).toBe('Mercenary Lord');
    expect(TITLES.merc_king.name).toBe('Mercenary King');
    expect(TITLES.merc_overlord.name).toBe('Mercenary Overlord');
    expect(TITLES.merc_slayer_100.name).toBe('Primordial Mercenary');

    // Simulate defeating all 100 unique mercenaries and verify every high-tier title unlocks
    g.mercenaries.kills = 100;
    g.mercenaries.guildKills = 30;
    for (const h of g.mercenaries.roster) g.mercenaries.defeated.add(h.id);
    checkTitleUnlocks(g);
    for (const id of allMercIds) expect(g.titles.has(id)).toBe(true);
  });
});
