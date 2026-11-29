# Inclusive Character Creator and Wardrobe Design

## Intent

Make character creation feel generous, expressive, and welcoming without dividing features into masculine or feminine choices. Clothing should also become a meaningful survival-crafting collection: twenty distinct outfit designs can be crafted, worn for a small fixed benefit, and permanently unlocked as cosmetic appearances.

The goal is freedom first. A player may use any body shape, height, hair, facial hair, face detail, colour, accessory, and clothing style together. No option is labelled or restricted by gender. Crafting an outfit gives the player both a useful physical garment and permanent access to its appearance, so fashion never has to be sacrificed for a preferred stat build.

## Goals

- Expand the free character creator with more body, hair, face, clothing, and colour choices.
- Keep all appearance controls gender-neutral and freely combinable.
- Add twenty named craftable outfits distributed from Normal through Mythic rarity.
- Give every outfit a visible silhouette or detail, not only a different colour.
- Make each crafted outfit a physical wearable item with a modest, fixed gameplay benefit.
- Permanently unlock an outfit's cosmetic appearance the first time it is crafted or obtained.
- Let players apply any unlocked appearance independently of the outfit whose benefit they currently wear.
- Preserve old saves and existing armor, bags, climate gear, and enhancement rules.
- Keep the creator usable on desktop and phone.

## Non-goals

- No binary gender selector, pronoun system, romance system, or gender-locked content.
- No paid cosmetics, random loot boxes, or time-limited outfits.
- No replacement of the existing armor system.
- No character-stat advantage chosen at initial creation.
- No realistic cloth simulation or high-poly character rebuild.

## Anti-goals

- Do not make the strongest outfit the only visually desirable one.
- Do not hide basic representation behind late-game resources.
- Do not describe body types, hair, facial hair, colours, or outfits as belonging to one gender.
- Do not silently delete or reinterpret an old saved look.
- Do not add twenty near-identical recolours and call them twenty designs.

## Existing Constraints

The current creator already stores a gender-neutral `look` object and renders a live voxel preview. It exposes body build and height, ten hairstyles, facial hair, facial details, free garment colours, and accessories. `PlayerModel` owns the same appearance in the world. Existing wearable gear uses four armor slots and supplies defense, climate protection, storage, or one fixed stat. Crafting is recipe-driven and already has a Clothing tab.

The wardrobe therefore extends these systems rather than creating a second character renderer or replacing armor. Existing dirty changes in `src/game/vehicle-rules.js` and `tests/vehicle-scale.test.js` are unrelated and must remain untouched.

## Approaches Considered

### Cosmetic wardrobe only

Each recipe would unlock an appearance with no physical or mechanical value. This maximizes visual freedom but underuses the game's gathering and gear systems.

### Stat-bearing clothing only

Each outfit would be a normal wearable with rarity-scaled stats. This makes crafting tangible, but it pressures players to wear a particular look for its numbers.

### Permanent pattern unlocks only

Crafting a pattern would add an option to the editor and consume or discard the crafted object. This keeps inventory tidy, but the reward feels less like something the character made and owns.

### Selected: layered wardrobe

Combine all three. Every design is a craftable physical outfit. Wearing it in a dedicated outfit slot grants its fixed, modest benefit. Obtaining it permanently unlocks its visual design. The character editor can then apply any unlocked design as a cosmetic override, independent of the physical outfit providing the benefit. This gives crafting substance, progression value, and full fashion freedom.

## Character Creator

The existing Body, Hair, Face, and Outfit tabs remain. Their language stays neutral and direct.

Free creator improvements:

- Body: add `broad` and `soft` builds alongside slim, average, and stocky; retain three heights.
- Hair: add locs, waves, undercut, and twin braids; all hairstyles and facial-hair choices remain available together.
- Face: add vitiligo, beauty mark, and under-eye paint/details; expand eye and natural/fantasy colour palettes.
- Outfit basics: add a separate starter cut control with six free silhouettes: Trail Shirt, Layered Tunic, Work Apron, Long Coat, Wrapped Top, and Field Vest.
- Colours: expand top, lower garment, boots, and accent palettes. Colour choice remains independent from outfit silhouette.
- Controls: add clearly labelled `Undo`, `Redo`, `Randomize`, and `Reset` actions. Randomize must draw from all free options without gender assumptions.
- Accessibility: every swatch gets a useful accessible name; active choices expose selected state; tabs and cards work by keyboard; rarity is never conveyed by colour alone.

