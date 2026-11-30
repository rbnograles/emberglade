import { ITEMS } from '../game/items.js';
import { ROLES } from '../game/villagers.js';
import { iconURL } from './icons.js';
import { whereButton } from './where-button.js';

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

// What a job pays, as a line of small pictures and numbers.
function rewardLine(q) {
  const line = el('span', 'pay');
  const coin = el('img');
  coin.src = iconURL('coin');
  line.append(coin, String(q.coins));
  if (q.bonus) {
    const gift = el('img');
    gift.src = iconURL(q.bonus[0]);
    line.append(gift, ITEMS[q.bonus[0]].name + (q.bonus[1] > 1 ? ' ×' + q.bonus[1] : ''));
  }
  return line;
}

// The job this villager has: to take, to hand in, or to hear that there is nothing more today.
function questBox(game, villager, delivered, draw) {
  const box = el('section', 'quest');
  box.append(el('h2', '', 'A job'));
  if (delivered) box.append(el('p', 'thanks', delivered.type === 'cargo' ? `"${delivered.n} crates of ${delivered.goods} from ${delivered.giver} at ${delivered.village}! Well sailed."` : `"A parcel from ${delivered.giver} in ${delivered.village}! Thank you for carrying it all this way."`));
  const q = game.quests.offer(villager);
  if (!q) {
    box.append(el('p', 'rest', '"That was a great help. Come back tomorrow and I may have something else."'));
    return box;
  }
  const taken = game.quests.active.has(villager.id);
  const row = el('div', 'offer');
  if (q.type === 'fetch' || q.type === 'deliver') {
    const img = el('img');
    img.src = iconURL(q.type === 'fetch' ? q.item : 'parcel');
    row.append(img);
  }
  const [done, of] = game.quests.progress(q);
  if (q.chain) box.append(el('p', 'chain', `${q.title} · step ${q.chain.at + 1} of ${q.chain.steps.length}`));
  const text = el('b', '', q.text);
  const state = el('span', '', !taken ? '' : q.type === 'deliver' || q.type === 'cargo' ? 'On its way' : q.type === 'track' ? 'Follow the map' : `${done}/${of}`);
  row.append(text, state, rewardLine(q));
  const buttons = el('div', 'quest-buttons');
  if (!taken) {
    const take = el('button', 'main', 'Take the job');
    take.addEventListener('click', () => { if (game.quests.accept(villager)) draw(); });
    buttons.append(take);
  } else {
    if (q.type !== 'deliver' && q.type !== 'cargo' && q.type !== 'track') {
      const hand = el('button', game.quests.ready(q) ? 'main' : '', game.quests.last(q) ? 'Hand in' : 'Report back');
      hand.disabled = !game.quests.ready(q);
      hand.addEventListener('click', () => { if (game.quests.turnIn(villager)) draw(); });
      buttons.append(hand);
    }
    const drop = el('button', '', 'Give up');
    drop.addEventListener('click', () => { if (game.quests.abandon(villager.id)) draw(); });
    buttons.append(drop);
  }
  buttons.append(whereButton(game, q));
  box.append(row, buttons);
  return box;
}

// The trading window: the job a villager has for you, what they sell, what they will buy, and
// your coins. It stays open across trades and redraws after each one.
export function openTrade(game, villager) {
  document.querySelector('dialog.trade')?.remove();
  const dialog = el('dialog', 'relocation trade');
  const role = ROLES[villager.role];
  // a parcel bound for this place is handed over on the way in
  const delivered = game.quests.deliver(villager);
  // in Exploration, before Hesper is met, anyone who trades knows which way her camp lies
  // and anyone who trades has heard where the creature raid is, told from where they live
  const rumours = [game.story.rumour(villager), game.disasters.rumour(villager)].filter(Boolean);
  const draw = () => {
    const coins = game.inv.count('coin');
    const head = el('header');
    head.append(el('h1', '', `${villager.name} the ${role.title}`), el('span', 'where', villager.village));
    const purse = el('p', 'purse');
    const coin = el('img');
    coin.src = iconURL('coin');
    purse.append(coin, `${coins} coin${coins === 1 ? '' : 's'}`);
    const column = (title, kind, offers) => {
      const col = el('section');
      col.append(el('h2', '', title));
      offers.forEach(([item, n, price], i) => {
        const row = el('div', 'offer');
        const img = el('img');
        img.src = iconURL(item);
        const can = kind === 'sell' ? coins >= price : game.inv.has(item, n);
        const have = kind === 'buy' ? ` (you have ${game.inv.count(item)})` : '';
        row.append(img, el('b', '', `${ITEMS[item].name}${n > 1 ? ' ×' + n : ''}`), el('span', '', have));
        const button = el('button', can ? 'main' : '', kind === 'sell' ? `Buy · ${price}` : `Sell · ${price}`);
        button.disabled = !can;
        button.addEventListener('click', () => {
          if (game.villagers.trade(villager, kind, i)) draw();
        });
        row.append(button);
        col.append(row);
      });
      return col;
    };
    const lists = el('div', 'lists');
    lists.append(column('For sale', 'sell', role.sells), column('Wanted', 'buy', role.buys));
    const close = el('button', '', 'Close');
    close.addEventListener('click', () => {
      dialog.close();
      dialog.remove();
    });
    const foot = el('div', 'row-buttons');
    foot.append(close);
    dialog.replaceChildren(head, ...rumours.map((r) => el('p', 'thanks', `"${r}"`)), purse, questBox(game, villager, delivered, draw), lists, foot);
  };
  // typing and Esc stay in the window
  dialog.addEventListener('keydown', (e) => e.stopPropagation());
  dialog.addEventListener('cancel', () => dialog.remove());
  for (const type of ['mousedown', 'mouseup', 'wheel']) dialog.addEventListener(type, (e) => e.stopPropagation());
  document.body.append(dialog);
  draw();
  dialog.showModal();
}
