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
test('runners: most common zombies run (the last ones, that would start past the boss, walk)', () => {
  const z = generateLevel(withMod('runners')).zombies;
  assert.ok(z.filter((x) => x.kind === 'runner').length > z.filter((x) => x.kind === 'walker').length);
});
test('explosives: every horde brings bombers', () => {
  const l = generateLevel(withMod('bombers'));
  assert.ok(l.zombies.filter((z) => z.kind === 'bomber').length >= 5);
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

test('up to operation 30 nothing changes; from 31 the pressure grows step by step, up to a cap', async () => {
  const { DIFFICULTY } = await import('../src/level.js');
  for (const n of [1, 15, 30]) assert.equal(generateLevel(n).pressure, 1, `op ${n}`);
  const p = [31, 50, 80, 120, 300].map((n) => generateLevel(n).pressure);
  assert.ok(p[0] > 1, `op 31: ${p[0]}`);
  for (let i = 1; i < p.length; i++) assert.ok(p[i] >= p[i - 1], p.join());
  assert.ok(p.at(-1) <= DIFFICULTY.pressure.max + 1e-9);
});
test('the pressure makes the hordes bigger and the boss tougher', () => {
  const g = createGame({ ...generateLevel(90), length: 1, barrels: [], gates: [], zombies: [], cards: [] });
  const plain = createGame({ ...generateLevel(90), pressure: 1, length: 1, barrels: [], gates: [], zombies: [], cards: [] });
  run(g, 0.5); run(plain, 0.5);
  assert.ok(g.boss.maxHp > plain.boss.maxHp * 1.05, `${g.boss.maxHp} vs ${plain.boss.maxHp}`);
});
test('runners that would start past the boss become walkers instead of vanishing', () => {
  const runnersOps = range(30, 120).filter((n) => generateLevel(n).modifiers.includes('runners'));
  const total = (n) => generateLevel(n).zombies.filter((z) => z.kind !== 'dog').reduce((s, z) => s + z.hp, 0);
  const others = range(30, 120).filter((n) => !generateLevel(n).modifiers.includes('runners') && !generateLevel(n).modifiers.includes('doubleHorde'));
  const avg = (ops) => ops.reduce((s, n) => s + total(n), 0) / ops.length;
  assert.ok(avg(runnersOps) > avg(others) * 0.5, `runners ${avg(runnersOps)} vs others ${avg(others)}`);
  // The last stretch of the road still has zombies in a runners operation.
  for (const n of runnersOps.slice(0, 5)) {
    const l = generateLevel(n);
    assert.ok(l.zombies.some((z) => z.z * 7 / (7 + 1.6) > l.length * 0.7), `op ${n}`);
  }
});
test('from operation 30 the road has two weapon barrels before the tank', () => {
  for (let n = 30; n <= 150; n += 7) {
    const l = generateLevel(n);
    const weapons = new Set(l.barrels.filter((b) => b.reward.kind === 'weapon').map((b) => b.choice ?? b.id));
    assert.ok(weapons.size >= 2, `op ${n}: ${weapons.size}`);
    const tank = l.barrels.find((b) => b.reward.kind === 'tank');
    assert.ok(tank && l.barrels.filter((b) => b.reward.kind === 'weapon').every((b) => b.z < tank.z), `op ${n}`);
  }
});

test('every try the two drawn weapons differ (unless the second repeats the first), and from operation 30 the choice beside the first is Sniper or Shotgun at random', () => {
  for (const n of [35, 60, 100, 143]) {
    const twins = new Set();
    for (let a = 1; a <= 120; a++) {
      const l = generateLevel(n, a);
      const weapons = l.barrels.filter((b) => b.reward.kind === 'weapon' && !b.choice);
      const pair = l.barrels.filter((b) => b.choice);
      const main = l.barrels.filter((b) => b.reward.kind === 'weapon' && (!b.choice || pair.indexOf(b) === 0));
      const drawn = [...main.map((b) => b.reward.weapon)];
      // Different, except when the second repeats the first (extra ammo, WEAPON_BARREL.repeatChance of the tries).
      assert.ok(new Set(drawn).size === drawn.length || (drawn.length === 2 && drawn[0] === drawn[1]), `op ${n} try ${a}: ${drawn}`);
      twins.add(pair.at(-1)?.reward.weapon);
      assert.equal(weapons.length + pair.length, 3, `op ${n}`);
    }
    assert.deepEqual([...twins].sort(), ['shotgun', 'sniper'], `op ${n}`);
  }
});

test('a blue gate never gives more than BLUE_GATE_MAX soldiers', async () => {
  const { BLUE_GATE_MAX } = await import('../src/config.js');
  assert.equal(BLUE_GATE_MAX, 80);
  for (const n of [150, 250, 300, 400]) for (const a of [0, 3, 9]) {
    for (const g of generateLevel(n, a).gates) assert.ok(g.value <= BLUE_GATE_MAX, `op ${n}: ${g.value}`);
  }
});

test('a red gate takes at most RED_GATE_MAX soldiers', async () => {
  const { RED_GATE_MAX } = await import('../src/config.js');
  assert.equal(RED_GATE_MAX, 120);
  let deepest = 0;
  for (const n of [60, 120, 200, 300]) for (const g of generateLevel(n).gates) deepest = Math.min(deepest, g.value);
  assert.equal(deepest, -RED_GATE_MAX);
});

test('the blue gate right before the boss gives at most FINAL_GATE_MAX', async () => {
  const { FINAL_GATE_MAX } = await import('../src/config.js');
  assert.equal(FINAL_GATE_MAX, 80);
  for (const n of [5, 60, 150, 300]) {
    const l = generateLevel(n);
    const last = l.gates.reduce((a, g) => (g.z > a.z ? g : a));
    assert.ok(last.value > 0 && last.value <= FINAL_GATE_MAX, `op ${n}: ${last.value}`);
  }
});

test('besides the one before the boss, an operation has at most one blue gate, worth at most BLUE_GATE_MAX (80)', async () => {
  const { BLUE_GATE_MAX } = await import('../src/config.js');
  assert.equal(BLUE_GATE_MAX, 80);
  for (let n = 1; n <= 400; n += 3) {
    const l = generateLevel(n);
    const last = l.gates.reduce((a, g) => (g.z > a.z ? g : a));
    const blues = l.gates.filter((g) => g !== last && g.value > 0);
    assert.ok(blues.length <= 1, `op ${n}: ${blues.map((g) => g.value)}`);
    assert.ok(blues.every((g) => g.value <= BLUE_GATE_MAX));
  }
});

test('in about 1 of every 3 tries the second weapon barrel repeats the first (extra ammo if it was taken)', async () => {
  const { WEAPON_BARREL } = await import('../src/config.js');
  assert.ok(WEAPON_BARREL.repeatChance > 0.3 && WEAPON_BARREL.repeatChance < 0.36);
  let same = 0;
  const tries = 300;
  for (let a = 1; a <= tries; a++) {
    const l = generateLevel(60, a);
    const pair = l.barrels.filter((b) => b.choice);
    const w = l.barrels.filter((b) => b.reward.kind === 'weapon' && (!b.choice || pair.indexOf(b) === 0)).sort((x, y) => x.z - y.z).map((b) => b.reward.weapon);
    if (w.length >= 2 && w[0] === w[1]) same++;
  }
  assert.ok(same > tries * 0.22 && same < tries * 0.45, `${same} of ${tries}`);
});

test('no stretch of road goes long without zombies (barrels, cards and gates in a row used to leave 30 s empty)', async () => {
  const { SQUAD_SPEED } = await import('../src/config.js');
  for (let n = 20; n <= 400; n += 7) {
    const l = generateLevel(n);
    const zs = l.zombies.filter((z) => z.kind !== 'dog').map((z) => z.z).sort((a, b) => a - b);
    let worst = 0;
    for (let i = 1; i < zs.length; i++) worst = Math.max(worst, zs[i] - zs[i - 1]);
    assert.ok(worst / SQUAD_SPEED < 20, `op ${n}: ${(worst / SQUAD_SPEED).toFixed(1)} s`);
  }
});

test('from operation FINAL_GATE_LATE.from on, the blue gate right before the boss gives FINAL_GATE_LATE.value', async () => {
  const { FINAL_GATE_LATE } = await import('../src/config.js');
  assert.deepEqual({ ...FINAL_GATE_LATE }, { from: 450, value: 100 });
  for (const n of [450, 488, 600]) {
    const last = generateLevel(n).gates.at(-1);
    assert.equal(last.value, 100, `op ${n}`);
  }
  assert.ok(generateLevel(449).gates.at(-1).value <= 80);
});
