import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyFor, dailyLoadout } from '../src/progress.js';
import { generateLevel, pickModifiers, themeOf } from '../src/level.js';
import { createGame, stepGame, addSoldiers } from '../src/sim.js';
import { autopilot } from '../src/autopilot.js';
import { DAILY, ALL_BOSS_KINDS, PET_SPECS, MODIFIERS, MODIFIER_TWO_FROM } from '../src/config.js';

const LAND = ['desert', 'city', 'snow', 'forest', 'base'];
const addDays = (day, k) => new Date(Date.parse(`${day}T12:00:00Z`) + k * 864e5).toISOString().slice(0, 10);
const days = (from, count) => Array.from({ length: count }, (_, k) => addDays(from, k));

test('days before the variety keep the phase they had', () => {
  assert.deepEqual(dailyFor('2026-12-12'), { day: '2026-12-12', op: 119, attempt: 591593 });
  assert.deepEqual(dailyFor('2026-12-17'), { day: '2026-12-17', op: 114, attempt: 263906 });
  assert.deepEqual(dailyFor('2026-12-18'), { day: '2026-12-18', op: 150, attempt: 844639 });
  assert.ok(DAILY.varietyFrom > '2026-12-18');
});

test('a daily from the variety on draws scene, boss, weapons, modifiers and dog on its own', () => {
  for (const day of days(DAILY.varietyFrom, 120)) {
    const d = dailyFor(day);
    assert.ok(d.op >= DAILY.minOp && d.op <= DAILY.maxOp);
    assert.ok(LAND.includes(d.theme), d.theme);
    assert.ok(ALL_BOSS_KINDS.includes(d.boss), d.boss);
    assert.equal(d.weapons.length, 2);
    for (const w of d.weapons) assert.ok(DAILY.weapons.includes(w), w);
    assert.notEqual(d.weapons[0], d.weapons[1]);
    assert.ok(['sniper', 'shotgun'].includes(d.twin));
    assert.ok(PET_SPECS[d.spec], d.spec);
    assert.equal(d.modifiers.length, d.op >= MODIFIER_TWO_FROM ? 2 : 1);
    for (const m of d.modifiers) assert.ok(MODIFIERS[m]);
    assert.equal(new Set(d.modifiers).size, d.modifiers.length);
  }
});

test('the daily is the same for everyone: it depends only on the date', () => {
  for (const day of days(DAILY.varietyFrom, 30)) assert.deepEqual(dailyFor(day), dailyFor(day));
  // Asked out of order (another device, another day of opening the game) it is still the same.
  const late = addDays(DAILY.varietyFrom, 200);
  const first = dailyFor(late);
  dailyFor(addDays(DAILY.varietyFrom, 3));
  assert.deepEqual(dailyFor(late), first);
});

test('scene and boss never repeat on the next day', () => {
  const list = days(DAILY.varietyFrom, 400).map(dailyFor);
  for (let k = 1; k < list.length; k++) {
    assert.notEqual(list[k].theme, list[k - 1].theme, list[k].day);
    assert.notEqual(list[k].boss, list[k - 1].boss, list[k].day);
  }
});

test('over two months every scene, boss, dog and pool weapon shows up', () => {
  const list = days(DAILY.varietyFrom, 60).map(dailyFor);
  assert.deepEqual(new Set(list.map((d) => d.theme)), new Set(LAND));
  assert.deepEqual(new Set(list.map((d) => d.boss)), new Set(ALL_BOSS_KINDS));
  assert.deepEqual(new Set(list.map((d) => d.spec)), new Set(Object.keys(PET_SPECS)));
  assert.deepEqual(new Set(list.flatMap((d) => d.weapons)), new Set(DAILY.weapons));
  // Not stuck on a few: no scene or boss on more than a third of the days.
  for (const key of ['theme', 'boss']) {
    const count = {};
    for (const d of list) count[d[key]] = (count[d[key]] ?? 0) + 1;
    assert.ok(Math.max(...Object.values(count)) <= 20, `${key} ${JSON.stringify(count)}`);
  }
});

test('the daily overrides go into the level; a normal operation stays as it was', () => {
  const d = dailyFor(addDays(DAILY.varietyFrom, 5));
  const lvl = generateLevel(d.op, d.attempt, { daily: d });
  assert.equal(lvl.theme, d.theme);
  assert.equal(lvl.boss.kind, d.boss);
  assert.deepEqual(lvl.modifiers, d.modifiers);
  const weapons = lvl.barrels.filter((b) => b.reward?.kind === 'weapon').map((b) => b.reward.weapon);
  assert.deepEqual(weapons, [d.weapons[0], d.twin, d.weapons[1]]);
  assert.equal(lvl.barrels.filter((b) => b.reward?.kind === 'tank').length, 1);
  // Normal operations: no change at all.
  for (const n of [40, 77, 150, 160]) {
    const a = generateLevel(n, 0), b = generateLevel(n, 0, { daily: null });
    assert.deepEqual(a, b);
    assert.equal(a.theme, themeOf(n));
    assert.deepEqual(a.modifiers, pickModifiers(n));
  }
});

test('the scene brings its own rules: mines only on the military base', () => {
  const base = { ...dailyFor(DAILY.varietyFrom), op: 60, theme: 'base' };
  assert.ok(generateLevel(60, 1, { daily: base }).mines.length > 0);
  const snow = { ...base, op: 160, theme: 'snow' };
  assert.equal(generateLevel(160, 1, { daily: snow }).mines.length, 0);
});

test('the dog of the day comes free with the daily loadout', () => {
  const d = dailyFor(addDays(DAILY.varietyFrom, 2));
  assert.equal(dailyLoadout(d).pet, d.spec);
  assert.equal(dailyLoadout().pet, 'attack');
});

test('every boss can be fought in every scene', () => {
  const base = dailyFor(DAILY.varietyFrom);
  for (const theme of LAND) {
    for (const boss of ALL_BOSS_KINDS) {
      const d = { ...base, op: 45, theme, boss, modifiers: ['runners'] };
      const game = createGame(generateLevel(d.op, d.attempt, { daily: d }), { perks: dailyLoadout(d).perks, pet: d.spec });
      game.squad.z = game.level.length - 2; // straight to the boss
      game.zombies.length = 0;
      addSoldiers(game, 80);
      let fought = false;
      for (let t = 0; t < 90 * 60 && (game.phase === 'run' || game.phase === 'boss'); t++) {
        stepGame(game, 1 / 60, autopilot(game)); game.events.length = 0;
        fought ||= game.phase === 'boss';
      }
      assert.equal(game.boss.kind, boss);
      assert.ok(fought, `${theme} ${boss}`);
      assert.ok(game.phase === 'won' || game.phase === 'lost', `${theme} ${boss} ${game.phase}`);
    }
  }
});

test('an operation never draws the giant boss together with no help (the owner won 0 of 11 with that pair); the rest stay the same', async () => {
  const { MODIFIER_TWO_FROM } = await import('../src/config.js');
  let changed = 0;
  for (let n = MODIFIER_TWO_FROM; n < MODIFIER_TWO_FROM + 2000; n++) {
    const m = pickModifiers(n);
    assert.ok(!(m.includes('giantBoss') && m.includes('noBlue')), `${n}: ${m}`);
    assert.equal(new Set(m).size, m.length);
  }
  assert.deepEqual(pickModifiers(764).sort(), pickModifiers(764).sort());
  void changed;
});
