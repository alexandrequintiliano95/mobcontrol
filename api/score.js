// POST /api/score: a player's latest totals ({ id, name, level, stars, missions, coins, week, weekWins }).
import { submitScore, claimPot, redisFromEnv, reply } from './_rank.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return reply(res, { status: 405, ok: false });
  const redis = redisFromEnv();
  if (!redis) return reply(res, { status: 503, ok: false, error: 'ranking não configurado' });
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    return reply(res, body?.action === 'claimPot' ? await claimPot(body, redis) : await submitScore(body, redis));
  } catch {
    return reply(res, { status: 500, ok: false, error: 'falha no ranking' });
  }
}
