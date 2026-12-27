// Lets the installed game open without a connection, and keeps it up to date: the network is asked first, and the saved
// copy is used when it fails or is slow. 09b8c5c4f23f changes with every build, which is how browsers notice a new version.
const CACHE = 'atlas-09b8c5c4f23f', FILES = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable.png', 'apple-touch-icon.png'];
const fresh = url => fetch(url, { cache: 'no-cache' });
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await Promise.all(FILES.map(async f => { const r = await fresh(f); if (!r.ok) throw Error(f + ' ' + r.status); await c.put(f, r); }));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('atlas-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url), page = e.request.mode === 'navigate';
  if (e.request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  const saved = () => caches.open(CACHE).then(c => c.match(page ? './' : e.request, { ignoreSearch: true }));
  if (!page) return e.respondWith(saved().then(r => r || fetch(e.request)));
  e.respondWith((async () => {
    const slow = new Promise(f => setTimeout(f, 3000)).then(saved);
    const net = fresh(url.href.split('#')[0]).then(r => { if (!r.ok) throw Error(r.status); return r; });
    return await Promise.race([net, slow.then(r => r || net)]).catch(saved) || net;
  })());
});
