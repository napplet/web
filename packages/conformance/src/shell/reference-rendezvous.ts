import type { ReferenceEndpoint } from './reference-responses.js';

/**
 * Deterministic NAP-RENDEZVOUS reference handlers. Proposal, not yet on the NAP
 * track: https://github.com/napplet/naps/pull/163 @ 9feb17a (§Semantics, §Error
 * Handling, §Shell Behavior).
 *
 * This fixture has no signaling relays, network, peers, signed-in account, or
 * IP-private transport. It models endpoint-scoped sessions, the flat
 * `error` + `reason` failure shape, host-only operations, `"unsupported"` invites, no silent privacy or
 * identity downgrade, `"no peers"` sends, and idempotent close with a single
 * terminal `closed` event. Passing it proves the napplet-facing wire shape, not
 * live cross-shell sessions or the `rendezvous/1` signaling profile.
 */

type RecordValue = Record<string, unknown>;

interface SessionRecord {
  session: RecordValue;
  closed: boolean;
}

interface EndpointState {
  sessions: Map<string, SessionRecord>;
  sequence: number;
}

/** Runtime limits advertised by the fixture: the proposal's minimums. */
export const REFERENCE_RENDEZVOUS_INFO = {
  features: ['bytes'],
  maxPayloadBytes: 16384,
  maxRoomLength: 64,
  transports: [],
} as const;

/** The ten request types in the proposal's Wire Protocol table. */
const RENDEZVOUS_REQUESTS = new Set([
  'rendezvous.info', 'rendezvous.host', 'rendezvous.update', 'rendezvous.list', 'rendezvous.join',
  'rendezvous.invite', 'rendezvous.admit', 'rendezvous.send', 'rendezvous.sendBytes', 'rendezvous.close',
]);

const HOST_ONLY = new Set(['rendezvous.update', 'rendezvous.invite', 'rendezvous.admit']);

const failure = (type: string, id: unknown, reason: string, error: string): unknown[] =>
  [{ type: `${type}.result`, id, error, reason }];

function deterministicRoom(endpointId: string, sequence: number): string {
  let hash = 0;
  for (const char of `${endpointId}:${sequence}`) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash.toString(16).padStart(8, '0').repeat(8);
}

/** Reject postures this fixture cannot honor rather than downgrading them. */
function postureFailure(type: string, id: unknown, request: RecordValue): unknown[] | null {
  if (request.privacy === 'relayed') {
    return failure(type, id, 'privacy unsupported', 'The reference shell has no IP-private relay or mesh configured.');
  }
  const access = request.access as RecordValue | undefined;
  if (request.identity === 'account' || access?.kind === 'network') {
    return failure(type, id, 'identity unavailable', 'The reference shell has no signed-in account.');
  }
  return null;
}

function createSession(state: EndpointState, endpoint: ReferenceEndpoint, role: 'host' | 'guest', request: RecordValue): RecordValue {
  state.sequence += 1;
  const access = (request.access as RecordValue | undefined) ?? { kind: 'unlisted' };
  const delivery = (request.delivery as RecordValue | undefined) ?? {};
  const hostGated = access.kind === 'network' || access.kind === 'invite';
  const session: RecordValue = {
    id: `sess-${state.sequence}`,
    role,
    protocol: request.protocol,
    channel: request.channel ?? 'default',
    state: 'connecting',
    identity: 'ephemeral',
    selfPeerId: `peer-${endpoint.id}-${state.sequence}`,
    privacy: 'direct',
    admission: request.admission ?? (role === 'host' && hostGated ? 'host' : 'auto'),
    delivery: { ordered: delivery.ordered ?? true, ...(delivery.maxRetransmits !== undefined ? { maxRetransmits: delivery.maxRetransmits } : {}) },
    maxPayloadBytes: REFERENCE_RENDEZVOUS_INFO.maxPayloadBytes,
    signaling: { relays: [] },
  };
  const room = request.room ?? access.room ?? (role === 'host' && access.kind !== 'passphrase' ? deterministicRoom(endpoint.id, state.sequence) : undefined);
  if (room !== undefined && access.kind !== 'passphrase') session.room = room;
  state.sessions.set(session.id as string, { session, closed: false });
  return session;
}

