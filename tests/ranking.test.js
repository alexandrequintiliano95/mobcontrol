import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOARDS, cleanName, checkScore, submitScore, readBoard } from '../api/_rank.js';
import { weekKey } from '../src/week.js';
import { fakeRedis } from './helpers/redis.js';
import { signUp } from '../api/_account.js';

const NOW = new Date(2026, 11, 10, 15);
const ID = '7d0f5c1e-2a3b-4c5d-8e9f-0a1b2c3d4e5f';
const ANA = { id: ID, name: 'Ana' };
const score = (o = {}) => ({ level: 120, stars: 250, missions: 12, coins: 9000, week: weekKey(NOW), weekWins: 7, ...o });

test('there are six boards: general, weekly, missions, stars, coins and merit', () => {
  assert.deepEqual(Object.keys(BOARDS), ['level', 'week', 'missions', 'stars', 'coins', 'merit']);
});
test('nicknames are trimmed and only plain characters are kept', () => {
  assert.equal(cleanName('  Zé_Matador 99!!<b> '), 'Zé_Matador 99b');
  assert.equal(cleanName('a'), null, 'too short');
  assert.equal(cleanName('x'.repeat(40)).length, 20);
});
test('impossible scores are refused', () => {
  assert.ok(checkScore(score(), NOW, ANA));
  assert.equal(checkScore(score(), NOW, null), null, 'no account, no score');
  assert.equal(checkScore(score({ id: 'someone-else', name: 'Fake' }), NOW, ANA).id, ID, 'id and name come from the account');
  assert.equal(checkScore(score({ level: 1e6 }), NOW, ANA), null);
  // More stars than the operation allows (a save set back to an earlier operation keeps its stars): cut down, not refused,
  // or the rest of the score (the daily challenge included) would be lost.
  assert.equal(checkScore(score({ stars: 3 * 120 + 1 }), NOW, ANA).stars, 3 * 120);
  assert.equal(checkScore(score({ coins: -5 }), NOW, ANA), null);
  assert.equal(checkScore(score({ weekWins: 1.5 }), NOW, ANA), null);
  assert.equal(checkScore(score({ week: '2020-W01' }), NOW, ANA).weekWins, 0, 'wins of another week do not count');
});
test('only a signed-in player can send a score', async () => {
  assert.equal((await submitScore(score({ token: 'nope-nope-nope-nope-nope' }), fakeRedis(), NOW)).status, 401);
});
test('a submitted score shows up on every board, and only ever goes up', async () => {
  const redis = fakeRedis();
  const ana = await signUp({ username: 'Ana', password: 'segredo1', email: 'teste@exemplo.com' }, redis), bia = await signUp({ username: 'Bia', password: 'segredo2', email: 'teste@exemplo.com' }, redis);
  const me = ana.user.id;
  assert.equal((await submitScore(score({ token: ana.token }), redis, NOW)).ok, true);
  await submitScore(score({ token: bia.token, level: 80, stars: 200, coins: 20000 }), redis, NOW);
  for (const k of [...redis.kv.keys()]) if (k.startsWith('rank:wait')) redis.kv.delete(k);
  await submitScore(score({ token: ana.token, level: 50 }), redis, NOW);
  const top = await readBoard('level', me, redis, NOW);
  assert.deepEqual(top.rows, [{ rank: 1, name: 'Ana', score: 120, me: true, merit: 0, gold: false, medals: 0, titles: 0, passes: 0, skin: 'blue', crown: false, phoenix: false, storm: false }, { rank: 2, name: 'Bia', score: 80, me: false, merit: 0, gold: false, medals: 0, titles: 0, passes: 0, skin: 'blue', crown: false, phoenix: false, storm: false }]);
  assert.deepEqual(top.mine, { rank: 1, score: 120 });
  const coins = await readBoard('coins', me, redis, NOW);
  assert.equal(coins.rows[0].name, 'Bia');
  assert.deepEqual(coins.mine, { rank: 2, score: 9000 });
  assert.equal((await readBoard('week', me, redis, NOW)).rows[0].score, 7);
});
test('a player can only send a score every few seconds', async () => {
  const redis = fakeRedis();
  const { token } = await signUp({ username: 'Ana', password: 'segredo1', email: 'teste@exemplo.com' }, redis);
  assert.equal((await submitScore(score({ token }), redis, NOW)).ok, true);
  assert.equal((await submitScore(score({ token }), redis, NOW)).status, 429);
});
test('an unknown board is refused', async () => {
  assert.equal((await readBoard('laser', ID, fakeRedis(), NOW)).status, 400);
});
test('the weekly board starts over every week', () => {
  const noon = (m, d) => new Date(Date.UTC(2026, m, d, 15));
  assert.equal(weekKey(noon(11, 7)), weekKey(noon(11, 13)));
  assert.notEqual(weekKey(noon(11, 13)), weekKey(noon(11, 14)));
  assert.equal(weekKey(noon(0, 1)), '2026-W01');
});
test('the database keys are found whatever prefix the Vercel integration used', async () => {
  const { findRedisEnv } = await import('../api/_rank.js');
  assert.deepEqual(findRedisEnv({ KV_REST_API_URL: 'u', KV_REST_API_TOKEN: 't' }), { url: 'u', token: 't' });
  assert.deepEqual(findRedisEnv({ STORAGE_KV_REST_API_URL: 'u2', STORAGE_KV_REST_API_TOKEN: 't2', STORAGE_URL: 'redis://x' }), { url: 'u2', token: 't2' });
  assert.deepEqual(findRedisEnv({ UPSTASH_REDIS_REST_URL: 'u3', UPSTASH_REDIS_REST_TOKEN: 't3' }), { url: 'u3', token: 't3' });
  assert.equal(findRedisEnv({ REDIS_URL: 'redis://x' }), null);
});
test('each season has its own boards', async () => {
  const { SEASON } = await import('../src/config.js');
  const redis = fakeRedis();
  const { token, user } = await signUp({ username: 'Ana', password: 'segredo1', email: 'teste@exemplo.com' }, redis);
  await submitScore(score({ token }), redis, NOW);
  const zkeys = (await redis([['ZREVRANGE', `rank:s${SEASON}:level`, '0', '9', 'WITHSCORES']]))[0];
  assert.deepEqual(zkeys, [user.id, '120']);
});

