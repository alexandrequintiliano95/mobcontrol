// A joke the owner set up for one player: on some operations (random, at least `minGap` apart) a banner flashes at
// the start of the run. Only that player (by login name) ever sees it.
import { createRng } from './rng.js';

// The banners take turns, one per joke operation, in this order, then start over.
export const PRANK = Object.freeze({
  player: 'antedeguemon', minGap: 10, extraGap: 10, seconds: 2,
  texts: Object.freeze(['FOOOOOUDASSE', 'MINIIISTRUU ALEXANDI MORAIISS', 'ANTEDEGUEMOOOOONN', 'FÓLLEN']),
});

// Operations with the joke: the first somewhere in 1..10, then every minGap to minGap + extraGap operations.
// Joke operation -> which banner it shows (they take turns).
const levels = (() => {
  const rng = createRng(4242), map = new Map();
  for (let n = rng.int(1, PRANK.minGap), k = 0; n <= 9999; n += PRANK.minGap + rng.int(0, PRANK.extraGap), k++) map.set(n, PRANK.texts[k % PRANK.texts.length]);
  return map;
})();

export const prankFor = (player, n) => (String(player ?? '').toLowerCase() === PRANK.player ? levels.get(n) ?? null : null);
