# Survival Checkpoints, Real-Scale Vehicles, and Gear Progression

## Intent

Make death recovery, vehicles, and wearable gear feel like connected survival systems rather than isolated conveniences. New worlds should begin somewhere genuinely random but playable; death should return the player to the place they most recently made meaningful progress; vehicles should have believable scale, fuel, damage, and repair; and armor should create visible character builds through fixed, tiered stats and enhancement.

## Goals

- Start every new world at a safe random wilderness location rather than deliberately routing the player to a castle gate.
- On faint/death, wake at the most recently established valid campsite, morning position, or sleep point, with the original start as the final fallback.
- Give every vehicle a believable player-relative footprint, persistent condition, and—where powered—persistent fuel.
- Add one craftable real-game light aircraft. The development shortcut spawns the same aircraft with unlimited fuel.
- Give wearable gear fixed stat bonuses that grow by tier and can be enhanced through three ranks.
- Update the README with fresh screenshots that show the new first-person, vehicle, gear, crafting, map, and phone experiences.

## Non-goals

- No separate petrol, diesel, aviation fuel, battery, and steam simulation.
- No individual vehicle-component damage, tire pressure, engine temperature, or collision deformation.
- No randomized armor affixes or loot rolls.
- No multiple aircraft classes in this update.
- No permadeath or destruction of a vehicle at zero condition.

## Anti-goals

- A random spawn must never put the player in water, a harsh region, a settlement obstruction, or on blocked ground.
- Fainting must not record the place of death as the new morning checkpoint.
- A vehicle must never consume fuel while parked or merely idling in the render loop.
- Old saves must load without missing-field crashes and without losing vehicles, gear, inventory, or progress.
- Gear bonuses must not spend permanent stat points or silently change the saved base stats.

## Chosen Approach

The user selected the balanced survival approach: data-driven state on the existing `Game`, `ITEMS`, and `VEHICLES` definitions; one shared fuel-canister economy; one generic repair kit; fixed armor bonuses with three enhancement ranks; and one real-scale light aircraft available in both the shipped game and development mode. This keeps the systems legible without turning the game into a detailed maintenance simulator.

Alternatives considered:

- A lightweight version using coal directly, one upgrade rank, and cosmetic-only scale was rejected because it would not deliver meaningful progression or believable vehicles.
- A full simulation with per-engine fuels, component damage, collisions, and several aircraft classes was rejected because it would dominate the survival game and multiply content work.

## Random Start and Recovery Checkpoints

### New-world start

`pickSpawn()` returns the safe result of the existing random wilderness search directly. The safety rules remain: gentle meadow/autumn/blossom/pine ground, no water/shore/rugged land/object, outside the frozen and volcanic regions, with nearby trees, fresh water, and sea access. Castle proximity is no longer part of selection.

The world seed does not determine the exact starting location; starting a new save chooses a fresh safe location, while loading a save preserves its recorded start.

### Checkpoint records

The player save owns three independent records:

- `camp`: recorded when the player places a campfire or uses a player-placed campfire; the wake tile is a valid unblocked neighbor of that fire.
- `morning`: recorded at the player's current safe position when time naturally crosses into a new day.
- `sleep`: recorded beside the bed after a successful sleep, including its storey.

Each record stores `{ x, z, l, day, order }`. A monotonic saved `checkpointOrder` identifies which happened most recently even when several occur on the same day.

At faint/death, choose the valid record with the greatest `order`. A camp is valid only while its campfire still exists; a sleep record is valid only while its bed and supporting floor still exist; a morning record is valid while its tile remains safe. Invalid records are skipped in recency order, then the original spawn is used. The faint-triggered morning does not create a new morning record.

The existing lost-pack behavior remains unchanged. The wake notice names `your campsite`, `your morning camp`, `your bed`, or `your original start`.

## Vehicle Scale and Footprints

One world tile is treated as approximately one metre. Finished vehicles target these overall lengths (and proportional widths/heights):

| Vehicle | Target length |
| --- | ---: |
| Motorbike | 2.2 m |
| Trail buggy | 3.2 m |
| Tractor | 4.0 m |
| Motor car | 4.5 m |
| Boat | 5.0 m |
| Tank | 6.5 m |
| Submarine | 8.0 m |
| Light aircraft | 9.0 m, about 11 m wingspan |

Per-kind model scale and footprint data live beside the vehicle definition. Rendering uses the same scale for complete and in-progress builds. Placement and movement clearance use each vehicle's half-width/half-length instead of treating every vehicle as a point. Inventory icons retain their existing compact scale.

The aircraft is rebuilt as a recognizable light propeller plane with cockpit, landing gear, tail, and wings. It becomes a normal frame-and-parts vehicle with recipes, saving, boarding, landing, and pickup behavior. The development `P` shortcut spawns or removes this same plane without requiring parts.

## Fuel

- Sailboat: no fuel.
- Trail buggy, submarine, motorbike, car, tractor, tank, and aircraft: powered and fuelled.
- Each vehicle save gains `fuel`; missing legacy values migrate to a full tank.
- Capacity and burn-per-metre are data-driven per kind. A full tank should provide roughly 8–12 minutes of normal travel; larger/heavier vehicles burn faster.
- Fuel is deducted only from actual horizontal movement accepted by the game. Aircraft also burns a small amount while climbing.
- At zero fuel, movement/climb is refused and a throttled message explains why; steering/look and dismount still work.

