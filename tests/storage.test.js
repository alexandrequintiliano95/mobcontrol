import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSave, saveSave, SAVE_KEY } from '../src/storage.js';

const UP = { damage: 0, rate: 0, squad: 0, tank: 0 };
const DEFAULTS = { level: 1, sound: true, vibe: true, seen: ['rifle'], coins: 0, upgrades: UP };
const mem = (data = {}) => ({ data, getItem(k) { return k in this.data ? this.data[k] : null; }, setItem(k, v) { this.data[k] = String(v); } });
test('a fresh device starts at operation 1 with sound and vibration on', () => assert.deepEqual(loadSave(mem()), DEFAULTS));
test('progress survives a reload', () => { const s = mem(); saveSave({ level: 4, sound: false, vibe: true, seen: ['rifle', 'smg'] }, s); assert.deepEqual(loadSave(s), { level: 4, sound: false, vibe: true, seen: ['rifle', 'smg'], coins: 0, upgrades: UP }); });
test('a corrupted save falls back to defaults', () => assert.deepEqual(loadSave(mem({ [SAVE_KEY]: '{oops' })), DEFAULTS));
test('nonsense values are repaired', () => assert.deepEqual(loadSave(mem({ [SAVE_KEY]: '{"level":-3,"sound":"x"}' })), DEFAULTS));
test('blocked storage (private mode) never throws', () => {
  const blocked = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.deepEqual(loadSave(blocked), DEFAULTS); assert.doesNotThrow(() => saveSave({ level: 2, sound: true, vibe: true }, blocked));
  assert.deepEqual(loadSave(undefined), DEFAULTS);
});
test('an absurd saved level is clamped so the game stays winnable', () => assert.equal(loadSave(mem({ [SAVE_KEY]: '{"level":1e300}' })).level, 9999));
test('unknown pickup names in the save are dropped', () => assert.deepEqual(loadSave(mem({ [SAVE_KEY]: '{"seen":["smg","laser",3]}' })).seen, ['rifle', 'smg']));
test('the shotgun is remembered as seen', () => { const s = mem(); saveSave({ level: 6, sound: true, vibe: true, seen: ['rifle', 'shotgun'] }, s); assert.deepEqual(loadSave(s).seen, ['rifle', 'shotgun']); });
test('coins and upgrades survive a reload', () => {
  const s = mem(); saveSave({ level: 9, sound: true, vibe: true, seen: ['rifle'], coins: 321, upgrades: { damage: 2, rate: 0, squad: 3, tank: 1 } }, s);
  const l = loadSave(s); assert.equal(l.coins, 321); assert.deepEqual(l.upgrades, { damage: 2, rate: 0, squad: 3, tank: 1 });
});
test('a save from before coins existed gets coins for the operations already cleared', () => {
  assert.equal(loadSave(mem({ [SAVE_KEY]: '{"level":111}' })).coins, 1100);
});
test('bad coins and upgrade levels are repaired', () => {
  const l = loadSave(mem({ [SAVE_KEY]: '{"level":3,"coins":-5,"upgrades":{"damage":99,"rate":"x","laser":3,"squad":2.7}}' }));
  assert.equal(l.coins, 0); assert.deepEqual(l.upgrades, { damage: 10, rate: 0, squad: 2, tank: 0 });
});
