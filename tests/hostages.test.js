import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, addSoldiers } from '../src/sim.js';
import { generateLevel } from '../src/level.js';
import { HOSTAGES } from '../src/config.js';
import { emptyLevel, run, eventsOf } from './helpers/game.js';

const withHostages = () => { for (let n = HOSTAGES.from; n < HOSTAGES.from + 60; n++) { const l = generateLevel(n, 0, { hostages: true }); if (l.barrels.some((b) => b.hostage)) return [n, l]; } return [null, null]; };

test('from HOSTAGES.from on, some operations put hostages on the road: a cage guarded by zombies that stand still; the rest of the road does not change', () => {
  assert.equal(generateLevel(HOSTAGES.from - 1, 0, { hostages: true }).barrels.some((b) => b.hostage), false);
  const [n, l] = withHostages();
  assert.ok(n, 'some operation has them');
  const cage = l.barrels.find((b) => b.hostage);
  assert.ok(cage.cage && cage.reward.kind === 'soldiers' && cage.reward.count >= HOSTAGES.soldiers.base);
  const guards = l.zombies.filter((z) => z.guard);
  assert.equal(guards.length, HOSTAGES.guards);
  assert.ok(guards.every((g) => g.hostage === cage.id && g.z < cage.z && cage.z - g.z < 5));
  // Without the option (daily challenge, replays of old runs) the road is exactly the old one, and with it nothing else moves.
  const plain = generateLevel(n);
  assert.equal(plain.barrels.some((b) => b.hostage), false);
  assert.deepEqual(l.barrels.filter((b) => !b.hostage), plain.barrels);
  assert.deepEqual(l.zombies.filter((z) => !z.guard), plain.zombies);
  assert.deepEqual(l.gates, plain.gates);
  // Never right on top of a barrel, gate or card.
  for (const o of [...plain.barrels, ...plain.gates, ...(plain.cards ?? [])]) assert.ok(Math.abs(o.z - cage.z) >= HOSTAGES.clear, `${o.z} vs ${cage.z}`);
});

const scene = (guardHp) => emptyLevel({
  length: 200,
  barrels: [{ id: 1, x: 0, z: 40, hp: 10, cage: true, hostage: true, reward: { kind: 'soldiers', count: 12 } }],
  zombies: [-1, 0, 1].map((x, i) => ({ id: 2 + i, kind: 'walker', hp: guardHp, x, z: 37, guard: true, hostage: 1 })),
});

test('the guards stand still; killing them all frees the hostages, who join the squad', () => {
  const g = createGame(scene(3));
  addSoldiers(g, 19);
  const before = g.soldiers.length;
  run(g, 0.5, { targetX: 0 });
  assert.ok(g.zombies.every((z) => z.z === 37), 'they do not walk');
  run(g, 8, { targetX: 0 });
  assert.equal(eventsOf(g, 'hostagesFreed').length, 1);
  assert.equal(eventsOf(g, 'hostagesLost').length, 0);
  assert.ok(g.soldiers.length >= before + 12 - 1, `${before} -> ${g.soldiers.length}`);
});

test('reaching the cage with a guard still alive loses the hostages', () => {
  const g = createGame(scene(1e6));
  addSoldiers(g, 5);
  // Off to the side: no shooting the guards, no running into them.
  run(g, 10, { targetX: 3.5 });
  assert.equal(eventsOf(g, 'hostagesLost').length, 1);
  assert.equal(eventsOf(g, 'hostagesFreed').length, 0);
  assert.ok(!g.barrels[0].alive);
  assert.ok(g.soldiers.length <= 6);
});

test('bullets go through the hostages cage (only the guards can be shot)', () => {
  const g = createGame(emptyLevel({ length: 200, barrels: [{ id: 1, x: 0, z: 30, hp: 10, cage: true, hostage: true, reward: { kind: 'soldiers', count: 12 } }], zombies: [{ id: 2, kind: 'walker', hp: 1e6, x: 3.5, z: 28, guard: true, hostage: 1 }] }));
  addSoldiers(g, 9);
  run(g, 1.5, { targetX: 0 });
  assert.ok(g.barrels[0].alive);
  assert.equal(g.barrels[0].hp, g.barrels[0].maxHp);
});
