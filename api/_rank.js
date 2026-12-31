// Ranking rules shared by the two serverless functions (api/score.js and api/top.js). Files starting with "_" are
// not exposed as functions by Vercel. Scores live in Redis sorted sets, one per board; names in one hash.
import { weekKey } from '../src/week.js';
import { cleanName } from '../src/ranking.js';
import { WEEK_PRIZE, SEASON, DAILY, HIDDEN_ACCOUNTS, OFF_RANKING } from '../src/config.js';
import { dailyDay, dailyFor, dailyPot } from '../src/progress.js';
import { champStandings, weekOf, weekDays, champPrize } from '../src/champ.js';
import { sessionUser } from './_account.js';
import { notify } from './_push.js';

// Phone notifications (see _push.js): money with the point as thousands separator.
const coinsText = (n) => Number(n).toLocaleString('pt-BR');

// Board id -> which field of a submitted score it ranks.
export const BOARDS = { level: 'level', week: 'weekWins', missions: 'missions', stars: 'stars', coins: 'coins', merit: 'merit' };
const TOP = 50;
const SUBMIT_EVERY_S = 5;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const LIMITS = { level: 9999, missions: 1e5, coins: 1e8, weekWins: 5000, merit: 1e4, medals: 50, passes: 500 };
// The general board only rises as fast as operations can be played: the shortest road takes about 31 s, so at most one
// operation per `opSeconds` since the last score, plus `slack`. Offline play is fine (the time passed too); an operation
// typed in the console is cut down to what fits. The first score of an account is taken as it is.
export const PACE = { opSeconds: 30, slack: 3 };

// One set of boards per season (see SEASON in config.js).
const keyOf = (board, now) => (board === 'week' ? `rank:s${SEASON}:week:${weekKey(now)}` : `rank:s${SEASON}:${board}`);
// Daily challenge board and pot: one per day (YYYY-MM-DD, Brasília date, see dailyDay), kept for a few days.
const dailyKey = (day) => `rank:s${SEASON}:daily:${day}`;
// Who lost the top of a day's daily board and was not told yet: account id -> when (see lostLead).
const lostKey = (day) => `rank:s${SEASON}:lost:${day}`;
// Each player's record points of the day's best try ({ soldiers, kills } at 25, 50, 75% and at the boss).
const splitsKey = (day) => `rank:s${SEASON}:dsplits:${day}`;
const cleanSplits = (sp) => (Array.isArray(sp) && sp.length === 4 && sp.every((x) => x === null || (Number.isInteger(x?.soldiers) && Number.isInteger(x?.kills) && x.soldiers >= 0 && x.soldiers <= 5000 && x.kills >= 0 && x.kills <= 5000))
  ? sp.map((x) => x && { soldiers: x.soldiers, kills: x.kills }) : null);
// The owner's two accounts are held at `max` points on the daily board up to that day (included), so the others get ahead
// (he asked, 2026-12-22). It is done here because the game sends the day's best again with every score.
// Ended early on 2026-12-23 (the owner asked): 22/12 was the last capped day.
export const DAILY_CAP = Object.freeze({ until: '2026-12-22', max: 1000, ids: ['f7b99ee6-08a8-4d91-bf3f-a82a6dca1487', '56bde8d0-c3d0-47a1-a962-8f5c4bfbba5a'] });
export const dailyScoreFor = (id, day, score) => (day <= DAILY_CAP.until && DAILY_CAP.ids.includes(id) ? Math.min(score, DAILY_CAP.max) : score);
// Accounts on the weekly board but out of its prize. Empty: the owner's own accounts compete too (he asked, 2026-12-22).
export const WEEK_SKIP = Object.freeze([]);
// Who lost the top of the weekly prize and was not told yet: account id -> when.
const weekLostKey = (week) => `rank:s${SEASON}:weeklost:${week}`;
// The first one on the weekly board who can take its prize ([id, wins]), from a ZREVRANGE ... WITHSCORES.
const weekLeader = (flat) => { for (let i = 0; i + 1 < (flat ?? []).length; i += 2) if (!WEEK_SKIP.includes(flat[i])) return [flat[i], Number(flat[i + 1])]; return null; };
const weekPaidKey = (monday) => `rank:s${SEASON}:weekprize:settled:${monday}`;
const potKey = (day) => `rank:s${SEASON}:pot:${day}`;
// How long a day's board and pot are kept (the champions' history reads them), in seconds.
const KEEP_S = 60 * 60 * 24 * 40;
// A day that is over gets settled once (its champion, points and pot); prizes wait for their winner in a hash per account.
const settledKey = (day) => `rank:s${SEASON}:settled:${day}`;
const prizeKey = (id) => `prize:s${SEASON}:${id}`;
const SETTLE_BACK = 7;
// How many daily titles each player has won (a permanent badge on the boards).
const TITLES = `rank:s${SEASON}:titles`;
// A week of the championship (its Monday) that is over gets settled once: the top three get their prize.
const champSettledKey = (monday) => `rank:s${SEASON}:champ:settled:${monday}`;
const shiftDay = (day, k) => new Date(Date.parse(`${day}T12:00:00Z`) + k * 86400000).toISOString().slice(0, 10);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
// The uniforms a player can be wearing (their portrait on the campaign map): anything else counts as the plain one.
const WORN = ['blue', 'camo', 'desert', 'black', 'red', 'gold', 'arctic', 'emperor', 'phoenix', 'bolt'];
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
  if (!Number.isInteger(s.stars) || s.stars < 0 || !whole(s.weekWins, LIMITS.weekWins)) return null;
  // More stars than the operation allows are cut down rather than refused: a save the owner set back to an earlier
  // operation keeps its stars, and refusing them lost every score of that account, its daily challenge included.
  const stars = Math.min(s.stars, 3 * s.level);
  // Merit and the golden name came later: a score without them counts as none.
  const merit = s.merit ?? 0;
  if (!whole(merit, LIMITS.merit)) return null;
  // Achievements (medals) came later still: none when missing.
  const medals = s.medals ?? 0;
  if (!whole(medals, LIMITS.medals)) return null;
  // Season passes finished (the badge beside the name); 0 when missing.
  const passes = s.passes ?? 0;
  if (!whole(passes, LIMITS.passes)) return null;
  return { id: user.id, name, level: s.level, stars, missions: s.missions, coins: s.coins, weekWins: s.week === weekKey(now) ? s.weekWins : 0, merit, gold: s.gold === true, medals, passes, skin: WORN.includes(s.skin) ? s.skin : s.gold === true ? 'gold' : 'blue' };
}

