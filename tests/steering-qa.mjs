// Steering QA: finger-drag values on controller + full-lock turn in real game.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { chromium } from 'playwright-core';
const ROOT = path.resolve('dist');
const MIME = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.ico':'image/x-icon','.woff2':'font/woff2','.mp3':'audio/mpeg' };
const server = http.createServer((req,res)=>{ let p=decodeURIComponent(new URL(req.url,'http://x').pathname); if(p.endsWith('/'))p+='index.html';
  fs.readFile(path.join(ROOT,p),(e,d)=>{ if(e){res.writeHead(404);return res.end('nf');} res.writeHead(200,{'content-type':MIME[path.extname(p)]||'application/octet-stream'}); res.end(d); }); });
await new Promise(r=>server.listen(0,r)); const port=server.address().port;
const exe='/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const browser=await chromium.launch({executablePath:fs.existsSync(exe)?exe:undefined,args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
const ctx=await browser.newContext({viewport:{width:1280,height:720}});
const errors=[]; const out={};
fs.mkdirSync(path.resolve('../your_files/gamox-steering-shots'),{recursive:true});
const SHOT=(n)=>path.resolve('../your_files/gamox-steering-shots',n);

// 1) Controller finger drag arc
const phone=await ctx.newPage(); phone.on('pageerror',e=>errors.push('phone:'+e.message));
await phone.setViewportSize({width:844,height:390});
await phone.goto(`http://127.0.0.1:${port}/apps/controller/`,{waitUntil:'domcontentloaded'});
await phone.waitForTimeout(1200);
await phone.evaluate(()=>{document.getElementById('joinBox').style.display='none';});
out.untouched=await phone.evaluate(()=>window.__gamoxCtrl.state.steer);
// tilt OFF: orientation event must do nothing
await phone.evaluate(()=>{const e=new Event('deviceorientation');e.beta=40;e.gamma=40;dispatchEvent(e);});
await phone.waitForTimeout(300);
out.tiltOffSteer=await phone.evaluate(()=>window.__gamoxCtrl.state.steer);
const box=await phone.evaluate(()=>{const r=document.getElementById('wheel').getBoundingClientRect();return{cx:r.left+r.width/2,cy:r.top+r.height/2,rad:r.width*0.36};});
async function dragArc(deg){ // start at top, rotate clockwise deg
  const pt=(a)=>[box.cx+box.rad*Math.sin(a*Math.PI/180),box.cy-box.rad*Math.cos(a*Math.PI/180)];
  let [x,y]=pt(0); await phone.mouse.move(x,y); await phone.mouse.down();
  for(let a=0;a<=deg;a+=4){[x,y]=pt(a);await phone.mouse.move(x,y);await phone.waitForTimeout(16);}
  const v=await phone.evaluate(()=>window.__gamoxCtrl.state.steer);
  await phone.mouse.up(); await phone.waitForTimeout(700);
  const released=await phone.evaluate(()=>window.__gamoxCtrl.state.steer);
  return {deg,steer:+v.toFixed(3),released};
}
out.drag31=await dragArc(31); out.drag62=await dragArc(62); out.dragNeg62=await (async()=>{
  const pt=(a)=>[box.cx+box.rad*Math.sin(a*Math.PI/180),box.cy-box.rad*Math.cos(a*Math.PI/180)];
  let [x,y]=pt(0); await phone.mouse.move(x,y); await phone.mouse.down();
  for(let a=0;a>=-62;a-=4){[x,y]=pt(a);await phone.mouse.move(x,y);await phone.waitForTimeout(16);}
  const v=await phone.evaluate(()=>window.__gamoxCtrl.state.steer);
  await phone.screenshot({path:SHOT('controller-full-left.png')});
  await phone.mouse.up(); await phone.waitForTimeout(700);
  return {deg:-62,steer:+v.toFixed(3),released:await phone.evaluate(()=>window.__gamoxCtrl.state.steer)}; })();

