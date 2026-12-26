import { describe, expect, it } from 'vitest';
import { axisFromSteer, steerFromWheelDeg, WHEEL_FULL_LOCK_DEG } from '../../src/shared/steering';

describe('steering feel', () => {
  it('untouched is exactly zero, full lock at 62deg', () => {
    expect(steerFromWheelDeg(0)).toBe(0);
    expect(steerFromWheelDeg(0.5)).toBe(0);
    expect(WHEEL_FULL_LOCK_DEG).toBe(62);
    expect(steerFromWheelDeg(62)).toBe(1);
    expect(steerFromWheelDeg(-62)).toBe(-1);
    expect(steerFromWheelDeg(31)).toBeGreaterThan(0.5);
    expect(steerFromWheelDeg(-31)).toBeLessThan(-0.5);
    expect(steerFromWheelDeg(15)).toBeGreaterThan(0.2);
  });
  it('axis compensates game deadzone, zero stays zero', () => {
    expect(axisFromSteer(0)).toBe(0);
    expect(axisFromSteer(1)).toBe(1);
    expect(axisFromSteer(-1)).toBe(-1);
    // game turn = (|axis|-0.098)/0.902 must equal requested steer
    for (const s of [0.1, 0.3, 0.5, 0.8]) {
      const turn = (Math.abs(axisFromSteer(s)) - 0.098) / 0.902;
      expect(turn).toBeCloseTo(s, 6);
    }
  });
});
