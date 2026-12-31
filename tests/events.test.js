import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eventFor } from '../src/progress.js';
import { WEEKEND_EVENTS } from '../src/config.js';

test('weekend events: none on weekdays, one on Saturday and Sunday, a different one each weekend in turn', () => {
  const ids = Object.keys(WEEKEND_EVENTS);
  assert.equal(ids.length, 3);
  for (const id of ids) assert.ok(WEEKEND_EVENTS[id].label && WEEKEND_EVENTS[id].text);
  assert.equal(eventFor(new Date(2026, 11, 14)), null); // a Monday
  assert.equal(eventFor(new Date(2026, 11, 18)), null); // a Friday
  const sat = eventFor(new Date(2026, 11, 19)), sun = eventFor(new Date(2026, 11, 20));
  assert.ok(ids.includes(sat));
  assert.equal(sun, sat, 'the same event the whole weekend');
  const seen = new Set();
  for (let w = 0; w < 3; w++) seen.add(eventFor(new Date(2026, 11, 19 + 7 * w)));
  assert.equal(seen.size, 3, 'three weekends in a row, three different events');
});

test('New Year: on Dec 31 and Jan 1 the holiday event runs (double coins, party), whatever the weekday; weekends keep their own rotation', async () => {
  const { HOLIDAYS, WEEKEND_EVENTS } = await import('../src/config.js');
  assert.equal(eventFor(new Date(2026, 11, 31, 10)), 'newYear');
  assert.equal(eventFor(new Date(2027, 0, 1, 0, 5)), 'newYear');
  assert.equal(eventFor(new Date(2026, 11, 30, 23)), null);
  assert.equal(HOLIDAYS.newYear.coins, 2);
  assert.equal(HOLIDAYS.newYear.party, true);
  assert.ok(!('newYear' in WEEKEND_EVENTS));
  assert.ok(Object.keys(WEEKEND_EVENTS).includes(eventFor(new Date(2027, 0, 2))));
});

test('the first operation won on Jan 1 pays the New Year prize once (kept in save.prizes)', async () => {
  const { newYearPrize } = await import('../src/progress.js');
  const save = { coins: 0, prizes: {} };
  assert.equal(newYearPrize(save, new Date(2026, 11, 31, 22)), 0);
  assert.equal(newYearPrize(save, new Date(2027, 0, 1, 0, 3)), 2027);
  assert.equal(save.prizes['newyear:2027'], 2027);
  assert.equal(newYearPrize(save, new Date(2027, 0, 1, 9)), 0);
});
