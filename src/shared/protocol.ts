/**
 * GAMOX input protocol v2 — shared by TV hub, phone controller and bridge.
 * Analog state binary, 20 bytes, latest-wins at high rate:
 *   seq u16 | tSend u32 | steer i16 (-1000..1000) | throttle u16 (0..1000)
 *   brake u16 (0..1000) | look i16 (-1000..1000) | buttons u32 | version u16
 * Discrete actions travel as reliable events: {action, down, seq}.
 */
export const PROTOCOL_VERSION = 2;

export interface InputState {
  steer: number;
  throttle: number;
  brake: number;
  look: number;
  buttons: number;
}

export interface StatePacket extends InputState {
  seq: number;
  tSend: number;
  version: number;
}

export interface InputEvent {
  action: string;
  down: boolean;
  seq: number;
}

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

export function encodeState(s: InputState & { seq: number; tSend: number }): ArrayBuffer {
  const buf = new ArrayBuffer(20);
  const v = new DataView(buf);
  v.setUint16(0, s.seq & 0xffff);
  v.setUint32(2, s.tSend >>> 0);
  v.setInt16(6, Math.round(clamp(s.steer, -1, 1) * 1000));
  v.setUint16(8, Math.round(clamp(s.throttle, 0, 1) * 1000));
  v.setUint16(10, Math.round(clamp(s.brake, 0, 1) * 1000));
  v.setInt16(12, Math.round(clamp(s.look ?? 0, -1, 1) * 1000));
  v.setUint32(14, (s.buttons ?? 0) >>> 0);
  v.setUint16(18, PROTOCOL_VERSION);
  return buf;
}

export function decodeState(buf: ArrayBuffer | ArrayBufferView): StatePacket {
  const v =
    buf instanceof ArrayBuffer
      ? new DataView(buf)
      : new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (v.byteLength >= 20)
    return {
      seq: v.getUint16(0),
      tSend: v.getUint32(2),
      steer: v.getInt16(6) / 1000,
      throttle: v.getUint16(8) / 1000,
      brake: v.getUint16(10) / 1000,
      look: v.getInt16(12) / 1000,
      buttons: v.getUint32(14),
      version: v.getUint16(18),
    };
  return {
    seq: v.getUint16(0),
    tSend: v.getUint32(2),
    steer: v.getInt16(6) / 1000,
    throttle: v.getUint16(8) / 1000,
    brake: v.getUint16(10) / 1000,
    look: 0,
    buttons: v.getUint16(12),
    version: 1,
  };
}

/** True when `seq` is newer than `lastSeq` (u16 wraparound aware). */
export function isNewerSeq(seq: number, lastSeq: number): boolean {
  return !(seq <= lastSeq && lastSeq - seq < 30000);
}

export const BUTTONS = {
  handbrake: 1,
  lookBack: 2,
  lookLeft: 4,
  lookRight: 8,
} as const;

export type HoldButton = keyof typeof BUTTONS;

/** Every action maps to a real LIGHTNING control — no dead buttons. */
export const ACTIONS = [
  'handbrake',
  'camera',
  'pause',
  'recover',
  'cruise',
  'photo',
  'sound',
  'nextTrack',
  'hud',
  'upshift',
  'downshift',
  'menuUp',
  'menuDown',
  'menuLeft',
  'menuRight',
  'confirm',
  'back',
  'exitGame',
] as const;

export const ZERO_STATE: Readonly<InputState> = Object.freeze({
  steer: 0,
  throttle: 0,
  brake: 0,
  look: 0,
  buttons: 0,
});
