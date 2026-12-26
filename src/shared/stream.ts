// Smooth-mode stream ladder (Claude Phase 3): smoothness > clarity.
// 360p/1.0M floor, start 480p/2.0M, 720p/3.5M only after 15 good 2s
// intervals (=30s clean). Down after 2 consecutive bad intervals (one
// transient spike must not collapse quality). First 8s = grace.
// Capture is DIRECT from the game WebGL canvas (captureStream); scaling is
// done by the encoder via scaleResolutionDownBy. NEVER copy the WebGL canvas
// through a 2D drawImage: preserveDrawingBuffer=false makes that blank/black
// (Kabir v.9: blank TV, sound only on phone).
export interface StreamLevel { w: number; h: number; bitrate: number }
export const STREAM_LADDER: StreamLevel[] = [
  { w: 640, h: 360, bitrate: 1_000_000 },
  { w: 854, h: 480, bitrate: 2_000_000 },
  { w: 1280, h: 720, bitrate: 3_500_000 },
];
export const STREAM_START_LEVEL = 1; // 480p
export interface StreamSample {
  fps?: number; // sender encoded fps
  lossRatio?: number; // 0..1 packets lost in interval
  tvFps?: number; // TV decoded fps (0/undefined = unknown)
  qualityLimitation?: string; // 'cpu' | 'bandwidth' | 'none'
  grace?: boolean; // first ~8s / still scene: ignore fps-based drops
}
export function nextStreamLevel(
  level: number,
  goodStreak: number,
  s: StreamSample,
  badStreak = 0,
): { level: number; goodStreak: number; badStreak: number } {
  // Grace (Claude Phase 2): still menu/grid scenes encode ~0 fps by design;
  // dropping the ladder for that punishes the first seconds of every session.
  const bad =
    (s.lossRatio ?? 0) > 0.05 ||
    (!s.grace && s.fps !== undefined && s.fps > 0 && s.fps < 20) ||
    (!s.grace && s.tvFps !== undefined && s.tvFps > 0 && s.tvFps < 20) ||
    s.qualityLimitation === 'cpu' ||
    s.qualityLimitation === 'bandwidth';
  if (bad) {
    const bs = badStreak + 1;
    return bs >= 2
      ? { level: Math.max(0, level - 1), goodStreak: 0, badStreak: 0 }
      : { level, goodStreak: 0, badStreak: bs };
  }
  const good =
    (s.fps !== undefined && s.fps >= 27) &&
    (s.lossRatio ?? 0) < 0.01 &&
    (s.tvFps === undefined || s.tvFps === 0 || s.tvFps >= 27);
  if (!good) return { level, goodStreak: 0, badStreak: 0 };
  const streak = goodStreak + 1;
  if (streak >= 15 && level < STREAM_LADDER.length - 1)
    return { level: level + 1, goodStreak: 0, badStreak: 0 };
  return { level, goodStreak: streak, badStreak: 0 };
}
// Reorder m=video payloads: H264 first (TV hardware decode), then VP8,
// drop VP9/AV1 (software decode on weak TVs = stuck stream). Dropped codecs'
// rtpmap/fmtp/rtcp-fb lines AND their rtx (apt=) must go too — orphan lines
// make some browsers reject the whole SDP (call never connects).
// Order RTCRtpCodecCapability list for setCodecPreferences (raw PC path,
// Claude Phase 3: proper API instead of SDP editing where available).
// H264 profile 42e01f (constrained baseline, TV HW decode) first, then
// other H264, then VP8; VP9/AV1 dropped; rtx/red/ulpfec kept last.
// preferVp8 flips VP8 first (software-decode escape hatch, tried once).
export function orderCodecs<T extends { mimeType: string; sdpFmtpLine?: string }>(
  codecs: T[], preferVp8 = false,
): T[] {
  const name = (c: T) => (c.mimeType.split('/')[1] || '').toUpperCase();
  const kept = codecs.filter((c) => !['VP9', 'AV1'].includes(name(c)));
  const rank = (c: T) => {
    const n = name(c);
    if (preferVp8 && n === 'VP8') return 0;
    if (n === 'H264') return /42e01f/i.test(c.sdpFmtpLine || '') ? 1 : 2;
    if (n === 'VP8') return 3;
    if (n === 'RTX') return 4;
    return 5;
  };
  return kept.sort((a, b) => rank(a) - rank(b));
}
// Software-decode detection (TV inbound stats): decode >20ms/frame at 30fps
// leaves no headroom; rising dropped frames confirms it.
export function isSoftwareDecode(decodeMs?: number, droppedDelta?: number): boolean {
  return (decodeMs !== undefined && decodeMs > 20) || (droppedDelta ?? 0) >= 5;
}
export function preferH264(sdp: string): string { return preferCodec(sdp, false); }
export function preferVP8(sdp: string): string { return preferCodec(sdp, true); }
// PeerJS path has no setCodecPreferences hook: cleaned SDP reorder fallback.
function preferCodec(sdp: string, vp8First: boolean): string {
  const lines = sdp.split(/\r\n|\n/);
  const codecOf = new Map<string, string>();
  const aptOf = new Map<string, string>();
  for (const l of lines) {
    const m = l.match(/^a=rtpmap:(\d+) ([A-Za-z0-9-]+)\//);
    if (m) codecOf.set(m[1], m[2].toUpperCase());
    const f = l.match(/^a=fmtp:(\d+) .*apt=(\d+)/);
    if (f) aptOf.set(f[1], f[2]);
  }
  const dropped = new Set<string>();
  for (const [pt, c] of codecOf) if (c === 'VP9' || c === 'AV1') dropped.add(pt);
  for (const [pt, apt] of aptOf) if (dropped.has(apt)) dropped.add(pt);
  if (![...codecOf.values()].some((c) => c === 'H264' || c === 'VP8')) return sdp;
  const profileOf = new Map<string, string>();
  for (const l of lines) {
    const f = l.match(/^a=fmtp:(\d+) .*profile-level-id=([0-9a-fA-F]+)/);
    if (f) profileOf.set(f[1], f[2].toLowerCase());
  }
  const rank = (pt: string) => {
    const c = codecOf.get(pt) || '';
    const aptCodec = codecOf.get(aptOf.get(pt) || '') || '';
    if (vp8First && c === 'VP8') return 0;
    if (c === 'H264') return profileOf.get(pt) === '42e01f' ? 1 : 2;
    if (c === 'RTX' && aptCodec === 'H264') return 3;
    if (c === 'VP8') return 4;
    if (c === 'RTX') return 5;
    return 6; // red/ulpfec etc. keep last
  };
  return lines
    .filter((l) => {
      const m = l.match(/^a=(?:rtpmap|fmtp|rtcp-fb):(\d+)\b/);
      return !(m && dropped.has(m[1]));
    })
    .map((l) => {
      const m = l.match(/^m=video (\d+) (\S+) (.+)$/);
      if (!m) return l;
      const kept = m[3].trim().split(/\s+/).filter((pt) => !dropped.has(pt));
      kept.sort((a, b) => rank(a) - rank(b));
      return kept.length ? `m=video ${m[1]} ${m[2]} ${kept.join(' ')}` : l;
    })
    .join('\r\n');
}
