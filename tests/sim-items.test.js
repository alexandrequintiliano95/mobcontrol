import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, addSoldiers, useItem } from '../src/sim.js';
import { ITEMS, CARDS } from '../src/config.js';
import { emptyLevel, run, eventsOf } from './helpers/game.js';

const walker = (id, x, z, hp = 1e9) => ({ id, kind: 'walker', x, z, hp });
const items = (o) => ({ grenade: 0, airstrike: 0, medkit: 0, ...o });

test('an item can only be used while the run has some left', () => {
  const g = createGame(emptyLevel(), { items: items({ grenade: 1 }) });
  assert.equal(useItem(g, 'grenade'), true);
  assert.equal(useItem(g, 'grenade'), false);
  assert.equal(useItem(g, 'medkit'), false);
  assert.equal(g.itemsUsed, 1);
});
test('a grenade blows up the zombies a bit ahead, not the far ones', () => {
  const g = createGame(emptyLevel({ zombies: [walker(1, 0, ITEMS.grenade.ahead + 1), walker(2, 1, ITEMS.grenade.ahead - 1), walker(3, 0, 80)] }), { items: items({ grenade: 1 }) });
  useItem(g, 'grenade');
  assert.deepEqual(g.zombies.map((z) => z.alive), [false, false, true]);
  assert.equal(eventsOf(g, 'grenade').length, 1);
});
test('the air strike item wipes the zombies on screen', () => {
  const g = createGame(emptyLevel({ zombies: [walker(1, 3, 20), walker(2, -3, 40), walker(3, 0, 200)] }), { items: items({ airstrike: 1 }) });
  useItem(g, 'airstrike');
  run(g, 1.2);
  assert.deepEqual(g.zombies.map((z) => z.alive), [false, false, true]);
});
test('the air strike kills each zombie when the jet passes over it, with the bombs (the owner asked)', async () => {
  const { AIR_STRIKE } = await import('../src/config.js');
  const g = createGame(emptyLevel({ zombies: [walker(1, 3, 12), walker(2, -3, 40)] }), { items: items({ airstrike: 1 }) });
  useItem(g, 'airstrike');
  assert.deepEqual(g.zombies.map((z) => z.alive), [true, true], 'nobody dies on the tap');
  const reach = (z) => (z + AIR_STRIKE.behind) / AIR_STRIKE.speed;
  run(g, reach(12) + 0.05);
  assert.deepEqual(g.zombies.map((z) => z.alive), [false, true], 'the near one goes first');
  run(g, reach(40) - reach(12));
  assert.deepEqual(g.zombies.map((z) => z.alive), [false, false]);
});
test('the medkit brings back half the soldiers lost in the run', () => {
  const g = createGame(emptyLevel(), { items: items({ medkit: 1 }) });
  addSoldiers(g, 59); run(g, 0.3);
  g.soldiers.splice(0, 40); g.casualties += 40;
  useItem(g, 'medkit');
  assert.equal(g.soldiers.length, 40);
});
test('upgrades: Arsenal starts with the SMG, longer cards, three options and rare cards', () => {
  assert.equal(createGame(emptyLevel(), { perks: { startWeapon: 'smg' } }).squad.weapon, 'smg');
  const long = createGame(emptyLevel({ cards: [{ id: 50, z: 1, options: ['fire', 'fire'] }] }), { perks: { cardTime: 1.4 } });
  run(long, 0.5);
  assert.ok(Math.abs(long.buffs.fire - long.cards[0].pickedAt - CARDS.fire.seconds * 1.4) < 1e-9);
  const three = createGame(emptyLevel({ cards: [{ id: 50, z: 30, options: ['fire', 'reinforce'] }] }), { perks: { threeOptions: true } });
  assert.equal(three.cards[0].options.length, 3);
  assert.equal(new Set(three.cards[0].options).size, 3);
  const rare = createGame(emptyLevel({ cards: [{ id: 50, z: 30, options: ['fire', 'reinforce'] }] }), { perks: { rareChance: 1 } });
  assert.ok(rare.cards[0].options.includes('elite'));
});
test('the elite card is Dano extra and Fúria together for a while (no soldiers)', async () => {
  const { UPGRADES } = await import('../src/config.js');
  const g = createGame(emptyLevel({ cards: [{ id: 50, z: 1, options: ['elite', 'elite'] }] }));
  addSoldiers(g, 39); run(g, 0.5);
  assert.equal(g.soldiers.length, 40, 'no soldiers');
  assert.ok(g.buffs.elite > g.time);
  assert.equal(CARDS.elite.damage, CARDS.fire.damage);
  assert.equal(CARDS.elite.rate, CARDS.fury.rate);
  assert.equal(CARDS.elite.seconds, CARDS.fire.seconds);
  assert.ok(UPGRADES.rareCard.step < 0.1, 'it shows up a little less often than before');
});
test('with the elite card on, the squad deals more damage and fires faster', () => {
  const make = (options) => {
    const g = createGame(emptyLevel({ cards: options ? [{ id: 50, z: 1, options }] : [], barrels: [{ id: 2, x: 0, z: 18, hp: 1e6, reward: { kind: 'soldiers', count: 1 } }] }));
    addSoldiers(g, 9);
    run(g, 2);
    return g;
  };
  const plain = make(null), elite = make(['elite', 'elite']);
  const dealt = (g) => 1e6 - g.barrels[0].hp;
  assert.ok(elite.shots > plain.shots * 1.3, `shots ${elite.shots} vs ${plain.shots}`);
  assert.ok(dealt(elite) > dealt(plain) * 1.8, `damage ${dealt(elite)} vs ${dealt(plain)}`);
});
test('the rare card is never placed by the level itself', async () => {
  const { generateLevel } = await import('../src/level.js');
  for (let n = 8; n < 200; n++) for (const c of generateLevel(n).cards) assert.ok(!c.options.includes('elite'));
});
test('the medkit is not used up when nobody was lost (or the squad is full)', () => {
  const g = createGame(emptyLevel(), { items: items({ medkit: 1 }) });
  addSoldiers(g, 9); run(g, 0.3);
  assert.equal(useItem(g, 'medkit'), false);
  assert.equal(g.itemsLeft.medkit, 1);
  g.soldiers.splice(0, 4); g.casualties += 4;
  assert.equal(useItem(g, 'medkit'), true);
  assert.equal(g.soldiers.length, 10);
});
test('the medkit brings back half of everyone lost in the run, even after the squad grew back past its old size', () => {
  const g = createGame(emptyLevel({ zombies: [{ id: 1, kind: 'walker', x: 0, z: 30, hp: 1e9 }] }), { items: items({ medkit: 1 }) });
  addSoldiers(g, 39); run(g, 0.3);
  g.soldiers.splice(0, 30); g.casualties += 30;          // lost 30 (to a puddle, say)
  addSoldiers(g, 40);                                       // then grew back to 50, past the old 40
  assert.equal(useItem(g, 'medkit'), true);
  assert.equal(g.soldiers.length, 65);
});
test('the air strike item takes a tenth of the boss hp', () => {
  const g = createGame(emptyLevel({ length: 1, boss: { hp: 1000, kind: 'brute' } }), { items: items({ airstrike: 1 }) });
  run(g, 0.5);
  const before = g.boss.hp;
  useItem(g, 'airstrike');
  assert.ok(before - g.boss.hp >= g.boss.maxHp * ITEMS.airstrike.bossDamage - 1e-6);
  assert.equal(ITEMS.airstrike.bossDamage, 0.1);
});
test('in the boss fight the grenade is thrown at the boss, even when it is right on the squad', () => {
  const g = createGame(emptyLevel({ length: 1, boss: { hp: 1e6, kind: 'brute' } }), { items: items({ grenade: 1 }) });
  addSoldiers(g, 299); run(g, 1);
  g.boss.z = g.squad.z + 2; g.boss.x = g.squad.x;
  const before = g.boss.hp;
  useItem(g, 'grenade');
  assert.ok(before - g.boss.hp >= g.boss.maxHp * ITEMS.grenade.bossDamage - 1e-6);
  assert.ok(ITEMS.grenade.radius >= 5);
});

