// Game simulation: pure rules, no DOM and no three.js. See docs/superpowers/plans for the data contracts.
import {
  VEHICLE, bossToughAt,
  ROAD_HALF, SQUAD_SPEED, STEER_SPEED, SOLDIER_RADIUS, SOLDIER_FOLLOW, MAX_SOLDIERS,
  BULLET_SPEED, BULLET_RANGE, KILL_REWARD, BARREL_RADIUS, RECRUIT_SPEED, WEAPONS, bossDps, BOSS_GAP,
  GATE_PER_DAMAGE, GATE_MAX, GATE_FULL_SQUAD, TANK, ZOMBIES, ZOMBIE_ACTIVATE_DIST, ZOMBIE_HOMING, BOSS, BOSS_LATE, BOSS_HIGH, BOSS_LATER, CHARGER_LATE, waveOf,
  CARDS, MODIFIERS, UPGRADE_TOUGHNESS, PLATOON, DOG, ITEMS, WEAPON_BARREL, BOSS_MINIONS, BOSS_SPECIALS, BOSS_RISE, SURPRISES, LENT_HOLD, JOIN_SECONDS, THEMES, PET, PET_SPECS, weaponDps, TUNING, tuningAt, gateTopOf,
 AIR_STRIKE } from './config.js';
import { formationOffsets, formationHalfWidth, formationRadius, platoonOf, platoonCount } from './formation.js';
import { createRng } from './rng.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// First operations: how far ahead a surprise standing on the road is announced, how wide the cage is, and how long after
// one another its soldiers run out.
const SURPRISE_AHEAD = 40, CAGE_RADIUS = 1.5, CAGE_STEP = 0.035;
const BULLET_SPAWN_AHEAD = 0.3;
// The boss takes this share of the level's pressure (see DIFFICULTY.pressure in level.js).
const PRESSURE_BOSS = 0.5;
const NO_PERKS = Object.freeze({ damage: 1, rate: 1, soldiers: 0, tankHp: 1, startWeapon: 'rifle', cardTime: 1, threeOptions: false, rareChance: 0 });

// Seconds left on a timed card bonus (0 when it is not active).
export const buffLeft = (game, id) => Math.max(0, (game.buffs[id] ?? 0) - game.time);
const buffOn = (game, id) => buffLeft(game, id) > 0;
// How many copies of a timed card are giving their bonus now: the same card taken again adds its time to what was left
// and, while its own time runs, its bonus too (the owner asked, 2026-12-30: two Dano extra, +100%). Each pick keeps its
// own end in `cardPicks`; once the copies' own times are over, one bonus stays until the summed time runs out.
export const cardStacks = (game, id) => (buffOn(game, id) ? Math.max(1, (game.cardPicks?.[id] ?? []).filter((t) => t > game.time).length) : 0);
const stacked = (game, id, bonus) => 1 + (bonus - 1) * cardStacks(game, id);
// The Elite card counts as Dano extra and Fúria at once (on top of them if those are on too).
const fireDamage = (game) => game.perks.damage * stacked(game, 'fire', CARDS.fire.damage) * stacked(game, 'elite', CARDS.elite.damage);
const fireRate = (game, w) => w.rate * game.perks.rate * stacked(game, 'fury', CARDS.fury.rate) * stacked(game, 'elite', CARDS.elite.rate);

function makeZombie(id, kind, x, z, hp, active) {
  const spec = ZOMBIES[kind];
  const scale = hp / spec.hp;
  return { id, kind, x, z, hp, maxHp: hp, shield: (spec.shield ?? 0) * scale, active, alive: true };
}

function makePet(level, options) {
  const spec = PET_SPECS[options.pet] ? options.pet : null;
  const pet = { x: 0, z: 0, biteIn: 0, target: null, spec, rescued: 0, rescueSteps: 0, sniffed: { mines: 0, puddles: 0 }, marked: [], guardIn: 0, guardBites: spec === 'guard' ? PET_SPECS.guard.bites : 0, findAt: null, rng: null };
  if (spec === 'sniffer') {
    // Its own dice, so a find never changes anything else in the run.
    const S = PET_SPECS.sniffer;
    pet.rng = createRng(options.petSeed ?? level.number * 104729 + 17);
    if (pet.rng.chance(S.findChance)) pet.findAt = level.length * pet.rng.range(S.findFrom, S.findTo);
  }
  return pet;
}

// The boss's life: the charger, which reaches the squad in seconds, is frailer in the high operations (CHARGER_LATE).
const bossLife = (level) => level.boss.hp * ((level.boss.kind ?? 'brute') === 'charger' && level.number > BOSS_LATER.fromLevel ? CHARGER_LATE.hp : 1);
export function createGame(level, options = {}) {
  const rng = createRng(options.seed ?? level.number * 7919 + 1);
  const game = {
    level,
    phase: 'run',
    time: 0,
    rng,
    nextId: 1,
    shots: 0,
    hits: 0,
    squad: { x: 0, z: 0, weapon: 'rifle' },
    soldiers: [],
    recruits: [],
    bullets: [],
    barrels: [],
    gates: level.gates.map((g) => ({ id: g.id, side: g.side, z: g.z, value: g.value, start: g.value, passed: false })),
    cards: (level.cards ?? []).map((c) => ({ id: c.id, z: c.z, options: [...c.options], passed: false, picked: null, pickedAt: null })),
    buffs: {},
    // Radioactive puddles (dogs) and, at the military base, mines (they never dry up).
    puddles: (level.mines ?? []).map((m, i) => ({ id: 90000 + i, x: m.x, z: m.z, r: THEMES.base.mines.radius, alive: true, bornAt: 0, mine: true })),
    spits: [], // spitter globs in flight
    perks: { ...NO_PERKS, ...options.perks },
    // Items this run may use (already capped to the per-run limit) and how many were used.
    itemsLeft: { ...Object.fromEntries(Object.keys(ITEMS).map((id) => [id, 0])), ...options.items },
    itemsUsed: 0,
    // First operations (SURPRISES): items lent for this run only, what already happened on this road, and how many times
    // the player already lost to a boss that gets up.
    lent: {},
    told: {},
    eased: options.eased ?? 0,
    peak: 0,
    casualties: 0, // soldiers lost in the run, whatever killed them (the medkit brings half of them back)
    zombies: [],
    boss: { x: 0, z: level.length + BOSS_GAP, hp: bossLife(level), maxHp: bossLife(level), active: false, alive: !level.bonus, biteTimer: 0, kind: level.boss.kind ?? 'brute', summonTimer: 0, dogsLeft: level.boss.dogs ?? 0, dogHp: level.boss.dogHp ?? ZOMBIES.dog.hp, dogTimer: 0 },
    tank: null,
    // The war dog (PET), when the player has it; `options.pet` is its specialization (PET_SPECS) or true for none.
    pet: options.pet ? makePet(level, options) : null,
    finds: [], // what the Farejador found on the road ({ kind: 'coins' } or { kind: 'item', item })
    tankShots: 0,
    kills: 0,
    events: [],
  };
  // Upgraded firepower makes barrels, zombies and the boss partly tougher, so upgrades help without making every run a walk.
  game.toughness = (game.perks.damage * game.perks.rate) ** UPGRADE_TOUGHNESS;
  // Barrels already in view at the start keep their number (sizeBarrels only resizes the ones that come into view).
  game.barrels = level.barrels.map((b) => ({ id: b.id, x: b.x, z: b.z, hp: b.hp * game.toughness, maxHp: b.hp * game.toughness, reward: b.reward, choice: b.choice, alive: true, sized: b.z <= WEAPON_BARREL.sizeAt, ...(b.cage && { cage: true, r: CAGE_RADIUS }), ...(b.lent && { lent: true }), ...(b.hostage && { hostage: true }) }));
  game.zombies = level.zombies.map((z) => ({ ...makeZombie(z.id, z.kind, z.x, z.z, z.hp * game.toughness, false), ...(z.wall && { wall: true }), ...(z.guard && { guard: true, hostage: z.hostage }) }));
  const ids = [...level.barrels, ...level.gates, ...level.zombies, ...(level.cards ?? [])].map((e) => e.id);
  game.nextId = (ids.length ? Math.max(...ids) : 0) + 1;
  game.squad.weapon = game.perks.startWeapon;
  if (options.reserve) game.reserve = 0;
  addSoldiers(game, (level.startSoldiers ?? 1) + game.perks.soldiers);
  tuneCards(game);
  return game;
}

// Barracks upgrades on the card choices: a third option, and a chance that one option becomes the rare Elite card.
function tuneCards(game) {
  const pool = Object.keys(CARDS).filter((id) => !CARDS[id].rare);
  for (const c of game.cards) {
    // Operation 8 already brings the Elite (SURPRISES); a third card beside it is none of the two it is made of.
    const given = c.options.includes('elite');
    if (game.perks.threeOptions && c.options.length < 3) c.options.push(game.rng.pick(pool.filter((id) => !c.options.includes(id) && !(given && (id === 'fire' || id === 'fury')))));
    if (given) continue;
    if (game.perks.rareChance > 0 && game.rng.chance(game.perks.rareChance)) {
      c.options[game.rng.int(0, c.options.length - 1)] = 'elite';
      // The Elite already is Dano extra and Fúria: those two make way for other cards beside it.
      for (let i = 0; i < c.options.length; i++) {
        if (c.options[i] !== 'fire' && c.options[i] !== 'fury') continue;
        const left = pool.filter((id) => id !== 'fire' && id !== 'fury' && !c.options.includes(id));
        c.options[i] = game.rng.pick(left);
      }
    }
  }
}

