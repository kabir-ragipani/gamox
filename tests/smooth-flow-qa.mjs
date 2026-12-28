// Smooth flow QA with mocked PeerJS (sandbox blocks UDP + PeerJS wss, so real
// WebRTC media cannot run here; flow logic + capture + decode are proven).
import { chromium } from 'playwright-core'; import fs from 'node:fs';
const exe = process.env.CHROME || '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const base = process.env.BASE || 'http://127.0.0.1:8094';
const out = '/home/hatch/workspace/your_files/gamox-lightning-shots'; fs.mkdirSync(out, { recursive: true });
const MOCK = `
window.__mockPeers = [];
class MockConn { constructor(){this.open=false;this.handlers={};this.sent=[];}
  on(e,f){(this.handlers[e]??=[]).push(f)} emit(e,a){(this.handlers[e]||[]).forEach(f=>f(a))}
  send(m){this.sent.push(m)} close(){this.open=false;this.emit('close')} }
class MockCall { constructor(stream){this.stream=stream;this.handlers={};this.peerConnection=null;}
  on(e,f){(this.handlers[e]??=[]).push(f)} emit(e,a){(this.handlers[e]||[]).forEach(f=>f(a))}
  answer(){} close(){this.emit('close')} }
window.MockConn = MockConn; window.MockCall = MockCall;
window.Peer = class {
  constructor(id){ this.id = id || ('mock-phone-'+Math.random().toString(36).slice(2,8));
    this.handlers={}; this.destroyed=false; this.disconnected=false; this.conns=[]; this.calls=[];
    window.__mockPeers.push(this);
    setTimeout(()=>this.emit('open',this.id),30); }
  on(e,f){(this.handlers[e]??=[]).push(f)} emit(e,a){(this.handlers[e]||[]).forEach(f=>f(a))}
  connect(id){ const c=new MockConn(); c.peer=id; this.conns.push(c);
    setTimeout(()=>{c.open=true;c.emit('open')},40); return c; }
  call(id,stream,opts){ const c=new MockCall(stream); c.peer=id; c.opts=opts; this.calls.push(c); return c; }
  reconnect(){ this.disconnected=false; this.reconnected=(this.reconnected||0)+1; }
  destroy(){ this.destroyed=true; }
};`;
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required','--disable-features=WebRtcHideLocalIpsWithMdns','--use-fake-ui-for-media-stream'] });
const errors=[]; const log=(...a)=>console.log(...a);
async function page(w,h,mobile=false){ const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:mobile,hasTouch:mobile});
  await ctx.route('**/peerjs.min.js', r=>r.fulfill({contentType:'text/javascript',body:MOCK}));
  const p=await ctx.newPage(); p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())}); return p; }
// ---- TV side ----
const tv=await page(1280,720);
await tv.goto(base+'/apps/tv/?peer=1'); await tv.waitForTimeout(1200);
log('version',await tv.evaluate(()=>window.__gamox.version),'title',await tv.title());
await tv.click('#playTvBtn');
await tv.waitForFunction(()=>window.__gamox?.url,null,{timeout:10000});
log('smooth QR',await tv.evaluate(()=>window.__gamox.url));
await tv.screenshot({path:out+'/tv-pairing.png'});
// simulate phone conn + stages + call with synthetic stream
await tv.evaluate(()=>{
  const peer=window.__mockPeers.at(-1); window.__tvPeer=peer;
  const conn=new window.MockConn(); conn.open=true; window.__conn1=conn;
  peer.emit('connection',conn); conn.emit('open');
  conn.emit('data',{type:'hello',host:true});
  conn.emit('data',{type:'host-stage',stage:1});
});
await tv.waitForTimeout(600);
log('tv after conn stage/overlay',await tv.evaluate(()=>[window.__gamox.streamStage,document.getElementById('streamOverlay').classList.contains('open'),window.__conn1.sent]));
log('overlay style',await tv.evaluate(()=>{const e=document.getElementById('streamOverlay');const r=e.getBoundingClientRect();return [getComputedStyle(e).display,r.width,r.height,document.fullscreenElement?.id]}));
await tv.screenshot({path:out+'/tv-loading.png'});
await tv.evaluate(()=>{
  const c=document.createElement('canvas');c.width=960;c.height=540;const x=c.getContext('2d');let n=0;
  setInterval(()=>{x.fillStyle='#0a1430';x.fillRect(0,0,960,540);x.fillStyle='#21affb';
    x.fillRect((n*19)%860,230,100,80);x.fillStyle='#fff';x.font='44px sans-serif';x.fillText('SPEED GAMOX '+n,60,110);n++},33);
  const call=new window.MockCall(c.captureStream(30)); window.__tvPeer.emit('call',call); call.emit('stream',call.stream);
});
await tv.waitForFunction(()=>document.getElementById('streamVideo').videoWidth>100&&document.getElementById('streamVideo').readyState>=2,null,{timeout:15000});
const v1=await tv.evaluate(()=>({t:document.getElementById('streamVideo').currentTime,q:document.getElementById('streamVideo').getVideoPlaybackQuality().totalVideoFrames,stage:window.__gamox.streamStage}));
await tv.waitForTimeout(10000);
const v2=await tv.evaluate(()=>({t:document.getElementById('streamVideo').currentTime,q:document.getElementById('streamVideo').getVideoPlaybackQuality().totalVideoFrames,stats:window.__gamox.streamStats}));
log('tv video decode 10s',JSON.stringify(v1),'->',JSON.stringify(v2));
await tv.screenshot({path:out+'/tv-stream.png',timeout:30000}).catch(()=>{});
// rescan replacement: new conn wins, old close must not disconnect
await tv.evaluate(()=>{ const conn=new window.MockConn();conn.open=true;window.__conn2=conn;
  window.__tvPeer.emit('connection',conn);conn.emit('open'); window.__conn1.emit('close'); });
