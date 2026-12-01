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
 * - Pure DOM + Canvas2D voxel figure rendering (zero Three.js overhead inside modals).
 * - Preserves `openBounty`, `openExilePardon`, and `helmetIcon` exports seamlessly.
 *
 * @module ui/bounty
 */
import { MAX_HEAT, MAX_BOUNTY, EXTREME_AT } from '../game/law.js';
import { ITEMS } from '../game/items.js';
import { ARCHETYPES, STRENGTHS, WEAKNESSES, HUNTER_SKILLS, scaleHunterStats, rollHunterLoot } from '../game/mercenaries.js';
import { EXILE_CITY_NAME, inExileSanctuary } from '../world/exile-city.js';
import { windowed } from './guild.js';
import { iconURL } from './icons.js';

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
 * Renders a crisp standing full-body voxel figure on a 2D `<canvas>` for the AC Odyssey 5-slot
 * Mercenaries Stage — either in full armored glory (when revealed or the player) OR shrouded in
 * dark misty Fog of War silhouette when undiscovered!
 *
 * How: Draws grounded floor mist, rear cloak/cape, boots, greaves, cuirass, pauldrons, arms,
 * head/helmet/crown, and silhouette weapon (sword, greatsword/halberd, axe, bow/crossbow, or
 * glowing magic staff). When `revealed` is `false`, renders every voxel part in obsidian shadow
 * tones wrapped in layered radial fog haze so the stance hints at danger without revealing identity.
 * Why: Recreates the iconic standing-warrior lineup of Assassin's Creed Odyssey's Mercenaries screen
 * faithfully in Emberglade's voxel art style with zero extra Three.js render contexts.
 * Benefits:
 * - Instant, crisp 100-NPC rendering with authentic per-hunter armor colors and weapons.
 * - Dramatic Fog of War silhouette effect that lifts immediately upon discovery.
 *
 * @param {Object} entry - Hunter record or `{ isPlayer: true, look, armor, weapon }` descriptor.
 * @param {boolean} revealed - False renders a fog-shrouded dark silhouette.
 * @param {{ hunting?: boolean, defeated?: boolean }} [flags={}] - Visual aura/state flags.
 * @returns {HTMLCanvasElement} Rendered standing figure canvas.
 */
