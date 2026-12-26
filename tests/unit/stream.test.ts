import { describe, expect, it } from 'vitest';
import { nextStreamLevel, preferH264, preferVP8, orderCodecs, isSoftwareDecode, STREAM_LADDER, STREAM_START_LEVEL } from '../../src/shared/stream';

describe('stream ladder', () => {
  it('Phase 3 ladder: 360/1.0 480/2.0 start 720/3.5, down 2 bad, up 15 good', () => {
    expect(STREAM_LADDER[0]).toMatchObject({ w: 640, h: 360, bitrate: 1_000_000 });
    expect(STREAM_LADDER[STREAM_START_LEVEL]).toMatchObject({ w: 854, h: 480, bitrate: 2_000_000 });
    expect(STREAM_LADDER[2]).toMatchObject({ w: 1280, h: 720, bitrate: 3_500_000 });
    // one bad interval: hold; second consecutive bad: step down
    let r = nextStreamLevel(2, 0, { lossRatio: 0.2 });
    expect(r.level).toBe(2); expect(r.badStreak).toBe(1);
    r = nextStreamLevel(r.level, 0, { lossRatio: 0.2 }, r.badStreak);
    expect(r.level).toBe(1);
    // good interval resets bad streak
    r = nextStreamLevel(1, 0, { tvFps: 12 }); expect(r.badStreak).toBe(1);
    r = nextStreamLevel(1, 0, { fps: 30, tvFps: 30 }, r.badStreak);
    expect(r.badStreak).toBe(0); expect(r.level).toBe(1);
    // up only after 15 good (=30s clean), not 14
    let u = { level: 1, goodStreak: 0, badStreak: 0 };
    for (let i = 0; i < 14; i++) u = nextStreamLevel(u.level, u.goodStreak, { fps: 30, lossRatio: 0, tvFps: 30 }, u.badStreak);
    expect(u.level).toBe(1);
    u = nextStreamLevel(u.level, u.goodStreak, { fps: 30, lossRatio: 0, tvFps: 30 }, u.badStreak);
    expect(u.level).toBe(2);
  });
  it('orderCodecs: H264 42e01f first, VP8 next, VP9/AV1 dropped; VP8-first flip', () => {
    const caps = [
      { mimeType: 'video/VP8' }, { mimeType: 'video/VP9' },
      { mimeType: 'video/H264', sdpFmtpLine: 'profile-level-id=640032' },
      { mimeType: 'video/H264', sdpFmtpLine: 'profile-level-id=42e01f' },
      { mimeType: 'video/AV1' }, { mimeType: 'video/rtx' },
    ];
    expect(orderCodecs([...caps]).map((c) => c.mimeType + (c.sdpFmtpLine || '')))
      .toEqual(['video/H264profile-level-id=42e01f', 'video/H264profile-level-id=640032', 'video/VP8', 'video/rtx']);
    expect(orderCodecs([...caps], true)[0].mimeType).toBe('video/VP8');
  });
  it('isSoftwareDecode thresholds + preferVP8 SDP', () => {
    expect(isSoftwareDecode(25, 0)).toBe(true);
    expect(isSoftwareDecode(5, 6)).toBe(true);
    expect(isSoftwareDecode(5, 0)).toBe(false);
    expect(isSoftwareDecode(undefined, undefined)).toBe(false);
    const sdp = ['m=video 9 UDP/TLS/RTP/SAVPF 96 99',
      'a=rtpmap:96 VP8/90000', 'a=rtpmap:99 H264/90000',
      'a=fmtp:99 profile-level-id=42e01f'].join('\r\n');
    expect(preferVP8(sdp)).toContain('SAVPF 96 99');
    expect(preferH264(sdp)).toContain('SAVPF 99 96');
  });
  it('grace period ignores still-scene fps drops, not loss', () => {
    expect(nextStreamLevel(1, 0, { fps: 2, tvFps: 2, grace: true }).level).toBe(1);
    // fps drop needs 2 bad intervals even outside grace; loss in grace counts
    let g = nextStreamLevel(1, 0, { fps: 2, tvFps: 2 });
    expect(g.level).toBe(1);
    expect(nextStreamLevel(g.level, 0, { fps: 2, tvFps: 2 }, g.badStreak).level).toBe(0);
    g = nextStreamLevel(1, 0, { lossRatio: 0.2, grace: true });
    expect(nextStreamLevel(g.level, 0, { lossRatio: 0.2, grace: true }, g.badStreak).level).toBe(0);
  });
  it('prefers H264, drops VP9/AV1', () => {
    const sdp = ['m=video 9 UDP/TLS/RTP/SAVPF 96 97 98 99 100 101 102',
      'a=rtpmap:96 VP8/90000', 'a=rtpmap:97 rtx/90000', 'a=fmtp:97 apt=96',
      'a=rtpmap:98 VP9/90000', 'a=rtcp-fb:98 nack pli',
      'a=rtpmap:99 H264/90000', 'a=fmtp:99 profile-level-id=42001f',
      'a=rtpmap:100 AV1/90000', 'a=rtpmap:101 rtx/90000', 'a=fmtp:101 apt=98',
      'a=rtpmap:102 rtx/90000', 'a=fmtp:102 apt=99'].join('\r\n');
    const out = preferH264(sdp);
    expect(out).toContain('m=video 9 UDP/TLS/RTP/SAVPF 99 102 96 97'); // 42001f H264 first
    // no orphan lines for dropped VP9/AV1 or their rtx
    expect(out).not.toContain('VP9'); expect(out).not.toContain('AV1');
    expect(out).not.toContain('apt=98'); expect(out).not.toContain('rtcp-fb:98');
  });
});
