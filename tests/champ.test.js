import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placePoints, champStandings, weekOf, weekDays, champPrize } from '../src/champ.js';
import { CHAMP } from '../src/config.js';
import { winCoins } from '../src/progress.js';

test('points by the final place of the day', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(placePoints), [100, 85, 70, 60, 50]);
  for (const p of [6, 10]) assert.equal(placePoints(p), 40);
  for (const p of [11, 20]) assert.equal(placePoints(p), 25);
  assert.equal(placePoints(21), 10);
  assert.equal(placePoints(400), 10);
});

test('the week runs Monday to Sunday (Brasília days)', () => {
  assert.equal(weekOf('2026-12-21'), '2026-12-21'); // a Monday
  assert.equal(weekOf('2026-12-27'), '2026-12-21'); // its Sunday
  assert.equal(weekOf('2026-12-28'), '2026-12-28');
  assert.equal(weekOf('2027-01-01'), '2026-12-28');
  assert.deepEqual(weekDays('2026-12-21'), ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27']);
});

// A day's board: ids from first to last (the score order is the server's; only the places matter here).
const day = (d, ids) => ({ day: d, board: ids.map((id, i) => ({ id, score: 1000 - i * 10 + 0.5 })) });

test('only the best four days count, and every day shows what it gave', () => {
  const days = [
    day('2026-12-21', ['ana', 'bia']), day('2026-12-22', ['bia', 'ana']), day('2026-12-23', ['bia', 'ana']),
    day('2026-12-24', ['bia', 'ana']), day('2026-12-25', ['ana', 'bia']), day('2026-12-26', ['ana', 'bia']),
  ];
  const rows = champStandings(days);
  const ana = rows.find((r) => r.id === 'ana'), bia = rows.find((r) => r.id === 'bia');
  // Ana: 100, 85, 85, 85, 100, 100 -> best four 100+100+100+85.
  assert.equal(ana.total, 385);
  assert.equal(ana.days.length, 6);
  assert.equal(ana.days.filter((d) => d.counted).length, 4);
  assert.equal(bia.total, 100 * 3 + 85);
  assert.deepEqual(ana.days[0], { day: '2026-12-21', place: 1, points: 100, counted: true });
});

test('ties: more first places, then seconds, then thirds, then who got there first', () => {
  // Same total (185): Ana with a first and a second, Bia also; more firsts wins.
  let rows = champStandings([day('d1', ['ana', 'bia', 'caio']), day('d2', ['bia', 'ana', 'caio'])]);
  assert.equal(rows[0].total, rows[1].total);
  // Ana and Bia both have one 1st and one 2nd; Bia got her total on the same last day... first by when it was reached.
  assert.deepEqual(rows.map((r) => r.id).slice(0, 2).sort(), ['ana', 'bia']);
  // More firsts beats the same total made of other places: 100+40 (140) vs 70+70 (140).
  const many = Array.from({ length: 10 }, (_, i) => `x${i}`);
  rows = champStandings([day('d1', ['ana', 'z1', 'bia', ...many]), day('d2', ['z2', 'z3', 'bia', 'q1', 'q2', 'ana'])]);
  const a = rows.find((r) => r.id === 'ana'), b = rows.find((r) => r.id === 'bia');
  assert.equal(a.total, 140); assert.equal(b.total, 140);
  assert.ok(rows.indexOf(a) < rows.indexOf(b));
  // Same total, same places: who reached it on an earlier day stays ahead.
  rows = champStandings([day('d1', ['ana', 'z1']), day('d2', ['z2', 'z3']), day('d3', ['bia', 'z4'])]);
  assert.ok(rows.findIndex((r) => r.id === 'ana') < rows.findIndex((r) => r.id === 'bia'));
  // Same day too: who got there first that day (the higher fraction on the board).
  rows = champStandings([{ day: 'd1', board: [{ id: 'z', score: 500.2 }, { id: 'ana', score: 300.9 }, { id: 'bia', score: 300.1 }] },
    { day: 'd2', board: [{ id: 'bia', score: 500.2 }, { id: 'z', score: 300.9 }, { id: 'ana', score: 300.1 }] },
    { day: 'd3', board: [{ id: 'ana', score: 500.9 }, { id: 'bia', score: 300.9 }, { id: 'z', score: 300.1 }] }]);
  assert.deepEqual(rows.map((r) => r.place), [1, 2, 3]);
});

test('the prizes are counted in three-star wins of the winner\'s own operation', () => {
  assert.equal(champPrize(0, 591), CHAMP.prizes[0] * winCoins(591, 3));
  assert.equal(champPrize(2, 300), CHAMP.prizes[2] * winCoins(300, 3));
  // A low operation still gets what operation `minOp` would.
  assert.equal(champPrize(0, 20), CHAMP.prizes[0] * winCoins(CHAMP.minOp, 3));
  assert.equal(champPrize(3, 500), 0);
});
