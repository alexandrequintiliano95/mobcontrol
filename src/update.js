// Keeps the installed game current: asks the server which version is published (api/version.js answers with the
// commit of the last deploy) and, when it changed, drops the cached copy and reloads (main.js picks the moment).
const SEEN_KEY = 'esquadrao-z/version';
const RELOADED_KEY = 'esquadrao-z/reloaded-for';

// What to do about the server's version: nothing, reload the game, or just remember it (first time, or already
// reloaded for it, so a page that still looks old never loops).
export function decideUpdate(server, seen, reloadedFor) {
  if (!server) return 'none';
  if (server === seen) return 'none';
  if (!seen || reloadedFor === server) return 'remember';
  return 'reload';
}

export async function serverVersion() {
  try {
    const res = await fetch('/api/version', { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()).version ?? null;
  } catch { return null; }
}

// Checks the server; resolves to true when the game must reload (call applyUpdate then).
export async function needsUpdate() {
  const server = await serverVersion();
  let seen = null, reloadedFor = null;
  try { seen = localStorage.getItem(SEEN_KEY); reloadedFor = sessionStorage.getItem(RELOADED_KEY); } catch { /* ignore */ }
  const action = decideUpdate(server, seen, reloadedFor);
  if (action === 'remember') try { localStorage.setItem(SEEN_KEY, server); } catch { /* ignore */ }
  if (action === 'reload') needsUpdate.version = server;
  return action === 'reload';
}

// Forgets the cached files and reloads, so the new version comes from the network.
export async function applyUpdate() {
  const version = needsUpdate.version;
  try {
    localStorage.setItem(SEEN_KEY, version);
    sessionStorage.setItem(RELOADED_KEY, version);
  } catch { /* ignore */ }
  try { for (const key of await caches.keys()) await caches.delete(key); } catch { /* ignore */ }
  location.reload();
}
