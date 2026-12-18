import { test } from 'node:test';
import assert from 'node:assert/strict';
import { submitScore, readBoard, settleDays, listPrizes, ackPrizes, addDailyWin, claimPot } from '../api/_rank.js';
import { weekKey } from '../src/week.js';
import { dailyDay, dailyFor, dailyPot, applyPrizes } from '../src/progress.js';
import { normalizeSave, mergePrizes, saveData } from '../src/storage.js';
import { fakeRedis } from './helpers/redis.js';
import { signUp } from '../api/_account.js';

const NOW = new Date(2026, 11, 10, 15);
const DAY_MS = 86400000;
// The pots only (a week that ends in between also pays its championship).
const isPot = (p) => p.kind === 'pot';
const at = (ms) => new Date(NOW.getTime() + ms);
const score = (o = {}) => ({ level: 120, stars: 250, missions: 12, coins: 9000, week: weekKey(NOW), weekWins: 7, ...o });

async function setup() {
  const redis = fakeRedis();
  const ana = await signUp({ username: 'Ana', password: 'segredo1', email: 'a@x.com' }, redis);
  const bia = await signUp({ username: 'Bia', password: 'segredo2', email: 'b@x.com' }, redis);
  const send = async (who, o, ms) => { await redis([['DEL', `rank:wait:${who.user.id}`]]); return submitScore(score({ token: who.token, ...o }), redis, at(ms)); };
  return { redis, ana, bia, send };
}

test('a daily win adds to the pot on its own request, not held back by the 5 s score limit, and says so', async () => {
  const { redis, ana } = await setup();
  const day = dailyDay(NOW), op = dailyFor(day).op;
  // A score was just sent (the 5 s gate is closed): the pot still takes the win.
  await submitScore(score({ token: ana.token }), redis, NOW);
  const r = await addDailyWin({ token: ana.token, day, stars: 3 }, redis, at(1000));
  assert.equal(r.ok, true);
  assert.equal(r.added, dailyPot(op, 3));
  assert.equal(r.pot, dailyPot(op, 3));
  // Too soon after (30 s per player): accepted as an answer, but nothing added, so the game does not retry it.
  const again = await addDailyWin({ token: ana.token, day, stars: 3 }, redis, at(5000));
  assert.equal(again.ok, true); assert.equal(again.added, 0);
  // A day that is over: refused (the game stops retrying it).
  const late = await addDailyWin({ token: ana.token, day, stars: 3 }, redis, at(DAY_MS * 2));
  assert.equal(late.ok, true); assert.equal(late.added, 0); assert.equal(late.closed, true);
  assert.equal((await addDailyWin({ token: 'nope', day, stars: 3 }, redis, NOW)).status, 401);
});

test('the pot of a day that is over waits for its winner however many days later, and is paid once', async () => {
  const { redis, ana, bia, send } = await setup();
  const day = dailyDay(NOW);
  await send(ana, { daily: { day, score: 130 } }, 0);
  await send(bia, { daily: { day, score: 80 } }, 0);
  await addDailyWin({ token: ana.token, day, stars: 3 }, redis, NOW);
  await redis([['DEL', `rank:s3:potwait:${bia.user.id}`]]);
  await addDailyWin({ token: bia.token, day, stars: 2 }, redis, NOW);
  const pot = (await readBoard('daily', ana.user.id, redis, NOW, day)).pot;
  assert.ok(pot > 0);
  // While the day is on, there is no prize.
  assert.deepEqual((await listPrizes({ token: ana.token }, redis, at(1000))).prizes.filter(isPot), []);
  // Three days later (nobody opened the game in between): the prize is there for Ana, not for Bia.
  const later = at(3 * DAY_MS);
  const mine = await listPrizes({ token: ana.token }, redis, later);
  assert.deepEqual(mine.prizes.filter(isPot), [{ id: `pot:${day}`, kind: 'pot', day, coins: pot }]);
  assert.deepEqual((await listPrizes({ token: bia.token }, redis, later)).prizes.filter(isPot), []);
  // Asking again (another device, a lost answer) gives the same prize until the game says it got it.
  assert.equal((await listPrizes({ token: ana.token }, redis, later)).prizes.filter(isPot).length, 1);
  await ackPrizes({ token: ana.token, ids: [`pot:${day}`] }, redis, later);
  assert.deepEqual((await listPrizes({ token: ana.token }, redis, later)).prizes.filter(isPot), []);
  // Settling again never makes the prize again.
  await settleDays(redis, at(4 * DAY_MS));
  assert.deepEqual((await listPrizes({ token: ana.token }, redis, at(4 * DAY_MS))).prizes.filter(isPot), []);
});

