// Progress and settings saved on the device. Never throws (private mode, blocked storage).
import { UPGRADES, COINS, ITEMS, MISSION_TYPES, SKINS, SEASON, TRAINING, ACHIEVEMENTS, ACHIEVEMENT_STATS, PET, PET_SPECS, PASS } from './config.js';

// Sound groups that can be turned off (see SOUND_GROUPS in audio.js; kept here so the save needs no audio code).
const SOUND_GROUP_IDS = ['weapons', 'blasts', 'creatures', 'game'];
const soundsOffOf = (v) => (Array.isArray(v) ? SOUND_GROUP_IDS.filter((id) => v.includes(id)) : []);

export const SAVE_KEY = 'esquadrao-z/save/v1';
export const MAX_LEVEL = 9999;
const MAX_COINS = 1e9;
const zeros = (table) => Object.fromEntries(Object.keys(table).map((id) => [id, 0]));
const noUpgrades = () => zeros(UPGRADES);
const count = (v) => (Number.isFinite(v) && v > 0 ? Math.min(1e9, Math.floor(v)) : 0);
// A time in milliseconds. (These went through `count` until 2026-12-22, whose limit is far below today's times: every
// loaded save got the same one, and "on a tie, the newest" never worked.)
export const stampOf = (v) => (Number.isFinite(v) && v > 0 ? Math.min(Number.MAX_SAFE_INTEGER, Math.floor(v)) : 0);
// Missions as saved (see refreshMissions in progress.js), or null when missing or broken: fresh ones are drawn then.
function validMissions(m) {
  const one = (x) => x && MISSION_TYPES[x.type] && [x.goal, x.reward, x.progress].every((v) => Number.isFinite(v) && v >= 0)
    && x.reward <= 1e6 && typeof (x.done ?? false) === 'boolean';
  if (!m || typeof m !== 'object' || Array.isArray(m) || typeof m.day !== 'string' || !Number.isInteger(m.series) || m.series < 0) return null;
  if (!Array.isArray(m.daily) || !Array.isArray(m.long) || ![...m.daily, ...m.long].every(one)) return null;
  const clean = (x) => ({ type: x.type, goal: x.goal, reward: x.reward, progress: x.progress, done: !!x.done });
  return { day: m.day, series: m.series, daily: m.daily.map(clean), long: m.long.map(clean) };
}
// Ranking totals sent to the boards. Saves from before the ranking count the coins they hold as earned.
const ranking = (data = {}, coins = 0) => {
  const r = data.rank && typeof data.rank === 'object' ? data.rank : null;
  return {
    rank: {
      stars: count(r?.stars), missions: count(r?.missions), coins: r ? count(r.coins) : coins,
      week: typeof r?.week === 'string' ? r.week : '', weekWins: count(r?.weekWins),
    },
  };
};
const extras = (data = {}) => {
  const items = zeros(ITEMS);
  for (const id of Object.keys(items)) items[id] = count(data.items?.[id]);
  const missions = validMissions(data.missions);
  const skins = Object.keys(SKINS).filter((id) => id === 'blue' || (Array.isArray(data.skins) && data.skins.includes(id)));
  const skin = skins.includes(data.skin) ? data.skin : 'blue';
  return { items, missions, skins, skin };
};
// Achievements unlocked and the totals behind them (see ACHIEVEMENTS).
const achievementsOf = (a) => (Array.isArray(a) ? Object.keys(ACHIEVEMENTS).filter((id) => a.includes(id)) : []);
const statsOf = (st) => Object.fromEntries(ACHIEVEMENT_STATS.map((k) => [k, count(st?.[k])]));
// Trainings bought per upgrade (see TRAINING).
const trainingOf = (t) => Object.fromEntries(TRAINING.ids.map((id) => [id, count(t?.[id])]));
// Days in a row the game was opened (see claimStreak in progress.js).
// The record points of the day's best daily run: four { soldiers, kills } (a point not reached is null), or null.
const splitCount = (v) => Number.isInteger(v) && v >= 0 && v < 1e6;
const splitsOf = (a) => (Array.isArray(a) && a.length === 4 && a.every((s) => s === null || (s && splitCount(s.soldiers) && splitCount(s.kills)))
  ? a.map((s) => s && { soldiers: s.soldiers, kills: s.kills }) : null);
const streakOf = (s) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s.day) && Number.isInteger(s.count) && s.count >= 1 && s.count <= 7
  ? { day: s.day, count: s.count } : { day: '', count: 0 });
const DEFAULTS = Object.freeze({ level: 1, sound: true, vibe: true, seen: Object.freeze(['rifle']), coins: 0 });
// Pickups the player may have been introduced to (see src/discovery.js).
const PICKUPS = ['rifle', 'smg', 'sniper', 'bazooka', 'ak47', 'minigun', 'shotgun', 'tank', 'flame', 'laser'];

