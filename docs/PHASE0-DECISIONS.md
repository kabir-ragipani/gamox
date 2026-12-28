# GAMOX Phase 0 — Decision Note (2026-12-25)

> Historical note: Speed GAMOX was replaced completely by LIGHTNING in GAMOX 2026-12-28.20 (see README). This file records Phase 0 decisions as made.

**SCAN • CONNECT • PLAY** · Functionality first, UI later (Kabir). Phase 1 NOT started.

## Logo & palette (final, Kabir's — supersedes plan §2 orange X-Cross)
- Logo: Kabir's uploaded raster (`assets/logo/gamox-logo.png`, copy at
  `your_files/gamox-logo/kabir-logo-reference.png`): gradient G-controller mark,
  white GAMOX wordmark, gradient purple X, tagline SCAN • CONNECT • PLAY.
- Palette sampled from actual pixels: bg deep navy/black `#0A0A14`, ink `#09080E`,
  violet `#AC31FD`, magenta/purple X `#AD1CFB`, cyan `#21AFFB`, white `#FFFFFF`,
  muted `#9B9BB4`. Gradient violet→cyan is the brand accent (plan's "no purple
  gradients / orange #FF5A1F" is superseded by Kabir's logo).
- Applied as-is in Phase 0 test pages (header/splash only). Raster has smoke
  background, no transparency — clean/transparent/vector version = Phase 2 UI task.
  Old SVG concepts kept in `your_files/gamox-logo/`, superseded.

## What Phase 0 proved (evidence, localhost sandbox)
- Pairing prototype PASS (Playwright, TV page + phone page contexts):
  QR generated locally encoding controller URL+room+128-bit token (5-min expiry),
  room create/join over local Node `ws` signalling, analog steer/throttle/brake
  state arriving correctly (-0.6/0.85 → 0.4/0/0.9), handbrake button events
  down+up received, zero page errors. Screenshots: `tests/shots/`.
- Disconnect failsafe PASS: phone page closed → inputs zeroed (300ms rule),
  auto-pause signal fired (3s rule).
- Latency (localhost, WebSocket fallback echo, n=4): RTT p50 0.80ms, p95 1.10ms.
  **Localhost ≠ Bravia/Wi-Fi proof.** Real numbers come from Kabir checklist.
- Scan-to-connected in test: ~3.1s, dominated by the deliberate 3s WebRTC
  wait before fallback. On real LAN WebRTC should connect <1s or fallback
  timer can drop to 1.5s in Phase 1 tuning.

## What Phase 0 could NOT prove here
- **WebRTC DataChannel: UNPROVEN in sandbox.** Even same-page loopback timed
  out — headless Chromium mDNS `.local` host candidates don't resolve in this
  environment (`tests/rtc-loopback.mjs`). Code path is implemented (state
  unordered/unreliable + events reliable); real Bravia+OnePlus decides.
  WebSocket fallback is the proven transport today.
- **Strada: BLOCKED again.** Clone attempt 2026-12-25 (Kabir approved
  2026-12-24) timed out at 120s, no checkout, system execution-risk check
  fired. Track stopped immediately, no retry, nothing installed/run/copied,
  no substitute. Exact licences, controls list, dist size vs 25MiB limit:
  all still unconfirmed. **Alternative: Kabir downloads Strada ZIP himself
  (phone/laptop) and shares it, or gives plain-words go-ahead knowing
  processing it can run code.**
- **Bravia browser/GPU/WebRTC: UNCONFIRMED** until Kabir checklist
  (`your_files/GAMOX-PHASE0-BRAVIA-CHECKLIST.md`). Capability page built at
  `/tv/check.html`.

## Lovable
Connected ("Kabir's Lovable", free plan, verified via connector status/list).
**Skipped for Phase 0, deliberately:** Lovable cannot run the Node signalling
server, connector has no file upload (logo), and local prototype is already
testable/portable in `~/workspace/gamox/`. Using it would slow Phase 0 and
risk lock-in. Revisit in Phase 2 for hub UI exploration if Kabir wants;
no credits/payment spent.

## Decisions
- **Mode:** local Node server first (proven today, fully offline, LAN latency);
  hosted Cloudflare signalling in Phase 1 only if Bravia checklist shows
  browser+WebRTC work and TV+phone-only convenience is wanted. Same protocol.
- **Signalling:** own tiny `ws` room server (implemented), not PeerJS.
- **Transport:** WebRTC primary in code, WebSocket fallback proven; Phase 1
  must not ship until one of them is proven on Kabir's real Wi-Fi.
- **Strada bridge:** virtual-Gamepad first (unchanged), pending Strada access
  to confirm gamepad/controls from code.
- **Graphics preset start:** Auto-Low on Bravia until checklist fps evidence.

## Go / No-Go for Phase 1
**CONDITIONAL GO** — pairing/input/failsafe base is proven functional.
Phase 1 starts only after BOTH gates: (1) Kabir Bravia checklist results,
(2) Strada obtained (ZIP from Kabir or approved route) with licences read.
Building the Netflix hub UI before those gates would be UI on unproven ground.
