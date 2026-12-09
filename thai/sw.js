/* THAI MASTER — Service Worker: хранит приложение в кэше для работы без интернета */
const CACHE = 'thai-master-v1.0.1';
const FILES = [
  './', 'index.html', 'styles.css', 'manifest.json',
  'content.js', 'words-1.js', 'words-2.js', 'words-3.js', 'words-4.js', 'words-5.js',
  'core.js', 'db.js', 'speech.js', 'app.js',
  'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Сначала кэш (мгновенно и офлайн), в фоне — обновление из сети
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      const net = fetch(req).then((res) => {
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      }).catch(() => cached || (req.mode === 'navigate' ? caches.match('index.html') : undefined));
      return cached || net;
    })
  );
});
