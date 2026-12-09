import { describe, expect, it } from 'vitest';
import { inspectRtcGlobals, RTC_VENDOR_ALIASES } from './rtc';

const pinned = { value: undefined, writable: false, configurable: false, enumerable: false };

function globalWith(props: Record<string, PropertyDescriptor>): object {
  const target = {};
  for (const [name, descriptor] of Object.entries(props)) Object.defineProperty(target, name, descriptor);
  return target;
}

describe('inspectRtcGlobals', () => {
  it('accepts every RTC global and alias pinned to non-writable, non-configurable undefined', () => {
    const result = inspectRtcGlobals(globalWith({
      RTCPeerConnection: pinned,
      RTCDataChannel: pinned,
      webkitRTCPeerConnection: pinned,
      fetch: { value: () => undefined, writable: true, configurable: true },
    }));
    expect(result.names).toEqual(['RTCDataChannel', 'RTCPeerConnection', 'webkitRTCPeerConnection']);
    expect(result.problems).toEqual([]);
    expect(result.removed).toHaveLength(3);
  });

  it('flags a surviving RTC global even when RTCPeerConnection itself is removed', () => {
    class FakeIceCandidate {}
    const result = inspectRtcGlobals(globalWith({
      RTCPeerConnection: pinned,
      RTCIceCandidate: { value: FakeIceCandidate, writable: true, configurable: true },
    }));
    expect(result.problems).toEqual(['RTCIceCandidate: value is function, writable, configurable']);
  });

  it('flags undefined that the napplet could still redefine', () => {
    const result = inspectRtcGlobals(globalWith({
      RTCPeerConnection: { value: undefined, writable: false, configurable: true },
      mozRTCPeerConnection: { value: undefined, writable: true, configurable: false },
    }));
    expect(result.problems).toEqual([
      'RTCPeerConnection: configurable',
      'mozRTCPeerConnection: writable',
    ]);
  });

  it('flags an accessor in place of a data property', () => {
    const result = inspectRtcGlobals(globalWith({ RTCPeerConnection: { get: () => undefined, configurable: false } }));
    expect(result.problems).toEqual(['RTCPeerConnection: accessor property']);
  });

  it('treats a realm with no WebRTC globals as nothing to remove', () => {
    expect(inspectRtcGlobals(globalWith({ fetch: { value: () => undefined } }))).toEqual({ names: [], removed: [], problems: [] });
  });

  it('names exactly the six vendor aliases from NIP-5D', () => {
    expect([...RTC_VENDOR_ALIASES].sort()).toEqual([
      'mozRTCIceCandidate', 'mozRTCPeerConnection', 'mozRTCSessionDescription',
      'webkitRTCIceCandidate', 'webkitRTCPeerConnection', 'webkitRTCSessionDescription',
    ]);
  });
});
