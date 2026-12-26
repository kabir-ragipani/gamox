// Prove captureStream -> WebRTC -> <video> frames pipeline (sandbox ICE
// between pages is unproven; PeerJS transport proven on Kabir's real devices).
import { chromium } from 'playwright-core';
const exe=process.env.CHROME||'/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const base=process.env.BASE||'http://127.0.0.1:8093';
const b=await chromium.launch({executablePath:exe,args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required','--disable-features=WebRTC-HideLocalIpsWithMdns']});
const p=await (await b.newContext({viewport:{width:1280,height:720}})).newPage();
p.on('pageerror',e=>console.log('err',e.message));
await p.goto(base+'/apps/controller/');
const r=await p.evaluate(async()=>{
  const c=document.createElement('canvas'); c.width=1280; c.height=720;
  const x=c.getContext('2d'); let n=0;
  const draw=()=>{x.fillStyle='#123';x.fillRect(0,0,1280,720);x.fillStyle='#0f0';
    x.fillRect((n*13)%1200,300,80,80);x.font='60px sans-serif';x.fillText('frame '+n,80,120);n++;requestAnimationFrame(draw)};
  draw();
  const stream=c.captureStream(30);
  const a=new RTCPeerConnection({iceServers:[]}), d=new RTCPeerConnection({iceServers:[]});
  a.onicecandidate=e=>e.candidate&&d.addIceCandidate(e.candidate);
  d.onicecandidate=e=>e.candidate&&a.addIceCandidate(e.candidate);
  const v=document.createElement('video'); v.autoplay=true; v.muted=true; v.playsInline=true;
  document.body.appendChild(v);
  const got=new Promise(res=>{d.ontrack=e=>{v.srcObject=e.streams[0];res(true)}});
  stream.getTracks().forEach(t=>a.addTrack(t,stream));
  await a.setLocalDescription(await a.createOffer());
  await d.setRemoteDescription(a.localDescription);
  await d.setLocalDescription(await d.createAnswer());
  await a.setRemoteDescription(d.localDescription);
  await got; await v.play().catch(()=>{});
  const t0=v.currentTime;
  await new Promise(r=>setTimeout(r,3000));
  const stats=await d.getStats(); let frames=0,bytes=0;
  stats.forEach(s=>{if(s.type==='inbound-rtp'&&s.kind==='video'){frames=s.framesDecoded||0;bytes=s.bytesReceived||0}});
  return {w:v.videoWidth,h:v.videoHeight,t0,t1:v.currentTime,framesDecoded:frames,bytes,
    aState:a.connectionState,dState:d.connectionState};
});
console.log('loopback',JSON.stringify(r));
await b.close();
