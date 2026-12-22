import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';

const pngSize = (file) => { const b = readFileSync(file); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
test('the manifest is installable', () => {
  const m = JSON.parse(readFileSync('manifest.webmanifest', 'utf8'));
  for (const k of ['name', 'short_name', 'background_color', 'theme_color']) assert.ok(m[k]);
  assert.equal(m.start_url, './'); assert.equal(m.scope, './'); assert.equal(m.display, 'fullscreen'); assert.equal(m.orientation, 'portrait');
  for (const [size, purpose] of [['192x192', 'any'], ['512x512', 'any'], ['512x512', 'maskable']]) {
    const icon = m.icons.find((i) => i.sizes === size && i.purpose === purpose && i.type === 'image/png');
    assert.ok(icon, `${size} ${purpose}`); assert.deepEqual(pngSize(icon.src), size.split('x').map(Number));
  }
});
test('the service worker precaches every file the game needs', () => {
  const sw = readFileSync('sw.js', 'utf8');
  const assets = [...sw.match(/const ASSETS = \[([\s\S]*?)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  for (const a of assets.filter((a) => a !== './')) assert.ok(existsSync(a), `missing ${a}`);
  const needed = ['./index.html', './manifest.webmanifest', ...['src', 'css', 'vendor', 'icons', 'sounds'].flatMap((d) => readdirSync(d, { recursive: true }).filter((f) => /\.\w+$/.test(f)).map((f) => `./${d}/${f.split(String.fromCharCode(92)).join('/')}`))];
  for (const f of needed) assert.ok(assets.includes(f), `sw.js does not precache ${f}`);
});
test('index.html links the manifest and the iPhone icon', () => {
  const html = readFileSync('index.html', 'utf8');
  for (const s of ['rel="manifest"', 'rel="apple-touch-icon"', 'viewport-fit=cover', 'name="theme-color"']) assert.ok(html.includes(s), s);
});
test('the service worker goes to the network first, so a new deploy never mixes old and new modules', () => {
  const sw = readFileSync('sw.js', 'utf8');
  const fetchHandler = sw.slice(sw.indexOf("addEventListener('fetch'"));
  assert.ok(fetchHandler.includes('fetch(req)') && fetchHandler.includes('Promise.race([network'));
});
test('a slow network falls back to the cache after a few seconds instead of hanging', () => {
  const sw = readFileSync('sw.js', 'utf8');
  assert.match(sw, /NETWORK_TIMEOUT_MS\s*=\s*\d+/);
  assert.ok(sw.includes('setTimeout'));
});
test('the install guide fits the device and browser', async () => {
  const { installGuide } = await import('../src/pwa.js');
  const iphoneSafari = installGuide('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1', false);
  assert.equal(iphoneSafari.kind, 'ios');
  assert.ok(iphoneSafari.steps.some((s) => s.includes('Compartilhar')) && iphoneSafari.steps.some((s) => s.includes('Adicionar à Tela de Início')));
  const iphoneChrome = installGuide('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) CriOS/120.0 Mobile Safari/604.1', false);
  assert.ok(iphoneChrome.steps[0].includes('Safari'));
  const android = installGuide('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/120.0 Mobile Safari/537.36', true);
  assert.equal(android.kind, 'android'); assert.equal(android.button, true);
  const androidNoPrompt = installGuide('Mozilla/5.0 (Linux; Android 14; SM-S911B) SamsungBrowser/23.0 Chrome/115.0 Mobile Safari/537.36', false);
  assert.equal(androidNoPrompt.button, false);
  assert.ok(androidNoPrompt.steps.some((s) => s.includes('tela inicial')));
  const desktop = installGuide('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0 Safari/537.36', false);
  assert.equal(desktop.kind, 'desktop');
});

test('a page whose files came half new and half old, and could not start, is loaded again 3 times at most, and never once the game is on', () => {
  const html = readFileSync('index.html', 'utf8');
  const code = html.match(/<script>([\s\S]*?)<\/script>\s*<script type="module" src="src\/main\.js" onerror="startAgain\(\)">/)[1];
  const page = (kept, canvas) => {
    let loads = 0;
    const store = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)) };
    const start = new Function('document', 'sessionStorage', 'location', 'setTimeout', 'addEventListener', `${code}; return startAgain;`)(
      { querySelector: () => canvas }, store, { reload: () => loads++ }, (f) => f(), () => {});
    start();
    return loads;
  };
  const kept = new Map();
  assert.equal(page(kept, {}), 0, 'the game is on: an error in the middle of a run reloads nothing');
  assert.deepEqual([1, 2, 3, 4, 5].map(() => page(kept, null)), [1, 1, 1, 0, 0]);
});