An empty canister is crafted at a workbench from two iron bars. Combining an empty canister with three coal at a campfire produces a full fuel canister. Using a full canister beside a powered vehicle fills one canister's worth up to capacity and returns the empty canister.

The game receives an explicit runtime `dev` capability from `main.js`. In development mode vehicle fuel is displayed as unlimited and never decremented; production builds always use saved fuel. Tests inject this capability rather than reading bundler globals inside the game rules.

## Vehicle Condition and Repair

Every complete vehicle stores `hp`; missing legacy values migrate to that kind's `maxHp`. Unfinished frames do not take combat damage.

While riding, hostile melee/projectile/environmental damage is split between vehicle and player according to the vehicle's protection. Open vehicles absorb a small share, enclosed vehicles absorb half, and the tank retains its strong protection while taking the absorbed damage itself. Damage produces a vehicle hit event and updates the HUD.

At zero condition the vehicle becomes disabled, stops moving, and safely ejects the rider to the nearest valid position. It remains in the world and can be repaired. A repair kit is crafted at a workbench from one iron bar, one wood, and two fiber. Using a kit beside a damaged vehicle restores 25% of its maximum condition; it cannot be wasted on a full-condition vehicle.

While riding, the HUD shows compact `Fuel` and `Condition` meters. Non-powered vehicles omit Fuel. Nearby interaction text reports `Refuel`, `Repair`, `Board`, or the reason the vehicle cannot move.

## Gear Stats and Enhancement

Permanent class/level stats remain in `Progress.stats`. Worn item bonuses are summed separately by `Game.gearStats`; effective vitality, endurance, hardiness, strength, and agility are base plus gear. Derived health, stamina, needs drain, damage, and movement speed use effective stats. The character sheet displays base and gear separately, for example `Strength 6 (+2 gear)`.

Fixed families:

| Family / tier | Fixed identity |
| --- | --- |
| Woven, tier 1 | Agility |
| Leather, tier 2 | Vitality on tunic; Agility on cap and boots |
| Fur, tier 2 | Hardiness plus existing warmth |
| Crystal heat gear, tier 3 | Endurance plus existing heat protection |
| Copper armor, tier 3 | Vitality on chest; Strength on helmet and boots |
| Diving mask, tier 2 | Endurance plus existing air bonus |
| Bags | Storage/environment properties only; no combat stat |

Tier 1 pieces grant +1 to their listed stat. Tier 2 pieces grant +2. Tier 3 pieces grant +3. Body pieces remain more defensive but do not multiply the stat bonus again.

Wearable items gain an enhancement rank `u` from 0 to 3. Each rank adds +1 to that item's listed stat, so a tier-3 copper helmet at `+2` grants +5 Strength. Enhancement does not alter permanent stats and survives saving, swapping, dropped packs, and storage.

The existing Enhance tab supports either the held tool/weapon or a selected wearable slot. Armor upgrades are deterministic and sequential:

- `+1`: one copper bar and one crystal.
- `+2`: two iron bars and one golem core.
- `+3`: one rimeglass, one emberglass, and one golem core.

The UI shows current rank, resulting stat, exact cost, and disables an already-maxed or unaffordable upgrade. Tool/weapon enhancements continue to work as before.

When max health or stamina falls because gear is removed, current values clamp to the new maxima; equipping gear does not heal or refill the newly added capacity.

## Save Compatibility

- Checkpoint records default from the legacy bed/start state without relocating the player on load.
- Legacy complete vehicles receive full fuel and full condition once; subsequent saves preserve current values.
- Legacy aircraft remains excluded only if it was the old transient dev plane. The new aircraft is saved normally.
- Wearables without `u` behave as rank 0.
- Unknown or malformed checkpoint, fuel, HP, and enhancement values are clamped or ignored rather than crashing load.

## README and Screenshots

After implementation, run the game in a real browser and replace the current screenshot set with fresh deterministic captures. The README gallery will include:

- landscape/world and castle/village views;
- first-person view with crosshair and held item;
- real-scale vehicle lineup or a clear aircraft scene with Fuel/Condition HUD;
- inventory/crafting Vehicles tab;
- character sheet showing a gear bonus;
- Enhance tab showing an armor upgrade;
- world map;
- phone landscape view with the first-person button beside fullscreen.

Screenshots live under `docs/screenshots/`, use descriptive names, avoid debug overlays except where the development setup is required to arrange a scene, and are checked at their rendered README size for legibility.

## Verification

- Unit tests cover spawn safety/randomness, checkpoint recency and invalid fallbacks, save migration, fuel consumption/refusal/dev infinity, damage/ejection/repair, vehicle footprints, effective gear stats, upgrade costs/ranks, and clamping after unequip.
- Full Vitest suite and production build must pass.
- Browser checks cover desktop and phone layouts, HUD meters, refuel/repair interactions, aircraft scale and controls, character-sheet stat display, enhancement UI, and all README screenshots.

