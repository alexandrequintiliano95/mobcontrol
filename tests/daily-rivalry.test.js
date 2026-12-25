import { test } from 'node:test';
import assert from 'node:assert/strict';
import { submitScore, dailyStanding } from '../api/_rank.js';
import { weekKey } from '../src/week.js';
import { dailyDay, dailyResult, splitAt, splitNote, standingLines } from '../src/progress.js';
import { normalizeSave, saveData } from '../src/storage.js';
import { fakeRedis } from './helpers/redis.js';
import { signUp } from '../api/_account.js';

const NOW = new Date(2026, 11, 10, 15);
const at = (ms) => new Date(NOW.getTime() + ms);
const score = (o = {}) => ({ level: 120, stars: 250, missions: 12, coins: 9000, week: weekKey(NOW), weekWins: 7, ...o });

test('the record points are 25%, 50% and 75% of the road and the boss', () => {
  assert.equal(splitAt(0.1, 'run'), -1);
  assert.equal(splitAt(0.25, 'run'), 0);
  assert.equal(splitAt(0.6, 'run'), 1);
  assert.equal(splitAt(0.99, 'run'), 2);
  assert.equal(splitAt(1, 'boss'), 3);
});

test('the best run of the day keeps its record points; a worse one does not replace them', () => {
  const save = normalizeSave(null);
  const day = '2026-12-20';
  const splits = [{ soldiers: 20, kills: 40 }, { soldiers: 60, kills: 120 }, { soldiers: 90, kills: 200 }, { soldiers: 110, kills: 260 }];
  dailyResult(save, day, { won: true, points: 1500, stars: 3, splits });
  assert.deepEqual(save.daily.splits, splits);
  dailyResult(save, day, { won: true, points: 1200, stars: 3, splits: splits.map((s) => ({ soldiers: 1, kills: 1 })) });
  assert.deepEqual(save.daily.splits, splits);
  // A loss never becomes the record.
  dailyResult(save, day, { won: false, points: 0, stars: 0, splits: splits.map((s) => ({ soldiers: 999, kills: 999 })) });
  assert.deepEqual(save.daily.splits, splits);
  // Kept in the save (and so in the cloud); a new day starts with none.
  assert.deepEqual(normalizeSave(saveData(save)).daily.splits, splits);
  dailyResult(save, '2026-12-21', { won: false, points: 0, stars: 0 });
  assert.equal(save.daily.splits, null);
  // Junk in a save is dropped.
  assert.equal(normalizeSave({ ...saveData(save), daily: { day, best: 9, paid: false, splits: [{ soldiers: 'x' }] } }).daily.splits, null);
});

test('during a try, the comparison is with the leader of the day (the owner asked); one soldier is singular', () => {
  assert.deepEqual(splitNote({ soldiers: 72, kills: 150 }, { soldiers: 73, kills: 140 }, 'leader'),
    { soldiers: '-1 SOLDADO EM RELAÇÃO AO 1º', kills: '+10 ZUMBIS ELIMINADOS', better: false });
  assert.equal(splitNote({ soldiers: 73, kills: 140 }, { soldiers: 73, kills: 140 }, 'leader').soldiers, 'MESMOS SOLDADOS DO 1º');
  assert.equal(splitNote({ soldiers: 75, kills: 140 }, { soldiers: 73, kills: 140 }).soldiers, '+2 SOLDADOS EM RELAÇÃO AO RECORDE');
});

test("the server keeps the record points of each player's best try and hands the leader's to the others", async () => {
  const { redis, who, send } = await setup();
  const sp = (n) => [{ soldiers: n, kills: 10 }, { soldiers: n + 1, kills: 20 }, { soldiers: n + 2, kills: 30 }, { soldiers: n + 3, kills: 40 }];
  await send('Ana', 300, 0, sp(70));
  await send('Bia', 250, 1000, sp(60));
  const r = await dailyStanding({ token: who.Bia.token, day: dailyDay(NOW) }, redis, at(2000));
  assert.deepEqual(r.leader.splits, sp(70));
  assert.equal(r.leader.me, false);
  const mine = await dailyStanding({ token: who.Ana.token, day: dailyDay(NOW) }, redis, at(2000));
  assert.equal(mine.leader.me, true);
  // Junk is not kept.
  await send('Caio', 400, 3000, [{ soldiers: 'x' }]);
  assert.equal((await dailyStanding({ token: who.Bia.token, day: dailyDay(NOW) }, redis, at(4000))).leader.splits, null);
});

