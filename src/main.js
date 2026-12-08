// Entry point: game states (menu → playing ⇄ paused → won | lost), loop, input, HUD and save.
import { generateLevel } from './level.js';
import { createGame, stepGame, addSoldiers, buffLeft, useItem } from './sim.js';
import { autopilot } from './autopilot.js';
import { createView } from './render/view.js';
import { createUi } from './ui.js';
import { createInput } from './input.js';
import { loadSave, saveSave, MAX_LEVEL } from './storage.js';
import { newPickupAhead } from './discovery.js';
import { advanceClock } from './clock.js';
import { WEAPONS, CARDS } from './config.js';
import { winCoins, lossCoins, starsFor, buyUpgrade, perksFrom, buyItem, buySkin, pickSkin, runItems, applyRun, refreshMissions, recordRun, rankingScore } from './progress.js';
import { cleanName, sendScore, loadBoard } from './ranking.js';
import { weekKey } from './week.js';
import { createAudio, shotSound } from './audio.js';
import { createHaptics, createWakeLock } from './device.js';
import { registerServiceWorker, setupInstall } from './pwa.js';
import { readFlags } from './flags.js';

const flags = readFlags();
const DEBUG = flags.debug;
const DEMO = flags.demo;
const STEP = 1 / 60;

const stageEl = document.getElementById('stage');
const appEl = document.getElementById('app');
const fpsEl = document.getElementById('fps');
fpsEl.hidden = !DEBUG;

const save = loadSave();

const view = createView(stageEl);
const ui = createUi(document);
const input = createInput(stageEl, { width: () => appEl.clientWidth });
ui.setToggles(save);

const audio = createAudio();
const haptics = createHaptics();
const wakeLock = createWakeLock();
function applySettings(s) { audio.enabled = s.sound; haptics.enabled = s.vibe; }
applySettings(save);

// Event → sound and vibration.
const FEEDBACK = {
  barrelDestroyed: ['explode', 'medium'],
  barrelCrash: ['explode', 'heavy'],
  recruitJoined: ['recruit'],
  weapon: ['weapon', 'medium'],
  zombieKilled: ['zombieDown'],
  soldierKilled: ['soldierDown', 'light'],
  bossSpawn: ['bossRoar', 'heavy'],
  bossKilled: ['explode'],
  zombieExploded: ['explode', 'medium'],
  tankJoined: ['weapon', 'heavy'],
  newPickup: ['weapon', 'medium'],
  killReward: ['recruit', 'light'],
  tankShot: ['cannon'],
  tankBlast: ['explode'],
  rocketBlast: ['rocketBoom'],
  tankPunched: ['hit', 'light'],
  tankDestroyed: ['explode', 'heavy'],
  shieldBroken: ['hit'],
  bossSummon: ['bossRoar'],
  card: ['weapon', 'medium'],
  dogIn: ['bark', 'medium'],
  bossDog: ['bark', 'heavy'],
  puddleBurn: ['sizzle', 'medium'],
  airStrike: ['explode', 'heavy'],
  grenade: ['explode', 'heavy'],
  medkit: ['recruit', 'medium'],
  won: ['win', 'win'],
  lost: ['lose', 'lose'],
};
const hooks = {
  onEvents(events) {
    for (const e of events) {
      let fb = FEEDBACK[e.type];
      if (e.type === 'gate') fb = e.value > 0 ? ['gateGood', 'light'] : e.value < 0 ? ['gateBad', 'heavy'] : null;
      if (!fb) continue;
      audio.play(fb[0]);
      if (fb[1]) haptics.buzz(fb[1]);
    }
  },
  onShots(shots, hits, weapon) {
    audio.play(shotSound(weapon));
    if (hits > 0) audio.play('hit');
  },
  onStart() { wakeLock.acquire(); },
  onPause() { wakeLock.release(); },
  onSettings: applySettings,
  onAction(action) { if (action === 'install') installer.install(); },
};
const installer = setupInstall(document);
registerServiceWorker();
document.addEventListener('pointerdown', () => audio.unlock(), { capture: true });
function closeAnnounce() {
  if (announce !== 0) return;
  announce = null;
  ui.hideAnnounce();
  input.reset(game.squad.x);
}
document.addEventListener('pointerup', closeAnnounce);
addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') closeAnnounce(); });

