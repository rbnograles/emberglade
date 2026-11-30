# The Twelve Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build part 2 of the storyline as `docs/superpowers/specs/2026-11-30-the-twelve-design.md` describes: a new tier ladder (Legendary I–III, Mythical I–V, Abomination), the Twelve at fixed seeded sites shown as **?** on the maps, seal stones to take seals from, and Hesper's chapter 1.

**Architecture:** The ladder lives in `src/game/mythics.js`. Every great creature gets a level, and its tier, grade and stats are read off that level. The sites are planned in `src/world/twelve.js` the way `camp.js` plans Hesper's camp. Worldgen folds them in as settled ground, and the save keeps them. `src/game/twelve.js` holds the `Twelve` class, all the rules without rendering: reveals, guardians, wounds, seals, Hesper's chapter-1 lines, the HUD line and the map marks. `Story` hands talk, the HUD line and the mark over to it once the prologue is done. `Territories` hands `twelve:` homes to it, so a guardian rides the same at-home code as a territory's creature.

**Tech Stack:** Plain ES modules, three.js voxel models (`Vox`), Vitest.

## Global Constraints

- Repo style: 2-space indent, single quotes, short plain-English comments, no JSDoc blocks.
- Files in this repo are CRLF. Edit with the Edit tool (it keeps line endings); never `sed -i` or a whole-file Write over an existing file.
- Run Vitest from PowerShell at the `D:\` path (Git Bash `/d/` paths make every suite fail with "reading config"). Stop any dev server before a full run.
- The idealife-front `CLAUDE.md` and `.claude/rules` do not apply to this repository.
- Copy rules from the spec, verbatim where it quotes them: "The Sphinx will not let you near the Seal of Silence", "Take the seal", "The stone is dark. Its seal is in your keeping.", "You have taken the Seal of Silence (4/12)", "The Sphinx keeps the Seal of Silence here. Marked on your map", "The Sphinx has fallen. Its seal stone lies open", "Twelve seals, and all of them in your keeping. Then it's time I told you where the Titan sleeps."
- The Titan's health stays 3,328,000 and its blow 1,750. `mightAt` is unchanged for every level up to 500.
- The README features list is kept up to date.

## Decisions this plan takes where the spec is silent

- **The wanderers' base health doubles per wanderer, not per tier.** `tierHealth` counts steps along the wanderers' own ladder (Common, Rare, Unique, Legendary, Abomination, Absolute). So the Behemoth keeps "its own wanderer base" (640) at level 980, and the Titan keeps 3,328,000 with no special case.
- **The garrison keeps its own curve.** `garrison.js` read its soldiers' might off `TIER_LEVEL`/`TIER_MIGHT`. It gets those numbers as a fixed table, so moving Mythical to level 500 does not make soldiers stronger.
- **Rank EX** came in after the spec was written. Its board slay becomes "1 of the Abomination tier or above". Its trial (the Titan) stays.
- **A site whose biome is missing from the world** (say an ocean world with no canyon) falls back to any dry land, or any deep salt water for the Kraken, so every world still has twelve sites.
- **The Minotaur's site** may stand on canyon-country ground (`tile.land`), because the whole Canyon Lands biome is landform ground. Other land sites may not.
- **A guardian keeps to `TERRITORY_RADIUS` (25)**, the same circle and the same code path as a territory's creature. (The spec wrote 24, the radius when it was written.)
- **The Exploration start and the camp keep clear of the sites**, through `clearOfGreatCreatures`, so nobody wakes next to a level-500 guardian.

## File Structure

| File | Change | Responsibility |
|---|---|---|
| `src/game/mythics.js` | modify | ladder, grades, levels, stats, `TWELVE` table, `atOrAbove` |
| `src/game/progress.js` | modify | kill experience from `LEVEL_XP`, Abomination fallback |
| `src/game/quests.js` | modify | bounty, grade-floor hunts and slays, chains from Legendary III |
| `src/game/guild.js` | modify | rank asks and trials on the new ladder, slay words |
| `src/game/chains.js` | modify | Elder slay steps carry a grade |
| `src/game/guide.js` | modify | the slay guide honours a grade |
| `src/game/disasters.js` | modify | `KING_GOLD.abomination` |
| `src/game/giants.js` | modify | `TIER_WEIGHT.abomination` |
| `src/game/garrison.js` | modify | its own fixed curve |
| `src/game/territories.js` | modify | residents without the Twelve, rare Abominations, `twelve:` homes |
| `src/world/camp.js` | modify | export `landmarkNear` |
| `src/world/twelve.js` | create | plan the twelve sites and their cells |
| `src/world/worldgen.js` | modify | `setTwelve`, `twelveAt`, sites in `build` and `settledCell` |
| `src/world/objects.js` | modify | `seal_stone`, `standing_stone` |
| `src/game/twelve.js` | create | the `Twelve` class |
| `src/game/story.js` | modify | ending names the country; hands over to `Twelve` once done |
| `src/game/game.js` | modify | make, save, tick and dawn the Twelve; Use on a stone; protect the ground |
| `src/main.js` | modify | the stone's Use word |
| `src/render/homestead.js` | modify | seal stone models (3 looks × 12 colours), standing stone |
| `src/render/chunks.js` | modify | draw a seal stone by its look, with its glow |
| `src/ui/bigmap.js`, `minimap.js`, `compass.js` | modify | the Twelve's marks |
| `src/ui/journal.js`, `journal-facts.js` | modify | Seals tab, sections by level, where line, places line |
| `src/ui/creature-tip.js` | modify | graded tier names, Abomination colour, the Twelve's note |
| `tests/twelve.test.js` | create | the ladder, sites, guardians, seals, Hesper, saving |
| `tests/quests.test.js`, `territories.test.js`, `ui.test.js`, `story.test.js`, `guild.test.js` | modify | pinned numbers moved to the new ladder |
| `README.md` | modify | features list |

---

### Task 1: The tier ladder and the creatures' new stats

**Files:**
- Modify: `src/game/mythics.js`
- Test: `tests/twelve.test.js` (create), `tests/quests.test.js:162-200` (update)

**Interfaces:**
- Produces (all exported from `mythics.js`):
  - `TIERS = ['common','rare','unique','legendary','mythical','abomination','absolute']`; `TIER_NAMES.abomination = 'Abomination'`; `GREAT_TIERS` includes `'abomination'`.
  - `tierHealth(tier)`: `2 ** index` along `['common','rare','unique','legendary','abomination','absolute']`.
  - `GRADES = { legendary: [150, 200, 250], mythical: [500, 600, 700, 800, 900] }`; `gradeOf(tier, level) -> 0..5`; `tierName(kind, tier) -> 'Mythical III' | 'Unique' | ...`; `floorName(tier, grade) -> 'Legendary III'`; `atOrAbove(kind, tier, least, grade = 0) -> boolean`.
  - `tierOfLevel(level)`: Unique below 150, Legendary below 500, Mythical below 950, Abomination below 1000, Absolute from 1000.
  - `TIER_LEVEL.mythical = 500`, `TIER_LEVEL.abomination = 950`; `TIER_MIGHT.mythical` and `.abomination` read off `mightAt`.
  - `mightAt(level)` with a fifth mark `[1000, 2600, 250, 60000]`.
  - `LEVEL_XP`: kind -> kill experience, for every kind with a level of its own. `DENIZEN_XP` stays.
  - `TWELVE`: id -> `{ id, level, seal, holds, heard, text }`; `TWELVE_ORDER`: the twelve ids by level; `isTwelve(kind)`.
  - `WANDERER_OF.abomination === 'behemoth'`; `WANDERER_OF.mythical` is gone.
  - Every row of `MYTHICS` has `tier` from its level and `twelve: true` on the Twelve.

- [ ] **Step 1: Write the failing ladder test**

Create `tests/twelve.test.js`:

```js
import { describe, it, expect } from 'vitest';
import { TIERS, TWELVE, TWELVE_ORDER, MYTHICS, MYTHICS_OF, DENIZENS, WANDERERS, LORE, mightAt, gradeOf, tierName, atOrAbove, levelOf, tierOfLevel } from '../src/game/mythics.js';

const ROW_HP = { cockatrice: 34, megalodon: 100, griffin: 46, dragon: 110 };

