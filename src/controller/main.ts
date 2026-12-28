/**
 * GAMOX phone remote + LIGHTNING controller (Smooth host).
 *
 * Architecture (no build step — GitHub Pages serves these ES modules as-is):
 *   controller.js  this file: input capture, panel UI, transport
 *   controller.css all controller styles
 *   ../../packages/protocol/protocol.js  shared binary input protocol
 *   ../../packages/bridge/lightning-bridge.js  TV-side virtual gamepad
 *
 * Input path: Pointer Events (multi-touch, coalesced) -> state -> 60 Hz
 * latest-wins send tick -> WebRTC DataChannel (unordered state channel
 * locally; unordered PeerJS channel hosted) with WebSocket fallback.
 * Discrete actions travel as immediate reliable events.
 *
 * Types are JSDoc (checked by editors/tsc --checkJs) so the module can move
 * to TypeScript + Vite later without a rewrite; see docs/ARCHITECTURE.md.
 * @typedef {{steer:number,throttle:number,brake:number,look:number,buttons:number}} InputState
 */
import { encodeState, BUTTONS } from '../shared/protocol';
import { STREAM_LADDER, STREAM_START_LEVEL, nextStreamLevel, preferH264, preferVP8, orderCodecs, isSoftwareDecode } from '../shared/stream';
import { ICE_CONFIG } from '../shared/ice';
import { WHEEL_FULL_LOCK_DEG, steerFromWheelDeg } from '../shared/steering';
import { Relay, relayTopic } from '../shared/relay';
const $ = (id: string): any => document.getElementById(id);
const q = new URLSearchParams(location.search);
const S = (window.__gamoxCtrl = {
  connected: false,
  transport: null as string | null,
  sent: 0,
  eventsSent: 0,
  rate: 0,
  latencies: [] as number[],
  state: { steer: 0, throttle: 0, brake: 0, look: 0, buttons: 0 },
  host: false,
  hostReady: false,
  stream: null as any,
  streamStats: null as any,
});
let eventPeerConn: any = null;
let view: string = q.get('remote') === '1' ? 'remote' : 'controller';
(S as any).view = view;
function showView(v: string, mode?: string) {
  view = v; (S as any).view = v;
  document.body.classList.toggle('view-remote', v === 'remote');
  document.body.classList.toggle('view-controller', v !== 'remote');
  const h = $('handoff'); if (h) h.hidden = true;
  if (v === 'remote') { try { screen.orientation?.unlock?.(); } catch {} }
  else { fullscreenOnce(); }
  if (mode === 'host' && v === 'controller') {
    if (!S.host) { S.host = true; document.body.classList.add('host'); setHostStage(0); }
    if (S.connected) { setHostStage(S.hostReady ? 2 : 1); startHostGame(); maybeStartStream(); }
  }
  if (mode === 'tv' && v === 'controller' && S.host) { S.host = false; document.body.classList.remove('host'); }
}
function sendGamoxMsg(m: any) {
  const msg = { type: 'gamox-msg', msg: m };
  if (eventCh?.readyState === 'open') eventCh.send(JSON.stringify(msg));
  else if (eventPeerConn?.open) eventPeerConn.send(msg);
  else if (peerConn?.open) peerConn.send(msg);
  else if (fallback && ws?.readyState === 1) ws.send(JSON.stringify(msg));
  else relaySend({ k: 'gamox-msg', msg: m }, 1);
  (S as any).remoteSent = ((S as any).remoteSent || 0) + 1;
}
function handleGamoxMsg(m: any) {
  if (!m) return;
  if (m.type === 'focus') {
    (S as any).tvFocus = m;
    if ($('focusName')) $('focusName').textContent = m.title || 'Play LIGHTNING';
    if ($('focusPath')) $('focusPath').textContent = m.path || 'Home · Hero';
    const dots = $('focusDots'); if (dots && m.count) dots.innerHTML = Array.from({length: Math.min(5,m.count)},(_,i)=>`<i class="${i===Math.min(4,m.index||0)?'on':''}"></i>`).join('');
  } else if (m.type === 'view') showView(m.view, m.mode);
}

let seq = 0,
  ws: any = null,
  pc: any = null,
  stateCh: any = null,
  eventCh: any = null,
  peerConn: any = null,
  fallback = false;
const cur = S.state;
let dirty = true,
  lastSentAt = 0,
  lastImmediateAt = 0;
function markDirty() {
  dirty = true;
  const now = performance.now();
  if (now - lastImmediateAt >= 8) { lastImmediateAt = now; sendNow(); }
}
const sentWindow: number[] = [];
function toast(m: any) {
  const t = $('toast');
  t.textContent = m;
  t.classList.add('show');
  clearTimeout((toast as any)._t);
  (toast as any)._t = setTimeout(() => t.classList.remove('show'), 3200);
}
function setStatus(text: any, cls: any = '') { if($('statusText'))$('statusText').textContent=text; if($('remoteStatusText'))$('remoteStatusText').textContent=text; if($('dot'))$('dot').className='dot '+(cls||''); if($('remoteDot'))$('remoteDot').className='dot '+(cls||''); }
let hostStage = -1;
function setHostStage(n: number, msg?: string) {
  if (!S.host) return;
  hostStage = n;
  (S as any).hostStage = n;
  const box = $('hostLoading');
  if (box) {
    box.hidden = false;
    box.classList.toggle('hide', n >= 3);
    if (n >= 3) setTimeout(() => { box.hidden = true; }, 650);
    document.querySelectorAll('#hostStages span').forEach((el: any) => {
      const i = Number(el.dataset.s);
      el.classList.toggle('done', i < n);
      el.classList.toggle('on', i === n);
    });
    const bar = $('hostBar'); if (bar) bar.style.width = [14, 46, 78, 100][n] + '%';
    $('hostMsg').textContent = msg || ['Connecting to your TV…','Connected ✓ — loading LIGHTNING on your phone…','Starting video on your TV…','Ready — game is on your TV!'][n];
  }
  const m = { type: 'host-stage', stage: n };
  try { if (peerConn?.open) peerConn.send(m); } catch {}
  try { if (eventCh?.readyState === 'open') eventCh.send(JSON.stringify(m)); } catch {}
  try { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); } catch {}
  relaySend({ k: 'stage', stage: n }, 1);
}
function markConnected(t: any) {
  if (S.transport !== t) { S.latencies.length = 0; if($('lat'))$('lat').textContent='— ms'; if($('remoteLat'))$('remoteLat').textContent='— ms'; }
  S.connected = true;
  S.transport = t;
  setStatus('Connected', 'on');
  $('joinBox').classList.remove('open');
  if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {});
  markDirty();
  // CONNECT FIRST, load game after (live evidence 2026-12-26: loading the
  // 92 MB game first starved PeerJS/ICE, pairing never completed).
  if (S.host) { setHostStage(S.hostReady ? 2 : 1); startHostGame(); } // never regress stage on reconnect
}
function markDisconnected() {
  // Relay-connected sessions stay connected when the (failed) WebRTC
  // attempt churns — that churn is exactly why the relay exists.
  if (S.transport === 'internet-relay' && relay?.open) { setStatus('Connected', 'on'); return; }
  S.connected = false;
  setStatus('Reconnecting…', 'off');
  if (S.host && hostStage < 3) setHostStage(0, 'Reconnecting to your TV… keep this page open');
}
/* ---- internet relay fallback (hotspot / AP isolation / CGNAT) ----
   Direct WebRTC is the fast path. If ICE has not connected in ~6s, input
   rides a free MQTT-over-WSS relay automatically — Play mode then opens
   and drives via internet. Smooth video still needs WebRTC (TURN relay). */
