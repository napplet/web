import type { EnvelopeError } from './envelope-types.js';

/**
 * NAP-RENDEZVOUS request schema checks for napplet-emitted envelopes.
 * Proposal (not yet on the NAP track): https://github.com/napplet/naps/pull/163 @ 9feb17a
 * (§Schemas, §Semantics "Input Validation and Forward Compatibility", §Wire Protocol).
 *
 * Only constraints each schema row states for itself are checked (no bound is
 * borrowed from a sibling row): enum values,
 * numeric ranges, required and conditionally required fields, canonical base64,
 * join-target exclusivity, and no explicit `null` on optional fields. Limits that
 * depend on the runtime's `info()` (`maxRoomLength`, `maxPayloadBytes`) are not
 * checked. Unknown top-level fields on `HostRequest` and `JoinRequest` are
 * tolerated because runtimes must ignore them. Text lengths are given in "UTF-8
 * chars"; a value is flagged only when it is out of range under both a code-point
 * and a byte reading, so a conformant napplet is never failed by the ambiguity.
 */

type Problem = string | undefined;
type Check = (value: unknown) => Problem;
type Shape = Record<string, Check>;

const NULL_PROBLEM = 'must be omitted rather than null';

const codePoints = (value: string): number => [...value].length;

function text(min: number, max?: number): Check {
  return (value) => {
    if (typeof value !== 'string') return 'must be text';
    if (codePoints(value) < min) return `must be at least ${min} characters`;
    if (max !== undefined && codePoints(value) > max) return `must be at most ${max} characters`;
    return undefined;
  };
}

function oneOf(...allowed: readonly string[]): Check {
  return (value) => (typeof value === 'string' && allowed.includes(value) ? undefined : `must be one of ${allowed.join(', ')}`);
}

function integer(min: number, max: number): Check {
  return (value) => (Number.isSafeInteger(value) && (value as number) >= min && (value as number) <= max
    ? undefined
    : `must be an integer in ${min}..${max}`);
}

const boolean: Check = (value) => (typeof value === 'boolean' ? undefined : 'must be a boolean');
const hex64: Check = (value) => (typeof value === 'string' && /^[0-9a-fA-F]{64}$/.test(value) ? undefined : 'must be a 64-hex pubkey');
/** `AccessPolicy.room` is printable ASCII or hex; the upper bound is the runtime's `maxRoomLength`. */
const accessRoom: Check = (value) => (typeof value === 'string' && /^[\x20-\x7e]+$/.test(value) ? undefined : 'must be nonempty printable ASCII');
/** Nostr addressable coordinate `"<kind>:<pubkey>:<d>"`. */
const coordinate: Check = (value) =>
  (typeof value === 'string' && /^\d+:[0-9a-fA-F]{64}:/.test(value) ? undefined : 'must be a "<kind>:<pubkey>:<d>" coordinate');

const scope = oneOf('all', 'internet', 'local');
const identity = oneOf('ephemeral', 'account');
const privacy = oneOf('direct', 'relayed');
const hostProtocol = text(1, 128);
const channel = text(1, 64);
const passphrase = text(1, 256);

/**
 * Canonical padded RFC 4648 base64: standard alphabet, required padding, zero pad
 * bits, no whitespace; `""` encodes empty bytes.
 */
export const canonicalBase64: Check = (value) => {
  if (typeof value !== 'string') return 'must be base64 text';
  if (value === '') return undefined;
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) return 'must be canonical padded base64';
  return btoa(atob(value)) === value ? undefined : 'must be canonical padded base64 (zero pad bits)';
};

function record(shape: Shape, required: readonly string[] = [], extra?: (data: Record<string, unknown>) => Problem): Check {
  return (value) => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return 'must be an object';
    const data = value as Record<string, unknown>;
    for (const key of required) if (data[key] === undefined) return `requires ${key}`;
    for (const [key, check] of Object.entries(shape)) {
      if (!(key in data) || data[key] === undefined) continue;
      if (data[key] === null) return `${key} ${NULL_PROBLEM}`;
      const problem = check(data[key]);
      if (problem) return `${key} ${problem}`;
    }
    return extra?.(data);
  };
}

const delivery = record({ ordered: boolean, maxRetransmits: integer(0, 65535) });

const signaling = record({
  relays: (value) => {
    if (!Array.isArray(value) || value.length > 8) return 'must be a list of at most 8 relay URLs';
    return value.every((url) => typeof url === 'string' && url.startsWith('wss://')) ? undefined : 'must contain only wss:// URLs';
  },
});

