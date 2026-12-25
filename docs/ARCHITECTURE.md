# GAMOX architecture & tech-stack audit

## Planned vs actual (honest audit, 2026-12-26)

| | Planned (GAMOX-PLAN.md) | Actual today |
|---|---|---|
| Language | Vanilla TypeScript | Vanilla JavaScript (ES modules) + JSDoc types |
| Bundler | Vite | None — GitHub Pages serves source files directly |
| Hub | `apps/tv` entry | `apps/tv/index.html` (markup + inline CSS/JS, ~34 KB) |
| Controller | `apps/controller` entry | `apps/controller/index.html` shell (5 KB) + `controller.css` + `controller.js` |
| Shared | protocol package | `packages/protocol/protocol.js`, `packages/bridge/strada-bridge.js` |
| Signalling | Cloudflare Worker (hosted) + local Node | PeerJS cloud signalling (hosted) + local Node `server/server.mjs` |
| Transport | WebRTC DataChannel + WS fallback | Same: unordered state channel, reliable events, WS fallback |

GitHub's language bar showed mostly HTML because the hub and (previously)
controller kept CSS/JS inline in `.html` files, and the Strada game bundle is
excluded as vendored/generated. The controller is now modular; the TV hub is
the remaining inline file.

## Why no Vite/TypeScript build yet

- GitHub Pages currently deploys the `main` branch as-is: zero build, zero
  cost, the hosted URL Kabir plays on cannot break from a failed build.
- The code is small (~60 KB of GAMOX-authored code) and already modular ES
  modules with JSDoc types, so a bundler would add tooling without changing
  runtime behaviour or latency. Input latency is dominated by transport,
  not by module loading (controller loads once, before pairing completes).
- TypeScript + Vite remains the migration path when the hub grows (more
  games, settings, accounts): move `apps/*` + `packages/*` into a Vite
  workspace, rename `.js` → `.ts` (JSDoc types carry over), deploy via a
  GitHub Actions Pages workflow. Estimated effort: half a day, no rewrite.

## Module map

- `apps/tv/index.html` — Netflix-style hub, QR pairing, game launch, failsafe
  watchdog, debug HUD. (Next modularisation candidate, same pattern as
  controller: `tv.css` + `tv.js`.)
- `apps/controller/` — phone steering console: `index.html` shell,
  `controller.css`, `controller.js` (input capture, Controls panel, transport).
- `packages/protocol/protocol.js` — binary input protocol v2 (20-byte analog
  state, latest-wins) + button/action tables. Shared by hub, controller, bridge.
- `packages/bridge/strada-bridge.js` — virtual standard Gamepad inside the
  Strada page; the only integration patch in the game.
- `server/server.mjs` — local mode: static hosting + WebSocket signalling
  for same-Wi-Fi play without internet.
- `games/strada/` — Strada as-is (MIT, Leonxlnx), untouched except one
  bridge `<script>` tag.
- `tests/` — Playwright end-to-end (pairing, driving, panel, failsafe),
  homepage and controller screenshot suites.

## Input latency design

Pointer Events with capture + coalesced events → state → 60 Hz latest-wins
send tick → unordered WebRTC state channel (no head-of-line blocking) /
WebSocket fallback → hub → virtual gamepad. Discrete actions are immediate
reliable events. Visuals use transform/opacity only. Failsafe: inputs zero
after 300 ms silence, auto-pause after 3 s.
