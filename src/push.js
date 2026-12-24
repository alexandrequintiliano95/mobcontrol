// Phone notifications (client side; see api/_push.js): the player is asked once, after the first win, and the phone's
// subscription is kept on the account (re-sent on every opening, so a new login or a renewed subscription follows).
// iPhone only offers them to the app installed on the home screen (iOS 16.4 or newer); there PushManager is missing.
const ASKED_KEY = 'esquadrao-z/push-asked';

export const pushSupported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
// Whether to offer them now: supported, never answered on this phone, and not asked before.
export function shouldAskPush() {
  try { return pushSupported() && Notification.permission === 'default' && !localStorage.getItem(ASKED_KEY); } catch { return false; }
}
export function markPushAsked() { try { localStorage.setItem(ASKED_KEY, '1'); } catch { /* ignore */ } }

const post = (body) => fetch('/api/account', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
  .then((r) => r.json()).catch(() => null);
const keyBytes = (b64) => {
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

// Subscribes this phone (asking for permission first when `ask`) and tells the server. Resolves to true when on.
export async function enablePush(token, ask = true) {
  try {
    if (!pushSupported() || !token) return false;
    if (Notification.permission !== 'granted') {
      if (!ask || (await Notification.requestPermission()) !== 'granted') return false;
    }
    // Without a service worker (local runs without ?sw) there is nothing to subscribe with: give up after a few seconds.
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((r) => { setTimeout(r, 5000, null); })]);
    if (!reg) return false;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const k = await post({ action: 'pushKey' });
      if (!k?.key) return false;
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(k.key) });
    }
    const r = await post({ action: 'pushSubscribe', token, sub: sub.toJSON() });
    return !!r?.ok;
  } catch { return false; }
}
// Leaving the account: this phone stops getting its notifications.
export async function dropPush(token) {
  try {
    if (!pushSupported() || !token) return;
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((r) => { setTimeout(r, 3000, null); })]);
    const sub = reg && await reg.pushManager.getSubscription();
    if (sub) await post({ action: 'pushUnsubscribe', token, endpoint: sub.endpoint });
  } catch { /* ignore */ }
}
