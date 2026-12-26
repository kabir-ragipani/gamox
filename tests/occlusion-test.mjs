import { chromium } from 'playwright-core';
const exe='/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const base='http://127.0.0.1:8094';
const browser=await chromium.launch({executablePath:exe,args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required','--disable-features=WebRTC-HideLocalIpsWithMdns']});
const ctx=await browser.newContext({viewport:{width:800,height:360},isMobile:true,hasTouch:true});
const ph=await ctx.newPage();
await ph.addInitScript(()=>{Object.defineProperty(document,'hidden',{get:()=>false});Object.defineProperty(document,'visibilityState',{get:()=>'visible'});});
await ph.goto(base+'/apps/controller/?host=1&peer=none');
await ph.waitForFunction(()=>window.__gamoxCtrl?.hostReady,null,{timeout:120000}).catch(()=>console.log('ready timeout'));
await ph.evaluate(()=>window.__setInput(0,1,0));
const measure=async(label)=>{
  await ph.waitForTimeout(1000);
  console.log(label, await ph.evaluate(async()=>{
    const f=document.getElementById('hostFrame'), w=f.contentWindow;
    const raf=await new Promise(res=>{let n=0;const t0=performance.now();
      const step=()=>{n++; if(performance.now()-t0<2000) w.requestAnimationFrame(step); else res(n);};
      w.requestAnimationFrame(step); setTimeout(()=>res(n),2600);});
    const c=f.contentDocument.getElementById('world');
    return {iframeRafIn2s:raf, canvas:c.width+'x'+c.height,
      streamTrack:window.__gamoxCtrl.stream?.getVideoTracks()[0]?.readyState};
  }));
};
await ph.evaluate(()=>{document.getElementById('app').style.background='transparent';});
await measure('VISIBLE game baseline:');
await ph.evaluate(()=>{document.getElementById('app').style.background='';});
await measure('opaque-cover (current):');
await ph.evaluate(()=>{const f=document.getElementById('hostFrame');f.style.transform='scale(0.01)';f.style.transformOrigin='0 0';f.style.opacity='0.01';f.style.zIndex='3';});
await measure('tiny-scaled iframe:');
await ph.evaluate(()=>{const f=document.getElementById('hostFrame');f.style.transform='';f.style.opacity='';f.style.zIndex='0';
  document.getElementById('app').style.clipPath='inset(0 0 0 3px)';});
await measure('opaque minus 3px strip:');
await browser.close();
