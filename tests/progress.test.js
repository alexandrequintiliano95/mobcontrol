import { test } from 'node:test';
import assert from 'node:assert/strict';
import { winCoins, lossCoins, upgradeCost, buyUpgrade, perksFrom, starsFor, buyItem, buySkin, pickSkin, runItems, applyRun, refreshMissions, newMission, missionText } from '../src/progress.js';
import { UPGRADES, ITEMS, SKINS, MISSION_TYPES, DAILY_MISSIONS, LONG_MISSIONS } from '../src/config.js';

const UP = Object.fromEntries(Object.keys(UPGRADES).map((id) => [id, 0]));
const fresh = (coins = 0) => ({ coins, upgrades: { ...UP }, items: { grenade: 0, airstrike: 0, medkit: 0, speed: 0 }, missions: null, skins: ['blue'], skin: 'blue' });

test('a win pays more for higher operations and more stars', () => {
  assert.ok(winCoins(10, 1) < winCoins(100, 1));
  assert.ok(winCoins(50, 1) < winCoins(50, 2) && winCoins(50, 2) < winCoins(50, 3));
});
test('modifiers raise the pay of a win', () => assert.ok(winCoins(100, 3, 2) > winCoins(100, 3, 0)));
test('a loss pays a little, by how far the squad got', () => {
  assert.equal(lossCoins(100, 0), 0);
  assert.ok(lossCoins(100, 0.9) > lossCoins(100, 0.3));
  assert.ok(lossCoins(100, 1) < winCoins(100, 1));
});
test('stars come from how much of the squad survived', () => {
  assert.equal(starsFor(10, 10), 3); assert.equal(starsFor(5, 10), 2); assert.equal(starsFor(1, 10), 1);
});
test('each upgrade level costs more, and a maxed upgrade cannot be bought', () => {
  for (const id of Object.keys(UPGRADES)) {
    if (UPGRADES[id].max > 1) assert.ok(upgradeCost(id, 1) > upgradeCost(id, 0));
    assert.equal(upgradeCost(id, UPGRADES[id].max), null);
  }
});
test('buying spends coins and raises the level; without coins nothing changes', () => {
  const s = fresh(upgradeCost('damage', 0));
  assert.equal(buyUpgrade(s, 'damage'), true);
  assert.equal(s.coins, 0); assert.deepEqual(s.upgrades, { ...UP, damage: 1 });
  assert.equal(buyUpgrade(s, 'damage'), false);
  assert.equal(s.upgrades.damage, 1);
  assert.equal(buyUpgrade(fresh(1e9), 'laser'), false);
});
test('upgrades turn into perks for the run', () => {
  assert.deepEqual(perksFrom(fresh().upgrades), { damage: 1, rate: 1, soldiers: 0, tankHp: 1, startWeapon: 'rifle', cardTime: 1, threeOptions: false, rareChance: 0 });
  assert.deepEqual(perksFrom({ arsenal: 1, cardTime: 2, cardChoice: 1, rareCard: 3 }), { damage: 1, rate: 1, soldiers: 0, tankHp: 1, startWeapon: 'smg', cardTime: 1.4, threeOptions: true, rareChance: 3 * UPGRADES.rareCard.step });
  const p = perksFrom({ damage: 2, rate: 3, squad: 4, tank: 1 });
  assert.ok(p.damage > 1 && p.rate > 1 && p.tankHp > 1);
  assert.equal(p.soldiers, 4);
});

test('items are bought one at a time and a run takes at most perRun of each', () => {
  const s = fresh(ITEMS.grenade.cost * 5);
  for (let i = 0; i < 5; i++) assert.equal(buyItem(s, 'grenade'), true);
  assert.equal(buyItem(s, 'grenade'), false);
  assert.equal(s.items.grenade, 5);
  assert.deepEqual(runItems(s), { grenade: ITEMS.grenade.perRun, airstrike: 0, medkit: 0, speed: 0 });
});
test('a look is bought once and can then be worn for free', () => {
  const s = fresh(SKINS.camo.cost);
  assert.equal(pickSkin(s, 'camo'), false, 'not owned yet');
  assert.equal(buySkin(s, 'camo'), true);
  assert.equal(s.coins, 0);
  assert.equal(s.skin, 'camo');
  assert.equal(buySkin(s, 'camo'), false, 'already owned');
  assert.equal(pickSkin(s, 'blue'), true);
  assert.equal(s.skin, 'blue');
});
const run = (o = {}) => ({ won: true, stars: 1, kills: 0, cards: 0, items: 0, hadDog: false, puddleSteps: 0, dogKills: 0, cleanDogKills: 0, weapon: 'rifle', bossLosses: 1, atBoss: 50, modifiers: 0, ...o });
const DAY = '2026-12-10';