let relay: Relay | null = null, relayTimer: any = null, lastRelayAt = 0;
function relaySecret() {
  return q.get('peer') || ((q.get('r') || '') + ':' + (q.get('t') || ''));
}
function scheduleRelay() {
  if (relay || relayTimer || !relaySecret()) return;
  relayTimer = setTimeout(startRelay, 10000); // direct grace: same-WiFi ICE must win
}
async function startRelay() {
  relayTimer = null;
  if (relay || S.connected) return;
  setStatus('Connecting via internet…');
  if (S.host && hostStage < 1) setHostStage(0, 'Connecting via internet… keep this page open');
  const topic = await relayTopic(relaySecret());
  relay = new Relay(topic, 'phone', (m: any) => {
    if (m.k === 'ack') { if (!S.connected) markConnected('internet-relay'); }
    else if (m.k === 'pong') onPong(m.t);
    else if (m.k === 'request-stream') { maybeStartStream(); } // in-flight call: guard ignores, ack timeout redials
    else if (m.k === 'stream-stats') handleStreamStats(m);
    else if (m.k === 'stream-received') { streamAcked = true; setHostStage(3); }
    else if (m.k === 'gamox-msg') handleGamoxMsg(m.msg);
  }, () => {
    (S as any).relayBroker = relay?.broker;
    relay?.send({ k: 'hello', host: S.host, remote: view==='remote' }, 1);
    // hello again until ack (TV relay may connect after us)
    let n = 0;
    const iv = setInterval(() => {
      if (S.connected || ++n > 20) { clearInterval(iv); return; }
      relay?.send({ k: 'hello', host: S.host, remote: view==='remote' }, 1);
    }, 1500);
  });
  relay.start();
}
function relaySend(m: any, qos: 0 | 1 = 0) { try { return relay?.send(m, qos); } catch { return false; } }
/* ---- input send: rAF-batched, latest-wins, 50 ms heartbeat ---- */
function sendNow() {
  if (view === 'remote' && !S.host) return;
  if (S.host) hostPost({ type: 'input-state', state: { ...cur } });
  const buf = encodeState({ seq: ++seq, tSend: Date.now() >>> 0, ...cur });
  if (stateCh?.readyState === 'open') {
    stateCh.send(buf);
    S.transport = 'webrtc';
  } else if (peerConn?.open) {
    peerConn.send(buf);
    S.transport = 'webrtc-peerjs';
  } else if (fallback && ws?.readyState === 1) {
    ws.send(
      JSON.stringify({ type: 'ws-input', data: btoa(String.fromCharCode(...new Uint8Array(buf))) }),
    );
    S.transport = 'websocket-fallback';
  } else if (relay?.open) {
    const now = performance.now();
    if (now - lastRelayAt < 16) return; // 60 Hz latest-wins over internet
    lastRelayAt = now;
    if (!relaySend({ k: 's', d: [seq & 0xffff, +cur.steer.toFixed(3), +cur.throttle.toFixed(3), +cur.brake.toFixed(3), cur.buttons] })) return;
    S.transport = 'internet-relay';
  } else return;
  S.sent++;
  lastSentAt = performance.now();
  dirty = false;
  sentWindow.push(lastSentAt);
  while (sentWindow.length && sentWindow[0] < lastSentAt - 1000) sentWindow.shift();
  S.rate = sentWindow.length;
}
function frame() {
  requestAnimationFrame(frame);
  paint();
}
requestAnimationFrame(frame);
// 60 Hz send tick independent of rAF throttling; latest-wins, dirty or heartbeat
setInterval(() => {
  if (dirty || performance.now() - lastSentAt > 33) sendNow();
}, 16);
function sendEvent(action: any, down: any = true) {
  const e = { action, down, seq: ++seq };
  if (S.host && action !== 'exitGame') hostPost({ type: 'input-event', event: e });
  if (S.host && action === 'diagnostics' && down) hostPost({ type: 'toggle-diag' });
  if (eventCh?.readyState === 'open') eventCh.send(JSON.stringify({ type: 'event', event: e }));
  else if (eventPeerConn?.open) eventPeerConn.send({ type: 'event', event: e });
  else if (peerConn?.open) peerConn.send({ type: 'event', event: e });
  else if (fallback && ws?.readyState === 1)
    ws.send(JSON.stringify({ type: 'ws-event', event: e }));
  else relaySend({ k: 'event', event: e }, 1);
  S.eventsSent++;
}
setInterval(() => {
  const t = performance.now();
  if (eventCh?.readyState === 'open') eventCh.send(JSON.stringify({ type: 'ping', t }));
  else if (eventPeerConn?.open) eventPeerConn.send({ type: 'ping', t });
  else if (peerConn?.open) peerConn.send({ type: 'ping', t });
  else if (fallback && ws?.readyState === 1) ws.send(JSON.stringify({ type: 'echo', t }));
  else relaySend({ k: 'ping', t });
}, 250);
setInterval(async () => {
  const pcx = peerConn?.peerConnection;
  if (!pcx?.getStats || S.transport === 'internet-relay') return;
  try {
    const stats = await pcx.getStats();
    stats.forEach((r: any) => {
      if (r.type === 'candidate-pair' && r.nominated && r.currentRoundTripTime != null) {
        (S as any).iceRttMs = Math.round(r.currentRoundTripTime * 1000);
        $('lat').textContent = `${(S as any).iceRttMs} ms`; if($('remoteLat'))$('remoteLat').textContent=`${(S as any).iceRttMs} ms`;
      }
    });
  } catch {}
}, 1000);
function onPong(t: any) {
  const rtt = performance.now() - t;
  if (!(rtt >= 0 && rtt < 2000)) return;
  S.latencies.push(rtt);
  if (S.latencies.length > 10) S.latencies.shift(); // recent only: no stale 500ms
  const a = [...S.latencies].sort((x, y) => x - y);
  const p50 = a[Math.floor(a.length / 2)],
    p95 = a[Math.floor(a.length * 0.95)];
  $('lat').textContent = `${p50.toFixed(0)} ms`; if($('remoteLat'))$('remoteLat').textContent=`${p50.toFixed(0)} ms`;
  if (S.latencies.length % 10 === 0) {
    const msg = { type: 'stats', p50, p95, n: a.length, transport: S.transport };
    if (peerConn?.open) peerConn.send(msg);
    else if (ws?.readyState === 1) ws.send(JSON.stringify(msg));
    else relaySend({ k: 'stats', ...msg });
  }
}
/* ---- transport: local WS signalling + WebRTC, PeerJS cloud fallback ---- */
function connectWS(joinMsg: any) {
  scheduleRelay();
  try {
    ws = new WebSocket(
      `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/signal`,
    );
  } catch {
    return startPeer();
  }
  let opened = false;
  ws.onopen = () => {
    opened = true;
    ws.send(JSON.stringify(joinMsg));
  };
  ws.onerror = () => {
    if (!opened) startPeer();
  };
  ws.onclose = () => {
    if (S.connected) {
      markDisconnected();
      setTimeout(() => connectWS({ ...joinMsg, reconnect: true }), 1200);
    }
  };
  ws.onmessage = async (ev: any) => {
    const m = JSON.parse(ev.data);
    if (m.type === 'joined') {
      setStatus('Joining…');
      setupPC();
      setTimeout(() => {
        if (!S.connected) {
          fallback = true;
          markConnected('websocket-fallback');
        }
      }, 3000);
    }
    if (m.type === 'join-error') {
      $('joinBox').classList.add('open');
      $('joinErr').textContent = 'Join failed: ' + m.error;
      setStatus('Not connected', 'off');
    }
    if (m.type === 'echo') onPong(m.t);
    if (m.type === 'sdp' && pc) {
      await pc.setRemoteDescription(m.sdp);
      for (const c of pendingIce.splice(0)) { try { await pc.addIceCandidate(c); } catch {} }
    }
    if (m.type === 'ice' && pc && m.candidate) {
      if (pc.remoteDescription) { try { await pc.addIceCandidate(m.candidate); } catch {} }
      else pendingIce.push(m.candidate);
    }
    if (m.type === 'gamox-msg') handleGamoxMsg(m.msg);
    if (m.type === 'peer-disconnected') markDisconnected();
  };
}
let pendingIce: any[] = [];
function setupPC() {
  pendingIce = [];
  pc = new RTCPeerConnection(ICE_CONFIG);
  pc.onicecandidate = (e: any) =>
    e.candidate && ws?.send(JSON.stringify({ type: 'ice', candidate: e.candidate }));
  stateCh = pc.createDataChannel('state', { ordered: false, maxRetransmits: 0 });
  eventCh = pc.createDataChannel('events', { ordered: true });
  stateCh.binaryType = 'arraybuffer';
  eventCh.onopen = () => markConnected('webrtc');
  eventCh.onmessage = (ev: any) => {
    const m = JSON.parse(ev.data);
    if (m.type === 'pong') onPong(m.t);
    if (m.type === 'stream-stats') handleStreamStats(m);
    if (m.type === 'request-stream') { maybeStartStream(); } // in-flight call: guard ignores, ack timeout redials
    if (m.type === 'stream-received') { streamAcked = true; setHostStage(3); }
    if (m.type === 'gamox-msg') handleGamoxMsg(m.msg);
  };
  pc.onconnectionstatechange = () => { (S as any).pcState = pc.connectionState + '/' + pc.iceConnectionState;
    if (['disconnected', 'failed'].includes(pc.connectionState) && S.connected) fallback = true;
  };
  if (S.host && S.stream) {
    S.stream.getTracks().forEach((t: any) => {
      try { pc.addTransceiver(t, { streams: [S.stream], direction: 'sendonly' }); }
      catch { pc.addTrack(t, S.stream); }
    });
    applyCodecPrefs(pc);
  }
  pc.createOffer().then(async (o: any) => {
    o.sdp = sdpTransform(o.sdp);
    await pc.setLocalDescription(o);
    ws.send(JSON.stringify({ type: 'sdp', sdp: pc.localDescription }));
  });
}
let peerRetry = 0, peerRetryTimer: any = null, peerObj: any = null, peerGen = 0;
function schedulePeerRetry(why = '') {
  if (peerRetryTimer) return;
  // Relay-connected: keep trying direct silently and UPGRADE when it opens
  // (previously retry was blocked forever -> 500ms MQTT steering on Wi-Fi).
  const relayStandby = S.connected && S.transport === 'internet-relay';
  if (relayStandby) (S as any).directRetries = ((S as any).directRetries || 0) + 1;
  const wait = relayStandby ? 8 : Math.min(1 + peerRetry, 6);
  peerRetry++;
  let left = wait;
  if (!relayStandby) setStatus(`Reconnecting in ${left}s${why ? ' (' + why + ')' : ''}…`, 'off');
  const tick = () => {
    left--;
    if (left > 0) { if (!relayStandby) setStatus(`Reconnecting in ${left}s…`, 'off'); peerRetryTimer = setTimeout(tick, 1000); }
    else { peerRetryTimer = null; if (!relayStandby) setStatus('Connecting…'); startPeer(); }
  };
  peerRetryTimer = setTimeout(tick, 1000);
}
function startPeer() {
  const peerId = q.get('peer');
  if (!peerId || typeof Peer === 'undefined') {
    $('joinBox').classList.add('open');
    setStatus('Enter TV code', 'off');
    return;
  }
  if (!(S.connected && S.transport === 'internet-relay')) setStatus('Connecting…');
  scheduleRelay();
  if (S.host && hostStage < 1) setHostStage(0);
  // Destroy the previous peer: leaked peers/conns from earlier attempts
  // shadowed retries and trapped the phone in Reconnecting loops.
  const gen = ++peerGen;
  try { peerConn?.close(); } catch {} try { eventPeerConn?.close(); } catch {} eventPeerConn = null;
  try { peerObj?.destroy(); } catch {}
  peerConn = null;
  const peer = new Peer(undefined, { debug: 0, config: ICE_CONFIG });
  peerObj = peer;
  const alive = () => gen === peerGen && !peer.destroyed;
  const openTimer = setTimeout(() => {
    if (alive() && !(S.connected && S.transport !== 'internet-relay')) { try { peer.destroy(); } catch {} if (!S.connected) markDisconnected(); schedulePeerRetry('timeout'); }
  }, 12000);
  peer.on('disconnected', () => { if (alive()) { try { peer.reconnect(); } catch {} } });
  peer.on('open', () => {
    if (!alive()) return;
    // reliable:false = unordered channel: analog state is latest-wins (TV drops
    // stale seq), so no head-of-line blocking behind a retransmit.
    const conn = peer.connect(peerId, { reliable: false, label: 'gamox-state' });
    peerConn = conn;
    // Separate reliable channel for events/ping: no head-of-line with state.
    try {
      eventPeerConn = peer.connect(peerId, { reliable: true, label: 'gamox-events' });
      eventPeerConn.on('data', (m: any) => { if (m?.type === 'pong') onPong(m.t); if (m?.type === 'gamox-msg') handleGamoxMsg(m.msg); });
      eventPeerConn.on('error', () => {});
    } catch {}
    const connTimer = setTimeout(() => {
      // ICE can hang with no close/error event — never wait forever.
      if (alive() && !conn.open) { try { peer.destroy(); } catch {} if (!S.connected) markDisconnected(); schedulePeerRetry('no-answer'); }
    }, 9000);
    conn.on('open', () => {
      clearTimeout(openTimer); clearTimeout(connTimer);
      if (!alive()) return;
      peerRetry = 0;
      try { conn.send({ type: 'hello', host: S.host, remote: view==='remote' }); } catch {}
      markConnected('webrtc-peerjs'); maybeStartStream();
    });
    conn.on('data', (m: any) => {
      if (m?.type === 'pong') onPong(m.t);
      if (m?.type === 'request-stream') { maybeStartStream(); } // in-flight call: guard ignores, ack timeout redials
      if (m?.type === 'stream-stats') handleStreamStats(m);
      if (m?.type === 'stream-received') { streamAcked = true; setHostStage(3); }
      if (m?.type === 'gamox-msg') handleGamoxMsg(m.msg);
    });
    conn.on('close', () => { clearTimeout(connTimer); if (alive()) { markDisconnected(); schedulePeerRetry(); } });
    conn.on('error', () => { clearTimeout(connTimer); if (alive()) { markDisconnected(); schedulePeerRetry(); } });
  });
  peer.on('error', (e: any) => {
    if (!alive()) return;
    clearTimeout(openTimer);
    // peer-unavailable (TV peer id stale/signalling dropped), network, etc.:
    // destroy + fresh peer, retry — never dead-end.
    try { peer.destroy(); } catch {}
    markDisconnected();
    schedulePeerRetry(e.type);
  });
}
if (q.get('r') && q.get('t')) connectWS({ type: 'join-room', code: q.get('r'), token: q.get('t') });
else if (q.get('peer')) startPeer();
else $('joinBox').classList.add('open');
$('codeJoin').onclick = () => {
  const code = $('codeInput').value.trim().toUpperCase();
  if (code.length !== 4) {
    $('joinErr').textContent = 'Enter the 4-character code from the TV.';
    return;
  }
  $('joinErr').textContent = '';
  connectWS({ type: 'join-by-code', code });
};
/* ---- visuals: transform-only, painted in the same rAF as sending ---- */
const wheelEl = $('wheel'),
  fills = {
    brake: document.querySelector('#brake .fill'),
    throttle: document.querySelector('#throttle .fill'),
  },
  pcts = {
    brake: document.querySelector('#brake .pct'),
    throttle: document.querySelector('#throttle .pct'),
  };
