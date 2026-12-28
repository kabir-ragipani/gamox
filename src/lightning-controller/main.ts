/**
 * LIGHTNING phone controller — controller ONLY, never the game.
 * Input path: Pointer Events (multi-touch, coalesced) -> analog state ->
 * latest-wins send tick -> WebRTC DataChannel (PeerJS hosted, local WS
 * signalling + WebRTC on LAN) with MQTT internet-relay fallback for
 * hotspot / AP-isolation networks. Discrete actions are reliable events.
 */
import { encodeState, BUTTONS } from '../shared/protocol';
import { ICE_CONFIG } from '../shared/ice';
import { WHEEL_FULL_LOCK_DEG, steerFromWheelDeg } from '../shared/steering';
import { Relay, relayTopic } from '../shared/relay';
const $ = (id: string): any => document.getElementById(id);
const q = new URLSearchParams(location.search);
function setCarName(name: any) { const el = document.getElementById('carName'); if (el && name) el.textContent = 'Passo Volta · ' + name; }
if (q.get('car')) setCarName(q.get('car'));
const S = (window.__lightningCtrl = {
  connected: false,
  transport: null as string | null,
  sent: 0,
  eventsSent: 0,
  rate: 0,
  latencies: [] as number[],
  state: { steer: 0, throttle: 0, brake: 0, look: 0, buttons: 0 },
});
let seq = 0,
  ws: any = null,
  pc: any = null,
  stateCh: any = null,
  eventCh: any = null,
  peerConn: any = null,
  eventPeerConn: any = null,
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
function setStatus(text: any, cls: any = '') {
  if ($('statusText')) $('statusText').textContent = text;
  if ($('dot')) $('dot').className = 'dot ' + (cls || '');
}
function markConnected(t: any) {
  if (S.transport !== t) { S.latencies.length = 0; if ($('lat')) $('lat').textContent = '— ms'; }
  S.connected = true;
  S.transport = t;
  setStatus('Connected', 'on');
  $('joinBox').classList.remove('open');
  if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {});
  markDirty();
}
function markDisconnected() {
  if (S.transport === 'internet-relay' && relay?.open) { setStatus('Connected', 'on'); return; }
  S.connected = false;
  setStatus('Reconnecting…', 'off');
}
/* ---- internet relay fallback (hotspot / AP isolation / CGNAT) ---- */
let relay: Relay | null = null, relayTimer: any = null, lastRelayAt = 0;
function relaySecret() {
  return q.get('peer') || ((q.get('r') || '') + ':' + (q.get('t') || ''));
}
function scheduleRelay() {
  if (relay || relayTimer || !relaySecret()) return;
  relayTimer = setTimeout(startRelay, 10000); // direct grace: same-Wi-Fi ICE must win
}
async function startRelay() {
  relayTimer = null;
  if (relay || S.connected) return;
  setStatus('Connecting via internet…');
  const topic = await relayTopic(relaySecret());
  relay = new Relay(topic, 'phone', (m: any) => {
    if (m.k === 'ack') { if (!S.connected) markConnected('internet-relay'); }
    else if (m.k === 'car') setCarName(m.name);
    else if (m.k === 'pong') onPong(m.t);
  }, () => {
    (S as any).relayBroker = relay?.broker;
    relay?.send({ k: 'hello' }, 1);
    let n = 0;
    const iv = setInterval(() => {
      if (S.connected || ++n > 20) { clearInterval(iv); return; }
      relay?.send({ k: 'hello' }, 1);
    }, 1500);
  });
  relay.start();
}
function relaySend(m: any, qos: 0 | 1 = 0) { try { return relay?.send(m, qos); } catch { return false; } }
/* ---- input send: latest-wins, heartbeat ---- */
function sendNow() {
  const buf = encodeState({ seq: ++seq, tSend: Date.now() >>> 0, ...cur });
  if (stateCh?.readyState === 'open') {
    stateCh.send(buf);
    S.transport = 'webrtc';
  } else if (peerConn?.open) {
    peerConn.send(buf);
    S.transport = 'webrtc-peerjs';
  } else if (fallback && ws?.readyState === 1) {
    ws.send(JSON.stringify({ type: 'ws-input', data: btoa(String.fromCharCode(...new Uint8Array(buf))) }));
    S.transport = 'websocket-fallback';
  } else if (relay?.open) {
    const now = performance.now();
    if (now - lastRelayAt < 16) return;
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
setInterval(() => {
  if (dirty || performance.now() - lastSentAt > 33) sendNow();
}, 16);
function sendEvent(action: any, down: any = true) {
  const e = { action, down, seq: ++seq };
  if (eventCh?.readyState === 'open') eventCh.send(JSON.stringify({ type: 'event', event: e }));
  else if (eventPeerConn?.open) eventPeerConn.send({ type: 'event', event: e });
  else if (peerConn?.open) peerConn.send({ type: 'event', event: e });
  else if (fallback && ws?.readyState === 1) ws.send(JSON.stringify({ type: 'ws-event', event: e }));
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
function onPong(t: any) {
  const rtt = performance.now() - t;
  if (!(rtt >= 0 && rtt < 2000)) return;
  S.latencies.push(rtt);
  if (S.latencies.length > 10) S.latencies.shift();
  const a = [...S.latencies].sort((x, y) => x - y);
  const p50 = a[Math.floor(a.length / 2)], p95 = a[Math.floor(a.length * 0.95)];
  $('lat').textContent = `${p50.toFixed(0)} ms`;
  (S as any).p50 = p50; (S as any).p95 = p95;
}
/* ---- transport: local WS signalling + WebRTC, PeerJS cloud hosted ---- */
function connectWS(joinMsg: any) {
  scheduleRelay();
  try {
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/signal`);
  } catch {
    return startPeer();
  }
  let opened = false;
  ws.onopen = () => { opened = true; ws.send(JSON.stringify(joinMsg)); };
  ws.onerror = () => { if (!opened) startPeer(); };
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
        if (!S.connected) { fallback = true; markConnected('websocket-fallback'); }
      }, 3000);
    }
    if (m.type === 'join-error') {
      $('joinBox').classList.add('open');
      $('joinErr').textContent = 'Join failed — scan the QR code on the TV again.';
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
  };
  pc.onconnectionstatechange = () => {
    (S as any).pcState = pc.connectionState + '/' + pc.iceConnectionState;
    if (['disconnected', 'failed'].includes(pc.connectionState) && S.connected) fallback = true;
  };
  pc.createOffer().then(async (o: any) => {
    await pc.setLocalDescription(o);
    ws.send(JSON.stringify({ type: 'sdp', sdp: pc.localDescription }));
  });
}
let peerRetry = 0, peerRetryTimer: any = null, peerObj: any = null, peerGen = 0;
function schedulePeerRetry(why = '') {
  if (peerRetryTimer) return;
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
    setStatus('Scan TV QR', 'off');
    return;
  }
  if (!(S.connected && S.transport === 'internet-relay')) setStatus('Connecting…');
  scheduleRelay();
  const gen = ++peerGen;
  try { peerConn?.close(); } catch {}
  try { eventPeerConn?.close(); } catch {}
  eventPeerConn = null;
  try { peerObj?.destroy(); } catch {}
  peerConn = null;
  const peer = new Peer(undefined, { debug: 0, config: ICE_CONFIG });
  peerObj = peer;
  const alive = () => gen === peerGen && !peer.destroyed;
  const openTimer = setTimeout(() => {
    if (alive() && !(S.connected && S.transport !== 'internet-relay')) {
      try { peer.destroy(); } catch {}
      if (!S.connected) markDisconnected();
      schedulePeerRetry('timeout');
    }
  }, 12000);
  peer.on('disconnected', () => { if (alive()) { try { peer.reconnect(); } catch {} } });
  peer.on('open', () => {
    if (!alive()) return;
    const conn = peer.connect(peerId, { reliable: false, label: 'lightning-state' });
    peerConn = conn;
    try {
      eventPeerConn = peer.connect(peerId, { reliable: true, label: 'lightning-events' });
      eventPeerConn.on('data', (m: any) => { if (m?.type === 'pong') onPong(m.t); if (m?.type === 'car') setCarName(m.name); });
      eventPeerConn.on('error', () => {});
    } catch {}
    const connTimer = setTimeout(() => {
      if (alive() && !conn.open) {
        try { peer.destroy(); } catch {}
        if (!S.connected) markDisconnected();
        schedulePeerRetry('no-answer');
      }
    }, 9000);
    conn.on('open', () => {
      clearTimeout(openTimer); clearTimeout(connTimer);
      if (!alive()) return;
      peerRetry = 0;
      try { conn.send({ type: 'hello' }); } catch {}
      markConnected('webrtc-peerjs');
    });
    conn.on('data', (m: any) => {
      if (m?.type === 'pong') onPong(m.t);
      if (m?.type === 'car') setCarName(m.name);
    });
    conn.on('close', () => { clearTimeout(connTimer); if (alive()) { markDisconnected(); schedulePeerRetry(); } });
    conn.on('error', () => { clearTimeout(connTimer); if (alive()) { markDisconnected(); schedulePeerRetry(); } });
  });
  peer.on('error', (e: any) => {
    if (!alive()) return;
    clearTimeout(openTimer);
    try { peer.destroy(); } catch {}
    markDisconnected();
    schedulePeerRetry(e.type);
  });
}
if (q.get('r') && q.get('t')) connectWS({ type: 'join-room', code: q.get('r'), token: q.get('t') });
else if (q.get('peer')) startPeer();
else $('joinBox').classList.add('open');
// No typed-code join: static hosting has no signalling server; QR scan only.
/* ---- visuals ---- */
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
      const out = (pcts[k] as HTMLElement).querySelector('[data-out]');
      if (out) out.textContent = String(Math.round(cur[k] * 100));
      else (pcts[k] as HTMLElement).textContent = Math.round(cur[k] * 100) + '%';
    }
}
/* ---- steering: rotational drag, spring return, tilt ---- */
let tiltMode = false,
  tiltCenter: any = null,
  wheelDeg = 0,
  springing = false;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/* ---- player preferences: saved on this phone, applied instantly ---- */
type CtrlCfg = { steer: number; pedal: number; size: 's' | 'm' | 'l'; hand: 'left' | 'right'; tilt: boolean };
const CFG_KEY = 'lightning:controller';
const DEFAULT_CFG: CtrlCfg = { steer: 1, pedal: 1, size: 'm', hand: 'right', tilt: false };
function loadCfg(): CtrlCfg {
  try {
    const raw = JSON.parse(localStorage.getItem(CFG_KEY) || '{}');
    const steer = Number(raw.steer), pedal = Number(raw.pedal);
    return {
      steer: steer >= 0.5 && steer <= 1.5 ? steer : 1,
      pedal: pedal >= 0.5 && pedal <= 1.5 ? pedal : 1,
      size: ['s', 'm', 'l'].includes(raw.size) ? raw.size : 'm',
      hand: ['left', 'right'].includes(raw.hand) ? raw.hand : 'right',
      tilt: raw.tilt === true,
    };
  } catch {
    return { ...DEFAULT_CFG };
  }
}
let cfg: CtrlCfg = loadCfg();
function saveCfg() {
  try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch {}
}
function syncTiltUI() {
  const chip = $('tiltChip');
  if (chip) {
    chip.classList.toggle('on', tiltMode);
    chip.setAttribute('aria-pressed', String(tiltMode));
    chip.setAttribute('aria-checked', String(tiltMode));
  }
  $('ctrl')?.setAttribute('data-tilt', tiltMode ? 'on' : 'off');
  $('tuneTilt')?.setAttribute('aria-pressed', String(tiltMode));
  $('tuneDrag')?.setAttribute('aria-pressed', String(!tiltMode));
  const v = $('steerModeVal');
  if (v) v.textContent = tiltMode ? 'Tilt phone' : 'Drag wheel';
}
function applyCfg() {
  const ctrl = $('ctrl');
  ctrl?.setAttribute('data-hand', cfg.hand);
  ctrl?.setAttribute('data-pedal-size', cfg.size);
  for (const [id, val] of [['tuneSteer', cfg.steer], ['tunePedal', cfg.pedal]] as const) {
    const el = $(id) as HTMLInputElement | null;
    if (!el) continue;
    el.value = String(Math.round(val * 100));
    el.style.setProperty('--p', (((val - 0.5) / 1) * 100).toFixed(1) + '%');
  }
  const sv = $('steerVal'), pv = $('pedalVal');
  if (sv) sv.textContent = cfg.steer.toFixed(2) + '×';
  if (pv) pv.textContent = cfg.pedal.toFixed(2) + '×';
  document.querySelectorAll('.tune-opt[data-hand]').forEach((b: any) => b.setAttribute('aria-pressed', String(b.dataset.hand === cfg.hand)));
  document.querySelectorAll('.tune-opt[data-size]').forEach((b: any) => b.setAttribute('aria-pressed', String(b.dataset.size === cfg.size)));
  const hv = $('handVal'), zv = $('sizeVal');
  if (hv) hv.textContent = cfg.hand === 'left' ? 'Wheel right' : 'Wheel left';
  if (zv) zv.textContent = cfg.size === 's' ? 'Small' : cfg.size === 'l' ? 'Large' : 'Medium';
  syncTiltUI();
}
function applySteer() {
  // Untouched wheel is exactly 0; sensitivity scales toward full lock.
  cur.steer = clamp(steerFromWheelDeg(wheelDeg) * cfg.steer, -1, 1);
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
  try { wheelEl.setPointerCapture(e.pointerId); } catch {}
  fullscreenOnce();
});
wheelEl.addEventListener('pointermove', (e: any) => {
  if (e.pointerId !== wheelPointer || tiltMode) return;
  const evs = e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e];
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
async function setTilt(on: boolean, ask = true) {
  if (on === tiltMode) { syncTiltUI(); return; }
  if (on) {
    if (ask && typeof DeviceOrientationEvent !== 'undefined' && (DeviceOrientationEvent as any).requestPermission) {
      try {
        if ((await (DeviceOrientationEvent as any).requestPermission()) !== 'granted') {
          toast('Tilt permission denied');
          syncTiltUI();
          return;
        }
      } catch {
        syncTiltUI();
        return;
      }
    }
    tiltMode = true;
    tiltCenter = null;
  } else {
    tiltMode = false;
    setSteer(0);
  }
  cfg.tilt = tiltMode;
  saveCfg();
  syncTiltUI();
  if (tiltMode) {
    if (ask) toast('Tilt steering on — hold phone like a wheel');
    fullscreenOnce();
  }
}
$('tiltChip').onclick = () => setTilt(!tiltMode);
$('tiltChip').addEventListener('pointerdown', (e: any) => e.stopPropagation());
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
    (cur as any)[key] = clamp(v * cfg.pedal, 0, 1);
    markDirty();
  };
  const fromEvent = (e: any) => {
    const r = el.getBoundingClientRect();
    // Press anywhere = strong pedal; slide to top for 100%, bottom >=85%.
    set(clamp(0.85 + 0.15 * (1.12 - ((e.clientY - r.top) / r.height) * 1.24), 0.85, 1));
  };
  el.addEventListener('pointerdown', (e: any) => {
    pid = e.pointerId;
    try { el.setPointerCapture(pid); } catch {}
    fromEvent(e);
    navigator.vibrate?.(8);
    fullscreenOnce();
  });
  el.addEventListener('pointermove', (e: any) => {
    if (e.pointerId !== pid) return;
    const evs = e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e];
    fromEvent(evs[evs.length - 1]);
  });
  const end = (e: any) => {
    if (e.pointerId === pid) { pid = null; set(0); }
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
    if (b.dataset.act === 'exitGame') $('exitModal').hidden = true;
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
  // Panel may shift under the finger while scrolling into place; a tap that
  // ends off the button must still fire (scroll gestures move >12px, taps don't).
  addEventListener('pointerup', up);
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
$('panelExit')?.addEventListener('click', (e: any) => {
  e.preventDefault();
  closePanel();
  $('exitModal').hidden = false;
});
$('keepBtn')?.addEventListener('click', () => { $('exitModal').hidden = true; });
document.querySelector('[data-exit-close]')?.addEventListener('click', () => { $('exitModal').hidden = true; });
function goFullscreen() {
  if (document.fullscreenElement) return;
  document.documentElement.requestFullscreen?.({ navigationUI: 'hide' } as any).catch(() => {});
  (screen.orientation as any)?.lock?.('landscape').catch(() => {});
}
function fullscreenOnce() { goFullscreen(); }
$('fsBtn').addEventListener('pointerdown', (e: any) => {
  e.preventDefault();
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else goFullscreen();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    cur.steer = cur.throttle = cur.brake = cur.buttons = 0;
    wheelDeg = 0;
    markDirty();
    sendNow();
  }
});
addEventListener('contextmenu', (e: any) => e.preventDefault(), { capture: true });
addEventListener('dragstart', (e: any) => e.preventDefault(), { capture: true });
addEventListener('selectstart', (e: any) => e.preventDefault(), { capture: true });
/* ---- controller setup sheet ---- */
const tuneSheet = $('tuneSheet');
function openTune() {
  closePanel();
  applyCfg();
  tuneSheet.classList.add('open');
  tuneSheet.setAttribute('aria-hidden', 'false');
  $('tuneBtn').setAttribute('aria-expanded', 'true');
}
function closeTune() {
  tuneSheet.classList.remove('open');
  tuneSheet.setAttribute('aria-hidden', 'true');
  $('tuneBtn').setAttribute('aria-expanded', 'false');
}
$('tuneBtn').addEventListener('pointerdown', (e: any) => {
  e.preventDefault();
  tuneSheet.classList.contains('open') ? closeTune() : openTune();
  fullscreenOnce();
});
$('tuneBackdrop').addEventListener('pointerdown', closeTune);
$('tuneClose').addEventListener('pointerdown', (e: any) => {
  e.preventDefault();
  closeTune();
});
$('tuneSteer').addEventListener('input', (e: any) => {
  cfg.steer = clamp(Number(e.target.value) / 100, 0.5, 1.5);
  saveCfg();
  applyCfg();
});
$('tunePedal').addEventListener('input', (e: any) => {
  cfg.pedal = clamp(Number(e.target.value) / 100, 0.5, 1.5);
  saveCfg();
  applyCfg();
});
$('tuneDrag').addEventListener('click', () => setTilt(false));
$('tuneTilt').addEventListener('click', () => setTilt(true));
document.querySelectorAll('.tune-opt[data-hand]').forEach((b: any) =>
  b.addEventListener('click', () => {
    cfg.hand = b.dataset.hand === 'left' ? 'left' : 'right';
    saveCfg();
    applyCfg();
    navigator.vibrate?.(6);
  }),
);
document.querySelectorAll('.tune-opt[data-size]').forEach((b: any) =>
  b.addEventListener('click', () => {
    cfg.size = b.dataset.size === 'l' ? 'l' : b.dataset.size === 's' ? 's' : 'm';
    saveCfg();
    applyCfg();
    navigator.vibrate?.(6);
  }),
);
$('tuneReset').addEventListener('click', () => {
  cfg = { ...DEFAULT_CFG };
  saveCfg();
  setTilt(false);
  applyCfg();
  toast('Controller setup reset');
});
applyCfg();
if (cfg.tilt) {
  const needsAsk = typeof DeviceOrientationEvent !== 'undefined' && (DeviceOrientationEvent as any).requestPermission;
  if (!needsAsk) setTilt(true, false);
  else {
    // iOS only grants motion access from a gesture: ask on the first touch.
    const askOnce = () => {
      removeEventListener('pointerdown', askOnce, true);
      if (cfg.tilt) setTilt(true, true);
    };
    addEventListener('pointerdown', askOnce, true);
  }
}
Object.defineProperty(window.__lightningCtrl, 'cfg', { get: () => cfg });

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
