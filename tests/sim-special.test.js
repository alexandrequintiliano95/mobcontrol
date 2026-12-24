import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, addSoldiers } from '../src/sim.js';
import { generateLevel } from '../src/level.js';
import { ZOMBIES, PLATOON } from '../src/config.js';
import { emptyLevel, run, eventsOf } from './helpers/game.js';

const zombie = (id, x, z, kind, extra = {}) => ({ id, kind, x, z, hp: ZOMBIES[kind].hp, ...extra });

test('a shield soaks up damage before the zombie gets hurt', () => {
  const g = createGame(emptyLevel({ zombies: [zombie(1, 0, 30, 'shield')] }));
  run(g, 1.6);
  const zb = g.zombies[0];
  assert.ok(zb.shield < ZOMBIES.shield.shield, 'shield took hits');
  assert.equal(zb.hp, ZOMBIES.shield.hp, 'body untouched while the shield holds');
});

test('a bomber that reaches the squad blows up several soldiers', () => {
  const g = createGame(emptyLevel({ zombies: [zombie(1, 0, 15, 'bomber', { hp: 1e9 })] }));
  addSoldiers(g, 19); run(g, 3);
  const killed = eventsOf(g, 'soldierKilled').filter((e) => e.cause === 'zombie').length;
  assert.ok(killed >= 3, `killed ${killed}`);
  assert.equal(eventsOf(g, 'zombieExploded').length, 1);
});

test('a bomber shot far away explodes harmlessly', () => {
  const g = createGame(emptyLevel({ zombies: [zombie(1, 0, 25, 'bomber')] }));
  addSoldiers(g, 9); run(g, 3);
  assert.equal(eventsOf(g, 'zombieExploded').length, 1);
  assert.equal(g.soldiers.length, 10);
});

test('a fat zombie splits into small ones when it dies', () => {
  const g = createGame(emptyLevel({ zombies: [zombie(1, 0, 30, 'fatty', { hp: 1 })] }));
  addSoldiers(g, 9); run(g, 1.6);
  assert.equal(g.zombies.filter((z) => z.kind === 'mini').length, ZOMBIES.fatty.splits);
});

test('boss kind changes every 5 operations', () => {
  const kinds = [1, 5, 6, 10, 11, 16].map((n) => generateLevel(n).boss.kind);
  assert.equal(kinds[0], kinds[1]);
  assert.notEqual(kinds[1], kinds[2]);
  assert.notEqual(kinds[3], kinds[4]);
  assert.equal(new Set(kinds).size, 3);
});

test('the summoner boss calls zombies while it walks', () => {
  const g = createGame(emptyLevel({ length: 1, boss: { hp: 1e9, kind: 'summoner' } }));
  addSoldiers(g, 49); run(g, 8);
  assert.ok(g.zombies.length >= 3, `zombies ${g.zombies.length}`);
});

test('summoned zombies come out beside the boss, clear of the squad, and rush at the soldiers', () => {
  const g = createGame(emptyLevel({ length: 1, boss: { hp: 1e9, kind: 'summoner' } }));
  addSoldiers(g, 9);
  let checked = 0;
  const seen = new Set();
  for (let i = 0; i < 60 * 12; i++) {
    run(g, 1 / 60);
    for (const zb of g.zombies) {
      if (!zb.alive || !zb.rush || seen.has(zb.id)) continue;
      seen.add(zb.id); checked++;
      // Comes out clear of the soldiers and out of the boss's shadow.
      assert.ok(g.soldiers.every((s) => Math.hypot(s.x - zb.x, s.z - zb.z) > 2), 'not inside the squad');
      assert.ok(Math.abs(zb.x - g.boss.x) > 1.6 || zb.z < g.boss.z - 1.6, 'not behind the boss');
    }
  }
  assert.ok(checked > 0, 'some summoned zombies were seen');
  assert.ok(g.zombies.every((zb) => zb.rush));
});

test('the new zombie kinds show up in later operations', () => {
  const kinds = new Set();
  for (let n = 4; n <= 12; n++) for (const z of generateLevel(n).zombies) kinds.add(z.kind);
  for (const k of ['shield', 'bomber', 'fatty']) assert.ok(kinds.has(k), k);
  assert.ok(!generateLevel(1).zombies.some((z) => ['shield', 'bomber', 'fatty'].includes(z.kind)));
});

test('later operations start with a bigger squad', () => {
  assert.equal(createGame(generateLevel(1)).soldiers.length, 1);
  assert.ok(createGame(generateLevel(20)).soldiers.length >= 3);
  assert.ok(createGame(generateLevel(40)).soldiers.length <= 15);
});

test('a bomber blast takes at most a few soldiers from each platoon it hits', async () => {
  const { PLATOON } = await import('../src/config.js');
  const { platoonCount } = await import('../src/formation.js');
  // Lands right in the middle of the squad, where the platoons stand.
  const g = createGame(emptyLevel({ zombies: [zombie(1, 0, 1.5, 'bomber', { hp: 1e9 })] }));
  addSoldiers(g, 99); run(g, 1, { targetX: 0 });
  const killed = 100 - g.soldiers.length;
  assert.equal(eventsOf(g, 'zombieExploded').length, 1);
  assert.ok(killed >= 1, `killed ${killed}`);
  assert.ok(killed <= 10 + PLATOON.areaKills * platoonCount(100), `killed ${killed}`);
});

test('a zombie that reaches a platoon kills soldiers one by one, not the whole platoon', () => {
  const g = createGame(emptyLevel({ zombies: [zombie(1, 0, 12, 'walker', { hp: 1e9 })] }));
  addSoldiers(g, 49); run(g, 3);
  assert.equal(g.soldiers.length, 49);
});

test('an explosion takes more from the platoon at its center than from those at its edge', () => {
  const g = createGame(emptyLevel());
  addSoldiers(g, 99); run(g, 1, { targetX: 0 });
  // A bomber right in the middle of the squad (where platoon 0 stands) blows up on contact.
  g.zombies.push({ id: 900, kind: 'bomber', x: g.soldiers[0].x, z: g.soldiers[0].z, hp: 1, maxHp: 1, shield: 0, active: true, alive: true });
  run(g, 1 / 60, { targetX: 0 });
  const killed = 100 - g.soldiers.length;
  assert.equal(eventsOf(g, 'zombieExploded').length, 1);
  // The center platoon is wiped out (10); each neighbour 0.95 away loses a few, not all.
  assert.ok(killed > 7 * PLATOON.areaKills, `killed ${killed}`);
  assert.ok(killed <= 10 + 6 * 6, `killed ${killed}`);
});

test('the sniper shoots through a shield zombie\'s shield, straight into its life (the owner asked, 2026-12-24)', async () => {
  const { WEAPONS } = await import('../src/config.js');
  const g = createGame(emptyLevel({ zombies: [{ id: 1, kind: 'shield', hp: 3, x: 0, z: 12 }] }));
  g.squad.weapon = 'sniper';
  const zb = g.zombies[0], shield = zb.shield;
  run(g, 3);
  assert.equal(zb.shield, shield, 'the shield is untouched');
  assert.equal(zb.alive, false, 'its life went first');
  assert.ok(WEAPONS.sniper.throughShield);
});
