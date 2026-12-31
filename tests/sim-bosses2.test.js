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

test('a boss the squad walks past has to turn around before it punches again, and never punches soldiers behind its back', async () => {
  const { BOSS } = await import('../src/config.js');
  const g = fight('brute');
  // Back off first, so the boss follows and ends up close to the end of the road.
  for (let i = 0; i < 60 * 20 && !(g.boss.engaged && g.boss.z < g.level.length - 3); i++) run(g, 1 / 60, { targetX: 0, targetDz: -BOSS.retreat });
  assert.ok(g.boss.engaged);
  assert.equal(g.boss.face, -1);
  // Step forward past it: the boss ends up behind the squad.
  for (let i = 0; i < 60 * 3 && g.boss.z > g.squad.z - 2; i++) run(g, 1 / 60, { targetX: g.boss.x, targetDz: BOSS.advance });
  assert.ok(g.boss.z < g.squad.z, `${g.boss.z} vs ${g.squad.z}`);
  g.events.length = 0;
  const hitBehind = () => eventsOf(g, 'soldierKilled').filter((e) => e.cause === 'boss' && (e.z - g.boss.z) * g.boss.face < -0.5);
  run(g, BOSS.turn * 0.8, { targetX: g.boss.x, targetDz: BOSS.advance });
  assert.equal(hitBehind().length, 0, 'nobody punched behind its back');
  assert.equal(g.boss.face, -1, 'still turning');
  run(g, BOSS.turn, { targetX: g.boss.x, targetDz: BOSS.advance });
  assert.equal(g.boss.face, 1, 'turned to face the squad');
  assert.equal(eventsOf(g, 'bossTurn').length, 1);
  g.events.length = 0;
  // Walking back into it, now it faces the squad: it punches again.
  run(g, 2, { targetX: g.boss.x, targetDz: -BOSS.retreat });
  assert.ok(eventsOf(g, 'soldierKilled').some((e) => e.cause === 'boss'), 'punches again once turned');
});

test('with the boss behind it the squad turns around (BOSS.turn without shooting) and shoots backward at it', async () => {
  const { BOSS } = await import('../src/config.js');
  const g = fight('brute');
  for (let i = 0; i < 60 * 20 && !(g.boss.engaged && g.boss.z < g.level.length - 3); i++) run(g, 1 / 60, { targetX: 0, targetDz: -BOSS.retreat });
  assert.equal(g.squad.face ?? 1, 1);
  for (let i = 0; i < 60 * 3 && g.boss.z > g.squad.z - 2; i++) run(g, 1 / 60, { targetX: g.boss.x, targetDz: BOSS.advance });
  assert.ok(g.boss.z < g.squad.z);
  run(g, BOSS.turn * 0.5, { targetX: g.boss.x, targetDz: BOSS.advance });
  assert.equal(g.squad.face ?? 1, 1, 'still turning');
  const shotsTurning = g.shots;
  run(g, 0.05, { targetX: g.boss.x, targetDz: BOSS.advance });
  assert.equal(g.shots, shotsTurning, 'no shooting while it turns');
  run(g, BOSS.turn, { targetX: g.boss.x, targetDz: BOSS.advance });
  assert.equal(g.squad.face, -1, 'facing back');
  const hp = g.boss.hp;
  run(g, 1, { targetX: g.boss.x, targetDz: BOSS.advance });
  assert.ok(g.boss.hp < hp, 'hits the boss behind it');
  assert.ok(g.bullets.every((b) => b.dir === -1), 'every bullet flies backward');
  // Walking back in front of it, the squad turns forward again.
  run(g, 3, { targetX: g.boss.x, targetDz: -BOSS.retreat });
  assert.equal(g.squad.face, 1);
});

test('from Operation 500 on the boss has 45% more life (the owner found the high operations easy, 2026-12-30)', async () => {
  const { BOSS_TOUGH, bossToughAt } = await import('../src/config.js');
  assert.equal(BOSS_TOUGH.from, 500);
  assert.equal(bossToughAt(499), 1);
  assert.equal(bossToughAt(500), 1.45);
  assert.equal(bossToughAt(900), 1.45);
  // The fight sizes the boss with it: same road and squad, numbered 499 and 500.
  const life = (number) => {
    const g = createGame(emptyLevel({ number, length: 1, boss: { hp: 1e5, kind: 'brute' } }));
    addSoldiers(g, 99);
    run(g, 0.3);
    return g.boss.maxHp;
  };
  const ratio = life(500) / life(499);
  assert.ok(ratio > 1.4 && ratio < 1.5, `${ratio}`);
});
