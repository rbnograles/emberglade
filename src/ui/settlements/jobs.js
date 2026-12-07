// The job menu (L, or All jobs over the job list): every job carried, villagers', Elders' and the
// guild's together, to be filtered by rank, kind and who gave it, and sorted by rank, distance or
// readiness. Each can be shown on the map (and followed there) or given up. The rules are in
// game/quests.js, game/guild.js and game/guide.js; this only shows them and passes on what is clicked.
import { RANK, RANKS, jobRank } from '../../game/settlements/guild.js';
import { MAX_QUESTS } from '../../game/story/quests.js';
import { placeOf, bearing } from '../../game/story/guide.js';
import { settings } from '../../core/settings.js';
import { rankBadge, payLine, stateOf, windowed } from './guild.js';
import { whereButton } from '../maps/where-button.js';
import { GOALS, rewardText } from '../../game/progression/goals.js';
import { ITEMS } from '../../game/equipment/items.js';
import { touchWords } from '../hud/hud.js';

const KINDS = { fetch: 'Gather', slay: 'Slay', deliver: 'Deliver', cargo: 'Cargo', hunt: 'Hunt', track: 'Trail' };
const FROM = { villager: 'Villagers', elder: 'Elders', guild: 'Guild' };
const SORTS = { high: 'Highest rank', low: 'Lowest rank', near: 'Nearest', ready: 'Ready first' };
// what was picked, kept while the game runs so the menu opens as it was left
const view = { rank: null, kind: null, from: null, sort: 'high', readyOnly: false, more: null, filtersOpen: null };

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined && text !== null && text !== '') e.textContent = text;
  return e;
};
const fromOf = (q) => (q.guild ? 'guild' : q.elder ? 'elder' : 'villager');
const SHORT = { north: 'N', 'north-east': 'NE', east: 'E', 'south-east': 'SE', south: 'S', 'south-west': 'SW', west: 'W', 'north-west': 'NW' };

/**
 * Checks whether the current viewport is a compact mobile or short landscape screen.
 *
 * How: Evaluates `matchMedia('(max-height: 520px), (max-width: 760px)')` safely when available.
 * Why: Smaller mobile screens cannot afford to spend half their vertical height on multi-row filter
 * chips before showing the player's actual jobs.
 * Benefits:
 * - Lets `openJobs` collapse the full filter drawer by default on phones while keeping it open on desktop.
 * - Safely returns `false` in headless or unit-test environments without `matchMedia`.
 *
 * @returns {boolean} `true` when running on a compact viewport.
 */
function isCompactViewport() {
  return typeof matchMedia === 'function' && matchMedia('(max-height: 520px), (max-width: 760px)').matches;
}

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

/**
 * Opens the Jobs Menu modal displaying all carried villager, Elder, and Guild jobs with filtering,
 * sorting, distance readout, map tracking, and mobile-optimized layout controls.
 *
 * How: Renders a sticky compact header (title, carried count, ready-count pill, quick close button),
 * a single-row quickbar (`All`, `Ready`, `Nearest`, and a `Filters` drawer toggle), an optional
 * collapsible `.job-filters` drawer for Rank/Sort/Kind/From chips, and a responsive `.job-grid`
 * of job cards.
 * Why: On smaller mobile landscape viewports, displaying four stacked filter rows above a single-column
 * list pushes job cards off-screen and makes the jobs menu hard to scan or dismiss.
 * Benefits:
 * - Surfaces actionable jobs immediately on compact screens with one-tap `Ready` and `Nearest` shortcuts.
 * - Keeps full Rank/Sort/Kind/From filtering one tap away without wasting vertical space.
 * - Uses a 2-column grid on landscape phones so players can compare multiple jobs at a glance.
 *
 * @param {Object} game - Live game instance containing `player`, `quests`, and `guide`.
 * @returns {HTMLDialogElement} The opened jobs modal dialog element.
 */
