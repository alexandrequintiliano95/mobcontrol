// Static scenery for one level: road, sand, barriers, finish line and decorations.
import {
  PlaneGeometry, Mesh, MeshLambertMaterial, MeshBasicMaterial, CanvasTexture, RepeatWrapping, SRGBColorSpace,
  InstancedMesh, Object3D, Group, Color, BufferGeometry, BufferAttribute, Points, PointsMaterial,
} from 'three';
import { ROAD_HALF } from '../config.js';
import { createRng } from '../rng.js';
import { rockGeometry, cactusGeometry, wreckGeometry, barrierGeometry, ruinGeometry, rubbleGeometry, pineGeometry, treeGeometry, sandbagGeometry, crateGeometry } from './geometry.js';

function roadTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#4a4a4f';
  ctx.fillRect(0, 0, 128, 128);
  const rng = createRng(5);
  for (let i = 0; i < 700; i++) {
    const v = 60 + Math.floor(rng.next() * 30);
    ctx.fillStyle = `rgb(${v},${v},${v + 4})`;
    ctx.fillRect(rng.next() * 128, rng.next() * 128, 1.5, 1.5);
  }
  ctx.fillStyle = '#f4f1e8';
  ctx.fillRect(62, 0, 4, 64); // dashed center line
  ctx.fillRect(3, 0, 3, 128); // edge lines
  ctx.fillRect(122, 0, 3, 128);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// Snow scenery (Operations 51-100): fresh snow on the road, drawn at a higher resolution than the asphalt so it stays
