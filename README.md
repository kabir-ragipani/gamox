# GAMOX
**SCAN • CONNECT • PLAY** — Your TV is the console. Your phone is the controller.
Netflix-style TV games hub; phone QR-scans into a per-game Chrome controller.
First game: Strada (as-is, not recreated). Status: **Phase 0 spike + Linen homepage implemented** (pairing/input/failsafe
proven on localhost; TV homepage at `/tv/` reproduces Kabir's Linen design,
Play Strada opens real QR pairing; Strada build not yet installed — honest
state shown after phone connects; Bravia gate pending, see
`docs/PHASE0-DECISIONS.md`).
Run: `npm install && npm start` → TV `http://localhost:8080/tv/`, scan QR with phone (same Wi-Fi; use LAN IP instead of localhost for real devices).
Test: `npm test` (Phase 0 pairing/input/failsafe). Homepage QA:
`BASE=http://localhost:8080 node tests/homepage-test.mjs` (1920x1080 shots,
D-pad, pairing two-page). Asset credits: `assets/CREDITS.md`.
