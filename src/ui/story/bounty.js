/**
 * Authentic Assassin's Creed Odyssey-style Mercenaries Menu, 100-NPC Fog-of-War Showcase Stage,
 * Boss/NPC Story Lore Inspector, and Great Exile Pardon City of Velaris Ransom Dialog.
 *
 * How:
 * - Renders a full-width dark atmospheric colonnade stage (`dialog.guild-window.bounty.odyssey`)
 *   inspired directly by Assassin's Creed Odyssey's Mercenaries screen: 5 standing full-body voxel
 *   character figures per Tier page across all 100 unique NPCs (70 Mercenaries Tiers 9..1 + 30
 *   Guild Enforcers Ranks E..EX), plus the Player's own standing avatar on their current Mercenary
 *   Tier (`game.mercenaries.playerTier`).
 * - Applies true **Fog of War** to every undiscovered hunter: renders them as a dark misty
 *   silhouette labeled `Undiscovered` (hiding name, title, armor, skills, and traits until met,
 *   scouted, defeated, or revealed via Boss/NPC Story Intel).
 * - Displays an interactive bottom AC Odyssey Tier Scrubber (`PREVIOUS` / `NEXT` + diamond pips
 *   for every tier bracket), a rich Detail Inspection Drawer (with **Boss / NPC Story Connection**
 *   chapters for high-tier legends), a toggleable **All 100 Grid & Search** mode, and full 8-Helmet
 *   Extreme Bounty + Great Exile Pardon City of Velaris ransom controls.
 * Why: Transforms the 100-hunter ladder into a memorable, discoverable RPG experience where
 * fog-shrouded legends emerge through bounty chases, exploration, and Boss/NPC stories.
 * Benefits:
 * - Authentic 3D `PlayerModel` voxel character and NPC meshes rendered through a single shared
 *   offscreen WebGL context with LRU caching and interactive 360° drag-to-rotate inspection.
 * - Preserves `openBounty`, `openExilePardon`, and `helmetIcon` exports seamlessly.
 *
 * @module ui/bounty
 */
import { MAX_HEAT, MAX_BOUNTY, EXTREME_AT, TILES_PER_HELMET } from '../../game/settlements/law.js';
import { bearing } from '../../game/story/quests.js';
import { PARDON_MIN_LEVEL } from '../../game/story/questlines.js';
import { ITEMS, ARMOR_SLOTS } from '../../game/equipment/items.js';
import { RANK_SETS, RANK_SET, TIER_SETS, TIER_SET, QUEST_SETS, QUEST_SET, EX_SUITS, EX_SUIT } from '../../game/equipment/armour.js';
import { ARCHETYPES, STRENGTHS, WEAKNESSES, HUNTER_SKILLS, scaleHunterStats, scaleStatsForLevel, rollHunterLoot } from '../../game/settlements/mercenaries.js';
import { EXILE_CITY_NAME, inExileSanctuary } from '../../world/settlements/exile-city.js';
import { dangerOf, attackKindOf, matchupOf } from '../../game/settlements/merc-matchup.js';
import { heldGripKind } from '../../render/characters/characters.js';
import { PREVIEW_WIDTH, PREVIEW_HEIGHT, DEFAULT_FIGURE_YAW, renderFigureToCanvas } from '../../render/characters/figure-preview.js';
import { windowed } from '../settlements/guild.js';
import { iconURL } from '../menus/icons.js';

const RANK_SET_OF = Object.fromEntries([...RANK_SETS, ...EX_SUITS, ...TIER_SETS, ...QUEST_SETS].map((s) => [s.id, s]));

const safeIconURL = (id) => {
  if (!id) return null;
  try {
    return iconURL(id);
  } catch {
    return null;
  }
};

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined && text !== null && text !== '') e.textContent = text;
  return e;
};

const big = (n) => Math.round(n).toLocaleString('en-GB');
const hexCss = (n, fallback = '#7a6f68') => (typeof n === 'number' ? '#' + (n & 0xffffff).toString(16).padStart(6, '0') : fallback);

const CRIME_LABELS = {
  damage: 'Property destruction',
  beaten: 'Assault on townsfolk',
  guild_crime: 'Crime against the Adventurers\' Guild',
  theft: 'Theft',
  assault: 'Assault',
};

const KIND_LABELS = {
  castle: 'City / Castle',
  village: 'Village',
  port: 'Harbour Port',
};

/**
 * Formats compass direction (`N`, `NE`, `E`, ...) from `(px, pz)` toward `(tx, tz)`.
 *
 * @param {number} px - Player X.
 * @param {number} pz - Player Z.
 * @param {number} tx - Target X.
 * @param {number} tz - Target Z.
 * @returns {string} Compass octant string.
 */
function bearingText(px, pz, tx, tz) {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  let a = Math.atan2(tx - px, -(tz - pz));
  if (a < 0) a += Math.PI * 2;
  return dirs[Math.round((a / (Math.PI * 2)) * 8) % 8];
}

/**
 * Creates an inline SVG Spartan/Mercenary helmet icon used in the 8-helmet Bounty Meter.
 *
 * @param {boolean} [active=false] - Whether this helmet pip is filled.
 * @param {boolean} [extreme=false] - Whether this pip represents an Extreme Decree tier (6..8).
 * @returns {SVGSVGElement} Styled helmet SVG element.
 */
export function helmetIcon(active = false, extreme = false) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('bounty-helm');
  if (extreme) svg.classList.add('extreme');
  if (active) svg.classList.add('on');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', 'M12 2c2.8 0 5.5 1.2 6.8 3.2-1.4-.4-2.8-.6-4.3-.6V7c2.8.8 4.5 3.3 4.5 6.4v4.2l-3 2.4-1.5-5.5h-1.6v5.5h-1.8v-5.5H9.5L8 20l-3-2.4v-4.2C5 10.3 6.7 7.8 9.5 7V4.6C8 4.6 6.6 4.8 5.2 5.2 6.5 3.2 9.2 2 12 2z');
  svg.append(path);
  return svg;
}

/**
 * Renders a standing full-body 3D voxel `PlayerModel` figure on a `<canvas>` for the AC Odyssey
 * 5-slot Mercenaries Stage, Dossier, and 100-Roster Grid — either in full armored glory (with
 * exact look, armor, rank ornaments, bag, aura, and 3D held weapon) OR shrouded in dark misty
 * 3D Fog of War silhouette when undiscovered!
 *
 * How: Attempts high-DPI 3D WebGL rendering via `renderFigureToCanvas` (`render/figure-preview.js`)
 * using the live `PlayerModel` and `itemModels`. If WebGL is unavailable (e.g. headless tests),
 * falls back cleanly to a 2D Canvas silhouette drawing.
 * Why: Displays the exact in-world 3D player and Mercenary/Guild Enforcer meshes instead of flat
 * placeholder rectangles, with interactive 360° turntable rotation support.
 * Benefits:
 * - 1:1 visual fidelity with the live 3D characters in the game world.
 * - Zero WebGL context exhaustion across 100+ hunters via a single shared offscreen stage.
 *
 * @param {Object} entry - Hunter record or player descriptor from `buildPlayerFigureDescriptor()`.
 * @param {boolean} revealed - False renders a fog-shrouded dark 3D silhouette.
 * @param {{ hunting?: boolean, defeated?: boolean }} [flags={}] - Visual aura/state flags.
 * @param {{ yaw?: number, time?: number, width?: number, height?: number, className?: string }} [opts={}] - Render options.
 * @returns {HTMLCanvasElement} Rendered standing figure canvas.
 */