// Only a signed-in player (body.token) can send a score, and only for their own account.
export async function submitScore(body, redis, now = new Date()) {
  const user = await sessionUser(body?.token, redis);
  if (!user) return { status: 401, ok: false, error: 'Entre na sua conta para aparecer no ranking.' };
  const s = checkScore(body, now, user);
  if (!s) return { status: 400, ok: false, error: 'pontuação inválida' };
  // The owner's test account is on no board and in no log (HIDDEN_ACCOUNTS).
  if (HIDDEN_ACCOUNTS.includes(s.id)) return { status: 200, ok: true };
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
  const cmds = [['HSET', 'rank:names', s.id, s.name], ['HSET', BADGES, s.id, `${s.merit}|${s.gold ? 1 : 0}|${s.medals ?? 0}|${s.passes ?? 0}|${s.skin ?? (s.gold ? 'gold' : 'blue')}`]];
  // Who this score knocks off a top spot gets a phone notification (after the scores are saved).
  const notices = [];
  // An account off the rankings (OFF_RANKING) only gets its player log below.
  const off = OFF_RANKING.includes(s.id);
  if (off) cmds.length = 0;
  if (!off) for (const [board, field] of Object.entries(BOARDS)) cmds.push(['ZADD', keyOf(board, now), 'GT', String(s[field]), s.id]);
  // The general board (highest operation): everyone this score passes is told (the owner asked, 2026-12-25).
  const [gen] = off ? [null] : await redis([['ZREVRANGE', keyOf('level', now), '0', '-1', 'WITHSCORES']]);
  if (gen?.length) {
    // Only someone already on the board passes anyone (a first score comes from nowhere, often after offline play).
    let old = null;
    for (let i = 0; i < gen.length; i += 2) if (gen[i] === s.id) old = Number(gen[i + 1]);
    for (let i = 0; i < gen.length; i += 2) {
      const v = Number(gen[i + 1]);
      if (old !== null && gen[i] !== s.id && v >= old && v < s.level) {
        notices.push([gen[i], { tag: 'rank', title: 'PASSARAM VOCÊ NO RANKING!', body: `${s.name} chegou à Operação ${s.level} e passou você no ranking geral. Jogue para voltar à frente.` }]);
      }
    }
  }
  cmds.push(['EXPIRE', keyOf('week', now), String(60 * 60 * 24 * 21)]);
  // The weekly prize: whoever this score passes at its top is told (see lostLead).
  if (!off && !WEEK_SKIP.includes(s.id) && s.weekWins > 0) {
    const [flat] = await redis([['ZREVRANGE', keyOf('week', now), '0', '19', 'WITHSCORES']]);
    const lead = weekLeader(flat), wk = weekKey(now);
    if (lead && lead[0] !== s.id && s.weekWins > lead[1]) {
      cmds.push(['HSET', weekLostKey(wk), lead[0], String(now.getTime())], ['HDEL', weekLostKey(wk), s.id], ['EXPIRE', weekLostKey(wk), String(60 * 60 * 24 * 9)]);
      notices.push([lead[0], { tag: 'weeklead', title: 'VOCÊ PERDEU A LIDERANÇA!', body: `${s.name} passou você no prêmio semanal de operações. Vença mais operações para voltar ao 1º.` }]);
    }
  }
  // Daily challenge: the best soldiers of today's challenge (a day that is over no longer counts: its pot is settled).
  const today = dailyDay(now), d = body?.daily;
  if (!off && d && d.day === today && Number.isInteger(d.score) && d.score >= 0 && d.score <= DAILY.maxScore) {
    // Ties: whoever got there first that day stays ahead (a fraction that shrinks through the day; shown as whole soldiers).
    const early = 0.999 * (1 - (((now.getTime() - 3 * 3600_000) % 86400000) + 86400000) % 86400000 / 86400000);
    const mine = dailyScoreFor(s.id, d.day, d.score) + early;
    const [front] = await redis([['ZREVRANGE', dailyKey(d.day), '0', '0', 'WITHSCORES']]);
    if (front?.length && front[0] !== s.id && mine > Number(front[1])) {
      cmds.push(['HSET', lostKey(d.day), front[0], String(now.getTime())], ['HDEL', lostKey(d.day), s.id], ['EXPIRE', lostKey(d.day), String(60 * 60 * 48)]);
      notices.push([front[0], { tag: 'lead', title: 'VOCÊ PERDEU A LIDERANÇA!', body: `${s.name} passou você no desafio de hoje. Jogue de novo para voltar ao 1º.` }]);
    }
    cmds.push(['ZADD', dailyKey(d.day), 'GT', String(mine), s.id], ['EXPIRE', dailyKey(d.day), String(KEEP_S)]);
    // The record points of this player's best try (see splitAt): the others compare their tries with the leader's.
    const sp = cleanSplits(d.splits);
    if (sp) cmds.push(['HSET', splitsKey(d.day), s.id, JSON.stringify(sp)], ['EXPIRE', splitsKey(d.day), String(60 * 60 * 48)]);
  }
  // Player log for the owner (tools/player-log.mjs): per Brasília day and account, when it first and last sent a
  // score, the operation then and now, and the run count then and now (`played`, the total of runs in the save).
  const played = Number.isInteger(body?.played) && body.played >= 0 ? body.played : null;
  // Time in runs (`seconds`, the save's total); the run that sent the first score of the day counts as an average one.
  const seconds = Number.isInteger(body?.seconds) && body.seconds >= 0 ? body.seconds : null;
  const firstSecs = seconds === null ? null : Math.max(0, seconds - (played ? Math.round(seconds / played) : 0));
  // A phone with an older save never lowers the day's totals (it used to make a day's run count drop).
  const top = (old, now) => (now === null ? old ?? null : old == null ? now : Math.max(old, now));
  const logKey = `log:s${SEASON}:${today}`;
  const [oldLog] = await redis([['HGET', logKey, s.id]]);
  let log = null;
  try { log = oldLog ? JSON.parse(oldLog) : null; } catch { log = null; }
  const t = now.getTime();
  log = log ? { ...log, last: t, from: log.from ?? s.level, to: s.level, runs0: log.runs0 ?? (played === null ? null : Math.max(0, played - 1)), runs1: top(log.runs1, played),
    secs0: log.secs0 ?? firstSecs, secs1: top(log.secs1, seconds) }
    : { first: t, last: t, from: s.level, to: s.level, runs0: played === null ? null : Math.max(0, played - 1), runs1: played, secs0: firstSecs, secs1: seconds };
  cmds.push(['HSET', logKey, s.id, JSON.stringify(log)], ['EXPIRE', logKey, String(60 * 60 * 24 * 90)]);
  await redis(cmds);
  await Promise.all(notices.map(([id, msg]) => notify(redis, id, msg)));
  // Older games send a daily win along with the score (newer ones use addDailyWin, which answers whether it counted).
  const w = body?.dailyWin;
  if (w && !off) await potAdd(s.id, w, redis, now);
  return { status: 200, ok: true };
}

