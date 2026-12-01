'use strict';

const STORAGE_KEY = 'frostmoon.characters';

// ---------- Signed-in greeting ----------

function showWelcome() {
  if (!Auth.isLoggedIn()) return;
  const welcome = document.getElementById('welcome');
  welcome.textContent = 'Welcome back, ' + Auth.getUser().username + '.';
  welcome.hidden = false;
  document.getElementById('loginCta').hidden = true;
}

// ---------- Recent characters ----------

function savedCharacters() {
  try {
    return Object.values(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'));
  } catch {
    return [];
  }
}

// One link per character, built with textContent so names can never inject markup
function characterLink(character) {
  const link = document.createElement('a');
  link.href = 'character.html?id=' + encodeURIComponent(character.id);

  const thumb = document.createElement('span');
  thumb.className = 'thumb';
  if (character.portrait) {
    const image = document.createElement('img');
    image.src = character.portrait;
    image.alt = '';
    thumb.append(image);
  } else {
    thumb.textContent = (character.charName || '?').trim().charAt(0).toUpperCase();
  }

  const text = document.createElement('span');
  const name = document.createElement('b');
  name.textContent = character.charName || 'Unnamed character';
  const details = document.createElement('small');
  details.textContent = [character.race, character.role].filter(Boolean).join(' ') +
    (character.updated ? ' · edited ' + new Date(character.updated).toLocaleDateString() : '');
  text.append(name, details);

  link.append(thumb, text);
  return link;
}

function showRecent() {
  const recent = savedCharacters()
    .sort((a, b) => (b.updated || 0) - (a.updated || 0))
    .slice(0, 3);
  if (!recent.length) return;

  document.getElementById('recent').append(...recent.map(characterLink));
  document.getElementById('continue').hidden = false;
}

showWelcome();
showRecent();