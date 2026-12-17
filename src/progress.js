// Coins and permanent upgrades (the barracks). Pure functions over the save object.
import { UPGRADES, COINS, ITEMS, SKINS, MISSION_TYPES, DAILY_MISSIONS, LONG_MISSIONS, MISSION_SERIES, STREAK, TRAINING, RANKS, BONUS, ACHIEVEMENTS, ACHIEVEMENT_STATS, CHEST, WEEKEND_EVENTS, PET, ITEM_PRICE, DAILY } from './config.js';
import { createRng } from './rng.js';
import { cleanPetName } from './storage.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const starsFor = (survivors, peak) => {
  const ratio = survivors / Math.max(1, peak);
  return ratio >= 0.7 ? 3 : ratio >= 0.35 ? 2 : 1;
};

const basePay = (n) => COINS.base + COINS.perLevel * n;
export const winCoins = (n, stars, modifiers = 0) =>
  Math.round(basePay(n) * COINS.stars[clamp(stars, 1, 3)] * (1 + COINS.modifierBonus * modifiers));

export const lossCoins = (n, progress) => Math.floor(basePay(n) * COINS.lossShare * clamp(progress, 0, 1));

// River stage (see BONUS): the latest one opened by the operations won (15, 25, 35...), or null when it was played.
export function bonusFor(save) {
  const won = (save.level ?? 1) - 1;
  if (won < BONUS.first) return null;
  const op = BONUS.first + Math.floor((won - BONUS.first) / BONUS.every) * BONUS.every;
  return op > (save.bonusDone ?? 0) ? op : null;
}
export const bonusCoins = (n, stars) => BONUS.pay * winCoins(n, stars);

// Price of the next level of an upgrade that is at `level`; null when it is maxed (or unknown).
export function upgradeCost(id, level) {
  const u = UPGRADES[id];
  if (!u || level >= u.max) return null;
  return Math.round((u.cost * u.growth ** level) / 5) * 5;
}

// Upgrades with a `from` are locked until the player reaches that operation.
export const upgradeLocked = (save, id) => (UPGRADES[id]?.from ?? 0) > (save.level ?? 1);

export function buyUpgrade(save, id) {
  const cost = upgradeCost(id, save.upgrades?.[id] ?? 0);
  if (cost === null || upgradeLocked(save, id) || save.coins < cost) return false;
  save.coins -= cost;
  save.upgrades[id] = (save.upgrades[id] ?? 0) + 1;
  return true;
}

// Training of a maxed upgrade (see TRAINING): price of the next one when `done` were bought.
export function trainCost(id, done) {
  if (!TRAINING.ids.includes(id)) return null;
  const last = upgradeCost(id, UPGRADES[id].max - 1);
  return Math.round((last * TRAINING.growth ** (done + 1)) / 5) * 5;
}
export const canTrain = (save, id) => TRAINING.ids.includes(id) && (save.upgrades?.[id] ?? 0) >= UPGRADES[id].max;
export function buyTraining(save, id) {
  if (!canTrain(save, id)) return false;
  const t = (save.training ??= {});
  const cost = trainCost(id, t[id] ?? 0);
  if (save.coins < cost) return false;
  save.coins -= cost;
  t[id] = (t[id] ?? 0) + 1;
  return true;
}
// Merit is every training bought; the rank is the highest one it reaches ({ label, index, merit, next: merit of the next
// rank or null at the top }).
export const meritOf = (save) => TRAINING.ids.reduce((n, id) => n + (save.training?.[id] ?? 0), 0);
export function rankOf(merit) {
  let i = 0;
  while (i + 1 < RANKS.length && merit >= RANKS[i + 1][1]) i++;
  return { label: RANKS[i][0], index: i, merit, next: RANKS[i + 1]?.[1] ?? null, nextLabel: RANKS[i + 1]?.[0] ?? null };
}

export function perksFrom(upgrades = {}, training = {}) {
  const lv = (id) => upgrades[id] ?? 0;
  const tr = (id) => TRAINING.step * (training[id] ?? 0);
  return {
    damage: 1 + UPGRADES.damage.step * lv('damage') + tr('damage'),
    rate: 1 + UPGRADES.rate.step * lv('rate') + tr('rate'),
    soldiers: UPGRADES.squad.step * lv('squad'),
    tankHp: 1 + UPGRADES.tank.step * lv('tank') + tr('tank'),
    startWeapon: lv('arsenal') > 0 ? 'smg' : 'rifle',
    cardTime: 1 + UPGRADES.cardTime.step * lv('cardTime') + tr('cardTime'),
    threeOptions: lv('cardChoice') > 0,
    rareChance: UPGRADES.rareCard.step * lv('rareCard'),
  };
}