function defaultStorage() {
  try { return globalThis.localStorage; } catch { return undefined; }
}

// The war dog's name: letters (accents too), digits and single spaces, at most PET.nameMax characters.
export const cleanPetName = (v) => (typeof v === 'string' ? v.replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim().slice(0, PET.nameMax).trim() : '');

// Whose save this device holds (the account id), kept apart from the save: signing up or logging in with another
// account must not hand it this progress (it did: a new account got the owner's Operation 610). A save nobody owned
// yet, played before any login, still goes to the first account that comes in.
export const OWNER_KEY = 'esquadrao-z/save-owner/v1';
export function loadOwner(storage = defaultStorage()) {
  try { return storage?.getItem(OWNER_KEY) || null; } catch { return null; }
}
export function saveOwner(id, storage = defaultStorage()) {
  try { if (id) storage?.setItem(OWNER_KEY, id); else storage?.removeItem(OWNER_KEY); } catch { /* ignore */ }
}
export const isOwnSave = (owner, userId) => !owner || owner === userId;
// A new account's start on a device that held someone else's progress: everything fresh but the sound settings.
export const freshSaveFor = (save) => normalizeSave({ season: SEASON, sound: save.sound, vibe: save.vibe, soundsOff: save.soundsOff });

export function loadSave(storage = defaultStorage()) {
  let data = null;
  try { data = JSON.parse(storage?.getItem(SAVE_KEY) ?? 'null'); } catch { data = null; }
  return normalizeSave(data);
}

// Any stored or downloaded save, repaired into a valid one (defaults for anything missing or nonsense).
export function normalizeSave(data) {
  const fresh = () => ({ ...DEFAULTS, seen: [...DEFAULTS.seen], upgrades: noUpgrades(), ...extras(), ...ranking(), updatedAt: 0, prankSeen: 0, streak: streakOf(), training: trainingOf(), bonusDone: 0, soundsOff: [], achievements: [], medalsPaid: [], stats: statsOf(), pet: petOf(null), daily: { day: '', best: 0, paid: false, splits: null }, potChecked: '', prizes: {}, potPending: null, emperor: null, weekCrown: null, weekStorm: null, titles: 0, feedback: null });
  if (!data || typeof data !== 'object' || Array.isArray(data)) return fresh();
  // A save from another season starts over; only the sound and vibration settings carry on.
  if (data.season !== SEASON) {
    return { ...fresh(), sound: typeof data.sound === 'boolean' ? data.sound : DEFAULTS.sound, vibe: typeof data.vibe === 'boolean' ? data.vibe : DEFAULTS.vibe, soundsOff: soundsOffOf(data.soundsOff) };
  }
  const level = Number.isFinite(data.level) && data.level >= 1 ? Math.min(MAX_LEVEL, Math.floor(data.level)) : DEFAULTS.level;
  // Saves from before coins existed get a head start for the operations already cleared.
  const coins = !('coins' in data) ? COINS.oldSavePerLevel * (level - 1)
    : Number.isFinite(data.coins) && data.coins > 0 ? Math.min(MAX_COINS, Math.floor(data.coins)) : 0;
  const upgrades = noUpgrades();
  for (const id of Object.keys(upgrades)) {
    const v = data.upgrades?.[id];
    if (Number.isFinite(v) && v > 0) upgrades[id] = Math.min(UPGRADES[id].max, Math.floor(v));
  }
  return {
    level,
    sound: typeof data.sound === 'boolean' ? data.sound : DEFAULTS.sound,
    vibe: typeof data.vibe === 'boolean' ? data.vibe : DEFAULTS.vibe,
    seen: PICKUPS.filter((p) => p === 'rifle' || (Array.isArray(data.seen) && data.seen.includes(p))),
    coins,
    upgrades,
    ...extras(data),
    ...ranking(data, coins),
    updatedAt: stampOf(data.updatedAt),
    // When the owner set this save back by hand in the database (see pickSave).
    ...(stampOf(data.reset) ? { reset: stampOf(data.reset) } : {}),
    prankSeen: count(data.prankSeen),
    streak: streakOf(data.streak),
    training: trainingOf(data.training),
    bonusDone: count(data.bonusDone),
    soundsOff: soundsOffOf(data.soundsOff),
    achievements: achievementsOf(data.achievements),
    medalsPaid: achievementsOf(data.medalsPaid),
    pet: petOf(data.pet),
    emperor: data.emperor && /^\d{4}-\d{2}-\d{2}$/.test(data.emperor.day) && typeof data.emperor.on === 'boolean' ? { day: data.emperor.day, on: data.emperor.on, ...(data.emperor.skin === 'phoenix' && { skin: 'phoenix' }) } : null,
    weekCrown: data.weekCrown && /^\d{4}-\d{2}-\d{2}$/.test(data.weekCrown.from) && /^\d{4}-\d{2}-\d{2}$/.test(data.weekCrown.until) && typeof data.weekCrown.on === 'boolean' ? { from: data.weekCrown.from, until: data.weekCrown.until, on: data.weekCrown.on } : null,
    weekStorm: data.weekStorm && /^\d{4}-\d{2}-\d{2}$/.test(data.weekStorm.from) && /^\d{4}-\d{2}-\d{2}$/.test(data.weekStorm.until) && typeof data.weekStorm.on === 'boolean' ? { from: data.weekStorm.from, until: data.weekStorm.until, on: data.weekStorm.on } : null,
    titles: Number.isInteger(data.titles) && data.titles > 0 ? data.titles : 0,
    // The survey this account answered ({ id, choice, text, sent }), so it is asked once, on any device.
    feedback: data.feedback && typeof data.feedback.id === 'string' && ['easy', 'ok', 'hard'].includes(data.feedback.choice)
      ? { id: data.feedback.id, choice: data.feedback.choice, text: typeof data.feedback.text === 'string' ? data.feedback.text.slice(0, 500) : '', sent: data.feedback.sent === true, ...(Number.isInteger(data.feedback.wins) && { wins: data.feedback.wins }) } : null,
    potChecked: typeof data.potChecked === 'string' ? data.potChecked : '',
    // Where the player was when the current survey was first seen (see surveyDue in progress.js).
    ...(data.surveyStart && typeof data.surveyStart.id === 'string' && Number.isInteger(data.surveyStart.wins) ? { surveyStart: { id: data.surveyStart.id, wins: data.surveyStart.wins } } : {}),
    daily: { day: typeof data.daily?.day === 'string' ? data.daily.day : '', best: Number.isInteger(data.daily?.best) ? data.daily.best : 0, paid: data.daily?.paid === true, splits: splitsOf(data.daily?.splits) },
    stats: statsOf(data.stats),
    // Season pass: this month's points, the looks won and the months finished (see PASS in config.js).
    ...(data.pass && /^\d{4}-\d{2}$/.test(data.pass.month) && Number.isInteger(data.pass.xp) && data.pass.xp >= 0
      ? { pass: { month: data.pass.month, xp: data.pass.xp, ...(/^\d{4}-\d{2}-\d{2}$/.test(data.pass.dailyDay) && { dailyDay: data.pass.dailyDay }) } } : {}),
    ...(data.passGear && Array.isArray(data.passGear.owned) ? { passGear: { owned: data.passGear.owned.filter((g) => g in PASS.gear), on: (Array.isArray(data.passGear.on) ? data.passGear.on : []).filter((g) => g in PASS.gear && data.passGear.owned.includes(g)) } } : {}),
    ...(Array.isArray(data.passDone) ? { passDone: data.passDone.filter((m) => /^\d{4}-\d{2}$/.test(m)) } : {}),
    prizes: prizesOf(data.prizes),
    potPending: potPendingOf(data.potPending),
  };
}

