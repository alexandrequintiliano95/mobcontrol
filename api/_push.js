// Phone notifications (Web Push; the owner asked, 2026-12-24): when someone loses the top of the daily challenge or
// of the weekly prize, and when a prize is waiting. No library: the message is encrypted for the phone (RFC 8291,
// aes128gcm) and the request signed with the server's own key (VAPID, RFC 8292), both with node:crypto.
import { createECDH, createCipheriv, hkdfSync, randomBytes, generateKeyPairSync, createPrivateKey, sign } from 'node:crypto';
import { SEASON } from '../src/config.js';
import { sessionUser } from './_account.js';

export const PUSH = Object.freeze({ maxPerAccount: 5, quietSeconds: 30 * 60, ttl: 60 * 60 * 12, timeoutMs: 4000, contact: 'https://peteco-peteco.vercel.app' });
const subsKey = (id) => `push:s${SEASON}:${id}`;
const KEYS = 'push:vapid';
const b64 = (b) => Buffer.from(b).toString('base64url');

// The server's VAPID key pair, made once and kept in the database (the private half never leaves the server).
export async function vapidKeys(redis) {
  const [saved] = await redis([['GET', KEYS]]);
  if (saved) return JSON.parse(saved);
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const jwk = privateKey.export({ format: 'jwk' });
  const keys = { publicKey: b64(Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')])), d: jwk.d, x: jwk.x, y: jwk.y };
  await redis([['SET', KEYS, JSON.stringify(keys), 'NX']]);
  const [kept] = await redis([['GET', KEYS]]);
  return JSON.parse(kept);
}

// The message body for one subscription (one aes128gcm record).
export function encryptPayload(sub, text) {
  const ua = Buffer.from(sub.keys.p256dh, 'base64url'), auth = Buffer.from(sub.keys.auth, 'base64url');
  const ecdh = createECDH('prime256v1'); ecdh.generateKeys();
  const as = ecdh.getPublicKey(), shared = ecdh.computeSecret(ua), salt = randomBytes(16);
  const ikm = Buffer.from(hkdfSync('sha256', shared, auth, Buffer.concat([Buffer.from('WebPush: info\0'), ua, as]), 32));
  const cek = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  const c = createCipheriv('aes-128-gcm', cek, nonce);
  const body = Buffer.concat([c.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const head = Buffer.alloc(21); salt.copy(head, 0); head.writeUInt32BE(4096, 16); head[20] = as.length;
  return Buffer.concat([head, as, body]);
}

// The Authorization header of a push request (a JWT for the push service's origin, valid for 12 hours).
export function vapidHeader(endpoint, keys, now = Date.now()) {
  const part = (o) => b64(JSON.stringify(o));
  const data = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: PUSH.contact })}`;
  const key = createPrivateKey({ key: { kty: 'EC', crv: 'P-256', d: keys.d, x: keys.x, y: keys.y }, format: 'jwk' });
  return `vapid t=${data}.${b64(sign('sha256', Buffer.from(data), { key, dsaEncoding: 'ieee-p1363' }))}, k=${keys.publicKey}`;
}

// Sends one message; answers the push service's status (404/410: the subscription is gone).
async function deliver(sub, msg, keys) {
  const res = await fetch(sub.endpoint, {
    method: 'POST', body: encryptPayload(sub, JSON.stringify(msg)),
    headers: { TTL: String(PUSH.ttl), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', Urgency: 'high', Authorization: vapidHeader(sub.endpoint, keys) },
    signal: AbortSignal.timeout(PUSH.timeoutMs),
  });
  return res.status;
}
let sender = deliver;
// Tests swap the sender (no network).
export function setPushSender(fn) { sender = fn ?? deliver; }

const validSub = (s) => s && typeof s.endpoint === 'string' && /^https:\/\//.test(s.endpoint) && s.endpoint.length < 1000
  && typeof s.keys?.p256dh === 'string' && typeof s.keys?.auth === 'string' && s.keys.p256dh.length < 200 && s.keys.auth.length < 100;

// The public key, for the game to subscribe with.
export async function pushKey(redis) { return { status: 200, ok: true, key: (await vapidKeys(redis)).publicKey }; }

// Keeps this phone's subscription for the logged-in account (the newest few per account).
export async function subscribe({ token, sub } = {}, redis) {
  const user = await sessionUser(token, redis);
  if (!user) return { status: 401, ok: false };
  if (!validSub(sub)) return { status: 400, ok: false };
  const [flat] = await redis([['HGETALL', subsKey(user.id)]]);
  const cmds = [['HSET', subsKey(user.id), sub.endpoint, JSON.stringify({ endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth }, at: Date.now() })]];
  const old = [];
  for (let i = 0; i + 1 < (flat ?? []).length; i += 2) if (flat[i] !== sub.endpoint) { try { old.push([flat[i], JSON.parse(flat[i + 1]).at ?? 0]); } catch { old.push([flat[i], 0]); } }
  old.sort((a, b) => b[1] - a[1]);
  for (const [ep] of old.slice(PUSH.maxPerAccount - 1)) cmds.push(['HDEL', subsKey(user.id), ep]);
  await redis(cmds);
  return { status: 200, ok: true };
}
// Stops notifications to this phone (logging out, or turned off).
export async function unsubscribe({ token, endpoint } = {}, redis) {
  const user = await sessionUser(token, redis);
  if (!user || typeof endpoint !== 'string') return { status: 400, ok: false };
  await redis([['HDEL', subsKey(user.id), endpoint]]);
  return { status: 200, ok: true };
}

// Sends `msg` ({ title, body, tag }) to every phone of an account, at most once per tag every quietSeconds. Never throws.
export async function notify(redis, id, msg) {
  try {
    const [free] = await redis([['SET', `push:quiet:${id}:${msg.tag}`, '1', 'NX', 'EX', String(PUSH.quietSeconds)]]);
    if (free === null) return 0;
    const [flat] = await redis([['HGETALL', subsKey(id)]]);
    const subs = [];
    for (let i = 0; i + 1 < (flat ?? []).length; i += 2) { try { subs.push(JSON.parse(flat[i + 1])); } catch { /* skip */ } }
    if (!subs.length) return 0;
    const keys = await vapidKeys(redis);
    const done = await Promise.all(subs.map((s) => Promise.resolve(sender(s, msg, keys)).catch(() => 0)));
    const gone = subs.filter((_, i) => done[i] === 404 || done[i] === 410).map((s) => s.endpoint);
    if (gone.length) await redis([['HDEL', subsKey(id), ...gone]]);
    return done.filter((st) => st >= 200 && st < 300).length;
  } catch { return 0; }
}
