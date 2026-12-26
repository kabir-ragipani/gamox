// Smooth-mode stream ladder: start at 540p (weak 2 GB TV decodes easily),
// step up only when sender + TV decode stats prove headroom, step down fast
// on loss / low fps. Hysteresis: 3 good 2s intervals to go up, 1 bad to go down.
export interface StreamLevel { w: number; h: number; bitrate: number; scaleDownBy: number }
export const CAPTURE_W = 1600;
export const CAPTURE_H = 900;
export const STREAM_LADDER: StreamLevel[] = [
  { w: 960, h: 540, bitrate: 2_500_000, scaleDownBy: CAPTURE_W / 960 },
  { w: 1280, h: 720, bitrate: 4_000_000, scaleDownBy: CAPTURE_W / 1280 },
  { w: 1600, h: 900, bitrate: 6_000_000, scaleDownBy: 1 },
];
export interface StreamSample {
  fps?: number; // sender encoded fps
  lossRatio?: number; // 0..1 packets lost in interval
  tvFps?: number; // TV decoded fps (0/undefined = unknown)
  qualityLimitation?: string; // 'cpu' | 'bandwidth' | 'none'
}
export function nextStreamLevel(
  level: number,
  goodStreak: number,
  s: StreamSample,
): { level: number; goodStreak: number } {
  const bad =
    (s.lossRatio ?? 0) > 0.05 ||
    (s.fps !== undefined && s.fps > 0 && s.fps < 20) ||
    (s.tvFps !== undefined && s.tvFps > 0 && s.tvFps < 20) ||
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
// drop VP9/AV1 (software decode on weak TVs = stuck stream).
export function preferH264(sdp: string): string {
  const lines = sdp.split(/\r\n|\n/);
  const codecOf = new Map<string, string>();
  for (const l of lines) {
    const m = l.match(/^a=rtpmap:(\d+) ([A-Za-z0-9-]+)\//);
    if (m) codecOf.set(m[1], m[2].toUpperCase());
  }
  return lines
    .map((l) => {
      const m = l.match(/^m=video (\d+) (\S+) (.+)$/);
      if (!m) return l;
      const pts = m[3].trim().split(/\s+/);
      const rank = (pt: string) => {
        const c = codecOf.get(pt) || '';
        if (c === 'H264') return 0;
        if (c === 'VP8') return 1;
        if (c === 'VP9' || c === 'AV1') return 9;
        return 2; // rtx/red/ulpfec keep after primaries
      };
      const kept = pts.filter((pt) => rank(pt) < 9);
      kept.sort((a, b) => rank(a) - rank(b));
      return kept.length ? `m=video ${m[1]} ${m[2]} ${kept.join(' ')}` : l;
    })
    .join('\r\n');
}
