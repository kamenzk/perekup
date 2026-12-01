const CACHE = 'perekup-v1';
const ASSETS = [
  './', 'index.html', 'styles.css', 'i18n.js', 'data.js', 'state.js', 'ui.js',
  'feed.js', 'repair.js', 'workbench.js', 'chat.js', 'chatdata.js', 'motion.js', 'main.js',
  'manifest.json', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => Promise.all(ASSETS.map((path) =>
    cache.add(new Request(path, { cache: 'no-cache', mode: 'same-origin' })).catch(() => {})
  ))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    // Cache Storage is shared by all projects on the same origin.
    await Promise.all(keys.filter((key) => key.startsWith('perekup-') && key !== CACHE)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  event.respondWith((async () => {
    let response;
    try {
      response = await fetch(request, { cache: 'no-cache', mode: 'same-origin' });
    } catch {
      const cache = await caches.open(CACHE);
      return (await cache.match(request.mode === 'navigate' ? 'index.html' : request)) || Response.error();
    }
    if (response.ok) {
      const key = request.url === self.registration.scope ? 'index.html' : request;
      await caches.open(CACHE).then((cache) => cache.put(key, response.clone())).catch(() => {});
    }
    return response;
  })());
});
