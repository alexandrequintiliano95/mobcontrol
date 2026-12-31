// Service worker: precache everything; network first, cache when offline.
const CACHE = 'esquadrao-z-v1';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './sounds/bark.mp3',
  './sounds/shotgun.mp3',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/menu-bg.jpg',
  './icons/map-avatar.jpg',
  './icons/skins/blue.jpg',
  './icons/skins/camo.jpg',
  './icons/skins/desert.jpg',
  './icons/skins/black.jpg',
  './icons/skins/red.jpg',
  './icons/skins/gold.jpg',
  './icons/skins/arctic.jpg',
  './icons/skins/emperor.jpg',
  './icons/skins/phoenix.jpg',
  './icons/skins/bolt.jpg',
  './src/account.js',
  './src/recorder.js',
  './src/audio.js',
  './src/autopilot.js',
  './src/clock.js',
  './src/cloud.js',
  './src/config.js',
  './src/champ.js',
  './src/device.js',
  './src/flags.js',
  './src/formation.js',
  './src/help.js',
  './src/news.js',
  './src/map.js',
  './src/input.js',
  './src/level.js',
  './src/main.js',
  './src/prank.js',
  './src/push.js',
  './src/move.js',
  './src/progress.js',
  './src/ranking.js',
  './src/pwa.js',
  './src/render/actors.js',
  './src/render/effects.js',
  './src/render/geometry.js',
  './src/render/labels.js',
  './src/render/props.js',
  './src/render/stage.js',
  './src/render/view.js',
  './src/render/world.js',
  './src/rng.js',
  './src/sim.js',
  './src/storage.js',
  './src/surprises.js',
  './src/discovery.js',
  './src/emblem.js',
  './src/ui.js',
  './src/update.js',
  './src/week.js',
  './vendor/three.module.min.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// On a weak signal the network can hang for a long time: after this, play from the cache.
const NETWORK_TIMEOUT_MS = 3000;
// After one slow answer, serve straight from the cache for a while (the page loads dozens of modules one after another).
const SLOW_MODE_MS = 30000;
let slowUntil = 0;

self.addEventListener('fetch', (event) => {
  const req = event.request;
  // The ranking (api/) is always live: never cached.
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin || new URL(req.url).pathname.startsWith('/api/')) return;
  const key = req.mode === 'navigate' ? './index.html' : req;
  const fromCache = async () => (await caches.open(CACHE)).match(key, { ignoreSearch: true });
  // Network first (always a consistent, current version online); cache when offline or when the network is too slow.
  const network = fetch(req).then(async (res) => {
    if (res.ok) (await caches.open(CACHE)).put(key, res.clone());
    return res;
  });
  const wait = Date.now() < slowUntil ? 0 : NETWORK_TIMEOUT_MS;
  const slow = new Promise((resolve) => setTimeout(resolve, wait)).then(async () => {
    const hit = await fromCache();
    if (hit && wait) slowUntil = Date.now() + SLOW_MODE_MS;
    return hit;
  });
  event.respondWith(
    Promise.race([network, slow.then((hit) => hit || network)])
      .catch(async () => (await fromCache()) || Response.error()),
  );
});

// Phone notifications (api/_push.js): show the message; a tap opens the game (or brings it to the front).
self.addEventListener('push', (event) => {
  let msg = {};
  try { msg = event.data ? event.data.json() : {}; } catch { msg = { title: 'Peteco', body: event.data?.text() ?? '' }; }
  event.waitUntil(self.registration.showNotification(msg.title || 'Peteco', {
    body: msg.body || '', tag: msg.tag || 'peteco', renotify: true, icon: './icons/icon-192.png', badge: './icons/icon-192.png', data: { url: './' },
  }));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (open.length) return open[0].focus();
    return self.clients.openWindow(event.notification.data?.url || './');
  })());
});
