import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, stepGame, addSoldiers } from '../src/sim.js';
import { PET, PET_SPECS, MAX_SOLDIERS, ITEMS } from '../src/config.js';
import { buyPet, buyPetSpec, pickPetSpec, petFindReward } from '../src/progress.js';
import { normalizeSave, saveData } from '../src/storage.js';
import { generateLevel } from '../src/level.js';
import { emptyLevel, run, eventsOf } from './helpers/game.js';

const hold = (g) => g.soldiers.forEach((s) => { s.cooldown = 1e9; }); // only the dog hurts anything
const walker = (id, x, z, hp = 1e6) => ({ id, kind: 'walker', x, z, hp });

test('four specializations: Ataque comes with the dog, the others cost 5.000 each', () => {
  assert.deepEqual(Object.keys(PET_SPECS), ['attack', 'rescue', 'sniffer', 'guard']);
  assert.equal(PET_SPECS.attack.cost, 0);
  for (const id of ['rescue', 'sniffer', 'guard']) assert.equal(PET_SPECS[id].cost, 5000);
  for (const s of Object.values(PET_SPECS)) assert.ok(s.label && s.tip && s.perks.length > 0);
});

test('players who already have the dog get Ataque, equipped; the rest have none', () => {
  const had = normalizeSave({ season: 3, pet: { owned: true, on: true, name: 'Rex' } });
  assert.deepEqual(had.pet, { owned: true, on: true, name: 'Rex', specs: ['attack'], spec: 'attack' });
  const none = normalizeSave({ season: 3 });
  assert.deepEqual(none.pet.specs, []); assert.equal(none.pet.spec, null);
  // Junk is cleaned: unknown ids dropped, an equipped one must be owned.
  const junk = normalizeSave({ season: 3, pet: { owned: true, specs: ['guard', 'laser', 'guard'], spec: 'rescue' } });
  assert.deepEqual(junk.pet.specs, ['attack', 'guard']); assert.equal(junk.pet.spec, 'attack');
  assert.deepEqual(normalizeSave(saveData(had)).pet, had.pet, 'kept in the save (local and cloud)');
});

test('buying the dog brings Ataque; another specialization is bought once and then switched for free', () => {
  const s = normalizeSave({ season: 3, coins: PET.cost + 6000 });
  assert.equal(buyPetSpec(s, 'rescue'), false, 'no dog, no specialization');
  assert.equal(buyPet(s), true);
  assert.deepEqual(s.pet.specs, ['attack']); assert.equal(s.pet.spec, 'attack');
  assert.equal(buyPetSpec(s, 'rescue'), true);
  assert.equal(s.coins, 1000); assert.equal(s.pet.spec, 'rescue', 'bought and equipped');
  assert.equal(buyPetSpec(s, 'rescue'), false, 'only once');
  assert.equal(buyPetSpec(s, 'guard'), false, 'not enough coins');
  assert.equal(pickPetSpec(s, 'attack'), true); assert.equal(s.pet.spec, 'attack'); assert.equal(s.coins, 1000);
  assert.equal(pickPetSpec(s, 'guard'), false, 'not bought');
});

test('Ataque bites zombies 50% harder', () => {
  const bitten = (pet) => {
    const g = createGame(emptyLevel({ zombies: [walker(1, 0, 6)] }), { pet }); hold(g);
    run(g, 2);
    return 1e6 - g.zombies[0].hp;
  };
  const base = bitten(true), attack = bitten('attack');
  assert.ok(base > 0);
  assert.ok(Math.abs(attack / base - PET_SPECS.attack.damage) < 1e-9, `${attack / base}`);
  assert.equal(PET_SPECS.attack.damage, 1.5);
});

test('Ataque goes for dogs, bombers, spitters and other special zombies first', () => {
  const g = createGame(emptyLevel({ zombies: [walker(1, 0, 3), { id: 2, kind: 'bomber', x: 2, z: 8, hp: 1e6 }] }), { pet: 'attack' }); hold(g);
  run(g, 0.2);
  assert.equal(g.pet.target, 2);
  const plain = createGame(emptyLevel({ zombies: [walker(1, 0, 3), { id: 2, kind: 'bomber', x: 2, z: 8, hp: 1e6 }] }), { pet: true }); hold(plain);
  run(plain, 0.2);
  assert.equal(plain.pet.target, 1, 'the plain dog takes the nearest');
});

test('Ataque bites the boss for 0,75% of its life (the others keep 0,5%)', () => {
  for (const [pet, share] of [['attack', 0.0075], ['rescue', PET.bossShare]]) {
    const g = createGame(emptyLevel({ length: 1, boss: { hp: 1e6 } }), { pet }); hold(g);
    g.phase = 'boss'; g.boss.active = true; g.boss.z = 4;
    g.pet.biteIn = 0;
    stepGame(g, 1 / 60, { targetX: 0 });
    assert.ok(Math.abs((1e6 - g.boss.hp) - share * 1e6) < 1, pet);
  }
});

test('Resgate brings back 5 soldiers for every 20 lost, never past the cap, and cannot feed itself forever', () => {
  const g = createGame(emptyLevel(), { pet: 'rescue' });
  addSoldiers(g, 99); // 100
  g.casualties = 19; run(g, 0.05);
  assert.equal(g.soldiers.length, 100);
  g.casualties = 20; run(g, 0.05);
  assert.equal(g.soldiers.length, 105);
  assert.equal(eventsOf(g, 'petRescue').length, 1);
  g.casualties = 45; run(g, 0.05);
  assert.equal(g.soldiers.length, 110, '40 lost: 10 back in all');
  // At the cap nothing is added, and the soldiers are not owed later either.
  const full = createGame(emptyLevel(), { pet: 'rescue' });
  addSoldiers(full, MAX_SOLDIERS);
  full.casualties = 60; run(full, 0.05);
  assert.equal(full.soldiers.length, MAX_SOLDIERS);
  // Whatever happens, it gives back at most a quarter of the losses (the soldiers it brings back count when they die).
  assert.ok(g.pet.rescued <= g.casualties / 4);
});

