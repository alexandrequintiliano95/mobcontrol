// Low-poly models built from primitives, with per-vertex colors (no model files).
// Convention: feet at y = 0, models face -z (the direction the squad runs in world space).
import {
  BufferGeometry, Float32BufferAttribute, Matrix4, Euler, Quaternion, Vector3, Color,
  BoxGeometry, SphereGeometry, CylinderGeometry, IcosahedronGeometry, ConeGeometry, TorusGeometry,
} from 'three';
import { BARREL_RADIUS, ROAD_HALF } from '../config.js';

const tmpColor = new Color();

export function mergeColored(parts) {
  const positions = [], normals = [], colors = [];
  for (const { geometry, color, matrix } of parts) {
    const g = (geometry.index ? geometry.toNonIndexed() : geometry.clone());
    if (!g.attributes.normal) g.computeVertexNormals();
    if (matrix) g.applyMatrix4(matrix);
    tmpColor.setHex(color);
    const pos = g.attributes.position, nor = g.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      normals.push(nor.getX(i), nor.getY(i), nor.getZ(i));
      colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
    }
  }
  const out = new BufferGeometry();
  out.setAttribute('position', new Float32BufferAttribute(positions, 3));
  out.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  out.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return out;
}

// A part placed at (x, y, z) with optional rotation and scale.
function part(geometry, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
  const m = new Matrix4().compose(
    new Vector3(x, y, z),
    new Quaternion().setFromEuler(new Euler(rx, ry, rz)),
    new Vector3(s, s, s),
  );
  return { geometry, color, matrix: m };
}

const box = (w, h, d) => new BoxGeometry(w, h, d);
const ball = (r, w = 8, h = 6) => new SphereGeometry(r, w, h);
const halfBall = (r) => new SphereGeometry(r, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2);
const tube = (rt, rb, h, seg = 10) => new CylinderGeometry(rt, rb, h, seg);

const SOLDIER = { uniform: 0x2f6fde, pants: 0x23407a, helmet: 0x1d3f7a, skin: 0xf1c27d, gun: 0x333333, boots: 0x1b1b1f, pack: 0x274f9e };
const ZOMBIE = { skin: 0x7fbf4d, shirt: 0x6b5a48, pants: 0x3b3f58, eye: 0xff3b30, shoes: 0x2c2c2c };

export function legGeometry(pants = SOLDIER.pants, boots = SOLDIER.boots) {
  pants ??= SOLDIER.pants;
  // Pivot at the hip: the leg hangs from y = 0 down to y = -0.36.
  return mergeColored([part(box(0.13, 0.3, 0.14), pants, 0, -0.15, 0), part(box(0.14, 0.07, 0.18), boots, 0, -0.33, -0.02)]);
}

// `look`: uniform colors of the squad (see SKINS in config.js); the defaults are the blue uniform.
export function soldierGeometry({ legs = true, look = null } = {}) {
  const c = look ? { ...SOLDIER, ...look } : SOLDIER;
  const parts = [
    part(box(0.36, 0.34, 0.24), c.uniform, 0, 0.53, 0),
    part(box(0.38, 0.06, 0.26), c.pants, 0, 0.38, 0),
    part(box(0.26, 0.26, 0.1), c.pack, 0, 0.55, 0.16),
    part(ball(0.15), c.skin, 0, 0.84, 0),
    part(halfBall(0.18), c.helmet, 0, 0.87, 0),
    part(box(0.38, 0.03, 0.4), c.helmet, 0, 0.87, -0.02),
    part(box(0.1, 0.28, 0.1), c.uniform, -0.23, 0.55, -0.06, -0.6),
    part(box(0.1, 0.28, 0.1), c.uniform, 0.23, 0.55, -0.06, -0.6),
    part(box(0.07, 0.08, 0.5), c.gun, 0.12, 0.6, -0.28),
    part(box(0.05, 0.12, 0.06), c.gun, 0.12, 0.53, -0.2),
    // Tactical vest, belt, pouches, goggles and hands.
    part(box(0.38, 0.22, 0.27), 0x3a4a5e, 0, 0.56, 0),
    part(box(0.1, 0.08, 0.05), 0x2b3645, -0.1, 0.5, -0.14),
    part(box(0.1, 0.08, 0.05), 0x2b3645, 0.1, 0.5, -0.14),
    part(box(0.39, 0.05, 0.27), 0x5a4630, 0, 0.42, 0),
    part(box(0.05, 0.03, 0.02), 0xf2b705, 0, 0.42, -0.14),
    part(box(0.26, 0.06, 0.05), 0x1b1d2a, 0, 0.89, -0.15),
    part(box(0.09, 0.05, 0.03), 0x7cc4ff, -0.06, 0.89, -0.17),
    part(box(0.09, 0.05, 0.03), 0x7cc4ff, 0.06, 0.89, -0.17),
    part(ball(0.05, 6, 4), c.skin, -0.2, 0.6, -0.24),
    part(ball(0.05, 6, 4), c.skin, 0.2, 0.6, -0.24),
  ];
  if (legs) {
    parts.push(part(box(0.13, 0.3, 0.14), c.pants, -0.09, 0.21, 0), part(box(0.13, 0.3, 0.14), c.pants, 0.09, 0.21, 0));
    parts.push(part(box(0.14, 0.07, 0.18), c.boots, -0.09, 0.035, -0.02), part(box(0.14, 0.07, 0.18), c.boots, 0.09, 0.035, -0.02));
  }
  return mergeColored(parts);
}