test('merit has its own board, and every row carries the player merit and golden name', async () => {
  const redis = fakeRedis();
  const ana = await signUp({ username: 'Ana', password: 'segredo1', email: 'teste@exemplo.com' }, redis), bia = await signUp({ username: 'Bia', password: 'segredo2', email: 'teste@exemplo.com' }, redis);
  await submitScore(score({ token: ana.token, merit: 16, gold: true }), redis, NOW);
  await submitScore(score({ token: bia.token, level: 80, stars: 200 }), redis, NOW);
  const merit = await readBoard('merit', ana.user.id, redis, NOW);
  assert.deepEqual(merit.rows.map((r) => [r.name, r.score, r.gold]), [['Ana', 16, true], ['Bia', 0, false]]);
  const level = await readBoard('level', ana.user.id, redis, NOW);
  assert.equal(level.rows.find((r) => r.name === 'Ana').merit, 16);
});
test('scores from before the merit board still count, with no merit', () => {
  const s = checkScore(score(), NOW, ANA);
  assert.equal(s.merit, 0);
  assert.equal(s.gold, false);
  assert.equal(checkScore(score({ merit: -1 }), NOW, ANA), null);
});

test('every row carries the player medal count (achievements); old scores have none, impossible counts are refused', async () => {
  assert.equal(checkScore(score(), NOW, ANA).medals, 0);
  assert.equal(checkScore(score({ medals: 999 }), NOW, ANA), null);
  const redis = fakeRedis();
  const ana = await signUp({ username: 'Ana', password: 'segredo1', email: 'teste@exemplo.com' }, redis);
  await submitScore(score({ token: ana.token, medals: 7 }), redis, NOW);
  const level = await readBoard('level', ana.user.id, redis, NOW);
  assert.equal(level.rows[0].medals, 7);
});

