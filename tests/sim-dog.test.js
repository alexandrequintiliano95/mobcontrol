import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, addSoldiers } from '../src/sim.js';
import { generateLevel } from '../src/level.js';
import { DOG, ZOMBIES } from '../src/config.js';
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
  run(g, 4.5, { targetX: -5 });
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

test('from its operation on, some bosses (not all) bring zombie dogs', () => {
  const dogs = (n) => generateLevel(n).boss.dogs ?? 0;
  for (const n of range(1, DOG.bossFrom - 1)) assert.equal(dogs(n), 0, `op ${n}`);
  const late = range(DOG.bossFrom, 150).map(dogs);
  assert.ok(late.some((d) => d > 0) && late.some((d) => d === 0));
  assert.ok(late.every((d) => d <= DOG.bossMax));
  assert.equal(dogs(97), generateLevel(97, 3).boss.dogs ?? 0);
});
test('during the fight such a boss lets its dogs loose one at a time, up to its count', () => {
  const g = createGame(emptyLevel({ length: 1, boss: { hp: 1e9, kind: 'brute', dogs: 2, dogHp: 1e9 } }));
  addSoldiers(g, 299); run(g, 1);
  assert.equal(g.zombies.filter((z) => z.kind === 'dog').length, 0, 'not before the boss is close');
  run(g, DOG.bossEvery * 4);
  const loosed = eventsOf(g, 'bossDog');
  assert.equal(loosed.length, 2);
  assert.ok(loosed[1].t - loosed[0].t >= DOG.bossEvery - 1e-6);
  assert.ok(g.zombies.filter((z) => z.kind === 'dog').every((z) => z.active));
  const plain = createGame(emptyLevel({ length: 1, boss: { hp: 1e9, kind: 'brute' } }));
  addSoldiers(plain, 299); run(plain, DOG.bossEvery * 4);
  assert.equal(eventsOf(plain, 'bossDog').length, 0);
});
test('a boss dog rushes straight at the soldiers, ahead of the boss, and bites on contact', async () => {
  const { BOSS_MINIONS } = await import('../src/config.js');
  // Soldiers that cannot hurt it (huge hp), so we see it arrive.
  const g = createGame(emptyLevel({ length: 1, boss: { hp: 1e9, kind: 'brute', dogs: 1, dogHp: 1e9 } }));
  addSoldiers(g, 49); run(g, DOG.bossEvery + 0.2);
  const dog = g.zombies.find((z) => z.kind === 'dog');
  assert.ok(dog.rush, 'a boss dog rushes');
  const t0 = g.time, z0 = dog.z;
  run(g, 0.5);
  assert.ok(z0 - dog.z > ZOMBIES.dog.speed * 0.5 * 1.5 || !dog.alive, 'faster than a normal dog');
  run(g, 4);
  assert.ok(eventsOf(g, 'dogBite').length >= 1, 'it reached the squad');
  assert.ok(eventsOf(g, 'soldierKilled').some((e) => e.cause === 'zombie'), 'and bit someone');
  assert.equal(eventsOf(g, 'pee').length, 0, 'no puddles while rushing');
  assert.ok(BOSS_MINIONS.dogBite >= 2 && g.time - t0 > 0);
});
test('a boss dog stands up to a big squad for a moment (it comes out right in its fire)', async () => {
  const { BOSS_MINIONS } = await import('../src/config.js');
  const g = createGame(emptyLevel({ length: 1, boss: { hp: 1e9, kind: 'brute', dogs: 1, dogHp: 12 } }));
  addSoldiers(g, 199); run(g, DOG.bossEvery + 0.2);
  const dog = g.zombies.find((z) => z.kind === 'dog');
  assert.ok(dog.maxHp >= 200 * 3 * BOSS_MINIONS.dogHold * 0.95, `${dog.maxHp}`);
});
test('the dog only starts peeing once it is within reach of the guns, and waits a moment first', () => {
  const g = createGame(emptyLevel({ zombies: [dog(60)] }));
  let firstPeeGap = null, reached = null;
  for (let i = 0; i < 60 * 8; i++) {
    run(g, 1 / 60, { targetX: -5 });
    const d = g.zombies[0], gap = d.z - g.squad.z;
    if (reached === null && d.active && gap <= DOG.peeFrom) reached = g.time;
    if (firstPeeGap === null && eventsOf(g, 'pee').length) firstPeeGap = { gap, after: g.time - reached };
  }
  assert.ok(DOG.peeFrom <= 26, 'inside the reach of every gun but the shotgun');
  assert.ok(firstPeeGap && firstPeeGap.gap <= DOG.peeFrom, JSON.stringify(firstPeeGap));
  assert.ok(firstPeeGap.after >= DOG.peeEvery * 0.9, JSON.stringify(firstPeeGap));
});
test('the kill event tells whether the dog was one the boss sent', () => {
  const g = createGame(emptyLevel({ length: 1, boss: { hp: 1e9, kind: 'brute', dogs: 1, dogHp: 1 } }));
  addSoldiers(g, 199); g.squad.weapon = 'minigun'; run(g, DOG.bossEvery + 8);
  const kill = eventsOf(g, 'zombieKilled').find((e) => e.kind === 'dog');
  assert.equal(kill.rush, true);
});
test('a road dog that comes in toughens up to the squad it faces', () => {
  const g = createGame(emptyLevel({ zombies: [dog(60, 5)] }));
  addSoldiers(g, 99);
  run(g, 3.5, { targetX: -5 });
  const d = g.zombies[0];
  assert.ok(d.maxHp >= 100 * 3 * DOG.hold * 0.95, `${d.maxHp}`);
});
test('a boss dog always bites at least once, then keeps biting until it is shot down', async () => {
  const { BOSS_MINIONS } = await import('../src/config.js');
  // A big squad with a strong gun: before, the dog died before reaching anyone.
  const g = createGame(emptyLevel({ length: 1, boss: { hp: 1e9, kind: 'brute', dogs: 1, dogHp: 1 } }));
  addSoldiers(g, 199); g.squad.weapon = 'minigun';
  run(g, DOG.bossEvery + 6);
  const bites = eventsOf(g, 'dogBite');
  assert.ok(bites.length >= 1, 'it bit');
  assert.ok(eventsOf(g, 'soldierKilled').filter((e) => e.cause === 'zombie').length >= BOSS_MINIONS.dogBite);
  assert.ok(eventsOf(g, 'zombieKilled').some((e) => e.kind === 'dog'), 'and was shot down afterwards');
  const kill = eventsOf(g, 'zombieKilled').find((e) => e.kind === 'dog');
  assert.ok(g.events.indexOf(kill) > g.events.indexOf(bites[0]), 'only after its first bite');
});
test('a boss dog nobody can hurt keeps biting', () => {
  const g = createGame(emptyLevel({ length: 1, boss: { hp: 1e9, kind: 'brute', dogs: 1, dogHp: 1e12 } }));
  addSoldiers(g, 99);
  run(g, DOG.bossEvery + 5);
  assert.ok(eventsOf(g, 'dogBite').length >= 2);
});