// Uses one item from the run's stock. Returns false when none is left or the run is over.
// The truck from a vehicle barrel (see VEHICLE): on the road, while it lasts.
const driving = (game) => game.phase === 'run' && game.time < (game.truckUntil ?? 0);

export function useItem(game, id) {
  if (id === 'truck') {
    if (!(game.vehicles > 0) || game.phase !== 'run' || driving(game)) return false;
    game.vehicles--;
    game.truckUntil = game.time + VEHICLE.seconds;
    game.events.push({ type: 'truckOn', x: game.squad.x, z: game.squad.z });
    return true;
  }
  const lent = game.lent[id] > 0;
  if (!ITEMS[id] || !(lent || game.itemsLeft[id] > 0) || (game.phase !== 'run' && game.phase !== 'boss')) return false;
  // Speed only works on the road (and is not spent in the boss fight).
  if (id === 'speed' && game.phase !== 'run') return false;
  // Nothing touches a boss that is down (it is about to get up), so what is thrown at it is kept.
  if ((id === 'grenade' || id === 'airstrike') && game.boss.downUntil != null) return false;
  // A medkit with nobody to bring back (none lost, or the squad full) is not wasted.
  if (id === 'medkit' && (game.casualties <= 0 || game.soldiers.length >= MAX_SOLDIERS)) return false;
  // A lent one goes first: it neither leaves the stock nor counts as an item used (missions).
  if (lent) game.lent[id]--;
  else { game.itemsLeft[id]--; game.itemsUsed++; }
  const spec = ITEMS[id], { squad } = game;
  if (id === 'grenade') {
    // Thrown ahead of the squad, or right at the boss when it is close enough.
    const boss = game.boss;
    const atBoss = boss.active && boss.alive && boss.z - squad.z <= spec.bossReach;
    const x = atBoss ? boss.x : squad.x, z = atBoss ? boss.z : squad.z + spec.ahead;
    game.events.push({ type: 'grenade', x, z, r: spec.radius });
    const count = game.zombies.length;
    for (let i = 0; i < count; i++) {
      const zb = game.zombies[i];
      if (!zb.alive || Math.hypot(zb.x - x, zb.z - z) > spec.radius) continue;
      killZombie(game, zb, { blast: false });
      countKill(game);
    }
    if (boss.active && boss.alive && Math.hypot(boss.x - x, boss.z - z) <= spec.radius + BOSS.radius) damageBoss(game, boss, boss.maxHp * spec.bossDamage);
  } else if (id === 'airstrike') {
    airStrike(game, spec.range);
    const boss = game.boss;
    if (boss.active && boss.alive) damageBoss(game, boss, boss.maxHp * spec.bossDamage);
  } else if (id === 'speed') {
    game.sprintUntil = game.time + spec.seconds;
    game.events.push({ type: 'speed', x: squad.x, z: squad.z });
  } else if (id === 'medkit') {
    const lost = game.casualties;
    const back = addSoldiers(game, Math.min(lost, Math.max(spec.min, Math.round(lost * spec.share))), { x: squad.x, z: squad.z });
    game.events.push({ type: 'medkit', x: squad.x, z: squad.z, count: back });
  }
  game.events.push({ type: 'item', item: id, ...(lent && { lent: true }) });
  return true;
}

export function addSoldiers(game, count, at) {
  const room = MAX_SOLDIERS - game.soldiers.length;
  const added = Math.max(0, Math.min(Math.floor(count), room));
  // Daily challenge (`reserve`): what does not fit waits in the reserve, and fills the field back up (refillFromReserve).
  if (game.reserve !== undefined) game.reserve += Math.max(0, Math.floor(count) - added);
  const rate = game.perks ? fireRate(game, WEAPONS[game.squad.weapon]) : WEAPONS[game.squad.weapon].rate;
  for (let i = 0; i < added; i++) {
    game.soldiers.push({
      id: game.nextId++,
      x: at ? at.x : game.squad.x,
      z: at ? at.z : game.squad.z,
      cooldown: game.rng.range(0, 1 / rate),
    });
  }
  game.peak = Math.max(game.peak ?? 0, game.soldiers.length);
  return added;
}

export function stepGame(game, dt, input) {
  if (game.phase === 'won' || game.phase === 'lost') return;
  game.time += dt;
  moveSquad(game, dt, input);
  runSurprise(game);
  runHostages(game);
  runStrikes(game);
  sizeBarrels(game);
  moveSoldiers(game, dt);
  fixRedGates(game);
  fire(game, dt);
  moveTank(game, dt);
  movePet(game, dt);
  moveBullets(game, dt);
  moveRecruits(game, dt);
  passGates(game);
  passCards(game);
  moveZombies(game, dt);
  moveSpits(game, dt);
  stepOnPuddles(game);
  crashBarrels(game);
  moveBoss(game, dt);
  refillFromReserve(game);
  checkLost(game);
}

// Daily challenge: soldiers past the cap wait in the reserve (the owner asked on 2026-12-27: with everyone at 300 the
// challenge ended in ties) and step in as the field falls, so the score counts them without more soldiers on screen.
function refillFromReserve(game) {
  if (!game.reserve || game.soldiers.length >= MAX_SOLDIERS) return;
  const n = Math.min(game.reserve, MAX_SOLDIERS - game.soldiers.length);
  game.reserve -= n;
  addSoldiers(game, n);
}

// What the first operations bring during the run (SURPRISES): who joins on the road, what is lent and when it is announced.
// Hostages (see HOSTAGES): the cage opens by itself once all its guards are down; reach it with a guard standing and
// the hostages are lost. The cage cannot be shot (bullets go through it) and the squad walks through it harmlessly.
function runHostages(game) {
  for (const b of game.barrels) {
    if (!b.hostage || !b.alive) continue;
    const guarded = game.zombies.some((z) => z.guard && z.alive && z.hostage === b.id);
    if (!guarded) {
      game.events.push({ type: 'hostagesFreed', x: b.x, z: b.z, count: b.reward.count });
      damageBarrel(game, b, Infinity);
    } else if (game.squad.z >= b.z - CAGE_RADIUS) {
      b.alive = false;
      game.events.push({ type: 'hostagesLost', x: b.x, z: b.z, count: b.reward.count });
    }
  }
}

function runSurprise(game) {
  const S = SURPRISES[game.level.surprise];
  if (!S) return;
  const { squad, level, told } = game;
  const tell = (id) => { told[id] = true; game.events.push({ type: 'surprise', id, x: squad.x, z: squad.z }); };
  const lend = () => { for (const [id, n] of Object.entries(S.lend ?? {})) game.lent[id] = (game.lent[id] ?? 0) + n; };
  const lentGoesOff = () => { for (const id of Object.keys(S.lend ?? {})) if (game.lent[id] > 0) useItem(game, id); };
  if (S.dog && !told.dog && squad.z >= S.dog.at * level.length) {
    if (game.pet) told.dog = true; // the player's own is already there
    else {
      game.pet = Object.assign(makePet(level, { pet: S.dog.spec }), { lent: true, x: Math.min(squad.x + 3, ROAD_HALF - 0.3), z: squad.z - 11, joinUntil: game.time + JOIN_SECONDS });
      tell('dog');
    }
  }
  if (S.tank && !told.tank && squad.z >= S.tank.at * level.length) {
    const hp = TANK.hp * game.perks.tankHp;
    if (!game.tank) game.tank = { x: ROAD_HALF + 1.5, z: squad.z - 5, hp, maxHp: hp, cooldown: JOIN_SECONDS, alive: true, lent: true, joinUntil: game.time + JOIN_SECONDS };
    tell('tank');
  }
  if (S.wall && !told.wallGone) {
    const ahead = game.zombies.reduce((m, z) => (z.wall && z.alive ? Math.min(m, z.z) : m), Infinity) - squad.z;
    if (!told.wall && ahead <= S.wall.warn) { tell('wall'); lend(); }
    if (told.wall && ahead <= S.wall.auto) { told.wallGone = true; lentGoesOff(); }
    if (ahead === Infinity) told.wallGone = true;
  }
  // Nobody goes without the lent weapon nor the soldiers of the cage (the hordes ahead count on them): they also open as
  // the squad goes past.
  if (S.weapon || S.cage) for (const b of game.barrels) if (b.alive && b.z < squad.z && (b.cage || (b.lent && squad.weapon !== S.weapon))) damageBarrel(game, b, Infinity);
  if (S.cage && !told.cage && game.barrels.some((b) => b.cage && b.z - squad.z <= SURPRISE_AHEAD)) tell('cage');
  if (S.elite && !told.elite && game.cards.length && game.cards[0].z - squad.z <= SURPRISE_AHEAD) tell('elite');
  if (S.giant && game.phase === 'boss') {
    if (!told.giant) { tell('giant'); lend(); }
    else if (!told.giantHit && game.time - game.bossAt >= S.giant.auto) { told.giantHit = true; lentGoesOff(); }
  }
}

