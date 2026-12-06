import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, addSoldiers } from '../src/sim.js';
import { CARDS, ROAD_HALF } from '../src/config.js';
import { emptyLevel, run, eventsOf } from './helpers/game.js';

const card = (options, z = 10) => ({ id: 50, z, options });
const walker = (id, x, z, hp = 3) => ({ id, kind: 'walker', x, z, hp });

test('passing a card choice gives the option on the lane the squad is in', () => {
  const left = createGame(emptyLevel({ cards: [card(['fire', 'shield'])] }));
  run(left, 2, { targetX: -3 });
  assert.deepEqual(eventsOf(left, 'card').map((e) => e.card), ['fire']);
  const right = createGame(emptyLevel({ cards: [card(['fire', 'shield'])] }));
  run(right, 2, { targetX: 3 });
  assert.deepEqual(eventsOf(right, 'card').map((e) => e.card), ['shield']);
});
test('with three options the middle lane gets the middle one', () => {
  const g = createGame(emptyLevel({ cards: [card(['fire', 'fury', 'shield'])] }));
  run(g, 2, { targetX: 0 });
  assert.equal(eventsOf(g, 'card')[0].card, 'fury');
  const r = createGame(emptyLevel({ cards: [card(['fire', 'fury', 'shield'])] }));
  run(r, 2, { targetX: ROAD_HALF });
  assert.equal(eventsOf(r, 'card')[0].card, 'shield');
});
test('fire raises damage for a while, then wears off', () => {
  const g = createGame(emptyLevel({ cards: [card(['fire', 'fire'])] }));
  run(g, 3);
  assert.ok(g.bullets.length && g.bullets.every((b) => b.damage === CARDS.fire.damage));
  run(g, CARDS.fire.seconds + 1);
  assert.ok(g.bullets.every((b) => b.damage === 1));
});
test('piercing rounds go through more zombies', () => {
  const g = createGame(emptyLevel({ cards: [card(['pierce', 'pierce'])] }));
  run(g, 3);
  assert.ok(g.bullets.every((b) => b.pierce === 1 + CARDS.pierce.pierce));
});
test('fury fires more shots', () => {
  const a = createGame(emptyLevel()), b = createGame(emptyLevel({ cards: [card(['fury', 'fury'], 1)] }));
  addSoldiers(a, 9); addSoldiers(b, 9); run(a, 5); run(b, 5);
  assert.ok(b.shots > a.shots * 1.3);
});
test('under the shield zombies die on contact without killing soldiers', () => {
  const g = createGame(emptyLevel({ cards: [card(['shield', 'shield'], 1)], zombies: [walker(1, 0, 20, 1e9), { id: 2, kind: 'bomber', x: 0.5, z: 22, hp: 1e9 }] }));
  addSoldiers(g, 9); run(g, 3);
  assert.equal(g.soldiers.length, 10);
  assert.ok(g.zombies.every((z) => !z.alive));
});
test('the air strike wipes the zombies ahead, not those far away', () => {
  const g = createGame(emptyLevel({ cards: [card(['airstrike', 'airstrike'], 1)], zombies: [walker(1, 2, 20, 1e9), walker(2, -2, 30, 1e9), walker(3, 0, 300, 1e9)] }));
  run(g, 0.5);
  assert.equal(eventsOf(g, 'airStrike').length, 1);
  assert.deepEqual(g.zombies.map((z) => z.alive), [false, false, true]);
});
test('reinforcements add soldiers right away', () => {
  const g = createGame(emptyLevel({ cards: [card(['reinforce', 'reinforce'], 1)] }));
  addSoldiers(g, 39); run(g, 0.5);
  assert.equal(g.soldiers.length, 40 + Math.max(CARDS.reinforce.min, Math.round(40 * CARDS.reinforce.share)));
});
