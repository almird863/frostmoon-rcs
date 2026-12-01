'use strict';

const searchInput = document.getElementById('search');
const filterButtons = document.querySelectorAll('[data-filter]');
const categories = document.querySelectorAll('.category');
const dialog = document.getElementById('entryDialog');

let activeFilter = 'all';

// ---------- Search and filter ----------

// Hides every entry that doesn't match, and any category left with nothing in it
function applyFilters() {
  const query = searchInput.value.trim().toLowerCase();
  let shown = 0;

  categories.forEach(category => {
    let shownInCategory = 0;

    category.querySelectorAll('.entry').forEach(entry => {
      const inFilter = activeFilter === 'all' || category.id === activeFilter;
      const text = (entry.textContent + ' ' + (entry.dataset.meta || '')).toLowerCase();
      entry.hidden = !(inFilter && text.includes(query));
      if (!entry.hidden) shownInCategory++;
    });

    category.hidden = shownInCategory === 0;
    shown += shownInCategory;
  });

  document.getElementById('count').textContent = shown === 1 ? '1 entry' : shown + ' entries';
  document.getElementById('empty').hidden = shown > 0;
}

searchInput.addEventListener('input', applyFilters);

filterButtons.forEach(button => {
  button.addEventListener('click', () => {
    activeFilter = button.dataset.filter;
    filterButtons.forEach(other => other.setAttribute('aria-pressed', String(other === button)));
    applyFilters();
  });
});

// ---------- Dialog ----------

// One dialog is reused for every entry. It is filled from the card that was selected.
function openEntry(entry) {
  const brief = entry.querySelector('.brief');
  const full = entry.querySelector('.full');

  document.getElementById('dialogCategory').textContent = entry.closest('.category').querySelector('h2').textContent;
  document.getElementById('dialogTitle').textContent = entry.querySelector('h3').textContent;
  document.getElementById('dialogMeta').textContent = entry.dataset.meta || '';
  document.getElementById('dialogMeta').hidden = !entry.dataset.meta;
  document.getElementById('dialogBrief').textContent = brief ? brief.textContent : '';
  document.getElementById('dialogFull').textContent = full ? full.textContent : '';
  document.getElementById('dialogFull').hidden = !full;

  dialog.showModal();
}

// Cards are plain articles in the HTML, so make them behave like buttons
document.querySelectorAll('.entry').forEach(entry => {
  entry.tabIndex = 0;
  entry.setAttribute('role', 'button');
  entry.addEventListener('click', () => openEntry(entry));
  entry.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openEntry(entry);
    }
  });
});

// Clicking the dark area outside the dialog closes it
dialog.addEventListener('click', event => {
  if (event.target === dialog) dialog.close();
});

applyFilters();