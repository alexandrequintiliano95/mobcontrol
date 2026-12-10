import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanUsername, signUp, logIn, sessionUser, putSave, getSave, logOut, LOGIN } from '../api/_account.js';
import { fakeRedis } from './helpers/redis.js';

test('usernames: 3 to 16 letters, digits, _ . or -, compared without case', () => {
  assert.equal(cleanUsername(' Ana_Moreira '), 'Ana_Moreira');
  assert.equal(cleanUsername('ab'), null);
  assert.equal(cleanUsername('com espaço'), 'com espaço', 'a space between words is fine');
  assert.equal(cleanUsername('  Ana   Paula  '), 'Ana Paula', 'spaces at the ends go, repeated ones become one');
  assert.equal(cleanUsername('a b'), 'a b');
  assert.equal(cleanUsername('   '), null);
  assert.equal(cleanUsername('x'.repeat(17)), null);
  assert.equal(cleanUsername('zé.123'), 'zé.123');
});
test('signing up makes an account and a session; the name is taken after that, in any case', async () => {
  const r = fakeRedis();
  const a = await signUp({ username: 'Ana', password: 'segredo1' }, r);
  assert.equal(a.status, 200);
  assert.ok(a.token && a.user.id && a.user.name === 'Ana');
  assert.equal((await signUp({ username: 'ANA', password: 'outra123' }, r)).status, 409);
  assert.equal((await signUp({ username: 'Bia', password: '123' }, r)).status, 400, 'password too short');
  assert.deepEqual(await sessionUser(a.token, r), a.user);
});
test('the password is never stored as typed', async () => {
  const r = fakeRedis();
  await signUp({ username: 'Ana', password: 'segredo1' }, r);
  assert.ok(!JSON.stringify([...r.store.entries()]).includes('segredo1'));
});
test('logging in needs the right password; too many wrong tries lock the account for a while', async () => {
  const r = fakeRedis();
  await signUp({ username: 'Ana', password: 'segredo1' }, r);
  const ok = await logIn({ username: 'ana', password: 'segredo1' }, r);
  assert.equal(ok.status, 200);
  assert.equal(ok.user.name, 'Ana');
  assert.equal((await logIn({ username: 'ana', password: 'errada99' }, r)).status, 401);
  assert.equal((await logIn({ username: 'ninguem', password: 'segredo1' }, r)).status, 401, 'same answer for a missing user');
  for (let i = 1; i < LOGIN.maxFails; i++) await logIn({ username: 'ana', password: 'errada99' }, r);
  assert.equal((await logIn({ username: 'ana', password: 'segredo1' }, r)).status, 429);
});
test('the cloud save belongs to the session; logging out ends the session', async () => {
  const r = fakeRedis();
  const { token } = await signUp({ username: 'Ana', password: 'segredo1' }, r);
  assert.deepEqual((await getSave(token, r)).save, null);
  assert.equal((await putSave(token, { level: 12, coins: 5 }, r)).status, 200);
  assert.deepEqual((await getSave(token, r)).save, { level: 12, coins: 5 });
  assert.equal((await putSave('bad-token', { level: 99 }, r)).status, 401);
  assert.equal((await putSave(token, { junk: 'x'.repeat(200000) }, r)).status, 413);
  assert.equal((await putSave(token, 'not an object', r)).status, 400);
  await logOut(token, r);
  assert.equal((await getSave(token, r)).status, 401);
});
test('the reset tool gives an account a new password that works', async () => {
  const { resetCommands } = await import('../tools/reset-password.mjs');
  const r = fakeRedis();
  await signUp({ username: 'Ana', password: 'esqueci1' }, r);
  for (let i = 0; i < LOGIN.maxFails; i++) await logIn({ username: 'ana', password: 'chute999' }, r);
  const cmds = await resetCommands('Ana', 'novasenha');
  assert.equal(cmds[0], 'HEXISTS account:ana id');
  for (const c of cmds.slice(1)) await r([c.split(' ')]);
  assert.equal((await logIn({ username: 'Ana', password: 'novasenha' }, r)).status, 200);
  assert.equal((await logIn({ username: 'Ana', password: 'esqueci1' }, r)).status, 401);
  await assert.rejects(resetCommands('Ana', '123'));
});

test('names with spaces are one account however the spaces are typed', async () => {
  const redis = fakeRedis();
  assert.equal((await signUp({ username: 'Ana Paula', password: 'segredo1' }, redis)).ok, true);
  assert.equal((await logIn({ username: '  ana   paula ', password: 'segredo1' }, redis)).user.name, 'Ana Paula');
  assert.equal((await signUp({ username: 'ANA  PAULA', password: 'segredo2' }, redis)).status, 409);
});
