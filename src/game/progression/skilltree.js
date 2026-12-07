import { HAKI_STAGES } from '../combat/haki.js';

// The skill tree: eight branches, each eight tiers of two nodes. Data only; Progress keeps the ranks a
// character holds and adds up what they are worth (see `mods` there), and actives.js casts the actives.
//
// A passive node is { id, branch, tier, name, ranks, mods, text }: mods are what one rank adds to the
// character's modifiers (see MOD_LIMITS for the keys that are capped), text describes the node at a
// rank, with {key} for a modifier at that rank, as a percentage, and {key:n} as a plain number.
// An active node also has `active`: what kind of skill it is, its mana and cooldown, and its numbers;
// a number given as [a, b, c] is the value at ranks 1, 2 and 3. Its text uses {field} the same way.

export const BRANCHES = {
  survivor: { name: 'Survivor', colour: '#7fbf5a', text: 'Healing, food and living off the land' },
  explorer: { name: 'Explorer', colour: '#5ab0d9', text: 'Speed, dodging, swimming and the weather' },
  warrior: { name: 'Warrior', colour: '#d9624a', text: 'Blades and blows, up close' },
  hunter: { name: 'Hunter', colour: '#c9a24a', text: 'Bows, crossbows and critical hits' },
  guardian: { name: 'Guardian', colour: '#8f9fb3', text: 'Armor, health and turning blows aside' },
  arcanist: { name: 'Arcanist', colour: '#9a6fe0', text: 'Mana, fire, frost and lightning' },
  beastslayer: { name: 'Beastslayer', colour: '#c0563a', text: 'Bringing down the great creatures' },
  ascendant: { name: 'Ascendant', colour: '#f2c94c', text: 'The road from level 300 to 1000' },
};

// The level each tier opens at, and what one rank in it costs.
const LEVELS = [1, 25, 75, 150, 300, 500, 700, 900];
const COSTS = [1, 1, 2, 2, 3, 3, 4, 5];
const ASC_LEVELS = [300, 400, 500, 600, 700, 800, 900, 1000];
const ASC_COSTS = [3, 3, 4, 4, 5, 5, 6, 8];
export const TIER_NAMES = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
export const tierLevel = (branch, tier) => (branch === 'ascendant' ? ASC_LEVELS : LEVELS)[tier];
export const tierCost = (branch, tier) => (branch === 'ascendant' ? ASC_COSTS : COSTS)[tier];

// The most any modifier can add up to, from ranks and buffs together.
export const MOD_LIMITS = { guard: 0.6, greatGuard: 0.6, dodge: 0.35, crit: 0.75, cooldown: 0.5, manaCost: 0.6, weather: 0.8, swim: 0.8, sprintCost: 0.8, fall: 0.9, knock: 1, manaShield: 0.5, needs: 0.6 };
// The limits instead, for a character with Limitless (an EX art, below).
export const EX_LIMITS = { guard: 0.85, greatGuard: 0.85, dodge: 0.6, crit: 1, cooldown: 0.75, manaCost: 0.9, weather: 1, swim: 1, sprintCost: 1, fall: 1, knock: 1, manaShield: 0.8, needs: 0.9 };

const P = (id, name, ranks, mods, text) => ({ id, name, ranks, mods, text });
const A = (id, name, active, text) => ({ id, name, ranks: 3, mods: {}, active, text });

