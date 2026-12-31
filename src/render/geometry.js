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

// A part with a different scale on each axis (ellipsoids, flattened shapes).
function partS(geometry, color, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
  const m = new Matrix4().compose(
    new Vector3(x, y, z),
    new Quaternion().setFromEuler(new Euler(rx, ry, rz)),
    new Vector3(sx, sy, sz),
  );
  return { geometry, color, matrix: m };
}
// A limb along -z (forward): a cylinder laid down, from its start point `len` long.
const forward = (rt, rb, len, color, x, y, z, tilt = 0, seg = 7) => part(tube(rb, rt, len, seg), color, x, y + Math.sin(tilt) * len / 2, z - Math.cos(tilt) * len / 2, -Math.PI / 2 + tilt);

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
  // A hunched, rotting walker facing -z: torn shirt with blood, bare ribs, a sagging open jaw with teeth, a bit of brain
  // showing, and both arms reaching forward with clawed hands. Darker patches of rot on the skin.
  const c = ZOMBIE, rot = 0x557f33, blood = 0x6e1414, bone = 0xe8e0cc, dark = 0x2b2420;
  const parts = [
    part(box(0.36, 0.09, 0.22), 0x4e4033, 0, 0.39, 0), // belt
    part(box(0.07, 0.06, 0.02), 0x9c8a4a, 0.04, 0.39, -0.115), // buckle
    partS(tube(0.17, 0.15, 0.38, 7), shirt, 0, 0.6, 0, 1, 1, 0.68, 0.22), // torso, leaning forward
    part(box(0.15, 0.13, 0.17), shirt, -0.19, 0.73, -0.03, 0, 0, 0.3), // shoulders
    part(box(0.15, 0.13, 0.17), shirt, 0.19, 0.72, -0.03, 0, 0, -0.3),
    // Torn shirt: skin and ribs showing, blood stains.
    partS(box(0.15, 0.16, 0.02), skin, -0.06, 0.6, -0.13, 1, 1, 1, 0.22),
    part(box(0.13, 0.018, 0.02), bone, -0.06, 0.65, -0.145, 0.22),
    part(box(0.13, 0.018, 0.02), bone, -0.06, 0.61, -0.135, 0.22),
    part(box(0.12, 0.018, 0.02), bone, -0.06, 0.57, -0.125, 0.22),
    part(box(0.09, 0.07, 0.02), blood, 0.09, 0.52, -0.11, 0.22),
    part(box(0.05, 0.1, 0.02), blood, 0.12, 0.66, -0.145, 0.22),
    // Neck and head (a little tilted), with rot, sunken eyes, an open jaw with teeth, brain on top and hair tufts.
    part(tube(0.06, 0.07, 0.12, 5), skin, 0.01, 0.8, -0.06, 0.4),
    partS(ball(0.15, 8, 6), skin, 0.02, 0.92, -0.09, 1, 1.08, 1, 0, 0, 0.12),
    partS(ball(0.06, 5, 3), rot, -0.1, 0.95, -0.17, 1, 1.2, 0.5),
    part(box(0.07, 0.05, 0.03), dark, -0.05, 0.94, -0.225),
    part(box(0.07, 0.05, 0.03), dark, 0.08, 0.93, -0.225),
    part(box(0.05, 0.035, 0.03), c.eye, -0.05, 0.94, -0.235),
    part(box(0.05, 0.035, 0.03), c.eye, 0.08, 0.93, -0.235),
    part(box(0.11, 0.06, 0.03), 0x4a0e0e, 0.02, 0.84, -0.215), // mouth
    part(box(0.13, 0.04, 0.12), skin, 0.02, 0.79, -0.16, 0.35), // hanging jaw
    part(box(0.02, 0.025, 0.02), bone, -0.02, 0.865, -0.235),
    part(box(0.02, 0.025, 0.02), bone, 0.02, 0.865, -0.235),
    part(box(0.02, 0.025, 0.02), bone, 0.0, 0.81, -0.215),
    partS(ball(0.07, 5, 3), 0xd98a95, 0.07, 1.03, -0.03, 1, 0.6, 1), // brain
    part(box(0.05, 0.07, 0.05), 0x3b2a1a, -0.07, 1.04, 0.02, 0.3),
    // Arms reaching forward: sleeve, rotten forearm, claw hand with fingers.
    forward(0.055, 0.065, 0.2, shirt, -0.21, 0.72, -0.04, 0.12, 5),
    forward(0.045, 0.05, 0.24, skin, -0.22, 0.74, -0.23, 0.1, 5),
    part(box(0.06, 0.04, 0.08), rot, -0.22, 0.765, -0.32),
    part(box(0.1, 0.05, 0.08), skin, -0.22, 0.76, -0.49),
    forward(0.055, 0.065, 0.2, shirt, 0.21, 0.71, -0.04, 0.25, 5),
    forward(0.045, 0.05, 0.22, skin, 0.22, 0.76, -0.22, 0.2, 5),
    part(box(0.1, 0.05, 0.08), skin, 0.22, 0.8, -0.45),
  ];
  // Claws: one dark strip at the tip of each hand (individual fingers cost too much for hundreds of zombies).
  for (const [x, y, z] of [[-0.22, 0.76, -0.49], [0.22, 0.8, -0.45]]) parts.push(part(box(0.1, 0.02, 0.05), 0x3f5a22, x, y - 0.015, z - 0.06, 0.3));
  if (legs) {
    parts.push(part(box(0.14, 0.34, 0.15), c.pants, -0.1, 0.2, 0), part(box(0.14, 0.34, 0.15), c.pants, 0.1, 0.2, 0.03));
    parts.push(part(box(0.15, 0.06, 0.2), c.shoes, -0.1, 0.03, -0.02), part(box(0.15, 0.06, 0.2), c.shoes, 0.1, 0.03, 0.01));
  }
  return mergeColored(parts);
}

