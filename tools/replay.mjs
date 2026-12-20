// Replays the runs recorded by the owner's test account (see RECORD and src/recorder.js) and compares each with the
// autopilot on the same road and loadout. Reads the same Redis as the game: needs KV_REST_API_URL and KV_REST_API_TOKEN.
// Usage: node tools/replay.mjs [how many, default 10] [player name or account id, default the test account]
import { redisFromEnv } from '../api/_rank.js';
import { readRecords } from '../api/_account.js';
import { RECORD } from '../src/config.js';
import { replayRecord, levelOf } from '../src/recorder.js';
import { createGame, stepGame, addSoldiers } from '../src/sim.js';
import { autopilot } from '../src/autopilot.js';

const count = Math.max(1, Number(process.argv[2]) || 10);
const redis = redisFromEnv();
if (!redis) { console.error('Faltam as variáveis do Redis (KV_REST_API_URL e KV_REST_API_TOKEN).'); process.exit(1); }
const who = process.argv[3];
const [byName] = who ? await redis([['HGET', `account:${who.toLowerCase()}`, 'id']]) : [null];
const id = byName || who || RECORD.users[0];

// Soldiers at 25%, 50% and 75% of the road and when the boss shows up; losses and the end.
function track(game, marks) {
  const f = game.squad.z / game.level.length;
  for (const m of [0.25, 0.5, 0.75]) if (f >= m && marks[m] === undefined) marks[m] = game.soldiers.length;
  if (game.boss.engaged && marks.boss === undefined) marks.boss = game.soldiers.length;
  marks.peak = Math.max(marks.peak ?? 0, game.soldiers.length);
}
const line = (g, m) => `${g.phase === 'won' ? 'VENCEU' : 'PERDEU'} em ${Math.round(g.time)} s · soldados 25% ${m[0.25] ?? '-'} · 50% ${m[0.5] ?? '-'} · 75% ${m[0.75] ?? '-'} · no chefão ${m.boss ?? '-'} · maior ${m.peak} · fim ${g.soldiers.length} · zumbis ${g.kills}${g.phase === 'lost' && g.boss.maxHp ? ` · chefão com ${Math.round(100 * Math.max(0, g.boss.hp) / g.boss.maxHp)}%` : ''}`;

const records = await readRecords(id, redis, count);
console.log(`${records.length} partida(s) gravada(s), da mais nova para a mais antiga\n`);
for (const rec of records) {
  const mine = {}, bot = {};
  const g = replayRecord(rec, (game) => track(game, mine));
  const same = g.phase === rec.result.phase && g.soldiers.length === rec.result.soldiers;
  const a = createGame(levelOf(rec.meta), rec.meta.options ?? {});
  for (const n of rec.meta.adds ?? []) if (n > 0) addSoldiers(a, n);
  for (let i = 0; i < 60 * 300 && a.phase !== 'won' && a.phase !== 'lost'; i++) { stepGame(a, 1 / 60, autopilot(a)); track(a, bot); a.events.length = 0; }
  const when = new Date(rec.meta.at ?? 0).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  console.log(`Operação ${rec.meta.op}${rec.meta.kind !== 'normal' ? ` (${rec.meta.kind === 'bonus' ? 'rio' : 'desafio'})` : ''} · ${when}${same ? '' : ' · ATENÇÃO: a repetição não bateu com o que aconteceu'}`);
  console.log(`  você:   ${line(g, mine)}`);
  console.log(`  piloto: ${line(a, bot)}\n`);
}
