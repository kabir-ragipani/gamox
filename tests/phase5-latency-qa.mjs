// Phase 5 cache + latency QA: direct connect latency, versioned cache
// complete with real MB, airplane (offline) replay from cache, failed
// file NOT complete + retry UI.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
const exe = process.env.CHROME || '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const out = '../your_files/gamox-phase5-shots'; fs.mkdirSync(out, { recursive: true });
const srv = spawn('node', ['server/server.mjs'], { env: { ...process.env, PORT: '8093' }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1200));
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--disable-features=WebRTC-HideLocalIpsWithMdns'] });
const errors = [];
try {
  const tvCtx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const phCtx = await browser.newContext({ viewport: { width: 844, height: 390 } });
  const tv = await tvCtx.newPage(), ph = await phCtx.newPage();
  tv.on('pageerror', (e) => errors.push('tv:' + e.message));
  ph.on('pageerror', (e) => errors.push('phone:' + e.message));
  await ph.addInitScript(() => { Object.defineProperty(document, 'hidden', { get: () => false }); Object.defineProperty(document, 'visibilityState', { get: () => 'visible' }); });
  await tv.goto('http://127.0.0.1:8093/apps/tv/');
  await tv.waitForTimeout(1200);
  const t0 = Date.now();
  await tv.click('#playBtn');
  await tv.waitForFunction(() => window.__gamox?.url, null, { timeout: 15000 });
  const url = await tv.evaluate(() => window.__gamox.url);
  await ph.goto(url);
  await ph.waitForFunction(() => window.__gamoxCtrl?.connected, null, { timeout: 30000 });
  console.log('direct connect ms', Date.now() - t0, 'transport', await ph.evaluate(() => window.__gamoxCtrl.transport));
  await ph.bringToFront();
  await ph.evaluate(() => window.__setInput(0.5, 1, 0));
  await ph.waitForTimeout(3000);
  const lat = await ph.evaluate(() => ({ latencies: window.__gamoxCtrl.latencies, text: document.getElementById('lat').textContent, transport: window.__gamoxCtrl.transport, rate: window.__gamoxCtrl.rate }));
  console.log('direct latency', JSON.stringify(lat));
  // wait versioned cache complete
  await tv.waitForFunction(() => window.__gamox.download?.complete, null, { timeout: 180000 }).catch(() => console.log('download complete timeout'));
  const dl = await tv.evaluate(async () => ({ download: window.__gamox.download, storage: window.__gamox.storage, persist: window.__gamox.storagePersist, caches: await caches.keys() }));
  console.log('cache', JSON.stringify(dl));
  await tv.screenshot({ path: out + '/tv-download-complete.png' });
  await ph.screenshot({ path: out + '/phone-latency.png' });
  // airplane replay: offline, reload, launch game from cache
  await tvCtx.setOffline(true);
  await tv.reload({ waitUntil: 'domcontentloaded' }).catch((e) => console.log('offline reload err', e.message));
  await tv.waitForTimeout(1500);
  const offlineHome = await tv.evaluate(() => !!document.querySelector('#playBtn')).catch(() => false);
  await tv.evaluate(() => window.__gamoxHome.launchGame()).catch((e) => console.log('offline launch err', e.message));
  await tv.waitForTimeout(6000);
  const frame = tv.frames().find((f) => f.url().includes('/games/lightning/'));
  const frameTitle = frame ? await frame.evaluate(() => document.title + '|' + !!window.__lightningBridge).catch(() => 'err') : 'no-frame';
  console.log('airplane home', offlineHome, 'game frame', frameTitle);
  await tv.screenshot({ path: out + '/airplane-replay.png' }).catch(() => {});
  await tvCtx.setOffline(false);
  // failed file: fresh context, abort one game file, expect retry UI + not complete
  const failCtx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await failCtx.route('**/games/lightning/LICENSE', (r) => r.abort());
  const ftv = await failCtx.newPage();
  await ftv.goto('http://127.0.0.1:8093/apps/tv/');
  await ftv.waitForTimeout(1000);
  await ftv.evaluate(() => window.__gamoxHome.openPairing('tv'));
  await ftv.waitForFunction(() => window.__gamox.download && window.__gamox.download.failed > 0 && (window.__gamox.download.attempted||0) >= window.__gamox.download.total, null, { timeout: 180000 }).catch(() => console.log('failed-file timeout'));
  const fail = await ftv.evaluate(() => ({ download: window.__gamox.download, retryVisible: !document.getElementById('downloadRetry').hidden, status: document.getElementById('pairStatus').textContent }));
  console.log('failed-file', JSON.stringify(fail));
  await ftv.screenshot({ path: out + '/download-retry.png' });
  const pass = lat.transport !== 'internet-relay' && lat.latencies.length <= 10 && dl.download?.complete && dl.caches.some((c) => c.startsWith('gamox-game-')) && offlineHome && frameTitle.includes('true') && fail.download && !fail.download.complete && fail.retryVisible;
  console.log('errors', errors.slice(0, 5));
  console.log(pass ? 'PHASE5+LATENCY QA PASS' : 'PHASE5+LATENCY QA FAIL');
  process.exitCode = pass ? 0 : 1;
} finally { await browser.close(); srv.kill(); }