test('a pot already paid the old way is not paid again, and the old request pays nothing now', async () => {
  const { redis, ana, send } = await setup();
  const day = dailyDay(NOW);
  await send(ana, { daily: { day, score: 130 } }, 0);
  await addDailyWin({ token: ana.token, day, stars: 3 }, redis, NOW);
  await redis([['SET', `rank:s3:potpaid:${day}`, ana.user.id]]);
  assert.deepEqual((await listPrizes({ token: ana.token }, redis, at(DAY_MS))).prizes, []);
  assert.equal((await claimPot({ token: ana.token, day }, redis, at(DAY_MS))).coins, 0);
});

test('the daily board and pot are kept long enough for the history (40 days)', async () => {
  const { redis, ana, send } = await setup();
  const seen = [];
  const spy = async (cmds) => { seen.push(...cmds); return redis(cmds); };
  const day = dailyDay(NOW);
  await redis([['DEL', `rank:wait:${ana.user.id}`]]);
  await submitScore(score({ token: ana.token, daily: { day, score: 10 } }), spy, NOW);
  await addDailyWin({ token: ana.token, day, stars: 1 }, spy, NOW);
  const ttl = (key) => seen.find((c) => c[0] === 'EXPIRE' && c[1] === key)?.[2];
  assert.equal(ttl(`rank:s3:daily:${day}`), String(40 * DAY_MS / 1000));
  assert.equal(ttl(`rank:s3:pot:${day}`), String(40 * DAY_MS / 1000));
  void send;
});

test('the game adds each prize once, by its id, and keeps which ones it got in the save', () => {
  const save = normalizeSave({ season: 3, level: 50, coins: 100 });
  assert.deepEqual(save.prizes, {});
  const prizes = [{ id: 'pot:2026-12-10', kind: 'pot', day: '2026-12-10', coins: 500 }];
  assert.equal(applyPrizes(save, prizes), 500);
  assert.equal(save.coins, 600);
  assert.equal(applyPrizes(save, prizes), 0, 'the same prize again pays nothing');
  assert.equal(save.coins, 600);
  assert.deepEqual(normalizeSave(saveData(save)).prizes, { 'pot:2026-12-10': 500 });
  assert.deepEqual(normalizeSave({ season: 3, prizes: { x: -5, y: 'a', 'pot:1': 7 } }).prizes, { 'pot:1': 7 });
});

test('when another device\'s save wins, prizes that only the losing save got are carried over', () => {
  const winner = normalizeSave({ season: 3, level: 60, coins: 1000, prizes: { 'pot:a': 300 } });
  const loser = normalizeSave({ season: 3, level: 55, coins: 9999, prizes: { 'pot:a': 300, 'pot:b': 200 } });
  mergePrizes(winner, loser);
  assert.equal(winner.coins, 1200);
  assert.deepEqual(winner.prizes, { 'pot:a': 300, 'pot:b': 200 });
  mergePrizes(winner, loser);
  assert.equal(winner.coins, 1200, 'only once');
});

test('a pending daily win is kept in the save until the server answers', () => {
  const save = normalizeSave({ season: 3, potPending: { day: '2026-12-10', stars: 2 } });
  assert.deepEqual(save.potPending, { day: '2026-12-10', stars: 2 });
  assert.equal(normalizeSave({ season: 3, potPending: { day: 'x', stars: 9 } }).potPending, null);
});
