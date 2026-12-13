// sw.js — offline cache for the mobile PWA build.
// Strategy: cache-first for static assets, network fallback + runtime caching
// for the big models / music / voice lines.
const CACHE = 'knight-arena-v3';
const CORE = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/css/style.css',
  '/js/main.js',
  '/js/rig.js',
  '/js/arena.js',
  '/js/fighters.js',
  '/js/enemies.js',
  '/js/fx.js',
  '/js/audio.js',
  '/js/story.js',
  '/js/ui.js',
  '/js/clips.js',
  '/js/weapons.js',
  '/js/waves.js',
  '/js/touch.js',
  '/vendor/three/three.module.js',
  '/vendor/three/addons/loaders/GLTFLoader.js',
  '/vendor/three/addons/loaders/DRACOLoader.js',
  '/vendor/three/addons/utils/BufferGeometryUtils.js',
  '/models/knight.glb',
  '/fonts/Vazirmatn-Regular.woff2',
  '/fonts/Vazirmatn-Medium.woff2',
  '/fonts/Vazirmatn-Bold.woff2',
  '/fonts/Vazirmatn-Black.woff2',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(CORE))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  e.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.status === 200 && (res.type === 'basic' || res.type === 'default')) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => {
        if (req.mode === 'navigate') return caches.match('/index.html');
        return Response.error();
      });
    })
  );
});
