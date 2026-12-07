import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/simulation/game.js';
import { buildOpeningActs, resolveOpeningIdentity, shouldPlayOpening } from '../../src/game/story/opening.js';
import {
  FEATURE_UNLOCK_LEVELS,
  isFeatureUnlocked,
  newlyUnlockedFeatures,
  visibleChronicleTabs,
  isChronicleTabUnlocked,
  isLoreNoteUnlocked,
  isWorldStoryArcVisible,
} from '../../src/game/progression/unlocks.js';
import { xpFor, KILL_XP } from '../../src/game/progression/progress.js';
import { GOALS } from '../../src/game/progression/goals.js';
import { ACT_I } from '../../src/game/story/story.js';
import { getGuideStep } from '../../src/game/story/guide-story.js';
import { heldConsumableAction, autoNeedAction, placeActionVerb, actionIconSvg } from '../../src/ui/controls/touch-actions.js';

const hesper = { role: 'wanderer' };

describe('opening scene and world arrival', () => {
  it('builds a personalized 4-act opening screenplay for both story and exploration modes', () => {
    const storyGame = new Game(null, { seed: 1, mode: 'story', character: { name: 'Ayla', cls: 'hunter' } });
    const acts = buildOpeningActs(storyGame);
    expect(acts).toHaveLength(4);
    expect(acts[1].lines.join(' ')).toContain('Ayla');
    expect(acts[1].lines.join(' ')).toContain('Hunter');
    expect(acts[2].lines.join(' ')).toContain('Hesper');

    const expGame = new Game(null, { seed: 1, mode: 'exploration', character: { name: 'Rowan', cls: 'explorer' } });
    const expActs = buildOpeningActs(expGame);
    expect(expActs).toHaveLength(4);
    expect(expActs[1].lines.join(' ')).toContain('Rowan');
    expect(expActs[2].lines.join(' ')).toContain('Hesper');
    expect(resolveOpeningIdentity({}).name).toBe('Traveller');
  });

  it('plays once on a fresh world, persists introSeen across saves, and skips legacy progressed saves', () => {
    const fresh = new Game(null, { seed: 1, mode: 'story' });
    expect(fresh.story.introSeen).toBe(false);
    expect(shouldPlayOpening(fresh)).toBe(true);
    expect(shouldPlayOpening(fresh, { arenaMode: true })).toBe(false);

    fresh.story.markIntroSeen();
    expect(shouldPlayOpening(fresh)).toBe(false);

    const reloaded = new Game(JSON.parse(JSON.stringify(fresh.serialize())));
    expect(reloaded.story.introSeen).toBe(true);
    expect(shouldPlayOpening(reloaded)).toBe(false);

    // Legacy save with no introSeen field but already past Day 1 skips the intro
    const legacySave = JSON.parse(JSON.stringify(fresh.serialize()));
    delete legacySave.story.introSeen;
    legacySave.day = 3;
    const legacy = new Game(legacySave);
    expect(legacy.story.introSeen).toBe(true);
  });
});

