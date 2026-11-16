/* AptiWise service worker
 * - CRM pages always come from the network (lead data is private and must be fresh).
 *   If the phone is offline, a small offline page is shown instead of the browser error.
 * - The Policy Story tool (/story/) loads from the internet first so updates arrive at once,
 *   and falls back to a saved copy when offline or when the signal is too slow (4 s).
 * - Cross-origin requests (Supabase, fonts, Cashfree) are never touched.
 */
const VERSION = 'aptiwise-v13';
const OFFLINE_URL = '/offline';
const PRECACHE = [
  OFFLINE_URL,
  '/icons/icon-192.png',
  '/story/maker',
  '/story/',
  '/story/assets/css/style.css',
  '/story/assets/js/story-engine.js',
  '/story/assets/js/story-music.js',
  '/story/assets/js/mp4-fix.js',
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

  // Policy Story: internet first (fresh code), saved copy when offline or too slow.
  if (url.pathname.startsWith('/story/')) {
    const key = url.origin + url.pathname; // one saved copy per file, whatever the ?name= query
    event.respondWith(
      caches.open(VERSION).then((cache) => {
        const network = fetch(request).then((response) => {
          if (response.ok && !response.redirected) void cache.put(key, response.clone());
          return response;
        });
        network.catch(() => {}); // avoid an unhandled rejection when the saved copy wins
        const slow = new Promise((resolve) => setTimeout(resolve, 4000)).then(() => cache.match(key));
        return Promise.race([network, slow.then((cached) => cached || network)])
          .catch(() => cache.match(key))
          .then((response) => response || network);
      }),
    );
    return;
  }

  // Page navigations: network only, offline page as fallback.
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match(OFFLINE_URL)));
  }
});
