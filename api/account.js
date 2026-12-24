// POST /api/account { action: signup | login | logout | save | load | emailStatus | setEmail | rename | feedback | record | pushKey | pushSubscribe | pushUnsubscribe, username?, password?, email?, token?, save?, base?, back? }.
import { signUp, logIn, logOut, putSave, getSave, emailStatus, setEmail, renameUser, sendFeedback, saveRecord } from './_account.js';
import { redisFromEnv, reply } from './_rank.js';
import { pushKey, subscribe, unsubscribe } from './_push.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return reply(res, { status: 405, ok: false });
  const redis = redisFromEnv();
  if (!redis) return reply(res, { status: 503, ok: false, error: 'Contas indisponíveis agora.' });
  try {
    const b = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) ?? {};
    // The caller's address (Vercel puts it first in x-forwarded-for), only to limit sign-ups.
    const ip = String(req.headers?.['x-forwarded-for'] ?? '').split(',')[0].trim();
    const out = b.action === 'signup' ? await signUp(b, redis, Date.now(), ip)
      : b.action === 'login' ? await logIn(b, redis)
      : b.action === 'logout' ? await logOut(b.token, redis)
      : b.action === 'save' ? await putSave(b.token, b.save, redis, b.base)
      : b.action === 'load' ? await getSave(b.token, redis, new Date(), b.back !== true)
      : b.action === 'emailStatus' ? await emailStatus(b.token, redis)
      : b.action === 'setEmail' ? await setEmail(b, redis)
      : b.action === 'rename' ? await renameUser(b, redis)
      : b.action === 'feedback' ? await sendFeedback(b, redis)
      : b.action === 'record' ? await saveRecord(b, redis)
      : b.action === 'pushKey' ? await pushKey(redis)
      : b.action === 'pushSubscribe' ? await subscribe(b, redis)
      : b.action === 'pushUnsubscribe' ? await unsubscribe(b, redis)
      : { status: 400, ok: false, error: 'ação desconhecida' };
    return reply(res, out);
  } catch {
    return reply(res, { status: 500, ok: false, error: 'Falha no servidor. Tente de novo.' });
  }
}