// Adds a daily win's pot share to today's pot (computed here from the day's operation), at most one every potEvery s
// per player. Returns what was added (0 when too soon or the day is over) and the pot after it.
async function potAdd(id, w, redis, now) {
  const today = dailyDay(now);
  if (!w || w.day !== today || !Number.isInteger(w.stars) || w.stars < 1 || w.stars > 3) return { added: 0, closed: w?.day !== today };
  const [free] = await redis([['SET', `rank:s${SEASON}:potwait:${id}`, '1', 'NX', 'EX', String(DAILY.potEvery)]]);
  if (free === null) return { added: 0 };
  const share = dailyPot(dailyFor(today).op, w.stars);
  const [pot] = await redis([['INCRBY', potKey(today), String(share)], ['EXPIRE', potKey(today), String(KEEP_S)]]);
  return { added: share, pot: Number(pot) };
}

// A daily challenge win, sent on its own as soon as it happens: the game shows the pot share only once this says so.
export async function addDailyWin(body, redis, now = new Date()) {
  const user = await sessionUser(body?.token, redis);
  if (!user) return { status: 401, ok: false };
  const r = OFF_RANKING.includes(user.id) ? { added: 0 } : await potAdd(user.id, { day: String(body?.day ?? ''), stars: body?.stars }, redis, now);
  if (r.pot === undefined) { const [pot] = await redis([['GET', potKey(dailyDay(now))]]); r.pot = Number(pot ?? 0); }
  return { status: 200, ok: true, added: r.added, pot: r.pot, ...(r.closed && { closed: true }) };
}

