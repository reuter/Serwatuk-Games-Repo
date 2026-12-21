// Offline cache for Escape from Ace-catraz. Network first (so updates arrive when online), cache fallback.
// Cloudflare redirects /index.html to / and Cloudflare Access redirects to its sign-in page when the session
// has expired. A redirected response must never be stored or handed to a page navigation (Chrome shows
// ERR_FAILED), so copies are rebuilt as clean responses, anything that ended up on another origin is skipped,
// and an offline page navigation is answered with the cached app shell.
const CACHE = 'ace-v14';
const FILES = ['./', './app.webmanifest', './icon-192.png', './icon-512.png', './Escape_from_Ace-catraz_Rules.pdf', './Escape_from_Ace-catraz_Prison_Deck_Rules.pdf'];
const sameOrigin = (res) => !res.url || new URL(res.url).origin === location.origin;
const clean = async (res) => (res.redirected ? new Response(await res.blob(), { status: 200, statusText: 'OK', headers: res.headers }) : res);
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(FILES.map(async (u) => { const r = await fetch(u, { cache: 'reload' }); if (!r.ok || !sameOrigin(r)) throw new Error(u + ' ' + r.status); await c.put(u, await clean(r)); }));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('ace-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    // Online: go to the network (this also lets Cloudflare Access show its sign-in page). Offline: cached shell.
    e.respondWith(fetch(req, { cache: 'no-cache' }).then(async (r) => {
      if (r.ok && r.type === 'basic' && !r.redirected) { const copy = r.clone(); caches.open(CACHE).then((x) => x.put('./', copy)); }
      return r;
    }).catch(() => caches.match('./')));
    return;
  }
  e.respondWith(fetch(req, { cache: 'no-cache' }).then(async (r) => {
    if (r.ok && sameOrigin(r)) { const copy = await clean(r.clone()); caches.open(CACHE).then((x) => x.put(req, copy)); }
    return r;
  }).catch(() => caches.match(req, { ignoreSearch: true })));
});
