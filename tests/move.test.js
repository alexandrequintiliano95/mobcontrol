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
