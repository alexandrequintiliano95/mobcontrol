// DOM interface: HUD, menus and toasts. Buttons carry data-action attributes.
import { MAP, PASS, WEAPONS, UPGRADES, MODIFIERS, CARDS, COINS, ITEMS, SKINS, STREAK, BOSS_NAMES, ACHIEVEMENTS, PET, PET_SPECS, DAILY, SURVEY } from './config.js';
import { itemCost, upgradeCost, missionText, missionPay, upgradeLocked, streakPay, trainCost, canTrain, meritOf, rankOf, dailyDay, wornSkin, emperorReady, weekCrownReady, weekStormReady } from './progress.js';
import { helpSections } from './help.js';
import { SOUND_GROUPS } from './audio.js';
import { UPDATES } from './news.js';
import { rankEmblem } from './emblem.js';
import { drawMap, bandOf } from './map.js';

// Campaign map: the name of each scenery band.
// A player's portrait on the map: their uniform, as drawn once with the game's models (icons/skins).
const skinPortrait = (skin) => `icons/skins/${SKIN_PORTRAITS.includes(skin) ? skin : 'blue'}.jpg`;
const SKIN_PORTRAITS = ['blue', 'camo', 'desert', 'black', 'red', 'gold', 'arctic', 'emperor', 'phoenix', 'bolt'];
const MAP_COLORS = ['#e0473c', '#2f9e5a', '#b33f8a', '#e08a1e', '#2a8fbf'];
const BAND_NAMES = { desert: 'DESERTO E CIDADE', snow: 'NEVE', forest: 'FLORESTA', base: 'BASE MILITAR' };

// The two classic scenes have no rule of their own (and no entry in THEMES); the daily card still names them.
const DAILY_SCENES = { desert: 'Deserto', city: 'Cidade em ruínas' };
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

// A small drawing of the war dog in its specialization's gear (vest color and the mark of each one).
const SPEC_LOOK = {
  attack: { vest: '#c8202a', mark: 'spikes' }, rescue: { vest: '#f4f4f4', mark: 'cross' },
  sniffer: { vest: '#f2c21b', mark: 'pack' }, guard: { vest: '#2f5fd0', mark: 'helmet' },
};
const SVG_NS = 'http://www.w3.org/2000/svg';
function svgOf(doc, box, cls, shapes) {
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', box); svg.setAttribute('class', cls); svg.setAttribute('aria-hidden', 'true');
  for (const [tag, attrs] of shapes) { const e = doc.createElementNS(SVG_NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); svg.append(e); }
  return svg;
}
// The emperor's crown, beside the name of yesterday's daily champion.
const crownIcon = (doc) => svgOf(doc, '0 0 24 18', 'crown-icon', [
  ['path', { d: 'M2 15 L3 4 L8 9 L12 2 L16 9 L21 4 L22 15 Z', fill: '#f2b705', stroke: '#7a5400', 'stroke-width': 1 }],
  ['rect', { x: 2, y: 14, width: 20, height: 3, rx: 1, fill: '#c98a12' }],
  ['circle', { cx: 12, cy: 10, r: 1.8, fill: '#ff3030' }]]);
// The Phoenix's flame, beside the name of yesterday's daily champion (from 2026-12-24 on).
const flameIcon = (doc) => svgOf(doc, '0 0 16 20', 'flame-icon', [
  ['path', { d: 'M8 1 C9 6 14 8 13 13 C12.5 17 10 19 8 19 C5 19 3 17 3 13.5 C3 10.5 5.5 9 6 6 C7 8 7.5 9 8.5 9.5 C9 7 8 4 8 1 Z', fill: '#ff6a1a', stroke: '#8a2a00', 'stroke-width': 0.8 }],
  ['path', { d: 'M8 10 C9 12.5 11 13.5 10.5 15.8 C10.2 17.3 9.2 18 8 18 C6.6 18 5.6 17 5.7 15.5 C5.8 13.8 7.3 13 8 10 Z', fill: '#ffd23f' }]]);
// The Tempestade's bolt, beside the name of the week's champion of the daily challenge.
const boltIcon = (doc) => svgOf(doc, '0 0 14 20', 'bolt-icon', [
  ['path', { d: 'M9 1 L2 11 L7 11 L5 19 L12 8 L7 8 Z', fill: '#46e6ff', stroke: '#0a2a5a', 'stroke-width': 0.8 }]]);
