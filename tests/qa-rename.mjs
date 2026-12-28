import { chromium } from 'playwright-core'; import fs from 'node:fs';
const out='/home/hatch/workspace/your_files/gamox-qa-shots'; fs.mkdirSync(out,{recursive:true});
const exe='/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const browser=await chromium.launch({executablePath:exe,args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required','--disable-features=WebRTC-HideLocalIpsWithMdns']});
const R={}; const errors=[];
const tvCtx=await browser.newContext({viewport:{width:1920,height:1080}});
const phCtx=await browser.newContext({viewport:{width:844,height:390},isMobile:true,hasTouch:true});
const tv=await tvCtx.newPage(), ph=await phCtx.newPage();
let stradaReq=0; tv.on('request',r=>{if(r.url().includes('/games/lightning/'))stradaReq++});
tv.on('pageerror',e=>errors.push('tv:'+e)); ph.on('pageerror',e=>errors.push('ph:'+e));
const t0=Date.now(); await tv.goto('http://127.0.0.1:8091/apps/tv/'); await tv.waitForTimeout(1500);
R.homeLoadMs=Date.now()-t0; R.stradaReqOnVisit=stradaReq;
R.hero=await tv.evaluate(()=>document.querySelector('.game-title').textContent.trim());
R.playBtn=await tv.evaluate(()=>document.getElementById('playBtn').textContent.trim());
R.version=await tv.evaluate(()=>window.__gamox.version);
R.fps=await tv.evaluate(()=>new Promise(res=>{let n=0;const s=performance.now();const f=()=>{n++;performance.now()-s<2000?requestAnimationFrame(f):res(Math.round(n/2))};requestAnimationFrame(f)}));
await tv.screenshot({path:out+'/home-1920.png'});
for(const [w,h,n] of [[1280,720,'1280'],[3840,2160,'3840']]){await tv.setViewportSize({width:w,height:h});await tv.waitForTimeout(600);
 R['overflow'+n]=await tv.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2);
 await tv.screenshot({path:`${out}/home-${n}.png`});}
await tv.setViewportSize({width:1920,height:1080}); await tv.waitForTimeout(400);
// D-pad
await tv.keyboard.press('ArrowRight'); await tv.waitForTimeout(300);
R.dpadFocus=await tv.evaluate(()=>document.querySelector('.focused')?.textContent.trim().slice(0,30));
// Settings via nav click
await tv.evaluate(()=>document.querySelector('[data-target="settings"]').click()); await tv.waitForTimeout(500);
await tv.screenshot({path:out+'/settings.png'});
R.settingsVisible=await tv.evaluate(()=>document.getElementById('settingsOverlay').classList.contains('open'));
await tv.evaluate(()=>document.querySelector('[data-action="set-diag"]').click()); await tv.waitForTimeout(200);
R.diagToggle=await tv.evaluate(()=>document.getElementById('setDiag').textContent);
await tv.evaluate(()=>document.querySelector('[data-action="set-diag"]').click());
await tv.evaluate(()=>document.querySelector('[data-action="close-settings"]').click()); await tv.waitForTimeout(300);
// Play -> QR -> phone
const p0=Date.now(); await tv.click('#playBtn');
await tv.waitForFunction(()=>window.__gamox?.url,null,{timeout:15000});
R.qrMs=Date.now()-p0; await tv.screenshot({path:out+'/pairing.png'});
const url=await tv.evaluate(()=>window.__gamox.url); R.qrHostFlag=url.includes('host=1');
const c0=Date.now(); await ph.goto(url);
await ph.waitForFunction(()=>window.__gamoxCtrl?.connected,null,{timeout:25000}).catch(()=>{});
R.connectMs=Date.now()-c0; R.phoneConnected=await ph.evaluate(()=>!!window.__gamoxCtrl?.connected);
R.phoneStatus=await ph.evaluate(()=>document.body.innerText.includes('Connected'));
await ph.screenshot({path:out+'/controller.png'});
await tv.waitForFunction(()=>window.__gamox.gameOpen,null,{timeout:15000}).catch(()=>{});
R.gameOpen=await tv.evaluate(()=>window.__gamox.gameOpen);
await tv.waitForTimeout(2500); await tv.screenshot({path:out+'/game-loading.png'}).catch(()=>{});
// panel + exit
await ph.evaluate(()=>document.querySelector('[data-action="panel"],#panelBtn,.controls-pill')?.click()).catch(()=>{});
await ph.waitForTimeout(600); await ph.screenshot({path:out+'/controller-panel.png'});
R.errors=errors; console.log(JSON.stringify(R,null,1));
await browser.close();