let state = 'menu';
// Seconds left before a tap can close the new-weapon notice; null when no notice is open. The game is frozen meanwhile.
let announce = null;
let game = null;
// ?level=N only picks the operation to play; it never overwrites saved progress.
let levelNumber = flags.level !== null ? Math.min(MAX_LEVEL, Math.max(1, flags.level)) : save.level;
let endTimer = 0;
let lastShots = 0, lastHits = 0, peak = 1;
const clock = { acc: 0 };
let countdown = 0; // seconds left before the run starts (3, 2, 1, VAI!)
// Operations with modifiers wait on the rules card until "Iniciar operação" is tapped; then the countdown starts.
let briefing = false;
let shownCount = null;
let earned = 0, stars = 1; // coins and stars of the run that just ended
let missionsDone = []; // missions the run that just ended completed
let shopTab = 'upgrades';
let helpFrom = 'menu';
let rankTab = 'level';
let rankAsked = 0; // which board request is the latest (older answers are ignored)
// Online ranking: a random id per device (made the first time it is needed) and the nickname the player chose.
const playerId = () => (save.playerId ??= crypto.randomUUID?.() ?? 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16)));
const shareScore = () => { if (save.playerName && !testRun()) sendScore(rankingScore({ ...save, playerId: playerId() }, weekKey())); };
async function showRank(tab = rankTab) {
  rankTab = tab;
  const ask = ++rankAsked;
  ui.show('rank', { tab, name: save.playerName });
  if (!save.playerName) { ui.rank({ tab, name: '', message: 'Escolha um apelido para entrar no ranking.' }); return; }
  ui.rank({ tab, name: save.playerName });
  try {
    const board = await loadBoard(tab, playerId());
    if (ask === rankAsked && state === 'rank') ui.rank({ tab, name: save.playerName, board });
  } catch {
    if (ask === rankAsked && state === 'rank') ui.rank({ tab, name: save.playerName, message: 'Ranking indisponível agora. Tente de novo mais tarde.' });
  }
}
let carried = {}; // items this run took from the stock
// What the current run did, for the missions.
let tally = null;
const freshTally = () => ({ cards: 0, puddleSteps: 0, peed: new Set(), dogKills: 0, cleanDogKills: 0, bossLosses: 0, atBoss: 0 });
// Today's local date: the daily missions change with it.
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const testRun = () => DEMO || flags.level !== null || flags.soldiers > 1;

function newGame() {
  // Every try draws new weapons (the demo keeps the default draw).
  carried = DEMO ? {} : runItems(save);
  game = createGame(generateLevel(levelNumber, DEMO ? 0 : 1 + Math.floor(Math.random() * 1e6)), { perks: DEMO ? undefined : perksFrom(save.upgrades), items: carried });
  game.skin = save.skin;
  tally = freshTally();
  const extra = flags.soldiers - 1;
  if (extra > 0) addSoldiers(game, extra);
  input.reset(0);
  announce = null;
  ui.hideAnnounce();
  clock.acc = 0;
  lastShots = 0;
  lastHits = 0;
  peak = 1;
  endTimer = 0;
  view.load(game);
  ui.modifiers(game.level.modifiers ?? []);
  ui.showModCard(false);
  ui.buffs([]);
  if (DEBUG) window.__game = game;
}

function setState(next) {
  state = next;
  if (next === 'menu') ui.show('menu', { level: levelNumber, coins: save.coins });
  else if (next === 'shop') { refreshMissions(save, today()); saveSave(save); ui.show('shop', { save, tab: shopTab }); }
  else if (next === 'help') ui.show('help');
  else if (next === 'rank') showRank();
  else if (next === 'playing') ui.show(null);
  else if (next === 'paused') ui.show('pause');
  else if (next === 'won') ui.show('won', { level: game.level.number, soldiers: game.soldiers.length, stars, coins: earned, missions: missionsDone });
  else if (next === 'lost') ui.show('lost', { level: game.level.number, coins: earned, missions: missionsDone });
  if (next === 'won' || next === 'lost' || next === 'menu') ui.showModCard(false);
  if (next === 'playing') hooks.onStart();
  else hooks.onPause();
}

function play() {
  newGame();
  countdown = DEMO ? 0 : 3.6;
  shownCount = null;
  briefing = !DEMO && game.level.modifiers?.length > 0;
  ui.showModCard(briefing);
  setState('playing');
}

