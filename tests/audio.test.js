import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLimiter } from '../src/audio.js';

test('the limiter lets a sound through only after its gap', () => {
  const ok = createLimiter({ shot: 0.07 });
  assert.equal(ok('shot', 1), true); assert.equal(ok('shot', 1.05), false); assert.equal(ok('shot', 1.08), true);
  assert.equal(ok('win', 1), true); assert.equal(ok('win', 1), true);
});
test('the bazooka boom plays at most once every 2 seconds', async () => {
  const { GAPS } = await import('../src/audio.js');
  const ok = createLimiter(GAPS);
  assert.equal(ok('rocketBoom', 10), true); assert.equal(ok('rocketBoom', 11.5), false); assert.equal(ok('rocketBoom', 12), true);
});
test('every weapon has its own shot sound, slow guns spaced out more than fast ones', async () => {
  const { GAPS, shotSound } = await import('../src/audio.js');
  const { WEAPONS } = await import('../src/config.js');
  for (const id of Object.keys(WEAPONS)) assert.ok(GAPS[shotSound(id)] > 0, id);
  assert.equal(new Set(Object.keys(WEAPONS).map(shotSound)).size, Object.keys(WEAPONS).length);
  assert.ok(GAPS[shotSound('bazooka')] > GAPS[shotSound('minigun')] && GAPS[shotSound('sniper')] > GAPS[shotSound('rifle')]);
  assert.equal(shotSound('laser'), 'shot');
});
test('the bark and the sniper are recorded; the sniper plays one shot at a time', async () => {
  const { SAMPLES } = await import('../src/audio.js');
  const { existsSync } = await import('node:fs');
  assert.ok(SAMPLES.bark);
  assert.equal(SAMPLES.shot_sniper.solo, true);
  assert.deepEqual(Object.keys(SAMPLES).filter((n) => n.startsWith('shot')), ['shot_sniper']);
  for (const s of Object.values(SAMPLES)) assert.ok(existsSync(s.file.replace(/^\.\//, '')), s.file);
});
test('every sound belongs to a group that can be turned off on its own', async () => {
  const { SOUND_GROUPS, groupOf } = await import('../src/audio.js');
  assert.deepEqual(Object.keys(SOUND_GROUPS), ['weapons', 'blasts', 'creatures', 'game']);
  for (const n of ['shot_rifle', 'shot_sniper', 'shot', 'cannon', 'rocketBoom']) assert.equal(groupOf(n), 'weapons', n);
  for (const n of ['explode']) assert.equal(groupOf(n), 'blasts', n);
  for (const n of ['bark', 'zombieDown', 'sizzle', 'bossRoar']) assert.equal(groupOf(n), 'creatures', n);
  for (const n of ['click', 'gateGood', 'win', 'soldierDown']) assert.equal(groupOf(n), 'game', n);
});
test('the save knows the same sound groups as the audio', async () => {
  const { SOUND_GROUPS } = await import('../src/audio.js');
  const { normalizeSave } = await import('../src/storage.js');
  assert.deepEqual(normalizeSave({ soundsOff: Object.keys(SOUND_GROUPS) }).soundsOff, Object.keys(SOUND_GROUPS));
});
