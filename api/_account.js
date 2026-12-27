// Player accounts (username and password) and the cloud save, on the same Upstash Redis as the ranking.
// Keys: account:<name in lower case> (hash: id, name, salt, hash), session:<token> (JSON {id, name}, expires),
// fails:<name> (wrong-password counter, expires), save:s<season>:<id> (the game's save as JSON; one per season, so an
// older season's saves stay untouched).
import { scrypt, randomBytes, randomUUID, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { SEASON, RECORD, recordsRuns, HIDDEN_ACCOUNTS } from '../src/config.js';
import { dailyDay } from '../src/progress.js';
import { cloudWins, normalizeSave, progressOrder } from '../src/storage.js';

const hashOf = promisify(scrypt);
export const LOGIN = { maxFails: 8, lockSeconds: 15 * 60, sessionDays: 180, minPassword: 6, maxPassword: 100, maxSaveBytes: 100_000, signupsPerHour: 5 };

// 3 to 20 letters (accents too), digits, _ . or -, and single spaces between words. Accounts are matched without case ("Ana" is "ana").
// A space between words is allowed: spaces at the ends are dropped and repeated ones become one, so "Ana Paula",
// " ana  paula " and "ANA PAULA" are the same account.
export function cleanUsername(name) {
  const clean = String(name ?? '').replace(/\s+/gu, ' ').trim();
  return /^[\p{L}\p{N}_.-]+( [\p{L}\p{N}_.-]+)*$/u.test(clean) && clean.length >= 3 && clean.length <= 20 ? clean : null;
}
const keyOf = (name) => `account:${name.toLowerCase()}`;
const goodPassword = (p) => typeof p === 'string' && p.length >= LOGIN.minPassword && p.length <= LOGIN.maxPassword;

async function newSession(user, redis) {
  const token = randomBytes(32).toString('base64url');
  await redis([['SET', `session:${token}`, JSON.stringify(user), 'EX', String(LOGIN.sessionDays * 86400)]]);
  return token;
}

// Fields to store for a new password (used by sign-up and by tools/reset-password.mjs).
export async function passwordFields(password) {
  const salt = randomBytes(16).toString('hex');
  return { salt, hash: (await hashOf(password, salt, 32)).toString('hex') };
}

// The e-mail asked at sign-up: only stored with the account (the owner wants to know who each player is); never sent
// back to the game nor shown anywhere. Not verified.
const cleanEmail = (email) => {
  const e = String(email ?? '').trim().toLowerCase();
  return e.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null;
};

export async function signUp({ username, password, email } = {}, redis, now = Date.now(), ip = '') {
  const name = cleanUsername(username);
  if (!name) return { status: 400, ok: false, error: 'Usuário precisa de 3 a 20 letras ou números (pode usar espaço e _ . -).' };
  if (!goodPassword(password)) return { status: 400, ok: false, error: `A senha precisa de pelo menos ${LOGIN.minPassword} caracteres.` };
  const mail = cleanEmail(email);
  if (!mail) return { status: 400, ok: false, error: 'Informe um e-mail válido para criar a conta.' };
  // At most LOGIN.signupsPerHour new accounts an hour from one internet address (stops scripts filling the database).
  // Only a hash of the address is used, for one hour.
  if (ip) {
    const key = `signups:${createHash('sha256').update(String(ip)).digest('hex').slice(0, 24)}`;
    const [count] = await redis([['INCR', key], ['EXPIRE', key, '3600']]);
    if (Number(count) > LOGIN.signupsPerHour) return { status: 429, ok: false, error: 'Muitas contas criadas desta conexão. Tente de novo mais tarde.' };
  }
  const id = randomUUID();
  const [claimed] = await redis([['HSETNX', keyOf(name), 'id', id]]);
  if (!claimed) return { status: 409, ok: false, error: 'Esse usuário já existe. Escolha outro.' };
  const { salt, hash } = await passwordFields(password);
  // createdAt: when the account was made (UTC, ISO 8601). Accounts from before 2026-12-13 do not have it.
  await redis([['HSET', keyOf(name), 'name', name, 'salt', salt, 'hash', hash, 'createdAt', new Date(now).toISOString(), 'email', mail], ['HSET', NAMES, id, name]]);
  const user = { id, name };
  return { status: 200, ok: true, user, token: await newSession(user, redis) };
}

export async function logIn({ username, password } = {}, redis) {
  const name = cleanUsername(username);
  const wrong = { status: 401, ok: false, error: 'Usuário ou senha incorretos.' };
  if (!name || typeof password !== 'string') return wrong;
  const fails = `fails:${name.toLowerCase()}`;
  const [count] = await redis([['GET', fails]]);
  if (Number(count ?? 0) >= LOGIN.maxFails) return { status: 429, ok: false, error: 'Muitas tentativas erradas. Tente de novo em alguns minutos.' };
  const [[id, shown, salt, hash]] = await redis([['HMGET', keyOf(name), 'id', 'name', 'salt', 'hash']]);
  // A missing account costs the same work as a wrong password, so the answer does not tell which one it was.
  const typed = await hashOf(password.slice(0, LOGIN.maxPassword), salt ?? 'x'.repeat(32), 32);
  if (!id || !hash || !timingSafeEqual(typed, Buffer.from(hash, 'hex'))) {
    await redis([['INCR', fails], ['EXPIRE', fails, String(LOGIN.lockSeconds)]]);
    return wrong;
  }
  await redis([['DEL', fails]]);
  const user = { id, name: shown };
  return { status: 200, ok: true, user, token: await newSession(user, redis) };
}

// The account behind a session token, or null.
// The current name of each account by id (`account:names`): a renamed account keeps working on every device, whose
// sessions still hold the old name.
const NAMES = 'account:names';

export async function sessionUser(token, redis) {
  if (typeof token !== 'string' || !/^[\w-]{20,100}$/.test(token)) return null;
  const [raw] = await redis([['GET', `session:${token}`]]);
  let user = null;
  try { user = raw ? JSON.parse(raw) : null; } catch { return null; }
  if (!user?.id) return null;
  const [name] = await redis([['HGET', NAMES, user.id]]);
  return name ? { ...user, name } : user;
}

export async function logOut(token, redis) {
  if (typeof token === 'string') await redis([['DEL', `session:${token}`]]);
  return { status: 200, ok: true };
}

const signedOut = { status: 401, ok: false, error: 'Entre na sua conta de novo.' };

// `base`: the time of the cloud save this device goes on from (0: it saw none). When the account has another one now, some
// other device wrote since: this upload is refused and that save comes back in the answer, for the device to settle
// which one stays and send again (see src/cloud.js). Games from before 2026-12-22 do not send `base`, and only the save
// further ahead stays. Either way the cloud save never goes back: a device left open on an old save used to put it over
// a newer one (Operation 183 became 165 just by opening the barracks on the other device).
export async function putSave(token, save, redis, base = null) {
  const user = await sessionUser(token, redis);
  if (!user) return signedOut;
  if (!save || typeof save !== 'object' || Array.isArray(save)) return { status: 400, ok: false, error: 'save inválido' };
  const json = JSON.stringify(save);
  if (json.length > LOGIN.maxSaveBytes) return { status: 413, ok: false, error: 'save grande demais' };
  // A page still open on the season before (it reloads by itself soon) does not put its save among the ones of this one.
  if (save.season !== SEASON) return { status: 400, ok: false, error: 'save de outra temporada' };
  const key = `save:s${SEASON}:${user.id}`;
  const [raw] = await redis([['GET', key]]);
  // Compared as the game reads it, or a save it reads in another way would be refused forever.
  const old = parsed(raw), kept = old?.season === SEASON ? normalizeSave(old) : null;
  const refused = kept && (Number.isFinite(base) ? kept.updatedAt !== base || progressOrder(save, kept) < 0 : cloudWins(save, kept, null));
  if (refused) return { status: 409, ok: false, error: 'Esta conta tem um progresso mais novo.', save: old };
  await redis([['SET', key, json]]);
  return { status: 200, ok: true };
}

const parsed = (raw) => { try { return raw ? JSON.parse(raw) : null; } catch { return null; } };

// `opened`: the game was opened. Coming back to one left open only moves the day's last time, unless it is the first
// sign of the player that day.
async function logOpen(id, redis, now, opened) {
  const key = `log:s${SEASON}:${dailyDay(now)}`, t = now.getTime();
  const [old] = await redis([['HGET', key, id]]);
  let log = null;
  try { log = old ? JSON.parse(old) : null; } catch { log = null; }
  log = log ? { ...log, last: Math.max(log.last ?? t, t), opens: (log.opens ?? 0) + (opened ? 1 : 0) }
    : { first: t, last: t, from: null, to: null, runs0: null, runs1: null, opens: opened ? 1 : 0 };
  await redis([['HSET', key, id, JSON.stringify(log)], ['EXPIRE', key, String(60 * 60 * 24 * 90)]]);
}

export async function getSave(token, redis, now = new Date(), opened = true) {
  const user = await sessionUser(token, redis);
  if (!user) return signedOut;
  // The game loads the save every time it opens: the owner's player log (see playerLog in _rank.js) counts it.
  if (!HIDDEN_ACCOUNTS.includes(user.id)) await logOpen(user.id, redis, now, opened).catch(() => {});
  const [raw] = await redis([['GET', `save:s${SEASON}:${user.id}`]]);
  return { status: 200, ok: true, user, save: parsed(raw) };
}

// Whether the signed-in account has an e-mail (accounts from before e-mails were asked do not), and setting or changing
// it. The e-mail itself is never sent back.
export async function emailStatus(token, redis) {
  const user = await sessionUser(token, redis);
  if (!user) return { status: 401, ok: false, error: 'Entre de novo na sua conta.' };
  const [email] = await redis([['HGET', keyOf(user.name), 'email']]);
  return { status: 200, ok: true, hasEmail: !!email };
}
export async function setEmail({ token, email } = {}, redis) {
  const user = await sessionUser(token, redis);
  if (!user) return { status: 401, ok: false, error: 'Entre de novo na sua conta.' };
  const mail = cleanEmail(email);
  if (!mail) return { status: 400, ok: false, error: 'Informe um e-mail válido.' };
  await redis([['HSET', keyOf(user.name), 'email', mail]]);
  return { status: 200, ok: true };
}

// Recorded runs (see RECORD): only the accounts in RECORD.users may send them; the last RECORD.keep are kept, newest
// first, in rec:s<season>:<id>.
export async function saveRecord({ token, record } = {}, redis) {
  const user = await sessionUser(token, redis);
  if (!user) return { status: 401, ok: false, error: 'Entre de novo na sua conta.' };
  if (!recordsRuns(user.id)) return { status: 403, ok: false, error: 'gravação desligada' };
  const json = JSON.stringify(record ?? null);
  if (!record || typeof record !== 'object' || !Array.isArray(record.inputs) || json.length > RECORD.maxBytes) return { status: 400, ok: false, error: 'gravação inválida' };
  const key = `rec:s${SEASON}:${user.id}`;
  await redis([['LPUSH', key, json], ['LTRIM', key, '0', String(RECORD.keep - 1)]]);
  return { status: 200, ok: true };
}
export async function readRecords(id, redis, count = RECORD.keep) {
  const [list] = await redis([['LRANGE', `rec:s${SEASON}:${id}`, '0', String(count - 1)]]);
  return (list ?? []).map((j) => { try { return JSON.parse(j); } catch { return null; } }).filter(Boolean);
}

// The survey on the menu (the owner asked in 2026-12-19): how the game feels (easy, ok or hard) and an optional
// suggestion, one answer per player and survey (the latest), kept in feedback:s<season>:<survey> for the owner
// (tools/feedback.mjs). Never shown to other players.
const FEEDBACK_CHOICES = ['easy', 'ok', 'hard'];
export async function sendFeedback({ token, survey, choice, text, level, wins } = {}, redis, now = new Date()) {
  const user = await sessionUser(token, redis);
  if (!user) return { status: 401, ok: false, error: 'Entre de novo na sua conta.' };
  if (HIDDEN_ACCOUNTS.includes(user.id)) return { status: 200, ok: true };
  if (typeof survey !== 'string' || !/^[a-z0-9-]{1,20}$/.test(survey)) return { status: 400, ok: false, error: 'pesquisa desconhecida' };
  if (!FEEDBACK_CHOICES.includes(choice)) return { status: 400, ok: false, error: 'Escolha uma opção.' };
  const note = typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, 500) : '';
  const answer = { name: user.name, choice, text: note, level: Number.isInteger(level) && level > 0 ? level : null, at: now.toISOString() };
  // A repeating survey keeps every answer: one per player and number of wins (a resend overwrites the same one).
  const field = Number.isInteger(wins) && wins >= 0 ? `${user.id}|${wins}` : user.id;
  await redis([['HSET', `feedback:s${SEASON}:${survey}`, field, JSON.stringify(answer)]]);
  return { status: 200, ok: true };
}
// All the answers to a survey, newest first.
export async function readFeedback(survey, redis) {
  const [flat] = await redis([['HGETALL', `feedback:s${SEASON}:${survey}`]]);
  const rows = [];
  for (let i = 0; i + 1 < (flat ?? []).length; i += 2) { try { rows.push({ id: flat[i].split('|')[0], ...JSON.parse(flat[i + 1]) }); } catch { /* skip */ } }
  return rows.sort((a, b) => (a.at < b.at ? 1 : -1));
}

