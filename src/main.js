// Entry point: game states (menu → playing ⇄ paused → won | lost), loop, input, HUD and save.
import { generateLevel, generateBonus } from './level.js';
import { createGame, stepGame, addSoldiers, buffLeft, cardStacks, useItem } from './sim.js';
import { autopilot } from './autopilot.js';
import { createView } from './render/view.js';
import { createUi } from './ui.js';
import { createInput } from './input.js';
import { loadSave, saveSave, normalizeSave, pickSave, saveData, mergePrizes, MAX_LEVEL, saveOwner, loadOwner } from './storage.js';
import { createCloud } from './cloud.js';
import { OLD_HOSTS, NEW_ORIGIN, packMove, unpackMove, movedFits } from './move.js';
import { loadAuth, saveAuth, signUp, logIn, logOut, pushSave, pullSave, emailStatus, setEmail, renameUser, sendFeedback, sendRecord } from './account.js';
import { startRecord, recordStep, recordItem, finishRecord } from './recorder.js';
import { newPickupAhead } from './discovery.js';
import { advanceClock } from './clock.js';
import { HIDDEN_ACCOUNTS, WAVE, waveLabel, PASS, WEAPONS, CARDS, THEMES, WEEKEND_EVENTS, HOLIDAYS, ITEMS, PET_SPECS, SURVEY, SURPRISES, DAILY, recordsRuns } from './config.js';
import { winLines } from './surprises.js';
import { addPassXp, passOf, passReward, passGearOn, togglePassGear, surveyDue, dailyJustOpened, winCoins, operationCoins, newYearPrize, marcoReward, lossCoins, starsFor, buyUpgrade, perksFrom, buyItem, buySkin, pickSkin, runItems, applyRun, refreshMissions, recordRun, rankingScore, claimStreak, buyTraining, meritOf, rankOf, bonusFor, bonusCoins, checkAchievements, openChest, eventFor, buyPet, togglePet, dailyFor, dailyResult, dailyUnlocked, dailyDay, dailyPoints, dailyLoadout, petIsGold, namePet, applyPrizes, buyPetSpec, pickPetSpec, petFindReward, splitAt, splitNote, standingLines, grantEmperor, grantWeekCrown, toggleWeekCrown, weekCrownReady, wornSkin, toggleEmperor, grantWeekStorm, toggleWeekStorm, weekStormReady } from './progress.js';
import { newsFor, markNewsSeen } from './news.js';
import { sendScore, loadBoard, sendDailyWin, fetchStanding, fetchHistory, fetchChamp, fetchPrizes, fetchLostLead, ackPrizes } from './ranking.js';
import { weekKey } from './week.js';
import { needsUpdate, applyUpdate } from './update.js';
import { prankFor, PRANK, QUIZ, quizFor } from './prank.js';
import { shouldAskPush, markPushAsked, enablePush, dropPush } from './push.js';
import { createAudio, shotSound } from './audio.js';
import { createHaptics, createWakeLock } from './device.js';
import { registerServiceWorker, setupInstall } from './pwa.js';
import { readFlags } from './flags.js';

const flags = readFlags();
const DEBUG = flags.debug;
const DEMO = flags.demo;
const STEP = 1 / 60;
// The run being recorded (only the accounts in RECORD, see recorder.js), or null.
let recording = null;

const stageEl = document.getElementById('stage');
const appEl = document.getElementById('app');
const fpsEl = document.getElementById('fps');
fpsEl.hidden = !DEBUG;

const save = loadSave();
// The game moved address (see move.js): the old one hands its save and login over to the new one; the new one keeps
// the more advanced save and the login, if it has none yet.
if (OLD_HOSTS.includes(location.hostname) && navigator.onLine !== false) {
  location.replace(`${NEW_ORIGIN}/${packMove(saveData(save), loadAuth(), loadOwner())}`);
} else {
  const moved = unpackMove(location.hash);
  if (moved) {
    history.replaceState(null, '', location.pathname + location.search);
    const incoming = normalizeSave(moved.save);
    if (movedFits(moved, loadAuth(), loadOwner()) && pickSave(save, incoming) === incoming) {
      mergePrizes(incoming, save);
      for (const k of Object.keys(save)) delete save[k];
      Object.assign(save, incoming);
      saveSave(save);
      if (moved.auth?.user?.id) saveOwner(moved.auth.user.id);
    }
    if (moved.auth?.token && !loadAuth()) saveAuth(moved.auth);
  }
}

const view = createView(stageEl);
const ui = createUi(document);
const input = createInput(stageEl, { width: () => appEl.clientWidth });
ui.setToggles(save);

const audio = createAudio();
const haptics = createHaptics();
const wakeLock = createWakeLock();
function applySettings(s) { audio.enabled = s.sound; audio.off = new Set(s.soundsOff ?? []); haptics.enabled = s.vibe; }
applySettings(save);

