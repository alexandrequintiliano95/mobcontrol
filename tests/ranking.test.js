import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOARDS, cleanName, checkScore, submitScore, readBoard } from '../api/_rank.js';
import { weekKey } from '../src/week.js';

// A tiny in-memory stand-in for the Redis commands the ranking uses.
function fakeRedis() {
  const z = new Map(), h = new Map(), kv = new Map();
  const zset = (k) => (z.has(k) ? z.get(k) : (z.set(k, new Map()), z.get(k)));
  const sorted = (k) => [...zset(k).entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const run = ([cmd, ...a]) => {
    switch (cmd) {
      case 'ZADD': { const [k, gt, score, m] = a; const s = zset(k); if (gt !== 'GT') throw new Error('GT'); if (!s.has(m) || Number(score) > s.get(m)) s.set(m, Number(score)); return 1; }
      case 'ZREVRANGE': return sorted(a[0]).slice(Number(a[1]), Number(a[2]) + 1).flatMap(([m, s]) => [m, String(s)]);
      case 'ZREVRANK': { const i = sorted(a[0]).findIndex(([m]) => m === a[1]); return i < 0 ? null : i; }
      case 'ZSCORE': { const v = zset(a[0]).get(a[1]); return v === undefined ? null : String(v); }
      case 'HSET': { const k = a[0]; if (!h.has(k)) h.set(k, new Map()); h.get(k).set(a[1], a[2]); return 1; }
      case 'HMGET': return a.slice(1).map((f) => h.get(a[0])?.get(f) ?? null);
      case 'SET': { const [k, v, nx] = a; if (nx === 'NX' && kv.has(k)) return null; kv.set(k, v); return 'OK'; }
      case 'EXPIRE': return 1;
      default: throw new Error(cmd);
    }
  };
  return Object.assign(async (cmds) => cmds.map(run), { kv });
}

const NOW = new Date(2026, 11, 10, 15);
const ID = '7d0f5c1e-2a3b-4c5d-8e9f-0a1b2c3d4e5f';
const score = (o = {}) => ({ id: ID, name: 'Ana', level: 120, stars: 250, missions: 12, coins: 9000, week: weekKey(NOW), weekWins: 7, ...o });

test('there are five boards: general, weekly, missions, stars and coins', () => {
  assert.deepEqual(Object.keys(BOARDS), ['level', 'week', 'missions', 'stars', 'coins']);
});
test('nicknames are trimmed and only plain characters are kept', () => {
  assert.equal(cleanName('  Zé_Matador 99!!<b> '), 'Zé_Matador 99b');
  assert.equal(cleanName('a'), null, 'too short');
  assert.equal(cleanName('x'.repeat(40)).length, 16);
});
test('impossible scores are refused', () => {
  assert.ok(checkScore(score(), NOW));
  assert.equal(checkScore(score({ id: 'nope' }), NOW), null);
  assert.equal(checkScore(score({ level: 1e6 }), NOW), null);
  assert.equal(checkScore(score({ stars: 3 * 120 + 1 }), NOW), null, 'more stars than operations allow');
  assert.equal(checkScore(score({ coins: -5 }), NOW), null);
  assert.equal(checkScore(score({ weekWins: 1.5 }), NOW), null);
  assert.equal(checkScore(score({ name: '' }), NOW), null);
  assert.equal(checkScore(score({ week: '2020-W01' }), NOW).weekWins, 0, 'wins of another week do not count');
});
test('a submitted score shows up on every board, and only ever goes up', async () => {
  const redis = fakeRedis();
  assert.equal((await submitScore(score(), redis, NOW)).ok, true);
  redis.kv.clear();
  await submitScore(score({ id: '11111111-2a3b-4c5d-8e9f-0a1b2c3d4e5f', name: 'Bia', level: 80, stars: 200, coins: 20000 }), redis, NOW);
  redis.kv.clear();
  await submitScore(score({ level: 50 }), redis, NOW);
  const top = await readBoard('level', ID, redis, NOW);
  assert.deepEqual(top.rows, [{ rank: 1, name: 'Ana', score: 120, me: true }, { rank: 2, name: 'Bia', score: 80, me: false }]);
  assert.deepEqual(top.mine, { rank: 1, score: 120 });
  const coins = await readBoard('coins', ID, redis, NOW);
  assert.equal(coins.rows[0].name, 'Bia');
  assert.deepEqual(coins.mine, { rank: 2, score: 9000 });
  assert.equal((await readBoard('week', ID, redis, NOW)).rows[0].score, 7);
});
test('a player can only send a score every few seconds', async () => {
  const redis = fakeRedis();
  assert.equal((await submitScore(score(), redis, NOW)).ok, true);
  assert.equal((await submitScore(score(), redis, NOW)).status, 429);
});
test('an unknown board is refused', async () => {
  assert.equal((await readBoard('laser', ID, fakeRedis(), NOW)).status, 400);
});
test('the weekly board starts over every week', () => {
  assert.equal(weekKey(new Date(2026, 11, 7)), weekKey(new Date(2026, 11, 13)));
  assert.notEqual(weekKey(new Date(2026, 11, 13)), weekKey(new Date(2026, 11, 14)));
  assert.equal(weekKey(new Date(2026, 0, 1)), '2026-W01');
});
