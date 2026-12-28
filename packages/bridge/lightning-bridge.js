// LIGHTNING bridge for the driving game — the ONLY integration patch inside the game page.
// Game code/assets are MIT (Leonxlnx, see games/lightning/NOTICE.md); this
// script is loaded by one added <script> tag in games/lightning/index.html and:
//   1. Installs a virtual standard-mapping Gamepad (the game polls
//      navigator.getGamepads() every frame — src/input.js), fed by the laptop console
//      via postMessage with the phone controller's analog state.
//   2. Translates discrete phone actions to pad button edges / key events.
//   3. Reports load progress + menu state back to the LIGHTNING console.
//   4. Failsafe: if input stops for >300 ms the pad zeroes; the hub pauses.
(function () {
  'use strict';
  // NPC traffic density from LIGHTNING settings (bridge loads before the
  // game bundle, whose spawn-spacing function reads this factor).
  try {
    var __ls = JSON.parse(localStorage.getItem('lightning:settings') || '{}');
    window.__lightningTrafficDensity = { low: 0.55, medium: 1, high: 1.7 }[__ls.traffic] || 1;
  } catch (e) { window.__lightningTrafficDensity = 1; }
  var buttons = [];
  for (var i = 0; i < 17; i++) buttons.push({ pressed: false, touched: false, value: 0 });
  var pad = {
    id: 'LIGHTNING Phone Controller (virtual standard gamepad)', index: 0,
    connected: true, mapping: 'standard', timestamp: performance.now(),
    axes: [0, 0, 0, 0], buttons: buttons, vibrationActuator: null,
  };
  // Audio unlock (Kabir: no sound on laptop). Game runs in an iframe with no
  // click inside it, so Chrome autoplay policy can leave its AudioContext
  // suspended. Capture contexts the game creates and resume them on the
  // first phone input / hub message (user already clicked Play on TV).
  var audioCtxs = [];
  try {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      var Wrapped = function () { var c = new AC(...arguments); audioCtxs.push(c); return c; };
      Wrapped.prototype = AC.prototype;
      window.AudioContext = Wrapped; window.webkitAudioContext = Wrapped;
    }
  } catch (e) {}
  var audioUnlocked = false;
  var audioMuted = false;
  function setMuted(m) {
    audioMuted = !!m;
    audioCtxs.forEach(function (c) { try { m ? c.suspend() : c.resume(); } catch (e) {} });
    document.querySelectorAll('audio').forEach(function (a) { if (m) a.pause(); });
    if (!m) { audioUnlocked = false; unlockAudio(); }
  }
  function unlockAudio() {
    if (audioMuted) return;
    // Once only (Claude Phase 2): applyState runs ~60Hz; iterating contexts
    // every packet is waste. Re-arm only if a context suspends again.
    if (audioUnlocked && audioCtxs.every(function (c) { return c.state === 'running'; })) return;
    audioCtxs.forEach(function (c) { if (c.state === 'suspended') c.resume().catch(function () {}); });
    audioUnlocked = audioCtxs.length > 0;
    document.querySelectorAll('audio').forEach(function (a) { if (a.paused && a.dataset.lightningWanted) a.play().catch(function () {}); });
  }
  function audioState() { return audioCtxs.length ? audioCtxs.map(function (c) { return c.state; }).join(',') : 'none'; }
  var realGetGamepads = navigator.getGamepads ? navigator.getGamepads.bind(navigator) : null;
  try {
    Object.defineProperty(navigator, 'getGamepads', {
      configurable: true,
      value: function () { var real = []; try { real = Array.from(realGetGamepads() || []); } catch (e) {} return [pad].concat(real.filter(Boolean)); },
    });
  } catch (e) { /* getGamepads override blocked: hub falls back to key synthesis */ }

  var B = { handbrake: 1, lookBack: 2, lookLeft: 4, lookRight: 8 };
  var state = { steer: 0, throttle: 0, brake: 0, look: 0, buttons: 0 };
  var lastInputAt = 0, packets = 0, events = [];
  function setBtn(i, v) { buttons[i].value = v; buttons[i].pressed = v > 0.52; buttons[i].touched = v > 0; }
  function applyState(s) {
    unlockAudio();
    state = s; lastInputAt = performance.now(); packets++;
    pad.timestamp = performance.now();
    pad.axes[0] = s.steer === 0 ? 0 : Math.sign(s.steer) * Math.min(1, 0.098 + 0.902 * Math.abs(s.steer)); // compensate game deadzone
    pad.axes[2] = s.look || ((s.buttons & B.lookRight) ? 1 : (s.buttons & B.lookLeft) ? -1 : 0);
    pad.axes[3] = (s.buttons & B.lookBack) ? 1 : 0;
    setBtn(6, s.brake); setBtn(7, s.throttle);
    setBtn(0, (s.buttons & B.handbrake) ? 1 : 0);
    setBtn(5, (s.buttons & B.lookBack) ? 1 : buttons[5].value && held[5] ? 1 : 0);
  }
  var held = {};
  // Pad button index per action (game padButtons mapping):
  // 0 handbrake/select, 1 back, 2 recover, 3 camera, 4/5 gear/settings,
  // 8 photo, 9 pause, 10 cruise, 12-15 menu d-pad.
  var PAD = { recover: 2, camera: 3, downshift: 4, upshift: 5, photo: 8,
    pause: 9, cruise: 10, menuUp: 12, menuDown: 13, menuLeft: 14, menuRight: 15, back: 1 };
  var KEY = { sound: 'KeyM', nextTrack: 'KeyN', hud: 'KeyH', confirm: 'Enter' };
  function pulse(i) { setBtn(i, 1); setTimeout(function () { if (!held[i]) setBtn(i, 0); }, 450); } // 450ms: long enough for low-FPS TVs to poll the button
  function key(code) {
    ['keydown', 'keyup'].forEach(function (type, ix) {
      setTimeout(function () {
        window.dispatchEvent(new KeyboardEvent(type, { code: code, key: code === 'Enter' ? 'Enter' : code.slice(3).toLowerCase(), bubbles: true }));
      }, ix * 60);
    });
  }
  function applyEvent(e) {
    unlockAudio();
    events.push(e);
    if (e.action === 'handbrake') { setBtn(0, e.down ? 1 : 0); return; }
    if (!e.down) return;
    if (PAD[e.action] !== undefined) pulse(PAD[e.action]);
    else if (KEY[e.action]) key(KEY[e.action]);
    else if (e.action === 'confirm') pulse(0);
  }
  function menuOpen() {
    var o = document.getElementById('overlay');
    return !!(o && !o.hidden && o.innerHTML.trim());
  }
  function zero() { applyState({ steer: 0, throttle: 0, brake: 0, look: 0, buttons: 0 }); }
  setInterval(function () {
    if (lastInputAt && performance.now() - lastInputAt > 300 &&
        (state.steer || state.throttle || state.brake || state.buttons)) zero();
  }, 100);

  // Homepage mode picker: open the game's own pause menu and choose "Road race"
  // or "Time trial" exactly like a player would (same click handlers).
  function startMode(mode) {
    if (mode !== 'race' && mode !== 'trial') return;
    var first = mode === 'race' ? 'race' : 'trial';
    var second = mode === 'race' ? 'raceNow' : 'trialNow';
    var clickAction = function (action) {
      var b = document.querySelector('#overlay [data-action="' + action + '"]');
      if (b && !b.disabled && b.getAttribute('aria-disabled') !== 'true') { b.click(); return true; }
      return false;
    };
    var attempt = function (n) {
      if (n > 8) return;
      if (!menuOpen()) { pulse(9); return setTimeout(function () { attempt(n + 1); }, 380); }
      if (clickAction(first)) {
        setTimeout(function () {
          if (!clickAction(second)) setTimeout(function () { clickAction(second); }, 280);
        }, 420);
        return;
      }
      setTimeout(function () { attempt(n + 1); }, 320);
    };
    attempt(0);
  }

  window.addEventListener('message', function (ev) {
    var m = ev.data; if (!m || (m.lightning !== 1 && m.gamox !== 1)) return; // GAMOX hub/Smooth host post gamox:1, lobby posts lightning:1
    if (m.type === 'input-state') applyState(m.state);
    else if (m.type === 'input-event') applyEvent(m.event);
    else if (m.type === 'start-mode') startMode(m.mode);
    else if (m.type === 'zero-input') zero();
    else if (m.type === 'auto-pause') { zero(); if (!menuOpen()) { pulse(9); setTimeout(function(){ if(!menuOpen()) pulse(9); }, 600); } }
    else if (m.type === 'resume') { if (menuOpen()) pulse(1); }
    else if (m.type === 'unlock-audio') unlockAudio();
    else if (m.type === 'set-muted') setMuted(m.muted);
    else if (m.type === 'toggle-diag') toggleDiag();
    else if (m.type === 'keepalive') {
      // Still-scene keepalive (Claude Phase 1): menu/grid stops redrawing,
      // so captureStream emits 0 frames and the TV looks blank/frozen.
      // A resize nudge forces the game to redraw one frame; only when the
      // scene is actually still (menu open) to avoid thrashing gameplay.
      if (menuOpen()) window.dispatchEvent(new Event('resize'));
    }
  });

  // LIGHTNING does not run the private-drive server: hide that menu row
  // so no dead/broken option is offered (game code itself untouched).
  setInterval(function () {
    var o = document.getElementById('overlay');
    if (!o || o.hidden) return;
    o.querySelectorAll('*').forEach(function (el) {
      if (el.children.length === 0 && el.textContent.trim() === 'Private drive') {
        var row = el.closest('button,li,[data-do],[class*=row]') || el.parentElement;
        if (row) row.style.display = 'none';
      }
    });
  }, 500);

  // Report load progress + readiness to the hub.
  var lastMsg = '', readySent = false;
  setInterval(function () {
    var load = document.getElementById('load');
    var msgEl = document.getElementById('loadMessage');
    var msg = msgEl ? msgEl.textContent : '';
    var bar = document.getElementById('bar');
    var pct = bar ? parseFloat(getComputedStyle(bar).getPropertyValue('--p') || '') : NaN;
    var ready = !load || load.hidden || getComputedStyle(load).display === 'none';
    if (msg !== lastMsg || (ready && !readySent)) {
      lastMsg = msg; if (ready) readySent = true;
      parent.postMessage({ lightning: 1, gamox: 1, type: ready ? 'game-ready' : 'game-loading', message: msg, pct: isNaN(pct) ? null : pct }, '*');
    }
    parent.postMessage({ lightning: 1, gamox: 1, type: 'game-status', menuOpen: menuOpen(), packets: packets, fps: Math.round(fps), renderScale: LEVELS[level], throttle: state.throttle }, '*');
  }, 700);


  // ---- Performance governor (bridge-only, no on-screen diagnostics) ----
  // Kabir's Bravia test: frame-by-frame even on Low (0.74 scale). The game's
  // own adaptive floor is ~0.31-0.69 of a full-size canvas and it reacts
  // slowly, so the bridge caps the canvas CSS size (renderer follows
  // clientWidth) and steps it down until real FPS >= ~24, up when headroom.
  // Clarity floor (Kabir round 3): at 397x224 still 14 FPS = TV CPU-bound,
  // not pixels. Governor must never destroy clarity again: min 50% render
  // (>=640x360 on a 1280x720 TV browser). CPU load is attacked via prefs.
  var LEVELS = [1, 0.85, 0.72, 0.62, 0.5];
  var hostMode = /[?&]gamoxHost=1/.test(location.search); // Smooth: phone renders, no governor
  var diagOn = false;
  try { diagOn = localStorage.getItem('gamox:diag') === 'on'; } catch (e) {}
  var level = 0, fps = 0;
    try {
    var saved = parseInt(localStorage.getItem('lightning:renderLevel') || '', 10);
    if (saved >= 0 && saved < LEVELS.length) level = Math.min(saved, 2); // old 30% level forgotten
      } catch (e) {}
  var perfStyle = document.createElement('style'); perfStyle.id = 'lightning-perf';
  function applyLevel() {
    var f = LEVELS[level];
    perfStyle.textContent = '#world{width:' + (f * 100) + 'vw!important;height:' + (f * 100) +
      'vh!important;transform:scale(' + (1 / f) + ');transform-origin:0 0}';
    try { localStorage.setItem('lightning:renderLevel', String(level)); } catch (e) {}
    window.dispatchEvent(new Event('resize'));
  }
  function mountPerf() {
    if (!document.head || !document.body) return setTimeout(mountPerf, 50);
    document.head.appendChild(perfStyle); if (!hostMode) applyLevel();
    var d = document.createElement('div'); d.id = 'gamox-diag';
    d.style.cssText = 'position:fixed;left:10px;top:10px;z-index:9999;background:rgba(5,8,16,.78);color:#7df9ff;font:600 15px/1.45 monospace;padding:7px 11px;border-radius:8px;pointer-events:none;white-space:pre';
    document.body.appendChild(d);
    setInterval(function () {
      var c = document.getElementById('world');
      d.style.display = diagOn ? 'block' : 'none';
      if (!diagOn) return;
      d.textContent = 'LIGHTNING ' + fps.toFixed(0) + ' FPS · render ' + Math.round((hostMode ? 1 : LEVELS[level]) * 100) + '%' + (hostMode ? ' · PHONE HOST' : '') +
        (c ? ' · canvas ' + c.width + 'x' + c.height : '') +
        '\nthrottle ' + Math.round(state.throttle * 100) + '% · brake ' + Math.round(state.brake * 100) +
        '% · input ' + (lastInputAt ? Math.round(performance.now() - lastInputAt) + 'ms ago' : 'none');
    }, 250);
  }
  function toggleDiag() {
    diagOn = !diagOn;
    try { localStorage.setItem('gamox:diag', diagOn ? 'on' : 'off'); } catch (e) {}
  }
  mountPerf();
  var frames = 0, winStart = performance.now(), goodWins = 0;
  (function fpsLoop(now) {
    requestAnimationFrame(fpsLoop);
    frames++;
    var el = now - winStart;
    if (el >= 2000) {
      fps = frames * 1000 / el; frames = 0; winStart = now;
      var driving = state.throttle > 0.05 || state.brake > 0.05 || Math.abs(state.steer) > 0.05;
      var loadEl = document.getElementById('load');
      var loading = loadEl && !loadEl.hidden && getComputedStyle(loadEl).display !== 'none';
      if (!hostMode && fps < 23 && !loading && !menuOpen() && level < LEVELS.length - 1) { level++; goodWins = 0; applyLevel(); }
      else if (!hostMode && fps > 29 && driving && level > 0) { if (++goodWins >= 3) { level--; goodWins = 0; applyLevel(); } }
      else goodWins = 0;
    }
  })(performance.now());

  window.__lightningBridge = {
    pad: pad, applyState: applyState, applyEvent: applyEvent, zero: zero,
    menuOpen: menuOpen,
    stats: function () { return { packets: packets, events: events.length, state: state, lastInputAt: lastInputAt, fps: fps, audio: audioState(), renderLevel: level, renderScale: LEVELS[level] }; },
    setLevel: function (i) { level = Math.max(0, Math.min(LEVELS.length - 1, i)); applyLevel(); },
    toggleDiag: toggleDiag, unlockAudio: unlockAudio, audioState: audioState,
  };
  parent.postMessage({ lightning: 1, gamox: 1, type: 'bridge-ready' }, '*');
})();
