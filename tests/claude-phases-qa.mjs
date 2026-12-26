// Claude Phases 1+2 proof: still-scene keepalive frames, rescan seq reset,
// homepage hidden while playing, lab page loads. Serves dist/ locally.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { chromium } from 'playwright-core';
const ROOT=path.resolve('dist');
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.ico':'image/x-icon','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://x').pathname);
 if(p.endsWith('/'))p+='index.html';const f=path.join(ROOT,p);
 fs.readFile(f,(e,d)=>{if(e){res.writeHead(404);return res.end('nf');}
 res.writeHead(200,{'content-type':MIME[path.extname(f)]||'application/octet-stream'});res.end(d);});});
await new Promise(r=>server.listen(0,r)); const base='http://127.0.0.1:'+server.address().port;
const exe=process.env.CHROME||'/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const out='/home/hatch/workspace/your_files/gamox-claude-phases-shots'; fs.mkdirSync(out,{recursive:true});
const b=await chromium.launch({executablePath:exe,args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
const ctx=await b.newContext({viewport:{width:1280,height:720}}); const p=await ctx.newPage();
const errors=[]; p.on('pageerror',e=>errors.push(e.message));
await p.goto(base+'/apps/tv/'); await p.waitForTimeout(1500);
// 1) Still scene: draw ONCE, never redraw (menu/grid). Without keepalive
// captureStream stalls; with requestFrame keepalive frames must advance.
const still=await p.evaluate(async()=>{
 const cv=document.createElement('canvas');cv.width=854;cv.height=480;
 const c=cv.getContext('2d');const g=c.createLinearGradient(0,0,854,480);
 g.addColorStop(0,'#1a2a6c');g.addColorStop(1,'#b21f1f');c.fillStyle=g;c.fillRect(0,0,854,480);
 c.fillStyle='#fff';c.font='bold 60px system-ui';c.fillText('MENU - STILL',180,250);
 const stream=cv.captureStream(30), track=stream.getVideoTracks()[0];
 const v=document.createElement('video');v.muted=true;v.playsInline=true;v.autoplay=true;
 v.style.cssText='position:fixed;inset:0;width:100vw;height:100vh;object-fit:cover;z-index:9999;background:#000';
 v.srcObject=stream;document.body.appendChild(v);await v.play().catch(()=>{});
 await new Promise(r=>setTimeout(r,1200));
 const q=()=>v.getVideoPlaybackQuality?.().totalVideoFrames||0;
 const before=q(),tBefore=v.currentTime;
 await new Promise(r=>setTimeout(r,2500)); // no keepalive: still scene
 const stalled=q()-before, stallT=+(v.currentTime-tBefore).toFixed(2);
 const ka=setInterval(()=>{try{track.requestFrame?.()}catch{}},400); // Phase 1 keepalive
 const k0=q(),kt0=v.currentTime;
 await new Promise(r=>setTimeout(r,3000));
 clearInterval(ka);
 const sc=document.createElement('canvas');sc.width=64;sc.height=36;
 const sx=sc.getContext('2d',{willReadFrequently:true});sx.drawImage(v,0,0,64,36);
 const d=sx.getImageData(0,0,64,36).data;let sum=0,sum2=0,n=64*36;
 for(let i=0;i<d.length;i+=4){const val=(d[i]+d[i+1]+d[i+2])/3;sum+=val;sum2+=val*val;}
 const mean=sum/n,sd=Math.sqrt(sum2/n-mean*mean);
 window.__stillVideo=v;
 return {stalledFrames:stalled,stallTimeAdvanced:stallT,keepaliveFrames:q()-k0,tAdvanced:+(v.currentTime-kt0).toFixed(2),
   mean:+mean.toFixed(1),sd:+sd.toFixed(1),readyState:v.readyState,hasRequestFrame:typeof track.requestFrame==='function'};
});
await p.screenshot({path:out+'/still-keepalive.png'});
// 2) Rescan seq reset: old session seq=5000, new phone seq=3 must be accepted after reset
const seq=await p.evaluate(()=>{
 const H=window.__gamoxHome,G=window.__gamox;const pk0=G.packets;
 H.applyState({seq:5000,steer:.5,throttle:1,brake:0,look:0,buttons:0},'qa');
 H.applyState({seq:3,steer:-.5,throttle:1,brake:0,look:0,buttons:0},'qa'); // stale-rejected
 const rejected=G.packets-pk0;
 H.resetSessionSeq();
 H.applyState({seq:3,steer:-.5,throttle:1,brake:0,look:0,buttons:0},'qa'); // rescan accepted
 return {acceptedBeforeReset:rejected,acceptedAfterReset:G.packets-pk0-rejected,epoch:G.sessionEpoch,steer:G.state.steer};
});
// 3) Homepage hidden while playing + version
const home=await p.evaluate(()=>{document.body.classList.add('playing');
 const main=getComputedStyle(document.querySelector('main')).display;
 const top=getComputedStyle(document.querySelector('.topbar')).display;
 document.body.classList.remove('playing');
 return {main,top,version:window.__gamox.version};});
await p.screenshot({path:out+'/tv-home.png'});
// 4) Lab page loads with run button
await p.goto(base+'/apps/tv/lab.html'); await p.waitForTimeout(600);
const lab=await p.evaluate(()=>({title:document.title,btn:!!document.getElementById('run')}));
await p.screenshot({path:out+'/lab.png'});
console.log('PHASES-QA',JSON.stringify({still,seq,home,lab,errors}));
const pass=still.hasRequestFrame&&still.tAdvanced>=2.5&&still.sd>5&&seq.acceptedAfterReset===1&&home.main==='none'&&lab.btn&&errors.length===0;
console.log(pass?'PHASES QA PASS':'PHASES QA FAIL');
await b.close(); server.close(); process.exit(pass?0:1);
