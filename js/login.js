'use strict';

// Where to go after logging in when no ?next= is given. Switch this to roster.html once it exists.
const DEFAULT_REDIRECT = 'character.html';

const authCard = document.getElementById('authCard');
const signedIn = document.getElementById('signedIn');
const banner = document.getElementById('banner');
const tabs = {
  login: document.getElementById('tab-login'),
  register: document.getElementById('tab-register'),
};
const forms = {
  login: document.getElementById('loginForm'),
  register: document.getElementById('registerForm'),
};

// ---------- Where to go next ----------

// Only plain page names like "character.html" or "character.html?id=abc" are accepted,
// so a crafted link can't send someone to another site after logging in.
function redirectTarget() {
  const next = new URLSearchParams(location.search).get('next');
  return /^[\w-]+\.html(\?[\w=&-]*)?$/.test(next || '') ? next : DEFAULT_REDIRECT;
}

// ---------- Tabs ----------

function showTab(name) {
  Object.keys(tabs).forEach(key => {
    const selected = key === name;
    tabs[key].setAttribute('aria-selected', String(selected));
    tabs[key].tabIndex = selected ? 0 : -1;
    forms[key].hidden = !selected;
  });
  hideBanner();
  history.replaceState(null, '', name === 'register' ? '#register' : location.pathname + location.search);
}

Object.keys(tabs).forEach(name => {
  tabs[name].addEventListener('click', () => showTab(name));
  tabs[name].addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const other = name === 'login' ? 'register' : 'login';
      showTab(other);
      tabs[other].focus();
    }
  });
});

// ---------- Messages ----------

function showBanner(text, kind = 'error') {
  banner.textContent = text;
  banner.className = 'banner ' + kind;
  banner.hidden = false;
}

function hideBanner() {
  banner.hidden = true;
}

function setFieldError(input, message) {
  const error = document.getElementById(input.id + '-error');
  error.textContent = message;
  error.hidden = !message;
  input.setAttribute('aria-invalid', String(Boolean(message)));
}

// ---------- Validation ----------

const rules = {
  required: value => (value ? '' : 'Enter your password.'),
  username: value => (/^[A-Za-z0-9_-]{3,24}$/.test(value) ? '' : 'Use 3 to 24 letters, numbers, dashes or underscores.'),
  email: value => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? '' : 'Enter a valid email address.'),
  password: value => (value.length >= 8 ? '' : 'Use at least 8 characters.'),
  confirm: (value, form) => (value === form.elements.password.value ? '' : 'The passwords do not match.'),
};

// Checks every field that has a data-rule, shows the errors, and focuses the first bad one
function validate(form) {
  let firstInvalid = null;

  form.querySelectorAll('[data-rule]').forEach(input => {
    // Passwords are checked exactly as typed. Everything else ignores stray spaces.
    const keepSpaces = ['required', 'password', 'confirm'].includes(input.dataset.rule);
    const message = rules[input.dataset.rule](keepSpaces ? input.value : input.value.trim(), form);
    setFieldError(input, message);
    if (message && !firstInvalid) firstInvalid = input;
  });

  if (firstInvalid) firstInvalid.focus();
  return !firstInvalid;
}

// Clear a field's error as soon as the person starts fixing it
document.querySelectorAll('[data-rule]').forEach(input => {
  input.addEventListener('input', () => {
    if (input.getAttribute('aria-invalid') === 'true') setFieldError(input, '');
  });
});

// ---------- Show / hide password ----------

document.querySelectorAll('[data-toggle]').forEach(button => {
  button.addEventListener('click', () => {
    const input = document.getElementById(button.dataset.toggle);
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    button.textContent = show ? 'Hide' : 'Show';
    button.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  });
});

// ---------- Submitting ----------

async function submit(form, path) {
  hideBanner();
  if (!validate(form)) return;

  const button = form.querySelector('.submit');
  const label = button.textContent;
  button.disabled = true;
  button.textContent = 'Please wait…';

  // The free Render plan puts the server to sleep, so the first request can take a minute
  const wakeNotice = setTimeout(() => showBanner('Waking the server up. The first request can take up to a minute.', 'info'), 4000);

  try {
    const payload = { email: form.elements.email.value.trim(), password: form.elements.password.value };
    if (form.elements.username) payload.username = form.elements.username.value.trim();

    const data = await Auth.api(path, { method: 'POST', body: payload, auth: false });
    Auth.setSession(data.token, data.user, form.elements.remember.checked);
    location.href = redirectTarget();
  } catch (error) {
    showBanner(error.message);
    // The server can point at specific fields, for example { email: 'Already registered' }
    Object.entries(error.fields || {}).forEach(([name, message]) => {
      if (form.elements[name]) setFieldError(form.elements[name], message);
    });
    button.disabled = false;
    button.textContent = label;
  } finally {
    clearTimeout(wakeNotice);
  }
}

forms.login.addEventListener('submit', event => {
  event.preventDefault();
  submit(forms.login, '/api/auth/login');
});

forms.register.addEventListener('submit', event => {
  event.preventDefault();
  submit(forms.register, '/api/auth/register');
});

// ---------- Already signed in ----------

function showSignedIn() {
  authCard.hidden = true;
  signedIn.hidden = false;
  document.getElementById('signedInName').textContent = Auth.getUser().username;
  document.getElementById('continueLink').href = redirectTarget();
}

document.getElementById('logoutBtn').addEventListener('click', () => {
  Auth.clearSession();
  location.reload();
});

// ---------- Start ----------

if (Auth.isLoggedIn()) showSignedIn();
else if (location.hash === '#register') showTab('register');
if (!Auth.isConfigured() && !Auth.isLoggedIn()) {
  showBanner('The server is not connected yet, so accounts and the character sheet are not available. The compendium still works.', 'info');
}