# Esquadrão Z

Jogo PWA para celular (pt-BR): um esquadrão corre sozinho por uma estrada atirando; o jogador arrasta para os lados. Barris com número dão soldados ou armas, portões somam ou subtraem soldados, hordas de zumbis vêm na direção do esquadrão e um chefão espera no fim de cada "Operação N". O jogo foi inspirado no minijogo de corrida do Last War, mas o nome, a arte e as fases são próprios.

O dono do projeto fala português e pede ajustes de jogabilidade em linguagem informal. Responda em português.

## Como trabalhar

- Sem build: o navegador carrega os arquivos do repositório como estão. Publicar é fazer push na `main`; a Vercel (`mobcontrol-six.vercel.app`) faz o deploy sozinha.
- `npm install` uma vez, depois `npm test` (node --test, ~160 testes). Rodar local: `npm run serve` → http://localhost:5173 (`?debug`, `?level=N`, `?soldiers=N`, `?demo`; só funcionam em localhost, ver `src/flags.js`). As tabelas do `src/config.js` são congeladas (`deepFreeze`) para não serem alteradas pelo console.
- Regras do jogo têm teste antes do código (TDD). Ajustes só de números não precisam de teste novo, mas `npm test` tem que passar.
- Depois de mexer na dificuldade, conferir com o piloto automático: `node --input-type=module -e "..."` usando `createGame`, `stepGame`, `autopilot` e `generateLevel` (ver `tests/balance.test.js`). Ele deve vencer as Operações 1 a 3; nas fases altas, algumas derrotas são esperadas.
- Arquivo novo em `src/`, `css/`, `icons/` ou `vendor/` precisa entrar em `ASSETS` no `sw.js`; o teste avisa se faltar.
- Commit com mensagem curta em inglês (`tune: ...`, `feat: ...`, `fix: ...`) e push na `main`, a não ser que peçam outra coisa.

## Onde mexer

| Quero mudar | Arquivo |
|---|---|
| Velocidades, armas, zumbis, chefão, tanque, portões | `src/config.js` |
| Cachorro zumbi e poças | `src/config.js` (`DOG`), `runDog` e `stepOnPuddles` em `src/sim.js` |
| Upgrades do quartel, moedas, modificadores, cartas | `src/config.js` (`UPGRADES`, `COINS`, `UPGRADE_TOUGHNESS`, `MODIFIERS`, `CARDS`) e `src/progress.js` |
| Itens de uso na partida, missões, visual do esquadrão | `src/config.js` (`ITEMS`, `MISSIONS`, `SKINS`), `useItem` em `src/sim.js`, `applyRun`/`buyItem`/`buySkin` em `src/progress.js` |
| Fases: tamanho, barris (vida máx. `maxBarrelHp`), hordas, portões, onde aparecem armas e tanque | `src/level.js` (objeto `DIFFICULTY` no topo e `generateLevel`) |
| Regras: tiros, colisões, portões, chefão socando, tanque | `src/sim.js` (simulação pura, sem DOM) |
| Modelos 3D, cenário, efeitos, números nos barris | `src/render/` |
| HUD, menus, contagem regressiva, estrelas | `index.html`, `css/style.css`, `src/ui.js`, `src/main.js` |
| Tela Como jogar (ajuda) | `src/help.js` (montada a partir das tabelas do `config.js`; o teste exige que toda arma, zumbi, carta, modificador, item e melhoria esteja explicado) |
| Som e vibração | `src/audio.js`, `src/device.js`, mapa `FEEDBACK` em `src/main.js` |
| PWA (offline, instalação) | `sw.js`, `manifest.webmanifest`, `src/pwa.js` |
| Ranking online | `api/_rank.js` (regras, validação, Redis), `api/score.js` e `api/top.js` (funções da Vercel), `src/ranking.js` (cliente), `recordRun`/`rankingScore` em `src/progress.js` |
| Contas e progresso na nuvem | `api/_account.js` (cadastro, login, sessão, save), `api/account.js` (função da Vercel), `src/account.js` (cliente), `persist`/`syncFromCloud` em `src/main.js`, `pickSave`/`normalizeSave` em `src/storage.js` |

## Decisões já tomadas com o dono (não desfazer sem pedir)

