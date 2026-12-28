import { test } from 'node:test';
import assert from 'node:assert/strict';
import { submitScore, readBoard, listPrizes, ackPrizes, dailyHistory, readChamp, settleDays } from '../api/_rank.js';
import { weekKey } from '../src/week.js';
import { dailyDay, dailyFor, dailyPot } from '../src/progress.js';
import { champPrize } from '../src/champ.js';
import { CHAMP } from '../src/config.js';
import { fakeRedis } from './helpers/redis.js';
import { signUp } from '../api/_account.js';

// Monday 2026-12-21, 15:00 in Brasília.
const MON = new Date('2026-12-21T18:00:00Z');
const DAY_MS = 86400000;
const on = (k, h = 0) => new Date(MON.getTime() + k * DAY_MS + h * 3600_000);

async function setup() {
  const redis = fakeRedis();
  const who = {};
  for (const [name, pw] of [['Ana', 'segredo1'], ['Bia', 'segredo2'], ['Caio', 'segredo3']]) who[name] = await signUp({ username: name, password: pw, email: `${name}@x.com` }, redis);
  // A daily result on day k (0 = Monday) with `points`, by `name` (also its best operation, for the prizes).
  const play = async (name, k, points, level = 120, h = 0) => {
    const now = on(k, h);
    await redis([['DEL', `rank:wait:${who[name].user.id}`]]);
    return submitScore({ level, stars: Math.min(250, 3 * level), missions: 12, coins: 9000, week: weekKey(now), weekWins: 7, token: who[name].token, daily: { day: dailyDay(now), score: points } }, redis, now);
  };
  return { redis, who, play };
}

test('a day that ends is kept with its champion, points, pot, operation, scene and boss, and counts once as a title', async () => {
  const { redis, who, play } = await setup();
  await play('Ana', 0, 900);
  await play('Bia', 0, 700, 300, 1);
  // Nobody opens the game until Wednesday: Monday is settled then, the same as it would have been on Tuesday.
  const h = await dailyHistory({ token: who.Bia.token }, redis, on(2));
  assert.equal(h.ok, true);
  const mon = h.days.find((d) => d.day === '2026-12-21');
  const daily = dailyFor('2026-12-21');
  assert.equal(mon.name, 'Ana'); assert.equal(mon.score, 900); assert.equal(mon.players, 2);
  assert.equal(mon.op, daily.op); assert.equal(mon.theme, daily.theme); assert.equal(mon.boss, daily.boss);
  assert.deepEqual(mon.mine, { rank: 2, score: 700 });
  assert.equal(mon.titles, 1);
  // Days with nobody show as empty, newest first, seven of them.
  assert.equal(h.days.length, 7);
  assert.equal(h.days[0].day, '2026-12-22');
  assert.equal(h.days[0].name, null);
  // Asking again never counts the title twice.
  await dailyHistory({ token: who.Ana.token }, redis, on(3));
  await settleDays(redis, on(3));
  const board = await readBoard('level', who.Ana.user.id, redis, on(3));
  assert.equal(board.rows.find((r) => r.name === 'Ana').titles, 1);
});

test('the champion wears the emperor the next day only, and wears the crown on the boards', async () => {
  const { redis, who, play } = await setup();
  await play('Ana', 0, 900);
  await play('Bia', 0, 100);
  const tue = await listPrizes({ token: who.Ana.token }, redis, on(1));
  assert.equal(tue.emperor, '2026-12-22');
  assert.equal(tue.titles, 1);
  assert.equal((await listPrizes({ token: who.Bia.token }, redis, on(1))).emperor, null);
  const board = await readBoard('level', who.Bia.user.id, redis, on(1));
  assert.equal(board.rows.find((r) => r.name === 'Ana').crown, true);
  assert.equal(board.rows.find((r) => r.name === 'Bia').crown, false);
  // Wednesday: Monday's champion is no longer the emperor.
  assert.equal((await listPrizes({ token: who.Ana.token }, redis, on(2))).emperor, null);
  assert.equal((await readBoard('level', null, redis, on(2))).rows.find((r) => r.name === 'Ana').crown, false);
});

test('the championship: points per day, best four, live standings with the time left', async () => {
  const { redis, who, play } = await setup();
  await play('Ana', 0, 900); await play('Bia', 0, 800);
  await play('Bia', 1, 900); await play('Ana', 1, 800);
  await play('Bia', 2, 900);
  const c = await readChamp({ token: who.Ana.token }, redis, on(2, 2));
  assert.equal(c.ok, true);
  assert.equal(c.week, '2026-12-21');
  // Bia: 100 + 100 (Tuesday) + 100 (today, still running) ; Ana: 100 + 85.
  assert.deepEqual(c.rows.map((r) => [r.name, r.total]), [['Bia', 285], ['Ana', 185]]);
  assert.deepEqual(c.mine.place, 2);
  assert.equal(c.rows[0].days.at(-1).today, true);
  // Ends at Monday 00:00 in Brasília: from Wednesday 17:00 that is 4 days and 7 hours.
  assert.equal(c.endsIn, (4 * 24 + 7) * 3600_000);
  assert.deepEqual(c.prizes, [30000, 20000, 10000]);
});

