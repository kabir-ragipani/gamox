/**
 * ICE configuration — same-Wi-Fi fast path first (host candidates win by
 * priority), then STUN, then free TURN relay for hotspot / AP-isolation /
 * CGNAT networks where direct ICE cannot connect (Kabir friend test
 * 2026-12-26: phone hotspot host + laptop client, stuck Connecting).
 *
 * TURN: OpenRelay free public TURN (Metered). Ports 80/443 UDP+TCP and
 * TURNS/TLS 443 bypass hotspot/firewall restrictions. Free shared service,
 * no SLA, ~20 GB/mo fair use — relay only used when direct fails, and
 * controller input is tiny. Video in Smooth mode may relay at 480p.
 * Media stays DTLS-SRTP encrypted; TURN only forwards ciphertext.
 */
export const ICE_SERVERS: RTCIceServer[] = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] },
  {
    urls: [
      // Fewer TURN urls = faster ICE gathering; host candidates must win
      // quickly on same Wi-Fi (500ms relay-fallback bug 2026-12-26).
      'turn:openrelay.metered.ca:443',
      'turn:openrelay.metered.ca:443?transport=tcp',
      'turns:openrelay.metered.ca:443?transport=tcp',
    ],
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
];

export const ICE_CONFIG: RTCConfiguration = {
  iceServers: ICE_SERVERS,
  iceCandidatePoolSize: 2,
  iceTransportPolicy: 'all',
  bundlePolicy: 'max-bundle',
  rtcpMuxPolicy: 'require',
};
