# Strada — Passo Sera (third-party game, included as-is)

This folder is the production build of **Strada — Passo Sera** by
**Leonxlnx and Strada contributors**, included in GAMOX under the MIT
licence. See `LICENSE` in this folder for the full copyright and licence
notice, which must be preserved in all copies.

- Three.js — MIT licence, see `THREE-LICENSE.txt`.
- QR Code Generator by Kazuhiko Arase — MIT licence, see `QR-LICENSE.txt`.
- The separately licensed film soundtrack tracks are not bundled.

GAMOX integration: the only modification is one added `<script>` tag in
`index.html` loading `../../packages/bridge/strada-bridge.js`, which
presents the phone controller as a virtual standard gamepad. No game code
or assets were changed.