test('the week closes on its own: the top three get their prize once, even if nobody was online at midnight', async () => {
  const { redis, who, play } = await setup();
  for (let k = 0; k < 7; k++) { await play('Ana', k, 900, 591); await play('Bia', k, 800, 100); await play('Caio', k, 700, 20); }
  // Next Wednesday, first request of anyone.
  const r = await listPrizes({ token: who.Caio.token }, redis, on(9));
  const champ = r.prizes.find((p) => p.kind === 'champ');
  assert.deepEqual(champ, { id: 'champ:2026-12-21', kind: 'champ', week: '2026-12-21', place: 3, coins: 10000 });
  const ana = (await listPrizes({ token: who.Ana.token }, redis, on(9))).prizes.find((p) => p.kind === 'champ');
  assert.equal(ana.coins, champPrize(0, 591));
  assert.equal(ana.coins, 30000);
  // Paid and acknowledged: never again.
  await ackPrizes({ token: who.Ana.token, ids: [ana.id] }, redis);
  assert.equal((await listPrizes({ token: who.Ana.token }, redis, on(10))).prizes.filter((p) => p.kind === 'champ').length, 0);
  // Last week's result shows with the new week.
  const c = await readChamp({ token: who.Ana.token }, redis, on(9));
  assert.deepEqual(c.last.map((r) => [r.name, r.place]), [['Ana', 1], ['Bia', 2], ['Caio', 3]]);
});

test("the weekly board pays its top three when the week closes, the owner's accounts too, once", async () => {
  const { WEEK_PRIZE } = await import('../src/config.js');
  const { WEEK_SKIP } = await import('../api/_rank.js');
  assert.deepEqual(WEEK_SKIP, []);
  const redis = fakeRedis(), who = {};
  for (const n of ['Ana', 'Bia', 'Caio', 'Davi']) who[n] = await signUp({ username: n, password: 'segredo1', email: `${n}@x.com` }, redis);
  const wins = { Ana: 40, Bia: 90, Caio: 10, Davi: 25 };
  for (const [n, w] of Object.entries(wins)) { await redis([['DEL', `rank:wait:${who[n].user.id}`]]); await submitScore({ level: 120, stars: 250, missions: 1, coins: 9, week: weekKey(on(3)), weekWins: w, token: who[n].token }, redis, on(3)); }
  assert.equal((await listPrizes({ token: who.Bia.token }, redis, on(5))).prizes.length, 0, 'not before the week is over');
  const board = await readBoard('week', who.Ana.user.id, redis, on(3));
  assert.deepEqual(board.prizes, WEEK_PRIZE.prizes);
  assert.equal(board.rows.some((r) => r.noPrize), false);
  const got = async (n) => (await listPrizes({ token: who[n].token }, redis, on(8))).prizes.filter((p) => p.kind === 'week');
  assert.deepEqual(await got('Bia'), [{ id: 'week:2026-12-21', kind: 'week', week: '2026-12-21', place: 1, coins: WEEK_PRIZE.prizes[0] }]);
  assert.equal((await got('Ana'))[0].place, 2);
  assert.equal((await got('Davi'))[0].coins, WEEK_PRIZE.prizes[2]);
  assert.deepEqual(await got('Caio'), []);
  await ackPrizes({ token: who.Bia.token, ids: ['week:2026-12-21'] }, redis);
  assert.deepEqual(await got('Bia'), [], 'paid once');
});

test('the weekly prize starts with the week of 2026-12-21: earlier weeks are not paid now', async () => {
  const { redis, who } = await setup();
  const before = new Date('2026-12-16T18:00:00Z');
  await submitScore({ level: 120, stars: 250, missions: 1, coins: 9, week: weekKey(before), weekWins: 50, token: who.Ana.token }, redis, before);
  assert.equal((await listPrizes({ token: who.Ana.token }, redis, on(1))).prizes.filter((p) => p.kind === 'week').length, 0);
});

