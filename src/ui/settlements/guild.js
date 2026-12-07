// The Adventurers' Guild's window (a board in a village, or the hall and its guild master in a castle)
// and an Elder's window, with the chain they have to tell. The rules are in game/guild.js and
// game/chains.js; this only shows them and passes on what is clicked.
import { ITEMS } from '../../game/equipment/items.js';
import { RANK, RANKS, TOP_RANK, rankIndex, isMythicGuildQuest } from '../../game/settlements/guild.js';
import { EX_ARTS, describe } from '../../game/progression/skilltree.js';
import { RANK_SET } from '../../game/equipment/armour.js';
import { MAX_QUESTS } from '../../game/story/quests.js';
import { iconURL } from '../menus/icons.js';
import { whereButton } from '../maps/where-button.js';
import { createNpcBanner } from './npc-dialogue.js';
import { openBounty } from '../story/bounty.js';

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined && text !== null && text !== '') e.textContent = text;
  return e;
};
const big = (n) => Math.round(n).toLocaleString('en-GB');

// A rank's letter in its colour (EX's shimmers).
export function rankBadge(rank, cls = '') {
  const b = el('span', 'rank-badge ' + (rank === TOP_RANK ? 'ex ' : '') + cls, rank);
  b.style.setProperty('--rank', RANK[rank].colour);
  return b;
}

// What a quest pays: coins, experience, and merit toward the next rank.
export function payLine(game, q) {
  const line = el('span', 'pay');
  const coin = el('img');
  coin.src = iconURL('coin');
  line.append(coin, big(q.coins), el('i', 'xp', `${big(q.xp)} xp`));
  const merit = q.guild && !q.trial ? game.guild.meritFor(q.rank) : 0;
  if (merit) line.append(el('i', 'merit', `+${merit} merit`));
  if (q.guild && !q.trial && isMythicGuildQuest(q)) line.append(el('i', 'merit', '★ Mythical'));
  if (q.bonus) {
    const gift = el('img');
    gift.src = iconURL(q.bonus[0]);
    line.append(gift, ITEMS[q.bonus[0]].name);
  }
  return line;
}

// How far along a job is, in a word or two.
export function stateOf(game, q) {
  const [done, of] = game.quests.progress(q);
  return q.type === 'deliver' ? `Carry it to ${q.toName}` : q.type === 'track' ? 'Follow the map' : game.quests.ready(q) ? 'Done' : `${done}/${of}`;
}

/**
 * Opens a live-redrawing modal dialog window (`dialog.guild-window`) with bulletproof `Escape`
 * closing and input isolation from the 3D world behind it.
 *
 * How: Creates a `<dialog>`, registers a capture-phase `window` `Escape` interceptor (removed
 * automatically on close) so `ESC` always closes the active window cleanly — including full-screen
 * overlays like the AC Odyssey Mercenaries Menu — without triggering the background Pause Menu.
 * Why: Prevents `Escape` from leaking through to `main.js` when focus shifts during redraws or
 * full-screen viewports, and ensures clean DOM cleanup on every close path.
 * Benefits:
 * - One-press `ESC` dismissal works reliably in both windowed and full-screen dialogs.
 * - Zero leaked event listeners once the dialog closes.
 *
 * @param {string} cls - Extra CSS class names for the dialog.
 * @param {function(Function, Function, HTMLElement): Array<Node>} draw - Renderer receiving `(redraw, close, footer)`.
 * @returns {HTMLDialogElement} The mounted `<dialog>` element.
 */
export function windowed(cls, draw) {
  document.querySelector('dialog.guild-window')?.remove();
  const dialog = el('dialog', 'relocation trade guild-window ' + cls);
  let closed = false;
  const onWindowEsc = (e) => {
    if (e.key !== 'Escape' && e.code !== 'Escape') return;
    if (!dialog.isConnected) {
      window.removeEventListener('keydown', onWindowEsc, true);
      return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
    close();
  };
  const close = () => {
    if (closed) return;
    closed = true;
    window.removeEventListener('keydown', onWindowEsc, true);
    if (dialog.open) dialog.close();
    dialog.remove();
  };
  dialog.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' || e.code === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    e.stopPropagation();
  });
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    close();
  });
  dialog.addEventListener('close', () => {
    window.removeEventListener('keydown', onWindowEsc, true);
    dialog.remove();
  });
  for (const type of ['mousedown', 'mouseup', 'wheel']) dialog.addEventListener(type, (e) => e.stopPropagation());
  document.body.append(dialog);
  window.addEventListener('keydown', onWindowEsc, true);
  dialog.tabIndex = -1;
  dialog._closeWindow = close;
  const redraw = () => {
    const foot = el('div', 'row-buttons');
    const shut = el('button', '', 'Close');
    shut.addEventListener('click', close);
    foot.append(shut);
    dialog.replaceChildren(...draw(redraw, close, foot), foot);
    // the button clicked is gone with the old contents: keep the keys in the window, not the world behind it
    if (dialog.open && !dialog.contains(document.activeElement)) dialog.focus({ preventScroll: true });
  };
  redraw();
  dialog.showModal();
  dialog.focus({ preventScroll: true });
  return dialog;
}

