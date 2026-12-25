import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SEASON } from '../src/config.js';
import { cleanUsername, signUp, logIn, sessionUser, putSave, getSave, logOut, LOGIN } from '../api/_account.js';
import { fakeRedis } from './helpers/redis.js';

test('usernames: 3 to 20 letters, digits, _ . or -, compared without case', () => {
  assert.equal(cleanUsername(' Ana_Moreira '), 'Ana_Moreira');
  assert.equal(cleanUsername('ab'), null);
  assert.equal(cleanUsername('com espaço'), 'com espaço', 'a space between words is fine');
  assert.equal(cleanUsername('  Ana   Paula  '), 'Ana Paula', 'spaces at the ends go, repeated ones become one');
  assert.equal(cleanUsername('a b'), 'a b');
  assert.equal(cleanUsername('   '), null);
  assert.equal(cleanUsername('x'.repeat(21)), null);
  assert.equal(cleanUsername('TUBALHÃO A SACINO'), 'TUBALHÃO A SACINO', 'up to 20 characters');
  assert.equal(cleanUsername('zé.123'), 'zé.123');
});
test('signing up makes an account and a session; the name is taken after that, in any case', async () => {
  const r = fakeRedis();
  const a = await signUp({ username: 'Ana', password: 'segredo1', email: 'teste@exemplo.com' }, r);
  assert.equal(a.status, 200);
  assert.ok(a.token && a.user.id && a.user.name === 'Ana');
  assert.equal((await signUp({ username: 'ANA', password: 'outra123', email: 'teste@exemplo.com' }, r)).status, 409);
  assert.equal((await signUp({ username: 'Bia', password: '123', email: 'teste@exemplo.com' }, r)).status, 400, 'password too short');
  assert.deepEqual(await sessionUser(a.token, r), a.user);
});
test('the password is never stored as typed', async () => {
  const r = fakeRedis();
  await signUp({ username: 'Ana', password: 'segredo1', email: 'teste@exemplo.com' }, r);
  assert.ok(!JSON.stringify([...r.store.entries()]).includes('segredo1'));
});
test('logging in needs the right password; too many wrong tries lock the account for a while', async () => {
  const r = fakeRedis();
  await signUp({ username: 'Ana', password: 'segredo1', email: 'teste@exemplo.com' }, r);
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
  const { token } = await signUp({ username: 'Ana', password: 'segredo1', email: 'teste@exemplo.com' }, r);
  assert.deepEqual((await getSave(token, r)).save, null);
  assert.equal((await putSave(token, { season: SEASON, level: 12, coins: 5 }, r)).status, 200);
  assert.deepEqual((await getSave(token, r)).save, { season: SEASON, level: 12, coins: 5 });
  assert.equal((await putSave('bad-token', { level: 99 }, r)).status, 401);
  assert.equal((await putSave(token, { junk: 'x'.repeat(200000) }, r)).status, 413);
  assert.equal((await putSave(token, 'not an object', r)).status, 400);
  await logOut(token, r);
  assert.equal((await getSave(token, r)).status, 401);
});
test('the reset tool gives an account a new password that works', async () => {
  const { resetCommands } = await import('../tools/reset-password.mjs');
  const r = fakeRedis();
  await signUp({ username: 'Ana', password: 'esqueci1', email: 'teste@exemplo.com' }, r);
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
  assert.equal((await signUp({ username: 'Ana Paula', password: 'segredo1', email: 'teste@exemplo.com' }, redis)).ok, true);
  assert.equal((await logIn({ username: '  ana   paula ', password: 'segredo1' }, redis)).user.name, 'Ana Paula');
  assert.equal((await signUp({ username: 'ANA  PAULA', password: 'segredo2', email: 'teste@exemplo.com' }, redis)).status, 409);
});

