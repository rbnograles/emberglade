export { DIFFICULTIES } from './rules.js'; // where the difficulties and their rules now live

export const MAX_HEALTH = 10;
export const MAX_HUNGER = 10;
export const MAX_THIRST = 10;
export const MAX_STAMINA = 10;

const HUNGER_SECONDS = 52; // seconds per food point at rest
const THIRST_SECONDS = 44; // seconds per water point at rest
export const WEAK_HEALTH = 1; // hunger and thirst never take health below this
const STARVE_SECONDS = 8; // seconds per heart lost while starving or parched
const REGEN_SECONDS = 6; // seconds per heart regained while well fed and watered
const SPRINT_SECONDS = 6.5; // seconds of sprinting on full stamina
const REST_SECONDS = 4.5; // seconds to recover full stamina
const WINDED_UNTIL = 3; // stamina needed before sprinting again after running dry

// Advances food, water and health; returns true when the player has fainted.
// hungerRate: extra multiplier on hunger drain (being cold makes you hungrier).
// mods: { maxHealth, regen, heart } from the player's level-up choices. heart: a tenth of max health,
// which starving takes and healing gives back in (1 for a character with 10 health).
export function tickSurvival(p, dt, sprinting = false, hungerRate = 1, drain = 1, mods = {}) {
  p.thirst ??= MAX_THIRST;
  const effort = (sprinting ? 2 : 1) * drain, heart = mods.heart ?? 1;
  p.hunger = Math.max(0, p.hunger - (dt * effort * hungerRate) / HUNGER_SECONDS);
  p.thirst = Math.max(0, p.thirst - (dt * effort) / THIRST_SECONDS);
  // Going without food or water wears health down to a single heart and no further. It leaves you
  // weak, not unconscious: only real harm (a creature, a fall, fire, drowning, the cold) can do that.
  const least = Math.min(p.health, WEAK_HEALTH * heart);
  if (p.hunger <= 0) p.health = Math.max(least, p.health - (dt * heart) / STARVE_SECONDS);
  if (p.thirst <= 0) p.health = Math.max(least, p.health - (dt * heart) / STARVE_SECONDS);
  if (p.hunger >= 7 && p.thirst >= 3) p.health = Math.min(mods.maxHealth ?? MAX_HEALTH, p.health + (dt * (mods.regen ?? 1) * heart) / REGEN_SECONDS);
  return p.health <= 0;
}

// Sprinting drains stamina; resting restores it (slowly when starving or parched).
// Running dry leaves the player winded until some stamina is back. Returns true the moment that happens.
// mods: { max, regen, sprintCost }. A bigger pool drains at the same speed, so it lasts longer.
export function tickStamina(p, dt, sprinting, drain = 1, mods = {}) {
  const max = mods.max ?? MAX_STAMINA;
  p.stamina ??= MAX_STAMINA;
  if (sprinting) {
    p.stamina = Math.max(0, p.stamina - (dt * drain * (mods.sprintCost ?? 1) * MAX_STAMINA) / SPRINT_SECONDS);
    if (p.stamina <= 0 && !p.winded) {
      p.winded = true;
      return true;
    }
  } else {
    const weak = p.hunger <= 2 || (p.thirst ?? MAX_THIRST) <= 2;
    p.stamina = Math.min(max, p.stamina + (dt * max * (mods.regen ?? 1) * (weak ? 0.4 : 1)) / REST_SECONDS);
    if (p.winded && p.stamina >= WINDED_UNTIL) p.winded = false;
  }
  return false;
}

export function eat(p, amount, water = 0) {
  if (p.hunger >= MAX_HUNGER) return false;
  p.hunger = Math.min(MAX_HUNGER, p.hunger + amount);
  p.thirst = Math.min(MAX_THIRST, (p.thirst ?? MAX_THIRST) + water);
  return true;
}

export function drink(p, amount) {
  p.thirst = Math.min(MAX_THIRST, (p.thirst ?? MAX_THIRST) + amount);
}
