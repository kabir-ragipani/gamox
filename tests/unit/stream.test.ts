import { describe, expect, it } from 'vitest';
import { nextStreamLevel, preferH264, STREAM_LADDER, STREAM_START_LEVEL } from '../../src/shared/stream';

describe('stream ladder', () => {
  it('starts at 480p, floor 360p, steps down fast, up slow', () => {
    expect(STREAM_LADDER[STREAM_START_LEVEL]).toMatchObject({ w: 854, h: 480, bitrate: 1_500_000 });
    expect(STREAM_LADDER[0]).toMatchObject({ w: 640, h: 360, bitrate: 900_000 });
    expect(nextStreamLevel(2, 0, { lossRatio: 0.2 }).level).toBe(1);
    expect(nextStreamLevel(1, 0, { tvFps: 12 }).level).toBe(0);
    expect(nextStreamLevel(0, 0, { fps: 10 }).level).toBe(0);
    let r = { level: 0, goodStreak: 0 };
    for (let i = 0; i < 3; i++) r = nextStreamLevel(r.level, r.goodStreak, { fps: 30, lossRatio: 0, tvFps: 30 });
    expect(r.level).toBe(1);
  });
  it('grace period ignores still-scene fps drops, not loss', () => {
    expect(nextStreamLevel(1, 0, { fps: 2, tvFps: 2, grace: true }).level).toBe(1);
    expect(nextStreamLevel(1, 0, { fps: 2, tvFps: 2 }).level).toBe(0);
    expect(nextStreamLevel(1, 0, { lossRatio: 0.2, grace: true }).level).toBe(0);
  });
  it('prefers H264, drops VP9/AV1', () => {
    const sdp = ['m=video 9 UDP/TLS/RTP/SAVPF 96 97 98 99 100 101 102',
      'a=rtpmap:96 VP8/90000', 'a=rtpmap:97 rtx/90000', 'a=fmtp:97 apt=96',
      'a=rtpmap:98 VP9/90000', 'a=rtcp-fb:98 nack pli',
      'a=rtpmap:99 H264/90000', 'a=fmtp:99 profile-level-id=42001f',
      'a=rtpmap:100 AV1/90000', 'a=rtpmap:101 rtx/90000', 'a=fmtp:101 apt=98',
      'a=rtpmap:102 rtx/90000', 'a=fmtp:102 apt=99'].join('\r\n');
    const out = preferH264(sdp);
    expect(out).toContain('m=video 9 UDP/TLS/RTP/SAVPF 99 102 96 97');
    // no orphan lines for dropped VP9/AV1 or their rtx
    expect(out).not.toContain('VP9'); expect(out).not.toContain('AV1');
    expect(out).not.toContain('apt=98'); expect(out).not.toContain('rtcp-fb:98');
  });
});