test('the comparison says how many soldiers and zombies ahead or behind the record, green when better', () => {
  assert.deepEqual(splitNote({ soldiers: 72, kills: 150 }, { soldiers: 60, kills: 125 }),
    { soldiers: '+12 SOLDADOS EM RELAÇÃO AO RECORDE', kills: '+25 ZUMBIS ELIMINADOS', better: true });
  assert.deepEqual(splitNote({ soldiers: 52, kills: 130 }, { soldiers: 60, kills: 125 }),
    { soldiers: '-8 SOLDADOS EM RELAÇÃO AO RECORDE', kills: '+5 ZUMBIS ELIMINADOS', better: false });
  // Same soldiers: the zombies decide.
  assert.equal(splitNote({ soldiers: 60, kills: 100 }, { soldiers: 60, kills: 125 }).better, false);
  assert.equal(splitNote({ soldiers: 60, kills: 100 }, { soldiers: 60, kills: 125 }).soldiers, 'MESMOS SOLDADOS DO RECORDE');
  assert.equal(splitNote({ soldiers: 1, kills: 1 }, null), null);
});

async function setup() {
  const redis = fakeRedis();
  const who = {};
  for (const [name, pw] of [['Ana', 'segredo1'], ['Bia', 'segredo2'], ['Caio', 'segredo3'], ['Duda', 'segredo4']]) who[name] = await signUp({ username: name, password: pw, email: `${name}@x.com` }, redis);
  const send = async (name, points, ms, splits) => { await redis([['DEL', `rank:wait:${who[name].user.id}`]]); return submitScore(score({ token: who[name].token, daily: { day: dailyDay(NOW), score: points, ...(splits && { splits }) } }), redis, at(ms)); };
  return { redis, who, send };
}

test('the standing tells the place, the one just above, the leader and the pot', async () => {
  const { redis, who, send } = await setup();
  await send('Ana', 300, 0);
  await send('Bia', 250, 1000);
  await send('Caio', 200, 2000);
  await send('Duda', 120, 3000);
  const r = await dailyStanding({ token: who.Duda.token, day: dailyDay(NOW) }, redis, at(4000));
  assert.equal(r.ok, true);
  assert.equal(r.rank, 4); assert.equal(r.score, 120); assert.equal(r.players, 4);
  assert.deepEqual(r.above, { name: 'Caio', score: 200 });
  assert.deepEqual(r.leader, { name: 'Ana', score: 300, splits: null, me: false });
  assert.equal(r.pot, 0);
  // Time left to the end of the Brasília day.
  assert.ok(r.endsIn > 0 && r.endsIn <= 86400000);
  // Not on the board yet: no place.
  const none = await dailyStanding({ token: 'nope', day: dailyDay(NOW) }, redis, at(4000));
  assert.equal(none.status, 401);
});

test('a tie loses to whoever got there first, so passing takes one point more', async () => {
  const { redis, who, send } = await setup();
  await send('Ana', 200, 0);
  await send('Bia', 200, 60_000);
  const r = await dailyStanding({ token: who.Bia.token, day: dailyDay(NOW) }, redis, at(70_000));
  assert.equal(r.rank, 2);
  assert.deepEqual(r.above, { name: 'Ana', score: 200 });
  const lines = standingLines(r, null);
  assert.ok(lines.includes('FALTA 1 PONTO PARA ULTRAPASSAR ANA'), lines.join('|'));
});

test('the end screen lines: place, climb, lead, gap and pot', () => {
  const base = { rank: 4, score: 177, players: 9, above: { name: 'Carlos', score: 200 }, leader: { name: 'Ana', score: 300 }, pot: 12450, endsIn: 3 * 3600_000 + 20 * 60_000 };
  const lines = standingLines(base, 4);
  assert.equal(lines[0], 'VOCÊ ESTÁ EM 4º LUGAR');
  assert.ok(lines.includes('FALTAM 24 PONTOS PARA ULTRAPASSAR CARLOS'));
  assert.ok(lines.includes('LÍDER: ANA COM 300 PONTOS'));
  assert.ok(lines.includes('O POTE ATUAL É DE 12.450 MOEDAS'));
  assert.ok(lines.includes('O DESAFIO FECHA EM 3 H 20 MIN'));
  const up = standingLines({ ...base, rank: 2 }, 5);
  assert.ok(up.includes('VOCÊ SUBIU DA 5ª PARA A 2ª POSIÇÃO'), up.join('|'));
  const lead = standingLines({ ...base, rank: 1, above: null, leader: { name: 'Eu', score: 400 }, score: 400 }, 3);
  assert.equal(lead[0], 'VOCÊ ASSUMIU A LIDERANÇA!');
  assert.ok(!lead.some((l) => l.startsWith('FALTA')));
  const kept = standingLines({ ...base, rank: 1, above: null, leader: { name: 'Eu', score: 400 }, score: 400 }, 1);
  assert.equal(kept[0], 'VOCÊ ESTÁ EM 1º LUGAR');
});
