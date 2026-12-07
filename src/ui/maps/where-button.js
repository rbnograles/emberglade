// A "Where?" button for a job in a window: it shuts the window and opens the world map on the place the
// job sends the player (see game/guide.js). A job already taken is followed there as well.
export function whereButton(game, q) {
  const b = document.createElement('button');
  b.textContent = 'Where?';
  b.dataset.tip = 'Show on the map where to go';
  b.addEventListener('click', () => {
    const dialog = b.closest('dialog');
    dialog?.close();
    dialog?.remove();
    game.emit('showguide', { quest: q, follow: game.quests.active.has(q.id) });
  });
  return b;
}
