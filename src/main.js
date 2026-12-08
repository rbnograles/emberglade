import { roofTurn } from './world/settlements/castle-roofs.js';
import * as THREE from 'three';
import { WebGPURenderer } from 'three/webgpu';
import { installControllers } from './ui/controls/controllers.js';
import { onPress, DOUBLE_TAP_MS } from './ui/controls/touch-look.js';
import { ChestGlow } from './render/effects/chestglow.js';
import { LootView } from './render/effects/loot.js';
import { Windmills } from './render/environment/windmills.js';
import { SkillAim, skillShape } from './render/effects/skillaim.js';
import { seesTreasure } from './game/progression/classes.js';
import { NODE, branchOf } from './game/progression/skilltree.js';
import { isTreasure, chestName } from './world/features/chests.js';
import { ask } from './ui/menus/dialog.js';
import { cloud, startCloud, syncWorld, scheduleCloudSync, flushCloudSync, fetchAllWorlds, deleteWorld, logEvent } from './core/cloud.js';
import { planSlotSync, cloudTimestamp, applyPreferences, applySyncedArrangements, PROGRESS_SYNC_EVENTS, cloudSyncDelayFor } from './game/persistence/cloud-sync.js';
import { eventFor } from './game/simulation/summary.js';
import { Sheet } from './ui/menus/sheet.js';
import { Chronicle } from './ui/story/chronicle.js';
import { Leaderboard } from './ui/rankings/leaderboard.js';
import { Compass } from './ui/hud/compass.js';
import { confirmRelocation } from './ui/menus/relocation.js';
import { confirmNewWorld } from './ui/menus/new-world.js';
import { needsNewWorld, migrateToNewWorld } from './game/persistence/world-migration.js';
import { Game, needsRelocation, SONIC_BURST, SURF_SPEED } from './game/simulation/game.js';
import { loadWorldPack } from './world/geography/world-pack.js';
import { WORLD_SEED } from './world/geography/worldtypes.js';
import { SLOTS, readSlot, loadSave, writeSave, writeRaw, clearSave, saveOwner, setSaveOwner, currentSlot, setSlot, takeNewGame, takeAutoplay } from './game/persistence/save.js';
import { settings, saveSettings, keyName } from './core/settings.js';
import { SwordMotion } from './render/characters/sword-motion.js';
import { KatanaSparks } from './render/effects/katana-fx.js';
import { katanaStanceEvent, katanaTrail } from './render/effects/katana-stance-fx.js';
import { normalizeLook } from './game/equipment/looks.js';
import { sfx, unlockAudio, setNight, setRain, setMusicMood } from './core/audio.js';
import { resolveMusicMood } from './game/settlements/mercenaries.js';
import { Rain, Flurry } from './render/environment/weather.js';
import { Minimap } from './ui/maps/minimap.js';
import { KeeperView } from './render/characters/keeper-view.js';
import { bossCameraBounds, bossCameraLens } from './render/cameras/boss-camera.js';
import { Waypoints } from './render/effects/waypoints.js';
import { RESTORATION } from './game/creatures/encounters.js';
import { BigMap } from './ui/maps/bigmap.js';
import { whereTo, BREAKOUT_GUIDE_ID, WORLD_STORY_GUIDE_ID } from './game/story/guide.js';
import { openJobs, toggleJobs } from './ui/settlements/jobs.js';
import { openQuestDetail } from './ui/story/quest-detail.js';
import { buildMenu } from './ui/menus/menu.js';
import { FrontDoor } from './ui/menus/frontdoor.js';
import { Creator } from './ui/menus/creator.js';
import { cropFor } from './world/features/crops.js';
import { OBJECTS, keepsLeftovers } from './world/features/objects.js';
import { WATER_Y } from './world/generation/worldgen.js';
import { STOREY, isSeat, seatY } from './world/generation/worldstate.js';
import { swingPiece, pieceBox } from './render/engine/piece-outline.js';
import { BLOCK, BEDROCK, PLAYER_HEIGHT, ceilingAbove } from './world/terrain/columns.js';
import { roofed, sunk, gloomAt, cameraPivot, cameraSpot, rockAt } from './world/terrain/caveview.js';
import { CHARGE_MAX } from './game/combat/actives.js';
import { ease, followHeight, sprintViewShare, followCameraInset, SPRINT_VIEW, SEE_THROUGH } from './render/cameras/follow-camera.js';
import { MATERIALS, blockHeight } from './world/terrain/blocks.js';
import { ITEMS, ARMOR_SLOTS } from './game/equipment/items.js';
import { ENHANCEMENTS } from './game/equipment/enhance.js';
import { RANK_SETS, RANK_SET, TIER_SETS, TIER_SET, QUEST_SETS, QUEST_SET, EX_SUITS, EX_SUIT } from './game/equipment/armour.js';
import { rangedOf, magicOf, nextArrowSlot, isArrow, readyTime, bodyOnRay, rayTerrainPoint, nearestBodyToPoint, assistTarget, chestOf, leadAimPoint, staffTarget, ASSIST_RANGE } from './game/combat/archery.js';
import { buildModels, buildItemModels, addDroppedPacks } from './render/engine/models.js';
import { loadVoxModels } from './render/engine/voxfile.js';
import { renderItemIcons } from './render/equipment/itemicons.js';
import { setFigureItemModels } from './render/characters/figure-preview.js';
import { Chunks, CHUNK, toGeometry, FLY_RADIUS, doorTurn } from './render/environment/chunks.js';
import { NaturalPool, ringsAround } from './render/environment/natural-pool.js';
import { DistantChunks } from './render/environment/distant.js';
import { BatchPages } from './render/engine/batch-pages.js';
import { Sky } from './render/environment/sky.js';
import { FarLand, OUTER_RADIUS } from './render/environment/farland.js';
import { installAerialHaze } from './render/effects/surface-fx.js';
import { PlayerModel, heldGripKind, Animals, Enemies, Fish, Vehicles, VillagerFigures, MercenaryFigures, npcArmourWarmups, POUR_TIME, FILL_TIME, FLASK_FILL_TIME } from './render/characters/characters.js';
import { CampSmoke } from './render/effects/camp-smoke.js';
import { TotemBeams } from './render/effects/totem-beams.js';
import { Defences } from './render/environment/defences.js';
import { ShellView } from './render/effects/shells.js';
import { FirstPersonItem, aimNdc, firstPersonPresentation, firstPersonSwingKind, placeFirstPersonCamera } from './render/cameras/firstperson.js';
import { openTrade } from './ui/settlements/trade.js';
import { openGuild, openElder } from './ui/settlements/guild.js';
import { openDungeon } from './ui/story/dungeon.js';
import { openBounty, openExilePardon, openVelarisQuest } from './ui/story/bounty.js';
import { openTeacher, teacherDialogState } from './ui/story/teacher.js';
import { openHesper } from './ui/story/story.js';
import { OpeningCutscene } from './ui/story/opening-cutscene.js';
import { shouldPlayOpening } from './game/story/opening.js';
import { isFeatureUnlocked, FEATURE_UNLOCKS } from './game/progression/unlocks.js';
import { CrumbleCutscene } from './ui/story/crumble-cutscene.js';
import { Feel } from './render/effects/feel.js';
import { isGreat } from './game/creatures/mythics.js';
import { VEHICLES, ENEMY_KINDS } from './game/simulation/game.js';
import { meleeFoe } from './game/combat/melee.js';
import { footprintDistance } from './game/simulation/vehicle-rules.js';
import { useVehicle, vehicleUseLabel } from './ui/equipment/vehicle-view.js';
import { inFront, tileGap } from './ui/controls/use-target.js';
import { Particles, Sparks, Fires, hitEffect } from './render/effects/effects.js';
import { Quality } from './render/engine/quality.js';
import { flightBudget } from './render/engine/build-budget.js';
import { PerfProbe } from './render/engine/perf-probe.js';
import { installPerfOverlay } from './dev/tools/perf-overlay.js';
import { SkillFx } from './render/effects/skillfx.js';
import { SkillCam } from './render/cameras/skillcam.js';
import { HeroDescentFx } from './render/effects/herodescentfx.js';
import { warmFxPrograms } from './render/effects/fx-programs.js';
import { SkillBar, skillSlotFor, hotbarKeyLabel } from './ui/skills/skillbar.js';
import { installSkillWheel } from './ui/skills/skillwheel.js';
import { HakiRadiusUi } from './ui/controls/haki-radius.js';
import '@fontsource/nunito/latin-500.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import { Hud, drawFace, objectToolVerb, secondaryVerb } from './ui/hud/hud.js';
import { ConsoleAnnouncer, PHONE_HUD_QUERY } from './ui/hud/announcer.js';
import { buildBountyAnnouncement, buildHunterArrivalAnnouncement } from './game/progression/announcements.js';
import { BossBar } from './ui/hud/bossbar.js';
import { startTooltips, setWorldHover, refreshWorldTip } from './ui/hud/tooltip.js';
import { creatureTip } from './ui/hud/creature-tip.js';
import { pickHoverTarget, createHoverMarker, updateHoverMarker } from './render/engine/hover-target.js';
startTooltips();
import { NEED_LABEL, heldConsumableAction, autoNeedAction, placeActionVerb, canAim, setTouchActionButton, movementLabels } from './ui/controls/touch-actions.js';
import { setRenderedIcons, iconURL } from './ui/menus/icons.js';
import { Panels } from './ui/menus/panels.js';
import { createViewMode, isPointerOverGameField } from './ui/controls/view-mode.js';

const RANK_SET_OF = Object.fromEntries([...RANK_SETS, ...EX_SUITS, ...TIER_SETS, ...QUEST_SETS].map((s) => [s.id, s])); // a set id -> its rank, creature-tier, or quest set, for the wings' colour

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const fallowdalePreview = import.meta.env.DEV && params.has('fallowdale');
const slotNow = fallowdalePreview ? null : readSlot();
let save = slotNow?.status === 'ok' ? slotNow.save : null;
// A world saved by a newer build is not opened here (it would crash or be misread), and nothing here
// writes over it: save.js and syncWorld refuse to. The title screen says why.
if (slotNow?.status === 'newer') {
  console.warn(`World ${currentSlot()} was saved by a newer build of the game (save version ${slotNow.version}), so it was left untouched.`);
}
// a world from before the regions: its hero travels to a new world (once; it is saved as one straight away)
if (needsNewWorld(save)) {
  await confirmNewWorld();
  save = migrateToNewWorld(save);
} else if (needsRelocation(save)) await confirmRelocation(save);
// What the new-game screen chose, when the page has just reloaded into a world that does not exist yet.
const stashed = fallowdalePreview ? null : takeNewGame();
const setup = save ? null : stashed;
// What the build worked out for this world ahead of time (region map, landmark spots), so the game does not again.
// The dev server skips it unless ?pack is given: there the land may have changed since the pack was made.
{
  const made = save ?? setup;
  const packMs = await loadWorldPack(made?.seed ?? WORLD_SEED, made?.worldType, { use: !import.meta.env.DEV || params.has('pack') });
  if (packMs !== null) console.info(`World pack read in ${packMs} ms`);
}
const gameStart = performance.now();
const game = new Game(save, setup, { dev: import.meta.env.DEV }); // on the dev server, vehicles never run out of fuel
console.info(`World made in ${Math.round(performance.now() - gameStart)} ms`);
// ?play skips the title screen; ?bounty launches a live Outlaw Bounty playthrough (never overwrites saved worlds).
const bossShowcase = import.meta.env.DEV ? params.get('boss') : null;
const bossOverview = bossShowcase && params.get('camera') !== 'fight';
const velarisShowcase = import.meta.env.DEV ? params.get('velaris') : null;
const fortressShowcase = import.meta.env.DEV ? params.get('fortress') : null;
// ?arena on the dev server: the combat playground (dev/arena.js). Nothing done there is saved or synced.
const arenaMode = import.meta.env.DEV && params.has('arena');
game.arenaMode = arenaMode;
if (arenaMode || fallowdalePreview) cloud.hold = true;
const quickPlay = params.has('play') || params.has('bounty') || !!bossShowcase || !!velarisShowcase || fortressShowcase !== null || arenaMode || fallowdalePreview;
const bountyDemo = params.has('bounty');
// With no save and no new game, this world is only a backdrop for the title screen: it is never stored.
const hasWorld = !!(save || setup || quickPlay);
const keep = () => {
  if (hasWorld && !fallowdalePreview && !bountyDemo && !bossShowcase && !velarisShowcase && fortressShowcase === null && !arenaMode) writeSave(game);
};

let pendingLocalSaveTimer = null;

/**
 * Persists all player progress (building, crafting, slaying monsters, mining, leveling, quests,
 * guild, dungeons, titles, skills, and world changes) locally and schedules a debounced cloud sync.
 *
 * How: Writes immediately to `localStorage` on high-priority milestones (`cloudSyncDelayFor <= 800`)
 * or coalesces rapid burst writes (e.g. shift-crafting, placing walls, multi-drops) within 250 ms,
 * and queues a debounced Supabase upsert via `scheduleCloudSync()` (0.8 s–2 s).
 * Why: Previously only `skillbar` and `title` events triggered near-instant saves while building,
 * crafting, and monster-slaying waited up to 30 s locally and 3 minutes for cloud sync.
 * Benefits:
 * - Every building, crafting, combat, and quest milestone reaches both local storage and the server
 *   within seconds, with zero rate-limit bursts during rapid play.
 *
 * @param {string} eventType - Game event name from `PROGRESS_SYNC_EVENTS`.
 */
function scheduleProgressSave(eventType) {
  if (!hasWorld || !hasPlayed || fallowdalePreview || bountyDemo || bossShowcase || velarisShowcase || fortressShowcase !== null || arenaMode) return;
  const cloudDelay = cloudSyncDelayFor(eventType);
  if (cloudDelay <= 800) {
    if (pendingLocalSaveTimer) {
      clearTimeout(pendingLocalSaveTimer);
      pendingLocalSaveTimer = null;
    }
    keep();
  } else if (!pendingLocalSaveTimer) {
    pendingLocalSaveTimer = setTimeout(() => {
      pendingLocalSaveTimer = null;
      keep();
    }, 250);
  }
  scheduleCloudSync(game, currentSlot(), cloudDelay);
}

/**
 * Sets up a live, playable AC Odyssey-style Outlaw Bounty playthrough when `?bounty` is present
 * in the URL, placing the player outside a real village with gear, coins, an active 3-helmet
 * bounty across a village and castle, and both a Guild Enforcer and a Mercenary closing in.
 *
 * How: Finds the nearest village and castle around spawn, positions the player on clear ground at
 * the village edge with combat gear (silver sword, longbow, arrows, arcane staff, food, and 400
 * coins), registers a Guild crime + castle crime (`bountyLevel = 3`), and dispatches one Guild
 * Enforcer and one Mercenary within visual sight so the HUD, 3D chase, and adaptive music engage
 * immediately.
 * Why: Lets players and verifiers jump straight into a full bounty chase & combat playthrough
 * without overwriting their saved world slot.
 * Benefits:
 * - Zero impact on normal gameplay when `?bounty` is absent.
 * - Immediately showcases 3D hunters, strengths/weaknesses, minimap/compass pins, Roster payoff,
 *   and dynamic chased/combat audio.
 *
 * @param {Object} g - Live `Game` instance.
 */
function setupBountyPlaythrough(g) {
  const extremeMode = params.get('bounty') === 'extreme';
  g.law.wanted.clear();
  g.law.infamy = 0;
  g.mercenaries.active.length = 0;
  g.progress.level = Math.max(g.progress.level, extremeMode ? 45 : 18);
  g.player.health = g.maxHealth;
  g.player.mana = g.maxMana;
  g.time = 0.22; // bright midday for crisp visibility
  const settlements = g.gen.settlementsNear(g.player.x, g.player.z, 3500);
  const village = settlements.find((s) => s.kind === 'village')
    ?? { key: '0,0', kind: 'village', name: 'Oakhaven', x: Math.floor(g.player.x) + 12, z: Math.floor(g.player.z) + 12 };
  const castle = settlements.find((s) => s.kind === 'castle')
    ?? { key: '1,0', kind: 'castle', name: 'Ironspire', x: Math.floor(g.player.x) + 80, z: Math.floor(g.player.z) + 40 };

  if (extremeMode && g.gen.exileCity) {
    // Extreme Bounty Lv 7 (CRIMSON PURGE) just outside the South Gate of the fantasy castle-city of Velaris!
    const city = g.gen.exileCity;
    const px = city.x + 0.5, pz = city.z + 41.5; // outside SANCTUARY_WARD_RADIUS (38), facing Velaris South Gate
    Object.assign(g.player, { x: px, z: pz, y: g.ground(px, pz), vy: 0 });
    g.revealAround(px, pz, 4);
    for (const [id, n] of [['diamond_sword', 1], ['longbow', 1], ['ember_staff', 1], ['glider', 1], ['arrow', 60], ['cooked_meat', 10], ['coin', 3000]]) {
      g.inv.add(id, n);
    }
    g.selected = 0;
    g.law.addBountyTiles(28, village, 'guild_crime'); // Bounty Lv 7 — CRIMSON PURGE!
    const h1 = g.mercenaries.dispatchHunter('guild');
    const h2 = g.mercenaries.dispatchHunter('mercenary');
    if (h1) Object.assign(h1, { x: px - 8, z: pz + 9, y: g.ground(px - 8, pz + 9), taunted: false });
    if (h2) Object.assign(h2, { x: px + 9, z: pz + 8, y: g.ground(px + 9, pz + 8), taunted: false });
    return;
  }

  // Standard Outlaw Bounty playthrough outside a real village (3 Red Helmets = 12 tiles -> 3 mercs hunting)
  const px = village.x + 0.5, pz = village.z + 15.5;
  Object.assign(g.player, { x: px, z: pz, y: g.ground(px, pz), vy: 0 });
  g.revealAround(px, pz, 3);
  const kit = [['silver_sword', 1], ['longbow', 1], ['arcane_staff', 1], ['arrow', 40], ['cooked_meat', 8], ['coin', 400]];
  for (const [id, n] of kit) g.inv.add(id, n);
  g.selected = 0;
  g.law.addBountyTiles(12, village, 'guild_crime');
  const guildHunter = g.mercenaries.dispatchHunter('guild');
  const mercHunter = g.mercenaries.dispatchHunter('mercenary');
  if (guildHunter) {
    const gx = px - 9, gz = pz - 11;
    Object.assign(guildHunter, { x: gx, z: gz, y: g.ground(gx, gz), taunted: false });
  }
  if (mercHunter) {
    const mx = px + 10, mz = pz - 12;
    Object.assign(mercHunter, { x: mx, z: mz, y: g.ground(mx, mz), taunted: false });
  }
}
if (bountyDemo) setupBountyPlaythrough(game);
if (fallowdalePreview) {
  const site = game.gen.settlementsNear(0, 0, 4000).find(st => st.layout === 'blossom_lake');
  if (site) {
    const spawn = { x: site.x, z: site.z + 42 };
    const x = spawn.x + 0.5, z = spawn.z + 0.5;
    Object.assign(game.player, { x, z, y: game.ground(x, z), vy: 0, spawn });
    game.time = 0.58;
    game.revealAround(x, z, 3);
  }
}
if (fortressShowcase !== null) {
  const fKey = fortressShowcase.startsWith('fortress:') ? fortressShowcase : `fortress:${Number(fortressShowcase) || 0}`;
  const fort = game.gen.fortresses?.get(fKey) ?? [...(game.gen.fortresses?.values() ?? [])][0];
  if (fort) {
    const px = fort.x + 0.5, pz = fort.z + fort.radius + 3.5;
    Object.assign(game.player, { x: px, z: pz, y: game.ground(px, pz), vy: 0 });
    game.time = 0.22;
    game.progress.level = Math.max(game.progress.level, fort.level);
    for (const [id, n] of [['silver_sword', 1], ['longbow', 1], ['arrow', 40], ['cooked_meat', 8]]) game.inv.add(id, n);
    game.revealAround(px, pz, 3);
    game.worldStory?.wakeFortress(fort);
    const linked = game.worldStory?.quests.find((q) => q.fortressKey === fort.key);
    if (linked) game.worldStory.track(linked.id);
  }
}
// Worlds from before characters were made play as the look kept on this device.
game.character ??= { name: 'Wanderer', cls: null, look: { ...normalizeLook(settings.look), outfit: null } };
const look = game.character.look;
/**
 * Resolves the active character look including physically equipped clothing (`game.outfit`)
 * whenever the player has not chosen a separate cosmetic override (`look.outfit`).
 *
 * @returns {Object} Normalized look descriptor passed to 3D models and the HUD portrait.
 */
function effectiveLook() {
  return { ...look, outfit: look.outfit ?? game.outfit?.id ?? null };
}
if (setup) keep(); // so the new world exists from its first moment
const p = game.player;
if (import.meta.env.DEV) window.__game = game; // a handle for poking at the game from the browser console while developing

// ---------- scene ----------
installAerialHaze(); // before anything is drawn, so every fogged material has the air's tint
// ?webgpu: the WebGPU renderer, on trial (it falls back to WebGL 2 by itself where WebGPU is missing)
const renderer = params.has('webgpu')
  ? new WebGPURenderer({ canvas: $('game'), antialias: true })
  : new THREE.WebGLRenderer({ canvas: $('game'), antialias: true });
if (renderer.isWebGPURenderer) await renderer.init();
if (import.meta.env.DEV) window.__renderer = renderer;
const canvas = renderer.domElement;
// How much is drawn, chosen afresh as the frame rate rises and falls, never above the player's chosen
// quality (see render/quality.js). A touch device aims at a steady 30 frames a second, a desktop at 60.
const touchDevice = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const quality = new Quality({ preset: settings.graphics, touch: touchDevice });
if (import.meta.env.DEV) window.__quality = quality;
const graphicsHooks = {}; // set once the sky and the skill effects exist: (size) => ..., (share) => ...
function applyGraphics() {
  const low = settings.graphics === 'low';
  const density = settings.graphics === 'high' ? 2 : 1;
  const level = quality.level;
  renderer.setPixelRatio(Math.min(devicePixelRatio, density) * (low ? 0.75 : 1) * level.scale);
  renderer.shadowMap.enabled = level.shadows;
  graphicsHooks.shadowSize?.(level.shadowSize);
  graphicsHooks.effects?.(level.effects);
}
applyGraphics();
/**
 * Sets the main renderer shadow map type to `THREE.PCFShadowMap`.
 * How: Assigns `THREE.PCFShadowMap` to `renderer.shadowMap.type` at startup.
 * Why: Three.js 0.187 removed `THREE.PCFSoftShadowMap` and falls back to `THREE.PCFShadowMap` with a warning.
 * Benefits: Stops the console warning and keeps the same soft shadow output.
 */
renderer.shadowMap.type = THREE.PCFShadowMap;
// ?perf on the dev server: frame times and draw calls in a corner, and window.__bench (see dev/perf-overlay.js)
const probe = new PerfProbe();
const perfOverlay = import.meta.env.DEV && params.has('perf')
  ? installPerfOverlay({ probe, renderer, game, turnView: (by) => (yawGoal += by) })
  : null;
const scene = new THREE.Scene();
// far: out to the outer far land's edge (OUTER_RADIUS), past where the longest sight has faded into the haze
const camera = new THREE.PerspectiveCamera(35, 1, 0.5, OUTER_RADIUS + 120);
scene.add(camera);
// Orbit camera: yaw turns around the player (any angle), pitch tilts from near top-down to ground level.
const DEFAULT_PITCH = 0.96, MIN_PITCH = 0.06, MAX_PITCH = 1.48, SKY_PITCH = 0.55;
// Hero Descent's aiming view: how far up, how steep and how wide, low enough that the creatures in the
// 120-tile range circle still show (each is also marked, see HeroDescentFx). lift: the picture is
// shifted up by this share of the screen (a lens shift, so nothing tilts), which puts the whole
// circle above the hotbar.
const DESCENT_VIEW = { dist: 330, pitch: 1.53, fov: 60, lift: 0.12 };
let descentLift = 0; // the lens shift in use, eased in and out
const CAM_DIR = new THREE.Vector3();
const CINE_PIVOT = new THREE.Vector3(); // what a skill's camera move turns about (see skillCam)
const CINE_DIR = new THREE.Vector3(); // and the way out from it to the camera
const CINE_TRACK = new THREE.Vector3(); // the last place a falling meteor was seen, for a move's track
let cineTracking = false;
// The *Goal values are what the player asked for; the camera eases toward them every frame.
let camDist = 22, camYaw = 0, camPitch = DEFAULT_PITCH;
let distGoal = camDist, yawGoal = camYaw, pitchGoal = camPitch;
let fpYaw = camYaw, fpPitch = 0;
let camFloor = -Infinity; // smoothed lowest height the camera may sit at
let descentCameraRestore = null;
// On foot the camera follows close behind the character, Minecraft-style, wherever they are: out in
// the open, down a tunnel or between the walls of a canyon alike, so it never pulls away on its own.
// Rock in the way only brings it in nearer for as long as it is in the way. The far view from on high
// is kept for riding, where a vehicle needs the room.
// under: how far the view has changed over (0 the far view, 1 the close one). Each has its own tilt
// and distance, so either is as it was left on coming back to it.
const CLOSE = { dist: 4.6, minDist: 1.6, maxDist: 14, pitch: 0.34, minPitch: -0.5, maxPitch: 1.3, head: 1.3 };
let under = 1, closeDist = CLOSE.dist, closeDistGoal = CLOSE.dist, closePitch = CLOSE.pitch, closePitchGoal = CLOSE.pitch, closeReach = CLOSE.dist;
// Boss framing changes the close view without changing the player's stored zoom or tilt.
let bossFrame = 0, bossBearing = null, bossTarget = null, bossPitch = 0, bossFov = 72;
let bossBack = 0;
const bossLook = new THREE.Vector3(), bossBounds = new THREE.Box3();
// how big the character stands (2 in a suit of rank EX): the close view backs off and looks up to match
let bodySize = 1;
let gloom = 0; // how far from daylight the character is: 0 in the open, 1 deep underground
const closeHead = new THREE.Vector3(), closePivot = new THREE.Vector3(), closeDir = new THREE.Vector3(), closePos = new THREE.Vector3(), closeLook = new THREE.Vector3();
const followFocus = new THREE.Vector3(), followAim = new THREE.Vector3();
let cameraInset = 0;
let seeThrough = 0; // 0 to 1: how far scenery in front of the character is cut away (see addSeeThrough)
// Up in an aircraft the view opens out: the world is built much further round it, the haze draws
// back (further the higher it flies), and the camera may pull a long way out.
// zoom: the furthest the camera goes. far: tiles of extra clear air, and more for each metre up.
const AIR_VIEW = { zoom: 64, far: 95, perMetre: 0.7, maxHeight: 90 };
// How far the eye reaches in fair weather, in tiles, by how the player is getting about. Only the
// nearest ring is built in full (chunks, then the cheaper distant ring); past that the far land, and the
// coarse outer far land, show the shape and colour of the land out to the haze. Building full chunks
// that far (about 12,000 of them for 850 tiles) is what brought the frame rate down.
const SIGHT = { walk: 800, run: 900, ride: 1400, air: 1650 };
let sight = SIGHT.walk; // eases toward the sight of how the player is moving now
const ZOOM_MAX = 36;
let airView = 0; // 0 on the ground, easing up to 1 while an aircraft is in the air
// which way, and how fast, the player moved last frame (tiles a second), and that heading while it is
// fast enough to steer which chunks are built first (see chunks.update and chunks.warm)
const streamView = { x: 0, z: -1 };
const heading = { x: 0, z: 0 }, lastPos = { x: p.x, z: p.z };
let travelling = null;
// Tilting and zooming go to whichever view is showing.
const tiltView = (by) => {
  if (under > 0.5) closePitchGoal = Math.max(CLOSE.minPitch, Math.min(CLOSE.maxPitch, closePitchGoal + by));
  else pitchGoal = Math.max(MIN_PITCH, Math.min(MAX_PITCH, pitchGoal + by));
};
const zoomView = (by) => {
  if (under > 0.5) closeDistGoal = Math.max(CLOSE.minDist, Math.min(CLOSE.maxDist, closeDistGoal + by * 0.35));
  else distGoal = Math.max(12, Math.min(airView > 0.5 ? AIR_VIEW.zoom : ZOOM_MAX, distGoal + by));
};
let closeHeadY = null; // the close view's eased head height (see followHeight)
let sprintView = 0; // 0 to 1: how far the sprint has widened the field of view

function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// Models sculpted in MagicaVoxel and listed in public/models/models.json stand in for the game's own.
const custom = await loadVoxModels();
const models = buildModels();
for (const [id, model] of custom) {
  if (models.has(id)) models.set(id, model);
}
const itemModels = buildItemModels(models);
for (const [id, model] of custom) {
  if (itemModels.has(id)) itemModels.set(id, model);
  else if (!models.has(id)) console.warn(`Custom model "${id}" does not match any model in the game, so it is not used`);
}
addDroppedPacks(models, itemModels);
setRenderedIcons(renderItemIcons(itemModels));
setFigureItemModels(itemModels);
// Icons are photographed the first time each is needed. Doing them a few at a time while the game is
// idle means opening the inventory for the first time never stalls on a hundred of them at once.
{
  const waiting = Object.keys(ITEMS);
  const idle = window.requestIdleCallback ?? ((fn) => setTimeout(() => fn({ timeRemaining: () => 8 }), 60));
  const warm = (deadline) => {
    do iconURL(waiting.pop()); while (waiting.length && deadline.timeRemaining() > 4);
    if (waiting.length) idle(warm);
  };
  idle(warm);
}
// and the guards' and wardens' armour, so the first guard seen in a town does not stall a frame making it
{
  const steps = npcArmourWarmups();
  const idle = window.requestIdleCallback ?? ((fn) => setTimeout(() => fn({ timeRemaining: () => 8 }), 60));
  const warm = (deadline) => {
    do steps.pop()(); while (steps.length && deadline.timeRemaining() > 4);
    if (steps.length) idle(warm);
  };
  if (steps.length) idle(warm);
}
const chunks = new Chunks(scene, game, models);
// workers that work out the land of the chunks ahead off the main thread (?noworkers turns them off)
const naturalPool = new NaturalPool(game.gen, new URLSearchParams(location.search).has('noworkers') ? { workers: 0 } : {});
// What the workers do each frame: the land of the view first (the full chunks and the distant ring, ahead
// first), asked for a few times a second; then, when nothing in view is wanted, the land round the
// player out to PREGEN_RADIUS chunks, made and kept ahead of time. The workers keep all of it in
// IndexedDB, so land seen once, or made ahead, is read back on a return instead of worked out again.
const PREGEN_RADIUS = 24; // chunks: past the far land's reach (FAR_RADIUS, 384 tiles)
let landAskedAt = -Infinity, keptAround = null;
function streamLand(px, pz, radius) {
  naturalPool.drain();
  if (!naturalPool.workers.length) return;
  const now = performance.now();
  if (now - landAskedAt > 100 && naturalPool.busy < naturalPool.workers.length * 2) {
    landAskedAt = now;
    naturalPool.request(chunks.wanted(px, pz, streamView, 24, radius, streamView, naturalPool.asked));
  }
  const ccx = Math.floor(px / CHUNK), ccz = Math.floor(pz / CHUNK);
  const moved = !keptAround || Math.max(Math.abs(ccx - keptAround[0]), Math.abs(ccz - keptAround[1])) >= 4;
  if (moved && !naturalPool.queue.length && !naturalPool.keepQueue.length) {
    keptAround = [ccx, ccz];
    naturalPool.keep(ringsAround(ccx, ccz, PREGEN_RADIUS));
  }
}
// the cheap ring past the full chunks, out to about 120 tiles (see render/distant.js)
const distant = new DistantChunks(scene, game, models, chunks);
const farLand = new FarLand(scene, game.gen, (cx, cz) => chunks.map.has(cx + ',' + cz) || distant.map.has(cx + ',' + cz), { waterTime: chunks.time });
const outerLand = FarLand.outer(scene, game.gen, farLand); // and coarser beyond that, out to the longest sight
const sky = new Sky(scene);
graphicsHooks.shadowSize = (size) => sky.setShadowSize(size);
applyGraphics();
const particles = new Particles(scene);
const sparks = new Sparks(scene);
const fires = new Fires(scene);
const animals = new Animals(scene, game, models);
const folk = new VillagerFigures(scene, game, itemModels);
const mercenaries = new MercenaryFigures(scene, game, itemModels);
if (import.meta.env.DEV && params.has('noskin')) mercenaries.skins = folk.skins = false; // to compare against the parts drawn one by one
if (import.meta.env.DEV && params.has('nobatch')) BatchPages.enabled = false; // the distant ring a mesh a chunk, to compare
const campSmoke = new CampSmoke(scene, game);
const totemBeams = new TotemBeams(scene, game, (x, z) => {
  const key = Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK);
  return chunks.map.has(key) || distant.map.has(key);
});
const enemies = new Enemies(scene, game, models);
const defences = new Defences(scene, game); // castle tower weapons, and the arrows and cannon balls they loose
const fish = new Fish(scene, game, models.get('fish'));
const vehicles = new Vehicles(scene, game, models);
const shellView = new ShellView(scene, game);
const skillFx = new SkillFx(scene, game); // what active skills look like
skillFx.camera = camera; // a sword art's finale (its star flare, the darkened screen) faces the camera
const heroDescentFx = new HeroDescentFx(scene, game); // Hero Descent's aura over the aim, and the sea split by its slam
const skillCam = new SkillCam(game); // the big skills' camera moves (render/skillcam.js), as Hero Descent has its own view
heroDescentFx.camera = camera;
const hakiRadiusUi = new HakiRadiusUi(game, $('haki-radius'));
const fxWarm = warmFxPrograms(scene); // every effect's shader is built in the first frame and kept, ready for every fight
graphicsHooks.effects = (share) => {
  skillFx.setEffects(share);
  for (const o of fxWarm) o.visible = true; // shadows on or off changes every shader: build them again, once
};
applyGraphics();
const playerModel = new PlayerModel({ ...look, outfit: look.outfit ?? game.outfit?.id ?? null }, itemModels);
const swordMotion = new SwordMotion();
const katanaSparks = new KatanaSparks(); // lightning along a held katana's blade
const firstPersonItem = new FirstPersonItem(camera, itemModels, { ...look, outfit: look.outfit ?? game.outfit?.id ?? null });
firstPersonItem.group.visible = false;
const crosshairEl = $('crosshair');
let drag = null; // {button, x, y, moved}
const view = createViewMode({
  canvas,
  button: $('btn-view'),
  crosshair: crosshairEl,
  canLock: () => !touchMode,
  onChange: (active) => {
    drag = null;
    if (active) {
      fpYaw = camYaw;
      fpPitch = 0;
      closeHeadY = null;
    } else if (!game.actives?.descent) {
      camYaw = yawGoal = fpYaw;
    }
  },
});
const rain = new Rain(scene);
const snow = new Flurry(scene, 0xffffff, 0.075);
const ash = new Flurry(scene, 0x4a4246, 0.06);
scene.add(playerModel.group);

