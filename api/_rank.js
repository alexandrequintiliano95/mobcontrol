// Ranking rules shared by the two serverless functions (api/score.js and api/top.js). Files starting with "_" are
// not exposed as functions by Vercel. Scores live in Redis sorted sets, one per board; names in one hash.
import { weekKey } from '../src/week.js';
import { cleanName } from '../src/ranking.js';
import { SEASON, DAILY } from '../src/config.js';
import { dailyDay, dailyFor, dailyPot } from '../src/progress.js';
import { sessionUser } from './_account.js';

// Board id -> which field of a submitted score it ranks.
export const BOARDS = { level: 'level', week: 'weekWins', missions: 'missions', stars: 'stars', coins: 'coins', merit: 'merit' };
const TOP = 50;
const SUBMIT_EVERY_S = 5;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const LIMITS = { level: 9999, missions: 1e5, coins: 1e8, weekWins: 5000, merit: 1e4, medals: 50 };
// The general board only rises as fast as operations can be played: the shortest road takes about 31 s, so at most one
// operation per `opSeconds` since the last score, plus `slack`. Offline play is fine (the time passed too); an operation
// typed in the console is cut down to what fits. The first score of an account is taken as it is.
export const PACE = { opSeconds: 30, slack: 3 };

// One set of boards per season (see SEASON in config.js).
const keyOf = (board, now) => (board === 'week' ? `rank:s${SEASON}:week:${weekKey(now)}` : `rank:s${SEASON}:${board}`);
// Daily challenge board and pot: one per day (YYYY-MM-DD, Brasília date, see dailyDay), kept for a few days.
const dailyKey = (day) => `rank:s${SEASON}:daily:${day}`;
const potKey = (day) => `rank:s${SEASON}:pot:${day}`;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const dayOf = (d) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
// A day near the server's (players are in other time zones, so the day before and after are fine too).
const dayNear = (day, now) => [-1, 0, 1].some((k) => dayOf(new Date(now.getTime() + k * 86400000)) === day);
// Each player's badge on every board: merit (for the rank shown by the name) and whether the name is golden.
const BADGES = `rank:s${SEASON}:badges`;

export { cleanName };

// A score that could really come from the game, or null. `user` is the account sending it (id and name come from
// the account, never from the request). Wins from another week count as 0 for this week.
export function checkScore(s, now = new Date(), user = null) {
  if (!s || typeof s !== 'object' || !user || !ID.test(String(user.id))) return null;
  const name = cleanName(user.name);
  const whole = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
  if (!name || !whole(s.level, LIMITS.level) || !whole(s.missions, LIMITS.missions) || !whole(s.coins, LIMITS.coins)) return null;
  if (!whole(s.stars, 3 * s.level) || !whole(s.weekWins, LIMITS.weekWins)) return null;
  // Merit and the golden name came later: a score without them counts as none.
  const merit = s.merit ?? 0;
  if (!whole(merit, LIMITS.merit)) return null;
  // Achievements (medals) came later still: none when missing.
  const medals = s.medals ?? 0;
  if (!whole(medals, LIMITS.medals)) return null;
  return { id: user.id, name, level: s.level, stars: s.stars, missions: s.missions, coins: s.coins, weekWins: s.week === weekKey(now) ? s.weekWins : 0, merit, gold: s.gold === true, medals };
}

