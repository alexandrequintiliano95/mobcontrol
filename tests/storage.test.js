import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSave, saveSave, SAVE_KEY } from '../src/storage.js';

const UP = { damage: 0, rate: 0, squad: 0, tank: 0, arsenal: 0, cardTime: 0, cardChoice: 0, rareCard: 0 };
const EXTRA = { items: { grenade: 0, airstrike: 0, medkit: 0 }, stats: { kills: 0, cards: 0, items: 0, starStreak: 0 }, missions: [], skins: ['blue'], skin: 'blue' };
const DEFAULTS = { level: 1, sound: true, vibe: true, seen: ['rifle'], coins: 0, upgrades: UP, ...EXTRA };
const mem = (data = {}) => ({ data, getItem(k) { return k in this.data ? this.data[k] : null; }, setItem(k, v) { this.data[k] = String(v); } });
test('a fresh device starts at operation 1 with sound and vibration on', () => assert.deepEqual(loadSave(mem()), DEFAULTS));
test('progress survives a reload', () => { const s = mem(); saveSave({ level: 4, sound: false, vibe: true, seen: ['rifle', 'smg'] }, s); assert.deepEqual(loadSave(s), { level: 4, sound: false, vibe: true, seen: ['rifle', 'smg'], coins: 0, upgrades: UP, ...EXTRA }); });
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
  const l = loadSave(s); assert.equal(l.coins, 321); assert.deepEqual(l.upgrades, { ...UP, damage: 2, squad: 3, tank: 1 });
});
test('a save from before coins existed gets coins for the operations already cleared', () => {
  assert.equal(loadSave(mem({ [SAVE_KEY]: '{"level":111}' })).coins, 1100);
});
test('bad coins and upgrade levels are repaired', () => {
  const l = loadSave(mem({ [SAVE_KEY]: '{"level":3,"coins":-5,"upgrades":{"damage":99,"rate":"x","laser":3,"squad":2.7}}' }));
  assert.equal(l.coins, 0); assert.deepEqual(l.upgrades, { ...UP, damage: 10, squad: 2 });
});
test('items, stats, missions and looks survive a reload, and nonsense is dropped', () => {
  const s = mem();
  saveSave({ level: 9, sound: true, vibe: true, seen: ['rifle'], coins: 5, upgrades: UP, items: { grenade: 4, medkit: 1 }, stats: { kills: 77, cards: 2, items: 1, starStreak: 3 }, missions: ['kills1k'], skins: ['blue', 'camo'], skin: 'camo' }, s);
  const l = loadSave(s);
  assert.deepEqual(l.items, { grenade: 4, airstrike: 0, medkit: 1 });
  assert.deepEqual(l.stats, { kills: 77, cards: 2, items: 1, starStreak: 3 });
  assert.deepEqual(l.missions, ['kills1k']);
  assert.deepEqual(l.skins, ['blue', 'camo']); assert.equal(l.skin, 'camo');
  const bad = loadSave(mem({ [SAVE_KEY]: '{"level":2,"coins":1,"items":{"grenade":-2,"nuke":5},"missions":["fake","dry"],"skins":["gold"],"skin":"gold","stats":{"kills":"x"}}' }));
  assert.deepEqual(bad.items, { grenade: 0, airstrike: 0, medkit: 0 });
  assert.deepEqual(bad.missions, ['dry']);
  assert.deepEqual(bad.skins, ['blue', 'gold']);
  assert.equal(bad.skin, 'gold');
  assert.equal(bad.stats.kills, 0);
  assert.equal(loadSave(mem({ [SAVE_KEY]: '{"level":2,"skin":"camo"}' })).skin, 'blue', 'a look not owned is not worn');
});
