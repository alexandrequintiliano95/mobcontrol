// "What's new" notice: shown once per device on the menu when `id` changes (players who just started skip it).
// The news notice, one batch per publication, newest first. A player sees only the batches newer than the last one
// they saw (the owner asked: those who saw the earlier ones should see only the new), under the newest batch's title.
const batch = (id, title, items) => Object.freeze({ id, title, items: Object.freeze(items.map((it) => Object.freeze(it))) });
export const NEWS_BATCHES = Object.freeze([
  batch('2026-12-30c', 'MAPA DA CAMPANHA!', [
    ['Mapa', 'Toque em MAPA no menu para ver a estrada das operações, os cenários pelo caminho, onde você está e onde estão os outros jogadores.'],
    ['Marcos', 'A cada 50 operações há um marco: vencer a operação do marco abre um baú sorteado, com moedas, um prêmio grande ou itens.'],
  ]),
  batch('2026-12-30b', 'REFÉNS E CAMINHÃO!', [
    ['Reféns', 'Da Operação 15 em diante, algumas estradas têm uma jaula de reféns guardada por zumbis parados. Mate todos os guardas antes de chegar nela e os reféns entram no batalhão. Chegou com guarda de pé, eles se perdem.'],
    ['Caminhão', 'Da Operação 20 em diante, um barril pode trazer um caminhão. Quebrou, aparece o botão CAMINHÃO: toque na hora certa e por 8 segundos o batalhão atropela todo zumbi no caminho sem perder ninguém. Só não dá para atirar.'],
  ]),
  batch('2026-12-28', 'UNIFORME TEMPESTADE!', [
    ['Campeão do desafio', 'Quem fica em 1º no campeonato do desafio da semana (aba CAMPEONATO, botão DESAFIO DO DIA) veste a Tempestade a semana seguinte inteira: armadura preta com azul elétrico, raios no peito e no capacete, tiros azuis e cão combinando. No ranking, o nome ganha moldura azul com um raio. Se o campeão também venceu mais operações na semana (e já leva o Imperador), a Tempestade vai para o 2º do campeonato. Vale já para o campeonato que acabou de fechar.'],
  ]),
  batch('2026-12-27b', 'RESERVA NO DESAFIO!', [
    ['A partir do desafio de 28/12', 'No desafio do dia, os soldados que passam de 300 não se perdem mais: ficam na reserva (o número ao lado do contador, como "300 +30"), entram no lugar de quem cai e contam nos pontos do fim. Assim, cada soldado a mais faz diferença no ranking.'],
  ]),
  batch('2026-12-27', 'FASES ALTAS MAIS DIFÍCEIS!', [
    ['Da Operação 230 em diante', 'Os zumbis da estrada ficam mais resistentes e o chefão soca mais rápido, um pouco mais a cada 100 operações. Antes, da 230 para cima tudo ficava igual.'],
  ]),
  batch('2026-12-25', 'PASSE DE TEMPORADA!', [
    ['Começa em 1º de janeiro', 'Todo mês tem um passe novo, de graça, com 30 níveis. Vença operações (mais estrelas, mais pontos), faça missões e vença o desafio do dia para subir.'],
    ['Prêmios', 'Cada nível dá moedas ou itens. No nível 10 vem o Cão ártico, no 20 os Tiros de gelo e no 30 o uniforme Camuflado Ártico, que só existe em janeiro e nunca mais volta.'],
    ['Onde ver', 'Toque em PASSE no menu para ver a trilha. Quem completa ganha um selo de floco de neve ao lado do nome no ranking.'],
  ]),
  batch('2026-12-24b', 'AVISOS NO CELULAR!', [
    ['Notificações', 'O jogo agora pode avisar no celular quando alguém passar você no desafio do dia ou no prêmio semanal, e quando tiver prêmio esperando por você. Ele pergunta uma vez se você quer. No iPhone, só funciona com o jogo instalado na tela de início.'],
  ]),
  batch('2026-12-24', 'SNIPER MAIS FORTE!', [
    ['Sniper', 'Cada tiro tira bem mais vida dos zumbis, e agora atravessa o escudo dos zumbis de escudo, indo direto na vida deles. No chefão e nos portões ela continua igual.'],
  ]),
  batch('2026-12-23', 'UNIFORMES DE CAMPEÃO!', [
    ['Fênix', 'Uniforme novo para o campeão do Desafio do Dia: armadura branca e laranja com asas de fogo, tiros alaranjados e cão branco com laranja. Vale a partir do desafio de hoje, para vestir no dia seguinte.'],
    ['Imperador da semana', 'O Imperador agora é de quem vencer mais operações na semana (RANKING, aba CAMPEONATO, botão OPERAÇÕES): vestido a semana seguinte inteira, com coroa no ranking.'],
    ['Ataque aéreo', 'O avião do Ataque aéreo agora passa mais devagar, e cada zumbi morre quando as bombas caem em cima dele.'],
  ]),
  batch('2026-12-22c', 'RANKING SEMANAL COM PRÊMIO!', [
    ['Ranking semanal', 'Quem vencer mais operações na semana ganha moedas quando ela fecha, domingo à meia-noite: 30.000 para o 1º, 20.000 para o 2º e 10.000 para o 3º. Veja em RANKING, aba CAMPEONATO, botão OPERAÇÕES.'],
    ['Campeonato em dobro', 'O campeonato do Desafio do Dia agora paga 30.000, 20.000 e 10.000 moedas.'],
    ['Perdeu a liderança?', 'Quem perde o 1º lugar no Desafio do Dia ou no ranking semanal é avisado ao abrir o jogo, com o que falta para voltar ao topo.'],
    ['Desafio mais cedo', 'O Desafio do Dia agora abre depois da Operação 10.'],
  ]),
  // Republished as 22b: on some devices the 22a was marked seen without showing (see popup-close in main.js).
  batch('2026-12-22b', 'CARTAS NOVAS: DEMOLIDOR E CAÇA-CHEFÃO!', [
    ['Demolidor', 'Por 12 segundos, o dano em barris e portões dobra. Bom para pegar a arma ou o tanque sem bater no barril e para virar portão vermelho.'],
    ['Caça-chefão', 'Fica guardada até o chefão aparecer. Na luta, cada tiro nele tira 40% a mais.'],
    ['Saíram', 'Perfurante e Escudo deram lugar às cartas novas.'],
  ]),
  batch('2026-12-19a', 'O JOGO FICOU MAIS DESAFIADOR!', [
    ['Portão vermelho', 'Para virar positivo, o batalhão precisa acertar todos os tiros desde que o portão entra no alcance. Mire cedo e não saia da frente dele.'],
    ['Recompensa proporcional', 'Da Operação 31 em diante, o vermelho vira no máximo um quarto do tamanho: um -60 vai até +15, um -120 até +30.'],
    ['Zumbis e chefão', 'Zumbis mais resistentes da Operação 31 em diante e chefão mais forte da 51 em diante. Guarde os itens para a luta.'],
    ['Barril de arma', 'Com uma horda na frente, ele fica mais fácil de quebrar.'],
    ['Pesquisa', 'Conte no menu o que está achando do jogo e mande sugestões.'],
  ]),
  batch('2026-12-18a', 'CÃO DE GUERRA ESPECIALIZADO E CAMPEONATO DO DESAFIO!', [
    ['Cão de guerra', 'Quatro especializações: Ataque (já vem com o cão), Resgate, Farejador e Guarda. Veja e troque na aba Itens do quartel.'],
    ['Desafio do dia', 'Cada dia sorteia cenário, chefão, armas, modificadores e o cão. Durante a partida você vê se está melhor ou pior que a sua melhor tentativa.'],
    ['Campeonato da semana', 'Cada desafio dá pontos pela colocação; valem os 4 melhores dias e os três primeiros ganham moedas. Aba CAMPEONATO do ranking.'],
    ['Imperador', 'O campeão do desafio veste o uniforme Imperador no dia seguinte e ganha a coroa no ranking.'],
  ]),
  batch('2026-12-17a', 'CÃO DE GUERRA MORDE O CHEFÃO!', [
    ['Cão de guerra', 'Na luta, quando não tem zumbi por perto, ele morde o chefão: 0,5% da vida dele a cada mordida.'],
    ['Tanque', 'Ficou mais fraco: as bombas crescem metade do que cresciam e cada tiro no chefão tira 0,8% da vida dele (era 1,5%).'],
    ['Rio', 'A correnteza voltou a ser como na primeira versão, mais leve e com onda mais lenta. A orca do Cão de guerra é sempre preta e branca.'],
  ]),
  batch('2026-12-16a', 'DESAFIO IGUAL PARA TODOS E CÃO DE GUERRA COM NOME!', [
    ['Desafio do dia igual para todos', 'Todas as melhorias no máximo, itens de graça e o Cão de guerra, não importa a sua operação. Ganha quem jogar melhor.'],
    ['Cão de guerra', 'Agora fica na aba Itens do quartel, dá para dar um nome a ele, fica dourado para quem tem o uniforme Dourado e vai junto no rio como uma orca.'],
  ]),
  batch('2026-12-15a', 'ARMAS E TANQUE MAIS FORTES!', [
    ['Armas', 'Lança-chamas com 25% mais dano e alcance maior; Sniper com 8 de dano por tiro (era 6).'],
    ['Tanque', 'As bombas crescem com a operação e com as melhorias, e cada tiro no chefão tira 1,5% da vida dele.'],
    ['Rio', 'A correnteza balança o tempo todo, mas mais de leve, para dar para controlar o batalhão.'],
    ['Menu', 'Fundo novo, com o batalhão de uniforme Dourado.'],
  ]),
  batch('2026-12-14e', 'ENDEREÇO NOVO!', [
    ['Endereço novo', 'O jogo agora fica em peteco-peteco.vercel.app (o antigo leva para cá). É só entrar com o mesmo login: o progresso continua. Quem instalou o app pode removê-lo e instalar de novo pelo botão BAIXAR O APP.'],
  ]),
  batch('2026-12-14d', 'ESTATÍSTICAS NO QUARTEL!', [
    ['Estatísticas', 'Aba nova no quartel com os seus números: zumbis e cachorros mortos, partidas, vitórias, chefões derrotados, maior batalhão, tempo de jogo e mais.'],
  ]),
  batch('2026-12-14c', 'DESAFIO DO DIA AGORA É POR PONTOS!', [
    ['Pontos', 'Cada zumbi morto vale 1, cada soldado vivo no fim vale 10, e matar o chefão rápido dá até 600 (10 a menos por segundo de luta). No empate, fica na frente quem fez primeiro.'],
  ]),
  batch('2026-12-14b', 'DESAFIO DO DIA, ARMAS NOVAS E MASCOTE!', [
    ['Desafio do dia', 'Uma operação igual para todo mundo, que muda todo dia (a partir da Operação 10). Cada vitória paga um pouco e o resto vai para o pote; quem terminar o dia em 1º na aba DESAFIO leva o pote.'],
    ['Armas novas', 'Lança-chamas a partir da Operação 60 e Laser a partir da 100.'],
    ['Mascote', 'O Cão de guerra, na aba Itens do quartel, corre junto e morde os zumbis à frente.'],
    ['Fim de semana', 'Todo sábado e domingo vale um evento: moedas em dobro, reforço inicial ou cartas turbinadas.'],
    ['Cartas e munição', 'Carta igual à ativa soma o tempo, e a munição extra voltou a aparecer.'],
    ['Ajustes', 'Portões azuis até +80 (um por operação no meio da estrada), itens mais caros da Operação 100 em diante, patentes mais espaçadas (Marechal com 100 treinos) e troca de nome na tela de LOGIN.'],
  ]),
]);
export const NEWS = NEWS_BATCHES[0];

