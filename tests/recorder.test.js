import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, stepGame, useItem } from '../src/sim.js';
import { generateLevel } from '../src/level.js';
import { autopilot } from '../src/autopilot.js';
import { startRecord, recordStep, recordItem, finishRecord, replayRecord } from '../src/recorder.js';

test('a recorded run replays exactly: same level, same finger, same items, same result', () => {
  const meta = { kind: 'normal', op: 37, attempt: 4242, options: { items: { grenade: 1 }, pet: 'attack', petSeed: 4242 }, adds: [] };
  const game = createGame(generateLevel(meta.op, meta.attempt), meta.options);
  const rec = startRecord(meta);
  let used = false;
  for (let i = 0; i < 60 * 240 && game.phase !== 'won' && game.phase !== 'lost'; i++) {
    if (!used && i === 600 && useItem(game, 'grenade')) { recordItem(rec, 'grenade'); used = true; }
    const a = autopilot(game);
    const input = { targetX: a.targetX, targetDz: a.targetDz ?? 0 };
    recordStep(rec, input);
    stepGame(game, 1 / 60, input);
    game.events.length = 0;
  }
  const saved = JSON.parse(JSON.stringify(finishRecord(rec, game)));
  assert.ok(saved.inputs.length < saved.steps, 'only the changes of the finger are kept');
  const again = replayRecord(saved);
  assert.equal(again.phase, game.phase);
  assert.equal(again.soldiers.length, game.soldiers.length);
  assert.equal(again.time, game.time);
  assert.equal(again.kills, game.kills);
  assert.deepEqual(saved.result, { phase: game.phase, soldiers: game.soldiers.length, time: Math.round(game.time * 100) / 100, kills: game.kills, bossLeft: game.boss.maxHp ? Math.round(1000 * Math.max(0, game.boss.hp) / game.boss.maxHp) / 1000 : null });
});
