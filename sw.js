// GAMOX service worker v2: precache ALL Strada assets in background from the
// homepage so route chunks never stream mid-drive (frame hitches on TV).
// Hub/controller: network-first (always fresh).
const CACHE = 'gamox-v2';
async function precache() {
  try {
    const scope = self.registration.scope;
    const list = await (await fetch(scope + 'assets/strada-precache.json')).json();
    const cache = await caches.open(CACHE);
    const queue = list.files.map((u) => scope + u);
    let done = 0;
    async function worker() {
      while (queue.length) {
        const url = queue.shift();
        if (!(await cache.match(url))) {
          try { const res = await fetch(url); if (res.ok) await cache.put(url, res); } catch (e) {}
        }
        done++;
        if (done % 8 === 0 || done === list.files.length) {
          const clients = await self.clients.matchAll();
          clients.forEach((c) => c.postMessage({ gamox: 1, type: 'precache', done, total: list.files.length }));
        }
      }
    }
    await Promise.all([worker(), worker(), worker(), worker()]);
  } catch (e) {}
}
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(precache()); });
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await clients.claim(); precache();
})()));
self.addEventListener('message', (e) => { if (e.data && e.data.type === 'precache') precache(); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (!u.pathname.includes('/games/strada/')) return;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(e.request);
    if (hit) return hit;
    const res = await fetch(e.request);
    if (res.ok) c.put(e.request, res.clone());
    return res;
  }));
});
