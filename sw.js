// Offline cache for the landing page only. Its scope is the whole site, but each game registers its own
// service worker for its folder, and the browser hands a game's pages to that one. Anything this worker
// doesn't own (a game folder that hasn't been opened yet, say) goes straight to the network untouched.
const CACHE = 'landing-v6';
const OWN = ['./', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png',
  './ace-catraz/icon-192.png', './wild-solo/icon-192.png', './roll-for-it/icon-192.png', './farkle/icon-192.png',
  './dice-throne/icon-192.png', './bang/icon-192.png', './80s-vs-evil/icon-192.png', './dungeon-pages/icon-192.png'];
const ownPaths = new Set(OWN.map((u) => new URL(u, self.registration.scope).pathname).concat([new URL('./index.html', self.registration.scope).pathname]));
const clean = async (res) => (res.redirected ? new Response(await res.blob(), { status: 200, statusText: 'OK', headers: res.headers }) : res);
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(OWN.map(async (u) => { const r = await fetch(u, { cache: 'reload' }); if (!r.ok || new URL(r.url).origin !== location.origin) throw new Error(u + ' ' + r.status); await c.put(u, await clean(r)); }));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('landing-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || !ownPaths.has(url.pathname)) return;
  if (req.mode === 'navigate') {
    // Online: network (lets Cloudflare Access ask you to sign in again). Offline: cached landing page.
    e.respondWith(fetch(req, { cache: 'no-cache' }).then((r) => {
      if (r.ok && r.type === 'basic' && !r.redirected) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put('./', copy)); }
      return r;
    }).catch(() => caches.match('./')));
    return;
  }
  e.respondWith(fetch(req).then(async (r) => {
    if (r.ok && new URL(r.url).origin === location.origin) { const copy = await clean(r.clone()); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return r;
  }).catch(() => caches.match(req, { ignoreSearch: true })));
});
