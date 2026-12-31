// Barrels (with riders or a weapon on top), gates and the boss.
import { Group, Mesh, MeshLambertMaterial, MeshBasicMaterial, PlaneGeometry, BoxGeometry, SphereGeometry, DoubleSide, AdditiveBlending, CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import { ROAD_HALF, BARREL_RADIUS, CARDS, MODIFIERS, WEAPONS } from '../config.js';
import { truckGeometry, barrelGeometry, soldierGeometry, weaponGeometry, gateFrameGeometry, bossGeometry, bossArmGeometry, raftGeometry, cageGeometry } from './geometry.js';
import { BOSS, BOSS_SPECIALS, BOSS_RISE } from '../config.js';
import { createLabel } from './labels.js';

const RED = 0xe5484d, BLUE = 0x3b82f6, GRAY = 0x9aa0a6;
// Card panel colors.
// Name tag colors of weapon pickups, so each one reads at a glance.
const WEAPON_TAG = { smg: '#0ea5e9', sniper: '#7c3aed', bazooka: '#4d7c0f', ak47: '#b45309', minigun: '#dc2626', shotgun: '#be185d', tank: '#3f6212', flame: '#ea580c', laser: '#0891b2' };
// The Elite card panel: the gold of the new-weapon notice, with a band of light that sweeps across it.
function eliteTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 16;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 256, 0);
  g.addColorStop(0, '#f2b705'); g.addColorStop(0.3, '#ffd23f'); g.addColorStop(0.45, '#ffe066');
  g.addColorStop(0.5, '#fff6c2'); g.addColorStop(0.55, '#ffe066'); g.addColorStop(0.7, '#ffd23f'); g.addColorStop(1, '#f2b705');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 16);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = RepeatWrapping;
  t.repeat.set(0.6, 1);
  return t;
}
const CARD_COLOR = { fire: 0xff7a1a, demolish: 0x9b5de5, fury: 0xffd23f, hunter: 0xdc2626, airstrike: 0x64748b, reinforce: 0x0ea5e9 };
const visibleZ = (game, z) => z > game.squad.z - 12 && z < game.squad.z + 80;

