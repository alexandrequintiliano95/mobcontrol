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

// Another joke the owner asked for (2026-12-22), for the account of a friend (by id: he already changed his name once):
// the first time the menu opens on a device, a "mandatory quiz" notice, and after its OK the punchline.
export const QUIZ = Object.freeze({
  id: '8a4fd198-3df8-4184-bf70-e2eb1e14ce44', key: 'esquadrao-z/quiz-joke',
  steps: Object.freeze([
    Object.freeze({ tag: 'ATENÇÃO', title: 'QUIZ OBRIGATÓRIO', text: 'Responda esse quiz de 67 perguntas para continuar jogando.', button: 'OK' }),
    Object.freeze({ tag: 'QUIZ', title: 'KKKKKKKK TROXA', text: '', button: 'OK' }),
  ]),
});
// Whether to play it now; it marks it as played on this device.
export function quizFor(id, storage) {
  try {
    if (id !== QUIZ.id || storage?.getItem(QUIZ.key)) return false;
    storage?.setItem(QUIZ.key, '1');
    return true;
  } catch { return false; }
}