// Items: bought one at a time; a run takes at most `perRun` of each from the stock.
export function buyItem(save, id) {
  const item = ITEMS[id];
  if (!item) return false;
  const cost = itemCost(id, save.level ?? 1);
  if (save.coins < cost) return false;
  save.coins -= cost;
  save.items[id] = (save.items[id] ?? 0) + 1;
  return true;
}
// Daily challenge: the same loadout for everyone, the top one (the owner asked: a player at operation 500 had much
// more than one at 100): every upgrade at its max, no training, the full item allowance of a run (free, not taken from
// the stock) and the war dog.
export function dailyLoadout() {
  const top = Object.fromEntries(Object.entries(UPGRADES).map(([id, u]) => [id, u.max]));
  return { perks: perksFrom(top, {}), items: Object.fromEntries(Object.entries(ITEMS).map(([id, it]) => [id, it.perRun])), pet: true };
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

// Missions: how much one run counts toward each type (main.js builds the run summary from the run's events).
const MEASURE = {
  kills: (r) => r.kills,
  wins: (r) => (r.won ? 1 : 0),
  stars3: (r) => (r.won && r.stars === 3 ? 1 : 0),
  cards: (r) => r.cards,
  items: (r) => r.items,
  dogs: (r) => r.dogKills,
  dry: (r) => (r.won && r.hadDog && r.puddleSteps === 0 ? 1 : 0),
  vet: (r) => r.cleanDogKills,
  shotgun: (r) => (r.won && r.weapon === 'shotgun' ? 1 : 0),
  untouched: (r) => (r.won && r.bossLosses === 0 ? 1 : 0),
  army: (r) => (r.atBoss >= 300 ? 1 : 0),
  streak: (r) => (r.won && r.stars === 3 ? 1 : 0),
  modWins: (r) => (r.won && r.modifiers >= 2 ? 1 : 0),
};

// What a mission pays at operation `level`: 15% of its reward at the start, growing to all of it at operation 100
// (wins pay little early on, so missions must too, or the first operations get flooded with coins).
// Price of an item at operation `level` (see ITEM_PRICE).
const itemPriceFactor = (level) => 1 + Math.max(0, (level ?? 1) - ITEM_PRICE.from) * ITEM_PRICE.perLevel;
export const itemCost = (id, level) => Math.round(ITEMS[id].cost * itemPriceFactor(level));

// Past operation 100 the prize keeps growing like a win does (the owner found the challenges paying too little up there).
const pastHundred = (level) => winCoins(Math.max(100, level), 1) / winCoins(100, 1);
export const missionPay = (reward, level, type) => (MISSION_TYPES[type]?.fullPay ? Math.round(reward * itemPriceFactor(level))
  : Math.max(5, Math.round((reward * Math.min(1, 0.15 + (0.85 * (Math.max(1, level) - 1)) / 99) * pastHundred(level)) / 5) * 5));

// Coins of the streak prize at operation `level`, scaled like the missions.
export const streakPay = (coins, level) => (coins > 0 ? missionPay(coins, level) : 0);

// The local date before `day` (both YYYY-MM-DD).
function dayBefore(day) {
  const [y, m, d] = day.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d - 1));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
}

// The first open of `day` pays that day's prize of the streak. Returns { day, coins, items } or null (already paid).
export function claimStreak(save, day) {
  const st = (save.streak ??= { day: '', count: 0 });
  if (st.day === day) return null;
  const count = st.day === dayBefore(day) ? (st.count % STREAK.length) + 1 : 1;
  st.day = day;
  st.count = count;
  const prize = STREAK[count - 1];
  const coins = streakPay(prize.coins ?? 0, save.level ?? 1);
  save.coins += coins;
  for (const [id, n] of Object.entries(prize.items ?? {})) save.items[id] = (save.items[id] ?? 0) + n;
  return { day: count, coins, items: { ...(prize.items ?? {}) } };
}

export const missionText = (m) => {
  const t = MISSION_TYPES[m.type];
  return m.goal === 1 ? t.one : t.many.replace('{n}', m.goal.toLocaleString('pt-BR'));
};

// A fresh mission of a type: a daily one, or a challenge of series `series` (harder and better paid each series).
export function newMission(type, kind, series = 1) {
  const [goal, reward] = MISSION_TYPES[type][kind];
  const grow = kind === 'long' && !MISSION_TYPES[type].fixedGoal ? 1 + MISSION_SERIES.longGrowth * (series - 1) : 1;
  const pay = kind === 'long' ? 1 + (MISSION_TYPES[type].fixedGoal ? MISSION_SERIES.fixedPay : MISSION_SERIES.longPay) * (series - 1) : 1;
  return { type, goal: Math.round(goal * grow), reward: Math.round((reward * pay) / 10) * 10, progress: 0, done: false };
}