// Event → sound and vibration.
const FEEDBACK = {
  barrelDestroyed: ['explode', 'medium'],
  barrelCrash: ['explode', 'heavy'],
  recruitJoined: ['recruit'],
  weapon: ['weapon', 'medium'],
  // No sound when a zombie dies (the owner found it strange); the splash on screen is enough.
  zombieKilled: null,
  soldierKilled: ['soldierDown', 'light'],
  bossSpawn: ['bossRoar', 'heavy'],
  bossKilled: ['explode'],
  zombieExploded: ['explode', 'medium'],
  tankJoined: ['weapon', 'heavy'],
  vehicleGot: ['weapon', 'heavy'],
  truckOn: ['weapon', 'heavy'],
  hostagesFreed: ['weapon', 'heavy'],
  newPickup: ['weapon', 'medium'],
  bossFell: ['explode', 'heavy'],
  bossRose: ['bossRoar', 'heavy'],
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
  bossJump: ['explode', 'heavy'],
  mineBlast: ['explode', 'heavy'],
  bossSplit: ['bossRoar', 'heavy'],
  ammo: ['weapon', 'medium'],
  dogBite: ['bark', 'medium'],
  puddleBurn: ['sizzle', 'medium'],
  airStrike: ['jet', 'heavy'],
  grenade: ['explode', 'heavy'],
  medkit: ['recruit', 'medium'],
  won: ['win', 'win'],
  lost: ['lose', 'lose'],
};
// First operations: the sound of each surprise (SURPRISES).
const SURPRISE_FEEDBACK = { wall: ['bossRoar', 'heavy'], cage: ['gateGood', 'light'], dog: ['bark', 'medium'], tank: ['weapon', 'heavy'], elite: ['gateGood', 'light'], giant: ['bossRoar', 'heavy'] };
const hooks = {
  onEvents(events) {
    for (const e of events) {
      let fb = FEEDBACK[e.type];
      if (e.type === 'surprise') fb = SURPRISE_FEEDBACK[e.id];
      if (e.type === 'gate') fb = e.value > 0 ? ['gateGood', 'light'] : e.value < 0 ? ['gateBad', 'heavy'] : null;
      if (!fb) continue;
      audio.play(fb[0]);
      if (fb[1]) haptics.buzz(fb[1]);
    }
  },
  // One shot sound however many soldiers fire (the limiter spaces them out); a bigger squad sounds fuller and louder.
  // No sound per hit: a beep on every hit was the most irritating noise of the game.
  onShots(shots, hits, weapon, soldiers = 1) {
    audio.play(shotSound(weapon), Math.min(1, Math.log10(1 + soldiers) / Math.log10(300)));
  },
  onStart() { wakeLock.acquire(); },
  onPause() { wakeLock.release(); },
  onSettings: applySettings,
  onAction(action) {
    if (action === 'install-open') installer.open();
    if (action === 'install-now') installer.install();
    if (action === 'install-close') installer.close();
  },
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
let medalsDone = []; // achievements the run that just ended unlocked
let passNote = null; // season pass points and levels of the run that just ended (see addPassXp)
let shopMedals = []; // achievements a purchase just unlocked (shown once on the barracks)
let chest = null; // what the chest gave after a 3-star win ({ coins } or { item, count })
let marco = null; // the campaign-map milestone chest of this win (see MAP), or null
let closeCall = null; // boss life left (0..1) when a run was lost close to beating it
let shopTab = 'upgrades';
let helpFrom = 'menu';
let rankTab = 'level';
let rankAsked = 0; // which board request is the latest (older answers are ignored)
// Online ranking: a random id per device (made the first time it is needed) and the nickname the player chose.
// Account: the session on this device (null when signed out). With one, the save also lives in the cloud.
let auth = loadAuth();
const userName = () => auth?.user.name ?? null;
// Playing needs no login: after a win on every LOGIN_INVITE_EVERY-th operation, players without one are invited to
// make one (so the progress is not lost and they show up in the ranking).
const LOGIN_INVITE_EVERY = 5;
const inviteLogin = (n) => !auth && !testRun() && n % LOGIN_INVITE_EVERY === 0;
// A login is required to play (the owner asked again on 2026-12-13, so every player is known from the first run; not on
// the development computer, which has no account server, nor in the demo). `gate`: the login screen is the required one.
const mustLogIn = () => !auth && !flags.local && !DEMO;
let gate = false;
// Sends the totals for the boards. The server takes one every 5 s per player: a send that hits that limit is tried
// again a moment later, so a daily result right after another send is not dropped.
let shareRetry = 0;
// Answers the status of the send that counted (after the retry, if one was needed).
const shareScore = () => {
  if (!auth || testRun() || !cloud.mine()) return Promise.resolve(0);
  return sendScore({ ...rankingScore(save, weekKey()), token: auth.token }).then((status) => {
    if (status !== 429 || shareRetry) return status;
    return new Promise((done) => { shareRetry = setTimeout(() => { shareRetry = 0; done(shareScore()); }, 6000); });
  });
};
// Daily challenge rivalry: the place before this try (for "you went up from 5th to 2nd") and the record points of
// this try (see splitAt), compared with the best try of the day as they are passed.
let standBefore = null, splits = [null, null, null, null], splitNext = 0;
// The day's leader's record points (null when the player leads or they are unknown: then the player's own record).
let leaderSplits = null;
const keepLeader = (r) => { leaderSplits = r?.leader && !r.leader.me && Array.isArray(r.leader.splits) ? r.leader.splits : null; };
async function askStanding(day) {
  if (!auth || testRun()) return null;
  const r = await fetchStanding(auth.token, day);
  return r?.ok ? r : null;
}
// After a daily win: the ranking lines on the win screen, once the score is in.
async function showStanding(day, sent) {
  const before = standBefore;
  standLines = auth && !testRun() ? ['CONSULTANDO O RANKING…'] : null;
  if (!standLines) return;
  const status = await sent;
  const r = status === 200 ? await askStanding(day) : null;
  if (r?.rank) standBefore = r.rank;
  if (r) keepLeader(r);
  standLines = r ? standingLines(r, before) : ['SEM CONEXÃO: SUA PONTUAÇÃO SOBE QUANDO A INTERNET VOLTAR.'];
  if (state === 'won' && dailyRun) ui.dailyStanding(standLines);
}
let standLines = null;
// A daily challenge win waiting for the day's pot (kept in the save until the server answers, so a lost connection
// only delays it, until that day ends). `show`: the win screen is up and shows the answer.
// `potNote`: what the win screen says about it ('sending', 'offline' or the server's answer; null: nothing).
let potNote = null;
async function sendPot(show = false) {
  const w = save.potPending;
  if (!auth || !w || !cloud.mine()) { if (show) potNote = null; return; }
  if (show) potNote = 'sending';
  const r = await sendDailyWin(auth.token, w.day, w.stars);
  if (r) {
    if (save.potPending?.day === w.day && save.potPending.stars === w.stars) save.potPending = null;
    persist();
  }
  if (!show) return;
  potNote = r ?? 'offline';
  if (state === 'won' && dailyRun) ui.potStatus(potNote);
}
// Prizes waiting on the server (the pot of a day this player won, however long ago): each one is added once (by its
// id, kept in the save), and the server is told only once the save with them is in the cloud, so a cut connection or
// another device can neither lose nor double one.
// Prizes the server had waiting, shown once on the menu: pots, championship places and the emperor.
let prizeNote = { pot: 0, champ: [], week: [], gifts: [], emperor: false, weekCrown: false, weekStorm: false };
// The Brasília day the prizes were last asked for: the game also asks again when the day turns with it open (it only
// asked on opening, so a champion who kept the game open past midnight had the crown on the boards but not the emperor).
let prizesDay = null;
async function checkPrizes() {
  if (!auth || !cloud.mine()) return;
  // Notifications already allowed on this phone: keep its subscription on this account (new login, renewed subscription).
  enablePush(auth.token, false);
  prizesDay = dailyDay();
  const who = auth.user.id;
  const r = await fetchPrizes(auth.token);
  if (!r?.ok || auth?.user.id !== who) return;
  // Yesterday's daily champion: the emperor for today (and the count of titles, for the barracks).
  if (r.weekCrown) { const fresh = save.weekCrown?.from !== r.weekCrown.from; grantWeekCrown(save, r.weekCrown.from, r.weekCrown.until); if (fresh) { prizeNote.weekCrown = true; persist(); } }
  if (r.weekStorm) { const fresh = save.weekStorm?.from !== r.weekStorm.from; grantWeekStorm(save, r.weekStorm.from, r.weekStorm.until); if (fresh) { prizeNote.weekStorm = true; persist(); } }
  // From the challenge of 2026-12-23 on the champion wears the Phoenix; the Emperor goes to last week's winner of the most
  // operations, for the whole week.
  if (r.emperor) { const fresh = save.emperor?.day !== r.emperor; grantEmperor(save, r.emperor, r.titles, r.emperorSkin === 'phoenix' ? 'phoenix' : 'emperor'); if (fresh && !weekCrownReady(save, dailyDay()) && !weekStormReady(save, dailyDay())) prizeNote.emperor = r.emperorSkin === 'phoenix' ? 'phoenix' : 'emperor'; persist(); }
  else if (r.titles > (save.titles ?? 0)) { save.titles = r.titles; persist(); }
  if (!r.prizes?.length) return;
  const fresh = r.prizes.filter((p) => !save.prizes?.[p.id]);
  const added = applyPrizes(save, r.prizes);
  if (added > 0) {
    // A gift (the owner's, written in the database: { kind: 'gift', title, text, coins }) shows with its own message.
    for (const p of fresh) if (p.kind === 'champ') prizeNote.champ.push(p); else if (p.kind === 'week') prizeNote.week.push(p); else if (p.kind === 'gift') prizeNote.gifts.push(p); else prizeNote.pot += p.coins;
    cloud.store();
  }
  const up = await cloud.send();
  const kept = r.prizes.map((p) => p.id).filter((id) => id in (save.prizes ?? {}));
  if (up.ok && auth && kept.length) await ackPrizes(auth.token, kept);
}

// The top of today's challenge, lost to somebody else: told once on the menu. Only asked for whoever played it today, at
// most once a minute.
// The same for the weekly board's prize (see WEEK_PRIZE), for whoever won something this week.
let leadNote = null, weekNote = null, leadAsked = 0;
async function checkLead() {
  const weekly = save.rank?.week === weekKey() && save.rank.weekWins > 0;
  if (DEMO || !auth || !cloud.mine() || (save.daily?.day !== dailyDay() && !weekly) || Date.now() - leadAsked < 60000) return;
  leadAsked = Date.now();
  const who = auth.user.id, r = await fetchLostLead(auth.token);
  if (!r || auth?.user.id !== who) return;
  leadNote = r.lost;
  weekNote = r.weekLost ?? null;
  if (leadNote || weekNote) menuPopups();
}
function leadSeen() { if (auth && leadNote) fetchLostLead(auth.token, leadNote.at); leadNote = null; popupKind = null; popupOpen = false; ui.closePopup(); }
function weekSeen() { if (auth && weekNote) fetchLostLead(auth.token, null, weekNote.at); weekNote = null; popupKind = null; popupOpen = false; ui.closePopup(); }

// This device's save and the account's, kept in step (see cloud.js): the one further ahead stays, on both sides.
const cloud = createCloud({
  save, account: () => auth && { token: auth.token, id: auth.user.id }, pull: pullSave, push: pushSave, signedOut, taken: saveTaken,
});
// Saves on this device and, signed in, sends the save to the account a moment later (several changes, one upload).
function persist() { cloud.changed(); }
function signedOut() { auth = null; saveAuth(null); if (state === 'menu') setState('menu'); }
// Another save (the account's, or what another tab stored) took this one's place: show it. `other`: the one before was
// another account's, and so was the run going on, if any: it is dropped.
function saveTaken(other = false) {
  if (flags.level === null) levelNumber = save.level;
  applySettings(save);
  ui.setToggles(save);
  if (state === 'menu' || (other && state !== 'account')) { bonusOp = null; dailyRun = null; newGame(); setState('menu'); }
  else if (state === 'shop') { refreshMissions(save, today()); ui.show('shop', { save, tab: shopTab }); }
}

async function accountAction(kind) {
  const { username, password, email } = ui.accountForm();
  ui.account({ name: null, gate, busy: true, message: 'Aguarde...', good: true });
  const r = kind === 'signup' ? await signUp(username, password, email) : await logIn(username, password);
  if (!r.ok) { ui.account({ name: null, gate, message: r.error ?? 'Não foi possível continuar.' }); return; }
  auth = { token: r.token, user: r.user };
  // Nobody comes in before the account's own save does: whatever was played until then would be on the progress of
  // whoever was on this device, or on a fresh one.
  if (!(await cloud.open()) && !(await cloud.open())) {
    if (auth) logOut(auth.token);
    auth = null;
    ui.account({ name: null, gate, message: kind === 'signup' ? 'Sua conta foi criada, mas a conexão caiu. Toque em ENTRAR para continuar.' : 'A conexão caiu antes de o seu progresso chegar. Tente de novo.' });
    return;
  }
  saveAuth(auth);
  await checkEmail().catch(() => {});
  shareScore();
  ui.account({ name: userName(), good: true, message: kind === 'signup' ? 'Conta criada! Seu progresso agora fica salvo na nuvem.' : 'Bem-vindo de volta!' });
  // Coming from the required login: straight on to the menu.
  if (gate) { gate = false; setState('menu'); }
}

// Signing out: the progress stays on the device, and stays this account's (whoever comes in next does not get it).
let leaveAnyway = false;
async function leaveAccount() {
  const was = auth;
  if (was) {
    ui.account({ name: userName(), busy: true, good: true, message: 'Saindo...' });
    // What did not go up yet goes first: the save of the next account to come in here takes this one's place. When it
    // cannot go, the player is told, and leaves all the same by asking again.
    const late = new Promise((done) => { setTimeout(done, 8000, { ok: false, status: 0 }); });
    const up = leaveAnyway ? { ok: true } : await Promise.race([cloud.leave(), late]);
    if (!up.ok && auth) {
      leaveAnyway = true;
      ui.account({ name: userName(), message: `${up.status === 0 ? 'Sem conexão: seu' : 'Seu'} último progresso ainda não subiu para a conta. Tente de novo daqui a pouco, ou toque em SAIR outra vez para sair mesmo assim.` });
      return;
    }
    dropPush(was.token);
    logOut(was.token);
  }
  leaveAnyway = false;
  auth = null; saveAuth(null); emailAsk = null;
  if (state !== 'account') setState('account');
  gate = mustLogIn();
  ui.account({ name: null, gate, good: true, message: 'Você saiu. O progresso continua neste aparelho.' });
}

async function showRank(tab = rankTab) {
  rankTab = tab;
  const ask = ++rankAsked;
  ui.show('rank', { tab, name: userName() });
  if (!auth) { ui.rank({ tab, name: null, message: 'Faça login para aparecer no ranking.' }); }
  else ui.rank({ tab, name: userName() });
  try {
    const board = tab === 'history' ? (auth ? await fetchHistory(auth.token) : null) : tab === 'champ' ? (auth ? await fetchChamp(auth.token) : null)
      : await loadBoard(tab === 'champweek' ? 'week' : tab, auth?.user.id, tab === 'daily' ? dailyDay() : '');
    if ((tab === 'history' || tab === 'champ') && !board?.ok) throw new Error('offline');
    if (ask === rankAsked && state === 'rank') ui.rank({ tab, name: userName(), board });
  } catch {
    if (ask === rankAsked && state === 'rank') ui.rank({ tab, name: userName(), message: 'Ranking indisponível agora. Tente de novo mais tarde.' });
  }
}
let carried = {}; // items this run took from the stock
let rematch = { op: 0, losses: 0 }; // defeats to the boss that gets up, in a row, while the game is open
// What the current run did, for the missions.
let tally = null;
const freshTally = () => ({ cards: 0, puddleSteps: 0, peed: new Set(), dogKills: 0, cleanDogKills: 0, bossLosses: 0, atBoss: 0, met: [], stopped: false });
// Today's local date: the daily missions change with it.
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const testRun = () => DEMO || flags.level !== null || flags.soldiers > 1;

// The river stage being played (its operation number), or null in a normal operation.
let bonusOp = null;
// The daily challenge being played ({ day, op, attempt } from dailyFor), or null.
let dailyRun = null;
// Points of the last daily challenge run ({ points, kills, bossSeconds }).
let dailyScore = null;
function newGame() {
  // Every try draws new weapons (the demo keeps the default draw).
  // The daily challenge: the same top loadout for everyone (items free, not from the stock).
  const loadout = !DEMO && dailyRun ? dailyLoadout(dailyRun) : null;
  carried = DEMO ? {} : loadout ? loadout.items : runItems(save);
  const attempt = DEMO ? 0 : 1 + Math.floor(Math.random() * 1e6);
  // Weekend events stay out of the daily challenge: everyone plays it the same, any day of the week.
  const ev = dailyRun ? null : weekendEvent();
  const perks = DEMO ? undefined : loadout ? loadout.perks : perksFrom(save.upgrades, save.training);
  if (perks && ev?.cardTime) perks.cardTime *= ev.cardTime;
  // The recalibration tried first on the owner's test account, for everyone since 2026-12-19 (never in the daily).
  const tuning = !DEMO ? 'next' : null;
  const surprises = !DEMO && !bonusOp && !dailyRun;
  // Waves of ten (WAVE), for now only on the owner's test account.
  const waves = surprises && !!auth && WAVE.users.includes(auth.user.id);
  const lvl = bonusOp ? generateBonus(bonusOp, attempt, { tuning }) : dailyRun ? generateLevel(dailyRun.op, dailyRun.attempt, { daily: dailyRun.theme ? dailyRun : null }) : generateLevel(levelNumber, attempt, { tuning, surprises, waves, hostages: surprises, vehicles: surprises });
  // Operation 5: the boss that gets up is a little softer after each defeat to it (BOSS_RISE.ease).
  const eased = surprises && rematch.op === levelNumber ? rematch.losses : 0;
  // The war dog goes with its specialization (the daily challenge brings its own); the Farejador's finds vary per try.
  const petOption = loadout ? loadout.pet : !DEMO && save.pet?.on ? save.pet.spec ?? 'attack' : false;
  // Daily challenge from DAILY.reserveFrom on: soldiers past 300 wait in a reserve and count in the score. The owner's
  // hidden test account has it already, to try it out.
  const reserve = !!dailyRun && (dailyRun.day >= DAILY.reserveFrom || (!!auth && HIDDEN_ACCOUNTS.includes(auth.user.id)));
  game = createGame(lvl, { perks, items: carried, pet: petOption, petSeed: dailyRun ? dailyRun.attempt : attempt, eased, ...(reserve && { reserve: true }) });
  if (ev?.soldiers) addSoldiers(game, ev.soldiers);
  // Holiday look (fireworks, party hats): only drawn, the simulation never reads it.
  if (ev?.party) game.party = true;
  // Every account but the owner's main one records the run (see RECORD), to replay it exactly and see how they play.
  const extraAdd = Math.max(0, flags.soldiers - 1);
  recording = !DEMO && auth && recordsRuns(auth.user.id) ? startRecord({
    kind: bonusOp ? 'bonus' : dailyRun ? 'daily' : 'normal', op: bonusOp ?? (dailyRun ? dailyRun.op : levelNumber),
    attempt: dailyRun ? dailyRun.attempt : attempt, daily: dailyRun?.theme ? dailyRun : null, at: Date.now(), tuning: dailyRun ? null : tuning, surprises, ...(waves && { waves: true }), ...(surprises && { hostages: true, vehicles: true }),
    options: { perks, items: carried, pet: petOption, petSeed: dailyRun ? dailyRun.attempt : attempt, eased, ...(reserve && { reserve: true }) }, adds: [ev?.soldiers ?? 0, extraAdd],
  }) : null;
  game.skin = wornSkin(save, dailyDay());
  // The war dog's look and name (render only): golden once the golden uniform was bought.
  game.petGold = petIsGold(save);
  game.petName = save.pet?.owned ? save.pet.name ?? '' : '';
  // Season pass looks: the arctic dog and the ice shots, with any uniform.
  game.petLook = passGearOn(save, 'pet');
  game.shots = passGearOn(save, 'shots');
  tally = freshTally();
  splits = [null, null, null, null];
  splitNext = 0;
  const extra = flags.soldiers - 1;
  if (extra > 0) addSoldiers(game, extra);
  input.reset(0);
  announce = null;
  ui.hideAnnounce();
  ui.surprise(null);
  ui.backHint(false);
  clock.acc = 0;
  lastShots = 0;
  lastHits = 0;
  peak = 1;
  endTimer = 0;
  view.load(game);
  ui.modifiers(game.level.modifiers ?? [], SURPRISES[game.level.surprise]?.scene ?? THEMES[game.level.theme] ?? null, dailyRun ? (dailyRun.theme ? { theme: game.level.theme, boss: game.level.boss.kind, spec: game.pet?.spec, hard: save.level <= DAILY.minOp } : true) : false, game.level.waves ? waveLabel(game.level.number) : null);
  ui.showModCard(false);
  ui.buffs([]);
  if (DEBUG) window.__game = game;
}

// Notices on the menu, one at a time: what's new, then the prize for days in a row, then "download the app".
// They wait for the cloud save (`ready`), so a prize already taken on another device is not paid twice.
let ready = Promise.resolve();
let popupOpen = false;
// Accounts made before sign-up asked for an e-mail are asked for one on the menu (once per opening of the game, with a
// "later" option). `emailAsk`: null before the check, true while the account still has none.
let emailAsk = null, emailAskedNow = false, popupKind = null;
// The survey: asked to logged-in players from Operation SURVEY.fromLevel on who have not answered this
// SURVEY.id yet. The answer is kept in the save at once, so it is never asked twice, and sent (again later if offline).
let fbChoice = null;
// The survey (see surveyDue): the first look marks where the player is, so the save is kept when that changes.
const needsFeedback = () => {
  if (!auth) return false;
  const before = save.surveyStart?.id;
  const due = surveyDue(save, SURVEY);
  if (save.surveyStart?.id !== before) persist();
  return due;
};
function sendPendingFeedback() {
  const f = save.feedback;
  if (!auth || !f || f.sent || f.id !== SURVEY.id || !cloud.mine()) return;
  sendFeedback(auth.token, f.id, f.choice, f.text, save.level, f.wins).then((r) => { if (r.ok && save.feedback === f) { f.sent = true; persist(); } });
}
async function checkEmail() {
  if (!auth) { emailAsk = null; return; }
  const r = await emailStatus(auth.token);
  emailAsk = r.ok ? !r.hasEmail : null;
}
function storageOrNull() { try { return localStorage; } catch { return null; } }
// This weekend's event (none on weekdays, nor in the demo).
const weekendEvent = () => { if (DEMO) return null; const id = eventFor(new Date()); return WEEKEND_EVENTS[id] ?? (HOLIDAYS[id] && { ...HOLIDAYS[id], holiday: true }) ?? null; };
const menuData = () => ({ event: weekendEvent(), daily: DEMO || !dailyUnlocked(save) ? null : { ...dailyFor(dailyDay()), best: save.daily?.day === dailyDay() ? save.daily.best : 0 }, level: levelNumber, coins: save.coins, user: userName(), rank: rankOf(meritOf(save)), bonus: DEMO ? null : bonusFor(save) });
function menuPopups() {
  if (state !== 'menu' || popupOpen || DEMO || (auth && !cloud.mine())) return;
  if (auth && prizesDay && prizesDay !== dailyDay()) { checkPrizes().catch(() => {}).then(() => { if (state === 'menu') { ui.show('menu', menuData()); menuPopups(); } }); return; }
  // The owner's joke for one friend (prank.js): before anything else, once per device.
  const quiz = auth ? quizFor(auth.user.id, storageOrNull()) : false;
  if (quiz !== false) { popupOpen = true; popupKind = `quiz${quiz}`; ui.joke(QUIZ.steps[quiz]); return; }
  // Nothing stands between a new player and the first run: news, daily prize and app notice wait for the first win.
  if (save.level <= 1) return;
  const news = newsFor(storageOrNull(), false);
  if (news) { popupOpen = true; popupKind = 'news'; ui.news(news); return; }
  // The survey (SURVEY): once per account, for whoever has played a few runs; it only closes with an answer.
  if (needsFeedback()) { popupOpen = true; popupKind = 'feedback'; fbChoice = null; ui.feedback(null, '', save.level <= SURVEY.earlyUntil); return; }
  // Medals won before they paid prizes: paid once here (after the cloud save, so never twice).
  const coinsBefore = save.coins;
  checkAchievements(save, null);
  if (save.coins !== coinsBefore) { persist(); ui.show('menu', menuData()); }
  if (prizeNote.pot > 0 || prizeNote.champ.length || prizeNote.week.length || prizeNote.gifts.length || prizeNote.emperor || prizeNote.weekCrown || prizeNote.weekStorm) { const note = prizeNote; prizeNote = { pot: 0, champ: [], week: [], gifts: [], emperor: false, weekCrown: false, weekStorm: false }; popupOpen = true; popupKind = null; ui.potWon(note); ui.show('menu', menuData()); return; }
  if (leadNote?.day === dailyDay() && auth) { popupOpen = true; popupKind = 'lead'; ui.leadLost(leadNote); return; }
  if (weekNote?.week === weekKey() && auth) { popupOpen = true; popupKind = 'weekLead'; ui.weekLeadLost(weekNote); return; }
  // Phone notifications: offered once per phone, to a logged-in player (iPhone: only the installed app).
  if (auth && shouldAskPush()) { markPushAsked(); popupOpen = true; popupKind = 'push'; ui.askPush(); return; }
  if (auth && emailAsk && !emailAskedNow) { emailAskedNow = true; popupOpen = true; popupKind = 'email'; ui.askEmail(); return; }
  const got = claimStreak(save, today());
  if (got) {
    persist();
    popupOpen = true; popupKind = null;
    ui.streak(got, save.level);
    ui.show('menu', menuData());
    return;
  }
  installer.maybeShow();
}

// A new version waiting for the player to be back on the menu (never reload in the middle of a run).
let updateWaiting = false;
async function checkUpdate() {
  if (flags.local || DEMO || updateWaiting) return;
  if (!(await needsUpdate())) return;
  updateWaiting = true;
  if (state === 'menu' || state === 'account') applyUpdate();
}

function setState(next) {
  if (next === 'menu' && updateWaiting) { applyUpdate(); return; }
  if (next === 'menu' && mustLogIn()) next = 'account';
  state = next;
  if (next === 'menu') { ui.show('menu', menuData()); ready.then(menuPopups).then(checkLead); }
  else if (next === 'shop') { refreshMissions(save, today()); persist(); ui.show('shop', { save, tab: shopTab }); }
  else if (next === 'account') { leaveAnyway = false; gate = mustLogIn(); ui.show('account'); ui.account({ name: userName(), gate }); }
  else if (next === 'help') ui.show('help');
  else if (next === 'map') {
    // The campaign map; the other players (overall board: highest operation won) come in when the server answers.
    const mySkin = wornSkin(save, dailyDay()) ?? 'blue';
    ui.show('map', { level: levelNumber, players: [], skin: mySkin });
    loadBoard('level', auth?.user.id).then((d) => {
      if (state !== 'map') return;
      // The uniform each one wears (the champions' ones come from their frames, which the server knows best).
      const players = (d.rows ?? []).filter((r) => !r.me && r.name).map((r) => ({ name: r.name, op: Math.round(r.score), skin: r.crown ? 'emperor' : r.storm ? 'bolt' : r.phoenix ? 'phoenix' : r.skin ?? (r.gold ? 'gold' : 'blue') }));
      if (players.length) ui.map({ level: levelNumber, players, skin: mySkin });
    }).catch(() => {});
  }
  else if (next === 'sound') { ui.show('sound'); ui.setToggles(save); }
  else if (next === 'pass') {
    // The season pass: this month's track (or the first one, before it begins) and the days left in the month.
    const day = dailyDay(), pass = passOf(save, day), month = pass?.month ?? PASS.from;
    const [y, m] = month.split('-').map(Number), last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const rewards = Array.from({ length: PASS.levels }, (_, i) => ({ level: i + 1, ...passReward(i + 1, month, save.level) }));
    ui.show('pass', { pass, start: PASS.from, track: { ...PASS, rewards }, left: pass ? last - Number(day.slice(8)) + 1 : 0 });
  }
  else if (next === 'rank') showRank();
  else if (next === 'playing') ui.show(null);
  else if (next === 'paused') ui.show('pause');
  else if (next === 'won') ui.show('won', { level: game.level.number, soldiers: game.soldiers.length + (game.reserve ?? 0), stars, coins: earned, missions: missionsDone, medals: medalsDone, pass: passNote, chest, marco, marcoAt: game.level.number, invite: !bonusOp && !dailyRun && inviteLogin(game.level.number), bonus: bonusOp, daily: dailyRun && { best: save.daily?.best ?? 0, potNote, standLines, ...dailyScore }, nextBonus: bonusOp || DEMO ? null : bonusFor(save), ...firstOpsLines() });
  else if (next === 'lost') ui.show('lost', { level: game.level.number, coins: earned, missions: missionsDone, medals: medalsDone, pass: passNote, closeCall, bonus: bonusOp, daily: !!dailyRun, progress: game.squad.z / game.level.length,
    tip: game.boss.furious ? 'Quando ele levantar, arraste para baixo: o batalhão recua e continua atirando.' : null });
  if (next === 'won' || next === 'lost' || next === 'menu') { ui.showModCard(false); ui.surprise(null); }
  if (next === 'playing') hooks.onStart();
  else hooks.onPause();
}

// First operations: what their win screen adds (see winLines), and the daily challenge the moment it opens.
function firstOpsLines() {
  if (DEMO || dailyRun) return {};
  const n = game.level.number;
  return { ...winLines(save, n, { river: bonusOp || testRun() ? null : bonusFor(save), onRiver: !!bonusOp }), opened: !bonusOp && dailyJustOpened(save, n) };
}

function play(bonus = null, daily = null) {
  bonusOp = bonus;
  // Entering the daily challenge (not a replay of it): where the player stood before trying.
  if (daily && dailyRun?.day !== daily.day) { standBefore = null; leaderSplits = null; askStanding(daily.day).then((r) => { if (r?.rank) standBefore = r.rank; keepLeader(r); }); }
  dailyRun = daily;
  newGame();
  countdown = DEMO ? 0 : 3.6;
  shownCount = null;
  briefing = !DEMO && (!!dailyRun || game.level.modifiers?.length > 0 || !!THEMES[game.level.theme]);
  ui.showModCard(briefing);
  setState('playing');
}

ui.onAction((action) => {
  audio.unlock();
  audio.play('click');
  switch (action) {
    // The river stage, when one is waiting (after operations 15, 25, 35...), comes straight on as the next stage.
    case 'play': play(DEMO || testRun() ? null : bonusFor(save)); break;
    case 'daily': if (!DEMO && dailyUnlocked(save)) { levelNumber = save.level; play(null, dailyFor(dailyDay())); } break;
    case 'pause': if (state === 'playing') setState('paused'); break;
    case 'resume': if (state === 'paused') setState('playing'); break;
    // A river stage has one try: after it, "try again" goes on to the next operation.
    case 'restart': play(state === 'paused' ? bonusOp : null, dailyRun); break;
    case 'next': levelNumber = save.level; play(DEMO || testRun() ? null : bonusFor(save)); break;
    case 'menu': levelNumber = save.level; bonusOp = null; dailyRun = null; newGame(); setState('menu'); break;
    case 'shop': setState('shop'); break;
    case 'pass': setState('pass'); break;
    case 'map': setState('map'); break;
    // Opened from the menu or from the pause screen; "voltar" goes back to where it came from.
    case 'help': helpFrom = state; setState('help'); break;
    case 'sound': setState('sound'); break;
    case 'rank': setState('rank'); break;
    case 'daily-rank': rankTab = 'daily'; setState('rank'); break;
    case 'account': setState('account'); break;
    case 'acc-login': accountAction('login'); break;
    case 'acc-signup': accountAction('signup'); break;
    case 'acc-go': accountAction(ui.accMode()); break;
    case 'acc-rename': {
      const typed = ui.accountRename();
      if (!typed || !auth) break;
      ui.account({ name: userName(), good: true, message: 'Salvando...' });
      renameUser(auth.token, typed).then((r) => {
        if (r.ok && r.user) { auth = { ...auth, user: r.user }; saveAuth(auth); shareScore(); }
        ui.account({ name: userName(), good: r.ok, message: r.ok ? `Agora você é ${r.user.name}.` : r.error ?? 'Não foi possível trocar o nome.' });
      });
      break;
    }
    case 'acc-email': {
      const typed = ui.accountEmail();
      ui.account({ name: userName(), good: true, message: 'Salvando...' });
      setEmail(auth?.token, typed).then((r) => {
        if (r.ok) emailAsk = false;
        ui.account({ name: userName(), good: r.ok, message: r.ok ? 'E-mail salvo.' : r.error ?? 'Não foi possível salvar.' });
      });
      break;
    }
    case 'acc-logout': leaveAccount(); break;
    case 'email-later':
      popupKind = null; popupOpen = false; ui.closePopup(); menuPopups();
      break;
    case 'lead-later': if (popupKind === 'weekLead') weekSeen(); else leadSeen(); menuPopups(); break;
    case 'push-later': popupKind = null; popupOpen = false; ui.closePopup(); menuPopups(); break;
    case 'popup-close':
      if (!popupOpen) break;
      if (popupKind === 'push') { const token = auth?.token; popupKind = null; popupOpen = false; ui.closePopup(); enablePush(token).finally(() => menuPopups()); break; }
      if (popupKind === 'quiz0') { quizFor(auth?.user.id, storageOrNull()); popupKind = 'quiz1'; ui.joke(QUIZ.steps[1]); break; }
      if (popupKind === 'weekLead') { weekSeen(); levelNumber = save.level; play(DEMO || testRun() ? null : bonusFor(save)); break; }
      if (popupKind === 'lead') { leadSeen(); if (dailyUnlocked(save)) { levelNumber = save.level; play(null, dailyFor(dailyDay())); } break; }
      if (popupKind === 'feedback') {
        if (!fbChoice) { ui.feedback(null, 'Escolha uma das opções para continuar.', save.level <= SURVEY.earlyUntil); break; }
        save.feedback = { id: SURVEY.id, choice: fbChoice, text: ui.feedbackTyped().slice(0, SURVEY.textMax), sent: false, wins: save.stats?.bosses ?? 0 };
        persist();
        sendPendingFeedback();
        popupKind = null; popupOpen = false; ui.closePopup();
        ui.toast('OBRIGADO PELA SUA OPINIÃO!', 'good');
        menuPopups();
        break;
      }
      if (popupKind === 'email') {
        const typed = ui.emailTyped();
        if (!typed) break;
        ui.askEmail('Salvando...');
        setEmail(auth?.token, typed).then((r) => {
          if (!r.ok) { ui.askEmail(r.error ?? 'Não foi possível salvar. Tente de novo.'); return; }
          emailAsk = false; popupKind = null; popupOpen = false; ui.closePopup(); menuPopups();
        });
        break;
      }
      // Only closing the news itself marks it seen: closing any other popup (prize, promotion, chest) used to mark the
      // newest news seen too, so a player could miss it without ever seeing it (the owner, 2026-12-22).
      if (popupKind === 'news') markNewsSeen(storageOrNull());
      popupKind = null;
      popupOpen = false;
      ui.closePopup();
      menuPopups();
      break;
    case 'invite-later': ui.hideInvite(); break;
    case 'start-op': if (briefing) { briefing = false; ui.showModCard(false); } break;
    case 'help-back': if (helpFrom === 'paused') setState('paused'); else setState('menu'); break;
    case 'toggle-sound': save.sound = !save.sound; persist(); ui.setToggles(save); hooks.onSettings?.(save); break;
    case 'pet-name': if (namePet(save, ui.petNameTyped())) { persist(); ui.show('shop', { save, tab: shopTab }); } break;
    case 'toggle-vibe': save.vibe = !save.vibe; persist(); ui.setToggles(save); hooks.onSettings?.(save); break;
    default:
      if (action.startsWith('use:')) {
        // Items only work while the run is going (not during the countdown or a notice).
        const id = action.slice(4);
        const lent = game?.lent[id] > 0; // lent by the operation: it goes first, and the stock stays
        if (state === 'playing' && countdown <= 0 && announce === null && useItem(game, id)) {
          if (recording) recordItem(recording, id);
          if (!dailyRun && !lent && ITEMS[id]) save.items[id] = Math.max(0, (save.items[id] ?? 0) - 1); // the truck is not from the stock
          persist();
        }
        return;
      }
      const [kind, id] = action.split(':');
      if (kind === 'acc-mode') { ui.accountMode(id); return; }
      if (kind === 'map-go') { ui.mapGo(Number(id), true); return; }
      if (kind === 'fb') { if (popupKind === 'feedback') { fbChoice = id; ui.feedback(fbChoice, '', save.level <= SURVEY.earlyUntil); } return; }
      if (kind === 'toggle-group') {
        const off = new Set(save.soundsOff ?? []);
        if (off.has(id)) off.delete(id); else off.add(id);
        save.soundsOff = [...off];
        persist(); ui.setToggles(save); hooks.onSettings?.(save);
        return;
      }
      if (kind === 'rank-tab') { showRank(id); return; }
      const buy = { buy: buyUpgrade, 'item-buy': buyItem, 'skin-buy': buySkin, 'skin-pick': pickSkin, 'pet-buy': buyPet, 'pet-toggle': togglePet, 'pet-spec-buy': buyPetSpec, 'pet-spec-pick': pickPetSpec, 'emperor-toggle': (sv) => toggleEmperor(sv, dailyDay()), 'weekcrown-toggle': (sv) => toggleWeekCrown(sv, dailyDay()), 'weekstorm-toggle': (sv) => toggleWeekStorm(sv, dailyDay()), passgear: (sv, g) => togglePassGear(sv, g.replace('.', ':')) }[kind];
      if (kind === 'tab') { shopTab = id; ui.show('shop', { save, tab: shopTab }); }
      else if (kind === 'train') {
        const before = rankOf(meritOf(save));
        if (buyTraining(save, id)) {
          persist(); shareScore(); audio.play('recruit'); haptics.buzz('medium');
          const after = rankOf(meritOf(save));
          if (after.index > before.index) { popupOpen = true; popupKind = null; ui.promoted(after); audio.play('win'); }
          shopMedals = checkAchievements(save, null);
          persist();
        }
        ui.show('shop', { save, tab: shopTab, medals: shopMedals });
        shopMedals = [];
      }
      else if (buy) {
        if (buy(save, id)) {
          shopMedals = checkAchievements(save, null);
          persist(); shareScore(); audio.play('recruit'); haptics.buzz('medium');
        }
        ui.show('shop', { save, tab: shopTab, medals: shopMedals });
        shopMedals = [];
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
// Fit the game to the area that is really visible (a phone's bottom bar can cover part of 100dvh).
function fitScreen() {
  const h = window.visualViewport?.height ?? innerHeight;
  document.documentElement.style.setProperty('--app-h', `${Math.round(h)}px`);
  view.resize();
}
fitScreen();
addEventListener('resize', fitScreen);
window.visualViewport?.addEventListener('resize', fitScreen);
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' || e.key === 'p') {
    if (state === 'playing') setState('paused');
    else if (state === 'paused') setState('playing');
  }
});

function step(dt) {
  const move = DEMO ? autopilot(game) : { targetX: input.update(dt), targetDz: input.forward() };
  if (recording) recordStep(recording, move);
  stepGame(game, dt, move);
}

function afterSteps(events) {
  if (game.shots > lastShots) { hooks.onShots(game.shots - lastShots, game.hits - lastHits, game.squad.weapon, game.soldiers.length); }
  lastShots = game.shots;
  lastHits = game.hits;
  for (const e of events) {
    if (e.type === 'gate') ui.toast(e.value > 0 ? `+${e.value}` : String(e.value), e.value > 0 ? 'good' : 'bad');
    if (e.type === 'weapon') ui.toast(`${WEAPONS[game.squad.weapon].label.toUpperCase()}!`, 'info');
    if (e.type === 'killReward') ui.toast('+1 SOLDADO', 'good');
    if (e.type === 'bossSpawn') { input.resetForward(); if (!game.level.boss.giant) ui.toast('CHEFÃO! ARRASTE ↑↓ PARA DESVIAR', 'bad'); }
    if (e.type === 'tankJoined') ui.toast('TANQUE! ZUMBIS MAIS RÁPIDOS!', 'info');
    if (e.type === 'vehicleGot') ui.toast('CAMINHÃO PRONTO!', 'info');
    if (e.type === 'truckOn') ui.toast('ATROPELA TUDO!', 'info');
    if (e.type === 'hostagesFreed') ui.toast(`REFÉNS SALVOS! +${e.count}`, 'info');
    if (e.type === 'hostagesLost') ui.toast('REFÉNS PERDIDOS', 'info');
    if (e.type === 'tankDestroyed') ui.toast('TANQUE DESTRUÍDO!', 'bad');
    if (e.type === 'dogIn') ui.toast('CACHORRO ZUMBI!', 'bad');
    if (e.type === 'ammo') ui.toast('MUNIÇÃO EXTRA! +50% DE TIROS', 'good');
    if (e.type === 'bossDog') ui.toast('O CHEFÃO SOLTOU UM CACHORRO!', 'bad');
    if (e.type === 'mineBlast') ui.toast(e.killed ? `MINA! -${e.killed}` : 'MINA!', 'bad');
    if (e.type === 'barrelDestroyed' && e.cage) ui.toast(`${e.reward.count} LIVRES!`, 'info');
    if (e.type === 'item' && e.lent) ui.surprise(null); // it did what the banner asked for
    if (e.type === 'bossRose') ui.surprise(SURPRISES[game.level.surprise]?.banner?.rise ?? 'ELE LEVANTOU!', 'bad boss');
    if (e.type === 'surprise') { const text = SURPRISES[game.level.surprise]?.banner?.[e.id]; if (text) ui.surprise(text, { wall: 'bad', giant: 'bad boss' }[e.id] ?? 'good'); }
    if (e.type === 'bossSplit') ui.toast('O DIVISOR SOLTOU DOIS BRUTAMONTES!', 'bad');
    if (e.type === 'card') ui.toast(`${CARDS[e.card].label.toUpperCase()}!`, 'good');
    if (e.type === 'medkit') ui.toast(`+${e.count} SOLDADOS`, 'good');
    if (e.type === 'speed') ui.toast('VELOCIDADE!', 'info');
    // The Farejador's find goes straight to the save (not in the daily challenge nor in test runs); the effect shows it.
    if (e.type === 'petFind') {
      if (dailyRun || testRun()) { e.coins = 0; e.label = 'ALGO (NÃO VALE NO DESAFIO)'; }
      else { e.coins = petFindReward(save, e, game.level.number); e.label = e.kind === 'item' ? ITEMS[e.item].label.toUpperCase() : null; persist(); }
      ui.toast(e.kind === 'coins' && e.coins ? `O CÃO ACHOU ${e.coins} MOEDAS!` : `O CÃO ACHOU ${e.label ?? 'ALGO'}!`, 'good');
    }
    // The current is explained once, when it first pulls; after that the squad's sway shows it.
    if (e.type === 'current' && !tally.current) { tally.current = true; ui.toast('CORRENTEZA! ARRASTE CONTRA ELA', 'info'); }
    if (e.type === 'card') tally.cards++;
    if (e.type === 'puddleBurn' && e.killed > 0) tally.puddleSteps++;
    if (e.type === 'pee') tally.peed.add(e.id);
    // The boss's dogs never pee, so only road dogs count for "before it pees".
    if (e.type === 'zombieKilled' && e.kind === 'dog') { tally.dogKills++; if (!e.rush && !tally.peed.has(e.id)) tally.cleanDogKills++; }
    if (e.type === 'soldierKilled' && e.cause === 'boss') tally.bossLosses++;
    if (e.type === 'bossSpawn') tally.atBoss = game.soldiers.length;
  }
  const fresh = DEMO ? null : newPickupAhead(game, [...save.seen, ...tally.met]);
  if (fresh) {
    tally.met.push(fresh);
    const lent = game.barrels.some((b) => b.alive && b.lent && b.reward.weapon === fresh), again = SURPRISES[game.level.surprise]?.banner?.weapon;
    // Daily challenge: its weapons are the day's, for everybody. They are only named, without stopping a run that is worth
    // points, and stay to be introduced on the player's own road.
    if (dailyRun) {
      const ids = [fresh];
      for (let id = newPickupAhead(game, [...save.seen, ...tally.met]); id; id = newPickupAhead(game, [...save.seen, ...tally.met])) { ids.push(id); tally.met.push(id); }
      ui.pickupsAhead(ids);
    }
    else if (lent && again) ui.surprise(again); // Operation 10: it was already introduced
    // First operations: one stop per road at most, with the surprise on top; another new weapon waits for its own road.
    // A lent one is not marked as met, so it is introduced again when it comes to stay.
    else if (!(game.level.surprise && tally.stopped)) {
      tally.stopped = true;
      if (!lent) { save.seen.push(fresh); persist(); }
      ui.announce(fresh, lent); announce = 0.7; hooks.onEvents([{ type: 'newPickup' }], game);
    }
  }
  hooks.onEvents(events, game);
  if ((game.phase === 'won' || game.phase === 'lost') && !endTimer) {
    if (recording && auth) { sendRecord(auth.token, finishRecord(recording, game)); recording = null; }
    const n = game.level.number;
    const tallyRun = (won, extra) => (testRun() ? [] : checkAchievements(save, {
      won, kills: game.kills, dogKills: tally.dogKills, cards: tally.cards, bossLosses: tally.bossLosses, atBoss: tally.atBoss,
      lost: game.casualties ?? 0, items: game.itemsUsed ?? 0, peak, seconds: game.time, ...extra,
    }));
    chest = null;
    marco = null;
    // "Faltou pouco": the run was lost against the boss with a tenth of its life or less left.
    closeCall = game.phase === 'lost' && !bonusOp && !(game.level.boss.rises && !game.boss.furious) && game.boss.maxHp && game.boss.hp > 0 && game.boss.hp / game.boss.maxHp <= 0.1
      ? game.boss.hp / game.boss.maxHp : null;
    if (dailyRun) {
      // Daily challenge: never moves the operation; the first win of the day pays, the best of the day goes to its board.
      const won = game.phase === 'won';
      stars = won ? starsFor(game.soldiers.length, peak) : 0;
      const bossSeconds = Math.round(game.time - (game.bossAt ?? game.time));
      dailyScore = { points: dailyPoints({ kills: game.kills, soldiers: game.soldiers.length + (game.reserve ?? 0), bossSeconds }), kills: game.kills, bossSeconds };
      const prevBest = save.daily?.day === dailyRun.day ? save.daily.best : 0;
      dailyScore.record = won && dailyScore.points > prevBest;
      dailyScore.prevBest = prevBest;
      earned = testRun() ? 0 : dailyResult(save, dailyRun.day, { won, points: dailyScore.points, stars, splits });
      potNote = null;
      if (won && !testRun()) save.potPending = { day: dailyRun.day, stars };
      missionsDone = []; medalsDone = [];
      passNote = won && !testRun() ? addPassXp(save, dailyDay(), { dailyWin: true }) : null;
      persist();
      const sent = shareScore();
      if (won && !testRun()) { sendPot(true); showStanding(dailyRun.day, sent); }
      endTimer = won ? 1.2 : 1;
      return;
    }
    if (bonusOp) {
      // River stage: one try; pays about three times the operation when won, and never changes the operation.
      stars = game.phase === 'won' ? starsFor(game.soldiers.length, peak) : 0;
      earned = testRun() ? 0 : Math.round((game.phase === 'won' ? bonusCoins(n, stars) : lossCoins(n, game.squad.z / game.level.length)) * (weekendEvent()?.coins ?? 1));
      save.coins += earned;
      if (n < save.level || flags.level !== null) save.bonusDone = Math.max(save.bonusDone ?? 0, n);
      missionsDone = [];
      medalsDone = tallyRun(game.phase === 'won', { bonus: true, stars });
      passNote = testRun() ? null : addPassXp(save, dailyDay(), { won: game.phase === 'won', stars });
      if (!testRun()) recordRun(save, { won: false, stars: 0, coins: earned, missions: 0 }, weekKey());
      persist();
      shareScore();
      endTimer = game.phase === 'won' ? 1.2 : 1;
      return;
    }
    if (game.phase === 'won') {
      stars = starsFor(game.soldiers.length, peak);
      earned = operationCoins(n, stars, game.level.modifiers?.length ?? 0);
      // Not when the save was set back during the run (by hand in the database): that operation is ahead of it now.
      if (n <= save.level || flags.level !== null) save.level = Math.max(save.level, n + 1);
      levelNumber = save.level;
      rematch = { op: 0, losses: 0 };
    } else {
      earned = lossCoins(n, game.squad.z / game.level.length);
      if (game.boss.furious) rematch = { op: n, losses: (rematch.op === n ? rematch.losses : 0) + 1 };
    }
    earned = Math.round(earned * (weekendEvent()?.coins ?? 1));
    // Test runs (?level, ?soldiers, demo) do not pay nor count for missions.
    if (testRun()) earned = 0;
    save.coins += earned;
    const won = game.phase === 'won';
    if (won && !testRun() && !dailyRun) earned += newYearPrize(save);
    marco = won && !testRun() && !dailyRun && !bonusOp ? marcoReward(save, n) : null;
    missionsDone = testRun() ? [] : applyRun(save, {
      won, stars: won ? stars : 0, kills: game.kills, cards: tally.cards, items: game.itemsUsed,
      hadDog: game.level.zombies.some((z) => z.kind === 'dog') || (game.level.boss.dogs ?? 0) > 0, puddleSteps: tally.puddleSteps,
      dogKills: tally.dogKills, cleanDogKills: tally.cleanDogKills, weapon: game.squad.weapon, bossLosses: tally.bossLosses,
      atBoss: tally.atBoss, modifiers: game.level.modifiers?.length ?? 0,
    }, today());
    medalsDone = tallyRun(won, { stars: won ? stars : 0 });
    passNote = testRun() ? null : addPassXp(save, dailyDay(), { won, stars: won ? stars : 0, missions: missionsDone });
    if (won && stars === 3 && !testRun()) chest = openChest(save, n);
    if (!testRun()) {
      recordRun(save, { won, stars: won ? stars : 0, coins: earned + missionsDone.reduce((s, m) => s + m.paid, 0), missions: missionsDone.length }, weekKey());
    }
    persist();
    shareScore();
    endTimer = game.phase === 'won' ? 1.2 : 1;
  }
}

function updateHud() {
  peak = Math.max(peak, game.soldiers.length);
  ui.hud({
    count: game.soldiers.length,
    reserve: game.reserve ?? 0,
    level: game.level.number,
    label: game.level.bonus ? 'Fase bônus: rio' : null,
    progress: game.phase === 'run' ? game.squad.z / game.level.length : 1,
    weapon: game.squad.weapon,
    // No boss bar on the river stage (it has no boss).
    bossHp: !game.level.bonus && (game.phase === 'boss' || (game.phase === 'won' && game.boss.maxHp)) ? Math.max(0, game.boss.hp / game.boss.maxHp) : null,
    boss: { kind: game.boss.kind, dogs: (game.level.boss.dogs ?? 0) > 0, furious: !!game.boss.furious },
  });
  ui.items(game.itemsLeft, carried, state === 'playing' && countdown <= 0 && game.phase !== 'won' && game.phase !== 'lost', game.lent, { trucks: game.vehicles ?? 0, ready: game.phase === 'run' && !(game.time < (game.truckUntil ?? 0)) });
  ui.backHint(game.phase === 'boss' && !!game.boss.furious && game.squad.z > game.level.length - 3);
  ui.petHud(petInfo(game));
  if (dailyRun && (game.phase === 'run' || game.phase === 'boss')) checkSplits();
  // Caça-chefão has no timer: it shows until the boss is down.
  ui.buffs([...Object.keys(game.buffs).map((id) => ({ id, left: buffLeft(game, id), stack: cardStacks(game, id) })).filter((b) => b.left > 0), ...(game.hunter && game.boss.alive ? [{ id: 'hunter', left: Infinity }] : [])]);
}

// Daily challenge: records each record point as it is passed and compares it with the day's best try.
function checkSplits() {
  const reached = splitAt(game.squad.z / game.level.length, game.phase);
  while (splitNext <= reached) {
    splits[splitNext] = { soldiers: game.soldiers.length + (game.reserve ?? 0), kills: game.kills };
    // Against the day's leader (the owner asked); the player's own record when leading or with no leader known.
    const lead = leaderSplits?.[splitNext];
    const rec = lead ?? (save.daily?.day === dailyRun.day ? save.daily.splits?.[splitNext] : null);
    const note = splitNote(splits[splitNext], rec, lead ? 'leader' : 'record');
    if (note) ui.splitNote(note, splitNext);
    splitNext++;
  }
}

// The war dog's chip on the HUD: its specialization and, where it has one, the recharge.
function petInfo(g) {
  const p = g.pet;
  if (!p?.spec || p.lent) return null;
  const S = PET_SPECS[p.spec];
  if (p.spec === 'rescue') return { spec: p.spec, text: `RESGATE ${g.casualties % S.every}/${S.every} PERDIDOS`, wait: true };
  if (p.spec === 'sniffer') return (p.sniffed.mines + 1) % PET_SPECS.sniffer.oneIn === 0 ? { spec: p.spec, text: 'FAREJADOR: DESARMA A PRÓXIMA', wait: false } : { spec: p.spec, text: 'FAREJADOR: A PRÓXIMA FICA', wait: true };
  if (p.spec === 'guard') {
    const bites = p.guardBites > 0 ? ` · ${p.guardBites} ${p.guardBites === 1 ? 'MORDIDA' : 'MORDIDAS'}` : '';
    return p.guardIn > 0 ? { spec: p.spec, text: `GUARDA ${Math.ceil(p.guardIn)}s${bites}`, wait: true } : { spec: p.spec, text: `GUARDA PRONTA${bites}`, wait: false };
  }
  return { spec: p.spec, text: 'CÃO: ATAQUE', wait: false };
}

let last = performance.now();
function frame(now) {
  const frameDt = Math.max(0, Math.min(0.1, (now - last) / 1000));
  last = now;
  let events = [];
  if (state === 'playing') ui.surpriseTick(frameDt);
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
    if (countdown <= 0) {
      ui.countdown(null);
      // Only on the first try of that operation (saved, so another device does not show it again either).
      const joke = testRun() || bonusOp || dailyRun || game.level.number <= (save.prankSeen ?? 0) ? null : prankFor(userName(), game.level.number);
      if (joke) { ui.prank(joke, PRANK.seconds); save.prankSeen = game.level.number; persist(); }
    }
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
// Signed in: bring in the cloud save if it is ahead, and keep this device's place on the boards current.
ready = cloud.open().catch(() => {}).then(() => sendPendingFeedback()).then(() => checkEmail().catch(() => {})).then(() => sendPot().catch(() => {})).then(() => checkPrizes().catch(() => {}));
ready.then(shareScore);
setState('menu');
// New versions: checked now, whenever the game comes back to the screen, and every 5 minutes while it is open.
checkUpdate();
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(); });
// Back on the screen (or in this window), or with the connection back: another tab or device may have played this
// account meanwhile, and what was played offline goes up. The notices on the menu wait for it.
function comeBack() {
  if (document.hidden) return;
  // Another tab came in, with another account: this page starts over with the one this device has now. With the same
  // account, only the session is a new one.
  const here = loadAuth();
  if (here && here.user.id !== auth?.user.id) { location.reload(); return; }
  if (here) auth = here;
  ready = Promise.all([ready, cloud.back()]).catch(() => {});
  ready.then(checkLead);
}
// Leaving the screen, where timers may stop: what is waiting to go up goes now.
document.addEventListener('visibilitychange', () => { if (document.hidden) cloud.flush(true); else comeBack(); });
addEventListener('pagehide', () => cloud.flush(true));
addEventListener('focus', comeBack);
addEventListener('online', comeBack);
setInterval(checkUpdate, 5 * 60 * 1000);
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