test('zombies killed by a grenade or an air strike count like shot ones (free soldier every 20, missions)', () => {
  const horde = (n, z) => Array.from({ length: n }, (_, i) => ({ id: 100 + i, kind: 'walker', hp: 5, x: (i % 5) * 0.3 - 0.6, z: z + Math.floor(i / 5) * 0.3 }));
  const g = createGame(emptyLevel({ zombies: horde(10, 11) }), { items: { grenade: 1, airstrike: 1 } });
  run(g, 0.05);
  const before = g.kills;
  useItem(g, 'grenade');
  assert.ok(g.kills - before >= 8, `grenade counted ${g.kills - before}`);
  const g2 = createGame(emptyLevel({ zombies: horde(20, 25) }), { items: { airstrike: 1 } });
  run(g2, 0.05);
  const n = g2.soldiers.length;
  useItem(g2, 'airstrike');
  run(g2, 1);
  assert.equal(g2.kills, 20);
  assert.equal(g2.soldiers.length, n + 1, '20 kills give the free soldier');
});

test('when the Elite card shows up, Dano extra and Fúria are not offered beside it (it already is both)', () => {
  for (let seed = 0; seed < 40; seed++) {
    const g = createGame(emptyLevel({ number: seed + 1, cards: [{ id: 50, z: 30, options: ['fire', 'fury'] }, { id: 51, z: 60, options: ['fury', 'reinforce', 'fire'] }] }), { perks: { rareChance: 1, threeOptions: true } });
    for (const c of g.cards) {
      assert.ok(c.options.includes('elite'));
      assert.ok(!c.options.includes('fire') && !c.options.includes('fury'), c.options.join());
      assert.equal(new Set(c.options).size, c.options.length, 'no repeated option');
    }
  }
});

