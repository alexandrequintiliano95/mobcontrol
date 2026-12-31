// Explosions, zombie goo, recruit rings, floating numbers and camera shake.
import {
  InstancedMesh, BoxGeometry, CircleGeometry, RingGeometry, MeshBasicMaterial, Object3D, Color, DynamicDrawUsage,
  SphereGeometry, AdditiveBlending, NormalBlending, Mesh, MeshLambertMaterial,
} from 'three';
import { createLabel } from './labels.js';
import { AIR_STRIKE } from '../config.js';
import { jetGeometry } from './geometry.js';

const CAP = { blasts: 30, particles: 700, goo: 200, rings: 40, texts: 10 };
const FIRE = [0xffd34d, 0xff9f1c, 0xff6b2c, 0x6b6b6b];
const GOO = [0x7fbf4d, 0x5c9a32, 0xa6d96a];
// The jet of the air strike: speed and start from AIR_STRIKE, the same the rules use, so zombies die with the bombs.
const JET = { ...AIR_STRIKE, height: 7 };

function instanced(geometry, material, count, color = true) {
  const m = new InstancedMesh(geometry, material, count);
  m.instanceMatrix.setUsage(DynamicDrawUsage);
  m.frustumCulled = false;
  m.count = 0;
  if (color) m.setColorAt(0, new Color(1, 1, 1));
  return m;
}

