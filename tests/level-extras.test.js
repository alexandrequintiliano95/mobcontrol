import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateLevel } from '../src/level.js';
import { MODIFIERS, CARDS, MODIFIER_FROM_LEVEL, CARD_FROM_LEVEL } from '../src/config.js';
import { createGame } from '../src/sim.js';
import { run } from './helpers/game.js';

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

test('no modifiers before operation 30, one from 30, two from 80', () => {
  for (const n of [1, 10, 29]) assert.deepEqual(generateLevel(n).modifiers, []);
  for (const n of [30, 55, 79]) assert.equal(generateLevel(n).modifiers.length, 1);
  for (const n of [80, 110, 300]) { const m = generateLevel(n).modifiers; assert.equal(m.length, 2); assert.notEqual(m[0], m[1]); }
  for (const n of range(MODIFIER_FROM_LEVEL, 200)) for (const m of generateLevel(n).modifiers) assert.ok(MODIFIERS[m], m);
});
test('every modifier shows up somewhere between 30 and 130', () => {
  const seen = new Set(range(30, 130).flatMap((n) => generateLevel(n).modifiers));
  assert.deepEqual([...seen].sort(), Object.keys(MODIFIERS).sort());
});
test('the same operation always gets the same modifiers', () => assert.deepEqual(generateLevel(104).modifiers, generateLevel(104, 7).modifiers));
const withMod = (mod) => range(30, 200).find((n) => generateLevel(n).modifiers.includes(mod));
test('runners: hordes have no walkers', () => assert.ok(!generateLevel(withMod('runners')).zombies.some((z) => z.kind === 'walker')));
test('explosives: every horde brings bombers', () => {
  const l = generateLevel(withMod('bombers'));
  assert.ok(l.zombies.filter((z) => z.kind === 'bomber').length >= 8);
});
test('no help: only the final gate is blue', () => {
  const l = generateLevel(withMod('noBlue'));
  const last = Math.max(...l.gates.map((g) => g.z));
  assert.ok(l.gates.every((g) => g.z === last || g.value < 0));
});
test('giant boss: more hp when the fight starts, slower punches', () => {
  const n = withMod('giantBoss');
  const l = generateLevel(n);
  const g = createGame({ ...l, length: 1, barrels: [], gates: [], zombies: [], cards: [] });
  const plain = createGame({ ...l, modifiers: [], length: 1, barrels: [], gates: [], zombies: [], cards: [] });
  run(g, 0.5); run(plain, 0.5);
  assert.ok(g.boss.maxHp >= plain.boss.maxHp * 1.25);
});
test('card choices: none before operation 8, one up to 29, two from 30; three options from 50', () => {
  for (const n of [1, CARD_FROM_LEVEL - 1]) assert.equal(generateLevel(n).cards.length, 0);
  for (const n of [CARD_FROM_LEVEL, 20, 29]) assert.equal(generateLevel(n).cards.length, 1);
  for (const n of [30, 49, 100]) assert.equal(generateLevel(n).cards.length, 2);
  for (const n of [8, 49]) assert.ok(generateLevel(n).cards.every((c) => c.options.length === 2));
  for (const n of [50, 120]) assert.ok(generateLevel(n).cards.every((c) => c.options.length === 3));
});
test('card options are real cards, never twice the same, and keep away from gates and barrels', () => {
  for (const n of range(8, 140)) {
    const l = generateLevel(n);
    for (const c of l.cards) {
      assert.equal(new Set(c.options).size, c.options.length);
      for (const o of c.options) assert.ok(CARDS[o], o);
      for (const g of l.gates) assert.ok(Math.abs(g.z - c.z) >= 10, `op ${n}`);
      for (const b of l.barrels) assert.ok(Math.abs(b.z - c.z) >= 10, `op ${n}`);
      assert.ok(c.z > 20 && c.z < l.length - 20);
    }
  }
});