/**
 * Opens the Adventurers' Guild modal for a guild board or a Guild Master NPC.
 *
 * How: Renders an illustrated Guild Hall banner with the Guild Master's portrait
 * when speaking to a Guild Master, or a classic notice-board header for a village
 * board, followed by rank progress, carried quests, and today's contracts.
 * Why: Gives Guild Master conversations authentic RPG character presence while
 * keeping board interactions crisp and functional.
 * Benefits: Reuses `createNpcBanner` for consistent RPG framing across all halls.
 *
 * @param {object} game - Active game instance.
 * @param {object} place - Settlement descriptor `{ key, kind, name, x, z }`.
 * @param {object|null} [master=null] - Guild Master villager entity when talking in person.
 * @returns {HTMLDialogElement} The opened `<dialog>` element.
 */
export function openGuild(game, place, master = null) {
  const hall = place.kind === 'castle';
  // a letter for this place is handed over on the way in
  if (master) game.quests.deliver(master);
  return windowed('guild', (redraw) => {
    const gd = game.guild, out = [];
    if (master) {
      out.push(createNpcBanner({
        name: master.name,
        role: master.role || 'guildmaster',
        title: 'Guild master',
        where: `${place.name} · ${hall ? "Adventurers' Guild" : 'Guild hall'}`,
        chapter: `Rank ${gd.rank} Adventurer`,
        scene: 'guild',
        compact: true,
        inline: true,
      }));
    } else {
      const head = el('header');
      head.append(el('h1', '', hall ? 'Adventurers\' Guild' : 'Guild board'), el('span', 'where', place.name));
      out.push(head);
    }

    // the player's rank, and the way to the next
    const card = el('section', 'rank-card');
    card.append(rankBadge(gd.rank, 'big'));
    const info = el('div', 'rank-info');
    const next = gd.next;
    info.append(el('b', '', `Rank ${gd.rank} adventurer · +${Math.round(gd.xpBonus * 100)}% experience`));
    if (game.law && game.mercenaries) {
      const bountyRow = el('div', 'guild-bounty-bar');
      const bl = game.law.bountyLevel;
      const btn = el('button', bl > 0 ? 'bounty-link danger' : 'bounty-link',
        bl > 0 ? `Bounty Level ${bl} · ${game.mercenaries.active.length} Hunter${game.mercenaries.active.length === 1 ? '' : 's'} — View / Pay` : `Mercenaries & Guild Bounties (${game.mercenaries.kills} defeated)`);
      btn.addEventListener('click', () => openBounty(game));
      bountyRow.append(btn);
      info.append(bountyRow);
    }
    if (next) {
      const need = RANK[next];
      const bar = el('div', 'merit-bar');
      const fill = el('span');
      fill.style.width = Math.min(100, (gd.merit / need.merit) * 100) + '%';
      bar.append(fill);
      const mythicNeed = need.mythicQuests ? ` · ${Math.min(gd.mythicMerit, need.mythicQuests)}/${need.mythicQuests} Mythical quests` : '';
      info.append(bar, el('small', '', `Toward rank ${next}: ${Math.min(gd.merit, need.merit)}/${need.merit} ${gd.rank}-rank quests${mythicNeed} · level ${need.level} · fee ${big(need.fee)} coins`));
      const set = RANK_SET[next];
      if (set) info.append(el('small', 'gift', `Promotion gift: the ${set.name} armour set (six pieces). All six worn: ${set.passiveText.toLowerCase()}`));
    } else info.append(el('small', '', 'The highest rank there is.'));
    card.append(info);
    // the trial and the promotion are the guild master's to give
    if (next) {
      const trial = gd.trial, why = gd.trialBlocker();
      const act = el('div', 'rank-act');
      if (!hall) act.append(el('small', '', 'Trials and promotions are given at a castle\'s guild hall'));
      else if (!trial) {
        const go = el('button', why ? '' : 'main', `Take the trial for rank ${next}`);
        go.disabled = !!why;
        if (why) go.dataset.tip = why;
        go.addEventListener('click', () => { if (gd.startTrial(place)) redraw(); });
        act.append(go);
        if (why) act.append(el('small', '', why));
      } else {
        const ready = game.quests.ready(trial);
        const up = el('button', ready ? 'main' : '', ready ? `Pay ${big(RANK[next].fee)} coins and rise to rank ${next}` : `Trial: ${stateOf(game, trial)}`);
        up.disabled = !ready;
        up.addEventListener('click', () => { if (gd.promote()) redraw(); });
        act.append(up);
      }
      card.append(act);
    }
    out.push(card);
    // what the top rank grants: shown from the rank below it on
    if (gd.rank === TOP_RANK || next === TOP_RANK) out.push(exArts(gd.rank === TOP_RANK));

    // the guild quests carried: any board takes them in
    const mine = game.quests.list.filter((q) => q.guild && !q.trial);
    const carried = el('section', 'carried');
    carried.append(el('h2', '', `Your guild quests · ${mine.length} (all jobs ${game.quests.count}/${MAX_QUESTS})`));
    if (!mine.length) carried.append(el('p', 'rest', 'None yet. Take one from the board below.'));
    for (const q of mine) carried.append(questRow(game, q, redraw, true));
    if (gd.trial) carried.append(questRow(game, gd.trial, redraw, true));
    out.push(carried);

    // today's board
    const board = el('section', 'board');
    board.append(el('h2', '', `Today's quests · new each morning`));
    const grid = el('div', 'board-grid');
    for (const { slot, quest } of gd.board(place)) {
      if (!quest) {
        grid.append(el('div', 'quest-card gone', 'Taken'));
        continue;
      }
      const c = el('div', 'quest-card');
      c.style.setProperty('--rank', RANK[quest.rank].colour);
      const top = el('div', 'card-top');
      top.append(rankBadge(quest.rank), el('small', 'kind', { slay: 'Slay', fetch: 'Gather', deliver: 'Deliver', hunt: 'Hunt' }[quest.type]));
      c.append(top, el('p', 'what', quest.text), payLine(game, quest));
      const can = gd.canTake(quest.rank);
      const take = el('button', can ? 'main' : '', can ? 'Take' : `Rank ${RANKS[rankIndex(quest.rank) - 1]} needed`);
      take.disabled = !can;
      take.addEventListener('click', () => { if (gd.take(place, slot)) redraw(); });
      const buttons = el('div', 'card-buttons');
      buttons.append(take, whereButton(game, quest));
      c.append(buttons);
      grid.append(c);
    }
    board.append(grid);
    out.push(board);

    // ---- Dungeon Registry & Uncharted Discovery Reports ----
    if (game.dungeons) {
      out.push(dungeonRegistrySection(game, place, redraw));
    }
    return out;
  });
}