test('the rename tool moves an account to a new name, keeping its id and password', async () => {
  const { renameCommands } = await import('../tools/rename-account.mjs');
  const redis = fakeRedis();
  const made = await signUp({ username: 'Tubalhao', password: 'segredo1', email: 'teste@exemplo.com' }, redis);
  const cmds = renameCommands('tubalhao', 'TUBALHÃO A SACINO');
  // A tiny stand-in for the console: splits the line keeping quoted words together.
  const parse = (line) => [...line.matchAll(/"((?:[^"\\]|\\.)*)"|(\S+)/g)].map((m) => (m[1] !== undefined ? m[1].replace(/\\(.)/g, '$1') : m[2]));
  for (const line of cmds) {
    const out = (await redis([parse(line.replace('<ID>', made.user.id))]))[0];
    if (line.startsWith('HGET')) assert.equal(out, made.user.id);
    if (line.startsWith('RENAMENX')) assert.equal(out, 1);
  }
  const back = await logIn({ username: 'tubalhão a sacino', password: 'segredo1' }, redis);
  assert.equal(back.ok, true);
  assert.equal(back.user.id, made.user.id);
  assert.equal(back.user.name, 'TUBALHÃO A SACINO');
  assert.equal((await logIn({ username: 'Tubalhao', password: 'segredo1' }, redis)).ok, false, 'the old name is free again');
});

test('a new account records when it was created', async () => {
  const r = fakeRedis();
  const when = Date.UTC(2026, 11, 13, 15, 30);
  await signUp({ username: 'Reinaldo', password: 'segredo1', email: 'teste@exemplo.com' }, r, when);
  const [created] = await r([['HGET', 'account:reinaldo', 'createdAt']]);
  assert.equal(created, new Date(when).toISOString());
});

test('signing up needs a valid e-mail, kept only in the database (never sent back)', async () => {
  const r = fakeRedis();
  for (const email of [undefined, '', 'semarroba', 'a@b', 'x @y.com']) {
    const out = await signUp({ username: 'Zeca', password: 'segredo1', email }, r);
    assert.equal(out.ok, false, String(email));
    assert.match(out.error, /e-mail/i);
  }
  const ok = await signUp({ username: 'Zeca', password: 'segredo1', email: '  Zeca.Silva@Gmail.com ' }, r);
  assert.equal(ok.ok, true);
  assert.equal(JSON.stringify(ok).includes('gmail'), false, 'the e-mail is not sent back to the game');
  const [email] = await r([['HGET', 'account:zeca', 'email']]);
  assert.equal(email, 'zeca.silva@gmail.com');
  const login = await logIn({ username: 'zeca', password: 'segredo1' }, r);
  assert.equal(login.ok, true);
  assert.equal(JSON.stringify(login).includes('gmail'), false);
});

test('a signed-in player can see whether the account has an e-mail and set or change it (never sent back)', async () => {
  const { emailStatus, setEmail } = await import('../api/_account.js');
  const r = fakeRedis();
  const { token } = await signUp({ username: 'Velho', password: 'segredo1', email: 'a@b.com' }, r);
  await r([['HDEL', 'account:velho', 'email']]); // an account from before e-mails were asked
  assert.deepEqual(await emailStatus(token, r), { status: 200, ok: true, hasEmail: false });
  assert.equal((await setEmail({ token, email: 'nada' }, r)).ok, false);
  assert.equal((await setEmail({ token: 'x'.repeat(30), email: 'v@x.com' }, r)).status, 401);
  const ok = await setEmail({ token, email: ' Velho@X.com ' }, r);
  assert.equal(ok.ok, true);
  assert.equal(JSON.stringify(ok).includes('x.com'), false);
  assert.deepEqual(await emailStatus(token, r), { status: 200, ok: true, hasEmail: true });
  const [email] = await r([['HGET', 'account:velho', 'email']]);
  assert.equal(email, 'velho@x.com');
});

test('one internet address can only create a few accounts an hour', async () => {
  const r = fakeRedis();
  const make = (i, ip) => signUp({ username: `conta${i}`, password: 'segredo1', email: `c${i}@x.com` }, r, Date.now(), ip);
  for (let i = 0; i < LOGIN.signupsPerHour; i++) assert.equal((await make(i, '1.2.3.4')).ok, true);
  const blocked = await make(99, '1.2.3.4');
  assert.equal(blocked.status, 429);
  assert.match(blocked.error, /muitas contas/i);
  assert.equal((await make(100, '5.6.7.8')).ok, true, 'another address is not affected');
  const keys = [...r.kv.keys()].filter((k) => k.startsWith('signups:'));
  assert.equal(keys.length, 2);
  assert.ok(keys.every((k) => !k.includes('1.2.3.4')), 'the address itself is not stored');
});

