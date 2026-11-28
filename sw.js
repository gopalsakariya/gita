const CACHE_VERSION = 'gita-pro-v4.0.2';
const SHELL_CACHE = `${CACHE_VERSION}-shell`;
const DATA_CACHE = `${CACHE_VERSION}-data`;

const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/app.css',
  './js/data-engine.js',
  './js/i18n.js',
  './js/v3-native.js',
  './js/pro-engines.js',
  './js/features-engine.js',
  './js/views-browse.js',
  './js/views-study.js',
  './js/views-pro.js',
  './js/app.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(APP_SHELL_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => !key.startsWith(CACHE_VERSION))
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never intercept dynamic third-party APIs (handled directly + cached in IndexedDB)
  const bypassHosts = [
    'translate.googleapis.com',
    'mymemory.translated.net',
    'generativelanguage.googleapis.com',
    'sanskrit-lexicon.uni-koeln.de',
    'docs.google.com',
    'giscus.app',
    '0.peerjs.com'
  ];
  if (bypassHosts.some((h) => url.hostname.includes(h))) return;

  const isStaticExternal =
    url.hostname === 'vedicscriptures.github.io' ||
    url.hostname.includes('cdn.jsdelivr.net') ||
    url.hostname.includes('fonts.googleapis.com') ||
    url.hostname.includes('fonts.gstatic.com') ||
    url.hostname.includes('wikipedia.org');

  if (isStaticExternal) {
    event.respondWith(
      caches.open(DATA_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) {
          fetch(request)
            .then((res) => {
              if (res && (res.ok || res.type === 'opaque')) cache.put(request, res.clone());
            })
            .catch(() => {});
          return cached;
        }
        try {
          const res = await fetch(request);
          if (res && (res.ok || res.type === 'opaque')) {
            cache.put(request, res.clone());
          }
          return res;
        } catch {
          return Response.error();
        }
      })
    );
    return;
  }

  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        try {
          const res = await fetch(request);
          if (res && res.ok) cache.put(request, res.clone());
          return res;
        } catch {
          if (cached) return cached;
          const fallback = await cache.match('./index.html');
          return fallback || Response.error();
        }
      })
    );
  }
});
