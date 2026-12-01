import { ITEMS } from '../game/items.js';
import { dungeonTierDef } from '../world/dungeons.js';
import { iconURL } from './icons.js';
import { windowed, rankBadge } from './guild.js';

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined && text !== null && text !== '') e.textContent = text;
  return e;
};
const big = (n) => Math.round(n).toLocaleString('en-GB');

/**
 * Opens the interactive multi-floor Dungeon Delve window for a discovered dungeon gate.
 *
 * How: Uses the shared `windowed('dungeon', draw)` modal helper to display either the dungeon's
 * entrance briefing (tier badge, 10–100 floor depth, Guild management status, uncharted report
 * reminder, 10-floor checkpoint selector, exclusive weapon preview) or the live floor-by-floor
 * combat & Silver/Gold ore mining delve arena (`game.dungeons.activeRun`).
 * Why: Gives players a rich, tactile 10–100 floor dungeon crawling experience directly powered
 * by their real weapon damage, armor defense, health, mana, pickaxe, and food inventory.
 * Benefits:
 * - Zero page navigation or overworld scene teardown; players jump straight into delving and
 *   return smoothly to the dungeon gate with every coin, ore, and exclusive weapon earned.
 * - Clearly distinguishes Guild-Managed dungeons from newly discovered Uncharted dungeons that
 *   can be reported to the Adventurers' Guild for a bonus.
 *
 * @param {Object} game - Live `Game` instance.
 * @param {Object} dungeon - Dungeon descriptor from `world/dungeons.js`.
 * @returns {HTMLDialogElement} The opened `<dialog>` element.
 */
