// Instanced soldiers, recruits, zombies, bullets, blob shadows and zombie health bars.
import {
  InstancedMesh, Mesh, MeshLambertMaterial, MeshBasicMaterial, MeshStandardMaterial, BoxGeometry, CircleGeometry, PlaneGeometry, ConeGeometry,
  OctahedronGeometry, RingGeometry, Object3D, Color, Matrix4, DynamicDrawUsage, PMREMGenerator, CanvasTexture, EquirectangularReflectionMapping, SRGBColorSpace,
} from 'three';
import { boltArmorGeometry, boltLegGeometry, boltPetGeometry, arcticArmorGeometry, arcticLegGeometry, arcticPetGeometry, soldierGeometry, legGeometry, zombieGeometry, zombieLegGeometry, rocketGeometry, dogGeometry, petGeometry, goldPetGeometry, petGearGeometry, orcaGeometry, goldArmorGeometry, goldLegGeometry, emperorArmorGeometry, emperorLegGeometry, emperorPetGeometry, phoenixArmorGeometry, phoenixLegGeometry, phoenixPetGeometry, buoyGeometry, fishGeometry, sharkGeometry, batBodyGeometry, batWingGeometry, mineGeometry } from './geometry.js';
import { WEAPONS, PLATOON, ZOMBIES, SKINS, BULLET_SPEED, BOSS } from '../config.js';
import { platoonCount } from '../formation.js';
import { createLabel } from './labels.js';
import { AdditiveBlending, NormalBlending, SphereGeometry } from 'three';

const CAP = { soldiers: 360, zombies: 400, bullets: 2000, shadows: 800, bars: 400, rockets: 400, trails: 600, smoke: 250 };
// Muzzle flash size per weapon (sniper and bazooka kick much harder than a rifle).
const FLASH = { sniper: 2.2, bazooka: 2.6, shotgun: 1.8 };
const ZOMBIE_LOOK = {
  walker: { scale: 1, color: new Color(1, 1, 1) },
  runner: { scale: 0.92, color: new Color(1.15, 1.2, 0.85) },
  brute: { scale: 1.7, color: new Color(0.75, 0.8, 0.75) },
  shield: { scale: 1.05, color: new Color(0.85, 0.95, 1.1) },
  bomber: { scale: 0.95, color: new Color(1.7, 0.75, 0.45) },
  fatty: { scale: 1.45, color: new Color(1.1, 0.8, 1.25) },
  mini: { scale: 0.6, color: new Color(1.25, 1.35, 0.9) },
  dog: { scale: 2.2, color: new Color(1, 1, 1) },
  spitter: { scale: 1.08, color: new Color(0.85, 1.45, 0.55) },
  bat: { scale: 1.2, color: new Color(1, 1, 1) },
};
const WHITE = new Color(1, 1, 1);
// A matrix that draws an instance at zero size (a slot that has nothing to show this frame).
const HIDDEN = new Matrix4().makeScale(0, 0, 0);
const GLOW = new Color(1.9, 1.7, 0.6);
// Platoons (one big figure for 10 soldiers) get a darker, greener uniform.
const PLATOON_TINT = new Color(0.8, 1.05, 0.75);
// Golden platoons: a deeper, richer gold.
const GOLD_PLATOON = new Color(1, 0.86, 0.66);
const SPARKLES = 70;

// What polished gold reflects: a warm sky, a bright sun and a dark ground, blurred for metal (no image files).
function goldEnvironment(renderer) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, '#ffc65a'); g.addColorStop(0.47, '#fff8e6');
  g.addColorStop(0.5, '#ffffff'); g.addColorStop(0.53, '#3a2408'); g.addColorStop(1, '#0c0804');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 128);
  for (const [x, y, r] of [[60, 26, 16], [190, 40, 10], [130, 18, 7]]) {
    const s = ctx.createRadialGradient(x, y, 0, x, y, r);
    s.addColorStop(0, '#ffffff'); s.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = s;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const tex = new CanvasTexture(c);
  tex.mapping = EquirectangularReflectionMapping;
  tex.colorSpace = SRGBColorSpace;
  const pmrem = new PMREMGenerator(renderer);
  const env = pmrem.fromEquirectangular(tex).texture;
  tex.dispose();
  pmrem.dispose();
  return env;
}

function instanced(geometry, material, count) {
  const m = new InstancedMesh(geometry, material, count);
  m.instanceMatrix.setUsage(DynamicDrawUsage);
  m.frustumCulled = false;
  m.count = 0;
  return m;
}


