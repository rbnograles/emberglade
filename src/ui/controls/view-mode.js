/**
 * Default selectors for visible HUD plates that have `pointer-events: none` in CSS so clicks pass
 * through to the canvas, yet visually represent HUD chrome where the 3rd-person weapon crosshair
 * should hide in favor of the normal UI cursor.
 */
export const HUD_PLATE_SELECTORS = [
  '#charbox',
  '#goal',
  '#keeper-hud',
  '#day',
  '#status',
  '#compass',
  '#bossbar',
  '#home-label',
  '#vehicle-status',
  '#zone-strip',
  '#console-announce',
  '.dg-hud-pill',
  '#toasts > div',
];

/**
 * Determines whether the desktop mouse cursor is currently hovering the open 3D game field
 * rather than any HUD widget, non-interactive HUD plate, modal overlay, or outside the viewport.
 *
 * How: Verifies that a live pointer position exists (`hasPointer`), that
 * `documentRef.elementFromPoint(clientX, clientY)` resolves directly to the game `canvas`, and
 * that `(clientX, clientY)` does not fall inside the bounding rectangle of any visible HUD plate.
 * Why: Interactive HUD buttons (`#bounty-hud`, `#minimap`, `#hotbar`, etc.) intercept pointer
 * events directly, while informational HUD plates (`#charbox`, `#goal`, `#day`, `#bossbar`) use
 * `pointer-events: none`. Checking both ensures the 3rd-person attack crosshair never renders on
 * top of any HUD element.
 * Benefits:
 * - Keeps the attack crosshair strictly confined to the playable 3D game field.
 * - Restores the themed UI cursor immediately whenever hovering interactive or passive HUD plates.
 * - Pure, DOM-injectable logic that can be unit tested deterministically in Node/Vitest.
 *
 * @param {object} opts - Pointer hit-testing inputs.
 * @param {number} opts.clientX - Current pointer viewport X coordinate.
 * @param {number} opts.clientY - Current pointer viewport Y coordinate.
 * @param {boolean} opts.hasPointer - True while a mouse pointer is inside the viewport.
 * @param {HTMLElement|null} opts.canvas - The `#game` canvas element.
 * @param {Document} [opts.documentRef=document] - Document reference for hit-testing and queries.
 * @param {string[]} [opts.hudPlateSelectors=HUD_PLATE_SELECTORS] - Selectors for passive HUD plates.
 * @returns {boolean} True if the cursor is over the open game field; false when over HUD or out of bounds.
 */
export function isPointerOverGameField({
  clientX,
  clientY,
  hasPointer,
  canvas,
  documentRef = document,
  hudPlateSelectors = HUD_PLATE_SELECTORS,
}) {
  if (!hasPointer || !canvas || !documentRef) return false;
  const hit = documentRef.elementFromPoint?.(clientX, clientY);
  if (hit !== canvas) return false;
  if (!documentRef.querySelectorAll || !hudPlateSelectors?.length) return true;
  const plates = documentRef.querySelectorAll(hudPlateSelectors.join(','));
  for (const plate of plates) {
    if (!plate || plate.hidden || plate.classList?.contains?.('hidden')) continue;
    const rect = plate.getBoundingClientRect?.();
    if (!rect || rect.width <= 0 || rect.height <= 0) continue;
    if (clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom) {
      return false;
    }
  }
  return true;
}

/**
 * Manages first-person / third-person camera mode, pointer lock, and attack cursor visibility.
 *
 * How: Tracks `active` (first-person toggle), `blocked` (open menus/panels/dialogs),
 * `weaponHeld` (whether the player currently holds a melee, ranged, or magic weapon), and
 * `pointerOnField` (whether the 3rd-person mouse pointer rests on the open game canvas rather than
 * on HUD chrome), keeping `#crosshair` visible in first person AND in third person only when
 * holding a weapon over the game field.
 * Why: Players aiming swords, bows, and magic staves in third person need clear attack cursor
 * feedback on the game field without the crosshair overlapping HUD widgets like the bounty meter,
 * minimap, hotbar, or character bars.
 * Benefits:
 * - Shows the attack crosshair only over the game field in third-person view, never over the HUD.
 * - Automatically restores the themed UI cursor whenever the pointer moves onto any HUD element.
 * - Preserves pointer-lock lifecycle and menu blocking cleanly in one pure, DOM-light controller.
 *
 * @param {object} opts - View mode DOM and callback dependencies.
 * @param {HTMLElement} opts.canvas - Game canvas element.
 * @param {HTMLElement} opts.button - First-person toggle HUD button.
 * @param {HTMLElement} opts.crosshair - Shared crosshair / attack cursor element.
 * @param {Document} [opts.documentRef=document] - Document reference for pointer lock.
 * @param {(active: boolean) => void} [opts.onChange] - Invoked when first-person mode changes.
 * @param {() => boolean} [opts.canLock] - Guard indicating whether pointer lock may be requested.
 * @returns {object} View mode controller API.
 */
export function createViewMode({ canvas, button, crosshair, documentRef = document, onChange = () => {}, canLock = () => true }) {
  let active = false;
  let blocked = false;
  let weaponHeld = false;
  let pointerOnField = true;

  const sync = () => {
    button.setAttribute('aria-pressed', String(active));
    button.classList.toggle('active', active);
    const showThirdPersonCrosshair = !active && !blocked && weaponHeld && pointerOnField;
    const showCrosshair = !blocked && (active || showThirdPersonCrosshair);
    crosshair.classList.toggle('hidden', !showCrosshair);
    crosshair.classList.toggle('attack', weaponHeld && !blocked && (active || pointerOnField));
    canvas.classList?.toggle?.('weapon-cursor', showThirdPersonCrosshair);
  };

  const releasePointerLock = () => {
    if (documentRef.pointerLockElement === canvas) documentRef.exitPointerLock?.();
  };

  const requestPointerLock = () => {
    if (!active || blocked || documentRef.pointerLockElement === canvas || !canvas.requestPointerLock || !canLock()) return;
    try {
      Promise.resolve(canvas.requestPointerLock()).catch(() => {});
    } catch { /* pointer lock is optional and may be denied by the browser */ }
  };

  const set = (next) => {
    const changed = active !== !!next;
    active = !!next;
    if (!active) releasePointerLock();
    sync();
    if (active) requestPointerLock();
    if (changed) onChange(active);
  };

  sync();
  return {
    get active() { return active; },
    get weaponHeld() { return weaponHeld; },
    get pointerOnField() { return pointerOnField; },
    toggle() { set(!active); },
    set,
    requestPointerLock,
    /**
     * Updates whether menus or panels currently block gameplay aiming.
     *
     * @param {boolean} next - True when a menu, panel, map, or dialog is open.
     * @returns {void}
     */
    updateBlocked(next) {
      blocked = !!next;
      if (blocked) releasePointerLock();
      sync();
    },
    /**
     * Updates whether the player currently holds a weapon so the attack cursor stays visible in 3rd and 1st person.
     *
     * @param {boolean} next - True when a weapon (melee, ranged, or magic) is held.
     * @returns {void}
     */
    setWeaponHeld(next) {
      const value = !!next;
      if (weaponHeld === value) return;
      weaponHeld = value;
      sync();
    },
    /**
     * Updates whether the desktop pointer currently hovers the playable game field instead of the HUD.
     *
     * @param {boolean} next - True when the pointer is over the open game canvas.
     * @returns {void}
     */
    setPointerOnField(next) {
      const value = !!next;
      if (pointerOnField === value) return;
      pointerOnField = value;
      sync();
    },
    reset() { set(false); },
  };
}