// Changing the user name (the owner asked for a button in the game): same id, progress, ranking places and password.
// At most one change an hour, so names in the ranking do not keep flipping.
export async function renameUser({ token, username } = {}, redis) {
  const user = await sessionUser(token, redis);
  if (!user) return { status: 401, ok: false, error: 'Entre de novo na sua conta.' };
  const name = cleanUsername(username);
  if (!name) return { status: 400, ok: false, error: 'Usuário precisa de 3 a 20 letras ou números (pode usar espaço e _ . -).' };
  const from = keyOf(user.name), to = keyOf(name);
  const [owner] = await redis([['HGET', from, 'id']]);
  if (owner !== user.id) return { status: 409, ok: false, error: 'Não foi possível trocar o nome agora. Saia e entre de novo.' };
  if (from !== to) {
    const [taken] = await redis([['HGET', to, 'id']]);
    if (taken) return { status: 409, ok: false, error: 'Esse nome já é de outra conta. Escolha outro.' };
  }
  const [free] = await redis([['SET', `rename:wait:${user.id}`, '1', 'NX', 'EX', '3600']]);
  if (free === null) return { status: 429, ok: false, error: 'Você trocou o nome há pouco. Tente de novo daqui a uma hora.' };
  if (from !== to) {
    const [moved] = await redis([['RENAMENX', from, to]]);
    if (!moved) return { status: 409, ok: false, error: 'Esse nome já é de outra conta. Escolha outro.' };
  }
  await redis([['HSET', to, 'name', name], ['HSET', NAMES, user.id, name], ['HSET', 'rank:names', user.id, name]]);
  return { status: 200, ok: true, user: { id: user.id, name } };
}