function renderFigureCanvas(entry, revealed, flags = {}, opts = {}) {
  const c = document.createElement('canvas');
  c.width = opts.width ?? PREVIEW_WIDTH;
  c.height = opts.height ?? PREVIEW_HEIGHT;
  c.className = opts.className ?? 'od-figure-canvas';
  if (renderFigureToCanvas(c, entry, revealed, flags, opts)) return c;

  const ctx = c.getContext?.('2d');
  if (!ctx) return c;
  ctx.save();
  ctx.scale(c.width / 148, c.height / 224);

  const cx = 74;
  const broad = entry.look?.build === 'broad' ? 1.12 : entry.look?.build === 'slim' ? 0.9 : 1;
  const tall = entry.look?.height === 'tall' ? 1.06 : 1;
  const fog = !revealed;

  // Floor shadow & atmospheric aura
  const floorGrad = ctx.createRadialGradient(cx, 198, 4, cx, 198, 52);
  if (flags.hunting) {
    floorGrad.addColorStop(0, 'rgba(255, 58, 58, 0.5)');
    floorGrad.addColorStop(1, 'rgba(255, 58, 58, 0)');
  } else if (entry.isPlayer) {
    floorGrad.addColorStop(0, 'rgba(242, 201, 76, 0.42)');
    floorGrad.addColorStop(1, 'rgba(242, 201, 76, 0)');
  } else if (fog) {
    floorGrad.addColorStop(0, 'rgba(130, 155, 180, 0.22)');
    floorGrad.addColorStop(1, 'rgba(18, 26, 36, 0)');
  } else {
    floorGrad.addColorStop(0, 'rgba(160, 190, 215, 0.25)');
    floorGrad.addColorStop(1, 'rgba(160, 190, 215, 0)');
  }
  ctx.fillStyle = floorGrad;
  ctx.beginPath();
  ctx.ellipse(cx, 198, 52, 14, 0, 0, Math.PI * 2);
  ctx.fill();

  const armor = entry.armor ?? [null, null, null, null, null, null, null];
  const extras = new Set(entry.look?.extra ?? []);
  const col = (hex, fallback, shadowHex = '#101720') => (fog ? shadowHex : hexCss(hex, fallback));

  const headCol = col(armor[0], hexCss(entry.look?.hair, '#4a3525'), '#111822');
  const bodyCol = col(armor[1], hexCss(entry.look?.shirt, '#6b5344'), '#0d131c');
  const footCol = col(armor[2], '#3b2e26', '#0a0f16');
  const cloakCol = col(armor[3], '#3a1f24', '#0b1017');
  const armCol = col(armor[4], hexCss(entry.look?.shirt, '#5a4a3f'), '#0f1620');
  const legCol = col(armor[5], hexCss(entry.look?.pants, '#3e352e'), '#0c121a');
  const shCol = col(armor[6], bodyCol, '#141d29');
  const skinCol = fog ? '#161f2b' : hexCss(entry.look?.skin, '#d9a47a');

  const fillBlock = (x, y, w, h, fill, hi = true) => {
    ctx.fillStyle = fill;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    if (!fog && hi) {
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), 3);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(Math.round(x + w - 4), Math.round(y), 4, Math.round(h));
    } else if (fog) {
      ctx.strokeStyle = 'rgba(150, 185, 215, 0.14)';
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, Math.round(w) - 1, Math.round(h) - 1);
    }
  };

  // Cloak / Cape behind character
  if (extras.has('half_cape') || extras.has('mantle') || extras.has('fur_mantle') || entry.faction === 'guild') {
    const cw = 54 * broad;
    fillBlock(cx - cw / 2, 74, cw, 102 * tall, cloakCol, false);
  }

  // Weapon silhouette in right/left hand
  const wId = entry.weapon ?? 'iron_sword';
  const isBow = /bow|crossbow/.test(wId);
  const isStaff = /staff/.test(wId);
  const isAxe = /axe|halberd|glaive/.test(wId);
  const isGreat = /greatsword|claymore|dawnbreaker|ex_blade/.test(wId);
  ctx.save();
  if (isBow) {
    ctx.strokeStyle = fog ? '#1c2633' : '#b88446';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx + 32 * broad, 118, 28, -Math.PI * 0.44, Math.PI * 0.44);
    ctx.stroke();
    ctx.strokeStyle = fog ? 'rgba(130,160,185,0.2)' : 'rgba(255,245,220,0.6)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + 35 * broad, 92);
    ctx.lineTo(cx + 35 * broad, 144);
    ctx.stroke();
  } else if (isStaff) {
    fillBlock(cx + 30 * broad, 48, 5, 136, fog ? '#182230' : '#7a5636', false);
    ctx.fillStyle = fog ? '#243448' : (entry.rarityColor ?? '#ff8c3a');
    ctx.beginPath();
    ctx.arc(cx + 32.5 * broad, 46, 9, 0, Math.PI * 2);
    ctx.fill();
  } else if (isAxe) {
    fillBlock(cx + 28 * broad, 54, 5, 118, fog ? '#182230' : '#6e4f34', false);
    fillBlock(cx + 22 * broad, 52, 22, 18, fog ? '#202c3b' : '#cdd6e0');
  } else {
    // Sword / Greatsword
    const bladeH = isGreat ? 86 : 62;
    const bladeW = isGreat ? 9 : 6;
    fillBlock(cx + 28 * broad, 124 - bladeH, bladeW, bladeH, fog ? '#1e2938' : (wId.includes('gold') || wId.includes('ex_') ? '#f2c94c' : '#d5dee8'));
    fillBlock(cx + 22 * broad, 122, 20, 5, fog ? '#182230' : '#c9a24b', false);
    fillBlock(cx + 29 * broad, 127, 5, 14, fog ? '#141d29' : '#4f3824', false);
  }
  ctx.restore();

  // Legs & Boots
  const legW = 15 * broad, legH = 44 * tall;
  fillBlock(cx - legW - 2, 132, legW, legH, legCol);
  fillBlock(cx + 2, 132, legW, legH, legCol);
  fillBlock(cx - legW - 3, 132 + legH - 12, legW + 1, 16, footCol);
  fillBlock(cx + 2, 132 + legH - 12, legW + 1, 16, footCol);

  // Torso / Cuirass
  const bodyW = 36 * broad, bodyH = 54 * tall;
  fillBlock(cx - bodyW / 2, 78, bodyW, bodyH, bodyCol);
  // Center belt & crest detail
  if (!fog) {
    fillBlock(cx - bodyW / 2, 122, bodyW, 7, '#2a221d', false);
    fillBlock(cx - 4, 122, 8, 7, '#f2c94c', false);
    if (extras.has('brooch') || entry.faction === 'guild') {
      fillBlock(cx - 5, 86, 10, 10, entry.faction === 'guild' ? '#f2c94c' : hexCss(entry.look?.accent, '#ff6b5a'), false);
    }
  }

  // Arms & Gauntlets
  const armW = 13 * broad, armH = 48 * tall;
  fillBlock(cx - bodyW / 2 - armW - 1, 82, armW, armH, armCol);
  fillBlock(cx + bodyW / 2 + 1, 82, armW, armH, armCol);

  // Shoulders / Pauldrons / Fur Mantle
  const shW = (extras.has('broad_shoulders') ? 19 : 15) * broad;
  fillBlock(cx - bodyW / 2 - shW + 2, 74, shW, 16, shCol);
  fillBlock(cx + bodyW / 2 - 2, 74, shW, 16, shCol);
  if (extras.has('fur_mantle')) {
    fillBlock(cx - bodyW / 2 - 6, 72, bodyW + 12, 11, fog ? '#18212d' : '#ded6c5');
  }

  // Head, Face, Helmet / Hood / Crown
  const headS = 30;
  fillBlock(cx - headS / 2, 44, headS, headS, skinCol);
  if (armor[0] !== null || extras.has('hood')) {
    fillBlock(cx - headS / 2 - 2, 40, headS + 4, 14, headCol);
    fillBlock(cx - headS / 2 - 2, 44, 5, 22, headCol, false);
    fillBlock(cx + headS / 2 - 3, 44, 5, 22, headCol, false);
  } else if (!fog) {
    fillBlock(cx - headS / 2 - 1, 41, headS + 2, 10, hexCss(entry.look?.hair, '#4a3525'));
  }
  if (extras.has('crown_trim')) {
    fillBlock(cx - 12, 33, 24, 8, fog ? '#1c2836' : '#f2c94c');
    fillBlock(cx - 3, 25, 6, 9, fog ? '#1c2836' : '#ff3b4a', false);
  }
  if (!fog) {
    // Crisp voxel eyes
    ctx.fillStyle = '#1b1715';
    ctx.fillRect(cx - 8, 56, 4, 4);
    ctx.fillRect(cx + 4, 56, 4, 4);
  } else {
    // Swirling AC Odyssey Fog-of-War overlay shrouding the undiscovered silhouette
    const mist = ctx.createLinearGradient(0, 30, 0, 210);
    mist.addColorStop(0, 'rgba(15, 22, 32, 0.35)');
    mist.addColorStop(0.55, 'rgba(24, 36, 50, 0.58)');
    mist.addColorStop(1, 'rgba(10, 16, 24, 0.92)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, 0, c.width, c.height);

    // Subtle misty fog wisps across the silhouette
    for (const [fx, fy, fr] of [[44, 142, 38], [104, 158, 42], [72, 112, 36], [76, 184, 52]]) {
      const wg = ctx.createRadialGradient(fx, fy, 2, fx, fy, fr);
      wg.addColorStop(0, 'rgba(150, 180, 205, 0.16)');
      wg.addColorStop(1, 'rgba(15, 22, 32, 0)');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.arc(fx, fy, fr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Defeated crimson slash mark
  if (flags.defeated) {
    ctx.strokeStyle = 'rgba(232, 56, 56, 0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 26, 62);
    ctx.lineTo(cx + 26, 174);
    ctx.stroke();
  }
  ctx.restore();

  return c;
}

/**
 * Opens the **Great Exile Pardon City of Velaris** ransom & pardon modal when speaking to High
 * Arbiter Morvain (`F`). Paying the Exile Ransom auto-clears ALL Bounty Levels (`1–8`), including
 * Extreme Blood Decrees (Levels 6–8), lifting Trade Embargo & Guild Lockdown immediately.
 *
 * @param {Object} game - Live `Game` instance.
 * @param {Object|null} [broker=null] - High Arbiter Morvain villager entity.
 * @param {Function|null} [onChanged=null] - Callback invoked after pardon (e.g. `hud.refresh`).
 * @returns {HTMLDialogElement} The opened dialog element.
 */
export function openExilePardon(game, broker = null, onChanged = null) {
  return windowed('bounty exile-pardon', (redraw) => {
    const law = game.law;
    const mercs = game.mercenaries;
    const bounty = law.bountyLevel;
    const ransom = law.exileRansom;
    const meta = law.tierMeta;
    const out = [];

    const head = el('header', 'bounty-head exile-head');
    const wrap = el('div');
    wrap.append(
      el('h1', '', `⚖ ${EXILE_CITY_NAME}`),
      el('small', 'bounty-sub', `${broker?.name ?? 'High Arbiter Morvain'} · Sanctuary Peace Ward active — hunters cannot strike inside these walls`)
    );
    head.append(wrap);
    out.push(head);

    const card = el('section', 'bounty-meter-card exile-card' + (law.isExtreme ? ' extreme' : bounty > 0 ? ' active' : ''));
    const helms = el('div', 'bounty-helms');
    for (let i = 1; i <= MAX_BOUNTY; i++) helms.append(helmetIcon(i <= bounty, i >= EXTREME_AT));
    const info = el('div', 'bounty-meter-info');
    if (law.isImmune) {
      info.append(
        el('b', '', '⚖ Eternal Bounty Immunity Active (Sovereign\'s Absolution)'),
        el('small', '', 'You wear the full 6-piece Sovereign\'s Absolution regalia. No realm, guild, or hunter may ever place a bounty on your name again.')
      );
    } else if (bounty === 0) {
      info.append(
        el('b', '', 'Your Name Is Clean Across the Realm'),
        el('small', '', 'No castles, villages, ports, or Guild Enforcers currently hold a writ against you.')
      );
    } else {
      info.append(
        el('b', '', `Bounty Level ${bounty} / ${MAX_BOUNTY} — ${meta.label} (${mercs.active.length} Hunters Pursuing)`),
        el('small', '', law.isExtreme
          ? `Extreme Decree Penalties: ${meta.penaltyText}`
          : 'Sanctuary Privilege: Velaris grants a 15% discount on standard bounties (Levels 1–5) and seals an instant realm-wide pardon.')
      );
    }
    const act = el('div', 'bounty-meter-act');
    if (ransom > 0) {
      const canPay = game.inv.has('coin', ransom);
      const btn = el('button', canPay ? 'main bounty-pay-btn' : 'bounty-pay-btn');
      const coinImg = el('img');
      coinImg.src = iconURL('coin');
      btn.append(coinImg, `Pay Exile Ransom (${big(ransom)} coins)`);
      btn.disabled = !canPay;
      if (!canPay) btn.title = `You carry ${big(game.inv.count('coin'))} coins`;
      btn.addEventListener('click', () => {
        if (law.payExileRansom()) {
          onChanged?.();
          redraw();
        }
      });
      act.append(btn);
      act.append(el('small', '', `Auto-clears ALL ${law.list.length} wanted settlement${law.list.length === 1 ? '' : 's'} & dismisses all hunters`));
    }
    card.append(helms, info, act);
    out.push(card);

    if (law.list.length) {
      const sec = el('section', 'bounty-section');
      sec.append(el('h2', '', 'Writs Wiped by This Pardon'));
      const grid = el('div', 'bounty-places');
      for (const w of law.list) {
        const row = el('div', 'bounty-place-row');
        const pInfo = el('div', 'bounty-place-info');
        pInfo.append(
          el('b', '', `${w.name} (${KIND_LABELS[w.kind] ?? 'Settlement'})`),
          el('small', '', `${'★'.repeat(w.heat)}${'☆'.repeat(MAX_HEAT - w.heat)} · ${CRIME_LABELS[w.crime] ?? 'Crime'}`)
        );
        row.append(pInfo, el('span', 'bh-status', 'Included in Ransom'));
        grid.append(row);
      }
      sec.append(grid);
      out.push(sec);
    }

    const questBtn = el('button', 'main bounty-link', '✦ Mythical Quest: Path of Absolute Pardon (Bounty-Immune Armor)');
    questBtn.addEventListener('click', () => openVelarisQuest(game, broker, onChanged));
    out.push(questBtn);

    const rosterBtn = el('button', 'bounty-link', 'Open AC Odyssey Mercenaries Menu (100 Hunters)');
    rosterBtn.addEventListener('click', () => openBounty(game, onChanged));
    out.push(rosterBtn);
    return out;
  });
}

/**
 * Opens the dedicated **Mythical Quest: Path of Absolute Pardon** dialog hosted by
 * Arch-Confessor Vaelen (and accessible via High Arbiter Morvain) in the Great Exile Pardon City
 * of Velaris.
 *
 * How: Reads live `game.questlines.journalRows()` for the `'pardon'` path, renders a Gothic
 * Sanctuary banner explaining the 6-piece **Sovereign's Absolution** armor set and its eternal
 * `bountyImmune` passive, displays each of the 6 trials with live progress bars, piece icons, and
 * one-click Claim buttons that immediately grant the armor relics and refresh the HUD.
 * Why: Gives Velaris's mythical bounty-immunity questline a rich, atmospheric, in-world home inside
 * the Grand Cathedral of Absolution rather than burying it only inside the Chronicle.
 * Benefits:
 * - Players can track, pin, and claim all 6 Sovereign's Absolution armor pieces directly inside Velaris.
 *
 * @param {Object} game - Live `Game` instance.
 * @param {Object|null} [npc=null] - Arch-Confessor Vaelen or High Arbiter Morvain NPC entity.
 * @param {Function|null} [onChanged=null] - Optional HUD refresh callback.
 * @returns {HTMLDialogElement} Opened modal dialog.
 */
export function openVelarisQuest(game, npc = null, onChanged = null) {
  return windowed('bounty exile-pardon velaris-quest', (redraw) => {
    const ql = game.questlines;
    const lv = game.progress?.level ?? 1;
    const meetsLevel = lv >= PARDON_MIN_LEVEL;
    const row = ql?.journalRows().find((r) => r.id === 'pardon');
    const out = [];

    const head = el('header', 'bounty-head exile-head');
    const wrap = el('div');
    wrap.append(
      el('h1', '', '✦ Path of Absolute Pardon — Mythical Questline'),
      el('small', 'bounty-sub', `${npc?.name ?? 'Arch-Confessor Vaelen'} · Minimum Level ${PARDON_MIN_LEVEL} required · Uncover each clue in order to forge Sovereign's Absolution`)
    );
    head.append(wrap);
    out.push(head);

    const card = el('section', 'bounty-meter-card exile-card' + (game.law?.isImmune ? ' active' : !meetsLevel ? ' extreme' : ''));
    const info = el('div', 'bounty-meter-info');
    if (!meetsLevel) {
      info.append(
        el('b', '', `🔒 Requires Level ${PARDON_MIN_LEVEL} (Current Level: ${lv})`),
        el('small', '', `Arch-Confessor Vaelen deems you unready for the Mythical Trials of Absolution. Reach Level ${PARDON_MIN_LEVEL} and return to Velaris to receive the first clue and track this questline on your HUD.`)
      );
    } else {
      info.append(
        el('b', '', game.law?.isImmune
          ? '⚖ Sovereign\'s Absolution Active — Eternally Immune to All Bounties!'
          : `Sovereign's Absolution Regalia (${row?.stage ?? 0} / ${row?.total ?? 6} Relics Claimed)`),
        el('small', '', 'Full 6-Piece Set Bonus: Eternal Bounty Immunity (no wanted stars, no hunters, no embargoes), Flight, +5 Armor, +20% Damage, +8% Speed, +12 Fortitude, +15 Spirit.')
      );
    }
    const act = el('div', 'bounty-meter-act');
    if (meetsLevel && row?.unlocked && !row.done) {
      act.append(el('span', 'bh-status', '◆ Tracked on HUD'));
    }
    card.append(info, act);
    out.push(card);

    if (row && meetsLevel) {
      const sec = el('section', 'bounty-section');
      sec.append(el('h2', '', 'Uncovered Trials & Clues'));
      const grid = el('div', 'bounty-places');
      let hiddenClues = 0;
      row.steps.forEach((s, idx) => {
        if (s.hidden) {
          hiddenClues++;
          return;
        }
        const itemRow = el('div', 'bounty-place-row');
        const pInfo = el('div', 'bounty-place-info');
        const [done, target] = s.progress;
        pInfo.append(
          el('b', '', `Trial ${idx + 1}: ${s.title}`),
          el('small', '', `${s.text} (${done}/${target})`),
          el('small', '', `Reward: ${s.rewardText}`)
        );
        if (s.state === 'done') {
          itemRow.append(pInfo, el('span', 'bh-status', '✓ Claimed'));
        } else if (s.state === 'ready') {
          const claimBtn = el('button', 'main bounty-pay-btn', 'Claim Relic');
          claimBtn.addEventListener('click', () => {
            if (ql.claim('pardon')) {
              onChanged?.();
              redraw();
            }
          });
          itemRow.append(pInfo, claimBtn);
        } else {
          itemRow.append(pInfo, el('span', 'bh-status', s.state === 'active' ? 'In Progress' : 'Locked'));
        }
        grid.append(itemRow);
      });
      if (hiddenClues > 0) {
        const clueRow = el('div', 'bounty-place-row');
        const cInfo = el('div', 'bounty-place-info');
        cInfo.append(
          el('b', '', `🔒 ${hiddenClues} Next Clue${hiddenClues === 1 ? '' : 's'} Hidden`),
          el('small', '', 'Complete the current active trial to uncover the next clue and reveal the next Sovereign\'s Absolution relic.')
        );
        clueRow.append(cInfo, el('span', 'bh-status', 'Hidden Clue'));
        grid.append(clueRow);
      }
      sec.append(grid);
      out.push(sec);
    }

    const backBtn = el('button', 'bounty-link', 'Return to High Arbiter Morvain\'s Pardon Ledger');
    backBtn.addEventListener('click', () => openExilePardon(game, npc, onChanged));
    out.push(backBtn);
    return out;
  });
}

/**
 * Builds the player's complete 3D figure descriptor for the AC Odyssey Mercenaries Stage and
 * Dossier Inspector, matching their live in-world `PlayerModel` appearance.
 *
 * How: Extracts `game.character.look` (skin, hair, facial features, starter cut, crafted outfit),
 * separates worn 7-slot armor from the `back` pack (`setBag`), resolves Guild Rank / Creature
 * Tier ornaments (`setRankArmor`), includes full-set aura & soaring wing colors, and reads the
 * currently held weapon/tool with its exact `heldGripKind` profile.
 * Why: Previously `bounty.js` passed `game.character` instead of `game.character.look`, omitting
 * outfits, bags, rank armor, set auras, and real held-item grips.
 * Benefits:
 * - 1:1 fidelity between the player's 3D in-game avatar and their Mercenaries Stage figure.
 * - Pure data transformation that can be unit-tested headlessly under Vitest.
 *
 * @param {Object} game - Live `Game` instance.
 * @returns {Object} Player figure descriptor consumed by `renderFigureCanvas` & `openBounty`.
 */
export function buildPlayerFigureDescriptor(game) {
  const mercs = game?.mercenaries;
  const slots = game?.armor?.slots ?? [];
  const backIdx = ARMOR_SLOTS.indexOf('back');
  const heldId = game?.held?.id ?? null;
  const heldDef = heldId ? ITEMS[heldId] : null;
  const fullSetId = game?.setProgress?.find((s) => s.complete)?.id ?? null;
  const rankArmor = Object.fromEntries(ARMOR_SLOTS.map((slot, i) => {
    const def = ITEMS[slots[i]?.id];
    return [slot, EX_SUIT[def?.exSuit] ?? RANK_SET[def?.rankSet] ?? TIER_SET[def?.tierSet] ?? QUEST_SET[def?.questSet] ?? null];
  }));
  const titleObj = game?.titles?.displayTitle?.() ?? game?.titles?.strongest?.();
  return {
    isPlayer: true,
    id: '__player__',
    shortName: 'You',
    characterName: game?.character?.name ?? 'Wanderer',
    title: titleObj?.name ?? 'Outlaw Misthios',
    name: game?.character?.name ?? 'You',
    tier: mercs?.playerTier ?? 9,
    lv: game?.progress?.level ?? 1,
    look: game?.character?.look ?? {},
    armor: slots.map((s, i) => (s && i !== backIdx ? ITEMS[s.id]?.color ?? null : null)),
    armorIds: slots.map((s) => s?.id ?? null),
    bagId: backIdx >= 0 ? (slots[backIdx]?.id ?? null) : null,
    rankArmor,
    fullSetId,
    wingsColor: fullSetId && RANK_SET_OF[fullSetId] ? RANK_SET_OF[fullSetId].glow : null,
    weapon: heldId,
    heldKind: heldGripKind(heldDef),
    rarityColor: '#f2c94c',
  };
}

/**
 * Builds a compact visual gear & armor-palette strip for the Dossier Inspector (weapon icon +
 * worn armor icons for the Player, or weapon icon + 7-slot armor color crest for revealed NPCs).
 *
 * @param {Object} entry - Player descriptor or revealed hunter record.
 * @returns {HTMLDivElement|null} Visual gear strip element, or null if nothing to display.
 */
function buildDossierVisualStrip(entry) {
  const strip = el('div', 'od-gear-strip');
  let count = 0;

  const pushItemIcon = (itemId, label, tone = '') => {
    const src = safeIconURL(itemId);
    if (!src) return;
    const chip = el('span', 'od-gear-chip' + (tone ? ` ${tone}` : ''));
    chip.title = label;
    const img = el('img');
    img.src = src;
    img.alt = label;
    chip.append(img);
    strip.append(chip);
    count++;
  };

  if (entry.weapon) {
    pushItemIcon(entry.weapon, ITEMS[entry.weapon]?.name ?? entry.weapon, 'weapon');
  }

  if (entry.isPlayer) {
    for (const armorId of entry.armorIds ?? []) {
      if (!armorId) continue;
      pushItemIcon(armorId, ITEMS[armorId]?.name ?? armorId, 'armor');
    }
  } else if (Array.isArray(entry.armor) && entry.armor.some((c) => c !== null)) {
    const swatchBar = el('span', 'od-armor-palette');
    swatchBar.title = entry.armorName ?? 'Armor Palette';
    const slotNames = ['Helm', 'Cuirass', 'Boots', 'Cloak', 'Arms', 'Legs', 'Shoulders'];
    entry.armor.forEach((c, idx) => {
      if (c === null || c === undefined) return;
      const pip = el('i', 'od-armor-swatch');
      pip.style.backgroundColor = hexCss(c);
      pip.title = `${slotNames[idx] ?? 'Armor'}: ${hexCss(c)}`;
      swatchBar.append(pip);
    });
    strip.append(swatchBar);
    count++;
  }

  return count > 0 ? strip : null;
}

/**
 * Groups the 100 unique NPCs (plus the Player on their current Mercenary Tier) into AC Odyssey
 * 5-slot Stage Pages ordered from Tier 9 up to Tier 1, followed by the Guild Enforcer Divisions.
 *
 * How: Buckets the 70 Mercenaries by Tier (`9 → 1`) and the 30 Guild Enforcers by Guild Division
 * (`E–D`, `C`, `B`, `A`, `S`, `SS–EX`), inserts the Player's avatar onto their current `playerTier`
 * page, and chunks each tier into pages of up to 5 standing slots.
 * Why: Mirrors the exact 5-warrior horizontal lineup and bottom Tier Scrubber of Assassin's Creed
 * Odyssey while cleanly accommodating all 100 unique NPCs.
 * Benefits:
 * - Zero crowding: every page shows 5 dramatic full-body standing figures.
 * - Players always see themselves climbing the Mercenary Ladder alongside rivals.
 *
 * @param {Object} game - Live `Game` instance.
 * @returns {Array<{ label: string, sublabel: string, tier: number, isGuild: boolean, hasPlayer: boolean, slots: Array<Object> }>}
 */
export function buildOdysseyPages(game) {
  const mercs = game.mercenaries;
  const pages = [];
  const playerTier = mercs.playerTier;
  const playerEntry = buildPlayerFigureDescriptor(game);

  let playerPlaced = false;
  for (let tier = 9; tier >= 1; tier--) {
    const group = mercs.roster.filter((h) => h.faction === 'mercenary' && h.tier === tier);
    let items = [...group];
    // In your own tier you stand above everyone you have beaten (the ladder runs weakest on the left to
    // strongest on the right): you take the place of the last of them, and the rest of the tier, still
    // unbeaten, stands above you. Its pages are cut from the right, so the page you are on is full.
    const withPlayer = !playerPlaced && tier === playerTier;
    let fromRight = false;
    if (withPlayer) {
      const beaten = group.filter((h) => mercs.defeated.has(h.id));
      items = [...beaten, playerEntry, ...group.filter((h) => !mercs.defeated.has(h.id))];
      fromRight = beaten.length > 0;
      if (!beaten.length) items = [group[0], playerEntry, ...group.slice(1)].filter(Boolean); // as before: second from the left
      playerPlaced = true;
    }
    const totalChunks = Math.max(1, Math.ceil(items.length / 5));
    const cuts = [];
    if (fromRight) for (let end = items.length; end > 0; end -= 5) cuts.unshift(Math.max(0, end - 5));
    else for (let c = 0; c < items.length; c += 5) cuts.push(c);
    for (const [n, c] of cuts.entries()) {
      const slice = items.slice(c, cuts[n + 1] ?? items.length);
      const part = totalChunks > 1 ? ` · ${n + 1}/${totalChunks}` : '';
      pages.push({
        label: `Tier ${tier}${part}`,
        sublabel: tier === 1 ? 'Apex Legends' : tier <= 3 ? 'High-Tier Story Legends' : 'Free-Company Mercenaries',
        tier,
        isGuild: false,
        hasPlayer: slice.some((s) => s.isPlayer),
        slots: slice,
      });
    }
  }

  // Adventurers' Guild Enforcers (30 NPCs across 6 pages of 5)
  const guildHunters = mercs.roster.filter((h) => h.faction === 'guild');
  for (let c = 0; c < guildHunters.length; c += 5) {
    const slice = guildHunters.slice(c, c + 5);
    const ranks = [...new Set(slice.map((h) => h.guildRank))].join('–');
    pages.push({
      label: `Guild ${ranks}`,
      sublabel: "Adventurers' Guild Enforcers",
      tier: slice[0]?.tier ?? 4,
      isGuild: true,
      hasPlayer: false,
      slots: slice,
    });
  }

  return pages;
}

/**
 * Opens the full-screen **AC Odyssey-style Mercenaries & Guild Bounties Menu** (`100` unique NPCs,
 * Fog of War for undiscovered hunters, standing 5-slot showcase stage, Boss/NPC story links,
 * 8-helmet Extreme Bounty controls, and searchable 100-hunter Grid).
 *
 * How: Initializes on the AC Odyssey 5-Slot Stage focused on the first page containing an active
 * hunting Mercenary (or the player's own Mercenary Tier when at peace), supports keyboard Left/Right
 * page stepping, live Fog of War silhouetting for undiscovered hunters, interactive Detail Drawer,
 * and instant switching to the searchable 100-hunter Grid or Bounty & Velaris summary.
 * Why: Directly fulfills the AC Odyssey Mercenaries Menu vision with 100 unique NPCs, fog of war,
 * and high-tier boss/NPC story connections.
 * Benefits:
 * - Atmospheric full-screen showcase matching Assassin's Creed Odyssey's iconic menu layout.
 * - Strictly preserves Fog of War so undiscovered hunters remain shrouded until encountered or
 *   revealed via Boss/NPC Story Intel.
 *
 * @param {Object} game - Live `Game` instance.
 * @param {Function} [onChanged=null] - Callback invoked after paying off a bounty.
 * @returns {HTMLDialogElement} The opened dialog element.
 */
export function openBounty(game, onChanged = null) {
  let viewMode = 'stage'; // 'stage' (AC Odyssey 5-slot showcase) | 'grid' (100-hunter search)
  let filter = 'all';
  let storyStatus = 'all'; // the Stories view's status filter: 'all', 'ready' (to claim), 'open' or 'done'
  let query = '';
  const initialPages = buildOdysseyPages(game);
  const activeIdSet0 = new Set((game.mercenaries?.active ?? []).map((h) => h.id));
  let pageIndex = initialPages.findIndex((pg) => pg.slots.some((s) => activeIdSet0.has(s.id)));
  if (pageIndex < 0) pageIndex = initialPages.findIndex((pg) => pg.hasPlayer);
  if (pageIndex < 0) pageIndex = 0;
  let selectedId = initialPages[pageIndex]?.slots.find((s) => activeIdSet0.has(s.id))?.id
    ?? initialPages[pageIndex]?.slots[0]?.id
    ?? null;
  const yawById = new Map();
  const spinById = new Map();
  let activeTurntable = null;
  let rafId = 0;
  let suppressNextClick = false;
  let gridObserver = null;
  const reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

  const stopAnim = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (gridObserver) {
      gridObserver.disconnect();
      gridObserver = null;
    }
  };

  const dialog = windowed('bounty odyssey-merc-menu', (redraw, close) => {
    stopAnim();
    activeTurntable = null;
    const law = game.law;
    const mercs = game.mercenaries;
    const bounty = law.bountyLevel;
    const meta = law.tierMeta;
    const activeById = new Map(mercs.active.map((h) => [h.id, h]));
    const pages = buildOdysseyPages(game);
    pageIndex = Math.max(0, Math.min(pages.length - 1, pageIndex));
    const currentPage = pages[pageIndex];
    const exileCity = game.gen?.exileCity;
    const inVelaris = inExileSanctuary(exileCity, game.player.x, game.player.z);
    const out = [];
    // how each hunter measures up against you: your level, and how you fight with what you hold
    const yourLv = game.progress?.level ?? 1;
    const yourKind = attackKindOf(ITEMS[game.held?.id]);
    const whereIs = (x, z) => `${big(Math.round(Math.hypot(x - game.player.x, z - game.player.z)))} m ${bearingText(game.player.x, game.player.z, x, z)}`;
    // a fogged hunter is only placed roughly: to the nearest 96 tiles, so the hint never gives them away
    const roughly = (v) => Math.round(v / 96) * 96;
    const trackOnMap = (x, z, name, note, color = '#ff6a4a') => {
      close();
      game.emit('survey', {
        x, z, name, note, color,
        distance: Math.round(Math.hypot(x - game.player.x, z - game.player.z)),
        way: bearing(game.player.x, game.player.z, x, z),
      });
    };

    // ---- Top Full-Screen AC Odyssey Navigation Bar ----
    const topBar = el('header', 'od-header');
    const titleBox = el('div', 'od-title-box');
    const titleRow = el('div', 'od-title-row');
    titleRow.append(
      el('h1', 'od-title', 'MERCENARIES'),
      el('span', 'od-stat-chip gold', `Your Rank: Tier ${mercs.playerTier}`),
      el('span', 'od-stat-chip', `Discovered ${mercs.discovered.size}/${mercs.roster.length}`),
      el('span', 'od-stat-chip', `Defeated ${mercs.defeated.size}/${mercs.roster.length}`)
    );
    titleBox.append(titleRow);

    const modeTabs = el('div', 'od-mode-tabs');
    for (const [mId, mLbl] of [['stage', '⚔ Odyssey Ladder'], ['grid', `☰ All ${mercs.roster.length} Roster`], ['stories', '🏰 Mercenary Stories & Fortresses']]) {
      const btn = el('button', 'od-tab-btn' + (viewMode === mId ? ' on' : ''), mLbl);
      btn.type = 'button';
      btn.addEventListener('click', () => {
        viewMode = mId;
        redraw();
      });
      modeTabs.append(btn);
    }

    const escBtn = el('button', 'od-close-btn');
    escBtn.type = 'button';
    escBtn.append(el('kbd', '', 'ESC'), el('span', '', 'Close'));
    escBtn.addEventListener('click', close);

    topBar.append(titleBox, modeTabs, escBtn);
    out.push(topBar);

    // ---- Unified Slim Bounty Meter & Great Exile Pardon City of Velaris Ribbon ----
    const tileProg = law.bountyTileProgress ?? { filled: 0, total: TILES_PER_HELMET, tiles: 0 };
    const activePursuers = mercs.bountyActive?.length ?? mercs.active.length;
    const ribbon = el('section', 'od-status-ribbon' + (law.isExtreme ? ' extreme' : bounty > 0 ? ' active' : tileProg.tiles > 0 ? ' warming' : '') + (inVelaris ? ' in-velaris' : ''));
    const meterWrap = el('div', 'od-bounty-meter');
    const helms = el('div', 'bounty-helms');
    for (let i = 1; i <= MAX_BOUNTY; i++) helms.append(helmetIcon(i <= bounty, i >= EXTREME_AT));
    const tileBar = el('div', 'od-wanted-tiles');
    tileBar.title = `${tileProg.filled}/${tileProg.total} wanted tiles toward next Red Helmet`;
    for (let t = 0; t < tileProg.total; t++) {
      tileBar.append(el('span', 'od-wanted-tile' + (t < tileProg.filled ? ' on' : '') + (law.isExtreme ? ' extreme' : '')));
    }
    tileBar.append(el('small', 'od-wanted-count', bounty >= MAX_BOUNTY ? 'MAX' : `${tileProg.filled}/${tileProg.total}`));
    meterWrap.append(helms, tileBar);

    const ribInfo = el('div', 'od-ribbon-info');
    if (bounty > 0) {
      ribInfo.append(
        el('b', '', `Bounty Lv ${bounty}/${MAX_BOUNTY} — ${meta.label} · ${activePursuers} Hunter${activePursuers === 1 ? '' : 's'} Pursuing from Across the Globe`),
        el('small', '', law.isExtreme
          ? `Extreme Penalties: ${meta.penaltyText}`
          : '4 tiles = 1 Red Helmet · 3 Helmets: 3 hunters · 4: 6 · 5: 12 · 8: ALL regardless of level.')
      );
    } else if (tileProg.tiles > 0) {
      ribInfo.append(
        el('b', '', `Wanted Bar: ${tileProg.filled}/${tileProg.total} Tiles Toward Helmet 1`),
        el('small', '', 'Fill 4 tiles to ignite 1 Red Helmet. Mercenaries roam across the globe hunting creatures to level up.')
      );
    } else {
      ribInfo.append(
        el('b', '', 'No Active Bounty — Realm at Peace'),
        el('small', '', '4 wanted tiles = 1 Red Helmet · 3 Helmets: 3 hunters · 4: 6 · 5: 12 · 8: ALL Mercenaries hunt regardless of level.')
      );
    }

    const ribAct = el('div', 'od-ribbon-act');
    if (exileCity) {
      const dist = Math.round(Math.hypot(exileCity.x - game.player.x, exileCity.z - game.player.z));
      const dir = bearingText(game.player.x, game.player.z, exileCity.x, exileCity.z);
      if (inVelaris) {
        ribAct.append(el('span', 'od-velaris-pill inside', '⚖ Inside Velaris Neutral Sanctuary (No Fighting)'));
      } else {
        ribAct.append(el('span', 'od-velaris-pill', `⚖ City of Velaris · ${dist} m ${dir} (Cyan Pin)`));
      }
    }
    if (bounty > 0) {
      if (inVelaris) {
        const ransom = law.exileRansom;
        const canPay = game.inv.has('coin', ransom);
        const payBtn = el('button', 'od-ransom-btn' + (canPay ? ' ready' : ''));
        payBtn.type = 'button';
        const coinImg = el('img');
        coinImg.src = iconURL('coin');
        payBtn.append(coinImg, `Pay Velaris Ransom (${big(ransom)})`);
        payBtn.disabled = !canPay;
        payBtn.addEventListener('click', () => {
          if (law.payExileRansom()) {
            onChanged?.();
            redraw();
          }
        });
        ribAct.append(payBtn);
      } else {
        ribAct.append(el('span', 'od-ransom-note', `Ransom: ${big(law.exileRansom)}c · Travel to Velaris to Pay`));
      }
    }
    ribbon.append(meterWrap, ribInfo, ribAct);
    out.push(ribbon);

    // ---- Main Full-Screen Body ----
    const main = el('div', 'od-main');

    // ---- VIEW 1: Authentic Full-Screen AC Odyssey 5-Slot Fog-of-War Stage ----
    if (viewMode === 'stage') {
      const stage = el('section', 'od-stage');
      // tier tabs: jump straight to a tier (or the Guild) instead of stepping page by page
      const tierTabs = el('div', 'od-tier-tabs');
      const groups = [];
      pages.forEach((pg, idx) => {
        const key = pg.isGuild ? 'guild' : `t${pg.tier}`;
        let g = groups.find((x) => x.key === key);
        if (!g) groups.push((g = { key, label: pg.isGuild ? 'Guild' : `T${pg.tier}`, first: idx, ids: [], player: false, current: false }));
        g.ids.push(...pg.slots.filter((s) => !s.isPlayer).map((s) => s.id));
        g.player ||= pg.hasPlayer;
        g.current ||= idx === pageIndex;
      });
      for (const g of groups) {
        const beaten = g.ids.filter((id) => mercs.defeated.has(id)).length;
        const hunting = g.ids.some((id) => activeById.has(id));
        const tab = el('button', `od-tier-tab${g.current ? ' on' : ''}${g.player ? ' player' : ''}${hunting ? ' hunting' : ''}${beaten === g.ids.length ? ' cleared' : ''}`);
        tab.type = 'button';
        tab.append(el('b', '', `${g.player ? '★ ' : ''}${g.label}`), el('small', '', `${beaten}/${g.ids.length}`));
        tab.title = `${g.label === 'Guild' ? "Adventurers' Guild" : `Tier ${g.label.slice(1)}`} · ${beaten} of ${g.ids.length} defeated${g.player ? ' · your tier' : ''}${hunting ? ' · hunting you' : ''}`;
        tab.addEventListener('click', () => {
          pageIndex = g.first;
          selectedId = pages[pageIndex].slots[0]?.id ?? null;
          redraw();
        });
        tierTabs.append(tab);
      }
      stage.append(tierTabs);
      const lineup = el('div', 'od-lineup');

      if (!currentPage.slots.some((s) => s.id === selectedId)) {
        selectedId = currentPage.slots[0]?.id ?? null;
      }

      for (const slot of currentPage.slots) {
        const isPlayer = !!slot.isPlayer;
        const live = activeById.get(slot.id);
        const h = live ?? slot;
        const revealed = isPlayer || mercs.isDiscovered(slot.id);
        const isDefeated = !isPlayer && mercs.defeated.has(slot.id);
        const isHunting = !!live;
        const isSelected = slot.id === selectedId;
        const stats = !isPlayer ? (live ?? (Number.isFinite(h.lv) ? scaleStatsForLevel(h, h.lv) : scaleHunterStats(slot, game.progress?.level ?? 1, Math.max(1, bounty)))) : null;

        const card = el('button', `od-slot${isSelected ? ' selected' : ''}${!revealed ? ' fogged' : ''}${isHunting ? ' hunting' : ''}${isDefeated ? ' defeated' : ''}${isPlayer ? ' player' : ''}`);
        card.type = 'button';

        // Overhead AC Odyssey Level Shield & Name / Undiscovered Header
        const headBox = el('div', 'od-slot-head');
        // the crest's colour says how dangerous they are for your level (a guild crest keeps its rank)
        const danger = revealed && !isPlayer && !isDefeated ? dangerOf(stats.lv, yourLv) : null;
        const crest = el('span', 'od-crest' + (isPlayer ? ' player' : h.faction === 'guild' ? ' guild' : !revealed ? ' fog' : '') + (danger ? ` danger-${danger.key}` : ''),
          isPlayer ? `${h.lv}` : !revealed ? '?' : h.faction === 'guild' ? h.guildRank : `${danger?.key === 'skull' ? '💀 ' : ''}${stats.lv}`);
        if (danger) crest.title = `Lv ${stats.lv} · ${danger.label} (${danger.gap >= 0 ? '+' : ''}${danger.gap} levels from you)`;
        headBox.append(crest);

        if (isPlayer) {
          headBox.append(
            el('b', 'od-slot-name', 'You'),
            el('small', 'od-slot-title', `« ${h.title} »`)
          );
        } else if (revealed) {
          const titleEl = el('small', 'od-slot-title', `« ${h.title} »`);
          if (h.rarityColor) titleEl.style.color = h.rarityColor;
          headBox.append(
            el('b', 'od-slot-name', h.shortName),
            titleEl
          );
        } else {
          headBox.append(
            el('b', 'od-slot-name fog', 'Undiscovered'),
            el('small', 'od-slot-title fog', h.storyLink ? '📖 Boss / NPC Story Intel' : `Tier ${h.tier} · Fog of War`)
          );
        }
        // one line on what to do next: where they are, how your weapon fares, or where to look
        if (!isPlayer) {
          const hasSpot = Number.isFinite(h.x) && Number.isFinite(h.z);
          let next = null;
          if (!revealed) {
            next = hasSpot ? ['hint', `🧭 Roams near ${whereIs(roughly(h.x), roughly(h.z))}`] : h.storyLink ? ['hint', `📖 Ask ${h.storyLink.targetName}`] : null;
          } else if (isDefeated) {
            const ally = game.command?.allies.some((a) => a.id === h.id);
            next = ally ? ['good', '★ In your warband'] : game.command?.canCommandAllies ? ['good', '⚔ Can be recruited'] : ['none', 'Beaten · rematch any time'];
          } else {
            const m = matchupOf(h, yourKind);
            if (m.text) next = [m.tone, `${m.tone === 'good' ? '▲' : m.tone === 'bad' ? '▼' : '◆'} ${m.text}`];
          }
          if (next) headBox.append(el('small', `od-slot-next ${next[0]}`, next[1]));
          if (revealed && !isDefeated && hasSpot) headBox.append(el('small', 'od-slot-where', `${isHunting ? '⚔' : '📍'} ${whereIs(h.x, h.z)}`));
        }
        card.append(headBox);

        // Full-body standing 3D voxel PlayerModel figure canvas (shrouded 3D silhouette when fogged!)
        const figWrap = el('div', 'od-fig-wrap');
        const initialYaw = yawById.get(slot.id) ?? DEFAULT_FIGURE_YAW;
        const figFlags = { hunting: isHunting, defeated: isDefeated };
        const figCanvas = renderFigureCanvas(h, revealed, figFlags, { yaw: initialYaw });
        figWrap.append(figCanvas);
        if (isSelected) figWrap.append(el('span', 'od-turn-hint', '⟲ Drag 360°'));
        card.append(figWrap);

        // Interactive 360° drag-to-rotate turntable per slot
        let dragging = false;
        let moved = false;
        let startX = 0;
        let lastX = 0;
        figCanvas.addEventListener('pointerdown', (e) => {
          dragging = true;
          moved = false;
          startX = lastX = e.clientX;
          spinById.set(slot.id, 0);
          activeTurntable = { id: slot.id, canvas: figCanvas, entry: h, revealed, flags: figFlags, dragging: true };
          figCanvas.setPointerCapture?.(e.pointerId);
        });
        figCanvas.addEventListener('pointermove', (e) => {
          if (!dragging) return;
          if (Math.abs(e.clientX - startX) > 4) moved = true;
          const spin = (e.clientX - lastX) * 0.015;
          const nextYaw = (yawById.get(slot.id) ?? DEFAULT_FIGURE_YAW) + spin;
          yawById.set(slot.id, nextYaw);
          spinById.set(slot.id, spin);
          lastX = e.clientX;
          renderFigureToCanvas(figCanvas, h, revealed, figFlags, { yaw: nextYaw, time: performance.now() / 1000 });
        });
        const endDrag = () => {
          if (!dragging) return;
          dragging = false;
          if (activeTurntable?.id === slot.id) activeTurntable.dragging = false;
          if (moved) {
            suppressNextClick = true;
            setTimeout(() => { suppressNextClick = false; }, 0);
          }
        };
        figCanvas.addEventListener('pointerup', endDrag);
        figCanvas.addEventListener('pointercancel', endDrag);

        if (isSelected) {
          activeTurntable = { id: slot.id, canvas: figCanvas, entry: h, revealed, flags: figFlags, dragging: false };
        }

        // Clean dedicated footer badge BELOW boots (zero overlap!)
        const slotFoot = el('div', 'od-slot-foot');
        if (isHunting) slotFoot.append(el('span', 'od-flag hunting', '⚔ HUNTING'));
        else if (isDefeated) slotFoot.append(el('span', 'od-flag defeated', 'DEFEATED ✓'));
        else if (isPlayer) slotFoot.append(el('span', 'od-flag player', 'YOUR TIER'));
        else if (revealed && h.storyLink) slotFoot.append(el('span', 'od-flag story', '📖 STORY LEGEND'));
        else if (!revealed) slotFoot.append(el('span', 'od-flag fog', 'UNDISCOVERED'));
        else slotFoot.append(el('span', 'od-flag neutral', h.faction === 'guild' ? `GUILD ${h.guildRank}` : `TIER ${h.tier}`));
        card.append(slotFoot);

        card.addEventListener('click', () => {
          if (suppressNextClick) {
            suppressNextClick = false;
            return;
          }
          selectedId = slot.id;
          redraw();
        });
        lineup.append(card);
      }

      stage.append(lineup);

      // ---- Bottom AC Odyssey Tier Scrubber Bar ----
      const scrubber = el('div', 'od-scrubber');
      const tierHeading = el('div', 'od-tier-heading');
      tierHeading.append(
        el('strong', '', currentPage.label.toUpperCase()),
        el('small', '', `${currentPage.sublabel} · Page ${pageIndex + 1}/${pages.length} · ← / → Keys`)
      );

      const navRow = el('div', 'od-nav-row');
      const prevBtn = el('button', 'od-nav-btn', '◀ PREVIOUS');
      prevBtn.type = 'button';
      prevBtn.disabled = pageIndex <= 0;
      prevBtn.addEventListener('click', () => {
        if (pageIndex > 0) {
          pageIndex--;
          selectedId = pages[pageIndex].slots[0]?.id ?? null;
          redraw();
        }
      });

      const track = el('div', 'od-pip-track');
      pages.forEach((pg, idx) => {
        const hasHunting = pg.slots.some((s) => activeById.has(s.id));
        const hasRevealed = pg.slots.some((s) => !s.isPlayer && mercs.isDiscovered(s.id));
        const allDefeated = pg.slots.filter((s) => !s.isPlayer).every((s) => mercs.defeated.has(s.id));
        const pip = el('button', `od-pip${idx === pageIndex ? ' current' : ''}${pg.hasPlayer ? ' player' : ''}${hasHunting ? ' hunting' : ''}${allDefeated ? ' defeated' : hasRevealed ? ' seen' : ' fog'}`);
        pip.type = 'button';
        pip.title = `${pg.label} — ${pg.sublabel}`;
        pip.addEventListener('click', () => {
          pageIndex = idx;
          selectedId = pages[pageIndex].slots[0]?.id ?? null;
          redraw();
        });
        track.append(pip);
      });

      const nextBtn = el('button', 'od-nav-btn', 'NEXT ▶');
      nextBtn.type = 'button';
      nextBtn.disabled = pageIndex >= pages.length - 1;
      nextBtn.addEventListener('click', () => {
        if (pageIndex < pages.length - 1) {
          pageIndex++;
          selectedId = pages[pageIndex].slots[0]?.id ?? null;
          redraw();
        }
      });

      navRow.append(prevBtn, track, nextBtn);
      scrubber.append(tierHeading, navRow);
      stage.append(scrubber);
      main.append(stage);

      // ---- Selected Mercenary 2-Column Dossier Drawer ----
      const selSlot = currentPage.slots.find((s) => s.id === selectedId) ?? currentPage.slots[0];
      if (selSlot) {
        const drawer = el('section', 'od-inspector');
        const colLeft = el('div', 'od-insp-col');
        const colRight = el('div', 'od-insp-col side');

        if (selSlot.isPlayer) {
          const weaponName = selSlot.weapon ? (ITEMS[selSlot.weapon]?.name ?? selSlot.weapon) : 'Unarmed';
          const playerStrip = buildDossierVisualStrip(selSlot);
          colLeft.append(
            el('h2', '', `You (${selSlot.characterName}) — Tier ${mercs.playerTier} Mercenary (Lv ${selSlot.lv})`),
            el('p', 'bh-meta', `Equipped Title: « ${selSlot.title} » · Armed: ${weaponName} · Defeated: ${mercs.defeated.size}/100 · Guild Kills: ${mercs.guildKills}`),
            ...(playerStrip ? [playerStrip] : []),
            el('small', '', 'Defeat higher-tier Mercenaries and Adventurers\' Guild Enforcers to climb all the way to Tier 1.')
          );
          const vBox = el('div', 'od-story-box');
          vBox.append(
            el('b', '', '⚖ Great Exile Pardon City of Velaris'),
            el('p', '', 'A Neutral Fantasy Castle-City where no fighting is allowed. Travel inside its teal-spired walls to speak with High Arbiter Morvain, pay your Exile Ransom, or trade with Quartermaster Cassia even during an Extreme Bounty Embargo.')
          );
          colRight.append(vBox);
        } else {
          const live = activeById.get(selSlot.id);
          const h = live ?? selSlot;
          const revealed = mercs.isDiscovered(selSlot.id);
          if (!revealed) {
            drawer.classList.add('fogged');
            colLeft.append(
              el('h2', '', `Undiscovered ${h.faction === 'guild' ? `Rank ${h.guildRank} Guild Enforcer` : `Tier ${h.tier} Mercenary`} (#${h.ladderIndex})`),
              el('p', 'bh-meta', 'Shrouded in Fog of War. Encounter this rival during a bounty hunt, raise your Bounty Level, or uncover clues through Bosses and NPCs to reveal their identity, armor, skills, and weaknesses.')
            );
            if (Number.isFinite(h.x) && Number.isFinite(h.z)) {
              // only the rough area, to the nearest 96 tiles: going there is how you meet them
              const rx = roughly(h.x), rz = roughly(h.z);
              const nextBar = el('div', 'od-next-step');
              const searchBtn = el('button', 'od-track-btn', `🧭 Search the Area · ${whereIs(rx, rz)}`);
              searchBtn.type = 'button';
              searchBtn.addEventListener('click', () => trackOnMap(rx, rz, '🧭 Rumoured hunter', `An undiscovered ${h.faction === 'guild' ? 'Guild Enforcer' : `Tier ${h.tier} mercenary`} roams somewhere near here.`, '#8fb8d9'));
              nextBar.append(el('span', 'od-match-chip hint', 'Meet them to lift the fog'), searchBtn);
              colLeft.append(nextBar);
            }
            const storyBox = el('div', 'od-story-box fog');
            if (h.storyLink) {
              storyBox.append(
                el('b', '', `📖 Story Rumor · Linked to ${h.storyLink.targetName}`),
                el('p', '', h.storyLink.clue)
              );
            } else {
              storyBox.append(
                el('b', '', '🌫 How to Lift the Fog of War'),
                el('p', '', 'Raise your bounty across cities, villages, or ports to draw higher-tier hunters onto your trail, or talk to Hesper, Village Elders, Guild Masters, and High Arbiter Morvain.')
              );
            }
            colRight.append(storyBox);
          } else {
            const arch = ARCHETYPES[h.archetype] ?? ARCHETYPES.vanguard;
            const str = STRENGTHS[h.strength];
            const wk = WEAKNESSES[h.weakness];
            const stats = live ?? (Number.isFinite(h.lv) ? scaleStatsForLevel(h, h.lv) : scaleHunterStats(h, game.progress?.level ?? 1, Math.max(1, bounty)));
            const weaponName = ITEMS[h.weapon]?.name ?? h.weapon;
            const headLine = el('div', 'od-insp-head');
            const titleSpan = el('span', 'bh-title', `« ${h.title} »`);
            if (h.rarityColor) titleSpan.style.color = h.rarityColor;
            headLine.append(
              el('span', `bh-badge ${h.faction}`, h.faction === 'guild' ? `Guild ${h.guildRank}` : `Tier ${h.tier} Mercenary`),
              el('strong', '', `${h.shortName} · Lv ${stats.lv}`),
              titleSpan
            );
            const dist = Math.round(Math.hypot((h.x ?? 0) - game.player.x, (h.z ?? 0) - game.player.z));
            const dir = bearingText(game.player.x, game.player.z, h.x ?? 0, h.z ?? 0);
            if (live) {
              headLine.append(el('span', 'bh-dist', `⚔ HUNTING · ${dist} m ${dir}`));
            } else if (mercs.defeated.has(h.id)) {
              headLine.append(el('span', 'bh-status', 'DEFEATED ✓'));
            } else if (Number.isFinite(h.x) && Number.isFinite(h.z)) {
              headLine.append(el('span', 'bh-status', `${h.activity ?? 'Hunting creatures'} · ${dist} m ${dir}`));
            }
            const dropPreview = rollHunterLoot(h, 1, !mercs.defeated.has(h.id))
              .map((d) => `${d.count} ${d.name}`)
              .join(', ');
            const hunterStrip = buildDossierVisualStrip(h);
            // the next step, up front: how they measure up against you, and a way to go and find them
            const nextBar = el('div', 'od-next-step');
            const beaten = mercs.defeated.has(h.id);
            if (!beaten) {
              const dg = dangerOf(stats.lv, yourLv), m = matchupOf(h, yourKind);
              nextBar.append(el('span', `od-danger-chip danger-${dg.key}`, `${dg.key === 'skull' ? '💀 ' : ''}${dg.label} · ${dg.gap >= 0 ? '+' : ''}${dg.gap} Lv`));
              if (m.text) nextBar.append(el('span', `od-match-chip ${m.tone}`, m.text));
            } else {
              nextBar.append(el('span', 'od-match-chip good', game.command?.allies.some((a) => a.id === h.id) ? '★ In your warband' : game.command?.canCommandAllies ? '⚔ Beaten: recruit them below' : '✓ Beaten'));
            }
            if (Number.isFinite(h.x) && Number.isFinite(h.z) && !beaten) {
              const trackBtn = el('button', 'od-track-btn', `📍 Track on Map · ${whereIs(h.x, h.z)}`);
              trackBtn.type = 'button';
              trackBtn.addEventListener('click', () => trackOnMap(h.x, h.z, `⚔ ${h.shortName}`, `${h.faction === 'guild' ? `Guild ${h.guildRank}` : `Tier ${h.tier}`} · Lv ${stats.lv} — ${h.activity ?? 'Hunting creatures'}`));
              nextBar.append(trackBtn);
            }
            colLeft.append(
              headLine,
              nextBar,
              el('small', 'bh-gear', `🛡 ${h.armorName} · ⚔ ${weaponName} · ${arch.label} · 🐺 ${h.creatureKills ?? 0} beasts · Reward: ${big(stats.coins)} coins, ${big(stats.xp)} XP`),
              ...(hunterStrip ? [hunterStrip] : []),
              el('small', 'bh-drops', `🎁 Guaranteed Drops: ${dropPreview}`),
              el('p', 'bh-cry', `"${h.cry}" — ${h.bio}`)
            );
            if (h.skills?.length) {
              const skRow = el('div', 'bh-skills');
              for (const sid of h.skills) {
                const sk = HUNTER_SKILLS[sid];
                if (!sk) continue;
                const pill = el('span', 'bh-skill-pill', `${sk.icon} ${sk.name}`);
                pill.title = sk.text;
                skRow.append(pill);
              }
              colLeft.append(skRow);
            }
            const traitRow = el('div', 'od-insp-traits');
            if (str) traitRow.append(el('span', 'bh-trait str', `+ ${str.label}: ${str.text}`));
            if (wk) traitRow.append(el('span', 'bh-trait wk', `- ${wk.label}: ${wk.text}`));
            colRight.append(traitRow);

            // Hero Warband Command action: Heroes can recruit Mercenaries & Guild Adventurers directly
            const cmd = game.command;
            if (cmd) {
              const inWarband = cmd.allies.some((a) => a.id === h.id);
              const heroBox = el('div', 'od-story-box');
              if (inWarband) {
                const disBtn = el('button', 'od-ransom-btn', `Dismiss ${h.shortName} from Warband`);
                disBtn.type = 'button';
                disBtn.addEventListener('click', () => {
                  cmd.dismissAlly(h.id);
                  onChanged?.();
                  redraw();
                });
                heroBox.append(el('b', '', '⚔ In Your Hero Warband'), disBtn);
              } else if (cmd.canCommandAllies) {
                const check = cmd.canRecruitAlly(h.id);
                const recBtn = el('button', 'od-ransom-btn' + (check.ok ? ' ready' : ''), `⚔ Recruit ${h.shortName} (${cmd.allies.length}/${cmd.allyCap})`);
                recBtn.type = 'button';
                recBtn.disabled = !check.ok;
                if (!check.ok && check.reason) recBtn.title = check.reason;
                recBtn.addEventListener('click', () => {
                  if (cmd.recruitAlly(h.id)) {
                    onChanged?.();
                    redraw();
                  }
                });
                heroBox.append(el('b', '', '⚔ Hero Command Authority'), recBtn);
              } else {
                heroBox.append(
                  el('b', '', '⚔ Hero Command Locked'),
                  el('p', '', 'Earn and equip the Hero title (Path of the Sovereign & Hero) to recruit and command Mercenaries & Adventurers.')
                );
              }
              colRight.append(heroBox);
            }

            if (h.storyLink) {
              const storyBox = el('div', 'od-story-box');
              storyBox.append(
                el('b', '', `📖 ${h.storyLink.chapter} · Linked to ${h.storyLink.targetName}`),
                el('p', '', h.storyLink.lore)
              );
              colRight.append(storyBox);
            }
          }
        }
        drawer.append(colLeft, colRight);
        main.append(drawer);
      }
    }

    // ---- VIEW 2: All 100 Hunters Searchable Full-Screen Grid (with Fog of War preserved!) ----
    if (viewMode === 'grid') {
      const gridWrap = el('div', 'od-grid-view');
      if (law.list.length) {
        const sec = el('section', 'bounty-section');
        sec.append(el('h2', '', `Wanted Across the Realm (${law.list.length}) — Travel to City of Velaris to Pay Ransom`));
        const grid = el('div', 'bounty-places');
        for (const w of law.list) {
          const fine = law.fine(w.key);
          const row = el('div', 'bounty-place-row');
          const info = el('div', 'bounty-place-info');
          info.append(
            el('b', '', `${w.name} (${KIND_LABELS[w.kind] ?? 'Settlement'})`),
            el('small', '', `${'★'.repeat(w.heat)}${'☆'.repeat(MAX_HEAT - w.heat)} · ${CRIME_LABELS[w.crime] ?? 'Crime'}`)
          );
          row.append(info, el('span', 'bh-status', `Local Fine: ${big(fine)}c · Velaris Ransom`));
          grid.append(row);
        }
        sec.append(grid);
        gridWrap.append(sec);
      }

      const ladderSec = el('section', 'bounty-section od-ladder-full');
      const ladderHead = el('div', 'bounty-ladder-head');
      ladderHead.append(el('h2', '', `The Hundred — Mercenary & Guild Ladder (${mercs.roster.length})`));
      const search = document.createElement('input');
      search.type = 'search';
      search.className = 'bounty-search';
      search.placeholder = 'Search discovered hunters, story clues, tiers…';
      search.value = query;
      ladderHead.append(search);
      ladderSec.append(ladderHead);

      const mercTotal = mercs.roster.filter((h) => h.faction === 'mercenary').length;
      const guildTotal = mercs.roster.filter((h) => h.faction === 'guild').length;
      const storyTotal = mercs.roster.filter((h) => !!h.storyLink).length;
      const tabs = el('div', 'bounty-tabs');
      for (const [id, label] of [
        ['all', `All (${mercs.roster.length})`],
        ['discovered', `Discovered (${mercs.discovered.size})`],
        ['story', `📖 Story Legends (${storyTotal})`],
        ['mercenary', `Mercenaries (${mercTotal})`],
        ['guild', `Guild Enforcers (${guildTotal})`],
        ['defeated', `Defeated (${mercs.defeated.size})`],
      ]) {
        const b = el('button', 'qpill' + (filter === id ? ' on' : ''), label);
        b.type = 'button';
        b.addEventListener('click', () => {
          filter = id;
          redraw();
        });
        tabs.append(b);
      }
      ladderSec.append(tabs);

      const ladderGrid = el('div', 'bounty-ladder-grid');
      const renderLadder = () => {
        const q = query.trim().toLowerCase();
        const filtered = mercs.roster.filter((h) => {
          const known = mercs.isDiscovered(h.id);
          if (filter === 'discovered' && !known) return false;
          if (filter === 'story' && !h.storyLink) return false;
          if (filter === 'mercenary' && h.faction !== 'mercenary') return false;
          if (filter === 'guild' && h.faction !== 'guild') return false;
          if (filter === 'defeated' && !mercs.defeated.has(h.id)) return false;
          if (!q) return true;
          if (!known) {
            return `tier ${h.tier}`.includes(q)
              || (h.storyLink?.clue ?? '').toLowerCase().includes(q)
              || (h.storyLink?.targetName ?? '').toLowerCase().includes(q)
              || 'undiscovered'.includes(q);
          }
          const skillText = (h.skills ?? []).map((sid) => HUNTER_SKILLS[sid]?.name ?? '').join(' ').toLowerCase();
          return (
            h.name.toLowerCase().includes(q)
            || h.title.toLowerCase().includes(q)
            || (h.armorName ?? '').toLowerCase().includes(q)
            || (h.guildRank ?? '').toLowerCase().includes(q)
            || (h.storyLink?.targetName ?? '').toLowerCase().includes(q)
            || skillText.includes(q)
          );
        });

        if (gridObserver) {
          gridObserver.disconnect();
          gridObserver = null;
        }
        const pendingThumbs = [];
        const paintThumb = (canvas, entry, known, flags) => {
          if (canvas.dataset.rendered) return;
          canvas.dataset.rendered = '1';
          if (!renderFigureToCanvas(canvas, entry, known, flags)) {
            const fallback = renderFigureCanvas(entry, known, flags, { width: 96, height: 144, className: 'od-grid-thumb' });
            canvas.getContext?.('2d')?.drawImage(fallback, 0, 0, canvas.width, canvas.height);
          }
        };

        const cards = [];
        for (const h of filtered) {
          const known = mercs.isDiscovered(h.id);
          const isDefeated = mercs.defeated.has(h.id);
          const isHunting = activeById.has(h.id);
          const arch = ARCHETYPES[h.archetype] ?? ARCHETYPES.vanguard;
          const str = STRENGTHS[h.strength];
          const wk = WEAKNESSES[h.weakness];
          const row = el('div', `bounty-ladder-card ${h.faction}${isDefeated ? ' defeated' : ''}${isHunting ? ' hunting' : ''}${!known ? ' unknown fogged' : ''}`);
          const wrap = el('div', 'od-grid-card-wrap');
          const thumb = document.createElement('canvas');
          thumb.width = 96;
          thumb.height = 144;
          thumb.className = 'od-grid-thumb';
          const infoCol = el('div', 'od-grid-card-info');
          const badge = el('span', `bh-badge ${h.faction}`, h.faction === 'guild' ? `Guild ${h.guildRank}` : `Tier ${h.tier}`);
          const status = isHunting ? 'HUNTING' : isDefeated ? 'Defeated ✓' : known ? 'Discovered' : 'Fog of War';
          const headRow = el('div', 'bh-top');
          headRow.append(badge, el('span', 'bh-status', status));
          if (!known) {
            infoCol.append(
              headRow,
              el('b', '', `Undiscovered ${h.faction === 'guild' ? 'Guild Enforcer' : 'Mercenary'} #${h.ladderIndex}`),
              el('small', '', h.storyLink ? `📖 ${h.storyLink.clue}` : `Shrouded in fog · Encounter in the realm or raise your bounty to reveal`)
            );
          } else {
            const titleLine = el('div', 'bh-ladder-title', `« ${h.title} »`);
            if (h.rarityColor) titleLine.style.color = h.rarityColor;
            const skNames = (h.skills ?? []).map((sid) => HUNTER_SKILLS[sid] ? `${HUNTER_SKILLS[sid].icon} ${HUNTER_SKILLS[sid].name}` : sid).join(' · ');
            infoCol.append(
              headRow,
              titleLine,
              el('b', '', `${h.shortName} · ${arch.label}`),
              el('small', 'bh-ladder-gear', `🛡 ${h.armorName}`),
              el('small', 'bh-ladder-skills', skNames),
              el('small', '', `${str?.label ?? ''} · ${wk?.label ?? ''}`)
            );
            if (h.storyLink) infoCol.append(el('small', 'od-story-mini', `📖 ${h.storyLink.chapter} (${h.storyLink.targetName})`));
          }
          wrap.append(thumb, infoCol);
          row.append(wrap);
          pendingThumbs.push({ thumb, h, known, flags: { hunting: isHunting, defeated: isDefeated } });
          cards.push(row);
        }
        if (!cards.length) cards.push(el('p', 'rest', 'No mercenaries match that filter.'));
        ladderGrid.replaceChildren(...cards);

        if (typeof IntersectionObserver !== 'undefined') {
          const byCanvas = new WeakMap();
          gridObserver = new IntersectionObserver((entries) => {
            for (const item of entries) {
              if (!item.isIntersecting) continue;
              const job = byCanvas.get(item.target);
              if (job) paintThumb(job.thumb, job.h, job.known, job.flags);
              gridObserver?.unobserve(item.target);
            }
          }, { root: ladderGrid, rootMargin: '120px' });
          for (const job of pendingThumbs) {
            byCanvas.set(job.thumb, job);
            gridObserver.observe(job.thumb);
          }
        } else {
          for (const job of pendingThumbs.slice(0, 15)) {
            paintThumb(job.thumb, job.h, job.known, job.flags);
          }
        }
      };

      search.addEventListener('input', () => {
        query = search.value;
        renderLadder();
      });
      renderLadder();
      ladderSec.append(ladderGrid);
      gridWrap.append(ladderSec);
      main.append(gridWrap);
    }

    // ---- VIEW 3: Mercenary Story Quests (36) & Continental Fortress Raids (48) ----
    if (viewMode === 'stories') {
      const ws = game.worldStory;
      const gridWrap = el('div', 'od-grid-view');
      const sec = el('section', 'bounty-section od-ladder-full');
      const totalForts = game.gen?.fortresses?.size ?? 48;
      const mercQuests = ws ? ws.quests.filter((q) => q.isMerc) : [];
      // a region's own mercenary contracts: chapters of its story arc that the Chronicle leaves to this menu
      const contracts = ws ? ws.quests.filter((q) => !q.isMerc && q.kind === 'merc') : [];
      const mercDone = ws ? mercQuests.filter((q) => ws.completed.has(q.id)).length : 0;
      const ladderHead = el('div', 'bounty-ladder-head');
      ladderHead.append(el('h2', '', `Mercenary Sagas (${mercDone}/${mercQuests.length}) & Fortress Raids (${ws?.liberated?.size ?? 0}/${totalForts})`));
      sec.append(ladderHead);

      if (ws) {
        const subTabs = el('div', 'bounty-tabs');
        for (const [id, label] of [
          ['all', `Mercenary Quests (${mercQuests.length + contracts.length})`],
          ['fortresses', `Continental Fortresses (${totalForts})`],
        ]) {
          const b = el('button', 'qpill' + ((filter === id || (id === 'all' && filter !== 'fortresses')) ? ' on' : ''), label);
          b.type = 'button';
          b.addEventListener('click', () => {
            filter = id;
            redraw();
          });
          subTabs.append(b);
        }
        sec.append(subTabs);

        // A quest or fortress as a card that reads top to bottom: its status and name, chips for its
        // level, saga and distance, a few lines of its story (all of it on hover), and one action
        // across the foot.
        const questCard = (status, icon, title, chips, text, act) => {
          const card = el('article', `od-quest-card ${status}`);
          const top = el('div', 'od-quest-top');
          top.append(el('span', 'od-quest-icon', icon), el('b', '', title));
          const chipRow = el('div', 'od-quest-chips');
          for (const [cls, label] of chips) if (label) chipRow.append(el('span', `od-quest-chip ${cls}`, label));
          const body = el('p', 'od-quest-text', text);
          body.title = text;
          act.classList.add('od-quest-act');
          card.append(top, chipRow, body, act);
          return card;
        };
        const statusOf = (ready, done) => (done ? 'done' : ready ? 'ready' : 'open');
        const rank = { ready: 0, open: 1, done: 2 };
        const entries = [];

        const listGrid = el('div', 'bounty-ladder-grid od-quest-grid');
        if (filter === 'fortresses') {
          const forts = [...(game.gen?.fortresses?.values() ?? [])].sort((a, b) => a.level - b.level);
          for (const f of forts) {
            const done = ws.liberated.has(f.key);
            const cap = mercs.roster[f.captainIdx % mercs.roster.length];
            const dist = Math.round(Math.hypot(f.x - game.player.x, f.z - game.player.z));
            const dir = bearingText(game.player.x, game.player.z, f.x, f.z);
            const danger = done ? null : dangerOf(f.level, yourLv);
            // a liberated fortress's story chapters (a region's arc or a saga) are claimed here
            const unclaimed = done ? ws.quests.filter((q) => q.fortressKey === f.key && ws.completed.has(q.id) && !ws.claimed.has(q.id)) : [];
            const ready = unclaimed.length > 0;
            const act = el('button', 'od-ransom-btn' + (done && !ready ? '' : ' ready') + (ready ? ' claim' : ''), ready ? '★ Claim Reward' : done ? 'Liberated ✓' : '📍 Locate Fortress');
            act.type = 'button';
            act.addEventListener('click', () => {
              if (ready) {
                for (const q of unclaimed) ws.claim(q.id);
                onChanged?.();
                redraw();
                return;
              }
              const linked = ws.quests.find((q) => q.fortressKey === f.key && !ws.claimed.has(q.id));
              if (linked) ws.track(linked.id);
              close();
              game.emit('survey', {
                x: f.x + 0.5,
                z: f.z + 0.5,
                name: `🏰 ${f.name}`,
                distance: dist,
                way: bearing(game.player.x, game.player.z, f.x + 0.5, f.z + 0.5),
                color: f.color,
                note: `${f.tierLabel} (Lv ${f.level}) — Defeat ${cap?.shortName ?? 'Warlord'} & garrison, then claim the War Banner.`,
              });
            });
            act.disabled = done && !ready;
            const status = statusOf(ready, done && !ready);
            entries.push({ status, dist, card: questCard(status, ready ? '★' : done ? '✓' : '🏰', f.name, [
              [`lv${danger ? ` danger-${danger.key}` : ''}`, `Lv ${f.level}`],
              ['', f.tierLabel],
              ['where', done ? null : `📍 ${big(dist)} m ${dir}`],
            ], `Commander ${cap?.name ?? 'Warlord'} holds it with ${f.raiders} raiders. Defeat them all, then seize the War Banner.`, act) });
          }
        } else {
          for (const q of [...mercQuests, ...contracts]) {
            const isComp = ws.completed.has(q.id);
            const isClaimed = ws.claimed.has(q.id);
            const dist = Math.round(Math.hypot(q.x - game.player.x, q.z - game.player.z));
            const dir = bearingText(game.player.x, game.player.z, q.x, q.z);
            const danger = isComp ? null : dangerOf(q.level, yourLv);
            const act = el('button', 'od-ransom-btn' + (isClaimed ? '' : ' ready') + (isComp && !isClaimed ? ' claim' : ''), isClaimed ? 'Claimed ✓' : isComp ? '★ Claim Reward' : '📍 Track & Raid');
            act.type = 'button';
            act.disabled = isClaimed;
            act.addEventListener('click', () => {
              if (isComp && !isClaimed) {
                ws.claim(q.id);
                onChanged?.();
                redraw();
              } else {
                ws.track(q.id);
                close();
                game.emit('showguide', { quest: { id: 'worldstory:tracked' }, follow: true });
              }
            });
            const status = statusOf(isComp && !isClaimed, isClaimed);
            entries.push({ status, dist, card: questCard(status, isClaimed ? '✓' : isComp ? '★' : '⚔', q.title, [
              [`lv${danger ? ` danger-${danger.key}` : ''}`, `Lv ${q.level}`],
              ['', q.arcName],
              ['where', isClaimed ? null : `📍 ${big(dist)} m ${dir}`],
            ], `${q.text} — ${q.hesperLink}`, act) });
          }
        }
        // a status filter, and the order to act in: rewards to claim first, then the nearest open
        // ones, and what is done last
        const counts = { ready: 0, open: 0, done: 0 };
        for (const e of entries) counts[e.status]++;
        if (storyStatus !== 'all' && !counts[storyStatus]) storyStatus = 'all';
        const statusTabs = el('div', 'bounty-tabs od-quest-status');
        for (const [id, label] of [['all', `All (${entries.length})`], ['ready', `★ Ready to Claim (${counts.ready})`], ['open', `Open (${counts.open})`], ['done', `Done (${counts.done})`]]) {
          if (id === 'ready' && !counts.ready) continue;
          const b = el('button', 'qpill' + (storyStatus === id ? ' on' : '') + (id === 'ready' ? ' ready' : ''), label);
          b.type = 'button';
          b.addEventListener('click', () => {
            storyStatus = id;
            redraw();
          });
          statusTabs.append(b);
        }
        sec.append(statusTabs);
        entries.sort((a, b) => rank[a.status] - rank[b.status] || (a.status === 'open' ? a.dist - b.dist : 0));
        const shown = entries.filter((e) => storyStatus === 'all' || e.status === storyStatus);
        listGrid.replaceChildren(...shown.map((e) => e.card));
        if (!shown.length) listGrid.append(el('p', 'rest', 'Nothing here yet.'));
        sec.append(listGrid);
      }
      gridWrap.append(sec);
      main.append(gridWrap);
    }

    out.push(main);
    return out;
  });

  // Smooth turntable inertia & idle breathing for the active 3D stage slot (single shared WebGL context)
  let lastFrameMs = typeof performance !== 'undefined' ? performance.now() : 0;
  let lastDrawMs = 0;
  const tickTurntable = (now) => {
    if (!dialog.isConnected || !dialog.open) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(tickTurntable);
    if (viewMode !== 'stage' || !activeTurntable) return;
    const dt = Math.min(0.05, Math.max(0, (now - lastFrameMs) / 1000));
    lastFrameMs = now;
    const t = activeTurntable;
    let spin = spinById.get(t.id) ?? 0;
    const spinning = !t.dragging && Math.abs(spin) > 0.0005;
    if (spinning) {
      const nextYaw = (yawById.get(t.id) ?? DEFAULT_FIGURE_YAW) + spin;
      yawById.set(t.id, nextYaw);
      spin *= Math.exp(-dt * 5.5);
      spinById.set(t.id, Math.abs(spin) > 0.0005 ? spin : 0);
    }
    const animateIdle = !reducedMotion && (t.revealed || t.entry.isPlayer);
    if (!spinning && !animateIdle) return;
    if (!spinning && now - lastDrawMs < 33) return;
    lastDrawMs = now;
    const yaw = yawById.get(t.id) ?? DEFAULT_FIGURE_YAW;
    renderFigureToCanvas(t.canvas, t.entry, t.revealed, t.flags, { yaw, time: now / 1000 });
  };
  if (typeof requestAnimationFrame === 'function') {
    rafId = requestAnimationFrame(tickTurntable);
  }
  dialog.addEventListener('close', stopAnim);

  // Left/Right arrow keyboard navigation on the AC Odyssey Stage!
  dialog.addEventListener('keydown', (e) => {
    if (viewMode !== 'stage' || e.target?.tagName === 'INPUT') return;
    if (e.key === 'ArrowLeft') dialog.querySelector('.od-nav-btn:first-child')?.click();
    else if (e.key === 'ArrowRight') dialog.querySelector('.od-nav-btn:last-child')?.click();
  });

  return dialog;
}
