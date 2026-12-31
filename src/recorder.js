// Run recorder (for the owner's test account, see RECORD in config.js): the simulation is deterministic (fixed 1/60 s
// steps, dice seeded by the level), so the level, the loadout and where the finger was at every step are enough to
// replay a whole run exactly (tools/replay.mjs), and to compare it with the autopilot on the same road.
import { createGame, stepGame, useItem, addSoldiers } from './sim.js';
import { generateLevel, generateBonus } from './level.js';

export const RECORD_VERSION = 1;
const STEP = 1 / 60;

// `meta`: { kind: 'normal' | 'bonus' | 'daily', op, attempt, daily?, surprises?, options (createGame's), adds: soldiers added after
// createGame, in order (each addSoldiers call; [] for none) }.
export function startRecord(meta) {
  return { v: RECORD_VERSION, meta: JSON.parse(JSON.stringify(meta)), inputs: [], items: [], steps: 0, last: null };
}
// One simulation step's input: kept only when the finger moved (as [step, targetX, targetDz]).
export function recordStep(rec, input) {
  const x = input.targetX ?? 0, dz = input.targetDz ?? 0;
  if (!rec.last || rec.last[0] !== x || rec.last[1] !== dz) { rec.inputs.push([rec.steps, x, dz]); rec.last = [x, dz]; }
  rec.steps += 1;
}
// An item used before the next step.
export function recordItem(rec, id) { rec.items.push([rec.steps, id]); }
// What is stored: the record and how the run ended.
export function finishRecord(rec, game) {
  return {
    v: rec.v, meta: rec.meta, inputs: rec.inputs, items: rec.items, steps: rec.steps,
    result: { phase: game.phase, soldiers: game.soldiers.length, time: Math.round(game.time * 100) / 100, kills: game.kills,
      bossLeft: game.boss.maxHp ? Math.round(1000 * Math.max(0, game.boss.hp) / game.boss.maxHp) / 1000 : null },
  };
}

export function levelOf(meta) {
  if (meta.kind === 'bonus') return generateBonus(meta.op, meta.attempt, { tuning: meta.tuning ?? null });
  if (meta.kind === 'daily') return generateLevel(meta.op, meta.attempt, { daily: meta.daily ?? null });
  return generateLevel(meta.op, meta.attempt, { tuning: meta.tuning ?? null, surprises: !!meta.surprises, waves: !!meta.waves, hostages: !!meta.hostages, vehicles: !!meta.vehicles });
}

// Plays a record again; `onStep(game, step, input)` runs after every step (for timelines and comparisons).
export function replayRecord(rec, onStep = null) {
  const { meta } = rec;
  const game = createGame(levelOf(meta), meta.options ?? {});
  for (const n of meta.adds ?? []) if (n > 0) addSoldiers(game, n);
  let k = 0, it = 0, input = { targetX: 0, targetDz: 0 };
  for (let s = 0; s < rec.steps; s++) {
    while (it < rec.items.length && rec.items[it][0] === s) { useItem(game, rec.items[it][1]); it++; }
    while (k < rec.inputs.length && rec.inputs[k][0] === s) { input = { targetX: rec.inputs[k][1], targetDz: rec.inputs[k][2] }; k++; }
    stepGame(game, STEP, input);
    onStep?.(game, s, input);
    game.events.length = 0;
  }
  // An item used after the last step (a grenade that ended the boss fight) still counts.
  while (it < rec.items.length) { useItem(game, rec.items[it][1]); it++; }
  return game;
}