// `pet`: { gold, name } for the war dog (golden once the golden uniform was bought; its name floats over it).
export function createActors(scene, skin = 'blue', renderer = null, pet = {}) {
  const lambert = new MeshLambertMaterial({ vertexColors: true });
  const zombieMat = lambert;
  const look = SKINS[skin] ?? SKINS.blue;
  // The golden uniform is a suit of polished armor: real metal reflections, a glowing visor and gem, and sparkles
  // around the squad. The other uniforms use the plain material.
  // The emperor (the daily champion's, for a day) is the same suit in black metal and gold, with a red visor.
  // The Phoenix (from 2026-12-23 on, the daily champion's) is the same suit in white and orange, with fire.
  // The Camuflado Ártico (the January 2027 season pass prize) is the same suit in matte white and grey, with ice.
  // Tempestade (the weekly champion of the daily challenge): the same suit in black and electric blue, with bolts.
  const emperor = skin === 'emperor', phoenix = skin === 'phoenix', arctic = skin === 'arctic', bolt = skin === 'bolt';
  const gold = skin === 'gold' || emperor || phoenix || arctic || bolt;
  const env = gold && renderer ? goldEnvironment(renderer) : null;
  const metalMat = gold ? new MeshStandardMaterial({ vertexColors: true, metalness: arctic ? 0.15 : phoenix ? 0.25 : bolt ? 0.7 : env ? 1 : 0.6, roughness: arctic ? 0.5 : phoenix ? 0.32 : bolt ? 0.2 : 0.16, envMap: env, envMapIntensity: arctic ? 1 : 1.7, emissive: emperor ? 0x1a0400 : phoenix ? 0x3a1200 : arctic ? 0x0c1a26 : bolt ? 0x001a3a : 0x3a2400, emissiveIntensity: 0.25 }) : null;
  const armor = emperor ? emperorArmorGeometry() : phoenix ? phoenixArmorGeometry() : arctic ? arcticArmorGeometry() : bolt ? boltArmorGeometry() : gold ? goldArmorGeometry() : null;
  const soldierBodies = instanced(gold ? armor.metal : soldierGeometry({ legs: false, look }), gold ? metalMat : lambert, CAP.soldiers);
  const soldierLegs = instanced(emperor ? emperorLegGeometry() : phoenix ? phoenixLegGeometry() : arctic ? arcticLegGeometry() : bolt ? boltLegGeometry() : gold ? goldLegGeometry() : legGeometry(look.pants), gold ? metalMat : lambert, CAP.soldiers * 2);
  const goldGlow = gold ? instanced(armor.glow, new MeshBasicMaterial({ vertexColors: true }), CAP.soldiers) : null;
  const sparkles = gold ? instanced(new OctahedronGeometry(arctic || bolt ? 0.035 : 0.07, 0), new MeshBasicMaterial({ color: phoenix ? 0xff8a2a : arctic ? 0xcfefff : bolt ? 0x6fe0ff : 0xfff1b0, transparent: true, opacity: arctic || bolt ? 0.7 : 0.95, blending: AdditiveBlending, depthWrite: false }), SPARKLES) : null;
  const mtx = new Matrix4();
  // River stage: every soldier (and platoon) floats in a swim ring.
  const buoys = instanced(buoyGeometry(), lambert, CAP.soldiers);
  // River stage: zombies are drawn as zombie fish.
  const fish = instanced(fishGeometry(), lambert, CAP.zombies);
  // ...and the big ones (brute, fatty) as zombie sharks.
  const sharks = instanced(sharkGeometry(), lambert, 64);
  // Colored per fish from the first frame: set now, so their shader is built with the stage and not mid-run.
  fish.setColorAt(0, WHITE);
  sharks.setColorAt(0, WHITE);
  const SHARK = new Set(['brute', 'fatty']);
  let sn2 = 0;
  // Zombie bats (body and two flapping wings), spitter globs in flight and the mark where each one will land.
  const bats = instanced(batBodyGeometry(), lambert, 64);
  const wingGeo = batWingGeometry();
  const wingsR = instanced(wingGeo, lambert, 64);
  const wingsL = instanced(wingGeo.clone().scale(-1, 1, 1), lambert, 64);
  // Military base: landmines, with a red light that blinks.
  const mines = instanced(mineGeometry(), lambert, 24);
  const mineLights = instanced(new SphereGeometry(0.11, 8, 6), new MeshBasicMaterial({ color: 0xff2a2a }), 24);
  const mineRings = instanced(new RingGeometry(0.75, 0.95, 28).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.55, blending: AdditiveBlending, depthWrite: false }), 24);
  const globs = instanced(new SphereGeometry(0.22, 8, 6), new MeshBasicMaterial({ color: 0xb6ff3b }), 32);
  const globMarks = instanced(new RingGeometry(0.55, 0.9, 24).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0x9dff2e, transparent: true, opacity: 0.6, blending: AdditiveBlending, depthWrite: false }), 32);
  const zombieBodies = instanced(zombieGeometry({ legs: false }), zombieMat, CAP.zombies);
  const zombieLegs = instanced(zombieLegGeometry(), zombieMat, CAP.zombies * 2);
  const dogs = instanced(dogGeometry(), lambert, 8);
  // The war dog (pet), one mesh following game.pet.
  // Golden only on land: the river orca is always black and white (the owner asked).
  const goldPet = (pet.gold || pet.emperor || pet.phoenix || pet.arctic || pet.bolt) && !pet.river;
  const petEnv = goldPet && renderer ? goldEnvironment(renderer) : null;
  const petMat = goldPet ? new MeshStandardMaterial({ vertexColors: true, metalness: pet.arctic ? 0.15 : petEnv ? 1 : 0.6, roughness: pet.arctic ? 0.5 : 0.18, envMap: petEnv, envMapIntensity: pet.arctic ? 1 : 1.7, emissive: pet.arctic ? 0x0c1a26 : 0x3a2400, emissiveIntensity: 0.25 }) : lambert;
  // On the river the dog swims along as an orca.
  const petMesh = new Mesh(pet.river ? orcaGeometry() : pet.emperor ? emperorPetGeometry() : pet.phoenix ? phoenixPetGeometry() : pet.bolt ? boltPetGeometry() : pet.arctic ? arcticPetGeometry() : goldPet ? goldPetGeometry() : petGeometry(), petMat);
  petMesh.visible = false;
  scene.add(petMesh);
  // Its specialization's gear (not on the orca), drawn over it in its own colors, so the golden dog keeps it too.
  const gearGeo = pet.river ? null : petGearGeometry(pet.spec);
  if (gearGeo) petMesh.add(new Mesh(gearGeo, lambert));
  // Guarda: a blue bubble around it while its guard is ready.
  const guardBubble = new Mesh(new SphereGeometry(0.7, 16, 10), new MeshBasicMaterial({ color: 0x5ab0ff, transparent: true, opacity: 0.22, depthWrite: false }));
  guardBubble.visible = false;
  scene.add(guardBubble);
  // Farejador: a yellow ring and a little flag over every mine or puddle it has sniffed out ahead.
  const sniffRings = instanced(new RingGeometry(1.05, 1.25, 24).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.85, depthWrite: false }), 24);
  const sniffFlags = instanced(new ConeGeometry(0.16, 0.42, 4).rotateX(Math.PI), new MeshBasicMaterial({ color: 0xffd23f }), 24);
  const petTag = pet.name ? createLabel({ width: 320, height: 64, worldHeight: 0.65 }) : null;
  if (petTag) { petTag.set(pet.name, pet.phoenix ? '#ff9a3c' : pet.gold || pet.emperor ? '#ffd23f' : '#ffffff'); petTag.sprite.visible = false; scene.add(petTag.sprite); }
  // Radioactive glow around the dog (a pulsing halo on the ground and a glowing aura), so it is easy to spot.
  const dogHalo = instanced(new CircleGeometry(1, 20).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0xc6ff3b, transparent: true, opacity: 0.5, blending: AdditiveBlending, depthWrite: false }), 8);
  const dogAura = instanced(new SphereGeometry(1, 12, 8), new MeshBasicMaterial({ color: 0x9dff2e, transparent: true, opacity: 0.18, blending: AdditiveBlending, depthWrite: false }), 8);
  // Radioactive puddles: a glowing green disc that pulses.
  const puddles = instanced(new CircleGeometry(1, 18).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0x9dff2e, transparent: true, opacity: 0.55, blending: AdditiveBlending, depthWrite: false }), 80);
  const shields = instanced(new BoxGeometry(0.7, 0.85, 0.08), new MeshLambertMaterial({ color: 0x9fb4c7 }), CAP.zombies);
  // Holiday party (New Year): a striped party hat on every zombie's head, one colour each.
  const hats = instanced(new ConeGeometry(0.11, 0.3, 8).translate(0, 0.15, 0), new MeshLambertMaterial(), CAP.zombies);
  const HAT_TINTS = [0xff3b5c, 0xffd23f, 0x3be8ff, 0x7dff6b, 0xc56bff].map((c) => new Color(c));
  let hn = 0;
  const bullets = instanced(new BoxGeometry(0.09, 0.09, 0.9), new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, blending: AdditiveBlending, depthWrite: false }), CAP.bullets);
  // Per-bullet colors: the yellow tracer, fire for the flamethrower, cyan for the laser.
  const TRACER_TINT = new Color(0xffe27a), DARK_TINT = new Color(0x141414), LASER_TINT = new Color(0x38e8ff), FLAME_TINT = [new Color(0xa8300a), new Color(0xb85a0c)];
  // The emperor's own shots: red and gold, every other tracer.
  const EMPEROR_TINT = [new Color(0xff3a2a), new Color(0xffc21f)];
  // The Phoenix's: orange and fire yellow.
  const PHOENIX_TINT = [new Color(0xff7a1a), new Color(0xffd23f)];
  const ARCTIC_TINT = [new Color(0x5fd4ff), new Color(0xe6f8ff)];
  const BOLT_TINT = [new Color(0x2f6bff), new Color(0x8af3ff)];
  bullets.setColorAt(0, TRACER_TINT);
  // Tank shells: a big glowing round so the cannon reads clearly.
  const shells = instanced(new SphereGeometry(0.38, 10, 8), new MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.95, blending: AdditiveBlending, depthWrite: false }), 64);
  // Sniper: a long white streak that grows behind the round (the "tracer line" of a high-velocity shot).
  const trails = instanced(new BoxGeometry(0.045, 0.045, 1).translate(0, 0, 0.5), new MeshBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false }), CAP.trails);
  const trailHeads = instanced(new SphereGeometry(0.09, 6, 4), new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, blending: AdditiveBlending, depthWrite: false }), CAP.trails);
  // Bazooka: a real rocket with a flame, leaving grey smoke puffs behind (and a backblast at the shooter).
  const rockets = instanced(rocketGeometry(), lambert, CAP.rockets);
  const smoke = instanced(new SphereGeometry(0.5, 7, 5), new MeshLambertMaterial({ color: 0xb9b4ab, transparent: true, opacity: 0.55, depthWrite: false }), CAP.smoke);
  const puffs = [];
  const launched = new WeakSet();
  const addPuff = (x, y, z, size, life, vx = 0, vz = 0) => {
    if (puffs.length >= CAP.smoke) puffs.shift();
    puffs.push({ x, y, z, size, life, max: life, vx, vz });
  };
  let lastTime = null;
  const flashes = instanced(new SphereGeometry(0.13, 6, 4), new MeshBasicMaterial({ color: 0xffc94d, transparent: true, opacity: 0.9, blending: AdditiveBlending, depthWrite: false }), CAP.soldiers);
  const shadowGeo = new CircleGeometry(0.3, 12).rotateX(-Math.PI / 2);
  const shadows = instanced(shadowGeo, new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false }), CAP.shadows);
  const barBack = instanced(new PlaneGeometry(0.6, 0.08), new MeshBasicMaterial({ color: 0x2a0d0d, depthTest: false }), CAP.bars);
  const barFill = instanced(new PlaneGeometry(0.6, 0.08).translate(0.3, 0, 0), new MeshBasicMaterial({ color: 0xff4d4d, depthTest: false }), CAP.bars);
  barBack.renderOrder = barFill.renderOrder = 5;
  soldierBodies.setColorAt(0, WHITE);
  zombieBodies.setColorAt(0, WHITE);
  hats.setColorAt(0, WHITE);
  const all = [dogs, dogHalo, dogAura, puddles, soldierBodies, soldierLegs, zombieBodies, zombieLegs, shields, hats, bullets, trails, trailHeads, rockets, smoke, shells, flashes, shadows, barBack, barFill];
  if (gold) all.push(goldGlow, sparkles);
  all.push(buoys, fish, sharks, bats, wingsR, wingsL, globs, globMarks, mines, mineLights, mineRings, sniffRings, sniffFlags);
  scene.add(buoys, fish, sharks, bats, wingsR, wingsL, globs, globMarks, mines, mineLights, mineRings);
  for (const m of all) scene.add(m);

  const d = new Object3D();

  function putShadow(i, x, z, s) {
    if (i >= CAP.shadows) return i;
    d.position.set(x, 0.015, -z);
    d.rotation.set(0, 0, 0);
    d.scale.set(s, s, s);
    d.updateMatrix();
    shadows.setMatrixAt(i, d.matrix);
    return i + 1;
  }

  // `sink` lowers the figure into the water (river stage), legs hidden below the surface.
  function putFigure(bodies, legs, i, x, z, scale, phase, speed, facing, legHip, sink = 0) {
    const bob = Math.abs(Math.sin(phase)) * 0.06 * speed;
    d.position.set(x, (bob - sink) * scale, -z);
    d.rotation.set(0, facing, 0);
    d.scale.set(scale, scale, scale);
    d.updateMatrix();
    bodies.setMatrixAt(i, d.matrix);
    const swing = Math.sin(phase) * 0.7 * speed;
    for (let k = 0; k < 2; k++) {
      const side = k === 0 ? -1 : 1;
      const cos = Math.cos(facing), sin = Math.sin(facing);
      const lx = side * 0.09 * scale;
      d.position.set(x + lx * cos, (legHip + bob) * scale, -z - lx * sin);
      d.rotation.set(side * swing, facing, 0, 'YXZ');
      d.updateMatrix();
      legs.setMatrixAt(i * 2 + k, d.matrix);
    }
  }

  function sync(game, time, camera) {
    const river = !!game.level.bonus;
    petMesh.visible = !!game.pet;
    if (petTag) petTag.sprite.visible = !!game.pet;
    if (game.pet) {
      const p = game.pet, running = game.phase === 'run' || game.phase === 'boss';
      if (pet.river) {
        // The orca bobs and rolls gently in the water instead of running.
        petMesh.position.set(p.x, -0.12 + Math.sin(time * 3) * 0.08, -p.z);
        petMesh.rotation.set(Math.sin(time * 3) * 0.08, 0, Math.sin(time * 2) * 0.1);
      } else {
        petMesh.position.set(p.x, running ? Math.abs(Math.sin(time * 16)) * 0.15 : 0, -p.z);
        petMesh.rotation.set(0, 0, running ? Math.sin(time * 16) * 0.08 : 0);
      }
      petMesh.scale.setScalar(pet.river ? 1.8 : 1.4);
      if (petTag) petTag.sprite.position.set(p.x, 1.75, -p.z);
    }
    const guardUp = !!game.pet && game.pet.spec === 'guard' && game.pet.guardIn <= 0 && !pet.river;
    guardBubble.visible = guardUp;
    if (guardUp) {
      guardBubble.position.set(game.pet.x, 0.55, -game.pet.z);
      guardBubble.scale.setScalar(1 + Math.sin(time * 4) * 0.05);
    }
    let mk = 0;
    if (game.pet?.marked?.length) {
      const byId = new Map(game.puddles.map((q) => [q.id, q]));
      for (const id of game.pet.marked) {
        const q = byId.get(id);
        if (!q || mk >= 24) continue;
        d.rotation.set(0, 0, 0);
        d.position.set(q.x, 0.05, -q.z); d.scale.setScalar(1 + Math.sin(time * 6) * 0.08); d.updateMatrix();
        sniffRings.setMatrixAt(mk, d.matrix);
        d.position.set(q.x, 1.1 + Math.abs(Math.sin(time * 4)) * 0.25, -q.z); d.scale.setScalar(1); d.updateMatrix();
        sniffFlags.setMatrixAt(mk++, d.matrix);
      }
    }
    sniffRings.count = sniffFlags.count = mk;
    sniffRings.instanceMatrix.needsUpdate = sniffFlags.instanceMatrix.needsUpdate = true;
    // On snow, bright tracers vanish against the white road: they turn dark (normal blending, since additive light
    // cannot get darker than the ground). The owner asked for black shots there.
    const dark = game.level.theme === 'snow';
    if (bullets.material.userData.dark !== dark) {
      bullets.material.userData.dark = dark;
      // Regular tracers, and the sniper's trail and bright head.
      // (Regular tracers turn dark through their instance color; the laser and the flamethrower keep theirs.)
      for (const [mesh, light] of [[bullets, 0xffffff], [trails, 0xdff6ff], [trailHeads, 0xffffff]]) {
        mesh.material.color.set(dark && mesh !== bullets ? 0x141414 : light);
        mesh.material.blending = dark ? NormalBlending : AdditiveBlending;
        mesh.material.needsUpdate = true;
      }
      // The tank's shells and the muzzle flashes keep their orange, drawn solid so they still show on white.
      for (const mesh of [shells, flashes]) {
        mesh.material.blending = dark ? NormalBlending : AdditiveBlending;
        mesh.material.needsUpdate = true;
      }
      // The dog's radioactive pee turns light yellow on snow (the owner asked), drawn solid so it shows on white.
      puddles.material.color.set(dark ? 0xfff8c8 : 0x9dff2e);
      puddles.material.opacity = dark ? 0.85 : 0.55;
      puddles.material.blending = dark ? NormalBlending : AdditiveBlending;
      puddles.material.needsUpdate = true;
    }
    sn2 = 0;
    let bn = 0;
    const minZ = game.squad.z - 12, maxZ = game.squad.z + 80;
    const running = game.phase === 'run' ? 1 : 0.5;
    let s = 0, sh = 0, f = 0;
    const period = 1 / WEAPONS[game.squad.weapon].rate;
    const flashSize = FLASH[game.squad.weapon] ?? 1;
    const dt = lastTime === null ? 0 : Math.min(0.1, Math.max(0, time - lastTime));
    lastTime = time;
    const inPlatoons = platoonCount(game.soldiers.length) * PLATOON.size;
    // In the boss fight the squad may face backward, toward a boss behind it, turning over BOSS.turn seconds.
    const sf = game.squad.face ?? 1;
    const turnK = game.squad.turnAt != null ? Math.min(1, Math.max(0, 1 - (game.squad.turnAt - game.time) / BOSS.turn)) : 0;
    const yaw = (sf < 0 ? Math.PI : 0) + ((sf < 0 ? 0 : Math.PI) - (sf < 0 ? Math.PI : 0)) * turnK;
    // In the truck (vehicle barrel) the soldiers are not drawn: the truck is (props.js).
    const inTruck = game.phase === 'run' && game.time < (game.truckUntil ?? 0);
    for (let i = 0; i < (inTruck ? 0 : game.soldiers.length); i++) {
      if (s >= CAP.soldiers) break;
      // A platoon is drawn once, by its first soldier, as one big figure.
      if (i < inPlatoons && i % PLATOON.size !== 0) continue;
      const sol = game.soldiers[i];
      const big = i < inPlatoons ? PLATOON.scale : 1;
      if (sol.cooldown > period - 0.06 && f < CAP.soldiers) {
        d.position.set(sol.x + sf * 0.12 * big, 0.62 * big, -sol.z - sf * 0.6 * big);
        d.rotation.set(0, 0, 0);
        const fs = (0.8 + Math.random() * 0.6) * flashSize * big;
        d.scale.set(fs, fs, fs * 1.6);
        d.updateMatrix();
        flashes.setMatrixAt(f++, d.matrix);
      }
      if (river) {
        // Floating: no running legs, the body sits in the ring and rocks on the water.
        const wave = Math.sin(time * 2.2 + sol.id * 0.7) * 0.04;
        putFigure(soldierBodies, soldierLegs, s, sol.x, sol.z, big, 0, 0, 0, 0.36, 0.32 - wave);
        d.position.set(sol.x, (0.12 + wave) * big, -sol.z);
        d.rotation.set(0, 0, Math.sin(time * 1.7 + sol.id) * 0.06);
        d.scale.set(big, big, big);
        d.updateMatrix();
        buoys.setMatrixAt(s, d.matrix);
      } else putFigure(soldierBodies, soldierLegs, s, sol.x, sol.z, big, time * 13 + sol.id, running, yaw, 0.36);
      soldierBodies.setColorAt(s, big > 1 ? (gold ? GOLD_PLATOON : PLATOON_TINT) : WHITE);
      sh = putShadow(sh, sol.x, sol.z, big);
      s++;
    }
    for (const r of game.recruits) {
      if (s >= CAP.soldiers) break;
      putFigure(soldierBodies, soldierLegs, s, r.x, r.z, 1.1, time * 16 + r.id, 1.2, Math.PI, 0.36, river ? 0.32 : 0);
      soldierBodies.setColorAt(s, GLOW);
      sh = putShadow(sh, r.x, r.z, 1);
      s++;
    }
    soldierBodies.count = s;
    soldierLegs.count = river ? 0 : s * 2;
    buoys.count = river ? s : 0;
    if (gold) syncGold(game, time, s);

    let z = 0, b = 0, sz = 0;
    if (camera) d.quaternion.copy(camera.quaternion);
    let dn = 0;
    for (const zb of game.zombies) {
      if (!zb.alive || zb.z < minZ || zb.z > maxZ || z >= CAP.zombies) continue;
      const look = ZOMBIE_LOOK[zb.kind];
      if (zb.kind === 'dog') {
        if (dn >= 8) continue;
        // Runs the way it is going, bouncing and wobbling like a mad dog.
        const facing = zb.active ? Math.atan2(-(zb.vx ?? 0), ZOMBIES.dog.speed) : 0;
        d.position.set(zb.x, Math.abs(Math.sin(time * 18 + zb.id)) * (zb.active ? 0.18 : 0.02), -zb.z);
        d.rotation.set(0, facing, zb.active ? Math.sin(time * 18 + zb.id) * 0.12 : 0);
        d.scale.set(look.scale, look.scale, look.scale);
        d.updateMatrix();
        dogs.setMatrixAt(dn, d.matrix);
        const glow = 1 + Math.sin(time * 9 + zb.id) * 0.18;
        d.rotation.set(0, 0, 0);
        d.position.set(zb.x, 0.04, -zb.z);
        d.scale.set(1.5 * glow, 1, 1.5 * glow);
        d.updateMatrix();
        dogHalo.setMatrixAt(dn, d.matrix);
        d.position.set(zb.x, 0.9, -zb.z);
        d.scale.set(1.3 * glow, 1 * glow, 1.6 * glow);
        d.updateMatrix();
        dogAura.setMatrixAt(dn++, d.matrix);
        sh = putShadow(sh, zb.x, zb.z, 1.3);
        if (camera) d.quaternion.copy(camera.quaternion);
        if (zb.hp < zb.maxHp && b < CAP.bars && camera) {
          d.scale.set(1, 1, 1);
          d.position.set(zb.x, 2.3, -zb.z);
          d.updateMatrix();
          barBack.setMatrixAt(b, d.matrix);
          d.position.set(zb.x - 0.3, 2.3, -zb.z + 0.01);
          d.scale.set(Math.max(0, zb.hp / zb.maxHp), 1, 1);
          d.updateMatrix();
          barFill.setMatrixAt(b, d.matrix);
          b++;
        }
        continue;
      }
      const speed = zb.active ? (zb.kind === 'runner' ? 1.4 : 0.8) : 0.15;
      const tint = zb.kind === 'bomber' && Math.sin(time * 14 + zb.id) > 0 ? GLOW : look.color;
      if (zb.kind === 'bat' && !river && bn < 64) {
        // A bat flies at head height, bobbing, its wings beating fast.
        const y = 1.3 + Math.sin(time * 6 + zb.id) * 0.15, flap = Math.sin(time * 22 + zb.id) * 0.7;
        d.position.set(zb.x, y, -zb.z);
        d.rotation.set(0, Math.PI, Math.cos(time * 3 + zb.id) * 0.3);
        d.scale.setScalar(look.scale);
        d.updateMatrix();
        bats.setMatrixAt(bn, d.matrix);
        d.rotation.set(0, Math.PI, -flap);
        d.updateMatrix();
        wingsR.setMatrixAt(bn, d.matrix);
        d.rotation.set(0, Math.PI, flap);
        d.updateMatrix();
        wingsL.setMatrixAt(bn++, d.matrix);
        d.scale.setScalar(1);
        sh = putShadow(sh, zb.x, zb.z, 0.6);
        zombieBodies.setMatrixAt(z, HIDDEN);
        zombieLegs.setMatrixAt(z * 2, HIDDEN);
        zombieLegs.setMatrixAt(z * 2 + 1, HIDDEN);
        fish.setMatrixAt(z, HIDDEN);
        z++;
        continue;
      }
      if (river) {
        // A zombie fish swimming at the squad: its body sways side to side and it bobs on the water.
        const sway = Math.sin(time * 9 + zb.id * 1.3);
        d.position.set(zb.x + sway * 0.05 * look.scale, Math.sin(time * 3 + zb.id) * 0.04, -zb.z);
        // Turned a little to one side (each fish its own way) so its profile, fins and tail show from the camera.
        d.rotation.set(0, (zb.id % 2 ? 0.55 : -0.55) + sway * 0.3, 0);
        if (SHARK.has(zb.kind) && sn2 < 64) {
          // Sharks are bigger and keep their natural grey (only the bomber flash would tint them).
          const s2 = look.scale * 0.85;
          d.scale.set(s2, s2, s2);
          d.updateMatrix();
          sharks.setMatrixAt(sn2, d.matrix);
          sharks.setColorAt(sn2++, WHITE);
          fish.setMatrixAt(z, HIDDEN);
        } else {
          d.scale.set(look.scale, look.scale, look.scale);
          d.updateMatrix();
          fish.setMatrixAt(z, d.matrix);
        }
        fish.setColorAt(z, tint);
      } else {
        putFigure(zombieBodies, zombieLegs, z, zb.x, zb.z, look.scale, time * 7 + zb.id * 1.7, speed, Math.PI, 0.38);
        zombieBodies.setColorAt(z, tint);
        if (game.party && hn < CAP.zombies) {
          const k = look.scale, bob = Math.abs(Math.sin(time * 7 + zb.id * 1.7)) * 0.06 * speed;
          d.position.set(zb.x - 0.02 * k, (1.04 + bob) * k, -zb.z + 0.09 * k);
          d.rotation.set(0, 0, 0.25);
          d.scale.set(k, k, k);
          d.updateMatrix();
          hats.setMatrixAt(hn, d.matrix);
          hats.setColorAt(hn++, HAT_TINTS[zb.id % HAT_TINTS.length]);
        }
      }
      if (zb.shield > 0 && !river) {
        d.position.set(zb.x, 0.62 * look.scale, -zb.z + 0.38);
        d.rotation.set(0, 0, 0);
        d.scale.set(1, 1, 1);
        d.updateMatrix();
        shields.setMatrixAt(sz++, d.matrix);
      }
      sh = putShadow(sh, zb.x, zb.z, look.scale * 1.1);
      z++;
      if (zb.hp < zb.maxHp && b < CAP.bars && camera) {
        const y = (river ? 0.85 : 1.35) * look.scale;
        d.position.set(zb.x - 0.3, y, -zb.z);
        d.quaternion.copy(camera.quaternion);
        d.scale.set(1, 1, 1);
        d.position.set(zb.x, y, -zb.z);
        d.updateMatrix();
        barBack.setMatrixAt(b, d.matrix);
        d.position.set(zb.x - 0.3, y, -zb.z + 0.01);
        d.scale.set(Math.max(0, zb.hp / zb.maxHp), 1, 1);
        d.updateMatrix();
        barFill.setMatrixAt(b, d.matrix);
        b++;
      }
    }
    d.rotation.set(0, 0, 0);
    d.scale.set(1, 1, 1);
    dogs.count = dogHalo.count = dogAura.count = dn;
    let pd = 0;
    let mn = 0;
    for (const p of game.puddles ?? []) {
      if (!p.alive || p.z < minZ || p.z > maxZ || pd >= 80) continue;
      if (p.mine) {
        if (mn >= 24) continue;
        d.position.set(p.x, 0, -p.z);
        d.rotation.set(0, 0, 0);
        d.scale.set(1.5, 1.5, 1.5);
        d.updateMatrix();
        mines.setMatrixAt(mn, d.matrix);
        const blink = Math.sin(time * 8 + p.id) > 0 ? 1 : 0.4;
        d.position.set(p.x, 0.27, -p.z);
        d.scale.setScalar(blink);
        d.updateMatrix();
        mineLights.setMatrixAt(mn, d.matrix);
        d.position.set(p.x, 0.03, -p.z);
        d.scale.setScalar(0.8 + 0.25 * blink);
        d.updateMatrix();
        mineRings.setMatrixAt(mn++, d.matrix);
        continue;
      }
      const pulse = 1 + Math.sin(time * 6 + p.id) * 0.08;
      d.position.set(p.x, 0.03, -p.z);
      d.rotation.set(0, 0, 0);
      d.scale.set(p.r * pulse, 1, p.r * pulse * 0.85);
      d.updateMatrix();
      puddles.setMatrixAt(pd++, d.matrix);
    }
    puddles.count = pd;
    mines.count = mineLights.count = mineRings.count = mn;
    d.scale.set(1, 1, 1);
    zombieLegs.count = river ? 0 : z * 2;
    zombieBodies.count = river ? 0 : z;
    fish.count = river ? z : 0;
    sharks.count = river ? sn2 : 0;
    bats.count = wingsR.count = wingsL.count = bn;
    // Spitter globs: a green blob flying in an arc, and a ring on the ground where it will land (step out of it).
    let gn = 0;
    for (const g of game.spits ?? []) {
      if (gn >= 32) break;
      const k = Math.min(1, g.t / g.dur);
      d.rotation.set(0, 0, 0);
      d.scale.setScalar(1);
      d.position.set(g.x0 + (g.x - g.x0) * k, 0.6 + Math.sin(k * Math.PI) * 2.2, -(g.z0 + (g.z - g.z0) * k));
      d.updateMatrix();
      globs.setMatrixAt(gn, d.matrix);
      d.position.set(g.x, 0.03, -g.z);
      d.scale.setScalar(0.7 + 0.3 * k);
      d.updateMatrix();
      globMarks.setMatrixAt(gn++, d.matrix);
    }
    d.scale.setScalar(1);
    globs.count = globMarks.count = gn;
    shields.count = sz;
    hats.count = hn;
    hn = 0;
    if (hats.instanceColor) hats.instanceColor.needsUpdate = true;
    barBack.count = barFill.count = b;

    let n = 0, sn = 0, tn = 0, rn = 0;
    const rocketCount = game.bullets.reduce((c, bl) => c + (bl.weapon === 'bazooka' ? 1 : 0), 0);
    const puffChance = rocketCount ? Math.min(0.5, 5 / rocketCount) : 0;
    // A platoon draws only its first soldier's tracers (`shown` 0 marks the other nine, which fire from the same spot),
    // stretched back to fill the gap to its next shot, so its stream still looks as dense as ten soldiers firing.
    // Sniper trails and rockets are few, and keep all of theirs. If that is still more than the cap, draw an even
    // share (every `stride`-th), so the streams reach all the way out.
    const skip = (bl) => bl.shown === 0 && bl.weapon !== 'sniper' && bl.weapon !== 'bazooka';
    let drawn = 0;
    for (const bl of game.bullets) if (!skip(bl)) drawn++;
    const stride = Math.max(1, Math.ceil(drawn / CAP.bullets));
    for (let i = game.bullets.length - 1; i >= 0; i--) {
      const bl = game.bullets[i];
      if (skip(bl)) continue;
      if (stride > 1 && i % stride !== 0 && !bl.tank && bl.weapon !== 'bazooka' && bl.weapon !== 'sniper') continue;
      if (bl.weapon === 'sniper') {
        if (tn >= CAP.trails) continue;
        d.position.set(bl.x, 0.62, -bl.z);
        d.rotation.set(0, bl.dir === -1 ? Math.PI : 0, 0);
        d.scale.set(1, 1, Math.max(0.5, Math.min(bl.travelled, 9)));
        d.updateMatrix();
        trails.setMatrixAt(tn, d.matrix);
        d.scale.set(1, 1, 1);
        d.updateMatrix();
        trailHeads.setMatrixAt(tn++, d.matrix);
        continue;
      }
      if (bl.weapon === 'bazooka') {
        if (!launched.has(bl)) {
          launched.add(bl);
          // Backblast: smoke blown out behind the launcher.
          if (Math.random() < puffChance) for (let k = 0; k < 2; k++) addPuff(bl.x + (Math.random() - 0.5) * 0.4, 0.75, -(bl.z - (bl.dir ?? 1) * bl.travelled) + (bl.dir ?? 1) * 0.6, 0.3, 0.5, (Math.random() - 0.5) * 1.5, 2.5 + Math.random() * 2);
        }
        if (Math.random() < puffChance) addPuff(bl.x + (Math.random() - 0.5) * 0.08, 0.72, -bl.z + (bl.dir ?? 1) * 0.6, 0.12, 0.45);
        if (rn >= CAP.rockets) continue;
        d.position.set(bl.x, 0.72, -bl.z);
        // Slight wobble in flight.
        d.rotation.set(Math.sin(bl.travelled * 3 + bl.x) * 0.06, Math.sin(bl.travelled * 2.3) * 0.06 + (bl.dir === -1 ? Math.PI : 0), bl.travelled * 6);
        d.scale.set(1.9, 1.9, 1.9);
        d.updateMatrix();
        rockets.setMatrixAt(rn++, d.matrix);
        d.scale.set(1, 1, 1);
        continue;
      }
      if (bl.tank) {
        if (sn >= 64) continue;
        d.position.set(bl.x, 0.95, -bl.z);
        d.scale.set(1, 1, 2.2); // stretched like a tracer
        d.updateMatrix();
        shells.setMatrixAt(sn++, d.matrix);
        d.scale.set(1, 1, 1);
        continue;
      }
      if (n >= CAP.bullets) break;
      // Flamethrower: short fat orange-red blobs of fire; laser: a long thin cyan beam; others: the usual tracer
      // (the box is 0.9 long at scale 1).
      const base = bl.weapon === 'flame' ? 0.6 : bl.weapon === 'laser' ? 3.5 : 1;
      const thick = bl.weapon === 'flame' ? 2.4 : bl.weapon === 'laser' ? 0.8 : 1;
      // A platoon's tracer (`shown` 2) is a little thicker, like the big figure firing it, and reaches back toward
      // its gun up to where its next shot will be (never behind the gun).
      const platoon = bl.shown === 2;
      const gap = BULLET_SPEED / (WEAPONS[bl.weapon]?.rate ?? 3);
      const len = platoon ? Math.max(base, Math.min(bl.travelled, 0.9 * gap) / 0.9) : base;
      const back = ((len - base) * 0.9) / 2;
      const bd = bl.dir ?? 1;
      d.position.set(bl.x - (bl.slope ?? 0) * back, 0.62, -(bl.z - bd * back));
      d.rotation.set(0, bd < 0 ? Math.PI + (bl.slope ? Math.atan(bl.slope) : 0) : bl.slope ? -Math.atan(bl.slope) : 0, 0);
      const w = thick * (platoon ? 1.5 : 1);
      d.scale.set(w, w, len);
      d.updateMatrix();
      bullets.setColorAt(n, bl.weapon === 'flame' ? FLAME_TINT[(bl.x * 7 | 0) & 1] : bl.weapon === 'laser' ? LASER_TINT : dark ? DARK_TINT : emperor ? EMPEROR_TINT[n & 1] : phoenix ? PHOENIX_TINT[n & 1] : bolt ? BOLT_TINT[n & 1] : arctic || pet.iceShots ? ARCTIC_TINT[n & 1] : TRACER_TINT);
      bullets.setMatrixAt(n++, d.matrix);
    }
    bullets.count = n;
    if (bullets.instanceColor) bullets.instanceColor.needsUpdate = true;
    d.scale.set(1, 1, 1);
    trails.count = trailHeads.count = tn;
    rockets.count = rn;
    let pn = 0;
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i];
      p.life -= dt;
      if (p.life <= 0) { puffs.splice(i, 1); continue; }
      p.x += p.vx * dt; p.z += p.vz * dt; p.y += 0.6 * dt;
      p.vx *= 0.9; p.vz *= 0.9;
      const k = 1 - p.life / p.max;
      // Grows as it spreads, shrinks away at the end.
      const sc = p.size * (1 + 2.2 * k) * Math.min(1, p.life * 4);
      d.position.set(p.x, p.y, p.z);
      d.rotation.set(0, 0, 0);
      d.scale.set(sc, sc, sc);
      d.updateMatrix();
      smoke.setMatrixAt(pn++, d.matrix);
    }
    smoke.count = pn;
    d.scale.set(1, 1, 1);
    shells.count = sn;
    flashes.count = f;
    shadows.count = sh;

    for (const m of all) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }

  // Golden uniform: the glowing pieces follow each soldier; sparkles pop up around random soldiers and fade.
  function syncGold(game, time, count) {
    for (let j = 0; j < count; j++) {
      soldierBodies.getMatrixAt(j, mtx);
      goldGlow.setMatrixAt(j, mtx);
    }
    goldGlow.count = count;
    goldGlow.material.color.setScalar(0.85 + 0.15 * Math.sin(time * 5));
    let n = 0;
    for (let k = 0; k < SPARKLES && count > 0; k++) {
      const cycle = time * 1.3 + k * 0.618;
      const slot = Math.floor(cycle), life = cycle - slot;
      const h = (slot * 2654435761 + k * 40503) >>> 0;
      soldierBodies.getMatrixAt(h % count, mtx);
      const e = mtx.elements, sc = Math.hypot(e[0], e[1], e[2]);
      const ox = (((h >>> 8) & 255) / 255 - 0.5) * 0.7 * sc, oy = (0.25 + (((h >>> 16) & 255) / 255) * 0.9) * sc;
      const size = Math.sin(life * Math.PI) * (0.6 + 0.6 * ((h >>> 24) / 255));
      d.position.set(e[12] + ox, e[13] + oy + life * 0.3, e[14] + (((h >>> 4) & 15) / 15 - 0.5) * 0.4 * sc);
      d.rotation.set(0, time * 3 + k, 0);
      d.scale.set(size, size * 1.6, size);
      d.updateMatrix();
      sparkles.setMatrixAt(n++, d.matrix);
    }
    sparkles.count = n;
    d.scale.set(1, 1, 1);
  }

  return {
    sync,
    dispose() {
      for (const m of all) { scene.remove(m); m.geometry.dispose(); m.dispose(); }
      scene.remove(petMesh); petMesh.geometry.dispose(); gearGeo?.dispose();
      scene.remove(guardBubble); guardBubble.geometry.dispose(); guardBubble.material.dispose();
      if (goldPet) { petMat.dispose(); petEnv?.dispose(); }
      if (petTag) { scene.remove(petTag.sprite); petTag.dispose(); }
      if (gold) { metalMat.dispose(); env?.dispose(); goldGlow.material.dispose(); sparkles.material.dispose(); }
    },
  };
}
