// Keeps this device's save and the account's cloud save in step.
//
// Two devices (or two tabs) of one account each hold their own copy of the save, and one of them can sit for days with
// the game open on an old one. Until 2026-12-22 every change sent the whole copy up, whatever was there: opening the
// barracks on a device left on Operation 165 put it over the 183 reached on another. Now a device only writes over what
// it has seen: every upload says which cloud save it goes on from, and when the account has another one by then, the
// server refuses it and hands that one back (putSave in api/_account.js). This device takes it in or, being further
// ahead, sends its own again.
import {
  carryOver, cloudWins, freshSaveFor, isOwnSave, loadOwner, loadSave, normalizeSave, progressOrder, saveData, saveOwner, saveSave,
  stampSave,
} from './storage.js';

const NO_ANSWER = Object.freeze({ ok: false, status: 0 });

// save: the game's save, changed in place. account(): { token, id }, or null when signed out.
// pull(token, opened) and push(token, data, base, leaving): the server's answers, { ok, status, save? }, with status 0
// for no connection. signedOut(): the session ended. taken(other): another save took this one's place, show it (`other`:
// it is of another account than the one before).
// wait: ms from a change to its upload, so several changes make one. rest: ms after talking to the server in which
// coming back to the game does not ask it again (what did not go up yet still goes).
export function createCloud({ save, account, pull, push, signedOut, taken, storage, wait = 1500, rest = 30_000, now = () => Date.now() }) {
  // The time of the cloud save this page last saw (0: the account has none). Null when it is not known: at the start,
  // with another account, and after an upload without an answer, which may have got there or not.
  let seen = null;
  let whose = null;
  let talked = -Infinity;
  // Whose save this page holds in memory (null: nobody's yet). Not always whose is stored on this device: another tab
  // may have come in with another account.
  let owner = loadOwner(storage);
  let timer = null;
  // One thing at a time, in order: an upload never leaves before the answer to the one before it.
  let line = Promise.resolve();
  const turn = (job) => (line = line.then(() => job(), () => job()));

  function me() {
    const a = account();
    if (a && a.id !== whose) { whose = a.id; seen = null; talked = -Infinity; }
    return a;
  }

  // Saves on this device: never over the save another tab keeps here for another account (this progress would end up in
  // that one; it still goes up to its own), nor over one of this account that is further ahead.
  function store(at) {
    const there = loadOwner(storage);
    if (there !== null && there !== owner) { stampSave(save, at); return; }
    const kept = loadSave(storage);
    if (there !== null && progressOrder(save, kept) < 0) { putKept(kept); return; }
    saveSave(save, storage, at);
    if (owner !== null && there === null) saveOwner(owner, storage);
  }

  // Another save takes the place of this one. `at`: its own time, or nothing when something was added to it here.
  function put(next, at) {
    for (const k of Object.keys(save)) delete save[k];
    Object.assign(save, next);
    store(at);
    taken(false);
  }
  // This device changes hands: the save of the account that came in, or a fresh one, over whatever is here.
  function handOver(id, next, at) {
    for (const k of Object.keys(save)) delete save[k];
    Object.assign(save, next);
    saveSave(save, storage, at);
    saveOwner(id, storage);
    taken(true);
  }

  // The save stored here (by another tab) takes this page's place, with what only this one has.
  const putKept = (kept) => put(kept, carryOver(kept, save) ? undefined : kept.updatedAt);

  // Another tab of this browser keeps its save in the same place: when it went on from there, so does this one.
  function takeStored() {
    if (owner === null || loadOwner(storage) !== owner) return;
    const kept = loadSave(storage);
    if (cloudWins(save, kept, null)) putKept(kept);
  }

  // Settles which of the two saves stays. What only the other one has and cannot be lost comes along (carryOver), and the
  // prize for days in a row goes by the newest day either has. What comes out of both is later than both: an equal time
  // would mean the cloud already has it.
  function settle(cloud, base, savedAt) {
    seen = cloud.updatedAt;
    if (cloudWins(save, cloud, base, savedAt)) {
      const streak = (save.streak?.day ?? '') > cloud.streak.day;
      if (streak) cloud.streak = save.streak;
      put(cloud, carryOver(cloud, save) || streak ? undefined : cloud.updatedAt);
      return;
    }
    const more = carryOver(save, cloud);
    if (!more && save.updatedAt === cloud.updatedAt && progressOrder(save, cloud) === 0) return; // the same save
    save.updatedAt = Math.max(save.updatedAt ?? 0, cloud.updatedAt);
    store();
    if (more) taken();
  }

  // Asks for the account's save and settles which one stays. Resolves to whether the server answered.
  async function look(opened) {
    const a = me();
    if (!a) return false;
    // What is touched here while the answer comes (opening the barracks stamps the save) does not make an old save new.
    const base = seen, savedAt = save.updatedAt;
    const r = await pull(a.token, opened);
    if (account()?.token !== a.token) return false; // signed out, or in as someone else, meanwhile
    if (r.status === 401) { signedOut(); return false; }
    if (!r.ok || r.save === undefined) return false; // (an answer cut halfway says nothing about the save)
    talked = now();
    const cloud = r.save ? normalizeSave(r.save) : null;
    const own = isOwnSave(owner, a.id);
    owner = a.id;
    if (!own) {
      // This page's save is someone else's (another account was here): the account's own save, or a fresh start, takes
      // its place, so a new or different account never gets that progress (see isOwnSave in storage.js).
      seen = cloud?.updatedAt ?? 0;
      handOver(a.id, cloud ?? freshSaveFor(save), cloud?.updatedAt);
      return true;
    }
    // The save stored here may still be of an account that was in since, on another tab: opening the game or logging in
    // makes this device this account's again.
    const there = loadOwner(storage);
    if (opened && there !== null && there !== a.id) saveSave(save, storage, save.updatedAt);
    if (opened || there === null) saveOwner(a.id, storage);
    if (cloud) settle(cloud, base, savedAt); else seen = 0;
    return true;
  }

  async function upload(leaving = false) {
    for (let tries = 0; tries < 3; tries++) {
      const a = me();
      if (!a || (seen === null && !(await look(false)))) return NO_ANSWER;
      if (save.updatedAt === seen) return { ok: true, status: 200 }; // the cloud already has it
      const data = saveData(save), base = seen;
      const r = await push(a.token, data, base, leaving);
      if (account()?.token !== a.token) return NO_ANSWER;
      if (r.status === 401) { signedOut(); return r; }
      if (r.ok) { seen = data.updatedAt; talked = now(); return r; }
      if (r.status !== 409 || !r.save) { seen = null; return r; }
      talked = now();
      settle(normalizeSave(r.save), base);
    }
    return NO_ANSWER;
  }

  const self = {
    // The game was opened, or someone logged in. Resolves once this device and the account agree, to whether the
    // account's save came.
    open: () => turn(async () => { const came = await look(true); if (came) await upload(); return came; }),
    // The game is back on the screen, or the connection is: another tab or device may have played this account.
    back() {
      if (!me()) return line;
      takeStored();
      return turn(async () => { if (now() - talked < rest || await look(false)) await upload(); });
    },
    // Whether the save in memory is of the account signed in (not yet, when it just came in and its save did not arrive).
    mine: () => isOwnSave(owner, account()?.id),
    store: () => store(),
    // The save changed: it is stored here and, signed in, goes up in a moment.
    changed() {
      store();
      if (!account()) return;
      clearTimeout(timer);
      timer = setTimeout(() => self.send(), wait);
    },
    // Signing out: what did not go up yet goes now, and the save stays this account's, for when it comes back here. Ok
    // when the account really has it all: it is asked, whatever this page believes.
    leave() {
      const a = me();
      if (a && owner === null) { owner = a.id; store(save.updatedAt); }
      takeStored();
      clearTimeout(timer);
      timer = null;
      return turn(async () => ((await look(false)) ? upload() : NO_ANSWER));
    },
    // Now. Resolves to the server's answer: ok when the cloud has this device's save.
    send(leaving = false) {
      clearTimeout(timer);
      timer = null;
      return turn(() => upload(leaving));
    },
    // What is still waiting to go up goes now (the game is leaving the screen, where timers may never fire).
    flush: (leaving = false) => (timer === null ? line : self.send(leaving)),
  };
  return self;
}
