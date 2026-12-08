// Squad formation. Up to 19 soldiers stand alone; past that every 10 soldiers merge into a platoon: one big figure
// that stands for 10 (soldiers are index-based: the first 10 * P belong to the P platoons, the rest stand alone).
// Platoons fill a wider lattice around the center, the lone soldiers a tight lattice around them. A big squad never
// spreads wider than FORMATION_MAX_HALF: it grows longer instead, so it can still steer to one side of the road.
import { ROAD_HALF, SOLDIER_RADIUS, FORMATION_SPACING, FORMATION_MAX_HALF, MAX_SOLDIERS, PLATOON } from './config.js';

const clampCount = (count) => Math.max(0, Math.min(MAX_SOLDIERS, Math.floor(count)));

// Platoons in a squad of `count` soldiers (there are always 10 to 19 lone soldiers once platoons exist).
export const platoonCount = (count) => Math.max(0, Math.floor((clampCount(count) - PLATOON.keepAlone) / PLATOON.size));
// Index of the platoon soldier `i` belongs to, or -1 when it stands alone.
export const platoonOf = (i, count) => (i < platoonCount(count) * PLATOON.size ? Math.floor(i / PLATOON.size) : -1);

function lattice(spacing) {
  const rowH = (spacing * Math.sqrt(3)) / 2, limit = Math.min(ROAD_HALF - SOLDIER_RADIUS, FORMATION_MAX_HALF);
  const pts = [];
  for (let j = -80; j <= 80; j++) {
    const shift = Math.abs(j) % 2 === 1 ? spacing / 2 : 0;
    for (let i = -20; i <= 20; i++) {
      const x = i * spacing + shift;
      if (Math.abs(x) <= limit + 1e-9) pts.push({ x: x === 0 ? 0 : x, z: j === 0 ? 0 : j * rowH });
    }
  }
  return pts.sort((a, b) => a.x * a.x + a.z * a.z - (b.x * b.x + b.z * b.z) || b.z - a.z || a.x - b.x).map((p) => Object.freeze(p));
}
const PLATOON_SLOTS = lattice(PLATOON.spacing);
const SINGLE_SLOTS = lattice(FORMATION_SPACING);
const MAX_ALONE = PLATOON.keepAlone + PLATOON.size - 1;

// Lone-soldier spots for a squad with `p` platoons: the closest ones that keep clear of every platoon.
const aloneSlots = [];
const aloneFor = (p) => (aloneSlots[p] ??= (() => {
  const big = PLATOON_SLOTS.slice(0, p), clear = PLATOON.radius + SOLDIER_RADIUS + 0.05;
  const free = SINGLE_SLOTS.filter((s) => big.every((b) => Math.hypot(s.x - b.x, s.z - b.z) >= clear));
  return free.slice(0, MAX_ALONE);
})());

const cache = [];
export function formationOffsets(count) {
  const n = clampCount(count);
  if (cache[n]) return cache[n];
  const p = platoonCount(n), alone = aloneFor(p), out = [];
  for (let i = 0; i < n; i++) out.push(i < p * PLATOON.size ? PLATOON_SLOTS[Math.floor(i / PLATOON.size)] : alone[i - p * PLATOON.size]);
  return (cache[n] = Object.freeze(out));
}

const HALF = [], RADIUS = [];
for (let n = 0; n <= MAX_SOLDIERS; n++) {
  const offs = formationOffsets(n), p = platoonCount(n);
  let h = 0, r = 0;
  offs.forEach((o, i) => {
    const pad = i < p * PLATOON.size ? PLATOON.radius - SOLDIER_RADIUS : 0;
    h = Math.max(h, Math.abs(o.x) + pad);
    r = Math.max(r, Math.hypot(o.x, o.z) + pad);
  });
  HALF.push(h); RADIUS.push(r);
}

export const formationHalfWidth = (count) => HALF[clampCount(count)];
export const formationRadius = (count) => RADIUS[clampCount(count)];
