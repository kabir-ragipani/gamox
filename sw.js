// GAMOX service worker (2026-12-28.20): ONE worker at GAMOX root scope for
// hub + LIGHTNING lobby/controller + Smooth phone host.
// - NO downloading on site/hub visit: LIGHTNING downloads only on
//   'download-game' message (Play in lobby / TV direct / Smooth on phone).
// - Cache name = gamox-game-<manifest version>. Old caches (incl. removed
//   previous game caches: gamox-game-*, gamox-v2, lightning-*)
//   deleted only after the new LIGHTNING version is COMPLETE.
// - Failed files are NOT counted complete: retried, reported, retry UI.
// - In-flight dedupe: same URL fetched once even if game + downloader race.
const SHELL = 'gamox-shell-v20';
let manifest = null, downloading = null;
const inflight = new Map();
async function loadManifest() {
  if (manifest) return manifest;
  const scope = self.registration.scope;
  try {
    manifest = await (await fetch(scope + 'assets/game-manifest.json', { cache: 'no-cache' })).json();
  } catch (e) {
    const list = await (await fetch(scope + 'assets/game-precache.json')).json();
    manifest = { version: 'legacy', totalBytes: 0, files: list.files.map((url) => ({ url, bytes: 0 })) };
  }
  return manifest;
}
const cacheName = () => 'gamox-game-' + (manifest ? manifest.version : 'pending');
async function broadcast(msg) {
  const clients = await self.clients.matchAll();
  clients.forEach((c) => c.postMessage({ gamox: 1, lightning: 1, ...msg }));
}
function fetchOnce(url) {
  if (!inflight.has(url)) {
    inflight.set(url, fetch(url).finally(() => setTimeout(() => inflight.delete(url), 50)));
  }
  return inflight.get(url).then((r) => r.clone());
}
async function downloadGame() {
  if (downloading) return downloading;
  downloading = (async () => {
    const m = await loadManifest();
    const scope = self.registration.scope;
    const cache = await caches.open(cacheName());
    let done = 0, doneBytes = 0, attempted = 0;
    // Initial download = essential files only (<50 MB target): music and
    // loading-plate photos stream in the background after essential
    // completes; the fetch handler also lazy-caches anything on demand.
    const essential = m.files.filter((f) =>
      !f.url.includes('/sound/') &&
      !(f.url.includes('/plates/') && !f.url.endsWith('/2.webp')));
    const failed = new Set(essential.map((f) => f.url));
    for (let round = 0; round < 3 && failed.size; round++) {
      if (round) await new Promise((r) => setTimeout(r, round * 1500));
      const queue = essential.filter((f) => failed.has(f.url));
      async function worker() {
        while (queue.length) {
          const f = queue.shift();
          const url = scope + f.url;
          try {
            let hit = await cache.match(url);
            if (!hit) {
              const res = await fetchOnce(url);
              if (!res.ok) throw new Error('http ' + res.status);
              if (f.bytes) {
                const size = (await res.clone().blob()).size;
                if (size !== f.bytes) throw new Error('size ' + size + '!=' + f.bytes);
              }
              await cache.put(url, res);
            }
            if (failed.delete(f.url)) { done++; doneBytes += f.bytes || 0; }
          } catch (e) { /* stays in failed: not complete */ }
          attempted++;
          if (done % 2 === 0 || !failed.size)
            broadcast({ type: 'download-progress', done, total: essential.length, doneBytes, totalBytes: essential.reduce((a, f) => a + (f.bytes || 0), 0), failed: failed.size, attempted, complete: !failed.size, version: m.version });
        }
      }
      await Promise.all([worker(), worker(), worker(), worker()]);
    }
    const complete = !failed.size;
    broadcast({ type: 'download-progress', done, total: essential.length, doneBytes, totalBytes: essential.reduce((a, f) => a + (f.bytes || 0), 0), failed: failed.size, attempted, complete, version: m.version });
    if (complete) {
      for (const k of await caches.keys())
        if (((k.startsWith('gamox-game-') || k.startsWith('lightning-game-')) && k !== cacheName()) || k === 'gamox-v2')
          await caches.delete(k);
    }
    downloading = null;
    if (complete) { // background: music + plates, never blocks play
      (async () => {
        for (const f of m.files) {
          if (essential.includes(f)) continue;
          try {
            const url = scope + f.url;
            if (!(await cache.match(url))) {
              const res = await fetchOnce(url);
              if (res.ok) await cache.put(url, res);
            }
          } catch (e) {}
        }
      })();
    }
    return complete;
  })();
  return downloading;
}
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if ((k.startsWith('gamox-shell-') || k.startsWith('lightning-shell-')) && k !== SHELL) await caches.delete(k);
  await clients.claim(); // game caches kept until new version complete
})()));
self.addEventListener('message', (e) => {
  if (e.data?.type === 'download-game') downloadGame();
  if (e.data?.type === 'cache-status') loadManifest().then(async (m) => {
    const cache = await caches.open(cacheName());
    const keys = await cache.keys();
    broadcast({ type: 'cache-status', version: m.version, cached: keys.length, total: m.files.length, totalBytes: m.totalBytes });
  });
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (!u.pathname.includes('/games/lightning/')) {
    // App shell: HTML is network-first (fresh menu + latest asset hashes, cache
    // fallback offline). CSS/JS/fonts/images are stale-while-revalidate so a
    // second visit paints instantly while the update lands in the background.
    e.respondWith((async () => {
      const cache = await caches.open(SHELL);
      const nav = e.request.mode === 'navigate';
      const hit = await cache.match(e.request, { ignoreSearch: nav });
      const net = fetch(e.request)
        .then((res) => {
          if (res.ok) cache.put(e.request, res.clone());
          return res;
        })
        .catch(() => null);
      if (hit && !nav) {
        e.waitUntil(net);
        return hit;
      }
      const res = await net;
      if (res) return res;
      if (hit) return hit;
      if (nav) {
        const home = await cache.match(new URL('apps/tv/', self.registration.scope).href, { ignoreSearch: true });
        if (home) return home;
      }
      return new Response('Offline', { status: 503, statusText: 'Offline', headers: { 'Content-Type': 'text/plain' } });
    })());
    return;
  }
  e.respondWith((async () => {
    await loadManifest().catch(() => {});
    const cache = await caches.open(cacheName());
    let hit = await cache.match(e.request, { ignoreSearch: true });
    if (hit) return hit;
    const res = await fetchOnce(e.request.url);
    if (res.ok) cache.put(e.request, res.clone());
    return res;
  })());
});
