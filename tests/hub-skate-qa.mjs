import { chromium } from 'playwright-core';
import fs from 'node:fs';
const exe='/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const base='http://127.0.0.1:8095';
const out='/home/hatch/workspace/your_files/skate-gamox-shots';
fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:exe,args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader']});
const errors=[],results={};
const check=(n,ok,x='')=>{results[n]=!!ok;console.log(ok?'PASS':'FAIL',n,x)};
function watch(p,t){p.on('pageerror',e=>errors.push(t+':'+e));p.on('console',m=>{if(m.type()==='error')errors.push(t+'-console:'+m.text())})}

// TV 1920
const tv=await (await browser.newContext({viewport:{width:1920,height:1080}})).newPage(); watch(tv,'tv');
const stakeReqs=[]; tv.on('request',r=>{if(r.url().includes('stake-gamox'))stakeReqs.push(r.url())});
await tv.goto(base+'/apps/tv/'); await tv.waitForTimeout(2200);
await tv.screenshot({path:out+'/20-gamox-hub-skate-card.png'});
const skateCards=await tv.locator('[data-game="skate-gamox"]').count();
check('skate-cards-3-rows',skateCards===3,'count='+skateCards);
check('version-21',(await tv.evaluate(()=>document.body.innerText)).includes('2027-01-01.21'));
check('no-skate-game-download',stakeReqs.every(u=>u.endsWith('.png')),'reqs='+JSON.stringify(stakeReqs));
const card=tv.locator('#continueRow [data-game="skate-gamox"]');
await card.scrollIntoViewIfNeeded(); await tv.waitForTimeout(700);
await tv.screenshot({path:out+'/21-gamox-hub-continue-row.png'});
const artOk=await card.locator('img').evaluate(i=>(i.complete&&i.naturalWidth>0)||i.style.display==='none');
check('skate-logo-art-loaded',artOk);

// keyboard nav: hero -> down -> right should land on skate (or search arrows)
await tv.goto(base+'/apps/tv/'); await tv.waitForTimeout(1200);
await tv.keyboard.press('ArrowDown'); await tv.waitForTimeout(500);
let focused=await tv.evaluate(()=>document.querySelector('.focused')?.dataset?.game||document.querySelector('.focused')?.id||'');
console.log('after Down focus:',focused);
for(let i=0;i<6 && focused!=='skate-gamox';i++){await tv.keyboard.press('ArrowRight');await tv.waitForTimeout(400);focused=await tv.evaluate(()=>document.querySelector('.focused')?.dataset?.game||document.querySelector('.focused')?.id||'');console.log('after Right focus:',focused)}
check('keyboard-nav-to-skate',focused==='skate-gamox');
await tv.screenshot({path:out+'/22-gamox-hub-skate-focused.png'});

// Enter -> navigates to external skate site (intercept)
let navUrl='';
await tv.route('https://kabir-ragipani.github.io/stake-gamox/**',async r=>{navUrl=r.request().url();await r.fulfill({status:200,contentType:'text/html',body:'<title>Skate GAMOX</title>skate'})});
await tv.keyboard.press('Enter'); await tv.waitForTimeout(1200);
check('play-navigates-to-skate-site',navUrl.startsWith('https://kabir-ragipani.github.io/stake-gamox/'),navUrl);
await tv.unrouteAll({behavior:'ignoreErrors'}).catch(()=>{});

// laptop 1366
const lap=await (await browser.newContext({viewport:{width:1366,height:768}})).newPage(); watch(lap,'lap');
await lap.goto(base+'/apps/tv/'); await lap.waitForTimeout(1800);
await lap.locator('#gamesRow [data-game="skate-gamox"]').scrollIntoViewIfNeeded(); await lap.waitForTimeout(700);
await lap.screenshot({path:out+'/23-gamox-hub-laptop.png'});
check('laptop-skate-card-visible',await lap.locator('#gamesRow [data-game="skate-gamox"]').isVisible());

// LIGHTNING regression: Play LIGHTNING -> lobby
await lap.goto(base+'/apps/tv/'); await lap.waitForTimeout(1200);
await lap.locator('#playBtn').click(); await lap.waitForTimeout(2500);
check('lightning-lobby-launches',lap.url().includes('/apps/lightning/'),lap.url());
const lobbyText=await lap.evaluate(()=>document.body.innerText);
check('lightning-lobby-content',/LIGHTNING/i.test(lobbyText));
await lap.screenshot({path:out+'/24-lightning-lobby-regression.png'});

const realErrors=errors.filter(e=>!e.includes('ERR_TUNNEL')); check('zero-console-errors',realErrors.length===0,realErrors.join(' | ')+' (sandbox tunnel noise excluded: '+errors.length+')');
console.log(JSON.stringify(results));
await browser.close();
process.exit(Object.values(results).every(Boolean)?0:1);