export function zombieGeometry({ legs = true, skin = ZOMBIE.skin, shirt = ZOMBIE.shirt } = {}) {
  const c = ZOMBIE;
  const parts = [
    part(box(0.38, 0.38, 0.24), shirt, 0, 0.56, 0, 0.12),
    part(box(0.2, 0.1, 0.25), skin, 0.06, 0.42, -0.01),
    part(ball(0.16, 7, 5), skin, 0.02, 0.9, -0.05),
    part(box(0.06, 0.04, 0.03), c.eye, -0.05, 0.93, -0.19),
    part(box(0.06, 0.04, 0.03), c.eye, 0.08, 0.92, -0.19),
    part(box(0.1, 0.1, 0.46), skin, -0.22, 0.7, -0.2, 0.15),
    part(box(0.1, 0.1, 0.42), skin, 0.22, 0.66, -0.18, 0.3),
    // Torn shirt, ribs, hair tufts, open mouth and claws.
    part(box(0.14, 0.14, 0.02), skin, -0.08, 0.62, -0.13, 0.12),
    part(box(0.12, 0.02, 0.02), 0xd9d2c5, -0.08, 0.66, -0.14, 0.12),
    part(box(0.12, 0.02, 0.02), 0xd9d2c5, -0.08, 0.61, -0.14, 0.12),
    part(box(0.1, 0.06, 0.03), 0x7a2020, 0.02, 0.84, -0.2),
    part(box(0.06, 0.08, 0.06), 0x3b2a1a, -0.06, 1.05, 0, 0.3),
    part(box(0.06, 0.06, 0.06), 0x3b2a1a, 0.07, 1.04, 0.03, -0.2),
    part(box(0.12, 0.05, 0.08), skin, -0.22, 0.75, -0.44, 0.15),
    part(box(0.12, 0.05, 0.08), skin, 0.22, 0.73, -0.4, 0.3),
    part(box(0.4, 0.08, 0.26), 0x4e4033, 0, 0.38, 0),
  ];
  if (legs) {
    parts.push(part(box(0.14, 0.34, 0.15), c.pants, -0.1, 0.2, 0), part(box(0.14, 0.34, 0.15), c.pants, 0.1, 0.2, 0.03));
    parts.push(part(box(0.15, 0.06, 0.2), c.shoes, -0.1, 0.03, -0.02), part(box(0.15, 0.06, 0.2), c.shoes, 0.1, 0.03, 0.01));
  }
  return mergeColored(parts);
}

