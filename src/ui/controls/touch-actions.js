import { ITEMS } from '../../game/equipment/items.js';
import { CAN_CAPACITY } from '../../game/simulation/game.js';

// On a touch screen the one big button looks after hunger and thirst as well: when there is nothing
// in reach to hit or pick up, it offers to eat or drink if that would help right now.
// Returns 'eat', 'drink' or null. Holding food or a flask asks for it outright; otherwise standing at
// fresh water offers a drink, and a need only pushes itself forward once it is getting low.
export function needAction(game) {
  const p = game.player, def = game.held ? ITEMS[game.held.id] : null;
  const source = game.drinkSource();
  const canDrink = p.thirst < 10 && source !== null, canEat = p.hunger < 10 && game.foodSlot() >= 0;
  if (def?.flask && canDrink) return 'drink';
  if (def?.food && canEat) return 'eat';
  if (canDrink && source === 'pond') return 'drink';
  if (canDrink && p.thirst < 6) return 'drink';
  if (canEat && p.hunger < 6) return 'eat';
  return null;
}

export const NEED_LABEL = { eat: 'Eat', drink: 'Drink' };

/**
 * Resolves whether the player's currently held hotbar item is directly consumable (food or a
 * drink flask/cask) for the main Attack/Action button.
 *
 * How: Inspects only `ITEMS[game.held?.id]`. Returns `'eat'` when holding food (`def.food`)
 * or `'drink'` when holding a drink flask/bottle (`def.flask`); returns `null` for all weapons,
 * tools, blocks, materials, or empty hands.
 * Why: Ensures the main Attack button ONLY transforms into `Eat` or `Drink` when the player is
 * actively holding food or a drink bottle — never hijacking combat swings unexpectedly.
 * Benefits:
 * - Predictable combat & gathering: holding a sword or axe always keeps the main button as Attack/Chop.
 * - Direct tactile consumption when selecting food or a flask on the hotbar.
 *
 * @param {object|null|undefined} game - Active `Game` instance.
 * @returns {'eat'|'drink'|null} Consumable action for the main button, or `null`.
 */
export function heldConsumableAction(game) {
  const def = game?.held ? ITEMS[game.held.id] : null;
  if (!def) return null;
  if (def.food) return 'eat';
  if (def.flask) return 'drink';
  return null;
}

/**
 * Resolves whether the contextual **Auto Eat / Drink** button should appear for quick survival
 * upkeep without switching hotbar slots.
 *
 * How: Returns `null` if the player is already holding food or a flask (since the main button
 * already shows `Eat` / `Drink`). Otherwise checks if the player can drink at a pond (`thirst < 10`),
 * drink from a packed flask (`thirst < 7`), or eat packed food (`hunger < 7`), prioritizing thirst.
 * Why: Separates quick auto-eat/drink convenience onto its own contextual button instead of
 * overloading the main Attack button or forcing players to hunt through their inventory mid-journey.
 * Benefits:
 * - Zero duplicate Eat/Drink buttons when holding food/flask.
 * - Always offers a one-tap Drink button beside fresh water or when thirst/hunger runs low.
 *
 * @param {object|null|undefined} game - Active `Game` instance.
 * @returns {'eat'|'drink'|null} Auto survival action, or `null` when no upkeep is needed/available.
 */
export function autoNeedAction(game) {
  if (!game?.player) return null;
  if (heldConsumableAction(game)) return null;
  const p = game.player;
  const source = game.drinkSource?.() ?? null;
  const canDrink = (p.thirst ?? 10) < 10 && source !== null;
  const canEat = (p.hunger ?? 10) < 10 && (game.foodSlot?.() ?? -1) >= 0;
  if (canDrink && source === 'pond') return 'drink';
  if (canDrink && (p.thirst ?? 10) < 7) return 'drink';
  if (canEat && (p.hunger ?? 10) < 7) return 'eat';
  return null;
}

/**
 * Resolves the contextual label for the secondary **Place** button, or `null` when the held item
 * has no non-consumable placement/wear/water action (so the Place button hides cleanly).
 *
 * How: Checks `ITEMS[game.held?.id]`. Excludes food and flasks (handled by the main button) and
 * plain weapons/tools/materials, returning the exact action verb (`Place`, `Plant`, `Wear`,
 * `Launch`, `Set down`, `Park`, `Water`, `Refill`, `Pour`, `Fill`, `Lay floor`, `Roof over`,
 * `Set torch`, `Lay`, `Mark`) only when the held item can actually perform that secondary action.
 * A treasure map has no other button: without `Mark` a touch player cannot mark its treasure. The
 * map is not set down in the world, so it says Mark, not Place. The word fits the round button.
 * Why: Previously the `Place` button stayed visible even while holding a sword or empty hand,
 * cluttering the touch pad with an inert button.
 * Benefits:
 * - Keeps the touch pad clean and lets the Auto Eat/Drink button smoothly occupy the slot when
 *   no placeable item is held.
 *
 * @param {object|null|undefined} game - Active `Game` instance.
 * @param {{ x: number, z: number }|null} [target=null] - Current aimed tile (for watering can Refill check).
 * @returns {string|null} Action label for the Place button, or `null` to hide it.
 */
