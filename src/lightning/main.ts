/**
 * LIGHTNING lobby inside GAMOX (TV/laptop console): homepage + QR pairing + game launch.
 * TV/laptop renders the game; the phone is controller only. Pairing reuses the
 * proven phone-controller transport design: PeerJS cloud signalling + WebRTC
 * DataChannel hosted, local WS signalling on LAN, MQTT internet-relay
 * fallback for hotspot / AP-isolation networks.
 */
import { decodeState } from '../shared/protocol';
import { ICE_CONFIG } from '../shared/ice';
import { Relay, relayTopic } from '../shared/relay';
const $ = (id: string): any => document.getElementById(id);
const VERSION = '2026-12-28.20'; // GAMOX build; LIGHTNING game 2026-12-28.7 + general fixes
// Base path of the GAMOX deployment (domain root or GitHub Pages subpath).
const basePath = location.pathname
  .replace(/apps\/lightning\/?(index\.html)?$/, '')
  .replace(/index\.html$/, '');
// 4 selectable cars (0-2 originals + 3 TEMPEST R); models 3-5 lite are NPC traffic.
// Thumbnails are real in-game garage captures (docs/screenshots/CAPTURE.md).
const CARS = [
  { id: 1, index: '01', name: 'APEX R', art: 'apex', cls: 'Naturally aspirated V10', hp: 702, top: 335, desc: 'Sharp steering, huge grip, respect required.' },
  { id: 0, index: '02', name: 'VOLT GT', art: 'volt', cls: 'Twin-turbo flat six', hp: 518, top: 305, desc: 'Balanced and confident — the perfect first drive.' },
  { id: 2, index: '03', name: 'BLAZE RS', art: 'blaze', cls: 'Turbocharged V6', hp: 362, top: 278, desc: 'Lightweight 1982 classic — made for handbrake turns.' },
  { id: 3, index: '04', name: 'TEMPEST R', art: 'tempest', cls: 'Tempest V8 coupe', hp: 790, top: 362, desc: 'Fastest car in LIGHTNING, with extra-smooth control.', tag: 'Fastest' },
];
const MODES: Record<string, string> = { drive: 'Free drive', race: 'Grand Prix', trial: 'Time trial' };
type GameMode = 'drive' | 'race' | 'trial';
interface Settings { quality: string; traffic: string; sound: string; steer: number; car: number; mode: GameMode }
function loadSettings(): Settings {
  const base: Settings = { quality: 'auto', traffic: 'medium', sound: 'on', steer: 1, car: 1, mode: 'drive' };
  try {
    const saved = { ...base, ...JSON.parse(localStorage.getItem('lightning:settings') || '{}') };
    if (!(saved.mode in MODES)) saved.mode = 'drive';
    if (!CARS.some((c) => c.id === Number(saved.car))) saved.car = 1;
    return saved;
  } catch {
    return base;
  }
}
const settings = loadSettings();
function saveSettings() {
  try { localStorage.setItem('lightning:settings', JSON.stringify(settings)); } catch {}
}
const S = (window.__lightning = {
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
  lastInputAt: 0,
  launchedAt: 0,
  loadMs: 0,
  perf: null as any,
  cacheHit: 0,
  cacheTotal: 0,
  peerId: null as string | null,
  version: VERSION,
});
let toastTimer: any;
function toast(m: any) {
  const t = $('toast');
  t.textContent = m;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 3400);
}
/* ---- panels ---- */
function openPanel(id: string) {
  document.querySelectorAll('.panel-overlay.open').forEach((o) => o.classList.remove('open'));
  $(id)?.classList.add('open');
  syncSettingsUI();
}
function closePanels() {
  document.querySelectorAll('.panel-overlay.open').forEach((o) => o.classList.remove('open'));
}
document.querySelectorAll('[data-open]').forEach((b: any) =>
  b.addEventListener('click', () => openPanel(b.dataset.open)),
);
document.querySelectorAll('[data-close]').forEach((b: any) =>
  b.addEventListener('click', closePanels),
);
document.querySelectorAll('.panel-overlay').forEach((o: any) =>
  o.addEventListener('pointerdown', (e: any) => { if (e.target === o) closePanels(); }),
);
function backToGamox() { location.href = basePath + 'apps/tv/'; }
$('gamoxBack')?.addEventListener('click', backToGamox);
addEventListener('keydown', (e: any) => {
  if (e.key === 'Escape') {
    const panelOpen = document.querySelector('.panel-overlay.open');
    const pairOpen = $('pairOverlay')?.classList.contains('open');
    closePanels();
    if (!S.gameOpen) $('pairOverlay')?.classList.remove('open');
    if (S.gameOpen && document.activeElement !== $('gameFrame')) closeGame();
    else if (!S.gameOpen && !panelOpen && !pairOpen) backToGamox();
  }
});
/* ---- cars & modes ---- */
const carArt = (c: (typeof CARS)[number]) => `${basePath}assets/art/cars/${c.art}.webp`;
function renderRail() {
  $('carRail').innerHTML = CARS.map((c) => {
    const on = settings.car === c.id;
    return `<button class="car-card${on ? ' is-on' : ''}" data-car="${c.id}" type="button" role="radio" aria-checked="${on}" aria-label="${c.name} — ${c.hp} hp, ${c.top} km/h">
      <span class="car-thumb"><img src="${carArt(c)}" alt="" width="640" height="360" loading="eager" decoding="async"></span>
      <span class="car-index">${c.index}</span>${c.tag ? `<span class="car-tag">${c.tag}</span>` : ''}
      <span class="car-meta"><span class="car-name">${c.name}</span>
        <span class="car-specs"><b>${c.hp}</b> hp<i></i><b>${c.top}</b> km/h</span></span>
    </button>`;
  }).join('');
  const cur = CARS.find((c) => c.id === settings.car) || CARS[0];
  const hint = $('carHint');
  if (hint) hint.textContent = `${cur.name} · ${cur.hp} hp · ${cur.top} km/h`;
}
function renderGarage() {
  $('carGrid').innerHTML = CARS.map((c) => {
    const on = settings.car === c.id;
    return `<button class="car-card car-card--full${on ? ' is-on' : ''}" data-car="${c.id}" type="button" aria-pressed="${on}" aria-label="${c.name} — ${c.hp} hp, ${c.top} km/h">
      <span class="car-thumb"><img src="${carArt(c)}" alt="${c.name} on the Passo Volta coast road" width="640" height="360" loading="lazy" decoding="async">${c.tag ? `<span class="car-tag">${c.tag}</span>` : ''}</span>
      <span class="car-body">
        <span class="car-kicker">${c.index} · ${c.cls}</span>
        <span class="car-name">${c.name}</span>
        <span class="car-stats"><span><b>${c.hp}</b> hp</span><span><b>${c.top}</b> km/h</span></span>
        <span class="car-desc">${c.desc}</span>
        <span class="car-check">● On the start line</span>
      </span>
    </button>`;
  }).join('');
}
function renderModes() {
  document.querySelectorAll('[data-mode]').forEach((b: any) => {
    const on = b.dataset.mode === settings.mode;
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-checked', String(on));
  });
  const sub = $('playMode');
  if (sub) sub.textContent = MODES[settings.mode] || MODES.drive;
}
function selectCar(id: number) {
  if (!CARS.some((c) => c.id === id)) return;
  settings.car = id;
  saveSettings();
  sendCarToPhone();
  renderRail();
  renderGarage();
  toast(`${(CARS.find((c) => c.id === id) || CARS[0]).name} selected`);
}
function bindCars() {
  document.querySelectorAll('[data-car]').forEach((b: any) =>
    b.addEventListener('click', () => selectCar(Number(b.dataset.car))),
  );
}
function renderCars() {
  renderRail();
  renderGarage();
  renderModes();
  bindCars();
}
renderCars();
document.querySelectorAll('[data-mode]').forEach((b: any) =>
  b.addEventListener('click', () => {
    const mode = b.dataset.mode as GameMode;
    if (!(mode in MODES)) return;
    settings.mode = mode;
    saveSettings();
    renderModes();
  }),
);
/* ---- settings ---- */
function syncSettingsUI() {
  const map: [string, string][] = [
    ['setQuality', settings.quality],
    ['setTraffic', settings.traffic],
    ['setSound', settings.sound],
    ['setSteer', String(settings.steer)],
  ];
  for (const [id, val] of map)
    document.querySelectorAll(`#${id} button`).forEach((b: any) =>
      b.classList.toggle('on', b.dataset.value === val),
    );
  $('setVersion').textContent = VERSION;
  $('settingsConnText').textContent = S.connected ? 'Connected' : 'Not connected';
}
function bindSeg(id: string, apply: (v: string) => void) {
  document.querySelectorAll(`#${id} button`).forEach((b: any) =>
    b.addEventListener('click', () => {
      apply(b.dataset.value);
      saveSettings();
      syncSettingsUI();
      toast('Saved — applies on your next drive');
    }),
  );
}
bindSeg('setQuality', (v) => (settings.quality = v));
bindSeg('setTraffic', (v) => (settings.traffic = v));
bindSeg('setSound', (v) => (settings.sound = v));
bindSeg('setSteer', (v) => (settings.steer = Number(v)));
syncSettingsUI();
/* ---- pairing / transport ---- */
let ws: any = null,
  pc: any = null,
  peer: any = null,
  peerConn: any = null,
  lastSeq = -1,
  launchTimer: any = null,
  zeroed = false,
  pausedByFailsafe = false;