test('the general board only rises as fast as operations can be played since the last score (offline play is fine)', async () => {
  const { PACE } = await import('../api/_rank.js');
  const redis = fakeRedis();
  const { token, user } = await signUp({ username: 'Ana', password: 'segredo1', email: 'a@x.com' }, redis);
  const at = (ms) => new Date(NOW.getTime() + ms);
  const level = async () => (await readBoard('level', user.id, redis, NOW)).rows.find((r) => r.me).score;
  const send = async (o, ms) => { await redis([['DEL', `rank:wait:${user.id}`]]); return submitScore(score({ token, ...o }), redis, at(ms)); };
  await send({ level: 10, stars: 20 }, 0);
  assert.equal(await level(), 10);
  // A minute later, operation 500 from the console: only what fits in a minute counts.
  await send({ level: 500, stars: 1500 }, 60_000);
  assert.equal(await level(), 10 + Math.floor(60 / PACE.opSeconds) + PACE.slack);
  // Hours of offline play later, operation 150: all of it counts.
  await send({ level: 150, stars: 400 }, 4 * 3600_000);
  assert.equal(await level(), 150);
});

test('the daily challenge board: best points of the day (Brasília day), at most DAILY.maxScore', async () => {
  const { DAILY } = await import('../src/config.js');
  const { dailyDay } = await import('../src/progress.js');
  const redis = fakeRedis();
  const { token, user } = await signUp({ username: 'Ana', password: 'segredo1', email: 'a@x.com' }, redis);
  const today = dailyDay(NOW);
  const send = async (daily) => { await redis([['DEL', `rank:wait:${user.id}`]]); return submitScore(score({ token, daily }), redis, NOW); };
  await send({ day: today, score: 90 });
  await send({ day: today, score: 70 });
  let board = await readBoard('daily', user.id, redis, NOW, today);
  assert.equal(board.rows[0].score, 90, 'keeps the best');
  await send({ day: today, score: DAILY.maxScore + 1 });
  await send({ day: '2026-01-01', score: 200 });
  board = await readBoard('daily', user.id, redis, NOW, today);
  assert.equal(board.rows[0].score, 90, 'impossible scores and other days are ignored');
  assert.equal((await readBoard('daily', user.id, redis, NOW, '2026-01-01')).rows.length, 0);
});

test('the daily pot: every win adds its pot share (at most one every 30 s per player); the day after, the 1st gets it all', async () => {
  const { dailyDay, dailyFor, winCoins } = await import('../src/progress.js');
  const { claimPot } = await import('../api/_rank.js');
  const redis = fakeRedis();
  const ana = await signUp({ username: 'Ana', password: 'segredo1', email: 'a@x.com' }, redis);
  const bia = await signUp({ username: 'Bia', password: 'segredo2', email: 'b@x.com' }, redis);
  const day = dailyDay(NOW), op = dailyFor(day).op;
  const at = (ms) => new Date(NOW.getTime() + ms);
  const send = async (who, o, ms) => { await redis([['DEL', `rank:wait:${who.user.id}`]]); return submitScore(score({ token: who.token, ...o }), redis, at(ms)); };
  await send(ana, { daily: { day, score: 120 }, dailyWin: { day, stars: 3 } }, 0);
  await send(ana, { daily: { day, score: 120 }, dailyWin: { day, stars: 3 } }, 5000); // too soon: not added
  await send(bia, { daily: { day, score: 80 }, dailyWin: { day, stars: 2 } }, 0);
  await redis([['DEL', `rank:s3:potwait:${ana.user.id}`]]); // (the fake Redis does not expire keys: 30 s went by)
  await send(ana, { daily: { day, score: 130 }, dailyWin: { day, stars: 1 } }, 40000);
  const { dailyPot } = await import('../src/progress.js');
  const pot = dailyPot(op, 3) + dailyPot(op, 2) + dailyPot(op, 1);
  assert.equal((await readBoard('daily', ana.user.id, redis, NOW, day)).pot, pot);
  // The day after, the pot waits as a prize for the 1st only (see prizes.test.js); the old request pays nothing itself.
  const { listPrizes } = await import('../api/_rank.js');
  const tomorrow = at(26 * 3600_000);
  assert.equal((await claimPot({ token: ana.token, day }, redis, tomorrow)).coins, 0);
  assert.deepEqual((await listPrizes({ token: bia.token }, redis, tomorrow)).prizes, [], 'only the 1st');
  assert.equal((await listPrizes({ token: ana.token }, redis, tomorrow)).prizes[0].coins, pot);
  // Results for a day that is over no longer count.
  await send(bia, { daily: { day, score: 299 } }, 26 * 3600_000);
  assert.equal((await readBoard('daily', ana.user.id, redis, tomorrow, day)).rows[0].name, 'Ana');
});

