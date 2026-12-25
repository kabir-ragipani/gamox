// GAMOX Phase 0 local server: static + signalling + WS fallback relay.
// No accounts, no DB, LAN/localhost only. Rooms in memory, token expiry 5 min.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto'; import { WebSocketServer } from 'ws';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = process.env.PORT || 8080;
const MIME = {'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.json':'application/json','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp'};
const server = http.createServer((req,res)=>{
  let p = decodeURIComponent(new URL(req.url,'http://x').pathname);
  if (p==='/') p='/apps/tv/index.html';
  if (p==='/controller/'||p==='/controller') p='/apps/controller/index.html';
  if (p==='/tv/'||p==='/tv') p='/apps/tv/index.html';
  const file = path.join(root,p);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200,{'Content-Type':MIME[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
  fs.createReadStream(file).pipe(res);
});
const rooms = new Map(); // code -> {tokenHash, tv, phone, expires, game}
const hash = s => crypto.createHash('sha256').update(s).digest('hex');
const code4 = () => Array.from({length:4},()=>'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[crypto.randomInt(31)]).join('');
const wss = new WebSocketServer({server, path:'/signal'});
wss.on('connection', ws=>{
  ws.on('message', raw=>{
    let m; try{ m=JSON.parse(raw); }catch{ return; }
    if (m.type==='create-room') {
      let code; do{ code=code4(); }while(rooms.has(code));
      const token = crypto.randomBytes(16).toString('hex');
      rooms.set(code,{tokenHash:hash(token),tv:ws,phone:null,expires:Date.now()+5*60e3,game:m.game||'strada'});
      ws.room=code; ws.role='tv';
      ws.send(JSON.stringify({type:'room-created',code,token,game:m.game||'strada',expiresIn:300}));
    } else if (m.type==='join-room') {
      const r=rooms.get(m.code);
      if (!r || Date.now()>r.expires || hash(m.token||'')!==r.tokenHash)
        return ws.send(JSON.stringify({type:'join-error',error:'invalid-or-expired'}));
      if (r.phone && r.phone.readyState===1 && !m.reconnect)
        return ws.send(JSON.stringify({type:'join-error',error:'already-connected'}));
      r.phone=ws; ws.room=m.code; ws.role='phone';
      ws.send(JSON.stringify({type:'joined',code:m.code,game:r.game}));
      r.tv?.send(JSON.stringify({type:'phone-joined'}));
    } else if (m.type==='echo') { ws.send(JSON.stringify({type:'echo',t:m.t}));
    } else if (['sdp','ice','ws-input','ws-event','ping-relay','pong-relay'].includes(m.type)) {
      const r=rooms.get(ws.room); if(!r) return;
      const peer = ws.role==='tv'? r.phone : r.tv;
      peer?.readyState===1 && peer.send(JSON.stringify(m));
    }
  });
  ws.on('close',()=>{
    const r=rooms.get(ws.room); if(!r) return;
    const peer = ws.role==='tv'? r.phone : r.tv;
    peer?.readyState===1 && peer.send(JSON.stringify({type:'peer-disconnected',role:ws.role}));
    if (ws.role==='phone') r.phone=null;
  });
});
setInterval(()=>{ for(const [c,r] of rooms) if(Date.now()>r.expires && !r.phone) rooms.delete(c); },30e3);
server.listen(PORT, ()=> console.log(`GAMOX Phase0 http://localhost:${PORT}/  TV=/tv/ controller=/controller/`));
