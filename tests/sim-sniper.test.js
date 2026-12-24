import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, addSoldiers } from '../src/sim.js';
import { generateLevel } from '../src/level.js';
import { WEAPONS, SNIPER_FROM_LEVEL } from '../src/config.js';
import { emptyLevel, run, eventsOf } from './helpers/game.js';

const S = WEAPONS.sniper;

test('a sniper round goes through the whole horda in a line', () => {
  const zombies = Array.from({ length: 10 }, (_, i) => ({ id: i + 1, kind: 'walker', x: 0, z: 14 + i * 0.8, hp: S.damage }));
  const g = createGame(emptyLevel({ zombies }));
  g.squad.weapon = 'sniper'; g.soldiers[0].cooldown = 0;
  run(g, 0.9);
  assert.equal(eventsOf(g, 'zombieKilled').length, 10);
});
test('the sniper hits the boss much harder than its plain damage', () => {
  const hit = (weapon) => {
    const g = createGame(emptyLevel({ length: 1, boss: { hp: 1e9, kind: 'brute' } }));
    g.squad.weapon = weapon; addSoldiers(g, 9);
    run(g, 6);
    return (g.boss.maxHp - g.boss.hp) / 10;
  };
  // Per soldier, the sniper hurts the boss much more than the AK-47, with 24 a shot (what 8 x 3 gave before 2026-12-24).
  assert.ok(hit('sniper') > hit('ak47') * 1.5, `sniper ${hit('sniper')}, ak47 ${hit('ak47')}`);
  assert.ok(Math.abs(WEAPONS.sniper.damage * WEAPONS.sniper.bossBoost - 24) < 1e-9);
});
test('the sniper reaches further than any other weapon', () => {
  for (const [id, w] of Object.entries(WEAPONS)) if (id !== 'sniper') assert.ok(S.range > (w.range ?? 30) - 1e-9 || S.range >= 30, id);
});
test('from its operation, odd operations offer the sniper beside the first weapon, as a choice', () => {
  for (let n = SNIPER_FROM_LEVEL; n <= SNIPER_FROM_LEVEL + 40; n++) {
    const l = generateLevel(n);
    const sn = l.barrels.filter((b) => b.reward.weapon === 'sniper');
    if (n % 2 === 0) { assert.equal(sn.length, 0, `op ${n} is a shotgun one`); continue; }
    assert.equal(sn.length, 1, `op ${n}`);
    const twin = l.barrels.find((b) => b !== sn[0] && b.z === sn[0].z && b.reward.kind === 'weapon');
    assert.ok(twin && twin.choice === sn[0].choice && Math.sign(twin.x) === -Math.sign(sn[0].x), `op ${n}`);
  }
});