test('the speed item makes the squad run much faster for a few seconds, only on the road', () => {
  const plain = createGame(emptyLevel({ length: 1000 }), { items: items({ speed: 1 }) });
  const fast = createGame(emptyLevel({ length: 1000 }), { items: items({ speed: 1 }) });
  assert.equal(useItem(fast, 'speed'), true);
  run(plain, 2); run(fast, 2);
  assert.ok(fast.squad.z > plain.squad.z * (ITEMS.speed.speed - 0.2), `${fast.squad.z} vs ${plain.squad.z}`);
  const before = fast.squad.z;
  run(fast, ITEMS.speed.seconds); run(plain, ITEMS.speed.seconds);
  const zAfter = fast.squad.z; run(fast, 1); run(plain, 1);
  assert.ok(Math.abs((fast.squad.z - zAfter) - 7) < 0.5, 'back to the normal speed afterwards');
  assert.ok(before > 0);
});
test('a card still on reaches the boss sooner with the speed item', () => {
  // A road just long enough to end during the sprint plus a second: without the item it would take much longer.
  const length = 2.1 + 7 * ITEMS.speed.speed * ITEMS.speed.seconds + 5;
  const g = createGame(emptyLevel({ length, cards: [{ id: 50, z: 1, options: ['fire', 'fire'] }] }), { items: items({ speed: 1 }) });
  run(g, 0.3);
  useItem(g, 'speed');
  run(g, ITEMS.speed.seconds + 1);
  assert.equal(g.phase, 'boss');
  assert.ok(g.buffs.fire > g.time, 'the card is still on at the boss');
});
test('the speed item cannot be used in the boss fight (and is not spent there)', () => {
  const g = createGame(emptyLevel({ length: 5 }), { items: items({ speed: 1 }) });
  run(g, 1.5);
  assert.equal(g.phase, 'boss');
  assert.equal(useItem(g, 'speed'), false);
  assert.equal(g.itemsLeft.speed, 1);
});

test('taking a card that is still on adds its time to what was left', async () => {
  const { CARDS } = await import('../src/config.js');
  const g = createGame(emptyLevel({ cards: [{ id: 50, z: 4, options: ['fury', 'fury'] }, { id: 51, z: 60, options: ['fury', 'fury'] }] }));
  run(g, 4);
  const first = g.buffs.fury;
  assert.ok(first > g.time);
  run(g, 3);
  const left = g.buffs.fury - g.time;
  assert.ok(left > 0 && left < CARDS.fury.seconds, `left ${left}`);
  // the second card: what was left plus a full card
  const t0 = g.time;
  while (g.squad.z < 60.5) run(g, 1 / 60);
  assert.ok(Math.abs(g.buffs.fury - first - CARDS.fury.seconds) < 1e-6, `${g.buffs.fury} vs ${first + CARDS.fury.seconds}`);
  assert.ok(g.time > t0);
});

test('a card taken while the same one is on also stacks its bonus while both are running (time still adds up)', async () => {
  const { CARDS } = await import('../src/config.js');
  const { cardStacks } = await import('../src/sim.js');
  const g = createGame(emptyLevel({ cards: [{ id: 50, z: 4, options: ['fire', 'fire'] }, { id: 51, z: 40, options: ['fire', 'fire'] }] }));
  run(g, 3);
  assert.equal(cardStacks(g, 'fire'), 1);
  while (g.squad.z < 40.5) run(g, 1 / 60);
  assert.equal(cardStacks(g, 'fire'), 2, 'both on: double bonus');
  // once the first card's own time is over, back to one bonus until the summed time runs out
  const firstEnds = g.cardPicks.fire[0];
  run(g, firstEnds - g.time + 0.1);
  assert.equal(cardStacks(g, 'fire'), 1);
  run(g, g.buffs.fire - g.time + 0.1);
  assert.equal(cardStacks(g, 'fire'), 0);
  assert.equal(CARDS.fire.damage, 1.5);
});
