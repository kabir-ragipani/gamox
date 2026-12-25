# GAMOX
**SCAN • CONNECT • PLAY** — Your TV is the console. Your phone is the controller.
Netflix-style TV games hub; phone QR-scans into a per-game Chrome controller.
First game: Strada (as-is, not recreated). Status: **Phase 0 spike** (pairing +
input transport + failsafe proven on localhost; Bravia/Strada gates pending —
see `docs/PHASE0-DECISIONS.md`). Functionality first, UI later.
Run: `npm install && npm start` → TV `http://localhost:8080/tv/`, scan QR with phone (same Wi-Fi; use LAN IP instead of localhost for real devices).
Test: `npm test` (Playwright two-page pairing/input/failsafe evidence).