const shown = { steer: 9, throttle: -1, brake: -1 };
function paint() {
  if (Math.abs(cur.steer - shown.steer) > 0.0005) {
    shown.steer = cur.steer;
    wheelEl.style.transform = `rotate(${cur.steer * WHEEL_FULL_LOCK_DEG}deg)`;
  }
  for (const k of ['throttle', 'brake'] as const)
    if (Math.abs(cur[k] - shown[k]) > 0.0005) {
      shown[k] = cur[k];
      (fills[k] as HTMLElement).style.transform = `scaleY(${cur[k]})`;
      (pcts[k] as HTMLElement).textContent = Math.round(cur[k] * 100) + '%';
    }
}
/* ---- steering: rotational drag, spring return, tilt ---- */
let tiltMode = false,
  tiltCenter: any = null,
  wheelDeg = 0,
  springing = false;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
function applySteer() {
  cur.steer = steerFromWheelDeg(wheelDeg);
  markDirty();
}
function setSteer(v: any) {
  wheelDeg = clamp(v, -1, 1) * WHEEL_FULL_LOCK_DEG;
  applySteer();
}
let wheelPointer: any = null,
  lastAngle = 0;
function angleOf(e: any) {
  const r = wheelEl.getBoundingClientRect();
  return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2));
}
wheelEl.addEventListener('pointerdown', (e: any) => {
  if (tiltMode) return;
  wheelPointer = e.pointerId;
  lastAngle = angleOf(e);
  springing = false;
  try{wheelEl.setPointerCapture(e.pointerId);}catch{}
  fullscreenOnce();
});
wheelEl.addEventListener('pointermove', (e: any) => {
  if (e.pointerId !== wheelPointer || tiltMode) return;
  const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
  for (const ev of evs) {
    const a = angleOf(ev);
    let d = a - lastAngle;
    lastAngle = a;
    if (d > Math.PI) d -= 2 * Math.PI;
    if (d < -Math.PI) d += 2 * Math.PI;
    wheelDeg = clamp(wheelDeg + (d * 180) / Math.PI, -WHEEL_FULL_LOCK_DEG, WHEEL_FULL_LOCK_DEG);
  }
  applySteer();
});
const wheelEnd = (e: any) => {
  if (e.pointerId !== wheelPointer) return;
  wheelPointer = null;
  springing = true;
  const step = () => {
    if (!springing || wheelPointer !== null) return;
    wheelDeg *= 0.72;
    if (Math.abs(wheelDeg) < 0.6) wheelDeg = 0;
    applySteer();
    if (wheelDeg !== 0) requestAnimationFrame(step);
    else springing = false;
  };
  requestAnimationFrame(step);
};
wheelEl.addEventListener('pointerup', wheelEnd);
wheelEl.addEventListener('pointercancel', wheelEnd);
$('tiltChip').onclick = async () => {
  if (tiltMode) {
    tiltMode = false;
    $('tiltChip').classList.remove('on');
    $('tiltChip').setAttribute('aria-pressed', 'false'); $('tiltChip').setAttribute('aria-checked','false'); $('ctrl')?.setAttribute('data-tilt','off');
    setSteer(0);
    return;
  }
  if (
    typeof DeviceOrientationEvent !== 'undefined' &&
    (DeviceOrientationEvent as any).requestPermission
  ) {
    try {
      if ((await (DeviceOrientationEvent as any).requestPermission()) !== 'granted')
        return toast('Tilt permission denied');
    } catch {
      return;
    }
  }
  tiltMode = true;
  tiltCenter = null;
  $('tiltChip').classList.add('on');
  $('tiltChip').setAttribute('aria-pressed', 'true'); $('tiltChip').setAttribute('aria-checked','true'); $('ctrl')?.setAttribute('data-tilt','on');
  toast('Tilt steering on — hold phone like a wheel');
  fullscreenOnce();
};
addEventListener('deviceorientation', (e: any) => {
  if (!tiltMode) return;
  const angle = screen.orientation?.angle ?? 0;
  const v = angle === 90 ? e.beta : angle === 270 ? -e.beta : e.gamma;
  if (v === null || v === undefined) return;
  if (tiltCenter === null) tiltCenter = v;
  setSteer(clamp((v - tiltCenter) / 22, -1, 1));
});
/* ---- pedals: analog, multi-touch, coalesced ---- */
function pedal(el: any, key: any) {
  let pid: any = null;
  const set = (v: number) => {
    (cur as any)[key] = clamp(v, 0, 1);
    markDirty();
  };
  const fromEvent = (e: any) => {
    const r = el.getBoundingClientRect();
    // Press anywhere = strong pedal (Kabir: partial throttle, speed falling
    // while accelerating). Slide to top for 100%, bottom still >=85%.
    set(clamp(0.85 + 0.15 * (1.12 - ((e.clientY - r.top) / r.height) * 1.24), 0.85, 1));
  };
  el.addEventListener('pointerdown', (e: any) => {
    pid = e.pointerId;
    try{el.setPointerCapture(pid);}catch{}
    fromEvent(e);
    navigator.vibrate?.(8);
    fullscreenOnce();
  });
  el.addEventListener('pointermove', (e: any) => {
    if (e.pointerId !== pid) return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    fromEvent(evs[evs.length - 1]);
  });
  const end = (e: any) => {
    if (e.pointerId === pid) {
      pid = null;
      set(0);
    }
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  return set;
}
const setBrake = pedal($('brake'), 'brake'),
  setThrottle = pedal($('throttle'), 'throttle');
/* ---- buttons: hold + tap, immediate events ---- */
document.querySelectorAll('[data-hold]').forEach((b: any) => {
  const name = b.dataset.hold;
  const down = (e: any) => {
    e.preventDefault();
    b.classList.add('held');
    cur.buttons |= (BUTTONS as any)[name];
    markDirty();
    if (name === 'handbrake') sendEvent('handbrake', true);
    navigator.vibrate?.(name === 'handbrake' ? 18 : 10);
    fullscreenOnce();
  };
  const up = () => {
    if (!b.classList.contains('held')) return;
    b.classList.remove('held');
    cur.buttons &= ~(BUTTONS as any)[name];
    markDirty();
    if (name === 'handbrake') sendEvent('handbrake', false);
  };
  b.addEventListener('pointerdown', down);
  b.addEventListener('pointerup', up);
  b.addEventListener('pointercancel', up);
  b.addEventListener('pointerleave', up);
});
document.querySelectorAll('[data-act]').forEach((b: any) => {
  const inScroll = !!b.closest('.panelScroll');
  let downAt: any = null;
  const fire = () => {
    sendEvent(b.dataset.act, true);
    if (b.dataset.act === 'exitGame') { sendGamoxMsg({type:'remote',key:'exit'}); if (S.host) stopHost(); S.host=false; document.body.classList.remove('host'); showView('remote'); }
    navigator.vibrate?.(10);
    if (b.hasAttribute('data-close')) setTimeout(closePanel, 140);
  };
  b.addEventListener('pointerdown', (e: any) => {
    b.classList.add('held');
    fullscreenOnce();
    if (inScroll) downAt = { x: e.clientX, y: e.clientY };
    else { e.preventDefault(); fire(); }
  });
  const up = (e: any) => {
    b.classList.remove('held');
    if (inScroll && downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 12) fire();
    downAt = null;
  };
  b.addEventListener('pointerup', up);
  b.addEventListener('pointercancel', () => { b.classList.remove('held'); downAt = null; });
});
/* ---- secondary panel ---- */
const panelWrap = $('panelWrap');
function openPanel() {
  panelWrap.classList.add('open');
  panelWrap.setAttribute('aria-hidden', 'false');
  navigator.vibrate?.(8);
}
function closePanel() {
  panelWrap.classList.remove('open');
  panelWrap.setAttribute('aria-hidden', 'true');
}
$('controlsBtn').addEventListener('pointerdown', (e: any) => {
  e.preventDefault();
  panelWrap.classList.contains('open') ? closePanel() : openPanel();
  fullscreenOnce();
});
$('backdrop').addEventListener('pointerdown', closePanel);
$('panelClose').addEventListener('pointerdown', (e: any) => {
  e.preventDefault();
  closePanel();
});
$('panelCloseTop')?.addEventListener('pointerdown', (e: any) => {
  e.preventDefault();
  closePanel();
});
function goFullscreen() {
  if (document.fullscreenElement) return;
  document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
  screen.orientation?.lock?.('landscape').catch(() => {});
}
function fullscreenOnce() { goFullscreen(); } // every tap re-requests if chrome came back
function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else goFullscreen();
}
$('fsBtn').addEventListener('pointerdown', (e: any) => { e.preventDefault(); toggleFullscreen(); });
$('panelFs')?.addEventListener('pointerdown', (e: any) => { e.preventDefault(); toggleFullscreen(); });
$('remoteFsBtn')?.addEventListener('pointerdown',(e:any)=>{e.preventDefault();toggleFullscreen();});
document.addEventListener('fullscreenchange', () => {
  $('fsBtn').textContent = document.fullscreenElement ? '⛶' : '⛶';
  $('fsBtn').style.opacity = document.fullscreenElement ? '.55' : '1';
  if (!document.fullscreenElement) toast('Tap ⛶ for fullscreen controller');
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    cur.steer = cur.throttle = cur.brake = cur.buttons = 0;
    wheelDeg = 0;
    markDirty();
    sendNow();
  }
});
// Long-press must NEVER open Chrome's context menu / callout on a controller.
addEventListener('contextmenu', (e: any) => e.preventDefault(), { capture: true });
addEventListener('dragstart', (e: any) => e.preventDefault(), { capture: true });
addEventListener('selectstart', (e: any) => e.preventDefault(), { capture: true });
/* ---- Phone Host (Smooth): LIGHTNING runs on THIS phone, video streams to TV ----
   Nord 2 GPU/CPU >> Bravia. Game in iframe (same origin), controls overlay,
   input posted locally to bridge (zero network), canvas.captureStream(30)
   -> PeerJS call (hosted) or RTCPeerConnection track (local signalling). */
