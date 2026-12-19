// Survey answers (for the owner): what each player thinks of the game (easy, ok, hard) and their suggestion, newest
// first. Reads the same Redis as the game: needs KV_REST_API_URL and KV_REST_API_TOKEN (or UPSTASH_REDIS_REST_URL/TOKEN).
// Usage: node tools/feedback.mjs [survey id, default the current SURVEY.id]
import { redisFromEnv } from '../api/_rank.js';
import { readFeedback } from '../api/_account.js';
import { SURVEY } from '../src/config.js';

const id = process.argv[2] || SURVEY.id;
const redis = redisFromEnv();
if (!redis) { console.error('Faltam as variáveis do Redis (KV_REST_API_URL e KV_REST_API_TOKEN).'); process.exit(1); }
const rows = await readFeedback(id, redis);
const label = Object.fromEntries(SURVEY.choices);
const count = Object.fromEntries(SURVEY.choices.map(([c]) => [c, rows.filter((r) => r.choice === c).length]));
console.log(`Pesquisa ${id}: ${rows.length} resposta(s) · ${SURVEY.choices.map(([c, l]) => `${l.toLowerCase()}: ${count[c]}`).join(' · ')}\n`);
for (const r of rows) {
  const when = new Date(r.at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  console.log(`${r.name} (Operação ${r.level ?? '?'}, ${when}): ${label[r.choice] ?? r.choice}${r.text ? `\n   "${r.text}"` : ''}`);
}