ui.onAction((action) => {
  audio.unlock();
  audio.play('click');
  switch (action) {
    case 'play': play(); break;
    case 'pause': if (state === 'playing') setState('paused'); break;
    case 'resume': if (state === 'paused') setState('playing'); break;
    case 'restart': play(); break;
    case 'next': levelNumber = save.level; play(); break;
    case 'menu': levelNumber = save.level; newGame(); setState('menu'); break;
    case 'shop': setState('shop'); break;
    // Opened from the menu or from the pause screen; "voltar" goes back to where it came from.
    case 'help': helpFrom = state; setState('help'); break;
    case 'rank': setState('rank'); break;
    case 'rank-save': {
      const name = cleanName(ui.rankName());
      if (!name) { ui.rank({ tab: rankTab, name: save.playerName ?? '', message: 'Apelido precisa de 2 a 16 letras ou números.' }); break; }
      save.playerName = name;
      playerId();
      saveSave(save);
      sendScore(rankingScore(save, weekKey())).then(() => { if (state === 'rank') showRank(); });
      break;
    }
    case 'start-op': if (briefing) { briefing = false; ui.showModCard(false); } break;
    case 'help-back': if (helpFrom === 'paused') setState('paused'); else setState('menu'); break;
    case 'toggle-sound': save.sound = !save.sound; saveSave(save); ui.setToggles(save); hooks.onSettings?.(save); break;
    case 'toggle-vibe': save.vibe = !save.vibe; saveSave(save); ui.setToggles(save); hooks.onSettings?.(save); break;
    default:
      if (action.startsWith('use:')) {
        // Items only work while the run is going (not during the countdown or a notice).
        const id = action.slice(4);
        if (state === 'playing' && countdown <= 0 && announce === null && useItem(game, id)) {
          save.items[id] = Math.max(0, (save.items[id] ?? 0) - 1);
          saveSave(save);
        }
        return;
      }
      const [kind, id] = action.split(':');
      if (kind === 'rank-tab') { showRank(id); return; }
      const buy = { buy: buyUpgrade, 'item-buy': buyItem, 'skin-buy': buySkin, 'skin-pick': pickSkin }[kind];
      if (kind === 'tab') { shopTab = id; ui.show('shop', { save, tab: shopTab }); }
      else if (buy) {
        if (buy(save, id)) { saveSave(save); audio.play('recruit'); haptics.buzz('medium'); }
        ui.show('shop', { save, tab: shopTab });
      } else hooks.onAction?.(action);
  }
});

function pauseIfPlaying() {
  if (state === 'playing') setState('paused');
  input.reset(input.update(0));
}
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseIfPlaying(); else audio.unlock(); });
addEventListener('pagehide', pauseIfPlaying);
addEventListener('blur', pauseIfPlaying);
addEventListener('resize', () => view.resize());
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' || e.key === 'p') {
    if (state === 'playing') setState('paused');
    else if (state === 'paused') setState('playing');
  }
});

function step(dt) {
  stepGame(game, dt, DEMO ? autopilot(game) : { targetX: input.update(dt), targetDz: input.forward() });
}

function afterSteps(events) {
  if (game.shots > lastShots) { hooks.onShots(game.shots - lastShots, game.hits - lastHits, game.squad.weapon); }
  lastShots = game.shots;
  lastHits = game.hits;
  for (const e of events) {
    if (e.type === 'gate') ui.toast(e.value > 0 ? `+${e.value}` : String(e.value), e.value > 0 ? 'good' : 'bad');
    if (e.type === 'weapon') ui.toast(`${WEAPONS[game.squad.weapon].label.toUpperCase()}!`, 'info');
    if (e.type === 'killReward') ui.toast('+1 SOLDADO', 'good');
    if (e.type === 'bossSpawn') { input.resetForward(); ui.toast('CHEFÃO! ARRASTE ↑↓ PARA DESVIAR', 'bad'); }
    if (e.type === 'tankJoined') ui.toast('TANQUE! ZUMBIS MAIS RÁPIDOS!', 'info');
    if (e.type === 'tankDestroyed') ui.toast('TANQUE DESTRUÍDO!', 'bad');
    if (e.type === 'dogIn') ui.toast('CACHORRO ZUMBI!', 'bad');
    if (e.type === 'bossDog') ui.toast('O CHEFÃO SOLTOU UM CACHORRO!', 'bad');
    if (e.type === 'card') ui.toast(`${CARDS[e.card].label.toUpperCase()}!`, 'good');
    if (e.type === 'medkit') ui.toast(`+${e.count} SOLDADOS`, 'good');
    if (e.type === 'card') tally.cards++;
    if (e.type === 'puddleBurn' && e.killed > 0) tally.puddleSteps++;
    if (e.type === 'pee') tally.peed.add(e.id);
    if (e.type === 'zombieKilled' && e.kind === 'dog') { tally.dogKills++; if (!tally.peed.has(e.id)) tally.cleanDogKills++; }
    if (e.type === 'soldierKilled' && e.cause === 'boss') tally.bossLosses++;
    if (e.type === 'bossSpawn') tally.atBoss = game.soldiers.length;
  }
  const fresh = DEMO ? null : newPickupAhead(game, save.seen);
  if (fresh) { save.seen.push(fresh); saveSave(save); ui.announce(fresh); announce = 0.7; hooks.onEvents([{ type: 'newPickup' }], game); }
  hooks.onEvents(events, game);
  if ((game.phase === 'won' || game.phase === 'lost') && !endTimer) {
    const n = game.level.number;
    if (game.phase === 'won') {
      stars = starsFor(game.soldiers.length, peak);
      earned = winCoins(n, stars, game.level.modifiers?.length ?? 0);
      save.level = Math.max(save.level, n + 1);
      levelNumber = save.level;
    } else earned = lossCoins(n, game.squad.z / game.level.length);
    // Test runs (?level, ?soldiers, demo) do not pay nor count for missions.
    if (testRun()) earned = 0;
    save.coins += earned;
    const won = game.phase === 'won';
    missionsDone = testRun() ? [] : applyRun(save, {
      won, stars: won ? stars : 0, kills: game.kills, cards: tally.cards, items: game.itemsUsed,
      hadDog: game.level.zombies.some((z) => z.kind === 'dog') || (game.level.boss.dogs ?? 0) > 0, puddleSteps: tally.puddleSteps,
      dogKills: tally.dogKills, cleanDogKills: tally.cleanDogKills, weapon: game.squad.weapon, bossLosses: tally.bossLosses,
      atBoss: tally.atBoss, modifiers: game.level.modifiers?.length ?? 0,
    }, today());
    if (!testRun()) {
      recordRun(save, { won, stars: won ? stars : 0, coins: earned + missionsDone.reduce((s, m) => s + m.reward, 0), missions: missionsDone.length }, weekKey());
    }
    saveSave(save);
    shareScore();
    endTimer = game.phase === 'won' ? 1.2 : 1;
  }
}

