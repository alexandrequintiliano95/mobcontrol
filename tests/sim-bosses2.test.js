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

test('from BOSS_LATER.fromLevel on the boss punches faster, more so the higher the operation (same life)', async () => {
  const { BOSS_LATER } = await import('../src/config.js');
  const lost = (number) => {
    const g = createGame(emptyLevel({ number, length: 1, boss: { hp: 1e9, kind: 'brute' } }));
    addSoldiers(g, 299);
    run(g, 12, { targetX: 0 });
    return eventsOf(g, 'soldierKilled').filter((e) => e.cause === 'boss').length;
  };
  const at = lost(BOSS_LATER.fromLevel), later = lost(BOSS_LATER.fromLevel + 300);
  assert.ok(at > 0);
  assert.ok(later > at * 1.2, `${at} -> ${later}`);
  assert.equal(lost(200), lost(BOSS_LATER.fromLevel), 'nothing changes up to it');
});

test('the jumper speeds up its punches in the high operations only part of the way (retreating does not get away from it)', async () => {
  const { BOSS_LATER } = await import('../src/config.js');
  const g = (kind, number) => createGame(emptyLevel({ number, length: 1, boss: { hp: 1e9, kind } }));
  const lost = (kind, number) => {
    const x = g(kind, number);
    addSoldiers(x, 299);
    run(x, 12, { targetX: 0 });
    return eventsOf(x, 'soldierKilled').filter((e) => e.cause === 'boss').length;
  };
  const at = BOSS_LATER.fromLevel, far = BOSS_LATER.fromLevel + 500;
  assert.ok(lost('jumper', far) > lost('jumper', at), 'it still gets harder');
  for (const k of ['jumper', 'summoner', 'armored']) assert.ok(BOSS_LATER.shares[k] > 0 && BOSS_LATER.shares[k] < 1, k);
  assert.equal(BOSS_LATER.shares.brute, undefined, 'the others get all of it');
});

test('the faster punches of the high operations stop growing at BOSS_LATER.max (the owner found it out of control)', async () => {
  const { BOSS_LATER } = await import('../src/config.js');
  const lost = (number, kind = 'brute') => {
    const g = createGame(emptyLevel({ number, length: 1, boss: { hp: 1e9, kind } }));
    addSoldiers(g, 299);
    run(g, 12, { targetX: 0 });
    return eventsOf(g, 'soldierKilled').filter((e) => e.cause === 'boss').length;
  };
  const top = BOSS_LATER.fromLevel + Math.ceil(((BOSS_LATER.max - 1) * 100) / BOSS_LATER.perHundred);
  assert.equal(lost(top + 500), lost(top));
  assert.equal(lost(top + 500, 'jumper'), lost(top, 'jumper'));
  assert.ok(lost(top) > lost(BOSS_LATER.fromLevel), 'it did grow up to there');
  assert.equal(BOSS_LATER.max, 2);
});

test('in the high operations the charger reaches the squad in seconds, so it is frailer and its punches do not speed up', async () => {
  const { BOSS_LATER, CHARGER_LATE } = await import('../src/config.js');
  const at = (number, kind) => createGame(emptyLevel({ number, length: 1, boss: { hp: 1000, kind } })).boss.maxHp;
  assert.equal(at(BOSS_LATER.fromLevel, 'charger'), 1000, 'nothing changes up to there');
  assert.equal(at(BOSS_LATER.fromLevel + 1, 'charger'), 1000 * CHARGER_LATE.hp);
  assert.equal(at(BOSS_LATER.fromLevel + 1, 'brute'), 1000);
  assert.equal(BOSS_LATER.shares.charger, 0);
});
