// GAMOX x Strada end-to-end QA: homepage -> QR pairing -> phone console ->
// Strada launches on TV -> analog input reaches virtual gamepad -> pause menu
// -> disconnect failsafe. Screenshots to SHOTS dir.
import { chromium } from 'playwright-core'; import fs from 'node:fs';
const exe=process.env.CHROME||'/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const base=process.env.BASE||'http://127.0.0.1:8091';
const out=process.env.SHOTS||'tests/shots-strada'; fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:exe,args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required','--disable-features=WebRTC-HideLocalIpsWithMdns']});
const tvCtx=await browser.newContext({viewport:{width:1920,height:1080}});
const phCtx=await browser.newContext({viewport:{width:844,height:390},isMobile:true,hasTouch:true});
await tvCtx.addInitScript(()=>{try{localStorage.setItem('strada-passo-sera-1',
  JSON.stringify({quality:1,muted:true,frameLimit:1,dynamic:true}))}catch{}});
const tv=await tvCtx.newPage(), ph=await phCtx.newPage();
// Real phone stays foreground while driving; simulate that (two pages in one
// browser would otherwise mark the phone hidden and throttle its timers).
await ph.addInitScript(()=>{Object.defineProperty(document,'hidden',{get:()=>false});
 Object.defineProperty(document,'visibilityState',{get:()=>'visible'});});
const errors=[];
tv.on('pageerror',e=>errors.push('tv:'+e)); ph.on('pageerror',e=>errors.push('phone:'+e));
tv.on('console',m=>{if(m.type()==='error')errors.push('tv-console:'+m.text())});
ph.on('console',m=>{if(m.type()==='error')errors.push('phone-console:'+m.text())});
const log=(...a)=>console.log(...a);
await tv.goto(base+'/apps/tv/');
await tv.waitForTimeout(1000);
await tv.screenshot({path:out+'/homepage.png'});
log('homepage focus',await tv.evaluate(()=>window.__gamoxHome.focused()));
await tv.setViewportSize({width:1280,height:720});await tv.click('#playBtn');
await tv.waitForFunction(()=>window.__gamox?.url,null,{timeout:10000});
await tv.waitForTimeout(400);
await tv.screenshot({path:out+'/pairing.png'});
const url=await tv.evaluate(()=>window.__gamox.url);
log('pairing url',url.replace(/t=[^&]+/,'t=REDACTED'));
const pairStart=Date.now();
await ph.goto(url);
await ph.waitForFunction(()=>window.__gamoxCtrl?.connected,null,{timeout:20000});
log('scan-to-connected ms',Date.now()-pairStart,'transport',await ph.evaluate(()=>window.__gamoxCtrl.transport));
await ph.screenshot({path:out+'/controller-clean.png'});
await tv.waitForFunction(()=>window.__gamox.gameOpen,null,{timeout:10000});
log('game launched, loading overlay visible');
await tv.screenshot({path:out+'/game-loading.png'}).catch(()=>{});
await tv.waitForFunction(()=>window.__gamox.gameReady,null,{timeout:420000});
log('game ready ms since launch',await tv.evaluate(()=>Math.round(performance.now()-window.__gamox.launchedAt)));
await tv.waitForTimeout(3000);
await tv.setViewportSize({width:960,height:540});await tv.waitForTimeout(1000);
// analog driving input from phone
await ph.bringToFront();await ph.evaluate(()=>window.__setInput(0.45,1,0));
await ph.waitForTimeout(900);await ph.evaluate(()=>window.__setInput(0.45,1,0));await ph.waitForTimeout(500);
const frame=tv.frames().find(f=>f.url().includes('/games/strada/'));
// SwiftShader saturates the shared CPU: poll until the pad reflects input
// instead of fixed sleeps (real phone/TV have separate CPUs).
await frame.waitForFunction(()=>{const p=window.__gamoxBridge.pad;
 return p.buttons[7].value>0.9&&Math.abs(p.axes[0])>0.2;},null,{timeout:60000}).catch(()=>log('analog poll timeout'));
log('iframe found',!!frame,frame?.url());
const padState=await frame.evaluate(()=>{const b=window.__gamoxBridge;const p=b.pad;
  return {axes:p.axes,thr:p.buttons[7].value,brk:p.buttons[6].value,hand:p.buttons[0].value,
    stats:b.stats(),menu:b.menuOpen()};});
log('virtual pad',JSON.stringify(padState));
await tv.screenshot({path:out+'/gameplay-driving.png',timeout:120000}).catch(e=>log('driving shot skipped',e.message));
await ph.bringToFront();await ph.evaluate(()=>{window.__setInput(-0.3,0,0.85);window.__press('handbrake');});
await ph.waitForTimeout(700);await ph.evaluate(()=>window.__setInput(-0.3,0,0.85));await ph.waitForTimeout(400);
await frame.waitForFunction(()=>window.__gamoxBridge.pad.buttons[6].value>0.7,null,{timeout:60000}).catch(()=>log('brake poll timeout'));
log('pad after brake+handbrake',JSON.stringify(await frame.evaluate(()=>{
  const p=window.__gamoxBridge.pad;return{axes:p.axes,brk:p.buttons[6].value,hand:p.buttons[0].value}})));
