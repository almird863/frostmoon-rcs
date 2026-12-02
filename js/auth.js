'use strict';

// Shared by every page. This is the only place that knows where the back end lives.
// Set API_BASE to your Render URL once the server exists, e.g. 'https://frostmoon-api.onrender.com'
const Auth = (() => {
  const API_BASE = "https://frostmoon-api.onrender.com";

  const TOKEN_KEY = 'frostmoon.token';
  const USER_KEY = 'frostmoon.user';

  // "Stay signed in" uses localStorage, otherwise the session ends when the tab closes.
  // The token travels in an Authorization header because cookies set by onrender.com
  // are blocked as third-party cookies when the page itself is on github.io.
  const stores = () => [localStorage, sessionStorage];
  const read = key => stores().map(store => store.getItem(key)).find(Boolean) || null;

  function getToken() {
    return read(TOKEN_KEY);
  }

  function getUser() {
    try { return JSON.parse(read(USER_KEY)); } catch { return null; }
  }

  function isLoggedIn() {
    return Boolean(getToken() && getUser());
  }

  function isConfigured() {
    return Boolean(API_BASE);
  }

  function setSession(token, user, remember) {
    clearSession();
    const store = remember ? localStorage : sessionStorage;
    store.setItem(TOKEN_KEY, token);
    store.setItem(USER_KEY, JSON.stringify(user));
  }

  function clearSession() {
    stores().forEach(store => {
      store.removeItem(TOKEN_KEY);
      store.removeItem(USER_KEY);
    });
  }

  function makeError(message, status, fields) {
    const error = new Error(message);
    error.status = status;
    error.fields = fields || null;
    return error;
  }

  // Wraps fetch for the JSON API. Errors carry the server's message, and for validation
  // problems a `fields` object like { email: 'Already registered' }.
  async function api(path, { method = 'GET', body, auth = true } = {}) {
    if (!API_BASE) throw makeError('The server is not connected yet.', 0);

    const headers = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (auth && getToken()) headers.Authorization = 'Bearer ' + getToken();

    let response;
    try {
      response = await fetch(API_BASE + path, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw makeError('Could not reach the server. Check your connection and try again.', 0);
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401 && auth) clearSession();
      throw makeError(data.message || `Something went wrong (${response.status}).`, response.status, data.errors);
    }
    return data;
  }

  // Pages that need an account call this first. Anyone who is not logged in is sent to the
  // login page, which brings them back here afterwards (including a ?id= in the address).
  function requireLogin() {
    if (isLoggedIn()) return true;
    const page = location.pathname.split('/').pop() || 'index.html';
    location.replace('login.html?next=' + encodeURIComponent(page + location.search));
    return false;
  }

  // Any link marked data-auth-link shows the username when signed in
  function updateAuthLinks() {
    document.querySelectorAll('[data-auth-link]').forEach(link => {
      link.textContent = isLoggedIn() ? getUser().username : 'Log in';
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', updateAuthLinks);
  else updateAuthLinks();

  return { getToken, getUser, isLoggedIn, isConfigured, setSession, clearSession, requireLogin, api };
})();