`Trail Shirt` is the legacy/default cut and reproduces the current shirt-and-trousers silhouette exactly. Old saves therefore look unchanged until their owner chooses a different cut.

The palette additions use the existing numeric colour storage. Add these stable named values to the accessible colour-name map (existing values also receive names):

| Palette | Added named colours |
| --- | --- |
| Skin | Porcelain `#ffe8d6`, Deep umber `#2b190f` |
| Hair | Rose gold `#c77d66`, Teal `#278b8b`, Lavender `#a78bdb`, Midnight `#17223b` |
| Eyes | Hazel `#8b6f3d`, Ice `#b9e8f5`, Rose `#cf6688`, Gold `#e1b83b`, Violet `#7357b8` |
| Top | Sage `#88a96b`, Sky `#78aee8`, Rose `#c96f88`, Plum `#6d4778`, Sand `#c9a96e`, Charcoal `#353941` |
| Lower garment | Navy `#263a59`, Olive `#59633b`, Rust `#8f4935`, Plum `#57364f`, Cream `#d9cdb0`, Charcoal `#353941` |
| Boots | Sand `#b58b5d`, Forest `#405942`, Navy `#263a59`, Plum `#57364f` |
| Accent | Mint `#72c7a6`, Sky `#78aee8`, Rose `#d8789b`, Gold `#e1b83b`, Lavender `#a78bdb`, Charcoal `#353941` |

Undo/Redo history is local to the current editor mount and records completed appearance actions, not text-name keystrokes. A swatch/card choice is one step, Randomize is one atomic step, and `Reset to default` is one atomic step that restores `DEFAULT_LOOK`. Reset is undoable. Mounting a different character starts a fresh history; reopening the same character starts from its then-current saved look with empty history.

The creation screen may show the twenty craftable designs as a collection preview, but a new character cannot select them. In an existing world, the same Character menu receives that world's unlocked wardrobe and lets the player preview and apply unlocked designs. Locked designs show name, rarity, and `Craft in this world to unlock` rather than disappearing.

## Wardrobe Data Model

Add a data-driven outfit catalogue. Every entry contains:

- stable id and display name;
- rarity and its text label;
- recipe and required station;
- fixed perk stat and value;
- primary, secondary, and accent colours;
- a visual-detail id describing voxel additions such as collar, sash, apron, coat tails, shoulder wrap, crystal trim, or glow;
- short description.

`character.look.outfit` stores the applied cosmetic design id, or `starter:<cut>` for a free silhouette. Unknown or locked values normalize to the default starter cut. Save data gains:

- `wardrobe`: an array/set of permanently unlocked outfit ids;
- `outfit`: the physical item in a new single outfit equipment slot.

Old saves receive an empty wardrobe, no equipped outfit, and the default starter silhouette without changing their existing colours or features.

The visual renderer resolves appearance in this order:

1. the player's chosen base colours and free starter cut;
2. the selected unlocked cosmetic outfit, if any;
3. existing armor pieces over the outfit;
4. held tools, damage tint, and other temporary effects.

Armor continues to hide only the hair/accessory parts it already hides. The outfit slot never replaces the head, body, feet, or back armor slots.

## The Twenty Craftable Designs

Rarity controls recipe difficulty and perk strength, not visual quality. Every tier has attractive options.

