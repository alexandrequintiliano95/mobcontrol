import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateLevel, generateBonus } from '../src/level.js';
import { createGame, stepGame } from '../src/sim.js';
import { TUNING, tuningAt } from '../src/config.js';

test('a tuning (only for the test account) leaves the road as it is but makes zombies and the boss tougher', () => {
  const base = generateLevel(60, 3), next = generateLevel(60, 3, { tuning: 'next' });
  assert.equal(next.tuning, 'next');
  assert.equal(base.tuning ?? null, null);
  assert.deepEqual(next.barrels.map((b) => [b.x, b.z]), base.barrels.map((b) => [b.x, b.z]), 'same road');
  assert.deepEqual(next.gates, base.gates.map((g) => ({ ...g })));
  const T = TUNING.next;
  next.zombies.forEach((z, i) => assert.ok(Math.abs(z.hp - base.zombies[i].hp * tuningAt(T.zombieHp, 60)) < 1e-6));
  assert.equal(generateBonus(35, 2, { tuning: 'next' }).tuning, 'next');
});

test('with the tuning, shooting a gate that started red raises it only up to TUNING.redGateCap', () => {
  const lvl = generateLevel(40, 0, { tuning: 'next' });
  lvl.gates = [{ id: 1, side: 1, z: 30, value: -20 }];
  lvl.zombies = []; lvl.barrels = []; lvl.cards = [];
  const g = createGame(lvl);
  for (let i = 0; i < 60 * 3.8; i++) { stepGame(g, 1 / 60, { targetX: 2 }); g.events.length = 0; }
  const red = g.gates.find((x) => x.id === 1);
  assert.ok(red.value <= tuningAt(TUNING.next.redGateCap, 40) + 1e-9, `red ${red.value}`);
  const bl = generateLevel(20, 0, { tuning: 'next' });
  bl.gates = [{ id: 2, side: 1, z: 30, value: 5 }]; bl.zombies = []; bl.barrels = []; bl.cards = [];
  const b = createGame(bl);
  for (let i = 0; i < 60 * 3.8; i++) { stepGame(b, 1 / 60, { targetX: 2 }); b.events.length = 0; }
  assert.ok(b.gates[0].value > 5, 'a gate that started blue still grows');
  const plain = generateLevel(40, 0);
  plain.gates = [{ id: 1, side: 1, z: 30, value: -20 }]; plain.zombies = []; plain.barrels = []; plain.cards = [];
  const p = createGame(plain);
  for (let i = 0; i < 60 * 3.8; i++) { stepGame(p, 1 / 60, { targetX: 2 }); p.events.length = 0; }
  assert.ok(p.gates[0].value > red.value, `without the tuning it goes on growing (${p.gates[0].value})`);
});