function renderFigureCanvas(entry, revealed, flags = {}) {
  const c = document.createElement('canvas');
  c.width = 148;
  c.height = 224;
  c.className = 'od-figure-canvas';
  const ctx = c.getContext?.('2d');
  if (!ctx) return c;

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
    if (bounty === 0) {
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

    const rosterBtn = el('button', 'bounty-link', 'Open AC Odyssey Mercenaries Menu (100 Hunters)');
    rosterBtn.addEventListener('click', () => openBounty(game, onChanged));
    out.push(rosterBtn);
    return out;
  });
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
function buildOdysseyPages(game) {
  const mercs = game.mercenaries;
  const pages = [];
  const playerTier = mercs.playerTier;
  const playerEntry = {
    isPlayer: true,
    id: '__player__',
    shortName: 'You',
    title: game.titles?.strongest()?.name ?? 'Outlaw Misthios',
    name: 'You',
    tier: playerTier,
    lv: game.progress?.level ?? 1,
    look: game.character ?? {},
    armor: game.armor?.slots?.map((s) => (s && ITEMS[s.id]?.color) ?? null) ?? [],
    weapon: game.held?.id ?? 'iron_sword',
    rarityColor: '#f2c94c',
  };

  let playerPlaced = false;
  for (let tier = 9; tier >= 1; tier--) {
    const group = mercs.roster.filter((h) => h.faction === 'mercenary' && h.tier === tier);
    const items = [...group];
    if (!playerPlaced && tier === playerTier) {
      items.splice(Math.min(1, items.length), 0, playerEntry);
      playerPlaced = true;
    }
    const totalChunks = Math.max(1, Math.ceil(items.length / 5));
    for (let c = 0; c < items.length; c += 5) {
      const slice = items.slice(c, c + 5);
      const part = totalChunks > 1 ? ` · ${Math.floor(c / 5) + 1}/${totalChunks}` : '';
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
  let query = '';
  const initialPages = buildOdysseyPages(game);
  const activeIdSet0 = new Set((game.mercenaries?.active ?? []).map((h) => h.id));
  let pageIndex = initialPages.findIndex((pg) => pg.slots.some((s) => activeIdSet0.has(s.id)));
  if (pageIndex < 0) pageIndex = initialPages.findIndex((pg) => pg.hasPlayer);
  if (pageIndex < 0) pageIndex = 0;
  let selectedId = initialPages[pageIndex]?.slots.find((s) => activeIdSet0.has(s.id))?.id
    ?? initialPages[pageIndex]?.slots[0]?.id
    ?? null;

  const dialog = windowed('bounty odyssey-merc-menu', (redraw, close) => {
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
    for (const [mId, mLbl] of [['stage', '⚔ Odyssey Ladder'], ['grid', `☰ All ${mercs.roster.length} Roster`]]) {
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
    const ribbon = el('section', 'od-status-ribbon' + (law.isExtreme ? ' extreme' : bounty > 0 ? ' active' : '') + (inVelaris ? ' in-velaris' : ''));
    const helms = el('div', 'bounty-helms');
    for (let i = 1; i <= MAX_BOUNTY; i++) helms.append(helmetIcon(i <= bounty, i >= EXTREME_AT));

    const ribInfo = el('div', 'od-ribbon-info');
    if (bounty > 0) {
      ribInfo.append(
        el('b', '', `Bounty Lv ${bounty}/${MAX_BOUNTY} — ${meta.label} · ${mercs.active.length} Hunter${mercs.active.length === 1 ? '' : 's'} Pursuing`),
        el('small', '', law.isExtreme
          ? `Extreme Penalties: ${meta.penaltyText}`
          : 'Hunters pursue across land, sea, and sky (spears, arrows, wands & anti-air skills).')
      );
    } else {
      ribInfo.append(
        el('b', '', 'No Active Bounty — Realm at Peace'),
        el('small', '', 'Commit crimes to draw hunters, or defeat Bosses & speak to Hesper, Elders, and Morvain to lift the Fog of War.')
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
    ribbon.append(helms, ribInfo, ribAct);
    out.push(ribbon);

    // ---- Main Full-Screen Body ----
    const main = el('div', 'od-main');

    // ---- VIEW 1: Authentic Full-Screen AC Odyssey 5-Slot Fog-of-War Stage ----
    if (viewMode === 'stage') {
      const stage = el('section', 'od-stage');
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
        const stats = !isPlayer ? (live ?? scaleHunterStats(slot, game.progress?.level ?? 1, Math.max(1, bounty))) : null;

        const card = el('button', `od-slot${isSelected ? ' selected' : ''}${!revealed ? ' fogged' : ''}${isHunting ? ' hunting' : ''}${isDefeated ? ' defeated' : ''}${isPlayer ? ' player' : ''}`);
        card.type = 'button';

        // Overhead AC Odyssey Level Shield & Name / Undiscovered Header
        const headBox = el('div', 'od-slot-head');
        const crest = el('span', 'od-crest' + (isPlayer ? ' player' : h.faction === 'guild' ? ' guild' : !revealed ? ' fog' : ''),
          isPlayer ? `${h.lv}` : !revealed ? '?' : h.faction === 'guild' ? h.guildRank : String(stats.lv));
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
        card.append(headBox);

        // Full-body standing voxel figure canvas (shrouded silhouette when fogged!)
        const figWrap = el('div', 'od-fig-wrap');
        figWrap.append(renderFigureCanvas(h, revealed, { hunting: isHunting, defeated: isDefeated }));
        card.append(figWrap);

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
          colLeft.append(
            el('h2', '', `You — Tier ${mercs.playerTier} Mercenary (Lv ${selSlot.lv})`),
            el('p', 'bh-meta', `Equipped Title: « ${selSlot.title} » · Unique Hunters Defeated: ${mercs.defeated.size}/100 · Guild Enforcers Defeated: ${mercs.guildKills}`),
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
            const stats = live ?? scaleHunterStats(h, game.progress?.level ?? 1, Math.max(1, bounty));
            const weaponName = ITEMS[h.weapon]?.name ?? h.weapon;
            const headLine = el('div', 'od-insp-head');
            const titleSpan = el('span', 'bh-title', `« ${h.title} »`);
            if (h.rarityColor) titleSpan.style.color = h.rarityColor;
            headLine.append(
              el('span', `bh-badge ${h.faction}`, h.faction === 'guild' ? `Guild ${h.guildRank}` : `Tier ${h.tier} Mercenary`),
              el('strong', '', `${h.shortName} · Lv ${stats.lv}`),
              titleSpan
            );
            if (live) {
              const dist = Math.round(Math.hypot(live.x - game.player.x, live.z - game.player.z));
              const dir = bearingText(game.player.x, game.player.z, live.x, live.z);
              headLine.append(el('span', 'bh-dist', `⚔ HUNTING · ${dist} m ${dir}`));
            } else if (mercs.defeated.has(h.id)) {
              headLine.append(el('span', 'bh-status', 'DEFEATED ✓'));
            }
            const dropPreview = rollHunterLoot(h, 1, !mercs.defeated.has(h.id))
              .map((d) => `${d.count} ${d.name}`)
              .join(', ');
            colLeft.append(
              headLine,
              el('small', 'bh-gear', `🛡 ${h.armorName} · ⚔ ${weaponName} · ${arch.label} · Reward: ${big(stats.coins)} coins, ${big(stats.xp)} XP`),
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

        const cards = [];
        for (const h of filtered) {
          const known = mercs.isDiscovered(h.id);
          const isDefeated = mercs.defeated.has(h.id);
          const isHunting = activeById.has(h.id);
          const arch = ARCHETYPES[h.archetype] ?? ARCHETYPES.vanguard;
          const str = STRENGTHS[h.strength];
          const wk = WEAKNESSES[h.weakness];
          const row = el('div', `bounty-ladder-card ${h.faction}${isDefeated ? ' defeated' : ''}${isHunting ? ' hunting' : ''}${!known ? ' unknown fogged' : ''}`);
          const badge = el('span', `bh-badge ${h.faction}`, h.faction === 'guild' ? `Guild ${h.guildRank}` : `Tier ${h.tier}`);
          const status = isHunting ? 'HUNTING' : isDefeated ? 'Defeated ✓' : known ? 'Discovered' : 'Fog of War';
          const headRow = el('div', 'bh-top');
          headRow.append(badge, el('span', 'bh-status', status));
          if (!known) {
            row.append(
              headRow,
              el('b', '', `Undiscovered ${h.faction === 'guild' ? 'Guild Enforcer' : 'Mercenary'} #${h.ladderIndex}`),
              el('small', '', h.storyLink ? `📖 ${h.storyLink.clue}` : `Shrouded in fog · Encounter in the realm or raise your bounty to reveal`)
            );
          } else {
            const titleLine = el('div', 'bh-ladder-title', `« ${h.title} »`);
            if (h.rarityColor) titleLine.style.color = h.rarityColor;
            const skNames = (h.skills ?? []).map((sid) => HUNTER_SKILLS[sid] ? `${HUNTER_SKILLS[sid].icon} ${HUNTER_SKILLS[sid].name}` : sid).join(' · ');
            row.append(
              headRow,
              titleLine,
              el('b', '', `${h.shortName} · ${arch.label}`),
              el('small', 'bh-ladder-gear', `🛡 ${h.armorName}`),
              el('small', 'bh-ladder-skills', skNames),
              el('small', '', `${str?.label ?? ''} · ${wk?.label ?? ''}`)
            );
            if (h.storyLink) row.append(el('small', 'od-story-mini', `📖 ${h.storyLink.chapter} (${h.storyLink.targetName})`));
          }
          cards.push(row);
        }
        if (!cards.length) cards.push(el('p', 'rest', 'No mercenaries match that filter.'));
        ladderGrid.replaceChildren(...cards);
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

    out.push(main);
    return out;
  });

  // Left/Right arrow keyboard navigation on the AC Odyssey Stage!
  dialog.addEventListener('keydown', (e) => {
    if (viewMode !== 'stage' || e.target?.tagName === 'INPUT') return;
    if (e.key === 'ArrowLeft') dialog.querySelector('.od-nav-btn:first-child')?.click();
    else if (e.key === 'ArrowRight') dialog.querySelector('.od-nav-btn:last-child')?.click();
  });

  return dialog;
}
