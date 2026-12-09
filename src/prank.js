// A joke the owner set up for one player: on some operations (random, at least `minGap` apart) a banner flashes at
// the start of the run. Only that player (by login name) ever sees it.
import { createRng } from './rng.js';

export const PRANK = Object.freeze({ player: 'antedeguemon', text: 'FOOOOOUDASSE', minGap: 10, extraGap: 10, seconds: 2 });

// Operations with the joke: the first somewhere in 1..10, then every minGap to minGap + extraGap operations.
const levels = (() => {
  const rng = createRng(4242), set = new Set();
  for (let n = rng.int(1, PRANK.minGap); n <= 9999; n += PRANK.minGap + rng.int(0, PRANK.extraGap)) set.add(n);
  return set;
})();

export const prankFor = (player, n) => (String(player ?? '').toLowerCase() === PRANK.player && levels.has(n) ? PRANK.text : null);