const baseBossSpec = (game) => {
  const n = game.level.number;
  return n >= BOSS_HIGH.fromLevel ? { ...BOSS, ...BOSS_LATE, ...BOSS_HIGH } : n >= BOSS_LATE.fromLevel ? { ...BOSS, ...BOSS_LATE } : BOSS;
};
// Giant boss modifier: tougher, but slower fists. A boss that got up is furious (BOSS_RISE).
const bossSpec = (game) => {
  let spec = baseBossSpec(game);
  // High operations: faster punches, same life (see BOSS_LATER). The bosses that backing off does not escape only part of
  // it (the owner lost 10 of 12 to the jumper at 756-758 with all of it, found it too easy with none; then the summoner).
  const n = game.level.number;
  const later = 1 + (BOSS_LATER.shares[game.boss?.kind] ?? 1) * Math.min(BOSS_LATER.max - 1, (BOSS_LATER.perHundred * (n - BOSS_LATER.fromLevel)) / 100);
  if (n > BOSS_LATER.fromLevel) spec = { ...spec, killRate: spec.killRate * later * (game.level.waves ? waveOf(n) : 1) };
  if (isGiant(game)) spec = { ...spec, killRate: spec.killRate * MODIFIERS.giantBoss.killRate };
  if (game.boss.furious) spec = { ...spec, speed: spec.speed * BOSS_RISE.speed, chargerSpeed: spec.chargerSpeed * BOSS_RISE.speed, chase: spec.chase * BOSS_RISE.chase, killRate: spec.killRate * BOSS_RISE.killRate };
  return spec;
};
const isGiant = (game) => (game.level.modifiers ?? []).includes('giantBoss');

function moveBoss(game, dt) {
  const boss = game.boss;
  if (!boss.active || !boss.alive || game.phase !== 'boss') return;
  if (boss.downUntil != null) {
    if (game.time < boss.downUntil) return;
    riseBoss(game, boss);
  }
  const B = bossSpec(game);
  const tank = game.tank?.alive ? game.tank : null;
  const touching = game.soldiers.some((s) => Math.hypot(s.x - boss.x, s.z - boss.z) < BOSS.radius + SOLDIER_RADIUS)
    || (tank && Math.hypot(tank.x - boss.x, tank.z - boss.z) < BOSS.radius + TANK.radius);
  // Summoner keeps calling zombies either way.
  if (boss.kind === 'summoner') {
    boss.summonTimer += dt;
    if (boss.summonTimer >= BOSS.summonEvery) {
      boss.summonTimer = 0;
      for (let i = 0; i < BOSS.summonCount; i++) {
        const at = minionSpot(game, boss, i % 2 ? 1 : -1, i);
        const zb = makeZombie(game.nextId++, 'walker', at.x, at.z, ZOMBIES.walker.hp * (1 + game.level.number * 0.25) * game.toughness, true);
        zb.rush = true;
        game.zombies.push(zb);
      }
      game.events.push({ type: 'bossSummon', x: boss.x, z: boss.z });
    }
  }
  // Some bosses let zombie dogs loose during the fight, one every DOG.bossEvery seconds.
  if (boss.dogsLeft > 0) {
    boss.dogTimer += dt;
    if (boss.dogTimer >= DOG.bossEvery) {
      boss.dogTimer = 0;
      boss.dogsLeft--;
      // It jumps out beside the boss and rushes at the soldiers.
      const at = minionSpot(game, boss, boss.x > 0 ? -1 : 1, 0);
      const fire = game.soldiers.length * bossDps(WEAPONS[game.squad.weapon]) * fireDamage(game) * game.perks.rate * BOSS_MINIONS.dogHold;
      const dog = makeZombie(game.nextId++, 'dog', at.x, at.z, Math.max(boss.dogHp * game.toughness, fire), true);
      dog.rush = true;
      game.zombies.push(dog);
      game.events.push({ type: 'bossDog', x: dog.x, z: dog.z, t: game.time });
    }
  }
  // Divisor: at half its life it lets two brutes loose, once.
  if (boss.kind === 'splitter' && !boss.split && boss.hp <= boss.maxHp * BOSS_SPECIALS.splitter.at) {
    boss.split = true;
    for (const side of [-1, 1]) {
      const at = minionSpot(game, boss, side, 0);
      const zb = makeZombie(game.nextId++, 'brute', at.x, at.z, boss.maxHp * BOSS_SPECIALS.splitter.share, true);
      zb.rush = true;
      game.zombies.push(zb);
    }
    game.events.push({ type: 'bossSplit', x: boss.x, z: boss.z });
  }
  // Saltador: leaps onto the squad every few seconds; the landing knocks soldiers down.
  if (boss.kind === 'jumper') {
    const J = BOSS_SPECIALS.jumper;
    if (boss.jump) {
      boss.jump.t += dt;
      const k = Math.min(1, boss.jump.t / J.time);
      boss.z = boss.jump.z0 + (boss.jump.z1 - boss.jump.z0) * k;
      boss.x = boss.jump.x0 + (boss.jump.x1 - boss.jump.x0) * k;
      if (k < 1) return;
      boss.jump = null;
      boss.engaged = true;
      game.events.push({ type: 'bossJump', x: boss.x, z: boss.z });
      killInArea(game, (s) => Math.hypot(s.x - boss.x, s.z - boss.z) < J.radius, 'boss', () => J.kills);
      return;
    }
    // It walks in like the others (the free shooting time stays), and starts leaping once it has reached the squad.
    if (boss.engaged) boss.jumpIn = (boss.jumpIn ?? J.every * 0.5) - dt;
    if (boss.jumpIn <= 0 && game.soldiers.length) {
      boss.jumpIn = J.every;
      const s0 = game.soldiers[0];
      boss.jump = { t: 0, z0: boss.z, x0: boss.x, z1: s0.z + 0.6, x1: s0.x };
      return;
    }
  }
  if (touching) boss.engaged = true;
  if (!boss.engaged) {
    // Walk toward the squad (never past it), drifting toward its x.
    boss.z = Math.max(game.squad.z, boss.z - (boss.kind === 'charger' ? B.chargerSpeed : B.speed) * dt);
    boss.x += clamp(game.squad.x - boss.x, -1, 1) * 0.6 * dt;
    if (boss.z > game.squad.z) return;
    // Standing on the squad center but nobody in reach: step toward the nearest soldier.
    const s0 = game.soldiers[0];
    if (s0) boss.x += clamp(s0.x - boss.x, -1, 1) * B.chase * dt;
    return;
  }
  // Engaged: the tank stands guard, so the boss has to break it first; then it punches the nearest soldier.
  let near = tank, best = tank ? Math.hypot(tank.x - boss.x, tank.z - boss.z) : Infinity;
  if (!tank) for (const s of game.soldiers) { const d = Math.hypot(s.x - boss.x, s.z - boss.z); if (d < best) { best = d; near = s; } }
  if (near && best > BOSS.radius) {
    boss.x += clamp(near.x - boss.x, -1, 1) * B.chase * dt;
    boss.z = Math.max(game.squad.z - BOSS.retreat - 6, boss.z + clamp(near.z - boss.z, -1, 1) * B.chase * dt);
  }
  // Punches only land on something within reach of the fist; out of reach, the next punch waits.
  const every = 1 / B.killRate;
  boss.biteTimer = Math.min(boss.biteTimer + dt, every * 2);
  if (tank) {
    const reach = BOSS.radius + TANK.radius + BOSS.reach;
    while (boss.biteTimer >= every && tank.alive && Math.hypot(tank.x - boss.x, tank.z - boss.z) <= reach) {
      boss.biteTimer -= every;
      game.events.push({ type: 'tankPunched', x: tank.x, z: tank.z });
      damageTank(game, BOSS.tankPunch * B.punch);
    }
    return;
  }
  // It punches only what is in front of it (it faces -z, toward the squad, at first). When the squad walks past it, it
  // takes BOSS.turn seconds to turn around, without punching (the owner saw it punch behind its back, 2026-12-30).
  boss.face ??= -1;
  const ahead = (s) => (s.z - boss.z) * boss.face >= -SOLDIER_RADIUS;
  if (near && !ahead(near)) {
    boss.turnAt ??= game.time + BOSS.turn;
    if (game.time < boss.turnAt) return;
    boss.face = -boss.face;
    boss.turnAt = null;
    game.events.push({ type: 'bossTurn', x: boss.x, z: boss.z });
  } else boss.turnAt = null;
  const reach = BOSS.radius + SOLDIER_RADIUS + BOSS.reach;
  while (boss.biteTimer >= every && game.soldiers.length) {
    let idx = -1, d2 = reach * reach;
    game.soldiers.forEach((s, i) => { const d = (s.x - boss.x) ** 2 + (s.z - boss.z) ** 2; if (d <= d2 && ahead(s)) { d2 = d; idx = i; } });
    if (idx < 0) break;
    boss.biteTimer -= every;
    killSoldier(game, idx, 'boss');
    // A stronger punch (late operations) also takes the next soldier within reach.
    for (let extra = 1; extra < B.punch; extra++) {
      let j = -1, e2 = reach * reach;
      game.soldiers.forEach((s, i) => { const d = (s.x - boss.x) ** 2 + (s.z - boss.z) ** 2; if (d <= e2 && ahead(s)) { e2 = d; j = i; } });
      if (j < 0) break;
      killSoldier(game, j, 'boss');
    }
  }
}

