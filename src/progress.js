// Coins and permanent upgrades (the barracks). Pure functions over the save object.
import { UPGRADES, COINS } from './config.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const starsFor = (survivors, peak) => {
  const ratio = survivors / Math.max(1, peak);
  return ratio >= 0.7 ? 3 : ratio >= 0.35 ? 2 : 1;
};

export const winCoins = (n, stars, modifiers = 0) =>
  Math.round((COINS.base + n) * COINS.stars[clamp(stars, 1, 3)] * (1 + COINS.modifierBonus * modifiers));

export const lossCoins = (n, progress) => Math.floor((COINS.base + n) * COINS.lossShare * clamp(progress, 0, 1));

// Price of the next level of an upgrade that is at `level`; null when it is maxed (or unknown).
export function upgradeCost(id, level) {
  const u = UPGRADES[id];
  if (!u || level >= u.max) return null;
  return Math.round((u.cost * u.growth ** level) / 5) * 5;
}

export function buyUpgrade(save, id) {
  const cost = upgradeCost(id, save.upgrades?.[id] ?? 0);
  if (cost === null || save.coins < cost) return false;
  save.coins -= cost;
  save.upgrades[id] = (save.upgrades[id] ?? 0) + 1;
  return true;
}

export function perksFrom(upgrades = {}) {
  const lv = (id) => upgrades[id] ?? 0;
  return {
    damage: 1 + UPGRADES.damage.step * lv('damage'),
    rate: 1 + UPGRADES.rate.step * lv('rate'),
    soldiers: UPGRADES.squad.step * lv('squad'),
    tankHp: 1 + UPGRADES.tank.step * lv('tank'),
  };
}
