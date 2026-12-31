import { decodeState } from '../shared/protocol';
import { ICE_CONFIG } from '../shared/ice';
import { Relay, relayTopic } from '../shared/relay';
const $ = (id: string): any => document.getElementById(id);
const GAMOX_VERSION = '2027-01-01.21';
const I = {
  home: '<svg viewBox="0 0 24 24"><path d="M12 3l9 8h-3v9h-4v-6H10v6H6v-9H3z"/></svg>',
  games:
    '<svg viewBox="0 0 24 24"><path d="M7 8h10a5 5 0 0 1 5 5c0 2.8-2.2 5-5 5-1.4 0-2.7-.6-3.6-1.5H10.6C9.7 17.4 8.4 18 7 18a5 5 0 0 1-5-5c0-2.8 2.2-5 5-5zm0 3v2H5v2h2v2h2v-2h2v-2H9v-2H7zm10.5.5a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6zm2.5 3a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6z"/></svg>',
  clock:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><path d="M19.4 13a7.5 7.5 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-1.7-1L14.9 3h-4l-.4 2.6a7.6 7.6 0 0 0-1.7 1l-2.4-1-2 3.4L6.4 11a7.5 7.5 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 1.7 1l.4 2.6h4l.4-2.6a7.6 7.6 0 0 0 1.7-1l2.4 1 2-3.4zM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7z"/></svg>',
  wheel:
    '<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 3a7 7 0 0 1 6.3 4H14a3 3 0 0 0-4 0H5.7A7 7 0 0 1 12 5zM5 13h4.2a3 3 0 0 0 1.6 1.7L9.6 19A7 7 0 0 1 5 13zm9.2 6-1.2-4.3A3 3 0 0 0 14.6 13H19a7 7 0 0 1-4.8 6z"/></svg>',
  person:
    '<svg viewBox="0 0 24 24"><path d="M12 12a5 5 0 1 0-5-5 5 5 0 0 0 5 5zm0 2c-4.4 0-8 2.2-8 5v1h16v-1c0-2.8-3.6-5-8-5z"/></svg>',
  phone:
    '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><rect x="6.5" y="2" width="11" height="20" rx="2.5"/><path d="M10.5 18.5h3"/></svg>',
};
const GAMES = [
  {
    id: 'lightning',
    title: 'LIGHTNING',
    art: '../../assets/covers/lightning.webp',
    genre: 'Driving',
    players: '1 player',
    controller: 'Phone steering console',
    ready: true,
  },
  {
    // Separate repo/site (kabir-ragipani/stake-gamox); hub only launches it.
    id: 'skate-gamox',
    title: 'Skate GAMOX',
    art: 'https://kabir-ragipani.github.io/stake-gamox/assets/skate-gamox-logo-small.png',
    genre: 'Skate racing',
    players: '1 player',
    controller: 'Phone controller',
    ready: true,
    url: 'https://kabir-ragipani.github.io/stake-gamox/',
  },
  {
    id: 'snow-rush',
    title: 'Snow Rush',
    art: '../../assets/covers/snow-rush.webp',
    genre: 'Ski racing',
    players: '1 player',
    controller: 'Phone tilt controller',
  },
  {
    id: 'passo-drift',
    title: 'Passo Drift',
    art: '../../assets/covers/passo-drift.webp',
    genre: 'Drift racing',
    players: '1 player',
    controller: 'Phone steering console',
  },
  {
    id: 'fast-drive',
    title: 'Fast Drive',
    art: '../../assets/covers/fast-drive.webp',
    genre: 'Car racing',
    players: '1–2 players',
    controller: 'Phone touch controls',
  },
  {
    id: 'nova-bounce',
    title: 'Nova Bounce',
    art: '../../assets/covers/nova-bounce.webp',
    genre: 'Arcade',
    players: '1–2 players',
    controller: 'Phone touch controls',
  },
];
function tick() {
  const d = new Date();
  let h = d.getHours();
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  $('clock').textContent = `${h}:${String(d.getMinutes()).padStart(2, '0')} ${ap}`;
}
tick();
setInterval(tick, 15000);
function syncSettings(){try{$('setVersion').textContent=GAMOX_VERSION;const host=localStorage.getItem('gamox:mode')==='host';$('setMode').textContent=host?'Smooth (phone powers)':'TV renders';document.querySelectorAll('[data-setting="graphics"]').forEach((el:any)=>{const on=(el.dataset.value==='phone')===host;el.classList.toggle('is-selected',on);el.setAttribute('aria-pressed',String(on));});const diag=localStorage.getItem('gamox:diag')==='on';$('setDiag').textContent=diag?'On':'Off';$('diagSwitch')?.setAttribute('aria-checked',String(diag));$('settingsConnText').textContent=(window.__gamox?.connected)?'Connected':'Not connected';}catch{}}
let toastTimer: any;
function toast(m: any) {
  const t = $('toast');
  t.textContent = m;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 3400);
}
let focused: any = null;
function focusables() {
  const open = document.querySelector('.overlay.open');
  return [...(open ? open : document).querySelectorAll('.focusable')].filter(
    (el: any) => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden',
  );
}
function setFocus(el: any, scroll: any = true) {
  if (!el) return;
  focused?.classList.remove('focused');
  focused = el;
  el.classList.add('focused');
  try{el.focus({preventScroll:true});}catch{}
  requestAnimationFrame(() => {
    const g = $('focusAura'), r = el.getBoundingClientRect();
    if (g) g.style.transform = `translate(${r.left + r.width / 2}px,${r.top + r.height / 2}px)`;
  });
  if (scroll) el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
  sendFocus();
}
function move(dir: any) {
  const els = focusables();
  if (!focused || !els.includes(focused)) {
    setFocus(els[0]);
    return;
  }
  const r = focused.getBoundingClientRect(),
    cx = r.left + r.width / 2,
    cy = r.top + r.height / 2;
  let best: any = null,
    bs = 1e18;
  for (const el of els) {
    if (el === focused) continue;
    const q = el.getBoundingClientRect(),
      dx = q.left + q.width / 2 - cx,
      dy = q.top + q.height / 2 - cy;
    if (dir === 'left' && dx > -8) continue;
    if (dir === 'right' && dx < 8) continue;
    if (dir === 'up' && dy > -8) continue;
    if (dir === 'down' && dy < 8) continue;
    const p = dir === 'left' || dir === 'right' ? Math.abs(dx) : Math.abs(dy),
      c = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
    const s = p + c * 4.2;
    if (s < bs) {
      bs = s;
      best = el;
    }
  }
  if (best) setFocus(best);
}
document.addEventListener('keydown', (e: any) => {
  const k = e.key;
  if (k.startsWith('Arrow')) {
    e.preventDefault();
    move(k.slice(5).toLowerCase());
  } else if (k === 'Enter' || k === ' ') {
    if (focused) {
      e.preventDefault();
      activate(focused);
    }
  } else if (k === 'Escape' || k === 'Backspace') {
    e.preventDefault();
    closeOverlays();
  }
});
document.addEventListener('click', (e: any) => {
  const el = e.target.closest('.focusable');
  if (el) {
    setFocus(el, false);
    activate(el);
  }
});
function closeOverlays() {
  const was = document.querySelector('.overlay.open');
  document.querySelectorAll('.overlay.open').forEach((o) => o.classList.remove('open')); document.body.style.overflow='';
  if (was) setFocus($('playBtn'), false);
  else {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setFocus($('playBtn'), false);
  }
}
function openOverlay(id: any) {
  $(id).classList.add('open'); document.body.style.overflow='hidden';
  const f = $(id).querySelector('.focusable');
  if (f) setFocus(f, false);
}
function activate(el: any) {
  const a = el.dataset.action;
  if (a === 'connect-remote') openPairing('remote');
  else if (a === 'play-host') openPairing('host');
  else if (a === 'play-lightning' || (a === 'game' && el.dataset.game === 'lightning')) {
    if (S.connected && S.sessionMode === 'remote') openPairing('tv');
    else location.href = basePath + 'apps/lightning/';
  }
  else if (a === 'game' && el.dataset.game === 'skate-gamox') {
    // External game (separate repo): full navigation so its QR pairing,
    // fullscreen and phone controller work exactly as standalone.
    location.href = 'https://kabir-ragipani.github.io/stake-gamox/';
  }
  else if (a === 'game') {
    const g = GAMES.find((x) => x.id === el.dataset.game);
    toast(`${g?.title} is coming soon to GAMOX — LIGHTNING and Skate GAMOX are playable now.`);
  } else if (a === 'nav') {
    const t = el.dataset.target;
    if (t === 'settings') openOverlay('settingsOverlay');
    else document.querySelector(t)?.scrollIntoView({ behavior: 'smooth' });
  } else if (a === 'see-all') toast('More games are coming to GAMOX. LIGHTNING and Skate GAMOX are playable now.');
  else if (a === 'close-pair' || a === 'close-settings') closeOverlays();
  else if (a === 'set-mode' || a === 'set-mode-tv' || a === 'set-mode-host') { const m = a === 'set-mode-host' ? 'host' : a === 'set-mode-tv' ? 'tv' : localStorage.getItem('gamox:mode') === 'host' ? 'tv' : 'host'; localStorage.setItem('gamox:mode', m); syncSettings(); toast(m === 'host' ? 'Smooth mode will be used next launch' : 'TV mode will be used next launch'); }
  else if (a === 'set-diag') { const on = localStorage.getItem('gamox:diag') !== 'on'; localStorage.setItem('gamox:diag', on ? 'on' : 'off'); $('debugHud').classList.toggle('show', on); syncSettings(); }
  else if (a === 'set-retry') { closeOverlays(); openPairing(S.connected ? 'remote' : ((localStorage.getItem('gamox:mode') as any) || 'tv')); }
  else if (a === 'download-retry') startGameDownload();
  else if (a === 'disconnect-reconnect') { $('disconnectOverlay')?.classList.remove('open'); openPairing(S.mode === 'host' ? 'host' : 'tv'); }
  else if (a === 'disconnect-exit' || a === 'error-retry') { $('disconnectOverlay')?.classList.remove('open'); $('errorOverlay')?.classList.remove('open'); if (a === 'error-retry') openPairing(S.mode || 'tv'); else closeOverlays(); }
}
const S = (window.__gamox = {
  connected: false,
  code: null as string | null,
  url: null as string | null,
  packets: 0,
  events: [] as any[],
  transport: null as string | null,
  state: null as any,
  gameOpen: false,
  gameReady: false,
  menuOpen: false,
  stats: null as any,
  lastInputAt: 0,
  launchedAt: 0,
  loadMs: 0,
  perf: null as any,
  cacheHit: 0,
  cacheTotal: 0,
  mode: 'tv' as string,
  sessionMode: null as string | null,
  streamStage: 0,
  peerId: null as string | null,
  streamStats: null as any,
  netDuringDrive: 0,
  version: GAMOX_VERSION,
});

