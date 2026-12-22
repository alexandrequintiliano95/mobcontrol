// The surprise of each of the first ten operations (SURPRISES in config.js), put on a road the generator already built:
// what is on the road changes here, what happens during the run is in runSurprise (sim.js). Same operation, same surprise.
import { createRng } from './rng.js';
import { SURPRISES, ZOMBIES, SQUAD_SPEED, ROAD_HALF } from './config.js';

const EDGE = ROAD_HALF - 0.35; // where a zombie may walk, side to side
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// Zombies march from the start: how far out one must stand to meet the squad at `z`, and the other way around.
const marchFrom = (kind, z) => z * (1 + ZOMBIES[kind].speed / SQUAD_SPEED);
const meetOf = (z) => z.z / (1 + ZOMBIES[z.kind].speed / SQUAD_SPEED);
const CROWD = ['walker', 'runner', 'shield']; // the kinds a bigger horde has more of (one special each is enough)

// What the win screen of one of these operations says: what comes next (the river stage when that is what the button
// opens) and, when something was lent that the player does not have yet, how to have it for good.
export function winLines(save, n, { river = null, onRiver = false } = {}) {
  const S = SURPRISES[n];
  // (Whoever is already ahead gets the river of 5 as well, and goes back to their own operation: no tease there.)
  if (!S || (onRiver && save.level !== n + 1)) return {};
  const has = S.dog ? save.pet?.owned : S.elite ? (save.upgrades?.rareCard ?? 0) > 0 : false;
  return { own: onRiver || !S.own || has ? null : S.own, coming: river ? 'AGORA: O RIO, COM O TRIPLO DE MOEDAS' : `NA PRÓXIMA: ${S.next}` };
}

export function applySurprise(level, n) {
  const S = SURPRISES[n];
  if (!S) return level;
  level.surprise = n;
  const rng = createRng(n * 6007 + 29);
  // Ids of what is added: far from the road's own and from the mines' (90000 on).
  let id = 80000;

  if (S.theme) level.theme = S.theme;
  if (S.steer) level.steer = S.steer;
  if (S.rises) level.boss.rises = true;
  if (S.giant) Object.assign(level.boss, { giant: true, seconds: S.giant.seconds });
  if (S.elite && level.cards.length) level.cards[0].options = rng.pick([['elite', 'reinforce'], ['reinforce', 'elite']]);

  if (S.weapon) {
    // Every weapon barrel lends it (a second one is extra ammo, instead of taking it away), and it has no other gun beside.
    level.barrels = level.barrels.filter((b, i, all) => !(b.choice && all.findIndex((o) => o.choice === b.choice) !== i));
    for (const b of level.barrels) {
      if (b.reward.kind !== 'weapon') continue;
      b.reward = { kind: 'weapon', weapon: S.weapon };
      b.lent = true;
      delete b.choice;
    }
  }

  if (S.cage) {
    // It takes the place of the soldier barrels closest to its share of the road (never the first one).
    const spots = [...new Set(level.barrels.filter((b) => b.reward.kind === 'soldiers').map((b) => b.z))].slice(1);
    const z = spots.reduce((best, v) => (Math.abs(v - S.cage.at * level.length) < Math.abs(best - S.cage.at * level.length) ? v : best), spots[0]);
    level.barrels = level.barrels.filter((b) => b.z !== z);
    level.barrels.push({ id: id++, x: 0, z, hp: 20, cage: true, reward: { kind: 'soldiers', count: S.cage.soldiers } });
  }

  // Softer soldier barrels at the start of the road.
  if (S.soft) for (const b of level.barrels) if (b.reward.kind === 'soldiers' && b.z < S.soft.to * level.length) b.hp = Math.max(1, Math.floor(b.hp * S.soft.by));

  if (S.grow) {
    const { from = 0, to = 1, by } = S.grow, kept = [], extra = [];
    for (const z of level.zombies) {
      const at = meetOf(z) / level.length;
      if (!CROWD.includes(z.kind) || at < from || at > to) { kept.push(z); continue; }
      // Fewer of them: each one stays by chance. More: each one brings company.
      if (by < 1) { if (rng.chance(by)) kept.push(z); continue; }
      kept.push(z);
      const more = by - 1;
      for (let k = Math.floor(more) + (rng.chance(more % 1) ? 1 : 0); k > 0; k--) {
        extra.push({ ...z, id: id++, x: clamp(z.x + rng.range(-1.8, 1.8), -EDGE, EDGE), z: z.z + rng.range(-1.5, 3) });
      }
    }
    level.zombies = [...kept, ...extra];
  }

  if (S.wall) {
    const W = S.wall, at = W.at * level.length;
    // The hordes that would come along with it make way.
    level.zombies = level.zombies.filter((z) => Math.abs(meetOf(z) - at) > W.clear);
    for (let r = 0; r < W.rows; r++) {
      for (let c = 0; c < W.cols; c++) {
        const x = -EDGE + (2 * EDGE * (c + (r % 2 ? 0.5 : 0))) / (W.cols - 0.5);
        level.zombies.push({ id: id++, kind: 'walker', hp: ZOMBIES.walker.hp, x: clamp(x + rng.range(-0.12, 0.12), -EDGE, EDGE), z: marchFrom('walker', at) + r * W.gap + rng.range(-0.2, 0.2), wall: true });
      }
    }
  }
  return level;
}