// Only a signed-in player (body.token) can send a score, and only for their own account.
export async function submitScore(body, redis, now = new Date()) {
  const user = await sessionUser(body?.token, redis);
  if (!user) return { status: 401, ok: false, error: 'Entre na sua conta para aparecer no ranking.' };
  const s = checkScore(body, now, user);
  if (!s) return { status: 400, ok: false, error: 'pontuação inválida' };
  const [gate] = await redis([['SET', `rank:wait:${s.id}`, '1', 'NX', 'EX', String(SUBMIT_EVERY_S)]]);
  if (gate === null) return { status: 429, ok: false, error: 'aguarde um pouco' };
  const paceKey = `rank:s${SEASON}:pace:${s.id}`;
  const [lastRaw] = await redis([['GET', paceKey]]);
  try {
    const last = lastRaw ? JSON.parse(lastRaw) : null;
    if (last && Number.isFinite(last.level) && Number.isFinite(last.at)) {
      const allowed = last.level + Math.floor(Math.max(0, now.getTime() - last.at) / 1000 / PACE.opSeconds) + PACE.slack;
      if (s.level > allowed) { s.level = allowed; s.stars = Math.min(s.stars, 3 * allowed); }
      s.level = Math.max(s.level, last.level);
    }
  } catch { /* a broken record is replaced below */ }
  await redis([['SET', paceKey, JSON.stringify({ level: s.level, at: now.getTime() })]]);
  const cmds = [['HSET', 'rank:names', s.id, s.name], ['HSET', BADGES, s.id, `${s.merit}|${s.gold ? 1 : 0}|${s.medals ?? 0}`]];
  for (const [board, field] of Object.entries(BOARDS)) cmds.push(['ZADD', keyOf(board, now), 'GT', String(s[field]), s.id]);
  cmds.push(['EXPIRE', keyOf('week', now), String(60 * 60 * 24 * 21)]);
  // Daily challenge: the best soldiers of today's challenge (a day that is over no longer counts: its pot is settled).
  const today = dailyDay(now), d = body?.daily;
  if (d && d.day === today && Number.isInteger(d.score) && d.score >= 0 && d.score <= DAILY.maxScore) {
    // Ties: whoever got there first that day stays ahead (a fraction that shrinks through the day; shown as whole soldiers).
    const early = 0.999 * (1 - (((now.getTime() - 3 * 3600_000) % 86400000) + 86400000) % 86400000 / 86400000);
    cmds.push(['ZADD', dailyKey(d.day), 'GT', String(d.score + early), s.id], ['EXPIRE', dailyKey(d.day), String(60 * 60 * 24 * 4)]);
  }
  // Player log for the owner (tools/player-log.mjs): per Brasília day and account, when it first and last sent a
  // score, the operation then and now, and the run count then and now (`played`, the total of runs in the save).
  const played = Number.isInteger(body?.played) && body.played >= 0 ? body.played : null;
  const logKey = `log:s${SEASON}:${today}`;
  const [oldLog] = await redis([['HGET', logKey, s.id]]);
  let log = null;
  try { log = oldLog ? JSON.parse(oldLog) : null; } catch { log = null; }
  const t = now.getTime();
  log = log ? { ...log, last: t, from: log.from ?? s.level, to: s.level, runs0: log.runs0 ?? (played === null ? null : Math.max(0, played - 1)), runs1: played ?? log.runs1 }
    : { first: t, last: t, from: s.level, to: s.level, runs0: played === null ? null : Math.max(0, played - 1), runs1: played };
  cmds.push(['HSET', logKey, s.id, JSON.stringify(log)], ['EXPIRE', logKey, String(60 * 60 * 24 * 90)]);
  await redis(cmds);
  // A daily win adds its pot share to the day's pot, computed here from the day's operation (at most one every potEvery s).
  const w = body?.dailyWin;
  if (w && w.day === today && Number.isInteger(w.stars) && w.stars >= 1 && w.stars <= 3) {
    const [free] = await redis([['SET', `rank:s${SEASON}:potwait:${s.id}`, '1', 'NX', 'EX', String(DAILY.potEvery)]]);
    if (free !== null) await redis([['INCRBY', potKey(today), String(dailyPot(dailyFor(today).op, w.stars))], ['EXPIRE', potKey(today), String(60 * 60 * 24 * 8)]]);
  }
  return { status: 200, ok: true };
}

// The player log of a day (YYYY-MM-DD, Brasília): [{ id, name, first, last, from, to, runs }], latest first.
export async function playerLog(day, redis) {
  const [flat] = await redis([['HGETALL', `log:s${SEASON}:${day}`]]);
  const ids = [], rows = [];
  for (let i = 0; i + 1 < (flat ?? []).length; i += 2) {
    try { const l = JSON.parse(flat[i + 1]); ids.push(flat[i]); rows.push({ id: flat[i], ...l }); } catch { /* skip */ }
  }
  // The name: the ranking's, or the account's (someone who only opened the game may have no ranking entry yet).
  const [rn, an] = ids.length ? await redis([['HMGET', 'rank:names', ...ids], ['HMGET', 'account:names', ...ids]]) : [[], []];
  const names = ids.map((_, i) => rn[i] ?? an[i] ?? null);
  return rows.map((r, i) => ({ id: r.id, name: names[i] ?? r.id, first: r.first, last: r.last, from: r.from ?? null, to: r.to ?? null, opens: r.opens ?? 0,
    runs: r.runs0 == null || r.runs1 == null ? null : r.runs1 - r.runs0 })).sort((a, b) => b.last - a.last);
}

