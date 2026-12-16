import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NEWS_BATCHES, NEWS_KEY, newsFor, markNewsSeen } from '../src/news.js';

const store = (seen) => { const m = new Map(seen ? [[NEWS_KEY, seen]] : []); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('the news notice shows only what is new since the last one the player saw', () => {
  const ids = NEWS_BATCHES.map((b) => b.id);
  assert.deepEqual([...ids].sort().reverse(), ids, 'newest first');
  const [latest, previous] = NEWS_BATCHES;
  // Saw the one before the latest: only the latest.
  const one = newsFor(store(previous.id), false);
  assert.equal(one.title, latest.title);
  assert.deepEqual(one.items, latest.items);
  // Saw an older one: everything newer, newest first, under the newest title.
  const older = NEWS_BATCHES[3].id;
  const many = newsFor(store(older), false);
  assert.deepEqual(many.items, NEWS_BATCHES.slice(0, 3).flatMap((b) => b.items));
  // Already saw the latest, or a brand-new player: nothing.
  assert.equal(newsFor(store(latest.id), false), null);
  const fresh = store(null);
  assert.equal(newsFor(fresh, true), null);
  assert.equal(fresh.getItem(NEWS_KEY), latest.id);
  // Never saw any but is not new (a new device of an old player): only the latest batch.
  assert.deepEqual(newsFor(store(null), false).items, latest.items);
  const s = store(older); markNewsSeen(s); assert.equal(s.getItem(NEWS_KEY), latest.id);
});
