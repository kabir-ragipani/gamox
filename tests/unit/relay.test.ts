import { describe, expect, it } from 'vitest';
import { mqttConnect, mqttParse, mqttPublish, mqttSubscribe, relayTopic, RELAY_BROKERS } from '../../src/shared/relay';
import { ICE_SERVERS } from '../../src/shared/ice';

describe('internet relay (hotspot fallback)', () => {
  it('MQTT packets round-trip through parser', () => {
    const pub = mqttPublish('gamox/v1/x/p2t', JSON.stringify({ k: 's', d: [1, 0.5, 1, 0, 0] }), 0);
    const { packets, rest } = mqttParse(pub);
    expect(rest.length).toBe(0);
    expect(packets[0].topic).toBe('gamox/v1/x/p2t');
    expect(JSON.parse(packets[0].payload!)).toEqual({ k: 's', d: [1, 0.5, 1, 0, 0] });
    const q1 = mqttPublish('a/b', '{"k":"hello"}', 1, 7);
    expect(JSON.parse(mqttParse(q1).packets[0].payload!)).toEqual({ k: 'hello' });
    expect(mqttConnect('gamox-phone-x')[0]).toBe(0x10);
    expect(mqttSubscribe(1, 'a/b')[0]).toBe(0x82);
    // split packet is buffered, not lost
    const half = mqttParse(pub.subarray(0, 5));
    expect(half.packets.length).toBe(0);
    expect(half.rest.length).toBe(5);
  });
  it('topic is hashed, stable, no room secret leaked', async () => {
    const a = await relayTopic('gamox-abcd-secret123');
    const b = await relayTopic('gamox-abcd-secret123');
    expect(a).toBe(b);
    expect(a).toMatch(/^gamox\/v1\/[0-9a-f]{40}$/);
    expect(a).not.toContain('secret');
  });
  it('brokers are WSS and TURN covers 443 tcp/tls', () => {
    expect(RELAY_BROKERS.every((u) => u.startsWith('wss://'))).toBe(true);
    const urls = ICE_SERVERS.flatMap((s) => [s.urls].flat());
    expect(urls.some((u) => u.includes('turn:') && u.includes(':443?transport=tcp'))).toBe(true);
    expect(urls.some((u) => u.startsWith('turns:'))).toBe(true);
    expect(urls.filter((u) => u.startsWith('stun:')).length).toBeGreaterThanOrEqual(2);
  });
});
