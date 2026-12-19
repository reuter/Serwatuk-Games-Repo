// Offline cache for Roll For It! Network first for the page (so updates arrive and Cloudflare Access can
// ask you to sign in again), cache fallback when offline. Google Fonts are cached the first time they load.
// Redirected responses (Cloudflare's /index.html -> /, or Access's sign-in page) are never stored as-is.
const CACHE = 'rfi-v1';
const FONTS = 'rfi-fonts-v1';
const FILES = ['./', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];
const sameOrigin = (res) => !res.url || new URL(res.url).origin === location.origin;
const clean = async (res) => (res.redirected ? new Response(await res.blob(), { status: 200, statusText: 'OK', headers: res.headers }) : res);
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(FILES.map(async (u) => { const r = await fetch(u, { cache: 'reload' }); if (!r.ok || !sameOrigin(r)) throw new Error(u + ' ' + r.status); await c.put(u, await clean(r)); }));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('rfi-') && k !== CACHE && k !== FONTS).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONTS).then((c) => c.match(req).then((hit) => hit || fetch(req).then((r) => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }))));
    return;
  }
  if (url.origin !== location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req, { cache: 'no-cache' }).then((r) => {
      if (r.ok && r.type === 'basic' && !r.redirected) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put('./', copy)); }
      return r;
    }).catch(() => caches.match('./')));
    return;
  }
  e.respondWith(fetch(req, { cache: 'no-cache' }).then(async (r) => {
    if (r.ok && sameOrigin(r)) { const copy = await clean(r.clone()); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return r;
  }).catch(() => caches.match(req, { ignoreSearch: true })));
});