// Square frame marking the targeted tile.
const marker = new THREE.Mesh(
  new THREE.RingGeometry(0.62, 0.7, 4, 1),
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, fog: false, depthTest: false }),
);
marker.rotation.set(-Math.PI / 2, 0, Math.PI / 4);
marker.renderOrder = 10;
marker.visible = false;
scene.add(marker);
// The piece of ground a swing would take, or the block that would be laid: an outline box.
const blockMarker = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
blockMarker.visible = false;
scene.add(blockMarker);
// The cracks on a block or piece being broken: ten stages, each a 16x16 picture, darker and wider
// as the blows add up (as in Minecraft). The sides repeat the picture once per block of height.
const CRACK_STAGES = 10;
const crackTextures = (() => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // the crack lines: random walks out from near the middle, grown a little more at every stage
  const walks = [];
  for (let i = 0; i < 9; i++) {
    let x = 6 + Math.floor(rnd() * 4), y = 6 + Math.floor(rnd() * 4);
    const path = [];
    for (let k = 0; k < 14; k++) {
      path.push([x, y]);
      x = Math.max(0, Math.min(15, x + Math.round(rnd() * 2 - 1)));
      y = Math.max(0, Math.min(15, y + Math.round(rnd() * 2 - 1)));
    }
    walks.push(path);
  }
  const out = [];
  for (let s = 0; s < CRACK_STAGES; s++) {
    const c = document.createElement('canvas');
    c.width = c.height = 16;
    const g = c.getContext('2d');
    const reach = 2 + Math.round((s + 1) * 1.2), lines = Math.min(walks.length, 2 + s);
    g.fillStyle = `rgba(20,16,12,${0.55 + s * 0.04})`;
    for (let i = 0; i < lines; i++) for (const [x, y] of walks[i].slice(0, reach)) g.fillRect(x, y, 1, 1);
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = tex.minFilter = THREE.NearestFilter;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    out.push(tex);
  }
  return out;
})();
const crackMarker = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({
  map: crackTextures[0], transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
}));
crackMarker.visible = false;
crackMarker.renderOrder = 2;
scene.add(crackMarker);
const crackUv = crackMarker.geometry.attributes.uv.array.slice();
let crackHeight = 1;
// Shows the cracks over the box from (x0, y0, z0) to (x1, y1, z1) at progress f (0..1); f null hides them.
function showCracks(f, x0, y0, z0, x1, y1, z1) {
  crackMarker.visible = f != null && f > 0;
  if (!crackMarker.visible) return;
  crackMarker.material.map = crackTextures[Math.min(CRACK_STAGES - 1, Math.floor(f * CRACK_STAGES))];
  crackMarker.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  crackMarker.scale.set(x1 - x0 + 0.01, y1 - y0 + 0.01, z1 - z0 + 0.01);
  const h = Math.max(1, Math.round(y1 - y0));
  if (h !== crackHeight) {
    // the four sides (faces 0, 1, 4 and 5 of the box) repeat the picture once per block of height
    const uv = crackMarker.geometry.attributes.uv;
    for (let i = 0; i < 24; i++) {
      const face = i >> 2, side = face !== 2 && face !== 3;
      uv.array[i * 2 + 1] = side ? crackUv[i * 2 + 1] * h : crackUv[i * 2 + 1];
    }
    uv.needsUpdate = true;
    crackHeight = h;
  }
}
// White voxel-edge outline hugging whichever creature, animal, keeper, fish, or mount is hovered.
const creatureMarker = createHoverMarker();
scene.add(creatureMarker);

const hud = new Hud(game);
const consoleAnnouncer = new ConsoleAnnouncer({ playSfx: (name) => sfx(name) });
consoleAnnouncer.setZone(game.zones?.zoneState ?? null);
if (import.meta.env.DEV) {
  window.__announcer = consoleAnnouncer;
  window.__announce = (payload) => consoleAnnouncer.push(payload);
}
const bossBar = new BossBar(); // the raid boss's health, and the damage the player does
const phoneHud = matchMedia(PHONE_HUD_QUERY);
const syncPhoneHud = () => { game.zones.phoneHud = phoneHud.matches; };
syncPhoneHud();
phoneHud.addEventListener('change', syncPhoneHud);
// The hotbar's slots show the key that picks them: 1 to 9, or Alt + 1 to 9 while the skills have the numbers.
function labelHotbar() {
  hud.slots.forEach((el, i) => (el.dataset.key = hotbarKeyLabel(i)));
}
labelHotbar();
// the nine actives chosen in the sheet, centered over the hotbar; the icon button beside it toggles 1–9 skill mode
const skillBar = new SkillBar(game, $('skillbar'), (slot, e) => beginAim(slot, e), {
  toggleHost: $('skillbar-row'),
  onKeys: (digits) => {
    labelHotbar();
    sfx('ui');
    if (sheet.open) sheet.render();
    if (hasWorld) scheduleCloudSync(game, currentSlot());
    game.toast(digits ? 'Skill mode ON: 1–9 casts skills · Alt + 1–9 picks items' : 'Skill mode OFF: letter keys cast skills · 1–9 picks items');
  },
});
// on touch the same nine sit round a skill wheel that swaps places with the action buttons: drag the
// knob to a slice and let go to cast it, or press a slice to hold it ready and aim; an empty slot opens the sheet
const touchSkillBar = new SkillBar(game, $('touch-skills'), () => {}, { manaEl: $('touch-mana'), press: false });
installSkillWheel($('touch-skills'), touchSkillBar, {
  aim: (slot, e) => (game.progress.bar[slot] ? beginAim(slot, e) : openSkillSheet()),
  cast: (slot) => {
    if (!game.progress.bar[slot]) return void openSkillSheet();
    beginAim(slot);
    releaseAim();
  },
});
const touchControls = $('touch-controls'), skillToggle = touchControls.querySelector('.mode-toggle');
function showSkillPad(on) {
  touchControls.classList.toggle('skills-mode', on);
  skillToggle.setAttribute('aria-pressed', String(on));
  skillToggle.setAttribute('aria-label', on ? 'Show action buttons' : 'Show skill buttons');
}
function openSkillSheet() {
  sheet.tab = 'skills';
  sheet.show();
}
const cloudReady = fallowdalePreview ? Promise.resolve() : startCloud();
if (game.relocated) setTimeout(() => hud.toast('The world has been reshaped, so you wake at a new start. Your items came with you.'), 1200);
const minimap = new Minimap(game);
const keeperView = new KeeperView(scene, game, $('keeper-hud'));
const bigmap = new BigMap(game);
// the minimap: click opens the world map, right click pins a marker on that spot (or removes the one there)
$('minimap').addEventListener('mousedown', (e) => {
  e.stopPropagation();
  if (e.button !== 2) return void bigmap.toggle();
  const box = e.currentTarget.getBoundingClientRect();
  game.toggleMarker(...minimap.worldAt(e.clientX - box.left, e.clientY - box.top), 6);
});
$('minimap').addEventListener('contextmenu', (e) => e.preventDefault());
const waypoints = new Waypoints(scene, game, $('waypoints'));
const toolButton = document.querySelector('.touch-pad .tool');
const placeButton = document.querySelector('.touch-pad .place');
const needButton = document.querySelector('.touch-pad .need');
const useButton = document.querySelector('.touch-pad .use');
const jumpButton = document.querySelector('.touch-pad .jump');
const runButton = document.querySelector('.touch-pad .run');
const diveButton = document.querySelector('.touch-pad .dive');
const skyDiveButton = document.querySelector('.touch-pad .skydive');
let lastRunLabel = 'Run';
const layerButtons = [...document.querySelectorAll('#touch-controls .layer')];
const compass = new Compass(game);
const sheet = new Sheet(game);
// The chronicle's creature pictures are photographed from the same sculptures the world uses.
// Pages unlock one-by-one as you discover them; only `?arena` opens every page from the start.
const picture = renderItemIcons(models); // photographs any sculpture in the world's own set
const chronicle = new Chronicle(game, { all: arenaMode, portrait: picture });
const leaderboard = new Leaderboard(game);
// the chronicle and bag buttons wear voxel pictures of a book and a pack, in place of their line drawings
for (const [button, model] of [['btn-chronicle', 'icon_chronicle'], ['touch-chronicle', 'icon_chronicle'], ['btn-pack', 'icon_bag']]) {
  const img = Object.assign(new Image(), { src: picture(model), alt: '', draggable: false });
  $(button).replaceChildren(img);
}
onPress($('btn-chronicle'), () => {
  if (paused) return;
  if (!isFeatureUnlocked(game, 'journal')) {
    game.toast(FEATURE_UNLOCKS.journal.unlockText);
    return;
  }
  hud.seenChronicle = true;
  chronicle.toggle();
  sfx('ui');
  hud.refresh();
});
drawFace(effectiveLook());
$('portrait').dataset.tip = `${game.character.name}: character sheet (K)`;
$('gear').addEventListener('mousedown', (e) => {
  e.stopPropagation();
  panels.show();
  sfx('ui');
});
$('portrait').addEventListener('mousedown', (e) => {
  e.stopPropagation();
  sheet.toggle();
});
$('guild-rank')?.addEventListener('mousedown', (e) => {
  e.stopPropagation();
  sheet.show('stats');
  sfx('ui');
});
$('title-badge')?.addEventListener('mousedown', (e) => {
  e.stopPropagation();
  sheet.show('titles');
  sfx('ui');
});
const torch = new THREE.PointLight(0xffb060, 0, 17, 1.4);
scene.add(torch);
// treasure chests nearby wear a sheen; for an eye for treasure (a Hunter or Forager, or any rank in
// the Hunter branch) it glows in the chest's tier colour from much further
const chestGlow = new ChestGlow(scene, models);
const lootView = new LootView(scene, game, itemModels); // creature loot left floating by a full bag
const windmills = new Windmills(scene, models);
const keenEye = () => seesTreasure(game.character) || [...game.progress.ranks.keys()].some((id) => NODE[id]?.branch === 'hunter');

const panels = new Panels(game);
panels.onCampTravel = (campfire) => {
  panels.hide();
  bigmap.showCampfires(campfire);
  sfx('ui');
};
// the phone's character card has a button to the full sheet
panels.onSheet = (tab) => {
  panels.hide();
  sheet.show(tab);
  sfx('ui');
};

// ---------- game events ----------
let hitColor = 0xffffff;
const tileHeight = (x, z) => game.gen.tile(Math.floor(x), Math.floor(z)).h;
let playerY = p.y;

// Watering and filling: where the can is pouring onto ({ x, z, y } of the soil's middle), and the
// water a can or flask is dipped into ({ x, z } of its tile, y its surface). See waterWork().
let pourOnto = null, fillFrom = null, wasDipping = false, waterTick = 0;
const spoutAt = new THREE.Vector3(), canAt = new THREE.Vector3();
// The water itself while the can or flask is at work: drops thrown from the spout to land on the
// soil, with a little splash there; a splash ring and rising bubbles where it is dipped; drips as it
// comes back out. The pose says which of these is happening (PlayerModel.waterFx).
function waterWork(dt) {
  const fx = playerModel.waterFx;
  if (!fx) return void (wasDipping = false);
  playerModel.waterPoints(spoutAt, canAt);
  const r = () => Math.random() - 0.5;
  // the bubbles rise from the water, not from the bank beside it
  const onWater = (v, edge) => (fillFrom ? Math.max(edge + 0.12, Math.min(edge + 0.88, v)) : v);
  const wx = onWater(canAt.x, fillFrom?.x), wz = onWater(canAt.z, fillFrom?.z), surface = fillFrom?.y ?? canAt.y;
  if (fx.dip && !wasDipping) {
    sfx('splash');
    sfx('fill');
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      sparks.one('square', wx, surface + 0.04, wz, 0xd8f2ff, { vx: Math.cos(a) * 1.1, vy: 0.9 + Math.random() * 0.6, vz: Math.sin(a) * 1.1, life: 0.35, size: 0.08, gravity: 7 });
    }
  }
  wasDipping = fx.dip;
  waterTick -= dt;
  if (waterTick > 0) return;
  waterTick = 0.035;
  if (fx.pour && pourOnto) {
    const drop = Math.max(0.3, spoutAt.y - pourOnto.y), fall = Math.sqrt((2 * drop) / 10);
    sparks.one('square', spoutAt.x, spoutAt.y, spoutAt.z, 0x7cc8ff, {
      vx: ((pourOnto.x - spoutAt.x) / fall) * 0.8 + r() * 0.3, vy: -0.4, vz: ((pourOnto.z - spoutAt.z) / fall) * 0.8 + r() * 0.3,
      life: fall, size: 0.09 + Math.random() * 0.05, gravity: 10,
    });
    if (Math.random() < 0.45) sparks.one('square', pourOnto.x + r() * 0.5, pourOnto.y + 0.05, pourOnto.z + r() * 0.5, 0xcfeeff, { vx: r() * 0.9, vy: 1 + Math.random() * 0.7, vz: r() * 0.9, life: 0.28, size: 0.06, gravity: 9 });
  }
  if (fx.dip) sparks.one('swirl', wx + r() * 0.3, surface + 0.02, wz + r() * 0.3, 0xeaf8ff, { vy: 0.45 + Math.random() * 0.45, life: 0.35 + Math.random() * 0.25, size: 0.07 + Math.random() * 0.07, spin: 3 });
  if (fx.drip) sparks.one('square', canAt.x + r() * 0.15, canAt.y - 0.05, canAt.z + r() * 0.15, 0x7cc8ff, { vy: -0.3, life: 0.45, size: 0.07, gravity: 10 });
}
// Impact feedback (render/feel.js): every blow, tremor and jolt goes through one trauma value and one
// hit-stop. Hit-stop slows the time step() is given; the shake turns the camera only while a frame is
// drawn (see frame()). Fire a blow's whole bundle with feedback(tier, at).
const feel = new Feel({ settings });
function feedback(tier, at, hex = 0xfff6e3) {
  const t = feel.feedback(tier);
  if (t?.sparks && at) sparks.burst(at.x, at.y, at.z, hex, t.sparks, tier === 'large' ? 5 : 3);
}
// The tier of a blow the game reports ('hit' with a creature or a person struck), or null for none:
// the player's own sword blow is medium, large when it is critical or lands on a great creature; an
// arrow one step less; a skill's blow on each of the creatures it strikes is small, since the skill's
// own release carries the weight (the sword arts' cut, for one); thorns and the like get nothing.
function blowTier(data) {
  const big = !!data.crit || !!data.boss || (!!data.foe && isGreat(ENEMY_KINDS[data.foe.kind]?.tier));
  if (data.source === 'melee') return big ? 'large' : 'medium';
  if (data.source === 'ranged') return big ? 'medium' : 'small';
  if (data.source === 'skill') return 'small';
  return null;
}
// One crumble cutscene for the whole game. It was made afresh inside the event handler for every
// event, so the stop() at game over reached an instance that had never started.
const crumbleCutscene = new CrumbleCutscene({
  playSfx: (name) => sfx(name),
  onCamera: (shake, yawDelta) => {
    yawGoal += yawDelta;
    // the world shaking itself apart: held at the act's strength while it lasts (crumble-cutscene.js)
    feel.raiseTrauma(Math.min(1, shake * 0.75));
  },
});
if (typeof window !== 'undefined') window.playCrumbleScreenplay = () => crumbleCutscene.play();
// the red hurt vignette: when it last pulsed (performance.now() ms), and the least time between pulses
const HURT_FLASH_GAP = 0.35;
let hurtFlashAt = -Infinity;
game.on((type, data) => {
  if (type === 'toast') hud.toast(data.text);
  if (type.startsWith('katana') || type === 'guardbreak') {
    katanaStanceEvent(type, data, { fx: skillFx, sparks, sfx, feedback, toast: (text) => hud.toast(text), model: playerModel, ground: (x, z) => game.ground(x, z) });
  }
  if (type === 'herald') hud.herald(data.text);
  if (type === 'announce') consoleAnnouncer.push(data);
  if (type === 'zone') consoleAnnouncer.setZone(data.zone ?? null);
  if (type === 'guild') openGuild(game, data.place); // a guild board, used
  if (type === 'dungeon') openDungeon(game, data.dungeon); // a dungeon gate, entered
  if (type === 'guildrank') {
    sfx('goal');
    sparks.rise(p.x, p.y + 0.1, p.z, 0xf2c94c, 26, 0.9, 3.2);
    hud.refresh();
  }
  if (type === 'levelup' || type === 'progress') {
    if (type === 'levelup') {
      sfx('goal');
      logEvent('level_up', { level: data.level, day: game.day }, currentSlot());
      sparks.rise(p.x, p.y + 0.1, p.z, 0xffd24a, 22, 0.8, 3);
      sparks.rise(p.x, p.y + 0.6, p.z, 0xffffff, 8, 0.5, 2.4);
    } else sparks.rise(p.x, p.y + 0.4, p.z, 0x8be06a, 8, 0.5);
    hud.refresh();
    sheet.render();
    chronicle.render();
  }
  // Every blow throws chips in the colour of what was struck, and a bigger burst when it breaks.
  // This is its own check, not part of the chain below: there a hit is already taken by its sound.
  if (type === 'hit' && data.foe) bossBar.hit(data);
  if (type === 'hit') {
    const y = (isSeat(data.level) ? seatY(data.level) : game.gen.tile(data.x, data.z).h + (data.level ?? 0) * STOREY) + 0.4;
    const effect = data.object ? hitEffect(data.object, data.destroyed) : { color: hitColor, cubes: 6, sparks: 4 };
    particles.burst(data.x + 0.5, y, data.z + 0.5, effect.color, effect.cubes);
    sparks.burst(data.x + 0.5, y + 0.2, data.z + 0.5, data.destroyed ? effect.color : 0xfff6e3, effect.sparks, data.destroyed ? 3.6 : 2.2);
    // the weight of a blow on a creature or a person: shake, hit-stop and sparks by its tier
    const tier = (data.foe || data.npc) && blowTier(data);
    if (tier) feedback(tier, data.at, data.crit ? 0xffd75a : 0xfff6e3);
  }
  // A sword art's cut lands everything at once as its crescent arrives (the 'land' beat: its strike, its
  // burst and the finale): one large bundle (however many it strikes), with the hit-stop only when it
  // struck something, or when it slams into the ground from the air.
  if (type === 'bladeart' && data.phase === 'land') {
    feel.feedback('large', { stop: (data.air && !data.aloft) || (data.hits ?? 1) > 0 });
  }
  // the sword meets what it bats into the burst: a sword blow's weight, a beat before the burst's own
  if (type === 'bladeart' && data.phase === 'bat') feel.feedback('medium');
  // Blossom sword spin turns the whole body round with the blade
  if (type === 'skill' && NODE[data.id]?.active?.spin) playerModel.spin = { t: 0, time: NODE[data.id].active.spin };
  // sounds
  if (type === 'skill') sfx({ burst: 'thunk', strike: 'cannon', bolt: 'shoot', volley: 'shoot', chain: 'shoot', zone: 'draw', line: 'boom', cone: 'shoot', blade_art: 'draw', meteor: 'draw', starfall: 'draw', decree: 'draw', stillworld: 'thunk', heaven_cleave: 'draw', nova: 'draw', judgment: 'draw', slam: 'draw', arrow_shot: 'shoot' }[data.kind] ?? 'craft');
  else if (type === 'bladeart') {
    // the stance or charge draws, the dash (or, from the air, the crescent loosed) whooshes, the landing booms;
    // on the ground the crescent leaves silently, a breath after the dash's own whoosh
    const sound = data.phase === 'land' ? 'boom' : data.phase === 'bat' ? 'clash' : data.phase === 'dash' || (data.phase === 'cut' && data.air) ? 'shoot' : data.phase === 'cut' ? null : 'draw';
    if (sound) sfx(sound);
  }
  else if (type === 'meteorcast') { if (data.phase === 'release' || data.phase === 'fall' || data.phase === 'shower') sfx(data.phase === 'fall' ? 'shoot' : 'boom'); }
  else if (type === 'rite') {
    // the rites' beats: the decree, the cleave's blow and its gorge, the eruption and the sword landing boom
    const sound = { release: 'boom', strike: 'shoot', wave: 'boom', erupt: 'boom', fall: 'shoot', land: 'boom', raise: 'draw' }[data.phase];
    if (sound) sfx(sound);
    if (data.phase === 'release' || data.phase === 'wave' || data.phase === 'land') feel.feedback('large', { stop: false });
  }
  else if (type === 'skillburst') sfx(data.r >= 4 ? 'boom' : 'hit');
  else if (type === 'skillstruck' && data.look === 'still') holdStill(data.id === 'ex_stillworld' ? 3 : 1.6);
  else if (type === 'hit') {
    if (data.object === 'mercenary') sfx(data.weak ? 'weak_hit' : data.resisted ? 'resist_hit' : 'clash');
    else if (data.object === 'soldier') sfx('clash');
    else sfx(hitSound);
  }
  else if (type === 'drink' && data.filled) setTimeout(() => sfx('drink'), 1050); // after the flask is filled
  else if (type === 'eat' || type === 'drink' || type === 'hurt' || type === 'break') sfx(type);
  else if (type === 'enemygone') sfx('gone');
  else if (type === 'bossrally') sfx('roar'); // a great creature reaches a gate of its health
  else if (type === 'windup' && data.look !== 'roar' && Math.hypot(data.x - p.x, data.z - p.z) < 40) sfx('draw'); // it rears up to slam
  else if (type === 'spit') sfx('pick');
  else if (type === 'bolt' && Math.hypot(data.x - p.x, data.z - p.z) < 45) sfx('pick'); // a tower looses
  else if (type === 'arrow' && Math.hypot(data.x - p.x, data.z - p.z) < 14) sfx('pick'); // an archer on the wall
  else if (type === 'cannon') {
    // a tower cannon fires: a flash at the muzzle and a cloud of smoke rolling out the way it points
    const fx = Math.sin(data.yaw), fz = Math.cos(data.yaw);
    sparks.burst(data.x + fx * 0.5, data.y, data.z + fz * 0.5, 0xffb347, 8, 2.4);
    for (let k = 0; k < 10; k++) {
      sparks.one('swirl', data.x + fx * 0.6, data.y + Math.random() * 0.2, data.z + fz * 0.6, k % 3 ? 0xcfcac2 : 0x9a958d, {
        vx: fx * (1.2 + Math.random() * 1.6) + (Math.random() - 0.5), vy: 0.4 + Math.random() * 0.9, vz: fz * (1.2 + Math.random() * 1.6) + (Math.random() - 0.5),
        life: 1.2 + Math.random() * 0.8, size: 0.45 + Math.random() * 0.35, spin: 1.5,
      });
    }
    if (Math.hypot(data.x - p.x, data.z - p.z) < 70) sfx('boom');
  } else if (type === 'blast') {
    // a cannon ball lands: earth and sparks thrown up, and a puff of smoke
    particles.burst(data.x, data.y + 0.2, data.z, 0x7a5c40, 12);
    sparks.burst(data.x, data.y + 0.5, data.z, 0xff9a3a, 12, 4);
    sparks.rise(data.x, data.y + 0.3, data.z, 0xb8b2a8, 8, 0.8, 1.6);
    if (Math.hypot(data.x - p.x, data.z - p.z) < 50) sfx('break');
  } else if (type === 'tremor') {
    // A tremor holds the shake up to its level (feel.raiseTrauma). The world's own (a giant's stride,
    // rampage or blow, a creature's slam, the world crumbling) is felt through the ground, so not in the
    // air, and a stride stays in the small tier: it must never outweigh the player's own blows. The
    // player's own (a skill landing, Hero Descent, a soaring slam, a crater) is felt in the air as well.
    const intensity = Math.max(0.1, Math.min(1, data.intensity ?? data.strength ?? 0.5));
    const crumbling = data.source === undefined && data.daysLeft !== undefined;
    const fromWorld = crumbling || ['giant', 'giant_rampage', 'giant_attack', 'slam'].includes(data.source);
    if (!fromWorld || (!data.airborne && !game.inAir)) {
      const level = data.source === 'giant' ? 0.06 + intensity * 0.14
        : data.source === 'giant_rampage' ? 0.1 + intensity * 0.1
        : data.source === 'giant_attack' ? 0.3 + intensity * 0.4
        : data.source === 'slam' ? 0.2 + intensity * 0.3
        : crumbling ? 0.2 + intensity * 0.4
        : 0.2 + intensity * 0.6;
      feel.raiseTrauma(level);
    }
    if (data.source === 'giant' && data.wet) {
      // a stride through a river or the shallows: water thrown up round its legs
      particles.burst(data.x, data.surface + 0.1, data.z, 0xcfeaff, 12);
      sparks.rise(data.x, data.surface + 0.1, data.z, 0xe8f6ff, 6, 0.5, 1.2);
      sfx('splash');
    } else if (data.source === 'giant') {
      const gy = (data.y ?? game.ground(data.x, data.z)) + 0.15;
      particles.burst(data.x, gy, data.z, 0x8f633f, 6);
      sparks.rise(data.x, gy, data.z, 0xc9beae, 4, 0.4, 1.0);
      sfx('stomp');
    } else if (data.source === 'giant_rampage') {
      // a bank or hillside broken down in front of a giant on the rampage
      particles.burst(data.x, data.y + 0.3, data.z, 0x7a5c40, 12);
      sparks.rise(data.x, data.y + 0.3, data.z, 0xb8b2a8, 6, 0.7, 1.5);
      sfx('break');
    } else if (data.source === 'giant_attack') {
      const gy = (data.y ?? game.ground(data.x, data.z)) + 0.2;
      particles.burst(data.x, gy, data.z, 0x7a5c40, 14);
      sparks.burst(data.x, gy + 0.2, data.z, 0x9a9fa6, 8, 3.2);
      sparks.rise(data.x, gy + 0.2, data.z, 0xb8b2a8, 6, 0.7, 1.5);
      sfx('giant_slam');
    } else if (data.source === 'soar_impact') {
      const gy = (data.y ?? game.ground(data.x, data.z)) + 0.15;
      const chipHex = data.wet ? 0xcfeaff : data.fire ? 0xff7b29 : 0x7a5c40;
      const sparkHex = data.wet ? 0x8be8ff : data.fire ? 0xffc857 : 0xfff0b0;
      particles.burst(data.x, gy, data.z, chipHex, data.phase === 'land' ? 22 : 14);
      sparks.burst(data.x, gy + 0.25, data.z, sparkHex, data.phase === 'land' ? 16 : 10, 4.2);
      sparks.rise(data.x, gy + 0.2, data.z, sparkHex, 10, (data.radius ?? 3) * 0.55, 2.0);
      sfx('soar_slam');
    } else if (data.source === 'sonic_boom') {
      sfx('sonic_boom');
    } else {
      sfx('rumble');
    }
  } else if (type === 'soardive') {
    sfx('sonic_boom'); // the sky dive begins
  } else if (type === 'sonicboom') {
    skillFx.event('sonicboom', { ...data, heading: playerModel.facing }); // a Double Burst's Mach discs face the line of flight
    if (data.zoomForward) sonicZoomTime = SONIC_ZOOM_DURATION;
  } else if (type === 'softland') {
    sparks.burst(data.x, data.y + 0.15, data.z, data.wet ? 0x8be8ff : data.fire ? 0xffc857 : 0xe8e0d0, 8, 2.0);
    sfx(data.wet ? 'splash' : 'step');
  } else if (type === 'dive' || type === 'surface') {
    sfx('splash');
    particles.burst(p.x, game.waterAt(p.x, p.z) + 0.1, p.z, 0xcfeaff, 10);
  }
  else if (type === 'record') {
    if (data.key.startsWith('craft:')) sfx('craft');
    else if (data.key.startsWith('place:') || data.key === 'plant') sfx('place');
    if (game.goals.index !== goalSeen) {
      goalSeen = game.goals.index;
      sfx('goal');
      sparks.rise(p.x, p.y + 0.2, p.z, 0x8be06a, 12);
    }
    // the moments worth a flourish
    const milestone = eventFor(data.key, game);
    if (milestone) logEvent(milestone.type, milestone.detail, currentSlot());
    if (data.key === 'hoard') sparks.rise(p.x, p.y + 0.2, p.z, 0xffd24a, 18, 1);
    else if (data.key === 'keeper:found') sparks.rise(p.x, p.y + 0.2, p.z, 0xff6a8a, 14, 0.9);
    else if (data.key === 'keeper:restore') {
      for (const hex of [0xffd24a, 0xffffff, 0xff8a3a]) sparks.rise(p.x, p.y + 0.3, p.z, hex, 20, 1.6, 3.5);
    } else if (data.key === 'sleep') sparks.rise(p.x, p.y + 0.3, p.z, 0xbfe6f5, 8, 0.5);
  } else if (type === 'newday') sfx('morning');
  else if (type === 'marker') sparks.rise(data.x, game.ground(data.x, data.z) + 0.5, data.z, new THREE.Color(data.color).getHex(), 16, 0.5, 2); // reached: its beam goes out in a puff
  else if (type === 'charm') sparks.rise(data.x, game.ground(data.x, data.z) + 0.5, data.z, 0xff8ab0, data.born ? 14 : 7, 0.4, 1.6);
  else if (type === 'swing') {
    swingEventFired = true;
    playerModel.startSwing();
    firstPersonItem.startSwing(pendingSwingKind ?? resolveSwingKind(false), game.swingTime);
    playerModel.facing = Math.atan2(data.x + 0.5 - p.x, data.z + 0.5 - p.z);
  } else if (type === 'open') panels.show(data.what === 'chest' ? data : null, data.what === 'craft' ? 'craft' : null, data.campfire);
  if (type === 'eat') {
    playerModel.startEat(data.id);
    // crumbs in the food's own colour, one puff per bite
    const colors = itemModels.get(data.id).col;
    const color = new THREE.Color().fromArray(colors, 3 * Math.floor(colors.length / 6)).getHex();
    for (const delay of [250, 480, 710, 940]) {
      setTimeout(() => {
        const a = playerModel.group.rotation.y;
        particles.burst(p.x + Math.sin(a) * 0.3, p.y + 1.0, p.z + Math.cos(a) * 0.3, color, 3);
      }, delay);
    }
  }
  if (type === 'water') {
    // watering: turn to the soil and tip the can over it; the frame loop lets the water run
    playerModel.facing = Math.atan2(data.x + 0.5 - p.x, data.z + 0.5 - p.z);
    playerModel.startPour(data.item);
    firstPersonItem.startWaterWork('pour', POUR_TIME);
    pourOnto = { x: data.x + 0.5, z: data.z + 0.5, y: game.baseAt(data.x, data.z) };
    sfx('pour');
  }
  if (type === 'fill' || (type === 'drink' && data.filled)) {
    // filling the can or the flask: kneel at the water and dip it in; the frame loop does the bubbles
    const item = type === 'fill' ? data.item : (data.flaskItem || 'flask');
    if (data.x !== undefined) playerModel.facing = Math.atan2(data.x + 0.5 - p.x, data.z + 0.5 - p.z);
    playerModel.startFill(item);
    if (game.held?.id === item) firstPersonItem.startWaterWork('fill', ITEMS[item]?.flask ? FLASK_FILL_TIME : FILL_TIME);
    fillFrom = data.x !== undefined ? { x: data.x, z: data.z, y: game.gen.tile(data.x, data.z).h } : null;
  }
  if (type === 'drink' && !data.filled) {
    playerModel.startDrink(data.source, data.flaskItem);
    // turn to face the water before kneeling
    if (data.source === 'pond' && data.x !== undefined) playerModel.facing = Math.atan2(data.x + 0.5 - p.x, data.z + 0.5 - p.z);
    // water drops: at the mouth for a flask, splashing up from the pond otherwise
    for (const delay of [250, 480, 710, 940]) {
      setTimeout(() => {
        const a = playerModel.group.rotation.y, reach = data.source === 'pond' ? 0.6 : 0.3;
        particles.burst(p.x + Math.sin(a) * reach, p.y + (data.source === 'pond' ? 0.4 : 1.0), p.z + Math.cos(a) * reach, 0x6fc3e8, 3);
      }, delay);
    }
  }
  if (type === 'ride') {
    sfx('place');
    hud.refresh();
  }
  // the tank's gun: a flash and smoke at the muzzle and a kick to the view; then where the shell
  // lands, a burst of earth, smoke and fire, felt the nearer it is
  if (type === 'tankfire') {
    sfx('cannon');
    particles.burst(data.x, data.y, data.z, 0x77726a, 10);
    sparks.burst(data.x, data.y, data.z, 0xffc04a, 12, 3);
    feel.addTrauma(0.35); // the gun's kick, no freeze
  } else if (type === 'shellburst') {
    const away = Math.hypot(data.x - p.x, data.z - p.z);
    if (away < 90) sfx('boom');
    particles.burst(data.x, data.y + 0.3, data.z, 0x6b5a45, 30);
    particles.burst(data.x, data.y + 0.8, data.z, 0x3a3632, 18);
    sparks.burst(data.x, data.y + 0.5, data.z, 0xffa53a, 26, 5);
    if (!game.inAir) feel.addTrauma(0.7 - away * 0.012); // nearer, harder; past about 60 tiles, not felt
  } else if (type === 'shellsplash') {
    sfx('splash');
    particles.burst(data.x, game.waterAt(data.x, data.z) + 0.1, data.z, data.lava ? 0xff7a2a : 0xcfeaff, 16);
  } else if (type === 'crash') {
    // a vehicle comes down off an edge: dust, a thump, and a jolt to the view if it was a long way
    sfx(data.hard ? 'break' : 'thunk');
    particles.burst(data.x, data.y + 0.2, data.z, 0x8a7a62, data.hard ? 24 : 10);
    if (data.hard) feel.addTrauma(Math.min(0.7, 0.2 + data.drop * 0.02));
  }
  if (type === 'vehicle' || type === 'vehiclehit') hud.refresh(); // its meters move at once
  if (type === 'wanted') {
    if (data.heat === 0 && data.bounty === 0 && (data.why === 'paid' || data.why === 'fine' || data.why === 'calm')) sfx('bounty_clear');
    hud.refresh(); // a settlement's wanted stars rise or fall
  }
  if (type === 'bounty') {
    consoleAnnouncer.push(buildBountyAnnouncement({
      level: data.level,
      tierMeta: game.law?.tierMeta,
      place: data.place,
      why: data.why,
    }));
    hud.refresh();
  }
  if (type === 'hunter') {
    if (data.state === 'dispatched' && data.hunter?.pinnedSite !== 'colosseum') {
      consoleAnnouncer.push(buildHunterArrivalAnnouncement(data.hunter));
    } else if (data.state === 'spotted') {
      sfx('spotted');
    } else if (data.state === 'retracked') {
      sfx('chase_beat');
    } else if (data.state === 'called_off') {
      sfx('bounty_clear');
    }
    hud.refresh();
  }
  if (type === 'colosseum') {
    if (data.state === 'called') sfx('chase_beat');
    else if (data.state === 'begun') sfx('spotted');
    else if (data.state === 'won') {
      sfx('bounty_clear');
      sparks.rise(p.x, p.y + 0.3, p.z, 0xf2c94c, 28, 0.9, 3.2);
    }
    hud.refresh();
  }
  if (type === 'hunter_skill') {
    const sk = data.skill;
    if (sk?.sfx) sfx(sk.sfx);
    sparks.burst(data.x, (data.y ?? p.y) + 1.0, data.z, sk?.color ?? 0xff7a3a, 16, 3.6);
    sparks.rise(data.x, (data.y ?? p.y) + 0.4, data.z, sk?.color ?? 0xf2c94c, 10, 0.8, 2.2);
  }
  if (type === 'pardon_city') {
    sfx('bounty_clear');
    sparks.rise(p.x, p.y + 0.2, p.z, 0x5ce1e6, 26, 0.9, 3.0);
    sparks.rise(p.x, p.y + 0.4, p.z, 0xf2c94c, 18, 0.8, 2.6);
    hud.herald('Exile Pardon Sealed — City of Velaris');
    hud.refresh();
  }
  if (type === 'title') {
    hud.refresh();
  }
  if (PROGRESS_SYNC_EVENTS.has(type)) {
    scheduleProgressSave(type);
  }
  if (type === 'hurt') {
    // The red vignette pulses at most once every HURT_FLASH_GAP seconds: boiling sea, lava and blows
    // landing together once flashed it more than three times a second (WCAG 2.3.1).
    const now = performance.now();
    if (now - hurtFlashAt >= HURT_FLASH_GAP * 1000) {
      hurtFlashAt = now;
      const flash = $('hurt');
      flash.style.transition = 'none';
      flash.style.opacity = settings.reduceFlash ? 0.22 : 0.55; // reduce flashing: a faint red tint instead
      requestAnimationFrame(() => requestAnimationFrame(() => {
        flash.style.transition = 'opacity 0.5s ease';
        flash.style.opacity = 0;
      }));
    }
    playerModel.flash();
    particles.burst(p.x, p.y + 0.9, p.z, 0xe8303f, 14);
    sparks.burst(p.x, p.y + 1, p.z, 0xff5a5a, 10);
    // a blow taken shakes the view (the medium tier); a great creature's blow also stops time for a
    // moment; harm with no blow behind it (a boiling sea, the cold) only nudges it
    const from = data?.from, giant = !!from && isGreat(ENEMY_KINDS[from.kind]?.tier);
    if (giant) feel.feedback('large');
    else if (from) feel.feedback('medium', { stop: false });
    else feel.feedback('small');
    hud.refresh();
  } else if (type === 'enemygone') {
    const y = game.ground(data.x, data.z) + 0.4, kind = ENEMY_KINDS[data.kind];
    // a puff of soot, and sparks in the creature's own colour; a great creature slain goes out in a
    // far bigger burst, with the large tier's shake and hit-stop
    const great = !!data.slain && isGreat(kind?.tier);
    particles.burst(data.x, y, data.z, 0x2a2f36, great ? 36 : 12);
    sparks.rise(data.x, y, data.z, kind?.tint ?? 0xb08cff, great ? 30 : 9, great ? 1.6 : 0.4, great ? 3.2 : 1.8);
    if (great) feedback('large', { x: data.x, y: y + 1.2, z: data.z }, kind?.tint ?? 0xfff6e3);
  }
  if (type === 'newday' && data.skipped) {
    // Sleeping or fainting jumps the clock: cover the jump with a quick fade from black.
    const fade = $('fade');
    fade.style.transition = 'none';
    fade.style.opacity = 1;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      fade.style.transition = 'opacity 1.6s ease';
      fade.style.opacity = 0;
    }));
  }
  if (type === 'survey') bigmap.show(data);
  // a job clicked in the list or in a window: the world map opens on where it sends the player, and a
  // job in hand is followed there, with a beam in the world and a pip on the compass
  if (type === 'showguide') {
    const q = data.quest;
    const isBreakout = q?.id === BREAKOUT_GUIDE_ID && !!(game.disasters?.coming || game.disasters?.current);
    const isWorldStory = q?.id === WORLD_STORY_GUIDE_ID && !!game.worldStory?.trackedQuest?.();
    const follow = data.follow && (game.quests.active.has(q?.id) || isBreakout || isWorldStory);
    bigmap.show(follow ? game.guide.follow(q) : whereTo(game, q));
  }
  if (type === 'guide' || type === 'questlines' || type === 'worldstory') {
    hud.refresh();
    if ((type === 'questlines' || type === 'worldstory') && chronicle.open) chronicle.render();
  }
  if (type === 'openpaths') {
    chronicle.show('paths');
    sfx('ui');
  }
  if (type === 'openpardon') {
    openVelarisQuest(game, null, () => hud.refresh());
    sfx('ui');
  }
  if (type === 'openworldstory') {
    chronicle.show('worldstory');
    sfx('ui');
  }
  if (type === 'openworldlore') {
    chronicle.chapterSelection.world = `region:${data.region}`;
    chronicle.show('world');
    chronicle.root.querySelector('.chronicle-reader')?.scrollIntoView({ block: 'start' });
    sfx('ui');
  }
  if (type === 'openjobs') {
    openJobs(game); // All jobs, over the job list
    sfx('ui');
  }
  if (type === 'openquestdetail') {
    if (openQuestDetail(game, data?.key)) sfx('ui');
  }
  if (type === 'openbounty') {
    openBounty(game, () => hud.refresh());
    sfx('ui');
  }
  if (type === 'restored') {
    game.toast(RESTORATION);
    bigmap.show();
  }
  if (type === 'camptravel') {
    view.reset();
    keep();
  }
  if (type === 'faint') {
    view.reset();
    // fainting moves you, so it is spelled out in a notice that has to be dismissed
    setTimeout(() => ask({
      title: 'You fainted',
      text: `You were hurt too badly to go on, and woke the next morning at ${data.wake}.` + (data.dropped ? ` Your pack${data.piece ? `, with your ${data.piece} in it,` : ''} is where you fell: the red dot on the map.` : '') + ' Hunger and thirst alone never do this.',
      yes: 'Get up',
    }), 900);
  }
  if (type === 'raid' || type === 'disaster' || type === 'worldcrumble' || type === 'command') hud.refresh();
  if (type === 'worldcrumble' && data.daysLeft === 3) crumbleCutscene.play();
  // (a tremor's shake is the trauma raised above; nothing kicks the follow point any more)
  if (type === 'gameover') {
    sfx('collapse');
    crumbleCutscene.stop();
    hud.refresh();
    setPaused(true);
    ask({
      title: 'Game Over — The World Crumbled',
      text: `You failed to prevent ${data.breaks ?? 20} creature raid breaks. After 3 days of chaos with all creatures broken loose, the world crumbled on Day ${data.day ?? game.day}.`,
      yes: 'Return to Menu',
    });
  }
  if (type === 'faint') logEvent('fainted', { day: game.day, level: game.progress.level }, currentSlot());
  if (type === 'inv' || type === 'goal' || type === 'newday' || type === 'faint') {
    hud.refresh();
    panels.render();
  }
});

