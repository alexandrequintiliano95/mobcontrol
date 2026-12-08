// Progress and settings saved on the device. Never throws (private mode, blocked storage).
import { UPGRADES, COINS, ITEMS, MISSION_TYPES, SKINS } from './config.js';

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
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// Ranking: nickname, random player id and the totals sent to the boards. Saves from before the ranking count the
// coins they hold as earned.
const ranking = (data = {}, coins = 0) => {
  const r = data.rank && typeof data.rank === 'object' ? data.rank : null;
  return {
    playerId: UUID.test(String(data.playerId)) ? data.playerId : null,
    playerName: typeof data.playerName === 'string' && data.playerName.trim().length >= 2 ? data.playerName.trim().slice(0, 16) : null,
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
const DEFAULTS = Object.freeze({ level: 1, sound: true, vibe: true, seen: Object.freeze(['rifle']), coins: 0 });
// Pickups the player may have been introduced to (see src/discovery.js).
const PICKUPS = ['rifle', 'smg', 'sniper', 'bazooka', 'ak47', 'minigun', 'shotgun', 'tank'];

function defaultStorage() {
  try { return globalThis.localStorage; } catch { return undefined; }
}

export function loadSave(storage = defaultStorage()) {
  let data = null;
  try { data = JSON.parse(storage?.getItem(SAVE_KEY) ?? 'null'); } catch { data = null; }
  if (!data || typeof data !== 'object') return { ...DEFAULTS, seen: [...DEFAULTS.seen], upgrades: noUpgrades(), ...extras(), ...ranking() };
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
  };
}

export function saveSave(save, storage = defaultStorage()) {
  try {
    storage?.setItem(SAVE_KEY, JSON.stringify({
      level: save.level, sound: save.sound, vibe: save.vibe, seen: save.seen ?? [...DEFAULTS.seen], coins: save.coins ?? 0, upgrades: save.upgrades ?? noUpgrades(),
      items: save.items, missions: save.missions, skins: save.skins, skin: save.skin,
      playerId: save.playerId, playerName: save.playerName, rank: save.rank,
    }));
  } catch { /* ignore */ }
}
