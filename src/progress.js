// Coins and permanent upgrades (the barracks). Pure functions over the save object.
import { MAP, HOLIDAYS, PASS, UPGRADES, COINS, ITEMS, SKINS, MISSION_TYPES, DAILY_MISSIONS, LONG_MISSIONS, MISSION_SERIES, STREAK, TRAINING, RANKS, BONUS, ACHIEVEMENTS, ACHIEVEMENT_STATS, CHEST, WEEKEND_EVENTS, PET, PET_SPECS, ITEM_PRICE, DAILY, ALL_BOSS_KINDS, MODIFIERS, MODIFIER_TWO_FROM } from './config.js';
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
// What one run of items costs at operation n (3 grenades, the air strike, the medkit and the speed: `perRun` of each).
export const kitCoins = (n) => Object.entries(ITEMS).reduce((sum, [id, item]) => sum + itemCost(id, n) * item.perRun, 0);
// An operation won pays the usual plus one run of items, so winning always covers the items it may take (the owner
// asked on 2026-12-30). Only the operation itself: the river, the daily, chests and the pass keep counting winCoins.
export const operationCoins = (n, stars, mods = 0) => winCoins(n, stars, mods) + kitCoins(n);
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
export function dailyLoadout(daily = null) {
  const top = Object.fromEntries(Object.entries(UPGRADES).map(([id, u]) => [id, u.max]));
  return { perks: perksFrom(top, {}), items: Object.fromEntries(Object.entries(ITEMS).map(([id, it]) => [id, it.perRun])), pet: daily?.spec ?? 'attack' };
}

export const runItems = (save) => Object.fromEntries(Object.entries(ITEMS).map(([id, it]) => [id, Math.min(it.perRun, save.items?.[id] ?? 0)]));

// Looks: bought once (and worn right away), then picked for free.
export function buySkin(save, id) {
  const skin = SKINS[id];
  if (!skin || skin.pass || save.skins.includes(id) || save.coins < skin.cost) return false;
  save.coins -= skin.cost;
  save.skins.push(id);
  save.skin = id;
  return true;
}
export function pickSkin(save, id) {
  if (!save.skins.includes(id)) return false;
  save.skin = id;
  if (save.emperor) save.emperor.on = false;
  if (save.weekCrown) save.weekCrown.on = false;
  if (save.weekStorm) save.weekStorm.on = false;
  return true;
}

