// Offline: cache the whole app on install, serve cache-first. Bump VERSION on every release.
// cache:'reload' skips the browser's HTTP cache (GitHub Pages sends max-age=600), so a new version never caches old files.
const VERSION = 'latihanku-v1.0.3';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'js/app.js', 'js/core.js', 'js/seed.js', 'js/store.js', 'icons/icon-180.png', 'icons/icon-512.png'];

self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