// Zombie dog: a scrawny, rotting hound facing -z, with red eyes, bare ribs and a glowing radioactive collar.
export function dogGeometry() {
  // Brighter than the zombies (toxic green with glowing spots), so it stands out on the road.
  const fur = 0x8fd14f, dark = 0x3f6a1c, bone = 0xf2eee5, eye = 0xff2020, glow = 0xeaff3b;
  return mergeColored([
    part(box(0.34, 0.3, 0.8), fur, 0, 0.48, 0),
    part(box(0.36, 0.1, 0.5), dark, 0, 0.62, 0.05),
    part(box(0.02, 0.04, 0.34), bone, 0.18, 0.46, 0.02),
    part(box(0.02, 0.04, 0.34), bone, 0.18, 0.4, 0.02),
    part(box(0.02, 0.04, 0.34), bone, -0.18, 0.43, 0.02),
    part(box(0.28, 0.26, 0.3), fur, 0, 0.66, -0.48),
    part(box(0.18, 0.14, 0.2), dark, 0, 0.6, -0.68),
    part(box(0.16, 0.04, 0.16), 0x7a2020, 0, 0.53, -0.68),
    part(box(0.05, 0.04, 0.03), eye, -0.08, 0.72, -0.64),
    part(box(0.05, 0.04, 0.03), eye, 0.08, 0.72, -0.64),
    part(box(0.07, 0.16, 0.05), dark, -0.1, 0.85, -0.42, 0, 0, 0.3),
    part(box(0.07, 0.16, 0.05), dark, 0.1, 0.85, -0.42, 0, 0, -0.3),
    part(box(0.34, 0.1, 0.1), glow, 0, 0.58, -0.32),
    part(box(0.12, 0.02, 0.14), glow, 0.08, 0.64, 0.1),
    part(box(0.1, 0.02, 0.1), glow, -0.08, 0.64, -0.12),
    part(box(0.08, 0.02, 0.08), glow, 0.02, 0.64, 0.3),
    part(box(0.06, 0.06, 0.3), fur, 0, 0.66, 0.5, -0.7),
    part(box(0.09, 0.34, 0.09), dark, -0.12, 0.17, -0.28),
    part(box(0.09, 0.34, 0.09), dark, 0.12, 0.17, -0.28),
    part(box(0.09, 0.34, 0.09), dark, -0.12, 0.17, 0.3),
    part(box(0.09, 0.34, 0.09), dark, 0.12, 0.17, 0.3),
  ]);
}

export function zombieLegGeometry() {
  return legGeometry(ZOMBIE.pants, ZOMBIE.shoes);
}

export function barrelGeometry() {
  const R = BARREL_RADIUS;
  return mergeColored([
    part(tube(R - 0.01, R - 0.01, 1.25, 14), 0xf2b705, 0, 0.625, 0),
    part(tube(R, R, 0.12, 14), 0x222222, 0, 0.3, 0),
    part(tube(R, R, 0.12, 14), 0x222222, 0, 0.95, 0),
    part(tube(R - 0.08, R - 0.08, 0.04, 14), 0xd49b00, 0, 1.27, 0),
  ]);
}

export function gateFrameGeometry(width = ROAD_HALF) {
  const post = 0xe8e8e8, h = 1.9;
  return mergeColored([
    part(box(0.16, h, 0.16), post, -width / 2, h / 2, 0),
    part(box(0.16, h, 0.16), post, width / 2, h / 2, 0),
    part(box(width + 0.16, 0.16, 0.16), post, 0, h, 0),
    part(box(0.3, 0.08, 0.3), 0x777777, -width / 2, 0.04, 0),
    part(box(0.3, 0.08, 0.3), 0x777777, width / 2, 0.04, 0),
  ]);
}

export function bossGeometry({ arms = true, eyes = true } = {}) {
  const skin = 0x6aa84f, armor = 0x5b3d7a, spike = 0xd9d2c5;
  return mergeColored([
    part(box(0.18, 0.36, 0.2), 0x2e2a3a, -0.13, 0.18, 0),
    part(box(0.18, 0.36, 0.2), 0x2e2a3a, 0.13, 0.18, 0),
    part(box(0.6, 0.5, 0.36), armor, 0, 0.62, 0, 0.1),
    part(box(0.66, 0.12, 0.4), 0x3c2752, 0, 0.4, 0),
    part(ball(0.2, 8, 6), skin, 0, 1.0, -0.06),
    ...(eyes ? [part(box(0.07, 0.05, 0.03), 0xff2020, -0.07, 1.03, -0.24), part(box(0.07, 0.05, 0.03), 0xff2020, 0.07, 1.03, -0.24)] : []),
    ...(arms ? [part(box(0.18, 0.42, 0.18), skin, -0.4, 0.6, -0.12, 0.5), part(box(0.18, 0.42, 0.18), skin, 0.4, 0.6, -0.12, 0.5)] : []),
    part(new ConeGeometry(0.06, 0.2, 5), spike, -0.2, 0.92, 0.05),
    part(new ConeGeometry(0.06, 0.2, 5), spike, 0.2, 0.92, 0.05),
    part(new ConeGeometry(0.05, 0.16, 5), spike, 0, 1.22, 0),
  ]);
}

