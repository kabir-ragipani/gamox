/**
 * GAMOX internet relay fallback — minimal MQTT 3.1.1 client over WSS.
 *
 * Why: on a phone hotspot (phone = AP host, laptop = client) AP isolation /
 * NAT hairpin / CGNAT can block every WebRTC ICE path even though internet
 * and PeerJS signalling work. Controller input is tiny, so it can ride a
 * free public MQTT broker over secure WebSockets (port 443/8084/8884 —
 * works through hotspot + mobile data). Same-Wi-Fi direct WebRTC stays the
 * fast path; this only activates when ICE has not connected in ~6 s.
 *
 * Privacy: topic is a SHA-256 hash of the room secret from the QR code.
 * Payloads are controller inputs / stage messages only — no personal data.
 * Public brokers are shared/test services with no SLA, so several are
 * tried in order and the direct path is always preferred when it works.
 */
export const RELAY_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://mqtt.eclipseprojects.io:443/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
];

const enc = new TextEncoder();
const dec = new TextDecoder();

export function mqttRemainingLength(n: number): number[] {
  const out: number[] = [];
  do {
    let b = n % 128;
    n = Math.floor(n / 128);
    if (n > 0) b |= 0x80;
    out.push(b);
  } while (n > 0);
  return out;
}
function strBytes(s: string): number[] {
  const b = enc.encode(s);
  return [(b.length >> 8) & 255, b.length & 255, ...b];
}
export function mqttConnect(clientId: string): Uint8Array<ArrayBuffer> {
  const body = [
    ...strBytes('MQTT'), 4, 0x02, 0, 30, // level 4, clean session, keepalive 30s
    ...strBytes(clientId),
  ];
  return new Uint8Array([0x10, ...mqttRemainingLength(body.length), ...body]);
}
export function mqttSubscribe(packetId: number, topic: string): Uint8Array<ArrayBuffer> {
  const body = [(packetId >> 8) & 255, packetId & 255, ...strBytes(topic), 1];
  return new Uint8Array([0x82, ...mqttRemainingLength(body.length), ...body]);
}
export function mqttPublish(topic: string, payload: string, qos: 0 | 1, packetId = 1): Uint8Array<ArrayBuffer> {
  const body = [
    ...strBytes(topic),
    ...(qos ? [(packetId >> 8) & 255, packetId & 255] : []),
    ...enc.encode(payload),
  ];
  return new Uint8Array([0x30 | (qos << 1), ...mqttRemainingLength(body.length), ...body]);
}
export const mqttPing = (): Uint8Array<ArrayBuffer> => new Uint8Array([0xc0, 0]);

export interface MqttPacket { type: number; topic?: string; payload?: string }
export function mqttParse(buf: Uint8Array): { packets: MqttPacket[]; rest: Uint8Array<ArrayBuffer> } {
  const packets: MqttPacket[] = [];
  let off = 0;
  while (off + 2 <= buf.length) {
    const type = buf[off] >> 4;
    let mult = 1, len = 0, i = off + 1, ok = true;
    for (;;) {
      if (i >= buf.length) { ok = false; break; }
      const b = buf[i++];
      len += (b & 127) * mult;
      if (!(b & 128)) break;
      mult *= 128;
      if (mult > 128 ** 3) { ok = false; break; }
    }
    if (!ok || i + len > buf.length) break;
    const body = buf.subarray(i, i + len);
    if (type === 3 && body.length >= 2) {
      const tl = (body[0] << 8) | body[1];
      const qos = (buf[off] >> 1) & 3;
      const start = 2 + tl + (qos ? 2 : 0);
      packets.push({
        type,
        topic: dec.decode(body.subarray(2, 2 + tl)),
        payload: dec.decode(body.subarray(start)),
      });
    } else packets.push({ type });
    off = i + len;
  }
  return { packets, rest: buf.slice(off) };
}