await tv.waitForTimeout(500);
log('after rescan connected/stage',await tv.evaluate(()=>[window.__gamox.connected,window.__gamox.streamStage]));
// signalling drop -> reconnect()
await tv.evaluate(()=>window.__tvPeer.emit('disconnected'));
log('peer reconnect called',await tv.evaluate(()=>window.__tvPeer.reconnected));
if(!process.env.SKIP_PHONE){
// ---- Phone side (real game load + capture, mocked transport) ----
const ph=await page(844,390,true);
await ph.addInitScript(()=>{Object.defineProperty(document,'hidden',{get:()=>false})});
await ph.goto(base+'/apps/controller/?peer=mock-tv&g=lightning&host=1');
await ph.waitForTimeout(1500);
log('phone title',await ph.title(),'stage',await ph.evaluate(()=>window.__gamoxCtrl.hostStage));
await ph.screenshot({path:out+'/phone-loading.png'});
await ph.waitForFunction(()=>window.__gamoxCtrl?.connected,null,{timeout:20000});
log('phone connected stage',await ph.evaluate(()=>[window.__gamoxCtrl.transport,window.__gamoxCtrl.hostStage]));
await ph.waitForFunction(()=>window.__gamoxCtrl.hostReady&&window.__gamoxCtrl.captureSize,null,{timeout:300000});
log('phone game ready capture',await ph.evaluate(()=>[window.__gamoxCtrl.captureSize,window.__gamoxCtrl.hostStage,
  window.__mockPeers.at(-1).calls.length, window.__gamoxCtrl.stream?.getVideoTracks()[0]?.readyState]));
await ph.screenshot({path:out+'/phone-loading2.png',timeout:30000}).catch(()=>{});
// TV ack -> stage 3, overlay hides; then 30s drive input
await ph.evaluate(()=>{ window.__mockPeers.at(-1).conns.forEach(c=>c.emit('data',{type:'stream-received'})); });
await ph.waitForTimeout(1000);
log('phone after ack stage/overlayHidden',await ph.evaluate(()=>[window.__gamoxCtrl.hostStage,document.getElementById('hostLoading').hidden]));
for(let i=0;i<6;i++){ await ph.evaluate(v=>window.__setInput(v,1,0),i%2?-0.4:0.4); await ph.waitForTimeout(5000); }
log('phone after 30s drive',await ph.evaluate(()=>[window.__gamoxCtrl.hostStage,window.__gamoxCtrl.stream?.getVideoTracks()[0]?.readyState,window.__gamoxCtrl.state]));
await ph.screenshot({path:out+'/phone-smooth-mock-controller.png',timeout:30000}).catch(()=>{});
}
// ---- Play regression ----
const tv2=await page(1280,720); await tv2.goto(base+'/apps/tv/?peer=1'); await tv2.waitForTimeout(1000);
await tv2.click('#playBtn'); await tv2.waitForURL(/apps\/lightning\//,{timeout:10000});
log('Play opens LIGHTNING lobby (must be true):',tv2.url().includes('/apps/lightning/'));
log('errors',JSON.stringify(errors.slice(0,8)));
await browser.close();