const access = record(
  {
    kind: oneOf('unlisted', 'open', 'passphrase', 'network', 'invite'),
    room: accessRoom,
    passphrase,
    network: oneOf('follows', 'follows-of-follows', 'list'),
    listAddress: coordinate,
  },
  ['kind'],
  (data) => {
    if (data.kind === 'passphrase' && data.passphrase === undefined) return 'requires passphrase when kind is "passphrase"';
    if (data.kind === 'network' && data.network === undefined) return 'requires network when kind is "network"';
    if (data.network === 'list' && data.listAddress === undefined) return 'requires listAddress when network is "list"';
    return undefined;
  },
);

const hostRequest = record(
  {
    protocol: hostProtocol,
    protocolAddress: coordinate,
    channel,
    scope,
    access,
    identity,
    privacy,
    admission: oneOf('auto', 'host'),
    delivery,
    signaling,
    title: text(1, 80),
    summary: text(0, 160),
    capacity: integer(2, 64),
  },
  ['protocol'],
);

const listingPatch = record({
  title: text(1, 80),
  summary: text(0, 160),
  status: oneOf('open', 'full', 'closed'),
  capacity: integer(2, 64),
});

const listQuery = record({ protocol: text(0), protocolAddress: coordinate, scope, limit: integer(1, 50) }, ['protocol']);

const joinRequest = record(
  {
    listingId: text(0),
    inviteId: text(0),
    protocol: text(0),
    room: text(1),
    channel,
    passphrase,
    identity,
    privacy,
    delivery,
    signaling,
  },
  [],
  (data) => {
    const targets = ['listingId', 'inviteId', 'room'].filter((key) => data[key] !== undefined);
    if (targets.length > 1) return `must name only one of listingId, inviteId, or room (got ${targets.join(', ')})`;
    if (data.room !== undefined && data.protocol === undefined) return 'requires protocol when joining by room';
    return undefined;
  },
);

const inviteRequest = record({
  pubkeys: (value) => {
    if (!Array.isArray(value) || value.length < 1 || value.length > 16) return 'must list 1..16 pubkeys';
    return value.every((pubkey) => hex64(pubkey) === undefined) ? undefined : 'must contain only 64-hex pubkeys';
  },
  includePassphrase: boolean,
  expiresInSeconds: integer(60, 86400),
});

// Identifiers are typed only as `text`; the proposal states no length.
const id = text(0);

/** Per-request parameters from the §Wire Protocol table; `true` marks a required field. */
const PAYLOADS: Record<string, Record<string, [Check, boolean]>> = {
  'rendezvous.info': {},
  'rendezvous.host': { request: [hostRequest, true] },
  'rendezvous.update': { sessionId: [id, true], patch: [listingPatch, true] },
  'rendezvous.list': { query: [listQuery, true] },
  'rendezvous.join': { request: [joinRequest, true] },
  'rendezvous.invite': { sessionId: [id, true], request: [inviteRequest, false] },
  'rendezvous.admit': { sessionId: [id, true], requestId: [id, true], accept: [boolean, true] },
  'rendezvous.send': { sessionId: [id, true], to: [id, false] },
  'rendezvous.sendBytes': { sessionId: [id, true], bytes: [canonicalBase64, true], to: [id, false] },
  'rendezvous.close': { sessionId: [id, true], reason: [text(0), false] },
};

/**
 * Validate a NAP-RENDEZVOUS request's parameters against the proposal schema.
 * @param type Envelope discriminant, already known to be in the rendezvous domain.
 * @param envelope The napplet-emitted request.
 * @param errors Accumulator for validation problems.
 * @example
 * ```ts
 * const errors: EnvelopeError[] = [];
 * validateRendezvousRequest('rendezvous.host', { type: 'rendezvous.host', id: 'r1', request: { protocol: '' } }, errors);
 * ```
 */
export function validateRendezvousRequest(type: string, envelope: Record<string, unknown>, errors: EnvelopeError[]): void {
  const schema = PAYLOADS[type];
  if (!schema) return;
  // The generic envelope specs already report missing and mistyped top-level fields.
  const reported = new Set(errors.map((error) => error.field));
  for (const [field, [check, required]] of Object.entries(schema)) {
    if (reported.has(field)) continue;
    const value = envelope[field];
    if (value === undefined) {
      if (required) errors.push({ code: 'missing-field', field, message: `Field "${field}" is required by ${type}` });
      continue;
    }
    const problem = value === null ? NULL_PROBLEM : check(value);
    if (problem) {
      errors.push({ code: 'wrong-type', field, message: `Field "${field}" ${problem} (NAP-RENDEZVOUS ${type})` });
    }
  }
}