describe('the tier ladder', () => {
  it('puts Abomination between Mythical and Absolute', () => {
    expect(TIERS).toEqual(['common', 'rare', 'unique', 'legendary', 'mythical', 'abomination', 'absolute']);
  });

  it('makes the Twelve Mythical at their levels and grades, one to each country', () => {
    const want = { griffin: [500, 1], kitsune: [530, 1], leshy: [560, 1], troll: [600, 2], sphinx: [650, 2], minotaur: [700, 3], cyclops: [750, 3], kraken: [800, 4], jotun: [850, 4], mammoth: [900, 5], cerberus: [920, 5], dragon: [940, 5] };
    expect(TWELVE_ORDER).toEqual(Object.keys(want));
    for (const [id, [level, grade]] of Object.entries(want)) {
      expect(MYTHICS[id].tier, id).toBe('mythical');
      expect(levelOf(id, 'mythical'), id).toBe(level);
      expect(gradeOf('mythical', level), id).toBe(grade);
      expect(MYTHICS[id].twelve).toBe(true);
      expect(TWELVE[id].seal).toMatch(/^Seal of /);
    }
    expect(tierName('minotaur', 'mythical')).toBe('Mythical III');
    const countries = TWELVE_ORDER.map((id) => MYTHICS[id].biome).sort();
    expect(countries).toEqual(Object.keys(MYTHICS_OF).sort());
  });

  it('declassifies the other 24 to Legendary I, II or III, weaker than before', () => {
    const old = { hp: 35, hit: 30 }; // the Mythical might they had
    const others = Object.keys(MYTHICS).filter((k) => !TWELVE[k]);
    expect(others.length).toBe(24);
    const grades = { 1: 0, 2: 0, 3: 0 };
    for (const k of others) {
      const spec = MYTHICS[k], level = levelOf(k, spec.tier);
      expect(spec.tier, k).toBe('legendary');
      expect([150, 200, 250]).toContain(level);
      grades[gradeOf('legendary', level)]++;
      expect(spec.might, k).toBeLessThan(old.hit);
    }
    expect(grades).toEqual({ 1: 8, 2: 8, 3: 8 });
    expect(tierName('cockatrice', 'legendary')).toBe('Legendary I');
    expect(MYTHICS.cockatrice.hp).toBe(3060);
    expect(MYTHICS.cockatrice.hp).toBeLessThan(ROW_HP.cockatrice * 10 * old.hp);
    expect(MYTHICS.megalodon.hp).toBeGreaterThan(22000);
    expect(MYTHICS.megalodon.hp).toBeLessThan(ROW_HP.megalodon * 10 * old.hp);
  });

  it('gives the Twelve health and blow by their level', () => {
    expect(MYTHICS.griffin.hp).toBe(59800);
    expect(MYTHICS.griffin.might * 3).toBe(240);
    expect(MYTHICS.dragon.hp).toBeGreaterThan(1.95e6);
    expect(MYTHICS.dragon.hp).toBeLessThan(2.05e6);
    expect(Math.round(MYTHICS.dragon.might * 5)).toBeGreaterThan(1080);
    expect(Math.round(MYTHICS.dragon.might * 5)).toBeLessThan(1100);
  });

  it('makes the Behemoth and the three strongest denizens Abominations, below the Titan', () => {
    expect([levelOf('cinderwyrm', 'abomination'), levelOf('stormgiant', 'abomination'), levelOf('archon', 'abomination'), levelOf('behemoth', 'abomination')]).toEqual([950, 960, 970, 980]);
    for (const k of ['cinderwyrm', 'stormgiant', 'archon']) expect(DENIZENS[k].tier).toBe('abomination');
    expect(WANDERERS.behemoth.tier).toBe('abomination');
    expect(WANDERERS.titan.hp).toBe(3328000);
    expect(WANDERERS.titan.might * 7).toBe(1750);
    expect(WANDERERS.behemoth.hp).toBeLessThan(WANDERERS.titan.hp);
    expect(WANDERERS.behemoth.might * 5.5).toBeLessThan(1750);
    // the four Mythical denizens below 500 are Legendary III now
    for (const k of ['sunscarab', 'rimewyrm', 'gravedrake', 'mesacolossus']) expect(DENIZENS[k].tier).toBe('legendary');
    expect(tierOfLevel(149)).toBe('unique');
    expect(tierOfLevel(499)).toBe('legendary');
    expect(tierOfLevel(949)).toBe('mythical');
    expect(tierOfLevel(999)).toBe('abomination');
    expect(tierOfLevel(1000)).toBe('absolute');
  });

  it('carries the might curve on to 1000, unchanged up to 500', () => {
    expect(mightAt(500)).toMatchObject({ hp: expect.closeTo(130, 6), hit: expect.closeTo(80, 6), xp: expect.closeTo(25000, 3) });
    expect(mightAt(1000)).toMatchObject({ hp: expect.closeTo(2600, 6), hit: expect.closeTo(250, 6), xp: expect.closeTo(60000, 3) });
    let last = 0;
    for (let level = 60; level <= 1000; level += 10) {
      const m = mightAt(level).hp;
      expect(m).toBeGreaterThan(last);
      last = m;
    }
  });

  it('compares a creature with a floor of tier and grade', () => {
    expect(atOrAbove('megalodon', 'legendary', 'legendary', 3)).toBe(true);
    expect(atOrAbove('roc', 'legendary', 'legendary', 3)).toBe(false);
    expect(atOrAbove('griffin', 'mythical', 'legendary', 3)).toBe(true);
    expect(atOrAbove('behemoth', 'abomination', 'mythical')).toBe(true);
    expect(atOrAbove('glasswalker', 'unique', 'legendary')).toBe(false);
  });

  it('has a seal and a few lines for each of the Twelve', () => {
    for (const id of TWELVE_ORDER) {
      expect(TWELVE[id].heard.length, id).toBeGreaterThan(20);
      expect(TWELVE[id].text.length, id).toBeGreaterThan(20);
      expect(LORE[id].name).toBeTruthy();
    }
    expect(new Set(TWELVE_ORDER.map((id) => TWELVE[id].seal)).size).toBe(12);
  });
});
```

- [ ] **Step 2: Run it and see it fail**

Run (PowerShell): `npx vitest run tests/twelve.test.js`
Expected: FAIL (`TWELVE` is undefined; `TIERS` lacks `abomination`).

- [ ] **Step 3: Re-lay the ladder in `mythics.js`**

1. Replace the tier block (lines 97-103) with:

```js
// Every creature has a tier. Above Unique a creature's tier follows from its level (see tierOfLevel),
// and Legendary and Mythical are split into grades by level too (see GRADES).
export const TIERS = ['common', 'rare', 'unique', 'legendary', 'mythical', 'abomination', 'absolute'];
export const TIER_NAMES = { common: 'Common', rare: 'Rare', unique: 'Unique', legendary: 'Legendary', mythical: 'Mythical', abomination: 'Abomination', absolute: 'Absolute' };
// The wanderers' base health doubles from one to the next. There is no Mythical wanderer: that tier
// belongs to the Twelve.
const WANDER_TIERS = TIERS.filter((t) => t !== 'mythical');
export const tierHealth = (tier) => 2 ** WANDER_TIERS.indexOf(tier);
// The great tiers: creatures that keep territories of their own and come out only for hunts and disasters.
export const GREAT_TIERS = ['legendary', 'mythical', 'abomination', 'absolute'];
export const isGreat = (tier) => GREAT_TIERS.includes(tier);
// The levels each grade starts at: Legendary I to III, Mythical I to V.
export const GRADES = { legendary: [150, 200, 250], mythical: [500, 600, 700, 800, 900] };
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
// A creature's grade within its tier (1 up), or 0 for a tier without grades.
export function gradeOf(tier, level) {
  const starts = GRADES[tier];
  if (!starts) return 0;
  let g = 1;
  while (g < starts.length && level >= starts[g]) g++;
  return g;
}
export const floorName = (tier, grade = 0) => (grade ? `${TIER_NAMES[tier]} ${ROMAN[grade - 1]}` : TIER_NAMES[tier]);
```

2. Move `MARKS` and `mightAt` (now lines 234-241) up, to just below that block, and add the fifth mark:

```js
const MARKS = [[60, 1.5, 5, 400], [150, 9, 14, 4000], [300, 35, 30, 12000], [500, 130, 80, 25000], [1000, 2600, 250, 60000]];
```

Fix the comment above `mightAt` so it ends "...the mythical ones at 300, the Behemoth at 500 and the Titan at 1000."

3. Replace `TIER_LEVEL`, `TIER_MIGHT`, `KIND_MIGHT`, `mightOf` and `levelOf` with:

```js
export const TIER_LEVEL = { common: 1, rare: 10, unique: 60, legendary: 150, mythical: 500, abomination: 950, absolute: 1000 };
const at = (level) => {
  const m = mightAt(level);
  return { hp: m.hp, hit: Math.round(m.hit * 10) / 10 };
};
export const TIER_MIGHT = { common: { hp: 1, hit: 1 }, rare: { hp: 1, hit: 1 }, unique: { hp: 5, hit: 5 }, legendary: { hp: 16, hit: 14 }, mythical: at(500), abomination: at(950), absolute: { hp: 2600, hit: 250 } };
// kind -> { level, hp, hit }: every creature with a level of its own (the country creatures, the
// denizens and the Behemoth) has the might of that level
const KIND_MIGHT = {};
const setLevel = (kind, level) => { KIND_MIGHT[kind] = { level, ...at(level) }; };
setLevel('behemoth', 980);
export const mightOf = (kind, tier) => KIND_MIGHT[kind] ?? TIER_MIGHT[tier] ?? TIER_MIGHT.common;
export const levelOf = (kind, tier) => KIND_MIGHT[kind]?.level ?? TIER_LEVEL[tier] ?? 1;
// A creature's tier with its grade, as the hover tip and the journal show it: "Mythical III".
export const tierName = (kind, tier) => floorName(tier, gradeOf(tier, levelOf(kind, tier)));
// Is this creature at or above a floor: a tier, and within it a grade?
export function atOrAbove(kind, tier, least, grade = 0) {
  const a = TIERS.indexOf(tier), b = TIERS.indexOf(least);
  if (a !== b) return a > b;
  return !grade || gradeOf(tier, levelOf(kind, tier)) >= grade;
}
export const tierOfLevel = (level) => (level < 150 ? 'unique' : level < 500 ? 'legendary' : level < 950 ? 'mythical' : level < 1000 ? 'abomination' : 'absolute');
```

Delete the old `tierOfLevel` (line 226) and the old `KIND_MIGHT` loop for denizens (lines 246-249): replace it with `for (const [id, , , level] of DENIZEN_ROWS) setLevel(id, level);`.

4. Update `MYTHIC_HEALTH`'s comment and the country rows. Add a level table under `ROWS`:

```js
// Each country creature's level. One to each country is of the Twelve, the greatest of their kind,
// each a step above the last; the other 24 are Legendary, in eights by the health in their row.
const LEVELS = {
  griffin: 500, kitsune: 530, leshy: 560, troll: 600, sphinx: 650, minotaur: 700, cyclops: 750, kraken: 800, jotun: 850, mammoth: 900, cerberus: 920, dragon: 940,
  cockatrice: 150, icewraith: 150, barghest: 150, banshee: 150, peryton: 150, werewolf: 150, manticore: 150, dunescorpion: 150,
  phoenix: 200, bloomwyrm: 200, wendigo: 200, amarok: 200, basilisk: 200, thunderbird: 200, roc: 200, icedrake: 200,
  wyvern: 250, direbear: 250, chimera: 250, yeti: 250, ifrit: 250, sandworm: 250, leviathan: 250, megalodon: 250,
};
for (const [id] of ROWS) setLevel(id, LEVELS[id]);
```

Change the `MYTHICS` builder to:

```js
export const MYTHICS = Object.fromEntries(ROWS.map(([id, name, biome, hp, speed, damage, size, weak, resist, tint, flags]) => [id, {
  hp: Math.round(hp * MYTHIC_HEALTH * KIND_MIGHT[id].hp), might: KIND_MIGHT[id].hit, speed, damage, size: size * MYTHIC_SIZE, tint, weak, resist, mythic: true, tier: tierOfLevel(LEVELS[id]), biome,
  ...(TWELVE[id] ? { twelve: true } : {}), ...(flags.includes('sea') ? { sea: true } : {}), ...(flags.includes('ranged') ? { ranged: true } : {}),
}]));
```

`MYTHIC_HEALTH`'s comment becomes: "The country creatures are drawn three times the size their row gives, and their health is ten times the row's, times the might of their level."

5. Add the Twelve table above `MYTHICS` (after `LEVELS`):

```js
// The Twelve, by level: each guards one of the seals that bind the Unmade Titan, and each seal holds
// back one part of what the Titan was meant to be. A row is [id, seal, what it holds, what Hesper
// says when told it is taken, what the journal says of it].
const TWELVE_ROWS = [
  ['griffin', 'Seal of Sight', 'its eyes', 'The Seal of Sight. The Titan was made to see everything at once. While that seal holds, it sleeps blind.', 'Holds back the Titan\'s eyes. The Griffin nested over it so that nothing could look down on the Titan, and the Titan could look at nothing.'],
  ['kitsune', 'Seal of Guile', 'its cunning', 'Guile. The Titan was meant to be cleverer than its makers. The fox kept that cleverness, and it shows.', 'Holds back the Titan\'s cunning. The Kitsune kept the cleverness meant for it, which explains a good deal about the Kitsune.'],
  ['leshy', 'Seal of Roots', 'it cannot walk', 'Roots. While that seal held, the Titan could not take a single step. Keep it close.', 'Holds the Titan where it lies. The Leshy grew around this seal, and the roots go down a long way.'],
  ['troll', 'Seal of Hunger', 'its appetite', "Hunger. The Titan was made hungry, and the Troll has been paying that hunger off one traveller at a time. Now you know why it charged rent.", 'Holds back the Titan\'s appetite. The Troll took the hunger as its own and fed it on travellers, as rent.'],
  ['sphinx', 'Seal of Silence', 'its voice', "Silence. The Titan was given a voice to command with. The Sphinx stopped asking riddles the day it took that seal: the only answer it ever heard was the Titan's.", 'Holds back the Titan\'s voice. This is why the Sphinx stopped asking riddles: every question it asked, the Titan answered.'],
  ['minotaur', 'Seal of Ways', 'it cannot find a way out', 'Ways. The Titan sleeps in a maze it cannot find the end of. The Minotaur knew every turn of it.', 'Holds the Titan lost. While it holds there is no way out of where the Titan lies, and the Minotaur saw to it.'],
  ['cyclops', 'Seal of Strength', 'its might', 'Strength. Most of the Titan\'s might is in that seal. The Cyclops carried it for an age and never once used it.', 'Holds back the Titan\'s might. The Cyclops was strong before it took this seal, and stronger after.'],
  ['kraken', 'Seal of the Depths', 'where it was sunk', 'The Depths. The Titan was sunk before it was bound, and that seal remembers how far down. Hold on to it.', 'Holds the Titan under. It was sunk before it was sealed, and the Kraken kept the weight.'],
  ['jotun', 'Seal of Stillness', 'ice holds it still', 'Stillness. The first winter froze the Titan where it lay. The Jotun is what is left of that winter.', 'Holds the Titan still. The ice of the first winter is in this seal, and the Jotun was born of the same ice.'],
  ['mammoth', 'Seal of Memory', 'it does not remember what it was', 'Memory. The Titan does not remember what it was meant to be. The old mammoth remembered for it, and grieved.', 'Holds back the Titan\'s memory. The Elder mammoth remembers what the Titan was meant to be, so that the Titan cannot.'],
  ['cerberus', 'Seal of the Gate', 'the way back up', 'The Gate. The way up from where the Titan lies. The hound guarded it from below; now it is shut from above, by you.', 'Holds the way back up. Cerberus guarded the gate the Titan would have to climb through.'],
  ['dragon', 'Seal of the Heart', 'its burning heart', 'The Heart. The fire the Titan was lit with. Every other creature fears the dragon because the dragon kept this.', 'Holds the Titan\'s burning heart. The dragon has slept on it since the beginning, which is why it is never cold.'],
];
export const TWELVE = Object.fromEntries(TWELVE_ROWS.map(([id, seal, holds, heard, text]) => [id, { id, level: LEVELS[id], seal, holds, heard, text }]));
export const TWELVE_ORDER = TWELVE_ROWS.map((r) => r[0]);
export const isTwelve = (kind) => !!TWELVE[kind];
```

6. Wanderers: change the Behemoth's row tier from `'mythical'` to `'abomination'`. The `WANDERERS` builder is unchanged: `tierHealth('abomination')` is 16, the base it had. Update the comment above `WANDER_ROWS`: "Health is WANDERER_HEALTH doubled for every step along the wanderers' ladder (see tierHealth), times the might of its level." Fix the comment above `WANDER_ODDS` (the greater three keep territories).

7. Denizens: in `DENIZEN_ROWS` change the levels of `cinderwyrm` (440 → 950), `stormgiant` (470 → 960) and `archon` (500 → 970), and move those three rows under a new comment `// ---- Abomination: they keep territories, but take one only now and then ----`. Rename the `// ---- Mythical ...` heading over the remaining four to `// ---- Legendary III: they keep territories ----`. Update the block comment: "twenty creatures of the countries, from level 50 to level 970".

8. Kill experience: below `DENIZEN_XP`, add:

```js
// what bringing down any creature with a level of its own is worth (see killXp in progress.js)
export const LEVEL_XP = Object.fromEntries(Object.entries(KIND_MIGHT).map(([k, m]) => [k, Math.round(mightAt(m.level).xp / 10) * 10]));
```

`TWELVE` is used inside the `MYTHICS` builder, so `TWELVE_ROWS`/`TWELVE` must come before `MYTHICS` in the file. `LEVELS` must come before both.

- [ ] **Step 4: Run the new tests**

Run: `npx vitest run tests/twelve.test.js`
Expected: PASS.

- [ ] **Step 5: Move the old pinned test to the new ladder**

In `tests/quests.test.js`, the test `has six tiers, each twice as hard as the last, and one wanderer to each` becomes:

```js
  it('has seven tiers, a wanderer to each but Mythical, each twice as hard as the last', async () => {
    const { TIERS, tierHealth, WANDERER_OF, WANDERER_HEALTH, WANDERERS, LORE, MYTHICS, MYTHIC_HEALTH, MYTHIC_SIZE, mightOf } = await import('../src/game/mythics.js');
    const { ENEMY_KINDS } = await import('../src/game/game.js');
    const { ENEMY_RIGS } = await import('../src/render/creatures.js');
    expect(TIERS).toEqual(['common', 'rare', 'unique', 'legendary', 'mythical', 'abomination', 'absolute']);
    const ladder = TIERS.filter((t) => t !== 'mythical');
    expect(ladder.map(tierHealth)).toEqual([1, 2, 4, 8, 16, 32]);
    expect(WANDERER_OF.mythical).toBeUndefined();
    let last = 0;
    for (const tier of ladder) {
      const kind = WANDERER_OF[tier], spec = ENEMY_KINDS[kind];
      expect(spec, tier).toBeTruthy();
      expect(spec.tier).toBe(tier);
      const might = mightOf(kind, tier).hp;
      expect(spec.hp).toBe(WANDERER_HEALTH * tierHealth(tier) * might);
      if (last) expect(spec.hp / might).toBe(last * 2);
      last = spec.hp / might;
      expect(spec.wanderer).toBe(true);
      expect(spec.weak && spec.resist && spec.weak !== spec.resist).toBeTruthy();
      expect(LORE[kind].name && LORE[kind].strong && LORE[kind].text && LORE[kind].where).toBeTruthy();
      expect(ENEMY_RIGS[kind].parts.length).toBeGreaterThan(1);
    }
    expect(Object.keys(WANDERERS).length).toBe(6);
    const sizes = ladder.map((tier) => ENEMY_KINDS[WANDERER_OF[tier]].size);
    expect([...sizes].sort((a, b) => a - b)).toEqual(sizes);
    for (const [kind, spec] of Object.entries(ENEMY_KINDS)) expect(TIERS.includes(spec.tier), kind).toBe(true);
    // the country creatures: ten times the health and three times the size they were made with,
    // and then the might of their level on top
    expect(MYTHIC_HEALTH).toBe(10);
    expect(MYTHIC_SIZE).toBe(3);
    expect(ENEMY_KINDS.griffin.hp).toBe(Math.round(460 * mightOf('griffin', 'mythical').hp));
    expect(ENEMY_KINDS.griffin.size).toBeCloseTo(4.8);
    expect(ENEMY_KINDS.dragon.hp).toBe(Math.round(1100 * mightOf('dragon', 'mythical').hp));
    expect(ENEMY_KINDS.dragon.might).toBe(mightOf('dragon', 'mythical').hit);
    expect(Object.values(MYTHICS).filter((s) => s.tier === 'mythical').length).toBe(12);
  });
```

- [ ] **Step 6: Run the suites that read the ladder**

Run: `npx vitest run tests/twelve.test.js tests/quests.test.js tests/territories.test.js tests/homestead.test.js`
Expected: `twelve` and `quests` pass. Any failure in `territories`/`homestead` that only pins the old Mythical numbers or the old tier list is fixed in Task 2 or Task 3. Note which tests fail.

- [ ] **Step 7: Commit**

```bash
git add src/game/mythics.js tests/twelve.test.js tests/quests.test.js
git commit -m "The tier ladder: graded Legendary and Mythical, Abomination, the Twelve at their levels"
```

---

### Task 2: Every table keyed by tier knows Abomination

**Files:**
- Modify: `src/game/progress.js:32-34`, `src/game/quests.js:50`, `src/game/disasters.js:44`, `src/game/territories.js:15`, `src/game/giants.js:31`, `src/game/garrison.js:21-22`, `src/ui/creature-tip.js:35-45,230-242`, `src/ui/journal-facts.js:93-111`, `src/ui/journal.js:184`
- Test: `tests/twelve.test.js` (append), `tests/ui.test.js:866-892` (update)

**Interfaces:**
- Consumes: `LEVEL_XP`, `tierName`, `TIERS` from Task 1.
- Produces: `killXp(kind, tier)` reads `LEVEL_XP` first; `KILL_XP.abomination = 40000`; `BOUNTY.abomination = [450, 15000]`; `KING_GOLD.abomination = 5`; `RETURN_DAYS.abomination = 15`; garrison `mightAt` is unchanged for every level.

- [ ] **Step 1: Write the failing tests**

Append to `tests/twelve.test.js`:

```js
import { killXp, KILL_XP } from '../src/game/progress.js';
import { BOUNTY } from '../src/game/quests.js';
import { KING_GOLD } from '../src/game/disasters.js';
import { RETURN_DAYS } from '../src/game/territories.js';
import { mightAt as soldierMight } from '../src/game/garrison.js';

describe('the tables keyed by tier', () => {
  it('know the Abomination tier', () => {
    expect(KILL_XP.abomination).toBe(40000);
    expect(BOUNTY.abomination).toEqual([450, 15000]);
    expect(KING_GOLD.abomination).toBe(5);
    expect(RETURN_DAYS.abomination).toBe(15);
  });

  it('pays the experience of a creature\'s level for the country creatures', () => {
    expect(killXp('griffin', 'mythical')).toBe(25000);
    expect(killXp('cockatrice', 'legendary')).toBe(4000);
    expect(killXp('titan', 'absolute')).toBe(60000);
    expect(killXp('behemoth', 'abomination')).toBeGreaterThan(55000);
  });

  it('leaves the garrison as strong as it was', () => {
    expect(soldierMight(300)).toEqual({ hp: 35, hit: 30 });
    expect(soldierMight(150)).toEqual({ hp: 16, hit: 14 });
  });
});
```

- [ ] **Step 2: Run and see them fail**

Run: `npx vitest run tests/twelve.test.js`
Expected: FAIL on `KILL_XP.abomination` and the others.

- [ ] **Step 3: Fill the tables**

- `progress.js`: import `LEVEL_XP` instead of `DENIZEN_XP`. Then:
  ```js
  export const KILL_XP = { common: 8, rare: 30, unique: 400, legendary: 4000, mythical: 25000, abomination: 40000, absolute: 60000 };
  export const killXp = (kind, tier) => LEVEL_XP[kind] ?? KILL_XP[tier] ?? KILL_XP.common;
  ```
  Delete `KILL_XP_OF`.
- `quests.js:50`: `BOUNTY` gains `abomination: [450, 15000],` between mythical and absolute.
- `disasters.js:44`: `KING_GOLD` gains `abomination: 5,`.
- `territories.js:15`: `RETURN_DAYS = { legendary: 5, mythical: 10, abomination: 15, absolute: 20 }`.
- `giants.js:31`: `TIER_WEIGHT` gains `abomination: 0.95,`.
- `garrison.js:21-22`: replace the derived curve with its own:
  ```js
  // A level is worth what a creature of that level was worth when soldiers were first matched to
  // the creatures, between these marks in a line: [level, hp, hit].
  const CURVE = [[1, 1, 1], [10, 1, 1], [60, 5, 5], [150, 16, 14], [300, 35, 30], [1000, 2600, 250]];
  ```
  and drop the `TIERS, TIER_LEVEL, TIER_MIGHT` import.
- `creature-tip.js`: add `abomination: '#9b3ad8',` to the tier colours. In the `kind` line, replace `${TIER_NAMES[tier] ?? 'Hostile'}` with `${tierName(enemy.kind, tier)}`, and use the same for the badge text when the tier is great. Import `tierName`.
- `journal-facts.js` `creatureSections`: drop the Mythical special order (the `country` lines). Every tier now sorts by level only. Update its comment: "Within a tier creatures go by level, and those of a level keep the order of the game's table."
- `journal.js:184`: the tier line reads `${tierName(kind, spec.tier)} · Lv ${levelOf(kind, spec.tier)}`. Import `tierName`.

- [ ] **Step 4: Update the journal sections test**

In `tests/ui.test.js`, test `has one section to each tier, Common to Absolute, with every creature in its own`: replace the two lines that pin the Mythical order:

```js
    const mythical = sections.find((s) => s.tier === 'mythical').kinds;
    expect(mythical).toEqual(['griffin', 'kitsune', 'leshy', 'troll', 'sphinx', 'minotaur', 'cyclops', 'kraken', 'jotun', 'mammoth', 'cerberus', 'dragon']);
    expect(sections.find((s) => s.tier === 'abomination').kinds).toEqual(['cinderwyrm', 'stormgiant', 'archon', 'behemoth']);
```

Remove `MYTHICS_OF` from that test's import if it is now unused. Leave the `legendary[0] === 'hydra'` expectation: the Hydra and the eight Legendary I country creatures are all level 150, and the Hydra comes first in the game's table (`ENEMY_KINDS` holds the mythics before the wanderers, so check this; if the Cockatrice comes first, the expectation becomes `expect(levelOf(legendary[0], 'legendary')).toBe(150)`).

- [ ] **Step 5: Run the suites**

Run: `npx vitest run tests/twelve.test.js tests/ui.test.js tests/garrison.test.js tests/giants-tremor.test.js tests/quests.test.js`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/game/progress.js src/game/quests.js src/game/disasters.js src/game/territories.js src/game/giants.js src/game/garrison.js src/ui/creature-tip.js src/ui/journal-facts.js src/ui/journal.js tests/twelve.test.js tests/ui.test.js
git commit -m "Every tier table knows Abomination; graded tier names in the journal and the hover tip"
```

---

### Task 3: Territories without the Twelve, and rare Abominations

**Files:**
- Modify: `src/game/territories.js:17-30,82-86,138-146`
- Test: `tests/twelve.test.js` (append), `tests/territories.test.js` (update any line that expects a Mythical resident)

**Interfaces:**
- Consumes: `TWELVE`, `isTwelve`, `WANDERER_OF.abomination`.
- Produces: `Territories.byKey('twelve:<id>')` returns `game.twelve.site(key)`. `Territories.gone(e)` with a `twelve:` home calls `game.twelve.gone(e)`. (`Twelve` is built in Task 5; until then both return null or do nothing.)

- [ ] **Step 1: Write the failing test**

Append to `tests/twelve.test.js`:

```js
import { Worldgen } from '../src/world/worldgen.js';
import { territoryIn } from '../src/game/territories.js';

describe('territories after the Twelve', () => {
  it('never hold one of the Twelve, and hold an Abomination denizen only rarely', { timeout: 30000 }, () => {
    const gen = new Worldgen(7, 'continents');
    let all = 0, abom = 0;
    for (let cz = -14; cz <= 14; cz++) {
      for (let cx = -14; cx <= 14; cx++) {
        const t = territoryIn(gen, cx, cz);
        if (!t) continue;
        all++;
        expect(TWELVE[t.kind], t.kind).toBeUndefined();
        if (['cinderwyrm', 'stormgiant', 'archon'].includes(t.kind)) abom++;
      }
    }
    expect(all).toBeGreaterThan(200);
    expect(abom / all).toBeLessThan(0.05);
  });
});
```

- [ ] **Step 2: Run and see it fail**

Run: `npx vitest run tests/twelve.test.js -t "territories after"`
Expected: FAIL, some territory holds a Twelve kind.

- [ ] **Step 3: Change the residents**

In `territories.js`:

```js
const GREAT = { ...MYTHICS, ...WANDERERS, ...DENIZENS };
const ABOMINATION_CHANCE = 0.05; // a country's Abomination takes one of its territories this rarely
// the creatures of a country that keep territories in it: its great creatures but the Twelve, who
// keep sites of their own; its Abominations apart
const keepers = (biome) => [...(MYTHICS_OF[biome] ?? []), ...(DENIZENS_OF[biome] ?? [])]
  .filter((k) => isGreat(GREAT[k].tier) && !isTwelve(k));
const ordinary = (biome) => keepers(biome).filter((k) => GREAT[k].tier !== 'abomination');
const abominations = (biome) => keepers(biome).filter((k) => GREAT[k].tier === 'abomination');

// Which creature lives at a site: an ocean one at sea; on land now and then a great wanderer, now and
// then the country's Abomination, and otherwise one of the others of that country. roll, which and
// rare: three hashed numbers for the site.
function resident(sea, biome, roll, which, rare) {
  const from = (list) => (list.length ? list[(which * list.length) | 0] : null);
  if (sea) return from(ordinary('ocean'));
  if (roll < 0.01) return WANDERER_OF.absolute;
  if (roll < 0.05) return WANDERER_OF.abomination;
  if (roll < 0.15) return WANDERER_OF.legendary;
  const land = (list) => list.filter((k) => !GREAT[k].sea);
  if (rare < ABOMINATION_CHANCE && land(abominations(biome)).length) return from(land(abominations(biome)));
  return from(land(ordinary(biome)));
}
```

and in `territoryIn` pass a third hash: `resident(sea, t.biome, hash2(x, z, seed + 504), hash2(z, x, seed + 505), hash2(x + z, x - z, seed + 506))`. Import `isTwelve` from `mythics.js`. Update the file's top comment: "...The great denizens of a country share its territories with its two Legendary country creatures; the Twelve keep sites of their own (twelve.js), and a country's Abominations take a territory only now and then."

Hand `twelve:` homes over:

```js
  byKey(key) {
    if (key?.startsWith('twelve:')) return this.game.twelve?.site(key) ?? null; // a guardian's site
    const [cx, cz] = key.split(',').map(Number);
    return Number.isInteger(cx) && Number.isInteger(cz) ? this.at(cx, cz) : null;
  }