// The war dog: owned, taken along, its name, the specializations bought and the one equipped. Whoever has the dog has
// Ataque (it comes with it; players who had the dog before the specializations get it here).
function petOf(p) {
  const owned = p?.owned === true;
  const specs = owned ? ['attack', ...Object.keys(PET_SPECS).filter((id) => id !== 'attack' && Array.isArray(p.specs) && p.specs.includes(id))] : [];
  const spec = owned ? (specs.includes(p.spec) ? p.spec : 'attack') : null;
  return { owned, on: owned && p?.on !== false, name: cleanPetName(p?.name), specs, spec };
}

// Prizes the game got from the server (pot, championship...), by id, with their coins: each one is paid once.
function prizesOf(p) {
  const out = {};
  if (!p || typeof p !== 'object' || Array.isArray(p)) return out;
  for (const [id, coins] of Object.entries(p)) if (id.length <= 64 && Number.isInteger(coins) && coins >= 0) out[id] = coins;
  return out;
}
// A daily challenge win the server has not taken into the pot yet ({ day, stars }), or null.
function potPendingOf(p) {
  return p && /^\d{4}-\d{2}-\d{2}$/.test(String(p.day)) && Number.isInteger(p.stars) && p.stars >= 1 && p.stars <= 3 ? { day: p.day, stars: p.stars } : null;
}

// When one device's save replaces another's, prizes only the other one got come along (with their coins), so a
// prize is never lost nor paid twice by switching devices.
export function mergePrizes(winner, loser) {
  if (!winner || !loser) return winner;
  winner.prizes ??= {};
  for (const [id, coins] of Object.entries(loser.prizes ?? {})) {
    if (id in winner.prizes) continue;
    winner.prizes[id] = coins;
    winner.coins = Math.min(MAX_COINS, (winner.coins ?? 0) + coins);
  }
  return winner;
}

