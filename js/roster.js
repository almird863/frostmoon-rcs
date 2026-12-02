'use strict';

// The server refuses a 51st character, so the page shows the limit and stops offering Duplicate
const MAX_CHARACTERS = 50;

const searchInput = document.getElementById('search');
const rosterList = document.getElementById('roster');
const cardTemplate = document.getElementById('cardTemplate');
const deleteDialog = document.getElementById('deleteDialog');

let characters = [];
let loaded = false;
let characterToDelete = null;

const byId = id => document.getElementById(id);
const displayName = character => character.charName || 'Unnamed character';

// ---------- Messages ----------

// The block in the middle of the page: loading, empty, no matches, or an error
function showState(message, { retry = false, create = false } = {}) {
  byId('stateMessage').textContent = message;
  byId('retryBtn').hidden = !retry;
  byId('createLink').hidden = !create;
  byId('stateActions').hidden = !retry && !create;
  byId('state').hidden = false;
}

// A short note after something happens, such as a character being copied or deleted
function announce(message, isError = false) {
  const element = byId('announce');
  element.textContent = message;
  element.classList.toggle('error', isError);
}

// ---------- Loading ----------

async function loadRoster() {
  loaded = false;
  rosterList.hidden = true;
  showState('Loading your characters…');

  // The free Render plan puts the server to sleep, so the first request can take a minute
  const wakeNotice = setTimeout(() => showState('Waking the server up. This can take up to a minute.'), 4000);

  try {
    const data = await Auth.api('/api/characters');
    characters = data.characters;
    loaded = true;
    render();
  } catch (error) {
    console.error(error);
    if (error.status === 401) Auth.requireLogin();
    else showState(error.message, { retry: true });
  } finally {
    clearTimeout(wakeNotice);
  }
}

// ---------- Drawing the list ----------

function render() {
  const query = searchInput.value.trim().toLowerCase();
  const visible = characters.filter(character =>
    [character.charName, character.race, character.role].join(' ').toLowerCase().includes(query));

  byId('count').textContent = `${characters.length} of ${MAX_CHARACTERS} characters`;
  rosterList.replaceChildren(...visible.map(cardFor));
  rosterList.hidden = visible.length === 0;

  if (!characters.length) showState('You have no characters yet.', { create: true });
  else if (!visible.length) showState('No characters match your search.');
  else byId('state').hidden = true;
}

// Fills one copy of the card template. Everything goes in as plain text, so a character
// named with HTML in it can't change the page.
function cardFor(character) {
  const card = cardTemplate.content.firstElementChild.cloneNode(true);
  const address = 'character.html?id=' + encodeURIComponent(character.id);

  card.querySelectorAll('.open').forEach(link => { link.href = address; });
  card.querySelector('.name').textContent = displayName(character);
  card.querySelector('.subtitle').textContent = [character.race, character.role].filter(Boolean).join(' ');
  card.querySelector('.edited').textContent = 'Edited ' +
    new Date(character.updated).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

  const image = card.querySelector('.thumb img');
  if (character.thumb) {
    image.src = character.thumb;
    image.hidden = false;
  } else {
    card.querySelector('.initial').textContent = displayName(character).charAt(0).toUpperCase();
  }

  if (character.problems) {
    const issues = card.querySelector('.issues');
    issues.textContent = character.problems === 1 ? '1 rule issue' : `${character.problems} rule issues`;
    issues.title = 'Open the sheet to see what to fix.';
    issues.hidden = false;
  }

  const duplicateButton = card.querySelector('.duplicate');
  duplicateButton.disabled = characters.length >= MAX_CHARACTERS;
  duplicateButton.addEventListener('click', () => duplicate(character, duplicateButton));
  card.querySelector('.delete').addEventListener('click', () => askToDelete(character));

  return card;
}

// ---------- Duplicate ----------

async function duplicate(character, button) {
  button.disabled = true;
  announce('Copying ' + displayName(character) + '…');

  try {
    const data = await Auth.api(`/api/characters/${encodeURIComponent(character.id)}/duplicate`, { method: 'POST' });
    characters.unshift(data.character);
    render();
    announce('Copied as ' + displayName(data.character) + '.');
  } catch (error) {
    console.error(error);
    if (error.status === 401) return Auth.requireLogin();
    button.disabled = false;
    announce(error.message, true);
  }
}

// ---------- Delete ----------

function askToDelete(character) {
  characterToDelete = character;
  byId('deleteName').textContent = displayName(character);
  byId('deleteError').hidden = true;
  byId('confirmDelete').disabled = false;
  deleteDialog.showModal();
}

byId('confirmDelete').addEventListener('click', async () => {
  const character = characterToDelete;
  byId('confirmDelete').disabled = true;

  try {
    await Auth.api(`/api/characters/${encodeURIComponent(character.id)}`, { method: 'DELETE' });
    characters = characters.filter(other => other.id !== character.id);
    deleteDialog.close();
    render();
    announce(displayName(character) + ' was deleted.');
  } catch (error) {
    console.error(error);
    if (error.status === 401) return Auth.requireLogin();
    byId('deleteError').textContent = error.message;
    byId('deleteError').hidden = false;
    byId('confirmDelete').disabled = false;
  }
});

byId('cancelDelete').addEventListener('click', () => deleteDialog.close());

// Clicking the dark area outside the dialog closes it
deleteDialog.addEventListener('click', event => {
  if (event.target === deleteDialog) deleteDialog.close();
});

// ---------- Start ----------

searchInput.addEventListener('input', () => { if (loaded) render(); });
byId('retryBtn').addEventListener('click', loadRoster);

// roster.html already sent logged-out visitors away. This only stops the page from
// asking the server for anything in the moment before that redirect happens.
if (Auth.isLoggedIn()) loadRoster();