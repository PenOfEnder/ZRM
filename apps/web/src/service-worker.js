import { build, files, version } from '$service-worker';

const CACHE = `zenith-static-${version}`;
const OFFLINE = '/offline.html';
const assets = [...build, ...files].filter(path => !path.includes('/api/') && !path.includes('/app/'));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(assets)));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(Promise.all([
    caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))),
    self.clients.claim()
  ]));
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== 'GET') return;
  if (url.pathname.startsWith('/api') || url.pathname.startsWith('/app') || url.pathname.startsWith('/login')) return;
  if (assets.includes(url.pathname)) {
    event.respondWith(caches.match(event.request).then(response => response || fetch(event.request)));
  } else if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(async () => (await caches.match(OFFLINE)) || Response.error()));
  }
});
