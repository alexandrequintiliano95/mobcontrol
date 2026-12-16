// Progress and settings saved on the device. Never throws (private mode, blocked storage).
import { UPGRADES, COINS, ITEMS, MISSION_TYPES, SKINS, SEASON, TRAINING, ACHIEVEMENTS, ACHIEVEMENT_STATS, PET } from './config.js';

// Sound groups that can be turned off (see SOUND_GROUPS in audio.js; kept here so the save needs no audio code).
const SOUND_GROUP_IDS = ['weapons', 'blasts', 'creatures', 'game'];
const soundsOffOf = (v) => (Array.isArray(v) ? SOUND_GROUP_IDS.filter((id) => v.includes(id)) : []);

export const SAVE_KEY = 'esquadrao-z/save/v1';
export const MAX_LEVEL = 9999;
const MAX_COINS = 1e9;
const zeros = (table) => Object.fromEntries(Object.keys(table).map((id) => [id, 0]));
const noUpgrades = () => zeros(UPGRADES);
const count = (v) => (Number.isFinite(v) && v > 0 ? Math.min(1e9, Math.floor(v)) : 0);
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

export function loadSave(storage = defaultStorage()) {
  let data = null;
  try { data = JSON.parse(storage?.getItem(SAVE_KEY) ?? 'null'); } catch { data = null; }
  return normalizeSave(data);
}

// Any stored or downloaded save, repaired into a valid one (defaults for anything missing or nonsense).
export function normalizeSave(data) {
  const fresh = () => ({ ...DEFAULTS, seen: [...DEFAULTS.seen], upgrades: noUpgrades(), ...extras(), ...ranking(), updatedAt: 0, prankSeen: 0, streak: streakOf(), training: trainingOf(), bonusDone: 0, soundsOff: [], achievements: [], medalsPaid: [], stats: statsOf(), pet: { owned: false, on: false, name: '' }, daily: { day: '', best: 0, paid: false }, potChecked: '' });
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
    updatedAt: count(data.updatedAt),
    prankSeen: count(data.prankSeen),
    streak: streakOf(data.streak),
    training: trainingOf(data.training),
    bonusDone: count(data.bonusDone),
    soundsOff: soundsOffOf(data.soundsOff),
    achievements: achievementsOf(data.achievements),
    medalsPaid: achievementsOf(data.medalsPaid),
    pet: { owned: data.pet?.owned === true, on: data.pet?.owned === true && data.pet?.on !== false, name: cleanPetName(data.pet?.name) },
    potChecked: typeof data.potChecked === 'string' ? data.potChecked : '',
    daily: { day: typeof data.daily?.day === 'string' ? data.daily.day : '', best: Number.isInteger(data.daily?.best) ? data.daily.best : 0, paid: data.daily?.paid === true },
    stats: statsOf(data.stats),
  };
}

// Of two saves of the same account (this device and the cloud), the one further ahead; on a tie, the newest.
export function pickSave(a, b) {
  if (!b) return a;
  if (!a) return b;
  if (a.level !== b.level) return a.level > b.level ? a : b;
  return (b.updatedAt ?? 0) > (a.updatedAt ?? 0) ? b : a;
}

// The save as it is stored (and uploaded to the account).
export const saveData = (save) => ({
  season: SEASON, level: save.level, sound: save.sound, vibe: save.vibe, seen: save.seen ?? [...DEFAULTS.seen], coins: save.coins ?? 0, upgrades: save.upgrades ?? noUpgrades(),
  items: save.items, missions: save.missions, skins: save.skins, skin: save.skin, rank: save.rank, updatedAt: save.updatedAt ?? 0,
  prankSeen: save.prankSeen ?? 0, streak: save.streak ?? streakOf(),
  training: save.training ?? trainingOf(), bonusDone: save.bonusDone ?? 0, soundsOff: save.soundsOff ?? [], achievements: save.achievements ?? [], medalsPaid: save.medalsPaid ?? [], pet: save.pet ?? { owned: false, on: false }, daily: save.daily ?? { day: '', best: 0, paid: false }, potChecked: save.potChecked ?? '', stats: save.stats ?? statsOf(),
});

// Stores the save, stamped with when (`now`), so two devices of one account can tell which is newer.
export function saveSave(save, storage = defaultStorage(), now = Date.now()) {
  save.updatedAt = now;
  try { storage?.setItem(SAVE_KEY, JSON.stringify(saveData(save))); } catch { /* ignore */ }
}