// ---------- menu ----------
let goalSeen = game.goals.index; // to chime when a goal is completed
let hitSound = 'pick';
let paused = true;
let pendingSwingKind = null;
let swingEventFired = false;
const menu = $('menu');
const creator = new Creator(); // the one character creator, shared by the new-game screen and the pause menu

/**
 * Toggles gameplay pause state and optionally displays the Pause Menu overlay (`#menu`).
 *
 * How: Sets `paused = v`, shows `#menu` only when `v && showMenu`, and runs pause-menu setup
 * (creator mount + save flush) only when the pause menu itself opens.
 * Why: Cinematic overlays like the Opening Scene need simulation paused without flashing the
 * Pause Menu (`Resume / Worlds`) behind the live 3D world.
 * Benefits:
 * - Keeps the Opening Scene framed strictly over the live 3D Emberglade world.
 * - Preserves normal `Esc` pause-menu behavior and autosave flushing everywhere else.
 *
 * @param {boolean} v - Whether gameplay simulation should pause.
 * @param {{ showMenu?: boolean }} [opts] - Controls whether `#menu` opens when pausing.
 * @returns {void}
 */
function setPaused(v, { showMenu = true } = {}) {
  paused = v;
  const openMenu = !!(v && showMenu);
  menu.classList.toggle('hidden', !openMenu);
  if (openMenu) {
    $('btn-play').textContent = 'Resume';
    $('menu-sub').textContent = `Paused on day ${game.day}. Your world is saved.`;
    creator.mount($('creator-host'), { character: game.character, wardrobe: game.wardrobe, applyOutfit: (id) => game.applyOutfit(id), onChange: applyLook });
    keep();
    flushCloudSync();
  } else if (!v) {
    creator.close(); // a design tried on but not applied is taken off again
    // the world map is made ready a few seconds into play, once the land round the player is built,
    // so it opens finished the first time
    setTimeout(() => bigmap.warm(), 4000);
  }
}
// The settings can also be opened from the title screen, where there is no game to resume:
// the same menu, with only its Settings and Controls tabs.
let fromTitle = false;
function showSettings(on) {
  fromTitle = on;
  menu.classList.toggle('from-title', on);
  menu.classList.toggle('hidden', !on);
  if (on) {
    front.hide();
    $('btn-play').textContent = 'Back';
    $('menu-sub').textContent = 'A cozy voxel survival game';
    menuTabs.show('settings');
  } else {
    menuTabs.show('worlds');
    view.reset();
    front.show('title');
  }
}
// Esc, or B on a gamepad, with no panel open: one step back out of whatever menu is showing.
function menuBack() {
  if (front.open) front.back();
  else if (fromTitle) showSettings(false);
  else setPaused(!paused);
}
// The character's look was changed: wear it, and keep it as the look new characters start from.
function applyLook() {
  const shown = effectiveLook();
  playerModel.applyLook(shown);
  firstPersonItem.setLook(shown);
  drawFace(shown);
  settings.look = { ...look, outfit: null }; // a crafted design belongs to its world, not to the next new character
  saveSettings();
  keep();
}
let hasPlayed = false;
let discardOnExit = false;

/**
 * Prepares the session for reload or world-switch by persisting active gameplay progress only
 * when the player has actually played (never while sitting unplayed on the FrontDoor).
 *
 * How: Checks `!discard && hasPlayed` before calling `keep()` and `flushCloudSync()`, then sets
 * `discardOnExit = true` so subsequent unload hooks do not double-write.
 * Why: Prevents a stale local world loaded as the FrontDoor backdrop (e.g. Level 31) from being
 * stamped with `Date.now()` before cloud sync or login completes.
 * Benefits:
 * - Eliminates false "local is newer" timestamps that could overwrite higher-level server saves.
 *
 * @param {boolean} discard - When true, skips saving the current world before reload.
 */
const beforeLeave = (discard) => {
  if (!discard && hasPlayed) {
    keep();
    flushCloudSync();
  }
  discardOnExit = true;
};
$('btn-play').addEventListener('click', () => (fromTitle ? showSettings(false) : setPaused(false)));
$('btn-title').addEventListener('click', () => {
  if (hasPlayed) {
    keep();
    flushCloudSync();
  }
  creator.close();
  menu.classList.add('hidden');
  view.reset();
  front.show('title');
});
addEventListener('pointerdown', unlockAudio, true);
addEventListener('keydown', unlockAudio, true);
const menuTabs = buildMenu(game, {
  beforeLeave,
  save: keep,
  onGraphics: () => {
    quality.setPreset(settings.graphics); // a quality just chosen is tried at its full level first
    applyGraphics();
  },
  onFullscreen: toggleFullscreen,
});
const openingCutscene = new OpeningCutscene({
  playSfx: (name) => sfx(name),
  onCamera: (yawDelta) => { yawGoal += yawDelta; },
  onEnd: () => {
    game.story?.markIntroSeen?.();
    if (hasWorld) keep();
    setPaused(false);
    hud.refresh();
  },
});

/**
 * Enters active gameplay, playing the one-time interactive Opening Scene on brand-new worlds
 * before handing full control to the player.
 *
 * How: Checks `shouldPlayOpening(game, { arenaMode })`. When true, keeps simulation paused while
 * `openingCutscene.play(game)` runs and unpauses cleanly on finish/skip; otherwise unpauses at once.
 * Why: Connects every new character to Emberglade's world arrival without interrupting returning saves.
 * Benefits:
 * - Single shared entry path for both immediate new-world launch and FrontDoor Continue.
 *
 * @returns {void}
 */
function beginGameplay() {
  hasPlayed = true;
  front.hide();
  if (!fallowdalePreview && shouldPlayOpening(game, { arenaMode })) {
    setPaused(true, { showMenu: false });
    openingCutscene.play(game);
  } else {
    setPaused(false);
  }
}

const front = new FrontDoor({
  game, hasWorld, creator, beforeLeave,
  onContinue: () => beginGameplay(),
  onSettings: () => showSettings(true),
});
onPress($('btn-pack'), () => {
  if (!paused) panels.toggle();
  sfx('ui');
});
onPress($('btn-leaderboard'), () => {
  if (paused) return;
  leaderboard.toggle();
  sfx('ui');
});
$('btn-view').addEventListener('mousedown', (e) => {
  e.stopPropagation();
  if (!paused) view.toggle();
  sfx('ui');
});
$('btn-full').addEventListener('mousedown', (e) => {
  e.stopPropagation();
  toggleFullscreen();
});
// the quick Auto Eat / Drink button doubles as a clickable survival trigger
$('hungry').addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  if (!paused) tendNeed(e.currentTarget.dataset.need || undefined);
});
$('btn-pause').addEventListener('mousedown', (e) => {
  e.stopPropagation();
  setPaused(true);
});
// Dev server only: links to the combat arena and the bestiary page, beside the clock. The arena opens in its
// own tab so this world is left as it is; from inside the arena (which saves nothing) it leaves in place.
if (import.meta.env.DEV) {
  const devLink = (tip, href, icon, newTab) => {
    const a = document.createElement('a');
    a.className = 'dev-link';
    a.href = href;
    a.dataset.tip = tip;
    a.setAttribute('aria-label', tip);
    if (newTab) Object.assign(a, { target: '_blank', rel: 'noopener' });
    a.innerHTML = icon;
    a.addEventListener('mousedown', (e) => e.stopPropagation()); // not a swing or a click into the world
    $('btn-pause').before(a);
  };
  const swords = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4l11 11M13 17l4-4M16 16l3 3M20 4L9 15M7 13l4 4M8 16l-3 3"/></svg>';
  const paw = '<svg class="solid" viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="16" rx="5" ry="4"/><circle cx="5.5" cy="10" r="2.2"/><circle cx="9.5" cy="6" r="2.2"/><circle cx="14.5" cy="6" r="2.2"/><circle cx="18.5" cy="10" r="2.2"/></svg>';
  devLink(arenaMode ? 'Leave the combat arena' : 'Combat arena (dev)', arenaMode ? '/' : '/?arena', swords, !arenaMode);
  devLink('Creatures (dev)', '/creatures.html', paw, true);
}
// A world just made or just chosen starts playing at once; otherwise the game opens on its front door.
if (hasWorld && (setup || quickPlay || takeAutoplay())) {
  beginGameplay();
  // no playing without an account that has given its invite code: back to the front door if not
  // (the dev arena is a test bench, not play, and skips it)
  if (cloud.enabled && !arenaMode && !fallowdalePreview) {
    cloudReady.then(() => {
      if (cloud.account && cloud.invited) return;
      openingCutscene.stop();
      setPaused(true);
      front.start(cloudReady);
    });
  }
} else {
  front.start(cloudReady);
}

// Keep the Character Sheet's sync pill up to date whenever cloud status changes (without interrupting typing).
{
  const prevCloudChange = cloud.onChange;
  cloud.onChange = () => {
    prevCloudChange();
    if (sheet.open && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName ?? '')) sheet.render();
  };
}

/**
 * Automatically synchronizes all world slots, skill bar layouts, and title arrangements from
 * Supabase when an already-logged-in account opens the game on another device.
 *
 * How: Awaits initial `startCloud()` session adoption, fetches all `public.saves` rows for the
 * signed-in account, silently updates any missing or newer background slots, and reconciles the
 * active slot via `planSlotSync()`. When still on the FrontDoor, reloads cleanly into newer DB
 * state; when already playing on the same world, applies skill bar & title arrangements live.
 * Why: Logging in on Device B already reconciles via `FrontDoor.reconcile()`, but returning
 * sessions that stayed logged in previously never pulled newer changes made on Device A.
 * Benefits:
 * - Seamless cross-device auto-sync both on fresh login AND on returning signed-in visits.
 * - Never triggers a reload loop (local `savedAt` is stamped to match `cloudTimestamp`).
 */
cloudReady.then(async () => {
  // When FrontDoor is open, front.start(cloudReady) already runs full startup reconciliation.
  if (!cloud.enabled || !cloud.account || !cloud.invited || cloud.hold || front.open) return;
  const owner = saveOwner();
  if (owner && owner !== cloud.userId) {
    cloud.hold = true;
    return;
  }
  if (!owner && cloud.userId) setSaveOwner(cloud.userId);
  const rows = await fetchAllWorlds();
  if (!rows.length) return;
  const activeSlot = currentSlot();
  const bySlot = new Map(rows.map((r) => [r.slot, r]));

  for (let s = 1; s <= SLOTS; s++) {
    if (s === activeSlot) continue;
    const cloudRow = bySlot.get(s) ?? null;
    const plan = planSlotSync({ localSave: loadSave(s), cloudRow });
    if (plan.action === 'pull' && cloudRow?.data) {
      writeRaw(cloudRow.data, s, cloudTimestamp(cloudRow));
    }
  }

  const activeCloud = bySlot.get(activeSlot) ?? null;
  const activeLocal = hasWorld ? loadSave(activeSlot) : null;
  const activePlan = planSlotSync({ localSave: activeLocal, cloudRow: activeCloud });

  if (activePlan.action === 'pull' && activeCloud?.data) {
    const remoteTs = cloudTimestamp(activeCloud);
    // Already playing on the same world: apply skill bar, title arrangements & preferences live
    const prefsChanged = applyPreferences(activeCloud.data, settings, saveSettings);
    const { changed } = applySyncedArrangements(game, activeCloud.data);
    if (changed || prefsChanged) {
      if (prefsChanged) labelHotbar();
      if (hasWorld && !arenaMode) writeSave(game, activeSlot, remoteTs);
      hud.refresh();
      if (sheet.open) sheet.render();
      game.toast('Synced skill slots & titles from cloud');
    }
    return;
  }

  if (activePlan.action === 'conflict') {
    // Protect higher-progress or different-seed cloud saves from silent auto-push during live play
    cloud.hold = true;
    return;
  }

  if (activePlan.action === 'push' && hasWorld) {
    syncWorld(game, activeSlot, true);
  }
});

$('btn-new').addEventListener('click', async () => {
  if (!await ask({ title: 'Start this world over?', text: 'Everything in this world will be deleted: your base, items and progress. This cannot be undone.', yes: 'Delete and restart', no: 'Keep my world', danger: true })) return;
  await deleteWorld(currentSlot());
  clearSave();
  discardOnExit = true;
  location.reload();
});
addEventListener('beforeunload', () => {
  if (hasPlayed && !discardOnExit) {
    keep();
    flushCloudSync();
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && hasPlayed && !discardOnExit) {
    keep();
    flushCloudSync();
  }
});
addEventListener('pagehide', () => {
  if (hasPlayed && !discardOnExit) {
    keep();
    flushCloudSync();
  }
});

// ---------- input ----------
const keys = new Set();
const mouse = new THREE.Vector2(0, 0);
let lmb = false;
let clicked = false; // a press not yet handled, so even a very short click counts
let katanaWasDown = false; // the attack input was down last frame (a sheathed charge starts on a fresh press)
// how long a tap has waited out a sword art (-1: none waiting); kept up to USE_BUFFER seconds
const USE_BUFFER = 0.45;
let clickBuffered = -1;
let target = null; // {x, z, reach}

addEventListener('keydown', (e) => {
  const K = settings.keys;
  if (e.code === 'Tab' && bigmap.open && !bigmap.campCard.hidden) return;
  if (e.code === 'Space' && e.target instanceof Element && e.target.closest('.camp-travel, #map-campfires')) return;
  if (!paused && (e.code === 'Tab' || e.code === K.inventory || e.code === K.jump || (e.code === K.descend && (game.soaring || game.swimming || game.waterWalking)))) e.preventDefault();
  if (e.repeat) return;
  if (e.code === 'Escape') {
    const openDlg = document.querySelector('dialog.guild-window[open]');
    if (openDlg) {
      e.preventDefault();
      if (typeof openDlg._closeWindow === 'function') openDlg._closeWindow();
      else {
        openDlg.close();
        openDlg.remove();
      }
      return;
    }
    if (cancelAim()) return;
    if (bigmap.open) bigmap.hide();
    else if (leaderboard.open) leaderboard.hide();
    else if (chronicle.open) chronicle.hide();
    else if (sheet.open) sheet.hide();
    else if (panels.open) panels.hide();
    else menuBack();
    return;
  }
  if (paused) return;
  keys.add(e.code);
  if (e.code === 'KeyV') {
    view.toggle();
    sfx('ui');
  } else if (e.code === K.stance && !e.repeat && game.katana.armed) {
    changeKatanaStance();
  } else if (e.code === K.map) {
    bigmap.toggle();
    sfx('ui');
  } else if (e.code === K.inventory) {
    panels.toggle();
    sfx('ui');
  } else if (e.code === K.rotate) {
    if (game.turnPlacing(playerModel.facing) !== null) sfx('ui');
  } else if (e.code === 'BracketLeft' || e.code === 'BracketRight') {
    // choose the storey to build on: one below or above your own
    game.shiftBuildLevel(e.code === 'BracketRight' ? 1 : -1);
    hud.refresh();
  } else if (e.code === K.sheet) {
    sheet.toggle();
    sfx('ui');
  } else if (e.code === K.journal) {
    if (!isFeatureUnlocked(game, 'journal')) {
      game.toast(FEATURE_UNLOCKS.journal.unlockText);
      return;
    }
    hud.seenChronicle = true;
    chronicle.toggle();
    sfx('ui');
    hud.refresh();
  } else if (e.code === K.jobs) {
    toggleJobs(game);
    sfx('ui');
  } else if (skillSlotFor(e.code, { hotbar: e.altKey || panels.open }) >= 0) {
    if (!isFeatureUnlocked(game, 'skills')) return;
    // a skill's own key, or 1 to 9 with skills on the number keys (unless Alt is held or the pack is open)
    beginAim(skillSlotFor(e.code, { hotbar: e.altKey || panels.open }), null, e.code);
  }
  else if (e.code.startsWith('Digit') && e.code !== 'Digit0') {
    if (e.altKey) e.preventDefault(); // Alt + a number picks the hotbar while skills are on the numbers
    const slot = Number(e.code.slice(5)) - 1;
    // Over an inventory slot in the panel: put that item in this hotbar slot and equip it.
    if (panels.open && panels.hover !== null) game.equip(panels.hover, slot);
    else game.selected = slot;
    hud.refresh();
  } else if (e.code === K.drink) {
    game.drinkWater();
    hud.refresh();
  } else if (e.code === K.eat) {
    game.eatFood();
    hud.refresh();
  } else if (e.code === K.use) {
    if (panels.open) panels.hide();
    else interact();
  } else if (e.code === 'Backquote') {
    settings.skillDigits = !settings.skillDigits;
    saveSettings();
    labelHotbar();
    sfx('ui');
    if (sheet.open) sheet.render();
    if (hasWorld) scheduleCloudSync(game, currentSlot());
    game.toast(settings.skillDigits ? 'Skill mode ON: 1\u20139 casts skills \u00b7 Alt + 1\u20139 picks items' : 'Skill mode OFF: letter keys cast skills \u00b7 1\u20139 picks items');
  }
});
addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if (aiming && aiming.code === e.code) releaseAim();
});
addEventListener('blur', () => {
  keys.clear();
  lmb = false;
  game.katana?.setGuard(false);
  drag = null;
  aiming = null;
  pointerPos.active = false;
});
document.addEventListener('mouseleave', () => { pointerPos.active = false; });

// Right or middle button held and dragged turns the camera; a right click without dragging is the item action.
document.addEventListener('pointerlockchange', () => { drag = null; });
addEventListener('mousemove', (e) => {
  // a finger on a button also sends a pretend mouse move; it must not drag the aim under that button
  if (touchMode) return;
  pointerPos.x = e.clientX;
  pointerPos.y = e.clientY;
  pointerPos.active = true;
  if (view.active) {
    if (document.pointerLockElement === canvas) {
      if (drag && !drag.moved) {
        drag.x += e.movementX;
        drag.y += e.movementY;
        drag.moved = Math.hypot(drag.x, drag.y) >= 5;
      }
      fpYaw -= e.movementX * 0.0025;
      fpPitch = Math.max(-1.48, Math.min(1.48, fpPitch + e.movementY * 0.0025));
    } else if (drag) {
      // the browser would not capture the pointer: a held drag looks about instead
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 5) return;
      drag.moved = true;
      drag.x = e.clientX;
      drag.y = e.clientY;
      fpYaw -= dx * 0.005;
      fpPitch = Math.max(-1.48, Math.min(1.48, fpPitch + dy * 0.005));
    }
    return;
  }
  mouse.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) < 5) return;
  drag.moved = true;
  drag.x = e.clientX;
  drag.y = e.clientY;
  yawGoal -= dx * 0.006;
  tiltView(dy * 0.005);
});
canvas.addEventListener('mousedown', (e) => {
  if (paused || panels.open) return;
  // the right button while a skill is held ready puts it away, and does nothing else
  if (e.button === 2 && aiming) {
    e.preventDefault();
    cancelAim();
    return;
  }
  if (view.active && e.button === 0 && !drag) view.requestPointerLock();
  mouse.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  if (e.button === 0) lmb = clicked = true;
  else {
    e.preventDefault();
    // with a katana in the middle stance the right button is the guard, held up while it is down
    const guard = e.button === 2 && game.katana.armed && game.katana.spec.guard;
    if (guard) game.katana.setGuard(true);
    const locked = document.pointerLockElement === canvas;
    drag = { button: e.button, x: locked ? 0 : e.clientX, y: locked ? 0 : e.clientY, moved: false, guard };
  }
});
// The hint line with a katana in hand: the stance, and what each button does in it.
function katanaHint(K) {
  const k = game.katana;
  if (!k.armed || touchMode || game.vehicle) return '';
  const change = `Middle-click or ${keyName(K.stance)}: change stance`;
  if (k.stance === 'middle') return `Middle stance · Click: cut, cut, thrust · Hold right button: guard · ${change}`;
  if (k.stance === 'high') return `High stance · Click: cleave, rising cut · No guard · ${change}`;
  return `Sheathed stance · Hold click, then release: dash cut · Click again fast: snap · ${change}`;
}
// A katana's stance: the middle mouse button (a click, not a drag) or the stance key moves to the next.
function changeKatanaStance() {
  if (!game.katana.armed || game.vehicle) return;
  game.katana.cycle();
  hud.refresh();
}
addEventListener('mouseup', (e) => {
  if (e.button === 0) lmb = false;
  if (!drag || e.button !== drag.button) return;
  if (drag.guard) game.katana.setGuard(false);
  const wasClick = !drag.moved && drag.button === 2 && !drag.guard && !drag.placed;
  const stanceClick = !drag.moved && drag.button === 1;
  drag = null;
  if (stanceClick && !paused && !panels.open) changeKatanaStance();
  if (!wasClick || paused || panels.open) return;
  secondaryAction();
});
let placeNote = 0; // seconds until the next "why it will not go there" message may show
// Aimed at a tile under the rock the player stands on: taking apart what stands there is refused,
// so say why instead of doing nothing.
function overNote() {
  if (!target || target.reach || placeNote > 0) return;
  const why = game.reachProblem(target.x, target.z);
  if (why !== 'Too far above you' && why !== 'Too far below you') return;
  placeNote = 1.5;
  game.toast(why);
}
// Is the tile just tapped one the watering can works on: water, or soil whose crop is not ripe?
function canTapTarget() {
  camera.updateMatrixWorld();
  const t = pickTarget();
  if (!t) return false;
  if (game.gen.tile(t.x, t.z).water) return true;
  const obj = t.reach ? aimedObj(t) : null;
  return obj?.t === 'soil' && obj.crop < cropFor(obj).days;
}
function secondaryAction() {
  camera.updateMatrixWorld();
  target = currentTarget();
  // say why a piece will not go where it is aimed, instead of failing silently
  const spot = pieceSpot();
  const problem = !target ? null : spot ? game.placeProblem(spot.x, spot.z, spot.level, spot.faced) : game.placeProblem(target.x, target.z);
  if (problem && placeNote <= 0) {
    placeNote = 1.5;
    game.toast(problem);
  }
  // Jump and place: a block that only the body is in the way of, in a jump, goes down the moment
  // the feet are clear of it (see the frame loop).
  const laid = ITEMS[game.held?.id]?.lay ? target?.block ?? target?.lay : null;
  if (laid && jumping() && game.placeBlockProblem(laid) === 'You are standing there') {
    feetLay = { block: laid, left: FEET_LAY_WAIT };
    return;
  }
  if (spot) game.secondary(spot.x, spot.z, game.inReach(spot.x, spot.z, spot.level), playerModel.facing, null, spot);
  else if (target || !ITEMS[game.held?.id]?.vehicle) game.secondary(target?.x ?? 0, target?.z ?? 0, !!target?.reach, playerModel.facing, target?.block ?? target?.lay ?? null);
  hud.refresh();
}
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('wheel', (e) => {
  if (!paused && !panels.open && !view.active) zoomView(Math.sign(e.deltaY) * 2);
});

