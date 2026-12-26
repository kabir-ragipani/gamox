# Play GAMOX Strada on your TV — exact steps

You need: Sony Bravia 3 65-inch (Google TV) — any TV size works, homepage auto-scales to the TV browser resolution + phone, same home Wi-Fi. No app, no
account, no laptop for hosted mode.

## Option A — Hosted (recommended, no laptop)

1. On the TV, open the browser and go to the GAMOX hosted address given in
   the README (GitHub Pages).
2. Browse with the TV remote (arrows + OK). Two ways to play:
   - **Smooth — Phone Host (RECOMMENDED):** Strada runs on your phone
     (much stronger GPU than the Bravia) and streams video to the TV.
     Clear picture + smooth. Sound plays on the phone.
   - **TV Host:** Strada runs on the Bravia itself, phone is only the
     controller. On Bravia-class TVs this is ~10-14 FPS (CPU limit).
3. Scan the QR code with your phone camera. The phone opens the GAMOX
   Strada console in Chrome — rotate it to landscape, tap ⛶ fullscreen.
   In Phone Host the game appears behind the controls on the phone and
   full screen on the TV.
4. The game is fully inside GAMOX (74 files) and downloads to the device
   once — the homepage badge shows **✓ Game downloaded 74/74 cached**;
   nothing is fetched while playing. Drive with the phone: steering
   wheel or tilt, accelerator/brake pedals, handbrake, camera, pause.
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
- **Game stutters on TV Host:** the Bravia CPU is the limit (~14 FPS
  even at tiny render size). Use **Phone Host** for smooth play. TV Host
  now forces a CPU-light preset (Dry weather, traffic off, motion blur
  off, Low + adaptive + 30 FPS) and never drops render below 50%, so
  clarity stays. First launch downloads
  ~92 MB with staged progress on screen; later launches use the cache
  and start much faster.
- **Phone not fullscreen / Exit hard to reach:** tap the **⛶** button
  top-right of the controller (or Controls → Fullscreen). Any tap
  re-requests fullscreen if browser chrome returns. The Controls panel
  scrolls, and **Exit game** is pinned at its top and bottom. For a
  permanent fullscreen controller, Chrome menu → *Add to Home screen*
  (installs the GAMOX console as an app).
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

## Performance (Bravia frame-by-frame fix, 2026-12-26)
- GAMOX forces TV Ultra-Low on launch: Low graphics + adaptive resolution +
  30 FPS + traffic off. If you change graphics heavier in-game, GAMOX
  re-applies TV-safe settings next launch (set localStorage
  `gamox:allowHeavy=1` to keep heavier settings).
- Render governor: canvas render size auto-steps 75%→30% until FPS ≥ ~24,
  steps back up with headroom. Diagnostics overlay (FPS / render % / canvas /
  throttle %) is ON by default; toggle from phone Controls → Diagnostics FPS
  or TV key D. Please keep it ON when recording test videos.
- All 74 Strada files (91.4 MiB) precache in background from the homepage;
  loading screen shows cache count. First visit: wait on homepage ~1-2 min
  on Wi-Fi for full cache, then Play.
- Pedals: press anywhere = 85-100% throttle/brake (slide to top for 100%).
- Retest: TV browser → kabir-ragipani.github.io/gamox → wait 1 min on home
  (caching) → Play Strada → scan → drive. No site-data clear needed.
  If still <20 FPS at render 30% in diagnostics, Bravia GPU is the limit:
  options are phone runs game + cast to TV, or lighter games first.
