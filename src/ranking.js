// Online ranking (client side): sends the player's totals and reads the boards from the serverless functions in api/.
// The nickname rule lives here so the game and the server clean names the same way.

// Letters (accents too), digits, space, _ and -; 2 to 20 characters. Null when nothing usable is left.
export function cleanName(name) {
  const clean = String(name ?? '').replace(/[^\p{L}\p{N} _-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 20).trim();
  return clean.length >= 2 ? clean : null;
}

export const BOARD_INFO = {
  level: { tab: 'GERAL', what: 'Maior operação vencida' },
  week: { tab: 'SEMANAL', what: 'Vitórias nesta semana (zera toda segunda-feira)' },
  missions: { tab: 'MISSÕES', what: 'Missões completadas' },
  stars: { tab: 'ESTRELAS', what: 'Estrelas ganhas' },
  coins: { tab: 'MOEDAS', what: 'Moedas ganhas no total' },
  merit: { tab: 'MÉRITO', what: 'Mérito: treinos comprados no quartel (define a patente)' },
  daily: { tab: 'DESAFIO', what: 'Desafio do dia: mais pontos (zumbis mortos, soldados vivos x10 e bônus por matar o chefão rápido). Cada vitória de qualquer jogador vai para o pote, e o 1º do dia leva tudo' },
};

// Fire and forget: a failed send is simply retried with the next run.
export async function sendScore(score) {
  try {
    await fetch('/api/score', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(score), keepalive: true });
  } catch { /* offline: next time */ }
}

// Asks for the pot of a day that is over (paid only to that day's 1st). Null when offline.
export async function claimPot(token, day) {
  try {
    const res = await fetch('/api/score', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'claimPot', token, day }), cache: 'no-store' });
    const data = await res.json().catch(() => null);
    return res.ok && data?.ok ? data : null;
  } catch { return null; }
}

export async function loadBoard(board, me, day = '') {
  const res = await fetch(`/api/top?board=${encodeURIComponent(board)}&me=${encodeURIComponent(me ?? '')}${day ? `&day=${encodeURIComponent(day)}` : ''}`, { cache: 'no-store' });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok) throw new Error(data?.error ?? `ranking ${res.status}`);
  return data;
}