// Settles the days that are over (the last SETTLE_BACK of them), each once: the 1st of the day's board gets the day's
// pot as a prize waiting in their account. Runs on any player's request, so it needs nobody online at midnight; a
// day's board takes no more results once it is over, so whoever settles it gets the same answer. The prize goes in
// before the day is marked settled, and by its id, so a request cut off halfway can only redo it, never pay twice.
// A pot already paid the old way (claimPot before the prizes, `potpaid`) is not paid again.
export async function settleDays(redis, now = new Date()) {
  const days = [];
  for (let k = 1; k <= SETTLE_BACK; k++) days.push(dailyDay(new Date(now.getTime() - k * 86400000)));
  const done = await redis(days.map((d) => ['GET', settledKey(d)]));
  for (const [i, day] of days.entries()) {
    if (done[i] !== null && done[i] !== undefined) continue;
    const [top, pot, paid, players] = await redis([['ZREVRANGE', dailyKey(day), '0', '0', 'WITHSCORES'], ['GET', potKey(day)],
      ['GET', `rank:s${SEASON}:potpaid:${day}`], ['ZCARD', dailyKey(day)]]);
    const champion = top?.[0] ?? null, coins = Number(pot ?? 0);
    const [[name], [badge]] = champion ? await redis([['HMGET', 'rank:names', champion], ['HMGET', BADGES, champion]]) : [[null], [null]];
    const [merit, gold, medals] = String(badge ?? '0|0|0').split('|');
    const d = dailyFor(day);
    const record = { day, champion, name: name ?? null, merit: Number(merit) || 0, gold: gold === '1', medals: Number(medals) || 0,
      score: top?.[1] === undefined ? 0 : Math.floor(Number(top[1])), pot: coins, players: Number(players ?? 0), op: d.op, theme: d.theme ?? null, boss: d.boss ?? null };
    // Only the request that settles the day pays it and counts the title (SET NX), however many come at once.
    const [claimed] = await redis([['SET', settledKey(day), JSON.stringify(record), 'NX', 'EX', String(KEEP_S)]]);
    if (claimed !== 'OK' || !champion) continue;
    const cmds = [['HINCRBY', TITLES, champion, '1']];
    if (coins > 0 && !paid) cmds.push(['HSETNX', prizeKey(champion), `pot:${day}`, JSON.stringify({ kind: 'pot', day, coins })]);
    await redis(cmds);
    if (coins > 0 && !paid) await notify(redis, champion, { tag: 'prize', title: 'VOCÊ LEVOU O POTE!', body: `Você terminou em 1º no desafio do dia: ${coinsText(coins)} moedas esperando por você. Abra o jogo para pegar.` });
  }
  await settleWeeks(redis, now);
}

// The championship of the week starting on `monday`, up to `upTo` (a day of it): rows best first.
async function champOf(monday, upTo, redis) {
  const days = weekDays(monday).filter((d) => d <= upTo);
  const flats = await redis(days.map((d) => ['ZREVRANGE', dailyKey(d), '0', '-1', 'WITHSCORES']));
  return champStandings(days.map((day, i) => {
    const flat = flats[i] ?? [], board = [];
    // Accounts off the rankings (OFF_RANKING) do not count, even on days before they were taken off.
    for (let j = 0; j + 1 < flat.length; j += 2) if (!OFF_RANKING.includes(flat[j])) board.push({ id: flat[j], score: Number(flat[j + 1]) });
    return { day, board };
  }));
}
// Weeks that are over (the last two) get settled once: the top three get their prize, waiting like the pots.
async function settleWeeks(redis, now) {
  const thisWeek = weekOf(dailyDay(now));
  for (const monday of [shiftDay(thisWeek, -7), shiftDay(thisWeek, -14)]) {
    const [done] = await redis([['GET', champSettledKey(monday)]]);
    if (done) continue;
    const rows = await champOf(monday, shiftDay(monday, 6), redis);
    const top = rows.slice(0, CHAMP_PAID);
    const record = top.map((r, i) => ({ id: r.id, place: r.place, total: r.total, coins: champPrize(i) }));
    const [claimed] = await redis([['SET', champSettledKey(monday), JSON.stringify(record), 'NX', 'EX', String(KEEP_S)]]);
    if (claimed !== 'OK') continue;
    const cmds = record.filter((r) => r.coins > 0).map((r) => ['HSETNX', prizeKey(r.id), `champ:${monday}`, JSON.stringify({ kind: 'champ', week: monday, place: r.place, coins: r.coins })]);
    if (cmds.length) await redis(cmds);
    await Promise.all(record.filter((r) => r.coins > 0).map((r) => notify(redis, r.id, { tag: 'prize', title: 'PRÊMIO DO CAMPEONATO!', body: `Você terminou o campeonato da semana em ${r.place}º lugar: ${coinsText(r.coins)} moedas esperando por você. Abra o jogo para pegar.` })));
  }
  await settleWeekBoards(redis, thisWeek);
}
// The weekly board of a week that is over: its top three (the owner's accounts left out) get WEEK_PRIZE, once.
async function settleWeekBoards(redis, thisWeek) {
  for (const monday of [shiftDay(thisWeek, -7), shiftDay(thisWeek, -14)]) {
    if (monday < WEEK_PRIZE.from) continue;
    const [done] = await redis([['GET', weekPaidKey(monday)]]);
    if (done) continue;
    const [flat] = await redis([['ZREVRANGE', `rank:s${SEASON}:week:${weekKey(new Date(`${monday}T12:00:00Z`))}`, '0', '19', 'WITHSCORES']]);
    const top = [];
    for (let i = 0; i + 1 < (flat ?? []).length && top.length < WEEK_PRIZE.prizes.length; i += 2) {
      if (!WEEK_SKIP.includes(flat[i]) && Number(flat[i + 1]) > 0) top.push({ id: flat[i], place: top.length + 1, wins: Number(flat[i + 1]), coins: WEEK_PRIZE.prizes[top.length] });
    }
    const [claimed] = await redis([['SET', weekPaidKey(monday), JSON.stringify(top), 'NX', 'EX', String(KEEP_S)]]);
    if (claimed !== 'OK' || !top.length) continue;
    await redis(top.map((r) => ['HSETNX', prizeKey(r.id), `week:${monday}`, JSON.stringify({ kind: 'week', week: monday, place: r.place, coins: r.coins })]));
    await Promise.all(top.map((r) => notify(redis, r.id, { tag: 'prize', title: 'PRÊMIO DA SEMANA!', body: `Você terminou a semana em ${r.place}º lugar nas operações: ${coinsText(r.coins)} moedas esperando por você. Abra o jogo para pegar.` })));
  }
}
const CHAMP_PAID = 3;

