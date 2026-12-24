// Conserva solo l'interfaccia. I file audio NON passano mai da qui:
// iOS li chiede a pezzi (Range) e un service worker di mezzo crea problemi.
const CACHE = 'mymusic-prova-1';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'css/theme.css', 'css/style.css',
  'js/app.js', 'js/player.js', 'js/store.js', 'js/log.js', 'js/tests.js', 'js/tracks.js', 'js/ribbon.js',
  'img/icon-180.png', 'img/icon-192.png', 'img/icon-512.png',
  'img/cover-1.png', 'img/cover-2.png', 'img/cover-3.png', 'img/cover-4.png', 'img/cover-5.png', 'img/cover-6.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith('mymusic-prova-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('.mp3')) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(e.request);
      if (res.ok) cache.put(e.request, res.clone());
      return res;
    } catch (err) {
      const hit = await cache.match(e.request, { ignoreSearch: true })
        || (e.request.mode === 'navigate' && await cache.match('index.html'));
      if (hit) return hit;
      throw err;
    }
  })());
});