export function weaponGeometry(id) {
  const dark = 0x2b2b2b, metal = 0x6d7178, wood = 0x8a5a2b, olive = 0x556b2f;
  switch (id) {
    case 'smg':
      return mergeColored([part(box(0.12, 0.14, 0.5), dark), part(box(0.06, 0.22, 0.08), metal, 0, -0.15, -0.05), part(box(0.05, 0.05, 0.25), metal, 0, 0.02, -0.35)]);
    case 'sniper':
      return mergeColored([part(box(0.08, 0.1, 0.7), wood), part(box(0.04, 0.04, 0.5), metal, 0, 0.02, -0.55), part(tube(0.04, 0.04, 0.25, 8), dark, 0, 0.1, -0.05, Math.PI / 2)]);
    case 'bazooka':
      return mergeColored([part(tube(0.1, 0.1, 0.9, 10), olive, 0, 0, 0, Math.PI / 2), part(tube(0.13, 0.1, 0.12, 10), dark, 0, 0, -0.48, Math.PI / 2), part(box(0.06, 0.16, 0.06), dark, 0, -0.14, 0.05)]);
    case 'ak47':
      return mergeColored([part(box(0.08, 0.1, 0.55), dark), part(box(0.08, 0.1, 0.25), wood, 0, -0.02, 0.35), part(box(0.06, 0.2, 0.08), 0xb5651d, 0, -0.14, -0.08, 0.3), part(box(0.05, 0.05, 0.2), metal, 0, 0.02, -0.35)]);
    case 'minigun':
      return mergeColored([
        ...[[-0.05, 0.05], [0.05, 0.05], [-0.05, -0.05], [0.05, -0.05]].map(([x, y]) => part(tube(0.03, 0.03, 0.8, 6), metal, x, y, -0.2, Math.PI / 2)),
        part(box(0.22, 0.22, 0.3), dark, 0, 0, 0.25), part(box(0.18, 0.06, 0.18), 0xd49b00, 0, -0.15, 0.25),
      ]);
    case 'shotgun':
      return mergeColored([
        part(tube(0.045, 0.045, 0.6, 8), metal, -0.045, 0.03, -0.2, Math.PI / 2), part(tube(0.045, 0.045, 0.6, 8), metal, 0.045, 0.03, -0.2, Math.PI / 2),
        part(box(0.16, 0.12, 0.2), dark, 0, 0, 0.15), part(box(0.1, 0.14, 0.32), wood, 0, -0.04, 0.4, 0.2), part(box(0.12, 0.07, 0.22), wood, 0, -0.05, -0.15),
      ]);
    case 'tank':
      return mergeColored([
        part(box(0.8, 0.25, 1.0), olive, 0, 0, 0), part(box(0.9, 0.15, 1.05), dark, 0, -0.17, 0),
        part(box(0.5, 0.2, 0.5), olive, 0, 0.22, 0.05), part(tube(0.05, 0.05, 0.7, 8), dark, 0, 0.24, -0.45, Math.PI / 2),
      ]);
    default:
      return mergeColored([part(box(0.08, 0.1, 0.6), dark), part(box(0.06, 0.14, 0.06), wood, 0, -0.1, 0.12)]);
  }
}

// Bazooka rocket in flight: olive body, dark warhead at the front (-z), fins and an exhaust flame at the back.
export function rocketGeometry() {
  const olive = 0x5f6f32, dark = 0x2b2b2b, flame = 0xffb02e;
  return mergeColored([
    part(tube(0.07, 0.07, 0.42, 8), olive, 0, 0, 0, Math.PI / 2),
    part(new ConeGeometry(0.08, 0.2, 8), dark, 0, 0, -0.31, -Math.PI / 2),
    part(box(0.02, 0.26, 0.12), dark, 0, 0, 0.17), part(box(0.26, 0.02, 0.12), dark, 0, 0, 0.17),
    part(new ConeGeometry(0.07, 0.26, 7), flame, 0, 0, 0.36, Math.PI / 2),
  ]);
}

export function rockGeometry() {
  return mergeColored([part(new IcosahedronGeometry(0.6, 0), 0x9c7b5b, 0, 0.25, 0, 0, 0, 0, 1)]).scale(1, 0.6, 1);
}

export function cactusGeometry() {
  const g = 0x4f8a3c;
  return mergeColored([
    part(tube(0.16, 0.18, 1.6, 7), g, 0, 0.8, 0),
    part(tube(0.1, 0.1, 0.5, 6), g, -0.32, 0.9, 0, 0, 0, Math.PI / 2),
    part(tube(0.1, 0.1, 0.5, 6), g, -0.5, 1.15, 0),
    part(tube(0.09, 0.09, 0.4, 6), g, 0.28, 1.1, 0, 0, 0, Math.PI / 2),
    part(tube(0.09, 0.09, 0.35, 6), g, 0.44, 1.3, 0),
  ]);
}

