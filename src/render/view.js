// Ties the 3D pieces together and follows the squad with the camera.
import { createStage } from './stage.js';
import { buildWorld } from './world.js';
import { createActors } from './actors.js';
import { createProps } from './props.js';
import { createEffects } from './effects.js';
import { ROAD_HALF, SURPRISES } from '../config.js';

// The camera pulls back as the road gets wider (tuned for a 3.6 half-width).
const ZOOM = ROAD_HALF / 3.6;

export function createView(container) {
  const stage = createStage(container);
  const { renderer, scene, camera } = stage;
  let world = null, actors = null, extras = [];
  let time = 0, camX = 0;
  // Frame-rate watchdog: lower the pixel ratio when the device struggles.
  let slowFor = 0, avg = 1 / 60;

  function load(game) {
    world?.dispose();
    actors?.dispose();
    for (const e of extras) e.dispose?.();
    world = buildWorld(scene, game.level);
    stage.setTheme(game.level.bonus ? 'river' : game.level.theme ?? (game.level.number % 2 === 0 ? 'city' : 'desert'), (game.level.modifiers ?? []).includes('night'));
    actors = createActors(scene, game.skin, renderer, { gold: !!game.petGold, emperor: game.skin === 'emperor', phoenix: game.skin === 'phoenix', arctic: game.skin === 'arctic' || game.petLook === 'arctic', bolt: game.skin === 'bolt', iceShots: game.shots === 'ice', name: game.petName ?? '', river: !!game.level.bonus, spec: game.pet?.spec ?? SURPRISES[game.level.surprise]?.dog?.spec ?? null });
    extras = view.extraFactories.map((make) => make(scene, game));
    camX = game.squad.x * 0.4;
    warmUp();
  }

  // Builds every shader and uploads every texture of the stage now, while the countdown runs, instead of the first
  // time each thing shows up mid-run (the first blast, the tank, the boss), when it would cost a hitch.
  function warmUp() {
    const hidden = [];
    scene.traverse((o) => {
      if (!o.visible) { hidden.push(o); o.visible = true; }
      for (const m of [o.material].flat()) if (m?.map) renderer.initTexture(m.map);
    });
    try { renderer.compile(scene, camera); } catch { /* only a head start: anything left builds on first sight */ }
    for (const o of hidden) o.visible = false;
  }

  function placeCamera(game, dt) {
    const target = game.squad.x * 0.4;
    camX += (target - camX) * Math.min(1, dt * 4);
    let shakeX = 0, shakeY = 0;
    for (const e of extras) {
      if (e.shake > 0) {
        shakeX += (Math.random() - 0.5) * e.shake;
        shakeY += (Math.random() - 0.5) * e.shake;
      }
    }
    camera.position.set(camX + shakeX, 12.5 * ZOOM + shakeY, -game.squad.z + 14 * ZOOM);
    camera.lookAt(camX, 0, -game.squad.z - 7);
  }

  function watchFps(dt) {
    if (dt <= 0 || dt > 0.5) return;
    avg += (dt - avg) * 0.05;
    if (avg > 1 / 45) slowFor += dt; else slowFor = 0;
    if (slowFor > 2 && stage.pixelRatioCap > 1) {
      stage.setPixelRatioCap(stage.pixelRatioCap > 1.5 ? 1.5 : 1);
      slowFor = 0;
    }
  }

  function render(game, events, dt) {
    time += dt;
    watchFps(dt);
    placeCamera(game, dt);
    world?.tick?.(dt, camera);
    actors?.sync(game, time, camera);
    for (const e of extras) {
      for (const ev of events) e.handle?.(ev);
      e.sync?.(game, time, camera, dt);
      e.update?.(dt, camera);
    }
    renderer.render(scene, camera);
  }

  const view = {
    load,
    render,
    resize: stage.resize,
    get fps() { return 1 / avg; },
    // Later pieces (props, effects) register here: (scene, game) => { handle?, sync?, update?, shake?, dispose }.
    extraFactories: [createProps, (scene, game) => createEffects(scene, game)],
  };
  return view;
}
