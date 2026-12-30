/* 3 a.m. Incident service worker: lets the game install to a home screen and run offline.
   Own files: network first (so updates arrive), cache as the offline fallback.
   The SQL engine from cdnjs: cache first (its URL is versioned and never changes).
   Anything else from another host (the GoatCounter visit counter) is left alone: never cached, so it fails quietly offline. */
const VERSION = 'tai-v57';
const CORE = ['./', 'index.html', 'assets/save-format.js?v=55', 'assets/carry.js', 'assets/app.css?v=57', 'assets/engine.js?v=57', 'assets/cases.js', 'assets/cases2.js', 'assets/cases3.js', 'assets/fixes.js', 'assets/tables.js', 'assets/cast.js', 'assets/app.js?v=57', 'assets/stats.js',
  'assets/photos/tower-mobile.webp?v=54', 'assets/photos/windows-mobile.webp?v=54',
  'assets/fonts/figtree.woff2', 'assets/fonts/sora.woff2', 'assets/fonts/martian-mono.woff2',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'favicon.ico', 'favicon.svg'];
const CDN = 'https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/';
const ENGINE = [CDN + 'sql-wasm.js', CDN + 'sql-wasm.wasm'];
// Cache the small photos for every offline install. Fetch large copies only
// when a wide screen requests them, including after a phone changes orientation.
const largePhotos = new Map(['tower', 'windows'].map(name => [
  new URL('assets/photos/' + name + '.webp', self.location).pathname,
  'assets/photos/' + name + '-mobile.webp?v=54',
]));

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => Promise.all([
    // A new Cache Storage name alone does not bypass the browser's HTTP cache.
    c.addAll(CORE.map(path => new Request(new URL(path, self.location), { cache: 'reload' }))),
    ...ENGINE.map((u) => fetch(u, { mode: 'cors' }).then((r) => (r.ok ? c.put(u, r) : null)).catch(() => null)),
  ])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.href.startsWith(CDN)) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => { const copy = r.clone(); if (r.ok) caches.open(VERSION).then((c) => c.put(req, copy)); return r; })));
    return;
  }
  if (url.origin !== location.origin) return;
  const fallback = largePhotos.get(url.pathname);
  // Revalidate the document that selects the current asset URLs.
  const online = req.mode === 'navigate' ? fetch(req, { cache: 'no-cache' }) : fetch(req);
  e.respondWith(online.then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
    return r;
  }).catch(async () => {
    const cache = await caches.open(VERSION);
    const hit = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
    if (hit) return hit;
    if (fallback) return cache.match(fallback);
    if (req.mode === 'navigate') return cache.match('./');
    return Response.error();
  }));
});
