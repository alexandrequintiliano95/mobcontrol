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
  assert.deepEqual(c.prizes, CHAMP.prizes.map((_, i) => champPrize(i, 120)));
});

test('the week closes on its own: the top three get their prize once, even if nobody was online at midnight', async () => {
  const { redis, who, play } = await setup();
  for (let k = 0; k < 7; k++) { await play('Ana', k, 900, 591); await play('Bia', k, 800, 100); await play('Caio', k, 700, 20); }
  // Next Wednesday, first request of anyone.
  const r = await listPrizes({ token: who.Caio.token }, redis, on(9));
  const champ = r.prizes.find((p) => p.kind === 'champ');
  assert.deepEqual(champ, { id: 'champ:2026-12-21', kind: 'champ', week: '2026-12-21', place: 3, coins: champPrize(2, 20) });
  const ana = (await listPrizes({ token: who.Ana.token }, redis, on(9))).prizes.find((p) => p.kind === 'champ');
  assert.equal(ana.coins, champPrize(0, 591));
  assert.equal(ana.coins, 30 * 493);
  // Paid and acknowledged: never again.
  await ackPrizes({ token: who.Ana.token, ids: [ana.id] }, redis);
  assert.equal((await listPrizes({ token: who.Ana.token }, redis, on(10))).prizes.filter((p) => p.kind === 'champ').length, 0);
  // Last week's result shows with the new week.
  const c = await readChamp({ token: who.Ana.token }, redis, on(9));
  assert.deepEqual(c.last.map((r) => [r.name, r.place]), [['Ana', 1], ['Bia', 2], ['Caio', 3]]);
});
