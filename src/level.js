// Procedural level ("Operação N") generator. Deterministic per level number.
import { createRng } from './rng.js';
import { HOSTAGES, VEHICLE, BLUE_GATE_MAX, RED_GATE_MAX, FINAL_GATE_MAX, FINAL_GATE_LATE, WEAPON_BARREL, WEAPON_FROM, ROAD_HALF, WEAPONS, WEAPON_ORDER, ZOMBIES, MAX_SOLDIERS, BOSS_KINDS, TANK, SQUAD_SPEED, BOSS_GAP, BOSS, SHOTGUN_FROM_LEVEL, SNIPER_FROM_LEVEL,
  MODIFIERS, MODIFIER_FROM_LEVEL, MODIFIER_TWO_FROM, CARDS, CARD_FROM_LEVEL, DOG, BONUS, SPITTER_FROM, BAT_FROM, NEW_BOSSES_FROM, ALL_BOSS_KINDS,
  THEME_BLOCK, THEME_CYCLE, THEMES, TUNING, tuningAt, waveOf } from './config.js';
import { applySurprise } from './surprises.js';

// Difficulty knobs, grouped for tuning.
export const DIFFICULTY = {
  baseLength: 220, lengthPerLevel: 20, maxLengthSteps: 10,
  firstSlotZ: 18, slotGap: [11, 16], firstBarrelHp: 4, warmupSlots: 5,
  weaponSlots: [0.45, 0.75], weaponHpSeconds: 3,
  weights: { barrels: 0.4, gate: 0.15, horde: 0.45 },
  accuracy: 0.6, barrelWindow: 2.4, rewardMin: 2, rewardMax: 4, rewardPerSoldiers: 10, expGain: 0.45, lateFrom: 50, lateExpGain: 0.3, lateHorde: 1.25, lateBossPerLevel: 100, lateWeaponHp: 0.6, baitChance: 0.15, baitHp: 2.5,
  blueGateChance: 0.3, maxHordeGap: 55, gateBarrelGap: 17, gateHordeGap: 15, hordeGateGap: 10, hordeSeconds: 3.0, maxHorde: 45, maxZombies: 1500,
  zombieHpPerLevel: 0.2, bossSeconds: 30,
  // Card choices: where on the road (share of its length), and from which operation a second one and three options show up.
  cardSlots: [0.6], lateCardSlots: [0.37, 0.6], twoCardsFrom: 30, threeOptionsFrom: 50,
  // Pressure after operation 30 (where the tank and the second card make things easier): hordes grow by `start` at
  // 31 and `perLevel` more per operation, up to `max`; the boss by `bossShare` of that. Operations up to 30 are untouched.
  pressure: { after: 30, start: 1.15, perLevel: 0.003, max: 1.3, bossShare: 0.5 },
  // Operation 5 is a first real test (the owner found the first ones too easy and asked for only this one to change):
  // from `from` to `to` the hordes are `horde` times bigger and their zombies `hp` times tougher. The autopilot wins 7
  // of 12 tries there (it won every one, losing no soldier).
  early: { from: 5, to: 5, horde: 2, hp: 1 },
  // From operation `from`, the zombies of one road (hp plus shields) never add up to more than `base` + `perLevel` per
  // operation past `from`, up to `max` (x2 with Horda dupla, x0.8 with Corredores); a heavier road has every zombie
  // softened alike. A blue gate early on (operation 149 got +77 at the start) inflated the expected squad, and the
  // whole road came out about 3x heavier than its neighbors.
  roadHp: { from: 50, base: 8500, perLevel: 25, max: 13000 },
  // From `from` on, every zombie of the road gets `perHundred` more life per 100 operations, on top of the cap (the
  // owner found the 700s easy on 2026-12-27: the cap stops growing at 230, so the road stayed the same from there).
  late: { from: 230, perHundred: 0.15 },
};

// Most zombie hp (shields included) a road of operation n may carry, before modifiers (Infinity below roadHp.from).
export function roadHpCap(n) {
  const R = DIFFICULTY.roadHp;
  return n < R.from ? Infinity : Math.min(R.max, R.base + R.perLevel * (n - R.from));
}