test('a signed-in player can change their user name; progress, ranking and every session follow it', async () => {
  const { renameUser } = await import('../api/_account.js');
  const r = fakeRedis();
  const ana = await signUp({ username: 'Ana', password: 'segredo1', email: 'a@x.com' }, r);
  const other = (await logIn({ username: 'ana', password: 'segredo1' }, r)).token; // another device
  await signUp({ username: 'Bia', password: 'segredo2', email: 'b@x.com' }, r);
  assert.equal((await renameUser({ token: ana.token, username: 'Bia' }, r)).status, 409, 'a name already taken');
  assert.equal((await renameUser({ token: ana.token, username: 'x' }, r)).status, 400);
  const out = await renameUser({ token: ana.token, username: 'Ana Paula' }, r);
  assert.equal(out.ok, true);
  assert.deepEqual(out.user, { id: ana.user.id, name: 'Ana Paula' });
  assert.equal((await logIn({ username: 'ana paula', password: 'segredo1' }, r)).ok, true, 'logs in with the new name');
  assert.equal((await logIn({ username: 'ana', password: 'segredo1' }, r)).ok, false, 'the old name is free');
  assert.equal((await sessionUser(other, r)).name, 'Ana Paula', 'the other device follows the new name');
  const [shown] = await r([['HGET', 'rank:names', ana.user.id]]);
  assert.equal(shown, 'Ana Paula');
  assert.equal((await renameUser({ token: ana.token, username: 'Ana P' }, r)).status, 429, 'one change at a time');
});

test('feedback: a logged-in player answers the survey once (easy, ok or hard, and an optional suggestion), kept for the owner', async () => {
  const { sendFeedback, readFeedback } = await import('../api/_account.js');
  const redis = fakeRedis();
  const { token, user } = await signUp({ username: 'Ana', password: 'segredo1', email: 'a@x.com' }, redis);
  assert.equal((await sendFeedback({ token: 'nope', survey: 's1', choice: 'easy' }, redis)).status, 401);
  assert.equal((await sendFeedback({ token, survey: 's1', choice: 'meh' }, redis)).ok, false, 'only easy, ok or hard');
  assert.equal((await sendFeedback({ token, survey: 'bad survey!', choice: 'ok' }, redis)).ok, false);
  const r = await sendFeedback({ token, survey: 's1', choice: 'easy', text: '  mais zumbis  '.padEnd(900, 'x'), level: 42 }, redis, new Date('2026-12-19T15:00:00Z'));
  assert.equal(r.ok, true);
  const rows = await readFeedback('s1', redis);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].name, 'Ana');
  assert.equal(rows[0].choice, 'easy');
  assert.equal(rows[0].level, 42);
  assert.ok(rows[0].text.startsWith('mais zumbis') && rows[0].text.length <= 500);
  await sendFeedback({ token, survey: 's1', choice: 'hard', text: '' }, redis);
  assert.equal((await readFeedback('s1', redis)).length, 1, 'answering again keeps one answer per player (the latest)');
  assert.equal(user.id.length > 0, true);
});