describe('progressive feature, Forge, and Creature Breakout gating', () => {
  it('hides Path of the Forge, Creature Breakout, World Chronicles, Journal, Skills, and Mercenaries on Day 1 Level 1', () => {
    const g = new Game(null, { seed: 2, mode: 'story' });
    expect(g.progress.level).toBe(1);
    expect(g.questlines.hudLine()).toBe(null); // Path of the Forge must NOT show at Level 1
    expect(g.disasters.hudLine()).toBe(null); // Creature Breakout must NOT show during Prologue
    expect(g.worldStory.hudLine()).toBe(null); // World Chronicles wait for Prologue completion
    expect(isFeatureUnlocked(g, 'journal')).toBe(false);
    expect(isFeatureUnlocked(g, 'skills')).toBe(false);
    expect(isFeatureUnlocked(g, 'mercenaries')).toBe(false);
    expect(isFeatureUnlocked(g, 'breakout')).toBe(false);
  });

  it('unlocks Journal at Lv 3, Skills at Lv 5, Mercenaries at Lv 7, Breakout on Prologue finish, and Forge at Lv 20 + teacher', () => {
    const g = new Game(null, { seed: 2, mode: 'story' });
    const unlockedEvents = [];
    g.on((type, data) => { if (type === 'unlock') unlockedEvents.push(data.feature); });

    // Reach Level 3 -> Journal unlocks
    while (g.progress.level < FEATURE_UNLOCK_LEVELS.journal) g.gainXp(10);
    expect(isFeatureUnlocked(g, 'journal')).toBe(true);
    expect(isFeatureUnlocked(g, 'skills')).toBe(false);
    expect(unlockedEvents).toContain('journal');

    // Reach Level 5 -> Skills unlock
    while (g.progress.level < FEATURE_UNLOCK_LEVELS.skills) g.gainXp(15);
    expect(isFeatureUnlocked(g, 'skills')).toBe(true);
    expect(isFeatureUnlocked(g, 'mercenaries')).toBe(false);
    expect(unlockedEvents).toContain('skills');

    // Reach Level 7 -> Mercenaries & Bounties bar unlocks
    while (g.progress.level < FEATURE_UNLOCK_LEVELS.mercenaries) g.gainXp(20);
    expect(isFeatureUnlocked(g, 'mercenaries')).toBe(true);
    expect(unlockedEvents).toContain('mercenaries');

    // Creature Breakout & World Chronicles still stay closed at Lv 7 until Hesper's Prologue finishes
    expect(g.disasters.hudLine()).toBe(null);
    expect(g.worldStory.hudLine()).toBe(null);

    g.story.finish();
    expect(isFeatureUnlocked(g, 'breakout')).toBe(true);
    expect(g.disasters.hudLine()).toBeTruthy();
    expect(g.worldStory.hudLine()).toBeTruthy();

    // Path of the Forge still stays closed until Lv 20 AND meeting Mistress Orelda
    expect(g.questlines.hudLine()).toBe(null);
    g.progress.level = 20;
    expect(g.questlines.hudLine()).toBe(null);
    g.questlines.note('teacher:forge:met', 1);
    expect(g.questlines.hudLine()?.who).toMatch(/^Path of the Forge/);

    expect(newlyUnlockedFeatures(1, 7).map((f) => f.id)).toEqual(expect.arrayContaining(['journal', 'skills', 'mercenaries']));
  });
});

describe('early-level, goal, and Hesper story XP balance', () => {
  it('keeps fractional XP on reload and starts legacy saves with no carry', () => {
    const g = new Game(null, { seed: 3, difficulty: 'brutal' });
    g.gainXp(3); // 3.75 XP
    const save = JSON.parse(JSON.stringify(g.serialize()));

    const loaded = new Game(save);
    loaded.gainXp(1);
    expect(loaded.progress.xp).toBe(5);

    delete save.xpCarry;
    const legacy = new Game(save);
    legacy.gainXp(1);
    expect(legacy.progress.xp).toBe(4);
  });

  it('awards XP for Goals 1–3 without reaching Level 2 and rewards night combat', () => {
    expect(KILL_XP.common).toBeGreaterThanOrEqual(12);
    expect(xpFor('kill')).toBeGreaterThan(xpFor('goal'));
    for (const goal of GOALS) {
      expect(goal.reward?.xp, goal.text).toBeGreaterThan(0);
    }

    const g = new Game(null, { seed: 3, mode: 'story' });
    g.story.talkedTo(hesper);
    for (let i = 0; i < 3; i++) g.record('collect:stick');
    for (let i = 0; i < 3; i++) g.record('collect:stone');
    g.record('craft:stone_axe');
    expect(g.goals.index).toBe(3);
    expect(g.progress.xp).toBeGreaterThan(0);
    expect(g.progress.level).toBe(1);
  });

  it('awards step XP throughout Hesper Prologue and seal XP in Chapter I', () => {
    const g = new Game(null, { seed: 4, mode: 'story' });
    expect(ACT_I[0].steps[0].xp).toBeGreaterThan(0);
    expect(ACT_I[0].steps[1].xp).toBeGreaterThan(0);
    expect(ACT_I[0].steps[2].xp).toBeGreaterThan(0);

    const before = g.progress.xp;
    g.story.talkedTo(hesper);
    expect(g.progress.xp).toBeGreaterThan(before);

    g.story.done = true;
    g.twelve.slain.add('griffin');
    const beforeSeal = g.progress.level * 10000 + g.progress.xp;
    g.twelve.take('griffin');
    expect(g.progress.level * 10000 + g.progress.xp).toBeGreaterThan(beforeSeal);
  });
});

