// Coins and permanent upgrades (the barracks). Pure functions over the save object.
import { UPGRADES, COINS, ITEMS, SKINS, MISSIONS } from './config.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const starsFor = (survivors, peak) => {
  const ratio = survivors / Math.max(1, peak);
  return ratio >= 0.7 ? 3 : ratio >= 0.35 ? 2 : 1;
};

const basePay = (n) => COINS.base + COINS.perLevel * n;
export const winCoins = (n, stars, modifiers = 0) =>
  Math.round(basePay(n) * COINS.stars[clamp(stars, 1, 3)] * (1 + COINS.modifierBonus * modifiers));

export const lossCoins = (n, progress) => Math.floor(basePay(n) * COINS.lossShare * clamp(progress, 0, 1));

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
    startWeapon: lv('arsenal') > 0 ? 'smg' : 'rifle',
    cardTime: 1 + UPGRADES.cardTime.step * lv('cardTime'),
    threeOptions: lv('cardChoice') > 0,
    rareChance: UPGRADES.rareCard.step * lv('rareCard'),
  };
}

// Items: bought one at a time; a run takes at most `perRun` of each from the stock.
export function buyItem(save, id) {
  const item = ITEMS[id];
  if (!item || save.coins < item.cost) return false;
  save.coins -= item.cost;
  save.items[id] = (save.items[id] ?? 0) + 1;
  return true;
}
export const runItems = (save) => Object.fromEntries(Object.entries(ITEMS).map(([id, it]) => [id, Math.min(it.perRun, save.items?.[id] ?? 0)]));

// Looks: bought once (and worn right away), then picked for free.
export function buySkin(save, id) {
  const skin = SKINS[id];
  if (!skin || save.skins.includes(id) || save.coins < skin.cost) return false;
  save.coins -= skin.cost;
  save.skins.push(id);
  save.skin = id;
  return true;
}
export function pickSkin(save, id) {
  if (!save.skins.includes(id)) return false;
  save.skin = id;
  return true;
}

// What one run counts for the missions (built by main.js from the run's events).
const ONE_RUN = {
  dry: (r) => r.won && r.hadDog && r.puddleSteps === 0,
  vet: (r) => r.cleanDogKill,
  shotgun: (r) => r.won && r.weapon === 'shotgun',
  untouched: (r) => r.won && r.bossLosses === 0,
  army: (r) => r.atBoss >= 300,
};

// Adds a run to the stats and pays every mission it completes (once). Returns the ids completed now.
export function applyRun(save, r) {
  const st = save.stats;
  st.kills += r.kills;
  st.cards += r.cards;
  st.items += r.items;
  if (r.won || r.stars) st.starStreak = r.won && r.stars === 3 ? st.starStreak + 1 : 0;
  const done = [];
  for (const [id, m] of Object.entries(MISSIONS)) {
    if (save.missions.includes(id)) continue;
    const ok = m.stat ? st[m.stat] >= m.goal : ONE_RUN[id]?.(r);
    if (!ok) continue;
    save.missions.push(id);
    save.coins += m.reward;
    done.push(id);
  }
  return done;
}
