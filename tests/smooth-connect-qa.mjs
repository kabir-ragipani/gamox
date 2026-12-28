// Smooth-mode connect + stream proof (local signalling) + Play regression + header.
import { chromium } from 'playwright-core'; import fs from 'node:fs';
const exe = process.env.CHROME || '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const base = process.env.BASE || 'http://127.0.0.1:8093';
const out = '/home/hatch/workspace/your_files/gamox-smooth-fix-shots'; fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required','--disable-features=WebRtcHideLocalIpsWithMdns','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'] });
const errors = []; const log = (...a) => console.log(...a);
async function page(w,h,mobile=false){ const p=await (await browser.newContext({viewport:{width:w,height:h},isMobile:mobile,hasTouch:mobile})).newPage();
  p.on('pageerror',e=>errors.push(e.message)); p.on('console',m=>{if(m.type()==='error')errors.push(m.text())}); return p; }
const tv = await page(1280,720); const ph = await page(844,390,true);
const tvGameReq=[]; tv.on('request',r=>{if(r.url().includes('/games/lightning/'))tvGameReq.push(r.url())});
await ph.addInitScript(()=>{Object.defineProperty(document,'hidden',{get:()=>false})});
await tv.goto(base+'/apps/tv/'); await tv.waitForTimeout(1500);
log('version', await tv.evaluate(()=>window.__gamox.version));
log('tv title', await tv.title(), 'favicon', await tv.evaluate(()=>document.querySelector('link[rel=icon]')?.getAttribute('href')));
const t0=Date.now(); await tv.click('#playTvBtn');
await tv.waitForFunction(()=>window.__gamox?.url,null,{timeout:10000});
const url=await tv.evaluate(()=>window.__gamox.url);
log('QR ms',Date.now()-t0,'host?',url.includes('host=1'),url);
await tv.screenshot({path:out+'/tv-pairing.png'}); tvGameReq.length=0;
await ph.goto(url);
log('phone title', await ph.title());
await ph.waitForTimeout(1200); await ph.screenshot({path:out+'/phone-loading.png'});
await ph.waitForFunction(()=>window.__gamoxCtrl?.connected,null,{timeout:30000});
log('phone connected',await ph.evaluate(()=>[window.__gamoxCtrl.transport,window.__gamoxCtrl.hostStage]));
log('tv stage',await tv.evaluate(()=>window.__gamox.streamStage));
await tv.screenshot({path:out+'/tv-loading.png'});
await ph.waitForFunction(()=>window.__gamoxCtrl.hostReady,null,{timeout:300000});
log('phone game ready capture',await ph.evaluate(()=>window.__gamoxCtrl.captureSize));
await ph.bringToFront(); await ph.evaluate(()=>window.__setInput(0.3,1,0));
await tv.waitForFunction(()=>{const v=document.getElementById('streamVideo');return v.videoWidth>100&&v.readyState>=2},null,{timeout:60000});
const s1=await tv.evaluate(()=>({w:document.getElementById('streamVideo').videoWidth,h:document.getElementById('streamVideo').videoHeight,t:document.getElementById('streamVideo').currentTime,stats:window.__gamox.streamStats}));
log('stream start',JSON.stringify(s1));
// 30s drive
for(let i=0;i<6;i++){ await ph.evaluate((v)=>window.__setInput(v,1,0), i%2? -0.4:0.4); await tv.waitForTimeout(5000);
  log('drive', (i+1)*5+'s', JSON.stringify(await tv.evaluate(()=>window.__gamox.streamStats))); }
const s2=await tv.evaluate(()=>({t:document.getElementById('streamVideo').currentTime,stats:window.__gamox.streamStats,stage:window.__gamox.streamStage}));
log('stream after 30s',JSON.stringify(s2));
log('phone stage/ack',await ph.evaluate(()=>[window.__gamoxCtrl.hostStage,window.__gamoxCtrl.streamLevel,window.__gamoxCtrl.streamCodec]));
log('TV strada requests in smooth:',tvGameReq.length);
await tv.bringToFront(); await tv.screenshot({path:out+'/tv-stream.png'});
await ph.screenshot({path:out+'/phone-controller.png'});
// Play regression fresh page
const tv2=await page(1280,720); await tv2.goto(base+'/apps/tv/'); await tv2.waitForTimeout(1200);
await tv2.click('#playBtn'); await tv2.waitForFunction(()=>window.__gamox?.url,null,{timeout:10000});
log('Play QR host flag (must be false):',(await tv2.evaluate(()=>window.__gamox.url)).includes('host=1'));
log('errors',JSON.stringify(errors.slice(0,8)));
await browser.close();