```

```js
  gone(e) {
    if (e.home?.startsWith('twelve:')) return void this.game.twelve?.gone(e);
    const t = this.byKey(e.home);
    ...
```

- [ ] **Step 4: Run the territory suites**

Run: `npx vitest run tests/twelve.test.js tests/territories.test.js tests/breakout.test.js tests/homestead.test.js`
Expected: PASS. If `territories.test.js` asserts `list.some((t) => !t.sea && ENEMY_KINDS[t.kind].mythic)`, it still holds (the Legendary country creatures keep the `mythic` flag). Fix any test that expected a `mythical`-tier resident to expect `legendary`.

- [ ] **Step 5: Commit**

```bash
git add src/game/territories.js tests/twelve.test.js tests/territories.test.js
git commit -m "Territories: no Twelve on the grid, Abominations rare, guardian homes handed to the Twelve"
```

---

### Task 4: The Twelve's sites in the world

**Files:**
- Create: `src/world/twelve.js`
- Modify: `src/world/camp.js:64` (export `landmarkNear`), `src/world/worldgen.js:52,190-203,233-243,355-362`, `src/world/objects.js:56`
- Test: `tests/twelve.test.js` (append)

**Interfaces:**
- Consumes: `TWELVE_ORDER`, `MYTHICS` (biome, `sea`).
- Produces:
  - `SITE_RADIUS = 4`, `SEA_RADIUS = 3`, `TWELVE_CLEAR = { settlements: 80, landmarks: 30, camp: 200, territories: 100, sites: 200 }`, `FIRST_FAR = 300`, `STEP_FAR = 150`.
  - `planSites(gen, camp, clear) -> Map<id, site>`; `sitesFor(gen, camp, clear, saved) -> Map<id, site>` (cached; rebuilt with no search from `saved` = `{ id: { x, z } }`).
  - site: `{ id, kind: 'twelve', name, x, z, h, sea, radius, cells }`, with `x, z` integer tiles and the stone at `(x, z)`.
  - `gen.setTwelve(sites)`, `gen.twelve` (the Map or null), `gen.twelveAt(x, z) -> site | null`.
  - Objects `seal_stone` (`{ t, placed, fixed, guardian: id }`) and `standing_stone`.

- [ ] **Step 1: Write the failing tests**

Append to `tests/twelve.test.js`:

```js
import { planSites, sitesFor, SITE_RADIUS, SEA_RADIUS, TWELVE_CLEAR, FIRST_FAR } from '../src/world/twelve.js';
import { planCamp } from '../src/world/camp.js';

const sitesOf = (seed) => {
  const gen = new Worldgen(seed, 'continents'), camp = planCamp(gen);
  gen.setCamp(camp);
  return { gen, camp, sites: planSites(gen, camp) };
};

describe("the Twelve's sites", () => {
  it('are planned the same for the same seed', { timeout: 60000 }, () => {
    const a = sitesOf(1).sites, b = sitesOf(1).sites;
    expect([...a.values()].map((s) => [s.x, s.z])).toEqual([...b.values()].map((s) => [s.x, s.z]));
    expect([...a.keys()]).toEqual(TWELVE_ORDER);
  });

  it('stand in their own countries, apart, and clear of the camp and settlements', { timeout: 60000 }, () => {
    const { gen, camp, sites } = sitesOf(1);
    const list = [...sites.values()];
    for (const s of list) {
      const t = gen.natural(s.x, s.z), biome = MYTHICS[s.id].biome;
      if (s.sea) {
        expect(t.water && t.salt && t.bed <= -6, s.id).toBe(true);
      } else expect(t.biome, s.id).toBe(biome);
      expect(Math.hypot(s.x - camp.x, s.z - camp.z), s.id).toBeGreaterThanOrEqual(TWELVE_CLEAR.camp);
      expect(gen.settlementsNear(s.x, s.z, TWELVE_CLEAR.settlements), s.id).toEqual([]);
      for (const o of list) if (o !== s) expect(Math.hypot(s.x - o.x, s.z - o.z)).toBeGreaterThanOrEqual(TWELVE_CLEAR.sites);
    }
    const griffin = sites.get('griffin');
    expect(Math.hypot(griffin.x - camp.x, griffin.z - camp.z)).toBeGreaterThanOrEqual(FIRST_FAR);
  });

  it('lay out a seal stone on level, settled ground with a standing stone at each corner', { timeout: 60000 }, () => {
    const { gen, sites } = sitesOf(1);
    gen.setTwelve(sites);
    const s = sites.get('griffin'), r = SITE_RADIUS;
    expect(gen.object(s.x, s.z)).toMatchObject({ t: 'seal_stone', fixed: true, guardian: 'griffin' });
    for (const [dx, dz] of [[-r, -r], [r, -r], [-r, r], [r, r]]) expect(gen.object(s.x + dx, s.z + dz)).toMatchObject({ t: 'standing_stone', fixed: true });
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        const t = gen.tile(s.x + dx, s.z + dz);
        expect(t.settled).toBe(true);
        expect(t.h).toBe(s.h);
        expect(gen.twelveAt(s.x + dx, s.z + dz)).toBe(s);
      }
    }
    expect(gen.twelveAt(s.x + r + 1, s.z)).toBe(null);
    const k = sites.get('kraken');
    expect(k.sea).toBe(true);
    expect(k.radius).toBe(SEA_RADIUS);
    expect(gen.tile(k.x, k.z).water).toBe(false);
    expect(gen.object(k.x, k.z)).toMatchObject({ t: 'seal_stone', guardian: 'kraken' });
  });

  it('are rebuilt where a save put them, with no search', { timeout: 60000 }, () => {
    const { gen, camp, sites } = sitesOf(1);
    const saved = Object.fromEntries([...sites].map(([id, s]) => [id, { x: s.x + 1, z: s.z }]));
    const again = sitesFor(gen, camp, () => true, saved);
    for (const id of TWELVE_ORDER) expect([again.get(id).x, again.get(id).z]).toEqual([sites.get(id).x + 1, sites.get(id).z]);
  });
});
```

- [ ] **Step 2: Run and see them fail**

Run: `npx vitest run tests/twelve.test.js -t "sites"`
Expected: FAIL (cannot find `../src/world/twelve.js`).

- [ ] **Step 3: Export `landmarkNear` from `camp.js`**

`camp.js:64`: `function landmarkNear(` becomes `export function landmarkNear(`.

- [ ] **Step 4: Write `src/world/twelve.js`**

```js
import { hash2 } from '../core/noise.js';
import { TWELVE, TWELVE_ORDER, MYTHICS } from '../game/mythics.js';
import { landmarkNear } from './camp.js';

// The Twelve's sites: one to each, where it guards its seal. Planned from the seed when the world is
// made (or first loaded, for a world from before this), graded outward from Hesper's camp so that the
// gentlest lies nearest, then kept in the save so they never move. A site is laid out like the camp
// (cells of { obj, floor, roof, up } keyed "dx,dz" from the stone).
export const SITE_RADIUS = 4; // on land: nine by nine tiles round the stone, levelled
export const SEA_RADIUS = 3; // at sea: a ring of old stone seven by seven, just above the waves
export const TWELVE_CLEAR = { settlements: 80, landmarks: 30, camp: 200, territories: 100, sites: 200 };
export const FIRST_FAR = 300, STEP_FAR = 150; // the gentlest is searched from this far from the camp, each next this much further
const HARSH = { snow: 'frost', winter: 'frost', volcano: 'heat', ash: 'heat' }; // countries searched inside their region
const RING = 40, RINGS = 60, REGION_TRIES = 1500;

const fixed = (t, extra = {}) => ({ t, placed: true, fixed: true, ...extra });

// Dry ground roughly level for `r` tiles round (x, z): its height to half a block, or null.
function flat(gen, x, z, r = SITE_RADIUS) {
  const here = gen.natural(x, z);
  for (const [dx, dz] of [[-r, -r], [r, -r], [-r, r], [r, r], [0, -r], [0, r], [-r, 0], [r, 0]]) {
    const t = gen.natural(x + dx, z + dz);
    if (t.water || t.lava || t.ice || Math.abs(t.h - here.h) > 1) return null;
  }
  return Math.max(0, Math.round(here.h * 2) / 2);
}

// Land a guardian can keep: its own country (any dry land, `anywhere`), open to the sky. Canyon
// country is all landform ground, so only there may a site stand on it.
function landFits(gen, biome, x, z, anywhere) {
  const t = gen.natural(x, z);
  if (t.water || t.lava || t.ice || t.shore || t.slabs || t.path || t.cave) return false;
  if (t.land && biome !== 'canyon') return false;
  return anywhere ? !t.land : t.biome === biome;
}

// Deep salt water, not boiling, with no land within twelve tiles.
function seaFits(gen, x, z) {
  const t = gen.natural(x, z);
  if (!t.water || !t.salt || t.boiling || t.bed > -6) return false;
  for (let dz = -12; dz <= 12; dz += 3) for (let dx = -12; dx <= 12; dx += 3) if (!gen.natural(x + dx, z + dz).water) return false;
  return true;
}

// The site of one guardian with its stone at (x, z).
function makeSite(gen, id, x, z) {
  const sea = !!MYTHICS[id].sea, r = sea ? SEA_RADIUS : SITE_RADIUS, cells = new Map();
  const put = (dx, dz, obj, floor = null) => cells.set(dx + ',' + dz, { obj, floor, roof: null, up: null });
  if (sea) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) put(dx, dz, null, 'stone_floor');
  put(0, 0, fixed('seal_stone', { guardian: id }), sea ? 'stone_floor' : null);
  if (!sea) for (const [dx, dz] of [[-r, -r], [r, -r], [-r, r], [r, r]]) put(dx, dz, fixed('standing_stone'));
  const h = sea ? 0 : flat(gen, x, z) ?? Math.max(0, Math.round(gen.natural(x, z).h * 2) / 2);
  return { id, kind: 'twelve', name: TWELVE[id].seal, x, z, h, sea, radius: r, cells };
}

// The spots tried for one guardian, in order: inside its harsh region, or in widening rings round
// `from` starting at its graded distance (from the camp itself once that distance is eased).
function* spots(gen, id, place, ease, from) {
  const harsh = HARSH[MYTHICS[id].biome], seed = gen.seed + 960 + place * 7 + ease * 131;
  if (harsh && ease < 3) {
    const c = harsh === 'frost' ? gen.frostCentre : gen.heatCentre, reach = gen.type[harsh] * 0.9;
    for (let i = 0; i < REGION_TRIES; i++) {
      const a = hash2(i, 1, seed) * Math.PI * 2, r = reach * Math.sqrt(hash2(i, 2, seed));
      yield [Math.round(c.x + Math.cos(a) * r), Math.round(c.z + Math.sin(a) * r)];
    }
    return;
  }
  const start = ease >= 3 ? 0 : FIRST_FAR + STEP_FAR * place, turn = hash2(place, ease, seed) * Math.PI * 2;
  for (let k = 0; k < RINGS; k++) {
    const r = start + k * RING, n = Math.max(8, Math.round((2 * Math.PI * r) / RING));
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * Math.PI * 2;
      yield [Math.round(from.x + Math.cos(a) * r), Math.round(from.z + Math.sin(a) * r)];
    }
  }
}

// Where the sites are, searched from the seed, in the order of the guardians' levels. Each is kept
// clear of the camp, the others, settlements, landmarks and (through `clear`) the territories; the
// asks are eased in turn if nothing passes (level ground, then the territories, then the distance
// from the camp), and a country missing from the world gives way to any dry land (or deep sea).
export function planSites(gen, camp, clear = () => true) {
  const from = camp ?? { x: 0, z: 0 }, sites = new Map(), placed = [];
  TWELVE_ORDER.forEach((id, place) => {
    const sea = !!MYTHICS[id].sea, biome = MYTHICS[id].biome;
    const apart = (x, z) => (!camp || Math.hypot(x - camp.x, z - camp.z) >= TWELVE_CLEAR.camp)
      && placed.every((s) => Math.hypot(x - s.x, z - s.z) >= TWELVE_CLEAR.sites);
    let spot = null;
    for (let ease = 0; ease <= 4 && !spot; ease++) {
      let found = false; // was any ground of its country met at all?
      for (const [x, z] of spots(gen, id, place, ease, from)) {
        if (sea ? !seaFits(gen, x, z) : !landFits(gen, biome, x, z, ease >= 4)) continue;
        found = true;
        if (!apart(x, z) || (!sea && ease < 1 && flat(gen, x, z) === null)) continue;
        if (gen.settlementAt(x, z) || gen.settlementsNear(x, z, TWELVE_CLEAR.settlements).length) continue;
        if (landmarkNear(gen, x, z, TWELVE_CLEAR.landmarks) || (ease < 2 && !clear(x, z))) continue;
        spot = [x, z];
        break;
      }
      if (!found && ease < 2) ease = 2; // none of its country here at all: easing the rest will not find any
    }
    spot ??= [from.x + 400 + 220 * place, from.z]; // never expected: every other way has failed
    const s = makeSite(gen, id, spot[0], spot[1]);
    sites.set(id, s);
    placed.push(s);
  });
  return sites;
}

// The sites for a world: where the save kept them (no search), else planned once per seed and camp.
const PLANNED = new Map(); // "seed:kind:camp" -> sites
export function sitesFor(gen, camp, clear, saved) {
  const kept = saved && typeof saved === 'object' ? TWELVE_ORDER.map((id) => saved[id]) : [];
  if (kept.length && kept.every((s) => Number.isInteger(s?.x) && Number.isInteger(s?.z))) {
    return new Map(TWELVE_ORDER.map((id, i) => [id, makeSite(gen, id, kept[i].x, kept[i].z)]));
  }
  const key = `${gen.seed}:${gen.kind}:${camp?.x},${camp?.z}`;
  if (!PLANNED.has(key)) PLANNED.set(key, planSites(gen, camp, clear));
  return PLANNED.get(key);
}
```

- [ ] **Step 5: Fold the sites into worldgen**

In `worldgen.js`:
- constructor, under `this.camp = null;`: `this.twelve = null; // the Twelve's sites (see twelve.js): id -> site, once the game has planned them`
- `build()`, after the camp lines:

```js
    // a seal of the Twelve: level ground round its stone, or at sea a ring of old stone over the water
    const seal = st || camp ? null : this.twelveAt(x, z);
    if (seal?.sea) {
      if (t.water) Object.assign(t, { h: 0, bed: null, water: false, salt: false, shore: true, boiling: false });
      t.settled = true;
    } else if (seal) Object.assign(t, { h: seal.h, bed: null, water: false, salt: false, shore: false, lava: false, ice: false, boiling: false, settled: true, slabs: undefined, land: undefined, path: undefined });
```

  and add `|| seal` to the landmark guard (`st || camp || seal || this.noLandmarks ...`) and `!seal &&` to the road guard.
- after `campAt`:

