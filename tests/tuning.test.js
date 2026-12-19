import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateLevel, generateBonus } from '../src/level.js';
import { createGame, stepGame } from '../src/sim.js';
import { TUNING, tuningAt, WEAPONS, THEMES } from '../src/config.js';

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

test('with the tuning, a red gate reaches +30 only if every shot lands the whole time it is in reach', async () => {
  const { addSoldiers } = await import('../src/sim.js');
  // Lined up with the gate, except for the first `offFor` seconds after it comes in reach.
  const run = (tuning, n, soldiers, weapon, value, offFor = 0) => {
    const l = generateLevel(n, 0, { tuning });
    l.gates = [{ id: 1, side: 1, z: 60, value }]; l.zombies = []; l.barrels = []; l.cards = []; l.mines = []; l.dogs = [];
    const g = createGame(l);
    g.squad.weapon = weapon; addSoldiers(g, soldiers - g.soldiers.length);
    g.squad.x = 2.5;
    let seen = null;
    for (let i = 0; i < 60 * 12 && !g.gates[0].passed; i++) {
      if (seen == null && g.gates[0].z - g.squad.z <= (WEAPONS[weapon].range ?? 30) * (THEMES[l.theme]?.range ?? 1) + 0.3) seen = g.time;
      stepGame(g, 1 / 60, { targetX: seen != null && g.time < seen + offFor ? -2.5 : 2.5 }); g.events.length = 0;
    }
    return Math.round(g.gates[0].value);
  };
  for (const [n, soldiers, weapon] of [[40, 30, 'minigun'], [120, 150, 'laser'], [150, 300, 'minigun']]) {
    assert.equal(run('next', n, soldiers, weapon, -120), 30, `${weapon}: every shot`);
    assert.ok(run('next', n, soldiers, weapon, -120, 0.6) < 15, `${weapon}: losing the first 0.6 s costs`);
    assert.equal(run(null, n, soldiers, weapon, -120, 0.6), 30, 'without the tuning it is as before');
  }
  assert.equal(run('next', 40, 30, 'minigun', 5, 0.6), 30, 'a gate that started blue grows as usual');
  assert.equal(run('next', 40, 30, 'minigun', -60), 15, 'a red gate goes up to a quarter of its size');
  assert.equal(run('next', 40, 30, 'minigun', -20), 5);
  assert.equal(run('next', 20, 30, 'minigun', -24), 30, 'up to Operation 30 every shot still gives +30');
});
