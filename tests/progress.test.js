import { test } from 'node:test';
import assert from 'node:assert/strict';
import { winCoins, lossCoins, upgradeCost, buyUpgrade, perksFrom, starsFor, buyItem, buySkin, pickSkin, runItems, applyRun } from '../src/progress.js';
import { UPGRADES, ITEMS, SKINS, MISSIONS } from '../src/config.js';

const UP = Object.fromEntries(Object.keys(UPGRADES).map((id) => [id, 0]));
const fresh = (coins = 0) => ({ coins, upgrades: { ...UP }, items: { grenade: 0, airstrike: 0, medkit: 0 }, stats: { kills: 0, cards: 0, items: 0, starStreak: 0 }, missions: [], skins: ['blue'], skin: 'blue' });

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
  assert.deepEqual(perksFrom({ arsenal: 1, cardTime: 2, cardChoice: 1, rareCard: 3 }), { damage: 1, rate: 1, soldiers: 0, tankHp: 1, startWeapon: 'smg', cardTime: 1.4, threeOptions: true, rareChance: 0.30000000000000004 });
  const p = perksFrom({ damage: 2, rate: 3, squad: 4, tank: 1 });
  assert.ok(p.damage > 1 && p.rate > 1 && p.tankHp > 1);
  assert.equal(p.soldiers, 4);
});

test('items are bought one at a time and a run takes at most perRun of each', () => {
  const s = fresh(ITEMS.grenade.cost * 5);
  for (let i = 0; i < 5; i++) assert.equal(buyItem(s, 'grenade'), true);
  assert.equal(buyItem(s, 'grenade'), false);
  assert.equal(s.items.grenade, 5);
  assert.deepEqual(runItems(s), { grenade: ITEMS.grenade.perRun, airstrike: 0, medkit: 0 });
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
const run = (o = {}) => ({ won: true, stars: 1, kills: 0, cards: 0, items: 0, hadDog: false, puddleSteps: 0, cleanDogKill: false, weapon: 'rifle', bossLosses: 1, atBoss: 50, ...o });
test('counting missions add up across runs and pay once', () => {
  const s = fresh();
  assert.deepEqual(applyRun(s, run({ kills: 600 })), []);
  assert.deepEqual(applyRun(s, run({ kills: 600 })), ['kills1k']);
  assert.equal(s.coins, MISSIONS.kills1k.reward);
  assert.deepEqual(applyRun(s, run({ kills: 600 })), []);
  assert.equal(s.stats.kills, 1800);
});
test('the star streak breaks on a run without 3 stars', () => {
  const s = fresh();
  for (let i = 0; i < 4; i++) applyRun(s, run({ stars: 3 }));
  applyRun(s, run({ stars: 2 }));
  assert.equal(s.stats.starStreak, 0);
  for (let i = 0; i < 4; i++) assert.deepEqual(applyRun(s, run({ stars: 3 })), []);
  assert.deepEqual(applyRun(s, run({ stars: 3 })), ['stars5']);
});
test('one-run missions check what happened in that run', () => {
  const s = fresh();
  assert.deepEqual(applyRun(s, run({ hadDog: true, puddleSteps: 1 })), []);
  assert.deepEqual(applyRun(s, run({ won: false, hadDog: true })), []);
  assert.deepEqual(applyRun(s, run({ hadDog: true })).sort(), ['dry']);
  assert.deepEqual(applyRun(s, run({ cleanDogKill: true, won: false })), ['vet']);
  assert.deepEqual(applyRun(s, run({ weapon: 'shotgun', bossLosses: 0, atBoss: 300 })).sort(), ['army', 'shotgun', 'untouched']);
});
