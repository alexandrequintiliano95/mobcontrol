import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createECDH, createDecipheriv, hkdfSync, randomBytes, createPublicKey, verify } from 'node:crypto';
import { encryptPayload, vapidHeader, vapidKeys, subscribe, notify, setPushSender } from '../api/_push.js';
import { submitScore, settleDays, remindDaily } from '../api/_rank.js';
import { signUp } from '../api/_account.js';
import { weekKey } from '../src/week.js';
import { dailyDay } from '../src/progress.js';
import { fakeRedis } from './helpers/redis.js';

const b64 = (b) => Buffer.from(b).toString('base64url');
// A phone's side of a push subscription: its key pair and auth secret, and how it opens a message (RFC 8291).
function phone() {
  const ecdh = createECDH('prime256v1'); ecdh.generateKeys();
  const auth = randomBytes(16);
  const sub = { endpoint: 'https://push.example.com/send/abc', keys: { p256dh: b64(ecdh.getPublicKey()), auth: b64(auth) } };
  const open = (body) => {
    const salt = body.subarray(0, 16), idlen = body[20], server = body.subarray(21, 21 + idlen), data = body.subarray(21 + idlen);
    const shared = ecdh.computeSecret(server);
    const ikm = Buffer.from(hkdfSync('sha256', shared, auth, Buffer.concat([Buffer.from('WebPush: info\0'), ecdh.getPublicKey(), server]), 32));
    const cek = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
    const nonce = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
    const d = createDecipheriv('aes-128-gcm', cek, nonce); d.setAuthTag(data.subarray(data.length - 16));
    const plain = Buffer.concat([d.update(data.subarray(0, data.length - 16)), d.final()]);
    assert.equal(plain.at(-1), 2, 'last record delimiter');
    return plain.subarray(0, plain.length - 1).toString();
  };
  return { sub, open };
}