let relay: Relay | null = null;
let sessionEpoch = 0;
function resetSessionSeq() { lastSeq = -1; sessionEpoch++; (S as any).sessionEpoch = sessionEpoch; }
function relaySend(m: any, qos: 0 | 1 = 0) { try { relay?.send(m, qos); } catch {} }
let relayTimer: any = null;
function scheduleRelay(roomSecret: string) {
  // Direct WebRTC/WS is the fast path; only open the internet relay if the
  // phone has not connected in 6s (hotspot / AP-isolation fallback).
  clearTimeout(relayTimer);
  relayTimer = setTimeout(() => { if (!S.connected) startRelay(roomSecret); }, 6000);
}
async function startRelay(roomSecret: string) {
  try { relay?.close(); } catch {}
  const topic = await relayTopic(roomSecret);
  relay = new Relay(topic, 'tv', onRelayMessage, () => { (S as any).relayBroker = relay?.broker; });
  relay.start();
}
function onRelayMessage(m: any) {
  if (!m) return;
  if (m.k === 'hello') {
    if (!S.connected) resetSessionSeq();
    relaySend({ k: 'ack' }, 1);
    if (!S.connected) markConnected('internet-relay');
  } else if (m.k === 's') {
    const d = m.d;
    applyState({ seq: d[0], steer: d[1], throttle: d[2], brake: d[3], look: 0, buttons: d[4] }, 'internet-relay');
  } else if (m.k === 'event') applyEvent(m.event, 'internet-relay');
  else if (m.k === 'ping') relaySend({ k: 'pong', t: m.t });
}
// Explicit index.html so the QR URL resolves on every static host.
const controllerBase = `${location.origin}${basePath}apps/lightning-controller/index.html`;
function setPhoneStatus(c: any) {
  S.connected = c;
  $('phoneTitle').textContent = c ? 'Phone connected' : 'Phone wheel';
  $('phoneSub').textContent = c ? 'Controller ready' : 'Free · scan to connect';
  $('phoneState').dataset.connected = String(!!c);
  syncSettingsUI();
}
function consoleStatus(msg: any) { const el = $('pairStatus'); if (el) el.innerHTML = msg; }
function showQR(url: any, code: any) {
  S.url = url + (url.includes('?') ? '&' : '?') + 'car=' + encodeURIComponent((CARS.find((c) => c.id === settings.car) || CARS[0]).name);
  S.code = code;
  url = S.url;
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  $('qr').innerHTML = qr.createSvgTag({ cellSize: 6, margin: 8 });
  $('pairStatus').innerHTML = '<span class="warn">Waiting for your phone…</span>';
}
function openPairing() {
  closePanels();
  $('pairOverlay').classList.add('open');
  startGameDownload(); // download ONLY on Play, never on homepage visit
  if (S.connected) {
    // Phone already connected (Play again after Exit): launch straight in.
    markConnected(S.transport || 'webrtc-peerjs');
    return;
  }
  if (peer && !peer.destroyed && S.peerId && S.url) {
    showQR(S.url, S.code);
    return;
  }
  consoleStatus('Creating room…');
  const isLocal =
    location.hostname === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(location.hostname);
  if (!isLocal || new URLSearchParams(location.search).get('peer') === '1') return startPeerHost();
  try {
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/signal`);
  } catch {
    return startPeerHost();
  }
  let opened = false;
  ws.onopen = () => {
    opened = true;
    ws.send(JSON.stringify({ type: 'create-room', game: 'lightning' }));
  };
  ws.onerror = () => { if (!opened) startPeerHost(); };
  ws.onmessage = async (ev: any) => {
    const m = JSON.parse(ev.data);
    if (m.type === 'room-created') {
      scheduleRelay(m.code + ':' + m.token);
      showQR(`${controllerBase}?r=${m.code}&t=${m.token}`, m.code);
    }
    if (m.type === 'phone-joined') {
      resetSessionSeq();
      $('pairStatus').innerHTML = '<span class="ok">Phone joined — connecting…</span>';
      setupPC();
      setTimeout(() => { if (!S.connected) markConnected('websocket-fallback'); }, 3200);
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
      if (pc.remoteDescription) { try { await pc.addIceCandidate(m.candidate); } catch {} }
      else pendingIce.push(m.candidate);
    }
    if (m.type === 'ws-input') {
      const bin = Uint8Array.from(atob(m.data), (c) => c.charCodeAt(0));
      applyState(decodeState(bin.buffer), 'websocket-fallback');
    }
    if (m.type === 'ws-event') applyEvent(m.event, 'websocket-fallback');
    if (m.type === 'peer-disconnected') onPhoneGone();
  };
}
function startPeerHost() {
  if (typeof Peer === 'undefined') {
    $('pairStatus').innerHTML = '<span class="warn">Signalling unavailable in this browser.</span>';
    return;
  }
  try { peer?.destroy(); } catch {}
  const code = Array.from(
    { length: 4 },
    () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)],
  ).join('');
  const id = 'lightning-' + code.toLowerCase() + '-' + Math.random().toString(36).slice(2, 10);
  peer = new Peer(id, { debug: 0, config: ICE_CONFIG });
  scheduleRelay(id);
  S.peerId = id;
  peer.on('open', () => showQR(`${controllerBase}?peer=${id}`, code));
  peer.on('disconnected', () => { try { if (!peer.destroyed) peer.reconnect(); } catch {} });
  peer.on('connection', (conn: any) => {
    if (conn.label === 'lightning-events') {
      conn.on('data', (m: any) => {
        if (m?.type === 'ping') conn.send({ type: 'pong', t: m.t });
        else if (m?.type === 'event') applyEvent(m.event, 'webrtc-peerjs');
      });
      conn.on('error', () => {});
      return;
    }
    const oldConn = peerConn;
    resetSessionSeq();
    peerConn = conn;
    if (oldConn && oldConn !== conn) { try { oldConn.close(); } catch {} }
    conn.on('open', () => markConnected('webrtc-peerjs'));
    conn.on('error', () => { if (peerConn === conn) { peerConn = null; onPhoneGone(); } });
    conn.on('data', (m: any) => {
      if (!m) return;
      if (m instanceof ArrayBuffer || ArrayBuffer.isView(m))
        applyState(
          decodeState(m instanceof ArrayBuffer ? m : (m.buffer as ArrayBuffer).slice(m.byteOffset, m.byteOffset + m.byteLength)),
          'webrtc-peerjs',
        );
      else if (m.type === 'state')
        applyState(decodeState(new Uint8Array(m.data).buffer), 'webrtc-peerjs');
      else if (m.type === 'event') applyEvent(m.event, 'webrtc-peerjs');
      else if (m.type === 'ping') conn.send({ type: 'pong', t: m.t });
    });
    conn.on('close', () => {
      if (peerConn !== conn) return;
      peerConn = null;
      onPhoneGone();
    });
  });
  peer.on('error', (e: any) => {
    console.warn('[lightning] peer error', e.type);
    if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) {
      try { if (!peer.destroyed) peer.reconnect(); } catch {}
      $('pairStatus').innerHTML = '<span class="warn">Reconnecting… scan again in a few seconds.</span>';
    } else if (e.type === 'unavailable-id' && !S.connected) {
      startPeerHost();
    }
  });
}
function markConnected(t: any) {
  S.transport = t;
  setPhoneStatus(true);
  $('pairStatus').innerHTML = '<span class="ok">Phone connected — launching LIGHTNING</span>';
  $('disconnectBanner').classList.remove('show');
  if (pausedByFailsafe) {
    pausedByFailsafe = false;
    toGame({ type: 'resume' });
  }
  sendCarToPhone();
  if (!S.gameOpen) {
    clearTimeout(launchTimer);
    launchTimer = setTimeout(launchGame, 300);
  }
}
function onPhoneGone() {
  setPhoneStatus(false);
  zeroInput();
  pausedByFailsafe = true;
  toGame({ type: 'auto-pause' });
  if (S.gameOpen) $('disconnectBanner').classList.add('show');
  $('pairStatus').innerHTML = '<span class="warn">Phone disconnected — reconnect it to keep steering.</span>';
}
function toGame(m: any) {
  $('gameFrame').contentWindow?.postMessage({ lightning: 1, ...m }, '*');
}
function zeroInput() {
  zeroed = true;
  S.state = { steer: 0, throttle: 0, brake: 0, look: 0, buttons: 0 };
  toGame({ type: 'zero-input' });
}
function applyState(s: any, t: any) {
  if (s.seq <= lastSeq && lastSeq - s.seq < 30000) return;
  lastSeq = s.seq;
  const steer = Math.max(-1, Math.min(1, s.steer * settings.steer));
  S.state = { ...s, steer };
  S.packets++;
  S.lastInputAt = performance.now();
  zeroed = false;
  if (!S.connected) markConnected(t);
  if (S.gameOpen)
    toGame({
      type: 'input-state',
      state: { steer, throttle: s.throttle, brake: s.brake, look: s.look || 0, buttons: s.buttons },
    });
}
function applyEvent(e: any, t: any) {
  S.events.push(e);
  S.lastInputAt = performance.now();
  if (!S.connected) markConnected(t);
  if (e.action === 'exitGame' && e.down) {
    closeGame();
    return;
  }
  if (S.gameOpen) toGame({ type: 'input-event', event: e });
}
let pendingIce: any[] = [];
function setupPC() {
  pendingIce = [];
  pc = new RTCPeerConnection(ICE_CONFIG);
  pc.onicecandidate = (e: any) =>
    e.candidate && ws?.send(JSON.stringify({ type: 'ice', candidate: e.candidate }));
  pc.ondatachannel = (e: any) => {
    const ch = e.channel;
    ch.binaryType = 'arraybuffer';
    ch.onopen = () => markConnected('webrtc');
    ch.onmessage = (ev: any) => {
      if (ev.data instanceof ArrayBuffer) applyState(decodeState(ev.data), 'webrtc');
      else {
        const m = JSON.parse(ev.data);
        if (m.type === 'event') applyEvent(m.event, 'webrtc');
        if (m.type === 'ping') ch.send(JSON.stringify({ type: 'pong', t: m.t }));
      }
    };
  };
}
/* ---- game prefs: laptop preset with NPC traffic ON ---- */
function seedPrefs() {
  try {
    const key = 'strada-passo-sera-1'; // game's own prefs key (internal)
    const prefs = JSON.parse(localStorage.getItem(key) || '{}');
    prefs.assist = 1; // Sport assist: real control, no auto-stabilising
    prefs.traffic = settings.traffic !== 'off';
    prefs.muted = settings.sound === 'off';
    if (prefs.sfx === undefined) prefs.sfx = 0.8;
    if (prefs.music === undefined) prefs.music = true;
    prefs.fps = false; // no diagnostics on screen
    prefs.imperial = false; // km/h everywhere
    if (settings.quality === 'low') { prefs.quality = 1; prefs.dynamic = true; prefs.frameLimit = 1; }
    else if (settings.quality === 'medium') { prefs.quality = 2; prefs.dynamic = true; prefs.frameLimit = 0; }
    else if (settings.quality === 'high') { prefs.quality = 3; prefs.dynamic = false; prefs.frameLimit = 0; }
    else { prefs.dynamic = true; prefs.frameLimit = 0; } // auto: adaptive resolution
    prefs.car = settings.car;
    localStorage.setItem(key, JSON.stringify(prefs));
    (S as any).seededPrefs = { traffic: prefs.traffic, quality: prefs.quality, dynamic: prefs.dynamic, assist: prefs.assist, car: prefs.car };
  } catch {}
}
/* ---- launch / close ---- */
let loadStageTimer: any = null;
let tipTimer: any = null;
const LOAD_TIPS = [
  'Press R to repair damage.',
  'C changes camera.',
  'Space is the handbrake.',
  'Esc opens the menu.',
  'Hold W before the lights drop.',
];
let tipIdx = 0;
function rotateTip() {
  const el = $('loadTip');
  if (!el) return;
  el.textContent = LOAD_TIPS[tipIdx++ % LOAD_TIPS.length];
}
function launchGame() {
  if (S.gameOpen) return;
  document.body.classList.add('playing');
  S.gameOpen = true;
  S.gameReady = false;
  S.launchedAt = performance.now();
  $('pairOverlay').classList.remove('open');
  closePanels();
  $('gameOverlay').classList.add('open');
  $('gameLoading').hidden = false;
  $('loadRetry').hidden = true;
  const t0 = performance.now();
  const stages: [number, string, number][] = [
    [0, 'Warming up', 8],
    [2500, 'Downloading road, mountains and cars', 28],
    [9000, 'Building the 24 km route', 52],
    [20000, 'Still loading — hang tight', 72],
    [45000, 'Slow connection — LIGHTNING starts as soon as it arrives', 86],
  ];
  clearInterval(loadStageTimer);
  clearInterval(tipTimer);
  rotateTip();
  tipTimer = setInterval(rotateTip, 6000);
  loadStageTimer = setInterval(() => {
    if (S.gameReady || !S.gameOpen) { clearInterval(loadStageTimer); return; }
    const el = performance.now() - t0;
    const st = [...stages].reverse().find(([t]) => el >= t) || stages[0];
    if (!$('gameLoadMsg').dataset.fromGame) $('gameLoadMsg').textContent = st[1];
    const pct = Math.max(parseFloat($('loadBar').style.width) || 0, st[2]);
    $('loadBar').style.width = pct + '%';
    $('loadPct').textContent = String(Math.round(pct));
    $('loadElapsed').textContent = Math.round(el / 1000) + 's';
  }, 500);
  $('gameLoadMsg').textContent = stages[0][1];
  delete $('gameLoadMsg').dataset.fromGame;
  $('loadBar').style.width = '8%';
  $('loadPct').textContent = '8';
  $('loadElapsed').textContent = '0s';
  seedPrefs();
  const f = $('gameFrame');
  f.src = `${basePath}games/lightning/index.html`;
  f.onload = () => { toGame({ type: 'unlock-audio' }); toGame({ type: 'set-muted', muted: settings.sound === 'off' }); };
  $('gameOverlay').requestFullscreen?.().catch(() => {});
}
function closeGame() {
  document.body.classList.remove('playing');
  if (!S.gameOpen) return;
  S.gameOpen = false;
  S.gameReady = false;
  clearInterval(loadStageTimer);
  clearInterval(tipTimer);
  zeroInput();
  $('gameOverlay').classList.remove('open');
  const eb = $('gameExitBtn'); if (eb) eb.hidden = true;
  $('gameFrame').src = 'about:blank';
  $('disconnectBanner').classList.remove('show');
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  
  toast('Back in the LIGHTNING lobby — your phone stays connected.');
}
function startGameDownload() {
  try { navigator.storage?.persist?.(); } catch {}
  const rb = $('downloadRetry'); if (rb) rb.hidden = true;
  navigator.serviceWorker?.ready
    .then((reg) => (reg.active || navigator.serviceWorker.controller)?.postMessage({ type: 'download-game' }))
    .catch(() => {});
}
// Failsafe watchdog: zero inputs after 300 ms silence, auto-pause after 3 s.
setInterval(() => {
  if (!S.gameOpen || !S.gameReady || !S.lastInputAt || !S.connected) return; // keyboard/touch play never auto-pauses
  const age = performance.now() - S.lastInputAt;
  if (age > 300 && !zeroed) zeroInput();
  if (age > 3000 && S.connected && !pausedByFailsafe) {
    pausedByFailsafe = true;
    setPhoneStatus(false);
    toGame({ type: 'auto-pause' });
    $('disconnectBanner').classList.add('show');
  }
}, 200);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && S.gameOpen && S.gameReady) {
    zeroInput();
    toGame({ type: 'auto-pause' });
    pausedByFailsafe = true;
  }
});
addEventListener('message', (ev: any) => {
  const m = ev.data;
  if (!m || (m.lightning !== 1 && m.gamox !== 1)) return;
  if (m.type === 'game-loading') {
    if (m.message) { $('gameLoadMsg').textContent = m.message; $('gameLoadMsg').dataset.fromGame = '1'; }
    if (m.pct) {
      $('loadBar').style.width = Math.max(8, Math.min(100, m.pct)) + '%';
      $('loadPct').textContent = String(Math.round(m.pct));
    }
  }
  if (m.type === 'game-ready') {
    S.gameReady = true;
    S.loadMs = performance.now() - S.launchedAt;
    S.lastInputAt = performance.now();
    $('loadBar').style.width = '100%';
    $('loadPct').textContent = '100';
    setTimeout(() => { $('gameLoading').hidden = true; }, 350);
    
    try { $('gameFrame').focus(); $('gameFrame').contentWindow?.focus(); } catch {}
    // Homepage mode picker: free drive needs nothing; race / time trial use the
    // game's own menu flow through the bridge (same path as a player click).
    if (settings.mode !== 'drive') {
      const mode = settings.mode;
      setTimeout(() => { if (S.gameOpen && S.gameReady) toGame({ type: 'start-mode', mode }); }, 700);
    }
  }
  if (m.type === 'game-status') { S.menuOpen = m.menuOpen; S.perf = m; const eb = $('gameExitBtn'); if (eb) eb.hidden = !(S.gameOpen && S.gameReady && m.menuOpen); }
});
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  let swReloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (swReloaded || S.gameOpen) return;
    swReloaded = true;
    location.reload();
  });
  navigator.serviceWorker
    .register(basePath + 'sw.js?v=' + VERSION, { scope: basePath, updateViaCache: 'none' })
    .then((reg) => reg.update())
    .catch(() => {});
}
$('versionStamp').textContent = 'LIGHTNING 2026-12-28.7 · GAMOX ' + VERSION;
navigator.serviceWorker?.addEventListener?.('message', (e: any) => {
  if (e.data?.type === 'download-progress') {
    S.cacheHit = e.data.done;
    S.cacheTotal = e.data.total;
    (S as any).download = e.data;
    const mb = e.data.totalBytes
      ? ` ${(e.data.doneBytes / 1048576).toFixed(0)} / ${(e.data.totalBytes / 1048576).toFixed(0)} MB`
      : '';
    const pct = e.data.totalBytes
      ? Math.round((e.data.doneBytes / e.data.totalBytes) * 100)
      : Math.round((e.data.done / e.data.total) * 100);
    const rb = $('downloadRetry');
    const lr = $('loadRetry');
    const failed = e.data.failed > 0 && !e.data.complete && (e.data.attempted ?? 0) >= e.data.total;
    if (failed) {
      if (rb) rb.hidden = false;
      if (lr) lr.hidden = false;
      consoleStatus('<span class="warn">Download incomplete — tap Retry.</span>');
      if (S.gameOpen && !S.gameReady) $('gameLoadMsg').textContent = 'Download incomplete — check your connection';
    } else {
      if (rb && e.data.complete) rb.hidden = true;
      if (lr && e.data.complete) lr.hidden = true;
      if (!S.gameOpen)
        consoleStatus(
          e.data.complete
            ? '<span class="ok">LIGHTNING ready — scan the QR with your phone</span>'
            : `<span class="warn">Preparing LIGHTNING… ${pct}%${mb}</span>`,
        );
      if (S.gameOpen && !S.gameReady) {
        $('loadBar').style.width = Math.max(parseFloat($('loadBar').style.width) || 0, Math.min(92, pct)) + '%';
        $('loadPct').textContent = String(Math.min(92, pct));
        if (!$('gameLoadMsg').dataset.fromGame)
          $('gameLoadMsg').textContent = e.data.complete ? 'Ready — dropping you on the coast road' : `Downloading the route… ${pct}%${mb}`;
      }
    }
  }
});
// Play now opens the QR scanner first: scan to play with the phone wheel,
// or tap "Play with keyboard" below the QR to drive with keyboard/touch.
$('playBtn').addEventListener('click', openPairing);
$('keyboardBtn')?.addEventListener('click', playInstant);
$('phoneBtn')?.addEventListener('click', openPairing);
$('phoneState')?.addEventListener('click', openPairing);
$('pairCancel').addEventListener('click', () => $('pairOverlay').classList.remove('open'));
$('pairClose')?.addEventListener('click', () => $('pairOverlay').classList.remove('open'));
$('downloadRetry') && ($('downloadRetry').onclick = () => startGameDownload());
$('loadRetry') && ($('loadRetry').onclick = () => startGameDownload());
$('loadCancel')?.addEventListener('click', closeGame);
$('gameExitBtn')?.addEventListener('click', closeGame);
addEventListener('contextmenu', (e: any) => { if (S.gameOpen) e.preventDefault(); }, { capture: true });

/* ---- Instant play (keyboard/touch) + free phone controller option ---- */
function playInstant() {
  closePanels();
  startGameDownload();
  launchGame();
}
function sendCarToPhone() {
  const name = (CARS.find((c) => c.id === settings.car) || CARS[0]).name;
  try { peerConn?.send({ type: 'car', name }); } catch {}
  relaySend({ k: 'car', name }, 1);
}
// Touch controls (same device): steer left/right + pedals via virtual pad.
const touchState: any = { left: false, right: false, throttle: false, brake: false, handbrake: false };
if (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window)
  document.body.classList.add('touch-device');
document.querySelectorAll('[data-touch]').forEach((b: any) => {
  const k = b.dataset.touch;
  const on = (e: any) => { e.preventDefault(); touchState[k] = true; sendTouch(); };
  const off = (e: any) => { e.preventDefault(); touchState[k] = false; sendTouch(); };
  b.addEventListener('pointerdown', on);
  b.addEventListener('pointerup', off);
  b.addEventListener('pointercancel', off);
  b.addEventListener('pointerleave', off);
});
function sendTouch() {
  if (!S.gameOpen || S.connected) return;
  toGame({ type: 'input-state', state: {
    steer: (touchState.right ? 1 : 0) - (touchState.left ? 1 : 0),
    throttle: touchState.throttle ? 1 : 0,
    brake: touchState.brake ? 1 : 0,
    look: 0, buttons: touchState.handbrake ? 1 : 0,
  }});
}
setInterval(sendTouch, 50);

(window as any).__lightningHome = { openPairing, launchGame, closeGame, applyState, resetSessionSeq, playInstant };
