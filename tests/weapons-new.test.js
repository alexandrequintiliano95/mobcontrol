import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WEAPONS, WEAPON_ORDER, WEAPON_FROM, weaponDps } from '../src/config.js';
import { generateLevel } from '../src/level.js';

const drawn = (n, tries = 40) => {
  const set = new Set();
  for (let a = 1; a <= tries; a++) for (const b of generateLevel(n, a).barrels) if (b.reward.kind === 'weapon') set.add(b.reward.weapon);
  return set;
};

test('two new weapons for the high operations: flamethrower from 60 and laser from 100', () => {
  assert.deepEqual(WEAPON_ORDER.slice(-2), ['flame', 'laser']);
  assert.equal(WEAPON_FROM.flame, 60);
  assert.equal(WEAPON_FROM.laser, 100);
  for (const id of ['flame', 'laser']) {
    assert.ok(WEAPONS[id].label);
    // In the same league as the minigun, so the tuning of the high operations holds.
    const dps = weaponDps(WEAPONS[id]), mini = weaponDps(WEAPONS.minigun);
    assert.ok(dps > mini * 0.55 && dps < mini * 1.25, `${id} ${dps}`);
  }
  assert.ok(WEAPONS.flame.range < 20 && WEAPONS.flame.pierce >= 3, 'short reach, burns through a few');
  assert.ok(WEAPONS.laser.pierce >= 99 && WEAPONS.laser.range >= 25, 'goes through the whole horde');
});

test('they only show up on the road from their operation on', () => {
  for (const n of [40, 59]) { const w = drawn(n); assert.ok(!w.has('flame') && !w.has('laser'), `op ${n}`); }
  for (const n of [60, 80, 99]) { const w = drawn(n); assert.ok(w.has('flame') && !w.has('laser'), `op ${n}`); }
  for (const n of [100, 160]) { const w = drawn(n); assert.ok(w.has('laser'), `op ${n}`); }
});