// Names and badges of some players: [{ name, merit, gold, medals, titles }].
async function people(ids, redis) {
  if (!ids.length) return [];
  const [names, badges, titles] = await redis([['HMGET', 'rank:names', ...ids], ['HMGET', BADGES, ...ids], ['HMGET', TITLES, ...ids]]);
  return ids.map((id, i) => {
    const [merit, gold, medals, passes, skin] = String(badges[i] ?? '0|0|0|0').split('|');
    return { name: names[i] ?? '???', merit: Number(merit) || 0, gold: gold === '1', medals: Number(medals) || 0, titles: Number(titles[i] ?? 0), passes: Number(passes) || 0, skin: WORN.includes(skin) ? skin : gold === '1' ? 'gold' : 'blue' };
  });
}
// Yesterday's champion (the emperor of today), or null.
// From the challenge of this day on, its champion wears the Phoenix the next day; the Emperor goes to the week's winner
// of the most operations, for all the next week (the owner asked, 2026-12-22).
export const PHOENIX_FROM = '2026-12-23';
// The skin yesterday's champion wears today.
const championSkin = (now) => (dailyDay(new Date(now.getTime() - 86400000)) >= PHOENIX_FROM ? 'phoenix' : 'emperor');
// Last week's winner of the most operations (the weekly prize's 1st), or null.
async function weekCrownOf(redis, now) {
  const [rec] = await redis([['GET', weekPaidKey(shiftDay(weekOf(dailyDay(now)), -7))]]);
  try { return rec ? JSON.parse(rec)[0]?.id ?? null : null; } catch { return null; }
}
// The week's champion of the daily challenge (1st of last week's championship): wears the Tempestade this week.
// If that is also the week's winner of the operations (who wears the Emperor), it goes to the 2nd (the owner asked).
// It counts from the championship of the week of 2026-12-21 on (STORM_FROM): the ones before gave no uniform.
const STORM_FROM = '2026-12-21';
async function weekStormOf(redis, now) {
  const last = shiftDay(weekOf(dailyDay(now)), -7);
  if (last < STORM_FROM) return null;
  const [rec] = await redis([['GET', champSettledKey(last)]]);
  let rows = [];
  try { rows = rec ? JSON.parse(rec) : []; } catch { return null; }
  const crown = await weekCrownOf(redis, now);
  return rows.find((r) => r.id && r.id !== crown)?.id ?? null;
}
// The frame on each name (crown, Phoenix flame, Tempestade bolt), the same in every tab. The name follows the uniform
// worn: with the week's Emperor or Tempestade, the daily Phoenix waits (the owner asked).
async function framesOf(redis, now) {
  const emperor = await emperorOf(redis, now);
  const phoenix = championSkin(now) === 'phoenix', weekly = await weekCrownOf(redis, now), stormy = await weekStormOf(redis, now);
  return (id) => ({ crown: (id === emperor && !phoenix) || id === weekly,
    phoenix: id === emperor && phoenix && id !== weekly && id !== stormy, storm: id === stormy && id !== weekly });
}
async function emperorOf(redis, now) {
  const [rec] = await redis([['GET', settledKey(dailyDay(new Date(now.getTime() - 86400000)))]]);
  try { return rec ? JSON.parse(rec).champion ?? null : null; } catch { return null; }
}