// The fallen boss gets up, furious, with a second life sized by the squad it has in front of it: its run to them, plus the
// time it takes to punch down `lossShare` of them (they shoot less and less as they fall, hence the square). The run counts
// from the line where the fight starts, so a squad that already backed off keeps the seconds it earned.
function riseBoss(game, boss) {
  boss.downUntil = null;
  boss.furious = true;
  boss.engaged = false;
  const B = bossSpec(game), n = game.soldiers.length;
  const lossShare = BOSS_RISE.lossShare - BOSS_RISE.ease * Math.min(BOSS_RISE.easeMax, game.eased);
  const runIn = Math.max(0, boss.z - BOSS.radius - (game.level.length + formationRadius(n))) / (boss.kind === 'charger' ? B.chargerSpeed : B.speed);
  boss.hp = boss.maxHp = Math.max(1, Math.round(BOSS_RISE.efficiency * n * bossDps(WEAPONS[game.squad.weapon]) * fireDamage(game) * game.perks.rate * (runIn + ((lossShare - lossShare ** 2 / 2) * n) / B.killRate)));
  game.events.push({ type: 'bossRose', x: boss.x, z: boss.z });
}

// Where something the boss sends comes out: beside the boss (out of its shadow, so it can be shot), ahead of it,
// but never inside the squad (a boss standing on the squad would otherwise drop it right into the soldiers).
function minionSpot(game, boss, side, i) {
  const x = clamp(boss.x + side * (BOSS.radius + 1.2 + 0.8 * Math.floor(i / 2)), -ROAD_HALF + 0.4, ROAD_HALF - 0.4);
  const front = game.soldiers.reduce((m, s) => Math.max(m, s.z), game.squad.z);
  return { x, z: Math.max(boss.z - BOSS.radius - BOSS_MINIONS.ahead, front + BOSS_MINIONS.clear) };
}

const onGateSide = (gate, x) => (gate.side === 1 ? x >= 0 : x < 0);

function killSoldier(game, index, cause) {
  const [s] = game.soldiers.splice(index, 1);
  game.casualties++;
  game.events.push({ type: 'soldierKilled', x: s.x, z: s.z, cause });
}

// Area damage (explosions, barrel crashes): every soldier inside `hit` dies, but a platoon (10 soldiers spread over
// more room than one spot) loses at most `cap(soldier)` of them: PLATOON.areaKills by default. Returns the deaths.
function killInArea(game, hit, cause, cap = () => PLATOON.areaKills) {
  if (driving(game)) return 0; // the truck shrugs off explosions, spit and barrels
  const n = game.soldiers.length, taken = new Map(), doomed = [];
  game.soldiers.forEach((s, i) => {
    if (!hit(s)) return;
    const p = platoonOf(i, n);
    if (p >= 0) {
      const t = taken.get(p) ?? 0;
      if (t >= cap(s)) return;
      taken.set(p, t + 1);
    }
    doomed.push(i);
  });
  for (let k = doomed.length - 1; k >= 0; k--) killSoldier(game, doomed[k], cause);
  return doomed.length;
}

// Spitter: throws a glob at where the squad will be when it lands.
function spit(game, zb, s, dt) {
  zb.spitIn = (zb.spitIn ?? s.every * 0.5) - dt;
  const dist = zb.z - game.squad.z;
  if (zb.spitIn > 0 || dist < 3 || dist > s.range || !game.soldiers.length) return;
  zb.spitIn = s.every;
  const tz = game.squad.z + (game.phase === 'run' ? SQUAD_SPEED * s.flight : 0);
  game.spits.push({ x0: zb.x, z0: zb.z, x: game.squad.x, z: tz, t: 0, dur: s.flight });
  game.events.push({ type: 'spit', x: zb.x, z: zb.z, tx: game.squad.x, tz });
}
function moveSpits(game, dt) {
  const s = ZOMBIES.spitter.spit;
  for (const g of game.spits) {
    g.t += dt;
    if (g.t < g.dur) continue;
    g.done = true;
    game.events.push({ type: 'spitLand', x: g.x, z: g.z });
    killInArea(game, (so) => Math.hypot(so.x - g.x, so.z - g.z) < s.radius, 'zombie', () => s.kills);
  }
  game.spits = game.spits.filter((g) => !g.done);
}

function nearestSoldier(game, x, z) {
  let best = null, bestD = Infinity;
  for (const s of game.soldiers) { const d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < bestD) { bestD = d; best = s; } }
  return best;
}

function killNearest(game, x, z, count, cause) {
  if (driving(game)) return; // nobody gets out of the truck: zombies, dogs, mines and puddles do nothing
  for (let k = 0; k < count && game.soldiers.length; k++) {
    let best = 0, bestD = Infinity;
    game.soldiers.forEach((s, i) => { const d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < bestD) { bestD = d; best = i; } });
    killSoldier(game, best, cause);
  }
}

function checkLost(game) {
  if (game.soldiers.length === 0 && (game.phase === 'run' || game.phase === 'boss')) {
    game.phase = 'lost';
    game.events.push({ type: 'lost' });
  }
}

function passGates(game) {
  const { squad } = game;
  for (const g of game.gates) {
    if (g.passed || squad.z < g.z) continue;
    g.passed = true;
    if (!onGateSide(g, squad.x)) continue;
    const v = Math.round(g.value);
    if (v > 0) addSoldiers(game, v, { x: squad.x, z: squad.z });
    if (v < 0) {
      const n = Math.min(-v, game.soldiers.length);
      // Remove from the back of the squad first.
      const order = game.soldiers.map((s, i) => [s.z, i]).sort((a, b) => a[0] - b[0]).slice(0, n).map((e) => e[1]).sort((a, b) => b - a);
      for (const i of order) killSoldier(game, i, 'gate');
    }
    game.events.push({ type: 'gate', id: g.id, value: v, x: g.side * ROAD_HALF / 2, z: g.z });
  }
}

// Card choices: the squad gets the option of the lane it runs through (as many lanes as options).
function passCards(game) {
  const { squad } = game;
  for (const c of game.cards) {
    if (c.passed || squad.z < c.z) continue;
    c.passed = true;
    const k = c.options.length;
    const lane = clamp(Math.floor(((squad.x + ROAD_HALF) / (2 * ROAD_HALF)) * k), 0, k - 1);
    const id = c.options[lane];
    c.picked = id;
    c.pickedAt = game.time;
    applyCard(game, id);
    game.events.push({ type: 'card', id: c.id, card: id, x: -ROAD_HALF + (lane + 0.5) * (2 * ROAD_HALF) / k, z: c.z });
  }
}

function applyCard(game, id) {
  const spec = CARDS[id];
  if (spec.seconds) {
    // The same card again adds its time to what was left (the owner asked).
    game.buffs[id] = Math.max(game.buffs[id] ?? 0, game.time) + spec.seconds * game.perks.cardTime;
    ((game.cardPicks ??= {})[id] ??= []).push(game.time + spec.seconds * game.perks.cardTime);
    // Bullets in flight keep their old stats; soldiers pick up the new rate on their next shot.
    return;
  }
  if (id === 'reinforce') {
    addSoldiers(game, Math.max(spec.min, Math.round(game.soldiers.length * spec.share)), { x: game.squad.x, z: game.squad.z });
  } else if (id === 'airstrike') {
    airStrike(game, spec.range);
  } else if (id === 'hunter') {
    game.hunter = true;
  }
}

// Bombs along the road ahead: every zombie up to `range` in front of the squad dies.
// The jet flies in from behind the squad and each zombie dies when it passes over it (`runStrikes`), with the bombs.
function airStrike(game, range) {
  const from = game.squad.z, to = game.squad.z + range;
  game.events.push({ type: 'airStrike', x: game.squad.x, from, to });
  (game.strikes ??= []).push({ from, to, at: game.time });
}
function runStrikes(game) {
  if (!game.strikes?.length) return;
  for (const s of game.strikes) {
    const over = Math.min(s.to, s.from - AIR_STRIKE.behind + AIR_STRIKE.speed * (game.time - s.at));
    const count = game.zombies.length;
    for (let i = 0; i < count; i++) {
      const zb = game.zombies[i];
      if (!zb.alive || zb.z <= s.from - 2 || zb.z > over) continue;
      killZombie(game, zb, { blast: false });
      countKill(game);
    }
    s.done = over >= s.to;
  }
  game.strikes = game.strikes.filter((s) => !s.done);
}

// Box around every soldier (and the squad's spot, where new soldiers appear), widened by `pad`. A zombie outside it
// cannot touch anyone, so the soldier-by-soldier check is skipped for it; soldiers only ever leave the box.
function squadBox(game, pad) {
  let minX = game.squad.x, maxX = minX, minZ = game.squad.z, maxZ = minZ;
  for (const s of game.soldiers) {
    if (s.x < minX) minX = s.x; else if (s.x > maxX) maxX = s.x;
    if (s.z < minZ) minZ = s.z; else if (s.z > maxZ) maxZ = s.z;
  }
  return { minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad, size: game.soldiers.length };
}

