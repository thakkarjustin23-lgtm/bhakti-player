const VER = 'bhakti-v2';
const SHELL = [
  './', 'index.html', 'css/app.css', 'js/app.js', 'js/ui.js', 'js/views.js',
  'js/api.js', 'js/db.js', 'js/player.js', 'js/downloads.js', 'js/store.js',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VER).then(c => c.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VER && k !== 'bhakti-img').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // app shell: network first, fall back to cache
  if (url.origin === location.origin) {
    e.respondWith(
      fetch(req, { cache: 'no-cache' }).then(res => {
        const copy = res.clone();
        caches.open(VER).then(c => c.put(req, copy)).catch(() => {});
        return res;
      }).catch(() => caches.match(req).then(r => r || caches.match('index.html')))
    );
    return;
  }

  // artwork and static images: cache first
  if (/\.(jpg|jpeg|png|webp|gif|svg)(\?|$)/i.test(url.pathname)) {
    e.respondWith(
      caches.open('bhakti-img').then(async c => {
        const hit = await c.match(req);
        if (hit) return hit;
        try {
          const res = await fetch(req);
          if (res.ok) c.put(req, res.clone());
          return res;
        } catch (err) {
          return new Response('', { status: 404 });
        }
      })
    );
    return;
  }

  // catalogue API: network first, then last good copy
  if (url.hostname === 'dbapi.dadabhagwan.org') {
    e.respondWith(
      fetch(req).then(res => {
        const copy = res.clone();
        caches.open('bhakti-img').then(c => c.put(req, copy)).catch(() => {});
        return res;
      }).catch(() => caches.match(req))
    );
  }
});