if(process.env.SKIP_GAME){console.log(JSON.stringify(out,null,1));await browser.close();server.close();process.exit(0);}
// 2) TV preset seeds Sport assist
const tv=await ctx.newPage(); tv.on('pageerror',e=>errors.push('tv:'+e.message));
await tv.goto(`http://127.0.0.1:${port}/apps/tv/`,{waitUntil:'domcontentloaded'});
await tv.waitForTimeout(1200);
await tv.evaluate(()=>window.__gamoxHome.openPairing('tv'));
await tv.waitForTimeout(500);
// launch game directly via home API if available else check prefs after Play click path
out.tvVersion=await tv.evaluate(()=>document.body.innerText.match(/2026-12-26\.\d+/)?.[0]);

// 3) Real game: straight then full-lock at speed, screenshot diff
const game=await ctx.newPage(); game.on('pageerror',e=>errors.push('game:'+e.message));
await game.addInitScript(()=>{try{const p=JSON.parse(localStorage.getItem('strada-passo-sera-1')||'{}');
  Object.assign(p,{quality:1,dynamic:true,frameLimit:1,traffic:false,weather:3,sky:1,motion:false,rival:2,assist:1,muted:true});
  localStorage.setItem('strada-passo-sera-1',JSON.stringify(p));}catch{}});
await game.goto(`http://127.0.0.1:${port}/games/lightning/index.html`,{waitUntil:'domcontentloaded'});
await game.waitForTimeout(15000);
out.gameReady=await game.evaluate(()=>!!window.__lightningBridge);
out.assistPref=await game.evaluate(()=>JSON.parse(localStorage.getItem('strada-passo-sera-1')||'{}').assist);
// start driving: confirm/select then throttle via bridge, keep feeding (failsafe 300ms)
await game.evaluate(()=>{window.__feed=setInterval(()=>window.__lightningBridge.applyState({steer:0,throttle:0,brake:0,look:0,buttons:0}),50);
  window.__lightningBridge.applyEvent({action:'confirm',down:true});});
await game.waitForTimeout(3000);
await game.evaluate(()=>{clearInterval(window.__feed);
  window.__feed=setInterval(()=>window.__lightningBridge.applyState({steer:0,throttle:1,brake:0,look:0,buttons:0}),50);});
await game.waitForTimeout(9000);
out.axisStraight=await game.evaluate(()=>window.__lightningBridge.pad.axes[0]);
out.speedStraight=await game.evaluate(()=>document.getElementById('speed')?.textContent);
await game.screenshot({path:SHOT('game-straight.png'),timeout:60000,animations:'disabled'}).catch(e=>errors.push('shot:'+e.message)); console.log('straight done',out.axisStraight,out.speedStraight);
await game.evaluate(()=>{clearInterval(window.__feed);
  window.__feed=setInterval(()=>window.__lightningBridge.applyState({steer:1,throttle:1,brake:0,look:0,buttons:0}),50);});
await game.waitForTimeout(6000);
out.axisFullLock=await game.evaluate(()=>window.__lightningBridge.pad.axes[0]);
out.speedFullLock=await game.evaluate(()=>document.getElementById('speed')?.textContent);
await game.screenshot({path:SHOT('game-full-lock.png'),timeout:60000,animations:'disabled'}).catch(e=>errors.push('shot2:'+e.message));
await game.evaluate(()=>{clearInterval(window.__feed);window.__lightningBridge.zero();});
out.errors=errors;
console.log(JSON.stringify(out,null,1));
const pass=await phone.evaluate(()=>{document.getElementById('joinBox').style.display='none';});
out.untouched===0&&out.tiltOffSteer===0&&out.drag62.steer>0.95&&out.dragNeg62.steer<-0.95
  &&out.drag31.steer>0.45&&out.drag62.released===0&&out.axisStraight===0&&out.axisFullLock===1&&errors.length===0;
console.log(pass?'STEERING QA PASS':'STEERING QA CHECK');
await browser.close(); server.close();
