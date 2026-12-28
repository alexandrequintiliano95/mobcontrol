import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSave, saveSave, SAVE_KEY, normalizeSave, pickSave } from '../src/storage.js';
import { SEASON } from '../src/config.js';

const UP = { damage: 0, rate: 0, squad: 0, tank: 0, arsenal: 0, cardTime: 0, cardChoice: 0, rareCard: 0 };
const EXTRA = { items: { grenade: 0, airstrike: 0, medkit: 0, speed: 0 }, missions: null, skins: ['blue'], skin: 'blue', rank: { stars: 0, missions: 0, coins: 0, week: '', weekWins: 0 }, updatedAt: 0, prankSeen: 0, streak: { day: '', count: 0 }, training: { damage: 0, rate: 0, tank: 0, cardTime: 0 }, bonusDone: 0, soundsOff: [], achievements: [], medalsPaid: [], stats: { kills: 0, dogs: 0, cards: 0, river: 0, stars3: 0, runs: 0, wins: 0, bosses: 0, lost: 0, items: 0, best: 0, seconds: 0, dailies: 0 }, pet: { owned: false, on: false, name: '', specs: [], spec: null }, daily: { day: '', best: 0, paid: false, splits: null }, potChecked: '', prizes: {}, potPending: null, emperor: null, weekCrown: null, weekStorm: null, titles: 0, feedback: null };
const DEFAULTS = { level: 1, sound: true, vibe: true, seen: ['rifle'], coins: 0, upgrades: UP, ...EXTRA };
const mem = (data = {}) => ({ data, getItem(k) { return k in this.data ? this.data[k] : null; }, setItem(k, v) { this.data[k] = String(v); } });
test('a fresh device starts at operation 1 with sound and vibration on', () => assert.deepEqual(loadSave(mem()), DEFAULTS));
test('progress survives a reload', () => { const s = mem(); saveSave({ level: 4, sound: false, vibe: true, seen: ['rifle', 'smg'] }, s, 0); assert.deepEqual(loadSave(s), { level: 4, sound: false, vibe: true, seen: ['rifle', 'smg'], coins: 0, upgrades: UP, ...EXTRA }); });
test('a corrupted save falls back to defaults', () => assert.deepEqual(loadSave(mem({ [SAVE_KEY]: '{oops' })), DEFAULTS));
test('nonsense values are repaired', () => assert.deepEqual(loadSave(mem({ [SAVE_KEY]: '{"season":3,"level":-3,"sound":"x"}' })), DEFAULTS));
test('blocked storage (private mode) never throws', () => {
  const blocked = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.deepEqual(loadSave(blocked), DEFAULTS); assert.doesNotThrow(() => saveSave({ level: 2, sound: true, vibe: true }, blocked));
  assert.deepEqual(loadSave(undefined), DEFAULTS);
});
test('an absurd saved level is clamped so the game stays winnable', () => assert.equal(loadSave(mem({ [SAVE_KEY]: '{"season":3,"level":1e300}' })).level, 9999));
test('unknown pickup names in the save are dropped', () => assert.deepEqual(loadSave(mem({ [SAVE_KEY]: '{"season":3,"seen":["smg","raygun",3]}' })).seen, ['rifle', 'smg']));
test('the shotgun is remembered as seen', () => { const s = mem(); saveSave({ level: 6, sound: true, vibe: true, seen: ['rifle', 'shotgun'] }, s); assert.deepEqual(loadSave(s).seen, ['rifle', 'shotgun']); });
test('coins and upgrades survive a reload', () => {
  const s = mem(); saveSave({ level: 9, sound: true, vibe: true, seen: ['rifle'], coins: 321, upgrades: { damage: 2, rate: 0, squad: 3, tank: 1 } }, s);
  const l = loadSave(s); assert.equal(l.coins, 321); assert.deepEqual(l.upgrades, { ...UP, damage: 2, squad: 3, tank: 1 });
});
test('a save from an earlier season starts over from operation 1, keeping only sound and vibration', () => {
  const old = loadSave(mem({ [SAVE_KEY]: '{"level":147,"coins":1239,"sound":false,"vibe":false,"skins":["blue","camo"],"skin":"camo","upgrades":{"damage":10}}' }));
  assert.deepEqual(old, { ...DEFAULTS, sound: false, vibe: false });
  assert.equal(loadSave(mem({ [SAVE_KEY]: '{"season":1,"level":40}' })).level, 1);
  const s = mem(); saveSave({ level: 7, sound: true, vibe: true }, s);
  assert.equal(loadSave(s).level, 7, 'a save of this season is kept');
});
test('bad coins and upgrade levels are repaired', () => {
  const l = loadSave(mem({ [SAVE_KEY]: '{"season":3,"level":3,"coins":-5,"upgrades":{"damage":99,"rate":"x","laser":3,"squad":2.7}}' }));
  assert.equal(l.coins, 0); assert.deepEqual(l.upgrades, { ...UP, damage: 10, squad: 2 });
});
test('items, missions and looks survive a reload, and nonsense is dropped', () => {
  const s = mem();
  const missions = { day: '2026-12-10', series: 2, daily: [{ type: 'kills', goal: 400, reward: 100, progress: 50, done: false }], long: [{ type: 'wins', goal: 30, reward: 1800, progress: 3, done: false }] };
  saveSave({ level: 9, sound: true, vibe: true, seen: ['rifle'], coins: 5, upgrades: UP, items: { grenade: 4, medkit: 1 }, missions, skins: ['blue', 'camo'], skin: 'camo' }, s);
  const l = loadSave(s);
  assert.deepEqual(l.items, { grenade: 4, airstrike: 0, medkit: 1, speed: 0 });
  assert.deepEqual(l.missions, missions);
  assert.deepEqual(l.skins, ['blue', 'camo']); assert.equal(l.skin, 'camo');
  const bad = loadSave(mem({ [SAVE_KEY]: '{"season":3,"level":2,"coins":1,"items":{"grenade":-2,"nuke":5},"missions":["kills1k"],"skins":["gold"],"skin":"gold"}' }));
  assert.deepEqual(bad.items, { grenade: 0, airstrike: 0, medkit: 0, speed: 0 });
  assert.equal(bad.missions, null, 'old or broken missions are dropped (new ones are drawn)');
  assert.deepEqual(bad.skins, ['blue', 'gold']);
  assert.equal(bad.skin, 'gold');
  const odd = loadSave(mem({ [SAVE_KEY]: JSON.stringify({ season: 3, level: 2, missions: { ...missions, daily: [{ type: 'laser', goal: 1, reward: 1e9, progress: 0 }] } }) }));
  assert.equal(odd.missions, null);
  assert.equal(loadSave(mem({ [SAVE_KEY]: '{"season":3,"level":2,"skin":"camo"}' })).skin, 'blue', 'a look not owned is not worn');
});
test('the ranking totals survive a reload; bad ones are dropped', () => {
  const s = mem();
  const rank = { stars: 40, missions: 3, coins: 900, week: '2026-W50', weekWins: 4 };
  saveSave({ level: 9, sound: true, vibe: true, seen: ['rifle'], coins: 5, upgrades: UP, rank }, s);
  assert.deepEqual(loadSave(s).rank, rank);
  const bad = loadSave(mem({ [SAVE_KEY]: '{"season":3,"level":2,"rank":{"stars":-1,"coins":"lots"}}' }));
  assert.deepEqual(bad.rank, { stars: 0, missions: 0, coins: 0, week: '', weekWins: 0 });
});
test('every save is stamped with when it happened', () => {
  const s = mem();
  saveSave({ level: 3, sound: true, vibe: true }, s, 1234);
  assert.equal(loadSave(s).updatedAt, 1234);
});
test('a cloud save is cleaned the same way as a local one', () => {
  const clean = normalizeSave({ season: 3, level: 40, coins: -3, upgrades: { damage: 99 }, updatedAt: 50 });
  assert.equal(clean.level, 40); assert.equal(clean.coins, 0); assert.equal(clean.upgrades.damage, 10); assert.equal(clean.updatedAt, 50);
  assert.equal(normalizeSave('junk').level, 1);
});
test('between two devices, the save further ahead wins; on a tie, the newest', () => {
  const a = { level: 30, updatedAt: 100 }, b = { level: 25, updatedAt: 900 };
  assert.equal(pickSave(a, b), a);
  assert.equal(pickSave(b, a), a);
  const c = { level: 30, updatedAt: 500 };
  assert.equal(pickSave(a, c), c);
  assert.equal(pickSave(a, null), a);
});

