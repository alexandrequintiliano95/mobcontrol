// Renderer, scene, camera and lighting.
import {
  WebGLRenderer, Scene, PerspectiveCamera, HemisphereLight, DirectionalLight, Fog, CanvasTexture, SRGBColorSpace,
} from 'three';

export const SKY_TOP = '#8ec5ff';
export const HORIZON = '#ffd29a';

function skyTexture(top = SKY_TOP, mid = '#ffc9a0', bottom = HORIZON) {
  const c = document.createElement('canvas');
  c.width = 2; c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, top);
  g.addColorStop(0.55, mid);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 2, 256);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export function createStage(container) {
  let cap = 2;
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
  container.appendChild(renderer.domElement);

  const scene = new Scene();
  scene.background = skyTexture();
  scene.fog = new Fog(HORIZON, 45, 120);

  const sky = new HemisphereLight(0xfff4e0, 0xc98f4e, 2.2);
  scene.add(sky);
  const sun = new DirectionalLight(0xffe2b8, 2.2);
  sun.position.set(-6, 12, 5);
  scene.add(sun);

  const camera = new PerspectiveCamera(50, 1, 0.1, 220);

  function resize() {
    const w = container.clientWidth || 1, h = container.clientHeight || 1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();

  return {
    renderer, scene, camera, resize,
    setPixelRatioCap(next) { cap = next; resize(); },
    setTheme(theme, night = false) {
      scene.background?.dispose?.();
      // Night modifier: dark sky, dim light and close fog, so zombies show up late.
      sky.intensity = night ? 0.9 : 2.2;
      sun.intensity = night ? 0.6 : 2.2;
      scene.fog.near = night ? 28 : 45;
      scene.fog.far = night ? 70 : 120;
      if (night) {
        scene.background = skyTexture('#05070f', '#111a33', '#1c2540');
        scene.fog.color.set('#141b30');
      } else if (theme === 'snow') {
        scene.background = skyTexture('#9fb4c8', '#dfe8f0', '#f2f6fa');
        scene.fog.color.set('#e8eef4');
      } else if (theme === 'forest') {
        scene.background = skyTexture('#7fb0d8', '#c8dcc0', '#a8c49a');
        scene.fog.color.set('#a9c29c');
      } else if (theme === 'base') {
        scene.background = skyTexture('#8fa3b5', '#c9c3a8', '#bdb48f');
        scene.fog.color.set('#bdb594');
      } else if (theme === 'river') {
        scene.background = skyTexture('#6fb6ff', '#bfe3ff', '#e6f4ff');
        scene.fog.color.set('#d6ecff');
      } else if (theme === 'city') {
        scene.background = skyTexture('#6f86a8', '#b9a7a0', '#d9b99a');
        scene.fog.color.set('#c9b4a0');
      } else {
        scene.background = skyTexture();
        scene.fog.color.set(HORIZON);
      }
    },
    get pixelRatioCap() { return cap; },
  };
}
