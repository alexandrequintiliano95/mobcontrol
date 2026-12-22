import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCloud } from '../src/cloud.js';
import { loadSave, saveSave, saveOwner, loadOwner, normalizeSave } from '../src/storage.js';
import { signUp, logIn, putSave, getSave } from '../api/_account.js';
import { fakeRedis } from './helpers/redis.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const wire = (v) => JSON.parse(JSON.stringify(v ?? null));
const OFFLINE = { ok: false, status: 0 };

// A device with the game open: its own storage and its own copy of the save in memory, and the real server functions
// on the other side of a wire that can be cut.
function device(redis, login, { storage = memory(), clock = null } = {}) {
  const d = { storage, auth: login, online: true, pushes: 0, taken: 0, save: loadSave(storage), wire: null };
  const send = async (fn) => { if (!d.online) return OFFLINE; return d.wire ? d.wire(fn) : fn(); };
  d.cloud = createCloud({
    save: d.save, storage, account: () => d.auth && { token: d.auth.token, id: d.auth.user.id },
    pull: (token, opened) => send(async () => wire(await getSave(token, redis, new Date(), opened))),
    push: (token, save, base) => { d.pushes++; const body = wire({ save, base }); return send(async () => wire(await putSave(token, body.save, redis, body.base))); },
    signedOut: () => { d.auth = null; }, taken: () => { d.taken++; }, ...(clock ? { now: clock } : {}),
  });
  // What the game does after any change (persist in main.js), without the wait.
  d.change = (fn) => { fn?.(d.save); d.cloud.changed(); return d.cloud.flush(); };
  d.win = () => d.change((s) => { s.level++; s.stats.runs++; s.coins += 100; });
  d.lose = () => d.change((s) => { s.stats.runs++; s.coins += 10; });
  d.barracks = () => d.change();
  // The game opened again on this device: only what was stored is left.
  d.reopen = async () => { const n = device(redis, d.auth, { storage, clock }); n.online = d.online; await n.cloud.open(); return n; };
  return d;
}
async function account(redis, username = 'Ana') { return signUp({ username, password: 'segredo1', email: 'teste@exemplo.com' }, redis); }
const inCloud = async (redis, login) => (await getSave(login.token, redis)).save;

