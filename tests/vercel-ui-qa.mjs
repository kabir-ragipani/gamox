import { chromium } from 'playwright-core'; import fs from 'node:fs';
const exe=process.env.CHROME||'/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const base='http://localhost:8091'; const out=process.env.SHOTS||'/home/hatch/workspace/your_files/gamox-vercel-ui-shots'; fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:exe,args:['--no-sandbox','--disable-features=WebRTC-HideLocalIpsWithMdns','--autoplay-policy=no-user-gesture-required']});
const errors=[]; const track=(p,n)=>{p.on('pageerror',e=>errors.push(n+':'+e));p.on('console',m=>{if(m.type()==='error')errors.push(n+'-console:'+m.text())});};
let gameReqs=0;
const tvCtx=await browser.newContext({viewport:{width:1920,height:1080}});
const tv=await tvCtx.newPage(); track(tv,'tv'); tv.on('request',r=>{if(r.url().includes('/games/lightning/'))gameReqs++;});
await tv.goto(base+'/apps/tv/'); await tv.waitForTimeout(1200);
const home={version:await tv.evaluate(()=>window.__gamox.version),focus:await tv.evaluate(()=>window.__gamoxHome.focused()),overflow:await tv.evaluate(()=>document.documentElement.scrollWidth-innerWidth),gameReqs};
await tv.screenshot({path:out+'/tv-home.png'});
for(const [w,h,n] of [[1280,720,'tv-1280'],[3840,2160,'tv-3840']]){await tv.setViewportSize({width:w,height:h});await tv.waitForTimeout(500);console.log(n,'overflow',await tv.evaluate(()=>document.documentElement.scrollWidth-innerWidth));await tv.screenshot({path:`${out}/${n}.png`});}
await tv.setViewportSize({width:1920,height:1080}); await tv.waitForTimeout(400);
// D-pad
await tv.keyboard.press('ArrowRight'); await tv.waitForTimeout(300); const afterRight=await tv.evaluate(()=>window.__gamoxHome.focused());
await tv.keyboard.press('ArrowLeft'); await tv.waitForTimeout(300);
// Remote pairing
await tv.click('#phoneState'); await tv.waitForFunction(()=>window.__gamox?.url?.includes('remote=1'),null,{timeout:10000}); await tv.waitForTimeout(500);
await tv.screenshot({path:out+'/pairing.png'});
const remoteUrl=await tv.evaluate(()=>window.__gamox.url);
const phCtx=await browser.newContext({viewport:{width:430,height:932},isMobile:true,hasTouch:true});
const ph=await phCtx.newPage(); track(ph,'phone'); await ph.goto(remoteUrl);
await ph.waitForFunction(()=>window.__gamoxCtrl?.connected&&window.__gamoxCtrl.view==='remote',null,{timeout:20000}); await ph.waitForTimeout(700);
await ph.screenshot({path:out+'/remote.png'});
await tv.mouse.move(10,10); await tv.waitForTimeout(300); const focusBefore=await tv.evaluate(()=>window.__gamoxHome.focused());
await ph.tap('[data-dir="right"]'); await tv.waitForTimeout(600);
const focusAfter=await tv.evaluate(()=>window.__gamoxHome.focused());
const phoneFocus=await ph.evaluate(()=>window.__gamoxCtrl.tvFocus);
// Quick Play from remote -> controller + game opens
await ph.tap('#quickPlay'); await tv.waitForFunction(()=>window.__gamox.gameOpen,null,{timeout:20000});
await ph.waitForFunction(()=>window.__gamoxCtrl.view==='controller',null,{timeout:10000});
await ph.setViewportSize({width:844,height:390}); await tv.waitForTimeout(2500);
await ph.evaluate(()=>window.__setInput(0.5,0.9,0)); await tv.waitForTimeout(1200);
const drive=await tv.evaluate(()=>({connected:window.__gamox.connected,packets:window.__gamox.packets,gameOpen:window.__gamox.gameOpen,state:window.__gamox.state,transport:window.__gamox.transport}));
await ph.screenshot({path:out+'/controller.png'});
await ph.tap('#controlsBtn'); await ph.waitForTimeout(600); await ph.screenshot({path:out+'/controller-panel.png'});
const panelOpen=await ph.evaluate(()=>window.__panel.isOpen());
// Exit -> remote
await ph.tap('#panelExit'); await ph.waitForTimeout(700); console.log('exitModal',await ph.evaluate(()=>({hidden:document.getElementById('exitModal').hidden,op:getComputedStyle(document.querySelector('.modal-card')).opacity,rect:document.getElementById('confirmExitBtn').getBoundingClientRect().toJSON()}))); await ph.screenshot({path:out+'/exit-confirm.png'}); await ph.tap('#confirmExitBtn');
await ph.waitForFunction(()=>window.__gamoxCtrl.view==='remote',null,{timeout:10000}); await tv.waitForTimeout(800);
const afterExit=await tv.evaluate(()=>({gameOpen:window.__gamox.gameOpen,connected:window.__gamox.connected,sessionMode:window.__gamox.sessionMode,events:window.__gamox.events}));
await ph.setViewportSize({width:430,height:932}); await ph.waitForTimeout(500); await ph.screenshot({path:out+'/remote-after-exit.png'});
// Settings
await tv.evaluate(()=>window.scrollTo(0,0)); await tv.click('[data-nav="settings"]'); await tv.waitForTimeout(600); await tv.screenshot({path:out+'/settings.png'});
console.log(JSON.stringify({home,afterRight,focusBefore,focusAfter,phoneFocus,drive,panelOpen,afterExit,errors},null,1));
const pass=home.version==='2026-12-26.19'&&home.gameReqs===0&&focusBefore!==focusAfter&&drive.gameOpen&&drive.packets>3&&panelOpen&&!afterExit.gameOpen&&afterExit.connected&&!errors.filter(e=>!e.includes('mqtt')).length;
console.log(pass?'VERCEL UI QA: PASS':'VERCEL UI QA: FAIL');
await browser.close(); process.exit(pass?0:1);
