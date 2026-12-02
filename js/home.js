'use strict';

// ---------- Signed-in greeting ----------

function showWelcome() {
  if (!Auth.isLoggedIn()) return;
  const welcome = document.getElementById('welcome');
  welcome.textContent = 'Welcome back, ' + Auth.getUser().username + '.';
  welcome.hidden = false;
  document.getElementById('loginCta').hidden = true;
}

// ---------- Recent characters ----------

// One link per character, built with textContent so names can never inject markup
function characterLink(character) {
  const link = document.createElement('a');
  link.href = 'character.html?id=' + encodeURIComponent(character.id);

  const thumb = document.createElement('span');
  thumb.className = 'thumb';
  thumb.textContent = (character.charName || '?').trim().charAt(0).toUpperCase();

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

// Asks the server for the signed-in player's newest characters. The section stays hidden
// when logged out, when the server can't be reached, or when there are none yet.
async function showRecent() {
  if (!Auth.isLoggedIn() || !Auth.isConfigured()) return;

  try {
    const data = await Auth.api('/api/characters');
    const recent = data.characters.slice(0, 3);
    if (!recent.length) return;

    document.getElementById('recent').append(...recent.map(characterLink));
    document.getElementById('continue').hidden = false;
  } catch (error) {
    console.error(error);
  }
}

showWelcome();
showRecent();