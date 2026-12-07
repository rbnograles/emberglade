import './chronicle.css';
export { default as CHAPTER_ART } from './chronicle-chapter-art.json';
import { skillIcon } from '../skills/skillbar.js';

export const PATH_ART = Object.freeze({
  forge: '/chronicle/forge.jpg', hunter: '/chronicle/hunter.jpg',
  hearths: '/chronicle/hearths.jpg', arcanist: '/chronicle/arcanist.jpg',
  vanguard: '/chronicle/vanguard.jpg', sovereign: '/chronicle/sovereign.jpg',
  artisan: '/chronicle/artisan.jpg', pardon: '/chronicle/pardon.jpg',
  invocations: '/chronicle/invocations.jpg',
  // Dedicated paintings for the EX suit paths.
  aegis: '/chronicle/chapters/path-aegis.jpg', eclipse: '/chronicle/chapters/path-eclipse.jpg',
  tempest: '/chronicle/chapters/path-tempest.jpg', vigil: '/chronicle/chapters/path-vigil.jpg',
});

// Regional paintings remain the fallback until each chapter has its own artwork.
export const STORY_ART = Object.freeze(Object.fromEntries([
  'arc_meadow', 'arc_autumn', 'arc_blossom', 'arc_pine', 'arc_sand',
  'arc_canyon', 'arc_mountain', 'arc_snow', 'arc_winter', 'arc_ash',
  'arc_volcano', 'arc_ocean', 'merc_iron_company', 'merc_warlord_wars',
  'merc_sovereign_watch',
].map(id => [id, `/chronicle/stories/${id}.jpg`])));
export const STORY_ART_FALLBACKS = Object.freeze({
  arc_mountain: '/scenes/guild-hall.jpg', arc_winter: '/scenes/hesper-camp.jpg',
  arc_ash: '/scenes/village-square.jpg', arc_volcano: '/scenes/hesper-camp.jpg',
  arc_ocean: '/scenes/village-square.jpg', merc_iron_company: '/scenes/guild-hall.jpg',
  merc_warlord_wars: '/scenes/hesper-camp.jpg', merc_sovereign_watch: '/scenes/village-square.jpg',
});

/**
 * How: Moves existing articles into a selected reading pane without replacing their handlers.
 * Why: Gives narrative entries a centered illustration and a compact, browsable index.
 * Benefits: Retains claim/track behavior, discovery privacy, and selection across refreshes.
 * @param {HTMLElement} body Rendered chapter content.
 * @param {string|null} selected Previously selected entry key.
 * @param {(key: string) => void} onSelect Persists the selected key.
 * @returns {void}
 */
export function chapterReader(body, selected, onSelect) {
  const grids = [...body.querySelectorAll('.grid')];
  const articles = grids.flatMap(grid => [...grid.children]);
  if (!articles.length) return;
  const reader = document.createElement('div');
  reader.className = 'chronicle-reader';
  const index = document.createElement('div');
  index.className = 'chronicle-index';
  index.setAttribute('aria-label', 'Chronicle entries');
  // the header bar on the left page counts the entries written so far
  index.dataset.count = `${articles.filter(a => !a.classList.contains('blank')).length} / ${articles.length}`;
  const pane = document.createElement('section');
  pane.className = 'chronicle-page';
  pane.setAttribute('aria-label', 'Selected entry');
  const entries = articles.map((article, i) => {
    const title = article.querySelector('h4')?.textContent ?? `Entry ${i + 1}`;
    const key = article.dataset.entryId ?? title;
    const hidden = article.classList.contains('blank');
    const skillId = article.dataset.skillId;
    const src = hidden || skillId ? null : article.dataset.art ?? '/scenes/hesper-camp.jpg';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'chronicle-entry';
    const frame = document.createElement('span');
    frame.className = 'chronicle-thumb';
    if (skillId) {
      frame.classList.add('chronicle-skill-thumb');
      frame.innerHTML = skillIcon(skillId);
    } else if (src) {
      const thumb = document.createElement('img');
      thumb.src = src;
      thumb.alt = '';
      thumb.loading = 'lazy';
      thumb.addEventListener('error', () => { thumb.hidden = true; });
      frame.append(thumb);
    } else frame.textContent = '?';
    // a card: its name on top, the picture, then what kind of entry it is
    const label = document.createElement('span');
    label.className = 'chronicle-entry-name';
    label.textContent = title;
    button.append(label, frame);
    if (article.dataset.entrySubtitle) {
      const subtitle = document.createElement('small');
      subtitle.textContent = article.dataset.entrySubtitle;
      button.append(subtitle);
    }
    index.append(button);
    article.classList.add('chronicle-content');
    article.querySelector(':scope > .swatch')?.remove();
    return { article, button, key, title, src, skillId, artType: article.dataset.artType };
  });
  const show = (entry) => {
    onSelect(entry.key);
    for (const item of entries) item.button.setAttribute('aria-pressed', String(item === entry));
    const heading = document.createElement('h3');
    heading.className = 'chronicle-title';
    heading.textContent = entry.title;
    const figure = document.createElement('div');
    figure.className = 'chronicle-art';
    figure.classList.toggle('chronicle-item-art', entry.artType === 'item');
    if (entry.skillId) {
      figure.classList.add('chronicle-skill-art');
      figure.innerHTML = skillIcon(entry.skillId);
    } else if (entry.src) {
      figure.classList.toggle('chronicle-portrait', entry.src.startsWith('/portraits/'));
      const img = document.createElement('img');
      img.src = entry.src;
      img.alt = '';
      img.addEventListener('error', () => { figure.hidden = true; });
      figure.append(img);
    } else {
      figure.classList.add('chronicle-undiscovered');
      figure.textContent = 'A story yet to be discovered';
    }
    pane.replaceChildren(heading, figure, entry.article);
    pane.scrollTop = 0;
  };
  for (const entry of entries) entry.button.addEventListener('click', () => show(entry));
  // the left page: a header bar with the tally over the scrolling cards
  const shelf = document.createElement('div');
  shelf.className = 'chronicle-shelf';
  const shelfHead = document.createElement('div');
  shelfHead.className = 'chronicle-panel-head';
  const shelfName = document.createElement('span');
  shelfName.textContent = 'Entries';
  const tally = document.createElement('b');
  tally.textContent = index.dataset.count;
  shelfHead.append(shelfName, tally);
  shelf.append(shelfHead, index);
  reader.append(shelf, pane);
  grids[0].before(reader);
  for (const grid of grids) grid.remove();
  // Group headings belong to the former grid layout; each entry carries its own title.
  for (const heading of body.querySelectorAll(':scope > h3:not(:first-child)')) heading.remove();
  show(entries.find(entry => entry.key === selected) ?? entries[0]);
}
