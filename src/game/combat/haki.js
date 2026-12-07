/**
 * Quest-earned Will pressure stages shared by combat, UI, and rendering.
 *
 * How: Defines exact radius, pulse power, fear duration, name, and three-color palette for ten
 * increasingly demanding lessons. EX recolors the final stage without changing its balance.
 * Why: Will growth must be authored by Master Kaien's questline rather than bought as generic ranks.
 * Benefits:
 * - Combat numbers and visual language advance from the same immutable table.
 * - Phase changes remain testable without Three.js or the DOM.
 */
export const HAKI_STAGES = Object.freeze([
  { rank: 1, name: 'Breath', radius: 5, power: 1, fear: 2, core: 0xdfe8ee, primary: 0xffffff, accent: 0xf7fbff },
  { rank: 2, name: 'Ripple', radius: 10, power: 1.6, fear: 3, core: 0xb9d8e6, primary: 0xe9fbff, accent: 0xffffff },
  { rank: 3, name: 'Pressure', radius: 20, power: 2.5, fear: 4, core: 0x73879d, primary: 0xd8e7ff, accent: 0xffffff },
  { rank: 4, name: 'Current', radius: 40, power: 3.8, fear: 5, core: 0x20365f, primary: 0x7cbcff, accent: 0xe9f4ff },
  { rank: 5, name: 'Dominion', radius: 70, power: 5.5, fear: 6, core: 0x171432, primary: 0x7868e6, accent: 0xc8beff },
  { rank: 6, name: 'Tempest', radius: 100, power: 7.5, fear: 7, core: 0x120b24, primary: 0x9b4de0, accent: 0xe4c8ff },
  { rank: 7, name: 'Overlord', radius: 150, power: 10, fear: 8, core: 0x0c0714, primary: 0x7f35c9, accent: 0xd6a6ff },
  { rank: 8, name: 'Eclipse', radius: 200, power: 14, fear: 10, core: 0x08040d, primary: 0x6521a8, accent: 0xc476ff },
  { rank: 9, name: 'Abyss', radius: 300, power: 19, fear: 12, core: 0x060309, primary: 0x7620c8, accent: 0xdf8cff },
  { rank: 10, name: 'Abyssal Crown', radius: 400, power: 26, fear: 15, core: 0x050208, primary: 0x8b2cff, accent: 0xf0c8ff },
].map(Object.freeze));

const EX_APEX = Object.freeze({ core: 0x030105, primary: 0xe0182d, accent: 0xffffff });

/** Returns the clamped combat definition for one 1-based Will stage. */
export function hakiStage(rank) {
  const index = Math.max(0, Math.min(HAKI_STAGES.length - 1, Math.floor(rank || 1) - 1));
  return HAKI_STAGES[index];
}

/** Returns the stage palette, with the red/white abyssal EX apex at stage ten. */
export function hakiPalette(rank, ex = false) {
  const stage = hakiStage(rank);
  return ex && stage.rank === HAKI_STAGES.length ? EX_APEX : { core: stage.core, primary: stage.primary, accent: stage.accent };
}