test('recorded runs: every account sends them (but the ones in RECORD.skip), and the newest RECORD.keep stay', async () => {
  const { saveRecord, readRecords } = await import('../api/_account.js');
  const { RECORD, recordsRuns } = await import('../src/config.js');
  const redis = fakeRedis();
  const other = await signUp({ username: 'Bia', password: 'segredo1', email: 'b@x.com' }, redis);
  assert.equal((await saveRecord({ token: other.token, record: { inputs: [], steps: 1, meta: { op: 7 } } }, redis)).ok, true, 'any player is recorded');
  assert.equal((await readRecords(other.user.id, redis))[0].meta.op, 7);
  assert.equal(recordsRuns('56bde8d0-c3d0-47a1-a962-8f5c4bfbba5a'), !RECORD.skip.includes('56bde8d0-c3d0-47a1-a962-8f5c4bfbba5a'), 'the main account follows RECORD.skip');
  assert.equal(recordsRuns(''), false);
  const { token, user } = await signUp({ username: 'Charmander', password: 'segredo1', email: 'c@x.com' }, redis);
  await redis([['HSET', 'account:charmander', 'id', RECORD.users[0]], ['SET', `session:${token}`, JSON.stringify({ id: RECORD.users[0], name: 'Charmander' })]]);
  assert.equal((await saveRecord({ token, record: { inputs: [], steps: 1, meta: { op: 3 } } }, redis)).ok, true);
  assert.equal((await saveRecord({ token, record: 'nope' }, redis)).ok, false);
  const recs = await readRecords(RECORD.users[0], redis);
  assert.equal(recs.length, 1);
  assert.equal(recs[0].meta.op, 3);
  assert.ok(user.id);
});