/**
 * Builds the Adventurers' Guild Dungeon Registry & Uncharted Discovery Report section inside the
 * Guild window.
 *
 * How: Lists any newly discovered uncharted dungeons at the top with a prominent "Report to Guild"
 * button showing exact coins, XP, merit, and ore bonuses; below that, lists regional and discovered
 * Guild-Managed dungeons with Tier badges, floor depth (10–100F), clear progress, and map jump buttons.
 * Why: Makes the Guild the central hub for managing charted dungeons and rewarding explorers who
 * discover and report brand-new uncharted dungeons.
 * Benefits:
 * - Zero extra modal clutter; players turn in guild quests and report newly discovered dungeons
 *   at the same Guild Hall or Notice Board.
 *
 * @param {Object} game - Live `Game` instance.
 * @param {Object} place - Current Guild settlement `{ x, z, name, kind }`.
 * @param {() => void} redraw - Modal redraw callback.
 * @returns {HTMLElement} Rendered `<section class="guild-dungeons">`.
 */
function dungeonRegistrySection(game, place, redraw) {
  const dg = game.dungeons;
  const sec = el('section', 'guild-dungeons');
  const unreported = dg.unreportedDungeons();
  const known = dg.knownDungeons?.() ?? [];
  const calamities = dg.calamityDungeons?.() ?? [];
  const managed = dg.guildRegistry(place.x, place.z, 900).filter((d) => !d.known).slice(0, 6);

  sec.append(
    el(
      'h2',
      '',
      `Dungeon Registry · 4 Known · 12 Calamity (Lv 100+)${unreported.length ? ` · ${unreported.length} Uncharted to Report!` : ''}`,
    ),
  );

  if (unreported.length) {
    const list = el('div', 'dg-report-list');
    for (const d of unreported) {
      const bonus = dg.reportBonus(d);
      const row = el('div', 'carried-row ready dg-report-row');
      row.append(
        rankBadge(d.rank),
        el('p', 'text', `Uncharted: ${d.name} (Tier ${d.tier} · ${d.totalFloors} Floors)`),
        el('span', 'state', `+${big(bonus.coins)}c · +${bonus.merit} merit`),
      );
      const foot = el('div', 'foot');
      foot.append(
        el('small', '', `Discovery bonus: +${big(bonus.coins)} coins, +${big(bonus.xp)} xp, +${bonus.merit} merit, +${bonus.bonusOre[1]} ${ITEMS[bonus.bonusOre[0]].name.toLowerCase()}`),
      );
      const btns = el('div', 'buttons');
      const reportBtn = el('button', 'main', 'Report to Guild');
      reportBtn.addEventListener('click', () => {
        if (dg.reportDungeon(d.key).ok) redraw();
      });
      btns.append(reportBtn, whereButton(game, { x: d.x, z: d.z, name: d.name }));
      foot.append(btns);
      row.append(foot);
      list.append(row);
    }
    sec.append(list);
  }

  const renderCard = (d, tagPrefix = '') => {
    const best = dg.bestFloor[d.key] ?? 0;
    const clears = dg.clears[d.key] ?? 0;
    const card = el('div', 'quest-card dg-reg-card');
    card.style.setProperty('--rank', d.color);
    const top = el('div', 'card-top');
    top.append(rankBadge(d.rank), el('small', 'kind', `${tagPrefix}${d.totalFloors}F · Lv ${dg.floorLevel(d, 1)}+`));
    card.append(
      top,
      el('p', 'what', d.name),
      el(
        'small',
        'dg-reg-meta',
        clears > 0
          ? `✓ Cleared (${clears}x)`
          : best > 0
            ? `Best Floor ${best}/${d.totalFloors}`
            : d.calamity
              ? `Entry Lv ${d.minLevel}+ Minimum`
              : `Tier ${d.tier} · Guild-Managed`,
      ),
    );
    const btns = el('div', 'card-buttons');
    btns.append(whereButton(game, { x: d.x, z: d.z, name: d.name }));
    card.append(btns);
    return card;
  };

  if (known.length) {
    sec.append(el('small', 'dg-label', '4 Known World Dungeons (Always on Map):'));
    const kGrid = el('div', 'board-grid dg-registry-grid');
    for (const d of known) kGrid.append(renderCard(d, 'Known · '));
    sec.append(kGrid);
  }

  if (calamities.length) {
    sec.append(el('small', 'dg-label', '12 Calamity Dungeons (Entry Lv 100+ Minimum · Increasing Difficulty Going Down):'));
    const cGrid = el('div', 'board-grid dg-registry-grid');
    for (const d of calamities) cGrid.append(renderCard(d, '☠ '));
    sec.append(cGrid);
  }

  if (managed.length) {
    sec.append(el('small', 'dg-label', 'Regional Guild-Managed Dungeons:'));
    const grid = el('div', 'board-grid dg-registry-grid');
    for (const d of managed) grid.append(renderCard(d, `T${d.tier} · `));
    sec.append(grid);
  }
  return sec;
}

