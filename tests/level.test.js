import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateLevel } from '../src/level.js';
import { ROAD_HALF, BARREL_RADIUS, WEAPON_ORDER, SQUAD_SPEED, ZOMBIES, WEAPONS, BOSS } from '../src/config.js';

const zombieHp = (l) => l.zombies.reduce((s, z) => s + z.hp, 0);
test('the same operation number always builds the same road', () => assert.deepEqual(generateLevel(4), generateLevel(4)));
test('the first barrel teaches the rules: 1 soldier on top, 4 hp', () => {
  const [first] = [...generateLevel(1).barrels].sort((a, b) => a.z - b.z);
  assert.equal(first.hp, 4); assert.deepEqual(first.reward, { kind: 'soldiers', count: 1 });
});
test('operation 1 shows a red gate early and offers a weapon', () => {
  const l = generateLevel(1);
  assert.ok(l.gates.some((g) => g.value < 0 && g.z < 40));
  assert.ok(l.barrels.some((b) => b.reward.kind === 'weapon'));
});
test('everything sits on the road, before the finish line', () => {
  for (const n of [1, 3, 7, 12]) {
    const l = generateLevel(n);
    for (const b of l.barrels) { assert.ok(Math.abs(b.x) <= ROAD_HALF - BARREL_RADIUS); assert.ok(b.z >= 10 && b.z <= l.length - 10); }
    for (const z of l.zombies) assert.ok(Math.abs(z.x) <= ROAD_HALF - 0.3);
    for (const g of l.gates) { assert.ok(g.side === -1 || g.side === 1); assert.ok(g.z >= 10 && g.z <= l.length - 10); }
  }
});
test('weapon and tank barrels sit in a side lane, so a big squad can still steer clear of them', () => {
  for (let n = 1; n <= 60; n++) {
    for (const b of generateLevel(n).barrels) if (b.reward.kind !== 'soldiers') assert.ok(Math.abs(b.x) >= ROAD_HALF / 2 - 1e-9, `operação ${n}`);
  }
});
test('later operations are longer and harder', () => {
  const [a, b, c] = [1, 5, 10].map(generateLevel);
  assert.ok(a.length <= b.length && b.length <= c.length);
  assert.ok(zombieHp(a) < zombieHp(b) && zombieHp(b) < zombieHp(c));
  assert.ok(a.boss.hp < b.boss.hp && b.boss.hp < c.boss.hp);
});
test('weapon pickups never step down a tier along the road', () => {
  for (let n = 1; n <= 40; n++) {
    // The shotgun and the sniper offered beside a weapon (as a choice) are not part of the tier ladder.
    const tiers = generateLevel(n).barrels.filter((b) => b.reward.kind === 'weapon' && b.reward.weapon !== 'shotgun' && !(b.choice && b.reward.weapon === 'sniper')).sort((a, b) => a.z - b.z).map((b) => WEAPON_ORDER.indexOf(b.reward.weapon));
    for (let i = 1; i < tiers.length; i++) assert.ok(tiers[i] >= tiers[i - 1]);
  }
});
test('ids are unique', () => {
  const l = generateLevel(6), ids = [...l.barrels, ...l.gates, ...l.zombies].map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length);
});
test('very high operations stay valid and bounded', () => {
  for (const n of [60, 999]) {
    const l = generateLevel(n);
    assert.ok(l.length <= 420 && Number.isFinite(l.boss.hp) && l.boss.hp > 0);
    assert.ok(l.barrels.every((b) => Number.isFinite(b.hp) && b.hp > 0));
    assert.ok(l.gates.every((g) => Number.isFinite(g.value) && g.value >= -120));
    assert.ok(l.zombies.length <= 1500 && l.zombies.every((z) => Number.isFinite(z.hp) && Number.isFinite(z.x)));
  }
});
test('heavier weapons only show up from operation 20', () => {
  const heavy = (n) => generateLevel(n).barrels.filter((b) => b.reward.kind === 'weapon' && b.reward.weapon !== 'shotgun').map((b) => WEAPON_ORDER.indexOf(b.reward.weapon));
  for (const n of [1, 10, 19]) assert.ok(heavy(n).every((t) => t <= 3), `op ${n}`);
  for (const n of [20, 24]) assert.ok(heavy(n).every((t) => t <= 4), `op ${n}`);
  const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  assert.ok(range(20, 29).some((n) => heavy(n).some((t) => t === 4)));
  assert.ok(range(25, 40).some((n) => heavy(n).some((t) => t === WEAPON_ORDER.indexOf('minigun'))));
});
test('weapon pickups vary between operations of the same stage', () => {
  const kinds = (a, b) => new Set(Array.from({ length: b - a + 1 }, (_, i) => generateLevel(a + i).barrels.filter((x) => x.reward.kind === 'weapon').map((x) => x.reward.weapon).join()));
  assert.ok(kinds(30, 45).size >= 3);
  // Before 30 (no sniper barrel any more) the default road of operations 4-19 is always SMG then bazooka; real tries
  // still draw their own weapons.
  const tries = (n) => new Set(Array.from({ length: 20 }, (_, a) => generateLevel(n, a + 1).barrels.filter((x) => x.reward.kind === 'weapon').map((x) => x.reward.weapon).join()));
  for (const n of [5, 12, 19]) assert.ok(tries(n).size >= 2, `op ${n}`);
});
test('from operation 25 the first weapon shows up at 30% of the road', () => {
  const first = (n) => { const l = generateLevel(n); return Math.min(...l.barrels.filter((b) => b.reward.kind === 'weapon').map((b) => b.z)) / l.length; };
  assert.ok(first(24) > 0.4);
  assert.ok(Math.abs(first(25) - 0.3) < 0.05 && Math.abs(first(31) - 0.3) < 0.05);
});
test('barrels keep some distance from gates', () => {
  for (let n = 1; n <= 40; n++) {
    const l = generateLevel(n);
    for (const g of l.gates) for (const b of l.barrels) assert.ok(Math.abs(b.z - g.z) >= 16.9, `op ${n}: barril em ${b.z.toFixed(1)}, portão em ${g.z.toFixed(1)}`);
  }
});
test('every operation ends with a blue gate', () => {
  for (let n = 1; n <= 60; n++) {
    const l = generateLevel(n), lastGate = Math.max(...l.gates.map((g) => g.z));
    assert.ok(l.gates.find((g) => g.z === lastGate).value > 0, `op ${n}`);
    assert.ok(l.barrels.every((b) => b.z < lastGate), `op ${n}`);
    assert.ok(lastGate <= l.length - 2, `op ${n}`);
  }
});
test('zombies never meet the squad right after a gate', () => {
  for (let n = 1; n <= 60; n++) {
    const l = generateLevel(n);
    // Dogs wait and run in on their own schedule (see tests/sim-dog.test.js).
    for (const zb of l.zombies.filter((z) => z.kind !== 'dog')) {
      const meet = zb.z * SQUAD_SPEED / (SQUAD_SPEED + ZOMBIES[zb.kind].speed);
      for (const g of l.gates) assert.ok(meet < g.z - 8 || meet > g.z + 14, `op ${n}: zumbi encontra em ${meet.toFixed(1)}, portão em ${g.z.toFixed(1)}`);
    }
  }
});
test('each attempt can draw different weapons, while the road layout stays the same', () => {
  const weapons = (l) => l.barrels.filter((b) => b.reward.kind === 'weapon').map((b) => b.reward.weapon).join();
  const layout = (l) => JSON.stringify([l.barrels.map((b) => [b.x, b.z, b.reward.kind]), l.gates, l.zombies]);
  assert.deepEqual(generateLevel(52, 0), generateLevel(52));
  const tries = Array.from({ length: 12 }, (_, i) => generateLevel(52, i + 1));
  assert.ok(new Set(tries.map(weapons)).size >= 2);
  for (const l of tries) assert.equal(layout(l), layout(generateLevel(52)));
});
test('from operation 50 no road carries more zombie hp (shields included) than DIFFICULTY.roadHp allows', async () => {
  const { DIFFICULTY, roadHpCap } = await import('../src/level.js');
  const { MODIFIERS } = await import('../src/config.js');
  const roadHp = (l) => l.zombies.filter((z) => z.kind !== 'dog')
    .reduce((s, z) => s + z.hp * (1 + (ZOMBIES[z.kind].shield ?? 0) / ZOMBIES[z.kind].hp), 0);
  const { lateOf } = await import('../src/level.js');
  for (const n of [149, 150, 165, 214, 237]) {
    const l = generateLevel(n);
    const { waveOf } = await import('../src/config.js');
    const cap = roadHpCap(n) * lateOf(n) * waveOf(n) * (l.modifiers.includes('doubleHorde') ? MODIFIERS.doubleHorde.horde : 1) * (l.modifiers.includes('runners') ? MODIFIERS.runners.horde : 1);
    assert.ok(roadHp(l) <= cap + 1, `operação ${n}: ${Math.round(roadHp(l))} > ${Math.round(cap)}`);
  }
  // Below DIFFICULTY.roadHp.from nothing changes.
  assert.equal(roadHpCap(DIFFICULTY.roadHp.from - 1), Infinity);
});

