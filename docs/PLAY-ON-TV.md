# Play LIGHTNING in GAMOX on your TV — exact steps

You need: Sony Bravia 3 65-inch (Google TV) — any TV size works, homepage
auto-scales to the TV browser resolution — plus a phone, same home Wi-Fi.
No app, no account, no laptop for hosted mode. GAMOX 2026-12-28.20 ·
LIGHTNING 2026-12-28.7.

## Option A — Hosted (recommended, no laptop)

1. On the TV, open the browser and go to
   https://kabir-ragipani.github.io/gamox/ (redirects to the GAMOX hub).
   Nothing downloads on this visit.
2. Browse with the TV remote (arrows + OK). Two ways to play:
   - **Play LIGHTNING:** opens the LIGHTNING lobby on the TV — choose your
     car (APEX R default, VOLT GT, BLAZE RS, TEMPEST R), mode and settings,
     then press **Play now**. Scan the QR with your phone to use it as the
     steering wheel, or tap **Play with keyboard** below the QR (laptop).
     **← GAMOX** (top) or Esc returns to the hub. On Bravia-class TVs the
     TV-rendered game is ~10–14 FPS (CPU limit) — use Smooth for the Bravia.
   - **Smooth mode (RECOMMENDED for Bravia):** LIGHTNING runs on your phone
     (much stronger GPU) and streams video to the TV. Clear picture +
     smooth. Sound plays on the phone. Phone shows only the controller
     (steering, pedals, handbrake, **R Recover**, Controls panel).
   - **Connect phone** (top bar): phone becomes the GAMOX homepage remote
     (D-pad/touchpad, Now-on-TV mirror). Its Play button starts LIGHTNING
     with the phone already as controller — no second QR. Smooth button
     starts Smooth mode.
3. Scan the QR code with your phone camera. The controller opens in Chrome
   — rotate to landscape, tap ⛶ fullscreen.
4. LIGHTNING (76 files, ~64 MB) downloads only after Play is pressed —
   essential files first with progress/retry, music and loading plates in
   the background — then stays cached on the device for instant launches.
5. Exit: pause (Esc on keyboard, or phone Controls → Pause) shows
   **Exit to lobby**; in the lobby **← GAMOX** returns to the hub. Phone
   Controls → Exit also leaves the game. Smooth: phone Exit returns to the
   remote and the TV goes back home.

Hosted mode uses PeerJS free cloud signalling only to introduce phone and
TV; controls then travel directly phone → TV over Wi-Fi (WebRTC), with an
internet-relay fallback for hotspot/AP-isolation networks. No game data or
accounts are stored anywhere.

## Option B — Local server (any computer on the same Wi-Fi)

```bash
git clone https://github.com/kabir-ragipani/gamox.git
cd gamox && npm install && npm run build && npm start
```

The server prints the exact TV address, e.g.
`http://192.168.1.20:8080/apps/tv/` — open that in the TV browser, press
Play LIGHTNING, scan the QR. Local mode signals over your LAN only
(WebRTC DataChannel with WebSocket fallback).

## If something does not work on the Bravia

- **No browser / browser too old:** Google TV has no built-in browser on
  some models — install a free browser from the Play Store on the TV.
- **Game stutters when TV-rendered:** the Bravia CPU is the limit (~14 FPS
  even at tiny render size). Use **Smooth mode** for smooth play. Direct
  TV launch forces a CPU-light preset (Dry weather, traffic off, motion
  blur off, Low + adaptive + 30 FPS) and never drops render below 50%, so
  clarity stays. First launch downloads ~64 MB essential-first with staged
  progress; later launches use the cache.
- **Old version still showing:** GAMOX 2026-12-28.20 replaces the old game
  completely; the service worker updates itself and deletes the old game
  caches after the new LIGHTNING download completes. Hard-refresh once if
  the hub still shows the old title.
- **Phone not fullscreen / Exit hard to reach:** tap the ⛶ button on the
  controller. The Controls panel scrolls; Exit is pinned at its top.
- **Phone does not connect:** check both devices are on the same Wi-Fi
  (not guest network) and rescan the QR.
- **Phone disconnects:** inputs zero within 300 ms and the game pauses
  within 3 s. Reconnect from the phone to resume the same session.

## Controls (phone wheel)

Steering wheel (drag) or tilt · accelerator + brake analog pedals ·
handbrake · **R Recover** · camera · pause · cruise · photo · sound/music ·
gear −/+ · look left/right/rear · menu D-pad + OK + Back · Exit.
Every button is a real LIGHTNING control — no dead buttons.
Keyboard: W/A/S/D drive, Space handbrake, C camera, R repair, Esc pause.

## Clean UI rules

- Nothing downloads when you open GAMOX or the LIGHTNING lobby. The game
  downloads only after Play, first time only, then cached.
- Phone shows ONLY the controller; the game is only on the TV/laptop
  (Smooth: game renders on the phone, video + controller split as above).
- No badges/diagnostics on screen. Diagnostics are OFF by default
  (hub Settings / phone Controls only).