const hash = (text) => [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
function draw(kind, count, seed, series) {
  const rng = createRng(seed), pool = Object.keys(MISSION_TYPES).filter((t) => MISSION_TYPES[t][kind]), out = [];
  while (out.length < count && pool.length) out.push(newMission(pool.splice(rng.int(0, pool.length - 1), 1)[0], kind, series));
  return out;
}

// New daily missions when the day changes (`day` is the local date, YYYY-MM-DD); a new series of challenges when
// there are none or all are done.
export function refreshMissions(save, day) {
  const m = (save.missions ??= { day: null, series: 0, daily: [], long: [] });
  if (m.day !== day) { m.day = day; m.daily = draw('daily', DAILY_MISSIONS, hash(day), 1); }
  // Daily missions saved before their reward went up get the current one.
  for (const x of m.daily) if (!x.done) x.reward = Math.max(x.reward, newMission(x.type, 'daily').reward);
  if (!m.long.length || m.long.every((x) => x.done)) { m.series++; m.long = draw('long', LONG_MISSIONS, m.series * 7919 + 13, m.series); }
  // Missions whose goal no longer grows with the series (saved before that change) come down to it.
  for (const x of m.long) {
    const t = MISSION_TYPES[x.type];
    if (t.fixedGoal && !x.done && x.goal > t.long[0]) x.goal = t.long[0];
    // A challenge saved before its reward went up gets the current one.
    if (!x.done) x.reward = Math.max(x.reward, newMission(x.type, 'long', m.series).reward);
  }
  return m;
}

// Adds a run to every open mission and pays the ones it completes. Returns the missions completed now.
export function applyRun(save, r, day) {
  const m = refreshMissions(save, day), done = [];
  for (const x of [...m.daily, ...m.long]) {
    if (x.done) continue;
    const got = MEASURE[x.type](r);
    if (MISSION_TYPES[x.type].streak) x.progress = got ? x.progress + 1 : r.won ? 0 : x.progress;
    else x.progress += got;
    if (x.progress < x.goal) continue;
    x.progress = x.goal;
    x.done = true;
    const paid = missionPay(x.reward, save.level ?? 1, x.type);
    save.coins += paid;
    done.push({ ...x, paid });
  }
  refreshMissions(save, day);
  return done;
}

// Ranking totals: every run adds its stars, coins and missions; wins count for the week they happened in.
export function recordRun(save, r, week) {
  const t = save.rank;
  if (t.week !== week) { t.week = week; t.weekWins = 0; }
  t.stars += r.won ? r.stars : 0;
  t.coins += r.coins;
  t.missions += r.missions;
  if (r.won) t.weekWins++;
}

// What the game sends to the ranking: the highest operation won is the one before the next to play.
export const rankingScore = (save, week) => ({
  level: Math.max(0, save.level - 1), stars: save.rank.stars, missions: save.rank.missions,
  coins: save.rank.coins, week, weekWins: save.rank.week === week ? save.rank.weekWins : 0,
  merit: meritOf(save), gold: save.skin === 'gold', medals: (save.achievements ?? []).length, played: save.stats?.runs ?? 0,
  ...(save.daily?.day && { daily: { day: save.daily.day, score: save.daily.best } }),
});

// Achievements: adds a run (or nothing, `r` null, after a purchase) to the totals and unlocks every achievement whose
// goal is now met. Returns the ones unlocked now ([{ id, label }]).
export function checkAchievements(save, r) {
  const st = (save.stats ??= Object.fromEntries(ACHIEVEMENT_STATS.map((k) => [k, 0])));
  const got = (save.achievements ??= []);
  if (r) {
    st.kills += r.kills ?? 0;
    st.dogs += r.dogKills ?? 0;
    st.cards += r.cards ?? 0;
    if (r.won && r.bonus) st.river++;
    if (r.won && !r.bonus && r.stars === 3) st.stars3++;
    st.runs++;
    if (r.won) st.wins++;
    if (r.won && !r.bonus) st.bosses++;
    st.lost += r.lost ?? 0;
    st.items += r.items ?? 0;
    st.best = Math.max(st.best, r.peak ?? 0);
    st.seconds += Math.round(r.seconds ?? 0);
  }
  const won = Math.max(0, (save.level ?? 1) - 1);
  const met = {
    untouched: r && r.won && !r.bonus && r.bossLosses === 0,
    army: r && r.atBoss >= 300,
    wardrobe: Object.keys(SKINS).every((id) => save.skins?.includes(id)),
    marshal: rankOf(meritOf(save)).next === null,
  };
  const now = [];
  for (const [id, a] of Object.entries(ACHIEVEMENTS)) {
    if (got.includes(id)) continue;
    const ok = a.level ? won >= a.level : a.stat ? st[a.stat] >= a.goal : !!met[id];
    if (!ok) continue;
    got.push(id);
    now.push({ id, label: a.label, reward: a.reward });
  }
  // Every medal pays its prize once (`medalsPaid`), the ones just won and any from before the prizes existed.
  const paid = (save.medalsPaid ??= []);
  for (const id of got) {
    if (paid.includes(id)) continue;
    paid.push(id);
    save.coins = (save.coins ?? 0) + ACHIEVEMENTS[id].reward;
  }
  return now;
}

// Chest after a 3-star win: coins or an item, added to the save. Returns { coins } or { item, count }.
export function openChest(save, n, rng = Math.random) {
  const r = rng();
  if (r < CHEST.coinsChance) {
    const [lo, hi] = CHEST.coins;
    const coins = Math.round(winCoins(n, 1) * (lo + ((hi - lo) * r) / CHEST.coinsChance));
    save.coins += coins;
    return { coins };
  }
  const ids = Object.keys(ITEMS);
  const k = ((r - CHEST.coinsChance) / (1 - CHEST.coinsChance)) * ids.length;
  const item = ids[Math.min(ids.length - 1, Math.floor(k))];
  const count = k % 1 < CHEST.twoItems ? 2 : 1;
  save.items[item] = (save.items[item] ?? 0) + count;
  return { item, count };
}

// The weekend event of a date (local time): null from Monday to Friday; on Saturday and Sunday one of WEEKEND_EVENTS,
// taking turns week after week (counted from a fixed Monday, so every player gets the same one).
export function eventFor(date = new Date()) {
  const day = date.getDay();
  if (day !== 0 && day !== 6) return null;
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((day + 6) % 7));
  const weeks = Math.round((monday - new Date(2026, 0, 5)) / (7 * 86400000));
  const ids = Object.keys(WEEKEND_EVENTS);
  return ids[((weeks % ids.length) + ids.length) % ids.length];
}

