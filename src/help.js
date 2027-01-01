// Contents of the "Como jogar" screen. Built from the game tables, so numbers and names never go out of date.
import {
  WEAPONS, WEAPON_ORDER, ZOMBIES, CARDS, CARD_FROM_LEVEL, MODIFIERS, MODIFIER_FROM_LEVEL, MODIFIER_TWO_FROM, ITEMS, UPGRADES,
  DOG, TANK, SHOTGUN_FROM_LEVEL, SNIPER_FROM_LEVEL, BOSS_MINIONS, KILL_REWARD, PLATOON, BOSS_KINDS, COINS, DAILY_MISSIONS, LONG_MISSIONS,
  PASS, TRAINING, RANKS, STREAK, BONUS, SPITTER_FROM, BAT_FROM, NEW_BOSSES_FROM, BOSS_SPECIALS, THEMES, THEME_BLOCK, ACHIEVEMENTS, WEEKEND_EVENTS, HOLIDAYS, HOSTAGES, VEHICLE, MAP, PET, PET_SPECS, WEAPON_FROM, ITEM_PRICE, DAILY, CHAMP,
} from './config.js';

const WEAPON_TEXT = {
  rifle: 'A arma do começo. Tiro simples e de longe.',
  smg: 'Atira o dobro de rápido que o fuzil, com dano menor.',
  sniper: `A caçadora: tiro lento e forte, que atravessa a horda inteira e o escudo dos zumbis de escudo, vai mais longe que todas e é a mais forte no chefão. Fraca em barril e portão. Da Operação ${SNIPER_FROM_LEVEL} em diante, nas fases ímpares, aparece ao lado de outra arma: quebrou uma, a outra some.`,
  bazooka: 'Foguete que explode e acerta vários zumbis de uma vez.',
  ak47: 'Rajada pesada que atravessa 2 zumbis. Aparece a partir da Operação 20.',
  minigun: 'Chuva de balas sem parar. Aparece a partir da Operação 25.',
  flame: `Jato de fogo de alcance curto que queima até ${WEAPONS.flame.pierce} zumbis de uma vez. Aparece a partir da Operação ${WEAPON_FROM.flame}.`,
  laser: `Raio que atravessa a horda inteira, de longe, e num alvo só bate um pouco mais que a minigun. Aparece a partir da Operação ${WEAPON_FROM.laser}.`,
  shotgun: `Seis chumbos em leque, o maior dano por tiro, mas só de perto. Da Operação ${SHOTGUN_FROM_LEVEL} em diante, nas fases pares, aparece ao lado de outra arma: quebrou uma, a outra some.`,
};
const ZOMBIE_TEXT = {
  walker: ['Zumbi comum', 'Anda devagar em linha reta. Se encostar, leva um soldado junto.'],
  runner: ['Corredor', 'Mais fraco, mas corre muito. Atire cedo.'],
  brute: ['Brutamontes', `Grande e resistente. Se encostar, leva ${ZOMBIES.brute.kills} soldados.`],
  shield: ['Zumbi de escudo', 'O escudo segura os tiros antes de ele começar a se machucar.'],
  bomber: ['Zumbi-bomba', 'Pisca laranja. Explode quando morre: quem está no meio da explosão perde mais soldados, quem está na borda perde menos. Mate de longe.'],
  fatty: ['Gordão', `Quando morre, se divide em ${ZOMBIES.fatty.splits} zumbis pequenos.`],
  mini: ['Zumbi pequeno', 'Sai do Gordão. Fraco e rápido.'],
  spitter: ['Cuspidor', `Aparece a partir da Operação ${SPITTER_FROM}. De longe, cospe uma gosma que cai onde o esquadrão vai estar: quem estiver ali morre. Mude de lado quando ele cuspir.`],
  bat: ['Morcego zumbi', `Aparece a partir da Operação ${BAT_FROM}. Voa rápido em zigue-zague; é fraco, mas difícil de acertar.`],
  dog: ['Cachorro zumbi', `Aparece em algumas fases a partir da Operação ${DOG.fromLevel}. Entra correndo em zigue-zague e deixa poças de xixi radioativo. Pisar numa poça custa ${DOG.puddleKills} soldados. Mate ele logo e desvie das poças.`],
};
const BOSS_TEXT = {
  brute: ['Brutamontes', 'O clássico: vai até o esquadrão e soca sem parar.'],
  summoner: ['Invocador', 'Chama zumbis que saem na frente dele e correm direto para os soldados.'],
  charger: ['Corredor', 'Chega bem mais rápido.'],
  jumper: ['Saltador', `Da Operação ${NEW_BOSSES_FROM} em diante. A cada ${BOSS_SPECIALS.jumper.every} segundos pula em cima do esquadrão, e a queda derruba os soldados em volta. Recue quando ele pular.`],
  armored: ['Blindado', `Da Operação ${NEW_BOSSES_FROM} em diante. Enquanto anda, a armadura segura ${Math.round((1 - BOSS_SPECIALS.armored.armor) * 100)}% do dano; quando para para socar, toma dano cheio.`],
  splitter: ['Divisor', `Da Operação ${NEW_BOSSES_FROM} em diante. Quando chega à metade da vida, solta dois brutamontes que correm para os soldados.`],
};
const ITEM_NOTE = (it) => `${it.tip}. Custa ${it.cost} moedas até a Operação ${ITEM_PRICE.from}, e fica ${(ITEM_PRICE.perLevel * 100).toLocaleString('pt-BR')}% mais caro a cada operação depois dela; até ${it.perRun} por fase.`;

