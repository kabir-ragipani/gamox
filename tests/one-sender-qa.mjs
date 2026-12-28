import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { chromium } from 'playwright-core';
const ROOT=path.resolve('dist');
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.ico':'image/x-icon','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://x').pathname);
 if(p.endsWith('/'))p+='index.html';const f=path.join(ROOT,p);
 fs.readFile(f,(e,d)=>{if(e){res.writeHead(404);return res.end('nf');}
 res.writeHead(200,{'content-type':MIME[path.extname(f)]||'application/octet-stream'});res.end(d);});});
await new Promise(r=>server.listen(0,r)); const base='http://127.0.0.1:'+server.address().port;
const exe=process.env.CHROME||'/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const b=await chromium.launch({executablePath:exe,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
const p=await (await b.newContext({viewport:{width:915,height:412}})).newPage();
const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.route('**/peerjs.min.js',r=>r.fulfill({contentType:'text/javascript',body:`
window.__calls=0;window.__closed=0;
class FakePC{constructor(){this.connectionState='connected';this._l={};}
 getSenders(){return window.__senders||[];}
 addEventListener(t,f){(this._l[t]??=[]).push(f);}
 getStats(){return Promise.resolve(new Map());}}
class Peer{constructor(){this.destroyed=false;this._h={};setTimeout(()=>this._h.open&&this._h.open('me'),50);}
 on(t,f){this._h[t]=f;}
 connect(){const c={open:true,_h:{},on(t,f){this._h[t]=f;if(t==='open')setTimeout(f,30);},
  send(m){(window.__sent??=[]).push(m);},close(){}};window.__conn=c;return c;}
 call(id,stream){window.__calls++;const sender={track:stream.getVideoTracks()[0],
   _p:{encodings:[{}]},getParameters(){return this._p;},
   setParameters(p){this._p=p;return Promise.resolve();}};
  window.__senders=[sender];
  const call={peerConnection:new FakePC(),_h:{},on(t,f){this._h[t]=f;},
   close(){window.__closed++;this._h.close&&this._h.close();}};
  window.__lastCall=call;return call;}
 destroy(){this.destroyed=true;} reconnect(){}}
window.Peer=Peer;`}));
await p.route('**/games/lightning/index.html*',r=>r.fulfill({contentType:'text/html',body:
`<!doctype html><canvas id="world" width="854" height="480"></canvas><script>
const c=document.getElementById('world').getContext('2d');
(function f(t){requestAnimationFrame(f);c.fillStyle='hsl('+(t/20%360)+',80%,30%)';c.fillRect(0,0,854,480);
c.fillStyle='#fff';c.font='bold 50px system-ui';c.fillText('GAME',300,240);})(0);
parent.postMessage({gamox:1,type:'game-ready'},'*');
setInterval(()=>parent.postMessage({gamox:1,type:'game-status',menuOpen:true},'*'),700);
</script>`}));
await p.goto(base+'/apps/controller/?peer=test-tv&g=lightning&host=1');
await p.waitForFunction(()=>window.__calls>=1,null,{timeout:20000});
await p.waitForTimeout(500);
// spam request-stream (TV retry loop) while unacked, then ack + spam again
await p.evaluate(()=>{for(let i=0;i<5;i++)window.__conn._h.data({type:'request-stream'});});
await p.waitForTimeout(600);
const mid=await p.evaluate(()=>({calls:window.__calls,closed:window.__closed,
 caps:window.__gamoxCtrl.streamCaps,verified:window.__gamoxCtrl.streamCapsVerified,
 gen:window.__gamoxCtrl.callGen,connected:window.__gamoxCtrl.connected}));
await p.evaluate(()=>{window.__conn._h.data({type:'stream-received'});
 for(let i=0;i<5;i++)window.__conn._h.data({type:'request-stream'});});
await p.waitForTimeout(600);
const end=await p.evaluate(()=>({calls:window.__calls,closed:window.__closed}));
await p.screenshot({path:'/home/hatch/workspace/your_files/gamox-claude-phases-shots/controller-host.png'});
console.log('ONE-SENDER',JSON.stringify({mid,end,errors}));
const pass=mid.calls===1&&end.calls===1&&mid.verified===true&&errors.length===0;
console.log(pass?'ONE-SENDER PASS':'ONE-SENDER FAIL');
await b.close();server.close();process.exit(pass?0:1);