export function placeActionVerb(game, target = null) {
  const def = game?.held ? ITEMS[game.held.id] : null;
  if (!def || def.food || def.flask) return null;
  if (def.map) return 'Mark';
  if (def.tool === 'can') return target && game.gen?.tile?.(target.x, target.z)?.water ? 'Refill' : 'Water';
  if (def.tool === 'bucket') return def.full ? 'Pour' : 'Fill';
  if (def.armor || def.outfit) return 'Wear';
  if (def.vehicle) return ['boat', 'cutter', 'galleon', 'submarine', 'rowboat'].includes(def.vehicle) ? 'Launch' : def.frame ? 'Set down' : 'Park';
  if (def.roof) return 'Roof over';
  if (def.floor) return 'Lay floor';
  if (def.buildingBlock) return 'Place block';
  if (def.place) return 'Place';
  if (def.lay) return 'Lay';
  if (def.light) return 'Set torch';
  if (def.plant) return 'Plant';
  return null;
}

const ACTION_ICONS = {
  attack: '<path d="M14.5 4.5l5 5L9 20H4v-5L14.5 4.5zM13 6l5 5"/>',
  chop: '<path d="M14 4l6 6-4 4-6-6 4-4zM4 20l8-8"/>',
  mine: '<path d="M4 20L15 9M11 4c3.5 0 6.5 2 8.5 5l-2 2c-1.5-2-3.5-3.5-6.5-3.5V4z"/>',
  drink: '<path d="M12 3.5C12 3.5 6.5 10 6.5 14a5.5 5.5 0 0 0 11 0c0-4-5.5-10.5-5.5-10.5z"/>',
  eat: '<path d="M12 7c3.5 0 6 2.4 6 6.2S15.5 20 12 20s-6-2.6-6-6.8S8.5 7 12 7zM12 7c0-2 1.4-3.5 3.5-3.5"/>',
  pick: '<path d="M12 4v11M8 11l4 4 4-4M5 19h14"/>',
  place: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zM12 12l8-4.5M12 12v9M12 12L4 7.5"/>',
  wear: '<path d="M8 4l4 2 4-2 4 3-2 4-2-1v10H8V10l-2 1-2-4 4-3z"/>',
  map: '<path d="M3 6.5l6-2.5 6 2.5 6-2.5v13.5l-6 2.5-6-2.5-6 2.5V6.5zM9 4v13.5M15 6.5V20"/>',
  use: '<path d="M9 11V6a1.5 1.5 0 0 1 3 0v4m0-2a1.5 1.5 0 0 1 3 0v2m0-1a1.5 1.5 0 0 1 3 0v5a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6v-3a1.5 1.5 0 0 1 3 0"/>',
  jump: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  run: '<path d="M5 7l5 5-5 5M13 7l5 5-5 5"/>',
  dive: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  tool: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l2.8-2.8a4.5 4.5 0 0 1-6.2 6.2L7 20l-3-3 7.3-7.3a4.5 4.5 0 0 1 6.2-6.2l-2.8 2.8z"/>',
};

const MOVE_ICONS = {
  jump: 'jump', climb: 'jump', 'take off': 'jump', fly: 'jump', leap: 'jump', 'swim up': 'jump', rise: 'jump', up: 'jump',
  dive: 'dive', descend: 'dive', 'sky dive': 'dive', 'swim down': 'dive', sink: 'dive',
  run: 'run', boost: 'run', surf: 'run', burst: 'run',
};

// What the three movement buttons do right now, from where the player is: on foot, flying, in the
// water or at the controls of a vehicle. A null label means the button would do nothing, so it hides.
// s: { vehicle (its VEHICLES spec or null), vehicleAir, soaring, canBoost, canSoar, airborne,
// swimming, submerged, waterWalking, canSurf }
export function movementLabels(s) {
  if (s.vehicle) {
    if (s.vehicle.fly) return { jump: s.vehicleAir ? 'Climb' : 'Take off', dive: s.vehicleAir ? 'Descend' : null, run: null };
    if (s.vehicle.dive) return { jump: 'Rise', dive: 'Dive', run: null };
    return { jump: null, dive: null, run: s.vehicle.sprint ? 'Sprint' : null };
  }
  if (s.soaring) return { jump: 'Climb', dive: 'Descend', run: s.canBoost ? 'Boost' : null };
  if (s.swimming) return { jump: s.submerged ? 'Swim up' : 'Leap', dive: s.submerged ? 'Swim down' : 'Dive', run: s.canSurf ? 'Surf' : null };
  if (s.waterWalking) return { jump: 'Jump', dive: 'Sink', run: 'Run' };
  return { jump: s.canSoar && s.airborne ? 'Fly' : 'Jump', dive: null, run: 'Run' };
}

