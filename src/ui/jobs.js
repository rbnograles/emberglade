// The job menu (L, or All jobs over the job list): every job carried, villagers', Elders' and the
// guild's together, to be filtered by rank, kind and who gave it, and sorted by rank, distance or
// readiness. Each can be shown on the map (and followed there) or given up. The rules are in
// game/quests.js, game/guild.js and game/guide.js; this only shows them and passes on what is clicked.
import { RANK, RANKS, jobRank } from '../game/guild.js';
import { MAX_QUESTS } from '../game/quests.js';
import { placeOf, bearing } from '../game/guide.js';
import { settings } from '../settings.js';
import { rankBadge, payLine, stateOf, windowed } from './guild.js';
import { whereButton } from './where-button.js';

const KINDS = { fetch: 'Gather', slay: 'Slay', deliver: 'Deliver', cargo: 'Cargo', hunt: 'Hunt', track: 'Trail' };
const FROM = { villager: 'Villagers', elder: 'Elders', guild: 'Guild' };
const SORTS = { high: 'Highest rank', low: 'Lowest rank', near: 'Nearest', ready: 'Ready first' };
// what was picked, kept while the game runs so the menu opens as it was left
const view = { rank: null, kind: null, from: null, sort: 'high', more: null };

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined && text !== null && text !== '') e.textContent = text;
  return e;
};
const fromOf = (q) => (q.guild ? 'guild' : q.elder ? 'elder' : 'villager');
const SHORT = { north: 'N', 'north-east': 'NE', east: 'E', 'south-east': 'SE', south: 'S', 'south-west': 'SW', west: 'W', 'north-west': 'NW' };

// A row of choices, one of them picked (null: all). options: [[value, label]].
function chips(label, options, picked, choose) {
  const row = el('div', 'job-filter');
  row.append(el('span', 'label', label));
  const list = el('div', 'chips');
  for (const [value, text, colour] of options) {
    const b = el('button', 'chip' + (picked === value ? ' on' : ''), text);
    b.setAttribute('aria-pressed', String(picked === value));
    if (colour) b.style.setProperty('--rank', colour);
    b.addEventListener('click', () => choose(value));
    list.append(b);
  }
  row.append(list);
  return row;
}

// The job menu's key: opens it, or shuts it when it is open.
export function toggleJobs(game) {
  const open = document.querySelector('dialog.jobs-window');
  if (!open) return openJobs(game);
  open.close();
  open.remove();
  return null;
}

