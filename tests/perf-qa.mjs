import { chromium } from 'playwright-core';
import fs from 'node:fs';
const out='/home/hatch/workspace/your_files/gamox-perf-shots'; fs.mkdirSync(out,{recursive:true});
const exe='/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const base='http://127.0.0.1:8091';
const browser=await chromium.launch({executablePath:exe,args:['--no-sandbox','--disable-features=WebRTC-HideLocalIpsWithMdns','--use-gl=swiftshader']});
const errors=[];
// TV with pre-existing Auto/60 prefs + v1 seed flag (Kabir's exact state)
const tvCtx=await browser.newContext({viewport:{width:1280,height:720}});
const tv=await tvCtx.newPage(); tv.on('pageerror',e=>errors.push('tv:'+e));
await tv.goto(base+'/apps/tv/');
await tv.evaluate(()=>{localStorage.setItem('strada-passo-sera-1',JSON.stringify({quality:0,frameLimit:0,traffic:true}));localStorage.setItem('gamox:stradaTvPreset','low-adaptive-30');localStorage.removeItem('gamox:renderLevel')});
await tv.reload(); await tv.waitForTimeout(600);
await tv.click('#playBtn');
await tv.waitForFunction(()=>window.__gamox?.url,null,{timeout:10000});
const url=await tv.evaluate(()=>window.__gamox.url);
const phCtx=await browser.newContext({viewport:{width:915,height:412},isMobile:true,hasTouch:true});
const ph=await phCtx.newPage(); ph.on('pageerror',e=>errors.push('phone:'+e));
await ph.goto(url);
await ph.waitForFunction(()=>window.__gamoxCtrl?.connected,null,{timeout:20000});
console.log('connected',await ph.evaluate(()=>window.__gamoxCtrl.transport));
// pedal: press at very bottom of throttle
const box=await ph.evaluate(()=>{const r=document.getElementById('throttle').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height-4}});
await ph.touchscreen.tap(box.x,box.y); await ph.waitForTimeout(300);
console.log('throttle pct after bottom tap (tap releases, check fill logic via dispatch):',
 await ph.evaluate(async()=>{const el=document.getElementById('throttle');const r=el.getBoundingClientRect();
  el.dispatchEvent(new PointerEvent('pointerdown',{pointerId:7,clientX:r.x+10,clientY:r.bottom-3,bubbles:true}));
  await new Promise(r=>setTimeout(r,250));const v=document.querySelector('#throttle .pct').textContent;
  el.dispatchEvent(new PointerEvent('pointerup',{pointerId:7,bubbles:true}));return v;}));
await tv.waitForTimeout(6000);
console.log('prefs after launch',await tv.evaluate(()=>localStorage.getItem('strada-passo-sera-1')));
console.log('preset flag',await tv.evaluate(()=>localStorage.getItem('gamox:stradaTvPreset')));
console.log('cache',await tv.evaluate(()=>({hit:window.__gamox.cacheHit,total:window.__gamox.cacheTotal})));
const frame=tv.frames().find(f=>f.url().includes('games/lightning'));
console.log('game frame',!!frame, frame&&await frame.evaluate(()=>window.__lightningBridge?.stats()));
if(frame){
  // CPU-throttle the TV page hard -> governor must step render down
  const cdp=await tvCtx.newCDPSession(tv);
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:20});
  await ph.evaluate(()=>window.__setInput(0,1,0));
  await tv.waitForTimeout(9000);
  console.log('under 20x CPU throttle',await frame.evaluate(()=>window.__lightningBridge.stats()));
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});
  await ph.evaluate(()=>window.__setInput(0,0,0));
  console.log('diag visible',await frame.evaluate(()=>{const d=document.getElementById('gamox-diag');return d&&d.style.display+' | '+d.textContent}));
}
await tv.screenshot({path:out+'/tv-game-diagnostics.png'});
await ph.tap('#controlsBtn'); await ph.waitForTimeout(400);
await ph.screenshot({path:out+'/phone-panel-diagnostics.png'});
console.log('errors',JSON.stringify(errors));
await browser.close();
