// "What's new" notice: shown once per device on the menu when `id` changes (players who just started skip it).
export const NEWS = Object.freeze({
  id: '2026-12-09',
  title: 'O BATALHÃO RECEBEU REFORÇOS!',
  items: Object.freeze([
    ['Jogue sem login', 'Dá para jogar sem criar conta. O login continua salvando o progresso na nuvem e colocando você no ranking.'],
    ['Prêmio diário', 'Abra o jogo todo dia: os prêmios sobem até o 7º dia seguido. Faltou um dia, volta para o dia 1.'],
    ['Patentes', 'Melhoria no máximo vira TREINAR: +1% a cada treino, sem limite. Cada treino dá mérito, e o mérito sobe a sua patente, de Recruta a Marechal. Tem aba nova no ranking.'],
    ['Fase bônus no rio', 'Depois das Operações 15, 25, 35 e assim por diante, aparece uma fase extra no rio, sem chefão, com correnteza e o triplo de moedas.'],
    ['Uniforme Dourado', 'Virou armadura de ouro polido, com visor brilhando, capa e faíscas, e deixa o seu nome dourado no ranking.'],
  ]),
});
export const NEWS_KEY = 'esquadrao-z/news-seen';

export function newsPending(storage, isNewPlayer) {
  try {
    if (storage?.getItem(NEWS_KEY) === NEWS.id) return false;
    if (isNewPlayer) { storage?.setItem(NEWS_KEY, NEWS.id); return false; }
    return true;
  } catch { return false; }
}
export function markNewsSeen(storage) { try { storage?.setItem(NEWS_KEY, NEWS.id); } catch { /* ignore */ } }