describe('progressing story and button guide', () => {
  it('advances step-by-step from meeting Hesper through crafting, campfire, stats, chronicle, skills, and Chapter I', () => {
    const g = new Game(null, { seed: 5, mode: 'story' });
    expect(getGuideStep(g)?.id).toBe('meet_hesper');

    g.story.talkedTo(hesper);
    expect(getGuideStep(g)?.id).toBe('gather_basics');

    g.goals.index = 2;
    expect(getGuideStep(g)?.id).toBe('craft_axe');

    g.goals.index = 3;
    expect(getGuideStep(g)?.id).toBe('chop_wood');

    g.goals.index = 4;
    expect(getGuideStep(g)?.id).toBe('place_campfire');

    // Urgent hunger/thirst prompts the Eat/Drink survival lesson when carrying food
    g.inv.add('apple', 2);
    g.player.hunger = 4;
    expect(getGuideStep(g)?.id).toBe('eat_drink_need');
    g.player.hunger = 10;

    // Level 2+ with unspent stat points prompts spend_stats first, then Level 3 unlocks Chronicle
    g.story.day = 1;
    g.story.step = 0;
    g.goals.index = 6;
    g.progress.level = 3;
    expect(getGuideStep(g)?.id).toBe('spend_stats');
    while (g.progress.statPoints > 0) g.raiseStat('vitality');
    expect(getGuideStep(g)?.id).toBe('chronicle_open');
    expect(getGuideStep(g, { seenChronicle: true })?.id).toBe('day2_shelter');

    g.progress.level = 5;
    expect(getGuideStep(g, { seenChronicle: true })?.id).toBe('skills_open');

    // Post-prologue Lv 12+ cleanly hides onboarding guide
    g.story.done = true;
    g.progress.level = 12;
    expect(getGuideStep(g)).toBe(null);
  });
});

describe('contextual Attack, Place, and Auto Eat/Drink buttons', () => {
  const mockGame = ({ held = null, hunger = 10, thirst = 10, foodSlot = -1, source = null } = {}) => ({
    held,
    player: { hunger, thirst },
    foodSlot: () => foodSlot,
    drinkSource: () => source,
    gen: { tile: () => ({ water: false }) },
  });

  it('turns the main Attack button into Eat/Drink ONLY when holding food or a drink bottle', () => {
    expect(heldConsumableAction(mockGame({ held: { id: 'apple' } }))).toBe('eat');
    expect(heldConsumableAction(mockGame({ held: { id: 'flask' } }))).toBe('drink');
    expect(heldConsumableAction(mockGame({ held: { id: 'stone_sword' }, hunger: 2, thirst: 2, foodSlot: 1, source: 'pond' }))).toBe(null);
    expect(heldConsumableAction(mockGame({ held: null, hunger: 2, thirst: 2, foodSlot: 1, source: 'flask' }))).toBe(null);
  });

  it('shows Auto Eat/Drink on its own contextual button when needed and not holding food/flask', () => {
    expect(autoNeedAction(mockGame({ held: { id: 'stone_sword' }, hunger: 5, foodSlot: 2 }))).toBe('eat');
    expect(autoNeedAction(mockGame({ held: { id: 'stone_sword' }, thirst: 9, source: 'pond' }))).toBe('drink');
    expect(autoNeedAction(mockGame({ held: { id: 'stone_sword' }, thirst: 5, source: 'flask' }))).toBe('drink');
    expect(autoNeedAction(mockGame({ held: { id: 'apple' }, hunger: 5, foodSlot: 0 }))).toBe(null); // main button already handles Eat
    expect(autoNeedAction(mockGame({ held: { id: 'flask' }, thirst: 5, source: 'flask' }))).toBe(null); // main button already handles Drink
    expect(autoNeedAction(mockGame({ held: { id: 'stone_sword' }, hunger: 9, thirst: 9, foodSlot: 2, source: 'flask' }))).toBe(null);
  });

  it('shows the Place button ONLY for placeable, wearable, vehicle, or watering items', () => {
    expect(placeActionVerb(mockGame({ held: { id: 'campfire' } }))).toBe('Place');
    expect(placeActionVerb(mockGame({ held: { id: 'seeds' } }))).toBe('Plant');
    expect(placeActionVerb(mockGame({ held: { id: 'leather_tunic' } }))).toBe('Wear');
    expect(placeActionVerb(mockGame({ held: { id: 'watering_can' } }))).toBe('Water');
    expect(placeActionVerb(mockGame({ held: { id: 'treasure_map' } }))).toBe('Mark'); // the only way to use it on touch; it is not set down
    expect(actionIconSvg('Mark')).toContain('M3 6.5l6-2.5'); // the folded map, not the hand of Use
    expect(actionIconSvg('Read the board')).not.toContain('M3 6.5l6-2.5');
    expect(placeActionVerb(mockGame({ held: { id: 'stone_sword' } }))).toBe(null);
    expect(placeActionVerb(mockGame({ held: { id: 'stone_axe' } }))).toBe(null);
    expect(placeActionVerb(mockGame({ held: { id: 'apple' } }))).toBe(null);
    expect(placeActionVerb(mockGame({ held: { id: 'flask' } }))).toBe(null);
    expect(placeActionVerb(mockGame({ held: null }))).toBe(null);
  });
});