| Rarity | Outfit | Visual identity | Physical perk |
| --- | --- | --- | --- |
| Normal | Forager's Wrap | Cross-body wrap and herb pockets | +1 agility |
| Normal | Hearthworker Apron | Full apron and rolled sleeves | +1 vitality |
| Normal | Reedwalker Set | Reed collar and tied trouser cuffs | +1 endurance |
| Normal | Trailhand Vest | Short vest and utility belt | +1 strength |
| Uncommon | Mossbound Tunic | Layered moss capelet and leaf trim | +2 hardiness |
| Uncommon | Copperstitch Coat | Copper fasteners and long coat tails | +2 vitality |
| Uncommon | Tidecaller Garb | Split sash and wave-pattern shoulders | +2 endurance |
| Uncommon | Emberweave Robe | Ember edging and asymmetric mantle | +2 strength |
| Rare | Frostwarden Mantle | Fur-lined mantle and high collar | +3 hardiness |
| Rare | Duneveil Wanderer | Draped shoulder veil and waist wraps | +3 endurance |
| Rare | Wildwood Ranger | Hooded half-cape, bracers, and belt | +3 agility |
| Rare | Ironroot Artisan | Reinforced apron, gloves, and buckles | +3 strength |
| Epic | Stormglass Regalia | Jagged crystal trim and bright sash | +4 endurance |
| Epic | Moonpetal Formal | Petal coat panels and luminous brooch | +4 agility |
| Epic | Ashen Vanguard | Broad shoulder guard and split battle coat | +4 vitality |
| Epic | Deepcurrent Suit | Ribbed sea panels and fin-like cuffs | +4 hardiness |
| Legendary | Sunkeeper Vestments | Sunburst collar and layered gold panels | +5 vitality |
| Legendary | Nightbloom Ensemble | Star-speckled cape and bloom shoulders | +5 agility |
| Mythic | Worldheart Raiment | Living vine trim, crystal heart, soft pulse | +6 hardiness |
| Mythic | Skyfire Sovereign | Winged mantle, ember crown trim, soft glow | +6 strength |

The fixed perks use the existing five-stat language and feed into the existing effective-stat calculation, but do not add armor defense, climate protection, or storage. Only the physical outfit in the outfit slot grants its perk. Cosmetic selection never grants a perk.

Physical outfits have no durability and cannot receive the existing three-rank gear enhancements. Their listed rarity perk is fixed. This preserves existing enhancement behavior for protective armor while preventing a second rarity ladder from stacking on the wardrobe.

## Crafting and Unlock Flow

- All twenty recipes appear in the Clothing crafting tab, grouped and sorted by rarity.
- Normal recipes use common fiber, wood, fleece, or leather and require hand crafting or a workbench.
- Uncommon and Rare recipes introduce copper, biome materials, and workbench/campfire dependencies.
- Epic recipes use iron, rimeglass, emberglass, or creature materials.
- Legendary and Mythic recipes use deterministic late-game materials and existing creature trophies, but never chance-based crafting.
- Recipe rows show rarity text, the outfit preview, ingredients, station, and the fixed physical perk.
- Crafting or otherwise receiving an outfit records its id in `wardrobe` immediately and shows `Design unlocked: <name>` once.
- Right-click or Shift-click equips the physical item into the outfit slot. The prior physical outfit returns to inventory when space permits.
- The wardrobe panel inside the Character menu applies any unlocked cosmetic design. `Use equipped appearance` is a shortcut, not a requirement.
- Dropping, losing, or unequipping the physical item does not remove the permanent cosmetic unlock.
- Duplicate outfits remain valid physical items and can be stored or traded if those systems allow it.

Exact recipes are deterministic and shapeless. Every outfit produces one item. `Hand` means no station; every other recipe requires a workbench.

| Outfit | Station | Ingredients |
| --- | --- | --- |
| Forager's Wrap | Hand | 3 fiber, 1 flower |
| Hearthworker Apron | Hand | 3 fiber, 1 leather |
| Reedwalker Set | Hand | 3 fiber, 1 kelp |
| Trailhand Vest | Workbench | 3 fiber, 1 leather, 1 wood |
| Mossbound Tunic | Workbench | 4 fiber, 2 flower, 1 hide |
| Copperstitch Coat | Workbench | 4 fiber, 2 leather, 1 copper bar |
| Tidecaller Garb | Workbench | 4 fiber, 2 kelp, 1 pearl |
| Emberweave Robe | Workbench | 4 fiber, 2 coal, 1 emberglass |
| Frostwarden Mantle | Workbench | 4 fleece, 2 hide, 2 rimeglass |
| Duneveil Wanderer | Workbench | 5 fiber, 2 leather, 1 crystal |
| Wildwood Ranger | Workbench | 4 fiber, 2 leather, 1 gloom shard, 1 feather |
| Ironroot Artisan | Workbench | 4 leather, 2 fiber, 2 iron bars |
| Stormglass Regalia | Workbench | 4 fiber, 2 crystal, 2 rimeglass, 1 iron bar |
| Moonpetal Formal | Workbench | 4 fiber, 3 flowers, 1 pearl, 1 silver bar |
| Ashen Vanguard | Workbench | 4 leather, 2 emberglass, 2 iron bars, 1 brute tusk |
| Deepcurrent Suit | Workbench | 4 fiber, 2 coral, 2 pearls, 1 snapper fang |
| Sunkeeper Vestments | Workbench | 4 fiber, 2 gold bars, 2 crystals, 1 feather |
| Nightbloom Ensemble | Workbench | 4 fiber, 2 silver bars, 2 gloom shards, 1 diamond |
| Worldheart Raiment | Workbench | 4 fiber, 1 starmetal bar, 1 diamond, 1 rimeglass, 1 golem core, 1 flower |
| Skyfire Sovereign | Workbench | 4 fiber, 1 starmetal bar, 1 diamond, 1 emberglass, 1 golem core, 1 feather |

