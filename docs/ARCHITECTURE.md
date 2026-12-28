# GAMOX architecture & tech-stack audit

## Planned vs actual (audit 2026-12-26; LIGHTNING replacement 2026-12-28.20)

| | Planned (GAMOX-PLAN.md) | Actual today |
|---|---|---|
| Language | Vanilla TypeScript | Vanilla TypeScript, `strict: true` |
| Bundler | Vite | Vite multi-page build; GitHub Actions deploys `dist/` to Pages |
| Hub | `apps/tv` entry | `apps/tv/index.html` shell + `src/tv/main.ts` + `src/tv/tv.css` |
| Controller | `apps/controller` entry | `apps/controller/` (remote + Smooth host) and `apps/lightning-controller/` (LIGHTNING phone wheel) |
| Game lobby | — | `apps/lightning/` LIGHTNING lobby (cars/modes/settings/QR/keyboard), `← GAMOX` back to hub |
| Shared | protocol package | `src/shared/protocol.ts` (typed, unit-tested), `packages/bridge/lightning-bridge.js` |
| Signalling | Cloudflare Worker (hosted) + local Node | PeerJS cloud signalling (hosted) + local Node `server/server.mjs` |
| Transport | WebRTC DataChannel + WS fallback | Same: unordered state channel, reliable events, WS fallback |

GitHub's language bar showed mostly HTML because the hub and (previously)
controller kept CSS/JS inline in `.html` files, and the game bundle is
excluded as vendored/generated. The controller is now modular; the TV hub is
the remaining inline file.

## Build & deploy

`npm run build` = typecheck + Vite build + copy static trees (`assets/`,
`games/`, `packages/`) into `dist/` unprocessed, so the ~64 MB LIGHTNING bundle
is never touched by the bundler. Public URLs are unchanged (`/`,
`/apps/tv/`, `/apps/controller/`, `/apps/lightning/`, `/apps/lightning-controller/`, `/games/lightning/`). One service worker at root scope (`sw.js`, shell `gamox-shell-v20`): no download on hub/lobby visit, essential-first LIGHTNING download on Play, old game caches deleted after the new version completes. CI + Actions deploy workflows are ready in `docs/workflows/`; moving them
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
- `apps/controller/` + `src/controller/` — phone homepage remote + Smooth
  phone host (LIGHTNING renders on phone, video streams to TV): clean
  driving surface, R Recover, Controls panel, input capture, transport.
- `apps/lightning/` + `src/lightning/` — LIGHTNING lobby: IGNITION homepage,
  4-car rail/garage, modes, settings, Play-now QR scanner with
  Play-with-keyboard below the QR, pause-menu Exit to lobby, ← GAMOX back.
- `apps/lightning-controller/` + `src/lightning-controller/` — LIGHTNING
  phone wheel: exact premium steering, R Recover beside Controls.
- `src/shared/protocol.ts` — binary input protocol v2 (20-byte analog
  state, latest-wins) + button/action tables, unit-tested in `tests/unit/`.
- `packages/bridge/lightning-bridge.js` — virtual standard Gamepad inside
  the LIGHTNING page; the only integration patch in the game. GAMOX copy
  accepts both `lightning:1` (lobby) and `gamox:1` (hub direct/Smooth host)
  messages, exempts Smooth phone-host from the render governor, and keeps
  the opt-in diagnostics toggle. Internal game prefs key
  `strada-passo-sera-1` is unchanged so existing saves/settings survive.
- `server/server.mjs` — local mode: static hosting + WebSocket signalling
  for same-Wi-Fi play without internet.
- `games/lightning/` — LIGHTNING game build copied byte-for-byte from the
  LIGHTNING repo (2026-12-28.7 + set-muted/explicit-index general fixes;
  no recompression, no portal files), MIT base attribution in NOTICE.md.
- `tests/` — Playwright end-to-end (pairing, driving, panel, failsafe),
  homepage and controller screenshot suites.

## Input latency design

Pointer Events with capture + coalesced events → state → 60 Hz latest-wins
send tick → unordered WebRTC state channel (no head-of-line blocking) /
WebSocket fallback → hub → virtual gamepad. Discrete actions are immediate
reliable events. Visuals use transform/opacity only. Failsafe: inputs zero
after 300 ms silence, auto-pause after 3 s.
