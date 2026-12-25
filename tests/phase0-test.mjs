// Phase 0 automated evidence: TV page + phone page, real pairing + input.
// Localhost only — NOT Bravia/Wi-Fi proof.
import { chromium } from 'playwright-core'; import fs from 'node:fs';
const exe = process.env.CHROME || '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const base = process.env.BASE || 'http://localhost:8080';
fs.mkdirSync('tests/shots',{recursive:true});
const browser = await chromium.launch({executablePath:exe,args:['--no-sandbox']});
const tvCtx = await browser.newContext({viewport:{width:1280,height:720}});
const phCtx = await browser.newContext({viewport:{width:844,height:390},isMobile:true,hasTouch:true});
const tv = await tvCtx.newPage(), ph = await phCtx.newPage();
const errors=[]; tv.on('pageerror',e=>errors.push('tv:'+e)); ph.on('pageerror',e=>errors.push('phone:'+e));
await tv.goto(base+'/tv/');
await tv.waitForFunction(()=>window.__gamox?.url,{timeout:10000});
const url = await tv.evaluate(()=>window.__gamox.url);
console.log('pairing URL:',url);
await tv.screenshot({path:'tests/shots/tv-pairing.png'});
const t0=Date.now();
await ph.goto(url);
await ph.waitForFunction(()=>window.__gamoxCtrl?.connected,{timeout:15000});
console.log('scan-to-connected ms:',Date.now()-t0,'transport:',await ph.evaluate(()=>window.__gamoxCtrl.transport));
await ph.screenshot({path:'tests/shots/phone-controller.png'});
// drive: steer+throttle, then brake, button events
await ph.evaluate(()=>{window.__setInput(-0.6,0.85,0);window.__press('handbrake');});
await tv.waitForTimeout(600);
let st=await tv.evaluate(()=>window.__gamox);
console.log('TV state after drive:',JSON.stringify(st.state),'packets',st.packets,'events',JSON.stringify(st.events));
await ph.evaluate(()=>window.__setInput(0.4,0,0.9));
await tv.waitForTimeout(400);
st=await tv.evaluate(()=>window.__gamox);
console.log('TV state after brake:',JSON.stringify(st.state));
await tv.screenshot({path:'tests/shots/tv-receiving.png'});
const lat=await ph.evaluate(()=>window.__gamoxCtrl.latencies);
if(lat.length){const a=[...lat].sort((x,y)=>x-y);
  console.log(`latency RTT localhost n=${a.length} p50=${a[Math.floor(a.length/2)].toFixed(2)}ms p95=${a[Math.floor(a.length*.95)].toFixed(2)}ms max=${a[a.length-1].toFixed(2)}ms`);}
// failsafe: kill phone page, inputs must zero + auto-pause
await ph.close();
await tv.waitForTimeout(3600);
st=await tv.evaluate(()=>window.__gamox);
console.log('after disconnect: state',JSON.stringify(st.state),'zeroed',st.failsafeZeroed,'autoPaused',st.autoPaused);
console.log('page errors:',errors.length?errors:'none');
const pass = st.packets>5 && st.events.length>=2 && st.failsafeZeroed>=1 && st.autoPaused>=1 && !errors.length;
console.log(pass?'PHASE0 PROTOTYPE TEST: PASS':'PHASE0 PROTOTYPE TEST: FAIL');
await browser.close(); process.exit(pass?0:1);
