import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateLevel, generateBonus } from '../src/level.js';
import { createGame, addSoldiers } from '../src/sim.js';
import { bonusFor, bonusCoins, winCoins } from '../src/progress.js';
import { BONUS } from '../src/config.js';
import { emptyLevel, run, eventsOf } from './helpers/game.js';

test('the river stage is a calm road: no boss, no modifiers, cards, dogs nor tank, and weaker hordes', () => {
  for (const n of [15, 45, 115]) {
    const b = generateBonus(n), l = generateLevel(n, 0, { plain: true });
    assert.equal(b.bonus, true);
    assert.deepEqual(b.modifiers, []);
    assert.equal(b.cards.length, 0);
    assert.ok(!b.zombies.some((z) => z.kind === 'dog'));
    assert.ok(!b.barrels.some((x) => x.reward.kind === 'tank'));
    assert.ok(!b.boss.dogs);
    const hp = (lv) => lv.zombies.filter((z) => z.kind !== 'dog').reduce((s, z) => s + z.hp, 0);
    assert.ok(hp(b) < hp(l), `op ${n}`);
    assert.ok(b.current.push > 0 && b.current.period > 0);
  }
});

test('in the river stage the end of the road is the finish: a win, with no boss fight', () => {
  const g = createGame(emptyLevel({ length: 20, bonus: true, current: { push: 0, period: 5 } }));
  run(g, 4);
  assert.equal(g.phase, 'won');
  assert.equal(eventsOf(g, 'bossSpawn').length, 0);
});

test('the current pushes the squad sideways; the player has to steer against it', () => {
  const g = createGame(emptyLevel({ length: 1000, bonus: true, current: { push: 3, period: 8 } }));
  addSoldiers(g, 4);
  run(g, 1.5, { targetX: 0 });
  assert.ok(Math.abs(g.squad.x) > 0.5, `drift ${g.squad.x}`);
  const plain = createGame(emptyLevel({ length: 1000 }));
  run(plain, 1.5, { targetX: 0 });
  assert.equal(plain.squad.x, 0);
});

test('the river stage opens after operations 15, 25, 35... and is played once each', () => {
  assert.equal(bonusFor({ level: 15, bonusDone: 0 }), null, 'op 15 not won yet');
  assert.equal(bonusFor({ level: 16, bonusDone: 0 }), 15);
  assert.equal(bonusFor({ level: 30, bonusDone: 0 }), 25, 'only the latest one');
  assert.equal(bonusFor({ level: 30, bonusDone: 25 }), null);
  assert.equal(bonusFor({ level: 121, bonusDone: 25 }), 115);
  assert.equal(BONUS.first, 15);
});

test('the river stage pays about three times an operation', () => {
  assert.equal(bonusCoins(115, 3), BONUS.pay * winCoins(115, 3));
  assert.ok(bonusCoins(115, 1) < bonusCoins(115, 3));
});

test('the current stays small, so the squad can always reach both sides of the road', () => {
  const g = createGame(emptyLevel({ length: 1000, bonus: true, current: { ...BONUS.current } }));
  let most = 0;
  for (let i = 0; i < 20 * 60; i++) { run(g, 1 / 60, { targetX: -6 }); most = Math.max(most, Math.abs(g.drift)); }
  assert.ok(most <= BONUS.current.push + 1e-9 && most < 4);
  const right = createGame(emptyLevel({ length: 1000, bonus: true, current: { ...BONUS.current } }));
  const left = createGame(emptyLevel({ length: 1000, bonus: true, current: { ...BONUS.current } }));
  // Over a whole wave, holding to one side reaches far out on that side.
  let farRight = 0, farLeft = 0;
  for (let t = 0; t < 16 * 60; t++) {
    run(right, 1 / 60, { targetX: 6 }); run(left, 1 / 60, { targetX: -6 });
    farRight = Math.max(farRight, right.squad.x); farLeft = Math.min(farLeft, left.squad.x);
  }
  assert.ok(farRight > 4 && farLeft < -4, `${farRight} ${farLeft}`);
});

test('the river stage has no boss at all (not even standing at the end of the road)', () => {
  const g = createGame(generateBonus(25));
  assert.equal(g.boss.alive, false);
});

test('river: even holding the squad against one side, the current keeps swaying it (it never sticks to the edge)', () => {
  const g = createGame(emptyLevel({ length: 1000, bonus: true, current: { ...BONUS.current } }));
  run(g, 2, { targetX: 9 });
  let lo = Infinity, hi = -Infinity;
  for (let t = 0; t < BONUS.current.period * 2 * 60; t++) { run(g, 1 / 60, { targetX: 9 }); lo = Math.min(lo, g.squad.x); hi = Math.max(hi, g.squad.x); }
  assert.ok(hi - lo > BONUS.current.push, `${lo} ${hi}`);
});

test('river: a big squad (little room to the sides) can still be steered; the current never swings it past the middle', () => {
  const g = createGame(emptyLevel({ length: 1000, bonus: true, current: { ...BONUS.current } }));
  addSoldiers(g, 199);
  run(g, 2, { targetX: 9 });
  let lo = Infinity;
  for (let t = 0; t < BONUS.current.period * 2 * 60; t++) { run(g, 1 / 60, { targetX: 9 }); lo = Math.min(lo, g.squad.x); }
  assert.ok(lo > 0.5, `${lo}`);
});