// Top 50 of a board, plus the asking player's own place (rank counts from 1).
export async function readBoard(board, me, redis, now = new Date(), day = null) {
  if (!BOARDS[board] && board !== 'daily') return { status: 400, ok: false, error: 'ranking desconhecido' };
  if (board === 'daily' && !DAY.test(String(day ?? dailyDay(now)))) return { status: 400, ok: false, error: 'dia inválido' };
  const key = board === 'daily' ? dailyKey(day ?? dailyDay(now)) : keyOf(board, now), asker = ID.test(String(me)) ? me : null;
  const [flat, rank, score] = await redis([
    ['ZREVRANGE', key, '0', String(TOP - 1), 'WITHSCORES'],
    ...(asker ? [['ZREVRANK', key, asker], ['ZSCORE', key, asker]] : []),
  ]);
  const ids = [], scores = [];
  for (let i = 0; i < (flat ?? []).length; i += 2) { ids.push(flat[i]); scores.push(Number(flat[i + 1])); }
  const [names, badges] = ids.length ? await redis([['HMGET', 'rank:names', ...ids], ['HMGET', BADGES, ...ids]]) : [[], []];
  const rows = ids.map((id, i) => {
    const [merit, gold, medals] = String(badges[i] ?? '0|0|0').split('|');
    return { rank: i + 1, name: names[i] ?? '???', score: scores[i], me: id === asker, merit: Number(merit) || 0, gold: gold === '1', medals: Number(medals) || 0 };
  });
  const mine = asker && rank !== null && rank !== undefined ? { rank: Number(rank) + 1, score: Number(score) } : null;
  if (board === 'daily') {
    for (const r of rows) r.score = Math.floor(r.score);
    if (mine) mine.score = Math.floor(mine.score);
    const [pot] = await redis([['GET', potKey(day ?? dailyDay(now))]]);
    return { status: 200, ok: true, rows, mine, pot: Number(pot ?? 0) };
  }
  return { status: 200, ok: true, rows, mine };
}

// Redis over Upstash's REST API. The Vercel integration names the variables after the prefix chosen when connecting
// (KV_REST_API_URL/TOKEN, STORAGE_KV_REST_API_URL/TOKEN, ...) or UPSTASH_REDIS_REST_URL/TOKEN: any of them works.
export function findRedisEnv(env) {
  const names = Object.keys(env).sort((a, b) => a.length - b.length);
  for (const [urlEnd, tokenEnd] of [['KV_REST_API_URL', 'KV_REST_API_TOKEN'], ['REDIS_REST_URL', 'REDIS_REST_TOKEN']]) {
    for (const u of names.filter((n) => n.endsWith(urlEnd) && env[n])) {
      const token = env[u.slice(0, -urlEnd.length) + tokenEnd];
      if (token) return { url: env[u], token };
    }
  }
  return null;
}

export function redisFromEnv(env = process.env, fetchFn = fetch) {
  const { url, token } = findRedisEnv(env) ?? {};
  if (!url || !token) return null;
  return async (cmds) => {
    const res = await fetchFn(`${url}/pipeline`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(cmds) });
    if (!res.ok) throw new Error(`redis ${res.status}`);
    return (await res.json()).map((r) => { if (r.error) throw new Error(r.error); return r.result; });
  };
}

// Sends a result as JSON, never cached (the ranking changes all the time).
export function reply(res, out) {
  res.setHeader('Cache-Control', 'no-store');
  res.status(out.status ?? 200).json(out);
}

// The pot of a day that is over goes to the 1st of that day's board, once. Returns the coins for the asking player.
export async function claimPot(body, redis, now = new Date()) {
  const user = await sessionUser(body?.token, redis);
  if (!user) return { status: 401, ok: false, coins: 0 };
  const day = String(body?.day ?? '');
  if (!DAY.test(day) || day >= dailyDay(now)) return { status: 200, ok: true, coins: 0 };
  const [top] = await redis([['ZREVRANGE', dailyKey(day), '0', '0']]);
  if (!top || top[0] !== user.id) return { status: 200, ok: true, coins: 0 };
  const [first] = await redis([['SET', `rank:s${SEASON}:potpaid:${day}`, user.id, 'NX', 'EX', String(60 * 60 * 24 * 8)]]);
  if (first === null) return { status: 200, ok: true, coins: 0 };
  const [pot] = await redis([['GET', potKey(day)]]);
  return { status: 200, ok: true, coins: Number(pot ?? 0) };
}