// Daily titles (days won): a small trophy with the count.
function titlesBadge(doc, n) {
  const wrap = doc.createElement('span');
  wrap.className = 'titles-badge';
  wrap.append(svgOf(doc, '0 0 16 16', 'trophy-icon', [
    ['path', { d: 'M4 2 H12 V6 Q12 10 8 10 Q4 10 4 6 Z', fill: '#f2b705' }],
    ['path', { d: 'M4 3 H1.5 Q1.5 7 4.5 7 M12 3 H14.5 Q14.5 7 11.5 7', stroke: '#f2b705', 'stroke-width': 1.3, fill: 'none' }],
    ['rect', { x: 7, y: 10, width: 2, height: 3, fill: '#c98a12' }], ['rect', { x: 4.5, y: 13, width: 7, height: 2, rx: 0.5, fill: '#c98a12' }]]));
  const t = doc.createElement('span');
  t.textContent = `${n}`;
  wrap.append(t);
  wrap.title = `Venceu o desafio do dia ${n} ${n === 1 ? 'vez' : 'vezes'}`;
  return wrap;
}
const SCENE_NAMES = { desert: 'Deserto', city: 'Cidade em ruínas', snow: 'Neve', forest: 'Floresta', base: 'Base militar' };
const shortDate = (day) => { const [, m, d] = day.split('-'); return `${d}/${m}`; };
const WEEKDAYS = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
const weekday = (day) => WEEKDAYS[new Date(`${day}T12:00:00Z`).getUTCDay()];
const leftText = (ms) => { const d = Math.floor(ms / 86400000), h = Math.floor((ms % 86400000) / 3600000), m = Math.floor((ms % 3600000) / 60000); return d ? `${d} d ${h} h` : h ? `${h} h ${m} min` : `${m} min`; };
// The champions of the last seven days that are over, one card each.
function historyRows(board, el) {
  return board.days.map((d) => {
    const card = el('hist-day', '');
    const head = el('hist-head', `${weekday(d.day)} ${shortDate(d.day)} · Operação ${d.op}${d.theme ? ` · ${SCENE_NAMES[d.theme] ?? d.theme}` : ''}${d.boss ? ` · ${BOSS_NAMES[d.boss]?.label ?? d.boss}` : ''}`);
    card.append(head);
    if (!d.name) { card.append(el('hist-none', 'Ninguém venceu esse desafio.')); return card; }
    const champ = el('hist-champ', '');
    const who = el('hist-who', '');
    who.append(emblemEl(card.ownerDocument, rankOf(d.merit).index), el(d.gold ? 'gold-text hist-name' : 'hist-name', d.name));
    if (d.titles > 0) who.append(titlesBadge(card.ownerDocument, d.titles));
    champ.append(who, el('hist-score', `${d.score.toLocaleString('pt-BR')} pts`));
    card.append(champ, el('hist-line', `${rankOf(d.merit).label}${d.medals ? ` · ${d.medals} ${d.medals === 1 ? 'medalha' : 'medalhas'}` : ''} · Pote: ${d.pot.toLocaleString('pt-BR')} moedas · ${d.players} ${d.players === 1 ? 'jogador' : 'jogadores'}`));
    card.append(el('hist-mine', d.mine ? `Você: ${d.mine.rank}º lugar com ${d.mine.score.toLocaleString('pt-BR')} pontos` : 'Você não venceu esse desafio.'));
    return card;
  });
}
// Championship: the time left, the prizes (for this player) and last week's podium.
function champHead(board, el) {
  const out = [el('champ-left', `Fecha em ${leftText(board.endsIn)} (domingo à meia-noite)`)];
  out.push(el('champ-prizes', `Prêmios: 1º ${board.prizes[0].toLocaleString('pt-BR')} · 2º ${board.prizes[1].toLocaleString('pt-BR')} · 3º ${board.prizes[2].toLocaleString('pt-BR')} moedas`));
  if (board.last?.length) out.push(el('champ-last', `Semana passada: ${board.last.map((r) => `${r.place}º ${r.name}`).join(' · ')}`));
  if (board.mine && !board.rows.some((r) => r.me)) out.push(el('champ-mine-note', `Você: ${board.mine.place}º com ${board.mine.total} pontos`));
  return out;
}
// A player's championship row: the usual row (place, emblem, name, points) and, under it, each day's result
// (counted ones bright, the rest faded; today's still running).
function champRow(r, row, el) {
  const card = el('champ-card', '');
  card.append(row({ ...r, rank: r.place, score: r.total }));
  const days = el('champ-days', '');
  for (const d of r.days) {
    const chip = el(`champ-day${d.counted ? ' counted' : ''}${d.today ? ' today' : ''}`, `${weekday(d.day)} ${d.place}º +${d.points}`);
    days.append(chip);
  }
  card.append(days);
  return card;
}

export function specIcon(doc, id, gold = false) {
  const look = SPEC_LOOK[id] ?? SPEC_LOOK.attack;
  const coat = gold ? '#f2b705' : '#a8743f', dark = gold ? '#a87a00' : '#6b4423';
  const NS = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 64 44'); svg.setAttribute('class', 'spec-icon'); svg.setAttribute('aria-hidden', 'true');
  const add = (tag, attrs) => { const e = doc.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); svg.append(e); };
  // The dog: body, legs, head, ear and tail.
  add('ellipse', { cx: 32, cy: 24, rx: 17, ry: 9, fill: coat });
  for (const x of [20, 26, 38, 44]) add('rect', { x, y: 28, width: 4, height: 13, rx: 1.5, fill: dark });
  add('circle', { cx: 52, cy: 15, r: 7, fill: coat });
  add('rect', { x: 55, y: 15, width: 8, height: 5, rx: 2, fill: dark });
  add('path', { d: 'M48 9 L50 2 L53 9 Z', fill: dark });
  add('path', { d: 'M15 22 Q6 14 9 6', stroke: dark, 'stroke-width': 3, fill: 'none' });
  add('circle', { cx: 54, cy: 13, r: 1.2, fill: gold ? '#38e8ff' : '#111' });
  // The vest, and the mark of the specialization.
  add('rect', { x: 22, y: 15, width: 22, height: 15, rx: 4, fill: look.vest, stroke: '#00000055' });
  if (look.mark === 'cross') { add('rect', { x: 31, y: 17, width: 4, height: 11, fill: '#e02424' }); add('rect', { x: 27.5, y: 20.5, width: 11, height: 4, fill: '#e02424' }); }
  if (look.mark === 'spikes') for (const x of [25, 31, 37]) add('path', { d: `M${x} 15 L${x + 2.5} 8 L${x + 5} 15 Z`, fill: '#d9d9d9' });
  if (look.mark === 'pack') { add('rect', { x: 26, y: 9, width: 13, height: 8, rx: 2, fill: '#6b5a2e' }); add('circle', { cx: 57, cy: 9, r: 2.2, fill: '#fff6a0' }); }
  if (look.mark === 'helmet') { add('path', { d: 'M45 13 Q52 3 59 12 Z', fill: '#8f9aab' }); for (const x of [25, 32, 39]) add('rect', { x, y: 16, width: 5, height: 3, fill: '#aeb8c6' }); }
  return svg;
}

