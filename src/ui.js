// DOM interface: HUD, menus and toasts. Buttons carry data-action attributes.
import { WEAPONS, UPGRADES, MODIFIERS, CARDS, COINS } from './config.js';
import { upgradeCost } from './progress.js';

const NEW_PICKUP = {
  smg: { name: 'Metralhadora', tip: 'Atira o dobro de rápido' },
  sniper: { name: 'Sniper', tip: 'Tiro forte que atravessa 4 zumbis' },
  bazooka: { name: 'Bazuca', tip: 'Explode e acerta vários de uma vez' },
  ak47: { name: 'AK-47', tip: 'Rajada pesada que atravessa 2 zumbis' },
  minigun: { name: 'Minigun', tip: 'Chuva de balas sem parar' },
  shotgun: { name: 'Escopeta 12', tip: 'Maior dano de perto, espalha pros lados. Escolha: ela ou a outra arma' },
  tank: { name: 'Tanque', tip: 'Um tanque luta do seu lado, mas os zumbis correm mais' },
};

export function createUi(doc) {
  const $ = (id) => doc.getElementById(id);
  const screens = { menu: $('screen-menu'), pause: $('screen-pause'), won: $('screen-won'), lost: $('screen-lost'), shop: $('screen-shop') };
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
      hud.hidden = screen === 'menu' || screen === 'shop';
      if (screen === 'menu') {
        $('menu-level').textContent = `Operação ${data.level ?? 1}`;
        $('menu-coins').textContent = String(data.coins ?? 0);
      }
      if (screen === 'shop') this.shop(data);
      if (screen === 'won') $('won-coins').textContent = `+${data.coins ?? 0}`;
      if (screen === 'lost') $('lost-coins').textContent = `+${data.coins ?? 0}`;
      if (screen === 'won') {
        $('won-title').textContent = `OPERAÇÃO ${data.level} CONCLUÍDA!`;
        $('won-detail').textContent = `${data.soldiers} soldados sobreviveram`;
        const stars = $('won-stars');
        [...stars.children].forEach((el, i) => el.classList.toggle('on', i < (data.stars ?? 1)));
        stars.classList.remove('show');
        void stars.offsetWidth;
        stars.classList.add('show');
      }
      if (screen === 'lost') $('lost-detail').textContent = `Operação ${data.level}`;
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
      setText('hud-level', `Operação ${state.level}`);
      setText('hud-weapon', WEAPONS[state.weapon]?.label ?? '');
      const pct = `${Math.round(Math.max(0, Math.min(1, state.progress)) * 100)}%`;
      if (last.progress !== pct) { last.progress = pct; $('hud-progress').style.width = pct; $('hud-progress-text').textContent = pct; }
      $('hud-boss').hidden = state.bossHp == null;
      if (state.bossHp != null) $('hud-boss-fill').style.width = `${Math.max(0, state.bossHp) * 100}%`;
    },
    // Barracks: one row per upgrade with its level and the price of the next one.
    shop({ coins = 0, upgrades = {} }) {
      $('shop-coins').textContent = String(coins);
      const list = $('shop-list');
      list.replaceChildren(...Object.entries(UPGRADES).map(([id, u]) => {
        const level = upgrades[id] ?? 0, cost = upgradeCost(id, level);
        const row = doc.createElement('div');
        row.className = 'shop-item';
        const info = doc.createElement('div');
        info.className = 'shop-info';
        const name = doc.createElement('div');
        name.className = 'shop-name';
        name.textContent = `${u.label} ${level}/${u.max}`;
        const tip = doc.createElement('div');
        tip.className = 'shop-tip';
        tip.textContent = u.tip;
        const pips = doc.createElement('div');
        pips.className = 'shop-pips';
        for (let i = 0; i < u.max; i++) { const p = doc.createElement('span'); if (i < level) p.className = 'on'; pips.append(p); }
        info.append(name, tip, pips);
        const buy = doc.createElement('button');
        buy.className = 'shop-buy';
        buy.dataset.action = `buy:${id}`;
        buy.textContent = cost === null ? 'MÁXIMO' : String(cost);
        buy.disabled = cost === null || coins < cost;
        row.append(info, buy);
        return row;
      }));
    },
    // Operation rules: a chip in the HUD and, during the countdown, a card that explains them.
    modifiers(ids) {
      $('hud-mods').hidden = !ids.length;
      $('hud-mods').textContent = ids.map((m) => MODIFIERS[m].label).join(' · ');
      const list = $('hud-modcard-list');
      list.replaceChildren(...ids.map((m) => {
        const item = doc.createElement('div');
        item.className = 'modcard-item';
        const name = doc.createElement('div');
        name.className = 'modcard-name';
        name.textContent = MODIFIERS[m].label.toUpperCase();
        const tip = doc.createElement('div');
        tip.className = 'modcard-tip';
        tip.textContent = MODIFIERS[m].tip;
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
    showModCard(show) { $('hud-modcard').hidden = !show; },
    // Timed card bonuses with the seconds left: [{ id, left }].
    buffs(list) {
      const key = list.map((b) => `${b.id}${Math.ceil(b.left)}`).join();
      if (last.buffs === key) return;
      last.buffs = key;
      $('hud-buffs').replaceChildren(...list.map((b) => {
        const el = doc.createElement('div');
        el.className = b.left < 3 ? 'buff low' : 'buff';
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
    countdown(text) {
      const el = $('hud-countdown');
      if (!text) { el.hidden = true; return; }
      el.hidden = false;
      el.textContent = text;
      el.style.animation = 'none';
      void el.offsetWidth;
      el.style.animation = '';
    },
    setToggles({ sound, vibe }) {
      $('btn-sound').textContent = `SOM: ${sound ? 'LIGADO' : 'DESLIGADO'}`;
      $('btn-vibe').textContent = `VIBRAÇÃO: ${vibe ? 'LIGADA' : 'DESLIGADA'}`;
    },
  };
}
