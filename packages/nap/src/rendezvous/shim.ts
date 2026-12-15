/**
 * Napplet NAP rendezvous shim entrypoint.
 *
 * Correlates `rendezvous.*` request/result envelopes and routes `rendezvous.event`
 * pushes to local listeners (NAP-RENDEZVOUS proposal, napplet/naps#163 @ 9feb17a).
 *
 * @module
 */

import { postToShell } from '../boundary.js';
import type { Subscription } from '@napplet/core';
import { RENDEZVOUS_FAILURE_REASONS } from './types.js';
import type {
  RendezvousAdmitResult,
  RendezvousBytes,
  RendezvousEvent,
  RendezvousFailure,
  RendezvousFailureReason,
  RendezvousHostRequest,
  RendezvousHostResult,
  RendezvousInfo,
  RendezvousInviteRequest,
  RendezvousInviteResult,
  RendezvousJoinRequest,
  RendezvousJoinResult,
  RendezvousListingPage,
  RendezvousListingPatch,
  RendezvousListQuery,
  RendezvousOutboundMessage,
  RendezvousSessionResult,
} from './types.js';

/** Local transport deadline for operations the runtime answers without prompting. */
const REQUEST_TIMEOUT_MS = 30_000;
/** Local transport deadline for operations the shell may gate behind user consent. */
const CONSENT_TIMEOUT_MS = 120_000;
const CONSENT_OPERATIONS: ReadonlySet<string> = new Set([
  'rendezvous.host', 'rendezvous.join', 'rendezvous.list', 'rendezvous.invite',
]);

type Envelope = { type: string; [key: string]: unknown };

interface PendingRequest {
  type: string;
  project: (msg: Envelope) => unknown;
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timeout: ReturnType<typeof setTimeout>;
}

const pending = new Map<string, PendingRequest>();
const eventHandlers = new Set<(event: RendezvousEvent) => void>();
let installed = false;

/**
 * A rendezvous error result surfaced as a rejection. `reason` is the proposal's
 * `FailureReason`; `message` is the runtime's human-readable `error` text.
 */
export class RendezvousError extends Error implements RendezvousFailure {
  /** Machine-readable failure reason. */
  readonly reason: RendezvousFailureReason;

  /**
   * @param failure Error text and reason from a result envelope.
   * @example throw new RendezvousError({ message: 'Unknown session.', reason: 'invalid request' });
   */
  constructor(failure: RendezvousFailure) {
    super(failure.message);
    this.name = 'RendezvousError';
    this.reason = failure.reason;
  }
}

function isReason(value: unknown): value is RendezvousFailureReason {
  return typeof value === 'string' && (RENDEZVOUS_FAILURE_REASONS as readonly string[]).includes(value);
}

function sendRequest<T>(
  type: RendezvousOutboundMessage['type'],
  payload: Record<string, unknown>,
  project: (msg: Envelope) => T,
): Promise<T> {
  const id = crypto.randomUUID();
  const timeoutMs = CONSENT_OPERATIONS.has(type) ? CONSENT_TIMEOUT_MS : REQUEST_TIMEOUT_MS;
  return new Promise<T>((resolve, reject) => {
    const timeout = setTimeout(() => {
      if (pending.delete(id)) reject(new Error(`${type} timed out`));
    }, timeoutMs);
    pending.set(id, {
      type: `${type}.result`,
      project,
      resolve: resolve as (value: unknown) => void,
      reject,
      timeout,
    });
    try {
      postToShell({ type, id, ...payload });
    } catch (error) {
      pending.delete(id);
      clearTimeout(timeout);
      reject(error as Error);
    }
  });
}

function settle(entry: PendingRequest, msg: Envelope): void {
  if (msg.error !== undefined) {
    const message = typeof msg.error === 'string' ? msg.error : `${msg.type} failed`;
    entry.reject(isReason(msg.reason) ? new RendezvousError({ message, reason: msg.reason }) : new Error(message));
    return;
  }
  try {
    entry.resolve(entry.project(msg));
  } catch (error) {
    entry.reject(error instanceof Error ? error : new Error(String(error)));
  }
}

/**
 * Route a trusted runtime `rendezvous.*` envelope to its pending request or event listeners.
 *
 * @param msg Envelope received through the central shell message listener.
 * @example handleRendezvousMessage({ type: 'rendezvous.send.result', id: 'r5' });
 */
export function handleRendezvousMessage(msg: Envelope): void {
  if (msg.type === 'rendezvous.event') {
    const event = msg.event as RendezvousEvent | undefined;
    if (event && typeof event === 'object') for (const handler of eventHandlers) handler(event);
    return;
  }
  if (typeof msg.id !== 'string') return;
  const entry = pending.get(msg.id);
  if (!entry || entry.type !== msg.type) return;
  pending.delete(msg.id);
  clearTimeout(entry.timeout);
  settle(entry, msg);
}

function requireField<T>(msg: Envelope, field: string): T {
  if (msg[field] === undefined) throw new Error(`${msg.type} is missing ${field}`);
  return msg[field] as T;
}

const projectSession = (msg: Envelope): RendezvousSessionResult =>
  ({ session: requireField<RendezvousSessionResult['session']>(msg, 'session') });
const projectVoid = (): void => undefined;

/**
 * Read runtime capabilities and limits.
 *
 * @returns Supported features, payload and room limits, and transport classes.
 * @example const { features } = await info();
 */
export function info(): Promise<RendezvousInfo> {
  return sendRequest('rendezvous.info', {}, (msg) => ({
    features: requireField<RendezvousInfo['features']>(msg, 'features'),
    maxPayloadBytes: requireField<number>(msg, 'maxPayloadBytes'),
    maxRoomLength: requireField<number>(msg, 'maxRoomLength'),
    transports: requireField<RendezvousInfo['transports']>(msg, 'transports'),
  }));
}

