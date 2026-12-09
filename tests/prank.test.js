import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prankFor, PRANK } from '../src/prank.js';

test('the joke only shows for its player, on random operations at least 10 apart', () => {
  const hits = [];
  for (let n = 1; n <= 500; n++) if (prankFor('AntedeGuemon', n)) hits.push(n);
  assert.ok(hits.length >= 15, `${hits.length}`);
  for (let i = 1; i < hits.length; i++) assert.ok(hits[i] - hits[i - 1] >= PRANK.minGap, `${hits[i - 1]} -> ${hits[i]}`);
  assert.ok(new Set(hits.slice(1).map((h, i) => h - hits[i])).size > 3, 'the gaps vary');
  for (let n = 1; n <= 500; n++) assert.equal(prankFor('outro', n), null);
  assert.equal(prankFor(null, hits[0]), null);
  assert.deepEqual(hits.slice(0, 6).map((n) => prankFor('antedeguemon', n)), [...PRANK.texts, PRANK.texts[0], PRANK.texts[1]]);
  assert.deepEqual(PRANK.texts, ['FOOOOOUDASSE', 'MINIIISTRUU ALEXANDI MORAIISS', 'ANTEDEGUEMOOOOONN', 'FÓLLEN']);
});