// The emperor (the owner asked, 2026-12-18): the champion of a day's daily challenge may wear it on the next day
// (`day`, told by the server with the prizes). Looks only. It never replaces `save.skin`, so the uniform from before
// is back by itself when the day is over. `titles`: how many days the player has won.
// `skin`: what the daily champion wears; the Phoenix from the challenge of 2026-12-23 on (PHOENIX_FROM in api/_rank.js).
export function grantEmperor(save, day, titles = save.titles ?? 0, skin = 'emperor') {
  save.titles = Math.max(save.titles ?? 0, titles);
  if (save.emperor?.day !== day) save.emperor = { day, on: true, ...(skin !== 'emperor' && { skin }) };
}
// The week's winner of the most operations wears the Emperor all the next week (Monday `from` to Sunday `until`).
export function grantWeekCrown(save, from, until) {
  if (save.weekCrown?.from !== from) save.weekCrown = { from, until, on: true };
}
export const weekCrownReady = (save, today) => !!save.weekCrown && today >= save.weekCrown.from && today <= save.weekCrown.until;
export function toggleWeekCrown(save, today) {
  if (!weekCrownReady(save, today)) return false;
  save.weekCrown.on = !save.weekCrown.on;
  if (save.weekCrown.on && weekStormReady(save, today)) save.weekStorm.on = false;
  return true;
}
// The week's champion of the daily challenge wears the Tempestade all the next week (the owner asked on 2026-12-28).
// With the week's Emperor too, the Emperor comes on first, and one is worn at a time.
export function grantWeekStorm(save, from, until) {
  if (save.weekStorm?.from !== from) save.weekStorm = { from, until, on: !(weekCrownReady(save, from) && save.weekCrown.on) };
}
export const weekStormReady = (save, today) => !!save.weekStorm && today >= save.weekStorm.from && today <= save.weekStorm.until;
export function toggleWeekStorm(save, today) {
  if (!weekStormReady(save, today)) return false;
  save.weekStorm.on = !save.weekStorm.on;
  if (save.weekStorm.on && weekCrownReady(save, today)) save.weekCrown.on = false;
  return true;
}
export const emperorReady = (save, today) => save.emperor?.day === today;
// Whoever has the week's Emperor wears only it all week (the owner asked): a daily champion's Phoenix waits.
// The same for the Tempestade of the daily challenge's week champion.
export const wornSkin = (save, today) => {
  const crown = weekCrownReady(save, today), storm = weekStormReady(save, today);
  if (crown && save.weekCrown.on) return 'emperor';
  if (storm && save.weekStorm.on) return 'bolt';
  if (crown || storm) return save.skin;
  return emperorReady(save, today) && save.emperor.on ? save.emperor.skin ?? 'emperor' : save.skin;
};
export function toggleEmperor(save, today) {
  if (!emperorReady(save, today)) return false;
  save.emperor.on = !save.emperor.on;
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
    done.push({ ...x, paid, kind: m.daily.includes(x) ? 'daily' : 'long' });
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
  merit: meritOf(save), gold: save.skin === 'gold', skin: wornSkin(save, dailyDay()) ?? 'blue', medals: (save.achievements ?? []).length, passes: (save.passDone ?? []).length, played: save.stats?.runs ?? 0, seconds: Math.round(save.stats?.seconds ?? 0),
  ...(save.daily?.day && { daily: { day: save.daily.day, score: save.daily.best, ...(save.daily.splits && { splits: save.daily.splits }) } }),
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
    wardrobe: Object.keys(SKINS).filter((id) => !SKINS[id].pass).every((id) => save.skins?.includes(id)),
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

// The chest of a campaign-map milestone (see MAP), opened once when the milestone operation is won (kept in save.prizes,
// which the devices merge). Returns { coins, big } or { items: { id: count } }, or null.
export function marcoReward(save, n, rng = Math.random) {
  const id = `marco:${n}`;
  save.prizes ??= {};
  if (n % MAP.every !== 0 || id in save.prizes) return null;
  const win = winCoins(n, 3), r = rng();
  let out;
  if (r < MAP.big) out = { coins: win * MAP.bigWins, big: true };
  else if (r < MAP.big + (1 - MAP.big) / 2) {
    const k = (r - MAP.big) / ((1 - MAP.big) / 2);
    out = { coins: Math.round(win * (MAP.coins[0] + (MAP.coins[1] - MAP.coins[0]) * k)) };
  } else {
    const ids = Object.keys(ITEMS), items = {};
    for (let i = 0; i < MAP.items; i++) { const it = ids[Math.floor(rng() * ids.length) % ids.length]; items[it] = (items[it] ?? 0) + 1; }
    out = { items };
  }
  if (out.coins) save.coins = (save.coins ?? 0) + out.coins;
  else for (const [it, c] of Object.entries(out.items)) save.items[it] = (save.items[it] ?? 0) + c;
  save.prizes[id] = out.coins ?? 0; // the coins come along if another device's save wins (mergePrizes)
  return out;
}

// The weekend event of a date (local time): null from Monday to Friday; on Saturday and Sunday one of WEEKEND_EVENTS,
// taking turns week after week (counted from a fixed Monday, so every player gets the same one).
export function eventFor(date = new Date()) {
  const md = `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  for (const [id, h] of Object.entries(HOLIDAYS)) if (h.days.includes(md)) return id;
  const day = date.getDay();
  if (day !== 0 && day !== 6) return null;
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((day + 6) % 7));
  const weeks = Math.round((monday - new Date(2026, 0, 5)) / (7 * 86400000));
  const ids = Object.keys(WEEKEND_EVENTS);
  return ids[((weeks % ids.length) + ids.length) % ids.length];
}

// New Year: the first operation won on Jan 1 pays HOLIDAYS.newYear.firstWin once (its id kept in save.prizes, which the
// devices merge, so it is paid once per account). Returns the coins added.
export function newYearPrize(save, date = new Date()) {
  const W = HOLIDAYS.newYear.firstWin;
  const md = `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const id = `newyear:${date.getFullYear()}`;
  save.prizes ??= {};
  if (md !== W.day || save.prizes[id]) return 0;
  save.prizes[id] = W.coins;
  save.coins = (save.coins ?? 0) + W.coins;
  return W.coins;
}

// The war dog: bought once (PET.cost), then it can be taken along or left home.
export function buyPet(save) {
  if (save.pet?.owned || (save.coins ?? 0) < PET.cost) return false;
  save.coins -= PET.cost;
  save.pet = { owned: true, on: true, name: save.pet?.name ?? '', specs: ['attack'], spec: 'attack' };
  return true;
}
// A war dog specialization: bought once (and equipped right away), then picked for free between runs.
export function buyPetSpec(save, id) {
  const spec = PET_SPECS[id];
  if (!spec || !save.pet?.owned || (save.pet.specs ?? []).includes(id) || (save.coins ?? 0) < spec.cost) return false;
  save.coins -= spec.cost;
  save.pet = { ...save.pet, specs: [...(save.pet.specs ?? ['attack']), id], spec: id };
  return true;
}
export function pickPetSpec(save, id) {
  if (!save.pet?.owned || !(save.pet.specs ?? []).includes(id)) return false;
  save.pet = { ...save.pet, spec: id };
  return true;
}
// What the Farejador found on the road goes to the save: coins (PET_SPECS.sniffer.findCoins of a one-star win of
// operation `op`) or one item. Returns the coins added (0 for an item).
export function petFindReward(save, find, op) {
  if (find?.kind === 'item' && ITEMS[find.item]) { save.items[find.item] = (save.items[find.item] ?? 0) + 1; return 0; }
  const coins = Math.round(winCoins(op, 1) * PET_SPECS.sniffer.findCoins);
  save.coins = (save.coins ?? 0) + coins;
  return coins;
}
export function togglePet(save) {
  if (!save.pet?.owned) return false;
  save.pet = { ...save.pet, owned: true, on: !save.pet.on };
  return true;
}

// Daily challenge of a day (YYYY-MM-DD): the operation and the weapons draw (attempt) come from the date only.
// The hash of a day's date (the same on every device).
function dayHash(day) {
  let h = 2166136261;
  for (const ch of String(day)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  if (String(day) >= DAILY.mixFrom) {
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
    h = (h ^ (h >>> 16)) >>> 0;
  }
  return h;
}
const nextDay = (day) => new Date(Date.parse(`${day}T12:00:00Z`) + 864e5).toISOString().slice(0, 10);
// The day's own draws (scene, boss, weapons, modifiers, dog), given what the day before drew (`prev`, or null).
function dailyDraws(day, op, prev) {
  const rng = createRng(dayHash(`${day}#variety`));
  const theme = rng.pick(DAILY.themes.filter((t) => t !== prev?.theme));
  const boss = rng.pick(ALL_BOSS_KINDS.filter((b) => b !== prev?.boss));
  const first = rng.pick(DAILY.weapons);
  const second = rng.pick(DAILY.weapons.filter((w) => w !== first));
  const twin = rng.chance(0.5) ? 'sniper' : 'shotgun';
  const pool = Object.keys(MODIFIERS);
  const modifiers = [rng.pick(pool)];
  if (op >= MODIFIER_TWO_FROM) modifiers.push(rng.pick(pool.filter((m) => m !== modifiers[0])));
  const spec = rng.pick(Object.keys(PET_SPECS));
  return { theme, boss, weapons: [first, second], twin, modifiers, spec };
}
// Walks from the first day of the variety, so a day always knows what the day before drew (cached: one walk forward).
let drawn = { day: null, draws: null };
function drawsOf(day, op) {
  if (drawn.day === day) return drawn.draws;
  if (!(drawn.day && drawn.day < day)) drawn = { day: null, draws: null };
  let at = drawn.day ? nextDay(drawn.day) : DAILY.varietyFrom;
  let prev = drawn.draws;
  for (; at < day; at = nextDay(at)) prev = dailyDraws(at, opOf(at), prev);
  const draws = dailyDraws(day, op, prev);
  drawn = { day, draws };
  return draws;
}
const opOf = (day) => DAILY.minOp + (dayHash(day) % (DAILY.maxOp - DAILY.minOp + 1));
export function dailyFor(day) {
  const h = dayHash(day);
  const base = { day, op: opOf(day), attempt: 1 + ((h >>> 8) % 999983) };
  if (String(day) < DAILY.varietyFrom) return base;
  return { ...base, ...drawsOf(String(day), base.op) };
}
export const dailyUnlocked = (save) => (save.level ?? 1) - 1 >= DAILY.from;
// Whether winning operation n has just opened it (the win screen says so).
export const dailyJustOpened = (save, n) => n === DAILY.from && dailyUnlocked(save);
// A daily challenge run: keeps the best of the day and pays the player's share of a win. Returns the coins paid.
// Daily challenge points: zombies killed, soldiers alive at the end and a bonus for a quick boss.
export function dailyPoints({ kills, soldiers, bossSeconds }) {
  const P = DAILY.points;
  return Math.round(kills * P.kill + soldiers * P.soldier + Math.max(0, P.boss - bossSeconds * P.bossPerSecond));
}

export function dailyResult(save, day, { won, points, stars, splits = null }) {
  if (save.daily?.day !== day) save.daily = { day, best: 0, paid: false, splits: null };
  if (!won) return 0;
  // The best run of the day keeps its record points (see splitAt), to compare the next tries with.
  if (points > save.daily.best && Array.isArray(splits)) save.daily.splits = splits.map((s) => s && { soldiers: s.soldiers, kills: s.kills });
  save.daily.best = Math.max(save.daily.best, points);
  // The player gets DAILY.playerShare of the win; the rest goes to the day's pot (added by the server).
  const paid = Math.round(winCoins(dailyFor(day).op, stars) * DAILY.playerShare);
  save.coins = (save.coins ?? 0) + paid;
  // Counted apart (a daily run is not in `runs`): it tells which of two devices is ahead (progressOrder in storage.js).
  const st = (save.stats ??= {});
  st.dailies = (st.dailies ?? 0) + 1;
  return paid;
}
// What a daily win of operation `op` with `stars` adds to the day's pot (the part the player does not get).
export const dailyPot = (op, stars) => winCoins(op, stars) - Math.round(winCoins(op, stars) * DAILY.playerShare);
// The challenge day: the date in Brasília time (UTC-3), the same for every player.
export function dailyDay(date = new Date()) {
  const d = new Date(date.getTime() - 3 * 3600_000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

// Prizes from the server (the day's pot, the championship...): each id pays its coins once. Returns the coins added.
export function applyPrizes(save, prizes) {
  save.prizes ??= {};
  let added = 0;
  for (const p of prizes ?? []) {
    if (!p || typeof p.id !== 'string' || p.id in save.prizes || !Number.isInteger(p.coins) || p.coins < 0) continue;
    save.prizes[p.id] = p.coins;
    save.coins = (save.coins ?? 0) + p.coins;
    added += p.coins;
  }
  return added;
}

// Names the war dog (only one you have). The name shows over it in the runs.
export function namePet(save, name) {
  if (!save.pet?.owned) return false;
  save.pet = { ...save.pet, name: cleanPetName(name) };
  return true;
}

// The war dog turns golden once the player has bought the golden uniform (the owner asked: only for those who bought it).
export const petIsGold = (save) => (save.skins ?? []).includes('gold');

// Record points of a daily run: 25%, 50% and 75% of the road, then the boss. The index reached, or -1.
export const SPLITS = [0.25, 0.5, 0.75];
export function splitAt(progress, phase) {
  if (phase === 'boss') return SPLITS.length;
  let k = -1;
  SPLITS.forEach((p, i) => { if (progress >= p) k = i; });
  return k;
}
// How a run stands at a record point against `rec`: the day's leader (`vs` 'leader'; the owner asked, 2026-12-25) or
// the player's own record (when the player leads, or the leader's points are unknown). Texts, or null with nothing.
export function splitNote(now, rec, vs = 'record') {
  if (!rec || !now) return null;
  const ds = now.soldiers - rec.soldiers, dk = now.kills - rec.kills;
  const sign = (v) => (v > 0 ? `+${v}` : `${v}`);
  const who = vs === 'leader' ? { to: 'AO 1º', of: 'DO 1º' } : { to: 'AO RECORDE', of: 'DO RECORDE' };
  return {
    soldiers: ds ? `${sign(ds)} ${Math.abs(ds) === 1 ? 'SOLDADO' : 'SOLDADOS'} EM RELAÇÃO ${who.to}` : `MESMOS SOLDADOS ${who.of}`,
    kills: `${sign(dk)} ZUMBIS ELIMINADOS`,
    better: ds > 0 || (ds === 0 && dk > 0),
  };
}
// The daily end screen's lines about the ranking. `r`: the server's standing; `before`: the place before this run.
export function standingLines(r, before) {
  if (!r?.rank) return [];
  const lines = [];
  const n = (v) => v.toLocaleString('pt-BR');
  if (r.rank === 1 && before !== 1) lines.push('VOCÊ ASSUMIU A LIDERANÇA!');
  else lines.push(`VOCÊ ESTÁ EM ${r.rank}º LUGAR`);
  if (before && r.rank < before && r.rank > 1) lines.push(`VOCÊ SUBIU DA ${before}ª PARA A ${r.rank}ª POSIÇÃO`);
  if (r.above) {
    // A tie goes to whoever got there first: passing takes one point more than the gap.
    const gap = r.above.score - r.score + 1;
    lines.push(`${gap === 1 ? 'FALTA 1 PONTO' : `FALTAM ${n(gap)} PONTOS`} PARA ULTRAPASSAR ${r.above.name.toUpperCase()}`);
  }
  if (r.leader && r.rank > 1) lines.push(`LÍDER: ${r.leader.name.toUpperCase()} COM ${n(r.leader.score)} PONTOS`);
  if (r.pot) lines.push(`O POTE ATUAL É DE ${n(r.pot)} MOEDAS`);
  if (r.endsIn > 0) {
    const h = Math.floor(r.endsIn / 3600_000), m = Math.floor((r.endsIn % 3600_000) / 60_000);
    lines.push(`O DESAFIO FECHA EM ${h ? `${h} H ${m} MIN` : `${m} MIN`}`);
  }
  return lines;
}

// Whether the menu asks the survey now. With `afterWins`, it waits until the player wins that many operations (rio
// and the daily challenge not counted) from the first time this survey was seen, kept in save.surveyStart (the owner
// asked to ask again, in 2026-12-21, only of whoever played 10 operations with the new difficulty).
export function surveyDue(save, survey) {
  if (save.level < survey.fromLevel) return false;
  // A repeating survey (`every`, the owner asked on 2026-12-25): asks again each `every` operations won since the last
  // answer, or since the player first saw it.
  if (survey.every) {
    const wins = save.stats?.bosses ?? 0;
    if (save.feedback?.id === survey.id && Number.isInteger(save.feedback.wins)) return wins - save.feedback.wins >= survey.every;
    if (save.surveyStart?.id !== survey.id) { save.surveyStart = { id: survey.id, wins }; return false; }
    return wins - save.surveyStart.wins >= survey.every;
  }
  if (save.feedback?.id === survey.id) return false;
  if (!survey.afterWins) return true;
  const wins = save.stats?.bosses ?? 0;
  if (save.surveyStart?.id !== survey.id) { save.surveyStart = { id: survey.id, wins }; return false; }
  return wins - save.surveyStart.wins >= survey.afterWins;
}

const ITEM_PLURAL = { grenade: 'Granadas', airstrike: 'Ataques aéreos', medkit: 'Kits médicos', speed: 'Velocidades' };
// Season pass (see PASS in config.js). `day`: the Brasília day ('YYYY-MM-DD').
export const passMonth = (day) => String(day).slice(0, 7);
export function passOf(save, day) {
  const month = passMonth(day);
  if (month < PASS.from) return null;
  const xp = save.pass?.month === month ? save.pass.xp : 0;
  return { month, xp, level: Math.min(PASS.levels, Math.floor(xp / PASS.perLevel)), season: PASS.seasons[month] ?? null };
}
// Points a run gives: `stars` of a win, missions done ({ kind }).
export const passXpOf = (r) => (r.won ? PASS.xp.win + PASS.xp.star * Math.max(0, (r.stars ?? 1) - 1) : 0)
  + (r.missions ?? []).reduce((s, m) => s + (m.kind === 'long' ? PASS.xp.longMission : PASS.xp.dailyMission), 0);
// What a level of a month's pass gives (`op`: the player's operation, for the coins).
export function passReward(level, month, op) {
  const season = PASS.seasons[month];
  if (level === PASS.levels && season?.skin) return { skin: season.skin, label: SKINS[season.skin].label };
  if (season?.perks?.[level]) return { perk: season.perks[level], label: PASS.gear[season.perks[level]] };
  if (PASS.items[level]) return { items: PASS.items[level], label: Object.entries(PASS.items[level]).map(([id, n]) => `${n} ${n > 1 ? ITEM_PLURAL[id] ?? ITEMS[id].label : ITEMS[id].label}`).join(' e ') };
  const coins = Math.round(winCoins(Math.max(1, op), 3) * PASS.coins);
  return { coins, label: `${coins.toLocaleString('pt-BR')} moedas` };
}
// Adds points (`r`: a run for passXpOf, `xp` as is, or `dailyWin`) and pays every level reached. Returns { xp, levels }.
export function addPassXp(save, day, r) {
  const p = passOf(save, day);
  if (!p) return { xp: 0, levels: [] };
  let xp = (r.xp ?? 0) + passXpOf(r);
  if (r.dailyWin) {
    if (save.pass?.dailyDay !== day) xp += PASS.xp.dailyWin;
  }
  save.pass = { month: p.month, xp: p.xp + xp, ...(r.dailyWin ? { dailyDay: day } : save.pass?.month === p.month && save.pass.dailyDay ? { dailyDay: save.pass.dailyDay } : {}) };
  const now = passOf(save, day), levels = [];
  for (let lv = p.level + 1; lv <= now.level; lv++) {
    const got = passReward(lv, p.month, save.level ?? 1);
    if (got.coins) save.coins += got.coins;
    for (const [id, n] of Object.entries(got.items ?? {})) save.items[id] = (save.items[id] ?? 0) + n;
    if (got.perk) {
      save.passGear ??= { owned: [], on: [] };
      if (!save.passGear.owned.includes(got.perk)) { save.passGear.owned.push(got.perk); save.passGear.on.push(got.perk); }
    }
    if (got.skin && !save.skins.includes(got.skin)) save.skins.push(got.skin);
    if (lv === PASS.levels) save.passDone = [...new Set([...(save.passDone ?? []), p.month])];
    levels.push({ level: lv, ...got });
  }
  return { xp, levels };
}
// The pass look worn for a part ('pet' or 'shots'): its kind ('arctic', 'ice'), or null.
export const passGearOn = (save, part) => (save.passGear?.on ?? []).find((g) => g.startsWith(`${part}:`))?.split(':')[1] ?? null;
export function togglePassGear(save, id) {
  if (!save.passGear?.owned.includes(id)) return false;
  const on = save.passGear.on;
  save.passGear.on = on.includes(id) ? on.filter((g) => g !== id) : [...on.filter((g) => g.split(':')[0] !== id.split(':')[0]), id];
  return true;
}
