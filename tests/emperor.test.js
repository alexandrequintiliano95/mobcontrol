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