// How much more life the zombies of the road have past DIFFICULTY.late.from (1 up to it).
export const lateOf = (n) => (n <= DIFFICULTY.late.from ? 1 : 1 + (DIFFICULTY.late.perHundred * (n - DIFFICULTY.late.from)) / 100);

// How much bigger the hordes and the boss are in operation n (1 up to operation 30).
export function pressureOf(n) {
  const P = DIFFICULTY.pressure;
  return n <= P.after ? 1 : Math.min(P.max, P.start + P.perLevel * (n - P.after - 1));
}

// Scenery of operation n: desert (odd) or city (even) in the classic blocks, else snow, forest or military base.
export function themeOf(n) {
  const t = THEME_CYCLE[Math.floor((n - 1) / THEME_BLOCK) % THEME_CYCLE.length];
  return t === 'classic' ? (n % 2 === 0 ? 'city' : 'desert') : t;
}

// The operation's modifiers (rules that change the whole run). Own random stream, so they never shift the layout draws.
export function pickModifiers(n) {
  if (n < MODIFIER_FROM_LEVEL) return [];
  const rng = createRng(n * 6007 + 29);
  const pool = Object.keys(MODIFIERS);
  const first = rng.pick(pool);
  if (n < MODIFIER_TWO_FROM) return [first];
  const second = rng.pick(pool.filter((m) => m !== first));
  // Never the giant boss with no help: the owner won 0 of 11 with that pair (711-764), 35-50% with any other. The second
  // one is drawn again among the rest, so operations that never had the pair stay the same.
  const clash = (a, b) => CLASHES.some(([x, y]) => (a === x && b === y) || (a === y && b === x));
  if (!clash(first, second)) return [first, second];
  return [first, rng.pick(pool.filter((m) => m !== first && !clash(first, m)))];
}
const CLASHES = [['giantBoss', 'noBlue']];