test('a push message is encrypted so that only the phone opens it, and signed with the server key', async () => {
  const redis = fakeRedis(), p = phone();
  const keys = await vapidKeys(redis);
  assert.deepEqual(await vapidKeys(redis), keys, 'made once, then kept');
  assert.equal(p.open(encryptPayload(p.sub, '{"title":"Olá"}')), '{"title":"Olá"}');
  const h = vapidHeader(p.sub.endpoint, keys, 1_800_000_000_000);
  const [, jwt, k] = h.match(/^vapid t=([^,]+), k=(.+)$/);
  assert.equal(k, keys.publicKey);
  const [head, claims, sig] = jwt.split('.');
  assert.equal(JSON.parse(Buffer.from(claims, 'base64url')).aud, 'https://push.example.com');
  const raw = Buffer.from(keys.publicKey, 'base64url');
  const pub = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: b64(raw.subarray(1, 33)), y: b64(raw.subarray(33)) }, format: 'jwk' });
  assert.ok(verify('sha256', Buffer.from(`${head}.${claims}`), { key: pub, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64url')));
});

async function setup() {
  const redis = fakeRedis(), who = {}, sent = [];
  setPushSender(async (sub, msg) => { sent.push({ to: sub.endpoint, ...msg }); return sub.endpoint.endsWith('gone') ? 410 : 201; });
  for (const n of ['Ana', 'Bia']) {
    who[n] = await signUp({ username: n, password: 'segredo1', email: `${n}@x.com` }, redis);
    assert.equal((await subscribe({ token: who[n].token, sub: { ...phone().sub, endpoint: `https://push.example.com/${n}` } }, redis)).ok, true);
  }
  return { redis, who, sent };
}
const NOW = new Date('2026-12-21T18:00:00Z');
const daily = (redis, who, n, score, now = NOW) => redis([['DEL', `rank:wait:${who[n].user.id}`]]).then(() =>
  submitScore({ level: 120, stars: 300, missions: 1, coins: 9, week: weekKey(now), weekWins: 1, token: who[n].token, daily: { day: dailyDay(now), score } }, redis, now));

test('whoever loses the top of the daily challenge gets a notification, at most once every half hour', async () => {
  const { redis, who, sent } = await setup();
  await daily(redis, who, 'Ana', 900);
  assert.equal(sent.length, 0);
  await daily(redis, who, 'Bia', 1000);
  const lead = sent.filter((m) => m.tag === 'lead');
  assert.equal(lead.length, 1);
  assert.equal(lead[0].to, 'https://push.example.com/Ana');
  assert.match(lead[0].body, /Bia/);
  await daily(redis, who, 'Ana', 1100);
  await daily(redis, who, 'Bia', 1200, new Date(NOW.getTime() + 60_000));
  assert.equal(sent.filter((m) => m.tag === 'lead' && m.to.endsWith('Ana')).length, 1, 'not again within half an hour');
  assert.equal(sent.filter((m) => m.tag === 'lead' && m.to.endsWith('Bia')).length, 1);
});

test('a prize waiting (the pot) sends a notification to whoever got it; a dead subscription is dropped', async () => {
  const { redis, who, sent } = await setup();
  await subscribe({ token: who.Bia.token, sub: { ...phone().sub, endpoint: 'https://push.example.com/gone' } }, redis);
  await redis([['INCRBY', `rank:s3:pot:${dailyDay(NOW)}`, '500']]);
  await daily(redis, who, 'Ana', 100);
  await daily(redis, who, 'Bia', 300);
  sent.length = 0;
  await settleDays(redis, new Date(NOW.getTime() + 86400000));
  const prize = sent.filter((m) => m.tag === 'prize');
  assert.deepEqual(prize.map((m) => m.to).sort(), ['https://push.example.com/Bia', 'https://push.example.com/gone']);
  const [left] = await redis([['HGETALL', `push:s3:${who.Bia.user.id}`]]);
  assert.deepEqual(left.filter((_, i) => i % 2 === 0), ['https://push.example.com/Bia'], 'the gone one was removed');
  await notify(redis, who.Ana.user.id, { title: 'x', body: 'y', tag: 'prize' });
  assert.equal(sent.at(-1).to, 'https://push.example.com/Ana');
});

test('whoever is passed on the general board (highest operation) gets a notification', async () => {
  const { redis, who, sent } = await setup();
  const op = (n, level, now) => redis([['DEL', `rank:wait:${who[n].user.id}`]]).then(() =>
    submitScore({ level, stars: 3, missions: 1, coins: 9, week: weekKey(now), weekWins: 0, token: who[n].token }, redis, now));
  await op('Ana', 120, NOW);
  await op('Bia', 100, NOW);
  assert.equal(sent.filter((m) => m.tag === 'rank').length, 0, 'being below is not being passed');
  await op('Bia', 120, new Date(NOW.getTime() + 3600_000));
  assert.equal(sent.filter((m) => m.tag === 'rank').length, 0, 'a tie is not a pass');
  await op('Bia', 121, new Date(NOW.getTime() + 7200_000));
  const r = sent.filter((m) => m.tag === 'rank');
  assert.equal(r.length, 1);
  assert.equal(r[0].to, 'https://push.example.com/Ana');
  assert.match(r[0].body, /Bia/);
  assert.match(r[0].body, /121/);
});

test('at 21h (Brasília) a reminder goes out once to whoever can still play the daily challenge, not to the leader', async () => {
  const { redis, who, sent } = await setup();
  const cai = await signUp({ username: 'Caio', password: 'segredo1', email: 'c@x.com' }, redis);
  await subscribe({ token: cai.token, sub: { ...phone().sub, endpoint: 'https://push.example.com/Caio' } }, redis);
  who.Caio = cai;
  await daily(redis, who, 'Ana', 900); await daily(redis, who, 'Bia', 500);
  // Caio has not played the challenge today (but has passed Operation 10).
  await redis([['DEL', `rank:wait:${cai.user.id}`]]);
  await submitScore({ level: 50, stars: 100, missions: 1, coins: 9, week: weekKey(NOW), weekWins: 1, token: cai.token }, redis, NOW);
  sent.length = 0;
  const early = new Date('2026-12-21T23:00:00Z'), late = new Date('2026-12-22T00:05:00Z'); // 20h and 21h05 in Brasília, still the 21st
  await remindDaily(redis, early);
  assert.equal(sent.length, 0, 'not before 21h');
  await remindDaily(redis, late);
  const r = sent.filter((m) => m.tag === 'remind');
  assert.deepEqual(r.map((m) => m.to.split('/').pop()).sort(), ['Bia', 'Caio']);
  assert.match(r.find((m) => m.to.endsWith('Bia')).body, /2º/);
  sent.length = 0;
  await remindDaily(redis, new Date('2026-12-22T00:40:00Z'));
  assert.equal(sent.length, 0, 'once a day');
});
