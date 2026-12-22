// Online ranking (client side): sends the player's totals and reads the boards from the serverless functions in api/.
// The nickname rule lives here so the game and the server clean names the same way.

// Letters (accents too), digits, space, _ and -; 2 to 20 characters. Null when nothing usable is left.
export function cleanName(name) {
  const clean = String(name ?? '').replace(/[^\p{L}\p{N} _-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 20).trim();
  return clean.length >= 2 ? clean : null;
}

export const BOARD_INFO = {
  level: { tab: 'GERAL', what: 'Maior operação vencida' },
  week: { tab: 'SEMANAL', what: 'Vitórias nesta semana (zera toda segunda-feira). Os 3 primeiros ganham moedas quando a semana fecha, domingo à meia-noite' },
  missions: { tab: 'MISSÕES', what: 'Missões completadas' },
  stars: { tab: 'ESTRELAS', what: 'Estrelas ganhas' },
  coins: { tab: 'MOEDAS', what: 'Moedas ganhas no total' },
  merit: { tab: 'MÉRITO', what: 'Mérito: treinos comprados no quartel (define a patente)' },
  champ: { tab: 'CAMPEONATO', what: 'Campeonato da semana do desafio do dia: pontos pela colocação final de cada dia (1º 100, 2º 85, 3º 70, 4º 60, 5º 50, 6º a 10º 40, 11º a 20º 25, os outros que venceram 10). Valem os 4 melhores dias; fecha domingo à meia-noite' },
  champweek: { tab: 'CAMPEONATO', what: 'Campeonato de operações: quem vencer mais operações na semana leva o prêmio. Fecha domingo à meia-noite' },
  history: { tab: 'DESAFIO', what: 'Campeões dos últimos 7 dias do desafio' },
  daily: { tab: 'DESAFIO', what: 'Desafio do dia: mais pontos (zumbis mortos, soldados vivos x10 e bônus por matar o chefão rápido). Cada vitória de qualquer jogador vai para o pote, e o 1º do dia leva tudo' },
};

// Sends the totals. Returns the HTTP status (0 offline); a failed send is retried with the next one.
export async function sendScore(score) {
  try {
    const res = await fetch('/api/score', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(score), keepalive: true });
    return res.status;
  } catch { return 0; /* offline: next time */ }
}

async function post(body) {
  try {
    const res = await fetch('/api/score', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
    const data = await res.json().catch(() => null);
    return res.ok && data?.ok ? data : null;
  } catch { return null; }
}

// A daily challenge win for the day's pot: { added, pot, closed? }, or null when offline (the game keeps it and retries).
export const sendDailyWin = (token, day, stars) => post({ action: 'dailyWin', token, day, stars });
// Where the player stands on a day's daily board (see dailyStanding in api/_rank.js), or null when offline.
export const fetchStanding = (token, day) => post({ action: 'standing', token, day });
// Whether the player lost the top of today's challenge and was not told yet ({ lost }); `seen` ends that notice.
export const fetchLostLead = (token, seen = null, seenWeek = null) => post({ action: 'lead', token, seen, seenWeek });
// The last seven days of the daily challenge that are over ({ days }), or null when offline.
export const fetchHistory = (token) => post({ action: 'history', token });
// This week's championship of the daily challenge ({ rows, mine, endsIn, prizes, last }), or null when offline.
export const fetchChamp = (token) => post({ action: 'champ', token });
// Prizes waiting for this account ({ prizes: [{ id, kind, day, coins }] }), or null when offline.
export const fetchPrizes = (token) => post({ action: 'prizes', token });
// Tells the server the game got these prizes (its save with them is in the cloud).
export const ackPrizes = (token, ids) => post({ action: 'ackPrizes', token, ids });

export async function loadBoard(board, me, day = '') {
  const res = await fetch(`/api/top?board=${encodeURIComponent(board)}&me=${encodeURIComponent(me ?? '')}${day ? `&day=${encodeURIComponent(day)}` : ''}`, { cache: 'no-store' });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok) throw new Error(data?.error ?? `ranking ${res.status}`);
  return data;
}
