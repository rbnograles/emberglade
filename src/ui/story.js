// Hesper's window: what she says, and the step of her story in hand. The rules are in game/story.js;
// this only shows them.
import { windowed } from './guild.js';

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

// said: her words for this talk, as game.story.talkedTo returned them.
export function openHesper(game, hesper, said) {
  return windowed('hesper', () => {
    const head = el('header');
    head.append(el('h1', '', `${hesper.name} the Seal-watcher`), el('span', 'where', hesper.village));
    const words = el('section', 'quest chain-story');
    for (const line of said ?? game.story.words()) words.append(el('p', 'rest', `"${line}"`));
    const now = game.story.hudLine();
    if (now) {
      const task = el('p', 'end');
      task.append(el('b', '', `${now.who}: `), now.what);
      words.append(task);
    }
    return [head, words];
  });
}