export function openDungeon(game, dungeon) {
  const dg = game.dungeons;
  dg.discover(dungeon);
  const tierDef = dungeonTierDef(dungeon.tier);

  return windowed('dungeon', (redraw) => {
    const out = [];
    const managed = dg.isGuildManaged(dungeon);
    const unreported = dg.canReport(dungeon);
    const best = dg.bestFloor[dungeon.key] ?? 0;
    const clears = dg.clears[dungeon.key] ?? 0;

    // Header
    const head = el('header', 'dg-head');
    const titleWrap = el('div', 'dg-title-wrap');
    titleWrap.append(
      rankBadge(dungeon.rank, 'big'),
      (() => {
        const box = el('div');
        box.append(
          el('h1', '', dungeon.name),
          el('small', 'dg-sub', `Tier ${dungeon.tier} · ${dungeon.tierName} · ${dungeon.totalFloors} Floors · Recommended Lv ${tierDef.recLevel}+`),
        );
        return box;
      })(),
    );
    const statusPill = el(
      'span',
      'dg-status ' + (unreported ? 'uncharted' : managed ? 'managed' : ''),
      unreported ? '★ Newly Discovered — Report to Guild!' : '⛩ Guild-Managed Dungeon',
    );
    head.append(titleWrap, statusPill);
    out.push(head);

    // Uncharted discovery bonus banner
    if (unreported) {
      const bonus = dg.reportBonus(dungeon);
      const banner = el('div', 'dg-banner uncharted');
      banner.append(
        el('b', '', 'Uncharted Dungeon Discovered!'),
        el('small', '', `Report this dungeon at any Adventurers' Guild hall or board for a discovery bonus: +${big(bonus.coins)} coins, +${big(bonus.xp)} xp, +${bonus.merit} merit, and +${bonus.bonusOre[1]} ${ITEMS[bonus.bonusOre[0]].name.toLowerCase()}.`),
      );
      out.push(banner);
    }

    const run = dg.activeRun && dg.activeRun.key === dungeon.key ? dg.activeRun : null;

    if (!run) {
      // ---- Entrance Briefing & Checkpoint Selection ----
      const summary = el('section', 'dg-card');
      summary.append(
        el('div', 'dg-meta-row', `Progress: Floor ${best}/${dungeon.totalFloors} · Full Clears: ${clears}`),
        el('div', 'dg-meta-row', `Cave & Dungeon Ores Inside: ${tierDef.ores.map((id) => ITEMS[id]?.name ?? id).join(', ')}`),
      );

      // Dungeon-exclusive clear rewards preview
      const rewardRow = el('div', 'dg-weapons');
      rewardRow.append(el('small', 'dg-label', `Clear Floor ${dungeon.totalFloors} to earn a Dungeon-Exclusive Weapon:`));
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

      // Checkpoint entry buttons (every 10 floors unlocked)
      const cps = dg.checkpointsFor(dungeon);
      const cpSec = el('section', 'dg-card');
      cpSec.append(el('h2', '', 'Enter Dungeon (10-Floor Checkpoints)'));
      const cpGrid = el('div', 'dg-cp-grid');
      for (const floor of cps) {
        const btn = el('button', floor === cps[cps.length - 1] ? 'main' : '', floor === 1 ? 'Enter Floor 1' : `Resume Floor ${floor}`);
        btn.addEventListener('click', () => {
          dg.enter(dungeon.key, floor);
          redraw();
        });
        cpGrid.append(btn);
      }
      cpSec.append(cpGrid);
      out.push(cpSec);
    } else {
      // ---- Live Floor Delve Arena ----
      const p = game.player;
      const maxHp = game.maxHealth ?? 10;
      const maxMana = game.maxMana ?? 20;
      const foe = run.enemy;

      const arena = el('section', 'dg-arena');
      const floorBar = el('div', 'dg-floor-bar');
      floorBar.append(
        el('b', '', `Floor ${run.floor} / ${run.totalFloors}`),
        el('span', 'dg-floor-tag', foe.isFinal ? '👑 FINAL SOVEREIGN BOSS' : foe.isBoss ? '★ 10th-Floor Boss' : 'Dungeon Chamber'),
      );
      arena.append(floorBar);

      // Enemy Card
      const foeBox = el('div', 'dg-foe' + (foe.isBoss ? ' boss' : '') + (run.clearedFloor ? ' cleared' : ''));
      foeBox.append(
        el('div', 'dg-foe-name', `${foe.name} ${run.clearedFloor ? '(Defeated!)' : ''}`),
        (() => {
          const bar = el('div', 'dg-bar enemy');
          const fill = el('span');
          fill.style.width = `${Math.max(0, Math.min(100, (foe.hp / foe.maxHp) * 100))}%`;
          bar.append(fill);
          return bar;
        })(),
        el('small', '', `HP: ${Math.ceil(foe.hp)} / ${foe.maxHp} · ATK: ${foe.atk} · Reward: ${big(foe.coins)} coins, ${big(foe.xp)} xp`),
      );
      arena.append(foeBox);

      // Player vitals strip
      const vitals = el('div', 'dg-vitals');
      vitals.append(
        el('span', '', `Your HP: ${Math.ceil(p.health)}/${Math.ceil(maxHp)}`),
        el('span', '', `Mana: ${Math.floor(p.mana ?? 0)}/${Math.floor(maxMana)}`),
        el('span', '', `Strike Power: ~${dg.playerDamage({ isBoss: foe.isBoss })}`),
      );
      arena.append(vitals);

      // Dungeon-exclusive Silver / Gold Ore Vein on this floor
      if (run.oreVein) {
        const veinRow = el('div', 'dg-vein' + (run.oreMined ? ' mined' : ''));
        const img = el('img');
        img.src = iconURL(run.oreVein.id);
        veinRow.append(
          img,
          el('span', '', run.oreMined ? `${run.oreVein.name} vein mined!` : `Rich Vein Spotted: ${run.oreVein.amount}x ${run.oreVein.name}`),
        );
        if (!run.oreMined) {
          const mineBtn = el('button', 'main', `Mine ${run.oreVein.name}`);
          mineBtn.addEventListener('click', () => {
            dg.mineFloorOre();
            redraw();
          });
          veinRow.append(mineBtn);
        }
        arena.append(veinRow);
      }

      // Clear Trophy Banner if final floor defeated
      if (run.finished && run.clearReward) {
        const r = run.clearReward;
        const win = el('div', 'dg-banner victory');
        const wImg = el('img');
        wImg.src = iconURL(r.weaponId);
        win.append(
          wImg,
          (() => {
            const box = el('div');
            box.append(
              el('b', '', `Dungeon Cleared! Exclusive Weapon Claimed: ${r.weaponName}`),
              el('small', '', `+${big(r.coins)} coins · +${big(r.xp)} xp · +${r.bars[1]} ${ITEMS[r.bars[0]].name}`),
            );
            return box;
          })(),
        );
        arena.append(win);
      }

      // Action buttons
      const actions = el('div', 'dg-actions');
      if (!run.clearedFloor && !run.finished) {
        const atkBtn = el('button', 'main', '⚔ Strike');
        atkBtn.addEventListener('click', () => { dg.attack({ spell: false }); redraw(); });
        const spellBtn = el('button', '', '✦ Arcane Surge (8 MP)');
        spellBtn.disabled = (p.mana ?? 0) < 8;
        spellBtn.addEventListener('click', () => { dg.attack({ spell: true }); redraw(); });
        const healBtn = el('button', '', '🍖 Eat Food');
        healBtn.disabled = p.health >= maxHp;
        healBtn.addEventListener('click', () => { dg.useHeal(); redraw(); });
        actions.append(atkBtn, spellBtn, healBtn);
      } else if (!run.finished && run.floor < run.totalFloors) {
        const nextBtn = el('button', 'main', `⬇ Descend to Floor ${run.floor + 1}`);
        nextBtn.addEventListener('click', () => { dg.advanceFloor(); redraw(); });
        const healBtn = el('button', '', '🍖 Eat Food');
        healBtn.disabled = p.health >= maxHp;
        healBtn.addEventListener('click', () => { dg.useHeal(); redraw(); });
        actions.append(nextBtn, healBtn);
      }
      const retreatBtn = el('button', '', run.finished ? 'Exit to Entrance' : 'Retreat (Keep Loot)');
      retreatBtn.addEventListener('click', () => { dg.retreat(); redraw(); });
      actions.append(retreatBtn);
      arena.append(actions);

      // Combat & Loot Log
      const logBox = el('div', 'dg-log');
      for (const line of run.log.slice(0, 6)) logBox.append(el('div', 'dg-log-line', line));
      arena.append(logBox);

      out.push(arena);
    }

    return out;
  });
}
