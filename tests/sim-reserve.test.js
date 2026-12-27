import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, addSoldiers, stepGame } from '../src/sim.js';
import { MAX_SOLDIERS, DAILY } from '../src/config.js';
import { dailyPoints } from '../src/progress.js';
import { emptyLevel, run } from './helpers/game.js';

test('with a reserve (the daily challenge), soldiers past the cap wait in it instead of being lost', () => {
  const g = createGame(emptyLevel(), { reserve: true });
  addSoldiers(g, MAX_SOLDIERS + 40);
  assert.equal(g.soldiers.length, MAX_SOLDIERS);
  assert.equal(g.reserve, 41);
  const plain = createGame(emptyLevel());
  addSoldiers(plain, MAX_SOLDIERS + 40);
  assert.equal(plain.reserve ?? 0, 0, 'no reserve elsewhere: past the cap is lost, as before');
});

test('the reserve fills the field back up to the cap as soldiers fall', () => {
  const g = createGame(emptyLevel(), { reserve: true });
  addSoldiers(g, MAX_SOLDIERS + 20);
  g.soldiers.splice(0, 15);
  stepGame(g, 1 / 60, { targetX: 0 });
  assert.equal(g.soldiers.length, MAX_SOLDIERS);
  assert.equal(g.reserve, 6);
  g.soldiers.splice(0, 30);
  stepGame(g, 1 / 60, { targetX: 0 });
  assert.equal(g.soldiers.length, MAX_SOLDIERS - 24);
  assert.equal(g.reserve, 0);
});

test('the daily points count the field and the reserve together', () => {
  assert.equal(dailyPoints({ kills: 0, soldiers: 330, bossSeconds: 60 }) - dailyPoints({ kills: 0, soldiers: 300, bossSeconds: 60 }), 300);
  assert.equal(DAILY.reserveFrom, '2026-12-28');
});