/**
 * Host a live session.
 *
 * @param request Session protocol, gate, identity, privacy, and delivery posture.
 * @returns The new session snapshot.
 * @example const { session } = await host({ protocol: 'whiteboard/1' });
 */
export function host(request: RendezvousHostRequest): Promise<RendezvousHostResult> {
  return sendRequest('rendezvous.host', { request }, projectSession);
}

/**
 * Update a hosted session's listing.
 *
 * @param sessionId Hosted session id.
 * @param patch Listing fields to change.
 * @returns The updated session snapshot.
 * @example await update(session.id, { status: 'full' });
 */
export function update(sessionId: string, patch: RendezvousListingPatch): Promise<RendezvousSessionResult> {
  return sendRequest('rendezvous.update', { sessionId, patch }, projectSession);
}

/**
 * Discover live sessions for a protocol.
 *
 * @param query Protocol filter, scope, and page size.
 * @returns Eligible listings and whether every discovery source answered.
 * @example const { listings } = await list({ protocol: 'whiteboard/1' });
 */
export function list(query: RendezvousListQuery): Promise<RendezvousListingPage> {
  return sendRequest('rendezvous.list', { query }, (msg) => ({
    listings: requireField<RendezvousListingPage['listings']>(msg, 'listings'),
    complete: requireField<boolean>(msg, 'complete'),
  }));
}

/**
 * Join a session by listing, invite, or room.
 *
 * @param request Exactly one join target plus optional posture.
 * @returns The joined session snapshot.
 * @example const { session } = await join({ protocol: 'whiteboard/1', room });
 */
export function join(request: RendezvousJoinRequest): Promise<RendezvousJoinResult> {
  return sendRequest('rendezvous.join', { request }, projectSession);
}

/**
 * Invite recipients to a hosted session.
 *
 * @param sessionId Hosted session id.
 * @param request Optional recipients and invite lifetime; omitted lets the shell pick.
 * @returns Whether the runtime accepted delivery.
 * @example await invite(session.id, { pubkeys: [friend] });
 */
export function invite(sessionId: string, request?: RendezvousInviteRequest): Promise<RendezvousInviteResult> {
  return sendRequest('rendezvous.invite', { sessionId, ...(request !== undefined ? { request } : {}) }, (msg) => ({
    status: requireField<RendezvousInviteResult['status']>(msg, 'status'),
    ...(typeof msg.count === 'number' ? { count: msg.count } : {}),
  }));
}

/**
 * Decide a pending admission request.
 *
 * @param sessionId Hosted session id.
 * @param requestId Id from a `request` event.
 * @param accept `true` to admit the peer, `false` to drop it.
 * @returns The terminal admission status.
 * @example await admit(event.sessionId, event.requestId, true);
 */
export function admit(sessionId: string, requestId: string, accept: boolean): Promise<RendezvousAdmitResult> {
  return sendRequest('rendezvous.admit', { sessionId, requestId, accept }, (msg) => ({
    status: requireField<RendezvousAdmitResult['status']>(msg, 'status'),
  }));
}

/**
 * Send an application payload. Resolves once locally queued, not on remote delivery.
 *
 * @param sessionId Session id.
 * @param payload JSON-serializable application payload.
 * @param to Optional joined `peer.id`; omitted broadcasts to every joined peer.
 * @returns Promise resolving when the runtime queues the send.
 * @example await send(session.id, { stroke });
 */
export function send(sessionId: string, payload: unknown, to?: string): Promise<void> {
  return sendRequest('rendezvous.send', { sessionId, payload, ...(to !== undefined ? { to } : {}) }, projectVoid);
}

/**
 * Send one byte sequence. Peers receive it as a `bytes` event.
 *
 * @param sessionId Session id.
 * @param bytes Canonical padded base64 text.
 * @param to Optional joined `peer.id`; omitted broadcasts.
 * @returns Promise resolving when the runtime queues the send.
 * @example await sendBytes(session.id, 'AAEC/w==');
 */
export function sendBytes(sessionId: string, bytes: RendezvousBytes, to?: string): Promise<void> {
  return sendRequest('rendezvous.sendBytes', { sessionId, bytes, ...(to !== undefined ? { to } : {}) }, projectVoid);
}

/**
 * Close a session. Closing an already-closed session is idempotent.
 *
 * @param sessionId Session id.
 * @param reason Optional close reason text.
 * @returns Promise resolving when the runtime accepts the close.
 * @example await close(session.id, 'done');
 */
export function close(sessionId: string, reason?: string): Promise<void> {
  return sendRequest('rendezvous.close', { sessionId, ...(reason !== undefined ? { reason } : {}) }, projectVoid);
}

/**
 * Listen for runtime-pushed rendezvous events. Sends no wire message; closing the
 * handle detaches only this listener.
 *
 * @param handler Event handler.
 * @returns Subscription handle.
 * @example const sub = onEvent((event) => { if (event.type === 'message') render(event.payload); });
 */
export function onEvent(handler: (event: RendezvousEvent) => void): Subscription {
  eventHandlers.add(handler);
  return {
    close() {
      eventHandlers.delete(handler);
    },
  };
}

/**
 * Install the rendezvous transport without issuing requests.
 *
 * @returns Cleanup that rejects outstanding requests and drops listeners.
 * @example const dispose = installRendezvousShim();
 */
export function installRendezvousShim(): () => void {
  if (installed) return () => undefined;
  installed = true;
  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;
    for (const entry of pending.values()) {
      clearTimeout(entry.timeout);
      entry.reject(new Error('rendezvous shim disposed'));
    }
    pending.clear();
    eventHandlers.clear();
    installed = false;
  };
}
