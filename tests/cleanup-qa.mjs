// Cleanup QA (Kabir 2026-12-26): no download on visit, download on Play,
// clean homepage/controller, diagnostics off, capture behind opaque controller.
import { chromium } from 'playwright-core'; import fs from 'node:fs';
const exe = process.env.CHROME || '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const base = process.env.BASE || 'http://127.0.0.1:8094';
const out = '/home/hatch/workspace/your_files/gamox-clean-shots'; fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required','--disable-features=WebRTC-HideLocalIpsWithMdns'] });
const errors = []; const log = (...a) => console.log(...a);
const watch = (p, tag) => { p.on('pageerror', e => errors.push(tag + ':' + e));
  p.on('console', m => { if (m.type() === 'error') errors.push(tag + '-console:' + m.text()); }); };

// --- TV homepage: zero Strada requests on visit ---
const tvCtx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const tv = await tvCtx.newPage(); watch(tv, 'tv');
const stradaReq = []; tv.on('request', r => { if (r.url().includes('/games/lightning/')) stradaReq.push(r.url()); });
await tv.goto(base + '/apps/tv/');
await tv.waitForTimeout(6000);
log('homepage Strada requests on visit:', stradaReq.length);
log('cacheBadge exists:', await tv.evaluate(() => !!document.getElementById('cacheBadge')));
await tv.screenshot({ path: out + '/homepage-clean.png' });

// --- Play pressed -> download starts ---
await tv.click('#playBtn');
await tv.waitForTimeout(8000);
log('after Play: Strada requests:', stradaReq.length, 'cacheHit:', await tv.evaluate(() => window.__gamox.cacheHit + '/' + window.__gamox.cacheTotal));
log('pairSub:', await tv.evaluate(() => document.getElementById('pairSub').textContent));
await tv.screenshot({ path: out + '/pairing-clean.png' });
const url = await tv.evaluate(() => window.__gamox.url);
log('pair url:', url);

// --- Phone Host controller: clean, opaque, capture frames ---
const phCtx = await browser.newContext({ viewport: { width: 800, height: 360 }, isMobile: true, hasTouch: true });
const ph = await phCtx.newPage(); watch(ph, 'ph');
await ph.addInitScript(() => { Object.defineProperty(document, 'hidden', { get: () => false });
  Object.defineProperty(document, 'visibilityState', { get: () => 'visible' }); });
await ph.goto(url.replace(/^https?:\/\/[^/]+/, base));
await ph.waitForFunction(() => window.__gamoxCtrl?.hostReady, null, { timeout: 120000 }).catch(() => log('hostReady timeout'));
await ph.waitForTimeout(3000);
log('hostReady:', await ph.evaluate(() => window.__gamoxCtrl.hostReady),
    'stream:', await ph.evaluate(() => !!window.__gamoxCtrl.stream),
    'status:', await ph.evaluate(() => document.getElementById('statusText').textContent));
log('hostBadge exists:', await ph.evaluate(() => !!document.getElementById('hostBadge')));
log('diag in game iframe:', await ph.evaluate(() => {
  const d = document.getElementById('hostFrame').contentDocument?.getElementById('gamox-diag');
  return d ? d.style.display : 'none-element'; }));
log('app background opaque:', await ph.evaluate(() => getComputedStyle(document.getElementById('app')).backgroundColor));
// capture frames still flowing behind opaque controller?
await ph.evaluate(() => window.__setInput(0, 1, 0)); // drive: scene must move
await ph.waitForTimeout(3000);
log('capture frame check:', await ph.evaluate(async () => {
  const s = window.__gamoxCtrl.stream; if (!s) return 'no-stream';
  const track = s.getVideoTracks()[0];
  const canvas = document.getElementById('hostFrame').contentDocument.getElementById('world');
  const hash = () => { const c = document.createElement('canvas'); c.width = 32; c.height = 18;
    c.getContext('2d').drawImage(canvas, 0, 0, 32, 18);
    return [...c.getContext('2d').getImageData(0,0,32,18).data].reduce((a,b)=>a+b,0); };
  const h1 = hash(); await new Promise(r => setTimeout(r, 2000)); const h2 = hash();
  return { trackState: track.readyState, muted: track.muted, canvas: canvas.width+'x'+canvas.height,
           sceneChanged: h1 !== h2, gameFps: window.__gamoxCtrl.streamStats?.fps };
}));
await ph.evaluate(() => window.__setInput(0, 0, 0));
await ph.screenshot({ path: out + '/controller-phone-host-clean.png', timeout: 60000 });
// panel: scrollable, Exit pinned, D-pad present
await ph.evaluate(() => window.__panel.open());
await ph.waitForTimeout(600);
log('panel:', await ph.evaluate(() => {
  const sc = document.getElementById('panelScroll');
  const exit = document.querySelector('.panelHead [data-act="exitGame"]');
  const r = exit.getBoundingClientRect();
  return { scrollable: sc.scrollHeight > sc.clientHeight, exitVisible: r.top >= 0 && r.bottom <= innerHeight,
           dpad: !!document.querySelector('.dpad .ok') };
}));
await ph.screenshot({ path: out + '/controller-panel-clean.png', timeout: 60000 });
await ph.evaluate(() => window.__panel.close());

// --- TV Host controller clean (no host param) ---
const ph2 = await phCtx.newPage(); watch(ph2, 'ph2');
await ph2.goto(base + '/apps/controller/?peer=none');
await ph2.waitForTimeout(1500);
await ph2.evaluate(() => document.getElementById('joinBox').classList.remove('open'));
await ph2.screenshot({ path: out + '/controller-tv-host-clean.png' });

// --- drive from phone, TV shows stream, then disconnect/exit ---
await ph.evaluate(() => window.__setInput(0.3, 1, 0));
await ph.waitForTimeout(4000);
log('TV stream:', await tv.evaluate(() => { const v = document.getElementById('streamVideo');
  return { hasSrc: !!v.srcObject, w: v.videoWidth, h: v.videoHeight, t: +v.currentTime.toFixed(1),
           overlay: document.getElementById('streamOverlay').classList.contains('open') }; }));
await tv.screenshot({ path: out + '/tv-game-fullscreen.png', timeout: 60000 }).catch(e=>log('tv shot skipped'));
await ph.evaluate(() => window.__setInput(0, 0, 0));
await ph.evaluate(() => window.__press('exitGame'));
await ph.waitForTimeout(1500);
log('after exit TV overlay open:', await tv.evaluate(() => document.getElementById('streamOverlay').classList.contains('open')));
log('errors:', errors.length ? errors : 'none');
await browser.close();