test('the cloud save never goes back: an older one is refused and the one kept comes back in the answer', async () => {
  const r = fakeRedis();
  const { token } = await signUp({ username: 'Ana', password: 'segredo1', email: 'teste@exemplo.com' }, r);
  const at183 = { season: SEASON, level: 183, coins: 3385, stats: { runs: 190 }, updatedAt: 1797900000000 };
  assert.equal((await putSave(token, at183, r)).status, 200);
  // Another device, left open on Operation 165, just opens the barracks (its save is stamped now).
  const old = await putSave(token, { season: SEASON, level: 165, coins: 90, stats: { runs: 160 }, updatedAt: 1797940000000 }, r);
  assert.equal(old.status, 409);
  assert.equal(old.ok, false);
  assert.deepEqual(old.save, at183);
  assert.deepEqual((await getSave(token, r)).save, at183);
  // The same operation with fewer runs, or older, is behind too.
  assert.equal((await putSave(token, { ...at183, stats: { runs: 189 }, updatedAt: 1797950000000 }, r)).status, 409);
  assert.equal((await putSave(token, { ...at183, coins: 1, updatedAt: 1797800000000 }, r)).status, 409);
  assert.equal((await putSave(token, { season: SEASON, junk: true }, r)).status, 409);
  // Going on from it is fine.
  assert.equal((await putSave(token, { ...at183, coins: 3300, updatedAt: 1797950000000 }, r)).status, 200);
  assert.equal((await putSave(token, { ...at183, level: 184, updatedAt: 1797950000001 }, r)).status, 200);
  assert.equal((await getSave(token, r)).save.level, 184);
});
test('a device says which cloud save it goes on from: what another device wrote since is not lost', async () => {
  const r = fakeRedis();
  const { token } = await signUp({ username: 'Ana', password: 'segredo1', email: 'teste@exemplo.com' }, r);
  const start = { season: SEASON, level: 50, coins: 1000, stats: { runs: 60 }, updatedAt: 1797900000000 };
  await putSave(token, start, r, 0);
  const bought = { ...start, coins: 200, updatedAt: 1797900050000 };
  assert.equal((await putSave(token, bought, r, start.updatedAt)).status, 200);
  const other = await putSave(token, { ...start, updatedAt: 1797900090000 }, r, start.updatedAt);
  assert.equal(other.status, 409, 'it had only seen the first one');
  assert.deepEqual(other.save, bought);
  // Even further ahead it has to see what is there first (a prize only that save has must not be lost).
  const ahead = { ...start, stats: { runs: 61 }, updatedAt: 1797900090000 };
  assert.equal((await putSave(token, ahead, r, start.updatedAt)).status, 409);
  assert.equal((await putSave(token, ahead, r, bought.updatedAt)).status, 200);
  assert.equal((await putSave(token, { ...start, level: 49, updatedAt: 1797900099000 }, r, ahead.updatedAt)).status, 409, 'and never back');
});
test('a save set back by hand in the database stays: the phone cannot send its old progress over it', async () => {
  const r = fakeRedis();
  const { token, user } = await signUp({ username: 'Ana', password: 'segredo1', email: 'teste@exemplo.com' }, r);
  await r([['SET', `save:s3:${user.id}`, JSON.stringify({ season: SEASON, level: 90, stats: { runs: 100 }, updatedAt: 1797940000000, reset: 1797940000000 })]]);
  assert.equal((await putSave(token, { season: SEASON, level: 153, stats: { runs: 199 }, updatedAt: 1797950000000 }, r)).status, 409);
  assert.equal((await putSave(token, { season: SEASON, level: 91, stats: { runs: 101 }, updatedAt: 1797950000000, reset: 1797940000000 }, r)).status, 200);
});
test('coming back to a game left open is not an opening in the player log', async () => {
  const r = fakeRedis();
  const { token, user } = await signUp({ username: 'Ana', password: 'segredo1', email: 'teste@exemplo.com' }, r);
  const day = new Date('2026-12-22T15:00:00Z'), next = new Date('2026-12-23T15:00:00Z');
  const log = async (d) => JSON.parse((await r([['HGET', `log:s3:${d}`, user.id]]))[0]);
  await getSave(token, r, day);
  await getSave(token, r, new Date(day.getTime() + 60_000), false);
  assert.deepEqual([(await log('2026-12-22')).opens, (await log('2026-12-22')).last], [1, day.getTime() + 60_000]);
  await getSave(token, r, next, false);
  assert.deepEqual([(await log('2026-12-23')).opens, (await log('2026-12-23')).first], [0, next.getTime()], 'the day still has its mark');
});
test('a page still open on the season before never gets its save among the new ones, nor locks the account', async () => {
  const r = fakeRedis();
  const { token, user } = await signUp({ username: 'Ana', password: 'segredo1', email: 'teste@exemplo.com' }, r);
  const key = `save:s${SEASON}:${user.id}`;
  const before = { season: SEASON - 1, level: 183, stats: { runs: 500 }, updatedAt: 1797900000000 };
  assert.equal((await putSave(token, before, r, 0)).status, 400);
  assert.equal(await r([['GET', key]]).then(([v]) => v), null);
  // One that is there anyway counts as none, as it does for the game.
  await r([['SET', key, JSON.stringify(before)]]);
  assert.equal((await putSave(token, { season: SEASON, level: 2, stats: { runs: 1 }, updatedAt: 1797900000001 }, r, 0)).status, 200);
  assert.equal((await getSave(token, r)).save.level, 2);
});
test('a save put in the database by hand is compared as the game reads it', async () => {
  const r = fakeRedis();
  const { token, user } = await signUp({ username: 'Ana', password: 'segredo1', email: 'teste@exemplo.com' }, r);
  await r([['SET', `save:s${SEASON}:${user.id}`, JSON.stringify({ season: SEASON, level: 90.5, stats: { runs: 100 }, updatedAt: 1797940000000.7, reset: 1797940000000.2 })]]);
  const next = { season: SEASON, level: 90, stats: { runs: 101 }, updatedAt: 1797950000000, reset: 1797940000000 };
  assert.equal((await putSave(token, next, r, 1797940000000)).status, 200);
});

test('each answer of a repeating survey is kept (one per player and number of wins)', async () => {
  const { sendFeedback, readFeedback } = await import('../api/_account.js');
  const redis = fakeRedis();
  const a = await signUp({ username: 'Ana', password: 'segredo1', email: 'a@x.com' }, redis);
  await sendFeedback({ token: a.token, survey: 'c', choice: 'ok', text: '', level: 10, wins: 15 }, redis, new Date('2026-12-25T10:00:00Z'));
  await sendFeedback({ token: a.token, survey: 'c', choice: 'hard', text: 'difícil', level: 25, wins: 30 }, redis, new Date('2026-12-26T10:00:00Z'));
  await sendFeedback({ token: a.token, survey: 'c', choice: 'hard', text: 'difícil', level: 25, wins: 30 }, redis, new Date('2026-12-26T10:01:00Z'));
  const rows = await readFeedback('c', redis);
  assert.deepEqual(rows.map((r) => [r.name, r.choice, r.id]), [['Ana', 'hard', a.user.id], ['Ana', 'ok', a.user.id]]);
});
