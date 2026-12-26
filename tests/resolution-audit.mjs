import { chromium } from 'playwright-core'; import fs from 'node:fs';
const exe='/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const out=process.env.OUT||'/tmp/shots-before'; fs.mkdirSync(out,{recursive:true});
const sizes=[[1024,600],[1280,720],[1366,768],[1440,900],[1536,864],[1600,900],[1920,1080],[2560,1440],[3840,2160]];
const browser=await chromium.launch({executablePath:exe,args:['--no-sandbox']});
for(const [w,h] of sizes){
 const ctx=await browser.newContext({viewport:{width:w,height:h}});
 const p=await ctx.newPage(); await p.goto('http://localhost:8091/apps/tv/'); await p.waitForTimeout(900);
 const m=await p.evaluate(()=>{const r=s=>{const e=document.querySelector(s);if(!e)return null;const b=e.getBoundingClientRect();return{x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height),bottom:Math.round(b.bottom),right:Math.round(b.right)}};
 return{root:getComputedStyle(document.documentElement).fontSize,overflow:document.documentElement.scrollWidth-innerWidth,docH:document.documentElement.scrollHeight,hero:r('.hero'),title:r('.hero-title'),actions:r('.hero-actions'),firstRow:r('.row'),firstCard:r('.card'),topbar:r('.topbar'),nav:r('.nav'),meta:r('.top-meta'),brand:r('.brand')}});
 console.log(w+'x'+h,JSON.stringify(m));
 await p.screenshot({path:`${out}/tv-${w}x${h}.png`}); await ctx.close();
}
// zoom/DPR simulation: 1536x864 CSS at DPR1.25 etc + effective CSS sizes for 1920 panel zoom125/150
for(const [w,h,dsf,n] of [[1536,864,1.25,'1536-dpr125'],[1280,720,1.5,'1280-dpr150'],[1093,615,1,'1366-zoom125'],[910,512,1,'1366-zoom150']]){
 const ctx=await browser.newContext({viewport:{width:w,height:h},deviceScaleFactor:dsf});
 const p=await ctx.newPage(); await p.goto('http://localhost:8091/apps/tv/'); await p.waitForTimeout(700);
 console.log(n,await p.evaluate(()=>({overflow:document.documentElement.scrollWidth-innerWidth,hero:Math.round(document.querySelector('.hero').getBoundingClientRect().height),rowY:Math.round(document.querySelector('.row').getBoundingClientRect().y)})));
 await p.screenshot({path:`${out}/tv-${n}.png`}); await ctx.close();
}
// phone sizes controller (no pairing: direct) + remote view forced?
for(const [w,h,n] of [[360,740,'remote-360x740'],[390,844,'remote-390x844'],[430,932,'remote-430x932'],[740,360,'ctrl-740x360'],[844,390,'ctrl-844x390'],[915,412,'ctrl-915x412'],[932,430,'ctrl-932x430']]){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true});
 const p=await ctx.newPage(); await p.goto('http://localhost:8091/apps/controller/'); await p.waitForTimeout(700);
 if(n.startsWith('remote')) await p.evaluate(()=>{document.body.className='view-remote';});
 await p.waitForTimeout(300);
 console.log(n,await p.evaluate(()=>({overflow:document.documentElement.scrollWidth-innerWidth,overflowY:document.documentElement.scrollHeight-innerHeight})));
 await p.screenshot({path:`${out}/phone-${n}.png`}); await ctx.close();
}
await browser.close();