test('daily ties: whoever reached the number first that day stays ahead (shown as whole soldiers)', async () => {
  const { dailyDay } = await import('../src/progress.js');
  const redis = fakeRedis();
  const ana = await signUp({ username: 'Ana', password: 'segredo1', email: 'a@x.com' }, redis);
  const bia = await signUp({ username: 'Bia', password: 'segredo2', email: 'b@x.com' }, redis);
  const day = dailyDay(NOW);
  const send = async (who, sc, ms) => { await redis([['DEL', `rank:wait:${who.user.id}`]]); return submitScore(score({ token: who.token, daily: { day, score: sc } }), redis, new Date(NOW.getTime() + ms)); };
  await send(bia, 184, 1000);
  await send(ana, 184, 60_000);
  await send(bia, 184, 120_000); // the same number again later does not lose the early time
  const board = await readBoard('daily', ana.user.id, redis, NOW, day);
  assert.deepEqual(board.rows.map((r) => [r.name, r.score]), [['Bia', 184], ['Ana', 184]]);
  assert.equal(board.mine.score, 184);
});

test('player log: each day keeps, per account, the first and last time it played, operations passed and runs', async () => {
  const { playerLog } = await import('../api/_rank.js');
  const { dailyDay } = await import('../src/progress.js');
  const redis = fakeRedis();
  const { token, user } = await signUp({ username: 'Ana', password: 'segredo1', email: 'a@x.com' }, redis);
  const send = async (level, played, ms) => { await redis([['DEL', `rank:wait:${user.id}`]]); return submitScore(score({ token, level, stars: 0, played }), redis, new Date(NOW.getTime() + ms)); };
  await send(40, 100, 0);
  await send(41, 101, 60_000);
  await send(43, 104, 180_000);
  const day = dailyDay(NOW);
  const [row] = await playerLog(day, redis);
  assert.equal(row.name, 'Ana');
  assert.equal(row.from, 40);
  assert.equal(row.to, 43);
  assert.equal(row.runs, 5, 'the run that sent the first score counts too');
  assert.equal(row.last - row.first, 180_000);
});

test('player log: opening the game counts too, even without playing', async () => {
  const { playerLog } = await import('../api/_rank.js');
  const { getSave } = await import('../api/_account.js');
  const { dailyDay } = await import('../src/progress.js');
  const redis = fakeRedis();
  const { token, user } = await signUp({ username: 'Bia', password: 'segredo1', email: 'b@x.com' }, redis);
  await getSave(token, redis, NOW);
  await getSave(token, redis, new Date(NOW.getTime() + 60_000));
  let [row] = await playerLog(dailyDay(NOW), redis);
  assert.equal(row.name, 'Bia');
  assert.equal(row.opens, 2);
  assert.equal(row.from, null, 'opened but did not play');
  await redis([['DEL', `rank:wait:${user.id}`]]);
  await submitScore(score({ token, level: 12, stars: 0, played: 5 }), redis, new Date(NOW.getTime() + 120_000));
  [row] = await playerLog(dailyDay(NOW), redis);
  assert.equal(row.from, 12);
  assert.equal(row.opens, 2);
  assert.equal(row.last - row.first, 120_000);
});

test('player log: it keeps the time played that day (from the save total), and an older save sent later never lowers the day', async () => {
  const { playerLog } = await import('../api/_rank.js');
  const { dailyDay } = await import('../src/progress.js');
  const redis = fakeRedis();
  const { token, user } = await signUp({ username: 'Cris', password: 'segredo1', email: 'c@x.com' }, redis);
  const send = async (level, played, seconds, ms) => { await redis([['DEL', `rank:wait:${user.id}`]]); return submitScore(score({ token, level, stars: 0, played, seconds }), redis, new Date(NOW.getTime() + ms)); };
  await send(40, 100, 6000, 0); // 100 runs, 6000 s: the run that sent it counts as an average one (60 s)
  await send(42, 103, 6200, 60_000);
  await send(43, 101, 6100, 120_000); // another phone with an older save
  const [row] = await playerLog(dailyDay(NOW), redis);
  assert.equal(row.runs, 4);
  assert.equal(row.seconds, 260);
  assert.equal(row.to, 43);
});

