import { ITEMS } from '../game/items.js';
import { CAN_CAPACITY } from '../game/game.js';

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