- Primeiro barril: 1 soldado, vida 4. Primeiro portão vermelho: -(4 + operação).
- Tiro no portão vale 1 ponto com até 6 soldados e menos conforme o esquadrão cresce (`GATE_FULL_SQUAD`).
- Zumbis andam reto, sem convergir para o esquadrão (`ZOMBIE_HOMING = 0`), e avançam desde o início da fase.
- Até a Operação 19 a fase começa com mais barris antes da primeira horda; da 20 em diante o começo é curto.
- Armas fortes no meio (45%) e perto do fim (75%) da estrada; da Operação 25 em diante a primeira fica em 30%. Quando um barril de arma chega a 35 do esquadrão, a vida dele sobe para 1,5 s do fogo total do esquadrão daquele momento (`WEAPON_BARREL`), para não pegar arma sem querer; o número nunca baixa.
- Escopeta 12 (`shotgun`): 6 chumbos em leque, maior dano por tiro, alcance curto (9), 2,5 tiros por segundo. Como chega perto do portão com pouco tempo de tiro, cada chumbo vale 3x no portão (`gateBoost`); o chefão é dimensionado para 75% dos chumbos (`bossShare`), porque parte do leque erra. Com isso ela vence o chefão tanto quanto a outra arma. Da Operação 6 em diante, nas fases pares, aparece ao lado da primeira arma; quebrou um barril do par, o outro some. O piloto automático sempre escolhe a outra.
- Sniper (`sniper`): a caçadora. Lenta (0,9 tiro/s), mas atravessa a horda inteira (`pierce` 99), tem o maior alcance (32) e vale 3x no chefão (`bossBoost`); fraca em barril e portão. No sorteio normal só aparece até a Operação 29; da 30 em diante (`SNIPER_FROM_LEVEL`), nas fases ímpares, vem ao lado da primeira arma como escolha (a Escopeta fica nas pares). Com o piloto forçado a pegá-la, vence tanto quanto com a outra arma (18 contra 19 de 60 fases). O piloto normal sempre escolhe a outra.
- AK-47 a partir da 20, minigun a partir da 25. Da 30 em diante, o último barril de arma traz **um** tanque aliado, e os zumbis ficam 60% mais rápidos enquanto ele existe.
- O chefão vai até o batalhão, para e soca (8 por segundo); nunca passa reto. Três chefões que se revezam a cada 5 operações.
- Cenário alterna entre deserto (fases ímpares) e cidade em ruínas (fases pares).
- Contagem 3-2-1-VAI antes de cada partida; porcentagem do caminho no HUD. Fase com modificador para no cartão de regras até tocar em INICIAR OPERAÇÃO; só então começa a contagem.
- Moedas: vitória paga (10 + 0,4 x operação) x estrelas (1, 1,5 ou 2), +20% por modificador (na Operação 130 com 3 estrelas e 2 modificadores: 174); derrota paga um pouco pelo caminho feito. Saves antigos ganham 10 moedas por operação já vencida. Rodadas com `?level`, `?soldiers` ou `?demo` não pagam.
- Quartel (abas Melhorias, Itens, Visual, Missões). Melhorias: Dano, Cadência, Recrutas, Blindagem do tanque, Arsenal (começa com Metralhadora), Cartas duradouras (+20% de duração por nível), Mais opções (3 opções nas cartas desde a 8) e Carta rara (+10% por nível de trocar uma opção pela carta Elite, +50% de soldados; a fase nunca coloca a Elite sozinha). Para os upgrades não deixarem tudo fácil, barris, zumbis e chefão ficam (dano x cadência)^0,9 mais fortes (`UPGRADE_TOUGHNESS`).
- Modificadores: um por operação a partir da 30, dois a partir da 80 (Noite, Horda dupla, Corredores, Explosivos, Sem ajuda, Chefão gigante), mostrados num cartão antes do 3-2-1. Na Noite há neblina (`setTheme` em `src/render/stage.js`; o dono achou ruim quando chegou quase no esquadrão) e os zumbis ficam em neon (amarelo, laranja, verde limão), apagando na neblina junto com o resto (sem neblina ficaram visíveis demais).
- Formação: até 19 soldados ficam soltos; passando disso, cada 10 viram um pelotão (um soldado grande, `PLATOON` no `src/config.js`), e 300 soldados ocupam uns 40 lugares. Zumbi e chefão tiram um soldado por vez do pelotão; barril tira no máximo `areaKills` (4) de cada pelotão; explosão de zumbi-bomba tira mais do pelotão no centro dela (o pelotão inteiro bem no meio) e menos na borda (`killInArea` em `src/sim.js`). Brutamontes leva 5 soldados ao encostar; o Gordão se divide em 6 pequenos. O esquadrão nunca passa de `FORMATION_MAX_HALF` de largura.
- Piloto automático (`src/autopilot.js`): mira nos barris que quebra, desvia dos outros, foge de portão vermelho, atira primeiro nos zumbis-bomba e sai da frente dos que chegam perto, escolhe a carta pelo momento e recua do chefão. Com a dificuldade de hoje, sem upgrades ele vence cerca de metade das Operações 30 a 150.
- Cachorro zumbi (`DOG` no `src/config.js`): a partir da Operação 12, metade das fases sorteia um (da 60 em diante, às vezes dois). Fica parado fora de vista, entra correndo em zigue-zague quando o esquadrão chega a 42 de distância e deixa uma poça de xixi radioativo a cada 1,2 s. Pisar numa poça custa 30 soldados (`puddleKills`; todos, se tiver menos) e a poça some; o Escudo protege. Dá para matar o cachorro com tiro. Da Operação 20 em diante, 40% dos chefões soltam de 2 a 3 cachorros durante a luta, um a cada 5 s (`bossFrom`, `bossChance`, `bossMax`, `bossEvery` em `DOG`).
- Itens (comprados no quartel, usados com botão na partida, gastos do estoque): Granada (até 3 por fase, explode os zumbis 11 à frente), Ataque aéreo (1 por fase) e Kit médico (1 por fase, devolve metade dos soldados perdidos). O piloto automático não usa itens.
- Missões pagam conforme a operação (`missionPay` no `progress.js`): 15% do prêmio no começo, crescendo até o prêmio cheio na Operação 100, porque as vitórias do começo pagam pouco e as missões inundavam o início de moedas. Recrutas e Arsenal só podem ser comprados a partir da Operação 20 (`from` em `UPGRADES`).
- Missões (`MISSION_TYPES` no `config.js`, `refreshMissions`/`applyRun` no `progress.js`): 3 diárias sorteadas pela data local, que trocam à meia-noite; 4 desafios bem mais difíceis e que pagam mais, que ficam até serem feitos e, quando acabam todos, viram uma série nova (metas +50% e prêmios +25% por série). Cada missão paga uma vez. A de 3 estrelas seguidas só quebra numa vitória sem 3 estrelas. Rodadas de teste não contam.
- Visual: uniformes comprados uma vez (`SKINS`), só enfeite.
- Ranking online (tela RANKING no menu, abas Geral, Semanal, Missões, Estrelas e Moedas): maior operação vencida, vitórias da semana ISO (zera na segunda), missões completadas, estrelas ganhas e moedas ganhas no total (não o saldo). Só aparece quem tem conta (o nome no ranking é o usuário da conta; id e nome vêm da sessão, nunca do pedido). Banco: Upstash Redis pela integração da Vercel (variáveis `*KV_REST_API_URL`/`*KV_REST_API_TOKEN` com qualquer prefixo, ou `UPSTASH_REDIS_REST_URL`/`TOKEN`; ver `findRedisEnv`); sem elas a tela mostra "Ranking indisponível". O servidor recusa números impossíveis (estrelas > 3 x operação etc.) e aceita um envio a cada 5 s por jogador, mas o jogo roda no celular e trapaça não dá para impedir de vez. Localmente (`npm run serve`) não há `api/`.
- Temporadas (`SEASON` no `config.js`): saves e rankings de outra temporada são ignorados e todo mundo recomeça da Operação 1 (só som e vibração ficam). A temporada 2 começou em 2026-12-08, quando o dono zerou o progresso de todos mantendo os logins. Os dados antigos continuam no Redis (chaves `save:<id>` e `rank:<board>`, sem o `s2` das chaves novas `save:s2:<id>` e `rank:s2:<board>`), só não são usados.
- Contas (botão LOGIN no menu; o dono pediu "login" em vez de "conta" nos botões e no título). Login obrigatório para jogar: sem sessão, o jogo abre direto na tela de LOGIN, sem VOLTAR (`mustLogIn` em `src/main.js`); exceções: localhost (não há `api/` no `npm run serve`) e `?demo`. Logado, joga offline normalmente. usuário (3 a 16 letras, números, _ . -, sem diferenciar maiúsculas) e senha (mínimo 6), guardada com scrypt no Redis; 8 senhas erradas travam o login por 15 min; sessão de 180 dias guardada no aparelho. Sem e-mail, então o jogador não recupera senha sozinho (decisão do dono, preferiu isso a login com Google); o dono troca a senha de alguém com `node tools/reset-password.mjs <usuário> <senha nova>`, que imprime os comandos para colar no CLI do Upstash. O save inteiro sobe para a conta (1,5 s depois de cada mudança) e, ao entrar ou abrir o jogo, fica valendo o mais adiantado (maior operação; empate, o mais recente). Sair da conta mantém o progresso no aparelho.
- Cartas: escolha na pista (passa pelo painel da faixa) a partir da 8; duas por fase a partir da 30; três opções a partir da 50. Fogo, Perfurante, Fúria, Escudo, Bombardeio, Reforços.
