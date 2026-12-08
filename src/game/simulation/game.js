import { turnedRoof, roofItem } from '../../world/settlements/castle-roofs.js';
import { Encounters } from '../creatures/encounters.js';
import { ENHANCEMENTS, LOOT, fits, enhancementEffects, effectiveLootBonus } from '../equipment/enhance.js';
import { isQuestUnlocked, unlockRuleOf, newlyUnlockedFeatures } from '../progression/unlocks.js';
import { Progress, xpFor, killXp, limitMod, VITALITY_HEALTH, LEVELLED_KILL_SHARE, GREAT_KILL_XP } from '../progression/progress.js';
import { Actives, WEAK_TAKES, WEAK_DEALS, RAGE_DEALS, SOVEREIGN_HOVER } from '../combat/actives.js';
// Passive Fear Aura: lower-level monsters stop spawning near a levelled player and flee; proud Uniques may defy it (fear.js)
import { FearAura, FEAR_FLEE, wildSpawnLevel, regionCreatureLevel, scaleEnemyToLevel } from '../combat/fear.js';
import { Guild, RANKS as GUILD_RANKS, rankIndex as guildRankIndex } from '../settlements/guild.js';
import { Dungeons } from './dungeons.js';
import { Quests, bearing } from '../story/quests.js';
import { ruinWhole } from '../../world/geography/landmarks.js';
import { Guide } from '../story/guide.js';
import { Territories, TERRITORY_RADIUS } from '../creatures/territories.js';
import { HiddenBeasts } from '../creatures/hidden-beasts.js';
import { Disasters, DEFENDER_SHARE } from '../creatures/disasters.js';
import { Raids } from './raids.js';
import { isGiant, giantStep, giantClear, giantFloor, giantAttackBreakLandscape, vaultStep, GIANT_REACH_HEIGHT } from '../creatures/giants.js';
import { guardBlow, furyPace, furySpeed, ceilingOf, bossSkillsOf, nextBossSkill, GATES, RALLY_TIME, ROAR_WINDUP, ROAR_BLOW, ROAR_REACH, SLAM_WINDUP, SLAM_BLOW, SLAM_REACH, CHARGE_STEP_TIME, skillEveryOf, roarOf } from '../combat/bossfight.js';
import { sumGearStats, nextGearUpgrade, gearBonus, repairCost, planSetEquip } from '../equipment/gear.js';
import { VEHICLES, FUEL_PER_CANISTER, REPAIR_SHARE, SLOPE, normalizeVehicle, fuelCost, vehicleCondition, vehicleFits, footprintDistance, falls, fallHarm } from './vehicle-rules.js';
import { CANNON, SHIP_CANNON, CLEARANCE, HULL_HEIGHT, GRIND_PACE, crushable, bladeHeight, craterReach, blastPower, aimAt } from '../combat/tank.js';
import { DIFFICULTIES, rulesFor } from './rules.js';
import { CLASS_POINTS, classOf } from '../progression/classes.js';
import { normalizeCharacter } from '../equipment/looks.js';
import { outfitOf, unlockedOutfits, outfitBonus, outfitEffects, OUTFIT_TIER_RULES } from '../equipment/outfits.js';
import { RANK_SET, TIER_SET, unlockedRankArmor, rollTierArmorDrop } from '../equipment/armour.js';
import { CREATURE_WEAPON_DROPS, isQuestWeaponUnlocked, rollCreatureWeaponDrop, rollNpcWeaponDrop } from '../equipment/weapons.js';
import { katanaStrike } from '../equipment/katanas.js';
import { KatanaStances } from '../combat/katana-stances.js';
import { SETS, setProgress, setBonus } from '../equipment/sets.js';
import { Wildlife, WILDLIFE } from '../creatures/wildlife.js';
import { Villagers, ROLES } from '../settlements/villagers.js';
import { Law, TOWERS_AT } from '../settlements/law.js';
import { Mercenaries, damageMultiplier } from '../settlements/mercenaries.js';
import { RANKS, castleMight, rankLevel, soldierHit, soldierXp } from '../settlements/garrison.js';
import { findPath } from './pathing.js';
import { MYTHICS, MYTHIC_LOOT, LORE, COMMON_EDGES, SHOTS, THROW_SHOTS, SHOT_SPEED, VOLLEYS, WANDERERS, WANDERER_LOOT, WANDERER_OF, WANDER_ODDS, COMMON_TIERS, TIERS, TIER_NAMES, isGreat, ROAM_FROM, DENIZENS, DENIZEN_LOOT, DENIZENS_OF, ROAM_BELOW, REGIONALS, REGIONAL_LOOT, REGIONALS_OF, REGIONAL_ODDS, levelOf, tierName, mightAt, canFlyKind, canAttackAir, throwShotOf, regularBite, ONE_TIME_MONSTERS, DEWHAVEN_BOSS_KIND } from '../creatures/mythics.js';
import { withinWalls, castleTowers, SETTLEMENT_LAYOUT_VERSION, villageRebuiltAt, castleRebuiltAt } from '../../world/settlements/structures.js';
import { Worldgen, WATER_Y, SWIM_DEPTH, KEEPER_WAKE, WORLD_HALF_X, WORLD_HALF_Z } from '../../world/generation/worldgen.js';
import { RCELL } from '../../world/geography/region-map.js';
import { WORLD_SEED } from '../../world/geography/worldtypes.js';
import { REGION_GEN } from '../persistence/world-migration.js';
import { hash2 } from '../../core/noise.js';
import { PLAYER_HEIGHT, PLAYER_EYE, slabTopBelow, ceilingAbove, solidAt, surfaces, surfaceBelow, columnOf, mine, place, rockBetween, BLOCK, CUBE, BEDROCK, cubeLevel } from '../../world/terrain/columns.js';
import { MATERIALS, PLACEABLE, blockHeight, terrainPiece, materialAt, hitsFor, cutPut, addPut, isBuildingBlock } from '../../world/terrain/blocks.js';
import { isReplaceableMaterial } from '../../world/terrain/materials.js';
import { WorldState, STOREY, TOP_LEVEL, isSeat, seatLevel, seatY, levelBase, cleanLevel } from '../../world/generation/worldstate.js';
import { cropFor } from '../../world/features/crops.js';
import { floorFor, floorBelow, lineOpen } from '../../world/terrain/floors.js';
import { FALL_MIN } from '../../world/terrain/landforms.js';
import { vineAt } from '../../world/terrain/vines.js';
import { OBJECTS, keepsLeftovers } from '../../world/features/objects.js';
import { NODE } from '../progression/skilltree.js';
import { isTreasure, chestLoot, chestName } from '../../world/features/chests.js';
import { ITEMS, stackSize, ARMOR_SLOTS, MAX_DEFENSE, BASE_STORAGE, FLASK_DRINKS, armourBlock } from '../equipment/items.js';
import { rangedOf, magicOf, nextArrowSlot, shotPower, arrowBonus, launchVelocity, velocityAlong, fly, inBody, ARROW_LIFE, MAX_STUCK, STUCK_SECONDS, PICKUP_REACH } from '../combat/archery.js';
import { rockAt } from '../../world/terrain/caveview.js';
import { Inventory } from '../equipment/inventory.js';
import { matchRecipe, ingredients, layout, GRID } from '../equipment/crafting.js';
import { Goals, GOALS, rewardText, ownedRequirementCount } from '../progression/goals.js';
import { Story, STORY_START, EXPLORE_NEAR, EXPLORE_FAR } from '../story/story.js';
import { campFor, campAtSpot, campWardContains, campWardCrosses, campWardBodyLimit, friendlyGround, planStarterOres, planDewhavenTotems, STARTER_BIOMES, LOWLAND, CAMP_CLEAR_OF_TERRITORY } from '../../world/features/camp.js';
import { resolveWardBody } from '../creatures/creature-bounds.js';
import { planExileCity, exileCityAtSpot, inExileSanctuary } from '../../world/settlements/exile-city.js';
import { planBeginningCity, beginningCityAtSpot } from '../../world/settlements/beginning-city.js';
import { sitesFor, TWELVE_CLEAR } from '../../world/features/twelve.js';
import { planFixedDungeons, DUNGEON_LAYOUT_VERSION } from '../../world/features/dungeons.js';
import { planFortresses, FORTRESS_LAYOUT_VERSION } from '../../world/settlements/fortresses.js';
import { planHermitage, hermitageAtSpot } from '../../world/settlements/hermitage.js';
import { calderaFor } from '../../world/features/caldera.js';
import { Finale } from '../story/finale.js';
import { planColosseum, COLOSSEUM_LAYOUT_VERSION } from '../../world/features/colosseum.js';
import { Colosseum } from './colosseum.js';
import { Twelve } from '../story/twelve.js';
import { Questlines } from '../story/questlines.js';
import { Trials } from '../progression/trials.js';
import { TeacherEncounters } from '../story/teacher-encounters.js';
import { TEACHERS } from '../story/teachers.js';
import { WorldStory } from '../story/world-story.js';
import { regionXpScale, regionCap, REGIONS } from '../../world/geography/regions.js';
import { tickSurvival, tickStamina, eat, drink, MAX_HEALTH, MAX_HUNGER, MAX_THIRST, MAX_STAMINA } from './survival.js';
import { Titles, checkTitleUnlocks } from '../progression/titles.js';
import { CommandSystem } from '../settlements/command.js';
import { ZoneTracker, buildCreatureDefeatAnnouncement } from '../progression/announcements.js';
import { SAVE_VERSION } from '../persistence/save-version.js';

export const DAY_SECONDS = 480;
export const EXPLORE_CELL = 128; // world-map fog-of-war sector size in tiles
const GEN_VERSION = 14; // shared generated interiors and stairways
// How far the hand reaches to lay, place, mine and take down: this many blocks from the eye to the
// nearest point of the block, in any direction (the reach of a Minecraft player in Survival).
export const REACH = 4.5;
const BREAK_FORGET = 1.2; // seconds without a blow before a half-broken block or piece mends
export const GUARD_POOL = 0.6; // the most Fortitude and the tree's "take less damage" can turn aside together
export const EX_GUARD_POOL = 0.85; // the same, with Limitless (an EX art)
export const MOST_TURNED_ASIDE = 0.8; // the most of a blow armour, the guard pool and guard buffs turn aside together
export const EX_MOST_TURNED_ASIDE = 0.88; // the same, with Limitless
export const STAGGER_GUARD = 0.9; // seconds a creature keeps its feet after an ordinary blow has staggered it (see woundEnemy)
const SHELTER_REACH = 3.5; // rock this close over the feet shelters, like a built roof
const BUILD_TOP = 64; // no block of ground can be laid with its top higher than this
export const CAN_CAPACITY = 10;
export const FLOOD_SPREAD = 512; // the most dry tiles water let in by digging runs on into
export const POUR_SPREAD = 48; // the most tiles one bucket of water fills; a bigger hole lets it soak away
export const FLOW_STEP = 0.3; // seconds for running water to reach one tile further
export const RISE_STEP = 0.15; // seconds between each rise of the water filling a tile
const RISE = 0.25; // how far that water rises each time
export const HOTBAR = 9;
const ENDLESS_ROWS = 6; // storage rows a bag with no end shows at the least, on top of the first one
export const CHEST_SLOTS = 18;
export const LOOT_SECONDS = 600; // how long creature loot left on the ground by a full bag stays
export const MAX_LOOT = 64; // more piles than this lying about, and the oldest goes
export const LOOT_REACH = 1.4; // tiles: walking this close to floating loot picks it up
export const FAINT_WEAR = 0.25; // share of each piece's full durability lost when the player faints
export const STEP_LIP = 0.15; // height the player can walk up without jumping
const STAIR_UPHILL = [[1, 0], [0, 1], [-1, 0], [0, -1]];
/**
 * Vertical body reach and vertical interaction reach on the `1 × 1 × 1` block grid.
 *
 * How: Ties `BODY_REACH` to `PLAYER_HEIGHT - 0.1` (`1.4` blocks) instead of `STOREY - 0.1`, and sets
 * `VERTICAL_REACH = Math.max(2, STOREY)` (`2` blocks) for aiming at adjacent tile floors and blocks.
 * Why: With `STOREY = 1`, tying `BODY_REACH` to `STOREY` would shrink head collision to `0.9` blocks
 * and let the player's head pass through layer-1 blocks (`y = 1..2`).
 * Benefits: Guarantees accurate 2-block doorway/room headroom while keeping full 2-block build reach.
 */
const BODY_REACH = PLAYER_HEIGHT - 0.1;
const VERTICAL_REACH = Math.max(2, STOREY);
// How high a thing stands above the floor it is on: a wall or a piece of furniture one storey (or
// its own `top`), a tree far higher than anyone jumps.
const heightOf = (t) => OBJECTS[t].top ?? (t.startsWith('tree_') ? 6 : STOREY);
export const PLAYER_RADIUS = 0.47; // shoulder and equipment clearance in a one-tile passage
const touchesTile = (x, z, tx, tz, radius) => Math.hypot(
  x - Math.max(tx, Math.min(x, tx + 1)),
  z - Math.max(tz, Math.min(z, tz + 1)),
) < radius;
/**
 * Computes the horizontal penetration depth of a circle `(x, z, radius)` into a unit tile `[tx, tx+1] x [tz, tz+1]`.
 *
 * How: Measures Euclidean distance to the clamped point on the tile square; when outside, penetration is
 * `radius - d` (or `0` when `d >= radius`); when the center lies inside the square (`d === 0`), returns
 * `radius` plus distance to the nearest tile edge so penetration increases monotonically inward.
 * Why: Plain boolean collision checks cannot distinguish stepping deeper into a wall from stepping back out,
 * which previously trapped players whenever a wall collider overlapped their `PLAYER_RADIUS` footprint.
 * Benefits: Enables smooth, guaranteed depentration recovery from any overlap depth without ever letting a
 * player phase forward through a solid wall.
 *
 * @param {number} x - Circle center X.
 * @param {number} z - Circle center Z.
 * @param {number} tx - Tile integer X coordinate.
 * @param {number} tz - Tile integer Z coordinate.
 * @param {number} radius - Circle collider radius.
 * @returns {number} Penetration depth (`0` when clear, `> 0` when overlapping).
 */
const tilePenetration = (x, z, tx, tz, radius) => {
  const nx = Math.max(tx, Math.min(x, tx + 1)), nz = Math.max(tz, Math.min(z, tz + 1));
  const d = Math.hypot(x - nx, z - nz);
  if (d >= radius) return 0;
  if (d > 0) return radius - d;
  return radius + Math.min(x - tx, tx + 1 - x, z - tz, tz + 1 - z);
};
/**
 * Checks whether a placed or world object acts as a full-tile square wall collider.
 *
 * How: Matches `block` walls/windows/battlements, closed `gate`s, closed `door`s, and `fence`s for animals.
 * Why: Centralizes wall collider classification across `blocked()`, `blockedOverlap()`, `standY()`,
 * `playerRockBounds()`, placement safety, and `dashClimbHeight()`.
 * Benefits: Eliminates drift between collision checks, support surfaces, and climb probing.
 *
 * @param {object|null} obj - World object entry.
 * @param {object|null} od - Corresponding `OBJECTS[obj.t]` definition.
 * @param {boolean} [animal=false] - Whether testing against animal/creature rules.
 * @returns {boolean} True when the object fills the tile as a square wall collider.
 */
const isSquareBlocker = (obj, od, animal = false) => !!(
  od && (od.block || od.squareCollision || ((obj.t === 'gate' || od.gate) && !obj.open) || (od.door && obj.open !== true) || (animal && (obj.t === 'fence' || od.fence)))
);
const JUMP_SPEED = 6.9; // clears a full cube with the normal physics step
const GRAVITY = 20;
const FALL_SAFE = 11.5; // landing speed (about a two-storey drop) below which a fall does no harm
const GLIDE_FALL = 1.2; // units per second a glider sinks
export const SOAR_RISE = 6; // units per second a flier climbs on their own wings (a full rank set of S or above or soaring clothing)
const SOAR_LAUNCH_HEIGHT = 10; // units of immediate lift when soaring begins, before steady flight controls take over
const SOAR_LAUNCH_SECONDS = 0.28; // a quick, visible upward burst from the ground
export const SOAR_DIVE = 10; // faster downward plunge when sinking to slam the ground
export const SOAR_GRACEFUL_FALL = 5.2; // smooth, gentle vertical sink speed when gracefully descending to land softly
export const SOAR_DROP_SPEED = 24; // supersonic meteor dive-drop speed when double-tapping Space in flight
export const DOUBLE_TAP_WINDOW = 0.38; // seconds between Space taps to trigger drop-down slam in flight
export const SOAR_HEIGHT = 64; // the highest they go above the ground or water beneath
// Double Burst: a tap of Space while a Sonic Boost burns fires a shockwave, then a second, wider one `gap` seconds
// after the first, and surges the boost by up to `gain` (+65%) for `seconds`, easing off over its back half.
export const SONIC_BURST = Object.freeze({ seconds: 2.6, gap: 0.32, gain: 0.65 });
/**
 * How strong a Double Burst's surge is `t` seconds after it was lit: half from the first shockwave,
 * all of it from the second, held for a moment, then eased away to nothing by SONIC_BURST.seconds.
 * @param {number} t - Seconds since the first shockwave.
 * @returns {number} 0..1.
 */
export const sonicBurstEnvelope = (t) => {
  const { seconds, gap } = SONIC_BURST, hold = gap + 0.8;
  if (!(t >= 0) || t >= seconds) return 0;
  if (t < gap) return 0.45 * Math.min(1, t / 0.1);
  const up = Math.min(1, (t - gap) / 0.12), f = Math.max(0, (t - hold) / (seconds - hold));
  return (0.45 + 0.55 * up) * (1 - f * f * (3 - 2 * f));
};
export const RANK_FLIGHT_TIERS = Object.freeze({
  s: Object.freeze({ ceil: 64, drain: 0, sonicSeconds: 20, sonicMult: 2.6, unrestricted: true }),
  ss: Object.freeze({ ceil: 64, drain: 0, sonicSeconds: 30, sonicMult: 2.85, unrestricted: true }),
  sss: Object.freeze({ ceil: 64, drain: 0, sonicSeconds: 45, sonicMult: 3.1, unrestricted: true }),
  ex: Object.freeze({ ceil: 64, drain: 0, sonicSeconds: 50, sonicMult: 3.4, unrestricted: true }),
});
export const SOAR_IMPACT = Object.freeze({
  takeoffRadius: 2.8,
  takeoffDepth: 1.5,
  landRadius: 3.4,
  maxLandRadius: 4.6,
  landDepth: 2.5,
  takeoffDamage: 12,
  landDamage: 16,
  heightDamage: 1.15,
  attackExtraRadius: 1.2,
});
const FLOAT_SINK = 0.95; // how far below the surface a swimmer's feet hang
const BANK_LIP = 1.45; // bank height you can climb out of the water onto
const DIVE_SPEED = 2.6, RISE_SPEED = 3, BUOYANCY = 0.7; // vertical speeds under water
export const SURF_SPEED = 12; // tiles a second a surfing merfolk (Poseidon set, Sprint held) crosses the sea
const SURF_LIFT = 3; // and how many times faster it rises and dives
const SWIM_JUMP = 5.6; // a jump from the surface of deep water: out onto a higher bank, or a splash and back
const FALL_CLIMB = 2.2; // the highest waterfall that can be swum up (falls are never more than two tiles)
const FALL_PULL = 1.6; // tiles a second the lip of a fall pulls toward the drop: slower than swimming against it
// What each kind of vehicle is lives with the fuel and condition rules, in vehicle-rules.js.
export { VEHICLES };
// Better running gear and plating for a finished vehicle. drive: how many times as fast it goes.
// plate: the further share of every blow it takes for its rider. One of each kind fits at a time.
export const UPGRADES = {
  silver_drive: { drive: 1.15 },
  gold_drive: { drive: 1.3 },
  starmetal_drive: { drive: 1.5 },
  diamond_plating: { plate: 0.3 },
  horse_armor: { plate: 0.25 }, // barding for a horse or war horse (see armorMount)
};
const BARDED = ['horse', 'war_horse']; // the mounts horse armor fits
const STEP_ON = ['boat', 'cutter', 'galleon', 'jetski', 'bicycle']; // got on, not into
const PLANE_CLIMB = 12; // tiles a second the plane rises or sinks
const PLANE_SINK = 4; // and how fast it settles once the tank is dry
const TAKING_OFF = 1, AIRBORNE = 2; // a plane's `air`: unset while it stands on the ground
const PLANE_CLEAR = 2; // it never comes lower than this above what is beneath it
const PLANE_CEILING = 120;
// F in the air: where an aircraft may come down, and how it gets there
const LANDING_REACH = 96; // tiles round it that it looks for somewhere to land (the ground drawn round it in the air reaches 128)
const LANDING_GRID = 3; // the spacing of the spots it tries
const LANDING_RISE = 0.5, LANDING_DIP = 1; // how far the ground under it may stand above or below where it sets down
const LANDING_SINK = 25; // tiles a second it comes down on the way in
const LANDING_TIME = 0.8; // the quickest way in, in seconds
export const MAX_BREATH = 10;
// combat mode: on by itself with every blow traded with a creature, a soldier or a hunted animal,
// and off this many seconds after the last one
export const COMBAT_HOLD = 6;
// a great creature stays on the boss bar this many seconds after the last blow traded with it
export const ENGAGED = 10;
const BREATH_SECONDS = 26; // seconds of air on a full breath
const SUFFOCATE_SECONDS = 1.2; // seconds per heart lost once the air is gone
const SWIM_SECONDS = 30; // seconds of swimming on full energy before you start to drown
const DROWN_SECONDS = 1.6; // seconds per heart lost once out of energy in deep water
// brutes are bigger, slower and hit harder; they start turning up from day 4
// tint: the colour of the puff a creature leaves when it goes
export const ENEMY_KINDS = {
  frostprowler: { hp: 12, speed: 3.2, damage: 1.5, size: 0.9, mountain: true, loot: 'rimeglass', tint: 0x8fe6ff },
  kilncrab: { hp: 16, speed: 1.8, damage: 2, size: 1.15, mountain: true, ranged: true, loot: 'emberglass', tint: 0xff7a2a },
  gloomling: { hp: 6, speed: 2.5, damage: 1.5, size: 0.8, tint: 0x5ff0c8 },
  brute: { hp: 14, speed: 1.9, damage: 2.5, size: 1.25, tint: 0xa85836 },
  // sea: lives in deep water at any hour and hunts swimmers
  snapper: { hp: 9, speed: 2.9, damage: 1.5, size: 1, sea: true, tint: 0x275d85 },
  // golems guard the mountains by day and night: slow, tough, and they hit hard
  golem: { hp: 22, speed: 1.5, damage: 3, size: 1, mountain: true, tint: 0x9ba1a8 },
  // spitters keep their distance and lob glowing spit
  spitter: { hp: 5, speed: 2.2, damage: 1.2, size: 0.85, ranged: true, tint: 0xe0478f },
};
// the common creatures have a weakness too, and the mythical ones (rare, three to each biome) join
// the list, then the denizens of the countries (levels 50 to 500) and the wanderers
for (const [id, edges] of Object.entries(COMMON_EDGES)) Object.assign(ENEMY_KINDS[id], edges);
Object.assign(ENEMY_KINDS, MYTHICS, DENIZENS, WANDERERS, REGIONALS);
Object.assign(LOOT, MYTHIC_LOOT, DENIZEN_LOOT, WANDERER_LOOT, REGIONAL_LOOT);
for (const [id, tier] of Object.entries(COMMON_TIERS)) ENEMY_KINDS[id].tier = tier;
for (const [id, shot] of Object.entries(SHOTS)) ENEMY_KINDS[id].shot = shot;
// The level a regional creature comes at in a region: as far up the region's band as its own level
// is up its country's band. band: the region ({ min, cap }); without one, its own level.
export function regionalLevel(kind, band) {
  const spec = REGIONALS[kind], home = REGIONS[spec.biome], own = levelOf(kind, spec.tier);
  if (!band || !home || home.cap <= home.min) return own;
  const f = Math.max(0, Math.min(1, (own - home.min) / (home.cap - home.min)));
  return Math.round(band.min + f * (band.cap - band.min));
}
const FIRE_SAFE = 4; // creatures keep this far from a campfire
const WANDER_EVERY = 70; // seconds between chances for one of the wanderers, who keep to no country
const DENIZEN_EVERY = 60; // seconds between chances for one of the roaming denizens of the country underfoot
const REGIONAL_EVERY = 40; // and for one of the regional creatures of the country underfoot, Common to Secret
const NOTICE = 9; // tiles: a creature this close goes into the journal
const CLIMB = 1.05, DROP = 3.05; // the ledge a creature can clamber up, and the one it will jump down
// The weapons on a castle's tower tops. range: tiles, reload: seconds, hit: damage of one shot, speed:
// how fast the shot flies, turn: radians a second the weapon swings round. A cannon ball also hurts
// every other creature within `blast` tiles of where it lands, for `splash`.
const WEAPONS = {
  ballista: { range: 20, reload: 1.5, hit: 5, speed: 24, turn: 2.6, shot: 'bolt' },
  cannon: { range: 26, reload: 4, hit: 7, splash: 3, blast: 2.5, speed: 16, turn: 1.4, shot: 'ball' },
};
const ON_AIM = 0.2; // radians: a weapon fires once it is this near on target
const WEAPON_RISE = 0.375; // the height of a weapon's mount: where it turns, above the tower top
const ARROW_SPEED = 26; // an archer's arrow
const PARAPET_CLEAR = 3.6; // tiles out across the ground a shot loosed at the player flies before a wall can stop it: the widest tower it was loosed from
// How far along its line such a shot flies before that: from a tall tower it falls steeply, and must
// clear the tower's own wall below the parapet. Never more than half the way.
const parapetClear = (dx, dy, dz) => {
  const d = Math.hypot(dx, dy, dz) || 1, across = Math.hypot(dx, dz) || 1e-6;
  return Math.min(d * 0.5, (PARAPET_CLEAR * d) / across);
};
const turnToward = (a, b, most) => a + Math.max(-most, Math.min(most, Math.atan2(Math.sin(b - a), Math.cos(b - a))));
// How wide a creature is, as the half-width it keeps clear of trees, rocks, walls and water: a common
// one slips through a one-tile gap, a troll needs more room, and a dragon needs a clearing.
export const bodyOf = (kind) => Math.min(1.4, 0.3 + Math.max(0, (ENEMY_KINDS[kind]?.size ?? 1) - 1) * 0.45);
// How far a creature's blow reaches from its middle: a big one strikes, and can be struck, from further off.
// How tall it stands, for the room it needs overhead: a dragon does not go into a tunnel.
export const heightOfKind = (kind) => Math.min(6, 1.5 * (ENEMY_KINDS[kind]?.size ?? 1));
// The step a walker takes: the ledge it clambers up, the drop it makes, and the room over its head.
const stepOf = (kind) => ({ up: CLIMB, down: DROP, height: heightOfKind(kind) });
const STEP_OFF = { up: 1.5, down: 1.5, height: 1.5 }; // the floor beside a mount that someone steps off onto
const RUIN_STONE = 30, RUIN_WOOD = 15, RUIN_XP = 60; // what it takes to restore a ruined house, and what it pays
const CLIMB_SPEED = 1.6; // tiles a second up a vine
const CLIMB_SECONDS = 20; // seconds of climbing on full stamina
const HUNT_HEIGHT = 6; // a creature does not hunt someone this much higher or lower than itself
export const reachOf = (kind) => 0.95 + Math.max(0, (ENEMY_KINDS[kind]?.size ?? 1) - 1) * 0.9;
// What dealt a blow, from its `how` flags, so the 'hit' event can say (the dev arena's meter splits by it)
const hitSource = (how) => (how.thorns ? 'thorns' : how.skill ? 'skill' : how.ranged ? 'ranged' : how.melee ? 'melee' : 'other');
// The body a blow, an arrow or a spell can land on, as { r, h }: a radius about its middle and a
// height from its feet. A great creature is drawn about three times its size across and two to three
// times tall, so legs, wings, head and tail all count, not only a post at its middle.
export const hitBodyOf = (kind) => {
  const spec = ENEMY_KINDS[kind], size = spec?.size ?? 1, r = bodyOf(kind) + 0.15, h = 0.9 * size;
  return spec && isGreat(spec.tier) ? { r: Math.max(r, 1.1 * size), h: Math.max(h, 2 * size) } : { r, h };
};

/**
 * Returns the visual ward collision envelope `{ r, h }` for a hostile creature kind.
 *
 * How: Delegates to `resolveWardBody(kind, hitBodyOf(kind))` so the ward uses the full rendered
 * voxel mesh radius and height (plus visual clearance) rather than the narrower combat hitbox.
 * Why: Prevents long heads, snouts, tusks, horns, and tails from poking through Hesper's barrier
 * dome while keeping combat hitboxes unchanged.
 * Benefits:
 * - Every creature stops cleanly outside the glowing cyan ring regardless of facing angle.
 * - Tall creatures standing below `camp.h` still collide accurately with the dome shell.
 *
 * @param {string} kind - Creature identifier in `ENEMY_KINDS`.
 * @returns {{ r: number, h: number }} Ward collision radius and height in world tiles.
 */
export const wardBodyOf = (kind) => resolveWardBody(kind, hitBodyOf(kind));

/**
 * Computes the submerged vertical base coordinate `y` for any sea creature (`snapper`,
 * `anglerking`, `megalodon`, `kraken`, `leviathan`) so it stays fully submerged beneath the
 * ocean surface (`WATER_Y`) at a depth where its entire 3D mesh remains visible above the seabed.
 *
 * How:
 * - For great sea creatures (`spec.sea && isGreat(spec.tier)`), sets `ceiling = WATER_Y - hitBodyOf(kind).h - 0.2`
 *   so the boss glides just beneath the waves for maximum silhouette clarity, and clamps `floor` above
 *   `bed + 0.5` whenever the ocean basin is deep enough (`bed + 0.5 <= ceiling`).
 * - For regular sea creatures (`snapper`), uses the full rendered vertical height (`>= 1.45` tiles)
 *   so the creature cruises in the upper water column just beneath `WATER_Y` and strictly above `bed + 0.35`,
 *   rather than hiding near the seabed or poking out of the water when chasing a swimmer.
 * Why: Previously, great sea bosses sat an extra 1.0+ tiles deep and allowed `floor` to drop below
 * `bed`, while snappers spawned at `bed + 1` and rose above `WATER_Y` during chases.
 * Benefits:
 * - Sea bosses and snappers stay 100% submerged beneath `WATER_Y` with no open-air clipping.
 * - Keeps creatures cruising near the surface and above the seabed so their full mesh is clearly visible.
 * - Preserves combat hitbox reach right up to swimmers and boats at the water surface.
 *
 * @param {string} kind - Creature identifier in `ENEMY_KINDS`.
 * @param {number} [bed=-6] - Seabed height at the creature's tile.
 * @param {number|null} [want=null] - Desired target depth when chasing a swimmer/boat.
 * @returns {number} Clamped submerged Y coordinate.
 */
export function seaSubmergeY(kind, bed = -6, want = null) {
  const spec = ENEMY_KINDS[kind];
  if (spec?.sea && isGreat(spec.tier)) {
    const h = hitBodyOf(kind).h;
    const ceiling = WATER_Y - h - 0.2;
    const floor = bed + 0.5 <= ceiling ? Math.max(bed + 0.5, ceiling - 2.0) : ceiling;
    if (want === null) return Math.max(floor, ceiling - 0.15);
    return Math.max(floor, Math.min(ceiling, want - h * 0.95));
  }
  const h = hitBodyOf(kind).h;
  const ceiling = WATER_Y - h - 0.15;
  const floor = Math.min(ceiling, bed + 0.35);
  if (want === null) return Math.max(floor, ceiling - 0.35);
  return Math.max(floor, Math.min(ceiling, want));
}
// How far out an arrow or a bolt flying at a creature strikes it from its middle. bodyOf is the room it
// keeps clear to walk, and stops at 1.4; a dragon drawn eight tiles long is struck on its flanks too.
// (Area blasts keep to bodyOf: the great fights are balanced on that.)
export const hitRadiusOf = (kind) => Math.max(bodyOf(kind) + 0.15, 0.35 * (ENEMY_KINDS[kind]?.size ?? 1));
const EXPOSURE_SECONDS = 3; // seconds per heart lost for each missing piece of gear in a harsh region
const COLD_HUNGER = 1; // extra hunger drain when cold with no armor (x2 in total)

const rand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

export const MARKER_COLORS = ['#ff5a7a', '#4fd0ff', '#ffd24a', '#8be06a', '#c58bff'];
const MARKER_REACH = 2; // tiles: walking this close to a marker clears it
const MARKER_ARM = 5; // a marker only clears once you have been at least this far from it
const WORLD_EDGE_X = WORLD_HALF_X - 96, WORLD_EDGE_Z = WORLD_HALF_Z - 96; // the world ends at sea: nobody goes farther out

export function needsRelocation(save) {
  return !!save?.player && !(Number(save.gen) >= REGION_GEN);
}

// All game rules and state. No rendering: the view listens to events.
// Events: toast{text}, hit{x,z}, swing, inv, goal, newday, faint, open{what,x,z}
export class Game {
  // setup: what the new-game screen chose for a world that does not exist yet:
  // { seed, worldType, difficulty, rules, character: { name, cls, look } }. Ignored when there is a save.
  // options: how the game is being run rather than what world it is: { dev } is true on the
  // developers' server, where vehicles never run out of fuel. It is never saved.
  constructor(save = null, setup = null, options = null) {
    const made = save ?? setup;
    this.dev = !!(options?.dev ?? setup?.dev);
    this.seed = made?.seed ?? WORLD_SEED; // the one world (see worldtypes.js)
    const ruled = rulesFor(made);
    this.difficulty = ruled.difficulty; // a preset's id, or 'custom'
    this.rules = ruled.rules;
    const xpCarry = save?.xpCarry;
    this.xpCarry = Number.isFinite(xpCarry) && xpCarry >= 0 && xpCarry < 1 ? xpCarry : 0;
    this.gen = new Worldgen(this.seed, made?.worldType);
    // a world saved before landmarks may have been built on where one would stand: it has none
    if (save && !save.landmarks) this.gen.noLandmarks = true;
    if (save && !save.caves) this.gen.noChambers = true; // and the chambers of the caves: its rock may be built in
    for (const key of save?.restored ?? []) this.gen.restored.add(key);
    if (save && !save.roads) this.gen.noRoads = true; // a world saved before the highways may be built across them
    // who the player is in this world: null for a world from before characters were made
    this.character = normalizeCharacter(made?.character);
    this.wardrobe = unlockedOutfits(save?.wardrobe);
    const savedOutfit = outfitBonus(save?.outfit) ? save.outfit : null;
    this.outfit = savedOutfit
      ? { id: savedOutfit.id, n: 1, ...(savedOutfit.e && fits(savedOutfit.e, ITEMS[savedOutfit.id]) ? { e: savedOutfit.e } : {}) }
      : null;
    if (this.outfit) this.wardrobe.add(this.outfit.id);
    if (this.character?.look.outfit && !this.wardrobe.has(this.character.look.outfit)) this.character.look.outfit = null;
    const startClass = save ? null : classOf(this.character?.cls);
    // Changed ground is kept as heights: in land that has changed shape since the save it would
    // stand as pillars and pits, so a world whose player is moved to a new start lets it go.
    const keepGround = !needsRelocation(save);
    for (const [key, g] of Object.entries(keepGround ? save?.ground ?? {} : {})) {
      if (!g || !Number.isFinite(g.h)) continue;
      const wet = g.wet ? { wet: true, flood: Number.isFinite(g.flood) ? g.flood : undefined, salt: g.salt ? true : undefined } : {};
      this.gen.ground.set(key, { h: g.h, hollows: g.hollows ?? undefined, slabs: g.slabs ?? undefined, put: g.put ?? undefined, ...wet });
    }
    // Worlds saved before blocks could be mined kept only how many half steps a shovel had taken
    // off a tile or dirt had added to it. Carry each over as ground mined or earth laid.
    for (const [key, steps] of Object.entries(keepGround ? save?.dug ?? {} : {})) {
      if (!Number.isInteger(steps) || !steps || this.gen.ground.has(key)) continue;
      const [x, z] = key.split(',').map(Number), t = this.gen.tile(x, z);
      if (t.water) continue;
      const col = columnOf(t), by = Math.abs(steps) * 0.5;
      if (steps < 0) this.gen.setGround(x, z, mine(col, col.h - by, col.h));
      else this.gen.setGround(x, z, { ...place(col, col.h, col.h + by), put: [[col.h, col.h + by, 'earth']] });
    }
    this.world = new WorldState(this.gen, save?.world, save?.floors, save?.roofs, save?.upper, keepGround ? save?.torches : null);
    // a world saved before villages had house types lets go of its edits where a new house now stands
    // each layout version lets go only of the edits on what that version rebuilt
    const laidOut = save ? save.settlementLayoutVersion ?? 1 : SETTLEMENT_LAYOUT_VERSION;
    if (laidOut < SETTLEMENT_LAYOUT_VERSION) this.world.forget((x, z) => {
      const st = this.gen.settlementAt(x, z);
      return (laidOut < 2 && villageRebuiltAt(st, x, z)) || (laidOut < 3 && castleRebuiltAt(st, x, z));
    });
    // in a world saved before rivers, the floor of a canyon that the player has changed is not flooded
    if (save && !save.rivers) this.gen.keepDry = (x, z) => this.world.touched(x, z);
    this.lastLevel = 0;
    this.buildShift = 0; // storeys above (+) or below (-) the player's own that building is aimed at
    this.listeners = [];
    // worn items, one per ARMOR_SLOTS entry; a save from before the arm and leg slots has fewer
    this.armor = new Inventory(ARMOR_SLOTS.length, Array.isArray(save?.armor) ? ARMOR_SLOTS.map((_, i) => save.armor[i] ?? null) : null);
    this.status = 'ok'; // 'ok' | 'cold' | 'warm' | 'sheltered'
    this.statusTimer = 0;
    this.enemies = []; // night creatures, not saved
    this.nextEnemyId = 1;
    this.spawnTimer = 3;
    this.seaTimer = 6;
    this.golemTimer = 8;
    this.projectiles = []; // whatever creatures throw, in flight: {x, z, y, vx, vy, vz, life, damage, shot, big}
    // a great creature's slams and roars, marked on the ground until they land: {x, z, y, r, wait, span, by, blow, look}
    this.quakes = [];
    // shots from castle towers and wall archers in flight: {kind: 'bolt' | 'ball' | 'arrow', x, y, z, vx, vy, vz,
    // target, life, hit, speed, splash, blast, arc, span, lift} (see updateDefences)
    this.bolts = [];
    // the player's arrows, not saved: in flight {x, y, z, vx, vy, vz, life, id, damage, edge, heavy},
    // and missed ones stuck where they landed {x, y, z, vx, vy, vz, id, age}
    this.arrows = [];
    this.stuck = [];
    this.loot = []; // creature loot that did not fit the bag, not saved: {id, n, x, y, z, age, spin}
    this.lootSpot = null; // set while a kill hands out its loot: where any overflow is dropped
    this.shells = []; // a tank's shells in flight
    this.fall = null; // { id, vy, from }: the ridden vehicle, falling from height `from`
    this.cannonReload = 0; // seconds until the tank's gun can fire again
    this.flows = []; // water running into dry ground, tile by tile (tickFlows)
    this.hearts = new Map(Object.entries(save?.hearts ?? {})); // the caves' keepers brought down: "x,z" of the heart -> 'down'
    this.heartTimer = 0;
    this.defences = new Map(); // "x,z" of a tower -> its weapon (see refreshDefences)
    this.towerScan = 0;
    this.standTiles = new Map(); // body width -> (tile -> can a creature that wide stand on it?). Forgotten twice a second.
    this.fireTiles = new Map(); // tile -> the heights of the campfires on it, or null. Forgotten with standTiles.
    // and at once for a tile that changes, so a campfire lit or put out counts straight away
    this.world.onChange((x, z) => this.fireTiles.delete((x + 33554432) * 67108864 + (z + 33554432)));
    this.standAge = 0;
    this.wanderTimer = 90;
    this.denizenTimer = DENIZEN_EVERY;
    this.regionalTimer = REGIONAL_EVERY;
    /**
     * The player's passive Fear Aura (see fear.js). How: gates every chance spawn via `allowSpawn` and
     * pulses over `this.enemies` each tick. Why: a levelled player should no longer be pestered by far
     * weaker monsters. Benefit: scripted spawns (raids, quests, territories) are untouched.
     * @type {FearAura}
     */
    this.fear = new FearAura(this);
    // what the journal has to say so far: creatures met and slain, things held, places walked
    const j = save?.journal ?? {};
    this.journal = { seen: new Set(j.seen), slain: { ...j.slain }, items: new Set(j.items), places: new Set(j.places) };
    const slainTotal = Object.values(this.journal.slain).reduce((sum, n) => sum + (Number.isFinite(n) && n > 0 ? n : 0), 0);
    const st = save?.stats ?? {};
    /**
     * Cumulative lifetime player progress counters persisted in every local and cloud save.
     *
     * How: Tracks `built` (structures, floors, walls, roofs, vehicles), `crafted` (recipes made),
     * `mined` (terrain/ores/trees gathered), `slain` (monsters, bosses, wildlife defeated), and
     * `enhanced` (gear upgrades), backfilling `slain` from `journal.slain` on legacy saves.
     * Why: Ensures every building, crafting, gathering, and monster-slaying milestone is explicitly
     * preserved across devices and protected during cloud sync reconciliation.
     * Benefits:
     * - Deterministic round-trip serialization via `serialize().stats`.
     * - Prevents a stale device on the same level/day from overwriting newer building/crafting/slaying progress.
     *
     * @type {{ built: number, crafted: number, mined: number, slain: number, enhanced: number }}
     */
    this.stats = {
      built: Number.isFinite(st.built) && st.built > 0 ? st.built : 0,
      crafted: Number.isFinite(st.crafted) && st.crafted > 0 ? st.crafted : 0,
      mined: Number.isFinite(st.mined) && st.mined > 0 ? st.mined : 0,
      slain: Math.max(slainTotal, Number.isFinite(st.slain) && st.slain > 0 ? st.slain : 0),
      enhanced: Number.isFinite(st.enhanced) && st.enhanced > 0 ? st.enhanced : 0,
    };
    this.journalScan = 0;
    // explored 128x128 sectors ("sx,sz") for the world-map fog-of-war overlay
    this.explored = new Set(Array.isArray(save?.explored) ? save.explored : []);
    // discovered named regions (regionMap rid integers) for gradual map and boss-ground discovery
    this.discoveredRegions = new Set(Array.isArray(save?.discoveredRegions) ? save.discoveredRegions.filter((r) => Number.isInteger(r)) : []);
    if (!Array.isArray(save?.discoveredRegions) && this.explored.size && this.gen?.regionAt) {
      for (const key of this.explored) {
        const [sx, sz] = key.split(',').map(Number);
        if (Number.isFinite(sx) && Number.isFinite(sz)) {
          const rid = this.gen.regionAt((sx + 0.5) * EXPLORE_CELL, (sz + 0.5) * EXPLORE_CELL)?.rid;
          if (Number.isInteger(rid)) this.discoveredRegions.add(rid);
        }
      }
    }
    this.knock = null;
    this.combatTimer = 0; // seconds of combat mode left (see engage); not saved
    this.soaring = false; // flying on the wings of a full rank set of S or above or Unique+ flight clothing; not saved
    this.soarLaunch = null; // short takeoff animation: { from, to, elapsed }
    this.soarDropping = false; // true after double-tapping Space mid-flight to plummet and slam the ground
    this.soarDiveAsked = false; // the touch Sky Dive button: the same drop-slam as a double tap of Space
    this.soarDropImmunity = 0; // brief post-drop grace window (seconds) keeping the diver unharmed
    this.soarDropStruck = null; // Set of targets struck mid-air during the current drop-from-flight dive
    this.gracefulDescending = false; // true while holding Graceful Descent (Alt/ArrowDown) to float softly down
    this.spaceTapTimer = 0;
    this.sonicBoost = { active: false, time: 0, max: 0, cooldown: 0 };
    this.sonicBurst = null; // a Double Burst under way: { t, second } (see SONIC_BURST); not saved
    // Takeoff craters ("tx,tz" -> { at: day + time + 0.5, prev }) that respawn back after half a day.
    this.shatteredGround = new Map(Object.entries(save?.shatteredGround ?? {}));
    // Floors & roofs built by the player ("tx,tz,level") so attacks destroy native village houses while sparing player builds.
    this.playerFloors = new Set(Array.isArray(save?.playerFloors) ? save.playerFloors : []);
    this.playerRoofs = new Set(Array.isArray(save?.playerRoofs) ? save.playerRoofs : []);
    // every vehicle in the world: {id, kind, x, z, y, dir, hp, fuel?, stage?}. Ones saved before
    // fuel and condition existed get a full tank and full condition here, once.
    this.vehicles = (Array.isArray(save?.vehicles) ? save.vehicles : []).filter((v) => v && VEHICLES[v.kind]).map(normalizeVehicle);
    this.nextVehicleId = 1 + Math.max(0, ...this.vehicles.map((v) => v.id));
    this.inv = new Inventory(36, save?.inv, Math.max(0, Math.floor(save?.coins) || 0)); // coins live in the purse, not a slot
    this.craftGrid = new Inventory(GRID * GRID, save?.craft);
    this.cursor = null; // stack being carried by the mouse in the inventory panel
    this.goals = new Goals(save?.goals);
    this.quests = new Quests(this, save?.quests); // the jobs villagers have asked for
    this.guide = new Guide(this); // the job the player has asked to be shown the way on (not saved)
    this.encounters = new Encounters(save?.encounters);
    this.territories = new Territories(this, save?.territories); // where the great creatures keep, and what has befallen them
    this.hiddenBeasts = new HiddenBeasts(this, save?.hiddenBeasts); // unmarked per-region Divine & Secret beasts (2–3 per region)
    // Hesper's camp: where the save kept it, else planned from the seed (clear of the great creatures)
    const spot = save?.camp;
    this.gen.setCamp(Number.isInteger(spot?.x) && Number.isInteger(spot?.z)
      ? campAtSpot(this.gen, spot.x, spot.z)
      : campFor(this.gen, (x, z) => this.clearOfGreatCreatures(x, z)));
    // 4 outlying Dewhaven ward totems (1 at Hesper's house + 4 in Dewhaven = 5 totems)
    this.gen.setDewhavenTotems(planDewhavenTotems(this.gen, this.gen.camp));
    // City of Beginning: sunlit starter metropolis inside the Lv 1–35 country visited on Hesper's quest
    const beginSpot = save?.beginningCity;
    this.gen.setBeginningCity(Number.isInteger(beginSpot?.x) && Number.isInteger(beginSpot?.z)
      ? beginningCityAtSpot(this.gen, beginSpot.x, beginSpot.z)
      : planBeginningCity(this.gen, this.gen.camp, (x, z) => this.clearOfGreatCreatures(x, z)));
    this.story = new Story(this, made?.mode, save?.story, save?.twelve);
    // the Twelve's sites: where the save kept them, else planned from the seed (clear of the great creatures)
    this.gen.setTwelve(sitesFor(this.gen, this.gen.camp, (x, z) => !this.territories.near(x, z, TWELVE_CLEAR.territories).length, save?.twelve?.sites));
    // the 4 Known Dungeons + 12 Calamity Dungeons (Lv 100+): spread across all continents (re-spreads pre-v2 cramped saves)
    const savedDungeonSites = save?.dungeons?.layoutVersion >= DUNGEON_LAYOUT_VERSION ? save.dungeons.sites : null;
    this.gen.setFixedDungeons(planFixedDungeons(this.gen, this.gen.camp, (x, z) => !this.territories.near(x, z, 80).length, savedDungeonSites));
    // keep every land boss field (grid territories and Twelve sites) clear of trees, stones, and wild clutter
    this.gen.setArenaLookup((x, z) => this.territories.arenaAt(x, z));
    // carve deep ocean basins beneath sea boss territories and sea Twelve sites so their full meshes fit underwater
    this.gen.setSeaBasinLookup((x, z) => this.territories.seaBasinAt(x, z));
    // sink every land territory's arena into a pit deeper than its creature stands tall (world/boss-pit.js)
    this.gen.setPitLookup((x, z) => this.territories.pitAt(x, z));
    this.twelve = new Twelve(this, save?.twelve); // the guardians of the seals, and the seals taken
    this.progress = new Progress(save?.progress ?? (startClass ? { stats: startClass.stats, bonus: CLASS_POINTS } : undefined), { arts: save?.guild?.rank === 'EX', guildRank: save?.guild?.rank, dev: this.dev });
    this.actives = new Actives(this, save?.actives); // active skills: cooldowns, buffs, bolts and zones
    this.katana = new KatanaStances(this); // a held katana's stance, chain, dash and guard (katana-stances.js)
    this.guild = new Guild(this, save?.guild); // the Adventurers' Guild: rank F to EX, and its boards
    this.dungeons = new Dungeons(this, save?.dungeons); // multi-floor (10–100F) dungeons, Guild reports, & exclusive clear weapons
    // Guild rank armor sets registered for crafting & quick-equip once received.
    this.unlockedRankArmor = unlockedRankArmor(save?.unlockedRankArmor);
    for (const slot of [...this.inv.slots, ...this.armor.slots]) {
      const rank = slot && ITEMS[slot.id]?.rankSet;
      if (rank && RANK_SET[rank]) this.unlockedRankArmor.add(rank);
    }
    for (const id of this.journal.items) {
      const rank = ITEMS[id]?.rankSet;
      if (rank && RANK_SET[rank]) this.unlockedRankArmor.add(rank);
    }
    // Legacy saves created before rank armor registration unlock every rank set already earned up to the saved guild rank.
    if (save && save.unlockedRankArmor === undefined && guildRankIndex(this.guild.rank) > 0) {
      for (const rank of GUILD_RANKS.slice(1, guildRankIndex(this.guild.rank) + 1)) {
        if (RANK_SET[rank]) this.unlockedRankArmor.add(rank);
      }
    }
    this.titles = new Titles(this, save?.titles); // equippable character titles that grant stat bonuses
    this.questlines = new Questlines(this, save?.questlines); // parallel progression paths granting stats, skills, and Relic Arts
    this.trials = new Trials(this, save?.trials); // serializable teacher-trial rules; local encounter entities restart on load
    this.teacherEncounters = new TeacherEncounters(this); // transient owned foes and deterministic telegraphs
    // places the player has pinned on the map: [{x, z, color}], also shown as beacons in the world
    this.markers = (save?.markers ?? []).map((m) => ({ ...m }));
    this.day = save?.day ?? 1;
    this.time = save?.time ?? 0.08; // 0 = 6:00, 0.25 = noon, 0.5 = 18:00
    // Legacy saves from before the opening scene that already progressed past Day 1 / Lv 1 skip the intro
    if (save && save.story?.introSeen === undefined && (this.day > 1 || this.progress.level > 1 || this.story.met || this.story.done)) {
      this.story.introSeen = true;
    }
    this.disasters = new Disasters(this, save?.disasters); // a great creature attacking a castle or village
    this.raids = new Raids(this, save?.raids); // creature raids, 20-break world crumble, and 3-day game over countdown
    this.gameOver = !!(save?.gameOver || this.raids.gameOver);
    this.law = new Law(this, save?.law); // wanted settlements (castles, villages, ports) & bounty tiers
    this.selected = save?.selected ?? 0;
    this.player = save?.player ?? { x: 0.5, z: 0.5, health: MAX_HEALTH, hunger: 10, water: CAN_CAPACITY, bed: null };
    // A brand new world starts somewhere random; worlds from before this keep the old start at the origin.
    // (a hero come from an old world, `migrated`, starts as a new one does: on the starter island)
    const fresh = !save || save.migrated;
    this.player.spawn ??= fresh ? this.pickSpawn(save ? save.mode : setup?.mode) : { x: 0, z: 0 };
    if (fresh) {
      this.player.x = this.player.spawn.x + 0.5;
      this.player.z = this.player.spawn.z + 0.5;
    }
    // Great Exile Pardon City of Velaris: restored from save, else planned once clear of spawn & settlements
    const exileSpot = save?.exileCity;
    this.gen.setExileCity(Number.isInteger(exileSpot?.x) && Number.isInteger(exileSpot?.z)
      ? exileCityAtSpot(this.gen, exileSpot.x, exileSpot.z)
      : planExileCity(this.gen, this.player.spawn));
    // 48 Continental 3D Fortresses scattered across all 12 regions & compass sectors
    const savedFortressSites = save?.fortressLayoutVersion >= FORTRESS_LAYOUT_VERSION ? save.fortresses : null;
    this.gen.setFortresses(planFortresses(this.gen, this.gen.camp, (x, z) => !this.territories.near(x, z, 70).length, savedFortressSites));
    // Each path's teacher keeps a seed-stable remote home; saved centers never drift after worldgen changes.
    const savedHermitages = Array.isArray(save?.hermitages) ? save.hermitages : [];
    const hermitages = [];
    for (const teacher of TEACHERS) {
      const saved = savedHermitages.find((site) => site.teacherId === teacher.id || site.pathId === teacher.pathId);
      const savedClear = Number.isInteger(saved?.x) && Number.isInteger(saved?.z)
        && hermitages.every((site) => Math.hypot(site.x - saved.x, site.z - saved.z) >= 42);
      const site = savedClear
        ? hermitageAtSpot(this.gen, saved, teacher)
        : planHermitage(this.gen, teacher);
      if (site) hermitages.push(site);
      this.gen.setHermitages(hermitages);
    }
    // the Caldera of the Unmade, where the true Titan sits on its throne (world/caldera.js), kept where the
    // save put it; and the finale played out there (finale.js)
    this.gen.setCaldera(calderaFor(this.gen, save?.caldera));
    this.finale = new Finale(this, save?.finale);
    // the Sunken Colosseum: a terraced pit where the roster's fighters take on the player for coin
    this.gen.setColosseum(planColosseum(this.gen, this.player.spawn, (x, z) => !this.territories.near(x, z, 110).length, save?.colosseum?.site));
    this.mercenaries = new Mercenaries(this, save?.mercenaries); // roaming mercenaries & Guild Enforcers hunting outlaws
    this.colosseum = new Colosseum(this, save?.colosseum);
    this.command = new CommandSystem(this, save?.command); // King NPC retinue & Hero Mercenary/Adventurer warband commands
    // a hero come from an old world brings their warband and their vehicles, which wait beside them
    if (save?.migrated) {
      const s = this.player.spawn;
      const place = (o, x, z) => Object.assign(o, { x, z, y: this.ground(x, z) });
      this.command.allies.forEach((a, i) => { place(a, s.x + 2.5 + (i % 4), s.z + 2.5 + ((i / 4) | 0)); a.guardPos = null; });
      this.vehicles.forEach((v, i) => place(v, s.x - 4.5 - i * 4, s.z + 3.5));
    }
    this.worldStory = new WorldStory(this, save?.worldStory); // 180 World & Mercenary Story Quests connected to Hesper
    this.revealAround(this.player.x, this.player.z, 2, true);
    if (this.gen.camp) this.revealAround(this.gen.camp.x, this.gen.camp.z, 1, false);
    if (this.gen.beginningCity) this.revealAround(this.gen.beginningCity.x, this.gen.beginningCity.z, 1, false);
    // A world saved under an older shape of the land may now have its player out at sea or inside a
    // mountain. Wake them at a fresh start instead; their inventory and progress come along.
    this.relocated = needsRelocation(save);
    if (this.relocated) {
      const p = this.player;
      p.spawn = this.pickSpawn();
      Object.assign(p, { x: p.spawn.x + 0.5, z: p.spawn.z + 0.5, y: undefined, vy: 0, riding: null, bed: null, lost: null });
      this.vehicles = [];
    }
    // Guarantee a few surface coal & copper rocks within easy reach of spawn for the opening goals.
    // Fresh/relocated worlds plan them deterministically; saves restore them; older saves stay untouched.
    const savedStarterOres = !this.relocated && Array.isArray(save?.starterOres)
      ? save.starterOres.filter((o) => o && Number.isInteger(o.x) && Number.isInteger(o.z) && (o.t === 'rock_coal' || o.t === 'rock_copper'))
        .map((o) => ({ x: o.x, z: o.z, t: o.t, v: Number.isInteger(o.v) ? (o.v & 3) : 0 }))
      : null;
    this.starterOres = savedStarterOres ?? (fresh || this.relocated ? planStarterOres(this.gen, this.player.spawn) : []);
    if (this.starterOres.length) this.gen.setStarterOres(this.starterOres);
    if (save?.player && !save.cliffCastles && !this.relocated) {
      const lift = entity => {
        if (!Number.isFinite(entity.y)) return;
        const x = Math.floor(entity.x), z = Math.floor(entity.z), st = this.gen.settlementAt(x, z);
        if (!st?.court) return;
        const oldCourt = Math.max(Math.abs(x - st.x), Math.abs(z - st.z)) <= 15;
        const oldH = oldCourt ? this.gen.natural(st.x, st.z).h : this.gen.natural(x, z).h;
        const tile = this.gen.tile(x, z);
        entity.y += (tile.h0 ?? tile.h) - oldH;
      };
      this.player = { ...this.player };
      this.vehicles = this.vehicles.map(v => ({ ...v }));
      lift(this.player);
      this.vehicles.forEach(lift);
    } else if (Number(save?.gen) === 9) {
      // Keep the same height relative to an untouched floor or flight when loading a cubic-terrain save.
      const align = (entity) => {
        if (!Number.isFinite(entity.y)) return entity;
        const tile = this.gen.tile(Math.floor(entity.x), Math.floor(entity.z));
        if (!tile.settled || tile.water || tile.h0 !== undefined) return entity;
        const rise = tile.h - cubeLevel(tile.h);
        return rise ? { ...entity, y: entity.y + rise } : entity;
      };
      this.player = align(this.player);
      this.vehicles = this.vehicles.map(align);
    }
    // a vehicle that was never saved (the developers' plane) leaves its rider standing
    if (this.player.riding && !this.vehicle) this.player.riding = null;
    this.player.y ??= this.ground(this.player.x, this.player.z);
    this.player.vy ??= 0;
    this.player.thirst ??= MAX_THIRST;
    this.player.stamina ??= MAX_STAMINA;
    this.player.mana ??= 20; // filled to the full bar by the first tick
    this.player.flask ??= 0;
    this.player.breath ??= MAX_BREATH;
    const checkpoints = this.player.checkpoints && typeof this.player.checkpoints === 'object' ? this.player.checkpoints : {};
    this.player.checkpoints = Object.fromEntries(Object.entries(checkpoints).filter(([kind, c]) =>
      ['camp', 'morning', 'sleep'].includes(kind) && c && Number.isFinite(c.x) && Number.isFinite(c.z) && Number.isFinite(c.order)));
    const camp = this.gen.camp, hearth = this.player.checkpoints.camp;
    if (camp && hearth && Number(save?.gen) < 11 &&
        hearth.x === camp.x && hearth.z === camp.z + 3 && cleanLevel(hearth.l) === 0) {
      this.player.checkpoints.camp = { ...hearth, ...camp.fire };
    }
    this.player.checkpointOrder = Math.max(0, Number.isFinite(this.player.checkpointOrder) ? this.player.checkpointOrder : 0,
      ...Object.values(this.player.checkpoints).map((c) => c.order));
    this.updateCapacity();
    // a new character starts with the kit of their class in the pack, and in full health for their stats
    if (startClass) {
      for (const [id, n] of startClass.kit) this.inv.add(id, n);
      this.player.health = this.maxHealth;
      this.player.stamina = this.maxStamina;
      this.player.mana = this.maxMana;
    }
    // Saves from before bags existed may hold items in slots that now need a bag: pull them forward.
    this.inv.slots.forEach((s, i) => {
      if (!s || i < this.inv.limit) return;
      const left = this.inv.add(s.id, s.n);
      this.inv.slots[i] = left ? { id: s.id, n: left } : null;
    });
    this.damage = new Map();
    this.mining = null; // the piece of ground being worked on, and with what: { key, left: blows still needed, total, idle }
    this.striking = null; // the built piece or thing last struck and not yet broken: { key, idle }
    this.wildlife = new Wildlife(this, this.relocated ? [] : save?.livestock);
    this.villagers = new Villagers(this);
    this.zones = new ZoneTracker(this);
    // Recover players saved against a pit lip or wedged into a wall collider from earlier sessions.
    if (save && !this.player.riding && !this.canEnter(this.player.x, this.player.z)) {
      this.depentratePlayer();
    }
    // retroactively unlock titles the player already qualifies for (old saves, or fresh start)
    checkTitleUnlocks(this);
    // a save from before the goal history: count the campfire, tools and shelter Hesper already saw
    if (!this.goals.hadHistory) this.story?.seedGoalHistory?.(this.goals);
    // auto-complete intro goals and Hesper's Day 2 tool step if the player already owns or equips them (or a higher tier)
    this.syncAutoGoals(true);
    this.story?.syncIntroSteps?.();
    this.story?.syncTotemWorldState?.();
  }

  // Where a new world begins: beside Hesper's camp in Story, a long walk from it in Exploration, and
  // genuinely random safe wilderness for a world made without a mode.
  pickSpawn(mode = null) {
    if (mode === 'story') return this.storySpawn();
    if (mode === 'exploration') return this.exploreSpawn();
    return this.wildSpawn();
  }

  // Far enough from every great creature's ground (a territory, or a site of the Twelve) to start or camp there.
  clearOfGreatCreatures(x, z) {
    if (this.territories.near(x, z, CAMP_CLEAR_OF_TERRITORY).length) return false;
    for (const s of this.gen.twelve?.values() ?? []) if (Math.hypot(s.x - x, s.z - z) < CAMP_CLEAR_OF_TERRITORY) return false;
    return true;
  }

  // A friendly place in the wild: gentle lowland with trees close by and fresh water not far off.
  wildSpawn() {
    const clear = (x, z) => this.clearOfGreatCreatures(x, z);
    const home = this.gen.startRegion, reach = Math.sqrt(home.cells) * RCELL * 0.6;
    for (let attempt = 0; attempt < 1500; attempt++) {
      const a = Math.random() * Math.PI * 2, r = reach * Math.sqrt(Math.random());
      const x = Math.round(home.x + Math.cos(a) * r), z = Math.round(home.z + Math.sin(a) * r);
      if (friendlyGround(this.gen, x, z, attempt < 1000 ? 0 : 4, clear)) return { x, z };
    }
    // never the camp's fire: that tile is not a start
    return this.gen.camp ? this.storySpawn() : { x: home.x, z: home.z };
  }

  // Story: open ground about STORY_START tiles south of the camp center, inside the approach clearing.
  storySpawn() {
    const camp = this.gen.camp;
    if (!camp) return this.wildSpawn();
    const fx = camp.x + 0.5, fz = camp.z + 0.5;
    for (const requireStarter of [true, false]) {
      for (let ring = 0; ring <= 6; ring++) {
        const n = Math.max(1, ring * 8);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const x = Math.floor(fx + Math.cos(a) * ring), z = Math.floor(fz + STORY_START + Math.sin(a) * ring);
          const d = Math.hypot(x + 0.5 - fx, z + 0.5 - fz), t = this.gen.tile(x, z);
          if (d < 8 || d > 12 || t.water || t.lava || t.ice || t.land || this.gen.object(x, z)) continue;
          if (t.settled && this.gen.campAt(x, z) !== camp) continue;
          if (requireStarter && (!STARTER_BIOMES.has(t.biome) || this.gen.regionAt(x, z).rid !== this.gen.regionMap.start)) continue;
          return { x, z };
        }
      }
    }
    return { x: camp.x + 1, z: camp.z + 2 }; // an empty tile inside the camp
  }

  // Exploration: a friendly start EXPLORE_NEAR to EXPLORE_FAR tiles from Hesper's fire. The asks are
  // eased in turn (sea, water, trees) when nothing passes; the last resort is any dry lowland there.
  exploreSpawn() {
    const camp = this.gen.camp;
    if (!camp) return this.wildSpawn();
    const clear = (x, z) => this.clearOfGreatCreatures(x, z);
    const inStart = (x, z) => this.gen.regionAt(x, z).rid === this.gen.regionMap.start;
    const ring = () => {
      const a = Math.random() * Math.PI * 2, r = EXPLORE_NEAR + 1 + Math.random() * (EXPLORE_FAR - EXPLORE_NEAR - 2);
      return [Math.round(camp.x + Math.cos(a) * r), Math.round(camp.z + Math.sin(a) * r)];
    };
    for (let ease = 0; ease <= 3; ease++) {
      for (let attempt = 0; attempt < 400; attempt++) {
        const [x, z] = ring();
        if (friendlyGround(this.gen, x, z, ease, clear)) return { x, z };
      }
    }
    for (let attempt = 0; attempt < 2000; attempt++) {
      const [x, z] = ring(), t = this.gen.tile(x, z);
      if (inStart(x, z) && !t.water && !t.lava && !t.ice && !t.settled && STARTER_BIOMES.has(t.biome)) return { x, z };
    }
    for (let attempt = 0; attempt < 2000; attempt++) {
      const [x, z] = ring(), t = this.gen.tile(x, z);
      if (inStart(x, z) && !t.water && !t.lava && !t.ice && !t.settled && LOWLAND.has(t.biome)) return { x, z };
    }
    // any dry tile of the ring, in any biome, before giving up on the distance
    for (let attempt = 0; attempt < 2000; attempt++) {
      const [x, z] = ring(), t = this.gen.tile(x, z);
      if (inStart(x, z) && !t.water && !t.lava && !t.ice && !t.settled) return { x, z };
    }
    return this.storySpawn();
  }

  recordCheckpoint(kind, spot = null) {
    if (!['camp', 'morning', 'sleep'].includes(kind)) return null;
    const p = this.player, at = spot ?? { x: Math.floor(p.x), z: Math.floor(p.z), l: this.playerLevel };
    if (!Number.isFinite(at.x) || !Number.isFinite(at.z)) return null;
    const record = { kind, x: Math.floor(at.x), z: Math.floor(at.z), l: cleanLevel(at.l), day: this.day, order: ++p.checkpointOrder };
    p.checkpoints[kind] = record;
    return record;
  }

  checkpointSpot(record) {
    if (!record) return null;
    const level = cleanLevel(record.l);
    const candidates = record.kind === 'morning' || record.kind === 'start'
      ? [[record.x, record.z]] : [[record.x, record.z + 1], [record.x + 1, record.z], [record.x - 1, record.z], [record.x, record.z - 1]];
    for (const [x, z] of candidates) {
      const tile = this.gen.tile(x, z);
      if (tile.water || tile.lava || this.blocked(x + 0.5, z + 0.5, 0.28, false, level)) continue;
      if (level > 0 && !this.world.getFloor(x, z, level)) continue;
      if (isSeat(level) && !surfaces(tile).some((f) => Math.abs(f - seatY(level)) < 0.05)) continue; // the floor is gone
      if (isSeat(level) && ceilingAbove(tile, seatY(level) + 0.01) - seatY(level) < PLAYER_HEIGHT) continue; // no room to stand
      return { kind: record.kind, x, z, l: level, order: record.order ?? -1 };
    }
    return null;
  }

  validCheckpoint(record) {
    if (!record || !Number.isFinite(record.x) || !Number.isFinite(record.z)) return false;
    const level = cleanLevel(record.l);
    if (record.kind === 'camp') {
      const fire = this.world.getAt(record.x, record.z, level);
      if (fire?.t !== 'campfire' || !fire.placed) return false;
    } else if (record.kind === 'sleep') {
      const bed = this.world.getAt(record.x, record.z, level);
      if (bed?.t !== 'bed' && !record.legacy) return false;
    }
    return !!this.checkpointSpot(record);
  }

  wakeCheckpoint() {
    const p = this.player, records = Object.values(p.checkpoints ?? {});
    if (!p.checkpoints?.sleep && p.bed) records.push({ kind: 'sleep', ...p.bed, order: 0, legacy: true });
    records.sort((a, b) => (b.order ?? 0) - (a.order ?? 0));
    for (const record of records) if (this.validCheckpoint(record)) return this.checkpointSpot(record);
    return this.checkpointSpot({ kind: 'start', ...p.spawn, order: -1 }) ?? { kind: 'start', x: p.spawn.x, z: p.spawn.z, l: 0, order: -1 };
  }

  // Switch this world to one of the named difficulties.
  setDifficulty(id) {
    if (!Object.hasOwn(DIFFICULTIES, id)) return false;
    this.difficulty = id;
    this.rules = { ...DIFFICULTIES[id].rules };
    if (!this.rules.enemies) for (const e of [...this.enemies]) this.removeEnemy(e);
    return true;
  }

  on(fn) { this.listeners.push(fn); }
  emit(type, data = {}) {
    if (type === 'inv') this.noteItems();
    if (type === 'guildrank' || type === 'goal' || type === 'journal' || (type === 'quest' && data?.state === 'done')) {
      checkTitleUnlocks(this);
    }
    for (const fn of this.listeners) fn(type, data);
  }

  // ---- journal ----
  // Whatever is in the pack or worn has been held, and is written up in the journal from then on.
  /**
   * Records all currently carried and worn items into the journal, wardrobe, and Guild rank armor registry.
   *
   * How: Iterates over `this.inv.slots`, `this.armor.slots`, and `this.outfit`, adding each item id to
   * `this.journal.items`, unlocking cosmetic outfits via `unlockOutfit()`, and registering Guild rank
   * armor sets via `unlockRankArmor()` whenever any piece with `ITEMS[id].rankSet` is received.
   * Why: Centralizes discovery/registration on the canonical `'inv'` event path so promotions, looting,
   * trading, and equipping all consistently register Guild rank armor in the crafting menu.
   * Benefits:
   * - Single hook guarantees no acquisition path misses recipe registration.
   * - Emits the registration toast at most once per rank set.
   */
  noteItems() {
    for (const slot of [...this.inv.slots, ...this.armor.slots, this.outfit]) {
      if (!slot) continue;
      this.journal.items.add(slot.id);
      if (ITEMS[slot.id]?.outfit) this.unlockOutfit(slot.id);
      if (ITEMS[slot.id]?.rankSet) this.unlockRankArmor(ITEMS[slot.id].rankSet);
    }
  }

  unlockOutfit(id) {
    const outfit = outfitOf(id);
    if (!outfit || this.wardrobe.has(id)) return false;
    this.wardrobe.add(id);
    this.toast(`Design unlocked: ${outfit.name}`);
    return true;
  }

  /**
   * Registers an Adventurers' Guild rank armor set in the crafting menu so it can be quick-equipped and recrafted.
   *
   * How: Validates `rank` against `RANK_SET`, adds it to `this.unlockedRankArmor` if not yet present,
   * and emits a one-time toast notification unless `silent` is true.
   * Why: Guild rank armor pieces wear down and can break or be lost; registering the set once received
   * unlocks its 6-piece dropdown in the Armor crafting tab for both 1-click equipping and recrafting.
   * Benefits:
   * - Idempotent registration prevents duplicate toasts when multiple pieces of a set arrive together.
   * - Persists across saves via `serialize().unlockedRankArmor`.
   *
   * @param {string} rank - Guild rank key (`'E'` through `'EX'`).
   * @param {{ silent?: boolean }} [options] - Optional flags (`silent: true` suppresses the toast).
   * @returns {boolean} True when newly registered; false if invalid or already registered.
   */
  unlockRankArmor(rank, { silent = false } = {}) {
    const set = RANK_SET[rank];
    if (!set || this.unlockedRankArmor.has(rank)) return false;
    this.unlockedRankArmor.add(rank);
    if (!silent) this.toast(`Armor recipe registered: ${set.name} set (Rank ${rank})`);
    return true;
  }

  applyOutfit(id) {
    if (!this.character || (id !== null && !this.wardrobe.has(id))) return false;
    this.character.look.outfit = id;
    return true;
  }

  // A creature seen up close for the first time gets its page.
  noteCreature(kind, name = LORE[kind]?.name ?? kind) {
    if (this.journal.seen.has(kind)) return;
    this.journal.seen.add(kind);
    this.toast(`Chronicle: ${name} added to the creature logbook`);
    this.emit('journal', { kind });
  }
  toast(text) { this.emit('toast', { text }); }

  // The world ends at sea: past WORLD_EDGE_X / _Z the player (and whatever they ride) is held back.
  keepInWorld(dt) {
    const clamp = (o) => {
      if (!o) return false;
      const x = Math.max(-WORLD_EDGE_X, Math.min(WORLD_EDGE_X, o.x)), z = Math.max(-WORLD_EDGE_Z, Math.min(WORLD_EDGE_Z, o.z));
      const moved = x !== o.x || z !== o.z;
      o.x = x;
      o.z = z;
      return moved;
    };
    const held = clamp(this.player) | clamp(this.vehicle);
    this.edgeWarn = Math.max(0, (this.edgeWarn ?? 0) - dt);
    if (held && !this.edgeWarn) {
      this.toast('The sea grows too wild to go on.');
      this.edgeWarn = 6;
    }
  }
  // news for the whole world (a great creature about to break loose): large, across the screen
  herald(text) { this.emit('herald', { text }); }

  /**
   * Dispatches a structured Assassin's Creed Odyssey-style UI console announcement event.
   *
   * How: Records the payload in `this.zones` history (when initialized) and emits `'announce'`
   * for the HUD console banner renderer and synthesized audio stings.
   * Why: Gives combat victories (Legendary+ creatures, Mercenaries, Guild Enforcers, Keepers) and
   * world zone entries (Regions, Restricted Fortresses, Boss Territories, Velaris Sanctuary) a
   * single, clean event channel decoupled from routine bottom-left toasts.
   * Benefits:
   * - Consistent announcement history and priority queueing across every game subsystem.
   * - Zero coupling to DOM or audio APIs so all triggers remain unit-testable.
   *
   * @param {Object|null} payload - Normalized announcement payload from `game/announcements.js`.
   */
  announce(payload) {
    if (!payload) return;
    this.zones?.record(payload);
    this.emit('announce', payload);
  }

  get held() { return this.inv.slots[this.selected]; }
  // rain: every third day or so, for the middle part of the day; it waters the fields
  get raining() {
    // it never rains in the frozen region (it snows) or over the volcanic lands
    const t = this.gen.tile(Math.floor(this.player.x), Math.floor(this.player.z));
    return hash2(this.day, 7, this.seed) < 0.3 && this.time > 0.14 && this.time < 0.4 && t.frost <= 0 && t.heat <= 0;
  }
  get canSprint() { return !this.player.winded && this.player.stamina > 0 && !this.inWater && !this.player.riding; }
  get isNight() { return this.time > 0.56 && this.time < 0.96; }

  // Changing what this saves, or how the constructor reads it, in a way another build would misread?
  // Bump SAVE_VERSION and add a migration step in save-version.js. `version` stays the first key.
  serialize() {
    return {
      version: SAVE_VERSION,
      seed: this.seed, worldType: this.gen.kind, mode: this.story.mode, story: this.story.toJSON(), camp: this.gen.camp ? { x: this.gen.camp.x, z: this.gen.camp.z } : undefined, starterOres: this.starterOres?.length ? this.starterOres : undefined, beginningCity: this.gen.beginningCity ? { x: this.gen.beginningCity.x, z: this.gen.beginningCity.z } : undefined, exileCity: this.gen.exileCity ? { x: this.gen.exileCity.x, z: this.gen.exileCity.z } : undefined, difficulty: this.difficulty, rules: this.rules, character: this.character, gen: GEN_VERSION, rivers: 1, landmarks: this.gen.noLandmarks ? undefined : 1, caves: this.gen.noChambers ? undefined : 1, hearts: Object.fromEntries(this.hearts), restored: [...this.gen.restored], roads: 1, cliffCastles: true, world: this.world.toJSON(), floors: Object.fromEntries(this.world.floors), roofs: Object.fromEntries(this.world.roofs), upper: this.world.upperJSON(), torches: this.world.torchesJSON(), ground: this.groundToSave(),
      livestock: this.wildlife.list.filter(a => a.tame), markers: this.markers, progress: this.progress.toJSON(), xpCarry: this.xpCarry, actives: this.actives.toJSON(), guild: this.guild.toJSON(), dungeons: this.dungeons.toJSON(), titles: this.titles.toJSON(),
      armor: this.armor.slots, outfit: this.outfit, wardrobe: [...this.wardrobe], unlockedRankArmor: [...this.unlockedRankArmor], vehicles: this.vehicles.filter((v) => !v.dev), inv: this.inv.slots, coins: this.inv.coins, craft: this.craftGrid.slots, goals: this.goals.toJSON(), quests: this.quests.toJSON(), encounters: this.encounters.toJSON(),
      territories: this.territories.toJSON(), hiddenBeasts: this.hiddenBeasts.toJSON(), twelve: this.twelve.toJSON(), questlines: this.questlines.toJSON(), trials: this.trials.toJSON(),
      fortressLayoutVersion: FORTRESS_LAYOUT_VERSION,
      settlementLayoutVersion: SETTLEMENT_LAYOUT_VERSION,
      fortresses: this.gen.fortresses ? [...this.gen.fortresses.values()].map((f) => ({ key: f.key, x: f.x, z: f.z, h: f.h })) : undefined,
      hermitages: this.gen.hermitages?.map(({ x, z, pathId, teacherId }) => ({ x, z, pathId, teacherId })),
      colosseum: this.gen.colosseum ? { site: { x: this.gen.colosseum.x, z: this.gen.colosseum.z, h: this.gen.colosseum.h, layoutVersion: COLOSSEUM_LAYOUT_VERSION }, ...this.colosseum.toJSON() } : undefined,
      caldera: this.gen.caldera ? { x: this.gen.caldera.x, z: this.gen.caldera.z } : undefined, finale: this.finale.toJSON(),
      worldStory: this.worldStory.toJSON(),
      disasters: this.disasters.toJSON(), raids: this.raids.toJSON(), gameOver: this.gameOver || undefined, law: this.law.toJSON(), mercenaries: this.mercenaries.toJSON(), command: this.command.toJSON(),
      day: this.day, time: this.time, selected: this.selected, player: this.player,
      shatteredGround: this.shatteredGround.size ? Object.fromEntries(this.shatteredGround) : undefined,
      playerFloors: this.playerFloors.size ? [...this.playerFloors] : undefined,
      playerRoofs: this.playerRoofs.size ? [...this.playerRoofs] : undefined,
      explored: [...this.explored],
      discoveredRegions: [...this.discoveredRegions],
      journal: { seen: [...this.journal.seen], slain: this.journal.slain, items: [...this.journal.items], places: [...this.journal.places] },
      stats: { ...this.stats },
    };
  }

  /**
   * Marks `EXPLORE_CELL` sectors within `radiusCells` of `(x, z)` as explored on the world map.
   *
   * How: Converts `(x, z)` to sector coordinates `(cx, cz)` divided by `EXPLORE_CELL` and adds all
   * circularly within `radiusCells` into `this.explored`.
   * Why: Powers the Assassin's Creed-style world-map fog-of-war so unexplored regions remain shrouded
   * until the player travels there or restores a lookout tower.
   * Benefits:
   * - Lightweight integer-grid storage keeps save files compact even across huge journeys.
   *
   * @param {number} x - World X coordinate.
   * @param {number} z - World Z coordinate.
   * @param {number} [radiusCells=2] - Radius in `EXPLORE_CELL` sectors to reveal.
   * @param {boolean} [discoverRegion=true] - Whether to also mark the region containing `(x, z)` as discovered.
   * @returns {number} Number of newly revealed sectors.
   */
  revealAround(x, z, radiusCells = 2, discoverRegion = true) {
    const cx = Math.floor(x / EXPLORE_CELL), cz = Math.floor(z / EXPLORE_CELL);
    const r2 = radiusCells * radiusCells + 0.5;
    let added = 0;
    for (let dz = -radiusCells; dz <= radiusCells; dz++) {
      for (let dx = -radiusCells; dx <= radiusCells; dx++) {
        if (dx * dx + dz * dz > r2) continue;
        const key = `${cx + dx},${cz + dz}`;
        if (!this.explored.has(key)) {
          this.explored.add(key);
          added++;
        }
      }
    }
    if (discoverRegion) this.discoverRegionAt(x, z);
    return added;
  }

  /**
   * Marks the named world region containing `(x, z)` as discovered for gradual map reveals.
   *
   * How: Resolves the region id (`rid`) with `gen.regionAt(x, z)` and adds it to `this.discoveredRegions`.
   * Why: Boss grounds (`?`) and regional map details must stay hidden until the player reaches that region.
   * Benefits:
   * - O(1) lookup against the region grid with zero allocation once a region is already discovered.
   * - Persists cleanly in saves and migrates older saves from `this.explored`.
   *
   * @param {number} x - World X coordinate.
   * @param {number} z - World Z coordinate.
   * @returns {boolean} True if this call newly discovered the region.
   */
  discoverRegionAt(x, z) {
    const rid = this.gen?.regionAt?.(x, z)?.rid;
    if (!Number.isInteger(rid) || this.discoveredRegions.has(rid)) return false;
    this.discoveredRegions.add(rid);
    return true;
  }

  /**
   * Checks whether a named world region (`rid`) has been discovered by the player.
   *
   * How: Tests membership of `rid` in `this.discoveredRegions`.
   * Why: Gates boss-ground question-mark pins and regional discovery state on the world map.
   * Benefits:
   * - Keeps the early-game map clear while revealing boss grounds region by region.
   *
   * @param {number} rid - Region index in `gen.regionMap.regions`.
   * @returns {boolean} True when the region is discovered.
   */
  isRegionDiscovered(rid) {
    return Number.isInteger(rid) && this.discoveredRegions.has(rid);
  }

  /**
   * Checks whether the named world region at `(x, z)` has been discovered by the player.
   *
   * How: Resolves `rid` via `gen.regionAt(x, z)` and delegates to `isRegionDiscovered(rid)`.
   * Why: Provides a coordinate-based check for world sites, Keepers, Twelve seals, and boss arenas.
   * Benefits:
   * - Single source of truth for region-level discovery across `BigMap` and pure rules modules.
   *
   * @param {number} x - World X coordinate.
   * @param {number} z - World Z coordinate.
   * @returns {boolean} True when the coordinate's region is discovered.
   */
  isRegionDiscoveredAt(x, z) {
    return this.isRegionDiscovered(this.gen?.regionAt?.(x, z)?.rid);
  }

  /**
   * Checks whether an `EXPLORE_CELL` sector `(sx, sz)` has been explored.
   *
   * How: Queries `this.explored.has(`${sx},${sz}`)`.
   * Why: Fast O(1) lookup used by `BigMap.drawFog()` when rendering visible fog sectors.
   * Benefits:
   * - Zero string parsing or allocation per tile.
   *
   * @param {number} sx - Sector X index.
   * @param {number} sz - Sector Z index.
   * @returns {boolean} True if explored.
   */
  isExploredCell(sx, sz) {
    return this.explored.has(`${sx},${sz}`);
  }

  /**
   * Checks whether world coordinate `(x, z)` lies inside an explored sector.
   *
   * How: Floors `(x, z)` by `EXPLORE_CELL` and delegates to `isExploredCell()`.
   * Why: Used by region labels, region cards, and markers to determine whether a spot is hidden by fog.
   * Benefits:
   * - Consistent fog boundary across terrain, labels, and markers.
   *
   * @param {number} x - World X coordinate.
   * @param {number} z - World Z coordinate.
   * @returns {boolean} True if explored.
   */
  isExploredAt(x, z) {
    return this.isExploredCell(Math.floor(x / EXPLORE_CELL), Math.floor(z / EXPLORE_CELL));
  }

  /**
   * Immediately updates world-map fog exploration for the player's current position or active vehicle.
   *
   * How: Reads `(vehicle.x, vehicle.z)` when riding or `(player.x, player.z)` on foot, scales sight
   * radius by travel mode (`4` sectors flying, `3` sectors in land/sea vehicles, `2` on foot), and
   * calls `revealAround()` whenever the current sector or sight tier changes.
   * Why: Relying solely on the 2-second `journalScan` timer caused fast vehicles (boats, planes,
   * airships, cars) to skip intermediate sectors or lag behind when opening the map mid-trip.
   * Benefits:
   * - Continuous, gap-free fog clearing during vehicle and flight travel with negligible CPU cost.
   *
   * @returns {number} Number of newly revealed sectors (0 if still in the same cell and sight tier).
   */
  revealForPlayer() {
    const v = this.vehicle;
    const x = v?.x ?? this.player.x;
    const z = v?.z ?? this.player.z;
    this.discoverRegionAt(x, z);
    const sight = v ? (VEHICLES[v.kind]?.fly ? 4 : 3) : 2;
    const key = `${Math.floor(x / EXPLORE_CELL)},${Math.floor(z / EXPLORE_CELL)}:${sight}`;
    if (key === this._exploreCellKey) return 0;
    this._exploreCellKey = key;
    return this.revealAround(x, z, sight);
  }

  // ---- vehicles ----
  // The vehicle the player is riding, or null.
  get vehicle() {
    const id = this.player.riding;
    return id ? this.vehicles.find((v) => v.id === id) ?? null : null;
  }

  // In a submarine below the surface (for the underwater look; the crew still has air).
  get underwater() {
    const v = this.vehicle;
    return this.submerged || (!!v && v.kind === 'submarine' && v.y < this.waterAt(v.x, v.z) + VEHICLES.submarine.float - 0.65);
  }

  launchProblem(kind, tx, tz) {
    const tile = this.gen.tile(tx, tz);
    const spec = VEHICLES[kind], size = `${Math.round(spec.halfLength * 2)} by ${Math.round(spec.halfWidth * 2)} tiles`;
    if (spec.land) {
      if (tile.water || tile.lava || !this.inReach(tx, tz) || this.blocked(tx + 0.5, tz + 0.5)) return 'Set it down on clear ground nearby';
      return vehicleFits(this, kind, tx + 0.5, tz + 0.5, 0) ? null : `It needs clear, level ground: about ${size}`;
    }
    if (!tile.water || Math.hypot(tx + 0.5 - this.player.x, tz + 0.5 - this.player.z) > REACH + 0.5) {
      return 'Aim at water close to you to launch it';
    }
    if (spec.dive && tile.h - tile.bed < 2) return 'A submarine needs deeper water';
    return vehicleFits(this, kind, tx + 0.5, tz + 0.5, 0) ? null : `It needs ${spec.dive ? 'deep' : 'open'} water with room to float: about ${size}`;
  }

  launch(tx, tz) {
    const held = this.held, kind = held && ITEMS[held.id].vehicle;
    if (!kind) return false;
    const problem = this.launchProblem(kind, tx, tz);
    if (problem) {
      this.toast(problem);
      return false;
    }
    this.inv.removeAt(this.selected, 1);
    // a vehicle that was picked up comes back with the fuel and condition it left with
    const v = normalizeVehicle({ id: this.nextVehicleId++, kind, x: tx + 0.5, z: tz + 0.5, y: VEHICLES[kind].land ? this.ground(tx, tz) : this.waterAt(tx + 0.5, tz + 0.5) + VEHICLES[kind].float, dir: 0, fuel: held.fuel, hp: held.hp });
    if (held.drive) v.drive = held.drive;
    if (held.plate) v.plate = held.plate;
    if (ITEMS[held.id].frame) v.stage = 0; // only the frame so far
    this.vehicles.push(v);
    this.toast(v.stage === 0 ? `${ITEMS[held.id].name} set down. ${this.partNote(v)}`
      : `${ITEMS[held.id].name} launched. Press F next to it to get ${STEP_ON.includes(kind) ? 'on' : 'in'}`);
    this.record('place:' + kind);
    this.emit('inv');
    return true;
  }

  // What stands in a vehicle's way on a tile, as the girth it fills: half a tile for a wall or a
  // shut door or gate, its own radius for a tree, a rock or a bush, and 0 for nothing.
  obstacleAt(tx, tz) {
    const obj = this.world.get(tx, tz);
    if (!obj) return 0;
    const od = OBJECTS[obj.t];
    if (od.block || od.stairs || ((obj.t === 'gate' || od.gate) && !obj.open) || (od.door && obj.open !== true)) return 0.5;
    return od.solid ?? 0;
  }

  // The nearest vehicle within reach of the player (a submarine may be below you). Reach is from
  // its sides, not its middle: a tank is boarded from its nose as easily as from beside its turret.
  vehicleNear(range = 1.6) {
    const p = this.player;
    let best = null, bestD = range;
    for (const v of this.vehicles) {
      const d = footprintDistance(v, p.x, p.z) + Math.hypot(v.x - p.x, v.z - p.z) * 1e-3; // of two you stand over, the nearer middle
      if (d < bestD && Math.abs(v.y - p.y) < 3) {
        best = v;
        bestD = d;
      }
    }
    return best;
  }

  get flying() { return !!this.vehicle && !!VEHICLES[this.vehicle.kind].fly; }
  // In the developers' plane: nothing can hurt, and nobody gets hungry or tired.
  get invulnerable() { return this.flying && !!this.vehicle.dev; }

  /**
   * Determines whether the player is currently airborne (off the ground and not swimming or climbing).
   *
   * How: Returns true when soaring, gliding, riding an airborne flying vehicle (`vehicle.air`), or
   * standing/falling more than `STEP_LIP` above the supporting floor (`standY`); returns false when
   * swimming, climbing a vine, or riding a water/submerged vehicle.
   * Why: Airborne players should not feel ground-transmitted camera shake from giant footsteps,
   * slams, or earth tremors while still hearing stomp audio and being targetable by aerial attacks.
   * Benefits:
   * - Single authoritative rule shared by tremor handling, camera shake suppression, and creature AI.
   *
   * @returns {boolean} True when the player is in the air.
   */
  get inAir() {
    if (this.soaring || this.gliding || this.vehicle?.air) return true;
    if (this.swimming || this.climbing) return false;
    if (this.vehicle) {
      const spec = VEHICLES[this.vehicle.kind];
      if (!spec || spec.dive || !spec.land) return false;
      return this.vehicle.y > this.standY(this.vehicle.x, this.vehicle.z, this.vehicle.y) + STEP_LIP;
    }
    return this.player.y > this.standY(this.player.x, this.player.z) + STEP_LIP;
  }

  // ---- fuel and condition ----
  // A vehicle pushed into the world without them (an old save, a test) is made whole on first use.
  readyVehicle(v) {
    if (v.hp === undefined || (VEHICLES[v.kind].fuelCapacity && v.fuel === undefined)) normalizeVehicle(v);
    return v;
  }

  vehicleName(v) { return VEHICLES[v.kind].name ?? ITEMS[v.kind]?.name ?? 'Aircraft'; }

  vehicleStatus(v = this.vehicle) { return v ? vehicleCondition(this.readyVehicle(v), this.dev) : null; }

  // Can it move under its own power right now? Says why not, once, until something changes.
  canDrive(v) {
    const state = this.vehicleStatus(v);
    if (state.disabled) return false;
    if (!state.empty) return true;
    if (this.fuelWarned !== v.id) {
      this.fuelWarned = v.id;
      this.toast(`Out of fuel. Hold a fuel canister beside the ${this.vehicleName(v).toLowerCase()} and press F`);
      this.emit('vehicle', { kind: v.kind });
    }
    return false;
  }

  // Charge for ground actually covered (and height gained, for an aircraft).
  burnFuel(v, metres, climb = 0) {
    const state = this.vehicleStatus(v);
    if (!state.powered || state.infinite) return;
    const cost = fuelCost(v.kind, metres, climb);
    if (cost <= 0) return;
    v.fuel = Math.max(0, v.fuel - cost);
    if (v.fuel <= 0) this.canDrive(v); // says so at once
  }

  // Pour the held fuel canister into a powered vehicle. Returns true when it went in.
  refuel(v = this.vehicleNear()) {
    const held = this.held;
    if (!v || v.stage !== undefined || held?.id !== 'fuel_canister') return false;
    const state = this.vehicleStatus(v), name = this.vehicleName(v);
    if (!state.powered) {
      this.toast(`The ${name.toLowerCase()} needs no fuel`);
      return false;
    }
    if (state.fuel >= state.fuelCapacity) {
      this.toast(`The ${name.toLowerCase()} is already full`);
      return false;
    }
    // the empty comes back: there has to be somewhere to put it
    const cap = this.capacity, slots = this.inv.slots;
    const room = this.endlessBag || held.n === 1 || slots.some((s, i) => i < cap && (!s || (s.id === 'empty_canister' && s.n < stackSize('empty_canister'))));
    if (!room) {
      this.toast('Make room for the empty canister first');
      return false;
    }
    v.fuel = Math.min(state.fuelCapacity, state.fuel + FUEL_PER_CANISTER);
    this.inv.removeAt(this.selected, 1);
    this.inv.add('empty_canister', 1);
    if (this.fuelWarned === v.id) this.fuelWarned = null;
    this.toast(`${name} refuelled: ${Math.round((v.fuel / state.fuelCapacity) * 100)}%`);
    this.record('refuel');
    this.emit('inv');
    this.emit('vehicle', { kind: v.kind });
    return true;
  }

  // Use the held repair kit on a damaged vehicle: a quarter of its full condition back.
  repairVehicle(v = this.vehicleNear()) {
    if (!v || v.stage !== undefined || this.held?.id !== 'repair_kit') return false;
    const state = this.vehicleStatus(v), name = this.vehicleName(v);
    if (state.hp >= state.maxHp) {
      this.toast(`The ${name.toLowerCase()} needs no repair`);
      return false;
    }
    v.hp = Math.min(state.maxHp, state.hp + state.maxHp * REPAIR_SHARE);
    this.inv.removeAt(this.selected, 1);
    this.toast(`${name} repaired: ${Math.round((v.hp / state.maxHp) * 100)}%`);
    this.record('repair');
    this.emit('inv');
    this.emit('vehicle', { kind: v.kind });
    return true;
  }

  // Damage to a vehicle: the one being ridden unless another is named. Returns how much it took.
  // At nothing it is disabled: it stops, its rider (if it has one) is put out somewhere safe, and
  // it stays in the world to be repaired. One still being built takes none.
  damageVehicle(amount, from = null, v = this.vehicle) {
    if (!v || v.stage !== undefined || !(amount > 0)) return 0;
    this.readyVehicle(v);
    if (v.hp <= 0) return 0;
    const taken = Math.min(v.hp, amount);
    v.hp = v.hp - taken < 1e-9 ? 0 : v.hp - taken;
    this.emit('vehiclehit', { kind: v.kind, hp: v.hp, maxHp: VEHICLES[v.kind].maxHp, from });
    if (v.hp <= 0) {
      this.quests.cargoLost(v); // whatever it carried is lost with it
      this.toast(`Your ${this.vehicleName(v).toLowerCase()} is wrecked. Hold a repair kit beside it and press F`);
      if (v === this.vehicle) this.eject(v);
    }
    return taken;
  }

  // Is there open air over this tile at a vehicle's height, with ground somewhere below to come down
  // on? A machine on wheels or tracks drives off an edge into it, however high, and falls.
  openBelow(v, tile) {
    const room = Math.min((VEHICLES[v.kind].seat ?? 0) + PLAYER_HEIGHT, 2);
    return !solidAt(tile, v.y + STEP_LIP + 0.02, v.y + room) && floorBelow(tile, v.y) <= v.y + 1e-6;
  }

  // A machine on wheels or tracks keeps to the ground, down any step it could climb back up. Off a
  // higher edge it falls, rolling on as it goes, and comes down hard (see crashLanding).
  vehicleGravity(v, x, z, dt) {
    if (this.fall && this.fall.id !== v.id) this.fall = null;
    const climb = VEHICLES[v.kind].climb ?? 0.55;
    // a floor it can step to, up or down, with room for it
    const step = this.fall ? null : this.mountFloor(v, x, z, climb);
    if (step !== null) {
      v.y = step;
      return;
    }
    // otherwise the floor below it, which it drops to if it is more than a step down
    const ground = floorBelow(this.gen.tile(Math.floor(x), Math.floor(z)), v.y);
    if (!this.fall && v.y - ground <= climb + 1e-6) {
      v.y = ground;
      return;
    }
    const fall = (this.fall ??= { id: v.id, vy: 0, from: v.y });
    fall.vy -= GRAVITY * dt;
    v.y = Math.max(ground, v.y + fall.vy * dt);
    if (v.y > ground) return;
    this.fall = null;
    this.crashLanding(v, fall.from - ground);
  }

  // The landing after a fall: a drop deeper than the vehicle takes in its stride wears it, and
  // jolts whoever is inside, less what the vehicle and its plating shield them from.
  crashLanding(v, drop) {
    const { wear, jolt } = fallHarm(drop);
    this.emit('crash', { x: v.x, y: v.y, z: v.z, drop, hard: wear > 0 });
    if (wear <= 0) return;
    const aboard = this.player.riding === v.id, felt = jolt * (1 - this.vehicleArmor);
    this.damageVehicle(wear, null, v); // a wreck puts its crew out
    if (aboard && felt > 0) this.hurt(felt, null, false);
  }

  // A vehicle left mid-fall comes straight down onto the ground below it, without harm.
  settle(v) {
    if (this.fall?.id !== v.id) return;
    this.fall = null;
    v.y = floorBelow(this.gen.tile(Math.floor(v.x), Math.floor(v.z)), v.y);
  }

  // Out of a vehicle that can no longer carry you. An aircraft comes down onto whatever is under
  // it; a boat or submarine floats at the surface; the rider is left beside or on top of it.
  eject(v) {
    this.settle(v);
    const p = this.player, spec = VEHICLES[v.kind];
    if (spec.fly) {
      const sea = this.waterAt(v.x, v.z), top = this.topAt(v.x, v.z), wet = top <= sea;
      v.y = wet ? sea : top;
      delete v.air;
      delete v.landing;
      p.riding = null;
      p.vy = 0;
      p.y = wet ? this.standY(p.x, p.z, sea) : top;
      this.emit('ride', { kind: null });
      return;
    }
    if (!spec.land) v.y = this.waterAt(v.x, v.z) + spec.float;
    this.dismount();
  }

  // What F does beside this vehicle, and the word for it: mend it, fuel it, fit its next part,
  // or get in. null when there is no vehicle.
  vehicleAction(v = this.vehicleNear()) {
    if (!v) return null;
    if (v.stage !== undefined) return { action: 'fit', label: 'Fit part' };
    const state = this.vehicleStatus(v), held = this.held?.id;
    if (held === 'repair_kit' && state.hp < state.maxHp) return { action: 'repair', label: 'Repair' };
    if (state.disabled) return { action: 'disabled', label: 'Needs repair' };
    if (held === 'fuel_canister' && state.powered && state.fuel < state.fuelCapacity) return { action: 'refuel', label: 'Refuel' };
    if (held === 'horse_armor' && BARDED.includes(v.kind) && v.plate !== 'horse_armor') return { action: 'armor', label: 'Armor it' };
    return { action: 'board', label: VEHICLES[v.kind].mount ? 'Mount' : 'Board' };
  }

  // The highest thing to stand on at a spot: the ground, the top of any rock over it, or the water.
  topAt(x, z) {
    const t = this.gen.tile(Math.floor(x), Math.floor(z));
    return Math.max(t.h, ...surfaces(t)); // a water tile's h is its surface
  }

  // Where the water is at this spot: the surface of a water tile (the sea's, or a river's or pool's), else sea level.
  waterAt(x, z) {
    const t = this.gen.tile(Math.floor(x), Math.floor(z));
    return t.water ? t.h : WATER_Y;
  }

  // For developers: get into a plane on the spot, or bring it in to land as F does. It stays parked
  // where it comes down, until P calls a fresh one (there is only ever one).
  // The plane is never saved and never offered to players; main.js wires it up on the dev server only.
  devPlane() {
    const p = this.player, v = this.vehicle;
    if (v && !v.dev) return false; // already riding something else: a plane that was built is left alone
    if (v) return this.dismount();
    for (let i = this.vehicles.length - 1; i >= 0; i--) if (this.vehicles[i].dev) this.vehicles.splice(i, 1);
    const plane = normalizeVehicle({ id: this.nextVehicleId++, kind: 'plane', x: p.x, z: p.z, y: this.topAt(p.x, p.z) + PLANE_CLEAR + 4, dir: 0, dev: true, air: AIRBORNE });
    this.vehicles.push(plane);
    p.riding = plane.id;
    p.vy = 0;
    this.emit('ride', { kind: 'plane' });
    return true;
  }

  // ---- building a vehicle: the frame stands in the world and takes its parts one at a time ----
  // What an unfinished vehicle is waiting for, [item, how many], or null once it is whole.
  nextPart(v) { return v.stage === undefined ? null : VEHICLES[v.kind].parts[v.stage] ?? null; }

  partNote(v) {
    const next = this.nextPart(v);
    if (!next) return '';
    const [id, n] = next, name = ITEMS[id].name.toLowerCase();
    return `Next: ${n > 1 ? n + ' × ' : ''}${name} (you have ${this.inv.count(id)}). Stand by it and press F`;
  }

  // Fit the next part from the inventory. Returns true if it went on.
  fitPart(v = this.vehicleNear()) {
    const next = v && this.nextPart(v);
    if (!next) return false;
    const [id, n] = next;
    if (!this.inv.has(id, n)) {
      this.toast(this.partNote(v));
      return false;
    }
    this.inv.remove(id, n);
    v.stage++;
    const done = v.stage >= VEHICLES[v.kind].parts.length;
    if (done) delete v.stage;
    this.toast(done ? `${this.vehicleName(v)} finished! Press F to get ${STEP_ON.includes(v.kind) ? 'on' : 'in'}`
      : `Fitted the ${ITEMS[id].name.toLowerCase()}. ${this.partNote(v)}`);
    this.record(done ? 'build:' + v.kind : 'fit:' + id);
    this.emit('inv');
    this.emit('built', { kind: v.kind, done });
    return true;
  }

  // Everything a vehicle is built from, frame first, as [[item, n], ...]; null for one that is not built.
  vehicleKit(kind) {
    const spec = VEHICLES[kind];
    return spec?.parts && spec.frame && ITEMS[kind] ? [[spec.frame, 1], ...spec.parts] : null;
  }

  canAssemble(kind) {
    const kit = this.vehicleKit(kind);
    return !!kit && kit.every(([id, n]) => this.inv.has(id, n));
  }

  // With the frame and every part in the pack, put the whole vehicle together in one go, ready to
  // set down. The same as setting the frame down and fitting each part, without the walking about.
  assembleVehicle(kind) {
    const kit = this.vehicleKit(kind);
    if (!kit) return false;
    if (!this.canAssemble(kind)) {
      const missing = kit.filter(([id, n]) => !this.inv.has(id, n)).map(([id, n]) => `${n > 1 ? n + ' × ' : ''}${ITEMS[id].name.toLowerCase()}`);
      this.toast(`Still needed: ${missing.join(', ')}`);
      return false;
    }
    for (const [id, n] of kit) this.inv.remove(id, n);
    this.give(kind, 1);
    this.toast(`${ITEMS[kind].name} assembled. Hold it and Place it where it fits, then get ${STEP_ON.includes(kind) ? 'on' : 'in'}`);
    this.record('build:' + kind);
    this.emit('built', { kind, done: true });
    this.emit('inv');
    return true;
  }

  // ---- improving a finished vehicle ----
  // How fast a vehicle goes, with whatever running gear it has been given.
  vehicleSpeed(v) { return VEHICLES[v.kind].speed * (UPGRADES[v.drive]?.drive ?? 1); }

  // The share of a blow the vehicle being ridden takes for its rider.
  get vehicleArmor() {
    const v = this.vehicle;
    return v ? Math.min(0.9, (VEHICLES[v.kind].protect ?? 0) + (UPGRADES[v.plate]?.plate ?? 0)) : 0;
  }

  // Fit the held running gear or plating to a finished vehicle. What it replaces comes back.
  upgradeVehicle(v = this.vehicleNear()) {
    const id = this.held?.id, up = UPGRADES[id];
    if (!up || !v || v.dev) return false;
    // from here the part in hand is what the key press was about, so it never boards instead
    if (v.stage !== undefined) return this.toast('Finish building it first'), false;
    const slot = up.drive ? 'drive' : 'plate';
    if (v[slot] === id) return this.toast('It already has that'), false;
    const old = v[slot];
    this.inv.removeAt(this.selected, 1);
    v[slot] = id;
    if (old) this.give(old, 1);
    this.toast(`${ITEMS[v.kind].name}: fitted the ${ITEMS[id].name.toLowerCase()}`);
    this.record('upgrade:' + slot);
    this.emit('inv');
    return true;
  }

  // Armor for a saddled horse or war horse: barding that takes more of every blow for its rider.
  armorMount(v = this.vehicleNear()) {
    if (!v || !BARDED.includes(v.kind) || this.held?.id !== 'horse_armor' || v.plate === 'horse_armor') return false;
    this.inv.removeAt(this.selected, 1);
    if (v.plate) this.give(v.plate, 1); // whatever it wore before comes back
    v.plate = 'horse_armor';
    this.toast(`The ${this.vehicleName(v).toLowerCase()} is armored`);
    this.record('armor:' + v.kind);
    this.emit('inv');
    return true;
  }

  board(v = this.vehicleNear()) {
    if (!v || this.player.riding || v.stage !== undefined) return false;
    if (this.vehicleStatus(v).disabled) {
      this.toast(`The ${this.vehicleName(v).toLowerCase()} is wrecked. Hold a repair kit beside it and press F`);
      return false;
    }
    const p = this.player;
    this.fuelWarned = null;
    p.riding = v.id;
    p.x = v.x;
    p.z = v.z;
    p.vy = 0;
    this.record('ride:' + v.kind);
    this.emit('ride', { kind: v.kind });
    return true;
  }

  // The summits of stacks, islands and plateaus are not places one steps onto from the water: is
  // this a tile of the rugged country whose ground is more than a bank above height `y`? Ground
  // anywhere else can be stepped onto at any height, as it always could.
  aboveBank(t, y) { return !!t.land && t.h > y + BANK_LIP; }

  // Step out: onto land beside the vehicle if there is any, otherwise into the water where it floats.
  // The floor a land mount steps to at this spot: up its own climb, down a drop, with room for it and
  // its rider (never asking for more than a tunnel is high). null when there is none.
  // down: the furthest it will step down
  mountFloor(v, x, z, down = DROP) {
    const spec = VEHICLES[v.kind];
    return floorFor(this.gen.tile(Math.floor(x), Math.floor(z)), v.y, { up: spec.climb ?? 0.55, down, height: Math.min((spec.seat ?? 0) + PLAYER_HEIGHT, 2) });
  }

  dismount() {
    const v = this.vehicle;
    if (!v || this.fall) return false; // not while it is still coming down
    // in the air, F brings it in to land, and the pilot gets out once it is down
    return VEHICLES[v.kind].fly && v.air ? this.comeInToLand(v) : this.stepOut(v);
  }

  // Somewhere near an aircraft to come down: dry, level ground (or a flat rock top) with room for
  // all of it and nothing standing in its way, the nearest first and what lies ahead before what
  // lies behind. { x, z, y, dir }, or null when there is nowhere within reach.
  landingSpot(v) {
    const spec = VEHICLES[v.kind], hl = spec.halfLength, hw = spec.halfWidth;
    const span = Math.hypot(hl, hw) + 1, R = LANDING_REACH + Math.ceil(span) + 1, W = 2 * R + 1;
    const cx = Math.floor(v.x), cz = Math.floor(v.z);
    // every tile looked at once: the height it is landed on (NaN where it cannot be) and what stands on it
    const seen = new Uint8Array(W * W), height = new Float64Array(W * W), girth = new Float64Array(W * W);
    const look = (tx, tz) => {
      const i = (tz - cz + R) * W + (tx - cx + R);
      if (!seen[i]) {
        seen[i] = 1;
        const t = this.gen.tile(tx, tz), top = Math.max(t.h, ...surfaces(t));
        height[i] = t.lava || (t.water && !(top > t.h)) ? NaN : top; // water counts only with rock over it
        girth[i] = this.obstacleAt(tx, tz);
      }
      return i;
    };
    const others = this.vehicles.filter((u) => u !== v && Math.hypot(u.x - v.x, u.z - v.z) < LANDING_REACH + 2 * span + 12);
    const fits = (x, z, dir) => {
      const y = height[look(Math.floor(x), Math.floor(z))];
      if (Number.isNaN(y) || others.some((u) => footprintDistance(u, x, z) < span)) return null;
      const c = Math.cos(dir), s = Math.sin(dir);
      for (let tz = Math.floor(z - span); tz <= Math.floor(z + span); tz++) {
        for (let tx = Math.floor(x - span); tx <= Math.floor(x + span); tx++) {
          const dx = tx + 0.5 - x, dz = tz + 0.5 - z, a = Math.abs(dx * c - dz * s), b = Math.abs(dx * s + dz * c);
          const i = look(tx, tz), g = girth[i];
          if (g > 0 && a < hl + g && b < hw + g) return null;
          if (a > hl || b > hw) continue;
          const rise = height[i] - y;
          if (!(rise <= LANDING_RISE && rise >= -LANDING_DIP)) return null; // NaN fails too
        }
      }
      return y;
    };
    // nose along (cos dir, -sin dir); a spot behind counts as half as far again as one ahead
    const nose = v.dir ?? 0, ax = Math.cos(nose), az = -Math.sin(nose), spots = [];
    for (let dz = -LANDING_REACH; dz <= LANDING_REACH; dz += LANDING_GRID) {
      for (let dx = -LANDING_REACH; dx <= LANDING_REACH; dx += LANDING_GRID) {
        const d = Math.hypot(dx, dz);
        if (d <= LANDING_REACH) spots.push([dx, dz, d && d * (1.25 - (0.25 * (dx * ax + dz * az)) / d)]);
      }
    }
    spots.sort((a, b) => a[2] - b[2]);
    for (const [dx, dz] of spots) {
      const x = cx + dx + 0.5, z = cz + dz + 0.5;
      // pointing the way it flies in, else across that (turned right round it covers the same ground)
      const along = dx || dz ? Math.atan2(-dz, dx) : nose;
      for (const dir of [along, along + Math.PI / 2]) {
        const y = fits(x, z, dir);
        if (y !== null) return { x, z, y, dir };
      }
    }
    return null;
  }

  // F in the air: choose somewhere near to land and fly in to it (see glideIn). With nowhere to
  // land it stays up, unless the tank is dry: then it comes down where it is, whatever is below.
  comeInToLand(v) {
    if (v.landing) return true; // already on its way in
    const spot = this.landingSpot(v);
    if (spot) {
      const far = Math.hypot(spot.x - v.x, spot.z - v.z), drop = Math.abs(v.y - spot.y);
      v.landing = { ...spot, left: Math.max(LANDING_TIME, far / this.vehicleSpeed(v), drop / LANDING_SINK) };
      this.emit('vehicle', { kind: v.kind });
      return true;
    }
    if (!this.vehicleStatus(v).empty) {
      this.toast('Nowhere to land near here. Fly on over open, level ground');
      return false;
    }
    v.y = Math.max(this.topAt(v.x, v.z), this.waterAt(v.x, v.z));
    delete v.air;
    return this.stepOut(v);
  }

  // One step of an aircraft's way in to land: straight for the spot it chose, coming down as it
  // goes but never into what rises under it, and turning to the way it will stand. True once it
  // is down and its pilot has stepped out beside it.
  glideIn(v, dt) {
    const p = this.player, to = v.landing, k = to.left > dt ? dt / to.left : 1, dir = v.dir ?? 0;
    to.left -= dt;
    const fromX = p.x, fromZ = p.z;
    p.x += (to.x - p.x) * k;
    p.z += (to.z - p.z) * k;
    v.dir = dir + Math.atan2(Math.sin(to.dir - dir), Math.cos(to.dir - dir)) * k;
    v.y = Math.max(v.y + (to.y - v.y) * k, k < 1 ? this.topAt(p.x, p.z) : -Infinity);
    this.burnFuel(v, Math.hypot(p.x - fromX, p.z - fromZ));
    if (k < 1) return false;
    Object.assign(v, { x: to.x, z: to.z, y: to.y, dir: to.dir });
    p.y = to.y; // so what stands beside it is judged from the ground
    delete v.landing;
    delete v.air;
    return this.stepOut(v);
  }

  // Out of a vehicle that is on the ground or the water.
  stepOut(v) {
    const p = this.player, spec = VEHICLES[v.kind];
    p.riding = null;
    const px = Math.floor(v.x), pz = Math.floor(v.z);
    // The nearest clear tile beside it, not under it. The reach is generous, so a boat nosed up to
    // a ragged coast can always be left. An aircraft is left from under its wing, beside the cabin.
    // What floats is left over its bow onto whatever shore is nearest its middle.
    const hull = spec.land && !spec.fly; // judged by its sides: a car, a tank
    const middle = (x, z) => Math.hypot(x - v.x, z - v.z);
    const beside = (x, z) => (hull ? footprintDistance(v, x, z) > 0.3 : !spec.fly || middle(x, z) > 1.2);
    const away = (x, z) => (hull ? footprintDistance(v, x, z) + middle(x, z) * 1e-3 : middle(x, z));
    let best = null, bestD = hull ? 2.5 : spec.fly ? 3 : Math.max(3, spec.halfLength + 1.5);
    const reach = Math.ceil(bestD + (hull ? Math.max(spec.halfLength, spec.halfWidth) : 0));
    for (let z = pz - reach; z <= pz + reach; z++) {
      for (let x = px - reach; x <= px + reach; x++) {
        const d = away(x + 0.5, z + 0.5), t = this.gen.tile(x, z);
        if (d < bestD && beside(x + 0.5, z + 0.5) && (!spec.fly || Math.abs(this.topAt(x + 0.5, z + 0.5) - v.y) < 0.6) && !t.water && !t.lava && !this.aboveBank(t, v.y) && !this.blocked(x + 0.5, z + 0.5) && (!hull || floorFor(t, v.y, STEP_OFF) !== null)) {
          best = [x, z];
          bestD = d;
        }
      }
    }
    const afloat = spec.land || v.y > this.waterAt(v.x, v.z) + spec.float - 0.65;
    if (best && afloat) {
      p.x = best[0] + 0.5;
      p.z = best[1] + 0.5;
      p.y = spec.fly ? this.topAt(p.x, p.z) : spec.land ? floorFor(this.gen.tile(best[0], best[1]), v.y, STEP_OFF) ?? this.ground(p.x, p.z) : this.ground(p.x, p.z);
    } else p.y = this.deepAt(v.x, v.z) ? Math.min(this.waterAt(v.x, v.z) - FLOAT_SINK, v.y) : this.standY(v.x, v.z);
    this.emit('ride', { kind: null });
    return true;
  }

  // Take a vehicle you are not riding back into the inventory.
  pickupVehicle(v) {
    if (this.player.riding === v.id) return false;
    if (VEHICLES[v.kind].mount) return false; // a living thing is ridden, not put in a pack
    if (v.dev) return this.toast("The developers' plane is not carried. P brings it to you"), false;
    // a finished one is carried whole; a half-built one comes apart into its frame and fitted parts
    const spec = VEHICLES[v.kind];
    const pieces = v.stage === undefined ? [[v.kind, 1]] : [[spec.frame, 1], ...spec.parts.slice(0, v.stage)];
    // a part that does not stack (a sail, a cannon) takes a slot of its own for each one
    const needed = pieces.reduce((sum, [id, n]) => sum + Math.ceil(n / stackSize(id)), 0);
    const free = this.inv.slots.slice(0, this.capacity).filter((s) => !s).length;
    if (!this.endlessBag && free < needed) {
      this.toast('Inventory full');
      return false;
    }
    if (v.hold?.n) {
      this.toast('Unload the cargo first: it is for the harbourmaster, or give up the job');
      return false;
    }
    if (v.stage === undefined) {
      // carried whole, with the fuel and condition it has and whatever it was improved with
      this.readyVehicle(v);
      const slot = { id: v.kind, n: 1, hp: v.hp };
      if (v.fuel !== undefined) slot.fuel = v.fuel;
      if (v.drive) slot.drive = v.drive;
      if (v.plate) slot.plate = v.plate;
      const idx = this.inv.slots.findIndex((s, i) => !s && i < this.inv.limit);
      if (idx >= 0) this.inv.slots[idx] = slot;
      else this.inv.slots.push(slot);
    } else for (const [id, n] of pieces) this.inv.add(id, n);
    this.vehicles.splice(this.vehicles.indexOf(v), 1);
    this.toast(v.stage === undefined ? `Picked up the ${this.vehicleName(v).toLowerCase()}` : `Took the ${ITEMS[spec.frame].name.toLowerCase()} apart`);
    this.emit('inv');
    return true;
  }

  // ---- movement ----  // animal: doors count as walls for animals
  // Animals and creatures never leave the ground, so only what stands on it is in their way. The
  // player is stopped by whatever their body would actually touch: things are judged by height,
  // not by which storey the feet are nearest. So a jump does not carry anyone through a wall or a
  // tree, and neither does the raised seat of a vehicle, while someone upstairs still walks over
  // what stands below and someone below walks under what stands above.
  // y: the height of a creature's feet. With it, a creature meets what is built at its own height
  // and is clear of what stands on a floor far above or below it.
  blocked(x, z, r = 0.28, animal = false, y = null) {
    // a body wider than a tile (the big creatures) can touch things two tiles off
    const cx = Math.floor(x), cz = Math.floor(z), span = r > 0.5 ? Math.ceil(r + 0.5) : 1;
    const by = animal && y !== null ? y : this.player.y;
    const feet = by + STEP_LIP + 0.02, head = by + BODY_REACH;
    for (let tz = cz - span; tz <= cz + span; tz++) {
      for (let tx = cx - span; tx <= cx + span; tx++) {
        const here = this.gen.tile(tx, tz);
        // what is built on a floor of rock in this tile, where the body reaches it
        if (!animal || y !== null) {
          for (const s of this.world.seatsAt(tx, tz)) {
            const base = seatY(s), so = this.world.getAt(tx, tz, s), sd = so && OBJECTS[so.t];
            if (!sd || sd.stairs || base >= head || base + heightOf(so.t) <= feet) continue;
            if (isSquareBlocker(so, sd)) {
              const nx = Math.max(tx, Math.min(x, tx + 1)), nz = Math.max(tz, Math.min(z, tz + 1));
              if (Math.hypot(x - nx, z - nz) < r) return true;
            } else if (sd.solid && Math.hypot(x - tx - 0.5, z - tz - 0.5) < r + sd.solid) return true;
          }
        }
        // a creature wholly under the surface of this tile is clear of what stands on it
        if (animal && y !== null && !here.water && y + BODY_REACH <= here.h + 0.01) continue;
        // whoever walks on rock above a tile is clear of everything standing under it
        if (!animal && ((here.slabs && this.aloft(here)) || this.under(here))) continue;
        if (!animal) {
          // the storeys above the ground: anything there that the body reaches
          for (let l = 1; l <= TOP_LEVEL; l++) {
            const base = here.h + l * STOREY;
            if (base >= head) break;
            const up = this.world.getAt(tx, tz, l), ud = up && OBJECTS[up.t];
            if (!ud || ud.stairs || base + heightOf(up.t) <= feet) continue;
            if (isSquareBlocker(up, ud)) {
              const nx = Math.max(tx, Math.min(x, tx + 1)), nz = Math.max(tz, Math.min(z, tz + 1));
              if (Math.hypot(x - nx, z - nz) < r) return true;
            } else if (ud.solid && Math.hypot(x - tx - 0.5, z - tz - 0.5) < r + ud.solid) return true;
          }
          // and what stands on the ground, unless the feet are already clear over the top of it
          const low = this.world.get(tx, tz);
          if (low && !here.water && here.h + heightOf(low.t) <= feet) continue;
        }
        if (this.gen.tile(tx, tz).water) {
          // the player wades and swims; animals and creatures stay out of the water
          if (animal) {
            const nx = Math.max(tx, Math.min(x, tx + 1)), nz = Math.max(tz, Math.min(z, tz + 1));
            if (Math.hypot(x - nx, z - nz) < r) return true;
          }
          continue;
        }
        const obj = this.world.get(tx, tz);
        if (!obj) continue;
        const od = OBJECTS[obj.t];
        if (animal && y !== null && y >= here.h + heightOf(obj.t) - 0.05) continue; // on rock above it
        if (od.stairs && !animal) continue; // stairs are walked up, not round: canEnter judges them by height
        if (isSquareBlocker(obj, od, animal)) {
          const nx = Math.max(tx, Math.min(x, tx + 1)), nz = Math.max(tz, Math.min(z, tz + 1));
          if (Math.hypot(x - nx, z - nz) < r) return true;
        } else if (od.solid && Math.hypot(x - tx - 0.5, z - tz - 0.5) < r + od.solid) return true;
      }
    }
    return false;
  }

  /**
   * Computes the maximum penetration depth of the player's horizontal collider into any blocking
   * wall, closed door/gate, or solid object at height `y`.
   *
   * How: Mirrors `blocked()` across rock seats, upper storeys `1..TOP_LEVEL`, and ground tiles,
   * using `tilePenetration()` for full-tile walls/doors and radial overlap `r + solid - dist`
   * for circular solid props.
   * Why: `walkingOut` in `move()` previously checked boolean `blocked(p.x, p.z)` with `0.28`
   * (smaller than `PLAYER_RADIUS = 0.47`) and required escaping in one single frame step, which
   * froze players permanently whenever a wall collider overlapped them.
   * Benefits: Allows smooth step-by-step escape away from any wall or regrown prop while firmly
   * blocking movement deeper into or through the obstacle.
   *
   * @param {number} x - Player X coordinate to test.
   * @param {number} z - Player Z coordinate to test.
   * @param {number} [r=PLAYER_RADIUS] - Horizontal collider radius.
   * @param {number} [y=this.player.y] - Feet elevation to test against.
   * @returns {number} Maximum penetration depth (`0` when completely clear).
   */
  blockedOverlap(x, z, r = PLAYER_RADIUS, y = this.player.y) {
    const cx = Math.floor(x), cz = Math.floor(z), span = r > 0.5 ? Math.ceil(r + 0.5) : 1;
    const feet = y + STEP_LIP + 0.02, head = y + BODY_REACH;
    let best = 0;
    const sample = (obj, od, tx, tz) => {
      if (isSquareBlocker(obj, od)) {
        const pen = tilePenetration(x, z, tx, tz, r);
        if (pen > best) best = pen;
      } else if (od.solid) {
        const pen = r + od.solid - Math.hypot(x - tx - 0.5, z - tz - 0.5);
        if (pen > best) best = pen;
      }
    };
    for (let tz = cz - span; tz <= cz + span; tz++) {
      for (let tx = cx - span; tx <= cx + span; tx++) {
        const here = this.gen.tile(tx, tz);
        for (const s of this.world.seatsAt(tx, tz)) {
          const base = seatY(s), so = this.world.getAt(tx, tz, s), sd = so && OBJECTS[so.t];
          if (!sd || sd.stairs || base >= head || base + heightOf(so.t) <= feet) continue;
          sample(so, sd, tx, tz);
        }
        if ((here.slabs && this.aloft(here, y)) || this.under(here, y)) continue;
        for (let l = 1; l <= TOP_LEVEL; l++) {
          const base = here.h + l * STOREY;
          if (base >= head) break;
          const up = this.world.getAt(tx, tz, l), ud = up && OBJECTS[up.t];
          if (!ud || ud.stairs || base + heightOf(up.t) <= feet) continue;
          sample(up, ud, tx, tz);
        }
        if (here.water) continue;
        const obj = this.world.get(tx, tz);
        if (!obj || here.h + heightOf(obj.t) <= feet) continue;
        const od = OBJECTS[obj.t];
        if (!od || od.stairs) continue;
        sample(obj, od, tx, tz);
      }
    }
    return best;
  }

  /**
   * Computes the maximum penetration depth of the player's horizontal collider into solid terrain
   * faces (ledges above `STEP_LIP` or rock slabs/hollow walls at body height).
   *
   * How: Checks every tile around `(x, z)` touched by `r` against the same `solidAt` and height-lip
   * rules used in `canEnter()`, returning the largest `tilePenetration()`.
   * Why: If a player ever starts or lands slightly overlapping a terrain cliff face, step-by-step
   * depentration frees them smoothly without allowing them to walk into solid rock.
   * Benefits: Symmetric unstuck guarantees for both walls and cubic terrain ledges.
   *
   * @param {number} x - Player X coordinate to test.
   * @param {number} z - Player Z coordinate to test.
   * @param {number} [r=PLAYER_RADIUS] - Horizontal collider radius.
   * @param {number} [y=this.player.y] - Feet elevation to test against.
   * @returns {number} Maximum terrain penetration depth (`0` when clear).
   */
  terrainOverlap(x, z, r = PLAYER_RADIUS, y = this.player.y) {
    const lip = this.inWater ? BANK_LIP : STEP_LIP;
    let best = 0;
    for (let tz = Math.floor(z - r); tz <= Math.floor(z + r); tz++) {
      for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) {
        const pen = tilePenetration(x, z, tx, tz, r);
        if (pen <= best) continue;
        const tile = this.gen.tile(tx, tz);
        if (solidAt(tile, y + STEP_LIP + 1e-6, y + PLAYER_HEIGHT) || (!tile.water && !tile.hollows && tile.h > y + lip)) {
          best = pen;
        }
      }
    }
    return best;
  }

  /**
   * Finds the nearest unobstructed standing position around `(x, z)` within `maxShift`, optionally
   * treating a hypothetical newly placed object at `extra` as already solid.
   *
   * How: Evaluates the current tile center, exact clearance offsets outside any nearby tile edge,
   * and an 8-way radial ring up to `maxShift`, returning the closest spot that passes `canEnter()`
   * (and does not overlap `extra` or step into lava/unexpected water).
   * Why: Placing a wall on an adjacent tile or closing a door while the player's shoulder (`0.47`)
   * grazes that tile previously wedged the player inside the wall collider.
   * Benefits: Lets players build walls right beside themselves comfortably while guaranteeing a
   * clean, safe position with zero stuck states — and refuses placement only if truly boxed in.
   *
   * @param {number} x - Starting X coordinate.
   * @param {number} z - Starting Z coordinate.
   * @param {number} [maxShift=PLAYER_RADIUS + 0.08] - Maximum allowed nudge distance in tiles.
   * @param {{ tx: number, tz: number, level: number|string, kind: string }|null} [extra=null] - Hypothetical object being placed or closed.
   * @returns {{ x: number, z: number }|null} Nearest valid clear position, or `null` if none exists.
   */
  findClearSpot(x, z, maxShift = PLAYER_RADIUS + 0.08, extra = null) {
    const p = this.player, wasWet = this.gen.tile(Math.floor(x), Math.floor(z)).water;
    const extraOd = extra ? OBJECTS[extra.kind] : null;
    const extraBase = extra ? levelBase(this.gen.tile(extra.tx, extra.tz), extra.level) : 0;
    const extraHits = (cx, cz) => {
      if (!extra || !extraOd || extraOd.stairs) return false;
      const feet = p.y + STEP_LIP + 0.02, head = p.y + BODY_REACH;
      if (extraBase >= head || extraBase + heightOf(extra.kind) <= feet) return false;
    if (extraOd.block || extraOd.door || extra.kind === 'gate' || extraOd.gate) return touchesTile(cx, cz, extra.tx, extra.tz, PLAYER_RADIUS);
      if (extraOd.solid) return Math.hypot(cx - extra.tx - 0.5, cz - extra.tz - 0.5) < PLAYER_RADIUS + extraOd.solid;
      return false;
    };
    const candidates = [[Math.floor(x) + 0.5, Math.floor(z) + 0.5]];
    const clear = PLAYER_RADIUS + 0.015;
    if (extra) {
      const { tx, tz } = extra;
      candidates.push(
        [tx - clear, z], [tx + 1 + clear, z], [x, tz - clear], [x, tz + 1 + clear],
        [tx - clear, tz - clear], [tx + 1 + clear, tz - clear], [tx - clear, tz + 1 + clear], [tx + 1 + clear, tz + 1 + clear],
      );
    }
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7071, 0.7071], [-0.7071, 0.7071], [0.7071, -0.7071], [-0.7071, -0.7071]];
    for (const rad of [0.12, 0.24, 0.36, 0.48, maxShift]) {
      if (rad > maxShift + 1e-6) continue;
      for (const [ux, uz] of dirs) candidates.push([x + ux * rad, z + uz * rad]);
    }
    let best = null, bestDist = Infinity;
    for (const [cx, cz] of candidates) {
      const d = Math.hypot(cx - x, cz - z);
      if (d > maxShift + 1e-6 || d >= bestDist) continue;
      const tile = this.gen.tile(Math.floor(cx), Math.floor(cz));
      if (tile.lava || (!wasWet && tile.water && !this.waterWalkingAt(tile, p.y))) continue;
      if (extraHits(cx, cz)) continue;
      if (!this.canEnter(cx, cz)) continue;
      best = { x: cx, z: cz };
      bestDist = d;
    }
    return best;
  }

  /**
   * Nudges the player out of an overlapping wall or terrain collider to the nearest clear spot.
   *
   * How: Queries `findClearSpot(p.x, p.z, maxShift)` and updates `(p.x, p.z)` when a valid spot exists.
   * Why: Called immediately after placing a wall beside the player, closing a door, or loading a save
   * where the player was previously wedged against a wall.
   * Benefits: Prevents accidental entrapment during fast shelter building and heals already-stuck saves.
   *
   * @param {number} [maxShift=PLAYER_RADIUS + 0.08] - Maximum shift distance in tiles.
   * @returns {boolean} True when the player was moved to a clear position.
   */
  depentratePlayer(maxShift = PLAYER_RADIUS + 0.08) {
    const p = this.player;
    const spot = this.findClearSpot(p.x, p.z, maxShift);
    if (!spot) return false;
    p.x = spot.x;
    p.z = spot.z;
    return true;
  }

  ground(x, z) { return this.gen.tile(Math.floor(x), Math.floor(z)).h; }

  // The height at which rain stops at this spot: the highest of the surface, the top of rock over it, and
  // any roof or upper floor built on it. Caves and the ground under an arch or a roof stay dry.
  rainTop(x, z) {
    const tx = Math.floor(x), tz = Math.floor(z), t = this.gen.tile(tx, tz), w = this.world;
    let top = Math.max(t.h, ...surfaces(t));
    if (w.getRoof(tx, tz)) top = Math.max(top, t.h + STOREY);
    for (let l = 1; l <= TOP_LEVEL; l++) {
      const c = w.cell(tx, tz, l);
      if (c?.roof) top = Math.max(top, t.h + (l + 1) * STOREY);
      else if (c?.floor) top = Math.max(top, t.h + l * STOREY);
    }
    return top;
  }

  // Is the player under something that keeps the rain off: rock close overhead, or a built roof?
  get rainCovered() {
    const p = this.player, tx = Math.floor(p.x), tz = Math.floor(p.z), lvl = this.playerLevel;
    if (this.world.coveredAt(tx, tz, p.y) || !!this.world.getRoof(tx, tz, lvl)) return true;
    return typeof lvl === 'number' && lvl < TOP_LEVEL && !!this.world.getRoof(tx, tz, lvl + 1);
  }

  // Is the water at this spot deep enough that the player has to swim?
  deepAt(x, z) {
    const t = this.gen.tile(Math.floor(x), Math.floor(z));
    return t.water && t.h - t.bed > SWIM_DEPTH;
  }

  // Are these feet inside one of the hollows dug under the tile's surface? Then what stands on the
  // ground above is another place, just as the ground under an arch is to someone on top of it.
  under(t, y = this.player.y) {
    const feet = y + STEP_LIP + 0.02;
    return !!t.hollows && t.hollows.some(([lo, hi]) => lo <= feet && feet < hi);
  }

  // Is this height on or above rock that reaches over the tile? Then the ground and the water
  // beneath are another place: out of reach, and nothing to do with whoever is up here.
  aloft(t, y = this.player.y) { return slabTopBelow(t, y + STEP_LIP + 0.02) > -Infinity; }

  // Height the player's feet rest at: the ground, the bed of shallow water, or afloat in deep water.
  // On land this is the highest surface at or just below `y`: the ground, a built floor on an upper
  // storey, or the slope of a staircase. So someone upstairs stays upstairs, and someone walking
  // underneath stays on the ground.
  /**
   * Resolves the rarity restriction profile for the player's currently active outfit, enchantments,
   * and full S+ rank armor sets.
   *
   * How: Maps `ITEMS[this.outfit.id].rarity` via `OUTFIT_TIER_RULES`, falling back to Rare rules
   * when an elemental rune sits on armor without an outfit, and treating full S+ rank armor sets
   * as unrestricted endgame mobility.
   * Why: Enforces the tier progression rule: Normal clothing cannot grant Water Walking, Fire Walking,
   * or Flight; Uncommon/Rare/Epic grant them with stamina & ceiling restrictions; Legendary & Mythic
   * grant completely unrestricted traversal and longer Sonic Speed Boosts (up to 60s at Mythic).
   *
   * @returns {Object} Rarity tier rule record.
   */
  get clothingRule() {
    const outfitRarity = this.outfit ? ITEMS[this.outfit.id]?.rarity : null;
    if (outfitRarity && OUTFIT_TIER_RULES[outfitRarity]) return OUTFIT_TIER_RULES[outfitRarity];
    // Enchanted armor (without a normal-blocking outfit) follows Rare stamina-based rules unless S+ set
    if (this.armor.slots.some((s) => s?.e)) return OUTFIT_TIER_RULES.rare;
    return OUTFIT_TIER_RULES.normal;
  }

  /** @returns {boolean} True when elemental walking or flight operates without stamina/exhaustion limits (Legendary / Mythic / S+ set). */
  get clothingUnrestricted() {
    if (this.setPassive.fly) return true;
    const rarity = this.outfit ? ITEMS[this.outfit.id]?.rarity : null;
    return rarity === 'legendary' || rarity === 'mythic';
  }

  /**
   * Checks whether an elemental traversal effect (`waterWalk` or `fireWalk`) is allowed and active right now.
   *
   * @param {'waterWalk'|'fireWalk'} key - Effect key to test.
   * @returns {boolean} True when allowed by rarity and not blocked by exhaustion/winded state.
   */
  elementalAllowed(key) {
    if (!this.hasEffect(key)) return false;
    if (this.outfit && ITEMS[this.outfit.id]?.rarity === 'normal' && !this.armor.slots.some((s) => enhancementEffects(s)[key])) {
      return false;
    }
    if (this.clothingUnrestricted) return true;
    return (this.player.stamina ?? 0) > 0 && !this.player.winded;
  }

  /**
   * Resolves the strongest active flight specification (`ceil`, `drain`, `sonicSeconds`, `sonicMult`,
   * `unrestricted`) from either a completed S+ Rank armor set or Unique+ soaring clothing, or `null`.
   *
   * @returns {Object|null} Active flight capability spec or `null`.
   */
  get flightSpec() {
    let rankSpec = null;
    if (this.setPassive.fly) {
      const fullRank = this.setProgress.find((s) => s.complete && RANK_FLIGHT_TIERS[s.id]);
      rankSpec = fullRank ? RANK_FLIGHT_TIERS[fullRank.id] : RANK_FLIGHT_TIERS.s;
    }
    let outfitSpec = null;
    if (this.hasEffect('soar')) {
      const rarity = this.outfit ? ITEMS[this.outfit.id]?.rarity : null;
      const rule = rarity && OUTFIT_TIER_RULES[rarity];
      if (rule?.allowFlight) {
        outfitSpec = { ceil: rule.flyCeiling, drain: rule.flyDrain, sonicSeconds: rule.sonicSeconds, sonicMult: rule.sonicMult, unrestricted: rule.unrestricted };
      }
    }
    if (!rankSpec && !outfitSpec) return null;
    if (!rankSpec) return outfitSpec;
    if (!outfitSpec) return rankSpec;
    return {
      ceil: Math.max(rankSpec.ceil, outfitSpec.ceil),
      drain: Math.min(rankSpec.drain, outfitSpec.drain),
      sonicSeconds: Math.max(rankSpec.sonicSeconds, outfitSpec.sonicSeconds),
      sonicMult: Math.max(rankSpec.sonicMult, outfitSpec.sonicMult),
      unrestricted: rankSpec.unrestricted || outfitSpec.unrestricted,
    };
  }

  /** @returns {boolean} True while actively holding Shift Sonic Speed Boost in flight. */
  get sonicBoosting() { return !!(this.soaring && this.sonicBoost?.active && !this.soarDropping); }

  /** @returns {number} Horizontal flight speed multiplier during Sonic Speed Boost, times a Double Burst's surge. */
  get sonicSpeedScale() { return this.sonicBoosting ? (this.flightSpec?.sonicMult ?? 2.0) * this.sonicBurstGain : 1; }

  /** @returns {number} 1, or up to 1 + SONIC_BURST.gain while a Double Burst surges the boost. */
  get sonicBurstGain() { return this.sonicBurst && this.sonicBoosting ? 1 + SONIC_BURST.gain * sonicBurstEnvelope(this.sonicBurst.t) : 1; }

  /**
   * Determines whether the player can currently stand and walk on the surface of water tile `t`.
   *
   * @param {Object|null} t - World tile under or ahead of the player.
   * @param {number} [y=this.player.y] - Vertical coordinate being tested.
   * @returns {boolean} True when the water surface behaves as solid footing.
   */
  waterWalkingAt(t, y = this.player.y) {
    if (!t?.water || !this.elementalAllowed('waterWalk') || this.underWaterWalkBypass) return false;
    if (this.aloft(t, y) || y < t.h - FLOAT_SINK - 0.05) return false;
    return !t.boiling || this.hasEffect('boilingWalk') || this.elementalAllowed('fireWalk');
  }

  /** @returns {boolean} True while actively striding atop a water surface. */
  get waterWalking() {
    if (this.player.riding || this.soaring) return false;
    const p = this.player, t = this.gen.tile(Math.floor(p.x), Math.floor(p.z));
    return this.waterWalkingAt(t, p.y) && p.y <= t.h + STEP_LIP + 0.05;
  }

  /** @returns {boolean} True while actively striding across molten lava with `fireWalk`. */
  get fireWalking() {
    if (this.player.riding || this.soaring || !this.elementalAllowed('fireWalk')) return false;
    const p = this.player, t = this.gen.tile(Math.floor(p.x), Math.floor(p.z));
    return !!(t?.lava && p.y <= t.h + STEP_LIP + 0.05);
  }

  standY(x, z, y = this.player.y) {
    const tx = Math.floor(x), tz = Math.floor(z), t = this.gen.tile(tx, tz);
    const lip = y + STEP_LIP + 0.02;
    // rock above the tile (an arch, a cave roof, an overhang) can be stood on like any other surface
    const rock = slabTopBelow(t, lip);
    if (t.water) {
      if (this.waterWalkingAt(t, y)) return Math.max(rock, t.h);
      return Math.max(rock, t.h - t.bed > SWIM_DEPTH ? t.h - FLOAT_SINK : t.bed);
    }
    // in a hollow dug under the surface, the hollow's floor is the ground
    if (t.hollows && lip < t.h) {
      const floor = surfaceBelow(t, lip);
      if (floor > -Infinity) return floor;
    }
    let best = Math.max(t.h, rock);
    for (const s of this.world.seatsAt(tx, tz)) {
      const base = seatY(s);
      if (base > lip) continue;
      if (this.world.getFloor(tx, tz, s)) best = Math.max(best, base);
      const so = this.world.getAt(tx, tz, s), sd = so && OBJECTS[so.t];
      if (isSquareBlocker(so, sd) && base + heightOf(so.t) <= lip) best = Math.max(best, base + heightOf(so.t));
    }
    for (let l = 0; l <= TOP_LEVEL; l++) {
      const base = t.h + l * STOREY;
      if (base > lip) break;
      if (l > 0 && this.world.getFloor(tx, tz, l)) best = Math.max(best, base);
      const h = this.stairHeight(x, z, l);
      if (h !== null && h <= lip) best = Math.max(best, h);
      // the top of a wall or closed door/gate can be stood on, by anyone who has climbed that high
      const o = this.world.getAt(tx, tz, l), od = o && OBJECTS[o.t];
      if (isSquareBlocker(o, od) && base + heightOf(o.t) <= lip) best = Math.max(best, base + heightOf(o.t));
    }
    return best;
  }

  // Height of the staircase on storey `level` at this exact spot, or null when there is none.
  // Stairs climb one whole storey across their tile (castle steps, half of one), in the direction they were placed facing:
  // rotation 0 rises toward +x, 1 toward +z, 2 toward -x, 3 toward -z.
  stairHeight(x, z, level) {
    const tx = Math.floor(x), tz = Math.floor(z), o = this.world.getAt(tx, tz, level);
    if (!o || !OBJECTS[o.t]?.stairs) return null;
    const fx = x - tx, fz = z - tz;
    const up = [fx, fz, 1 - fx, 1 - fz][o.rotation ?? 0];
    return this.gen.tile(tx, tz).h + level * STOREY + Math.min(1, Math.max(0, up)) * (OBJECTS[o.t].rise ?? STOREY);
  }

  // Height of what is underfoot, that storeys are counted up from: the ground, or the top of the
  // rock of an arch or a ledge the player stands on. In a hollow, it is the hollow's floor.
  get underfoot() {
    const p = this.player, t = this.gen.tile(Math.floor(p.x), Math.floor(p.z));
    if (this.under(t)) return surfaceBelow(t, p.y + STEP_LIP + 0.02);
    return Math.max(t.h, slabTopBelow(t, p.y + STEP_LIP + 0.02));
  }

  // Which level the player's feet are on: 0 on the ground, 1 to TOP_LEVEL on the floors built above it, or
  // a seat ('@12.5') when they stand on a floor of rock that is not the tile's surface: the floor of
  // a hollow dug under it, or the top of rock over open space.
  get playerLevel() {
    const p = this.player, t = this.gen.tile(Math.floor(p.x), Math.floor(p.z)), u = this.underfoot;
    if (Math.abs(u - t.h) > 0.05) return seatLevel(u);
    return Math.max(0, Math.min(TOP_LEVEL, Math.round((p.y - u) / STOREY)));
  }

  // The level that building and dismantling act on: the player's own, or a storey above or below it
  // while something buildable is held and the builder has asked for that. A seat has no storeys.
  get buildLevel() {
    const here = this.playerLevel;
    if (isSeat(here)) return here;
    const def = this.held ? ITEMS[this.held.id] : null;
    const shift = def && (def.place || def.floor || def.roof) ? this.buildShift : 0;
    return Math.max(0, Math.min(TOP_LEVEL, here + shift));
  }

  // The floor of a tile that is nearest the player's feet: { y, level, d }. Water has its surface
  // and its bed, and rock over it its top.
  floorNear(tx, tz) {
    const t = this.gen.tile(tx, tz), y = this.player.y;
    let best = null;
    const consider = (s, level) => {
      const d = Math.abs(s - y);
      if (!best || d < best.d - 1e-9) best = { y: s, level, d };
    };
    const seat = (s) => (Math.abs(s - t.h) < 0.05 ? 0 : seatLevel(s));
    if (t.water) {
      consider(t.h, 0);
      consider(t.bed, 0);
      for (const s of surfaces(t)) if (s > t.h + 0.05) consider(s, seat(s));
    } else for (const s of surfaces(t)) consider(s, seat(s));
    return best;
  }

  // The level a piece aimed at this tile goes on, or null when no floor of the tile is within a
  // storey of the player's feet. Upstairs it is the storey being built on, as ever; on the ground
  // or on rock it is the floor of that tile the player could step to.
  levelAt(tx, tz, shift = true) {
    const mine = shift ? this.buildLevel : this.playerLevel;
    if (typeof mine === 'number' && mine > 0) return mine;
    const f = this.floorNear(tx, tz);
    return f && f.d <= VERTICAL_REACH + 0.02 ? f.level : null;
  }

  // The level whose block holds height `y` on this tile: the ground or a floor of rock when `y` is
  // in the block that stands on it, else the storey over the ground that `y` is in. Null inside the
  // ground or under it, and past the top storey. This is how the face the cursor is on chooses the
  // level a piece goes on, as in Minecraft: the piece goes in the empty block outside that face.
  cellLevel(tx, tz, y) {
    const t = this.gen.tile(tx, tz);
    if (!t.water) {
      let floor = null;
      for (const s of surfaces(t)) if (s <= y + 1e-6 && y < s + STOREY && (floor === null || s > floor)) floor = s;
      if (floor !== null) return Math.abs(floor - t.h) < 0.05 ? 0 : seatLevel(floor);
    }
    const level = Math.floor((y - t.h) / STOREY + 1e-6);
    return level >= (t.water ? 0 : 1) && level <= TOP_LEVEL ? level : null;
  }

  // The height a piece aimed at this tile stands at.
  baseAt(tx, tz, level = this.levelAt(tx, tz)) {
    const t = this.gen.tile(tx, tz);
    return level === null ? t.h : levelBase(t, level);
  }

  // Why a tile cannot be reached for building or using, in words; null when it can.
  reachProblem(tx, tz, level = this.levelAt(tx, tz)) {
    if (this.inReach(tx, tz, level)) return null;
    const p = this.player;
    const side = Math.hypot(p.x - Math.max(tx, Math.min(p.x, tx + 1)), p.z - Math.max(tz, Math.min(p.z, tz + 1)));
    if (side > REACH) return 'Too far away: step closer';
    const y = level === null ? this.floorNear(tx, tz)?.y : levelBase(this.gen.tile(tx, tz), level);
    if (y === undefined || Math.abs(y - p.y) <= VERTICAL_REACH + 0.02) return 'Too far away: step closer';
    return y > p.y ? 'Too far above you' : 'Too far below you';
  }

  shiftBuildLevel(by) {
    if (isSeat(this.playerLevel)) return this.buildLevel; // rock has no storeys to build up or down
    const before = this.buildLevel;
    this.buildShift = Math.max(-TOP_LEVEL, Math.min(TOP_LEVEL, this.buildShift + by));
    // a shift that the top or bottom storey swallowed is not kept, so the next press works at once
    if (this.buildLevel === before) this.buildShift = this.buildLevel - this.playerLevel;
    this.emit('inv');
    return this.buildLevel;
  }

  // The things built on every level of this tile: its storeys and its seats. With a height, only
  // those standing within a storey of it, so a fire on the ground above does not warm a tunnel.
  objectsAt(x, z, y = null) {
    const t = this.gen.tile(x, z), out = [], near = (base) => y === null || Math.abs(base - y) < 1.9;
    // the height is checked before the storey is looked up: creatures ask this of hundreds of tiles a frame
    for (let l = 0; l <= TOP_LEVEL; l++) {
      const base = t.h + l * STOREY;
      if (y !== null && base - y >= 1.9) break; // this storey and all above it are out of reach
      if (!near(base)) continue;
      const o = this.world.getAt(x, z, l);
      if (o) out.push(o);
    }
    for (const s of this.world.seatsAt(x, z)) {
      if (!near(seatY(s))) continue;
      const o = this.world.getAt(x, z, s);
      if (o) out.push(o);
    }
    return out;
  }

  // Does something on any level of this tile satisfy `test`?
  anyStorey(x, z, test, y = null) { return this.objectsAt(x, z, y).some(test); }

  // riding a vehicle keeps you out of the water, and so does standing on rock that spans it or water-walking
  get inWater() {
    const t = this.gen.tile(Math.floor(this.player.x), Math.floor(this.player.z));
    return !this.player.riding && !this.soaring && t.water && !this.aloft(t) && !this.waterWalkingAt(t, this.player.y);
  }
  get swimming() {
    const t = this.gen.tile(Math.floor(this.player.x), Math.floor(this.player.z));
    return !this.player.riding && !this.soaring && this.deepAt(this.player.x, this.player.z) && !this.aloft(t) && !this.waterWalkingAt(t, this.player.y);
  }
  // A full rank set of S or above (or Rare+ flight clothing) is worn, and the player is on their own feet.
  get canSoar() { return !!this.flightSpec && !this.vehicle; }
  // Poseidon's merfolk tail: in the sea, holding Sprint surfs through the water as fast as flight.
  get canSurf() { return this.swimming && !this.vehicle && !!this.setPassive.mermaid; }
  // Set each frame from the controls (main.js), before physics: true while surfing.
  setSurf(want) { this.surfing = !!want && this.canSurf; return this.surfing; }
  // head under the surface
  get submerged() { return this.swimming && this.player.y < this.waterAt(this.player.x, this.player.z) - FLOAT_SINK - 0.35; }

  /**
   * How: Checks every square tile touched by the player's footprint at walking height.
   * Why: The centre can be outside a block while a shoulder meets its face or corner.
   * Benefits: Solid block boundaries still leave room to move through a one-tile passage.
   * @param {number} x Destination x.
   * @param {number} z Destination z.
   * @param {boolean} [ignoreProps=false] Allow recovery from a prop that grew around the player.
   * @returns {boolean} Whether the player's body can enter.
   */
  canEnter(x, z, ignoreProps = false) {
    const cx = Math.floor(x), cz = Math.floor(z);
    const rockAt = this.gen.tile(cx, cz), feet = this.player.y;
    const stair = rockAt.settled && this.world.get(cx, cz);
    const stairRise = OBJECTS[stair?.t]?.rise;
    const up = stairRise && STAIR_UPHILL[stair.rotation ?? 0];
    const lip = this.inWater ? BANK_LIP : STEP_LIP;
    for (let tz = Math.floor(z - PLAYER_RADIUS); tz <= Math.floor(z + PLAYER_RADIUS); tz++) {
      for (let tx = Math.floor(x - PLAYER_RADIUS); tx <= Math.floor(x + PLAYER_RADIUS); tx++) {
        if (!touchesTile(x, z, tx, tz, PLAYER_RADIUS)) continue;
        const tile = this.gen.tile(tx, tz);
        if (solidAt(tile, feet + STEP_LIP + 1e-6, feet + PLAYER_HEIGHT)) return false;
        if (!tile.water && !tile.hollows && tile.h > feet + lip) {
          // The ramp covers the cliff face at its uphill edge. Keep checking the center height below.
          const uphillRow = up && (tx - cx) * up[0] + (tz - cz) * up[1] === 1;
          const ramp = uphillRow ? this.world.get(tx - up[0], tz - up[1]) : null;
          // On a wide flight the shoulder can cross the next step in the neighboring lane.
          const connects = uphillRow && ramp?.t === stair.t && ramp.rotation === stair.rotation &&
            feet >= rockAt.h - lip && Math.abs(tile.h - rockAt.h - stairRise) < 1e-6 &&
            this.gen.tile(tx - up[0], tz - up[1]).h === rockAt.h;
          if (!connects) return false;
        }
      }
    }
    // a waterfall is swum up from the water below it, as long as it is no higher than a jump reaches
    const here = this.gen.tile(Math.floor(this.player.x), Math.floor(this.player.z));
    if (rockAt.water && this.inWater && rockAt.h - here.h >= FALL_MIN) return rockAt.h - here.h <= FALL_CLIMB && (ignoreProps || !this.blocked(x, z, PLAYER_RADIUS)); // (not from a bridge above the water)
    // deep water is open at any depth; the bed pushes a diver up where it rises
    if (this.deepAt(x, z)) return ignoreProps || !this.blocked(x, z, PLAYER_RADIUS);
    // Wind walk: the body passes through trees, walls and houses (rock still stops it), and walks on air
    if (this.actives?.buffMod?.('phase') > 0) return this.gen.tile(Math.floor(x), Math.floor(z)).h <= this.player.y + (this.inWater ? BANK_LIP : STEP_LIP);
    // from the water you can haul yourself out onto a low bank
    if (!ignoreProps && this.blocked(x, z, PLAYER_RADIUS)) return false;
    // the side or the high end of a staircase is a solid block; only its slope lets you on
    const y = this.player.y;
    for (let l = 0; l <= TOP_LEVEL; l++) {
      const h = this.stairHeight(x, z, l);
      if (h === null) continue;
      const base = this.gen.tile(Math.floor(x), Math.floor(z)).h + l * STOREY;
      if (h > y + STEP_LIP + 0.02 && base < y + 1.2) return false;
    }
    return this.standY(x, z) <= y + (this.inWater ? BANK_LIP : STEP_LIP);
  }

  /**
   * How: Samples rock floors and ceilings under the player's footprint at the previous feet height.
   * Why: Crossing a pit edge or jumping beside an overhang must respect the whole collider.
   * Benefits: Keeps the body above a ledge until it clears the edge and below nearby ceilings.
   * @param {number} floor Current floor at the player's centre.
   * @returns {{floor: number, roof: number}} Vertical bounds for the player's feet.
   */
  /**
   * Samples rock floors, wall tops, and rock ceilings under the player's footprint.
   *
   * How: Iterates every tile touched by `(x, z, PLAYER_RADIUS)`, taking the highest standable rock
   * surface or blocking wall/door top at or below `y + STEP_LIP + 0.02`, and the lowest rock ceiling
   * above that height. Built upper floors remain center-sampled by `standY()` so descending a
   * staircase adjacent to an upper floor follows the stair slope smoothly without catching the lip.
   * Why: Previously wall tops were only checked at the center point, causing a player vaulting or
   * walking over a wall edge to fall into the wall's side collider on high-refresh-rate frames.
   * Benefits: Keeps footing consistent across rock ledges and wall tops while preserving silky
   * staircase descents.
   *
   * @param {number} floor - Current floor at the player's centre.
   * @returns {{floor: number, roof: number}} Vertical bounds for the player's feet.
   */
  playerRockBounds(floor) {
    const { x, y, z } = this.player;
    const lip = y + STEP_LIP + 0.02;
    let roof = Infinity;
    for (let tz = Math.floor(z - PLAYER_RADIUS); tz <= Math.floor(z + PLAYER_RADIUS); tz++) {
      for (let tx = Math.floor(x - PLAYER_RADIUS); tx <= Math.floor(x + PLAYER_RADIUS); tx++) {
        if (!touchesTile(x, z, tx, tz, PLAYER_RADIUS)) continue;
        const tile = this.gen.tile(tx, tz);
        if (!tile.water) floor = Math.max(floor, surfaceBelow(tile, lip));
        roof = Math.min(roof, ceilingAbove(tile, lip) - PLAYER_HEIGHT);
        for (const s of this.world.seatsAt(tx, tz)) {
          const base = seatY(s);
          if (base > lip) continue;
          const so = this.world.getAt(tx, tz, s), sd = so && OBJECTS[so.t];
          if (isSquareBlocker(so, sd) && base + heightOf(so.t) <= lip) floor = Math.max(floor, base + heightOf(so.t));
        }
        if (tile.water || this.under(tile, y) || (tile.slabs && this.aloft(tile, y))) continue;
        for (let l = 0; l <= TOP_LEVEL; l++) {
          const base = tile.h + l * STOREY;
          if (base > lip) break;
          const o = this.world.getAt(tx, tz, l), od = o && OBJECTS[o.t];
          if (isSquareBlocker(o, od) && base + heightOf(o.t) <= lip) floor = Math.max(floor, base + heightOf(o.t));
        }
      }
    }
    return { floor, roof };
  }

  /**
   * Computes the highest climbable surface or wall/obstacle top blocking a dash destination within
   * `maxClimb` tiles above the player's feet.
   *
   * How: Scans every tile overlapped by the player's `PLAYER_RADIUS` footprint at `(destX, destZ)`
   * and a short forward lookahead along `(ux, uz)`, checking terrain surfaces (ground + slabs),
   * upper floors, rock seats, and stacked walls/doors/gates/fences/props whose top lies in
   * `(p.y + STEP_LIP, p.y + maxClimb]` and leaves `PLAYER_HEIGHT` headroom under any rock ceiling.
   * Why: After `PLAYER_RADIUS` widened to `0.47`, the old `0.45`-tile center probe stopped inside
   * the player's own tile and could never detect adjacent walls or higher ground layers to climb.
   * Benefits: Lets Dash reliably elevate the player from lower ground layers to higher terraces
   * and vault over walls, doors, fences, and stacked structures up to the skill's rank climb cap.
   *
   * @param {number} destX - Intended dash destination X.
   * @param {number} destZ - Intended dash destination Z.
   * @param {number} maxClimb - Maximum climb height allowed by the active dash.
   * @param {number} [ux=0] - Unit dash direction X.
   * @param {number} [uz=0] - Unit dash direction Z.
   * @returns {number|null} Target top elevation to climb onto, or `null` if nothing climbable blocks the way.
   */
  dashClimbHeight(destX, destZ, maxClimb, ux = 0, uz = 0) {
    const p = this.player;
    const minY = p.y + STEP_LIP, maxY = p.y + maxClimb;
    const lookX = destX + ux * 0.12, lookZ = destZ + uz * 0.12;
    const roof = this.playerRockBounds(p.y).roof;
    const minTx = Math.floor(Math.min(destX, lookX) - PLAYER_RADIUS - 0.5);
    const maxTx = Math.floor(Math.max(destX, lookX) + PLAYER_RADIUS + 0.5);
    const minTz = Math.floor(Math.min(destZ, lookZ) - PLAYER_RADIUS - 0.5);
    const maxTz = Math.floor(Math.max(destZ, lookZ) + PLAYER_RADIUS + 0.5);
    let best = -Infinity;
    const consider = (tile, top) => {
      if (!(top > minY) || top > maxY + 1e-6 || top > roof + 0.02) return;
      if (ceilingAbove(tile, top + 0.05) - top < PLAYER_HEIGHT - 0.02) return;
      if (top > best) best = top;
    };
    const bodySpan = (base, h, cur) => (base < Math.max(p.y + BODY_REACH, cur + 0.1) && base + h > p.y + STEP_LIP);
    for (let tz = minTz; tz <= maxTz; tz++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        const hitBox = touchesTile(destX, destZ, tx, tz, PLAYER_RADIUS) || touchesTile(lookX, lookZ, tx, tz, PLAYER_RADIUS);
        const tile = this.gen.tile(tx, tz);
        let tileBest = p.y;
        if (hitBox && !tile.water) {
          for (const s of surfaces(tile)) {
            if (s > minY && s <= maxY + 1e-6 && ceilingAbove(tile, s + 0.05) - s >= PLAYER_HEIGHT - 0.02) {
              consider(tile, s);
              if (s > tileBest) tileBest = s;
            }
          }
        }
        for (const s of this.world.seatsAt(tx, tz)) {
          const base = seatY(s), so = this.world.getAt(tx, tz, s), sd = so && OBJECTS[so.t];
          if (hitBox && this.world.getFloor(tx, tz, s)) consider(tile, base);
          if (!sd || sd.stairs) continue;
          const sq = isSquareBlocker(so, sd);
          const hits = sq ? hitBox : (sd.solid && (Math.hypot(destX - tx - 0.5, destZ - tz - 0.5) < PLAYER_RADIUS + sd.solid || Math.hypot(lookX - tx - 0.5, lookZ - tz - 0.5) < PLAYER_RADIUS + sd.solid));
          if (!hits) continue;
          const h = heightOf(so.t);
          if (bodySpan(base, h, tileBest)) {
            consider(tile, base + h);
            if (base + h <= maxY + 1e-6 && base + h > tileBest) tileBest = base + h;
          }
        }
        if (tile.water || this.under(tile, p.y) || (tile.slabs && this.aloft(tile, p.y))) continue;
        for (let l = 0; l <= TOP_LEVEL; l++) {
          const base = tile.h + l * STOREY;
          if (base > maxY + 1e-6) break;
          if (l > 0 && hitBox && this.world.getFloor(tx, tz, l)) {
            consider(tile, base);
            if (base > tileBest) tileBest = base;
          }
          const o = this.world.getAt(tx, tz, l), od = o && OBJECTS[o.t];
          if (!od || od.stairs) continue;
          const sq = isSquareBlocker(o, od);
          const hits = sq ? hitBox : (od.solid && (Math.hypot(destX - tx - 0.5, destZ - tz - 0.5) < PLAYER_RADIUS + od.solid || Math.hypot(lookX - tx - 0.5, lookZ - tz - 0.5) < PLAYER_RADIUS + od.solid));
          if (!hits) continue;
          const h = heightOf(o.t);
          if (bodySpan(base, h, tileBest)) {
            consider(tile, base + h);
            if (base + h <= maxY + 1e-6 && base + h > tileBest) tileBest = base + h;
          }
        }
      }
    }
    return best > minY ? best : null;
  }

  move(dx, dz) {
    const p = this.player;
    const v = this.vehicle;
    if (v) {
      if (!(dx || dz)) return;
      const spec = VEHICLES[v.kind], turn = Math.atan2(-dz, dx);
      const fromX = p.x, fromZ = p.z;
      if (spec.fly) {
        if (v.landing) return; // it is flying itself in to land
        // An aircraft that starts to roll is taking off, and in the air it goes over everything.
        // The wheel still turns on an empty tank, but nothing moves.
        v.dir = turn;
        if (!this.canDrive(v)) return;
        v.air ||= TAKING_OFF;
        p.x += dx;
        p.z += dz;
      } else {
        // All of it has to fit where it is going: a boat on water, a submarine in deep water, and
        // anything on wheels on clear ground it can climb. It will not swing its tail through a
        // wall either; where the turn does not fit it keeps the way it was pointing.
        // A tank clears its own way first, where it stands turned the new way and a step on: what
        // grows there is crushed and ground too steep for it is cut down. Grinding slows it.
        if (spec.bulldoze) {
          const state = this.vehicleStatus(v);
          if (!state.disabled && !state.empty && (this.bulldoze(v, p.x, p.z, turn) | this.bulldoze(v, p.x + dx, p.z + dz, turn))) {
            dx *= GRIND_PACE;
            dz *= GRIND_PACE;
          }
        }
        const fits = (x, z, dir) => vehicleFits(this, v.kind, x, z, dir, v.y);
        const dir = fits(p.x, p.z, turn) ? turn : fits(p.x, p.z, v.dir ?? 0) ? v.dir ?? 0 : null;
        v.dir = dir ?? turn;
        if (!this.canDrive(v)) return;
        // One left overlapping something (an older save, a wall built round it) is never trapped:
        // it is judged by its middle alone until it is clear again.
        const middle = (x, z) => {
          const tile = this.gen.tile(Math.floor(x), Math.floor(z));
          if (spec.land) return !tile.water && !tile.lava && !this.blocked(x, z) && (this.mountFloor(v, x, z) !== null || (falls(v.kind) && this.openBelow(v, tile)));
          // a boat keeps to one level of water: it cannot go over a waterfall, or up one
          return spec.dive ? this.deepAt(x, z) : tile.water && Math.abs(tile.h - this.waterAt(v.x, v.z)) < FALL_MIN;
        };
        const ok = (x, z) => middle(x, z) && (dir === null || fits(x, z, dir));
        if (ok(p.x + dx, p.z)) p.x += dx;
        if (ok(p.x, p.z + dz)) p.z += dz;
      }
      v.x = p.x;
      v.z = p.z;
      // only the ground that was actually covered is paid for
      this.burnFuel(v, Math.hypot(p.x - fromX, p.z - fromZ));
      this.revealForPlayer();
      return;
    }
    const clearFlightGrowth = (x, z) => {
      if (!this.soaring || !this.blocked(x, z, PLAYER_RADIUS)) return;
      const p = this.player, r = PLAYER_RADIUS;
      for (let tz = Math.floor(z - 1); tz <= Math.floor(z + 1); tz++) {
        for (let tx = Math.floor(x - 1); tx <= Math.floor(x + 1); tx++) {
          const obj = this.world.get(tx, tz);
          if (!crushable(obj)) continue;
          const def = OBJECTS[obj.t], tile = this.gen.tile(tx, tz);
          if (tile.h + heightOf(obj.t) <= p.y + STEP_LIP || tile.h >= p.y + BODY_REACH) continue;
          const nx = Math.max(tx, Math.min(x, tx + 1)), nz = Math.max(tz, Math.min(z, tz + 1));
          if (Math.hypot(x - nx, z - nz) < r + (def.solid ?? 0)) this.crush(tx, tz);
        }
      }
    };
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / 0.2));
    const stepX = dx / steps, stepZ = dz / steps;
    /**
     * Allows step-by-step depentration when already overlapping a wall, prop, or terrain edge,
     * while firmly blocking movement deeper into the obstacle.
     */
    const walkingOut = (nx, nz) => {
      const blockCur = this.blockedOverlap(p.x, p.z, PLAYER_RADIUS);
      if (blockCur > 0 && this.blockedOverlap(nx, nz, PLAYER_RADIUS) < blockCur - 1e-6 && this.canEnter(nx, nz, true)) return true;
      const rockCur = this.terrainOverlap(p.x, p.z, PLAYER_RADIUS);
      if (rockCur > 0 && this.terrainOverlap(nx, nz, PLAYER_RADIUS) < rockCur - 1e-6 && !this.blocked(nx, nz, PLAYER_RADIUS)) return true;
      return false;
    };
    /**
     * Smoothly aligns the player toward the current tile's centerline when grazing a 1-tile
     * doorway or wall corner on a cardinal walk, so passages do not require pixel-perfect alignment.
     */
    const assistCorner = (sx, sz) => {
      if ((sx && sz) || this.blocked(p.x, p.z, PLAYER_RADIUS)) return false;
      const wasWet = this.gen.tile(Math.floor(p.x), Math.floor(p.z)).water;
      if (sx) {
        const cz = Math.floor(p.z) + 0.5, diff = cz - p.z;
        if (Math.abs(diff) <= 1e-4 || !this.canEnter(p.x + sx, cz)) return false;
        const slide = Math.sign(diff) * Math.min(Math.abs(diff), Math.abs(sx));
        const destTile = this.gen.tile(Math.floor(p.x), Math.floor(p.z + slide));
        if (destTile.lava || (!wasWet && destTile.water && !this.waterWalkingAt(destTile, p.y))) return false;
        if (!this.canEnter(p.x, p.z + slide)) return false;
        p.z += slide;
        if (this.canEnter(p.x + sx, p.z)) p.x += sx;
        return true;
      }
      const cx = Math.floor(p.x) + 0.5, diff = cx - p.x;
      if (Math.abs(diff) <= 1e-4 || !this.canEnter(cx, p.z + sz)) return false;
      const slide = Math.sign(diff) * Math.min(Math.abs(diff), Math.abs(sz));
      const destTile = this.gen.tile(Math.floor(p.x + slide), Math.floor(p.z));
      if (destTile.lava || (!wasWet && destTile.water && !this.waterWalkingAt(destTile, p.y))) return false;
      if (!this.canEnter(p.x + slide, p.z)) return false;
      p.x += slide;
      if (this.canEnter(p.x, p.z + sz)) p.z += sz;
      return true;
    };
    for (let i = 0; i < steps; i++) {
      if (stepX) {
        clearFlightGrowth(p.x + stepX, p.z);
        if (this.canEnter(p.x + stepX, p.z) || walkingOut(p.x + stepX, p.z)) p.x += stepX;
        else if (!assistCorner(stepX, stepZ)) this.reachVine(p.x + stepX + Math.sign(stepX) * PLAYER_RADIUS, p.z, dx > 0 ? 1 : 0);
      }
      if (stepZ) {
        clearFlightGrowth(p.x, p.z + stepZ);
        if (this.canEnter(p.x, p.z + stepZ) || walkingOut(p.x, p.z + stepZ)) p.z += stepZ;
        else if (!assistCorner(stepX, stepZ)) this.reachVine(p.x, p.z + stepZ + Math.sign(stepZ) * PLAYER_RADIUS, dz > 0 ? 3 : 2);
      }
    }
    this.revealForPlayer();
  }

  // Pressing into a cliff face that has a vine on it, at a height the vine covers, takes hold of it: the
  // next physics step climbs. (tx, tz): where the step would have gone. dir: the face of that tile that
  // meets the player, as vines.js counts them (0 +x, 1 -x, 2 +z, 3 -z).
  reachVine(x, z, dir) {
    const p = this.player;
    if (p.riding || this.inWater || p.stamina <= 0 || p.winded) return;
    const vine = vineAt(this.gen, Math.floor(x), Math.floor(z), dir);
    if (!vine || p.y < vine.foot - 0.5 || p.y >= vine.top - 0.15) return;
    this.climbing = vine;
    if (!p.tipClimb) {
      p.tipClimb = true; // shown once per world
      this.toast('Climbing: keep pressing into the vine. Jump to let go');
    }
  }

  /**
   * Simulates vertical physics, swimming, soaring flight, Sonic Boost, Drop Slam, and Graceful Descent.
   *
   * How: Evaluates mounted vehicles first, then player takeoff (`pressed && !swimming && airborne`),
   * then airborne controls: `jump` climbs, double-tapping `jump` activates high-speed `soarDropping`,
   * `boost` engages tiered Shift Sonic Speed Boost (holding `jump` at activation adds a short forward
   * camera zoom), `dive` plunges at `SOAR_DIVE`, and `gentle` glides
   * smoothly down at `SOAR_GRACEFUL_FALL` so touch-down skips `soarImpact` and emits `'softland'`.
   * Why: Separates destructive meteor Drop Slams from peaceful crater-free landings when descending on
   * bases, farms, or friendly towns.
   * Benefits:
   * - Clean dedicated Graceful Descent (`Alt`/`ArrowDown`) preserves terrain and spares surroundings.
   * - Keeps rapid `dive` and double-tap `Space` Drop Slam attacks intact for combat engagement.
   *
   * @param {number} dt - Frame delta time in seconds.
   * @param {boolean} jump - Jump / Climb key state.
   * @param {boolean} [dive=false] - Rapid dive / touch sink state.
   * @param {boolean} [boost=false] - Shift Sonic Speed Boost state while soaring.
   * @param {boolean} [gentle=false] - Graceful Descent (`Alt` / `ArrowDown`) state for soft landing.
   * @returns {void}
   */
  physics(dt, jump, dive = false, boost = false, gentle = false) {
    const p = this.player;
    const v = this.vehicle;
    const pressed = jump && !this.jumpHeld; // jump has just gone down, not been held from before
    const diveAsked = this.soarDiveAsked && this.soaring && !this.soarDropping;
    this.soarDiveAsked = false;
    this.jumpHeld = jump;
    if (this.spaceTapTimer > 0) this.spaceTapTimer = Math.max(0, this.spaceTapTimer - dt);
    if (this.sonicBoost.cooldown > 0) this.sonicBoost.cooldown = Math.max(0, this.sonicBoost.cooldown - dt);
    if (v) {
      // a boat rides the surface; a submarine holds whatever depth you leave it at
      const spec = VEHICLES[v.kind];
      // on its way in to land, Space pulls it up again
      if (v.landing && jump && !this.vehicleStatus(v).empty) {
        delete v.landing;
        this.emit('vehicle', { kind: v.kind });
      }
      if (v.landing) {
        if (this.glideIn(v, dt)) return; // down, and the pilot has stepped out
      } else if (spec.fly) {
        // the plane climbs, sinks or holds its height, and is lifted over whatever rises beneath it
        // Parked, it stands where it was left until Space or the first roll takes it up; on an
        // empty tank it can only settle back onto whatever is below.
        const top = Math.max(this.topAt(p.x, p.z), WATER_Y), floor = top + PLANE_CLEAR, from = v.y;
        const dry = this.vehicleStatus(v).empty;
        if (!v.air && jump && !dry) v.air = TAKING_OFF;
        if (dry && v.air) {
          v.y = Math.max(top, v.y - PLANE_SINK * dt);
          if (v.y <= top) delete v.air;
        } else if (v.air === TAKING_OFF) {
          v.y = Math.max(top, Math.min(floor, v.y + PLANE_CLIMB * dt));
          if (v.y >= floor) v.air = AIRBORNE;
          this.burnFuel(v, 0, v.y - from);
        } else if (v.air) {
          const rate = jump ? PLANE_CLIMB : dive ? -PLANE_CLIMB : 0;
          v.y = Math.min(PLANE_CEILING, Math.max(floor, v.y + rate * dt));
          if (rate > 0 && v.y > from) this.burnFuel(v, 0, v.y - from);
        }
      } else if (spec.dive) {
        const bed = this.gen.tile(Math.floor(p.x), Math.floor(p.z)).bed ?? WATER_Y;
        const rate = dive ? -DIVE_SPEED : jump ? RISE_SPEED : 0;
        v.y = Math.min(this.waterAt(p.x, p.z) + spec.float, Math.max(bed + 0.3, v.y + rate * dt));
      } else if (falls(v.kind)) this.vehicleGravity(v, p.x, p.z, dt);
      else v.y = spec.land ? this.mountFloor(v, p.x, p.z) ?? floorBelow(this.gen.tile(Math.floor(p.x), Math.floor(p.z)), v.y) : this.waterAt(p.x, p.z) + spec.float;
      v.x = p.x;
      v.z = p.z;
      p.y = v.y + spec.seat;
      p.vy = 0;
      return;
    }
    if (this.actives?.descent) {
      if (pressed && this.actives.descent.phase === 'hover') this.actives.confirmHeroDescent();
      return;
    }
    if (this.actives?.blade?.air) return; // hanging in the sky, charging a sword art (Actives.tickBladeArt)
    if (this.actives?.meteor?.star) return; // risen into the sky, calling Starfall (Actives.tickMeteor)
    if (this.actives?.rite?.hold) return; // lifted into the air by a rite (the Decree: Actives.tickRite)
    // Sovereign form: the body floats a little over the ground the whole time; it glides, never walks
    if (!this.soaring && !this.swimming && this.actives?.buffMod?.('hover') > 0) {
      const under = this.gen.tile(Math.floor(p.x), Math.floor(p.z));
      const floor = Math.max(this.standY(p.x, p.z), under.water && !this.aloft(under) ? this.waterAt(p.x, p.z) : -Infinity);
      p.y += (floor + SOVEREIGN_HOVER - p.y) * Math.min(1, dt * 6);
      p.vy = 0;
      return;
    }
    // Soaring flight: double-tap Space (press Jump again in the air) launches skyward with a takeoff crater.
    // While flying: holding Space climbs; double-tapping Space drops down fast for a dive-slam crater;
    // Holding Shift triggers a tiered Sonic Speed Boost (up to 60s on Mythic) with a sonic shockwave;
    // tapping Space while that boost burns lights a Double Burst, and the flyer shoots ahead of the camera.
    const spec = this.flightSpec;
    if (this.soaring && !spec) {
      this.soaring = false;
      this.soarLaunch = null;
      this.soarDropping = false;
      this.gracefulDescending = false;
      this.sonicBoost.active = false;
      this.soarPeak = null;
    } else if (!this.soaring) {
      this.soarDropping = false;
      this.gracefulDescending = false;
      if (this.sonicBoost.active) {
        this.sonicBoost.active = false;
        this.sonicBoost.cooldown = 1.2;
      }
      if (spec && this.sonicBoost.cooldown <= 0) {
        this.sonicBoost.max = spec.sonicSeconds;
        this.sonicBoost.time = Math.min(spec.sonicSeconds, (this.sonicBoost.time ?? 0) + dt * 2.5);
      }
      if (pressed && spec && !this.swimming && p.y > this.standY(p.x, p.z) + STEP_LIP) {
        if (!spec.unrestricted && (p.winded || p.stamina <= 0)) {
          this.toast('Out of stamina to take flight!');
        } else {
          this.soaring = true;
          const launchFloor = this.standY(p.x, p.z), takeoffHeight = Math.max(0.5, p.y - launchFloor);
          const tile = this.gen.tile(Math.floor(p.x), Math.floor(p.z));
          const roof = ceilingAbove(tile, p.y + STEP_LIP + 0.02) - PLAYER_HEIGHT;
          const target = Math.max(p.y, Math.min(launchFloor + SOAR_LAUNCH_HEIGHT, launchFloor + spec.ceil, roof));
          this.soarLaunch = { from: p.y, to: target, elapsed: 0 };
          this.soarDropping = false;
          this.gracefulDescending = false;
          this.spaceTapTimer = 0; // wait for a fresh double-tap before dropping
          this.sonicBoost = { active: false, time: spec.sonicSeconds, max: spec.sonicSeconds, cooldown: 0 };
          this.record('soar');
          this.soarImpact('takeoff', takeoffHeight);
          this.soarPeak = p.y;
          return;
        }
      }
    }
    if (this.soaring) {
      const under = this.gen.tile(Math.floor(p.x), Math.floor(p.z));
      const floor = Math.max(this.standY(p.x, p.z), under.water && !this.aloft(under) ? this.waterAt(p.x, p.z) : -Infinity);
      // Only while a Sonic Boost already burns, a tap of Space lights a Double Burst (see SONIC_BURST)
      // instead of counting toward the drop-slam double-tap; once a burst is under way, taps count again.
      const burstTap = pressed && boost && this.sonicBoost.active && !this.sonicBurst && !this.soarDropping;
      // Double-tap Space in flight initiates an unstoppable drop-down slam
      if (burstTap) {
        this.spaceTapTimer = 0;
      } else if (pressed || diveAsked) {
        if (this.spaceTapTimer > 0 || diveAsked) {
          this.soarDropping = true;
          this.emit('soardive', { x: p.x, y: p.y, z: p.z, floor, fire: this.hasEffect('fireWalk') }); // the dive begins (see SkillFx.diveStart)
          this.soarLaunch = null;
          this.soarDropStruck = new Set();
          this.gracefulDescending = false;
          this.sonicBoost.active = false;
          this.spaceTapTimer = 0;
        } else {
          this.spaceTapTimer = DOUBLE_TAP_WINDOW;
        }
      }
      // Holding Shift in flight triggers tiered Sonic Speed Boost (up to 60s on Mythic)
      const maxSonic = spec.sonicSeconds ?? 0;
      if (boost && maxSonic > 0 && !this.soarDropping) {
        if (!this.sonicBoost.active && this.sonicBoost.cooldown <= 0 && this.sonicBoost.time > 0.15) {
          if (!spec.unrestricted && (p.winded || p.stamina <= 0)) {
            this.toast('Out of stamina for Sonic Boost!');
          } else {
            this.sonicBoost.active = true;
            this.sonicBoost.max = maxSonic;
            this.triggerSonicBoom(spec);
          }
        }
        if (this.sonicBoost.active) {
          this.sonicBoost.time = Math.max(0, this.sonicBoost.time - dt);
          if (burstTap) this.triggerSonicBoom(spec, true);
          if (this.sonicBurst) this.tickSonicBurst(spec, dt);
          if (!spec.unrestricted) {
            p.stamina = Math.max(0, p.stamina - 3.5 * dt);
            if (p.stamina <= 0) {
              p.winded = true;
              this.sonicBoost.active = false;
              this.sonicBoost.cooldown = 2.0;
            }
          }
          if (this.sonicBoost.time <= 0) {
            this.sonicBoost.active = false;
            this.sonicBoost.cooldown = 2.5;
            this.toast('Sonic Boost spent');
          }
        }
      } else {
        this.sonicBurst = null; // letting go of Shift ends a Double Burst's surge too
        if (this.sonicBoost.active) {
          this.sonicBoost.active = false;
          this.sonicBoost.cooldown = 0.6;
        }
        if (this.sonicBoost.cooldown <= 0 && maxSonic > 0) {
          this.sonicBoost.time = Math.min(maxSonic, this.sonicBoost.time + dt * 1.5);
        }
      }
      p.vy = 0;
      this.gracefulDescending = false;
      if (this.soarLaunch && !this.soarDropping) {
        this.soarLaunch.elapsed = Math.min(SOAR_LAUNCH_SECONDS, this.soarLaunch.elapsed + dt);
        const t = this.soarLaunch.elapsed / SOAR_LAUNCH_SECONDS, eased = 1 - (1 - t) ** 3;
        const roof = ceilingAbove(under, p.y + STEP_LIP + 0.02) - PLAYER_HEIGHT;
        p.y = Math.max(floor, Math.min(this.soarLaunch.from + (this.soarLaunch.to - this.soarLaunch.from) * eased, floor + spec.ceil, roof));
        this.soarPeak = Math.max(this.soarPeak ?? p.y, p.y);
        if (t >= 1 || p.y >= this.soarLaunch.to - 1e-4) this.soarLaunch = null;
        return;
      }
      if (this.soarDropping) {
        const prevY = p.y;
        p.y = Math.max(floor, p.y - SOAR_DROP_SPEED * dt);
        this.soarDropCollide(p.x, p.y, prevY, p.z);
      } else if (!spec.unrestricted && (p.winded || p.stamina <= 0)) {
        p.y = Math.max(floor, p.y - SOAR_DIVE * dt);
      } else if (gentle && !jump) {
        this.gracefulDescending = true;
        p.y = Math.max(floor, p.y - SOAR_GRACEFUL_FALL * dt);
      } else {
        p.y = Math.min(floor + spec.ceil, p.y + (jump ? SOAR_RISE : dive ? -SOAR_DIVE : 0) * dt);
      }
      this.soarPeak = Math.max(this.soarPeak ?? p.y, p.y);
      // rock overhead stops a climb, as it stops a jump
      const roof = ceilingAbove(this.gen.tile(Math.floor(p.x), Math.floor(p.z)), p.y + STEP_LIP + 0.02) - PLAYER_HEIGHT;
      if (p.y > roof) p.y = Math.max(floor, roof);
      if (p.y <= floor) {
        const dropHeight = Math.max(0, (this.soarPeak ?? floor) - floor);
        const soft = this.gracefulDescending && !this.soarDropping;
        const wasDropping = this.soarDropping;
        this.soaring = false;
        this.soarLaunch = null;
        this.soarDropping = false;
        this.soarDropStruck = null;
        if (wasDropping) this.soarDropImmunity = 0.25;
        this.gracefulDescending = false;
        this.sonicBoost.active = false;
        this.soarPeak = null;
        if (soft) {
          this.emit('softland', { x: p.x, y: floor, z: p.z, wet: !!under.water, fire: this.hasEffect('fireWalk') });
        } else {
          this.soarImpact('land', dropHeight, wasDropping);
        }
        const landedFloor = Math.max(this.standY(p.x, p.z), under.water && !this.aloft(under) ? this.waterAt(p.x, p.z) : -Infinity);
        p.y = landedFloor;
      }
      return;
    }
    const surfHere = this.gen.tile(Math.floor(p.x), Math.floor(p.z));
    if (this.underWaterWalkBypass && (!surfHere?.water || p.y >= surfHere.h - 0.25)) {
      this.underWaterWalkBypass = false;
    }
    if (dive && this.waterWalking && this.deepAt(p.x, p.z)) {
      this.underWaterWalkBypass = true;
      p.y = surfHere.h - FLOAT_SINK - 0.35;
      p.vy = -1.2;
      return;
    }
    if (this.swimming) {
      const top = this.waterAt(p.x, p.z) - FLOAT_SINK, bed = this.gen.tile(Math.floor(p.x), Math.floor(p.z)).bed;
      if (p.y > top + 0.05) {
        // dropping in from a bank
        p.vy -= GRAVITY * dt;
        p.y = Math.max(top, p.y + p.vy * dt);
        return;
      }
      // at the surface a jump leaps clear of the water, high enough to reach a bank or the next pool up
      this.swimHop = Math.max(0, (this.swimHop ?? 0) - dt);
      if (jump && p.y >= top - 0.05 && this.swimHop <= 0) {
        p.vy = SWIM_JUMP;
        p.y = top + 0.06;
        this.swimHop = 0.3;
        return;
      }
      // swimming up wins over diving, so a thumb on Jump always brings you up. Once under the
      // surface you hold your depth (no drift back up), so you can stand and fight down there.
      const lift = this.surfing ? SURF_LIFT : 1; // a surfing merfolk climbs and dives fast too
      const v = jump ? RISE_SPEED * lift : dive ? -DIVE_SPEED * lift : this.submerged ? 0 : BUOYANCY;
      p.y = Math.min(top, Math.max(bed, p.y + v * dt));
      p.vy = 0;
      // reaching a deep bed counts once per dive
      const atBed = p.y <= bed + 0.3 && bed <= -2.5;
      if (atBed && !this.atBed) this.record('dive');
      this.atBed = atBed;
      return;
    }
    // holding a vine: up it, with no weight and no jump
    if (this.climbing && !jump && p.stamina > 0 && !p.winded) {
      p.y += CLIMB_SPEED * dt;
      p.vy = 0;
      this.climbTimer = 0.2;
      this.climbing = null;
      return;
    }
    this.climbing = null;
    const { floor: g, roof } = this.playerRockBounds(this.standY(p.x, p.z));
    // a long drop hurts: two storeys is safe, more costs a heart or so, and a cliff can cost four
    const land = () => {
      // a leap down into a boss pit is how the fight starts: it does not hurt
      if (p.vy < -FALL_SAFE && !this.inWater && !this.gen.tile(Math.floor(p.x), Math.floor(p.z)).pit) this.hurt(Math.min(4, (-p.vy - FALL_SAFE) * 0.5) * this.heart * Math.max(0, 1 - this.mod('fall') - this.effectValue('fall')));
      p.y = g;
      p.vy = 0;
    };
    // Ground that falls away by less than a step is walked down, not fallen down: the feet stay on
    // the slope of a staircase all the way, and no speed builds up to hurt at the bottom.
    if (p.y <= g + STEP_LIP && p.vy <= 0) {
      const standing = p.y <= g + 1e-4 || p.vy === 0; // a jump starts from the ground or a slope, not from the end of a fall
      land();
      if (jump && standing && !this.swimming) p.vy = JUMP_SPEED * (1 + this.effectValue('jumpBoost'));
    } else if (this.actives?.dash && p.vy <= 0) {
      // Mid-dash momentum holds elevation briefly so vaulting a wall or cliff does not drop the player back down mid-step.
      p.vy = 0;
      this.gliding = false;
    } else if (this.actives?.buffMod?.('airWalk') > 0 && !dive && !this.swimming) {
      // Wind walk: the air holds the body up at the height it walks at; Space steps up, the dive key lets it down
      if (pressed) p.vy = JUMP_SPEED * (1 + this.effectValue('jumpBoost'));
      else p.vy = Math.max(0, p.vy - GRAVITY * dt);
      this.gliding = false;
    } else {
      p.vy -= GRAVITY * dt;
      // a glider held in the hand (or Wind Glide / Soar outfit) turns a fall into a long, slow descent
      this.gliding = jump && p.vy < 0 && (!!(this.held && ITEMS[this.held.id].glide) || this.hasEffect('glide') || this.hasEffect('soar'));
      if (this.gliding) p.vy = Math.max(p.vy, -GLIDE_FALL);
      // coming down onto the ground within this step is the landing: the fall ends here, so it
      // cannot carry on into the next step when the ground drops again
      if (p.vy < 0 && p.y + p.vy * dt <= g) land();
    }
    if (p.y <= g + 1e-4) this.gliding = false;
    p.y = Math.max(g, p.y + p.vy * dt);
    // rock overhead stops a jump short
    if (p.y > roof) {
      p.y = Math.max(g, roof);
      p.vy = Math.min(p.vy, 0);
    }
    // arriving on another storey puts the builder's aim back on the storey underfoot
    const level = this.playerLevel;
    if (level !== this.lastLevel) this.buildShift = 0;
    this.lastLevel = level;
  }

  // Is the player standing on rock above this tile? What is under the rock is then out of reach,
  // and the top of the rock cannot be built on yet. The same goes for a tile whose ground the
  // player is under, in a hollow.
  overTile(tx, tz) {
    const t = this.gen.tile(tx, tz);
    return (!!t.slabs && this.aloft(t)) || this.under(t);
  }

  // Would a piece on storey `level` of this tile reach up into the rock over it?
  noRoom(tx, tz, level, roof = false) {
    const t = this.gen.tile(tx, tz);
    if (!t.slabs && !t.hollows) return false;
    const base = levelBase(t, level);
    return base + STOREY + (roof ? 0.75 : 0) > ceilingAbove(t, base + 0.01);
  }

  // Can the player's hand get to this tile: close enough, and some floor of it within a storey of
  // their feet (not the ground under the rock they stand on, nor the top of a cliff from its foot)?
  // `level`: the level of the tile that is meant, when the cursor chose it (see cellLevel).
  inReach(tx, tz, level = this.levelAt(tx, tz)) {
    if (level === null) return false;
    const t = this.gen.tile(tx, tz), base = levelBase(t, level);
    if (!this.blockInReach(tx, tz, base, base + STOREY)) return false;
    // the seabed is only in reach when you have dived down near it
    return !t.water || this.player.y - t.bed <= 1.6;
  }

  // ---- items ----
  // quiet: no "Inventory full" toast, for a caller that says where the rest went.
  give(id, n, quiet = false) {
    if (n <= 0) return 0;
    const left = this.inv.add(id, n);
    const got = n - left;
    if (got > 0) {
      this.toast(`+${got} ${ITEMS[id].name}`);
      if (ITEMS[id].food && !this.player.tipEat) {
        this.player.tipEat = true; // shown once per world
        this.toast('Tip: press C to eat when the orange food bar runs low');
      }
      this.record('collect:' + id, got);
    }
    if (left > 0 && this.lootSpot) {
      this.dropLoot(id, left, this.lootSpot);
      this.toast(`Bag full: ${left} ${ITEMS[id].name} left on the ground`);
    } else if (left > 0 && !quiet) this.toast('Inventory full');
    this.emit('inv');
    return got;
  }

  // Loot that did not fit the bag stays where the creature fell, small and floating, until it is
  // picked up or LOOT_SECONDS pass.
  dropLoot(id, n, at) {
    const x = at.x + (Math.random() - 0.5) * 1.2, z = at.z + (Math.random() - 0.5) * 1.2;
    const top = this.topAt(x, z); // a flier's loot comes down to what is under it
    const y = Number.isFinite(at.y) && at.y < top + 4 ? at.y : top;
    const same = this.loot.find((l) => l.id === id && Math.hypot(l.x - x, l.z - z) < 1.5 && Math.abs(l.y - y) < 1);
    if (same) {
      same.n += n;
      same.age = 0;
      return;
    }
    this.loot.push({ id, n, x, y, z, age: 0, spin: Math.random() * Math.PI * 2 });
    if (this.loot.length > MAX_LOOT) this.loot.shift();
  }

  // Walking close to floating loot picks up as much of it as the bag can hold.
  updateLoot(dt) {
    const p = this.player, low = p.y - (this.vehicle ? 2.6 : 0.8);
    for (const l of [...this.loot]) {
      l.age += dt;
      if (l.age > LOOT_SECONDS) {
        this.loot.splice(this.loot.indexOf(l), 1);
        continue;
      }
      if (Math.hypot(l.x - p.x, l.z - p.z) > LOOT_REACH || l.y < low - 0.5 || l.y > p.y + 2.2) continue;
      const left = this.inv.add(l.id, l.n), got = l.n - left;
      if (got <= 0) continue;
      this.toast(`+${got} ${ITEMS[l.id].name}`);
      this.record('collect:' + l.id, got);
      l.n = left;
      if (!left) this.loot.splice(this.loot.indexOf(l), 1);
      this.emit('inv');
      this.emit('pickup');
    }
  }

  // Pin a place on the map, or take the pin away if one is already within `near` tiles of it.
  // Returns the new marker, or null when one was removed. The oldest goes when all colours are in use.
  toggleMarker(x, z, near = 4) {
    const old = this.markers.findIndex((m) => Math.hypot(m.x - x, m.z - z) <= near);
    if (old >= 0) {
      this.markers.splice(old, 1);
      this.toast('Marker removed');
      return null;
    }
    if (this.markers.length >= MARKER_COLORS.length) this.markers.shift();
    const color = MARKER_COLORS.find((c) => !this.markers.some((m) => m.color === c));
    const marker = { x: Math.floor(x) + 0.5, z: Math.floor(z) + 0.5, color };
    this.markers.push(marker);
    this.toast('Marker placed. Follow its beacon.');
    return marker;
  }

  giveDrops(drops) {
    for (const [id, n] of this.rollDrops(drops)) this.give(id, n);
  }

  // What drops come to this time, as [[item, n], ...]. drops: [item, min, max] or [item, min, max, chance].
  rollDrops(drops) {
    const bonus = Math.random() < this.mod('gather') + this.effectValue('gather') ? 1 : 0; // Bountiful / Forager: one extra of the first thing
    const out = [];
    drops.forEach(([id, min, max, chance = 1], i) => {
      if (Math.random() < chance) out.push([id, rand(min, max) + (i === 0 ? bonus : 0)]);
    });
    return out;
  }

  /**
   * Aggregates active gameplay effects across the physically worn outfit (`this.outfit`)
   * and all inscribed outfit/armor enchantments.
   *
   * How: Merges boolean flags with logical OR (`||`) and numeric modifiers by summing across
   * `outfitEffects(this.outfit)`, `enhancementEffects(this.outfit)`, and each slot of `this.armor.slots`.
   * Why: Gives clothing and specialty wearable runes (`waterWalk`, `fireWalk`, `boilingWalk`, `light`,
   * `frostShield`, `heatShield`, `chillAura`, `dodge`, `regen`, `speed`, `swimSpeed`, `breath`, etc.)
   * one unified lookup source without conflating cosmetic `character.look.outfit` with worn stats.
   * Benefits:
   * - Single source of truth used by movement, combat, hazard immunity, and 3D visual effects.
   * - Zero allocations needed by callers using `hasEffect()` or `effectValue()`.
   *
   * @returns {Record<string, number|boolean>} Combined active effects map.
   */
  get activeEffects() {
    const total = {};
    const merge = (fx) => {
      if (!fx) return;
      for (const [k, v] of Object.entries(fx)) {
        if (typeof v === 'boolean') total[k] = total[k] || v;
        else if (typeof v === 'number') total[k] = (total[k] ?? 0) + v;
      }
    };
    merge(outfitEffects(this.outfit));
    merge(enhancementEffects(this.outfit));
    for (const s of this.armor.slots) merge(enhancementEffects(s));
    return total;
  }

  /** @param {string} key @returns {number} Numeric bonus for effect `key`. */
  effectValue(key) {
    const v = this.activeEffects[key];
    return typeof v === 'number' ? v : 0;
  }

  /** @param {string} key @returns {boolean} Whether effect `key` is active. */
  hasEffect(key) {
    return !!this.activeEffects[key];
  }

  // What worn gear adds, and the stats everything else is worked out from: permanent points plus gear.
  // The permanent points in Progress are never changed by what is worn.
  get gearStats() { return sumGearStats(this.armor.slots); }
  get outfitStats() {
    const total = Object.fromEntries(Object.keys(this.progress.stats).map((id) => [id, 0]));
    const bonus = outfitBonus(this.outfit);
    if (bonus) total[bonus.stat] += bonus.value;
    return total;
  }
  // What a worn armor set adds: stats here, passives in setPassive. Apart from gear and outfit, like them.
  get setProgress() { return setProgress(this.armor.slots); }
  get setStats() {
    const total = Object.fromEntries(Object.keys(this.progress.stats).map((id) => [id, 0]));
    for (const [id, n] of Object.entries(setBonus(this.armor.slots).stats)) total[id] += n;
    return total;
  }
  get setPassive() { return setBonus(this.armor.slots).passive; }
  get effectiveStats() {
    const gear = this.gearStats, outfit = this.outfitStats, set = this.setStats, title = this.titles.titleStats();
    return Object.fromEntries(Object.entries(this.progress.stats).map(([id, n]) => [id, n + gear[id] + outfit[id] + set[id] + (title[id] ?? 0)]));
  }
  // A modifier from the skill tree and the actives in force (see skilltree.js), within its limit.
  mod(key) { return limitMod(key, (this.progress.mods[key] ?? 0) + (this.actives?.buffMod(key) ?? 0), this.progress.lifted); }
  // points spent (see Progress.pointHealth), and Vitality from gear, outfits, sets and titles at Vitality's rate
  get maxHealth() {
    const extra = this.effectiveStats.vitality - this.progress.stats.vitality;
    return (10 + this.progress.pointHealth + extra * VITALITY_HEALTH) * (1 + this.mod('health'));
  }
  get maxStamina() { return (10 + this.effectiveStats.endurance) * (1 + this.mod('energy')); }
  get maxMana() { return (20 + this.effectiveStats.spirit * 2) * (1 + this.mod('mana')); }
  // A tenth of max health: the HUD's health bar is ten of these, and falls, drowning, the weather,
  // hunger and healing all count in them, so they matter as much at level 900 as at level 1.
  get heart() { return this.maxHealth / 10; }
  get needsScale() { return Math.max(0.2, 1 - this.effectiveStats.hardiness * 0.02 - (this.setPassive.needs ?? 0) - this.mod('needs') - this.effectValue('needs')); }
  get damageScale() { return this.strengthScale * (1 + this.damageBonus()); }
  // Strength's part in a blow: four in a hundred more for every point.
  get strengthScale() { return 1 + this.effectiveStats.strength * 0.04; }
  // Every "+X% damage" a character has goes into one pool, added together rather than multiplied on
  // one another: the tree's and the buffs' damage, Berserker's fury, a worn set's, outfit damage, and the melee or
  // ranged bonus for a blow of that kind. Strength, the weapon, a creature's weakness, what counts
  // against great creatures and critical hits still multiply. kind: 'melee', 'ranged' or null.
  damageBonus(kind = null) {
    const fury = this.mod('fury') ? Math.max(0, 1 - this.player.health / this.maxHealth) * 0.5 : 0; // Berserker
    const own = kind === 'melee' ? this.mod('melee') : kind === 'ranged' ? this.mod('ranged') : 0;
    return this.mod('damage') + fury + (this.setPassive.damage ?? 0) + this.effectValue('damage') + own;
  }
  get speedScale() { return 1 + this.effectiveStats.agility * 0.01 + this.mod('speed'); }
  // Walking, sprinting, swimming, gliding and ordinary flight go at one pace whatever is worn or learned:
  // Agility, titles, gear, sets, outfits and passive speed don't change it (speedScale and gearSpeed
  // are no longer used for movement). Armor and outfits differ in the air only by their Sonic Boost.
  // A speed skill that is cast (Wind walk, Sovereign form...) still hurries you while it lasts.
  get footSpeedScale() { return 1 + (this.actives?.buffMod('speed') ?? 0); }
  // Agility's part: a quarter of a percent to dodge for every point, with the tree's dodge and an
  // outfit's or rune's dodge, all within one limit (35%, or 60% with Limitless): runes on every
  // armour piece and the outfit once added up past 100%, and then no blow ever landed.
  get dodgeChance() { return limitMod('dodge', this.effectiveStats.agility * 0.0025 + this.mod('dodge') + this.effectValue('dodge'), this.progress.lifted); }
  get critChance() { return limitMod('crit', this.effectiveStats.precision * 0.0025 + this.mod('crit'), this.progress.lifted); }
  /**
   * Base skill power derived from the held weapon, enhancement edge, strength pool, and spirit.
   *
   * How: Reads `weapon` or `magic.damage` from the held item (defaulting to a minimum base of `3`
   * when unarmed, holding a bow, or holding a tool), adds edge bonus (`+2` ember, `+1` heavy,
   * `+4` soulfire), and multiplies by `damageScale` and `(1 + spirit * 0.01 + mod('skill'))`.
   * Why: Previously a `Math.max(8, ...)` floor gave every Level 1–20 player an iron-tier base of `8`
   * even unarmed or with a stone sword (`3`), letting Level 1 skills like Fireball one-shot Level 10
   * mobs while barely at Level 11.
   * Benefits:
   * - Makes early skill damage scale naturally with weapon progression (stone, copper, iron, staves).
   * - Preserves mid-to-late-game power scaling and bow-auto-equip consistency in `cast_arrow_shot`.
   *
   * @returns {number} Effective skill power before per-skill rank multipliers.
   */
  get skillPower() {
    const def = this.held ? ITEMS[this.held.id] : null, edge = this.held?.e;
    const base = Math.max(3, (def?.weapon ?? def?.magic?.damage ?? 0) + (edge === 'ember' ? 2 : edge === 'heavy' ? 1 : edge === 'soulfire' ? 4 : 0));
    return base * this.damageScale * (1 + this.effectiveStats.spirit * 0.01 + this.mod('skill'));
  }

  // Gear came off or changed: what you have cannot exceed what you can now hold. Putting gear on
  // raises the ceiling without filling it.
  clampVitals() {
    const p = this.player;
    if (p.health > this.maxHealth) p.health = this.maxHealth;
    if (p.stamina > this.maxStamina) p.stamina = this.maxStamina;
    if (p.mana > this.maxMana) p.mana = this.maxMana;
  }

  // Raise the piece worn in an armor slot by one rank, for that rank's cost. Returns true when it took.
  upgradeGear(armorSlot) {
    const piece = this.armor.slots[armorSlot];
    if (!piece || !gearBonus(piece)) return false;
    const next = nextGearUpgrade(piece);
    if (!next) {
      this.toast(`${ITEMS[piece.id].name} is fully upgraded`);
      return false;
    }
    if (!Object.entries(next.cost).every(([item, n]) => this.inv.has(item, n))) {
      this.toast('You do not have what it takes yet');
      return false;
    }
    for (const [item, n] of Object.entries(next.cost)) this.inv.remove(item, n);
    piece.u = next.rank;
    this.toast(`${ITEMS[piece.id].name} +${next.rank}`);
    this.record('enhance');
    this.emit('inv');
    this.emit('progress');
    return true;
  }

  /**
   * Restores a damaged worn armor piece to full durability for its repair cost.
   *
   * How: Looks up the worn slot's repair material cost via `repairCost(piece)`, verifies inventory
   * availability, consumes the materials, sets `piece.d` back to `ITEMS[piece.id].uses`, and notifies UI.
   * Why: Enables players to maintain craftable armor and non-craftable Guild rank sets before pieces break.
   * Benefits:
   * - Prevents permanent loss of unique rank-promotion armor sets.
   * - Gives `repair_kit` and early-game fiber a clear maintenance role for armor durability.
   *
   * @param {number} armorSlot - Index into `this.armor.slots` (`ARMOR_SLOTS`).
   * @returns {boolean} True if the piece was repaired.
   */
  repairGear(armorSlot) {
    const piece = this.armor.slots[armorSlot];
    const cost = repairCost(piece);
    if (!piece || !cost) return false;
    if (!Object.entries(cost).every(([item, n]) => this.inv.has(item, n))) {
      this.toast('You do not have what it takes yet');
      return false;
    }
    for (const [item, n] of Object.entries(cost)) this.inv.remove(item, n);
    piece.d = ITEMS[piece.id].uses;
    this.toast(`${ITEMS[piece.id].name} repaired`);
    this.record('repair');
    this.emit('inv');
    return true;
  }
  get mealScale() { return 1 + this.mod('meals') + this.effectValue('mealScale'); }

  // Experience toward the next level; each level brings a stat point and a skill point.
  gainXp(n) {
    // the tree's Bounty and the guild rank add to every point of it
    const scaled = n * this.rules.xp * (1 + this.mod('xp') + (this.guild?.xpBonus ?? 0)) + this.xpCarry, whole = Math.floor(scaled);
    this.xpCarry = scaled - whole;
    const levelBefore = this.progress.level; // for the Fear Aura's awakening herald
    const gained = this.progress.addXp(whole);
    if (!gained) return;
    this.healPlayer(this.maxHealth, 'level up'); // a new level restores you
    this.player.mana = this.maxMana;
    this.toast('Level ' + this.progress.level + '! Press K to spend your points.');
    this.emit('levelup', { level: this.progress.level });
    for (const unlocked of newlyUnlockedFeatures(levelBefore, this.progress.level, this)) {
      this.toast(unlocked.toastText);
      this.emit('unlock', { feature: unlocked.id, level: this.progress.level });
    }
    this.fear?.levelled(this.progress.level, levelBefore);
    checkTitleUnlocks(this);
    this.questlines?.check();
  }

  // Spend a stat point or learn a skill. Returns true when it was spent.
  raiseStat(stat) { return this.raiseStats(stat, 1) === 1; }

  // Spend up to n points on a stat at once (Infinity: as many as it can take). Returns how many went in.
  raiseStats(stat, n) {
    let spent = 0;
    while (spent < n && this.progress.raise(stat)) spent++;
    if (spent) this.emit('progress');
    return spent;
  }

  learnSkill(id) {
    if (!this.progress.learn(id)) return false;
    this.clampVitals();
    this.emit('progress');
    this.questlines?.check();
    return true;
  }

  /**
   * Assigns a learned active skill to a skill bar slot (or clears it with `null`) and emits
   * both `'progress'` and `'skillbar'` events so UI, local save, and cloud DB stay in sync.
   *
   * How: Delegates validation and duplicate-safe placement to `this.progress.assign(slot, id)`,
   * then emits `'progress'` (for HUD/sheet refresh) and `'skillbar'` (for immediate persistence).
   * Why: Skill bar edits previously emitted only `'progress'` without triggering local/cloud saves.
   * Benefits:
   * - Guarantees every slot change is persisted locally and queued for database sync immediately.
   *
   * @param {number} slot - Zero-based skill bar index.
   * @param {string|null} id - Learned active skill id or `null` to clear.
   * @returns {boolean} True if the skill bar changed.
   */
  assignSkill(slot, id) {
    const a = id && NODE[id]?.active;
    if (a && (a.bow || a.kind === 'volley') && !this.inv.slots.some((s) => s && ITEMS[s.id]?.ranged)) {
      this.toast(`${NODE[id].name} needs a bow or crossbow in the pack`);
      return false;
    }
    if (!this.progress.assign(slot, id)) return false;
    this.emit('progress');
    this.emit('skillbar', { action: 'assign', slot, id });
    return true;
  }

  /**
   * Swaps two skill bar slots and persists the updated arrangement.
   *
   * How: Calls `this.progress.swapSlots(fromSlot, toSlot)` and emits `'progress'` and `'skillbar'`.
   * Why: Supports drag-and-drop and left/right arrow reordering across both filled and empty slots.
   * Benefits:
   * - Seamless single-step reordering with immediate local + cloud persistence.
   *
   * @param {number} fromSlot - Source slot index.
   * @param {number} toSlot - Target slot index.
   * @returns {boolean} True if the slots changed.
   */
  swapSkillSlots(fromSlot, toSlot) {
    if (!this.progress.swapSlots(fromSlot, toSlot)) return false;
    this.emit('progress');
    this.emit('skillbar', { action: 'swap', fromSlot, toSlot });
    return true;
  }

  /**
   * Auto-fills empty skill bar slots with unassigned learned active skills.
   *
   * How: Delegates to `this.progress.autoFillBar()` and emits `'progress'` + `'skillbar'` if any
   * slots were populated.
   * Why: Gives players a one-click way to populate open slots after unlocking new skills.
   * Benefits:
   * - Preserves existing assignments while saving time and syncing immediately to DB.
   *
   * @returns {number} Count of slots filled.
   */
  autoFillSkillBar() {
    const filled = this.progress.autoFillBar();
    if (!filled) return 0;
    this.emit('progress');
    this.emit('skillbar', { action: 'autofill', filled });
    return filled;
  }

  /**
   * Clears all 9 slots on the skill bar and persists the change.
   *
   * How: Delegates to `this.progress.clearBar()` and emits `'progress'` + `'skillbar'` when
   * at least one slot was cleared.
   * Why: Provides a quick reset for players rebuilding their skill rotation from scratch.
   * Benefits:
   * - Clean one-click clear with immediate local + cloud DB persistence.
   *
   * @returns {number} Count of slots cleared.
   */
  clearSkillBar() {
    const cleared = this.progress.clearBar();
    if (!cleared) return 0;
    this.emit('progress');
    this.emit('skillbar', { action: 'clear', cleared });
    return cleared;
  }

  // A settlement as the guild sees it ({ key, kind, name, x, z }), or null. Given a settlement, or the
  // id of someone who lives in one ('cellX,cellZ:i').
  guildPlace(st) {
    if (typeof st === 'string') {
      const [cx, cz] = st.slice(0, st.lastIndexOf(':')).split(',').map(Number);
      st = Number.isInteger(cx) && Number.isInteger(cz) ? this.gen.settlementFor(cx, cz) : null;
    }
    return st ? { key: st.key, kind: st.kind, name: st.name, x: st.x, z: st.z } : null;
  }

  // What forgetting the whole tree costs, in coins.
  get resetCost() { return this.progress.level * 2; }

  // Forget every skill and get the points back, for coins. Returns true when it was done.
  resetSkills() {
    if (!this.progress.ranks.size) return false;
    if (!this.inv.has('coin', this.resetCost)) {
      this.toast(`Resetting your skills costs ${this.resetCost} coins`);
      return false;
    }
    this.inv.remove('coin', this.resetCost);
    this.progress.reset();
    this.actives.buffs = [];
    this.actives.ward = null;
    this.actives.phoenix = null;
    this.clampVitals();
    this.toast('Your skill points are yours to spend again');
    this.emit('inv');
    this.emit('progress');
    return true;
  }

  // Cast the active on a key of the skill bar. aim: { x, z } on the ground and { dx, dz } facing.
  castSkill(slot, aim = {}) {
    if (this.player.health <= 0) return false;
    return this.actives.castSlot(slot, aim);
  }

  /**
   * Pays a finished guided goal's reward: items into the bag, coins into the purse, extra experience.
   *
   * How: Adds each `[id, n]` with `inv.add` directly (NOT `give`), so the reward is never recorded
   * as `collect:<id>`; whatever does not fit is kept in `goals.owed` and handed over later by
   * `payOwedRewards`. Coins go to `inv.coins` and experience through `gainXp`.
   * Why: Goal rewards feed the next lesson (sticks for the axe, coal for torches, a copper bar for
   * the watering can). Recording them as gathered would let a reward complete the next goal and
   * skip the very lesson it was meant to support.
   * Benefits:
   * - A full bag never loses a reward; it is kept and delivered once there is room.
   * - Returns readable text for the "Goal complete!" toast.
   *
   * @param {import('../progression/goals.js').Goal|undefined} goal - The goal just finished.
   * @returns {string} What was paid, e.g. "2 Apple · 5 coins", or '' for none.
   */
  payGoalReward(goal) {
    const reward = goal?.reward;
    if (!reward) return '';
    for (const [id, n] of reward.items ?? []) {
      if (!ITEMS[id]) continue;
      const left = this.inv.add(id, n);
      if (left > 0) this.goals.owed.push([id, left]);
    }
    if (reward.coins) this.inv.coins = (this.inv.coins ?? 0) + reward.coins;
    if (reward.xp) this.gainXp(reward.xp);
    if (this.goals.owed.length) this.toast('Bag full: the rest of the reward waits until there is room');
    this.emit('inv');
    return rewardText(reward, (id) => ITEMS[id]?.name ?? id);
  }

  /**
   * Hands over goal reward items that did not fit in the bag earlier, as far as there is now room.
   *
   * How: Tries `inv.add` for each owed stack and keeps only what still does not fit.
   * Why: A reward earned with a full bag should not be lost.
   * Benefits: Runs cheaply from `record` only while something is owed.
   *
   * @returns {void}
   */
  payOwedRewards() {
    const before = this.goals.owed.length;
    this.goals.owed = this.goals.owed.map(([id, n]) => [id, this.inv.add(id, n)]).filter(([, n]) => n > 0);
    if (this.goals.owed.length !== before) {
      this.toast('Goal reward delivered to your bag');
      this.emit('inv');
    }
  }

  /**
   * Auto-completes active intro goals when the player already owns or equips the required item
   * or a higher-tier version (e.g., copper/iron axe, pickaxe, sword, bag, flask, or armor).
   *
   * How: Loops over `this.goals.current`, checks every `need` key with `ownedRequirementCount()`,
   * updates goal progress when owned counts meet requirements, awards XP and goal rewards, and
   * advances through any consecutive already-satisfied goals.
   * Why: Prevents players who crafted or equipped stronger gear early from getting stuck having
   * to craft weak starter duplicates.
   * Benefits:
   * - Runs cleanly on save load, item craft, item pickup, and armor/bag equip.
   * - Preserves gathering lessons and never lets a goal reward complete a later `collect:` goal.
   *
   * @param {boolean} [quiet=false] - Suppresses toasts during initial save load.
   * @returns {boolean} True when at least one goal advanced.
   */
  syncAutoGoals(quiet = false) {
    const previous = this.goals.index;
    for (let guard = 0; guard < GOALS.length && this.goals.current; guard++) {
      const goal = this.goals.current;
      const entries = Object.entries(goal.need);
      let changed = false;
      let ready = true;
      for (const [reqKey, want] of entries) {
        // what the player holds now, or has done before this goal opened (a campfire for Hesper)
        const owned = Math.max(ownedRequirementCount(this, reqKey, ITEMS), this.goals.carried(reqKey));
        const cur = this.goals.progress[reqKey] ?? 0;
        if (owned > cur) {
          this.goals.progress[reqKey] = Math.min(want, owned);
          changed = true;
        }
        if ((this.goals.progress[reqKey] ?? 0) < want) ready = false;
      }
      if (!ready) {
        if (changed && !quiet) this.emit('goal');
        break;
      }
      this.goals.index++;
      this.goals.progress = {};
    }
    if (this.goals.index === previous) return false;
    this.gainXp(xpFor('goal') * (this.goals.index - previous));
    const paid = [];
    for (let i = previous; i < this.goals.index; i++) {
      const text = this.payGoalReward(GOALS[i]);
      if (text) paid.push(text);
    }
    if (!quiet) {
      this.toast(this.goals.current ? `Goal complete!${paid.length ? ' Reward: ' + paid.join(' · ') : ''}` : 'All goals complete. Enjoy your homestead!');
      this.emit('goal');
    }
    return true;
  }

  record(key, n = 1) {
    const step = Number.isFinite(n) && n > 0 ? n : 1;
    if (key.startsWith('place:') || key.startsWith('build:')) this.stats.built += step;
    else if (key.startsWith('craft:')) this.stats.crafted += step;
    else if (key === 'dig' || key.startsWith('collect:')) this.stats.mined += step;
    else if (key === 'enhance') this.stats.enhanced += step;
    this.goals.remember(key, n);
    this.story.note(key, n);
    this.story.syncIntroSteps?.();
    this.quests.note(key, n);
    this.gainXp(xpFor(key));
    const previous = this.goals.index;
    this.goals.record(key, n);
    // Discoveries and victories can happen before the guide reaches that chapter.
    while (this.goals.current?.milestone) {
      const goal = this.goals.current;
      const count = goal.milestone === 'keeper:restore' ? this.encounters.restored.size :
        goal.milestone === 'keeper:found' ? this.encounters.discovered.size : Number(this.encounters.visits.has(goal.milestone));
      this.goals.progress[goal.milestone] = Math.min(count, goal.need[goal.milestone]);
      if (!this.goals.record(goal.milestone, 0)) break;
    }
    if (this.goals.index !== previous) {
      this.gainXp(xpFor('goal') * (this.goals.index - previous));
      const paid = [];
      for (let i = previous; i < this.goals.index; i++) {
        const text = this.payGoalReward(GOALS[i]);
        if (text) paid.push(text);
      }
      this.toast(this.goals.current ? `Goal complete!${paid.length ? ' Reward: ' + paid.join(' · ') : ''}` : 'All goals complete. Enjoy your homestead!');
    } else if (this.goals.owed.length) this.payOwedRewards();
    this.syncAutoGoals();
    this.questlines?.note(key, n);
    this.worldStory?.note(key, n);
    this.emit('goal');
    this.emit('record', { key });
  }

  // ---- crafting grid and the stack held on the cursor ----
  craftResult() {
    const recipe = matchRecipe(this.craftGrid.slots.map((s) => s?.id ?? null), this.stationsNear());
    return recipe && this.knowsRecipe(recipe) ? recipe : null;
  }

  consumeGrid(recipe) {
    this.craftGrid.slots.forEach((s, i) => s && this.craftGrid.removeAt(i, 1));
    this.record('craft:' + recipe.out, 1);
    this.trials?.onCraft(recipe.out);
  }

  // Click the output slot: take one craft onto the cursor, or with shift craft as many as fit into the inventory.
  clickOutput(shift = false) {
    const r = this.craftResult();
    if (!r) return;
    if (shift) {
      for (let i = 0; i < 99 && this.craftResult() === r; i++) {
        const left = this.packMade(r, this.upgradeCarry(r));
        if (left > 0) {
          this.inv.remove(r.out, r.n - left);
          break;
        }
        this.consumeGrid(r);
      }
    } else {
      const c = this.cursor, carry = this.upgradeCarry(r), kept = Object.keys(carry).length > 0;
      if (c && (kept || c.id !== r.out || c.n + r.n > stackSize(r.out))) {
        // The cursor is busy with something else: the result goes straight to the inventory.
        const left = this.packMade(r, carry);
        if (left > 0) {
          this.inv.remove(r.out, r.n - left);
          this.toast('Inventory full');
          return;
        }
      } else this.cursor = { id: r.out, n: (c?.n ?? 0) + r.n, ...carry };
      this.consumeGrid(r);
    }
    this.emit('inv');
  }

  // Into the pack with what is made; one that keeps an old tool's enchantment or wear goes into a
  // slot of its own as it is. Returns how many did not fit.
  packMade(recipe, carry) {
    return Object.keys(carry).length ? this.inv.put({ id: recipe.out, n: recipe.n, ...carry }) : this.inv.add(recipe.out, recipe.n);
  }

  // Click a slot of `inv`. Left: pick up / put down / merge / swap. Right: take half / put one.
  // Shift: send the whole stack to `other`.
  clickSlot(inv, i, button = 0, shift = false, other = null) {
    const s = inv.slots[i];
    let c = this.cursor;
    if (shift) {
      if (s && other) inv.moveTo(i, other);
    } else if (button === 0) {
      if (!c || !s) {
        inv.slots[i] = c;
        c = s;
      } else if (s.id === c.id && s.n < stackSize(s.id)) {
        const take = Math.min(c.n, stackSize(s.id) - s.n);
        s.n += take;
        c.n -= take;
      } else {
        inv.slots[i] = c;
        c = s;
      }
    } else if (!c) {
      if (s) {
        const half = Math.ceil(s.n / 2);
        c = { id: s.id, n: half };
        inv.removeAt(i, half);
      }
    } else if (!s) {
      inv.slots[i] = { id: c.id, n: 1 };
      c.n--;
    } else if (s.id === c.id && s.n < stackSize(s.id)) {
      s.n++;
      c.n--;
    }
    this.cursor = c && c.n > 0 ? c : null;
    this.emit('inv');
  }

  // Equip inventory slot `i`: hotbar slots are simply selected, others are swapped into hotbar `slot` first.
  equip(i, slot = this.selected) {
    const s = this.inv.slots[i];
    if (s && ITEMS[s.id].armor) return this.wear(i);
    if (s && ITEMS[s.id].outfit) return this.wearOutfit(i);
    if (i < HOTBAR && slot === this.selected) this.selected = i;
    else {
      this.inv.swap(i, slot);
      this.selected = slot;
    }
    const held = this.held;
    if (held) this.toast(`Equipped ${ITEMS[held.id].name}`);
    this.emit('inv');
  }

  // Put everything in the grid and on the cursor back into the inventory (what does not fit stays in the grid).
  clearGrid() {
    if (this.cursor) {
      const left = this.inv.add(this.cursor.id, this.cursor.n);
      this.cursor = left > 0 ? { id: this.cursor.id, n: left } : null;
      if (this.cursor && this.craftGrid.add(this.cursor.id, this.cursor.n) === 0) this.cursor = null;
    }
    this.craftGrid.slots.forEach((_, i) => this.craftGrid.moveTo(i, this.inv));
    this.emit('inv');
  }

  /**
   * One-click crafting from the recipe book: lay the recipe out and take the result, once or as often as possible.
   *
   * How: In normal play, iterates `fillRecipe()` + `clickOutput(true)` up to `times`. On dev mode
   * (`this.dev`), bypasses station and material requirements and directly grants `count * recipe.n`
   * of `recipe.out` via `devGive()` so every weapon, armor, tool, and item can be tested immediately.
   * Why: Eliminates material grinding on the dev server when testing weapons, combat, and crafting flows.
   * Benefits:
   * - Keeps production crafting rules 100% untouched while enabling instant 1-click item testing in dev mode.
   *
   * @param {Object} recipe - Recipe entry from `RECIPES`.
   * @param {number|boolean} [times=1] - How many times to craft (`true` = up to 99).
   * @returns {number} Number of crafts completed.
   */
  quickCraft(recipe, times = 1) {
    if (this.dev && recipe && ITEMS[recipe.out]) {
      const count = times === true ? 10 : Math.max(1, times | 0);
      if (!this.devGive(recipe.out, count * (recipe.n ?? 1))) return 0;
      return count;
    }
    const all = times === true || times > 1, limit = times === true ? 99 : times;
    let made = 0;
    do {
      if (!this.fillRecipe(recipe, made > 0)) break;
      const before = this.inv.count(recipe.out);
      this.clickOutput(true);
      if (this.inv.count(recipe.out) === before) {
        this.clearGrid(); // no room for the result
        this.toast('Inventory full');
        break;
      }
      made++;
    } while (all && made < limit);
    if (made) this.toast(`Crafted ${made * recipe.n} ${ITEMS[recipe.out].name}`);
    return made;
  }

  /**
   * Dev-mode helper that grants any item in `ITEMS` directly to the player's inventory for testing.
   *
   * How: Guards on `this.dev && ITEMS[id]`, adds up to `count` items via `this.inv.add()`, notes the
   * item in `journal.items`, unlocks outfit wardrobe appearances if applicable, and emits `'inv'`.
   * Why: Lets developers grab any craftable or drop-only weapon, armor, or material with one click
   * directly from the Crafting menu without using the browser console.
   * Benefits:
   * - Strictly no-op in production (`!this.dev`).
   *
   * @param {string} id - Item id in `ITEMS`.
   * @param {number} [count=1] - Quantity to add.
   * @returns {boolean} True when at least one item was added.
   */
  devGive(id, count = 1) {
    if (!this.dev || !id || !ITEMS[id]) return false;
    const n = Math.max(1, count | 0);
    const left = this.inv.add(id, n);
    const added = n - left;
    if (added <= 0) {
      this.toast('Inventory full');
      return false;
    }
    this.journal.items.add(id);
    if (ITEMS[id].outfit) this.wardrobe.add(id);
    if (ITEMS[id].rankSet) this.unlockedRankArmor.add(ITEMS[id].rankSet);
    this.toast(`DEV: Added ${added} ${ITEMS[id].name}`);
    this.emit('inv');
    return true;
  }

  // Tidy the storage rows (not the hotbar): merge stacks, then group by name.
  sortInventory() {
    const cap = this.capacity, items = [];
    for (let i = HOTBAR; i < this.inv.slots.length; i++) {
      const s = this.inv.slots[i];
      if (!s) continue;
      const same = stackSize(s.id) > 1 && items.find((x) => x.id === s.id && x.n < stackSize(s.id));
      if (same) {
        const take = Math.min(s.n, stackSize(s.id) - same.n);
        same.n += take;
        s.n -= take;
      }
      if (s.n > 0) items.push(s);
      this.inv.slots[i] = null;
    }
    items.sort((a, b) => ITEMS[a.id].name.localeCompare(ITEMS[b.id].name) || b.n - a.n);
    items.forEach((s, i) => (this.inv.slots[HOTBAR + i] = s));
    this.emit('inv');
    return cap;
  }

  // Move everything from an open chest or dropped pack into the inventory; what does not fit stays.
  // at: {x, z, l} of the container. An emptied dropped pack is cleared away, as it has no further use,
  // and an emptied hoard is spent.
  takeAll(from, at = null) {
    const before = from.slots.filter(Boolean).length;
    for (let i = 0; i < from.slots.length; i++) from.moveTo(i, this.inv);
    const left = from.slots.filter(Boolean).length;
    if (!before) return false;
    if (left === before) this.toast('Your inventory is full');
    else this.toast(left ? `Took what fits. ${left} stack${left > 1 ? 's' : ''} left behind` : 'Took everything');
    const lost = this.player.lost;
    if (!left && at && lost && lost.x === at.x && lost.z === at.z && this.world.get(at.x, at.z)?.t === 'lostbag') {
      this.world.remove(at.x, at.z, this.day);
      this.player.lost = null;
    } else if (!left && at && keepsLeftovers(this.world.getAt(at.x, at.z, at.l ?? 0))) this.spendLeftovers(at.x, at.z, at.l ?? 0);
    this.emit('inv');
    return !left;
  }

  // What a hoard left behind when the inventory was full (see interact): what fits now comes out,
  // and when not everything does, it opens on the rest.
  takeLeftovers(tx, tz, level = 0) {
    const obj = this.world.getAt(tx, tz, level);
    if (!keepsLeftovers(obj)) return false;
    if (!obj.items.some(Boolean)) {
      this.spendLeftovers(tx, tz, level);
      this.toast('Nothing left in it');
    } else if (!this.takeAll(new Inventory(0, obj.items), { x: tx, z: tz, l: level })) {
      this.emit('open', { what: 'chest', x: tx, z: tz, l: level });
    }
    return true;
  }

  // An emptied hoard is spent, as it would have been had it all fit: an opened chest, or nothing.
  spendLeftovers(tx, tz, level = 0) {
    const obj = this.world.getAt(tx, tz, level), def = OBJECTS[obj.t];
    this.world.setAt(tx, tz, level, { t: def.hoard ? def.opens ?? 'empty' : obj.t });
  }

  // Your dropped pack, taken back: what fits comes into the inventory and an emptied pack is gone.
  // When not everything fits, the pack opens on what is left.
  takePack(tx, tz, level = 0) {
    const obj = this.world.getAt(tx, tz, level);
    if (obj?.t !== 'lostbag') return false;
    if (!obj.items?.some(Boolean) || !this.takeAll(new Inventory(0, obj.items), { x: tx, z: tz })) {
      this.emit('open', { what: 'chest', x: tx, z: tz, l: level });
    }
    return true;
  }

  /**
   * Discards the item stack currently held on the cursor.
   *
   * How: Emits a toast naming the discarded stack, clears `this.cursor`, and emits `'inv'`.
   * Why: Gives players a quick way to destroy unwanted items by clicking the discard slot.
   * Benefits:
   * - Returns the discarded item descriptor so the UI can trigger a dissolve animation.
   *
   * @returns {Object|null} The discarded stack `{ id, n, ... }` or `null` if the cursor was empty.
   */
  trashCursor() {
    if (!this.cursor) return null;
    const item = this.cursor;
    this.toast(`Discarded ${item.n} ${ITEMS[item.id].name}`);
    this.cursor = null;
    this.emit('inv');
    return item;
  }

  /**
   * Discards the item stack directly from a specific inventory slot (e.g. via touch drag onto discard).
   *
   * How: Reads `inv.slots[i]`, clears the slot to `null`, shows a discard toast, and emits `'inv'`.
   * Why: Lets touch users drag an item straight from their bag, hotbar, or chest onto the discard
   * slot without first picking it up onto the mouse cursor.
   * Benefits:
   * - Single-gesture mobile discard that never leaves an orphan stack stuck on `this.cursor`.
   * - Returns the discarded item descriptor so the UI can animate its dissolution.
   *
   * @param {Inventory} inv - Inventory owning the slot.
   * @param {number} i - Slot index to discard.
   * @returns {Object|null} The discarded stack or `null` if the slot was empty.
   */
  trashSlot(inv, i) {
    const item = inv?.slots?.[i];
    if (!item) return null;
    inv.slots[i] = null;
    this.toast(`Discarded ${item.n} ${ITEMS[item.id].name}`);
    this.emit('inv');
    return item;
  }

  /**
   * Reports whether the player currently knows a crafting recipe and may see or craft it.
   *
   * How: Rejects keeper carving recipes until their keeper is restored (`encounters.restored`),
   * rejects Guild rank armor recipes until that rank set has been registered (`unlockedRankArmor`),
   * and rejects story/quest-gated weapon recipes (`recipe.questUnlock`) until the corresponding
   * story beat or quest is acquired (`isQuestWeaponUnlocked()`). On dev mode (`this.dev`), all
   * Guild rank armor and story/quest weapon recipes are unlocked immediately for testing and previewing.
   * Why: Keeps secret keeper carvings, unowned Guild rank armor sets, and story/quest-tied weapons
   * hidden and uncraftable until earned in normal play, while exposing every armor and weapon in dev mode.
   * Benefits:
   * - Enforces one consistent unlock check across the crafting UI, `canMake()`, `fillRecipe()`, and `craftResult()`.
   * - Zero friction inspecting or testing all armor and weapon recipes on the dev server.
   *
   * @param {Object} recipe - Recipe entry from `RECIPES`.
   * @returns {boolean} True when the recipe is unlocked for the player.
   */
  knowsRecipe(recipe) {
    if (this.dev) return true;
    if (recipe.keeper && !this.encounters.restored.has(recipe.keeper)) return false;
    if (recipe.rankSet && !this.unlockedRankArmor.has(recipe.rankSet)) return false;
    if (recipe.questUnlock && !isQuestUnlocked(recipe.questUnlock, this, recipe.out)) return false;
    return true;
  }

  /**
   * Reports whether the player has unlocked a given enchantment/rune for inscribing.
   *
   * How: Always returns `true` for core/un-gated enchantments or in dev mode (`this.dev`); otherwise
   * evaluates `ENHANCEMENTS[id].questUnlock` against `isQuestUnlocked()`.
   * Why: Gates high-impact elemental and utility enchantments behind quests, guilds, dungeons, and boss clears.
   * Benefits:
   * - Keeps the Enhance panel and `enhance()` action synchronized on one unlock rule.
   *
   * @param {string} id - Enhancement id in `ENHANCEMENTS`.
   * @returns {boolean} True when the enchantment is unlocked.
   */
  knowsEnhancement(id) {
    const e = ENHANCEMENTS[id];
    if (!e) return false;
    if (this.dev || !e.questUnlock) return true;
    return isQuestUnlocked(e.questUnlock, this);
  }

  /**
   * Reports whether a registered weapon item should be shown in the Crafting -> Weapons catalogue.
   *
   * How: Returns `true` for all valid weapons on dev mode (`this.dev`); otherwise checks
   * `ITEMS[id]?.questUnlock` through `isQuestWeaponUnlocked(questUnlock, this, id)`.
   * Why: Story- and quest-tied weapons stay hidden until their quest is obtained in normal play,
   * while dev mode displays the entire arsenal in the crafting menu immediately.
   * Benefits:
   * - Prevents quest spoilers in production while making dev inspection effortless.
   *
   * @param {string} id - Weapon item id in `ITEMS`.
   * @returns {boolean} True when the weapon should appear in the Crafting -> Weapons menu.
   */
  knowsWeapon(id) {
    const def = ITEMS[id];
    if (!def) return false;
    if (this.dev) return true;
    if (def.questUnlock && !isQuestWeaponUnlocked(def.questUnlock, this, id)) return false;
    return true;
  }

  canMake(recipe, stations = this.stationsNear()) {
    if (!this.knowsRecipe(recipe)) return false;
    if (this.dev) return true;
    if (recipe.station && !stations.has(recipe.station)) return false;
    return Object.entries(ingredients(recipe)).every(([id, n]) => this.inv.has(id, n));
  }

  // Recipe book shortcut: lay the recipe's ingredients out in the grid if the inventory has them.
  // quiet: no messages when it cannot be done.
  fillRecipe(recipe, quiet = false) {
    if (!this.knowsRecipe(recipe)) return false;
    this.clearGrid();
    if (recipe.station && !this.stationsNear().has(recipe.station)) {
      if (!quiet) this.toast(`Stand near a ${recipe.station} to make this`);
      return false;
    }
    if (this.craftGrid.slots.some(Boolean)) return false;
    const need = ingredients(recipe);
    const missing = Object.entries(need).find(([id, n]) => !this.inv.has(id, n));
    if (missing) {
      if (!quiet) this.toast(`Not enough ${ITEMS[missing[0]].name}`);
      return false;
    }
    const held = this.held;
    layout(recipe).forEach((id, i) => {
      if (!id) return;
      // A tool or a piece of armour goes into the grid as it is, with its enchantment and wear, so
      // a recipe that upgrades it can carry them over (see upgradeCarry). The one in hand first.
      const slots = this.inv.slots;
      const at = stackSize(id) !== 1 ? -1 : slots[this.selected] === held && held?.id === id ? this.selected : slots.findLastIndex((s) => s?.id === id);
      if (at >= 0 && slots[at].n === 1) {
        this.craftGrid.slots[i] = slots[at];
        slots[at] = null;
        return;
      }
      this.inv.remove(id, 1);
      this.craftGrid.slots[i] = { id, n: 1 };
    });
    this.emit('inv');
    return true;
  }

  // What a tool made out of another one keeps of it (an iron pickaxe into a rimeglass one): its
  // enchantment, where that fits the new tool, and how worn it was, as the same share of the new
  // tool's uses. {} when nothing carries over. Upgrading once gave back a plain, unworn tool.
  upgradeCarry(recipe) {
    const out = ITEMS[recipe.out];
    if (!out?.uses || recipe.n !== 1) return {};
    const from = this.craftGrid.slots.find((s) => s && ITEMS[s.id]?.uses && (s.e || s.d != null));
    if (!from) return {};
    const carry = {}, uses = ITEMS[from.id].uses;
    if (from.e && fits(from.e, out)) carry.e = from.e;
    if (from.d != null && from.d < uses) carry.d = Math.max(1, Math.round((from.d / uses) * out.uses));
    return carry;
  }

  stationsNear() {
    const s = new Set();
    const px = Math.floor(this.player.x), pz = Math.floor(this.player.z);
    for (let z = pz - 3; z <= pz + 3; z++) {
      for (let x = px - 3; x <= px + 3; x++) {
        for (const o of this.objectsAt(x, z, this.player.y)) if (o.t === 'workbench' || o.t === 'campfire') s.add(o.t);
      }
    }
    return s;
  }

  // ---- eating and armor ----
  eatHeld() {
    const held = this.held, food = held && ITEMS[held.id].food;
    if (!food) {
      this.toast('Select some food in the hotbar first');
      return false;
    }
    if (!eat(this.player, food * this.mealScale, ITEMS[held.id].water)) {
      this.toast("You're full");
      return false;
    }
    this.inv.removeAt(this.selected, 1);
    this.toast(`Ate ${ITEMS[held.id].name}`);
    this.emit('eat', { id: held.id });
    this.emit('inv');
    return true;
  }

  // The inventory slot C would eat from: the held item if it is food, otherwise the food that
  // best fits how hungry you are (the biggest that is not wasted, else the smallest). -1 if none.
  foodSlot() {
    if (this.held && ITEMS[this.held.id].food) return this.selected;
    const missing = MAX_HUNGER - this.player.hunger;
    let best = -1, bestScore = -Infinity;
    this.inv.slots.forEach((s, i) => {
      const food = s && ITEMS[s.id].food;
      if (!food) return;
      const score = food <= missing ? food : -food;
      if (score > bestScore) {
        best = i;
        bestScore = score;
      }
    });
    return best;
  }

  // Eat from anywhere in the inventory (the C key and the Eat button).
  eatFood() {
    const i = this.foodSlot();
    if (i < 0) {
      this.toast('No food. Pick berries from bushes or apples from oak trees');
      return false;
    }
    const s = this.inv.slots[i];
    if (!eat(this.player, ITEMS[s.id].food * this.mealScale, ITEMS[s.id].water)) {
      this.toast("You're full");
      return false;
    }
    this.inv.removeAt(i, 1);
    this.toast(`Ate ${ITEMS[s.id].name}`);
    this.emit('eat', { id: s.id });
    this.emit('inv');
    return true;
  }

  // Put on the armor or bag in inventory slot i; whatever was worn there goes back into that slot.
  wear(i) {
    const s = this.inv.slots[i];
    const slot = s ? ARMOR_SLOTS.indexOf(ITEMS[s.id].armor) : -1;
    if (slot < 0) return false;
    const old = this.armor.slots[slot];
    this.inv.slots[i] = old;
    this.armor.slots[slot] = s;
    if (!this.bagStillFits()) {
      this.inv.slots[i] = s;
      this.armor.slots[slot] = old;
      this.toast('Empty the extra bag rows first');
      return false;
    }
    this.updateCapacity();
    this.clampVitals();
    this.law?.absolveAll('absolution_armor');
    this.toast(`Wearing ${ITEMS[s.id].name}`);
    this.record(ITEMS[s.id].bag ? 'wear:back' : 'wear:armor');
    this.emit('inv');
    return true;
  }

  /**
   * Quick-equips all available pieces of an armor set from the inventory into their armor slots.
   *
   * How: Resolves `SETS[setId]`, computes 1-for-1 slot swaps via `planSetEquip()`, swaps each
   * inventory piece with its target armor slot (leaving bags untouched), clamps vitals, and emits `'inv'`.
   * Why: Lets players switch between complete armor sets (e.g., Frostborn, Sunwalker, Emberforged)
   * in a single click from the Armor tab without dragging six separate pieces.
   * Benefits:
   * - Works safely even with a full inventory because every equipped piece frees its own pack slot.
   * - Preserves higher-rank or healthier already-worn pieces when duplicates exist in the pack.
   *
   * @param {string} setId - Set id key in `SETS`.
   * @returns {boolean} True if at least one piece was equipped.
   */
  equipSet(setId) {
    const set = SETS[setId];
    // on the dev server, any piece neither worn nor carried is handed over first, so a whole set
    // can be tried on in one click
    if (this.dev && set) {
      for (const id of set.pieces) {
        if (!this.armor.slots.some((s) => s?.id === id) && !this.inv.count(id)) this.give(id, 1, true);
      }
    }
    const { swaps } = planSetEquip(set, this.inv.slots, this.armor.slots);
    if (!swaps.length) return false;
    for (const { armorIndex, invIndex } of swaps) {
      [this.armor.slots[armorIndex], this.inv.slots[invIndex]] = [this.inv.slots[invIndex], this.armor.slots[armorIndex]];
    }
    this.clampVitals();
    this.law?.absolveAll('absolution_armor');
    this.toast(swaps.length === 1 ? `Wearing ${ITEMS[swaps[0].pieceId].name}` : `Equipped ${set.name} (${swaps.length} pieces)`);
    this.record('wear:armor');
    this.emit('inv');
    return true;
  }

  // Click a worn slot in the panel: put the held piece on, or take the worn one off.
  clickArmor(slot) {
    const c = this.cursor, worn = this.armor.slots[slot];
    if (c && ITEMS[c.id].armor !== ARMOR_SLOTS[slot]) return;
    this.armor.slots[slot] = c;
    if (!this.bagStillFits()) {
      this.armor.slots[slot] = worn;
      this.toast('Empty the extra bag rows first');
      return;
    }
    this.cursor = worn;
    this.updateCapacity();
    this.clampVitals();
    this.law?.absolveAll('absolution_armor');
    this.syncAutoGoals();
    this.story?.syncIntroSteps?.();
    this.emit('inv');
  }

  // Physical outfits have a separate perk slot and never replace protective armor.
  wearOutfit(i) {
    const piece = this.inv.slots[i];
    if (!piece || !ITEMS[piece.id]?.outfit) return false;
    this.inv.slots[i] = this.outfit;
    this.outfit = piece;
    this.wardrobe.add(piece.id);
    this.clampVitals();
    this.toast(`Wearing ${ITEMS[piece.id].name}`);
    this.emit('inv');
    return true;
  }

  clickOutfit() {
    if (this.cursor && !ITEMS[this.cursor.id]?.outfit) return false;
    [this.outfit, this.cursor] = [this.cursor, this.outfit];
    this.clampVitals();
    this.emit('inv');
    return true;
  }

  // Usable inventory slots: hotbar + base storage + whatever the worn bag adds.
  // A bag with no end shows every row in use and one empty row after them. The slot list is
  // lengthened to match, so every slot on show exists.
  get capacity() {
    const bag = this.armor.slots[ARMOR_SLOTS.indexOf('back')], slots = this.inv.slots;
    let cap = HOTBAR + BASE_STORAGE + (bag ? ITEMS[bag.id].bag : 0);
    if (cap === Infinity) cap = Math.max(HOTBAR + BASE_STORAGE + ENDLESS_ROWS * 9, Math.ceil((slots.findLastIndex(Boolean) + 1) / 9) * 9 + 9);
    while (slots.length < cap) slots.push(null);
    return cap;
  }

  get endlessBag() { return ITEMS[this.armor.slots[ARMOR_SLOTS.indexOf('back')]?.id]?.bag === Infinity; }

  // A bag can only come off (or be swapped for a smaller one) when the slots it adds are empty.
  bagStillFits() {
    const cap = this.capacity;
    return this.inv.slots.every((s, i) => i < cap || !s);
  }

  updateCapacity() { this.inv.limit = this.endlessBag ? Infinity : this.capacity; }

  // What everything worn adds up to for one property (def, warm, cool, speed): each piece's own,
  // whatever has been worked into it (including clothing enhancements), and set passives.
  gear(prop) {
    const armorTotal = this.armor.slots.reduce((sum, s) => sum + (s ? (ITEMS[s.id][prop] ?? 0) + (ENHANCEMENTS[s.e]?.[prop] ?? 0) : 0), 0);
    const outfitEnh = this.outfit?.e ? ENHANCEMENTS[this.outfit.e]?.[prop] ?? 0 : 0;
    return armorTotal + outfitEnh + (this.setPassive[prop] ?? 0);
  }

  // How many times as fast the character flies for what they wear (armor + clothing speed); on foot it doesn't count.
  get gearSpeed() { return 1 + this.gear('speed') + this.effectValue('speed'); }

  // How fast the character swims from clothing/runes.
  get swimSpeedScale() { return 1 + this.effectValue('swimSpeed') + (this.setPassive.swimSpeed ?? 0); }

  get defense() {
    return this.gear('def') + this.mod('armor') + this.effectValue('armorBonus');
  }

  // ---- water ----
  // fresh: only ponds count (sea water is salty)
  waterNear(fresh = false) { return !!this.nearestWater(fresh); }

  // The water tile right beside the player, the nearest first: { x, z }, or null.
  nearestWater(fresh = false) {
    const px = Math.floor(this.player.x), pz = Math.floor(this.player.z);
    let best = null, bestD = Infinity;
    for (let z = pz - 1; z <= pz + 1; z++) {
      for (let x = px - 1; x <= px + 1; x++) {
        const t = this.gen.tile(x, z), d = Math.hypot(x + 0.5 - this.player.x, z + 0.5 - this.player.z);
        if (t.water && !(fresh && t.salt) && d < bestD) {
          best = { x, z };
          bestD = d;
        }
      }
    }
    return best;
  }

  // Is this a water tile the can or the flask could be dipped into: at arm's length, and its
  // surface not far above or below. Unlike inReach, its bed need not be reachable.
  waterInReach(tx, tz) {
    const t = this.gen.tile(tx, tz);
    if (!t.water || Math.hypot(tx + 0.5 - this.player.x, tz + 0.5 - this.player.z) > REACH) return false;
    return Math.abs(t.h - this.player.y) <= 2;
  }

  /**
   * Finds the highest-capacity water flask or cask currently in the player's inventory.
   *
   * How: Scans all inventory slots for items with `def.flask` and picks the one with the largest
   * `drinks` capacity (falling back to `FLASK_DRINKS`), returning both its item ID and capacity.
   * Why: Supports 5 progressive flask tiers—including the magical infinite water cask—while keeping
   * the player's stored `player.flask` count unified across upgrades.
   * Benefits:
   * - Automatically uses the best flask the player carries without requiring manual equipping.
   * - Preserves backward compatibility with saves that only have `flask` or `player.flask`.
   *
   * @returns {{ id: string, drinks: number }|null} Best flask entry or `null` if none is carried.
   */
  bestFlask() {
    let best = null;
    for (const slot of this.inv.slots) {
      const def = slot && ITEMS[slot.id];
      if (!def?.flask) continue;
      const drinks = def.drinks ?? FLASK_DRINKS;
      if (!best || drinks > best.drinks) best = { id: slot.id, drinks };
    }
    return best;
  }

  /**
   * Returns the maximum drink capacity of the best flask in the player's inventory, or `0`.
   *
   * How: Delegates to `bestFlask()` and extracts its `drinks` capacity (`Infinity` for the cask).
   * Why: Centralizes capacity lookups for pond refilling, drinking, and HUD checks.
   * Benefits:
   * - Eliminates hardcoded `FLASK_DRINKS` assumptions across gameplay logic.
   *
   * @returns {number} Drink capacity (`0` if no flask is carried, `Infinity` for the infinite cask).
   */
  flaskCapacity() { return this.bestFlask()?.drinks ?? 0; }

  hasFlask() { return this.flaskCapacity() > 0; }

  // What the drink key would do right now: 'pond', 'flask' or null.
  drinkSource() {
    if (this.waterNear(true)) return 'pond';
    const cap = this.flaskCapacity();
    if (cap <= 0) return null;
    return cap === Infinity || this.player.flask > 0 ? 'flask' : null;
  }

  /**
   * Drinks water from a nearby pond or from the player's carried flask/infinite cask.
   *
   * How: Prefers an adjacent fresh-water pond (restoring full thirst and refilling finite flasks
   * up to `flaskCapacity()`). Away from water, drinks from the best carried flask: the Tier 5
   * infinite cask restores full thirst without consuming charges, while finite tiers decrement
   * `player.flask` and restore 5 thirst.
   * Why: Scales hydration convenience across all 5 flask tiers while rewarding the endgame magical
   * cask with bottomless, full-thirst replenishment.
   * Benefits:
   * - Emits `flaskItem` in the `drink` event so 3D and first-person animations render the active tier.
   * - Guards against stale `player.flask` values exceeding the current flask's capacity.
   *
   * @returns {boolean} `true` if a drink occurred, `false` otherwise.
   */
  drinkWater() {
    const p = this.player, source = this.drinkSource();
    const best = this.bestFlask();
    const cap = best?.drinks ?? 0;
    let filled = false;
    if (source === 'pond') {
      drink(p, MAX_THIRST);
      filled = cap > 0 && cap !== Infinity && p.flask < cap;
      if (filled) p.flask = cap;
      this.toast(filled ? 'You drink from the pond and fill your flask' : 'You drink from the pond');
    } else if (source === 'flask') {
      if (cap === Infinity) {
        drink(p, MAX_THIRST);
        this.toast('You drink from your infinite water cask (∞)');
      } else {
        p.flask = Math.max(0, Math.min(cap, p.flask) - 1);
        drink(p, 5);
        this.toast(`You drink from your flask (${p.flask} left)`);
      }
    } else {
      if (this.waterNear()) this.toast('Sea water is too salty to drink. Find a pond');
      else this.toast(this.hasFlask() ? 'Your flask is empty. Stand next to a pond to drink' : 'Stand next to a pond to drink');
      return false;
    }
    this.emit('drink', { source, filled, flaskItem: best?.id ?? 'flask', ...(source === 'pond' ? this.nearestWater(true) : null) });
    this.record('drink');
    this.emit('inv');
    return true;
  }

  // Nights are cold: out in the open you get hungry faster. A campfire nearby or a built floor
  // under your feet keeps you warm, and armor cuts the effect.
  updateStatus() {
    const p = this.player, px = Math.floor(p.x), pz = Math.floor(p.z);
    // the frozen wastes and the snowy peaks are cold at any hour
    const biome = this.gen.tile(px, pz).biome;
    const freezing = biome === 'winter' || biome === 'snow';
    if (!this.isNight && !freezing) return (this.status = 'ok');
    this.shelter = this.onBuildingSurface(px, pz) ? 'roof' : this.underRock ? 'rock' : null;
    if (this.shelter) return (this.status = 'sheltered');
    for (let z = pz - 5; z <= pz + 5; z++) {
      for (let x = px - 5; x <= px + 5; x++) if (this.anyStorey(x, z, (o) => o?.t === 'campfire', this.player.y)) return (this.status = 'warm');
    }
    return (this.status = 'cold');
  }

  // ---- the harsh regions ----
  // What the frozen and volcanic regions demand where the player stands, and whether they are covered.
  // need: pieces of the right gear required (1 at the edge, 3 in the heart). have: pieces worn.
  // short: how many are missing; each missing piece costs a heart every few seconds.
  exposure() {
    const p = this.player, px = Math.floor(p.x), pz = Math.floor(p.z);
    const t = this.gen.tile(px, pz);
    const kind = t.frost > 0 ? 'frost' : t.heat > 0 ? 'heat' : null;
    if (!kind) return { kind: null, need: 0, have: 0, short: 0, depth: 0 };
    const depth = kind === 'frost' ? t.frost : t.heat;
    let need = Math.min(3, 1 + Math.floor(depth * 3));
    // a fire or a floor underfoot beats the cold; only a submarine's hull beats the heat
    if (kind === 'frost' && (this.onBuildingSurface(px, pz) || this.underRock || this.nearCampfire(p.x, p.z, 5, false, p.y))) need = 0;
    if (kind === 'heat' && this.vehicle?.kind === 'submarine') need = 0;
    const prop = kind === 'frost' ? 'warm' : 'cool';
    const shieldKey = kind === 'frost' ? 'frostShield' : 'heatShield';
    const have = this.gear(prop) + this.effectValue(shieldKey);
    return { kind, need, have, short: Math.max(0, need - have), depth };
  }

  // Rock close overhead is a roof, as a built one is: out of the cold and the rain.
  get underRock() {
    const p = this.player;
    // a roof within a couple of tiles over the head: a tall arch or a cliff far above is open sky
    return !this.vehicle && ceilingAbove(this.gen.tile(Math.floor(p.x), Math.floor(p.z)), p.y) - p.y <= SHELTER_REACH;
  }

  /**
   * How: Checks a blueprint surface or the building block immediately below the player.
   * Why: Planks and masonry still insulate a shelter after switching to block placement.
   * Benefits: Ground-level rooms and suspended walkways follow the same shelter rule.
   * @param {number} x Tile X.
   * @param {number} z Tile Z.
   * @returns {boolean} Whether the tile underfoot is a built surface.
   */
  onBuildingSurface(x, z) {
    if (this.world.getFloor(x, z, this.playerLevel)) return true;
    const y = this.player.y;
    return this.gen.tile(x, z).put?.some(([, top, material]) => Math.abs(y - top) < 0.12 && isBuildingBlock(material)) ?? false;
  }

  get hungerRate() {
    return this.status === 'cold' ? 1 + COLD_HUNGER * (1 - Math.min(1, this.defense / MAX_DEFENSE)) : 1;
  }

  // ---- mining the ground ----
  // A block target (from the cursor): { x, z, y, face, ox, oz, oy }. x, z, y: the aimed block, by
  // its tile and the height of its bottom. face: 'top' | 'bottom' | 'side', the side of it the
  // cursor is on. ox, oz, oy: the empty block just outside that face.

  /**
   * How: Finds the cube containing the aimed height and clips it to the solid interval.
   * Why: Each natural cube and each crafted slab are mined independently.
   * Benefits: Side mining stays on the same grid as surface mining, including old half-height edits.
   * @param {object} block The aimed terrain face.
   * @returns {number[]} Lower and upper bounds of the aimed piece.
   */
  pieceAt(block) {
    const tile = this.gen.tile(block.x, block.z);
    const sample = block.face === 'top' ? block.y + BLOCK - 1e-6 : block.y + 1e-6;
    return terrainPiece(tile, sample);
  }

  // Can the player's arm get to the block between two heights on this tile? Yes when its nearest
  // point is within REACH of the eye: the same distance sideways, up and down.
  blockInReach(x, z, y0, y1) {
    const p = this.player, eye = p.y + PLAYER_EYE;
    const dx = p.x - Math.max(x, Math.min(p.x, x + 1)), dz = p.z - Math.max(z, Math.min(p.z, z + 1));
    const dy = eye - Math.max(y0, Math.min(eye, y1));
    return dx * dx + dy * dy + dz * dz <= REACH * REACH + 1e-9;
  }

  // In the air on foot, from a jump or a fall: a block can go under the feet (see feetBlock).
  get midJump() {
    return !this.vehicle && !this.swimming && !this.gliding && !this.soaring && !this.climbing && this.inAir;
  }

  // The block target under the player's feet: the top face of the ground below their middle. Laid
  // there in the middle of a jump, a block lifts the player one block (Minecraft's jump and place).
  feetBlock() {
    const p = this.player, x = Math.floor(p.x), z = Math.floor(p.z), y = this.underfoot;
    return { x, z, y: y - BLOCK, face: 'top', ox: x, oz: z, oy: y, feet: true };
  }

  // The solid blocks of a piece, bottom first: [[y, material], ...].
  blocksIn(x, z, y0, y1) {
    const tile = this.gen.tile(x, z);
    return rockBetween(columnOf(tile), y0, y1) > 0 ? [[y0, materialAt(this.seed, tile, x, y0, z)]] : [];
  }

  // Why the aimed piece cannot be mined, in words for the player; null when it can.
  mineProblem(block) {
    if (this.gen.twelveAt(block.x, block.z)) return 'This is the ground of a seal: it will not be dug';
    const { x, z } = block, [y0, y1] = this.pieceAt(block), t = this.gen.tile(x, z);
    // in Hesper's camp only what the player laid there can be taken up again
    if (this.gen.campAt(x, z) && y0 < (t.h0 ?? t.h) - 1e-6) return "Leave Hesper's camp be: the ground is hers";
    if (!this.blockInReach(x, z, y0, y1)) return 'Too far away: step closer';
    if (y1 <= BEDROCK) return 'This rock will not break';
    if (t.lava || t.ice) return 'The ground here cannot be worked';
    const blocks = this.blocksIn(x, z, Math.max(y0, BEDROCK), y1);
    if (!blocks.length) return 'Nothing to mine there';
    // the bed of the sea or a pond, or ground below the waterline beside one, can be dug: the water comes in (floodLevel)
    // taking the block things stand on: a chest or cabinet with things in it is not tipped out
    const holds = (o) => !!o?.items?.some(Boolean);
    if (!t.water && y1 >= t.h && y0 < t.h) {
      if (holds(this.world.get(x, z))) return 'Empty it first';
      for (let l = 1; l <= TOP_LEVEL; l++) if (holds(this.world.getAt(x, z, l))) return 'Empty it first';
    }
    // the same for the floor of a hollow or a ledge: the block under a seat
    for (const s of this.world.seatsAt(x, z)) {
      const base = seatY(s);
      if (y0 < base - 1e-6 && y1 >= base - 1e-6 && holds(this.world.getAt(x, z, s))) return 'Empty it first';
    }
    // the rock comes into the pack, and so does what stands on a floor that goes, so there has to be
    // room for all of it: a full pack once took the block and threw it away
    const fall = this.fallingItems(x, z, Math.max(y0, BEDROCK), y1);
    // the rock itself is given first, and takes its room (bedrock gives nothing)
    const rock = blocks.flatMap(([, m]) => (MATERIALS[m].item ? [[MATERIALS[m].item, 1]] : []));
    if (!this.fitsInPack([...rock, ...fall])) return 'Make room in your pack first';
    return null;
  }

  // The water that would pour into a dry tile whose surface is dug down to `next`: the highest water
  // beside it standing over the new floor, as { h, salt }, or null. A hollow dug under the ground
  // stays dry, since the ground over it holds the water back.
  floodLevel(x, z, t, next) {
    if (t.water || next.h >= t.h - 1e-6) return null;
    let best = null;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = this.gen.tile(x + dx, z + dz);
      if (n.water && !n.lava && n.h > next.h + 0.05 && (!best || n.h > best.h)) best = { h: n.h, salt: !!n.salt };
    }
    return best;
  }

  // Can water standing at `level` run into this tile: dry ground lying below that surface.
  floodable(x, z, t, level) {
    return !t.water && !t.lava && !t.ice && t.h < level - 0.05 && !this.gen.campAt(x, z) && !this.gen.twelveAt(x, z);
  }

  // Water that has come into a tile runs on into the dry ground beside it lying below its surface
  // (the next pit along), and on from there until the basin is full: no more than `cap` tiles. It
  // does not arrive at once: it reaches one tile further every FLOW_STEP, and each tile it reaches
  // fills from its floor up (tickFlows). `self`: the tile it starts from fills that way too.
  // Returns the tiles it will fill, [[x, z], ...], nearest first.
  spreadWater(x, z, level, salt, cap = FLOOD_SPREAD, self = false) {
    const seen = new Set([x + ',' + z]), queue = [[x, z, 0]], filled = [];
    for (let i = 0; i < queue.length && filled.length < cap; i++) {
      const [cx, cz, d] = queue[i];
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, nz = cz + dz, key = nx + ',' + nz;
        if (seen.has(key) || filled.length >= cap) continue;
        seen.add(key);
        if (!this.floodable(nx, nz, this.gen.tile(nx, nz), level)) continue;
        queue.push([nx, nz, d + 1]);
        filled.push([nx, nz, d + 1]);
      }
    }
    if (self) filled.unshift([x, z, 0]);
    for (const [fx, fz, d] of filled) this.flows.push({ x: fx, z: fz, level, salt, wait: d * FLOW_STEP, ground: null });
    return filled.map(([fx, fz]) => [fx, fz]);
  }

  // Water up to `level` over a tile, its ground left as it is. Returns what was stored for it.
  floodTile(x, z, level, salt) {
    const t = this.gen.tile(x, z);
    const ground = { ...columnOf(t), put: t.put, wet: true, flood: level, salt: salt || undefined };
    this.gen.setGround(x, z, ground);
    this.world.changed(x, z, true);
    return ground;
  }

  // Running water on its way: each tile, once it is reached, fills a step at a time up to its
  // level. A tile whose ground is changed under the water (dug, or built up) is left as it is.
  tickFlows(dt) {
    if (!this.flows.length) return;
    this.flows = this.flows.filter((f) => {
      if ((f.wait -= dt) > 0) return true;
      const t = this.gen.tile(f.x, f.z);
      if (f.ground ? this.gen.ground.get(f.x + ',' + f.z) !== f.ground : !this.floodable(f.x, f.z, t, f.level)) return false;
      const now = Math.min(f.level, (f.ground ? f.ground.flood : t.h) + RISE); // from its floor, then from the water in it
      f.ground = this.floodTile(f.x, f.z, now, f.salt);
      f.wait = RISE_STEP;
      return now < f.level - 1e-9;
    });
  }

  // The water still running, as the ground it will leave when it has all arrived: { "x,z": ground }.
  settledFlows() {
    const out = {};
    for (const f of this.flows) {
      const t = this.gen.tile(f.x, f.z);
      if (f.ground ? this.gen.ground.get(f.x + ',' + f.z) !== f.ground : !this.floodable(f.x, f.z, t, f.level)) continue;
      out[f.x + ',' + f.z] = { ...(f.ground ?? { ...columnOf(t), put: t.put, wet: true, salt: f.salt || undefined }), flood: f.level };
    }
    return out;
  }

  // All running water arrives at once.
  settleFlows() {
    for (const [key, ground] of Object.entries(this.settledFlows())) {
      const [x, z] = key.split(',').map(Number);
      this.gen.setGround(x, z, ground);
      this.world.changed(x, z, true);
    }
    this.flows = [];
  }

  // The changed ground as it is saved: water still running is saved as already arrived, so a world
  // closed mid-flow does not keep half-filled pits.
  groundToSave() {
    const ground = Object.fromEntries(this.gen.ground);
    return this.flows.length ? Object.assign(ground, this.settledFlows()) : ground;
  }

  // How high a bucket of water poured into this dry tile would stand: the lowest rim of the hollow
  // it lies in, found by letting the water rise and spread one lowest tile at a time. Null when it
  // would run off: over flat or falling ground, into other water, or through more than POUR_SPREAD tiles.
  pourLevel(x, z) {
    const start = this.gen.tile(x, z);
    if (start.water || start.lava || start.ice) return null;
    const seen = new Set([x + ',' + z]), edge = [];
    let top = start.h, size = 1;
    const look = (cx, cz) => {
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, nz = cz + dz, key = nx + ',' + nz;
        if (seen.has(key)) continue;
        seen.add(key);
        edge.push({ x: nx, z: nz, t: this.gen.tile(nx, nz) });
      }
    };
    look(x, z);
    while (edge.length) {
      let at = 0;
      for (let i = 1; i < edge.length; i++) if (edge[i].t.h < edge[at].t.h) at = i;
      const { x: nx, z: nz, t } = edge.splice(at, 1)[0];
      // the lowest way out stands above everything the water holds: it fills up to there
      if (t.h > top + 0.05) return t.water && !t.lava ? null : t.h;
      if (t.water || t.lava || t.ice || this.gen.campAt(nx, nz) || this.gen.twelveAt(nx, nz)) return null;
      if (++size > POUR_SPREAD) return null;
      top = Math.max(top, t.h);
      look(nx, nz);
    }
    return null;
  }

  // What comes down when the rock between two heights of this tile is taken: the pieces built on
  // every floor of it that goes, [[item, n], ...].
  fallingItems(x, z, y0, y1) {
    const w = this.world, t = this.gen.tile(x, z);
    const levels = [];
    for (let l = 0; l <= TOP_LEVEL; l++) levels.push(l);
    levels.push(...w.seatsAt(x, z));
    if (!levels.some((l) => w.getAt(x, z, l) || w.getFloor(x, z, l) || w.getRoof(x, z, l))) return [];
    const col = columnOf(t), next = mine(col, y0, y1), after = surfaces({ ...t, ...next });
    const gone = (l) => (isSeat(l) ? !after.some((f) => Math.abs(f - seatY(l)) < 0.05) : next.h !== col.h);
    const out = [];
    for (const l of levels) {
      if (!gone(l)) continue;
      const roof = w.getRoof(x, z, l), obj = w.getAt(x, z, l), floor = w.getFloor(x, z, l);
      if (roof) out.push([roofItem(roof), 1]);
      if (obj && OBJECTS[obj.t].item) out.push([OBJECTS[obj.t].item, 1]);
      else if (obj?.placed && OBJECTS[obj.t].drops) out.push(['stick', 1]);
      if (floor) out.push([floor, 1]);
    }
    return out;
  }

  // Gathering, or taking a piece down, into a pack that cannot hold what it gives: say so and refuse,
  // rather than take it and throw away what does not fit. items: [[item, n], ...]. True when refused.
  noRoomFor(items) {
    if (!items.length || this.fitsInPack(items)) return false;
    this.toast('Make room in your pack first');
    return true;
  }

  // Would all of these go into the pack?
  fitsInPack(items) {
    if (this.endlessBag) return true;
    const sim = new Inventory(0, this.inv.slots.slice(0, this.inv.limit).map((s) => (s ? { ...s } : null)));
    sim.limit = this.inv.limit;
    return items.every(([id, n]) => sim.add(id, n) === 0);
  }

  // As in Minecraft, breaking only adds up while you keep at it: turning to another piece, or
  // stopping for BREAK_FORGET s, lets the cracks close again.
  struck(key) {
    if (this.striking && this.striking.key !== key) this.damage.delete(this.striking.key);
    this.striking = { key, idle: 0 };
  }

  forgetBreaking(dt) {
    if (this.mining && (this.mining.idle = (this.mining.idle ?? 0) + dt) > BREAK_FORGET) this.mining = null;
    if (this.striking && (this.striking.idle += dt) > BREAK_FORGET) {
      this.damage.delete(this.striking.key);
      this.striking = null;
    }
  }

  // How far the aimed piece of ground, or the thing on a tile's storey, has been broken: 0..1,
  // or null when no blow has landed on it. The cracks drawn on it follow this.
  breakProgress(block, tx, tz, level = 0) {
    if (block) {
      const m = this.mining;
      if (!m?.total) return null;
      const lo = Math.max(this.pieceAt(block)[0], BEDROCK);
      return m.key.startsWith(block.x + ',' + block.z + ',' + lo + ',') ? 1 - m.left / m.total : null;
    }
    if (typeof level !== 'number') return null;
    const hp = this.damage.get(tx + ',' + tz + (level ? ',' + level : ''));
    const obj = hp === undefined ? null : this.world.getAt(tx, tz, level);
    const max = obj ? OBJECTS[obj.t]?.hp ?? 1 : 0;
    return max ? Math.max(0, Math.min(1, 1 - hp / max)) : null;
  }

  // One blow at the aimed piece. Returns true when it breaks. Whatever is in the hand will do;
  // the right tool takes fewer blows.
  mineBlock(block) {
    const problem = this.mineProblem(block);
    if (problem) return this.toast(problem), false;
    const { x, z } = block, [y0, y1] = this.pieceAt(block), lo = Math.max(y0, BEDROCK);
    const def = this.held ? ITEMS[this.held.id] : null, blocks = this.blocksIn(x, z, lo, y1);
    // the same piece with the same thing in hand: a change of tool starts the count again
    const mineBonus = this.effectValue('minePower');
    const key = x + ',' + z + ',' + lo + ',' + (this.held?.id ?? '') + ',' + mineBonus;
    if (this.mining?.key !== key) {
      const hits = Math.max(...blocks.map(([, m]) => hitsFor(m, def)));
      const total = Math.max(1, hits - mineBonus);
      this.mining = { key, left: total, total };
    }
    this.mining.idle = 0;
    this.mining.left--;
    const done = this.mining.left <= 0, hardest = blocks[blocks.length - 1][1];
    this.emit('swing', { x, z });
    this.emit('hit', { x, z, object: MATERIALS[hardest].tool === 'shovel' ? 'dirt' : 'boulder', destroyed: done });
    if (def?.tool && blocks.some(([, m]) => MATERIALS[m].tool === def.tool)) this.wearTool();
    if (!done) return false;
    this.mining = null;
    const t = this.gen.tile(x, z), col = columnOf(t), next = mine(col, lo, y1);
    for (const [, m] of blocks) this.give(MATERIALS[m].item, 1);
    const edit = { ...next, put: cutPut(t.put, lo, y1) };
    const flood = this.floodLevel(x, z, t, next);
    if (t.water) edit.wet = true;
    // the water comes in low and rises to the surface beside it (tickFlows)
    else if (flood) Object.assign(edit, { wet: true, flood: Math.min(flood.h, next.h + RISE), salt: flood.salt || undefined });
    this.shatteredGround.delete(x + ',' + z);
    this.gen.setGround(x, z, edit);
    if (flood) this.toast('Water pours in');
    if (flood && edit.flood < flood.h) this.flows.push({ x, z, level: flood.h, salt: flood.salt, wait: RISE_STEP, ground: edit });
    // the water runs on into any dug-out ground beside it that lies lower
    if (flood || t.water) this.spreadWater(x, z, flood ? flood.h : t.h, flood ? flood.salt : t.salt);
    if (next.h !== col.h) this.unseat(x, z);
    this.dropSeats(x, z);
    this.dropTorches(x, z, lo, y1);
    this.world.changed(x, z, true);
    this.record('dig');
    return true;
  }

  // The ground a tile's things stood on has gone: they come down as what they were made from.
  unseat(x, z) {
    for (let l = TOP_LEVEL; l >= 0; l--) this.unseatLevel(x, z, l);
  }

  // One level of a tile has lost its floor: what was built on it comes down as what it was made from.
  unseatLevel(x, z, l) {
    const w = this.world, bed = this.player.bed;
    if (bed && bed.x === x && bed.z === z && (bed.l ?? 0) === l) this.player.bed = null;
    const roof = w.getRoof(x, z, l), obj = w.getAt(x, z, l), floor = w.getFloor(x, z, l);
    if (roof) {
      w.setRoof(x, z, null, l);
      this.give(roofItem(roof), 1);
    }
    if (obj) {
      const od = OBJECTS[obj.t];
      w.removeAt(x, z, l, this.day, obj.regrow ?? od.regrow);
      if (obj.t === 'lostbag') this.player.lost = null;
      if (od.item) this.give(od.item, 1);
      else if (od.drops) this.giveDrops(od.drops);
    }
    if (floor) {
      w.setFloor(x, z, null, l);
      this.give(floor, 1);
    }
  }

  // The seats of a tile whose floor has been mined away or buried come down too.
  dropSeats(x, z) {
    const floors = surfaces(this.gen.tile(x, z));
    for (const l of this.world.seatsAt(x, z)) {
      if (!floors.some((f) => Math.abs(f - seatY(l)) < 0.05)) this.unseatLevel(x, z, l);
    }
  }

  // Does a left click on this target work the ground, rather than what stands on the tile? Yes
  // for any block that is not the one the tile's things stand on; for that one, only when the
  // tile is bare on every storey and no hoe is in hand. On water only the rock over it is ground:
  // a click on the bed is for what grows there.
  minesGround(block) {
    if (!block || typeof block.x !== 'number') return false;
    const { x, z } = block, t = this.gen.tile(x, z), w = this.world;
    const level = this.levelAt(x, z);
    if (typeof level === 'number' && level > 0) return false;
    if (level === null) return true; // out of reach: it is a mining swing, and says so
    // on water: the rock over it, and the bed itself where nothing grows on it
    if (t.water) return block.y >= t.h || (block.y < t.bed && !w.get(x, z));
    // the block the floor of this level is made of is the one things stand on
    const base = levelBase(t, level);
    if (this.pieceAt(block)[1] < base - 1e-6 || block.y >= base - 1e-6) return true;
    if (ITEMS[this.held?.id]?.tool === 'hoe') return false;
    if (w.getAt(x, z, level) || w.getFloor(x, z, level) || w.getRoof(x, z, level)) return false;
    if (level === 0) for (let l = 1; l <= TOP_LEVEL; l++) if (w.cell(x, z, l)) return false;
    return true;
  }

  // ---- torches set down ----
  // Where a torch aimed at this block target would go: { x, z, y, wall }, or null when it is aimed
  // at an underside. On a floor it stands; against a wall it hangs, over the floor of the open
  // block beside that wall (the nearest floor within two tiles below, else the aimed height).
  torchSpot(block) {
    if (!block || typeof block !== 'object' || block.face === 'bottom') return null;
    const x = block.ox, z = block.oz;
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    if (block.face === 'top') return { x, z, y: block.oy, wall: null };
    const dx = block.x - x, dz = block.z - z, floor = surfaceBelow(this.gen.tile(x, z), block.oy + BLOCK);
    return { x, z, y: floor >= block.oy - 2 ? floor : block.oy, wall: dx > 0 ? 0 : dz > 0 ? 1 : dx < 0 ? 2 : 3 };
  }

  // Why a torch cannot be set where it is aimed; null when it can.
  torchProblem(block) {
    const s = this.torchSpot(block);
    if (!s) return 'A torch needs a floor or a wall';
    const t = this.gen.tile(s.x, s.z);
    if (!this.blockInReach(s.x, s.z, s.y, s.y + PLAYER_HEIGHT)) return 'Too far away: step closer';
    if (t.water && s.y <= t.h) return 'It cannot stand on water';
    if (rockBetween(columnOf(t), s.y, s.y + BLOCK) > 0) return 'Something is already there';
    if (this.world.torchAt(s.x, s.z, s.y)) return 'A torch is already there';
    return null;
  }

  // Set the held torch down where it is aimed.
  placeTorch(block) {
    if (this.held?.id !== 'torch') return false;
    const problem = this.torchProblem(block);
    if (problem) return this.toast(problem), false;
    const s = this.torchSpot(block);
    this.inv.removeAt(this.selected, 1);
    this.world.setTorch(s.x, s.z, s.y, { wall: s.wall });
    this.emit('inv');
    return true;
  }

  // The torch a click on this block target means: one standing on the aimed floor, or hanging on
  // the aimed wall. { x, z, y } or null.
  torchUnder(block) {
    const s = block && this.torchSpot(block);
    return s && this.world.torchAt(s.x, s.z, s.y) ? { x: s.x, z: s.z, y: s.y } : null;
  }

  takeTorch(x, z, y) {
    if (!this.world.torchAt(x, z, y)) return false;
    this.world.setTorch(x, z, y, null);
    this.give('torch', 1);
    return true;
  }

  // Rock between two heights on a tile has gone, or been laid (`filled`): torches standing on it,
  // hanging from it, or now buried in it, fall as items.
  dropTorches(x, z, y0, y1, filled = false) {
    const fall = (tx, tz, hit) => {
      for (const t of this.world.torchesIn(Math.floor(tx / 16), Math.floor(tz / 16))) {
        if (t.x === tx && t.z === tz && hit(t)) this.takeTorch(t.x, t.z, t.y);
      }
    };
    // buried: its own space is where the block went
    if (filled) return void fall(x, z, (t) => t.y < y1 && t.y + PLAYER_HEIGHT > y0);
    // its floor is gone
    fall(x, z, (t) => t.y > y0 && t.y - BLOCK < y1);
    // its wall is gone: hanging in a tile beside this one, on the side that faces it
    [[-1, 0], [0, -1], [1, 0], [0, 1]].forEach(([dx, dz], wall) => {
      // it is fixed at head height: a tile above its floor, half a tile tall
      fall(x + dx, z + dz, (t) => t.wall === wall && t.y + 1 < y1 && t.y + PLAYER_HEIGHT > y0);
    });
  }

  // ---- laying blocks ----
  // Why the held earth or stone cannot be laid against the aimed face; null when it can (and
  // when nothing that can be laid is in the hand).
  placeBlockProblem(block) {
    if (!PLACEABLE[this.held?.id]) return null;
    const { ox: x, oz: z, oy: y } = block, t = this.gen.tile(x, z), p = this.player, w = this.world;
    const top = y + blockHeight(this.held.id);
    if (this.gen.twelveAt(x, z)) return 'This is the ground of a seal: nothing is built on it';
    if (!this.blockInReach(x, z, y, top)) return 'Too far away: step closer';
    if (top > BUILD_TOP) return 'That is as high as the ground can be built';
    if ((t.water && !t.flooded) || t.lava || t.ice) return 'It cannot stand on water';
    if (y < BEDROCK || rockBetween(columnOf(t), y, top) > 0) return 'Something is already there';
    if (touchesTile(p.x, p.z, x, z, PLAYER_RADIUS) && y < p.y + PLAYER_HEIGHT && top > p.y) return 'You are standing there';
    // what stands on the tile: nothing goes through a storey with something in it, and a block on
    // the surface itself would lift every storey. Natural replaceable clutter (tallgrass, stick,
    // pebble) clears automatically like Minecraft replaceable plants.
    const replaceableAt = (obj) => !!obj && !obj.placed && isReplaceableMaterial(obj.t);
    for (let l = 0; l <= TOP_LEVEL; l++) {
      const base = t.h + l * STOREY;
      if (y !== t.h && (top <= base || y >= base + STOREY)) continue;
      if (l) {
        if (w.cell(x, z, l)) return 'Clear the tile first';
      } else {
        const obj = w.get(x, z);
        if ((obj && !replaceableAt(obj)) || w.getFloor(x, z) || w.getRoof(x, z)) return 'Clear the tile first';
      }
    }
    // nor over a floor of rock with things built on it
    for (const s of w.seatsAt(x, z)) {
      const base = seatY(s);
      if (top > base + 1e-6 && y < base + STOREY - 1e-6) {
        const seatObj = w.getAt(x, z, s);
        if ((seatObj && !replaceableAt(seatObj)) || w.getFloor(x, z, s) || w.getRoof(x, z, s)) return 'Clear the tile first';
      }
    }
    // creatures and animals stand on the surface, about as tall as the player
    const onTile = (c) => Math.floor(c.x) === x && Math.floor(c.z) === z;
    if (y < t.h + PLAYER_HEIGHT && top > t.h && (this.enemies.some(onTile) || this.wildlife.list.some(onTile))) return 'Something is in the way';
    return null;
  }

  // Lay one block of the held earth or stone against the aimed face.
  placeBlock(block) {
    const material = PLACEABLE[this.held?.id];
    if (!material) return false;
    const problem = this.placeBlockProblem(block);
    if (problem) return this.toast(problem), false;
    const { ox: x, oz: z, oy: y } = block, t = this.gen.tile(x, z);
    const top = y + blockHeight(this.held.id);
    // Minecraft replaceable clutter dynamic: clear natural tallgrass/sticks/pebbles on the target span.
    const groundObj = this.world.get(x, z);
    if (groundObj && !groundObj.placed && isReplaceableMaterial(groundObj.t) && (y === t.h || (top > t.h && y < t.h + STOREY))) {
      this.world.remove(x, z);
    }
    for (const s of this.world.seatsAt(x, z)) {
      const base = seatY(s);
      const seatObj = this.world.getAt(x, z, s);
      if (seatObj && !seatObj.placed && isReplaceableMaterial(seatObj.t) && top > base + 1e-6 && y < base + STOREY - 1e-6) {
        this.world.removeAt(x, z, s);
      }
    }
    this.inv.removeAt(this.selected, 1);
    const edit = { ...place(columnOf(t), y, top), put: addPut(t.put, y, top, material) };
    // a flooded hole filled back up to its water is dry ground again
    if (t.flooded && edit.h < t.h - 1e-6) Object.assign(edit, { wet: true, flood: t.h, salt: t.salt || undefined });
    this.shatteredGround.delete(x + ',' + z);
    this.gen.setGround(x, z, edit);
    this.dropSeats(x, z);
    this.dropTorches(x, z, y, top, true);
    this.world.changed(x, z, true);
    this.emit('hit', { x, z, object: material === 'earth' ? 'dirt' : 'boulder', destroyed: false });
    if (isBuildingBlock(material)) this.record('place:floor');
    this.emit('inv');
    return true;
  }

  // ---- left click: use tool / harvest ----
  // aimLevel: a storey overhead that the cursor points at and the arm reaches (a tower's upper wall
  // from the ground); otherwise the level the player works on.
  primary(tx, tz, block = null, aimLevel = null) {
    // a torch set down there is taken back before anything is mined
    const level = aimLevel ?? this.levelAt(tx, tz) ?? 0, upstairs = typeof level === 'number' && level > 0;
    const lv = isSeat(level) ? { level } : {}; // a swing on a seat says which, so the sparks fly at its height
    const lit = upstairs ? null : this.torchUnder(block);
    if (lit) return void this.takeTorch(lit.x, lit.z, lit.y);
    if (this.minesGround(block)) return void this.mineBlock(block);
    if (upstairs) return void this.primaryUpper(tx, tz, level);
    const w = this.world;
    const def = this.held ? ITEMS[this.held.id] : null;
    const obj = w.getAt(tx, tz, level);
    if (obj?.fixed) return void this.toast(OBJECTS[obj.t]?.dungeon || this.gen.dungeonAt(tx, tz) ? 'The ancient dungeon stone cannot be broken' : obj.t === 'seal_stone' || obj.t === 'standing_stone' ? 'The stone will not move' : "That is Hesper's. Leave it be");
    if (this.gen.dungeonAt(tx, tz) && !obj) return void this.toast('The ancient dungeon hall cannot be dismantled');
    const tile = this.gen.tile(tx, tz);
    this.emit('swing', { x: tx, z: tz });

    const roof = w.getRoof(tx, tz, level);
    if (roof && (def?.roof || (!obj && !def))) {
      if (this.noRoomFor([[roofItem(roof), 1]])) return;
      this.castleStruck(tx, tz, level, 'roof', roof, true);
      w.setRoof(tx, tz, null, level);
      this.playerRoofs.delete(`${tx},${tz},${level}`);
      this.give(roofItem(roof), 1);
      return;
    }
    if (!obj) {
      const floor = w.getFloor(tx, tz, level);
      if (floor) {
        if (this.noRoomFor([[floor, 1]])) return;
        this.castleStruck(tx, tz, level, 'floor', floor, true);
        w.setFloor(tx, tz, null, level);
        this.playerFloors.delete(`${tx},${tz},${level}`);
        this.emit('hit', { x: tx, z: tz, object: floor, destroyed: true, ...lv });
        this.give(floor, 1);
        return;
      }
      if (def?.tool === 'hoe') {
        if (tile.water || tile.shore || tile.biome === 'sand') this.toast("Can't till here");
        else if (isSeat(level) && materialAt(this.seed, tile, tx, seatY(level) - BLOCK, tz) !== 'earth') this.toast('Lay earth here first: stone cannot be tilled');
        else {
          w.setAt(tx, tz, level, { t: 'soil', wet: false, crop: -1, placed: true });
          this.wearTool();
          if (def.aoe) this.sweepRelicTool(tx, tz, level, def, 'till');
        }
      }
      return;
    }

    const od = OBJECTS[obj.t];
    if (!od) return;
    if (obj.t === 'soil') {
      const species = obj.species ?? 'wheat';
      if (obj.crop >= cropFor(obj).days) {
        const harvest = [[species, rand(1, 2)], [cropFor(obj).seed, rand(1, 2)]];
        if (this.noRoomFor(harvest)) return; // the crop stays ripe in the field
        w.setAt(tx, tz, level, { ...obj, crop: -1 });
        this.emit('hit', { x: tx, z: tz, object: 'soil', destroyed: false, ...lv });
        for (const [id, n] of harvest) this.give(id, n);
        if (def?.tool === 'hoe' && def.aoe) this.sweepRelicTool(tx, tz, level, def, 'harvest');
      } else if (obj.crop >= 0) this.toast('Not ready yet');
      else if (def?.tool === 'hoe') {
        w.removeAt(tx, tz, level);
        this.wearTool();
        this.emit('hit', { x: tx, z: tz, object: 'soil', destroyed: true, ...lv });
      }
      return;
    }

    // A berry bush is gathered by hand, but an axe clears it as a building obstacle.
    if (od.pick && !(obj.t === 'bush' && def?.tool === 'axe')) {
      const picked = this.rollDrops(od.drops ?? []);
      if (this.noRoomFor(picked)) return;
      if (od.becomes) w.setAt(tx, tz, level, { t: od.becomes, since: this.day, regrow: od.regrow });
      else w.removeAt(tx, tz, level, this.day, od.regrow);
      this.emit('hit', { x: tx, z: tz, object: obj.t, destroyed: !od.becomes, ...lv });
      for (const [id, n] of picked) this.give(id, n);
      if (def?.tool === 'hoe' && def.aoe) this.sweepRelicTool(tx, tz, level, def, 'harvest');
      return;
    }

    if (!od.hp) return;
    let power = 1, wears = false; // the tool wears only once the blow really lands (see below)
    const isAttackWeapon = !!(def?.weapon || def?.ranged || def?.magic);
    if (od.tool) {
      if (def?.tool === od.tool) {
        if (od.minPower && def.power < od.minPower) {
          const need = od.minPower >= 4 ? 'a gold or rimeglass pickaxe' : od.minPower === 3 ? 'an iron or silver pickaxe' : 'a copper pickaxe';
          this.toast(`This needs ${need} or better`);
          return;
        }
        power = def.power + this.effectValue('minePower');
        wears = true;
      } else if (!obj.fixed && isAttackWeapon) {
        // Attacks break any structure (village, castle, wild, craftable, or player-built) without needing a tool
        power = Math.max(1, (def.weapon ?? def.ranged ?? 4) * 0.45);
        wears = true;
      } else {
        this.toast(od.tool === 'axe' ? 'You need an axe' : 'You need a pickaxe');
        return;
      }
    } else if (!obj.fixed && isAttackWeapon) {
      power = Math.max(1, (def.weapon ?? def.ranged ?? 4) * 0.45);
      wears = true;
    }
    if (obj.t === 'lostbag' && obj.items?.some(Boolean)) return void this.takePack(tx, tz, level); // its button reads Take
    if (keepsLeftovers(obj) && obj.items.some(Boolean)) return void this.takeLeftovers(tx, tz, level); // so is a chest's
    if ((obj.t === 'chest' || obj.t === 'cabinet') && obj.items?.some(Boolean)) {
      this.toast(obj.t === 'chest' ? 'Empty the chest first' : 'Open it with F and take your things first');
      return;
    }
    const key = tx + ',' + tz + (level ? ',' + level : '');
    const hp = (this.damage.get(key) ?? od.hp) - power;
    // The last blow, with a tool or a weapon: what it gives has to fit in the pack, or the tree, rock
    // or piece stays standing as it was before this blow (a full pack once took the drop and threw
    // away what did not fit).
    const loot = hp > 0 ? null : od.item ? [[od.item, 1]] : od.drops ? this.rollDrops(od.drops) : [];
    if (loot && this.noRoomFor(loot)) return; // refused: no blow landed, so the tool does not wear
    if (wears) this.wearTool();
    this.emit('hit', { x: tx, z: tz, object: obj.t, destroyed: hp <= 0, ...lv });
    this.castleStruck(tx, tz, level, 'obj', obj.t, hp <= 0);
    if (hp > 0) {
      this.damage.set(key, hp);
      this.struck(key);
      return;
    }
    this.damage.delete(key);
    const bed = this.player.bed;
    if (obj.t === 'bed' && bed && bed.x === tx && bed.z === tz && (bed.l ?? 0) === level) this.player.bed = null;
    w.removeAt(tx, tz, level, this.day, obj.regrow ?? od.regrow);
    if (obj.t === 'lostbag') this.player.lost = null;
    for (const [id, n] of loot) this.give(id, n);
    if (def?.aoe && (def.tool === 'pickaxe' || def.tool === 'axe') && od.tool === def.tool) {
      this.sweepRelicTool(tx, tz, level, def, def.tool);
    }
  }

  /**
   * Executes the multi-tile AoE burst of a craftable OP Relic Tool (`vein_breaker`, `world_feller`, `harvest_scythe`).
   *
   * How: Iterates over neighboring tiles within `def.aoe` around `(tx, tz)` on `level` (skipping the center
   * tile and any fixed/settled landmarks) and performs the matching bulk action:
   * - `'till'`: tills valid neighboring grass tiles into farm soil.
   * - `'harvest'`: harvests mature crops and gathers pickable plants/bushes in the sweep.
   * - `'pickaxe'` / `'axe'`: shatters matching mineable rocks/ores or chops surrounding trees/bushes in one stroke.
   * Why: Makes endgame/midgame crafted Relic Tools genuinely exciting and time-saving without bypassing
   * world protections (`fixed` seal stones, Hesper's camp, or castle structures).
   * Benefits:
   * - Turns tedious mining, logging, and harvesting into fast, satisfying AoE sweeps.
   * - Reuses existing drop tables, hit events, and world regeneration timers cleanly.
   *
   * @param {number} tx - Center tile X coordinate.
   * @param {number} tz - Center tile Z coordinate.
   * @param {number|string} level - Surface storey or rock seat level.
   * @param {Object} def - Item definition of the held Relic Tool.
   * @param {'till'|'harvest'|'pickaxe'|'axe'} mode - Bulk operation mode.
   * @returns {number} Number of extra neighboring tiles affected.
   */
  sweepRelicTool(tx, tz, level, def, mode) {
    const r = def?.aoe ?? 0;
    if (r < 1) return 0;
    const w = this.world, lv = isSeat(level) ? { level } : {};
    let affected = 0, full = 0; // full: tiles left as they were, their drop having no room in the pack
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (!dx && !dz) continue;
        const x = tx + dx, z = tz + dz;
        const t = this.gen.tile(x, z);
        const obj = w.getAt(x, z, level);
        if (obj?.fixed) continue;
        if (mode === 'till') {
          if (obj || w.getFloor(x, z, level) || t.water || t.shore || t.biome === 'sand' || t.settled) continue;
          if (isSeat(level) && materialAt(this.seed, t, x, seatY(level) - BLOCK, z) !== 'earth') continue;
          w.setAt(x, z, level, { t: 'soil', wet: false, crop: -1, placed: true });
          affected++;
          continue;
        }
        if (!obj) continue;
        const od = OBJECTS[obj.t];
        if (!od) continue;
        if (mode === 'harvest') {
          if (obj.t === 'soil' && obj.crop >= cropFor(obj).days) {
            const harvest = [[obj.species ?? 'wheat', rand(1, 2)], [cropFor(obj).seed, rand(1, 2)]];
            if (!this.fitsInPack(harvest)) { full++; continue; }
            w.setAt(x, z, level, { ...obj, crop: -1 });
            this.emit('hit', { x, z, object: 'soil', destroyed: false, ...lv });
            for (const [id, n] of harvest) this.give(id, n);
            affected++;
          } else if (od.pick) {
            const picked = this.rollDrops(od.drops ?? []);
            if (!this.fitsInPack(picked)) { full++; continue; }
            if (od.becomes) w.setAt(x, z, level, { t: od.becomes, since: this.day, regrow: od.regrow });
            else w.removeAt(x, z, level, this.day, od.regrow);
            this.emit('hit', { x, z, object: obj.t, destroyed: !od.becomes, ...lv });
            for (const [id, n] of picked) this.give(id, n);
            affected++;
          }
          continue;
        }
        if ((mode === 'pickaxe' || mode === 'axe') && !obj.placed) {
          const matchesTool = od.tool === mode || (mode === 'axe' && obj.t === 'bush');
          if (!matchesTool || (od.minPower && def.power < od.minPower)) continue;
          const loot = od.item ? [[od.item, 1]] : od.drops ? this.rollDrops(od.drops) : [];
          if (!this.fitsInPack(loot)) { full++; continue; }
          this.damage.delete(x + ',' + z + (level ? ',' + level : ''));
          w.removeAt(x, z, level, this.day, obj.regrow ?? od.regrow);
          this.emit('hit', { x, z, object: obj.t, destroyed: true, ...lv });
          for (const [id, n] of loot) this.give(id, n);
          affected++;
        }
      }
    }
    if (full) this.toast(`Your pack is full: ${full === 1 ? 'one was' : full + ' were'} left as they were`);
    return affected;
  }

  // Take apart what is on an upper storey: the roof (with a roof in hand or empty hands), then
  // whatever stands there, then the floor. Each piece comes back as the item it was built from.
  primaryUpper(tx, tz, level) {
    const def = this.held ? ITEMS[this.held.id] : null, w = this.world;
    this.emit('swing', { x: tx, z: tz });
    const obj = w.getAt(tx, tz, level), roof = w.getRoof(tx, tz, level), floor = w.getFloor(tx, tz, level);
    if (roof && (def?.roof || (!obj && !def))) {
      if (this.noRoomFor([[roofItem(roof), 1]])) return;
      this.castleStruck(tx, tz, level, 'roof', roof, true);
      w.setRoof(tx, tz, null, level);
      this.playerRoofs.delete(`${tx},${tz},${level}`);
      this.give(roofItem(roof), 1);
      return;
    }
    if (obj) {
      const od = OBJECTS[obj.t];
      if (obj.items?.some(Boolean)) return void this.toast('Empty it first');
      const key = tx + ',' + tz + ',' + level;
      const hp = (this.damage.get(key) ?? od.hp ?? 1) - 1;
      if (hp <= 0 && od.item && this.noRoomFor([[od.item, 1]])) return;
      this.emit('hit', { x: tx, z: tz, object: obj.t, destroyed: hp <= 0, level });
      this.castleStruck(tx, tz, level, 'obj', obj.t, hp <= 0);
      if (hp > 0) return void (this.damage.set(key, hp), this.struck(key));
      this.damage.delete(key);
      const bed = this.player.bed;
      if (obj.t === 'bed' && bed && bed.x === tx && bed.z === tz && (bed.l ?? 0) === level) this.player.bed = null;
      w.removeAt(tx, tz, level);
      if (od.item) this.give(od.item, 1);
      return;
    }
    if (floor) {
      const p = this.player;
      if (this.playerLevel === level && tx === Math.floor(p.x) && tz === Math.floor(p.z)) return void this.toast('Step off it first');
      if (this.noRoomFor([[floor, 1]])) return;
      this.castleStruck(tx, tz, level, 'floor', floor, true);
      w.setFloor(tx, tz, null, level);
      this.playerFloors.delete(`${tx},${tz},${level}`);
      this.emit('hit', { x: tx, z: tz, object: floor, destroyed: true, level });
      this.give(floor, 1);
      return;
    }
    if (roof) {
      if (this.noRoomFor([[roofItem(roof), 1]])) return;
      this.castleStruck(tx, tz, level, 'roof', roof, true);
      w.setRoof(tx, tz, null, level);
      this.playerRoofs.delete(`${tx},${tz},${level}`);
      this.give(roofItem(roof), 1);
    }
  }

  /**
   * Evaluates whether a blow on a world piece (`obj`, `roof`, or `floor`) vandalized planned
   * architecture in a castle, village, or port, warning on damage and escalating wanted bounty on
   * destruction.
   *
   * How: Checks `settlementAt(tx, tz)` for castles (within curtain walls) and villages, or
   * `landmarkAt(tx, tz)` for ports, compares against the settlement's planned blueprint cells so
   * player-built structures and regrowing crops remain legal to break, warns via `law.warn(st)`,
   * and registers `law.offend(st, stars, why)` on destruction (adding `+2` and `'guild_crime'` if
   * a `guild_board` is destroyed).
   * Why: Extends Emberglade's law system beyond castles so vandalizing villages, guild halls, and
   * ports places real AC Odyssey-style bounties on the player and summons Mercenaries & Guild Enforcers.
   * Benefits:
   * - Keeps the `castleStruck` method name so all existing callers continue working unchanged.
   * - Distinguishes player-placed blocks from native settlement structures across all settlement kinds.
   *
   * @param {number} tx - World tile X.
   * @param {number} tz - World tile Z.
   * @param {number} level - Building storey (`0` for ground).
   * @param {'obj'|'roof'|'floor'} part - Struck component type.
   * @param {string} piece - Object/floor/roof ID at the tile.
   * @param {boolean} destroyed - True when the blow broke the piece.
   * @returns {Object|null} Offended settlement descriptor, or `null`.
   */
  castleStruck(tx, tz, level, part, piece, destroyed) {
    let st = this.gen.settlementAt(tx, tz);
    if (st) {
      if (st.kind === 'castle' && !withinWalls(st, tx, tz)) return null;
      const cell = st.cells.get((tx - st.x) + ',' + (tz - st.z)), planned = level ? cell?.up?.[level] : cell;
      const own = part === 'obj' ? planned?.obj?.t === piece && !OBJECTS[piece]?.regrow && !OBJECTS[piece]?.pick : !!planned?.[part];
      if (!own) return null;
      const isGuild = piece === 'guild_board';
      if (destroyed) this.law.offend(st, isGuild ? 2 : 1, isGuild ? 'guild_crime' : 'damage');
      else this.law.warn(st);
      return st;
    }
    const lm = !this.gen.noLandmarks ? this.gen.landmarkAt(tx, tz) : null;
    if (lm?.kind !== 'port') return null;
    const cell = lm.cells.get((tx - lm.x) + ',' + (tz - lm.z)), planned = level ? cell?.up?.[level] : cell;
    const own = part === 'obj' ? planned?.obj?.t === piece && !OBJECTS[piece]?.regrow && !OBJECTS[piece]?.pick : !!planned?.[part];
    if (!own) return null;
    const portPlace = { key: 'port:' + lm.key, kind: 'port', name: lm.name, x: lm.x, z: lm.z };
    if (destroyed) this.law.offend(portPlace, 1, 'damage');
    else this.law.warn(portPlace);
    return portPlace;
  }

  /**
   * Reduces remaining durability on every worn durable armor piece when taking a hit.
   *
   * How: Iterates over `this.armor.slots`, skipping empty slots and non-durable items (such as bags),
   * skips wear 50% of the time when enhanced with `lasting` (Golem core), decrements `s.d` by 1,
   * and breaks pieces whose durability reaches 0 while clamping vitals if max health/energy dropped.
   * Why: Mirrors `wearTool()` so protective armor sets experience wear in combat and reward maintenance.
   * Benefits:
   * - Consistent durability lifecycle (`uses`, `d`, `lasting`, break toast) across tools and armor.
   * - Safely clamps vitals whenever a vitality/endurance armor piece breaks.
   */
  wearArmor() {
    let broke = false;
    for (let i = 0; i < this.armor.slots.length; i++) {
      const s = this.armor.slots[i];
      const uses = s && ITEMS[s.id]?.uses;
      if (!uses) continue;
      if (s.e === 'lasting' && Math.random() < 0.5) continue;
      s.d = (s.d ?? uses) - 1;
      if (s.d > 0) continue;
      this.armor.slots[i] = null;
      this.toast(`Your ${ITEMS[s.id].name} broke`);
      broke = true;
    }
    if (broke) {
      this.clampVitals();
      this.emit('break');
      this.emit('inv');
    }
  }

  // Using a tool or weapon wears it down; at zero it breaks.
  wearTool() {
    const s = this.held, uses = s && ITEMS[s.id].uses;
    if (!uses) return;
    if (Math.random() < this.mod('toolCare')) return;
    if (s.e === 'lasting' && Math.random() < 0.5) return;
    s.d = (s.d ?? uses) - 1;
    if (s.d > 0) return;
    this.inv.slots[this.selected] = null;
    this.toast(`Your ${ITEMS[s.id].name} broke`);
    this.emit('break');
    this.emit('inv');
  }

  // Why the held piece cannot go on this tile, in words for the player; null when it can.
  // `level` and `faced`: as for canPlace.
  placeProblem(tx, tz, level = this.levelAt(tx, tz), faced = false) {
    const def = this.held ? ITEMS[this.held.id] : null;
    if (!def || (!def.place && !def.floor && !def.roof) || this.canPlace(tx, tz, level, faced)) return null;
    if (faced && level === null) return 'Something is already there';
    if (!this.inReach(tx, tz, level)) return this.reachProblem(tx, tz, level);
    const t = this.gen.tile(tx, tz), w = this.world;
    if (isSeat(level) && def.roof) return 'Roofs go on built walls and floors, not on bare rock';
    if (this.noRoom(tx, tz, level, !!def.roof)) return 'No room under the rock';
    if (t.water || t.lava) return 'It cannot stand on water';
    if (isSeat(level)) {
      if (OBJECTS[def.place]?.stairs) return 'Stairs need a built storey to climb';
      if (def.floor) return w.getFloor(tx, tz, level) ? 'There is already a floor here' : 'Clear what is standing here first';
      if (w.getAt(tx, tz, level)) return 'Something is in the way: clear it first';
      return 'You are standing there';
    }
    if (level > 0) {
      if (def.floor) {
        if (w.getFloor(tx, tz, level)) return 'There is already a floor here';
        if (w.getRoof(tx, tz, level - 1)) return 'Take the roof below off first';
        if (OBJECTS[w.getAt(tx, tz, level - 1)?.t]?.stairs) return 'The stairwell has to stay open';
        return 'Nothing to rest on: it needs a wall or floor below, or a floor beside it';
      }
      if (def.roof) return w.getRoof(tx, tz, level) ? 'Already roofed' : 'A roof goes over a floor or wall of the building';
      if (w.getAt(tx, tz, level)) return 'Something is already there';
      if (OBJECTS[w.getAt(tx, tz, level - 1)?.t]?.stairs) return 'The stairwell has to stay open';
      if (!faced && !w.getFloor(tx, tz, level)) return 'Nothing to stand it on: it needs a wall below it or a floor here';
      return OBJECTS[def.place]?.stairs ? 'Stairs need open space above them' : 'You are standing there';
    }
    if (def.roof) return w.getRoof(tx, tz) ? 'Already roofed' : 'The storey above has a floor here';
    if (def.floor) return w.getFloor(tx, tz) ? 'There is already a floor here' : 'Clear what is growing here first';
    if (w.get(tx, tz)) return 'Something is in the way: clear it first';
    if (OBJECTS[def.place]?.stairs) return 'Stairs need open space above them';
    return 'You are standing there';
  }

  // Use the player's turn if set. Otherwise, align the door with the walls.
  doorRotation(tx, tz, facing = 0, level = 0, kind = 'door') {
    const turned = this.turnedBy(kind);
    if (turned !== null) return Number(turned % 2 === 0);
    const wall = (x, z) => !!OBJECTS[this.world.getAt(x, z, level)?.t]?.block;
    const northSouth = wall(tx, tz - 1) || wall(tx, tz + 1);
    const eastWest = wall(tx - 1, tz) || wall(tx + 1, tz);
    if (northSouth !== eastWest) return northSouth ? 1 : 0;
    return Math.abs(Math.sin(facing)) > Math.abs(Math.cos(facing)) ? 1 : 0;
  }

  /**
   * Checks whether placing a standing object `kind` at `(tx, tz, level)` leaves the player clear
   * (either untouched or cleanly nudgeable out of shoulder overlap without getting trapped).
   *
   * How: Rejects placing directly on the player's own tile at matching level or vertical body span;
   * if placing a solid/wall piece on an adjacent tile overlaps the player's `PLAYER_RADIUS` footprint,
   * verifies via `findClearSpot()` that an unobstructed push-out exists within reach.
   * Why: `canPlace`, `canPlaceSeat`, and `canPlaceUpper` previously only checked integer tile
   * equality (`Math.floor(p.x) === tx`), letting players build a wall right over their own
   * `PLAYER_RADIUS = 0.47` shoulder collider and immediately trapping them.
   * Benefits: Preserves ergonomic adjacent-tile wall building while guaranteeing you can never
   * trap yourself inside a wall, door, fence, or furniture collider.
   *
   * @param {number} tx - Target tile X.
   * @param {number} tz - Target tile Z.
   * @param {number|string} level - Target storey or rock seat.
   * @param {string} kind - Object type key in `OBJECTS`.
   * @returns {boolean} True when placing `kind` will not trap the player.
   */
  playerClearsPlacement(tx, tz, level, kind) {
    const p = this.player, od = OBJECTS[kind];
    if (!od) return true;
    const base = levelBase(this.gen.tile(tx, tz), level);
    const vertical = base < p.y + BODY_REACH && base + heightOf(kind) > p.y + STEP_LIP + 0.02;
    if (tx === Math.floor(p.x) && tz === Math.floor(p.z) && (this.playerLevel === level || vertical)) return false;
    if (!vertical || od.stairs) return true;
    const touches = (od.block || od.door || kind === 'gate' || od.gate)
      ? touchesTile(p.x, p.z, tx, tz, PLAYER_RADIUS)
      : (od.solid ? Math.hypot(p.x - tx - 0.5, p.z - tz - 0.5) < PLAYER_RADIUS + od.solid : false);
    if (!touches) return true;
    return !!this.findClearSpot(p.x, p.z, PLAYER_RADIUS + 0.08, { tx, tz, level, kind });
  }

  // Can the held piece go on this tile? `level`: the level it goes on, the player's own unless the
  // cursor chose one (cellLevel). `faced`: it is set against the face the cursor is on, so that face
  // holds it up and it needs nothing under it, as a block in Minecraft.
  canPlace(tx, tz, level = this.levelAt(tx, tz), faced = false) {
    const def = this.held ? ITEMS[this.held.id] : null;
    if (def?.vehicle) return !this.launchProblem(def.vehicle, tx, tz);
    if (!def || (!def.place && !def.floor && !def.roof) || !this.inReach(tx, tz, level)) return false;
    if (this.noRoom(tx, tz, level, !!def.roof)) return false;
    const obj = this.world.getAt(tx, tz, level);
    if (this.gen.tile(tx, tz).water || this.gen.tile(tx, tz).lava) return false;
    if (isSeat(level)) return this.canPlaceSeat(tx, tz, level, def, obj);
    if (level > 0) return this.canPlaceUpper(tx, tz, level, def, faced);
    // a roof and the floor of the storey above cannot share a tile
    const replaceable = !!obj && !obj.placed && isReplaceableMaterial(obj.t);
    if (def.roof) return !this.world.getRoof(tx, tz) && !this.world.getFloor(tx, tz, 1) && (!obj || obj.placed || replaceable);
    if (def.floor) return !this.world.getFloor(tx, tz) && (!(obj && !obj.placed) || replaceable) && obj?.t !== 'soil';
    if (OBJECTS[def.place].stairs && (this.world.getFloor(tx, tz, 1) || this.world.getAt(tx, tz, 1))) return false; // nowhere to come up
    return (!obj || replaceable) && this.playerClearsPlacement(tx, tz, 0, def.place);
  }

  // On a floor of rock (a hollow's floor, a ledge) a piece stands straight on the rock: no storeys
  // and no stairs, and the rock is the roof.
  canPlaceSeat(tx, tz, level, def, obj) {
    if (def.roof || OBJECTS[def.place]?.stairs) return false;
    const w = this.world;
    const replaceable = !!obj && !obj.placed && isReplaceableMaterial(obj.t);
    if (def.floor) return !w.getFloor(tx, tz, level) && (!(obj && !obj.placed) || replaceable) && obj?.t !== 'soil';
    return (!obj || replaceable) && this.playerClearsPlacement(tx, tz, level, def.place);
  }

  // Building above the ground needs something to stand on:
  //   a floor     rests on a floor or a built piece directly below, or carries on from a floor or
  //               piece beside it (never over a staircase: the stairwell stays open)
  //   anything standing (wall, door, window, stairs, furniture)   needs a floor under it on its own
  //               storey, or a built piece directly below: a wall goes straight on top of a wall
  //   a roof      caps a tile that is part of the building, and cannot share it with the floor above
  // Any storey can be built on from any other, as long as the tile is within arm's reach.
  // `faced`: set against the face the cursor is on, which holds it up: a floor or a standing piece
  // then needs nothing under it (never over a staircase).
  canPlaceUpper(tx, tz, level, def, faced = false) {
    const w = this.world, t = this.gen.tile(tx, tz);
    if (t.water || t.lava) return false;
    const built = (o) => !!o?.placed && !OBJECTS[o.t].stairs;
    const here = w.getAt(tx, tz, level), under = w.getAt(tx, tz, level - 1);
    if (def.floor) {
      if (w.getFloor(tx, tz, level) || w.getRoof(tx, tz, level - 1) || OBJECTS[under?.t]?.stairs) return false;
      const beside = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => w.getFloor(tx + dx, tz + dz, level) || built(w.getAt(tx + dx, tz + dz, level)));
      return faced || !!w.getFloor(tx, tz, level - 1) || built(under) || beside;
    }
    if (def.roof) {
      if (w.getRoof(tx, tz, level) || (level < TOP_LEVEL && w.getFloor(tx, tz, level + 1))) return false;
      return !!w.getFloor(tx, tz, level) || built(here);
    }
    if (here || !(w.getFloor(tx, tz, level) || built(under) || (faced && !OBJECTS[under?.t]?.stairs))) return false;
    // nor in a block that a piece on a floor of rock already stands in
    if (faced) {
      const base = levelBase(t, level);
      for (const s of w.seatsAt(tx, tz)) if (Math.abs(seatY(s) - base) < STOREY - 0.05 && w.cell(tx, tz, s)) return false;
    }
    if (OBJECTS[def.place].stairs && (level >= TOP_LEVEL || w.getFloor(tx, tz, level + 1) || w.getAt(tx, tz, level + 1))) return false;
    return this.playerClearsPlacement(tx, tz, level, def.place);
  }

  // A newly placed thing, with whatever it needs to remember: a door's swing, stairs' direction, a chest's slots.
  // ---- turning what is being placed ----
  // A placed thing faces one of four ways: 0 toward +x, 1 +z, 2 -x, 3 -z. For stairs that is the way
  // they climb; for everything else it is where the front is (a chest's lid, a chair's seat).
  // Does turning this kind of thing change anything? Walls and fences look the same from every side.
  turns(kind) {
    const od = OBJECTS[kind];
    return !!od && (!od.block || od.turns === true) && !od.fence && kind !== 'fence' && !od.door && kind !== 'door' && kind !== 'soil';
  }

  // The turn the builder has asked for with the rotate key, or null while it is left to the game.
  // It is forgotten when something else is taken in hand.
  turnedBy(kind) {
    if (this.turnFor !== kind) this.turn = null;
    return this.turn ?? null;
  }

  // The way a thing placed now would face. Left alone, stairs climb the way the builder faces and
  // everything else turns its front to the builder.
  placeRotation(kind, facing = 0) {
    const turned = this.turnedBy(kind);
    if (turned !== null) return turned;
    const sx = Math.sin(facing), sz = Math.cos(facing);
    const ahead = Math.abs(sx) > Math.abs(sz) ? (sx > 0 ? 0 : 2) : (sz > 0 ? 1 : 3);
    return OBJECTS[kind]?.stairs ? ahead : (ahead + 2) % 4;
  }

  // The rotate key: a quarter turn of whatever is about to be placed.
  turnPlacing(facing = 0) {
    const def = ITEMS[this.held?.id];
    const kind = def?.turnRoof ? this.held.id : def?.place;
    if (!kind || !(def.turnRoof || this.turns(kind) || kind === 'door' || OBJECTS[kind]?.door)) return null;
    const now = this.placeRotation(kind, facing);
    this.turnFor = kind;
    this.turn = (now + 1) % 4;
    return this.turn;
  }

  roofForPlacement(id, facing) {
    // The sculpture rises toward +z, quarter turn zero.
    return ITEMS[id].turnRoof ? turnedRoof(id, (1 - this.placeRotation(id, facing) + 4) % 4) : id;
  }

  newPlaced(kind, tx, tz, facing, level) {
    const placed = { t: kind, placed: true };
    if (OBJECTS[kind]?.door) {
      Object.assign(placed, { open: false, rotation: this.doorRotation(tx, tz, facing, level, kind) });
    } else if (this.turns(kind)) placed.rotation = this.placeRotation(kind, facing);
    if (kind === 'chest' || kind === 'cabinet') placed.items = Array(CHEST_SLOTS).fill(null);
    if (kind === 'flower') placed.v = (Math.random() * 4) | 0;
    if (kind === 'camp_flag' || kind === 'fortress_banner') placed.raised = true; // the player's own: F takes it back
    if (kind === 'bed') this.player.bed = level ? { x: tx, z: tz, l: level } : { x: tx, z: tz };
    return placed;
  }

  // ---- right click: place / plant / water / eat / interact ----
  // `spot`: { level, faced } when the cursor chose the level a piece goes on, by the face it is on
  // (cellLevel); `faced` as for canPlace.
  secondary(tx, tz, hasTarget, facing = 0, block = null, spot = null) {
    const held = this.held;
    const def = held ? ITEMS[held.id] : null;

    // something an animal wants, or a saddle for one, goes to the animal aimed at before anything else
    const beast = hasTarget && held ? this.wildlife.near(tx + 0.5, tz + 0.5) : null;
    if (beast && (held.id === 'saddle' || WILDLIFE[beast.kind].feed === held.id) && this.wildlife.handle(beast)) return;
    if (def?.food) return void this.eatHeld();
    if (def?.armor) return void this.wear(this.selected);
    if (def?.flask) return void this.drinkWater();
    if (def?.map) return void this.readMap();
    if (def?.vehicle) return void this.launch(tx, tz);
    // a block overhead or in a cliff face is not the tile `hasTarget` speaks for
    if (held?.id === 'torch' && block) return void this.placeTorch(block);
    if (PLACEABLE[held?.id]) return void (block && this.placeBlock(block));
    if (def?.tool === 'can') return void this.useCan(tx, tz, hasTarget);
    if (def?.tool === 'bucket') return void this.useBucket(tx, tz, hasTarget, block);
    if (held?.id === 'dewhaven_totem') {
      const targetPedestal = (this.gen?.dewhavenTotems ?? []).find((t) => (
        (hasTarget && Math.hypot(t.x - tx, t.z - tz) <= 4.5)
        || Math.hypot(t.x + 0.5 - this.player.x, t.z + 0.5 - this.player.z) <= 4.5
      ));
      if (targetPedestal) {
        const pedObj = this.world.get(targetPedestal.x, targetPedestal.z) ?? { t: 'dewhaven_totem', totemId: targetPedestal.id, fixed: true };
        this.story.interactTotem(targetPedestal.x, targetPedestal.z, pedObj);
      } else {
        this.toast('Bring this Ward Totem to a marked Dewhaven ward pedestal to place and light it.');
      }
      return;
    }
    if (!hasTarget) return;
    const level = (spot ? spot.level : this.levelAt(tx, tz)) ?? 0;
    const canPlace = () => (spot ? this.canPlace(tx, tz, spot.level, spot.faced !== false) : this.canPlace(tx, tz));
    if (typeof level === 'number' && level > 0) {
      // upstairs: build on that storey, or use what stands there
      if (!def?.roof && !def?.floor && !def?.place) return void this.interact(tx, tz);
      if (!canPlace()) return;
      this.inv.removeAt(this.selected, 1);
      if (def.roof) {
        this.world.setRoof(tx, tz, this.roofForPlacement(held.id, facing), level);
        this.playerRoofs.add(`${tx},${tz},${level}`);
      } else if (def.floor) {
        this.world.setFloor(tx, tz, held.id, level);
        this.playerFloors.add(`${tx},${tz},${level}`);
        this.record('place:floor');
      } else {
        this.world.setAt(tx, tz, level, this.newPlaced(def.place, tx, tz, facing, level));
        if (this.blocked(this.player.x, this.player.z, PLAYER_RADIUS)) this.depentratePlayer();
        if (def.place === 'campfire') this.recordCheckpoint('camp', { x: tx, z: tz, l: level });
        this.record('place:' + def.place);
        if (OBJECTS[def.place].door && def.place !== 'door') this.record('place:door');
        if (OBJECTS[def.place].block) this.record('place:wall');
      }
      this.record('place:upper');
      this.emit('inv');
      return;
    }
    const obj = this.world.getAt(tx, tz, level);

    if (def?.plant && obj?.t === 'soil') {
      if (obj.crop >= 0) return;
      this.inv.removeAt(this.selected, 1);
      this.world.setAt(tx, tz, level, { ...obj, crop: 0, species: def.plant });
      this.record('plant');
      this.emit('inv');
      return;
    }

    if (def?.roof) {
      if (!canPlace()) return;
      this.world.setRoof(tx, tz, this.roofForPlacement(held.id, facing), level);
      this.playerRoofs.add(`${tx},${tz},${level}`);
      this.inv.removeAt(this.selected, 1);
      this.emit('inv');
      return;
    }
    const canReplaceObj = !!obj && !obj.placed && isReplaceableMaterial(obj.t);
    if (def?.floor) {
      if (!canPlace()) return;
      if (canReplaceObj) this.world.removeAt(tx, tz, level);
      this.inv.removeAt(this.selected, 1);
      this.world.setFloor(tx, tz, held.id, level);
      this.playerFloors.add(`${tx},${tz},${level}`);
      this.record('place:floor');
      this.emit('inv');
      return;
    }

    if (def?.place && (!obj || canReplaceObj)) {
      if (!canPlace()) return;
      const placed = this.newPlaced(def.place, tx, tz, facing, level);
      this.inv.removeAt(this.selected, 1);
      this.world.setAt(tx, tz, level, placed);
      if (this.blocked(this.player.x, this.player.z, PLAYER_RADIUS)) this.depentratePlayer();
      if (def.place === 'campfire') this.recordCheckpoint('camp', { x: tx, z: tz, l: level });
      this.record('place:' + def.place);
      if (OBJECTS[def.place].door && def.place !== 'door') this.record('place:door');
      if (OBJECTS[def.place].block) this.record('place:wall');
      this.emit('inv');
      return;
    }

    // a piece aimed at a face that will not go there does nothing: the tile beside is not being used
    if (!spot || spot.faced === false) this.interact(tx, tz);
  }

  // Read a treasure map: mark the nearest cache that has not been opened yet, within 400 tiles, and open
  // the world map to glide from the player to it. The map is used up only when there is one to find.
  readMap() {
    const p = this.player;
    let best = null;
    for (const lm of this.gen.landmarksNear(p.x, p.z, 400)) {
      const c = this.gen.cacheFor(lm);
      if (!c || this.world.get(c.x, c.z)?.t !== 'treasure_chest') continue; // none, or already opened
      if (this.markers.some((m) => m.treasure && m.x === c.x + 0.5 && m.z === c.z + 0.5)) continue; // already marked
      const d = Math.hypot(c.x + 0.5 - p.x, c.z + 0.5 - p.z);
      if (!best || d < best.d) best = { c, d };
    }
    if (!best) {
      this.toast('The map shows nothing you have not found already');
      return;
    }
    this.inv.removeAt(this.selected, 1);
    if (this.markers.length >= MARKER_COLORS.length) this.markers.shift();
    const mark = { x: best.c.x + 0.5, z: best.c.z + 0.5, color: '#ffd24a', treasure: true };
    this.markers.push(mark);
    const way = bearing(p.x, p.z, best.c.x, best.c.z), distance = Math.round(best.d);
    this.toast(`Buried treasure ${distance} tiles to the ${way}: it is marked on the map`);
    this.emit('inv');
    this.emit('survey', {
      x: mark.x, z: mark.z, name: 'Buried treasure', color: mark.color, distance, way, fly: true,
      note: 'A chest lies hidden here. Follow the gold beam to it, and open it',
    });
  }

  // The cold hearth of a ruined house: with stone, wood and a light, the house is built again, as
  // pieces the player could have laid, so that it stands, saves and breaks like anything built.
  restoreRuin(tx, tz) {
    const lm = this.gen.landmarkAt(tx, tz);
    if (lm?.kind !== 'ruin' || this.gen.restored.has(lm.key)) return false;
    const lit = this.held && (this.held.id === 'torch' || this.held.id === 'lantern');
    if (this.inv.count('stone') < RUIN_STONE || this.inv.count('wood') < RUIN_WOOD || !lit) {
      this.toast(`To restore the house, carry ${RUIN_STONE} stone and ${RUIN_WOOD} wood. Hold a torch or a lantern`);
      return true;
    }
    this.inv.remove('stone', RUIN_STONE);
    this.inv.remove('wood', RUIN_WOOD);
    this.world.set(tx, tz, { t: 'empty' }); // the cold hearth: its lit fire is laid beside the door, not behind it
    for (const [key, cell] of ruinWhole()) {
      const [dx, dz] = key.split(',').map(Number), x = lm.x + dx, z = lm.z + dz;
      for (const [level, c] of [[0, cell], ...Object.entries(cell.up ?? {}).map(([l, u]) => [+l, u])]) {
        // what the ruin had here, which is what a piece may be laid over: anything else was put there by the player
        const planned = level ? this.gen.upperAt(x, z, level)?.obj : this.gen.settledCell(x, z)?.obj;
        const now = this.world.getAt(x, z, level);
        const theirs = now && now.t !== planned?.t && now.t !== 'empty';
        if (c.floor) this.world.setFloor(x, z, c.floor, level);
        else if (level && Math.hypot(dx, dz) <= 1.5 && this.world.getFloor(x, z, level)) this.world.setFloor(x, z, null, level); // inside, with no floor planned: the headroom of a stair
        if (c.obj && !theirs && !(level === 2 && dx === 0 && dz === 0)) this.world.setAt(x, z, level, { ...c.obj }); // the chest on the beam stays as it is
        if (c.roof) this.world.setRoof(x, z, c.roof, level);
      }
    }
    this.gen.restored.add(lm.key);
    this.revealAround(lm.x, lm.z, 5);
    this.gainXp(RUIN_XP);
    this.toast('The house stands again. Its hearth is lit, and the night keeps its distance');
    this.emit('inv');
    return true;
  }

  // The watering can: water the soil aimed at, or fill the can from the water aimed at or from any
  // right beside you. A pond is filled from its bank, so its bed need not be in reach.
  useCan(tx, tz, hasTarget) {
    const p = this.player, water = this.gen.tile(tx, tz).water;
    const level = this.levelAt(tx, tz) ?? 0;
    const obj = hasTarget && !water ? this.world.getAt(tx, tz, level) : null;
    if (obj?.t === 'soil') {
      if (p.water <= 0) this.toast('Empty. Refill at a pond');
      else if (obj.wet) this.toast('Already watered');
      else {
        p.water--;
        this.world.setAt(tx, tz, level, { ...obj, wet: true });
        this.emit('water', { x: tx, z: tz });
        if (obj.crop >= 0) this.record('water');
      }
    } else if (hasTarget && !water && typeof level === 'number' && level > 0) return void this.interact(tx, tz); // upstairs, as ever: doors and chests
    else if (this.waterInReach(tx, tz)) this.fillCan({ x: tx, z: tz });
    else if (this.waterNear()) this.fillCan(this.nearestWater());
    else if (water) this.toast('Too far away: step closer');
    else if (!hasTarget || p.water <= 0) this.toast(p.water <= 0 ? 'Empty. Refill at a pond' : 'Nothing in reach to water');
    this.emit('inv');
  }

  // The bucket: an empty one is dipped into the water aimed at, or any right beside you; a full one
  // is poured into the hole aimed at (the open space against a wall, or the floor looked down on),
  // filling it to its lowest rim.
  useBucket(tx, tz, hasTarget, block) {
    const full = ITEMS[this.held.id].full;
    if (!full) {
      const fresh = (x, z) => !this.gen.tile(x, z).lava;
      const spot = this.waterInReach(tx, tz) && fresh(tx, tz) ? { x: tx, z: tz } : this.nearestWater();
      if (!spot || !fresh(spot.x, spot.z)) return void this.toast(this.gen.tile(tx, tz).water ? 'Too far away: step closer' : 'Dip it into a pond or the sea');
      this.inv.slots[this.selected] = { id: 'water_bucket', n: 1 };
      this.toast('Bucket filled');
      this.emit('fill', { item: 'bucket', ...spot });
      this.emit('inv');
      return;
    }
    let x = tx, z = tz;
    if (block?.face === 'side') ({ ox: x, oz: z } = block);
    else if (block?.face === 'top') ({ x, z } = block);
    else if (block?.face === 'bottom' || !hasTarget) return void this.toast('Aim at a hole to pour it into');
    if (Math.hypot(x + 0.5 - this.player.x, z + 0.5 - this.player.z) > REACH + 0.5) return void this.toast('Too far away: step closer');
    const t = this.gen.tile(x, z);
    if (t.water) return void this.toast('There is water there already');
    const level = this.pourLevel(x, z);
    if (level === null) return void this.toast('It would only run off: pour it into a hole');
    this.spreadWater(x, z, level, false, POUR_SPREAD, true);
    this.inv.slots[this.selected] = { id: 'bucket', n: 1 };
    this.toast('Water poured');
    this.emit('water', { x, z, item: 'water_bucket' });
    this.emit('inv');
  }

  // spot: the water tile it is dipped into, { x, z }
  fillCan(spot) {
    const p = this.player;
    if (p.water >= CAN_CAPACITY) return void this.toast('The watering can is already full');
    p.water = CAN_CAPACITY;
    this.toast('Watering can filled');
    this.emit('fill', { item: 'watering_can', ...spot });
  }

  // ---- E: use a placed object ----
  /**
   * How: Adds a flag to the pack before clearing its tile.
   * Why: A full pack must leave the flag in place for another attempt.
   * Benefits: The world override and inventory carry the result through save and reload.
   * @param {number} x - Flag tile X.
   * @param {number} z - Flag tile Z.
   * @param {string} id - Flag object and item ID.
   * @returns {boolean} True when the flag was taken.
   */
  takeQuestFlag(x, z, id) {
    if (this.world.get(x, z)?.t !== id) return false;
    if (this.inv.add(id, 1)) {
      this.toast('Inventory full. Make room to take the flag.');
      return false;
    }
    this.world.remove(x, z);
    this.toast(`+1 ${ITEMS[id].name}`);
    this.emit('inv');
    return true;
  }

  interact(tx, tz) {
    const level = this.levelAt(tx, tz, false); // the floor of that tile the player could step to
    if (level === null) return false; // what stands under the rock underfoot, or over a cliff, is out of reach
    const obj = this.world.getAt(tx, tz, level);
    if (!obj) return false;
    if (obj.t === 'guild_board') {
      // the Adventurers' Guild's board: the view opens it (see ui/guild.js)
      const place = this.guildPlace(this.gen.settlementAt(tx, tz));
      if (place) this.emit('guild', { place });
      return !!place;
    }
    if (obj.t === 'dungeon_gate') {
      const dungeon = (obj.dungeonKey ? this.dungeons.byKey(obj.dungeonKey) : null) ?? this.gen.dungeonAt(tx, tz);
      if (!dungeon) return false;
      this.dungeons.enterFloor(dungeon.key, 1);
      return true;
    }
    if (obj.t === 'dungeon_stairs_down') {
      return this.dungeons.descendNextFloor().ok || true;
    }
    if (obj.t === 'dungeon_stairs_up') {
      return this.dungeons.ascendFloor();
    }
    if (obj.t === 'dungeon_exit') {
      return this.dungeons.exitDungeon();
    }
    if (obj.t === 'dungeon_waystone') {
      const dungeon = (obj.dungeonKey ? this.dungeons.byKey(obj.dungeonKey) : null) ?? this.gen.dungeonAt(tx, tz);
      if (!dungeon) return false;
      this.dungeons.discover(dungeon);
      this.emit('dungeon', { dungeon });
      return true;
    }
    if (obj.t === 'chart_table') {
      const distance = s => Math.hypot(s.x - tx, s.z - tz);
      const next = this.gen.settlementsNear(tx, tz, 2000)
        .filter(s => s !== this.gen.settlementAt(tx, tz))
        .sort((a, b) => distance(a) - distance(b))[0];
      if (next) this.emit('survey', { x: next.x, z: next.z, name: next.name, distance: Math.round(distance(next)) });
      else this.toast('No other settlement charted within 2,000 tiles');
      return true;
    }
    if (obj.t === 'ruin_hearth') return this.restoreRuin(tx, tz);
    if (obj.t === 'seal_stone') return this.twelve.useStone(obj.guardian);
    if (obj.t === 'arena_gong') return this.colosseum.strike();
    if (obj.raised) {
      // a flag the player planted comes back to the pack
      if (!this.inReach(tx, tz)) return false;
      if (this.inv.add(obj.t, 1)) {
        this.toast('Inventory full. Make room to take the flag.');
        return false;
      }
      this.world.removeAt(tx, tz, level);
      this.toast(`+1 ${ITEMS[obj.t].name}`);
      this.emit('inv');
      return true;
    }
    if (obj.t === 'ward_totem' || obj.t === 'dewhaven_totem' || obj.t === 'camp_flag' || obj.t === 'fortress_banner') {
      if (!this.inReach(tx, tz)) return false;
      if (obj.t === 'dewhaven_totem') {
        return this.story.interactTotem(tx, tz, obj);
      }
      if (obj.t === 'ward_totem') {
        const x = tx + 0.5, z = tz + 0.5;
        this.emit('wardbeam', { x, y: this.ground(x, z), z });
        const pendingRaid = this.story?.current?.raidId;
        if (pendingRaid && !this.story.dewhavenRaidsWon.includes(pendingRaid) && this.raids?.current?.storyRaidId !== pendingRaid) {
          this.story.startDewhavenRaid(pendingRaid);
          return true;
        }
        this.toast(this.isNight ? 'Hesper’s ward is active. It protects the clearing until dawn.' : 'Hesper’s ward awakens at dusk and protects the clearing through the night.');
        return true;
      }
      if (obj.t === 'camp_flag') {
        this.takeQuestFlag(tx, tz, obj.t);
        return true;
      }
      return this.worldStory.useBanner(obj.fortressKey ?? this.gen.fortressAt(tx, tz)?.key);
    }
    if (obj.t === 'watcher_cairn') {
      this.toast('Watcher Chronicle inscribed — Hesper\'s Watch remembers.');
      return true;
    }
    if (keepsLeftovers(obj)) return this.takeLeftovers(tx, tz, level);
    if (OBJECTS[obj.t].hoard) {
      // a one-time treasure: it is spent once opened. A chest pays out by its tier, and what the
      // inventory has no room for stays in it, which then opens on what is left.
      const def = OBJECTS[obj.t], left = new Inventory(CHEST_SLOTS);
      this.world.setAt(tx, tz, level, { t: def.opens ?? 'empty' });
      this.toast(chestName(obj, def.name) + ' opened!');
      for (const [id, n] of this.rollDrops(isTreasure(obj.t) ? chestLoot(def.hoard, obj.tier ?? 0) : def.hoard)) left.add(id, n - this.give(id, n, true));
      this.record('hoard');
      const kept = left.slots.filter(Boolean).length;
      if (kept) {
        this.world.setAt(tx, tz, level, def.opens ? { t: def.opens, items: left.slots } : { ...obj, items: left.slots });
        this.toast(`Your inventory is full: ${kept} stack${kept > 1 ? 's' : ''} left in the ${def.opens ? 'chest' : 'hoard'}`);
        this.emit('open', { what: 'chest', x: tx, z: tz, l: level });
      }
      return true;
    }
    if (OBJECTS[obj.t].cache) {
      if (obj.claimedDay === this.day) { this.toast('Return after daybreak for more'); return true; }
      if (this.give(OBJECTS[obj.t].cache, 2)) this.world.set(tx, tz, { ...obj, claimedDay: this.day });
      return true;
    }
    if (obj.t === 'gate' || obj.t === 'door' || OBJECTS[obj.t]?.gate || OBJECTS[obj.t]?.door) {
      if (obj.open && !this.playerClearsPlacement(tx, tz, level, obj.t)) return false; // not shut on yourself
      this.world.setAt(tx, tz, level, { ...obj, open: !obj.open });
      if (obj.open && this.blocked(this.player.x, this.player.z, PLAYER_RADIUS)) this.depentratePlayer();
    } else if (obj.t === 'bed') {
      this.player.bed = level ? { x: tx, z: tz, l: level } : { x: tx, z: tz };
      this.sleep();
    } else if (obj.t === 'lostbag') {
      this.takePack(tx, tz, level);
    } else if (obj.t === 'chest' || obj.t === 'cabinet') {
      if (!obj.items) this.world.setAt(tx, tz, level, { ...obj, items: Array(CHEST_SLOTS).fill(null) });
      this.emit('open', { what: 'chest', x: tx, z: tz, l: level });
    } else if (obj.t === 'campfire' || obj.t === 'workbench') {
      if (obj.t === 'campfire' && obj.placed) this.recordCheckpoint('camp', { x: tx, z: tz, l: level });
      this.emit('open', { what: 'craft' });
    }
    else return false;
    return true;
  }

  /**
   * Lets the player sleep in a bed from evening onward (`time >= 0.5`) to advance to the next morning.
   *
   * How: Rejects daytime sleep before `0.5`. Before rolling over to dawn via `startDay('sleep')`,
   * ensures any creature breakout scheduled for today (`disasters.coming`) starts immediately so
   * sleeping between `0.50` and dusk (`0.56`) cannot bypass its launch, then records the sleep
   * checkpoint, restores health, and emits the morning toast.
   * Why: Players can sleep as soon as evening (`0.50`), whereas breakouts normally trigger at dusk
   * (`0.56`). Starting due breakouts prior to `startDay('sleep')` guarantees scheduled breakouts
   * still erupt and fast-forward overnight rather than being postponed indefinitely.
   * Benefits:
   * - Prevents accidental or repeated early-sleep skipping of monthly creature breakouts.
   * - Keeps overnight catch-up simulation accurate via `Disasters.newDay('sleep')`.
   *
   * @returns {boolean} True if the player slept until morning, false if it is not yet evening.
   */
  sleep() {
    if (this.time < 0.5) {
      this.toast('You can only sleep in the evening or at night');
      return false;
    }
    if (this.disasters?.coming && !this.disasters.current && this.day >= this.disasters.coming.day
      && this.rules.enemies > 0 && this.disasters.isUnlocked()) {
      this.disasters.start();
    }
    this.startDay('sleep');
    if (this.player.bed) this.recordCheckpoint('sleep', this.player.bed);
    this.healPlayer(3 * this.heart, 'sleep');
    this.toast(`Good morning! Day ${this.day}`);
    this.record('sleep');
    return true;
  }

  /**
   * Returns whether the game has ended (for example, 3 days after the world crumbled).
   *
   * @returns {boolean} True when the game is over.
   */
  isGameOver() {
    return !!(this.gameOver || this.raids?.gameOver);
  }

  // reason: natural clock rollover, sleep, or fainting. Only natural dawn records where you stood.
  startDay(reason = 'natural') {
    this.time = 0;
    this.day++;
    this.restoreShatteredGround();
    this.world.newDay(this.day);
    this.world.spreadGlow(this.player.x, this.player.z);
    this.territories.newDay();
    this.hiddenBeasts.newDay();
    this.twelve.newDay();
    this.disasters.newDay(reason); // after the territories: a creature going home from a disaster keeps its wounds a day
    this.raids.newDay(reason);
    this.story.dawn();
    if (reason === 'natural') this.recordCheckpoint('morning');
    this.emit('newday', { skipped: reason !== 'natural' });
    checkTitleUnlocks(this);
  }

  // ---- night creatures ----
  // Gloomlings appear in the dark, hop toward the player and bite. They never cross walls or doors,
  // never step on built floors or into campfire light, and burn away at dawn.
  // wards: only fires that keep creatures off. A village's own hearth does not, so villages can be raided.
  nearCampfire(x, z, radius, wards = false, y = null) {
    const cx = Math.floor(x), cz = Math.floor(z), r = Math.ceil(radius);
    for (let tz = cz - r; tz <= cz + r; tz++) {
      for (let tx = cx - r; tx <= cx + r; tx++) {
        if (Math.hypot(tx + 0.5 - x, tz + 0.5 - z) > radius) continue;
        const fires = this.firesAt(tx, tz);
        if (!fires || (y !== null && !fires.some((h) => Math.abs(h - y) < 1.9))) continue; // as objectsAt with a height
        if (!wards || this.gen.settledCell(tx, tz)?.obj?.t !== 'campfire' || this.gen.settlementAt(tx, tz)?.kind !== 'village') return true;
      }
    }
    return false;
  }

  // The heights of the campfires on every level of a tile (as objectsAt finds them), or null for none.
  // Remembered with standTiles: a creature looking for a way asks nearCampfire of hundreds of tiles,
  // each looking at the ~50 tiles round it, which once cost a raid of 40 creatures ~19 ms a frame.
  firesAt(tx, tz) {
    const key = (tx + 33554432) * 67108864 + (tz + 33554432);
    let fires = this.fireTiles.get(key);
    if (fires !== undefined) return fires;
    const t = this.gen.tile(tx, tz);
    fires = [];
    for (let l = 0; l <= TOP_LEVEL; l++) if (this.world.getAt(tx, tz, l)?.t === 'campfire') fires.push(t.h + l * STOREY);
    for (const s of this.world.seatsAt(tx, tz)) if (this.world.getAt(tx, tz, s)?.t === 'campfire') fires.push(seatY(s));
    if (!fires.length) fires = null;
    this.fireTiles.set(key, fires);
    return fires;
  }

  // Can a creature stand here? Never in lava, on a built floor, in campfire light or inside a castle's walls.
  // A village is the exception: its streets and square are open to them, though its houses are not.
  // r: half the creature's width (see bodyOf).
  // y: the height of the floor it would stand on; left out, the surface of the tile.
  enemyCanStand(x, z, r = 0.3, y = null) {
    const tx = Math.floor(x), tz = Math.floor(z), t = this.gen.tile(tx, tz);
    if (this.campWardAt(x, z, y ?? t.h)) return false;
    if (t.lava) return false; // nothing walks into lava
    if (this.gen.litNear(tx, tz)) return false; // nor into the light of a lighthouse or a restored tower
    // nor into the Sunken Colosseum: its fights are the bouts (the dev combat arena opens it, see dev/arena.js)
    if (!this.colosseumOpen && this.gen.colosseumAt(tx, tz)) return false;
    const st = this.gen.settlementAt(tx, tz);
    if (st?.kind === 'castle' && withinWalls(st, tx, tz)) return false;
    // a built floor keeps them off: on the surface, or on the floor of rock it was laid on
    const onSurface = y === null || Math.abs(y - t.h) < 0.6;
    const floor = onSurface ? this.world.getFloor(tx, tz) : this.world.getFloor(tx, tz, seatLevel(y));
    if (floor && !(onSurface && st?.kind === 'village' && !this.world.getRoof(tx, tz))) return false;
    return !this.blocked(x, z, r, true, y) && !this.nearCampfire(x, z, FIRE_SAFE, true, y ?? t.h);
  }

  // The floor a creature whose feet are at height `y` steps to at this spot: cliffs and low roofs stop
  // it, low ledges do not. null when there is none.
  enemyFloor(y, x, z, kind = null) {
    return floorFor(this.gen.tile(Math.floor(x), Math.floor(z)), y, kind ? stepOf(kind) : { up: CLIMB, down: DROP, height: 1.5 });
  }

  // Can a creature whose feet are at height `y` step to this spot?
  enemyCanGo(y, x, z, r = 0.3, kind = null) {
    const f = this.enemyFloor(y, x, z, kind);
    return f !== null && this.enemyCanStand(x, z, r, f);
  }

  // enemyCanStand for the middle of a tile, remembered for a moment: finding a path asks it of hundreds.
  // Kept apart for each width of body, since a gap that lets a gloomling through stops a troll.
  standTile(tx, tz, r = 0.3, y = null) {
    let tiles = this.standTiles.get(r);
    if (!tiles) this.standTiles.set(r, (tiles = new Map()));
    const key = y === null ? (tx + 33554432) * 67108864 + (tz + 33554432) : tx + ',' + tz + ',' + y;
    let ok = tiles.get(key);
    if (ok === undefined) tiles.set(key, (ok = this.enemyCanStand(tx + 0.5, tz + 0.5, r, y)));
    return ok;
  }

  // Is the straight line from a creature to (gx, gz) open ground it can walk, with room either side?
  clearRun(e, gx, gz) {
    const dx = gx - e.x, dz = gz - e.z, d = Math.hypot(dx, dz);
    if (d < 0.01) return true;
    const ux = dx / d, uz = dz / d, r = bodyOf(e.kind), step = stepOf(e.kind);
    let h = e.y;
    for (let t = 0.4; t < d - 0.3; t += 0.4) {
      const x = e.x + ux * t, z = e.z + uz * t;
      // the floor ahead, and the same either side of it
      const here = floorFor(this.gen.tile(Math.floor(x), Math.floor(z)), h, step);
      if (here === null) return false;
      for (const side of [-r, 0, r]) {
        const sx = Math.floor(x - uz * side), sz = Math.floor(z + ux * side);
        const sy = side === 0 ? here : floorFor(this.gen.tile(sx, sz), here, step);
        if (sy === null || !this.standTile(sx, sz, r, sy)) return false;
      }
      h = here;
    }
    return true;
  }

  // Which way a creature on foot steps to get to (gx, gz): straight there when nothing is in the way,
  // otherwise along a path round whatever is. Returns a direction of length one, or [0, 0] when it
  // has gone as near as it can get (the quarry is walled in).
  chase(e, gx, gz, dt) {
    const dx = gx - e.x, dz = gz - e.z, d = Math.hypot(dx, dz) || 1;
    // making no headway (caught on a corner the straight line clips): take the path for a while
    const moved = Math.hypot(e.x - (e.lastX ?? e.x), e.z - (e.lastZ ?? e.z));
    e.lastX = e.x;
    e.lastZ = e.z;
    e.held = moved < dt * 0.3 ? (e.held ?? 0) + dt : 0;
    if (e.held > 0.4) {
      e.detour = 2;
      e.held = 0;
    }
    e.detour = Math.max(0, (e.detour ?? 0) - dt);
    e.repath = (e.repath ?? 0) - dt;
    if (!e.detour && this.clearRun(e, gx, gz)) {
      e.path = null;
      return [dx / d, dz / d];
    }
    const sx = Math.floor(e.x), sz = Math.floor(e.z), tx = Math.floor(gx), tz = Math.floor(gz), goal = tx + ',' + tz;
    if (sx === tx && sz === tz) return [dx / d, dz / d];
    if (!e.path || e.repath <= 0 || e.pathGoal !== goal) {
      e.path = this.routeTo(sx, sz, e.y, tx, tz, e.kind);
      e.pathGoal = goal;
      e.repath = 0.6 + Math.random() * 0.4; // the quarry moves, and so may the walls
    }
    while (e.path.length && Math.hypot(e.path[0][0] + 0.5 - e.x, e.path[0][1] + 0.5 - e.z) < 0.2) e.path.shift();
    if (!e.path.length) return [0, 0];
    const wx = e.path[0][0] + 0.5 - e.x, wz = e.path[0][1] + 0.5 - e.z, wd = Math.hypot(wx, wz);
    return [wx / wd, wz / wd];
  }

  // The tiles a creature of this kind whose feet are at height y on tile (sx, sz) walks through to get to
  // (tx, tz), or as near as it can get. The path follows floors: each tile is reached on the floor the
  // step from the last one lands on.
  routeTo(sx, sz, y, tx, tz, kind) {
    const r = bodyOf(kind), step = stepOf(kind), levels = new Map([[sx + ',' + sz, y]]);
    return findPath(sx, sz, tx, tz, () => true, (ax, az, bx, bz) => {
      const from = levels.get(ax + ',' + az) ?? this.ground(ax, az);
      const to = floorFor(this.gen.tile(bx, bz), from, step);
      if (to === null || !this.standTile(bx, bz, r, to)) return false;
      if (!levels.has(bx + ',' + bz)) levels.set(bx + ',' + bz, to);
      return true;
    });
  }

  // y: the floor to appear on; left out, the surface (or submerged depth for sea creatures)
  spawnEnemy(x, z, kind = 'gloomling', y = null) {
    if (ONE_TIME_MONSTERS.has(kind) && (this.story?.dewhavenBossSlain || (this.journal?.slain?.[kind] ?? 0) > 0)) return null;
    const spec = ENEMY_KINDS[kind];
    const startY = y ?? (spec?.sea ? seaSubmergeY(kind, this.gen.tile(Math.floor(x), Math.floor(z)).bed ?? -6) : this.ground(x, z));
    const e = { id: this.nextEnemyId++, kind, x, z, y: startY, hp: spec.hp, cool: 0.6, stun: 0, kx: 0, kz: 0, tx: x, tz: z, wait: 0 };
    this.enemies.push(e);
    return e;
  }

  /**
   * Spawns a creature *by chance* (night, wanderer, denizen, cave, sea, golem), subject to the Fear Aura.
   *
   * How: asks `this.fear.allowSpawn` first (passing an optional scaled `level`). A lower-level kind
   * inside the aura is refused (null), unless it is a Unique that rolls to defy, in which case it
   * comes anyway, hunting the player.
   * Why: one chokepoint for every ambient spawner, so none of them can slip past the aura.
   * Benefit: scripted spawns keep calling `spawnEnemy` directly and are never affected.
   *
   * @param {number} x - World x.
   * @param {number} z - World z.
   * @param {string} kind - An `ENEMY_KINDS` key.
   * @param {number|null} [y=null] - The floor to appear on (see spawnEnemy).
   * @param {number|null} [level=null] - Optional region-scaled combat level for the spawned creature.
   * @returns {Object|null} The new creature, or null when the aura keeps it away.
   */
  spawnWild(x, z, kind, y = null, level = null) {
    if (this.isNight && this.gen.camp) {
      const startY = y ?? this.ground(x, z);
      const limit = campWardBodyLimit(this.gen.camp, startY, wardBodyOf(kind));
      if (limit > 0 && Math.hypot(x - (this.gen.camp.x + 0.5), z - (this.gen.camp.z + 0.5)) < limit) return null;
    }
    level = regionCreatureLevel(kind, this.gen.regionAt(x, z), level);
    const gate = this.fear.allowSpawn(kind, x, z, level);
    if (!gate.ok) return null;
    const e = this.spawnEnemy(x, z, kind, y);
    if (level != null) scaleEnemyToLevel(e, level);
    return this.fear.mark(e, gate);
  }

  trySpawnEnemy() {
    const p = this.player, a = Math.random() * Math.PI * 2;
    // with a village close by, some of the night's creatures come out of the dark around it and not around you
    const village = Math.random() < 0.4 ? this.gen.settlementsNear(p.x, p.z, 26).find((st) => st.kind === 'village') : null;
    const r = village ? village.radius + 3 + Math.random() * 6 : 14 + Math.random() * 7;
    const x = (village ? village.x + 0.5 : p.x) + Math.cos(a) * r, z = (village ? village.z + 0.5 : p.z) + Math.sin(a) * r;
    if (village && Math.hypot(x - p.x, z - p.z) < 9) return null; // never right beside you
    if (!this.enemyCanStand(x, z) || this.nearCampfire(x, z, 8, true, this.ground(x, z))) return null;
    const roll = Math.random();
    const kind = this.day >= 4 && roll < 0.22 ? 'brute' : this.day >= 3 && roll > 0.78 ? 'spitter' : 'gloomling';
    const tile = this.gen.tile(Math.floor(x), Math.floor(z));
    const lv = wildSpawnLevel(this.gen.regionAt(x, z), kind, this.progress.level);
    return this.spawnWild(x, z, kind, null, lv);
  }

  // One of the wanderers, out at the edge of sight on dry land. The lesser tiers come far more often,
  // and the greater three (who keep territories) never by chance.
  // tier: ask for that one; otherwise the dice choose by WANDER_ODDS.
  trySpawnWanderer(tier = null) {
    const p = this.player, a = Math.random() * Math.PI * 2, r = 16 + Math.random() * 8;
    const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, t = this.gen.tile(Math.floor(x), Math.floor(z));
    if (t.water || t.lava) return null;
    if (!tier) {
      const odds = Object.entries(WANDER_ODDS);
      let roll = Math.random() * odds.reduce((n, [, w]) => n + w, 0);
      tier = odds.find(([, w]) => (roll -= w) < 0)?.[0] ?? 'common';
      if (this.progress.level < (ROAM_FROM[tier] ?? 0)) return null; // the Glasswalker keeps away from the green
    }
    const kind = WANDERER_OF[tier];
    // Strictly guard region caps: e.g. Lv 60 Glasswalker never roams into the Lv 1–35 Starter Country
    if (tier === 'unique' && regionCap(this.gen.regionAt(x, z)) < levelOf(kind, tier)) return null;
    if (!this.enemyCanStand(x, z, bodyOf(kind))) return null;
    const lv = wildSpawnLevel(this.gen.regionAt(x, z), kind, this.progress.level);
    return this.spawnWild(x, z, kind, null, lv);
  }

  // One of the roaming denizens (the Unique ones), out at the edge of sight in its own country, and
  // strictly guarded within that country's [min, cap] level band.
  trySpawnDenizen() {
    const p = this.player, a = Math.random() * Math.PI * 2, r = 16 + Math.random() * 8;
    const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, t = this.gen.tile(Math.floor(x), Math.floor(z));
    if (t.water || t.lava) return null;
    const list = (DENIZENS_OF[t.biome] ?? []).filter((k) => {
      const lv = levelOf(k, DENIZENS[k].tier);
      return !isGreat(DENIZENS[k].tier) && lv <= this.progress.level + ROAM_BELOW && lv <= regionCap(t.biome);
    });
    if (!list.length) return null;
    const kind = list[(Math.random() * list.length) | 0];
    if (!this.enemyCanStand(x, z, bodyOf(kind))) return null;
    const lv = wildSpawnLevel(this.gen.regionAt(x, z), kind, this.progress.level);
    return this.spawnWild(x, z, kind, null, lv);
  }

  // One of the regional creatures of the country underfoot, out at the edge of sight: the dice choose
  // among this country's own by REGIONAL_ODDS. Divines come only by day and Secrets only by night, and
  // none more than ROAM_BELOW levels above the player. kind: ask for that one, wherever the player is.
  // A country is split into regions with level bands of their own (the starter island is Lv 1–10 of the
  // Meadow's 1–35), so each creature comes at the same place in this region's band as it holds in its
  // country's: a Mirror hare, at the top of the Meadow, is at the top of the starter island too.
  trySpawnRegional(kind = null) {
    const p = this.player, a = Math.random() * Math.PI * 2, r = 16 + Math.random() * 8;
    const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, t = this.gen.tile(Math.floor(x), Math.floor(z));
    if (t.water || t.lava) return null;
    const band = this.gen.regionAt(x, z) ?? REGIONS[t.biome];
    if (!kind) {
      const night = this.isNight;
      const list = (REGIONALS_OF[t.biome] ?? []).filter((k) => {
        const hours = REGIONALS[k].hours;
        if ((hours === 'day' && night) || (hours === 'night' && !night)) return false;
        return regionalLevel(k, band) <= this.progress.level + ROAM_BELOW;
      });
      if (!list.length) return null;
      const weight = (k) => REGIONAL_ODDS[REGIONALS[k].tier];
      let roll = Math.random() * list.reduce((n, k) => n + weight(k), 0);
      kind = list.find((k) => (roll -= weight(k)) < 0) ?? list[0];
    }
    if (!this.enemyCanStand(x, z, bodyOf(kind))) return null;
    return this.spawnWild(x, z, kind, null, regionalLevel(kind, band));
  }

  // A floor in the dark under rock, 10 to 20 tiles from someone underground: something stirs there.
  // Only where no torch, lamp, lantern or fire is within six tiles, and where it has room to stand.
  trySpawnCaveEnemy() {
    const p = this.player, a = Math.random() * Math.PI * 2, r = 10 + Math.random() * 10;
    const x = Math.floor(p.x + Math.cos(a) * r), z = Math.floor(p.z + Math.sin(a) * r), t = this.gen.tile(x, z);
    if (t.water || t.lava) return null;
    const kind = this.day >= 4 && Math.random() < 0.22 ? 'brute' : 'gloomling';
    const floors = surfaces(t).filter((s) => Math.abs(s - p.y) <= 6 && this.world.coveredAt(x, z, s) && ceilingAbove(t, s + 0.01) - s >= heightOfKind(kind));
    if (!floors.length) return null;
    const y = floors[(Math.random() * floors.length) | 0];
    if (!this.enemyCanStand(x + 0.5, z + 0.5, bodyOf(kind), y)) return null;
    if (this.world.lights().some((l) => Math.hypot(l.x - x, l.z - z) <= 6 && Math.abs(l.y - y) <= 3) || this.world.glowNear(x, z, y, 6)) return null;
    // not in a pocket of rock that is sealed off from the player: from there it could never come
    const route = this.routeTo(x, z, y, Math.floor(p.x), Math.floor(p.z), kind);
    const end = route.length ? route[route.length - 1] : [x, z];
    if (Math.hypot(end[0] - Math.floor(p.x), end[1] - Math.floor(p.z)) > 1.5) return null;
    const lv = wildSpawnLevel(this.gen.regionAt(x, z), kind, this.progress.level);
    const e = this.spawnWild(x + 0.5, z + 0.5, kind, y, lv);
    if (!e) return null; // kept away by the Fear Aura
    e.cave = true;
    return e;
  }

  // A snapper appears out in the deep while you are swimming in the sea.
  trySpawnSeaEnemy() {
    const p = this.player, a = Math.random() * Math.PI * 2, r = 9 + Math.random() * 6;
    const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
    const t = this.gen.tile(Math.floor(x), Math.floor(z));
    if (!t.salt || t.boiling || t.bed > -2.5) return null; // nothing lives in the boiling sea
    const lv = wildSpawnLevel(this.gen.regionAt(x, z), 'snapper', this.progress.level);
    const e = this.spawnWild(x, z, 'snapper', null, lv);
    if (!e) return null; // kept away by the Fear Aura
    e.y = seaSubmergeY('snapper', t.bed);
    return e;
  }

  // The keeper of a cave's heart stirs when the player comes within KEEPER_WAKE of it, if its hoard is still
  // there and it has not been brought down: a golem of triple strength, standing among the spires.
  updateHearts(dt) {
    if ((this.heartTimer -= dt) > 0) return;
    this.heartTimer = 0.5;
    if (!this.rules.enemies) return; // a world with no hostile creatures has no keepers either
    const p = this.player;
    for (const h of this.gen.heartsNear(p.x, p.z, KEEPER_WAKE)) {
      const key = h.x + ',' + h.z;
      if (this.hearts.get(key) === 'down' || this.world.get(h.x, h.z)?.t !== 'treasure_chest') continue; // brought down, or the hoard already taken
      if (this.enemies.some((e) => e.keeper === key)) continue;
      const y = this.gen.tile(h.x, h.z).h;
      for (let k = 0; k < 40; k++) {
        const a = (k / 8) * Math.PI * 2, r = 1.5 + (k % 5); // rings of eight, from near the chest outward
        const x = h.x + 0.5 + Math.cos(a) * r, z = h.z + 0.5 + Math.sin(a) * r;
        // on the cave's own floor, at the heart's height with room to stand: never in the rock round it
        const t = this.gen.tile(Math.floor(x), Math.floor(z));
        if (!t.cave || t.water || Math.abs(t.h - y) > 1 || floorFor(t, y, stepOf('golem')) === null || ceilingAbove(t, y + 0.01) - y < heightOfKind('golem')) continue;
        if (!this.enemyCanStand(x, z, bodyOf('golem'), y)) continue;
        const e = this.spawnEnemy(x, z, 'golem', y);
        scaleEnemyToLevel(e, wildSpawnLevel(this.gen.regionAt(x, z), 'golem', this.progress.level));
        e.hp *= 3;
        e.maxHp = e.hp;
        e.keeper = key;
        e.cave = true;
        return;
      }
    }
  }

  removeEnemy(e) {
    const i = this.enemies.indexOf(e);
    if (i < 0) return;
    if (e.keeper && e.hp <= 0) this.hearts.set(e.keeper, 'down'); // the keeper of a heart is down for good
    this.enemies.splice(i, 1);
    // a great creature gone: slain (back after its days), or gone home with its wounds
    if (e.home?.startsWith('hidden:')) this.hiddenBeasts.gone(e);
    else if (e.home) this.territories.gone(e);
    if (e.disaster) this.disasters.gone(e);
    this.emit('enemygone', { x: e.x, z: e.z, kind: e.kind, slain: e.hp <= 0 }); // slain: it fell, not wandered off
  }

  updateEnemies(dt) {
    const p = this.player, night = this.isNight;
    const inDungeon = !!this.dungeons?.inside;
    // down in the Sunken Colosseum nothing beyond the rim can be seen or reach the pit: none is called up
    const inPit = !!this.colosseum?.inPit();
    const seaCount = this.enemies.filter((e) => ENEMY_KINDS[e.kind].sea).length;
    const inSea = !inDungeon && this.swimming && this.gen.tile(Math.floor(p.x), Math.floor(p.z)).salt;
    const crowd = this.rules.enemies; // 0 = a world with no hostile creatures
    if (inSea && crowd > 0 && seaCount < (night ? 2 : 1)) {
      this.seaTimer -= dt;
      if (this.seaTimer <= 0) {
        this.seaTimer = 14;
        this.trySpawnSeaEnemy();
      }
    }
    const golems = this.enemies.filter((e) => ENEMY_KINDS[e.kind].mountain).length;
    // the great creatures (at home, at a disaster or called out by a hunt) do not count against the night's spawns
    const great = this.enemies.filter((e) => isGreat(ENEMY_KINDS[e.kind].tier) && !ENEMY_KINDS[e.kind].sea).length;
    // the wanderers: one abroad at a time as well, not counting any that a hunt has called out
    const wanderers = this.enemies.filter((e) => ENEMY_KINDS[e.kind].wanderer && !e.quest && !e.home).length;
    if (!inDungeon && this.rules.enemies && this.day >= 2 && !wanderers && (this.wanderTimer -= dt) <= 0) {
      this.wanderTimer = WANDER_EVERY;
      if (Math.random() < 0.4) this.trySpawnWanderer();
    }
    // and the roaming denizens of the country underfoot: one abroad at a time, by day and by night
    const roamers = this.enemies.filter((e) => ENEMY_KINDS[e.kind].denizen && !ENEMY_KINDS[e.kind].regional && !e.quest && !e.home && !e.disaster).length;
    if (!inDungeon && this.rules.enemies && this.day >= 2 && !roamers && (this.denizenTimer -= dt) <= 0) {
      this.denizenTimer = DENIZEN_EVERY;
      if (Math.random() < 0.5) this.trySpawnDenizen();
    }
    // and the regional creatures of the country underfoot, one abroad at a time as well
    const regionals = this.enemies.filter((e) => ENEMY_KINDS[e.kind].regional && !e.quest && !e.home && !e.disaster).length;
    if (!inDungeon && !inPit && this.rules.enemies && this.day >= 2 && !regionals && (this.regionalTimer -= dt) <= 0) {
      this.regionalTimer = REGIONAL_EVERY;
      if (Math.random() < 0.6) this.trySpawnRegional();
    }
    // where the player has been goes in the journal too
    if (!inDungeon) this.revealForPlayer();
    if ((this.journalScan -= dt) <= 0) {
      this.journalScan = 2;
      const t = this.gen.tile(Math.floor(p.x), Math.floor(p.z));
      const place = t.water && t.salt ? 'ocean' : t.biome;
      if (!inDungeon && !this.journal.places.has(place)) {
        this.journal.places.add(place);
        this.questlines?.check();
      }
      // and so do the animals near enough to make out
      for (const a of this.wildlife.list) if (Math.hypot(a.x - p.x, a.z - p.z) < NOTICE) this.noteCreature(a.kind, WILDLIFE[a.kind].name);
    }
    const here = this.gen.tile(Math.floor(p.x), Math.floor(p.z)).biome;
    if (!inDungeon && !inPit && ['mountain', 'snow', 'winter', 'ash', 'volcano'].includes(here) && crowd > 0 && golems < Math.max(1, Math.round(2 * crowd))) {
      this.golemTimer -= dt;
      if (this.golemTimer <= 0) {
        this.golemTimer = 16;
        const a = Math.random() * Math.PI * 2, r = 12 + Math.random() * 6;
        const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
        const tile = this.gen.tile(Math.floor(x), Math.floor(z));
        const kind = tile.frost > 0 ? 'frostprowler' : tile.heat > 0 ? 'kilncrab' :
          ['mountain', 'snow'].includes(tile.biome) ? 'golem' : null;
        if (kind && !tile.lava && this.enemyCanStand(x, z)) {
          this.spawnWild(x, z, kind, null, wildSpawnLevel(this.gen.regionAt(x, z), kind, this.progress.level));
        }
      }
    }
    // dark caves breed their own, at any hour, for someone who is underground (outside structured dungeons)
    const caves = this.enemies.filter((e) => e.cave).length;
    if (!inDungeon && !inPit && crowd > 0 && caves < Math.max(1, Math.round(3 * crowd)) && this.world.coveredAt(Math.floor(p.x), Math.floor(p.z), p.y)) {
      this.caveTimer = (this.caveTimer ?? 6) - dt;
      if (this.caveTimer <= 0) {
        this.caveTimer = 8;
        this.trySpawnCaveEnemy();
      }
    }
    // the first night is quiet, to give a new player time to find their feet
    if (!inDungeon && !inPit && night && this.day >= 2 && this.enemies.length - seaCount - golems - great - caves < Math.round(Math.min(8, 2 + Math.floor(this.day / 2)) * crowd)) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnTimer = 5;
        this.trySpawnEnemy();
      }
    }
    if ((this.standAge -= dt) <= 0) {
      this.standAge = 0.5;
      this.standTiles.clear();
      this.fireTiles.clear();
    }
    for (const e of [...this.enemies]) {
      // a training dummy in the dev arena (dev/arena.js): it stands where it was put, never strikes, never falls
      if (e.dummy) {
        e.hp = e.maxHp ?? ENEMY_KINDS[e.kind].hp;
        continue;
      }
      // the Unmade Titan on its throne (finale.js): it sits, and nothing harms it, until woken; then it
      // stands its ground until it has risen
      if (e.seated || e.rise < 1) {
        e.hp = e.maxHp ?? ENEMY_KINDS[e.kind].hp;
        this.finale.hold(e, dt);
        continue;
      }
      this.repelCreatureFromWard(e);
      const away = Math.hypot(p.x - e.x, p.z - e.z); // from the player, whoever it is after
      const sea = !!ENEMY_KINDS[e.kind].sea;
      const spec = ENEMY_KINDS[e.kind];
      // a great creature at home keeps to its cleared arena: once the player steps inside, it locks on immediately
      const home = e.home && !e.disaster && !e.unleashed ? this.territories.byKey(e.home) : null;
      const arenaR = home?.radius ?? TERRITORY_RADIUS; // its arena grows with its size (see arenaRadius)
      // one angered by Conqueror's Will comes for the player at any hour, wherever they stand (though one
      // at home still keeps to its own ground)
      const enraged = e.rage > 0;
      if (e.provoked > 0) e.provoked = Math.max(0, e.provoked - dt);
      const inArena = home ? Math.hypot(p.x - home.x, p.z - home.z) <= arenaR : false;
      const inside = !home || enraged || inArena;
      // land creatures hunt at night; sea creatures hunt swimmers (and great sea bosses hunt boats/ships/subs too) plus capable aerial intruders
      const great = isGreat(spec.tier);
      const boss = great || !!e.dungeon?.isBoss;
      const guardingBoss = boss && !e.unleashed && !e.disaster;
      // The spawn is the safe spot chosen for the seal, territory or boss chamber.
      const guardPost = guardingBoss ? (e.guardPost ??= { x: e.x, z: e.z }) : null;
      const roams = spec.mountain || spec.mythic || spec.wanderer || spec.denizen || e.cave || e.raid || e.unleashed || e.arena || this.raids?.crumbled; // abroad at any hour
      const hereTile = this.gen.tile(Math.floor(p.x), Math.floor(p.z));
      const inSeaDomain = this.swimming || (great && !!this.vehicle && !this.vehicle.air && hereTile.water && hereTile.salt);
      const airOverSea = this.inAir && (hereTile.water || !!home) && (canAttackAir(e.kind, spec) || (!this.vehicle && p.y <= WATER_Y + 3.5));
      const wants = (enraged && !sea) || ((sea ? (inSeaDomain || airOverSea) : roams ? true : night) && inside);
      const canFly = canFlyKind(e.kind);
      const throwShot = throwShotOf(e.kind);
      const canHitAir = !!(guardingBoss || spec.ranged || throwShot || canFly);
      // someone far above or below a ground-only beast is out of its reach, whereas flyers, shooters, and throwers engage up to 42 tiles high
      const high = !sea && Math.abs(p.y - e.y) >= (canHitAir ? 42 : HUNT_HEIGHT);
      if (away < NOTICE) this.noteCreature(e.kind);
      // what it is after: you, or a villager or soldier nearer to it than you are (never, for one at home)
      const prey = wants && !sea && !home && !e.disaster && !guardingBoss && !enraged ? this.villagers.preyNear(e, away) : null, quarry = prey ?? p;
      const hunting = wants && (!high || !!prey);
      // Stepping inside a boss arena triggers full-arena aggro; outside, bosses disengage cleanly.
      const sightRange = home
        ? Math.max(TERRITORY_RADIUS * 2.5, arenaR * 2.1)
        : (e.raid ? 48 : e.provoked > 0 || enraged ? 28 : (sea ? 18 : spec.mythic || spec.wanderer || spec.denizen ? 20 : spec.mountain ? 18 : 16));
      const qy = prey ? prey.y ?? this.ground(prey.x, prey.z) : p.y; // the height of whatever it is after
      const giant = isGiant(e.kind);
      const quarryElevated = Math.abs(qy - e.y) > (giant ? GIANT_REACH_HEIGHT : canFly ? 2.2 : 1.3);
      const rangedFireRange = home ? (quarryElevated ? Math.max(24, TERRITORY_RADIUS) : 18) : (quarryElevated ? 20 : 12);
      const throwFireRange = home ? Math.max(24, TERRITORY_RADIUS) : 18;
      const dx = quarry.x - e.x, dz = quarry.z - e.z, d = Math.hypot(dx, dz);
      const body = bodyOf(e.kind);
      // one at home never sets foot outside its territory, chasing or wandering
      const keep = (x, z) => (!home || Math.hypot(x - home.x, z - home.z) <= arenaR) && !this.creatureWardBlocks(e, x, z);
      const canStand = (x, z) => keep(x, z) && (sea ? this.deepAt(x, z) : this.enemyCanGo(e.y, x, z, body, e.kind));
      // a great creature on land is a giant: it goes straight at what it wants, over trees and rocks,
      // and knocks down whatever blocks it (giants.js); the rest find their way round
      const toward = (gx, gz) => {
        if (!giant) return this.chase(e, gx, gz, dt);
        const gd = Math.hypot(gx - e.x, gz - e.z) || 1;
        return [(gx - e.x) / gd, (gz - e.z) / gd];
      };
      const strikeAt = reachOf(e.kind);
      // daylight burns the night creatures away (scaled so high-region night foes still burn cleanly at dawn), unless rock covers them
      const sunBurn = Math.max(3, (e.maxHp ?? spec.hp) * 0.5);
      if (!night && !sea && !roams && !this.world.coveredAt(Math.floor(e.x), Math.floor(e.z), e.y)) e.hp -= dt * sunBurn;
      // and so does the light of a lighthouse, or of a tower restored, on one that was inside it already
      if (!sea && !e.disaster && !e.home && !e.arena && this.gen.litNear(Math.floor(e.x), Math.floor(e.z))) e.hp -= dt * sunBurn;
      if (e.poison > 0) {
        // venom or fire from an enhanced weapon: a point of damage a second, and the kill still counts
        e.poison -= dt;
        this.harmEnemy(e, dt);
        if (e.hp <= 0) {
          this.killEnemy(e);
          continue;
        }
      }
      // the creature of a disaster goes its own way: into the place it has come to wreck
      if (e.disaster) {
        if (e.hp <= 0) this.removeEnemy(e);
        else this.disasters.move(e, dt);
        continue;
      }
      // Stepping outside a boss's circular arena immediately restores its health, gates, and skills.
      if (home && !inside && great && e.hp > 0) this.resetArenaBoss(e, spec);
      // gone from sight: for one at home, once the player is that far from its territory, so that it
      // may roam to the far side of it without vanishing
      if (e.hp <= 0 || (!e.arena && (home ? Math.hypot(p.x - home.x, p.z - home.z) : away) > (e.dungeon ? 140 : e.raid ? 110 : e.unleashed ? 96 : arenaR + 23))) { // 48 for the smallest arena, further out for a bigger one
        this.removeEnemy(e);
        continue;
      }
      if (e.slow > 0) e.slow -= dt;
      // a great creature fights as a boss (bossfight.js): each gate it has passed makes it faster on its
      // feet and quicker to strike again, and it stands its ground while it winds up a slam or a roar
      const winding = e.windup > 0;
      if (boss) {
        if (e.rally > 0) e.rally = Math.max(0, e.rally - dt);
        if (e.engaged > 0) e.engaged = Math.max(0, e.engaged - dt);
        if (e.skillShow > 0) e.skillShow = Math.max(0, e.skillShow - dt);
        if (winding) e.windup = Math.max(0, e.windup - dt);
      }
      const pace = (e.slow > 0 ? 0.5 : 1) * (great ? furySpeed(e) : 1); // chilled creatures move at half speed
      const recover = great ? furyPace(e) : 1;
      e.cool -= dt;
      if (e.poise > 0) e.poise -= dt; // the stagger guard wears off (see woundEnemy)
      e.strike = Math.max(0, (e.strike ?? 0) - dt);
      if (e.clawStrike && !e.strike) e.clawStrike = false;
      // wild: it is charging at what it hunts, or has been unleashed (a giant on the rampage flattens the country)
      // Frame-0 Fear Aura deterrence: any cowed or Rare-repelled creature inside the aura flees immediately
      // and can never sneak in a melee hit or ranged shot between 0.5s aura pulses.
      if (!e.disaster && this.fear?.isCowed?.(e)) {
        e.fear = Math.max(e.fear ?? 0, FEAR_FLEE);
      }
      const clawReady = (e.kind === 'manticore' || e.kind === 'stormmare') && !e.flying && hunting && !winding && e.cool <= 0 &&
        e.stun <= 0 && !(e.fear > 0) && Math.abs(qy - e.y) <= (giant ? GIANT_REACH_HEIGHT : 1.1) &&
        Math.hypot(d, qy - e.y) < strikeAt && !this.campWardAt(quarry.x, quarry.z, qy) &&
        this.canSee(e.x, e.y + 1, e.z, quarry.x, qy + 1, quarry.z);
      let mx = 0, mz = 0, knocked = false, wild = !!e.unleashed;
      if (winding) {
        // rearing up to slam or roar: it does not move, and nothing knocks it aside
        e.stun = 0;
      } else if (e.stun > 0) {
        // knocked back by a hit
        knocked = true;
        e.stun -= dt;
        mx = e.kx * dt;
        mz = e.kz * dt;
      } else if (e.fear > 0) {
        // terrified by Will: flee away from the player
        e.fear -= dt;
        const fx = e.x - p.x, fz = e.z - p.z, fd = Math.hypot(fx, fz) || 1;
        mx = (fx / fd) * spec.speed * 1.25 * pace * dt;
        mz = (fz / fd) * spec.speed * 1.25 * pace * dt;
      } else if (clawReady) {
        e.dir = Math.atan2(-dz, dx);
      } else if (guardPost) {
        const dist = Math.hypot(guardPost.x - e.x, guardPost.z - e.z);
        if (dist > 0.2) {
          const [ux, uz] = sea
            ? [(guardPost.x - e.x) / dist, (guardPost.z - e.z) / dist]
            : toward(guardPost.x, guardPost.z);
          const step = Math.min(dist, spec.speed * pace * dt);
          mx = ux * step;
          mz = uz * step;
        }
      } else if (spec.ranged && hunting && d < sightRange) {
        // keep preferred firing distance: close in across the arena when far, back off when near, and fire in range
        if (home && great && !prey) e.engaged = Math.max(e.engaged ?? 0, 2);
        const dir = d > 8 ? 1 : d < 4.5 ? -1 : 0;
        if (dir > 0) wild = true;
        const [ux, uz] = dir > 0 ? toward(quarry.x, quarry.z) : [(dx / (d || 1)) * dir, (dz / (d || 1)) * dir];
        mx = ux * spec.speed * pace * dt;
        mz = uz * spec.speed * pace * dt;
        const shotOriginY = e.y + 0.6 + Math.max(0, spec.size - 1) * 2.2;
        if (d < rangedFireRange && e.cool <= 0 && this.canSee(e.x, shotOriginY, e.z, quarry.x, qy + 0.7, quarry.z)) {
          e.cool = 2.6 * recover;
          e.strike = 0.35;
          this.fireCreatureShot(e, spec, spec.shot ?? 'spit', quarry, qy, home);
        }
      } else if (hunting && d < sightRange && d > strikeAt * 0.63) {
        if (home && great && !prey) e.engaged = Math.max(e.engaged ?? 0, 2);
        // creatures on foot find their way round walls, trees, water and cliffs
        const [ux, uz] = sea || (canFly && (e.flying || qy > e.y + 1.4)) ? [dx / (d || 1), dz / (d || 1)] : toward(quarry.x, quarry.z);
        mx = ux * spec.speed * pace * dt;
        mz = uz * spec.speed * pace * dt;
        wild = true;
      } else if ((high && !hunting) || d >= sightRange || (home && !inside)) {
        // idle wander: when disengaging from combat outside its arena, retreat toward arena centre;
        // otherwise patrol freely across the cleared arena without ever stepping beyond it.
        const distHome = home ? Math.hypot(e.x - home.x, e.z - home.z) : 0;
        if (home && !inside && ((e.engaged > 0 && distHome > 6) || distHome > arenaR - 1.5)) {
          const [ux, uz] = sea ? [(home.x - e.x) / (distHome || 1), (home.z - e.z) / (distHome || 1)] : toward(home.x, home.z);
          mx = ux * spec.speed * 0.75 * pace * dt;
          mz = uz * spec.speed * 0.75 * pace * dt;
        } else {
          if ((e.wait -= dt) <= 0) {
            e.wait = 2 + Math.random() * 3;
            if (home) {
              const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * arenaR * 0.8;
              e.tx = home.x + Math.cos(a) * r;
              e.tz = home.z + Math.sin(a) * r;
            } else {
              e.tx = e.x + (Math.random() - 0.5) * 8;
              e.tz = e.z + (Math.random() - 0.5) * 8;
            }
          }
          const wx = e.tx - e.x, wz = e.tz - e.z, wd = Math.hypot(wx, wz);
          if (wd > 0.2) {
            mx = (wx / wd) * dt;
            mz = (wz / wd) * dt;
          }
        }
      }
      let moved = mx !== 0 || mz !== 0;
      const baseLandY = sea
        ? e.y
        : giant
          ? giantFloor(this, e)
          : (this.enemyFloor(e.y, e.x, e.z, e.kind) ?? floorBelow(this.gen.tile(Math.floor(e.x), Math.floor(e.z)), e.y));
      const wantAir = !guardingBoss && !e.vault && canFly && hunting && !sea && !e.disaster && d < sightRange && (
        qy > baseLandY + 1.4 ||
        (e.flying && qy > baseLandY + 0.6) ||
        (!giant && moved && !canStand(e.x + mx, e.z + mz))
      );
      if (wantAir || e.flying) {
        e.flying = true;
        if (mx || mz) {
          const airClear = (x, z) => keep(x, z) && !rockAt(this.gen.tile(Math.floor(x), Math.floor(z)), e.y + 0.8);
          const ox = e.x, oz = e.z;
          if (mx && airClear(e.x + mx, e.z)) e.x += mx;
          if (mz && airClear(e.x, e.z + mz)) e.z += mz;
          moved = e.x !== ox || e.z !== oz;
        }
        const postFloor = giant ? giantFloor(this, e) : (this.enemyFloor(e.y, e.x, e.z, e.kind) ?? floorBelow(this.gen.tile(Math.floor(e.x), Math.floor(e.z)), e.y));
        const goalY = wantAir ? Math.max(postFloor, qy) : postFloor;
        const climb = Math.max(4, spec.speed * 1.8) * dt;
        const previousY = e.y;
        e.y += Math.max(-climb, Math.min(climb, goalY - e.y));
        if (this.creatureWardBlocks(e, e.x, e.z)) e.y = previousY;
        if (!wantAir && e.y <= postFloor + 0.05) {
          e.y = postFloor;
          delete e.flying;
        }
      } else if (giant && e.vault) {
        moved = vaultStep(this, e, dt); // a loose giant on its way over a wall (giants.js)
      } else if (giant) {
        const len = Math.hypot(mx, mz);
        if (knocked) {
          // thrown back by a blow: only onto open ground, and it breaks nothing
          moved = !!len && keep(e.x + mx, e.z + mz) && giantClear(this, e.x + mx, e.z + mz, body, e.kind, e);
          if (moved) {
            e.x += mx;
            e.z += mz;
          }
        } else if (len) moved = giantStep(this, e, mx / len, mz / len, len, dt, keep, wild);
      } else {
        const ox = e.x, oz = e.z;
        if (mx && canStand(e.x + mx, e.z)) e.x += mx;
        if (mz && canStand(e.x, e.z + mz)) e.z += mz;
        moved = e.x !== ox || e.z !== oz;
      }
      let reach = d;
      if (sea) {
        // rise or sink toward the swimmer/boat while keeping sea bosses fully submerged beneath WATER_Y
        const bed = this.gen.tile(Math.floor(e.x), Math.floor(e.z)).bed ?? -1;
        const want = hunting && d < (great ? TERRITORY_RADIUS * 2 : 14) ? Math.min(WATER_Y - 0.1, p.y + 0.4) : null;
        const goal = seaSubmergeY(e.kind, bed, want);
        e.y += Math.max(-2 * dt, Math.min(2 * dt, goal - e.y));
        const top = e.y + (great ? hitBodyOf(e.kind).h : 0.6);
        const py = p.y + 0.4;
        const dy = p.y <= WATER_Y + 2.5 && (this.vehicle && !this.vehicle.air)
          ? Math.max(0, (p.y - 0.9) - WATER_Y)
          : (py > top ? py - top : py < e.y ? e.y - py : 0);
        reach = Math.hypot(d, dy);
      } else if (!e.flying && !e.vault) {
        if (giant) e.y = giantFloor(this, e);
        else e.y = this.enemyFloor(e.y, e.x, e.z, e.kind) ?? floorBelow(this.gen.tile(Math.floor(e.x), Math.floor(e.z)), e.y);
      }
      this.repelCreatureFromWard(e);
      e.moving = moved;
      if (mx || mz) e.dir = Math.atan2(-mz, mx);
      const meleeVertical = sea ? (p.y <= WATER_Y + 3.5) : (Math.abs(qy - e.y) <= (giant ? GIANT_REACH_HEIGHT : e.flying ? 2.2 : 1.1));
      if (guardingBoss && hunting && d < sightRange && !winding && !moved && e.stun <= 0 && !(e.fear > 0)) {
        e.engaged = Math.max(e.engaged ?? 0, 2);
        if (d > 0.05) e.dir = Math.atan2(-dz, dx);
        if (!clawReady && (spec.ranged || d >= strikeAt || !meleeVertical)) this.fireBossShot(e, spec, quarry, qy, home, recover);
      }
      // Secondary thrown attacks (boulders from golems/giants, gale gusts from winged beasts, brine jets from sea bosses)
      // engage players who enter the creature's domain in the air, across water, on cliffs, or out of melee reach.
      if (!guardingBoss && !spec.ranged && throwShot && hunting && !winding && e.stun <= 0 && (e.fear ?? 0) <= 0 && e.cool <= 0 && d < throwFireRange) {
        const inMeleeVertical = sea ? (p.y <= WATER_Y + 2.5) : (Math.abs(qy - e.y) <= (giant ? GIANT_REACH_HEIGHT : e.flying ? 2.2 : 1.1));
        const outOfMelee = !inMeleeVertical || (!moved && d > strikeAt) || d >= Math.max(strikeAt * 1.65, 5.5);
        const shotOriginY = e.y + 0.6 + Math.max(0, spec.size - 1) * 2.2;
        if (outOfMelee && this.canSee(e.x, shotOriginY, e.z, quarry.x, qy + 0.7, quarry.z)) {
          if (home && great && !prey) e.engaged = Math.max(e.engaged ?? 0, 2);
          e.cool = 2.6 * recover;
          e.strike = 0.35;
          this.fireCreatureShot(e, spec, throwShot, quarry, qy, home);
        }
      }
      // Every boss (land and sea great creatures) cycles through its 4 distinct telegraphed skills
      // while fighting the player (see bossfight.js): Impact, Charge/Line, Donut Nova, and Cataclysm.
      const skillRange = home ? TERRITORY_RADIUS * 2 : 18;
      const skillReachable = sea || Math.abs(qy - e.y) <= GIANT_REACH_HEIGHT + 1 || (canAttackAir(e.kind, spec) && Math.abs(qy - e.y) <= 36);
      if (boss && hunting && !prey && d < skillRange && !winding && e.stun <= 0 && !(e.fear > 0) && skillReachable && (!guardingBoss || !moved)) {
        e.engaged = Math.max(e.engaged ?? 0, 2);
        e.slamIn = (e.slamIn ?? skillEveryOf(e.kind) * (0.5 + Math.random() * 0.5)) - dt;
        if (e.slamIn <= 0) {
          e.slamIn = skillEveryOf(e.kind) * recover * (0.85 + Math.random() * 0.3);
          this.castBossSkill(e, spec, p, home);
        }
      }
      // a creature cannot reach someone on another floor, or with rock between them
      if (clawReady || (hunting && !spec.ranged && !winding && reach < strikeAt && e.cool <= 0 && e.stun <= 0 && (e.fear ?? 0) <= 0 &&
        meleeVertical && !this.campWardAt(quarry.x, quarry.z, qy) && (sea || this.canSee(e.x, e.y + 1, e.z, quarry.x, qy + 1, quarry.z)))) {
        e.cool = 1.3 * recover;
        e.strike = 0.35;
        if (clawReady) e.clawStrike = true;
        const ax = quarry.x, az = quarry.z;
        if (prey) this.villagers.hurt(prey, spec.damage);
        else this.hurt(spec.damage * this.rules.enemyDamage, e);
        // its crater is reckoned from its own feet when what it hit is down below them (in the last one)
        if (giant && !e.flying) giantAttackBreakLandscape(this, e, ax, Math.max(qy, e.y), az, 1, !!prey);
      }
    }
  }

  /**
   * How: Uses the boss's ranged shot or a boulder, with a clear sightline and attack cooldown.
   * Why: Bosses must be able to defend their post beyond melee reach.
   * Benefits: Projectiles use the normal combat, animation, and terrain collision rules.
   * @param {Object} boss - Firing boss.
   * @param {Object} spec - Boss attack damage, size and ranged shot.
   * @param {Object} target - Target position.
   * @param {number} targetY - Height of the target's feet.
   * @param {Object|null} [home=null] - Arena descriptor.
   * @param {number} [recover=1] - Cooldown multiplier.
   * @returns {boolean} Whether the boss fired.
   */
  fireBossShot(boss, spec, target, targetY, home = null, recover = 1) {
    const tile = this.gen.tile(Math.floor(boss.x), Math.floor(boss.z));
    const origin = Math.min(boss.y + 0.6 + Math.max(0, spec.size - 1) * 2.2, ceilingAbove(tile, boss.y) - 0.25);
    if (boss.cool > 0 || !this.canSee(boss.x, origin, boss.z, target.x, targetY + 0.7, target.z)) return false;
    boss.cool = 2.6 * recover;
    boss.strike = 0.35;
    this.fireCreatureShot(boss, spec, spec.ranged ? spec.shot ?? 'spit' : 'boulder', target, targetY, home, 1, origin);
    return true;
  }

  /**
   * Launches a 3D creature projectile (or fan volley) toward a ground, sea, or airborne quarry.
   *
   * How: Computes the 3D vector from the creature's head/throwing origin to `quarry` at height `qy + 0.7`,
   * normalizes by true 3D distance `d3` so steep vertical shots keep exact `SHOT_SPEED`, and pushes
   * one or more fanned projectiles with lifespan scaled to reach targets across domains.
   * Why: Previously enemy shots divided `dy` by horizontal distance `d`, causing extreme vertical speed
   * spikes above the creature and expiring before reaching high-altitude flying players.
   * Benefits:
   * - Shared single helper for primary ranged shooters, boulder/element throwers, and aerial boss skills.
   * - Accurate 3D intercept trajectories across land, sea, and sky.
   *
   * @param {object} e - Firing creature entity.
   * @param {object} spec - Creature specification from `ENEMY_KINDS`.
   * @param {string} shot - Projectile type key in `SHOT_SPEED` / `SHOT_LOOKS`.
   * @param {{ x: number, z: number }} quarry - Target entity or position.
   * @param {number} qy - Target base Y coordinate.
   * @param {{ x: number, z: number }|null} [home=null] - Optional boss territory center.
   * @param {number} [damageScale=1] - Optional multiplier on `spec.damage`.
   * @param {number} [originY] - Override when the ceiling forces a lower launch point.
   * @returns {void}
   */
  fireCreatureShot(e, spec, shot, quarry, qy, home = null, damageScale = 1, originY = undefined) {
    const dx = quarry.x - e.x, dz = quarry.z - e.z;
    const from = originY ?? (e.y + 0.6 + Math.max(0, spec.size - 1) * 2.2);
    const aim = qy + 0.7;
    const dy = aim - from;
    const d3 = Math.hypot(dx, dy, dz) || 1;
    const fast = SHOT_SPEED[shot] ?? 10;
    const volley = VOLLEYS[e.kind] ?? 1;
    const rangeCap = Math.max(22, home ? TERRITORY_RADIUS * 1.4 : 20, d3 + 8);
    const dirX = dx / d3, dirY = dy / d3, dirZ = dz / d3;
    for (let i = 0; i < volley; i++) {
      const turn = (i - (volley - 1) / 2) * 0.2, cos = Math.cos(turn), sin = Math.sin(turn);
      const vx = (dirX * cos - dirZ * sin) * fast;
      const vz = (dirX * sin + dirZ * cos) * fast;
      this.projectiles.push({
        x: e.x, z: e.z, y: from,
        vx, vz, vy: dirY * fast,
        life: Math.max(1.2, rangeCap / fast),
        damage: (spec.damage * damageScale) / (volley > 1 ? 2 : 1),
        shot, src: e.kind, by: e,
        big: 1 + Math.max(0, spec.size - 1) * 0.6,
      });
    }
    this.emit('spit', { x: e.x, z: e.z, shot });
  }

  // Is there open air along this line, for a blow or a shot? Rock in the way stops it.
  canSee(x0, y0, z0, x1, y1, z1) { return lineOpen(this.gen, x0, y0, z0, x1, y1, z1); }

  // Does a shot in flight meet something solid: a wall built on the ground or on a floor of rock, or
  // the rock itself (a cliff, the roof of a cave, the ground)?
  shotBlocked(s) {
    const tx = Math.floor(s.x), tz = Math.floor(s.z);
    if (OBJECTS[this.world.get(tx, tz)?.t]?.block || rockAt(this.gen.tile(tx, tz), s.y)) return true;
    for (const l of this.world.seatsAt(tx, tz)) {
      const base = seatY(l);
      if (OBJECTS[this.world.getAt(tx, tz, l)?.t]?.block && s.y >= base && s.y < base + STOREY) return true;
    }
    return false;
  }

  // Spit in flight: it stops at walls and rock and hurts the player, or a villager, if it lands.
  updateProjectiles(dt) {
    const p = this.player;
    const isAir = this.inAir;
    const airHull = !!(this.vehicle?.air || this.flying);
    for (const s of [...this.projectiles]) {
      const nx = s.x + s.vx * dt, ny = s.y + (s.vy ?? 0) * dt, nz = s.z + s.vz * dt;
      const shotRadius = 0.45 * (s.big ?? 1);
      if (this.isNight && campWardCrosses(this.gen.camp, s.x, s.y, s.z, nx, ny, nz, shotRadius)) {
        this.projectiles.splice(this.projectiles.indexOf(s), 1);
        continue;
      }
      s.x = nx;
      s.y = ny;
      s.z = nz;
      s.life -= dt;
      const hitR = airHull ? 1.45 : 0.55 + Math.max(0, (s.big ?? 1) - 1) * 0.25;
      const dy = s.y - p.y;
      const hit = Math.hypot(s.x - p.x, s.z - p.z) < hitR && dy > (isAir ? -0.55 : -0.5) && dy < (isAir ? PLAYER_HEIGHT + 1.15 : 1.9);
      const wall = this.shotBlocked(s);
      const struck = hit || wall ? null : this.villagers.list.find((v) => Math.hypot(s.x - v.x, s.z - v.z) < 0.5 && Math.abs(s.y - (v.y ?? this.ground(v.x, v.z)) - 0.7) < 1.2);
      if (hit) this.hurt(s.damage * this.rules.enemyDamage, s);
      if (struck) this.villagers.hurt(struck, s.damage);
      if ((hit || struck || wall) && s.by && isGiant(s.src)) giantAttackBreakLandscape(this, s.by, s.x, s.y, s.z, 0.85, !hit);
      if (hit || struck || wall || s.life <= 0) this.projectiles.splice(this.projectiles.indexOf(s), 1);
    }
  }

  // ---- castle defences ----
  // The weapons on a castle's towers, and the archers on its walls, shoot at any creature that comes
  // within range, so the ground before a castle is a safe place to run to. A weapon turns to face what
  // it has in its sights and fires once it is on aim. What they kill leaves nothing behind.
  updateDefences(dt) {
    // Every shot homes on its creature. A cannon ball flies in an arc (lift: how far above its
    // straight line it is drawn) and bursts where it lands, hurting whatever is close.
    for (const b of [...this.bolts]) {
      if (b.free) {
        this.flyFree(b, dt);
        continue;
      }
      const e = b.target, gone = !this.enemies.includes(e);
      const dx = e.x - b.x, dy = e.y + 0.5 - b.y, dz = e.z - b.z, d = Math.hypot(dx, dy, dz) || 0.001;
      const step = (b.speed ?? WEAPONS.ballista.speed) * dt;
      if (gone || (b.life -= dt) <= 0) this.bolts.splice(this.bolts.indexOf(b), 1);
      else if (d > step) {
        Object.assign(b, { x: b.x + (dx / d) * step, y: b.y + (dy / d) * step, z: b.z + (dz / d) * step, vx: dx / d, vy: dy / d, vz: dz / d });
        if (b.arc) b.lift = b.arc * Math.sin(Math.PI * Math.min(1, Math.max(0, 1 - d / b.span)));
      } else {
        this.bolts.splice(this.bolts.indexOf(b), 1);
        this.defenderHit(e, b.hit ?? WEAPONS.ballista.hit, dx / d, dz / d);
        if (!b.splash) continue;
        for (const o of [...this.enemies]) {
          const r = Math.hypot(o.x - e.x, o.z - e.z);
          if (o !== e && r < b.blast) this.defenderHit(o, b.splash, (o.x - e.x) / (r || 1), (o.z - e.z) / (r || 1));
        }
        this.emit('blast', { x: e.x, y: e.y, z: e.z });
      }
    }
    // each weapon turns toward what it has in its sights, or back to face out over the wall
    for (const w of this.defences.values()) {
      const spec = WEAPONS[w.kind];
      w.shot += dt;
      w.cool = Math.max(0, w.cool - dt);
      if (w.target && (w.ruined || (w.target === this.player ? this.law.heat(w.castle) < TOWERS_AT : !this.enemies.includes(w.target)))) w.target = null;
      const t = w.target, want = t ? Math.atan2(t.x - w.x, t.z - w.z) : w.rest;
      w.yaw = turnToward(w.yaw, want, spec.turn * dt);
      w.pitch = t ? Math.atan2(w.y - t.y - 0.5, Math.hypot(t.x - w.x, t.z - w.z)) : 0;
      if (t && w.cool <= 0 && Math.abs(turnToward(w.yaw, want, Infinity) - w.yaw) < ON_AIM) this.fire(w);
    }
    if ((this.towerScan -= dt) > 0) return;
    this.towerScan = 0.25;
    this.refreshDefences();
    if (!this.enemies.length && !this.law.wanted.size) return;
    const p = this.player;
    for (const w of this.defences.values()) {
      if (w.ruined) continue; // a broken tower looses nothing
      const range = WEAPONS[w.kind].range, reach = (e) => Math.hypot(e.x - w.x, e.z - w.z);
      const sees = (e) => this.canSee(w.x, w.y + 0.3, w.z, e.x, e.y + 0.5, e.z); // a cliff or a hill can hide it
      // keep the one in its sights while it stays in range and in view; otherwise take the nearest in
      // view that the shots already in the air will not finish
      const t = w.target;
      if (t && t !== p && reach(t) < range && this.incoming(t) < t.hp && sees(t)) continue;
      let foe = null, best = range;
      for (const e of this.enemies) {
        const d = reach(e);
        if (d < best && !ENEMY_KINDS[e.kind].sea && this.incoming(e) < e.hp && sees(e)) {
          foe = e;
          best = d;
        }
      }
      // a castle that wants the player badly enough turns its towers on them too, if a shot would reach them
      if (this.law.heat(w.castle) >= TOWERS_AT && reach(p) < best && !this.vehicle?.air && this.clearShot({ x: w.x, y: w.y + 0.3, z: w.z })) foe = p;
      w.target = foe;
    }
  }

  // The weapons of the castles near the player, one per tower: where it turns (x, y, z), which way it
  // faces (yaw, and pitch: positive when aimed down), how long until it is loaded again (cool), the
  // seconds since it last fired (shot), what it has in its sights, and whether a disaster broke its
  // tower. Refreshed on every scan; it is what the renderer draws.
  refreshDefences() {
    const p = this.player, seen = new Set();
    for (const st of this.gen.settlementsNear(p.x, p.z, 240)) {
      if (st.kind !== 'castle') continue;
      for (const t of castleTowers(st)) {
        const key = t.x + ',' + t.z;
        if (!t.kind) continue; // a tower under a spire carries no weapon mount
        let w = this.defences.get(key);
        if (!w) {
          w = { key, kind: t.kind, tx: t.x, tz: t.z, x: t.x + 0.5, z: t.z + 0.5, y: this.gen.tile(t.x, t.z).h + t.top * STOREY + WEAPON_RISE,
            rest: t.rest, yaw: t.rest, pitch: 0, cool: 0, shot: Infinity, target: null, ruined: false, castle: st.key, might: castleMight(st, this.seed, p.spawn) };
          this.defences.set(key, w);
        }
        w.ruined = this.disasters.ruinedNear(t.x, t.z);
        seen.add(key);
      }
    }
    for (const key of [...this.defences.keys()]) if (!seen.has(key)) this.defences.delete(key);
  }

  // The damage of the shots already in the air toward this creature.
  incoming(e) {
    let n = 0;
    for (const b of this.bolts) if (b.target === e) n += b.hit ?? 0;
    return n;
  }

  // Loose a tower's weapon at what it has in its sights: a ballista bolt, or a cannon ball lobbed in an arc.
  // At the player, it flies straight to where they stood, as hard as a soldier of that castle strikes.
  fire(w) {
    const spec = WEAPONS[w.kind], t = w.target;
    w.cool = spec.reload;
    w.shot = 0;
    const x = w.x + Math.sin(w.yaw) * 0.7, y = w.y + 0.3, z = w.z + Math.cos(w.yaw) * 0.7;
    if (t === this.player) {
      const hit = soldierHit('soldier', rankLevel('soldier', w.might ?? 0)) * (spec.shot === 'ball' ? 1.6 : 1.2);
      this.looseAtPlayer({ x, y, z }, spec.shot, hit, spec);
      this.emit(spec.shot === 'ball' ? 'cannon' : 'bolt', { x, y, z, yaw: w.yaw });
      return;
    }
    const span = Math.hypot(t.x - x, t.y + 0.5 - y, t.z - z) || 1;
    this.bolts.push({ kind: spec.shot, x, y, z, vx: Math.sin(w.yaw), vy: 0, vz: Math.cos(w.yaw), target: t, life: 3, hit: spec.hit, speed: spec.speed,
      splash: spec.splash ?? 0, blast: spec.blast ?? 0, arc: spec.shot === 'ball' ? Math.min(4, span * 0.2) : 0, span, lift: 0 });
    this.emit(spec.shot === 'ball' ? 'cannon' : 'bolt', { x, y, z, yaw: w.yaw });
  }

  // An archer on a castle wall looses an arrow at a creature (from: where it leaves the bow).
  looseArrow(from, target, hit) {
    const span = Math.hypot(target.x - from.x, target.y + 0.5 - from.y, target.z - from.z) || 1;
    this.bolts.push({ kind: 'arrow', x: from.x, y: from.y, z: from.z, vx: (target.x - from.x) / span, vy: 0, vz: (target.z - from.z) / span,
      target, life: 2.5, hit, speed: ARROW_SPEED, arc: Math.min(1.5, span * 0.06), span, lift: 0 });
    this.emit('arrow', { x: from.x, z: from.z });
  }

  /**
   * Looses a free-flying projectile (`'arrow'`, `'bolt'`, or `'ball'`) at the player, with optional
   * velocity lead-aiming for anti-air spears, arrows, and arcane wand bolts intercepting flying
   * players or air vehicles.
   *
   * How: Computes target position `(tx, ty, tz)` — adding bounded velocity lead when `spec?.lead`
   * is true and the player or their air vehicle is moving — normalizes the 3D direction vector,
   * pushes into `this.bolts`, and emits `'arrow'` for arrow/spear shots.
   * Why: Enables Mercenaries and Guild Enforcers to engage airborne players on gliders,
   * helicopters, planes, or S+ rank flight rather than letting air vehicles trivialize hunts.
   * Benefits:
   * - Preserves straight-line castle archer shots when `spec?.lead` is omitted.
   * - Accurate anti-air interception with generous flight lifetime (`d / speed + 1.1`).
   *
   * @param {{ x: number, y: number, z: number }} from - Launch origin.
   * @param {'arrow'|'bolt'|'ball'} kind - Projectile kind.
   * @param {number} hit - Damage before player/vehicle armor.
   * @param {{ speed?: number, blast?: number, lead?: boolean, antiAir?: boolean }|null} [spec=null]
   */
  looseAtPlayer(from, kind, hit, spec = null) {
    const p = this.player, speed = spec?.speed ?? ARROW_SPEED;
    let tx = p.x, ty = p.y + 1, tz = p.z;
    if (spec?.lead) {
      const dist0 = Math.hypot(tx - from.x, ty - from.y, tz - from.z) || 1;
      const tLead = Math.min(0.65, dist0 / speed);
      const v = this.vehicle;
      const vx = v?.vx ?? p.vx ?? 0, vy = v?.vy ?? p.vy ?? 0, vz = v?.vz ?? p.vz ?? 0;
      tx += vx * tLead;
      ty += vy * tLead * 0.6;
      tz += vz * tLead;
    }
    const dx = tx - from.x, dy = ty - from.y, dz = tz - from.z, d = Math.hypot(dx, dy, dz) || 1;
    this.bolts.push({
      kind, free: true, antiAir: !!spec?.antiAir,
      x: from.x, y: from.y, z: from.z, vx: dx / d, vy: dy / d, vz: dz / d, speed, hit,
      blast: spec?.blast ?? 0, life: d / speed + (spec?.antiAir ? 1.1 : 0.6), lift: 0, flown: 0, clear: parapetClear(dx, dy, dz),
    });
    if (kind === 'arrow') this.emit('arrow', { x: from.x, z: from.z });
  }

  // Would a shot loosed from here at the player reach them, past the parapet it is loosed over?
  clearShot(from) {
    const p = this.player, dx = p.x - from.x, dy = p.y + 1 - from.y, dz = p.z - from.z, d = Math.hypot(dx, dy, dz) || 1;
    const pt = { x: 0, y: 0, z: 0 };
    for (let t = parapetClear(dx, dy, dz); t < d - 0.5; t += 0.25) {
      Object.assign(pt, { x: from.x + (dx / d) * t, y: from.y + (dy / d) * t, z: from.z + (dz / d) * t });
      if (this.arrowStop(pt)) return false;
    }
    return true;
  }

  // One frame of a shot loosed at the player: it strikes them if it passes through them, and stops
  // at the first wall, rock or water in its way. A cannon ball bursts, and hurts them if it is close.
  flyFree(b, dt) {
    const p = this.player, steps = Math.max(1, Math.ceil((b.speed * dt) / 0.25)), h = (b.speed * dt) / steps;
    let end = null;
    const isAir = !!(this.vehicle?.air || this.flying);
    const hitR = isAir ? 1.55 : 0.5;
    const hitLo = isAir ? -0.55 : -0.1;
    const hitHi = isAir ? PLAYER_HEIGHT + 1.25 : PLAYER_HEIGHT;
    for (let i = 0; i < steps && !end; i++) {
      b.x += b.vx * h;
      b.y += b.vy * h;
      b.z += b.vz * h;
      b.flown = (b.flown ?? 0) + h;
      if (Math.hypot(b.x - p.x, b.z - p.z) < hitR && b.y > p.y + hitLo && b.y < p.y + hitHi) end = 'player';
      else if (b.flown > (b.clear ?? 0) && this.arrowStop(b)) end = 'stop';
    }
    if (!end && (b.life -= dt) > 0) return;
    this.bolts.splice(this.bolts.indexOf(b), 1);
    if (b.kind === 'ball' && end) {
      const near = Math.hypot(b.x - p.x, b.z - p.z);
      if (end === 'player' || near < b.blast) this.hurt(b.hit * this.rules.enemyDamage * (end === 'player' ? 1 : 0.5), { x: b.x - b.vx, z: b.z - b.vz });
      this.emit('blast', { x: b.x, y: b.y, z: b.z });
    } else if (end === 'player') this.hurt(b.hit * this.rules.enemyDamage, { x: b.x - b.vx, z: b.z - b.vz });
  }

  // A shot from a tower or an archer lands. A great creature shrugs off most of it.
  defenderHit(e, amount, ux, uz) {
    this.harmEnemy(e, amount * (isGreat(ENEMY_KINDS[e.kind].tier) ? DEFENDER_SHARE : 1));
    e.struck = (e.struck ?? 0) + 1; // the renderer flashes it red
    e.stun = Math.max(e.stun ?? 0, 0.3);
    e.kx = ux * 4;
    e.kz = uz * 4;
    this.emit('hit', { x: Math.floor(e.x), z: Math.floor(e.z), object: 'guard', destroyed: e.hp <= 0 });
    if (e.hp <= 0) this.removeEnemy(e);
  }

  /**
   * Checks whether the player is standing inside a strict **Neutral Sanctuary Zone** (currently
   * the Great Exile Pardon City of Velaris) where all combat, strikes, arrows, magic, and hostile
   * attacks are forbidden.
   *
   * How: Evaluates `inExileSanctuary(this.gen?.exileCity, this.player.x, this.player.z)`.
   * Why: Guarantees Velaris acts as a true safe haven where outlawed players can restock, review
   * the Mercenary Ladder, and pay their Exile Ransom without any combat disruption.
   * Benefits:
   * - Single clean predicate shared by melee, archery, magic weapons, active skills, and incoming damage.
   *
   * @returns {boolean} True when the player is inside the Velaris Neutral Zone.
   */
  get inNeutralZone() {
    return inExileSanctuary(this.gen?.exileCity, this.player.x, this.player.z);
  }

  /**
   * Tests a point against Hesper's nighttime ward.
   * How: Uses the game clock and the camp's common boundary.
   * Why: Daytime travel and nighttime protection follow the same clock as the visual effect.
   * Benefits: Ground creatures cannot walk in, and the ward can also protect against ranged strikes.
   * @param {number} x - World X.
   * @param {number} z - World Z.
   * @param {number} y - World height.
   * @returns {boolean}
   */
  campWardAt(x, z, y) {
    return this.isNight && campWardContains(this.gen.camp, x, z, y);
  }

  /**
   * Checks whether moving creature `e` from `(e.x, e.z)` to `(x, z)` would clip Hesper's nighttime
   * ward dome with any part of the creature's rendered body.
   *
   * How: Computes the ward exclusion radius via `campWardBodyLimit(camp, e.y, wardBodyOf(e.kind))`
   * and tests the closest point along the movement segment against that radius.
   * Why: Prevents creatures from stepping or lunging far enough forward for their heads or tusks
   * to pierce the glowing barrier shell.
   * Benefits:
   * - Stops both slow steps and fast charges cleanly at the outer edge of the cyan ring.
   *
   * @param {Object} e - Active enemy entity.
   * @param {number} x - Candidate world X.
   * @param {number} z - Candidate world Z.
   * @returns {boolean} True when the segment crosses into the creature's ward exclusion zone.
   */
  creatureWardBlocks(e, x, z) {
    const camp = this.gen.camp;
    if (!this.isNight || !camp) return false;
    const limit = campWardBodyLimit(camp, e.y, wardBodyOf(e.kind));
    if (!limit) return false;
    const px = e.x - camp.x - 0.5, pz = e.z - camp.z - 0.5;
    const dx = x - e.x, dz = z - e.z;
    const lengthSq = dx * dx + dz * dz;
    const t = lengthSq ? Math.max(0, Math.min(1, -(px * dx + pz * dz) / lengthSq)) : 0;
    return Math.hypot(px + dx * t, pz + dz * t) < limit;
  }

  /**
   * Pushes any creature whose rendered body overlaps Hesper's active nighttime ward dome outside
   * the barrier perimeter.
   *
   * How: Measures distance from the ward center `(camp.x + 0.5, camp.z + 0.5)` against
   * `campWardBodyLimit(camp, e.y, wardBodyOf(e.kind))` and projects `(e.x, e.z)` radially outward
   * to `limit + 0.01` when inside.
   * Why: Dusk activation, terrain elevation changes, or knockback can leave a creature overlapping
   * the dome; radial projection immediately clears its full rendered head and body outside.
   * Benefits:
   * - Eliminates visual head/tusk clipping at dusk and during combat around the barrier perimeter.
   *
   * @param {Object} e - Active enemy entity.
   * @returns {void}
   */
  repelCreatureFromWard(e) {
    const camp = this.gen.camp;
    if (!this.isNight || !camp) return;
    const limit = campWardBodyLimit(camp, e.y, wardBodyOf(e.kind));
    if (!limit) return;
    const cx = camp.x + 0.5, cz = camp.z + 0.5;
    const dx = e.x - cx, dz = e.z - cz;
    const distance = Math.hypot(dx, dz);
    if (distance >= limit) return;
    const radius = limit + 0.01;
    e.x = cx + (distance ? dx / distance : 1) * radius;
    e.z = cz + (distance ? dz / distance : 0) * radius;
  }

  /**
   * Enforces the Neutral Zone weapon-peace law whenever the player attempts a combat action.
   *
   * How: Returns `true` and notifies the player with a Neutral Zone toast when `this.inNeutralZone`
   * is active; otherwise returns `false`.
   * Why: Prevents accidental or intentional violence inside the Great Exile Pardon City of Velaris.
   * Benefits:
   * - Consistent feedback across swords, bows, staves, and combat actions.
   *
   * @returns {boolean} True if combat was blocked by the Neutral Zone ward.
   */
  neutralZoneBlocked() {
    if (!this.inNeutralZone) return false;
    this.toast('Neutral Zone: no fighting is allowed inside the Great Exile Pardon City of Velaris');
    return true;
  }

  /** Restores effective health and immediately reports it to no-heal teacher trials. */
  healPlayer(amount, source = 'healing') {
    if (!(amount > 0)) return 0;
    const before = this.player.health;
    this.player.health = Math.min(this.maxHealth, before + amount);
    const healed = this.player.health - before;
    if (healed > 0) this.trials?.onPlayerHeal(source, healed);
    return healed;
  }

  // Damage to the player, reduced by armor (see armourBlock) and by a vehicle that shields its rider.
  // from: {x, z} of whatever hit the player, used to shove them away from it.
  // shielded: the vehicle being ridden takes its share of the blow first (false when that has
  // already been reckoned, as for a hard landing).
  hurt(amount, from = null, shielded = true) {
    if (this.soarDropping || this.soarDropImmunity > 0) return;
    if (from && (this.inNeutralZone || this.campWardAt(this.player.x, this.player.z, this.player.y))) return;
    if (from) this.engage(); // something struck at the player: a fall, lava or the weather has no `from`
    // struck by a creature (or its spit) inside a village or castle: its people come to help
    const attacker = this.enemies.includes(from) ? from : from?.by;
    if (attacker) this.villagers.rally(attacker);
    if (attacker && isGreat(ENEMY_KINDS[attacker.kind]?.tier)) attacker.engaged = ENGAGED; // on the boss bar
    if (this.invulnerable || this.actives.immune) return;
    if (from && this.katana?.guardHit(from)) return; // a katana's guard, held up in front: blocked or deflected
    const p = this.player, v = this.vehicle;
    // a great creature's blows land with its might (see mythics.js); a creature's own, or its spit's
    const kind = from?.src ?? from?.kind, spec = kind ? ENEMY_KINDS[kind] : null, great = !!spec && isGreat(spec.tier);
    const dodgeChance = this.dodgeChance;
    if (spec) {
      if (Math.random() < dodgeChance) {
        this.emit('dodge');
        return;
      }
      amount *= attacker?.might ?? spec.might ?? 1;
      // an ordinary creature bites by its level (regularBite in mythics.js); a great one by its might alone,
      // and so do a dungeon's (its floor sets their might, see dungeons.js) and a trial's authored foes
      const foe = attacker ?? from;
      if (!great && !foe?.dungeon && !foe?.trialFoe) amount *= regularBite(foe?.level ?? levelOf(kind, spec.tier));
      // Conqueror's Will: a weakened creature hits softer, an angered one harder
      if (attacker?.weak > 0) amount *= WEAK_DEALS;
      if (attacker?.rage > 0) amount *= RAGE_DEALS;
    } else if ((from?.soldier || from?.mercenary) && Math.random() < dodgeChance) {
      this.emit('dodge');
      return;
    }
    if (shielded && v && v.stage === undefined) {
      // the vehicle takes its share of the blow, and wears for it; a tank takes most. Plating turns
      // aside more still, and that part costs the vehicle nothing.
      this.damageVehicle(amount * (VEHICLES[v.kind].protect ?? 0), from);
      amount *= 1 - this.vehicleArmor;
    }
    // Thorns & chill aura: reflect damage and chill melee attackers when wearing frosted/spiked garments
    const thorns = this.mod('thorns') + this.effectValue('thorns');
    if (spec && thorns && this.enemies.includes(from)) this.woundEnemy(from, amount * thorns, null, 0, 0, from.stun ?? 0, 0, { thorns: true });
    if (attacker && this.enemies.includes(attacker) && this.hasEffect('chillAura')) attacker.slow = Math.max(attacker.slow ?? 0, 3);
    // Armor first: a great creature's blow crushes through half of what it would turn aside. Then
    // Fortitude and every "take less damage" of the tree, together and no more than GUARD_POOL; then
    // what an active (Iron skin, Avatar) adds on top; then the ward and the mana shield. All three
    // together turn aside no more than MOST_TURNED_ASIDE (EX_MOST_TURNED_ASIDE with Limitless), so no
    // stack of them makes a character all but untouchable.
    const low = p.health < this.maxHealth * 0.3 ? this.progress.mod('lowGuard') : 0;
    const pool = Math.min(this.progress.lifted ? EX_GUARD_POOL : GUARD_POOL, Math.min(0.4, this.effectiveStats.fortitude * 0.002) + this.progress.mod('guard') + low + (great ? this.progress.mod('greatGuard') : 0));
    const hitArmor = amount > 0;
    const through = (1 - armourBlock(this.defense) * (great ? 0.5 : 1)) * (1 - pool) * (1 - Math.min(0.75, this.actives.buffMod('guard')));
    amount *= Math.max(1 - (this.progress.lifted ? EX_MOST_TURNED_ASIDE : MOST_TURNED_ASIDE), through);
    if (hitArmor) this.wearArmor();
    amount = this.actives.soak(amount);
    const shield = this.mod('manaShield');
    if (shield && amount > 0) {
      const paid = Math.min(p.mana ?? 0, amount * shield);
      p.mana -= paid;
      amount -= paid;
    }
    p.health = Math.max(0, p.health - amount);
    if (from) {
      const d = Math.hypot(p.x - from.x, p.z - from.z) || 1, push = 5 * Math.max(0, 1 - this.mod('knock') - this.effectValue('knockResist'));
      if (push > 0) this.knock = { x: ((p.x - from.x) / d) * push, z: ((p.z - from.z) / d) * push, t: 0.14 };
    }
    this.emit('hurt', { amount, from });
    if (p.health <= 0 && !this.colosseum?.spare()) this.faint(); // a fall in a colosseum bout is a yield
  }

  get inCombat() { return this.combatTimer > 0; }

  // A blow traded in a fight: combat mode starts, or carries on for another COMBAT_HOLD seconds.
  engage() {
    const was = this.inCombat;
    this.combatTimer = COMBAT_HOLD;
    if (!was) this.emit('combat', { on: true });
  }

  // Strength of a swing with the held item.
  get attackPower() {
    const def = this.held ? ITEMS[this.held.id] : null;
    const base = def?.weapon ?? (def?.tool === 'axe' || def?.tool === 'pickaxe' ? 2 : 1);
    const edge = this.held?.e;
    const bonus = edge === 'ember' ? 2 : edge === 'heavy' ? 1 : edge === 'soulfire' ? 4 : 0;
    return (base + bonus) * (edge === 'keen' ? 1.25 : 1) * this.strengthScale * (1 + this.damageBonus('melee'));
  }

  // Seconds between swings: a feather-balanced tool is quicker, and so are quick hands.
  get swingTime() { return (this.held?.e === 'swift' ? 0.21 : 0.32) / (1 + this.mod('swing')); }

  /**
   * Inscribes an enhancement or specialty rune onto the currently held weapon, tool, armor, or clothing.
   *
   * How: Validates that the enchantment exists, checks progression unlock via `knowsEnhancement(id)`,
   * validates slot compatibility via `fits(id, def)` (including `'wearable'` armor & outfits), verifies
   * and consumes `e.cost` materials (unless `this.dev`), sets `held.e = id`, and emits `'inv'`.
   * Why: Supports both classic workbench enhancements and new quest-gated elemental runes (`waterstrider`,
   * `emberstride`, `windstep`, `frostveil`, `lifebloom`, `starlight`, `soulfire`).
   * Benefits:
   * - Single authoritative rule path usable by the Enhance tab and tests.
   *
   * @param {string} id - Enhancement id in `ENHANCEMENTS`.
   * @returns {boolean} True when the enchantment was applied.
   */
  enhance(id) {
    const held = this.held, def = held ? ITEMS[held.id] : null, e = ENHANCEMENTS[id];
    if (!e) return false;
    if (!this.knowsEnhancement(id)) {
      const rule = unlockRuleOf(e.questUnlock);
      this.toast(rule ? `Locked: requires ${rule.label}` : 'This enchantment is locked');
      return false;
    }
    if (!fits(id, def)) {
      this.toast(e.on === 'wearable' ? 'Hold a piece of armour or clothing to enhance' : e.on === 'armor' ? 'Hold the piece of armour to enhance' : e.on === 'any' ? 'Hold the tool or weapon to enhance' : 'Hold the weapon to enhance');
      return false;
    }
    if (held.e === id) {
      this.toast('It already has that');
      return false;
    }
    if (!this.dev && !Object.entries(e.cost).every(([item, n]) => this.inv.has(item, n))) {
      this.toast('You do not have what it takes yet');
      return false;
    }
    if (!this.dev) for (const [item, n] of Object.entries(e.cost)) this.inv.remove(item, n);
    held.e = id;
    this.toast(`${def.name}: ${e.name}`);
    this.record('enhance');
    this.emit('inv');
    return true;
  }

  /**
   * Handles creature defeat: awards region-tapered kill XP, updates journal & quests, drops loot,
   * and advances Progression Questlines & Titles.
   *
   * How: Computes base tier/level XP, applies `regionXpScale()` soft tapering only for non-Twelve,
   * non-Abomination, non-Absolute enemies when the player far exceeds the region's level cap, then
   * notifies `quests`, `questlines`, and `checkTitleUnlocks`.
   * Why: Keeps lower-level regions fun to stomp without letting starter-biome farming replace progression
   * into higher regions, while preserving 100% full XP for all Twelve guardians and endgame apex bosses.
   * Benefits:
   * - Clean integration of region soft XP taper and Beast Hunter questline tracking.
   *
   * @param {Object} e - Defeated enemy entity.
   */
  killEnemy(e) {
    e.hp = Math.min(e.hp, 0); // dead, however it came to fall
    e.byPlayer = true;
    this.removeEnemy(e);
    // Authored echoes and trial waves advance their lesson but grant no ordinary XP, loot, journal,
    // title, territory, or story side effects; they are repeatable training constructs.
    if (e.trialFoe) {
      this.trials?.onSlain(e, ENEMY_KINDS[e.kind]?.tier);
      return;
    }
    this.record('kill');
    this.mercenaries?.revealByStory('boss', e.kind);
    const fallen = ENEMY_KINDS[e.kind];
    const tier = fallen.tier ?? 'common';
    // a great creature is a boss fight: it pays several times what its level is worth (see progress.js)
    const baseXp = (!e.dungeon && e.level && e.level > levelOf(e.kind, tier)
      ? Math.max(killXp(e.kind, tier), Math.round(mightAt(e.level).xp * LEVELLED_KILL_SHARE))
      : killXp(e.kind, tier)) * (isGreat(tier) ? GREAT_KILL_XP : 1);
    const tile = this.gen.tile(Math.floor(e.x), Math.floor(e.z));
    const biome = fallen.biome ?? (tile.water && tile.salt ? 'ocean' : tile.biome);
    const taper = fallen.twelve || tier === 'abomination' || tier === 'absolute' ? 1 : regionXpScale(this.progress.level, biome);
    // The kill event pays base XP. The rest depends on the creature and the regional taper.
    const extraXp = Math.max(0, Math.round(baseXp * taper) - xpFor('kill'));
    if (extraXp > 0) this.gainXp(extraXp);
    this.noteCreature(e.kind);
    this.journal.slain[e.kind] = (this.journal.slain[e.kind] ?? 0) + 1;
    if (e.kind === DEWHAVEN_BOSS_KIND) this.story?.onDewhavenBossSlain?.();
    this.stats.slain += 1;
    if (fallen.mythic || fallen.wanderer || fallen.denizen) this.toast(`You have slain the ${LORE[e.kind].name} (${tierName(e.kind, fallen.tier)})`);
    this.quests.slain(e);
    this.questlines?.slain(e, tier);
    this.trials?.onSlain({ ...e, regionMin: this.gen.regionAt(e.x, e.z)?.min ?? 0 }, tier);
    this.dungeons?.onEnemySlain(e);
    this.worldStory?.onCreatureSlain(e, biome);
    // what does not fit the bag floats where the creature fell (see give)
    this.lootSpot = { x: e.x, y: e.y, z: e.z };
    let dropIds, poseidonIds, weaponDrop;
    try {
      this.giveDrops(LOOT[e.kind] ?? []);
      if (Math.random() < effectiveLootBonus(this.mod('loot'))) this.giveDrops(LOOT[e.kind] ?? []); // Trophy hunter and the like
      dropIds = this.awardTierArmorDrop(tier, e);
      poseidonIds = e.kind === 'kraken' ? this.awardPoseidonArmorDrop() : [];
      weaponDrop = this.awardCreatureWeaponDrop(e);
    } finally {
      this.lootSpot = null;
    }
    if (isGreat(tier)) {
      const totalXp = Math.round(baseXp * taper);
      const dropNames = [
        ...dropIds.map((id) => ITEMS[id]?.name ?? id),
        ...poseidonIds.map((id) => ITEMS[id]?.name ?? id),
        ...(weaponDrop ? [ITEMS[weaponDrop]?.name ?? weaponDrop] : []),
      ];
      this.announce(buildCreatureDefeatAnnouncement({
        kind: e.kind,
        tier,
        xp: totalXp,
        slainCount: this.journal.slain[e.kind] ?? 1,
        dropNames,
      }));
    }
    checkTitleUnlocks(this);
  }

  /**
   * Rolls and awards a creature weapon drop when enemy `enemy` is slain.
   *
   * How: Collects all weapon IDs currently in inventory or logged in `this.journal.items`, invokes
   * `rollCreatureWeaponDrop(enemy.kind, owned, rng)`, grants any dropped weapon via `this.give(id, 1)`,
   * displays a celebratory toast, and emits `'weapondrop'`.
   * Why: Makes hunting creatures across every biome directly reward players with thematic weapons
   * while prioritizing unowned drops.
   * Benefits: Only failed weapon rolls count toward pity.
   *
   * @param {Object} enemy - Defeated enemy entity (`enemy.kind`).
   * @param {() => number} [rng=Math.random] - Optional RNG override for deterministic testing.
   * @returns {string|null} Dropped weapon item id, or `null` when nothing dropped.
   */
  awardCreatureWeaponDrop(enemy, rng = Math.random) {
    if (!Object.hasOwn(CREATURE_WEAPON_DROPS, enemy?.kind)) return null;
    const owned = new Set(this.journal.items);
    for (const s of this.inv.slots) if (s?.id) owned.add(s.id);
    const failCount = this.progress?.pity?.weapon ?? 0;
    const weaponId = rollCreatureWeaponDrop(enemy.kind, owned, rng, failCount);
    if (this.progress?.pity) this.progress.pity.weapon = weaponId ? 0 : failCount + 1;
    if (!weaponId || !ITEMS[weaponId]) return null;
    this.give(weaponId, 1);
    this.toast(`Weapon drop: ${ITEMS[weaponId].name}!`);
    this.emit('weapondrop', { id: weaponId, source: 'creature', kind: enemy.kind });
    return weaponId;
  }

  /**
   * Rolls and awards a weapon drop when a hostile NPC, guard, soldier, archer, knight, or king is beaten.
   *
   * How: Collects owned/discovered item IDs, calls `rollNpcWeaponDrop(villager, owned, rng)`, grants
   * the dropped weapon via `this.give(id, 1)`, shows a toast, and emits `'weapondrop'`.
   * Why: Rewards fighting castle garrisons, knights, kings, and armed guards with rank-appropriate weapons.
   * Benefits:
   * - Pure drop selection delegated to `weapons.js`, keeping `Game` concise and testable.
   *
   * @param {Object} villager - Defeated NPC/garrison entity.
   * @param {() => number} [rng=Math.random] - Optional RNG override for deterministic testing.
   * @returns {string|null} Dropped weapon item id, or `null` when nothing dropped.
   */
  awardNpcWeaponDrop(villager, rng = Math.random) {
    if (!villager) return null;
    const owned = new Set(this.journal.items);
    for (const s of this.inv.slots) if (s?.id) owned.add(s.id);
    const weaponId = rollNpcWeaponDrop(villager, owned, rng);
    if (!weaponId || !ITEMS[weaponId]) return null;
    this.give(weaponId, 1);
    this.toast(`Looted weapon: ${ITEMS[weaponId].name} from ${villager.name}!`);
    this.emit('weapondrop', { id: weaponId, source: 'npc', rank: villager.archer ? 'archer' : (villager.rank ?? villager.role) });
    return weaponId;
  }

  /**
   * Rolls and awards special creature-tier armor set piece(s) when a creature of `tier` is slain.
   *
   * How: Collects all armor piece IDs currently held in inventory, worn in armor slots, or logged in
   * `this.journal.items`, delegates selection to `rollTierArmorDrop(tier, owned, rng)`, grants each
   * rolled piece via `this.give(id, 1)`, announces it with a celebratory toast, and emits `'tierdrop'`.
   * Why: Rewards defeating creatures of every tier (Common through Absolute) with collectible set
   * armor while smartly prioritizing unowned pieces so players can complete each 6-piece set cleanly.
   * Benefits:
   * - Separates creature-tier armor drop logic from base material loot for clean testing and balancing.
   * - Automatically tracks pieces in inventory, journal, tooltips, and 6-piece set bonuses.
   *
   * @param {string} tier - Defeated creature tier (`'common'` .. `'absolute'`).
   * @param {Object|null} [enemy=null] - Defeated enemy entity for event context.
   * @param {() => number} [rng=Math.random] - Optional RNG override for deterministic testing.
   * @returns {string[]} Dropped armor piece item IDs awarded to the player.
   */
  awardTierArmorDrop(tier, enemy = null, rng = Math.random) {
    const owned = new Set(this.journal.items);
    for (const s of this.inv.slots) if (s?.id) owned.add(s.id);
    for (const s of this.armor.slots) if (s?.id) owned.add(s.id);
    const failCount = this.progress?.pity?.armor?.[tier] ?? 0;
    const pieces = rollTierArmorDrop(tier, owned, rng, enemy?.kind ?? null, failCount);
    if (this.progress?.pity?.armor) this.progress.pity.armor[tier] = pieces.length ? 0 : failCount + 1;
    if (!pieces.length) return [];
    const set = TIER_SET[tier];
    for (const id of pieces) {
      this.give(id, 1);
      this.toast(`Special drop: ${ITEMS[id]?.name ?? id} (${set?.name ?? tier} set)!`);
    }
    this.emit('tierdrop', { tier, setId: set?.id ?? null, pieces, kind: enemy?.kind ?? null });
    return pieces;
  }

  /**
   * Awards all missing Poseidon pieces from the Kraken's one-time hoard.
   *
   * How: Checks journaled, held, and worn item IDs, then grants each missing quest-set piece through
   * `give()` so inventory and journal tracking use the normal item path.
   * Why: Gives the unique sea guardian a reliable reward that supports the underwater combat loop.
   * Benefits: Repeat awards can fill missing pieces without duplicating owned armor.
   *
   * @returns {string[]} Newly awarded Poseidon item IDs.
   */
  awardPoseidonArmorDrop() {
    const owned = new Set(this.journal.items);
    for (const item of this.inv.slots) if (item?.id) owned.add(item.id);
    for (const item of this.armor.slots) if (item?.id) owned.add(item.id);
    const pieces = SETS.poseidon.pieces.filter((id) => !owned.has(id));
    for (const id of pieces) this.give(id, 1);
    if (pieces.length) this.toast(`The Kraken's hoard reveals Poseidon armor (${pieces.length} pieces)`);
    return pieces;
  }

  /**
   * Executes a player melee strike against enemy `e`, applying weapon perks (`great`, `cleave`, `stun`)
   * from craftable Mythic Apex weapons alongside skill tree modifiers and weapon enhancements.
   *
   * How: Combines held item `great` multiplier (vs great creatures), `cleave` splash ratio, and `stun`
   * duration with skill modifiers (`this.mod('cleave')`) and edge enhancements before invoking `woundEnemy`.
   * Why: Allows crafted Mythic weapons (`dawnbreaker_blade`, `titan_crusher`, `harvest_scythe`) to deliver
   * distinct, high-impact combat mechanics that rival or exceed guild rewards.
   * Benefits:
   * - Makes melee crafting feel deeply rewarding for fighting the Twelve and endgame bosses.
   *
   * @param {Object} e - Target enemy entity.
   */
  // opts: a katana stance's move (katana-stances.js): { power, stun, shove, kx, kz, force, pierce }.
  attack(e, opts = {}) {
    if (this.neutralZoneBlocked()) return;
    const p = this.player, d = Math.hypot(e.x - p.x, e.z - p.z) || 1;
    this.emit('swing', { x: e.x - 0.5, z: e.z - 0.5 });
    const def = this.held ? ITEMS[this.held.id] : null;
    const edge = this.held?.e;
    const great = isGreat(ENEMY_KINDS[e.kind]?.tier);
    const greatMul = (def?.great && great ? def.great : 1) * (edge === 'soulfire' && great ? 1.15 : 1);
    const power = this.attackPower * greatMul * (opts.power ?? 1);
    if (edge === 'gloom') this.healPlayer(0.25 * this.heart, 'gloom leech');
    else if (edge === 'soulfire') this.healPlayer(0.5 * this.heart, 'soulfire leech');
    this.wearTool();
    // Cleave: the blow carries on into whatever else is close by the one struck (skill tree or weapon built-in)
    const cleave = Math.max(this.mod('cleave'), def?.cleave ?? 0);
    const stun = opts.stun ?? Math.max(edge === 'heavy' ? 0.6 : 0.25, def?.stun ?? 0);
    const others = cleave ? this.enemies.filter((o) => o !== e && Math.hypot(o.x - e.x, o.z - e.z) < 2.8) : [];
    this.woundEnemy(e, power, edge, opts.kx ?? (e.x - p.x) / d, opts.kz ?? (e.z - p.z) / d, stun, opts.shove ?? 7, { melee: true, force: !!opts.force, pierce: !!opts.pierce });
    this.actives?.hakiBlow?.(e, power);
    if (def?.lightning) katanaStrike(this, e, power, def); // a katana's bolts jump on from the one struck
    if (this.held && def?.weapon) {
      this.emit('weaponfx', {
        weaponId: this.held.id,
        kind: 'melee',
        x: e.x,
        y: (e.y ?? this.ground(e.x, e.z)) + 1.0,
        z: e.z,
        dx: (e.x - p.x) / d,
        dz: (e.z - p.z) / d,
        power: def.weapon,
        cleave,
        stun,
        great: def.great ?? 1,
        edge: edge ?? null,
      });
    }
    for (const o of others) if (this.enemies.includes(o)) {
      const oGreat = (def?.great && isGreat(ENEMY_KINDS[o.kind]?.tier) ? def.great : 1) * (edge === 'soulfire' && isGreat(ENEMY_KINDS[o.kind]?.tier) ? 1.15 : 1);
      this.woundEnemy(o, this.attackPower * oGreat * cleave, edge, 0, 0, Math.min(0.6, stun), 0, { melee: true });
    }
    this.damageNonPlayerStructures(e.x, e.z, cleave ? 2.4 : 1.4, Math.max(1.5, this.attackPower * 0.25), { breakRoofFloor: false });
  }

  // A blow or an arrow lands on a creature. What the weapon or arrow carries leaves its mark, and
  // counts for more or less against some. (kx, kz): the way it is knocked; stun: for how long;
  // shove: how hard. how: { melee, skill, thorns } for what struck it; thorns never strike critically.
  // Returns the damage done.
  woundEnemy(e, power, edge, kx, kz, stun, shove, how = {}) {
    if (e.trialFoe && !this.trials?.canDamageFoe(e.trialFoeId)) return 0;
    if (e.seated || e.rise < 1) return 0; // the Titan on its throne (finale.js)
    this.engage();
    const spec = ENEMY_KINDS[e.kind], great = isGreat(spec.tier);
    // Expose weakness: every blow is the one it fears most
    const strikes = this.mod('exposeAll') && spec.weak ? spec.weak : edge;
    let amount = power * (strikes && spec.weak === strikes ? 1.5 + this.mod('weakEdge') : strikes && spec.resist === strikes && !how.pierce ? 0.5 : 1);
    if (great) amount *= 1 + this.mod('great');
    const executeMax = e.maxHp ?? spec.hp ?? Infinity;
    if (e.hp < executeMax * 0.3) amount *= 1 + this.mod('execute');
    if (e.mark?.t > 0) amount *= 1 + e.mark.bonus;
    if (e.weak > 0) amount *= WEAK_TAKES; // weakened by Conqueror's Will
    const crit = !how.thorns && Math.random() < this.critChance;
    if (crit) amount *= 2 + this.mod('critDamage');
    // a great creature is a boss: no one blow takes too much of it, and it rallies at its gates (bossfight.js)
    const bossSpec = e.maxHp ? { ...spec, hp: e.maxHp } : spec;
    const guard = great ? guardBlow(e, bossSpec, amount) : null;
    if (guard) {
      amount = guard.taken;
      e.engaged = ENGAGED;
    }
    if (e.disaster) this.disasters.credit(Math.min(amount, Math.max(0, e.hp)));
    e.hp -= amount;
    if (e.trialFoe && this.trials?.onFoeDamage({ id: e.trialFoeId, hpRatio: Math.max(0, e.hp) / (e.maxHp ?? 1) })) {
      e.hp = Math.max(1, e.hp);
      this.removeEnemy(e);
      return amount;
    }
    e.struck = (e.struck ?? 0) + 1; // the renderer flashes it red
    e.provoked = Math.max(e.provoked ?? 0, 8); // attacking from range immediately draws the creature's attention
    if (edge === 'venom') e.poison = 4;
    else if (edge === 'ember' || edge === 'soulfire') e.poison = Math.max(e.poison ?? 0, 2);
    else if (edge === 'frost') e.slow = Math.max(e.slow ?? 0, 3);
    // A great creature shrugs off an ordinary blow: staggered a fifth as long, and shoved a fifth as
    // far, so quick hands cannot keep it reeling. A skill's stun is reckoned by the skill itself.
    // And an ordinary blow staggers any creature only now and then: once it has reeled it keeps its feet
    // for STAGGER_GUARD seconds, the blows still landing but neither stopping nor shoving it. Swings
    // came faster than a stagger wore off and shoved it out of reach each time, so a creature fought
    // alone never struck back; now it does, between staggers.
    const shrug = great && !how.skill ? 0.2 : 1;
    // a katana stance's move (how.force) always staggers: its push, pin or launch is the move
    if (how.skill || how.force || !((e.poise ?? 0) > 0)) {
      e.stun = Math.max(how.skill || how.force ? e.stun ?? 0 : 0, stun * shrug);
      e.kx = kx * shove * shrug;
      e.kz = kz * shove * shrug;
      if (!how.skill && stun > 0) e.poise = stun * shrug + STAGGER_GUARD;
    }
    // Bloodthirst and the like: every blow or arrow that lands gives back a share of max health
    const leech = how.melee || how.ranged ? this.mod('leech') : 0;
    if (leech) this.healPlayer(this.maxHealth * leech, 'weapon leech');
    // where it was struck: the side of its body facing the player, about the player's chest height
    const p = this.player, hb = hitBodyOf(e.kind), away = Math.hypot(p.x - e.x, p.z - e.z) || 1, side = Math.min(hb.r * 0.8, away);
    const at = { x: e.x + ((p.x - e.x) / away) * side, y: Math.max(e.y + 0.6, Math.min(e.y + hb.h * 0.75, p.y + 1.4)), z: e.z + ((p.z - e.z) / away) * side };
    this.emit('hit', { x: Math.floor(e.x), z: Math.floor(e.z), crit, amount, foe: e, boss: !!e.disaster, at, source: hitSource(how), ...(guard?.guarded ? { guarded: true } : {}) });
    if (guard?.rally) this.rallyGreat(e);
    if (e.hp <= 0) this.killEnemy(e);
    return amount;
  }

  // Health a creature loses to something other than a blow: fire, venom, a tower's shot. A great one
  // keeps its ceiling and its gates against these too (see bossfight.js). Returns what it lost.
  harmEnemy(e, amount) {
    if (e.seated || e.rise < 1) return 0; // the Titan on its throne (finale.js)
    const { taken, rally } = guardBlow(e, ENEMY_KINDS[e.kind], amount);
    e.hp -= taken;
    if (rally) this.rallyGreat(e);
    return taken;
  }

  /**
   * Resets a territorial or Twelve guardian boss back to full health and fresh combat state when
   * the player steps outside its circular arena.
   *
   * How: Restores `e.hp = spec.hp`, clears health gates (`gate = 0`), rally/windup/status timers,
   * resets the 4-skill cycle (`skillIndex = 0`), removes any pending telegraphed `quakes` owned by
   * `e`, clears stored `wounds` for `e.home`, and notifies the player with a toast if the boss had
   * taken damage. Disaster raid bosses (`e.disaster`) are unaffected because they have no `home`.
   * Why: Prevents stepping in and out of an arena boundary to cheese a boss over multiple passes,
   * making every boss encounter a committed arena fight.
   * Benefits:
   * - Instant HP, gate, and skill reset the moment the player leaves the arena border.
   * - Keeps monthly disaster raid progress intact since raid bosses do not use a `home` arena.
   *
   * @param {Object} e - Boss enemy entity with an active `home` arena.
   * @param {Object} spec - Creature specification from `ENEMY_KINDS`.
   * @returns {boolean} True when the boss was reset from an active or wounded state.
   */
  resetArenaBoss(e, spec) {
    const wasHurt = e.hp < spec.hp - 1e-6;
    const wasActive = wasHurt || (e.gate ?? 0) > 0 || (e.rally ?? 0) > 0 || (e.windup ?? 0) > 0 || (e.engaged ?? 0) > 0 || (e.skillIndex ?? 0) > 0;
    if (!wasActive) return false;
    e.hp = spec.hp;
    e.gate = 0;
    e.rally = 0;
    e.windup = 0;
    e.engaged = 0;
    e.skillIndex = 0;
    e.activeSkill = null;
    e.skillShow = 0;
    if (e.clawStrike) e.clawStrike = false;
    e.poison = 0;
    e.slow = 0;
    e.burn = null;
    e.weak = 0;
    e.mark = null;
    e.provoked = 0;
    for (let i = this.quakes.length - 1; i >= 0; i--) {
      if (this.quakes[i].by === e) this.quakes.splice(i, 1);
    }
    if (e.home) {
      if (e.home.startsWith('twelve:')) delete this.twelve?.wounds[e.home.slice(7)];
      else delete this.territories?.wounds[e.home];
    }
    if (wasHurt) {
      this.toast(`You left the arena. The ${LORE[e.kind]?.name ?? 'boss'} recovered to full health`);
      this.emit('bossreset', { x: e.x, z: e.z, kind: e.kind });
    }
    return true;
  }

  // A great creature reaches one of its gates: for a while it takes little from any blow, it roars,
  // and a shockwave follows; from now on it comes on angrier (see bossfight.js).
  rallyGreat(e) {
    e.rally = RALLY_TIME;
    e.stun = 0;
    e.engaged = ENGAGED;
    const last = (e.gate ?? 0) >= (e.trialGates?.length ?? GATES.length);
    this.emit('bossrally', { x: e.x, y: e.y, z: e.z, kind: e.kind, gate: e.gate, last });
    this.toast(last ? `The ${LORE[e.kind]?.name ?? 'creature'} rallies in a last fury!` : `The ${LORE[e.kind]?.name ?? 'creature'} rallies!`);
    if (isGiant(e.kind)) {
      const roar = roarOf(e.kind);
      this.windUp(e, e.x, e.z, hitBodyOf(e.kind).r + roar.reach, roar.windup, roar.blow, 'roar');
    }
  }

  /**
   * Selects and casts the next skill from boss `e`'s 4-skill combat kit (Impact, Line/Charge,
   * Donut Nova, or Staggered Cataclysm).
   *
   * How: Advances `e.skillIndex` via `nextBossSkill(e, spec)` (or uses an explicit `forcedSkill`),
   * records `e.activeSkill` / `e.skillShow` for the BossBar callout, emits `'bossskill'`, and queues
   * the corresponding telegraphed `quakes` (single impact, stepped line/charge with optional rush
   * lunge, donut ring with inner safe zone + radial bolts, or staggered multi-circle cataclysm),
   * clamping target spots within the boss's arena (`home`) when active.
   * Why: Gives every great creature 4 readable, distinct combat skills with clear counterplay
   * instead of repeating a single slam/barrage.
   * Benefits:
   * - Cleanly integrates with existing `windUp` / `updateQuakes` telegraph rendering and damage pipeline.
   * - Guarantees first skill is always Slot 1 (`slam` / `barrage`) while rotating through all 4 skills.
   *
   * @param {Object} e - Boss enemy entity.
   * @param {Object} spec - Creature specification from `ENEMY_KINDS`.
   * @param {{ x: number, y: number, z: number }} target - Target position (usually `this.player`).
   * @param {{ x: number, z: number }|null} [home=null] - Boss arena center used to clamp dash/telegraphs.
   * @param {Object|null} [forcedSkill=null] - Optional explicit skill descriptor (useful for tests).
   * @returns {Object} The skill descriptor that was cast.
   */
  castBossSkill(e, spec, target, home = null, forcedSkill = null) {
    const skill = forcedSkill ?? nextBossSkill(e, spec);
    const bodyR = hitBodyOf(e.kind).r;
    const clampArena = (x, z) => {
      if (!home) return [x, z];
      const dx = x - home.x, dz = z - home.z, d = Math.hypot(dx, dz), maxR = (home.radius ?? TERRITORY_RADIUS) - 1.5;
      if (d <= maxR || d < 1e-6) return [x, z];
      return [home.x + (dx / d) * maxR, home.z + (dz / d) * maxR];
    };
    e.activeSkill = { slot: skill.slot, id: skill.id, name: skill.name, look: skill.look, color: skill.color };
    e.skillShow = skill.windup + (skill.type === 'cataclysm' ? skill.stagger * skill.count : 0) + 0.9;
    this.emit('bossskill', { x: e.x, z: e.z, kind: e.kind, skill });

    const airborneTarget = target && (target.y - e.y) > GIANT_REACH_HEIGHT + 1 && canAttackAir(e.kind, spec);
    const airShot = airborneTarget ? (spec.shot ?? throwShotOf(e.kind) ?? skill.shot) : null;

    if (skill.type === 'impact') {
      if (skill.ranged) {
        this.windUp(e, target.x, target.z, skill.reach + 0.5, skill.windup, skill.blow, 'barrage', { color: skill.color, skill: skill.name, ...(airShot ? { aerialShot: airShot } : {}) });
      } else {
        this.windUp(e, e.x, e.z, bodyR + skill.reach, skill.windup, skill.blow, 'slam', { color: skill.color, skill: skill.name, ...(airShot ? { aerialShot: airShot } : {}) });
      }
      return skill;
    }

    if (skill.type === 'line') {
      const dx = target.x - e.x, dz = target.z - e.z, d = Math.hypot(dx, dz) || 1;
      const ux = dx / d, uz = dz / d;
      for (let i = 1; i <= skill.steps; i++) {
        const dist = bodyR * 0.5 + i * skill.stepDist;
        const [sx, sz] = clampArena(e.x + ux * dist, e.z + uz * dist);
        const extra = { color: skill.color, skill: skill.name };
        if (i === 1 && (skill.ranged || airShot)) extra.fireLine = { ux, uz, shot: airShot ?? skill.shot };
        if (!skill.ranged && (i === skill.steps || e.kind === 'cockatrice')) extra.rushTo = { x: sx, z: sz, home };
        this.windUp(e, sx, sz, skill.radius, skill.windup + (i - 1) * CHARGE_STEP_TIME, skill.blow, skill.look, extra);
      }
      return skill;
    }

    if (skill.type === 'nova') {
      const innerR = bodyR + skill.inner;
      const outerR = bodyR + skill.outer;
      this.windUp(e, e.x, e.z, outerR, skill.windup, skill.blow, 'nova', {
        innerR,
        color: skill.color,
        skill: skill.name,
        radialVolley: skill.volley,
        shot: skill.shot,
      });
      return skill;
    }

    // the true Titan's last four (bossfight.js, unmadeKit)
    if (skill.type === 'gaze' || skill.type === 'pull' || skill.type === 'rings' || skill.type === 'seals') {
      this.castTitanPart(e, skill, target, bodyR, clampArena);
      e.skillShow = Math.max(e.skillShow, e.windup + 0.9);
      return skill;
    }

    // Skill 4: Staggered Multi-Strike Cataclysm around the target
    const count = skill.count;
    const baseAngle = Math.atan2(target.z - e.z, target.x - e.x);
    for (let i = 0; i < count; i++) {
      let sx = target.x, sz = target.z;
      if (i > 0) {
        const a = baseAngle + ((i - 1) / Math.max(1, count - 1)) * Math.PI * 2 + 0.5;
        const spread = 3.6 + (i % 2) * 1.8;
        [sx, sz] = clampArena(target.x + Math.cos(a) * spread, target.z + Math.sin(a) * spread);
      }
      this.windUp(e, sx, sz, skill.radius, skill.windup + i * skill.stagger, skill.blow, 'cataclysm', {
        color: skill.color,
        skill: skill.name,
        status: skill.status,
        ...(airShot ? { aerialShot: airShot } : {}),
      });
    }
    return skill;
  }

  /**
   * Queues the telegraphed zones of one of the true Unmade Titan's four last skills, the parts of it
   * the seals held back (bossfight.js, unmadeKit). Distances are out from the edge of its body (bodyR).
   *
   * - `gaze` (Sweeping Gaze): rays of widening rings, each ray turned a little further round and
   *   landing a beat after the one before, swept through its arc across the player; it sweeps the other
   *   way each time. The rings share `once`, so the whole sweep strikes the player once at most.
   * - `pull` (Old Hunger): a slam close round itself whose wind-up drags the player in (pullPlayer).
   * - `rings` (Commanding Voice): rings out from it one after another, with quiet bands between them.
   * - `seals` (Twelve Seals Breaking): eleven strikes round it from the player's side on, near and far
   *   by turns, one for each seal; the twelfth, its heart, bursts round its middle last.
   *
   * @param {Object} e - The Titan.
   * @param {Object} skill - Its skill descriptor.
   * @param {{ x: number, z: number }} target - Who it is after.
   * @param {number} bodyR - Its body's radius (hitBodyOf).
   * @param {(x: number, z: number) => number[]} clampArena - Keeps a spot inside its arena.
   */
  castTitanPart(e, skill, target, bodyR, clampArena) {
    const face = Math.atan2(target.z - e.z, target.x - e.x), mark = { color: skill.color, skill: skill.name };
    if (skill.type === 'gaze') {
      const turn = (e.gazeTurn = -(e.gazeTurn ?? -1)), once = { struck: false };
      for (let k = 0; k < skill.rays; k++) {
        const a = face + turn * (k / (skill.rays - 1) - 0.5) * skill.arc;
        for (let j = 0; j < skill.beads; j++) {
          const out = Math.max(0, bodyR + skill.start + j * skill.spacing);
          const [sx, sz] = clampArena(e.x + Math.cos(a) * out, e.z + Math.sin(a) * out);
          this.windUp(e, sx, sz, skill.radius + skill.widen * out, skill.windup + k * skill.beat, skill.blow, skill.look, { ...mark, once });
        }
      }
    } else if (skill.type === 'pull') {
      this.windUp(e, e.x, e.z, bodyR + skill.reach, skill.windup, skill.blow, skill.look, { ...mark, pull: { speed: skill.pull, reach: skill.pullReach, min: skill.pullMin } });
    } else if (skill.type === 'rings') {
      skill.bands.forEach(([inner, outer], i) => {
        this.windUp(e, e.x, e.z, bodyR + outer, skill.windup + i * skill.delay, skill.blow, skill.look, { ...mark, innerR: Math.max(0, bodyR + inner) });
      });
    } else if (skill.type === 'seals') {
      for (let k = 0; k < skill.count - 1; k++) {
        const near = k % 2 === 0, out = bodyR + (near ? skill.near : skill.far), a = face + (k * Math.PI * 2) / skill.count;
        const [sx, sz] = clampArena(e.x + Math.cos(a) * out, e.z + Math.sin(a) * out);
        this.windUp(e, sx, sz, near ? skill.nearRadius : skill.farRadius, skill.windup + k * skill.stagger, skill.blow, skill.look, { ...mark, seal: k + 1 });
      }
      this.windUp(e, e.x, e.z, bodyR + skill.heart, skill.windup + (skill.count - 2) * skill.stagger + skill.heartDelay, skill.heartBlow, 'slam', { ...mark, seal: skill.count });
    }
  }

  // Old Hunger's pull (bossfight.js): while its wind-up lasts, the player is dragged toward the middle
  // of quake `q` at q.pull.speed tiles a second, no further in than q.pull.min, through move() so walls
  // still stop it. A sprint outruns it. Nobody is pulled from beyond q.pull.reach, from a vehicle, or
  // from out of the slam's reach above or below.
  pullPlayer(q, dt) {
    const p = this.player, pull = q.pull;
    if (this.vehicle || this.campWardAt(p.x, p.z, p.y) || Math.abs(p.y - q.y) > GIANT_REACH_HEIGHT + 1) return;
    const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
    if (!(d > pull.min) || d > pull.reach) return;
    const step = Math.min(pull.speed * Math.min(dt, 0.1), d - pull.min);
    this.move((dx / d) * step, (dz / d) * step);
  }

  // A great creature rears up to slam the ground (or cast a telegraphed skill) at (x, z): the ring is
  // marked now and lands `wait` seconds later, for `blow` of its blows on whoever is still inside.
  windUp(e, x, z, r, wait, blow, look, extra = {}) {
    e.windup = Math.max(e.windup ?? 0, wait);
    const y = this.ground(x, z);
    if (this.campWardAt(x, z, y)) return null;
    const q = { x, z, y, r, innerR: extra.innerR ?? 0, wait, span: wait, by: e, kind: e.kind, blow, look, ...extra };
    this.quakes.push(q);
    this.emit('windup', { x, z, r, innerR: q.innerR, look, kind: e.kind, wait, color: q.color, skill: q.skill });
    return q;
  }

  // The slams, skills and roars land: whoever is still inside the danger zone, and on about the same
  // level, takes the blow. One whose creature has fallen or gone comes to nothing.
  updateQuakes(dt) {
    const p = this.player;
    for (const q of [...this.quakes]) {
      if (!this.enemies.includes(q.by) || this.campWardAt(q.x, q.z, q.y)) {
        this.quakes.splice(this.quakes.indexOf(q), 1);
        continue;
      }
      if ((q.wait -= dt) > 0) {
        if (q.pull) this.pullPlayer(q, dt);
        continue;
      }
      this.quakes.splice(this.quakes.indexOf(q), 1);
      const spec = ENEMY_KINDS[q.kind], e = q.by;
      if (q.kind === 'cockatrice' && (q.look === 'slam' || q.look === 'nova')) e.strike = 0.35;
      if ((q.kind === 'manticore' || q.kind === 'stormmare') && (q.look === 'barrage' || q.look === 'nova' || q.fireLine)) e.strike = 0.35;
      // Melee / sea charge lunge: move the boss cleanly to the destination inside its arena
      if (q.rushTo) {
        const { x: rx, z: rz, home } = q.rushTo;
        const okArena = !home || Math.hypot(rx - home.x, rz - home.z) <= (home.radius ?? TERRITORY_RADIUS);
        const okGround = spec.sea ? this.deepAt(rx, rz) : (isGiant(q.kind) ? giantClear(this, rx, rz, bodyOf(q.kind), q.kind, e) : this.enemyCanStand(rx, rz, bodyOf(q.kind)));
        if (okArena && okGround && !this.creatureWardBlocks(e, rx, rz)) {
          e.x = rx;
          e.z = rz;
          if (!spec.sea && isGiant(q.kind)) e.y = giantFloor(this, e);
          this.repelCreatureFromWard(e);
        }
      }
      // Ranged line assault: fire a rapid elemental volley down the telegraphed line (3D normalized toward target)
      if (q.fireLine) {
        const { ux, uz, shot } = q.fireLine;
        const fast = (SHOT_SPEED[shot] ?? 9) * 1.15;
        const from = e.y + 0.6 + Math.max(0, spec.size - 1) * 2.2;
        const dy = p.y + 0.7 - from, horiz = Math.max(4, Math.hypot(p.x - e.x, p.z - e.z));
        const d3 = Math.hypot(horiz, dy) || 1;
        const hScale = horiz / d3, vScale = dy / d3;
        for (const spread of [-0.12, 0, 0.12]) {
          const cos = Math.cos(spread), sin = Math.sin(spread);
          const vx = (ux * cos - uz * sin) * hScale * fast, vz = (ux * sin + uz * cos) * hScale * fast;
          this.projectiles.push({ x: e.x, z: e.z, y: from, vx, vz, vy: vScale * fast, life: Math.max(1.4, Math.max(22, d3 + 8) / fast), damage: spec.damage * 0.7, shot, src: q.kind, by: e, big: 1 + Math.max(0, spec.size - 1) * 0.55 });
        }
        this.emit('spit', { x: e.x, z: e.z, shot });
      }
      // Aerial skill followup for melee/thrower bosses when the target is flying high above ground slams
      if (q.aerialShot && Math.abs(p.y - e.y) > GIANT_REACH_HEIGHT + 1) {
        this.fireCreatureShot(e, spec, q.aerialShot, p, p.y, null, 0.75);
      }
      // Radial nova burst: fire elemental bolts outward in a 360-degree ring
      if (q.radialVolley > 0) {
        const shot = q.shot ?? spec.shot ?? 'fire', fast = (SHOT_SPEED[shot] ?? 8) * 0.9;
        const from = e.y + 0.8 + Math.max(0, spec.size - 1) * 1.6;
        const dy = p.y + 0.7 - from, d3 = Math.hypot(10, dy) || 1;
        for (let i = 0; i < q.radialVolley; i++) {
          const a = (i / q.radialVolley) * Math.PI * 2;
          this.projectiles.push({ x: e.x, z: e.z, y: from, vx: Math.cos(a) * (10 / d3) * fast, vz: Math.sin(a) * (10 / d3) * fast, vy: (dy / d3) * fast, life: Math.max(1.3, 24 / fast), damage: spec.damage * 0.65, shot, src: q.kind, by: e, big: 1 + Math.max(0, spec.size - 1) * 0.45 });
        }
        this.emit('spit', { x: e.x, z: e.z, shot });
      }
      const away = Math.hypot(p.x - q.x, p.z - q.z);
      // zones that share `once` (one skill's many rings) strike the player once between them
      const inside = away <= q.r && away >= (q.innerR ?? 0) && (spec.sea || Math.abs(p.y - q.y) <= GIANT_REACH_HEIGHT + 1) && !q.once?.struck && !this.campWardAt(p.x, p.z, p.y);
      if (inside) {
        if (q.once) q.once.struck = true;
        this.hurt(spec.damage * q.blow * this.rules.enemyDamage, q.by);
        // Optional cataclysm pushback when hit by heavy earth/titan strikes
        if (q.status === 'shove' && away > 0.05) {
          const nx = p.x + ((p.x - q.x) / away) * 1.4, nz = p.z + ((p.z - q.z) / away) * 1.4;
          if (this.canStand(nx, nz)) {
            p.x = nx;
            p.z = nz;
          }
        }
      }
      this.emit('quake', { x: q.x, y: q.y, z: q.z, r: q.r, innerR: q.innerR ?? 0, look: q.look, kind: q.kind, color: q.color, skill: q.skill, struck: inside });
      if (away < q.r + 16) this.emit('tremor', { source: 'slam', x: q.x, y: q.y, z: q.z, intensity: inside ? 1 : 0.5 });
    }
  }

  /**
   * How: Finds the closest engaged great creature or active dungeon boss in range.
   * Why: The boss camera and health bar need the same target.
   * Benefits: Both follow the same fight as the player moves between enemies.
   * @returns {Object|null} The live enemy, or null when no qualifying enemy is nearby.
   */
  greatFoeTarget() {
    const p = this.player;
    let best = null, near = Infinity;
    for (const e of this.enemies) {
      const spec = ENEMY_KINDS[e.kind];
      const isDungeonBoss = !!e.dungeon?.isBoss;
      if ((!isGreat(spec.tier) && !isDungeonBoss) || e.disaster || (!(e.engaged > 0) && !isDungeonBoss) || e.hp <= 0) continue;
      const d = Math.hypot(e.x - p.x, e.z - p.z);
      const maxRange = isDungeonBoss ? 32 : 60;
      if (d < near && d < maxRange) [best, near] = [e, d];
    }
    return best;
  }

  // The health and phase of the current great foe. Raids have their own bar (see disasters.js).
  greatFoe() {
    const best = this.greatFoeTarget();
    if (!best) return null;
    const spec = ENEMY_KINDS[best.kind];
    const maxHp = best.maxHp ?? spec.hp;
    return {
      name: best.trialName ?? best.dungeon?.name ?? LORE[best.kind]?.name ?? best.kind,
      tier: best.trialTier ?? spec.tier,
      rank: best.trialFoe ? 'Path Trial' : best.dungeon?.isFinal ? 'Dungeon Sovereign' : best.dungeon?.isBoss ? 'Floor Boss' : tierName(best.kind, spec.tier),
      level: best.level ?? best.dungeon?.level ?? levelOf(best.kind, spec.tier),
      hp: Math.max(0, best.hp), max: maxHp, gates: best.trialGates ?? GATES, gate: best.gate ?? 0, rally: best.rally > 0, ceiling: ceilingOf({ ...spec, hp: maxHp }),
      skill: best.skillShow > 0 ? best.activeSkill?.name ?? null : null,
      skillSlot: best.skillShow > 0 ? best.activeSkill?.slot ?? null : null,
      skills: bossSkillsOf(best.kind, spec).map((s) => s.name),
    };
  }

  // A swing at one of the garrison of a castle that is out to get the player.
  strikeSoldier(v) {
    if (this.neutralZoneBlocked()) return 0;
    const p = this.player, d = Math.hypot(v.x - p.x, v.z - p.z) || 1;
    this.emit('swing', { x: v.x - 0.5, z: v.z - 0.5 });
    if (this.held?.e === 'gloom') this.healPlayer(0.25 * this.heart, 'gloom leech');
    this.wearTool();
    return this.woundSoldier(v, this.attackPower, (v.x - p.x) / d, (v.z - p.z) / d, { melee: true });
  }

  /**
   * Resolves the settlement or port descriptor that owns NPC `v`, if any.
   *
   * How: Parses `v.castle ?? v.place`, returning a port descriptor for `'port:...'` keys or
   * querying `this.gen.settlementFor(x, z)` for villages and castles (excluding `'camp'`).
   * Why: Shared helper used by both initial combat provocation and defeat bounty escalation in `woundSoldier`.
   * Benefits: Avoids duplicating settlement-key resolution across melee, arrow, skill, and Black Hole hits.
   *
   * @param {Object} v - Villager, militia, guard, knight, king, elder, or guildmaster entity.
   * @returns {Object|null} Settlement or port descriptor, or `null` when unaffiliated.
   */
  settlementForNpc(v) {
    const placeKey = v?.castle ?? v?.place;
    if (!placeKey || placeKey === 'camp' || placeKey === 'exile:velaris') return null;
    if (placeKey.startsWith('port:')) {
      return { key: placeKey, kind: 'port', name: v.village, x: v.home?.x ?? v.x, z: v.home?.z ?? v.z };
    }
    const [sx, sz] = placeKey.split(',').map(Number);
    return Number.isFinite(sx) && Number.isFinite(sz) ? this.gen.settlementFor(sx, sz) : null;
  }

  /**
   * Provokes local defenders and triggers settlement wanted heat when a violent skill or Black Hole
   * strikes inside a settlement (village, castle, or port).
   *
   * How: Finds the settlement containing `(x, z)`, raises an initial `law.offend(st, 1, cause)` star if
   * the settlement is not yet wanted (excluding Velaris Sanctuary), and sets nearby guards/defenders
   * within `radius + 16` into `angry` chase state.
   * Why: Casting a Black Hole or large AoE skill directly into a town or castle must immediately
   * trigger garrison and village hostility just like swinging a sword or loosing an arrow.
   * Benefits: Consistent crime & defense response even before a blueprint block finishes breaking.
   *
   * @param {number} x - Impact world X.
   * @param {number} z - Impact world Z.
   * @param {number} [radius=5] - Blast or devour radius.
   * @param {string} [cause='assault'] - Crime label passed to `Law.offend`.
   * @returns {Object|null} Alerted settlement descriptor, or `null`.
   */
  alertSettlementAt(x, z, radius = 5, cause = 'assault') {
    if (this.inNeutralZone) return null;
    const tx = Math.floor(x), tz = Math.floor(z);
    let st = this.gen.settlementAt(tx, tz);
    if (!st) {
      const lm = !this.gen.noLandmarks ? this.gen.landmarkAt(tx, tz) : null;
      if (lm?.kind === 'port') st = { key: 'port:' + lm.key, kind: 'port', name: lm.name, x: lm.x, z: lm.z };
    }
    if (!st) return null;
    if (this.law.heat(st.key) < 1) this.law.offend(st, 1, cause);
    const alertR = Math.max(14, radius + 14);
    for (const u of this.villagers.list) {
      if (u.calm || u.commanded || u.place !== st.key) continue;
      if (u.guard && Math.hypot(u.x - x, u.z - z) <= alertR) this.villagers.provoked(u);
    }
    return st;
  }

  // A blow, arrow, shell or skill lands on one of the garrison after the player. Beaten, they go
  // indoors until morning; the castle wants the player the more for it, and it is worth experience
  // as a creature of that level would be. how: as for woundEnemy. Returns the damage done.
  woundSoldier(v, power, kx = 0, kz = 0, how = {}) {
    if (v.calm) return 0; // Hesper & Velaris sanctuary NPCs never enter combat
    this.engage();
    let amount = power * (1 + this.mod('execute') * (v.hp < (v.maxHp ?? 1) * 0.3 ? 1 : 0));
    const crit = !how.thorns && Math.random() < this.critChance;
    if (crit) amount *= 2 + this.mod('critDamage');
    const y = v.y ?? this.ground(v.x, v.z);
    const leech = how.melee || how.ranged ? this.mod('leech') : 0;
    if (leech) this.healPlayer(this.maxHealth * leech, 'weapon leech');
    this.emit('hit', { x: Math.floor(v.x), z: Math.floor(v.z), crit, amount, object: 'soldier', npc: v, source: hitSource(how), at: { x: v.x, y: y + 1.1, z: v.z }, ...(v.archer ? { level: v.level } : {}) });
    this.villagers.provoked(v); // they turn on the player, and so do the guards who see it
    const st = this.settlementForNpc(v);
    if (st && (how.skill || how.magic) && this.law.heat(st.key) < 1) {
      this.law.offend(st, 1, v.role === 'guildmaster' ? 'guild_crime' : 'assault');
    }
    if (!this.villagers.struck(v, amount, kx, kz)) return amount;
    const title = v.archer ? 'Archer' : RANKS[v.rank]?.title ?? ROLES[v.role]?.title ?? 'Villager';
    if (v.rank) this.gainXp(soldierXp(v.rank, v.lv ?? 1)); // a soldier's beating is worth experience; a townsman's is not
    this.awardNpcWeaponDrop(v);
    this.toast(`You have beaten ${v.name}, ${title} of ${v.village}${v.lv ? ` (Lv ${v.lv})` : ''}. They will be back in the morning`);
    if (st) {
      const isGuild = v.role === 'guildmaster';
      const stars = isGuild || v.role === 'elder' ? 2 : 1;
      this.law.offend(st, stars, isGuild ? 'guild_crime' : 'beaten');
    }
    return amount;
  }

  /**
   * Executes a player melee swing against an active Mercenary or Adventurers' Guild Enforcer.
   *
   * How: Emits swing SFX, applies gloom-blade lifesteal if equipped, wears the held tool, and
   * delegates damage + trait calculations to `woundMercenary()`.
   * Why: Mirrors `strikeSoldier()` so melee combat with bounty hunters feels identical and uses all
   * player weapon enchantments and stats.
   * Benefits:
   * - Clean melee entry point callable from `main.js` and unit tests alike.
   *
   * @param {Object} h - Target active hunter in `this.mercenaries.active`.
   * @returns {number} Final damage dealt.
   */
  strikeMercenary(h) {
    if (this.neutralZoneBlocked()) return 0;
    const p = this.player, d = Math.hypot(h.x - p.x, h.z - p.z) || 1;
    this.emit('swing', { x: h.x - 0.5, z: h.z - 0.5 });
    if (this.held?.e === 'gloom') this.healPlayer(0.25 * this.heart, 'gloom leech');
    this.wearTool();
    return this.woundMercenary(h, this.attackPower, (h.x - p.x) / d, (h.z - p.z) / d, { melee: true });
  }

  /**
   * Applies player melee, ranged, magic, skill, or cannon damage to an active Mercenary or Guild Enforcer.
   *
   * How: Computes execute bonuses, critical hits, and AC Odyssey strength/weakness modifiers via
   * `damageMultiplier(h, how)`, applies player leech, emits `'hit'` for floating damage numbers and
   * SFX, and delegates knockback/defeat rewards to `this.mercenaries.struck()`.
   * Why: Makes inspecting each hunter's strengths and weaknesses tactically meaningful across all
   * combat styles.
   * Benefits:
   * - Single unified damage pipeline for melee, bows, staves, active skills, and vehicle cannons.
   *
   * @param {Object} h - Target active hunter.
   * @param {number} power - Base incoming damage.
   * @param {number} [kx=0] - Normalized knockback X.
   * @param {number} [kz=0] - Normalized knockback Z.
   * @param {Object} [how={}] - Attack delivery channel flags (`melee`, `ranged`, `skill`, `thorns`).
   * @returns {number} Final damage applied.
   */
  woundMercenary(h, power, kx = 0, kz = 0, how = {}) {
    if (!h || !this.mercenaries.active.includes(h)) return 0;
    this.engage();
    const { mul, resisted, weak } = damageMultiplier(h, how);
    let amount = power * mul * (1 + this.mod('execute') * (h.hp < (h.maxHp ?? 1) * 0.3 ? 1 : 0));
    const crit = !how.thorns && Math.random() < this.critChance;
    if (crit) amount *= 2 + this.mod('critDamage');
    const y = h.y ?? this.ground(h.x, h.z);
    const leech = how.melee || how.ranged ? this.mod('leech') : 0;
    if (leech) this.healPlayer(this.maxHealth * leech, 'weapon leech');
    this.emit('hit', {
      x: Math.floor(h.x), z: Math.floor(h.z), crit, amount, object: 'mercenary', npc: h, source: hitSource(how),
      at: { x: h.x, y: y + 1.15, z: h.z }, resisted, weak,
    });
    this.mercenaries.struck(h, amount, kx, kz);
    return amount;
  }

  // What an arrow loosed with this much bow damage strikes for, with the arrow's own bonus.
  arrowDamage(damage, id) { return damage * this.strengthScale * (1 + this.damageBonus('ranged')) + arrowBonus(id); }

  // An arrow leaves the quiver, unless the Fletcher keeps it or the quiver is endless.
  useArrow(slot) {
    if (this.mod('endlessArrows') || Math.random() < this.mod('arrowSave')) return;
    this.inv.removeAt(slot, 1);
  }

  // ---- bows and arrows (the rules are in archery.js) ----
  // On foot or on a mount, above or below the water: the sea is somewhere to fight too. A vehicle
  // has its own controls.
  get canShoot() {
    const v = this.vehicle;
    return !v || !!VEHICLES[v.kind].mount;
  }

  // Can an arrow, a shell or a skill strike this villager? The garrison of a castle that is out to
  // get the player, anyone who has turned on them, and anyone the player has just aimed one at
  // (Villagers.aimedAt), soldier or king. Nobody else: a stray arrow would start a fight by accident.
  fairGame(v) {
    return !v.calm && (this.law.hostile(v) || v.aimed > 0);
  }

  // Everything an arrow can strike, as bodies (see inBody): creatures, the keeper being fought, wild
  // animals, and the villagers who are fair game (fairGame). Tame animals and whatever is being
  // ridden are never struck. aimed: a villager picked out under the cursor, counted while aiming.
  arrowTargets(aimed = null) {
    const out = [];
    // r: the body an area blast reaches; hit: the one an arrow or bolt flying at it strikes. For a great
    // creature both are its whole drawn body (hitBodyOf): legs, wings, head and tail count, not only its middle
    for (const e of this.enemies) {
      const body = hitBodyOf(e.kind);
      out.push({ x: e.x, y: e.y, z: e.z, r: body.r, hit: Math.max(body.r, hitRadiusOf(e.kind)), h: body.h, enemy: e });
    }
    const keeper = this.encounters.active;
    if (keeper) out.push({ x: keeper.x, y: keeper.y ?? this.ground(keeper.x, keeper.z), z: keeper.z, r: 0.9, h: 2.4, keeper });
    for (const a of this.wildlife.list) if (!a.tame) out.push({ x: a.x, y: a.y ?? this.ground(a.x, a.z), z: a.z, r: 0.4, h: 1, animal: a });
    for (const v of this.villagers.list) {
      if (this.fairGame(v) || (v === aimed && !v.calm)) out.push({ x: v.x, y: v.y ?? this.ground(v.x, v.z), z: v.z, r: 0.4, h: 1.8, soldier: v });
    }
    for (const h of this.mercenaries.active) {
      out.push({ x: h.x, y: h.y ?? this.ground(h.x, h.z), z: h.z, r: 0.45, h: 1.85, mercenary: h });
    }
    return out;
  }

  /**
   * Collects every target struck by area-of-effect skills, Black Holes, storms, cones, lines,
   * bursts, and slam shockwaves.
   *
   * How: Starts with `this.arrowTargets()` (monsters, keepers, wild beasts, active mercenaries, and
   * already-hostile/aimed garrison), then appends all non-calm, non-commanded NPCs in `villagers.list`
   * regardless of level (villagers, traders, militia, archers, soldiers, knights, kings, elders,
   * and guildmasters).
   * Why: Previously `(v.lv ?? 1) >= lv` excluded knights, kings, high-level soldiers, and peers from
   * AoE skills and Black Holes; removing that cap ensures every settlement NPC is affected.
   * Benefits: Full AoE & Black Hole immersion across villages, towns, ports, and castles while still
   * protecting Hesper, Velaris Sanctuary NPCs (`calm`), and recruited Royal Retinue allies (`commanded`).
   *
   * @returns {Array<Object>} Combat body descriptors for AoE hit & pull resolution.
   */
  areaTargets() {
    const out = this.arrowTargets();
    for (const v of this.villagers.list) {
      if (v.calm || v.commanded || this.fairGame(v)) continue;
      out.push({ x: v.x, y: v.y ?? this.ground(v.x, v.z), z: v.z, r: 0.4, h: 1.8, soldier: v });
    }
    return out;
  }

  // Loose an arrow from the bow or crossbow in hand. aim: the point {x, y, z} to land it on, or
  // {dir: {x, y, z}} to send it that way when nothing is aimed at; aim.person, a villager it is
  // aimed at, whom it may then strike (Villagers.aimedAt). draw: the share of a full draw.
  // Uses up the first arrows in the inventory. Returns the arrow, or null (saying why) when none flew.
  shoot(aim, draw = 1) {
    const ranged = rangedOf(this.held);
    if (!ranged || !this.canShoot) return null;
    if (this.neutralZoneBlocked()) return null;
    const slot = nextArrowSlot(this.inv.slots);
    if (slot < 0) {
      this.toast('No arrows. Make four from stone, a stick and a feather');
      return null;
    }
    if (aim.person) this.villagers.aimedAt(aim.person);
    const p = this.player, id = this.inv.slots[slot].id;
    const from = { x: p.x, y: p.y + (this.vehicle ? 0.75 : 1.3), z: p.z };
    const { damage, speed } = shotPower(ranged, draw);
    const v = aim.dir ? velocityAlong(aim.dir, speed) : launchVelocity(from, aim, speed);
    this.useArrow(slot);
    const arrow = {
      ...from,
      ...v,
      life: ARROW_LIFE,
      id,
      bowId: this.held.id,
      damage: this.arrowDamage(damage, id),
      edge: ITEMS[id].edge ?? null,
      heavy: !!ranged.reload,
      wet: this.submerged, // loosed under the sea: it flies on through the water
      ...(ranged.great ? { great: ranged.great } : {}),
    };
    this.arrows.push(arrow);
    this.wearTool();
    this.record('shoot');
    this.emit('shoot', { dx: v.vx, dz: v.vz, crossbow: !!ranged.reload, bowId: this.held.id });
    this.emit('inv');
    return arrow;
  }

  /**
   * Casts a long-range magic projectile from the equipped staff or scepter.
   *
   * How: Validates `magicOf(this.held)` and mana, deducts mana cost (with `manaCost` reduction),
   * computes a 3D velocity vector toward `aim` (or `aim.dir`), and spawns a bolt in `actives.shots`.
   * Why: Gives players dedicated long-range magic weapons separate from the Fireball skill,
   * supporting arcane piercing bolts, chilling frost lances, and chaining storm lances.
   * Benefits: Reuses `Actives.tickShots` and `SkillFx` for 3D projectile flight, collision, and FX.
   *
   * @param {Object} [aim={}] - Target world point `{ x, y, z }` or `{ dir: { x, y, z } }`, plus optional `person`.
   * @returns {Object|null} The spawned shot object, or null if blocked or out of mana.
   */
  castWeapon(aim = {}) {
    const magic = magicOf(this.held);
    if (!magic || !this.canShoot) return null;
    if (this.neutralZoneBlocked()) return null;
    const p = this.player;
    const cost = Math.max(1, Math.round(magic.mana * (1 - this.mod('manaCost'))));
    if ((p.mana ?? 0) < cost) {
      this.toast('Not enough mana');
      return null;
    }
    if (aim.person) this.villagers.aimedAt(aim.person);
    const from = { x: p.x, y: p.y + (this.vehicle ? 0.75 : 1.3), z: p.z };
    let ux, uy, uz;
    if (aim.dir) {
      const len = Math.hypot(aim.dir.x, aim.dir.y, aim.dir.z) || 1;
      [ux, uy, uz] = [aim.dir.x / len, aim.dir.y / len, aim.dir.z / len];
    } else {
      const tx = (aim.x ?? p.x) - from.x;
      const ty = (aim.y ?? (this.ground(aim.x ?? p.x, aim.z ?? p.z) + 0.8)) - from.y;
      const tz = (aim.z ?? p.z + 6) - from.z;
      const len = Math.hypot(tx, ty, tz) || 1;
      [ux, uy, uz] = [tx / len, ty / len, tz / len];
    }
    p.mana = Math.max(0, (p.mana ?? 0) - cost);
    // a staff's bolt is a ranged blow, reckoned as an arrow is (arrowDamage): Strength and the damage pool.
    // Spirit and skill power belong to the actives; on every bolt as well they made a staff hit about three
    // times as hard as a sword of the same number.
    const power = magic.damage * this.strengthScale * (1 + this.damageBonus('ranged'));
    // a rod that calls its blow down from the sky: it lands on the spot aimed at, as far as its range
    if (magic.fall) {
      let tx = aim.x, tz = aim.z;
      if (aim.dir || !Number.isFinite(tx) || !Number.isFinite(tz)) {
        const flat = Math.hypot(ux, uz) || 1;
        [tx, tz] = [p.x + (ux / flat) * 8, p.z + (uz / flat) * 8];
      }
      const far = Math.hypot(tx - p.x, tz - p.z);
      if (far > magic.range) [tx, tz] = [p.x + ((tx - p.x) * magic.range) / far, p.z + ((tz - p.z) * magic.range) / far];
      const zone = {
        id: this.held.id, x: tx, z: tz, r: magic.radius ?? 3, subRadius: 0, t: 0, every: 0, wait: magic.delay ?? 0.7,
        power, single: false, self: false, burn: magic.burn ?? 0, stun: magic.stun ?? 0.6, slow: magic.slow ?? 0, fear: 0,
        pull: false, great: magic.great ?? 1, look: magic.look ?? 'meteor', fired: false,
      };
      this.actives.zones.push(zone);
      this.wearTool();
      this.emit('magic', { id: this.held.id, look: zone.look, dx: ux, dz: uz });
      this.emit('progress');
      this.emit('inv');
      return zone;
    }
    // Black Hole staves detonate right at the aimed distance/target so the singularity blooms where
    // the player clicked rather than flying 58 tiles past the target off-screen.
    let travelLeft = magic.range;
    if (magic.blackhole && !aim.dir && Number.isFinite(aim.x) && Number.isFinite(aim.z)) {
      const targetY = Number.isFinite(aim.y) ? aim.y : this.ground(aim.x, aim.z) + 0.85;
      const distToAim = Math.hypot(aim.x - from.x, targetY - from.y, aim.z - from.z);
      travelLeft = Math.max(1.2, Math.min(magic.range, distToAim - 0.35));
    }
    const shot = {
      id: this.held.id,
      x: from.x + ux * 0.6,
      y: from.y + uy * 0.4,
      z: from.z + uz * 0.6,
      vx: ux * magic.speed,
      vy: uy * magic.speed,
      vz: uz * magic.speed,
      left: travelLeft,
      power,
      radius: magic.radius ?? 0,
      pierce: !!magic.pierce,
      burn: magic.burn ?? 0,
      slow: magic.slow ?? 0,
      chain: magic.chain ?? 0,
      leap: magic.leap ?? 0,
      great: magic.great ?? 1,
      pull: !!magic.pull,
      blackhole: !!magic.blackhole,
      storm: magic.storm ? { ...magic.storm } : null,
      time: magic.time ?? 0,
      every: magic.every ?? 0,
      ...(magic.edge ? { edge: magic.edge } : {}),
      ...(magic.stun ? { stun: magic.stun } : {}),
      struck: new Set(),
      look: magic.look ?? this.held.id,
    };
    this.actives.shots.push(shot);
    this.wearTool();
    this.emit('magic', { id: this.held.id, look: shot.look, dx: ux, dz: uz });
    this.emit('progress');
    this.emit('inv');
    return shot;
  }

  // Arrows in flight fall as they go and strike the first body or solid thing in their way. One
  // that misses stays stuck where it landed for a while, and walking over it picks it up again.
  updateArrows(dt) {
    const p = this.player, bodies = this.arrows.length ? this.arrowTargets() : [];
    for (const a of [...this.arrows]) {
      const hit = fly(a, dt, (pt) => bodies.find((b) => inBody(pt, b) && this.stillThere(b)) ?? this.arrowStop(pt, a.wet));
      const gone = hit === 'lost' || (!hit && (a.life <= 0 || Math.hypot(a.x - p.x, a.z - p.z) > 64));
      if (!hit && !gone) continue;
      this.arrows.splice(this.arrows.indexOf(a), 1);
      if (hit === 'stuck') {
        const atx = Math.floor(a.x), atz = Math.floor(a.z);
        if (this.arrowBlocked(atx, atz, this.gen.tile(atx, atz), a)) {
          this.damageStructureAt(atx, atz, Math.max(0.8, (a.damage ?? 4) * 0.14), { breakRoofFloor: false });
        }
        this.stickArrow(a);
      } else if (hit && !gone) this.arrowHit(hit, a);
    }
    const low = p.y - (this.vehicle ? 2.6 : 0.8); // from the saddle the ground is further down
    for (const s of [...this.stuck]) {
      s.age += dt;
      const near = Math.hypot(s.x - p.x, s.z - p.z) < PICKUP_REACH && s.y > low && s.y < p.y + 2.2;
      if (near && this.inv.add(s.id, 1) === 0) {
        this.stuck.splice(this.stuck.indexOf(s), 1);
        this.toast(`+1 ${ITEMS[s.id].name}`);
        this.emit('inv');
        this.emit('pickup');
      } else if (s.age > STUCK_SECONDS) this.stuck.splice(this.stuck.indexOf(s), 1);
    }
  }

  // What an arrow at this point has run into: 'stuck' for rock, the ground, a wall or a tree; 'lost'
  // for water, where it sinks, and lava, where it burns; null for open air. Loosed by the player
  // under the surface (wet), a shot flies on through the water and stops only at the seabed.
  arrowStop(pt, wet = false) {
    const tx = Math.floor(pt.x), tz = Math.floor(pt.z), t = this.gen.tile(tx, tz);
    if (t.lava && pt.y <= t.h + 0.05) return 'lost';
    if (t.water && pt.y < t.h && !rockAt(t, pt.y) && (!wet || pt.y <= t.bed)) return wet ? 'stuck' : 'lost';
    if (rockAt(t, pt.y)) return 'stuck';
    return this.arrowBlocked(tx, tz, t, pt) ? 'stuck' : null;
  }

  // Does something built or growing on this tile stand in the way of an arrow at this point? An
  // arrow loop lets arrows through, as it was made to.
  arrowBlocked(tx, tz, t, pt) {
    const stops = (obj, base) => {
      const od = obj && OBJECTS[obj.t];
      if (!od || obj.t === 'slit_window' || pt.y < base || pt.y > base + heightOf(obj.t)) return false;
      if (isSquareBlocker(obj, od)) return true;
      return !!od.solid && Math.hypot(pt.x - tx - 0.5, pt.z - tz - 0.5) < od.solid;
    };
    if (!t.water && stops(this.world.get(tx, tz), t.h)) return true;
    for (let l = 1; l <= TOP_LEVEL; l++) if (stops(this.world.getAt(tx, tz, l), t.h + l * STOREY)) return true;
    return this.world.seatsAt(tx, tz).some((s) => stops(this.world.getAt(tx, tz, s), seatY(s)));
  }

  // An arrow strikes a body: a creature is wounded and knocked back the way it flew, the keeper is
  // struck as by a blow (if the arrow is strong enough to wake it), a wild animal is hunted.
  arrowHit(b, a) {
    const flat = Math.hypot(a.vx, a.vz) || 1;
    // a weapon made for giants (the siege arbalest) hits a great creature this many times as hard
    const giant = a.great && b.enemy && isGreat(ENEMY_KINDS[b.enemy.kind].tier) ? a.great : 1;
    if (b.enemy) this.woundEnemy(b.enemy, a.damage * giant, a.edge, a.vx / flat, a.vz / flat, a.heavy ? 0.4 : 0.2, a.heavy ? 5 : 3, { ranged: true });
    else if (b.keeper) this.encounters.shot(this, b.keeper, a.damage);
    else if (b.animal) this.wildlife.hit(b.animal, a.damage, false);
    else if (b.soldier) this.woundSoldier(b.soldier, a.damage, a.vx / flat, a.vz / flat, { ranged: true });
    else if (b.mercenary) this.woundMercenary(b.mercenary, a.damage, a.vx / flat, a.vz / flat, { ranged: true });
    this.emit('arrowhit', { x: a.x, y: a.y, z: a.z, id: a.id, bowId: a.bowId ?? null, edge: a.edge ?? null, great: a.great ?? 1 });
  }

  // Is what this body stands for still about? An arrow flies on past one that has just fallen.
  stillThere(b) {
    if (b.soldier) return this.villagers.list.includes(b.soldier) && this.fairGame(b.soldier);
    if (b.mercenary) return this.mercenaries.active.includes(b.mercenary);
    return b.enemy ? this.enemies.includes(b.enemy) : b.animal ? this.wildlife.list.includes(b.animal) : b.keeper === this.encounters.active;
  }

  stickArrow(a) {
    this.stuck.push({ x: a.x, y: a.y, z: a.z, vx: a.vx, vy: a.vy, vz: a.vz, id: a.id, age: 0 });
    if (this.stuck.length > MAX_STUCK) this.stuck.shift();
    this.emit('arrowstuck', { x: a.x, y: a.y, z: a.z });
  }

  // ---- the tank: its blade and its gun (the numbers are in tank.js) ----
  // Ground that neither the blade nor a shell touches: water, lava and ice; the ground of a
  // settlement, of Hesper's camp or of a seal; and any tile with something built on it, on any storey or in the rock, or with
  // something set down there that is not wild growth.
  sparedGround(x, z) {
    const t = this.gen.tile(x, z), w = this.world;
    if (t.water || t.lava || t.ice || this.gen.settlementAt(x, z) || this.gen.campAt(x, z) || this.gen.beginningCityAt(x, z) || this.gen.exileCityAt(x, z) || this.gen.twelveAt(x, z)) return true;
    const obj = w.get(x, z);
    if (obj && !crushable(obj)) return true;
    if (w.getFloor(x, z) || w.getRoof(x, z) || w.seatsAt(x, z).length) return true;
    for (let l = 1; l <= TOP_LEVEL; l++) if (w.cell(x, z, l)) return true;
    return false;
  }

  // Wild growth under the tracks or in a blast: flattened, to grow back in time. Nothing is kept.
  crush(x, z) {
    const obj = this.world.get(x, z);
    if (!crushable(obj)) return false;
    this.world.remove(x, z, this.day, obj.regrow ?? OBJECTS[obj.t].regrow);
    this.damage.delete(x + ',' + z);
    this.emit('hit', { x, z, object: obj.t, destroyed: true });
    return true;
  }

  // Fire over the ground round (x, z): what grows there (trees, bushes, crops left wild) burns away, to
  // grow back in time, and the buildings in reach catch light (damageNonPlayerStructures). The view
  // draws flames on each tile that burned ('scorch').
  scorch(x, z, r) {
    const burned = [];
    for (let tz = Math.floor(z - r); tz <= Math.floor(z + r); tz++) {
      for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) {
        if (Math.hypot(tx + 0.5 - x, tz + 0.5 - z) > r) continue;
        const obj = this.world.get(tx, tz);
        if (!crushable(obj) || this.sparedGround?.(tx, tz)) continue;
        if (this.crush(tx, tz)) burned.push({ x: tx + 0.5, y: this.topAt(tx + 0.5, tz + 0.5), z: tz + 0.5, tree: !!obj.t.startsWith('tree_') || heightOf(obj.t) > 2 });
      }
    }
    if (burned.length) this.emit('scorch', { x, z, r, burned });
    return burned.length;
  }

  // The rock between two heights of a tile taken away all at once, as a pick would but with nothing
  // kept. Never into bedrock, and never below the waterline beside water, unless `flood`: then the
  // shore goes and the water beside it pours in, as when the player digs there (a giant's work).
  // Returns whether any went.
  cutGround(x, z, y0, y1, flood = false) {
    const t = this.gen.tile(x, z);
    if (y1 <= y0) return false;
    const col = columnOf(t);
    if (rockBetween(col, y0, y1) <= 0) return false;
    // Blasts and blades break whole pieces, including crafted slabs where present.
    y0 = terrainPiece(t, y0 + 1e-6)[0];
    y1 = terrainPiece(t, y1 - 1e-6)[1];
    // (the waterline is that of the water beside it: the sea's, or a river's)
    for (const [dx, dz] of flood ? [] : [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = this.gen.tile(x + dx, z + dz);
      if (n.water && y0 < n.h) y0 = Math.ceil(n.h / CUBE) * CUBE;
    }
    y0 = Math.max(y0, BEDROCK);
    if (y1 - y0 < BLOCK - 1e-9 || rockBetween(col, y0, y1) <= 0) return false;
    const next = mine(col, y0, y1), edit = { ...next, put: cutPut(t.put, y0, y1) }, water = flood ? this.floodLevel(x, z, t, next) : null;
    if (water) Object.assign(edit, { wet: true, flood: water.h, salt: water.salt || undefined });
    this.gen.setGround(x, z, edit);
    this.dropTorches(x, z, y0, y1);
    this.world.changed(x, z, true);
    if (water) this.spreadWater(x, z, water.h, water.salt);
    return true;
  }

  // A tank with its middle at (x, z), pointing along dir, clears the ground it covers: wild growth
  // in the way is crushed, and where a tile has no floor it can drive to (ground rising more steeply
  // than it can climb, or rock too low over it) that is cut down to a ramp it can climb, with room
  // above for the hull. A cave or tunnel it fits is driven into, not cut. Returns whether there was
  // any work to do.
  bulldoze(v, x, z, dir) {
    const spec = VEHICLES[v.kind], hl = spec.halfLength, hw = spec.halfWidth, climb = spec.climb ?? 0.55;
    const reach = Math.hypot(hl, hw) + 1, c = Math.cos(dir), s = Math.sin(dir);
    let worked = false;
    for (let tz = Math.floor(z - reach); tz <= Math.floor(z + reach); tz++) {
      for (let tx = Math.floor(x - reach); tx <= Math.floor(x + reach); tx++) {
        const dx = tx + 0.5 - x, dz = tz + 0.5 - z, along = dx * c - dz * s, across = dx * s + dz * c;
        const a = Math.abs(along), b = Math.abs(across), girth = this.obstacleAt(tx, tz);
        if (a < hl + girth && b < hw + girth && this.crush(tx, tz)) worked = true;
        if (a > hl || b > hw) continue; // only tiles whose middle is under it are its ground
        const t = this.gen.tile(tx, tz), d = Math.hypot(along, across), blade = bladeHeight(v.y, d, climb, SLOPE);
        const room = Math.min((spec.seat ?? 0) + PLAYER_HEIGHT, 2);
        const reached = floorFor(t, v.y, { up: climb + SLOPE * d, down: climb, height: room }) !== null || this.openBelow(v, t);
        if (reached || this.sparedGround(tx, tz)) continue;
        if (this.cutGround(tx, tz, blade, Math.max(t.h, blade + CLEARANCE))) worked = true;
      }
    }
    return worked;
  }

  // The gun of the tank being ridden turns toward a point {x, z}.
  aimCannon(at) {
    const v = this.vehicle;
    if (v && VEHICLES[v.kind].cannon && at) v.aim = aimAt(v.x, v.z, at.x, at.z);
  }

  // Fire the tank's gun at a point {x, y, z}: the turret swings round and a shell flies on the arc
  // that lands it there (or falls short, out of range). Only from a tank that is sound and has
  // fuel, once it has reloaded. Returns the shell, or null.
  fireCannon(at) {
    const v = this.vehicle;
    if (!v || !VEHICLES[v.kind].cannon || this.cannonReload > 0 || !at) return null;
    const state = this.vehicleStatus(v);
    if (state.disabled || state.empty) return null;
    this.aimCannon(at);
    const gun = VEHICLES[v.kind].ship ? SHIP_CANNON : CANNON; // a galleon's guns are lighter than the tank's
    const from = { x: v.x + Math.cos(v.aim) * gun.muzzle, y: v.y + gun.height, z: v.z - Math.sin(v.aim) * gun.muzzle };
    const shell = { ...from, ...launchVelocity(from, at, gun.speed), life: gun.life, range: gun.range, power: gun.power ?? 1, ship: !!VEHICLES[v.kind].ship };
    this.shells.push(shell);
    this.cannonReload = gun.reload;
    if (VEHICLES[v.kind].fuelPerMetre) this.burnFuel(v, gun.fuel / VEHICLES[v.kind].fuelPerMetre);
    this.record('tankfire');
    this.emit('tankfire', { x: from.x, y: from.y, z: from.z, aim: v.aim });
    return shell;
  }

  // Shells fall as they fly, and burst on the first body, rock, ground, wall or tree in their way.
  // In water or lava one is only swallowed up.
  updateShells(dt) {
    this.cannonReload = Math.max(0, this.cannonReload - dt);
    if (!this.shells.length) return;
    const p = this.player, bodies = this.arrowTargets();
    for (const s of [...this.shells]) {
      const hit = fly(s, dt, (pt) => bodies.find((b) => inBody(pt, b) && this.stillThere(b)) ?? this.arrowStop(pt));
      if (!hit && s.life > 0 && Math.hypot(s.x - p.x, s.z - p.z) < (s.range ?? CANNON.range)) continue;
      this.shells.splice(this.shells.indexOf(s), 1);
      const tile = this.gen.tile(Math.floor(s.x), Math.floor(s.z));
      if (hit === 'lost') {
        this.emit('shellsplash', { x: s.x, y: s.y, z: s.z, lava: tile.lava });
        // a ship's shell bursts as it goes under, where the sea's creatures are (the water spares the ground)
        if (s.ship && tile.water && !tile.lava) this.blast(s.x, s.y, s.z, s.power, true);
      } else if (hit) this.blast(s.x, s.y, s.z, s.power ?? 1, !!s.ship);
    }
  }

  // A shell bursts at (x, y, z): a round crater is torn out of the ground in reach, wild growth
  // there is flattened, and every creature and wild animal near it is hurt and thrown back, the
  // nearest worst. Whoever fired is not safe either: a shell bursting by the tank strikes it as
  // any blow does, the hull taking most of it and the crew the rest, judged from the nearest side
  // of the hull. A vehicle standing empty nearby takes the whole blow, there being nobody inside
  // to share it (a saddled mount too). Built things, settlements and water are spared.
  // `scale`: the share of the full blast. `ship`: a ship's shell, which spares the ship that fired it and
  // its crew (a click on the sea close beside the hull is easy to make), and the plants of the sea bed.
  blast(x, y, z, scale = 1, ship = false) {
    const R = CANNON.radius;
    this.damageNonPlayerStructures(x, z, R, Math.max(3, 6 * scale), { spareWater: ship });
    for (let tz = Math.floor(z - R); tz <= Math.floor(z + R); tz++) {
      for (let tx = Math.floor(x - R); tx <= Math.floor(x + R); tx++) {
        const reach = craterReach(Math.hypot(tx + 0.5 - x, tz + 0.5 - z), R);
        if (reach <= 0) continue;
        const here = this.gen.tile(tx, tz), base = here.h;
        if (ship && here.water) continue; // the water spares the ground, and what grows on the bed
        if (base < y + reach && base + 3 > y - reach) this.crush(tx, tz); // growth at the height of the blast
        if (this.sparedGround(tx, tz)) continue;
        const lo = Math.round((y - reach) / BLOCK) * BLOCK, hi = Math.round((y + reach) / BLOCK) * BLOCK;
        this.cutGround(tx, tz, lo, hi);
      }
    }
    for (const b of this.arrowTargets()) {
      const d = Math.hypot(b.x - x, b.z - z, Math.max(0, b.y - y, y - b.y - b.h));
      const power = blastPower(d, R) * this.damageScale * scale;
      if (power <= 0) continue;
      const flat = Math.hypot(b.x - x, b.z - z) || 1, kx = (b.x - x) / flat, kz = (b.z - z) / flat;
      if (b.enemy) this.woundEnemy(b.enemy, power, null, kx, kz, 0.6, 8);
      else if (b.keeper) this.encounters.shot(this, b.keeper, power);
      else if (b.animal) this.wildlife.hit(b.animal, power, false);
      else if (b.soldier) this.woundSoldier(b.soldier, power, kx, kz, { skill: true });
      else if (b.mercenary) this.woundMercenary(b.mercenary, power, kx, kz, { skill: true });
    }
    const p = this.player, v = this.vehicle, above = (foot, tall) => Math.max(0, foot - y, y - foot - tall);
    const near = v ? Math.hypot(footprintDistance(v, x, z), above(v.y, HULL_HEIGHT)) : Math.hypot(p.x - x, p.z - z, above(p.y, PLAYER_HEIGHT));
    const own = blastPower(near, R) * scale;
    if (own > 0 && !ship) this.hurt(own, { x, z });
    for (const parked of [...this.vehicles]) {
      if (parked === v) continue;
      const power = blastPower(Math.hypot(footprintDistance(parked, x, z), above(parked.y, HULL_HEIGHT)), R) * scale;
      if (power > 0) this.damageVehicle(power, { x, z }, parked);
    }
    this.record('shellburst');
    this.emit('shellburst', { x, y, z, radius: R });
  }

  /**
   * Restores any takeoff-shattered crater tiles whose 0.5-day recovery timestamp has elapsed.
   *
   * How: Iterates `this.shatteredGround`, compares `this.day + this.time >= entry.at`, removes expired
   * entries, calls `this.gen.setGround(tx, tz, entry.prev ?? null)`, and marks affected world columns dirty.
   * Why: Flight takeoff craters temporarily fracture the ground and must heal back after half a day
   * without overwriting tiles later modified manually by mining or building.
   * Benefits: Time-based recovery works seamlessly across real-time ticks, sleeping, and save/load.
   *
   * @returns {number} Number of restored crater tiles.
   */
  restoreShatteredGround() {
    if (!this.shatteredGround.size) return 0;
    const now = this.day + this.time;
    let restored = 0;
    for (const [key, entry] of [...this.shatteredGround.entries()]) {
      if (now < entry.at) continue;
      const [tx, tz] = key.split(',').map(Number);
      this.shatteredGround.delete(key);
      this.gen.setGround(tx, tz, entry.prev ?? null);
      this.world.changed(tx, tz, true);
      restored++;
    }
    return restored;
  }

  /**
   * Routes radial shockwave or collision impact damage to any combat target descriptor from `arrowTargets()`.
   *
   * How: Dispatches uniformly to `woundEnemy`, `encounters.shot`, `wildlife.hit`, `woundSoldier`, or
   * `woundMercenary` using consistent directional knockback `(kx, kz)`, stun duration, and element edge.
   * Why: Prevents duplicating the 5-way entity branch across `soarDropCollide`, `soarImpact`, and crater slams.
   * Benefits: Consistent combat accounting, stun, and elemental edges across all dive and slam skills.
   *
   * @param {object} b - Target descriptor returned by `this.arrowTargets()`.
   * @param {number} power - Computed impact damage before resistances.
   * @param {string|null} edge - Optional elemental edge tag (`'ember'`, `'space'`, etc.).
   * @param {number} kx - Normalized knockback X direction.
   * @param {number} kz - Normalized knockback Z direction.
   * @param {number} stun - Stun duration in seconds for staggerable foes.
   * @param {number} knock - Knockback impulse magnitude.
   * @returns {boolean} True when a valid target took the hit.
   */
  strikeImpactTarget(b, power, edge, kx, kz, stun = 0.8, knock = 8) {
    if (b.enemy) {
      this.woundEnemy(b.enemy, power, edge, kx, kz, stun, knock, { skill: true });
      return true;
    }
    if (b.keeper) {
      this.encounters.shot(this, b.keeper, power);
      return true;
    }
    if (b.animal) {
      this.wildlife.hit(b.animal, power, false);
      return true;
    }
    if (b.soldier) {
      this.woundSoldier(b.soldier, power, kx, kz, { skill: true });
      return true;
    }
    if (b.mercenary) {
      this.woundMercenary(b.mercenary, power, kx, kz, { skill: true });
      return true;
    }
    return false;
  }

  /**
   * Deals immediate collision damage to enemies intercepted mid-air during a drop-from-flight dive.
   *
   * How: Sweeps the diver's vertical segment `[y, prevY + PLAYER_HEIGHT]` against all non-tame targets
   * within horizontal body reach, marks each hit target in `this.soarDropStruck` so a single dive hits
   * once cleanly before ground impact, and invokes `strikeImpactTarget`.
   * Why: Dropping from flight must hurt enemies FIRST upon body collision rather than letting enemies
   * counter-hit the plummeting player before touchdown.
   * Benefits: Responsive aerial dive-tackles paired with full player invulnerability during descent.
   *
   * @param {number} x - Player X position.
   * @param {number} y - Player feet Y after this physics step.
   * @param {number} prevY - Player feet Y before this physics step.
   * @param {number} z - Player Z position.
   * @returns {number} Number of enemies struck in this dive step.
   */
  soarDropCollide(x, y, prevY, z) {
    if (this.inNeutralZone || !this.soarDropping) return 0;
    const edge = this.hasEffect('fireWalk') ? 'ember' : (this.held?.e ?? null);
    const dropDist = Math.max(0, (this.soarPeak ?? prevY) - y);
    const basePower = (SOAR_IMPACT.landDamage * 0.85 + Math.min(24, dropDist * SOAR_IMPACT.heightDamage))
      * this.damageScale * (1 + this.effectiveStats.spirit * 0.01);
    let struck = 0;
    for (const b of this.areaTargets()) {
      if (b.animal && b.animal.tame) continue;
      const ref = b.enemy ?? b.keeper ?? b.animal ?? b.soldier ?? b.mercenary;
      if (!ref || this.soarDropStruck?.has(ref)) continue;
      const top = b.y + (b.h ?? 1.4);
      if (prevY + PLAYER_HEIGHT < b.y - 0.1 || y > top + 0.1) continue;
      const distXZ = Math.hypot(b.x - x, b.z - z);
      if (distXZ > (b.r ?? 0.6) + 0.95) continue;
      this.soarDropStruck?.add(ref);
      const flat = distXZ || 1;
      if (this.strikeImpactTarget(b, basePower, edge, (b.x - x) / flat, (b.z - z) / flat, 1.0, 9)) {
        struck++;
        this.emit('soardropcollision', { x: b.x, y: b.y + (b.h ?? 1) * 0.5, z: b.z });
      }
    }
    return struck;
  }

  /**
   * Carves a radial terrain crater around `(x, z)` while crushing wild foliage and sparing settlements,
   * dungeons, water, and built tiles.
   *
   * How: Iterates tiles inside `radius`, computes smooth `craterReach`, crushes wild growth via `crush()`,
   * skips protected `sparedGround`/`dungeonAt` tiles, and cuts `[lo, hi]` rock bands via `cutGround`.
   * When `shatterAt` is supplied (flight takeoff craters), records pre-cut ground in `shatteredGround`
   * so terrain heals automatically after half a day; otherwise clears any pending respawn on carved tiles.
   * Why: Shared by `soarImpact`, Hero Descent craters, and Black Hole devouring so all terrain-altering
   * abilities enforce identical protection rules and zero duplicated loops.
   * Benefits: Consistent crater physics, zero settlement/dungeon griefing, and clean half-day takeoff repair.
   *
   * @param {number} x - Center world X.
   * @param {number} z - Center world Z.
   * @param {number} radius - Crater outer radius in tiles.
   * @param {number} maxDepth - Maximum vertical cut depth in meters.
   * @param {{ surfaceY?: number|null, shatterAt?: number|null, crushAll?: boolean }} [opts={}] - Carving options.
   * @returns {number} Count of dented/carved tiles.
   */
  carveBowl(x, z, radius, maxDepth, { surfaceY = null, centerY = null, shatterAt = null, crushAll = false } = {}) {
    const sy = surfaceY ?? this.standY(x, z, this.player.y);
    let dented = 0;
    for (let tz = Math.floor(z - radius); tz <= Math.floor(z + radius); tz++) {
      for (let tx = Math.floor(x - radius); tx <= Math.floor(x + radius); tx++) {
        const dist = Math.hypot(tx + 0.5 - x, tz + 0.5 - z);
        const reach = craterReach(dist, radius);
        if (reach <= 0) continue;
        const here = this.gen.tile(tx, tz);
        const top = Math.max(here.h, ...surfaces(here));
        const base = Number.isFinite(centerY) ? Math.min(top, Math.max(here.h, centerY)) : here.h;
        if (crushAll || (base < sy + reach && base + 3 > sy - reach)) {
          this.crush(tx, tz);
        }
        if (this.sparedGround(tx, tz) || this.gen.dungeonAt?.(tx, tz)) continue;
        const key = `${tx},${tz}`;
        const prev = shatterAt != null && !this.shatteredGround.has(key)
          ? (this.gen.ground.has(key) ? { ...this.gen.ground.get(key) } : null)
          : null;
        const depth = Math.min(maxDepth, Math.max(BLOCK, reach * 0.72));
        const lo = Math.round((base - depth) / BLOCK) * BLOCK;
        const hi = Math.round((base + Math.min(2.0, reach)) / BLOCK) * BLOCK;
        if (this.cutGround(tx, tz, lo, hi)) {
          dented++;
          if (shatterAt != null) {
            const existing = this.shatteredGround.get(key);
            this.shatteredGround.set(key, { at: shatterAt, prev: existing ? existing.prev : prev });
          } else {
            this.shatteredGround.delete(key);
          }
        }
      }
    }
    return dented;
  }

  /**
   * Checks whether a roof on `(tx, tz, level)` is a world/settlement-generated roof not placed by the player.
   *
   * How: Verifies the tile is absent from `this.playerRoofs` and has a live world/settlement roof source.
   * Why: Attacks must be able to destroy native village/castle/port roofs while sparing anything built by the player.
   * Benefits: Clean single-source predicate shared across structure damage helpers.
   *
   * @param {number} tx - World tile X.
   * @param {number} tz - World tile Z.
   * @param {number} [level=0] - Storey level (`0`..`TOP_LEVEL`).
   * @returns {boolean} True when the roof is non-player-built.
   */
  isNativeRoof(tx, tz, level = 0) {
    if (this.playerRoofs.has(`${tx},${tz},${level}`)) return false;
    return !!(level ? (this.gen.upperAt?.(tx, tz, level)?.roof || this.world.seatMade?.(tx, tz, level)?.roof) : this.gen.roofAt?.(tx, tz));
  }

  /**
   * Checks whether a floor on `(tx, tz, level)` is a world/settlement-generated floor not placed by the player.
   *
   * How: Verifies the tile is absent from `this.playerFloors` and originates from a native settlement/seat definition.
   * Why: Ensures native upper floors and paved settlement floors can be battered down by attacks without risking player builds.
   * Benefits: Backwards-compatible even when older saves lack explicit `playerFloors` sets.
   *
   * @param {number} tx - World tile X.
   * @param {number} tz - World tile Z.
   * @param {number} [level=0] - Storey level (`0`..`TOP_LEVEL`).
   * @returns {boolean} True when the floor is non-player-built.
   */
  isNativeFloor(tx, tz, level = 0) {
    if (this.playerFloors.has(`${tx},${tz},${level}`)) return false;
    return !!(level ? (this.gen.upperAt?.(tx, tz, level)?.floor || this.world.seatMade?.(tx, tz, level)?.floor) : this.gen.floorAt?.(tx, tz));
  }

  /**
   * Applies combat attack damage to destructible structures (walls, stone piers/pillars, doors, chimneys,
   * windows, furniture, craftables, roofs, floors, and player-built or native houses) on tile `(tx, tz)`
   * across levels `0..TOP_LEVEL`.
   *
   * How: Inspects objects, roofs, and floors from top storey down. Destroys both settlement-built and
   * player-built structures (`placed: true`, `playerFloors`, `playerRoofs`) unless `sparePlaced` is set
   * (used by flight takeoff slams so launching beside camp spares the player's own station). Strictly
   * preserves chests/cabinets holding items, lost bags, fixed quest/story shrines, hoards, caches,
   * and indestructible dungeon stones. Triggers `castleStruck()` for bounty/law enforcement when
   * settlement pieces are struck.
   * Why: Ensures melee strikes, arrows, magic staves, cannon shells, landing slams, Hero Descent, and
   * Black Holes shatter every structural element—including walls, pillars, doors, craftables, and houses.
   * Benefits: One unified destruction and protection path shared across every combat action.
   *
   * @param {number} tx - Tile X coordinate.
   * @param {number} tz - Tile Z coordinate.
   * @param {number} [damage=1] - Damage dealt to structure durability.
   * @param {{ breakRoofFloor?: boolean, sparePlaced?: boolean }} [opts={}] - Damage options.
   * @returns {boolean} True when at least one destructible piece was damaged or destroyed.
   */
  damageStructureAt(tx, tz, damage = 1, { breakRoofFloor = true, sparePlaced = false } = {}) {
    if (damage <= 0) return false;
    const w = this.world;
    let affected = false;
    let groundFell = false;
    const isProtected = (o, od) => !od || od.hp === Infinity || o.fixed || o.t === 'lostbag'
      || o.items?.some(Boolean) || od.hoard || od.cache || od.opens || od.dungeon || od.fortress || od.story;
    const canBreakObj = (o) => o && (!sparePlaced || !o.placed) && !isProtected(o, OBJECTS[o.t]);
    const canBreakRoof = (l) => {
      const r = w.getRoof(tx, tz, l);
      return r && (!sparePlaced || this.isNativeRoof(tx, tz, l)) ? r : null;
    };
    const canBreakFloor = (l) => {
      const f = w.getFloor(tx, tz, l);
      return f && (!sparePlaced || this.isNativeFloor(tx, tz, l)) ? f : null;
    };
    const clearBedIfMatches = (o, l) => {
      const bed = this.player.bed;
      if (o.t === 'bed' && bed && bed.x === tx && bed.z === tz && (bed.l ?? 0) === l) this.player.bed = null;
    };
    for (let l = TOP_LEVEL; l >= 0; l--) {
      const obj = w.getAt(tx, tz, l);
      if (canBreakObj(obj)) {
        const od = OBJECTS[obj.t];
        const key = `${tx},${tz}${l ? ',' + l : ''}`;
        const hp = (this.damage.get(key) ?? od.hp ?? 2) - damage;
        this.emit('hit', { x: tx, z: tz, object: obj.t, destroyed: hp <= 0, ...(l ? { level: l } : {}) });
        this.castleStruck(tx, tz, l, 'obj', obj.t, hp <= 0);
        affected = true;
        if (hp > 0) {
          this.damage.set(key, hp);
        } else {
          this.damage.delete(key);
          clearBedIfMatches(obj, l);
          w.removeAt(tx, tz, l, this.day, od.regrow ?? 0);
          if (l === 0) groundFell = true;
        }
      }
      if (breakRoofFloor) {
        const roof = canBreakRoof(l);
        if (roof) {
          this.castleStruck(tx, tz, l, 'roof', roof, true);
          w.setRoof(tx, tz, null, l);
          this.playerRoofs.delete(`${tx},${tz},${l}`);
          this.emit('hit', { x: tx, z: tz, object: roof, destroyed: true, ...(l ? { level: l } : {}) });
          affected = true;
        }
        const floor = (l > 0 || damage >= 2) ? canBreakFloor(l) : null;
        if (floor) {
          this.castleStruck(tx, tz, l, 'floor', floor, true);
          w.setFloor(tx, tz, null, l);
          this.playerFloors.delete(`${tx},${tz},${l}`);
          this.emit('hit', { x: tx, z: tz, object: floor, destroyed: true, ...(l ? { level: l } : {}) });
          affected = true;
        }
      }
    }
    // Collapse any unsupported upper-storey walls, pillars, roofs, or floors above a destroyed ground tile.
    if (groundFell && !w.getAt(tx, tz, 0)) {
      for (let ul = 1; ul <= TOP_LEVEL; ul++) {
        const upObj = w.getAt(tx, tz, ul);
        if (canBreakObj(upObj)) {
          this.damage.delete(`${tx},${tz},${ul}`);
          clearBedIfMatches(upObj, ul);
          w.removeAt(tx, tz, ul);
        }
        if (canBreakRoof(ul)) { w.setRoof(tx, tz, null, ul); this.playerRoofs.delete(`${tx},${tz},${ul}`); }
        if (canBreakFloor(ul)) { w.setFloor(tx, tz, null, ul); this.playerFloors.delete(`${tx},${tz},${ul}`); }
      }
    }
    return affected;
  }

  /**
   * Damages or destroys all destructible structures within circular radius `radius` around `(x, z)`.
   *
   * How: Samples tiles inside `radius` around `(x, z)`, attenuating `damage` smoothly by radial proximity
   * and delegating each tile to `damageStructureAt()`.
   * Why: Shared AoE entry point for AoE skills, magic bursts, cannon blasts, Hero Descent, and Black Holes.
   * Benefits: Zero duplicated spatial loops and consistent destruction/law rules across all combat AoEs.
   *
   * @param {number} x - Center world X.
   * @param {number} z - Center world Z.
   * @param {number} [radius=1.5] - Blast radius in tiles.
   * @param {number} [damage=2] - Peak structural damage at the center.
   * @param {{ breakRoofFloor?: boolean, sparePlaced?: boolean }} [opts={}] - Forwarding options for `damageStructureAt`.
   * @returns {number} Number of affected tiles.
   */
  damageNonPlayerStructures(x, z, radius = 1.5, damage = 2, opts = {}) {
    let count = 0;
    for (let tz = Math.floor(z - radius); tz <= Math.floor(z + radius); tz++) {
      for (let tx = Math.floor(x - radius); tx <= Math.floor(x + radius); tx++) {
        const dist = Math.hypot(tx + 0.5 - x, tz + 0.5 - z);
        if (dist > radius + 0.35) continue;
        if (opts.spareWater && this.gen.tile(tx, tz).water) continue;
        const local = Math.max(0.5, damage * (1 - dist / (radius + 1.2)));
        if (this.damageStructureAt(tx, tz, local, opts)) count++;
      }
    }
    return count;
  }

  /**
   * Carves an impact crater (optionally temporary with 0.5-day takeoff respawn) and destroys
   * non-player structures inside `radius`, emitting a screen tremor.
   *
   * How: Calls `damageNonPlayerStructures` and `carveBowl` with aggressive foliage crushing, then emits `'tremor'`.
   * Why: Used by S-Rank Hero Descent for both its Part 1 takeoff shatter (`shatterAt` set) and Part 2 slam crater.
   * Benefits: Shared protection/law rules across takeoff shatter and landing cratering.
   *
   * @param {number} x - Impact center X.
   * @param {number} z - Impact center Z.
   * @param {number} [radius=5] - Crater radius in tiles.
   * @param {number} [maxDepth=1.6] - Maximum crater depth in meters.
   * @param {{ shatterAt?: number|null }} [opts={}] - Optional 0.5-day respawn timestamp for leap takeoffs.
   * @returns {number} Count of carved tiles.
   */
  /**
   * Splits the ground along a strip, from `from` to `to` tiles out from (x, z) along (ux, uz) and `half`
   * either side: everything over `floorY` goes (a mountain is cleaved in two), shallower toward the lips,
   * at most `depth` deep in one tile. With `shatterAt` the ground comes back then (restoreShatteredGround).
   * Heaven cleave's gorge. Returns the count of tiles cut.
   */
  cleaveGround(x, z, ux, uz, from, to, half, depth, { floorY = this.player.y - 6, shatterAt = null } = {}) {
    const ax = x + ux * from, az = z + uz * from, bx = x + ux * to, bz = z + uz * to;
    let cut = 0;
    for (let tz = Math.floor(Math.min(az, bz) - half - 1); tz <= Math.floor(Math.max(az, bz) + half + 1); tz++) {
      for (let tx = Math.floor(Math.min(ax, bx) - half - 1); tx <= Math.floor(Math.max(ax, bx) + half + 1); tx++) {
        const ox = tx + 0.5 - x, oz = tz + 0.5 - z, along = ox * ux + oz * uz, side = Math.abs(ox * -uz + oz * ux);
        if (along < from || along > to || side > half) continue;
        this.crush(tx, tz);
        if (this.sparedGround(tx, tz) || this.gen.dungeonAt?.(tx, tz)) continue;
        const here = this.gen.tile(tx, tz), top = Math.max(here.h, ...surfaces(here)), k = 1 - side / half;
        const lo = Math.round(Math.max(top - depth, floorY + (1 - k) * 4) / BLOCK) * BLOCK, hi = Math.round((top + 3) / BLOCK) * BLOCK;
        if (lo >= top) continue;
        const key = `${tx},${tz}`;
        const prev = shatterAt != null && !this.shatteredGround.has(key) ? (this.gen.ground.has(key) ? { ...this.gen.ground.get(key) } : null) : null;
        if (!this.cutGround(tx, tz, lo, hi)) continue;
        cut++;
        if (shatterAt != null) {
          const existing = this.shatteredGround.get(key);
          this.shatteredGround.set(key, { at: shatterAt, prev: existing ? existing.prev : prev });
        }
      }
    }
    for (let d = from; d <= to; d += 2) this.damageNonPlayerStructures(x + ux * d, z + uz * d, half + 1, 12);
    return cut;
  }

  carveCrater(x, z, radius = 5, maxDepth = 1.6, { shatterAt = null } = {}) {
    this.damageNonPlayerStructures(x, z, radius, Math.max(4, maxDepth * 4));
    const dented = this.carveBowl(x, z, radius, maxDepth, { crushAll: true, shatterAt });
    if (dented > 0 || shatterAt != null) this.emit('tremor', { strength: Math.min(1, 0.55 + radius * 0.05) });
    return dented;
  }

  /**
   * Devours surrounding structures and terrain under a dense Space Black Hole gravity well, sinking the
   * earth deeper toward the singularity core.
   *
   * How: Destroys non-player structures inside `radius` (`damageNonPlayerStructures`), carves a gravity funnel
   * via `carveBowl`, and applies an extra center-core sink cut so dense singularities measurably depress the ground.
   * Why: Implements the signature Space Black Hole gravitational sink effect onto surrounding land & buildings.
   * Benefits: Safely erodes wilderness & native villages without touching player builds, townspeople spawn protections, or dungeons.
   *
   * @param {number} x - Vortex center X.
   * @param {number} z - Vortex center Z.
   * @param {number} [radius=5.5] - Devour radius in tiles.
   * @param {number} [maxDepth=1.5] - Maximum depth eaten per pulse.
   * @returns {number} Count of terrain tiles consumed.
   */
  devourGround(x, z, radius = 5.5, maxDepth = 1.5, { centerY = null } = {}) {
    this.damageNonPlayerStructures(x, z, radius, 8);
    let dented = this.carveBowl(x, z, radius, maxDepth, { centerY, crushAll: true });
    // Dense center gravity well sinks an extra core pit at (x, z) right around its hit elevation
    const cx = Math.floor(x), cz = Math.floor(z);
    if (!this.sparedGround(cx, cz) && !this.gen.dungeonAt?.(cx, cz)) {
      const tile = this.gen.tile(cx, cz);
      const top = Math.max(tile.h, ...surfaces(tile));
      const refY = Number.isFinite(centerY) ? Math.min(top, Math.max(tile.h, centerY)) : tile.h;
      const lo = Math.round((refY - Math.max(BLOCK, maxDepth * 0.85)) / BLOCK) * BLOCK;
      if (this.cutGround(cx, cz, lo, refY + BLOCK)) dented++;
    }
    return dented;
  }

  /**
   * Unleashes a concussive ground-denting shockwave attack when booting up to soar or descending
   * to land from flight.
   *
   * How: Computes an impact radius `R` and max bowl depth from `phase` (`'takeoff'` vs `'land'`) and
   * `dropHeight` (the ground and buildings are left whole), deals radial AoE shockwave damage via `strikeImpactTarget`,
   * and emits `'soarimpact'` and `'tremor'`. On `'takeoff'`, lifts `player.y` clear above the center dent.
   * Why: Turns aerial takeoff and dive-landings into a kinetic signature attack while automatically
   * healing flight takeoff damage after half a game day.
   * Benefits:
   * - Unified cratering + shockwave logic via shared `carveBowl` and `strikeImpactTarget` helpers.
   * - Scales landing blast radius and damage smoothly with altitude dropped.
   *
   * @param {'takeoff'|'land'} [phase='land'] - Whether the shockwave occurs on launch or touch-down.
   * @param {number} [dropHeight=0] - Altitude difference (meters) across takeoff lift or descent drop.
   * @returns {{ phase: string, x: number, y: number, z: number, radius: number, dented: number, hit: number }} Impact summary.
   */
  soarImpact(phase = 'land', dropHeight = 0, dive = false) {
    const p = this.player, x = p.x, z = p.z;
    const isLand = phase === 'land';
    const R = isLand
      ? Math.min(SOAR_IMPACT.maxLandRadius, SOAR_IMPACT.landRadius + Math.max(0, dropHeight) * 0.06)
      : SOAR_IMPACT.takeoffRadius;
    const surfaceY = this.standY(x, z, p.y);
    // Taking off and touching down leave the ground and buildings whole: the shockwave only strikes creatures.
    const dented = 0;

    const attackR = R + SOAR_IMPACT.attackExtraRadius;
    const basePower = isLand
      ? SOAR_IMPACT.landDamage + Math.min(28, Math.max(0, dropHeight) * SOAR_IMPACT.heightDamage)
      : SOAR_IMPACT.takeoffDamage;
    const edge = this.hasEffect('fireWalk') ? 'ember' : (this.held?.e ?? null);
    let hit = 0;

    if (!this.inNeutralZone) {
      const pool = isLand ? this.areaTargets() : this.arrowTargets();
      for (const b of pool) {
        if (!isLand && b.soldier && !b.soldier.hostile && this.law?.heat?.(b.soldier.castle) < 1) continue;
        if (b.animal && b.animal.tame) continue;
        const d = Math.hypot(b.x - x, b.z - z, Math.max(0, b.y - surfaceY, surfaceY - b.y - b.h));
        const power = blastPower(d, attackR, basePower) * this.damageScale * (1 + this.effectiveStats.spirit * 0.01);
        if (power <= 0) continue;
        const flat = Math.hypot(b.x - x, b.z - z) || 1;
        const kx = (b.x - x) / flat, kz = (b.z - z) / flat;
        if (this.strikeImpactTarget(b, power, edge, kx, kz, isLand ? 1.1 : 0.8, isLand ? 10 : 8)) hit++;
      }
    }

    const tileHere = this.gen.tile(Math.floor(x), Math.floor(z));
    const afterY = this.standY(x, z, p.y);
    if (!isLand) p.y = Math.max(p.y, surfaceY + 0.55);
    const intensity = isLand ? Math.min(1, 0.58 + Math.max(0, dropHeight) * 0.025) : 0.65;
    const fire = this.hasEffect('fireWalk');
    this.record('soar_impact');
    this.emit('soarimpact', { phase, x, y: afterY, z, radius: R, drop: dropHeight, dive, dented, hit, wet: !!tileHere.water, lava: !!tileHere.lava, fire });
    this.emit('tremor', { source: 'soar_impact', phase, x, y: afterY, z, radius: R, intensity, wet: !!tileHere.water, fire });
    return { phase, x, y: afterY, z, radius: R, dented, hit, wet: !!tileHere.water, lava: !!tileHere.lava, fire };
  }

  /**
   * Ignites an aerial Sonic Boom shockwave when activating Shift Sonic Speed Boost in flight.
   *
   * How: Damages and shoves nearby hostile targets within `4.5m` of the flyer using scaled wind/ember
   * burst force, and emits `'sonicboom'` plus a brief `'tremor'` punch for visual cone + audio boom.
   * A tap of Space while the boost already burns fires one more, lighting a Double Burst (see SONIC_BURST):
   * a second, wider shockwave follows a moment later (tickSonicBurst), the boost surges, and the camera
   * lets the flyer shoot ahead.
   * Why: Makes engaging Shift speed boost in flight feel like breaking the sound barrier.
   *
   * @param {Object} spec - Active flight spec (`sonicSeconds`, `sonicMult`).
   * @param {boolean} [zoomForward=false] - Whether this boom lights a Double Burst (Space tapped mid-boost).
   * @param {number} [wave=1] - 1 for a boom that lights the boost or a Double Burst, 2 for a Double Burst's second shockwave.
   * @returns {number} Count of enemies struck by the sonic shockwave.
   */
  triggerSonicBoom(spec, zoomForward = false, wave = 1) {
    if (wave === 1) this.sonicBurst = zoomForward ? { t: 0, second: false } : null;
    const p = this.player, R = wave === 2 ? 6 : 4.5, edge = this.hasEffect('fireWalk') ? 'ember' : null;
    const basePower = 10 + (spec?.sonicSeconds ?? 5) * 0.6;
    let hit = 0;
    if (!this.inNeutralZone) {
      for (const b of this.areaTargets()) {
        if (b.animal && b.animal.tame) continue;
        const d = Math.hypot(b.x - p.x, b.z - p.z, Math.max(0, b.y - p.y, p.y - b.y - b.h));
        const power = blastPower(d, R, basePower) * this.damageScale * (1 + this.effectiveStats.spirit * 0.01);
        if (power <= 0) continue;
        const flat = Math.hypot(b.x - p.x, b.z - p.z) || 1;
        const kx = (b.x - p.x) / flat, kz = (b.z - p.z) / flat;
        if (b.enemy) {
          this.woundEnemy(b.enemy, power, edge, kx, kz, 0.7, 7, { skill: true });
          hit++;
        } else if (b.mercenary) {
          this.woundMercenary(b.mercenary, power, kx, kz, { skill: true });
          hit++;
        } else if (b.soldier) {
          this.woundSoldier(b.soldier, power, kx, kz, { skill: true });
          hit++;
        }
      }
    }
    // burst: 0 a plain boom, 1 the first of a Double Burst, 2 its second
    const burst = wave === 2 ? 2 : zoomForward ? 1 : 0;
    this.emit('sonicboom', { x: p.x, y: p.y, z: p.z, radius: R, fire: this.hasEffect('fireWalk'), duration: spec?.sonicSeconds ?? 5, zoomForward: burst === 1, burst });
    this.emit('tremor', { source: 'sonic_boom', x: p.x, y: p.y, z: p.z, intensity: wave === 2 ? 0.7 : 0.5 });
    return hit;
  }

  /**
   * Runs a Double Burst (see SONIC_BURST) while the boost burns: its second shockwave goes off
   * SONIC_BURST.gap seconds after the first, and the surge ends after SONIC_BURST.seconds.
   * @param {Object} spec - Active flight spec.
   * @param {number} dt - Frame delta time in seconds.
   * @returns {void}
   */
  tickSonicBurst(spec, dt) {
    const b = this.sonicBurst;
    b.t += dt;
    if (!b.second && b.t >= SONIC_BURST.gap) {
      b.second = true;
      this.triggerSonicBoom(spec, false, 2);
    }
    if (b.t >= SONIC_BURST.seconds) this.sonicBurst = null;
  }

  // ---- per-frame simulation ----
  // A marker has done its job once you walk up to it. One set down at your own feet waits until
  // you have been away from it, so it is not cleared the moment it is placed.
  reachMarkers() {
    const p = this.player;
    for (let i = this.markers.length - 1; i >= 0; i--) {
      const m = this.markers[i], d = Math.hypot(m.x - p.x, m.z - p.z);
      if (d > MARKER_ARM) m.far = true;
      else if (m.far && d < MARKER_REACH) {
        this.markers.splice(i, 1);
        this.toast('You reached your marker');
        this.emit('marker', { x: m.x, z: m.z, color: m.color });
      }
    }
  }

  // Water at the lip of a waterfall carries whoever is in it over, into the pool below. The drop is never
  // more than two tiles, so it does not hurt.
  carryOverFalls(dt) {
    const p = this.player;
    if (p.riding || !this.inWater) return;
    const tx = Math.floor(p.x), tz = Math.floor(p.z), t = this.gen.tile(tx, tz), fx = p.x - tx, fz = p.z - tz;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = this.gen.tile(tx + dx, tz + dz);
      if (!n.water || t.h - n.h < FALL_MIN) continue;
      // the lip: the half of the tile that faces the drop
      if ((dx ? (dx > 0 ? fx : 1 - fx) : dz > 0 ? fz : 1 - fz) < 0.4) continue;
      p.x += dx * FALL_PULL * dt;
      p.z += dz * FALL_PULL * dt;
      return;
    }
  }

  tick(dt, sprinting = false) {
    if (this.gameOver) return;
    this.tickFlows(dt);
    this.forgetBreaking(dt);
    const trialHealth = this.player.health;
    this.keepInWorld(dt);
    if (this.soarDropImmunity > 0) this.soarDropImmunity = Math.max(0, this.soarDropImmunity - dt);
    this.reachMarkers();
    this.time += dt / (DAY_SECONDS * this.rules.dayLength);
    if (this.time >= 1) {
      this.startDay();
    } else {
      this.restoreShatteredGround();
    }
    this.statusTimer -= dt;
    if (this.statusTimer <= 0) {
      this.statusTimer = 0.5;
      this.updateStatus();
    }
    if (this.combatTimer > 0 && (this.combatTimer -= dt) <= 0) {
      this.combatTimer = 0;
      this.emit('combat', { on: false });
    }
    if (this.knock) {
      // brief shove from the last hit; walls and ledges still stop it
      this.move(this.knock.x * dt, this.knock.z * dt);
      if ((this.knock.t -= dt) <= 0) this.knock = null;
    }
    this.carryOverFalls(dt);
    // rain soaks every tilled plot, once when it starts
    const rain = this.raining;
    if (rain && !this.wasRaining) {
      this.world.rain();
      this.toast('It starts to rain');
    }
    this.wasRaining = rain;
    // standing in lava burns unless protected by restricted/unrestricted fire-walking or full fire resistance
    const here = this.gen.tile(Math.floor(this.player.x), Math.floor(this.player.z));
    const fireResist = Math.min(1, this.effectValue('fireResist'));
    const fireImmune = this.elementalAllowed('fireWalk') || fireResist >= 1;
    this.burnTimer = Math.max(0, (this.burnTimer ?? 0) - dt);
    if (here.lava && this.player.y <= here.h + 0.1 && !fireImmune && this.burnTimer <= 0) {
      this.burnTimer = 0.6;
      this.toast('The lava burns!');
      this.hurt(2 * this.heart * (1 - fireResist));
    }
    // the sea of the volcanic region boils: protected by a submarine, flight, or allowed boiling/fire-walking garments
    const sea = this.gen.tile(Math.floor(this.player.x), Math.floor(this.player.z));
    const boilingAllowed = this.hasEffect('boilingWalk') && (this.clothingUnrestricted || (this.player.stamina > 0 && !this.player.winded));
    const boilingImmune = !this.vehicle && (boilingAllowed || this.elementalAllowed('fireWalk'));
    this.scalding = sea.boiling && this.vehicle?.kind !== 'submarine' && !this.vehicle?.air && !boilingImmune;
    this.scaldTimer = Math.max(0, (this.scaldTimer ?? 0) - dt);
    if (this.scalding && this.scaldTimer <= 0) {
      this.scaldTimer = 0.5;
      this.toast(this.vehicle ? 'The boiling sea is cooking your boat. Only a submarine can cross it!' : 'The sea is boiling! Get out!');
      this.player.health = Math.max(0, this.player.health - 1.5 * this.heart);
      this.emit('hurt');
    }
    // the frozen and volcanic regions wear down anyone without the gear for them
    const ex = this.exposure();
    this.exposed = ex;
    if (ex.short > 0) {
      this.player.health = Math.max(0, this.player.health - (dt * ex.short * (1 - this.mod('weather')) * this.heart) / EXPOSURE_SECONDS);
      this.exposureTimer = (this.exposureTimer ?? 0) - dt;
      if (this.exposureTimer <= 0) {
        this.exposureTimer = 1.6;
        this.emit('hurt');
      }
    }
    this.wildlife.tick(dt);
    this.villagers.tick(dt);
    this.law.tick(dt);
    this.mercenaries.tick(dt);
    this.colosseum.tick(dt);
    this.command.tick(dt);
    this.quests.tick(dt);
    this.story.tick(dt);
    this.worldStory?.tick(dt);
    this.twelve.tick(dt);
    this.finale.tick(dt);
    this.dungeons.tick(dt);
    this.guide.tick(dt);
    this.territories.tick(dt);
    this.hiddenBeasts.tick(dt);
    this.zones.tick(dt);
    this.disasters.tick(dt);
    this.raids.tick(dt);
    this.teacherEncounters.tick(dt);
    this.encounters.step(this, dt);
    this.fear.tick(dt); // the Fear Aura scares off (or rouses) creatures before they move this frame
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateQuakes(dt);
    this.updateArrows(dt);
    this.updateLoot(dt);
    this.updateShells(dt);
    this.updateDefences(dt);
    this.updateHearts(dt);
    this.actives.tick(dt);
    this.katana.tick(dt);
    // breath: runs down with your head under water, comes back quickly at the surface
    const pl = this.player, under = this.submerged;
    if (under) {
      // a diving mask stretches each breath
      const head = this.armor.slots[0];
      if (this.setPassive.waterBreathing) pl.breath = MAX_BREATH;
      else {
        const stretch = ((head && ITEMS[head.id].air) || 1) * (1 + this.mod('breath') + this.effectValue('breath'));
        pl.breath = Math.max(0, pl.breath - (dt * MAX_BREATH) / (BREATH_SECONDS * stretch));
        if (pl.breath <= 0) pl.health = Math.max(0, pl.health - (dt * this.heart) / SUFFOCATE_SECONDS);
      }
    } else pl.breath = Math.min(MAX_BREATH, pl.breath + (dt * MAX_BREATH) / 3);
    if (under !== this.wasUnder) this.emit(under ? 'dive' : 'surface');
    this.wasUnder = under;
    const drain = this.rules.drain;
    const rule = this.clothingRule;
    const activeElementalDrain = this.clothingUnrestricted
      ? 0
      : this.soaring
        ? (this.flightSpec?.drain ?? 0)
        : this.fireWalking || (sea.boiling && boilingImmune && this.player.y <= sea.h + 0.25 && !this.soaring)
          ? rule.fireDrain
          : this.waterWalking
            ? rule.waterDrain
            : 0;
    if (this.swimming && !this.setPassive.tirelessSwim) {
      // swimming uses energy; with none left you start to drown (Poseidon's set swims without tiring)
      const p = this.player;
      p.stamina = Math.max(0, p.stamina - (dt * drain * Math.max(0.15, 1 - this.mod('swim') - this.effectValue('staminaCost') - (this.setPassive.swimStamina ?? 0)) * MAX_STAMINA) / SWIM_SECONDS);
      if (p.stamina <= 0) {
        p.health = Math.max(0, p.health - (dt * this.heart) / DROWN_SECONDS);
        if (!this.drowning) this.toast('You are drowning! Get to land');
        this.drowning = true;
      }
    } else if (this.climbTimer > 0) {
      // climbing uses energy and gives none back
      this.climbTimer -= dt;
      this.drowning = false;
      const p = this.player;
      p.stamina = Math.max(0, p.stamina - (dt * drain * MAX_STAMINA) / CLIMB_SECONDS);
    } else if (activeElementalDrain > 0) {
      // Uncommon/Rare/Epic elemental walking & flight consume stamina; Legendary/Mythic have zero drain
      this.drowning = false;
      const p = this.player;
      p.stamina = Math.max(0, p.stamina - dt * Math.max(0.5, drain) * activeElementalDrain);
      if (p.stamina <= 0) {
        p.winded = true;
        this.toast('Out of breath! Restricted garment power paused');
      }
    } else {
      this.drowning = false;
      const mods = { max: this.maxStamina, regen: 1 + this.mod('energyRegen'), sprintCost: this.mod('freeSprint') ? 0 : Math.max(0, 1 - this.mod('sprintCost') - this.effectValue('staminaCost')) };
      if (tickStamina(this.player, dt, sprinting, drain, mods)) this.toast('Out of breath. Walk for a moment to recover');
    }
    const needs = drain * this.needsScale;
    if (!this.invulnerable && tickSurvival(this.player, dt, sprinting, this.hungerRate, needs, { maxHealth: this.maxHealth, regen: 1 + this.mod('regen') + this.effectValue('regen'), heart: this.heart })) this.faint();
    const healed = this.player.health - trialHealth;
    if (healed > 0) this.trials.onPlayerHeal('frame', healed);
    this.trials.onPlayerHealth(this.player.health / Math.max(1, this.maxHealth));
  }

  // Everything outside the hotbar is left in a pack where you fell (the hotbar stays with you), and
  // with it one piece of the armour you wear (any worn piece but the bag, at random), first in the pack. The
  // bag on your back stays on: the pack looks like it, so it remembers which bag that was.
  dropPack() {
    const p = this.player, px = Math.floor(p.x), pz = Math.floor(p.z);
    const carried = this.inv.slots.slice(HOTBAR).filter(Boolean);
    const armour = ARMOR_SLOTS.flatMap((k, i) => (k !== 'back' && this.armor.slots[i] ? [i] : []));
    const shed = armour.length ? armour[Math.floor(Math.random() * armour.length)] : -1;
    if (!carried.length && shed < 0) return false;
    const worn = this.armor.slots[ARMOR_SLOTS.indexOf('back')];
    for (let r = 0; r <= 3; r++) {
      for (let z = pz - r; z <= pz + r; z++) {
        for (let x = px - r; x <= px + r; x++) {
          const t = this.gen.tile(x, z);
          if (this.world.get(x, z) || t.water || this.aboveBank(t, p.y)) continue;
          const items = Array(27).fill(null);
          if (shed >= 0) {
            carried.unshift(this.armor.slots[shed]);
            this.armor.slots[shed] = null;
          }
          carried.forEach((s, i) => (items[i] = s));
          for (let i = HOTBAR; i < this.inv.slots.length; i++) this.inv.slots[i] = null;
          this.world.set(x, z, { t: 'lostbag', placed: true, items, ...(worn && { bag: worn.id }) });
          p.lost = { x, z };
          return true;
        }
      }
    }
    return false;
  }

  faint() {
    // Phoenix heart or Deathless may keep the character on their feet
    if (this.actives.saveFromFainting()) {
      this.emit('progress');
      return;
    }
    this.trials?.onPlayerDeath();
    this.law.arrest(); // knocked down by a castle's soldiers: they take the fine
    const p = this.player, ridden = this.vehicle;
    if (ridden) this.settle(ridden); // one still falling comes to rest where it would have landed
    // a plane does not stay up without its pilot: it comes down where it was, to be fetched later
    if (ridden?.air) {
      ridden.y = Math.max(WATER_Y, this.topAt(ridden.x, ridden.z));
      delete ridden.air;
      delete ridden.landing;
    }
    p.riding = null;
    // If fainting inside an underground dungeon floor, relocate to the overworld dungeon arch BEFORE dropping the pack!
    if (this.dungeons?.inside) {
      const dg = this.dungeons.byKey(this.dungeons.inside.key);
      p.x = dg ? dg.x + 0.5 : this.dungeons.inside.returnX;
      p.z = dg ? dg.z + dg.radius + 1.5 : this.dungeons.inside.returnZ;
      p.y = this.ground(p.x, p.z);
      this.dungeons.leaveFloor();
    }
    const worn = this.wearOnFaint(); // before the pack drops, so what is left in it wears too
    const wornBefore = [...this.armor.slots];
    const dropped = this.rules.keepPack ? false : this.dropPack();
    const shed = wornBefore.find((s, i) => s && !this.armor.slots[i]);
    const piece = shed ? ITEMS[shed.id].name.toLowerCase() : null;
    const destination = this.wakeCheckpoint();
    const wake = { camp: 'your campsite', morning: 'your morning camp', sleep: 'your bed', start: 'your original start' }[destination.kind];
    p.health = 6 * this.heart;
    p.hunger = 6;
    p.thirst = 6;
    p.stamina = this.maxStamina;
    p.mana = this.maxMana;
    Object.assign(this.actives, { buffs: [], ward: null, phoenix: null, dash: null, shots: [], zones: [] });
    p.winded = false;
    p.breath = MAX_BREATH;
    p.x = destination.x + 0.5;
    p.z = destination.z + 0.5;
    const wakeLevel = destination.l ?? 0;
    const upstairs = wakeLevel > 0 && this.world.getFloor(destination.x, destination.z, wakeLevel);
    p.y = isSeat(wakeLevel) ? seatY(wakeLevel) : this.ground(p.x, p.z) + (upstairs ? wakeLevel * STOREY : 0);
    p.vy = 0;
    for (const e of [...this.enemies]) this.removeEnemy(e);
    this.story.faint(); // before the dawn it wakes to, so that night does not count
    this.startDay('faint');
    this.toast(dropped
      ? `You fainted and woke at ${wake}. Your pack${piece ? ` and your ${piece}` : ''} ${piece ? 'are' : 'is'} where you fell (red dot on the map)`
      : `You fainted and woke at ${wake} the next morning`);
    if (worn) this.toast('Your gear lost a quarter of its durability');
    this.emit('faint', { wake, dropped, piece });
  }

  // The death penalty: every durable piece worn or carried loses FAINT_WEAR of its full durability.
  // It is left with at least 1, so fainting wears gear down but never breaks it. Returns how many wore.
  wearOnFaint() {
    let n = 0;
    for (const s of [...this.armor.slots, ...this.inv.slots]) {
      const uses = s && ITEMS[s.id]?.uses;
      if (!uses) continue;
      const left = s.d ?? uses;
      s.d = Math.max(1, left - Math.ceil(uses * FAINT_WEAR));
      if (s.d < left) n++;
    }
    if (n) this.emit('inv');
    return n;
  }
}