/**
 * Resolves a dynamic touch action button label (e.g. "Drink", "Jump", "Chop", "Use") into a
 * crisp 24×24 line-art SVG icon string.
 *
 * How: Matches the lowercase verb against categorized action keywords (combat, gathering, survival,
 * placement, movement, and interaction) and returns the corresponding `<svg>` markup.
 * Why: Text-only round touch buttons take longer to scan mid-combat than icon + label buttons.
 * Benefits:
 * - Instant visual recognition for every context-sensitive touch action without cluttering the pad.
 * - Automatically adapts as buttons change context (e.g. Run → Dive, Tool → Chop / Attack / Drink).
 *
 * @param {string} verb - Current button label displayed on the touch pad.
 * @returns {string} Inline SVG markup for the action icon.
 */
export function actionIconSvg(verb) {
  const v = String(verb || '').toLowerCase();
  let key = 'tool';
  // the movement buttons' own words come first, so "Take off" is not read as taking an item
  if (MOVE_ICONS[v]) key = MOVE_ICONS[v];
  else if (/attack|strike|shoot|fire|cannon|cast/.test(v)) key = 'attack';
  else if (/chop/.test(v)) key = 'chop';
  else if (/mine|dig|till|restore/.test(v)) key = 'mine';
  else if (/drink|water/.test(v)) key = 'drink';
  else if (/eat/.test(v)) key = 'eat';
  else if (/pick|gather|harvest|take/.test(v)) key = 'pick';
  else if (/place|lay|roof|set|plant|launch|park/.test(v)) key = 'place';
  else if (/wear/.test(v)) key = 'wear';
  else if (/jump|up|rise|climb/.test(v)) key = 'jump';
  else if (/run|sprint/.test(v)) key = 'run';
  else if (/dive|sink/.test(v)) key = 'dive';
  else if (v === 'mark' || /\bmap\b/.test(v)) key = 'map'; // a treasure map's Mark
  else if (/use|open|talk|trade|board|leave|get off|get out|sleep|rest|craft|read/.test(v)) key = 'use';
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${ACTION_ICONS[key]}</svg>`;
}

/**
 * Updates a mobile `.touch-pad` action button's icon and label only when its verb actually changes.
 *
 * How: Compares `btn.dataset.verb` with `verb` to skip redundant DOM writes on every frame, then
 * updates the inner `.act-ic` SVG and `.act-lbl` text (creating them if absent).
 * Why: `main.js` refreshes touch action labels inside the animation loop; naive `textContent` assignment
 * would wipe out button icons and cause unnecessary layout churn.
 * Benefits:
 * - Preserves icon + text layout across dynamic verb changes on every frame.
 * - Zero DOM thrashing when the current action verb is unchanged.
 *
 * @param {HTMLElement|null} btn - Target `.touch-pad` button element.
 * @param {string} verb - New action label to display.
 * @returns {void}
 */
export function setTouchActionButton(btn, verb) {
  if (!btn || btn.dataset.verb === verb) return;
  btn.dataset.verb = verb;
  let ic = btn.querySelector('.act-ic');
  let lbl = btn.querySelector('.act-lbl');
  if (!ic || !lbl) {
    btn.innerHTML = '<span class="act-ic" aria-hidden="true"></span><b class="act-lbl"></b>';
    ic = btn.querySelector('.act-ic');
    lbl = btn.querySelector('.act-lbl');
  }
  ic.innerHTML = actionIconSvg(verb);
  lbl.textContent = verb;
}

// Where the watering can goes on a touch screen, which has no cursor: { x, z } of soil, or
// { x, z, water: true } of water to fill it from; null when there is neither. Dry crops come first,
// then other dry soil, then wet. An empty can goes to the water, and so does one that is not full
// when nothing in reach is dry. Nearer tiles, and those ahead of `facing`, win ties.
export function canAim(game, facing) {
  const p = game.player, fx = Math.sin(facing), fz = Math.cos(facing);
  const px = Math.floor(p.x), pz = Math.floor(p.z);
  let soil = null, water = null;
  for (let z = pz - 4; z <= pz + 4; z++) {
    for (let x = px - 4; x <= px + 4; x++) {
      const dx = x + 0.5 - p.x, dz = z + 0.5 - p.z, d = Math.hypot(dx, dz) || 0.001;
      const score = d + (1 - (dx * fx + dz * fz) / d) * 1.4;
      if (game.gen.tile(x, z).water) {
        if (game.waterInReach(x, z) && (!water || score < water.score)) water = { x, z, score };
        continue;
      }
      if (!game.inReach(x, z)) continue;
      const obj = game.world.getAt(x, z, game.levelAt(x, z) ?? 0);
      if (obj?.t !== 'soil') continue;
      const ranked = score + (obj.wet ? 20 : obj.crop >= 0 ? 0 : 10);
      if (!soil || ranked < soil.score) soil = { x, z, score: ranked, wet: obj.wet };
    }
  }
  const wantsFilling = p.water <= 0 || (p.water < CAN_CAPACITY && (!soil || soil.wet));
  if (water && (wantsFilling || !soil)) return { x: water.x, z: water.z, water: true };
  return soil ? { x: soil.x, z: soil.z } : null;
}
