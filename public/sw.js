// Offline support for LeanPulse. The diary itself never passes through here: it lives in
// localStorage and IndexedDB. This only keeps the app's own files available without a network.
const CACHE_NAME = 'leanpulse-pwa-v350-1';
const CORE_ASSETS = [
  './',
  './index.html',
  './favicon.svg',
  './apple-touch-icon.png',
  './icon-192.png',
  './manifest.webmanifest',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith('leanpulse-pwa-') && k !== CACHE_NAME).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

// Only a real copy of our own file is worth keeping. An error page, or the sign-in page of
// a hotel Wi-Fi, must never be stored in place of the app.
const keepable = (res) => res && res.status === 200 && res.type === 'basic';
const isHtml = (res) => (res.headers.get('content-type') || '').includes('text/html');

const store = (request, res) =>
  caches
    .open(CACHE_NAME)
    .then((cache) => cache.put(request, res))
    .catch(() => undefined);

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Opening the app: the network first, so a new version shows up; the saved page when offline
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          if (keepable(res) && isHtml(res)) store('./index.html', res.clone());
          return res;
        })
        .catch(() => caches.match('./index.html').then((cached) => cached || Response.error())),
    );
    return;
  }

  // The app's files: the saved copy at once, refreshed in the background
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const fresh = fetch(event.request).then((res) => {
        if (keepable(res)) store(event.request, res.clone());
        return res;
      });
      if (!cached) return fresh;
      fresh.catch(() => undefined);
      return cached;
    }),
  );
});