// E: do what Use does right now (see useChoice).
function interact() {
  useChoice().run?.();
}

const BODY = 0.3; // about how far a villager's or an animal's side is from its middle

// What Use does right now, as { label, run }: decided in one place, so the word on the Use button
// and in the hint always matches what the key does. Riding, it is about the vehicle. Otherwise a
// usable thing the cursor points at in reach comes first; failing that, of the vehicle, villagers,
// usable things and animals at hand, the one in front of the character (see ui/use-target.js).
function useChoice() {
  if (game.vehicle) return { label: vehicleUseLabel(game), run: () => useVehicle(game) && hud.refresh() };
  const aimed = !autoAiming() && target?.reach ? usableAt(target.x, target.z) : null;
  if (aimed) return objectUse(aimed);
  const options = [];
  const vehicle = game.vehicleNear();
  if (vehicle) options.push({ x: vehicle.x, z: vehicle.z, gap: footprintDistance(vehicle, p.x, p.z), ...vehicleUse(vehicle) });
  const gapTo = (o) => Math.max(0, Math.hypot(o.x - p.x, o.z - p.z) - BODY);
  for (const v of game.villagers.around()) options.push({ x: v.x, z: v.z, gap: gapTo(v), ...villagerUse(v) });
  const px = Math.floor(p.x), pz = Math.floor(p.z);
  for (let z = pz - 3; z <= pz + 3; z++) {
    for (let x = px - 3; x <= px + 3; x++) {
      const thing = Math.hypot(x + 0.5 - p.x, z + 0.5 - p.z) < 2.6 && usableAt(x, z);
      if (thing) options.push(objectUse(thing));
    }
  }
  for (const a of game.wildlife.around(1.6)) options.push({ x: a.x, z: a.z, gap: gapTo(a), label: 'Tend', run: () => game.wildlife.handle(a) });
  return inFront(options, p.x, p.z, playerModel.facing) ?? { label: 'Use' };
}

// The usable thing on a tile, on the player's own storey. Nothing under the rock
// the player stands on counts.
function usableAt(x, z) {
  const level = game.levelAt(x, z, false);
  const obj = level === null ? null : game.world.getAt(x, z, level);
  return obj && (usable(obj.t) || (keepsLeftovers(obj) && obj.items.some(Boolean))) ? { x, z, obj, level } : null;
}
function objectUse({ x, z, obj, level }) {
  const ownCamp = obj.t === 'campfire' && game.world.playerCampfireAt(x, z, level);
  return { x: x + 0.5, z: z + 0.5, gap: tileGap(x, z, p.x, p.z), label: ownCamp ? 'Open camp' : objectUseVerb(obj), run: () => game.interact(x, z) };
}

function objectUseVerb(obj) {
  if (obj.t === 'door' || obj.t === 'gate') return obj.open ? 'Close' : 'Open';
  if (obj.t === 'chart_table') return 'Survey';
  if (obj.t === 'seal_stone') return game.twelve.useWord(obj.guardian);
  if (obj.t === 'guild_board') return 'Read the board';
  if (obj.t === 'dungeon_gate') return 'Descend (Floor 1)';
  if (obj.t === 'dungeon_stairs_down') return 'Descend deeper';
  if (obj.t === 'dungeon_stairs_up') return 'Ascend';
  if (obj.t === 'dungeon_exit') return 'Exit to surface';
  if (obj.t === 'dungeon_waystone') return 'Waystone checkpoints';
  if (obj.raised) return 'Take flag';
  if (obj.t === 'fortress_banner') return 'Claim war banner';
  if (obj.t === 'ward_totem') {
    const raidId = game.story?.current?.raidId;
    if (raidId && !game.story.dewhavenRaidsWon.includes(raidId) && game.raids?.current?.storyRaidId !== raidId) {
      return 'Rally Dewhaven raid';
    }
    return 'Inspect ward';
  }
  if (obj.t === 'dewhaven_totem') {
    if (obj.lit || game.story?.totemsLit?.includes(obj.totemId)) return 'Inspect ward';
    const hasTotem = game.inv.count('dewhaven_totem') > 0
      || (game.story?.earnedTotemTotal?.() ?? 0) > (game.story?.totemsLit?.length ?? 0);
    return hasTotem ? 'Place & light totem' : 'Inspect pedestal';
  }
  if (obj.t === 'camp_flag') return 'Take flag';
  if (obj.t === 'arena_gong') return game.colosseum?.bout ? 'Bout in progress' : 'Strike the gong (fight)';
  if (obj.t === 'watcher_cairn') return 'Read chronicle';
  if (obj.t === 'bed') return 'Sleep';
  if (obj.t === 'campfire' || obj.t === 'workbench') return 'Craft';
  if (obj.t === 'lostbag' || keepsLeftovers(obj)) return 'Take';
  if (OBJECTS[obj.t].cache || OBJECTS[obj.t].hoard) return 'Search';
  return 'Open';
}

// One of a castle's garrison while that castle wants you takes your fine; the guild master keeps
// the Adventurers' Guild; an Elder has a story to tell; Hesper has hers; anyone else trades. One you
// struck will not talk yet, and whoever does stops what they are doing while the window is open (see frame()).
function villagerUse(v) {
  if (v.role === 'teacher') {
    const state = teacherDialogState(game, v.teacherOf);
    const label = state.action === 'learn' ? `Learn ${state.step?.title ?? 'Skill'}!`
      : state.action === 'abandon' ? 'Trial in progress'
        : state.action === 'finished' ? 'Seek counsel'
          : `Train with ${v.name}`;
    return {
      label,
      run: () => {
        game.villagers.talking = v;
        game.questlines?.note(`teacher:${v.teacherOf}:met`, 1);
        openTeacher(game, v, () => hud.refresh());
        hud.refresh();
      },
    };
  }
  if (v.role === 'exile_broker') {
    return {
      label: game.law.bountyLevel > 0 ? `Exile Pardon (${game.law.exileRansom}c)` : 'Exile Broker',
      run: () => {
        game.villagers.talking = v;
        game.mercenaries?.revealByStory('npc', 'exile_broker');
        game.questlines?.note('talk:exile_broker', 1);
        openExilePardon(game, v, () => hud.refresh());
        hud.refresh();
      },
    };
  }
  if (v.role === 'exile_questgiver') {
    const ready = game.questlines?.ready('pardon');
    const unlocked = game.questlines?.isUnlocked('pardon');
    return {
      label: ready ? 'Claim Absolution!' : unlocked ? 'Absolution Trials' : 'Mythical Quest (Lv 350+)',
      run: () => {
        game.villagers.talking = v;
        game.questlines?.note('talk:exile_questgiver', 1);
        openVelarisQuest(game, v, () => hud.refresh());
        hud.refresh();
      },
    };
  }
  if (v.role === 'colosseum_master') {
    const busy = !!game.colosseum?.bout;
    return {
      label: busy ? 'Bout in progress' : `Enter ${game.colosseum?.rankName ?? 'Sand'} Bout`,
      run: () => {
        game.colosseum?.strike();
        hud.refresh();
      },
    };
  }
  if (v.role === 'colosseum_challenger') {
    const busy = !!game.colosseum?.bout;
    return {
      label: busy ? 'Bout in progress' : `Challenge ${v.name}`,
      run: () => {
        game.colosseum?.challengeNpc(v);
        hud.refresh();
      },
    };
  }
  if (v.role === 'exile_warden') {
    return {
      label: 'Talk',
      run: () => {
        game.questlines?.note('velaris:voices', 1);
        game.toast(`${v.name}: Welcome to the Great Exile Pardon City of Velaris. Weapons stay sheathed inside these walls — seek Morvain and Arch-Confessor Vaelen in the Grand Cathedral.`);
        hud.refresh();
      },
    };
  }
  if (v.role === 'exile_citizen') {
    return {
      label: 'Talk',
      run: () => {
        game.questlines?.note('velaris:voices', 1);
        game.toast(`${v.name}: ${v.lore || 'Velaris stands as a Neutral Sanctuary for all who seek absolution.'}`);
        hud.refresh();
      },
    };
  }
  const placeKey = v.castle ?? (v.guard ? v.place : null);
  if (placeKey && game.law.heat(placeKey)) return { label: `Pay fine (${game.law.fine(placeKey)})`, run: () => game.law.surrender(v) && hud.refresh() };
  const open = v.role === 'wanderer' ? (said) => openHesper(game, v, said) : v.role === 'guildmaster' ? () => openGuild(game, game.guildPlace(v.id), v) : v.role === 'elder' ? () => openElder(game, v) : () => openTrade(game, v);
  return {
    label: ['guildmaster', 'elder', 'wanderer'].includes(v.role) ? 'Talk' : 'Trade',
    run: () => {
      if (v.angry > 0) return void game.toast(`${v.name} is in no mood to talk after what you did`);
      game.villagers.talking = v;
      if (v.role === 'wanderer' || v.role === 'elder' || v.role === 'guildmaster') {
        game.mercenaries?.revealByStory('npc', v.role === 'wanderer' ? 'hesper' : v.role);
      }
      if (v.place === 'exile:velaris') game.questlines?.note('velaris:voices', 1);
      // speaking to anyone counts toward Hesper's story; Hesper herself answers with her words
      open(game.story.talkedTo(v));
      hud.refresh();
    },
  };
}

// Running gear or plating in hand goes onto a finished vehicle, and armor onto a saddled horse;
// otherwise it is mended with a held repair kit, fuelled from a held canister, given its next part, or boarded.
function vehicleUse(near) {
  if (near.stage === undefined && ITEMS[game.held?.id]?.upgrade) return { label: 'Upgrade', run: () => game.upgradeVehicle(near) && sfx('ui') };
  const { action, label } = game.vehicleAction(near);
  if (action === 'armor') return { label, run: () => game.armorMount(near) && sfx('ui') };
  return {
    label,
    run: () => {
      const stage = near.stage;
      if (!useVehicle(game)) return;
      if (near.stage !== stage) sfx('ui'); // a part went on
      hud.refresh();
    },
  };
}

/**
 * Resolves the contextual Place button label on touch screens, or `null` when the held item has no
 * non-consumable placement/wear/water action so the button hides cleanly.
 *
 * How: Delegates to `placeActionVerb(game, target)` from `ui/touch-actions.js`.
 * Why: Keeps Place hidden while holding weapons, tools without secondary actions, food, or flasks.
 * Benefits: Eliminates dead buttons on the touch pad and frees the slot for Auto Eat / Drink.
 *
 * @returns {string|null} Place button label or `null`.
 */
function placeVerb() {
  return placeActionVerb(game, target);
}

// What the Use button would do right now, for its label on touch screens and the hint.
const useVerb = () => useChoice().label;

// ---------- cursor targeting ----------
const raycaster = new THREE.Raycaster();

// ---------- touch: no cursor, so the game aims for you ----------
// On a touch screen the status line and toasts join the thirst notice just above the hotbar.
{
  const coarse = matchMedia('(pointer: coarse)');
  const status = document.getElementById('status'), toasts = document.getElementById('toasts');
  const homes = [[status, status.parentElement, status.nextSibling], [toasts, toasts.parentElement, toasts.nextSibling]];
  const placeNotices = () => {
    if (coarse.matches) document.getElementById('bottom').prepend(toasts, status);
    else for (const [node, parent, next] of homes) parent.insertBefore(node, next);
  };
  placeNotices();
  coarse.addEventListener?.('change', placeNotices);
}
let touchMode = false; // true once a finger has been used; a real mouse turns it off again
let tapHold = 0; // seconds a tapped tile stays the target before aiming goes back to automatic
const pointerPos = { x: 0, y: 0, active: false };
addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch') {
    touchMode = true;
    hud.touchActive = true;
    pointerPos.active = false;
  } else if (e.pointerType === 'mouse') {
    pointerPos.x = e.clientX;
    pointerPos.y = e.clientY;
    pointerPos.active = true;
  }
}, true);
addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  touchMode = false;
  hud.touchActive = false;
  pointerPos.x = e.clientX;
  pointerPos.y = e.clientY;
  pointerPos.active = true;
}, true);

const USABLE = ['chart_table', 'guild_board', 'dungeon_gate', 'dungeon_stairs_down', 'dungeon_stairs_up', 'dungeon_exit', 'dungeon_waystone', 'fortress_banner', 'ward_totem', 'dewhaven_totem', 'camp_flag', 'arena_gong', 'watcher_cairn', 'ruin_hearth', 'seal_stone', 'bed', 'chest', 'cabinet', 'campfire', 'workbench', 'gate', 'door', 'lostbag'];
const usable = (t) => USABLE.includes(t) || !!OBJECTS[t]?.cache || !!OBJECTS[t]?.hoard;

// The nearest thing within reach, favouring whatever the character is facing. With something to
// build or till in hand it is the clear tile just ahead instead, and with earth or stone the ground
// there; a shovel or a pickaxe digs that ground when nothing nearer is in reach. Seeds and water go
// to the nearest soil.
function autoTarget() {
  const def = ITEMS[game.held?.id];
  const fx = Math.sin(playerModel.facing), fz = Math.cos(playerModel.facing);
  const at = (x, z) => ({ x, z, reach: game.inReach(x, z), px: x + 0.5, pz: z + 0.5 });
  // the ground just ahead, aimed at from above: to lay a block on, or to dig
  const groundAhead = () => {
    // jump and place: in a jump, a block goes under the feet
    if (def?.lay && jumping()) {
      const block = game.feetBlock();
      return { ...at(block.x, block.z), reach: true, block };
    }
    const t = at(Math.floor(p.x + fx * 1.3), Math.floor(p.z + fz * 1.3)), h = game.baseAt(t.x, t.z);
    return { ...t, block: { x: t.x, z: t.z, y: h - BLOCK, face: 'top', ox: t.x, oz: t.z, oy: h } };
  };
  const wantsSoil = def?.plant;
  if (def?.tool === 'can') {
    // the driest crop in reach, or the water to fill the can from (reached from the bank, however deep)
    const aim = canAim(game, playerModel.facing);
    return aim && { ...at(aim.x, aim.z), ...(aim.water ? { reach: true } : null) };
  }
  if (def?.tool === 'bucket') {
    if (def.full) return groundAhead();
    // an empty bucket goes to the nearest water it can be dipped into
    let best = null;
    for (let z = Math.floor(p.z) - 3; z <= Math.floor(p.z) + 3; z++) {
      for (let x = Math.floor(p.x) - 3; x <= Math.floor(p.x) + 3; x++) {
        const d = Math.hypot(x + 0.5 - p.x, z + 0.5 - p.z);
        if (game.waterInReach(x, z) && (!best || d < best.d)) best = { x, z, d };
      }
    }
    return best && { ...at(best.x, best.z), reach: true };
  }
  if (def?.lay) return groundAhead();
  if (def?.vehicle) {
    // a vehicle is big: it goes on the spot in reach, ahead first, where the whole of it fits
    const spots = [];
    const px = Math.floor(p.x), pz = Math.floor(p.z);
    for (let z = pz - 4; z <= pz + 4; z++) {
      for (let x = px - 4; x <= px + 4; x++) {
        const ox = x + 0.5 - p.x, oz = z + 0.5 - p.z, d = Math.hypot(ox, oz) || 0.001;
        if (d > 4.5) continue;
        spots.push({ x, z, score: d + (1 - (ox * fx + oz * fz) / d) * 2 });
      }
    }
    spots.sort((a, b) => a.score - b.score);
    for (const s of spots) if (game.canPlace(s.x, s.z)) return at(s.x, s.z);
    return at(Math.floor(p.x + fx * 1.3), Math.floor(p.z + fz * 1.3));
  }
  if (def?.place || def?.floor || def?.roof) {
    // the first tile ahead the thing could go on, out to arm's length
    for (const d of [1.3, 2.1, 2.9]) {
      const tile = at(Math.floor(p.x + fx * d), Math.floor(p.z + fz * d));
      if (game.canPlace(tile.x, tile.z)) return tile;
    }
    return at(Math.floor(p.x + fx * 1.3), Math.floor(p.z + fz * 1.3));
  }
  // a weapon that is no tool (a sword, not a scythe) is for fighting: the button attacks rather than
  // picking up the grass at your feet. A tapped tile still gets worked (tapHold, see autoAiming).
  if (def?.weapon && !def.tool) return null;
  let best = null, bestScore = Infinity;
  const px = Math.floor(p.x), pz = Math.floor(p.z);
  for (let z = pz - 4; z <= pz + 4; z++) {
    for (let x = px - 4; x <= px + 4; x++) {
      const obj = objAt(x, z);
      if (!obj || !game.inReach(x, z)) continue;
      if (wantsSoil && obj.t !== 'soil') continue;
      const dx = x + 0.5 - p.x, dz = z + 0.5 - p.z, d = Math.hypot(dx, dz) || 0.001;
      // distance, plus a penalty for being off to the side or behind
      const score = d + (1 - (dx * fx + dz * fz) / d) * 1.4;
      if (score < bestScore) {
        best = at(x, z);
        bestScore = score;
      }
    }
  }
  if (best) return best;
  // nothing nearby: a shovel or a pickaxe digs the ground just ahead, a hoe tills it
  if (def?.tool === 'shovel' || def?.tool === 'pickaxe') return groundAhead();
  return def?.tool === 'hoe' ? at(Math.floor(p.x + fx * 1.3), Math.floor(p.z + fz * 1.3)) : null;
}
// On touch, with no cursor, the game aims for you unless a tile was just tapped.
const autoAiming = () => touchMode && !view.active && tapHold <= 0;
const currentTarget = () => (autoAiming() ? autoTarget() : pickTarget());

// What the Tool button will do right now, for its label on touch screens.
/**
 * Determines whether the main touch Attack/Tool button should act as `Eat` or `Drink`.
 *
 * How: Returns `heldConsumableAction(game)` when in touch mode — returning `'eat'` ONLY while
 * holding a food item and `'drink'` ONLY while holding a drink bottle/flask.
 * Why: Prevents the main Attack button from ever turning into auto-eat/drink while holding a
 * weapon, tool, or empty hand; quick auto-eat/drink lives on its own contextual button (`.need`).
 * Benefits:
 * - Main button is 100% predictable: holds weapon → Attack; holds food → Eat; holds flask → Drink.
 *
 * @returns {'eat'|'drink'|null} Held consumable action or `null`.
 */
function touchNeed() {
  if (!touchMode) return null;
  return heldConsumableAction(game);
}

function toolVerb() {
  const need = touchNeed();
  if (need) return NEED_LABEL[need];
  if (pickFoe()) return 'Attack';
  // a bow or a staff only ever shoots, whatever it is pointed at
  if (rangedOf(game.held) || magicOf(game.held)) return 'Attack';
  if (game.torchUnder(target?.block)) return 'Take torch';
  if (game.minesGround(target?.block) && !game.mineProblem(target.block)) return mineVerb(target.block);
  const obj = target?.reach ? aimedObj(target) : null;
  const verb = objectToolVerb(ITEMS[game.held?.id]?.tool, obj);
  // on touch a sword with nothing to work is a swing at the air: name it for what it is for
  return verb === 'Tool' && touchMode && ITEMS[game.held?.id]?.weapon ? 'Attack' : verb;
}

// 'Mine' and the hardest thing in the piece a swing would take: 'Mine stone', 'Mine iron ore'.
function mineVerb(block) {
  const [y0, y1] = game.pieceAt(block);
  const blocks = game.blocksIn(block.x, block.z, Math.max(y0, BEDROCK), y1);
  const hardest = blocks.reduce((a, b) => (MATERIALS[b[1]].hits > MATERIALS[a[1]].hits ? b : a))[1];
  return 'Mine ' + MATERIALS[hardest].name.toLowerCase();
}

/**
 * Resolves the first-person swing animation profile (`'attack'`, `'dig'`, or `'mine'`) for the
 * current target and equipped item.
 *
 * How: Inspects whether a foe is being attacked, whether terrain blocks are being dug/mined (and
 * the hardest block material's preferred tool), or what world object stands on the targeted tile,
 * then delegates classification to `firstPersonSwingKind`.
 * Why: Primary clicks cover combat, digging soil/earth, harvesting crops/bushes, mining stone/ore,
 * and open-air swings, each requiring a fitting animation profile in first person.
 * Benefits: Keeps swing classification readable and isolated from Three.js geometry math.
 *
 * @param {boolean} [isFoe=false] - True when the action targets a creature, wildlife, fish, or keeper.
 * @returns {'attack'|'dig'|'mine'} Resolved swing animation profile.
 */
function resolveSwingKind(isFoe = false) {
  const heldDef = game.held ? ITEMS[game.held.id] : null;
  const block = target?.block ?? null;
  let mines = false;
  let blockTool = null;
  if (!isFoe && game.minesGround(block)) {
    const [y0, y1] = game.pieceAt(block);
    if (game.blockInReach(block.x, block.z, y0, y1)) {
      mines = true;
      const blocks = game.blocksIn(block.x, block.z, Math.max(y0, BEDROCK), y1);
      if (blocks.length) {
        const hardest = blocks.reduce((a, b) => (MATERIALS[b[1]].hits > MATERIALS[a[1]].hits ? b : a))[1];
        blockTool = MATERIALS[hardest].tool;
      }
    }
  }
  const obj = !isFoe && target?.reach ? aimedObj(target) : null;
  return firstPersonSwingKind({
    foe: isFoe,
    heldDef,
    minesGround: mines,
    blockTool,
    objectTool: obj ? OBJECTS[obj.t]?.tool ?? null : null,
    objectType: obj?.t ?? null,
  });
}

// Does a swing at the target reach anything? A click that would mine the ground needs the piece
// within arm's reach, and out of reach does nothing; anything else needs the tile within reach.
function canSwing() {
  const block = target?.block;
  if (game.torchUnder(block)) return true; // a torch set down is taken back
  if (!game.minesGround(block)) return !!target?.reach;
  return game.blockInReach(block.x, block.z, ...game.pieceAt(block));
}

// Eat or drink, whichever is more pressing; used by the big button and by tapping the warning banner.
function tendNeed(need = p.thirst <= p.hunger ? 'drink' : 'eat') {
  if (need === 'drink') game.drinkWater();
  else game.eatFood();
  hud.refresh();
}

function toggleFullscreen() {
  const root = document.documentElement;
  if (document.fullscreenElement) return void document.exitFullscreen();
  if (!root.requestFullscreen) {
    // iPhones do not let a web page go full screen; adding it to the home screen does
    return void ask({ title: 'Full screen on iPhone', text: 'Safari on iPhone cannot switch a page to full screen. Tap Share, then "Add to Home Screen", and open Emberglade from its icon: it then runs full screen.' });
  }
  root.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')?.catch(() => {})).catch(() => {});
}
// What stands on the storey that building and tools are aimed at.
const objAt = (x, z) => game.world.getAt(x, z, game.levelAt(x, z) ?? 0);
// What stands where the cursor points: on the storey overhead it hit, or else as objAt.
const aimedObj = (t) => (t.level ? game.world.getAt(t.x, t.z, t.level) : objAt(t.x, t.z));
const storeyName = level => (typeof level === 'string' ? 'Rock floor' : level ? 'Floor ' + (level + 1) : 'Ground');
// Is the thing in hand one that the rotate key turns?
const canTurn = () => {
  if (ITEMS[game.held?.id]?.turnRoof) return true;
  const kind = ITEMS[game.held?.id]?.place;
  return !!kind && (game.turns(kind) || OBJECTS[kind]?.door);
};
const holdingBuildable = () => {
  const def = ITEMS[game.held?.id];
  return !!(def && (def.place || def.floor || def.roof));
};
// Where the piece in hand would go: the empty block outside the face the cursor is on, as
// { x, z, level, y, faced } (see pickTarget). Null with no piece in hand, or when the layer keys chose a storey.
const pieceSpot = () => (holdingBuildable() && target?.spot) || null;
// Can the piece in hand go where it is aimed?
const canPlaceAimed = () => {
  const spot = pieceSpot();
  return spot ? game.canPlace(spot.x, spot.z, spot.level, spot.faced) : !!target && game.canPlace(target.x, target.z);
};
// Jump and place. A block laid under the feet in a jump waits here until the feet are clear of it.
const FEET_LAY_WAIT = 0.6; // seconds a click made too early in the jump is kept
let feetLay = null; // { block, left }
// In a jump, or about to be: the jump key is down.
const jumping = () => !game.vehicle && (game.midJump || keys.has(K.jump) || !!controllers.state.jump);
// Does the aim ray meet the character's body before it meets the ground `before` away?
function aimOnBody(ray, before) {
  const o = ray.origin, d = ray.direction, flat = d.x * d.x + d.z * d.z;
  if (flat < 1e-8) return false;
  const t = ((p.x - o.x) * d.x + (p.z - o.z) * d.z) / flat;
  if (t <= 0 || t >= before) return false;
  const y = o.y + d.y * t;
  return Math.hypot(o.x + d.x * t - p.x, o.z + d.z * t - p.z) <= 0.45 && y >= p.y - 0.1 && y <= p.y + PLAYER_HEIGHT + 0.1;
}
// Which way stairs placed now would climb: 0 toward +x, 1 +z, 2 -x, 3 -z (the way the character faces).
const stairRotation = () => {
  const sx = Math.sin(playerModel.facing), sz = Math.cos(playerModel.facing);
  return Math.abs(sx) > Math.abs(sz) ? (sx > 0 ? 0 : 2) : (sz > 0 ? 1 : 3);
};

function pickTarget() {
  raycaster.setFromCamera(aimNdc(view.active, mouse), camera);
  // Aiming at a storey above the ground: the cursor points at that storey's own level plane, so
  // the tile under it is the one meant, however the camera is tilted. Storeys count up from what
  // is underfoot, which may be the top of an arch rather than the ground beneath it.
  const level = game.buildLevel;
  // Only once the layer keys have chosen a storey. Left alone, a piece goes against whatever face
  // the cursor is on, at any height, as a block of earth or stone does (see `spot` below).
  if (typeof level === 'number' && level > 0 && game.buildShift !== 0 && !ITEMS[game.held?.id]?.lay) {
    const ray = raycaster.ray, planeY = game.underfoot + level * STOREY + 0.05;
    if (Math.abs(ray.direction.y) < 1e-4) return null;
    const t = (planeY - ray.origin.y) / ray.direction.y;
    if (t <= 0) return null;
    const hx = ray.origin.x + ray.direction.x * t, hz = ray.origin.z + ray.direction.z * t;
    const tx = Math.floor(hx), tz = Math.floor(hz);
    return { x: tx, z: tz, reach: game.inReach(tx, tz), px: hx, pz: hz };
  }
  // under water the cursor points at the seabed, not the surface above it
  const [hit] = raycaster.intersectObjects(chunks.nearMeshes(p.x, p.z, !game.submerged, holdingBuildable() || !!ITEMS[game.held?.id]?.lay), false);
  // Jump and place: in a jump with a block in hand, a cursor on the character means the ground
  // under the feet. First person aims at that ground by looking down.
  if (!view.active && ITEMS[game.held?.id]?.lay && jumping() && aimOnBody(raycaster.ray, hit?.distance ?? Infinity)) {
    const block = game.feetBlock();
    return { x: block.x, z: block.z, reach: true, px: p.x, pz: p.z, block };
  }
  if (!hit) return null;
  const pt = hit.point;
  // a built storey above the ground (a tower's upper wall, the floor overhead) is aimed at itself
  const storey = hit.object.userData.storey ?? 0;
  let best = null;
  const fx = Math.floor(pt.x), fz = Math.floor(pt.z);
  const heldPiece = ITEMS[game.held?.id]?.place;
  if (!storey && OBJECTS[heldPiece]?.door && hit.object.material === chunks.objectMat && hit.face.normal.y > 0.5) {
    // Floors and posts share a mesh. Use the floor tile when the cursor points between the posts.
    const level = game.levelAt(fx, fz);
    const height = pt.y - game.baseAt(fx, fz);
    if (level !== null && height >= -0.01 && height <= 0.08 &&
        game.world.getFloor(fx, fz, level) && !game.world.getAt(fx, fz, level)) best = [fx, fz];
  }
  if (!best && hit.object.material === chunks.objectMat) {
    // The object mesh is merged per chunk, so find which object this point belongs to.
    let bestScore = 0.35;
    for (let z = fz - 2; z <= fz + 2; z++) {
      for (let x = fx - 2; x <= fx + 2; x++) {
        const obj = storey ? game.world.getAt(x, z, storey) : game.world.get(x, z);
        if (!obj) continue;
        const r = OBJECTS[obj.t].pickR ?? 0.5;
        if (pt.y - game.gen.tile(x, z).h - storey * STOREY > 1 && r < 1) continue; // high up: only a tree can be there
        const score = Math.hypot(pt.x - x - 0.5, pt.z - z - 0.5) - r;
        if (score < bestScore) {
          best = [x, z];
          bestScore = score;
        }
      }
    }
  }
  if (!best) {
    const n = hit.face.normal;
    best = [Math.floor(pt.x - n.x * 0.01), Math.floor(pt.z - n.z * 0.01)];
  }
  // On the ground itself, which block the cursor is on: the one just inside the face it touches,
  // and the empty one just outside it (where a block would be laid).
  let block = null;
  if (hit.object.material === chunks.terrainMat) {
    const n = hit.face.normal, e = 0.01;
    const size = blockHeight(game.held?.id);
    const base = n.y > 0.5 ? pt.y : n.y < -0.5 ? pt.y - size : Math.floor((pt.y + e) / size) * size;
    block = {
      x: Math.floor(pt.x - n.x * e), z: Math.floor(pt.z - n.z * e), y: n.y > 0.5 ? pt.y - BLOCK : pt.y - n.y * e,
      face: n.y > 0.5 ? 'top' : n.y < -0.5 ? 'bottom' : 'side',
      ox: Math.floor(pt.x + n.x * e), oz: Math.floor(pt.z + n.z * e), oy: Math.round(base / BLOCK) * BLOCK,
    };
  }
  let spot = null, lay = null;
  const held = ITEMS[game.held?.id];
  if ((held?.lay || holdingBuildable()) && hit.object.material !== chunks.waterMat) {
    const n = hit.face.normal, e = 0.01;
    const insideX = Math.floor(pt.x - n.x * e), insideZ = Math.floor(pt.z - n.z * e);
    const inside = game.cellLevel(insideX, insideZ, pt.y - n.y * e);
    const source = !block && inside !== null ? game.world.getAt(insideX, insideZ, inside) : null;
    const obj = (source?.placed || OBJECTS[source?.t]?.block) ? source : null;
    const scenery = !block && !source && !storey ? game.world.get(...best) : null;
    if (source && !obj) {
      spot = { x: insideX, z: insideZ, level: inside, y: Math.floor(pt.y), faced: false };
    } else if (scenery && !scenery.placed && !game.world.getRoof(insideX, insideZ) && !game.world.getFloor(insideX, insideZ)) {
      spot = { x: best[0], z: best[1], level: storey, y: Math.floor(pt.y), faced: false };
    } else {
      // A stair tread or a narrow post still occupies one grid cell. Snap to its outer face.
      const x = obj ? insideX + Math.round(n.x) : Math.floor(pt.x + n.x * e);
      const z = obj ? insideZ + Math.round(n.z) : Math.floor(pt.z + n.z * e);
      const size = blockHeight(game.held?.id);
      const bottom = obj ? game.baseAt(insideX, insideZ, inside) : pt.y;
      const top = obj ? bottom + STOREY : pt.y;
      const y = n.y > 0.5 ? top : n.y < -0.5 ? bottom - size : Math.floor((pt.y + e) / size) * size;
      if (held?.lay && !block) lay = { ox: x, oz: z, oy: Math.round(y / BLOCK) * BLOCK };
      if (holdingBuildable() && game.buildShift === 0) {
        const sy = held.roof && obj && n.y > 0.5 ? bottom + e : n.y > 0.5 ? top + e : pt.y + n.y * e;
        spot = { x, z, level: game.cellLevel(x, z, sy), y: Math.floor(sy), faced: true };
      }
    }
  }
  if (storey) {
    // a storey overhead is in reach when the arm gets up to it, as with rock overhead
    const [x, z] = best, base = game.gen.tile(x, z).h + storey * STOREY;
    return { x, z, reach: game.blockInReach(x, z, base, base + STOREY), px: pt.x, pz: pt.z, block, lay, spot, level: storey };
  }
  return { x: best[0], z: best[1], reach: game.inReach(best[0], best[1]), px: pt.x, pz: pt.z, block, lay, spot };
}