// Zombie dog: a scrawny, rotting hound facing -z. Deep chest and thin waist, bony spine, bare ribs on both sides, a long
// snarling muzzle with teeth, torn ears, a spiked radioactive collar and glowing toxic spots, so it stands out.
export function dogGeometry({ fur = 0x8fd14f, dark = 0x3f6a1c, bone = 0xf2eee5, eye = 0xff2020, glow = 0xeaff3b, mouth = 0x6e1414, nose = 0x1b1b1b } = {}) {
  const parts = [
    partS(ball(0.2, 9, 7), fur, 0, 0.55, -0.2, 0.9, 1.05, 1.3), // chest
    forward(0.15, 0.1, 0.46, fur, 0, 0.53, 0.42, 0.05), // waist, tapering to the back
    partS(ball(0.15, 8, 6), fur, 0, 0.55, 0.36, 1, 1, 1.1), // hips
    partS(ball(0.2, 8, 6), dark, 0, 0.67, -0.12, 0.7, 0.35, 1.2), // darker back fur
    // Spine bumps.
    ...[-0.22, -0.1, 0.02, 0.14, 0.26, 0.38].map((z, i) => part(new ConeGeometry(0.035, 0.08, 4), bone, 0, 0.72 - i * 0.012, z)),
    // Ribs on both sides and a raw wound.
    ...[-0.28, -0.2, -0.12].flatMap((z) => [part(box(0.02, 0.2, 0.03), bone, 0.175, 0.53, z, 0, 0, 0.15), part(box(0.02, 0.2, 0.03), bone, -0.175, 0.53, z, 0, 0, -0.15)]),
    part(box(0.02, 0.1, 0.12), mouth, 0.14, 0.56, 0.18),
    // Glowing toxic spots.
    part(box(0.12, 0.02, 0.14), glow, 0.06, 0.71, 0.08),
    part(box(0.09, 0.02, 0.09), glow, -0.06, 0.73, -0.16),
    part(box(0.08, 0.02, 0.08), glow, 0.03, 0.69, 0.34),
    // Neck, head, muzzle (open, with teeth), nose, ears and eyes.
    forward(0.09, 0.11, 0.2, fur, 0, 0.66, -0.38, 0.75),
    partS(ball(0.13, 8, 6), fur, 0, 0.8, -0.56, 1, 0.95, 1.1),
    forward(0.055, 0.08, 0.2, dark, 0, 0.8, -0.64, -0.05), // upper muzzle
    part(box(0.1, 0.035, 0.18), dark, 0, 0.7, -0.7, -0.35), // lower jaw, dropped
    part(box(0.08, 0.05, 0.14), mouth, 0, 0.74, -0.7, -0.15),
    ...[-0.03, 0.03].flatMap((x) => [part(new ConeGeometry(0.012, 0.04, 4), bone, x, 0.76, -0.8, Math.PI), part(new ConeGeometry(0.012, 0.04, 4), bone, x, 0.71, -0.76)]),
    part(ball(0.035, 6, 4), nose, 0, 0.81, -0.85),
    part(new ConeGeometry(0.05, 0.16, 4), dark, -0.08, 0.94, -0.5, 0.35, 0, 0.35),
    part(new ConeGeometry(0.05, 0.13, 4), dark, 0.08, 0.92, -0.5, 0.5, 0, -0.5),
    part(box(0.045, 0.03, 0.03), eye, -0.065, 0.85, -0.66),
    part(box(0.045, 0.03, 0.03), eye, 0.065, 0.85, -0.66),
    // Radioactive collar with spikes.
    part(new TorusGeometry(0.115, 0.025, 5, 10), glow, 0, 0.7, -0.42, 0.75),
    ...[-1, 0, 1].map((k) => part(new ConeGeometry(0.02, 0.06, 4), 0xd9d2c5, k * 0.09, 0.79 - Math.abs(k) * 0.04, -0.47 + Math.abs(k) * 0.02, 0.75)),
    // Tail, ragged, raised.
    forward(0.035, 0.02, 0.3, fur, 0, 0.62, 0.46, 2.3),
    // Legs: front straight, back bent; paws.
    ...[-0.1, 0.1].flatMap((x) => [
      part(tube(0.05, 0.04, 0.4, 6), dark, x, 0.24, -0.27),
      part(box(0.08, 0.05, 0.11), dark, x, 0.03, -0.3),
      part(tube(0.07, 0.045, 0.24, 6), fur, x, 0.42, 0.38, -0.35),
      part(tube(0.04, 0.035, 0.26, 6), dark, x, 0.17, 0.43, 0.25),
      part(box(0.08, 0.05, 0.11), dark, x, 0.03, 0.41),
    ]),
  ];
  return mergeColored(parts);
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

// Operation 2: the golden cage the soldiers are locked up in (3 wide, open enough to see them wave).
export function cageGeometry() {
  const gold = 0xf2b705, light = 0xffe066, dark = 0x5a4210, W = 3, D = 2.2, H = 1.75;
  const parts = [
    part(box(W + 0.2, 0.14, D + 0.2), dark, 0, 0.07, 0),
    part(box(W + 0.1, 0.12, D + 0.1), gold, 0, 0.18, 0),
    part(box(W + 0.24, 0.16, D + 0.24), gold, 0, H + 0.2, 0),
    part(box(W - 0.3, 0.1, D - 0.3), light, 0, H + 0.32, 0),
    // A padlock on the front.
    part(box(0.42, 0.36, 0.14), light, 0, 0.62, D / 2 + 0.1),
    part(box(0.1, 0.14, 0.04), dark, 0, 0.6, D / 2 + 0.19),
  ];
  for (let i = 0; i <= 8; i++) for (const z of [-D / 2, D / 2]) parts.push(part(tube(0.05, 0.05, H, 6), i % 2 ? light : gold, -W / 2 + (i * W) / 8, H / 2 + 0.18, z));
  for (let i = 1; i < 5; i++) for (const x of [-W / 2, W / 2]) parts.push(part(tube(0.05, 0.05, H, 6), i % 2 ? light : gold, x, H / 2 + 0.18, -D / 2 + (i * D) / 5));
  return mergeColored(parts);
}

// The jet of the air strike, nose toward -z.
export function jetGeometry() {
  const body = 0x5d6b52, dark = 0x3a4433, glass = 0x9fd8ff, fire = 0xffb13b;
  return mergeColored([
    part(tube(0.34, 0.3, 3.2, 8), body, 0, 0, 0, -Math.PI / 2),
    part(tube(0.02, 0.34, 1.1, 8), dark, 0, 0, -2.15, -Math.PI / 2),
    partS(ball(0.3, 8, 6), glass, 0, 0.26, -0.8, 0.8, 0.7, 1.7),
    // Swept wings, tail and engine flames.
    part(box(2.3, 0.07, 0.95), body, -1.2, -0.02, 0.35, 0, 0.42, 0),
    part(box(2.3, 0.07, 0.95), body, 1.2, -0.02, 0.35, 0, -0.42, 0),
    part(box(0.9, 0.06, 0.5), dark, -0.55, 0, 1.55, 0, 0.35, 0),
    part(box(0.9, 0.06, 0.5), dark, 0.55, 0, 1.55, 0, -0.35, 0),
    part(box(0.07, 0.8, 0.7), dark, 0, 0.5, 1.45, 0.25),
    part(tube(0.2, 0.05, 0.8, 7), fire, 0, 0, 1.95, -Math.PI / 2),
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
  // A hulking brute facing -z: muscled green skin under a purple armor harness, spiked shoulder plates, a chain across
  // the chest, a skull buckle, tusks and horns, spikes down the back, armored knees and boots. (Its colors are tinted
  // per boss kind in props.js.)
  const skin = 0x6aa84f, shade = 0x4f7f3a, armor = 0x5b3d7a, armorDark = 0x3c2752, spike = 0xd9d2c5, metal = 0x8a8a96, boot = 0x2e2a3a;
  const parts = [
    // Legs.
    part(tube(0.11, 0.09, 0.26, 8), skin, -0.14, 0.33, 0),
    part(tube(0.11, 0.09, 0.26, 8), skin, 0.14, 0.33, 0),
    part(box(0.16, 0.1, 0.06), armor, -0.14, 0.22, -0.09),
    part(box(0.16, 0.1, 0.06), armor, 0.14, 0.22, -0.09),
    part(box(0.2, 0.2, 0.24), boot, -0.14, 0.1, -0.02),
    part(box(0.2, 0.2, 0.24), boot, 0.14, 0.1, -0.02),
    part(box(0.21, 0.04, 0.25), metal, -0.14, 0.19, -0.02),
    part(box(0.21, 0.04, 0.25), metal, 0.14, 0.19, -0.02),
    // Hips: belt, skull buckle and armor flaps.
    part(box(0.62, 0.12, 0.38), armorDark, 0, 0.44, 0),
    partS(ball(0.05, 6, 5), spike, 0, 0.45, -0.2, 1, 1.1, 0.6),
    part(box(0.03, 0.02, 0.02), 0x1b1b1b, -0.017, 0.46, -0.23),
    part(box(0.03, 0.02, 0.02), 0x1b1b1b, 0.017, 0.46, -0.23),
    part(box(0.18, 0.16, 0.03), armor, -0.13, 0.33, -0.19, -0.1),
    part(box(0.18, 0.16, 0.03), armor, 0.13, 0.33, -0.19, -0.1),
    // Torso: big muscled chest and belly, abs, armor harness.
    partS(ball(0.33, 12, 9), skin, 0, 0.7, 0.02, 1, 0.82, 0.62),
    partS(ball(0.12, 8, 6), shade, -0.1, 0.72, -0.15, 1, 0.8, 0.5),
    partS(ball(0.12, 8, 6), shade, 0.1, 0.72, -0.15, 1, 0.8, 0.5),
    ...[0.6, 0.54].flatMap((y) => [part(box(0.07, 0.045, 0.03), shade, -0.04, y, -0.19), part(box(0.07, 0.045, 0.03), shade, 0.04, y, -0.19)]),
    part(box(0.09, 0.52, 0.04), armor, -0.12, 0.72, -0.17, 0, 0, 0.55),
    part(box(0.09, 0.52, 0.04), armor, 0.12, 0.72, -0.17, 0, 0, -0.55),
    partS(ball(0.33, 10, 8), armor, 0, 0.74, 0.14, 1, 0.8, 0.45), // back plate
    // Chain across the chest.
    ...[0, 1, 2, 3, 4, 5].map((i) => part(new TorusGeometry(0.03, 0.01, 4, 8), metal, -0.2 + i * 0.08, 0.86 - i * 0.06, -0.18, 0, i % 2 ? Math.PI / 2 : 0)),
    // Shoulder plates with spikes.
    partS(halfBall(0.16), armor, -0.36, 0.86, -0.02, 1, 0.8, 1, 0, 0, 0.35),
    partS(halfBall(0.16), armor, 0.36, 0.86, -0.02, 1, 0.8, 1, 0, 0, -0.35),
    part(new ConeGeometry(0.04, 0.16, 5), spike, -0.42, 0.98, -0.02, 0, 0, 0.5),
    part(new ConeGeometry(0.04, 0.16, 5), spike, 0.42, 0.98, -0.02, 0, 0, -0.5),
    part(new ConeGeometry(0.035, 0.12, 5), spike, -0.32, 1.0, 0.06, 0, 0, 0.2),
    part(new ConeGeometry(0.035, 0.12, 5), spike, 0.32, 1.0, 0.06, 0, 0, -0.2),
    // Back spikes.
    ...[0.94, 0.8, 0.66].map((y) => part(new ConeGeometry(0.045, 0.16, 5), spike, 0, y, 0.3, 1.2)),
    // Head: skull, heavy brow, wide jaw with tusks, horns.
    part(tube(0.1, 0.13, 0.1, 8), skin, 0, 0.91, -0.04),
    partS(ball(0.2, 10, 8), skin, 0, 1.0, -0.06, 1, 0.95, 1),
    part(box(0.3, 0.06, 0.1), shade, 0, 1.08, -0.2, 0.2),
    part(box(0.26, 0.11, 0.16), shade, 0, 0.91, -0.16),
    part(box(0.18, 0.03, 0.02), 0x3a1010, 0, 0.93, -0.245),
    part(new ConeGeometry(0.025, 0.1, 5), spike, -0.09, 0.97, -0.22, -0.2),
    part(new ConeGeometry(0.025, 0.1, 5), spike, 0.09, 0.97, -0.22, -0.2),
    part(new ConeGeometry(0.045, 0.24, 6), spike, -0.17, 1.17, -0.02, -0.3, 0, 0.6),
    part(new ConeGeometry(0.045, 0.24, 6), spike, 0.17, 1.17, -0.02, -0.3, 0, -0.6),
    part(new ConeGeometry(0.04, 0.14, 5), spike, 0, 1.22, 0.02, -0.3),
  ];
  if (eyes) parts.push(part(box(0.07, 0.05, 0.03), 0xff2020, -0.07, 1.03, -0.24), part(box(0.07, 0.05, 0.03), 0xff2020, 0.07, 1.03, -0.24));
  if (arms) parts.push(part(box(0.18, 0.42, 0.18), skin, -0.4, 0.6, -0.12, 0.5), part(box(0.18, 0.42, 0.18), skin, 0.4, 0.6, -0.12, 0.5));
  return mergeColored(parts);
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
    case 'flame':
      // Flamethrower: a red fuel tank under a black nozzle with a small blue pilot light at the tip.
      return mergeColored([
        part(tube(0.12, 0.12, 0.38, 10), 0xc0392b, 0, -0.05, 0.12, Math.PI / 2), part(tube(0.05, 0.05, 0.7, 8), dark, 0, 0.1, -0.15, Math.PI / 2),
        part(tube(0.08, 0.05, 0.12, 8), metal, 0, 0.1, -0.55, Math.PI / 2), part(box(0.05, 0.05, 0.05), 0x3fa7ff, 0, 0.16, -0.58), part(box(0.06, 0.16, 0.08), dark, 0, -0.06, -0.18),
      ]);
    case 'laser':
      // Laser rifle: white body, glowing cyan cells and a glassy emitter.
      return mergeColored([
        part(box(0.14, 0.14, 0.6), 0xe8ecf2), part(box(0.15, 0.05, 0.4), 0x22d3ee, 0, 0.08, 0.02), part(tube(0.05, 0.07, 0.25, 10), metal, 0, 0, -0.4, Math.PI / 2),
        part(box(0.08, 0.08, 0.04), 0x7ff3ff, 0, 0, -0.53), part(box(0.06, 0.2, 0.08), dark, 0, -0.15, 0.05),
      ]);
    case 'shotgun':
      return mergeColored([
        part(tube(0.045, 0.045, 0.6, 8), metal, -0.045, 0.03, -0.2, Math.PI / 2), part(tube(0.045, 0.045, 0.6, 8), metal, 0.045, 0.03, -0.2, Math.PI / 2),
        part(box(0.16, 0.12, 0.2), dark, 0, 0, 0.15), part(box(0.1, 0.14, 0.32), wood, 0, -0.04, 0.4, 0.2), part(box(0.12, 0.07, 0.22), wood, 0, -0.05, -0.15),
      ]);
    case 'truck':
      return truckGeometry();
    case 'tank':
      return mergeColored([
        part(box(0.8, 0.25, 1.0), olive, 0, 0, 0), part(box(0.9, 0.15, 1.05), dark, 0, -0.17, 0),
        part(box(0.5, 0.2, 0.5), olive, 0, 0.22, 0.05), part(tube(0.05, 0.05, 0.7, 8), dark, 0, 0.24, -0.45, Math.PI / 2),
      ]);
    default:
      return mergeColored([part(box(0.08, 0.1, 0.6), dark), part(box(0.06, 0.14, 0.06), wood, 0, -0.1, 0.12)]);
  }
}

// The armoured truck of the vehicle barrel, nose toward -z (the way the squad runs): olive cargo box with a canvas top,
// a cab with dark windows, a black ram bar in front, six wheels and yellow headlights. About 2.4 wide at scale 1.
export function truckGeometry() {
  const olive = 0x4f5f2a, canvas = 0x6b6a3e, dark = 0x1d1f22, glass = 0x2a3f52, steel = 0x7a7f86, light = 0xffe066;
  const wheels = [];
  for (const z of [0.95, 0.35, -0.9]) for (const x of [-1.05, 1.05]) wheels.push(part(tube(0.34, 0.34, 0.28, 12), dark, x, 0.34, z, 0, 0, Math.PI / 2), part(tube(0.16, 0.16, 0.3, 8), steel, x, 0.34, z, 0, 0, Math.PI / 2));
  return mergeColored([
    part(box(2.0, 0.22, 3.4), dark, 0, 0.5, 0.05), // chassis
    part(box(2.0, 1.05, 2.0), olive, 0, 1.15, 0.7), // cargo box
    part(box(2.04, 0.35, 2.04), canvas, 0, 1.82, 0.7), // canvas top
    part(box(1.9, 0.95, 1.15), olive, 0, 1.05, -0.95), // cab
    part(box(1.7, 0.38, 0.05), glass, 0, 1.25, -1.53), // windscreen
    part(box(0.05, 0.32, 0.6), glass, -0.96, 1.25, -0.95), part(box(0.05, 0.32, 0.6), glass, 0.96, 1.25, -0.95),
    part(box(2.2, 0.22, 0.18), dark, 0, 0.62, -1.68), // ram bar
    part(box(0.18, 0.5, 0.12), dark, -0.6, 0.78, -1.7), part(box(0.18, 0.5, 0.12), dark, 0.6, 0.78, -1.7),
    part(box(0.24, 0.16, 0.05), light, -0.7, 0.92, -1.54), part(box(0.24, 0.16, 0.05), light, 0.7, 0.92, -1.54),
    part(box(0.5, 0.06, 0.5), 0xf2e6c8, 0, 2.01, 0.7), // white star panel on top
    ...wheels,
  ]);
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
  // Pivot at the shoulder; a muscled arm hangs down to a spiked bracer and a huge fist (rotate on x to punch forward).
  const skin = 0x6aa84f, shade = 0x4f7f3a, armor = 0x5b3d7a, spike = 0xd9d2c5;
  return mergeColored([
    partS(ball(0.12, 8, 6), skin, 0, -0.12, 0, 1, 1.25, 1), // bicep
    part(tube(0.1, 0.085, 0.24, 8), skin, 0, -0.3, 0),
    part(tube(0.12, 0.12, 0.12, 8), armor, 0, -0.36, 0), // bracer
    part(new ConeGeometry(0.025, 0.08, 4), spike, 0.12, -0.36, 0, 0, 0, -Math.PI / 2),
    part(new ConeGeometry(0.025, 0.08, 4), spike, -0.12, -0.36, 0, 0, 0, Math.PI / 2),
    part(new ConeGeometry(0.025, 0.08, 4), spike, 0, -0.36, -0.12, -Math.PI / 2),
    part(box(0.26, 0.2, 0.26), shade, 0, -0.5, 0), // fist
    ...[-0.08, 0, 0.08].map((x) => part(box(0.07, 0.06, 0.06), skin, x, -0.47, -0.13)), // knuckles
    part(box(0.07, 0.12, 0.08), skin, 0.14, -0.49, -0.04), // thumb
  ]);
}

// Golden uniform: a suit of polished armor, in two pieces drawn on top of each other. `metal` is lit as polished
// metal (reflections) and `glow` shines on its own (visor, chest gem, crest).
const GOLD_LOOK = { bright: 0xffe08a, gold: 0xf5b82e, deep: 0xc98a12, dark: 0x8a5a08, chrome: 0x2a2d33 };
// The emperor (the daily champion's uniform for a day): the same suit in black metal with gold trim, a red visor,
// a crown on the helmet and spikes on the shoulders.
const EMPEROR = { bright: 0xf2b705, gold: 0x1c1d22, deep: 0x2b2c33, dark: 0x0e0f12, chrome: 0x08080a, helm: 0x17181d, shoulder: 0x24252b };
export const emperorArmorGeometry = () => goldArmorGeometry(EMPEROR, { visor: 0xff2a2a, gem: 0xff3b3b, crestEdge: 0xffd23f, crown: true });
export const emperorLegGeometry = () => goldLegGeometry(EMPEROR);
export const emperorPetGeometry = () => dogGeometry({ fur: 0x1f2026, dark: 0xd9a400, bone: 0xf2b705, eye: 0xff2020, glow: 0xff3030, mouth: 0x3a0000, nose: 0x050505 });
// The Phoenix (the daily champion's uniform for a day, from the challenge of 2026-12-23 on): white and orange armor with
// a crest of fire, flames on the shoulders and wings of fire on the back.
const PHOENIX = { bright: 0xffffff, gold: 0xefe9e2, deep: 0xff7a1a, dark: 0xb8260b, chrome: 0x2a1206, helm: 0xf6f1ea, shoulder: 0xff6a1a };
export const phoenixArmorGeometry = () => goldArmorGeometry(PHOENIX, { visor: 0xffc21f, gem: 0xff5a1f, fire: true });
export const phoenixLegGeometry = () => goldLegGeometry(PHOENIX);
export const phoenixPetGeometry = () => dogGeometry({ fur: 0xf3eee6, dark: 0xff6a1a, bone: 0xffb347, eye: 0xffc21f, glow: 0xff7a1a, mouth: 0x5a1a00, nose: 0x2a1206 });
// Camuflado Ártico (the season pass prize of January 2027): white and grey armor with grey camouflage patches, an ice
// blue visor and ice crystals on the shoulders and the helmet.
const ARCTIC = { bright: 0xf4f8fb, gold: 0xdfe6ec, deep: 0x8e9aa6, dark: 0x4f5a66, chrome: 0x1c2630, helm: 0xeef3f7, shoulder: 0xc9d3dc };
export const arcticArmorGeometry = () => goldArmorGeometry(ARCTIC, { visor: 0x5fd4ff, gem: 0x9fe6ff, ice: true });
export const arcticLegGeometry = () => goldLegGeometry(ARCTIC);
export const arcticPetGeometry = () => dogGeometry({ fur: 0xe8eef3, dark: 0x7d8a96, bone: 0xbfe9ff, eye: 0x5fd4ff, glow: 0x7fdcff, mouth: 0x1c2630, nose: 0x1c2630 });
// Tempestade (the weekly champion of the daily challenge): black armor with electric-blue trim, a cyan visor, lightning
// bolts on the chest and as a crest, and glowing rings on the shoulders (the owner chose black over the silver draft).
const BOLT = { bright: 0x2f6bff, gold: 0x1a1d24, deep: 0x2a2f3a, dark: 0x0c0e12, chrome: 0x050608, helm: 0x15181e, shoulder: 0x2f6bff };
export const boltArmorGeometry = () => goldArmorGeometry(BOLT, { visor: 0x46e6ff, gem: 0x8af3ff, bolt: true });
export const boltLegGeometry = () => goldLegGeometry(BOLT);
export const boltPetGeometry = () => dogGeometry({ fur: 0x1a1d24, dark: 0x2f6bff, bone: 0x8af3ff, eye: 0x46e6ff, glow: 0x46e6ff, mouth: 0x0a1a3a, nose: 0x050608 });
export function goldArmorGeometry(GOLD = GOLD_LOOK, { visor = 0x6ff3ff, gem = 0x7ff7ff, crestEdge = 0xfff3b0, crown = false, fire = false, ice = false, bolt = false } = {}) {
  const smooth = (r, w = 12, h = 8) => new SphereGeometry(r, w, h);
  const dome = (r) => new SphereGeometry(r, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  const metal = mergeColored([
    part(box(0.36, 0.34, 0.24), GOLD.gold, 0, 0.53, 0),
    part(box(0.3, 0.2, 0.06), GOLD.bright, 0, 0.6, -0.13),             // chest plate
    part(box(0.12, 0.12, 0.03), GOLD.deep, 0, 0.6, -0.165, 0, 0, Math.PI / 4), // emblem behind the gem
    part(box(0.4, 0.06, 0.28), GOLD.dark, 0, 0.4, 0),                  // belt
    part(box(0.08, 0.05, 0.03), GOLD.bright, 0, 0.4, -0.15),           // buckle
    part(box(0.38, 0.06, 0.26), GOLD.deep, 0, 0.36, 0),                // hips
    part(smooth(0.12), GOLD.shoulder ?? GOLD.bright, -0.24, 0.68, -0.01, 0, 0, 0, 1),   // pauldrons
    part(smooth(0.12), GOLD.shoulder ?? GOLD.bright, 0.24, 0.68, -0.01, 0, 0, 0, 1),
    part(box(0.1, 0.28, 0.1), GOLD.gold, -0.23, 0.55, -0.06, -0.6),    // arms
    part(box(0.1, 0.28, 0.1), GOLD.gold, 0.23, 0.55, -0.06, -0.6),
    part(box(0.26, 0.28, 0.12), GOLD.deep, 0, 0.56, 0.17),             // back pack
    part(new CylinderGeometry(0.045, 0.045, 0.26, 10), GOLD.bright, -0.08, 0.56, 0.24), // twin tanks
    part(new CylinderGeometry(0.045, 0.045, 0.26, 10), GOLD.bright, 0.08, 0.56, 0.24),
    part(dome(0.19), GOLD.helm ?? GOLD.bright, 0, 0.86, 0),                         // helmet
    part(new CylinderGeometry(0.2, 0.2, 0.04, 16), GOLD.deep, 0, 0.87, 0), // helmet rim
    ...(crown ? [
      part(new CylinderGeometry(0.17, 0.19, 0.07, 16, 1, true), GOLD.bright, 0, 1.0, 0),     // crown band
      ...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => part(new ConeGeometry(0.035, 0.12, 4), GOLD.bright,
        Math.sin((k / 8) * Math.PI * 2) * 0.17, 1.09, Math.cos((k / 8) * Math.PI * 2) * 0.17)),     // crown points
      part(new ConeGeometry(0.05, 0.16, 5), GOLD.bright, -0.3, 0.76, -0.01, 0, 0, Math.PI / 5), // shoulder spikes
      part(new ConeGeometry(0.05, 0.16, 5), GOLD.bright, 0.3, 0.76, -0.01, 0, 0, -Math.PI / 5),
    ] : fire || ice || bolt ? [] : [part(box(0.03, 0.1, 0.3), GOLD.gold, 0, 1.05, 0.02)]),         // crest
    ...(ice ? [
      // Camouflage patches: grey blots over the white chest, arms and back pack.
      ...[[-0.1, 0.5, -0.17, 0.13, 0.08], [0.1, 0.64, -0.17, 0.1, 0.06], [0.12, 0.47, -0.17, 0.08, 0.07], [-0.11, 0.66, -0.17, 0.06, 0.05],
        [-0.06, 0.62, 0.235, 0.14, 0.08], [0.07, 0.49, 0.235, 0.11, 0.07]]
        .map(([x, y, z, w, h], k) => part(box(w, h, 0.02), k % 2 ? GOLD.deep : GOLD.dark, x, y, z, 0, 0, k * 0.7)),
      ...[-1, 1].flatMap((sd) => [part(box(0.07, 0.1, 0.02), GOLD.dark, sd * 0.235, 0.53, -0.12, -0.6), part(box(0.08, 0.05, 0.02), GOLD.deep, sd * 0.24, 0.72, -0.1, 0, 0, sd * 0.5)]),
    ] : []),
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
    part(box(0.26, 0.055, 0.04), visor, 0, 0.84, -0.14),             // visor
    part(new IcosahedronGeometry(0.045, 0), gem, 0, 0.6, -0.18),   // chest gem
    ...(crown ? [part(new IcosahedronGeometry(0.035, 0), gem, 0, 1.02, -0.18)]          // crown jewel
      : fire || ice || bolt ? [] : [part(box(0.035, 0.035, 0.28), crestEdge, 0, 1.105, 0.02)]),           // crest edge
    ...(fire ? [
      // Crest of fire: three tongues of flame over the helmet.
      ...[[-0.06, 0.13, 0.04], [0, 0.2, -0.02], [0.06, 0.13, 0.06]].map(([x, h, z], k) => part(new ConeGeometry(0.05, h, 5), k === 1 ? 0xffd23f : 0xff6a1a, x, 1.02 + h / 2, z, -0.25)),
      // Flames on the shoulders.
      ...[-1, 1].flatMap((sd) => [part(new ConeGeometry(0.06, 0.2, 5), 0xff7a1a, sd * 0.25, 0.85, 0.02, 0.2, 0, -sd * 0.3), part(new ConeGeometry(0.035, 0.14, 5), 0xffd23f, sd * 0.25, 0.84, -0.02, 0.2, 0, -sd * 0.3)]),
      // Wings of fire on the back: three feathers each side, fanning out and up.
      ...[-1, 1].flatMap((sd) => [0, 1, 2].map((k) => partS(new ConeGeometry(0.07, 0.55 - k * 0.1, 4), [0xff4a12, 0xff8a1f, 0xffc23a][k],
        sd * (0.22 + k * 0.08), 0.72 + k * 0.05, 0.26, 1, 1, 0.25, 0.35, 0, -sd * (0.9 + k * 0.35)))),
    ] : []),
    ...(ice ? [
      // Ice crystals: a crown of shards on the helmet and clusters on the shoulders, pale blue and shining.
      ...[[-0.07, 0.14, 0.03, 0.25], [0, 0.22, -0.01, 0], [0.07, 0.15, 0.05, -0.25]].map(([x, h, z, rz]) => part(new ConeGeometry(0.035, h, 4), 0xbfeeff, x, 1.02 + h / 2, z, -0.15, 0, rz)),
      ...[-1, 1].flatMap((sd) => [[0.18, -0.35], [0.13, 0.1], [0.11, -0.8]].map(([h, rz], k) => part(new ConeGeometry(0.03, h, 4), k ? 0x9fe6ff : 0xdff7ff,
        sd * (0.24 + k * 0.03), 0.78 + h / 2 - 0.04, 0.02 - k * 0.04, 0, 0, -sd * (0.35 + rz)))),
    ] : []),
    ...(bolt ? [
      // An electric lightning bolt on the chest and a lightning crest on the helmet.
      part(box(0.04, 0.12, 0.02), 0x8af3ff, 0.025, 0.645, -0.175, 0, 0, 0.5), part(box(0.04, 0.12, 0.02), 0x8af3ff, -0.015, 0.555, -0.175, 0, 0, 0.5),
      part(box(0.08, 0.035, 0.02), 0x8af3ff, 0.005, 0.6, -0.175),
      ...[[0, 1.06, 0.06, 0.5], [0, 1.16, -0.02, -0.5], [0, 1.26, 0.04, 0.5]].map(([x, y, z, r]) => part(box(0.035, 0.13, 0.035), 0x46e6ff, x, y, z, 0, 0, r)),
      // Electric-blue rings on the shoulders.
      ...[-1, 1].map((sd) => part(new TorusGeometry(0.115, 0.014, 6, 16), 0x46e6ff, sd * 0.24, 0.7, -0.01, Math.PI / 2)),
    ] : []),
  ]);
  return { metal, glow };
}
export function goldLegGeometry(GOLD = GOLD_LOOK) {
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

// The war dog on the river stage: an orca (black and white, tall dorsal fin, tail flukes); golden for those who bought
// the golden uniform (gold with cream patches and cyan eyes). Faces -z like the dog.
export function orcaGeometry({ gold = false } = {}) {
  const dark = gold ? 0xf2c230 : 0x1b1d24, light = gold ? 0xfff1c2 : 0xf4f6f8, fin = gold ? 0xb07a0c : 0x111216, eye = gold ? 0x2be8ff : 0xf4f6f8;
  return mergeColored([
    part(new SphereGeometry(0.36, 16, 10).scale(0.66, 0.6, 1.8), dark, 0, 0.22, 0),                          // body
    part(new SphereGeometry(0.3, 14, 8).scale(0.68, 0.4, 1.6), light, 0, 0.1, -0.05),                         // white belly
    part(new SphereGeometry(0.07, 8, 6).scale(0.5, 0.6, 1.4), light, -0.2, 0.32, -0.36),                     // eye patches
    part(new SphereGeometry(0.07, 8, 6).scale(0.5, 0.6, 1.4), light, 0.2, 0.32, -0.36),
    part(ball(0.03, 6, 4), gold ? eye : 0x111111, -0.21, 0.3, -0.44), part(ball(0.03, 6, 4), gold ? eye : 0x111111, 0.21, 0.3, -0.44),
    part(new ConeGeometry(0.2, 0.75, 4).scale(0.14, 1, 1), fin, 0, 0.78, 0.1, -0.12),                       // tall dorsal fin
    part(new ConeGeometry(0.28, 0.5, 4).scale(1.4, 0.12, 0.8), fin, 0, 0.18, 0.86, Math.PI / 2),              // tail flukes
    part(new ConeGeometry(0.12, 0.4, 4).scale(1.5, 1, 0.15), fin, -0.3, 0.06, -0.15, 0.3, 0, -1.25),         // flippers
    part(new ConeGeometry(0.12, 0.4, 4).scale(1.5, 1, 0.15), fin, 0.3, 0.06, -0.15, 0.3, 0, 1.25),
  ]);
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

// The war dog (the player's pet): the same hound shape, healthy brown fur, dark eyes and a blue army vest and collar.
export const petGeometry = () => dogGeometry({ fur: 0xa8743f, dark: 0x6b4423, bone: 0xf0e6d2, eye: 0x1b1b1b, glow: 0x2f6fde, mouth: 0xc0505a });
// The war dog for those who bought the golden uniform: polished gold with cyan eyes and collar, like the armor's visor.
export const goldPetGeometry = () => dogGeometry({ fur: 0xf2c230, dark: 0xb07a0c, bone: 0xfff1c2, eye: 0x2be8ff, glow: 0x2be8ff, mouth: 0x7a4b00, nose: 0x5a3a00 });

// The war dog's gear for each specialization (PET_SPECS), drawn over the dog in its own colors, so it shows the same
// on the brown and on the golden dog. Ataque: red vest with spikes and a spiked collar; Resgate: white vest with red
// crosses and a medic pack; Farejador: yellow vest, pack and head lamp; Guarda: blue armor plates and a steel helmet.
export function petGearGeometry(spec) {
  const vest = (color) => [
    partS(ball(0.21, 10, 7), color, 0, 0.58, -0.18, 0.98, 0.95, 1.15), // body of the vest over the chest
    part(box(0.36, 0.04, 0.32), color, 0, 0.7, -0.06),                  // over the back
  ];
  if (spec === 'attack') return mergeColored([
    ...vest(0xc8202a),
    part(box(0.37, 0.03, 0.05), 0x1b1b1b, 0, 0.72, -0.2), part(box(0.37, 0.03, 0.05), 0x1b1b1b, 0, 0.72, 0.04),
    ...[-0.24, -0.12, 0, 0.12].map((z) => part(new ConeGeometry(0.03, 0.12, 4), 0xd9d9d9, 0, 0.79, z)),
    part(new TorusGeometry(0.12, 0.03, 5, 10), 0x1b1b1b, 0, 0.7, -0.42, 0.75),
    ...[-1, 1].map((k) => part(new ConeGeometry(0.02, 0.08, 4), 0xd9d9d9, k * 0.12, 0.72, -0.42, 0, 0, -k * 1.4)),
  ]);
  if (spec === 'rescue') return mergeColored([
    ...vest(0xf4f4f4),
    part(box(0.05, 0.02, 0.16), 0xe02424, 0, 0.73, -0.1), part(box(0.16, 0.02, 0.05), 0xe02424, 0, 0.73, -0.1),
    part(box(0.02, 0.16, 0.05), 0xe02424, 0.215, 0.58, -0.18), part(box(0.02, 0.05, 0.16), 0xe02424, 0.215, 0.58, -0.18),
    part(box(0.02, 0.16, 0.05), 0xe02424, -0.215, 0.58, -0.18), part(box(0.02, 0.05, 0.16), 0xe02424, -0.215, 0.58, -0.18),
    part(box(0.22, 0.14, 0.16), 0xf4f4f4, 0, 0.8, 0.12),             // medic pack
    part(box(0.04, 0.02, 0.1), 0xe02424, 0, 0.875, 0.12), part(box(0.1, 0.02, 0.04), 0xe02424, 0, 0.875, 0.12),
  ]);
  if (spec === 'sniffer') return mergeColored([
    ...vest(0xf2c21b),
    part(box(0.37, 0.03, 0.04), 0x3a3a3a, 0, 0.72, -0.12),
    part(box(0.24, 0.16, 0.2), 0x6b5a2e, 0, 0.8, 0.1),               // pack
    part(box(0.25, 0.04, 0.05), 0x4a3f20, 0, 0.9, 0.1),
    part(tube(0.025, 0.025, 0.26, 6), 0x9a9a9a, 0.14, 0.86, 0.16, 0.3), // antenna
    part(new TorusGeometry(0.1, 0.02, 4, 10), 0x3a3a3a, 0, 0.88, -0.52, 1.4), // head strap
    part(tube(0.035, 0.03, 0.05, 8), 0xfff6a0, 0, 0.93, -0.6, 1.5),  // lamp
  ]);
  if (spec === 'guard') return mergeColored([
    ...vest(0x2f5fd0),
    part(box(0.3, 0.05, 0.12), 0xaeb8c6, 0, 0.75, -0.24), part(box(0.3, 0.05, 0.12), 0xaeb8c6, 0, 0.75, -0.08),
    part(box(0.28, 0.05, 0.12), 0xaeb8c6, 0, 0.74, 0.08),
    partS(ball(0.14, 10, 6), 0x8f9aab, 0, 0.88, -0.54, 1.05, 0.55, 1.1), // helmet
    part(box(0.2, 0.03, 0.04), 0x2f5fd0, 0, 0.92, -0.62),
    part(box(0.04, 0.16, 0.18), 0xaeb8c6, 0.22, 0.55, -0.2), part(box(0.04, 0.16, 0.18), 0xaeb8c6, -0.22, 0.55, -0.2),
  ]);
  return null;
}
