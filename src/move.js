// The game moved from mobcontrol-six.vercel.app to peteco-peteco.vercel.app (2026-12-14). A copy opened on the old
// address carries its save (and its login) to the new one in the link's hash, which the browser never sends to a
// server; the new address keeps the more advanced save (pickSave) and clears the hash. The owner asked for it for a
// player who was playing offline on a flight with the app installed from the old address.
export const OLD_HOSTS = ['mobcontrol-six.vercel.app'];
export const NEW_ORIGIN = 'https://peteco-peteco.vercel.app';

const toB64 = (text) => btoa(unescape(encodeURIComponent(text))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64 = (b64) => decodeURIComponent(escape(atob(b64.replace(/-/g, '+').replace(/_/g, '/'))));

export const packMove = (save, auth, owner = null) => `#move=${toB64(JSON.stringify({ save, auth: auth ?? null, owner }))}`;

// The save that came is for this copy: not when it is of another account than the one here (one account's progress would
// end up in the other), nor when nobody knows whose it is and there is an account here. `owner`: whose save this device
// has, signed in or not. With nobody signed in here, a login that comes along brings its save.
export function movedFits(moved, auth, owner = null) {
  const here = auth?.user?.id ?? owner;
  return !here || (moved.auth?.user?.id ?? moved.owner ?? null) === here || (!auth && !!moved.auth?.token);
}

// What came in the link, or null.
export function unpackMove(hash) {
  if (typeof hash !== 'string' || !hash.startsWith('#move=')) return null;
  try {
    const data = JSON.parse(fromB64(hash.slice(6)));
    return data && typeof data === 'object' && data.save && typeof data.save === 'object' ? data : null;
  } catch { return null; }
}