test("the owner's two accounts stayed at 1000 points at most in the daily challenge until 2026-12-22, nobody else did", async () => {
  const { DAILY_CAP, dailyScoreFor } = await import('../api/_rank.js');
  assert.equal(DAILY_CAP.ids.length, 2);
  for (const id of DAILY_CAP.ids) {
    assert.equal(dailyScoreFor(id, '2026-12-22', 2985), 1000);
    assert.equal(dailyScoreFor(id, '2026-12-22', 640), 640);
    assert.equal(dailyScoreFor(id, '2026-12-23', 2985), 2985, 'ended on 2026-12-23 (the owner asked)');
  }
  assert.equal(dailyScoreFor(ID, '2026-12-22', 2985), 2985);
});

test('whoever is overtaken at the top of the daily challenge is told once, unless they are back in front', async () => {
  const { lostLead } = await import('../api/_rank.js');
  const { dailyDay } = await import('../src/progress.js');
  const redis = fakeRedis(), day = dailyDay(NOW), who = {};
  for (const n of ['Ana', 'Bia', 'Caio']) who[n] = await signUp({ username: n, password: 'segredo1', email: `${n}@x.com` }, redis);
  const send = async (n, sc) => { await redis([['DEL', `rank:wait:${who[n].user.id}`]]); return submitScore(score({ token: who[n].token, daily: { day, score: sc } }), redis, NOW); };
  const ask = async (n, seen) => (await lostLead({ token: who[n].token, seen }, redis, NOW)).lost;
  await send('Caio', 100); await send('Ana', 500);
  await send('Bia', 300); // not in front: nobody lost anything to her
  await send('Ana', 500); // the same again
  assert.equal(await ask('Ana'), null);
  assert.equal(await ask('Bia'), null, 'never led');
  await send('Bia', 620);
  const lost = await ask('Ana');
  assert.deepEqual([lost.leader, lost.score, lost.mine, lost.rank, lost.day], ['Bia', 620, 500, 2, day]);
  assert.ok(await ask('Ana'), 'asked again before it was seen: still there');
  assert.equal(await ask('Ana', lost.at), null, 'seen');
  assert.equal(await ask('Ana'), null);
  await send('Ana', 700);
  assert.equal(await ask('Ana'), null);
  assert.equal((await ask('Bia')).leader, 'Ana');
  await send('Bia', 900);
  assert.equal(await ask('Bia'), null, 'back in front');
  assert.equal((await lostLead({ token: 'nope-nope-nope-nope-nope' }, redis, NOW)).status, 401);
});

test('a hidden account (the owner\'s test account) is never on any board, adds nothing to the pot and is not logged', async () => {
  const { HIDDEN_ACCOUNTS } = await import('../src/config.js');
  const { signUp, sendFeedback, readFeedback } = await import('../api/_account.js');
  const { addDailyWin } = await import('../api/_rank.js');
  const { dailyDay } = await import('../src/progress.js');
  const redis = fakeRedis();
  const t = await signUp({ username: 'teste', password: 'segredo1', email: 't@x.com' }, redis);
  const ana = await signUp({ username: 'Ana', password: 'segredo1', email: 'a@x.com' }, redis);
  // Make the new account the hidden one, keeping its session.
  const hiddenId = HIDDEN_ACCOUNTS[0];
  await redis([['HSET', 'account:teste', 'id', hiddenId], ['HSET', 'account:names', hiddenId, 'teste']]);
  const [raw] = await redis([['GET', `session:${t.token}`]]);
  if (raw) await redis([['SET', `session:${t.token}`, raw.replace(t.user.id, hiddenId)]]);
  const now = new Date('2026-12-28T15:00:00Z');
  const s = await submitScore({ token: t.token, level: 300, stars: 10, missions: 1, coins: 9, week: weekKey(now), weekWins: 3, daily: { day: dailyDay(now), score: 5000 } }, redis, now);
  assert.equal(s.status, 200);
  await submitScore({ token: ana.token, level: 20, stars: 10, missions: 1, coins: 9, week: weekKey(now), weekWins: 1 }, redis, now);
  for (const b of ['level', 'week']) assert.deepEqual((await readBoard(b, ana.user.id, redis, now)).rows.map((r) => r.name), ['Ana']);
  assert.equal((await readBoard('daily', ana.user.id, redis, now, dailyDay(now))).rows.length, 0);
  assert.equal((await addDailyWin({ token: t.token, day: dailyDay(now), stars: 3 }, redis, now)).added, 0);
  await sendFeedback({ token: t.token, survey: 'x', choice: 'ok', text: '', level: 300, wins: 1 }, redis, now);
  assert.equal((await readFeedback('x', redis)).length, 0);
  const [log] = await redis([['HGET', `log:s3:${dailyDay(now)}`, hiddenId]]);
  assert.equal(log, null);
});

