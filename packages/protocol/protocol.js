// GAMOX input protocol v2 — shared by TV hub, phone controller and game bridge.
// Analog state binary, 20 bytes, latest-wins at high rate:
//   seq u16 | tSend u32 | steer i16 (-1000..1000) | throttle u16 (0..1000)
//   brake u16 (0..1000) | look i16 (-1000..1000) | buttons u32 | version u16
// Discrete actions travel as reliable events: {action, down, seq}.
export const PROTOCOL_VERSION = 2;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function encodeState({seq,tSend,steer,throttle,brake,look=0,buttons=0}) {
  const buf = new ArrayBuffer(20); const v = new DataView(buf);
  v.setUint16(0, seq & 0xffff); v.setUint32(2, tSend >>> 0);
  v.setInt16(6, Math.round(clamp(steer,-1,1)*1000));
  v.setUint16(8, Math.round(clamp(throttle,0,1)*1000));
  v.setUint16(10, Math.round(clamp(brake,0,1)*1000));
  v.setInt16(12, Math.round(clamp(look,-1,1)*1000));
  v.setUint32(14, buttons >>> 0);
  v.setUint16(18, PROTOCOL_VERSION);
  return buf;
}
export function decodeState(buf) {
  const v = new DataView(buf instanceof ArrayBuffer ? buf : buf.buffer, buf.byteOffset||0, buf.byteLength);
  if (v.byteLength >= 20) return { seq:v.getUint16(0), tSend:v.getUint32(2),
    steer:v.getInt16(6)/1000, throttle:v.getUint16(8)/1000, brake:v.getUint16(10)/1000,
    look:v.getInt16(12)/1000, buttons:v.getUint32(14), version:v.getUint16(18) };
  return { seq:v.getUint16(0), tSend:v.getUint32(2), steer:v.getInt16(6)/1000,
    throttle:v.getUint16(8)/1000, brake:v.getUint16(10)/1000, look:0,
    buttons:v.getUint16(12), version:1 };
}
export const BUTTONS = { handbrake:1, lookBack:2, lookLeft:4, lookRight:8 };
// Every action maps to a real Strada control (src/input.js) — no dead buttons.
export const ACTIONS = ['handbrake','camera','pause','recover','cruise','photo',
  'sound','nextTrack','hud','upshift','downshift','menuUp','menuDown','menuLeft',
  'menuRight','confirm','back','exitGame'];
export const ZERO_STATE = Object.freeze({steer:0,throttle:0,brake:0,look:0,buttons:0});
