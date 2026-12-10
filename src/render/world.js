// Static scenery for one level: road, sand, barriers, finish line and decorations.
import {
  PlaneGeometry, Mesh, MeshLambertMaterial, MeshBasicMaterial, CanvasTexture, RepeatWrapping, SRGBColorSpace,
  InstancedMesh, Object3D, Group, BufferGeometry, BufferAttribute, Points, PointsMaterial,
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

// Falling snow: flakes in a box that follows the camera, drifting down and sideways; out of the box, back to the top.
function snowfall(group, track) {
  const N = 700, W = 34, H = 16, D = 60;
  const pos = new Float32Array(N * 3), seed = new Float32Array(N);
  const rng = createRng(19);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (rng.next() - 0.5) * W;
    pos[i * 3 + 1] = rng.next() * H;
    pos[i * 3 + 2] = -rng.next() * D;
    seed[i] = rng.next() * Math.PI * 2;
  }
  const geo = track(new BufferGeometry());
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.8)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  const sprite = track(new CanvasTexture(c));
  const points = new Points(geo, track(new PointsMaterial({ size: 0.32, map: sprite, transparent: true, depthWrite: false, color: 0xffffff })));
  points.frustumCulled = false;
  group.add(points);
  let t = 0;
  return (dt, camera) => {
    t += dt;
    for (let i = 0; i < N; i++) {
      let y = pos[i * 3 + 1] - dt * (1.4 + (seed[i] % 1) * 0.8);
      if (y < 0) y += H;
      pos[i * 3 + 1] = y;
      pos[i * 3] += Math.sin(t * 1.3 + seed[i]) * dt * 0.6;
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

  const roadTex = track(river ? waterTexture() : theme === 'snow' ? snowRoadTexture() : roadTexture());
  roadTex.repeat.set(1, len / (theme === 'snow' ? 14 : 7));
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

  const snow = theme === 'snow' ? snowfall(group, track) : null;

  scene.add(group);
  return {
    // The river flows toward the camera; on the snow scenery, flakes keep falling around the camera.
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
