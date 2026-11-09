/* AptiWise service worker
 * - CRM pages always come from the network (lead data is private and must be fresh).
 *   If the phone is offline, a small offline page is shown instead of the browser error.
 * - The Policy Story tool (/story/) is cached so it opens even with a weak signal.
 * - Cross-origin requests (Supabase, fonts, Cashfree) are never touched.
 */
const VERSION = 'aptiwise-v2';
const OFFLINE_URL = '/offline';
const PRECACHE = [
  OFFLINE_URL,
  '/icons/icon-192.png',
  '/story/maker',
  '/story/',
  '/story/assets/css/style.css',
  '/story/assets/js/story-engine.js',
  '/story/assets/js/story-music.js',
  '/story/assets/js/maker.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Policy Story: serve from cache, refresh in the background.
  if (url.pathname.startsWith('/story/')) {
    event.respondWith(
      caches.open(VERSION).then((cache) =>
        cache.match(request, { ignoreSearch: true }).then((cached) => {
          const network = fetch(request)
            .then((response) => {
              if (response.ok) void cache.put(request, response.clone());
              return response;
            })
            .catch(() => cached);
          return cached || network;
        }),
      ),
    );
    return;
  }

  // Page navigations: network only, offline page as fallback.
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match(OFFLINE_URL)));
  }
});