// The last seven days that are over: champion (with badges), points, pot, operation, scene and boss, and the asking
// player's own place and points that day.
export async function dailyHistory(body, redis, now = new Date()) {
  const user = await sessionUser(body?.token, redis);
  await settleDays(redis, now);
  const days = [];
  for (let k = 1; k <= 7; k++) days.push(dailyDay(new Date(now.getTime() - k * 86400000)));
  const recs = await redis(days.map((d) => ['GET', settledKey(d)]));
  const mine = user ? await redis(days.flatMap((d) => [['ZREVRANK', dailyKey(d), user.id], ['ZSCORE', dailyKey(d), user.id]])) : [];
  const parsed = recs.map((r) => { try { return r ? JSON.parse(r) : null; } catch { return null; } });
  const champs = parsed.map((r) => r?.champion).filter(Boolean);
  const titleOf = champs.length ? Object.fromEntries((await redis([['HMGET', TITLES, ...champs]]))[0].map((t, i) => [champs[i], Number(t ?? 0)])) : {};
  return { status: 200, ok: true, days: days.map((day, i) => {
    const r = parsed[i] ?? { day, champion: null, score: 0, pot: 0, players: 0, ...(({ op, theme, boss }) => ({ op, theme: theme ?? null, boss: boss ?? null }))(dailyFor(day)) };
    const rank = mine[i * 2], score = mine[i * 2 + 1];
    const { champion, ...shown } = r;
    return { ...shown, name: r.name ?? null, titles: champion ? titleOf[champion] ?? 0 : 0,
      mine: rank !== null && rank !== undefined && user ? { rank: Number(rank) + 1, score: Math.floor(Number(score)) } : null };
  }) };
}

// The championship of this week so far (today's place counts as it stands), with the asking player's own row, the
// time left, what the top three get and last week's top three.
export async function readChamp(body, redis, now = new Date()) {
  const user = await sessionUser(body?.token, redis);
  await settleDays(redis, now);
  const today = dailyDay(now), monday = weekOf(today);
  const rows = await champOf(monday, today, redis);
  const shown = rows.slice(0, TOP);
  const meIdx = user ? rows.findIndex((r) => r.id === user.id) : -1;
  const ids = [...shown.map((r) => r.id), ...(meIdx >= TOP ? [user.id] : [])];
  const who = await people(ids, redis);
  const frame = await framesOf(redis, now);
  const dress = (r, i) => ({ ...who[i], ...frame(r.id), place: r.place, total: r.total, firsts: r.firsts, me: r.id === user?.id,
    days: r.days.map((d) => ({ ...d, ...(d.day === today && { today: true }) })) });
  const out = shown.map(dress);
  const mine = meIdx < 0 ? null : meIdx < TOP ? out[meIdx] : dress(rows[meIdx], ids.length - 1);
  const [last] = await redis([['GET', champSettledKey(shiftDay(monday, -7))]]);
  let lastTop = [];
  try { lastTop = last ? JSON.parse(last) : []; } catch { lastTop = []; }
  const lastWho = await people(lastTop.map((r) => r.id), redis);
  const endsIn = Date.parse(`${shiftDay(monday, 7)}T03:00:00Z`) - now.getTime();
  return { status: 200, ok: true, week: monday, rows: out, mine, endsIn,
    prizes: [0, 1, 2].map((i) => champPrize(i)),
    last: lastTop.map((r, i) => ({ ...lastWho[i], place: r.place, total: r.total })) };
}

// The prizes waiting for the asking player ([{ id, kind, day, coins }]). They stay until the game says it got them.
export async function listPrizes(body, redis, now = new Date()) {
  const user = await sessionUser(body?.token, redis);
  if (!user) return { status: 401, ok: false, prizes: [] };
  await settleDays(redis, now);
  const [flat] = await redis([['HGETALL', prizeKey(user.id)]]);
  const prizes = [];
  for (let i = 0; i + 1 < (flat ?? []).length; i += 2) {
    try { prizes.push({ id: flat[i], ...JSON.parse(flat[i + 1]) }); } catch { /* skip a broken one */ }
  }
  const [emperor, [titles]] = [await emperorOf(redis, now), await redis([['HGET', TITLES, user.id]])];
  const monday = weekOf(dailyDay(now)), weekCrown = (await weekCrownOf(redis, now)) === user.id ? { from: monday, until: shiftDay(monday, 6) } : null;
  const weekStorm = (await weekStormOf(redis, now)) === user.id ? { from: monday, until: shiftDay(monday, 6) } : null;
  return { status: 200, ok: true, prizes: prizes.sort((a, b) => (a.id < b.id ? -1 : 1)), emperor: emperor === user.id ? dailyDay(now) : null, emperorSkin: championSkin(now), weekCrown, weekStorm, titles: Number(titles ?? 0) };
}