test('sound groups turned off are saved and repaired', async () => {
  const { normalizeSave, saveData } = await import('../src/storage.js');
  const s = normalizeSave({ ...saveData(normalizeSave(null)), soundsOff: ['weapons', 'laser', 'weapons'] });
  assert.deepEqual(s.soundsOff, ['weapons']);
  assert.deepEqual(normalizeSave(null).soundsOff, []);
  assert.deepEqual(normalizeSave({ season: 1, soundsOff: ['blasts'] }).soundsOff, ['blasts'], 'kept across seasons, like sound and vibration');
});

test('the save on a device remembers whose it is: another account never takes it over', async () => {
  const { saveOwner, loadOwner, isOwnSave, freshSaveFor } = await import('../src/storage.js');
  const mem = new Map(), storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  assert.equal(loadOwner(storage), null);
  assert.equal(isOwnSave(null, 'ana-id'), true, 'a save nobody owned yet (played before any login) goes to the first account');
  saveOwner('ana-id', storage);
  assert.equal(loadOwner(storage), 'ana-id');
  assert.equal(isOwnSave(loadOwner(storage), 'ana-id'), true);
  assert.equal(isOwnSave(loadOwner(storage), 'bia-id'), false, "a new or other account does not take the progress of Ana");
  const ana = normalizeSave({ season: SEASON, level: 610, coins: 9000, sound: false, vibe: false, soundsOff: ['weapons'] });
  const fresh = freshSaveFor(ana);
  assert.equal(fresh.level, 1);
  assert.equal(fresh.coins, 0);
  assert.deepEqual([fresh.sound, fresh.vibe, fresh.soundsOff], [false, false, ['weapons']], 'only the sound settings of the device stay');
});