```js
  // Put the Twelve's sites in the world. Tiles already worked out did not know they were there.
  setTwelve(sites) {
    this.twelve = sites;
    this.cache.clear();
  }

  // The site of the Twelve whose ground this tile is part of, or null.
  twelveAt(x, z) {
    if (!this.twelve) return null;
    for (const s of this.twelve.values()) if (Math.abs(x - s.x) <= s.radius && Math.abs(z - s.z) <= s.radius) return s;
    return null;
  }
```

- `settledCell`, after the camp lines:

```js
    const seal = this.twelveAt(x, z);
    if (seal) return seal.cells.get((x - seal.x) + ',' + (z - seal.z)) ?? null;
```

- [ ] **Step 6: The two new objects**

`objects.js`, after `camp_tent`:

```js
  // a seal of the Twelve (see world/twelve.js) and the stones that mark its ground: never broken
  seal_stone: { name: 'Seal stone', solid: 0.6, hp: Infinity, tool: null, pickR: 0.7 },
  standing_stone: { name: 'Standing stone', solid: 0.45, hp: Infinity, tool: null, pickR: 0.5 },
```

- [ ] **Step 7: Run the site tests**

Run: `npx vitest run tests/twelve.test.js -t "sites"`
Expected: PASS. If the search for seed 1 is slow (over ~5 s), measure with `console.time` around `planSites` in a scratch run and cut `RINGS` or `REGION_TRIES` before moving on.

- [ ] **Step 8: Commit**

```bash
git add src/world/twelve.js src/world/camp.js src/world/worldgen.js src/world/objects.js tests/twelve.test.js
git commit -m "The Twelve's sites: planned from the seed, graded out from the camp, laid as settled ground"
```

---

### Task 5: The Twelve in the game: guardians, seal stones, saving

**Files:**
- Create: `src/game/twelve.js`
- Modify: `src/game/game.js` (imports; constructor after `this.story`; `clearOfGreatCreatures`; `serialize`; `startDay`; tick; `interact`; `primary`; `mineProblem`; `placeBlockProblem`; `sparedGround`)
- Test: `tests/twelve.test.js` (append)

**Interfaces:**
- Consumes: `sitesFor`, `TWELVE_CLEAR` (Task 4); `roomNear` from `territories.js`; `bearing` from `quests.js`; `xpToNext` from `progress.js`.
- Produces: `game.twelve` (a `Twelve`) with:
  - `site(key)`, `gone(e)`, `tick(dt)`, `newDay()`, `useStone(id)`, `useWord(id)`, `open(id)`, `look(id)`, `next` (getter), `told` (getter), `toJSON()`.
  - Fields `revealed: Set`, `slain: Set`, `taken: string[]` (in the order taken), `heard: string[]`, `wounds: {}`, `done`.
  - Constants `TWELVE_WAKE = 32`, `TWELVE_REVEAL = 60`, `CHAPTER_COINS = 120`.
  - Hesper's lines (`talk`, `words`, `nextCountry`, `hudLine`, `mark`) and the maps (`marks`, `compassMark`, `journalRows`) are added in Tasks 6 and 8.

- [ ] **Step 1: Write the failing tests**

Append to `tests/twelve.test.js`:

```js
import { Game } from '../src/game/game.js';
import { TWELVE_WAKE, TWELVE_REVEAL } from '../src/game/twelve.js';

const game = (extra = {}) => new Game(null, { seed: 1, mode: 'story', ...extra });
const stand = (g, site, off = 0) => Object.assign(g.player, { x: site.x + 0.5 + off, z: site.z + 0.5 });
const guardian = (g, id) => g.enemies.find((e) => e.home === 'twelve:' + id);

describe('the guardians', () => {
  it('wake within 32 tiles of their site and not beyond', { timeout: 60000 }, () => {
    const g = game(), s = g.gen.twelve.get('griffin');
    stand(g, s, TWELVE_WAKE + 6);
    g.twelve.tick(1);
    expect(guardian(g, 'griffin')).toBeUndefined();
    stand(g, s, TWELVE_WAKE - 4);
    g.twelve.tick(1);
    expect(guardian(g, 'griffin')).toBeTruthy();
    g.twelve.tick(1);
    expect(g.enemies.filter((e) => e.home === 'twelve:griffin').length).toBe(1);
  });

  it('never come back once slain, and leave their stone open', { timeout: 60000 }, () => {
    const g = game(), s = g.gen.twelve.get('griffin');
    stand(g, s, 20);
    g.twelve.tick(1);
    const e = guardian(g, 'griffin');
    e.hp = 0;
    g.removeEnemy(e);
    expect(g.twelve.slain.has('griffin')).toBe(true);
    expect(g.twelve.open('griffin')).toBe(true);
    expect(g.world.get(s.x, s.z)).toMatchObject({ t: 'seal_stone', look: 'open' });
    for (let d = 0; d < 30; d++) g.startDay('sleep');
    g.twelve.wait = 0;
    g.twelve.tick(1);
    expect(guardian(g, 'griffin')).toBeUndefined();
  });

  it('keep their wounds until dawn', { timeout: 60000 }, () => {
    const g = game(), s = g.gen.twelve.get('griffin');
    stand(g, s, 20);
    g.twelve.tick(1);
    const e = guardian(g, 'griffin');
    e.hp = 1000;
    g.removeEnemy(e);
    expect(g.twelve.wounds.griffin).toBe(1000);
    g.startDay('sleep');
    expect(g.twelve.wounds).toEqual({});
  });
});

describe('the seals', () => {
  it('can be taken once, and only after the guardian has fallen', { timeout: 60000 }, () => {
    const g = game(), s = g.gen.twelve.get('sphinx'), toasts = [];
    g.toast = (t) => toasts.push(t);
    g.twelve.useStone('sphinx');
    expect(toasts.at(-1)).toBe('The Sphinx will not let you near the Seal of Silence');
    expect(g.twelve.useWord('sphinx')).not.toBe('Take the seal');
    g.twelve.slain.add('sphinx');
    expect(g.twelve.useWord('sphinx')).toBe('Take the seal');
    g.twelve.useStone('sphinx');
    expect(toasts.at(-1)).toBe('You have taken the Seal of Silence (1/12)');
    expect(g.twelve.taken).toEqual(['sphinx']);
    expect(g.world.get(s.x, s.z)).toMatchObject({ look: 'dark' });
    g.twelve.useStone('sphinx');
    expect(toasts.at(-1)).toBe('The stone is dark. Its seal is in your keeping.');
    expect(g.twelve.taken).toEqual(['sphinx']);
  });

  it('are all open in a world with no hostile creatures, and no guardian wakes', { timeout: 60000 }, () => {
    const g = game();
    g.rules.enemies = false;
    const s = g.gen.twelve.get('griffin');
    stand(g, s, 10);
    g.twelve.tick(1);
    expect(guardian(g, 'griffin')).toBeUndefined();
    for (const id of TWELVE_ORDER) expect(g.twelve.open(id)).toBe(true);
  });

  it('take Use on the stone through the game', { timeout: 60000 }, () => {
    const g = game(), s = g.gen.twelve.get('griffin');
    g.twelve.slain.add('griffin');
    stand(g, s, 1.5);
    expect(g.interact(s.x, s.z)).toBe(true);
    expect(g.twelve.taken).toEqual(['griffin']);
  });

  it('cannot be dug out or broken', { timeout: 60000 }, () => {
    const g = game(), s = g.gen.twelve.get('griffin');
    expect(g.mineProblem({ x: s.x + 2, z: s.z, y: s.h - 0.5 })).toMatch(/seal/i);
    expect(g.sparedGround(s.x + 3, s.z)).toBe(true);
  });
});

describe('the sites are revealed', () => {
  it('on coming within 60 tiles', { timeout: 60000 }, () => {
    const g = game(), s = g.gen.twelve.get('leshy');
    stand(g, s, TWELVE_REVEAL + 10);
    g.twelve.tick(1);
    expect(g.twelve.revealed.has('leshy')).toBe(false);
    stand(g, s, TWELVE_REVEAL - 5);
    g.twelve.wait = 0;
    g.twelve.tick(1);
    expect(g.twelve.revealed.has('leshy')).toBe(true);
  });
});

describe('saving the Twelve', () => {
  it('loads a saved twelve back as it was', { timeout: 60000 }, () => {
    const g = game();
    g.twelve.revealed.add('griffin');
    g.twelve.slain.add('griffin');
    g.twelve.take('griffin');
    g.twelve.wounds.kitsune = 500;
    const saved = JSON.parse(JSON.stringify(g.serialize()));
    expect(Object.keys(saved.twelve.sites)).toEqual(TWELVE_ORDER);
    const copy = new Game(saved);
    expect(copy.twelve.toJSON()).toEqual(g.twelve.toJSON());
    expect([...copy.gen.twelve.values()].map((s) => [s.x, s.z])).toEqual([...g.gen.twelve.values()].map((s) => [s.x, s.z]));
  });

  it('upgrades a save from before the Twelve: the sites are planned on load', { timeout: 60000 }, () => {
    const g = game(), sites = [...g.gen.twelve.values()].map((s) => [s.x, s.z]);
    const { twelve, ...old } = JSON.parse(JSON.stringify(g.serialize()));
    const copy = new Game(old);
    expect([...copy.gen.twelve.values()].map((s) => [s.x, s.z])).toEqual(sites);
    expect(copy.twelve.taken).toEqual([]);
  });
});
```

- [ ] **Step 2: Run and see them fail**

Run: `npx vitest run tests/twelve.test.js -t "guardians|seals|revealed|saving"`
Expected: FAIL (cannot find `../src/game/twelve.js`).

- [ ] **Step 3: Write `src/game/twelve.js` (rules only)**

```js
import { TWELVE, TWELVE_ORDER, MYTHICS, LORE } from './mythics.js';
import { roomNear } from './territories.js';

// The Twelve: the guardians of the seals that bind the Unmade Titan, one at each of the sites in
// world/twelve.js. A guardian waits at its site and fights whoever comes near, as a territory's
// creature does, but once slain it never comes back and its seal stone opens; Use on the stone then
// takes the seal. A taken seal is a record kept here, not an item. Hesper tells of the Twelve at the
// end of her prologue; until then a site shows on the maps only once the player has found it.
export const TWELVE_WAKE = 32; // tiles: a guardian is at its site once the player is this close
export const TWELVE_REVEAL = 60; // tiles: a site is found on coming this close
export const CHAPTER_COINS = 120; // what bringing Hesper all twelve seals pays
const HOME = 'twelve:';
const ids = (list) => (Array.isArray(list) ? [...new Set(list.filter((id) => TWELVE[id]))] : []);

export class Twelve {
  constructor(game, saved) {
    this.game = game;
    const s = saved && typeof saved === 'object' ? saved : {};
    this.revealed = new Set(ids(s.revealed));
    this.slain = new Set(ids(s.slain));
    this.taken = ids(s.taken); // in the order taken
    this.heard = ids(s.heard).filter((id) => this.taken.includes(id)); // the seals Hesper has been told of
    this.wounds = Object.fromEntries(Object.entries(s.wounds && typeof s.wounds === 'object' ? s.wounds : {}).filter(([id, hp]) => TWELVE[id] && Number.isFinite(hp)));
    this.done = !!s.done; // chapter 1 closed: all twelve brought to Hesper
    this.wait = 0;
    this.syncStones();
  }

  get sites() { return this.game.gen.twelve; }
  // Hesper has told of the Twelve: the end of her prologue
  get told() { return !!this.game.story?.done; }
  // The lowest-level seal not yet taken, or null.
  get next() { return TWELVE_ORDER.find((id) => !this.taken.includes(id)) ?? null; }

  // A guardian's site as a territory ({ key, x, z, kind, tier, sea }), for the code that keeps a great
  // creature at home; null for any other key.
  site(key) {
    const id = key?.startsWith(HOME) ? key.slice(HOME.length) : null, s = id && this.sites?.get(id);
    return s ? { key, x: s.x + 0.5, z: s.z + 0.5, kind: id, tier: MYTHICS[id].tier, sea: s.sea } : null;
  }

  // Its seal can be taken: its guardian has fallen, or there are no hostile creatures in this world.
  open(id) { return this.slain.has(id) || !this.game.rules.enemies; }
  look(id) { return this.taken.includes(id) ? 'dark' : this.open(id) ? 'open' : 'lit'; }

  // The stones show their seal's state: lit while the guardian lives, open, and dark once taken.
  syncStones() {
    const w = this.game.world;
    for (const [id, s] of this.sites ?? []) {
      const look = this.look(id), have = w.get(s.x, s.z);
      if (have?.t === 'seal_stone' && (have.look ?? 'lit') !== look) w.set(s.x, s.z, { ...have, look });
    }
  }

  // Deep water near a sea site for its guardian to rise from, or null.
  seaSpot(s) {
    const gen = this.game.gen;
    for (const r of [6, 8, 10, 12]) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2, x = s.x + 0.5 + Math.cos(a) * r, z = s.z + 0.5 + Math.sin(a) * r, t = gen.tile(Math.floor(x), Math.floor(z));
        if (t.water && t.salt && t.bed <= -4) return [x, z];
      }
    }
    return null;
  }

  // The Kraken rises only for someone afloat on the water by its site, or standing on its ring.
  rises(s) {
    const g = this.game, p = g.player, here = g.gen.tile(Math.floor(p.x), Math.floor(p.z));
    return (here.water && here.salt && (g.swimming || !!g.vehicle)) || g.gen.twelveAt(Math.floor(p.x), Math.floor(p.z)) === s;
  }

  // Once a second: sites come into view, and the guardian of any the player has come near is there.
  tick(dt) {
    if ((this.wait -= dt) > 0) return;
    this.wait = 1;
    const g = this.game, p = g.player;
    for (const [id, s] of this.sites ?? []) {
      const d = Math.hypot(s.x + 0.5 - p.x, s.z + 0.5 - p.z);
      if (d <= TWELVE_REVEAL && !this.revealed.has(id)) {
        this.revealed.add(id);
        g.toast(`The ${LORE[id].name} keeps the ${TWELVE[id].seal} here. Marked on your map`);
        g.emit('story', { state: 'revealed' });
      }
      if (d > TWELVE_WAKE || this.open(id) || g.enemies.some((e) => e.home === HOME + id)) continue;
      if (s.sea && !this.rises(s)) continue;
      const spot = s.sea ? this.seaSpot(s) : roomNear(g, s.x + 0.5, s.z + 0.5, id);
      if (!spot) continue;
      const e = g.spawnEnemy(spot[0], spot[1], id);
      e.home = HOME + id;
      if (s.sea) e.y = g.gen.tile(Math.floor(spot[0]), Math.floor(spot[1])).bed + 1;
      if (this.wounds[id]) e.hp = Math.min(e.hp, this.wounds[id]);
    }
  }

  // Its guardian has gone: slain for good, or left alive with its wounds kept until dawn.
  gone(e) {
    const id = e.home.slice(HOME.length);
    if (!TWELVE[id]) return;
    if (e.hp <= 0) {
      this.slain.add(id);
      delete this.wounds[id];
      this.game.toast(`The ${LORE[id].name} has fallen. Its seal stone lies open`);
      this.syncStones();
      this.game.emit('story', { state: 'slain' });
    } else if (e.hp < MYTHICS[id].hp) this.wounds[id] = e.hp;
  }

  // Dawn: wounds heal.
  newDay() { this.wounds = {}; }

  // Use on a seal stone.
  useStone(id) {
    const g = this.game, t = TWELVE[id];
    if (!t) return false;
    if (this.taken.includes(id)) g.toast('The stone is dark. Its seal is in your keeping.');
    else if (!this.open(id)) g.toast(`The ${LORE[id].name} will not let you near the ${t.seal}`);
    else this.take(id);
    return true;
  }

  useWord(id) { return this.open(id) && !this.taken.includes(id) ? 'Take the seal' : 'Look'; }

  take(id) {
    const g = this.game;
    this.taken.push(id);
    this.revealed.add(id);
    g.toast(`You have taken the ${TWELVE[id].seal} (${this.taken.length}/${TWELVE_ORDER.length})`);
    g.record('seal');
    this.syncStones();
    g.emit('story', { state: 'seal' });
  }

  toJSON() {
    const sites = Object.fromEntries([...(this.sites ?? [])].map(([id, s]) => [id, { x: s.x, z: s.z }]));
    return { sites, revealed: [...this.revealed], slain: [...this.slain], taken: [...this.taken], heard: [...this.heard], wounds: { ...this.wounds }, done: this.done };
  }
}
```

