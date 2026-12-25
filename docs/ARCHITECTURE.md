# GAMOX architecture & tech-stack audit

## Planned vs actual (audit 2026-12-26, after refactor)

| | Planned (GAMOX-PLAN.md) | Actual today |
|---|---|---|
| Language | Vanilla TypeScript | Vanilla TypeScript, `strict: true` |
| Bundler | Vite | Vite multi-page build; GitHub Actions deploys `dist/` to Pages |
| Hub | `apps/tv` entry | `apps/tv/index.html` shell + `src/tv/main.ts` + `src/tv/tv.css` |
| Controller | `apps/controller` entry | `apps/controller/index.html` shell + `src/controller/main.ts` + `controller.css` |
| Shared | protocol package | `src/shared/protocol.ts` (typed, unit-tested), `packages/bridge/strada-bridge.js` |
| Signalling | Cloudflare Worker (hosted) + local Node | PeerJS cloud signalling (hosted) + local Node `server/server.mjs` |
| Transport | WebRTC DataChannel + WS fallback | Same: unordered state channel, reliable events, WS fallback |

GitHub's language bar showed mostly HTML because the hub and (previously)
controller kept CSS/JS inline in `.html` files, and the Strada game bundle is
excluded as vendored/generated. The controller is now modular; the TV hub is
the remaining inline file.

## Build & deploy

`npm run build` = typecheck + Vite build + copy static trees (`assets/`,
`games/`, `packages/`) into `dist/` unprocessed, so the 92 MB Strada bundle
is never touched by the bundler. Public URLs are unchanged (`/`,
`/apps/tv/`, `/apps/controller/`, `/games/strada/`). CI + Actions deploy workflows are ready in `docs/workflows/`; moving them
to `.github/workflows/` needs a one-time `gh auth refresh -s workflow`
by the repo owner (current token lacks `workflow` scope). Until then
`npm run deploy:pages` builds and pushes `dist/` to the `gh-pages` branch
that Pages serves — same output, manual trigger. Local mode: `npm run build && npm start`
serves `dist/` + signalling; `npm run dev` is Vite with `/signal` proxied.

Bundle sizes (2026-12-26): TV JS 14.1 KB (5.7 KB gzip), controller JS
9.0 KB (3.5 KB gzip), shared protocol 1.7 KB, CSS ~20 KB total.

## Module map

- `apps/tv/index.html` + `src/tv/` — Netflix-style hub, QR pairing, game
  launch, failsafe watchdog, debug HUD.
- `apps/controller/` + `src/controller/` — phone steering console: clean
  driving surface, Controls panel, input capture, transport.
- `src/shared/protocol.ts` — binary input protocol v2 (20-byte analog
  state, latest-wins) + button/action tables, unit-tested in `tests/unit/`.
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