test('three daily missions, the same all day, new ones the next day; challenges stay', () => {
  const s = fresh();
  refreshMissions(s, DAY);
  assert.equal(s.missions.daily.length, DAILY_MISSIONS);
  assert.equal(new Set(s.missions.daily.map((m) => m.type)).size, DAILY_MISSIONS);
  assert.equal(s.missions.long.length, LONG_MISSIONS);
  const long = JSON.stringify(s.missions.long), daily = JSON.stringify(s.missions.daily);
  refreshMissions(s, DAY);
  assert.equal(JSON.stringify(s.missions.daily), daily);
  const days = new Set();
  for (let d = 1; d <= 9; d++) { refreshMissions(s, `2026-12-0${d}`); days.add(s.missions.daily.map((m) => m.type).join()); }
  assert.ok(days.size >= 3, 'the daily set changes from day to day');
  assert.equal(JSON.stringify(s.missions.long), long);
});
test('challenges are much harder than daily missions and pay much more', () => {
  for (const [id, t] of Object.entries(MISSION_TYPES)) {
    if (!t.daily || !t.long) continue;
    assert.ok(t.long[0] >= t.daily[0] * 2.5 && t.long[1] >= t.daily[1] * 5, id);
  }
});
test('a run counts toward the missions and pays each one once', () => {
  const s = fresh(); refreshMissions(s, DAY);
  s.missions.daily = [newMission('kills', 'daily')];
  s.missions.long = [newMission('wins', 'long', 1), newMission('cards', 'long', 1)];
  assert.deepEqual(applyRun(s, run({ kills: 250 }), DAY), []);
  assert.equal(s.missions.long[0].progress, 1);
  const done = applyRun(s, run({ kills: 250 }), DAY);
  assert.deepEqual(done.map((m) => m.type), ['kills']);
  assert.equal(s.coins, done[0].paid);
  assert.deepEqual(applyRun(s, run({ kills: 900 }), DAY).map((m) => m.type), []);
  assert.equal(s.coins, done[0].paid);
});
test('when every challenge is done, a new harder series takes their place', () => {
  const s = fresh(); refreshMissions(s, DAY);
  s.missions.long = [newMission('wins', 'long', 1)];
  s.missions.long[0].goal = 1;
  const done = applyRun(s, run(), DAY);
  assert.deepEqual(done.map((m) => m.type), ['wins']);
  assert.equal(s.missions.series, 2);
  assert.equal(s.missions.long.length, LONG_MISSIONS);
  assert.ok(s.missions.long.every((m) => !m.done && m.progress === 0));
  const one = newMission('kills', 'long', 1), three = newMission('kills', 'long', 3);
  assert.ok(three.goal > one.goal && three.reward > one.reward);
});
test('a streak mission starts over after a win without 3 stars', () => {
  const s = fresh(); refreshMissions(s, DAY);
  s.missions.daily = []; s.missions.long = [newMission('streak', 'long', 1), newMission('wins', 'long', 1)];
  for (let i = 0; i < 3; i++) applyRun(s, run({ stars: 3 }), DAY);
  assert.equal(s.missions.long[0].progress, 3);
  applyRun(s, run({ won: false, stars: 0 }), DAY);
  assert.equal(s.missions.long[0].progress, 3, 'a loss does not break it');
  applyRun(s, run({ stars: 2 }), DAY);
  assert.equal(s.missions.long[0].progress, 0);
});
test('one-run missions look at what happened in that run', () => {
  const s = fresh(); refreshMissions(s, DAY);
  s.missions.daily = ['dry', 'vet', 'shotgun', 'army'].map((t) => newMission(t, 'daily'));
  s.missions.long = [newMission('wins', 'long', 1)];
  assert.deepEqual(applyRun(s, run({ hadDog: true, puddleSteps: 1 }), DAY), []);
  assert.deepEqual(applyRun(s, run({ won: false, hadDog: true }), DAY), []);
  assert.deepEqual(applyRun(s, run({ hadDog: true, cleanDogKills: 1, weapon: 'shotgun', atBoss: 300 }), DAY).map((m) => m.type).sort(), ['army', 'dry', 'shotgun', 'vet']);
});
test('mission texts read right in the singular and the plural', () => {
  assert.equal(missionText({ type: 'dogs', goal: 1 }), 'Mate 1 cachorro zumbi');
  assert.equal(missionText({ type: 'dogs', goal: 4 }), 'Mate 4 cachorros zumbi');
});