function handleOwned(state: EndpointState, type: string, envelope: RecordValue): unknown[] {
  const id = envelope.id;
  const owned = state.sessions.get(envelope.sessionId as string);
  if (!owned) return failure(type, id, 'invalid request', 'Unknown session.');
  if (HOST_ONLY.has(type) && owned.session.role !== 'host') {
    return failure(type, id, 'policy denied', `Only the hosting endpoint may call ${type}.`);
  }
  switch (type) {
    case 'rendezvous.close': {
      if (owned.closed) return [{ type: 'rendezvous.close.result', id }];
      owned.closed = true;
      owned.session.state = 'closed';
      return [
        { type: 'rendezvous.close.result', id },
        { type: 'rendezvous.event', event: { type: 'closed', sessionId: owned.session.id } },
      ];
    }
    case 'rendezvous.update': {
      if (owned.closed) return failure(type, id, 'invalid request', 'Session is closed.');
      return [{ type: 'rendezvous.update.result', id, session: owned.session }];
    }
    case 'rendezvous.invite':
      // The fixture does not advertise the "invite" feature, so it refuses rather than fabricating delivery.
      return failure(type, id, 'unsupported', 'The reference shell cannot deliver invites.');
    case 'rendezvous.admit':
      // No remote peer ever says hello here, so no admission request exists.
      return failure(type, id, 'invalid request', 'Unknown admission request.');
    default:
      // send / sendBytes: the fixture never has joined peers.
      return failure(type, id, owned.closed ? 'invalid request' : 'no peers',
        owned.closed ? 'Session is closed.' : 'No joined peer is available.');
  }
}

function handle(states: Map<string, EndpointState>, endpoint: ReferenceEndpoint, envelope: RecordValue): unknown[] {
  const type = envelope.type as string;
  const id = envelope.id;
  let state = states.get(endpoint.id);
  if (!state) {
    state = { sessions: new Map(), sequence: 0 };
    states.set(endpoint.id, state);
  }
  switch (type) {
    case 'rendezvous.info':
      return [{ type: 'rendezvous.info.result', id, ...REFERENCE_RENDEZVOUS_INFO, features: [...REFERENCE_RENDEZVOUS_INFO.features], transports: [] }];
    case 'rendezvous.list':
      return [{ type: 'rendezvous.list.result', id, listings: [], complete: true }];
    case 'rendezvous.host': {
      const request = envelope.request as RecordValue;
      return postureFailure(type, id, request)
        ?? [{ type: 'rendezvous.host.result', id, session: createSession(state, endpoint, 'host', request) }];
    }
    case 'rendezvous.join': {
      const request = envelope.request as RecordValue;
      if (request.room === undefined) return failure(type, id, 'invalid request', 'Unknown listing or invite.');
      return postureFailure(type, id, request)
        ?? [{ type: 'rendezvous.join.result', id, session: createSession(state, endpoint, 'guest', request) }];
    }
    default:
      return handleOwned(state, type, envelope);
  }
}

/**
 * Create endpoint-scoped reference rendezvous handlers.
 *
 * @returns A handler for valid `rendezvous.*` requests and a reset hook.
 * @example
 * ```ts
 * const rendezvous = createRendezvousHandlers();
 * rendezvous.handle(endpoint, { type: 'rendezvous.info', id: 'r1' });
 * ```
 */
export function createRendezvousHandlers() {
  const states = new Map<string, EndpointState>();
  return {
    handle: (endpoint: ReferenceEndpoint, envelope: RecordValue) => handle(states, endpoint, envelope),
    reset() { states.clear(); },
  };
}

/**
 * NAP-RENDEZVOUS §Error Handling: a correlated request that fails validation still
 * receives exactly one result, carrying `reason: "invalid request"`.
 *
 * @param type Request type.
 * @param envelope The invalid napplet envelope.
 * @param message First validation message.
 * @returns The invalid-request result, or nothing for uncorrelated envelopes and results.
 * @example rendezvousInvalidRequest('rendezvous.host', { id: 'r2' }, 'protocol must be 1..128 characters');
 */
export function rendezvousInvalidRequest(type: string, envelope: RecordValue, message: string): unknown[] {
  if (!RENDEZVOUS_REQUESTS.has(type)) return [];
  if (typeof envelope.id !== 'string' || !envelope.id) return [];
  return failure(type, envelope.id, 'invalid request', message);
}
