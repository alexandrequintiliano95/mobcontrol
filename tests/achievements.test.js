import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkAchievements } from '../src/progress.js';
import { ACHIEVEMENTS, SKINS } from '../src/config.js';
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