// What only one of two saves has and cannot be lost with it: prizes, with their coins, the day's best daily challenge
// run and the answer to the survey (it would be asked again). Goes into the one that stays; returns whether anything did.
export function carryOver(winner, loser) {
  const prizes = Object.keys(loser.prizes ?? {}).some((id) => !(id in (winner.prizes ?? {})));
  const a = winner.daily ?? {}, b = loser.daily ?? {};
  const daily = (b.day ?? '') > (a.day ?? '') || (b.day === a.day && (b.best ?? 0) > (a.best ?? 0));
  const fa = winner.feedback, fb = loser.feedback;
  const answer = (fb?.id ?? '') > (fa?.id ?? '') || (!!fb && fb.id === fa?.id && (fb.wins ?? -1) > (fa.wins ?? -1));
  if (prizes) mergePrizes(winner, loser);
  if (daily) winner.daily = loser.daily;
  if (answer) winner.feedback = loser.feedback;
  return prizes || daily || answer;
}

// Which of two saves of the same account is further ahead: above 0 it is `a`, below 0 it is `b`, 0 when they are level.
// Numbers that only ever go up: the operation and, on the same one, the runs played and then the daily challenges won.
const num = (v) => (Number.isFinite(v) ? v : 0);
export function progressOrder(a, b) {
  // A save the owner set back by hand in the database (a newer `reset`) wins even over a more advanced one, or the
  // device would send its old progress right back (it happened with the test account in 2026-12-19).
  return num(a.reset) - num(b.reset) || num(a.level) - num(b.level)
    || num(a.stats?.runs) - num(b.stats?.runs) || num(a.stats?.dailies) - num(b.stats?.dailies);
}

// Whether the account's cloud save stays, instead of `save` taking its place: the one further ahead stays. When the two
// are level it depends on what the device had seen: `base` is the time of the cloud save it goes on from. A different
// one there now means another device wrote since, and that one stays. With `base` null (not known) the newest stays.
export function cloudWins(save, cloud, base, savedAt = save.updatedAt) {
  const order = progressOrder(save, cloud);
  if (order !== 0) return order < 0;
  return base === null ? num(cloud.updatedAt) > num(savedAt) : num(cloud.updatedAt) !== base;
}

// Of two saves of the same account, the one further ahead; on a tie, the newest.
export function pickSave(a, b) {
  if (!b) return a;
  if (!a) return b;
  return cloudWins(a, b, null) ? b : a;
}

// The save as it is stored (and uploaded to the account).
export const saveData = (save) => ({
  season: SEASON, level: save.level, sound: save.sound, vibe: save.vibe, seen: save.seen ?? [...DEFAULTS.seen], coins: save.coins ?? 0, upgrades: save.upgrades ?? noUpgrades(),
  items: save.items, missions: save.missions, skins: save.skins, skin: save.skin, rank: save.rank, updatedAt: save.updatedAt ?? 0, ...(save.reset ? { reset: save.reset } : {}),
  prankSeen: save.prankSeen ?? 0, streak: save.streak ?? streakOf(),
  training: save.training ?? trainingOf(), bonusDone: save.bonusDone ?? 0, soundsOff: save.soundsOff ?? [], achievements: save.achievements ?? [], medalsPaid: save.medalsPaid ?? [], pet: save.pet ?? petOf(null), daily: save.daily ?? { day: '', best: 0, paid: false, splits: null }, potChecked: save.potChecked ?? '', stats: save.stats ?? statsOf(), prizes: save.prizes ?? {}, potPending: save.potPending ?? null, emperor: save.emperor ?? null, weekCrown: save.weekCrown ?? null, weekStorm: save.weekStorm ?? null, titles: save.titles ?? 0, feedback: save.feedback ?? null, ...(save.pass ? { pass: save.pass } : {}), ...(save.passGear ? { passGear: save.passGear } : {}), ...(save.passDone ? { passDone: save.passDone } : {}), ...(save.surveyStart ? { surveyStart: save.surveyStart } : {}),
});

// When the save last changed, so two devices of one account can tell which is newer. Always later than the time it had,
// even when this device's clock is behind the one that wrote it. `at`: a given time, to keep a save as it came.
export function stampSave(save, at = null) { save.updatedAt = at ?? Math.max(Date.now(), num(save.updatedAt) + 1); }

// Stores the save, stamped.
export function saveSave(save, storage = defaultStorage(), at = null) {
  stampSave(save, at);
  try { storage?.setItem(SAVE_KEY, JSON.stringify(saveData(save))); } catch { /* ignore */ }
}