const LANE = ROAD_HALF / 2;
const LANES = [-LANE, 0, LANE];
const ZOMBIE_X = ROAD_HALF - 0.35;
// How far a horde spreads to each side of its center (kept from the narrower road, so hordes stay as dense).
const HORDE_SPREAD = 2.2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// `attempt` only changes which weapons show up (a new draw on every try). The road, hordes and barrels are always
// tuned for the default draw (attempt 0), so a lucky or unlucky draw makes that try easier or harder.
// `daily`: the daily challenge's own draws (see dailyFor): its scene, boss, modifiers and weapons replace the operation's.
// The road is still laid out for the operation's own weapons, as with any try's draw.
// `surprises`: the first ten operations get their own surprise (see surprises.js); the game asks for it, the tests that
// pin the plain roads do not.
export function generateLevel(n, attempt = 0, { plain = false, daily = null, tuning = null, surprises = false, waves = false, hostages = false, vehicles = false } = {}) {
  const D = DIFFICULTY;
  // From operation 50 on: softer barrels and a boss sized to what the squad can beat (lower operations keep their tuning).
  const late = n >= D.lateFrom;
  const rng = createRng(n * 9973 + 17);
  const weaponRng = createRng(n * 7919 + 101); // separate stream so weapon picks do not shift the layout
  const drawRng = attempt ? createRng(n * 7919 + 101 + attempt * 104729) : weaponRng;
  // Own stream for the Sniper/Shotgun choice of a try, so it never shifts the weapon draw.
  const twinRng = createRng(n * 6151 + 7 + attempt * 92821);
  // In WEAPON_BARREL.repeatChance of the tries the second weapon barrel repeats the first, so it is extra ammo for whoever
  // took the first (the owner missed it: with two different weapons on every road it never showed up any more).
  const repeatRng = createRng(n * 4253 + 11 + attempt * 7907);
  const drawnTiers = [];
  const length = D.baseLength + D.lengthPerLevel * Math.min(n - 1, D.maxLengthSteps);
  // From operation 9 the squad starts bigger, so the opening is not a death trap.
  const startSoldiers = Math.min(8, 1 + Math.floor(Math.max(0, n - 10) / 4));
  const modifiers = plain ? [] : daily ? [...daily.modifiers] : pickModifiers(n);
  const mod = (id) => modifiers.includes(id);
  const pressure = pressureOf(n);
  const level = { number: n, length, startSoldiers, modifiers, pressure, barrels: [], gates: [], zombies: [], cards: [], boss: { hp: 0 } };
  let nextId = 1;

  const slots = [];
  // The last stretch is kept for the final gate.
  for (let z = D.firstSlotZ; z <= length - 36; z += rng.range(D.slotGap[0], D.slotGap[1])) slots.push(z);
  // From operation 25 the first (strong) weapon comes earlier, at 30% of the road.
  // From 25 the first weapon comes at 30%; from 30 (where the last pickup is the tank) a second weapon comes at 52%.
  const weaponSlots = n >= TANK.fromLevel ? [0.3, 0.52, D.weaponSlots[1]] : n >= 25 ? [0.3, D.weaponSlots[1]] : D.weaponSlots;
  const weaponSlotIdx = weaponSlots.map((f) => {
    let best = 2;
    for (let i = 2; i < slots.length; i++) if (Math.abs(slots[i] - f * length) < Math.abs(slots[best] - f * length)) best = i;
    return best;
  });

  // Card choices take the free slot closest to their share of the road (never a weapon slot or the opening).
  const cardFractions = n < CARD_FROM_LEVEL ? [] : n >= D.twoCardsFrom ? D.lateCardSlots : D.cardSlots;
  const cardSlotIdx = [];
  for (const f of cardFractions) {
    let best = -1;
    for (let i = 6; i < slots.length; i++) {
      if (weaponSlotIdx.includes(i) || cardSlotIdx.includes(i) || weaponSlotIdx.includes(i - 1) || weaponSlotIdx.includes(i + 1)) continue;
      if (best < 0 || Math.abs(slots[i] - f * length) < Math.abs(slots[best] - f * length)) best = i;
    }
    if (best >= 0) cardSlotIdx.push(best);
  }
  const cardRng = createRng(n * 4513 + 61);
  const cardOptions = n >= D.threeOptionsFrom ? 3 : 2;

  // Low operations get a longer barrel warm-up; from 20 on the opening is short (as before).
  const warmup = n >= 20 ? 2 : D.warmupSlots;
  let expN = startSoldiers, expWeapon = 'rifle', prevTier = 1, drawTier = 1, drawWeapon = 'rifle';
  const expDps = () => expN * (WEAPONS[expWeapon].layoutDamage ?? WEAPONS[expWeapon].damage) * WEAPONS[expWeapon].rate * D.accuracy;
  // Barrels never get absurdly tough (big squads make the expected-dps estimate overshoot late in the game).
  const maxBarrelHp = Math.min(700, 310 + 15 * n);
  const addBarrel = (x, z, hp, reward) => level.barrels.push({ id: nextId++, x, z, hp: Math.min(hp, maxBarrelHp), reward });

  // One blue gate per operation on the road (the owner asked), besides the one right before the boss: once it is
  // placed, later draws for a blue gate make a red one (same random draws, so the rest of the road does not move).
  let blueOnRoad = 0;
  const addGate = (z, blue = rng.chance(D.blueGateChance) && !mod('noBlue'), final = false) => {
    const most = final ? FINAL_GATE_MAX : BLUE_GATE_MAX;
    const side = rng.pick([-1, 1]);
    let value;
    if (blue && !final && blueOnRoad >= 1) blue = false;
    if (blue && !final) blueOnRoad++;
    if (blue) {
      value = Math.min(most, rng.int(3, 6) + Math.floor(n / 2));
      if (final && n >= FINAL_GATE_LATE.from) value = FINAL_GATE_LATE.value;
      expN += value * 0.5;
    } else {
      value = -Math.min(RED_GATE_MAX, rng.int(4, 8) + 2 * n + Math.floor(expN / 4));
    }
    level.gates.push({ id: nextId++, side, z, value });
  };

  let lastWasGate = false;
  // Where the last horde was placed: a stretch longer than D.maxHordeGap without one gets a horde (barrels, cards and
  // gates in a row could leave 30 s of road without a single zombie; the owner noticed it on operation 394).
  let lastHordeZ = 0;
  // Barrels and gates keep at least gateBarrelGap apart: the later one is pushed forward and the road catches up after.
  // last.horde is where the last zombie of the latest horde meets the squad.
  const last = { any: -Infinity, barrel: -Infinity, gate: -Infinity, horde: -Infinity, card: -Infinity };
  const spaced = (kind, z) => {
    let at = Math.max(z, last.any + D.slotGap[0] * 0.75);
    if (kind === 'gate') at = Math.max(at, last.barrel + D.gateBarrelGap, last.horde + D.hordeGateGap);
    if (kind === 'card') at = Math.max(at, last.barrel + D.gateBarrelGap, last.gate + D.gateBarrelGap, last.horde + D.hordeGateGap);
    if (kind === 'barrel') at = Math.max(at, last.gate + D.gateBarrelGap);
    if (kind === 'horde') at = Math.max(at, last.gate + D.gateHordeGap);
    last.any = at;
    last[kind] = Math.max(last[kind], at);
    return at;
  };
  slots.forEach((slotZ, i) => {
    let z = slotZ;
    if (i === 0) {
      z = spaced('barrel', slotZ);
      addBarrel(rng.pick([-LANE * 0.9, LANE * 0.9]), z, D.firstBarrelHp, { kind: 'soldiers', count: 1 });
      expN += 0.7;
      return;
    }
    if (i === 1) {
      const side = level.barrels[0].x < 0 ? 1 : -1;
      z = spaced('gate', slotZ);
      level.gates.push({ id: nextId++, side, z, value: -Math.min(RED_GATE_MAX, 4 + n) });
      lastWasGate = true;
      return;
    }
    if (cardSlotIdx.includes(i)) {
      z = spaced('card', slotZ);
      if (z > length - 30) return;
      const pool = Object.keys(CARDS).filter((c) => !CARDS[c].rare), options = [];
      while (options.length < cardOptions) options.push(cardRng.pick(pool.filter((c) => !options.includes(c))));
      level.cards.push({ id: nextId++, z, options });
      // Keep the next barrel or gate clear of the card panels.
      last.barrel = Math.max(last.barrel, z);
      last.gate = Math.max(last.gate, z);
      lastWasGate = true;
      return;
    }
    const k = weaponSlotIdx.indexOf(i);
    if (k !== -1) {
      // Heavy weapons (AK-47, minigun, tank cannon) unlock from operation 20, one more tier every 5 operations.
      let topTier = n >= 20 ? Math.min(WEAPON_ORDER.length - 1, 4 + Math.floor((n - 20) / 5)) : 3;
      while (topTier > 0 && (WEAPON_FROM[WEAPON_ORDER[topTier]] ?? 0) > n) topTier--;
      // Best tier this slot may offer (the first pickup is one tier below the best one of the operation).
      const maxTier = Math.min(topTier, topTier - 1 + k + (n >= TANK.fromLevel ? 1 : 0), 1 + k + Math.floor((n - 1) / 3));
      // Somewhat random: up to two tiers below the best, never below the previous pickup.
      const minTier = Math.min(maxTier, Math.max(1, maxTier - 2, prevTier));
      const tier = weaponRng.int(minTier, maxTier);
      prevTier = tier;
      const weapon = WEAPON_ORDER[tier];
      // This try's own draw: any of the three strongest weapons the slot allows, never the one an earlier slot drew
      // (two different weapons on every road; the owner felt every try looked the same).
      if (drawRng !== weaponRng) {
        const low = Math.min(maxTier, Math.max(1, maxTier - 2));
        const options = [];
        for (let t = low; t <= maxTier; t++) if (!drawnTiers.includes(t)) options.push(t);
        // The AK-47 stays in the draw from operation 20 on, also where the three strongest are past it (the owner missed
        // it in the high operations).
        const ak = WEAPON_ORDER.indexOf('ak47');
        if (n >= 20 && ak < low && !drawnTiers.includes(ak)) options.push(ak);
        drawTier = options.length ? drawRng.pick(options) : drawRng.int(low, maxTier);
        if (drawnTiers.length === 1 && repeatRng.chance(WEAPON_BARREL.repeatChance)) drawTier = drawnTiers[0];
      } else drawTier = tier;
      // Before SNIPER_FROM_LEVEL the sniper is no weapon barrel (the owner found the start too easy with it): the bazooka
      // takes its place, which also clears whole hordes (with the SMG there Operations 5 and 15 became unwinnable for
      // the autopilot: 0 of 12). The road was laid out for the tier, so it does not change.
      if (n < SNIPER_FROM_LEVEL && WEAPON_ORDER[drawTier] === 'sniper') drawTier = WEAPON_ORDER.indexOf('bazooka');
      drawnTiers.push(drawTier);
      // From operation 30 the last pickup is the tank instead of a weapon.
      const reward = n >= TANK.fromLevel && k === weaponSlots.length - 1 ? { kind: 'tank' } : { kind: 'weapon', weapon: WEAPON_ORDER[drawTier] };
      if (daily && reward.kind === 'weapon') reward.weapon = daily.weapons[k] ?? reward.weapon;
      if (reward.kind === 'weapon') drawWeapon = reward.weapon;
      z = spaced('barrel', slotZ);
      // Big hordes (Horda dupla with Corredores) can push the road forward slot after slot: a weapon or the tank pushed
      // into the last stretch (kept for the final gate) goes back to its own slot instead (Operation 673 had the tank
      // at 429 of 420, past the final gate, next to the boss).
      if (z > length - 36) {
        // The free spot nearest its slot, at least 10 from every gate, card and barrel already on the road.
        const busy = [...level.gates, ...level.cards, ...level.barrels].map((o) => o.z);
        const free = (at) => busy.every((b) => Math.abs(b - at) >= 10);
        let best = slotZ;
        for (let d = 0; d <= length; d += 1) {
          if (slotZ + d <= length - 36 && free(slotZ + d)) { best = slotZ + d; break; }
          if (slotZ - d > 40 && free(slotZ - d)) { best = slotZ - d; break; }
        }
        z = best;
      }
      const hp = Math.max(4, Math.round(expDps() * D.weaponHpSeconds * (n >= D.lateFrom ? D.lateWeaponHp : 1)));
      // Never in the middle lane: a big squad must still be able to steer clear of a weapon it does not want.
      const lane = rng.pick(LANES);
      const side = lane === 0 ? -LANE : lane;
      // Even operations: the first weapon comes with a shotgun on the other side; odd ones from SNIPER_FROM_LEVEL, with
      // a sniper. The player picks one.
      // From SNIPER_FROM_LEVEL each try draws which of the two it is (the default draw keeps the even/odd rule).
      const twin = n >= SNIPER_FROM_LEVEL && drawRng !== weaponRng ? (twinRng.chance(0.5) ? 'sniper' : 'shotgun')
        : n % 2 === 0 ? (n >= SHOTGUN_FROM_LEVEL ? 'shotgun' : null) : (n >= SNIPER_FROM_LEVEL ? 'sniper' : null);
      if (k === 0 && (daily ? daily.twin : twin)) {
        addBarrel(side, z, hp, reward);
        addBarrel(-side, z, hp, { kind: 'weapon', weapon: daily ? daily.twin : twin });
        level.barrels.at(-1).choice = level.barrels.at(-2).choice = level.barrels.at(-1).id;
      } else addBarrel(side, z, hp, reward);
      if (reward.kind === 'weapon') expWeapon = weapon;
      lastWasGate = false;
      return;
    }
    let roll = rng.next() * (lastWasGate ? D.weights.barrels + D.weights.horde : 1);
    let type = roll < D.weights.barrels ? 'barrels' : roll < D.weights.barrels + D.weights.horde ? 'horde' : 'gate';
    if (i > warmup && slotZ - lastHordeZ > D.maxHordeGap) type = 'horde';
    if (i < warmup) type = 'barrels';
    if (i === warmup) type = 'horde'; // an early horde right after the first barrels
    if (type === 'horde') lastHordeZ = slotZ;
    lastWasGate = type === 'gate';
    z = spaced(type === 'barrels' ? 'barrel' : type, slotZ);
    if (z > length - 6) return; // a slot pushed by the gate spacing may run a little past the usual end
    if (type === 'barrels' && z > length - 2 - D.gateBarrelGap) return; // keep room for the gate before the boss

    if (type === 'barrels') {
      const xs = rng.chance(0.6) ? [rng.pick(LANES)] : [-LANE, LANE];
      for (const x of xs) {
        const bait = rng.chance(D.baitChance);
        const count = Math.min(12, rng.int(D.rewardMin, D.rewardMax) + Math.floor(expN / D.rewardPerSoldiers)) * (bait ? 2 : 1) * (mod('doubleHorde') ? MODIFIERS.doubleHorde.soldiers : 1);
        const hp = Math.max(2, Math.round(expDps() * D.barrelWindow * rng.range(0.45, 0.9) * (bait ? D.baitHp : 1)));
        addBarrel(x, z, hp, { kind: 'soldiers', count });
        expN += (count * (bait ? 0.3 : late ? D.lateExpGain : D.expGain)) / xs.length;
      }
    } else if (type === 'gate') {
      addGate(z);
    } else {
      let budget = expDps() * D.hordeSeconds * (n >= D.lateFrom ? D.lateHorde : 1) * (i === warmup ? 0.45 : 0.8 + 0.1 * Math.min(n, 12)) * (i <= warmup + 3 ? 0.8 : 1) * (mod('doubleHorde') ? MODIFIERS.doubleHorde.horde : 1) * (mod('runners') ? MODIFIERS.runners.horde : 1) * pressure * (n >= D.early.from && n <= D.early.to ? D.early.horde : 1);
      const early = i <= warmup + 3; // opening hordes keep base hp
      // Zombie HP grows fast until operation 16, then slowly (late levels get harder through numbers, not bullet sponges).
      const hpScale = (early ? 1 : 1 + D.zombieHpPerLevel * Math.min(n - 1, 15) + 0.05 * Math.max(0, n - 16)) * (n >= D.early.from && n <= D.early.to ? D.early.hp : 1);
      const cx = rng.range(-LANE, LANE);
      const group = [];
      const add = (kind) => { const hp = ZOMBIES[kind].hp * hpScale; budget -= hp; group.push({ kind, hp }); };
      // At most one special zombie per horde, so hordes stay readable.
      const late = i > warmup + 3;
      const specials = [];
      if (late && n >= 3) specials.push('brute');
      if (late && n >= 5) specials.push('bomber');
      if (late && n >= 6) specials.push('fatty');
      if (late && n >= SPITTER_FROM) specials.push('spitter');
      if (late && n >= BAT_FROM) specials.push('bat');
      if (specials.length && rng.chance(0.5)) add(rng.pick(specials));
      if (mod('bombers')) add('bomber');
      const maxHorde = D.maxHorde * (mod('doubleHorde') ? MODIFIERS.doubleHorde.horde : 1);
      const common = mod('runners') ? 'runner' : 'walker';
      while (budget > 0 && group.length < maxHorde) {
        if (mod('bombers') && rng.chance(MODIFIERS.bombers.share)) { add('bomber'); continue; }
        add(late && n >= 4 && rng.chance(0.15) ? 'shield' : n >= 2 && rng.chance(0.25) ? 'runner' : common);
      }
      if (group.length === 0) group.push({ kind: common, hp: ZOMBIES[common].hp * hpScale });
      for (const zb of group) {
        if (level.zombies.length >= D.maxZombies) break;
        const x = clamp(cx + rng.range(-HORDE_SPREAD, HORDE_SPREAD), -ZOMBIE_X, ZOMBIE_X);
        // Zombies march from the start, so spawn them further out: they meet the squad around the slot.
        const meet = z + rng.range(0, 4 + 0.35 * group.length);
        const limit = length + BOSS_GAP - 3;
        let kind = zb.kind, hp = zb.hp, spawn = meet * (1 + ZOMBIES[kind].speed / SQUAD_SPEED);
        // A runner of the last hordes would have to start past the boss: it comes as a walker (slower, so it starts
        // closer) with the same share of the horde, instead of vanishing (that emptied the end of "Corredores" roads).
        if (spawn > limit && kind === 'runner') {
          hp = (hp / ZOMBIES.runner.hp) * ZOMBIES.walker.hp;
          kind = 'walker';
          spawn = meet * (1 + ZOMBIES.walker.speed / SQUAD_SPEED);
        }
        // Anything still too far out is left out instead of piled up at the boss.
        if (spawn > limit) continue;
        level.zombies.push({ id: nextId++, kind, hp, x, z: spawn });
        // Remember where the last zombie of this horde meets the squad (keeps the next gate clear of it).
        last.horde = Math.max(last.horde, meet);
      }
      expN = Math.max(1, expN - group.length * 0.05);
    }
    expN = clamp(expN, 1, MAX_SOLDIERS);
  });

  // Zombie dogs: own random stream, so they never shift the rest of the road. They wait somewhere between 30% and
  // 85% of the road and run in when the squad comes close.
  const dogRng = createRng(n * 3571 + 7);
  if (n >= DOG.fromLevel && dogRng.chance(DOG.chance)) {
    const count = n >= DOG.twoFrom && dogRng.chance(0.5) ? 2 : 1;
    const dogHp = ZOMBIES.dog.hp * (1 + D.zombieHpPerLevel * Math.min(n - 1, 15) + 0.05 * Math.max(0, n - 16));
    for (let k = 0; k < count; k++) {
      const z = length * dogRng.range(0.3 + k * 0.3, 0.55 + k * 0.3);
      level.zombies.push({ id: nextId++, kind: 'dog', hp: dogHp, x: dogRng.pick([-ZOMBIE_X, ZOMBIE_X]), z });
    }
  }

  // Soften an unusually heavy road (see DIFFICULTY.roadHp). Only hp changes, so the layout stays the same.
  const cap = roadHpCap(n) * (mod('doubleHorde') ? MODIFIERS.doubleHorde.horde : 1) * (mod('runners') ? MODIFIERS.runners.horde : 1);
  const hordes = level.zombies.filter((z) => z.kind !== 'dog');
  const heft = hordes.reduce((s, z) => s + z.hp * (1 + (ZOMBIES[z.kind].shield ?? 0) / ZOMBIES[z.kind].hp), 0);
  if (heft > cap) for (const z of hordes) z.hp *= cap / heft;
  // The high operations keep getting harder (see DIFFICULTY.late).
  // ... and come in waves of ten (see WAVE in config.js).
  const wave = waves ? waveOf(n) : 1;
  if (lateOf(n) * wave !== 1) for (const z of hordes) z.hp *= lateOf(n) * wave;
  if (waves) level.waves = true;

  // Military base: mines along the road (own random stream, so nothing else on the road changes), clear of the
  // barrels, gates and cards so a mine never sits right where the squad has to be.
  level.theme = daily?.theme ?? themeOf(n);
  level.mines = [];
  const M = THEMES[level.theme]?.mines;
  if (M) {
    const mineRng = createRng(n * 2741 + 5);
    const busy = [...level.barrels.map((b) => b.z), ...level.gates.map((g) => g.z), ...level.cards.map((c) => c.z)];
    for (let z = 40; z < length - 30; z += M.every * mineRng.range(0.7, 1.3)) {
      if (busy.some((b) => Math.abs(b - z) < 5)) continue;
      level.mines.push({ x: mineRng.range(-ROAD_HALF + 1, ROAD_HALF - 1), z });
    }
  }

  // Every operation ends with a blue (bonus) gate right before the boss.
  addGate(Math.min(spaced('gate', length - 16), length - 2), true, true);

  // Hostages (see HOSTAGES): own random stream, added after everything else, so the rest of the road never changes.
  // Only when the game asks (normal operations); the daily challenge and old replays keep their road.
  if (hostages && n >= HOSTAGES.from) {
    const hRng = createRng(n * 4409 + 11 + attempt * 7177);
    if (hRng.chance(HOSTAGES.chance)) {
      const busy = [...level.barrels.map((b) => b.z), ...level.gates.map((g) => g.z), ...level.cards.map((c) => c.z), ...level.mines.map((m) => m.z)];
      for (let tries = 0; tries < 30; tries++) {
        const z = length * hRng.range(HOSTAGES.at[0], HOSTAGES.at[1]);
        if (busy.some((b) => Math.abs(b - z) < HOSTAGES.clear)) continue;
        const S = HOSTAGES.soldiers;
        const cage = { id: nextId++, x: 0, z, hp: 1, cage: true, hostage: true, reward: { kind: 'soldiers', count: Math.min(S.max, Math.round(S.base + S.perLevel * n)) } };
        level.barrels.push(cage);
        // The guards: as tough as the road's average zombie, in two rows in front of the cage.
        const road = level.zombies.filter((zb) => zb.kind !== 'dog');
        const hp = road.length ? road.reduce((s, zb) => s + zb.hp / ZOMBIES[zb.kind].hp, 0) / road.length * ZOMBIES.walker.hp : ZOMBIES.walker.hp;
        for (let k = 0; k < HOSTAGES.guards; k++) {
          const row = k < HOSTAGES.guards / 2 ? 0 : 1, col = k % (HOSTAGES.guards / 2);
          level.zombies.push({ id: nextId++, kind: 'walker', hp, x: -2.1 + col * 1.4, z: z - 1.8 - row * 1.2, guard: true, hostage: cage.id });
        }
        break;
      }
    }
  }

  // The vehicle barrel (see VEHICLE): own random stream, added last, so the rest of the road never changes.
  if (vehicles && n >= VEHICLE.from) {
    const vRng = createRng(n * 5167 + 23 + attempt * 6037);
    if (vRng.chance(VEHICLE.chance)) {
      const busy = [...level.barrels.map((b) => b.z), ...level.gates.map((g) => g.z), ...level.cards.map((c) => c.z), ...level.mines.map((m) => m.z)];
      const plainHp = level.barrels.filter((b) => b.reward.kind === 'soldiers' && !b.cage).map((b) => b.hp).sort((a, b) => a - b);
      for (let tries = 0; tries < 30; tries++) {
        const z = length * vRng.range(VEHICLE.at[0], VEHICLE.at[1]);
        if (busy.some((b) => Math.abs(b - z) < VEHICLE.clear)) continue;
        const hp = plainHp.length ? plainHp[plainHp.length >> 1] : 10;
        level.barrels.push({ id: nextId++, x: vRng.pick([-1.6, 0, 1.6]), z, hp, reward: { kind: 'vehicle' } });
        break;
      }
    }
  }

  const kinds = n >= NEW_BOSSES_FROM ? ALL_BOSS_KINDS : BOSS_KINDS;
  level.boss.kind = daily?.boss ?? kinds[Math.floor((n - 1) / 5) % kinds.length];
  // Some bosses bring zombie dogs to the fight (own random stream, so nothing else on the road changes).
  const bossDogRng = createRng(n * 1931 + 3);
  if (n >= DOG.bossFrom && bossDogRng.chance(DOG.bossChance)) {
    level.boss.dogs = bossDogRng.int(2, DOG.bossMax);
    level.boss.dogHp = ZOMBIES.dog.hp * (1 + D.zombieHpPerLevel * Math.min(n - 1, 15) + 0.05 * Math.max(0, n - 16));
  }
  if (!late) {
    level.boss.hp = Math.max(300 * n, Math.round(expDps() * (D.bossSeconds + n)));
  } else {
    // From operation 50 the boss is sized at spawn by the squad that actually reaches it (see BOSS_LATE in sim.js);
    // this is only the floor for a small squad.
    level.boss.hp = D.lateBossPerLevel * n;
  }
  if (surprises) applySurprise(level, n);
  return tune(level, tuning);
}

