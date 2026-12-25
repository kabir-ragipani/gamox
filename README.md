# GAMOX

**SCAN • CONNECT • PLAY** — Your TV is the console. Your phone is the controller.

GAMOX is a Netflix-style games hub that runs in the TV browser. Browse games on the big screen with the TV remote, press Play, scan the QR code with your phone, and your phone instantly becomes the game controller in the phone browser — no app download, no account. The game plays on the TV; the phone is the console controller. TV and phone just need the same Wi-Fi.

![GAMOX homepage](docs/homepage.jpg)

## Features

- **TV homepage** — cinematic game rows (Continue Playing, Your Games, Racing), featured hero, D-pad spatial navigation with visible focus, live phone-connection status and clock, designed for a 75-inch TV at 1920×1080
- **QR pairing** — Play shows a locally generated QR code + short pairing code (room + 128-bit token, 5-minute expiry); scan-to-controlling in seconds
- **Phone controller** — analog steering/throttle/brake state plus reliable button events, per-game controller layouts
- **Low-latency transport** — WebRTC DataChannel direct over Wi-Fi with WebSocket fallback; analog input is latest-wins, buttons are reliable events
- **Disconnect failsafe** — inputs zero within 300 ms and the game auto-pauses within 3 s if the phone disconnects; reconnect resumes the session
- **Manifest-driven catalogue** — new games plug in with a manifest entry (title, cover, controller layout, entry URL) without rewriting the hub or pairing
- **No database, no accounts, no analytics** — free, static-friendly architecture

## Status

- ✅ Phase 0: QR pairing, input protocol and disconnect failsafe proven (automated two-page test)
- ✅ TV homepage implemented with real pairing overlay
- 🚧 First game integration in progress — Strada (real game, run as-is, not recreated) with a phone steering console
- 🚧 Real-TV validation (browser/WebGL2/WebRTC/fps) pending

## Run it

```bash
npm install
npm start
```

Then open the TV page and scan the QR code with your phone:

- TV: `http://localhost:8080/tv/` — for real devices, use your computer's LAN IP instead of `localhost`, with TV and phone on the same Wi-Fi
- Phone: scan the QR code shown after pressing **Play Strada**

## Tests

```bash
npm test                                                # Phase 0 pairing / input / failsafe
BASE=http://localhost:8080 node tests/homepage-test.mjs  # homepage D-pad + pairing QA (1920×1080)
```

## Project structure

```text
apps/tv/           TV homepage + pairing overlay + device check page
apps/controller/   Phone controller
packages/protocol/ Shared input protocol
server/            Local signalling + static server (Node)
assets/            Logo, cover art, fonts, styles (credits in assets/CREDITS.md)
docs/              Design decisions and screenshots
tests/             Playwright QA tests
```

## Tech

Vanilla JavaScript + Node (no frontend framework — TV CPUs are weak), WebRTC DataChannel + WebSocket transport, locally generated QR codes. Asset credits and licences: [`assets/CREDITS.md`](assets/CREDITS.md). Phase 0 decisions: [`docs/PHASE0-DECISIONS.md`](docs/PHASE0-DECISIONS.md).