// The creature a swing would hit: the one under the cursor if it is close enough, else one right next to the player.
// With a weapon in hand, or on a touch screen where there is no cursor to point with, a swing snaps to
// the nearest foe within reach, the one most nearly ahead first, instead of digging the ground at your
// feet; a weapon also snaps to an untamed animal close in front. A villager the cursor or crosshair is
// on, in reach, is the one struck, with a weapon, a tool or bare hands (aimedPerson).
function pickFoe() {
  const weapon = !!ITEMS[game.held?.id]?.weapon, assist = touchMode || weapon;
  const foe = meleeFoe(game, target, assist ? playerModel.facing : null, aimedPerson());
  if (foe) return foe;
  // fish: any one within arm's reach of a diver
  for (const f of fish.list) {
    if (Math.hypot(f.x - p.x, f.y - p.y - 0.6, f.z - p.z) < 1.9) return { fish: f, x: f.x, z: f.z };
  }
  // no creature in range: an animal under the cursor can be hunted
  let animal = target && game.wildlife.near(target.px, target.pz, 1.3);
  if (!animal && weapon) {
    const ahead = game.wildlife.near(p.x + Math.sin(playerModel.facing) * 1.2, p.z + Math.cos(playerModel.facing) * 1.2, 1.5);
    if (ahead && !ahead.tame) animal = ahead;
  }
  return animal ? { animal, x: animal.x, z: animal.z } : null;
}

// Where an arrow would land: the body under the crosshair if there is one, else a far point along
// the aim ray. Used both to aim the shot and to turn the character toward it while drawing.
// Where a tank's gun is aimed: a creature under the cursor, else the first ground, rock or water
// the cursor's line of sight meets, else far along it, up into the sky.
function cannonAim() {
  raycaster.setFromCamera(aimNdc(view.active, mouse), camera);
  const o = raycaster.ray.origin, d = raycaster.ray.direction;
  const body = bodyOnRay(o, d, game.arrowTargets());
  if (body) return chestOf(body);
  for (let t = 1; t < 200; t += 0.5) {
    const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, top = game.topAt(x, z);
    if (y <= top) return { x, y: top, z };
  }
  return { x: o.x + d.x * 200, y: o.y + d.y * 200, z: o.z + d.z * 200 };
}

// A villager aimed at counts as a body here, so the arrow goes for them (and may strike them:
// aim.person, see Game.shoot).
// On touch, with no tile just tapped, the shot goes for the foe ahead, else the nearest foe about
// (one at your back included), else a wild animal ahead: the button fights without a tap to aim it.
function rangedAim() {
  const bodies = game.arrowTargets(aimedPerson());
  if (autoAiming()) {
    const fighters = bodies.filter((b) => !b.animal), facing = playerModel.facing;
    const body = assistTarget(p, facing, fighters) ?? assistTarget(p, facing, fighters, ASSIST_RANGE, Math.PI) ?? assistTarget(p, facing, bodies);
    if (body) return { ...chestOf(body), person: body.soldier ?? null };
  }
  raycaster.setFromCamera(aimNdc(view.active, mouse), camera);
  const o = raycaster.ray.origin, d = raycaster.ray.direction;
  const body = bodyOnRay(o, d, bodies);
  if (body) return { ...chestOf(body), person: body.soldier ?? null };
  return { x: o.x + d.x * 60, y: o.y + d.y * 60, z: o.z + d.z * 60 };
}

// Sticky target locked by tapping a foe in mobile third-person staff combat, plus element reticle tints.
let staffLock = null, staffLockTimer = 0;
const STAFF_LOOK_COLOUR = {
  arcane: 0xb37aff, frost: 0x9fe0ff, lightning: 0x6ecbff, fire: 0xff6a1a,
  meteor: 0xff5a1a, giantbane: 0xffc24a, stars: 0xfff2a8, decree: 0xf6c8ff,
  space: 0x8a5cff, blackhole: 0xffae42, quake: 0xc9a06a, nature: 0x66c978,
  void: 0x9b4dff, wail: 0x6ee7ff, solar: 0xffb833,
};

/**
 * Resolves the world aim point for a magic staff or rod across mobile third-person, desktop
 * third-person, and first-person views, including high-altitude aerial combat.
 *
 * How:
 * - In mobile third person (`touchMode && !view.active`): uses direct tap raycasting when a fresh
 *   world tap just occurred (checking `bodyOnRay`, then `rayTerrainPoint` + `nearestBodyToPoint`),
 *   and otherwise delegates to `staffTarget()`.
 * - In desktop/first-person: delegates `magic.fall` rods (such as Meteor Rod) to terrain-accurate
 *   `skillAim()`, otherwise tests `bodyOnRay()` first (with generous aerial distance) and falls back
 *   to `rayTerrainPoint()` + `nearestBodyToPoint()` so clicking a horse or creature from the air
 *   lands directly on the target instead of mid-air beneath the player.
 * Why: Previously `skillAim()` intersected at `p.y` (the flying player's sky height), causing Meteor
 * Rod and ground spells to land underneath the character when clicking ground targets from the air.
 * Benefits: Pinpoint-accurate aerial and ground targeting for Meteor Rod, Black Hole Staff, and all
 * magic weapons across desktop and mobile.
 *
 * @param {object} magic - Magic weapon descriptor from `magicOf(game.held)`.
 * @param {boolean} [preview=false] - When true, skips transient tap-hold override so the live
 *   reticle reflects ongoing lock-on or drag-aim.
 * @returns {{ x: number, y: number, z: number, body?: object|null, person?: object|null, mode?: string }} Aim point.
 */
function staffAim(magic, preview = false) {
  const from = { x: p.x, y: p.y + (game.vehicle ? 0.75 : 1.3), z: p.z };
  const range = magic.range ?? ASSIST_RANGE;
  const bodies = game.arrowTargets(aimedPerson());
  const leadSpeed = magic.fall ? 0 : (magic.speed ?? 0);
  const groundAt = (x, z) => game.topAt(x, z);
  const rayGroundPoint = (o, d, maxDist) => {
    const pt = rayTerrainPoint(o, d, from, maxDist, groundAt, { yOffset: 0.85 });
    const snapped = pt.hitGround ? nearestBodyToPoint(pt, bodies, 1.35, from, maxDist) : null;
    if (snapped) return { ...chestOf(snapped), body: snapped, person: snapped.soldier ?? null, mode: 'ray', hitGround: true };
    return { x: pt.x, y: pt.y, z: pt.z, body: null, person: null, mode: 'ray', hitGround: pt.hitGround };
  };
  if (touchMode && !view.active) {
    const dragging = controllers.state.strikeAim.dragging;
    if (!preview && tapHold > 0 && !dragging) {
      raycaster.setFromCamera(mouse, camera);
      const o = raycaster.ray.origin, d = raycaster.ray.direction;
      const body = bodyOnRay(o, d, bodies, Math.max(140, range + 70));
      if (body) return { ...leadAimPoint(from, body, leadSpeed), body, person: body.soldier ?? null, mode: 'tap' };
      return rayGroundPoint(o, d, range);
    }
    return staffTarget(from, playerModel.facing, bodies, range, {
      locked: staffLockTimer > 0 ? staffLock : null,
      drag: dragging ? controllers.state.strikeAim : null,
      yaw: camYaw,
      speed: leadSpeed,
      groundAt,
    });
  }
  if (magic.fall) return skillAim(null, range);
  raycaster.setFromCamera(aimNdc(view.active, mouse), camera);
  const o = raycaster.ray.origin, d = raycaster.ray.direction;
  const body = bodyOnRay(o, d, bodies, Math.max(140, range + 70));
  if (body) return { ...chestOf(body), body, person: body.soldier ?? null, mode: 'ray' };
  if (!view.active || magic.blackhole) return rayGroundPoint(o, d, range);
  return { x: o.x + d.x * range, y: o.y + d.y * range, z: o.z + d.z * range, body: null, person: null, mode: 'ray' };
}

// Where an active skill goes: the creature under the cursor (or the crosshair), or else the ground
// there, no further than the skill reaches. On a touch screen in third person it is the nearest
// creature ahead, unless the finger on the skill button has been dragged: then the drag steers it,
// the way the stick steers walking, and further out the further it is dragged.
// A villager aimed at (aimedPerson) counts as a creature here: the skill goes for them, and one that
// strikes may hit them (person, see Actives.cast).
// dx, dz: the way the character faces. a: the skill being aimed (see beginAim), if any.
const SKILL_REACH = 30, AIM_DRAG = 90; // pixels of drag for the full reach
const pickRank = (id) => (v) => (Array.isArray(v) ? v[Math.max(0, Math.min(v.length, game.actives.rank(id)) - 1)] : v);
function skillReach(id) {
  const a = NODE[id]?.active;
  if (!a) return SKILL_REACH;
  const pick = pickRank(id);
  if (a.reach) return pick(a.reach); // a skill that reaches past the usual circle (Thunder Call)
  return Math.min(SKILL_REACH, pick(a.range) ?? (a.kind === 'dash' ? pick(a.dist) : null) ?? SKILL_REACH);
}
/**
 * Resolves a ground/target aim coordinate for active skills and sky-fall rods (like Meteor Rod).
 *
 * How: Tests `bodyOnRay` first with extended aerial distance, and when aiming at terrain uses
 * `rayTerrainPoint()` (which marches down to actual terrain height `game.topAt(x, z)` with binary
 * search) followed by `nearestBodyToPoint()` snap within 1.35 tiles.
 * Why: Replacing the old `(p.y - o.y) / d.y` plane math fixes the aerial aiming bug where clicking
 * a horse or enemy below while flying caused Meteor Rod and skills to land beneath the player.
 * Benefits: Exact ground and creature targeting from both ground level and high aerial flight.
 *
 * @param {object|null} [a=null] - Active skill hold state from `beginAim`, or `null` for rods.
 * @param {number|null} [reachOver=null] - Optional range override (e.g. `meteor_rod.magic.range`).
 * @returns {{ x: number, y?: number, z: number, dx: number, dz: number, body?: object|null, person?: object|null }} Aim point.
 */
function skillAim(a = null, reachOver = null) {
  const dx = Math.sin(playerModel.facing), dz = Math.cos(playerModel.facing);
  const reach = reachOver ?? (a ? skillReach(a.id) : SKILL_REACH), bodies = game.arrowTargets(aimedPerson());
  const clampTo = (x, z) => {
    const far = Math.hypot(x - p.x, z - p.z);
    return far > reach ? [p.x + ((x - p.x) * reach) / far, p.z + ((z - p.z) * reach) / far] : [x, z];
  };
  if (touchMode && a?.touch && Math.hypot(a.dx, a.dy) > 14) {
    const yaw = view.active ? fpYaw : camYaw, c = Math.cos(yaw), sn = Math.sin(yaw), len = Math.hypot(a.dx, a.dy);
    const ux = (a.dx * c + a.dy * sn) / len, uz = (-a.dx * sn + a.dy * c) / len, dist = reach * Math.min(1, len / AIM_DRAG);
    let x = p.x + ux * dist, z = p.z + uz * dist;
    // a creature close to the spot dragged to is the one meant
    let best = null, bestD = 2.2;
    for (const b of bodies) {
      const d = Math.hypot(b.x - x, b.z - z);
      if (d < bestD) [best, bestD] = [b, d];
    }
    if (best) [x, z] = clampTo(best.x, best.z);
    return { x, z, dx: ux, dz: uz, body: best, person: best?.soldier ?? null };
  }
  if (touchMode && !view.active) {
    const body = assistTarget(p, playerModel.facing, bodies, reach);
    if (body) return { x: body.x, z: body.z, dx, dz, body, person: body.soldier ?? null };
    const ahead = Math.min(6, reach);
    return { x: p.x + dx * ahead, z: p.z + dz * ahead, dx, dz };
  }
  raycaster.setFromCamera(aimNdc(view.active, mouse), camera);
  const o = raycaster.ray.origin, d = raycaster.ray.direction;
  const descentRayDist = game.actives?.descent
    ? (Math.max(0, o.y - game.ground(p.x, p.z)) + reach + 100) / Math.max(0.15, Math.abs(d.y))
    : null;
  let body = game.actives?.descent ? null : bodyOnRay(o, d, bodies, Math.max(140, reach + 70));
  let x, y, z;
  if (body) {
    [x, y, z] = [body.x, body.y + (body.h ?? 1) * 0.35, body.z];
  } else {
    const pt = rayTerrainPoint(o, d, p, reach, (tx, tz) => game.topAt(tx, tz), {
      maxRayDist: descentRayDist,
      step: game.actives?.descent ? 2 : 0.5,
    });
    const snapped = pt.hitGround && !game.actives?.descent ? nearestBodyToPoint(pt, bodies, 1.35, p, reach) : null;
    if (snapped) {
      body = snapped;
      [x, y, z] = [snapped.x, snapped.y + (snapped.h ?? 1) * 0.35, snapped.z];
    } else {
      [x, y, z] = [pt.x, pt.y, pt.z];
    }
  }
  [x, z] = clampTo(x, z);
  return { x, y: y ?? game.topAt(x, z), z, dx, dz, body, person: body?.soldier ?? null };
}

// A skill held ready: { slot, id, code (the key held), pointerId, touch, sx, sy, dx, dy (drag), far
// (the furthest the drag has gone) }. Letting go casts it; the right button or Escape, or on a touch
// screen sliding the finger back onto its button, puts it away instead.
let aiming = null;
const CANCEL_DRAG = 40, CANCEL_BACK = 22; // pixels: dragged out at least this far, then back within this
function beginAim(slot, e = null, code = null) {
  if (paused || panels.open || sheet.open || bigmap.open || chronicle.open || leaderboard.open) return;
  const id = game.progress.bar[slot];
  if (!id) return;
  aiming = { slot, id, code, pointerId: e?.pointerId ?? null, touch: e?.pointerType === 'touch', sx: e?.clientX ?? 0, sy: e?.clientY ?? 0, dx: 0, dy: 0, far: 0, at: performance.now() };
}
function releaseAim() {
  const a = aiming;
  aiming = null;
  if (!a) return;
  if (a.touch && a.far > CANCEL_DRAG && Math.hypot(a.dx, a.dy) < CANCEL_BACK) return void game.toast(`${NODE[a.id].name} put away`);
  // airAim: on touch, Hero Descent picks its landing from the air (see Actives.cast_hero_descent)
  castSkill(a.slot, { ...skillAim(a), charge: (performance.now() - a.at) / 1000, airAim: touchMode });
}
function cancelAim() {
  if (!aiming) return false;
  game.toast(`${NODE[aiming.id].name} put away`);
  aiming = null;
  skillGuide.hide();
  return true;
}
addEventListener('pointermove', (e) => {
  if (!aiming || e.pointerId !== aiming.pointerId) return;
  aiming.dx = e.clientX - aiming.sx;
  aiming.dy = e.clientY - aiming.sy;
  aiming.far = Math.max(aiming.far, Math.hypot(aiming.dx, aiming.dy));
}, true);
addEventListener('pointerup', (e) => { if (aiming && aiming.pointerId !== null && e.pointerId === aiming.pointerId) releaseAim(); }, true);
addEventListener('pointercancel', (e) => { if (aiming && e.pointerId === aiming.pointerId) aiming = null; }, true);

// The guide drawn while a skill is held ready: where it lands and, in third person, how it gets there.
const skillGuide = new SkillAim(scene);
/**
 * Updates the world-space aiming guide while an active skill is held ready.
 *
 * How: Resolves the aim vector `(ax, az)` toward the cursor (falling back to facing when
 * underfoot), computes the landing point `(tx, tz)`—projecting to `shape.length` along
 * `(ax, az)` for `line` skills like Dash—and passes the terrain height at that exact landing
 * point to `skillGuide.show`.
 * Why: Previously `to.y` was sampled at the raw cursor coordinates even though `SkillAim`
 * places `line` reticles at `from + ahead * shape.length`, causing the dash reticle to float
 * or sink on sloped terrain when the cursor was closer than the dash distance.
 * Benefits: Keeps the dash pointer reticle grounded accurately on uneven terrain and matches
 * the exact landing destination of `Actives.cast_dash`.
 *
 * @returns {void}
 */
// Where a skill's guide lies at (x, z), as the caster is placed: underground, on the floor at their own
// level (not the surface over the cave); at sea, on the water; in the air, on the ground below.
function aimFloor(x, z) {
  const tx = Math.floor(p.x), tz = Math.floor(p.z), here = game.gen.tile(tx, tz);
  if (roofed(here, p.y) || sunk(game.gen, tx, tz, p.y)) return game.standY(x, z, p.y);
  const t = game.gen.tile(Math.floor(x), Math.floor(z));
  return t.water ? Math.max(game.standY(x, z, p.y), game.waterAt(x, z)) : game.topAt(x, z);
}

function updateSkillGuide() {
  const id = aiming?.id;
  const active = id && NODE[id]?.active;
  // a skill that charges while held shows its charge growing round the caster (skillFx.charge)
  skillFx.charge = active?.charged && !paused ? { id, look: active.look ?? id, k: Math.min(1, (performance.now() - aiming.at) / 1000 / CHARGE_MAX) } : null;
  skillBar.aimed = touchSkillBar.aimed = aiming?.slot ?? -1;
  if (paused || panels.open || sheet.open || bigmap.open || chronicle.open || leaderboard.open) return void skillGuide.hide();
  // An air sword art charging: the strike follows the cursor, and the guide shows where it will land:
  // on the creature under the cursor, up at its height when it flies (blade.aloft), or on the ground.
  const blade = game.actives?.blade;
  if (blade?.air && blade.phase === 'charge') {
    game.actives.adjustBladeArt(skillAim(null, 40));
    const d = Math.hypot(blade.tx - p.x, blade.tz - p.z) || 1;
    skillGuide.show({
      from: { x: p.x, y: playerY, z: p.z },
      to: { x: blade.tx, y: blade.aloft ? blade.ty : game.topAt(blade.tx, blade.tz) + 0.06, z: blade.tz },
      ahead: { x: (blade.tx - p.x) / d, z: (blade.tz - p.z) / d },
      shape: { mode: 'target', radius: blade.burst ?? 5 },
      colour: blade.look === 'divine' ? 0xff3a3a : 0xb83aff,
      firstPerson: view.active,
      clock,
      reach: 40,
    });
    return;
  }
  if (!active && game.actives?.descent && (game.actives.descent.phase === 'hover' || game.actives.descent.phase === 'leap')) {
    const desc = game.actives.descent;
    // aimed in the air on touch, the stick slides the mark (see step), so nothing guesses it here
    if (desc.phase === 'hover' && !desc.airAim) game.actives.adjustHeroDescent(skillAim(null, desc.range ?? 120));
    const tx = desc.tx, tz = desc.tz;
    const d = Math.hypot(tx - p.x, tz - p.z) || 1;
    skillGuide.show({
      from: { x: p.x, y: playerY, z: p.z },
      to: { x: tx, y: game.topAt(tx, tz) + 0.06, z: tz },
      ahead: { x: (tx - p.x) / d, z: (tz - p.z) / d },
      shape: { mode: 'target', radius: desc.radius ?? 12 },
      colour: 0xffd24a,
      firstPerson: view.active,
      clock,
      reach: desc.range ?? 120,
      reachY: game.standY(p.x, p.z),
    });
    return;
  }
  if (!active) {
    // Show a live ground reticle for sky-fall rods (Meteor Rod) and Black Hole staves in desktop
    // third person, and for all magic staves on mobile third person when dragging or locked on.
    const heldMagic = !view.active && !game.vehicle ? magicOf(game.held) : null;
    if (!heldMagic) return void skillGuide.hide();
    if (!touchMode && !heldMagic.fall && !heldMagic.blackhole) return void skillGuide.hide();
    const aim = staffAim(heldMagic, true);
    const dragging = touchMode && controllers.state.strikeAim.dragging;
    if (touchMode && !dragging && !aim.body) return void skillGuide.hide();
    if (dragging) playerModel.facing = Math.atan2(aim.x - p.x, aim.z - p.z);
    const d = Math.hypot(aim.x - p.x, aim.z - p.z) || 1;
    const ax = (aim.x - p.x) / d, az = (aim.z - p.z) / d;
    const shape = heldMagic.fall || heldMagic.blackhole
      ? { mode: 'target', radius: heldMagic.radius ?? 3 }
      : { mode: 'bolt', length: heldMagic.range ?? ASSIST_RANGE, radius: heldMagic.radius ?? 0 };
    skillGuide.show({
      from: { x: p.x, y: playerY, z: p.z },
      to: { x: aim.x, y: game.topAt(aim.x, aim.z) + 0.06, z: aim.z },
      ahead: { x: ax, z: az },
      shape,
      colour: STAFF_LOOK_COLOUR[heldMagic.look] ?? 0xb37aff,
      firstPerson: false,
      clock,
      reach: heldMagic.range ?? ASSIST_RANGE,
    });
    return;
  }
  const aim = skillAim(aiming), shape = skillShape(active, pickRank(id));
  const len = Math.hypot(aim.dx, aim.dz) || 1;
  let ax = aim.dx / len, az = aim.dz / len;
  if (Number.isFinite(aim.x) && Math.hypot(aim.x - p.x, aim.z - p.z) > 0.5) {
    const d = Math.hypot(aim.x - p.x, aim.z - p.z);
    [ax, az] = [(aim.x - p.x) / d, (aim.z - p.z) / d];
  }
  let tx = Number.isFinite(aim.x) ? aim.x : p.x + ax * 6, tz = Number.isFinite(aim.z) ? aim.z : p.z + az * 6;
  if (shape.mode === 'line') [tx, tz] = [p.x + ax * shape.length, p.z + az * shape.length];
  else if (shape.mode === 'bolt' && Math.hypot(tx - p.x, tz - p.z) < 1) [tx, tz] = [p.x + ax * shape.length, p.z + az * shape.length];
  // round the caster in the air, the circle lies on the ground below, where the blow lands
  const fromY = shape.mode === 'self' ? Math.min(playerY, aimFloor(p.x, p.z)) : playerY;
  skillGuide.show({
    from: { x: p.x, y: fromY, z: p.z }, to: { x: tx, y: aimFloor(tx, tz) + 0.06, z: tz }, ahead: { x: ax, z: az },
    shape, colour: new THREE.Color(branchOf(NODE[id]).colour).getHex(), firstPerson: view.active, clock, reach: skillReach(id),
    reachY: aimFloor(p.x, p.z),
  });
}

// The world held still (the EX art, or Stillness): the view drains of colour for a moment.
let stillTimer = 0;
function holdStill(seconds) {
  canvas.classList.add('time-stopped');
  clearTimeout(stillTimer);
  stillTimer = setTimeout(() => canvas.classList.remove('time-stopped'), seconds * 1000);
}

/**
 * Casts the active skill bound to a skill bar slot and rotates the character model toward the cast direction.
 *
 * How: Delegates execution to `game.castSkill(slot, aim)` and then aligns `playerModel.facing`
 * with the active dash velocity vector (for `dash`) or with the aim point `(aim.x, aim.z)` for
 * other directional skills.
 * Why: Previously `dash` was skipped when updating `playerModel.facing`, so dashing toward an
 * off-axis pointer would slide the character sideways or backwards instead of facing the dash.
 * Benefits: Produces responsive, natural visual alignment between the pointer, dash trajectory,
 * and character orientation while still keeping self-buffs like `wind_walk` from spinning the player.
 *
 * @param {number} slot - Zero-based skill bar slot index.
 * @param {object} [aim=skillAim()] - Aim payload containing ground coordinates and facing vector.
 * @returns {void}
 */
function castSkill(slot, aim = skillAim()) {
  if (paused || panels.open || sheet.open || bigmap.open || chronicle.open || leaderboard.open) return;
  if (!game.castSkill(slot, aim)) return;
  const id = game.progress.bar[slot];
  if (id === 'dash' && game.actives.dash) playerModel.facing = Math.atan2(game.actives.dash.dx, game.actives.dash.dz);
  else if (Number.isFinite(aim.x) && id !== 'wind_walk') playerModel.facing = Math.atan2(aim.x - p.x, aim.z - p.z);
  hud.refresh();
}

function targetLabel() {
  if (!target?.reach) return '';
  const obj = objAt(target.x, target.z);
  if (!obj) return '';
  if (obj.t !== 'soil') return isTreasure(obj.t) ? chestName(obj, OBJECTS[obj.t].name) : OBJECTS[obj.t].name;
  if (obj.crop < 0) return obj.wet ? 'Soil (watered)' : 'Soil';
  const crop = cropFor(obj);
  if (obj.crop >= crop.days) return crop.name + ' (ripe, click to harvest)';
  return `${crop.name} sprout ${obj.crop}/${crop.days} (${obj.wet ? 'watered' : 'needs water'})`;
}

const colorFor = (t) => hitEffect(t, false).color;

// ---------- placement preview ----------
// A see-through copy of the held buildable on the targeted tile: white where it can go, red where it cannot.
const GHOST_MODEL = { fence: 'fence_post', flower: 'flower0' };
const ghostGeometry = new Map();
const ghost = new THREE.Mesh(
  new THREE.BufferGeometry(),
  new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false, fog: false }),
);
ghost.visible = false;
ghost.renderOrder = 9;
const edgeMaterial = new THREE.LineBasicMaterial({ color: 0x332c35, transparent: true, opacity: 0.9, depthWrite: false });
const ghostEdges = new THREE.LineSegments(new THREE.BufferGeometry(), edgeMaterial);
ghostEdges.renderOrder = 10;
ghost.add(ghostEdges);
const fenceArms = [];
for (let rot = 0; rot < 4; rot++) {
  const arm = new THREE.Mesh(toGeometry(models.get('fence_arm')), ghost.material);
  arm.rotation.y = rot * Math.PI / 2;
  arm.renderOrder = ghost.renderOrder;
  ghost.add(arm);
  fenceArms.push(arm);
}
scene.add(ghost);

// The mark on the ground beside the preview that shows which side is the front (for stairs, the top).
const frontMark = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xf2c94c, side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthTest: false, fog: false }));
frontMark.geometry.setAttribute('position', new THREE.Float32BufferAttribute([
  0.36, 0, 0, 0.06, 0, -0.24, 0.06, 0, 0.24, // the arrow head, pointing +x
  0.06, 0, -0.09, -0.16, 0, -0.09, -0.16, 0, 0.09, 0.06, 0, -0.09, -0.16, 0, 0.09, 0.06, 0, 0.09, // its stem
], 3));
frontMark.renderOrder = 11;
frontMark.visible = false;
scene.add(frontMark);
function showFront(r, x = 0, y = 0, z = 0) {
  frontMark.visible = r !== null;
  if (r === null) return;
  const [dx, dz] = [[1, 0], [0, 1], [-1, 0], [0, -1]][r];
  frontMark.position.set(x + dx * 0.72, y + 0.05, z + dz * 0.72);
  frontMark.rotation.y = [0, -Math.PI / 2, Math.PI, Math.PI / 2][r];
}

function updateGhost() {
  const def = game.held ? ITEMS[game.held.id] : null;
  const what = (def?.floor || def?.roof) ? game.held.id : def?.place ?? def?.vehicle;
  ghost.visible = !!what && !!target && !panels.open;
  if (!ghost.visible) return void showFront(null);
  const door = OBJECTS[what]?.door;
  const key = door ? what + '_closed' : GHOST_MODEL[what] ?? what;
  if (!ghostGeometry.has(key)) {
    const body = toGeometry(models.get(key));
    ghostGeometry.set(key, { body, edges: new THREE.EdgesGeometry(body) });
  }
  const { body, edges } = ghostGeometry.get(key);
  ghost.geometry = body;
  ghostEdges.geometry = edges;
  // a piece is shown in the block the cursor chose for it: outside the aimed face (pieceSpot)
  const spot = pieceSpot(), gx = spot?.x ?? target.x, gz = spot?.z ?? target.z;
  [[1, 0], [0, -1], [-1, 0], [0, 1]].forEach(([dx, dz], i) => {
    fenceArms[i].visible = what === 'fence' && game.world.get(gx + dx, gz + dz)?.t === 'fence';
  });
  const ok = canPlaceAimed();
  ghost.material.color.setHex(ok ? 0xffffff : 0xff4a4a);
  ghost.material.opacity = ok ? 0.7 : 0.55;
  const tile = game.gen.tile(gx, gz);
  const base = def.vehicle ? tile.h : !spot ? game.baseAt(gx, gz) : spot.level === null ? spot.y : game.baseAt(gx, gz, spot.level);
  const y = def.roof ? base + STOREY : def.vehicle && !VEHICLES[what].land && tile.water ? tile.h + VEHICLES[what].float : base + 0.02;
  if (!door) {
    ghost.position.set(gx + 0.5, y, gz + 0.5);
    // turned the way it will stand: stairs by the way they climb, the rest by where the front is
    const r = OBJECTS[what] && game.turns(what) ? game.placeRotation(what, playerModel.facing) : null;
    ghost.rotation.y = r === null ? 0 : (OBJECTS[what].stairs ? [0, -Math.PI / 2, Math.PI, Math.PI / 2] : [Math.PI / 2, 0, -Math.PI / 2, Math.PI])[r];
    if (def.turnRoof) ghost.rotation.y = roofTurn(game.roofForPlacement(what, playerModel.facing)) * Math.PI / 2;
    showFront(r, gx + 0.5, y, gz + 0.5);
    return;
  }
  // a door has no front: it lies across the way it was turned, or fits the walls beside it
  showFront(null);
  const level = (spot ? spot.level : game.levelAt(gx, gz)) ?? 0;
  const rotation = game.doorRotation(gx, gz, playerModel.facing, level, what);
  ghost.position.set(gx + 0.5, base, gz + 0.5);
  ghost.rotation.y = doorTurn(game.world, gx, gz, { rotation }, level) * Math.PI / 2;
}

// ---------- touch: a double tap on a creature shows its card, kept up while it lasts ----------
// A single tap only acts, so firing at a foe does not cover the fight in cards. The card waits out
// the double-tap time first: a third tap by then is someone hammering at a foe, not asking.
const INSPECT_MS = 4500;
let inspected = null; // { hit, from, until, shown }
const inspectAnchor = new THREE.Vector3();
// The creature, animal or villager under a screen point that has a card, or null.
function creatureAt(x, y) {
  camera.updateMatrixWorld();
  const ndc = new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
  const hit = pickHoverTarget({ raycaster, camera, ndc, game, animals, enemies, keeperView, fish, vehicles, folk, mercenaries, chunks });
  return hit && creatureTip(hit, game) ? hit : null;
}
function inspectedHit() {
  if (!inspected) return null;
  const now = performance.now();
  if (now > inspected.until) return (inspected = null);
  return now >= inspected.from ? inspected.hit : null;
}
function armed() {
  const def = ITEMS[game.held?.id];
  return !!(def?.weapon || def?.ranged || def?.magic);
}
// Is a tap on this creature a blow at it? A creature, the keeper or a villager out for the player
// always; a wild animal only with a weapon in hand. Anything else is left alone.
function tapStrikes(hit) {
  if (hit.kind === 'enemy' || hit.kind === 'keeper' || hit.kind === 'mercenary') return true;
  if (hit.kind === 'villager') return game.fairGame(hit.entity);
  return hit.kind === 'animal' && !hit.entity.tame && armed();
}

// What the cursor (or the crosshair, in first person) is on: the creature, animal or villager whose
// figure the aim ray meets first, if no rock or wall stands in front (pickHoverTarget, the same look
// the hover card takes). Looked up at most once a frame for a given aim, and shared with the card.
const aimHitNdc = new THREE.Vector2();
let frameNo = 0, aimHitFrame = -1, aimHitNow = null;
function aimHit() {
  const ndc = aimNdc(view.active, mouse);
  if (aimHitFrame !== frameNo || !aimHitNdc.equals(ndc)) {
    aimHitFrame = frameNo;
    aimHitNdc.copy(ndc);
    aimHitNow = pickHoverTarget({ raycaster, camera, ndc: aimHitNdc, game, animals, enemies, keeperView, fish, vehicles, folk, mercenaries, chunks });
  }
  return aimHitNow;
}
// The villager aimed at: soldier, king or townsman. A blow, an arrow or a skill aimed at them is a
// choice to fight them (meleeFoe, Villagers.aimedAt). On a touch screen, with no cursor to point
// with, it is the one whose card was just double-tapped up.
function aimedPerson() {
  const hit = touchMode ? inspectedHit() : aimHit();
  return hit?.kind === 'villager' && game.villagers.list.includes(hit.entity) ? hit.entity : null;
}