## UI Presentation

The creator's Outfit tab becomes two sections:

1. `Starter clothes` contains the six free cuts and the existing colour controls.
2. `Crafted wardrobe` is a responsive card grid with All, Normal, Uncommon, Rare, Epic, Legendary, and Mythic filters.

Each outfit card shows a small rendered preview or icon, name, rarity text, perk, and one of `Locked`, `Preview`, `Apply`, or `Applied`. Players may preview locked outfits on the model, but leaving preview restores the actually applied look. This makes progression visible without pretending the outfit is already owned.

The inventory's worn area gains one `Outfit` slot visually separated from protective armor. Its tooltip states that its perk is active while its appearance can be changed in Character. Rarity badges use both words and consistent border motifs so colour-blind players can read the hierarchy.

## Visual Implementation

Extend `PlayerModel` with reusable optional outfit meshes rather than twenty independent character rigs. A small library of voxel parts—collars, sleeves, vest panels, sash, belt, apron, coat tails, capelets, shoulder pieces, cuffs, trim, brooch, crown trim, and glow crystals—can be combined by catalogue data. Each design must use at least one silhouette-changing part and a distinct palette.

Item icons use compact folded-garment or mannequin models generated from the same catalogue colours and rarity trim. The renderer keeps one shared material strategy consistent with the game's current voxel art and avoids per-frame geometry creation.

## Balance

- Perk value follows rarity: Normal +1, Uncommon +2, Rare +3, Epic +4, Legendary +5, Mythic +6.
- Each outfit grants exactly one of the five existing stats.
- Rarity does not add defense and does not replace armor, so the new slot broadens builds without invalidating climate gear.
- The catalogue distributes perks so no single stat owns all high-rarity options.
- Recipes are deterministic and visible from the start; inaccessible ingredients communicate long-term goals.

## Testing and Acceptance

Automated tests must prove:

- every look field has a valid default and is offered exactly once;
- all new body, hair, face, starter-cut, and colour options normalize and randomize safely;
- every outfit has a unique id, valid rarity, valid stat, correct tier value, valid recipe ingredients/station, and a visual-detail definition;
- there are exactly twenty craftable outfits and all six rarity tiers are represented;
- crafting/receiving an outfit permanently unlocks its cosmetic design exactly once;
- cosmetic selection never grants stats;
- only the equipped physical outfit grants its fixed perk;
- outfit equip, swap, save, reload, inventory-full refusal, and legacy-save migration work;
- existing armor stats, enhancement, warmth/cooling, bag capacity, and defense remain unchanged;
- locked cosmetic ids from malformed saves normalize safely.

Browser checks must cover:

- desktop and phone creator layouts;
- keyboard navigation and selected-state announcements;
- a free starter look using unrestricted hair/facial-hair/body combinations;
- locked preview and unlocked apply flows;
- visible differences among at least one outfit from every rarity;
- the dedicated outfit equipment slot and its stat display;
- armor rendering correctly over cosmetic outfits.

## Builder Calls

- Store rarity as a stable lowercase id and render a localized display label.
- Treat unlock state as per-world because character appearance is saved per world today.
- Unlock on item acquisition through the central inventory/crafting path so future loot or trade rewards behave consistently.
- Keep cosmetics and physical perk state separate even when equipping an outfit automatically suggests its appearance.
- Build reusable voxel detail combinations; do not author twenty duplicated character classes.
- Add mythic-creature loot to Legendary/Mythic recipe inputs only if a future loot-table change introduces stable, creature-specific trophies. The current recipes use existing deterministic late-game materials and common creature trophies so the feature does not invent a second loot project.