export function createEffects(scene, game = null) {
  const particleMesh = instanced(new BoxGeometry(0.16, 0.16, 0.16), new MeshBasicMaterial(), CAP.particles);
  const gooMesh = instanced(new CircleGeometry(0.45, 10).rotateX(-Math.PI / 2), new MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false }), CAP.goo);
  const ringMesh = instanced(new RingGeometry(0.35, 0.5, 20).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0xffe14d, transparent: true, opacity: 0.85, depthWrite: false }), CAP.rings, false);
  const blastMesh = instanced(new SphereGeometry(1, 12, 8), new MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.35, blending: AdditiveBlending, depthWrite: false }), CAP.blasts, false);
  const meshes = [particleMesh, gooMesh, ringMesh, blastMesh];
  // On snow an additive glow on the white road vanishes: the explosion flash is drawn solid instead.
  if (game?.level?.theme === 'snow') { blastMesh.material.blending = NormalBlending; blastMesh.material.opacity = 0.55; }
  const blasts = [];
  // Holiday party (New Year): every explosion also throws coloured fireworks sparks, and rockets burst in the sky.
  const PARTY = [0xff3b5c, 0xffd23f, 0x3be8ff, 0x7dff6b, 0xc56bff, 0xffffff, 0xff8a2a];
  let partyIn = 0.4;
  const blast = (x, z, size) => {
    if (blasts.length >= CAP.blasts) blasts.shift();
    blasts.push({ x, z: -z, size, life: 0.35 });
    if (game?.party) burst(x, z, 14, PARTY, 1.1, 1.2);
  };
  for (const m of meshes) scene.add(m);

  const particles = [], goo = [], rings = [];
  const texts = Array.from({ length: CAP.texts }, () => {
    const l = createLabel({ width: 256, height: 128, worldHeight: 1.2 });
    l.sprite.visible = false;
    scene.add(l.sprite);
    return { label: l, life: 0 };
  });
  let textIndex = 0;
  const d = new Object3D();
  const color = new Color();
  const fx = { shake: 0, rocketBudget: 4 };
  // The air strike: a jet and its shadow cross the road from behind the squad, and the bombs go off along its path.
  const jetMat = new MeshLambertMaterial({ vertexColors: true });
  const jet = new Mesh(jetGeometry(), jetMat);
  jet.scale.setScalar(1.7);
  const jetShadow = new Mesh(jet.geometry, new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }));
  jetShadow.scale.set(2.2, 0.01, 2.2);
  jet.visible = jetShadow.visible = false;
  scene.add(jet, jetShadow);
  const later = []; // { in: seconds, do }
  let jetAt = null;

  function burst(x, z, count, palette, power = 1, y = 0.6) {
    for (let i = 0; i < count; i++) {
      if (particles.length >= CAP.particles) particles.shift();
      const a = Math.random() * Math.PI * 2, s = (1.5 + Math.random() * 4) * power;
      particles.push({
        x, y, z: -z,
        vx: Math.cos(a) * s, vy: (2 + Math.random() * 5) * power, vz: Math.sin(a) * s,
        life: 0.5 + Math.random() * 0.5, max: 1, size: (0.6 + Math.random()) * power,
        color: palette[Math.floor(Math.random() * palette.length)],
      });
    }
  }

  function floatText(x, z, text, fg) {
    const t = texts[textIndex++ % texts.length];
    t.label.set(text, fg);
    t.label.sprite.position.set(x, 2.2, -z);
    t.label.sprite.visible = true;
    t.life = 1.1;
  }

  fx.handle = (e) => {
    switch (e.type) {
      case 'barrelDestroyed':
        if (e.cage) { burst(e.x, e.z, 60, [0xffd23f, 0xfff6c2, 0xf2b705, 0xffffff], 1.5, 1.4); fx.shake = Math.max(fx.shake, 0.35); }
        burst(e.x, e.z, 45, FIRE, 1.2);
        blast(e.x, e.z, 1.8);
        fx.shake = Math.max(fx.shake, 0.3);
        break;
      case 'barrelGone':
        burst(e.x, e.z, 14, [0xcfcfcf, 0x8a8a8a, 0xffffff], 0.7);
        break;
      case 'barrelCrash':
        burst(e.x, e.z, 50, FIRE, 1.3);
        blast(e.x, e.z, 2.2);
        fx.shake = Math.max(fx.shake, 0.6);
        break;
      case 'bossKilled':
        burst(e.x, e.z, 160, FIRE, 2.4, 2);
        blast(e.x, e.z, 6);
        fx.shake = Math.max(fx.shake, 0.9);
        break;
      // Operation 5: it goes down like any beaten boss, then gets up in a burst of fire and embers.
      case 'bossFell':
        burst(e.x, e.z, 90, FIRE, 2, 1.6);
        blast(e.x, e.z, 4);
        fx.shake = Math.max(fx.shake, 0.7);
        break;
      case 'bossRose':
        burst(e.x, e.z, 120, [0xff2a1a, 0xff7a1a, 0xffd34d, 0x3a0a0a], 2.2, 1.8);
        blast(e.x, e.z, 5);
        if (rings.length >= CAP.rings) rings.shift();
        rings.push({ x: e.x, z: -e.z, life: 0.5 });
        fx.shake = Math.max(fx.shake, 1);
        break;
      case 'zombieKilled':
        burst(e.x, e.z, 6, GOO, 0.6);
        // No goo stain left on the road (the owner asked to remove it): only the quick splash above.
        break;
      // War dog abilities (see PET_SPECS): each with its own colors.
      case 'petRescue':
        burst(e.x, e.z, 26, [0xffffff, 0xff3b3b, 0x7dff9a], 0.8, 1);
        floatText(e.x, e.z, `+${e.count} RESGATADOS`, '#7dff9a');
        break;
      case 'petDefuse':
        burst(e.x, e.z, 18, [0xffd23f, 0xfff4b0, 0x9a8a5a], 0.7, 0.4);
        // A cleaned puddle just vanishes (the owner found the text and the ring confusing next to the dog's other
        // puddles); a defused mine keeps them.
        if (!e.mine) break;
        if (rings.length >= CAP.rings) rings.shift();
        rings.push({ x: e.x, z: -e.z, life: 0.5 });
        floatText(e.x, e.z, 'MINA DESARMADA', '#ffd23f');
        break;
      case 'petFind':
        burst(e.x, e.z, 34, [0xffd23f, 0xffffff, 0xffb000], 1, 1.2);
        floatText(e.x, e.z, e.kind === 'coins' ? (e.coins ? `ACHOU ${e.coins} MOEDAS!` : 'ACHOU MOEDAS!') : `ACHOU ${e.label ?? 'UM ITEM'}!`, '#ffd23f');
        break;
      case 'petGuard':
        burst(e.x, e.z, 22, [0x5ab0ff, 0xd8ecff, 0x9fb4c7], 0.9, 0.9);
        floatText(e.x, e.z, e.what === 'bite' ? 'MORDIDA BLOQUEADA' : 'GUARDA!', '#5ab0ff');
        break;
      case 'zombieExploded':
        burst(e.x, e.z, 40, FIRE, 1.2);
        blast(e.x, e.z, 1.6);
        fx.shake = Math.max(fx.shake, 0.35);
        break;
      case 'tankJoined':
        burst(e.x, e.z, 30, [0x556b2f, 0xffd34d, 0xffffff], 1.2);
        if (rings.length >= CAP.rings) rings.shift();
        rings.push({ x: e.x, z: -e.z, life: 0.5 });
        break;
      case 'tankShot':
        // Muzzle flash and smoke at the cannon mouth.
        burst(e.x, e.z + 0.8, 14, [0xfff1a8, 0xffb13b, 0xff7a1a], 0.7, 0.6);
        burst(e.x, e.z + 0.6, 6, [0x8a8a8a, 0x5c5c5c], 0.4, 0.4);
        fx.shake = Math.max(fx.shake, 0.12);
        break;
      case 'tankPunched':
        // Metal sparks when the boss hits the tank.
        burst(e.x, e.z, 10, [0xffffff, 0xffd34d, 0x6d7178], 0.9, 0.9);
        fx.shake = Math.max(fx.shake, 0.2);
        break;
      case 'rocketBlast':
        // Many rockets can land at once with a big squad: only the first few each frame get the full show.
        if (fx.rocketBudget <= 0) break;
        fx.rocketBudget--;
        burst(e.x, e.z, 18, FIRE, 0.9);
        burst(e.x, e.z, 5, [0x7a7a7a, 0x4d4d4d], 0.5, 0.4);
        blast(e.x, e.z, (e.r ?? 1.6) * 0.9);
        fx.shake = Math.max(fx.shake, 0.08);
        break;
      case 'tankBlast':
        burst(e.x, e.z, 36, FIRE, 1.3);
        blast(e.x, e.z, e.r ?? 2.6);
        fx.shake = Math.max(fx.shake, 0.25);
        break;
      case 'tankDestroyed':
        burst(e.x, e.z, 80, FIRE, 1.8, 1);
        blast(e.x, e.z, 3);
        fx.shake = Math.max(fx.shake, 0.8);
        break;
      case 'shieldBroken':
        burst(e.x, e.z, 14, [0x9fb4c7, 0x6d7178, 0xffffff], 0.8);
        break;
      case 'bossSummon':
        burst(e.x, e.z, 30, GOO, 1.4, 1.5);
        break;
      case 'soldierKilled':
        if (e.cause === 'boss') {
          // Punch impact: soldier flies off with dust and a shock ring.
          burst(e.x, e.z, 16, [0x2f6fde, 0x1d3f7a, 0xffffff, 0xc9b49a], 1.3, 0.8);
          blast(e.x, e.z, 0.9);
          if (rings.length >= CAP.rings) rings.shift();
          rings.push({ x: e.x, z: -e.z, life: 0.5 });
          fx.shake = Math.max(fx.shake, 0.22);
        } else {
          burst(e.x, e.z, 5, [0x2f6fde, 0x1d3f7a, 0xffffff], 0.6);
        }
        break;
      case 'recruitJoined':
        if (rings.length >= CAP.rings) rings.shift();
        rings.push({ x: e.x, z: -e.z, life: 0.5 });
        break;
      case 'gate':
        if (e.value !== 0) floatText(e.x, e.z - 2, e.value > 0 ? `+${e.value}` : String(e.value), e.value > 0 ? '#7cc4ff' : '#ff6b6b');
        break;
      case 'weapon':
        fx.shake = Math.max(fx.shake, 0.15);
        break;
      case 'card':
        burst(e.x, e.z, 30, [0xffffff, 0xffe066, 0x7cf29a], 1, 1.2);
        if (rings.length >= CAP.rings) rings.shift();
        rings.push({ x: e.x, z: -e.z, life: 0.5 });
        fx.shake = Math.max(fx.shake, 0.15);
        break;
      case 'pee':
        // A little radioactive splash where the dog lifts its leg.
        burst(e.x, e.z, 5, [0xd8ff3b, 0x9dff2e, 0xfff27a], 0.35, 0.3);
        break;
      case 'puddleBurn':
        burst(e.x, e.z, 26, [0x9dff2e, 0xd8ff3b, 0x2f6fde, 0xffffff], 1, 0.4);
        if (e.killed > 0) floatText(e.x, e.z - 1, `-${e.killed}`, '#b6ff3b');
        fx.shake = Math.max(fx.shake, 0.2);
        break;
      case 'dogBite':
        burst(e.x, e.z, 14, [0x2f6fde, 0xffffff, 0xe5484d], 0.9, 0.6);
        fx.shake = Math.max(fx.shake, 0.2);
        break;
      case 'bossDog':
      case 'dogIn':
        burst(e.x, e.z, 16, [0x6f8f45, 0xb6ff3b], 0.8, 0.5);
        break;
      case 'grenade':
        burst(e.x, e.z, 60, FIRE, 1.5);
        burst(e.x, e.z, 14, [0x7a7a7a, 0x4d4d4d], 0.8, 0.4);
        blast(e.x, e.z, e.r ?? 3.5);
        fx.shake = Math.max(fx.shake, 0.6);
        break;
      case 'medkit':
        burst(e.x, e.z, 40, [0xffffff, 0xe5484d, 0x7cf29a], 1.1, 0.8);
        for (let i = 0; i < 3; i++) { if (rings.length >= CAP.rings) rings.shift(); rings.push({ x: e.x + (i - 1) * 0.8, z: -e.z, life: 0.5 }); }
        if (e.count > 0) floatText(e.x, e.z + 1, `+${e.count}`, '#7cf29a');
        break;
      case 'airStrike':
        jetAt = { z: e.from - JET.behind, to: e.to + 30, x: e.x * 0.5 };
        for (let i = 0; i < 13; i++) {
          const z = e.from + 5 + ((e.to - e.from - 5) * i) / 12, x = (i % 2 ? 1 : -1) * (0.8 + Math.random() * 3.8);
          later.push({ in: (z - e.from + JET.behind) / JET.speed, do: () => { burst(x, z, 16, FIRE, 1.2); blast(x, z, 2.6); fx.shake = Math.max(fx.shake, 0.55); } });
        }
        fx.shake = Math.max(fx.shake, 0.5);
        break;
      // First operations (SURPRISES): something big shows up.
      case 'hostagesFreed':
        burst(e.x, e.z, 50, [0x7dff6b, 0xffffff, 0xffd23f], 1.4, 1.4);
        break;
      case 'hostagesLost':
        burst(e.x, e.z, 30, [0x8a1a1a, 0x3a0a0a, 0x9dff2e], 1.1, 1);
        break;
      case 'surprise':
        if (e.id === 'wall' || e.id === 'giant') fx.shake = Math.max(fx.shake, 0.5);
        break;
      default:
    }
  };

  fx.update = (dt) => {
    if (game?.party && game.squad) {
      partyIn -= dt;
      if (partyIn <= 0) {
        partyIn = 0.5 + Math.random() * 0.7;
        // A firework high over the road ahead: one colour per rocket, sparks in every direction, slowly falling.
        const c = PARTY[Math.floor(Math.random() * PARTY.length)];
        const fx0 = (Math.random() - 0.5) * 14, fz = game.squad.z + 14 + Math.random() * 12, fy = 6 + Math.random() * 3;
        for (let i = 0; i < 46; i++) {
          if (particles.length >= CAP.particles) particles.shift();
          const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, s = 5 + Math.random() * 2;
          const r = Math.sqrt(1 - u * u);
          particles.push({ x: fx0, y: fy, z: -fz, vx: Math.cos(a) * r * s, vy: u * s + 4, vz: Math.sin(a) * r * s, life: 0.9 + Math.random() * 0.4, max: 1, size: 1.7, color: i % 6 === 0 ? 0xffffff : c });
        }
      }
    }
    fx.rocketBudget = 4;
    fx.shake = Math.max(0, fx.shake - dt * 1.6);
    for (let i = later.length - 1; i >= 0; i--) { later[i].in -= dt; if (later[i].in <= 0) later.splice(i, 1)[0].do(); }
    if (jetAt) {
      jetAt.z += JET.speed * dt;
      jet.position.set(jetAt.x, JET.height, -jetAt.z);
      jetShadow.position.set(jetAt.x + 1.6, 0.06, -jetAt.z - 1.5);
      if (jetAt.z > jetAt.to) jetAt = null;
    }
    jet.visible = jetShadow.visible = !!jetAt;
    let n = 0;
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.vy -= 14 * dt;
      p.x += p.vx * dt; p.y = Math.max(0.05, p.y + p.vy * dt); p.z += p.vz * dt;
      const s = p.size * Math.min(1, p.life * 2.5);
      d.position.set(p.x, p.y, p.z);
      d.rotation.set(p.life * 6, p.life * 4, 0);
      d.scale.set(s, s, s);
      d.updateMatrix();
      particleMesh.setMatrixAt(n, d.matrix);
      particleMesh.setColorAt(n, color.setHex(p.color));
      n++;
    }
    particleMesh.count = n;

    n = 0;
    for (let i = goo.length - 1; i >= 0; i--) {
      const g = goo[i];
      g.life -= dt;
      if (g.life <= 0) { goo.splice(i, 1); continue; }
      const s = g.s * Math.min(1, g.life / 1.5);
      d.position.set(g.x, 0.02, g.z);
      d.rotation.set(0, g.rot, 0);
      d.scale.set(s, 1, s * 0.8);
      d.updateMatrix();
      gooMesh.setMatrixAt(n, d.matrix);
      gooMesh.setColorAt(n, color.setHex(g.color));
      n++;
    }
    gooMesh.count = n;

    n = 0;
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.life -= dt;
      if (r.life <= 0) { rings.splice(i, 1); continue; }
      const s = 1 + (0.5 - r.life) * 4;
      d.position.set(r.x, 0.05, r.z);
      d.rotation.set(0, 0, 0);
      d.scale.set(s, 1, s);
      d.updateMatrix();
      ringMesh.setMatrixAt(n++, d.matrix);
    }
    ringMesh.count = n;

    n = 0;
    for (let i = blasts.length - 1; i >= 0; i--) {
      const b = blasts[i];
      b.life -= dt;
      if (b.life <= 0) { blasts.splice(i, 1); continue; }
      const k = 1 - b.life / 0.35, sc = b.size * (0.4 + k);
      d.position.set(b.x, 0.8, b.z);
      d.rotation.set(0, 0, 0);
      d.scale.set(sc, sc * 0.8, sc);
      d.updateMatrix();
      blastMesh.setMatrixAt(n++, d.matrix);
    }
    blastMesh.count = n;


    for (const t of texts) {
      if (t.life <= 0) continue;
      t.life -= dt;
      t.label.sprite.position.y += dt * 1.6;
      t.label.sprite.material.opacity = Math.min(1, t.life * 2);
      if (t.life <= 0) t.label.sprite.visible = false;
    }

    for (const m of meshes) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  };

  fx.dispose = () => {
    scene.remove(jet, jetShadow); jet.geometry.dispose(); jetMat.dispose(); jetShadow.material.dispose();
    for (const m of meshes) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); m.dispose(); }
    for (const t of texts) { scene.remove(t.label.sprite); t.label.dispose(); }
  };
  return fx;
}
