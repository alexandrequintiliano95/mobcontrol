import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkAchievements } from '../src/progress.js';
import { ACHIEVEMENTS, SKINS, SEASON } from '../src/config.js';
import { normalizeSave, saveData } from '../src/storage.js';

const fresh = () => normalizeSave({ ...saveData(normalizeSave(null)) });
const run = (o = {}) => ({ won: true, stars: 3, kills: 0, dogKills: 0, cards: 0, bossLosses: 1, atBoss: 10, bonus: false, ...o });

test('there are many achievements, each with a name and what it takes', () => {
  assert.ok(Object.keys(ACHIEVEMENTS).length >= 12);
  for (const a of Object.values(ACHIEVEMENTS)) assert.ok(a.label && a.text);
});
test('an achievement unlocks once, when its goal is reached', () => {
  const s = fresh();
  s.level = 2;
  assert.deepEqual(checkAchievements(s, run()).map((a) => a.id), ['firstWin']);
  assert.deepEqual(checkAchievements(s, run()), [], 'only once');
  assert.ok(s.achievements.includes('firstWin'));
});
test('run totals add up toward the long achievements', () => {
  const s = fresh();
  for (let i = 0; i < 99; i++) checkAchievements(s, run({ won: false, dogKills: 1 }));
  assert.ok(!s.achievements.includes('dogs'));
  checkAchievements(s, run({ won: false, dogKills: 1 }));
  assert.ok(s.achievements.includes('dogs'));
});
test('boss and squad feats count from a single run', () => {
  const s = fresh();
  const got = checkAchievements(s, run({ bossLosses: 0, atBoss: 300 })).map((a) => a.id);
  assert.ok(got.includes('untouched') && got.includes('army'));
});
test('collections count too: all looks, highest rank, operations reached', () => {
  const s = fresh();
  s.skins = Object.keys(SKINS);
  s.level = 201;
  const got = checkAchievements(s, null).map((a) => a.id);
  for (const id of ['wardrobe', 'op50', 'op100', 'op200']) assert.ok(got.includes(id), id);
});
test('achievements and their totals are saved and repaired', () => {
  const s = normalizeSave({ ...saveData(normalizeSave(null)), achievements: ['firstWin', 'nope', 'firstWin'], stats: { kills: 50, dogs: -3 } });
  assert.deepEqual(s.achievements, ['firstWin']);
  assert.equal(s.stats.kills, 50);
  assert.equal(s.stats.dogs, 0);
});

test('the ranking score carries how many achievements the player has', async () => {
  const { rankingScore } = await import('../src/progress.js');
  const { normalizeSave } = await import('../src/storage.js');
  const { SEASON } = await import('../src/config.js');
  const s = normalizeSave({ season: SEASON, level: 3, achievements: ['firstWin', 'army'] });
  assert.equal(rankingScore(s, '2026-W50').medals, 2);
});

test('every achievement pays its coins once, the moment it is unlocked', async () => {
  for (const a of Object.values(ACHIEVEMENTS)) assert.ok(a.reward > 0);
  const { SEASON } = await import('../src/config.js');
  const s = normalizeSave({ season: SEASON, level: 2 });
  const before = s.coins;
  const got = checkAchievements(s, { won: true, stars: 1, kills: 0, bossLosses: 3 });
  assert.deepEqual(got.map((m) => m.id), ['firstWin']);
  assert.equal(got[0].reward, ACHIEVEMENTS.firstWin.reward);
  assert.equal(s.coins - before, ACHIEVEMENTS.firstWin.reward);
  checkAchievements(s, { won: true, stars: 1, kills: 0, bossLosses: 3 });
  assert.equal(s.coins - before, ACHIEVEMENTS.firstWin.reward, 'paid only once');
});

test('medals unlocked before the prizes existed are paid once, later', async () => {
  const { SEASON } = await import('../src/config.js');
  const s = normalizeSave({ season: SEASON, level: 60, coins: 0, achievements: ['firstWin', 'op50'] });
  const got = checkAchievements(s, null);
  assert.deepEqual(got, []);
  assert.equal(s.coins, ACHIEVEMENTS.firstWin.reward + ACHIEVEMENTS.op50.reward);
  checkAchievements(s, null);
  assert.equal(s.coins, ACHIEVEMENTS.firstWin.reward + ACHIEVEMENTS.op50.reward);
  assert.deepEqual(saveData(s).medalsPaid, ['firstWin', 'op50']);
});

test('every run adds to the stats tab: runs, wins, bosses, soldiers lost, items, best squad and play time', async () => {
  const { checkAchievements } = await import('../src/progress.js');
  const s = normalizeSave({ season: SEASON });
  checkAchievements(s, { won: true, kills: 50, stars: 3, lost: 12, items: 2, peak: 80, seconds: 61.6 });
  checkAchievements(s, { won: false, kills: 20, stars: 0, lost: 40, items: 1, peak: 120, seconds: 30 });
  checkAchievements(s, { won: true, bonus: true, kills: 5, stars: 2, lost: 1, items: 0, peak: 30, seconds: 20 });
  assert.equal(s.stats.runs, 3);
  assert.equal(s.stats.wins, 2);
  assert.equal(s.stats.bosses, 1, 'the river has no boss');
  assert.equal(s.stats.lost, 53);
  assert.equal(s.stats.items, 3);
  assert.equal(s.stats.best, 120, 'the biggest squad, not a sum');
  assert.equal(s.stats.seconds, 112, 'each run rounded to whole seconds');
  checkAchievements(s, null);
  assert.equal(s.stats.runs, 3, 'a purchase adds no run');
});
