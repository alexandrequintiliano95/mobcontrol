// GET /api/top?board=level|week|missions|stars|coins|merit|daily&me=<player id>[&day=YYYY-MM-DD]: top 50 and the player's own place.
import { readBoard, redisFromEnv, reply } from './_rank.js';

export default async function handler(req, res) {
  const redis = redisFromEnv();
  if (!redis) return reply(res, { status: 503, ok: false, error: 'ranking não configurado' });
  try {
    return reply(res, await readBoard(String(req.query.board ?? 'level'), req.query.me, redis, new Date(), req.query.day ? String(req.query.day) : null));
  } catch {
    return reply(res, { status: 500, ok: false, error: 'falha no ranking' });
  }
}