export function helpSections() {
  return [
    { id: 'basics', title: 'O básico', entries: [
      { name: 'Mover', text: 'Arraste o dedo para os lados. O esquadrão corre e atira sozinho.' },
      { name: 'Objetivo', text: 'Chegue ao fim da estrada com o maior esquadrão possível e derrote o chefão.' },
      { name: 'Mapa da campanha', text: `O botão MAPA do menu mostra a estrada das operações passando pelos cenários, onde você está e onde estão os outros jogadores. A cada ${MAP.every} operações há um marco: vencer a operação do marco abre um baú sorteado, que pode dar moedas, um prêmio grande de moedas ou ${MAP.items} itens.` },
      { name: 'Fase bônus no rio', text: `Depois das Operações ${BONUS.first}, ${BONUS.first + BONUS.every}, ${BONUS.first + 2 * BONUS.every} e assim por diante, a próxima fase é uma fase extra no rio (vem direto, ao tocar em JOGAR ou PRÓXIMA OPERAÇÃO), antes da operação seguinte. Não tem chefão: chegou ao fim, venceu. Uma correnteza balança o esquadrão de um lado para o outro, então mire um pouco contra ela. Lá os zumbis são peixes zumbis (os grandes viram tubarões), mais fracos, e a vitória paga ${BONUS.pay} vezes o que a operação pagaria. É uma tentativa só.` },
      { name: 'As dez primeiras operações', text: 'Cada uma traz uma novidade, e algumas emprestam só naquela estrada o que vem de vez mais para a frente: um ataque aéreo na 1, o Laser na 3 e na 10, o Cão de guerra na 4 e na 10, o Lança-chamas na 6, o tanque na 7 e na 10. O que é emprestado não gasta o seu estoque. Na 5, o chefão cai e levanta furioso: arraste para baixo e recue, porque o batalhão continua atirando enquanto anda para trás.' },
      { name: 'Estrelas', text: 'Comparam os soldados que chegam vivos ao fim com o maior esquadrão que você teve na fase: 70% ou mais dá 3 estrelas, 35% ou mais dá 2, menos que isso dá 1. Mais estrelas, mais moedas.' },
      { name: 'Soldado de graça', text: `A cada ${KILL_REWARD} zumbis abatidos, um soldado novo entra no esquadrão.` },
      { name: 'Pelotões', text: `Com muitos soldados, cada ${PLATOON.size} viram um soldado grande. Ele vale e atira como ${PLATOON.size}. Zumbi tira um soldado por vez, barril até ${PLATOON.areaKills}, e explosão mais no centro dela e menos na borda.` },
    ] },
    { id: 'road', title: 'Na estrada', entries: [
      { name: 'Barril com número', text: 'O número é a vida do barril. Atire até quebrar para ganhar os soldados ou a arma de cima. Se o esquadrão bater num barril inteiro, perde soldados.' },
      { name: 'Portão azul', text: 'Soma soldados. Atirar nele aumenta o número.' },
      { name: 'Portão vermelho', text: 'Tira soldados. Atirar nele diminui o estrago e pode até virar azul. Ou desvie pelo outro lado.' },
      { name: 'Reféns', text: `Da Operação ${HOSTAGES.from} em diante, algumas estradas têm uma jaula de reféns guardada por ${HOSTAGES.guards} zumbis parados na frente dela (a placa mostra quantos guardas faltam). Mate todos os guardas antes de chegar na jaula e os reféns entram no batalhão; chegue com algum guarda de pé e eles se perdem. A jaula não leva tiro e não machuca ninguém.` },
      { name: 'Caminhão', text: `Da Operação ${VEHICLE.from} em diante, algumas estradas têm um barril com um caminhão em cima. Quebrado, aparece o botão CAMINHÃO: toque quando quiser, na estrada, e por ${VEHICLE.seconds} segundos o batalhão atropela todo zumbi no caminho e passa por barris, minas e poças sem perder ninguém, mas ninguém atira. Guarde para a horda mais grossa.` },
      { name: 'Tanque', text: `Da Operação ${TANK.fromLevel} em diante, o último barril de arma traz um tanque aliado que atira bombas (mais fortes quanto mais alta a operação; no chefão, cada bomba tira ${(TANK.bossShare * 100).toLocaleString('pt-BR')}% da vida dele), mas os zumbis ficam mais rápidos enquanto ele existe.` },
    ] },
    { id: 'weapons', title: 'Armas', entries: [...WEAPON_ORDER, 'shotgun'].map((id) => ({ name: WEAPONS[id].label, text: WEAPON_TEXT[id] })) },
    { id: 'zombies', title: 'Zumbis', entries: Object.keys(ZOMBIES).map((id) => ({ name: ZOMBIE_TEXT[id][0], text: ZOMBIE_TEXT[id][1] })) },
    { id: 'boss', title: 'Chefão', entries: [
      { name: 'No fim da estrada', text: 'O chefão vem até o esquadrão e soca. Arraste para cima e para baixo para recuar e ganhar tempo atirando. A barra de vida mostra qual chefão é, o que ele faz e se solta cachorros.' },
      ...Object.keys(BOSS_TEXT).map((id) => ({ name: BOSS_TEXT[id][0], text: BOSS_TEXT[id][1] })),
      { name: 'Chefão com cachorros', text: `A partir da Operação ${DOG.bossFrom}, alguns chefões soltam até ${DOG.bossMax} cachorros zumbi durante a luta, um a cada ${DOG.bossEvery} segundos. Eles correm direto para os soldados e sempre mordem pelo menos uma vez (cada mordida leva ${BOSS_MINIONS.dogBite}); depois ficam mordendo até você matar.` },
    ] },
    { id: 'cards', title: `Cartas (a partir da Operação ${CARD_FROM_LEVEL})`, entries: [
      { name: 'Como pegar', text: 'Um portão colorido dividido em painéis: passe pelo painel da carta que você quer. Pegar uma carta igual a uma que ainda está valendo soma o tempo e também o bônus enquanto as duas valem (o chip mostra x2).' },
      ...Object.values(CARDS).map((c) => ({ name: c.label, text: c.rare ? `${c.tip}. Carta rara: só aparece com a melhoria Carta rara.` : c.tip })),
    ] },
    { id: 'modifiers', title: 'Regras da operação', entries: [
      { name: 'Cenários', text: `A cada ${THEME_BLOCK} operações o cenário muda: deserto e cidade, depois ${['snow', 'forest', 'base'].map((t) => `${THEMES[t].label.toLowerCase()} (${THEMES[t].rule.toLowerCase()})`).join(', ')}, e o ciclo recomeça. A regra do cenário aparece no cartão antes do 3-2-1.` },
      { name: 'Modificadores', text: `A partir da Operação ${MODIFIER_FROM_LEVEL}, cada fase tem uma regra especial (duas a partir da ${MODIFIER_TWO_FROM}), mostrada antes do 3-2-1. Cada uma dá +${Math.round(COINS.modifierBonus * 100)}% de moedas se você vencer.` },
      ...Object.values(MODIFIERS).map((m) => ({ name: m.label, text: m.tip })),
    ] },
    { id: 'items', title: 'Itens', entries: [
      { name: 'Como usar', text: 'Compre no Quartel. Durante a fase, toque no botão do item no canto da tela.' },
      ...Object.values(ITEMS).map((it) => ({ name: it.label, text: ITEM_NOTE(it) })),
    ] },
    { id: 'barracks', title: 'Quartel', entries: [
      { name: 'Moedas', text: 'Toda vitória paga moedas (mais com 3 estrelas e com modificadores) e, por cima, o preço dos itens de uma partida (3 granadas, o ataque aéreo, o kit médico e a velocidade), então vencer sempre cobre os itens gastos. Derrota paga um pouco, pelo caminho feito.' },
      ...Object.values(UPGRADES).map((u) => ({ name: u.label, text: u.from ? `${u.tip}. Libera na Operação ${u.from}.` : u.tip })),
      { name: 'Treinos e patentes', text: `Quando ${TRAINING.ids.map((id) => UPGRADES[id].label).join(', ').replace(/, ([^,]*)$/, ' e $1')} chegam ao máximo, dá para TREINAR sem limite: cada treino dá +${Math.round(TRAINING.step * 100)}% e custa ${Math.round((TRAINING.growth - 1) * 100)}% mais que o anterior. Cada treino vale 1 ponto de mérito, e o mérito define a sua patente. Treinos somados (de todas as melhorias) para cada uma: ${RANKS.map(([n, m]) => (m ? `${n} (${m} ${m === 1 ? 'treino' : 'treinos'})` : `${n} (começo)`)).join(', ')}. A patente aparece no menu e no ranking, que tem uma aba de Mérito. Como as melhorias, os treinos deixam os inimigos um pouco mais fortes.` },
      { name: PET.label, text: `Mascote comprado uma vez na aba Itens do quartel (${PET.cost.toLocaleString('pt-BR')} moedas): corre ao lado do batalhão e morde o zumbi mais perto à frente, com a força de ${PET.soldiers} soldados atirando; na luta, sem zumbis por perto, morde o chefão e tira ${(PET.bossShare * 100).toLocaleString('pt-BR')}% da vida dele a cada mordida. Dá para levar ou deixar no quartel e dar um nome a ele. No rio, vai junto como uma orca. Ele usa uma especialização por vez, trocada de graça entre as partidas: Ataque vem com ele; as outras custam ${PET_SPECS.rescue.cost.toLocaleString('pt-BR')} moedas cada.` },
      ...Object.values(PET_SPECS).map((sp) => ({ name: `Cão de guerra: ${sp.label}`, text: `${sp.tip} ${sp.perks.join('. ')}.` })),
      { name: 'Visual', text: 'Uniformes novos para o esquadrão. Só muda a aparência; o Dourado brilha em campo com armadura de metal polido e faíscas, e deixa o seu nome dourado no ranking.' },
      { name: 'Prêmio diário', text: `Na primeira vez que você abre o jogo no dia, ganha o prêmio do dia. Os prêmios sobem até o ${STREAK.length}º dia seguido (o último dá moedas e um ataque aéreo) e depois recomeçam. Ficou um dia sem abrir, volta para o dia 1. As moedas crescem com a sua operação.` },
      { name: 'Login', text: 'É com ele que você joga e aparece no ranking. O progresso fica salvo na nuvem: dá para jogar no celular e no computador com o mesmo usuário, e vale sempre o mais adiantado. Sem internet também dá: o que você jogar sobe quando ela voltar.' },
      { name: 'Missões', text: `Todo dia aparecem ${DAILY_MISSIONS} missões diárias novas. O prêmio cresce com a sua operação: pequeno no começo, cheio a partir da 100. Os ${LONG_MISSIONS} desafios são mais difíceis e pagam bem mais; ficam até serem feitos, e quando acabam todos vem uma série nova, mais difícil. Veja na aba Missões do Quartel.` },
      { name: 'Desafio do dia', text: `Depois de vencer a Operação ${DAILY.from}, aparece no menu o desafio do dia: uma fase igual para todo mundo, que muda à meia-noite de Brasília. Cada dia sorteia a operação (entre a ${DAILY.minOp} e a ${DAILY.maxOp}), o cenário, o chefão (qualquer um dos seis), as armas (inclusive Laser e Lança-chamas), os modificadores e a especialização do Cão de guerra, emprestada a todos naquele dia; o cenário e o chefão nunca repetem os do dia anterior. O cartão antes do 3-2-1 mostra tudo isso. Todo mundo joga nas mesmas condições: todas as melhorias no máximo, sem treinos, com os itens de graça (sem gastar os seus) e o Cão de guerra. Dá para tentar quantas vezes quiser: a 25%, 50% e 75% do caminho e na chegada ao chefão, aparece quantos soldados e zumbis você tem a mais ou a menos que quem está em 1º no dia (ou que a sua melhor tentativa, se o 1º for você; verde melhor, vermelho pior). No desafio, os soldados que passam de 300 ficam na reserva (o número ao lado do contador, como "300 +30"): eles entram no lugar de quem cai e contam nos pontos do fim. Cada vitória paga a quem venceu ${Math.round(DAILY.playerShare * 100)}% das moedas de uma vitória daquela operação, e o resto, de qualquer jogador, vai para o pote do dia; e quando o dia acaba quem está em 1º na aba DESAFIO do ranking (mais pontos: cada zumbi morto vale ${DAILY.points.kill}, cada soldado vivo no fim vale ${DAILY.points.soldier}, e matar o chefão rápido dá até ${DAILY.points.boss}, ${DAILY.points.bossPerSecond} a menos por segundo de luta; no empate, quem chegou primeiro àquela pontuação) leva o pote inteiro, que fica guardado até a próxima vez que abrir o jogo, mesmo dias depois. A tela de vitória mostra seus pontos, sua colocação, quanto falta para passar quem está logo acima e o pote. Na aba DESAFIO do ranking dá para ver os campeões dos últimos 7 dias. Não muda a sua operação.` },
      { name: 'Campeonato da semana', text: `De segunda a domingo, cada desafio do dia dá pontos pela colocação final: 1º ${CHAMP.points[0]}, 2º ${CHAMP.points[1]}, 3º ${CHAMP.points[2]}, 4º ${CHAMP.points[3]}, 5º ${CHAMP.points[4]}, do 6º ao 10º ${CHAMP.top10}, do 11º ao 20º ${CHAMP.top20} e ${CHAMP.rest} para quem venceu o desafio e ficou mais atrás. Valem os seus ${CHAMP.best} melhores dias, então dá para competir sem jogar todos. Empate: mais 1º lugares, depois mais 2º, depois mais 3º, depois quem chegou primeiro à pontuação. Fecha domingo à meia-noite de Brasília, e os três primeiros ganham ${CHAMP.prizes.map((c) => c.toLocaleString('pt-BR')).join(', ').replace(/, ([^,]*)$/, ' e $1')} moedas, pagas na próxima vez que abrirem o jogo. Veja na aba CAMPEONATO do ranking.` },
      { name: 'Uniformes de campeão', text: 'Só visuais, vêm vestidos e dá para trocar no Quartel, aba Visual. Fênix (armadura branca e laranja com asas de fogo): o 1º do desafio do dia veste no dia seguinte. Imperador (preto e dourado, com coroa): quem vence mais operações na semana veste a semana seguinte inteira. Tempestade (preta com azul elétrico e raios): o 1º do campeonato do desafio veste a semana seguinte inteira; se ele também levou o Imperador, a Tempestade vai para o 2º do campeonato. Quem ganha o Imperador ou a Tempestade usa ele a semana toda, e a Fênix espera. No ranking, cada um aparece com a sua moldura no nome. Cada vitória no desafio do dia conta para sempre no troféu ao lado do nome.' },
      { name: 'Passe de temporada', text: `A partir de ${PASS.from.slice(5)}/${PASS.from.slice(0, 4)}, todo mês tem um passe de ${PASS.levels} níveis, de graça. Vitória dá ${PASS.xp.win} pontos e mais ${PASS.xp.star} por estrela a mais, missão do dia dá ${PASS.xp.dailyMission}, missão de desafio ${PASS.xp.longMission} e o desafio do dia vencido ${PASS.xp.dailyWin} (uma vez por dia). Cada nível tem ${PASS.perLevel} pontos e dá moedas, itens ou um enfeite; o nível ${PASS.levels} dá o uniforme do mês, que nunca mais volta. No dia 1º começa de novo. Toque em PASSE no menu.` },
      { name: 'Eventos de fim de semana', text: `Todo sábado e domingo vale um evento para todos, um diferente a cada fim de semana: ${Object.values(WEEKEND_EVENTS).map((e) => `${e.label} (${e.text.toLowerCase()})`).join('; ')}. Ele aparece no menu. Em datas especiais vale um evento próprio, em qualquer dia da semana: ${Object.values(HOLIDAYS).map((e) => `${e.label} (${e.text.charAt(0).toLowerCase()}${e.text.slice(1)})`).join('; ')}` },
      { name: 'Baú', text: 'Toda operação vencida com 3 estrelas abre um baú: metade das vezes dá moedas (de uma a duas vitórias de 1 estrela daquela operação), na outra metade um item, às vezes dois.' },
      { name: 'Conquistas', text: `${Object.keys(ACHIEVEMENTS).length} medalhas que ficam para sempre, e cada uma paga moedas uma vez: ${Object.values(ACHIEVEMENTS).map((a) => `${a.label} (${a.text.toLowerCase()}, ${a.reward.toLocaleString('pt-BR')} moedas)`).join('; ')}. Veja quais faltam na aba Conquistas do Quartel; o total aparece ao lado do seu nome no ranking.` },
    ] },
  ];
}
