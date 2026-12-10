import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, addSoldiers } from '../src/sim.js';
import { THEMES } from '../src/config.js';
import { generateLevel, generateBonus, themeOf } from '../src/level.js';
import { emptyLevel, run, eventsOf } from './helpers/game.js';

test('the scenery changes every 50 operations: desert/city, then snow, forest and military base, and over again', () => {
  assert.equal(themeOf(1), 'desert'); assert.equal(themeOf(2), 'city'); assert.equal(themeOf(50), 'city');
  assert.equal(themeOf(51), 'snow'); assert.equal(themeOf(100), 'snow');
  assert.equal(themeOf(101), 'forest'); assert.equal(themeOf(151), 'base'); assert.equal(themeOf(200), 'base');
  assert.equal(themeOf(201), 'desert'); assert.equal(themeOf(202), 'city'); assert.equal(themeOf(251), 'snow');
  for (const n of [1, 60, 120, 170, 210]) assert.equal(generateLevel(n).theme, themeOf(n));
  for (const t of ['snow', 'forest', 'base']) assert.ok(THEMES[t].label && THEMES[t].rule, t);
});
test('on snow the squad turns slower (ice)', () => {
  const ice = createGame(emptyLevel({ theme: 'snow' })), dry = createGame(emptyLevel());
  run(ice, 0.2, { targetX: 4 }); run(dry, 0.2, { targetX: 4 });
  assert.ok(ice.squad.x < dry.squad.x * 0.7, `${ice.squad.x} vs ${dry.squad.x}`);
});
test('in the forest the guns reach less far', () => {
  const far = (theme) => {
    const g = createGame(emptyLevel({ theme }));
    run(g, 1);
    return Math.max(...g.bullets.map((b) => b.range));
  };
  assert.ok(far('forest') < far(undefined) * 0.9);
});
test('the military base has mines on the road that blow up whoever steps on them', () => {
  const l = generateLevel(160);
  assert.equal(l.theme, 'base');
  assert.ok(l.mines.length >= 3);
  assert.equal(generateLevel(120).mines.length, 0);
  const g = createGame(emptyLevel({ mines: [{ x: 0, z: 6 }] }));
  addSoldiers(g, 29);
  run(g, 1.5, { targetX: 0 });
  assert.equal(eventsOf(g, 'mineBlast').length, 1);
  assert.ok(g.soldiers.length <= 30 - THEMES.base.mines.kills);
  const side = createGame(emptyLevel({ mines: [{ x: 4, z: 6 }] }));
  addSoldiers(side, 9);
  run(side, 1.5, { targetX: -3 });
  assert.equal(eventsOf(side, 'mineBlast').length, 0, 'going around a mine is safe');
});
test('the river bonus keeps its own look and has no mines', () => {
  const b = generateBonus(165);
  assert.equal(b.theme, 'river');
  assert.equal(b.mines.length, 0);
});

test('each try draws its scenery: from operation 51 any of the five, before that desert or city', () => {
  const seen = (n) => new Set(Array.from({ length: 60 }, (_, i) => generateLevel(n, i + 1).theme));
  assert.deepEqual([...seen(20)].sort(), ['city', 'desert']);
  assert.deepEqual([...seen(120)].sort(), ['base', 'city', 'desert', 'forest', 'snow']);
  // The same try always gets the same scenery, and mines come only with the military base.
  assert.equal(generateLevel(120, 7).theme, generateLevel(120, 7).theme);
  for (let a = 1; a <= 30; a++) {
    const l = generateLevel(120, a);
    assert.equal(l.mines.length > 0, l.theme === 'base');
  }
});
