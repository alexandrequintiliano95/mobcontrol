// Bot that plays the game like a careful player: used by the balance tests and the ?demo mode.
// It shoots gates up and walks through them as people do (red ones too, when there is time to turn them positive;
// learned from the owner's recorded runs), aims at barrels it can break, swerves around the others, avoids red gates
// it cannot turn, shoots bombers
// early and steps aside from close ones, shoots the dog and keeps off its puddles, picks the card that fits the moment and backs off from the boss's fists.
import { buffLeft } from './sim.js';
import { ROAD_HALF, BARREL_RADIUS, SOLDIER_RADIUS, SQUAD_SPEED, BULLET_RANGE, WEAPONS, weaponDps, ZOMBIES, BOSS, CARDS, GATE_MAX, GATE_PER_DAMAGE, GATE_FULL_SQUAD, ITEMS, TUNING, tuningAt, gateTopOf } from './config.js';
import { formationHalfWidth, formationRadius } from './formation.js';

const clamp = (v) => Math.max(-ROAD_HALF, Math.min(ROAD_HALF, v));
const onSide = (gate, x) => (gate.side === 1 ? x >= 0 : x < 0);

// Shooting gates, as a person does (the owner's recorded runs: every red gate shot up to +30 and walked through): what a
// gate will be worth when the squad gets there if it lines up with it from now on. Each shot raises a gate by its gate
// damage, scaled down past GATE_FULL_SQUAD soldiers, so a lined-up squad adds about min(n, 6) x damage x rate x boost a
// second while the gate is in range (`hitShare` of the shots land).
const GATE_AIM = { hitShare: 0.9, minValue: 1, keepValue: -4, lookAhead: 10 };
// The gate it has started on (per game, outside the simulation's state): it keeps at it unless it is clearly lost,
// instead of flipping between the gate and a barrel and wasting the shots (the owner lines up early and stays).
const committed = new WeakMap();
export function gateAtArrival(game, g) {
  const { squad } = game;
  const w = WEAPONS[squad.weapon];
  const n = game.soldiers.length;
  // Fúria and Elite: more shots while they last (for a gate whose shot value was already set, that is all that counts).
  const quick = (id) => (buffLeft(game, id) > 0 ? CARDS[id].rate : 1);
  const perSecond = Math.min(n, GATE_FULL_SQUAD) * w.damage * w.rate * (w.gateBoost ?? 1) * GATE_PER_DAMAGE * GATE_AIM.hitShare * quick('fury') * quick('elite');
  const range = w.range ?? BULLET_RANGE;
  const shootFor = Math.max(0, Math.min(g.z - squad.z, range) - 1) / SQUAD_SPEED;
  // A tuning may cap the gates that started red (TUNING.redGateCap).
  const T = TUNING[game.level.tuning];
  const top = gateTopOf(game.level.tuning, game.level.number, g);
  // Under a tuning, a red gate reaches its top only with every shot landing over the whole time it is in reach
  // (fullFireRate in the sim): the pilot, landing `hitShare` of them, gets that share of what is missing.
  if (T && g.start < 0) {
    if (g.rate != null) return Math.min(top, Math.max(g.value, g.value + perSecond * g.rate * shootFor));
    // (Never more than its shots add up to: a lone soldier with a rifle does not turn a -13.)
    const reach = range / SQUAD_SPEED;
    return Math.min(top, g.value + Math.min(perSecond * shootFor, GATE_AIM.hitShare * (top - g.value) * Math.min(1, shootFor / reach)));
  }
  return Math.min(top, Math.max(g.value, g.value + perSecond * shootFor));
}
const gateTop = (game, g) => gateTopOf(game.level.tuning, game.level.number, g);
const worthPumping = (game, g) => g.value < gateTop(game, g) - 0.5 && gateAtArrival(game, g) >= (committed.get(game) === g.id ? GATE_AIM.keepValue : GATE_AIM.minValue);

