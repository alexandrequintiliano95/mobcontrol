import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decideUpdate } from '../src/update.js';

test('a new version on the server means reloading the game, once', () => {
  assert.equal(decideUpdate('abc', 'abc', null), 'none', 'same version');
  assert.equal(decideUpdate('def', 'abc', null), 'reload', 'a new deploy');
  assert.equal(decideUpdate('def', 'abc', 'def'), 'remember', 'already reloaded for it: do not loop');
  assert.equal(decideUpdate('abc', null, null), 'remember', 'first time: just remember it');
  assert.equal(decideUpdate(null, 'abc', null), 'none', 'offline or no server');
});
