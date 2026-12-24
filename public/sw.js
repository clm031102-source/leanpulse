// The build writes in the version and the list of its files (see vite.config.ts), so one visit
// puts the whole app on the device.
const VERSION = '__VERSION__';
const FILES = ['__FILES__'];
const CACHE = `leanpulse-pwa-${VERSION}`;
const PAGE = './index.html';
const PATIENCE_MS = 3000;

/** The page goes in last: once it is there, everything it needs is there too. */
async function fill() {
  const cache = await caches.open(CACHE);
  if (await cache.match(PAGE)) return;
  await Promise.all(
    FILES.filter((file) => file !== PAGE).map(async (file) => {
      if (await cache.match(file)) return;
      // Names under assets/ carry a hash, so a copy from an earlier version is the same file
      const kept = file.startsWith('./assets/') ? await caches.match(file) : undefined;
      await cache.put(file, kept ?? (await download(file)));
    }),
  );
  const page = await download(PAGE);
  const needs = (await page.clone().text()).match(/assets\/[\w.-]+/g) ?? [];
  if (!needs.every((file) => FILES.includes(`./${file}`))) throw new Error('The page belongs to another version');
  await cache.put(PAGE, page);
}

async function download(file) {
  const res = await fetch(file, { cache: 'reload' });
  if (!res.ok) throw new Error(`${file}: ${res.status}`);
  return res;
}

self.addEventListener('install', (event) => {
  event.waitUntil(fill().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => {
        const older = names.filter((name) => name.startsWith('leanpulse-pwa-') && name !== CACHE);
        // A window left open still runs the version before this one
        return Promise.all(older.slice(0, -1).map((name) => caches.delete(name)));
      })
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith(openPage(request));
    // The browser, or the update button of 3.0, may have cleared the files
    event.waitUntil(fill().catch(() => undefined));
  } else {
    event.respondWith(openFile(request));
  }
});

/** The newest page if the network answers soon, otherwise the one on the device. */
async function openPage(request) {
  const cache = await caches.open(CACHE);
  const kept = await cache.match(PAGE);
  const fresh = fetch(request);
  if (!kept) return fresh;
  return Promise.race([
    fresh.then((res) => (res.status >= 400 ? kept : res)).catch(() => kept),
    new Promise((resolve) => setTimeout(() => resolve(kept), PATIENCE_MS)),
  ]);
}

async function openFile(request) {
  const cache = await caches.open(CACHE);
  const kept = (await cache.match(request)) ?? (await caches.match(request));
  if (kept) return kept;
  const res = await fetch(request);
  if (res.status === 404 && request.destination === 'script') {
    // The window asking is older than what the server has. Its records are saved, so load the new version.
    return new Response('location.reload();await new Promise(()=>{})', { headers: { 'Content-Type': 'text/javascript' } });
  }
  return res;
}