const basePath = location.pathname.replace(/apps\/controller\/?(index\.html)?$/, '');
// Phase 3 codec escape: H264 first; if TV proves software decode, VP8 once
// (remembered), then 360p cap (remembered). See handleStreamStats.
const codecPrefVp8 = () => { try { return localStorage.getItem('gamox:codecPref') === 'vp8'; } catch { return false; } };
const sdpTransform = (sdp: string) => (codecPrefVp8() ? preferVP8(sdp) : preferH264(sdp));
const streamCap = () => { try { const c = localStorage.getItem('gamox:streamCap'); return c === null ? 2 : Math.min(2, Math.max(0, +c)); } catch { return 2; } };
const startLevel = () => Math.min(STREAM_START_LEVEL, streamCap());
function applyCodecPrefs(conn: any) {
  // Raw-PC path: proper setCodecPreferences (PeerJS uses SDP fallback).
  try {
    const caps = (window as any).RTCRtpReceiver?.getCapabilities?.('video')?.codecs;
    if (!caps?.length) return false;
    const ordered = orderCodecs([...caps], codecPrefVp8());
    let ok = false;
    for (const tr of conn.getTransceivers?.() || []) {
      if (tr.receiver?.track?.kind === 'video' || tr.sender?.track?.kind === 'video') {
        tr.setCodecPreferences?.(ordered); ok = true;
      }
    }
    (S as any).codecPrefsApplied = ok;
    return ok;
  } catch { return false; }
}
// Fixed 854x480 16:9 host iframe, on-screen behind controller, scaled to
// fit phone viewport (live on resize/rotation). Fixed internal size =
// predictable capture/encode; phone GPU not rendering full phone res.
function fitHostFrame() {
  const f = $('hostFrame'); if (!f) return;
  const scale = Math.min(innerWidth / 854, innerHeight / 480);
  f.style.transform = `translate(-50%,-50%) scale(${scale})`;
  (S as any).hostFrameScale = +scale.toFixed(3);
}
addEventListener('resize', fitHostFrame);
addEventListener('orientationchange', () => setTimeout(fitHostFrame, 300));
function hostPost(m: any) {
  $('hostFrame').contentWindow?.postMessage({ gamox: 1, ...m }, '*');
}
function seedPhonePreset() {
  try {
    const key = 'strada-passo-sera-1';
    const prefs = JSON.parse(localStorage.getItem(key) || '{}');
    Object.assign(prefs, { quality: 1, dynamic: true, frameLimit: 1, traffic: false,
      cinematic: false, fps: false, weather: 3, sky: 1, motion: false, rival: 2, assist: 1 });
    if (prefs.car === undefined) prefs.car = 1; // APEX R default
    localStorage.setItem(key, JSON.stringify(prefs));
  } catch {}
}
let streamStarted = false;
let streamAcked = false;
let hostStreamStarting = false;
let tvStreamFps = 0;
let streamLevel = STREAM_START_LEVEL, streamGood = 0, streamBad = 0, activeCall: any = null, adaptTimer: any = null;
let swDecodeStreak = 0, vp8Tried = false;
function handleStreamStats(m: any) {
  tvStreamFps = m.tvFps;
  (S as any).tvDecodeMs = m.decodeMs; (S as any).tvDropped = m.dropped;
  if (!S.host || performance.now() - streamStartedAt < 8000) return; // grace
  if (!isSoftwareDecode(m.decodeMs, m.droppedDelta)) { swDecodeStreak = 0; return; }
  if (++swDecodeStreak < 3) return;
  swDecodeStreak = 0;
  const codec = String((S as any).streamCodec || '');
  if (!vp8Tried && !codecPrefVp8() && /h264/i.test(codec || 'h264')) {
    // Escape 1: VP8 once (some TVs HW-decode VP8 better / SW H264 badly).
    vp8Tried = true;
    try { localStorage.setItem('gamox:codecPref', 'vp8'); } catch {}
    console.info('[gamox-stream] software decode -> VP8 once');
    try { activeCall?.close(); } catch {}
    activeCall = null; streamAcked = false;
    setTimeout(maybeStartStream, 300);
  } else if (streamLevel > 0 || streamCap() > 0) {
    // Escape 2: 360p and remember the cap for future sessions.
    try { localStorage.setItem('gamox:streamCap', '0'); } catch {}
    streamLevel = 0; applyStreamLevel();
    console.info('[gamox-stream] software decode persists -> 360p cap remembered');
  }
}
let captureW = 0, captureH = 0, streamStartedAt = 0, callGen = 0, keepaliveTimer: any = null, heartbeatTimer: any = null;
function applyStreamLevel(): boolean {
  const lvl = STREAM_LADDER[streamLevel];
  // Recompute scale from canvas HEIGHT each time (Claude Phase 2): canvas
  // size changes with phone rotation/preset; width-based scale went stale.
  const frameCanvas = $('hostFrame').contentDocument?.getElementById('world') as any;
  if (frameCanvas?.height > 100) { captureW = frameCanvas.width; captureH = frameCanvas.height; }
  const scale = Math.max(1, (captureH || lvl.h) / lvl.h);
  let applied = false;
  const pcs = [activeCall?.peerConnection, pc].filter(Boolean);
  for (const conn of pcs) {
    try {
      const sender = conn.getSenders?.().find((x: any) => x.track?.kind === 'video');
      if (!sender) continue;
      const params = sender.getParameters();
      params.encodings = [{ maxBitrate: lvl.bitrate, maxFramerate: 30,
        scaleResolutionDownBy: scale }];
      params.degradationPreference = 'maintain-framerate';
      sender.setParameters(params).then(() => {
        // Verify caps actually stuck (some browsers silently ignore until
        // connected); record for QA, retry loop below re-applies if not.
        const enc = sender.getParameters().encodings?.[0] || {};
        (S as any).streamCaps = { maxBitrate: enc.maxBitrate, scale: enc.scaleResolutionDownBy };
        (S as any).streamCapsVerified = enc.maxBitrate === lvl.bitrate;
      }).catch(() => {});
      applied = true;
    } catch {}
  }
  (S as any).streamLevel = streamLevel;
  console.info('[gamox-stream] level', streamLevel, lvl.w + 'x' + lvl.h, lvl.bitrate, 'scale', scale.toFixed(2));
  return applied;
}
function applyStreamLevelSoon() {
  // Sender may not exist / caps may not stick until ICE connected: retry
  // with verification for ~6s instead of fire-and-forget timeouts.
  let n = 0;
  const tick = () => {
    const ok = applyStreamLevel();
    if ((ok && (S as any).streamCapsVerified) || ++n > 12) return;
    setTimeout(tick, 500);
  };
  tick();
}
function startAdaptLoop() {
  clearInterval(adaptTimer);
  let prevLost = 0, prevSent = 0;
  adaptTimer = setInterval(async () => {
    const conn = activeCall?.peerConnection || pc;
    if (!conn || conn.connectionState === 'closed') return;
    try {
      const stats = await conn.getStats();
      let fps: number | undefined, qlr: string | undefined, lost = 0, sent = 0, codec = '';
      stats.forEach((r: any) => {
        if (r.type === 'outbound-rtp' && r.kind === 'video') {
          fps = r.framesPerSecond; qlr = r.qualityLimitationReason;
          lost = r.packetsLost ?? lost; sent = r.packetsSent ?? sent;
          (S as any).streamOut = { fps, w: r.frameWidth, h: r.frameHeight, qlr };
        }
        if (r.type === 'remote-inbound-rtp' && r.kind === 'video') lost = r.packetsLost ?? lost;
        if (r.type === 'codec' && /video/i.test(r.mimeType || '')) codec = r.mimeType;
      });
      (S as any).streamCodec = codec;
      const dLost = Math.max(0, lost - prevLost), dSent = Math.max(0, sent - prevSent);
      prevLost = lost; prevSent = sent;
      const lossRatio = dSent + dLost > 20 ? dLost / (dSent + dLost) : 0;
      const grace = performance.now() - streamStartedAt < 8000 || !!(S as any).hostMenuOpen;
      const next = nextStreamLevel(streamLevel, streamGood,
        { fps, lossRatio, tvFps: tvStreamFps, qualityLimitation: qlr, grace }, streamBad);
      const capped = Math.min(next.level, streamCap());
      if (capped !== streamLevel) { streamLevel = capped; applyStreamLevel(); }
      streamGood = next.goodStreak; streamBad = next.badStreak;
      fitHostFrame(); // live scale recheck (rotation / chrome UI changes)
    } catch {}
  }, 2000);
}
async function startHostStream() {
  if (streamStarted || hostStreamStarting || !hostGameStarted) return;
  hostStreamStarting = true;
  try { await startHostStreamInner(); } finally { hostStreamStarting = false; }
}
async function startHostStreamInner() {
  if (streamStarted) return;
  const frame = $('hostFrame');
  for (let i = 0; i < 120; i++) {
    const canvas = frame.contentDocument?.getElementById('world') as any;
    if (canvas && canvas.width > 100 && S.hostReady) {
      try {
        // DIRECT capture from the game WebGL canvas. The old path copied it
        // into a 2D canvas with drawImage on a 33ms timer: WebGL canvases
        // (preserveDrawingBuffer=false) read back blank outside the render
        // frame -> TV showed a blank screen while sound played on phone.
        // Encoder scales down via scaleResolutionDownBy (applyStreamLevel).
        captureW = canvas.width; captureH = canvas.height;
        const stream = canvas.captureStream(30);
        const track = stream.getVideoTracks()[0];
        try { track.contentHint = 'motion'; } catch {}
        S.stream = stream; streamStarted = true; streamStartedAt = performance.now();
        startKeepalive(track);
        setHostStage(2);
        (S as any).captureSize = [canvas.width, canvas.height];
        if (S.connected) setStatus('Connected', 'on');
        maybeStartStream();
        return;
      } catch (e) { toast('Could not send video to TV — try Play on TV'); return; }
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  toast('LIGHTNING is taking long to start — check Wi-Fi');
}
function startKeepalive(track: any) {
  // Phase 1 no-blank: still scenes (menu/grid/paused) stop redrawing, so
  // captureStream emits nothing and TV freezes/blanks. requestFrame forces
  // capture of the current canvas; bridge resize nudge redraws menu scene.
  // Heartbeat tells TV watchdog 'still but alive' vs real freeze.
  clearInterval(keepaliveTimer); clearInterval(heartbeatTimer);
  keepaliveTimer = setInterval(() => {
    try { track.requestFrame?.(); } catch {}
    if ((S as any).hostMenuOpen) hostPost({ type: 'keepalive' });
  }, 400);
  const beat = () => {
    const m = { type: 'stream-heartbeat', still: !!(S as any).hostMenuOpen };
    try { if (peerConn?.open) peerConn.send(m); } catch {}
    try { if (eventCh?.readyState === 'open') eventCh.send(JSON.stringify(m)); } catch {}
    relaySend({ k: 'stream-heartbeat', still: m.still });
  };
  beat(); heartbeatTimer = setInterval(beat, 2000);
}
function maybeStartStream() {
  if (!S.host || !S.stream) return;
  const peerId = q.get('peer');
  if (peerId && peerObj && (peerConn?.open || S.connected)) {
    if (activeCall && !streamAcked) return; // one call in flight (Phase 2)
    if (activeCall && streamAcked) return; // already streaming: never stack
    // Generation guard: every (re)dial closes the previous call first and
    // stale callbacks from older generations cannot clear the live call.
    const gen = ++callGen;
    try { activeCall?.close(); } catch {}
    streamAcked = false;
    const call = peerObj.call(peerId, S.stream, { sdpTransform });
    activeCall = call;
    (S as any).callGen = gen;
    const dead = () => { if (gen === callGen && activeCall === call) activeCall = null; };
    call?.on?.('error', dead);
    call?.on?.('close', dead);
    try {
      const conn = call?.peerConnection;
      conn?.addEventListener?.('connectionstatechange', () => {
        if (gen === callGen && conn.connectionState === 'connected') applyStreamLevelSoon();
      });
    } catch {}
    setTimeout(() => {
      // No TV ack = call never landed (SDP/ICE): close and re-dial once.
      if (gen === callGen && !streamAcked && activeCall === call) {
        try { call.close(); } catch {}
        activeCall = null;
        maybeStartStream();
      }
    }, 9000);
    streamLevel = startLevel(); streamGood = 0; streamBad = 0;
    applyStreamLevelSoon();
    startAdaptLoop();
  }
  if (pc && pc.signalingState !== 'closed' && !(maybeStartStream as any)._tracked) {
    (maybeStartStream as any)._tracked = true;
    const has = pc.getSenders?.().some((x: any) => x.track?.kind === 'video');
    if (!has) {
      setHostStage(2);
      S.stream.getTracks().forEach((t: any) => {
        try { pc.addTransceiver(t, { streams: [S.stream], direction: 'sendonly' }); }
        catch { pc.addTrack(t, S.stream); }
      });
      applyCodecPrefs(pc);
      streamLevel = startLevel(); streamGood = 0; streamBad = 0;
      applyStreamLevelSoon();
      startAdaptLoop();
      if (pc.localDescription && ws?.readyState === 1) {
        pc.createOffer().then(async (o: any) => {
          o.sdp = sdpTransform(o.sdp);
          await pc.setLocalDescription(o);
          ws.send(JSON.stringify({ type: 'sdp', sdp: pc.localDescription }));
        }).catch(() => {});
      }
    }
  }
}
function stopHost() {
  // Full reset (Claude Phase 2): every timer/flag/call from this session
  // dies here, so a rescan starts clean instead of inheriting stale state.
  callGen++;
  clearInterval(adaptTimer); adaptTimer = null;
  clearInterval(keepaliveTimer); keepaliveTimer = null;
  clearInterval(heartbeatTimer); heartbeatTimer = null;
  try { activeCall?.close(); } catch {}
  activeCall = null;
  S.stream?.getTracks?.().forEach((t: any) => t.stop());
  S.stream = null; streamStarted = false; streamAcked = false;
  hostGameStarted = false; S.hostReady = false;
  streamLevel = startLevel(); streamGood = 0; streamBad = 0; tvStreamFps = 0;
  captureW = 0; captureH = 0; streamStartedAt = 0;
  (maybeStartStream as any)._tracked = false;
  (S as any).streamCapsVerified = false;
  $('hostFrame').src = 'about:blank';
  document.body.classList.remove('host');
  const hb = $('hostLoading'); if (hb) hb.hidden = true; hostStage = -1;
  toast('Back to remote');
}
let hostGameStarted = false;
function startHostGame() {
  if (hostGameStarted || !S.host) return;
  hostGameStarted = true;
  setStatus('Connected — loading LIGHTNING…', 'on');
  seedPhonePreset();
  // Smooth: game caches on PHONE only (TV never downloads in Smooth mode).
  try { navigator.storage?.persist?.(); } catch {}
  if ('serviceWorker' in navigator && location.protocol.startsWith('http'))
    navigator.serviceWorker.register(basePath + 'sw.js?v=2026-12-28.20', { scope: basePath, updateViaCache: 'none' })
      .then((reg) => (reg.active || navigator.serviceWorker.controller)?.postMessage({ type: 'download-game' })).catch(() => {});
  fitHostFrame();
  $('hostFrame').src = `${basePath}games/lightning/index.html?gamoxHost=1`;
  setTimeout(startHostStream, 4000);
}
if (q.get('host') === '1') {
  S.host = true;
  document.body.classList.add('host');
  setStatus('Connecting to TV…');
  setHostStage(0);
  // game iframe stays blank until markConnected() -> startHostGame()
  addEventListener('message', (ev: any) => {
    const m = ev.data; if (!m || (m.gamox !== 1 && m.lightning !== 1)) return;
    if (m.type === 'game-ready') { S.hostReady = true; if (S.connected) setStatus('Connected', 'on'); setHostStage(2); startHostStream(); }
    if (m.type === 'game-status') { S.streamStats = m; (S as any).hostMenuOpen = !!m.menuOpen; }
  });
  // retry stream call until TV receives it (call can race conn/game load)
  setInterval(() => { if (!hostGameStarted) return; if (!streamStarted) startHostStream(); else if (!streamAcked) maybeStartStream(); }, 4000);
}
(window as any).__preferH264 = preferH264;
(window as any).__phase3 = { fitHostFrame, handleStreamStats, applyCodecPrefs, startLevel };
navigator.serviceWorker?.addEventListener?.('message', (e: any) => {
  if (e.data?.type === 'download-progress' && S.host) {
    (S as any).download = e.data;
    if (hostStage < 3 && e.data.totalBytes)
      setHostStage(Math.max(hostStage, 1), e.data.complete ? 'Game ready on your phone ✓ — starting video…' :
        e.data.failed > 0 && (e.data.attempted ?? 0) >= e.data.total ? `Download incomplete — ${e.data.failed} file(s) failed. Check internet; retrying automatically…` :
        `Downloading LIGHTNING on your phone… ${(e.data.doneBytes/1048576).toFixed(0)} / ${(e.data.totalBytes/1048576).toFixed(0)} MB`);
  }
});

/* ---- Phone homepage remote (Vercel UI, real transport) ---- */
function remoteKey(key: string, mode?: string) {
  navigator.vibrate?.(8);
  if (key === 'play' || key === 'smooth') {
    const h = $('handoff'); if (h) { h.hidden = false; $('handoffStage').textContent = key==='smooth' ? 'Starting Smooth mode on your TV' : 'Starting the game on your TV'; }
  }
  sendGamoxMsg({ type: 'remote', key, mode });
}
document.querySelectorAll('[data-dir]').forEach((b:any)=>b.addEventListener('pointerdown',(e:any)=>{e.preventDefault();b.classList.add('held');remoteKey(b.dataset.dir);setTimeout(()=>b.classList.remove('held'),140);}));
document.querySelectorAll('[data-key]').forEach((b:any)=>b.addEventListener('pointerdown',(e:any)=>{e.preventDefault();remoteKey(b.dataset.key==='play'?'play':b.dataset.key);}));
$('quickPlay')?.addEventListener('pointerdown',(e:any)=>{e.preventDefault();remoteKey('play','tv');});
$('quickSmooth')?.addEventListener('pointerdown',(e:any)=>{e.preventDefault();remoteKey('smooth','host');});
$('handoffCancel')?.addEventListener('click',()=>{ $('handoff').hidden=true; });
const seg=$('seg');
function setSeg(mode:string){ if(!seg)return; seg.dataset.mode=mode; $('tabPad')?.classList.toggle('is-on',mode==='pad'); $('tabTouch')?.classList.toggle('is-on',mode==='touch'); $('pad').hidden=mode!=='pad'; $('touch').hidden=mode!=='touch'; }
$('tabPad')?.addEventListener('click',()=>setSeg('pad')); $('tabTouch')?.addEventListener('click',()=>setSeg('touch'));
let touchStart:any=null;
$('touch')?.addEventListener('pointerdown',(e:any)=>{touchStart={x:e.clientX,y:e.clientY,t:performance.now()};});
$('touch')?.addEventListener('pointermove',(e:any)=>{ if(!touchStart)return; const k=$('touchKnob'); if(k)k.style.transform=`translate(${Math.max(-46,Math.min(46,e.clientX-touchStart.x))}px,${Math.max(-46,Math.min(46,e.clientY-touchStart.y))}px)`; });
$('touch')?.addEventListener('pointerup',(e:any)=>{ if(!touchStart)return; const dx=e.clientX-touchStart.x,dy=e.clientY-touchStart.y; const k=$('touchKnob'); if(k)k.style.transform=''; touchStart=null; if(Math.hypot(dx,dy)<14)remoteKey('ok'); else remoteKey(Math.abs(dx)>Math.abs(dy)?(dx>0?'right':'left'):(dy>0?'down':'up')); });
$('panelExit')?.addEventListener('click',(e:any)=>{e.preventDefault();closePanel();$('exitModal').hidden=false;});
$('keepBtn')?.addEventListener('click',()=>{$('exitModal').hidden=true;});
document.querySelector('[data-exit-close]')?.addEventListener('click',()=>{$('exitModal').hidden=true;});
showView(view);
(window as any).__remote = { key: remoteKey, showView, view: () => view };
window.__setInput = (steer, thr, brk) => {
  setSteer(steer);
  setThrottle(thr);
  setBrake(brk);
};
window.__press = (a) => sendEvent(a, true);
window.__panel = {
  open: openPanel,
  close: closePanel,
  isOpen: () => panelWrap.classList.contains('open'),
};
