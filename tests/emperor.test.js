import { test } from 'node:test';
import assert from 'node:assert/strict';
import { grantEmperor, wornSkin, toggleEmperor, pickSkin, emperorReady } from '../src/progress.js';
import { normalizeSave, saveData } from '../src/storage.js';

test('the champion of a day gets the emperor for the next day, worn right away, and the own uniform stays chosen', () => {
  const save = normalizeSave(null);
  save.skins.push('gold'); save.skin = 'gold';
  assert.equal(wornSkin(save, '2026-12-22'), 'gold');
  grantEmperor(save, '2026-12-22', 3);
  assert.equal(save.titles, 3);
  assert.equal(emperorReady(save, '2026-12-22'), true);
  assert.equal(wornSkin(save, '2026-12-22'), 'emperor');
  assert.equal(save.skin, 'gold');
  // Asked again the same day (another opening): keeps the choice.
  toggleEmperor(save, '2026-12-22');
  assert.equal(wornSkin(save, '2026-12-22'), 'gold');
  grantEmperor(save, '2026-12-22', 3);
  assert.equal(wornSkin(save, '2026-12-22'), 'gold');
  toggleEmperor(save, '2026-12-22');
  assert.equal(wornSkin(save, '2026-12-22'), 'emperor');
  // Picking another uniform takes the emperor off.
  pickSkin(save, 'blue');
  assert.equal(wornSkin(save, '2026-12-22'), 'blue');
});

test('the day after, the emperor is gone and the uniform from before is back on its own', () => {
  const save = normalizeSave(null);
  grantEmperor(save, '2026-12-22', 1);
  assert.equal(wornSkin(save, '2026-12-22'), 'emperor');
  assert.equal(wornSkin(save, '2026-12-23'), 'blue');
  assert.equal(emperorReady(save, '2026-12-23'), false);
  assert.equal(toggleEmperor(save, '2026-12-23'), false);
});

test('the emperor and the title count are kept in the save (and so in the cloud)', () => {
  const save = normalizeSave(null);
  grantEmperor(save, '2026-12-22', 2);
  const back = normalizeSave(saveData(save));
  assert.deepEqual(back.emperor, { day: '2026-12-22', on: true });
  assert.equal(back.titles, 2);
  assert.equal(normalizeSave({ ...saveData(save), emperor: { day: 'x', on: 1 }, titles: -4 }).emperor, null);
  assert.equal(normalizeSave({ ...saveData(save), titles: -4 }).titles, 0);
});

test('from the challenge of 2026-12-23 on, the daily champion wears the Phoenix instead (kept in the save)', async () => {
  const save = normalizeSave(null);
  grantEmperor(save, '2026-12-24', 1, 'phoenix');
  assert.equal(wornSkin(save, '2026-12-24'), 'phoenix');
  assert.equal(normalizeSave(saveData(save)).emperor.skin, 'phoenix');
  assert.equal(wornSkin(normalizeSave(saveData(save)), '2026-12-24'), 'phoenix');
  assert.equal(wornSkin(save, '2026-12-25'), 'blue');
});

test("the week's winner of the most operations wears the Emperor all the next week", async () => {
  const { grantWeekCrown, toggleWeekCrown, weekCrownReady } = await import('../src/progress.js');
  const save = normalizeSave(null);
  grantWeekCrown(save, '2026-12-28', '2027-01-03');
  for (const d of ['2026-12-28', '2026-12-31', '2027-01-03']) assert.equal(wornSkin(save, d), 'emperor', d);
  assert.equal(wornSkin(save, '2027-01-04'), 'blue');
  assert.equal(wornSkin(save, '2026-12-27'), 'blue');
  assert.equal(weekCrownReady(save, '2026-12-30'), true);
  toggleWeekCrown(save, '2026-12-30');
  assert.equal(wornSkin(save, '2026-12-30'), 'blue');
  grantWeekCrown(save, '2026-12-28', '2027-01-03');
  assert.equal(wornSkin(save, '2026-12-30'), 'blue', 'asked again: keeps the choice');
  toggleWeekCrown(save, '2026-12-30');
  // Whoever has the week's Emperor wears only it all week, even after winning a daily challenge (the owner asked).
  grantEmperor(save, '2026-12-30', 1, 'phoenix');
  assert.equal(wornSkin(save, '2026-12-30'), 'emperor');
  assert.equal(wornSkin(save, '2026-12-31'), 'emperor');
  toggleWeekCrown(save, '2026-12-30');
  assert.equal(wornSkin(save, '2026-12-30'), 'blue', 'taking the Emperor off does not put the Phoenix on');
  toggleWeekCrown(save, '2026-12-30');
  const back = normalizeSave(saveData(save));
  assert.deepEqual(back.weekCrown, { from: '2026-12-28', until: '2027-01-03', on: true });
  assert.equal(normalizeSave({ ...saveData(save), weekCrown: { from: 'x', until: 1 } }).weekCrown, null);
  // Picking a uniform takes both off.
  pickSkin(save, 'blue');
  assert.equal(wornSkin(save, '2026-12-31'), 'blue');
});

test('a gift from the owner (prize kind "gift") pays its coins once, like the other prizes', async () => {
  const { applyPrizes } = await import('../src/progress.js');
  const save = normalizeSave(null);
  const gift = { id: 'gift:2026-12-23', kind: 'gift', title: 'FELIZ ANIVERSÁRIO!', text: 'Parabéns', coins: 50000 };
  assert.equal(applyPrizes(save, [gift]), 50000);
  assert.equal(applyPrizes(save, [gift]), 0, 'only once');
  assert.equal(normalizeSave(saveData(save)).coins, save.coins);
});

test("the daily challenge's week champion wears the Tempestade; with the Emperor too, the Emperor first and one at a time", async () => {
  const { grantWeekStorm, toggleWeekStorm, grantWeekCrown, toggleWeekCrown } = await import('../src/progress.js');
  const save = normalizeSave(null);
  grantWeekStorm(save, '2026-12-28', '2027-01-03');
  assert.equal(wornSkin(save, '2026-12-29'), 'bolt');
  assert.equal(wornSkin(save, '2027-01-04'), 'blue');
  toggleWeekStorm(save, '2026-12-29');
  assert.equal(wornSkin(save, '2026-12-29'), 'blue');
  toggleWeekStorm(save, '2026-12-29');
  // The daily Phoenix waits, as with the week's Emperor.
  grantEmperor(save, '2026-12-30', 1, 'phoenix');
  assert.equal(wornSkin(save, '2026-12-30'), 'bolt');
  // Both weekly prizes: the Emperor is worn; turning the Tempestade on takes the Emperor off, and back.
  const both = normalizeSave(null);
  grantWeekCrown(both, '2026-12-28', '2027-01-03');
  grantWeekStorm(both, '2026-12-28', '2027-01-03');
  assert.equal(wornSkin(both, '2026-12-29'), 'emperor');
  toggleWeekStorm(both, '2026-12-29');
  assert.equal(wornSkin(both, '2026-12-29'), 'bolt');
  toggleWeekCrown(both, '2026-12-29');
  assert.equal(wornSkin(both, '2026-12-29'), 'emperor');
  const back = normalizeSave(saveData(both));
  assert.deepEqual(back.weekStorm, both.weekStorm);
  pickSkin(both, 'blue');
  assert.equal(wornSkin(both, '2026-12-29'), 'blue');
});