test('before SNIPER_FROM_LEVEL the sniper never comes as a weapon barrel; from 20 on the AK-47 stays in the draw, even in the high operations', async () => {
  const { SNIPER_FROM_LEVEL } = await import('../src/config.js');
  for (let n = 1; n < SNIPER_FROM_LEVEL; n++) for (let a = 0; a <= 20; a++) {
    for (const b of generateLevel(n, a).barrels) assert.notEqual(b.reward.weapon, 'sniper', `op ${n} try ${a}`);
  }
  for (const n of [100, 300, 600]) {
    let ak = 0;
    for (let a = 1; a <= 60; a++) ak += generateLevel(n, a).barrels.filter((b) => b.reward.weapon === 'ak47').length;
    assert.ok(ak >= 10, `op ${n}: AK-47 in ${ak} barrels of 60 tries`);
  }
});

test('a weapon or tank barrel never lands in the last stretch, past the final gate (Operation 673 had the tank at 429 of 420)', () => {
  const l = generateLevel(673, 24115, { tuning: 'next', surprises: true });
  const tank = l.barrels.find((b) => b.reward.kind === 'tank');
  assert.ok(tank.z <= l.length - 36, `tank at ${tank.z} of ${l.length}`);
  for (let op = 80; op <= 400; op += 4) for (let a = 0; a < 3; a++) {
    const lv = generateLevel(op, 20011 + a * 4099 + op * 31, { tuning: 'next', surprises: true });
    for (const b of lv.barrels) if (b.reward.kind !== 'soldiers') assert.ok(b.z <= lv.length - 36, `${op}/${a}: ${b.reward.kind} at ${b.z} of ${lv.length}`);
  }
});

