// Progress and settings saved on the device. Never throws (private mode, blocked storage).
import { UPGRADES, COINS } from './config.js';

export const SAVE_KEY = 'esquadrao-z/save/v1';
export const MAX_LEVEL = 9999;
const MAX_COINS = 1e9;
const noUpgrades = () => Object.fromEntries(Object.keys(UPGRADES).map((id) => [id, 0]));
const DEFAULTS = Object.freeze({ level: 1, sound: true, vibe: true, seen: Object.freeze(['rifle']), coins: 0 });
// Pickups the player may have been introduced to (see src/discovery.js).
const PICKUPS = ['rifle', 'smg', 'sniper', 'bazooka', 'ak47', 'minigun', 'shotgun', 'tank'];

function defaultStorage() {
  try { return globalThis.localStorage; } catch { return undefined; }
}

export function loadSave(storage = defaultStorage()) {
  let data = null;
  try { data = JSON.parse(storage?.getItem(SAVE_KEY) ?? 'null'); } catch { data = null; }
  if (!data || typeof data !== 'object') return { ...DEFAULTS, seen: [...DEFAULTS.seen], upgrades: noUpgrades() };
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
  };
}

export function saveSave(save, storage = defaultStorage()) {
  try {
    storage?.setItem(SAVE_KEY, JSON.stringify({
      level: save.level, sound: save.sound, vibe: save.vibe, seen: save.seen ?? [...DEFAULTS.seen], coins: save.coins ?? 0, upgrades: save.upgrades ?? noUpgrades(),
    }));
  } catch { /* ignore */ }
}