// [branch, [[tier I nodes], [tier II nodes], ...]]
const TREE = {
  survivor: [
    [P('forager', 'Bountiful', 1, { gather: 0.2 }, '{gather} chance of one extra from anything you gather'),
      P('iron_stomach', 'Hearty meals', 1, { meals: 0.25 }, 'Food fills you {meals} more')],
    [P('second_wind', 'Second wind', 1, { energyRegen: 0.4 }, 'Energy comes back {energyRegen} faster'),
      P('mender', 'Mender', 1, { regen: 1 }, 'Health returns twice as fast when fed and watered')],
    [A('mend', 'Mend', { kind: 'heal', mana: 25, cd: 14, heal: [0.25, 0.3, 0.35] }, 'Heal {heal} of your max health'),
      P('thick_blood', 'Thick blood', 5, { health: 0.04 }, '+{health} max health')],
    [A('rally', 'Rally', { kind: 'heal', mana: 45, cd: 40, heal: [0.4, 0.5, 0.6], time: 8, energy: true }, 'Regain {heal} of your health over {time:n} s, and all your energy'),
      P('survivalist', 'Survivalist', 4, { needs: 0.05 }, 'Hunger and thirst come {needs} slower')],
    [P('field_medic', 'Field medic', 5, { healing: 0.1 }, 'Healing from skills and food {healing} stronger'),
      P('iron_will', 'Iron will', 5, { lowGuard: 0.06 }, 'Below 30% health, take {lowGuard} less damage')],
    [A('phoenix_heart', 'Phoenix heart', { kind: 'phoenix', mana: 80, cd: 180, time: 30, rise: [0.4, 0.55, 0.7] }, 'For {time:n} s, a blow that would make you faint leaves you at {rise} health instead'),
      P('undying', 'Undying', 4, { regen: 0.25 }, 'Natural healing {regen} faster')],
    [P('vigour', 'Vigour', 5, { health: 0.05 }, '+{health} max health'),
      P('evergreen', 'Evergreen', 5, { evergreen: 0.002 }, 'Heal {evergreen} of your max health every second, fed or not')],
    [P('wild_heart', 'Heart of the wild', 1, { health: 0.15, healing: 0.25 }, '+{health} max health and healing {healing} stronger'),
      P('deathless', 'Deathless', 1, { deathless: 1 }, 'Once every 5 minutes, a blow that would make you faint leaves you at one heart')],
  ],
  explorer: [
    [P('deep_lungs', 'Deep lungs', 1, { breath: 0.5 }, 'Hold your breath {breath} longer'),
      A('dash', 'Dash', { kind: 'dash', mana: 10, cd: [5, 4.5, 4], dist: [6, 7, 8], climb: [4, 5, 6] }, 'Dash {dist:n} tiles, carried up any ledge or wall up to {climb:n} tiles high; nothing can touch you on the way')],
    [P('swimmer', 'Strong swimmer', 1, { swim: 0.4 }, 'Swimming tires you {swim} slower'),
      P('fleet_foot', 'Fleet foot', 5, { speed: 0.03 }, '+{speed} movement speed')],
    [P('weatherproof', 'Weatherproof', 1, { weather: 0.35 }, 'Frost and heat wear you down {weather} slower'),
      P('pathfinder', 'Pathfinder', 1, { sprintCost: 0.3 }, 'Sprinting costs {sprintCost} less energy')],
    [A('wind_walk', 'Wind walk', { kind: 'buff', mana: 30, cd: 30, time: [6, 8, 10], buff: { speed: 0.6, freeSprint: 1, phase: 1, airWalk: 1 }, look: 'wind' }, 'For {time:n} s: +60% speed and free sprinting, walk on the air at the height you are at, and pass through trees, walls and houses'),
      P('long_stride', 'Long stride', 5, { energy: 0.08 }, '+{energy} max energy')],
    [P('light_landing', 'Light landing', 5, { fall: 0.18 }, 'Falls hurt {fall} less'),
      P('evasion', 'Evasion', 5, { dodge: 0.02 }, '{dodge} chance to dodge a blow')],
    [A('blink', 'Blink', { kind: 'blink', mana: 45, cd: 15, range: [10, 13, 16] }, 'Step to the cursor, up to {range:n} tiles away, through anything in the way'),
      P('wanderers_luck', 'Wanderer\'s luck', 5, { loot: 0.08 }, '{loot} chance of extra loot from creatures')],
    [P('untouchable', 'Untouchable', 5, { dodge: 0.02 }, '{dodge} chance to dodge a blow'),
      P('windrunner', 'Windrunner', 5, { energyRegen: 0.15 }, 'Energy comes back {energyRegen} faster')],
    [P('horizon', 'Horizon', 1, { speed: 0.1, dodge: 0.05 }, '+{speed} speed and {dodge} chance to dodge'),
      P('shadowstep', 'Shadowstep', 1, { cooldown: 0.1, dodge: 0.03 }, 'Cooldowns {cooldown} shorter and {dodge} chance to dodge')],
  ],
  warrior: [
    [P('tough_hide', 'Tough hide', 1, { armor: 1 }, '+{armor:n} armor, always'),
      P('heavy_hand', 'Heavy hand', 5, { melee: 0.05 }, '+{melee} melee damage')],
    [P('keen_edge', 'Keen edge', 1, { damage: 0.15 }, '+{damage} damage'),
      A('whirlwind', 'Blossom sword spin', { kind: 'burst', mana: 18, cd: 6, radius: [3, 4, 5], power: [1.5, 1.85, 2.2], knock: 6, spin: 0.7, look: 'blossom' }, 'Spin with the blade in a storm of blossom, striking everything within {radius:n} tiles for {power} power')],
    [P('tool_care', 'Tool care', 1, { toolCare: 0.35 }, 'Tools and weapons wear out {toolCare} slower'),
      P('quick_hands', 'Quick hands', 5, { swing: 0.04 }, '+{swing} attack speed')],
    [P('giant_slayer', 'Giant slayer', 1, { keeper: 0.3 }, '+{keeper} damage to keepers'),
      A('ground_slam', 'Ground slam', { kind: 'slam', mana: 40, cd: 14, radius: [4.5, 5.5, 6.5], power: [3.2, 3.8, 4.5], stun: [2, 2.5, 3], knock: 3, height: 18, look: 'slam' }, 'Leap three trees high and slam down where you stood: the ground breaks in a cross, and everything within {radius:n} tiles takes {power} power and is stunned {stun:n} s')],
    [P('cleave', 'Cleave', 5, { cleave: 0.1 }, 'Melee blows hit others within 2.5 tiles for {cleave}'),
      P('bloodthirst', 'Bloodthirst', 5, { leech: 0.002 }, 'Every blow or arrow that lands heals {leech} of your max health')],
    [P('executioner', 'Executioner', 5, { execute: 0.1 }, '+{execute} damage to creatures below 30% health'),
      P('brutal', 'Brutal blows', 5, { critDamage: 0.2 }, 'Critical hits deal {critDamage} more')],
    [A('titan_breaker', 'Titan breaker', { kind: 'strike', mana: 100, cd: 16, range: 4.5, power: [30, 37, 45], great: 2 }, 'One blow to the creature in front for {power} power, doubled against great creatures'),
      P('warlord', 'Warlord', 5, { melee: 0.08 }, '+{melee} melee damage')],
    [P('berserker', 'Berserker', 1, { fury: 1 }, '+1% damage for every 2% of health you are missing'),
      P('master_of_arms', 'Master of arms', 1, { swing: 0.15, crit: 0.05 }, '+{swing} attack speed and {crit} critical chance')],
  ],
  hunter: [
    [P('steady_aim', 'Steady aim', 5, { ranged: 0.06 }, '+{ranged} arrow damage'),
      P('fletcher', 'Fletcher', 5, { arrowSave: 0.08 }, '{arrowSave} chance an arrow is not used up')],
    [A('volley', 'Volley', { kind: 'volley', mana: 18, cd: 8, arrows: [5, 7, 9], bow: true, look: 'volley' }, 'Loose {arrows:n} arrows in a fan at full draw, for the price of one. Takes up your bow if it is in the pack'),
      P('quick_draw', 'Quick draw', 5, { draw: 0.08 }, 'Draw {draw} faster')],
    [P('eagle_eye', 'Eagle eye', 5, { crit: 0.02 }, '+{crit} critical chance'),
      P('sharpshooter', 'Sharpshooter', 5, { critDamage: 0.15 }, 'Critical hits deal {critDamage} more')],
    [P('skirmisher', 'Skirmisher', 5, { speed: 0.03, dodge: 0.01 }, '+{speed} speed and {dodge} chance to dodge'),
      P('deadeye', 'Deadeye', 5, { ranged: 0.08 }, '+{ranged} arrow damage')],
    [A('arrow_rain', 'Hail of arrows', { kind: 'zone', mana: 55, cd: 20, radius: [3, 4, 5], time: 4, every: 0.4, power: [0.6, 0.75, 0.9], ranged: true, look: 'arrows' }, 'Arrows fall on the cursor, {radius:n} tiles across, for {time:n} s, {power} power every 0.4 s'),
      P('predator', 'Predator', 5, { execute: 0.1 }, '+{execute} damage to creatures below 30% health')],
    [P('fleet_quiver', 'Fleet quiver', 5, { draw: 0.1 }, 'Draw {draw} faster'),
      P('patience', 'Hunter\'s patience', 5, { crit: 0.02 }, '+{crit} critical chance')],
    [A('piercing_shot', 'Piercing shot', { kind: 'arrow_shot', mana: 95, cd: 14, power: [24, 30, 36], speed: 34, range: 30, ranged: true, bow: true, charged: true, chargePower: 1, look: 'arrow' }, 'Hold to draw, and loose one of your arrows through everything in a line, {range:n} tiles, for {power} power (twice that at full draw); it carries the arrow\'s fire, frost or venom'),
      P('marksman', 'Marksman', 5, { ranged: 0.1 }, '+{ranged} arrow damage')],
    [P('endless_quiver', 'Endless quiver', 1, { endlessArrows: 1 }, 'Arrows are never used up'),
      P('kill_shot', 'Kill shot', 1, { crit: 0.05, critDamage: 0.5 }, '+{crit} critical chance, and critical hits deal {critDamage} more')],
  ],
  guardian: [
    [P('stout', 'Stout', 5, { health: 0.05 }, '+{health} max health'),
      P('plated', 'Plated', 3, { armor: 1 }, '+{armor:n} armor')],
    [A('iron_skin', 'Iron skin', { kind: 'buff', mana: 20, cd: 20, time: 6, buff: { guard: [0.4, 0.5, 0.6] }, look: 'iron' }, 'Take {guard} less damage for {time:n} s; an outline of iron closes round your glow'),
      P('steadfast', 'Steadfast', 5, { guard: 0.02 }, 'Take {guard} less damage')],
    [P('thorns', 'Thorns', 5, { thorns: 0.1 }, '{thorns} of each blow you take is dealt back'),
      P('recovery', 'Recovery', 5, { regen: 0.2 }, 'Natural healing {regen} faster')],
    [A('bulwark', 'Bulwark', { kind: 'ward', mana: 40, cd: 30, time: 10, ward: [0.3, 0.4, 0.5] }, 'A ward that soaks up {ward} of your max health in harm, for {time:n} s'),
      P('bastion', 'Bastion', 5, { armor: 1 }, '+{armor:n} armor')],
    [P('great_shield', 'Great shield', 5, { greatGuard: 0.04 }, 'Take {greatGuard} less damage from great creatures'),
      P('stalwart', 'Stalwart', 5, { health: 0.06 }, '+{health} max health')],
    [P('retribution', 'Retribution', 5, { thorns: 0.15 }, '{thorns} more of each blow is dealt back'),
      P('unshaken', 'Unshaken', 5, { guard: 0.03 }, 'Take {guard} less damage')],
    [P('colossus', 'Colossus', 5, { health: 0.08 }, '+{health} max health'),
      P('aegis', 'Aegis', 5, { armor: 2 }, '+{armor:n} armor')],
    [A('unbreakable', 'Unbreakable', { kind: 'buff', mana: 120, cd: 120, time: [3, 4, 5], buff: { immune: 1 } }, 'Nothing can harm you for {time:n} s'),
      P('immortal_bastion', 'Immortal bastion', 1, { guard: 0.1, health: 0.2 }, 'Take {guard} less damage and +{health} max health')],
  ],
  arcanist: [
    [A('fireball', 'Fireball', { kind: 'bolt', mana: 12, cd: 3, power: [1.15, 1.45, 1.75], speed: 18, range: 24, radius: 2.5, burn: 2.5, charged: true, chargeMana: 2, chargeSize: 1.2, chargePower: 1.0, look: 'fire' }, 'A fireball that bursts {radius:n} tiles across for {power} power and sets alight what it strikes, trees and houses too. Hold to charge it in a circle of fire: bigger and stronger, for up to three times the mana'),
      P('deep_well', 'Deep well', 5, { mana: 0.08 }, '+{mana} max mana')],
    [P('attunement', 'Attunement', 5, { manaRegen: 0.1 }, 'Mana comes back {manaRegen} faster'),
      P('spellcraft', 'Spellcraft', 5, { skill: 0.06 }, '+{skill} skill power')],
    [A('frost_nova', 'Frost nova', { kind: 'nova', mana: 28, cd: 12, radius: [5, 6.5, 8], power: [1.6, 2.0, 2.4], slow: [4, 5, 6], knock: 2, circle: 0.6, look: 'frost' }, 'A circle of frost opens under you, then ice shards burst up ring by ring out to {radius:n} tiles: {power} power, and slowed for {slow:n} s'),
      P('focus', 'Focus', 5, { cooldown: 0.03 }, 'Cooldowns {cooldown} shorter')],
    [P('efficiency', 'Efficiency', 5, { manaCost: 0.05 }, 'Skills cost {manaCost} less mana'),
      P('elemental_mastery', 'Elemental mastery', 5, { skill: 0.08 }, '+{skill} skill power')],
    [A('chain_lightning', 'Chain lightning', { kind: 'chain', mana: 55, cd: 10, power: [3.0, 3.6, 4.2], leaps: [4, 5, 6], range: 16, leap: 6 }, 'Lightning strikes the creature nearest the cursor and leaps to {leaps:n} more, {power} power each'),
      P('arcane_flow', 'Arcane flow', 5, { manaRegen: 0.15 }, 'Mana comes back {manaRegen} faster')],
    [P('overcharge', 'Overcharge', 5, { crit: 0.02 }, '+{crit} critical chance'),
      P('mana_shield', 'Mana shield', 5, { manaShield: 0.06 }, '{manaShield} of the harm you take is paid from mana instead')],
    [P('archmage', 'Archmage', 5, { skill: 0.1 }, '+{skill} skill power'),
      P('quickening', 'Quickening', 5, { cooldown: 0.04 }, 'Cooldowns {cooldown} shorter')],
    [A('meteor', 'Meteor', { kind: 'meteor', mana: 145, cd: 45, radius: 5, cast: [2, 1.7, 1.4], fall: 2.4, power: [15, 19, 23], burn: 5, look: 'meteor' }, 'Channel for {cast:n} s in a growing magic circle, then call a meteor down on the cursor: {power} power within {radius:n} tiles, sets alight, and shatters the ground for 10 minutes'),
      P('limitless', 'Limitless', 1, { mana: 0.3, manaCost: 0.15 }, '+{mana} max mana, and skills cost {manaCost} less')],
  ],
  beastslayer: [
    [P('monster_lore', 'Monster lore', 5, { great: 0.04 }, '+{great} damage to great creatures'),
      P('trophy_hunter', 'Trophy hunter', 5, { loot: 0.06 }, '{loot} chance of extra loot from creatures')],
    [A('hunters_mark', 'Hunter\'s mark', { kind: 'mark', mana: 15, cd: 12, time: 15, range: 16, mark: [0.2, 0.25, 0.3] }, 'The creature nearest the cursor takes {mark} more from you for {time:n} s'),
      P('weakpoint', 'Weakpoint', 5, { weakEdge: 0.1 }, 'Striking a creature\'s weakness counts for {weakEdge} more')],
    [P('beast_hide', 'Hide of the beast', 5, { greatGuard: 0.03 }, 'Take {greatGuard} less damage from great creatures'),
      P('bounty', 'Bounty', 5, { xp: 0.04 }, '+{xp} experience')],
    [P('giants_bane', 'Giant\'s bane', 5, { great: 0.05 }, '+{great} damage to great creatures'),
      P('unflinching', 'Unflinching', 5, { knock: 0.2 }, 'Knocked back {knock} less')],
    [A('expose_weakness', 'Expose weakness', { kind: 'buff', mana: 50, cd: 35, time: [10, 12, 14], buff: { exposeAll: 1 } }, 'For {time:n} s every blow strikes the creature\'s weakness'),
      P('legend_killer', 'Legend killer', 5, { great: 0.06, repelRare: 1 }, '+{great} damage to great creatures, and passively repels Rare & Common monsters')],
    [P('dragon_hide', 'Dragon hide', 5, { greatGuard: 0.04 }, 'Take {greatGuard} less damage from great creatures'),
      P('relentless', 'Relentless', 5, { leech: 0.002 }, 'Every blow or arrow that lands heals {leech} of your max health')],
    [P('mythbreaker', 'Mythbreaker', 5, { great: 0.08 }, '+{great} damage to great creatures'),
      P('scavenger', 'Scavenger', 5, { loot: 0.1 }, '{loot} chance of extra loot from creatures')],
    [A('slayers_oath', 'Slayer\'s oath', { kind: 'buff', mana: 110, cd: 75, time: 12, buff: { great: [0.6, 0.8, 1], leech: [0.005, 0.0075, 0.01] } }, 'For {time:n} s, +{great} damage to great creatures, and every blow heals {leech} of your max health'),
      P('godslayer', 'Godslayer', 1, { great: 0.2, greatGuard: 0.1, repelRare: 1 }, '+{great} damage to great creatures, take {greatGuard} less from them, and passively repels Rare & Common monsters')],
  ],
  ascendant: [
    [P('transcend', 'Transcend', 5, { statPoints: 10 }, '+{statPoints:n} stat points'),
      P('limit_break', 'Limit break', 3, { statCap: 20 }, 'Every stat can hold {statCap:n} more points')],
    [P('asc_might', 'Ascendant might', 5, { damage: 0.05 }, '+{damage} damage'),
      P('asc_body', 'Ascendant body', 5, { health: 0.05 }, '+{health} max health')],
    [A('avatar', 'Avatar', { kind: 'buff', mana: 100, cd: 75, time: [12, 14, 16], buff: { damage: [0.4, 0.5, 0.6], guard: [0.3, 0.35, 0.4], grow: 1 } }, 'For {time:n} s, +{damage} damage and take {guard} less'),
      P('asc_mind', 'Ascendant mind', 5, { mana: 0.1, skill: 0.05 }, '+{mana} max mana and +{skill} skill power')],
    [P('eternal', 'Eternal', 5, { evergreen: 0.002 }, 'Heal {evergreen} of your max health every second'),
      P('inevitability', 'Inevitability', 5, { crit: 0.02 }, '+{crit} critical chance')],
    [P('worldbreaker', 'Worldbreaker', 5, { great: 0.06 }, '+{great} damage to great creatures'),
      P('celestial_ward', 'Celestial ward', 5, { guard: 0.03 }, 'Take {guard} less damage')],
    [A('stillness', 'Stillness', { kind: 'burst', mana: 130, cd: 90, radius: 20, power: 0, stun: [2, 2.5, 3], look: 'still' }, 'Every creature within {radius:n} tiles is held still for {stun:n} s'),
      P('timeless', 'Timeless', 5, { cooldown: 0.04 }, 'Cooldowns {cooldown} shorter')],
    [P('apotheosis', 'Apotheosis', 3, { damage: 0.1, health: 0.1 }, '+{damage} damage and +{health} max health'),
      P('second_sun', 'Second sun', 5, { skill: 0.1 }, '+{skill} skill power')],
    [A('starfall', 'Starfall', { kind: 'starfall', mana: 170, cd: 120, radius: 12, cast: 1.6, rise: 10, time: 6, every: 0.15, subRadius: 2, power: [5, 6.5, 8], stun: 0.3, great: 1.5, look: 'stars' }, 'Rise {rise:n} tiles into the sky in a spiral of starlight, then for {time:n} s call a shower of stars down on the cursor: each bursts {subRadius:n} tiles wide for {power} power'),
      P('unmade_equal', 'Equal of the Unmade', 1, { damage: 0.25, health: 0.25, guard: 0.15 }, '+{damage} damage, +{health} max health, and take {guard} less damage')],
  ],
};