// The game got these prizes (and its save with them is in the cloud): they stop waiting.
export async function ackPrizes(body, redis) {
  const user = await sessionUser(body?.token, redis);
  if (!user) return { status: 401, ok: false };
  const ids = (Array.isArray(body?.ids) ? body.ids : []).filter((x) => typeof x === 'string' && x.length <= 64).slice(0, 50);
  if (ids.length) await redis([['HDEL', prizeKey(user.id), ...ids]]);
  return { status: 200, ok: true };
}

// The player log of a day (YYYY-MM-DD, Brasília): [{ id, name, first, last, from, to, runs, seconds }], latest first.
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
    runs: r.runs0 == null || r.runs1 == null ? null : r.runs1 - r.runs0,
    seconds: r.secs0 == null || r.secs1 == null ? null : Math.max(0, r.secs1 - r.secs0) })).sort((a, b) => b.last - a.last);
}

// Where the asking player stands on a day's daily board: place, points, the one just above, the leader, how many
// played, the pot and the time left in that (Brasília) day. Asked once after each daily result, never per frame.
// Whether the asking player lost the top of today's daily challenge and was not told yet: { lost } with who is in front now,
// or null. `seen`: the `at` of the notice the player just saw, which is then over (on every device).
export async function lostLead(body, redis, now = new Date()) {
  const user = await sessionUser(body?.token, redis);
  if (!user) return { status: 401, ok: false, lost: null };
  const day = dailyDay(now), [at] = await redis([['HGET', lostKey(day), user.id]]);
  let lost = null;
  if (at) {
    const st = Number(body?.seen) === Number(at) ? null : await dailyStanding({ token: body.token, day }, redis, now);
    if (!st || !(st.rank > 1) || !st.leader) await redis([['HDEL', lostKey(day), user.id]]);
    else lost = { at: Number(at), day, leader: st.leader.name, score: st.leader.score, mine: st.score, rank: st.rank, pot: st.pot, endsIn: st.endsIn };
  }
  return { status: 200, ok: true, lost, weekLost: await weekLostOf(user, body, redis, now) };
}
// The weekly prize's top, lost: { at, week, leader, wins, mine, place (among those in the prize), prize, endsIn }, or null.
async function weekLostOf(user, body, redis, now) {
  const wk = weekKey(now), [at] = await redis([['HGET', weekLostKey(wk), user.id]]);
  if (!at) return null;
  const [flat] = Number(body?.seenWeek) === Number(at) ? [null] : await redis([['ZREVRANGE', keyOf('week', now), '0', '49', 'WITHSCORES']]);
  const lead = weekLeader(flat), ids = [];
  for (let i = 0; i + 1 < (flat ?? []).length; i += 2) if (!WEEK_SKIP.includes(flat[i])) ids.push([flat[i], Number(flat[i + 1])]);
  const place = ids.findIndex(([id]) => id === user.id) + 1;
  if (!lead || lead[0] === user.id || !place) { await redis([['HDEL', weekLostKey(wk), user.id]]); return null; }
  const [names] = await redis([['HMGET', 'rank:names', lead[0]]]);
  return { at: Number(at), week: wk, leader: names?.[0] ?? '???', wins: lead[1], mine: ids[place - 1][1], place, prize: WEEK_PRIZE.prizes[0], endsIn: weekEndsIn(now) };
}
// Time left until the week closes: Monday 00:00 in Brasília.
function weekEndsIn(now) {
  const t = now.getTime() - 3 * 3600_000, day = new Date(t).getUTCDay();
  return ((7 - day) % 7) * 86400000 + (86400000 - (((t % 86400000) + 86400000) % 86400000));
}
export async function dailyStanding(body, redis, now = new Date()) {
  const user = await sessionUser(body?.token, redis);
  if (!user) return { status: 401, ok: false, error: 'Entre na sua conta.' };
  const day = DAY.test(String(body?.day)) ? body.day : dailyDay(now);
  const key = dailyKey(day);
  const [rank, score, players, top, pot] = await redis([['ZREVRANK', key, user.id], ['ZSCORE', key, user.id], ['ZCARD', key],
    ['ZREVRANGE', key, '0', '0', 'WITHSCORES'], ['GET', potKey(day)]]);
  const left = 86400000 - ((((now.getTime() - 3 * 3600_000) % 86400000) + 86400000) % 86400000);
  const out = { status: 200, ok: true, day, rank: null, score: 0, players: Number(players ?? 0), above: null, leader: null, pot: Number(pot ?? 0),
    endsIn: day === dailyDay(now) ? left : 0 };
  const ids = [];
  if (top?.length) ids.push(top[0]);
  let aboveFlat = null;
  if (rank !== null && rank !== undefined) {
    out.rank = Number(rank) + 1;
    out.score = Math.floor(Number(score));
    if (out.rank > 1) [aboveFlat] = await redis([['ZREVRANGE', key, String(out.rank - 2), String(out.rank - 2), 'WITHSCORES']]);
    if (aboveFlat?.length) ids.push(aboveFlat[0]);
  }
  if (!ids.length) return out;
  const [names] = await redis([['HMGET', 'rank:names', ...ids]]);
  const [lead] = await redis([['HGET', splitsKey(day), top[0]]]);
  let splits = null;
  try { splits = cleanSplits(JSON.parse(lead ?? 'null')); } catch { splits = null; }
  out.leader = { name: names[0] ?? '???', score: Math.floor(Number(top[1])), splits, me: top[0] === user.id };
  if (aboveFlat?.length) out.above = { name: names[1] ?? '???', score: Math.floor(Number(aboveFlat[1])) };
  return out;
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
  const who = await people(ids, redis);
  const frame = await framesOf(redis, now);
  const rows = ids.map((id, i) => ({ rank: i + 1, ...who[i], score: scores[i], me: id === asker, ...frame(id) }));
  const mine = asker && rank !== null && rank !== undefined ? { rank: Number(rank) + 1, score: Number(score) } : null;
  if (board === 'daily') {
    for (const r of rows) r.score = Math.floor(r.score);
    if (mine) mine.score = Math.floor(mine.score);
    const [pot] = await redis([['GET', potKey(day ?? dailyDay(now))]]);
    return { status: 200, ok: true, rows, mine, pot: Number(pot ?? 0) };
  }
  if (board === 'week') {
    for (const [i, r] of rows.entries()) r.noPrize = WEEK_SKIP.includes(ids[i]);
    // When it closes and last week's prize podium (that week is settled here if nobody asked for prizes yet).
    const thisWeek = weekOf(dailyDay(now));
    await settleWeekBoards(redis, thisWeek);
    const [rec] = await redis([['GET', weekPaidKey(shiftDay(thisWeek, -7))]]);
    let last = [];
    try { last = rec ? JSON.parse(rec) : []; } catch { last = []; }
    const names = last.length ? (await redis([['HMGET', 'rank:names', ...last.map((r) => r.id)]]))[0] : [];
    return { status: 200, ok: true, rows, mine, prizes: WEEK_PRIZE.prizes, endsIn: weekEndsIn(now), last: last.map((r, i) => ({ place: r.place, name: names[i] ?? '???', wins: r.wins })) };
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

// Older games ask for yesterday's pot here: the pot now waits as a prize (listPrizes), so this pays nothing itself.
export async function claimPot(body, redis, now = new Date()) {
  const user = await sessionUser(body?.token, redis);
  if (!user) return { status: 401, ok: false, coins: 0 };
  await settleDays(redis, now);
  return { status: 200, ok: true, coins: 0 };
}

// Reminder at 21h in Brasília (a Vercel cron calls /api/remind every day; the owner asked on 2026-12-28): whoever has a
// notification on, has unlocked the daily challenge and is not its leader gets one message, once a day.
export const REMIND = Object.freeze({ hour: 21, closesAt: 24 });
export async function remindDaily(redis, now = new Date()) {
  const hour = new Date(now.getTime() - 3 * 3600000).getUTCHours();
  if (hour < REMIND.hour) return { status: 200, ok: true, sent: 0, early: true };
  const day = dailyDay(now);
  const [first] = await redis([['SET', `remind:s${SEASON}:${day}`, '1', 'NX', 'EX', String(2 * 86400)]]);
  if (first !== 'OK') return { status: 200, ok: true, sent: 0, done: true };
  const [flat, pot] = await redis([['HGETALL', 'account:names'], ['GET', potKey(day)]]);
  const ids = [];
  for (let i = 0; i + 1 < (flat ?? []).length; i += 2) if (!OFF_RANKING.includes(flat[i])) ids.push(flat[i]);
  if (!ids.length) return { status: 200, ok: true, sent: 0 };
  const info = await redis(ids.flatMap((id) => [['ZSCORE', keyOf('level', now), id], ['ZREVRANK', dailyKey(day), id]]));
  const left = REMIND.closesAt - hour, potText = Number(pot ?? 0) > 0 ? ` O pote está em ${coinsText(pot)} moedas.` : '';
  let sent = 0;
  for (let i = 0; i < ids.length; i++) {
    const level = Number(info[2 * i] ?? 0), rank = info[2 * i + 1];
    if (level < DAILY.from || rank === 0 || rank === '0') continue;
    const played = rank !== null && rank !== undefined;
    const body = played
      ? `Faltam ${left} ${left === 1 ? 'hora' : 'horas'} para acabar o desafio do dia e você está em ${Number(rank) + 1}º. Ainda dá tempo de chegar ao 1º.${potText}`
      : `Faltam ${left} ${left === 1 ? 'hora' : 'horas'} para acabar o desafio do dia e você ainda não jogou.${potText}`;
    sent += await notify(redis, ids[i], { tag: 'remind', title: 'O DESAFIO DO DIA ESTÁ ACABANDO!', body });
  }
  return { status: 200, ok: true, sent };
}
