// sw.js — ONE THING 네트워크 우선 서비스 워커 (API는 캐시하지 않음)
const CACHE = 'one-thing-v1.0.0';
const SHELL = [
  '/', '/css/style.css?v=1.0.0', '/js/app.js?v=1.0.0', '/manifest.webmanifest?v=1.0.0',
  '/icons/favicon.svg?v=1.0.0', '/icons/icon-192.png?v=1.0.0', '/icons/icon-512.png?v=1.0.0',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match('/')))
  );
});
