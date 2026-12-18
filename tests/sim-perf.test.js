import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, addSoldiers } from '../src/sim.js';
import { ZOMBIES, PLATOON } from '../src/config.js';
import { emptyLevel, run, eventsOf } from './helpers/game.js';

test('only the first soldier of each platoon has its shots drawn; lone soldiers always do', () => {
  const g = createGame(emptyLevel());
  addSoldiers(g, 49); // 50 soldiers: 4 platoons of 10 and 10 alone
  run(g, 2);
  const by = [0, 1, 2].map((v) => g.bullets.filter((b) => b.shown === v).length);
  assert.ok(g.bullets.every((b) => [0, 1, 2].includes(b.shown)));
  assert.ok(by[1] > 0 && by[2] > 0);
  // Nine hidden shots for every drawn platoon shot (every soldier fires at the same rate).
  const ratio = by[0] / by[2];
  assert.ok(ratio > (PLATOON.size - 1) * 0.6 && ratio < (PLATOON.size - 1) * 1.6, `ratio ${ratio}`);
});

test('a bullet hits a zombie whose center is just across the lane line from it', () => {
  // The squad fires from x = 0.3; the zombie stands at x = -0.02, close enough to be hit but in the next lane over.
  const hp = 1e9;
  const g = createGame(emptyLevel({ zombies: [{ id: 1, kind: 'walker', x: -0.02, z: 12, hp }] }));
  g.squad.x = 0.3; g.soldiers[0].x = 0.3;
  assert.ok(Math.abs(-0.02 - 0.3) < ZOMBIES.walker.radius);
  run(g, 1, { targetX: 0.3 });
  const zb = g.zombies.find((z) => z.id === 1);
  assert.ok(zb.hp < hp, 'the zombie was hit');
  assert.equal(eventsOf(g, 'zombieKilled').length, 0);
});
