/**
 * Steering feel (Kabir 2026-12-26: auto-stabilising, slow, incomplete turn).
 * Diagnosis numbers: old full lock needed 115deg of finger rotation, then
 * expo 1.12 softened it, then the game's own gamepad deadzone
 * J2 = (|axis|-0.098)/0.902 ate the first ~10%. A natural 50deg drag gave
 * steer 0.39 -> game turn 0.32. Turning felt slow and never complete.
 * Fix: 62deg full lock, slight boost curve, deadzone compensation in bridge.
 */
export const WHEEL_FULL_LOCK_DEG = 62;
export const STEER_DEADZONE = 0.015;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Wheel drag angle (deg) -> normalized steer -1..1. Untouched = exactly 0. */
export function steerFromWheelDeg(deg: number): number {
  const v = clamp(deg / WHEEL_FULL_LOCK_DEG, -1, 1);
  if (Math.abs(v) < STEER_DEADZONE) return 0;
  // rescale past deadzone so response starts immediately, mild boost expo
  const t = (Math.abs(v) - STEER_DEADZONE) / (1 - STEER_DEADZONE);
  return Math.sign(v) * Math.pow(t, 0.92);
}

/**
 * Steer -> virtual gamepad axis, compensating the game's built-in
 * deadzone (|axis|-0.098)/0.902 so small inputs actually turn the car.
 * 0 stays exactly 0 (no auto-steer), full lock stays exactly +-1.
 */
export function axisFromSteer(steer: number): number {
  const s = clamp(steer, -1, 1);
  if (s === 0) return 0;
  return Math.sign(s) * Math.min(1, 0.098 + 0.902 * Math.abs(s));
}