const controllers = installControllers(canvas, {
  // a tap on the world acts on that spot at once, as a click would; on a creature it strikes it only
  // if it is a foe (tapStrikes), and a double tap shows what it is
  tap: (x, y, taps = 1) => {
    if (paused || panels.open || bigmap.open || sheet.open || chronicle.open || leaderboard.open) return;
    const seen = creatureAt(x, y), now = performance.now();
    if (taps > 2 && inspected && now < inspected.from) inspected = null;
    else if (taps === 2 && seen) inspected = { hit: seen, from: now + DOUBLE_TAP_MS, until: now + DOUBLE_TAP_MS + INSPECT_MS, shown: false };
    mouse.set(2 * x / innerWidth - 1, 1 - 2 * y / innerHeight);
    if (seen && !tapStrikes(seen)) return;
    if (seen && tapStrikes(seen)) {
      staffLock = seen.entity;
      staffLockTimer = 4.0;
    }
    // with something to build or launch in hand, a tap puts it right there
    if (holdingBuildable() || ITEMS[game.held?.id]?.vehicle) {
      tapHold = 4; // and that tile stays the aim for a while, for the Place button
      return void secondaryAction();
    }
    tapHold = 1.6;
    // with the watering can, a tap on soil waters it and a tap on water fills the can; a ripe crop
    // is still harvested, and a foe still struck
    if (ITEMS[game.held?.id]?.tool === 'can' && !seen && canTapTarget()) return void secondaryAction();
    clicked = true;
  },
  nudgeAim: (x, y) => mouse.set(Math.max(-1, Math.min(1, mouse.x + x)), Math.max(-1, Math.min(1, mouse.y - y))),
  orbit: (yaw, pitch) => {
    if (view.active) {
      fpYaw += yaw;
      fpPitch = Math.max(-1.48, Math.min(1.48, fpPitch + pitch));
    } else {
      yawGoal += yaw;
      tiltView(pitch);
    }
  },
  zoom: delta => zoomView(delta),
  command(action) {
    if (action === 'back') {
      if (bigmap.open) bigmap.hide();
      else if (leaderboard.open) leaderboard.hide();
      else if (chronicle.open) chronicle.hide();
      else if (sheet.open) sheet.hide();
      else if (panels.open) panels.hide();
      else menuBack();
      return;
    }
    if (action === 'fullscreen') return void toggleFullscreen();
    if (action === 'layerUp' || action === 'layerDown') {
      if (!paused && holdingBuildable()) game.shiftBuildLevel(action === 'layerUp' ? 1 : -1);
      return;
    }
    if (action === 'rotate') {
      if (!paused && game.turnPlacing(playerModel.facing) !== null) sfx('ui');
      return;
    }
    if (action === 'sheet' && !paused) return void sheet.toggle();
    if (action === 'skillSheet' && !paused) {
      if (!isFeatureUnlocked(game, 'skills')) {
        game.toast(FEATURE_UNLOCKS.skills.unlockText);
        return;
      }
      return void openSkillSheet();
    }
    if (action === 'chronicle' && !paused) {
      if (!isFeatureUnlocked(game, 'journal')) {
        game.toast(FEATURE_UNLOCKS.journal.unlockText);
        return;
      }
      hud.seenChronicle = true;
      chronicle.toggle();
      hud.refresh();
      return;
    }
    if (action === 'skills' && !paused) {
      if (!isFeatureUnlocked(game, 'skills')) {
        game.toast(FEATURE_UNLOCKS.skills.unlockText);
        return;
      }
      return void showSkillPad(!touchControls.classList.contains('skills-mode'));
    }
    if (paused || panels.open || bigmap.open || sheet.open || chronicle.open || leaderboard.open) return;
    if (action === 'strike') {
      const need = touchNeed();
      if (need) return void tendNeed(need);
      // Pressing the Attack button with a staff uses live lock-on / drag-aim instead of a stale ground tap.
      if (magicOf(game.held)) tapHold = 0;
      clicked = true;
    }
    else if (action === 'autoNeed') {
      const need = autoNeedAction(game);
      if (need) tendNeed(need);
    }
    else if (action === 'secondary') secondaryAction();
    else if (action === 'inventory') panels.show();
    else if (action === 'skyDive') game.soarDiveAsked = true;
    else if (action === 'interact') interact();
    else if (action === 'map') bigmap.toggle();
    else if (action === 'eat') game.eatFood();
    else if (action === 'drink') game.drinkWater();
    else if (action === 'next' || action === 'previous') game.selected = (game.selected + (action === 'next' ? 1 : 8)) % 9;
    hud.refresh();
  },
});
$('close-pack').addEventListener('click', () => panels.hide());
$('map-close').addEventListener('click', () => bigmap.hide()); // its filters and locate button are the map's own
$('bounty-hud')?.addEventListener('click', () => {
  if (paused || panels.open || sheet.open || chronicle.open || leaderboard.open) return;
  if (!isFeatureUnlocked(game, 'mercenaries')) return;
  openBounty(game, () => hud.refresh());
});

// ---------- main loop ----------
const camTarget = new THREE.Vector3(p.x, playerY, p.z);
// Every number the follow camera keeps from frame to frame. One that is not a number (a NaN from the
// console, say) spreads to the camera's position and from there to game.topAt, which then throws
// every frame after physics and the tick have run, so nothing renders and nothing autosaves.
// camFloor starts at -Infinity on purpose, so only a NaN counts against it.
const cameraFinite = () => [camDist, camYaw, camPitch, distGoal, yawGoal, pitchGoal, fpYaw, fpPitch, under, closeDist, closeDistGoal, closePitch, closePitchGoal, closeReach, cameraInset, bodySize, camTarget.x, camTarget.y, camTarget.z]
  .every(Number.isFinite) && !Number.isNaN(camFloor);
// Put the camera back as it starts, close behind the player, and snap it there rather than easing
// from wherever the bad value left it.
function resetCamera() {
  console.warn('The camera held a value that is not a number; it was reset behind the player.');
  camYaw = yawGoal = Number.isFinite(camYaw) ? camYaw : Number.isFinite(yawGoal) ? yawGoal : 0;
  camPitch = pitchGoal = DEFAULT_PITCH;
  camDist = distGoal = Math.min(ZOOM_MAX, 22);
  fpYaw = camYaw;
  fpPitch = 0;
  under = 1;
  closeDist = closeDistGoal = closeReach = CLOSE.dist;
  cameraInset = 0;
  closePitch = closePitchGoal = CLOSE.pitch;
  bossFrame = bossBack = 0;
  bossPitch = 0;
  bossFov = 72;
  bossTarget = bossBearing = null;
  bodySize = playerModel.armourScale ?? 1;
  camFloor = -Infinity;
  camTarget.set(p.x, p.y + 0.8 * bodySize, p.z);
}
const lookAt = new THREE.Vector3();
const hoverNdc = new THREE.Vector2();
const worldPortrait = (id) => (models.has(id) ? picture(id) : null);
// A villager's face for their hover card: the same 16 x 16 pixel art as the player's own portrait,
// blown up without smoothing and kept, since a village's people never change their looks.
const faces = new Map();
const faceCanvas = Object.assign(document.createElement('canvas'), { width: 16, height: 16 });
const villagerFace = (v) => {
  if (!v.look) return null;
  if (!faces.has(v.id)) {
    drawFace(v.look, faceCanvas);
    const big = Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
    const c = big.getContext('2d');
    c.imageSmoothingEnabled = false;
    c.drawImage(faceCanvas, 0, 0, 64, 64);
    faces.set(v.id, big.toDataURL('image/png'));
  }
  return faces.get(v.id);
};

/**
 * Resolves the live creature, animal, keeper, fish, or mount under the mouse cursor (or screen
 * centre crosshair in pointer-locked first-person mode) for the shared `#tip` hover UI.
 *
 * How it works:
 * Guards against paused menus, open modals, touch mode, camera dragging, and HUD elements above
 * the canvas, then casts a ray through `pickHoverTarget()` and formats the hit via `creatureTip()`.
 *
 * Why this exists:
 * Keeps 3D entity inspection decoupled from `tooltip.js` DOM handling and updates live every frame
 * so moving creatures and changing health bars stay current even when the mouse holds still.
 *
 * Benefits:
 * - Zero overhead when menus or inventory panels are open or during touch play.
 * - Seamlessly supports both third-person mouse hover and first-person crosshair inspection.
 *
 * @param {{ x: number, y: number, hasPointer: boolean }} state - Pointer state from `tooltip.js`.
 * @returns {{ tip: Object, x: number, y: number }|null} Hover card payload and screen anchor, or `null`.
 */
setWorldHover(({ x, y, hasPointer }) => {
  const hide = () => {
    updateHoverMarker(creatureMarker, null);
    return null;
  };
  if (paused || drag) return hide();
  if (front.open || bigmap.open || panels.open || sheet.open || chronicle.open || leaderboard.open) return hide();
  if (touchMode) {
    if (game.inCombat) inspected = null; // combat mode: no details card over the fight
    // no cursor to hover with: the creature last double-tapped, its card above it while it lasts
    const hit = inspectedHit();
    if (!hit) return hide();
    if (!hit.root?.parent || !hit.root.visible) {
      inspected = null;
      return hide();
    }
    if (!inspected.shown) {
      inspected.shown = true;
      sfx('ui');
    }
    const tip = creatureTip(hit, game, { portrait: worldPortrait });
    if (!tip) return hide();
    updateHoverMarker(creatureMarker, hit.root);
    hit.root.getWorldPosition(inspectAnchor);
    inspectAnchor.y += 1.8;
    inspectAnchor.project(camera);
    if (inspectAnchor.z > 1) return hide(); // behind the camera
    return { tip, x: (inspectAnchor.x * 0.5 + 0.5) * innerWidth, y: (-inspectAnchor.y * 0.5 + 0.5) * innerHeight };
  }
  if (document.querySelector('dialog[open]')) return hide();
  const locked = view.active && document.pointerLockElement === canvas;
  if (!locked && (!hasPointer || document.elementFromPoint(x, y) !== canvas)) return hide();
  const ndc = locked || view.active
    ? aimNdc(true, hoverNdc)
    : hoverNdc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
  // the same aim as a swing's (aimHit): looked up once this frame, not twice
  const hit = ndc.equals(aimNdc(view.active, mouse)) ? aimHit() : pickHoverTarget({
    raycaster, camera, ndc, game, animals, enemies, keeperView, fish, vehicles, folk, mercenaries, chunks,
  });
  const tip = creatureTip(hit, game, { portrait: worldPortrait, face: villagerFace });
  if (!tip) return hide();
  updateHoverMarker(creatureMarker, hit.root);
  if (game.inCombat) return null; // combat mode: the foe stays outlined, but no details card covers the fight
  return view.active ? { tip, x: innerWidth / 2, y: innerHeight / 2 } : { tip, x, y };
});

let last = performance.now();
let placeRepeat = 0;
const PLACE_HOLD = 0.25, PLACE_EVERY = 0.2; // seconds: hold before the right button repeats, and between repeats
let swingCooldown = 0, saveTimer = 0, hudTimer = 0, clock = 0, cloudTicks = 0;
let bowCharge = 0; // seconds a bow has been drawn this hold
let bowWasAiming = false; // was the strike held last frame, so a release can loose the arrow
// A Double Burst's camera lunge (Space tapped during a Sonic Boost) lasts as long as its surge. At its height the
// camera trails SONIC_ZOOM_LAG of its own distance behind, so the flyer rushes ahead up the screen.
const SONIC_ZOOM_DURATION = SONIC_BURST.seconds, SONIC_ZOOM_LAG = 0.8;
let sonicZoomTime = 0;
const wingTipSpots = [new THREE.Vector3(), new THREE.Vector3()]; // where the soaring wings' tips are, for their gusts
let steamTimer = 0;
let haze = null; // snow or ash thick enough to close the view in
let stepTimer = 0, wasWinded = false, bubbleTimer = 0;
let wornKey = null; // armor currently shown on the character
let outfitVisualKey = null;
let effectsVisualKey = null;
let enchantVisualKey = null;

chunks.update(p.x, p.z, 9);

/**
 * Synchronizes the weapon attack cursor (`#crosshair`) and target highlight across 3rd-person and 1st-person views.
 *
 * How: Updates `view.setWeaponHeld()` whenever a melee, ranged, or magic weapon is equipped (outside
 * touch 3rd-person auto-aim), checks `isPointerOverGameField()` in 3rd-person view so `#crosshair`
 * only displays over the open game canvas (never over HUD elements or outside the viewport),
 * centers the reticle in 1st person or tracks `mouse` NDC in 3rd person, and toggles `.on-foe` when
 * `aimHit()` rests on an attackable creature or hostile NPC.
 * Why: Players holding a weapon in 3rd person need clear combat reticle feedback on the game field,
 * while hovering HUD widgets (such as the bounty meter, minimap, hotbar, or character bars) must
 * hide the crosshair and restore the themed UI cursor.
 * Benefits:
 * - Shows the attack crosshair strictly on the playable game field in 3rd-person view.
 * - Restores the themed mouse cursor seamlessly whenever hovering any interactive or passive HUD element.
 * - Reuses the per-frame cached `aimHit()` raycast for zero extra raycast cost.
 *
 * @param {boolean} blocked - True when a menu, panel, map, or dialog blocks gameplay.
 * @returns {void}
 */
function syncAttackCursor(blocked) {
  const showWeapon = armed() && !(touchMode && !view.active);
  view.setWeaponHeld(showWeapon);
  const onField = view.active
    ? true
    : isPointerOverGameField({
        clientX: pointerPos.x,
        clientY: pointerPos.y,
        hasPointer: pointerPos.active,
        canvas,
        documentRef: document,
      });
  view.setPointerOnField(onField);
  if (blocked || (!view.active && (!showWeapon || !onField))) {
    crosshairEl.classList.remove('on-foe');
    return;
  }
  if (view.active) {
    crosshairEl.style.left = '';
    crosshairEl.style.top = '';
  } else {
    crosshairEl.style.left = `${(mouse.x * 0.5 + 0.5) * 100}%`;
    crosshairEl.style.top = `${(-mouse.y * 0.5 + 0.5) * 100}%`;
  }
  const hit = armed() ? aimHit() : null;
  crosshairEl.classList.toggle('on-foe', !!hit && tapStrikes(hit));
}

function frame(now) {
  requestAnimationFrame(frame);
  frameNo++;
  // The first animation-frame timestamp can precede the time recorded during startup.
  const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
  if (quality.frame(now - last, { fighting: game.inCombat })) applyGraphics();
  probe.frame(now - last);
  last = now;
  const activePanel = front.open ? front.root : paused ? menu : bigmap.open ? bigmap.root : panels.open ? panels.root : sheet.open ? sheet.root : leaderboard.open ? leaderboard.root : chronicle.open ? chronicle.root : null;
  const modalOpen = !!activePanel || !!document.querySelector('dialog[open]');
  controllers.poll(dt, activePanel);
  view.updateBlocked(modalOpen);
  // a conversation is over once its window (trade, guild or Elder: all dialog.trade) is gone
  if (game.villagers.talking && !document.querySelector('dialog.trade')) game.villagers.talking = null;
  if (!paused) {
    // hit-stop: for a moment after a heavy blow the world and its animation run at feel.timeScale;
    // the camera, the shake and the damage numbers keep real time (render/feel.js)
    step(dt * feel.timeScale(now), dt);
    feel.update(dt);
  }
  firstPersonItem.group.visible = view.active && !modalOpen;
  syncAttackCursor(modalOpen);
  refreshWorldTip();
  if (bigmap.open) return; // the world map covers the whole screen: nothing of the world would show
  // the shake turns the aimed camera for this drawing only, so aim and clicks never wobble with it
  const shaken = !paused && feel.shake(camera);
  renderer.render(scene, camera);
  perfOverlay?.tick(now);
  renderHeldItem();
  if (shaken) feel.unshake(camera);
  bossBar.update(game, camera, dt, renderer.domElement);
  const phoneBossFight = phoneHud.matches && !bossBar.bar.hidden;
  consoleAnnouncer.setBossFight(phoneBossFight);
  hud.setBossFight(phoneBossFight);
  // what is left of this frame's time goes to working out the ground of the chunks to come
  if (travelling && !paused && !naturalPool.workers.length) {
    const spare = quality.target - (performance.now() - now) - 3;
    if (spare > 1) chunks.warm(p.x, p.z, travelling, Math.min(spare, 20), streamView);
  }
  if (paused) buildWhilePaused(now);
}

// While the title card or a menu is up nothing is played, so what is left of each frame builds the world
// round the player: the land (by the workers), the full chunks, the distant ring and the far land. At a
// page load the player waits on the title card, so the view is whole by the time they press Continue.
const PAUSED_BUILD_MS = 12;
function buildWhilePaused(frameStart) {
  if (game.colosseum?.inPit()) return; // the pit has its own view (see step)
  const end = Math.min(frameStart + quality.target - 4, performance.now() + PAUSED_BUILD_MS);
  if (end - performance.now() < 2) return;
  const lv = quality.level, isFull = (cx, cz) => chunks.map.has(cx + ',' + cz);
  streamLand(p.x, p.z, Math.max(lv.radius + 3, lv.distantRadius + 1));
  chunks.update(p.x, p.z, 4, lv.radius, Math.max(1, (end - performance.now()) / 2), streamView, streamView);
  // the distant ring builds one chunk over a few calls: call it again while the frame has time
  for (let i = 0; i < 16 && lv.distantRadius && end - performance.now() > 1; i++) {
    const before = distant.version;
    distant.update(p.x, p.z, { radius: lv.distantRadius, fullRadius: lv.radius, ms: end - performance.now(), heading: streamView, view: streamView, isFull });
    if (distant.reach >= lv.distantRadius * CHUNK && distant.version === before) break;
  }
  farLand.update(p.x, p.z, chunks.version + distant.version);
  outerLand.update(p.x, p.z, farLand.cx + ',' + farLand.cz);
  farLand.mesh.visible = farLand.cx !== null;
  outerLand.mesh.visible = outerLand.cx !== null;
}

// The held item is drawn in a second pass over a cleared depth buffer, so nothing in the world,
// sky, sun, moon or clouds can ever paint over it.
function renderHeldItem() {
  if (!firstPersonItem.group.visible) return;
  const hidden = [];
  for (const child of scene.children) {
    if (child === camera || child.isLight) continue;
    if (child.visible) { child.visible = false; hidden.push(child); }
  }
  const shadowAuto = renderer.shadowMap.autoUpdate;
  renderer.shadowMap.autoUpdate = false;
  const backdrop = scene.background; // a colour background would repaint the whole frame
  scene.background = null;
  renderer.autoClear = false;
  renderer.clearDepth();
  renderer.render(scene, camera);
  renderer.autoClear = true;
  scene.background = backdrop;
  renderer.shadowMap.autoUpdate = shadowAuto;
  for (const child of hidden) child.visible = true;
}

