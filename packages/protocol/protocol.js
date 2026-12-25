// GAMOX input protocol v1 — shared by TV + controller (Phase 0 spike)
// Analog state binary, 16 bytes: seq u16, tSend u32, steer i16, throttle u16,
// brake u16, axis2 i16, axis3 i16, buttons u32... (buttons trimmed to u16 here
// to fit 16B: layout below is authoritative for v1 spike)
export function encodeState({seq,tSend,steer,throttle,brake,buttons}) {
  const buf = new ArrayBuffer(16); const v = new DataView(buf);
  v.setUint16(0, seq & 0xffff); v.setUint32(2, tSend >>> 0);
  v.setInt16(6, Math.round(Math.max(-1,Math.min(1,steer))*1000));
  v.setUint16(8, Math.round(Math.max(0,Math.min(1,throttle))*1000));
  v.setUint16(10, Math.round(Math.max(0,Math.min(1,brake))*1000));
  v.setUint16(12, buttons & 0xffff); v.setUint16(14, 1); // version
  return buf;
}
export function decodeState(buf) {
  const v = new DataView(buf);
  return { seq:v.getUint16(0), tSend:v.getUint32(2), steer:v.getInt16(6)/1000,
    throttle:v.getUint16(8)/1000, brake:v.getUint16(10)/1000,
    buttons:v.getUint16(12), version:v.getUint16(14) };
}
export const ACTIONS = { handbrake:1, camera:2, pause:4, reset:8 };