export function wreckGeometry() {
  const rust = 0x8b4a2b, glass = 0x2d3a40, tire = 0x1d1d1d;
  return mergeColored([
    part(box(1.6, 0.5, 3.2), rust, 0, 0.45, 0, 0, 0, 0.06),
    part(box(1.4, 0.45, 1.6), rust, 0, 0.9, 0.2, 0, 0, 0.06),
    part(box(1.3, 0.3, 1.5), glass, 0, 0.92, 0.2, 0, 0, 0.06),
    part(tube(0.3, 0.3, 0.2, 8), tire, -0.8, 0.3, -1, 0, 0, Math.PI / 2),
    part(tube(0.3, 0.3, 0.2, 8), tire, 0.8, 0.3, 1, 0, 0, Math.PI / 2),
  ]);
}

export function barrierGeometry() {
  return mergeColored([part(box(0.3, 0.45, 4), 0xc9c2b4, 0, 0.225, 0), part(box(0.4, 0.08, 4), 0xa39c8e, 0, 0.04, 0)]);
}

export function ruinGeometry() {
  // A broken building block: walls, dark windows and a jagged top. Unit footprint, ~3 tall.
  const wall = 0x9a8f85, dark = 0x2d2a2e, trim = 0x7d736a;
  const parts = [
    part(box(2, 2.6, 2), wall, 0, 1.3, 0),
    part(box(0.9, 0.7, 0.9), wall, -0.5, 2.95, -0.5),
    part(box(0.7, 0.4, 0.7), wall, 0.55, 2.8, 0.4),
    part(box(2.04, 0.12, 2.04), trim, 0, 0.9, 0),
    part(box(2.04, 0.12, 2.04), trim, 0, 1.8, 0),
  ];
  for (const y of [0.45, 1.35, 2.25]) {
    for (const x of [-0.55, 0.05, 0.6]) {
      parts.push(part(box(0.32, 0.4, 0.04), dark, x, y, -1.01));
      parts.push(part(box(0.04, 0.4, 0.32), dark, -1.01, y, x));
      parts.push(part(box(0.04, 0.4, 0.32), dark, 1.01, y, x));
    }
  }
  return mergeColored(parts);
}

export function rubbleGeometry() {
  return mergeColored([
    part(box(0.7, 0.3, 0.5), 0x8c837a, 0, 0.15, 0, 0.2, 0.4, 0.1),
    part(box(0.5, 0.25, 0.4), 0x6f6760, 0.4, 0.12, 0.3, 0, 1, 0.2),
    part(box(0.4, 0.2, 0.6), 0xa39a90, -0.35, 0.1, 0.25, 0.1, 0.3, 0),
  ]);
}

export function bossArmGeometry() {
  // Pivot at the shoulder; the arm hangs down to a big fist (rotate on x to punch forward).
  const skin = 0x6aa84f;
  return mergeColored([
    part(box(0.18, 0.4, 0.18), skin, 0, -0.2, 0),
    part(box(0.26, 0.22, 0.26), 0x4f7f3a, 0, -0.45, 0),
    part(box(0.27, 0.05, 0.27), 0xd9d2c5, 0, -0.36, 0),
  ]);
}

