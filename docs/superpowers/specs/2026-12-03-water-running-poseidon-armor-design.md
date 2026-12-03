# Water Running and Poseidon Armor: Design

## Intent

Make water walking support the same sprint control used on land, give players a distinct quick dive control, and add Poseidon armor for extended underwater exploration and combat.

## Behavior

- Shift remains sprint on land and water. It no longer forces a water walker below the surface.
- Alt, the existing descend binding, descends while swimming or standing on water. Jump continues to rise and to leap out at the surface.
- Touch controls gain a held Dive button. Gamepad left trigger (existing sprint) remains sprint; hold left bumper to Dive, while a short tap keeps its previous-slot action.
- Poseidon is a six-piece mythical set awarded as missing pieces when the Kraken is defeated. The set grants underwater breathing, faster swimming, reduced swim stamina drain, and permits active skills while submerged.

## Approaches

- Reuse the existing Alt/descend binding for diving, while keeping Shift as sprint. This keeps land and surface controls consistent and avoids another keyboard binding. Chosen.
- Introduce a new configurable dive binding. This adds settings and migration work despite an existing contextual descend control.

## Constraints and calls

- Keep the physics state upright; descent changes vertical position only.
- Use the existing six-piece quest armor and set passive systems. Poseidon armor has a teal, gold-trimmed visual style.
- Reward only missing Poseidon pieces so repeat Kraken rewards cannot duplicate pieces.
- Preserve existing save shape and world generation.

## Scope

Update player input, physics dispatch, touch/gamepad controls, underwater skill gating, armor/set data, the Kraken reward, armor visuals, and control help text. No new resource, recipe, save migration, or world-generation rule is needed.
