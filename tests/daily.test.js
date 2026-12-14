import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailyFor, dailyResult, dailyUnlocked, winCoins, rankingScore } from '../src/progress.js';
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

test('it opens once the player has won DAILY.from operations', () => {
  assert.equal(dailyUnlocked(normalizeSave({ season: SEASON, level: DAILY.from })), false);
  assert.equal(dailyUnlocked(normalizeSave({ season: SEASON, level: DAILY.from + 1 })), true);
});

test('the first win of the day pays DAILY.pay times a win; the best result of the day is kept', () => {
  const s = normalizeSave({ season: SEASON, level: 80 });
  const day = '2026-12-14', { op } = dailyFor(day);
  assert.equal(dailyResult(s, day, { won: false, soldiers: 0, stars: 0 }), 0);
  const paid = dailyResult(s, day, { won: true, soldiers: 120, stars: 2 });
  assert.equal(paid, Math.round(winCoins(op, 2) * DAILY.pay));
  assert.equal(dailyResult(s, day, { won: true, soldiers: 90, stars: 3 }), 0, 'only the first win pays');
  assert.equal(s.daily.best, 120);
  dailyResult(s, day, { won: true, soldiers: 150, stars: 3 });
  assert.equal(s.daily.best, 150);
  assert.deepEqual(rankingScore(s, '2026-W51').daily, { day, score: 150 });
  dailyResult(s, '2026-12-15', { won: true, soldiers: 40, stars: 1 });
  assert.equal(s.daily.best, 40, 'a new day starts over');
});
