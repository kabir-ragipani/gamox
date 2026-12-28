// Hotspot QA: PeerJS cloud unreachable in sandbox = ICE/signalling failure,
// exactly Kabir's friend condition. Local MQTT broker stands in for the
// public WSS brokers; relay must connect, open game, deliver input.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { WebSocketServer } from 'ws';
import { chromium } from 'playwright-core';

const ROOT = path.resolve('dist');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  fs.readFile(f, (e, d) => {
    if (e) { res.writeHead(404); return res.end('nf'); }
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
    res.end(d);
  });
});
await new Promise((r) => server.listen(0, r));
const port = server.address().port;

// minimal MQTT broker: CONNACK, SUBACK, forward PUBLISH by topic, PINGRESP
const subs = new Map();
const wss = new WebSocketServer({ port: 0 });
await new Promise((r) => wss.on('listening', r));
const brokerPort = wss.address().port;
let relayMsgs = 0;
wss.on('connection', (ws) => {
  let buf = Buffer.alloc(0);
  ws.on('message', (data) => {
    buf = Buffer.concat([buf, data]);
    for (;;) {
      if (buf.length < 2) break;
      let mult = 1, len = 0, i = 1, ok = true;
      for (;;) { if (i >= buf.length) { ok = false; break; } const b = buf[i++]; len += (b & 127) * mult; if (!(b & 128)) break; mult *= 128; }
      if (!ok || i + len > buf.length) break;
      const type = buf[0] >> 4, qos = (buf[0] >> 1) & 3, body = buf.subarray(i, i + len);
      buf = buf.subarray(i + len);
      if (type === 1) ws.send(Buffer.from([0x20, 2, 0, 0]));
      else if (type === 8) {
        const tl = (body[2] << 8) | body[3];
        const topic = body.subarray(4, 4 + tl).toString();
        if (!subs.has(topic)) subs.set(topic, new Set());
        subs.get(topic).add(ws);
        ws.send(Buffer.from([0x90, 3, body[0], body[1], 1]));
      } else if (type === 3) {
        relayMsgs++;
        const tl = (body[0] << 8) | body[1];
        const topic = body.subarray(2, 2 + tl).toString();
        const start = 2 + tl + (qos ? 2 : 0);
        const payload = body.subarray(start);
        const tb = Buffer.from(topic);
        const out = Buffer.concat([Buffer.from([0x30, 2 + tb.length + payload.length]), Buffer.from([tb.length >> 8, tb.length & 255]), tb, payload]);
        for (const peer of subs.get(topic) || []) if (peer !== ws && peer.readyState === 1) peer.send(out);
        if (qos === 1) ws.send(Buffer.from([0x40, 2, body[2 + tl], body[3 + tl]]));
      } else if (type === 12) ws.send(Buffer.from([0xd0, 0]));
    }
  });
});

const exe = process.env.CHROME || '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const browser = await chromium.launch({ executablePath: fs.existsSync(exe) ? exe : undefined, args: ['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required'] }).catch(() => chromium.launch({ args: ['--no-sandbox'] }));
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const brokerUrl = `ws://127.0.0.1:${brokerPort}/mqtt`;
await ctx.addInitScript((b) => localStorage.setItem('gamox:relayBrokers', JSON.stringify([b])), brokerUrl);
const tv = await ctx.newPage();
const errors = [];
tv.on('pageerror', (e) => errors.push('tv:' + e.message));
await tv.goto(`http://127.0.0.1:${port}/apps/tv/?peer=1`, { waitUntil: 'domcontentloaded' });
await tv.waitForTimeout(1500);
await tv.evaluate(() => window.__gamoxHome.openPairing('tv'));
await tv.waitForTimeout(1000);
const peerId = await tv.evaluate(() => window.__gamox.peerId);
console.log('peerId', peerId);
const phone = await ctx.newPage();
phone.on('pageerror', (e) => errors.push('phone:' + e.message));
await phone.setViewportSize({ width: 844, height: 390 });
const t0 = Date.now();
await phone.goto(`http://127.0.0.1:${port}/apps/controller/?peer=${peerId}&g=lightning`, { waitUntil: 'domcontentloaded' });
// relay kicks in at ~6s; wait for TV connected via internet-relay + game open
let st = null;
for (let i = 0; i < 40; i++) {
  await tv.waitForTimeout(1000);
  st = await tv.evaluate(() => ({ connected: window.__gamox.connected, transport: window.__gamox.transport, gameOpen: window.__gamox.gameOpen, packets: window.__gamox.packets }));
  if (st.connected && st.gameOpen) break;
}
console.log('after', Date.now() - t0, 'ms', JSON.stringify(st));
await phone.evaluate(() => window.__setInput(0.5, 1, 0));
await phone.waitForTimeout(2500);
const st2 = await tv.evaluate(() => ({ packets: window.__gamox.packets, state: window.__gamox.state, transport: window.__gamox.transport }));
const phoneSt = await phone.evaluate(() => ({ connected: window.__gamoxCtrl.connected, transport: window.__gamoxCtrl.transport, sent: window.__gamoxCtrl.sent, lat: window.__gamoxCtrl.latencies.slice(-5), directRetries: window.__gamoxCtrl.directRetries || 0 }));
console.log('tv input', JSON.stringify(st2));
console.log('phone', JSON.stringify(phoneSt), 'relayMsgs', relayMsgs, 'errors', errors.slice(0, 5));
fs.mkdirSync(path.resolve('../your_files/gamox-hotspot-shots'), { recursive: true });
await tv.screenshot({ path: path.resolve('../your_files/gamox-hotspot-shots/tv-game-via-relay.png') });
await phone.screenshot({ path: path.resolve('../your_files/gamox-hotspot-shots/phone-connected-relay.png') });
const pass = st?.connected && st?.transport === 'internet-relay' && st?.gameOpen && st2.packets > 5 && st2.state?.throttle > 0.9 && phoneSt.connected;
console.log(pass ? 'HOTSPOT QA PASS' : 'HOTSPOT QA FAIL');
await browser.close(); server.close(); wss.close();
process.exit(pass ? 0 : 1);