// The EX arts, held or still to come.
function exArts(held) {
  const box = el('section', 'ex-arts' + (held ? ' held' : ''));
  const title = el('h2');
  title.append(rankBadge(TOP_RANK), held ? 'Your EX arts' : 'What rank EX grants');
  const list = el('div', 'ex-art-list');
  for (const art of EX_ARTS) {
    const row = el('div', 'ex-art');
    const name = el('div', 'name');
    name.append(el('b', '', art.name), el('small', 'kind', art.active ? 'Active' : 'Passive'));
    row.append(name, el('p', '', describe(art)));
    list.append(row);
  }
  box.append(title, list, el('small', 'note', held ? 'Passive arts are always in force. Put the active ones on your skill bar from the character sheet (K).' : 'Every one of them, for good, the moment you rise to rank EX.'));
  return box;
}

// One quest carried: what it asks, how far along it is, and hand in or give up.
function questRow(game, q, redraw, guild) {
  const row = el('div', 'carried-row' + (game.quests.ready(q) ? ' ready' : ''));
  row.append(rankBadge(q.rank), el('p', 'text', q.text), el('span', 'state', stateOf(game, q)));
  const foot = el('div', 'foot'), buttons = el('div', 'buttons');
  foot.append(payLine(game, q), buttons);
  if (guild && !q.trial) {
    const ready = game.quests.ready(q);
    const hand = el('button', ready ? 'main' : '', 'Hand in');
    hand.disabled = !ready;
    hand.addEventListener('click', () => { if (game.quests.turnInGuild(q.id)) redraw(); });
    buttons.append(hand);
  }
  const drop = el('button', '', 'Give up');
  drop.addEventListener('click', () => { if (game.quests.abandon(q.id)) redraw(); });
  buttons.append(drop, whereButton(game, q));
  row.append(foot);
  return row;
}