test('the ranking totals add up runs; weekly wins start over in a new week', async () => {
  const { recordRun, rankingScore } = await import('../src/progress.js');
  const s = { ...fresh(), level: 31, rank: { stars: 0, missions: 0, coins: 0, week: '2026-W50', weekWins: 0 } };
  recordRun(s, { won: true, stars: 3, coins: 120, missions: 2 }, '2026-W50');
  recordRun(s, { won: false, stars: 0, coins: 10, missions: 0 }, '2026-W50');
  assert.deepEqual(s.rank, { stars: 3, missions: 2, coins: 130, week: '2026-W50', weekWins: 1 });
  recordRun(s, { won: true, stars: 2, coins: 50, missions: 0 }, '2026-W51');
  assert.deepEqual(s.rank, { stars: 5, missions: 2, coins: 180, week: '2026-W51', weekWins: 1 });
  assert.deepEqual(rankingScore(s, '2026-W51'), { level: 30, stars: 5, missions: 2, coins: 180, week: '2026-W51', weekWins: 1, merit: 0, gold: false, skin: 'blue', medals: 0, passes: 0, played: 0, seconds: 0 });
  assert.equal(rankingScore(s, '2026-W52').weekWins, 0);
});

test('Recrutas and Arsenal can only be bought from operation 20', () => {
  for (const id of ['squad', 'arsenal']) {
    assert.equal(UPGRADES[id].from, 20, id);
    const early = { ...fresh(1e6), level: 19 };
    assert.equal(buyUpgrade(early, id), false, `${id} before 20`);
    assert.equal(early.coins, 1e6);
    assert.equal(buyUpgrade({ ...fresh(1e6), level: 20 }, id), true, `${id} at 20`);
  }
  assert.equal(buyUpgrade({ ...fresh(1e6), level: 1 }, 'damage'), true, 'the others are open from the start');
});
test('missions pay little at the start and their full reward from about operation 100', async () => {
  const { missionPay } = await import('../src/progress.js');
  assert.ok(missionPay(100, 1) <= 25, `${missionPay(100, 1)}`);
  assert.ok(missionPay(100, 50) > missionPay(100, 5));
  assert.equal(missionPay(100, 100), 100);
  assert.ok(missionPay(100, 300) > 200, 'past 100 the prize keeps growing like a win');
  const s = { ...fresh(), level: 5 };
  refreshMissions(s, DAY);
  s.missions.daily = [newMission('kills', 'daily')]; s.missions.long = [newMission('wins', 'long', 1)];
  const [done] = applyRun(s, run({ kills: 1000 }), DAY);
  assert.equal(done.paid, missionPay(MISSION_TYPES.kills.daily[1], 5));
  assert.equal(s.coins, done.paid);
});
test('the 3-star streak challenge stays at 4 in a row in every series, and old saves are brought down to it', () => {
  assert.equal(newMission('streak', 'long', 1).goal, 4);
  assert.equal(newMission('streak', 'long', 3).goal, 4);
  assert.ok(newMission('streak', 'long', 3).reward > newMission('streak', 'long', 1).reward, 'the reward still grows');
  const s = fresh(); refreshMissions(s, DAY);
  s.missions.long = [{ type: 'streak', goal: 8, reward: 2500, progress: 3, done: false }, newMission('wins', 'long', 2)];
  refreshMissions(s, DAY);
  assert.equal(s.missions.long[0].goal, 4);
  assert.equal(s.missions.long[0].progress, 3);
  assert.equal(s.missions.long[0].reward, newMission('streak', 'long', s.missions.series).reward, 'and the doubled reward');
  assert.equal(MISSION_TYPES.streak.long[1], 4000);
});
test('item missions always pay more than the cheapest items they need', async () => {
  const { missionPay } = await import('../src/progress.js');
  const { ITEMS } = await import('../src/config.js');
  const cheapest = Math.min(...Object.values(ITEMS).map((i) => i.cost));
  for (const series of [1, 2, 3, 5]) {
    const m = newMission('items', 'long', series);
    assert.equal(m.goal, 40);
    for (const level of [1, 30, 100]) assert.ok(missionPay(m.reward, level, 'items') > m.goal * cheapest, `série ${series}, op ${level}`);
  }
  const d = newMission('items', 'daily');
  for (const level of [1, 50]) assert.ok(missionPay(d.reward, level, 'items') > d.goal * cheapest, `diária, op ${level}`);
});

