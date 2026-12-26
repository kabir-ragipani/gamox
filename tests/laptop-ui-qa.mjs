import { chromium } from 'playwright-core';
import fs from 'node:fs';

const out = process.env.OUT || '/home/hatch/workspace/your_files/gamox-laptop-ui-shots';
const assertMode = process.env.ASSERT === '1';
fs.mkdirSync(out, { recursive: true });
// Laptop sizes are panel sizes; subtract ~110px browser chrome (tabs+address+bookmarks).
const laptops = [[1024,600],[1280,720],[1366,768],[1440,900],[1536,864],[1600,900]];
const tvs = [[1920,1080],[3840,2160]];
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
  args: ['--no-sandbox'],
});
let failures = [];
for (const [w, h] of [...laptops, ...tvs]) {
  const isTv = w >= 1920;
  const vh = isTv ? h : h - 110;
  const ctx = await browser.newContext({ viewport: { width: w, height: vh } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('http://localhost:8091/apps/tv/');
  await page.waitForTimeout(1000);
  const m = await page.evaluate(() => {
    const r = (s) => { const e = document.querySelector(s); const x = e.getBoundingClientRect();
      return { x: Math.round(x.x), y: Math.round(x.y), w: Math.round(x.width), h: Math.round(x.height),
        bottom: Math.round(x.bottom), right: Math.round(x.right) }; };
    return { overflow: document.documentElement.scrollWidth - innerWidth, topbar: r('.topbar'),
      kicker: r('.hero-kicker'), title: r('.hero-title'), nav: r('.nav'), meta: r('.top-meta'),
      clock: r('.clock'), hero: r('.hero'), card: r('.card'), rowHead: r('.row-head'),
      pointerFine: matchMedia('(pointer:fine)').matches, hover: matchMedia('(hover:hover)').matches };
  });
  console.log(`${isTv ? 'TV' : 'LAPTOP'} ${w}x${h} viewport ${w}x${vh}`, JSON.stringify(m), errors.length ? 'ERRORS ' + errors : '');
  await page.screenshot({ path: `${out}/${isTv ? 'tv' : 'laptop'}-${w}x${h}.png` });
  if (assertMode && !isTv) {
    if (m.overflow > 0) failures.push(`${w}: overflow ${m.overflow}`);
    if (m.kicker.y < m.topbar.bottom + 4) failures.push(`${w}: kicker overlaps topbar ${m.kicker.y} < ${m.topbar.bottom}`);
    if (m.meta.right > w) failures.push(`${w}: top-meta cut ${m.meta.right} > ${w}`);
    if (m.clock.w === 0) failures.push(`${w}: clock hidden`);
    if (m.card.bottom > vh) failures.push(`${w}: first card cut bottom ${m.card.bottom} > ${vh}`);
    if (m.title.h > 110) failures.push(`${w}: title too tall ${m.title.h}`);
    if (errors.length) failures.push(`${w}: page errors ${errors}`);
  }
  await ctx.close();
}
await browser.close();
if (assertMode) {
  console.log(failures.length ? 'LAPTOP UI QA: FAIL\n' + failures.join('\n') : 'LAPTOP UI QA: PASS');
  process.exit(failures.length ? 1 : 0);
}
