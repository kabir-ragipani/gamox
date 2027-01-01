<div align="center">

<img src="assets/logo/gamox-logo.png" alt="GAMOX logo — gradient game-controller G with play button, GAMOX wordmark and Scan Connect Play tagline" width="460" />

# GAMOX — TV Game Console With Your Phone as the Controller

### Your TV is the console. Your phone is the controller.

**SCAN • CONNECT • PLAY**

[![Status](https://img.shields.io/badge/status-in%20development-2EE6D6?style=flat-square)](#roadmap)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?style=flat-square&logo=typescript&logoColor=white)](#tech-stack)
[![Vite](https://img.shields.io/badge/Vite-build-646CFF?style=flat-square&logo=vite&logoColor=white)](#tech-stack)
[![Node.js](https://img.shields.io/badge/Node.js-signalling-339933?style=flat-square&logo=nodedotjs&logoColor=white)](#tech-stack)
[![WebRTC](https://img.shields.io/badge/WebRTC-low--latency%20input-333333?style=flat-square&logo=webrtc&logoColor=white)](#architecture)
[![Licence](https://img.shields.io/badge/licence-all%20rights%20reserved-lightgrey?style=flat-square)](#licence)

</div>

**GAMOX is a Netflix-style TV games hub that turns a smart TV into a game console and your phone into the game controller.** Browse browser games on the big screen with the TV remote, press Play, scan the QR code with your phone, and your phone instantly becomes a per-game controller in the phone browser — no app install, no account, no extra hardware. The game runs on the TV (Google TV, Android TV or any TV with a modern browser); controls travel phone-to-TV over your home Wi-Fi using a low-latency WebRTC DataChannel with WebSocket fallback. Think local, instant, couch gaming — a lightweight alternative to cloud gaming where the TV browser is the console and the phone in your pocket is the gamepad.

![GAMOX TV games homepage — Netflix-style game browsing on a smart TV with LIGHTNING racing hero, Continue Playing row and QR phone pairing](docs/gamox-tv-games-homepage.jpg)

> **Project status (GAMOX 2027-01-01.21):** **LIGHTNING** (2026-12-28.7) is the playable game inside GAMOX, replacing Speed GAMOX completely. Press **Play LIGHTNING** on the TV hub to open the LIGHTNING lobby (4 cars — APEX R, VOLT GT, BLAZE RS, TEMPEST R — modes, settings), then **Play now** and scan the QR code to drive with the phone steering wheel, or **Play with keyboard**. **Smooth mode** on the hub runs LIGHTNING on your phone and streams it to a weak TV. Real-TV validation on a Sony Bravia 3 is Kabir's verdict gate — see the [roadmap](#roadmap) and [Play on TV guide](docs/PLAY-ON-TV.md). **Play hosted:** https://kabir-ragipani.github.io/gamox/

## Table of contents

- [Features](#features)
- [How it works — scan, connect, play](#how-it-works--scan-connect-play)
- [Games lineup](#games-lineup)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Project structure](#project-structure)
- [Roadmap](#roadmap)
- [FAQ](#faq)
- [Credits](#credits)
- [Author](#author)
- [Licence](#licence)

## Features

- **Netflix-style TV homepage** — cinematic featured hero, Continue Playing / Your Games / Racing rows, designed at 1920×1080 and auto-scaled to any TV browser viewport (55"/65"/75", 720p–4K) viewed from the sofa
- **TV-remote-first navigation** — D-pad spatial focus with a clear visible focus state, scroll-follow rows, Back/Escape handling; mouse hover and click work too
- **Instant QR code pairing** — pressing Play shows a locally generated QR code plus a short pairing code (room + 128-bit token, 5-minute expiry); scan-to-controlling in seconds, no app, no account
- **Phone homepage remote** — connect the phone before launching: D-pad/OK/Back/Home, touchpad, live "Now on TV" focus mirror, quick Play + Smooth; it becomes the game controller on launch and returns to remote on Exit
- **Phone as game controller** — clean driving surface (steering wheel, analog pedals, one simple handbrake) with every secondary control behind a single top-middle **Controls** button; multi-touch, tilt steering, haptics, wake-lock, and long-press can never open the browser menu
- **Low-latency WebRTC input** — direct phone-to-TV DataChannel over home Wi-Fi, WebSocket fallback; analog input is latest-wins so stale values never queue up
- **Disconnect failsafe** — if the phone disconnects, inputs zero within 300 ms and the game auto-pauses within 3 s; reconnecting resumes the same session
- **Live connection status** — the TV header shows phone connected/not-connected state and a live clock, like a real console dashboard
- **Manifest-driven game catalogue** — new games plug in with one manifest entry (title, cover art, controller layout, entry URL) without rewriting the hub or pairing
- **No database, no accounts, no analytics** — free, static-friendly, privacy-respecting by design
- **Lightweight by necessity** — vanilla TypeScript + Vite, no frontend framework, because TV CPUs are weak; TV/controller bundles stay framework-free; UI uses the Vercel v0 dark-cinema design system (tokens in `src/shared/design-tokens.css`)

## How it works — scan, connect, play

| Step | What happens |
| --- | --- |
| **1. Select a game on TV** | Browse the GAMOX homepage with the TV remote and press Play. The TV shows a QR code and pairing code. |
| **2. Scan its QR code with your phone** | Point the phone camera at the TV. The controller page opens in the phone browser — nothing to install. |
| **3. Use your phone as the controller** | The phone becomes that game's console/controller while the game plays full screen on the TV. |

![GAMOX QR code pairing screen on TV — scan with your phone to connect it as the game controller](docs/gamox-qr-code-phone-pairing.jpg)

![GAMOX phone game controller in the mobile browser — clean steering wheel, brake and accelerator pedals, simple handbrake and top-middle Controls button](docs/gamox-phone-game-controller.jpg)

![GAMOX phone controller secondary controls panel — camera, pause, recover, cruise, gears, look and menu D-pad behind one Controls button](docs/gamox-phone-controller-controls-panel.jpg)

TV and phone just need to be on the **same Wi-Fi network**. Works on any modern phone browser.

## 📱 Smooth Phone Host mode

Bravia-class TV CPUs render the driving game at ~10–14 FPS. **Smooth mode** on the GAMOX hub runs LIGHTNING on your phone (stronger GPU) and streams the video to the TV over WebRTC (720p30 target, same Wi-Fi) — the phone shows only the clean controller (with **R Recover** beside Controls), the game is only on the TV. **Play LIGHTNING** opens the LIGHTNING lobby for TVs/laptops that render it themselves, with QR phone-wheel or keyboard play. Nothing downloads on hub or lobby visit: LIGHTNING (76 files, ~64 MB, inside this repo) downloads only when Play is pressed (essential files first, music/plates in the background), then stays cached on the device. The phone homepage remote (**Connect phone**) still works: navigate the hub, quick Play (phone becomes the controller, no second QR) or Smooth.

## Games lineup

| Game | Genre | Players | Phone controller | Status |
| --- | --- | --- | --- | --- |
| **LIGHTNING** | Driving — 24 km Passo Volta, Laco Seren to Capo Volta, 4 cars, free drive / Grand Prix / time trial | 1 | Phone steering wheel or keyboard | ✅ Playable |
| **FROSTLINE** | Snow skate racing — 6 courses, 5 riders, Silver Braid snow-whale event, wardrobe | 1 | Phone lean-stick controller or keyboard | ✅ Playable — [separate site](https://kabir-ragipani.github.io/stake-gamox/), launched from the hub |
| **Snow Rush** | Ski racing | 1 | Phone tilt controller | 🔜 Coming soon |
| **Passo Drift** | Drift racing | 1 | Phone steering console | 🔜 Coming soon |
| **Fast Drive** | Car racing | 1–2 | Phone touch controls | 🔜 Coming soon |
| **Nova Bounce** | Arcade | 1–2 | Phone touch controls | 🔜 Coming soon |

Games run as real browser games inside GAMOX — never recreated substitutes. Each game gets the controller layout that fits it.

## Architecture

```text
┌─────────────────────────────┐         same Wi-Fi          ┌──────────────────────────────┐
│  TV browser (the console)   │ ◄── WebRTC DataChannel ───► │  Phone browser (controller)  │
│  GAMOX hub + game           │     analog input state      │  Per-game controller layout  │
│  D-pad remote navigation    │     + button events         │  Steering / pedals / buttons │
└──────────────┬──────────────┘                             └──────────────┬───────────────┘
               │            QR pairing (room + token)                      │
               └──────────────►  Signalling server  ◄──────────────────────┘
                                 (Node, local; WebSocket
                                  fallback transport)
```

- **Hub (TV)** — TypeScript homepage + pairing overlay; hosts games same-origin so the input bridge needs no cross-origin hacks
- **Controller (phone)** — TypeScript steering console; clean driving surface, secondary controls in a panel
- **Signalling** — small Node server for room/token pairing and WebSocket fallback; controls themselves go direct phone-to-TV over WebRTC where possible
- **Input protocol** — typed shared binary analog state (latest-wins, 20 bytes) plus reliable discrete button events in `src/shared/protocol.ts`, unit-tested
- **Failsafe** — 300 ms input-zero and 3 s auto-pause on disconnect, enforced on the TV side

Full architecture + stack audit: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). Phase 0 decisions: [`docs/PHASE0-DECISIONS.md`](docs/PHASE0-DECISIONS.md).

## Tech stack

| Layer | Choice | Why |
| --- | --- | --- |
| TV hub + phone controller | Vanilla TypeScript (strict) + Vite, modular `src/` | Planned stack, enterprise structure, no framework tax on weak TV CPUs |
| Tooling | ESLint, Prettier, Vitest, GitHub Actions CI | Typecheck + lint + unit tests + build on every push |
| Signalling + static server | Node.js + `ws` | Tiny, free, runs anywhere; local-first |
| Control transport | WebRTC DataChannel, WebSocket fallback | Direct LAN input for low latency, reliable fallback |
| QR pairing | `qrcode-generator` (local) | QR codes generated on-device, no external service |
| Typography | Archivo + Anton (SIL OFL, self-hosted) | Premium game UI type with no webfont dependency |
| QA | Playwright (1920×1080) | D-pad navigation, pairing and failsafe tested automatically |

## Getting started

Requirements: Node.js 18+ and a TV + phone on the same Wi-Fi network.

```bash
git clone https://github.com/kabir-ragipani/gamox.git
cd gamox
npm install
npm run build
npm start
```

Then:

1. On the **TV browser**, open the LAN address the server prints, e.g. `http://<your-computer-LAN-IP>:8080/apps/tv/`. Or open the hosted hub on the TV: https://kabir-ragipani.github.io/gamox/ — see [docs/PLAY-ON-TV.md](docs/PLAY-ON-TV.md).
2. Browse with the TV remote (arrow keys + OK) and press **Play LIGHTNING** — the LIGHTNING lobby opens (choose car/mode/settings; **← GAMOX** or Esc returns to the hub).
3. Press **Play now** and **scan the QR code** with your phone camera — the LIGHTNING phone wheel opens in the browser and connects. Or tap **Play with keyboard** below the QR.
4. LIGHTNING launches full screen on the TV/laptop. Drive from the phone wheel (R Recover beside Controls) or keyboard; disconnect the phone to see inputs zero and the game auto-pause, reconnect to resume. Pause (Esc / phone Controls) shows **Exit to lobby**; exit returns to the lobby, then **← GAMOX** returns to the hub.

For a weak TV, press **Smooth mode** on the hub instead: scan that QR and LIGHTNING runs on your phone, streaming to the TV.

Run the automated tests:

```bash
npm test              # unit tests (input protocol)
npm run typecheck     # TypeScript strict
npm run lint          # ESLint
PORT=8094 npm start &  # serve dist + signalling
BASE=http://127.0.0.1:8094 npm run test:e2e  # hub -> lobby -> QR controller -> game -> Smooth -> remote QA
```

## Project structure

```text
apps/
  tv/                    TV homepage shell (markup)
  controller/            Phone remote + Smooth host shell (markup)
  lightning/             LIGHTNING lobby shell (markup)
  lightning-controller/  LIGHTNING phone wheel shell (markup)
src/
  tv/                    TV hub logic + styles (TypeScript)
  controller/            Phone remote/Smooth logic + styles (TypeScript)
  lightning/             LIGHTNING lobby logic + styles (TypeScript)
  lightning-controller/  LIGHTNING phone wheel logic + styles (TypeScript)
  shared/                Typed input protocol v2 (analog state + button events)
games/
  lightning/     LIGHTNING game build (MIT base, see NOTICE.md)
  manifest.json  Game catalogue (entry, controller layout, attribution)
packages/
  bridge/        Virtual-gamepad bridge injected into games
server/          Node signalling + static server
assets/          Logo, game cover art, fonts, styles (see assets/CREDITS.md)
docs/            Design decisions and screenshots
tests/           Playwright QA — pairing, homepage, WebRTC loopback
```

## Roadmap

- [x] Phase 0 spike — QR pairing, input protocol, disconnect failsafe proven in automated two-page tests
- [x] TV homepage — Netflix-style hub with real QR pairing overlay and D-pad navigation
- [x] **Controller redesign** — clean driving surface, secondary controls behind one top-middle Controls button, long-press menu blocked, multi-touch + tilt
- [x] **TypeScript + Vite refactor** — modular `src/`, strict types, ESLint/Prettier, Vitest unit tests, GitHub Actions CI + Pages deploy
- [x] **LIGHTNING integration (2026-12-28.20)** — latest LIGHTNING (2026-12-28.7, 4 cars, IGNITION UI) replaces Speed GAMOX completely inside GAMOX: lobby at `apps/lightning/`, phone wheel at `apps/lightning-controller/`, game at `games/lightning/` (MIT attribution preserved), Smooth phone-host + homepage remote preserved, one root service worker, no download on hub/lobby visit
- [ ] Real-TV validation — Bravia/Google TV browser, WebGL2, WebRTC and FPS checks on actual hardware
- [x] Hosted mode — static hosting (GitHub Pages) with PeerJS cloud signalling fallback; controls still travel directly phone → TV over Wi-Fi. Local Node server mode also supported
- [ ] More games — Snow Rush, Passo Drift, Fast Drive, Nova Bounce via the manifest catalogue
- [ ] Two-phone local multiplayer controllers

## FAQ

**Do I need to install an app on my phone or TV?**
No. GAMOX runs in the TV browser and the controller runs in the phone browser. Scan the QR code and play — no app store, no account.

**Which TVs and phones does GAMOX work on?**
Any smart TV with a modern browser (Google TV, Android TV, and similar) and any modern phone browser, on the same Wi-Fi. Real-device validation on a Sony Bravia 3 is in progress; a device-check page (`/tv/check.html`) reports browser, WebGL2 and WebRTC capability.

**What about controller latency?**
Controls go directly from phone to TV over your home Wi-Fi via a WebRTC DataChannel (WebSocket fallback), with latest-wins analog state so inputs never queue. In local automated tests the fallback round-trip measured p50 0.80 ms / p95 1.10 ms on localhost; real Wi-Fi latency depends on your network and is being validated on hardware. The design target is p50 ≤ 10 ms / p95 ≤ 25 ms transport latency.

**What happens if my phone disconnects mid-game?**
Inputs are zeroed within 300 ms and the game auto-pauses within 3 s — the car never keeps driving on its own. Reconnect from the TV's pairing screen to resume the session.

**Is GAMOX cloud gaming?**
No — and that is the point. Games run locally in the TV browser and controls stay on your home network, so there is no streaming subscription, no server queue and no internet round-trip for input.

**How much does it cost?**
GAMOX is built on a free, static-friendly architecture with no database and no accounts. Running it locally costs nothing.

## Credits

- **GAMOX logo and concept** — Kabir Ragipani
- **Homepage design** — Linen AI design supplied by Kabir, implemented locally in code; no art cropped from the design reference
- **Cover art** — AI-generated photo-real art created for GAMOX; Nova Bounce art is original procedural digital art. Full details in [`assets/CREDITS.md`](assets/CREDITS.md)
- **Fonts** — Archivo and Anton via Google Fonts, SIL Open Font License 1.1, self-hosted
- **LIGHTNING** — game, lobby, phone wheel and artwork by Kabir Ragipani, built on **Strada — Passo Sera** by [Leonxlnx and Strada contributors](https://github.com/Leonxlnx/Strada), MIT licence; full licence notices in `games/lightning/LICENSE` and `games/lightning/NOTICE.md`. Three.js and QR Code Generator are MIT-licensed by their authors. PeerJS (MIT) is used only for hosted-mode signalling

## Author

Built by **Kabir Ragipani** — software engineer and game developer, Hyderabad, India.
GitHub: [@kabir-ragipani](https://github.com/kabir-ragipani)

## Licence

All rights reserved for the GAMOX code, logo and artwork. Third-party components keep their own licences — Strada, Three.js, QR Code Generator and PeerJS are MIT-licensed by their authors; see [Credits](#credits), [`assets/CREDITS.md`](assets/CREDITS.md) and [`games/lightning/NOTICE.md`](games/lightning/NOTICE.md).

<div align="center">

**GAMOX — Scan • Connect • Play**

</div>