export function openJobs(game) {
  if (document.pointerLockElement) document.exitPointerLock(); // in first person: the menu wants the cursor
  const dialog = windowed('jobs-window', (redraw) => {
    const g = game, p = g.player, quests = g.quests, all = quests.list, out = [];
    const taken = new Map(all.map((q, i) => [q.id, i]));
    const head = el('header');
    head.append(el('h1', '', 'Jobs'), el('span', 'where', `${quests.count} of ${MAX_QUESTS} carried`));
    out.push(head);
    if (!all.length) {
      out.push(el('p', 'rest', `No jobs yet. Villagers, guild boards and Elders all have work for you, and you can carry up to ${MAX_QUESTS}.`));
      return out;
    }

    // what is in hand, for the filters: a choice that no job has any more is let go
    const ranks = RANKS.filter((r) => all.some((q) => jobRank(q) === r));
    const kinds = Object.keys(KINDS).filter((k) => all.some((q) => q.type === k));
    const froms = Object.keys(FROM).filter((f) => all.some((q) => fromOf(q) === f));
    if (!ranks.includes(view.rank)) view.rank = null;
    if (!kinds.includes(view.kind)) view.kind = null;
    if (!froms.includes(view.from)) view.from = null;
    const count = (test) => all.filter(test).length;
    const pick = (key) => (value) => {
      view[key] = view[key] === value ? null : value;
      redraw();
    };
    // rank and order first; the kind of job and who gave it fold away on a short screen unless in use
    const filters = el('section', 'job-filters');
    const more = el('details', 'more');
    more.append(el('summary', '', 'More filters'),
      chips('Kind', [[null, 'All'], ...kinds.map((k) => [k, `${KINDS[k]} ${count((q) => q.type === k)}`])], view.kind, pick('kind')),
      chips('From', [[null, 'All'], ...froms.map((f) => [f, `${FROM[f]} ${count((q) => fromOf(q) === f)}`])], view.from, pick('from')));
    more.open = view.more ?? (!!(view.kind || view.from) || !matchMedia('(max-height: 520px)').matches);
    more.addEventListener('toggle', () => (view.more = more.open));
    filters.append(
      chips('Rank', [[null, `All ${all.length}`], ...ranks.map((r) => [r, `${r} ${count((q) => jobRank(q) === r)}`, RANK[r].colour])], view.rank, pick('rank')),
      chips('Sort', Object.entries(SORTS), view.sort, (value) => {
        view.sort = value ?? 'high';
        redraw();
      }),
      more,
    );
    out.push(filters);

    // the jobs that pass, in the order asked for
    const rankAt = (q) => RANKS.indexOf(jobRank(q));
    const far = new Map(all.map((q) => {
      const s = placeOf(g, q);
      return [q.id, s && { d: Math.round(Math.hypot(s.x - p.x, s.z - p.z)), way: bearing(p.x, p.z, s.x, s.z) }];
    }));
    const by = {
      high: (a, b) => rankAt(b) - rankAt(a),
      low: (a, b) => rankAt(a) - rankAt(b),
      near: (a, b) => (far.get(a.id)?.d ?? Infinity) - (far.get(b.id)?.d ?? Infinity) || rankAt(b) - rankAt(a),
      ready: (a, b) => quests.ready(b) - quests.ready(a) || rankAt(b) - rankAt(a),
    }[view.sort];
    const shown = all.filter((q) => (!view.rank || jobRank(q) === view.rank) && (!view.kind || q.type === view.kind) && (!view.from || fromOf(q) === view.from))
      .sort((a, b) => by(a, b) || taken.get(a.id) - taken.get(b.id));

    const list = el('section', 'job-list');
    list.append(el('h2', '', shown.length === all.length ? `${all.length} job${all.length === 1 ? '' : 's'}` : `${shown.length} of ${all.length} jobs`));
    if (!shown.length) {
      const none = el('p', 'rest', 'No jobs match these filters. ');
      const clear = el('button', '', 'Show all jobs');
      clear.addEventListener('click', () => {
        view.rank = view.kind = view.from = null;
        redraw();
      });
      none.append(clear);
      list.append(none);
    }
    for (const q of shown) list.append(jobCard(g, q, far.get(q.id), redraw));
    out.push(list);
    return out;
  });
  // the key that opened the menu closes it again
  dialog.addEventListener('keydown', (e) => {
    if (e.code !== settings.keys.jobs || e.repeat) return;
    dialog.close();
    dialog.remove();
  });
  return dialog;
}

// One job: its rank, kind and giver, what it asks and how far along it is, what it pays, how far off
// its place is, and the way to it or out of it.
function jobCard(game, q, far, redraw) {
  const ready = game.quests.ready(q), followed = game.guide.id === q.id, rank = jobRank(q);
  const card = el('div', 'job-card' + (ready ? ' ready' : '') + (followed ? ' followed' : ''));
  card.style.setProperty('--rank', RANK[rank].colour);
  const top = el('div', 'job-top');
  const step = q.chain ? ` · step ${q.chain.at + 1} of ${q.chain.steps.length}` : '';
  const who = q.guild ? (q.trial ? `Promotion trial · ${q.village}` : `Guild · ${q.village}`) : q.elder ? `${q.title}` : `${q.giver}, ${q.village}`;
  top.append(rankBadge(rank), el('small', 'kind', KINDS[q.type] ?? q.type), el('small', 'from', who + step), el('b', 'state', stateOf(game, q)));
  card.append(top, el('p', 'text', q.text));
  const foot = el('div', 'job-foot'), buttons = el('div', 'buttons');
  foot.append(payLine(game, q));
  if (followed) foot.append(el('span', 'following', '◆ Following'));
  if (far) foot.append(el('span', 'far', far.d < 8 ? 'Here' : `${far.d.toLocaleString()} tiles ${SHORT[far.way]}`));
  const drop = el('button', '', 'Give up');
  drop.addEventListener('click', () => { if (game.quests.abandon(q.id)) redraw(); });
  buttons.append(whereButton(game, q), drop);
  foot.append(buttons);
  card.append(foot);
  return card;
}
