import { ITEMS } from '../../game/equipment/items.js';
import { dungeonTierDef } from '../../world/features/dungeons.js';
import { iconURL } from '../menus/icons.js';
import { windowed, rankBadge } from '../settlements/guild.js';

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined && text !== null && text !== '') e.textContent = text;
  return e;
};
const big = (n) => Math.round(n).toLocaleString('en-GB');

/**
 * Opens the Dungeon Waystone (Checkpoint Fast-Descent & Entrance Briefing) modal inside an
 * overworld 3D Dungeon Structure.
 *
 * How: Displays the dungeon's Tier, Total Floors (`10–100F`), Minimum Entry Level (`Lv 100+` for
 * the 12 Calamity Dungeons), Guild Management status, Dungeon-Exclusive Clear Weapons preview,
 * and one-click buttons that physically teleport the player into the real 3D underground cave of
 * Floor 1 or any unlocked 10-floor checkpoint (`Floor 11, 21, ..., 91`) via `game.dungeons.enterFloor()`.
 * Why: Keeps combat 100% real-time in the 3D cave floors while letting returning adventurers
 * jump straight back down to their deepest 10-floor checkpoint from the entrance Waystone!
 * Benefits:
 * - Zero turn-based menu combat; clicking any floor immediately closes the Waystone dialog and
 *   drops your character physically into that 3D cave floor.
 *
 * @param {Object} game - Live `Game` instance.
 * @param {Object} dungeon - Dungeon descriptor from `world/dungeons.js`.
 * @returns {HTMLDialogElement} The opened `<dialog>` element.
 */
export function openDungeon(game, dungeon) {
  const dg = game.dungeons;
  dg.discover(dungeon);
  const tierDef = dungeonTierDef(dungeon.tier);

  const dialog = windowed('dungeon', () => {
    const out = [];
    const unreported = dg.canReport(dungeon);
    const best = dg.bestFloor[dungeon.key] ?? 0;
    const clears = dg.clears[dungeon.key] ?? 0;
    const minLv = dungeon.minLevel ?? 1;
    const playerLv = game.progress?.level ?? 1;
    const locked = playerLv < minLv;
    const floor1Lv = dg.floorLevel(dungeon, 1);
    const finalLv = dg.floorLevel(dungeon, dungeon.totalFloors);

    const head = el('header', 'dg-head');
    const titleWrap = el('div', 'dg-title-wrap');
    titleWrap.append(
      rankBadge(dungeon.rank, 'big'),
      (() => {
        const box = el('div');
        box.append(
          el('h1', '', dungeon.name),
          el(
            'small',
            'dg-sub',
            `${dungeon.calamity ? '☠ Calamity Dungeon' : dungeon.known ? '⛩ Known Dungeon' : `Tier ${dungeon.tier} · ${dungeon.tierName}`} · ${dungeon.totalFloors} Floors · Floor 1 Lv ${floor1Lv} → Floor ${dungeon.totalFloors} Lv ${finalLv}`,
          ),
        );
        return box;
      })(),
    );
    const statusPill = el(
      'span',
      'dg-status ' + (dungeon.calamity ? 'calamity' : unreported ? 'uncharted' : 'managed'),
      dungeon.calamity
        ? `☠ Entry Lv ${minLv}+ Minimum`
        : unreported
          ? '★ Newly Discovered — Report to Guild!'
          : '⛩ Guild-Managed Dungeon',
    );
    head.append(titleWrap, statusPill);
    out.push(head);

    if (locked) {
      const lockBanner = el('div', 'dg-banner calamity-lock');
      lockBanner.append(
        el('b', '', `Calamity Seal Active — Minimum Level ${minLv} Required`),
        el('small', '', `You are currently Level ${playerLv}. Reach Level ${minLv} to break the seal on Floor 1 of ${dungeon.name}.`),
      );
      out.push(lockBanner);
    } else if (unreported) {
      const bonus = dg.reportBonus(dungeon);
      const banner = el('div', 'dg-banner uncharted');
      banner.append(
        el('b', '', 'Uncharted Dungeon Discovered!'),
        el('small', '', `Report this dungeon at any Adventurers' Guild hall or board for +${big(bonus.coins)} coins, +${big(bonus.xp)} xp, +${bonus.merit} merit, and +${bonus.bonusOre[1]} ${ITEMS[bonus.bonusOre[0]].name.toLowerCase()}.`),
      );
      out.push(banner);
    }

    const summary = el('section', 'dg-card');
    summary.append(
      el('div', 'dg-meta-row', `Deepest Floor Cleared: ${best} / ${dungeon.totalFloors} · Full Clears: ${clears}`),
      el('div', 'dg-meta-row', `Cave Ores on Floors: ${tierDef.ores.map((id) => ITEMS[id]?.name ?? id).join(', ')}`),
      el('div', 'dg-meta-row', 'Walk onto the sunken stairwell beside this Waystone or choose an unlocked checkpoint below to physically descend into the 3D cave floors!'),
    );

    const rewardRow = el('div', 'dg-weapons');
    rewardRow.append(el('small', 'dg-label', `Conquer Floor ${dungeon.totalFloors} to claim a Dungeon-Exclusive Weapon:`));
    const chips = el('div', 'dg-weapon-chips');
    for (const wid of tierDef.weapons) {
      const chip = el('span', 'dg-weapon-chip');
      const img = el('img');
      img.src = iconURL(wid);
      chip.append(img, ITEMS[wid]?.name ?? wid);
      chips.append(chip);
    }
    rewardRow.append(chips);
    summary.append(rewardRow);
    out.push(summary);

    const cps = dg.checkpointsFor(dungeon);
    const cpSec = el('section', 'dg-card');
    cpSec.append(el('h2', '', 'Waystone Descent Checkpoints (Every 10 Floors)'));
    const cpGrid = el('div', 'dg-cp-grid');
    for (const floor of cps) {
      const flv = dg.floorLevel(dungeon, floor);
      const btn = el(
        'button',
        !locked && floor === cps[cps.length - 1] ? 'main' : '',
        floor === 1 ? `Descend to Floor 1 (Lv ${flv})` : `Warp to Floor ${floor} (Lv ${flv})`,
      );
      btn.disabled = locked;
      btn.addEventListener('click', () => {
        if (dg.enterFloor(dungeon.key, floor).ok) {
          dialog.close();
          dialog.remove();
        }
      });
      cpGrid.append(btn);
    }
    cpSec.append(cpGrid);
    out.push(cpSec);

    return out;
  });
  return dialog;
}
