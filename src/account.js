// Player account (client side): username and password on the server (api/account.js), the session token kept on
// this device, and the cloud copy of the save.
const AUTH_KEY = 'esquadrao-z/account/v1';

// { token, user: { id, name } } or null.
export function loadAuth() {
  try {
    const a = JSON.parse(localStorage.getItem(AUTH_KEY) ?? 'null');
    return a && typeof a.token === 'string' && a.user?.id && a.user?.name ? a : null;
  } catch { return null; }
}
export function saveAuth(auth) {
  try { if (auth) localStorage.setItem(AUTH_KEY, JSON.stringify(auth)); else localStorage.removeItem(AUTH_KEY); } catch { /* ignore */ }
}

// Calls the account server. Resolves to its answer ({ ok, status, ... }); a network failure gives status 0, and so does
// no answer in `limit` ms. `leaving`: the page may close right after, and the request still goes.
async function call(body, { leaving = false, limit = 0 } = {}) {
  const stop = limit ? new AbortController() : null;
  const timer = stop ? setTimeout(() => stop.abort(), limit) : 0;
  try {
    const res = await fetch('/api/account', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store',
      ...(leaving ? { keepalive: true } : {}), ...(stop ? { signal: stop.signal } : {}),
    });
    const data = await res.json().catch(() => ({}));
    return { ...data, ok: res.ok && data.ok !== false, status: res.status };
  } catch {
    return { ok: false, status: 0, error: 'Sem conexão. Tente de novo.' };
  } finally { clearTimeout(timer); }
}

export const signUp = (username, password, email) => call({ action: 'signup', username, password, email });
export const logIn = (username, password) => call({ action: 'login', username, password });
export const logOut = (token) => call({ action: 'logout', token });
// The cloud save (see cloud.js). `base`: the time of the one this device goes on from. `opened`: false when the game was
// already open (it is not one more opening in the owner's player log).
const SAVE_LIMIT = 15_000;
export const pushSave = (token, save, base, leaving) => call({ action: 'save', token, save, base }, { leaving, limit: SAVE_LIMIT });
export const pullSave = (token, opened = true) => call({ action: 'load', token, back: !opened }, { limit: SAVE_LIMIT });
export const emailStatus = (token) => call({ action: 'emailStatus', token });
export const setEmail = (token, email) => call({ action: 'setEmail', token, email });
export const renameUser = (token, username) => call({ action: 'rename', token, username });
export const sendFeedback = (token, survey, choice, text, level, wins) => call({ action: 'feedback', token, survey, choice, text, level, wins });
export const sendRecord = (token, record) => call({ action: 'record', token, record });