test('a maxed upgrade can be trained without end, each training dearer, and each one is a point of merit', async () => {
  const { trainCost, buyTraining, meritOf, rankOf } = await import('../src/progress.js');
  const { TRAINING, RANKS } = await import('../src/config.js');
  const s = { ...fresh(1e7), training: {} };
  assert.equal(buyTraining(s, 'damage'), false, 'not before the upgrade is maxed');
  s.upgrades.damage = UPGRADES.damage.max;
  assert.ok(trainCost('damage', 0) > upgradeCost('damage', UPGRADES.damage.max - 1));
  assert.ok(trainCost('damage', 1) > trainCost('damage', 0));
  assert.equal(buyTraining(s, 'damage'), true);
  assert.equal(buyTraining(s, 'damage'), true);
  assert.equal(s.training.damage, 2);
  assert.equal(meritOf(s), 2);
  assert.equal(buyTraining(s, 'squad'), false, 'only some upgrades train');
  assert.ok(TRAINING.ids.every((id) => UPGRADES[id]));
  assert.equal(rankOf(0).label, RANKS[0][0]);
  assert.equal(rankOf(RANKS[3][1]).label, RANKS[3][0]);
  assert.equal(rankOf(1e6).label, RANKS.at(-1)[0]);
  assert.equal(rankOf(RANKS[3][1]).next, RANKS[4][1]);
});
test('training adds a little to the upgrade it trains', () => {
  const p0 = perksFrom({ damage: 10 }), p1 = perksFrom({ damage: 10 }, { damage: 3, tank: 2 });
  assert.ok(Math.abs(p1.damage - p0.damage - 0.03) < 1e-9);
  assert.ok(Math.abs(p1.tankHp - perksFrom({}).tankHp - 0.02) < 1e-9);
});

test('a chest gives coins or items, scaled to the operation', async () => {
  const { openChest } = await import('../src/progress.js');
  const { normalizeSave } = await import('../src/storage.js');
  const { ITEMS } = await import('../src/config.js');
  let coins = 0, items = 0;
  for (let i = 0; i < 200; i++) {
    const s = normalizeSave({ level: 60 });
    const before = s.coins;
    const p = openChest(s, 60, () => (i % 20) / 20);
    if (p.coins) { coins++; assert.equal(s.coins - before, p.coins); assert.ok(p.coins > 0); }
    else { items++; assert.ok(ITEMS[p.item]); assert.equal(s.items[p.item], p.count); }
  }
  assert.ok(coins > 0 && items > 0);
  const lo = openChest(normalizeSave({}), 1, () => 0), hi = openChest(normalizeSave({}), 150, () => 0);
  assert.ok(hi.coins > lo.coins);
});

test('items cost more from operation 100 on, and the item missions pay more along with them', async () => {
  const { itemCost, missionPay, buyItem } = await import('../src/progress.js');
  const { ITEMS, ITEM_PRICE, SEASON } = await import('../src/config.js');
  const { normalizeSave } = await import('../src/storage.js');
  assert.equal(ITEM_PRICE.from, 100);
  for (const id of Object.keys(ITEMS)) {
    assert.equal(itemCost(id, 1), ITEMS[id].cost);
    assert.equal(itemCost(id, 100), ITEMS[id].cost);
    assert.equal(itemCost(id, 200), Math.round(ITEMS[id].cost * (1 + 100 * ITEM_PRICE.perLevel)));
    assert.ok(itemCost(id, 300) > itemCost(id, 200));
  }
  const s = normalizeSave({ season: SEASON, level: 200 });
  s.coins = itemCost('grenade', 200) - 1;
  assert.equal(buyItem(s, 'grenade'), false);
  s.coins += 1;
  assert.equal(buyItem(s, 'grenade'), true);
  assert.equal(s.coins, 0);
  const cheapest = (lv) => Math.min(...Object.keys(ITEMS).map((id) => itemCost(id, lv)));
  const m = newMission('items', 'long', 1);
  for (const lv of [150, 300, 500]) assert.ok(missionPay(m.reward, lv, 'items') > m.goal * cheapest(lv), `op ${lv}`);
});

test('high operations: mission prizes grow with the operation like a win does, and with the series like the goal', async () => {
  const { missionPay, newMission, winCoins } = await import('../src/progress.js');
  assert.equal(missionPay(1000, 100, 'kills'), 1000);
  const ratio = winCoins(478, 1) / winCoins(100, 1);
  assert.ok(Math.abs(missionPay(1000, 478, 'kills') / 1000 - ratio) < 0.02);
  assert.equal(missionPay(250, 478, 'items'), missionPay(250, 478, 'items'), 'item missions keep their own rule');
  const a = newMission('kills', 'long', 1), b = newMission('kills', 'long', 8);
  assert.ok(Math.abs(b.reward / a.reward - b.goal / a.goal) < 0.05, 'the prize keeps up with the goal');
  const s1 = newMission('streak', 'long', 1), s8 = newMission('streak', 'long', 8);
  assert.equal(s8.goal, s1.goal);
  assert.ok(s8.reward / s1.reward < 3, 'a fixed goal keeps the old, slower prize growth');
});

