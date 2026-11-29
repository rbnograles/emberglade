# First-Person View Design

## Intent

Add a Minecraft-like first-person option that makes exploring, fighting, mining and building feel direct while preserving the current third-person orbit view. The player can change views at any time, including while riding a vehicle.

## Goals

- Toggle between third-person and first-person with `V` on desktop or a HUD button on touch devices.
- Aim from a fixed crosshair in the centre of the screen. The thing under it is attacked, mined, placed on or interacted with through the existing targeting and reach rules.
- Look with pointer-lock mouse movement on desktop and one-finger drag on touch devices.
- Hide the character in first-person and show the held item as a camera-mounted view model in the lower-right corner.
- Keep first-person working while riding every existing vehicle.
- Return to the previous orbit angle, tilt and distance when leaving first-person.

## Non-goals

- Tank cannon firing.
- New truck, ship or plane vehicles.
- New item art.
- Changes to inventory or Vehicles-tab phone layouts.
- Changes to game rules, reach distances, tool strength or vehicle movement.

## Approaches considered

1. **Move the existing orbit camera onto the character.** Smallest camera change, but the character and held item can clip into the lens, underground camera blending still interferes, and the view cannot present a stable Minecraft-like hand.
2. **Use a distinct first-person camera state with a camera-mounted held-item model.** Reuses the current camera, raycasting and world actions while giving explicit control over eye position, FOV, model visibility and view-model animation. This is the chosen approach.
3. **Add a second Three.js camera and render pass.** Clean isolation but duplicates camera state and makes sky, weather, waypoints and effects needlessly harder to keep synchronized.

## HUD and controls

The top-right day bar becomes:

`[ Day and time ] [ First person ] [ Fullscreen ] [ Menu ]`

The new square icon button sits immediately to the left of the existing fullscreen button, matching its size, border, background and hover treatment. Its icon represents a centred viewing reticle. It exposes `aria-pressed`, uses the tooltip `First-person view (V)`, and receives an active accent treatment while first-person is on.

- Desktop: `V` toggles the view. Entering first-person requests pointer lock on the game canvas. Mouse movement turns yaw and pitch without holding a button. `Esc` releases pointer lock and retains the existing pause/menu behaviour; clicking the world recaptures the pointer. `V` returns to third-person.
- Touch: the new HUD button toggles the view. One-finger drag continues to turn and tilt through the existing touch-look controller. The button remains beside fullscreen in the same top-right row shown in the supplied screenshot.
- Gamepad: this build does not add another binding; the HUD button remains available on touch and keyboard `V` on desktop.

## Camera and movement

First-person eye position follows the player at head height. In open vehicles it follows the rider/driver position; in enclosed vehicles it uses the same player/vehicle position without revealing the hidden character. Yaw and pitch come directly from the view controls, with pitch clamped so the camera cannot turn upside down.

Movement remains relative to camera yaw. While moving in first-person, the player and vehicle face the view direction needed by the current movement and placement rules. Switching modes does not teleport or rotate the player unexpectedly.

The first-person FOV is stable and does not use the close-underground orbit blend. Camera shake, underwater overlay, lighting, weather and sky rendering continue to apply. Third-person camera goals keep their last values so the original orbit view is restored on exit.

## Targeting and actions

In first-person the raycaster always starts from normalized screen coordinates `(0, 0)`. The existing target conversion, reach checks, block face selection, mining, placing, vehicle pickup and foe selection remain authoritative. The visible cursor markers and placement ghost continue to describe the selected world target.

The centred crosshair is shown only during active first-person gameplay and is hidden while a panel, map, menu or character screen is open. Mouse left uses the primary action, mouse right uses the secondary action, and `Use` keeps its existing interaction fallback.

## Character and held item

The third-person player group is hidden for the whole first-person view, including open vehicles. A separate held-item view model is attached to the camera so world depth cannot push it behind nearby terrain. It uses the same item geometry as the character's hand, sits in the lower-right, and mirrors tool-swing feedback without changing the world model or item state. With no held item, it is hidden.

## State and persistence

View mode is session UI state, not world-save state. A fresh load starts in third-person. Pausing, opening panels and losing focus release pointer lock but do not change the selected view. Death, relocation or returning to the front door resets to third-person.

## Testing

Automated tests cover view-state transitions, fixed-centre aim selection, restoration of third-person camera state, touch/controller command routing, crosshair and toggle accessibility state, player visibility and held-item view-model selection. Existing UI, game and ground suites must remain green.

Manual checks cover desktop pointer lock, `V`, `Esc`, left/right actions, touch drag, the top-right button at phone sizes, caves, underwater play, each vehicle type, panels and maps, death/relocation, and rapid toggling near walls.