export function createProps(scene, game) {
  const root = new Group();
  scene.add(root);
  const material = new MeshLambertMaterial({ vertexColors: true });
  const shared = {
    barrel: barrelGeometry(),
    rider: soldierGeometry(),
    frame: gateFrameGeometry(ROAD_HALF),
    panel: new PlaneGeometry(ROAD_HALF - 0.16, 1.72),
    weapons: {},
    // River stage: barrels float on rafts.
    raft: game.level.bonus ? raftGeometry() : null,
    // Operation 2: the cage.
    cage: game.barrels.some((b) => b.cage) ? cageGeometry() : null,
  };
  const labels = [];
  const label = (opts) => { const l = createLabel(opts); labels.push(l); return l; };

  const barrels = game.barrels.map((b) => {
    const group = new Group();
    const body = new Mesh(b.cage ? shared.cage : shared.barrel, material);
    group.add(body);
    if (b.cage) {
      const hp = label({ width: 256, height: 128, worldHeight: 0.75 });
      hp.sprite.position.set(0, 1.15, 1.35);
      group.add(hp.sprite);
      // The soldiers inside jump and wave until somebody opens it.
      const inside = [-1.05, -0.35, 0.35, 1.05, -0.7, 0, 0.7].map((x, i) => {
        const rider = new Mesh(shared.rider, material);
        rider.position.set(x, 0.24, i < 4 ? 0.45 : -0.45);
        rider.scale.setScalar(1.25);
        group.add(rider);
        return rider;
      });
      const badge = label({ width: b.hostage ? 380 : 200, height: 96, worldHeight: 0.95 });
      badge.set(b.hostage ? `REFÉNS +${b.reward.count}` : `+${b.reward.count}`, '#1b1d2a', 'rgba(255,210,63,0.97)');
      badge.sprite.position.set(0, 3.05, 0);
      group.add(badge.sprite);
      group.position.set(b.x, 0, -b.z);
      root.add(group);
      return { ref: b, group, body, hp, inside, lastHp: b.hp, pulse: 0 };
    }
    if (shared.raft) { group.add(new Mesh(shared.raft, material)); body.position.y = 0.19; }
    const hp = label({ width: 256, height: 128, worldHeight: 0.75 });
    hp.sprite.position.set(0, 0.7, BARREL_RADIUS + 0.05);
    group.add(hp.sprite);
    if (b.reward.kind === 'soldiers') {
      const shown = Math.min(3, b.reward.count);
      for (let i = 0; i < shown; i++) {
        const rider = new Mesh(shared.rider, material);
        const a = (i / shown) * Math.PI * 2 + 0.6;
        rider.position.set(shown > 1 ? Math.cos(a) * 0.32 : 0, 1.27, shown > 1 ? Math.sin(a) * 0.32 : 0);
        rider.rotation.y = Math.PI;
        group.add(rider);
      }
      const badge = label({ width: 160, height: 96, worldHeight: 0.5 });
      badge.set(`+${b.reward.count}`, '#ffffff', 'rgba(37,99,235,0.95)');
      badge.sprite.position.set(0, 2.75, 0);
      group.add(badge.sprite);
    } else {
      const wid = b.reward.kind === 'tank' ? 'tank' : b.reward.kind === 'vehicle' ? 'truck' : b.reward.weapon;
      const geo = (shared.weapons[wid] ??= weaponGeometry(wid));
      const weapon = new Mesh(geo, material);
      // Big, and shown from the side so the shape of each gun reads (it only sways, never turns edge-on).
      weapon.scale.setScalar(wid === 'tank' ? 1.8 : wid === 'truck' ? 0.55 : 2.8);
      weapon.position.set(0, 1.95, 0);
      group.add(weapon);
      group.userData.weapon = weapon;
      const tag = label({ width: 320, height: 96, worldHeight: 0.85 });
      tag.set(wid === 'tank' ? 'TANQUE' : wid === 'truck' ? 'CAMINHÃO' : WEAPONS[wid].label.toUpperCase(), '#ffffff', wid === 'truck' ? 'rgba(85,107,47,0.95)' : WEAPON_TAG[wid] ?? 'rgba(20,24,40,0.9)');
      tag.sprite.position.set(0, 3.2, 0);
      group.add(tag.sprite);
      group.userData.tag = tag;
    }
    group.position.set(b.x, 0, -b.z);
    root.add(group);
    return { ref: b, group, body, hp, lastHp: b.hp, pulse: 0 };
  });

  const gates = game.gates.map((g) => {
    const group = new Group();
    group.add(new Mesh(shared.frame, material));
    const panelMat = new MeshBasicMaterial({ color: RED, transparent: true, opacity: 0.45, side: DoubleSide, depthWrite: false });
    const panel = new Mesh(shared.panel, panelMat);
    panel.position.y = 0.95;
    group.add(panel);
    const text = label({ width: 256, height: 128, worldHeight: 1.1 });
    text.sprite.position.set(0, 1.05, 0.05);
    group.add(text.sprite);
    group.position.set((g.side * ROAD_HALF) / 2, 0, -g.z);
    root.add(group);
    return { ref: g, group, panelMat, text, last: null, pulse: 0, fade: 1 };
  });

  // Card choices: one panel per option across the whole road, like gates.
  const cardFrames = {};
  const cards = (game.cards ?? []).map((c) => {
    const group = new Group();
    const k = c.options.length, w = (2 * ROAD_HALF) / k;
    const frame = (cardFrames[k] ??= { frame: gateFrameGeometry(w - 0.1), panel: new PlaneGeometry(w - 0.26, 1.72) });
    const panels = c.options.map((id, i) => {
      const x = -ROAD_HALF + (i + 0.5) * w;
      const post = new Mesh(frame.frame, material);
      post.position.x = x;
      group.add(post);
      const elite = id === 'elite';
      const mat = elite
        ? new MeshBasicMaterial({ map: eliteTexture(), transparent: true, opacity: 0.95, side: DoubleSide, depthWrite: false })
        : new MeshBasicMaterial({ color: CARD_COLOR[id] ?? GRAY, transparent: true, opacity: 0.55, side: DoubleSide, depthWrite: false });
      const panel = new Mesh(frame.panel, mat);
      panel.position.set(x, 0.95, 0);
      group.add(panel);
      const text = label({ width: 384, height: 128, worldHeight: Math.min(1.1, (w - 0.4) / 3) });
      text.set(CARDS[id].label.toUpperCase(), '#ffffff');
      text.sprite.position.set(x, 1.05, 0.05);
      group.add(text.sprite);
      return { id, mat, group };
    });
    group.position.set(0, 0, -c.z);
    root.add(group);
    return { ref: c, group, panels, fade: 1 };
  });

  // Tint (r, g, b) and size of each boss. Blindado is steel grey, Saltador a lighter green, Divisor purple.
  const BOSS_LOOK = { brute: [1, 1, 1, 4], summoner: [0.8, 0.65, 1.4, 4.4], charger: [1.5, 0.6, 0.5, 3.4],
    jumper: [0.75, 1.35, 0.55, 3.7], armored: [0.62, 0.68, 0.8, 4.6], splitter: [1.35, 0.55, 1.25, 4.2] };
  const look = BOSS_LOOK[game.boss.kind] ?? BOSS_LOOK.brute;
  const bossMaterial = new MeshLambertMaterial({ vertexColors: true });
  bossMaterial.color.setRGB(look[0], look[1], look[2]);
  const boss = new Group();
  const bossBody = new Mesh(bossGeometry({ arms: false, eyes: false }), bossMaterial);
  const armGeo = bossArmGeometry();
  const arms = [-1, 1].map((side) => {
    const arm = new Mesh(armGeo, bossMaterial);
    arm.position.set(side * 0.4, 0.8, -0.05);
    boss.add(arm);
    return arm;
  });
  boss.add(bossBody);
  // Glowing eyes: unlit so they ignore scene lighting, plus a pulsing additive halo.
  const eyeGeo = new BoxGeometry(0.07, 0.05, 0.03);
  const haloGeo = new SphereGeometry(0.07, 10, 8);
  const eyeMat = new MeshBasicMaterial({ color: 0xff2020 });
  const haloMat = new MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.6, blending: AdditiveBlending, depthWrite: false });
  const halos = [-0.07, 0.07].map((x) => {
    const eye = new Mesh(eyeGeo, eyeMat);
    eye.position.set(x, 1.03, -0.24);
    const halo = new Mesh(haloGeo, haloMat);
    halo.position.set(x, 1.03, -0.25);
    boss.add(eye, halo);
    return halo;
  });
  const bossScale = look[3] * ((game.level.modifiers ?? []).includes('giantBoss') || game.level.boss.giant ? MODIFIERS.giantBoss.scale : 1);
  boss.scale.setScalar(bossScale);
  boss.rotation.y = Math.PI;
  root.add(boss);

  // Allied tank (one per operation).
  const tankGeo = weaponGeometry('tank');
  const tank = new Mesh(tankGeo, material);
  tank.scale.setScalar(2.4);
  tank.visible = false;
  root.add(tank);
  // The truck the squad drives (vehicle barrel): the soldiers are inside, so it is drawn instead of them.
  const truck = new Mesh(truckGeometry(), material);
  truck.visible = false;
  root.add(truck);
  let tankFlash = 0, lastTankHp = null, fallen = 0, fury = 0;

  function sync(g, time, camera, dt = 1 / 60) {
    truck.visible = g.phase === 'run' && g.time < (g.truckUntil ?? 0);
    if (truck.visible) {
      truck.position.set(g.squad.x, Math.abs(Math.sin(time * 18)) * 0.05, -g.squad.z);
      truck.rotation.set(0, 0, Math.sin(time * 9) * 0.02);
      truck.scale.setScalar(1.1);
    }
    for (const b of barrels) {
      const o = b.ref;
      b.group.visible = o.alive && visibleZ(g, o.z);
      if (!b.group.visible) continue;
      if (o.hp !== b.lastHp) { b.pulse = 0.09; b.lastHp = o.hp; }
      b.pulse = Math.max(0, b.pulse - dt);
      b.body.scale.setScalar(1 + b.pulse);
      b.inside?.forEach((r, i) => { r.position.y = 0.24 + Math.abs(Math.sin(time * 7 + i * 1.3)) * 0.22; r.rotation.y = Math.sin(time * 5 + i * 2) * 0.5; });
      // On the river the rafts bob on the water.
      if (shared.raft) { b.group.position.y = Math.sin(time * 2 + o.id) * 0.05; b.group.rotation.z = Math.sin(time * 1.6 + o.id * 2) * 0.04; }
      b.hp.sprite.scale.set(1.5 * (1 + b.pulse * 4), 0.75 * (1 + b.pulse * 4), 1);
      // Hostages: the cage cannot be shot, it says how many guards are left instead of a number of hits.
      if (o.hostage) {
        const left = g.zombies.reduce((c, z) => c + (z.guard && z.alive && z.hostage === o.id ? 1 : 0), 0);
        b.hp.sprite.scale.set(1.9, 0.95, 1);
        b.hp.sprite.position.y = 2.15;
        b.hp.set(`${left} GUARDA${left === 1 ? '' : 'S'}`, '#ff6b6b');
      } else b.hp.set(String(Math.max(1, Math.ceil(o.hp))), b.pulse > 0 ? '#ffe066' : '#ffffff');
      // A barrel of the weapon the squad already has gives extra ammo: its tag says so.
      const tag = b.group.userData.tag;
      if (tag && o.reward.kind === 'weapon') {
        if (o.reward.weapon === g.squad.weapon) tag.set('MUNIÇÃO EXTRA', '#1b1d2a', '#7cf29a');
        else tag.set(WEAPONS[o.reward.weapon].label.toUpperCase(), '#ffffff', WEAPON_TAG[o.reward.weapon] ?? 'rgba(20,24,40,0.9)');
      }
      if (b.group.userData.weapon) b.group.userData.weapon.rotation.y = Math.PI / 2 + Math.sin(time * 1.8 + o.id) * 0.45;
    }
    for (const gt of gates) {
      const o = gt.ref;
      if (o.passed) gt.fade = Math.max(0, gt.fade - dt * 3);
      gt.group.visible = gt.fade > 0 && visibleZ(g, o.z);
      if (!gt.group.visible) continue;
      const v = Math.round(o.value);
      if (v !== gt.last) { gt.pulse = gt.last === null ? 0 : 0.12; gt.last = v; }
      gt.pulse = Math.max(0, gt.pulse - dt);
      const color = v > 0 ? BLUE : v < 0 ? RED : GRAY;
      gt.panelMat.color.setHex(color);
      gt.panelMat.opacity = 0.45 * gt.fade + gt.pulse * 2;
      gt.text.set(v > 0 ? `+${v}` : String(v), '#ffffff');
      gt.group.scale.setScalar(1 + gt.pulse * 0.6);
    }
    for (const cd of cards) {
      const o = cd.ref;
      if (o.passed) cd.fade = Math.max(0, cd.fade - dt * 2.5);
      cd.group.visible = cd.fade > 0 && visibleZ(g, o.z);
      if (!cd.group.visible) continue;
      const pulse = 0.5 + 0.5 * Math.sin(time * 5);
      for (const p of cd.panels) {
        // After the pick, the chosen panel flashes and the others fade out.
        const chosen = o.passed && p.id === o.picked;
        p.mat.opacity = o.passed ? (chosen ? 0.9 * cd.fade : 0.2 * cd.fade) : p.id === 'elite' ? 0.95 : 0.45 + 0.2 * pulse;
        if (p.mat.map) p.mat.map.offset.x = (time * 0.35) % 1;
      }
    }
    const tk = g.tank;
    tank.visible = !!tk?.alive;
    if (tank.visible) {
      if (lastTankHp !== null && tk.hp < lastTankHp) tankFlash = 0.15;
      lastTankHp = tk.hp;
      tankFlash = Math.max(0, tankFlash - dt);
      const recoil = Math.max(0, tk.cooldown - (1 / 1.2 - 0.15)) * 2;
      tank.position.set(tk.x, 0.45 + Math.abs(Math.sin(time * 10)) * 0.04, -tk.z + recoil);
      tank.rotation.z = tankFlash ? Math.sin(time * 80) * 0.05 : 0;
    }
    const bo = g.boss;
    boss.visible = bo.alive && visibleZ(g, bo.z);
    if (boss.visible) {
      const glow = 0.5 + 0.5 * Math.sin(time * 6);
      haloMat.opacity = 0.35 + 0.45 * glow;
      for (const h of halos) h.scale.setScalar(0.85 + 0.35 * glow);
      // Operation 5's boss: falls on its back (its eyes go out), then gets up redder and bigger (see BOSS_RISE).
      const down = bo.downUntil != null;
      fallen = Math.max(0, Math.min(1, fallen + (down ? dt * 3.2 : -dt * 3)));
      fury = Math.min(1, fury + (bo.furious ? dt * 2 : 0));
      eyeMat.color.setHex(down ? 0x3a0a0a : 0xff2020);
      for (const h of halos) h.visible = !down;
      if (bo.furious) {
        const beat = 0.5 + 0.5 * Math.sin(time * 11);
        bossMaterial.color.setRGB(look[0] + fury * (0.9 + 0.35 * beat), look[1] * (1 - 0.55 * fury), look[2] * (1 - 0.55 * fury));
        boss.scale.setScalar(bossScale * (1 + (BOSS_RISE.scale - 1) * fury));
      }
      boss.rotation.x = -1.45 * fallen * fallen;
      // It faces the squad; when the squad walks past it, it turns around over BOSS.turn seconds (see the sim).
      const faceY = (f) => (f > 0 ? 0 : Math.PI);
      const turning = bo.turnAt != null ? Math.min(1, Math.max(0, 1 - (bo.turnAt - g.time) / BOSS.turn)) : 0;
      boss.rotation.y = faceY(bo.face ?? -1) + (faceY(-(bo.face ?? -1)) - faceY(bo.face ?? -1)) * turning;
      if (down) {
        arms[0].rotation.set(-0.2, 0, 1.2 * fallen);
        arms[1].rotation.set(-0.2, 0, -1.2 * fallen);
        bossBody.rotation.x = 0;
        boss.position.set(bo.x, 0.35 * fallen, -bo.z);
        boss.rotation.z = 0;
      } else if (bo.jump) {
        // Saltador in the air: a high arc, arms up, tucked forward.
        const k = Math.min(1, bo.jump.t / BOSS_SPECIALS.jumper.time);
        arms[0].rotation.set(-2.6, 0, 0.3);
        arms[1].rotation.set(-2.6, 0, -0.3);
        bossBody.rotation.x = -0.3;
        boss.position.set(bo.x, Math.sin(k * Math.PI) * 4, -bo.z);
        boss.rotation.z = 0;
      } else if (bo.engaged) {
        // Punching: arms alternate, one blow per bite, body lunges forward on each hit.
        const t = (bo.biteTimer * BOSS.killRate) % 1;
        const hit = Math.sin(t * Math.PI);
        const left = Math.floor(time * BOSS.killRate) % 2 === 0;
        arms[0].rotation.set(left ? -0.3 - hit * 2.2 : -0.6, 0, left ? 0.2 : 0);
        arms[1].rotation.set(left ? -0.6 : -0.3 - hit * 2.2, 0, left ? 0 : -0.2);
        bossBody.rotation.x = -hit * 0.25;
        boss.position.set(bo.x, Math.abs(Math.sin(time * 9)) * 0.15, -bo.z - (bo.face ?? -1) * hit * 0.4);
        boss.rotation.z = 0;
      } else {
        const step = bo.active ? Math.sin(time * 4) : 0;
        arms[0].rotation.set(-0.5 + step * 0.5, 0, 0.1);
        arms[1].rotation.set(-0.5 - step * 0.5, 0, -0.1);
        bossBody.rotation.x = 0;
        boss.position.set(bo.x, Math.abs(step) * 0.25, -bo.z);
        boss.rotation.z = step * 0.06;
      }
    }
  }

  return {
    sync,
    dispose() {
      scene.remove(root);
      for (const l of labels) l.dispose();
      for (const gt of gates) gt.panelMat.dispose();
      for (const cd of cards) for (const p of cd.panels) { p.mat.map?.dispose(); p.mat.dispose(); }
      for (const f of Object.values(cardFrames)) { f.frame.dispose(); f.panel.dispose(); }
      shared.barrel.dispose(); shared.raft?.dispose(); shared.cage?.dispose(); shared.rider.dispose(); shared.frame.dispose(); shared.panel.dispose();
      for (const w of Object.values(shared.weapons)) w.dispose();
      bossBody.geometry.dispose();
      armGeo.dispose();
      tankGeo.dispose();
      bossMaterial.dispose();
      eyeGeo.dispose(); haloGeo.dispose(); eyeMat.dispose(); haloMat.dispose();
      material.dispose();
    },
  };
}