export const NODES = [];
for (const [branch, tiers] of Object.entries(TREE)) {
  tiers.forEach((nodes, tier) => {
    for (const node of nodes) NODES.push(Object.freeze({ ...node, branch, tier, cost: tierCost(branch, tier), level: tierLevel(branch, tier) }));
  });
}
// The EX arts: what the Adventurers' Guild's highest rank grants (see guild.js). They are not part of
// the tree and are never learned with points: Progress holds each at its one rank while the guild rank
// is EX. Unbroken is reckoned in actives.js, Limitless in limitMod (progress.js) and the guard pool.
export const EX_BRANCH = { name: 'EX arts', colour: '#f4d8ff', text: 'Granted by the Adventurers\' Guild at rank EX, never learned' };
// An EX art's mana is within what an EX character holds with no Spirit at all (40, with Sovereign).
const X = (node) => ({ ...node, ranks: 1 });
export const EX_ARTS = [
  P('ex_sovereign', 'Sovereign', 1, { damage: 1, health: 1, mana: 1, skill: 0.5, repelRare: 1 }, '+{damage} damage, +{health} max health and max mana, +{skill} skill power, and passively repels Rare & Common monsters'),
  P('ex_limitless', 'Limitless', 1, { limitless: 1, statCap: 100, guard: 0.25, dodge: 0.25 }, 'Skills are no longer held to their usual limits, every stat holds {statCap:n} more points, you take {guard} less damage and dodge {dodge} of blows'),
  P('ex_unbroken', 'Unbroken', 1, { unbroken: 1 }, 'Once a minute, a blow that would make you faint leaves you at full health instead'),
  P('ex_boundless', 'Boundless', 1, { freeSprint: 1, needs: 0.5, manaRegen: 2, breath: 2 }, 'Sprinting costs nothing, hunger and thirst come {needs} slower, mana returns {manaRegen} faster and your breath lasts {breath} longer'),
  P('ex_fortune', 'Fortune', 1, { xp: 1, loot: 1, gather: 1 }, '+{xp} experience, a second share of loot from every creature, and one more of anything you gather'),
  // the Decree and the cleave, nova and judgment below play out in beats of their own (Actives rites)
  X(A('ex_decree', 'Decree of ending', { kind: 'decree', mana: 200, cd: 90, radius: 24, power: 60, stun: 3, knock: 6, look: 'decree' }, 'Rise in a violet circle crackling with Will, then strike every creature within {radius:n} tiles with chained lightning for {power} of your skill power, holding them for {stun:n} s')),
  // frozen until slain: everything short of a Legendary III (STILL_HOLDS), the rest for {stun:n} s, a great one half that
  X(A('ex_stillworld', 'The world stands still', { kind: 'stillworld', mana: 220, cd: 60, radius: 48, power: 0, stun: 10, knock: 0, look: 'still' }, 'Every creature within {radius:n} tiles below Legendary III stays frozen until it is slain; the mightiest are held for {stun:n} s, a great one for half of that')),
  X(A('ex_form', 'Sovereign form', { kind: 'buff', mana: 180, cd: 165, time: 40, buff: { immune: 1, damage: 1, speed: 0.6, grow: 1, hover: 1 }, look: 'ex_form' }, 'Take wing in a violet aura for {time:n} s, floating over the ground: no blow can hurt you, you deal +{damage} damage and you move {speed} faster')),
].map((n) => Object.freeze({ ...n, branch: 'ex', tier: 0, cost: 0, granted: true, grantedRank: 'EX' }));