function moveZombies(game, dt) {
  const { squad } = game;
  const count = game.zombies.length;
  const maxRadius = Math.max(...Object.values(ZOMBIES).map((z) => z.radius ?? 0));
  const pad = maxRadius + Math.max(PLATOON.radius, SOLDIER_RADIUS) + 0.01;
  let box = squadBox(game, pad);
  for (let zi = 0; zi < count; zi++) {
    const zb = game.zombies[zi];
    if (!zb.alive) continue;
    if (!zb.active) {
      if (zb.z - squad.z < (zb.kind === 'dog' ? DOG.enterDist : ZOMBIE_ACTIVATE_DIST)) {
        zb.active = true;
        if (zb.kind === 'dog') {
          game.events.push({ type: 'dogIn', x: zb.x, z: zb.z });
          const fire = game.soldiers.length * bossDps(WEAPONS[game.squad.weapon]) * fireDamage(game) * game.perks.rate * DOG.hold;
          if (fire > zb.hp) zb.hp = zb.maxHp = fire;
        }
      } else continue;
    }
    const spec = ZOMBIES[zb.kind];
    const tankUp = game.tank?.alive;
    if (zb.rush) {
      // Sent by the boss: straight at the nearest soldier, faster than the boss; once there it stays on that soldier
      // (it does not run through the squad and out the back, where no gun can reach it).
      const target = nearestSoldier(game, zb.x, zb.z) ?? squad;
      const dz = target.z - zb.z;
      zb.z += clamp(dz, -Math.max(spec.speed, BOSS_MINIONS.speed) * dt, Math.max(spec.speed, BOSS_MINIONS.speed) * dt);
      zb.x += clamp(target.x - zb.x, -1, 1) * BOSS_MINIONS.turn * dt;
    } else if (zb.guard) {
      // A hostage guard stands its ground in front of the cage.
    } else {
      zb.z -= spec.speed * (tankUp && !game.tank.lent ? TANK.zombieSpeedup : 1) * dt;
      zb.x += clamp(squad.x - zb.x, -1, 1) * ZOMBIE_HOMING * spec.speed * dt;
      if (zb.kind === 'dog') runDog(game, zb, dt);
      if (spec.weave) zb.x = clamp(zb.x + Math.cos(game.time * 3 + zb.id) * spec.weave * dt, -ROAD_HALF + 0.3, ROAD_HALF - 0.3);
      if (spec.spit) spit(game, zb, spec.spit, dt);
    }
    if (zb.z < squad.z - 8) { zb.alive = false; continue; }
    if (tankUp && Math.hypot(game.tank.x - zb.x, game.tank.z - zb.z) < spec.radius + TANK.radius) {
      damageTank(game, spec.blast ? 5 : Math.max(1, spec.kills));
      killZombie(game, zb);
      continue;
    }
    if (game.soldiers.length > box.size) box = squadBox(game, pad);
    if (zb.x < box.minX || zb.x > box.maxX || zb.z < box.minZ || zb.z > box.maxZ) {
      if (zb.rush && zb.kind === 'dog') zb.biteIn = Math.max(0, (zb.biteIn ?? 0) - dt);
      continue;
    }
    // Platoons are bigger figures, so zombies reach them from further away.
    const n = game.soldiers.length;
    const touches = (s, i) => {
      const reach = spec.radius + (platoonOf(i, n) >= 0 ? PLATOON.radius : SOLDIER_RADIUS);
      return Math.abs(s.z - zb.z) < reach && Math.hypot(s.x - zb.x, s.z - zb.z) < reach;
    };
    if (zb.rush && zb.kind === 'dog') zb.biteIn = Math.max(0, (zb.biteIn ?? 0) - dt);
    if (zb.rush && zb.kind === 'dog' && game.soldiers.some(touches)) {
      // A boss dog does not die on contact: it bites, and keeps biting every so often until it is shot down.
      if (zb.biteIn <= 0) {
        // Guarda stops the first bites of the boss dogs.
        if (game.pet?.guardBites > 0) {
          game.pet.guardBites--;
          game.events.push({ type: 'petGuard', what: 'bite', x: zb.x, z: zb.z });
        } else killNearest(game, zb.x, zb.z, BOSS_MINIONS.dogBite, 'zombie');
        zb.bitten = true;
        zb.biteIn = BOSS_MINIONS.biteEvery;
        game.events.push({ type: 'dogBite', x: zb.x, z: zb.z });
      }
      continue;
    }
    if (game.soldiers.some(touches)) {
      killNearest(game, zb.x, zb.z, spec.kills, 'zombie');
      if (driving(game)) { killZombie(game, zb, { blast: false }); countKill(game); continue; } // run over
      killZombie(game, zb);
    }
  }
}

// The dog runs wild across the road and pees radioactive puddles as it goes.
function runDog(game, zb, dt) {
  const edge = ROAD_HALF - 0.4;
  zb.turnIn = (zb.turnIn ?? 0) - dt;
  if (zb.turnIn <= 0 || Math.abs(zb.x) >= edge) {
    zb.turnIn = game.rng.range(DOG.turnEvery[0], DOG.turnEvery[1]);
    // At the edge it turns back; otherwise it picks a side at random.
    const dir = Math.abs(zb.x) >= edge ? -Math.sign(zb.x) : game.rng.chance(0.5) ? 1 : -1;
    zb.vx = dir * DOG.sideSpeed * game.rng.range(0.6, 1.2);
  }
  zb.x = clamp(zb.x + zb.vx * dt, -edge, edge);
  // Out of the guns' reach it just runs; within it, the first puddle comes a little later.
  if (zb.z - game.squad.z > DOG.peeFrom) return;
  zb.peeIn = (zb.peeIn ?? DOG.peeEvery) - dt;
  if (zb.peeIn <= 0) {
    zb.peeIn = DOG.peeEvery;
    game.puddles.push({ id: game.nextId++, x: zb.x, z: zb.z, r: DOG.puddleRadius, alive: true, bornAt: game.time });
    game.events.push({ type: 'pee', id: zb.id, x: zb.x, z: zb.z });
  }
}

// Stepping on a puddle costs DOG.puddleKills soldiers (the ones closest to it) and uses it up.
function stepOnPuddles(game) {
  const { squad } = game;
  for (const p of game.puddles) {
    if (!p.alive) continue;
    if (p.z < squad.z - 12 || (!p.mine && game.time - p.bornAt > DOG.puddleLife)) { p.alive = false; continue; }
    const reach = p.r + SOLDIER_RADIUS;
    if (Math.abs(p.z - squad.z) > 12 || !game.soldiers.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < reach)) continue;
    p.alive = false;
    const guarded = driving(game) || guardStops(game, p.mine ? 'mine' : 'puddle', p.x, p.z);
    if (p.mine) {
      const blown = guarded ? 0 : Math.min(THEMES.base.mines.kills, game.soldiers.length);
      killNearest(game, p.x, p.z, blown, 'mine');
      game.events.push({ type: 'mineBlast', x: p.x, z: p.z, killed: blown });
      continue;
    }
    const killed = guarded ? 0 : Math.min(DOG.puddleKills, game.soldiers.length);
    killNearest(game, p.x, p.z, killed, 'pee');
    game.events.push({ type: 'puddleBurn', x: p.x, z: p.z, killed });
  }
  if (game.puddles.length > 60) game.puddles = game.puddles.filter((p) => p.alive);
}

// A barrel coming into view is sized to the squad's real fire: a weapon barrel rises to WEAPON_BARREL.holdSeconds of it;
// in the late operations a weapon barrel takes exactly `lateHold` of it and a soldier barrel at most `lateSoldier`.
function sizeBarrels(game) {
  const reach = Math.min(1, (WEAPONS[game.squad.weapon].range ?? BULLET_RANGE) / WEAPON_BARREL.refRange);
  const dps = game.soldiers.length * bossDps(WEAPONS[game.squad.weapon]) * fireDamage(game) * game.perks.rate * reach;
  const late = game.level.number >= WEAPON_BARREL.lateFrom;
  for (const b of game.barrels) {
    if (b.sized || !b.alive || b.z - game.squad.z > WEAPON_BARREL.sizeAt) continue;
    b.sized = true;
    if (b.hostage) continue;
    // First operations: the cage and a lent weapon always open in time.
    if (b.cage || b.lent) { b.hp = b.maxHp = Math.max(1, dps * (b.cage ? SURPRISES[game.level.surprise]?.cage?.hold ?? LENT_HOLD : LENT_HOLD)); continue; }
    // A huge squad cannot bring all its guns onto one barrel, so the tank barrel counts at most `tankSquad` soldiers.
    if (b.reward.kind === 'tank') b.hp = b.maxHp = Math.max(1, (dps * Math.min(game.soldiers.length, WEAPON_BARREL.tankSquad)) / Math.max(1, game.soldiers.length) * WEAPON_BARREL.tankHold);
    else if (b.reward.kind === 'weapon') {
      let hp = dps * (late ? WEAPON_BARREL.lateHold : WEAPON_BARREL.holdSeconds);
      // With a TUNING (tougher zombies), the zombies standing in front of the barrel eat that fire first: their life
      // comes off the barrel, down to `hordeFloor` seconds of fire (the owner, Operation 149: a horde of 1.800 in front
      // of every weapon barrel, and none could be broken).
      const T = TUNING[game.level.tuning];
      if (T?.barrelHorde) {
        const front = game.zombies.reduce((sum, z) => (z.alive && z.z > game.squad.z && z.z < b.z && Math.abs(z.x - b.x) < T.barrelHorde.lane ? sum + z.hp + (z.shield ?? 0) : sum), 0);
        hp = Math.max(dps * T.barrelHorde.floor, hp - front);
      }
      if (late || hp > b.hp) b.hp = b.maxHp = Math.max(1, hp);
    } else if (late && b.hp > dps * WEAPON_BARREL.lateSoldier) b.hp = b.maxHp = Math.max(1, dps * WEAPON_BARREL.lateSoldier);
  }
}

function crashBarrels(game) {
  for (const b of game.barrels) {
    const reach = (b.r ?? BARREL_RADIUS) + SOLDIER_RADIUS;
    if (!b.alive || Math.abs(b.z - game.squad.z) > 20) continue;
    if (!game.soldiers.some((s) => Math.hypot(s.x - b.x, s.z - b.z) < reach)) continue;
    if (b.hostage) continue; // see runHostages
    // The truck smashes a barrel open: it gives what it holds (soldiers, weapon, tank), and nobody dies on it.
    if (driving(game)) { damageBarrel(game, b, Infinity); continue; }
    // The cage and a lent weapon just open: nobody dies on them.
    if (b.cage || b.lent) { damageBarrel(game, b, Infinity); continue; }
    b.alive = false;
    const killed = killInArea(game, (s) => Math.abs(s.x - b.x) < reach, 'barrel');
    game.events.push({ type: 'barrelCrash', id: b.id, x: b.x, z: b.z, killed });
  }
}