- [ ] **Step 4: Wire it into `game.js`**

- Imports: `import { sitesFor, TWELVE_CLEAR } from '../world/twelve.js';` and `import { Twelve } from './twelve.js';`.
- Constructor, right after `this.story = new Story(...)`:

```js
    // the Twelve's sites: where the save kept them, else planned from the seed (clear of the great creatures)
    this.gen.setTwelve(sitesFor(this.gen, this.gen.camp, (x, z) => !this.territories.near(x, z, TWELVE_CLEAR.territories).length, save?.twelve?.sites));
    this.twelve = new Twelve(this, save?.twelve);
```

- `clearOfGreatCreatures(x, z)` also keeps clear of the sites:

```js
    if (this.territories.near(x, z, CAMP_CLEAR_OF_TERRITORY).length) return false;
    for (const s of this.gen.twelve?.values() ?? []) if (Math.hypot(s.x - x, s.z - z) < CAMP_CLEAR_OF_TERRITORY) return false;
    return true;
```

- `serialize()`: add `twelve: this.twelve.toJSON(),` beside `territories:`.
- The frame tick: after `this.story.tick(dt);` add `this.twelve.tick(dt);`.
- `startDay`: after `this.territories.newDay();` add `this.twelve.newDay();`.
- `interact`: before `if (obj.t === 'ruin_hearth')` add `if (obj.t === 'seal_stone') return this.twelve.useStone(obj.guardian);`.
- `primary`: the `obj?.fixed` line becomes:

```js
    if (obj?.fixed) return void this.toast(obj.t === 'seal_stone' || obj.t === 'standing_stone' ? 'The stone will not move' : "That is Hesper's. Leave it be");
```

- `mineProblem` and `placeBlockProblem`: under the camp line add `if (this.gen.twelveAt(x, z)) return 'This is the ground of a seal: it will not be dug';` (`block.x, block.z` in `mineProblem`).
- `sparedGround`: `|| this.gen.twelveAt(x, z)` beside `this.gen.campAt(x, z)`.

- [ ] **Step 5: Run the tests**

Run: `npx vitest run tests/twelve.test.js tests/story.test.js tests/game.test.js`
Expected: PASS. If `new Twelve` runs before `this.world` or `this.rules` exist, move the two lines lower in the constructor (they need `this.world`, `this.rules`, `this.territories` and `this.story`).

- [ ] **Step 6: Commit**

```bash
git add src/game/twelve.js src/game/game.js tests/twelve.test.js
git commit -m "The Twelve in the game: guardians at their sites, seal stones that open and are taken, saved"
```

---

### Task 6: Hesper, chapter 1

**Files:**
- Modify: `src/game/twelve.js` (add `nextCountry`, `talk`, `words`, `finish`, `hudLine`, `mark`), `src/game/story.js:57-64,94-100,196-257`
- Test: `tests/twelve.test.js` (append), `tests/story.test.js:208-235` (update the end of the prologue test)

**Interfaces:**
- Consumes: `Twelve` from Task 5.
- Produces: `Story.talkedTo`, `Story.words`, `Story.hudLine` and `Story.mark` hand over to `game.twelve` once `story.done` is set. `ENDING`'s last line holds `{country}`. `twelve.talk() -> string[]` (side effects: `heard`, the 12-of-12 payment).

- [ ] **Step 1: Write the failing tests**

Append to `tests/twelve.test.js`:

```js
import { ENDING } from '../src/game/story.js';

const hesper = { role: 'wanderer' };
const afterPrologue = () => {
  const g = game();
  Object.assign(g.story, { met: true, done: true });
  return g;
};

describe("Hesper's chapter 1", () => {
  it('ends the prologue by naming the country of the gentlest seal', { timeout: 60000 }, () => {
    const g = game();
    Object.assign(g.story, { met: true, day: 2, step: 2 });
    const said = g.story.talkedTo(hesper);
    expect(g.story.done).toBe(true);
    expect(said.at(-1)).toContain('somewhere in the Green Meadow');
    expect(ENDING.at(-1)).toContain('{country}');
  });

  it('shows all twelve on the maps once told', { timeout: 60000 }, () => {
    const g = game();
    expect(g.twelve.marks()).toEqual([]);
    Object.assign(g.story, { met: true, done: true });
    const marks = g.twelve.marks();
    expect(marks.length).toBe(12);
    expect(marks[0].label).toBe('? Green Meadow');
  });

  it('has a line for each seal taken since she last heard, in the order taken', { timeout: 60000 }, () => {
    const g = afterPrologue();
    expect(g.story.talkedTo(hesper)).toEqual([expect.stringMatching(/^The next is somewhere in the Green Meadow, to the [a-z-]+ of here\.$/)]);
    for (const id of ['kitsune', 'griffin']) {
      g.twelve.slain.add(id);
      g.twelve.take(id);
    }
    expect(g.story.mark()).toBe('!');
    expect(g.story.talkedTo(hesper)).toEqual([TWELVE.kitsune.heard, TWELVE.griffin.heard]);
    expect(g.story.mark()).toBe('');
    expect(g.story.talkedTo(hesper)[0]).toMatch(/^The next is somewhere in the Blossom Grove/);
  });

  it('closes the chapter at twelve of twelve, paying once', { timeout: 60000 }, () => {
    const g = afterPrologue();
    for (const id of TWELVE_ORDER) {
      g.twelve.slain.add(id);
      g.twelve.take(id);
    }
    expect(g.story.mark()).toBe('?');
    expect(g.story.hudLine()).toMatchObject({ who: 'The Twelve · 12/12', what: 'Go back to Hesper' });
    const coins = g.inv.count('coin'), level = g.progress.level;
    const said = g.story.talkedTo(hesper);
    expect(said.at(-1)).toBe("Twelve seals, and all of them in your keeping. Then it's time I told you where the Titan sleeps.");
    expect(g.twelve.done).toBe(true);
    expect(g.inv.count('coin')).toBe(coins + 120);
    expect(g.progress.level).toBeGreaterThan(level);
    g.story.talkedTo(hesper);
    expect(g.inv.count('coin')).toBe(coins + 120);
    expect(g.story.hudLine()).toBe(null);
    expect(g.story.mark()).toBe('');
  });

  it('names the next seal on the HUD as it is found, opened and taken', { timeout: 60000 }, () => {
    const g = afterPrologue();
    expect(g.story.hudLine()).toMatchObject({ who: 'The Twelve · 0/12', what: expect.stringMatching(/^Next: \? Green Meadow, to the /) });
    g.twelve.revealed.add('griffin');
    expect(g.story.hudLine().what).toBe("Next: the Griffin's Seal of Sight");
    g.twelve.slain.add('griffin');
    expect(g.story.hudLine().what).toBe('Take the Seal of Sight');
    g.twelve.take('griffin');
    expect(g.story.hudLine()).toMatchObject({ who: 'The Twelve · 1/12', what: expect.stringMatching(/^Next: \? Blossom Grove/) });
  });
});
```

- [ ] **Step 2: Run and see them fail**

Run: `npx vitest run tests/twelve.test.js -t "chapter 1"`
Expected: FAIL.

- [ ] **Step 3: Add Hesper's lines to `Twelve`**

Add to `src/game/twelve.js`: the imports `import { BIOMES } from '../world/biomes.js';`, `import { bearing } from './quests.js';` and `import { xpToNext } from './progress.js';`, then:

```js
const CLOSE = "Twelve seals, and all of them in your keeping. Then it's time I told you where the Titan sleeps.";
// A guardian's country as the maps name it, and as Hesper says it.
export const countryName = (id) => BIOMES[MYTHICS[id].biome].name;
export const countryWords = (id) => (MYTHICS[id].biome === 'volcano' ? 'the volcanoes' : `the ${countryName(id)}`);
```

and methods:

```js
  // The country of the next seal, as Hesper says it, or null with all twelve taken.
  nextCountry() { return this.next ? countryWords(this.next) : null; }

  // Her line pointing the way to the next seal, from her camp.
  pointer() {
    const id = this.next, s = id && this.sites?.get(id), c = this.game.gen.camp;
    if (!s) return CLOSE;
    const from = c ? { x: c.x + 0.5, z: c.z + 0.5 } : this.game.player;
    return `The next is somewhere in ${countryWords(id)}, to the ${bearing(from.x, from.z, s.x + 0.5, s.z + 0.5)} of here.`;
  }

  // Spoken to after her prologue: a line for each seal taken since she last heard, in the order
  // taken; at twelve of twelve, the chapter's close (paid once); otherwise the way to the next.
  talk() {
    const out = [];
    for (const id of this.taken) {
      if (this.heard.includes(id)) continue;
      out.push(TWELVE[id].heard);
      this.heard.push(id);
    }
    if (this.taken.length === TWELVE_ORDER.length) {
      out.push(CLOSE);
      if (!this.done) this.finish();
    } else if (!out.length) out.push(this.pointer());
    this.game.emit('story', { state: 'heard' });
    return out;
  }

  // What she would say now, without being told anything.
  words() { return [this.done || this.taken.length === TWELVE_ORDER.length ? CLOSE : this.pointer()]; }

  finish() {
    const g = this.game;
    this.done = true;
    g.give('coin', CHAPTER_COINS);
    g.gainXp(xpToNext(g.progress.level));
    g.toast(`The Twelve: all twelve seals are in your keeping. ${CHAPTER_COINS} coins`);
    g.emit('inv');
    g.emit('story', { state: 'twelve' });
  }

  // The row the HUD shows over the jobs once the prologue is done, or null once the chapter is closed.
  hudLine() {
    if (this.done) return null;
    const n = this.taken.length, who = `The Twelve · ${n}/${TWELVE_ORDER.length}`;
    if (n === TWELVE_ORDER.length) return { who, what: 'Go back to Hesper', state: 'see Hesper' };
    const id = this.next, s = this.sites?.get(id), p = this.game.player;
    if (!s) return null;
    const x = s.x + 0.5, z = s.z + 0.5, state = `${Math.round(Math.hypot(x - p.x, z - p.z))} m`;
    if (this.open(id)) return { who, what: `Take the ${TWELVE[id].seal}`, state };
    if (this.revealed.has(id)) return { who, what: `Next: the ${LORE[id].name}'s ${TWELVE[id].seal}`, state };
    return { who, what: `Next: ? ${countryName(id)}, to the ${bearing(p.x, p.z, x, z)}`, state };
  }

  // The mark over Hesper: '?' at twelve of twelve until she is told, '!' while she has seals to hear of.
  mark() {
    if (this.done) return '';
    if (this.taken.length === TWELVE_ORDER.length) return '?';
    return this.taken.some((id) => !this.heard.includes(id)) ? '!' : '';
  }