export function autopilot(game) {
  const { squad } = game;
  // A red gate it cannot shoot positive in time is one to keep away from.
  const red = game.gates
    .filter((g) => !g.passed && Math.round(g.value) < 0 && g.z > squad.z && g.z <= squad.z + 16 && !worthPumping(game, g))
    .sort((a, b) => a.z - b.z)[0];
  const wanted = clamp(choose(game, red));
  const n = game.soldiers.length;
  const w = WEAPONS[squad.weapon];
  const dps = n * weaponDps(w);
  const halfW = formationHalfWidth(n);
  const limit = Math.max(0, ROAD_HALF - halfW - SOLDIER_RADIUS);
  const blockers = game.barrels.filter(
    (b) => b.alive && b.z > squad.z - formationRadius(n) - 1 && b.z <= squad.z + 14 && b.hp > dps * Math.max(0, Math.min(b.z - squad.z, w.range ?? Infinity) / SQUAD_SPEED) * 0.95,
  );
  // On the wide road a long sideways move takes time: never cut across a barrel that is about to be reached.
  const reach = BARREL_RADIUS + halfW + SOLDIER_RADIUS + 0.15;
  const crosses = (x) => blockers.some((b) => b.z - squad.z < 6 && (x - b.x) * (squad.x - b.x) < 0);
  // Radioactive puddles just ahead: keep the whole squad clear of them when there is room.
  const puddles = (game.puddles ?? []).filter((p) => p.alive && p.z > squad.z - 1 && p.z - squad.z < formationRadius(n) + 7);
  const dry = (x) => puddles.every((p) => Math.abs(x - p.x) >= halfW + p.r + SOLDIER_RADIUS + 0.1);
  const clear = (x) =>
    !(red && onSide(red, x)) && !crosses(x) && blockers.every((b) => Math.abs(x - b.x) >= reach);
  const safe = (x) => clear(x) && dry(x);
  // Closest safe lateral position to where we want to be (never on a red gate, never into a barrel we cannot break).
  const candidates = [];
  for (let x = -limit; x <= limit + 1e-9; x += 0.1) candidates.push(x);
  candidates.sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted));
  const pick = candidates.find(safe) ?? candidates.find(clear);
  // River stage: the current moves the squad by `drift`, so aim that much the other way.
  return { targetX: clamp(pick ?? wanted) - (game.drift ?? 0), targetDz: bossStep(game) };
}

// Boss fight, as the owner fights it (his recorded runs): step all the way back as soon as it shows up and keep shooting
// from there, so it takes longer to reach the squad (he backed off 64% of the fight and kept it about 11 away; the old
// bot held its ground and only stepped back when the fists were 2.5 away). Short-range guns still walk in to reach it.
function bossStep(game) {
  const { squad, boss } = game;
  if (game.phase !== 'boss' || !boss.alive) return 0;
  const end = game.level.length;
  const gap = boss.z - BOSS.radius - (squad.z + formationRadius(game.soldiers.length));
  const range = WEAPONS[squad.weapon].range ?? BULLET_RANGE;
  if (gap > range - 3) return Math.min(BOSS.advance, squad.z - end + 2);
  return -BOSS.retreat;
}

// Items, used as the owner uses them (his recorded runs): Velocidade near the end of the road (81-95%), so the card
// still runs at the boss; the air strike and the grenades (one after another) on the boss; the medkit late in the fight,
// to bring the losses back. Returns the item to use now, or null; whoever drives the game calls useItem with it.
const lastThrow = new WeakMap();
export function autopilotItem(game) {
  const left = game.itemsLeft ?? {}, { squad, boss } = game;
  // The truck (vehicle barrel): into the thickest horde.
  if (game.phase === 'run' && game.vehicles > 0 && !(game.truckUntil > game.time)
    && game.zombies.filter((z) => z.alive && z.z > squad.z && z.z - squad.z < 20).length >= 10) return 'truck';
  if (game.phase === 'run') return left.speed > 0 && squad.z / game.level.length >= 0.85 && !(game.sprintUntil > game.time) ? 'speed' : null;
  if (game.phase !== 'boss' || !boss.alive || !boss.active) return null;
  if (left.airstrike > 0) return 'airstrike';
  if (left.grenade > 0 && boss.z - squad.z <= ITEMS.grenade.bossReach && game.time - (lastThrow.get(game) ?? -1) >= 0.3) { lastThrow.set(game, game.time); return 'grenade'; }
  if (left.medkit > 0 && game.casualties >= 10 && boss.hp / boss.maxHp <= 0.15) return 'medkit';
  return null;
}

// Shoot these first: bombers while they are far, and the dog before it pees all over the road.
const priority = (z) => (ZOMBIES[z.kind].blast ? 8 : z.kind === 'dog' ? 12 : 0);

// Cards as the owner picks them (his recorded runs, 145 picks, Operations 16 to 142): almost always this order, wherever
// on the road: Elite, then Fury (taken every time it showed up without the Elite), Dano extra, Reforços, Escudo,
// Bombardeio and Perfurante (never taken). The old bot weighed each card by the moment and took the shield a lot.
// Caça-chefão and Demolidor replaced Escudo and Perfurante (2026-12-22): the boss card right after the damage ones,
// the barrel and gate one after Reforços.
export const CARD_ORDER = ['elite', 'fury', 'fire', 'hunter', 'reinforce', 'demolish', 'airstrike'];
export const pickCard = (options) => [...options].sort((a, b) => CARD_ORDER.indexOf(a) - CARD_ORDER.indexOf(b))[0];

