// The Adventurers' Guild's window (a board in a village, or the hall and its guild master in a castle)
// and an Elder's window, with the chain they have to tell. The rules are in game/guild.js and
// game/chains.js; this only shows them and passes on what is clicked.
import { ITEMS } from '../game/items.js';
import { RANK, RANKS, TOP_RANK, rankIndex, isMythicGuildQuest } from '../game/guild.js';
import { EX_ARTS, describe } from '../game/skilltree.js';
import { RANK_SET } from '../game/armour.js';
import { MAX_QUESTS } from '../game/quests.js';
import { iconURL } from './icons.js';
import { whereButton } from './where-button.js';
import { createNpcBanner } from './npc-dialogue.js';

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

// A modal window built afresh by draw() after every click (the guild's, an Elder's, the job menu and Hesper's).
export function windowed(cls, draw) {
  document.querySelector('dialog.guild-window')?.remove();
  const dialog = el('dialog', 'relocation trade guild-window ' + cls);
  dialog.addEventListener('keydown', (e) => e.stopPropagation());
  dialog.addEventListener('cancel', () => dialog.remove());
  for (const type of ['mousedown', 'mouseup', 'wheel']) dialog.addEventListener(type, (e) => e.stopPropagation());
  document.body.append(dialog);
  const close = () => {
    dialog.close();
    dialog.remove();
  };
  dialog.tabIndex = -1;
  const redraw = () => {
    const foot = el('div', 'row-buttons');
    const shut = el('button', '', 'Close');
    shut.addEventListener('click', close);
    foot.append(shut);
    dialog.replaceChildren(...draw(redraw), foot);
    // the button clicked is gone with the old contents: keep the keys in the window, not the world behind it
    if (dialog.open && !dialog.contains(document.activeElement)) dialog.focus({ preventScroll: true });
  };
  redraw();
  dialog.showModal();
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
    return out;
  });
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