syncSettings();
function tvSend(m:any){ const msg={type:'gamox-msg',msg:m}; try{peerConn?.send(msg);}catch{} try{(window as any).__tvEventCh?.send(JSON.stringify(msg));}catch{} try{if(ws?.readyState===1)ws.send(JSON.stringify(msg));}catch{} relaySend({k:'gamox-msg',msg:m},1); }
function focusInfo(){ const el=focused; const title=el?.dataset?.label || (el?.id==='phoneState'?'Connect phone':el?.id==='playBtn'?'Play LIGHTNING':el?.id==='playTvBtn'?'Smooth mode beta':el?.textContent?.trim().replace(/\s+/g,' ')) || 'Play LIGHTNING'; const group=el?.dataset?.group||'hero'; const path=group==='nav'?'Home · Menu':group==='hero'?'Home · Hero':group==='continue'?'Home · Continue Playing':group==='games'?'Home · Your Games':group==='racing'?'Home · Racing':group==='settings'?'Settings':'Home'; const els=focusables(); return {type:'focus',title,path,index:Math.max(0,els.indexOf(el)),count:els.length}; }
function sendFocus(){ if(S.connected) tvSend(focusInfo()); }
function handleRemoteKey(key:string,mode?:string){ (S as any).remoteKeys=((S as any).remoteKeys||0)+1; if(key==='play'){ if(S.gameOpen) toGame({type:'input-event',event:{action:'pause',down:true,seq:0}}); else openPairing(mode==='host'?'host':'tv'); } else if(key==='smooth') openPairing('host'); else if(['up','down','left','right'].includes(key)) move(key); else if(key==='ok'&&focused) activate(focused); else if(key==='exit'){ if(S.gameOpen)closeGame(); if(S.mode==='host')closeStream(); S.sessionMode='remote'; S.mode='remote'; tvSend({type:'view',view:'remote'}); sendFocus(); } else if(key==='back') closeOverlays(); else if(key==='home'){ closeOverlays(); window.scrollTo({top:0,behavior:'smooth'}); setFocus($('playBtn'),false); } sendFocus(); }
function handleGamoxMsg(m:any){ if(!m)return; if(m.type==='remote'){ if(!S.connected){ S.connected=true; if(!S.sessionMode)S.sessionMode='remote'; } handleRemoteKey(m.key,m.mode); } }
let ws: any = null,
  pc: any = null,
  peer: any = null,
  peerConn: any = null,
  lastSeq = -1,
  launchTimer: any = null,
  zeroed = false,
  pausedByFailsafe = false;
