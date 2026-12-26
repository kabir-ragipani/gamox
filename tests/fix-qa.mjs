import { chromium } from 'playwright-core';
import fs from 'node:fs';
const out='/home/hatch/workspace/your_files/gamox-fix-shots'; fs.mkdirSync(out,{recursive:true});
const exe='/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const base='http://127.0.0.1:8091';
const browser=await chromium.launch({executablePath:exe,args:['--no-sandbox','--disable-features=WebRTC-HideLocalIpsWithMdns','--use-gl=swiftshader']});
const errors=[];
// TV homepages at 3 viewports
for(const [name,w,h] of [['tv-1280',1280,720],['tv-1920',1920,1080],['tv-3840',3840,2160]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h}});
  const pg=await ctx.newPage(); pg.on('pageerror',e=>errors.push(name+':'+e));
  await pg.goto(base+'/apps/tv/'); await pg.waitForTimeout(900);
  console.log(name,'zoom',await pg.evaluate(()=>document.documentElement.style.zoom),'scrollW',await pg.evaluate(()=>document.documentElement.scrollWidth));
  await pg.screenshot({path:`${out}/homepage-${name}.png`});
  await ctx.close();
}
// pairing + phone with chrome-reduced height (Nord2 landscape 915x412 minus chrome ~915x300, and extreme 915x240)
const tvCtx=await browser.newContext({viewport:{width:1280,height:720}});
const tv=await tvCtx.newPage(); tv.on('pageerror',e=>errors.push('tv:'+e));
await tv.goto(base+'/apps/tv/'); await tv.waitForTimeout(700);
await tv.click('#playBtn');
await tv.waitForFunction(()=>window.__gamox?.url,null,{timeout:10000});
const url=await tv.evaluate(()=>window.__gamox.url);
const phCtx=await browser.newContext({viewport:{width:915,height:300},isMobile:true,hasTouch:true});
const ph=await phCtx.newPage(); ph.on('pageerror',e=>errors.push('phone:'+e));
const t0=Date.now(); await ph.goto(url);
await ph.waitForFunction(()=>window.__gamoxCtrl?.connected,null,{timeout:20000});
console.log('connected ms',Date.now()-t0, await ph.evaluate(()=>window.__gamoxCtrl.transport));
await ph.waitForTimeout(500);
await ph.screenshot({path:out+'/phone-clean-chrome.png'});
await ph.tap('#controlsBtn'); await ph.waitForTimeout(450);
const panel=await ph.evaluate(()=>{
  const ex=[...document.querySelectorAll('.panelFoot .danger')][0].getBoundingClientRect();
  const sc=document.getElementById('panelScroll');
  return {exitVisible:ex.top>=0&&ex.bottom<=innerHeight,exitRect:[ex.top,ex.bottom],innerH:innerHeight,scrollable:sc.scrollHeight>sc.clientHeight,scrollH:sc.scrollHeight,clientH:sc.clientHeight};
});
console.log('panel@915x300',JSON.stringify(panel));
await ph.screenshot({path:out+'/phone-panel-chrome.png'});
await ph.evaluate(()=>{document.getElementById('panelScroll').scrollTop=9999});
await ph.waitForTimeout(300);
await ph.screenshot({path:out+'/phone-panel-scrolled.png'});
console.log('fsBtn visible',await ph.evaluate(()=>{const r=document.getElementById('fsBtn').getBoundingClientRect();return r.width>0&&r.top>=0}));
// drive analog
await ph.evaluate(()=>{window.__panel.close();window.__setInput(0.4,1,0)});
await tv.waitForTimeout(2500);
console.log('tv state',await tv.evaluate(()=>({packets:window.__gamox.packets,state:window.__gamox.state,gameOpen:window.__gamox.gameOpen,preset:localStorage.getItem('gamox:stradaTvPreset'),prefs:localStorage.getItem('strada-passo-sera-1')})));
await tv.screenshot({path:out+'/tv-loading-or-game.png'});
await ph.evaluate(()=>window.__setInput(0,0,0));
// long-press
const lp=await ph.evaluate(()=>{const el=document.getElementById('throttle');const ev=new MouseEvent('contextmenu',{bubbles:true,cancelable:true});el.dispatchEvent(ev);return ev.defaultPrevented});
console.log('longpress contextmenu prevented',lp);
console.log('errors',JSON.stringify(errors));
await browser.close();
