import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, addSoldiers } from '../src/sim.js';
import { generateLevel } from '../src/level.js';
import { DOG } from '../src/config.js';
import { emptyLevel, run, eventsOf } from './helpers/game.js';

const dog = (z, hp = 1e9) => ({ id: 1, kind: 'dog', x: 5, z, hp });
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

test('zombie dogs only show up from their operation on, in some operations and not others', () => {
  const dogs = (n) => generateLevel(n).zombies.filter((z) => z.kind === 'dog').length;
  for (const n of range(1, DOG.fromLevel - 1)) assert.equal(dogs(n), 0, `op ${n}`);
  const late = range(DOG.fromLevel, 120).map(dogs);
  assert.ok(late.some((c) => c > 0) && late.some((c) => c === 0));
  assert.ok(range(DOG.twoFrom, 160).some((n) => dogs(n) === 2));
  assert.equal(dogs(77), generateLevel(77, 5).zombies.filter((z) => z.kind === 'dog').length);
});
test('the dog waits out of sight and runs in when the squad gets close', () => {
  const g = createGame(emptyLevel({ zombies: [dog(200)] }));
  run(g, 2);
  assert.equal(g.zombies[0].z, 200);
  assert.equal(g.zombies[0].active, false);
  run(g, 22);
  assert.ok(g.zombies[0].active && g.zombies[0].z < 200);
});
test('the dog zigzags across the road', () => {
  const g = createGame(emptyLevel({ zombies: [dog(40)] }));
  const xs = [];
  for (let i = 0; i < 12; i++) { run(g, 0.25, { targetX: -5 }); xs.push(g.zombies[0].x); }
  assert.ok(Math.max(...xs) - Math.min(...xs) > 3, xs.join());
});
test('the dog leaves radioactive puddles where it runs', () => {
  const g = createGame(emptyLevel({ zombies: [dog(40)] }));
  run(g, 3, { targetX: -5 });
  assert.ok(g.puddles.length >= 2, `${g.puddles.length}`);
  assert.ok(eventsOf(g, 'pee').length >= 2);
  const p = g.puddles[0], at = [p.x, p.z];
  run(g, 0.5, { targetX: -5 });
  assert.deepEqual([p.x, p.z], at, 'puddles stay put');
});
test('stepping on a puddle costs DOG.puddleKills soldiers and uses the puddle up', () => {
  const g = createGame(emptyLevel());
  addSoldiers(g, 99); run(g, 1);
  g.puddles.push({ id: 99, x: 0, z: g.squad.z + 6, r: DOG.puddleRadius, alive: true });
  run(g, 2);
  const burn = eventsOf(g, 'puddleBurn');
  assert.equal(burn.length, 1);
  assert.equal(burn[0].killed, DOG.puddleKills);
  assert.equal(g.soldiers.length, 100 - DOG.puddleKills);
  assert.equal(g.puddles.filter((p) => p.alive).length, 0);
});
test('a small squad that steps on a puddle is wiped out', () => {
  const g = createGame(emptyLevel());
  addSoldiers(g, 9);
  g.puddles.push({ id: 99, x: 0, z: 10, r: DOG.puddleRadius, alive: true });
  run(g, 2.5);
  assert.equal(g.soldiers.length, 0);
  assert.equal(g.phase, 'lost');
});
test('the shield card also protects from the puddles', () => {
  const g = createGame(emptyLevel({ cards: [{ id: 50, z: 1, options: ['shield', 'shield'] }] }));
  addSoldiers(g, 9);
  g.puddles.push({ id: 99, x: 0, z: 10, r: DOG.puddleRadius, alive: true });
  run(g, 2.5);
  assert.equal(g.soldiers.length, 10);
});
test('a dog shot down stops peeing', () => {
  const g = createGame(emptyLevel({ zombies: [dog(30, 3)] }));
  addSoldiers(g, 19); run(g, 4);
  assert.ok(eventsOf(g, 'zombieKilled').some((e) => e.kind === 'dog'));
  const n = g.puddles.length; run(g, 2);
  assert.equal(g.puddles.length <= n, true);
});