// smooth: soft drifts in blue-white, glints of light and wavy snowbanks along the edges instead of painted lines.
function snowRoadTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  const rng = createRng(7);
  // Base: white with a faint cool tint.
  ctx.fillStyle = '#eef3f8';
  ctx.fillRect(0, 0, S, S);
  // Soft drifts: big blurred blobs of light blue shade and pure white, drawn three times across the seam (tiles cleanly).
  // Stretched along the road, so they read as wind-blown snow and not as spots.
  const blob = (x, y, r, color) => {
    for (const dy of [-S, 0, S]) {
      ctx.save();
      ctx.translate(x, y + dy);
      ctx.scale(1, 3);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.restore();
    }
  };
  for (let i = 0; i < 22; i++) blob(rng.next() * S, rng.next() * S, 10 + rng.next() * 16, 'rgba(176,196,222,0.16)');
  for (let i = 0; i < 16; i++) blob(rng.next() * S, rng.next() * S, 10 + rng.next() * 14, 'rgba(255,255,255,0.6)');
  // Glints: tiny bright points, some with a little cross of light.
  for (let i = 0; i < 260; i++) {
    const x = rng.next() * S, y = rng.next() * S;
    ctx.fillStyle = rng.chance(0.75) ? 'rgba(255,255,255,1)' : 'rgba(190,215,245,0.9)';
    ctx.fillRect(x, y, 1.5, 1.5);
    if (rng.chance(0.08)) { ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(x - 2, y + 0.5, 5.5, 0.6); ctx.fillRect(x + 0.5, y - 2, 0.6, 5.5); }
  }
  // Snowbanks along both edges: wavy, white on top with a blue shadow on the road side.
  for (const side of [0, 1]) {
    ctx.beginPath();
    const edge = side ? S : 0, dir = side ? -1 : 1;
    ctx.moveTo(edge, 0);
    for (let y = 0; y <= S; y += 4) ctx.lineTo(edge + dir * (13 + 4 * Math.sin((y / S) * Math.PI * 6) + 2 * Math.sin((y / S) * Math.PI * 14)), y);
    ctx.lineTo(edge, S);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(110,140,180,0.6)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetX = dir * 3;
    ctx.fill();
    ctx.shadowColor = 'transparent';
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// Forest scenery (Operations 101-150): a dirt trail through the woods. Brown earth with darker ruts of mud, pebbles,
// fallen leaves in autumn colors, and grass and moss creeping in from both edges.
function forestRoadTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  const rng = createRng(23);
  ctx.fillStyle = '#7a5a3a';
  ctx.fillRect(0, 0, S, S);
  const smear = (x, y, r, color, stretch = 2.5) => {
    for (const dy of [-S, 0, S]) {
      ctx.save(); ctx.translate(x, y + dy); ctx.scale(1, stretch);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.restore();
    }
  };
  // Lighter dry earth and darker damp patches.
  for (let i = 0; i < 24; i++) smear(rng.next() * S, rng.next() * S, 12 + rng.next() * 20, 'rgba(160,122,82,0.35)');
  for (let i = 0; i < 18; i++) smear(rng.next() * S, rng.next() * S, 10 + rng.next() * 18, 'rgba(70,48,28,0.35)');
  // Earth grain.
  for (let i = 0; i < 900; i++) {
    const v = rng.next();
    ctx.fillStyle = v < 0.5 ? 'rgba(60,40,22,0.5)' : 'rgba(170,135,95,0.5)';
    ctx.fillRect(rng.next() * S, rng.next() * S, 1.5, 1.5);
  }
  // Pebbles: small grey stones with a light top.
  for (let i = 0; i < 18; i++) {
    const x = 20 + rng.next() * (S - 40), y = rng.next() * S, r = 1.2 + rng.next() * 2.2;
    ctx.fillStyle = '#8d8780'; ctx.beginPath(); ctx.ellipse(x, y, r * 1.3, r, rng.next() * 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(220,215,205,0.7)'; ctx.fillRect(x - r * 0.5, y - r * 0.6, r * 0.8, r * 0.4);
  }
  // Fallen leaves: little rotated ovals in orange, red, yellow and dull green, with a darker midrib.
  const leafColors = ['#d9822b', '#c0392b', '#e6b33a', '#8a6d2c', '#6f8a3a', '#b8561f'];
  for (let i = 0; i < 32; i++) {
    const x = 16 + rng.next() * (S - 32), y = rng.next() * S, a = rng.next() * Math.PI, l = 3 + rng.next() * 3;
    for (const dy of [-S, 0, S]) {
      ctx.save(); ctx.translate(x, y + dy); ctx.rotate(a);
      ctx.fillStyle = leafColors[Math.floor(rng.next() * leafColors.length)];
      ctx.beginPath(); ctx.ellipse(0, 0, l, l * 0.45, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(60,35,15,0.5)'; ctx.fillRect(-l, -0.3, l * 2, 0.6);
      ctx.restore();
    }
  }
  // Grass and moss creeping in from the edges: a wavy green band, then blades of grass sticking out.
  for (const side of [0, 1]) {
    const edge = side ? S : 0, dir = side ? -1 : 1;
    ctx.beginPath(); ctx.moveTo(edge, 0);
    for (let y = 0; y <= S; y += 4) ctx.lineTo(edge + dir * (12 + 5 * Math.sin((y / S) * Math.PI * 4) + 3 * Math.sin((y / S) * Math.PI * 18)), y);
    ctx.lineTo(edge, S); ctx.closePath();
    ctx.fillStyle = '#4f7a2e'; ctx.fill();
    for (let i = 0; i < 120; i++) {
      const y = rng.next() * S, x = edge + dir * (8 + rng.next() * 14);
      ctx.strokeStyle = rng.chance(0.5) ? '#6c9c3a' : '#3f6624';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dir * (2 + rng.next() * 5), y - 2 + rng.next() * 4); ctx.stroke();
    }
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// Military base scenery (Operations 151-200): a concrete runway made of slabs with dark joints, cracks, oil stains,
// tire skid marks, stenciled yellow markings in the middle and black-and-yellow hazard stripes along the edges.
function baseRoadTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  const rng = createRng(29);
  ctx.fillStyle = '#9a9890';
  ctx.fillRect(0, 0, S, S);
  // Slabs: each one a slightly different shade, with a dark joint around it.
  const cols = 4, rows = 2, w = S / cols, h = S / rows;
  for (let cx = 0; cx < cols; cx++) for (let cy = 0; cy < rows; cy++) {
    const v = 140 + Math.floor(rng.next() * 22);
    ctx.fillStyle = `rgb(${v},${v - 2},${v - 8})`;
    ctx.fillRect(cx * w + 1, cy * h + 1, w - 2, h - 2);
  }
  ctx.fillStyle = 'rgba(55,55,50,0.8)';
  for (let cx = 0; cx <= cols; cx++) ctx.fillRect(cx * w - 1, 0, 2, S);
  for (let cy = 0; cy <= rows; cy++) ctx.fillRect(0, cy * h - 1, S, 2);
  // Concrete grain.
  for (let i = 0; i < 1100; i++) {
    ctx.fillStyle = rng.chance(0.5) ? 'rgba(90,88,82,0.35)' : 'rgba(210,208,200,0.35)';
    ctx.fillRect(rng.next() * S, rng.next() * S, 1.5, 1.5);
  }
  // Cracks: thin zig-zag lines.
  ctx.strokeStyle = 'rgba(50,50,45,0.6)'; ctx.lineWidth = 1;
  for (let i = 0; i < 6; i++) {
    let x = 30 + rng.next() * (S - 60), y = rng.next() * S;
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let k = 0; k < 6; k++) { x += -8 + rng.next() * 16; y += 4 + rng.next() * 8; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  // Oil stains: dark soft blots.
  for (let i = 0; i < 5; i++) {
    const x = 40 + rng.next() * (S - 80), y = rng.next() * S, r = 8 + rng.next() * 12;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(30,28,25,0.55)'); g.addColorStop(1, 'rgba(30,28,25,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Skid marks: pairs of dark streaks.
  for (let i = 0; i < 2; i++) {
    const x = 50 + rng.next() * (S - 100), y = rng.next() * (S - 70);
    ctx.fillStyle = 'rgba(35,35,32,0.35)';
    ctx.fillRect(x, y, 4, 60); ctx.fillRect(x + 14, y + 4, 4, 56);
  }
  // Center markings: a long yellow dash with a chevron, stenciled (a bit worn).
  ctx.fillStyle = 'rgba(232,186,40,0.85)';
  ctx.fillRect(S / 2 - 3, 20, 6, 70);
  ctx.beginPath(); ctx.moveTo(S / 2 - 14, 150); ctx.lineTo(S / 2, 136); ctx.lineTo(S / 2 + 14, 150); ctx.lineTo(S / 2 + 14, 158); ctx.lineTo(S / 2, 144); ctx.lineTo(S / 2 - 14, 158); ctx.closePath(); ctx.fill();
  for (let i = 0; i < 120; i++) { ctx.fillStyle = 'rgba(150,148,140,0.8)'; ctx.fillRect(S / 2 - 16 + rng.next() * 32, rng.next() * S, 1.5, 1.5); }
  // Hazard stripes on both edges: black and yellow, diagonal.
  for (const side of [0, 1]) {
    const x0 = side ? S - 16 : 4;
    ctx.save();
    ctx.beginPath(); ctx.rect(x0, 0, 12, S); ctx.clip();
    ctx.fillStyle = '#e8b81f'; ctx.fillRect(x0, 0, 12, S);
    ctx.fillStyle = '#1d1d1d';
    for (let y = -24; y < S + 24; y += 16) {
      ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + 12, y - 12); ctx.lineTo(x0 + 12, y - 4); ctx.lineTo(x0, y + 8); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// Weather around the camera: particles in a box that follows it, falling and swaying; out of the box, back to the top.
// Snow (white flakes), forest (autumn leaves that sway more and fall slowly) and military base (grey ash drifting).
const WEATHER = {
  snow: { n: 700, size: 0.32, fall: [1.4, 2.2], sway: 0.6, colors: [0xffffff], opacity: 1 },
  // Operation 9: a snowstorm. More flakes, falling faster and blown across the road in gusts (no fog: the owner found
  // fog close to the squad ugly).
  blizzard: { n: 1000, size: 0.75, fall: [4, 7], sway: 0.5, wind: [7, 14], streak: true, colors: [0xffffff, 0xa9c3df, 0x7fa3ca], opacity: 0.95 },
  forest: { n: 160, size: 0.38, fall: [0.6, 1.1], sway: 1.6, colors: [0xd9822b, 0xc0392b, 0xe6b33a, 0xb8561f, 0x8a6d2c], opacity: 1, leaf: true },
  base: { n: 220, size: 0.22, fall: [0.3, 0.6], sway: 0.9, colors: [0x8d8a82, 0x6e6b64, 0xb0aca2], opacity: 0.8 },
};
function weather(group, track, kind) {
  const o = WEATHER[kind];
  const N = o.n, W = 34, H = 16, D = 60;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), seed = new Float32Array(N);
  const rng = createRng(19);
  const color = new Color();
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (rng.next() - 0.5) * W;
    pos[i * 3 + 1] = rng.next() * H;
    pos[i * 3 + 2] = -rng.next() * D;
    seed[i] = rng.next() * Math.PI * 2;
    color.setHex(o.colors[Math.floor(rng.next() * o.colors.length)]);
    col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b;
  }
  const geo = track(new BufferGeometry());
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setAttribute('color', new BufferAttribute(col, 3));
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const ctx = c.getContext('2d');
  if (o.leaf) {
    // A leaf: a pointed oval with a midrib (tinted by each particle's color).
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(16, 16, 14, 7, 0.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(5, 9); ctx.lineTo(27, 23); ctx.stroke();
  } else if (o.streak) {
    // A flake blown by the wind: a slanted dash that fades at the tail.
    const g = ctx.createLinearGradient(2, 9, 30, 23);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.7, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,1)');
    ctx.strokeStyle = g; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(3, 9.5); ctx.lineTo(28, 22); ctx.stroke();
  } else {
    const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.8)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
  }
  const sprite = track(new CanvasTexture(c));
  const points = new Points(geo, track(new PointsMaterial({ size: o.size, map: sprite, transparent: true, opacity: o.opacity, depthWrite: false, vertexColors: true, alphaTest: o.leaf ? 0.3 : 0 })));
  points.frustumCulled = false;
  group.add(points);
  let t = 0;
  const [f0, f1] = o.fall;
  return (dt, camera) => {
    t += dt;
    const gust = o.wind ? o.wind[0] + (o.wind[1] - o.wind[0]) * (0.5 + 0.5 * Math.sin(t * 1.4)) ** 2 : 0;
    for (let i = 0; i < N; i++) {
      let y = pos[i * 3 + 1] - dt * (f0 + (seed[i] % 1) * (f1 - f0));
      if (y < 0) y += H;
      pos[i * 3 + 1] = y;
      pos[i * 3] += Math.sin(t * 1.3 + seed[i]) * dt * o.sway + gust * dt;
      if (pos[i * 3] > W / 2) pos[i * 3] -= W; else if (pos[i * 3] < -W / 2) pos[i * 3] += W;
    }
    geo.attributes.position.needsUpdate = true;
    if (camera) points.position.set(camera.position.x, 0, camera.position.z + 6);
  };
}

// River stage: blue water with light ripples (scrolled by tick() so it flows).
function waterTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2f7fc4';
  ctx.fillRect(0, 0, 128, 128);
  const rng = createRng(11);
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = rng.chance(0.5) ? 'rgba(255,255,255,0.35)' : 'rgba(20,70,130,0.5)';
    ctx.fillRect(rng.next() * 128, rng.next() * 128, 6 + rng.next() * 18, 1.5);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

function checkerTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 16;
  const ctx = c.getContext('2d');
  for (let x = 0; x < 8; x++) for (let y = 0; y < 2; y++) {
    ctx.fillStyle = (x + y) % 2 ? '#111' : '#f5f5f5';
    ctx.fillRect(x * 8, y * 8, 8, 8);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export function buildWorld(scene, level) {
  const group = new Group();
  // Odd operations run through the desert, even ones through a ruined city.
  // Scenery of the operation (see themeOf in level.js); the river stage has its own.
  const river = !!level.bonus;
  const theme = river ? 'river' : level.theme ?? (level.number % 2 === 0 ? 'city' : 'desert');
  const city = theme === 'city';
  const GROUND = { river: 0x5f9e4a, city: 0x8b8780, desert: 0xe0b872, snow: 0xeef3f8, forest: 0x3f6b2e, base: 0x8a8a66 };
  const start = -30, end = level.length + 60, len = end - start;
  const disposables = [];
  const track = (o) => { disposables.push(o); return o; };

  const ROADS = { snow: snowRoadTexture, forest: forestRoadTexture, base: baseRoadTexture };
  const roadTex = track(river ? waterTexture() : (ROADS[theme] ?? roadTexture)());
  roadTex.repeat.set(1, len / (ROADS[theme] ? 14 : 7));
  const road = new Mesh(track(new PlaneGeometry(ROAD_HALF * 2 + 0.4, len)), track(new MeshLambertMaterial({ map: roadTex })));
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0, -(start + len / 2));
  group.add(road);

  const sand = new Mesh(track(new PlaneGeometry(240, len + 120)), track(new MeshLambertMaterial({ color: GROUND[theme] ?? GROUND.desert })));
  sand.rotation.x = -Math.PI / 2;
  sand.position.set(0, -0.02, -(start + len / 2));
  group.add(sand);

  const finishTex = track(checkerTexture());
  for (const z of [0, level.length]) {
    const line = new Mesh(track(new PlaneGeometry(ROAD_HALF * 2, 1)), track(new MeshBasicMaterial({ map: finishTex })));
    line.rotation.x = -Math.PI / 2;
    line.position.set(0, 0.01, -z);
    group.add(line);
  }

  const dummy = new Object3D();
  const material = track(new MeshLambertMaterial({ vertexColors: true }));

  // Concrete barriers along both edges.
  const segCount = Math.ceil(len / 4);
  const barriers = new InstancedMesh(track(barrierGeometry()), material, segCount * 2);
  for (let i = 0; i < segCount; i++) {
    for (const side of [-1, 1]) {
      dummy.position.set(side * (ROAD_HALF + 0.35), 0, -(start + i * 4 + 2));
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      barriers.setMatrixAt(i * 2 + (side > 0 ? 1 : 0), dummy.matrix);
    }
  }
  group.add(barriers);

  // Decorations scattered on the sand.
  const rng = createRng(level.number * 31 + 3);
  const kinds = theme === 'snow'
    ? [
      { geometry: pineGeometry(true), every: 2.6, scale: [0.9, 1.8], far: true },
      { geometry: rockGeometry(), every: 6, scale: [0.6, 1.6] },
    ]
    : theme === 'forest'
    ? [
      { geometry: treeGeometry(), every: 1.8, scale: [1, 2], far: true },
      { geometry: pineGeometry(false), every: 3.5, scale: [1, 1.8], far: true },
      { geometry: rockGeometry(), every: 8, scale: [0.6, 1.4] },
    ]
    : theme === 'base'
    ? [
      { geometry: sandbagGeometry(), every: 6, scale: [1, 1.3], near: true },
      { geometry: crateGeometry(), every: 5, scale: [0.8, 1.4] },
      { geometry: wreckGeometry(), every: 22, scale: [1, 1.2], near: true },
    ]
    : river
    ? [
      { geometry: rockGeometry(), every: 3, scale: [0.6, 2.4] },
      { geometry: rockGeometry(), every: 9, scale: [2.5, 4], far: true },
    ]
    : city
    ? [
      { geometry: ruinGeometry(), every: 4.5, scale: [1.2, 2.6], far: true },
      { geometry: rubbleGeometry(), every: 3, scale: [0.8, 1.8] },
      { geometry: wreckGeometry(), every: 18, scale: [1, 1.2], near: true },
    ]
    : [
      { geometry: rockGeometry(), every: 3.5, scale: [0.6, 2.2] },
      { geometry: cactusGeometry(), every: 6, scale: [0.8, 1.6] },
      { geometry: wreckGeometry(), every: 28, scale: [1, 1.2], near: true },
    ];
  for (const k of kinds) {
    const count = Math.floor(len / k.every);
    const mesh = new InstancedMesh(track(k.geometry), material, count);
    for (let i = 0; i < count; i++) {
      const side = rng.chance(0.5) ? -1 : 1;
      const dist = k.near ? rng.range(ROAD_HALF + 2, ROAD_HALF + 6) : k.far ? rng.range(ROAD_HALF + 5, 30) : rng.range(ROAD_HALF + 1.6, 40);
      const s = rng.range(k.scale[0], k.scale[1]);
      dummy.position.set(side * dist, 0, -(start + rng.next() * len));
      dummy.rotation.set(0, rng.range(0, Math.PI * 2), 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    dummy.scale.set(1, 1, 1);
    group.add(mesh);
  }

  const snow = WEATHER[theme] ? weather(group, track, theme === 'snow' && level.surprise ? 'blizzard' : theme) : null;

  scene.add(group);
  return {
    // The river flows toward the camera; snow, leaves or ash keep falling around the camera on the newer scenery.
    tick(dt, camera) {
      if (river) roadTex.offset.y -= dt * 0.6;
      snow?.(dt, camera);
    },
    dispose() {
      scene.remove(group);
      for (const d of disposables) d.dispose?.();
    },
  };
}