function moveSquad(game, dt, input) {
  const { squad } = game;
  if (game.phase === 'run') {
    squad.z += SQUAD_SPEED * dt * (game.time < (game.sprintUntil ?? 0) ? ITEMS.speed.speed : 1);
    // River stage: the end of the road is the finish line (no boss).
    if (game.level.bonus && squad.z >= game.level.length) {
      squad.z = game.level.length;
      game.boss.alive = false;
      game.phase = 'won';
      game.events.push({ type: 'won' });
    } else if (squad.z >= game.level.length) {
      squad.z = game.level.length;
      game.phase = 'boss';
      game.bossAt = game.time;
      game.boss.active = true;
      // The boss always takes a few seconds, however big the squad got.
      const w = WEAPONS[squad.weapon];
      let minHp = game.soldiers.length * bossDps(w) * (game.level.boss.seconds ?? BOSS.minSeconds);
      if (game.level.number >= BOSS_LATE.fromLevel) {
        // Late operations: the boss lasts its walk-in plus the time it needs to punch down `lossShare` of the squad,
        // so a huge squad still pays for the fight (it still wins more easily than a small one).
        const B = baseBossSpec(game), n = game.soldiers.length;
        const walkIn = BOSS_GAP / (game.boss.kind === 'charger' ? B.chargerSpeed : B.speed);
        // `efficiency`: not every bullet lands on the boss and the squad shrinks while it punches.
        minHp = Math.max(minHp, B.efficiency * n * bossDps(w) * (walkIn + (B.lossShare * n) / B.killRate));
      }
      if (game.boss.hp < minHp) game.boss.hp = game.boss.maxHp = Math.round(minHp);
      const scale = bossToughAt(game.level.number ?? 1) * game.toughness * (isGiant(game) ? MODIFIERS.giantBoss.bossHp : 1) * (1 + ((game.level.pressure ?? 1) - 1) * PRESSURE_BOSS) * (TUNING[game.level.tuning] ? tuningAt(TUNING[game.level.tuning].bossHp, game.level.number) : 1);
      game.boss.hp = game.boss.maxHp = Math.round(game.boss.hp * scale);
      game.events.push({ type: 'bossSpawn' });
    }
  } else if (game.phase === 'boss') {
    // Boss fight: the player can step back and forth around the end of the road.
    const end = game.level.length;
    const want = end + clamp(input?.targetDz ?? 0, -BOSS.retreat, BOSS.advance);
    squad.z = clamp(squad.z + clamp(want - squad.z, -BOSS.stepSpeed * dt, BOSS.stepSpeed * dt), end - BOSS.retreat, end + BOSS.advance);
    // The squad faces the boss: with the boss behind it, it turns around (BOSS.turn, without shooting, like the boss) and
    // shoots backward (the owner asked, 2026-12-30). A step of margin so a boss right at its center does not flip it.
    squad.face ??= 1;
    const bo = game.boss;
    const face = !bo.alive || !bo.active ? 1 : bo.z < squad.z - 1 ? -1 : bo.z > squad.z + 1 ? 1 : squad.face;
    if (face !== squad.face) {
      squad.turnAt ??= game.time + BOSS.turn;
      if (game.time >= squad.turnAt) {
        squad.face = face;
        squad.turnAt = null;
        game.events.push({ type: 'squadTurn', face });
      }
    } else squad.turnAt = null;
  }
  const limit = Math.max(0, ROAD_HALF - formationHalfWidth(game.soldiers.length) - SOLDIER_RADIUS);
  // River stage: the current sways the squad gently to one side and back, up to `push` units (a smooth wave of `period`
  // seconds), so the player aims a little against it. Small on purpose: the whole road must stay reachable (an earlier
  // version piled the push up to half the road, and then the other half could not be reached).
  const cur = game.level.current;
  if (cur && game.phase === 'run') {
    game.drift = cur.push * Math.sin((2 * Math.PI * game.time) / cur.period);
    const dir = Math.cos((2 * Math.PI * game.time) / cur.period) >= 0 ? 1 : -1;
    if (dir !== game.currentDir) { game.currentDir = dir; game.events.push({ type: 'current', dir }); }
  }
  // On snow the squad turns slower (ice).
  const steer = STEER_SPEED * (game.level.steer ?? THEMES[game.level.theme]?.steer ?? 1);
  // The current moves the aim inside the road: holding the finger past the side no longer cancels it (the owner, 2026-12-30:
  // pushed against the bank, the squad went straight to the end), so even against the bank the wave carries it back out.
  const aim = clamp(input?.targetX ?? 0, -limit, limit) + (game.drift ?? 0);
  const step = clamp(aim - squad.x, -steer * dt, steer * dt);
  squad.x = clamp(squad.x + step, -limit, limit);
}

// A tank shell on the road: grows like the zombies' life does (with the operation, see hpScale in level.js, and with
// the upgrades through the toughness), so the tank stays worth having in the high operations.
export function tankShell(game) {
  const n = game.level.number ?? 1;
  const zombieGrowth = 0.2 * Math.min(n - 1, 15) + 0.05 * Math.max(0, n - 16);
  return TANK.damage * game.toughness * (1 + TANK.shellGrowth * zombieGrowth);
}

function moveTank(game, dt) {
  const t = game.tank;
  if (!t || !t.alive) return;
  // Rides just in front of the squad.
  const k = Math.min(1, (game.time < (t.joinUntil ?? 0) ? 2.6 : 6) * dt);
  t.x += (game.squad.x - t.x) * k;
  t.z += (game.squad.z + formationRadius(game.soldiers.length) + 1.6 - t.z) * k;
  t.cooldown -= dt;
  if (t.cooldown <= 0) {
    t.cooldown += 1 / TANK.rate;
    game.tankShots++;
    game.events.push({ type: 'tankShot', x: t.x, z: t.z + 1 });
    const boss = game.boss;
    if (game.phase === 'boss' && boss.active && boss.alive) {
      // Boss fight: the cannon is aimed at the boss wherever it stands (even right on top of the tank).
      game.events.push({ type: 'tankBlast', x: boss.x, z: boss.z, r: TANK.splash });
      damageBoss(game, boss, TANK.bossShare * boss.maxHp);
    } else {
      game.bullets.push({ x: t.x, z: t.z + 1, prevZ: t.z + 1, damage: tankShell(game), pierce: 1, splash: TANK.splash, travelled: 0, hitIds: null, tank: true });
    }
  }
}

// The war dog keeps beside the squad and bites the nearest zombie ahead (it dashes a little toward it).
function movePet(game, dt) {
  const pet = game.pet;
  if (!pet) return;
  const { squad } = game;
  pet.biteIn -= dt;
  let best = null, bestD = Infinity;
  for (const zb of game.zombies) {
    if (!zb.alive || !zb.active && zb.z - squad.z > PET.range) continue;
    const ahead = zb.z - squad.z;
    if (ahead < -1 || ahead > PET.range) continue;
    // Ataque goes for the special zombies first (see PET_SPECS.attack.prefers).
    const d = ahead + Math.abs(zb.x - squad.x) * 0.5 - (pet.spec === 'attack' && PET_SPECS.attack.prefers.includes(zb.kind) ? 1000 : 0);
    if (d < bestD) { bestD = d; best = zb; }
  }
  // The boss fight: with no zombie around, it goes for the boss.
  const boss = game.boss;
  const onBoss = !best && game.phase === 'boss' && boss.active && boss.alive;
  const restX = squad.x + formationHalfWidth(game.soldiers.length) + PET.side;
  const wantX = best ? best.x : onBoss ? boss.x + BOSS.radius * 0.8 : Math.min(restX, ROAD_HALF - 0.3);
  const wantZ = best ? Math.min(best.z - 0.6, squad.z + 4) : onBoss ? boss.z - BOSS.radius * 0.8 : squad.z + 1;
  const pull = Math.min(1, dt * (game.time < (pet.joinUntil ?? 0) ? 2.4 : 6));
  pet.x += (wantX - pet.x) * pull;
  pet.z += (wantZ - pet.z) * pull;
  pet.target = best?.id ?? null;
  if (onBoss && pet.biteIn <= 0) {
    pet.biteIn = PET.every;
    game.events.push({ type: 'petBite', x: boss.x, z: boss.z });
    damageBoss(game, boss, (pet.spec === 'attack' ? PET_SPECS.attack.bossShare : PET.bossShare) * boss.maxHp);
  }
  if (best && pet.biteIn <= 0) {
    pet.biteIn = PET.every;
    const bite = PET.soldiers * weaponDps(WEAPONS[squad.weapon]) * fireDamage(game) * PET.every * (pet.spec === 'attack' ? PET_SPECS.attack.damage : 1);
    game.events.push({ type: 'petBite', x: best.x, z: best.z });
    damageZombie(game, best, bite);
  }
  if (pet.spec === 'rescue') petRescue(game, pet);
  if (pet.spec === 'sniffer') petSniff(game, pet, dt);
  if (pet.spec === 'guard') pet.guardIn = Math.max(0, pet.guardIn - dt);
}

