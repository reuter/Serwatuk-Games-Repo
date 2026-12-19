// Builds dist/index.html (one self-contained file) and dist/pwa/ (installable offline app).
const fs = require('fs');
const path = require('path');
const root = __dirname;
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const tpl = read('src/index.template.html');
const parts = { CSS: read('src/style.css'), ENGINE: read('src/engine.js'), AI: read('src/ai.js'), ART: read('src/art.js'), UI: read('src/ui.js') };

function assemble(extra) {
  let out = tpl;
  out = out.replace('{{HEAD_EXTRA}}', extra.head).replace('{{SW_REG}}', extra.sw);
  for (const k of Object.keys(parts)) out = out.replace(`{{${k}}}`, () => parts[k]);
  return out;
}

const dist = path.join(root, 'dist');
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(path.join(dist, 'pwa'), { recursive: true });

// 1. single file (works from a file or any web page; no install features)
fs.writeFileSync(path.join(dist, 'index.html'), assemble({ head: '', sw: '' }));

// 2. PWA folder
const version = Date.now().toString(36);
fs.writeFileSync(path.join(dist, 'pwa', 'index.html'), assemble({
  head: '<link rel="manifest" href="manifest.webmanifest">\n<link rel="icon" href="icon-192.png">\n<link rel="apple-touch-icon" href="icon-192.png">',
  sw: `<script>if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) { window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); }); }</script>`,
}));
fs.writeFileSync(path.join(dist, 'pwa', 'manifest.webmanifest'), JSON.stringify({
  name: 'Something Wild Solo', short_name: 'Wild Solo', description: 'Play Something Wild! against the computer, offline.',
  id: './index.html', start_url: './', scope: './', display: 'standalone', orientation: 'portrait',
  background_color: '#2c5f9e', theme_color: '#2c5f9e',
  icons: [
    { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
}, null, 2));
fs.writeFileSync(path.join(dist, 'pwa', 'sw.js'), `// Offline cache for Something Wild Solo
// Notes: hosts such as Cloudflare Pages redirect /index.html to /. A redirected response must never be
// handed to a page navigation (Chrome shows ERR_FAILED), so every cached copy is rebuilt as a clean,
// non-redirected response, and every page navigation is answered with the cached app shell.
const CACHE = 'wild-solo-${version}';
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
`);
for (const f of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png'])
  fs.copyFileSync(path.join(root, 'pwa-assets', f), path.join(dist, 'pwa', f));

const kb = f => (fs.statSync(f).size / 1024).toFixed(0) + ' KB';
console.log('dist/index.html', kb(path.join(dist, 'index.html')));
console.log('dist/pwa/index.html', kb(path.join(dist, 'pwa', 'index.html')));