export async function relayTopic(roomSecret: string): Promise<string> {
  try {
    const digest = await crypto.subtle.digest('SHA-256', enc.encode('gamox:' + roomSecret));
    const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
    return 'gamox/v1/' + hex.slice(0, 40);
  } catch {
    let h1 = 0x811c9dc5, h2 = 0x01000193;
    for (const c of roomSecret) { h1 = Math.imul(h1 ^ c.charCodeAt(0), 0x01000193); h2 = Math.imul(h2 + c.charCodeAt(0), 0x85ebca6b); }
    return `gamox/v1/f${(h1 >>> 0).toString(16)}${(h2 >>> 0).toString(16)}`;
  }
}

export type RelayRole = 'tv' | 'phone';
export class Relay {
  open = false;
  broker = '';
  private ws: WebSocket | null = null;
  private buf: Uint8Array<ArrayBuffer> = new Uint8Array(0);
  private packetId = 1;
  private closed = false;
  private brokerIx = 0;
  private pingTimer: any = null;
  private retryTimer: any = null;
  constructor(
    private baseTopic: string,
    private role: RelayRole,
    private onMessage: (m: any) => void,
    private onOpen: () => void,
  ) {}
  get pubTopic() { return `${this.baseTopic}/${this.role === 'tv' ? 't2p' : 'p2t'}`; }
  get subTopic() { return `${this.baseTopic}/${this.role === 'tv' ? 'p2t' : 't2p'}`; }
  start() { if (!this.closed) this.connect(); }
  private connect() {
    if (this.closed) return;
    let brokers = RELAY_BROKERS;
    try { const o = JSON.parse(localStorage.getItem('gamox:relayBrokers') || 'null'); if (Array.isArray(o) && o.length) brokers = o; } catch {}
    const url = brokers[this.brokerIx % brokers.length];
    this.broker = url;
    let settled = false;
    try { this.ws = new WebSocket(url, 'mqtt'); } catch { return this.nextBroker(); }
    this.ws.binaryType = 'arraybuffer';
    const failTimer = setTimeout(() => { if (!settled) { try { this.ws?.close(); } catch {} this.nextBroker(); } }, 6000);
    this.ws.onopen = () => {
      const cid = 'gamox-' + this.role + '-' + Math.random().toString(36).slice(2, 10);
      this.ws?.send(mqttConnect(cid));
    };
    this.ws.onmessage = (ev: any) => {
      const chunk = new Uint8Array(ev.data as ArrayBuffer);
      const merged = new Uint8Array(this.buf.length + chunk.length);
      merged.set(this.buf); merged.set(chunk, this.buf.length);
      const { packets, rest } = mqttParse(merged);
      this.buf = rest;
      for (const p of packets) {
        if (p.type === 2) { // CONNACK
          settled = true; clearTimeout(failTimer);
          this.ws?.send(mqttSubscribe(this.packetId++, this.subTopic));
          this.open = true;
          clearInterval(this.pingTimer);
          this.pingTimer = setInterval(() => { try { this.ws?.send(mqttPing()); } catch {} }, 20000);
          this.onOpen();
        } else if (p.type === 3 && p.payload) {
          try { this.onMessage(JSON.parse(p.payload)); } catch {}
        }
      }
    };
    this.ws.onerror = () => { if (!settled) { clearTimeout(failTimer); this.nextBroker(); } };
    this.ws.onclose = () => {
      const wasOpen = this.open;
      this.open = false;
      clearInterval(this.pingTimer);
      if (this.closed) return;
      if (wasOpen) { // reconnect same broker first, then rotate
        this.retryTimer = setTimeout(() => this.connect(), 1500);
      }
    };
  }
  private nextBroker() {
    if (this.closed) return;
    this.brokerIx++;
    clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => this.connect(), 400);
  }
  send(obj: any, qos: 0 | 1 = 0): boolean {
    if (!this.open || !this.ws || this.ws.readyState !== 1) return false;
    try {
      this.ws.send(mqttPublish(this.pubTopic, JSON.stringify(obj), qos, this.packetId++ & 0xffff || 1));
      return true;
    } catch { return false; }
  }
  close() {
    this.closed = true;
    clearInterval(this.pingTimer);
    clearTimeout(this.retryTimer);
    try { this.ws?.close(); } catch {}
    this.open = false;
  }
}
