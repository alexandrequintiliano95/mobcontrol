// Player log (for the owner): who played on each of the last days, from when to when (Brasília time), the operation
// at the start and at the end, and how many runs. Reads the same Redis as the game: needs KV_REST_API_URL and
// KV_REST_API_TOKEN (or UPSTASH_REDIS_REST_URL/TOKEN) in the environment.
// Usage: node tools/player-log.mjs [days, default 7]
import { playerLog, redisFromEnv } from '../api/_rank.js';
import { dailyDay } from '../src/progress.js';

const days = Math.max(1, Number(process.argv[2]) || 7);
const redis = redisFromEnv();
if (!redis) { console.error('Faltam as variáveis do Redis (KV_REST_API_URL e KV_REST_API_TOKEN).'); process.exit(1); }
const hour = (t) => new Date(t).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
for (let k = 0; k < days; k++) {
  const day = dailyDay(new Date(Date.now() - k * 86400000));
  const rows = await playerLog(day, redis);
  // Time in runs that day: "45 min" or "1h20".
  const played = (sec) => (sec < 3600 ? `${Math.round(sec / 60)} min` : `${Math.floor(sec / 3600)}h${String(Math.round((sec % 3600) / 60)).padStart(2, '0')}`);
  console.log(`\n${day.split('-').reverse().join('/')}: ${rows.length ? `${rows.length} jogador(es)` : 'ninguém'}`);
  for (const r of rows) {
    const opens = r.opens ? ` · abriu ${r.opens} vez(es)` : '';
    if (r.from === null) { console.log(`  ${r.name}: ${hour(r.first)} a ${hour(r.last)} · ${r.opens ? 'só abriu' : 'voltou ao jogo que já estava aberto'}, não jogou${opens}`); continue; }
    const ops = r.to - r.from;
    console.log(`  ${r.name}: ${hour(r.first)} a ${hour(r.last)} · operação ${r.from + 1} → ${r.to + 1} (${ops} a mais)${r.runs === null ? '' : ` · ${r.runs} partida(s)`}${r.seconds == null ? '' : ` · ${played(r.seconds)} jogando`}${opens}`);
  }
}
