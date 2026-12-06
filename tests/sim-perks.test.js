import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, addSoldiers } from '../src/sim.js';
import { TANK } from '../src/config.js';
import { emptyLevel, run } from './helpers/game.js';

const perks = (o) => ({ damage: 1, rate: 1, soldiers: 0, tankHp: 1, ...o });

test('the recruits upgrade adds soldiers at the start', () => {
  assert.equal(createGame(emptyLevel(), { perks: perks({ soldiers: 3 }) }).soldiers.length, 4);
});
test('the damage upgrade makes every bullet hit harder', () => {
  const g = createGame(emptyLevel(), { perks: perks({ damage: 1.5 }) });
  run(g, 0.5);
  assert.ok(g.bullets.length && g.bullets.every((b) => b.damage === 1.5));
});
test('the rate upgrade fires more shots', () => {
  const a = createGame(emptyLevel()), b = createGame(emptyLevel(), { perks: perks({ rate: 1.5 }) });
  addSoldiers(a, 9); addSoldiers(b, 9); run(a, 4); run(b, 4);
  assert.ok(b.shots > a.shots * 1.3, `${a.shots} vs ${b.shots}`);
});
test('the armor upgrade gives the tank more hp', () => {
  const g = createGame(emptyLevel({ barrels: [{ id: 1, x: 0, z: 14, hp: 1, reward: { kind: 'tank' } }] }), { perks: perks({ tankHp: 1.4 }) });
  run(g, 3);
  assert.equal(g.tank.maxHp, TANK.hp * 1.4);
});
test('the damage upgrade does not change how fast shots raise a gate', () => {
  const gate = () => [{ id: 1, side: 1, z: 25, value: -10 }];
  const a = createGame(emptyLevel({ gates: gate() })), b = createGame(emptyLevel({ gates: gate() }), { perks: perks({ damage: 2 }) });
  run(a, 1, { targetX: 2 }); run(b, 1, { targetX: 2 });
  assert.equal(a.gates[0].value, b.gates[0].value);
});
test('firepower upgrades make zombies partly tougher, so they help without making runs trivial', () => {
  const lvl = () => emptyLevel({ zombies: [{ id: 1, kind: 'walker', x: 0, z: 50, hp: 10 }] });
  const g = createGame(lvl(), { perks: perks({ damage: 1.5, rate: 1.3 }) });
  const hp = g.zombies[0].maxHp;
  assert.ok(hp > 10 && hp < 10 * 1.5 * 1.3, `hp ${hp}`);
  assert.equal(createGame(lvl()).zombies[0].maxHp, 10);
});