function updateHud() {
  peak = Math.max(peak, game.soldiers.length);
  ui.hud({
    count: game.soldiers.length,
    level: game.level.number,
    progress: game.phase === 'run' ? game.squad.z / game.level.length : 1,
    weapon: game.squad.weapon,
    bossHp: game.phase === 'boss' || (game.phase === 'won' && game.boss.maxHp) ? Math.max(0, game.boss.hp / game.boss.maxHp) : null,
  });
  ui.items(game.itemsLeft, carried, state === 'playing' && countdown <= 0 && game.phase !== 'won' && game.phase !== 'lost');
  ui.buffs(Object.keys(game.buffs).map((id) => ({ id, left: buffLeft(game, id) })).filter((b) => b.left > 0));
}

let last = performance.now();
function frame(now) {
  const frameDt = Math.max(0, Math.min(0.1, (now - last) / 1000));
  last = now;
  let events = [];
  if (state === 'playing' && game && briefing) {
    updateHud();
  } else if (state === 'playing' && game && countdown > 0) {
    countdown -= frameDt;
    const label = countdown > 0.6 ? String(Math.ceil(countdown - 0.6)) : 'VAI!';
    if (label !== shownCount) {
      shownCount = label;
      ui.countdown(label || null);
      if (label) audio.play(label === 'VAI!' ? 'weapon' : 'click');
    }
    if (countdown <= 0) ui.countdown(null);
    updateHud();
  } else if (state === 'playing' && game && announce !== null) {
    announce = Math.max(0, announce - frameDt);
    ui.announceReady(announce === 0);
  } else if (state === 'playing' && game) {
    const steps = advanceClock(clock, frameDt);
    for (let i = 0; i < steps; i++) step(STEP);
    events = game.events.splice(0);
    afterSteps(events);
    updateHud();
    if (endTimer > 0) {
      endTimer -= frameDt;
      if (endTimer <= 0) setState(game.phase === 'won' ? 'won' : 'lost');
    }
  }
  view.render(game, events, state === 'paused' || announce !== null ? 0 : frameDt);
  if (DEBUG) fpsEl.textContent = `${Math.round(view.fps)} fps · ${game.soldiers.length} soldados`;
  requestAnimationFrame(frame);
}

newGame();
setState('menu');
// Keep this device's place on the boards current (the totals may have grown offline).
shareScore();
if (DEMO) play();
requestAnimationFrame(frame);

// Debug hook: advance the game without requestAnimationFrame (hidden tabs do not animate).
if (DEBUG) {
  window.__advance = (seconds, targetX = null) => {
    countdown = 0;
    briefing = false;
    ui.countdown(null);
    ui.showModCard(false);
    let events = [];
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      if (state !== 'playing') break;
      stepGame(game, STEP, { targetX: targetX ?? autopilot(game).targetX });
      const ev = game.events.splice(0);
      afterSteps(ev);
      events = events.concat(ev);
      if (endTimer > 0) { endTimer -= STEP; if (endTimer <= 0) setState(game.phase === 'won' ? 'won' : 'lost'); }
    }
    updateHud();
    view.render(game, events.slice(-200), STEP);
    return { t: game.time, z: game.squad.z, n: game.soldiers.length, phase: game.phase, state };
  };
}
