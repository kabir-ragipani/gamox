import { chromium } from 'playwright-core'; import fs from 'node:fs';
const exe='/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const out=process.env.HOME+'/workspace/your_files/gamox-v3-shots'; fs.mkdirSync(out,{recursive:true});
const b=await chromium.launch({executablePath:exe,args:['--no-sandbox','--disable-features=WebRTC-HideLocalIpsWithMdns','--use-gl=swiftshader']});
const errors=[]; const track=p=>{p.on('pageerror',e=>errors.push(''+e));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})};
// sizes + animation frames
for(const [w,h,name] of [[1280,720,'1280'],[1920,1080,'1920'],[3840,2160,'3840']]){
 const ctx=await b.newContext({viewport:{width:w,height:h}}); const p=await ctx.newPage(); track(p);
 const reqs=[]; p.on('request',r=>{if(r.url().includes('games/lightning'))reqs.push(r.url())});
 await p.goto('http://localhost:8091/apps/tv/'); await p.waitForTimeout(1600);
 await p.screenshot({path:`${out}/home-${name}.png`});
 if(name==='1920'){ for(let i=0;i<4;i++){await p.screenshot({path:`${out}/anim-${i}.png`}); await p.waitForTimeout(700);} 
   const fps=await p.evaluate(()=>new Promise(res=>{let n=0;const t0=performance.now();const f=()=>{n++;performance.now()-t0<2000?requestAnimationFrame(f):res(Math.round(n/2))};requestAnimationFrame(f)}));
   console.log('raf fps (swiftshader):',fps);
   console.log('ambient:',await p.evaluate(()=>document.body.className));
   await p.keyboard.press('ArrowRight'); await p.waitForTimeout(600); await p.screenshot({path:out+'/focus-right.png'});
   console.log('focus after Right:',await p.evaluate(()=>window.__gamoxHome.focused()));
   await p.keyboard.press('ArrowDown'); await p.waitForTimeout(900); await p.screenshot({path:out+'/focus-down.png'});
   console.log('focus after Down:',await p.evaluate(()=>window.__gamoxHome.focused()));
 }
 console.log(name,'strada requests on visit:',reqs.length,'version:',await p.evaluate(()=>window.__gamox.version));
 await ctx.close();
}
// regression Play->QR->phone->gameOpen
const tvCtx=await b.newContext({viewport:{width:1920,height:1080}}); const phCtx=await b.newContext({viewport:{width:844,height:390},isMobile:true,hasTouch:true});
const tv=await tvCtx.newPage(), ph=await phCtx.newPage(); track(tv); track(ph);
await tv.goto('http://localhost:8091/apps/tv/'); await tv.waitForTimeout(1000);
await tv.click('#playBtn'); await tv.waitForFunction(()=>window.__gamox?.url,{timeout:10000}); await tv.waitForTimeout(700);
await tv.screenshot({path:out+'/pairing.png'});
const url=await tv.evaluate(()=>window.__gamox.url);
await ph.goto(url); await ph.waitForFunction(()=>window.__gamoxCtrl?.connected,null,{timeout:20000});
await ph.evaluate(()=>window.__setInput(0,0.9,0)); await tv.waitForTimeout(1500);
const st=await tv.evaluate(()=>({connected:window.__gamox.connected,gameOpen:window.__gamox.gameOpen,packets:window.__gamox.packets}));
console.log('regression:',JSON.stringify(st)); await tv.screenshot({path:out+'/game-open.png'});
console.log('errors:',errors.length?errors:'none');
console.log(st.connected&&st.gameOpen&&!errors.length?'V3 QA PASS':'V3 QA FAIL');
await b.close();
