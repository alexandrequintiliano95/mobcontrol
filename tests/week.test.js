import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weekKey } from '../src/week.js';

test('the week turns at midnight in Brasília, on the server (UTC) and on any phone alike', () => {
  // Sunday 27/12/2026 at 22:55 in Brasília is already Monday 01:55 in UTC: still the week that is ending.
  assert.equal(weekKey(new Date('2026-12-28T01:55:00Z')), '2026-W52');
  // Monday 00:01 in Brasília: the new week.
  assert.equal(weekKey(new Date('2026-12-28T03:01:00Z')), '2026-W53');
  assert.equal(weekKey(new Date('2026-12-21T18:00:00Z')), '2026-W52');
});