export function openJobs(game) {
  if (document.pointerLockElement) document.exitPointerLock(); // in first person: the menu wants the cursor
  const dialog = windowed('jobs-window', (redraw) => {
    const g = game, p = g.player, quests = g.quests, all = quests.list, out = [];
    const taken = new Map(all.map((q, i) => [q.id, i]));
    const readyCount = all.filter((q) => quests.ready(q)).length;
    const head = el('header', 'jobs-header');
    const titleGroup = el('div', 'jobs-title-group');
    titleGroup.append(el('h1', '', 'Jobs'), el('span', 'where', `${quests.count}/${MAX_QUESTS}`));
    if (readyCount > 0) titleGroup.append(el('span', 'ready-pill', `${readyCount} ready`));
    const closeTop = el('button', 'jobs-close-top', '✕');
    closeTop.setAttribute('aria-label', 'Close jobs');
    closeTop.addEventListener('click', () => {
      dialog.close();
      dialog.remove();
    });
    head.append(titleGroup, closeTop);
    out.push(head);
    out.push(mainQuest(g, redraw));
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
    if (!readyCount) view.readyOnly = false;
    const count = (test) => all.filter(test).length;
    const pick = (key) => (value) => {
      view[key] = view[key] === value ? null : value;
      redraw();
    };
    const compact = isCompactViewport();
    const activeFilterCount = Number(!!view.rank) + Number(!!view.kind) + Number(!!view.from);
    const filtersOpen = view.filtersOpen ?? !compact;

    // Quick-action bar: instant All / Ready / Nearest shortcuts + collapsible Filters toggle on mobile
    const quickbar = el('div', 'job-quickbar');
    const allChip = el('button', 'qpill' + (!view.readyOnly && !activeFilterCount ? ' on' : ''), `All ${all.length}`);
    allChip.addEventListener('click', () => {
      view.readyOnly = false;
      view.rank = view.kind = view.from = null;
      redraw();
    });
    const readyChip = el('button', 'qpill ready-qpill' + (view.readyOnly ? ' on' : ''), `Ready ${readyCount}`);
    readyChip.disabled = readyCount === 0;
    readyChip.addEventListener('click', () => {
      view.readyOnly = !view.readyOnly;
      redraw();
    });
    const nearChip = el('button', 'qpill' + (view.sort === 'near' ? ' on' : ''), 'Nearest');
    nearChip.addEventListener('click', () => {
      view.sort = view.sort === 'near' ? 'high' : 'near';
      redraw();
    });
    const filterToggle = el(
      'button',
      'qpill filter-toggle' + (filtersOpen || activeFilterCount ? ' on' : ''),
      activeFilterCount ? `Filters · ${activeFilterCount}` : (filtersOpen ? 'Hide filters' : 'Filters'),
    );
    filterToggle.setAttribute('aria-expanded', String(filtersOpen));
    filterToggle.addEventListener('click', () => {
      view.filtersOpen = !filtersOpen;
      redraw();
    });
    quickbar.append(allChip, readyChip, nearChip, filterToggle);
    out.push(quickbar);

    // rank and order first; the kind of job and who gave it fold away on a short screen unless in use
    if (filtersOpen) {
      const filters = el('section', 'job-filters');
      const more = el('details', 'more');
      more.append(el('summary', '', 'More filters'),
        chips('Kind', [[null, 'All'], ...kinds.map((k) => [k, `${KINDS[k]} ${count((q) => q.type === k)}`])], view.kind, pick('kind')),
        chips('From', [[null, 'All'], ...froms.map((f) => [f, `${FROM[f]} ${count((q) => fromOf(q) === f)}`])], view.from, pick('from')));
      more.open = view.more ?? (!!(view.kind || view.from) || !compact);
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
    }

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
    const shown = all.filter((q) =>
      (!view.readyOnly || quests.ready(q))
      && (!view.rank || jobRank(q) === view.rank)
      && (!view.kind || q.type === view.kind)
      && (!view.from || fromOf(q) === view.from)
    ).sort((a, b) => by(a, b) || taken.get(a.id) - taken.get(b.id));

    const list = el('section', 'job-list');
    list.append(el('h2', '', shown.length === all.length ? `${all.length} job${all.length === 1 ? '' : 's'}` : `${shown.length} of ${all.length} jobs`));
    if (!shown.length) {
      const none = el('p', 'rest', 'No jobs match these filters. ');
      const clear = el('button', '', 'Show all jobs');
      clear.addEventListener('click', () => {
        view.readyOnly = false;
        view.rank = view.kind = view.from = null;
        redraw();
      });
      none.append(clear);
      list.append(none);
    } else {
      const grid = el('div', 'job-grid');
      for (const q of shown) grid.append(jobCard(g, q, far.get(q.id), redraw));
      list.append(grid);
    }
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

/**
 * The "Main quest" panel at the top of the job menu: Hesper's story (or the Twelve once it is told),
 * the tracked Progression Path step, and the current guided goal with how to do it and its reward.
 *
 * How: Reads `game.story.hudLine()`, `game.questlines?.hudLine()` and `game.goals.current`, and
 * builds one compact card per entry. A ready path step can be claimed here; otherwise its card opens
 * the Paths page. The story card is non-interactive text.
 * Why: On mobile the HUD tracker is collapsed and the "All jobs" menu listed only side jobs, so the
 * main quest and the tutorial goal vanished exactly when the player went looking for what to do.
 * Benefits:
 * - The main quest is always one tap away ("All jobs"), even with zero side jobs carried.
 * - The goal's tip and reward are readable in full here, where the HUD has to truncate.
 *
 * @param {Object} game - Live game instance.
 * @param {Function} redraw - Rebuilds the menu after a claim.
 * @returns {HTMLElement} The main quest section.
 */
function mainQuest(game, redraw) {
  const box = el('section', 'main-quest');
  box.append(el('h2', '', 'Main quest'));
  const card = (cls, tag, text, state, sub) => {
    const c = el('div', 'mq-card ' + cls);
    const top = el('div', 'mq-top');
    top.append(el('small', 'mq-tag', tag));
    if (state) top.append(el('b', 'mq-state', state));
    c.append(top, el('p', 'mq-text', text));
    if (sub) for (const s of sub) if (s) c.append(s);
    box.append(c);
    return c;
  };
  const tale = game.story?.hudLine?.();
  if (tale) card('story', tale.who, tale.what, tale.state);
  const path = game.questlines?.hudLine?.();
  if (path) {
    const c = card('path', path.who, path.what, path.state);
    const pathId = path.id?.startsWith('path:') ? path.id.slice(5) : null;
    const ready = pathId && game.questlines.ready?.(pathId);
    const b = el('button', 'mq-btn', ready ? 'Claim reward' : 'View paths');
    b.addEventListener('click', () => {
      if (ready) { game.questlines.claim(pathId); redraw(); } else game.emit('openpaths');
    });
    c.append(b);
  }
  const goal = game.goals?.current;
  if (goal) {
    const { done, total } = game.goals.status;
    const reward = rewardText(goal.reward, (id) => ITEMS[id]?.name ?? id);
    card('goal', `Goal ${game.goals.index + 1}/${GOALS.length}`, goal.text, total > 1 ? `${done}/${total}` : '', [
      goal.tip ? el('p', 'mq-tip', touchWords(goal.tip)) : null,
      reward ? el('p', 'mq-reward', `Reward: ${reward}`) : null,
    ]);
  }
  if (box.children.length === 1) box.append(el('p', 'rest', 'All story goals are complete. Seek new jobs from villagers and guilds.'));
  return box;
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