// Resgate: every PET_SPECS.rescue.every soldiers lost bring PET_SPECS.rescue.back back (up to the cap: what does not
// fit is not owed later). The ones it brings back count as lost again when they die, so it gives back at most a quarter.
function petRescue(game, pet) {
  const R = PET_SPECS.rescue;
  const steps = Math.floor(game.casualties / R.every);
  if (steps <= pet.rescueSteps || game.soldiers.length === 0) return;
  const added = addSoldiers(game, R.back * (steps - pet.rescueSteps));
  pet.rescueSteps = steps;
  pet.rescued += added;
  if (added > 0) game.events.push({ type: 'petRescue', x: game.squad.x, z: game.squad.z, count: added });
}

// Farejador: marks the mines and puddles ahead; it defuses every other one that comes within reach
// harmless; and the find of the run, if any, turns up when the squad gets to it.
function petSniff(game, pet, dt) {
  const S = PET_SPECS.sniffer, { squad } = game;
  pet.marked = game.puddles.filter((p) => p.alive && p.z > squad.z - 2 && p.z - squad.z < S.mark).map((p) => p.id);
  // Each mine or puddle that comes within reach takes a turn, nearest first: one of every `oneIn` is defused (the
  // first is left, the second defused...), so exactly half of them are (the owner found the old 8 s timer took nearly all).
  const near = game.puddles.filter((p) => p.alive && !p.sniffed && p.z - squad.z > -1 && p.z - squad.z <= S.reach).sort((a, b) => a.z - b.z);
  for (const p of near) {
    p.sniffed = true;
    const kind = p.mine ? 'mines' : 'puddles'; // mines and puddles keep separate turns: half of each
    pet.sniffed[kind] += 1;
    if (pet.sniffed[kind] % S.oneIn !== 0) continue;
    p.alive = false;
    game.events.push({ type: 'petDefuse', x: p.x, z: p.z, mine: !!p.mine });
  }
  pet.marked = pet.marked.filter((id) => game.puddles.some((p) => p.id === id && p.alive));
  if (pet.findAt !== null && squad.z >= pet.findAt) {
    pet.findAt = null;
    const find = pet.rng.chance(0.5) ? { kind: 'coins' } : { kind: 'item', item: pet.rng.pick(Object.keys(ITEMS)) };
    game.finds.push(find);
    game.events.push({ type: 'petFind', x: pet.x, z: pet.z, ...find });
  }
}

// Guarda: its guard, when ready, stops one loss (`what`: blast, mine or puddle) and recharges.
function guardStops(game, what, x, z) {
  const pet = game.pet;
  if (!pet || pet.spec !== 'guard' || pet.guardIn > 0) return false;
  pet.guardIn = PET_SPECS.guard.every;
  game.events.push({ type: 'petGuard', what, x, z });
  return true;
}

function damageTank(game, amount) {
  const t = game.tank;
  if (!t || !t.alive) return;
  t.hp -= amount;
  if (t.hp > 0) return;
  t.alive = false;
  game.events.push({ type: 'tankDestroyed', x: t.x, z: t.z });
}

function moveSoldiers(game, dt) {
  const offsets = formationOffsets(game.soldiers.length);
  const k = Math.min(1, SOLDIER_FOLLOW * dt);
  for (let i = 0; i < game.soldiers.length; i++) {
    const s = game.soldiers[i], o = offsets[i];
    s.x += (game.squad.x + o.x - s.x) * k;
    s.z += (game.squad.z + o.z - s.z) * k;
  }
}

// With a TUNING, a gate that started red reaches its top only if every shot of the whole squad lands on it from the
// moment it comes in reach until the squad walks through (the owner: "+30 somente se pegar todos os tiros"). When the
// front of the squad gets it in reach, each shot's worth is fixed: what is missing, over what a perfect squad would add
// until it gets there (the soldiers behind start that much later). Never more than a plain shot.
function fixRedGates(game) {
  const T = TUNING[game.level.tuning];
  if (!T || !game.soldiers.length) return;
  const w = WEAPONS[game.squad.weapon];
  const range = (w.range ?? BULLET_RANGE) * (THEMES[game.level.theme]?.range ?? 1);
  for (const g of game.gates) {
    if (g.passed || g.start >= 0 || g.rate != null || g.z - game.squad.z > range + BULLET_SPAWN_AHEAD) continue;
    const top = gateTopOf(game.level.tuning, game.level.number, g);
    const speed = SQUAD_SPEED * (game.time < (game.sprintUntil ?? 0) ? ITEMS.speed.speed : 1);
    const behind = game.soldiers.reduce((sum, s) => sum + Math.max(0, game.squad.z - s.z), 0) / game.soldiers.length;
    const perSecond = Math.min(game.soldiers.length, GATE_FULL_SQUAD) * w.damage * (w.gateBoost ?? 1) * GATE_PER_DAMAGE * fireRate(game, w);
    const full = perSecond * Math.max(0, g.z - game.squad.z - behind) / speed * T.redGateFull;
    g.rate = full > 0 ? Math.min(1, Math.max(0, top - g.value) / full) : 1;
  }
}

function fire(game, dt) {
  if (game.boss.downUntil != null) return; // the boss is down: it looks over, so the squad stops shooting
  if (game.squad.turnAt != null) return; // turning around to face the boss
  if (driving(game)) return; // in the truck nobody shoots
  const dir = game.squad.face ?? 1;
  const w = WEAPONS[game.squad.weapon];
  const dmg = w.damage * fireDamage(game);
  const pierce = w.pierce;
  const pellets = w.pellets ?? 1;
  const range = (w.range ?? BULLET_RANGE) * (THEMES[game.level.theme]?.range ?? 1);
  // Gates rise by the weapon's own damage, so upgrades and bonuses do not change gate tuning.
  const gateDamage = (w.damage / pellets) * (w.gateBoost ?? 1);
  const rate = fireRate(game, w);
  // A platoon stands for 10 soldiers on one spot: only its first soldier's shots are drawn (`shown`), so the screen
  // does not stack ten tracers on top of each other. The simulation still fires every one of them.
  const inPlatoons = platoonCount(game.soldiers.length) * PLATOON.size;
  for (let i = 0; i < game.soldiers.length; i++) {
    const s = game.soldiers[i];
    s.cooldown -= dt;
    while (s.cooldown <= 0) {
      s.cooldown += 1 / rate;
      game.shots++;
      const z = s.z + dir * BULLET_SPAWN_AHEAD;
      const shown = i >= inPlatoons ? 1 : i % PLATOON.size === 0 ? 2 : 0;
      for (let p = 0; p < pellets; p++) {
        // Pellets fan out evenly across the spread angle (lateral speed per unit of forward travel).
        const a = pellets > 1 ? (p / (pellets - 1) - 0.5) * w.spread : 0;
        game.bullets.push({
          x: s.x, z, prevZ: z, weapon: game.squad.weapon, damage: dmg, pierce, splash: w.splash, range, travelled: 0, hitIds: null,
          gateDamage, bossBoost: w.bossBoost, slope: pellets > 1 ? Math.tan(a) : 0, shown, dir,
        });
      }
    }
  }
}

// Targets a bullet may hit this step, as { kind, ref, r }, sorted into lanes across the road so a bullet only checks
// the targets in its own lane. A target goes into every lane it overlaps, and each lane keeps the targets in the same
// order as the full list, so the hits (and so the whole game) come out exactly as checking every target would.
const LANE = 0.5;
const LANES = Math.ceil((ROAD_HALF * 2 + 4) / LANE);
const laneOf = (x) => Math.max(0, Math.min(LANES - 1, Math.floor((x + ROAD_HALF + 2) / LANE)));

function collectTargets(game) {
  const minZ = game.squad.z - 12 - ((game.squad.face ?? 1) < 0 ? 40 : 0), maxZ = game.squad.z + BULLET_RANGE + 12;
  const lanes = Array.from({ length: LANES }, () => []);
  const add = (t) => {
    const to = laneOf(t.ref.x + t.r);
    for (let l = laneOf(t.ref.x - t.r); l <= to; l++) lanes[l].push(t);
  };
  for (const b of game.barrels) if (b.alive && !b.hostage && b.z > minZ && b.z < maxZ) add({ kind: 'barrel', ref: b, r: b.r ?? BARREL_RADIUS });
  for (const z of game.zombies) if (z.alive && z.active && z.z > minZ && z.z < maxZ) add({ kind: 'zombie', ref: z, r: ZOMBIES[z.kind].radius });
  if (game.boss.active && game.boss.alive) add({ kind: 'boss', ref: game.boss, r: BOSS.radius });
  return lanes;
}

function moveBullets(game, dt) {
  const lanes = collectTargets(game);
  const bullets = game.bullets;
  let kept = 0;
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    b.prevZ = b.z;
    const d = BULLET_SPEED * dt;
    b.z += d * (b.dir ?? 1);
    if (b.slope) b.x += b.slope * d;
    b.travelled += d;
    const consumed = hitTargets(game, b, lanes[laneOf(b.x)]);
    if (!consumed && b.travelled <= (b.range ?? BULLET_RANGE)) bullets[kept++] = b;
  }
  bullets.length = kept;
}

