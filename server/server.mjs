// GAMOX local server: static hub/games + signalling + WS fallback relay.
// No accounts, no DB. Rooms in memory; pairing token 5 min, refreshed while
// a session is live so the same phone can reconnect. Binds LAN for TV+phone.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto'; import os from 'node:os';
import { WebSocketServer } from 'ws';
import { fileURLToPath } from 'node:url';
const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
// Serve the Vite build when present (npm run build), else repo root (dev).
const distRoot = path.join(repoRoot, 'dist');
const root = fs.existsSync(path.join(distRoot, 'apps/tv/index.html')) ? distRoot : repoRoot;
const PORT = process.env.PORT || 8080;
const MIME = {'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript',
 '.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.json':'application/json',
 '.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.mp3':'audio/mpeg',
 '.woff2':'font/woff2','.bin':'application/octet-stream','.car':'application/octet-stream',
 '.txt':'text/plain; charset=utf-8','.md':'text/plain; charset=utf-8'};
const server = http.createServer((req,res)=>{
  let p = decodeURIComponent(new URL(req.url,'http://x').pathname);
  if (p==='/api/health') { res.writeHead(200,{'Content-Type':'application/json'});
    return res.end(JSON.stringify({ok:true,app:'gamox',rooms:rooms.size})); }
  if (p==='/') { res.writeHead(302,{Location:'/apps/tv/'}); return res.end(); }
  if (p==='/controller'||p==='/controller/') { res.writeHead(302,{Location:'/apps/controller/'+(req.url.includes('?')?req.url.slice(req.url.indexOf('?')):'')}); return res.end(); }
  if (p==='/tv'||p==='/tv/') { res.writeHead(302,{Location:'/apps/tv/'}); return res.end(); }
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(root,p);
  if (!file.startsWith(root) || p.includes('/node_modules/') || p.startsWith('/.git') ||
      !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); return res.end('not found'); }
  const size = fs.statSync(file).size;
  const type = MIME[path.extname(file)] || 'application/octet-stream';
  const cache = p.startsWith('/games/') ? 'public, max-age=86400' : 'no-cache';
  const range = req.headers.range && /^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
  if (range) {
    const start = +range[1], end = range[2] ? Math.min(+range[2], size-1) : size-1;
    res.writeHead(206,{'Content-Type':type,'Content-Range':`bytes ${start}-${end}/${size}`,
      'Accept-Ranges':'bytes','Content-Length':end-start+1,'Cache-Control':cache});
    return fs.createReadStream(file,{start,end}).pipe(res);
  }
  res.writeHead(200,{'Content-Type':type,'Content-Length':size,'Accept-Ranges':'bytes','Cache-Control':cache});
  fs.createReadStream(file).pipe(res);
});
const rooms = new Map(); // code -> {tokenHash, tv, phone, expires, game, codeAttempts}
const hash = s => crypto.createHash('sha256').update(s).digest('hex');
const code4 = () => Array.from({length:4},()=>'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[crypto.randomInt(31)]).join('');
const wss = new WebSocketServer({server, path:'/signal'});
function join(ws, code, r) {
  r.phone = ws; ws.room = code; ws.role = 'phone';
  r.expires = Date.now() + 30*60e3; // live session: reconnect window
  ws.send(JSON.stringify({type:'joined',code,game:r.game}));
  r.tv?.readyState===1 && r.tv.send(JSON.stringify({type:'phone-joined'}));
}
wss.on('connection', ws=>{
  ws.on('message', raw=>{
    let m; try{ m=JSON.parse(raw); }catch{ return; }
    if (m.type==='create-room') {
      let code; do{ code=code4(); }while(rooms.has(code));
      const token = crypto.randomBytes(16).toString('hex');
      rooms.set(code,{tokenHash:hash(token),tv:ws,phone:null,expires:Date.now()+5*60e3,game:m.game||'lightning',codeAttempts:0});
      ws.room=code; ws.role='tv';
      ws.send(JSON.stringify({type:'room-created',code,token,game:m.game||'lightning',expiresIn:300}));
    } else if (m.type==='join-room') {
      const r=rooms.get(m.code);
      if (!r || Date.now()>r.expires || hash(m.token||'')!==r.tokenHash)
        return ws.send(JSON.stringify({type:'join-error',error:'invalid-or-expired'}));
      if (r.phone && r.phone.readyState===1 && r.phone!==ws)
        return ws.send(JSON.stringify({type:'join-error',error:'already-connected'}));
      join(ws,m.code,r);
    } else if (m.type==='join-by-code') {
      // Manual fallback: 4-char code shown on TV, LAN only, 5-min room,
      // max 5 attempts, only while no phone is connected.
      const code=(m.code||'').toUpperCase(); const r=rooms.get(code);
      if (!r || Date.now()>r.expires) return ws.send(JSON.stringify({type:'join-error',error:'invalid-or-expired'}));
      if (++r.codeAttempts>5) return ws.send(JSON.stringify({type:'join-error',error:'too-many-attempts'}));
      if (r.phone && r.phone.readyState===1) return ws.send(JSON.stringify({type:'join-error',error:'already-connected'}));
      join(ws,code,r);
    } else if (m.type==='echo') { ws.send(JSON.stringify({type:'echo',t:m.t}));
    } else if (['sdp','ice','ws-input','ws-event','ping-relay','pong-relay','stats','host-stage','gamox-msg','stream-heartbeat'].includes(m.type)) {
      const r=rooms.get(ws.room); if(!r) return;
      const peer = ws.role==='tv'? r.phone : r.tv;
      peer?.readyState===1 && peer.send(JSON.stringify(m));
    }
  });
  ws.on('close',()=>{
    const r=rooms.get(ws.room); if(!r) return;
    const peer = ws.role==='tv'? r.phone : r.tv;
    peer?.readyState===1 && peer.send(JSON.stringify({type:'peer-disconnected',role:ws.role}));
    if (ws.role==='phone' && r.phone===ws) r.phone=null;
    if (ws.role==='tv') rooms.delete(ws.room);
  });
});
setInterval(()=>{ for(const [c,r] of rooms) if(Date.now()>r.expires && !r.phone) rooms.delete(c); },30e3);
server.listen(PORT,'0.0.0.0', ()=>{
  const lan = Object.values(os.networkInterfaces()).flat()
    .find(i=>i && i.family==='IPv4' && !i.internal)?.address;
  console.log(`GAMOX TV hub:  http://localhost:${PORT}/apps/tv/`);
  if (lan) console.log(`On your TV (same Wi-Fi) open:  http://${lan}:${PORT}/apps/tv/`);
  console.log('Then press Play LIGHTNING and scan the QR with your phone.');
});
