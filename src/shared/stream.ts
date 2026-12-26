// Smooth-mode stream ladder: smoothness > clarity (Kabir). Start 480p,
// drop to 360p fast on any trouble, step up to 720p only when sender + TV
// decode stats prove headroom. Hysteresis: 3 good 2s intervals up, 1 bad down.
// Capture is DIRECT from the game WebGL canvas (captureStream); scaling is
// done by the encoder via scaleResolutionDownBy. NEVER copy the WebGL canvas
// through a 2D drawImage: preserveDrawingBuffer=false makes that blank/black
// (Kabir v.9: blank TV, sound only on phone).
export interface StreamLevel { w: number; h: number; bitrate: number }
export const STREAM_LADDER: StreamLevel[] = [
  { w: 640, h: 360, bitrate: 900_000 },
  { w: 854, h: 480, bitrate: 1_500_000 },
  { w: 1280, h: 720, bitrate: 3_000_000 },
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
): { level: number; goodStreak: number } {
  // Grace (Claude Phase 2): still menu/grid scenes encode ~0 fps by design;
  // dropping the ladder for that punishes the first seconds of every session.
  const bad =
    (s.lossRatio ?? 0) > 0.05 ||
    (!s.grace && s.fps !== undefined && s.fps > 0 && s.fps < 20) ||
    (!s.grace && s.tvFps !== undefined && s.tvFps > 0 && s.tvFps < 20) ||
    s.qualityLimitation === 'cpu' ||
    s.qualityLimitation === 'bandwidth';
  if (bad) return { level: Math.max(0, level - 1), goodStreak: 0 };
  const good =
    (s.fps !== undefined && s.fps >= 27) &&
    (s.lossRatio ?? 0) < 0.01 &&
    (s.tvFps === undefined || s.tvFps === 0 || s.tvFps >= 27);
  if (!good) return { level, goodStreak: 0 };
  const streak = goodStreak + 1;
  if (streak >= 3 && level < STREAM_LADDER.length - 1)
    return { level: level + 1, goodStreak: 0 };
  return { level, goodStreak: streak };
}
// Reorder m=video payloads: H264 first (TV hardware decode), then VP8,
// drop VP9/AV1 (software decode on weak TVs = stuck stream). Dropped codecs'
// rtpmap/fmtp/rtcp-fb lines AND their rtx (apt=) must go too — orphan lines
// make some browsers reject the whole SDP (call never connects).
export function preferH264(sdp: string): string {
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
  if (![...codecOf.values()].some((c) => c === 'H264')) return sdp;
  const rank = (pt: string) => {
    const c = codecOf.get(pt) || '';
    if (c === 'H264') return 0;
    if (c === 'RTX' && codecOf.get(aptOf.get(pt) || '') === 'H264') return 1;
    if (c === 'VP8') return 2;
    if (c === 'RTX') return 3;
    return 4; // red/ulpfec etc. keep last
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