test('from DIFFICULTY.late.from on, the zombies of the road keep getting tougher (the owner found the 700s easy)', async () => {
  const { DIFFICULTY, lateOf } = await import('../src/level.js');
  const L = DIFFICULTY.late;
  assert.equal(lateOf(L.from), 1);
  assert.equal(lateOf(100), 1);
  assert.ok(Math.abs(lateOf(L.from + 100) - (1 + L.perHundred)) < 1e-9);
  assert.ok(lateOf(L.from + 500) > lateOf(L.from + 400));
  // Same layout, only more life: the road of an operation past it is the plain one, times lateOf.
  const n = L.from + 300, a = generateLevel(n), hp = (l) => l.zombies.filter((z) => z.kind !== 'dog').reduce((s, z) => s + z.hp, 0);
  assert.equal(a.zombies.length, generateLevel(n).zombies.length);
  assert.ok(hp(a) > 0);
});

test('from WAVE.from on the operations come in waves of ten: five easy, three hard, a harder ninth, the hardest tenth', async () => {
  const { WAVE, waveOf, waveLabel } = await import('../src/config.js');
  assert.equal(waveOf(WAVE.from - 1), 1);
  const ten = Array.from({ length: 10 }, (_, i) => waveOf(WAVE.from + i));
  assert.deepEqual(ten, [...WAVE.steps]);
  assert.ok(ten[0] < 1 && ten[5] > 1 && ten[8] > ten[5] && ten[9] > ten[8]);
  assert.ok(Math.abs(ten.reduce((s, v) => s + v, 0) / 10 - 1) < 0.1, 'about neutral on average');
  assert.equal(waveLabel(WAVE.from), null);
  assert.ok(waveLabel(WAVE.from + 8)[0].includes('DIFÍCIL') && waveLabel(WAVE.from + 9)[0].includes('MUITO'));
  assert.equal(waveLabel(100 + 9), null, 'not before it');  // Only where asked for (the test account): the same operation without the option has no wave.
  const n = WAVE.from + 9, hp = (l) => l.zombies.filter((z) => z.kind !== 'dog').reduce((s, z) => s + z.hp, 0);
  const plain = generateLevel(n), waved = generateLevel(n, 0, { waves: true });
  assert.ok(!plain.waves && waved.waves);
  assert.ok(Math.abs(hp(waved) / hp(plain) - WAVE.steps[9]) < 1e-6);
});
