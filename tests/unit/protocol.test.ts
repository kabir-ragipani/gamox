import { describe, expect, it } from 'vitest';
import {
  ACTIONS,
  BUTTONS,
  decodeState,
  encodeState,
  isNewerSeq,
  ZERO_STATE,
} from '../../src/shared/protocol';

describe('input protocol v2', () => {
  it('round-trips analog state', () => {
    const buf = encodeState({
      seq: 42,
      tSend: 123456,
      steer: -0.45,
      throttle: 1,
      brake: 0.85,
      look: 0.5,
      buttons: BUTTONS.handbrake,
    });
    expect(buf.byteLength).toBe(20);
    const s = decodeState(buf);
    expect(s.seq).toBe(42);
    expect(s.steer).toBeCloseTo(-0.45);
    expect(s.throttle).toBe(1);
    expect(s.brake).toBeCloseTo(0.85);
    expect(s.buttons & BUTTONS.handbrake).toBeTruthy();
    expect(s.version).toBe(2);
  });
  it('clamps out-of-range values', () => {
    const s = decodeState(
      encodeState({ seq: 1, tSend: 0, steer: 5, throttle: 2, brake: -1, look: 0, buttons: 0 }),
    );
    expect(s.steer).toBe(1);
    expect(s.throttle).toBe(1);
    expect(s.brake).toBe(0);
  });
  it('decodes from a Uint8Array view with offset (PeerJS binary)', () => {
    const inner = new Uint8Array(
      encodeState({ seq: 7, tSend: 0, steer: 0.25, throttle: 0, brake: 0, look: 0, buttons: 0 }),
    );
    const padded = new Uint8Array(24);
    padded.set(inner, 4);
    expect(decodeState(padded.subarray(4)).steer).toBeCloseTo(0.25);
  });
  it('latest-wins seq check handles wraparound', () => {
    expect(isNewerSeq(10, 9)).toBe(true);
    expect(isNewerSeq(9, 10)).toBe(false);
    expect(isNewerSeq(2, 65534)).toBe(true);
  });
  it('zero state and action table are sane', () => {
    expect(ZERO_STATE).toEqual({ steer: 0, throttle: 0, brake: 0, look: 0, buttons: 0 });
    expect(ACTIONS).toContain('handbrake');
    expect(new Set(ACTIONS).size).toBe(ACTIONS.length);
  });
});