// The war dog: bought once (PET.cost), then it can be taken along or left home.
export function buyPet(save) {
  if (save.pet?.owned || (save.coins ?? 0) < PET.cost) return false;
  save.coins -= PET.cost;
  save.pet = { owned: true, on: true, name: save.pet?.name ?? '' };
  return true;
}
export function togglePet(save) {
  if (!save.pet?.owned) return false;
  save.pet = { ...save.pet, owned: true, on: !save.pet.on };
  return true;
}

// Daily challenge of a day (YYYY-MM-DD): the operation and the weapons draw (attempt) come from the date only.
export function dailyFor(day) {
  let h = 2166136261;
  for (const ch of String(day)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  if (String(day) >= DAILY.mixFrom) {
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
    h = (h ^ (h >>> 16)) >>> 0;
  }
  return { day, op: DAILY.minOp + (h % (DAILY.maxOp - DAILY.minOp + 1)), attempt: 1 + ((h >>> 8) % 999983) };
}
export const dailyUnlocked = (save) => (save.level ?? 1) - 1 >= DAILY.from;
// A daily challenge run: keeps the best of the day and pays the player's share of a win. Returns the coins paid.
// Daily challenge points: zombies killed, soldiers alive at the end and a bonus for a quick boss.
export function dailyPoints({ kills, soldiers, bossSeconds }) {
  const P = DAILY.points;
  return Math.round(kills * P.kill + soldiers * P.soldier + Math.max(0, P.boss - bossSeconds * P.bossPerSecond));
}

export function dailyResult(save, day, { won, points, stars }) {
  if (save.daily?.day !== day) save.daily = { day, best: 0, paid: false };
  if (!won) return 0;
  save.daily.best = Math.max(save.daily.best, points);
  // The player gets DAILY.playerShare of the win; the rest goes to the day's pot (added by the server).
  const paid = Math.round(winCoins(dailyFor(day).op, stars) * DAILY.playerShare);
  save.coins = (save.coins ?? 0) + paid;
  return paid;
}
// What a daily win of operation `op` with `stars` adds to the day's pot (the part the player does not get).
export const dailyPot = (op, stars) => winCoins(op, stars) - Math.round(winCoins(op, stars) * DAILY.playerShare);
// The challenge day: the date in Brasília time (UTC-3), the same for every player.
export function dailyDay(date = new Date()) {
  const d = new Date(date.getTime() - 3 * 3600_000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

// Names the war dog (only one you have). The name shows over it in the runs.
export function namePet(save, name) {
  if (!save.pet?.owned) return false;
  save.pet = { ...save.pet, name: cleanPetName(name) };
  return true;
}

// The war dog turns golden once the player has bought the golden uniform (the owner asked: only for those who bought it).
export const petIsGold = (save) => (save.skins ?? []).includes('gold');
