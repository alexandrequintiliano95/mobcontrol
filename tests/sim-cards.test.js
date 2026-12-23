import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, addSoldiers } from '../src/sim.js';
import { CARDS, ROAD_HALF } from '../src/config.js';
import { emptyLevel, run, eventsOf } from './helpers/game.js';

const card = (options, z = 10) => ({ id: 50, z, options });
const walker = (id, x, z, hp = 3) => ({ id, kind: 'walker', x, z, hp });

test('passing a card choice gives the option on the lane the squad is in', () => {
  const left = createGame(emptyLevel({ cards: [card(['fire', 'reinforce'])] }));
  run(left, 2, { targetX: -3 });
  assert.deepEqual(eventsOf(left, 'card').map((e) => e.card), ['fire']);
  const right = createGame(emptyLevel({ cards: [card(['fire', 'reinforce'])] }));
  run(right, 2, { targetX: 3 });
  assert.deepEqual(eventsOf(right, 'card').map((e) => e.card), ['reinforce']);
});
test('with three options the middle lane gets the middle one', () => {
  const g = createGame(emptyLevel({ cards: [card(['fire', 'fury', 'reinforce'])] }));
  run(g, 2, { targetX: 0 });
  assert.equal(eventsOf(g, 'card')[0].card, 'fury');
  const r = createGame(emptyLevel({ cards: [card(['fire', 'fury', 'reinforce'])] }));
  run(r, 2, { targetX: ROAD_HALF });
  assert.equal(eventsOf(r, 'card')[0].card, 'reinforce');
});
test('fire raises damage for a while, then wears off', () => {
  const g = createGame(emptyLevel({ cards: [card(['fire', 'fire'])] }));
  run(g, 3);
  assert.ok(g.bullets.length && g.bullets.every((b) => b.damage === CARDS.fire.damage));
  run(g, CARDS.fire.seconds + 1);
  assert.ok(g.bullets.every((b) => b.damage === 1));
});
test('Demolidor doubles the damage on barrels and gates for a while', () => {
  const barrel = () => ({ id: 7, x: 0, z: 22, hp: 1e6, reward: { kind: 'soldiers', amount: 1 } });
  const gate = () => ({ id: 8, side: 1, z: 25, value: 5 });
  const plain = createGame(emptyLevel({ barrels: [barrel()] })), demo = createGame(emptyLevel({ barrels: [barrel()], cards: [card(['demolish', 'demolish'], 1)] }));
  run(plain, 2); run(demo, 2);
  const hit = (g) => 1e6 - g.barrels[0].hp;
  assert.ok(hit(plain) > 0);
  assert.ok(Math.abs(hit(demo) - hit(plain) * CARDS.demolish.structure) < hit(plain) * 0.05, `${hit(demo)} vs ${hit(plain)}`);
  const pg = createGame(emptyLevel({ gates: [gate()] })), dg = createGame(emptyLevel({ gates: [gate()], cards: [card(['demolish', 'demolish'], 1)] }));
  run(pg, 1.5, { targetX: 2.5 }); run(dg, 1.5, { targetX: 2.5 });
  assert.ok(pg.gates[0].value > 5);
  assert.ok(dg.gates[0].value - 5 > (pg.gates[0].value - 5) * 1.8, `the gate rises twice as fast: ${dg.gates[0].value} vs ${pg.gates[0].value}`);
});
test('Caça-chefão waits for the boss, then the boss takes more damage', () => {
  const fight = (options) => {
    const g = createGame(emptyLevel({ length: 30, boss: { hp: 1e6 }, cards: options ? [card(options, 5)] : [] }));
    addSoldiers(g, 9);
    run(g, 12);
    return { g, hit: 1e6 - g.boss.hp };
  };
  const plain = fight(null), hunter = fight(['hunter', 'hunter']);
  assert.ok(plain.hit > 0);
  assert.equal(hunter.g.buffs.hunter ?? 0, 0, 'no timer: it is kept until the boss');
  assert.ok(hunter.g.hunter, 'kept for the fight');
  assert.ok(Math.abs(hunter.hit / plain.hit - CARDS.hunter.boss) < 0.05, `${hunter.hit} vs ${plain.hit}`);
});
test('fury fires more shots', () => {
  const a = createGame(emptyLevel()), b = createGame(emptyLevel({ cards: [card(['fury', 'fury'], 1)] }));
  addSoldiers(a, 9); addSoldiers(b, 9); run(a, 5); run(b, 5);
  assert.ok(b.shots > a.shots * 1.3);
});
test('the air strike wipes the zombies ahead, not those far away', () => {
  const g = createGame(emptyLevel({ cards: [card(['airstrike', 'airstrike'], 1)], zombies: [walker(1, 2, 20, 1e9), walker(2, -2, 30, 1e9), walker(3, 0, 300, 1e9)] }));
  run(g, 1.2);
  assert.equal(eventsOf(g, 'airStrike').length, 1);
  assert.deepEqual(g.zombies.map((z) => z.alive), [false, false, true]);
});
test('reinforcements add soldiers right away', () => {
  const g = createGame(emptyLevel({ cards: [card(['reinforce', 'reinforce'], 1)] }));
  addSoldiers(g, 39); run(g, 0.5);
  assert.equal(g.soldiers.length, 40 + Math.max(CARDS.reinforce.min, Math.round(40 * CARDS.reinforce.share)));
});
