// Smooth-mode QA: phone-host stream ladder, weak-TV throttle, Play regression.
import { chromium } from 'playwright-core'; import fs from 'node:fs';
const exe = process.env.CHROME || '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const base = process.env.BASE || 'http://127.0.0.1:8093';
const out = '/home/hatch/workspace/your_files/gamox-smooth-shots'; fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required','--disable-features=WebRTC-HideLocalIpsWithMdns'] });
const tv = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const ph = await (await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true })).newPage();
const errors = [], tvGameReq = [];
for (const [n, p] of [['tv', tv], ['ph', ph]]) {
  p.on('pageerror', e => errors.push(n + ':' + e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push(n + '-console:' + m.text()); });
}
tv.on('request', r => { if (r.url().includes('/games/lightning/')) tvGameReq.push(r.url()); });
await ph.addInitScript(() => { Object.defineProperty(document, 'hidden', { get: () => false }); });
const log = (...a) => console.log(...a);
await tv.goto(base + '/apps/tv/'); await tv.waitForTimeout(1500);
log('version', await tv.evaluate(() => window.__gamox.version));
const t0 = Date.now();
await tv.click('#playTvBtn');
await tv.waitForFunction(() => window.__gamox?.url, null, { timeout: 10000 });
log('QR ms', Date.now() - t0, 'host?', (await tv.evaluate(() => window.__gamox.url)).includes('host=1'));
await tv.screenshot({ path: out + '/pairing.png' });
tvGameReq.length = 0;
const url = await tv.evaluate(() => window.__gamox.url);
await ph.goto(url);
await ph.waitForFunction(() => window.__gamoxCtrl?.connected, null, { timeout: 30000 });
log('phone connected', await ph.evaluate(() => window.__gamoxCtrl.transport));
await ph.waitForFunction(() => window.__gamoxCtrl.hostReady, null, { timeout: 300000 }).catch(() => log('hostReady timeout'));
log('phone game ready, capture', await ph.evaluate(() => window.__gamoxCtrl.captureSize));
await ph.bringToFront(); await ph.evaluate(() => window.__setInput(0.3, 1, 0));
await tv.waitForFunction(() => { const v = document.getElementById('streamVideo'); return v.videoWidth > 100 && v.readyState >= 2; }, null, { timeout: 25000 })
  .catch(() => log('STREAM TIMEOUT', ));
const s1 = await tv.evaluate(() => window.__gamox.streamStats);
await tv.waitForTimeout(6000);
await ph.evaluate(() => window.__setInput(-0.3, 1, 0));
await tv.waitForTimeout(4000);
const s2 = await tv.evaluate(() => window.__gamox.streamStats);
log('TV stream', JSON.stringify(s1), '->', JSON.stringify(s2));
log('pcState', await ph.evaluate(() => window.__gamoxCtrl.pcState));
log('phone level/codec/out', await ph.evaluate(() => [window.__gamoxCtrl.streamLevel, window.__gamoxCtrl.streamCodec, window.__gamoxCtrl.streamOut]));
log('TV strada requests in smooth mode:', tvGameReq.length);
await tv.bringToFront(); await tv.screenshot({ path: out + '/tv-stream.png' }).catch(e => log('shot', e.message));
await ph.screenshot({ path: out + '/controller.png' }).catch(() => {});
// weak-TV simulation: 6x CPU throttle on TV page
const cdp = await tv.context().newCDPSession(tv);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
const w1 = await tv.evaluate(() => window.__gamox.streamStats);
await tv.waitForTimeout(8000);
const w2 = await tv.evaluate(() => window.__gamox.streamStats);
log('weak-TV 6x CPU', JSON.stringify(w1), '->', JSON.stringify(w2),
  'level', await ph.evaluate(() => window.__gamoxCtrl.streamLevel));
await tv.screenshot({ path: out + '/weak-tv.png' }).catch(() => {});
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
// disconnect phone -> TV message, no stuck frame
await ph.close();
await tv.waitForTimeout(4000);
log('after phone close: overlay', await tv.evaluate(() => document.getElementById('streamOverlay').classList.contains('open')),
  'msg', await tv.evaluate(() => document.getElementById('streamMsg').textContent));
// Play regression on fresh TV page
const tv2 = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
tv2.on('pageerror', e => errors.push('tv2:' + e.message));
await tv2.goto(base + '/apps/tv/'); await tv2.waitForTimeout(1200);
await tv2.click('#playBtn');
await tv2.waitForFunction(() => window.__gamox?.url, null, { timeout: 10000 });
log('Play QR host flag (must be false):', (await tv2.evaluate(() => window.__gamox.url)).includes('host=1'));
await tv2.screenshot({ path: out + '/play-pairing.png' });
log('errors', JSON.stringify(errors.slice(0, 8)));
await browser.close();
