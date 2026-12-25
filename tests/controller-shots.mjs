import { chromium } from 'playwright-core';
const exe='/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const base='http://127.0.0.1:8091';
const out=process.env.OUT||'/home/hatch/workspace/your_files/gamox-controller-shots';
import fs from 'node:fs'; fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:exe,args:['--no-sandbox','--disable-features=WebRTC-HideLocalIpsWithMdns']});
const tvCtx=await browser.newContext({viewport:{width:1280,height:720}});
const phCtx=await browser.newContext({viewport:{width:844,height:390},isMobile:true,hasTouch:true});
const tv=await tvCtx.newPage(), ph=await phCtx.newPage();
const errors=[]; ph.on('pageerror',e=>errors.push('phone:'+e));
await tv.goto(base+'/apps/tv/'); await tv.waitForTimeout(800);
await tv.click('#playBtn');
await tv.waitForFunction(()=>window.__gamox?.url,null,{timeout:10000});
const url=await tv.evaluate(()=>window.__gamox.url);
const t0=Date.now();
await ph.goto(url);
await ph.waitForFunction(()=>window.__gamoxCtrl?.connected,null,{timeout:20000});
console.log('connected ms',Date.now()-t0,await ph.evaluate(()=>window.__gamoxCtrl.transport));
await ph.waitForTimeout(600);
await ph.screenshot({path:out+'/controller-clean.png'});
// driving state visual
await ph.evaluate(()=>window.__setInput(0.55,0.8,0));
await ph.waitForTimeout(350);
await ph.screenshot({path:out+'/controller-driving.png'});
await ph.evaluate(()=>window.__setInput(0,0,0));
// panel open via real tap on Controls pill
await ph.tap('#controlsBtn');
await ph.waitForTimeout(450);
console.log('panel open',await ph.evaluate(()=>window.__panel.isOpen()));
await ph.screenshot({path:out+'/controller-panel.png'});
// small phone size check
await ph.setViewportSize({width:740,height:360});
await ph.waitForTimeout(300);
await ph.screenshot({path:out+'/controller-panel-small.png'});
await ph.evaluate(()=>window.__panel.close());
await ph.waitForTimeout(300);
await ph.screenshot({path:out+'/controller-clean-small.png'});
// long-press must never open Chrome context menu / callout
const lp=await ph.evaluate(()=>{
 const el=document.getElementById('throttle');
 const ev=new MouseEvent('contextmenu',{bubbles:true,cancelable:true});
 el.dispatchEvent(ev);
 const cs=getComputedStyle(el);
 return {prevented:ev.defaultPrevented,touchCallout:cs.webkitTouchCallout,
  userSelect:cs.userSelect,touchAction:cs.touchAction};});
console.log('long-press contextmenu',JSON.stringify(lp));
console.log('rate',await ph.evaluate(()=>window.__gamoxCtrl.rate),'sent',await ph.evaluate(()=>window.__gamoxCtrl.sent));
console.log('errors',JSON.stringify(errors));
await browser.close();
