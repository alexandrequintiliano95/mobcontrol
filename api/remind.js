// GET /api/remind: called once a day by the Vercel cron (vercel.json) at 21h in Brasília; reminds the daily challenge.
// Safe to call by hand or more than once: it does nothing before 21h and sends only once a day.
import { remindDaily, redisFromEnv, reply } from './_rank.js';

export default async function handler(req, res) {
  const redis = redisFromEnv();
  if (!redis) return reply(res, { status: 503, ok: false });
  try {
    return reply(res, await remindDaily(redis));
  } catch {
    return reply(res, { status: 500, ok: false });
  }
}