// dt: the world's time this frame (slowed during a hit-stop); realDt: the frame's real time, which the
// camera and the player's turning of it keep, so the view never stalls in a freeze.
function step(dt, realDt = dt) {
  const K = settings.keys;
  clock += dt;
  // movement
  let dx = 0, dz = 0;
  if (!panels.open) {
    dx = (keys.has(K.right) || keys.has('ArrowRight') ? 1 : 0) - (keys.has(K.left) || keys.has('ArrowLeft') ? 1 : 0);
    dz = (keys.has(K.down) || keys.has('ArrowDown') ? 1 : 0) - (keys.has(K.up) || keys.has('ArrowUp') ? 1 : 0);
  }
  dx += controllers.state.x;
  dz += controllers.state.y;
  // a sword art under way holds the body to its stance, dash or charge, and a meteor cast to its circle
  if (game.actives?.blade || game.actives?.meteor || game.actives?.rite?.lock || game.katana.lock) dx = dz = 0;
  const moving = dx !== 0 || dz !== 0;
  const sprintHeld = !panels.open && (keys.has(K.sprint) || controllers.state.sprint);
  const sprinting = moving && sprintHeld && game.canSprint && !game.soaring;
  const boostHeld = game.soaring && sprintHeld;
  const gentleHeld = !panels.open && game.soaring && (keys.has(K.descend) || keys.has('ArrowDown'));
  const swimming = game.swimming;
  // Poseidon's set: holding Sprint in the sea surfs at the speed of flight (see Game.setSurf)
  const surfing = game.setSurf(moving && sprintHeld);
  playerModel.surfing = surfing;
  playerModel.mermaid = swimming && !!game.setPassive.mermaid;
  const riding = game.vehicle;
  playerModel.gliding = game.gliding;
  playerModel.soaring = game.soaring || !!game.actives?.descent;
  playerModel.soarLaunching = !!game.soarLaunch;
  playerModel.sonicBoosting = game.sonicBoosting || game.actives?.descent?.phase === 'leap';
  // a Double Burst squeezes the ring at the feet and throws the wings wide (see PlayerModel.update)
  playerModel.sonicBurstT = game.sonicBoosting && game.sonicBurst ? game.sonicBurst.t : null;
  playerModel.soarDropping = game.soarDropping || game.actives?.descent?.phase === 'plunge';
  playerModel.soarDive = game.soarDropping && playerY - game.standY(p.x, p.z) > 7; // turns upright to land
  playerModel.gracefulDescending = game.gracefulDescending;
  playerModel.descending = game.soarDropping || game.actives?.descent?.phase === 'plunge' || (!game.soaring && !swimming && !riding && p.vy < -3 && !game.gliding);
  playerModel.bladeArt = game.actives?.blade ? { phase: game.actives.blade.phase, t: game.actives.blade.t, air: game.actives.blade.air, time: game.actives.blade.time } : null;
  if (game.actives?.blade) playerModel.facing = Math.atan2(game.actives.blade.ux, game.actives.blade.uz);
  const meteorCast = game.actives?.meteor;
  playerModel.meteorCast = meteorCast ? { phase: meteorCast.phase, t: meteorCast.t, time: meteorCast.time, star: !!meteorCast.star } : null;
  if (meteorCast) playerModel.facing = Math.atan2(meteorCast.ux, meteorCast.uz);
  // the rites (Actives.tickRite) pose the body by beat, and Sovereign form floats it on spread wings
  const rite = game.actives?.rite;
  playerModel.rite = rite?.lock && rite.kind !== 'rift' ? { kind: rite.kind, phase: rite.phase, t: rite.t } : null;
  // Cosmic rift is cast as a meteor is: the hand raised over the head in the channel, then cast down
  if (rite?.kind === 'rift') playerModel.meteorCast = { phase: rite.phase === 'channel' ? 'channel' : 'release', t: rite.t, time: rite.phase === 'channel' ? rite.channel : 0.45, star: false };
  playerModel.armament = !!game.actives?.buffOf?.('armament_haki'); // body and weapon hardened black and crimson
  if (rite?.lock && (rite.ux || rite.uz)) playerModel.facing = Math.atan2(rite.ux, rite.uz);
  playerModel.sovereign = !!game.actives?.buffOf?.('ex_form');
  playerModel.ironSkin = !!game.actives?.buffOf?.('iron_skin'); // a second outline, of iron, outside the glow
  playerModel.seated = !!(riding && VEHICLES[riding.kind]?.mount); // sat astride, not stood on the saddle
  const speed = riding
    ? game.vehicleSpeed(riding, sprintHeld)
    : game.soaring
      ? 9 * game.footSpeedScale * game.sonicSpeedScale
      : game.gliding
        ? 7.5 * game.footSpeedScale
        : (swimming ? (surfing ? SURF_SPEED : 2.4 * game.swimSpeedScale) : game.inWater ? 3.2 * game.swimSpeedScale : sprinting ? 6.5 : 4.2) * game.footSpeedScale * game.katana.walk;
  if (!panels.open) {
    const turn = ((keys.has(K.camLeft) ? 1 : 0) - (keys.has(K.camRight) ? 1 : 0) + controllers.state.turn) * 1.9 * realDt;
    if (view.active) fpYaw += turn;
    else yawGoal += turn;
    if (controllers.state.zoom && !view.active) zoomView(controllers.state.zoom * 22 * realDt);
    if (keys.has(K.camReset)) {
      if (view.active) fpPitch = 0;
      else if (under > 0.5) {
        yawGoal = Math.round(camYaw / (2 * Math.PI)) * 2 * Math.PI;
        closePitchGoal = CLOSE.pitch;
        closeDistGoal = CLOSE.dist;
      } else {
        // unwind to the nearest full turn so the reset takes the short way round
        yawGoal = Math.round(camYaw / (2 * Math.PI)) * 2 * Math.PI;
        pitchGoal = DEFAULT_PITCH;
      }
    }
  }
  const airAimDescent = game.actives?.descent?.airAim ? game.actives.descent : null;
  if (airAimDescent) {
    // Hero Descent aimed in the air: the stick slides the landing mark, not the hovering hero
    if (moving && airAimDescent.phase === 'hover') {
      const len = Math.max(1, Math.hypot(dx, dz)), c = Math.cos(camYaw), s = Math.sin(camYaw);
      const glide = (airAimDescent.range ?? 120) * 0.6 * realDt; // a full push crosses the range in under 2 s
      game.actives.nudgeHeroDescent(((dx * c + dz * s) / len) * glide, ((-dx * s + dz * c) / len) * glide);
    }
  } else if (moving) {
    // Movement is relative to where the camera is looking.
    const movementYaw = view.active ? fpYaw : camYaw;
    const len = Math.max(1, Math.hypot(dx, dz)), c = Math.cos(movementYaw), s = Math.sin(movementYaw);
    const mx = (dx * c + dz * s) / len, mz = (-dx * s + dz * c) / len;
    game.move(mx * speed * dt, mz * speed * dt);
    if (playerModel.swing <= 0) playerModel.facing = Math.atan2(mx, mz);
  }
  // a katana move turns the body to its foe and holds it there; between moves it follows the body
  if (game.katana.busy && !view.active) playerModel.facing = game.katana.facing;
  else game.katana.aim(playerModel.facing);
  if (view.active) playerModel.facing = Math.atan2(-Math.sin(fpYaw), -Math.cos(fpYaw));
  // a rider sits facing where the mount faces (nose along (cos dir, -sin dir)), however it was steered
  else if (riding && VEHICLES[riding.kind]?.mount) playerModel.facing = (riding.dir ?? 0) + Math.PI / 2;
  // Hero Descent: the giant hero hangs above the target facing the camera, striking its pose (see PlayerModel.poseHeroDive)
  playerModel.heroDive = game.actives?.descent ?? null;
  if (game.actives?.descent && game.actives.descent.phase !== 'plunge') playerModel.facing = camYaw;
  const wasGrounded = p.vy === 0;
  // In open water Alt dives and Space rises; submarines keep Shift dive, while flight uses Alt to land gently.
  game.physics(
    dt,
    !panels.open && !game.katana.noJump && (keys.has(K.jump) || controllers.state.jump),
    !panels.open && (controllers.state.dive || (!game.soaring && (keys.has(game.vehicle ? K.sprint : K.descend) || (game.vehicle && controllers.state.sprint)))),
    boostHeld,
    gentleHeld,
  );
  const submerged = game.underwater; // diving, or below the surface in a submarine
  // Poseidon's sea sight: the water stays clear under the surface and turns glassy from above, so the
  // creatures of the deep are seen from a boat or the sky
  const seaSight = !!game.setPassive.seaSight;
  $('underwater').style.opacity = submerged ? Math.min(seaSight ? 0.12 : 0.38, (seaSight ? 0.06 : 0.16) + (game.waterAt(p.x, p.z) - p.y) * 0.03) : 0;
  // and the far land shows the sea floor running on into the distance instead of the surface
  farLand.setSeabed(submerged);
  outerLand.setSeabed(submerged);
  // from below, the surface thins out so the diver and the seabed stay clear
  const waterOpacity = chunks.waterMat.opacity;
  chunks.waterMat.opacity = waterOpacity + ((submerged ? 0.28 : seaSight ? 0.36 : 0.68) - waterOpacity) * Math.min(1, dt * 5);
  distant.waterMat.opacity = chunks.waterMat.opacity;
  farLand.waterOpacity.value = chunks.waterMat.opacity;
  bubbleTimer -= dt;
  if (submerged && bubbleTimer <= 0) {
    bubbleTimer = 0.55;
    particles.burst(p.x, p.y + 1.2, p.z, 0xd8f2ff, 2);
  }
  // a jet ski under way throws up spray from its stern
  if (riding?.kind === 'jetski' && moving && Math.random() < dt * 24) {
    const back = VEHICLES.jetski.halfLength + 0.2, dir = riding.dir ?? 0;
    particles.burst(riding.x - Math.cos(dir) * back, game.waterAt(riding.x, riding.z) + 0.15, riding.z + Math.sin(dir) * back, 0xe8f6ff, 3);
  }
  if (wasGrounded && p.vy > 0 && !game.soaring) sfx('jump');
  // footsteps, quicker when sprinting, plus live water-walk ripples & fire-walk embers
  stepTimer -= dt;
  if (moving && p.vy === 0 && !game.swimming && !game.soaring && !riding && stepTimer <= 0) {
    stepTimer = sprinting ? 0.24 : 0.34;
    if (game.waterWalking) {
      particles.burst(p.x, playerY + 0.08, p.z, 0x8be8ff, 4);
      sfx('splash');
    } else if (game.fireWalking) {
      particles.burst(p.x, playerY + 0.08, p.z, 0xff7b29, 5);
      sfx('step');
    } else {
      sfx('step');
    }
  }
  if ((moving || game.soarDropping) && !riding && Math.random() < dt * (game.sonicBoosting || game.soarDropping ? 36 : 10)) {
    if (game.soarDropping) sparks.one('square', p.x + (Math.random() - 0.5) * 0.9, playerY + 0.4 + Math.random() * 0.8, p.z + (Math.random() - 0.5) * 0.9, game.hasEffect('fireWalk') ? 0xffb347 : 0xc8f6ff, { vy: 6 + Math.random() * 4, life: 0.25, size: 0.14 });
    else if (game.sonicBoosting) sparks.one('square', p.x + (Math.random() - 0.5) * 0.8, playerY + 0.65 + Math.random() * 0.6, p.z + (Math.random() - 0.5) * 0.8, game.hasEffect('fireWalk') ? 0xffb347 : 0xdff6ff, { vy: 0.2, life: 0.18, size: 0.12 });
    else if (game.hasEffect('chillAura')) sparks.aura(p.x, playerY + 0.2, p.z, 0x9beeff, { accent: 0xe6fbff, radius: 0.48, intensity: 0.75 });
    else if (game.hasEffect('light')) sparks.aura(p.x, playerY + 0.25, p.z, 0xffe885, { accent: 0xfff8cc, radius: 0.45, intensity: 0.7 });
  }
  // gusts torn off the tips of the soaring wings: a few while boosting, a gale through a Double Burst
  if (game.sonicBoosting && !riding && playerModel.wings.visible && Math.random() < dt * (game.sonicBurst ? 40 : 12)) {
    const hex = game.hasEffect('fireWalk') ? 0xffc27a : 0xe6fbff;
    for (const tip of playerModel.wingTips(wingTipSpots)) {
      sparks.one('swirl', tip.x + (Math.random() - 0.5) * 0.3, tip.y + (Math.random() - 0.5) * 0.3, tip.z + (Math.random() - 0.5) * 0.3, hex, {
        vx: (Math.random() - 0.5) * 1.2, vy: (Math.random() - 0.5) * 0.8, vz: (Math.random() - 0.5) * 1.2,
        life: 0.28 + Math.random() * 0.2, size: (0.22 + Math.random() * 0.2) * bodySize, spin: 6 + Math.random() * 4,
      });
    }
  }
  if (p.winded && !wasWinded) sfx('winded');
  wasWinded = !!p.winded;
  playerY = p.y;
  if (staffLockTimer > 0) {
    staffLockTimer = Math.max(0, staffLockTimer - dt);
    if (staffLockTimer === 0) staffLock = null;
  }
  const drawSlot = firstPersonItem.draw > 0 ? nextArrowSlot(game.inv.slots) : -1;
  const drawArrowId = drawSlot >= 0 ? game.inv.slots[drawSlot].id : null;
  playerModel.group.position.set(p.x, playerY, p.z);
  playerModel.setDraw(firstPersonItem.draw, drawArrowId); // third-person bow pose and nocked arrow follow first-person draw
  const heldDef = game.held ? ITEMS[game.held.id] : null;
  const heldKind = heldGripKind(heldDef);
  playerModel.setHeld(game.held?.id ?? null, heldKind);
  const katanaView = game.katana.view();
  const swordSwing = swordMotion.prepare(playerModel, settings.swordMotion, swimming, !!riding, katanaView);
  playerModel.update(dt, moving && !riding, speed, swimming, clock, game.submerged, swordSwing);
  playerModel.group.position.y += swordMotion.update(playerModel, settings.swordMotion, dt, { moving: moving && !riding, speed, clock, swimming, riding: !!riding, katana: katanaView });
  if (playerModel.group.visible) {
    katanaSparks.update(playerModel, skillFx, dt, { armament: playerModel.armament, cutting: !!katanaView && katanaView.progress < 1 });
    katanaTrail(playerModel, katanaView, sparks);
  }
  firstPersonItem.setHeld(game.held?.id ?? null, heldKind);
  firstPersonItem.update(dt);
  const worn = game.armor.slots.map((s) => s?.id ?? '').join();
  const shownOutfitId = look.outfit ?? game.outfit?.id ?? '';
  const liveEffects = {
    ...game.activeEffects,
    waterWalk: game.elementalAllowed('waterWalk'),
    fireWalk: game.elementalAllowed('fireWalk'),
  };
  const fxKey = JSON.stringify(liveEffects);
  const enhKey = [game.outfit?.e ?? '', ...game.armor.slots.map((s) => s?.e ?? '')].join(',');
  if (shownOutfitId !== outfitVisualKey) {
    outfitVisualKey = shownOutfitId;
    const shown = effectiveLook();
    playerModel.applyLook(shown);
    firstPersonItem.setLook(shown);
    drawFace(shown);
  }
  if (worn !== wornKey || fxKey !== effectsVisualKey || enhKey !== enchantVisualKey) {
    wornKey = worn;
    effectsVisualKey = fxKey;
    enchantVisualKey = enhKey;
    const back = ARMOR_SLOTS.indexOf('back');
    playerModel.setArmor(game.armor.slots.map((s, i) => (s && i !== back ? ITEMS[s.id].color : null)));
    playerModel.setBag(game.armor.slots[back]?.id ?? null);
    playerModel.setRankArmor(Object.fromEntries(ARMOR_SLOTS.map((slot, i) => {
      const def = ITEMS[game.armor.slots[i]?.id];
      return [slot, EX_SUIT[def?.exSuit] ?? RANK_SET[def?.rankSet] ?? TIER_SET[def?.tierSet] ?? QUEST_SET[def?.questSet] ?? null];
    })));
    playerModel.setWornArmour(game.armor.slots.map((s, i) => (s && i !== back ? s.id : null)));
    const full = game.setProgress.find((s) => s.complete)?.id ?? null;
    playerModel.setAura(full);
    const wingColor = RANK_SET_OF[full]?.glow ?? (game.hasEffect('soar') ? (game.hasEffect('fireWalk') ? 0xffa63a : game.hasEffect('waterWalk') ? 0x52e3ff : 0xc8f4ff) : null);
    playerModel.setWings(wingColor);
    playerModel.setClothingEffects(liveEffects);
    const glowColor = (game.outfit?.e && ENHANCEMENTS[game.outfit.e]?.color)
      ?? game.armor.slots.map((s) => (s?.e ? ENHANCEMENTS[s.e]?.color : null)).find((c) => c != null)
      ?? null;
    playerModel.setEnchantGlow(glowColor);
  }
  playerModel.setTitle(game.titles?.displayTitle ? game.titles.displayTitle() : game.titles?.strongest());
  playerModel.setPresenceAura(game.fear?.auraVisual?.());

  const tickX = p.x, tickY = p.y, tickZ = p.z;
  game.tick(dt, sprinting);
  // The tick can move the player too: knockback, a giant's shove, a sword art's dash, Hero Descent.
  // Carry the model along by as much (keeping the kneel or lift its pose added this frame), so the
  // body is drawn where the camera below is looking, not where it stood before the tick.
  if (p.x !== tickX || p.y !== tickY || p.z !== tickZ) {
    playerModel.group.position.x += p.x - tickX;
    playerModel.group.position.y += p.y - tickY;
    playerModel.group.position.z += p.z - tickZ;
    playerY = p.y;
  }
  // in the air the view reaches much further; back on the ground it closes in again
  const aloft = !!riding?.air && !!VEHICLES[riding.kind]?.fly;
  const descentPhase = game.actives?.descent?.phase ?? null;
  const descentActive = !!descentPhase;
  airView += ((aloft ? 1 : 0) - airView) * ease(aloft ? 0.9 : 2.5, dt);
  if (!aloft && !descentActive && velarisShowcase !== 'overview' && distGoal > ZOOM_MAX) distGoal = ZOOM_MAX;
  // the ground has to keep up with a plane
  // (a few milliseconds of building a frame, so the view fills in without the frame rate stalling;
  // on foot as well, where two new chunks in one frame were a visible hitch on a phone).
  // Travelling fast, the chunks ahead are built first and their ground is worked out in the time
  // frames have to spare (see frame()). In the air a frame builds one chunk while the world stands
  // built aheadTiles ahead of the plane, and more when it falls behind (see build-budget.js).
  heading.x = dt > 0 ? (p.x - lastPos.x) / dt : 0;
  heading.z = dt > 0 ? (p.z - lastPos.z) / dt : 0;
  lastPos.x = p.x;
  lastPos.z = p.z;
  travelling = Math.hypot(heading.x, heading.z) > 8 ? heading : null; // tiles a second: faster than a run
  const chunkStart = performance.now(), chunkCount = chunks.map.size;
  const lv = quality.level;
  chunks.shadowRing = lv.shadowRing;
  // Only the near ring is built in full; the sight beyond it is the far land's (see SIGHT).
  const buildMs = game.flying ? flightBudget(chunks.reachAhead, lv.aheadTiles, touchDevice) : 4;
  // up in the air on anything (an aircraft, the player's own wings, a glide) the world is built wider
  const airborne = aloft || game.soaring || game.gliding || airView > 0.05;
  const fullRadius = airborne ? lv.flyRadius : lv.radius;
  const streamYaw = view.active ? fpYaw : camYaw;
  streamView.x = -Math.sin(streamYaw);
  streamView.z = -Math.cos(streamYaw);
  const distantRadius = !lv.distantRadius ? 0 : airborne ? lv.distantRadius + 4 : lv.distantRadius;
  streamLand(p.x, p.z, Math.max(fullRadius + 3, distantRadius + 1));
  chunks.update(p.x, p.z, game.flying ? 8 : 2, fullRadius, buildMs, streamView, streamView);
  probe.count('chunkMs', performance.now() - chunkStart);
  probe.count('chunkBuilt', Math.max(0, chunks.map.size - chunkCount));
  // the distant ring, on foot only (in the air the full chunks already reach as far), after the full
  // chunks so a stand-in is let go the frame its full chunk is built
  // Down in the Sunken Colosseum's pit the world past the rim is out of sight, so the frame is spent on
  // the pit alone: the distant ring covers the colosseum round its centre and nothing beyond it, and
  // the far land is put away (not rebuilt) once the whole pit is built, until the player climbs back out.
  const pit = game.colosseum?.inPit() ? game.gen.colosseum : null;
  const isFull = (cx, cz) => chunks.map.has(cx + ',' + cz);
  let pitBuilt = false;
  if (pit) {
    const reach = Math.ceil((pit.radius + CHUNK) / CHUNK);
    distant.update(pit.x + 0.5, pit.z + 0.5, {
      radius: reach, fullRadius: -1, ms: Math.max(1, lv.distantMs + 1), heading: null, isFull,
      within: (cx, cz) => Math.hypot(Math.max(0, Math.abs(cx * CHUNK + CHUNK / 2 - pit.x) - CHUNK / 2), Math.max(0, Math.abs(cz * CHUNK + CHUNK / 2 - pit.z) - CHUNK / 2)) <= pit.radius,
    });
    pitBuilt = distant.reach >= reach * CHUNK;
  } else {
    distant.update(p.x, p.z, {
      // in the air it reaches four chunks further, past the wider full ring
      radius: distantRadius, fullRadius, ms: airborne ? lv.distantMs + 1 : lv.distantMs, heading: streamView, view: streamView,
      isFull,
    });
  }
  // (while the pit is still being built the far land stays up, so there is never a hole in it)
  if (!pitBuilt) {
    farLand.update(p.x, p.z, chunks.version + distant.version);
    outerLand.update(p.x, p.z, farLand.cx + ',' + farLand.cz);
  }
  probe.count('distant', distant.map.size);
  farLand.mesh.visible = !pitBuilt && farLand.cx !== null;
  outerLand.mesh.visible = !pitBuilt && outerLand.cx !== null;
  // the sight: from the air (an aircraft or the player's own wings) furthest, then riding, running, walking
  const sightGoal = aloft || game.soaring || game.gliding || game.surfing || descentActive ? SIGHT.air : riding ? SIGHT.ride : sprinting ? SIGHT.run : SIGHT.walk;
  sight += (sightGoal - sight) * ease(1.2, dt);

  // camera
  // A value that is not a number would freeze the game (see cameraFinite): reset and snap instead.
  if (!cameraFinite()) resetCamera();
  // a big skill's camera move (render/skillcam.js): drawn in third person only, never with reduce motion
  // or during a Hero Descent, which has its own view
  const cine = skillCam.update(realDt), cineOn = skillCam.active && !descentActive && !settings.reduceMotion;
  // Ease everything: turning, tilting, zooming and following. Height follows more slowly than
  // position so steps and jumps do not shake the view.
  if (descentActive) {
    descentCameraRestore ??= { dist: distGoal, pitch: pitchGoal, fov: camera.fov, firstPerson: view.active };
    if (view.active) view.set(false);
    if (camera.fov !== 40) {
      camera.fov = 60;
      camera.updateProjectionMatrix();
    }
    // High and nearly straight down over the aim, so the whole range circle shows above the hotbar
    distGoal = descentPhase === 'plunge' ? 266 : DESCENT_VIEW.dist;
    pitchGoal = DESCENT_VIEW.pitch;
  } else if (descentCameraRestore) {
    distGoal = descentCameraRestore.dist;
    pitchGoal = descentCameraRestore.pitch;
    camera.fov = descentCameraRestore.fov;
    camera.updateProjectionMatrix();
    if (descentCameraRestore.firstPerson) view.set(true);
    descentCameraRestore = null;
  }
  const wantUnder = !riding && !descentActive && !bossOverview && velarisShowcase !== 'overview';
  const keeper = game.encounters.active;
  const raidFoe = game.disasters?.creature();
  const nearbyRaid = raidFoe?.hp > 0 && raidFoe.engaged > 0 && Math.hypot(raidFoe.x - p.x, raidFoe.z - p.z) < 60;
  const nextBoss = wantUnder && !view.active
    ? game.greatFoeTarget() ?? (keeper?.engaged && keeper.hp > 0 ? keeper : nearbyRaid ? raidFoe : null)
    : null;
  const frameEase = ease(4, realDt);
  if (nextBoss) {
    const dx = p.x - nextBoss.x, dz = p.z - nextBoss.z;
    if (Math.hypot(dx, dz) > 1) {
      const bearing = Math.atan2(dx, dz);
      const turn = bearing - ((nextBoss === bossTarget ? bossBearing : null) ?? yawGoal);
      // Track the creature's bearing while retaining any orbit the player adds during the fight.
      yawGoal += Math.atan2(Math.sin(turn), Math.cos(turn));
      bossBearing = bearing;
    } else if (nextBoss !== bossTarget) bossBearing = null;
  } else bossBearing = null;
  bossTarget = nextBoss;
  bossFrame = wantUnder && !view.active ? bossFrame + ((bossTarget ? 1 : 0) - bossFrame) * frameEase : 0;
  camYaw += (yawGoal - camYaw) * ease(bossFrame > 0.002 ? 5 : 10, realDt);
  camPitch += (pitchGoal - camPitch) * ease(10, realDt);
  camDist += (distGoal - camDist) * ease(8, realDt);
  const followingPlunge = descentPhase === 'plunge';
  const follow = ease(followingPlunge ? 18 : 9, realDt);
  camTarget.x += (p.x - camTarget.x) * follow;
  camTarget.z += (p.z - camTarget.z) * follow;
  bodySize += ((playerModel.armourScale ?? 1) - bodySize) * ease(3, realDt);
  const cameraFocusY = !descentActive ? playerY + 0.8 * bodySize
    : followingPlunge ? (playerY + (game.actives.descent.ty ?? game.standY(p.x, p.z))) * 0.5 : game.standY(p.x, p.z);
  const cameraFollowRate = !descentActive ? 4 : followingPlunge ? 24 : 8;
  camTarget.y += (cameraFocusY - camTarget.y) * ease(cameraFollowRate, realDt);
  const tileX = Math.floor(p.x), tileZ = Math.floor(p.z);
  // Under rock or down a pit, use the close camera and leave room for the passage.
  const cameraTile = game.gen.tile(tileX, tileZ);
  const caveHere = !riding && (roofed(cameraTile, p.y) || sunk(game.gen, tileX, tileZ, p.y));
  gloom += ((riding ? 0 : gloomAt(game.gen, tileX, tileZ, p.y)) - gloom) * ease(4, realDt);
  // Resolve visibility after any mode change, including the forced view for Hero Descent.
  playerModel.group.visible = !firstPersonPresentation(view.active, riding ? VEHICLES[riding.kind] : null).hidePlayer;
  if (view.active) {
    under = 0;
    cameraInset = 0;
    if (descentLift) {
      descentLift = 0; // back in first person straight after a Hero Descent: no lens shift
      camera.clearViewOffset();
    }
    placeFirstPersonCamera(camera, p, fpYaw, fpPitch, game.gen);
  } else {
    const cp = Math.cos(camPitch);
    CAM_DIR.set(Math.sin(camYaw) * cp, Math.sin(camPitch), Math.cos(camYaw) * cp);
    if (descentActive) {
      const orbit = camDist * Math.cos(camPitch);
      camera.position.set(p.x + Math.sin(camYaw) * orbit, camTarget.y + camDist * Math.sin(camPitch), p.z + Math.cos(camYaw) * orbit);
    } else camera.position.copy(camTarget).addScaledVector(CAM_DIR, camDist);
    // Keep the camera above the terrain. The floor is the highest ground around the camera and is
    // itself eased, so crossing ledges lifts the view gently instead of snapping.
    let floor = -Infinity;
    for (let oz = -1; oz <= 1; oz++) {
      for (let ox = -1; ox <= 1; ox++) floor = Math.max(floor, game.topAt(camera.position.x + ox, camera.position.z + oz)); // rock counts, not the ground alone
    }
    floor += 0.9;
    camFloor = camFloor === -Infinity ? floor : camFloor + (floor - camFloor) * ease(5, realDt);
    camera.position.y = Math.max(camera.position.y, camFloor);
    // Tilted low, the camera also looks upward so the sky fills the view.
    // Hero Descent looks down at the ground just short of the hero (never exactly straight down,
    // where the camera's up would be undefined), so the range circle sits a little above the middle
    if (descentActive) {
      lookAt.set(p.x, camTarget.y, p.z);
    } else {
      lookAt.copy(camTarget);
      lookAt.y += Math.max(0, SKY_PITCH - camPitch) * 13; // gentle enough that the horizon stays in view
    }
    // Under a close roof: down into the tunnel, behind the character, backing away as far as the
    // passage allows and sliding along any rock in the way. The two views are blended while stepping
    // in or out. It turns about the character itself rather than the eased follow point, which can
    // cut a corner of the passage into rock.
    if (descentActive) under = 0;
    // An orbit-to-close blend underground can put the camera inside the rock between the two.
    else if (caveHere && wantUnder) under = 1;
    else under += ((wantUnder ? 1 : 0) - under) * ease(7, realDt);
    closePitch += (closePitchGoal - closePitch) * ease(10, realDt);
    closeDist += (closeDistGoal - closeDist) * ease(8, realDt);
    let bossTop = 0, bossHalfWidth = 0, bossFront = 0;
    const sinYaw = Math.sin(camYaw), cosYaw = Math.cos(camYaw);
    const closeBase = Math.min(closeDist, CLOSE.dist);
    if (bossTarget) {
      const size = ENEMY_KINDS[bossTarget.kind]?.size ?? 2;
      const model = bossTarget === keeper ? (keeperView.body.visible ? keeperView.body : null) : enemies.shown.get(bossTarget.id)?.group;
      if (model) bossCameraBounds(model, camYaw, bossBounds);
      else bossBounds.makeEmpty();
      // Use the posed creature's silhouette, including wings, horns and the Titan rising from its throne.
      bossTop = bossTarget.y + size * (enemies.kinds[bossTarget.kind]?.topY ?? 1.7);
      bossHalfWidth = size;
      if (!bossBounds.isEmpty()) {
        bossTop = bossBounds.max.y;
        bossHalfWidth = (bossBounds.max.x - bossBounds.min.x) / 2;
        bossFront = Math.max(0, bossBounds.max.z - (bossTarget.x * sinYaw + bossTarget.z * cosYaw));
      }
      const dx = p.x - bossTarget.x, dz = p.z - bossTarget.z;
      const separation = Math.hypot(dx, dz), ahead = dx * sinYaw + dz * cosYaw;
      const extent = Math.max((bossTop - bossTarget.y) / 1.7, bossHalfWidth);
      const closeExtra = Math.min(2.8, extent * 3 / (4 + separation));
      // Make room for a huge boss's nearest edge if the hero is already inside its silhouette.
      const fitExtra = ahead >= 0 ? (bossFront + bossHalfWidth * 0.28 + 1 - ahead) / bodySize - closeBase : 0;
      const back = Math.min(10, Math.max(closeExtra, fitExtra));
      bossBack += (back - bossBack) * frameEase;
    }
    const framedPitch = THREE.MathUtils.lerp(closePitch, Math.max(0.04, closePitch - 0.22), bossFrame);
    const framedDist = THREE.MathUtils.lerp(closeDist, closeBase + bossBack, bossFrame) * bodySize;
    if (under > 0.002) {
      const c2 = Math.cos(framedPitch);
      const shoulder = 0.85 * bodySize * bossFrame;
      // Some armour scales the visual body above the player's physical headroom.
      const headY = Math.min(playerY + CLOSE.head * bodySize, ceilingAbove(cameraTile, p.y) - 0.25);
      closeHeadY = closeHeadY === null ? headY : followHeight(closeHeadY, headY, dt);
      if (rockAt(cameraTile, closeHeadY)) closeHeadY = headY;
      closeHead.set(p.x, closeHeadY, p.z);
      const pivot = cameraPivot(game.gen, closeHead);
      closePivot.set(pivot.x, pivot.y, pivot.z);
      closeDir.set(
        sinYaw * c2 * framedDist + cosYaw * shoulder,
        Math.sin(framedPitch) * framedDist,
        cosYaw * c2 * framedDist - sinYaw * shoulder,
      );
      const arm = closeDir.length();
      closeDir.divideScalar(arm);
      // Rock in the way brings the camera in quickly but not in one frame, so tight passages and
      // bumpy walls do not jolt the view; it eases back out as the room opens.
      const spot = cameraSpot(game.gen, pivot, closeDir, arm);
      closePos.set(spot.x - pivot.x, spot.y - pivot.y, spot.z - pivot.z);
      const room = closePos.length();
      closeReach += (room - closeReach) * ease(room < closeReach ? 18 : 6, realDt);
      if (room > 1e-4) closePos.multiplyScalar(closeReach / room);
      closePos.add(closePivot);
      const k = under * under * (3 - 2 * under);
      camera.position.lerp(closePos, k);
      // A shaft can leave room above the player but none behind them. Keep some forward aim
      // when the arm shortens horizontally, so lookAt never points straight down and flips.
      const horizontalReach = Math.hypot(closePos.x - closePivot.x, closePos.z - closePivot.z);
      closeLook.copy(closePivot).addScaledVector(closeDir, -Math.max(0, 1 - horizontalReach));
      if (bossFrame > 0.002) {
        const heroDepth = (closePos.x - p.x) * sinYaw + (closePos.z - p.z) * cosYaw;
        if (bossTarget) {
          const dx = p.x - bossTarget.x, dz = p.z - bossTarget.z;
          const forward = dx * sinYaw + dz * cosYaw;
          const separation = Math.hypot(dx, dz);
          const facing = separation < 1 ? 1 : THREE.MathUtils.smoothstep(forward / separation, 0, 0.8);
          const lens = bossCameraLens(closePos.y, playerY, heroDepth, bossTop, heroDepth + forward - bossFront * 0.75, bossHalfWidth, camera.aspect);
          bossPitch += (THREE.MathUtils.lerp(-framedPitch, lens.pitch, facing) - bossPitch) * frameEase;
          bossFov += ((72 + (lens.fov - 72) * facing) - bossFov) * frameEase;
        }
        const pitch = THREE.MathUtils.clamp(bossPitch - (closePitch - CLOSE.pitch), -1.25, 1.25);
        const aimReach = Math.max(1, heroDepth);
        bossLook.set(closePos.x - sinYaw * aimReach, closePos.y + Math.tan(pitch) * aimReach, closePos.z - cosYaw * aimReach);
        closeLook.lerp(bossLook, bossFrame);
      } else {
        bossPitch = 0;
        bossFov = 72;
        bossBack = 0;
      }
      lookAt.lerp(closeLook, k);
    } else {
      closeReach = framedDist;
      closeHeadY = null; // back in the close view, start from the head itself rather than an old height
    }
    // From far above a narrow view is right; from three tiles behind, it would show little but the
    // back of a head. Underground the view widens.
    // The close view also needs a nearer clip plane so a wall a hand's breadth away stays intact.
    const closeK = under > 0.002 ? under * under * (3 - 2 * under) : 0;
    // Double Burst (Space tapped during a Sonic Boost): out fast as the surge hits, back slowly as it fades
    let burstLunge = 0;
    if (sonicZoomTime > 0 && !descentActive) {
      sonicZoomTime = Math.max(0, sonicZoomTime - realDt);
      const phase = 1 - sonicZoomTime / SONIC_ZOOM_DURATION;
      burstLunge = phase < 0.2 ? Math.sin((phase / 0.2) * Math.PI * 0.5) : 0.5 + 0.5 * Math.cos(((phase - 0.2) / 0.8) * Math.PI);
    }
    if (settings.reduceMotion) burstLunge = 0; // reduce motion: no camera lunge
    // a skill's camera move is left out in a cave or tunnel, where the camera has no room to swing
    const cineK = cineOn && !caveHere ? 1 : 0;
    sprintView = sprintViewShare(sprintView, sprinting && moving && !riding && !game.inWater && !game.soaring && !game.gliding, dt);
    const wide = descentActive ? DESCENT_VIEW.fov : 35 + (37 + (bossFov - 72) * bossFrame + SPRINT_VIEW.widen * sprintView) * closeK + 12 * burstLunge + cine.fov * cineK, near = 0.5 - 0.4 * closeK;
    if (Math.abs(camera.fov - wide) > 0.01 || Math.abs(camera.near - near) > 0.001) {
      camera.fov = wide;
      camera.near = near;
      camera.updateProjectionMatrix();
    }
    // Hero Descent lifts the picture so the range circle clears the hotbar
    const liftGoal = descentActive ? DESCENT_VIEW.lift : 0;
    if (liftGoal || descentLift) {
      descentLift = Math.abs(liftGoal - descentLift) < 0.002 ? liftGoal : descentLift + (liftGoal - descentLift) * ease(6, realDt);
      if (descentLift) camera.setViewOffset(innerWidth, innerHeight, 0, descentLift * innerHeight, innerWidth, innerHeight);
      else camera.clearViewOffset();
    }
    // The flyer shoots ahead: the camera and its aim trail back along the line of flight, so the
    // character rushes away up the screen, then the camera catches up and centres them again.
    if (burstLunge > 0) {
      const back = burstLunge * SONIC_ZOOM_LAG * camera.position.distanceTo(lookAt);
      const fx = Math.sin(playerModel.facing), fz = Math.cos(playerModel.facing);
      camera.position.x -= fx * back;
      camera.position.z -= fz * back;
      lookAt.x -= fx * back;
      lookAt.z -= fz * back;
      camera.position.y = Math.max(camera.position.y, camFloor);
    }
    // A big skill's camera move: turned round the hero, tilted, nearer or farther, and looking part of
    // the way toward where the skill lands. It is laid over the player's own view, so it always comes back.
    if (cineK > 0) {
      CINE_PIVOT.copy(lookAt);
      const at = skillCam.at, f = at ? cine.focus * cineK : 0;
      if (f) CINE_PIVOT.set(lookAt.x + (at.x - lookAt.x) * f, lookAt.y + (at.y + 1 - lookAt.y) * f, lookAt.z + (at.z - lookAt.z) * f);
      const ox = camera.position.x - lookAt.x, oy = camera.position.y - lookAt.y, oz = camera.position.z - lookAt.z;
      const r = Math.hypot(ox, oy, oz) || 1, dist = r * (1 + (cine.dist - 1) * cineK);
      let yaw = Math.atan2(ox, oz) + cine.yaw * cineK;
      // front: round to the hero's face (the camera stands on the side they face)
      if (cine.front) yaw += Math.atan2(Math.sin(playerModel.facing - yaw), Math.cos(playerModel.facing - yaw)) * cine.front * cineK;
      CINE_PIVOT.y += cine.lift * cineK;
      const pitch = Math.min(1.45, Math.max(-0.35, Math.atan2(oy, Math.hypot(ox, oz)) + cine.pitch * cineK));
      CINE_DIR.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      // swung toward a cliff or a wall, it slides along the rock as the follow camera does; from a point
      // with no room at all (the view drawn toward a skill landing behind a hill) it keeps its line
      const spot = cameraSpot(game.gen, CINE_PIVOT, CINE_DIR, dist);
      if (spot.reach > 0.5) camera.position.set(spot.x, spot.y, spot.z);
      else camera.position.copy(CINE_PIVOT).addScaledVector(CINE_DIR, dist);
      camera.position.y = Math.max(camera.position.y, game.topAt(camera.position.x, camera.position.z) + 0.9);
      lookAt.copy(CINE_PIVOT);
      // look: the gaze tips up from where the camera stands, toward something in the sky
      if (cine.look) {
        const lx = lookAt.x - camera.position.x, ly = lookAt.y - camera.position.y, lz = lookAt.z - camera.position.z;
        const flat = Math.hypot(lx, lz) || 1e-3, reach = Math.hypot(flat, ly), up = Math.min(1.35, Math.atan2(ly, flat) + cine.look * cineK);
        lookAt.set(camera.position.x + (lx / flat) * Math.cos(up) * reach, camera.position.y + Math.sin(up) * reach, camera.position.z + (lz / flat) * Math.cos(up) * reach);
      }
      // track: the gaze follows a falling meteor down; once it has landed it stays on where it was last seen,
      // so easing off the track never jumps
      if (cine.track > 0) {
        if (skillFx.meteorHead) CINE_TRACK.copy(skillFx.meteorHead), cineTracking = true;
        if (cineTracking) lookAt.lerp(CINE_TRACK, Math.min(1, cine.track * cineK));
      } else cineTracking = false;
    }
    if (!descentActive && !cineK && !bossOverview && velarisShowcase !== 'overview' && playerModel.group.visible) {
      // A low wall can clear the player's head while still hiding most of their body.
      followAim.set(p.x, playerY + 0.8 * bodySize, p.z);
      followFocus.copy(followAim);
      if (under > 0.5) followFocus.set(closePivot.x, Math.min(closePivot.y, followAim.y), closePivot.z);
      // Only the ground stops the camera. Trees, walls, props and roofs are seen through instead
      // (see addSeeThrough below), so the camera never bumps in and out among them. The camera
      // never jumps up over the head to look down, at any zoom.
      const obstacles = chunks.nearTerrain(p.x, p.z);
      const clearance = Math.max(0.25, camera.near * 1.8);
      const distance = camera.position.distanceTo(followFocus);
      cameraInset = followCameraInset(followFocus, camera.position, obstacles, cameraInset, realDt, clearance);
      if (cameraInset > 0.001 && distance > 0) {
        camera.position.lerp(followFocus, Math.min(1, cameraInset / distance));
        lookAt.lerp(followAim, Math.min(1, cameraInset));
      }
      if (under > 0.5 && camera.position.distanceTo(closeHead) < 0.9) playerModel.group.visible = false;
    } else cameraInset = 0;
  }
  {
    const want = !view.active && !descentActive && playerModel.group.visible ? 1 : 0;
    seeThrough += (want - seeThrough) * ease(want ? SEE_THROUGH.rateOn : SEE_THROUGH.rateOff, realDt);
    const u = chunks.seeThrough;
    u.uSeeAmount.value = seeThrough < 0.01 ? 0 : seeThrough;
    u.uSeeFrom.value.copy(camera.position);
    u.uSeeTo.value.set(p.x, playerY + 0.9 * bodySize, p.z);
    u.uSeeFloor.value = playerY + SEE_THROUGH.floorLift;
    u.uSeeRadius.value = SEE_THROUGH.radius * bodySize;
    u.uSeeStop.value = SEE_THROUGH.stop * bodySize;
  }
  // (the shake is a turn of the aimed camera while the frame is drawn: see frame() and render/feel.js)
  if (!view.active) camera.lookAt(lookAt);
  camera.updateMatrixWorld();

  tapHold -= dt;
  target = panels.open ? null : currentTarget();
  const hideTileBox = armed() || (game.inCombat && !ITEMS[game.held?.id]?.lay);
  marker.visible = !!target?.reach && !hideTileBox && !pieceSpot(); // a piece's own shape shows where it goes
  if (marker.visible) {
    const tt = game.gen.tile(target.x, target.z);
    marker.position.set(target.x + 0.5, (tt.water && game.submerged ? tt.bed : game.baseAt(target.x, target.z)) + 0.04, target.z + 0.5);
  }
  // the block outline: where a laid block would go, or the piece a swing would take
  const layHeld = !!ITEMS[game.held?.id]?.lay;
  const aimed = layHeld ? target?.block ?? target?.lay : target?.block, laying = !!aimed && layHeld;
  const torching = !!aimed && game.held?.id === 'torch' && game.torchSpot(aimed);
  const digging = !!aimed && !laying && !torching && game.minesGround(aimed);
  blockMarker.visible = !hideTileBox && (laying || digging || !!torching);
  let cracked = null; // [progress, x0, y0, z0, x1, y1, z1] of what is being broken
  if (torching) {
    // where the torch would stand or hang
    blockMarker.position.set(torching.x + 0.5, torching.y + 0.75, torching.z + 0.5);
    blockMarker.scale.set(0.4, 1.5, 0.4);
    blockMarker.material.color.setHex(game.torchProblem(aimed) ? 0xff6a5a : 0xffffff);
    marker.visible = false;
  } else if (blockMarker.visible) {
    const [y0, y1] = laying ? [aimed.oy, aimed.oy + blockHeight(game.held?.id)] : game.pieceAt(aimed);
    const ok = laying ? !game.placeBlockProblem(aimed) : !game.mineProblem(aimed);
    blockMarker.position.set((laying ? aimed.ox : aimed.x) + 0.5, (y0 + y1) / 2, (laying ? aimed.oz : aimed.z) + 0.5);
    blockMarker.scale.set(1.02, y1 - y0 + 0.02, 1.02);
    blockMarker.material.color.setHex(ok ? 0xffffff : 0xff6a5a);
    marker.visible = false; // the box says it all
    if (digging) cracked = [game.breakProgress(aimed), aimed.x, y0, aimed.z, aimed.x + 1, y1, aimed.z + 1];
  } else if (target) {
    // what a swing would take there: a castle wall or window, a door, a floor, a roof piece, a rock,
    // on whichever storey is aimed at. A tree keeps the frame on the ground: its box would fill the view.
    const piece = swingPiece(game, target.x, target.z, target.level ?? game.levelAt(target.x, target.z) ?? 0);
    if (piece && !(piece.kind === 'object' && piece.obj.t.startsWith('tree_'))) {
      const { min, max } = pieceBox(models, game.world, piece, target.x, target.z);
      blockMarker.position.set((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
      blockMarker.scale.set(max[0] - min[0] + 0.03, max[1] - min[1] + 0.03, max[2] - min[2] + 0.03);
      blockMarker.material.color.setHex(target.reach ? 0xffffff : 0xff6a5a);
      blockMarker.visible = true;
      marker.visible = false;
      if (piece.kind === 'object') cracked = [game.breakProgress(null, target.x, target.z, target.level ?? game.levelAt(target.x, target.z) ?? 0), ...min, ...max];
    }
  }
  showCracks(...(cracked ?? [null]));
  updateGhost();
  swingCooldown -= dt;
  // holding the Place button keeps building as you walk: floors and walls go down in a row
  placeNote -= dt;
  placeRepeat -= dt;
  if (controllers.state.place && placeRepeat <= 0 && (holdingBuildable() || layHeld) && !panels.open && !bigmap.open) {
    const spot = layHeld ? target?.block ?? target?.lay : null;
    // a block that cannot go down yet is tried again each frame, so one held through a jump lands under the feet
    if (layHeld ? spot && !game.placeBlockProblem(spot) : canPlaceAimed()) {
      placeRepeat = 0.22;
      secondaryAction();
    }
  }
  // Jump and place: the block that waited for the feet to clear goes down, or is given up.
  if (feetLay) {
    feetLay.left -= dt;
    const why = ITEMS[game.held?.id]?.lay ? game.placeBlockProblem(feetLay.block) : 'gone';
    if (!why) {
      game.secondary(feetLay.block.ox, feetLay.block.oz, true, playerModel.facing, feetLay.block);
      hud.refresh();
    }
    if (why !== 'You are standing there' || feetLay.left <= 0) feetLay = null;
  }
  // Holding the right button with blocks or pieces in hand keeps placing, as in Minecraft: the
  // first goes down after a short hold, then one every PLACE_EVERY s wherever the cursor points.
  if (drag?.button === 2 && !drag.guard && !paused && !panels.open && !bigmap.open && (layHeld || holdingBuildable())) {
    const looking = drag.moved && document.pointerLockElement !== canvas; // a drag that turns the view is not a hold
    drag.held = (drag.held ?? 0) + dt;
    if (!looking && drag.held >= PLACE_HOLD && placeRepeat <= 0) {
      const spot = layHeld ? target?.block ?? target?.lay : null;
      // what cannot go down yet is tried again each frame, as in Minecraft: a block held through
      // a jump goes under the feet the moment they are clear
      if (layHeld ? spot && !game.placeBlockProblem(spot) : canPlaceAimed()) {
        placeRepeat = PLACE_EVERY;
        secondaryAction();
        drag.placed = true;
      }
    }
  }
  // A sword art holds the hands for about a second (game.actives.blade). A tap made then is not lost:
  // it is kept, and swings the moment the art lets go, if it came within the art's last USE_BUFFER s.
  const bladeLock = !!game.actives?.blade;
  if (clicked && bladeLock) {
    clickBuffered = clickBuffered >= 0 ? clickBuffered + dt : 0;
    if (clickBuffered > USE_BUFFER) {
      clicked = false; // too early to mean the next swing
      clickBuffered = -1;
    }
  } else clickBuffered = -1;
  const wantUse = (lmb || (clicked && !bladeLock) || controllers.state.strike) && !panels.open && !bigmap.open && !sheet.open && !chronicle.open && !leaderboard.open && !front.open;
  if (swingCooldown <= 0 && !bladeLock) clicked = false;
  // Part 2 of Hero Descent: clicking while paused high above confirms the plunge onto the adjusted target.
  if (game.actives?.descent?.phase === 'hover' && wantUse && swingCooldown <= 0) {
    const desc = game.actives.descent;
    const aim = desc.airAim ? { x: desc.tx, z: desc.tz } : skillAim(null, desc.range ?? 120);
    if (game.actives.confirmHeroDescent(desc.airAim ? {} : aim)) {
      playerModel.facing = Math.atan2(aim.x - p.x, aim.z - p.z);
      swingCooldown = 0.25;
      clicked = false;
    }
  }
  const descentBusy = !!game.actives?.descent || !!game.actives?.blade || !!game.actives?.meteor || !!game.actives?.rite?.lock;
  // A katana fights in its stance (game/katana-stances.js). Middle and high: held or clicked, the next
  // cut of the chain; with no foe in reach it still cuts, and the swing works the tile as any blade's.
  // Sheathed: press to charge, let go to dash, press again just after to snap; it never works a tile.
  const katana = game.katana;
  const katanaFights = katana.armed && !descentBusy && !riding && !game.swimming && !game.soaring && !game.gliding;
  const strikeDown = (lmb || controllers.state.strike) && wantUse;
  let katanaTook = false;
  if (katanaFights && katana.stance === 'sheathed') {
    if (wantUse && !katanaWasDown) katana.press(playerModel.facing); // wantUse keeps a quick tap; `clicked` is already spent here
    if (!strikeDown && katana.charge) katana.release();
    katanaTook = wantUse;
    if (clicked) clicked = false;
  } else if (katanaFights && wantUse) {
    katana.press(playerModel.facing);
    katanaTook = !!katana.foeAhead(katana.spec.reach + 2);
  } else if (!katanaFights && katana.charge) katana.release();
  katanaWasDown = katanaFights && wantUse;
  // A bow or crossbow in hand: hold to draw (or it reloads itself), let go to loose an arrow. This
  // replaces the melee swing while a ranged weapon is held.
  const ranged = !descentBusy && rangedOf(game.held);
  if (ranged) {
    const full = ranged.reload ? 1 : readyTime(game.held);
    if (ranged.reload) {
      firstPersonItem.setDraw(0); // a crossbow shows no draw; it fires when ready
      if (wantUse && swingCooldown <= 0 && !riding && game.canShoot) {
        game.shoot(rangedAim(), 1);
        firstPersonItem.startShot();
        sfx('shoot');
        swingCooldown = full;
      }
    } else if (wantUse && !riding && game.canShoot) {
      bowCharge = Math.min(full, bowCharge + dt);
      const share = full > 0 ? bowCharge / full : 1;
      const slot = nextArrowSlot(game.inv.slots);
      const arrowId = slot >= 0 ? game.inv.slots[slot].id : null;
      firstPersonItem.setDraw(share, arrowId, arrowId ? itemModels.get(arrowId) : null);
      const aim = rangedAim();
      playerModel.facing = Math.atan2(aim.x - p.x, aim.z - p.z); // turn to face the shot
      bowWasAiming = true;
    } else if (bowWasAiming) {
      const share = full > 0 ? Math.min(1, bowCharge / full) : 1;
      game.shoot(rangedAim(), share);
      firstPersonItem.startShot();
      sfx('shoot');
      bowCharge = 0;
      bowWasAiming = false;
      swingCooldown = 0.2;
    } else {
      bowCharge = 0;
      firstPersonItem.setDraw(0);
    }
  } else {
    bowCharge = 0;
    bowWasAiming = false;
    firstPersonItem.setDraw(0);
  }
  // A magic staff or scepter in hand: click or hold LMB (or touch Attack / drag-aim) to cast long-range magic.
  const magic = !descentBusy && magicOf(game.held);
  if (magic && wantUse && swingCooldown <= 0 && !riding && game.canShoot) {
    const aim = staffAim(magic);
    if (game.castWeapon(aim)) {
      if (aim.body) {
        staffLock = aim.body.enemy ?? aim.body.keeper ?? aim.body.soldier ?? aim.body.animal ?? staffLock;
        staffLockTimer = 4.0;
      }
      firstPersonItem.startSwing('attack', 0.22);
      playerModel.facing = Math.atan2(aim.x - p.x, aim.z - p.z);
      playerModel.startSwing('attack');
      sfx('magic');
      swingCooldown = magic.cd * (game.held.e === 'swift' ? 2 / 3 : 1);
    } else {
      swingCooldown = 0.25;
    }
  }
  // in a tank the gun follows the cursor, and a click fires it (once it has reloaded)
  if (riding && VEHICLES[riding.kind].cannon && !panels.open) {
    const aim = cannonAim();
    game.aimCannon(aim);
    if (wantUse) game.fireCannon(aim);
  }
  // a vehicle under the cursor is picked back up with a click (not while riding it)
  if (wantUse && !ranged && !magic && swingCooldown <= 0 && !riding && target) {
    // the cursor has to be on it and the player beside it, wherever along its length that is
    const v = game.vehicles.find((x) => (VEHICLES[x.kind].fly ? Math.hypot(x.x - target.px, x.z - target.pz) < 2 : footprintDistance(x, target.px, target.pz) < 0.4) && footprintDistance(x, p.x, p.z) < 2);
    if (v) {
      swingCooldown = 0.4;
      game.pickupVehicle(v);
      hud.refresh(); // the cooldown just set keeps this click from also swinging at something
    }
  }
  const meleeWeapon = !ranged && !magic && !!ITEMS[game.held?.id]?.weapon;
  const foe = wantUse && !katanaTook && !descentBusy && !ranged && !magic && swingCooldown <= 0 && !riding ? pickFoe() : null;
  if (foe) {
    swingCooldown = game.swingTime;
    hitColor = 0x6b4f9a;
    hitSound = 'hit';
    pendingSwingKind = 'attack';
    swingEventFired = false;
    if (foe.fish) {
      fish.hit(foe.fish);
      game.give('raw_fish', 1);
      game.wearTool();
      game.emit('swing', { x: foe.x - 0.5, z: foe.z - 0.5 });
      particles.burst(foe.x, foe.fish.y, foe.z, 0xf2a03d, 6);
      sfx('hit');
    } else if (foe.animal) {
      game.wildlife.hit(foe.animal); // it bolts when hit and leaves its drops when it falls
      sparks.burst(foe.x, game.ground(foe.x, foe.z) + 0.6, foe.z, 0xff5a4a, 8, 2.6); // a red burst marks the blow
      feedback('medium'); // its 'hit' carries no creature, so the blow's weight is given here
    } else if (foe === game.encounters.active) {
      // a blow that lands on a keeper throws sparks in its own colour, a red flash of impact, and a jolt
      if (game.encounters.strike(game, foe)) {
        sparks.burst(foe.x, foe.y + 1.2, foe.z, foe.spec.accent, 14, 4);
        sparks.burst(foe.x, foe.y + 1.2, foe.z, 0xff4a3a, 10, 3.2);
        feedback('large', { x: foe.x, y: foe.y + 1.2, z: foe.z }, foe.spec.accent); // a keeper is a boss
      }
    } else if (foe.mercenary) {
      game.strikeMercenary(foe.mercenary);
      sparks.burst(foe.x, foe.y + 1, foe.z, 0xff3b3b, 10, 2.8);
    } else if (foe.soldier) {
      game.strikeSoldier(foe.soldier);
      sparks.burst(foe.x, foe.y + 1, foe.z, 0xff5a4a, 8, 2.6);
    } else {
      game.attack(foe);
      sparks.burst(foe.x, foe.y + 0.6, foe.z, 0xfff6e3, 8);
    }
    if (!swingEventFired) {
      playerModel.startSwing();
      if (view.active) firstPersonItem.startSwing('attack', game.swingTime);
    }
    pendingSwingKind = null;
  } else if (wantUse && !katanaTook && !descentBusy && !ranged && canSwing() && swingCooldown <= 0 && !riding) {
    swingCooldown = game.swingTime;
    const obj = target.level ? game.world.getAt(target.x, target.z, target.level) : game.world.get(target.x, target.z);
    hitColor = obj ? colorFor(obj.t) : 0xffffff;
    hitSound = !obj ? 'pick' : obj.t.startsWith('tree_') ? 'chop' : OBJECTS[obj.t].tool === 'pickaxe' ? 'mine' : OBJECTS[obj.t].hp ? 'hit' : 'pick';
    const kind = resolveSwingKind(false);
    pendingSwingKind = kind;
    swingEventFired = false;
    game.primary(target.x, target.z, target.block, target.level);
    if (!swingEventFired && (view.active || meleeWeapon)) {
      playerModel.startSwing();
      if (view.active) firstPersonItem.startSwing(kind, game.swingTime);
    }
    pendingSwingKind = null;
  } else if (wantUse && !katanaTook && !descentBusy && !ranged && !magic && swingCooldown <= 0 && !riding) {
    overNote();
    if (view.active) {
      swingCooldown = game.swingTime;
      const kind = resolveSwingKind(false);
      playerModel.startSwing();
      firstPersonItem.startSwing(kind, game.swingTime);
    } else if (meleeWeapon) {
      swingCooldown = game.swingTime;
      playerModel.startSwing('attack');
    }
  }

  chunks.time.value = clock;
  const aboveGround = Math.min(AIR_VIEW.maxHeight, Math.max(0, playerY - game.topAt(p.x, p.z)));
  // the far land is there before the fog opens: until both rings are first built the haze stays close
  // (in the colosseum's built pit the far land is put away, and the haze only has to clear the far side)
  const farReady = pitBuilt ? 300 : outerLand.cx !== null ? sight : farLand.cx !== null ? Math.min(sight, 300) : 120;
  // Keep the altitude bonus from exposing the edge of the mesh while the horizon builds.
  const fogLimit = pitBuilt || outerLand.cx !== null ? OUTER_RADIUS - 48
    : farLand.cx !== null ? farLand.radius - 48 : farReady;
  sky.update(game.time, p.x, playerY, p.z, camDist, camera.position, clock, game.raining, haze, gloom, farReady + aboveGround * AIR_VIEW.perMetre, fogLimit);
  chunks.setGlow(sky.dome.material.uniforms.stars.value); // windows light up as the stars come out
  // Hero Descent aims from above the clouds: they are cleared away so the circle and the creatures in it show
  for (const { mesh } of sky.cloudGroups) mesh.visible = !game.actives?.descent;
  fires.update(chunks.fires(), p.x, p.z, clock, game.isNight);
  // a held torch or radiant outfit/starlight enchantment lights the way
  const lit = (game.held && ITEMS[game.held.id].light) || game.hasEffect('light');
  torch.position.set(p.x, playerY + 1.7, p.z);
  // a submarine carries its own lamp
  const lamp = riding && riding.kind === 'submarine';
  torch.intensity = lamp ? 12 : lit ? (game.isNight || gloom > 0.3 ? 9 : 2) * (1 + Math.sin(clock * 12) * 0.06) : 0;
  setNight(game.isNight);
  setMusicMood(resolveMusicMood(game));
  waterWork(dt);
  particles.update(dt);
  sparks.update(dt);
  skillFx.reduceFlash = settings.reduceFlash; // the comfort setting, live from the menu
  skillFx.update(dt, clock);
  heroDescentFx.update(dt, playerModel);
  hakiRadiusUi.update();
  updateSkillGuide();
  chestGlow.update(dt, clock, () => chunks.chests(), p.x, p.z, keenEye());
  lootView.update(clock);
  windmills.update(dt, clock, () => chunks.sails(), p.x, p.z);
  // Avatar: the character stands taller while it lasts
  const grow = game.mod('grow') ? 1.3 : 1;
  if (grow !== 1 || playerModel.grown) {
    playerModel.group.scale.setScalar(grow);
    playerModel.grown = grow !== 1;
  }
  // motes: drifting up each marker's beam, and gathering round a keeper as it winds up a blow
  for (const m of game.markers) {
    if (Math.random() < dt * 5 && Math.hypot(m.x - p.x, m.z - p.z) < 60) sparks.mote(m.x, game.ground(m.x, m.z) + 0.3 + Math.random() * 3, m.z, new THREE.Color(m.color).getHex(), 0.35);
  }
  const stirring = game.encounters.active;
  if (stirring && Math.random() < dt * (stirring.warnings.length ? 26 : stirring.engaged ? 5 : 2)) {
    sparks.mote(stirring.x, stirring.y + 0.4 + Math.random() * 1.6, stirring.z, stirring.spec.accent, 1.3);
  }
  animals.update(dt, clock);
  folk.update(dt);
  mercenaries.update(dt);
  campSmoke.update(dt);
  totemBeams.update(dt);
  enemies.update(dt, clock);
  defences.update(dt, clock);
  keeperView.update(clock);
  fish.update(dt, p.x, p.y, p.z);
  vehicles.update(clock);
  if (playerModel.seated && game.vehicle) {
    const mount = vehicles.meshes.get(game.vehicle.id);
    if (mount) playerModel.group.position.y += mount.position.y - game.vehicle.y;
  }
  shellView.update();
  bigmap.update(playerModel.facing);
  // weather: rain streaks over the view, and the water surface rises and falls a little
  // rain falls as real streaks with splashes; the tallest water is what a drop lands on
  rain.update(dt, game.raining, p.x, playerY, p.z, (x, z) => game.rainTop(x, z));
  // snow thickens toward the heart of the frozen region; ash drifts over the volcanic lands
  const here = game.gen.tile(Math.floor(p.x), Math.floor(p.z));
  snow.update(dt, here.frost > 0 ? Math.min(1, 0.12 + here.frost * 1.15) : 0, p.x, playerY, p.z, clock);
  ash.update(dt, here.heat > 0 ? Math.min(0.6, 0.08 + here.heat * 0.6) : 0, p.x, playerY, p.z, clock);
  // steam rises off the boiling sea around the player
  steamTimer -= dt;
  if (steamTimer <= 0 && here.heat > 0) {
    steamTimer = 0.12;
    const sx = p.x + (Math.random() - 0.5) * 16, sz = p.z + (Math.random() - 0.5) * 16;
    if (game.gen.tile(Math.floor(sx), Math.floor(sz)).boiling) particles.burst(sx, WATER_Y, sz, 0xf2e6dc, 2);
  }
  haze = snow.level > 0.02 ? { level: snow.level * snow.level, color: 0xe8f0f5 } : ash.level > 0.02 ? { level: ash.level * 0.8, color: 0x6b5048 } : null;
  setRain(submerged ? 0 : Math.max(rain.level * (game.rainCovered ? 0.3 : 1), snow.level * snow.level * 0.8)); // the hiss doubles as blizzard wind
  const swell = Math.sin(clock * 1.3) * 0.035;
  for (const c of chunks.map.values()) c.water.position.y = swell;

  hudTimer -= dt;
  if (hudTimer <= 0) {
    hudTimer = 0.25;
    const viewYaw = view.active ? fpYaw : camYaw;
    minimap.draw(viewYaw, playerModel.facing);
    // Live underground Dungeon Floor HUD pill
    let dgPill = document.getElementById('dungeon-hud-pill');
    const dgStat = game.dungeons?.hudStatus?.();
    if (dgStat) {
      if (!dgPill) {
        dgPill = document.createElement('div');
        dgPill.id = 'dungeon-hud-pill';
        document.getElementById('hud')?.append(dgPill);
      }
      dgPill.hidden = false;
      dgPill.className = 'dg-hud-pill' + (dgStat.calamity ? ' calamity' : '');
      const status = dgStat.foesLeft > 0 ? `${dgStat.foesLeft} guardian${dgStat.foesLeft === 1 ? '' : 's'} left` : '✓ Stairs Down Open!';
      dgPill.textContent = `${dgStat.calamity ? '☠' : '⛩'} ${dgStat.title} · ${dgStat.floorText} · ${dgStat.levelText} · ${status}`;
    } else if (dgPill) {
      dgPill.hidden = true;
    }
  waypoints.update(camera, clock);
  compass.draw(viewYaw);
    hud.refresh();
  }
  // while building, the hint names the storey being built on, and touch gets its layer buttons
  const building = holdingBuildable(), label = targetLabel();
  const quiet = touchMode || panels.open, hintTool = quiet ? '' : toolVerb(), hintUse = quiet ? '' : useVerb();
  const flightExtra = game.actives?.descent?.phase === 'hover'
    ? (game.actives.descent.airAim
      ? 'Hero Descent paused above · Move the stick to aim · Attack / Jump / Skill to Slam!'
      : `Hero Descent paused above · Aim target & Click / ${keyName(K.jump)} / Skill to Slam!`)
    : game.soaring && touchMode
      // on touch the line names the buttons, not keys a phone does not have
      ? (game.sonicBoosting
        ? `Sonic Boost ${game.sonicBoost.time.toFixed(1)}s · ${game.sonicBurst ? 'Double Burst!' : 'tap Burst: Double Burst'}`
        : `Hold or tap Boost: Sonic Boost (${game.sonicBoost.time.toFixed(0)}s)`)
    : game.soaring
      ? (game.sonicBoosting
        ? `Sonic Boost ${game.sonicBoost.time.toFixed(1)}s · ${game.sonicBurst ? 'Double Burst!' : `${keyName(K.jump)}: Double Burst`} · Hold ${keyName(K.descend)}: Gentle Land · 2×${keyName(K.jump)}: Slam`
        : `Hold ${keyName(K.descend)}: Gentle Land · 2×${keyName(K.jump)}: Drop Slam · Hold ${keyName(K.sprint)}: Sonic Boost (${game.sonicBoost.time.toFixed(0)}s)`)
      : !quiet && riding && VEHICLES[riding.kind].sprint ? `Hold ${keyName(K.sprint)} to sprint.` : '';
  hud.setHint({ target: label, primary: hintTool === 'Tool' ? '' : hintTool, use: hintUse === 'Use' ? '' : hintUse, extra: building ? storeyName(pieceSpot()?.level ?? game.buildLevel) : flightExtra || katanaHint(K), rotate: canTurn() ? keyName(K.rotate) : '' });
  for (const b of layerButtons) if (b.hidden === building) b.hidden = !building;
  // the Skills button waits for Skills to unlock (Lv 5) AND an active on the bar
  const hasSkills = isFeatureUnlocked(game, 'skills') && game.progress.bar.some(Boolean);
  if (skillToggle.hidden === hasSkills) skillToggle.hidden = !hasSkills;
  if (!hasSkills && touchControls.classList.contains('skills-mode')) showSkillPad(false);
  if (touchMode) {
    setTouchActionButton(toolButton, toolVerb());
    // Use shows only while there is something in reach to use, so the pad is not cluttered with a dead button
    const use = useChoice();
    setTouchActionButton(useButton, use.label);
    const showUse = !!use.run && !game.soaring; // in flight its spot goes to Sky Dive
    if (useButton.hidden === showUse) useButton.hidden = !showUse;
    // Place shows ONLY when holding a placeable/wearable/watering item (never for weapons, food, or flasks)
    const pVerb = placeVerb();
    const showPlace = !!pVerb && !game.soaring;
    if (showPlace) setTouchActionButton(placeButton, pVerb);
    if (placeButton.hidden === showPlace) placeButton.hidden = !showPlace;
    // Contextual Auto Eat / Drink button shows when hungry/thirsty (or beside fresh water) and not holding food/flask
    if (needButton) {
      const aNeed = autoNeedAction(game);
      const showNeed = !!aNeed && !game.soaring;
      if (showNeed) {
        setTouchActionButton(needButton, NEED_LABEL[aNeed]);
        const nextSlot = showPlace ? 'side' : '';
        if (needButton.dataset.slot !== nextSlot) needButton.dataset.slot = nextSlot;
      }
      if (needButton.hidden === showNeed) needButton.hidden = !showNeed;
    }
    // Jump, Dive and Run say what they do on foot, in flight, in the water or in a vehicle, and hide when they do nothing
    const move = movementLabels({
      vehicle: riding ? VEHICLES[riding.kind] : null,
      vehicleAir: !!riding?.air,
      soaring: game.soaring,
      canBoost: (game.flightSpec?.sonicSeconds ?? 0) > 0,
      canSoar: game.canSoar,
      airborne: p.vy !== 0 && !game.swimming,
      swimming: game.swimming,
      submerged: game.submerged,
      waterWalking: game.waterWalking,
      canSurf: game.canSurf,
    });
    // while a Sonic Boost burns, a tap of Jump lights a Double Burst: say so (a tap on Boost keeps it burning)
    const burstReady = game.sonicBoosting && !game.sonicBurst && !riding;
    for (const [button, label] of [[jumpButton, burstReady ? 'Burst' : move.jump], [diveButton, move.dive], [runButton, move.run]]) {
      if (label) setTouchActionButton(button, label);
      if (button.hidden !== !label) button.hidden = !label;
    }
    // the drop-slam a double tap of Jump does in flight, as a button of its own
    const showSkyDive = game.soaring && !game.soarDropping && !riding;
    if (showSkyDive) setTouchActionButton(skyDiveButton, 'Sky Dive');
    if (skyDiveButton.hidden === showSkyDive) skyDiveButton.hidden = !showSkyDive;
    // a Run latched on foot is let go the moment Run comes to mean something else (Boost, Surf), so it
    // does not carry over; a finger held on Boost afterwards is left alone
    if (move.run !== lastRunLabel && lastRunLabel === 'Run') controllers.releaseRun();
    lastRunLabel = move.run;
    // with Use and Sky Dive both away, Run steps into their spot on the arc between Jump and Place
    const runSlot = useButton.hidden && skyDiveButton.hidden ? 'arc' : '';
    if (runButton.dataset.slot !== runSlot) runButton.dataset.slot = runSlot;
  }
  saveTimer += dt;
  if (saveTimer > 30) {
    saveTimer = 0;
    keep();
    // the cloud copy follows every few minutes, and only while the game is being played
    if (++cloudTicks >= 6) {
      cloudTicks = 0;
      syncWorld(game, currentSlot(), true);
    }
  }
}

// One simulated step so the world is visible behind the title menu.
step(0);
requestAnimationFrame(frame);

if (import.meta.env.DEV) {
  // Developers' plane, on the dev server only: P gets in where you stand, and P or F lands it on the
  // nearest open, level ground, where it stays parked. Space climbs, the sprint key sinks, and it
  // crosses the map at many times walking pace.
  const tag = Object.assign(document.createElement('div'), { textContent: 'DEV: plane · endless fuel · Space up · Shift down · P or F to land' });
  Object.assign(tag.style, { position: 'fixed', top: '56px', left: '50%', transform: 'translateX(-50%)', padding: '4px 12px', borderRadius: '10px', background: 'rgba(30,26,20,0.85)', color: '#f2c94c', font: 'bold 13px Nunito, sans-serif', zIndex: 20, display: 'none' });
  document.body.append(tag);
  const showTag = () => (tag.style.display = game.vehicle?.dev ? 'block' : 'none');
  game.on((type) => type === 'ride' && showTag());
  addEventListener('keydown', (e) => {
    if (e.code !== 'KeyP' || e.repeat || paused || /INPUT|TEXTAREA/.test(document.activeElement?.tagName ?? '')) return;
    game.devPlane();
    showTag();
  });
  window.__emberglade = { game, chunks, distant, farLand, naturalPool, camera, scene, view, bigmap, setPaused, setView: (yaw, pitch) => {
    // a missing or non-number angle keeps the one in use (a NaN here once froze every frame after);
    // the tilt is held to the range the player can tilt to
    if (Number.isFinite(yaw)) yawGoal = yaw;
    if (Number.isFinite(pitch)) pitchGoal = Math.max(MIN_PITCH, Math.min(MAX_PITCH, pitch));
    return { yaw: yawGoal, pitch: pitchGoal };
  }, camState: () => ({ camYaw: view.active ? fpYaw : camYaw, camPitch: view.active ? fpPitch : camPitch, camDist, y: camera.position.y, firstPerson: view.active }) };
  window.__emberglade.feel = feel; // hit-stop and shake, for checking them from the console
  window.__emberglade.skillFx = skillFx; // the skills' effects, to hold one beat still for a screenshot
  window.__emberglade.playOpening = () => {
    setPaused(true, { showMenu: false });
    openingCutscene.play(game);
  };
  window.__emberglade.setTouchMode = (on) => {
    touchMode = !!on;
    hud.touchActive = touchMode;
    hud.refresh();
  };

  /**
   * DEV-only URL showcase mode (`?boss=<preset>`) that positions the camera over a real boss arena,
   * wakes the boss, and optionally demonstrates one of its 4 skills with live ground telegraphs
   * without touching any saved game progress.
   *
   * How: Maps preset keys (`legendary`, `griffin`, `dragon_line`, `cyclops_nova`, `jotun_cataclysm`,
   * `titan_slam`) to real world territories or Twelve sites, preloads surrounding chunks, sets an
   * elevated overview orbit angle, and keeps the requested boss skill telegraph active for crisp capture.
   * Why: Enables deterministic visual verification and live screenshots of cleared boss arenas,
   * perimeter rings, and all 4 skill telegraphs in sandboxed browser environments without `page.evaluate`.
   * Benefits:
   * - Zero production bundle overhead (`import.meta.env.DEV` dead-code-eliminated in `vite build`).
   * - Never mutates or overwrites the player's local save (`hasWorld` disabled when `bossShowcase` is set).
   */
  if (bossShowcase) {
    const setupShowcase = () => {
      game.time = 0.25;
      game.rules.enemyDamage = 0;
      game.player.health = game.maxHealth;
      game.player.hunger = 10;
      game.player.thirst = 10;

      const presets = {
        legendary: { mode: 'territory', tier: 'legendary', skill: null, dist: 34, pitch: 0.92, offset: [11, 11] },
        griffin: { mode: 'twelve', id: 'griffin', skill: null, dist: 34, pitch: 0.92, offset: [11, 11] },
        dragon_line: { mode: 'twelve', id: 'dragon', skill: 1, dist: 28, pitch: 0.78, offset: [10, 8] },
        cyclops_nova: { mode: 'twelve', id: 'cyclops', skill: 2, dist: 30, pitch: 0.85, offset: [10, 10] },
        jotun_cataclysm: { mode: 'twelve', id: 'jotun', skill: 3, dist: 28, pitch: 0.82, offset: [10, 10] },
        titan_slam: { mode: 'titan', skill: 0, dist: 34, pitch: 0.82, offset: [12, 12] },
      };
      const cfg = presets[bossShowcase] ?? presets.legendary;
      let cx = 0, cz = 0, boss = null, home = null;

      if (cfg.mode === 'twelve') {
        const s = game.gen.twelve.get(cfg.id);
        if (s) {
          cx = s.x + 0.5; cz = s.z + 0.5;
          home = { x: cx, z: cz };
          p.x = cx + cfg.offset[0]; p.z = cz + cfg.offset[1]; p.y = game.ground(p.x, p.z); p.vy = 0;
          game.twelve.wait = 0;
          game.twelve.tick(1);
          boss = game.enemies.find((e) => e.kind === cfg.id) ?? game.spawnEnemy(cx, cz, cfg.id);
        }
      } else if (cfg.mode === 'titan') {
        const t = game.territories.near(game.gen.heatCentre.x, game.gen.heatCentre.z, 4000).find((x) => !x.sea && (x.tier === 'absolute' || x.tier === 'abomination'))
          ?? game.territories.near(0, 0, 4000).find((x) => !x.sea);
        if (t) {
          cx = t.x; cz = t.z;
          home = { x: cx, z: cz };
          p.x = cx + cfg.offset[0]; p.z = cz + cfg.offset[1]; p.y = game.ground(p.x, p.z); p.vy = 0;
          boss = game.spawnEnemy(cx, cz, 'titan');
          boss.home = t.key;
        }
      } else {
        const t = game.territories.near(0, 0, 3500).find((x) => !x.sea && x.tier === 'legendary');
        if (t) {
          cx = t.x; cz = t.z;
          home = { x: cx, z: cz };
          p.x = cx + cfg.offset[0]; p.z = cz + cfg.offset[1]; p.y = game.ground(p.x, p.z); p.vy = 0;
          game.territories.wait = 0;
          game.territories.tick(1);
          boss = game.enemies.find((e) => e.home === t.key) ?? game.spawnEnemy(cx, cz, t.kind);
        }
      }

      if (boss) {
        boss.x = cx; boss.z = cz; boss.y = game.ground(cx, cz);
        boss.engaged = 999;
        boss.cool = 999;
        boss.slamIn = 999;
      }

      // Preload chunks around the arena and frame the camera from an elevated overview angle
      for (let i = 0; i < 48; i++) chunks.update(cx, cz, 8, 5, 5);
      under = 0;
      camDist = distGoal = cfg.dist;
      camPitch = pitchGoal = cfg.pitch;
      camYaw = yawGoal = 2.35;

      if (boss && cfg.skill !== null) {
        const fireSkill = () => {
          if (!game.enemies.includes(boss)) return;
          boss.x = cx; boss.z = cz; boss.y = game.ground(cx, cz);
          boss.engaged = 999;
          boss.cool = 999;
          boss.slamIn = 999;
          boss.windup = 0;
          game.quakes.length = 0;
          boss.skillIndex = cfg.skill;
          game.castBossSkill(boss, ENEMY_KINDS[boss.kind], p, home);
          // Freeze windup progress partway through so telegraphs glow vividly in screenshots
          for (const q of game.quakes) q.wait = q.span * 0.45;
        };
        fireSkill();
        setInterval(fireSkill, 1400);
      }
    };
    setTimeout(setupShowcase, 300);
  }

  /**
   * DEV-only URL showcase mode (`?velaris=overview|courtyard|quest`) for deterministic visual
   * inspection of the redesigned Gothic citadel of Velaris, its viaduct bridge & bastion keep,
   * its 24 NPCs and interior buildings, and Arch-Confessor Vaelen's Mythical Quest dialog.
   *
   * How: Positions the player and camera at curated vantages around `game.gen.exileCity`, preloads
   * surrounding chunks, populates all 24 Velaris NPCs, and optionally opens `openVelarisQuest`.
   * Why: Allows automated browser visual verification in sandboxed WebView tools without `page.evaluate`.
   * Benefits:
   * - Zero production bundle overhead (`import.meta.env.DEV`) and never touches saved worlds.
   */
  if (velarisShowcase && game.gen.exileCity) {
    const setupVelaris = () => {
      const c = game.gen.exileCity;
      game.time = 0.24;
      game.rules.enemyDamage = 0;
      game.player.health = game.maxHealth;
      game.player.hunger = 10;
      game.player.thirst = 10;
      if (velarisShowcase === 'overview') {
        p.x = c.x + 10;
        p.z = c.z + 24;
        p.y = game.ground(p.x, p.z);
        p.vy = 0;
        under = 0;
        camDist = distGoal = 58;
        camPitch = pitchGoal = 0.52;
        camYaw = yawGoal = 0.45;
        camTarget.set(p.x, p.y + 4, p.z - 16);
      } else if (velarisShowcase === 'quest') {
        game.progress.level = Math.max(game.progress.level, 350);
        p.x = c.questgiver.x;
        p.z = c.questgiver.z + 1.5;
        p.y = game.ground(p.x, p.z);
        p.vy = 0;
        under = 0;
        camDist = distGoal = 9;
        camPitch = pitchGoal = 0.28;
        camYaw = yawGoal = 0;
      } else {
        p.x = c.x + 0.5;
        p.z = c.z + 11;
        p.y = game.ground(p.x, p.z);
        p.vy = 0;
        under = 0;
        camDist = distGoal = 16;
        camPitch = pitchGoal = 0.26;
        camYaw = yawGoal = 0;
      }
      game.revealAround(c.x, c.z, 6);
      game.villagers.scan = 0;
      game.villagers.tick(0.1);
      for (let i = 0; i < 64; i++) chunks.update(c.x + 8, c.z, 10, 5, 5);
      hud.refresh();
      if (velarisShowcase === 'quest') {
        const vaelen = game.villagers.list.find((v) => v.role === 'exile_questgiver') ?? null;
        game.questlines?.note('talk:exile_questgiver', 1);
        openVelarisQuest(game, vaelen, () => hud.refresh());
      }
    };
    setTimeout(setupVelaris, 300);
  }

  // ?arena: the combat playground (dev/arena.js), loaded only when asked for
  if (arenaMode) {
    import('./dev/arena/arena.js').then(({ installArena }) => installArena(game, {
      preload: (x, z) => {
        for (let i = 0; i < 48; i++) chunks.update(x, z, 8, 5, 5);
        under = 0;
      },
      refresh: () => {
        hud.refresh();
        if (sheet.open) sheet.render();
      },
    }));
  }
}
