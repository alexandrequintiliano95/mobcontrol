import { test } from 'node:test';
import assert from 'node:assert/strict';
import { claimStreak, streakPay } from '../src/progress.js';
import { STREAK } from '../src/config.js';
import { normalizeSave, saveData } from '../src/storage.js';

const fresh = (level = 100) => ({ level, coins: 0, items: { grenade: 0, airstrike: 0, medkit: 0 }, streak: { day: '', count: 0 } });

test('the first open of a day pays day 1, and only once that day', () => {
  const s = fresh();
  const got = claimStreak(s, '2026-12-09');
  assert.equal(got.day, 1);
  assert.equal(s.coins, streakPay(STREAK[0].coins ?? 0, s.level));
  assert.equal(claimStreak(s, '2026-12-09'), null);
});

test('days in a row climb the 7 days, then start over', () => {
  const s = fresh();
  const days = ['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'];
  assert.deepEqual(days.map((d) => claimStreak(s, d).day), [1, 2, 3, 4, 5, 6, 7, 1]);
});

test('missing a day starts over at day 1', () => {
  const s = fresh();
  claimStreak(s, '2026-12-09'); claimStreak(s, '2026-12-10');
  assert.equal(claimStreak(s, '2026-12-12').day, 1);
});

test('rewards grow over the week and give items', () => {
  const s = fresh();
  for (let d = 1; d <= 7; d++) claimStreak(s, `2026-12-${String(d).padStart(2, '0')}`);
  const total = (it) => STREAK.reduce((n, r) => n + (r.items?.[it] ?? 0), 0);
  for (const it of ['grenade', 'airstrike', 'medkit']) assert.equal(s.items[it], total(it));
  assert.ok((STREAK[6].coins ?? 0) > (STREAK[0].coins ?? 0));
});

test('coins of the streak are small early on and full from operation 100', () => {
  assert.ok(streakPay(600, 1) < streakPay(600, 50));
  assert.equal(streakPay(600, 100), 600);
});

test('the streak is saved and repaired', () => {
  const s = normalizeSave({ ...saveData(normalizeSave(null)), streak: { day: '2026-12-09', count: 3 } });
  assert.deepEqual(s.streak, { day: '2026-12-09', count: 3 });
  assert.deepEqual(normalizeSave({ ...saveData(normalizeSave(null)), streak: { day: 'x', count: 99 } }).streak, { day: '', count: 0 });
});