test('a device left open on an old save no longer takes the cloud back: it gets the newer one', async () => {
  const redis = fakeRedis(), login = await account(redis);
  const phone = device(redis, login), old = device(redis, login);
  await phone.cloud.open();
  await phone.change((s) => { s.level = 165; s.stats.runs = 170; });
  await old.cloud.open();
  assert.equal(old.save.level, 165);
  for (let i = 0; i < 18; i++) await phone.win();
  assert.equal((await inCloud(redis, login)).level, 183);
  await old.barracks();
  assert.equal((await inCloud(redis, login)).level, 183, 'it used to go back to 165');
  assert.equal(old.save.level, 183);
  assert.equal(loadSave(old.storage).level, 183);
  assert.equal(old.taken, 2, 'the screen is told, now and when it opened');
});
test('the same on one operation: coins won and things bought on the other device stay', async () => {
  const redis = fakeRedis(), login = await account(redis);
  const phone = device(redis, login), pc = device(redis, login);
  await phone.cloud.open();
  await phone.change((s) => { s.level = 40; s.coins = 1000; });
  await pc.cloud.open();
  await phone.change((s) => { s.coins -= 500; s.upgrades.damage = 1; });
  await pc.barracks();
  assert.deepEqual([pc.save.coins, pc.save.upgrades.damage], [500, 1]);
  await phone.lose();
  await pc.barracks();
  assert.equal(pc.save.coins, 510);
  // And going on from there on the second device is fine.
  await pc.change((s) => { s.coins -= 10; });
  assert.equal((await inCloud(redis, login)).coins, 500);
});
test('coming back to the screen brings in what the other device did, before anything is touched', async () => {
  let t = 1e12;
  const redis = fakeRedis(), login = await account(redis);
  const phone = device(redis, login), pc = device(redis, login, { clock: () => t });
  await phone.cloud.open(); await pc.cloud.open();
  await phone.win();
  await pc.cloud.back();
  assert.equal(pc.save.level, 1, 'it has just talked to the server: no need to ask again');
  t += 60_000;
  await pc.cloud.back();
  assert.equal(pc.save.level, 2);
});
test('what was played offline and is further ahead still goes up, from any device', async () => {
  const redis = fakeRedis(), login = await account(redis);
  const phone = device(redis, login), pc = device(redis, login);
  await phone.cloud.open(); await pc.cloud.open();
  phone.online = false;
  for (let i = 0; i < 5; i++) await phone.win();
  await pc.win(); await pc.win();
  assert.equal((await inCloud(redis, login)).level, 3);
  phone.online = true;
  await phone.cloud.back();
  assert.equal((await inCloud(redis, login)).level, 6);
  // Opened offline and played: the same, when the connection is back.
  let plane = device(redis, login, { storage: phone.storage });
  plane.online = false;
  await plane.cloud.open();
  await plane.win();
  plane.online = true;
  await plane.barracks();
  assert.equal((await inCloud(redis, login)).level, 7);
});
test('an upload that got there but whose answer was lost does not undo what comes after it', async () => {
  const redis = fakeRedis(), login = await account(redis);
  const phone = device(redis, login);
  await phone.cloud.open();
  await phone.win();
  phone.wire = async (fn) => { await fn(); return OFFLINE; };
  await phone.change((s) => { s.coins = 777; });
  assert.equal((await inCloud(redis, login)).coins, 777);
  phone.wire = null;
  await phone.change((s) => { s.coins = 888; });
  assert.equal(phone.save.coins, 888);
  assert.equal((await inCloud(redis, login)).coins, 888);
});
test('changes made while an upload is on its way go up after it', async () => {
  const redis = fakeRedis(), login = await account(redis);
  const phone = device(redis, login);
  await phone.cloud.open();
  let let1 = null; const gate = new Promise((r) => { let1 = r; });
  phone.wire = async (fn) => { phone.wire = null; await gate; return fn(); };
  const first = phone.change((s) => { s.coins = 100; });
  const second = phone.change((s) => { s.coins = 200; });
  let1();
  await first; await second;
  assert.equal(phone.save.coins, 200);
  assert.equal((await inCloud(redis, login)).coins, 200);
  assert.equal(phone.taken, 0);
});
test('a win while the answer is on its way keeps this device ahead', async () => {
  const redis = fakeRedis(), login = await account(redis);
  const phone = device(redis, login), pc = device(redis, login);
  await phone.cloud.open(); await pc.cloud.open();
  await phone.win();
  pc.wire = async (fn) => { pc.wire = null; const r = await fn(); pc.save.level += 3; pc.save.stats.runs += 3; saveSave(pc.save, pc.storage); return r; };
  await pc.barracks();
  assert.equal(pc.save.level, 4);
  assert.equal((await inCloud(redis, login)).level, 4);
});
test('a prize only one of the devices got stays, with its coins, whichever save wins', async () => {
  for (const ahead of ['phone', 'pc']) {
    const redis = fakeRedis(), login = await account(redis);
    const phone = device(redis, login), pc = device(redis, login);
    await phone.cloud.open(); await pc.cloud.open();
    // The phone gets a prize; one of the two then wins an operation, without having seen the other.
    await phone.change((s) => { s.prizes['pot:2026-12-20'] = 900; s.coins += 900; });
    await (ahead === 'phone' ? phone : pc).win();
    await phone.barracks(); await pc.barracks(); await phone.barracks();
    for (const s of [phone.save, pc.save, await inCloud(redis, login)]) {
      assert.deepEqual([s.level, s.coins, s.prizes['pot:2026-12-20']], [2, 1000, 900], `${ahead} ahead`);
    }
  }
});
test("logging in where someone else's progress is never sends it to this account, even if the first look fails", async () => {
  const redis = fakeRedis(), ana = await account(redis, 'Ana'), bia = await account(redis, 'Bia');
  const tablet = device(redis, bia);
  await tablet.cloud.open(); await tablet.win();
  const phone = device(redis, ana);
  await phone.cloud.open();
  await phone.change((s) => { s.level = 610; });
  assert.equal(loadOwner(phone.storage), ana.user.id);
  phone.auth = await logIn({ username: 'Bia', password: 'segredo1' }, redis);
  phone.online = false;
  await phone.cloud.open();
  await phone.barracks();
  assert.equal(phone.cloud.mine(), false, 'still the progress of the other account: not for her place on the boards');
  phone.online = true;
  await phone.barracks();
  assert.equal(phone.cloud.mine(), true);
  assert.equal((await inCloud(redis, bia)).level, 2);
  assert.equal(phone.save.level, 2);
  assert.equal((await inCloud(redis, ana)).level, 610);
});
test('another tab of the same browser: the one behind takes in what the other stored, even offline', async () => {
  const redis = fakeRedis(), login = await account(redis), storage = memory();
  const tab = device(redis, login, { storage });
  await tab.cloud.open();
  const app = device(redis, login, { storage });
  await app.cloud.open();
  app.online = tab.online = false;
  for (let i = 0; i < 4; i++) await app.win();
  await tab.cloud.back();
  assert.equal(tab.save.level, 5);
  await tab.barracks();
  assert.equal(loadSave(storage).level, 5);
  // A tab still signed in as someone else leaves the save of the account that is there now alone.
  const bia = await account(redis, 'Bia');
  saveOwner(bia.user.id, storage);
  saveSave(normalizeSave({ ...wire(tab.save), season: 3, level: 900 }), storage);
  await tab.cloud.back();
  assert.equal(tab.save.level, 5);
});
test('two tabs changing accounts, with answers lost on the way, never mix the progress of the two', async () => {
  const redis = fakeRedis(), ana = await account(redis, 'Ana'), storage = memory();
  await account(redis, 'Bia');
  const one = device(redis, ana, { storage });
  await one.cloud.open();
  await one.change((s) => { s.level = 70; s.prizes.ana = 5; });
  const two = device(redis, ana, { storage });
  await two.cloud.open();
  const lost = (d) => { d.wire = async (fn) => { d.wire = null; await fn(); return OFFLINE; }; };
  const bia = await logIn({ username: 'Bia', password: 'segredo1' }, redis);
  // Both tabs come in as Bia, and for both the first answer about her save is lost: they still hold Ana's in memory.
  for (const d of [two, one]) { await d.cloud.leave(); d.auth = bia; lost(d); await d.cloud.open(); assert.equal(d.save.level, 70); }
  await two.win();
  await one.win();
  for (const s of [await inCloud(redis, bia), two.save, one.save, loadSave(storage)]) assert.deepEqual([s.level < 5, Object.keys(s.prizes)], [true, []]);
  assert.equal((await inCloud(redis, ana)).level, 70);
  assert.equal(loadOwner(storage), bia.user.id);
});
test('a tab still signed in to the account before never writes over the save of the one that came in', async () => {
  const redis = fakeRedis(), ana = await account(redis, 'Ana'), storage = memory();
  const one = device(redis, ana, { storage }), two = device(redis, ana, { storage });
  await one.cloud.open(); await two.cloud.open();
  await one.change((s) => { s.level = 70; });
  await two.cloud.leave();
  two.auth = await account(redis, 'Bia');
  await two.cloud.open();
  await one.win();
  assert.equal(loadSave(storage).level, 1, 'stored here: Bia, and nothing of Ana');
  assert.equal((await inCloud(redis, ana)).level, 71, 'Ana goes on in her own account');
  assert.equal((await inCloud(redis, two.auth)).level, 1);
});
test('a device from before saves had an owner gets one at the first look, even with nothing new', async () => {
  const redis = fakeRedis(), ana = await account(redis), storage = memory();
  const phone = device(redis, ana, { storage });
  await phone.cloud.open();
  await phone.win();
  storage.removeItem('esquadrao-z/save-owner/v1');
  const again = await phone.reopen();
  assert.equal(again.pushes, 0);
  assert.equal(loadOwner(storage), ana.user.id);
});
test('opening the game asks for the save once, even if the window gets the focus meanwhile', async () => {
  const redis = fakeRedis(), ana = await account(redis);
  const phone = device(redis, ana);
  let asked = 0;
  phone.wire = async (fn) => { asked++; return fn(); };
  await Promise.all([phone.cloud.open(), phone.cloud.back(), phone.cloud.back()]);
  assert.equal(asked, 1);
});
test('signing out sends what another tab stored without a connection, and says when it could not', async () => {
  const redis = fakeRedis(), ana = await account(redis), storage = memory();
  const one = device(redis, ana, { storage }), two = device(redis, ana, { storage });
  await one.cloud.open(); await two.cloud.open();
  one.online = false;
  for (let i = 0; i < 3; i++) await one.win();
  two.online = false;
  assert.equal((await two.cloud.leave()).ok, false);
  two.online = true;
  assert.equal((await two.cloud.leave()).ok, true);
  assert.equal((await inCloud(redis, ana)).level, 4);
});
test('a tab behind never stores its save over a more advanced one of the same account', async () => {
  const redis = fakeRedis(), ana = await account(redis), storage = memory();
  const one = device(redis, ana, { storage }), two = device(redis, ana, { storage });
  await one.cloud.open(); await two.cloud.open();
  one.online = two.online = false;
  for (let i = 0; i < 3; i++) await one.win();
  await two.barracks();
  assert.equal(loadSave(storage).level, 4);
  assert.equal(two.save.level, 4);
});
test('a daily challenge won here stays, with its coins, when the other device only opened the barracks', async () => {
  const { dailyResult } = await import('../src/progress.js');
  const redis = fakeRedis(), ana = await account(redis);
  const computer = device(redis, ana), phone = device(redis, ana);
  await computer.cloud.open(); await computer.win(); await phone.cloud.open();
  await phone.barracks();
  const coins = computer.save.coins, paid = dailyResult(computer.save, '2026-12-22', { won: true, points: 900, stars: 3 });
  computer.cloud.changed(); await computer.cloud.send();
  assert.ok(paid > 0);
  const save = await inCloud(redis, ana);
  assert.equal(save.daily.best, 900);
  assert.equal(save.coins, coins + paid);
  await phone.cloud.open();
  assert.equal(phone.save.daily.best, 900);
});
test("the day's best daily run comes along even when the other device is ahead", async () => {
  const { dailyResult } = await import('../src/progress.js');
  const redis = fakeRedis(), ana = await account(redis);
  const computer = device(redis, ana), phone = device(redis, ana);
  await computer.cloud.open(); await phone.cloud.open();
  await phone.lose();
  dailyResult(computer.save, '2026-12-22', { won: true, points: 700, stars: 2 });
  computer.cloud.changed(); await computer.cloud.send();
  const save = await inCloud(redis, ana);
  assert.equal(save.stats.runs, 1);
  assert.equal(save.daily.best, 700);
});
test('the answer to the survey comes along, whichever save stays: it is not asked again', async () => {
  const redis = fakeRedis(), ana = await account(redis);
  const computer = device(redis, ana), phone = device(redis, ana);
  await computer.cloud.open(); await phone.cloud.open();
  await phone.win();
  computer.save.feedback = { id: '2026-12-21', choice: 'ok', text: '', sent: true };
  computer.cloud.changed(); await computer.cloud.send();
  const save = await inCloud(redis, ana);
  assert.equal(save.level, 2);
  assert.equal(save.feedback.id, '2026-12-21');
});
test('a prize that arrives while another tab goes ahead is not lost: it joins the save that stays', async () => {
  const { applyPrizes } = await import('../src/progress.js');
  const redis = fakeRedis(), ana = await account(redis), storage = memory();
  const two = device(redis, ana, { storage });
  await two.cloud.open(); await two.win();
  const one = device(redis, ana, { storage });
  await one.cloud.open();
  await two.win(); // while the answer about the prizes comes
  applyPrizes(one.save, [{ id: 'pot:2026-12-21', coins: 5000, kind: 'pot' }]);
  one.cloud.store();
  assert.equal((await one.cloud.send()).ok, true, 'only now the game confirms the prize to the server');
  const save = await inCloud(redis, ana);
  assert.equal(save.level, 3);
  assert.equal(save.prizes['pot:2026-12-21'], 5000);
  assert.ok(save.coins >= 5000);
});
test('an account back on a page after another one was in on this device keeps its progress here again', async () => {
  const redis = fakeRedis(), ana = await account(redis), bia = await account(redis, 'Bia'), storage = memory();
  const one = device(redis, ana, { storage });
  await one.cloud.open(); await one.win();
  await one.cloud.leave(); one.auth = null;
  const two = device(redis, bia, { storage });
  await two.cloud.open(); await two.win(); await two.cloud.leave(); two.auth = null;
  one.auth = ana; // logs in again on the first page
  await one.cloud.open();
  one.online = false;
  for (let i = 0; i < 5; i++) await one.win();
  assert.equal(loadSave(storage).level, 7);
  assert.equal(loadOwner(storage), ana.user.id);
  assert.equal((await inCloud(redis, bia)).level, 2);
});
test('signing out asks the account whether it has it all: two uploads at the very same moment may have crossed', async () => {
  const redis = fakeRedis(), ana = await account(redis);
  const phone = device(redis, ana), other = device(redis, ana);
  await phone.cloud.open(); await other.cloud.open();
  await phone.win(); await phone.win();
  // The other device's upload, read by the server before this one's and written after it.
  await redis([['SET', `save:s3:${ana.user.id}`, JSON.stringify({ ...(await inCloud(redis, ana)), level: 2, stats: { runs: 1 }, updatedAt: Date.now() + 5 })]]);
  assert.equal((await phone.cloud.leave()).ok, true);
  assert.equal((await inCloud(redis, ana)).level, 3);
});
test('a save set back by hand in the database reaches the phone and stays', async () => {
  const redis = fakeRedis(), login = await account(redis);
  let phone = device(redis, login);
  await phone.cloud.open();
  await phone.change((s) => { s.level = 153; s.stats.runs = 199; });
  const now = Date.now();
  await redis([['SET', `save:s3:${login.user.id}`, JSON.stringify({ ...await inCloud(redis, login), level: 90, reset: now, updatedAt: now })]]);
  await phone.win();
  assert.equal(phone.save.level, 90);
  phone = await phone.reopen();
  await phone.win();
  assert.equal((await inCloud(redis, login)).level, 91);
  // A second time, over the first mark.
  await redis([['SET', `save:s3:${login.user.id}`, JSON.stringify({ ...await inCloud(redis, login), level: 50, reset: now + 5000, updatedAt: now + 5000 })]]);
  phone = await phone.reopen();
  assert.equal(phone.save.level, 50);
});
test('nothing is uploaded when there is nothing new, and a session that ended signs the device out', async () => {
  const redis = fakeRedis(), login = await account(redis);
  const phone = device(redis, login);
  await phone.cloud.open();
  await phone.win();
  const n = phone.pushes;
  const again = await phone.reopen();
  await again.cloud.send();
  assert.equal(again.pushes, 0);
  assert.equal(phone.pushes, n);
  await redis([['DEL', `session:${login.token}`]]);
  await phone.win();
  assert.equal(phone.auth, null);
  assert.equal(phone.save.level, 3, 'the progress stays on the device');
});
test('an upload waits a moment and joins the changes made meanwhile', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const redis = fakeRedis(), login = await account(redis);
  const phone = device(redis, login);
  await phone.cloud.open();
  await phone.cloud.send();
  const n = phone.pushes;
  for (let i = 0; i < 3; i++) { phone.save.coins += 5; phone.cloud.changed(); t.mock.timers.tick(1000); }
  assert.equal(phone.pushes, n);
  t.mock.timers.tick(1500);
  await phone.cloud.flush();
  assert.equal(phone.pushes, n + 1);
  assert.equal((await inCloud(redis, login)).coins, 15);
});
test('whatever the order of things on three devices, even with wrong clocks, no operation, run or prize is lost', async (ctx) => {
  ctx.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  for (let seed = 1; seed <= 150; seed++) {
    let x = seed * 7919; const rnd = () => (x = (x * 48271) % 2147483647) / 2147483647, pick = (n) => Math.floor(rnd() * n);
    // Each device has its own clock: one is right, one is ahead and one is behind.
    let t = 1.79e12;
    const at = (k) => ctx.mock.timers.setTime(t + [0, 300_000, -1200_000][k]);
    const redis = fakeRedis(), login = await account(redis);
    const all = [0, 1, 2].map(() => device(redis, login));
    let best = [1, 0], prizes = 0, kept = [1, 0];
    const story = [];
    for (let i = 0; i < 40; i++) {
      const k = pick(3), d = all[k], what = pick(12);
      story.push(`${k}:${what}`);
      t += 1 + pick(3) * 40_000;
      at(k);
      // The answer of the next call may get lost on the way there or back.
      if (what === 0) d.online = !d.online;
      else if (what === 1) d.wire = async () => { d.wire = null; return OFFLINE; };
      else if (what === 2) d.wire = async (fn) => { d.wire = null; await fn(); return OFFLINE; };
      else if (what === 3) all[k] = await d.reopen();
      else if (what === 4) await d.cloud.back();
      else if (what === 5) await d.barracks();
      else if (what === 6) { prizes++; await d.change((s) => { s.prizes[`p${prizes}`] = 1000; s.coins += 1000; }); }
      else if (what < 10) await d.win(); else await d.lose();
      const c = await inCloud(redis, login);
      if (c) {
        const now = [c.level, c.stats.runs];
        assert.ok(now[0] > kept[0] || (now[0] === kept[0] && now[1] >= kept[1]), `seed ${seed}: the cloud went back from ${kept} to ${now} (${story.join(' ')})`);
        kept = now;
      }
      for (const y of all) if (y.save.level > best[0] || (y.save.level === best[0] && y.save.stats.runs > best[1])) best = [y.save.level, y.save.stats.runs];
    }
    for (const d of all) { d.online = true; d.wire = null; }
    for (let round = 0; round < 2; round++) for (const k of [0, 1, 2]) { t += 60_000; at(k); await all[k].cloud.back(); }
    const c = await inCloud(redis, login);
    assert.deepEqual([c.level, c.stats.runs], best, `seed ${seed}: ${story.join(' ')}`);
    for (const d of all) assert.deepEqual([d.save.level, d.save.stats.runs, d.save.coins], [c.level, c.stats.runs, c.coins], `seed ${seed}: the devices end the same`);
    assert.equal(Object.keys(c.prizes).length, prizes, `seed ${seed}: every prize is there`);
    assert.ok(c.coins >= prizes * 1000, `seed ${seed}: with its coins`);
  }
});
test('an answer cut halfway is no answer: nothing here or in the cloud changes because of it', async () => {
  const redis = fakeRedis(), login = await account(redis);
  const phone = device(redis, login);
  await phone.cloud.open();
  await phone.change((s) => { s.level = 80; s.stats.runs = 90; });
  // A new device: the account's save does not come whole. It must not look like an account without a save.
  const pc = device(redis, login);
  pc.wire = async (fn) => { pc.wire = null; const { save, ...rest } = await fn(); return rest; };
  await pc.cloud.open();
  await pc.barracks();
  assert.equal(pc.save.level, 80);
  assert.equal((await inCloud(redis, login)).level, 80);
});
