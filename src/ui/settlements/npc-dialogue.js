/**
 * @fileoverview Reusable RPG NPC conversation visual primitives for Emberglade.
 *
 * How it works:
 * Maps each NPC role and settlement context to Nano Banana-generated painterly
 * portraits (`/portraits/*.jpg`) and atmospheric scene backdrops (`/scenes/*.jpg`),
 * then builds consistent, accessible DOM components for RPG dialogue banners,
 * ornate character portrait frames, speech bubbles, and quest objective plaques.
 *
 * Why it exists:
 * Previously, Hesper, Village Elders, Guild Masters, and trading villagers rendered
 * plain text headers inside generic modal boxes. Centralizing RPG visual presentation
 * here keeps `story.js`, `guild.js`, and `trade.js` focused on game rules while giving
 * every NPC conversation a cohesive, story-driven RPG identity.
 *
 * Benefits:
 * - Single source of truth for portrait/backdrop asset resolution and graceful fallbacks.
 * - Consistent visual hierarchy across main story quests, Elder chains, Guild halls, and trades.
 * - Zero external runtime dependencies and full support for reduced-motion preferences.
 */

/**
 * Maps an NPC's internal role identifier to its Nano Banana-generated portrait path.
 * Served statically by Vite from `public/portraits/`.
 *
 * @type {Readonly<Record<string, string>>}
 */
export const NPC_PORTRAITS = Object.freeze({
  wanderer: '/portraits/hesper.jpg',
  elder: '/portraits/elder.jpg',
  guildmaster: '/portraits/guildmaster.jpg',
  harbourmaster: '/portraits/harbourmaster.jpg',
  farmer: '/portraits/farmer.jpg',
  hunter: '/portraits/hunter.jpg',
  smith: '/portraits/smith.jpg',
  trader: '/portraits/trader.jpg',
  cook: '/portraits/cook.jpg',
  carpenter: '/portraits/smith.jpg',
  mechanic: '/portraits/smith.jpg',
  tailor: '/portraits/tailor.jpg',
  guard: '/portraits/guard.jpg',
});

/**
 * Maps a conversation setting key to its Nano Banana-generated wide backdrop path.
 * Served statically by Vite from `public/scenes/`.
 *
 * @type {Readonly<Record<string, string>>}
 */
export const DIALOGUE_SCENES = Object.freeze({
  camp: '/scenes/hesper-camp.jpg',
  village: '/scenes/village-square.jpg',
  guild: '/scenes/guild-hall.jpg',
});

/**
 * Resolves the portrait image URL for an NPC role.
 *
 * How: Looks up the normalized role key in `NPC_PORTRAITS`, falling back to the
 * trader portrait if an unknown role is encountered.
 * Why: Guarantees every NPC dialogue header displays a valid illustration without
 * duplicating path strings across UI modules.
 * Benefits: Easy to extend when new NPC archetypes are added to the game.
 *
 * @param {string} role - The NPC's role key (e.g., `'wanderer'`, `'elder'`, `'smith'`).
 * @returns {string} The public URL path to the character portrait image.
 */
export function portraitForRole(role) {
  return NPC_PORTRAITS[role] ?? NPC_PORTRAITS.trader;
}

/**
 * Resolves the atmospheric backdrop image URL for a conversation scene.
 *
 * How: Looks up the scene identifier in `DIALOGUE_SCENES`, defaulting to the
 * cozy village square scene.
 * Why: Keeps dialogue modal backdrops consistent with the location of the NPC.
 * Benefits: Decouples UI templates from static asset filenames.
 *
 * @param {'camp'|'village'|'guild'|string} scene - The conversation setting key.
 * @returns {string} The public URL path to the backdrop image.
 */
export function sceneBackdrop(scene) {
  return DIALOGUE_SCENES[scene] ?? DIALOGUE_SCENES.village;
}

/**
 * Creates a lightweight DOM element with an optional class name and text content.
 *
 * How: Wraps `document.createElement` and applies class and text safely via `textContent`.
 * Why: Prevents XSS risks from HTML interpolation and reduces DOM boilerplate.
 * Benefits: Concise, readable component construction matching the rest of `src/ui/`.
 *
 * @param {string} tag - HTML tag name.
 * @param {string} [cls] - Optional CSS class list string.
 * @param {string} [text] - Optional plain text content.
 * @returns {HTMLElement} The created DOM element.
 */
export function el(tag, cls = '', text = '') {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined && text !== null && text !== '') node.textContent = text;
  return node;
}