export const RANK_BRANCH = { name: 'Rank arts', colour: '#ff7a3a', text: 'Granted by the Adventurers\' Guild at ranks S, SS, and SSS, never learned' };
export const RANK_ARTS = [
  { ...P('s_vanguard', 'Vanguard\'s crest', 1, { manaRegen: 0.35, speed: 0.1 }, '+{speed} movement speed, and mana returns {manaRegen} faster'), grantedRank: 'S' },
  { ...X(A('s_heaven_slash', 'Heaven cleave', { kind: 'heaven_cleave', mana: 110, cd: 30, length: 70, width: 7, depth: 120, power: 30, stun: 2, knock: 10, great: 2.5, oncePerFight: true, look: 's_slash' }, 'Raise a sword grown huge in a golden aura and cleave {length:n} tiles ahead for {power} skill power ({great:n}x against great creatures), splitting even mountains for two months. Once per fight')), grantedRank: 'S' },
  { ...X(A('s_hero_descent', 'Hero Descent', { kind: 'hero_descent', mana: 105, cd: 24, range: 120, radius: 12, power: 28, stun: 3.0, knock: 10, great: 2.0, look: 'hero_descent' }, 'Two-part skyfall: leap skyward shattering takeoff ground and pause above to adjust your target, then crash down carving a crater with a {radius:n}-tile aura shockwave for {power} skill power (doubled vs great creatures) and {stun:n} s stun')), grantedRank: 'S' },
  { ...P('ss_immortal_spirit', 'Titan\'s spirit', 1, { skill: 0.35, mana: 0.35, guard: 0.1 }, '+{skill} skill power, +{mana} max mana, and take {guard} less damage'), grantedRank: 'SS' },
  // the circle grows with the caster's level: `grow` tiles a level past `growFrom`, up to `maxRadius`
  { ...X(A('ss_cataclysm', 'Cataclysmic nova', { kind: 'nova', mana: 150, cd: 28, radius: 14, grow: 0.02, growFrom: 300, maxRadius: 24, power: 18, burn: 4, stun: 1.5, knock: 8, look: 'ss_nova' }, 'Draw a casting circle, then the ground erupts in pillars of lava from your feet out to {radius:n} tiles (wider as your level grows): {power} skill power, burning foes for {burn:n} s')), grantedRank: 'SS' },
  { ...P('sss_apex', 'Apex mastery', 1, { crit: 0.1, cooldown: 0.15, manaCost: 0.15, repelRare: 1 }, '+{crit} critical chance, {cooldown} shorter cooldowns, skills cost {manaCost} less mana, and passively repels Rare & Common monsters'), grantedRank: 'SSS' },
  { ...X(A('sss_star_judgment', 'Celestial judgment', { kind: 'judgment', mana: 190, cd: 40, range: 40, radius: 10, impact: 45, time: 5, every: 0.6, power: 8, stun: 2, great: 1.5, look: 'sss_judgment' }, 'Open the heavens over a point and drive a colossal sword into it: {impact} skill power across {radius:n} tiles and {stun:n} s stun, then its aura burns for {time:n} s, {power} power every 0.6 s')), grantedRank: 'SSS' },
].map((n) => Object.freeze({ ...n, branch: 'rank_arts', tier: 0, cost: 0, granted: true }));