export function createUi(doc) {
  const $ = (id) => doc.getElementById(id);
  const screens = { menu: $('screen-menu'), pause: $('screen-pause'), won: $('screen-won'), lost: $('screen-lost'), shop: $('screen-shop'), help: $('screen-help'), rank: $('screen-rank'), account: $('screen-account'), sound: $('screen-sound'), pass: $('screen-pass'), map: $('screen-map') };
  const hud = $('hud');
  const toastEl = $('hud-toast');
  let toastTimer = 0, splitTimer = 0;
  const mk = (tag, cls, text) => { const e = doc.createElement(tag); e.className = cls; e.textContent = text; return e; };
  let handler = () => {};
  let surpriseLeft = 0; // seconds the surprise banner still has on the screen
  let accMode = 'login';
  let lastMap = null;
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
    // The season pass screen: this month's level, the bar to the next one and the 30 prizes (see PASS in config.js).
    pass({ pass, start, track, left }) {
      const months = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
      const monthName = (m) => `${months[Number(m.slice(5)) - 1]} de ${m.slice(0, 4)}`;
      const per = track.perLevel, done = pass ? pass.level : 0;
      $('pass-head').textContent = pass ? `${monthName(pass.month).toUpperCase()} · NÍVEL ${done} DE ${track.levels}` : `COMEÇA EM 1º DE ${monthName(start).toUpperCase()}`;
      const into = pass ? (done >= track.levels ? per : pass.xp - done * per) : 0;
      $('pass-fill').style.width = `${Math.round((100 * into) / per)}%`;
      $('pass-info').textContent = !pass ? 'Vença operações, faça missões e o desafio do dia para subir de nível. Cada nível dá um prêmio, e o 30 dá um uniforme que nunca mais volta.'
        : done >= track.levels ? `Passe completo! Um novo começa no dia 1º.`
          : `${into} de ${per} pontos para o nível ${done + 1}. ${left} ${left === 1 ? 'dia' : 'dias'} para acabar. Vitória dá ${track.xp.win} (+${track.xp.star} por estrela a mais), missão do dia ${track.xp.dailyMission}, missão de desafio ${track.xp.longMission} e desafio do dia vencido ${track.xp.dailyWin}.`;
      $('pass-track').replaceChildren(...track.rewards.map((r) => {
        const row = doc.createElement('div');
        row.className = `pass-row${r.level <= done ? ' got' : ''}${r.skin || r.perk ? ' big' : ''}`;
        const lv = doc.createElement('b'); lv.textContent = String(r.level);
        const what = doc.createElement('span'); what.textContent = r.label;
        const st = doc.createElement('i'); st.textContent = r.level <= done ? 'RECEBIDO' : r.skin ? 'EXCLUSIVO' : '';
        row.append(lv, what, st);
        return row;
      }));
      const next = $('pass-track').children[Math.max(0, done - 2)];
      next?.scrollIntoView?.({ block: 'start' });
    },
    show(screen, data = {}) {
      for (const [name, el] of Object.entries(screens)) el.hidden = name !== screen;
      hud.hidden = screen === 'menu' || screen === 'shop' || screen === 'help' || screen === 'rank' || screen === 'account' || screen === 'sound' || screen === 'pass' || screen === 'map';
      if (screen === 'help') this.help();
      if (screen === 'pass') this.pass(data);
      if (screen === 'map') this.map(data);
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
        $('menu-event').textContent = data.event ? `${data.event.holiday ? 'EVENTO DE' : 'EVENTO DO FIM DE SEMANA:'} ${data.event.label.toUpperCase()}. ${data.event.text}` : '';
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
        }), ...(data.pass?.xp ? [Object.assign(doc.createElement('div'), { className: 'pass-line', textContent: `PASSE: +${data.pass.xp} PONTOS` })] : []),
        ...(data.pass?.levels ?? []).map((l) => Object.assign(doc.createElement('div'), { className: 'pass-line up', textContent: `PASSE NÍVEL ${l.level}: ${l.label.toUpperCase()}` })),
        ...(data.medals ?? []).map((m) => {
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
        // First operations: the tease of what comes next, how to have for good what was lent, and the challenge just open.
        for (const [id, text] of [['won-coming', data.opened ? null : data.coming], ['won-own', data.own]]) { $(id).hidden = !text; $(id).textContent = text ?? ''; }
        $('won-open').hidden = !data.opened;
        if (data.opened) $('won-title').textContent = 'TREINAMENTO CONCLUÍDO!';
        // Campaign-map milestone (every MAP.every operations): its drawn chest.
        const marcoBox = $('won-marco');
        marcoBox.hidden = !data.marco;
        if (data.marco) {
          $('won-marco-title').textContent = data.marco.big ? `MARCO ${data.marcoAt}: PRÊMIO GRANDE!` : `BAÚ DO MARCO ${data.marcoAt}`;
          $('won-marco-prize').textContent = data.marco.coins
            ? `+${data.marco.coins.toLocaleString('pt-BR')} MOEDAS`
            : Object.entries(data.marco.items).map(([id, c]) => `+${c} ${ITEMS[id].label.toUpperCase()}`).join(' · ');
          marcoBox.classList.remove('open');
          void marcoBox.offsetWidth;
          marcoBox.classList.add('open');
        }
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
        // The pot share shows only once the server took it (see potStatus); until then, that it is on its way.
        $('won-pot').hidden = !data.daily?.potNote;
        if (data.daily?.potNote) this.potStatus(data.daily.potNote);
        $('won-daily').hidden = !data.daily;
        $('won-daily-rank-btn').hidden = !data.daily;
        if (data.daily) {
          const d = data.daily, P = DAILY.points, n = (v) => v.toLocaleString('pt-BR');
          $('won-title').textContent = 'DESAFIO DO DIA CONCLUÍDO!';
          $('won-detail').textContent = 'O 1º do ranking DESAFIO quando o dia acabar leva o pote.';
          $('won-daily-score').replaceChildren(mk('div', 'won-daily-points', `${n(d.points)} PONTOS`),
            mk('div', d.record ? 'won-daily-best record' : 'won-daily-best', d.record ? 'NOVO RECORDE PESSOAL!' : `SEU MELHOR HOJE: ${n(d.best)} PONTOS`));
          const bonus = Math.max(0, P.boss - d.bossSeconds * P.bossPerSecond);
          $('won-daily-rows').replaceChildren(...[
            [`${n(d.kills)} zumbis eliminados`, d.kills * P.kill],
            [`${n(data.soldiers)} soldados vivos`, data.soldiers * P.soldier],
            [`Chefão em ${d.bossSeconds} s`, bonus],
          ].map(([what, pts]) => { const r = mk('div', 'won-daily-row', ''); r.append(mk('span', '', what), mk('b', '', `+${n(Math.round(pts))}`)); return r; }));
          this.dailyStanding(d.standLines ?? []);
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
        $('lost-tip').hidden = !data.tip;
        $('lost-tip').textContent = data.tip ?? '';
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
      setText('hud-count', state.reserve ? `${state.count} +${state.reserve}` : String(state.count));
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
        setText('hud-boss-name', left <= 0 ? 'CHEFÃO DERROTADO' : `${nm.label.toUpperCase()}${state.boss?.furious ? ' FURIOSO' : ''} · ${left < 10 ? left.toFixed(1).replace('.', ',') : Math.ceil(left)}%`);
        setText('hud-boss-tip', left <= 0 ? '' : state.boss?.furious ? 'Mais rápido e mais forte' : [nm.does, state.boss?.dogs ? 'Solta cachorros' : ''].filter(Boolean).join(' · '));
      }
    },
    // Ranking screen: the chosen tab, the nickname box, and either a message or the board.
    rank({ tab, name, board, message }) {
      for (const b of doc.querySelectorAll('.rank-tabs button')) b.classList.toggle('on', b.dataset.tab === (tab === 'history' ? 'daily' : tab === 'champweek' ? 'champ' : tab));
      $('rank-what').textContent = tab === 'daily' && board?.pot !== undefined ? `${BOARD_INFO[tab].what}. Pote de hoje: ${board.pot.toLocaleString('pt-BR')} moedas.` : BOARD_INFO[tab].what;
      $('rank-login').hidden = !!name;
      const mine = $('rank-mine'), list = $('rank-list');
      const el = (cls, text) => { const e = doc.createElement('div'); e.className = cls; e.textContent = text; return e; };
      const row = (r) => {
        const e = el(r.me ? 'rank-row me' : 'rank-row', '');
        const who = el(r.gold ? 'rank-who gold' : 'rank-who', '');
        // Yesterday's daily champion: a crown and the emperor's own frame (black and gold) for the day.
        if (r.crown) { const frame = el('emperor-name', ''); frame.append(crownIcon(doc), el('emperor-text', r.name)); who.append(frame); }
        // From 2026-12-24 on, yesterday's daily champion wears the Phoenix: a flame and a frame of fire.
        else if (r.phoenix) { const frame = el('phoenix-name', ''); frame.append(flameIcon(doc), el('phoenix-text', r.name)); who.append(frame); }
        // The week's champion of the daily challenge wears the Tempestade: a bolt and a black and electric-blue frame.
        else if (r.storm) { const frame = el('storm-name', ''); frame.append(boltIcon(doc), el('storm-text', r.name)); who.append(frame); }
        else if (r.gold) { const frame = el('gold-name', ''); frame.append(el('gold-text', r.name)); who.append(frame); }
        else who.append(el('rank-name', r.name));
        // The rank emblem beside every name (the row of a player outside the top 50 has no merit: no emblem there).
        const person = el('rank-person', '');
        if (r.merit !== undefined) {
          const rk = rankOf(r.merit);
          const badge = el('rank-badge-mini', r.medals ? `${rk.label} · ${r.medals} ${r.medals === 1 ? 'medalha' : 'medalhas'}` : rk.label);
          // The permanent badge: how many days the player won the daily challenge.
          if (r.titles > 0) badge.append(titlesBadge(doc, r.titles));
          // Season passes finished: a snowflake chip with the count.
          if (r.passes > 0) badge.append(el('pass-badge', `❄ ${r.passes}`));
          who.append(badge);
          person.append(emblemEl(doc, rk.index));
        }
        if (r.noPrize) who.append(el('rank-noprize', 'fora do prêmio'));
        person.append(who);
        e.append(el('rank-pos', `${r.rank}º`), person, el('rank-score', r.score.toLocaleString('pt-BR')));
        return e;
      };
      // The championship has two: the daily challenge's and the operations of the week.
      const sub = () => {
        const box = el('champ-sub', '');
        for (const [t, label] of [['champ', 'DESAFIO DO DIA'], ['champweek', 'OPERAÇÕES']]) {
          const b = doc.createElement('button');
          b.className = tab === t ? 'on' : ''; b.dataset.action = `rank-tab:${t}`; b.textContent = label;
          box.append(b);
        }
        return box;
      };
      const champs = tab === 'champ' || tab === 'champweek';
      if (message || !board) { if (champs) mine.replaceChildren(sub()); else mine.replaceChildren(); list.replaceChildren(el('rank-msg', message ?? 'Carregando...')); return; }
      if (tab === 'champweek') {
        const head = [sub(), el('champ-left', `Fecha em ${leftText(board.endsIn)} (domingo à meia-noite)`)];
        head.push(el('champ-prizes', `Prêmios: 1º ${board.prizes[0].toLocaleString('pt-BR')} · 2º ${board.prizes[1].toLocaleString('pt-BR')} · 3º ${board.prizes[2].toLocaleString('pt-BR')} moedas`));
        if (board.last?.length) head.push(el('champ-last', `Semana passada: ${board.last.map((r) => `${r.place}º ${r.name}`).join(' · ')}`));
        if (board.mine && !board.rows.some((r) => r.me)) head.push(row({ ...board.mine, name: `${name} (você)`, me: true }));
        mine.replaceChildren(...head);
        list.replaceChildren(...(board.rows.length ? board.rows.map(row) : [el('rank-msg', 'Ninguém venceu operação nesta semana ainda.')]));
        return;
      }
      if (tab === 'history') { mine.replaceChildren(); list.replaceChildren(...historyRows(board, el)); return; }
      if (tab === 'champ') {
        mine.replaceChildren(sub(), ...champHead(board, el));
        list.replaceChildren(...(board.rows.length ? board.rows.map((r) => champRow(r, row, el)) : [el('rank-msg', 'Ninguém pontuou nesta semana ainda. Vença o desafio do dia!')]));
        return;
      }
      mine.replaceChildren(board.mine && !board.rows.some((r) => r.me) ? row({ ...board.mine, name: `${name} (você)`, me: true }) : el('', ''));
      if (tab === 'week' && board.prizes) mine.prepend(el('champ-prizes', `Prêmios: 1º ${board.prizes[0].toLocaleString('pt-BR')} · 2º ${board.prizes[1].toLocaleString('pt-BR')} · 3º ${board.prizes[2].toLocaleString('pt-BR')} moedas`));
      list.replaceChildren(...(board.rows.length ? board.rows.map(row) : [el('rank-msg', 'Ninguém no ranking ainda. Seja o primeiro!')]));
      if (tab === 'daily') {
        const more = doc.createElement('button');
        more.className = 'ghost small rank-more'; more.dataset.action = 'rank-tab:history'; more.textContent = 'CAMPEÕES DOS ÚLTIMOS 7 DIAS';
        list.append(more);
      }
    },
    // Account screen: signed in as `name`, or the sign-in form; `message` shows under it (`good` in green).
    account({ name, message = '', good = false, busy = false, gate = false }) {
      // Required login: no way back, and a word on why.
      $('acc-back').hidden = gate;
      $('acc-why').textContent = gate ? 'Para jogar, crie uma conta ou entre com a sua.' : '';
      $('acc-why').hidden = !gate;
      $('acc-out').hidden = !!name;
      $('acc-in').hidden = !name;
      $('acc-name').textContent = name ?? '';
      $('acc-avatar').textContent = name ? [...name.trim()][0]?.toUpperCase() ?? '?' : '';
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
    // The daily win's pot share, as the server answered: { added, pot, closed }, or 'offline' (kept and sent later).
    potStatus(r) {
      const el = $('won-pot');
      el.hidden = false;
      if (r === 'sending') el.textContent = 'ENVIANDO SUA VITÓRIA AO POTE…';
      else if (r === 'offline') el.textContent = 'SEM CONEXÃO: SUA VITÓRIA VAI PARA O POTE QUANDO A INTERNET VOLTAR (ATÉ 0H)';
      else if (r.added > 0) el.textContent = `+${r.added.toLocaleString('pt-BR')} NO POTE DO DIA · POTE: ${r.pot.toLocaleString('pt-BR')}`;
      else if (r.closed) el.textContent = 'O DESAFIO DESSE DIA JÁ FECHOU';
      else el.textContent = `POTE DO DIA: ${(r.pot ?? 0).toLocaleString('pt-BR')}`;
    },
    // Prizes that were waiting: { pot: coins, champ: [{ place, coins }], emperor: true when the emperor is new }.
    potWon(note) {
      const lines = [];
      for (const g of note.gifts ?? []) { if (g.text) lines.push(String(g.text)); lines.push(`Presente: +${g.coins.toLocaleString('pt-BR')} moedas.`); }
      if (note.pot > 0) lines.push(`Você terminou em 1º no desafio do dia e levou o pote: +${note.pot.toLocaleString('pt-BR')} moedas.`);
      for (const c of note.champ) lines.push(`Você terminou o campeonato da semana em ${c.place}º lugar: +${c.coins.toLocaleString('pt-BR')} moedas.`);
      for (const c of note.week ?? []) lines.push(`Você terminou a semana em ${c.place}º lugar no ranking SEMANAL: +${c.coins.toLocaleString('pt-BR')} moedas.`);
      if (note.emperor) lines.push(`Como campeão de ontem, o uniforme ${note.emperor === 'phoenix' ? 'FÊNIX' : 'IMPERADOR'} é seu até a meia-noite (já está vestido; dá para trocar no Quartel, aba Visual).`);
      if (note.weekStorm) lines.push('Você venceu o campeonato do desafio da semana passada: o uniforme TEMPESTADE é seu até domingo à meia-noite (troque no Quartel, aba Visual).');
      if (note.weekCrown) lines.push('Você venceu mais operações na semana passada: o uniforme IMPERADOR é seu até domingo à meia-noite (já está vestido; dá para trocar no Quartel, aba Visual).');
      const gift = note.gifts?.[0];
      const title = gift ? String(gift.title || 'PRESENTE!') : note.week?.length && !note.champ.length && !note.pot ? 'PRÊMIO DA SEMANA!' : note.champ.length && !note.pot ? 'PRÊMIO DO CAMPEONATO!' : note.pot ? 'VOCÊ LEVOU O POTE!' : note.emperor === 'phoenix' ? 'VOCÊ É A FÊNIX!' : 'VOCÊ É O IMPERADOR!';
      this.popup({ tag: gift ? 'PRESENTE' : note.weekCrown && !note.emperor && !note.pot && !note.champ.length ? 'RANKING SEMANAL' : 'DESAFIO DO DIA', title, body: lines.map((t) => { const p = doc.createElement('p'); p.textContent = t; return p; }), button: 'OK' });
    },
    // The owner's joke (prank.js): one step of it.
    joke(s) { const p = doc.createElement('p'); p.textContent = s.text; this.popup({ tag: s.tag, title: s.title, body: s.text ? [p] : [], button: s.button }); },
    // Somebody took the top of today's challenge from this player (see lostLead in api/_rank.js).
    leadLost(l) {
      const f = (n) => n.toLocaleString('pt-BR'), left = Math.max(1, Math.round(l.endsIn / 60000));
      const time = left >= 60 ? `${Math.floor(left / 60)} h${left % 60 ? ` ${left % 60} min` : ''}` : `${left} min`;
      const body = [`${l.leader} está em 1º no desafio do dia, com ${f(l.score)} pontos. Você caiu para ${l.rank}º, com ${f(l.mine)}.`,
        `Faça ${f(l.score + 1)} ou mais para voltar ao topo${l.pot > 0 ? ` e levar o pote de ${f(l.pot)} moedas` : ''}. O desafio fecha em ${time}.`].map((t) => { const p = doc.createElement('p'); p.textContent = t; return p; });
      const later = doc.createElement('button');
      later.className = 'ghost'; later.dataset.action = 'lead-later'; later.textContent = 'DEPOIS';
      this.popup({ tag: 'DESAFIO DO DIA', title: 'VOCÊ PERDEU A LIDERANÇA!', body: [...body, later], button: 'JOGAR O DESAFIO' });
    },
    // Phone notifications (push.js): asked once, after the first win.
    askPush() {
      const body = ['Quer um aviso no celular quando alguém passar você no desafio do dia ou no prêmio semanal, e quando tiver prêmio esperando por você?',
        'Só isso: nada de propaganda.'].map((t) => { const p = doc.createElement('p'); p.textContent = t; return p; });
      const later = doc.createElement('button');
      later.className = 'ghost'; later.dataset.action = 'push-later'; later.textContent = 'AGORA NÃO';
      this.popup({ tag: 'AVISOS', title: 'AVISOS NO CELULAR', body: [...body, later], button: 'ATIVAR' });
    },
    // Somebody took the top of the weekly prize from this player (see WEEK_PRIZE).
    weekLeadLost(l) {
      const f = (n) => n.toLocaleString('pt-BR'), hours = Math.max(1, Math.round(l.endsIn / 3600000));
      const time = hours >= 24 ? `${Math.floor(hours / 24)} ${Math.floor(hours / 24) === 1 ? 'dia' : 'dias'}${hours % 24 ? ` e ${hours % 24} h` : ''}` : `${hours} h`;
      const body = [`${l.leader} passou você no ranking SEMANAL, com ${f(l.wins)} ${l.wins === 1 ? 'vitória' : 'vitórias'}. Você caiu para ${l.place}º no prêmio, com ${f(l.mine)}.`,
        `Vença ${f(l.wins - l.mine + 1)} ${l.wins - l.mine + 1 === 1 ? 'operação' : 'operações'} para voltar ao topo e ficar com as ${f(l.prize)} moedas. A semana fecha em ${time}.`].map((t) => { const p = doc.createElement('p'); p.textContent = t; return p; });
      const later = doc.createElement('button');
      later.className = 'ghost'; later.dataset.action = 'lead-later'; later.textContent = 'DEPOIS';
      this.popup({ tag: 'RANKING SEMANAL', title: 'VOCÊ PERDEU A LIDERANÇA!', body: [...body, later], button: 'JOGAR' });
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
    // The survey: how the game feels (one of SURVEY.choices, required) and an optional suggestion. No way to close it
    // without answering (the owner asked for that).
    feedback(chosen = null, message = '', early = false) {
      const p = doc.createElement('p');
      p.textContent = 'O que você está achando do Peteco? Sua resposta ajuda a deixar o jogo melhor.';
      // Early on: the start is easy on purpose, and it gets harder (the owner's idea, in the game's own words).
      const note = doc.createElement('p');
      note.className = 'fb-note';
      note.textContent = early ? 'O começo é mais tranquilo de propósito. Daqui pra frente o jogo vai apertando, então se prepara!' : '';
      const row = doc.createElement('div');
      row.className = 'fb-choices';
      for (const [id, label] of SURVEY.choices) {
        const b = doc.createElement('button');
        b.className = chosen === id ? 'fb-choice on' : 'fb-choice';
        b.dataset.action = `fb:${id}`; b.textContent = label;
        row.append(b);
      }
      const old = doc.getElementById('popup-fb-text');
      const area = doc.createElement('textarea');
      area.id = 'popup-fb-text'; area.className = 'popup-input fb-text'; area.maxLength = SURVEY.textMax; area.rows = 4;
      area.placeholder = 'Sugestão de melhoria (opcional)';
      if (old) area.value = old.value;
      const msg = doc.createElement('p');
      msg.className = 'acc-msg'; msg.textContent = message;
      this.popup({ tag: 'SUA OPINIÃO', title: 'COMO ESTÁ O JOGO?', body: early ? [p, note, row, area, msg] : [p, row, area, msg], button: 'ENVIAR' });
    },
    feedbackTyped() { return doc.getElementById('popup-fb-text')?.value.trim() ?? ''; },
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
    // Log in or sign up: two tabs on one form; the e-mail is asked only to sign up.
    accountMode(mode) {
      accMode = mode === 'signup' ? 'signup' : 'login';
      const up = accMode === 'signup';
      $('acc-tab-login').className = up ? '' : 'on';
      $('acc-tab-signup').className = up ? 'on' : '';
      $('acc-email-row').hidden = !up;
      $('acc-go').textContent = up ? 'CRIAR CONTA' : 'ENTRAR';
      $('acc-pass').placeholder = up ? 'Senha (mínimo 6 caracteres)' : 'Senha';
      $('acc-pass').autocomplete = up ? 'new-password' : 'current-password';
      $('acc-lead').textContent = up ? 'Crie sua conta: seu progresso fica salvo e você aparece no ranking.' : 'Bem-vindo de volta! Entre para continuar de onde parou.';
      $('acc-hint').textContent = up ? 'Guarde bem a senha: não dá para recuperar. O e-mail não aparece para ninguém.' : 'Seu progresso fica salvo na nuvem: continue no celular ou no computador.';
      $('acc-msg').textContent = '';
    },
    accMode() { return accMode; },
    // Campaign map: the drawing (map.js), the header with the way to the next milestone, and the players far away.
    map({ level, players = [], skin = 'blue' }) {
      const others = [...players].sort((a, b) => Math.abs(a.op - level) - Math.abs(b.op - level)).map((p) => ({ ...p, portrait: skinPortrait(p.skin) }));
      const drawn = drawMap($('map-svg'), { level, players: others, avatar: skinPortrait(skin) });
      lastMap = drawn;
      const from = drawn.next - MAP.every, left = drawn.next - level + 1;
      $('map-op').textContent = `OPERAÇÃO ${level}`;
      $('map-biome').textContent = BAND_NAMES[bandOf(level)];
      $('map-biome').className = `map-biome ${bandOf(level)}`;
      $('map-fill').style.width = `${Math.max(3, Math.min(100, ((level - 1 - from) / MAP.every) * 100))}%`;
      $('map-goal').textContent = `Faltam ${left} ${left === 1 ? 'vitória' : 'vitórias'} para o marco ${drawn.next}: baú sorteado`;
      // Everyone, nearest first (same colours as their flags): a tap scrolls the map to them (and back to you).
      const chip = (name, op, color, sub, look) => {
        const b = doc.createElement('button'); b.className = 'map-chip'; b.dataset.action = `map-go:${op}`;
        const av = doc.createElement('img'); av.className = 'map-av'; av.style.borderColor = color; av.src = skinPortrait(look); av.alt = '';
        const box = doc.createElement('div'); box.textContent = name;
        const s2 = doc.createElement('span'); s2.textContent = sub;
        box.append(s2); b.append(av, box); return b;
      };
      $('map-players').replaceChildren(chip('Você', level, '#2563eb', `Operação ${level}`, skin), ...others.map((p, i) => chip(p.name, p.op, MAP_COLORS[i % MAP_COLORS.length], `Operação ${p.op} · ${p.op > level ? '⬆' : '⬇'}`, p.skin)));
      this.mapGo(null);
    },
    // Scroll the map so an operation sits a little below the middle of the screen.
    mapGo(op, smooth = false) {
      if (!lastMap) return;
      const sc = $('map-scroll');
      requestAnimationFrame(() => { const k = $('map-svg').getBoundingClientRect().width / 400; sc.scrollTo({ top: Math.max(0, (op === null ? lastMap.playerY : lastMap.yOf(op)) * k - sc.clientHeight * 0.55), behavior: smooth ? 'smooth' : 'auto' }); });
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
        // Specializations (PET_SPECS): Ataque comes with the dog; the others are bought once, then switched for free.
        const specRows = pet.owned ? Object.entries(PET_SPECS).map(([id, sp]) => {
          const have = (pet.specs ?? []).includes(id), on = pet.spec === id;
          const extra = el('div', 'spec-extra');
          extra.append(specIcon(doc, id, golden));
          const list = el('ul', 'spec-perks');
          for (const t of sp.perks) list.append(el('li', '', t));
          extra.append(list);
          const right = have ? button(`pet-spec-pick:${id}`, on ? 'EQUIPADO' : 'EQUIPAR', on) : button(`pet-spec-buy:${id}`, String(sp.cost), coins < sp.cost);
          return row(`${sp.label}${on ? ' · EQUIPADO' : ''}`, sp.tip, extra, right, on ? 'worn spec' : 'spec');
        }) : [];
        rows = [el('h3', 'shop-head', 'MASCOTE'), petRow, ...(pet.owned ? [nameRow, el('h3', 'shop-head', 'ESPECIALIZAÇÃO DO CÃO'), ...specRows] : []), el('h3', 'shop-head', 'ITENS'), ...rows];
      } else if (tab === 'skins') {
        const today = dailyDay(), wearing = wornSkin(save, today), prized = wearing !== save.skin;
        const stormWeek = weekStormReady(save, today), stormOn = stormWeek && save.weekStorm.on;
        const weekly = weekCrownReady(save, today) || stormWeek, weekOn = weekCrownReady(save, today) && save.weekCrown.on, emperorOn = !weekly && emperorReady(save, today) && save.emperor.on;
        // Pass uniforms only show once won (they are never for sale).
        rows = Object.entries(SKINS).filter(([id, sk]) => !sk.pass || save.skins?.includes(id)).map(([id, sk]) => {
          const owned = save.skins?.includes(id), worn = save.skin === id && !prized;
          const r = row(sk.label, sk.pass ? `Prêmio do passe${worn ? ' · em uso' : ''}` : owned ? (worn ? 'Em uso' : 'Toque para usar') : 'Uniforme do esquadrão', null,
            owned ? button(`skin-pick:${id}`, worn ? 'EM USO' : 'USAR', worn) : button(`skin-buy:${id}`, String(sk.cost), coins < sk.cost), worn ? 'worn' : '');
          const sw = el('div', `shop-swatch${sk.pass ? ` ${id}` : ''}`);
          if (!sk.pass) sw.style.background = `#${sk.uniform.toString(16).padStart(6, '0')}`;
          r.prepend(sw);
          return r;
        });
        // Looks won in the season pass (the dog, the shots): on or off, with any uniform.
        for (const g of save.passGear?.owned ?? []) {
          const on = save.passGear.on.includes(g);
          const r = row(PASS.gear[g], 'Prêmio do passe · vale com qualquer uniforme', null, button(`passgear:${g.replace(':', '.')}`, on ? 'EM USO' : 'USAR', false), on ? 'worn' : '');
          r.prepend(el('div', 'shop-swatch arctic'));
          rows.push(r);
        }
        // The emperor: only for yesterday's daily champion, today (looks only; the uniform from before comes back).
        if (stormWeek) {
          const r = row('Tempestade', 'Exclusivo do campeão do desafio da semana passada, até domingo à meia-noite', null,
            button('weekstorm-toggle', stormOn ? 'EM USO' : 'USAR', stormOn), stormOn ? 'worn storm' : 'storm');
          r.prepend(el('div', 'shop-swatch storm'));
          rows.unshift(r);
        }
        if (weekCrownReady(save, today)) {
          const r = row('Imperador', 'Exclusivo de quem venceu mais operações na semana passada, até domingo à meia-noite', null,
            button('weekcrown-toggle', weekOn ? 'EM USO' : 'USAR', weekOn), weekOn ? 'worn emperor' : 'emperor');
          r.prepend(el('div', 'shop-swatch emperor'));
          rows.unshift(r);
        }
        if (!weekly && emperorReady(save, today)) {
          const phoenix = save.emperor.skin === 'phoenix';
          const r = row(phoenix ? 'Fênix' : 'Imperador', 'Exclusivo do campeão do desafio de ontem, até a meia-noite', null,
            button('emperor-toggle', emperorOn ? 'EM USO' : 'USAR', emperorOn), emperorOn ? `worn ${phoenix ? 'phoenix' : 'emperor'}` : phoenix ? 'phoenix' : 'emperor');
          r.prepend(el('div', `shop-swatch ${phoenix ? 'phoenix' : 'emperor'}`));
          rows.unshift(r);
        }
        if (save.titles > 0) rows.unshift(el('p', 'shop-note', `Você já venceu o desafio do dia ${save.titles} ${save.titles === 1 ? 'vez' : 'vezes'}.`));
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
    // `lent`: items lent by this operation only (SURPRISES): shown besides the player's own, beating, with an arrow.
    // `truck`: the truck from a vehicle barrel ({ trucks, ready }), a button of its own while one is kept.
    items(own, taken, usable = true, lent = {}, truck = { trucks: 0, ready: false }) {
      const sum = (a) => Object.fromEntries(Object.keys(ITEMS).map((id) => [id, (a[id] ?? 0) + (lent[id] ?? 0)]));
      const left = sum(own), carried = sum(taken);
      const key = JSON.stringify(left) + JSON.stringify(carried) + usable + JSON.stringify(lent) + JSON.stringify(truck);
      if (last.items === key) return;
      last.items = key;
      $('hud-items').replaceChildren(...Object.keys(ITEMS).filter((id) => (carried[id] ?? 0) > 0).map((id) => {
        const b = doc.createElement('button');
        b.className = lent[id] > 0 ? 'item-btn lent' : 'item-btn';
        b.dataset.action = `use:${id}`;
        b.disabled = !usable || !(left[id] > 0);
        b.textContent = ITEM_SHORT[id];
        const c = doc.createElement('span');
        c.className = 'item-count';
        c.textContent = String(left[id] ?? 0);
        b.append(c);
        return b;
      }), ...(truck.trucks > 0 ? [(() => {
        const b = doc.createElement('button');
        b.className = 'item-btn truck';
        b.dataset.action = 'use:truck';
        b.disabled = !usable || !truck.ready;
        b.textContent = 'CAMINHÃO';
        return b;
      })()] : []));
    },
    // Operation rules: a chip in the HUD and, during the countdown, a card that explains them.
    // `scene`: the scenery's own rule ({ label, rule }) or null; it comes first on the card and the chip.
    // `daily`: the daily challenge, told first on the card (tries as many as you like).
    // A daily from the variety on ({ theme, boss, spec }) also previews the day's scene, boss and war dog.
    modifiers(ids, scene = null, daily = false, wave = null) {
      const plainScene = daily?.theme && !scene ? { label: DAILY_SCENES[daily.theme] ?? daily.theme, rule: 'Sem regra especial' } : null;
      const shown = scene ?? plainScene;
      const rows = [...(daily ? [{ label: 'Desafio do dia', tip: daily.hard ? 'Bem mais difícil que a sua operação, mas perder não custa nada: jogue quantas vezes quiser, que vale a sua melhor pontuação do dia.' : 'Jogue quantas vezes quiser: no ranking vale a sua melhor pontuação do dia.', daily: true }] : []),
        ...(wave ? [{ label: wave[0], tip: wave[1], hard: true }] : []),
        ...(shown ? [{ label: shown.label, tip: shown.rule, scene: true }] : []),
        ...(daily?.boss ? [{ label: `CHEFÃO: ${BOSS_NAMES[daily.boss].label}`, tip: BOSS_NAMES[daily.boss].does, boss: true }] : []),
        ...(daily?.spec ? [{ label: `CÃO: ${PET_SPECS[daily.spec].label}`, tip: `${PET_SPECS[daily.spec].tip} Emprestado para todos hoje.`, dog: true }] : []),
        ...ids.map((m) => MODIFIERS[m])];
      const chips = rows.filter((m) => !m.daily && !m.boss && !m.dog && !m.hard);
      $('hud-mods').hidden = !chips.length;
      $('hud-mods').textContent = chips.map((m) => m.label).join(' · ');
      const list = $('hud-modcard-list');
      list.replaceChildren(...rows.map((m) => {
        const item = doc.createElement('div');
        item.className = m.hard ? 'modcard-item hard' : m.daily ? 'modcard-item daily' : m.scene ? 'modcard-item scene' : m.boss ? 'modcard-item boss' : m.dog ? 'modcard-item dog' : 'modcard-item';
        const name = doc.createElement('div');
        name.className = 'modcard-name';
        name.textContent = m.scene ? `CENÁRIO: ${m.label.toUpperCase()}` : m.label.toUpperCase();
        const tip = doc.createElement('div');
        tip.className = 'modcard-tip';
        tip.textContent = m.tip;
        item.append(name, tip);
        return item;
      }));
      if (ids.length && !daily) { // the daily pays the same whatever its modifiers
        const bonus = doc.createElement('div');
        bonus.className = 'modcard-bonus';
        bonus.textContent = `+${Math.round(COINS.modifierBonus * ids.length * 100)}% de moedas se vencer`;
        list.append(bonus);
      }
    },
    // The daily win screen's ranking lines (place, the one above, the leader, the pot, the time left).
    dailyStanding(lines) {
      $('won-daily-rank').replaceChildren(...lines.map((t, i) => mk('div', i === 0 ? 'won-daily-place' : 'won-daily-line', t)));
    },
    // Daily challenge: how this try stands against the day's best try at a record point (green ahead, red behind).
    splitNote(note, k) {
      const box = $('hud-split');
      box.replaceChildren(mk('div', 'split-where', ['25% DO CAMINHO', '50% DO CAMINHO', '75% DO CAMINHO', 'CHEGADA AO CHEFÃO'][k] ?? ''),
        mk('div', 'split-line', note.soldiers), mk('div', 'split-line small', note.kills));
      box.className = note.better ? 'better' : 'worse';
      box.hidden = false;
      clearTimeout(splitTimer);
      splitTimer = setTimeout(() => { box.hidden = true; }, 3000);
    },
    // The war dog's name typed in the barracks.
    petNameTyped() { return doc.getElementById('pet-name-input')?.value ?? ''; },
    showModCard(show) { $('hud-modcard').hidden = !show; },
    // Timed card bonuses with the seconds left: [{ id, left }].
    buffs(list) {
      const key = list.map((b) => `${b.id}${Math.ceil(b.left)}x${b.stack ?? 1}`).join();
      if (last.buffs === key) return;
      last.buffs = key;
      $('hud-buffs').replaceChildren(...list.map((b) => {
        const el = doc.createElement('div');
        el.className = `buff${b.id === 'elite' ? ' elite' : ''}${b.left < 3 ? ' low' : ''}`;
        const times = (b.stack ?? 1) > 1 ? ` x${b.stack}` : '';
        el.textContent = Number.isFinite(b.left) ? `${CARDS[b.id].label.toUpperCase()}${times} ${Math.ceil(b.left)}s` : CARDS[b.id].label.toUpperCase();
        return el;
      }));
    },
    // The war dog's ability: { spec, text, wait } or null (no dog).
    petHud(info) {
      const key = info ? `${info.spec}|${info.text}|${info.wait}` : '';
      if (last.pet === key) return;
      last.pet = key;
      const el = $('hud-pet');
      el.hidden = !info;
      if (!info) return;
      el.className = `${info.spec}${info.wait ? ' wait' : ''}`;
      el.textContent = info.text;
    },
    toast(text, tone = 'info') {
      toastEl.textContent = text;
      toastEl.className = `show ${tone}`;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toastEl.className = tone; }, 900);
    },
    // `lent`: a weapon lent for this operation only (SURPRISES).
    announce(id, lent = false) {
      const info = NEW_PICKUP[id];
      if (!info) return;
      const el = $('hud-new');
      $('hud-new-tag').textContent = lent ? 'ARMA EMPRESTADA!' : 'ARMA NOVA À FRENTE!';
      $('hud-new-name').textContent = info.name.toUpperCase();
      $('hud-new-tip').textContent = lent ? `${info.tip}. Só nesta operação: aproveite!` : info.tip;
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
    // The banner of a surprise on the road (first operations); null takes it away at once (a new run).
    surprise(text, tone = 'good', seconds = 2.4) {
      const el = $('hud-surprise');
      surpriseLeft = text ? seconds : 0;
      if (!text) { el.hidden = true; return; }
      const [head, sub = ''] = [text].flat();
      el.textContent = head;
      if (sub) { const line = doc.createElement('small'); line.textContent = sub; el.append(line); }
      el.className = tone;
      el.hidden = false;
      el.style.animation = 'none';
      void el.offsetWidth;
      el.style.animation = '';
    },
    // Its time only runs while the game does: a pause keeps it on the screen.
    surpriseTick(dt) {
      if (surpriseLeft <= 0) return;
      surpriseLeft -= dt;
      if (surpriseLeft <= 0) $('hud-surprise').hidden = true;
      else if (surpriseLeft <= 0.26) $('hud-surprise').classList.add('out');
    },
    // Weapons the player never met, named in passing (daily challenge): the run does not stop for them.
    pickupsAhead(ids) {
      const found = ids.map((id) => NEW_PICKUP[id]).filter(Boolean), names = found.map((f) => f.name.toUpperCase());
      if (found.length) this.surprise(found.length === 1 ? [`${names[0]} À FRENTE!`, found[0].tip] : [names.join(' OU '), 'Armas novas à frente: escolha uma']);
    },
    // Operation 5: an arrow down until the squad steps back from the boss that got up.
    backHint(on) { if (last.back !== on) { last.back = on; $('hud-back').hidden = !on; } },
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
