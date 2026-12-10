import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, addSoldiers } from '../src/sim.js';
import { ZOMBIES } from '../src/config.js';
import { generateLevel } from '../src/level.js';
import { emptyLevel, run, eventsOf } from './helpers/game.js';

const spitter = (z, x = 0) => ({ id: 900, kind: 'spitter', hp: 1e9, x, z });

test('the spitter throws a glob from a distance that lands where the squad was; standing there costs soldiers', () => {
  const g = createGame(emptyLevel({ zombies: [spitter(30)] }));
  addSoldiers(g, 19);
  run(g, 3, { targetX: 0 });
  assert.ok(eventsOf(g, 'spit').length > 0, 'it spits');
  assert.ok(g.soldiers.length < 20, 'a glob that lands on the squad kills');
});
test('moving aside dodges the glob', () => {
  const stay = createGame(emptyLevel({ zombies: [spitter(26)] }));
  const dodge = createGame(emptyLevel({ zombies: [spitter(26)] }));
  addSoldiers(stay, 9); addSoldiers(dodge, 9);
  let side = 4;
  for (let i = 0; i < 180; i++) {
    run(stay, 1 / 60, { targetX: 0 });
    if (dodge.events.some((e) => e.type === 'spit')) { side = -side; dodge.events.length = 0; }
    run(dodge, 1 / 60, { targetX: side });
  }
  assert.ok(dodge.soldiers.length > stay.soldiers.length, `${dodge.soldiers.length} vs ${stay.soldiers.length}`);
});
test('the zombie bat flies fast in a zigzag and is fragile', () => {
  assert.ok(ZOMBIES.bat.speed > ZOMBIES.walker.speed * 2);
  assert.ok(ZOMBIES.bat.hp < ZOMBIES.walker.hp);
  const g = createGame(emptyLevel({ length: 1000, zombies: [{ id: 901, kind: 'bat', hp: 1e9, x: 0, z: 40 }] }));
  const xs = [];
  for (let i = 0; i < 90; i++) { run(g, 1 / 60, { targetX: 0 }); xs.push(g.zombies[0].x); }
  assert.ok(Math.max(...xs) - Math.min(...xs) > 1, 'it weaves from side to side');
});
test('spitters show up from operation 140 and bats from 150, never before', () => {
  const kinds = (a, b) => { const k = new Set(); for (let n = a; n <= b; n++) for (const z of generateLevel(n).zombies) k.add(z.kind); return k; };
  const low = kinds(1, 139);
  assert.ok(!low.has('spitter') && !low.has('bat'));
  assert.ok(kinds(140, 149).has('spitter'));
  assert.ok(!kinds(140, 149).has('bat'));
  const high = kinds(150, 190);
  assert.ok(high.has('spitter') && high.has('bat'));
});