```

`quests.js` imports nothing from `twelve.js`, so the new imports make no cycle.

- [ ] **Step 4: Hand the story over in `story.js`**

- `ENDING`'s last line becomes: `"Someone has to reach the seals first. I'm too old to walk that far. You are not. I've marked on your map where the Twelve keep their seals, as near as I can tell. Start with the gentlest: somewhere in {country}."`
- Add the method:

```js
  // Her tale at the end of the prologue, with the country of the gentlest seal not yet taken.
  ending() {
    const country = this.game.twelve?.nextCountry() ?? 'the places I marked';
    return ENDING.map((line) => line.replaceAll('{country}', country));
  }
```

- `talkedTo`: the Hesper branch becomes:

```js
    if (this.done) return this.game.twelve?.talk() ?? this.ending(); // chapter 1: the Twelve
    const first = !this.met;
    const fresh = this.fresh;
    this.met = true;
    this.seen = true;
    this.fresh = false;
    this.note('talk:hesper');
    return this.done ? this.ending() : this.words(first, fresh);
```

- `words`: its first line becomes `if (this.done) return this.game.twelve?.words() ?? this.ending();`
- `hudLine`: its first line becomes `if (this.done) return this.game.twelve?.hudLine() ?? null;`
- `mark`: its first line becomes `if (this.done) return this.game.twelve?.mark() ?? '';`
- Update the comment on `talkedTo`: "...Hesper answers with her words, and after her prologue with the Twelve's; anyone else, null."

- [ ] **Step 5: Move the prologue's end test on**

In `tests/story.test.js`, `sends the player to the nearest village and back, and pays once at the end`: replace the last two lines

```js
    expect(s.hudLine()).toBe(null);
    expect(s.mark()).toBe('');
```

with

```js
    expect(s.hudLine().who).toBe('The Twelve · 0/12'); // chapter 1 takes over the story line
    expect(s.mark()).toBe('');
```

- [ ] **Step 6: Run the tests**

Run: `npx vitest run tests/twelve.test.js tests/story.test.js`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/game/twelve.js src/game/story.js tests/twelve.test.js tests/story.test.js
git commit -m "Hesper's chapter 1: the ending names the first seal's country, she hears of each seal, and closes at twelve"
```

---

### Task 7: The guild, the hunts and the chains on the new ladder

**Files:**
- Modify: `src/game/guild.js:60-98,140-160,250-265`, `src/game/quests.js:47,141-189,318-322`, `src/game/chains.js:70-89`, `src/game/guide.js:205-217`
- Test: `tests/twelve.test.js` (append), `tests/guild.test.js` (update pinned asks)

**Interfaces:**
- Consumes: `atOrAbove`, `floorName`, `gradeOf`, `levelOf` (Task 1).
- Produces:
  - A slay ask is `[tier, n, grade?]`; a slay job carries `least` and `grade`.
  - `slayWords(n, least, grade)`, exported from `guild.js`.
  - `Quests.territoryHunt(v, roll, want, { exact, plain, grade, above })`:
    - `want`/`grade`: the floor;
    - `above`: count anything at or above it;
    - `exact`: never fall back to a lesser great tier;
    - `plain`: never a chain.

- [ ] **Step 1: Write the failing tests**

Append to `tests/twelve.test.js`:

```js
import { ASKS, TRIALS, slayWords } from '../src/game/guild.js';

describe('the guild on the new ladder', () => {
  it('asks the S to SSS ranks for creatures that come back', () => {
    expect(ASKS.S.slay).toEqual(['legendary', 1, 3]);
    expect(ASKS.SS.slay).toEqual(['legendary', 2, 3]);
    expect(ASKS.SSS.slay).toEqual(['mythical', 1]);
    expect(ASKS.EX.slay).toEqual(['abomination', 1]);
    expect(ASKS.S.hunt).toEqual({ territory: 'legendary', grade: 3, any: true });
    expect(ASKS.SS.hunt).toEqual({ territory: 'abomination', any: true });
    expect(TRIALS.S).toEqual({ hunt: { territory: 'legendary', grade: 3 }, slay: ['legendary', 1, 3] });
    expect(TRIALS.SS).toEqual({ slay: ['legendary', 3, 3] });
    expect(TRIALS.SSS).toEqual({ slay: ['mythical', 2] });
    expect(slayWords(2, 'legendary', 3)).toBe('2 creatures of Legendary III or above');
    expect(slayWords(1, 'rare')).toBe('1 creature of the Rare tier or above');
  });

  it('counts a slay of a grade floor only for creatures at or above it', { timeout: 60000 }, () => {
    const g = game();
    const q = { id: 'test:slay', type: 'slay', least: 'legendary', grade: 3, n: 2, count: 0, text: 'x' };
    g.quests.active.set(q.id, q);
    g.quests.slain({ kind: 'roc' });
    expect(q.count).toBe(0);
    g.quests.slain({ kind: 'megalodon' });
    g.quests.slain({ kind: 'griffin' });
    expect(q.count).toBe(2);
  });
});
```

- [ ] **Step 2: Run and see them fail**

Run: `npx vitest run tests/twelve.test.js -t "guild on the new ladder"`
Expected: FAIL.

- [ ] **Step 3: Guild asks, trials and words**

`guild.js`:

```js
  S: { slay: ['legendary', 1, 3], fetch: [['diamond', 2], ['pearl', 4], ['emberglass', 8], ['rimeglass', 8]], hunt: { territory: 'legendary', grade: 3, any: true } },
  SS: { slay: ['legendary', 2, 3], fetch: [['starmetal_ore', 6], ['diamond', 4], ['golem_core', 4]], hunt: { territory: 'abomination', any: true } },
  SSS: { slay: ['mythical', 1], fetch: [['starmetal_bar', 6], ['diamond', 8], ['golem_core', 6]], hunt: { territory: 'absolute', any: true } },
  EX: { slay: ['abomination', 1], fetch: [['starmetal_bar', 10], ['diamond', 12], ['golem_core', 8], ['pearl', 12]], hunt: { territory: 'absolute', any: true } },
```

```js
  S: { hunt: { territory: 'legendary', grade: 3 }, slay: ['legendary', 1, 3] },
  SS: { slay: ['legendary', 3, 3] },
  SSS: { slay: ['mythical', 2] },
```

Update the comment over `ASKS`: "slay: [the least tier counted, how many, and the least grade within that tier]". Replace `tierWords` with:

```js
// "2 creatures of Legendary III or above"; "4 creatures" for any at all.
export function slayWords(n, least, grade = 0) {
  const some = `${n} creature${n === 1 ? '' : 's'}`;
  if (least === 'common') return some;
  return grade ? `${some} of ${floorName(least, grade)} or above` : `${some} of the ${TIER_NAMES[least]} tier or above`;
}
```

Every `const [tier, n] = ask.slay` (in `quest()`, and in the trial builder at lines 148-155) becomes `const [tier, n, grade = 0] = ...`, and its job gets `least: tier, grade` with `text: \`Slay ${slayWords(n, tier, grade)}\``. `huntFor` passes the grade:

```js
      const t = qs.territoryHunt(from, roll, hunt.territory, { exact: !hunt.any, plain: true, grade: hunt.grade ?? 0 });
```

Import `floorName` from `mythics.js`.

- [ ] **Step 4: Hunts and slays in `quests.js`**

- `CHAIN_FROM` is replaced by a floor: `const CHAIN_FROM = ['legendary', 3]; // a hunt is a great hunt (a chain of jobs) from Legendary III up`. The chain test at the end of `territoryHunt` becomes `return atOrAbove(t.kind, t.tier, ...CHAIN_FROM) && !plain ? this.chain(v, hunt, roll) : hunt;`.
- `territoryHunt`:

```js
  // A hunt for the creature of a territory near the village, alive and on land. want and grade: the
  // floor asked for. above: anything at or above it; otherwise that tier, and that grade or better.
  // exact: only those; otherwise, when none is near, any lesser great one. plain: the bare hunt,
  // never turned into a great hunt's chain of jobs (as the guild sets them). Null if none.
  territoryHunt(v, roll, want, { exact = false, plain = false, grade = 0, above = false } = {}) {
    const ter = this.game.territories;
    const near = ter.near(v.home.x, v.home.z, TERRITORY_FAR)
      .filter((t) => !t.sea && ter.alive(t) && Math.hypot(t.x - v.home.x, t.z - v.home.z) >= LAIR_NEAR);
    const same = near.filter((t) => (above ? atOrAbove(t.kind, t.tier, want, grade) : t.tier === want && atOrAbove(t.kind, t.tier, want, grade)));
    const list = withinReach(same.length || exact ? same : near.filter((t) => TIERS.indexOf(t.tier) <= TIERS.indexOf(want)), this.game.progress.level);
    ...the rest as it is, with `TIER_NAMES[t.tier]` in the words replaced by `tierName(t.kind, t.tier)`
  }
```

- `lair()`: `this.territoryHunt(v, roll, trust, false)` becomes `this.territoryHunt(v, roll, trust)`, and `this.territoryHunt(v, roll, 'mythical', true)` becomes `this.territoryHunt(v, roll, 'legendary', { exact: true, grade: 3, above: true })`. Update its comment: "...or, half the time, any creature of Legendary III or above keeping a territory near by."
- `slain(e)`: the slay test becomes `if (q.type === 'slay' && q.least && q.count < q.n && atOrAbove(e.kind, spec?.tier ?? 'common', q.least, q.grade ?? 0))`, with `const spec = ENEMY_KINDS[e.kind];` and the `tier` index line deleted.
- `advance(q)`: add `'grade'` to the list of keys it clears.
- Import `atOrAbove` and `tierName` from `mythics.js`.

- [ ] **Step 5: Chains and the guide**

- `chains.js`, both slay steps: `const [least, n, grade = 0] = ask.slay;`, then `step = { type: 'slay', least, grade, n, count: 0, text: \`${say}: slay ${slayWords(n, least, grade)}\` };`. Import `slayWords` from `guild.js` (check that `guild.js` does not import `chains.js`; if it does, move `slayWords` into `mythics.js` and import it from there in both files).
- `guide.js:209-216`: the territory filter `TIERS.indexOf(x.tier) >= at` becomes `atOrAbove(x.kind, x.tier, least, q.grade ?? 0)`, and the note reads `floorName(least, q.grade ?? 0)` where it read `tier`.

- [ ] **Step 6: Update the guild tests**

Run: `npx vitest run tests/guild.test.js tests/quests.test.js tests/twelve.test.js`. In `guild.test.js`, change any expectation that pins the old asks (for example `slay: ['mythical', 1]` for S, or text "of the Mythical tier or above" for S and SS) to the new asks and `slayWords` text. Do not loosen tests that check behaviour (boards, merit, fees).
Expected after updating: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/game/guild.js src/game/quests.js src/game/chains.js src/game/guide.js tests/twelve.test.js tests/guild.test.js
git commit -m "Guild, hunts and chains ask for grade floors: Legendary III and Abominations, not the Twelve"
```

---

### Task 8: The maps, the compass, the journal and the hover tip

**Files:**
- Modify: `src/game/twelve.js` (add `marks`, `compassMark`, `journalRows`), `src/ui/bigmap.js:797`, `src/ui/minimap.js:107`, `src/ui/compass.js:96-101`, `src/ui/journal.js:137-161,401-402`, `src/ui/journal-facts.js:105-111`, `src/ui/creature-tip.js:241`
- Test: `tests/twelve.test.js` (append), `tests/ui.test.js` (the `creatureWhere` lines)

**Interfaces:**
- Produces:
  - `twelve.marks() -> [{ id, x, z, color, label }]`;
  - `twelve.compassMark() -> { x, z, color } | null`;
  - `twelve.journalRows() -> [{ id, state: 'unknown'|'revealed'|'taken', title, lines: string[] }]`;
  - `creatureWhere(spec, lore, known)` names a Twelve's seal.

- [ ] **Step 1: Write the failing tests**

Append to `tests/twelve.test.js`:

```js
import { creatureWhere } from '../src/ui/journal-facts.js';

describe('showing the Twelve', () => {
  it('marks each site by what is known of it', { timeout: 60000 }, () => {
    const g = afterPrologue();
    g.twelve.revealed.add('kitsune');
    g.twelve.slain.add('griffin');
    g.twelve.take('griffin');
    const byId = Object.fromEntries(g.twelve.marks().map((m) => [m.id, m]));
    expect(byId.griffin.label).toBe('Seal of Sight ✓');
    expect(byId.kitsune.label).toBe('Kitsune · Seal of Guile');
    expect(byId.leshy.label).toBe('? Autumn Woods');
    expect(g.twelve.compassMark()).toMatchObject({ x: g.gen.twelve.get('kitsune').x + 0.5 });
  });

  it('shows a site found before Hesper told of them, and no others', { timeout: 60000 }, () => {
    const g = game();
    g.twelve.revealed.add('troll');
    expect(g.twelve.marks().map((m) => m.id)).toEqual(['troll']);
    expect(g.twelve.compassMark()).toBe(null);
  });

  it('fills the journal\'s Seals tab', { timeout: 60000 }, () => {
    const g = afterPrologue();
    g.twelve.revealed.add('kitsune');
    g.twelve.slain.add('griffin');
    g.twelve.take('griffin');
    const rows = g.twelve.journalRows();
    expect(rows.map((r) => r.state).slice(0, 3)).toEqual(['taken', 'revealed', 'unknown']);
    expect(rows[0].lines).toContain(TWELVE.griffin.text);
    expect(rows[2].title).toBe('Somewhere in the Autumn Woods');
  });

  it("names a Twelve's seal where the journal says where it is", () => {
    expect(creatureWhere(MYTHICS.sphinx, LORE.sphinx, true)).toBe('Guards the Seal of Silence in the Sandy Flats');
    expect(creatureWhere(MYTHICS.sphinx, LORE.sphinx, false)).toBe('Something great guards a seal in the Sandy Flats.');
  });
});
```

- [ ] **Step 2: Run and see them fail**

Run: `npx vitest run tests/twelve.test.js -t "showing the Twelve"`
Expected: FAIL.

- [ ] **Step 3: Add the marks to `Twelve`**

```js
// map colours: a site not yet found, found, and its seal taken
const COLOURS = { unknown: '#9a92a6', revealed: '#a070ff', taken: '#ffd24a' };
```

```js
  // What the maps show: every site once Hesper has told of them, and any found before that.
  marks() {
    const out = [];
    for (const id of TWELVE_ORDER) {
      const s = this.sites?.get(id);
      if (!s || (!this.told && !this.revealed.has(id))) continue;
      const m = { id, x: s.x + 0.5, z: s.z + 0.5 };
      if (this.taken.includes(id)) out.push({ ...m, color: COLOURS.taken, label: `${TWELVE[id].seal} ✓` });
      else if (this.revealed.has(id)) out.push({ ...m, color: COLOURS.revealed, label: `${LORE[id].name} · ${TWELVE[id].seal}` });
      else out.push({ ...m, color: COLOURS.unknown, label: `? ${countryName(id)}` });
    }
    return out;
  }

  // The compass shows only the next seal, once told.
  compassMark() {
    const s = this.told && !this.done && this.next ? this.sites?.get(this.next) : null;
    return s ? { x: s.x + 0.5, z: s.z + 0.5, color: this.revealed.has(this.next) ? COLOURS.revealed : COLOURS.unknown } : null;
  }

  // The journal's Seals tab: one row to each, in the order of levels, hidden until told or found.
  journalRows() {
    return TWELVE_ORDER.filter((id) => this.told || this.revealed.has(id)).map((id) => {
      const t = TWELVE[id], name = LORE[id].name;
      if (this.taken.includes(id)) return { id, state: 'taken', title: `${t.seal}: ${name}`, lines: [t.text] };
      if (this.revealed.has(id)) return { id, state: 'revealed', title: `${t.seal}: ${name}`, lines: ['Not yet taken'] };
      return { id, state: 'unknown', title: `Somewhere in the ${countryName(id)}`, lines: [] };
    });
  }
