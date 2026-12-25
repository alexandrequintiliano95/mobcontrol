import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PASS, SEASON } from '../src/config.js';
import { passMonth, passOf, passReward, addPassXp, passXpOf, passGearOn, togglePassGear } from '../src/progress.js';
import { normalizeSave, saveData } from '../src/storage.js';

const fresh = (o = {}) => normalizeSave({ season: SEASON, level: 120, coins: 0, ...o });

test('the pass runs by Brasília month, from its first month on', () => {
  assert.equal(passMonth('2027-01-31'), '2027-01');
  assert.equal(passOf(fresh(), '2026-12-31'), null, 'not before January 2027');
  const p = passOf(fresh(), '2027-01-02');
  assert.deepEqual([p.month, p.level, p.xp], ['2027-01', 0, 0]);
  assert.equal(p.season.skin, 'arctic');
});

test('points: a win, its stars, missions and the daily challenge (once a day)', () => {
  assert.equal(passXpOf({ won: true, stars: 1 }), PASS.xp.win);
  assert.equal(passXpOf({ won: true, stars: 3 }), PASS.xp.win + 2 * PASS.xp.star);
  assert.equal(passXpOf({ won: false, stars: 0 }), 0);
  assert.equal(passXpOf({ won: true, stars: 2, missions: [{ kind: 'daily' }, { kind: 'long' }] }), PASS.xp.win + PASS.xp.star + PASS.xp.dailyMission + PASS.xp.longMission);
  const s = fresh();
  assert.equal(addPassXp(s, '2027-01-05', { dailyWin: true }).xp, PASS.xp.dailyWin);
  assert.equal(addPassXp(s, '2027-01-05', { dailyWin: true }).xp, 0, 'the challenge counts once a day');
  assert.equal(addPassXp(s, '2027-01-06', { dailyWin: true }).xp, PASS.xp.dailyWin);
  assert.equal(addPassXp(s, '2026-12-30', { won: true, stars: 3 }).xp, 0, 'nothing before the pass begins');
});

test('reaching a level pays its prize at once: coins, items, and the season looks', () => {
  const s = fresh();
  const got = addPassXp(s, '2027-01-03', { xp: PASS.perLevel * 5 });
  assert.deepEqual(got.levels.map((l) => l.level), [1, 2, 3, 4, 5]);
  assert.ok(s.coins > 0);
  for (const [id, n] of Object.entries(PASS.items[5])) assert.equal(s.items[id], n);
  addPassXp(s, '2027-01-03', { xp: PASS.perLevel * 25 });
  assert.equal(passOf(s, '2027-01-03').level, 30);
  assert.ok(s.skins.includes('arctic'), 'the uniform of the month, for good');
  assert.ok(s.passGear.owned.includes('pet:arctic') && s.passGear.owned.includes('shots:ice'));
  assert.equal(addPassXp(s, '2027-01-04', { xp: 99999 }).levels.length, 0, 'nothing past level 30');
  assert.equal(passReward(10, '2027-01', 120).perk, 'pet:arctic');
  assert.equal(passReward(20, '2027-01', 120).perk, 'shots:ice');
  assert.equal(passReward(30, '2027-01', 120).skin, 'arctic');
});

test('a new month starts the pass over, but what was won stays', () => {
  const s = fresh();
  addPassXp(s, '2027-01-03', { xp: PASS.perLevel * 30 });
  addPassXp(s, '2027-02-01', { xp: 10 });
  const p = passOf(s, '2027-02-01');
  assert.deepEqual([p.month, p.level, p.xp], ['2027-02', 0, 10]);
  assert.ok(s.skins.includes('arctic'));
  assert.deepEqual(s.passDone, ['2027-01'], 'the finished passes, for the ranking badge');
});

test('the pass looks can be turned on and off, and survive the save', () => {
  const s = fresh();
  assert.equal(togglePassGear(s, 'shots:ice'), false, 'not owned');
  addPassXp(s, '2027-01-03', { xp: PASS.perLevel * 20 });
  assert.equal(passGearOn(s, 'shots'), 'ice', 'on when won');
  assert.equal(togglePassGear(s, 'shots:ice'), true);
  assert.equal(passGearOn(s, 'shots'), null);
  const back = normalizeSave(JSON.parse(JSON.stringify(saveData(s))));
  assert.deepEqual(back.passGear, s.passGear);
  assert.deepEqual(back.pass, s.pass);
});

test('a month of about 20 minutes a day (12 wins, 3 daily missions, the challenge) ends the pass', () => {
  const day = 12 * passXpOf({ won: true, stars: 2.5 }) + 3 * PASS.xp.dailyMission + PASS.xp.dailyWin;
  const need = PASS.levels * PASS.perLevel;
  assert.ok(day * 31 >= need && day * 24 <= need, `${day} a day, ${need} in all`);
});

test('the ranking shows how many passes a player finished', async () => {
  const { fakeRedis } = await import('./helpers/redis.js');
  const { signUp } = await import('../api/_account.js');
  const { submitScore, readBoard } = await import('../api/_rank.js');
  const { weekKey } = await import('../src/week.js');
  const redis = fakeRedis(), now = new Date('2027-01-20T12:00:00Z');
  const a = await signUp({ username: 'Ana', password: 'segredo1', email: 'a@x.com' }, redis);
  assert.equal((await submitScore({ token: a.token, level: 50, stars: 10, missions: 1, coins: 9, week: weekKey(now), weekWins: 1, passes: 1 }, redis, now)).status, 200);
  const board = await readBoard('level', a.user.id, redis, now);
  assert.equal(board.rows[0].passes, 1);
  assert.equal((await submitScore({ token: a.token, level: 50, stars: 10, missions: 1, coins: 9, week: weekKey(now), weekWins: 1, passes: -1 }, redis, new Date(now.getTime() + 9000))).status, 400);
});