/**
 * Questline-unlocked Invocations: Will and anime sovereign combat arts unlocked via the
 * Path of the Kindled Will questline (Chronicle -> Paths).
 */
export const INVOCATIONS_BRANCH = { name: 'Invocations', colour: '#ff4d6d', text: 'Questline arts: the Wills & sovereign arts unlocked through the Path of the Kindled Will' };
// Armament Will's guard tops out at the 60% that MOD_LIMITS allows (85% with Limitless).
export const INVOCATIONS = [
  { ...A('observation_haki', 'Observation Will', { kind: 'buff', mana: 25, cd: 35, time: [8, 9, 10, 11, 12, 14], buff: { dodge: [0.12, 0.16, 0.2, 0.24, 0.28, 0.32], crit: [0.08, 0.11, 0.14, 0.17, 0.21, 0.25], critDamage: [0.15, 0.2, 0.25, 0.3, 0.4, 0.5], speed: 0.15 }, look: 'haki_obs' }, 'Awaken battle foresight for {time:n} s: +{dodge} dodge, +{crit} crit chance, +{critDamage} crit damage, and +{speed} speed'), ranks: 6, level: 100, cost: 1, questStep: 'invocations_1', questPath: 'Master Kaien — Path of the Kindled Will (Step 1)' },
  { ...A('armament_haki', 'Armament Will', { kind: 'buff', mana: 45, cd: 40, time: [8, 9, 10, 12, 13, 15], buff: { damage: [0.25, 0.35, 0.45, 0.55, 0.7, 0.85], guard: [0.15, 0.2, 0.25, 0.3, 0.35, 0.4], knock: 0.4 }, look: 'armament' }, 'Harden body and weapon in black and crimson for {time:n} s: +{damage} damage, {guard} less harm taken, and {knock} knockback resistance. Every blow strikes with black lightning that shakes what stands round the one struck, and each blow that lands draws the hardening out longer, up to 15 s'), ranks: 6, level: 160, cost: 1, questStep: 'invocations_2', questPath: 'Master Kaien — Path of the Kindled Will (Step 2)' },
  // haki: every pulse weighs each one in the aura by its level against the caster's will (actives.js AWE)
  { ...A('conquerors_haki', 'Conqueror\'s Will', { kind: 'zone', mana: 45, cd: [24, 23, 22, 21, 19, 18, 17, 16, 15, 14], radius: HAKI_STAGES.map((stage) => stage.radius), time: HAKI_STAGES.map((_, i) => Math.round(8 + (12 * i) / (HAKI_STAGES.length - 1))), every: 1, self: true, power: HAKI_STAGES.map((stage) => stage.power), fear: HAKI_STAGES.map((stage) => stage.fear), haki: true, look: 'haki' }, 'Quest-trained willpower expands from a white air-pressure ripple to an abyssal sovereign storm: {radius:n} tiles for {time:n} s, {power} power per pulse, and {fear:n} s fear, black lightning raining down at the edge of its reach. Stronger foes resist or become enraged'), mods: { repelRare: 1 }, ranks: HAKI_STAGES.length, level: 100, cost: 1, questStep: 'invocations_1', questPath: 'Master Kaien — 10 Stages of Will Mastery' },
  { ...A('flash_step', 'Flash Step', { kind: 'flash_step', mana: 65, cd: [11, 9.5, 8], range: [16, 22, 28], radius: 4.0, power: [6, 8, 10], stun: 0.8, great: 1.4, look: 'flash_step' }, 'Teleport in a blinding Ember Step burst up to {range:n} tiles to the cursor, trailing black lightning of Will, slicing every foe within {radius:n} tiles for {power} power and {stun:n} s stun'), level: 400, cost: 2, questStep: 'invocations_4', questPath: 'Master Kaien — Path of the Kindled Will (Step 4)' },
  // Sword arts (kind 'blade_art', see Actives.cast_blade_art): on the ground the caster takes a stance,
  // dashes `dash` tiles and unleashes the cut `length` tiles on; in the air they hang still for
  // `charge` seconds, untouchable, then loose it at the cursor for `air`x power with a burst there.
  { ...A('dimensional_cleave', 'Dimensional Cleave', { kind: 'blade_art', mana: 90, cd: [15, 13, 11], dash: 7, length: [16, 20, 24], width: 4.0, power: [11, 14, 17], stun: [1.2, 1.5, 1.8], great: 1.8, charge: 3, air: 1.5, burst: 5, look: 'dim_cleave' }, 'Take a stance, dash {dash:n} tiles and cut space itself with a black, cloaked slash {length:n} tiles long for {power} power (1.8x vs great creatures) and {stun:n} s stun. In the air: charge {charge:n} s untouchable, then cleave where the cursor points for {air:n}x power'), level: 600, cost: 3, questStep: 'invocations_5', questPath: 'Master Kaien — Path of the Kindled Will (Step 5)' },
  { ...A('divine_departure', 'Divine Departure', { kind: 'blade_art', mana: 125, cd: [26, 22, 18], dash: 9, length: [18, 21, 24], width: 4.5, power: [18, 23, 28], stun: 2.2, knock: 10, great: 2.5, charge: 3, air: 1.5, burst: 6, look: 'divine' }, 'Take a stance, dash {dash:n} tiles and draw a crimson, will-coated slash {length:n} tiles long for {power} power (2.5x vs great creatures) and {stun:n} s stun. In the air: charge {charge:n} s untouchable, then strike where the cursor points for {air:n}x power'), level: 800, cost: 4, questStep: 'invocations_6', questPath: 'Master Kaien — Path of the Kindled Will (Step 6)' },
].map((n) => Object.freeze({ ...n, branch: 'invocations', tier: 0, invocationQuest: true }));

