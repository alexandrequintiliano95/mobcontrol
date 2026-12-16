// The game moved from mobcontrol-six.vercel.app to peteco-peteco.vercel.app (2026-12-14). A copy opened on the old
// address carries its save (and its login) to the new one in the link's hash, which the browser never sends to a
// server; the new address keeps the more advanced save (pickSave) and clears the hash. The owner asked for it for a
// player who was playing offline on a flight with the app installed from the old address.
export const OLD_HOSTS = ['mobcontrol-six.vercel.app'];
export const NEW_ORIGIN = 'https://peteco-peteco.vercel.app';

const toB64 = (text) => btoa(unescape(encodeURIComponent(text))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64 = (b64) => decodeURIComponent(escape(atob(b64.replace(/-/g, '+').replace(/_/g, '/'))));

export const packMove = (save, auth) => `#move=${toB64(JSON.stringify({ save, auth: auth ?? null }))}`;

// What came in the link, or null.
export function unpackMove(hash) {
  if (typeof hash !== 'string' || !hash.startsWith('#move=')) return null;
  try {
    const data = JSON.parse(fromB64(hash.slice(6)));
    return data && typeof data === 'object' && data.save && typeof data.save === 'object' ? data : null;
  } catch { return null; }
}
