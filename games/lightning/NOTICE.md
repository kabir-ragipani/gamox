# Third-party game notice

This folder is the production build of **Strada — Passo Sera** by
**Leonxlnx and Strada contributors**, included in LIGHTNING under the MIT
licence. See `LICENSE` in this folder for the full copyright and licence
notice, which must be preserved in all copies.

- Three.js — MIT licence, see `THREE-LICENSE.txt`.
- QR Code Generator by Kazuhiko Arase — MIT licence, see `QR-LICENSE.txt`.
- The separately licensed film soundtrack tracks are not bundled.

LIGHTNING integration changes (branding only, gameplay unchanged):
display names rebranded to LIGHTNING (game title, car names, route/sector
names, brand artwork) via string replacement in the production bundle and
`index.html`; one added `<script>` tag loads
`../../packages/bridge/lightning-bridge.js`, which presents the phone
controller as a virtual standard gamepad; NPC traffic spawn spacing reads
a density factor set by the bridge from LIGHTNING settings. Original
authorship and licence notices above are unchanged.
