import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, stepGame, addSoldiers, useItem } from '../src/sim.js';
import { generateLevel, generateBonus } from '../src/level.js';
import { winLines } from '../src/surprises.js';
import { autopilot } from '../src/autopilot.js';
import { startRecord, recordStep, finishRecord, replayRecord } from '../src/recorder.js';
import { BOSS_RISE, SURPRISES, ITEMS, WEAPONS, MODIFIERS, ROAD_HALF } from '../src/config.js';
import { emptyLevel, run, eventsOf } from './helpers/game.js';

// The first ten operations each bring a surprise (SURPRISES), as the game plays them.
const level = (n, attempt = 0) => generateLevel(n, attempt, { tuning: 'next', surprises: true });
const play = (n, attempt = 0, options = {}, each = null) => {
  const g = createGame(level(n, attempt), options), seen = [];
  for (let i = 0; i < 240 * 60 && (g.phase === 'run' || g.phase === 'boss'); i++) {
    stepGame(g, 1 / 60, autopilot(g));
    for (const e of g.events) seen.push({ ...e, at: g.time, z: e.z ?? g.squad.z });
    each?.(g);
    g.events.length = 0;
  }
  return { g, seen };
};

test('without the option the road is exactly the one of before, and with it only the first ten change', () => {
  for (const n of [1, 5, 8, 10, 11, 30, 104]) assert.equal(generateLevel(n, 3, { tuning: 'next' }).surprise, undefined);
  for (const n of [11, 12, 30, 104]) assert.deepEqual(level(n, 3), generateLevel(n, 3, { tuning: 'next' }));
  assert.deepEqual(Object.keys(SURPRISES).map(Number), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  for (let n = 1; n <= 10; n++) { assert.ok(level(n).surprise, `Operação ${n}`); assert.deepEqual(level(n, 9), level(n, 9)); }
});
test('the river and the daily challenge have no surprises', () => {
  for (const n of [5, 15]) assert.equal(generateBonus(n, 3, { tuning: 'next' }).surprise, undefined);
  assert.equal(generateLevel(7, 3, { surprises: false }).surprise, undefined);
});

test('Operation 1: a wall of zombies from side to side, and an air strike lent for it', () => {
  const l = level(1), wall = l.zombies.filter((z) => z.wall);
  assert.ok(wall.length >= 80, `${wall.length} zumbis`);
  assert.ok(Math.min(...wall.map((z) => z.x)) < -ROAD_HALF * 0.85 && Math.max(...wall.map((z) => z.x)) > ROAD_HALF * 0.85);
  const g = createGame(l);
  let called = null;
  for (let i = 0; i < 60 * 40 && called === null; i++) { stepGame(g, 1 / 60, autopilot(g)); if (eventsOf(g, 'surprise').length) called = g.time; }
  assert.deepEqual(eventsOf(g, 'surprise').map((e) => e.id), ['wall']);
  assert.equal(g.lent.airstrike, 1);
  assert.equal(g.itemsLeft.airstrike, 0);
  assert.equal(useItem(g, 'airstrike'), true, 'the lent one works with none in stock');
  assert.equal(g.itemsUsed, 0, 'it does not count as an item used');
  assert.equal(g.lent.airstrike, 0);
  for (let i = 0; i < 90; i++) stepGame(g, 1 / 60, autopilot(g));
  assert.equal(g.zombies.filter((z) => z.wall && z.alive).length, 0, 'the whole wall blows up');
});
test('nobody touched the button: the air strike comes on its own before the wall arrives', () => {
  const { g, seen } = play(1);
  assert.equal(g.phase, 'won');
  assert.equal(seen.filter((e) => e.type === 'airStrike').length, 1);
  assert.equal(seen.filter((e) => e.type === 'soldierKilled').length, 0, 'the wall costs nobody');
});
test('a lent item is spent before the one from the stock, which stays', () => {
  const g = createGame(emptyLevel({ zombies: [{ id: 1, kind: 'walker', hp: 3, x: 0, z: 20 }] }), { items: { airstrike: 1 } });
  g.lent.airstrike = 1;
  assert.equal(useItem(g, 'airstrike'), true);
  assert.deepEqual([g.lent.airstrike, g.itemsLeft.airstrike, g.itemsUsed], [0, 1, 0]);
  assert.equal(useItem(g, 'airstrike'), true);
  assert.deepEqual([g.lent.airstrike, g.itemsLeft.airstrike, g.itemsUsed], [0, 0, 1]);
});

test('Operation 2: a cage with 40 soldiers in the middle of the road; breaking it frees them one after another', () => {
  const l = level(2), cage = l.barrels.find((b) => b.cage);
  assert.equal(cage.x, 0);
  assert.deepEqual(cage.reward, { kind: 'soldiers', count: 40 });
  assert.ok(cage.z < l.length * 0.45, 'early on the road');
  for (const o of [...l.barrels.filter((b) => !b.cage), ...l.gates]) assert.ok(Math.abs(o.z - cage.z) >= 6, 'nothing beside it');
  const g = createGame(emptyLevel({ barrels: [{ id: 5, x: 0, z: 12, hp: 5, cage: true, reward: { kind: 'soldiers', count: 40 } }] }));
  let first = null;
  for (let i = 0; i < 60 * 12 && g.soldiers.length < 41; i++) { stepGame(g, 1 / 60, { targetX: 0 }); if (first === null && g.soldiers.length > 1) first = g.time; }
  assert.equal(g.soldiers.length, 41);
  assert.ok(g.time - first > 0.8, 'they run out one by one, not all at once');
});
test('bumping into the cage opens it too: nobody dies', () => {
  const g = createGame(emptyLevel({ barrels: [{ id: 5, x: 0, z: 4, hp: 1e6, cage: true, reward: { kind: 'soldiers', count: 40 } }] }));
  g.barrels[0].sized = true;
  run(g, 6);
  assert.equal(eventsOf(g, 'soldierKilled').length, 0);
  assert.equal(g.soldiers.length, 41);
});

for (const [n, weapon] of [[3, 'laser'], [6, 'flame']]) {
  test(`Operation ${n}: every weapon barrel lends the ${weapon}, with no other weapon beside it`, () => {
    const guns = level(n, 5).barrels.filter((b) => b.reward.kind === 'weapon');
    assert.ok(guns.length >= 2);
    assert.ok(guns.every((b) => b.reward.weapon === weapon && b.lent && b.choice === undefined));
    assert.equal(new Set(guns.map((b) => b.z)).size, guns.length, 'one per spot');
    const { g } = play(n, 5);
    assert.equal(g.squad.weapon, weapon, 'it stays in their hands to the end');
  });
}

test('Operation 4: the war dog joins on the road, only for a player without one', () => {
  const { g, seen } = play(4);
  assert.deepEqual(seen.filter((e) => e.type === 'surprise').map((e) => e.id), ['dog']);
  assert.equal(g.pet.lent, true);
  assert.ok(seen.some((e) => e.type === 'petBite'));
  const own = play(4, 0, { pet: 'rescue' });
  assert.equal(own.seen.filter((e) => e.type === 'surprise').length, 0);
  assert.equal(own.g.pet.spec, 'rescue');
});

test('Operation 7: an allied tank joins by itself, and its zombies are not faster for it', () => {
  const { g, seen } = play(7);
  assert.deepEqual(seen.filter((e) => e.type === 'surprise').map((e) => e.id), ['tank']);
  assert.equal(seen.filter((e) => e.type === 'tankJoined').length, 0, 'not the usual "faster zombies" notice');
  assert.ok(g.tank.lent);
  assert.ok(seen.some((e) => e.type === 'tankShot'));
  const speed = (lent) => {
    const t = createGame(emptyLevel({ zombies: [{ id: 1, kind: 'walker', hp: 1e9, x: 5, z: 60 }] }));
    t.tank = { x: 0, z: 3, hp: 25, maxHp: 25, cooldown: 99, alive: true, lent };
    run(t, 1);
    return 60 - t.zombies[0].z;
  };
  assert.ok(speed(false) > speed(true) * 1.4);
});

test('Operation 8: the first card choice has the Elite, whatever upgrades the player has', () => {
  assert.deepEqual([...level(8).cards[0].options].sort(), ['elite', 'reinforce']);
  const rare = createGame(level(8), { perks: { rareChance: 1 } });
  assert.deepEqual([...rare.cards[0].options].sort(), ['elite', 'reinforce']);
  // Mais opções still gives its third card, never one the Elite already is.
  const three = createGame(level(8), { perks: { threeOptions: true, rareChance: 1 } }).cards[0].options;
  assert.equal(new Set(three).size, 3);
  assert.ok(three.includes('elite') && three.includes('reinforce') && !three.includes('fire') && !three.includes('fury'), three.join());
});

test('nobody goes without a lent weapon: its barrel opens when touched, without killing, or as the squad goes past it', () => {
  for (const n of [3, 6, 10]) {
    for (const at of ['past', 'touch']) {
      const g = createGame(level(n)), first = g.barrels.filter((b) => b.lent).sort((a, b) => a.z - b.z)[0];
      g.zombies = []; g.gates = []; g.barrels = g.barrels.filter((b) => b === first); g.squad.weapon = 'rifle';
      addSoldiers(g, 20);
      g.squad.z = first.z - 3;
      g.squad.x = at === 'touch' ? first.x : first.x > 0 ? first.x - 5 : first.x + 5;
      for (const s of g.soldiers) s.x = g.squad.x;
      const before = g.soldiers.length;
      // Too tough to be shot down in time: only the rule opens it.
      for (let i = 0; i < 60 * 2; i++) { first.hp = 1e9; stepGame(g, 1 / 60, { targetX: g.squad.x }); }
      assert.equal(g.squad.weapon, SURPRISES[n].weapon, `Operação ${n}, ${at}`);
      assert.equal(g.soldiers.length, before);
    }
  }
});

test('the cage also opens when the squad goes round it, so the soldiers always join', () => {
  const g = createGame(level(2)), cage = g.barrels.find((b) => b.cage);
  g.zombies = []; g.gates = []; g.barrels = [cage];
  addSoldiers(g, 10);
  g.squad.z = cage.z - 3; g.squad.x = ROAD_HALF - 0.6;
  for (const s of g.soldiers) s.x = g.squad.x;
  for (let i = 0; i < 60 * 4; i++) { if (cage.alive) cage.hp = 1e9; stepGame(g, 1 / 60, { targetX: g.squad.x }); }
  assert.equal(cage.alive, false);
  assert.ok(g.soldiers.length >= 11 + SURPRISES[2].cage.soldiers - 1, `${g.soldiers.length}`);
});

test('the win screen teases the operation that really comes next', () => {
  const save = { level: 6, pet: { owned: false }, upgrades: {} };
  assert.equal(winLines(save, 5, { river: 5 }).coming, 'AGORA: O RIO, COM O TRIPLO DE MOEDAS');
  assert.equal(winLines(save, 5, { onRiver: true }).coming, `NA PRÓXIMA: ${SURPRISES[5].next}`);
  // A player already ahead (operations 7 to 15) gets the river of 5 too, and goes back to where they were.
  assert.deepEqual(winLines({ ...save, level: 9 }, 5, { onRiver: true }), {});
  assert.deepEqual(winLines(save, 11), {});
});

test('Operation 9 is in the snow, and its first soldier barrels are softer to make up for the ice', () => {
  const l = level(9), before = generateLevel(9, 0, { tuning: 'next' });
  assert.equal(l.theme, 'snow');
  assert.ok(l.steer < 1);
  const early = (lv) => lv.barrels.filter((b) => b.reward.kind === 'soldiers' && b.z < lv.length * 0.25);
  assert.ok(early(l).length >= 2 && early(l).every((b, i) => b.hp < early(before)[i].hp && b.hp >= 1));
  const late = (lv) => lv.barrels.filter((b) => b.z > lv.length * 0.3).map((b) => b.hp);
  assert.deepEqual(late(l), late(before));
});

test('Operation 10: dog, laser, tank and an air strike against a giant boss that lasts, with no modifier to pay for', () => {
  const l = level(10);
  assert.deepEqual(l.modifiers, []);
  assert.equal(l.boss.giant, true);
  let spawn = null;
  const { g, seen } = play(10, 0, {}, (x) => { if (x.phase === 'boss') spawn ??= x.time; });
  assert.deepEqual(seen.filter((e) => e.type === 'surprise').map((e) => e.id), ['dog', 'tank', 'giant']);
  assert.equal(g.squad.weapon, 'laser');
  assert.equal(seen.filter((e) => e.type === 'airStrike').length, 1);
  assert.equal(g.phase, 'won');
  assert.ok(g.time - spawn >= 9, `a luta durou ${(g.time - spawn).toFixed(1)} s`);
});

test('a run with surprises replays exactly from its record', () => {
  for (const n of [1, 5, 10]) {
    const meta = { kind: 'normal', op: n, attempt: 77, tuning: 'next', surprises: true, options: { eased: n === 5 ? 1 : 0 }, adds: [] };
    const g = createGame(level(n, 77), meta.options), rec = startRecord(meta);
    for (let i = 0; i < 240 * 60 && (g.phase === 'run' || g.phase === 'boss'); i++) {
      const a = autopilot(g), input = { targetX: a.targetX, targetDz: a.targetDz ?? 0 };
      recordStep(rec, input);
      stepGame(g, 1 / 60, input);
      g.events.length = 0;
    }
    const again = replayRecord(JSON.parse(JSON.stringify(finishRecord(rec, g))));
    assert.deepEqual([again.phase, again.soldiers.length, again.time, again.kills], [g.phase, g.soldiers.length, g.time, g.kills], `Operação ${n}`);
  }
});
test('the surprises are safe for items, weapons and texts that exist', () => {
  for (const s of Object.values(SURPRISES)) {
    for (const id of Object.keys(s.lend ?? {})) assert.ok(ITEMS[id]);
    if (s.weapon) assert.ok(WEAPONS[s.weapon]);
    assert.ok(s.next.length <= 46, s.next);
    for (const t of [s.next, s.own ?? '', ...Object.values(s.banner ?? {})]) assert.ok(!t.includes('—') && !t.includes('–'), t);
  }
  assert.ok(MODIFIERS.giantBoss);
});

// Operation 5: the boss falls, and gets up furious, once.
const risingBoss = (soldiers = 60, o = {}) => {
  const g = createGame(emptyLevel({ number: 5, length: 20, boss: { hp: 100, kind: 'brute', rises: true }, ...o }));
  addSoldiers(g, soldiers - 1);
  return g;
};
const until = (g, type, seconds = 60) => { for (let i = 0; i < seconds * 60 && !eventsOf(g, type).length; i++) stepGame(g, 1 / 60, { targetX: g.boss.x, targetDz: -10 }); return eventsOf(g, type)[0]; };

test('a rising boss falls first: nothing is won, and its bar is empty', () => {
  const g = risingBoss();
  assert.ok(until(g, 'bossFell'));
  assert.equal(g.phase, 'boss');
  assert.equal(g.boss.alive, true);
  assert.equal(g.boss.hp, 0);
  assert.equal(eventsOf(g, 'bossKilled').length + eventsOf(g, 'won').length, 0);
});
test('while it is down it neither moves nor hits nor takes damage, and the items are not wasted on it', () => {
  const g = risingBoss();
  until(g, 'bossFell');
  g.itemsLeft = { ...g.itemsLeft, airstrike: 1, grenade: 1 };
  const { x, z } = g.boss, n = g.soldiers.length;
  run(g, BOSS_RISE.down - 0.1);
  assert.deepEqual([g.boss.x, g.boss.z, g.boss.hp], [x, z, 0]);
  assert.equal(g.soldiers.length, n);
  assert.equal(useItem(g, 'airstrike'), false);
  assert.equal(useItem(g, 'grenade'), false);
  assert.deepEqual([g.itemsLeft.airstrike, g.itemsLeft.grenade], [1, 1]);
});
test('the squad holds its fire while the boss is down (it looks over), and shoots again when it gets up', () => {
  const g = risingBoss();
  until(g, 'bossFell');
  const shots = g.shots;
  run(g, BOSS_RISE.down - 0.1);
  assert.equal(g.shots, shots);
  run(g, 1);
  assert.ok(g.shots > shots);
});
test('then it gets up with a new life sized to the squad, faster and hitting harder, and dies for good the second time', () => {
  const g = risingBoss(80);
  until(g, 'bossFell');
  assert.ok(until(g, 'bossRose', 5));
  assert.equal(g.boss.furious, true);
  assert.ok(g.boss.hp > 0 && g.boss.hp === g.boss.maxHp);
  const from = g.boss.z;
  run(g, 0.5, { targetX: g.boss.x, targetDz: -10 });
  assert.ok(from - g.boss.z > 2.4 * 0.5 * 1.2, 'faster than it walked in');
  addSoldiers(g, 200);
  assert.ok(until(g, 'won', 60));
  assert.equal(eventsOf(g, 'bossFell').length, 1);
  assert.equal(eventsOf(g, 'bossRose').length, 1);
  assert.equal(eventsOf(g, 'bossKilled').length, 1);
});
test('each defeat to it makes its second life a little shorter, down to a floor', () => {
  const life = (eased) => { const g = createGame(emptyLevel({ number: 5, length: 20, boss: { hp: 100, kind: 'brute', rises: true } }), { eased }); addSoldiers(g, 79); until(g, 'bossRose'); return g.boss.maxHp; };
  const [a, b, c, d, e] = [0, 1, 2, 3, 9].map(life);
  assert.ok(a > b && b > c && c > d, `${[a, b, c, d]}`);
  assert.equal(d, e);
});
test('the second life fits squads of any size: backing off wins it with a good part of them left, standing there costs most of them', () => {
  for (const [size, back] of [[40, true], [80, true], [140, true], [240, true], [40, false], [80, false], [140, false], [240, false]]) {
    const g = createGame(generateLevel(5, 3, { tuning: 'next', surprises: true }));
    g.zombies.length = g.gates.length = g.barrels.length = 0;
    addSoldiers(g, size - 1);
    g.squad.z = g.level.length - 5;
    g.squad.weapon = 'smg';
    for (const s of g.soldiers) s.z = g.squad.z;
    for (let i = 0; i < 60 * 60 && g.phase !== 'won' && g.phase !== 'lost'; i++) { const a = autopilot(g); stepGame(g, 1 / 60, back ? a : { ...a, targetDz: 0 }); }
    const left = g.soldiers.length / size;
    if (back) assert.ok(g.phase === 'won' && left >= 0.3, `${size} soldados recuando terminam com ${g.soldiers.length}`);
    else assert.ok(left <= 0.45, `${size} soldados parados terminam com ${g.soldiers.length}`);
  }
});
test('a boss that does not rise dies at once, as always', () => {
  const g = risingBoss(60, { boss: { hp: 100, kind: 'brute' } });
  until(g, 'won');
  assert.equal(eventsOf(g, 'bossFell').length, 0);
  assert.equal(g.phase, 'won');
});