await ph.evaluate(()=>window.__setInput(0,0,0));
// secondary controls live behind the top-middle Controls pill
await ph.bringToFront();await ph.tap('#controlsBtn');await ph.waitForTimeout(450);
log('panel open',await ph.evaluate(()=>window.__panel.isOpen()));
await ph.screenshot({path:out+'/controller-panel.png'});
await ph.tap('[data-act="camera"]');await ph.waitForTimeout(600);
log('panel auto-closed after camera',await ph.evaluate(()=>!window.__panel.isOpen()));
await ph.tap('#controlsBtn');await ph.waitForTimeout(400);
await ph.tap('[data-act="pause"]');await ph.waitForTimeout(2500);
if(!(await tv.evaluate(()=>window.__gamox.menuOpen))){await ph.tap('#controlsBtn');await ph.waitForTimeout(400);
 await ph.tap('[data-act="pause"]');await ph.waitForTimeout(2500);}
log('menu open after phone pause (panel)',await tv.evaluate(()=>window.__gamox.menuOpen));
await tv.screenshot({path:out+'/game-pause-menu.png',timeout:60000}).catch(e=>log('pause shot skipped',e.message));
await ph.tap('#controlsBtn');await ph.waitForTimeout(400);
await ph.tap('[data-act="menuDown"]');await ph.waitForTimeout(900);
await ph.tap('[data-act="back"]');await ph.waitForTimeout(1500);
log('menu open after phone back (panel)',await tv.evaluate(()=>window.__gamox.menuOpen));
await ph.tap('[data-act="recover"]');await ph.waitForTimeout(1000);
log('panel closed after recover',await ph.evaluate(()=>!window.__panel.isOpen()));
// simultaneous multi-touch: steer + throttle + handbrake at once
const multi=await ph.evaluate(async()=>{
 const fire=(el,type,x,y,id)=>el.dispatchEvent(new PointerEvent(type,
  {pointerId:id,clientX:x,clientY:y,bubbles:true,pointerType:'touch',isPrimary:id===1}));
 const wheel=document.getElementById('wheel'),wr=wheel.getBoundingClientRect();
 const thr=document.getElementById('throttle'),tr=thr.getBoundingClientRect();
 const hb=document.getElementById('handbrake'),hr=hb.getBoundingClientRect();
 fire(wheel,'pointerdown',wr.left+wr.width*.85,wr.top+wr.height*.5,1);
 fire(wheel,'pointermove',wr.left+wr.width*.72,wr.top+wr.height*.82,1);
 fire(thr,'pointerdown',tr.left+tr.width/2,tr.top+tr.height*.15,2);
 fire(hb,'pointerdown',hr.left+hr.width/2,hr.top+hr.height/2,3);
 await new Promise(r=>setTimeout(r,250));
 const st={...window.__gamoxCtrl.state};
 fire(wheel,'pointerup',0,0,1);fire(thr,'pointerup',0,0,2);fire(hb,'pointerup',0,0,3);
 return st;});
log('multi-touch state steer/throttle/buttons',JSON.stringify(multi));
// active-input packet rate over 1 s of continuous change
const rate=await ph.evaluate(async()=>{const before=window.__gamoxCtrl.sent;
 const t0=performance.now();let i=0;
 await new Promise(res=>{const iv=setInterval(()=>{
   window.__setInput(Math.sin(i/6)*.8,.5+.5*Math.sin(i/9),0);i++;
   if(performance.now()-t0>1000){clearInterval(iv);res();}},16);});
 window.__setInput(0,0,0);
 return {packets:window.__gamoxCtrl.sent-before,ms:Math.round(performance.now()-t0)};});
log('active input rate',JSON.stringify(rate));
// latency stats from phone
await ph.waitForTimeout(2500);
log('phone latency',await ph.evaluate(()=>{const a=[...window.__gamoxCtrl.latencies].sort((x,y)=>x-y);
  return a.length?{n:a.length,p50:+a[Math.floor(a.length/2)].toFixed(2),p95:+a[Math.floor(a.length*.95)].toFixed(2),
  transport:window.__gamoxCtrl.transport}:null;}));
log('tv stats',await tv.evaluate(()=>window.__gamox.stats));
log('tv packets/events',await tv.evaluate(()=>({packets:window.__gamox.packets,events:window.__gamox.events.map(e=>e.action)})));
// disconnect failsafe
await ph.bringToFront();await ph.evaluate(()=>window.__setInput(0,1,0));
await ph.waitForTimeout(700);
await ph.close();
await tv.waitForTimeout(4200);
log('after phone close: connected',await tv.evaluate(()=>window.__gamox.connected),
  'banner',await tv.evaluate(()=>document.getElementById('disconnectBanner').classList.contains('show')),
  'menuOpen',await tv.evaluate(()=>window.__gamox.menuOpen));
log('pad zeroed',JSON.stringify(await frame.evaluate(()=>{
  const p=window.__gamoxBridge.pad;return{axes:p.axes,thr:p.buttons[7].value}})));
await tv.screenshot({path:out+'/disconnect-paused.png',timeout:60000}).catch(e=>log('disconnect shot skipped',e.message));
console.log('ERRORS',JSON.stringify(errors.slice(0,12)));
await browser.close();