/**
 * Grand Elemental & Space Arts: area storms, quakes, meteors, blizzards, black holes, and spatial warps.
 */
export const ELEMENTAL_BRANCH = { name: 'Elemental & Space', colour: '#58c4f6', text: 'Grand elemental & space arts: storms, quakes, fire, blizzards, meteors, black holes, and spatial warps' };
export const ELEMENTALS = [
  { ...A('thunder_call', 'Thunder Call', { kind: 'zone', mana: 22, cd: [22, 19, 16], radius: 6, reach: [36, 42, 48], time: [3.5, 4.5, 5.5], every: 0.45, power: [0.6, 0.75, 0.9], single: true, stun: 0.6, look: 'thunder' }, 'Call a storm anywhere up to {reach:n} tiles away for {time:n} s: sky lightning strikes every 0.45 s for {power} power and {stun:n} s stun'), level: 25, cost: 2 },
  { ...A('earthsplitter', 'Earthsplitter', { kind: 'line', mana: 25, cd: [12, 10.5, 9], length: [12, 14, 16], width: 2.4, power: [2.4, 3.0, 3.6], stun: [1, 1.2, 1.5], great: 1.5, look: 'quake' }, 'Split the ground in a line {length:n} tiles toward the cursor: everything on it takes {power} power and is stunned {stun:n} s'), level: 30, cost: 2 },
  { ...A('meteor_call', 'Meteor Call', { kind: 'zone', mana: 26, cd: [32, 28, 24], radius: 9, time: [2.0, 2.5, 3.0], every: 0.5, subRadius: 2.4, power: [2.2, 2.8, 3.5], burn: 4, self: true, look: 'meteor_call' }, 'For {time:n} s small meteors streak down on creatures within {radius:n} tiles of you, each blasting {subRadius:n} tiles for {power} power and setting alight'), level: 40, cost: 3 },
  { ...A('dragon_breath', 'Dragon\'s Breath', { kind: 'cone', mana: 32, cd: [14, 12, 10], range: [10, 12, 14], arc: 70, power: [2.8, 3.4, 4.0], burn: 4, embers: 3, look: 'fire' }, 'Breathe fire in a {arc:n}° cone {range:n} tiles toward the cursor, or down on the ground from the air: {power} power, all it catches burns, and the ground it sweeps burns on for {embers:n} s'), level: 50, cost: 2 },
  { ...A('spatial_warp', 'Spatial Warp', { kind: 'warp', mana: 30, cd: [14, 12, 10], range: [22, 28, 36], radius: 4.0, power: [2.4, 3.0, 3.6], pull: true, look: 'space' }, 'Teleport across space up to {range:n} tiles to the cursor, pulling nearby foes inward on arrival for {power} power'), level: 50, cost: 2 },
  { ...A('gravity_crush', 'Gravity Crush', { kind: 'zone', mana: 42, cd: [24, 21, 18], radius: 6, delay: 0.6, power: [3.4, 4.2, 5.0], pull: true, slow: 4, crack: true, look: 'crush' }, 'Draw a circle of gravity under you, then crush the ground {radius:n} tiles round the cursor: foes are pulled in for {power} power and slowed {slow:n} s, and the ground breaks in a cross'), level: 60, cost: 3 },
  { ...A('blizzard', 'Blizzard', { kind: 'zone', mana: 45, cd: [26, 23, 20], radius: [6, 7, 8], time: 5, every: 0.5, power: [1.2, 1.5, 1.8], slow: [3, 3.5, 4], look: 'blizzard' }, 'A blizzard howls over the cursor for {time:n} s, {radius:n} tiles out: gusts drive the snow, spikes of ice burst from the ground, {power} power every half second, and every foe in it is slowed {slow:n} s'), level: 70, cost: 3 },
  { ...A('black_hole', 'Black Hole', { kind: 'zone', mana: 36, cd: [36, 32, 28], radius: [5, 6, 7], time: [3.2, 3.8, 4.5], every: 0.45, power: [2.0, 2.5, 3.0], pull: true, devour: true, great: 1.6, look: 'blackhole' }, 'Summon a Black Hole {radius:n} tiles wide at the cursor for {time:n} s: pulls foes inward, devours the surroundings, and deals {power} power every 0.45 s'), level: 80, cost: 3 },
  { ...A('meteor_fall', 'Meteor Fall', { kind: 'meteor', mana: 42, cd: [45, 40, 35], radius: [6, 7, 8], cast: [2, 1.7, 1.4], fall: 2.8, power: [11, 14, 17], burn: 5, stun: 1.5, great: 2, look: 'meteor_fall' }, 'Channel for {cast:n} s, then one colossal meteor falls on the cursor: {power} power within {radius:n} tiles, doubled against great creatures, sets the ground alight and shatters it for 10 minutes'), level: 100, cost: 4 },
  { ...A('cosmic_rift', 'Cosmic Rift', { kind: 'rift', mana: 60, cd: [18, 15, 12], cast: [2, 1.6, 1.2], range: 30, radius: [4.5, 5.5, 6.5], time: [3, 3.5, 4], every: 0.5, power: [7, 9, 11], stun: 1.0, great: 1.5, look: 'space' }, 'Channel in a growing circle for {cast:n} s, then cast your hand down: a crack opens in space up to {range:n} tiles away and drags everything within {radius:n} tiles into it for {time:n} s, then closes for {power} power and {stun:n} s stun'), level: 110, cost: 3 },
].map((n) => Object.freeze({ ...n, branch: 'elementals', tier: 0 }));

