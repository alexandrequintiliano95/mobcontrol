import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, stepGame, addSoldiers } from '../src/sim.js';
import { PET } from '../src/config.js';
import { buyPet, togglePet } from '../src/progress.js';
import { normalizeSave } from '../src/storage.js';
import { emptyLevel, run, eventsOf } from './helpers/game.js';

const walkers = (n, z) => Array.from({ length: n }, (_, i) => ({ id: 100 + i, kind: 'walker', x: 0, z: z + i * 0.5, hp: 30 }));

test('the war dog runs beside the squad and bites zombies ahead', () => {
  const lvl = () => emptyLevel({ zombies: walkers(4, 12) });
  const without = createGame(lvl()), withPet = createGame(lvl(), { pet: true });
  for (const g of [without, withPet]) g.soldiers.forEach((s) => { s.cooldown = 1e9; }); // only the dog can hurt them
  run(without, 1.3); run(withPet, 1.3);
  assert.ok(without.zombies.every((z) => z.alive && z.hp === 30), 'nobody else hurt them');
  assert.ok(eventsOf(withPet, 'petBite').length >= 2);
  assert.ok(withPet.zombies.some((z) => z.hp < 30 || !z.alive));
  assert.ok(Math.abs(withPet.pet.z - withPet.squad.z) < 3, 'stays with the squad');
});

test('on the river stage the war dog comes along too (drawn as an orca) and bites the fish ahead', () => {
  const g = createGame(emptyLevel({ bonus: true, current: { push: 0, period: 6 }, zombies: [{ id: 1, kind: 'walker', x: 0, z: 8, hp: 3 }] }), { pet: true });
  assert.ok(g.pet);
  run(g, 3);
  assert.ok(eventsOf(g, 'petBite').length > 0);
});

test('the war dog is bought once in the barracks and can be left home', () => {
  const s = normalizeSave({});
  s.coins = PET.cost - 1;
  assert.equal(buyPet(s), false);
  s.coins = PET.cost;
  assert.equal(buyPet(s), true);
  assert.deepEqual(s.pet, { owned: true, on: true, name: '', specs: ['attack'], spec: 'attack' });
  assert.equal(s.coins, 0);
  assert.equal(buyPet(s), false, 'only once');
  togglePet(s); assert.equal(s.pet.on, false);
  togglePet(s); assert.equal(s.pet.on, true);
});

test('the war dog can get a name (cleaned up, short), kept in the save', async () => {
  const { namePet, buyPet } = await import('../src/progress.js');
  const { normalizeSave } = await import('../src/storage.js');
  const { SEASON, PET } = await import('../src/config.js');
  const s = normalizeSave({ season: SEASON, coins: PET.cost });
  assert.equal(s.pet.name, '');
  assert.equal(namePet(s, 'Rex'), false, 'only a dog you have');
  buyPet(s);
  assert.equal(namePet(s, '  Capitão   Rex  '), true);
  assert.equal(s.pet.name, 'Capitão Rex');
  namePet(s, 'Um nome comprido demais para caber');
  assert.ok(s.pet.name.length <= PET.nameMax);
  namePet(s, '<b>Bolt</b>');
  assert.equal(s.pet.name, 'bBoltb');
  assert.equal(normalizeSave({ season: SEASON, pet: { owned: true, on: true, name: 'Bolt' } }).pet.name, 'Bolt');
  const { petIsGold } = await import('../src/progress.js');
  assert.equal(petIsGold(normalizeSave({ season: SEASON, skins: ['blue'] })), false);
  assert.equal(petIsGold(normalizeSave({ season: SEASON, skins: ['blue', 'gold'], skin: 'blue' })), true, 'gold once the golden uniform is bought, worn or not');
});

test('in the boss fight the war dog bites the boss too: PET.bossShare of its life each bite', async () => {
  const { PET } = await import('../src/config.js');
  assert.equal(PET.bossShare, 0.005);
  const g = createGame(emptyLevel({ length: 20, boss: { hp: 1e6 } }), { pet: true });
  addSoldiers(g, 9);
  for (let i = 0; i < 60 * 30 && !g.boss.active; i++) run(g, 1 / 60);
  assert.ok(g.boss.active);
  g.events.length = 0;
  const before = g.boss.hp;
  run(g, 6);
  const bites = eventsOf(g, 'petBite').length;
  assert.ok(bites >= 3, `${bites}`);
  assert.ok(before - g.boss.hp >= bites * PET.bossShare * g.boss.maxHp * 0.999);
});
