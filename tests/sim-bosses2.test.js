import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, addSoldiers } from '../src/sim.js';
import { BOSS_NAMES, NEW_BOSSES_FROM, BOSS_SPECIALS } from '../src/config.js';
import { generateLevel } from '../src/level.js';
import { emptyLevel, run, eventsOf } from './helpers/game.js';

const fight = (kind, hp = 1e9) => { const g = createGame(emptyLevel({ length: 1, boss: { hp, kind } })); addSoldiers(g, 99); return g; };

test('three new bosses take turns from operation 150; before that only the old three', () => {
  const kinds = (a, b) => new Set(Array.from({ length: b - a + 1 }, (_, i) => generateLevel(a + i).boss.kind));
  assert.deepEqual([...kinds(1, NEW_BOSSES_FROM - 1)].sort(), ['brute', 'charger', 'summoner']);
  const late = kinds(NEW_BOSSES_FROM, NEW_BOSSES_FROM + 40);
  for (const k of ['jumper', 'armored', 'splitter']) { assert.ok(late.has(k), k); assert.ok(BOSS_NAMES[k], k); }
  assert.equal(NEW_BOSSES_FROM, 150);
});
test('the jumper leaps onto the squad and its landing knocks soldiers down', () => {
  const g = fight('jumper');
  run(g, 16, { targetX: 0 });
  assert.ok(eventsOf(g, 'bossJump').length > 0);
  assert.ok(eventsOf(g, 'soldierKilled').some((e) => e.cause === 'boss'));
});
test('the armored boss takes less damage while it walks in, full damage once it stops to punch', () => {
  const walk = createGame(emptyLevel({ length: 1, boss: { hp: 1e9, kind: 'armored' } }));
  const plain = createGame(emptyLevel({ length: 1, boss: { hp: 1e9, kind: 'brute' } }));
  addSoldiers(walk, 49); addSoldiers(plain, 49);
  run(walk, 1.2); run(plain, 1.2);
  const dealt = (g) => g.boss.maxHp - g.boss.hp;
  assert.ok(!walk.boss.engaged);
  assert.ok(dealt(walk) < dealt(plain) * (BOSS_SPECIALS.armored.armor + 0.02), `${dealt(walk)} vs ${dealt(plain)}`);
});
test('the splitter lets two brutes loose when it drops to half its life, only once', () => {
  const g = fight('splitter', 5000);
  run(g, 0.2);
  g.boss.hp = g.boss.maxHp * 0.49;
  run(g, 0.2);
  assert.equal(eventsOf(g, 'bossSplit').length, 1);
  assert.equal(g.zombies.filter((z) => z.kind === 'brute' && z.rush).length, 2);
  g.boss.hp = g.boss.maxHp * 0.3;
  run(g, 0.2);
  assert.equal(eventsOf(g, 'bossSplit').length, 1);
});