export const QUEST_BRANCH = { name: 'Relic arts', colour: '#5fd4c2', text: 'Overpowered mastery skills unlocked by completing Progression Questlines (Chronicle → Paths)' };
export const QUEST_ARTS = [
  { ...P('quest_forge_overclock', 'Forge Overclock', 1, { damage: 0.25, swing: 0.15, toolCare: 0.4 }, '+{damage} damage, +{swing} attack speed, and tools & weapons wear out {toolCare} slower'), questPath: 'Mistress Orelda Emberforge — Path of the Forge (Step 3)' },
  { ...X(A('quest_hunters_momentum', 'Hunter\'s Momentum', { kind: 'burst', mana: 22, cd: 8, radius: 4.5, power: 5.5, knock: 4, great: 1.5, look: 'hunt' }, 'Unleash a {radius:n}-tile hunter shockwave for {power} skill power (1.5x against great creatures)')), questPath: 'Warden Thorne Greystalk — Path of the Beast Hunter (Step 3)' },
  { ...X(A('quest_hearthfire_aura', 'Hearthfire Aura', { kind: 'buff', mana: 70, cd: 50, time: 14, heal: 0.02, buff: { damage: 0.2, speed: 0.25, guard: 0.2 } }, 'For {time:n} s, heal 2% max health per second, deal +{damage} damage, move {speed} faster, and take {guard} less harm')), questPath: 'Keeper Elowen Mossmantle — Path of the Hearths (Step 3)' },
  { ...X(A('quest_arcane_overdrive', 'Arcane Overdrive', { kind: 'buff', mana: 80, cd: 60, time: 12, buff: { skill: 0.4, cooldown: 0.2, manaRegen: 1, crit: 0.1 } }, 'For {time:n} s, +{skill} skill power, {cooldown} shorter cooldowns, +{manaRegen} mana regen, and +{crit} critical chance')), questPath: 'Archmage Ottilie Starweave — Path of the Arcanist (Step 3)' },
  { ...X(A('quest_vanguard_warcry', 'Vanguard\'s Warcry', { kind: 'buff', mana: 90, cd: 60, time: 15, buff: { damage: 0.35, guard: 0.2, crit: 0.1, great: 0.25 } }, 'For {time:n} s, +{damage} damage, +{great} damage to great creatures, +{crit} crit chance, and take {guard} less harm')), questPath: 'Commander Rael Ironward — Path of the Vanguard (Step 4)' },
  { ...X(A('quest_world_cleaver', 'World-Cleaver', { kind: 'line', mana: 70, cd: 16, length: 20, width: 3.6, power: 24, stun: 2, great: 2.5, look: 's_slash' }, 'Send a cleaving wave {length:n} tiles forward for {power} skill power (2.5x vs great creatures) and {stun:n} s stun')), questPath: 'Warden Thorne Greystalk — Path of the Beast Hunter (Step 5)' },
  { ...X(A('quest_tempest_barrage', 'Tempest Barrage', { kind: 'zone', mana: 72, cd: 20, radius: 9, time: 4.5, every: 0.3, power: 1.2, single: true, stun: 0.6, look: 'thunder' }, 'Unleash a {radius:n}-tile tempest for {time:n} s, striking every 0.3 s for {power} power and {stun:n} s stun')), questPath: 'Keeper Elowen Mossmantle — Path of the Hearths (Step 5)' },
  { ...X(A('quest_astral_nova', 'Astral Nova', { kind: 'burst', mana: 85, cd: 26, radius: 16, power: 32, stun: 2.5, knock: 8, great: 2, look: 'astral' }, 'Detonate a {radius:n}-tile starlight nova for {power} power (doubled vs great creatures) and {stun:n} s stun')), questPath: 'Archmage Ottilie Starweave — Path of the Arcanist (Step 5)' },
  { ...P('quest_masterwork_resonance', 'Masterwork Resonance', 1, { damage: 0.4, health: 0.25, skill: 0.3, crit: 0.2, guard: 0.15 }, '+{damage} damage, +{health} max health, +{skill} skill power, +{crit} crit chance, and take {guard} less harm'), questPath: 'Mistress Orelda Emberforge — Path of the Forge (Step 6)' },
].map((n) => Object.freeze({ ...n, branch: 'quest_arts', tier: 0, cost: 0, granted: true, questArt: true }));

export const NODE = Object.fromEntries([...NODES, ...EX_ARTS, ...RANK_ARTS, ...QUEST_ARTS, ...INVOCATIONS, ...ELEMENTALS].map((n) => [n.id, n]));
export const ALL_SKILL_NODES = Object.freeze([...NODES, ...INVOCATIONS, ...ELEMENTALS, ...QUEST_ARTS, ...RANK_ARTS, ...EX_ARTS]);
export const ACTIVES = [...NODES, ...INVOCATIONS, ...ELEMENTALS, ...QUEST_ARTS].filter((n) => n.active);
// The branch a node belongs to: one of the tree's, Invocations, Elemental & Space, Relic arts, Rank arts, or the EX arts.
export const branchOf = (node) => BRANCHES[node?.branch] ?? (node?.branch === 'invocations' ? INVOCATIONS_BRANCH : node?.branch === 'elementals' ? ELEMENTAL_BRANCH : node?.branch === 'quest_arts' ? QUEST_BRANCH : node?.branch === 'rank_arts' ? RANK_BRANCH : EX_BRANCH);
export const SKILL_SLOTS = 9;

/**
 * Elemental affinities for all skills across branches, Invocations, Elemental & Space, Relic Arts, Rank Arts, and EX Arts.
 *
 * How: Defines 9 clear elemental/damage identities (`fire`, `frost`, `lightning`, `earth`, `space`, `arcane`,
 * `will`, `physical`, `nature`) with icons and theme colors, plus `skillElement(node)` to classify
 * any skill deterministically.
 * Why: Helps players inspect each skill's element at a glance and filter the Skill Tree & Picker by
 * element when preparing loadouts against specific Bosses and the Twelve, including the new Space element.
 * Benefits:
 * - Zero manual duplication across 150+ nodes; works for both Active and Passive skills.
 * - Pure data helper easily tested and reused across Character Sheet cards, Loadout slots, and tooltips.
 *
 * @readonly
 */
