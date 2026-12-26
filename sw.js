// Bump CACHE_VERSION whenever any precached file changes.
const CACHE_VERSION = 'v41';
const CACHE_NAME = 'writer-shell-' + CACHE_VERSION;

const PRECACHE = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './db.js',
  './links.js',
  './format.js',
  './docx.js',
  './books.js', './sync.js', './revise.js', './screenplay.js', './rich.js', './scenes.js', './ai.js', './voice.js', './report.js', './production.js', './covertools.js', './cover.js', './spell.js', './lib/words-en.js',
  './lib/pdf.min.js',
  './lib/pdf.worker.min.js',
  './fonts/arimo-latin-400-italic.woff2',
  './fonts/arimo-latin-400-normal.woff2',
  './fonts/arimo-latin-700-italic.woff2',
  './fonts/arimo-latin-700-normal.woff2',
  './fonts/courier-prime-latin-400-italic.woff2',
  './fonts/courier-prime-latin-400-normal.woff2',
  './fonts/courier-prime-latin-700-italic.woff2',
  './fonts/courier-prime-latin-700-normal.woff2',
  './fonts/eb-garamond-latin-400-italic.woff2',
  './fonts/eb-garamond-latin-400-normal.woff2',
  './fonts/eb-garamond-latin-700-italic.woff2',
  './fonts/eb-garamond-latin-700-normal.woff2',
  './fonts/tinos-latin-400-italic.woff2',
  './fonts/tinos-latin-400-normal.woff2',
  './fonts/tinos-latin-700-italic.woff2',
  './fonts/tinos-latin-700-normal.woff2',
  './fonts/cinzel-latin-400-normal.woff2',
  './fonts/cinzel-latin-700-normal.woff2',
  './fonts/playfair-display-latin-400-normal.woff2',
  './fonts/playfair-display-latin-700-normal.woff2',
  './fonts/bebas-neue-latin-400-normal.woff2',
  './fonts/unifrakturmaguntia-latin-400-normal.woff2',
  './fonts/cormorant-garamond-latin-400-normal.woff2',
  './fonts/cormorant-garamond-latin-700-normal.woff2',
  './fonts/great-vibes-latin-400-normal.woff2',
  './fonts/oswald-latin-400-normal.woff2',
  './fonts/oswald-latin-700-normal.woff2',
  './fonts/orbitron-latin-400-normal.woff2',
  './fonts/orbitron-latin-700-normal.woff2',
  './fonts/dancing-script-latin-400-normal.woff2',
  './fonts/dancing-script-latin-700-normal.woff2',
  './fonts/montserrat-latin-400-normal.woff2',
  './fonts/montserrat-latin-700-normal.woff2',
  './fonts/cinzel-decorative-latin-400-normal.woff2',
  './fonts/cinzel-decorative-latin-700-normal.woff2',
  './fonts/abril-fatface-latin-400-normal.woff2',
  './fonts/creepster-latin-400-normal.woff2',
  './fonts/pacifico-latin-400-normal.woff2',
  './fonts/medievalsharp-latin-400-normal.woff2',
  './fonts/bangers-latin-400-normal.woff2',
  './manifest.json',
  './icons/icon-192.png', './icons/apple-touch-icon.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith('writer-shell-') && k !== CACHE_NAME).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

// Cache-first for same-origin GETs; navigations fall back to the cached shell.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(req, { ignoreSearch: req.mode === 'navigate' }).then((hit) => {
      if (hit) return hit;
      return fetch(req).catch(() => {
        if (req.mode === 'navigate') return caches.match('./index.html');
        return Response.error();
      });
    })
  );
});
