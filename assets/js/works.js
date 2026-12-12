(() => {
  const grid = document.querySelector('[data-works]:not([data-work-preview])');
  const filters = document.querySelector('[data-work-filters]');
  if (!grid || !filters) return;

  const cards = Array.from(grid.querySelectorAll('.work[data-category]'));
  if (!cards.length) return;
  const categories = ['', ...new Set(cards.map(card => card.dataset.category))];
  const buttons = new Map();

  function select(category) {
    buttons.forEach((button, key) => button.setAttribute('aria-pressed', String(key === category)));
    for (const card of cards) card.hidden = Boolean(category && card.dataset.category !== category);
  }

  for (const category of categories) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'work-filter';
    button.textContent = category || 'すべて';
    button.addEventListener('click', () => select(category));
    buttons.set(category, button);
    filters.append(button);
  }
  select('');
  filters.hidden = false;

  window.addEventListener('hashchange', () => {
    let id;
    try { id = decodeURIComponent(location.hash.slice(1)); } catch { return; }
    const card = cards.find(item => item.id === id);
    if (card?.hidden) {
      select('');
      card.scrollIntoView();
    }
  });
})();