export const SKILL_ELEMENTS = Object.freeze({
  fire:      { id: 'fire',      name: 'Fire',      icon: '🔥', color: '#ff6b3d' },
  frost:     { id: 'frost',     name: 'Frost',     icon: '❄️', color: '#58c4f6' },
  lightning: { id: 'lightning', name: 'Lightning', icon: '⚡', color: '#f5d547' },
  earth:     { id: 'earth',     name: 'Earth',     icon: '🪨', color: '#c49a6c' },
  space:     { id: 'space',     name: 'Space',     icon: '🌌', color: '#8a5cff' },
  arcane:    { id: 'arcane',    name: 'Arcane',    icon: '✦',  color: '#b47cff' },
  will:      { id: 'will',      name: 'Will', icon: '👁️', color: '#ff4d6d' },
  physical:  { id: 'physical',  name: 'Physical',  icon: '⚔️', color: '#e07a5f' },
  nature:    { id: 'nature',    name: 'Nature',    icon: '🌿', color: '#66c978' },
});

const SKILL_ELEMENT_OVERRIDES = Object.freeze({
  // Fire
  fireball: 'fire',
  meteor: 'fire',
  meteor_call: 'fire',
  meteor_fall: 'fire',
  dragon_breath: 'fire',
  phoenix_heart: 'fire',
  quest_hearthfire_aura: 'fire',
  second_sun: 'fire',
  // Frost
  frost_nova: 'frost',
  blizzard: 'frost',
  stillness: 'frost',
  ex_stillworld: 'frost',
  // Lightning
  chain_lightning: 'lightning',
  thunder_call: 'lightning',
  quest_tempest_barrage: 'lightning',
  // Earth
  earthsplitter: 'earth',
  ground_slam: 'earth',
  iron_skin: 'earth',
  bulwark: 'earth',
  unbreakable: 'earth',
  // Space
  black_hole: 'space',
  gravity_crush: 'space',
  spatial_warp: 'space',
  cosmic_rift: 'space',
  // Arcane / Astral
  blink: 'arcane',
  starfall: 'arcane',
  sss_star_judgment: 'arcane',
  quest_astral_nova: 'arcane',
  quest_arcane_overdrive: 'arcane',
  ex_decree: 'arcane',
  ss_cataclysm: 'arcane',
  // Will
  observation_haki: 'will',
  armament_haki: 'will',
  conquerors_haki: 'will',
  flash_step: 'will',
  dimensional_cleave: 'will',
  divine_departure: 'will',
  ex_form: 'will',
  avatar: 'will',
  slayers_oath: 'will',
  expose_weakness: 'will',
  quest_vanguard_warcry: 'will',
  // Physical / Martial
  whirlwind: 'physical',
  titan_breaker: 'physical',
  s_heaven_slash: 'physical',
  s_hero_descent: 'physical',
  quest_world_cleaver: 'physical',
  quest_hunters_momentum: 'physical',
  quest_forge_overclock: 'physical',
  volley: 'physical',
  arrow_rain: 'physical',
  piercing_shot: 'physical',
  hunters_mark: 'physical',
  // Nature / Wind / Support
  mend: 'nature',
  rally: 'nature',
  dash: 'nature',
  wind_walk: 'nature',
});

/**
 * Resolves the canonical element key (`'fire' | 'frost' | 'lightning' | 'earth' | 'space' | 'arcane' | 'will' | 'physical' | 'nature'`)
 * for any skill node.
 *
 * @param {Object|string|null} nodeOrId - Skill node object or node ID.
 * @returns {string} Key in `SKILL_ELEMENTS`.
 */
export function skillElement(nodeOrId) {
  const node = typeof nodeOrId === 'string' ? NODE[nodeOrId] : nodeOrId;
  if (!node) return 'physical';
  if (SKILL_ELEMENT_OVERRIDES[node.id]) return SKILL_ELEMENT_OVERRIDES[node.id];
  const a = node.active;
  if (a) {
    if (a.burn || a.look === 'fire' || a.look === 'meteor' || a.look === 'meteor_call') return 'fire';
    if (a.look === 'frost' || a.look === 'blizzard' || a.look === 'still') return 'frost';
    if (a.look === 'thunder' || a.kind === 'chain') return 'lightning';
    if (a.look === 'space' || a.look === 'blackhole' || a.look === 'crush' || a.kind === 'warp') return 'space';
    if (a.look === 'quake') return 'earth';
    if (a.haki || a.look === 'haki_obs' || a.look === 'flash_step' || a.look === 'dim_cleave') return 'will';
    if (a.look === 'stars' || a.look === 'sss_judgment' || a.look === 'ss_nova' || a.look === 'astral' || a.look === 'decree') return 'arcane';
    if (a.kind === 'heal' || a.kind === 'dash') return 'nature';
    if (a.kind === 'strike' || a.kind === 'volley' || a.kind === 'hero_descent' || a.ranged) return 'physical';
  }
  switch (node.branch) {
    case 'arcanist': return 'arcane';
    case 'elementals': return 'space';
    case 'invocations': return 'will';
    case 'guardian': return 'earth';
    case 'warrior':
    case 'hunter':
    case 'beastslayer': return 'physical';
    case 'survivor':
    case 'explorer': return 'nature';
    case 'ascendant':
    case 'ex':
    case 'rank_arts':
    case 'quest_arts': return 'arcane';
    default: return 'physical';
  }
}

// A value of an active at a rank: arrays are per rank (1 to 3), anything else the same at every rank.
export const atRank = (v, rank) => (Array.isArray(v) ? v[Math.max(0, Math.min(v.length, rank) - 1)] : v);

const pct = (x) => {
  const n = Math.round(x * 1000) / 10;
  return (Number.isInteger(n) ? n : n.toFixed(1)) + '%';
};
const plain = (x) => String(Math.round(x * 100) / 100);

// What a node does at a rank (1 and up), in words.
export function describe(node, rank = 1) {
  const r = Math.max(1, Math.min(node.ranks, rank));
  const value = (key) => {
    if (node.active) {
      const a = node.active;
      return a[key] ?? atRank(a.buff?.[key], r);
    }
    return (node.mods[key] ?? 0) * r;
  };
  return node.text.replace(/\{(\w+)(:n)?\}/g, (_, key, n) => {
    const v = atRank(value(key), r);
    return v === undefined ? '' : n ? plain(v) : pct(v);
  });
}

// The cost line of an active: its mana and cooldown at a rank.
export function activeCost(node, rank = 1) {
  const a = node.active;
  return `${a.mana} mana · ${plain(atRank(a.cd, rank))} s cooldown`;
}

// What every rank of the tree costs together, for the record (about 1,380).
export const TREE_COST = NODES.reduce((sum, n) => sum + n.cost * n.ranks, 0);
