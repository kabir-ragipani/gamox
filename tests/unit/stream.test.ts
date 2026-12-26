import { describe, expect, it } from 'vitest';
import { nextStreamLevel, preferH264, STREAM_LADDER } from '../../src/shared/stream';

describe('stream ladder', () => {
  it('starts at 540p and steps down fast, up slow', () => {
    expect(STREAM_LADDER[0]).toMatchObject({ w: 960, h: 540, bitrate: 2_500_000 });
    expect(nextStreamLevel(2, 0, { lossRatio: 0.2 }).level).toBe(1);
    expect(nextStreamLevel(1, 0, { tvFps: 12 }).level).toBe(0);
    expect(nextStreamLevel(0, 0, { fps: 10 }).level).toBe(0);
    let r = { level: 0, goodStreak: 0 };
    for (let i = 0; i < 3; i++) r = nextStreamLevel(r.level, r.goodStreak, { fps: 30, lossRatio: 0, tvFps: 30 });
    expect(r.level).toBe(1);
  });
  it('prefers H264, drops VP9/AV1', () => {
    const sdp = ['m=video 9 UDP/TLS/RTP/SAVPF 96 97 98 99 100',
      'a=rtpmap:96 VP8/90000', 'a=rtpmap:97 rtx/90000', 'a=rtpmap:98 VP9/90000',
      'a=rtpmap:99 H264/90000', 'a=rtpmap:100 AV1/90000'].join('\r\n');
    const out = preferH264(sdp);
    expect(out).toContain('m=video 9 UDP/TLS/RTP/SAVPF 99 96 97');
  });
});
