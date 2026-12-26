// Claude Phase 3 proof: fixed 854x480 host iframe + live scale, codec
// prefs (H264 42e01f first) on raw PC, jitterBufferTarget=0, TV version.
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
const out='/home/hatch/workspace/your_files/gamox-phase3-shots'; fs.mkdirSync(out,{recursive:true});
const b=await chromium.launch({executablePath:exe,args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
const errors=[];
// Phone controller in host mode, landscape phone viewport
const ctx=await b.newContext({viewport:{width:915,height:412}});
const p=await ctx.newPage(); p.on('pageerror',e=>errors.push(e.message));
await p.goto(base+'/apps/controller/?host=1&peer=qa-peer&room=qa&token=qa');
await p.waitForTimeout(1200);
const frame=await p.evaluate(()=>{
  const f=document.getElementById('hostFrame');
  window.__phase3.fitHostFrame();
  const r=f.getBoundingClientRect(), cs=getComputedStyle(f);
  return {w:f.offsetWidth,h:f.offsetHeight,display:cs.display,
    rectW:Math.round(r.width),rectH:Math.round(r.height),
    scale:window.__phase3 ? undefined : null,
    transform:f.style.transform, startLevel:window.__phase3.startLevel()};
});
await p.screenshot({path:out+'/phone-host-controller.png'});
// Raw PC codec prefs + jitter via loopback pair in page
const rtc=await p.evaluate(async()=>{
  const caps=RTCRtpReceiver.getCapabilities?.('video')?.codecs||[];
  const cv=document.createElement('canvas');cv.width=854;cv.height=480;
  const c=cv.getContext('2d');let n=0;
  const draw=()=>{c.fillStyle=n++%2?'#123':'#321';c.fillRect(0,0,854,480);
    c.fillStyle='#fff';c.font='bold 48px system-ui';c.fillText('PHASE3 '+n,200,240);};
  draw(); const iv=setInterval(draw,100);
  const stream=cv.captureStream(30);
  const pc1=new RTCPeerConnection(), pc2=new RTCPeerConnection();
  pc1.onicecandidate=e=>e.candidate&&pc2.addIceCandidate(e.candidate).catch(()=>{});
  pc2.onicecandidate=e=>e.candidate&&pc1.addIceCandidate(e.candidate).catch(()=>{});
  let jitterSet=null, videoEl=null;
  pc2.ontrack=e=>{ try{e.receiver.jitterBufferTarget=0;}catch{}
    jitterSet=e.receiver.jitterBufferTarget;
    videoEl=document.createElement('video');videoEl.muted=true;videoEl.playsInline=true;
    videoEl.style.cssText='position:fixed;inset:0;width:100vw;height:100vh;object-fit:cover;z-index:9999;background:#000';
    videoEl.srcObject=e.streams[0];document.body.appendChild(videoEl);videoEl.play().catch(()=>{}); };
  const tr=pc1.addTransceiver(stream.getVideoTracks()[0],{streams:[stream],direction:'sendonly'});
  const applied=window.__phase3.applyCodecPrefs(pc1);
  const prefs=(tr.getCodecPreferences?.()||[]).map(x=>x.mimeType+(x.sdpFmtpLine?' '+x.sdpFmtpLine:''));
  await pc1.setLocalDescription(await pc1.createOffer());
  await pc2.setRemoteDescription(pc1.localDescription);
  await pc2.setLocalDescription(await pc2.createAnswer());
  await pc1.setRemoteDescription(pc2.localDescription);
  await new Promise(r=>setTimeout(r,4000));
  clearInterval(iv);
  const q=videoEl?.getVideoPlaybackQuality?.()||{};
  let sd=0,mean=0;
  if(videoEl){const sc=document.createElement('canvas');sc.width=64;sc.height=36;
    const sx=sc.getContext('2d',{willReadFrequently:true});sx.drawImage(videoEl,0,0,64,36);
    const d=sx.getImageData(0,0,64,36).data;let sum=0,sum2=0;
    for(let i=0;i<d.length;i+=4){const v=(d[i]+d[i+1]+d[i+2])/3;sum+=v;sum2+=v*v;}
    mean=sum/(64*36);sd=Math.sqrt(sum2/(64*36)-mean*mean);}
  const sdp=pc1.localDescription?.sdp||'';
  const mv=(sdp.match(/m=video.*/)||[''])[0];
  const firstPt=mv.split(' ')[3];
  const firstCodec=(sdp.match(new RegExp('a=rtpmap:'+firstPt+' ([^/]+)'))||[])[1];
  const firstFmtp=(sdp.match(new RegExp('a=fmtp:'+firstPt+' ([^\\r\\n]+)'))||[])[1]||'';
  return {caps:caps.map(x=>x.mimeType),applied,prefs:prefs.slice(0,4),firstCodec,firstFmtp,jitterSet,
    pc1:pc1.connectionState,pc2:pc2.connectionState,
    vw:videoEl?.videoWidth,vh:videoEl?.videoHeight,frames:q.totalVideoFrames||0,
    mean:+mean.toFixed(1),sd:+sd.toFixed(1)};
});
await p.screenshot({path:out+'/loopback-stream.png'});
// TV home version + Play button present (regression)
const tv=await ctx.newPage(); tv.on('pageerror',e=>errors.push(e.message));
await tv.setViewportSize({width:1280,height:720});
await tv.goto(base+'/apps/tv/'); await tv.waitForTimeout(1200);
const home=await tv.evaluate(()=>({version:window.__gamox?.version,
  play:!!document.getElementById('playBtn'),
  smooth:document.body.innerText.includes('Smooth')}));
await tv.screenshot({path:out+'/tv-home.png'});
console.log('PHASE3-QA',JSON.stringify({frame,rtc,home,errors}));
const pass=frame.w===854&&frame.h===480&&frame.display==='block'&&frame.startLevel===1
  &&rtc.applied&&rtc.firstCodec==='H264'&&/42e01f/i.test(rtc.firstFmtp)&&rtc.jitterSet===0
  &&home.version==='2026-12-26.14'&&home.play&&errors.length===0;
console.log(pass?'PHASE3 QA PASS':'PHASE3 QA FAIL');
await b.close(); server.close(); process.exit(pass?0:1);
