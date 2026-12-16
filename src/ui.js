// DOM interface: HUD, menus and toasts. Buttons carry data-action attributes.
import { WEAPONS, UPGRADES, MODIFIERS, CARDS, COINS, ITEMS, SKINS, STREAK, BOSS_NAMES, ACHIEVEMENTS, PET } from './config.js';
import { itemCost, upgradeCost, missionText, missionPay, upgradeLocked, streakPay, trainCost, canTrain, meritOf, rankOf } from './progress.js';
import { helpSections } from './help.js';
import { SOUND_GROUPS } from './audio.js';
import { UPDATES } from './news.js';
import { rankEmblem } from './emblem.js';
import { BOARD_INFO } from './ranking.js';

const ITEM_SHORT = { grenade: 'GRANADA', airstrike: 'AÉREO', medkit: 'KIT', speed: 'VELOC.' };
// A rank emblem element (the SVG is built by emblem.js from fixed shapes, never from player text).
function emblemEl(doc, index, cls = 'rank-emblem') {
  const e = doc.createElement('span');
  e.className = cls;
  e.innerHTML = rankEmblem(index);
  return e;
}
const ITEM_PLURAL = { grenade: 'granadas', airstrike: 'ataques aéreos', medkit: 'kits médicos', speed: 'velocidades' };

const NEW_PICKUP = {
  smg: { name: 'Metralhadora', tip: 'Atira o dobro de rápido' },
  sniper: { name: 'Sniper', tip: 'Atravessa a horda inteira e é forte contra o chefão' },
  bazooka: { name: 'Bazuca', tip: 'Explode e acerta vários de uma vez' },
  ak47: { name: 'AK-47', tip: 'Rajada pesada que atravessa 2 zumbis' },
  minigun: { name: 'Minigun', tip: 'Chuva de balas sem parar' },
  flame: { name: 'Lança-chamas', tip: 'Fogo de perto que queima vários zumbis de uma vez' },
  laser: { name: 'Laser', tip: 'Raio que atravessa a horda inteira' },
  shotgun: { name: 'Escopeta 12', tip: 'Maior dano de perto, espalha pros lados. Escolha: ela ou a outra arma' },
  tank: { name: 'Tanque', tip: 'Um tanque luta do seu lado, mas os zumbis correm mais' },
};