test('an account off the boards (the owner\'s Charmander) is on no ranking nor the pot, but still in the player log', async () => {
  const { OFF_RANKING } = await import('../src/config.js');
  const { signUp } = await import('../api/_account.js');
  const { addDailyWin } = await import('../api/_rank.js');
  const { dailyDay } = await import('../src/progress.js');
  const redis = fakeRedis();
  const c = await signUp({ username: 'Charmander', password: 'segredo1', email: 'c@x.com' }, redis);
  const ana = await signUp({ username: 'Ana', password: 'segredo1', email: 'a@x.com' }, redis);
  const offId = OFF_RANKING[0];
  await redis([['HSET', 'account:charmander', 'id', offId], ['HSET', 'account:names', offId, 'Charmander']]);
  const [raw] = await redis([['GET', `session:${c.token}`]]);
  if (raw) await redis([['SET', `session:${c.token}`, raw.replace(c.user.id, offId)]]);
  const now = new Date('2026-12-28T15:00:00Z');
  assert.equal((await submitScore({ token: c.token, level: 200, stars: 10, missions: 1, coins: 9, week: weekKey(now), weekWins: 3, daily: { day: dailyDay(now), score: 5000 } }, redis, now)).status, 200);
  await submitScore({ token: ana.token, level: 20, stars: 10, missions: 1, coins: 9, week: weekKey(now), weekWins: 1 }, redis, now);
  for (const b of ['level', 'week', 'merit']) assert.deepEqual((await readBoard(b, ana.user.id, redis, now)).rows.map((r) => r.name), ['Ana']);
  assert.equal((await readBoard('daily', ana.user.id, redis, now, dailyDay(now))).rows.length, 0);
  assert.equal((await addDailyWin({ token: c.token, day: dailyDay(now), stars: 3 }, redis, now)).added, 0);
  const [log] = await redis([['HGET', `log:s3:${dailyDay(now)}`, offId]]);
  assert.ok(log, 'still in the owner\'s player log');
});

test('the uniform a player wears goes with the score and comes back on the boards (for their portrait on the map)', async () => {
  const redis = fakeRedis();
  const ana = await signUp({ username: 'Ana', password: 'segredo1', email: 'teste@exemplo.com' }, redis);
  const bia = await signUp({ username: 'Bia', password: 'segredo2', email: 'teste@exemplo.com' }, redis);
  const cid = await signUp({ username: 'Cid', password: 'segredo3', email: 'teste@exemplo.com' }, redis);
  await submitScore(score({ token: ana.token, skin: 'red' }), redis, NOW);
  await submitScore(score({ token: bia.token, skin: '<script>' }), redis, NOW);
  await submitScore(score({ token: cid.token, gold: true }), redis, NOW);
  const { rows } = await readBoard('level', ana.user.id, redis, NOW);
  const by = Object.fromEntries(rows.map((r) => [r.name, r.skin]));
  assert.deepEqual(by, { Ana: 'red', Bia: 'blue', Cid: 'gold' });
  assert.equal(checkScore(score({ skin: 'phoenix' }), NOW, ANA).skin, 'phoenix');
});
