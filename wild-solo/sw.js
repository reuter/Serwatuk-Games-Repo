// Offline cache for Something Wild Solo. Only clears its own (wild-solo-*) caches: other games share this site.
// Notes: hosts such as Cloudflare Pages redirect /index.html to /. A redirected response must never be
// handed to a page navigation (Chrome shows ERR_FAILED), so every cached copy is rebuilt as a clean,
// non-redirected response, and every page navigation is answered with the cached app shell.
const CACHE = 'wild-solo-mvgfapwq';
const ASSETS = ['./index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];
const clean = async res => (res.redirected ? new Response(await res.blob(), { status: 200, statusText: 'OK', headers: res.headers }) : res);
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(ASSETS.map(async u => { const r = await fetch(u, { cache: 'reload' }); if (!r.ok) throw new Error(u + ' ' + r.status); await c.put(u, await clean(r)); }));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('wild-solo-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (req.mode === 'navigate') {
    e.respondWith(caches.match('./index.html').then(hit => hit || fetch(req)));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(async res => {
    if (res.ok && new URL(req.url).origin === location.origin) { const copy = await clean(res.clone()); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  })));
});
