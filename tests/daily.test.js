import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailyFor, dailyResult, dailyUnlocked, rankingScore } from '../src/progress.js';
import { DAILY, SEASON } from '../src/config.js';
import { normalizeSave } from '../src/storage.js';
import { generateLevel } from '../src/level.js';

test('the daily challenge: the same operation and weapons for everyone on a day, another one the next day', () => {
  const a = dailyFor('2026-12-14'), b = dailyFor('2026-12-14'), c = dailyFor('2026-12-15');
  assert.deepEqual(a, b);
  assert.ok(a.op >= DAILY.minOp && a.op <= DAILY.maxOp);
  assert.ok(a.attempt > 0);
  assert.notDeepEqual([a.op, a.attempt], [c.op, c.attempt]);
  assert.deepEqual(generateLevel(a.op, a.attempt), generateLevel(b.op, b.attempt));
});

test('it opens right after Operation 10, and the win screen of that operation says so', async () => {
  const { dailyJustOpened } = await import('../src/progress.js');
  assert.equal(DAILY.from, 10, 'everyone plays it with the same gear, so a newcomer can win the pot (the owner asked)');
  const save = (level, daily) => normalizeSave({ season: SEASON, level, daily });
  assert.equal(dailyJustOpened(save(DAILY.from + 1), DAILY.from), true);
  assert.equal(dailyJustOpened(save(DAILY.from + 2), DAILY.from + 1), false);
  assert.equal(dailyJustOpened(save(DAILY.from), DAILY.from - 1), false);
});

test('it opens once the player has won DAILY.from operations', () => {
  assert.equal(dailyUnlocked(normalizeSave({ season: SEASON, level: DAILY.from })), false);
  assert.equal(dailyUnlocked(normalizeSave({ season: SEASON, level: DAILY.from + 1 })), true);
});

test('a daily win pays the player DAILY.playerShare of a win and the rest goes to the pot; the best of the day is kept', async () => {
  const { winCoins, dailyPot } = await import('../src/progress.js');
  const s = normalizeSave({ season: SEASON, level: 80 });
  const day = '2026-12-14', { op } = dailyFor(day);
  const coins = s.coins;
  assert.equal(dailyResult(s, day, { won: false, points: 0, stars: 0 }), 0);
  const paid = dailyResult(s, day, { won: true, points: 120, stars: 2 });
  assert.equal(paid, Math.round(winCoins(op, 2) * DAILY.playerShare));
  assert.equal(s.coins, coins + paid);
  assert.equal(paid + dailyPot(op, 2), winCoins(op, 2));
  dailyResult(s, day, { won: true, points: 90, stars: 3 });
  assert.equal(s.daily.best, 120);
  dailyResult(s, day, { won: true, points: 150, stars: 3 });
  assert.equal(s.daily.best, 150);
  assert.deepEqual(rankingScore(s, '2026-W51').daily, { day, score: 150 });
  dailyResult(s, '2026-12-15', { won: true, points: 40, stars: 1 });
  assert.equal(s.daily.best, 40, 'a new day starts over');
});

test('the challenge day follows Brasília time, the same for everyone', async () => {
  const { dailyDay } = await import('../src/progress.js');
  assert.equal(dailyDay(new Date(Date.UTC(2026, 11, 15, 2, 59))), '2026-12-14');
  assert.equal(dailyDay(new Date(Date.UTC(2026, 11, 15, 3, 0))), '2026-12-15');
});

test('daily points: zombies, soldiers alive and a quick boss all count, with no shared ceiling', async () => {
  const { dailyPoints } = await import('../src/progress.js');
  const P = DAILY.points;
  assert.equal(dailyPoints({ kills: 500, soldiers: 184, bossSeconds: 20 }), 500 * P.kill + 184 * P.soldier + P.boss - 20 * P.bossPerSecond);
  assert.equal(dailyPoints({ kills: 0, soldiers: 10, bossSeconds: 999 }), 10 * P.soldier, 'a slow boss gives no bonus, never less');
  assert.ok(dailyPoints({ kills: 501, soldiers: 184, bossSeconds: 20 }) > dailyPoints({ kills: 500, soldiers: 184, bossSeconds: 20 }));
  assert.ok(dailyPoints({ kills: 500, soldiers: 184, bossSeconds: 19 }) > dailyPoints({ kills: 500, soldiers: 184, bossSeconds: 20 }));
});

test('in the daily challenge everybody plays with the same, top loadout: every upgrade at its max, no training, the full item allowance and the war dog', async () => {
  const { dailyLoadout, perksFrom } = await import('../src/progress.js');
  const { UPGRADES, ITEMS } = await import('../src/config.js');
  const top = Object.fromEntries(Object.entries(UPGRADES).map(([id, u]) => [id, u.max]));
  const a = dailyLoadout(), b = dailyLoadout();
  assert.deepEqual(a.perks, perksFrom(top, {}));
  assert.deepEqual(a, b, 'the same for everyone, whatever their save');
  for (const [id, it] of Object.entries(ITEMS)) assert.equal(a.items[id], it.perRun);
  assert.equal(a.pet, 'attack'); // the day's specialization when given the day (see daily-variety)
});

test('from DAILY.mixFrom on, days next to each other land on operations far apart (days before keep their old operation)', () => {
  assert.equal(dailyFor('2026-12-17').op, 114, 'a day already played keeps its operation');
  const ops = [];
  for (let i = 0; i < 60; i++) ops.push(dailyFor(new Date(Date.UTC(2026, 11, 18 + i)).toISOString().slice(0, 10)).op);
  const close = ops.slice(1).filter((op, i) => Math.abs(op - ops[i]) <= 5).length;
  assert.ok(close <= 12, `${close} of 59 days close to the day before`); // by chance alone, about 5
  assert.ok(ops.some((op) => op < 80) && ops.some((op) => op > 130), 'the whole range shows up');
  for (const op of ops) assert.ok(op >= DAILY.minOp && op <= DAILY.maxOp);
});