```

- [ ] **Step 4: Show them**

- `bigmap.js`, after the territories' markers: `for (const m of g.twelve.marks()) this.marker(m.x, m.z, m.color, m.label);`
- `minimap.js`, after the territories' markers: `for (const m of g.twelve.marks()) this.marker(m.x, m.z, m.color);`
- `compass.js`, after the camp pip:

```js
    const seal = g.twelve.compassMark(); // the next of the Twelve's seals
    if (seal && Math.hypot(seal.x - p.x, seal.z - p.z) > 3) pip(seal.x, seal.z, seal.color, false);
```

- `journal-facts.js` `creatureWhere`:

```js
export function creatureWhere(spec, lore, known) {
  const great = isGreat(spec.tier), land = spec.biome ? `the ${BIOMES[spec.biome].name}` : null;
  if (spec.twelve) return known ? `Guards the ${TWELVE[lore === LORE[spec.kind] ? spec.kind : kindOf(lore)].seal} in ${land}` : `Something great guards a seal in ${land}.`;
  ...
```

  `creatureWhere` is given the spec and the lore, not the kind. Add the kind as an optional fourth parameter, `creatureWhere(spec, lore, known, kind)`, and pass it from `journal.js` where it is called. Then in the test call `creatureWhere(MYTHICS.sphinx, LORE.sphinx, true, 'sphinx')`. The Twelve line becomes:

```js
  if (spec.twelve && kind) return known ? `Guards the ${TWELVE[kind].seal} in ${land}` : `Something great guards a seal in ${land}.`;
```

  Update the two test calls in Step 1 to pass `'sphinx'` as the fourth argument.
- `journal.js`:
  - add `['seals', 'Seals']` to the tab list, with `else if (this.tab === 'seals') this.seals(body);`;
  - the method:

```js
  // The seals of the Twelve: a tally, then one row to each, in the order of their guardians' levels.
  seals(body) {
    const t = this.game.twelve, rows = t.journalRows();
    body.append(el('h3', '', `Seals taken: ${t.taken.length} of 12`));
    if (!rows.length) return void body.append(el('p', 'where', 'Hesper has not yet told you of the seals.'));
    const grid = el('div', 'grid places');
    for (const r of rows) {
      const p = el('article', 'place' + (r.state === 'unknown' ? ' blank' : ''));
      const text = el('div', 'text');
      text.append(el('h4', '', r.title));
      for (const line of r.lines) text.append(el('p', r.state === 'taken' ? 'lore' : 'where', line));
      p.append(text);
      grid.append(p);
    }
    body.append(grid);
  }
```

  - the places line (`Mythical creatures:`) becomes `'Great creatures: ' + rare.join(', ')`.
- `creature-tip.js:241`: `note: TWELVE[enemy.kind] ? \`One of the Twelve: it guards the ${TWELVE[enemy.kind].seal}\` : lore.strong ?? (isGreat(tier) ? 'Great creature.' : ''),` (import `TWELVE`).

- [ ] **Step 5: Run the UI suites**

Run: `npx vitest run tests/twelve.test.js tests/ui.test.js tests/bigmap.test.js tests/hover.test.js`
Expected: PASS. In `ui.test.js` the existing `creatureWhere(ENEMY_KINDS.kraken, LORE.kraken, false)` now reads "Something great guards a seal in the Open Ocean." if `kraken` is passed as the kind. It is not passed, so the old line holds. Leave it.

- [ ] **Step 6: Commit**

```bash
git add src/game/twelve.js src/ui/bigmap.js src/ui/minimap.js src/ui/compass.js src/ui/journal.js src/ui/journal-facts.js src/ui/creature-tip.js tests/twelve.test.js
git commit -m "The Twelve on the maps and compass, a Seals tab in the journal, and the guardians' hover note"
```

---

### Task 9: Seal stones you can see, and the Use word

**Files:**
- Modify: `src/render/homestead.js:150` (models), `src/render/chunks.js:357-370,436-460` (draw by look), `src/main.js:943-951,1009` (Use word)
- Test: `tests/twelve.test.js` (append)

**Interfaces:**
- Consumes: `TWELVE_ORDER`, `MYTHICS[id].tint`; the stone object `{ t: 'seal_stone', guardian, look }`.
- Produces: `sealModel(obj) -> 'seal_stone:<id>:<look>'`, exported from `render/homestead.js`. Models `seal_stone:<id>:lit|open|dark` for each of the Twelve, and `standing_stone`.

- [ ] **Step 1: Write the failing test**

```js
import { buildModels } from '../src/render/models.js';
import { sealModel } from '../src/render/homestead.js';

describe('the seal stones are drawn', () => {
  it('in three looks for each of the Twelve, with standing stones', () => {
    const M = buildModels();
    for (const id of TWELVE_ORDER) for (const look of ['lit', 'open', 'dark']) expect(M.get(`seal_stone:${id}:${look}`), `${id} ${look}`).toBeTruthy();
    expect(M.get('standing_stone')).toBeTruthy();
    expect(sealModel({ t: 'seal_stone', guardian: 'sphinx' })).toBe('seal_stone:sphinx:lit');
    expect(sealModel({ t: 'seal_stone', guardian: 'sphinx', look: 'dark' })).toBe('seal_stone:sphinx:dark');
  });
});
```

(Check how `tests/models.test.js` builds the model map; if `buildModels` is not the name, use the one it uses.)

- [ ] **Step 2: Run and see it fail**

Run: `npx vitest run tests/twelve.test.js -t "seal stones are drawn"`
Expected: FAIL.

- [ ] **Step 3: Build the models**

In `homestead.js`, after the camp tent:

```js
  // A seal of the Twelve: a carved monolith on a round dais, with a sigil in its guardian's colour.
  // Lit while the guardian lives, flared bright once it has fallen, dark once the seal is taken.
  const granite = (x, y, z) => ((x * 3 + y + z * 5) % 4 ? 0x7c7a80 : 0x6c6a71);
  const lighter = (c, k) => { const ch = (s) => Math.min(255, Math.round(((c >> s) & 255) + (255 - ((c >> s) & 255)) * k)); return (ch(16) << 16) | (ch(8) << 8) | ch(0); };
  const sigil = [[5, 9], [4, 10], [6, 10], [5, 11], [5, 12], [4, 13], [6, 13], [5, 14]]; // [x, y] on the face
  for (const id of TWELVE_ORDER) {
    for (const look of ['lit', 'open', 'dark']) {
      const v = new Vox();
      for (let x = 0; x <= 10; x++) for (let z = 0; z <= 10; z++) if (Math.hypot(x - 5, z - 5) <= 5.4) v.set(x, 0, z, granite(x, 0, z)).set(x, 1, z, Math.hypot(x - 5, z - 5) <= 4.4 ? granite(x, 1, z) : 0x5d5b62);
      v.box(3, 2, 4, 7, 16, 6, granite).box(4, 17, 4, 6, 17, 6, granite);
      const glow = look === 'dark' ? 0x4a484e : look === 'open' ? lighter(MYTHICS[id].tint, 0.55) : MYTHICS[id].tint;
      for (const [x, y] of sigil) v.set(x, y, 7, glow).set(x, y, 3, glow);
      if (look === 'open') v.box(4, 18, 4, 6, 18, 6, lighter(MYTHICS[id].tint, 0.8));
      add(`seal_stone:${id}:${look}`, v);
    }
  }
  add('standing_stone', new Vox().box(1, 0, 1, 3, 6, 3, granite).box(2, 7, 2, 2, 7, 2, granite));
```

At the top of `homestead.js`, import `TWELVE_ORDER, MYTHICS` from `../game/mythics.js` and export:

```js
// The model of a seal stone, by its guardian and its look (see game/twelve.js).
export const sealModel = (obj) => `seal_stone:${obj.guardian}:${obj.look ?? 'lit'}`;
```

The model scale follows the tent's. If the stone stands too tall or short beside the player (1.7 tiles), adjust the monolith's height (`16`) once it has been looked at in the browser (Task 10).

- [ ] **Step 4: Draw it by its look**

In `chunks.js`, in the ground path, before `} else if (obj.placed && obj.t !== 'flower') {`:

```js
        } else if (obj.t === 'seal_stone') {
          add(sealModel(obj));
          if ((obj.look ?? 'lit') !== 'dark') c.fires.push({ x: px, y: y + 1.2, z: pz, lantern: obj.look !== 'open' });
```

Do the same in `piece()` (the storey path) only if a seal stone can stand on a storey. It cannot (sites are ground-level), so leave `piece()` alone. Import `sealModel`.

- [ ] **Step 5: The Use word**

`main.js`:
- in `objectUseVerb`: `if (obj.t === 'seal_stone') return game.twelve.useWord(obj.guardian);`
- add `'seal_stone'` to `USABLE`.

- [ ] **Step 6: Run the tests**

Run: `npx vitest run tests/twelve.test.js tests/models.test.js`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/render/homestead.js src/render/chunks.js src/main.js tests/twelve.test.js
git commit -m "Seal stones: a monolith with its guardian's sigil, lit, flared open, or dark once taken"
```

---

### Task 10: README, the whole suite, the browser, the pull request

**Files:**
- Modify: `README.md` (features), `.claude/launch.json` (a dev server entry on an unused port)

- [ ] **Step 1: README**

- Under **Story or Exploration**, replace the last sentence with: "...It ends with the tale of the Unmade Titan, the twelve seals and the Twelve who guard them, and marks the Twelve's sites on your map."
- Add a new bullet after it:
  "- **The Twelve:** one great creature of each country guards a seal of the Unmade Titan at a fixed site of its own, from the Griffin (Mythical I, level 500) to the Fire dragon (Mythical V, level 940). Their sites show as **?** on the world map once Hesper has told of them, and are found by coming within 60 tiles. Slay a guardian (it never comes back), then Use its seal stone to take the seal. The HUD names the next, gentlest seal; bring all twelve back to Hesper to close the chapter."
- In **Creatures**, add a sentence on the ladder: "Above Unique the tiers run Legendary I to III (levels 150 to 499), Mythical I to V (the Twelve only, 500 to 949), Abomination (the Behemoth and the three greatest denizens, 950 to 999) and Absolute (the Unmade Titan, 1000). The 24 country creatures that are not of the Twelve are Legendary."

- [ ] **Step 2: Full suite**

Stop any dev server first. Run (PowerShell, at `D:\...`): `npx vitest run`
Expected: every suite passes except the known flaky timing tests named in the memory notes (re-run any that fail under load, alone). Fix real failures before going on.

- [ ] **Step 3: Browser check**

Add to `.claude/launch.json` an entry named `twelve` running `npx vite --port 5191 --host 127.0.0.1` (pick a port no other entry uses). Start it with `preview_start`, and open `http://castle.localhost:5191/?play`. Check, with a test world:
- the **?** marks appear on the world map once the prologue is done (set it through the console: `game.story.done = true`, `game.emit('story')`);
- standing within 60 tiles reveals a site and toasts;
- the guardian is at its site;
- slaying it (lower its hp from the console) opens the stone (a brighter sigil and glow);
- Use reads **Take the seal** and takes it;
- the HUD line reads `The Twelve · 1/12`;
- the journal's Seals tab lists it;
- the hover tip on a guardian reads "Mythical I creature · Lv 500" with the Twelve note.

Take a screenshot of the map and of a seal stone.

- [ ] **Step 4: Commit and open the pull request**

```bash
git add README.md docs/superpowers/plans/2026-11-30-the-twelve.md
git commit -m "README: the Twelve and the new tier ladder"
git push -u origin claude/objective-heyrovsky-5e9e1a
gh pr create --base main --title "The Twelve: seals, guardians and a new tier ladder" --body "..."
```

The body summarises the spec's sections as built and lists the plan's own decisions, ending with the attribution line.
