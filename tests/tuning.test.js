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

test('with the tuning, a gate that started red takes TUNING.redGateRate of each shot (more shots to turn it)', () => {
  const run = (tuning, value) => {
    const l = generateLevel(40, 0, { tuning });
    l.gates = [{ id: 1, side: 1, z: 30, value }]; l.zombies = []; l.barrels = []; l.cards = [];
    const g = createGame(l);
    for (let i = 0; i < 60 * 3.8; i++) { stepGame(g, 1 / 60, { targetX: 2 }); g.events.length = 0; }
    return g.gates[0].value;
  };
  const rate = tuningAt(TUNING.next.redGateRate, 40);
  const plainRise = run(null, -60) + 60, tunedRise = run('next', -60) + 60;
  assert.ok(Math.abs(tunedRise - plainRise * rate) < 1, `rise ${tunedRise} vs ${plainRise} x ${rate}`);
  assert.ok(Math.abs((run('next', 5) - 5) - (run(null, 5) - 5)) < 1e-6, 'a gate that started blue grows as usual');
});
