import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OLD_HOSTS, NEW_ORIGIN, packMove, unpackMove } from '../src/move.js';
import { normalizeSave, saveData } from '../src/storage.js';
import { SEASON } from '../src/config.js';

test('moving from the old address: the save and the login travel in the link, and come back the same', () => {
  assert.ok(OLD_HOSTS.includes('mobcontrol-six.vercel.app'));
  assert.equal(NEW_ORIGIN, 'https://peteco-peteco.vercel.app');
  const save = saveData(normalizeSave({ season: SEASON, level: 530, coins: 1234, stats: { kills: 99 } }));
  const auth = { token: 'abc', user: { id: '1', name: 'Ana P' } };
  const hash = packMove(save, auth);
  assert.match(hash, /^#move=/);
  const back = unpackMove(hash);
  assert.equal(back.save.level, 530);
  assert.equal(back.save.coins, 1234);
  assert.deepEqual(back.auth, auth);
  assert.equal(unpackMove('#nada'), null);
  assert.equal(unpackMove('#move=%%%'), null, 'a broken link is ignored');
});
test("a save that comes from the old address never goes into another account's", async () => {
  const { movedFits } = await import('../src/move.js');
  const ana = { token: 'a', user: { id: '1', name: 'Ana' } }, bia = { token: 'b', user: { id: '2', name: 'Bia' } };
  assert.equal(movedFits({ save: {}, auth: ana }, null), true);
  assert.equal(movedFits({ save: {}, auth: ana }, { ...ana, token: 'other session' }), true);
  assert.equal(movedFits({ save: {}, auth: ana }, bia), false);
  // Signed out at the old address: the save still says whose it is.
  assert.equal(unpackMove(packMove({ level: 3 }, null, '1')).owner, '1');
  assert.equal(movedFits({ save: {}, auth: null, owner: '1' }, ana), true);
  assert.equal(movedFits({ save: {}, auth: null, owner: '1' }, bia), false);
  assert.equal(movedFits({ save: {}, auth: null, owner: '1' }, null, '2'), false, 'nobody signed in, but this device has the save of another account');
  assert.equal(movedFits({ save: {}, auth: null, owner: '1' }, null, '1'), true);
  // Nobody knows whose it is: only where there is no account either.
  assert.equal(movedFits({ save: {}, auth: null }, null), true);
  assert.equal(movedFits({ save: {}, auth: null }, bia), false);
  // Nobody signed in here, and the login comes along with its save.
  assert.equal(movedFits({ save: {}, auth: ana }, null, '2'), true);
});