/**
 * Builds an ornate antique-gold RPG character portrait frame with automatic fallback.
 *
 * How: Renders a layered frame containing an `<img>` element pointed at the role's
 * portrait asset. If the image fails to load (e.g., offline or headless test), it
 * swaps in a stylized initial emblem.
 * Why: Ensures the dialogue UI never displays a broken image icon while giving NPCs
 * strong visual presence.
 * Benefits: Consistent portrait framing across full story scenes and compact trade headers.
 *
 * @param {object} options - Portrait configuration.
 * @param {string} options.name - Speaker's display name (used for `alt` and fallback initial).
 * @param {string} options.role - Speaker's internal role key.
 * @param {boolean} [options.compact=false] - Whether to use the compact 84px frame variant.
 * @returns {HTMLDivElement} The portrait frame container element.
 */
export function createPortraitFrame({ name, role, compact = false }) {
  const frame = el('div', `rpg-portrait-frame${compact ? ' compact' : ''}`);
  const inner = el('div', 'rpg-portrait-inner');
  const img = document.createElement('img');
  img.src = portraitForRole(role);
  img.alt = `${name} portrait`;
  img.loading = 'eager';
  img.decoding = 'async';
  img.addEventListener('error', () => {
    const initial = (name || '?').trim().charAt(0).toUpperCase() || '?';
    inner.replaceChildren(el('div', 'rpg-portrait-fallback', initial));
  });
  inner.append(img);
  frame.append(inner);
  return frame;
}

/**
 * Builds an atmospheric RPG conversation scene banner with portrait, nameplate,
 * role subtitle, location, and optional chapter pill.
 *
 * How: Applies the scene backdrop as a CSS background image under a warm vignette
 * overlay, then aligns the ornate portrait frame alongside speaker metadata.
 * Why: Gives every NPC interaction — especially story quests and Elder chains — the
 * immersive framing of a classic RPG dialogue encounter.
 * Benefits: Reusable across `openHesper`, `openElder`, `openGuild`, and `openTrade`
 * via the `compact` and `inline` layout flags.
 *
 * @param {object} options - Banner configuration.
 * @param {string} options.name - Speaker's display name.
 * @param {string} options.role - Speaker's role key (used for portrait lookup).
 * @param {string} options.title - Human-readable role title (e.g., `'Seal-watcher'`, `'Elder'`).
 * @param {string} [options.where] - Location or settlement name.
 * @param {string} [options.chapter] - Optional chapter/arc badge shown above the name.
 * @param {'camp'|'village'|'guild'} [options.scene='village'] - Backdrop scene key.
 * @param {boolean} [options.compact=false] - Uses compact height for trade/guild modals.
 * @param {boolean} [options.inline=false] - Pulls banner flush to modal edges when inside padded dialogs.
 * @returns {HTMLElement} The constructed `<header>` banner element.
 */
export function createNpcBanner({
  name,
  role,
  title,
  where = '',
  chapter = '',
  scene = 'village',
  compact = false,
  inline = false,
}) {
  const cls = [
    'rpg-scene',
    compact ? 'rpg-scene-compact' : '',
    inline ? 'rpg-inline-banner' : '',
  ].filter(Boolean).join(' ');

  const header = el('header', cls);
  header.style.backgroundImage = `url("${sceneBackdrop(scene)}")`;

  const content = el('div', 'rpg-scene-content');
  content.append(createPortraitFrame({ name, role, compact }));

  const meta = el('div', 'rpg-speaker-meta');
  if (chapter) meta.append(el('span', 'rpg-chapter-pill', chapter));

  const row = el('div', 'rpg-speaker-row');
  row.append(el('h1', 'rpg-speaker-name', name));
  if (title) row.append(el('span', 'rpg-speaker-role', title));
  meta.append(row);

  if (where) meta.append(el('span', 'rpg-speaker-where', where));
  content.append(meta);
  header.append(content);
  return header;
}

/**
 * Builds an illustrated RPG quest objective plaque displaying the active story task.
 *
 * How: Renders a golden quest sigil alongside the chapter/step label, objective text,
 * and optional status pill (such as distance, count, or `'see Hesper'`).
 * Why: Separates spoken dialogue from actionable quest objectives so players can scan
 * what to do next at a glance.
 * Benefits: Matches classic RPG quest-log visual clarity and pairs with the HUD tracker.
 *
 * @param {object} objective - Objective data from `game.story.hudLine()`.
 * @param {string} objective.who - Chapter or step label (e.g., `'Story · day 1 · 2/3'`).
 * @param {string} objective.what - Actionable task description.
 * @param {string} [objective.state] - Optional progress/distance indicator.
 * @param {string} [sigil='✦'] - Emblem character displayed in the left badge.
 * @returns {HTMLElement} The constructed quest objective `<section>` element.
 */
export function createQuestPlaque(objective, sigil = '✦') {
  const card = el('section', 'rpg-quest-card');
  card.append(el('div', 'rpg-quest-sigil', sigil));
  const info = el('div', 'rpg-quest-info');
  info.append(
    el('span', 'rpg-quest-label', objective.who),
    el('span', 'rpg-quest-what', objective.what),
  );
  card.append(info);
  if (objective.state) card.append(el('span', 'rpg-quest-state', objective.state));
  return card;
}