export const NEWS_KEY = 'esquadrao-z/news-seen';

// What to show ({ title, items }) or null. A brand-new player skips it (and is marked as up to date); a player who
// never saw any (a new device) sees only the latest batch.
export function newsFor(storage, isNewPlayer) {
  try {
    const seen = storage?.getItem(NEWS_KEY) ?? null;
    if (seen === NEWS.id) return null;
    if (isNewPlayer) { storage?.setItem(NEWS_KEY, NEWS.id); return null; }
    const fresh = seen ? NEWS_BATCHES.filter((b) => b.id > seen) : [NEWS];
    if (!fresh.length) return null;
    return { title: fresh[0].title, items: fresh.flatMap((b) => b.items) };
  } catch { return null; }
}
export function markNewsSeen(storage) { try { storage?.setItem(NEWS_KEY, NEWS.id); } catch { /* ignore */ } }

export const UPDATES = Object.freeze([
  ['01/01/2027', [
    'Laser mais forte: 50% a mais de dano.',
  ]],
  ['30/12/2026', [
    'Da Operação 500 em diante o chefão ficou mais resistente: 45% a mais de vida.',
    'Rio: a correnteza ficou mais forte e agora puxa o batalhão mesmo quando ele está encostado num lado.',
    'Passar com o caminhão por cima de um barril agora quebra o barril e dá o que ele tem: soldados, arma ou tanque.',
    'Mapa da campanha: botão MAPA no menu, com a estrada das operações, os cenários, os outros jogadores e um baú sorteado a cada 50 operações.',
    'Tela de login nova: abas Entrar e Criar conta, e o e-mail só é pedido para criar conta.',
    'Pegar uma carta igual a uma que ainda está valendo agora soma também o bônus: duas Dano extra dão o dobro de dano extra enquanto as duas valem (o chip mostra x2).',
    'Reféns: da Operação 15 em diante, algumas estradas têm uma jaula guardada por zumbis. Mate todos os guardas antes de chegar e os reféns entram no batalhão.',
    'Caminhão: da Operação 20 em diante, um barril pode trazer um caminhão. Toque no botão CAMINHÃO quando quiser: por 8 segundos o batalhão atropela tudo e não perde ninguém, mas não atira.',
    'Evento de Ano Novo em 31/12 e 1/1: moedas em dobro, fogos no céu, zumbis de chapéu de festa e 2.027 moedas na primeira operação vencida em 1º de janeiro.',
    'O chefão não soca mais pelas costas: se o batalhão passar por ele, ele leva um instante para se virar. O batalhão também vira e atira para trás.',
    'O Cão de guerra ficou 50% mais forte: morde zumbis com a força de 12 soldados (eram 8) e tira mais vida do chefão.',
    'Toda operação vencida paga também o preço dos itens de uma partida (3 granadas, ataque aéreo, kit médico e velocidade): vencer sempre cobre os itens gastos.',
    'A fase bônus no rio paga muito mais: agora 10 vezes uma vitória da operação (era 3 vezes).',
  ]],
  ['29/12/2026', [
    'O Invocador e o Blindado também passam a acelerar o soco só pela metade nas operações altas, como o Saltador.',
    'Chefão gigante e Sem ajuda não saem mais juntos na mesma operação.',
    'O soco do chefão para de acelerar a partir da Operação 564: daí em diante fica sempre na mesma força, mais fraco do que estava nas operações acima dela.',
    'Nas operações altas, o chefão Corredor tem menos vida e não acelera o soco: ele chega rápido demais para dar tempo de atirar.',
  ]],
  ['28/12/2026', [
    'Nas operações altas, o soco do chefão Saltador acelera só metade do que acelera o dos outros: como ele pula em cima do batalhão, recuar não adiantava.',
    'Quem tem os avisos no celular ligados recebe um lembrete às 21h quando ainda não jogou o desafio do dia ou não está em 1º.',
    'Uniforme Tempestade para o 1º do campeonato do desafio, a semana seguinte inteira (para o 2º, se o 1º já leva o Imperador).',
  ]],
  ['27/12/2026', [
    'Desafio do dia, a partir de 28/12: soldados acima de 300 ficam na reserva, entram no lugar de quem cai e contam nos pontos.',
    'Da Operação 230 em diante, os zumbis da estrada ficam mais resistentes e o chefão soca mais rápido, um pouco mais a cada 100 operações.',
  ]],
  ['25/12/2026', [
    'Passe de temporada: 30 níveis por mês, de graça, a partir de 1º de janeiro. O nível 30 de janeiro dá o uniforme Camuflado Ártico.',
    'Notificação no celular quando alguém passa você no ranking geral.',
    'No desafio do dia, o aviso de soldados a mais ou a menos agora compara com quem está em 1º (com o seu recorde, se o 1º for você).',
  ]],
  ['24/12/2026', [
    'Avisos no celular: quando alguém passar você no desafio do dia ou no prêmio semanal, e quando tiver prêmio esperando (o jogo pergunta antes).',
    'O barril do tanque não aparece mais depois do último portão, colado no chefão.',
    'Sniper mais forte nos zumbis: tiro com mais dano e que atravessa o escudo dos zumbis de escudo.',
  ]],
  ['23/12/2026', [
    'Uniforme novo, a Fênix, para o campeão do Desafio do Dia, a partir do desafio de 23/12.',
    'O Imperador agora vai para quem vencer mais operações na semana, e fica vestido a semana seguinte inteira.',
    'O avião do Ataque aéreo passa mais devagar, e os zumbis morrem quando as bombas caem em cima deles.',
  ]],
  ['22/12/2026', [
    'As dez primeiras operações ficaram com cara nova: horda gigante, soldados presos numa jaula, armas emprestadas, cão, tanque, nevasca e um chefão que levanta furioso na 5.',
    'O Desafio do Dia agora abre depois da Operação 10 (era 30), com o mesmo equipamento máximo para todo mundo.',
    'A primeira fase bônus no rio agora vem depois da Operação 5.',
    'Quem perde o 1º lugar do ranking SEMANAL também é avisado, com quantas vitórias faltam para voltar ao topo.',
    'Cão de guerra mais forte: morde com o dobro da força nos zumbis e no chefão (1% da vida dele por mordida; 1,5% com a especialização Ataque).',
    'Ranking SEMANAL com prêmio: quem fizer mais vitórias na semana ganha 30.000, 20.000 e 10.000 moedas (1º, 2º e 3º) quando ela fecha, domingo à meia-noite.',
    'O prêmio do campeonato semanal do Desafio do Dia dobrou: 30.000, 20.000 e 10.000 moedas para os três primeiros.',
    'Quem perde o 1º lugar do Desafio do Dia agora é avisado no menu, com quantos pontos precisa para voltar ao topo.',
    'Conta nova vai direto para o jogo: os avisos do menu só aparecem depois da primeira vitória.',
    'O ataque aéreo ganhou avião e as bombas caem uma atrás da outra.',
    'Carta nova Demolidor: dano dobrado em barris e portões por 12 segundos.',
    'Carta nova Caça-chefão: guardada até o chefão, dá 40% a mais de dano nele durante a luta.',
    'As cartas Perfurante e Escudo saíram do jogo.',
    'Quem joga em mais de um aparelho não perde mais progresso: vale sempre o mais adiantado, e o outro se atualiza sozinho ao voltar para o jogo.',
  ]],
  ['19/12/2026', [
    'Portão vermelho: para virar positivo, o batalhão precisa acertar todos os tiros desde que o portão entra no alcance. Da Operação 31 em diante, ele vira no máximo um quarto do tamanho (um -60 vai até +15).',
    'Zumbis mais resistentes da Operação 31 em diante e chefão mais forte da 51 em diante.',
    'Barril de arma com uma horda na frente ficou mais fácil de quebrar.',
    'Pesquisa rápida no menu: conte o que está achando do jogo e mande sugestões.',
    'A Sniper só aparece da Operação 30 em diante (antes vinha no começo e deixava fácil demais).',
    'A AK-47 voltou a aparecer nas operações altas.',
    'Criar uma conta ou entrar com outro login no mesmo aparelho não leva mais o progresso de quem estava antes: a conta nova começa do zero.',
  ]],
  ['18/12/2026', [
    'Farejador: a poça que ele limpa some na hora, sem o aviso "POÇA LIMPA".',
    'Ranking: as abas Estrelas e Moedas saíram.',
    'Ranking: o nome do Imperador (campeão do desafio de ontem) brilha, com reflexo vermelho e dourado e coroa reluzente.',
    'Farejador: o cão desarma metade das minas e das poças, uma sim, outra não (antes desarmava quase todas).',
    'Jogo mais leve quando há muita coisa na tela (batalhão grande, hordas e tiros): menos engasgos.',
    'Cão de guerra com quatro especializações: Ataque (de graça para quem já tem o cão), Resgate, Farejador e Guarda, à venda na aba Itens do quartel.',
    'Desafio do dia: cada dia sorteia cenário, chefão, armas, modificadores e a especialização do cão, mostrados antes do 3-2-1.',
    'Desafio do dia: comparação com a sua melhor tentativa do dia durante a partida e tela de vitória com colocação, quem está acima e o pote.',
    'Desafio do dia: o pote do campeão fica guardado até ele abrir o jogo, mesmo dias depois.',
    'Ranking: campeões dos últimos 7 dias na aba DESAFIO e a aba CAMPEONATO, com o campeonato semanal do desafio e prêmios para os três primeiros.',
    'Uniforme Imperador para o campeão do desafio no dia seguinte, coroa no ranking e troféu com o número de vitórias no desafio.',
  ]],
  ['17/12/2026', [
    'Botão do desafio do dia alinhado com o JOGAR também no navegador do computador.',
    'Desafio do dia: a operação de cada dia agora varia de verdade (antes, dias seguidos caíam em operações quase iguais).',
    'Cão de guerra agora morde o chefão também: 0,5% da vida dele a cada mordida.',
    'No rio, a orca do Cão de guerra é sempre preta e branca.',
    'Rio: a correnteza voltou a ser como na primeira versão, mais leve e com onda mais lenta.',
    'Tanque mais fraco: as bombas crescem metade do que cresciam, e cada tiro no chefão tira 0,8% da vida dele (era 1,5%).',
  ]],
  ['16/12/2026', [
    'O Cão de guerra mudou para a aba Itens do quartel, logo no topo.',
    'No rio, o Cão de guerra vai junto como uma orca.',
    'Cão de guerra: agora dá para dar um nome a ele (aba Itens do quartel), e ele fica dourado para quem comprou o uniforme Dourado.',
    'Desafio do dia igual para todos: todas as melhorias no máximo, itens de graça e o Cão de guerra, não importa a sua operação.',
  ]],
  ['15/12/2026', [
    'Sniper mais forte: 8 de dano por tiro (era 6).',
    'Rio: a correnteza balança o batalhão o tempo todo, mas mais de leve (e menos ainda com batalhão grande), para dar para controlar.',
    'Tanque mais forte: as bombas crescem com a operação e com as melhorias, e cada tiro no chefão tira 1,5% da vida dele.',
    'Lança-chamas mais forte: 25% mais dano e alcance maior.',
    'Menu com fundo novo: o batalhão com o uniforme Dourado.',
    'A Operação 5 ficou mais difícil: hordas maiores.',
  ]],
  ['14/12/2026', [
    'Da Operação 450 em diante, o portão azul antes do chefão dá +100.',
    'O jogo mudou de endereço: peteco-peteco.vercel.app (o antigo redireciona; entre com o mesmo login).',
    'Missões pagam mais nas fases altas: da Operação 100 em diante o prêmio cresce junto com o da vitória, e o dos desafios acompanha a meta a cada série nova.',
    'Itens um pouco mais baratos nas fases altas: da Operação 100 em diante sobem metade do que subiam (x1,5 na 200, x2 na 300).',
    'Quartel: aba ESTATÍSTICAS com zumbis e cachorros mortos, partidas, vitórias, chefões, maior batalhão, tempo de jogo e mais.',
    'Na neve, o lança-chamas e o laser ficam com a cor normal, e o xixi do cachorro fica amarelo bem clarinho.',
    'Desafio do dia: no fim, o botão JOGAR DE NOVO repete o desafio, e o cartão do começo lembra que dá para jogar quantas vezes quiser.',
    'Desafio do dia agora é por pontos: zumbis mortos, soldados vivos (10 cada) e bônus por matar o chefão rápido.',
    'Desafio do dia: no empate, fica na frente quem chegou primeiro àquele número de soldados.',
    'A fase bônus no rio agora vem direto como a próxima fase, sem botão separado.',
    'Desafio do dia: uma operação igual para todo mundo, que muda todo dia (a partir da Operação 30); cada vitória paga um pouco e enche um pote, e o 1º do dia leva o pote.',
    'Da Operação 100 em diante os itens ficam mais caros (o dobro na 200); as missões de itens pagam mais junto.',
    'Armas novas: Lança-chamas a partir da Operação 60 e Laser a partir da 100.',
    'Mascote: o Cão de guerra, na aba Visual do quartel, corre junto e morde os zumbis à frente.',
    'Eventos de fim de semana: todo sábado e domingo vale um bônus para todos (moedas em dobro, reforço inicial ou cartas turbinadas).',
    'Os zumbis vêm mais espalhados pela estrada: acabaram os trechos longos só com barris e cartas.',
    'A munição extra voltou: às vezes o segundo barril de arma repete a primeira arma.',
    'Pegar uma carta igual à que está ativa soma o tempo das duas.',
    'Portões azuis no meio da estrada: no máximo um por operação, de até +80.',
    'O portão azul do fim da estrada, antes do chefão, dá no máximo +80.',
    'Patentes mais espaçadas: Soldado 3 treinos, Cabo 8, Sargento 15, Tenente 24, Capitão 35, Major 48, Coronel 62, General 80 e Marechal 100.',
    'Como jogar: as patentes mostram quantos treinos cada uma pede.',
    'Na tela de LOGIN dá para trocar o seu nome de usuário (uma vez por hora); progresso e ranking continuam.',
    'O desafio de vencer operações paga mais (5.000 quando pede 100).',
    'Fase bônus no rio: a onda da correnteza agora leva 6 segundos para ir e voltar.',
  ]],
  ['13/12/2026', [
    'Com a Escopeta, os barris (inclusive o do tanque) ficam menos resistentes, porque ela alcança pouco e o barril passa rápido.',
    'É preciso entrar ou criar uma conta para jogar.',
    'Barril do tanque mais resistente: agora cresce com o seu batalhão.',
    'Fase bônus no rio: a correnteza vai e volta mais rápido.',
  ]],
  ['12/12/2026', [
    'Da Operação 200 em diante, os barris se ajustam ao tamanho do seu batalhão quando aparecem: os de soldado e os de arma não ficam mais impossíveis de quebrar.',
  ]],
  ['11/12/2026', [
    'Portão azul dá no máximo +100 soldados, e o vermelho pode tirar até 120 (antes eram 60).',
    'Quartel: nas melhorias, o que dá para treinar vem primeiro e o que já está no máximo fica embaixo.',
  ]],
  ['10/12/2026', [
    'Conquistas pagam moedas (de 200 a 10.000) quando são completadas; quem já tinha medalhas recebe o prêmio ao abrir o jogo. As que faltam ficam no topo da lista.',
    'Zumbis, cachorro zumbi e chefões redesenhados, com mais detalhes: costelas, sangue, dentes, chifres, ombreiras com espinhos e corrente.',
    'No cenário de neve, a rua fica coberta de neve, com montes nas beiradas, neve caindo e tiros pretos para aparecerem melhor.',
    'Floresta com trilha de terra, folhas no chão e folhas caindo; base militar com pista de concreto, faixas zebradas nas beiradas e cinzas no ar.',
    'O nome de usuário do login pode ter espaço entre as palavras e até 20 caracteres.',
    'Quem usa o uniforme Dourado aparece no ranking com o nome numa moldura dourada brilhante.',
    'Emblema de patente no estilo do Exército ao lado de cada nome no ranking, no menu e no quartel: divisas para os praças e platinas com estrelas para os oficiais.',
    'No ranking, os números do 4º lugar em diante ficaram verde claro; ouro, prata e bronze só para os três primeiros.',
    'Correnteza da fase bônus no rio mais forte.',
    'No rio, os soldados flutuam em boias, os barris vêm em jangadas, os zumbis nadam e o chefão não aparece mais no fim.',
    'Botão SOM no menu: dá para tirar o som de cada grupo separado (armas, explosões, cachorro e zumbis, e jogo).',
    'Zumbi morrendo não faz mais barulho.',
    'A carta Fogo agora se chama Dano extra.',
    'O desafio de vencer operações com 3 estrelas paga bem mais (10.000 na série 5).',
    'Item novo: Velocidade, o batalhão corre 3x mais rápido por 2 segundos.',
    'Conquistas: 13 medalhas que ficam para sempre (veja na aba Conquistas do Quartel); o total aparece no ranking ao lado do nome.',
    'Baú: toda operação vencida com 3 estrelas abre um baú com moedas ou itens.',
    'Perdeu com o chefão quase morto? A tela mostra FALTOU POUCO! e quanto de vida ele tinha.',
    'Zumbis novos nas fases altas: Cuspidor (a partir da 140), que joga gosma de longe, e Morcego zumbi (a partir da 150), que voa em zigue-zague.',
    'Cenários novos a cada 50 operações, cada um com uma regra: neve (51 a 100, o gelo faz virar mais devagar), floresta (101 a 150, as armas alcançam menos) e base militar (151 a 200, minas no chão).',
    'Chefões novos a partir da 150: Saltador, que pula em cima do batalhão; Blindado, que só toma dano cheio quando para para socar; e Divisor, que solta dois brutamontes na metade da vida.',
    'A barra do chefão mostra qual é (Brutamontes, Invocador ou Corredor), o que ele faz e se solta cachorros; no rio ela não aparece mais.',
    'O jogo agora se chama só Peteco.',
    'Armas mais variadas: cada tentativa sorteia armas diferentes na estrada, e a arma de escolha ao lado da primeira pode ser Sniper ou Escopeta.',
    'Carta Elite renovada: agora junta Dano extra e Fúria por 12 segundos, ficou dourada, aparece menos (4% por nível de Carta rara, em cada portão de cartas) e nunca vem junto com Dano extra ou Fúria.',
    'No rio, os zumbis viraram peixes zumbis, e os grandes (brutamontes e gordão) viraram tubarões.',
    'Sniper com som de tiro gravado, um disparo de cada vez e mais espaçado.',
    'Operações que tinham saído pesadas demais (como a 149) ficaram no nível das vizinhas.',
  ]],
  ['09/12/2026', [
    'Sons novos: tiros com estalo, corpo e eco, mais cheios com esquadrão grande; latido de cachorro gravado de verdade; sem o bip a cada acerto.',
    'Jogue sem login: a conta continua salvando na nuvem e colocando você no ranking, e o jogo convida a criar uma a cada 5 vitórias.',
    'Prêmio diário: abra o jogo todo dia; os prêmios sobem até o 7º dia seguido.',
    'Treinos e patentes: melhoria no máximo vira TREINAR, e o mérito sobe a patente de Recruta a Marechal. Ranking ganhou a aba Mérito.',
    'Fase bônus no rio depois das Operações 15, 25, 35..., sem chefão, com correnteza e o triplo de moedas.',
    'Uniforme Dourado virou armadura de ouro polido, com visor brilhando e faíscas.',
    'Histórico de atualizações aqui no Como jogar.',
    'Aviso com o passo a passo para instalar o jogo como app.',
    'Barril da mesma arma que você já tem dá munição extra (+50% de tiros).',
    'Ataque aéreo tira 10% da vida do chefão; granada maior e jogada em cima do chefão.',
    'Kit médico devolve metade de todas as perdas da fase e não é gasto se não houver ninguém para devolver.',
    'Da Operação 30 em diante, duas armas na estrada antes do tanque.',
    'Missões: 3 estrelas seguidas pede 4 fases e paga o dobro; a de itens pede 40 e paga 3.000.',
    'Cachorros do chefão saem ao lado dele, mordem pelo menos uma vez e ficaram mais fracos. O cachorro da estrada ficou mais resistente.',
    'Barra do chefão mostra a porcentagem de vida.',
    'Depois da Operação 30 a dificuldade sobe aos poucos.',
    'O jogo agora se chama Batalhão Peteco, com ícone novo.',
    'Botões dos itens no meio da lateral, VOLTAR no alto das telas e zumbi morto sem mancha verde.',
  ]],
  ['08/12/2026', [
    'Ranking online e login com usuário e senha, com o progresso salvo na nuvem.',
    'Temporada nova: todo mundo recomeçou da Operação 1.',
    'O jogo se atualiza sozinho quando você volta ao menu.',
    'Missões diárias e desafios em séries.',
    'Sniper virou a caçadora: atravessa a horda inteira e vale 3x no chefão.',
    'Itens (Granada, Ataque aéreo, Kit médico), melhorias novas, uniformes e missões no quartel.',
    'Cachorro zumbi com poças radioativas, e chefões que soltam cachorros.',
    'Pelotões: cada 10 soldados viram um soldado grande.',
    'Escopeta mais rápida e forte no portão.',
    'Tela Como jogar.',
    'O cartão de regras espera INICIAR OPERAÇÃO.',
    'Barril de arma fica mais resistente conforme o seu esquadrão.',
    'Brutamontes leva 5 soldados, Gordão vira 6 pequenos e a explosão pesa mais no centro.',
    'Armas maiores em cima dos barris, com o nome.',
  ]],
  ['06/12/2026', [
    'Quartel com moedas e melhorias.',
    'Regras da operação a partir da 30 (Noite, Horda dupla, Corredores e outras).',
    'Cartas na pista para escolher bônus.',
  ]],
  ['25/11/2026', [
    'Escopeta 12.',
    'Efeitos e sons próprios para cada arma.',
    'Rua mais larga, com armas só nas faixas dos lados.',
  ]],
  ['22/11/2026', [
    'O jogo abre mesmo com internet lenta.',
    'O chefão precisa destruir o tanque primeiro.',
    'Da Operação 60 em diante, os socos do chefão pesam mais.',
  ]],
  ['20/11/2026', [
    'Armas sorteadas de novo a cada tentativa.',
    'Animação do canhão do tanque.',
    'Ajustes no chefão das fases altas.',
  ]],
  ['19/11/2026', [
    'Porcentagem do caminho no topo da tela.',
    'Tanque aliado a partir da Operação 30.',
    'Contagem 3-2-1-VAI antes de cada partida.',
    'Aviso de arma nova à frente.',
    'Toda operação termina com um portão azul.',
    'A cada 20 zumbis abatidos, ganha um soldado.',
    'Dá para recuar e avançar na luta com o chefão.',
  ]],
]);
