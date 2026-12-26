// GAMOX service worker v5 (Phase 5): versioned game cache.
// - NO downloading on site visit: game downloads only on 'download-game'
//   message (Play on TV, or Smooth on phone — phone caches, TV never does).
// - Cache name = gamox-game-<manifest version>; legacy gamox-v2 hits are
//   migrated, never re-downloaded. Old version caches deleted only after
//   the new version is COMPLETE.
// - Failed files are NOT counted complete: retried, reported, retry UI.
// - In-flight dedupe: same URL fetched once even if game + downloader race.
const LEGACY = 'gamox-v2';
const SHELL = 'gamox-shell-v17';
let manifest = null, downloading = null;
const inflight = new Map();
async function loadManifest() {
  if (manifest) return manifest;
  const scope = self.registration.scope;
  try {
    manifest = await (await fetch(scope + 'assets/game-manifest.json', { cache: 'no-cache' })).json();
  } catch (e) {
    const list = await (await fetch(scope + 'assets/strada-precache.json')).json();
    manifest = { version: 'legacy', totalBytes: 0, files: list.files.map((url) => ({ url, bytes: 0 })) };
  }
  return manifest;
}
const cacheName = () => 'gamox-game-' + (manifest ? manifest.version : 'pending');
async function broadcast(msg) {
  const clients = await self.clients.matchAll();
  clients.forEach((c) => c.postMessage({ gamox: 1, ...msg }));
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
    const legacy = await caches.open(LEGACY).catch(() => null);
    let done = 0, doneBytes = 0, attempted = 0;
    const failed = new Set(m.files.map((f) => f.url));
    for (let round = 0; round < 3 && failed.size; round++) {
      if (round) await new Promise((r) => setTimeout(r, round * 1500));
      const queue = m.files.filter((f) => failed.has(f.url));
      async function worker() {
        while (queue.length) {
          const f = queue.shift();
          const url = scope + f.url;
          try {
            let hit = await cache.match(url);
            if (!hit && legacy) {
              hit = await legacy.match(url);
              if (hit) await cache.put(url, hit.clone());
            }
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
            broadcast({ type: 'download-progress', done, total: m.files.length, doneBytes, totalBytes: m.totalBytes, failed: failed.size, attempted, complete: !failed.size, version: m.version });
        }
      }
      await Promise.all([worker(), worker(), worker(), worker()]);
    }
    const complete = !failed.size;
    broadcast({ type: 'download-progress', done, total: m.files.length, doneBytes, totalBytes: m.totalBytes, failed: failed.size, attempted, complete, version: m.version });
    if (complete) {
      for (const k of await caches.keys())
        if ((k.startsWith('gamox-game-') && k !== cacheName()) || k === LEGACY) await caches.delete(k);
    }
    downloading = null;
    return complete;
  })();
  return downloading;
}
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('gamox-shell-') && k !== SHELL) await caches.delete(k);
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
  if (!u.pathname.includes('/games/strada/')) {
    // App shell: network-first (fresh online), cache fallback (airplane).
    e.respondWith((async () => {
      const cache = await caches.open(SHELL);
      try {
        const res = await fetch(e.request);
        if (res.ok) cache.put(e.request, res.clone());
        return res;
      } catch (err) {
        const hit = await cache.match(e.request, { ignoreSearch: true });
        if (hit) return hit;
        if (e.request.mode === 'navigate') {
          const home = await cache.match(new URL('apps/tv/', self.registration.scope).href, { ignoreSearch: true });
          if (home) return home;
        }
        throw err;
      }
    })());
    return;
  }
  e.respondWith((async () => {
    await loadManifest().catch(() => {});
    const cache = await caches.open(cacheName());
    let hit = await cache.match(e.request, { ignoreSearch: true });
    if (!hit) {
      const legacy = await caches.open(LEGACY).catch(() => null);
      hit = legacy && await legacy.match(e.request, { ignoreSearch: true });
      if (hit) cache.put(e.request, hit.clone());
    }
    if (hit) return hit;
    const res = await fetchOnce(e.request.url);
    if (res.ok) cache.put(e.request, res.clone());
    return res;
  })());
});