test('whoever is passed at the top of the weekly prize is told once', async () => {
  const { lostLead } = await import('../api/_rank.js');
  const redis = fakeRedis(), who = {};
  for (const n of ['Ana', 'Bia', 'Caio']) who[n] = await signUp({ username: n, password: 'segredo1', email: `${n}@x.com` }, redis);
  const now = on(3), send = async (n, w) => { await redis([['DEL', `rank:wait:${who[n].user.id}`]]); return submitScore({ level: 120, stars: 250, missions: 1, coins: 9, week: weekKey(now), weekWins: w, token: who[n].token }, redis, now); };
  const ask = async (n, seen) => (await lostLead({ token: who[n].token, seenWeek: seen }, redis, now)).weekLost;
  await send('Ana', 30); await send('Caio', 5);
  await send('Bia', 20);
  assert.equal(await ask('Ana'), null);
  await send('Bia', 31);
  const lost = await ask('Ana');
  assert.deepEqual([lost.leader, lost.wins, lost.mine, lost.place], ['Bia', 31, 30, 2]);
  assert.equal(await ask('Ana', lost.at), null, 'seen');
  await send('Ana', 40);
  assert.equal(await ask('Ana'), null);
  assert.equal((await ask('Bia')).leader, 'Ana');
  assert.equal(await ask('Caio'), null);
});

test("the weekly board tells when the week closes and who took last week's prize", async () => {
  const redis = fakeRedis(), who = {};
  for (const n of ['Ana', 'Bia']) who[n] = await signUp({ username: n, password: 'segredo1', email: `${n}@x.com` }, redis);
  for (const [n, w] of [['Ana', 9], ['Bia', 4]]) { await redis([['DEL', `rank:wait:${who[n].user.id}`]]); await submitScore({ level: 120, stars: 250, missions: 1, coins: 9, week: weekKey(on(2)), weekWins: w, token: who[n].token }, redis, on(2)); }
  // Wednesday 15:00 in Brasília: 4 days and 9 hours to Monday 00:00.
  const now = await readBoard('week', null, redis, on(2));
  assert.equal(now.endsIn, (4 * 24 + 9) * 3600_000);
  assert.deepEqual(now.last, []);
  const next = await readBoard('week', null, redis, on(9));
  assert.deepEqual(next.last.map((r) => [r.place, r.name]), [[1, 'Ana'], [2, 'Bia']]);
});

test('from the challenge of 2026-12-23 on the champion gets the Phoenix; the Emperor goes to the week of most operations', async () => {
  const { redis, who, play } = await setup();
  // Wednesday 23: Ana wins the challenge.
  await play('Ana', 2, 900); await play('Bia', 2, 100);
  const thu = await listPrizes({ token: who.Ana.token }, redis, on(3));
  assert.equal(thu.emperor, '2026-12-24');
  assert.equal(thu.emperorSkin, 'phoenix');
  const board = await readBoard('level', null, redis, on(3));
  const ana = board.rows.find((r) => r.name === 'Ana');
  assert.deepEqual([ana.phoenix, ana.crown], [true, false]);
  // The week of 21/12: Bia wins the most operations, and wears the Emperor from Monday 28 to Sunday 3.
  for (const [n, w] of [['Bia', 40], ['Caio', 10]]) { await redis([['DEL', `rank:wait:${who[n].user.id}`]]); await submitScore({ level: 120, stars: 250, missions: 1, coins: 9, week: weekKey(on(4)), weekWins: w, token: who[n].token }, redis, on(4)); }
  for (const k of [7, 10, 13]) assert.deepEqual((await listPrizes({ token: who.Bia.token }, redis, on(k))).weekCrown, { from: '2026-12-28', until: '2027-01-03' }, `day ${k}`);
  assert.equal((await listPrizes({ token: who.Bia.token }, redis, on(14))).weekCrown, null);
  assert.equal((await listPrizes({ token: who.Caio.token }, redis, on(8))).weekCrown, null);
  assert.equal((await readBoard('level', null, redis, on(9))).rows.find((r) => r.name === 'Bia').crown, true);
});

test("the week's champion of the daily challenge wears the Tempestade all the next week, with a frame in the ranking", async () => {
  const { redis, who, play } = await setup();
  // The week of 21/12: Ana wins the championship of the daily challenge.
  for (const k of [1, 2, 3]) { await play('Ana', k, 900); await play('Bia', k, 100); }
  // Bia wins the most operations (the Emperor), so the Tempestade stays with Ana.
  await redis([['DEL', `rank:wait:${who.Bia.user.id}`]]);
  await submitScore({ level: 120, stars: 250, missions: 1, coins: 9, week: weekKey(on(4)), weekWins: 40, token: who.Bia.token }, redis, on(4));
  for (const k of [7, 10, 13]) assert.deepEqual((await listPrizes({ token: who.Ana.token }, redis, on(k))).weekStorm, { from: '2026-12-28', until: '2027-01-03' }, `day ${k}`);
  assert.equal((await listPrizes({ token: who.Ana.token }, redis, on(14))).weekStorm, null);
  assert.equal((await listPrizes({ token: who.Bia.token }, redis, on(8))).weekStorm, null);
  assert.equal((await readBoard('level', null, redis, on(9))).rows.find((r) => r.name === 'Ana').storm, true);
});

