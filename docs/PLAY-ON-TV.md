# Play GAMOX Strada on your TV — exact steps

You need: Sony Bravia 3 (Google TV) + phone, same home Wi-Fi. No app, no
account, no laptop for hosted mode.

## Option A — Hosted (recommended, no laptop)

1. On the TV, open the browser and go to the GAMOX hosted address given in
   the README (GitHub Pages).
2. Browse with the TV remote (arrows + OK). Press **Play Strada**.
3. Scan the QR code with your phone camera. The phone opens the GAMOX
   Strada console in Chrome — rotate it to landscape.
4. Strada loads full screen on the TV (first load downloads ~92 MB of game;
   later loads are cached). Drive with the phone: steering wheel or tilt,
   accelerator/brake pedals, handbrake, camera, pause menu with D-pad + OK.
5. Exit: phone **Exit to GAMOX**, or TV remote Back.

Hosted mode uses PeerJS free cloud signalling only to introduce phone and
TV; controls then travel directly phone → TV over Wi-Fi (WebRTC). No game
data or accounts are stored anywhere.

## Option B — Local server (any computer on the same Wi-Fi)

```bash
git clone https://github.com/kabir-ragipani/gamox.git
cd gamox && npm install && npm start
```

The server prints the exact TV address, e.g.
`http://192.168.1.20:8080/apps/tv/` — open that in the TV browser, press
Play Strada, scan the QR. Local mode signals over your LAN only
(WebRTC DataChannel with WebSocket fallback).

## If something does not work on the Bravia

- **No browser / browser too old:** Google TV has no built-in browser on
  some models — install a free browser from the Play Store on the TV, or
  tell Bunny and we ship the thin WebView wrapper APK (same web code).
- **Game loads slowly or stutters:** in Strada, Pause → Settings → Video →
  Graphics: keep **Auto** (adaptive) or choose **Low**; enable Adaptive
  resolution; Frame limit 30 can help weaker TV GPUs.
- **Phone does not connect:** check both devices are on the same Wi-Fi
  (not guest network), rescan the QR, or type the 4-character code on the
  phone console page (local mode).
- **Controls feel delayed:** move closer to the router / use 5 GHz Wi-Fi;
  the phone shows live latency (ms) top-right. Press **D** on a keyboard
  connected to the TV page for the debug overlay (transport, packets,
  phone RTT p50/p95).
- **Phone disconnects:** inputs zero within 300 ms and the game pauses
  within 3 s. Reconnect from the phone to resume the same session.

## Controls (phone console)

Steering wheel (drag) or tilt · accelerator + brake analog pedals ·
handbrake · camera · pause · recover · cruise · photo · sound/music ·
gear −/+ (Paddles mode) · look left/right/rear · menu D-pad + OK + Back ·
Exit to GAMOX. Every button is a real Strada control — no dead buttons.