function hitTargets(game, b, targets) {
  let hits = null;
  for (const t of targets) {
    const o = t.ref;
    if (!o.alive || (b.hitIds && b.hitIds.includes(o.id))) continue;
    if (Math.abs(o.x - b.x) >= t.r) continue;
    // A bullet flying backward (the squad turned to the boss behind it) meets the target's far side first.
    const back = b.dir === -1, lo = back ? b.z : b.prevZ, hi = back ? b.prevZ : b.z;
    const front = o.z - t.r;
    if (o.z + t.r < lo || front > hi) continue;
    const key = back ? Math.min(o.z + t.r, b.prevZ) : Math.max(front, b.prevZ);
    (hits ??= []).push({ key, ord: back ? -key : key, t });
  }
  if (b.dir !== -1) for (const g of game.gates) {
    if (!g.passed && b.prevZ < g.z && g.z <= b.z && onGateSide(g, b.x)) (hits ??= []).push({ key: g.z, ord: g.z, t: { kind: 'gate', ref: g } });
  }
  if (!hits) return false;
  hits.sort((a, c) => a.ord - c.ord);
  for (const { key, t } of hits) {
    if (t.kind === 'gate') {
      game.hits++;
      // Big squads fire many more shots, so each shot counts less (full point up to GATE_FULL_SQUAD soldiers).
      const scale = Math.min(1, GATE_FULL_SQUAD / Math.max(1, game.soldiers.length));
      // With a TUNING, a gate that started red goes only up to its redGateCap.
      const T = TUNING[game.level.tuning];
      const top = gateTopOf(game.level.tuning, game.level.number, t.ref);
      const rate = T && t.ref.start < 0 ? (t.ref.rate ?? 1) : 1;
      const demolish = stacked(game, 'demolish', CARDS.demolish.structure);
      t.ref.value = Math.max(t.ref.value, Math.min(top, t.ref.value + (b.gateDamage ?? b.damage) * GATE_PER_DAMAGE * scale * rate * demolish)); // shots raise a gate up to GATE_MAX, never lower it
      return true;
    }
    if (!t.ref.alive) continue;
    game.hits++;
    (b.hitIds ??= []).push(t.ref.id);
    if (b.splash > 0) {
      if (b.tank) game.events.push({ type: 'tankBlast', x: b.x, z: key, r: b.splash });
      else game.events.push({ type: 'rocketBlast', x: b.x, z: key, r: b.splash });
      if (t.kind !== 'zombie') damage(game, t, b.damage);
      for (const z of game.zombies) {
        if (z.alive && z.active && Math.hypot(z.x - b.x, z.z - key) <= b.splash) damage(game, { kind: 'zombie', ref: z }, b.damage);
      }
      return true;
    }
    if (t.kind === 'zombie' && WEAPONS[b.weapon]?.throughShield) damageZombie(game, t.ref, b.damage, true);
    else damage(game, t, t.kind === 'boss' ? b.damage * (b.bossBoost ?? 1) : b.damage);
    b.pierce--;
    if (b.pierce <= 0) return true;
  }
  return false;
}

function damage(game, t, amount) {
  if (t.kind === 'barrel') damageBarrel(game, t.ref, amount);
  else if (t.kind === 'zombie') damageZombie(game, t.ref, amount);
  else if (t.kind === 'boss') damageBoss(game, t.ref, amount);
}

function damageZombie(game, zb, amount, throughShield = false) {
  if (!zb.alive) return;
  // A boss dog always gets its first bite in: until then, shots leave it hanging on.
  if (zb.rush && zb.kind === 'dog' && !zb.bitten) { zb.hp = Math.max(1, zb.hp - amount); return; }
  if (zb.shield > 0 && !throughShield) {
    zb.shield -= amount;
    if (zb.shield <= 0) game.events.push({ type: 'shieldBroken', id: zb.id, x: zb.x, z: zb.z });
    return;
  }
  zb.hp -= amount;
  if (zb.hp > 0) return;
  killZombie(game, zb);
  countKill(game);
}

// Shot down (not crashed into the squad): counts toward the next free soldier.
function countKill(game) {
  game.kills++;
  if (game.kills % KILL_REWARD === 0 && addSoldiers(game, 1)) game.events.push({ type: 'killReward', x: game.squad.x, z: game.squad.z });
}

function killZombie(game, zb, { blast = true } = {}) {
  zb.alive = false;
  game.events.push({ type: 'zombieKilled', id: zb.id, kind: zb.kind, x: zb.x, z: zb.z, ...(zb.rush && { rush: true }) });
  const spec = ZOMBIES[zb.kind];
  if (spec.blast && blast) explode(game, zb);
  if (spec.splits) {
    for (let i = 0; i < spec.splits; i++) {
      const a = (i / spec.splits) * Math.PI * 2;
      game.zombies.push(makeZombie(game.nextId++, 'mini', clamp(zb.x + Math.cos(a) * 0.5, -ROAD_HALF + 0.3, ROAD_HALF - 0.3), zb.z + Math.sin(a) * 0.5, ZOMBIES.mini.hp * (zb.maxHp / spec.hp) ** 0.5, true));
    }
  }
}

function explode(game, zb) {
  const r = ZOMBIES[zb.kind].blast;
  game.events.push({ type: 'zombieExploded', x: zb.x, z: zb.z });
  // A platoon right where it goes off is wiped out; one near the edge of the blast loses only a soldier or two.
  const dist = (s) => Math.hypot(s.x - zb.x, s.z - zb.z);
  if (game.soldiers.some((s) => dist(s) < r) && guardStops(game, 'blast', zb.x, zb.z)) return;
  killInArea(game, (s) => dist(s) < r, 'zombie', (s) => Math.max(1, Math.ceil(PLATOON.size * (1 - dist(s) / r))));
}

function damageBoss(game, boss, amount) {
  if (!boss.alive || boss.downUntil != null) return;
  // Caça-chefão: kept from the road until the fight, then every hit on the boss counts more.
  if (game.hunter) amount *= CARDS.hunter.boss;
  // Blindado: its armor takes most of the hit while it walks in.
  if (boss.kind === 'armored' && !boss.engaged) amount *= BOSS_SPECIALS.armored.armor;
  boss.hp -= amount;
  if (boss.hp > 0) return;
  if (game.level.boss.rises && !boss.furious) {
    boss.hp = 0;
    boss.downUntil = game.time + BOSS_RISE.down;
    game.events.push({ type: 'bossFell', x: boss.x, z: boss.z });
    return;
  }
  boss.alive = false;
  game.events.push({ type: 'bossKilled', x: boss.x, z: boss.z });
  game.phase = 'won';
  game.events.push({ type: 'won' });
}

function damageBarrel(game, barrel, damage) {
  if (!barrel.alive) return;
  damage *= stacked(game, 'demolish', CARDS.demolish.structure);
  barrel.hp -= damage;
  if (barrel.hp > 0) return;
  barrel.alive = false;
  game.events.push({ type: 'barrelDestroyed', id: barrel.id, x: barrel.x, z: barrel.z, reward: barrel.reward, ...(barrel.cage && { cage: true }) });
  // A pair of weapon barrels is a choice: breaking one makes the other vanish.
  if (barrel.choice) {
    for (const o of game.barrels) {
      if (o.alive && o.choice === barrel.choice) { o.alive = false; game.events.push({ type: 'barrelGone', id: o.id, x: o.x, z: o.z }); }
    }
  }
  if (barrel.reward.kind === 'soldiers') {
    const spread = barrel.cage ? 3 : 1;
    for (let i = 0; i < barrel.reward.count; i++) {
      // Out of the cage they run one after another, so the squad is seen growing.
      game.recruits.push({ id: game.nextId++, x: barrel.x + spread * game.rng.range(-0.4, 0.4), z: barrel.z + spread * game.rng.range(-0.3, 0.3), ...(barrel.cage && { wait: i * CAGE_STEP }) });
    }
  } else if (barrel.reward.kind === 'vehicle') {
    // Kept for later: the player drives it when they want (useItem 'truck').
    game.vehicles = (game.vehicles ?? 0) + 1;
    game.events.push({ type: 'vehicleGot', x: barrel.x, z: barrel.z });
  } else if (barrel.reward.kind === 'tank') {
    if (!game.tank) {
      const hp = TANK.hp * game.perks.tankHp;
      game.tank = { x: game.squad.x, z: game.squad.z + 3, hp, maxHp: hp, cooldown: 0.3, alive: true };
      game.events.push({ type: 'tankJoined', x: barrel.x, z: barrel.z });
    }
  } else if (barrel.reward.weapon === game.squad.weapon) {
    // The weapon the squad already has: extra ammo instead (a fury boost), so the barrel is still worth breaking.
    game.buffs.fury = Math.max(game.buffs.fury ?? 0, game.time + CARDS.fury.seconds * game.perks.cardTime);
    game.events.push({ type: 'ammo', weapon: barrel.reward.weapon, x: barrel.x, z: barrel.z });
  } else {
    game.squad.weapon = barrel.reward.weapon;
    game.events.push({ type: 'weapon', weapon: barrel.reward.weapon });
  }
}

function moveRecruits(game, dt) {
  const { squad } = game;
  const joinDist = formationRadius(game.soldiers.length) + 0.8;
  const still = [];
  for (const r of game.recruits) {
    if (r.wait > 0) { r.wait -= dt; still.push(r); continue; }
    const dx = squad.x - r.x, dz = squad.z - r.z, dist = Math.hypot(dx, dz);
    if (dist <= joinDist) {
      if (addSoldiers(game, 1, r) === 1) game.events.push({ type: 'recruitJoined', x: r.x, z: r.z });
      continue;
    }
    const step = Math.min(dist, RECRUIT_SPEED * dt);
    r.x += (dx / dist) * step;
    r.z += (dz / dist) * step;
    still.push(r);
  }
  game.recruits = still;
}