test('when the week winner of the operations also wins the championship, the Tempestade goes to the 2nd of the championship', async () => {
  const { redis, who, play } = await setup();
  for (const k of [1, 2, 3]) { await play('Ana', k, 900); await play('Bia', k, 500); await play('Caio', k, 100); }
  await redis([['DEL', `rank:wait:${who.Ana.user.id}`]]);
  await submitScore({ level: 120, stars: 250, missions: 1, coins: 9, week: weekKey(on(4)), weekWins: 40, token: who.Ana.token }, redis, on(4));
  const ana = await listPrizes({ token: who.Ana.token }, redis, on(8)), bia = await listPrizes({ token: who.Bia.token }, redis, on(8));
  assert.deepEqual(ana.weekCrown, { from: '2026-12-28', until: '2027-01-03' });
  assert.equal(ana.weekStorm, null);
  assert.deepEqual(bia.weekStorm, { from: '2026-12-28', until: '2027-01-03' });
  const rows = (await readBoard('level', null, redis, on(9))).rows;
  assert.deepEqual([rows.find((r) => r.name === 'Ana').storm, rows.find((r) => r.name === 'Bia').storm], [false, true]);
});

test('the Tempestade only counts from the championship of the week of 21/12/2026 on', async () => {
  const { redis, who } = await setup();
  await redis([['SET', 'rank:s3:champ:settled:2026-12-14', JSON.stringify([{ id: who.Ana.user.id, place: 1, total: 300, coins: 30000 }])]]);
  assert.equal((await listPrizes({ token: who.Ana.token }, redis, on(6))).weekStorm, null);
  assert.equal((await readBoard('level', null, redis, on(6))).rows.find((r) => r.name === 'Ana')?.storm ?? false, false);
});

test('in the ranking the name follows the uniform worn: a weekly prize comes before the daily Phoenix', async () => {
  const { redis, who, play } = await setup();
  // Week of 21/12: Ana wins the championship of the challenge (Tempestade), Bia the operations (Emperor).
  for (const k of [1, 2, 3]) { await play('Ana', k, 900); await play('Bia', k, 500); }
  await redis([['DEL', `rank:wait:${who.Bia.user.id}`]]);
  await submitScore({ level: 120, stars: 250, missions: 1, coins: 9, week: weekKey(on(4)), weekWins: 40, token: who.Bia.token }, redis, on(4));
  // Monday 28: Ana wins the challenge, Tuesday 29 Bia does; each would be the Phoenix the next day.
  await play('Ana', 7, 900); await play('Bia', 7, 100);
  await listPrizes({ token: who.Ana.token }, redis, on(8));
  let rows = (await readBoard('level', null, redis, on(8))).rows;
  const ana = rows.find((r) => r.name === 'Ana');
  assert.deepEqual([ana.storm, ana.phoenix, ana.crown], [true, false, false]);
  await play('Bia', 8, 900); await play('Ana', 8, 100);
  rows = (await readBoard('level', null, redis, on(9))).rows;
  const bia = rows.find((r) => r.name === 'Bia');
  assert.deepEqual([bia.crown, bia.phoenix], [true, false]);
});

test('an account off the rankings does not count in the championship, even on days before it was taken off', async () => {
  const { OFF_RANKING } = await import('../src/config.js');
  const { redis, who, play } = await setup();
  await play('Ana', 1, 900); await play('Bia', 1, 500);
  await redis([['ZADD', `rank:s3:daily:${dailyDay(on(1))}`, 'GT', '5000', OFF_RANKING[0]]]);
  const c = await readChamp({ token: who.Ana.token }, redis, on(2));
  assert.deepEqual(c.rows.map((r) => r.name), ['Ana', 'Bia']);
});

test('the championship tab shows the same name frames as the other tabs', async () => {
  const { redis, who, play } = await setup();
  // Week of 21/12: Ana wins the championship of the challenge, Bia the operations.
  for (const k of [1, 2, 3]) { await play('Ana', k, 900); await play('Bia', k, 500); }
  await redis([['DEL', `rank:wait:${who.Bia.user.id}`]]);
  await submitScore({ level: 120, stars: 250, missions: 1, coins: 9, week: weekKey(on(4)), weekWins: 40, token: who.Bia.token }, redis, on(4));
  await listPrizes({ token: who.Ana.token }, redis, on(7));
  await play('Ana', 7, 900); await play('Bia', 7, 500);
  const c = await readChamp({ token: who.Ana.token }, redis, on(7, 2));
  const ana = c.rows.find((r) => r.name === 'Ana'), bia = c.rows.find((r) => r.name === 'Bia');
  assert.deepEqual([ana.storm, ana.crown, bia.crown, bia.storm], [true, false, true, false]);
});
