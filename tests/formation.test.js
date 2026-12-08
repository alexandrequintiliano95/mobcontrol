import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formationOffsets, formationHalfWidth, formationRadius, platoonCount, platoonOf } from '../src/formation.js';
import { ROAD_HALF, SOLDIER_RADIUS, FORMATION_SPACING, MAX_SOLDIERS, PLATOON } from '../src/config.js';

const spots = (n) => [...new Map(formationOffsets(n).map((o) => [`${o.x},${o.z}`, o])).values()];

test('a lone soldier stands at the squad center', () => assert.deepEqual(formationOffsets(1), [{ x: 0, z: 0 }]));
test('small squads keep their places as they grow', () => {
  assert.equal(formationOffsets(19).length, 19);
  assert.deepEqual(formationOffsets(10), formationOffsets(19).slice(0, 10));
});
test('every 10 soldiers past the first 10 merge into a platoon that shares one spot', () => {
  assert.equal(platoonCount(19), 0);
  assert.equal(platoonCount(20), 1);
  assert.equal(platoonCount(29), 1);
  assert.equal(platoonCount(300), 29);
  const offs = formationOffsets(57);
  for (let k = 0; k < platoonCount(57); k++) {
    const group = offs.slice(k * 10, k * 10 + 10);
    assert.ok(group.every((o) => o === group[0]), `pelotão ${k}`);
  }
  assert.equal(platoonOf(9, 57), 0);
  assert.equal(platoonOf(39, 57), 3);
  assert.equal(platoonOf(40, 57), -1);
});
test('300 soldiers take about 40 spots, so the squad stays small', () => {
  assert.equal(spots(300).length, 29 + 10);
  assert.ok(formationRadius(300) < 4);
});
test('figures never overlap', () => {
  for (const n of [2, 10, 19, 20, 60, 150, 300]) {
    const p = platoonCount(n), offs = formationOffsets(n);
    const figures = [];
    offs.forEach((o, i) => { if (i >= p * 10 || i % 10 === 0) figures.push({ ...o, r: i < p * 10 ? PLATOON.radius : SOLDIER_RADIUS }); });
    for (let i = 0; i < figures.length; i++) for (let j = i + 1; j < figures.length; j++) {
      const a = figures[i], b = figures[j], d = Math.hypot(a.x - b.x, a.z - b.z);
      const min = a.r === SOLDIER_RADIUS && b.r === SOLDIER_RADIUS ? FORMATION_SPACING : a.r + b.r;
      assert.ok(d >= min - 1e-9, `n=${n} d=${d}`);
    }
  }
});
test('every squad size up to MAX_SOLDIERS fits on the road', () => {
  for (let n = 1; n <= MAX_SOLDIERS; n++) assert.ok(formationHalfWidth(n) <= ROAD_HALF - SOLDIER_RADIUS + 1e-9);
});
test('half width and radius cover every figure', () => {
  const p = formationOffsets(40);
  assert.ok(formationHalfWidth(40) >= Math.max(...p.map((o) => Math.abs(o.x))));
  assert.ok(formationRadius(40) >= Math.max(...p.map((o) => Math.hypot(o.x, o.z))));
});
test('counts outside 0..MAX_SOLDIERS are clamped', () => {
  assert.deepEqual(formationOffsets(0), []);
  assert.equal(formationOffsets(MAX_SOLDIERS + 50).length, MAX_SOLDIERS);
});
test('a full squad stays narrow enough to reach the side lanes of a three-way card', () => {
  const limit = ROAD_HALF - formationHalfWidth(MAX_SOLDIERS) - SOLDIER_RADIUS;
  assert.ok(limit > (2 * ROAD_HALF) / 3 - ROAD_HALF + 1, `the squad center only reaches x=${limit}`);
});