test('a save set back by hand in the database (newer reset) wins over a more advanced one, and keeps its mark', async () => {
  const phone = { level: 153, updatedAt: 200 };
  const cloud = { level: 90, updatedAt: 100, reset: 150 };
  assert.equal(pickSave(phone, cloud), cloud);
  assert.equal(pickSave(cloud, phone), cloud);
  const later = { level: 91, updatedAt: 300, reset: 150 };
  assert.equal(pickSave(cloud, later), later, 'with the same mark, the more advanced wins as before');
  const { SEASON } = await import('../src/config.js');
  assert.equal(normalizeSave({ season: SEASON, level: 90, reset: 150 }).reset, 150, 'the mark is kept');
});

test('the time a save changed is kept to the millisecond (it was cut to a billion, so after a reload every save tied)', async () => {
  const { SEASON } = await import('../src/config.js');
  const phone = normalizeSave({ season: SEASON, level: 183, coins: 100, updatedAt: 1797900000000 });
  const cloud = normalizeSave({ season: SEASON, level: 183, coins: 5000, updatedAt: 1797940000000 });
  assert.equal(phone.updatedAt, 1797900000000);
  assert.equal(pickSave(phone, cloud), cloud, 'on the same operation, the newest wins');
  assert.equal(normalizeSave({ season: SEASON, level: 90, reset: 1797940000000 }).reset, 1797940000000);
});
test('on the same operation, the save with more runs played is further ahead, whatever the clocks say', () => {
  const played = { level: 30, stats: { runs: 101 }, updatedAt: 100 }, idle = { level: 30, stats: { runs: 100 }, updatedAt: 900 };
  assert.equal(pickSave(played, idle), played);
  assert.equal(pickSave(idle, played), played);
  assert.equal(pickSave({ level: 31, stats: { runs: 1 } }, played).level, 31, 'the operation comes first');
});
test('each change stamps the save later than the one before, even when the clock went back', () => {
  const s = mem();
  const save = { level: 3, sound: true, vibe: true, updatedAt: Date.now() + 3600_000 };
  const before = save.updatedAt;
  saveSave(save, s);
  assert.equal(save.updatedAt, before + 1);
  assert.equal(loadSave(s).updatedAt, before + 1);
});
test('an upload over a save this device has not seen only goes in when it is further ahead', async () => {
  const { cloudWins } = await import('../src/storage.js');
  const cloud = { level: 30, stats: { runs: 100 }, updatedAt: 500 };
  assert.equal(cloudWins({ level: 30, stats: { runs: 100 }, updatedAt: 900 }, cloud, 500), false, 'it goes on from the one in the cloud');
  assert.equal(cloudWins({ level: 30, stats: { runs: 100 }, updatedAt: 900 }, cloud, 400), true, 'another device wrote since, and this one played nothing more');
  assert.equal(cloudWins({ level: 29, stats: { runs: 100 }, updatedAt: 900 }, cloud, 500), true, 'never back');
  assert.equal(cloudWins({ level: 30, stats: { runs: 101 }, updatedAt: 900 }, cloud, 400), false, 'further ahead');
  assert.equal(cloudWins({ level: 30, stats: { runs: 100 }, updatedAt: 900 }, cloud, null), false, 'not known what it saw: the newest');
  assert.equal(cloudWins({ level: 200, stats: { runs: 900 }, updatedAt: 900 }, { ...cloud, reset: 7 }, 500), true, 'set back by hand in the database');
});