// A difficulty being tried on the test account (TUNING): the same road, tougher zombies (the boss and the red gates are
// handled at play time, in sim.js).
function tune(level, tuning) {
  const T = TUNING[tuning];
  if (!T) return level;
  level.tuning = tuning;
  const mul = tuningAt(T.zombieHp, level.number);
  for (const z of level.zombies) z.hp *= mul;
  return level;
}

// River stage of operation n (see BONUS): that operation's road with no rules, cards, dogs nor tank, softer hordes and a
// current; no boss (the end of the road is the finish).
export function generateBonus(n, attempt = 0, { tuning = null } = {}) {
  const level = generateLevel(n, attempt, { plain: true, tuning });
  level.bonus = true;
  level.theme = 'river';
  level.mines = [];
  level.current = { ...BONUS.current };
  level.cards = [];
  level.zombies = level.zombies.filter((z) => z.kind !== 'dog').map((z) => ({ ...z, hp: z.hp * BONUS.hordeHp }));
  level.barrels = level.barrels.filter((b) => b.reward.kind !== 'tank');
  level.gates = level.gates.map((g) => (g.value < 0 ? { ...g, value: Math.min(-1, Math.round(g.value * BONUS.redGate)) } : g));
  level.boss = { hp: 1, kind: level.boss.kind };
  return level;
}