export function createUi(doc) {
  const $ = (id) => doc.getElementById(id);
  const screens = { menu: $('screen-menu'), pause: $('screen-pause'), won: $('screen-won'), lost: $('screen-lost'), shop: $('screen-shop'), help: $('screen-help'), rank: $('screen-rank'), account: $('screen-account'), sound: $('screen-sound') };
  const hud = $('hud');
  const toastEl = $('hud-toast');
  let toastTimer = 0;
  let handler = () => {};
  const last = {};

  doc.addEventListener('click', (e) => {
    const btn = e.target.closest?.('[data-action]');
    if (btn) handler(btn.dataset.action);
  });

  const setText = (id, text) => {
    if (last[id] === text) return;
    last[id] = text;
    $(id).textContent = text;
  };

  return {
    onAction(fn) { handler = fn; },
    show(screen, data = {}) {
      for (const [name, el] of Object.entries(screens)) el.hidden = name !== screen;
      hud.hidden = screen === 'menu' || screen === 'shop' || screen === 'help' || screen === 'rank' || screen === 'account' || screen === 'sound';
      if (screen === 'help') this.help();
      if (screen === 'menu') {
        $('menu-level').textContent = `Operação ${data.level ?? 1}`;
        $('menu-coins').textContent = String(data.coins ?? 0);
        $('btn-account').textContent = data.user ? `LOGIN: ${data.user.toUpperCase()}` : 'LOGIN';
        $('btn-daily').hidden = !data.daily;
        if (data.daily) {
          // Big like JOGAR: the title, and a smaller line with the operation and the player's best of the day.
          const title = doc.createElement('span'), sub = doc.createElement('span');
          title.textContent = 'DESAFIO DO DIA';
          sub.className = 'daily-sub';
          sub.textContent = `Operação ${data.daily.op} · ${data.daily.best ? `seu melhor hoje: ${data.daily.best.toLocaleString('pt-BR')} pontos` : 'o 1º do dia leva o pote'}`;
          $('btn-daily').replaceChildren(title, sub);
        }
        $('menu-event').hidden = !data.event;
        $('menu-event').textContent = data.event ? `EVENTO DO FIM DE SEMANA: ${data.event.label.toUpperCase()}. ${data.event.text}` : '';
        if (data.rank) $('menu-rank').replaceChildren(emblemEl(doc, data.rank.index), doc.createTextNode(`PATENTE: ${data.rank.label.toUpperCase()}`));
        else $('menu-rank').replaceChildren();
      }
      if (screen === 'shop') this.shop(data.save, data.tab, data.medals);
      if (screen === 'won') $('won-coins').textContent = `+${data.coins ?? 0}`;
      if (screen === 'lost') $('lost-coins').textContent = `+${data.coins ?? 0}`;
      if (screen === 'won' || screen === 'lost') {
        $(`${screen}-missions`).replaceChildren(...(data.missions ?? []).map((id) => {
          const el = doc.createElement('div');
          el.textContent = `MISSÃO: ${missionText(id).toUpperCase()} +${id.paid}`;
          return el;
        }), ...(data.medals ?? []).map((m) => {
          const el = doc.createElement('div');
          el.className = 'medal';
          el.textContent = `CONQUISTA: ${m.label.toUpperCase()} +${m.reward.toLocaleString('pt-BR')}`;
          return el;
        }));
      }
      if (screen === 'won') {
        $('won-title').textContent = `OPERAÇÃO ${data.level} CONCLUÍDA!`;
        $('won-detail').textContent = `${data.soldiers} soldados sobreviveram`;
        const stars = $('won-stars');
        [...stars.children].forEach((el, i) => el.classList.toggle('on', i < (data.stars ?? 1)));
        stars.classList.remove('show');
        void stars.offsetWidth;
        stars.classList.add('show');
      }
      if (screen === 'won') {
        $('won-invite').hidden = !data.invite;
        // Chest after a 3-star win: what came out of it.
        const chest = $('won-chest');
        chest.hidden = !data.chest;
        if (data.chest) {
          $('won-chest-prize').textContent = data.chest.coins
            ? `+${data.chest.coins} MOEDAS`
            : `+${data.chest.count} ${ITEMS[data.chest.item].label.toUpperCase()}`;
          chest.classList.remove('open');
          void chest.offsetWidth;
          chest.classList.add('open');
        }
        if (data.bonus) {
          $('won-title').textContent = 'FASE BÔNUS CONCLUÍDA!';
          $('won-detail').textContent = `${data.soldiers} soldados chegaram ao fim do rio`;
        }
        // Daily challenge: play it again (as many times as you like) instead of going on to the normal operation.
        $('won-next').textContent = data.daily ? 'JOGAR DE NOVO' : 'PRÓXIMA OPERAÇÃO';
        $('won-next').dataset.action = data.daily ? 'restart' : 'next';
        $('won-pot').hidden = !data.daily;
        if (data.daily) $('won-pot').textContent = `+${data.daily.pot.toLocaleString('pt-BR')} NO POTE DO DIA`;
        if (data.daily) {
          $('won-title').textContent = 'DESAFIO DO DIA CONCLUÍDO!';
          $('won-detail').textContent = `${data.daily.points.toLocaleString('pt-BR')} pontos: ${data.daily.kills} zumbis, ${data.soldiers} soldados vivos, chefão em ${data.daily.bossSeconds} s (seu melhor hoje: ${data.daily.best.toLocaleString('pt-BR')}). O 1º do ranking DESAFIO leva o pote.`;
        }
      }
      if (screen === 'lost') {
        $('lost-detail').textContent = data.daily ? `Desafio do dia: Operação ${data.level}` : `Operação ${data.level}`;
        $('lost-retry').textContent = data.bonus ? 'PRÓXIMA OPERAÇÃO' : data.daily ? 'JOGAR DE NOVO' : 'TENTAR DE NOVO';
        $('lost-retry').dataset.action = data.bonus ? 'next' : 'restart';
        // "Faltou pouco": lost with the boss nearly dead.
        $('lost-close').hidden = data.closeCall == null;
        if (data.closeCall != null) $('lost-close').textContent = `FALTOU POUCO! CHEFÃO COM ${Math.max(1, Math.ceil(data.closeCall * 100))}%`;
        $('lost-retry').classList.toggle('pulse', data.closeCall != null);
        if (data.bonus) $('lost-detail').textContent = `Fase bônus: chegou a ${Math.round(Math.min(1, data.progress ?? 0) * 100)}% do rio`;
      }
    },
    hud(state) {
      if (last.count !== undefined && state.count !== last.count) {
        const el = $('hud-count').parentElement;
        el.classList.remove('bump', 'hurt');
        void el.offsetWidth;
        el.classList.add(state.count > last.count ? 'bump' : 'hurt');
      }
      last.count = state.count;
      setText('hud-count', String(state.count));
      setText('hud-level', state.label ?? `Operação ${state.level}`);
      setText('hud-weapon', WEAPONS[state.weapon]?.label ?? '');
      const pct = `${Math.round(Math.max(0, Math.min(1, state.progress)) * 100)}%`;
      if (last.progress !== pct) { last.progress = pct; $('hud-progress').style.width = pct; $('hud-progress-text').textContent = pct; }
      $('hud-boss').hidden = state.bossHp == null;
      if (state.bossHp != null) {
        // While the boss lives the bar never looks empty, and the % left shows how close it is (decimals under 10%).
        const left = Math.max(0, state.bossHp) * 100;
        $('hud-boss-fill').style.width = `${left > 0 ? Math.max(2, left) : 0}%`;
        // Which boss it is and what it does (and whether it lets zombie dogs loose), so the player knows what is coming.
        const nm = BOSS_NAMES[state.boss?.kind] ?? BOSS_NAMES.brute;
        setText('hud-boss-name', left <= 0 ? 'CHEFÃO DERROTADO' : `${nm.label.toUpperCase()} · ${left < 10 ? left.toFixed(1).replace('.', ',') : Math.ceil(left)}%`);
        setText('hud-boss-tip', [nm.does, state.boss?.dogs ? 'Solta cachorros' : ''].filter(Boolean).join(' · '));
      }
    },
    // Ranking screen: the chosen tab, the nickname box, and either a message or the board.
    rank({ tab, name, board, message }) {
      for (const b of doc.querySelectorAll('.rank-tabs button')) b.classList.toggle('on', b.dataset.tab === tab);
      $('rank-what').textContent = tab === 'daily' && board?.pot !== undefined ? `${BOARD_INFO[tab].what}. Pote de hoje: ${board.pot.toLocaleString('pt-BR')} moedas.` : BOARD_INFO[tab].what;
      $('rank-login').hidden = !!name;
      const mine = $('rank-mine'), list = $('rank-list');
      const el = (cls, text) => { const e = doc.createElement('div'); e.className = cls; e.textContent = text; return e; };
      const row = (r) => {
        const e = el(r.me ? 'rank-row me' : 'rank-row', '');
        const who = el(r.gold ? 'rank-who gold' : 'rank-who', '');
        if (r.gold) { const frame = el('gold-name', ''); frame.append(el('gold-text', r.name)); who.append(frame); }
        else who.append(el('rank-name', r.name));
        // The rank emblem beside every name (the row of a player outside the top 50 has no merit: no emblem there).
        const person = el('rank-person', '');
        if (r.merit !== undefined) {
          const rk = rankOf(r.merit);
          who.append(el('rank-badge-mini', r.medals ? `${rk.label} · ${r.medals} ${r.medals === 1 ? 'medalha' : 'medalhas'}` : rk.label));
          person.append(emblemEl(doc, rk.index));
        }
        person.append(who);
        e.append(el('rank-pos', `${r.rank}º`), person, el('rank-score', r.score.toLocaleString('pt-BR')));
        return e;
      };
      if (message || !board) { mine.replaceChildren(); list.replaceChildren(el('rank-msg', message ?? 'Carregando...')); return; }
      mine.replaceChildren(board.mine && !board.rows.some((r) => r.me) ? row({ ...board.mine, name: `${name} (você)`, me: true }) : el('', ''));
      list.replaceChildren(...(board.rows.length ? board.rows.map(row) : [el('rank-msg', 'Ninguém no ranking ainda. Seja o primeiro!')]));
    },
    // Account screen: signed in as `name`, or the sign-in form; `message` shows under it (`good` in green).
    account({ name, message = '', good = false, busy = false, gate = false }) {
      // Required login: no way back, and a word on why.
      $('acc-back').hidden = gate;
      $('acc-why').textContent = gate ? 'Para jogar, crie uma conta ou entre com a sua.' : '';
      $('acc-why').hidden = !gate;
      $('acc-out').hidden = !!name;
      $('acc-in').hidden = !name;
      $('acc-name').textContent = name ? `Conectado como ${name}` : '';
      $('acc-msg').textContent = message;
      $('acc-msg').className = good ? 'acc-msg good' : 'acc-msg';
      for (const b of doc.querySelectorAll('#screen-account button')) b.disabled = busy;
      if (name) { $('acc-pass').value = ''; $('acc-email').value = ''; $('acc-rename').value = ''; }
    },
    // A notice over the menu: a tag, a title, some content and one button.
    popup({ tag, title, body, button = 'OK' }) {
      $('popup-tag').textContent = tag;
      $('popup-title').textContent = title;
      $('popup-body').replaceChildren(...body);
      $('popup-go').textContent = button;
      $('popup-box').hidden = false;
    },
    closePopup() { $('popup-box').hidden = true; },
    // Yesterday's daily challenge pot, won.
    potWon(coins) {
      const p = doc.createElement('p');
      p.textContent = `Você terminou ontem em 1º no desafio do dia e levou o pote: +${coins.toLocaleString('pt-BR')} moedas.`;
      this.popup({ tag: 'DESAFIO DO DIA', title: 'VOCÊ LEVOU O POTE!', body: [p], button: 'OK' });
    },
    // Asks an account made before sign-up wanted an e-mail for one (kept only with the account, never shown).
    askEmail(message = '') {
      const p = doc.createElement('p');
      p.textContent = 'Sua conta ainda não tem e-mail. Cadastre um para continuar com o login em dia.';
      const input = doc.createElement('input');
      input.id = 'popup-email'; input.type = 'email'; input.placeholder = 'Seu e-mail'; input.autocomplete = 'email'; input.maxLength = 120;
      input.className = 'popup-input';
      const old = doc.getElementById('popup-email');
      if (old) input.value = old.value;
      const msg = doc.createElement('p');
      msg.className = 'acc-msg'; msg.textContent = message;
      const later = doc.createElement('button');
      later.className = 'ghost'; later.dataset.action = 'email-later'; later.textContent = 'DEPOIS';
      this.popup({ tag: 'LOGIN', title: 'CADASTRE SEU E-MAIL', body: [p, input, msg, later], button: 'SALVAR' });
    },
    emailTyped() { return doc.getElementById('popup-email')?.value.trim() ?? ''; },
    accountEmail() { return $('acc-email-new').value.trim(); },
    accountRename() { return $('acc-rename').value.trim(); },
    // The prize for days in a row: the 7 days, today's highlighted (`got` is what today paid).
    streak(got, level) {
      const el = (tag, cls, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
      const listText = (coins, items = {}) => [coins ? `${coins} moedas` : '', ...Object.entries(items).map(([id, n]) => `${n} ${n > 1 ? ITEM_PLURAL[id] : ITEMS[id].label.toLowerCase()}`)].filter(Boolean).join(' + ');
      const prizeText = (p) => listText(p.coins ? streakPay(p.coins, level) : 0, p.items);
      const days = el('div', 'streak-days');
      STREAK.forEach((p, i) => {
        const d = el('div', i + 1 < got.day ? 'streak-day got' : i + 1 === got.day ? 'streak-day today' : 'streak-day');
        d.append(el('b', '', `DIA ${i + 1}`), el('span', '', prizeText(p)));
        days.append(d);
      });
      const next = got.day === STREAK.length ? 'Amanhã a semana recomeça do dia 1.' : `Volte amanhã para o dia ${got.day + 1}.`;
      this.popup({
        tag: `${got.day}º DIA SEGUIDO`, title: `Você ganhou ${listText(got.coins, got.items)}!`,
        body: [days, el('p', 'install-why', `${next} Se ficar um dia sem jogar, volta para o dia 1.`)], button: 'PEGAR',
      });
    },
    promoted(rank) {
      const p = doc.createElement('p');
      p.className = 'install-why';
      p.textContent = rank.next !== null ? `Próxima patente: ${rank.nextLabel}, com ${rank.next} de mérito.` : 'Você chegou à patente mais alta do batalhão!';
      const big = doc.createElement('div');
      big.className = 'promo-insignia';
      big.append(emblemEl(doc, rank.index, 'promo-emblem'));
      this.popup({ tag: 'PROMOÇÃO', title: `PROMOVIDO A ${rank.label.toUpperCase()}!`, body: [big, p], button: 'CONTINUAR' });
    },
    news({ title, items }) {
      const list = doc.createElement('div');
      list.className = 'news-list';
      for (const [name, text] of items) {
        const row = doc.createElement('div'), b = doc.createElement('b'), t = doc.createElement('span');
        row.className = 'news-item';
        b.textContent = name;
        t.textContent = text;
        row.append(b, t);
        list.append(row);
      }
      this.popup({ tag: 'NOVIDADES', title, body: [list], button: 'JOGAR' });
    },
    hideInvite() { $('won-invite').hidden = true; },
    // Update history: the last section of "Como jogar", one entry per date.
    history() {
      const box = doc.createElement('details');
      box.className = 'help-section history';
      const h = doc.createElement('summary');
      h.textContent = 'Histórico de atualizações';
      box.append(h, ...UPDATES.map(([date, items]) => {
        const row = doc.createElement('div');
        row.className = 'help-entry';
        const b = doc.createElement('b'), ul = doc.createElement('ul');
        b.textContent = date;
        for (const text of items) { const li = doc.createElement('li'); li.textContent = text; ul.append(li); }
        row.append(b, ul);
        return row;
      }));
      return box;
    },
    accountForm() { return { username: $('acc-user').value, password: $('acc-pass').value, email: $('acc-email').value }; },
    // How to play: built once from the game tables, starts at the top.
    help() {
      const list = $('help-list');
      if (!list.childElementCount) {
        list.replaceChildren(...helpSections().map((sec) => {
          // Each section opens and closes on a tap (all closed at first), so only what you want to read shows.
          const box = doc.createElement('details');
          box.className = 'help-section';
          const h = doc.createElement('summary');
          h.textContent = sec.title;
          box.append(h, ...sec.entries.map((e) => {
            const row = doc.createElement('div');
            row.className = 'help-entry';
            const b = doc.createElement('b'), t = doc.createElement('span');
            b.textContent = e.name;
            t.textContent = e.text;
            row.append(b, t);
            return row;
          }));
          return box;
        }), this.history());
      }
      list.scrollTop = 0;
    },
    // Barracks, one tab at a time: upgrades, items, looks and missions.
    shop(save, tab = 'upgrades', medals = []) {
      const { coins = 0 } = save;
      $('shop-medal').hidden = !medals.length;
      $('shop-medal').textContent = medals.map((m) => `CONQUISTA: ${m.label.toUpperCase()} +${m.reward.toLocaleString('pt-BR')}`).join(' · ');
      $('shop-coins').textContent = String(coins);
      const rk = rankOf(meritOf(save));
      $('shop-rank').replaceChildren(emblemEl(doc, rk.index), doc.createTextNode(`PATENTE: ${rk.label.toUpperCase()} · ${rk.merit} de mérito${rk.next !== null ? ` (${rk.nextLabel}: ${rk.next})` : ''}`));
      for (const b of doc.querySelectorAll('.shop-tabs button')) b.classList.toggle('on', b.dataset.tab === tab);
      const el = (tag, cls, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
      const row = (name, tip, extra, right, cls = '') => {
        const r = el('div', `shop-item ${cls}`), info = el('div', 'shop-info');
        info.append(el('div', 'shop-name', name), el('div', 'shop-tip', tip));
        if (extra) info.append(extra);
        r.append(info, right);
        return r;
      };
      const button = (action, text, disabled) => { const b = el('button', 'shop-buy', text); b.dataset.action = action; b.disabled = disabled; return b; };
      let rows = [];
      if (tab === 'upgrades') {
        // Order (the owner asked): what can be trained on top, then what can still be bought, then what unlocks later,
        // and the upgrades already at their maximum (with nothing left to train) at the bottom.
        const order = (id) => {
          const cost = upgradeCost(id, save.upgrades?.[id] ?? 0);
          return canTrain(save, id) ? 0 : cost === null ? 3 : upgradeLocked(save, id) ? 2 : 1;
        };
        rows = Object.entries(UPGRADES).sort(([a], [b]) => order(a) - order(b)).map(([id, u]) => {
          const level = save.upgrades?.[id] ?? 0, cost = upgradeCost(id, level);
          const pips = el('div', 'shop-pips');
          for (let i = 0; i < u.max; i++) pips.append(el('span', i < level ? 'on' : ''));
          if (canTrain(save, id)) {
            const done = save.training?.[id] ?? 0, price = trainCost(id, done);
            return row(`${u.label} ${level}/${u.max} · treino ${done}`, '+1% e 1 de mérito por treino', pips, button(`train:${id}`, `TREINAR ${price}`, coins < price), 'train');
          }
          if (cost !== null && upgradeLocked(save, id)) return row(`${u.label} ${level}/${u.max}`, `${u.tip}. Libera na Operação ${u.from}.`, pips, button(`buy:${id}`, `OP. ${u.from}`, true));
          return row(`${u.label} ${level}/${u.max}`, u.tip, pips, button(`buy:${id}`, cost === null ? 'MÁXIMO' : String(cost), cost === null || coins < cost));
        });
      } else if (tab === 'items') {
        rows = Object.entries(ITEMS).map(([id, it]) => row(`${it.label} (${save.items?.[id] ?? 0})`, `${it.tip}. Até ${it.perRun} por fase`, null,
          button(`item-buy:${id}`, String(itemCost(id, save.level)), coins < itemCost(id, save.level))));
        // The war dog sits at the top of the items (the owner moved it here from Visual: players open Items first).
        // The war dog (pet): bought once, then taken along or left home.
        const pet = save.pet ?? {};
        const golden = (save.skins ?? []).includes('gold');
        const petRow = row(pet.owned && pet.name ? `${PET.label}: ${pet.name}` : PET.label, pet.owned ? `${pet.on ? 'Vai junto nas operações e morde os zumbis à frente' : 'Fica no quartel'}${golden ? '. Dourado, como o seu uniforme' : ''}` : 'Um cachorro do exército que corre junto e morde os zumbis à frente',
          null, pet.owned ? button('pet-toggle', pet.on ? 'LEVANDO' : 'LEVAR', false) : button('pet-buy', String(PET.cost), coins < PET.cost), pet.on ? 'worn' : '');
        // Name for the dog (shows over it in the runs).
        const nameRow = el('div', 'pet-name');
        if (pet.owned) {
          const input = el('input', 'popup-input');
          input.id = 'pet-name-input'; input.maxLength = PET.nameMax * 2; input.placeholder = 'Nome do cachorro'; input.value = pet.name ?? '';
          nameRow.append(input, button('pet-name', 'SALVAR NOME', false));
        }
        rows = [el('h3', 'shop-head', 'MASCOTE'), petRow, ...(pet.owned ? [nameRow] : []), el('h3', 'shop-head', 'ITENS'), ...rows];
      } else if (tab === 'skins') {
        rows = Object.entries(SKINS).map(([id, sk]) => {
          const owned = save.skins?.includes(id), worn = save.skin === id;
          const r = row(sk.label, owned ? (worn ? 'Em uso' : 'Toque para usar') : 'Uniforme do esquadrão', null,
            owned ? button(`skin-pick:${id}`, worn ? 'EM USO' : 'USAR', worn) : button(`skin-buy:${id}`, String(sk.cost), coins < sk.cost), worn ? 'worn' : '');
          const sw = el('div', 'shop-swatch');
          sw.style.background = `#${sk.uniform.toString(16).padStart(6, '0')}`;
          r.prepend(sw);
          return r;
        });
      } else if (tab === 'stats') {
        // Statistics: the player's totals (some started counting on 14/12/2026, see ACHIEVEMENT_STATS).
        const st = save.stats ?? {}, rk = save.rank ?? {};
        const num = (v) => (v ?? 0).toLocaleString('pt-BR');
        const secs = st.seconds ?? 0, h = Math.floor(secs / 3600), m = Math.floor((secs % 3600) / 60);
        const lines = [
          ['Operação atual', num(save.level)],
          ['Partidas jogadas', num(st.runs)],
          ['Vitórias', num(st.wins)],
          ['Derrotas', num(Math.max(0, (st.runs ?? 0) - (st.wins ?? 0)))],
          ['Chefões derrotados', num(st.bosses)],
          ['Zumbis mortos', num(st.kills)],
          ['Cachorros mortos', num(st.dogs)],
          ['Soldados perdidos', num(st.lost)],
          ['Maior batalhão', num(st.best)],
          ['Cartas pegas', num(st.cards)],
          ['Itens usados', num(st.items)],
          ['Rios vencidos', num(st.river)],
          ['Vitórias com 3 estrelas', num(st.stars3)],
          ['Estrelas ganhas', num(rk.stars)],
          ['Missões completadas', num(rk.missions)],
          ['Moedas ganhas', num(rk.coins)],
          ['Medalhas', num((save.achievements ?? []).length)],
          ['Tempo de jogo', h ? `${h} h ${m} min` : `${m} min`],
        ];
        rows = [
          el('h3', 'shop-head', 'ESTATÍSTICAS'),
          el('p', 'shop-note', 'Partidas, vitórias, chefões, soldados perdidos, maior batalhão, itens e tempo de jogo começaram a contar em 14/12/2026.'),
          ...lines.map(([label, value]) => { const r = el('div', 'stat-row'); r.append(el('span', 'stat-label', label), el('span', 'stat-value', value)); return r; }),
        ];
      } else if (tab === 'medals') {
        // Achievements: medals kept for good, with the progress of the ones counted over many runs.
        const head = (text) => el('h3', 'shop-head', text);
        rows = [
          head(`CONQUISTAS (${(save.achievements ?? []).length} de ${Object.keys(ACHIEVEMENTS).length})`),
          el('p', 'shop-note', 'Cada conquista paga moedas uma vez e vira uma medalha para sempre. O total aparece ao lado do seu nome no ranking.'),
          // The ones still to do on top, the ones done below.
          ...Object.entries(ACHIEVEMENTS).sort(([x], [y]) => (save.achievements ?? []).includes(x) - (save.achievements ?? []).includes(y)).map(([id, a]) => {
            const got = (save.achievements ?? []).includes(id);
            let tip = a.text, bar = null;
            if (!got && a.stat) {
              const have = Math.min(a.goal, save.stats?.[a.stat] ?? 0);
              tip = `${a.text} · ${have.toLocaleString('pt-BR')}/${a.goal.toLocaleString('pt-BR')}`;
              bar = el('div', 'shop-bar'); const fill = el('span'); fill.style.width = `${(100 * have) / a.goal}%`; bar.append(fill);
            }
            return row(a.label, tip, bar, el('div', got ? 'shop-reward medal-on' : 'shop-reward', got ? 'MEDALHA' : `+${a.reward.toLocaleString('pt-BR')}`), got ? 'done' : '');
          }),
        ];
      } else {
        // Daily missions (new ones every day) and the challenges (harder, better paid, renewed when all are done).
        const ms = save.missions ?? { daily: [], long: [], series: 1 };
        const head = (text) => el('h3', 'shop-head', text);
        const mission = (m) => {
          const bar = el('div', 'shop-bar'), fill = el('span');
          fill.style.width = `${Math.min(100, (100 * m.progress) / m.goal)}%`;
          bar.append(fill);
          const tip = m.done ? 'Feita' : `${Math.min(m.goal, m.progress).toLocaleString('pt-BR')}/${m.goal.toLocaleString('pt-BR')}`;
          return row(missionText(m), tip, m.done ? null : bar, el('div', m.done ? 'shop-reward got' : 'shop-reward', m.done ? 'FEITA' : `+${missionPay(m.reward, save.level ?? 1, m.type)}`), m.done ? 'done' : '');
        };
        rows = [
          head('DIÁRIAS (novas amanhã)'), ...ms.daily.map(mission),
          head(`DESAFIOS (série ${ms.series})`), el('p', 'shop-note', 'Ficam até serem feitos. Quando acabarem todos, vem uma série nova e mais difícil.'), ...ms.long.map(mission),
        ];
      }
      $('shop-list').replaceChildren(...rows);
    },
    // Item buttons during a run: one per item the run carried, with how many are left.
    items(left, carried, usable = true) {
      const key = JSON.stringify(left) + JSON.stringify(carried) + usable;
      if (last.items === key) return;
      last.items = key;
      $('hud-items').replaceChildren(...Object.keys(ITEMS).filter((id) => (carried[id] ?? 0) > 0).map((id) => {
        const b = doc.createElement('button');
        b.className = 'item-btn';
        b.dataset.action = `use:${id}`;
        b.disabled = !usable || !(left[id] > 0);
        b.textContent = ITEM_SHORT[id];
        const c = doc.createElement('span');
        c.className = 'item-count';
        c.textContent = String(left[id] ?? 0);
        b.append(c);
        return b;
      }));
    },
    // Operation rules: a chip in the HUD and, during the countdown, a card that explains them.
    // `scene`: the scenery's own rule ({ label, rule }) or null; it comes first on the card and the chip.
    // `daily`: the daily challenge, told first on the card (tries as many as you like).
    modifiers(ids, scene = null, daily = false) {
      const rows = [...(daily ? [{ label: 'Desafio do dia', tip: 'Jogue quantas vezes quiser: no ranking vale a sua melhor pontuação do dia.', daily: true }] : []),
        ...(scene ? [{ label: scene.label, tip: scene.rule, scene: true }] : []), ...ids.map((m) => MODIFIERS[m])];
      $('hud-mods').hidden = !rows.some((m) => !m.daily);
      $('hud-mods').textContent = rows.filter((m) => !m.daily).map((m) => m.label).join(' · ');
      const list = $('hud-modcard-list');
      list.replaceChildren(...rows.map((m) => {
        const item = doc.createElement('div');
        item.className = m.daily ? 'modcard-item daily' : m.scene ? 'modcard-item scene' : 'modcard-item';
        const name = doc.createElement('div');
        name.className = 'modcard-name';
        name.textContent = m.scene ? `CENÁRIO: ${m.label.toUpperCase()}` : m.label.toUpperCase();
        const tip = doc.createElement('div');
        tip.className = 'modcard-tip';
        tip.textContent = m.tip;
        item.append(name, tip);
        return item;
      }));
      if (ids.length) {
        const bonus = doc.createElement('div');
        bonus.className = 'modcard-bonus';
        bonus.textContent = `+${Math.round(COINS.modifierBonus * ids.length * 100)}% de moedas se vencer`;
        list.append(bonus);
      }
    },
    // The war dog's name typed in the barracks.
    petNameTyped() { return doc.getElementById('pet-name-input')?.value ?? ''; },
    showModCard(show) { $('hud-modcard').hidden = !show; },
    // Timed card bonuses with the seconds left: [{ id, left }].
    buffs(list) {
      const key = list.map((b) => `${b.id}${Math.ceil(b.left)}`).join();
      if (last.buffs === key) return;
      last.buffs = key;
      $('hud-buffs').replaceChildren(...list.map((b) => {
        const el = doc.createElement('div');
        el.className = `buff${b.id === 'elite' ? ' elite' : ''}${b.left < 3 ? ' low' : ''}`;
        el.textContent = `${CARDS[b.id].label.toUpperCase()} ${Math.ceil(b.left)}s`;
        return el;
      }));
    },
    toast(text, tone = 'info') {
      toastEl.textContent = text;
      toastEl.className = `show ${tone}`;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toastEl.className = tone; }, 900);
    },
    announce(id) {
      const info = NEW_PICKUP[id];
      if (!info) return;
      const el = $('hud-new');
      $('hud-new-name').textContent = info.name.toUpperCase();
      $('hud-new-tip').textContent = info.tip;
      el.hidden = false;
      el.classList.remove('show');
      void el.offsetWidth;
      el.classList.add('show');
      el.classList.remove('ready');
    },
    announceReady(ready) { $('hud-new').classList.toggle('ready', ready); },
    hideAnnounce() { $('hud-new').hidden = true; },
    // A banner that shows `text` for `seconds` and goes away on its own (the game keeps running).
    prank(text, seconds) {
      const el = $('hud-prank');
      el.textContent = text;
      el.hidden = false;
      el.style.animation = 'none';
      void el.offsetWidth;
      el.style.animation = '';
      clearTimeout(this.prankTimer);
      this.prankTimer = setTimeout(() => { el.hidden = true; }, seconds * 1000);
    },
    countdown(text) {
      const el = $('hud-countdown');
      if (!text) { el.hidden = true; return; }
      el.hidden = false;
      el.textContent = text;
      el.style.animation = 'none';
      void el.offsetWidth;
      el.style.animation = '';
    },
    setToggles({ sound, vibe, soundsOff = [] }) {
      $('btn-sound').textContent = `SOM: ${sound ? 'LIGADO' : 'DESLIGADO'}`;
      // Sound screen (menu): the main switch, one switch per sound group (only while the sound is on) and vibration.
      $('snd-all').textContent = `SOM: ${sound ? 'LIGADO' : 'DESLIGADO'}`;
      $('snd-vibe').textContent = `VIBRAÇÃO: ${vibe ? 'LIGADA' : 'DESLIGADA'}`;
      $('snd-why').hidden = !sound;
      $('sound-groups').hidden = !sound;
      $('sound-groups').replaceChildren(...Object.entries(SOUND_GROUPS).map(([id, g]) => {
        const b = doc.createElement('button');
        const on = !soundsOff.includes(id);
        b.className = on ? 'toggle small-toggle' : 'toggle small-toggle off';
        b.dataset.action = `toggle-group:${id}`;
        b.textContent = `${g.label}: ${on ? 'COM SOM' : 'SEM SOM'}`;
        return b;
      }));
      $('btn-vibe').textContent = `VIBRAÇÃO: ${vibe ? 'LIGADA' : 'DESLIGADA'}`;
    },
  };
}
