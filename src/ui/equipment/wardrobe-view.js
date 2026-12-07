import { COLOUR_NAMES, LOOK_CHOICES, LOOK_COLOURS, LOOK_LABELS } from '../../game/equipment/looks.js';
import { OUTFIT_LIST, RARITIES } from '../../game/equipment/outfits.js';
import { unlockRuleOf } from '../../game/progression/unlocks.js';
import { STATS } from '../../game/progression/progress.js';

const hex = (n) => '#' + n.toString(16).padStart(6, '0');

export const WARDROBE_FILTERS = Object.freeze([['all', 'All'], ...Object.entries(RARITIES).map(([id, r]) => [id, r.label])]);

export const perkText = (outfit) => `+${outfit.value} ${STATS[outfit.stat].name}`;

// One view model per crafted design, for the cards of the Outfit tab. Locked designs can still be
// previewed, but only an unlocked design can be applied, and only the design in `applied` reads Applied.
//   unlocked: Set of ids this world has unlocked; applied: the id on the character; preview: the id being tried on
export function wardrobeCards({ unlocked = new Set(), applied = null, preview = null, rarity = 'all' } = {}) {
  const filter = RARITIES[rarity] ? rarity : 'all';
  return OUTFIT_LIST.filter((o) => filter === 'all' || o.rarity === filter).map((o) => {
    const locked = !unlocked.has(o.id);
    const isApplied = !locked && applied === o.id;
    const state = locked ? 'locked' : isApplied ? 'applied' : 'apply';
    const unlockLabel = o.questUnlock ? (unlockRuleOf(o.questUnlock)?.label ?? null) : null;
    return {
      id: o.id, name: o.name, rarity: o.rarity, rarityLabel: RARITIES[o.rarity].label,
      perk: perkText(o), effectText: o.effectText || '', unlockLabel, text: o.text, locked, state,
      previewing: preview === o.id,
      canPreview: !isApplied,
      canApply: state === 'apply',
      status: locked ? 'Craft in this world to unlock' : isApplied ? 'Applied' : 'Apply',
    };
  });
}

// One view model per button in a row of choices (a colour or a style), with its accessible name and
// pressed state. The selected one also says so in words, so it never relies on colour or outline alone.
export function choiceModels(key, look) {
  if (key in LOOK_COLOURS) {
    return LOOK_COLOURS[key].map((c) => {
      const selected = look[key] === c;
      const name = COLOUR_NAMES[c] ?? hex(c);
      return { value: c, label: name, ariaLabel: `${LOOK_LABELS[key]} ${name}`, selected, ariaPressed: String(selected), text: selected ? `${name} (selected)` : name };
    });
  }
  return LOOK_CHOICES[key].map(([id, label]) => {
    const selected = look[key] === id;
    return { value: id, label, ariaLabel: `${LOOK_LABELS[key]} ${label}`, selected, ariaPressed: String(selected), text: selected ? `${label} (selected)` : label };
  });
}
