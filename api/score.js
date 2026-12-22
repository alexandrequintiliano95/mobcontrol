// POST /api/score: a player's latest totals ({ id, name, level, stars, missions, coins, week, weekWins }).
import { submitScore, claimPot, addDailyWin, listPrizes, ackPrizes, redisFromEnv, reply, dailyStanding, lostLead, dailyHistory, readChamp } from './_rank.js';

const ACTIONS = { claimPot, dailyWin: addDailyWin, prizes: listPrizes, ackPrizes, standing: dailyStanding, lead: lostLead, history: dailyHistory, champ: readChamp };

export default async function handler(req, res) {
  if (req.method !== 'POST') return reply(res, { status: 405, ok: false });
  const redis = redisFromEnv();
  if (!redis) return reply(res, { status: 503, ok: false, error: 'ranking não configurado' });
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const action = Object.hasOwn(ACTIONS, body?.action ?? '') ? ACTIONS[body.action] : null;
    return reply(res, action ? await action(body, redis) : await submitScore(body, redis));
  } catch {
    return reply(res, { status: 500, ok: false, error: 'falha no ranking' });
  }
}
