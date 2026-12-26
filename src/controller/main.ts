/**
 * GAMOX Strada phone controller.
 *
 * Architecture (no build step — GitHub Pages serves these ES modules as-is):
 *   controller.js  this file: input capture, panel UI, transport
 *   controller.css all controller styles
 *   ../../packages/protocol/protocol.js  shared binary input protocol
 *   ../../packages/bridge/strada-bridge.js  TV-side virtual gamepad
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
});
let seq = 0,
  ws: any = null,
  pc: any = null,
  stateCh: any = null,
  eventCh: any = null,
  peerConn: any = null,
  fallback = false;
const cur = S.state;
let dirty = true,
  lastSentAt = 0;
const sentWindow: number[] = [];
function toast(m: any) {
  const t = $('toast');
  t.textContent = m;
  t.classList.add('show');
  clearTimeout((toast as any)._t);
  (toast as any)._t = setTimeout(() => t.classList.remove('show'), 3200);
}
function setStatus(text: any, cls: any = '') {
  $('statusText').textContent = text;
  $('dot').className = cls || '';
}
function markConnected(t: any) {
  S.connected = true;
  S.transport = t;
  setStatus('Connected', 'on');
  $('joinBox').classList.remove('open');
  if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {});
  dirty = true;
}
function markDisconnected() {
  S.connected = false;
  setStatus('Reconnecting…', 'off');
}
/* ---- input send: rAF-batched, latest-wins, 50 ms heartbeat ---- */
function sendNow() {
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
  if (dirty || performance.now() - lastSentAt > 50) sendNow();
}, 16);
function sendEvent(action: any, down: any = true) {
  const e = { action, down, seq: ++seq };
  if (eventCh?.readyState === 'open') eventCh.send(JSON.stringify({ type: 'event', event: e }));
  else if (peerConn?.open) peerConn.send({ type: 'event', event: e });
  else if (fallback && ws?.readyState === 1)
    ws.send(JSON.stringify({ type: 'ws-event', event: e }));
  S.eventsSent++;
}
setInterval(() => {
  const t = performance.now();
  if (eventCh?.readyState === 'open') eventCh.send(JSON.stringify({ type: 'ping', t }));
  else if (peerConn?.open) peerConn.send({ type: 'ping', t });
  else if (fallback && ws?.readyState === 1) ws.send(JSON.stringify({ type: 'echo', t }));
}, 500);
function onPong(t: any) {
  const rtt = performance.now() - t;
  S.latencies.push(rtt);
  if (S.latencies.length > 240) S.latencies.shift();
  const a = [...S.latencies].sort((x, y) => x - y);
  const p50 = a[Math.floor(a.length / 2)],
    p95 = a[Math.floor(a.length * 0.95)];
  $('lat').textContent = `${p50.toFixed(0)} ms`;
  if (S.latencies.length % 10 === 0) {
    const msg = { type: 'stats', p50, p95, n: a.length, transport: S.transport };
    if (peerConn?.open) peerConn.send(msg);
    else if (ws?.readyState === 1) ws.send(JSON.stringify(msg));
  }
}
/* ---- transport: local WS signalling + WebRTC, PeerJS cloud fallback ---- */
function connectWS(joinMsg: any) {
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
    if (m.type === 'sdp' && pc) await pc.setRemoteDescription(m.sdp);
    if (m.type === 'ice' && pc && m.candidate) {
      try {
        await pc.addIceCandidate(m.candidate);
      } catch {}
    }
    if (m.type === 'peer-disconnected') markDisconnected();
  };
}
function setupPC() {
  pc = new RTCPeerConnection({ iceServers: [] });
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
    if (['disconnected', 'failed'].includes(pc.connectionState) && S.connected) fallback = true;
  };
  pc.createOffer().then(async (o: any) => {
    await pc.setLocalDescription(o);
    ws.send(JSON.stringify({ type: 'sdp', sdp: pc.localDescription }));
  });
}
let peerRetry = 0, peerRetryTimer: any = null;
function schedulePeerRetry(why = '') {
  if (peerRetryTimer) return;
  const wait = Math.min(2 + peerRetry * 2, 10);
  peerRetry++;
  let left = wait;
  setStatus(`Reconnecting in ${left}s${why ? ' (' + why + ')' : ''}…`, 'off');
  const tick = () => {
    left--;
    if (left > 0) { setStatus(`Reconnecting in ${left}s…`, 'off'); peerRetryTimer = setTimeout(tick, 1000); }
    else { peerRetryTimer = null; setStatus('Connecting…'); startPeer(); }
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
  setStatus('Connecting…');
  const peer = new Peer(undefined, { debug: 0 });
  peer.on('open', () => {
    // reliable:false = unordered channel: analog state is latest-wins (TV drops
    // stale seq), so no head-of-line blocking behind a retransmit.
    peerConn = peer.connect(peerId, { reliable: false });
    peerConn.on('open', () => { peerRetry = 0; markConnected('webrtc-peerjs'); });
    peerConn.on('data', (m: any) => {
      if (m?.type === 'pong') onPong(m.t);
    });
    peerConn.on('close', () => { markDisconnected(); schedulePeerRetry(); });
    peerConn.on('error', () => { markDisconnected(); schedulePeerRetry(); });
  });
  peer.on('error', (e: any) => {
    // transient (peer-unavailable while TV page reloads etc.): retry, don't dead-end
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
    wheelEl.style.transform = `rotate(${cur.steer * 115}deg)`;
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
  const v = clamp(wheelDeg / 115, -1, 1);
  cur.steer = Math.abs(v) < 0.02 ? 0 : Math.sign(v) * Math.pow(Math.abs(v), 1.12);
  dirty = true;
}
function setSteer(v: any) {
  wheelDeg = clamp(v, -1, 1) * 115;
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
    wheelDeg = clamp(wheelDeg + (d * 180) / Math.PI, -115, 115);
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
    $('tiltChip').setAttribute('aria-pressed', 'false');
    setSteer(0);
    $('steerHint').textContent = 'DRAG WHEEL TO STEER';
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
  $('tiltChip').setAttribute('aria-pressed', 'true');
  $('steerHint').textContent = 'TILT PHONE TO STEER';
  toast('Tilt steering on — hold phone like a wheel');
  fullscreenOnce();
};
addEventListener('deviceorientation', (e: any) => {
  if (!tiltMode) return;
  const angle = screen.orientation?.angle ?? 0;
  const v = angle === 90 ? e.beta : angle === 270 ? -e.beta : e.gamma;
  if (v === null || v === undefined) return;
  if (tiltCenter === null) tiltCenter = v;
  setSteer(clamp((v - tiltCenter) / 30, -1, 1));
});
/* ---- pedals: analog, multi-touch, coalesced ---- */
function pedal(el: any, key: any) {
  let pid: any = null;
  const set = (v: number) => {
    (cur as any)[key] = clamp(v, 0, 1);
    dirty = true;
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
    dirty = true;
    if (name === 'handbrake') sendEvent('handbrake', true);
    navigator.vibrate?.(name === 'handbrake' ? 18 : 10);
    fullscreenOnce();
  };
  const up = () => {
    if (!b.classList.contains('held')) return;
    b.classList.remove('held');
    cur.buttons &= ~(BUTTONS as any)[name];
    dirty = true;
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
$('panelCloseTop').addEventListener('pointerdown', (e: any) => {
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
$('panelFs').addEventListener('pointerdown', (e: any) => { e.preventDefault(); toggleFullscreen(); });
document.addEventListener('fullscreenchange', () => {
  $('fsBtn').textContent = document.fullscreenElement ? '⛶' : '⛶';
  $('fsBtn').style.opacity = document.fullscreenElement ? '.55' : '1';
  if (!document.fullscreenElement) toast('Tap ⛶ for fullscreen controller');
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    cur.steer = cur.throttle = cur.brake = cur.buttons = 0;
    wheelDeg = 0;
    dirty = true;
    sendNow();
  }
});
// Long-press must NEVER open Chrome's context menu / callout on a controller.
addEventListener('contextmenu', (e: any) => e.preventDefault(), { capture: true });
addEventListener('dragstart', (e: any) => e.preventDefault(), { capture: true });
addEventListener('selectstart', (e: any) => e.preventDefault(), { capture: true });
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
