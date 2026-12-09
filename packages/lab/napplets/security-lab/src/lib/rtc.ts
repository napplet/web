// Inspection of the WebRTC globals a browser shell's bootstrap must remove
// (NIP-5D §Security Considerations, WebRTC paragraph): every own property of
// the global object whose name begins with `RTC`, plus six vendor-prefixed
// aliases, redefined as non-writable, non-configurable `undefined`. Pure: takes
// the global object so tests can supply fakes.

/** The vendor-prefixed aliases NIP-5D names alongside the `RTC*` globals. */
export const RTC_VENDOR_ALIASES: readonly string[] = [
  'webkitRTCPeerConnection',
  'mozRTCPeerConnection',
  'webkitRTCSessionDescription',
  'mozRTCSessionDescription',
  'webkitRTCIceCandidate',
  'mozRTCIceCandidate',
];

export interface RtcGlobalsInspection {
  /** Names in scope (own `RTC*` properties plus aliases that exist as own properties). */
  names: string[];
  /** Names already in the shape NIP-5D asks for. */
  removed: string[];
  /** `name: why` for every name that is not in that shape. */
  problems: string[];
}

function describe(descriptor: PropertyDescriptor): string | null {
  const reasons: string[] = [];
  if (!('value' in descriptor)) reasons.push('accessor property');
  else if (descriptor.value !== undefined) reasons.push(`value is ${typeof descriptor.value}`);
  if (descriptor.writable !== false && 'value' in descriptor) reasons.push('writable');
  if (descriptor.configurable !== false) reasons.push('configurable');
  return reasons.length ? reasons.join(', ') : null;
}

/**
 * Check every in-scope WebRTC global against the removal shape. A name that is
 * absent altogether (an engine without WebRTC) is not in scope and not a problem.
 */
export function inspectRtcGlobals(global: object): RtcGlobalsInspection {
  let own: string[] = [];
  try {
    own = Object.getOwnPropertyNames(global);
  } catch {
    own = [];
  }
  const names = Array.from(new Set([
    ...own.filter((name) => name.startsWith('RTC')),
    ...RTC_VENDOR_ALIASES.filter((name) => own.includes(name)),
  ])).sort();

  const removed: string[] = [];
  const problems: string[] = [];
  for (const name of names) {
    const descriptor = Object.getOwnPropertyDescriptor(global, name);
    const problem = descriptor ? describe(descriptor) : 'descriptor unreadable';
    if (problem) problems.push(`${name}: ${problem}`);
    else removed.push(name);
  }
  return { names, removed, problems };
}