test('Resgate does not bring a lost squad back', () => {
  const g = createGame(emptyLevel(), { pet: 'rescue' });
  g.soldiers.length = 0; g.casualties = 40;
  run(g, 0.1);
  assert.equal(g.phase, 'lost'); assert.equal(g.soldiers.length, 0);
});

test('Farejador defuses exactly half of the mines and puddles: every other one as it comes within reach (the first is left), and marks the ones coming', () => {
  const mines = [8, 14, 20, 26, 32, 38].map((z) => ({ x: 0, z }));
  const g = createGame(emptyLevel({ mines }), { pet: 'sniffer' });
  addSoldiers(g, 30);
  stepGame(g, 1 / 60, { targetX: 0 });
  assert.ok(g.pet.marked.includes(90000) && g.pet.marked.includes(90001), 'the mines ahead are marked');
  run(g, 0.2);
  assert.equal(g.puddles[0].alive, true, 'the first one is left');
  while (g.squad.z < 3) stepGame(g, 1 / 60, { targetX: 0 });
  assert.equal(g.puddles[1].alive, false, 'the second one is defused as it comes within reach');
  assert.ok(!g.pet.marked.includes(90001), 'a defused one is no longer marked');
  const before = g.soldiers.length;
  run(g, 12);
  assert.equal(eventsOf(g, 'petDefuse').length, 3, 'half of the 6');
  assert.ok(g.soldiers.length < before, 'the ones left blow up');
  const p = createGame(emptyLevel(), { pet: 'sniffer' });
  p.puddles.push({ id: 5, x: 0, z: 6, r: 0.9, alive: true, bornAt: 0 }, { id: 6, x: 0, z: 9, r: 0.9, alive: true, bornAt: 0 });
  run(p, 0.1);
  assert.equal(p.puddles.find((q) => q.id === 5).alive, true);
  assert.equal(p.puddles.find((q) => q.id === 6).alive, false, 'puddles take turns too, apart from the mines');
});

test('Farejador finds something in about half the operations, at some point of the road', () => {
  let found = 0;
  const N = 200;
  for (let n = 1; n <= N; n++) {
    const g = createGame(generateLevel(n), { pet: 'sniffer', petSeed: n * 31 });
    if (g.pet.findAt !== null) { found++; assert.ok(g.pet.findAt > 0.15 * g.level.length && g.pet.findAt < 0.9 * g.level.length); }
  }
  assert.ok(found > N * 0.4 && found < N * 0.6, `${found}`);
  const g = createGame(emptyLevel({ length: 40 }), { pet: 'sniffer' });
  g.pet.findAt = 5;
  run(g, 1.5);
  assert.equal(eventsOf(g, 'petFind').length, 1);
  assert.equal(g.finds.length, 1);
  assert.ok(['coins', 'item'].includes(g.finds[0].kind));
  assert.equal(createGame(emptyLevel(), { pet: 'attack' }).pet.findAt, null, 'only the Farejador');
});

test('a find pays 20% of a one-star win of the operation, or one item', () => {
  const save = normalizeSave({ season: 3, coins: 0 });
  const coins = petFindReward(save, { kind: 'coins' }, 100);
  assert.ok(coins > 0 && save.coins === coins);
  const before = { ...save.items };
  petFindReward(save, { kind: 'item', item: 'grenade' }, 100);
  assert.equal(save.items.grenade, before.grenade + 1);
  assert.ok(Object.keys(ITEMS).includes('grenade'));
});

test('Guarda stops the first 3 bites of the boss dogs', () => {
  const g = createGame(emptyLevel(), { pet: 'guard' });
  addSoldiers(g, 29);
  const dog = { id: 77, kind: 'dog', x: 0, z: 0.3, hp: 1e6, maxHp: 1e6, shield: 0, active: true, alive: true, rush: true, biteIn: 0, bitten: false };
  g.zombies.push(dog); hold(g);
  const n0 = g.soldiers.length;
  for (let i = 0; i < 4; i++) { dog.biteIn = 0; stepGame(g, 1 / 60, { targetX: 0 }); }
  assert.equal(eventsOf(g, 'petGuard').filter((e) => e.what === 'bite').length, 3);
  assert.equal(g.soldiers.length, n0 - 2, 'the 4th bite gets through (2 soldiers)');
});

test('Guarda: a guard ready every 15 s stops one blast, mine or puddle, and is shown when used', () => {
  const g = createGame(emptyLevel({ mines: [{ x: 0, z: 4 }, { x: 0, z: 8 }] }), { pet: 'guard' });
  addSoldiers(g, 29);
  assert.equal(g.pet.guardIn, 0, 'ready at the start');
  run(g, 0.7);
  assert.equal(g.soldiers.length, 30, 'the first mine is stopped');
  assert.equal(eventsOf(g, 'petGuard').filter((e) => e.what === 'mine').length, 1);
  assert.ok(g.pet.guardIn > 14);
  run(g, 1);
  assert.ok(g.soldiers.length < 30, 'the second one, 15 s not over yet, gets through');
  const b = createGame(emptyLevel({ zombies: [{ id: 1, kind: 'bomber', x: 0, z: 2.2, hp: 1 }] }), { pet: 'guard' });
  addSoldiers(b, 29);
  run(b, 1);
  assert.equal(eventsOf(b, 'zombieExploded').length, 1);
  assert.equal(b.soldiers.length, 30, 'the blast is stopped');
});