describe('progressive Journal / Chronicle unlocking (tabs, World Story, Lore, and Paths)', () => {
  it('does not auto-complete 12 World Story talk dispatches when speaking to Hesper on Day 1', () => {
    const g = new Game(null, { seed: 6, mode: 'story' });
    expect(g.worldStory.completedCount).toBe(0);
    g.story.talkedTo(hesper);
    g.worldStory.note('talk:hesper');
    expect(g.worldStory.completedCount).toBe(0);
    expect(isFeatureUnlocked(g, 'world_story')).toBe(false);
  });

  it('reveals Chronicle tabs one by one as the player levels up, explores, and completes Hesper Prologue', () => {
    const g = new Game(null, { seed: 6, mode: 'story' });
    g.progress.level = 3; // Journal just opened

    // At Lv 3: only Lore, World, Creatures, and Things (items) are open — no Paths, World Story, Seals, Skills, or Vehicles!
    expect(visibleChronicleTabs(g)).toEqual(['lore', 'world', 'creatures', 'items']);
    expect(isChronicleTabUnlocked('paths', g)).toBe(false);
    expect(isChronicleTabUnlocked('worldstory', g)).toBe(false);
    expect(isChronicleTabUnlocked('seals', g)).toBe(false);
    expect(isChronicleTabUnlocked('skills', g)).toBe(false);
    expect(isChronicleTabUnlocked('vehicles', g)).toBe(false);

    // Lv 5 unlocks Skills tab inside Chronicle
    g.progress.level = 5;
    expect(isChronicleTabUnlocked('skills', g)).toBe(true);
    expect(isChronicleTabUnlocked('vehicles', g)).toBe(false);

    // Encountering a wild horse unlocks Vehicles tab early
    g.journal.seen.add('wild_horse');
    expect(isChronicleTabUnlocked('vehicles', g)).toBe(true);

    // Finishing Hesper's Prologue unlocks World Story & Seals tabs (while Paths still waits for first path)
    g.story.finish();
    expect(isChronicleTabUnlocked('worldstory', g)).toBe(true);
    expect(isChronicleTabUnlocked('seals', g)).toBe(true);
    expect(isChronicleTabUnlocked('paths', g)).toBe(false);

    // Unlocking Path of the Forge (Lv 20 + meeting Mistress Orelda) unlocks the Paths tab
    g.progress.level = 20;
    g.questlines.note('teacher:forge:met', 1);
    expect(isChronicleTabUnlocked('paths', g)).toBe(true);
  });

  it('unlocks Lore field notes and World Story regional arcs progressively without endgame spoilers', () => {
    const g = new Game(null, { seed: 6, mode: 'story' });
    g.progress.level = 3;

    // Starter survival lore is visible at Lv 3, while Skills/Disasters/Mythical/Rank EX stay hidden
    expect(isLoreNoteUnlocked('Day and night', g)).toBe(true);
    expect(isLoreNoteUnlocked('Fire and floors', g)).toBe(true);
    expect(isLoreNoteUnlocked('Skills', g)).toBe(false);
    expect(isLoreNoteUnlocked('Disasters', g)).toBe(false);
    expect(isLoreNoteUnlocked('Mythical creatures', g)).toBe(false);
    expect(isLoreNoteUnlocked('Rank EX', g)).toBe(false);

    // Lv 5 opens Skills lore
    g.progress.level = 5;
    expect(isLoreNoteUnlocked('Skills', g)).toBe(true);
    expect(isLoreNoteUnlocked('Disasters', g)).toBe(false);

    // World Story arcs stay completely hidden before Prologue finishes
    const meadowArc = g.worldStory.arcs.find((a) => a.id === 'arc_meadow');
    const volcanoArc = g.worldStory.arcs.find((a) => a.id === 'arc_volcano');
    expect(isWorldStoryArcVisible(meadowArc, g)).toBe(false);
    expect(isWorldStoryArcVisible(volcanoArc, g)).toBe(false);

    // Finishing Prologue opens Disasters/Mythical lore and Green Meadow arc, keeping unvisited Volcano hidden
    g.story.finish();
    expect(isLoreNoteUnlocked('Disasters', g)).toBe(true);
    expect(isLoreNoteUnlocked('Mythical creatures', g)).toBe(true);
    expect(isLoreNoteUnlocked('Rank EX', g)).toBe(false);
    expect(isWorldStoryArcVisible(meadowArc, g)).toBe(true);
    expect(isWorldStoryArcVisible(volcanoArc, g)).toBe(false);

    // Walking into the Volcano unlocks the Volcano arc
    g.journal.places.add('volcano');
    expect(isWorldStoryArcVisible(volcanoArc, g)).toBe(true);
  });
});