// How much a card is worth right now, in soldiers (roughly). (No longer used to pick; kept for reference.)
function cardValue(game, id) {
  const { squad } = game;
  const n = game.soldiers.length, spec = CARDS[id];
  const ahead = (d) => game.zombies.filter((z) => z.alive && z.z > squad.z && z.z <= squad.z + d);
  const threat = (list) => list.reduce((s, z) => s + Math.max(1, ZOMBIES[z.kind].kills) + (ZOMBIES[z.kind].blast ? 3 : 0), 0);
  // How far the road runs while a timed bonus lasts, and whether the boss fight falls inside it.
  const reach = (spec.seconds ?? 0) * SQUAD_SPEED;
  const bossSoon = game.level.length - squad.z < reach + 10;
  switch (id) {
    case 'reinforce':
    case 'elite': return Math.max(spec.min, Math.round(n * spec.share));
    case 'airstrike': return threat(ahead(spec.range)) * 0.6;
    case 'hunter': return n * 0.3;
    case 'fire': return n * 0.08 + threat(ahead(reach)) * 0.2 + (bossSoon ? n * 0.25 : 0);
    case 'fury': return n * 0.08 + threat(ahead(reach)) * 0.2 + (bossSoon ? n * 0.25 : 0);
    case 'demolish': return n * 0.05;
    default: return 0;
  }
}

function choose(game, red) {
  const { squad } = game;
  const n = game.soldiers.length;
  const w = WEAPONS[squad.weapon];
  const dps = n * weaponDps(w);
  const edge = ROAD_HALF - 0.5;
  const ahead = (z, max) => z > squad.z && z <= squad.z + max;

  const canKill = (b) => b.hp <= dps * (Math.min(b.z - squad.z, w.range ?? Infinity) / SQUAD_SPEED) * 0.95;
  const halfW = formationHalfWidth(n);

  // 2. Swerve around barrels we cannot destroy in time.
  const danger = game.barrels.find((b) => b.alive && ahead(b.z, 8) && Math.abs(b.x - squad.x) < BARREL_RADIUS + halfW + SOLDIER_RADIUS && !canKill(b));
  if (danger) {
    const goRight = ROAD_HALF - danger.x > danger.x + ROAD_HALF;
    return clamp(danger.x + (goRight ? 2.5 : -2.5) + (goRight ? halfW : -halfW));
  }

  // 2a. A bomber about to reach the squad: step out of its way (shooting it now would blow up next to us).
  const bomber = game.zombies.find((z) => z.alive && z.active && ZOMBIES[z.kind].blast && z.z > squad.z - 1 && z.z - squad.z < formationRadius(n) + 4
    && Math.abs(z.x - squad.x) < halfW + ZOMBIES[z.kind].blast + 0.6);
  if (bomber) return clamp(bomber.x + (bomber.x > squad.x || (bomber.x === squad.x && squad.x < 0) ? -1 : 1) * (halfW + ZOMBIES[bomber.kind].blast + 1.2));

  // 2b. Run through the card it likes best (the owner's own order, below).
  const card = game.cards?.find((c) => !c.passed && ahead(c.z, 10));
  if (card) {
    const best = pickCard(card.options);
    const k = card.options.length, lane = card.options.indexOf(best);
    return clamp(-ROAD_HALF + (lane + 0.5) * (2 * ROAD_HALF) / k);
  }

  // 2c. A gate in range that shooting turns (or keeps) positive: line up with it, shoot it up and walk through.
  const range = WEAPONS[squad.weapon]?.range ?? BULLET_RANGE;
  // (A gate already at its top counts too: it walks through it rather than leaving it for a barrel.)
  const pump = game.gates.filter((g) => !g.passed && ahead(g.z, range + GATE_AIM.lookAhead) && (worthPumping(game, g) || Math.round(g.value) > 0)).sort((a, b) => a.z - b.z)[0];
  committed.set(game, pump ? pump.id : null);
  if (pump) return clamp(pump.side * ROAD_HALF * 0.5);

  // 3. Aim at the nearest barrel we can break.
  const target = game.barrels
    .filter((b) => b.alive && b.z > squad.z + 2 && b.z <= squad.z + (WEAPONS[squad.weapon]?.range ?? BULLET_RANGE) && canKill(b) && !(red && onSide(red, b.x)) && !isShotgunPick(game, b))
    .sort((a, b) => a.z - b.z)[0];
  if (target) return clamp(target.x);

  // 4. Take blue gates.
  const blue = game.gates.find((g) => !g.passed && Math.round(g.value) > 0 && ahead(g.z, 16));
  if (blue) return clamp(blue.side * edge);

  // 5. Shoot the boss, lined up with it (stepping sideways only costs hits: it follows anyway); a dog it let
  // loose comes first, before it pees all over the place.
  if (game.phase === 'boss' && game.boss.alive) {
    const dog = game.zombies.find((z) => z.alive && z.active && z.kind === 'dog' && z.z > squad.z);
    return clamp(dog ? dog.x : game.boss.x);
  }
  // 6. Shoot zombies; bombers first while they are still far enough to blow up harmlessly.
  const zombie = game.zombies.filter((z) => z.alive && z.active && z.z > squad.z)
    .sort((a, b) => a.z - priority(a) - (b.z - priority(b)))[0];
  return zombie ? clamp(zombie.x) : 0;
}

// When the shotgun or the sniper is offered beside another weapon, the bot always takes the other one.
function isShotgunPick(game, b) {
  return b.reward.kind === 'weapon' && (b.reward.weapon === 'shotgun' || b.reward.weapon === 'sniper') && game.barrels.some((o) => o !== b && o.alive && o.z === b.z && o.reward.kind === 'weapon');
}