/**
 * Opens a Village Elder's RPG story chain conversation modal.
 *
 * How: Displays the golden-hour village square banner and Elder portrait frame,
 * wraps the Elder's spoken lines in RPG speech bubbles, and renders the multi-step
 * story chain progress list and actions.
 * Why: Elders deliver Emberglade's multi-step village story chains; giving them
 * illustrated portrait headers and dialogue bubbles makes their quests feel like
 * genuine RPG side-story arcs.
 * Benefits: Clear visual distinction between Elder story chains and standard trades.
 *
 * @param {object} game - Active game instance.
 * @param {object} elder - Elder villager entity (`name`, `village`, `role`).
 * @returns {HTMLDialogElement} The opened `<dialog>` element.
 */
export function openElder(game, elder) {
  const delivered = game.quests.deliver(elder);
  return windowed('elder', (redraw) => {
    const out = [], q = game.quests.chainOffer(elder), taken = game.quests.active.has(q.id);
    out.push(createNpcBanner({
      name: elder.name,
      role: elder.role || 'elder',
      title: 'Village Elder',
      where: elder.village,
      chapter: `Story Chain · Rank ${q.rank}`,
      scene: 'village',
      inline: true,
    }));
    if (delivered) out.push(el('p', 'rpg-quote-bubble thanks', `"A parcel from ${delivered.giver}! You have come a long way."`));
    const story = el('section', 'quest chain-story');
    const title = el('div', 'card-top');
    title.append(rankBadge(q.rank), el('h2', '', q.title));
    story.append(title, el('p', 'rpg-quote-bubble', taken ? '"You remember the way of it. Here is where we are:"' : '"Sit a while. There is a story here that needs finishing, and you may be the one to finish it."'));
    const list = el('ol', 'steps');
    q.chain.steps.forEach((s, i) => {
      const at = taken ? q.chain.at : -1;
      const li = el('li', i < at ? 'done' : i === at ? 'now' : '', (i < at ? '✓ ' : '') + s.text);
      if (i === at) li.append(el('em', '', ` · ${stateOf(game, q)}`));
      list.append(li);
    });
    story.append(list, el('p', 'end', 'At the end:'), payLine(game, q), el('small', 'note', `Every step done pays ${big(q.stepXp)} xp. Steps finish by themselves, but bring what is asked for back here.`));
    const buttons = el('div', 'quest-buttons');
    if (!taken) {
      const take = el('button', 'main', 'Take up the story');
      take.addEventListener('click', () => { if (game.quests.acceptChain(elder)) redraw(); });
      buttons.append(take);
    } else {
      if (q.type === 'fetch') {
        const ready = game.quests.ready(q);
        const hand = el('button', ready ? 'main' : '', `Hand over ${q.n} ${ITEMS[q.item].name.toLowerCase()}`);
        hand.disabled = !ready;
        hand.addEventListener('click', () => { if (game.quests.turnInChain(elder)) redraw(); });
        buttons.append(hand);
      }
      const drop = el('button', '', 'Give up the story');
      drop.addEventListener('click', () => { if (game.quests.abandon(q.id)) redraw(); });
      buttons.append(drop);
    }
    buttons.append(whereButton(game, q)); // the step in hand, or the first one
    story.append(buttons);
    out.push(story);
    return out;
  });
}