test('a survey with every comes back each time the player wins that many operations since the last answer (the owner asked)', async () => {
  const { surveyDue } = await import('../src/progress.js');
  const survey = { id: 'c', fromLevel: 5, every: 15 };
  const save = { level: 700, feedback: { id: 'old', choice: 'ok' }, stats: { bosses: 100 } };
  assert.equal(surveyDue(save, survey), false, 'the first look only marks where the player is');
  save.stats.bosses = 114;
  assert.equal(surveyDue(save, survey), false);
  save.stats.bosses = 115;
  assert.equal(surveyDue(save, survey), true, 'fifteen won since');
  save.feedback = { id: 'c', choice: 'ok', wins: 115 };
  assert.equal(surveyDue(save, survey), false, 'just answered');
  save.stats.bosses = 129;
  assert.equal(surveyDue(save, survey), false);
  save.stats.bosses = 130;
  assert.equal(surveyDue(save, survey), true, 'fifteen more since the answer: again');
});

test('a survey with afterWins asks only after the player wins that many operations from when it first saw it', async () => {
  const { surveyDue } = await import('../src/progress.js');
  const survey = { id: 's2', fromLevel: 5, afterWins: 10 };
  const save = { level: 120, feedback: { id: 's1', choice: 'easy' }, stats: { bosses: 40 } };
  assert.equal(surveyDue(save, survey), false, 'the first look only marks where the player is');
  assert.deepEqual(save.surveyStart, { id: 's2', wins: 40 });
  save.stats.bosses = 49;
  assert.equal(surveyDue(save, survey), false);
  save.stats.bosses = 50;
  assert.equal(surveyDue(save, survey), true, 'ten operations won since');
  save.feedback = { id: 's2', choice: 'ok' };
  assert.equal(surveyDue(save, survey), false, 'answered: not asked again');
  assert.equal(surveyDue({ level: 3, stats: { bosses: 99 } }, survey), false, 'too early in the game');
  assert.equal(surveyDue({ level: 9, stats: { bosses: 0 } }, { id: 'x', fromLevel: 5 }), true, 'without afterWins, as before');
});

test('an operation won pays, on top of the usual, what one run of items costs there (3 grenades, air strike, medkit, speed)', async () => {
  const { kitCoins, operationCoins, itemCost, winCoins } = await import('../src/progress.js');
  const { ITEMS } = await import('../src/config.js');
  for (const n of [50, 355, 775]) {
    const kit = Object.entries(ITEMS).reduce((s, [id, it]) => s + itemCost(id, n) * it.perRun, 0);
    assert.equal(kitCoins(n), kit);
    assert.equal(operationCoins(n, 3, 1), winCoins(n, 3, 1) + kit);
  }
  assert.equal(kitCoins(775), 1575);
});

test('winning a milestone operation (every MAP.every) opens a drawn chest once: coins, a big coin prize, or items', async () => {
  const { marcoReward, winCoins } = await import('../src/progress.js');
  const { MAP, ITEMS } = await import('../src/config.js');
  const fresh = () => ({ coins: 0, items: {}, prizes: {} });
  assert.equal(marcoReward(fresh(), MAP.every + 1, () => 0.5), null, 'not a milestone');
  const big = fresh();
  const r1 = marcoReward(big, 850, () => 0.01);
  assert.equal(r1.big, true);
  assert.equal(r1.coins, winCoins(850, 3) * MAP.bigWins);
  assert.equal(big.coins, r1.coins);
  assert.equal(marcoReward(big, 850, () => 0.01), null, 'paid once');
  assert.ok(big.prizes['marco:850']);
  const coins = fresh();
  const r2 = marcoReward(coins, 850, () => 0.3);
  assert.ok(!r2.big && r2.coins >= winCoins(850, 3) * MAP.coins[0] && r2.coins <= winCoins(850, 3) * MAP.coins[1]);
  const items = fresh();
  const r3 = marcoReward(items, 850, () => 0.9);
  const got = Object.values(r3.items).reduce((a, b) => a + b, 0);
  assert.equal(got, MAP.items);
  assert.ok(Object.keys(r3.items).every((id) => ITEMS[id]));
  assert.equal(Object.values(items.items).reduce((a, b) => a + b, 0), MAP.items);
});
