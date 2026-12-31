import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, addSoldiers, useItem } from '../src/sim.js';
import { generateLevel } from '../src/level.js';
import { VEHICLE, ZOMBIES } from '../src/config.js';
import { emptyLevel, run, eventsOf } from './helpers/game.js';

test('from VEHICLE.from on, some operations have a vehicle barrel; the rest of the road does not change', () => {
  assert.equal(generateLevel(VEHICLE.from - 1, 0, { vehicles: true }).barrels.some((b) => b.reward.kind === 'vehicle'), false);
  let found = null;
  for (let n = VEHICLE.from; n < VEHICLE.from + 60 && !found; n++) { const l = generateLevel(n, 0, { vehicles: true }); if (l.barrels.some((b) => b.reward.kind === 'vehicle')) found = [n, l]; }
  assert.ok(found);
  const [n, l] = found;
  const plain = generateLevel(n);
  assert.deepEqual(l.barrels.filter((b) => b.reward.kind !== 'vehicle'), plain.barrels);
  assert.deepEqual(l.zombies, plain.zombies);
  const v = l.barrels.find((b) => b.reward.kind === 'vehicle');
  for (const o of [...plain.barrels, ...plain.gates, ...(plain.cards ?? [])]) assert.ok(Math.abs(o.z - v.z) >= VEHICLE.clear);
  // Hostages and the vehicle never stand on each other.
  for (let m = VEHICLE.from; m < VEHICLE.from + 80; m++) {
    const b = generateLevel(m, 0, { vehicles: true, hostages: true }).barrels;
    const veh = b.find((x) => x.reward.kind === 'vehicle'), cage = b.find((x) => x.hostage);
    if (veh && cage) assert.ok(Math.abs(veh.z - cage.z) >= VEHICLE.clear, `${m}`);
  }
});

const road = (zombies = []) => emptyLevel({ length: 400, barrels: [{ id: 1, x: 0, z: 12, hp: 2, reward: { kind: 'vehicle' } }], zombies });

test('breaking the vehicle barrel keeps a truck for later: the player decides when to drive it (road only)', () => {
  const g = createGame(road());
  addSoldiers(g, 9);
  assert.equal(useItem(g, 'truck'), false);
  run(g, 3, { targetX: 0 });
  assert.equal(eventsOf(g, 'vehicleGot').length, 1);
  assert.equal(g.vehicles, 1);
  assert.equal(useItem(g, 'truck'), true);
  assert.equal(g.vehicles, 0);
  assert.equal(useItem(g, 'truck'), false, 'only one');
});

test('while driving, the zombies in the way are run over and nobody dies, but nobody shoots either', () => {
  const zs = Array.from({ length: 12 }, (_, i) => ({ id: 10 + i, kind: 'walker', hp: 1e6, x: (i % 4) - 1.5, z: 60 + Math.floor(i / 4) }));
  const g = createGame(road(zs));
  addSoldiers(g, 29);
  run(g, 3, { targetX: 0 });
  const n = g.soldiers.length;
  useItem(g, 'truck');
  const shots = g.shots;
  run(g, VEHICLE.seconds - 0.2, { targetX: 0 });
  assert.equal(g.shots, shots, 'no shooting from the truck');
  assert.equal(g.soldiers.length, n, 'nobody lost');
  assert.ok(g.zombies.filter((z) => z.alive).length < 12, 'some were run over');
  assert.ok(g.kills > 0, 'run over counts as killed');
  run(g, 0.5, { targetX: 0 });
  assert.ok(g.time > g.truckUntil);
});

test('the truck also crosses barrels, mines and puddles unharmed', () => {
  const g = createGame(emptyLevel({ length: 400, barrels: [{ id: 1, x: 0, z: 12, hp: 2, reward: { kind: 'vehicle' } }, { id: 2, x: 0, z: 40, hp: 1e6, reward: { kind: 'soldiers', count: 5 } }] }));
  addSoldiers(g, 19);
  run(g, 3, { targetX: 0 });
  const n = g.soldiers.length;
  useItem(g, 'truck');
  g.puddles.push({ x: 0, z: g.squad.z + 6, r: 0.8, alive: true, bornAt: g.time, mine: true });
  run(g, VEHICLE.seconds - 0.2, { targetX: 0 });
  assert.ok(!g.barrels[1].alive, 'the barrel was smashed');
  // Smashed open, it gives what it holds (the owner drove through the tank barrel and got no tank).
  assert.equal(eventsOf(g, 'barrelDestroyed').filter((e) => e.id === 2).length, 1);
  assert.ok(g.soldiers.length >= n + 5 - 1, `${n} -> ${g.soldiers.length}`);
});
