import { test } from 'node:test';
import assert from 'node:assert/strict';
import { winCoins, lossCoins, upgradeCost, buyUpgrade, perksFrom, starsFor } from '../src/progress.js';
import { UPGRADES } from '../src/config.js';

const fresh = (coins = 0) => ({ coins, upgrades: { damage: 0, rate: 0, squad: 0, tank: 0 } });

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
    assert.ok(upgradeCost(id, 1) > upgradeCost(id, 0));
    assert.equal(upgradeCost(id, UPGRADES[id].max), null);
  }
});
test('buying spends coins and raises the level; without coins nothing changes', () => {
  const s = fresh(upgradeCost('damage', 0));
  assert.equal(buyUpgrade(s, 'damage'), true);
  assert.deepEqual(s, { coins: 0, upgrades: { damage: 1, rate: 0, squad: 0, tank: 0 } });
  assert.equal(buyUpgrade(s, 'damage'), false);
  assert.equal(s.upgrades.damage, 1);
  assert.equal(buyUpgrade(fresh(1e9), 'laser'), false);
});
test('upgrades turn into perks for the run', () => {
  assert.deepEqual(perksFrom(fresh().upgrades), { damage: 1, rate: 1, soldiers: 0, tankHp: 1 });
  const p = perksFrom({ damage: 2, rate: 3, squad: 4, tank: 1 });
  assert.ok(p.damage > 1 && p.rate > 1 && p.tankHp > 1);
  assert.equal(p.soldiers, 4);
});
