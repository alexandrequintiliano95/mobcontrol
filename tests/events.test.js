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