// Golden uniform: a suit of polished armor, in two pieces drawn on top of each other. `metal` is lit as polished
// metal (reflections) and `glow` shines on its own (visor, chest gem, crest).
const GOLD = { bright: 0xffe08a, gold: 0xf5b82e, deep: 0xc98a12, dark: 0x8a5a08, chrome: 0x2a2d33 };
export function goldArmorGeometry() {
  const smooth = (r, w = 12, h = 8) => new SphereGeometry(r, w, h);
  const dome = (r) => new SphereGeometry(r, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  const metal = mergeColored([
    part(box(0.36, 0.34, 0.24), GOLD.gold, 0, 0.53, 0),
    part(box(0.3, 0.2, 0.06), GOLD.bright, 0, 0.6, -0.13),             // chest plate
    part(box(0.12, 0.12, 0.03), GOLD.deep, 0, 0.6, -0.165, 0, 0, Math.PI / 4), // emblem behind the gem
    part(box(0.4, 0.06, 0.28), GOLD.dark, 0, 0.4, 0),                  // belt
    part(box(0.08, 0.05, 0.03), GOLD.bright, 0, 0.4, -0.15),           // buckle
    part(box(0.38, 0.06, 0.26), GOLD.deep, 0, 0.36, 0),                // hips
    part(smooth(0.12), GOLD.bright, -0.24, 0.68, -0.01, 0, 0, 0, 1),   // pauldrons
    part(smooth(0.12), GOLD.bright, 0.24, 0.68, -0.01, 0, 0, 0, 1),
    part(box(0.1, 0.28, 0.1), GOLD.gold, -0.23, 0.55, -0.06, -0.6),    // arms
    part(box(0.1, 0.28, 0.1), GOLD.gold, 0.23, 0.55, -0.06, -0.6),
    part(box(0.26, 0.28, 0.12), GOLD.deep, 0, 0.56, 0.17),             // back pack
    part(new CylinderGeometry(0.045, 0.045, 0.26, 10), GOLD.bright, -0.08, 0.56, 0.24), // twin tanks
    part(new CylinderGeometry(0.045, 0.045, 0.26, 10), GOLD.bright, 0.08, 0.56, 0.24),
    part(dome(0.19), GOLD.bright, 0, 0.86, 0),                         // helmet
    part(new CylinderGeometry(0.2, 0.2, 0.04, 16), GOLD.deep, 0, 0.87, 0), // helmet rim
    part(box(0.03, 0.1, 0.3), GOLD.gold, 0, 1.05, 0.02),               // crest
    part(smooth(0.15), GOLD.chrome, 0, 0.82, 0),                       // face mask (dark chrome)
    part(box(0.3, 0.04, 0.05), GOLD.bright, 0, 0.92, -0.14),          // brow plate over the visor
    part(box(0.05, 0.12, 0.05), GOLD.gold, -0.13, 0.8, -0.1),         // cheek guards
    part(box(0.05, 0.12, 0.05), GOLD.gold, 0.13, 0.8, -0.1),
    part(smooth(0.06, 8, 6), GOLD.bright, -0.2, 0.6, -0.24),           // gauntlets
    part(smooth(0.06, 8, 6), GOLD.bright, 0.2, 0.6, -0.24),
    part(box(0.07, 0.08, 0.5), GOLD.chrome, 0.12, 0.6, -0.28),         // rifle (dark chrome with gold trim)
    part(box(0.075, 0.03, 0.42), GOLD.bright, 0.12, 0.65, -0.3),
    part(box(0.05, 0.12, 0.06), GOLD.chrome, 0.12, 0.53, -0.2),
  ]);
  const glow = mergeColored([
    part(box(0.26, 0.055, 0.04), 0x6ff3ff, 0, 0.84, -0.14),             // visor
    part(new IcosahedronGeometry(0.045, 0), 0x7ff7ff, 0, 0.6, -0.18),   // chest gem
    part(box(0.035, 0.035, 0.28), 0xfff3b0, 0, 1.105, 0.02),           // crest edge
  ]);
  return { metal, glow };
}
export function goldLegGeometry() {
  return mergeColored([
    part(box(0.13, 0.3, 0.14), GOLD.gold, 0, -0.15, 0),
    part(box(0.15, 0.06, 0.15), GOLD.bright, 0, -0.12, -0.01),          // knee guard
    part(box(0.15, 0.08, 0.19), GOLD.dark, 0, -0.33, -0.02),
  ]);
}

// River stage: a swim ring for each soldier (orange with white bands), lying flat at the waterline.
export function buoyGeometry() {
  const ring = new TorusGeometry(0.3, 0.11, 8, 18).rotateX(Math.PI / 2);
  const bands = [0, 1, 2, 3].map((k) => {
    const a = (k * Math.PI) / 2 + Math.PI / 4;
    return part(box(0.13, 0.235, 0.235), 0xffffff, Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3, 0, -a, 0);
  });
  return mergeColored([{ geometry: ring, color: 0xff6a1a }, ...bands]);
}
// River stage: a small wooden raft under each barrel (planks and two crossbars).
export function raftGeometry() {
  const planks = [-0.72, -0.36, 0, 0.36, 0.72].map((x, i) => part(box(0.32, 0.12, 1.8), i % 2 ? 0x9c6b3c : 0x8a5a2e, x, 0.06, 0));
  const bars = [-0.6, 0.6].map((z) => part(box(1.9, 0.08, 0.16), 0x5e3b1c, 0, 0.15, z));
  return mergeColored([...planks, ...bars]);
}

// River stage: the zombies show up as zombie fish (a rotten green body, a tail, red eyes and teeth), facing the squad.
// Feet at y = 0 convention: the fish swims at the waterline (its belly a little under it).
export function fishGeometry() {
  const body = new SphereGeometry(0.34, 12, 8).scale(0.68, 0.75, 1.5);
  const parts = [
    { geometry: body, color: 0x6f9a4a, matrix: new Matrix4().makeTranslation(0, 0.18, 0) },
    part(new SphereGeometry(0.22, 10, 6).scale(0.8, 0.45, 1.25), 0xc9d6a0, 0, 0.06, 0),     // pale belly
    part(new ConeGeometry(0.36, 0.5, 4).scale(0.1, 1, 1.15), 0x4d6e30, 0, 0.2, 0.7, -Math.PI / 2, 0, 0),           // tail (an upright fan)
    part(new ConeGeometry(0.2, 0.42, 4).scale(0.18, 1, 1.4), 0x3f5c26, 0, 0.52, 0.08, -0.35), // tall back fin
    part(new ConeGeometry(0.1, 0.26, 4).scale(1.4, 1, 0.15), 0x4d6e30, -0.27, 0.1, -0.05, 0, 0, -1.1), // side fins
    part(new ConeGeometry(0.1, 0.26, 4).scale(1.4, 1, 0.15), 0x4d6e30, 0.27, 0.1, -0.05, 0, 0, 1.1),
    part(ball(0.07, 8, 6), 0xffffff, -0.18, 0.3, -0.3),                                    // eyes
    part(ball(0.07, 8, 6), 0xffffff, 0.18, 0.3, -0.3),
    part(ball(0.04, 6, 4), 0xff3b30, -0.21, 0.31, -0.35),
    part(ball(0.04, 6, 4), 0xff3b30, 0.21, 0.31, -0.35),
    part(box(0.26, 0.06, 0.06), 0x3a1a1a, 0, 0.12, -0.44),                                // mouth
    ...[-0.08, 0, 0.08].map((x) => part(new ConeGeometry(0.025, 0.07, 3), 0xffffff, x, 0.16, -0.45, Math.PI)), // teeth
    part(box(0.12, 0.08, 0.03), 0x8a3a3a, -0.2, 0.2, 0.1),                                // wound
  ];
  return mergeColored(parts);
}

// River stage: the big zombies (brute, fatty) show up as zombie sharks: grey back, white belly, a tall dorsal fin, a
// crescent tail, small red eyes and a jaw full of teeth. Faces -z like the fish.
export function sharkGeometry() {
  const parts = [
    { geometry: new SphereGeometry(0.34, 14, 8).scale(0.62, 0.62, 1.9), color: 0x6b7c89, matrix: new Matrix4().makeTranslation(0, 0.2, 0) },
    part(new SphereGeometry(0.26, 12, 6).scale(0.75, 0.42, 1.75), 0xe8ecef, 0, 0.08, -0.02),                 // white belly
    part(new ConeGeometry(0.24, 0.6, 4).scale(0.14, 1, 1.4), 0x56656f, 0, 0.62, 0.05, -0.38),                 // dorsal fin
    part(new ConeGeometry(0.3, 0.5, 4).scale(0.1, 1, 1), 0x56656f, 0, 0.42, 0.78, -Math.PI / 2 - 0.6, 0, 0), // tail, upper lobe
    part(new ConeGeometry(0.22, 0.38, 4).scale(0.1, 1, 1), 0x56656f, 0, 0.02, 0.74, -Math.PI / 2 + 0.6, 0, 0), // lower lobe
    part(new ConeGeometry(0.12, 0.42, 4).scale(1.6, 1, 0.15), 0x56656f, -0.28, 0.06, -0.12, 0.3, 0, -1.25),   // pectoral fins
    part(new ConeGeometry(0.12, 0.42, 4).scale(1.6, 1, 0.15), 0x56656f, 0.28, 0.06, -0.12, 0.3, 0, 1.25),
    part(ball(0.045, 6, 4), 0xff3b30, -0.15, 0.3, -0.48),                                                   // red eyes
    part(ball(0.045, 6, 4), 0xff3b30, 0.15, 0.3, -0.48),
    part(box(0.26, 0.09, 0.14), 0x2a0f0f, 0, 0.1, -0.56),                                                  // open jaw
    ...[-0.09, -0.03, 0.03, 0.09].map((x) => part(new ConeGeometry(0.022, 0.07, 3), 0xffffff, x, 0.15, -0.62, Math.PI)), // teeth
    ...[-0.06, 0.06].map((x) => part(new ConeGeometry(0.02, 0.06, 3), 0xffffff, x, 0.05, -0.62)),
    part(box(0.03, 0.1, 0.03), 0x9a3030, -0.2, 0.24, 0.1), part(box(0.03, 0.1, 0.03), 0x9a3030, -0.2, 0.24, 0.16), // scars
  ];
  return mergeColored(parts);
}

// Zombie bat: a dark furry body, pointy ears, red eyes and two leathery wings (drawn as a separate mesh so they flap).
export function batBodyGeometry() {
  return mergeColored([
    part(new SphereGeometry(0.2, 10, 8).scale(0.9, 0.85, 1.1), 0x3b2f3f, 0, 0, 0),
    part(new ConeGeometry(0.06, 0.16, 4), 0x2a2030, -0.1, 0.2, -0.05),
    part(new ConeGeometry(0.06, 0.16, 4), 0x2a2030, 0.1, 0.2, -0.05),
    part(ball(0.035, 6, 4), 0xff3b30, -0.07, 0.05, -0.19),
    part(ball(0.035, 6, 4), 0xff3b30, 0.07, 0.05, -0.19),
    part(new ConeGeometry(0.02, 0.06, 3), 0xffffff, -0.04, -0.07, -0.2, Math.PI),
    part(new ConeGeometry(0.02, 0.06, 3), 0xffffff, 0.04, -0.07, -0.2, Math.PI),
  ]);
}
// One wing, hinged at x = 0 and spreading toward +x (mirrored for the other side).
export function batWingGeometry() {
  return mergeColored([
    part(new ConeGeometry(0.28, 0.62, 3).scale(1, 1, 0.08), 0x4a3a52, 0.31, 0, 0, 0, 0, -Math.PI / 2),
    part(box(0.6, 0.025, 0.03), 0x241a28, 0.3, 0.05, 0),
  ]);
}

// Scenery of the new blocks: snowy pine, leafy tree, sandbag wall, supply crate and a landmine.
export function pineGeometry(snowy = true) {
  return mergeColored([
    part(new CylinderGeometry(0.12, 0.16, 0.6, 6), 0x5a3a20, 0, 0.3, 0),
    part(new ConeGeometry(0.9, 1.3, 7), 0x1f5a32, 0, 1.1, 0),
    part(new ConeGeometry(0.7, 1.1, 7), 0x25683a, 0, 1.75, 0),
    part(new ConeGeometry(0.45, 0.9, 7), 0x2b7442, 0, 2.35, 0),
    ...(snowy ? [part(new ConeGeometry(0.5, 0.35, 7), 0xf4f8fb, 0, 1.55, 0), part(new ConeGeometry(0.3, 0.3, 7), 0xf4f8fb, 0, 2.6, 0)] : []),
  ]);
}
export function treeGeometry() {
  return mergeColored([
    part(new CylinderGeometry(0.16, 0.22, 1.2, 7), 0x6b4423, 0, 0.6, 0),
    part(new IcosahedronGeometry(0.85, 0), 0x3f8a32, 0, 1.75, 0),
    part(new IcosahedronGeometry(0.6, 0), 0x4fa33c, 0.45, 2.15, 0.1),
    part(new IcosahedronGeometry(0.55, 0), 0x357a2a, -0.4, 2.05, -0.15),
  ]);
}
export function sandbagGeometry() {
  const bags = [];
  for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - (row % 2); i++) bags.push(part(new SphereGeometry(0.3, 8, 6).scale(1.3, 0.55, 0.8), row % 2 ? 0xb8a170 : 0xa89060, -0.9 + i * 0.6 + (row % 2) * 0.3, 0.16 + row * 0.3, 0));
  return mergeColored(bags);
}
export function crateGeometry() {
  return mergeColored([
    part(box(0.9, 0.9, 0.9), 0x6b5a2e, 0, 0.45, 0),
    part(box(0.95, 0.12, 0.95), 0x4f4220, 0, 0.45, 0),
    part(box(0.12, 0.95, 0.95), 0x4f4220, 0, 0.45, 0),
  ]);
}
export function mineGeometry() {
  return mergeColored([
    part(new CylinderGeometry(0.38, 0.42, 0.1, 14), 0x3c3f36, 0, 0.05, 0),
    part(new CylinderGeometry(0.16, 0.16, 0.06, 10), 0x2a2c26, 0, 0.13, 0),
  ]);
}