let relay: Relay | null = null;
let sessionEpoch = 0, lastHeartbeatAt = 0, heartbeatStill = false;
function resetSessionSeq() { lastSeq = -1; sessionEpoch++; (S as any).sessionEpoch = sessionEpoch; }
function relaySend(m: any, qos: 0 | 1 = 0) { try { relay?.send(m, qos); } catch {} }
async function startRelay(roomSecret: string) {
  try { relay?.close(); } catch {}
  const topic = await relayTopic(roomSecret);
  relay = new Relay(topic, 'tv', onRelayMessage, () => { (S as any).relayBroker = relay?.broker; });
  relay.start();
}
function onRelayMessage(m: any) {
  if (!m) return;
  // Internet relay fallback (hotspot/AP-isolation): phone could not ICE.
  if (m.k === 'hello') {
    if (!S.connected) resetSessionSeq(); // rescan: phone seq restarts at 0
    S.sessionMode = m.remote ? 'remote' : m.host ? 'host' : 'tv'; if(m.remote) S.mode='remote';
    relaySend({ k: 'ack', mode: S.mode }, 1);
    if (!S.connected) { tvStatus('Phone connected via internet ✓'); markConnected('internet-relay'); }
  } else if (m.k === 's') {
    const d = m.d;
    applyState({ seq: d[0], steer: d[1], throttle: d[2], brake: d[3], look: 0, buttons: d[4] }, 'internet-relay');
  } else if (m.k === 'event') applyEvent(m.event, 'internet-relay');
  else if (m.k === 'ping') relaySend({ k: 'pong', t: m.t });
  else if (m.k === 'stage') { setStreamStage(m.stage); armStreamTimeout(); }
  else if (m.k === 'stream-heartbeat') { lastHeartbeatAt = performance.now(); heartbeatStill = !!m.still; }
  else if (m.k === 'stats') { S.stats = m; updateDebug(); }
  else if (m.k === 'gamox-msg') handleGamoxMsg(m.msg);
}
const basePath = location.pathname.replace(/apps\/tv\/?(index\.html)?$/, '');
const controllerBase = `${location.origin}${basePath}apps/controller/`;
function setPhoneStatus(c: any) {
  S.connected = c;
  $('phoneTitle').textContent = c ? 'Phone connected' : 'Connect phone';
  $('phoneSub').textContent = c ? 'Remote ready' : 'Scan on game to play';
  const ps=$('phoneState'); if(ps) ps.dataset.connected=String(!!c);
  $('diagConn').textContent = c ? 'phone connected (' + (S.transport || 'pairing') + ')' : 'phone not connected';
  syncSettings(); sendFocus();
}
function tvStatus(msg: any) { const el=$('pairStatus'); if(el) el.innerHTML=msg; }
const STREAM_STAGE_MSG = ['Connecting your phone…','Phone connected ✓ — loading LIGHTNING on your phone…','Starting video on your TV…','Ready — enjoy the drive!'];
function setStreamStage(n: number, msg?: string) {
  S.streamStage = Math.max(S.streamStage === 3 && n < 3 ? 0 : S.streamStage, n);
  if (n === 0) S.streamStage = 0;
  document.querySelectorAll('#streamStages span').forEach((el: any) => {
    const i = Number(el.dataset.s);
    el.classList.toggle('done', i < S.streamStage);
    el.classList.toggle('on', i === S.streamStage);
  });
  const bar = $('streamBar'); if (bar) bar.style.width = [14, 46, 78, 100][S.streamStage] + '%';
  $('streamMsg').textContent = msg || STREAM_STAGE_MSG[S.streamStage];
}
function showQR(url: any, code: any) {
  S.url = url;
  S.code = code;
  $('pairCode').textContent = code;
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  $('qr').innerHTML = qr.createSvgTag({ cellSize: 6, margin: 8 });
  $('pairStatus').innerHTML = 'Scan QR with your phone — <span class="warn">waiting…</span>';
}
function openPairing(mode: any = 'tv') {
  S.mode = mode;
  $('pairSub').textContent = mode === 'remote' ? 'Open your camera. Your phone becomes the GAMOX remote — no app, no account.' : mode === 'host' ? 'Open your camera. Your phone powers the game and becomes the controller — no app, no account.' : 'Open your camera. The controller opens in your browser — no app, no account.';
  if (!(S.connected && S.sessionMode==='remote' && mode!=='remote')) openOverlay('pairOverlay'); tvStatus(mode === 'remote' ? 'Waiting for phone…' : mode === 'host' ? 'Starting LIGHTNING…' : 'Starting LIGHTNING… creating room, downloading game…');
  if (mode === 'tv') startGameDownload(); // TV-host only; Smooth/remote TV never loads the game
  localStorage.setItem('gamox:lastPlayed', 'lightning');
  // Same-mode live session: go straight in. DIFFERENT mode (Play <-> Smooth)
  // or dead session: tear it down and mint a FRESH peer/QR — reusing the old
  // peer id/session was Kabir's Smooth stuck-Reconnecting loop (2026-12-26):
  // the old phone/session rejected or shadowed the new scan forever.
  if (S.connected && S.sessionMode === 'remote' && mode !== 'remote') {
    S.mode = mode; S.sessionMode = mode;
    tvSend({type:'view',view:'controller',mode});
    markConnected(S.transport || 'webrtc-peerjs');
    return;
  }
  if (S.connected && S.sessionMode === mode) {
    if (mode === 'remote') { document.querySelectorAll('.overlay.open').forEach((o)=>o.classList.remove('open')); tvSend({type:'view',view:'remote'}); sendFocus(); return; }
    if (!S.gameOpen) markConnected(S.transport || 'webrtc-peerjs');
    return;
  }
  if (S.connected || peer || peerConn) {
    try { peerConn?.close(); } catch {}
    try { peer?.destroy(); } catch {}
    peer = null; peerConn = null; S.peerId = null; S.code = null;
    setPhoneStatus(false); S.sessionMode = null; S.gameOpen = false; S.gameReady = false;
    $('streamOverlay').classList.remove('open');
    if (ws && ws.readyState <= 1) { try { ws.close(); } catch {} ws = null; }
  }
  setStreamStage(0);
  openOverlay('pairOverlay');
  $('pairStatus').textContent = 'Creating room…';
  if (ws && ws.readyState === 1) {
    ws.send(JSON.stringify({ type: 'create-room', game: 'lightning' }));
    return;
  }
  if (peer && !peer.destroyed && S.peerId) {
    // rebuild QR for CURRENT mode — never reuse a stale mode flag
    showQR(`${controllerBase}?peer=${S.peerId}&g=lightning${S.mode === 'host' ? '&host=1' : S.mode === 'remote' ? '&remote=1' : ''}`, S.code);
    return;
  }
  const isLocal =
    location.hostname === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(location.hostname);
  if (!isLocal || new URLSearchParams(location.search).get('peer') === '1') return startPeerHost();
  try {
    ws = new WebSocket(
      `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/signal`,
    );
  } catch {
    return startPeerHost();
  }
  let opened = false;
  ws.onopen = () => {
    opened = true;
    ws.send(JSON.stringify({ type: 'create-room', game: 'lightning' }));
  };
  ws.onerror = () => {
    if (!opened) startPeerHost();
  };
  ws.onmessage = async (ev: any) => {
    const m = JSON.parse(ev.data);
    if (m.type === 'room-created') {
      startRelay(m.code + ':' + m.token);
      showQR(`${controllerBase}?r=${m.code}&t=${m.token}&g=lightning${S.mode === 'host' ? '&host=1' : S.mode === 'remote' ? '&remote=1' : ''}`, m.code);
    }
    if (m.type === 'phone-joined') { resetSessionSeq();
      $('pairStatus').innerHTML = '<span class="ok">Phone joined — connecting…</span>';
      setupPC();
      setTimeout(() => {
        if (!S.connected) markConnected('websocket-fallback');
      }, 3200);
    }
    if (m.type === 'sdp' && pc) {
      await pc.setRemoteDescription(m.sdp);
      for (const c of pendingIce.splice(0)) { try { await pc.addIceCandidate(c); } catch {} }
      if (m.sdp.type === 'offer') {
        const ans = await pc.createAnswer();
        await pc.setLocalDescription(ans);
        ws.send(JSON.stringify({ type: 'sdp', sdp: pc.localDescription }));
      }
    }
    if (m.type === 'ice' && pc && m.candidate) {
      // Candidates can arrive before the SDP is applied; dropping them
      // (old behaviour) can kill ICE entirely. Queue until remote is set.
      if (pc.remoteDescription) { try { await pc.addIceCandidate(m.candidate); } catch {} }
      else pendingIce.push(m.candidate);
    }
    if (m.type === 'ws-input') {
      const bin = Uint8Array.from(atob(m.data), (c) => c.charCodeAt(0));
      applyState(decodeState(bin.buffer), 'websocket-fallback');
    }
    if (m.type === 'ws-event') applyEvent(m.event, 'websocket-fallback');
    if (m.type === 'gamox-msg') handleGamoxMsg(m.msg);
    if (m.type === 'host-stage') { setStreamStage(m.stage); armStreamTimeout(); }
    if (m.type === 'stream-heartbeat') { lastHeartbeatAt = performance.now(); heartbeatStill = !!m.still; }
    if (m.type === 'stats') {
      S.stats = m;
      updateDebug();
    }
    if (m.type === 'peer-disconnected') onPhoneGone();
  };
}
function startPeerHost() {
  // hosted static mode: PeerJS cloud signalling, WebRTC direct
  if (typeof Peer === 'undefined') {
    $('pairStatus').innerHTML = '<span class="warn">Signalling unavailable in this browser.</span>';
    return;
  }
  try { peer?.destroy(); } catch {}
  const code = Array.from(
    { length: 4 },
    () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)],
  ).join('');
  const id = 'gamox-' + code.toLowerCase() + '-' + Math.random().toString(36).slice(2, 10);
  peer = new Peer(id, { debug: 0, config: ICE_CONFIG });
  startRelay(id);
  S.peerId = id;
  peer.on('open', () => showQR(`${controllerBase}?peer=${id}&g=lightning${S.mode === 'host' ? '&host=1' : S.mode === 'remote' ? '&remote=1' : ''}`, code));
  peer.on('disconnected', () => {
    // PeerJS signalling socket dropped (TV idle/browser sleep): without
    // reconnect() the QR peer id is dead and the phone loops Reconnecting.
    try { if (!peer.destroyed) peer.reconnect(); } catch {}
  });
  peer.on('connection', (conn: any) => {
    if (conn.label === 'gamox-events') { // reliable events/ping channel
      conn.on('data', (m: any) => {
        if (m?.type === 'ping') conn.send({ type: 'pong', t: m.t });
        else if (m?.type === 'event') applyEvent(m.event, 'webrtc-peerjs');
        else if (m?.type === 'hello') { S.sessionMode = m.remote ? 'remote' : m.host ? 'host' : 'tv'; if(m.remote) S.mode='remote'; }
        else if (m?.type === 'gamox-msg') handleGamoxMsg(m.msg);
      });
      conn.on('error', () => {});
      return;
    }
    // Newest scan always wins. Rejecting it while a stale conn still looked
    // open trapped rescans in a Reconnecting loop. QR possession = pairing.
    const oldConn = peerConn;
    resetSessionSeq(); // newest scan = new epoch, seq restarts
    peerConn = conn; // assign first: old conn's close must not read as disconnect
    if (oldConn && oldConn !== conn) { try { oldConn.close(); } catch {} }
    conn.on('open', () => { try { conn.send({ type: 'hello-ack', mode: S.mode }); } catch {} markConnected('webrtc-peerjs'); });
    conn.on('error', () => { if (peerConn === conn) { peerConn = null; onPhoneGone(); } });
    conn.on('data', (m: any) => {
      if (!m) return;
      if (m instanceof ArrayBuffer || ArrayBuffer.isView(m))
        applyState(
          decodeState(
            m instanceof ArrayBuffer
              ? m
              : (m.buffer as ArrayBuffer).slice(m.byteOffset, m.byteOffset + m.byteLength),
          ),
          'webrtc-peerjs',
        );
      else if (m.type === 'state')
        applyState(decodeState(new Uint8Array(m.data).buffer), 'webrtc-peerjs');
      else if (m.type === 'hello') { S.sessionMode = m.remote ? 'remote' : m.host ? 'host' : 'tv'; if(m.remote) S.mode='remote'; try { conn.send({ type: 'hello-ack', mode: S.mode }); } catch {} }
      else if (m.type === 'gamox-msg') handleGamoxMsg(m.msg);
      else if (m.type === 'host-stage') { setStreamStage(m.stage); armStreamTimeout(); }
      else if (m.type === 'stream-heartbeat') { lastHeartbeatAt = performance.now(); heartbeatStill = !!m.still; }
      else if (m.type === 'event') applyEvent(m.event, 'webrtc-peerjs');
      else if (m.type === 'ping') conn.send({ type: 'pong', t: m.t });
      else if (m.type === 'stats') {
        S.stats = m;
        updateDebug();
      }
    });
    conn.on('close', () => {
      if (peerConn !== conn) return; // replaced by a newer scan: not a disconnect
      peerConn = null;
      onPhoneGone();
    });
  });
  peer.on('call', (call: any) => {
    setStreamStage(2);
    (window as any).__streamPC = call.peerConnection;
    call.answer();
    // Phase 3: zero jitter buffer = lowest latency (raise only if stutter).
    setTimeout(() => { try {
      call.peerConnection?.getReceivers?.().forEach((r: any) => {
        try { r.jitterBufferTarget = 0; } catch {}
        try { r.playoutDelayHint = 0; } catch {}
      });
    } catch {} }, 500);
    call.on('stream', (stream: any) => showStream(stream));
    call.on('error', () => { try { peerConn?.send({ type: 'request-stream' }); } catch {} relaySend({ k: 'request-stream' }, 1); });
    call.on('close', () => { if (S.mode === 'host' && !S.gameOpen) setStreamStage(2, 'Video ended — restarting it…'); });
  });
  peer.on('error', (e: any) => {
    console.warn('[gamox] peer error', e.type);
    if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) {
      try { if (!peer.destroyed) peer.reconnect(); } catch {}
      $('pairStatus').innerHTML = '<span class="warn">Reconnecting… scan again in a few seconds.</span>';
    } else if (e.type === 'unavailable-id' && !S.connected) {
      startPeerHost(); // mint a fresh id + QR
    }
  });
}
function markConnected(t: any) {
  const was = S.connected;
  S.transport = t;
  setPhoneStatus(true);
  $('pairStatus').innerHTML = '<span class="ok">Phone connected ✓</span>';
  $('disconnectBanner').classList.remove('show');
  if (pausedByFailsafe) {
    pausedByFailsafe = false;
    toGame({ type: 'resume' });
  }
  if (S.mode === 'remote') { S.sessionMode='remote'; document.querySelectorAll('.overlay.open').forEach((o)=>o.classList.remove('open')); tvSend({type:'view',view:'remote'}); setFocus($('playBtn'),false); toast('Phone remote connected'); return; }
  S.sessionMode = S.mode;
  if (S.mode === 'host' && !S.gameOpen) {
    document.querySelectorAll('.overlay.open').forEach((o) => o.classList.remove('open'));
    $('streamOverlay').classList.add('open');
    $('streamWait').style.display = '';
    $('streamActions').hidden = true;
    setStreamStage(1);
    $('streamOverlay').requestFullscreen?.().catch(() => {});
    tvSend({type:'view',view:'controller',mode:'host'}); try { peerConn?.send({ type: 'request-stream' }); } catch {} relaySend({ k: 'request-stream' }, 1);
    clearInterval((window as any).__reqStream);
    (window as any).__reqStream = setInterval(() => {
      if (S.gameOpen || S.mode !== 'host') { clearInterval((window as any).__reqStream); return; }
      tvSend({type:'view',view:'controller',mode:'host'}); try { peerConn?.send({ type: 'request-stream' }); } catch {} relaySend({ k: 'request-stream' }, 1);
    }, 5000);
    armStreamTimeout();
  } else if (S.mode !== 'host' && !S.gameOpen) {
    // launch even if phone was already connected (was=true stuck-homepage bug)
    clearTimeout(launchTimer);
    launchTimer = setTimeout(launchGame, 300);
  }
  void was;
}
function onPhoneGone() {
  setPhoneStatus(false);
  zeroInput();
  pausedByFailsafe = true;
  toGame({ type: 'auto-pause' });
  if (S.gameOpen) { $('disconnectBanner').classList.add('show'); $('disconnectOverlay')?.classList.add('open'); }
  $('pairStatus').innerHTML =
    '<span class="warn">Phone disconnected — reconnect from the phone to resume.</span>';
}
function toGame(m: any) {
  const f = $('gameFrame');
  f.contentWindow?.postMessage({ gamox: 1, ...m }, '*');
}
function zeroInput() {
  zeroed = true;
  S.state = { steer: 0, throttle: 0, brake: 0, look: 0, buttons: 0 };
  toGame({ type: 'zero-input' });
}
function applyState(s: any, t: any) {
  if (S.sessionMode==='remote' && !S.gameOpen) return;
  if (s.seq <= lastSeq && lastSeq - s.seq < 30000) return;
  lastSeq = s.seq;
  S.state = s;
  S.packets++;
  S.lastInputAt = performance.now();
  zeroed = false;
  if (!S.connected) markConnected(t);
  if (S.gameOpen)
    toGame({
      type: 'input-state',
      state: {
        steer: s.steer,
        throttle: s.throttle,
        brake: s.brake,
        look: s.look || 0,
        buttons: s.buttons,
      },
    });
  updateDebug();
}
function applyEvent(e: any, t: any) {
  S.events.push(e);
  S.lastInputAt = performance.now();
  if (!S.connected) markConnected(t);
  if (e.action === 'exitGame' && e.down) {
    if (S.mode === 'host') closeStream(); else closeGame();
    return;
  }
  if (e.action === 'diagnostics' && e.down) { toGame({ type: 'toggle-diag' }); $('debugHud').classList.toggle('show'); return; }
  if (S.gameOpen) toGame({ type: 'input-event', event: e });
}
function isTvDevice() {
  const nav: any = navigator;
  return /BRAVIA|Android TV|Google TV|SmartTV|Tizen|webOS|HbbTV/i.test(nav.userAgent || '') ||
    (nav.deviceMemory !== undefined && nav.deviceMemory <= 2 && /Android/i.test(nav.userAgent || ''));
}
function seedTvPreset() {
  if (!isTvDevice()) {
    // Laptop/desktop (Claude Phase 2): do NOT force the weak-TV low preset.
    // Only keep the steering-assist fix + sound defaults.
    try {
      const key = 'strada-passo-sera-1';
      const prefs = JSON.parse(localStorage.getItem(key) || '{}');
      prefs.assist = 1; prefs.muted = false;
      try { const ls = JSON.parse(localStorage.getItem('lightning:settings') || '{}'); if (ls.car !== undefined) prefs.car = ls.car; else if (prefs.car === undefined) prefs.car = 1; } catch {}
      if (prefs.sfx === undefined) prefs.sfx = 0.8;
      if (prefs.music === undefined) prefs.music = true;
      localStorage.setItem(key, JSON.stringify(prefs));
    } catch {}
    return;
  }
  // v3 CPU preset (Kabir round 3: 14 FPS at 397x224 = CPU-bound, clarity
  // destroyed for nothing). Attack CPU: Dry weather (no rain/wet reflections),
  // Afternoon sky, traffic OFF, motion blur OFF, minimal instruments (no map
  // redraw), crash camera OFF, rival OFF, Low + adaptive + 30 FPS.
  try {
    const key = 'strada-passo-sera-1';
    const prefs = JSON.parse(localStorage.getItem(key) || '{}');
    const v3 = localStorage.getItem('gamox:tvPreset') === 'cpu-v5';
    const heavy = (prefs.quality ?? 0) !== 1 || (prefs.frameLimit ?? 0) !== 1 ||
      prefs.traffic !== false || prefs.weather !== 3 || prefs.assist !== 1;
    if (!v3 || (heavy && localStorage.getItem('gamox:allowHeavy') !== '1')) {
      Object.assign(prefs, {
        quality: 1, dynamic: true, frameLimit: 1, traffic: false,
        cinematic: false, fps: false, weather: 3, sky: 1, motion: false,
        layout: 1, hands: false, rival: 2, vibration: false, muted: false, assist: 1, // Sport: Tour assist auto-stabilizes/holds line (Kabir: no real control)
      });
      if (prefs.sfx === undefined) prefs.sfx = 0.8; if (prefs.music === undefined) prefs.music = true;
      localStorage.setItem(key, JSON.stringify(prefs));
      localStorage.setItem('gamox:tvPreset', 'cpu-v5');
    }
  } catch {}
}
let loadStageTimer: any = null;
function launchGame() {
  if (S.gameOpen) return;
  document.body.classList.add('playing');
  S.gameOpen = true;
  S.gameReady = false;
  S.launchedAt = performance.now();
  document.querySelectorAll('.overlay.open').forEach((o) => o.classList.remove('open'));
  $('gameOverlay').classList.add('open');
  $('gameLoading').hidden = false;
  const t0 = performance.now();
  const stages: [number, string, number][] = [
    [0, 'Phone connected ✓ — starting LIGHTNING…', 10],
    [2500, 'Downloading the road, mountains and cars…', 30],
    [9000, 'Building the 24 km route…', 55],
    [20000, 'Still loading — TV is working, please wait…', 75],
    [45000, 'Very slow load — check TV Wi-Fi. Game will start when ready.', 88],
  ];
  clearInterval(loadStageTimer);
  loadStageTimer = setInterval(() => {
    if (S.gameReady || !S.gameOpen) { clearInterval(loadStageTimer); return; }
    const el = performance.now() - t0;
    const st = [...stages].reverse().find(([t]) => el >= t) || stages[0];
    if (!$('gameLoadMsg').dataset.fromGame) $('gameLoadMsg').textContent = st[1];
    $('loadBar').style.width = Math.max(parseFloat($('loadBar').style.width) || 0, st[2]) + '%';
    $('loadElapsed').textContent = Math.round(el / 1000) + 's';
  }, 500);
  $('gameLoadMsg').textContent = stages[0][1];
  delete $('gameLoadMsg').dataset.fromGame;
  $('loadBar').style.width = '10%';
  seedTvPreset();
  const f = $('gameFrame');
  f.src = `${basePath}games/lightning/index.html`;
  f.addEventListener('load', () => toGame({ type: 'unlock-audio' }));
  $('gameOverlay')
    .requestFullscreen?.()
    .catch(() => {});
  setTimeout(() => {
    if (S.gameOpen && !S.gameReady)
      $('gameLoadMsg').textContent =
        'Still loading — first play downloads the game, next time it is instant…';
  }, 20000);
}
function startGameDownload() {
  // Kabir: download ONLY when Play is pressed. Service worker fetches the
  // game files then; progress shows on the loading screen only.
  try { navigator.storage?.persist?.().then((g: any) => { (S as any).storagePersist = g; }); } catch {}
  try { navigator.storage?.estimate?.().then((e: any) => { (S as any).storage = { usageMB: Math.round((e.usage||0)/1048576), quotaMB: Math.round((e.quota||0)/1048576) }; }); } catch {}
  const rb = $('downloadRetry'); if (rb) rb.hidden = true;
  navigator.serviceWorker?.ready
    .then((reg) => (reg.active || navigator.serviceWorker.controller)?.postMessage({ type: 'download-game' }))
    .catch(() => {});
}
let streamStatsTimer: any = null;
let streamTimeout: any = null;
function armStreamTimeout() {
  // Never silently stick: 45s without video/progress -> clean choice.
  // (First Smooth load downloads the game on the phone; stage updates re-arm.)
  clearTimeout(streamTimeout);
  streamTimeout = setTimeout(() => {
    if (S.mode !== 'host' || S.gameOpen) return;
    showStreamChoice('Phone video did not arrive. Check both are on the same Wi-Fi, then tap Retry.');
  }, 45000);
}
function showStreamChoice(msg: string) {
  $('streamMsg').textContent = msg;
  $('streamWait').style.display = '';
  $('streamActions').hidden = false;
  setFocus($('streamRetry'), false);
}
function showStream(stream: any) {
  document.body.classList.add('playing');
  clearTimeout(streamTimeout);
  clearInterval((window as any).__reqStream);
  const v = $('streamVideo');
  if (v.srcObject !== stream) v.srcObject = stream;
  v.play?.().catch(() => {});
  setStreamStage(3);
  try { peerConn?.send({ type: 'stream-received' }); } catch {} relaySend({ k: 'stream-received' }, 1);
  try { (window as any).__tvEventCh?.send(JSON.stringify({ type: 'stream-received' })); } catch {}
  setTimeout(() => { if (S.gameOpen) $('streamWait').style.display = 'none'; }, 700);
  $('streamActions').hidden = true;
  $('streamOverlay').classList.add('open');
  S.gameOpen = true; S.gameReady = true; S.lastInputAt = performance.now();
  clearInterval(streamStatsTimer);
  let lastT = 0, lastDecoded = 0, frozenSince = 0, renegotiated = false;
  let prevDecodeTime = 0, prevFramesDecoded = 0, prevDropped = 0;
  streamStatsTimer = setInterval(async () => {
    const q = v.getVideoPlaybackQuality?.() || {};
    const decoded = q.totalVideoFrames || 0;
    const tvFps = Math.max(0, decoded - lastDecoded); // per 1s tick
    // Phase 3 software-decode detection: inbound-rtp decode ms/frame.
    let decodeMs: number | undefined;
    try {
      const spc = (window as any).__streamPC;
      if (spc?.getStats) {
        const stats = await spc.getStats();
        stats.forEach((r: any) => {
          if (r.type === 'inbound-rtp' && r.kind === 'video' && r.framesDecoded !== undefined) {
            const dF = r.framesDecoded - prevFramesDecoded;
            const dT = (r.totalDecodeTime || 0) - prevDecodeTime;
            if (dF > 0) decodeMs = Math.round((dT * 1000) / dF * 10) / 10;
            prevDecodeTime = r.totalDecodeTime || 0; prevFramesDecoded = r.framesDecoded;
          }
        });
      }
    } catch {}
    const dropped = q.droppedVideoFrames || 0;
    const droppedDelta = Math.max(0, dropped - prevDropped); prevDropped = dropped;
    S.streamStats = { w: v.videoWidth, h: v.videoHeight, t: v.currentTime,
      decoded, dropped, tvFps, decodeMs, droppedDelta };
    const statMsg = { tvFps, decodeMs, dropped, droppedDelta };
    try { peerConn?.send({ type: 'stream-stats', ...statMsg }); } catch {}
    relaySend({ k: 'stream-stats', ...statMsg });
    try { (window as any).__tvEventCh?.send(JSON.stringify({ type: 'stream-stats', ...statMsg })); } catch {}
    const advancing = v.currentTime > lastT + 0.05 && decoded > lastDecoded;
    // Still-scene aware (Claude Phase 1): menu/grid/paused legitimately
    // produces few frames. Phone heartbeat + still flag = alive, not frozen.
    const heartbeatAlive = performance.now() - lastHeartbeatAt < 5000;
    const stillAlive = heartbeatAlive && heartbeatStill && decoded > 0 && v.readyState >= 2;
    (S.streamStats as any).stillAlive = stillAlive;
    if (advancing || stillAlive) { frozenSince = 0; renegotiated = false; S.lastInputAt = performance.now(); if (!S.connected) setPhoneStatus(true); }
    else if (S.gameOpen && v.readyState >= 2) {
      if (!frozenSince) frozenSince = performance.now();
      const frozenMs = performance.now() - frozenSince;
      if (frozenMs > 3000 && !renegotiated) {
        renegotiated = true;
        try { peerConn?.send({ type: 'request-stream' }); } catch {} relaySend({ k: 'request-stream' }, 1);
      } else if (frozenMs > 10000) {
        S.gameOpen = false;
        showStreamChoice('Video froze. Tap Retry, or play on the TV instead.');
      }
    }
    lastT = v.currentTime; lastDecoded = decoded;
  }, 1000);
}
function closeStream() {
  document.body.classList.remove('playing');
  const v = $('streamVideo');
  v.srcObject?.getTracks?.().forEach((t: any) => t.stop());
  v.srcObject = null;
  $('streamOverlay').classList.remove('open');
  $('streamWait').style.display = '';
  setStreamStage(0);
  clearInterval(streamStatsTimer);
  S.gameOpen = false; S.gameReady = false;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  S.mode='remote'; S.sessionMode=S.connected?'remote':null; tvSend({type:'view',view:'remote'}); setFocus($('playBtn'), false);
  toast('Back to GAMOX home.');
}
function closeGame() {
  document.body.classList.remove('playing');
  if (!S.gameOpen) return;
  S.gameOpen = false;
  zeroInput();
  $('gameOverlay').classList.remove('open');
  $('gameFrame').src = 'about:blank';
  $('disconnectBanner').classList.remove('show');
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  S.mode='remote'; S.sessionMode=S.connected?'remote':null; tvSend({type:'view',view:'remote'}); setFocus($('playBtn'), false);
  toast('Back to GAMOX home. Phone stays connected.');
}
// Failsafe watchdog: zero inputs after 300 ms silence, auto-pause after 3 s.
setInterval(() => {
  if (S.mode === 'host') return; // stream freeze watchdog owns Smooth mode
  if (!S.gameOpen || !S.gameReady || !S.lastInputAt) return;
  const age = performance.now() - S.lastInputAt;
  if (age > 300 && !zeroed) zeroInput();
  if (age > 3000 && S.connected && !pausedByFailsafe) {
    pausedByFailsafe = true;
    setPhoneStatus(false);
    toGame({ type: 'auto-pause' });
    $('disconnectBanner').classList.add('show');
  }
  updateDebug();
}, 200);
function updateDebug() {
  const d = $('debugHud');
  if (!d.classList.contains('show')) return;
  const st = S.stats;
  d.textContent =
    `GAMOX debug · transport ${S.transport || '-'} · packets ${S.packets}` +
    (st
      ? ` · phone RTT p50 ${st.p50.toFixed(1)}ms p95 ${st.p95.toFixed(1)}ms (n=${st.n})`
      : ' · latency measuring…') +
    ` · input age ${S.lastInputAt ? Math.round(performance.now() - S.lastInputAt) : '-'}ms · menu ${S.menuOpen ? 'open' : 'closed'}` +
    (S.perf ? ` · game ${S.perf.fps} FPS · render ${Math.round((S.perf.renderScale || 1) * 100)}% · throttle ${Math.round((S.perf.throttle || 0) * 100)}%` : '');
}
document.addEventListener('keydown', (e: any) => {
  if (e.key === 'd' || e.key === 'D') $('debugHud').classList.toggle('show');
  if (
    S.gameOpen &&
    (e.key === 'Escape' || e.key === 'Backspace') &&
    document.activeElement !== $('gameFrame')
  )
    closeGame();
});
addEventListener('message', (ev: any) => {
  const m = ev.data;
  if (!m || (m.gamox !== 1 && m.lightning !== 1)) return;
  if (m.type === 'game-loading') {
    if (m.message) { $('gameLoadMsg').textContent = m.message; $('gameLoadMsg').dataset.fromGame = '1'; }
    if (m.pct) $('loadBar').style.width = Math.max(8, Math.min(100, m.pct)) + '%';
  }
  if (m.type === 'game-ready') {
    S.gameReady = true;
    S.loadMs = performance.now() - S.launchedAt;
    S.lastInputAt = performance.now();
    $('loadBar').style.width = '100%';
    setTimeout(() => {
      $('gameLoading').hidden = true;
    }, 350);
  }
  if (m.type === 'game-status') { S.menuOpen = m.menuOpen; S.perf = m; const eb = $('gameExitBtn'); if (eb) eb.hidden = !(S.gameOpen && S.gameReady && m.menuOpen); updateDebug(); }
});
let pendingIce: any[] = [];
function setupPC() {
  pendingIce = [];
  pc = new RTCPeerConnection(ICE_CONFIG);
  pc.onicecandidate = (e: any) =>
    e.candidate && ws?.send(JSON.stringify({ type: 'ice', candidate: e.candidate }));
  pc.ontrack = (e: any) => { setStreamStage(2); (window as any).__streamPC = pc;
    try { e.receiver.jitterBufferTarget = 0; } catch {}
    try { e.receiver.playoutDelayHint = 0; } catch {}
    if (e.streams?.[0]) showStream(e.streams[0]); };
  pc.ondatachannel = (e: any) => {
    const ch = e.channel;
    ch.binaryType = 'arraybuffer';
    if (ch.label === 'events') (window as any).__tvEventCh = ch;
    ch.onopen = () => { if (ch.label === 'events') resetSessionSeq(); markConnected('webrtc'); };
    ch.onmessage = (ev: any) => {
      if (ev.data instanceof ArrayBuffer) applyState(decodeState(ev.data), 'webrtc');
      else {
        const m = JSON.parse(ev.data);
        if (m.type === 'event') applyEvent(m.event, 'webrtc');
        if (m.type === 'host-stage') { setStreamStage(m.stage); armStreamTimeout(); }
        if (m.type === 'stream-heartbeat') { lastHeartbeatAt = performance.now(); heartbeatStill = !!m.still; }
        if (m.type === 'ping') ch.send(JSON.stringify({ type: 'pong', t: m.t }));
        if (m.type === 'gamox-msg') handleGamoxMsg(m.msg);
      }
    };
  };
}
// TV browsers often report 1280x720 CSS px for a 4K panel: scale the 1920
// design to fit so it looks like the Netflix-style reference, not zoomed-in.
function fitTV() { (document.documentElement.style as any).zoom = '1'; }
fitTV();
addEventListener('resize', fitTV);
// Service worker: registered so the old background-precache worker is
// replaced; it downloads nothing until Play sends 'download-game'.
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  let swReloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (swReloaded || S.gameOpen) return; swReloaded = true; location.reload();
  });
  navigator.serviceWorker.register(basePath + 'sw.js?v=' + GAMOX_VERSION, { scope: basePath, updateViaCache: 'none' })
    .then((reg) => reg.update()).catch(() => {});
}
const vs = $('versionStamp'); if (vs) vs.textContent = 'GAMOX ' + GAMOX_VERSION;
navigator.serviceWorker?.addEventListener?.('message', (e: any) => {
  if (e.data?.type === 'download-progress') {
    S.cacheHit = e.data.done; S.cacheTotal = e.data.total;
    (S as any).download = e.data;
    const mb = e.data.totalBytes ? ` ${(e.data.doneBytes/1048576).toFixed(0)} / ${(e.data.totalBytes/1048576).toFixed(0)} MB` : '';
    const pct = e.data.totalBytes ? Math.round((e.data.doneBytes / e.data.totalBytes) * 100) : Math.round((e.data.done / e.data.total) * 100); const lp=$('loadPct'); if(lp) lp.textContent=String(pct); const ring=$('loadRing'); if(ring) ring.style.setProperty('--pct',pct+'%');
    const rb = $('downloadRetry');
    if (e.data.failed > 0 && !e.data.complete && (e.data.attempted ?? 0) >= e.data.total) {
      if (rb) rb.hidden = false;
      tvStatus(`Download incomplete — ${e.data.failed} file(s) failed. Tap Retry download.`);
      if (S.gameOpen && !S.gameReady) $('gameLoadMsg').textContent = `Download incomplete (${mb}) — check internet, then Retry download from pairing screen.`;
    } else {
      if (rb && e.data.complete) rb.hidden = true;
      if (!S.gameOpen) tvStatus(e.data.complete ? 'LIGHTNING ready ✓ — scan QR with your phone' : `Downloading LIGHTNING… ${pct}%${mb} — scan QR with your phone`);
      if (S.gameOpen && !S.gameReady) {
        $('loadBar').style.width = Math.max(parseFloat($('loadBar').style.width) || 0, Math.min(92, pct)) + '%';
        if (!$('gameLoadMsg').dataset.fromGame)
          $('gameLoadMsg').textContent = e.data.complete ? 'Downloaded ✓ — starting LIGHTNING…' : `Downloading LIGHTNING… ${pct}%${mb}`;
      }
    }
  }
});
setFocus($('playBtn'), false);
window.__gamoxHome = {
  openPairing,
  showStream,
  setStreamStage,
  move,
  launchGame,
  closeGame,
  applyState,
  resetSessionSeq,
  focused: () => focused?.dataset.game || focused?.dataset.action || focused?.textContent?.trim(),
};
// Long-press must never open Chrome's context menu on the TV hub.
addEventListener('contextmenu', (e: any) => e.preventDefault(), { capture: true });
addEventListener('dragstart', (e: any) => e.preventDefault(), { capture: true });
addEventListener('selectstart', (e: any) => e.preventDefault(), { capture: true });

$('downloadRetry').onclick = () => startGameDownload();
$('gameExitBtn').onclick = () => closeGame();
$('streamRetry').onclick = () => {
  $('streamActions').hidden = true;
  setStreamStage(2, 'Reconnecting video…');
  try { peerConn?.send({ type: 'request-stream' }); } catch {} relaySend({ k: 'request-stream' }, 1);
  armStreamTimeout();
};
$('streamPlayTv').onclick = () => {
  clearTimeout(streamTimeout); clearInterval(streamStatsTimer);
  $('streamOverlay').classList.remove('open');
  $('streamActions').hidden = true;
  S.mode = 'tv'; startGameDownload(); launchGame();
};
document.body.classList.add('ready');
